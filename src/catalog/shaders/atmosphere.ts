import { FBM, glsl, HASH, NOISE } from "../glsl.js";
import { SAMPLE_IMAGES } from "../images.js";
import type { ShaderEffect } from "../types.js";
import { BACKDROP_CONTROLS, PICTURE } from "./image.js";

/** 3D value noise, 0–1: `vnoise3(p)` and `fbm3(p, octaves)`. */
export const NOISE_3D = `
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float a = mix(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), u.x);
  float b = mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), u.x);
  float c = mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), u.x);
  float d = mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), u.x);
  return mix(mix(a, b, u.y), mix(c, d, u.y), u.z);
}
float fbm3(vec3 p, int octaves) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 6; i++) {
    if (i >= octaves) break;
    sum += amp * vnoise3(p);
    p = p * 2.03 + vec3(11.7, 3.1, 7.9);
    amp *= 0.5;
  }
  return sum;
}`.trim();

/**
 * `over(acc, colour, alpha)`: paints a colour over a premultiplied
 * accumulator; `unpremultiply(acc)` turns it into straight colour and coverage.
 */
const OVER = `
vec4 over(vec4 acc, vec3 c, float a) {
  return vec4(acc.rgb * (1.0 - a) + c * a, acc.a * (1.0 - a) + a);
}
vec4 unpremultiply(vec4 acc) {
  return vec4(acc.rgb / max(acc.a, 1e-4), acc.a);
}`.trim();

export const volumetricClouds: ShaderEffect = {
  kind: "shader",
  id: "volumetric-clouds",
  name: "Volumetric clouds",
  description: "A ray-marched layer of soft, self-shadowed clouds drifting overhead, rimmed with a silver lining toward the sun.",
  category: "atmosphere",
  tags: ["atmosphere", "clouds", "sky", "background", "3d", "weather"],
  source: glsl(
    `// Volumetric clouds: a cloud slab ray-marched with fbm density and a short march toward the sun.
uniform vec3 uSkyTop;       // @control color default=#3A78C9 label="Sky (top)"
uniform vec3 uSkyHorizon;   // @control color default=#B8D8F2 label="Sky (horizon)"
uniform vec3 uCloudColor;   // @control color default=#FFFFFF label="Cloud colour"
uniform vec3 uShadowColor;  // @control color default=#5E6F8A label="Shadow colour"
uniform vec3 uSunColor;     // @control color default=#FFF3DC label="Sun colour"
uniform float uSunAzimuth;  // @control min=-3.1416 max=3.1416 default=0.4 label="Sun direction"
uniform float uSunHeight;   // @control min=0 max=1.5 default=0.35 label="Sun height"
uniform float uCoverage;    // @control min=0 max=1 default=0.5 label="Coverage"
uniform float uDensity;     // @control min=0.1 max=3 default=1 label="Density"
uniform float uSpeed;       // @control min=0 max=3 default=0.6 label="Drift speed"`,
    NOISE_3D,
    `const float BOTTOM = 1.5;
const float TOP = 3.2;

// The noise's lattice cell last used, and its eight corner hashes. Successive
// samples along a ray (and toward the sun) mostly fall in the same cell of the
// coarse octaves, so they reuse its hashes instead of hashing it again.
struct Cell {
  vec3 id;
  vec4 lo;
  vec4 hi;
};

Cell noCell() {
  return Cell(vec3(1e9), vec4(0.0), vec4(0.0));
}

// vnoise3(p), with its corners taken from the cell when p is still in it.
float cellNoise(vec3 p, inout Cell c) {
  vec3 i = floor(p);
  if (i != c.id) {
    c.id = i;
    c.lo = vec4(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)));
    c.hi = vec4(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)));
  }
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float a = mix(c.lo.x, c.lo.y, u.x);
  float b = mix(c.lo.z, c.lo.w, u.x);
  float cc = mix(c.hi.x, c.hi.y, u.x);
  float d = mix(c.hi.z, c.hi.w, u.x);
  return mix(mix(a, b, u.y), mix(cc, d, u.y), u.z);
}

// fbm3(p, octaves) for three octaves or more, the first three through cells c0, c1 and c2.
float cloudNoise(vec3 p, int octaves, inout Cell c0, inout Cell c1, inout Cell c2) {
  float sum = 0.5 * cellNoise(p, c0);
  p = p * 2.03 + vec3(11.7, 3.1, 7.9);
  sum += 0.25 * cellNoise(p, c1);
  p = p * 2.03 + vec3(11.7, 3.1, 7.9);
  sum += 0.125 * cellNoise(p, c2);
  p = p * 2.03 + vec3(11.7, 3.1, 7.9);
  float amp = 0.0625;
  for (int i = 3; i < 6; i++) {
    if (i >= octaves) break;
    sum += amp * vnoise3(p);
    p = p * 2.03 + vec3(11.7, 3.1, 7.9);
    amp *= 0.5;
  }
  return sum;
}

// The cloud's density at p from its noise to the given octaves; rest stands in
// for the octaves left out (their average), so the cloud keeps its mass.
float cloudDensity(vec3 p, int octaves, float rest, inout Cell c0, inout Cell c1, inout Cell c2) {
  float h = clamp((p.y - BOTTOM) / (TOP - BOTTOM), 0.0, 1.0);
  // Rounded tops and flat-ish bases.
  float shape = smoothstep(0.0, 0.15, h) * (1.0 - smoothstep(0.45, 1.0, h));
  // Outside the slab there's no cloud, whatever the noise.
  if (shape <= 0.0) return 0.0;
  vec3 q = p * 0.42 + vec3(iTime * uSpeed * 0.12, 0.0, iTime * uSpeed * 0.05);
  float n = cloudNoise(q, octaves, c0, c1, c2) + rest;
  return clamp((n - (1.0 - uCoverage) * 0.75) * 3.0 * shape, 0.0, 1.0) * uDensity;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  vec3 rd = normalize(vec3(p.x, p.y + 0.28, 1.0));
  vec3 sun = normalize(vec3(sin(uSunAzimuth), uSunHeight, cos(uSunAzimuth)));
  float mu = dot(rd, sun);

  vec3 sky = mix(uSkyHorizon, uSkyTop, pow(clamp(rd.y, 0.0, 1.0), 0.6));
  sky += uSunColor * (pow(max(mu, 0.0), 600.0) * 2.0 + pow(max(mu, 0.0), 12.0) * 0.25);
  if (rd.y < 0.0) sky = mix(uSkyHorizon, uShadowColor, clamp(-rd.y * 4.0, 0.0, 0.6));

  vec3 col = vec3(0.0);
  float trans = 1.0;
  if (rd.y > 0.02) {
    float t0 = BOTTOM / rd.y;
    float t1 = min(TOP / rd.y, t0 + 14.0);
    // Steps of about 0.35 (as long as a ray toward the horizon takes in 40), so
    // short, steep rays take fewer: between 28 and 40 (fewer shows the jitter as grain).
    float steps = clamp(ceil((t1 - t0) / 0.35), 28.0, 40.0);
    float dt = (t1 - t0) / steps;
    float t = t0 + dt * fract(sin(dot(fragCoord, vec2(12.9898, 78.233))) * 43758.5453);
    // Henyey-Greenstein: a forward lobe for the silver lining plus a soft back lobe.
    float g = 0.65;
    float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) / 12.566;
    float phase = mix(0.08, hg * 4.0, 0.7);
    // Noise cells along the ray (m) and toward the sun (l).
    Cell m0 = noCell();
    Cell m1 = noCell();
    Cell m2 = noCell();
    Cell l0 = noCell();
    Cell l1 = noCell();
    Cell l2 = noCell();
    for (int i = 0; i < 40; i++) {
      if (trans < 0.02 || t > 60.0 || float(i) >= steps) break;
      vec3 pos = rd * t;
      // Fine detail where it shows: five octaves near and in front, fewer once
      // the cloud in front hides most of this sample, three far away.
      int oct = t < 18.0 ? (trans > 0.5 ? 5 : trans > 0.15 ? 4 : 3) : 3;
      float rest = t < 18.0 ? 0.5 * (exp2(-float(oct)) - exp2(-5.0)) : 0.0;
      float d = cloudDensity(pos, oct, rest, m0, m1, m2);
      if (d > 0.01) {
        // Light march toward the sun for self-shadowing: the cloud between 0.11 and
        // 0.99 toward it, sampled at the middles of its two halves.
        float shade = 0.0;
        for (int j = 0; j < 2; j++) shade += 2.0 * cloudDensity(pos + sun * (0.33 + 0.44 * float(j)), 3, 0.0, l0, l1, l2);
        float light = exp(-shade * 1.4);
        float powder = 1.0 - exp(-d * 4.0);
        vec3 lit = mix(uShadowColor, uCloudColor, light) + uSunColor * light * powder * phase * 2.5;
        float a = 1.0 - exp(-d * dt * 2.2);
        col += trans * a * lit;
        trans *= 1.0 - a;
      }
      t += dt;
    }
    // Far clouds fade into the horizon haze.
    float haze = exp(-max(t0 - 4.0, 0.0) * 0.06);
    col = mix(sky * (1.0 - trans), col, haze);
  }
  fragColor = vec4(sky * trans + col, 1.0);
}`,
  ),
  presets: [
    { name: "Midday", values: { uSunHeight: 1.2, uCoverage: 0.45, uDensity: 0.9 } },
    {
      name: "Sunset",
      values: {
        uSkyTop: [0.24, 0.27, 0.52],
        uSkyHorizon: [1, 0.62, 0.38],
        uCloudColor: [1, 0.78, 0.6],
        uShadowColor: [0.36, 0.25, 0.38],
        uSunColor: [1, 0.55, 0.25],
        uSunAzimuth: 0,
        uSunHeight: 0.08,
        uCoverage: 0.5,
      },
    },
    {
      name: "Storm",
      values: {
        uSkyTop: [0.22, 0.25, 0.3],
        uSkyHorizon: [0.45, 0.48, 0.52],
        uCloudColor: [0.62, 0.65, 0.7],
        uShadowColor: [0.12, 0.13, 0.17],
        uSunColor: [0.75, 0.8, 0.9],
        uCoverage: 0.85,
        uDensity: 2.2,
        uSpeed: 1.8,
      },
    },
  ],
};

export const fogBanks: ShaderEffect = {
  kind: "shader",
  id: "fog-banks",
  name: "Fog banks",
  description: "Horizontal banks of fog drifting at different depths and speeds, thickest near the ground, to lay over any scene.",
  category: "atmosphere",
  tags: ["atmosphere", "fog", "overlay", "moody", "weather"],
  transparent: true,
  source: glsl(
    `// Fog banks: layered bands of fbm fog sliding sideways, near ones lower, faster and denser.
uniform vec3 uColor;      // @control color default=#DCE3EA label="Colour"
uniform float uDensity;   // @control min=0 max=1.5 default=0.8 label="Density"
uniform float uHeight;    // @control min=0.1 max=1 default=0.55 label="Height"
uniform float uSpeed;     // @control min=0 max=3 default=1 label="Speed"
uniform int uLayers;      // @control min=1 max=6 default=4 label="Layers"`,
    HASH,
    NOISE,
    FBM,
    OVER,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = fragCoord / iResolution.y;
  float y = fragCoord.y / iResolution.y;
  vec4 acc = vec4(0.0);
  // Far layers first (high on screen, slow, thin), near layers painted over them.
  for (int i = 0; i < 6; i++) {
    if (i >= uLayers) break;
    float fi = float(i);
    float near = (fi + 1.0) / float(uLayers);
    float centre = uHeight * mix(0.85, 0.12, near);
    float thick = uHeight * mix(0.12, 0.3, near);
    float band = exp(-pow((y - centre) / thick, 2.0));
    band = max(band, step(y, centre) * mix(0.3, 1.0, near));
    float scale = mix(1.2, 2.6, near);
    vec2 q = vec2(p.x * scale + iTime * uSpeed * mix(0.015, 0.08, near) + fi * 7.3, p.y * scale * 3.0 + fi * 2.1);
    float n = fbm(q + 0.6 * vec2(fbm(q * 0.7 - iTime * 0.02, 3), 0.0), 5);
    float a = smoothstep(0.3, 0.8, n) * band * uDensity * mix(0.35, 0.8, near);
    // Ground haze: everything thickens toward the bottom.
    a = clamp(a + (1.0 - smoothstep(0.0, uHeight * 0.4, y)) * 0.12 * uDensity * near, 0.0, 1.0);
    vec3 c = uColor * mix(0.85, 1.0, n);
    acc = over(acc, c, a);
  }
  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Valley morning", values: { uColor: [0.96, 0.93, 0.88], uDensity: 0.7, uHeight: 0.45, uSpeed: 0.6 } },
    { name: "Moor", values: { uColor: [0.66, 0.72, 0.75], uDensity: 1.2, uHeight: 0.8, uSpeed: 1.4, uLayers: 6 } },
  ],
};

export const risingSteam: ShaderEffect = {
  kind: "shader",
  id: "rising-steam",
  name: "Rising steam",
  description: "Wisps of steam curling up from a cup or vent, thinning and fading as they rise.",
  category: "atmosphere",
  tags: ["atmosphere", "steam", "overlay", "coffee", "warm"],
  transparent: true,
  source: glsl(
    `// Rising steam: stretched noise wisps advected upward from a source, swaying and dissolving.
uniform vec2 uSource;      // @control min=-1 max=1 default=0,-0.6 label="Source"
uniform vec3 uColor;       // @control color default=#FFFFFF label="Colour"
uniform float uWidth;      // @control min=0.02 max=0.6 default=0.12 label="Width"
uniform float uHeight;     // @control min=0.2 max=1.5 default=0.8 label="Height"
uniform float uSpeed;      // @control min=0 max=3 default=1 label="Speed"
uniform float uTurbulence; // @control min=0 max=2 default=0.8 label="Curl"
uniform float uOpacity;    // @control min=0 max=1 default=0.7 label="Opacity"`,
    HASH,
    NOISE,
    FBM,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float aspect = iResolution.x / iResolution.y;
  vec2 src = uSource * vec2(aspect, 1.0) * 0.5;
  vec2 q = p - src;
  float h = q.y / uHeight;
  if (h < -0.05 || h > 1.2) { fragColor = vec4(uColor, 0.0); return; }
  float hc = clamp(h, 0.0, 1.0);
  float t = iTime * uSpeed;
  // The plume widens and sways more as it rises.
  float w = uWidth * (0.6 + 1.6 * hc);
  float sway = (sin(q.y * 5.0 - t * 1.1) * 0.5 + sin(q.y * 9.0 - t * 1.7 + 1.3) * 0.3) * uTurbulence * 0.06 * hc;
  vec2 flow = vec2(q.x, q.y - t * 0.25);
  vec2 warp = vec2(fbm(flow * 3.0 + vec2(0.0, -t * 0.2), 4), fbm(flow * 3.0 + vec2(5.2, 1.3), 4)) - 0.5;
  float x = (q.x - sway + warp.x * uTurbulence * 0.25 * hc) / w;
  // Wisps: noise stretched along the rise, so it reads as strands.
  vec2 sq = vec2(x * 2.2, (q.y - t * 0.3) / uHeight * 1.6) + warp * uTurbulence * 1.5;
  float strands = fbm(sq * vec2(1.0, 0.45), 5);
  float body = exp(-x * x * 1.6);
  float wisp = smoothstep(0.42, 0.75, strands + 0.25 * body);
  float a = wisp * body;
  // Born at the source, thinning and fading as it rises.
  a *= smoothstep(-0.05, 0.12, h) * (1.0 - smoothstep(0.35, 1.05, h));
  a *= mix(1.0, 0.55, hc);
  fragColor = vec4(uColor, clamp(a * uOpacity * 1.4, 0.0, 1.0));
}`,
  ),
  presets: [
    { name: "Coffee cup", values: { uSource: [0, -0.5], uWidth: 0.08, uHeight: 0.6, uSpeed: 0.7, uTurbulence: 1, uOpacity: 0.55 } },
    { name: "Vent", values: { uSource: [0, -1], uWidth: 0.3, uHeight: 1.3, uSpeed: 1.4, uTurbulence: 0.6, uOpacity: 0.8 } },
    { name: "Kettle burst", values: { uSource: [-0.4, -0.3], uWidth: 0.05, uHeight: 1.1, uSpeed: 2.6, uTurbulence: 1.8, uOpacity: 0.95 } },
  ],
};

export const mistOverImage: ShaderEffect = {
  kind: "shader",
  id: "mist-over-image",
  name: "Mist over image",
  description: "Slow mist drifting over a picture, thickest low down and in the distance, with light softly scattering through it.",
  category: "atmosphere",
  video: "filter",
  tags: ["atmosphere", "mist", "image", "fog", "moody", "photo"],
  source: glsl(
    `// Mist over image: drifting fbm haze over a picture, weighted to the ground and the horizon, with a soft bloom.
uniform sampler2D uImage;   // @control filter=linear wrap=mirror default=${SAMPLE_IMAGES.landscape} label="Image"
uniform vec3 uMistColor;    // @control color default=#E4EAF0 label="Mist colour"
uniform float uDensity;     // @control min=0 max=1 default=0.6 label="Density"
uniform float uHorizon;     // @control min=0 max=1 default=0.4 label="Horizon"
uniform float uGround;      // @control min=0 max=1 default=0.6 label="Ground mist"
uniform float uScatter;     // @control min=0 max=1.5 default=0.6 label="Light scatter"
uniform float uSpeed;       // @control min=0 max=3 default=1 label="Drift speed"
${BACKDROP_CONTROLS}`,
    PICTURE,
    HASH,
    NOISE,
    FBM,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec4 pic = pictureRGBA(uImage, uv);
  float aspect = iResolution.x / iResolution.y;
  float t = iTime * uSpeed;

  // Depth proxy: hazier toward the horizon (far away) and right at the bottom (ground mist).
  float far = exp(-pow((uv.y - uHorizon) / 0.18, 2.0));
  float ground = (1.0 - smoothstep(0.0, 0.45, uv.y)) * uGround;
  vec2 q = vec2(uv.x * aspect, uv.y);
  float n1 = fbm(vec2(q.x * 2.0 - t * 0.04, q.y * 6.0) + 3.0, 5);
  float n2 = fbm(vec2(q.x * 3.5 + t * 0.025, q.y * 9.0 - t * 0.01) + 11.0, 4);
  float drift = smoothstep(0.25, 0.8, 0.6 * n1 + 0.4 * n2);
  float mist = clamp((far * 0.7 + ground) * mix(0.45, 1.25, drift) + 0.12, 0.0, 1.0) * uDensity;

  // Soft scattering: bright parts of the picture bleed into the mist around them.
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.785398 + 0.4;
    vec2 o = vec2(cos(a), sin(a) * aspect) * 0.035;
    vec3 s = picture(uImage, uv + o);
    vec3 s2 = picture(uImage, uv + o * 2.4);
    glow += max(s - 0.55, 0.0) + max(s2 - 0.55, 0.0) * 0.6;
  }
  glow /= 8.0;
  vec3 haze = uMistColor + glow * uScatter * 1.6;
  // Mist lifts the blacks and washes out the colour behind it.
  vec3 col = mix(pic.rgb, haze, mist);
  col += glow * uScatter * 0.5 * (1.0 - mist);
  fragColor = vec4(col, pic.a);
}`,
  ),
  presets: [
    { name: "Dawn", values: { uMistColor: [1, 0.9, 0.8], uDensity: 0.7, uScatter: 1.1, uGround: 0.7 } },
    { name: "Cold valley", values: { uMistColor: [0.78, 0.84, 0.9], uDensity: 0.85, uHorizon: 0.5, uScatter: 0.3, uSpeed: 0.6 } },
  ],
};

export const skyTimelapse: ShaderEffect = {
  kind: "shader",
  id: "sky-timelapse",
  name: "Sky timelapse",
  description: "A timelapse sky: layers of clouds racing over at different speeds as the light turns from day to golden hour and back.",
  category: "atmosphere",
  tags: ["atmosphere", "clouds", "sky", "background", "time-lapse"],
  source: glsl(
    `// Sky timelapse: parallax cloud layers on perspective planes, under a sky cycling through the day.
uniform vec3 uDayTop;       // @control color default=#2F6FD0 label="Day sky (top)"
uniform vec3 uDayHorizon;   // @control color default=#A9D3F5 label="Day sky (horizon)"
uniform vec3 uGoldTop;      // @control color default=#3E3A7A label="Golden sky (top)"
uniform vec3 uGoldHorizon;  // @control color default=#FFA45C label="Golden sky (horizon)"
uniform float uSpeed;       // @control min=0 max=4 default=1.5 label="Cloud speed"
uniform float uCycle;       // @control min=0 max=1 default=0.08 label="Day cycle speed"
uniform float uCoverage;    // @control min=0 max=1 default=0.5 label="Coverage"
uniform int uLayers;        // @control min=1 max=4 default=3 label="Layers"`,
    HASH,
    NOISE,
    FBM,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float x = (fragCoord.x - 0.5 * iResolution.x) / iResolution.y;
  float y = uv.y;
  // 0 at midday, 1 at golden hour.
  float gold = 0.5 - 0.5 * cos(iTime * uCycle * 6.28318);
  vec3 top = mix(uDayTop, uGoldTop, gold);
  vec3 horizon = mix(uDayHorizon, uGoldHorizon, gold);
  vec3 sky = mix(horizon, top, pow(y, 0.7));
  vec2 sunPos = vec2(0.35, mix(0.85, 0.08, gold));
  float sd = length(vec2(x, y) - sunPos);
  vec3 sunCol = mix(vec3(1.0, 0.97, 0.9), vec3(1.0, 0.6, 0.3), gold);
  sky += sunCol * (smoothstep(0.045, 0.04, sd) + exp(-sd * 6.0) * 0.35);

  vec3 litDay = vec3(1.0);
  vec3 litGold = vec3(1.0, 0.72, 0.5);
  vec3 shadowDay = vec3(0.6, 0.66, 0.76);
  vec3 shadowGold = vec3(0.42, 0.3, 0.42);
  vec3 col = sky;
  // Layer 0 is the highest: farthest, smallest-looking and slowest across the screen.
  for (int i = 0; i < 4; i++) {
    if (i >= uLayers) break;
    float fi = float(i);
    float alt = mix(2.4, 0.7, fi / 3.0);
    float z = alt / (y + 0.12);
    vec2 plane = vec2(x * z, z);
    plane += vec2(iTime * uSpeed * 0.35, iTime * uSpeed * 0.12) + fi * 13.1;
    float scale = mix(0.9, 0.5, fi / 3.0);
    vec2 cq = plane * scale;
    int oct = z > 8.0 ? 3 : 5;
    float n = fbm(cq, oct);
    float cover = mix(0.75, 0.35, uCoverage);
    float a = smoothstep(cover, cover + 0.22, n);
    // Toward the sun: a lighter side; a sample offset sunward darkens bellies.
    float n2 = fbm(cq + vec2(0.08, 0.12), oct);
    float shade = clamp(0.5 + (n - n2) * 6.0, 0.0, 1.0);
    vec3 lit = mix(litDay, litGold, gold);
    vec3 shadow = mix(shadowDay, shadowGold, gold) * mix(1.0, 0.8, fi / 3.0);
    vec3 cc = mix(shadow, lit, shade);
    cc += sunCol * exp(-sd * 3.0) * 0.4 * (1.0 - a);
    // Clouds dissolve into the horizon haze.
    a *= smoothstep(0.0, 0.25, y);
    col = mix(col, mix(cc, horizon, exp(-y * 8.0) * 0.6), a);
  }
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "Fair weather", values: { uSpeed: 1.2, uCoverage: 0.35, uCycle: 0.05 } },
    { name: "Racing clouds", values: { uSpeed: 3.5, uCoverage: 0.65, uCycle: 0.15, uLayers: 4 } },
  ],
};

export const smokeCurl: ShaderEffect = {
  kind: "shader",
  id: "smoke-curl",
  name: "Smoke curl",
  description: "A thin thread of incense or cigarette smoke rising smooth and straight, then breaking into curls and turbulence.",
  category: "atmosphere",
  tags: ["atmosphere", "smoke", "incense", "overlay", "elegant", "moody"],
  transparent: true,
  source: glsl(
    `// Smoke curl: a laminar filament whose path and strands are warped more the higher it rises.
uniform vec2 uSource;      // @control min=-1 max=1 default=0,-0.85 label="Source"
uniform vec3 uColor;       // @control color default=#D9DEE6 label="Colour"
uniform float uHeight;     // @control min=0.3 max=1.6 default=1.1 label="Height"
uniform float uBreakup;    // @control min=0 max=1 default=0.35 label="Breakup height"
uniform float uTurbulence; // @control min=0 max=2 default=1 label="Turbulence"
uniform float uSpeed;      // @control min=0 max=3 default=1 label="Speed"
uniform float uThickness;  // @control min=0.3 max=3 default=1 label="Thickness"
uniform float uOpacity;    // @control min=0 max=1 default=0.85 label="Opacity"`,
    HASH,
    NOISE,
    FBM,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float px = 1.0 / iResolution.y;
  float aspect = iResolution.x / iResolution.y;
  vec2 src = uSource * vec2(aspect, 1.0) * 0.5;
  vec2 q = p - src;
  float h = q.y / uHeight;
  if (h < -0.02 || h > 1.15) { fragColor = vec4(uColor, 0.0); return; }
  float hc = clamp(h, 0.0, 1.0);
  float t = iTime * uSpeed;
  // 0 while the stream is laminar, rising to 1 where it has broken up.
  float turb = smoothstep(uBreakup - 0.05, uBreakup + 0.45, hc) * uTurbulence;

  // Advected warp: noise carried up with the smoke, swirling the filament into curls.
  vec2 fq = vec2(q.x * 4.0, q.y * 3.0 - t * 0.6);
  vec2 warp = vec2(fbm(fq, 4), fbm(fq + vec2(4.7, 1.9), 4)) - 0.5;
  vec2 warp2 = vec2(fbm(fq * 2.3 + warp * 2.0, 3), fbm(fq * 2.3 + vec2(2.1, 8.4) - warp * 2.0, 3)) - 0.5;
  vec2 w = q + (warp * 0.18 + warp2 * 0.08) * turb * (0.4 + hc);

  // The base path: a gentle sway low down, more after the breakup.
  float sway = 0.012 * sin(q.y * 7.0 - t * 1.2) * hc + turb * 0.05 * sin(q.y * 4.0 - t * 0.9 + 1.7);
  float a = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    // The strands start as one and peel apart above the breakup.
    float split = (fi - 1.0) * turb * 0.035 * hc * (1.0 + sin(w.y * 6.0 + fi * 2.3 - t * 0.7));
    float d = abs(w.x - sway - split);
    float width = (mix(0.0015, 0.016, hc) + turb * 0.008 * hc) * uThickness + px * 0.75;
    float strand = exp(-d * d / (width * width));
    a += strand * (fi == 1.0 ? 1.0 : turb * 0.6);
  }
  // A faint diffuse veil around the curls, and dissolving gaps higher up.
  float veil = smoothstep(0.45, 0.8, fbm(w * 6.0 + vec2(0.0, -t * 0.4), 4)) * turb * 0.25 * hc;
  a = a * mix(1.0, 0.5, hc) + veil;
  float gaps = mix(1.0, smoothstep(0.25, 0.6, fbm(w * 3.0 + vec2(1.3, -t * 0.5), 3)), hc * min(turb, 1.0));
  a *= gaps;
  a *= smoothstep(-0.02, 0.01, h) * (1.0 - smoothstep(0.6, 1.1, h));
  fragColor = vec4(uColor, clamp(a * uOpacity, 0.0, 1.0));
}`,
  ),
  presets: [
    { name: "Incense", values: { uColor: [0.86, 0.88, 0.92], uBreakup: 0.45, uTurbulence: 0.8, uSpeed: 0.7, uThickness: 0.8 } },
    { name: "Draughty room", values: { uBreakup: 0.15, uTurbulence: 1.8, uSpeed: 1.4, uThickness: 1.3 } },
  ],
};

export const dryIceFog: ShaderEffect = {
  kind: "shader",
  id: "dry-ice-fog",
  name: "Dry ice fog",
  description: "Dense, low stage fog rolling along the floor and spilling over the edge in a slow, tumbling curtain.",
  category: "atmosphere",
  tags: ["atmosphere", "fog", "overlay", "stage", "spooky", "concert"],
  transparent: true,
  source: glsl(
    `// Dry ice fog: rolling fbm fog hugging a floor, pouring over its edge and pooling below.
uniform vec3 uColor;       // @control color default=#EEF2F7 label="Colour"
uniform float uFloor;      // @control min=0 max=0.8 default=0.38 label="Floor height"
uniform float uEdge;       // @control min=0 max=1.2 default=0.68 label="Edge position"
uniform float uDepth;      // @control min=0.03 max=0.5 default=0.14 label="Fog depth"
uniform float uDensity;    // @control min=0 max=1.5 default=1 label="Density"
uniform float uSpeed;      // @control min=0 max=3 default=1 label="Flow speed"
uniform float uTurbulence; // @control min=0 max=2 default=1 label="Turbulence"`,
    HASH,
    NOISE,
    FBM,
    `float rolling(vec2 q, float t) {
  vec2 warp = vec2(fbm(q * 0.8 + vec2(-t * 0.3, t * 0.1), 4), fbm(q * 0.8 + vec2(3.1, -t * 0.2), 4)) - 0.5;
  return fbm(q + warp * 2.2 * uTurbulence, 5);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float aspect = iResolution.x / iResolution.y;
  float x = uv.x;
  float y = uv.y;
  float t = iTime * uSpeed;
  float a = 0.0;

  // On the stage: a dense layer above the floor, billowing higher in places, soft at the top.
  float stage = 1.0 - smoothstep(uEdge - 0.04, uEdge + 0.01, x);
  float n = 0.5;
  if (stage > 0.0) {
    float hy = (y - uFloor) / uDepth;
    n = rolling(vec2(x * aspect * 3.0 - t * 0.35, max(hy, 0.0) * 0.9 + t * 0.05), t);
    float d = n * 1.5 + 0.15 - max(hy, 0.0) * 0.8 - max(-hy, 0.0) * 2.5;
    a = max(a, smoothstep(0.0, 0.7, d) * stage);
  }
  // Over the edge: a curtain falling in an arc, widening as it drops, pooling on the ground.
  if (x > uEdge - 0.04) {
    float dx = max(x - uEdge, 0.0) * aspect;
    float fall = uFloor - dx * dx * 6.0 - dx * 0.4;
    float spread = uDepth * (0.5 + 2.0 * max(uFloor - fall, 0.0));
    float off = (y - fall) / spread;
    float nc = rolling(vec2(dx * 4.0 + off * 0.3, y * 3.0 + t * 0.6), t);
    float curtain = smoothstep(0.0, 0.7, nc * 1.5 + 0.1 - abs(off) * 0.9) * smoothstep(uEdge - 0.04, uEdge, x);
    curtain *= 1.0 - smoothstep(uDepth * 0.5, uDepth * 1.5, y - uFloor);
    float np = rolling(vec2(x * aspect * 3.0 - t * 0.2, y / uDepth * 0.8), t);
    float pool = smoothstep(0.0, 0.7, np * 1.5 + 0.1 - y / (uDepth * 0.8) * 0.8) * smoothstep(uEdge, uEdge + 0.1, x);
    float spill = max(curtain, pool * 0.85);
    if (spill > a) n = mix(n, x > uEdge + 0.05 ? max(nc, np) : nc, 0.5);
    a = max(a, spill);
  }
  a = clamp(a * uDensity, 0.0, 1.0);
  // Denser billows catch more light; thin edges fall slightly into shadow.
  vec3 c = uColor * mix(0.8, 1.05, smoothstep(0.3, 0.75, n));
  fragColor = vec4(c, a);
}`,
  ),
  presets: [
    { name: "Concert stage", values: { uFloor: 0.25, uEdge: 1.2, uDepth: 0.2, uDensity: 1.2, uSpeed: 0.8 } },
    { name: "Haunted ledge", values: { uColor: [0.72, 0.9, 0.82], uFloor: 0.5, uEdge: 0.55, uDepth: 0.1, uTurbulence: 1.6 } },
  ],
};

export const desertDunes: ShaderEffect = {
  kind: "shader",
  id: "desert-dunes",
  name: "Desert dunes",
  description: "Layered wind-sculpted sand dunes with crisp sunlit and shadowed ridge crests, atmospheric depth haze, drifting sand wisps, and a shifting desert sky.",
  category: "atmosphere",
  tags: ["atmosphere", "background", "landscape", "desert", "dunes", "sand", "nature", "sunset", "warm"],
  source: glsl(
    `// Desert dunes: layered wind-sculpted ridge profiles with slip-face shading, depth haze, and blowing sand wisps.
uniform vec3 uSkyTop;          // @control color default=#2B4A78 label="Sky (top)"
uniform vec3 uSkyHorizon;      // @control color default=#F6AE68 label="Sky (horizon)"
uniform vec3 uSunColor;        // @control color default=#FFE0A3 label="Sun colour"
uniform vec3 uSandLight;       // @control color default=#E8A45C label="Sand (lit)"
uniform vec3 uSandShadow;      // @control color default=#6D3E32 label="Sand (shadow)"
uniform float uSunElevation;   // @control min=-0.2 max=1 default=0.18 label="Sun elevation"
uniform float uRidgeSharpness; // @control min=0.5 max=3 default=1.6 label="Ridge sharpness"
uniform float uWindSpeed;      // @control min=0 max=3 default=1 label="Wind speed"
uniform float uWisps;          // @control min=0 max=1 default=0.55 label="Sand wisps"
uniform float uHaze;           // @control min=0 max=1 default=0.55 label="Haze"`,
    HASH,
    NOISE,
    FBM,
    `float duneProfile(float x, float seed, float sharp) {
  float w = vnoise(vec2(x * 0.45, seed)) * 1.4;
  float r1 = 1.0 - abs(vnoise(vec2(x * 0.85 + w * 0.5, seed + 3.7)) * 2.0 - 1.0);
  float r2 = 1.0 - abs(vnoise(vec2(x * 1.9 - w * 0.3, seed + 9.1)) * 2.0 - 1.0);
  return pow(clamp(r1, 0.0, 1.0), sharp) * 0.72 + pow(clamp(r2, 0.0, 1.0), sharp * 0.85) * 0.28;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float x = (fragCoord.x - 0.5 * iResolution.x) / iResolution.y;
  float px = 1.0 / iResolution.y;
  float t = iTime * uWindSpeed;

  // Sky gradient from horizon to zenith.
  vec3 col = mix(uSkyHorizon, uSkyTop, pow(clamp(uv.y, 0.0, 1.0), 0.62));
  vec2 sunPos = vec2(0.32, 0.44 + uSunElevation * 0.52);
  float sd = length(vec2(x, uv.y) - sunPos);
  float sunDisc = smoothstep(0.036, 0.031, sd) * smoothstep(-0.05, 0.05, uSunElevation);
  float sunGlow = exp(-sd * 4.5) * 0.42 + exp(-sd * 14.0) * 0.35;
  col += uSunColor * (sunDisc * 1.8 + sunGlow);

  // Stars fade in automatically when the upper sky is dark (starlit dusk or moonlit night).
  float skyLum = dot(uSkyTop, vec3(0.299, 0.587, 0.114));
  float night = (1.0 - smoothstep(0.06, 0.25, skyLum)) * smoothstep(0.45, 0.85, uv.y);
  if (night > 0.001) {
    vec2 starGrid = vec2(x, uv.y) * 95.0;
    vec2 sid = floor(starGrid);
    vec2 sf = fract(starGrid) - 0.5;
    vec2 rnd = hash22(sid);
    float star = smoothstep(0.14, 0.02, length(sf - (rnd - 0.5) * 0.65));
    float twinkle = 0.65 + 0.35 * sin(iTime * 1.8 + rnd.x * 40.0);
    star *= step(0.92, rnd.y) * twinkle * night;
    col += vec3(0.9, 0.94, 1.0) * star;
  }

  vec3 hazeCol = mix(uSkyHorizon, uSunColor, 0.2 * exp(-abs(x - sunPos.x) * 2.0));

  // Six layered dune ridges from far horizon (i = 0) to foreground (i = 5).
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float depth = fi / 5.0;
    float seed = fi * 17.3 + 2.1;
    float scale = mix(2.8, 0.85, depth);
    float qx = x * scale + fi * 1.9;
    float amp = mix(0.075, 0.19, pow(depth, 0.9));
    float baseY = mix(0.43, 0.04, pow(depth, 0.88));

    float prof = duneProfile(qx, seed, uRidgeSharpness);
    float h = baseY + prof * amp;

    // Wind-blown sand wisps streaming off the ridge crests.
    if (uWisps > 0.001 && uv.y > h - 0.006 && uv.y < h + 0.065) {
      float dyWisp = max(uv.y - h, 0.0);
      vec2 wq = vec2(qx * 1.6 - t * (1.1 + depth * 0.6), dyWisp * 18.0 + fi * 3.1);
      float wispNoise = fbm(wq, 3);
      float wisp = smoothstep(0.44, 0.82, wispNoise)
        * exp(-dyWisp / (0.014 + 0.022 * depth))
        * smoothstep(-0.004, 0.003, uv.y - h)
        * smoothstep(0.25, 0.78, prof);
      vec3 wispCol = mix(uSandLight, uSunColor, 0.45);
      wispCol = mix(wispCol, hazeCol, pow(1.0 - depth, 1.6) * uHaze * 0.65);
      col = mix(col, wispCol, clamp(wisp * uWisps * 0.75, 0.0, 1.0));
    }

    // Crisp anti-aliased dune silhouette.
    float mask = smoothstep(h + px * 1.2, h - px * 1.2, uv.y);
    if (mask > 0.001) {
      float dy = max(h - uv.y, 0.0) / amp;
      // Internal slip-face spine curving down from the ridge peak.
      float spineShift = dy * 1.05;
      float pA = duneProfile(qx - spineShift, seed, uRidgeSharpness);
      float pB = duneProfile(qx - spineShift + 0.06, seed, uRidgeSharpness);
      float faceSlope = (pA - pB) / 0.06;
      float lit = smoothstep(-0.18, 0.22, faceSlope);

      // Sun elevation softens or deepens the shadow contrast.
      float sunBoost = mix(0.65, 1.15, clamp(uSunElevation + 0.2, 0.0, 1.0));
      vec3 shadowCol = mix(uSandShadow, uSandShadow * 0.65 + uSkyTop * 0.2, 0.25);
      vec3 duneCol = mix(shadowCol, uSandLight * sunBoost, lit);

      // Subtle wind ripples on closer sunlit dune faces.
      if (depth > 0.25) {
        float ripple = sin(qx * 52.0 + dy * 34.0 + vnoise(vec2(qx * 7.0, dy * 7.0)) * 3.0);
        duneCol += uSandLight * ripple * 0.025 * depth * lit;
      }

      // Warm rim catchlight along the very crest.
      float crestRim = exp(-dy * 22.0) * (0.18 + 0.22 * lit);
      duneCol += uSunColor * crestRim * 0.35;

      // Atmospheric depth haze toward the far horizon.
      float layerHaze = pow(1.0 - depth, 1.55) * uHaze * 0.85;
      duneCol = mix(duneCol, hazeCol, layerHaze);

      col = mix(col, duneCol, mask);
    }
  }

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`,
  ),
  presets: [
    {
      name: "Sahara golden hour",
      values: {
        uSkyTop: [0.17, 0.29, 0.47],
        uSkyHorizon: [0.96, 0.68, 0.41],
        uSunColor: [1.0, 0.88, 0.64],
        uSandLight: [0.91, 0.64, 0.36],
        uSandShadow: [0.43, 0.24, 0.2],
        uSunElevation: 0.14,
        uWisps: 0.65,
        uHaze: 0.6,
      },
    },
    {
      name: "Red rock noon",
      values: {
        uSkyTop: [0.11, 0.34, 0.66],
        uSkyHorizon: [0.94, 0.84, 0.7],
        uSunColor: [1.0, 0.97, 0.9],
        uSandLight: [0.85, 0.43, 0.23],
        uSandShadow: [0.45, 0.18, 0.13],
        uSunElevation: 0.78,
        uRidgeSharpness: 2.1,
        uWisps: 0.3,
        uHaze: 0.3,
      },
    },
    {
      name: "Moonlit dunes",
      values: {
        uSkyTop: [0.04, 0.06, 0.14],
        uSkyHorizon: [0.13, 0.2, 0.33],
        uSunColor: [0.86, 0.91, 1.0],
        uSandLight: [0.35, 0.43, 0.55],
        uSandShadow: [0.09, 0.12, 0.2],
        uSunElevation: 0.28,
        uWindSpeed: 0.7,
        uWisps: 0.4,
        uHaze: 0.5,
      },
    },
  ],
};

/** Atmosphere: clouds, fog, steam, mist and drifting wisps. */
export const atmosphereShaders: ShaderEffect[] = [
  volumetricClouds,
  fogBanks,
  risingSteam,
  mistOverImage,
  skyTimelapse,
  smokeCurl,
  dryIceFog,
  desertDunes,
];
