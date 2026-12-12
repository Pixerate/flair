import { FBM, glsl, HASH, NOISE, OKLAB_MIX, ROTATE } from "../glsl.js";
import { SAMPLE_IMAGES, textImage } from "../images.js";
import type { ShaderEffect } from "../types.js";
import { BACKDROP_CONTROLS, PICTURE } from "./image.js";

/*
 * Paints and painting: thick impasto oil dabs on woven linen, fluid-art
 * acrylic pours with silicone cells and combed Ebru marbling, wet-on-wet
 * watercolour blossoms, aged crackle glaze with optional kintsugi gold,
 * painterly image filters, a boustrophedon brushstroke wipe, and a cut-stencil
 * spray-paint title.
 */

/** `luma(c)`: perceptual BT.709 luminance. */
const LUMA = `
float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}`.trim();

/** `boilSeed()`: frame-stepped random offset for redraw boil when `uBoil > 0` (needs HASH and `uBoil`). */
const BOIL_CONTROL = `uniform float uBoil;       // @control min=0 max=12 default=0 label="Redraw boil (fps)"`;
const BOIL = `
vec2 boilSeed() {
  return uBoil > 0.0 ? hash22(vec2(floor(iTime * uBoil), 5.3)) * 200.0 : vec2(0.0);
}`.trim();

export const impastoCanvas: ShaderEffect = {
  kind: "shader",
  id: "impasto-canvas",
  name: "Impasto canvas",
  description: "Thick oil and palette-knife dabs layered over woven linen, with raised rim ridges, bristle grooves and wet gloss catching a drifting studio light.",
  category: "organic",
  tags: ["paint", "painting", "painterly", "impasto", "oil-paint", "palette-knife", "canvas", "linen", "brush", "organic", "background", "texture"],
  loop: 8,
  source: glsl(
    `// Impasto canvas: 3D-lit layered brush dabs on woven linen, each with bristle ridges and a raised rim.
uniform vec3 uColorA;           // @control color default=#1D4ED8 label="Primary paint"
uniform vec3 uColorB;           // @control color default=#F59E0B label="Secondary paint"
uniform vec3 uColorC;           // @control color default=#F43F5E label="Accent dab"
uniform vec3 uBackground;       // @control color default=#EAE2D3 label="Linen canvas"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=1 label="Background opacity"
uniform float uScale;           // @control min=2 max=20 default=7 label="Stroke scale"
uniform float uThickness;       // @control min=0.1 max=2 default=1 label="Impasto relief"
uniform float uBristles;        // @control min=0 max=1 default=0.65 label="Bristle ridges"
uniform float uGloss;           // @control min=0 max=1 default=0.7 label="Wet gloss"
uniform float uWeave;           // @control min=0 max=1 default=0.45 label="Canvas weave"
uniform float uCoverage;        // @control min=0.2 max=1 default=0.88 label="Paint coverage"
uniform float uSpeed;           // @control min=0 max=2 default=0.6 label="Light drift"`,
    HASH,
    NOISE,
    ROTATE,
    OKLAB_MIX,
    `vec3 pickImpasto(float h, float mixSeed) {
  vec3 base = h < 0.45 ? uColorA : (h < 0.8 ? uColorB : uColorC);
  vec3 buddy = h < 0.45 ? uColorB : (h < 0.8 ? uColorC : uColorA);
  return oklabMix(base, buddy, smoothstep(0.2, 0.85, mixSeed) * 0.65);
}

// Height and capsule mask of one dab in local coords q (along x, across y).
float dabHeight(vec2 q, vec2 halfSize, vec2 seed, float mask) {
  vec2 d = abs(q) - halfSize;
  float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  float inside = clamp(-sd / min(halfSize.x, halfSize.y), 0.0, 1.0);
  // Paint piles up into a rim berm just inside the edge and settles slightly hollow in the middle.
  float berm = exp(-pow((inside - 0.16) / 0.18, 2.0)) * 0.55;
  float crown = smoothstep(0.0, 0.55, inside) * 0.65;
  // Longitudinal bristle grooves running along the stroke.
  float groove = vnoise(vec2(q.x * 4.0 + seed.x * 13.0, q.y * 28.0 + seed.y * 29.0));
  float fine = vnoise(vec2(q.x * 8.0 + seed.y * 7.0, q.y * 54.0));
  float ridge = (groove * 0.7 + fine * 0.3 - 0.5) * uBristles * smoothstep(0.02, 0.2, inside);
  return (crown + berm + ridge) * uThickness * mask;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float px = 1.0 / iResolution.y;
  vec2 sc = p * uScale;
  float cellPx = px * uScale;

  // Woven linen ground: intersecting warp and weft threads.
  vec2 weave = fragCoord * 0.42;
  float warp = 0.5 + 0.5 * sin(weave.x + 0.5 * sin(weave.y * 0.25));
  float weft = 0.5 + 0.5 * sin(weave.y + 0.5 * sin(weave.x * 0.25));
  float thread = mix(warp, weft, step(fract((weave.x + weave.y) / 6.28318), 0.5));
  float linenTooth = (thread - 0.5) * 0.14 * uWeave + (vnoise(fragCoord * 0.12) - 0.5) * 0.06 * uWeave;
  vec3 linen = clamp(uBackground * (1.0 + linenTooth), 0.0, 1.0);

  // Smooth directional flow evaluated once per pixel for stroke orientation.
  float baseFlow = vnoise(sc * 0.26) * 6.2831853;

  // Three staggered dab layers checked top-down so opaque top dabs skip deeper layers.
  float topMask = 0.0;
  vec3 topCol = linen;
  vec2 topQ = vec2(0.0);
  vec2 topSize = vec2(0.5);
  vec2 topSeed = vec2(0.0);
  vec2 topCell = vec2(0.0);
  float topLayer = 0.0;
  float topAngle = 0.0;
  float topScore = -1.0;

  for (int layer = 2; layer >= 0; layer--) {
    float fl = float(layer);
    if (topMask >= 0.99 && topScore >= fl + 1.0) break;
    vec2 g = sc + vec2(fl * 0.37, fl * 0.61);
    vec2 base = floor(g - 0.5);
    for (int j = 0; j <= 1; j++) {
      for (int i = 0; i <= 1; i++) {
        vec2 cell = base + vec2(float(i), float(j));
        float present = hash12(cell * 1.73 + fl * 19.1);
        if (present > uCoverage) continue;
        float order = fl + present * 0.85;
        if (order <= topScore) continue;
        vec2 h2 = hash22(cell + fl * 31.7 + 2.3);
        vec2 centre = cell + 0.22 + 0.56 * h2;
        vec2 delta = g - centre;
        if (dot(delta, delta) > 0.64) continue;
        float flow = baseFlow + (h2.x - 0.5) * 0.65 + fl * 0.15;
        vec2 q = rot(-flow) * delta;
        vec2 halfSize = vec2(0.4 + 0.18 * h2.x, 0.18 + 0.09 * h2.y);
        vec2 d = abs(q) - halfSize;
        float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
        float mask = 1.0 - smoothstep(-cellPx * 1.3, cellPx * 1.3, sd);
        if (mask > 0.02) {
          topMask = max(topMask, mask);
          topQ = q;
          topSize = halfSize;
          topSeed = h2;
          topCell = cell;
          topLayer = fl;
          topAngle = flow;
          topScore = order;
        }
      }
    }
    if (topMask >= 0.99) break;
  }

  vec3 dabCol = linen;
  if (topMask > 0.01) {
    float streak = vnoise(vec2(topQ.x * 1.8 + topSeed.x * 9.0, topQ.y * 7.0 + topSeed.y * 5.0));
    vec3 baseCol = pickImpasto(hash12(topCell * 3.17 + topLayer * 11.3), streak);
    float topH = dabHeight(topQ, topSize, topSeed, topMask);
    float eps = max(cellPx * 1.4, 0.01);
    float hx = dabHeight(topQ + vec2(eps, 0.0), topSize, topSeed, topMask) - topH;
    float hy = dabHeight(topQ + vec2(0.0, eps), topSize, topSeed, topMask) - topH;
    vec2 gradWorld = rot(topAngle) * (vec2(hx, hy) / eps);
    vec3 n = normalize(vec3(-gradWorld * 0.85, 1.0));
    float lightAng = 2.1 + 0.55 * sin(6.2831853 * iTime / 8.0) * uSpeed;
    vec3 light = normalize(vec3(cos(lightAng) * 0.7, sin(lightAng) * 0.7, 1.0));
    float diff = 0.68 + 0.36 * max(dot(n, light), 0.0);
    vec3 halfVec = normalize(light + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(n, halfVec), 0.0), 34.0) * uGloss * 0.65;
    float sheen = pow(max(dot(n, halfVec), 0.0), 8.0) * uGloss * 0.12;
    dabCol = clamp(baseCol * diff + vec3(spec + sheen), 0.0, 1.0);
  }

  float outAlpha = mix(topMask, 1.0, uBackgroundAlpha);
  vec3 outRgb = mix(dabCol, mix(linen, dabCol, topMask), uBackgroundAlpha);
  fragColor = vec4(outRgb, outAlpha);
}`,
  ),
  presets: [
    { name: "Starry swirl", values: { uColorA: [0.09, 0.22, 0.58], uColorB: [0.96, 0.74, 0.16], uColorC: [0.35, 0.72, 0.88], uScale: 9 } },
    { name: "Palette knife", values: { uThickness: 1.65, uBristles: 0.2, uGloss: 0.9, uScale: 5 } },
    { name: "Warm ochre", values: { uColorA: [0.76, 0.34, 0.14], uColorB: [0.91, 0.68, 0.26], uColorC: [0.22, 0.28, 0.24], uBackground: [0.94, 0.9, 0.82] } },
    { name: "Scattered overlay", values: { uCoverage: 0.52, uBackgroundAlpha: 0 } },
  ],
};

export const acrylicPour: ShaderEffect = {
  kind: "shader",
  id: "acrylic-pour",
  name: "Acrylic pour",
  description: "Fluid-art pour and combed Ebru marbling: rich pigment bands swirling in Oklab space and blooming into Voronoi silicone cells with fine lacing.",
  category: "organic",
  tags: ["paint", "painting", "acrylic", "pour", "marbling", "fluid", "cells", "organic", "background", "artistic"],
  source: glsl(
    `// Acrylic pour: domain-warped pigment bands with combed Ebru curls and Voronoi silicone cell lacing.
uniform vec3 uColorA;   // @control color default=#0F172A label="Base pigment"
uniform vec3 uColorB;   // @control color default=#06B6D4 label="Pour colour 1"
uniform vec3 uColorC;   // @control color default=#EC4899 label="Pour colour 2"
uniform vec3 uLace;     // @control color default=#FFFBEB label="Cell lacing"
uniform float uScale;   // @control min=1 max=10 default=3.5 label="Scale"
uniform float uCells;   // @control min=0 max=1 default=0.65 label="Silicone cells"
uniform float uComb;    // @control min=0 max=2 default=0.8 label="Combed curls"
uniform float uGloss;   // @control min=0 max=1 default=0.6 label="Wet sheen"
uniform float uSpeed;   // @control min=0 max=1.5 default=0.25 label="Flow speed"`,
    HASH,
    NOISE,
    FBM,
    OKLAB_MIX,
    `vec3 pourBand(float v) {
  float f = fract(v);
  if (f < 0.33) return oklabMix(uColorA, uColorB, smoothstep(0.0, 0.33, f));
  if (f < 0.66) return oklabMix(uColorB, uColorC, smoothstep(0.33, 0.66, f));
  return oklabMix(uColorC, uColorA, smoothstep(0.66, 1.0, f));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y * uScale;
  float t = iTime * uSpeed;

  // Fluid pour domain warp plus combed Ebru wave curls.
  vec2 q = vec2(fbm(p + vec2(0.0, t * 0.4), 4), fbm(p + vec2(5.2, 1.3 - t * 0.3), 4));
  vec2 combed = p + q * 1.65;
  combed.y += uComb * 0.28 * sin(combed.x * 5.2 + 1.4 * sin(combed.y * 2.4 + t * 0.5));
  combed.x += uComb * 0.18 * cos(combed.y * 4.1 - t * 0.3);
  float swirl = fbm(combed, 3);
  vec3 basePaint = pourBand(swirl * 2.4 + combed.x * 0.16);

  // Voronoi silicone cells: F1 distance & edge gap F2 - F1 in warped space.
  vec2 cp = (p + q * 0.6) * 2.4;
  vec2 baseCell = floor(cp);
  float f1 = 1e9;
  float f2 = 1e9;
  vec2 bestId = baseCell;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 c = baseCell + vec2(float(i), float(j));
      vec2 h = hash22(c + 13.7);
      vec2 site = c + 0.2 + 0.6 * h + 0.08 * vec2(sin(t * 0.9 + h.x * 6.28), cos(t * 0.8 + h.y * 6.28));
      float d = distance(cp, site);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        bestId = c;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }

  float cellSeed = hash12(bestId * 2.31 + 4.1);
  float activeCell = step(1.0 - uCells * 0.88, cellSeed) * smoothstep(0.15, 0.75, swirl);
  float edge = f2 - f1;
  float cellBody = smoothstep(0.05, 0.16, edge) * activeCell;
  float laceRim = smoothstep(0.0, 0.045, edge) * (1.0 - smoothstep(0.045, 0.13, edge)) * activeCell;
  vec3 innerCell = pourBand(cellSeed * 2.7 + f1 * 0.85 + 0.35);

  vec3 col = mix(basePaint, innerCell, cellBody * 0.92);
  col = oklabMix(col, uLace, laceRim * 0.78);

  // Wet meniscus sheen along cell rims and flow ridges.
  float ridge = smoothstep(0.06, 0.0, abs(fract(swirl * 2.4 + combed.x * 0.16) - 0.5)) * 0.35 + laceRim;
  col = min(col + vec3(ridge * uGloss * 0.24), vec3(1.0));
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "Ocean cells", values: { uColorA: [0.03, 0.14, 0.26], uColorB: [0.04, 0.68, 0.78], uColorC: [0.78, 0.93, 0.96], uLace: [1, 1, 1] } },
    { name: "Turkish Ebru", values: { uComb: 1.85, uCells: 0.15, uColorA: [0.11, 0.18, 0.36], uColorB: [0.85, 0.25, 0.22], uColorC: [0.94, 0.76, 0.25] } },
    { name: "Magma pour", values: { uColorA: [0.07, 0.05, 0.06], uColorB: [0.92, 0.24, 0.06], uColorC: [0.99, 0.76, 0.18], uLace: [1, 0.95, 0.75], uCells: 0.85 } },
    { name: "Pastel swipe", values: { uColorA: [0.96, 0.82, 0.86], uColorB: [0.58, 0.86, 0.88], uColorC: [0.78, 0.7, 0.96], uLace: [1, 0.99, 0.98], uComb: 1.2 } },
  ],
};

export const watercolorBloom: ShaderEffect = {
  kind: "shader",
  id: "watercolor-bloom",
  name: "Watercolour bloom",
  description: "Wet-on-wet pigment blossoms expanding with jagged cauliflower backruns, dark pooled drying edges and cold-press paper granulation.",
  category: "overlay",
  tags: ["paint", "painting", "watercolour", "watercolor", "wash", "bloom", "wet-on-wet", "pigment", "paper", "overlay", "background", "artistic"],
  transparent: true,
  loop: 10,
  source: glsl(
    `// Watercolour bloom: staggered wet-on-wet pigment washes with cauliflower backruns and pooled rims.
uniform vec3 uColorA;           // @control color default=#2563EB label="Ultramarine"
uniform vec3 uColorB;           // @control color default=#E11D48 label="Alizarin crimson"
uniform vec3 uColorC;           // @control color default=#F59E0B label="Raw sienna"
uniform vec3 uBackground;       // @control color default=#FAF6EE label="Cold-press paper"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=0 label="Background opacity"
uniform float uSpread;          // @control min=0.3 max=1.8 default=1 label="Wash spread"
uniform float uEdges;           // @control min=0 max=2 default=1.1 label="Pooled rims"
uniform float uGranulation;     // @control min=0 max=1 default=0.6 label="Paper granulation"
uniform float uCauliflower;     // @control min=0 max=1 default=0.55 label="Backrun blooms"
uniform bool uAnimate;          // @control default=true label="Animate"
uniform float uProgress;        // @control min=0 max=1 default=0.65 label="Progress (when still)"`,
    HASH,
    NOISE,
    FBM,
    `vec3 pickPigment(int i) {
  int k = i % 3;
  return k == 0 ? uColorA : (k == 1 ? uColorB : uColorC);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float px = 1.0 / iResolution.y;
  float aspect = iResolution.x / iResolution.y;
  float baseT = uAnimate ? fract(iTime / 10.0) : uProgress;

  // Cold-press paper tooth and cotton fibres, computed once per pixel.
  float tooth = fbm(fragCoord / 5.0, 3);
  float fibre = vnoise(fragCoord * 0.45);
  float gran = (tooth * 0.7 + fibre * 0.3 - 0.5) * uGranulation;
  float warpA = fbm(p * 3.2 + 1.7, 3) - 0.5;
  float warpB = fbm(p * 6.5 + 8.3, 3) - 0.5;

  // Subtractive Beer-Lambert pigment accumulator over white paper.
  vec3 tintAcc = vec3(1.0);
  float totalCover = 0.0;

  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float age = fract(baseT + fi * 0.2);
    // Smooth fade-in and dry-out at the wrap boundary so every blossom loops seamlessly.
    float lifeAlpha = smoothstep(0.0, 0.1, age) * (1.0 - smoothstep(0.82, 1.0, age));
    if (lifeAlpha <= 0.002) continue;

    vec2 h = hash22(vec2(fi * 3.7 + 1.1, 9.2));
    vec2 centre = vec2((h.x - 0.5) * aspect * 0.68, (h.y - 0.5) * 0.62);
    vec2 d = p - centre;
    float radius = (0.1 + 0.34 * sqrt(age)) * uSpread;
    if (dot(d, d) > (radius + 0.25) * (radius + 0.25)) continue;

    float ang = atan(d.y, d.x);
    float lobe = sin(ang * (3.0 + floor(h.x * 4.0)) + fi * 2.1) * 0.035
               + cos(ang * 7.0 - fi * 1.3) * 0.018;
    float backrun = (warpA * 0.14 + warpB * 0.07) * (0.4 + 0.9 * uCauliflower);
    float dist = length(d) - radius - (lobe * uCauliflower + backrun) * uSpread;

    float cover = clamp(0.5 - dist / (14.0 * px), 0.0, 1.0) * lifeAlpha;
    if (cover <= 0.001) continue;

    // Pigment concentrates along the drying rim (coffee-ring effect) and in paper hollows.
    float rimBand = exp(-pow((dist + 0.012) / 0.018, 2.0)) * uEdges;
    float wetCore = smoothstep(0.0, -radius * 0.65, dist) * 0.35;
    float density = clamp(0.55 + rimBand * 0.85 - wetCore + gran * 0.85, 0.15, 1.8) * cover;

    vec3 pig = clamp(pickPigment(i), vec3(0.03), vec3(0.98));
    tintAcc *= mix(vec3(1.0), pow(pig, vec3(density * 1.15)), clamp(cover * 0.92, 0.0, 1.0));
    totalCover = clamp(totalCover + cover * (0.7 + 0.3 * rimBand) * (1.0 - totalCover * 0.6), 0.0, 1.0);
  }

  vec3 paper = clamp(uBackground * (1.0 - 0.05 * (tooth - 0.5)), 0.0, 1.0);
  vec3 onClear = clamp(tintAcc, 0.0, 1.0);
  vec3 onPaper = paper * tintAcc;
  float outA = mix(totalCover, 1.0, uBackgroundAlpha);
  vec3 outRgb = mix(onClear, onPaper, uBackgroundAlpha);
  fragColor = vec4(outRgb, outA);
}`,
  ),
  presets: [
    { name: "With background", values: { uBackgroundAlpha: 1 } },
    { name: "Indigo & ochre", values: { uColorA: [0.1, 0.18, 0.42], uColorB: [0.78, 0.54, 0.18], uColorC: [0.22, 0.42, 0.48], uBackgroundAlpha: 1 } },
    { name: "Sumi ink wash", values: { uColorA: [0.08, 0.08, 0.1], uColorB: [0.22, 0.23, 0.26], uColorC: [0.42, 0.4, 0.38], uGranulation: 0.85 } },
    { name: "Still wash", values: { uAnimate: false, uProgress: 0.55, uBackgroundAlpha: 1 } },
  ],
};

export const craquelure: ShaderEffect = {
  kind: "shader",
  id: "craquelure",
  name: "Craquelure",
  description: "Aged oil varnish and ceramic crackle glaze with concave cupped islands catching side light, fine secondary hairline cracks, amber patina and optional kintsugi gold inlay.",
  category: "organic",
  tags: ["paint", "painting", "craquelure", "crackle", "cracks", "glaze", "varnish", "kintsugi", "gold", "organic", "background", "texture"],
  loop: 10,
  source: glsl(
    `// Craquelure: two-scale Voronoi crackle glaze with cupped island normals, amber patina and kintsugi gold.
uniform vec3 uBackground; // @control color default=#1B3B36 label="Glaze colour"
uniform vec3 uUndercoat;  // @control color default=#D6C7B2 label="Ground / crack floor"
uniform vec3 uGold;       // @control color default=#F5C451 label="Gold inlay"
uniform float uInlay;     // @control min=0 max=1 default=0 label="Kintsugi gold"
uniform float uScale;     // @control min=2 max=20 default=7 label="Crack scale"
uniform float uFine;      // @control min=0 max=1 default=0.65 label="Hairline cracks"
uniform float uCurl;      // @control min=0 max=1.5 default=0.75 label="Cupped rim relief"
uniform float uPatina;    // @control min=0 max=1 default=0.5 label="Ageing & varnish"
uniform float uGloss;     // @control min=0 max=1 default=0.65 label="Glaze sheen"
uniform float uSpeed;     // @control min=0 max=2 default=0.5 label="Light sweep"`,
    HASH,
    NOISE,
    FBM,
    ROTATE,
    `// Voronoi distance to nearest cell border (x), edge direction (yz), and winning cell hash (w).
vec4 crackField(vec2 x) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  vec2 mg = vec2(0.0);
  vec2 mr = vec2(0.0);
  vec2 mid = n;
  float md = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 cell = n + g;
      vec2 o = 0.18 + 0.64 * hash22(cell);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md) {
        md = d;
        mr = r;
        mg = g;
        mid = cell;
      }
    }
  }
  md = 8.0;
  vec2 edgeDir = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = mg + vec2(float(i), float(j));
      vec2 o = 0.18 + 0.64 * hash22(n + g);
      vec2 r = g + o - f;
      if (dot(mr - r, mr - r) > 1e-5) {
        vec2 dir = normalize(r - mr);
        float d = dot(0.5 * (mr + r), dir);
        if (d < md) {
          md = d;
          edgeDir = dir;
        }
      }
    }
  }
  return vec4(md, edgeDir, hash12(mid * 3.17 + 1.9));
}

// Fast 1-pass Voronoi F2 - F1 for secondary hairline cracks.
float fineCracks(vec2 x) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float f1 = 8.0;
  float f2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 r = g + 0.2 + 0.6 * hash22(n + g) - f;
      float d = dot(r, r);
      if (d < f1) {
        f2 = f1;
        f1 = d;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return sqrt(f2) - sqrt(f1);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float px = 1.0 / iResolution.y * uScale;
  vec2 warp = vec2(fbm(p * 3.0 + 2.1, 2), fbm(p * 3.0 + 7.4, 2)) - 0.5;
  vec2 sp = p * uScale + warp * 0.42;

  vec4 c1 = crackField(sp);
  float w1 = max(0.028, 1.4 * px);
  float crack1 = 1.0 - smoothstep(w1 * 0.45, w1, c1.x);

  float crack2 = 0.0;
  if (uFine > 0.01 && crack1 < 0.99) {
    vec2 sp2 = rot(c1.w * 3.14159) * (sp * 2.2 + c1.w * 7.3);
    float d2 = fineCracks(sp2);
    float w2 = max(0.022, 1.4 * px);
    crack2 = (1.0 - smoothstep(w2 * 0.35, w2, d2)) * uFine * smoothstep(0.25, 0.7, c1.w);
  }
  float fissure = max(crack1, crack2 * 0.75);

  // Concave island cupping: tiles slope slightly up toward each crack rim.
  float rimSlope = exp(-c1.x * 5.0) * uCurl * 0.95;
  vec3 n = normalize(vec3(-c1.yz * rimSlope, 1.0));

  float lightAng = 2.0 + 0.55 * sin(6.2831853 * iTime / 10.0) * uSpeed;
  vec3 light = normalize(vec3(cos(lightAng) * 0.72, sin(lightAng) * 0.72, 1.0));
  float diff = 0.72 + 0.35 * max(dot(n, light), 0.0);
  vec3 halfVec = normalize(light + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(n, halfVec), 0.0), 42.0) * uGloss * 0.55;

  // Age patina: ambered varnish & dirt settled along cracks and varied subtly per island.
  float age = vnoise(p * 4.5 + 11.0) * 0.65 + vnoise(p * 11.0 + 3.0) * 0.35;
  vec3 islandTint = uBackground * (0.93 + 0.14 * c1.w) * (1.0 - uPatina * 0.22 * age);
  islandTint = mix(islandTint, islandTint * vec3(0.75, 0.66, 0.52), exp(-c1.x * 12.0) * uPatina * 0.65);
  vec3 glazeCol = clamp(islandTint * diff + vec3(spec) * (1.0 - fissure), 0.0, 1.0);

  // Crack floor vs raised gold kintsugi seam.
  vec3 floorCol = uUndercoat * (0.7 + 0.3 * age);
  float goldMask = clamp(crack1 * uInlay + crack2 * uInlay * 0.45, 0.0, 1.0);
  float goldSpec = pow(max(dot(n, halfVec), 0.0), 18.0) * 0.65;
  vec3 goldCol = clamp(uGold * (0.78 + 0.45 * max(dot(n, light), 0.0)) + vec3(goldSpec), 0.0, 1.0);

  vec3 col = mix(glazeCol, floorCol, fissure * (1.0 - goldMask));
  col = mix(col, goldCol, goldMask);
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "Old Master oil", values: { uBackground: [0.36, 0.25, 0.16], uUndercoat: [0.88, 0.82, 0.7], uInlay: 0, uPatina: 0.75, uFine: 0.85 } },
    { name: "Kintsugi celadon", values: { uBackground: [0.54, 0.67, 0.61], uUndercoat: [0.22, 0.2, 0.18], uInlay: 1, uFine: 0.4, uScale: 5 } },
    { name: "Raku ceramic", values: { uBackground: [0.91, 0.88, 0.82], uUndercoat: [0.1, 0.09, 0.09], uInlay: 0, uPatina: 0.35, uGloss: 0.9 } },
    { name: "Sun-baked fresco", values: { uBackground: [0.82, 0.58, 0.43], uUndercoat: [0.95, 0.91, 0.84], uGloss: 0.1, uCurl: 1.1 } },
  ],
};

export const imageImpasto: ShaderEffect = {
  kind: "shader",
  id: "image-impasto",
  name: "Impasto",
  description: "A picture repainted in thick, edge-following oil brushstrokes with 3D bristle ridges, wet sheen and subtle canvas tooth.",
  category: "image",
  video: "filter",
  tags: ["image", "paint", "painting", "painterly", "impasto", "oil-paint", "brush", "brushstroke", "canvas", "filter", "artistic"],
  source: glsl(
    `// Image impasto: brushstrokes oriented along local image tangents, shaded in 3D with bristle grooves and canvas tooth.
uniform sampler2D uImage;  // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.portrait} label="Image"
uniform float uStroke;     // @control min=4 max=32 default=12 label="Brush size (px)"
uniform float uRelief;     // @control min=0 max=2 default=1 label="Paint thickness"
uniform float uBristles;   // @control min=0 max=1 default=0.7 label="Bristle detail"
uniform float uGloss;      // @control min=0 max=1 default=0.55 label="Wet sheen"
uniform float uCanvas;     // @control min=0 max=1 default=0.35 label="Canvas tooth"
uniform float uLight;      // @control min=0 max=360 default=135 label="Light angle (°)"
uniform float uSaturation; // @control min=0 max=2 default=1.2 label="Pigment richness"
${BOIL_CONTROL}
${BACKDROP_CONTROLS}`,
    HASH,
    NOISE,
    ROTATE,
    PICTURE,
    LUMA,
    BOIL,
    `// Local edge tangent from a 4-tap luma gradient around uv.
float edgeAngle(vec2 uv, vec2 stepUv) {
  float gx = luma(picture(uImage, uv + vec2(stepUv.x, 0.0))) - luma(picture(uImage, uv - vec2(stepUv.x, 0.0)));
  float gy = luma(picture(uImage, uv + vec2(0.0, stepUv.y))) - luma(picture(uImage, uv - vec2(0.0, stepUv.y)));
  vec2 g = vec2(gx, gy);
  return dot(g, g) > 1e-5 ? atan(g.x, -g.y) : 0.45;
}

float strokeHeight(vec2 q, vec2 halfSize, vec2 seed, float mask) {
  vec2 d = abs(q) - halfSize;
  float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  float inside = clamp(-sd / min(halfSize.x, halfSize.y), 0.0, 1.0);
  float berm = exp(-pow((inside - 0.18) / 0.2, 2.0)) * 0.45;
  float crown = smoothstep(0.0, 0.6, inside) * 0.6;
  float ridge = (vnoise(vec2(q.x * 4.0 + seed.x * 11.0, q.y * 26.0 + seed.y * 17.0)) - 0.5) * uBristles * smoothstep(0.05, 0.25, inside);
  return (crown + berm + ridge) * uRelief * mask;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fitCoverUV(uImage, fragCoord / iResolution.xy);
  vec4 pic = pictureRGBA(uImage, uv);
  vec2 seed = boilSeed();

  // Keep strokes crisp even on small thumbnails while reading as bold dabs at HD.
  float sc = uStroke * clamp(iResolution.y / 360.0, 0.35, 1.0);
  vec2 grid = (fragCoord + seed) / sc;
  vec2 stepUv = (sc * 0.6) / iResolution.xy;
  float pxCell = 1.0 / sc;
  float baseAngle = edgeAngle(uv, stepUv);

  float bestScore = -1.0;
  float dabMask = 0.0;
  vec2 bestQ = vec2(0.0);
  vec2 bestHalf = vec2(0.5);
  vec2 bestSeed = vec2(0.0);
  vec2 bestCellUv = uv;
  float bestAng = baseAngle;

  for (int layer = 1; layer >= 0; layer--) {
    float fl = float(layer);
    vec2 g = grid + vec2(fl * 0.48, fl * 0.53);
    vec2 base = floor(g - 0.5);
    for (int j = 0; j <= 1; j++) {
      for (int i = 0; i <= 1; i++) {
        vec2 cell = base + vec2(float(i), float(j));
        float score = fl + hash12(cell * 1.91 + fl * 17.3);
        if (score <= bestScore) continue;
        vec2 h = hash22(cell + fl * 29.1 + seed * 0.1);
        vec2 centre = cell + 0.22 + 0.56 * h;
        vec2 delta = g - centre;
        if (dot(delta, delta) > 0.72) continue;
        float ang = baseAngle + (h.x - 0.5) * 0.4;
        vec2 q = rot(-ang) * delta;
        vec2 halfSize = vec2(0.48 + 0.2 * h.x, 0.22 + 0.08 * h.y);
        vec2 d = abs(q) - halfSize;
        float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
        float mask = 1.0 - smoothstep(-pxCell, pxCell, sd);
        if (mask > 0.05) {
          bestScore = score;
          dabMask = mask;
          bestQ = q;
          bestHalf = halfSize;
          bestSeed = h;
          bestCellUv = fitCoverUV(uImage, (centre - vec2(fl * 0.48, fl * 0.53)) * sc / iResolution.xy);
          bestAng = ang;
        }
      }
    }
    if (dabMask >= 0.99) break;
  }

  vec4 dabSrc = dabMask > 0.05 ? mix(pictureRGBA(uImage, bestCellUv), pic, 0.35) : pic;
  vec3 baseCol = mix(pic.rgb * 0.9, dabSrc.rgb, dabMask);
  float l = luma(baseCol);
  vec3 pigment = clamp(mix(vec3(l), baseCol, uSaturation), 0.0, 1.0);

  // 3D normal from dab relief + subtle woven canvas tooth, evaluated once for the winning dab.
  vec2 weave = fragCoord * 0.5;
  float tooth = (sin(weave.x) * sin(weave.y)) * 0.06 * uCanvas;
  vec2 gradWorld = vec2(0.0);
  if (dabMask > 0.05) {
    float dabH = strokeHeight(bestQ, bestHalf, bestSeed, dabMask);
    float eps = max(1.2 * pxCell, 0.03);
    float hx = strokeHeight(bestQ + vec2(eps, 0.0), bestHalf, bestSeed, dabMask) - dabH;
    float hy = strokeHeight(bestQ + vec2(0.0, eps), bestHalf, bestSeed, dabMask) - dabH;
    gradWorld = rot(bestAng) * (vec2(hx, hy) / eps);
  }
  vec3 n = normalize(vec3(-gradWorld * 0.9 - vec2(cos(weave.x), cos(weave.y)) * 0.15 * uCanvas, 1.0));

  float la = radians(uLight);
  vec3 light = normalize(vec3(cos(la) * 0.75, sin(la) * 0.75, 1.0));
  float diff = 0.74 + 0.32 * max(dot(n, light), 0.0);
  vec3 halfVec = normalize(light + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(n, halfVec), 0.0), 32.0) * uGloss * 0.55 * dabMask;

  vec3 col = clamp(pigment * diff * (1.0 - tooth) + vec3(spec), 0.0, 1.0);
  float outAlpha = clamp(max(pic.a, dabMask * dabSrc.a), 0.0, 1.0);
  fragColor = vec4(col, outAlpha);
}`,
  ),
  presets: [
    { name: "Heavy knife", values: { uStroke: 18, uRelief: 1.7, uBristles: 0.25, uGloss: 0.85 } },
    { name: "Post-impressionist", values: { uStroke: 10, uSaturation: 1.45, uRelief: 1.25, uBristles: 0.9 } },
    { name: "Dry brush on linen", values: { uCanvas: 0.85, uGloss: 0.1, uRelief: 0.6, uSaturation: 0.9 } },
    { name: "Animated paint", values: { uBoil: 6, uStroke: 14 } },
  ],
};

export const imagePointillism: ShaderEffect = {
  kind: "shader",
  id: "image-pointillism",
  name: "Pointillism & gouache",
  description: "A picture built from discrete pigment dabs over toned paper: either neo-impressionist optical colour-split pointillism or flat matte poster gouache.",
  category: "image",
  video: "filter",
  tags: ["image", "paint", "painting", "painterly", "pointillism", "gouache", "dots", "impressionist", "stipple", "filter", "artistic"],
  source: glsl(
    `// Pointillism & gouache: multi-layer pigment dabs over toned ground, splitting chroma in Oklab or laying matte gouache.
uniform sampler2D uImage;  // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform int uStyle;        // @control min=0 max=1 default=0 label="Style (0 pointillism, 1 poster gouache)"
uniform float uDabSize;    // @control min=3 max=24 default=7 label="Dab size (px)"
uniform float uVibration;  // @control min=0 max=1 default=0.65 label="Optical colour split"
uniform float uCoverage;   // @control min=0.3 max=1 default=0.82 label="Dab density"
uniform vec3 uGround;      // @control color default=#EFE8D8 label="Toned ground"
uniform float uChalk;      // @control min=0 max=1 default=0.45 label="Matte chalkiness"
${BOIL_CONTROL}
${BACKDROP_CONTROLS}`,
    HASH,
    NOISE,
    ROTATE,
    OKLAB_MIX,
    PICTURE,
    BOIL,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fitCoverUV(uImage, fragCoord / iResolution.xy);
  vec4 pic = pictureRGBA(uImage, uv);
  vec2 seed = boilSeed();

  float sz = uDabSize * clamp(iResolution.y / 360.0, 0.4, 1.0);
  vec2 grid = (fragCoord + seed) / sz;
  float pxCell = 1.0 / sz;

  float dabCover = 0.0;
  float topScore = -1.0;
  vec2 bestCell = vec2(0.0);
  vec3 bestH = vec3(0.0);
  float bestLayer = 0.0;
  vec2 bestCentre = vec2(0.0);
  float bestSd = 0.0;

  for (int layer = 2; layer >= 0; layer--) {
    float fl = float(layer);
    vec2 g = grid + vec2(fl * 0.41, fl * 0.67);
    vec2 base = floor(g - 0.5);
    for (int j = 0; j <= 1; j++) {
      for (int i = 0; i <= 1; i++) {
        vec2 cell = base + vec2(float(i), float(j));
        float hz = hash12(cell * 2.13 + fl * 13.7);
        if (hz > uCoverage) continue;
        float order = fl + hz * 0.8;
        if (order <= topScore) continue;
        vec2 hxy = hash22(cell + fl * 23.1 + seed * 0.1);
        vec2 centre = cell + 0.22 + 0.56 * hxy;
        vec2 delta = g - centre;
        float ang = (hxy.x - 0.5) * (uStyle == 0 ? 1.8 : 2.8);
        vec2 q = rot(-ang) * delta;
        // Pointillism uses small round/oval dots; gouache uses broader rectangular-oval dabs.
        vec2 radii = uStyle == 0 ? vec2(0.4 + 0.12 * hxy.x, 0.32 + 0.09 * hxy.y) : vec2(0.52 + 0.18 * hxy.x, 0.34 + 0.12 * hxy.y);
        vec2 r = q / radii;
        float sd = (length(r) - 1.0) * min(radii.x, radii.y);
        float m = 1.0 - smoothstep(-pxCell, pxCell, sd);
        if (m > 0.02) {
          topScore = order;
          dabCover = m;
          bestCell = cell;
          bestH = vec3(hxy, hz);
          bestLayer = fl;
          bestCentre = centre;
          bestSd = sd;
        }
      }
    }
    if (dabCover >= 0.99) break;
  }

  vec3 dabCol = uGround;
  float dabAlpha = 0.0;
  if (dabCover > 0.02) {
    vec2 cellUv = fitCoverUV(uImage, (bestCentre - vec2(bestLayer * 0.41, bestLayer * 0.67)) * sz / iResolution.xy);
    vec4 cPic = mix(pictureRGBA(uImage, cellUv), pic, 0.35);
    dabAlpha = cPic.a;
    if (uStyle == 0) {
      vec3 lab = toOklab(cPic.rgb);
      float split = (bestH.y - 0.5) * 2.0 * uVibration;
      float lShift = (bestH.x - 0.5) * 0.12 * uVibration;
      lab.x = clamp(lab.x + lShift, 0.02, 0.98);
      lab.y += split * 0.09;
      lab.z += (hash12(bestCell * 5.7 + bestLayer) - 0.5) * 0.16 * uVibration;
      dabCol = clamp(fromOklab(lab), 0.0, 1.0);
    } else {
      vec3 flatCol = floor(cPic.rgb * 7.0 + 0.5) / 7.0;
      vec3 chalky = mix(flatCol, mix(flatCol, uGround * 0.95 + 0.05, 0.22), uChalk);
      float edgePool = smoothstep(-0.35, -0.02, bestSd);
      dabCol = clamp(chalky * (1.0 - 0.06 * edgePool), 0.0, 1.0);
    }
  }

  float paperGrain = (vnoise(fragCoord * 0.38) - 0.5) * 0.06 + (hash12(fragCoord) - 0.5) * 0.03;
  vec3 paper = clamp(uGround * (1.0 + paperGrain), 0.0, 1.0);
  vec3 col = mix(paper, dabCol, dabCover);
  float outAlpha = clamp(max(pic.a, dabCover * dabAlpha), 0.0, 1.0);
  fragColor = vec4(col, outAlpha);
}`,
  ),
  presets: [
    { name: "Sunday afternoon", values: { uStyle: 0, uDabSize: 6, uVibration: 0.75, uCoverage: 0.85 } },
    { name: "Poster gouache", values: { uStyle: 1, uDabSize: 12, uChalk: 0.65, uCoverage: 0.92 } },
    { name: "Dark ground", values: { uGround: [0.1, 0.1, 0.12], uCoverage: 0.78, uVibration: 0.8 } },
    { name: "Boiling gouache", values: { uStyle: 1, uDabSize: 11, uBoil: 6 } },
  ],
};

export const transitionBrushWipe: ShaderEffect = {
  kind: "shader",
  id: "transition-brush-wipe",
  name: "Brush wipe",
  description: "Staggered back-and-forth paintbrush passes sweeping across the frame with dry bristle streaks and wet rim highlights, revealing the next picture beneath.",
  category: "transition",
  video: "transition",
  tags: ["transition", "paint", "painting", "brush", "brushstroke", "wipe", "reveal", "image", "slideshow"],
  loop: 4,
  source: glsl(
    `// Brush wipe: boustrophedon paintbrush passes sweep across the frame, laying wet paint that settles into To.
uniform sampler2D uFrom;   // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="From image"
uniform sampler2D uTo;     // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.city} label="To image"
uniform bool uAnimate;     // @control default=true label="Animate"
uniform float uProgress;   // @control min=0 max=1 default=0.5 label="Progress (when still)"
uniform int uStrokes;      // @control min=2 max=10 default=5 label="Brush passes"
uniform float uAngle;      // @control min=-60 max=60 default=-12 label="Stroke angle (°)"
uniform vec3 uPaint;       // @control color default=#F8FAFC label="Wet paint tint"
uniform float uTintAmount; // @control min=0 max=1 default=0.45 label="Fresh paint coat"
uniform float uBristles;   // @control min=0 max=1 default=0.75 label="Dry bristle fringe"
uniform float uGloss;      // @control min=0 max=1 default=0.65 label="Wet rim sheen"
${BACKDROP_CONTROLS}`,
    HASH,
    NOISE,
    ROTATE,
    PICTURE,
    `float progress() {
  return uAnimate ? smoothstep(0.08, 0.92, 0.5 - 0.5 * cos(iTime * 6.2831853 / 4.0)) : uProgress;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float k = progress();
  if (k <= 0.0001) {
    fragColor = pictureRGBA(uFrom, uv);
    return;
  }
  if (k >= 0.9999) {
    fragColor = pictureRGBA(uTo, uv);
    return;
  }

  vec4 fromPic = pictureRGBA(uFrom, uv);
  vec4 toPic = pictureRGBA(uTo, uv);
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float px = 1.0 / iResolution.y;
  vec2 r = rot(radians(-uAngle)) * p;
  float aspect = iResolution.x / iResolution.y;
  float extentX = 0.55 * aspect + 0.45;
  float extentY = 0.58 + 0.3 * abs(sin(radians(uAngle)));

  float strokes = float(uStrokes);
  float bandH = (2.0 * extentY) / strokes;
  float yNorm = (r.y + extentY) / bandH;
  float cover = 0.0;
  float wetRim = 0.0;
  float fresh = 0.0;
  float shadow = 0.0;

  // Check nearest overlapping brush bands.
  int centerRow = int(floor(yNorm));
  for (int dr = -1; dr <= 1; dr++) {
    int row = centerRow + dr;
    if (row < 0 || row >= uStrokes) continue;
    float fr = float(row);
    // Alternating back-and-forth (boustrophedon) stroke schedule.
    float span = 1.0 / (0.65 * strokes + 0.35);
    float t0 = (fr / max(strokes - 1.0, 1.0)) * (1.0 - span);
    float pass = clamp((k - t0) / span, 0.0, 1.0);
    if (pass <= 0.0) continue;

    float dir = mod(fr, 2.0) < 0.5 ? 1.0 : -1.0;
    float headX = mix(-extentX * dir, extentX * dir, smoothstep(0.0, 1.0, pass));
    float rowY = -extentY + (fr + 0.5) * bandH;
    float dy = r.y - rowY;

    // Bristle streaks along the stroke direction.
    float bristle = vnoise(vec2(r.x * 16.0 + fr * 7.1, dy / bandH * 36.0 + fr * 3.7));
    float fineBristle = vnoise(vec2(r.x * 42.0, dy / bandH * 72.0 + 11.3));
    float streak = (bristle * 0.65 + fineBristle * 0.35 - 0.5) * uBristles;

    float halfBand = bandH * (0.64 + 0.14 * streak);
    float edgeY = clamp(0.5 - (abs(dy) - halfBand) / (6.0 * px), 0.0, 1.0);

    float along = (headX - r.x) * dir + streak * 0.24;
    float edgeX = clamp(0.5 + along / (8.0 * px), 0.0, 1.0);
    // Dry bristle breakup right at the brush tip and outer edges.
    float dry = smoothstep(-0.02, 0.14, along) * smoothstep(0.0, 0.18, halfBand - abs(dy));
    float strokeMask = edgeX * edgeY * mix(1.0, smoothstep(-0.1, 0.15, dry + streak * 0.6), uBristles);

    float tipRim = exp(-pow(along / 0.025, 2.0)) * edgeY * step(0.0, pass) * (1.0 - smoothstep(0.92, 1.0, pass));
    float sideRim = exp(-pow((halfBand - abs(dy)) / 0.015, 2.0)) * edgeX;
    wetRim = max(wetRim, max(tipRim, sideRim * 0.6) * (0.6 + 0.4 * bristle));
    fresh = max(fresh, strokeMask * exp(-max(along, 0.0) / 0.35) * (1.0 - smoothstep(0.75, 1.0, k)));
    shadow = max(shadow, exp(-pow((abs(dy) - halfBand - 0.008) / 0.015, 2.0)) * edgeX * 0.28);
    cover = max(cover, strokeMask);
  }

  vec3 freshCol = mix(toPic.rgb, uPaint, fresh * uTintAmount);
  freshCol = min(freshCol + vec3(wetRim * uGloss * 0.35), vec3(1.0));
  vec3 under = fromPic.rgb * (1.0 - shadow * (1.0 - cover));
  vec4 outCol = mix(vec4(under, fromPic.a), vec4(freshCol, toPic.a), cover);
  fragColor = outCol;
}`,
  ),
  presets: [
    { name: "Gesso primer", values: { uPaint: [0.97, 0.96, 0.94], uTintAmount: 0.7, uStrokes: 6 } },
    { name: "Diagonal sweep", values: { uAngle: 28, uStrokes: 4, uBristles: 0.9 } },
    { name: "Direct paint", values: { uTintAmount: 0, uGloss: 0.4, uStrokes: 5 } },
    { name: "Gold glaze", values: { uPaint: [0.96, 0.78, 0.25], uTintAmount: 0.55, uGloss: 0.9 } },
  ],
};

export const stencilSpray: ShaderEffect = {
  kind: "shader",
  id: "stencil-spray",
  name: "Stencil spray",
  description: "Cut-cardboard stencil spray-paint over any title or mask: offset shadow pass, speckled overspray mist, stencil bridges and gravity paint runs.",
  category: "text",
  video: "none",
  tags: ["text", "title", "paint", "painting", "stencil", "spray", "airbrush", "graffiti", "street-art", "drip", "speckle", "mask", "overlay"],
  transparent: true,
  loop: 5,
  source: glsl(
    `// Stencil spray: aerosol mist, cut bridges, speckled overspray halo and paint drips over any text or mask.
uniform sampler2D uText;        // @control filter=linear wrap=clamp default=${textImage("REBEL")} label="Text or mask"
uniform vec3 uPaint;            // @control color default=#EF4444 label="Spray paint"
uniform vec3 uAccent;           // @control color default=#111827 label="Shadow pass"
uniform vec3 uBackground;       // @control color default=#D6D1C7 label="Concrete wall"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=0 label="Background opacity"
uniform float uSize;            // @control min=0.3 max=1 default=0.78 label="Size"
uniform float uOverspray;       // @control min=0 max=1 default=0.6 label="Overspray halo"
uniform float uDrips;           // @control min=0 max=1 default=0.55 label="Paint runs"
uniform float uBridges;         // @control min=0 max=1 default=0.5 label="Stencil bridges"
uniform bool uAnimate;          // @control default=true label="Animate"
uniform float uProgress;        // @control min=0 max=1 default=1 label="Progress (when still)"`,
    HASH,
    NOISE,
    FBM,
    `float letters(vec2 p) {
  vec2 size = vec2(textureSize(uText, 0));
  float aspect = size.x / max(size.y, 1.0);
  float frame = iResolution.x / iResolution.y;
  float h = min(uSize, frame * uSize / aspect);
  vec2 uv = p / vec2(h * aspect, h) + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
  return texture(uText, uv).a;
}

// Stencil cutout with thin cardboard bridges cutting through the mask.
float stencilMask(vec2 p) {
  float m = letters(p);
  if (m <= 0.001 || uBridges <= 0.001) return m;
  float cell = floor(p.x * 11.0);
  float fx = fract(p.x * 11.0);
  float cut = step(0.35, hash12(vec2(cell, 4.7)));
  float gap = smoothstep(0.0, 0.06 * uBridges, abs(fx - 0.5)) + (1.0 - cut);
  return m * clamp(gap, 0.0, 1.0);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float aspect = iResolution.x / iResolution.y;
  float cyc = fract(iTime / 5.0);
  float prog = uAnimate ? smoothstep(0.04, 0.46, cyc) : uProgress;
  float fadeOut = uAnimate ? (1.0 - smoothstep(0.86, 1.0, cyc)) : 1.0;

  // Left-to-right aerosol sweep across the stencil.
  float sweepX = mix(-0.75 * aspect, 0.75 * aspect, prog);
  float swept = smoothstep(sweepX + 0.14, sweepX - 0.06, p.x);

  float mainMask = stencilMask(p);
  float shadowMask = stencilMask(p - vec2(0.014, -0.014));

  // Fine aerosol spatter and soft overspray mist around stencil edges.
  float sprayDot = hash12(fragCoord + 3.1);
  float sprayCloud = fbm(p * 18.0 + 2.3, 3);
  float halo = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.785398;
    halo += letters(p + vec2(cos(a), sin(a)) * 0.026) * 0.65
          + letters(p + vec2(cos(a), sin(a)) * 0.06) * 0.35;
  }
  halo /= 8.0;

  float mist = clamp((halo - mainMask * 0.6) * uOverspray * 1.4, 0.0, 1.0);
  float mistSpeckle = smoothstep(0.35, 0.9, sprayCloud) * step(0.32, sprayDot);
  float mistAlpha = mist * (0.28 + 0.72 * mistSpeckle) * swept;

  float bodyGran = 0.72 + 0.28 * smoothstep(0.15, 0.85, sprayCloud) * (0.65 + 0.35 * sprayDot);
  float mainAlpha = clamp(mainMask * bodyGran * swept, 0.0, 1.0);
  float shadowAlpha = clamp(shadowMask * (1.0 - mainMask * 0.75) * bodyGran * swept * 0.85, 0.0, 1.0);

  // Gravity paint runs creeping down from stencil bottoms.
  float dripAlpha = 0.0;
  if (uDrips > 0.01) {
    float colId = floor(p.x * 28.0);
    vec2 hd = hash22(vec2(colId, 7.9));
    if (hd.x < uDrips * 0.65) {
      float cx = (colId + 0.25 + 0.5 * hd.y) / 28.0;
      float dx = abs(p.x - cx);
      float w = 0.0028 + 0.0025 * hd.x;
      if (dx < w * 1.8) {
        float runProg = uAnimate ? smoothstep(0.22, 0.76, cyc) : uProgress;
        float len = (0.04 + 0.14 * hd.y) * uDrips * runProg;
        // Check if stencil has paint above this pixel within the drip length.
        float aboveA = letters(vec2(cx, p.y + len * 0.45));
        float aboveB = letters(vec2(cx, p.y + len * 0.9));
        float source = max(aboveA, aboveB);
        float tip = 1.0 - smoothstep(0.0, w, dx);
        dripAlpha = source * (1.0 - mainMask) * tip * 0.9;
      }
    }
  }

  vec3 paintCol = uPaint * (0.9 + 0.14 * sprayCloud);
  float inkA = clamp(max(max(mainAlpha, dripAlpha), max(shadowAlpha, mistAlpha)), 0.0, 1.0) * fadeOut;
  vec3 inkRgb = mix(uAccent, paintCol, clamp(max(mainAlpha, max(dripAlpha, mistAlpha * 0.85)) / max(shadowAlpha + mainAlpha + dripAlpha + mistAlpha, 1e-4), 0.0, 1.0));

  // Concrete wall texture when background opacity > 0.
  float wallNoise = fbm(p * 14.0, 3) * 0.08 + (hash12(fragCoord) - 0.5) * 0.04;
  vec3 wall = clamp(uBackground * (0.96 + wallNoise), 0.0, 1.0);
  float outA = mix(inkA, 1.0, uBackgroundAlpha);
  vec3 outRgb = mix(inkRgb, mix(wall, inkRgb, inkA), uBackgroundAlpha);
  fragColor = vec4(outRgb, outA);
}`,
  ),
  presets: [
    { name: "With background", values: { uBackgroundAlpha: 1 } },
    { name: "Neon tag", values: { uPaint: [0.22, 0.95, 0.64], uAccent: [0.95, 0.22, 0.72], uBackground: [0.09, 0.09, 0.12], uBackgroundAlpha: 1, uOverspray: 0.85 } },
    { name: "Clean crate stencil", values: { uPaint: [0.12, 0.12, 0.13], uDrips: 0, uOverspray: 0.2, uBridges: 0.9 } },
    { name: "Held overlay", values: { uAnimate: false, uProgress: 1 } },
  ],
};

/** Paints and painting: impasto, acrylic pour, watercolour bloom, craquelure, painterly filters, brush wipe and stencil spray. */
export const paintShaders: ShaderEffect[] = [
  impastoCanvas,
  acrylicPour,
  watercolorBloom,
  craquelure,
  imageImpasto,
  imagePointillism,
  transitionBrushWipe,
  stencilSpray,
];
