import { FBM, glsl, HASH, NOISE, PATH, ROTATE } from "../glsl.js";
import { SAMPLE_IMAGES, textImage } from "../images.js";
import type { ShaderEffect } from "../types.js";
import { BACKDROP_CONTROLS, PICTURE } from "./image.js";

/**
 * Shared cutout/subject sampling helper for magic effects that key out a solid
 * corner background when `uKey > 0` while preserving existing alpha (such as
 * `SAMPLE_IMAGES.cutout` or transparent SVGs).
 */
const SUBJECT_KEY = `
vec4 magicSubject(sampler2D tex, vec2 uv, float keyTol) {
  if (textureSize(tex, 0).x <= 1) return vec4(testCard(fract(uv)), 1.0);
  vec4 c = textureLod(tex, uv, 0.0);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
  float a = c.a;
  if (keyTol > 0.0) {
    vec4 corner = textureLod(tex, vec2(0.01, 0.99), 0.0);
    if (corner.a > 0.5) {
      vec3 keyCol = corner.rgb / max(corner.a, 1e-3);
      vec3 rgb = c.rgb / max(c.a, 1e-3);
      a *= smoothstep(keyTol, keyTol + 0.14, distance(rgb, keyCol));
    }
  }
  return vec4(c.rgb, a);
}`.trim();

/** Glow-to-alpha helper for additive light over transparent or opaque backdrops. */
const MAGIC_GLOW = `
vec4 magicGlow(vec3 c) {
  c = 1.0 - exp(-max(c, 0.0));
  float a = max(c.r, max(c.g, c.b));
  return vec4(c / max(a, 1e-4), a);
}`.trim();

export const magicPortal: ShaderEffect = {
  kind: "shader",
  id: "magic-portal",
  name: "Magic portal",
  description:
    "A sparking sling-ring portal spinning open from a bright point to reveal a second picture or video, with fiery embers tangentially whipping off the rim.",
  category: "magic",
  video: "transition",
  loop: 4,
  tags: ["magic", "portal", "transition", "sparks", "fantasy", "teleport", "wormhole", "image"],
  source: glsl(
    `// Magic portal: a spinning ring of sparks opens onto a second picture (uTo) inside uFrom.
uniform sampler2D uFrom;     // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="From image"
uniform sampler2D uTo;       // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.city} label="Portal destination"
uniform bool uAnimate;       // @control default=true label="Animate"
uniform float uProgress;     // @control min=0 max=1 default=0.5 label="Openness (when still)"
uniform vec3 uColor;         // @control color default=#FF9A2E label="Spark colour"
uniform vec3 uCore;          // @control color default=#FFF3CC label="Core"
uniform float uRadius;       // @control min=0.15 max=0.55 default=0.38 label="Max radius"
uniform float uSparks;       // @control min=0 max=1.5 default=0.8 label="Sparks"
uniform float uSpin;         // @control min=-3 max=3 default=1.2 label="Spin"
${BACKDROP_CONTROLS}`,
    HASH,
    NOISE,
    ROTATE,
    PICTURE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float aspect = iResolution.x / max(iResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  float open = uAnimate ? smoothstep(0.08, 0.92, 0.5 - 0.5 * cos(iTime * 6.28318 / 4.0)) : uProgress;
  float r = length(p);
  float ang = atan(p.y, p.x);
  // Open to uRadius, then grow past the corners so progress 1 shows only uTo.
  float cover = smoothstep(0.7, 1.0, open);
  float R = mix(mix(0.02, uRadius, smoothstep(0.0, 0.7, open)), 0.5 * length(vec2(aspect, 1.0)) + 0.1, cover);

  // Subtle spatial warp near the portal rim.
  float rimDist = abs(r - R);
  float warpZone = exp(-rimDist * rimDist / 0.0025) * open;
  vec2 dir = r > 1e-4 ? p / r : vec2(1.0, 0.0);
  vec2 uvFrom = uv + dir * warpZone * 0.025 * sin(ang * 4.0 - iTime * uSpin * 3.0);
  vec2 uvTo = uv - dir * warpZone * 0.018;

  vec4 fromPic = pictureCoverRGBA(uFrom, uvFrom);
  vec4 toPic = pictureCoverRGBA(uTo, uvTo);

  float inside = smoothstep(R + 0.012, R - 0.012, r) * smoothstep(0.02, 0.14, open);
  vec4 base = mix(fromPic, toPic, inside);

  // Spinning fiery ring & tangential spark streaks.
  float t = iTime * uSpin;
  float ringNoise = vnoise(vec2(ang * 5.0 - t * 3.2, r * 28.0 - t * 2.0));
  float ring = exp(-pow((r - R) / (0.014 + 0.01 * ringNoise), 2.0));
  float innerGlow = exp(-rimDist / 0.035) * 0.35;

  // Tangential sparks whipping outward along the ring.
  float sparks = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 sp = rot(t * (1.1 + fi * 0.35) + fi * 2.1) * p;
    float sa = atan(sp.y, sp.x);
    float sr = length(sp);
    float cell = floor((sa + 3.14159) * (10.0 + fi * 6.0));
    float h = hash12(vec2(cell, fi * 7.3 + floor(iTime * 4.0)));
    float band = smoothstep(R - 0.01, R + 0.08 + h * 0.07, sr) * exp(-abs(sr - (R + 0.02 + h * 0.05)) * 45.0);
    float streak = pow(0.5 + 0.5 * sin(sa * (10.0 + fi * 6.0) + sr * 25.0 * sign(uSpin + 0.001)), 6.0);
    sparks += band * streak * step(0.35, h);
  }

  float energy = ((ring * (0.85 + 0.5 * ringNoise) + innerGlow) * smoothstep(0.0, 0.12, open)
               + sparks * uSparks * smoothstep(0.05, 0.25, open)) * (1.0 - cover);
  vec3 ringCol = uColor * energy + uCore * pow(ring, 2.2) * 1.1 * (1.0 - cover);

  vec3 col = base.rgb + ringCol;
  float a = max(base.a, clamp(energy, 0.0, 1.0));
  fragColor = vec4(clamp(col, 0.0, 1.0), a);
}`,
  ),
  presets: [
    { name: "Sling ring", values: { uColor: [1.0, 0.604, 0.18], uCore: [1.0, 0.953, 0.8], uSparks: 0.9, uSpin: 1.4 } },
    { name: "Arcane blue", values: { uColor: [0.22, 0.65, 1.0], uCore: [0.88, 0.97, 1.0], uSparks: 0.75, uSpin: -1.1 } },
    { name: "Void", values: { uColor: [0.68, 0.22, 1.0], uCore: [0.95, 0.8, 1.0], uSparks: 0.6, uSpin: 0.8 } },
  ],
};

export const forceField: ShaderEffect = {
  kind: "shader",
  id: "force-field",
  name: "Force field",
  description:
    "A protective hex-grid or bubble energy dome over a picture that brightens under the pointer and sends chromatic ripples across the shield on every click.",
  category: "magic",
  video: "interactive",
  tags: ["magic", "force-field", "shield", "sci-fi", "hexagon", "interactive", "hover", "click", "ripple", "image"],
  source: glsl(
    `// Force field: interactive hex/bubble shield over a picture, rippling on hover and click.
uniform sampler2D uImage;    // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.city} label="Image"
uniform vec3 uColor;         // @control color default=#38E8FF label="Shield colour"
uniform float uRadius;       // @control min=0.2 max=0.6 default=0.42 label="Dome radius"
uniform float uHexScale;     // @control min=0 max=40 default=18 label="Hex scale (0 bubble)"
uniform float uRim;          // @control min=0 max=1.5 default=0.75 label="Rim glow"
uniform float uRipple;       // @control min=0 max=1.5 default=0.85 label="Impact ripple"
uniform bool uDemo;          // @control default=true label="Demo when idle"
${BACKDROP_CONTROLS}`,
    HASH,
    PICTURE,
    `float hexDist(vec2 p) {
  p = abs(p);
  return max(dot(p, normalize(vec2(1.0, 1.73205))), p.x);
}

vec4 hexGrid(vec2 p) {
  vec2 r = vec2(1.0, 1.73205);
  vec2 h = r * 0.5;
  vec2 a = mod(p, r) - h;
  vec2 b = mod(p - h, r) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  float edge = 0.5 - hexDist(gv);
  vec2 id = p - gv;
  return vec4(edge, id.x, id.y, length(gv));
}

vec4 fieldClick(int i, bool demo) {
  if (!demo || iClicks[0].w > 0.5) return iClicks[i];
  float k = floor(iTime / 2.2) - float(i);
  vec2 h = hash22(vec2(k * 1.73 + 0.5, 4.1));
  return vec4((0.28 + 0.44 * h) * iResolution.xy, k * 2.2, 1.0);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float aspect = iResolution.x / max(iResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  float r = length(p);
  float domeMask = smoothstep(uRadius + 0.015, uRadius - 0.015, r);
  float fresnel = pow(clamp(r / max(uRadius, 1e-3), 0.0, 1.0), 3.0) * domeMask;

  // Hover point & idle Lissajous drift.
  vec2 drift = iResolution.xy * (0.5 + vec2(0.18 * sin(iTime * 0.7), 0.14 * cos(iTime * 0.9)));
  float h = clamp(iPointer.z, 0.0, 1.0);
  vec2 hoverPx = mix(drift, iPointer.xy, h);
  vec2 hp = (hoverPx / iResolution.xy - 0.5) * vec2(aspect, 1.0);
  float hoverGlow = exp(-dot(p - hp, p - hp) / 0.025) * mix(uDemo ? 0.45 : 0.0, 1.0, h) * domeMask;

  // Impact ripples from clicks.
  float impact = 0.0;
  vec2 refractShift = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 clk = fieldClick(i, uDemo);
    if (clk.w < 0.5) continue;
    float age = iTime - clk.z;
    if (age < 0.0 || age > 1.8) continue;
    vec2 cp = (clk.xy / iResolution.xy - 0.5) * vec2(aspect, 1.0);
    float d = length(p - cp);
    float waveR = age * 0.48;
    float ring = exp(-pow((d - waveR) / 0.028, 2.0)) * exp(-age * 2.1);
    float flash = exp(-d * d / 0.012) * exp(-age * 5.0);
    impact += (ring + flash * 0.7) * uRipple;
    vec2 n = d > 1e-4 ? (p - cp) / d : vec2(0.0);
    refractShift += n * ring * 0.014 * uRipple;
  }

  // Spherical dome distortion inside the shield.
  vec2 domeWarp = p * domeMask * 0.035 * (r / max(uRadius, 1e-3));
  vec4 pic = pictureCoverRGBA(uImage, uv + domeWarp + refractShift);

  // Hexagonal lattice (when uHexScale > 0.5).
  float hexLine = 0.0;
  if (uHexScale > 0.5) {
    vec3 surf = vec3(p / max(uRadius, 1e-3), sqrt(max(0.0, 1.0 - dot(p, p) / max(uRadius * uRadius, 1e-4))));
    vec2 hexUV = surf.xy / (0.65 + 0.35 * surf.z) * uHexScale;
    vec4 hx = hexGrid(hexUV);
    float pulse = 0.65 + 0.35 * sin(iTime * 2.4 + hash12(hx.yz) * 6.28318);
    hexLine = smoothstep(0.06, 0.01, hx.x) * pulse * domeMask;
  }

  float rimRing = exp(-pow((r - uRadius) / 0.01, 2.0)) * uRim;
  float shieldEnergy = fresnel * uRim * 0.7 + rimRing + hexLine * (0.22 + 0.85 * impact + 0.6 * hoverGlow) + impact * domeMask * 0.75 + hoverGlow * 0.35;

  vec3 col = pic.rgb + uColor * shieldEnergy + vec3(0.85, 0.97, 1.0) * (impact * 0.45 + rimRing * 0.35) * domeMask;
  float a = max(pic.a, clamp(shieldEnergy, 0.0, 1.0));
  fragColor = vec4(clamp(col, 0.0, 1.0), a);
}`,
  ),
  presets: [
    { name: "Sci-fi hex", values: { uColor: [0.22, 0.91, 1.0], uHexScale: 18, uRim: 0.75, uRipple: 0.85 } },
    { name: "Soap shield", values: { uColor: [0.72, 0.88, 1.0], uHexScale: 0, uRim: 0.95, uRipple: 0.7 } },
    { name: "Red alert", values: { uColor: [1.0, 0.22, 0.25], uHexScale: 22, uRim: 1.0, uRipple: 1.15 } },
  ],
};

export const teleport: ShaderEffect = {
  kind: "shader",
  id: "teleport",
  name: "Teleport",
  description:
    "A subject is swept by a vertical beam-out column, breaking into rising particles of light before materialising back in place.",
  category: "magic",
  video: "none",
  loop: 5,
  tags: ["magic", "teleport", "beam", "sci-fi", "particles", "cutout", "fantasy"],
  source: glsl(
    `// Teleport: a light column scans a masked/keyed subject, dissolving it into rising motes and back.
uniform sampler2D uImage;    // @control filter=mipmap wrap=clamp default=${SAMPLE_IMAGES.cutout} label="Subject"
uniform vec3 uColor;         // @control color default=#4FE3FF label="Beam colour"
uniform vec3 uCore;          // @control color default=#E6FBFF label="Core"
uniform vec3 uBackground;    // @control color default=#060913 label="Background"
uniform float uKey;          // @control min=0 max=0.5 default=0.25 label="Remove background"
uniform float uWidth;        // @control min=0.15 max=0.65 default=0.34 label="Column width"
uniform float uParticles;    // @control min=0 max=1.5 default=0.8 label="Particles"
uniform float uCycle;        // @control min=2 max=10 default=5 label="Cycle (s)"
uniform bool uAnimate;       // @control default=true label="Animate"
uniform float uProgress;     // @control min=0 max=1 default=0.45 label="Beam phase (when still)"`,
    HASH,
    NOISE,
    `vec4 teleportSample(vec2 uv, float keyTol) {
  if (textureSize(uImage, 0).x <= 1) {
    vec2 d = (uv - 0.5) * vec2(1.0, 0.7);
    float s = smoothstep(0.28, 0.26, length(d));
    return vec4(vec3(0.75, 0.85, 0.95), s);
  }
  vec2 ts = vec2(textureSize(uImage, 0));
  float boxAspect = iResolution.x / max(iResolution.y, 1.0);
  float texAspect = ts.x / max(ts.y, 1.0);
  vec2 scale = boxAspect > texAspect ? vec2(boxAspect / texAspect, 1.0) : vec2(1.0, texAspect / boxAspect);
  vec2 st = (uv - 0.5) * scale + 0.5;
  if (st.x < 0.0 || st.x > 1.0 || st.y < 0.0 || st.y > 1.0) return vec4(0.0);
  vec4 c = textureLod(uImage, st, 0.0);
  float a = c.a;
  if (keyTol > 0.0) {
    vec4 corner = textureLod(uImage, vec2(0.01, 0.99), 0.0);
    if (corner.a > 0.5) {
      vec3 keyCol = corner.rgb / max(corner.a, 1e-3);
      vec3 rgb = c.rgb / max(c.a, 1e-3);
      a *= smoothstep(keyTol, keyTol + 0.14, distance(rgb, keyCol));
    }
  }
  return vec4(c.rgb / max(c.a, 1e-3), a);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float phase = uAnimate ? fract(iTime / max(uCycle, 0.5)) : uProgress;
  // 0..0.45 beam out, 0.45..0.55 gone, 0.55..1.0 beam back in.
  float dissolve = smoothstep(0.08, 0.44, phase) * (1.0 - smoothstep(0.56, 0.92, phase));
  float beamStrength = sin(clamp(phase, 0.0, 1.0) * 3.14159);
  beamStrength = pow(clamp(beamStrength, 0.0, 1.0), 0.7);

  vec4 subj = teleportSample(uv, uKey);
  float grain = vnoise(uv * vec2(26.0, 42.0) + vec2(0.0, -iTime * 2.5));
  float scanThreshold = 1.0 - dissolve * 1.15;
  float visible = subj.a * smoothstep(scanThreshold - 0.14, scanThreshold + 0.08, uv.y + (grain - 0.5) * 0.25);

  // Bright scan band at the dissolve front.
  float front = exp(-pow((uv.y - scanThreshold) / 0.06, 2.0)) * subj.a * beamStrength;

  // Vertical light column.
  float dx = abs(uv.x - 0.5) / max(uWidth, 0.05);
  float colMask = exp(-dx * dx * 2.8) * beamStrength;
  float rays = 0.65 + 0.35 * vnoise(vec2(uv.x * 24.0, uv.y * 4.0 - iTime * 3.2));
  vec3 beamCol = uColor * colMask * rays * 0.65 + uCore * exp(-dx * dx * 16.0) * beamStrength * 0.45;

  // Rising teleport motes inside the column.
  float motes = 0.0;
  vec2 gridUV = vec2((uv.x - 0.5) / max(uWidth, 0.05) * 7.0, uv.y * 16.0 - iTime * 3.4);
  vec2 gid = floor(gridUV);
  vec2 gf = fract(gridUV) - 0.5;
  vec2 h = hash22(gid);
  float moteDist = length(gf - (h - 0.5) * 0.55);
  float inCol = smoothstep(1.1, 0.2, abs(uv.x - 0.5) / max(uWidth, 0.05));
  motes = smoothstep(0.22, 0.02, moteDist) * step(0.45, h.x) * inCol * beamStrength * uParticles;

  vec3 light = beamCol + uCore * (front * 1.1 + motes * 0.9) + uColor * motes * 0.6;
  vec3 subjCol = mix(subj.rgb, uCore, clamp(front * 0.8 + dissolve * 0.35, 0.0, 1.0));
  vec3 col = mix(uBackground, subjCol, visible) + light;
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`,
  ),
  presets: [
    { name: "Starship beam", values: { uColor: [0.31, 0.89, 1.0], uCore: [0.9, 0.98, 1.0], uWidth: 0.34 } },
    { name: "Arcane warp", values: { uColor: [0.75, 0.38, 1.0], uCore: [0.98, 0.88, 1.0], uWidth: 0.38 } },
    { name: "Transparent", values: { uBackgroundAlpha: 0 } },
  ],
};

export const disintegrate: ShaderEffect = {
  kind: "shader",
  id: "disintegrate",
  name: "Disintegrate",
  description:
    "A subject or picture crumbles along an erosion front into wind-blown dust grains and glowing embers, then reforms.",
  category: "magic",
  video: "filter",
  loop: 6,
  tags: ["magic", "disintegrate", "dust", "ash", "grain", "particles", "cutout", "image", "fantasy"],
  source: glsl(
    `// Disintegrate: an image/cutout/video flakes into drifting dust grains on the wind and reforms.
uniform sampler2D uImage;    // @control filter=mipmap wrap=clamp default=${SAMPLE_IMAGES.cutout} label="Subject"
uniform vec3 uEmber;         // @control color default=#FF8A3D label="Ember edge"
uniform float uKey;          // @control min=0 max=0.5 default=0.25 label="Remove background"
uniform float uDirection;    // @control min=-180 max=180 default=22 label="Wind angle (°)"
uniform float uScatter;      // @control min=0.1 max=1.2 default=0.55 label="Drift distance"
uniform float uDensity;      // @control min=40 max=220 default=110 label="Grain density"
uniform float uCycle;        // @control min=2 max=12 default=6 label="Cycle (s)"
uniform bool uAnimate;       // @control default=true label="Animate"
uniform float uProgress;     // @control min=0 max=1 default=0.45 label="Erosion (when still)"
${BACKDROP_CONTROLS}`,
    HASH,
    NOISE,
    PICTURE,
    SUBJECT_KEY,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float rad = radians(uDirection);
  vec2 wind = vec2(cos(rad), sin(rad));
  float phase = uAnimate ? smoothstep(0.05, 0.95, 0.5 - 0.5 * cos(iTime * 6.28318 / max(uCycle, 0.5))) : uProgress;

  vec2 st = fitContainUV(uImage, uv);
  vec4 subj = magicSubject(uImage, st, uKey);

  // Erosion front sweeps across the frame in the wind direction.
  float proj = dot(uv - 0.5, wind) + 0.5;
  float n = vnoise(uv * 9.0) * 0.24 + vnoise(uv * 27.0) * 0.1;
  float front = (1.0 - phase) * 1.45 - 0.22;
  float solid = smoothstep(front - 0.08, front + 0.06, 1.0 - proj + n);
  float emberBand = exp(-pow((1.0 - proj + n - front) / 0.045, 2.0)) * subj.a;

  // Drifting dust grains sampled upstream along the wind vector.
  vec4 dustAcc = vec4(0.0);
  vec2 cellScale = vec2(uDensity * (iResolution.x / max(iResolution.y, 1.0)), uDensity);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float drift = (0.12 + fi * 0.24) * uScatter * phase;
    vec2 srcUV = uv - wind * drift + vec2(-wind.y, wind.x) * sin(iTime * 2.2 + fi * 1.7) * 0.025 * phase;
    vec2 cell = floor(srcUV * cellScale);
    vec2 f = fract(srcUV * cellScale) - 0.5;
    vec2 h = hash22(cell + fi * 13.7);
    float dotDist = length(f - (h - 0.5) * 0.5);
    float grain = smoothstep(0.36, 0.08, dotDist) * step(0.45, h.x);

    vec4 srcSubj = magicSubject(uImage, fitContainUV(uImage, srcUV), uKey);
    float srcProj = dot(srcUV - 0.5, wind) + 0.5;
    float srcN = vnoise(srcUV * 9.0) * 0.24 + vnoise(srcUV * 27.0) * 0.1;
    float eroded = smoothstep(front + 0.08, front - 0.15, 1.0 - srcProj + srcN);
    float fade = (1.0 - fi * 0.2) * smoothstep(0.0, 0.2, phase);
    float ga = grain * srcSubj.a * eroded * fade;
    vec3 gc = mix(srcSubj.rgb, uEmber * 1.3, 0.35 + 0.35 * h.y);
    dustAcc.rgb = mix(dustAcc.rgb, gc, ga * (1.0 - dustAcc.a * 0.5));
    dustAcc.a = clamp(dustAcc.a + ga * (1.0 - dustAcc.a), 0.0, 1.0);
  }

  vec3 solidCol = subj.rgb + uEmber * emberBand * 1.4;
  float solidA = subj.a * solid;
  vec3 compRgb = mix(dustAcc.rgb, solidCol, solidA);
  float compA = clamp(solidA + dustAcc.a * (1.0 - solidA), 0.0, 1.0);
  vec4 outCol = overBackdrop(vec4(compRgb * compA, compA));
  fragColor = outCol;
}`,
  ),
  presets: [
    { name: "Snap ash", values: { uEmber: [1.0, 0.54, 0.24], uDirection: 22, uScatter: 0.55 } },
    { name: "Golden dust", values: { uEmber: [1.0, 0.85, 0.3], uDirection: 65, uScatter: 0.7 } },
    { name: "Arcane shards", values: { uEmber: [0.42, 0.78, 1.0], uDirection: -35, uDensity: 85 } },
  ],
};

export const energyBlast: ShaderEffect = {
  kind: "shader",
  id: "energy-blast",
  name: "Energy blast",
  description:
    "A charged orb gathers converging sparks and fires a crackling spell beam with an expanding shockwave on every click.",
  category: "magic",
  transparent: true,
  tags: ["magic", "spell", "beam", "orbs", "shockwave", "interactive", "click", "overlay", "fantasy", "anime"],
  source: glsl(
    `// Energy blast: charge orb builds and fires a spell beam with a shockwave on each click.
uniform vec3 uColor;         // @control color default=#4DC9FF label="Energy colour"
uniform vec3 uCore;          // @control color default=#FFFFFF label="Core"
uniform vec3 uBackground;    // @control color default=#06070F label="Background"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=0 label="Background opacity"
uniform float uAngle;        // @control min=-180 max=180 default=0 label="Aim angle (°)"
uniform float uCharge;       // @control min=0.1 max=1 default=0.35 label="Charge time (s)"
uniform float uWidth;        // @control min=0.02 max=0.2 default=0.08 label="Beam width"
uniform float uLife;         // @control min=0.6 max=3 default=1.6 label="Lifetime (s)"
uniform bool uDemo;          // @control default=true label="Demo when idle"`,
    HASH,
    NOISE,
    ROTATE,
    MAGIC_GLOW,
    `vec4 blastClick(int i, bool demo, float period) {
  if (!demo || iClicks[0].w > 0.5) return iClicks[i];
  float k = floor(iTime / period) - float(i);
  return vec4(vec2(0.24, 0.5) * iResolution.xy, k * period, 1.0);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float aspect = iResolution.x / max(iResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  vec2 aim = vec2(cos(radians(uAngle)), sin(radians(uAngle)));

  // The beam fires after the charge, so it needs some life left once charged.
  float life = max(uLife, uCharge + 0.25);
  vec3 light = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 clk = blastClick(i, uDemo, max(life * 1.15, 1.2));
    if (clk.w < 0.5) continue;
    float age = iTime - clk.z;
    if (age < 0.0 || age > life) continue;

    vec2 origin = (clk.xy / iResolution.xy - 0.5) * vec2(aspect, 1.0);
    vec2 q = p - origin;
    float along = dot(q, aim);
    float perp = dot(q, vec2(-aim.y, aim.x));
    float d = length(q);

    // Phase 1: Charge orb & converging sparks.
    float chargeT = clamp(age / max(uCharge, 0.05), 0.0, 1.0);
    float postFade = 1.0 - smoothstep(uCharge, life, age);
    float orbR = mix(0.015, uWidth * 0.75, chargeT) * (1.0 - 0.4 * smoothstep(uCharge, uCharge + 0.15, age));
    float orb = exp(-d * d / max(orbR * orbR, 1e-5)) * postFade;

    float ang = atan(q.y, q.x);
    float gather = sin(ang * 8.0 + d * 18.0 - age * 14.0) * 0.5 + 0.5;
    float sparks = exp(-abs(d - (1.0 - chargeT) * 0.25) * 28.0) * pow(gather, 3.0) * (1.0 - smoothstep(uCharge, uCharge + 0.1, age));

    // Phase 2: Beam & shockwave ring after charge completes.
    float fireAge = max(0.0, age - uCharge);
    float fired = step(uCharge, age);
    float fireFade = exp(-fireAge * 2.4 / max(life - uCharge, 0.2));
    float beamLen = fireAge * 3.8;
    float inBeam = smoothstep(-0.02, 0.04, along) * smoothstep(beamLen + 0.08, beamLen - 0.04, along);
    float wobble = 0.012 * sin(along * 16.0 - iTime * 22.0) * uWidth / 0.08;
    float beamCore = exp(-pow((perp + wobble) / max(uWidth * 0.32, 0.008), 2.0)) * inBeam * fired * fireFade;
    float beamHalo = exp(-pow(perp / max(uWidth * 1.15, 0.02), 2.0)) * inBeam * fired * fireFade;

    // Shockwave ring at origin on release.
    float ringR = fireAge * 0.95;
    float shock = exp(-pow((d - ringR) / 0.02, 2.0)) * fired * exp(-fireAge * 4.5);

    light += uColor * (orb * 1.1 + sparks * 0.9 + beamHalo * 1.2 + shock * 0.95);
    light += uCore * (pow(orb, 2.0) * 0.9 + beamCore * 1.4 + shock * 0.45);
  }

  vec4 g = magicGlow(light);
  vec3 col = mix(uBackground, g.rgb, g.a);
  float a = clamp(uBackgroundAlpha + g.a * (1.0 - uBackgroundAlpha), 0.0, 1.0);
  fragColor = vec4(uBackgroundAlpha > 0.01 ? col : g.rgb, a);
}`,
  ),
  presets: [
    { name: "Arcane bolt", values: { uColor: [0.3, 0.79, 1.0], uCore: [1.0, 1.0, 1.0], uWidth: 0.08 } },
    { name: "Solar kame", values: { uColor: [1.0, 0.62, 0.14], uCore: [1.0, 0.97, 0.84], uWidth: 0.11 } },
    { name: "Eldritch", values: { uColor: [0.68, 0.28, 1.0], uCore: [0.95, 0.85, 1.0], uWidth: 0.07 } },
    { name: "With background", values: { uBackgroundAlpha: 1 } },
  ],
};

export const invisibilityShimmer: ShaderEffect = {
  kind: "shader",
  id: "invisibility-shimmer",
  name: "Invisibility shimmer",
  description:
    "A predator-cloak active-camouflage ripple over a subject, bending light through its silhouette with chromatic prism edges as it cloaks and decloaks.",
  category: "magic",
  video: "filter",
  loop: 5,
  tags: ["magic", "invisibility", "cloak", "stealth", "sci-fi", "refraction", "distortion", "cutout", "image"],
  source: glsl(
    `// Invisibility shimmer: predator-cloak refraction and prism contour over a masked/keyed subject.
uniform sampler2D uImage;    // @control filter=mipmap wrap=clamp default=${SAMPLE_IMAGES.cutout} label="Subject"
uniform vec3 uTint;          // @control color default=#9CEBFF label="Shimmer tint"
uniform float uKey;          // @control min=0 max=0.5 default=0.25 label="Remove background"
uniform float uRefraction;   // @control min=0 max=0.1 default=0.035 label="Distortion"
uniform float uFringe;       // @control min=0 max=1.5 default=0.6 label="Chromatic fringe"
uniform float uCloak;        // @control min=0 max=1 default=0.85 label="Cloak amount"
uniform float uCycle;        // @control min=2 max=10 default=5 label="Cycle (s)"
uniform bool uAnimate;       // @control default=true label="Animate"
uniform float uProgress;     // @control min=0 max=1 default=0.65 label="Cloak phase (when still)"
${BACKDROP_CONTROLS}`,
    HASH,
    NOISE,
    PICTURE,
    SUBJECT_KEY,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float phase = uAnimate ? smoothstep(0.1, 0.9, 0.5 - 0.5 * cos(iTime * 6.28318 / max(uCycle, 0.5))) : uProgress;
  float cloak = phase * uCloak;

  vec2 st = fitContainUV(uImage, uv);
  vec4 subj = magicSubject(uImage, st, uKey);

  // Estimate silhouette edge from alpha gradient.
  float e = 0.008;
  float ax = magicSubject(uImage, st + vec2(e, 0.0), uKey).a - magicSubject(uImage, st - vec2(e, 0.0), uKey).a;
  float ay = magicSubject(uImage, st + vec2(0.0, e), uKey).a - magicSubject(uImage, st - vec2(0.0, e), uKey).a;
  vec2 grad = vec2(ax, ay);
  float edge = clamp(length(grad) * 2.2, 0.0, 1.0) * subj.a;

  // Refractive wave across the cloaked interior.
  float wave = vnoise(uv * 14.0 + vec2(iTime * 1.4, -iTime * 1.9)) - 0.5;
  vec2 shift = (grad * 0.5 + vec2(wave, -wave) * 0.35) * uRefraction * cloak;

  // Chromatic dispersion along the silhouette.
  float disp = uRefraction * 0.65 * uFringe * cloak;
  vec3 refracted = vec3(
    mix(uBackdrop.r, magicSubject(uImage, st + shift + vec2(disp, 0.0), uKey).r, 0.45),
    mix(uBackdrop.g, magicSubject(uImage, st + shift, uKey).g, 0.45),
    mix(uBackdrop.b, magicSubject(uImage, st + shift - vec2(disp, 0.0), uKey).b, 0.45)
  );

  // Subtle hex shimmer sweep during cloak transitions.
  float sweep = exp(-pow((uv.y - (1.0 - phase)) / 0.07, 2.0)) * subj.a;
  vec3 prismEdge = uTint * (edge * 0.75 + sweep * 0.9) * (0.3 + 0.7 * cloak);

  vec3 visibleCol = mix(subj.rgb, refracted + prismEdge, cloak);
  float visibleA = subj.a * mix(1.0, 0.32 + 0.68 * edge, cloak);
  vec4 outCol = overBackdrop(vec4(visibleCol * visibleA, visibleA));
  fragColor = outCol;
}`,
  ),
  presets: [
    { name: "Predator cloak", values: { uTint: [0.61, 0.92, 1.0], uRefraction: 0.04, uFringe: 0.75 } },
    { name: "Ghost veil", values: { uTint: [0.85, 0.95, 1.0], uRefraction: 0.02, uCloak: 0.7 } },
    { name: "Heat mirage", values: { uTint: [1.0, 0.78, 0.45], uRefraction: 0.06, uFringe: 0.35 } },
  ],
};

export const powerAura: ShaderEffect = {
  kind: "shader",
  id: "power-aura",
  name: "Power aura",
  description:
    "A flickering anime power-up aura wrapping a full-colour cutout subject with jagged flame bands, rising energy streaks and crackling sparks.",
  category: "magic",
  video: "filter",
  tags: ["magic", "aura", "anime", "power-up", "streak", "sparks", "cutout", "image", "fantasy"],
  source: glsl(
    `// Power aura: full-colour cutout surrounded by jagged anime battle flames, rising streaks and sparks.
uniform sampler2D uImage;    // @control filter=mipmap wrap=clamp default=${SAMPLE_IMAGES.cutout} label="Subject"
uniform vec3 uInner;         // @control color default=#FFF5B8 label="Inner aura"
uniform vec3 uOuter;         // @control color default=#FFB800 label="Outer aura"
uniform float uKey;          // @control min=0 max=0.5 default=0.25 label="Remove background"
uniform float uHeight;       // @control min=0.1 max=0.6 default=0.35 label="Flame reach"
uniform float uStreaks;      // @control min=0 max=1.5 default=0.8 label="Rising streaks"
uniform float uSparks;       // @control min=0 max=1.5 default=0.6 label="Arc sparks"
uniform float uSpeed;        // @control min=0.2 max=3 default=1.4 label="Speed"
${BACKDROP_CONTROLS}`,
    HASH,
    NOISE,
    FBM,
    PICTURE,
    SUBJECT_KEY,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec2 st = fitContainUV(uImage, uv);
  vec4 subj = magicSubject(uImage, st, uKey);

  // Sample dilated silhouette around the subject so the aura wraps its contour.
  float t = iTime * uSpeed;
  float reach = uHeight * 0.18;
  float halo = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.785398;
    vec2 off = vec2(cos(a), sin(a)) * reach;
    // Bias upward so flames lick up past the shoulders and head.
    vec2 flameOff = off - vec2(0.0, reach * 0.55);
    halo += magicSubject(uImage, st + flameOff, uKey).a;
  }
  halo /= 8.0;

  // Jagged shonen flame turbulence.
  float n1 = fbm(vec2(uv.x * 9.0, uv.y * 5.0 - t * 2.6), 4);
  float n2 = vnoise(vec2(uv.x * 24.0, uv.y * 10.0 - t * 4.5));
  float jagged = clamp(halo * (0.7 + 0.9 * n1) - 0.15 * (1.0 - n2), 0.0, 1.0);
  float outerBand = smoothstep(0.12, 0.52, jagged);
  float innerBand = smoothstep(0.45, 0.85, jagged);

  // Fast upward energy streaks.
  float streakNoise = pow(vnoise(vec2(uv.x * 38.0, uv.y * 2.2 - t * 5.2)), 4.0);
  float streaks = streakNoise * smoothstep(0.05, 0.45, halo) * uStreaks;

  // Crackling electric sparks around the rim.
  float sparkCell = vnoise(vec2(uv.x * 28.0 + floor(t * 9.0) * 1.3, uv.y * 28.0));
  float rim = clamp(halo * (1.0 - subj.a) * 2.5, 0.0, 1.0);
  float arcs = smoothstep(0.82, 0.96, sparkCell) * rim * uSparks;

  vec3 auraCol = uOuter * (outerBand * 0.95 + streaks * 0.8) + uInner * (innerBand * 0.85 + arcs * 1.4);
  float auraA = clamp(outerBand * 0.85 + streaks * 0.5 + arcs * 0.7, 0.0, 1.0);

  // Composite full-colour subject over the aura, plus subtle rim light on the subject.
  vec3 subjectLit = subj.rgb + uInner * (1.0 - subj.a * 0.7) * innerBand * 0.25;
  vec3 compRgb = mix(auraCol, subjectLit, subj.a) + uInner * arcs * 0.5;
  float compA = clamp(max(subj.a, auraA), 0.0, 1.0);

  vec4 outCol = overBackdrop(vec4(compRgb * compA, compA));
  fragColor = outCol;
}`,
  ),
  presets: [
    { name: "Golden saiyan", values: { uInner: [1.0, 0.96, 0.72], uOuter: [1.0, 0.72, 0.0], uStreaks: 0.9 } },
    { name: "Blue spirit", values: { uInner: [0.85, 0.97, 1.0], uOuter: [0.18, 0.62, 1.0], uSparks: 0.9 } },
    { name: "Dark ki", values: { uInner: [0.95, 0.65, 1.0], uOuter: [0.48, 0.12, 0.88], uSpeed: 1.8 } },
  ],
};

const SWASH_MONOGRAM = textImage("S", {
  width: 512,
  height: 512,
  font: "Georgia, 'Palatino Linotype', 'Times New Roman', serif",
  weight: 700,
});

export const neonSplashBurst: ShaderEffect = {
  kind: "shader",
  id: "neon-splash-burst",
  name: "Neon splash burst",
  description:
    "A glowing neon mark or word ignites on a dark stage and erupts into curling pink, violet and cyan liquid-light ribbons, spray and tumbling neon shards.",
  category: "magic",
  video: "none",
  loop: 3.4,
  rest: 1.35,
  tags: ["magic", "splash", "neon", "burst", "reveal", "monogram", "logo", "dissolve"],
  source: glsl(
    `// Neon splash burst: a glowing neon mark or word ignites and erupts along a chosen angle into additive pink, violet and cyan liquid-light ribbons, spray and tumbling shards.
uniform sampler2D uSubject;     // @control filter=mipmap wrap=clamp default=${SWASH_MONOGRAM} label="Subject"
uniform float uSize;            // @control min=0.25 max=0.95 default=0.68 label="Size"
uniform bool uAnimate;          // @control default=true label="Auto burst"
uniform float uProgress;        // @control min=0 max=1 default=0.38 label="Burst progress"
uniform float uAngle;           // @control min=0 max=360 default=38 unit=degrees label="Burst angle"
uniform float uSplash;          // @control min=0.2 max=2 default=1.0 label="Splash reach"
uniform float uGlow;            // @control min=0.2 max=2.5 default=1.3 label="Neon glow"
uniform float uShards;          // @control min=0 max=1 default=0.75 label="Square shards"
uniform vec3 uColorA;           // @control color default=#FF2AA8 label="Hot pink"
uniform vec3 uColorB;           // @control color default=#9340FF label="Arcane violet"
uniform vec3 uColorC;           // @control color default=#14C8FF label="Electric cyan"
uniform vec3 uBackground;       // @control color default=#090710 label="Background"`,
    HASH,
    NOISE,
    `const vec2 NSB_HALO4[4] = vec2[4](
  vec2(0.70711, 0.70711),
  vec2(-0.70711, 0.70711),
  vec2(-0.70711, -0.70711),
  vec2(0.70711, -0.70711)
);

float roundBoxSd(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

vec3 neonGrad(float t) {
  float s = clamp(t, 0.0, 1.0);
  if (s < 0.5) return mix(uColorC, uColorB, s * 2.0);
  return mix(uColorB, uColorA, (s - 0.5) * 2.0);
}

float nsbFbm(vec2 q, float drift) {
  mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
  vec2 q0 = q + vec2(0.0, -drift);
  float v0 = vnoise(q0);
  vec2 q1 = turn * q0 * 2.07 + vec2(3.1, -drift * 0.45);
  float v1 = vnoise(q1);
  return 0.64 * v0 + 0.36 * v1;
}

float subjectAt(vec2 q, float blur, vec2 fitBox, float mipScale, bool hasTex) {
  if (!hasTex) {
    vec2 nq = q / max(fitBox.y, 0.01);
    float r1 = length(nq - vec2(0.0, 0.21));
    float r2 = length(nq - vec2(0.0, -0.21));
    float b = max(blur, 0.008) * 1.5;
    float s1 = smoothstep(0.08, 0.08 - b, abs(r1 - 0.23)) * step(-0.18, nq.y);
    float s2 = smoothstep(0.08, 0.08 - b, abs(r2 - 0.23)) * step(nq.y, 0.18);
    return clamp(s1 + s2, 0.0, 1.0);
  }
  vec2 suv = q / fitBox + 0.5;
  if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) return 0.0;
  float lod = clamp(log2(max(blur * mipScale, 1.0)), 0.0, 6.0);
  return textureLod(uSubject, suv, lod).a;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float aspect = iResolution.x / max(iResolution.y, 1.0);
  float px = 1.0 / max(iResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  vec2 texSz = vec2(textureSize(uSubject, 0));
  bool hasTex = texSz.x > 3.0;
  float texAspect = hasTex ? texSz.x / max(texSz.y, 1.0) : 1.0;
  float fitH = min(uSize, (aspect * uSize) / max(texAspect, 0.01));
  vec2 fitBox = vec2(fitH * texAspect, fitH);
  vec2 fitHalf = 0.5 * fitBox;
  float mipScale = hasTex ? texSz.y / max(fitH, 0.01) : 1.0;

  float cyc = uAnimate ? fract(iTime / 3.4) : 0.35;
  float ignite = uAnimate ? smoothstep(0.0, 0.11, cyc) : 1.0;
  float burst = uAnimate ? clamp((cyc - 0.22) / 0.68, 0.0, 1.0) : clamp(uProgress, 0.0, 1.0);

  float rad = radians(uAngle);
  vec2 dir = vec2(cos(rad), sin(rad));
  vec2 perp = vec2(-dir.y, dir.x);
  float along = dot(p, dir);
  float across = dot(p, perp);

  float span = abs(fitHalf.x * dir.x) + abs(fitHalf.y * dir.y) + 0.06;
  float front = mix(-span, span + 0.18, smoothstep(0.0, 0.72, burst));
  float frontWarp = (nsbFbm(p * 6.5, burst * 1.4) - 0.5) * 0.16;
  float waveDist = (along + frontWarp) - front;

  float keepMask = burst <= 0.001 ? 1.0 : smoothstep(-0.045, 0.045, waveDist);
  float activeWave = smoothstep(0.0, 0.07, burst) * (1.0 - smoothstep(0.68, 0.90, burst));
  float frontFlare = exp(-pow(waveDist / 0.032, 2.0)) * activeWave;

  vec3 light = vec3(0.0);

  // Stage pool beneath the active mark/burst (stays centred so alpha keys cleanly).
  float activity = mix(0.28, 1.0, ignite) * (1.0 - smoothstep(0.88, 0.995, burst) * 0.72);
  float stageHalo = exp(-dot(p * vec2(0.7, 1.25), p * vec2(0.7, 1.25)) * 6.5) * 0.15 * activity;
  light += mix(uColorB, uColorC, 0.35) * stageHalo;

  float haloPad = 0.08;
  if (ignite > 0.002 && (keepMask > 0.002 || frontFlare > 0.01) && abs(p.x) < fitHalf.x + haloPad && abs(p.y) < fitHalf.y + haloPad) {
    float aRaw = subjectAt(p, px * 1.0, fitBox, mipScale, hasTex);
    float aSoft = subjectAt(p, px * 4.5, fitBox, mipScale, hasTex);

    float eps = max(px * 1.6, 0.0022);
    float gx = subjectAt(p + vec2(eps, 0.0), px * 1.1, fitBox, mipScale, hasTex) - aRaw;
    float gy = subjectAt(p + vec2(0.0, eps), px * 1.1, fitBox, mipScale, hasTex) - aRaw;
    float gradEdge = clamp(length(vec2(gx, gy)) * 2.2, 0.0, 1.0);
    float coreEdge = pow(gradEdge, 2.2);

    float bloom = 0.0;
    float rBloom = 0.028;
    for (int k = 0; k < 4; k++) {
      bloom += subjectAt(p + NSB_HALO4[k] * rBloom, rBloom * 0.7, fitBox, mipScale, hasTex);
    }
    bloom = (bloom + aSoft) / 5.0;

    float colT = 0.5 + 0.52 * (p.y / max(fitHalf.y, 0.1)) + 0.18 * (p.x / max(fitHalf.x, 0.12));
    vec3 subjTint = neonGrad(colT);
    vec3 subjRim = mix(subjTint, vec3(1.0, 0.92, 1.0), 0.38);
    // Keep the fill translucent indigo/violet so the glowing neon rim carries strong colour saturation.
    vec3 subjGlow = subjTint * (bloom * 0.65 + aSoft * 0.16 + gradEdge * 1.55)
                  + subjRim * (coreEdge * 0.95)
                  + uColorB * (aRaw * 0.14);

    light += subjGlow * keepMask * ignite;
    float arcStrength = (gradEdge + aRaw * 0.75 + bloom * 0.35) * frontFlare;
    light += mix(uColorA, vec3(1.0, 0.92, 1.0), 0.45) * arcStrength * 1.55 * ignite;
  }

  float plumeOut = 1.0 - smoothstep(0.80, 0.985, burst);
  float plumeEnv = smoothstep(0.015, 0.15, burst) * plumeOut * ignite;
  float maxTravel = burst * uSplash * 0.58;
  float splashPad = 0.22 * (0.35 + 0.65 * burst);
  vec2 splashLo = -fitHalf + min(vec2(0.0), dir * maxTravel) - splashPad;
  vec2 splashHi = fitHalf + max(vec2(0.0), dir * maxTravel) + splashPad;

  if (plumeEnv > 0.002 && uSplash > 0.001 && p.x >= splashLo.x && p.x <= splashHi.x && p.y >= splashLo.y && p.y <= splashHi.y) {
    vec3 splashLight = vec3(0.0);
    for (int s = 0; s < 3; s++) {
      float fs = float(s) * 0.5;
      float travel = burst * uSplash * (0.04 + 0.52 * fs);
      vec2 qBase = p - dir * travel;
      if (abs(qBase.x) > fitHalf.x + splashPad || abs(qBase.y) > fitHalf.y + splashPad) continue;

      vec2 flowUv = vec2(dot(qBase, dir) * 2.4 - burst * 2.6 + fs * 0.75, dot(qBase, perp) * 6.8 + fs * 1.4);
      float n1 = nsbFbm(flowUv, burst * 0.75);
      float n2 = vnoise(vec2(flowUv.x * 2.2 - fs * 1.3, flowUv.y * 3.4 + n1 * 2.6));
      vec2 curl = perp * ((n1 - 0.47) * 0.22 * (0.28 + 0.72 * burst))
                + dir * ((n2 - 0.45) * 0.14 * burst);

      float src = subjectAt(qBase + curl, 0.004 + 0.010 * fs, fitBox, mipScale, hasTex);
      if (src <= 0.002) continue;

      // Crisp liquid-light splash ribbons: thin bright ridges, open dark gaps between tongues.
      float ridge = pow(clamp(1.0 - abs(2.0 * n1 - 1.0), 0.0, 1.0), 2.4);
      float tongue = smoothstep(0.35, 0.88, n2) * (0.25 + 0.75 * ridge);
      float stepW = (1.0 - fs * 0.25) * src * tongue;

      float gradPos = clamp(0.20 + 0.55 * fs + (p.y / max(fitH, 0.22)) * 0.38 + (n1 - 0.5) * 0.24, 0.0, 1.0);
      vec3 stepTint = neonGrad(gradPos);
      vec3 crestCol = mix(stepTint, vec3(1.0, 0.90, 1.0), 0.48) * pow(ridge * src, 2.3) * smoothstep(0.46, 0.90, n2);
      splashLight += (stepTint * stepW * 2.05 + crestCol * 1.15) * (1.0 - fs * 0.16);
    }

    // Two O(1) tiled spray/mist layers so broken strokes dissolve into fine glowing droplets.
    vec2 flowCoord = p - dir * (burst * uSplash * 0.42);
    float dropMask = subjectAt(flowCoord, 0.032, fitBox, mipScale, hasTex);
    if (dropMask > 0.005) {
      float sprayFade = smoothstep(0.05, 0.24, burst);
      vec2 flowLocal = vec2(dot(flowCoord, dir), dot(flowCoord, perp));

      vec2 g1 = flowLocal * 17.0;
      vec2 h1 = hash22(floor(g1) + vec2(3.7, 11.1));
      float d1 = length((fract(g1) - 0.5) - (h1 - 0.5) * 0.62);
      float sp1 = exp(-d1 * d1 * 64.0) * step(0.36, h1.x) * dropMask * sprayFade;
      vec3 c1 = neonGrad(clamp(0.2 + 0.75 * h1.y + (p.y / max(fitH, 0.25)) * 0.25, 0.0, 1.0));

      vec2 g2 = flowLocal * 29.0 + vec2(4.2, 7.9);
      vec2 h2 = hash22(floor(g2) + vec2(9.1, 2.3));
      float d2 = length((fract(g2) - 0.5) - (h2 - 0.5) * 0.65);
      float sp2 = exp(-d2 * d2 * 72.0) * step(0.44, h2.x) * dropMask * sprayFade;
      vec3 c2 = neonGrad(clamp(0.15 + 0.8 * h2.y, 0.0, 1.0));

      splashLight += c1 * sp1 * 2.1 + mix(c2, vec3(1.0, 0.94, 1.0), 0.3) * sp2 * 1.7;
    }

    light += splashLight * plumeEnv;
  }

  float shardFade = 1.0 - smoothstep(0.84, 0.99, burst);
  vec2 shardLaunchMax = dir * (burst * uSplash * 0.66);
  float shardBound = max(fitHalf.x, fitHalf.y) + 0.44;
  vec2 shardLo = min(vec2(0.0), shardLaunchMax) - shardBound;
  vec2 shardHi = max(vec2(0.0), shardLaunchMax) + shardBound;
  if (uShards > 0.005 && ignite > 0.002 && p.x >= shardLo.x && p.x <= shardHi.x && p.y >= shardLo.y && p.y <= shardHi.y) {
    float cycPhase = cyc * 6.283185;
    for (int i = 0; i < 12; i++) {
      float fi = float(i);
      vec2 r1 = hash22(vec2(fi * 4.31 + 1.7, fi * 8.19 + 0.9));
      vec2 r2 = hash22(vec2(fi * 6.73 + 3.3, fi * 2.41 + 5.7));
      bool isAmbient = i < 4;

      vec2 shardCenter;
      float shardAlpha;
      if (isAmbient) {
        vec2 ambPos = vec2((r1.x - 0.5) * (fitBox.x + 0.34), (r1.y - 0.5) * (fitBox.y + 0.24));
        shardCenter = ambPos + vec2(cos(cycPhase + r2.x * 6.28), sin(cycPhase + r2.y * 6.28)) * 0.04;
        shardAlpha = ignite * (1.0 - smoothstep(0.75, 0.98, burst)) * uShards * 0.85;
      } else {
        vec2 basePos = vec2((r1.x - 0.5) * fitBox.x * 0.9, (r1.y - 0.5) * fitBox.y * 0.9);
        float launch = burst * uSplash * (0.14 + 0.54 * r2.x);
        shardCenter = basePos + dir * launch + perp * ((r2.y - 0.5) * 0.38 * burst);
        shardAlpha = smoothstep(0.04, 0.20, burst) * shardFade * ignite * uShards;
      }
      if (shardAlpha <= 0.004) continue;

      float sz = mix(0.011, 0.028, r2.y);
      vec2 rel = p - shardCenter;
      float reach = sz * 3.4 + px * 4.0;
      if (abs(rel.x) > reach || abs(rel.y) > reach) continue;

      float ang = r2.x * 6.28318 + (isAmbient ? sin(cycPhase + fi) * 0.4 : burst * (2.6 + 2.8 * r1.x));
      float ca = cos(ang);
      float sa = sin(ang);
      vec2 q = vec2(rel.x * ca + rel.y * sa, -rel.x * sa + rel.y * ca);

      float d = roundBoxSd(q, vec2(sz * 0.5), sz * 0.22);
      float rim = exp(-pow(d / max(px * 1.5, sz * 0.095), 2.0));
      float fillTint = smoothstep(px * 1.5, -px * 1.5, d) * 0.16;
      float bloomSh = exp(-max(d, 0.0) / max(sz * 0.45, 0.005)) * 0.42;
      vec3 shCol = neonGrad(clamp(0.12 + 0.80 * r1.y, 0.0, 1.0));
      vec3 shLight = shCol * (rim * 1.25 + fillTint + bloomSh) + mix(shCol, vec3(1.0), 0.5) * rim * 0.28;
      light += shLight * shardAlpha;
    }
  }

  if (uv.y < 0.20) {
    float floorEnv = mix(0.28, 1.0, ignite) * (1.0 - smoothstep(0.84, 0.995, burst) * 0.72);
    float floorY = smoothstep(0.20, 0.0, uv.y);
    float floorX = exp(-p.x * p.x / max(fitHalf.x * fitHalf.x * 2.4, 0.16));
    light += mix(uColorC, uColorB, 0.48) * floorY * floorX * 0.34 * floorEnv;
  }

  // Channel-wise soft compression preserves neon hue saturation even in hot overlapping ribbons.
  vec3 scaled = max(light, vec3(0.0)) * (0.48 + uGlow * 0.44);
  vec3 lit = 1.0 - exp(-scaled);
  fragColor = vec4(clamp(uBackground + lit, 0.0, 1.0), 1.0);
}`,
  ),
  presets: [
    { name: "Magic word", values: { uSubject: textImage("MAGIC"), uSize: 0.72 } },
    { name: "Heart burst", values: { uSubject: SAMPLE_IMAGES.heart, uAngle: 52, uColorA: [1, 0.25, 0.55], uColorB: [1, 0.5, 0.2], uColorC: [1, 0.85, 0.35] } },
    { name: "Arcane cyan", values: { uColorA: [0.22, 0.95, 1], uColorB: [0.35, 0.52, 1], uColorC: [0.68, 0.38, 1], uAngle: 142 } },
    { name: "Solar flare", values: { uColorA: [1, 0.72, 0.18], uColorB: [1, 0.33, 0.18], uColorC: [1, 0.93, 0.55], uAngle: 65, uSplash: 1.25 } },
    { name: "Transparent", values: { uBackgroundAlpha: 0 } },
  ],
};

export const cometWandSweep: ShaderEffect = {
  kind: "shader",
  id: "comet-wand-sweep",
  name: "Comet wand sweep",
  description:
    "Twin interwoven magenta and cyan light ribbons arcing across the frame like a spell wand, leaving twinkling square sparkles in their wake.",
  category: "magic",
  transparent: true,
  loop: 1.6,
  rest: 0.7,
  tags: ["magic", "comet", "wand", "sweep", "ribbon", "sparkle", "ai", "overlay", "one-shot"],
  source: glsl(
    `// Comet wand sweep: continuous twin interwoven magenta and cyan light ribbons arcing across content with twinkling square sparkles in their wake.
uniform bool uAnimate;          // @control default=true label="Animate"
uniform float uProgress;        // @control min=0 max=1 default=0.45 label="Sweep progress"
uniform float uY;               // @control min=0.1 max=0.9 default=0.33 label="Vertical center"
uniform float uArch;            // @control min=-0.3 max=0.3 default=0.11 label="Wave arch"
uniform float uTilt;            // @control min=-0.3 max=0.3 default=0.18 label="Slope"
uniform float uThickness;       // @control min=0.004 max=0.05 default=0.016 label="Beam thickness"
uniform float uTail;            // @control min=0.15 max=1.2 default=0.68 label="Tail length"
uniform vec3 uCoreColor;        // @control color default=#FF4FD8 label="Magenta ribbon"
uniform vec3 uCyanColor;        // @control color default=#38BDF8 label="Cyan companion"
uniform vec3 uVioletColor;      // @control color default=#A855F7 label="Violet glow"
uniform int uSparkles;          // @control min=0 max=28 default=24 label="Wake sparkles"
uniform float uGlow;            // @control min=0 max=2 default=1.35 label="Glow"
uniform vec3 uBackground;       // @control color default=#111319 label="Background"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=0 label="Background opacity"`,
    HASH,
    `float roundBoxSd(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

vec4 over(vec4 acc, vec3 c, float a) {
  float ca = clamp(a, 0.0, 1.0);
  return vec4(acc.rgb * (1.0 - ca) + c * ca, acc.a * (1.0 - ca) + ca);
}

float waveY(float x) {
  return uY + (x - 0.5) * uTilt + sin(x * 4.8 - 0.55) * uArch;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float aspect = iResolution.x / max(iResolution.y, 1.0);
  vec2 pAspect = vec2(uv.x * aspect, uv.y);
  float prog = uAnimate ? smoothstep(0.0, 0.92, fract(iTime / 1.4)) : clamp(uProgress, 0.0, 1.0);

  float headX = mix(0.16, 1.52, prog);
  float tailX = headX - uTail;

  vec4 acc = vec4(0.0);
  float loX = min(tailX, headX);
  float hiX = max(tailX, headX);
  float spanX = max(headX - tailX, 1e-4);
  float haloReach = max(uThickness * 26.0, 0.055);
  float xc = clamp(uv.x, loX, hiX);
  float baseBandY = uY + (xc - 0.5) * uTilt;
  float localYSpan = abs(uArch) * 1.45 + haloReach + abs(uv.x - xc) * abs(uTilt);
  if (
    pAspect.x >= loX * aspect - haloReach &&
    pAspect.x <= hiX * aspect + haloReach &&
    abs(uv.y - baseBandY) <= localYSpan
  ) {
    float y1c = waveY(xc);
    float dy1 = uTilt + 4.8 * cos(xc * 4.8 - 0.55) * uArch;
    vec2 t1 = vec2(aspect, dy1);
    vec2 diff1 = pAspect - vec2(xc * aspect, y1c);
    float x1 = clamp(xc + dot(diff1, t1) / dot(t1, t1), loX, hiX);
    vec2 diff1p = pAspect - vec2(x1 * aspect, waveY(x1));
    float d1cSq = dot(diff1, diff1);
    float d1pSq = dot(diff1p, diff1p);
    float minD1 = sqrt(min(d1cSq, d1pSq));
    float bestS1 = clamp(((d1pSq < d1cSq ? x1 : xc) - tailX) / spanX, 0.0, 1.0);

    float phase2c = xc * 8.5 + prog * 2.5;
    float y2c = y1c + sin(phase2c) * (uArch * 0.36);
    float dy2 = dy1 + 8.5 * cos(phase2c) * (uArch * 0.36);
    vec2 t2 = vec2(aspect, dy2);
    vec2 diff2 = pAspect - vec2(xc * aspect, y2c);
    float x2 = clamp(xc + dot(diff2, t2) / dot(t2, t2), loX, hiX);
    float y2p = waveY(x2) + sin(x2 * 8.5 + prog * 2.5) * (uArch * 0.36);
    vec2 diff2p = pAspect - vec2(x2 * aspect, y2p);
    float d2cSq = dot(diff2, diff2);
    float d2pSq = dot(diff2p, diff2p);
    float minD2 = sqrt(min(d2cSq, d2pSq));
    float bestS2 = clamp(((d2pSq < d2cSq ? x2 : xc) - tailX) / spanX, 0.0, 1.0);

    float taper1 = smoothstep(0.0, 0.42, bestS1) * smoothstep(1.0, 0.9, bestS1 * 0.92);
    float w1 = uThickness * (0.28 + 1.05 * taper1);
    float core1 = exp(-pow(minD1 / max(w1 * 0.65, 0.002), 2.0));
    float halo1 = exp(-minD1 / max(w1 * 3.8, 0.01)) * 0.82 * taper1;

    float taper2 = smoothstep(0.08, 0.52, bestS2) * smoothstep(1.0, 0.88, bestS2 * 0.94);
    float w2 = uThickness * 0.72 * (0.28 + 0.95 * taper2);
    float core2 = exp(-pow(minD2 / max(w2 * 0.62, 0.002), 2.0));
    float halo2 = exp(-minD2 / max(w2 * 3.4, 0.01)) * 0.72 * taper2;

    vec2 headPos = vec2(headX * aspect, waveY(headX));
    float dHead = length(pAspect - headPos);
    float headFlash = exp(-dHead / (uThickness * 3.8)) * smoothstep(1.3, 0.95, headX);

    acc = over(acc, uVioletColor, clamp(halo1 * 0.78 * uGlow, 0.0, 1.0));
    acc = over(acc, mix(uCoreColor, vec3(1.0, 0.94, 0.99), core1 * 0.84), clamp(core1 * taper1 * 1.25, 0.0, 1.0));

    acc = over(acc, uCyanColor, clamp(halo2 * 0.76 * uGlow, 0.0, 1.0));
    acc = over(acc, mix(uCyanColor, vec3(0.92, 0.99, 1.0), core2 * 0.82), clamp(core2 * taper2 * 1.15, 0.0, 1.0));

    acc = over(acc, mix(uCyanColor, vec3(1.0), 0.72), headFlash * 0.88);
  }

  int nSpark = clamp(uSparkles, 0, 28);
  float px = 1.0 / iResolution.y;
  float sparkBandY = uY + (clamp(uv.x, 0.0, 1.0) - 0.5) * uTilt;
  if (nSpark > 0 && headX > 0.05 && uv.x <= min(headX + 0.22, 1.18) && abs(uv.y - sparkBandY) <= abs(uArch) + 0.48) {
    float maxReach = 0.038 * 4.8 + px * 4.0;
    for (int i = 0; i < 28; i++) {
      if (i >= nSpark) break;
      float fi = float(i);
      vec2 r1 = hash22(vec2(fi * 4.17 + 2.1, fi * 7.83 + 1.4));

      float sx = mix(0.05, 0.96, r1.x);
      float trigger = smoothstep(sx, sx + 0.16, headX);
      if (trigger <= 0.005) continue;

      float spX = sx + (r1.y - 0.5) * 0.09;
      float relX = (uv.x - spX) * aspect;
      if (abs(relX) > maxReach) continue;

      vec2 r2 = hash22(vec2(fi * 3.37 + 5.2, fi * 9.11 + 0.7));
      float sz = mix(0.015, 0.038, r2.y);
      float spReach = sz * 4.8 + px * 4.0;
      if (abs(relX) > spReach) continue;

      float age = max(0.0, headX - sx);
      float spY = waveY(sx) + (r2.x - 0.5) * 0.38 + age * (r2.x - 0.45) * 0.16;
      float relY = uv.y - spY;
      if (abs(relY) > spReach) continue;

      float fade = trigger * exp(-age * 1.15);
      vec2 rel = vec2(relX, relY);
      float ang = r2.y * 6.28318 + age * 2.2;
      float ca = cos(ang);
      float sa = sin(ang);
      vec2 q = vec2(rel.x * ca + rel.y * sa, -rel.x * sa + rel.y * ca);

      float sd = roundBoxSd(q, vec2(sz * 0.5), sz * 0.28);
      float sRim = smoothstep(sz * 0.22 + px * 1.5, 0.0, abs(sd));
      float sFill = smoothstep(px * 1.8, -px * 1.8, sd) * 0.55;
      float sGlow = exp(-max(sd, 0.0) / (sz * 0.7)) * 0.65;
      float twinkle = 0.65 + 0.35 * sin(age * 14.0 + fi * 2.3);

      vec3 spCol = r1.y > 0.42 ? mix(uCoreColor, uVioletColor, r2.x) : uCyanColor;
      spCol = mix(spCol, vec3(0.96, 0.98, 1.0), sRim * 0.65 + sFill * 0.3);
      acc = over(acc, spCol, clamp((sRim + sFill + sGlow) * fade * twinkle, 0.0, 1.0));
    }
  }

  float bgA = clamp(uBackgroundAlpha, 0.0, 1.0);
  vec4 outPremul = vec4(acc.rgb + uBackground * bgA * (1.0 - acc.a), acc.a + bgA * (1.0 - acc.a));
  vec3 outRgb = outPremul.a > 1e-4 ? outPremul.rgb / outPremul.a : uBackground;
  fragColor = vec4(clamp(outRgb, 0.0, 1.0), clamp(outPremul.a, 0.0, 1.0));
}`,
  ),
  presets: [
    { name: "With background", values: { uBackgroundAlpha: 1 } },
    { name: "Arcane ice", values: { uCoreColor: [0.49, 0.83, 0.99], uCyanColor: [0.65, 0.95, 0.99], uVioletColor: [0.39, 0.4, 0.95] } },
    { name: "Gold wand", values: { uCoreColor: [1, 0.82, 0.28], uCyanColor: [1, 0.95, 0.75], uVioletColor: [0.98, 0.45, 0.09] } },
    { name: "Flat beam", values: { uArch: 0, uTilt: 0, uY: 0.5 } },
  ],
};

export const melodyRibbon: ShaderEffect = {
  kind: "shader",
  id: "melody-ribbon",
  name: "Melody ribbon",
  description:
    "Luminous gold, violet and cyan light ribbons winding along a sweeping figure-eight, or along any path (round a closed one, drawn on and off along an open one), with a star head, floating musical notes and fairy-dust sparkles.",
  category: "path",
  transparent: true,
  loop: 8,
  rest: 4,
  tags: ["magic", "music", "note", "melody", "ribbon", "sparkle", "fairy", "overlay", "trail", "path"],
  source: glsl(
    `// Melody ribbon: interwoven golden-violet light ribbons winding in graceful loops with glowing musical notes and sparkles.
uniform vec3 uColorA;           // @control color default=#FFD24A label="Ribbon gold"
uniform vec3 uColorB;           // @control color default=#B86BFF label="Harmonic violet"
uniform vec3 uColorC;           // @control color default=#5CE1FF label="Counterpoint cyan"
uniform vec3 uBackground;       // @control color default=#0E1426 label="Background"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=0 label="Background opacity"
uniform float uThickness;       // @control min=0.4 max=2 default=1 label="Ribbon width"
uniform float uNotes;           // @control min=0 max=1 default=1 label="Musical notes"
uniform float uSparkles;        // @control min=0 max=1 default=0.85 label="Fairy dust"
uniform float uGlow;            // @control min=0.3 max=2 default=1.05 label="Bloom"
uniform float uSpeed;           // @control min=0.2 max=2 default=1 label="Flow speed"
uniform bool uAnimate;          // @control default=true label="Animate"
uniform float uProgress;        // @control min=0 max=1 default=0.5 label="Progress (when still)"
uniform sampler2D uPath;        // @control path default="" margin=0.12 label="Path (instead of the figure-eight)"
uniform float uLength;          // @control min=0.1 max=1 default=0.78 label="Ribbon length (share of a path)"
uniform float uUnit;            // @control min=0 max=16384 default=0 label="Size unit (px, 0 = frame height)"`,
    HASH,
    ROTATE,
    PATH,
    `float melodyUnit() {
  return uUnit > 0.0 ? uUnit : iResolution.y;
}

vec2 ribbonPoint(float s, float phase, float aspect) {
  float a = (s - phase) * 6.2831853;
  float rx = min(aspect * 0.37, 0.60);
  float x = sin(a) * rx + 0.08 * sin(a * 2.0 + 0.9);
  float y = 0.22 * sin(a * 2.0 + 0.35) + 0.09 * cos(a - 0.5);
  return vec2(x, y);
}

// Along uPath (gLen > 0): its length, whether it closes, how far along the head is and how long the ribbon is, in
// pixels. Round a closed path the head laps it; along an open one it enters at the start and leaves past the end.
float gLen;
bool gClosed;
float gHead;
float gTail;
float gWBase;
float gPx;
float gRibReach;

// The glow of each ribbon at distance d from one of its passes, u along the ribbon (0 at the head, 1 at the tail
// end), windowed smoothly to nothing by gRibReach. Every pass near a pixel adds its glow through max(), so the glow
// stays continuous where the nearest pass changes (a bright stretch next to a faded one) instead of cutting off.
vec3 ribGlowA(float d, float u) {
  if (d >= gRibReach) return vec3(0.0);
  float fade = smoothstep(1.0, 0.10, u);
  float width = gWBase * (0.35 + 0.95 * (1.0 - u));
  float core = exp(-pow(d / max(width * 0.34, gPx), 2.0)) * fade;
  float halo = exp(-d / (width * 2.5)) * 0.58 * fade * uGlow;
  vec3 tint = mix(uColorA, vec3(1.0, 0.97, 0.86), core * 0.65);
  return tint * clamp(core * 0.85 + halo, 0.0, 1.0) * smoothstep(gRibReach, gRibReach * 0.45, d);
}

vec3 ribGlowB(float d, float u) {
  if (d >= gRibReach) return vec3(0.0);
  float fade = smoothstep(1.0, 0.16, u) * smoothstep(0.02, 0.18, u);
  float width = gWBase * 0.88 * (0.35 + 0.75 * (1.0 - u));
  float core = exp(-pow(d / max(width * 0.38, gPx), 2.0)) * fade;
  float halo = exp(-d / (width * 2.8)) * 0.56 * fade * uGlow;
  vec3 tint = mix(uColorB, vec3(0.98, 0.88, 1.0), core * 0.50);
  return tint * clamp(core * 0.75 + halo, 0.0, 1.0) * smoothstep(gRibReach, gRibReach * 0.45, d);
}

vec3 ribGlowC(float d, float u) {
  if (d >= gRibReach) return vec3(0.0);
  float fade = smoothstep(0.96, 0.14, u) * smoothstep(0.04, 0.22, u);
  float width = gWBase * 0.65 * (0.35 + 0.65 * (1.0 - u));
  float core = exp(-pow(d / max(width * 0.40, gPx), 2.0)) * fade;
  float halo = exp(-d / (width * 2.4)) * 0.42 * fade * uGlow;
  vec3 tint = mix(uColorC, vec3(0.92, 0.99, 1.0), core * 0.45);
  return tint * clamp(core * 0.65 + halo, 0.0, 1.0) * smoothstep(gRibReach, gRibReach * 0.45, d);
}

// The ribbon's point back of the way from its head (0) to its tail end (1), in frame units (as p), and 1, or 0 where
// that is off an open path's ends.
vec3 melodyPoint(float back, float phase, float aspect) {
  if (gLen <= 0.0) return vec3(ribbonPoint(-back * 0.78, phase, aspect), 1.0);
  float a = gHead - back * gTail;
  float on = 1.0;
  if (gClosed) {
    a = mod(a, gLen);
  } else {
    on = step(0.0, a) * step(a, gLen);
    a = clamp(a, 0.0, gLen);
  }
  return vec3((pathAt(uPath, a).xy - 0.5 * iResolution.xy) / melodyUnit(), on);
}

// Adds the passes of the ribbon along uPath near fragCoord fc, between lo and hi (pixels along the path; headAt is
// where the head is on that stretch), to the glow so far of the three ribbons: every pass, so ribbons crossing
// themselves draw over each other.
void ribbonPasses(vec2 fc, float lo, float hi, float headAt, float phase, float pathReach, inout vec3 gA, inout vec3 gB, inout vec3 gC) {
  if (hi <= lo) return;
  // Points closer along the path than the stretch of one pass inside the reach are the same pass.
  float unit = melodyUnit();
  vec4 hits[4];
  int count = pathHits(uPath, fc, pathReach * unit, 0.3 * unit, lo, hi, hits);
  float endTol = max(1e-3, gLen * 1e-5);
  for (int j = 0; j < 4; j++) {
    if (j >= count) break;
    float u = (headAt - hits[j].y) / gTail;
    float d = hits[j].x / unit;
    float sd = d * hits[j].z;
    float env = 4.0 * u * (1.0 - u);
    float angW = u * 7.8 - phase * 6.28318;
    float waveB = sin(angW) * 0.068 * (0.25 + 0.75 * env);
    float waveC = cos(angW * 0.82 + 1.1) * 0.052 * (0.2 + 0.8 * env);
    gA = max(gA, ribGlowA(d, u));
    float dB = abs(sd - waveB);
    float dC = abs(sd + waveC + 0.015);
    if (!gClosed && (hits[j].y <= endTol || hits[j].y >= gLen - endTol)) {
      vec4 ep = pathAt(uPath, hits[j].y <= endTol ? 0.0 : gLen);
      vec2 rel = (fc - ep.xy) / unit;
      vec2 t = ep.zw;
      vec2 n = vec2(t.y, -t.x);
      float past = max(0.0, hits[j].y <= endTol ? -dot(rel, t) : dot(rel, t));
      float perp = dot(rel, n);
      dB = length(vec2(past, perp - waveB));
      dC = length(vec2(past, perp + waveC + 0.015));
    }
    gB = max(gB, ribGlowB(dB, u));
    gC = max(gC, ribGlowC(dC, u));
  }
}

// uPath's bounds in frame units (as p): min x, min y, max x, max y.
vec4 pathBox() {
  vec3 f = pathFrame(uPath);
  vec4 b = texelFetch(uPath, ivec2(1, 1), 0);
  vec2 lo = b.xy * f.z + f.xy;
  vec2 hi = b.zw * f.z + f.xy;
  float unit = melodyUnit();
  vec2 a = (vec2(lo.x, iResolution.y - hi.y) - 0.5 * iResolution.xy) / unit;
  vec2 c = (vec2(hi.x, iResolution.y - lo.y) - 0.5 * iResolution.xy) / unit;
  return vec4(a, c);
}

float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

// The distance to a segment and how far along it (0 to 1) the nearest point is.
vec2 sdSegH(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return vec2(length(pa - ba * h), h);
}

float sdNoteHead(vec2 p, float sz) {
  vec2 q = rot(-0.42) * p;
  return length(q * vec2(0.76, 1.08)) - sz;
}

float sdEighthNote(vec2 p, float sz) {
  float head = sdNoteHead(p, sz);
  vec2 stemBot = vec2(sz * 0.92, sz * 0.12);
  vec2 stemTop = vec2(sz * 0.92, sz * 3.15);
  float stem = sdSeg(p, stemBot, stemTop) - sz * 0.2;
  vec2 f1 = stemTop + vec2(sz * 1.2, -sz * 0.65);
  vec2 f2 = stemTop + vec2(sz * 1.45, -sz * 1.65);
  float flag = min(sdSeg(p, stemTop, f1), sdSeg(p, f1, f2)) - sz * 0.22;
  return min(min(head, stem), flag);
}

float sdBeamedNotes(vec2 p, float sz) {
  vec2 oL = vec2(-sz * 1.45, -sz * 0.18);
  vec2 oR = vec2(sz * 1.45, sz * 0.22);
  float hL = sdNoteHead(p - oL, sz * 0.92);
  float hR = sdNoteHead(p - oR, sz * 0.92);
  vec2 sLB = oL + vec2(sz * 0.85, sz * 0.1);
  vec2 sLT = oL + vec2(sz * 0.85, sz * 2.95);
  vec2 sRB = oR + vec2(sz * 0.85, sz * 0.1);
  vec2 sRT = oR + vec2(sz * 0.85, sz * 2.95);
  float stems = min(sdSeg(p, sLB, sLT), sdSeg(p, sRB, sRT)) - sz * 0.19;
  float beam = sdSeg(p, sLT, sRT) - sz * 0.34;
  return min(min(hL, hR), min(stems, beam));
}

float sparkleStar(vec2 d, float sz) {
  float r = length(d);
  float core = exp(-r * r / max(sz * sz * 0.18, 1e-6));
  float ax = exp(-abs(d.x) / (sz * 0.11)) * exp(-abs(d.y) / (sz * 1.05));
  float ay = exp(-abs(d.y) / (sz * 0.11)) * exp(-abs(d.x) / (sz * 1.05));
  return core + 0.72 * (ax + ay);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float unit = melodyUnit();
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / unit;
  float aspect = iResolution.x / iResolution.y;
  float px = 1.0 / unit;
  float rx = min(aspect * 0.37, 0.60);
  float phase = uAnimate ? fract(iTime * uSpeed / 8.0) : uProgress;

  float ribReach = 0.10 + 0.08 * uThickness;
  float pathReach = ribReach + 0.07;
  float headSz = 0.052 * uThickness;
  float headReach = max(0.28, headSz * 4.5);
  float maxNoteSz = 0.0185 * (0.7 + 0.3 * uThickness);
  float padX = max(max(pathReach, headReach), uNotes > 0.01 ? 0.09 + 9.2 * maxNoteSz : 0.21);
  float padYUp = max(max(pathReach, headReach), uNotes > 0.01 ? 0.16 + 10.3 * maxNoteSz : 0.23);
  float padYDown = max(max(pathReach, headReach), uNotes > 0.01 ? 0.11 + 8.1 * maxNoteSz : 0.19);

  gLen = pathLength(uPath);
  gClosed = false;
  gHead = 0.0;
  gTail = 0.0;
  vec4 box = vec4(-rx - 0.08 - padX, -0.31 - padYDown, rx + 0.08 + padX, 0.31 + padYUp);
  if (gLen > 0.0) {
    gClosed = length(pathAt(uPath, 0.0).xy - pathAt(uPath, gLen).xy) < 2.0;
    gTail = clamp(uLength, 0.1, 1.0) * gLen;
    gHead = gClosed ? phase * gLen : phase * (gLen + gTail);
    box = pathBox() + vec4(-padX, -padYDown, padX, padYUp);
  }

  vec3 glowRgb = vec3(0.0);

  if (p.x >= box.x && p.y >= box.y && p.x <= box.z && p.y <= box.w) {
    float arcLen = 0.78;
    float wBase = 0.0115 * uThickness;
    gWBase = wBase;
    gPx = px;
    gRibReach = ribReach;
    vec3 gA = vec3(0.0);
    vec3 gB = vec3(0.0);
    vec3 gC = vec3(0.0);

    if (gLen > 0.0) {
      // The three ribbons along the path: the gold one on it, the other two waving either side as they do
      // round the figure-eight (to first order: the offset measured straight out from the path). Round a closed
      // path the ribbon can run on past its start: that part is its tail end, back at the end of the path.
      float lo = gHead - gTail;
      ribbonPasses(fragCoord, max(lo, 0.0), min(gHead, gLen), gHead, phase, pathReach, gA, gB, gC);
      if (gClosed && lo < 0.0) ribbonPasses(fragCoord, gLen + lo, gLen, gHead + gLen, phase, pathReach, gA, gB, gC);
    } else if (abs(p.x) <= rx + 0.08 + pathReach && abs(p.y) <= 0.31 + pathReach) {
      const int SEGS = 12;
      float dStep = -(arcLen / float(SEGS)) * 6.2831853;
      float cSt = cos(dStep);
      float sSt = sin(dStep);
      float a0 = -phase * 6.2831853;
      vec2 cs = vec2(cos(a0), sin(a0));

      vec2 prevA = vec2(cs.y * rx + 0.08 * sin(a0 * 2.0 + 0.9), 0.22 * sin(a0 * 2.0 + 0.35) + 0.09 * cos(a0 - 0.5));
      vec2 prevB = prevA + vec2(0.0, 0.028);
      vec2 prevC = prevA - vec2(0.0, 0.022);

      for (int i = 1; i <= SEGS; i++) {
        float u = float(i) / float(SEGS);
        // Step trig unit vector around circle with 4 multiplies instead of calling sin/cos.
        cs = vec2(cs.x * cSt - cs.y * sSt, cs.x * sSt + cs.y * cSt);
        float s2 = 2.0 * cs.y * cs.x;
        float c2 = cs.x * cs.x - cs.y * cs.y;
        // sin(2a + 0.9), sin(2a + 0.35), cos(a - 0.5) expanded via addition formulas.
        float sin2a09 = s2 * 0.62161 + c2 * 0.78333;
        float sin2a35 = s2 * 0.93937 + c2 * 0.34290;
        float cosam05 = cs.x * 0.87758 + cs.y * 0.47943;
        vec2 curA = vec2(cs.y * rx + 0.08 * sin2a09, 0.22 * sin2a35 + 0.09 * cosam05);

        float env = 4.0 * u * (1.0 - u);
        float angW = u * 7.8 - phase * 6.28318;
        float waveB = sin(angW) * 0.068 * (0.25 + 0.75 * env);
        float waveC = cos(angW * 0.82 + 1.1) * 0.052 * (0.2 + 0.8 * env);
        vec2 tang = normalize(curA - prevA + vec2(1e-5, 0.0));
        vec2 norm = vec2(-tang.y, tang.x);
        vec2 curB = curA + norm * waveB;
        vec2 curC = curA - norm * (waveC + 0.015);

        vec2 bMin = min(prevA, curA) - vec2(pathReach);
        vec2 bMax = max(prevA, curA) + vec2(pathReach);
        if (p.x >= bMin.x && p.x <= bMax.x && p.y >= bMin.y && p.y <= bMax.y) {
          // The place on the ribbon follows the nearest point along the segment, so width and fade
          // change smoothly across the joints between segments rather than stepping at each one.
          float u0 = float(i - 1) / float(SEGS);
          vec2 hA = sdSegH(p, prevA, curA);
          float dA = hA.x;
          gA = max(gA, ribGlowA(dA, u0 + hA.y / float(SEGS)));
          if (dA < pathReach) {
            vec2 hB = sdSegH(p, prevB, curB);
            gB = max(gB, ribGlowB(hB.x, u0 + hB.y / float(SEGS)));
            vec2 hC = sdSegH(p, prevC, curC);
            gC = max(gC, ribGlowC(hC.x, u0 + hC.y / float(SEGS)));
          }
        }
        prevA = curA;
        prevB = curB;
        prevC = curC;
      }
    }

    glowRgb += gA + gB + gC;

    vec3 head = melodyPoint(0.0, phase, aspect);
    vec2 dHead = p - head.xy;
    if (head.z > 0.5 && abs(dHead.x) < headReach && abs(dHead.y) < headReach) {
      float rHead = length(dHead);
      if (rHead < headReach) {
        float headStar = sparkleStar(dHead, headSz);
        float headHalo = exp(-rHead * 16.0) * 0.65 * uGlow;
        float headWin = smoothstep(headReach, headReach * 0.55, rHead);
        glowRgb += mix(uColorA, vec3(1.0, 0.98, 0.9), headStar * 0.6) * clamp(headStar * 0.85 + headHalo, 0.0, 1.0) * headWin;
      }
    }

    if (uNotes > 0.01) {
      for (int i = 0; i < 6; i++) {
        float fi = float(i);
        float life = fract(phase * 2.0 + fi / 6.0);
        float noteAlpha = smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.68, 1.0, life)) * uNotes;
        if (noteAlpha <= 0.01) continue;
        vec3 from = melodyPoint(life * 0.95, phase, aspect);
        if (from.z < 0.5) continue;

        vec2 h = hash22(vec2(fi * 3.17 + 1.3, 7.91));
        vec2 origin = from.xy;
        float driftX = (h.x - 0.5) * 0.14 * life + 0.018 * sin(life * 9.0 + fi * 2.1);
        float driftY = (0.04 + 0.12 * h.y) * life * (h.x > 0.25 ? 1.0 : -0.65);
        vec2 pos = origin + vec2(driftX, driftY);
        vec2 rel = p - pos;
        float sz = (0.013 + 0.0055 * h.y) * (0.7 + 0.3 * uThickness);
        float reach = sz * 9.2;
        vec2 cRel = rel - vec2(0.0, sz * 1.1);
        if (abs(cRel.x) > reach || abs(cRel.y) > reach || dot(cRel, cRel) > reach * reach) continue;

        float tilt = (h.x - 0.5) * 0.28 + 0.08 * sin(life * 7.0 + fi);
        vec2 q = rot(tilt) * rel;
        float dNote = (i % 2 == 0) ? sdBeamedNotes(q, sz) : sdEighthNote(q, sz);
        float fill = 1.0 - smoothstep(-px * 1.2, px * 1.4, dNote);
        float noteWin = smoothstep(sz * 5.5, sz * 2.75, max(dNote, 0.0));
        float aura = exp(-max(dNote, 0.0) / (sz * 1.4)) * 0.45 * uGlow * noteWin;
        vec3 nCol = mix(uColorA, uColorB, smoothstep(0.25, 0.9, h.x) * 0.45);
        vec3 litNote = mix(nCol, vec3(1.0, 0.97, 0.85), fill * 0.5);
        glowRgb += litNote * clamp((fill * 0.95 + aura * 0.55) * noteAlpha, 0.0, 1.0);
      }
    }

    if (uSparkles > 0.01) {
      for (int i = 0; i < 8; i++) {
        float fi = float(i);
        float life = fract(phase * 3.0 + fi / 8.0);
        float twinkle = 0.45 + 0.55 * sin(phase * 25.1327 + fi * 4.3);
        float fade = smoothstep(0.0, 0.1, life) * (1.0 - smoothstep(0.55, 1.0, life)) * twinkle * uSparkles;
        if (fade <= 0.02) continue;
        vec3 from = melodyPoint(life, phase, aspect);
        if (from.z < 0.5) continue;

        vec2 h = hash22(vec2(fi * 5.71 + 2.1, 13.4));
        vec2 origin = from.xy;
        vec2 spread = (h - 0.5) * vec2(0.18, 0.15) * (0.35 + 0.85 * life);
        vec2 pos = origin + spread + vec2(0.0, 0.04 * life);
        vec2 rel = p - pos;
        float sz = 0.0095 + 0.012 * hash12(vec2(fi, 4.7));
        float reach = sz * 4.5;
        if (abs(rel.x) > reach || abs(rel.y) > reach) continue;
        float r2 = dot(rel, rel);
        if (r2 > reach * reach) continue;

        float st = sparkleStar(rel, sz) * smoothstep(reach, reach * 0.5, sqrt(r2));
        vec3 sCol = mix(uColorA, mix(uColorB, uColorC, h.y), step(0.55, h.x));
        glowRgb += mix(sCol, vec3(1.0, 0.98, 0.92), st * 0.45) * clamp(st * fade * 0.85, 0.0, 1.0);
      }
    }
  }

  float fxAlpha = clamp(max(glowRgb.r, max(glowRgb.g, glowRgb.b)), 0.0, 1.0);
  vec3 fxRgb = fxAlpha > 1e-4 ? clamp(glowRgb / fxAlpha, 0.0, 1.0) : vec3(0.0);

  float bgA = clamp(uBackgroundAlpha, 0.0, 1.0);
  vec4 outPremul = vec4(fxRgb * fxAlpha + uBackground * bgA * (1.0 - fxAlpha), fxAlpha + bgA * (1.0 - fxAlpha));
  vec3 outRgb = outPremul.a > 1e-4 ? outPremul.rgb / outPremul.a : uBackground;
  fragColor = vec4(clamp(outRgb, 0.0, 1.0), clamp(outPremul.a, 0.0, 1.0));
}`,
  ),
  presets: [
    { name: "With background", values: { uBackgroundAlpha: 1 } },
    { name: "Moonlight soprano", values: { uColorA: [0.56, 0.88, 1], uColorB: [0.51, 0.55, 0.97], uColorC: [0.94, 0.96, 1], uBackgroundAlpha: 1 } },
    { name: "Warm ember song", values: { uColorA: [1, 0.55, 0.2], uColorB: [0.96, 0.25, 0.37], uColorC: [1, 0.89, 0.52], uBackgroundAlpha: 1 } },
    { name: "Pure ribbons", values: { uNotes: 0, uSparkles: 0.4, uGlow: 1.25 } },
  ],
};

export const transitionCosmicVortex: ShaderEffect = {
  kind: "shader",
  id: "transition-cosmic-vortex",
  name: "Cosmic vortex",
  description:
    "Swirling magenta and teal paint ribbons, molten gold kintsugi veins and tumbling neon pixel chips spiral both pictures into a golden-white singularity flash.",
  category: "transition",
  video: "transition",
  tags: ["transition", "vortex", "spiral", "cosmic", "ribbon", "gold", "pixel", "flash", "image", "slideshow"],
  loop: 4,
  source: glsl(
    `// Cosmic vortex transition: pictures twist into logarithmic paint ribbons, molten gold filaments and pixel chips before resolving out of a singularity flash.
uniform sampler2D uFrom;   // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="From image"
uniform sampler2D uTo;     // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.city} label="To image"
uniform bool uAnimate;     // @control default=true label="Animate"
uniform float uProgress;   // @control min=0 max=1 default=0.5 label="Progress (when still)"
uniform vec3 uColorA;      // @control color default=#EC4899 label="Vortex magenta"
uniform vec3 uColorB;      // @control color default=#2DD4BF label="Vortex teal-cyan"
uniform vec3 uGold;        // @control color default=#FDE047 label="Gold filament"
uniform float uTwist;      // @control min=1 max=10 default=5.2 label="Spiral twist"
uniform float uPixels;     // @control min=0 max=1 default=0.9 label="Pixel shards"
uniform float uFlash;      // @control min=0 max=2 default=1 label="Singularity flash"
${BACKDROP_CONTROLS}`,
    HASH,
    NOISE,
    ROTATE,
    PICTURE,
    `float progress() {
  return uAnimate ? smoothstep(0.08, 0.92, 0.5 - 0.5 * cos(iTime * 6.2831853 / 4.0)) : uProgress;
}

vec4 vortexSample(sampler2D tex, vec2 uv, vec2 chromaShift, float chromaAmt) {
  vec4 center = pictureRGBA(tex, clamp(uv, 0.0, 1.0));
  if (chromaAmt <= 0.0002) return center;
  vec4 rTap = pictureRGBA(tex, clamp(uv + chromaShift, 0.0, 1.0));
  vec4 bTap = pictureRGBA(tex, clamp(uv - chromaShift, 0.0, 1.0));
  return vec4(rTap.r, center.g, bTap.b, center.a);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float aspect = iResolution.x / iResolution.y;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  float r = length(p);
  float ang = atan(p.y, p.x);

  float t = progress();
  // Never below 0: at t = 1 the sine rounds just under it, and pow of a negative is NaN (a black frame).
  float on = max(sin(3.14159265 * t), 0.0);
  float peak = pow(on, 1.35);

  float spinFrom = uTwist * t * t * (1.25 - 0.55 * clamp(r, 0.0, 1.2));
  float spinTo = -uTwist * (1.0 - t) * (1.0 - t) * (1.25 - 0.55 * clamp(r, 0.0, 1.2));
  float zoomFrom = 1.0 + 0.55 * t * t;
  float zoomTo = 1.0 + 0.55 * (1.0 - t) * (1.0 - t);

  vec2 pFrom = (rot(spinFrom) * p) * zoomFrom;
  vec2 pTo = (rot(spinTo) * p) * zoomTo;
  vec2 uvFrom = vec2(pFrom.x / aspect + 0.5, pFrom.y + 0.5);
  vec2 uvTo = vec2(pTo.x / aspect + 0.5, pTo.y + 0.5);

  float chroma = 0.01 * peak * smoothstep(0.05, 0.65, r);
  vec2 radDir = p / max(r, 1e-4) * vec2(1.0 / aspect, 1.0);
  vec4 cFrom = vortexSample(uFrom, uvFrom, radDir * chroma, chroma);
  vec4 cTo = vortexSample(uTo, uvTo, radDir * chroma, chroma);

  float blendCut = smoothstep(0.32, 0.68, t);
  vec4 col = mix(cFrom, cTo, blendCut);
  col.rgb *= mix(1.0, 0.16 + 0.36 * smoothstep(0.05, 0.72, r), peak * 0.92);

  vec2 dir = vec2(cos(ang), sin(ang));
  float logR = log(max(r, 0.018));
  float warp = (vnoise(dir * 2.2 + vec2(logR * 1.4 - t * 2.6, t * 1.8)) - 0.5) * 2.4;

  float armA = 0.5 + 0.5 * sin(ang * 3.0 - logR * 4.6 - t * 12.0 + warp);
  float armB = 0.5 + 0.5 * sin(ang * 4.0 - logR * 5.2 - t * 13.0 - warp * 0.8 + 2.094);
  float ribbon1 = smoothstep(0.60, 0.92, armA) * 0.66;
  float ribbon2 = smoothstep(0.62, 0.93, armB) * 0.72;
  float goldLine = smoothstep(0.972, 0.997, abs(sin(ang * 2.0 - logR * 4.2 - t * 11.0 + warp * 1.35 + 0.7)));
  float radialMask = smoothstep(0.03, 0.15, r) * (1.0 - smoothstep(0.68, 1.18, r));

  vec3 vortexRgb = uColorA * ribbon1 * 0.70
                 + uColorB * ribbon2 * 0.75
                 + uGold * (goldLine * 1.10 + ribbon1 * ribbon2 * 0.28);
  col.rgb = mix(col.rgb, clamp(col.rgb + vortexRgb, 0.0, 1.0), peak * radialMask);

  if (uPixels > 0.01 && peak > 0.02) {
    vec2 sp = rot(-t * 3.6) * p;
    float gridScale = 22.0;
    vec2 g = sp * gridScale;
    vec2 cell = floor(g);
    vec2 f = fract(g) - 0.5;
    vec2 cellWorld = rot(t * 3.6) * ((cell + 0.5) / gridScale);
    float rc = length(cellWorld);
    float ac = atan(cellWorld.y, cellWorld.x);
    float armBand = 0.5 + 0.5 * sin(ac * 2.0 - log(max(rc, 0.02)) * 3.6 - t * 10.0);
    float h = hash12(cell * 1.73 + 3.1);
    float isLit = step(0.68 - 0.25 * armBand * peak, h);
    if (isLit > 0.5) {
      vec2 jitter = (hash22(cell + 9.4) - 0.5) * 0.25;
      vec2 q = f - jitter;
      float sz = (0.14 + 0.18 * hash12(cell + 21.7)) * (0.65 + 0.45 * peak);
      float box = max(abs(q.x), abs(q.y)) - sz;
      float sqFill = 1.0 - smoothstep(-0.04, 0.04, box);
      float sqGlow = exp(-max(box, 0.0) * 10.0) * 0.35;
      vec3 sqCol = h > 0.90 ? vec3(1.0, 0.96, 1.0) : (h > 0.79 ? uColorB : uColorA);
      float sqMask = smoothstep(0.06, 0.20, rc) * (1.0 - smoothstep(0.55, 1.02, rc)) * uPixels * peak;
      col.rgb += sqCol * (sqFill * 0.85 + sqGlow) * sqMask;
    }
  }

  float flashPeak = pow(on, 2.8) * uFlash;
  float rays = 0.78 + 0.22 * cos(ang * 10.0 + t * 8.0);
  float coreFlash = exp(-r * r * mix(48.0, 16.0, pow(on, 2.0))) * flashPeak * 1.1;
  float haloFlash = exp(-r * 6.8) * rays * flashPeak * 0.48;
  col.rgb += mix(uGold, vec3(1.0, 0.98, 0.94), clamp(coreFlash * 0.75, 0.0, 1.0)) * (coreFlash + haloFlash);

  fragColor = vec4(clamp(col.rgb, 0.0, 1.0), col.a);
}`,
  ),
  presets: [
    { name: "Arcane gold", values: { uColorA: [0.93, 0.28, 0.6], uColorB: [0.18, 0.83, 0.75], uGold: [0.99, 0.88, 0.28] } },
    { name: "Solar flare", values: { uColorA: [0.98, 0.45, 0.09], uColorB: [0.99, 0.75, 0.14], uGold: [1, 0.97, 0.82], uPixels: 0.3 } },
    { name: "Neon cyber", values: { uColorA: [0.96, 0.25, 0.76], uColorB: [0.22, 0.74, 0.97], uGold: [0.65, 0.55, 0.98], uFlash: 0.7 } },
    { name: "Clean spiral", values: { uPixels: 0, uFlash: 0.65, uTwist: 6.5 } },
  ],
};

export const magicShaders: ShaderEffect[] = [
  magicPortal,
  forceField,
  teleport,
  disintegrate,
  energyBlast,
  invisibilityShimmer,
  powerAura,
  neonSplashBurst,
  cometWandSweep,
  melodyRibbon,
  transitionCosmicVortex,
];
