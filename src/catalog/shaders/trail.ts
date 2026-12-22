import { FBM, glsl, HASH, NOISE, PATH } from "../glsl.js";
import type { ShaderEffect } from "../types.js";

/*
 * These follow `iTrail`, the built-in the wrapper declares: where the pointer
 * has just been, newest first (xy pixels, z the `iTime` of the point, w 1 for
 * a point, 0 for an empty slot), about one point a frame. Thumbnails and
 * recordings have no pointer, so while the canvas is not hovered (or nothing
 * has moved over it yet) each one, with its `uDemo` control on, makes up a
 * trail of its own along a smooth looping path, or along `uPath` when one is
 * set (round a closed path, back and forth along an open one), so a recording
 * can trace a route, a logo's outline or handwritten words.
 */

/**
 * `trailPoint(i, demo)`: trail point `i`, newest first, as (x, y, time, 1),
 * or zeros for an empty slot. With the demo on and the pointer not over the
 * canvas (or no trail yet), the points are a looping path taken at `iTime`
 * and then every `dt` seconds back, on a grid of times so they stay put
 * between frames like real points do; the drawing code is the same for both.
 * `speed` is how fast the demo goes round. `TRAIL_POINTS` is the size of
 * `iTrail` (32 points, at most one every 1/30 s: about a second of path).
 * With `walk`, also the cheaper ways through the trail of {@link trailWalk}.
 */
function trailHelper(dt: number, speed: number, walk = false): string {
  return `
uniform sampler2D uPath; // @control path default="" label="Path when idle"
uniform float uUnit;     // @control min=0 max=16384 default=0 label="Size unit (px, 0 = frame height)"
${PATH}
const int TRAIL_POINTS = 32;
// The length the trail's sizes are shares of: uUnit px when set (a paint brush's scale), else the frame's height.
float trailUnit() {
  return uUnit > 0.0 ? uUnit : iResolution.y;
}
// The demo's way at time t: along uPath when one is set, at an even pace (round a closed path, back and forth
// along an open one), else a looping curve.
vec2 demoPath(float t) {
  float s = t * ${speed.toFixed(3)};
  float len = pathLength(uPath);
  if (len > 0.0) {
    float lap = s / 6.2831853;
    bool closed = length(pathAt(uPath, 0.0).xy - pathAt(uPath, len).xy) < 2.0;
    return pathAt(uPath, closed ? fract(lap) * len : (0.5 - 0.5 * cos(3.1415927 * lap)) * len).xy;
  }
  vec2 q = vec2(0.34 * sin(s) + 0.05 * sin(s * 2.3 + 1.0), 0.27 * sin(s * 2.0 + 0.4) + 0.04 * cos(s * 3.1));
  return iResolution.xy * (0.5 + q);
}
// Whether a and b are either side of a jump (the pointer left and came back elsewhere), not one stroke.
bool trailJump(vec4 a, vec4 b) {
  return a.z - b.z > 0.25 && length(a.xy - b.xy) > 0.03 * trailUnit();
}
vec4 trailPoint(int i, bool demo) {
  if (!demo || (iTrail[0].w > 0.5 && iPointer.z > 0.0)) return iTrail[i];
  const float dt = ${dt.toFixed(5)};
  float t = i == 0 ? iTime : (floor(iTime / dt) + 1.0 - float(i)) * dt;
  return vec4(demoPath(t), t, 1.0);
}${walk ? `\n${trailWalk(dt, speed)}` : ""}`.trim();
}

/**
 * For walking the whole trail each pixel, cheaply: `trailLive(demo)` once,
 * then `trailAt(i, live)` gives what `trailPoint(i, demo)` does; or, going
 * through the points in order, `trailFrom(i, live)` once and `trailNext(live)`
 * for points i, i + 1, …, which steps the demo path's sines and cosines on
 * by a fixed turn instead of working each one out again.
 */
function trailWalk(dt: number, speed: number): string {
  // The demo path's four phases, as multiples of s, and how far each turns back per point.
  const rates = [1, 2.3, 2, 3.1];
  const turn = rates.map((r) => r * dt * speed);
  const vec = (f: (x: number) => number) => `vec4(${turn.map((x) => f(x).toFixed(8)).join(", ")})`;
  return `
bool trailLive(bool demo) {
  return !demo || (iTrail[0].w > 0.5 && iPointer.z > 0.0);
}
vec4 trailAt(int i, bool live) {
  if (live) return iTrail[i];
  const float dt = ${dt.toFixed(5)};
  float t = i == 0 ? iTime : (floor(iTime / dt) + 1.0 - float(i)) * dt;
  return vec4(demoPath(t), t, 1.0);
}
int gWalkI;
bool gWalkPath;
float gWalkBase;
vec4 gWalkCos;
vec4 gWalkSin;
// Starts a walk at point i (1 or more).
void trailFrom(int i, bool live) {
  gWalkI = i;
  if (live) return;
  const float dt = ${dt.toFixed(5)};
  gWalkBase = floor(iTime / dt) + 1.0;
  gWalkPath = pathLength(uPath) > 0.0;
  float s = (gWalkBase - float(i)) * dt * ${speed.toFixed(3)};
  vec4 phase = vec4(s, s * 2.3 + 1.0, s * 2.0 + 0.4, s * 3.1);
  gWalkCos = cos(phase);
  gWalkSin = sin(phase);
}
// The walk's next point: as trailAt(i, live) for i = the start, then one more each call.
vec4 trailNext(bool live) {
  int i = gWalkI;
  gWalkI++;
  if (live) return iTrail[min(i, TRAIL_POINTS - 1)];
  const float dt = ${dt.toFixed(5)};
  if (gWalkPath) return vec4(demoPath((gWalkBase - float(i)) * dt), (gWalkBase - float(i)) * dt, 1.0);
  vec2 q = vec2(0.34 * gWalkSin.x + 0.05 * gWalkSin.y, 0.27 * gWalkSin.z + 0.04 * gWalkCos.w);
  vec4 point = vec4(iResolution.xy * (0.5 + q), (gWalkBase - float(i)) * dt, 1.0);
  const vec4 turnCos = ${vec(Math.cos)};
  const vec4 turnSin = ${vec(Math.sin)};
  vec4 c = gWalkCos * turnCos + gWalkSin * turnSin;
  gWalkSin = gWalkSin * turnCos - gWalkCos * turnSin;
  gWalkCos = c;
  return point;
}`.trim();
}

/** `segment(p, a, b)`: distance from p to the segment ab (x) and how far along it the nearest point is, 0–1 (y). */
const SEGMENT = `
vec2 segment(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-10), 0.0, 1.0);
  return vec2(length(p - a - ab * t), t);
}`.trim();

/** `catmull(p0, p1, p2, p3, t)`: the Catmull-Rom spline from p1 to p2. */
const CATMULL = `
vec2 catmull(vec2 p0, vec2 p1, vec2 p2, vec2 p3, float t) {
  float t2 = t * t;
  float t3 = t2 * t;
  return 0.5 * (2.0 * p1 + (p2 - p0) * t + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 + (3.0 * p1 - p0 - 3.0 * p2 + p3) * t3);
}`.trim();

/**
 * `trailBoxDist(p, p0, p1, p2, p3, scale)`: at most the distance from p to the
 * Catmull-Rom spline from p1 to p2 (and to any chords between points on it),
 * all scaled by `scale`: the distance to the box round its Bezier control
 * points, which hold the whole curve.
 */
const CATMULL_BOX = `
float trailBoxDist(vec2 p, vec2 p0, vec2 p1, vec2 p2, vec2 p3, float scale) {
  vec2 c1 = p1 + (p2 - p0) / 6.0;
  vec2 c2 = p2 - (p3 - p1) / 6.0;
  vec2 lo = min(min(p1, p2), min(c1, c2)) * scale;
  vec2 hi = max(max(p1, p2), max(c1, c2)) * scale;
  return length(max(max(lo - p, p - hi), 0.0));
}`.trim();

/** `glow(c)`: light as a colour over whatever is behind it (alpha is its brightest channel). */
const GLOW = `
vec4 glow(vec3 c) {
  c = 1.0 - exp(-max(c, 0.0));
  float a = max(c.r, max(c.g, c.b));
  return vec4(c / max(a, 1e-4), a);
}`.trim();

export const cometTrail: ShaderEffect = {
  kind: "shader",
  id: "comet-trail",
  name: "Comet trail",
  description: "A bright comet head on the pointer with a glowing tail that tapers and fades through where it has just been, shading from head to tail colour.",
  category: "path",
  tags: ["trail", "interactive", "hover", "cursor", "overlay", "glow", "comet", "path"],
  transparent: true,
  source: glsl(
    `// Comet trail: a glowing head on the newest trail point and a tail along the rest, thinning and fading with age.
uniform vec3 uHead;       // @control color default=#FFF1C9 label="Head colour"
uniform vec3 uTail;       // @control color default=#5B7CFF label="Tail colour"
uniform float uWidth;     // @control min=0.002 max=0.06 default=0.016 label="Tail width"
uniform float uHeadSize;  // @control min=0 max=0.08 default=0.02 label="Head size"
uniform float uGlow;      // @control min=0 max=3 default=1.2 label="Glow"
uniform float uLife;      // @control min=0.1 max=3 default=1 label="Fade time"
uniform float uIntensity; // @control min=0.2 max=3 default=1.2 label="Intensity"
uniform bool uDemo;       // @control default=true label="Demo when idle"`,
    trailHelper(1 / 30, 1.6),
    SEGMENT,
    GLOW,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / trailUnit();
  vec2 p = fragCoord * px;
  vec4 a = trailPoint(0, uDemo);
  if (a.w < 0.5) {
    fragColor = vec4(0.0);
    return;
  }
  vec2 head = a.xy * px;
  float core = 0.0;
  float halo = 0.0;
  float bestU = 0.0;
  float bestLight = -1.0;
  for (int k = 0; k < TRAIL_POINTS - 1; k++) {
    vec4 b = trailPoint(k + 1, uDemo);
    if (b.w < 0.5 || trailJump(a, b)) break;
    vec2 s = segment(p, a.xy * px, b.xy * px);
    float u = (float(k) + s.y) / float(TRAIL_POINTS - 1);
    float age = iTime - mix(a.z, b.z, s.y);
    float fade = (1.0 - u) * clamp(1.0 - age / uLife, 0.0, 1.0);
    // Thinner towards the tail, and as it fades.
    float w = uWidth * mix(1.0, 0.12, u) * sqrt(fade);
    float sd = s.x - w;
    float c = (1.0 - smoothstep(-px, px, sd)) * fade;
    float g = exp(-max(sd, 0.0) / (uWidth * 1.4 + px)) * fade * fade * uGlow * 0.6;
    core = max(core, c);
    halo = max(halo, g);
    if (c + g > bestLight) {
      bestLight = c + g;
      bestU = u;
    }
    a = b;
  }
  vec3 tint = mix(uHead, uTail, smoothstep(0.0, 0.75, bestU));
  vec3 col = tint * halo + mix(tint, vec3(1.0), 0.45) * core * 1.5;
  // The head: a white-hot core in a halo of its colour, fading once the pointer rests.
  vec4 h0 = trailPoint(0, uDemo);
  float headFade = clamp(1.0 - (iTime - h0.z) / (uLife * 2.0), 0.0, 1.0);
  float r = length(p - head);
  float sz = max(uHeadSize, px);
  col += vec3(1.0, 0.98, 0.94) * exp(-r * r / (sz * sz * 0.35)) * 2.5 * headFade;
  col += uHead * (sz / (r + sz)) * exp(-r / (sz * 8.0)) * uGlow * headFade;
  fragColor = glow(col * uIntensity);
}`,
  ),
  presets: [
    { name: "Fireball", values: { uHead: [1, 0.93, 0.6], uTail: [1, 0.25, 0.05], uWidth: 0.024, uGlow: 1.8 } },
    { name: "Ice", values: { uHead: [0.9, 0.98, 1], uTail: [0.3, 0.85, 1], uWidth: 0.01, uLife: 1.2 } },
    { name: "Laser", values: { uHead: [1, 0.6, 0.9], uTail: [0.9, 0.1, 0.6], uWidth: 0.005, uHeadSize: 0.008, uGlow: 2.2 } },
  ],
};

export const ribbonTrail: ShaderEffect = {
  kind: "shader",
  id: "ribbon-trail",
  name: "Ribbon trail",
  description: "A shiny two-tone ribbon flowing smoothly after the pointer, twisting over to show its other side as it goes.",
  category: "path",
  tags: ["trail", "interactive", "hover", "cursor", "overlay", "ribbon", "spline", "path"],
  transparent: true,
  source: glsl(
    `// Ribbon trail: a Catmull-Rom ribbon through the trail points; its width swells and pinches to fake a twist.
uniform vec3 uColorA;     // @control color default=#FF4F9A label="Front"
uniform vec3 uColorB;     // @control color default=#4F6BFF label="Back"
uniform float uWidth;     // @control min=0.01 max=0.12 default=0.055 label="Width"
uniform float uTwist;     // @control min=0 max=40 default=14 label="Twist"
uniform float uSpin;      // @control min=0 max=10 default=2 label="Spin"
uniform float uShine;     // @control min=0 max=1 default=0.7 label="Shine"
uniform float uLife;      // @control min=0.1 max=3 default=1.1 label="Fade time"
uniform bool uDemo;       // @control default=true label="Demo when idle"`,
    trailHelper(1 / 30, 1.5, true),
    SEGMENT,
    CATMULL,
    CATMULL_BOX,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / trailUnit();
  vec2 p = fragCoord * px;
  bool live = trailLive(uDemo);
  vec4 a = trailAt(0, live);
  vec4 b = trailAt(1, live);
  if (a.w < 0.5 || b.w < 0.5) {
    fragColor = vec4(0.0);
    return;
  }
  vec2 prev = 2.0 * a.xy - b.xy;
  float best = 1e9;
  float bestU = 0.0;
  float bestFace = 1.0;
  float bestV = 0.0;
  float bestFade = 0.0;
  trailFrom(2, live);
  for (int k = 0; k < TRAIL_POINTS - 1; k++) {
    if (b.w < 0.5 || trailJump(a, b)) break;
    // The point after b: read once, it is the next segment's b.
    vec4 c = k + 2 < TRAIL_POINTS ? trailNext(live) : vec4(0.0);
    vec2 next = c.w > 0.5 && !trailJump(b, c) ? c.xy : 2.0 * b.xy - a.xy;
    vec2 lo = min(min(prev, a.xy), min(b.xy, next)) * px - uWidth - 2.0 * px;
    vec2 hi = max(max(prev, a.xy), max(b.xy, next)) * px + uWidth + 2.0 * px;
    // The ribbon is at most half its width either side of the spline: further off than that, a segment cannot be nearer.
    if (all(greaterThan(p, lo)) && all(lessThan(p, hi)) && trailBoxDist(p, prev, a.xy, b.xy, next, px) - uWidth * 0.5 < best) {
      vec2 q0 = a.xy * px;
      for (int j = 1; j <= 4; j++) {
        float t1 = float(j) / 4.0;
        vec2 q1 = catmull(prev, a.xy, b.xy, next, t1) * px;
        vec2 s = segment(p, q0, q1);
        float tt = (float(j - 1) + s.y) / 4.0;
        float u = (float(k) + tt) / float(TRAIL_POINTS - 1);
        float when = mix(a.z, b.z, tt);
        float fade = clamp(1.0 - (iTime - when) / uLife, 0.0, 1.0);
        // The twist travels with the ribbon: its phase is fixed to when each part was laid.
        float face = cos(when * uTwist + iTime * uSpin);
        float w = uWidth * 0.5 * mix(1.0, 0.15, u) * (0.12 + 0.88 * abs(face)) * sqrt(fade);
        float sd = s.x - w;
        if (sd < best) {
          best = sd;
          bestU = u;
          bestFace = face;
          bestV = s.x / max(w, 1e-5);
          bestFade = fade;
        }
        q0 = q1;
      }
    }
    prev = a.xy;
    a = b;
    b = c;
  }
  float cover = (1.0 - smoothstep(-px, px, best)) * smoothstep(0.0, 0.15, bestFade);
  if (cover <= 0.0) {
    fragColor = vec4(0.0);
    return;
  }
  // Front and back in their own colours, each darkening along the ribbon.
  vec3 base = bestFace >= 0.0 ? uColorA : uColorB;
  vec3 other = bestFace >= 0.0 ? uColorB : uColorA;
  base = mix(base, mix(base, other, 0.35) * 0.75, bestU);
  float lit = 0.45 + 0.55 * abs(bestFace);
  vec3 col = base * lit * (1.0 - 0.3 * bestV * bestV);
  // A sheen across the face, brightest where it faces us.
  float spec = uShine * pow(abs(bestFace), 6.0) * exp(-pow((bestV - 0.25) * 2.5, 2.0));
  col = mix(col, vec3(1.0), clamp(spec, 0.0, 1.0));
  fragColor = vec4(col, cover);
}`,
  ),
  presets: [
    { name: "Gold and silver", values: { uColorA: [1, 0.78, 0.25], uColorB: [0.8, 0.83, 0.88], uShine: 1 } },
    { name: "Silk", values: { uColorA: [0.95, 0.3, 0.35], uColorB: [0.55, 0.08, 0.15], uTwist: 6, uSpin: 0.5, uShine: 0.4, uWidth: 0.06 } },
  ],
};

export const sparkleTrail: ShaderEffect = {
  kind: "shader",
  id: "sparkle-trail",
  name: "Sparkle trail",
  description: "Twinkling sparkles and four-point stars shed along the pointer's path, each drifting down a little as it fades out.",
  category: "path",
  tags: ["trail", "interactive", "hover", "cursor", "overlay", "sparkle", "magic", "particles", "path"],
  transparent: true,
  source: glsl(
    `// Sparkle trail: stars shed at each trail point, twinkling and drifting down as they fade.
uniform vec3 uColorA;     // @control color default=#FFE27A label="Colour 1"
uniform vec3 uColorB;     // @control color default=#9AD9FF label="Colour 2"
uniform int uCount;       // @control min=1 max=4 default=2 label="Sparkles per point"
uniform float uSize;      // @control min=0.005 max=0.06 default=0.022 label="Size"
uniform float uSpread;    // @control min=0 max=0.1 default=0.025 label="Spread"
uniform float uFall;      // @control min=0 max=0.5 default=0.1 label="Drift down"
uniform float uLife;      // @control min=0.2 max=2 default=1 label="Lifetime"
uniform float uTwinkle;   // @control min=0 max=1 default=0.7 label="Twinkle"
uniform float uIntensity; // @control min=0.2 max=3 default=1.2 label="Intensity"
uniform bool uDemo;       // @control default=true label="Demo when idle"`,
    HASH,
    trailHelper(1 / 40, 1.4, true),
    GLOW,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / trailUnit();
  vec2 p = fragCoord * px;
  vec3 col = vec3(0.0);
  bool live = trailLive(uDemo);
  // How far a sparkle's light reaches from where it is (twice its largest size), and its sideways sway.
  float reach = 2.5 * uSize + px;
  float side = uSpread + 0.012 + reach;
  // Point 0 is still moving with the pointer, so sparkles come from the settled points after it.
  trailFrom(1, live);
  for (int k = 1; k < TRAIL_POINTS; k++) {
    vec4 q = trailNext(live);
    if (q.w < 0.5) break;
    float age = iTime - q.z;
    if (age < 0.0 || age > uLife) continue;
    // Skip points none of whose sparkles (spread, swaying and drifting down) can reach this pixel.
    vec2 rel = p - q.xy * px;
    float fall = uFall * age * (0.4 + 0.6 * age);
    if (abs(rel.x) > side || rel.y > uSpread + reach || rel.y < -uSpread - fall - reach) continue;
    float life = age / uLife;
    // Points drop off the end of the trail: fade those about to go.
    float keep = 1.0 - smoothstep(float(TRAIL_POINTS) - 6.0, float(TRAIL_POINTS) - 1.0, float(k));
    float env = smoothstep(0.0, 0.08, life) * (1.0 - life) * (1.0 - life) * keep;
    for (int j = 0; j < 4; j++) {
      if (j >= uCount) break;
      vec2 h = hash22(vec2(q.z * 61.37 + float(j) * 7.13, float(j) + 0.5));
      float h3 = hash12(h * 37.1 + q.z);
      vec2 pos = q.xy * px + (h - 0.5) * 2.0 * uSpread;
      pos += vec2(0.012 * sin(age * 3.0 + h.x * 6.28318), -uFall * age * (0.4 + 0.6 * age));
      float s = uSize * (0.45 + 0.8 * h3);
      vec2 d = pos - p;
      if (dot(d, d) > s * s * 4.0) continue;
      // Turn some of them a little.
      float an = (h.y - 0.5) * 0.9;
      d = mat2(cos(an), sin(an), -sin(an), cos(an)) * d;
      float tw = mix(1.0, 0.35 + 0.65 * (0.5 + 0.5 * sin(age * (12.0 + 12.0 * h.y) + h.x * 6.28318)), uTwinkle);
      float rays = exp(-abs(d.x) / (s * 0.05)) * exp(-abs(d.y) / (s * 0.45));
      rays += exp(-abs(d.y) / (s * 0.05)) * exp(-abs(d.x) / (s * 0.45));
      float core = exp(-dot(d, d) / (s * s * 0.02));
      vec3 tint = h3 < 0.5 ? uColorA : uColorB;
      col += (tint * (rays * 0.9 + core * 0.6) + vec3(1.0) * core) * env * tw;
    }
  }
  fragColor = glow(col * uIntensity);
}`,
  ),
  presets: [
    { name: "Fairy dust", values: { uColorA: [1, 0.6, 0.95], uColorB: [0.7, 0.6, 1], uCount: 3, uSize: 0.015, uSpread: 0.04 } },
    { name: "Gold glitter", values: { uColorA: [1, 0.82, 0.35], uColorB: [1, 0.95, 0.75], uCount: 4, uSize: 0.012, uFall: 0.25, uTwinkle: 1 } },
  ],
};

export const pixeratePaint: ShaderEffect = {
  kind: "shader",
  id: "pixerate-paint",
  name: "Pixerate paint",
  description:
    "A glossy, bristle-streaked neon paint stroke along the pointer's path, two-toned and twisting, solid at its head and breaking apart towards its tail into glowing square pixels that scatter, drift and twinkle.",
  category: "path",
  tags: ["trail", "interactive", "hover", "cursor", "overlay", "glow", "neon", "paint", "brush", "pixel", "particles", "path"],
  transparent: true,
  source: glsl(
    `// Pixerate paint: a neon paint stroke through the trail points (bristle strands along it, two colours twisting across
// it, glossy streaks and wavy edges) that, over the last uBreak of its length, turns blocky, comes
// apart cell by cell and sheds glowing squares. The squares live on two grids (small and large) that drift slowly, so
// a square is a grid cell lit by how near the broken part of the ribbon it is; each cell fades in and out on a cycle of
// its own. Everything is seeded by where cells are, never by when trail points were laid, so a painted stroke (whose
// point times move on every frame) keeps its pixels.
uniform vec3 uColorA;     // @control color default=#FF2BC7 label="Ribbon colour"
uniform vec3 uColorB;     // @control color default=#8040FF label="Pixel colour"
uniform float uWidth;     // @control min=0.004 max=0.3 default=0.03 label="Width"
uniform float uPixel;     // @control min=0.2 max=2 default=0.85 label="Pixel size (x width)"
uniform float uBreak;     // @control min=0 max=1 default=0.55 label="Break-up"
uniform float uScatter;   // @control min=0 max=8 default=3.5 label="Scatter (x width)"
uniform float uDensity;   // @control min=0 max=1 default=0.4 label="Pixel density"
uniform float uDrift;     // @control min=0 max=3 default=0.6 label="Drift"
uniform float uTexture;   // @control min=0 max=1 default=1 label="Paint texture"
uniform float uGlow;      // @control min=0 max=3 default=1.2 label="Glow"
uniform float uLife;      // @control min=0.1 max=3 default=1.2 label="Fade time"
uniform float uIntensity; // @control min=0.2 max=3 default=1 label="Intensity"
uniform bool uDemo;       // @control default=true label="Demo when idle"`,
    HASH,
    NOISE,
    trailHelper(1 / 40, 1.4, true),
    SEGMENT,
    GLOW,
    `// How broken the ribbon is at u (0 at the head, 1 at the tail): 0 before the break-up starts, 1 at the very end.
float brokenAt(float u) {
  return clamp((u - (1.0 - uBreak)) / max(uBreak, 1e-3), 0.0, 1.0);
}
// How much of this pixel is solid ribbon or square (opaque even on light paper; only their glow is see-through).
float gSolid;
// A square of a grid of cells g wide: the cell's centre c (its index ci), how far it is from the trail (d) and how
// far along (u). Light from its square, if the cell has one this cycle.
vec3 pixelCell(vec2 p, vec2 c, vec2 ci, float g, float d, float u, float wr, float px) {
  float e = brokenAt(u);
  if (e <= 0.0) return vec3(0.0);
  // Further into the break-up, squares are found further off the ribbon.
  float reach = wr + uScatter * uWidth * e + 1e-5;
  float near = 1.0 - smoothstep(0.25 * reach, reach, d - wr * 0.5);
  float chance = uDensity * sqrt(e) * near;
  if (chance <= 0.0) return vec3(0.0);
  // Each cell fades in and out on a cycle of its own; a new cycle draws it again.
  float phase = iTime * uDrift * 0.5 + hash12(ci * 0.731 + 3.1);
  float cycle = floor(phase);
  vec2 h = hash22(ci * 1.37 + cycle * 11.7);
  if (h.x >= chance) return vec3(0.0);
  float env = uDrift > 0.0 ? sin(3.1415927 * fract(phase)) : 1.0;
  // Smaller and dimmer further out.
  float s = g * mix(0.24, 0.4, h.y) * mix(1.0, 0.6, clamp(d / reach, 0.0, 1.0));
  vec2 jitter = (hash22(ci * 0.917 + cycle * 5.3 + 7.0) - 0.5) * max(g * 0.7 - 2.0 * s, 0.0);
  vec2 q = abs(p - c - jitter);
  float sq = max(q.x, q.y) - s;
  float body = 1.0 - smoothstep(-px, px, sq);
  // A soft glow round the square, kept inside its cell.
  vec2 r = abs(p - c);
  float halo = exp(-max(sq, 0.0) / (s * 0.5 + px)) * smoothstep(0.5 * g, 0.36 * g, max(r.x, r.y));
  float pick = hash12(h * 17.3 + 1.0);
  vec3 tint = pick < 0.45 ? uColorA : pick < 0.8 ? uColorB : mix(mix(uColorA, uColorB, 0.5), vec3(1.0), 0.3);
  float dim = mix(1.0, 0.45, clamp(d / reach, 0.0, 1.0)) * env;
  gSolid = max(gSolid, body * dim);
  return (mix(tint, vec3(1.0), 0.18) * body * 1.8 + tint * halo * uGlow) * dim;
}
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / trailUnit();
  vec2 p = fragCoord * px;
  bool live = trailLive(uDemo);
  vec4 a = trailAt(0, live);
  if (a.w < 0.5) {
    fragColor = vec4(0.0);
    return;
  }
  gSolid = 0.0;
  // The ribbon's cells (still) and the small and large squares' cells (drifting up and a little sideways).
  float g1 = max(uWidth * uPixel, 2.0 * px);
  float g2 = g1 * 2.2;
  float t = iTime * uDrift;
  vec2 o1 = vec2(0.25, 1.0) * t * g1 * 0.5;
  vec2 o2 = vec2(0.35, 1.0) * t * g2 * 0.3;
  vec2 csi = floor(p / g1);
  vec2 cs = (csi + 0.5) * g1;
  vec2 c1i = floor((p - o1) / g1);
  vec2 c1 = (c1i + 0.5) * g1 + o1;
  vec2 c2i = floor((p - o2) / g2);
  vec2 c2 = (c2i + 0.5) * g2 + o2;
  // Nearest point of the trail to this pixel and to each cell's centre: distance (x) and how far along (y).
  vec2 nP = vec2(1e9, 0.0);
  vec2 nS = vec2(1e9, 0.0);
  vec2 n1 = vec2(1e9, 0.0);
  vec2 n2 = vec2(1e9, 0.0);
  float fadeP = 1.0;
  // For the nearest point: which side of the stroke this pixel is on, and how far along the stroke (from the head) it is.
  float sideP = 1.0;
  float perpP = 0.0;
  float arcP = 0.0;
  float run = 0.0;
  float reach = uWidth * (1.6 + uScatter) + g2 + 2.0 * px;
  trailFrom(1, live);
  for (int k = 0; k < TRAIL_POINTS - 1; k++) {
    vec4 b = trailNext(live);
    if (b.w < 0.5 || trailJump(a, b)) break;
    vec2 pa = a.xy * px;
    vec2 pb = b.xy * px;
    vec2 lo = min(pa, pb) - reach;
    vec2 hi = max(pa, pb) + reach;
    if (all(greaterThan(p, lo)) && all(lessThan(p, hi))) {
      float u0 = float(k) / float(TRAIL_POINTS - 1);
      float du = 1.0 / float(TRAIL_POINTS - 1);
      vec2 s = segment(p, pa, pb);
      if (s.x < nP.x) {
        nP = vec2(s.x, u0 + s.y * du);
        vec2 ab = pb - pa;
        // Signed distance across the segment's line: smooth round the stroke's ends, where the side changes.
        perpP = (ab.x * (p.y - pa.y) - ab.y * (p.x - pa.x)) / max(length(ab), 1e-6);
        sideP = perpP >= 0.0 ? 1.0 : -1.0;
        arcP = run + s.y * length(ab);
        // A trail left still fades with age (a painted stroke's points are never old enough to).
        fadeP = clamp(2.0 * (1.0 - (iTime - mix(a.z, b.z, s.y)) / uLife), 0.0, 1.0);
      }
      s = segment(cs, pa, pb);
      if (s.x < nS.x) nS = vec2(s.x, u0 + s.y * du);
      s = segment(c1, pa, pb);
      if (s.x < n1.x) n1 = vec2(s.x, u0 + s.y * du);
      s = segment(c2, pa, pb);
      if (s.x < n2.x) n2 = vec2(s.x, u0 + s.y * du);
    }
    run += length(b.xy - a.xy) * px;
    a = b;
  }
  if (nP.x > reach) {
    fragColor = vec4(0.0);
    return;
  }
  // The ribbon: smooth before the break-up, then made of its cells, fewer of them the more broken it is.
  float taper = mix(1.0, 0.7, nP.y);
  // Along the stroke in widths, from where it began (which stays put while it grows), and its edges wavering a little,
  // each side on its own.
  float along = (run - arcP) / max(uWidth, 1e-5);
  float edge = 1.0 + 0.16 * uTexture * (vnoise(vec2(along * 0.45, sideP * 7.0 + 11.0)) - 0.5) * 2.0;
  float wr = uWidth * taper * fadeP * edge;
  float smoothCover = 1.0 - smoothstep(-px, px, nP.x - wr);
  float eS = brokenAt(nS.y);
  vec2 cq = abs(p - cs);
  float inCell = 1.0 - smoothstep(-px, px, max(cq.x, cq.y) - g1 * 0.44);
  float kept = step(eS * 1.15, hash12(csi * 1.13 + 41.0));
  float blockCover = step(nS.x, uWidth * mix(1.0, 0.7, nS.y) * fadeP) * inCell * kept;
  float eP = brokenAt(nP.y);
  float cover = mix(smoothCover, blockCover, smoothstep(0.0, 0.12, eP));
  // Across the stroke, -1 to 1. The paint: the ribbon colour on one side and the pixel colour on the other, their border
  // twisting along the stroke; bristle strands along it, darker grooves between them; glossy streaks and a lit rim.
  float v = clamp(perpP / max(wr, 1e-5), -1.0, 1.0);
  float mid = 1.0 - clamp(nP.x / max(wr, 1e-5), 0.0, 1.0);
  vec3 tint = mix(uColorA, uColorB, smoothstep(0.3, 1.0, nP.y));
  float strands = vnoise(vec2(v * 4.0 + 3.0, along * 0.1));
  float bristles = vnoise(vec2(v * 19.0 + 7.0, along * 0.3 + 0.5 * strands));
  float fine = vnoise(vec2(v * 32.0 + 1.0, along * 0.5));
  float twist = 0.5 * sin(along * 0.08 + 1.3) + 0.8 * (strands - 0.5);
  // The paint as it is, not as light: mostly the ribbon colour, the pixel colour along one side, deeper in the grooves between strands and towards the edges.
  vec3 paint = mix(uColorB, tint, smoothstep(-0.25, 0.25, v + 0.4 - twist * 0.6));
  float groove = smoothstep(0.15, 0.75, bristles) * 0.75 + 0.25 * fine;
  paint *= mix(0.62, 1.05, groove) * mix(0.85, 1.0, sqrt(max(mid, 0.0)));
  // Wet gloss: a broad streak and a thin one, broken up by the bristles, and a rim lit in the paint's colour.
  float shine = pow(max(0.0, 1.0 - abs(v - 0.35 - 0.3 * (strands - 0.5)) / 0.2), 2.0) * smoothstep(0.35, 0.9, bristles);
  shine += 0.8 * pow(max(0.0, 1.0 - abs(v + 0.5 + 0.2 * (strands - 0.5)) / 0.09), 2.0) * smoothstep(0.4, 0.8, fine);
  float rim = smoothstep(0.75, 1.0, abs(v));
  paint = mix(paint, mix(tint, vec3(1.0), 0.35), rim * 0.55) + vec3(1.0, 0.92, 1.0) * shine * 0.8;
  // The untextured ribbon is light, like the glow round it.
  vec3 smoothBody = mix(mix(uColorB, tint, 0.35), tint, smoothstep(0.0, 0.6, mid));
  vec3 lit = 1.0 - exp(-mix(smoothBody, vec3(1.0), 0.3 * pow(mid, 4.0)) * 1.7 * uIntensity);
  float textured = uTexture * (1.0 - smoothstep(0.0, 0.5, eP));
  vec3 ribbon = mix(lit / max(max(lit.r, max(lit.g, lit.b)), 1e-4), clamp(paint, 0.0, 1.0), textured);
  float ribbonA = mix(max(lit.r, max(lit.g, lit.b)), 1.0, textured) * cover;
  float halo = exp(-max(nP.x - wr, 0.0) / (uWidth * 0.9 + px)) * fadeP * (1.0 - 0.6 * eP) * (1.0 - cover);
  vec3 col = tint * halo * uGlow * 0.6;
  // The squares it breaks into.
  col += pixelCell(p, c1, c1i, g1, n1.x, n1.y, wr, px) * fadeP;
  col += pixelCell(p, c2, c2i + 101.0, g2, n2.x, n2.y, wr, px) * fadeP;
  vec4 light = glow(col * uIntensity);
  // The ribbon over its glow and the squares.
  float alpha = ribbonA + light.a * (1.0 - ribbonA);
  vec3 rgb = (ribbon * ribbonA + light.rgb * light.a * (1.0 - ribbonA)) / max(alpha, 1e-4);
  fragColor = vec4(rgb, max(alpha, gSolid * fadeP));
}`,
  ),
  presets: [
    { name: "Cyber", values: { uColorA: [0.24, 0.94, 1], uColorB: [0.6, 1, 0.35] } },
    { name: "Ember", values: { uColorA: [1, 0.48, 0.1], uColorB: [1, 0.83, 0.29], uDrift: 1.2 } },
    { name: "Glitch", values: { uBreak: 0.85, uScatter: 4, uDensity: 0.7, uPixel: 0.8 } },
  ],
};

export const brushTrail: ShaderEffect = {
  kind: "shader",
  id: "brush-trail",
  name: "Brush trail",
  description: "An ink brush stroke following the pointer, bristle-streaked and breaking up dry at its tail, thinner where it moves faster.",
  category: "path",
  tags: ["trail", "interactive", "hover", "cursor", "overlay", "brush", "ink", "paint", "path"],
  transparent: true,
  source: glsl(
    `// Brush trail: a stroke along the trail, its width from speed (pressure), bristle streaks across it, dry at the tail.
uniform vec3 uInk;        // @control color default=#15171D label="Ink"
uniform float uWidth;     // @control min=0.005 max=0.1 default=0.045 label="Width"
uniform float uPressure;  // @control min=0 max=1 default=0.6 label="Thinner when fast"
uniform float uBristles;  // @control min=4 max=80 default=28 label="Bristles"
uniform float uDry;       // @control min=0 max=1 default=0.65 label="Dry brush"
uniform float uLife;      // @control min=0.2 max=6 default=1.5 label="Fade time"
uniform bool uPaper;      // @control default=true label="Paper"
uniform vec3 uPaperColor; // @control color default=#F4ECDD label="Paper colour"
uniform bool uDemo;       // @control default=true label="Demo when idle"`,
    HASH,
    NOISE,
    FBM,
    trailHelper(1 / 30, 1.3, true),
    SEGMENT,
    `// The stroke's width at a point from how fast the segment from a to b was drawn: faster, thinner.
float pressWidth(vec4 a, vec4 b, float px) {
  float speed = length(b.xy - a.xy) * px / max(abs(a.z - b.z), 1.0 / 240.0);
  return uWidth * mix(0.3, 1.0, 1.0 / (1.0 + speed * uPressure * 1.5));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / trailUnit();
  vec2 p = fragCoord * px;
  bool live = trailLive(uDemo);
  vec4 a = trailAt(0, live);
  vec4 b = trailAt(1, live);
  float best = 1e9;
  float bestU = 1.0;
  float bestV = 0.0;
  float bestFade = 0.0;
  // Ragged edges: the same noise for every segment, so read it once.
  float rag = 0.9 + 0.2 * vnoise(p * 180.0);
  if (a.w > 0.5 && b.w > 0.5) {
    // Faster strokes are thinner, never wider than uWidth: ragged, at most 1.1 × that from the line.
    float reach = 1.1 * uWidth;
    trailFrom(2, live);
    for (int k = 0; k < TRAIL_POINTS - 1; k++) {
      if (b.w < 0.5 || trailJump(a, b)) break;
      // The point after b: read once, it is the next segment's b.
      vec4 next = k + 2 < TRAIL_POINTS ? trailNext(live) : vec4(0.0);
      // A segment whose box is further off than the stroke reaches cannot be nearer than the best so far.
      vec2 off = max(max(min(a.xy, b.xy) * px - p, p - max(a.xy, b.xy) * px), 0.0);
      float r = best + reach;
      if (r > 0.0 && dot(off, off) < r * r) {
        // The width where the segment starts is from it, where it ends from the next (or the same at the end).
        float wa = pressWidth(a, b, px);
        float wb = next.w > 0.5 && !trailJump(b, next) ? pressWidth(b, next, px) : wa;
        vec2 s = segment(p, a.xy * px, b.xy * px);
        float u = (float(k) + s.y) / float(TRAIL_POINTS - 1);
        float fade = clamp(1.0 - (iTime - mix(a.z, b.z, s.y)) / uLife, 0.0, 1.0);
        // A rounded start and a tail that thins out.
        float w = mix(wa, wb, s.y) * (1.0 - 0.6 * smoothstep(0.55, 1.0, u)) * smoothstep(0.0, 0.04, u + 0.01);
        w *= 0.4 + 0.6 * fade;
        float sd = s.x - w * rag;
        if (sd < best) {
          vec2 dir = b.xy - a.xy;
          float side = dir.x * (p.y - a.y * px) - dir.y * (p.x - a.x * px);
          best = sd;
          bestU = u;
          bestV = clamp(s.x / max(w, 1e-5), 0.0, 1.0) * (side < 0.0 ? -1.0 : 1.0);
          bestFade = fade;
        }
      }
      a = b;
      b = next;
    }
  }
  // Bristles streak along the stroke (they vary across it); the paper's tooth breaks them up.
  // Away from the stroke nothing shows, so the bristles are not worked out there.
  float cover = (1.0 - smoothstep(-px, px, best)) * smoothstep(0.0, 0.1, bestFade);
  vec3 col = uInk;
  if (cover > 0.0) {
    float bristle = 0.6 * vnoise(vec2(bestV * uBristles, 3.7)) + 0.4 * fbm(p * vec2(55.0, 55.0), 3);
    float dry = uDry * smoothstep(0.15, 1.0, bestU) + 0.35 * uDry * smoothstep(0.6, 1.0, abs(bestV)) + 0.7 * (1.0 - bestFade);
    cover *= smoothstep(dry - 0.06, dry + 0.06, bristle * 1.1);
    // Ink pools darker at the edges and thins where a bristle runs dry.
    col = uInk * (1.0 + 0.6 * (1.0 - bristle) * (1.0 - abs(bestV))) + 0.04 * (1.0 - bristle);
  }
  if (uPaper) {
    vec3 paper = uPaperColor * (0.95 + 0.07 * fbm(p * 9.0, 4)) - 0.03 * smoothstep(0.55, 0.9, vnoise(p * vec2(400.0, 30.0)));
    fragColor = vec4(mix(paper, col, cover * 0.95), 1.0);
  } else {
    fragColor = vec4(col, cover);
  }
}`,
  ),
  presets: [
    { name: "Red paint", values: { uInk: [0.78, 0.1, 0.12], uWidth: 0.05, uDry: 0.4, uBristles: 18 } },
    { name: "Sumi-e", values: { uInk: [0.05, 0.05, 0.06], uPressure: 1, uDry: 0.85, uLife: 3, uPaperColor: [0.94, 0.91, 0.84] } },
    { name: "Chalk on nothing", values: { uInk: [0.96, 0.96, 0.94], uPaper: false, uDry: 0.9, uBristles: 60 } },
  ],
};

export const ghostTrail: ShaderEffect = {
  kind: "shader",
  id: "ghost-trail",
  name: "Ghost trail",
  description: "Afterimages of a circle, ring or star stamped along the pointer's path, each fainter, smaller and shifted in hue than the one before.",
  category: "path",
  tags: ["trail", "interactive", "hover", "cursor", "overlay", "afterimage", "echo", "path"],
  transparent: true,
  source: glsl(
    `// Ghost trail: a shape stamped at the trail points, fading, shrinking and shifting hue with age.
uniform int uShape;       // @control min=0 max=2 default=1 label="Shape (0 circle, 1 ring, 2 star)"
uniform vec3 uColor;      // @control color default=#56F0FF label="Colour"
uniform float uSize;      // @control min=0.01 max=0.2 default=0.05 label="Size"
uniform float uSpacing;   // @control min=0 max=0.1 default=0.02 label="Spacing"
uniform float uOpacity;   // @control min=0.1 max=1 default=0.85 label="Opacity"
uniform float uDecay;     // @control min=0.3 max=4 default=1.4 label="Decay"
uniform float uHueShift;  // @control min=0 max=1 default=0.3 label="Hue shift"
uniform float uLife;      // @control min=0.1 max=3 default=0.8 label="Fade time"
uniform bool uShrink;     // @control default=true label="Shrink with age"
uniform bool uDemo;       // @control default=true label="Demo when idle"`,
    trailHelper(1 / 50, 1.4),
    `vec3 hueShift(vec3 c, float a) {
  const vec3 k = vec3(0.57735);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
}

float star5(vec2 p, float r, float rf) {
  const vec2 k1 = vec2(0.809016994, -0.587785252);
  const vec2 k2 = vec2(-0.809016994, -0.587785252);
  p.x = abs(p.x);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x);
  p.y -= r;
  vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / trailUnit();
  vec2 p = fragCoord * px;
  // Newest first, each stamp going under the ones before it.
  vec4 acc = vec4(0.0);
  vec2 last = vec2(-1e5);
  for (int k = 0; k < TRAIL_POINTS; k++) {
    vec4 q = trailPoint(k, uDemo);
    if (q.w < 0.5) break;
    vec2 c = q.xy * px;
    if (k > 0 && length(c - last) < uSpacing) continue;
    last = c;
    float u = float(k) / float(TRAIL_POINTS - 1);
    float fade = pow(1.0 - u, uDecay) * clamp(1.0 - (iTime - q.z) / uLife, 0.0, 1.0);
    if (fade < 0.003) continue;
    float r = uSize * (uShrink ? mix(1.0, 0.4, u) : 1.0);
    vec2 d = p - c;
    if (dot(d, d) > r * r * 2.6 + 4.0 * px * px) continue;
    float sd;
    float shade = 1.0;
    if (uShape == 1) {
      sd = abs(length(d) - r * 0.82) - r * 0.16;
    } else if (uShape == 2) {
      float an = float(k) * 0.25 + iTime * 0.8;
      d = mat2(cos(an), sin(an), -sin(an), cos(an)) * d;
      sd = star5(d, r, 0.45);
    } else {
      sd = length(d) - r;
      shade = 0.7 + 0.3 * (1.0 - length(d) / r);
    }
    float al = (1.0 - smoothstep(-px, px, sd)) * fade * uOpacity;
    vec3 col = hueShift(uColor, u * uHueShift * 6.28318) * shade;
    // The newest stamp has a bright rim.
    if (k == 0) col = mix(col, vec3(1.0), 0.5 * smoothstep(-3.0 * px, 0.0, sd));
    acc.rgb += (1.0 - acc.a) * col * al;
    acc.a += (1.0 - acc.a) * al;
  }
  fragColor = vec4(acc.rgb / max(acc.a, 1e-4), acc.a);
}`,
  ),
  presets: [
    { name: "Bubbles", values: { uShape: 0, uColor: [1, 0.45, 0.75], uSize: 0.035, uOpacity: 0.6, uHueShift: 0.15 } },
    { name: "Starry", values: { uShape: 2, uColor: [1, 0.85, 0.3], uSize: 0.06, uSpacing: 0.035, uHueShift: 0.5 } },
  ],
};

export const lightPainting: ShaderEffect = {
  kind: "shader",
  id: "light-painting",
  name: "Light painting",
  description: "Long-exposure light painting in the dark: the pointer leaves neon tubes with white-hot cores that cycle through colour along the stroke and fade slowly.",
  category: "path",
  tags: ["trail", "interactive", "hover", "cursor", "neon", "glow", "long-exposure", "light", "path"],
  source: glsl(
    `// Light painting: a smooth glowing tube through the trail on a dark ground, coloured by when each part was painted.
uniform vec3 uBackground; // @control color default=#05060C label="Background"
uniform float uWidth;     // @control min=0.002 max=0.03 default=0.007 label="Tube width"
uniform float uGlow;      // @control min=0 max=3 default=1.2 label="Glow"
uniform float uCycle;     // @control min=0 max=2 default=0.4 label="Colour cycle"
uniform float uHue;       // @control min=0 max=1 default=0 label="Hue"
uniform float uLife;      // @control min=0.5 max=10 default=4 label="Fade time"
uniform float uFlicker;   // @control min=0 max=1 default=0.25 label="Flicker"
uniform bool uDemo;       // @control default=true label="Demo when idle"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=1 label="Background opacity"`,
    HASH,
    trailHelper(0.05, 1.1, true),
    SEGMENT,
    CATMULL,
    CATMULL_BOX,
    `vec3 spectrum(float h) {
  return 0.5 + 0.5 * cos(6.28318 * (h + vec3(0.0, 0.33, 0.67)));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / trailUnit();
  vec2 p = fragCoord * px;
  vec2 uv = fragCoord / iResolution.xy;
  // A dark ground with a little vignette and grain.
  vec3 col = uBackground * (1.0 - 0.45 * dot(uv - 0.5, uv - 0.5) * 2.0);
  col += (hash12(fragCoord + fract(iTime) * 113.0) - 0.5) * 0.012;
  vec3 lit = vec3(0.0);

  bool live = trailLive(uDemo);
  vec4 a = trailAt(0, live);
  vec4 b = trailAt(1, live);
  if (a.w > 0.5 && b.w > 0.5) {
    float glowR = uWidth * 4.0 * max(uGlow, 0.05);
    float margin = uWidth * 3.0 + glowR * 6.0 + 2.0 * px;
    vec2 prev = 2.0 * a.xy - b.xy;
    float core = 0.0;
    float halo = 0.0;
    float best = 1e9;
    float bestWhen = a.z;
    trailFrom(2, live);
    for (int k = 0; k < TRAIL_POINTS - 1; k++) {
      if (b.w < 0.5) break;
      // Earlier strokes stay lit, but the jump between strokes is not drawn.
      bool jump = trailJump(a, b);
      // The point after b: read once, it is the next segment's b.
      vec4 c = k + 2 < TRAIL_POINTS ? trailNext(live) : vec4(0.0);
      vec2 next = c.w > 0.5 && !trailJump(b, c) ? c.xy : 2.0 * b.xy - a.xy;
      vec2 lo = min(min(prev, a.xy), min(b.xy, next)) * px - margin;
      vec2 hi = max(max(prev, a.xy), max(b.xy, next)) * px + margin;
      if (!jump && all(greaterThan(p, lo)) && all(lessThan(p, hi))) {
        // Nothing on the segment is brighter than its newer end: skip it when it can be neither nearer
        // nor brighter than what is found.
        float dmin = trailBoxDist(p, prev, a.xy, b.xy, next, px);
        float top = clamp(1.0 - (iTime - max(a.z, b.z)) / uLife, 0.0, 1.0);
        top *= top;
        if (dmin < best || exp(-dmin / glowR) * top > halo || exp(-dmin * dmin / (uWidth * uWidth)) * top > core) {
          vec2 q0 = a.xy * px;
          for (int j = 1; j <= 4; j++) {
            vec2 q1 = catmull(prev, a.xy, b.xy, next, float(j) / 4.0) * px;
            vec2 s = segment(p, q0, q1);
            float when = mix(a.z, b.z, (float(j - 1) + s.y) / 4.0);
            float fade = clamp(1.0 - (iTime - when) / uLife, 0.0, 1.0);
            fade *= fade;
            float d = s.x;
            core = max(core, exp(-d * d / (uWidth * uWidth)) * fade);
            halo = max(halo, exp(-d / glowR) * fade);
            if (d < best) {
              best = d;
              bestWhen = when;
            }
            q0 = q1;
          }
        }
      }
      prev = jump ? 2.0 * b.xy - next : a.xy;
      a = b;
      b = c;
    }
    // Colour from when the light passed, so each part keeps its colour as it fades.
    vec3 tint = spectrum(uHue + bestWhen * uCycle);
    float flicker = 1.0 - uFlicker * 0.35 * hash12(vec2(floor(iTime * 30.0), floor(bestWhen * 20.0)));
    vec3 light = tint * halo * uGlow * 0.9 + mix(tint, vec3(1.0), 0.75) * core * 1.8;
    lit = (1.0 - exp(-light * 1.4)) * flicker;
  }
  // The ground (vignette and grain included) fades with the background opacity; the light stays.
  float alpha = uBackgroundAlpha + (1.0 - uBackgroundAlpha) * clamp(max(lit.r, max(lit.g, lit.b)), 0.0, 1.0);
  fragColor = vec4((col * uBackgroundAlpha + lit) / max(alpha, 1e-4), alpha);
}`,
  ),
  presets: [
    { name: "Sparkler writing", values: { uCycle: 0, uHue: 0.08, uWidth: 0.004, uGlow: 2, uFlicker: 0.8 } },
    { name: "Neon tubes", values: { uWidth: 0.012, uGlow: 0.8, uCycle: 1, uFlicker: 0 } },
  ],
};

export const rocketTrail: ShaderEffect = {
  kind: "shader",
  id: "rocket-trail",
  name: "Rocket trail",
  description: "A sleek rocket flying along the pointer or a path, trailing a fiery thruster jet, a luminous cyan-rimmed contrail ribbon with fine vapor wisps, and twinkling stardust sparkles.",
  category: "path",
  tags: ["trail", "rocket", "launch", "space", "interactive", "hover", "cursor", "overlay", "glow", "path"],
  transparent: true,
  source: glsl(
    `// Rocket trail: a 3D-shaded rocket flying along iTrail or uPath with a fiery jet, cyan-rimmed contrail wisps and stardust sparkles.
uniform vec3 uHull;       // @control color default=#F4F6FA label="Rocket hull"
uniform vec3 uAccent;     // @control color default=#6366F1 label="Fins & trim"
uniform vec3 uFlame;      // @control color default=#FF9B26 label="Thruster flame"
uniform vec3 uTrail;      // @control color default=#38BDF8 label="Contrail glow"
uniform float uSize;      // @control min=0.03 max=0.18 default=0.085 label="Rocket size"
uniform float uWidth;     // @control min=0.003 max=0.04 default=0.012 label="Contrail width"
uniform float uGlow;      // @control min=0 max=2.5 default=1.15 label="Trail glow"
uniform float uSparkles;  // @control min=0 max=1 default=0.8 label="Stardust sparkles"
uniform float uLife;      // @control min=0.2 max=3 default=1.15 label="Trail fade time"
uniform bool uDemo;       // @control default=true label="Demo when idle"`,
    HASH,
    trailHelper(1 / 36, 1.85, true),
    SEGMENT,
    `vec4 rtOver(vec4 acc, vec3 c, float a) {
  float aa = clamp(a, 0.0, 1.0);
  return vec4(acc.rgb * (1.0 - aa) + c * aa, acc.a * (1.0 - aa) + aa);
}
vec4 rtUnpremul(vec4 acc) {
  return vec4(clamp(acc.rgb / max(acc.a, 1e-4), 0.0, 1.0), clamp(acc.a, 0.0, 1.0));
}
float rtEdgeSd(vec2 q, vec2 a, vec2 b) {
  vec2 pa = q - a;
  vec2 ba = b - a;
  float t = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * t);
}
float rtHalfW(float x) {
  if (x > 0.96 || x < -0.66) return 0.0;
  if (x >= -0.02) {
    float u = (0.96 - x) / 0.98;
    return 0.26 * pow(max(u, 0.0), 0.62);
  }
  float v = (x + 0.66) / 0.64;
  return mix(0.165, 0.26, smoothstep(0.0, 1.0, v));
}
float rtFinSd(vec2 lp) {
  vec2 q = vec2(lp.x, abs(lp.y));
  vec2 v0 = vec2(-0.12, 0.19);
  vec2 v1 = vec2(-0.62, 0.55);
  vec2 v2 = vec2(-0.84, 0.45);
  vec2 v3 = vec2(-0.62, 0.15);
  float c0 = (v1.x - v0.x) * (q.y - v0.y) - (v1.y - v0.y) * (q.x - v0.x);
  float c1 = (v2.x - v1.x) * (q.y - v1.y) - (v2.y - v1.y) * (q.x - v1.x);
  float c2 = (v3.x - v2.x) * (q.y - v2.y) - (v3.y - v2.y) * (q.x - v2.x);
  float c3 = (v0.x - v3.x) * (q.y - v3.y) - (v0.y - v3.y) * (q.x - v3.x);
  float d = min(min(rtEdgeSd(q, v0, v1), rtEdgeSd(q, v1, v2)), min(rtEdgeSd(q, v2, v3), rtEdgeSd(q, v3, v0)));
  bool inside = (c0 >= 0.0 && c1 >= 0.0 && c2 >= 0.0 && c3 >= 0.0) || (c0 <= 0.0 && c1 <= 0.0 && c2 <= 0.0 && c3 <= 0.0);
  return inside ? -d : d;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / trailUnit();
  vec2 p = fragCoord * px;
  bool live = trailLive(uDemo);
  vec4 h0 = trailAt(0, live);
  if (h0.w < 0.5) {
    fragColor = vec4(0.0);
    return;
  }

  vec4 h1 = trailAt(1, live);
  vec2 head = h0.xy * px;
  vec2 vel = vec2(1.0, 0.0);
  vec4 h2 = live ? iTrail[2] : vec4(0.0);
  if (!live) {
    // The demo's own heading: its settled points step on a grid of times, which would make the rocket shake.
    vel = demoPath(iTime + 0.02) - h0.xy;
  } else if (h2.w > 0.5 && !trailJump(h0, h2)) {
    vel = h0.xy - h2.xy;
  } else if (h1.w > 0.5 && !trailJump(h0, h1)) {
    vel = h0.xy - h1.xy;
  }
  vec2 fwd = length(vel) > 1e-3 ? normalize(vel) : vec2(1.0, 0.0);
  vec2 sideVec = vec2(-fwd.y, fwd.x);
  // How far the rocket's own +y side faces the light, which stays overhead whichever way it flies.
  float light = dot(sideVec, vec2(-0.342, 0.940));
  float invLife = 1.0 / max(uLife, 0.1);
  float headFade = clamp(1.0 - (iTime - h0.z) * (invLife / 2.2), 0.0, 1.0);

  vec4 acc = vec4(0.0);

  // Combined single walk over trail points: contrail ribbon/aura, flanking wisps, and stardust sparkles.
  float glowClamp = max(uGlow, 0.2);
  float glowScale = 0.45 + 0.55 * min(uGlow, 1.5);
  float trailMargin = uWidth * (3.8 + 2.2 * min(uGlow, 1.5)) + 2.0 * px;
  float sparkMax = uWidth * 4.2 + 0.048;
  bool doSparkles = uSparkles > 0.01;
  float bestCore = 0.0;
  float bestAura = 0.0;
  float bestD = 1e6;
  float bestU = 0.0;
  float bestSgn = 1.0;
  float bestFade = 0.0;
  float sparkRgbSum = 0.0;
  float sparkA = 0.0;

  if (h1.w > 0.5) {
    vec4 a = h0;
    vec2 ap = head;
    trailFrom(1, live);
    float invN = 1.0 / float(TRAIL_POINTS - 1);
    for (int k = 0; k < TRAIL_POINTS - 1; k++) {
      vec4 b = trailNext(live);
      if (b.w < 0.5) break;
      float ageB = iTime - b.z;
      if (ageB > uLife) break;
      vec2 bp = b.xy * px;
      if (!trailJump(a, b)) {
        vec2 lo = min(ap, bp) - trailMargin;
        vec2 hi = max(ap, bp) + trailMargin;
        if (all(greaterThan(p, lo)) && all(lessThan(p, hi))) {
          vec2 s = segment(p, ap, bp);
          float d = s.x;
          if (d < trailMargin) {
            float u = (float(k) + s.y) * invN;
            float age = iTime - mix(a.z, b.z, s.y);
            float fade = (1.0 - smoothstep(0.08, 1.0, u)) * clamp(1.0 - age * invLife, 0.0, 1.0);
            float startMask = smoothstep(0.015, 0.075, u);
            float wCore = uWidth * mix(0.84, 0.10, u * 0.85) * sqrt(max(fade, 0.0));
            float core = (1.0 - smoothstep(-px * 0.9, px * 1.1, d - wCore)) * fade * startMask;
            float wAura = uWidth * mix(2.7, 1.1, u) * glowClamp;
            float aura = exp(-d / max(wAura, px)) * fade * startMask * glowScale;
            // Down to nothing at the edge of the walk's reach, so the glow has no visible border.
            aura *= 1.0 - smoothstep(trailMargin * 0.35, trailMargin, d);
            if (d < bestD && fade * startMask > 0.02) {
              bestD = d;
              vec2 segDir = bp - ap;
              bestSgn = (segDir.x * (p.y - ap.y) - segDir.y * (p.x - ap.x)) >= 0.0 ? 1.0 : -1.0;
              if (bestCore < 0.05 && bestAura < 0.05) {
                bestU = u;
                bestFade = fade;
              }
            }
            if (core > bestCore) {
              bestCore = core;
              bestU = u;
              bestFade = fade;
            }
            if (aura > bestAura) {
              bestAura = aura;
              if (bestCore < 0.05) {
                bestU = u;
                bestFade = fade;
              }
            }
          }
        }
      }

      if (doSparkles && k >= 1 && ageB >= 0.0) {
        vec2 rel = p - bp;
        if (abs(rel.x) < sparkMax && abs(rel.y) < sparkMax) {
          float uk = float(k + 1) * invN;
          float life = ageB * invLife;
          float keep = 1.0 - smoothstep(float(TRAIL_POINTS) - 7.0, float(TRAIL_POINTS) - 1.0, float(k + 1));
          float env = smoothstep(0.04, 0.16, uk) * (1.0 - life) * (1.0 - life * 0.4) * keep * uSparkles;
          if (env > 0.01) {
            // From the point's time alone: its index moves on as the trail grows, and the sparkle must not.
            vec2 h = hash22(vec2(b.z * 57.1, 0.5));
            float drift = (0.012 + 0.030 * h.x) * (0.25 + 1.35 * life) + uWidth * 0.8;
            float ang = h.y * 6.2831853;
            vec2 d = rel - vec2(cos(ang), sin(ang)) * drift;
            float sz = (0.0045 + 0.0075 * hash12(h * 19.3)) * (1.0 - 0.35 * life);
            float d2 = dot(d, d);
            if (d2 < sz * sz * 5.0) {
              float tw = 0.4 + 0.6 * (0.5 + 0.5 * sin(iTime * (7.0 + 7.0 * h.x) + h.y * 6.2831853));
              float dotGlow = exp(-d2 / max(sz * sz * 0.24, 1e-8));
              float crossRay = exp(-abs(d.x) / max(sz * 0.14, 1e-5)) * exp(-abs(d.y) / max(sz * 0.95, 1e-5))
                             + exp(-abs(d.y) / max(sz * 0.14, 1e-5)) * exp(-abs(d.x) / max(sz * 0.95, 1e-5));
              float sa = clamp((dotGlow * 0.9 + crossRay * 0.6) * env * tw, 0.0, 1.0);
              if (sa > sparkA) {
                sparkA = sa;
                sparkRgbSum = clamp(dotGlow * 0.8 + 0.2, 0.0, 1.0);
              }
            }
          }
        }
      }

      a = b;
      ap = bp;
    }

    if (bestAura > 0.002 || bestCore > 0.002 || bestD < trailMargin) {
      float warmMix = 1.0 - smoothstep(0.02, 0.16, bestU);
      vec3 auraCol = mix(uTrail, uFlame, warmMix * 0.62);
      vec3 coreCol = mix(vec3(0.97, 0.99, 1.0), vec3(1.0, 0.93, 0.72), warmMix * 0.55);
      // Compute delicate flanking vapor filament once from the winning distance and side.
      float wave = sin(bestU * 15.0 - iTime * 5.2 + bestSgn * 1.4);
      float wispOff = uWidth * (1.55 + 2.05 * bestU) * (0.74 + 0.26 * wave);
      float wisp = exp(-abs(bestD - wispOff) / max(uWidth * 0.26 + px * 0.9, px))
                 * bestFade * smoothstep(0.06, 0.22, bestU) * (0.62 + 0.30 * sin(bestU * 23.0 + iTime * 2.0));
      vec3 wispCol = mix(uTrail, vec3(0.90, 0.98, 1.0), 0.48);
      acc = rtOver(acc, auraCol, bestAura * 0.68);
      acc = rtOver(acc, wispCol, wisp * 0.72 * (0.6 + 0.4 * bestFade));
      acc = rtOver(acc, coreCol, bestCore * 0.96);
    }
    if (sparkA > 0.004) {
      acc = rtOver(acc, mix(uTrail, vec3(1.0), sparkRgbSum), sparkA);
    }
  }

  // Layer 3: Fiery thruster jet & 3D-shaded rocket head.
  float rSize = max(uSize, px * 4.0);
  vec2 headRel = p - head;
  if (headFade > 0.01 && dot(headRel, headRel) < rSize * rSize * 6.25) {
    vec2 lp = vec2(dot(headRel, fwd), dot(headRel, sideVec)) / rSize;
    float lpx = px / rSize;

    // Thruster flame jet emerging behind the nozzle.
    if (lp.x < -0.68 && lp.x > -2.35 && abs(lp.y) < 0.48) {
      float fDist = -lp.x - 0.72;
      float flicker = 0.90 + 0.10 * sin(iTime * 42.0) * sin(iTime * 19.0 + 1.3);
      float fLen = 1.32 * flicker;
      float fn = clamp(fDist / max(fLen, 0.1), 0.0, 1.3);
      float coneW = mix(0.145, 0.032, pow(fn, 0.65)) * (1.0 + 0.10 * sin(fDist * 18.0 - iTime * 36.0));
      float fr = abs(lp.y) / max(coneW, 0.01);
      float fEnv = smoothstep(-0.04, 0.08, fDist) * (1.0 - smoothstep(0.52, 1.08, fn));
      float fOuter = exp(-fr * fr * 1.55) * fEnv;
      float fMid = exp(-fr * fr * 4.2) * fEnv;
      float fCore = exp(-fr * fr * 11.0) * smoothstep(-0.02, 0.06, fDist) * (1.0 - smoothstep(0.28, 0.85, fn));
      vec3 coral = mix(uFlame, vec3(1.0, 0.34, 0.18), 0.48);
      acc = rtOver(acc, coral, fOuter * 0.62 * headFade);
      acc = rtOver(acc, uFlame, fMid * 0.88 * headFade);
      acc = rtOver(acc, vec3(1.0, 0.99, 0.88), fCore * 0.98 * headFade);
    }

    // Swept tail fins behind the fuselage.
    float fSd = rtFinSd(lp);
    if (fSd < lpx * 1.5) {
      float finMask = 1.0 - smoothstep(-lpx * 0.7, lpx * 0.9, fSd);
      float sideShade = 0.90 + 0.18 * (lp.y >= 0.0 ? light : -light);
      float rootAO = smoothstep(0.14, 0.30, abs(lp.y));
      vec3 finCol = uAccent * sideShade * (0.76 + 0.24 * rootAO);
      float finRim = 1.0 - smoothstep(0.0, lpx * 1.25, abs(fSd));
      finCol = mix(finCol, vec3(0.08, 0.12, 0.22), finRim * 0.38);
      acc = rtOver(acc, finCol, finMask * headFade);
    }

    // Engine nozzle bell.
    if (lp.x <= -0.60 && lp.x >= -0.84) {
      float nt = clamp((lp.x + 0.84) / 0.24, 0.0, 1.0);
      float nHw = mix(0.175, 0.132, nt);
      float nSd = max(max(abs(lp.y) - nHw, -0.84 - lp.x), lp.x - (-0.60));
      float nMask = 1.0 - smoothstep(-lpx * 0.6, lpx * 0.9, nSd);
      float nCyl = clamp(lp.y / max(nHw, 0.01), -1.0, 1.0);
      vec3 nozCol = mix(vec3(0.11, 0.14, 0.20), vec3(0.46, 0.52, 0.62), 0.5 + 0.5 * nCyl * light);
      nozCol = mix(nozCol, uFlame, smoothstep(-0.70, -0.84, lp.x) * 0.45);
      acc = rtOver(acc, nozCol, nMask * headFade);
    }

    // 3D-shaded aerodynamic fuselage.
    float hullX = clamp(lp.x, -0.66, 0.96);
    float dxEnd = abs(lp.x - hullX);
    float hw = rtHalfW(hullX);
    float hullSd = dxEnd > 0.0 ? length(vec2(dxEnd, max(abs(lp.y) - hw, 0.0))) : abs(lp.y) - hw;
    hullSd *= (lp.x > 0.2 ? 0.88 : 1.0);
    if (hullSd < lpx * 2.0) {
      float hullMask = 1.0 - smoothstep(-lpx * 0.65, lpx * 0.95, hullSd);
      float cy = clamp(lp.y / max(hw, 0.01), -1.0, 1.0);
      float nz = sqrt(max(1.0 - cy * cy, 0.0));
      float lit = clamp(0.44 + 0.48 * cy * light + 0.26 * nz, 0.0, 1.15);
      vec3 shadeCool = mix(uHull * 0.56, vec3(0.42, 0.49, 0.63), 0.42);
      vec3 bodyCol = mix(shadeCool, uHull, smoothstep(0.05, 0.92, lit));

      // Trim band near collar and accent nose tip.
      float noseAccent = smoothstep(0.54, 0.58, lp.x);
      float stripe = smoothstep(0.32, 0.34, lp.x) * (1.0 - smoothstep(0.40, 0.42, lp.x));
      float accentMask = clamp(max(noseAccent, stripe), 0.0, 1.0);
      vec3 accShaded = mix(uAccent * 0.58, uAccent * 1.12, smoothstep(-0.6, 0.85, cy * light));
      bodyCol = mix(bodyCol, accShaded, accentMask);

      // Glossy top specular streak.
      float specD = (cy - 0.38 * light) * 3.8;
      float spec = exp(-specD * specD) * smoothstep(-0.55, 0.35, lp.x);
      bodyCol = mix(bodyCol, vec3(1.0), spec * 0.48);

      // Subtle warm flame bounce-light on the rear belly.
      float bounce = smoothstep(-0.20, -0.66, lp.x) * smoothstep(0.2, -0.85, cy * light);
      bodyCol = mix(bodyCol, uFlame, bounce * 0.22);

      // Circular porthole with dark bezel, cyan glass and glint.
      float portD = length(lp - vec2(0.11, 0.0));
      float bezelMask = 1.0 - smoothstep(0.112 - lpx, 0.112 + lpx, portD);
      float glassMask = 1.0 - smoothstep(0.082 - lpx, 0.082 + lpx, portD);
      vec2 glintD = lp - vec2(0.138, 0.028 * light);
      float glint = exp(-dot(glintD, glintD) / 0.00075);
      vec3 glassCol = mix(vec3(0.06, 0.22, 0.42), uTrail, smoothstep(-0.08, 0.07, lp.y * light));
      glassCol = mix(glassCol, vec3(1.0), glint * 0.88);
      bodyCol = mix(bodyCol, vec3(0.12, 0.16, 0.26), bezelMask);
      bodyCol = mix(bodyCol, glassCol, glassMask);

      // Fine slate outer edge so white hull reads crisply on light UI backgrounds.
      float rim = 1.0 - smoothstep(0.0, lpx * 1.4, abs(hullSd));
      bodyCol = mix(bodyCol, vec3(0.12, 0.16, 0.26), rim * 0.42);

      acc = rtOver(acc, bodyCol, hullMask * headFade);
    }
  }

  fragColor = rtUnpremul(acc);
}`,
  ),
  presets: [
    { name: "Aerospace", values: { uHull: [0.97, 0.98, 0.99], uAccent: [0.92, 0.25, 0.18], uFlame: [1, 0.62, 0.12], uTrail: [0.22, 0.74, 0.97] } },
    { name: "Indigo ion", values: { uHull: [0.93, 0.94, 0.99], uAccent: [0.39, 0.4, 0.95], uFlame: [0.13, 0.83, 0.93], uTrail: [0.51, 0.55, 0.97], uGlow: 1.5 } },
    { name: "Stardust comet", values: { uSize: 0.07, uWidth: 0.015, uGlow: 1.45, uSparkles: 1, uLife: 1.6 } },
    { name: "Minimalist", values: { uHull: [1, 1, 1], uAccent: [0.12, 0.16, 0.24], uFlame: [0.96, 0.62, 0.04], uTrail: [0.58, 0.64, 0.72], uSparkles: 0.35, uGlow: 0.7 } },
  ],
};

/** Trails: comets, ribbons and brush strokes following the pointer (iTrail) or a path. */
export const trailShaders: ShaderEffect[] = [cometTrail, ribbonTrail, sparkleTrail, pixeratePaint, brushTrail, ghostTrail, lightPainting, rocketTrail];
