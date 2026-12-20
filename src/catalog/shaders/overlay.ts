import { FBM, glsl, HASH, NOISE, ROTATE } from "../glsl.js";
import type { ShaderEffect } from "../types.js";

/**
 * `glow(c)`: light as a colour over whatever is behind it. Its alpha is its
 * brightest channel, so it brightens what is under it like a screen blend.
 */
const GLOW = `
vec4 glow(vec3 c) {
  c = 1.0 - exp(-max(c, 0.0));
  float a = max(c.r, max(c.g, c.b));
  return vec4(c / max(a, 1e-4), a);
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

export const rainOnGlass: ShaderEffect = {
  kind: "shader",
  id: "rain-on-glass",
  name: "Rain on glass",
  description: "Raindrops sliding down a window in fits and starts, leaving beaded trails behind them.",
  category: "overlay",
  tags: ["overlay", "rain", "weather", "moody", "window", "glass"],
  transparent: true,
  source: glsl(
    `// Rain on glass: drops sliding down a pane, leaving trails of beads.
uniform float uDensity;   // @control min=0 max=1 default=0.7 label="Density"
uniform float uSpeed;     // @control min=0 max=3 default=1 label="Speed"
uniform float uSize;      // @control min=0.5 max=2 default=1 label="Drop size"
uniform vec3 uTint;       // @control color default=#CFE3F0 label="Tint"`,
    HASH,
    OVER,
    `// One drop of radius r at offset d: a glassy body, crisp meniscus rim, bottom caustic and bright pinpoint highlight.
vec4 paintDrop(vec4 acc, vec2 d, float r, float px) {
  float dist = length(d);
  if (dist > r + px) return acc;
  float m = (1.0 - smoothstep(r - 1.4 * px, r, dist)) * smoothstep(0.0, 1.8 * px, r);
  vec2 n = d / max(r, 1e-5);
  float l = length(n);
  float rim = smoothstep(0.55, 0.96, l) * m;
  float spec = pow(max(0.0, 1.0 - length(n - vec2(-0.32, 0.36)) * 3.2), 2.0) * m;
  float caustic = pow(max(0.0, 1.0 - length(n - vec2(0.18, -0.48)) * 2.0), 2.0) * m;
  acc = over(acc, uTint * 0.85, m * 0.16);
  acc = over(acc, vec3(0.0, 0.03, 0.08), rim * 0.55);
  acc = over(acc, mix(uTint, vec3(1.0), 0.72), caustic * 0.48);
  return over(acc, vec3(1.0), spec * 0.95);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = fragCoord / iResolution.y;
  float px = 1.0 / iResolution.y;
  float t = iTime * uSpeed;
  vec4 acc = vec4(0.0);

  // Condensation: still beads slowly forming and drying up in two sizes.
  for (int cLayer = 0; cLayer < 2; cLayer++) {
    float cl = float(cLayer);
    float beads = (cLayer == 0 ? 34.0 : 19.0) / uSize;
    vec2 bq = p * beads + cl * 5.3;
    vec2 bid = floor(bq);
    vec2 bh = hash22(bid + cl * 11.1);
    float life = fract(iTime * 0.04 + bh.x * 7.0);
    float br = (0.14 + 0.2 * bh.y) / beads * sin(3.14159 * life);
    if (hash12(bid + 5.0 + cl * 7.0) < uDensity * (cLayer == 0 ? 1.0 : 0.45)) {
      acc = paintDrop(acc, (fract(bq) - 0.5 - (bh - 0.5) * 0.42) / beads, br, px);
    }
  }

  // Running drops: one per cell at most, sliding down a wavy path with a glistening streak and beaded trail.
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    vec2 cell = vec2(0.12, 0.3) * uSize * (1.0 - 0.3 * fi);
    vec2 q = p / cell + vec2(fi * 3.7, 0.0);
    float column = floor(q.x);
    q.y += t * 0.15 + hash12(vec2(column, fi)) * 9.0;
    vec2 id = floor(q);
    vec2 f = fract(q) - 0.5;
    vec2 h = hash22(id + fi * 17.0);
    if (h.x > uDensity) continue;
    float tt = t * 1.2 + h.y * 6.28318;
    float y = -0.38 * sin(tt + sin(tt + sin(tt) * 0.5));
    float base = (h.y - 0.5) * 0.3;
    float wobble = h.x * 6.28318;
    float x = base + 0.03 * sin(y * 9.0 + wobble);
    float aspect = cell.x / cell.y;
    float r = cell.y * (0.055 + 0.042 * fract(h.x * 13.7));
    vec2 d = vec2((f.x - x) * aspect, f.y - y) * cell.y;
    // Teardrop taper: slightly elongated at the top, plump at the bottom.
    d.x *= 1.0 + 0.22 * clamp(d.y / max(r, 1e-5), 0.0, 1.0);
    d.y *= d.y > 0.0 ? 0.68 : 1.05;
    acc = paintDrop(acc, d, r, px);
    if (f.y > y) {
      float txPath = base + 0.03 * sin(f.y * 9.0 + wobble);
      float streakDist = abs((f.x - txPath) * aspect) * cell.y;
      float fade = 1.0 - clamp((f.y - y) / (0.5 - y), 0.0, 1.0);
      float streak = exp(-streakDist / max(r * 0.28, px)) * fade * 0.22;
      acc = over(acc, mix(uTint, vec3(1.0), 0.45), streak);

      float rows = 11.0;
      float row = floor(f.y * rows);
      float tx = base + 0.03 * sin((row + 0.5) / rows * 9.0 + wobble);
      vec2 bd = vec2((f.x - tx) * aspect, (fract(f.y * rows) - 0.5) / rows) * cell.y;
      float keep = step(0.3, hash12(id * 3.1 + vec2(row, fi)));
      acc = paintDrop(acc, bd, r * 0.36 * fade * keep, px);
    }
  }
  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Storm", values: { uDensity: 1, uSpeed: 1.8, uSize: 1.3 } },
    { name: "Drizzle", values: { uDensity: 0.4, uSpeed: 0.6, uSize: 0.7 } },
  ],
};

export const snowfall: ShaderEffect = {
  kind: "shader",
  id: "snowfall",
  name: "Snowfall",
  description: "Layers of snowflakes drifting down on the wind, the far ones smaller and softer.",
  category: "overlay",
  tags: ["overlay", "snow", "winter", "festive", "particles", "loop"],
  transparent: true,
  loop: 8,
  source: glsl(
    `// Snowfall: layered flakes drifting with the wind, far layers smaller and blurrier.
uniform vec3 uColor;      // @control color default=#FFFFFF label="Colour"
uniform float uDensity;   // @control min=0 max=1 default=0.6 label="Density"
uniform float uWind;      // @control min=-2 max=2 default=0.3 label="Wind"
uniform float uSpeed;     // @control min=0 max=3 default=1 label="Fall speed"
uniform float uSize;      // @control min=0.2 max=2 default=1 label="Size"
uniform int uLayers;      // @control min=1 max=6 default=4 label="Layers"`,
    HASH,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = fragCoord / iResolution.y;
  float px = 1.0 / iResolution.y;
  float a = 0.0;
  for (int i = 0; i < 6; i++) {
    if (i >= uLayers) break;
    float fi = float(i);
    // Layer 0 is the farthest: smaller, slower, softer and fainter.
    float depth = (fi + 1.0) / float(uLayers);
    float scale = mix(22.0, 6.0, depth);
    float phaseT = iTime / 8.0;
    float w = phaseT * 6.2831853;
    float cellsX = floor((uWind / 0.3) * mix(24.0, 12.0, depth) + 0.5);
    float cellsY = -floor(uSpeed * mix(16.0, 12.0, depth) + 0.5);
    vec2 q = p * scale - vec2(cellsX, cellsY) * phaseT + fi * 11.3;
    vec2 rawId = floor(q);
    vec2 id = vec2(abs(cellsX) >= 1.0 ? mod(rawId.x, abs(cellsX)) : rawId.x, abs(cellsY) >= 1.0 ? mod(rawId.y, abs(cellsY)) : rawId.y);
    vec2 h = hash22(id);
    if (hash12(id + 3.7) > uDensity) continue;
    float phase = w * (1.0 + floor(h.x * 2.0)) + h.y * 6.28318;
    vec2 centre = (h - 0.5) * 0.3 + vec2(sin(phase) * 0.12, cos(phase) * 0.05);
    vec2 dp = fract(q) - 0.5 - centre;
    float d = length(dp);
    float r = 0.065 * uSize * (0.55 + 0.85 * hash12(id + 9.1));
    // Soft downy bokeh falloff with subtle 6-fold crystalline shimmer on closer flakes.
    float glow = exp(-d * d / max(r * r * 0.65, 1e-5));
    float soft = max(px * scale * 1.6, r * mix(0.95, 0.55, depth));
    float core = 1.0 - smoothstep(r * 0.25, r + soft * 0.4, d);
    float crystal = mix(1.0, 0.86 + 0.14 * cos(atan(dp.y, dp.x) * 6.0 + phase), smoothstep(0.45, 1.0, depth));
    float flake = clamp(mix(core, glow, 0.55) * crystal, 0.0, 1.0);
    a = max(a, flake * mix(0.38, 0.95, depth));
  }
  fragColor = vec4(uColor, a);
}`,
  ),
  presets: [
    { name: "Dust motes", values: { uColor: [1, 0.85, 0.63], uDensity: 0.25, uWind: 0.05, uSpeed: 0.08, uSize: 0.6, uLayers: 3 } },
    { name: "Blizzard", values: { uDensity: 0.9, uWind: 1.6, uSpeed: 2, uLayers: 6 } },
  ],
};

export const lensFlare: ShaderEffect = {
  kind: "shader",
  id: "lens-flare",
  name: "Lens flare",
  description: "An anamorphic lens flare: a long horizontal streak and a chain of ghosts through the centre, following the pointer.",
  category: "overlay",
  tags: ["overlay", "cinematic", "light", "interactive", "sci-fi"],
  transparent: true,
  source: glsl(
    `// Lens flare: an anamorphic streak and ghosts along the line through the centre.
uniform vec2 uSource;     // @control min=-1 max=1 default=-0.45,0.4 label="Source"
uniform vec3 uColor;      // @control color default=#FFC98A label="Colour"
uniform float uStreak;    // @control min=0 max=2 default=1 label="Streak length"
uniform float uIntensity; // @control min=0 max=2 default=1 label="Intensity"`,
    HASH,
    GLOW,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float aspect = iResolution.x / iResolution.y;
  vec2 src = iMouse.z > 0.0
    ? (iMouse.xy - 0.5 * iResolution.xy) / iResolution.y
    : uSource * vec2(aspect, 1.0) * 0.5;
  vec2 d = p - src;
  float r = length(d);
  float ang = atan(d.y, d.x);
  // Subtle 6-point optical starburst around the bright source.
  float spikes = pow(max(0.0, cos(ang * 3.0)), 14.0) * exp(-r * 10.0) * 0.45;
  vec3 col = uColor * (exp(-r * 20.0) * 1.5 + 0.015 / (r + 0.015) * 0.3 + spikes);
  // The anamorphic streak: a bright thin line and a wider, fainter one, blue-shifted.
  vec3 streakColor = mix(uColor, vec3(0.45, 0.65, 1.0), 0.6);
  float len = uStreak + 1e-3;
  col += streakColor * exp(-abs(d.y) * 220.0) * exp(-abs(d.x) / (0.5 * len));
  col += streakColor * 0.4 * exp(-abs(d.y) * 60.0) * exp(-abs(d.x) / (0.25 * len));
  // Ghosts sit on the line from the source through the centre, with chromatic iris rings.
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float along = mix(-1.6, 0.6, hash12(vec2(fi, 1.7)));
    float gr = mix(0.015, 0.11, hash12(vec2(fi, 4.1)));
    float gd = length(p - src * along);
    vec3 tint = mix(uColor, vec3(0.4, 0.85, 1.0), hash12(vec2(fi, 8.3)));
    float disc = (1.0 - smoothstep(gr * 0.55, gr, gd)) * (0.09 + 0.05 * smoothstep(gr * 0.4, gr * 0.9, gd));
    vec3 chromRing = vec3(
      exp(-abs(gd - gr * 1.04) * 95.0),
      exp(-abs(gd - gr) * 95.0),
      exp(-abs(gd - gr * 0.96) * 95.0)
    ) * 0.2;
    col += hash12(vec2(fi, 2.9)) > 0.55 ? mix(tint, vec3(1.0), 0.25) * chromRing : tint * disc;
  }
  fragColor = glow(col * uIntensity);
}`,
  ),
  presets: [
    { name: "Sci-fi blue", values: { uColor: [0.5, 0.7, 1], uStreak: 1.8 } },
    { name: "Golden hour", values: { uColor: [1, 0.7, 0.28], uStreak: 0.6, uIntensity: 1.3 } },
  ],
};

export const vignetteGrain: ShaderEffect = {
  kind: "shader",
  id: "vignette-grain",
  name: "Vignette & grain",
  description: "Darkened corners and fine animated film grain to lay over any picture.",
  category: "overlay",
  tags: ["overlay", "cinematic", "film", "grain", "vintage"],
  transparent: true,
  source: glsl(
    `// Vignette & grain: darkened corners and fine grain, nothing else.
uniform float uStrength;  // @control min=0 max=1 default=0.6 label="Strength"
uniform float uRoundness; // @control min=0 max=1 default=0.5 label="Roundness"
uniform float uSoftness;  // @control min=0.05 max=1 default=0.5 label="Softness"
uniform float uGrain;     // @control min=0 max=0.3 default=0.08 label="Grain"
uniform float uGrainSize; // @control min=1 max=4 default=1.5 label="Grain size (px)"`,
    HASH,
    OVER,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float aspect = iResolution.x / iResolution.y;
  // 0 at the centre, 1 at the edges; rounder shapes measure across the frame's aspect.
  vec2 q = abs(fragCoord / iResolution.xy - 0.5) * 2.0;
  q.x *= mix(1.0, aspect, uRoundness * 0.5);
  float n = mix(8.0, 2.0, uRoundness);
  float dist = pow(pow(q.x, n) + pow(q.y, n), 1.0 / n);
  float dark = smoothstep(1.25 - uSoftness * 1.2, 1.3, dist) * uStrength;
  vec4 acc = over(vec4(0.0), vec3(0.0), dark);
  float frame = mod(floor(iTime * 24.0), 64.0);
  vec2 gc = floor(fragCoord / uGrainSize) + frame * vec2(17.31, 31.73);
  // Triangular-distributed film grain (softer than raw uniform salt-and-pepper noise).
  float g = (hash12(gc) + hash12(gc + 41.7) - 1.0) * 0.5;
  vec3 grainCol = g > 0.0 ? vec3(0.95, 0.93, 0.88) : vec3(0.04, 0.04, 0.06);
  acc = over(acc, grainCol, abs(g) * uGrain * 2.1);
  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Subtle", values: { uStrength: 0.35, uGrain: 0.04 } },
    { name: "Gritty", values: { uStrength: 0.8, uSoftness: 0.3, uGrain: 0.18, uGrainSize: 2 } },
  ],
};

export const scanlineSweep: ShaderEffect = {
  kind: "shader",
  id: "scanline-sweep",
  name: "Scanline sweep",
  description: "A bright scanning line with a glow and fading trail passing across, like a scanner or hologram.",
  category: "overlay",
  tags: ["overlay", "scan", "hologram", "sci-fi", "tech"],
  transparent: true,
  source: glsl(
    `// Scanline sweep: a glowing line with a faint trail crossing the frame at intervals.
uniform float uAngle;     // @control min=0 max=360 default=270 label="Direction (°)"
uniform float uSpeed;     // @control min=0.1 max=3 default=1 label="Speed"
uniform float uWidth;     // @control min=0.001 max=0.05 default=0.006 label="Width"
uniform vec3 uColor;      // @control color default=#4FF0FF label="Colour"
uniform float uInterval;  // @control min=0 max=5 default=1 label="Pause (s)"
uniform float uTrail;     // @control min=0 max=1 default=0.5 label="Trail"`,
    GLOW,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float aspect = iResolution.x / iResolution.y;
  float px = 1.0 / iResolution.y;
  float a = radians(uAngle);
  vec2 dir = vec2(cos(a), sin(a));
  float s = dot(p, dir);
  // Start and end far enough past the frame that the trail has gone before the next pass.
  float trailLength = 0.02 + 0.2 * uTrail;
  float reach = 0.5 * (abs(dir.x) * aspect + abs(dir.y)) + uWidth * 6.0 + trailLength * 4.0;
  float sweep = 1.5 / uSpeed;
  float k = mod(iTime, sweep + uInterval) / sweep;
  float d = s - mix(-reach, reach, k);
  float core = 1.0 - smoothstep(uWidth * 0.5, uWidth * 0.5 + px, abs(d));
  float halo = exp(-abs(d) / (uWidth * 3.5)) * 0.65;
  float trail = d < 0.0 ? exp(d / trailLength) * 0.4 * uTrail : 0.0;
  float shimmer = 0.72 + 0.28 * sin(fragCoord.y * 2.0) * (0.85 + 0.15 * sin(fragCoord.x * 0.4 + iTime * 10.0));
  trail *= shimmer;
  vec3 beam = mix(uColor, vec3(1.0), core * 0.6) * (core * 1.6 + halo) + uColor * trail;
  fragColor = glow(beam);
}`,
  ),
  presets: [
    { name: "Hologram", values: { uAngle: 90, uColor: [0.3, 1, 0.6], uSpeed: 0.6, uInterval: 0, uTrail: 0.9 } },
    { name: "Barcode scanner", values: { uAngle: 0, uColor: [1, 0.15, 0.15], uSpeed: 2, uInterval: 0.2, uWidth: 0.003 } },
  ],
};

export const spotlight: ShaderEffect = {
  kind: "shader",
  id: "spotlight",
  name: "Spotlight",
  description: "Darkness everywhere but a soft circle of light that follows the pointer or wanders on its own.",
  category: "overlay",
  tags: ["overlay", "interactive", "reveal", "focus", "dramatic"],
  transparent: true,
  source: glsl(
    `// Spotlight: dark everywhere but a soft circle, at the pointer or drifting.
uniform float uRadius;    // @control min=0.05 max=0.8 default=0.25 label="Radius"
uniform float uSoftness;  // @control min=0 max=1 default=0.4 label="Softness"
uniform float uDarkness;  // @control min=0 max=1 default=0.85 label="Darkness"
uniform float uSpeed;     // @control min=0 max=2 default=0.3 label="Drift speed"
uniform vec3 uShade;      // @control color default=#05050A label="Shade"`,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float aspect = iResolution.x / iResolution.y;
  float px = 1.0 / iResolution.y;
  float t = iTime * uSpeed;
  vec2 centre = iMouse.z > 0.0
    ? (iMouse.xy - 0.5 * iResolution.xy) / iResolution.y
    : vec2(sin(t * 2.0) * 0.32 * aspect, sin(t * 3.0 + 0.5) * 0.28);
  float r = length(p - centre);
  float dark = smoothstep(uRadius * (1.0 - uSoftness) - px, uRadius + px, r);
  // Subtle warm volumetric rim glow around the beam edge.
  float rim = exp(-pow((r - uRadius * 0.9) / max(uRadius * (0.18 + 0.25 * uSoftness), 0.025), 2.0)) * 0.08 * uDarkness;
  vec3 col = mix(uShade, vec3(0.95, 0.92, 0.85), rim / max(dark * uDarkness + rim, 1e-4));
  fragColor = vec4(col, clamp(dark * uDarkness + rim * 0.6, 0.0, 1.0));
}`,
  ),
  presets: [
    { name: "Stage", values: { uRadius: 0.35, uSoftness: 0.15, uDarkness: 0.95, uSpeed: 0.15 } },
    { name: "Torch", values: { uRadius: 0.18, uSoftness: 0.7, uDarkness: 1, uShade: [0.02, 0.01, 0] } },
  ],
};

export const embers: ShaderEffect = {
  kind: "shader",
  id: "embers",
  name: "Embers",
  description: "Glowing sparks rising from below, swaying and flickering out as they cool.",
  category: "overlay",
  tags: ["overlay", "fire", "sparks", "particles", "warm", "loop"],
  transparent: true,
  loop: 8,
  source: glsl(
    `// Embers: sparks rising, swaying and flickering out as they cool.
uniform int uCount;       // @control min=5 max=80 default=40 label="Sparks"
uniform vec3 uHeat;       // @control color default=#FF7A1A label="Heat"
uniform float uSpeed;     // @control min=0 max=3 default=1 label="Rise speed"
uniform float uSize;      // @control min=0.3 max=3 default=1 label="Size"`,
    HASH,
    GLOW,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = fragCoord / iResolution.y;
  float aspect = iResolution.x / iResolution.y;
  // Subtle warm heat glow rising from the bottom edge.
  vec3 col = uHeat * exp(-p.y * 5.0) * 0.14;
  for (int i = 0; i < 80; i++) {
    if (i >= uCount) break;
    float fi = float(i);
    vec2 h = hash22(vec2(fi, 1.3));
    float livesPerLoop = 1.0 + floor(h.y * 2.0);
    float clock = iTime * uSpeed * (livesPerLoop / 8.0) + h.x;
    float life = fract(clock);
    // Each life starts somewhere new along the bottom.
    vec2 seed = vec2(fi, mod(floor(clock), livesPerLoop));
    float drift = (hash12(seed + 2.0) - 0.5) * 0.22;
    float sway = 0.045 * sin(life * 9.0 + fi * 1.7);
    float x = hash12(seed) * aspect + sway + life * drift;
    float y = life * (0.65 + 0.55 * hash12(seed + 4.0)) - 0.03;
    float r = 0.006 * uSize * (0.55 + 0.95 * hash12(seed + 6.0));
    vec2 d = p - vec2(x, y);
    // Stretch slightly along the rising path for a motion-streaked spark look.
    float vx = drift + 0.045 * 9.0 * cos(life * 9.0 + fi * 1.7);
    float vy = 0.8;
    vec2 dir = normalize(vec2(vx, vy));
    vec2 perp = vec2(-dir.y, dir.x);
    vec2 ld = vec2(dot(d, perp), dot(d, dir) * 0.45);
    float dist = length(ld);
    if (dist > r * 14.0) continue;
    float fade = smoothstep(0.0, 0.07, life) * (1.0 - smoothstep(0.5, 1.0, life));
    float w = iTime * (6.2831853 / 8.0);
    float flicker = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(w * 24.0 + fi * 3.7) * sin(w * 11.0 + fi), 1.5);
    vec3 heat = mix(vec3(1.0, 0.97, 0.82), uHeat, smoothstep(0.0, 0.45, life));
    heat = mix(heat, uHeat * vec3(0.85, 0.22, 0.08), smoothstep(0.45, 1.0, life));
    float core = 1.0 - smoothstep(r * 0.35, r, dist);
    float halo = exp(-dist / (r * 3.2)) * 0.48;
    col += heat * (core * 2.1 + halo) * fade * flicker;
  }
  fragColor = glow(col);
}`,
  ),
  presets: [
    { name: "Bonfire", values: { uCount: 80, uSpeed: 1.6, uSize: 1.3 } },
    { name: "Magic sparks", values: { uHeat: [0.55, 0.4, 1], uCount: 30, uSpeed: 0.6 } },
  ],
};

export const shineSweep: ShaderEffect = {
  kind: "shader",
  id: "shine-sweep",
  name: "Shine sweep",
  description: "A soft diagonal gloss band gliding across now and then, for cards and buttons.",
  category: "overlay",
  tags: ["overlay", "ui", "gloss", "premium", "button"],
  transparent: true,
  source: glsl(
    `// Shine sweep: a soft gloss band crossing the frame at intervals.
uniform float uAngle;     // @control min=-60 max=60 default=25 label="Tilt (°)"
uniform float uWidth;     // @control min=0.02 max=0.5 default=0.15 label="Width"
uniform float uIntensity; // @control min=0 max=1 default=0.6 label="Intensity"
uniform float uInterval;  // @control min=1 max=8 default=3 label="Every (s)"
uniform vec3 uColor;      // @control color default=#FFFFFF label="Colour"`,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float aspect = iResolution.x / iResolution.y;
  float slope = tan(radians(uAngle));
  float s = p.x + p.y * slope;
  float reach = 0.5 * aspect + 0.5 * abs(slope) + uWidth;
  // Each sweep takes 0.9 s, then waits for the next.
  float k = clamp(mod(iTime, uInterval) / 0.9, 0.0, 1.0);
  k = k * k * (3.0 - 2.0 * k);
  float d = (s - mix(-reach, reach, k)) / uWidth;
  float d2 = d - 0.55;
  float band = exp(-d * d * 5.0) * 0.72 + exp(-d * d * 70.0) * 0.55 + exp(-d2 * d2 * 24.0) * 0.32;
  fragColor = vec4(uColor, clamp(band * uIntensity, 0.0, 1.0));
}`,
  ),
  presets: [
    { name: "Gold foil", values: { uColor: [1, 0.9, 0.6], uWidth: 0.25, uIntensity: 0.5 } },
    { name: "Quick glint", values: { uWidth: 0.06, uIntensity: 0.9, uInterval: 1.5, uAngle: 35 } },
  ],
};

export const frostCreep: ShaderEffect = {
  kind: "shader",
  id: "frost-creep",
  name: "Frost creep",
  description: "Ice crystals creeping in from the edges of the frame and melting back.",
  category: "overlay",
  tags: ["overlay", "ice", "winter", "frozen", "reveal", "glass"],
  transparent: true,
  loop: 8,
  source: glsl(
    `// Frost creep: crystalline frost growing in from the edges.
uniform bool uAnimate;    // @control default=true label="Animate"
uniform float uCoverage;  // @control min=0 max=1 default=0.6 label="Coverage (when still)"
uniform float uScale;     // @control min=1 max=10 default=4 label="Crystal size"
uniform vec3 uColor;      // @control color default=#DDF2FF label="Frost"`,
    HASH,
    NOISE,
    FBM,
    `// Voronoi: x = distance to the nearest point, y = to the second, zw = the nearest cell.
vec4 voronoi(vec2 q) {
  vec2 id = floor(q);
  vec2 f = fract(q);
  float f1 = 8.0;
  float f2 = 8.0;
  vec2 nearest = id;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      float d = length(o + hash22(id + o) - f);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        nearest = id + o;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return vec4(f1, f2, nearest);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = fragCoord / iResolution.y;
  float coverage = uAnimate ? 0.5 - 0.5 * cos(iTime * 6.28318 / 8.0) : uCoverage;
  // Distance in from the nearest edge, roughened by feathered dendritic fbm plumes.
  float edge = min(min(fragCoord.x, iResolution.x - fragCoord.x), min(fragCoord.y, iResolution.y - fragCoord.y)) / iResolution.y;
  vec2 warp = vec2(fbm(p * uScale * 1.6, 3), fbm(p * uScale * 1.6 + 5.2, 3)) - 0.5;
  float plume = fbm(p * uScale * 2.4 + warp * 1.2, 5);
  float n = fbm(p * uScale * 0.85, 4);
  float g = edge + (n - 0.5) * 0.28 + (plume - 0.5) * 0.14;
  float front = mix(-0.22, 0.72, coverage);
  float frost = 1.0 - smoothstep(front - 0.12, front, g);
  if (frost <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }
  // Feathery crystalline needles, fine frost grain, and delicate ice sparkle.
  vec4 v = voronoi(p * uScale * 5.0 + warp * 0.8);
  float facet = hash12(v.zw + 3.1);
  float feather = smoothstep(0.32, 0.78, plume);
  float needles = pow(fbm(p * uScale * vec2(7.0, 2.2) + warp * 2.0, 4), 1.6);
  float needles2 = pow(fbm(p * uScale * vec2(2.2, 7.0) - warp * 2.0, 4), 1.6);
  float crystal = clamp((needles + needles2) * 0.85, 0.0, 1.0);
  vec2 sp = p * uScale * 42.0;
  float sparkle = smoothstep(0.84, 0.99, hash12(floor(sp))) * (1.0 - smoothstep(0.0, 0.45, length(fract(sp) - 0.5))) * crystal;
  float rim = smoothstep(front - 0.1, front - 0.02, g) * feather;
  vec3 iceBase = mix(uColor * vec3(0.75, 0.88, 1.0), vec3(1.0), 0.35 * facet + 0.45 * crystal + 0.35 * feather + 0.5 * sparkle);
  float alpha = frost * clamp(0.18 + 0.32 * feather + 0.38 * crystal + 0.14 * facet + 0.25 * rim + 0.2 * sparkle, 0.0, 0.96);
  fragColor = vec4(min(iceBase, 1.0), alpha);
}`,
  ),
  presets: [
    { name: "Hoarfrost", values: { uAnimate: false, uCoverage: 0.85, uScale: 6 } },
    { name: "Icy blue", values: { uColor: [0.62, 0.83, 1], uScale: 2.5 } },
  ],
};

/** Effects drawn over other content: transparent where there is nothing to draw (see `ShaderEffect.transparent`). */
/**
 * The light sweep duotone used to have built in, on its own: a soft diagonal
 * glare gliding across without a pause. It is added light, so lay it over a
 * picture with `mix-blend-mode: plus-lighter` for the glare exactly as it was
 * (duotone plus this, at its defaults, is the old duotone to the pixel), or
 * as it is for a slightly softer, screen-like one.
 */
export const glareSweep: ShaderEffect = {
  kind: "shader",
  id: "glare-sweep",
  name: "Glare sweep",
  description: "A soft diagonal glare gliding across without a pause, added light to lay over a picture (with plus-lighter blending it adds exactly).",
  category: "overlay",
  tags: ["overlay", "glare", "light", "sweep", "gloss", "editorial"],
  transparent: true,
  // One sweep every 1 / 0.15 s at the default speed.
  loop: 20 / 3,
  source: glsl(
    `// Glare sweep: a soft diagonal band of added light gliding across, again and again.
uniform float uStrength;  // @control min=0 max=1 default=0.3 label="Strength"
uniform float uSpeed;     // @control min=0.02 max=1 default=0.15 label="Sweeps per second"
uniform float uTilt;      // @control min=-1 max=1 default=0.4 label="Tilt"
uniform float uSharpness; // @control min=1 max=20 default=6 label="Sharpness"
uniform vec3 uColor;      // @control color default=#FFFFFF label="Colour"`,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  // A band along x + tilt·y, travelling from off one side to off the other each sweep.
  float sweep = exp(-pow((uv.x + uv.y * uTilt - fract(iTime * uSpeed) * 2.0 + 0.4) * uSharpness, 2.0));
  // Straight colour with the glare as coverage: added over a picture (plus-lighter), that is colour × strength × sweep.
  fragColor = vec4(uColor, clamp(sweep * uStrength, 0.0, 1.0));
}`,
  ),
  presets: [
    { name: "Gold", values: { uColor: [1, 0.85, 0.55], uStrength: 0.45 } },
    { name: "Quick flash", values: { uSpeed: 0.6, uSharpness: 12, uStrength: 0.6 } },
  ],
};

/**
 * Faint pixel squares around a title, from Swash's brand: rounded squares
 * (corners 28% of their side) tinted along a four-stop accent gradient. They
 * sit on a jittered grid, one place per cell of `uSpacing`, each filled or not
 * by `uDensity`, so every pixel looks at one cell and the layout is the same
 * for the same seed; speckles are never closer than half a cell. Keep-clear
 * rectangles (normalised to the frame, from its top left, as a view lays out
 * a title and a button) leave the speckles that would touch them out. Each
 * twinkles at a whole number of cycles in 30 s, so it loops; under reduced
 * motion it rests at 0 s, each speckle still at its own point in its twinkle.
 *
 * Sizes and spacing are in frame heights, so a host that lays speckles out in
 * points divides by its view's height (Swash's 3–9 pt in a 360 pt view are
 * the defaults). Unused keep-clear rectangles are zero-sized. The output is
 * straight colour and coverage, transparent by default: on the web render it
 * with `alpha` (as every `transparent` effect), and in Swift draw it with
 * `FlairRenderer.render(…, blendOver: true)` so it is blended over what is
 * already in the layer.
 */
export const pixelSpeckles: ShaderEffect = {
  kind: "shader",
  id: "pixel-speckles",
  name: "Pixel speckles",
  description:
    "Faint pixel squares scattered over a transparent background, tinted along a gradient and twinkling slowly, kept clear of up to four rectangles: decoration for the empty space around a title.",
  category: "overlay",
  tags: ["overlay", "pixel", "speckle", "sparkle", "twinkle", "decoration", "empty-state", "background", "brand", "gradient", "ui"],
  transparent: true,
  loop: 30,
  // At 0 s every speckle shows at its own point in its twinkle: a calm still.
  rest: 0,
  source: glsl(
    `// Pixel speckles: rounded pixel squares on a jittered grid, twinkling, kept clear of up to four rectangles.
uniform float uSpacing;         // @control min=0.04 max=0.4 default=0.155 label="Spacing (frame heights)"
uniform float uDensity;         // @control min=0 max=1 default=0.55 label="Density (share of places filled)"
uniform float uMinSize;         // @control min=0.002 max=0.08 default=0.0085 label="Smallest size (frame heights)"
uniform float uMaxSize;         // @control min=0.002 max=0.08 default=0.025 label="Largest size (frame heights)"
uniform float uRoundness;       // @control min=0 max=0.5 default=0.28 label="Corner roundness"
uniform float uMinOpacity;      // @control min=0 max=1 default=0.22 label="Faintest opacity"
uniform float uMaxOpacity;      // @control min=0 max=1 default=0.6 label="Strongest opacity"
uniform float uTwinkle;         // @control min=0 max=1 default=0.45 label="Twinkle depth"
uniform float uSpeed;           // @control min=0 max=3 default=1 label="Twinkle speed"
uniform int uSeed;              // @control min=0 max=999 default=42 label="Seed"
uniform vec3 uColor1;           // @control color default=#EC4899 label="Gradient start"
uniform vec3 uColor2;           // @control color default=#E12AFB label="Gradient second"
uniform vec3 uColor3;           // @control color default=#8E51FF label="Gradient third"
uniform vec3 uColor4;           // @control color default=#6D63F0 label="Gradient end"
uniform vec4 uClear1;           // @control min=0 max=1 default=0.27,0.33,0.46,0.2 label="Keep clear 1 (x, y, width, height from the top left)"
uniform vec4 uClear2;           // @control min=0 max=1 default=0,0,0,0 label="Keep clear 2 (x, y, width, height from the top left)"
uniform vec4 uClear3;           // @control min=0 max=1 default=0,0,0,0 label="Keep clear 3 (x, y, width, height from the top left)"
uniform vec4 uClear4;           // @control min=0 max=1 default=0,0,0,0 label="Keep clear 4 (x, y, width, height from the top left)"
uniform vec3 uBackground;       // @control color default=#0B0B12 label="Background"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=0 label="Background opacity"`,
    HASH,
    `// The gradient's colour t (0 to 1) of the way along its four stops.
vec3 speckleTint(float t) {
  float s = clamp(t, 0.0, 1.0) * 3.0;
  if (s < 1.0) return mix(uColor1, uColor2, s);
  if (s < 2.0) return mix(uColor2, uColor3, s - 1.0);
  return mix(uColor3, uColor4, s - 2.0);
}

// Whether the box lo–hi (normalised, from the top left) touches keep-clear rectangle r; a zero-sized one is unused.
bool touches(vec4 r, vec2 lo, vec2 hi) {
  if (r.z <= 0.0 || r.w <= 0.0) return false;
  return lo.x < r.x + r.z && hi.x > r.x && lo.y < r.y + r.w && hi.y > r.y;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  // Frame-height units from the top left, so the layout reads like a view's.
  float px = 1.0 / iResolution.y;
  float aspect = iResolution.x / iResolution.y;
  vec2 p = vec2(fragCoord.x, iResolution.y - fragCoord.y) * px;
  float cell = max(uSpacing, 0.01);
  vec2 id = floor(p / cell);
  vec2 seed = id + vec2(float(uSeed) * 7.31, float(uSeed) * 3.17);
  float a = 0.0;
  vec3 col = uColor1;
  if (hash12(seed + 0.5) < uDensity) {
    vec2 r1 = hash22(seed + 11.3);
    vec2 r2 = hash22(seed + 23.9);
    vec2 r3 = hash22(seed + 37.1);
    // Kept within the middle half of its cell, so speckles stay at least half a cell apart.
    float side = min(mix(uMinSize, max(uMaxSize, uMinSize), r2.x), 0.5 * cell);
    vec2 centre = (id + 0.25 + 0.5 * r1) * cell;
    // Left out where its box (twice its side) would leave the frame or touch a keep-clear rectangle.
    vec2 lo = (centre - side) / vec2(aspect, 1.0);
    vec2 hi = (centre + side) / vec2(aspect, 1.0);
    bool clear = lo.x >= 0.0 && lo.y >= 0.0 && hi.x <= 1.0 && hi.y <= 1.0
      && !touches(uClear1, lo, hi) && !touches(uClear2, lo, hi) && !touches(uClear3, lo, hi) && !touches(uClear4, lo, hi);
    if (clear) {
      // The pixel square: a rounded square, its corner radius uRoundness of its side.
      float radius = clamp(uRoundness, 0.0, 0.5) * side;
      vec2 d = abs(p - centre) - (0.5 * side - radius);
      float dist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - radius;
      float cover = clamp(0.5 - dist / px, 0.0, 1.0);
      // Twinkling a whole number of times (2 to 6) in 30 s, about 0.4 to 1.3 radians a second.
      float cycles = 2.0 + floor(r3.x * 5.0);
      float twinkle = (1.0 - uTwinkle) + uTwinkle * sin(iTime * uSpeed * cycles * 6.2831853 / 30.0 + r3.y * 6.2831853);
      a = cover * mix(uMinOpacity, uMaxOpacity, r2.y) * clamp(twinkle, 0.0, 1.0);
      col = speckleTint(hash12(seed + 51.7));
    }
  }
  // Over the background (transparent by default): straight colour and coverage.
  float bgA = uBackgroundAlpha;
  float outA = a + bgA * (1.0 - a);
  vec3 outC = outA > 0.0 ? (col * a + uBackground * bgA * (1.0 - a)) / outA : col;
  fragColor = vec4(outC, outA);
}`,
  ),
  presets: [
    {
      name: "Light page",
      values: {
        uDensity: 0.4,
        uMinOpacity: 0.12,
        uMaxOpacity: 0.34,
        uTwinkle: 0.35,
        uColor4: [0.263, 0.22, 0.792],
        uBackground: [0.98, 0.98, 0.99],
      },
    },
    { name: "Dark page", values: {} },
    { name: "Dense", values: { uSpacing: 0.1, uDensity: 0.7, uMaxSize: 0.02 } },
    { name: "Square pixels", values: { uRoundness: 0 } },
    { name: "Still", values: { uSpeed: 0 } },
  ],
};

export const neonSquareDrift: ShaderEffect = {
  kind: "shader",
  id: "neon-square-drift",
  name: "Neon square drift",
  description:
    "Glowing 3D-tilted rounded-square outlines and soft bokeh chips drifting upward across depth planes, in ice blue, violet and orchid pink.",
  category: "overlay",
  tags: ["overlay", "neon", "squares", "particles", "bokeh", "glow", "3d", "ambient", "hero", "loop"],
  transparent: true,
  loop: 8,
  rest: 1.5,
  source: glsl(
    `// Neon square drift: 3D-tilted glowing neon rounded-square outlines and soft bokeh chips drifting in depth.
uniform int uCount;             // @control min=1 max=32 default=11 label="Squares"
uniform float uSpeed;           // @control min=0 max=3 default=0.65 label="Drift speed"
uniform float uSize;            // @control min=0.01 max=0.12 default=0.025 label="Base size"
uniform float uDrift;           // @control min=-1 max=1 default=0.22 label="Upward drift"
uniform float uTilt;            // @control min=0 max=1 default=0.45 label="3D tumble"
uniform float uGlow;            // @control min=0 max=2 default=1.2 label="Glow"
uniform float uFloorGlow;       // @control min=0 max=1 default=0.32 label="Floor haze"
uniform vec3 uColorA;           // @control color default=#93C5FD label="Ice blue"
uniform vec3 uColorB;           // @control color default=#A78BFA label="Violet"
uniform vec3 uColorC;           // @control color default=#E879F9 label="Orchid pink"
uniform vec3 uBackground;       // @control color default=#08060E label="Background"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=0 label="Background opacity"`,
    HASH,
    OVER,
    `float roundBoxSd(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

vec3 pickTint(float t) {
  if (t < 0.42) return mix(uColorA, uColorB, t / 0.42);
  if (t < 0.78) return mix(uColorB, uColorC, (t - 0.42) / 0.36);
  return mix(uColorC, uColorA, (t - 0.78) / 0.22);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float aspect = iResolution.x / max(iResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float phase = iTime * (uSpeed / 0.65) / 8.0;
  float w = phase * 6.2831853;
  float px = 1.0 / iResolution.y;

  vec4 acc = vec4(0.0);

  if (uFloorGlow > 0.001 && uv.y < 0.28) {
    float floorFade = smoothstep(0.28, 0.0, uv.y) * uFloorGlow;
    float spread = exp(-p.x * p.x * 2.5);
    vec3 hazeCol = mix(uColorB, uColorA, 0.28) * 0.48;
    acc = over(acc, hazeCol, clamp(floorFade * (0.28 + 0.55 * spread), 0.0, 1.0));
  }

  int total = clamp(uCount, 1, 32);
  for (int i = 0; i < 32; i++) {
    if (i >= total) break;
    float fi = float(i);
    vec2 r1 = hash22(vec2(fi * 3.17 + 1.1, fi * 7.43 + 2.3));
    vec2 r2 = hash22(vec2(fi * 5.71 + 4.7, fi * 2.13 + 9.1));
    float r1x = r1.x;
    float depth = mix(0.25, 1.0, r1x);
    float wrapX = aspect * 0.56;
    float wrapY = 0.56;
    vec2 origin = vec2((r1.y - 0.5) * aspect * 0.9, (r2.x - 0.42) * 0.84);
    vec2 driftVec = vec2(2.0 * wrapX * (floor(r2.y * 3.0) - 1.0), (uDrift / 0.22) * 2.0 * wrapY) * phase;
    vec2 wobble = vec2(sin(w + fi * 1.7), cos(w + fi * 2.3)) * 0.02 * depth;

    vec2 center = origin + driftVec + wobble;
    center.x = mod(center.x + wrapX, 2.0 * wrapX) - wrapX;
    center.y = mod(center.y + wrapY, 2.0 * wrapY) - wrapY;

    float sz = uSize * mix(0.42, 1.38, depth * depth);
    vec2 rel = p - center;
    float reach = sz * 4.5 + px * 8.0;
    if (abs(rel.x) > reach || abs(rel.y) > reach) continue;

    float r3 = hash12(vec2(fi * 11.3, fi * 1.97));
    float ang = r3 * 6.28318 + w * (r1.y > 0.5 ? 1.0 : -1.0);
    float ca = cos(ang);
    float sa = sin(ang);
    vec2 q = vec2(rel.x * ca + rel.y * sa, -rel.x * sa + rel.y * ca);

    float tumble = mix(1.0, max(0.72, abs(cos(w + fi * 1.9))), uTilt);
    q.y /= tumble;

    float rad = sz * 0.24;
    float d = roundBoxSd(q, vec2(sz * 0.5), rad);

    float softness = px * (1.6 + (1.0 - depth) * 6.5);
    float rimWidth = sz * 0.12 + px * 1.1;
    float rim = smoothstep(rimWidth + softness, max(0.0, rimWidth - softness), abs(d));
    float fill = smoothstep(softness, -softness, d) * mix(0.32, 0.42, depth);
    float halo = exp(-max(d, 0.0) / (sz * 0.65)) * 0.52 * uGlow * depth;

    float twinkle = 0.72 + 0.28 * sin(w * (1.0 + floor(r3 * 2.0)) + fi * 2.1);
    float alpha = clamp((rim * 0.94 + fill + halo) * twinkle * mix(0.45, 1.0, depth), 0.0, 1.0);

    vec3 tint = pickTint(fract(fi * 0.29 + r3 * 0.35));
    vec3 coreCol = mix(tint, vec3(0.95, 0.97, 1.0), (rim * 0.68 + fill * 0.35) * depth);
    acc = over(acc, coreCol, alpha);
  }

  float bgA = clamp(uBackgroundAlpha, 0.0, 1.0);
  vec4 outPremul = vec4(acc.rgb + uBackground * bgA * (1.0 - acc.a), acc.a + bgA * (1.0 - acc.a));
  vec3 outRgb = outPremul.a > 1e-4 ? outPremul.rgb / outPremul.a : uBackground;
  fragColor = vec4(clamp(outRgb, 0.0, 1.0), clamp(outPremul.a, 0.0, 1.0));
}`,
  ),
  presets: [
    { name: "With background", values: { uBackgroundAlpha: 1 } },
    { name: "Cyber cyan", values: { uColorA: [0.13, 0.83, 0.93], uColorB: [0.22, 0.74, 0.97], uColorC: [0.51, 0.55, 0.97], uCount: 16 } },
    { name: "Warm ember", values: { uColorA: [0.98, 0.75, 0.14], uColorB: [0.98, 0.45, 0.09], uColorC: [0.94, 0.27, 0.27], uFloorGlow: 0.2 } },
    { name: "Sparse", values: { uCount: 6, uSize: 0.022, uSpeed: 0.4 } },
  ],
};

export const searchlightBeam: ShaderEffect = {
  kind: "shader",
  id: "searchlight-beam",
  name: "Searchlight beam",
  description:
    "Volumetric lighthouse cone sweeping across the frame through haze, with a blazing lantern core, optical halo ring and drifting illuminated dust motes.",
  category: "overlay",
  transparent: true,
  loop: 8,
  rest: 2.5,
  tags: ["overlay", "light", "beam", "searchlight", "lighthouse", "spotlight", "dust", "halo", "glow"],
  source: glsl(
    `// Searchlight beam: volumetric lighthouse cone sweeping through atmospheric haze with a lantern core, halo ring and golden dust motes.
uniform vec3 uColor;            // @control color default=#FFD470 label="Beam colour"
uniform vec3 uCoreColor;        // @control color default=#FFF8DC label="Lantern core"
uniform vec3 uBackground;       // @control color default=#0C1426 label="Background"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=0 label="Background opacity"
uniform vec2 uOrigin;           // @control min=0 max=1 default=0.86,0.72 label="Lantern origin"
uniform float uAngle;           // @control min=-180 max=180 default=176 label="Base angle (deg)"
uniform float uSweep;           // @control min=0 max=90 default=16 label="Sweep arc (deg)"
uniform float uSpread;          // @control min=6 max=55 default=30 label="Cone width (deg)"
uniform float uReach;           // @control min=0.4 max=2.5 default=1.55 label="Beam reach"
uniform float uIntensity;       // @control min=0.2 max=2 default=1.05 label="Intensity"
uniform float uHaloRing;        // @control min=0 max=1 default=0.6 label="Lantern halo ring"
uniform float uDust;            // @control min=0 max=1 default=0.8 label="Dust motes"
uniform float uDualBeam;        // @control min=0 max=1 default=0.22 label="Back spill"
uniform bool uAnimate;          // @control default=true label="Animate"
uniform float uProgress;        // @control min=0 max=1 default=0.35 label="Sweep (when still)"`,
    HASH,
    NOISE,
    `float angleDiff(float a, float b) {
  return atan(sin(a - b), cos(a - b));
}

float beamCone(vec2 d, float dist, float dirAng, float halfRad, float phase) {
  float a = atan(d.y, d.x);
  float diff = abs(angleDiff(a, dirAng));
  float edge = 1.0 - smoothstep(halfRad * 0.35, halfRad * 1.15, diff);
  float inner = exp(-pow(diff / max(halfRad * 0.50, 0.02), 2.0));
  if (edge <= 0.001) return 0.0;

  float rayNoise = vnoise(vec2(diff * 14.0 + phase * 1.2, dist * 2.0 - phase * 0.7));
  float haze = 0.78 + 0.28 * vnoise(d * 3.0 + vec2(-phase * 1.5, phase * 0.4));
  float rays = 0.80 + 0.28 * rayNoise;
  float atten = exp(-dist / max(uReach * 0.88, 0.2)) * smoothstep(0.0, 0.03, dist);
  return (edge * 0.56 + inner * 0.52) * rays * haze * atten;
}

float dustLayer(vec2 p, float scale, float phase, float seed) {
  vec2 q = p * scale + vec2(phase * 0.65, -phase * 0.32);
  vec2 cell = floor(q);
  vec2 f = fract(q);
  vec2 h = hash22(cell + seed);
  vec2 center = 0.2 + 0.6 * h + 0.14 * vec2(sin(phase * 6.28318 + h.x * 6.28), cos(phase * 6.28318 + h.y * 6.28));
  float d = length(f - center);
  float r = 0.04 + 0.075 * h.x;
  float twinkle = 0.45 + 0.55 * sin(phase * 12.56637 + h.y * 19.0);
  return exp(-pow(d / r, 2.0)) * twinkle * step(0.36, hash12(cell * 1.9 + seed));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float aspect = iResolution.x / iResolution.y;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  vec2 orig = vec2((uOrigin.x - 0.5) * aspect, uOrigin.y - 0.5);
  vec2 d = p - orig;
  float dist = length(d);

  float phase = uAnimate ? fract(iTime / 8.0) : uProgress;
  float sweepWave = uAnimate ? sin(phase * 6.2831853) : mix(-1.0, 1.0, uProgress);
  float dirAng = radians(uAngle + sweepWave * uSweep);
  float halfRad = radians(uSpread * 0.5);

  float mainBeam = beamCone(d, dist, dirAng, halfRad, phase);
  float backBeam = uDualBeam > 0.01 ? beamCone(d, dist, dirAng + 3.14159265, halfRad * 0.85, phase) * uDualBeam * 0.55 : 0.0;
  float beam = (mainBeam + backBeam) * uIntensity;

  float core = exp(-dist * dist * 380.0) * 1.35 * uIntensity;
  float bloom = exp(-dist * 5.8) * 0.72 * uIntensity;
  float ringRadius = 0.135;
  float ring = exp(-pow((dist - ringRadius) / 0.014, 2.0)) * 0.34 * uHaloRing * uIntensity;
  float glint = exp(-abs(d.y) * 90.0) * exp(-abs(d.x) * 4.5) * 0.32 * uIntensity;

  float lightMask = clamp(beam * 1.4 + bloom * 0.85, 0.0, 1.0);
  float motes = 0.0;
  if (uDust > 0.01 && lightMask > 0.03) {
    float m1 = dustLayer(p, 10.5, phase, 4.2);
    float m2 = dustLayer(p, 18.0, phase * 1.2, 17.8) * 0.75;
    motes = (m1 + m2) * lightMask * uDust * 1.15;
  }

  vec3 beamHue = mix(uColor, uCoreColor, clamp(core * 0.85 + beam * 0.25, 0.0, 1.0));
  vec3 lightRgb = uColor * (beam * 0.78 + bloom * 0.68 + ring * 0.92)
                + beamHue * (motes * 0.88 + core * 0.45)
                + uCoreColor * (core * 0.72 + glint);

  float fxAlpha = clamp(max(lightRgb.r, max(lightRgb.g, lightRgb.b)), 0.0, 1.0);
  vec3 fxRgb = fxAlpha > 1e-4 ? clamp(lightRgb / fxAlpha, 0.0, 1.0) : vec3(0.0);

  float bgA = clamp(uBackgroundAlpha, 0.0, 1.0);
  vec4 outPremul = vec4(fxRgb * fxAlpha + uBackground * bgA * (1.0 - fxAlpha), fxAlpha + bgA * (1.0 - fxAlpha));
  vec3 outRgb = outPremul.a > 1e-4 ? outPremul.rgb / outPremul.a : uBackground;
  fragColor = vec4(clamp(outRgb, 0.0, 1.0), clamp(outPremul.a, 0.0, 1.0));
}`,
  ),
  presets: [
    { name: "With background", values: { uBackgroundAlpha: 1 } },
    { name: "Stage spotlight", values: { uOrigin: [0.5, 0.95], uAngle: -90, uSweep: 24, uSpread: 34, uHaloRing: 0.25, uDualBeam: 0, uColor: [0.78, 0.9, 1], uBackgroundAlpha: 1 } },
    { name: "Harbour dusk", values: { uColor: [1, 0.74, 0.36], uDualBeam: 0.4, uHaloRing: 0.85, uBackgroundAlpha: 1 } },
    { name: "Clean cone", values: { uDust: 0, uHaloRing: 0 } },
  ],
};

export const vineGrowth: ShaderEffect = {
  kind: "shader",
  id: "vine-growth",
  name: "Vine growth",
  description:
    "Branching botanical vines unfurling curved painterly fronds along arching stems with luminous leaf veins, dark outlines, glowing tips and gentle breeze sway.",
  category: "overlay",
  transparent: true,
  loop: 8,
  rest: 4.5,
  tags: ["overlay", "organic", "vine", "leaf", "botanical", "foliage", "growth", "glow", "nature"],
  source: glsl(
    `// Vine growth: branching botanical vines unfurling curved tapered fronds, midrib highlights and bioluminescent bud tips.
uniform vec3 uColorA;           // @control color default=#0B5952 label="Deep foliage"
uniform vec3 uColorB;           // @control color default=#4ED8A8 label="Leaf highlight"
uniform vec3 uAccent;           // @control color default=#D9FF9E label="Vein & bud glow"
uniform vec3 uBackground;       // @control color default=#0B161A label="Background"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=0 label="Background opacity"
uniform float uDensity;         // @control min=0.5 max=1.8 default=1.2 label="Leaf density"
uniform float uLeafSize;        // @control min=0.6 max=1.8 default=1.05 label="Leaf size"
uniform float uGlow;            // @control min=0 max=1.5 default=0.5 label="Bioluminescent rim"
uniform float uSway;            // @control min=0 max=1 default=0.45 label="Breeze sway"
uniform bool uAnimate;          // @control default=true label="Animate"
uniform float uProgress;        // @control min=0 max=1 default=0.85 label="Growth (when still)"`,
    HASH,
    ROTATE,
    `vec2 bezPos(vec2 a, vec2 b, vec2 c, float t) {
  float mt = 1.0 - t;
  return mt * mt * a + 2.0 * mt * t * b + t * t * c;
}
vec2 bezTan(vec2 a, vec2 b, vec2 c, float t) {
  return 2.0 * (1.0 - t) * (b - a) + 2.0 * t * (c - b);
}

float sdLeaf(vec2 q, float len, float wid, float side) {
  float u = clamp(q.x / max(len, 1e-4), 0.0, 1.0);
  float curve = u * u * wid * 0.45 * side;
  float env = 4.0 * u * (1.0 - u) * (1.22 - 0.30 * u) * wid;
  float dx = max(0.0, max(-q.x, q.x - len));
  float dy = abs(q.y - curve) - env;
  return dx > 0.0 ? length(vec2(dx, max(dy, 0.0))) : dy;
}

vec4 overPremul(vec4 acc, vec3 rgb, float a) {
  float k = clamp(a, 0.0, 1.0);
  return vec4(acc.rgb * (1.0 - k) + rgb * k, acc.a * (1.0 - k) + k);
}

float childGrow(float parentGrow, float forkT) {
  return clamp((parentGrow - forkT) / max(1.0 - forkT, 0.1), 0.0, 1.0);
}

vec4 drawBranch(vec4 acc, vec2 p, vec2 a, vec2 b, vec2 c, float grow, float baseThick, float seed, float px, int leafPairs) {
  if (grow <= 0.005) return acc;

  float pad = 0.115 * uLeafSize;
  vec2 lo = min(min(a, b), c) - vec2(pad);
  vec2 hi = max(max(a, b), c) + vec2(pad);
  if (p.x < lo.x || p.x > hi.x || p.y < lo.y || p.y > hi.y) return acc;

  vec2 chord = c - a;
  float proj = clamp(dot(p - a, chord) / max(dot(chord, chord), 1e-6), 0.0, 1.0);
  float archR = 0.5 * length(b - 0.5 * (a + c)) + pad;
  vec2 dChord = p - (a + chord * proj);
  if (dot(dChord, dChord) > archR * archR) return acc;

  float minStem = 1e6;
  float bestT = 0.0;
  vec2 prev = a;
  for (int i = 1; i <= 6; i++) {
    float t = (float(i) / 6.0) * grow;
    vec2 cur = bezPos(a, b, c, t);
    vec2 pa = p - prev;
    vec2 ba = cur - prev;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    float d = length(pa - ba * h);
    if (d < minStem) {
      minStem = d;
      bestT = mix((float(i - 1) / 6.0) * grow, t, h);
    }
    prev = cur;
  }

  float stemR = baseThick * (1.0 - 0.65 * bestT);
  float stemCov = 1.0 - smoothstep(-px * 1.1, px * 1.3, minStem - stemR);
  if (stemCov > 0.002) {
    vec3 stemCol = mix(uColorA * 0.78, uColorB * 0.85, bestT * 0.65);
    stemCol += uAccent * (0.24 * uGlow * smoothstep(stemR * 0.6, 0.0, minStem));
    acc = overPremul(acc, clamp(stemCol, 0.0, 1.0), stemCov);
  }

  for (int i = 0; i < 8; i++) {
    if (i >= leafPairs) break;
    float fi = float(i);
    float t = clamp((fi + 0.35) / float(leafPairs), 0.05, 0.94);
    if (t > grow) break;

    float unfurl = smoothstep(t, min(t + 0.22, 1.02), grow);
    if (unfurl <= 0.01) continue;

    vec2 basePos = bezPos(a, b, c, t);
    float reach = 0.125 * uLeafSize * unfurl;
    vec2 dBase = p - basePos;
    if (dot(dBase, dBase) > reach * reach) continue;

    vec2 tanDir = normalize(bezTan(a, b, c, t) + vec2(1e-5, 0.0));
    float taper = (0.48 + 0.56 * sin(t * 2.85 + 0.25)) * unfurl;

    for (int side = -1; side <= 1; side += 2) {
      float fs = float(side);
      vec2 attach = basePos + tanDir * (side > 0 ? 0.018 * taper : 0.0);
      float leafLen = (0.068 + 0.022 * hash12(vec2(fi + fs, seed))) * uLeafSize * taper;
      float leafWid = leafLen * 0.31;

      float jitter = (hash12(vec2(fi * 3.1 + fs, seed + 2.7)) - 0.5) * 0.20;
      float angOff = fs * (0.62 + 0.18 * (1.0 - unfurl)) + jitter;
      float cO = cos(angOff);
      float sO = sin(angOff);
      // Leaf axis uAxis = rotate(tanDir, angOff), rotated vector without atan().
      vec2 uAx = vec2(tanDir.x * cO - tanDir.y * sO, tanDir.x * sO + tanDir.y * cO);
      vec2 dA = p - attach;
      vec2 q = vec2(dot(dA, uAx), dot(dA, vec2(-uAx.y, uAx.x)));
      if (q.x < -0.01 || q.x > leafLen + 0.02 || abs(q.y) > leafWid * 1.45 + 0.02) continue;

      float dL = sdLeaf(q, leafLen, leafWid, fs);
      float cov = 1.0 - smoothstep(-px * 1.1, px * 1.3, dL);
      if (cov > 0.002) {
        float uCoord = clamp(q.x / max(leafLen, 1e-4), 0.0, 1.0);
        float curveY = q.y - uCoord * uCoord * leafWid * 0.45 * fs;
        float upper = smoothstep(-leafWid * 0.4, leafWid * 0.45, curveY * fs);
        float vein = exp(-abs(curveY) / max(leafWid * 0.13, px)) * smoothstep(1.0, 0.15, uCoord);
        float rim = smoothstep(-leafWid * 0.42, 0.0, dL) * 0.48;
        vec3 leafCol = mix(uColorA, uColorB, 0.26 + 0.46 * uCoord + 0.26 * upper);
        leafCol = mix(leafCol, uAccent, clamp((vein * 0.42 + rim * 0.45) * (0.3 + 0.65 * uGlow), 0.0, 0.85));
        float outline = smoothstep(-px * 2.2, 0.0, dL) * 0.24;
        leafCol *= (1.0 - outline);
        acc = overPremul(acc, clamp(leafCol, 0.0, 1.0), cov);
      }
    }
  }

  vec2 tip = bezPos(a, b, c, grow);
  vec2 dTip = p - tip;
  if (dot(dTip, dTip) < 0.0025) {
    float tipGlow = exp(-dot(dTip, dTip) * 1100.0) * uGlow * smoothstep(0.02, 0.18, grow) * (1.0 - smoothstep(0.88, 1.0, grow) * 0.6);
    acc = overPremul(acc, uAccent, tipGlow * 0.72);
  }
  return acc;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float px = 1.0 / iResolution.y;

  float tLoop = fract(iTime / 8.0);
  float grow = uAnimate ? smoothstep(0.0, 0.50, tLoop) : uProgress;
  float endFade = uAnimate ? (1.0 - smoothstep(0.88, 1.0, tLoop)) : 1.0;

  vec4 acc = vec4(0.0);
  if (abs(p.x) <= 0.84 && p.y >= -0.56 && p.y <= 0.58) {
    float windT = uAnimate ? iTime * 1.5707963 : uProgress * 4.0;
    float swayAmt = uSway * 0.022 * smoothstep(-0.45, 0.45, p.y);
    vec2 pw = p - vec2(sin(windT + p.y * 4.2) * swayAmt, cos(windT * 0.7 + p.x * 3.5) * swayAmt * 0.35);

    int mainLeaves = int(clamp(round(5.0 * uDensity), 3.0, 7.0));
    int subLeaves = int(clamp(round(3.0 * uDensity), 2.0, 5.0));

    float gCenter = clamp(grow * 1.12, 0.0, 1.0);
    float gLeft = clamp((grow - 0.05) * 1.14, 0.0, 1.0);
    float gRight = clamp((grow - 0.09) * 1.16, 0.0, 1.0);

    if (pw.x < 0.08) {
      vec2 lA = vec2(-0.08, -0.48), lB = vec2(-0.36, -0.12), lC = vec2(-0.58, 0.28);
      acc = drawBranch(acc, pw, lA, lB, lC, gLeft, 0.011, 1.1, px, mainLeaves);
      acc = drawBranch(acc, pw, bezPos(lA, lB, lC, 0.34), vec2(-0.50, -0.26), vec2(-0.66, -0.04), childGrow(gLeft, 0.34), 0.0072, 2.3, px, subLeaves);
      acc = drawBranch(acc, pw, bezPos(lA, lB, lC, 0.62), vec2(-0.28, 0.22), vec2(-0.30, 0.43), childGrow(gLeft, 0.62), 0.0068, 3.7, px, subLeaves);
    }

    if (abs(pw.x) < 0.46) {
      vec2 cA = vec2(0.02, -0.50), cB = vec2(-0.12, 0.04), cC = vec2(0.14, 0.45);
      acc = drawBranch(acc, pw, cA, cB, cC, gCenter, 0.0125, 4.9, px, mainLeaves);
      acc = drawBranch(acc, pw, bezPos(cA, cB, cC, 0.42), vec2(0.16, -0.02), vec2(0.30, 0.18), childGrow(gCenter, 0.42), 0.0075, 5.4, px, subLeaves);
      acc = drawBranch(acc, pw, bezPos(cA, cB, cC, 0.68), vec2(-0.14, 0.28), vec2(-0.22, 0.45), childGrow(gCenter, 0.68), 0.0068, 6.2, px, subLeaves);
    }

    if (pw.x > -0.04) {
      vec2 rA = vec2(0.14, -0.48), rB = vec2(0.40, -0.10), rC = vec2(0.60, 0.28);
      acc = drawBranch(acc, pw, rA, rB, rC, gRight, 0.011, 7.8, px, mainLeaves);
      acc = drawBranch(acc, pw, bezPos(rA, rB, rC, 0.36), vec2(0.54, -0.20), vec2(0.66, 0.04), childGrow(gRight, 0.36), 0.0072, 8.5, px, subLeaves);
      acc = drawBranch(acc, pw, bezPos(rA, rB, rC, 0.64), vec2(0.30, 0.24), vec2(0.36, 0.44), childGrow(gRight, 0.64), 0.0068, 9.1, px, subLeaves);
    }

    acc *= endFade;
  }
  float bgA = clamp(uBackgroundAlpha, 0.0, 1.0);
  vec4 outPremul = vec4(acc.rgb + uBackground * bgA * (1.0 - acc.a), acc.a + bgA * (1.0 - acc.a));
  vec3 outRgb = outPremul.a > 1e-4 ? outPremul.rgb / outPremul.a : uBackground;
  fragColor = vec4(clamp(outRgb, 0.0, 1.0), clamp(outPremul.a, 0.0, 1.0));
}`,
  ),
  presets: [
    { name: "With background", values: { uBackgroundAlpha: 1 } },
    { name: "Autumn ivy", values: { uColorA: [0.48, 0.14, 0.08], uColorB: [0.92, 0.48, 0.16], uAccent: [1, 0.85, 0.45], uBackgroundAlpha: 1 } },
    { name: "Moonlit fern", values: { uColorA: [0.08, 0.24, 0.42], uColorB: [0.35, 0.78, 0.88], uAccent: [0.82, 0.96, 1], uGlow: 0.9, uBackgroundAlpha: 1 } },
    { name: "Still canopy", values: { uAnimate: false, uProgress: 0.95 } },
  ],
};

export const crystalCluster: ShaderEffect = {
  kind: "shader",
  id: "crystal-cluster",
  name: "Crystal cluster",
  description:
    "Radiating faceted ice-quartz and amethyst crystal spires emerging out of a frosted halo with crisp bevel ridges, specular shimmer and diamond tip glints.",
  category: "overlay",
  transparent: true,
  loop: 8,
  rest: 4.5,
  tags: ["overlay", "crystal", "amethyst", "gem", "quartz", "frost", "ice", "facet", "shimmer", "glow"],
  source: glsl(
    `// Crystal cluster: radiating faceted amethyst and ice-quartz spires with specular ridges and diamond glints.
uniform vec3 uColorA;           // @control color default=#7DD3FC label="Ice crystal base"
uniform vec3 uColorB;           // @control color default=#9333EA label="Amethyst tip"
uniform vec3 uHighlight;        // @control color default=#F5FAFF label="Facet specular"
uniform vec3 uBackground;       // @control color default=#0E1324 label="Background"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=0 label="Background opacity"
uniform float uScale;           // @control min=0.5 max=1.6 default=1 label="Cluster scale"
uniform float uShimmer;         // @control min=0 max=1.5 default=0.85 label="Facet shimmer"
uniform float uFrost;           // @control min=0 max=1 default=0.55 label="Frost aura"
uniform bool uAnimate;          // @control default=true label="Animate"
uniform float uProgress;        // @control min=0 max=1 default=0.85 label="Growth (when still)"`,
    ROTATE,
    `float sdCrystal(vec2 q, float w, float h, float apexH) {
  float bodyH = max(h - apexH, 0.002);
  float taperW = w * (0.82 + 0.18 * clamp(q.y / bodyH, 0.0, 1.0));
  float dSide = abs(q.x) - taperW;
  float dBot = -q.y;
  vec2 roofN = normalize(vec2(apexH, taperW));
  float dRoof = dot(vec2(abs(q.x), q.y - bodyH), roofN) - taperW * roofN.x;
  float dTop = q.y - h;
  return max(max(dSide, dBot), max(dRoof, dTop));
}

vec4 overPremul(vec4 acc, vec3 rgb, float a) {
  float k = clamp(a, 0.0, 1.0);
  return vec4(acc.rgb * (1.0 - k) + rgb * k, acc.a * (1.0 - k) + k);
}

vec4 drawSpire(
  vec4 acc,
  vec2 p,
  vec2 basePos,
  float angle,
  float wBase,
  float h,
  float grow,
  float tintBias,
  float lightPhase,
  float px
) {
  if (grow <= 0.03) return acc;
  float w = wBase * (0.35 + 0.65 * smoothstep(0.03, 0.35, grow));
  float curH = max(h * grow, w * 1.45);
  float apexH = min(curH * 0.36, w * 1.5);

  vec2 d = p - basePos;
  float maxR = curH + w * 1.6;
  if (abs(d.x) > maxR || abs(d.y) > maxR) return acc;

  vec2 q = rot(-angle) * d;
  if (q.y < -0.02 || q.y > curH + 0.02 || abs(q.x) > w * 1.3) return acc;

  float sd = sdCrystal(q, w, curH, apexH);
  float cov = 1.0 - smoothstep(-px * 1.2, px * 1.2, sd);
  if (cov <= 0.002) return acc;

  float bodyH = max(curH - apexH, 0.002);
  float u = clamp(q.y / max(curH, 1e-4), 0.0, 1.0);
  float taperW = w * (0.82 + 0.18 * clamp(q.y / bodyH, 0.0, 1.0));
  float xn = q.x / max(taperW, 1e-4);

  float ridgeL = -0.36;
  float ridgeR = 0.38;
  bool inCrown = q.y > bodyH - (1.0 - abs(xn)) * apexH * 0.18;

  float lightDir = sin(lightPhase + angle * 1.5);
  float facetShade;
  if (inCrown) {
    facetShade = xn < 0.04 ? (0.94 + 0.20 * lightDir) : (1.16 - 0.14 * lightDir);
  } else if (xn < ridgeL) {
    facetShade = 0.64 + 0.14 * lightDir;
  } else if (xn < ridgeR) {
    facetShade = 1.02 + 0.12 * lightDir;
  } else {
    facetShade = 0.80 - 0.18 * lightDir;
  }

  float purpleMix = clamp(smoothstep(0.16, 0.82, u) * tintBias, 0.0, 1.0);
  vec3 baseCol = mix(uColorA, uColorB, purpleMix);
  float innerGlow = (1.0 - smoothstep(0.0, 0.85, abs(xn))) * (0.25 + 0.40 * (1.0 - u));
  float striation = 0.96 + 0.04 * sin(q.y * 140.0 + xn * 6.0);
  vec3 col = baseCol * facetShade * striation + mix(uColorA, uHighlight, 0.5) * innerGlow * 0.40;

  float vRidge = min(abs(xn - ridgeL), abs(xn - ridgeR)) * taperW;
  float crownSeam = abs(q.y - (bodyH - (1.0 - abs(xn)) * apexH * 0.18));
  float edgeGlow = exp(-vRidge / max(px * 2.4, 0.0028)) * (inCrown ? 0.35 : 0.72)
                 + exp(-crownSeam / max(px * 2.5, 0.003)) * 0.78
                 + exp(-abs(sd) / max(px * 2.4, 0.003)) * 0.82;

  float band = exp(-pow((u - fract(lightPhase * 0.16 + tintBias * 0.4)) / 0.14, 2.0)) * uShimmer * 0.42;
  col += uHighlight * (edgeGlow * 0.56 + band * (inCrown ? 0.95 : 0.55));

  float crystalAlpha = cov * clamp(0.86 + 0.14 * edgeGlow, 0.0, 1.0);
  return overPremul(acc, clamp(col, 0.0, 1.0), crystalAlpha);
}

float starGlint(vec2 d, float sz) {
  float r = length(d);
  float c = exp(-r * r / max(sz * sz * 0.14, 1e-6));
  float ax = exp(-abs(d.x) / (sz * 0.09)) * exp(-abs(d.y) / sz);
  float ay = exp(-abs(d.y) / (sz * 0.09)) * exp(-abs(d.x) / sz);
  return c + 0.75 * (ax + ay);
}

vec4 addGlint(vec4 acc, vec2 p, vec2 gPos, float idx, float grow, float lightPhase) {
  vec2 rel = p - gPos;
  float sz = 0.055;
  if (abs(rel.x) > sz * 1.4 || abs(rel.y) > sz * 1.4) return acc;
  float tw = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(lightPhase * 2.0 + idx * 1.9), 2.0);
  float gl = starGlint(rel, sz * (0.65 + 0.35 * tw)) * tw * uShimmer * smoothstep(0.4, 0.85, grow);
  return overPremul(acc, uHighlight, clamp(gl * 0.9, 0.0, 1.0));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y / uScale;
  float px = 1.0 / (iResolution.y * uScale);

  float tLoop = fract(iTime / 8.0);
  float grow = uAnimate ? smoothstep(0.0, 0.36, tLoop) : uProgress;
  float endFade = uAnimate ? (1.0 - smoothstep(0.90, 1.0, tLoop)) : 1.0;
  float lightPhase = uAnimate ? iTime * 1.5707963 : uProgress * 6.2831853;

  vec2 root = vec2(0.0, -0.30);
  vec4 acc = vec4(0.0);

  if (uFrost > 0.01) {
    vec2 df = (p - (root + vec2(0.0, 0.14))) * vec2(0.85, 1.15);
    float rf = length(df);
    if (rf < 0.65) {
      float ang = atan(df.y, df.x);
      float rays = 0.6 + 0.4 * pow(abs(cos(ang * 6.0)), 3.0);
      float mist = exp(-rf * 4.2) * rays * uFrost * grow * 0.46;
      acc = overPremul(acc, mix(uColorA, uHighlight, 0.42), mist);
    }
  }

  acc = drawSpire(acc, p, root + vec2(-0.08, 0.02),  0.15, 0.082, 0.56, clamp(grow * 1.20, 0.0, 1.0), 1.05, lightPhase, px);
  acc = drawSpire(acc, p, root + vec2( 0.09, 0.01), -0.18, 0.092, 0.64, clamp((grow - 0.03) * 1.20, 0.0, 1.0), 1.20, lightPhase, px);
  acc = drawSpire(acc, p, root + vec2(-0.19, 0.00),  0.48, 0.072, 0.46, clamp((grow - 0.06) * 1.22, 0.0, 1.0), 0.85, lightPhase, px);
  acc = drawSpire(acc, p, root + vec2( 0.21, 0.00), -0.52, 0.070, 0.44, clamp((grow - 0.08) * 1.22, 0.0, 1.0), 0.80, lightPhase, px);

  acc = drawSpire(acc, p, root + vec2(-0.27, -0.02),  0.80, 0.058, 0.36, clamp((grow - 0.10) * 1.25, 0.0, 1.0), 0.50, lightPhase, px);
  acc = drawSpire(acc, p, root + vec2( 0.29, -0.02), -0.84, 0.056, 0.34, clamp((grow - 0.12) * 1.25, 0.0, 1.0), 0.46, lightPhase, px);
  acc = drawSpire(acc, p, root + vec2(-0.02, -0.02), -0.06, 0.068, 0.42, clamp((grow - 0.09) * 1.24, 0.0, 1.0), 0.90, lightPhase, px);

  acc = drawSpire(acc, p, root + vec2(-0.15, -0.04),  0.34, 0.050, 0.28, clamp((grow - 0.14) * 1.28, 0.0, 1.0), 0.32, lightPhase, px);
  acc = drawSpire(acc, p, root + vec2( 0.15, -0.04), -0.36, 0.052, 0.30, clamp((grow - 0.15) * 1.28, 0.0, 1.0), 0.36, lightPhase, px);
  acc = drawSpire(acc, p, root + vec2(-0.32, -0.04),  1.06, 0.044, 0.24, clamp((grow - 0.17) * 1.32, 0.0, 1.0), 0.22, lightPhase, px);
  acc = drawSpire(acc, p, root + vec2( 0.33, -0.04), -1.08, 0.044, 0.23, clamp((grow - 0.18) * 1.32, 0.0, 1.0), 0.22, lightPhase, px);

  if (uShimmer > 0.01 && grow > 0.4) {
    acc = addGlint(acc, p, root + vec2( 0.09, 0.01) + rot(-0.18) * vec2(0.0, 0.62 * grow), 0.0, grow, lightPhase);
    acc = addGlint(acc, p, root + vec2(-0.08, 0.02) + rot( 0.15) * vec2(0.0, 0.54 * grow), 1.0, grow, lightPhase);
    acc = addGlint(acc, p, root + vec2(-0.19, 0.00) + rot( 0.48) * vec2(0.0, 0.44 * grow), 2.0, grow, lightPhase);
    acc = addGlint(acc, p, root + vec2( 0.21, 0.00) + rot(-0.52) * vec2(0.0, 0.42 * grow), 3.0, grow, lightPhase);
  }

  acc *= endFade;
  float bgA = clamp(uBackgroundAlpha, 0.0, 1.0);
  vec4 outPremul = vec4(acc.rgb + uBackground * bgA * (1.0 - acc.a), acc.a + bgA * (1.0 - acc.a));
  vec3 outRgb = outPremul.a > 1e-4 ? outPremul.rgb / outPremul.a : uBackground;
  fragColor = vec4(clamp(outRgb, 0.0, 1.0), clamp(outPremul.a, 0.0, 1.0));
}`,
  ),
  presets: [
    { name: "With background", values: { uBackgroundAlpha: 1 } },
    { name: "Emerald quartz", values: { uColorA: [0.37, 0.92, 0.83], uColorB: [0.06, 0.72, 0.51], uBackgroundAlpha: 1 } },
    { name: "Solar citrine", values: { uColorA: [0.99, 0.9, 0.54], uColorB: [0.92, 0.35, 0.05], uBackgroundAlpha: 1 } },
    { name: "Still cluster", values: { uAnimate: false, uProgress: 0.9 } },
  ],
};

export const overlayEffects: ShaderEffect[] = [
  rainOnGlass,
  snowfall,
  lensFlare,
  vignetteGrain,
  scanlineSweep,
  spotlight,
  embers,
  shineSweep,
  glareSweep,
  frostCreep,
  pixelSpeckles,
  neonSquareDrift,
  searchlightBeam,
  vineGrowth,
  crystalCluster,
];
