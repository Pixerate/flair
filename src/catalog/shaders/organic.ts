import { FBM, FBM_PERIODIC, glsl, HASH, NOISE, NOISE_PERIODIC, PALETTE } from "../glsl.js";
import type { ShaderEffect } from "../types.js";

export const marble: ShaderEffect = {
  kind: "shader",
  id: "marble",
  name: "Liquid marble",
  description: "Veined marble swirling like ink in water (domain-warped noise).",
  category: "organic",
  tags: ["background", "ink", "liquid", "luxury"],
  source: glsl(
    `// Liquid marble: domain-warped noise swirling like ink in water.
uniform vec3 uStone;    // @control color default=#F5F1E8 label="Stone"
uniform vec3 uVein;     // @control color default=#1F2937 label="Vein"
uniform vec3 uAccent;   // @control color default=#B08D57 label="Accent"
uniform float uSpeed;   // @control min=0 max=1 default=0.15 label="Speed"
uniform float uScale;   // @control min=0.5 max=6 default=2.5 label="Scale"
uniform float uWarp;    // @control min=0 max=8 default=4 label="Warp"`,
    HASH,
    NOISE,
    FBM,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = fragCoord / iResolution.y * uScale;
  float t = iTime * uSpeed;
  vec2 q = vec2(fbm(p + vec2(0.0, t), 5), fbm(p + vec2(5.2, 1.3 - t), 5));
  vec2 r = vec2(fbm(p + uWarp * q + vec2(1.7, 9.2) + 0.3 * t, 5), fbm(p + uWarp * q + vec2(8.3, 2.8), 5));
  float f = fbm(p + uWarp * r, 5);
  float vein = 1.0 - smoothstep(0.0, 0.06, abs(sin(f * 12.0 + r.x * 6.0)));
  vec3 col = mix(uStone, uStone * 0.85, length(q) * 0.6);
  col = mix(col, uAccent, smoothstep(0.55, 0.9, r.y) * 0.5);
  col = mix(col, uVein, vein * 0.85);
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "Nero", values: { uStone: [0.08, 0.08, 0.09], uVein: [0.9, 0.88, 0.82], uAccent: [0.7, 0.55, 0.3] } },
    { name: "Jade", values: { uStone: [0.18, 0.45, 0.35], uVein: [0.85, 0.95, 0.88], uAccent: [0.05, 0.2, 0.15] } },
  ],
};

export const smoke: ShaderEffect = {
  kind: "shader",
  id: "smoke",
  name: "Smoke",
  description: "Billowing smoke or cloud drifting upwards.",
  category: "organic",
  tags: ["background", "atmosphere", "clouds", "mist", "loop"],
  loop: 8,
  source: glsl(
    `// Smoke: billowing fractal noise drifting upwards.
uniform vec3 uBackground; // @control color default=#0B0F19 label="Background"
uniform vec3 uSmoke;      // @control color default=#CBD5E1 label="Smoke"
uniform float uSpeed;     // @control min=0 max=2 default=0.3 label="Speed"
uniform float uDensity;   // @control min=0 max=2 default=1 label="Density"
uniform int uDetail;      // @control min=1 max=8 default=6 label="Detail"`,
    HASH,
    NOISE_PERIODIC,
    FBM_PERIODIC,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = fragCoord / iResolution.y * 3.0;
  float phase = iTime * (uSpeed / 0.3) / 8.0;
  float a = phase * 6.2831853;
  vec2 period = vec2(12.0, 3.0);
  p.y -= phase * period.y;
  vec2 wobble = vec2(cos(a), sin(a)) * 0.35;
  float n = fbmP(p + fbmP(p + wobble, period, uDetail), period, uDetail);
  float body = smoothstep(0.35, 0.85, n) * uDensity;
  float fade = smoothstep(0.0, 0.7, fragCoord.y / iResolution.y + 0.2);
  vec3 col = mix(uBackground, uSmoke, clamp(body * fade, 0.0, 1.0));
  fragColor = vec4(col, 1.0);
}`,
  ),
};

export const lavaLamp: ShaderEffect = {
  kind: "shader",
  id: "lava-lamp",
  name: "Lava lamp",
  description: "Soft metaballs merging and parting as they rise and fall.",
  category: "organic",
  tags: ["background", "playful", "blob", "retro", "loop"],
  loop: 8,
  source: glsl(
    `// Lava lamp: metaballs merging as they rise and fall.
uniform vec3 uBackground; // @control color default=#1A0B2E label="Background"
uniform vec3 uBlobA;      // @control color default=#FF5E8A label="Blob A"
uniform vec3 uBlobB;      // @control color default=#FFB347 label="Blob B"
uniform int uCount;       // @control min=2 max=12 default=7 label="Blobs"
uniform float uSpeed;     // @control min=0 max=2 default=0.5 label="Speed"
uniform float uSize;      // @control min=0.02 max=0.3 default=0.12 label="Size"`,
    HASH,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = fragCoord / iResolution.y;
  float aspect = iResolution.x / iResolution.y;
  float w = iTime * (uSpeed / 0.5) * (6.2831853 / 8.0);
  float field = 0.0;
  float tint = 0.0;
  for (int i = 0; i < 12; i++) {
    if (i >= uCount) break;
    float fi = float(i);
    vec2 seed = hash22(vec2(fi, 7.0));
    float fy = 1.0 + floor(seed.y * 2.0);
    float fx = 1.0 + floor(seed.x * 2.0);
    vec2 c = vec2(seed.x * aspect, 0.5 + 0.45 * sin(w * fy + fi * 2.1));
    c.x += 0.1 * sin(w * fx + fi);
    float r = uSize * (0.7 + 0.6 * seed.y);
    float k = r * r / dot(p - c, p - c);
    field += k;
    tint += k * seed.x;
  }
  float inside = smoothstep(0.9, 1.1, field);
  vec3 blob = mix(uBlobA, uBlobB, clamp(tint / max(field, 1e-3), 0.0, 1.0));
  blob *= 0.85 + 0.15 * smoothstep(1.0, 3.0, field);
  vec3 col = mix(uBackground, blob, inside);
  col += blob * 0.15 * smoothstep(0.3, 0.9, field) * (1.0 - inside);
  fragColor = vec4(col, 1.0);
}`,
  ),
};

export const plasma: ShaderEffect = {
  kind: "shader",
  id: "plasma",
  name: "Plasma",
  description: "The demoscene classic: interfering sine waves through a colour palette.",
  category: "organic",
  tags: ["background", "retro", "psychedelic", "loop"],
  loop: 12.56637,
  source: glsl(
    `// Plasma: interfering sine waves through a cosine palette.
uniform float uScale;   // @control min=1 max=20 default=8 label="Scale"
uniform float uShift;   // @control min=0 max=1 default=0 label="Hue shift"
uniform vec3 uPhase;    // @control min=0 max=1 default=0,0.33,0.67 label="Palette phase"`,
    PALETTE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y * uScale;
  float t = iTime;
  float v = sin(p.x + t);
  v += sin((p.y + t) * 0.5);
  v += sin((p.x + p.y + t) * 0.5);
  vec2 c = p + vec2(sin(t * 0.5), cos(t * 0.5)) * uScale * 0.3;
  v += sin(sqrt(dot(c, c) + 1.0) + t);
  vec3 col = palette(v * 0.25 + uShift, vec3(0.5), vec3(0.5), vec3(1.0), uPhase);
  fragColor = vec4(col, 1.0);
}`,
  ),
};

export const caustics: ShaderEffect = {
  kind: "shader",
  id: "caustics",
  name: "Caustics",
  description: "Light dancing on the floor of a swimming pool.",
  category: "organic",
  tags: ["background", "water", "summer", "calm", "loop"],
  loop: 8,
  source: glsl(
    `// Caustics: light dancing on the floor of a pool.
uniform vec3 uWater;    // @control color default=#0369A1 label="Water"
uniform vec3 uLight;    // @control color default=#E0F2FE label="Light"
uniform float uSpeed;   // @control min=0 max=2 default=0.5 label="Speed"
uniform float uScale;   // @control min=1 max=10 default=4 label="Scale"
uniform float uBright;  // @control min=0 max=2 default=1 label="Brightness"`,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  // After Dave Hoskins' "Tileable water caustic".
  vec2 uv = fragCoord / iResolution.y * uScale * 0.25;
  float w = iTime * (uSpeed / 0.5) * (6.2831853 / 8.0);
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
  vec2 i = p;
  float c = 1.0;
  float inten = 0.005;
  for (int n = 0; n < 5; n++) {
    float mult = n < 2 ? -1.0 : 1.0;
    float tn = 23.0 * (1.0 - 3.5 / float(n + 1)) + w * mult;
    i = p + vec2(cos(tn - i.x) + sin(tn + i.y), sin(tn - i.y) + cos(tn + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tn) / inten), p.y / (cos(i.y + tn) / inten)));
  }
  c /= 5.0;
  c = 1.17 - pow(c, 1.4);
  float light = pow(abs(c), 8.0) * uBright;
  vec3 col = uWater + uLight * clamp(light, 0.0, 1.5);
  fragColor = vec4(col, 1.0);
}`,
  ),
};

export const flames: ShaderEffect = {
  kind: "shader",
  id: "flames",
  name: "Flames",
  description: "A wall of fire licking upwards from the bottom edge.",
  category: "organic",
  tags: ["fire", "energy", "hot", "overlay", "loop"],
  loop: 6,
  source: glsl(
    `// Flames: a wall of fire licking upwards.
uniform vec3 uHot;      // @control color default=#FFF3B0 label="Hot"
uniform vec3 uMid;      // @control color default=#FF7A00 label="Mid"
uniform vec3 uCool;     // @control color default=#7A0000 label="Cool"
uniform float uSpeed;   // @control min=0 max=3 default=1.2 label="Speed"
uniform float uHeight;  // @control min=0.1 max=1.5 default=0.7 label="Height"
uniform vec3 uBackground; // @control color default=#000000 label="Background"`,
    HASH,
    NOISE_PERIODIC,
    FBM_PERIODIC,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec2 p = vec2(fragCoord.x / iResolution.y, uv.y);
  float phase = iTime * (uSpeed / 1.2) / 6.0;
  vec2 period = vec2(16.0, 11.0);
  float n = fbmP(vec2(p.x * 4.0, p.y * 3.0 - phase * period.y), period, 5);
  float heat = (1.0 - uv.y / uHeight) + (n - 0.5) * 1.1;
  heat = clamp(heat, 0.0, 1.0);
  vec3 col = mix(uBackground, uCool, smoothstep(0.05, 0.3, heat));
  col = mix(col, uMid, smoothstep(0.3, 0.6, heat));
  col = mix(col, uHot, smoothstep(0.6, 0.95, heat));
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "Spirit", values: { uHot: [0.85, 1, 1], uMid: [0.2, 0.6, 1], uCool: [0.05, 0.05, 0.4] } },
    { name: "Toxic", values: { uHot: [0.95, 1, 0.7], uMid: [0.4, 0.95, 0.2], uCool: [0.05, 0.25, 0.05] } },
  ],
};

export const meadowBreeze: ShaderEffect = {
  kind: "shader",
  id: "meadow-breeze",
  name: "Meadow breeze",
  description: "Layered sunlit hills, distant misty treeline, and swaying meadow grass with wildflowers and drifting pollen motes.",
  category: "organic",
  tags: ["background", "landscape", "nature", "meadow", "forest", "grass", "wind", "sky"],
  source: glsl(
    `// Meadow breeze: layered sunlit hills, misty treeline, and swaying grass in rolling wind waves.
uniform vec3 uSkyTop;       // @control color default=#4B88C8 label="Sky top"
uniform vec3 uSkyHorizon;   // @control color default=#D8ECFA label="Sky horizon"
uniform vec3 uFoliage;      // @control color default=#3A7D3B label="Foliage"
uniform vec3 uSunColor;     // @control color default=#FFF0C2 label="Sunlight"
uniform float uWindSpeed;   // @control min=0 max=3 default=1.0 label="Wind speed"
uniform float uWindGust;    // @control min=0 max=1 default=0.45 label="Wind gusts"
uniform float uWarmth;      // @control min=0 max=1 default=0.25 label="Light warmth"
uniform float uHaze;        // @control min=0 max=1 default=0.45 label="Haze depth"
uniform float uMotes;       // @control min=0 max=1 default=0.5 label="Pollen motes"
uniform float uWildflowers; // @control min=0 max=1 default=0.45 label="Wildflowers"`,
    HASH,
    NOISE,
    FBM,
    `// Rolling wind wave field: returns 0..1 wave crest for both blade bend and light shimmer.
float windField(float x, float t, float gustStr, float seed) {
  float primary = sin(x * 1.45 - t * 2.1 + sin(x * 0.45 - t * 0.75)) * 0.5 + 0.5;
  float gust = vnoise(vec2(x * 0.55 - t * 0.65, seed));
  return mix(primary, primary * 0.55 + gust * 0.75, gustStr);
}

// Evaluates a swaying grass & wildflower band: vec4(coverage, heightFrac, waveCrest, flowerCoverage),
// with the topmost bloom's kind (0..1) in flowerKind.
vec4 meadowLayer(float x, float y, float px, float baseH, float freq, float t, float gustStr, float seed, out float flowerKind) {
  flowerKind = 0.0;
  float maxReach = 0.22;
  if (y > baseH + maxReach) return vec4(0.0);
  if (y < baseH - 0.01) return vec4(1.0, 0.0, windField(x, t, gustStr, seed), 0.0);

  float ci = floor(x * freq);
  // Blades lean right by up to 0.08, so how many cells upstream can reach this pixel depends on the spacing.
  int reach = int(ceil(0.08 * freq)) + 1;
  // Composited front to back (premultiplied), so every blade keeps its anti-aliased edge over the one behind.
  float cov = 0.0;
  float sumH = 0.0;
  float sumWave = 0.0;
  float flower = 0.0;
  for (int k = -1; k <= 6; k++) {
    if (k > reach || cov > 0.995) break;
    float id = ci - float(k);
    vec2 rnd = hash22(vec2(id, seed));
    float bx = (id + 0.25 + 0.5 * rnd.x) / freq;
    float bh = (0.075 + 0.105 * rnd.y) * (0.85 + 0.3 * vnoise(vec2(bx * 2.5, seed + 4.1)));
    float rise = y - baseH;
    if (rise > bh + 0.012) continue;
    float wv = windField(bx, t, gustStr, seed);
    float lean = (rnd.x - 0.42) * 0.018 + (0.012 + 0.055 * wv) * (0.6 + 0.4 * rnd.y);

    // Sparse wildflower blooms at the tips of select stems, in front of their own blade.
    float fRnd = hash12(vec2(id, seed + 19.3));
    if (uWildflowers > 0.01 && fRnd < uWildflowers * 0.18) {
      float fd = length(vec2(x - bx - lean, rise - bh));
      float fRadius = (0.0055 + 0.0035 * rnd.y) * (0.8 + 0.2 * sin(t * 2.0 + id));
      float w = (1.0 - cov) * (1.0 - smoothstep(fRadius - px, fRadius + px, fd));
      if (w > 0.0) {
        if (flower <= 0.0) flowerKind = 0.3 + 0.7 * fract(fRnd * 37.0);
        cov += w;
        flower += w;
        sumH += w;
        sumWave += w * wv;
      }
    }

    float fy = clamp(rise / bh, 0.0, 1.0);
    float cx = bx + lean * fy * fy;
    float halfW = (0.8 / freq) * (1.0 - 0.95 * fy);
    float blade = 1.0 - smoothstep(-px * 1.2, px * 1.2, abs(x - cx) - halfW);
    float tip = 1.0 - smoothstep(bh - px * 2.0, bh + px, rise);
    float w = (1.0 - cov) * blade * tip;
    cov += w;
    sumH += w * fy;
    sumWave += w * wv;
  }
  if (cov <= 0.0) return vec4(0.0);
  return vec4(cov, sumH / cov, sumWave / cov, flower / cov);
}

// Fast O(1) drifting pollen / dandelion motes layer.
float motesLayer(vec2 p, float t, float windStr, float scale, float seed) {
  vec2 mp = p * scale;
  mp.x -= t * (0.28 + 0.35 * windStr);
  mp.y -= t * 0.05;
  vec2 id = floor(mp);
  vec2 gv = fract(mp) - 0.5;
  vec2 rnd = hash22(id + seed);
  if (rnd.x < 0.55) return 0.0;
  vec2 off = (rnd - 0.5) * 0.55;
  off.x += 0.12 * sin(t * 1.3 + rnd.y * 6.28);
  off.y += 0.14 * cos(t * 1.7 + rnd.x * 6.28);
  float d = length(gv - off);
  float r = 0.03 + 0.04 * rnd.y;
  float glow = smoothstep(r * 2.8, 0.0, d) * 0.45 + smoothstep(r, r * 0.2, d) * 0.75;
  return glow * (0.6 + 0.4 * sin(t * 2.5 + rnd.x * 12.0));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float aspect = iResolution.x / iResolution.y;
  float x = uv.x * aspect;
  float y = uv.y;
  float px = 1.0 / iResolution.y;
  float t = iTime * uWindSpeed;

  // Time-of-day warmth shifts sky, horizon, and sun elevation.
  vec3 goldTop = mix(uSkyTop, vec3(0.28, 0.36, 0.58), 0.55);
  vec3 goldHorizon = mix(uSkyHorizon, vec3(1.0, 0.68, 0.42), 0.78);
  vec3 skyTop = mix(uSkyTop, goldTop, uWarmth);
  vec3 skyHorizon = mix(uSkyHorizon, goldHorizon, uWarmth);
  vec3 sunCol = mix(uSunColor, vec3(1.0, 0.72, 0.35), uWarmth * 0.75);

  vec3 col = mix(skyHorizon, skyTop, pow(clamp(y, 0.0, 1.0), 0.65));

  // Sun disc & soft atmospheric scatter.
  vec2 sunPos = vec2(aspect * 0.74, mix(0.76, 0.42, uWarmth));
  float sd = length(vec2(x, y) - sunPos);
  col += sunCol * (exp(-sd * 3.8) * (0.32 + 0.28 * uWarmth) + smoothstep(0.055, 0.025, sd) * 0.55);

  // Soft drifting clouds (evaluated only in sky region above distant hills).
  if (y > 0.34) {
    float cloudN = fbm(vec2(x * 1.15 - t * 0.025, y * 4.2 + 1.7), 3);
    float cloudMask = smoothstep(0.48, 0.78, cloudN) * smoothstep(0.34, 0.55, y);
    vec3 cloudCol = mix(vec3(0.98, 0.99, 1.0), sunCol * 1.05, 0.25 + 0.45 * uWarmth);
    col = mix(col, cloudCol, cloudMask * 0.52);
  }

  // Distant misty treeline & far ridge.
  float farRidge = 0.44 + 0.048 * sin(x * 1.55 + 0.4) + 0.022 * sin(x * 3.4 - 1.1) + 0.025 * vnoise(vec2(x * 2.8, 1.2));
  float treeCanopy = 0.024 * vnoise(vec2(x * 26.0, 3.7)) + 0.014 * vnoise(vec2(x * 58.0, 9.1)) + 0.008 * abs(sin(x * 42.0));
  float hTrees = farRidge + treeCanopy;
  float farMask = 1.0 - smoothstep(hTrees - px * 2.0, hTrees + px * 2.0, y);
  vec3 treeBase = uFoliage * vec3(0.42, 0.52, 0.54);
  vec3 treeCol = mix(treeBase, skyHorizon, 0.42 + 0.48 * uHaze);
  col = mix(col, treeCol, farMask);

  // Midground sunlit rolling hill with dappled cloud shadows & wind shimmer.
  float hMid = 0.30 + 0.042 * sin(x * 1.25 + 2.2) + 0.016 * sin(x * 2.9 + 0.6) + 0.018 * vnoise(vec2(x * 3.6, 5.3));
  float midMask = 1.0 - smoothstep(hMid - px * 2.0, hMid + px * 2.0, y);
  if (midMask > 0.001) {
    float dapple = smoothstep(0.30, 0.72, vnoise(vec2(x * 1.5 - t * 0.07, y * 4.5 + 2.0)));
    float midWave = windField(x * 1.2, t * 0.9, uWindGust, 7.1);
    vec3 midShade = uFoliage * mix(vec3(0.45, 0.55, 0.42), vec3(0.55, 0.45, 0.32), uWarmth * 0.5);
    vec3 midLit = mix(uFoliage * vec3(1.15, 1.22, 0.78), sunCol * 0.92, 0.25 + 0.3 * uWarmth);
    vec3 midCol = mix(midShade, midLit, clamp(dapple * 0.72 + midWave * 0.28, 0.0, 1.0));
    midCol = mix(midCol, skyHorizon, (0.18 + 0.42 * uHaze) * smoothstep(0.18, hMid, y));
    col = mix(col, midCol, midMask);
  }

  // Back meadow grass band.
  float backKind;
  vec4 backGrass = meadowLayer(x, y, px, 0.19 + 0.015 * sin(x * 1.9 + 0.5), 54.0, t, uWindGust, 11.3, backKind);
  if (backGrass.x > 0.001) {
    float dappleBack = smoothstep(0.28, 0.74, vnoise(vec2(x * 1.4 - t * 0.09, 8.2)));
    vec3 gDark = uFoliage * vec3(0.36, 0.46, 0.34);
    vec3 gLit = mix(uFoliage * vec3(1.12, 1.25, 0.72), sunCol * 0.95, 0.22 + 0.32 * uWarmth);
    vec3 gCol = mix(gDark, gLit, clamp(backGrass.y * 0.55 + backGrass.z * 0.35 + dappleBack * 0.35, 0.0, 1.0));
    if (backGrass.w > 0.001) {
      vec3 flCol = mix(vec3(1.0, 0.96, 0.75), vec3(0.98, 0.78, 0.88), step(0.65, backKind));
      gCol = mix(gCol, flCol * mix(vec3(1.0), sunCol, uWarmth * 0.5), 0.9 * backGrass.w);
    }
    gCol = mix(gCol, skyHorizon, 0.08 + 0.22 * uHaze);
    col = mix(col, gCol, backGrass.x);
  }

  // Foreground grass & wildflower silhouettes.
  float fgKind;
  vec4 fgGrass = meadowLayer(x, y, px, 0.085 + 0.012 * sin(x * 1.4 - 0.8), 36.0, t * 1.08, uWindGust, 23.7, fgKind);
  if (fgGrass.x > 0.001) {
    vec3 fgRoot = uFoliage * vec3(0.16, 0.24, 0.17);
    vec3 fgTip = mix(uFoliage * vec3(0.88, 1.08, 0.58), sunCol * 0.9, 0.28 + 0.35 * uWarmth);
    vec3 fgCol = mix(fgRoot, fgTip, clamp(pow(fgGrass.y, 1.35) * (0.65 + 0.45 * fgGrass.z), 0.0, 1.0));
    if (fgGrass.w > 0.001) {
      vec3 flCol = mix(vec3(1.0, 0.92, 0.45), vec3(0.98, 0.96, 0.92), step(0.5, fgKind));
      fgCol = mix(fgCol, flCol * mix(vec3(1.0), sunCol, uWarmth * 0.45), 0.95 * fgGrass.w);
    }
    col = mix(col, fgCol, fgGrass.x);
  }

  // Optional floating pollen / dandelion motes.
  if (uMotes > 0.005) {
    float m1 = motesLayer(vec2(x, y), t, uWindSpeed, 6.5, 31.1);
    float m2 = motesLayer(vec2(x, y), t * 1.25, uWindSpeed, 11.0, 47.9) * 0.75;
    vec3 moteCol = mix(vec3(1.0, 0.98, 0.88), sunCol, 0.45 + 0.4 * uWarmth);
    col += moteCol * (m1 + m2) * uMotes * 0.75;
  }

  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "Summer afternoon", values: { uWindSpeed: 1.1, uWindGust: 0.45, uWarmth: 0.2, uHaze: 0.35, uMotes: 0.5, uWildflowers: 0.55 } },
    { name: "Misty morning valley", values: { uSkyTop: [0.52, 0.68, 0.82], uSkyHorizon: [0.88, 0.93, 0.96], uFoliage: [0.28, 0.48, 0.38], uWindSpeed: 0.45, uWindGust: 0.2, uWarmth: 0.1, uHaze: 0.85, uMotes: 0.25, uWildflowers: 0.3 } },
    { name: "Golden-hour meadow", values: { uSkyTop: [0.26, 0.36, 0.58], uSkyHorizon: [0.98, 0.72, 0.46], uFoliage: [0.36, 0.44, 0.22], uSunColor: [1.0, 0.78, 0.42], uWindSpeed: 0.85, uWarmth: 0.92, uHaze: 0.55, uMotes: 0.85, uWildflowers: 0.45 } },
    { name: "Spring gale", values: { uWindSpeed: 2.3, uWindGust: 0.85, uWarmth: 0.18, uHaze: 0.3, uMotes: 0.7, uWildflowers: 0.8 } },
  ],
};
