import { FBM, glsl, HASH, NOISE } from "../glsl.js";
import { SAMPLE_IMAGES } from "../images.js";
import type { ShaderEffect } from "../types.js";
import { BACKDROP_CONTROLS, PICTURE } from "./image.js";

/*
 * Effects for the moments in an AI product's UI: a generated picture
 * arriving, a job brewing over its card, an agent at work on a region, an
 * element that just changed, a task done, a drop zone. They are sized for
 * cards and list items rather than full frames, draw on clear so they lay
 * over the page (`playMoment`, or a canvas over the element), and the
 * one-shots run on `uProgress` (0 → 1) with an `uAnimate` loop for previews.
 */

/** `over(acc, colour, alpha)` onto a premultiplied accumulator; `unpremultiply(acc)` as the output. */
const OVER = `
vec4 over(vec4 acc, vec3 c, float a) {
  return vec4(acc.rgb * (1.0 - a) + c * a, acc.a * (1.0 - a) + a);
}
vec4 unpremultiply(vec4 acc) {
  return vec4(acc.rgb / max(acc.a, 1e-4), acc.a);
}`.trim();

/** `boxSd(p, halfSize, radius)`: signed distance to a rounded box centred on 0 (negative inside). */
const BOX = `
float boxSd(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}`.trim();

/** `oneShot(period)`: 0 → 1 over most of a loop, holding at 1 before it starts again: a one-shot's preview. */
const ONE_SHOT = `
float oneShot(float period) {
  return smoothstep(0.0, 0.78, fract(iTime / period));
}`.trim();

export const denoiseReveal: ShaderEffect = {
  kind: "shader",
  id: "denoise-reveal",
  name: "Denoise reveal",
  description: "A picture resolving out of noise the way a diffusion model makes it: coarse blotches of colour settle into shapes, then detail, as the grain clears.",
  category: "transition",
  video: "stills",
  tags: ["ai", "generated", "reveal", "noise", "diffusion", "image", "loader"],
  loop: 4,
  rest: 3.4,
  source: glsl(
    `// Denoise reveal: a picture resolving out of diffusion noise, coarse to fine, as uProgress goes 0 → 1.
uniform sampler2D uImage;      // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform float uNoise;          // @control min=0 max=1 default=0.6 label="Noise that lingers"
uniform float uGrain;          // @control min=1 max=16 default=3 label="Grain size (px)"
uniform float uBlocks;         // @control min=4 max=96 default=40 label="Coarsest blotch (px)"
uniform vec3 uTint;            // @control color default=#8B93FF label="Noise tint"
uniform float uTintAmount;     // @control min=0 max=1 default=0.3 label="Noise tint amount"
uniform bool uAnimate;         // @control default=true label="Animate"
uniform float uProgress;       // @control min=0 max=1 default=1 label="Progress (when still)"
${BACKDROP_CONTROLS}`,
    HASH,
    PICTURE,
    ONE_SHOT,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float t = uAnimate ? oneShot(4.0) : clamp(uProgress, 0.0, 1.0);
  float k = 1.0 - t;
  // Coarse to fine: the picture is first seen as big blotches, which shrink to pixels.
  float block = max(1.0, uBlocks * k * k);
  vec2 cell = (floor(fragCoord / block) + 0.5) * block / iResolution.xy;
  vec4 coarse = pictureRGBA(uImage, cell);
  vec4 fine = pictureRGBA(uImage, uv);
  vec4 pic = mix(coarse, fine, smoothstep(0.25, 0.95, t));
  // Grain that re-rolls a dozen times a second, roughly Gaussian (two hashes averaged).
  float frame = floor(iTime * 12.0);
  vec2 g = floor(fragCoord / uGrain);
  vec3 n1 = vec3(hash12(g + frame * 1.7), hash12(g + vec2(31.4, frame)), hash12(g + vec2(frame, 77.1)));
  vec3 n2 = vec3(hash12(g * 1.3 + frame), hash12(g * 1.7 + vec2(5.1, frame)), hash12(g * 0.7 + vec2(frame, 9.3)));
  vec3 n = 0.5 * (n1 + n2);
  vec3 noise = mix(n, uTint * (0.4 + 1.2 * n.x), uTintAmount);
  float amount = pow(k, mix(2.6, 0.7, uNoise));
  vec3 col = mix(pic.rgb, noise, amount);
  // Over a clear backdrop the noise stays on the picture, so a cut-out keeps its clear parts.
  fragColor = vec4(col, mix(pic.a, 1.0, amount * uBackdropAlpha));
}`,
  ),
  presets: [
    { name: "Clean and quick", values: { uNoise: 0.2, uTintAmount: 0 } },
    { name: "Chunky", values: { uBlocks: 80, uGrain: 6 } },
    { name: "Violet static", values: { uTint: [0.55, 0.36, 0.96], uTintAmount: 0.6 } },
    { name: "Half resolved", values: { uAnimate: false, uProgress: 0.5 } },
  ],
};

/**
 * The Pixerate mark as a formula: square n of 69 sits at 3.5 √n, n golden
 * angles round, turned to face the centre, its half side shrinking with the
 * radius. Units are the mark's 64 × 64 box, centred on 0, y down.
 */
const MARK = `
const int MARK_SQUARES = 69;
const float MARK_RADIUS = 30.0;    // where its colours end, just past the outermost square
float markRadius(float n) { return 3.5 * sqrt(n); }
float markAngle(float n) { return mod(n * 2.3999632, 6.2831853); }
float markHalf(float r) { return 2.7997 - 0.08499 * r; }
const mat2 MARK_BACK = mat2(-0.7373689, -0.6754903, 0.6754903, -0.7373689);  // one golden angle back`.trim();

export const bloomReveal: ShaderEffect = {
  kind: "shader",
  id: "bloom-reveal",
  name: "Bloom",
  description: "The Pixerate mark opening into a picture: its spiral of squares flies outward from the centre, each one growing and clearing onto the picture until it fills the frame.",
  category: "transition",
  video: "stills",
  tags: ["ai", "generated", "reveal", "bloom", "squares", "spiral", "pixerate", "image", "overlay"],
  transparent: true,
  duration: 950,
  loop: 3,
  rest: 2.5,
  source: glsl(
    `// Bloom: the Pixerate mark's squares fly outward and open onto the picture, as uProgress goes 0 → 1.
uniform sampler2D uImage;      // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform vec3 uInner;           // @control color default=#E10A6B label="Mark colour, centre"
uniform vec3 uMiddle;          // @control color default=#842688 label="Mark colour, middle"
uniform vec3 uOuter;           // @control color default=#2D37A0 label="Mark colour, edge"
uniform float uMarkSize;       // @control min=0.1 max=1 default=0.5 label="Mark size (of the shorter side)"
uniform float uStagger;        // @control min=0 max=0.6 default=0.32 label="Head start for the centre"
uniform bool uAnimate;         // @control default=true label="Animate"
uniform float uProgress;       // @control min=0 max=1 default=1 label="Progress (when still)"
${BACKDROP_CONTROLS}`,
    PICTURE,
    MARK,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  // The preview loop holds the mark, blooms in 0.95 s, then holds the picture.
  float t = uAnimate ? clamp((mod(iTime, 3.0) - 0.5) / 0.95, 0.0, 1.0) : clamp(uProgress, 0.0, 1.0);
  vec4 pic = pictureRGBA(uImage, fragCoord / iResolution.xy);
  if (t >= 1.0) {
    fragColor = pic;
    return;
  }
  vec4 open = vec4(pic.rgb * pic.a, pic.a);
  vec2 p = fragCoord - 0.5 * iResolution.xy;
  p.y = -p.y;
  float unit = uMarkSize * min(iResolution.x, iResolution.y) / 64.0;
  float reach = 0.5 * length(iResolution.xy);  // centre to corner

  // Nothing has got further out than this: the centre leads, and the outermost square starts at the mark's edge.
  float lead = smoothstep(0.0, 1.0, t / (0.94 - uStagger));
  float corner = 1.5 * (2.7 * unit + 0.206 * reach * pow(lead, 1.35)) + 2.0;  // the most a square's corner sticks out
  float bound = mix(MARK_RADIUS * unit, 1.14 * reach, pow(lead, 0.7)) + corner;
  vec4 acc = vec4(0.0);  // premultiplied
  if (dot(p, p) > bound * bound) {
    fragColor = open * smoothstep(0.86, 1.0, t);
    fragColor.rgb /= max(fragColor.a, 1e-4);
    return;
  }

  // Outer squares lie on top, so go from the outermost in and stop once the pixel is covered.
  float last = markAngle(float(MARK_SQUARES));
  vec2 dir = vec2(cos(last), sin(last));
  for (int i = MARK_SQUARES; i >= 1; i--, dir = MARK_BACK * dir) {
    // Each square flies along a ray from the centre: skip those whose ray passes nowhere near the pixel.
    if (abs(p.x * dir.y - p.y * dir.x) > corner || dot(p, dir) < -corner) continue;
    float n = float(i);
    float e = smoothstep(0.0, 1.0, (t - uStagger * (n - 1.0) / float(MARK_SQUARES)) / (0.94 - uStagger));
    float r = markRadius(n);
    // e^0.7 and e^1.35, from one logarithm.
    vec2 power = e > 0.0 ? exp2(vec2(0.7, 1.35) * log2(e)) : vec2(0.0);
    float away = r * mix(unit, 1.14 * reach / MARK_RADIUS, power.x);
    float halfSide = markHalf(r) * unit * (1.0 - e) + 0.206 * reach * power.y;
    vec2 d = p - away * dir;
    if (dot(d, d) > 2.0 * (halfSide + 1.0) * (halfSide + 1.0)) continue;
    // Each square straightens up as it opens (a square looks the same every quarter turn).
    float turn = mod(markAngle(n), 1.5707963) * (1.0 - e);
    float c = cos(turn), s = sin(turn);
    vec2 q = abs(vec2(d.x * c + d.y * s, d.y * c - d.x * s));
    float cover = clamp(halfSide - max(q.x, q.y) + 0.5, 0.0, 1.0);
    float v = r / MARK_RADIUS;
    vec3 ink = v < 0.55 ? mix(uInner, uMiddle, v / 0.55) : mix(uMiddle, uOuter, (v - 0.55) / 0.45);
    acc += (1.0 - acc.a) * cover * mix(vec4(ink, 1.0), open, smoothstep(0.2, 0.85, e));
    if (acc.a > 0.996) break;
  }
  // The last of the squares melt into the whole picture.
  acc = mix(acc, open, smoothstep(0.86, 1.0, t));
  fragColor = vec4(acc.rgb / max(acc.a, 1e-4), acc.a);
}`,
  ),
  presets: [
    { name: "On dark", values: { uInner: [1, 0.302, 0.604], uMiddle: [0.753, 0.31, 0.839], uOuter: [0.455, 0.502, 1] } },
    { name: "Ink", values: { uInner: [0.09, 0.09, 0.11], uMiddle: [0.25, 0.25, 0.28], uOuter: [0.45, 0.45, 0.5] } },
    { name: "All at once", values: { uStagger: 0 } },
    { name: "Half open", values: { uAnimate: false, uProgress: 0.5 } },
  ],
};

export const generatingField: ShaderEffect = {
  kind: "shader",
  id: "generating-field",
  name: "Generating field",
  description: "A soft field brewing over a card while a job runs, its motion set by what is being made, with a glowing front that sweeps across as the job gets further along.",
  category: "loader",
  tags: ["loader", "ai", "generating", "progress", "ambient", "overlay", "ui"],
  transparent: true,
  rest: 2,
  source: glsl(
    `// Generating field: an ambient field over a card while a job runs; a front marks how far along it is.
uniform vec3 uColorA;          // @control color default=#818CF8 label="Colour A"
uniform vec3 uColorB;          // @control color default=#C084FC label="Colour B"
uniform vec3 uColorC;          // @control color default=#22D3EE label="Colour C"
uniform int uMotion;           // @control min=0 max=4 default=0 label="Motion (0 image, 1 video, 2 audio, 3 text, 4 vector)"
uniform float uIntensity;      // @control min=0 max=1 default=0.55 label="Intensity"
uniform float uSpeed;          // @control min=0 max=3 default=1 label="Speed"
uniform float uRadius;         // @control min=0 max=64 default=16 label="Corner radius (px)"
uniform bool uAnimate;         // @control default=true label="Animate"
uniform float uProgress;       // @control min=0 max=1 default=0.45 label="Progress (when still)"`,
    HASH,
    NOISE,
    FBM,
    OVER,
    BOX,
    `vec3 palette3(float x) {
  x = fract(x);
  return x < 0.333 ? mix(uColorA, uColorB, x * 3.0) : x < 0.667 ? mix(uColorB, uColorC, x * 3.0 - 1.0) : mix(uColorC, uColorA, x * 3.0 - 2.0);
}

// The field's density (x) and where along the palette it is (y), for each kind of thing being made.
vec2 field(vec2 p, vec2 uv, float t) {
  if (uMotion == 1) {
    // Video: frames scanning down, with a flicker of strips.
    float band = 0.5 + 0.5 * sin(uv.y * 18.0 - t * 4.0);
    float strip = step(0.7, hash12(vec2(floor(uv.y * 24.0), floor(t * 6.0))));
    return vec2(0.25 + 0.55 * band * band + 0.3 * strip, uv.x * 0.5 + t * 0.05);
  }
  if (uMotion == 2) {
    // Audio: waveforms rolling across.
    float w = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float y = 0.5 + 0.18 * sin(uv.x * (6.0 + 3.0 * fi) - t * (2.0 + fi)) * (0.6 + 0.4 * sin(t * 0.7 + fi * 2.0));
      w += exp(-abs(uv.y - y) * 40.0);
    }
    return vec2(0.2 + 0.8 * clamp(w, 0.0, 1.0), uv.x + 0.1 * t);
  }
  if (uMotion == 3) {
    // Text: lines of copy shimmering into place.
    float row = floor(uv.y * 7.0);
    float inRow = smoothstep(0.18, 0.28, fract(uv.y * 7.0)) * smoothstep(0.82, 0.72, fract(uv.y * 7.0));
    float len = 0.55 + 0.4 * hash12(vec2(row, 2.0));
    float shimmer = 0.5 + 0.5 * sin((uv.x - row * 0.07) * 9.0 - t * 3.0);
    return vec2(inRow * step(uv.x, len) * (0.35 + 0.65 * shimmer), row * 0.13 + t * 0.03);
  }
  if (uMotion == 4) {
    // Vector: a grid of points pulsing on and off.
    vec2 g = fract(p * 9.0) - 0.5;
    vec2 id = floor(p * 9.0);
    float pulse = 0.5 + 0.5 * sin(t * 2.0 + hash12(id) * 6.28);
    return vec2(smoothstep(0.16, 0.05, length(g)) * pulse + 0.15 * pulse, hash12(id) + t * 0.05);
  }
  // Image: colour clouds drifting and folding into each other.
  vec2 q = vec2(fbm(p * 2.0 + vec2(0.0, t * 0.2), 4), fbm(p * 2.0 + vec2(5.2, -t * 0.17), 4));
  float f = fbm(p * 2.2 + 1.8 * q + t * 0.05, 4);
  return vec2(smoothstep(0.25, 0.85, f), f + q.x * 0.6);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec2 p = fragCoord / iResolution.y;
  float t = iTime * uSpeed;
  // How far along: the job's progress, or (while it cannot tell) a front that keeps sweeping.
  float level = uAnimate ? fract(iTime / 5.0) * 1.15 - 0.05 : clamp(uProgress, 0.0, 1.0);
  vec2 f = field(p, uv, t);
  float done = smoothstep(level + 0.04, level - 0.04, uv.x);
  float front = exp(-abs(uv.x - level) * iResolution.x / 18.0) * step(0.001, level) * step(level, 0.999);
  // Clipped to the card's rounded corners.
  vec2 hs = 0.5 * iResolution.xy;
  float inside = smoothstep(1.0, -1.0, boxSd(fragCoord - hs, hs, uRadius));
  vec4 acc = vec4(0.0);
  acc = over(acc, palette3(f.y), uIntensity * f.x * (0.35 + 0.65 * done) * inside);
  acc = over(acc, mix(palette3(f.y + 0.3), vec3(1.0), 0.4), front * uIntensity * inside);
  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Image", values: { uMotion: 0, uColorA: [0.51, 0.55, 0.97], uColorB: [0.75, 0.52, 0.99], uColorC: [0.13, 0.83, 0.93] } },
    { name: "Video", values: { uMotion: 1, uColorA: [0.98, 0.45, 0.35], uColorB: [0.98, 0.75, 0.2], uColorC: [0.93, 0.29, 0.6] } },
    { name: "Audio", values: { uMotion: 2, uColorA: [0.2, 0.83, 0.6], uColorB: [0.13, 0.83, 0.93], uColorC: [0.52, 0.8, 0.09] } },
    { name: "Text", values: { uMotion: 3, uColorA: [0.58, 0.64, 0.72], uColorB: [0.39, 0.4, 0.95], uColorC: [0.8, 0.84, 0.88] } },
    { name: "Vector", values: { uMotion: 4, uColorA: [0.93, 0.28, 0.6], uColorB: [0.98, 0.8, 0.08], uColorC: [0.02, 0.71, 0.83] } },
    { name: "Neubrutal", values: { uColorA: [1, 0.16, 0.52], uColorB: [0.98, 0.8, 0.08], uColorC: [0.02, 0.71, 0.83], uIntensity: 0.8, uRadius: 0 } },
  ],
};

export const agentWorkingBorder: ShaderEffect = {
  kind: "shader",
  id: "agent-working-border",
  name: "Agent working border",
  description: "A calm beam of colour gliding round a region's border while an agent works on it, one hue per agent when several work at once.",
  category: "ui",
  tags: ["ai", "agent", "border", "beam", "working", "ui", "overlay", "glow"],
  transparent: true,
  rest: 2,
  source: glsl(
    `// Agent working border: slow beams round a rounded box, one per agent at work.
uniform vec3 uColor1;          // @control color default=#818CF8 label="Agent 1"
uniform vec3 uColor2;          // @control color default=#F472B6 label="Agent 2"
uniform vec3 uColor3;          // @control color default=#34D399 label="Agent 3"
uniform vec3 uColor4;          // @control color default=#FBBF24 label="Agent 4"
uniform int uAgents;           // @control min=1 max=4 default=1 label="Agents"
uniform float uSpeed;          // @control min=0 max=1 default=0.08 label="Laps per second"
uniform float uLength;         // @control min=0.05 max=0.6 default=0.28 label="Beam length"
uniform float uWidth;          // @control min=0.5 max=8 default=1.5 label="Line width (px)"
uniform float uGlow;           // @control min=0 max=1 default=0.5 label="Glow"
uniform float uTrack;          // @control min=0 max=1 default=0.15 label="Border opacity"
uniform float uRadius;         // @control min=0 max=64 default=14 label="Corner radius (px)"
uniform float uInset;          // @control min=0 max=40 default=6 label="Inset (px)"`,
    OVER,
    BOX,
    `vec3 agentColor(int i) {
  return i == 0 ? uColor1 : i == 1 ? uColor2 : i == 2 ? uColor3 : uColor4;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 hs = 0.5 * iResolution.xy;
  vec2 p = fragCoord - hs;
  vec2 b = max(hs - uInset, vec2(1.0));
  float d = boxSd(p, b, min(uRadius, min(b.x, b.y)));
  // Where round the border, 0–1 (angle round the box, stretched to its shape).
  float s = atan(p.y / b.y, p.x / b.x) / 6.28318 + 0.5;
  float line = smoothstep(uWidth, uWidth - 1.0, abs(d));
  float halo = exp(-abs(d) / (6.0 + 10.0 * uGlow)) * uGlow;
  // A faint border all round, in the agents' first colour.
  vec4 acc = over(vec4(0.0), uColor1, uTrack * line);
  int n = clamp(uAgents, 1, 4);
  for (int i = 0; i < 4; i++) {
    if (i >= n) break;
    float head = fract(iTime * uSpeed + float(i) / float(n));
    // Behind the head, fading along the beam's length.
    float behind = fract(head - s);
    float beam = smoothstep(uLength, 0.0, behind) * smoothstep(0.0, 0.015, behind + 0.004);
    vec3 c = agentColor(i);
    acc = over(acc, c, beam * clamp(line + 0.65 * halo, 0.0, 1.0));
  }
  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Three agents", values: { uAgents: 3 } },
    { name: "Single violet", values: { uColor1: [0.66, 0.33, 0.97], uGlow: 0.8 } },
    { name: "Hairline", values: { uWidth: 1, uGlow: 0.15, uTrack: 0.08 } },
    { name: "Neubrutal", values: { uColor1: [1, 0.16, 0.52], uColor2: [0.02, 0.71, 0.83], uColor3: [0.98, 0.8, 0.08], uColor4: [0.75, 0.52, 0.99], uWidth: 4, uGlow: 0, uTrack: 1, uRadius: 0 } },
  ],
};

export const changePulse: ShaderEffect = {
  kind: "shader",
  id: "change-pulse",
  name: "Change pulse",
  description: "A one-shot highlight on an element that just changed: a ring that blooms out from a new one, a sweep across an edited one, a flash that closes in on a removed one.",
  category: "ui",
  tags: ["ui", "highlight", "change", "collaboration", "notification", "overlay", "one-shot"],
  transparent: true,
  loop: 2,
  rest: 1.9,
  source: glsl(
    `// Change pulse: a one-shot highlight round a changed element (uTone 0 created, 1 updated, 2 removed).
uniform int uTone;             // @control min=0 max=2 default=1 label="Tone (0 create, 1 update, 2 remove)"
uniform vec3 uCreate;          // @control color default=#22C55E label="Created"
uniform vec3 uUpdate;          // @control color default=#3B82F6 label="Updated"
uniform vec3 uRemove;          // @control color default=#EF4444 label="Removed"
uniform float uRadius;         // @control min=0 max=64 default=12 label="Corner radius (px)"
uniform float uInset;          // @control min=0 max=64 default=16 label="Element inset (px)"
uniform float uSpread;         // @control min=0 max=64 default=14 label="Ring spread (px)"
uniform float uStrength;       // @control min=0 max=1 default=0.8 label="Strength"
uniform bool uAnimate;         // @control default=true label="Animate"
uniform float uProgress;       // @control min=0 max=1 default=1 label="Progress (when still)"`,
    OVER,
    BOX,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float t = uAnimate ? smoothstep(0.0, 0.85, fract(iTime / 2.0)) : clamp(uProgress, 0.0, 1.0);
  vec2 hs = 0.5 * iResolution.xy;
  vec2 p = fragCoord - hs;
  vec2 b = max(hs - uInset, vec2(1.0));
  float r = min(uRadius, min(b.x, b.y));
  vec3 c = uTone == 0 ? uCreate : uTone == 2 ? uRemove : uUpdate;
  float fade = 1.0 - t;
  vec4 acc = vec4(0.0);
  if (uTone == 2) {
    // Removed: a flash over the element that closes in to nothing.
    float d = boxSd(p, b * (1.0 - 0.25 * t), r);
    float fill = smoothstep(1.0, -1.0, d) * 0.35 * fade * fade;
    float ring = exp(-abs(d) / 2.0) * fade;
    acc = over(acc, c, fill * uStrength);
    acc = over(acc, c, ring * uStrength);
  } else if (uTone == 0) {
    // Created: a ring blooms out from the element's edge, with a soft fill flash.
    float d = boxSd(p, b, r);
    float grow = uSpread * (1.0 - (1.0 - t) * (1.0 - t));
    float ring = exp(-abs(d - grow) / (1.5 + 3.0 * t)) * fade;
    float fill = smoothstep(1.0, -1.0, d) * 0.22 * fade * fade * fade;
    acc = over(acc, c, fill * uStrength);
    acc = over(acc, c, ring * uStrength);
  } else {
    // Updated: the border lights up and a band of light sweeps across.
    float d = boxSd(p, b, r);
    float inside = smoothstep(1.0, -1.0, d);
    float x = (fragCoord.x - uInset) / max(2.0 * b.x, 1.0);
    float band = exp(-pow((x - mix(-0.2, 1.2, t)) * 6.0, 2.0)) * inside * 0.3;
    float ring = exp(-abs(d) / 2.0) * sin(3.14159 * t);
    acc = over(acc, c, band * uStrength);
    acc = over(acc, c, ring * uStrength);
  }
  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Created", values: { uTone: 0 } },
    { name: "Updated", values: { uTone: 1 } },
    { name: "Removed", values: { uTone: 2 } },
    { name: "Collaborator", values: { uTone: 1, uUpdate: [0.93, 0.28, 0.6] } },
  ],
};

export const cardCompleteBurst: ShaderEffect = {
  kind: "shader",
  id: "card-complete-burst",
  name: "Card complete burst",
  description: "A small burst of sparks and a ring popping from a point on a card's edge when a task is done, sized for a list item rather than a whole screen.",
  category: "pyrotechnics",
  tags: ["pyro", "celebration", "success", "burst", "sparks", "ui", "overlay", "one-shot"],
  transparent: true,
  loop: 1.6,
  rest: 0.5,
  source: glsl(
    `// Card complete burst: sparks and a ring from a point on a card's edge, then gone.
uniform vec2 uOrigin;          // @control min=0 max=1 default=0.9,0.5 label="Origin (0–1)"
uniform vec3 uColor1;          // @control color default=#22C55E label="Colour 1"
uniform vec3 uColor2;          // @control color default=#FACC15 label="Colour 2"
uniform vec3 uColor3;          // @control color default=#38BDF8 label="Colour 3"
uniform float uSize;           // @control min=0.2 max=1.5 default=0.7 label="Size"
uniform int uSparks;           // @control min=6 max=24 default=16 label="Sparks"
uniform bool uAnimate;         // @control default=true label="Animate"
uniform float uProgress;       // @control min=0 max=1 default=0.35 label="Progress (when still)"`,
    HASH,
    OVER,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float t = uAnimate ? fract(iTime / 1.6) / 0.9 : clamp(uProgress, 0.0, 1.0);
  float unit = iResolution.y * uSize;
  vec2 o = uOrigin * iResolution.xy;
  vec2 p = (fragCoord - o) / unit;
  vec4 acc = vec4(0.0);
  if (t > 1.0) {
    fragColor = vec4(0.0);
    return;
  }
  float fade = 1.0 - smoothstep(0.55, 1.0, t);
  // A ring popping out.
  float rr = 0.45 * (1.0 - pow(1.0 - min(t * 1.6, 1.0), 3.0));
  float ring = exp(-abs(length(p) - rr) * unit / 2.5) * (1.0 - smoothstep(0.1, 0.6, t));
  acc = over(acc, uColor1, ring);
  // Sparks reach at most 1.2 out and fall 0.25: nothing to draw past that.
  if (length(p) > 1.6) {
    fragColor = unpremultiply(acc);
    return;
  }
  int n = clamp(uSparks, 6, 24);
  for (int i = 0; i < 24; i++) {
    if (i >= n) break;
    float fi = float(i);
    float a = fi / float(n) * 6.28318 + 0.4 * (hash12(vec2(fi, 1.0)) - 0.5);
    float speed = 0.6 + 0.6 * hash12(vec2(fi, 2.0));
    float dist = speed * (1.0 - pow(1.0 - t, 2.5));
    vec2 dir = vec2(cos(a), sin(a));
    // Each spark a short streak along its path, falling a little.
    vec2 head = dir * dist + vec2(0.0, -0.25 * t * t);
    vec2 tail = dir * max(dist - 0.12 * (1.0 - t), 0.0) + vec2(0.0, -0.25 * t * t);
    vec2 pa = p - tail;
    vec2 ba = head - tail;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
    float seg = length(pa - ba * h) * unit;
    float w = 1.6 + 1.2 * hash12(vec2(fi, 3.0));
    float k = smoothstep(w, w - 1.0, seg) * fade;
    float pick = hash12(vec2(fi, 4.0));
    vec3 c = pick < 0.33 ? uColor1 : pick < 0.66 ? uColor2 : uColor3;
    acc = over(acc, c, k);
  }
  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Centre", values: { uOrigin: [0.5, 0.5] } },
    { name: "Left edge", values: { uOrigin: [0.06, 0.5] } },
    { name: "Gold", values: { uColor1: [0.98, 0.75, 0.14], uColor2: [1, 0.93, 0.55], uColor3: [0.98, 0.55, 0.2] } },
    { name: "Neubrutal", values: { uColor1: [1, 0.16, 0.52], uColor2: [0.98, 0.8, 0.08], uColor3: [0.02, 0.71, 0.83] } },
  ],
};

export const dragoverAttract: ShaderEffect = {
  kind: "shader",
  id: "dragover-attract",
  name: "Dragover attract",
  description: "A dashed drop zone whose border bulges toward the pointer while something is dragged over it, and ripples out from where the item lands.",
  category: "interaction",
  tags: ["interactive", "hover", "click", "drop-zone", "upload", "ui", "overlay"],
  transparent: true,
  source: glsl(
    `// Dragover attract: a drop zone pulled toward the pointer (iPointer or uHover/uTarget), rippling where it lands (iClicks or uLanded).
uniform vec3 uColor;           // @control color default=#6366F1 label="Colour"
uniform vec3 uFill;            // @control color default=#EEF2FF label="Fill"
uniform float uRadius;         // @control min=0 max=64 default=16 label="Corner radius (px)"
uniform float uInset;          // @control min=4 max=48 default=14 label="Inset (px)"
uniform float uPull;           // @control min=0 max=40 default=14 label="Pull (px)"
uniform float uDash;           // @control min=4 max=40 default=12 label="Dash (px)"
uniform float uHover;          // @control min=0 max=1 default=0 label="Dragged over (for drag events)"
uniform vec2 uTarget;          // @control min=0 max=1 default=0.5,0.5 label="Drag point (0–1, for drag events)"
uniform float uLanded;         // @control min=0 max=1 default=0 label="Landing ripple (0–1, for drop events)"
uniform bool uDemo;            // @control default=true label="Demo when idle"`,
    HASH,
    OVER,
    BOX,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 hs = 0.5 * iResolution.xy;
  vec2 b = max(hs - uInset, vec2(4.0));
  float r = min(uRadius, min(b.x, b.y));
  // Where the dragged thing is and how much it is over the zone: the pointer, the host's drag events, or the idle demo.
  float demoPhase = fract(iTime / 4.0);
  vec2 demo = hs + b * 0.6 * vec2(sin(iTime * 0.9), 0.6 * sin(iTime * 1.3));
  float demoOn = uDemo && iPointer.z <= 0.0 && uHover <= 0.0 ? smoothstep(0.0, 0.15, demoPhase) * smoothstep(0.8, 0.65, demoPhase) : 0.0;
  float over_ = max(max(clamp(iPointer.z, 0.0, 1.0), uHover), demoOn);
  vec2 at = iPointer.z > 0.0 ? iPointer.xy : uHover > 0.0 ? uTarget * iResolution.xy : demo;
  // The border bulges toward that point: the box pushed out where it is near.
  vec2 p = fragCoord - hs;
  float near = exp(-pow(length(fragCoord - at) / (0.35 * min(b.x, b.y) + 40.0), 2.0));
  float d = boxSd(p, b + uPull * over_ * near, r);
  // Dashes round the border, marching while dragged over.
  float s = atan(p.y, p.x) * length(b) / 1.2;
  float dash = step(0.5, fract((s - iTime * 30.0 * over_) / (2.0 * uDash)));
  float line = smoothstep(2.0, 1.0, abs(d)) * mix(dash, 1.0, over_ * 0.6);
  vec4 acc = vec4(0.0);
  acc = over(acc, uFill, smoothstep(1.0, -1.0, d) * (0.15 + 0.55 * over_));
  acc = over(acc, uColor, line * (0.55 + 0.45 * over_));
  // Where something lands: rings out from the latest click, the host's uLanded, or the demo's drop.
  vec2 landAt = at;
  float landAge = -1.0;
  if (iClicks[0].w > 0.5) {
    landAt = iClicks[0].xy;
    landAge = (iTime - iClicks[0].z) / 0.9;
  } else if (uLanded > 0.0) {
    landAge = uLanded;
    landAt = uTarget * iResolution.xy;
  } else if (uDemo && iPointer.z <= 0.0) {
    landAge = (demoPhase - 0.65) / 0.3;
    landAt = demo;
  }
  if (landAge > 0.0 && landAge < 1.0) {
    float rr = landAge * length(b) * 1.2;
    float ring = exp(-abs(length(fragCoord - landAt) - rr) / 3.0) * (1.0 - landAge) * smoothstep(1.0, -1.0, d);
    acc = over(acc, uColor, ring * 0.8);
  }
  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Mint", values: { uColor: [0.06, 0.73, 0.51], uFill: [0.93, 0.99, 0.96] } },
    { name: "Strong pull", values: { uPull: 32 } },
    { name: "Dark", values: { uColor: [0.65, 0.7, 1], uFill: [0.12, 0.14, 0.24] } },
    { name: "Neubrutal", values: { uColor: [0.04, 0.04, 0.04], uFill: [0.98, 0.8, 0.08], uRadius: 0, uDash: 16 } },
  ],
};

export const arcaneBlockTransform: ShaderEffect = {
  kind: "shader",
  id: "arcane-block-transform",
  name: "Arcane block transform",
  description:
    "A rounded region flashes with a diagonal conversion sheen, a lit callout bar and racing border glints while glowing square sparkles pop off its edges.",
  category: "ui",
  tags: ["ui", "ai", "agent", "magic", "callout", "border", "highlight", "sparkle", "overlay", "one-shot"],
  transparent: true,
  loop: 2.2,
  rest: 1.1,
  source: glsl(
    `// Arcane block transform: a glowing rounded-rect border and callout bar trace around a UI block with an interior light sweep and bursting square sparkles.
uniform bool uAnimate;          // @control default=true label="Animate"
uniform float uProgress;        // @control min=0 max=1 default=0.55 label="Progress"
uniform vec2 uBoxSize;          // @control min=0.1 max=1 default=0.86,0.56 label="Box size"
uniform vec2 uBoxOffset;        // @control min=-0.5 max=0.5 default=0.0,-0.13 label="Box offset"
uniform float uRadius;          // @control min=0 max=40 default=10 label="Corner radius (px)"
uniform float uLineWidth;       // @control min=0.5 max=6 default=1.8 label="Border width (px)"
uniform vec3 uPrimary;          // @control color default=#38BDF8 label="Primary glow"
uniform vec3 uSecondary;        // @control color default=#818CF8 label="Secondary glow"
uniform vec3 uAccent;           // @control color default=#F472B6 label="Sparkle accent"
uniform float uSweep;           // @control min=0 max=1.5 default=0.95 label="Interior sweep"
uniform int uParticles;         // @control min=0 max=28 default=24 label="Burst squares"
uniform vec3 uBackground;       // @control color default=#101218 label="Background"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=0 label="Background opacity"`,
    HASH,
    OVER,
    BOX,
    `vec2 boxPerimeterPoint(float s, vec2 b) {
  float perim = 4.0 * (b.x + b.y);
  float d = fract(s) * perim;
  if (d < 2.0 * b.x) return vec2(-b.x + d, b.y);
  d -= 2.0 * b.x;
  if (d < 2.0 * b.y) return vec2(b.x, b.y - d);
  d -= 2.0 * b.y;
  if (d < 2.0 * b.x) return vec2(b.x - d, -b.y);
  d -= 2.0 * b.x;
  return vec2(-b.x, -b.y + d);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float prog = uAnimate ? smoothstep(0.0, 0.9, fract(iTime / 2.2)) : clamp(uProgress, 0.0, 1.0);

  vec2 center = (0.5 + uBoxOffset) * iResolution.xy;
  vec2 p = fragCoord - center;
  vec2 b = max(0.5 * uBoxSize * iResolution.xy, vec2(8.0));
  float rad = min(uRadius, min(b.x, b.y));
  float d = boxSd(p, b, rad);

  float inside = smoothstep(1.2, -1.2, d);
  float line = smoothstep(uLineWidth, max(0.0, uLineWidth - 1.1), abs(d));

  float appear = smoothstep(0.18, 0.4, prog);
  float flash = sin(smoothstep(0.24, 0.62, prog) * 3.14159);
  float borderAlpha = appear * (0.55 + 0.45 * flash);

  vec4 acc = vec4(0.0);
  if (inside > 0.001 && appear > 0.001) {
    vec2 localUv = (p / (2.0 * b)) + 0.5;
    float sweepT = smoothstep(0.26, 0.60, prog);
    float sweepPos = mix(-0.35, 1.35, sweepT);
    float diag = localUv.x * 0.78 + (1.0 - localUv.y) * 0.35;
    float wedge = smoothstep(0.22, 0.0, diag - sweepPos) * smoothstep(-0.38, 0.0, diag - sweepPos);
    float sweepEnvelope = sin(sweepT * 3.14159);
    float fillTint = appear * (0.12 + 0.18 * flash) + wedge * sweepEnvelope * 0.45 * uSweep;

    float leftBar = smoothstep(1.5, -0.5, p.x - (-b.x + 4.5)) * inside * appear;
    vec3 fillCol = mix(uPrimary * 0.45, uPrimary * 1.05 + vec3(0.12), wedge * sweepEnvelope);
    acc = over(acc, fillCol, clamp(inside * fillTint, 0.0, 1.0));
    if (leftBar > 0.001) {
      acc = over(acc, mix(uPrimary, vec3(0.88, 0.96, 1.0), 0.35), clamp(leftBar * (0.75 + 0.25 * flash), 0.0, 1.0));
    }
  }

  if (abs(d) < 48.0 && borderAlpha > 0.001) {
    float halo = exp(-abs(d) / 7.5);
    acc = over(acc, mix(uPrimary, uSecondary, 0.3), clamp(halo * 0.34 * borderAlpha, 0.0, 1.0));
  }

  if (line > 0.001 && appear > 0.001) {
    float angleNorm = fract(atan(p.y / b.y, p.x / b.x) / 6.28318 + 0.5);
    float headA = fract(prog * 1.1);
    float headB = fract(headA + 0.5);
    float beam = max(
      smoothstep(0.28, 0.0, fract(headA - angleNorm)),
      smoothstep(0.28, 0.0, fract(headB - angleNorm))
    ) * appear;
    vec3 borderCol = mix(uPrimary * 0.85, vec3(0.92, 0.97, 1.0), beam * 0.55);
    acc = over(acc, borderCol, clamp(line * borderAlpha + beam * line * 0.4, 0.0, 1.0));
  }

  float burstT = smoothstep(0.32, 1.0, prog);
  if (burstT > 0.005 && d > -45.0 && d < 120.0) {
    int nPart = clamp(uParticles, 0, 28);
    for (int i = 0; i < 28; i++) {
      if (i >= nPart) break;
      float fi = float(i);
      vec2 r1 = hash22(vec2(fi * 3.91 + 1.3, fi * 7.13 + 2.7));
      vec2 r2 = hash22(vec2(fi * 5.23 + 4.1, fi * 1.87 + 6.9));

      float delay = r1.x * 0.26;
      float lt = clamp((burstT - delay) / max(1.0 - delay, 0.01), 0.0, 1.0);
      if (lt <= 0.001) continue;

      vec2 edgePt = boxPerimeterPoint(r1.y, b);
      vec2 outDir = normalize(edgePt + vec2(0.001));
      float push = (10.0 + 44.0 * r2.x) * (1.0 - (1.0 - lt) * (1.0 - lt));
      vec2 partPos = edgePt + outDir * push + vec2((r2.y - 0.5) * 24.0 * lt, (r1.x - 0.3) * 16.0 * lt);

      vec2 rel = p - partPos;
      if (abs(rel.x) > 30.0 || abs(rel.y) > 30.0) continue;

      float ang = r2.x * 6.28318 + lt * 2.1;
      float ca = cos(ang);
      float sa = sin(ang);
      vec2 q = vec2(rel.x * ca + rel.y * sa, -rel.x * sa + rel.y * ca);

      float sz = mix(3.5, 9.5, r2.y) * smoothstep(0.0, 0.14, lt);
      float sd = boxSd(q, vec2(sz * 0.5), sz * 0.28);
      float pRim = smoothstep(1.5, 0.0, abs(sd));
      float pFill = smoothstep(1.2, -1.2, sd) * 0.62;
      float pGlow = exp(-max(sd, 0.0) / 4.2) * 0.45;
      float fade = 1.0 - smoothstep(0.68, 1.0, lt) * 0.62;

      vec3 pCol = r1.x > 0.86 ? uAccent : mix(uPrimary, uSecondary, r2.y * 0.55);
      pCol = mix(pCol, vec3(0.94, 0.98, 1.0), pRim * 0.6 + pFill * 0.3);
      acc = over(acc, pCol, clamp((pRim + pFill + pGlow) * fade, 0.0, 1.0));
    }
  }

  float bgA = clamp(uBackgroundAlpha, 0.0, 1.0);
  vec4 outPremul = vec4(acc.rgb + uBackground * bgA * (1.0 - acc.a), acc.a + bgA * (1.0 - acc.a));
  vec3 outRgb = outPremul.a > 1e-4 ? outPremul.rgb / outPremul.a : uBackground;
  fragColor = vec4(clamp(outRgb, 0.0, 1.0), clamp(outPremul.a, 0.0, 1.0));
}`,
  ),
  presets: [
    { name: "Callout blue", values: { uPrimary: [0.22, 0.74, 0.97], uSecondary: [0.51, 0.55, 0.97] } },
    { name: "Arcane violet", values: { uPrimary: [0.66, 0.33, 0.97], uSecondary: [0.96, 0.45, 0.71], uAccent: [0.22, 0.74, 0.97] } },
    { name: "Emerald check", values: { uPrimary: [0.2, 0.83, 0.6], uSecondary: [0.13, 0.83, 0.93], uAccent: [0.98, 0.8, 0.08] } },
    { name: "With background", values: { uBackgroundAlpha: 1 } },
  ],
};

export const momentShaders: ShaderEffect[] = [denoiseReveal, bloomReveal, generatingField, agentWorkingBorder, changePulse, cardCompleteBurst, dragoverAttract, arcaneBlockTransform];
