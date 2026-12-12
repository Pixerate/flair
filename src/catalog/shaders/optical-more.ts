import { glsl, HASH, ROTATE } from "../glsl.js";
import { SAMPLE_IMAGES, textImage } from "../images.js";
import type { ShaderEffect } from "../types.js";
import { BACKDROP_CONTROLS, PICTURE } from "./image.js";
import { LUMA, PATTERN_AA } from "./optical.js";

/*
 * More optical illusions: motion the eye makes up (a motion aftereffect,
 * stepping feet, a shape only motion shows, a sphere of dots whose spin flips),
 * depth and shape (a magic-eye stereogram, a Penrose triangle, the Fraser
 * spiral, Pinna's rings) and brightness (the checker shadow, a grey bar on a
 * gradient, colours that fade while you fix your gaze). Every effect here is
 * tagged "optical" and "illusion", like those in `optical.ts`.
 *
 * Kept gentle, as there: none flashes. The aftereffect's spiral alternates
 * under 3 times a second at any setting (arms × turns a second ≤ 2.8), it and
 * the proofs switch once a cycle with an ease, and moving patterns take two
 * seconds or more a cycle. Benham's top and the lilac chaser are left out:
 * they only work by flickering.
 */

/**
 * Pattern helpers with a footprint given rather than measured, for polar
 * patterns where `fwidth` breaks along the seam `atan` wraps at:
 * - `bandW(v, duty, w)`: like `bandAA`, over a footprint of w periods; fades to
 *   its average where the stripes are too fine to draw;
 * - `checkerW(p, w)`: like `checkerAA`, over a footprint of w cells.
 */
const PATTERN_W = `
float bandW(float v, float duty, float w) {
  float e = max(w, 1e-4) * 0.75;
  float x = abs(fract(v) - 0.5);
  float b = 1.0 - smoothstep(0.5 * duty - e, 0.5 * duty + e, x);
  return mix(b, duty, smoothstep(0.2, 0.45, w));
}

float checkerW(vec2 p, vec2 w) {
  w = max(w, vec2(1e-4));
  vec2 i = 2.0 * (abs(fract((p - 0.5 * w) * 0.5) - 0.5) - abs(fract((p + 0.5 * w) * 0.5) - 0.5)) / w;
  return 0.5 - 0.5 * i.x * i.y;
}`.trim();

/**
 * `maskAt(p)`: the alpha of the shape in `uMask` (a word by default) placed
 * `uSize` of the frame high at frame point p (height 1, centred), or a
 * rounded square while there is none.
 */
const MASK = `
float maskAt(vec2 p) {
  vec2 size = vec2(textureSize(uMask, 0));
  if (size.x <= 1.0) {
    vec2 q = abs(p) - 0.18 * uSize;
    return step(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.08 * uSize, 0.0);
  }
  float aspect = size.x / size.y;
  float h = min(uSize, iResolution.x / iResolution.y * uSize / aspect);
  vec2 uv = p / vec2(h * aspect, h) + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
  return texture(uMask, uv).a;
}`.trim();

/** `fixation(p, px, tt, stare, after)`: the red dot and its countdown ring, over the picture (`uDot`, `uDotSize`, `uCountdown`). */
const FIXATION = `
vec3 fixation(vec3 col, vec2 p, float px, float tt, float stare, float after) {
  float d = length(p);
  col = mix(col, uDot, 1.0 - smoothstep(uDotSize - px, uDotSize + px, d));
  if (uCountdown) {
    float ring = 1.0 - smoothstep(px, 2.0 * px, abs(d - uDotSize * 2.6));
    float around = fract(atan(p.x, p.y) / 6.28318);
    float left = 1.0 - clamp(tt / stare, 0.0, 1.0);
    col = mix(col, uDot, 0.85 * ring * step(around, left) * (1.0 - after));
  }
  return col;
}`.trim();

export const motionAftereffect: ShaderEffect = {
  kind: "shader",
  id: "motion-aftereffect",
  name: "Motion aftereffect",
  description:
    "Stare at the dot in a turning black and white spiral while a ring counts down; when it gives way to a still picture, the picture seems to swirl and shrink (or swell) the other way for a few seconds.",
  category: "optical",
  video: "stills",
  tags: ["optical", "illusion", "waterfall-illusion", "spiral", "stare", "hypnotic", "image"],
  loop: 21,
  source: glsl(
    `// Motion aftereffect: a turning spiral to stare at, then the still picture, which the tired eye sets moving.
uniform sampler2D uImage;   // @control wrap=mirror default=${SAMPLE_IMAGES.city} label="Image"
uniform float uStare;       // @control min=5 max=30 default=15 label="Stare (s)"
uniform float uAfter;       // @control min=2 max=15 default=6 label="Still picture (s)"
uniform int uArms;          // @control min=1 max=4 default=2 label="Spiral arms"
uniform float uTurns;       // @control min=0.05 max=0.7 default=0.4 label="Turns a second"
uniform bool uInward;       // @control default=false label="Spin inward"
uniform vec3 uInk;          // @control color default=#111111 label="Spiral ink"
uniform vec3 uPaper;        // @control color default=#F4F1EA label="Spiral paper"
uniform vec3 uDot;          // @control color default=#FF2D2D label="Dot"
uniform float uDotSize;     // @control min=0.004 max=0.03 default=0.01 label="Dot size"
uniform bool uCountdown;    // @control default=true label="Countdown ring"
${BACKDROP_CONTROLS}`,
    PICTURE,
    PATTERN_W,
    FIXATION,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float px = 1.0 / iResolution.y;
  vec2 p = (fragCoord - 0.5 * iResolution.xy) * px;
  float tt = mod(iTime, uStare + uAfter);
  float after = smoothstep(uStare, uStare + 0.12, tt);
  // A point sees arms × turns stripes a second pass it: under 3 at any setting.
  float r = length(p);
  float arms = float(uArms);
  float v = arms * atan(p.y, p.x) / 6.28318 + r * 6.0 + (uInward ? 1.0 : -1.0) * arms * uTurns * iTime;
  float w = (arms / (6.28318 * max(r, px)) + 6.0) * px;
  vec3 spiral = mix(uPaper, uInk, bandW(v, 0.5, w));
  vec4 pic = pictureRGBA(uImage, uv);
  // The spiral fills the picture's own shape, so a cut-out keeps its clear surround.
  vec3 col = mix(spiral, pic.rgb, after);
  col = fixation(col, p, px, tt, uStare, after);
  fragColor = vec4(col, pic.a);
}`,
  ),
  presets: [
    { name: "Inward", values: { uInward: true } },
    { name: "Quick", values: { uStare: 8, uAfter: 4 } },
    { name: "Four arms", values: { uArms: 4, uTurns: 0.25 } },
    { name: "Portrait", values: { uImage: SAMPLE_IMAGES.portrait } },
  ],
};

export const steppingFeet: ShaderEffect = {
  kind: "shader",
  id: "stepping-feet",
  name: "Stepping feet",
  description:
    "A dark block and a light block gliding across black and white stripes at one steady speed, yet seeming to take turns to step forward like a pair of feet; fade the stripes and they glide together.",
  category: "optical",
  tags: ["optical", "illusion", "stepping-feet", "stripe", "motion", "minimal", "background"],
  loop: 8,
  source: glsl(
    `// Stepping feet: two blocks at one constant speed over stripes; each edge's contrast comes and goes, so they seem to step.
uniform vec3 uInk;              // @control color default=#111111 label="Stripe ink"
uniform vec3 uPaper;            // @control color default=#F2F2F2 label="Stripe paper"
uniform vec3 uDark;             // @control color default=#1D3C8F label="Dark block"
uniform vec3 uLight;            // @control color default=#F5D33A label="Light block"
uniform float uStripes;         // @control min=10 max=80 default=40 label="Stripes (across)"
uniform float uBlock;           // @control min=0.06 max=0.4 default=0.16 label="Block length"
uniform float uStripeContrast;  // @control min=0 max=1 default=1 label="Stripe contrast"
uniform float uSeconds;         // @control min=3 max=20 default=8 label="Seconds to cross"`,
    PATTERN_AA,
    `float block(vec2 q, float x0, float y0, float px) {
  vec2 lo = vec2(x0, y0);
  vec2 hi = vec2(x0 + uBlock, y0 + 0.1);
  vec2 inside = smoothstep(lo - px, lo + px, q) * (1.0 - smoothstep(hi - px, hi + px, q));
  return inside.x * inside.y;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / iResolution.y;
  float aspect = iResolution.x * px;
  vec2 q = fragCoord * px;
  vec3 stripes = mix(uPaper, uInk, bandAA(fragCoord.x / iResolution.x * uStripes, 0.5));
  vec3 col = mix(0.5 * (uPaper + uInk), stripes, uStripeContrast);
  float x0 = fract(iTime / uSeconds) * (aspect + uBlock) - uBlock;
  col = mix(col, uDark, block(q, x0, 0.58, px));
  col = mix(col, uLight, block(q, x0, 0.32, px));
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "No stripes (they glide)", values: { uStripeContrast: 0 } },
    { name: "Fine stripes", values: { uStripes: 70, uBlock: 0.1 } },
    { name: "Slow", values: { uSeconds: 16 } },
    { name: "Red and green", values: { uDark: [0.6, 0.08, 0.12], uLight: [0.55, 0.9, 0.5] } },
  ],
};

export const hiddenInMotion: ShaderEffect = {
  kind: "shader",
  id: "hidden-in-motion",
  name: "Hidden in motion",
  description:
    "A field of black and white noise where a word or logo, made of the same noise, can only be seen while it moves: it glides into view, then vanishes into the noise the moment it stops.",
  category: "optical",
  video: "none",
  tags: ["optical", "illusion", "motion", "noise", "static", "reveal", "text", "logo", "mask"],
  source: glsl(
    `// Hidden in motion: the shape's noise slides while the field's stays put; still, nothing tells them apart.
uniform sampler2D uMask;   // @control wrap=clamp default=${textImage("HIDDEN")} label="Shape (its alpha)"
uniform float uSize;       // @control min=0.2 max=1 default=0.8 label="Shape size"
uniform float uGrain;      // @control min=1 max=8 default=3 label="Grain (px)"
uniform float uSpeed;      // @control min=10 max=200 default=50 label="Speed (px/s)"
uniform float uAngle;      // @control min=0 max=360 default=0 label="Direction (°)"
uniform float uMove;       // @control min=1 max=10 default=4 label="Moving (s)"
uniform float uHold;       // @control min=0 max=10 default=3 label="Still (s)"
uniform vec3 uInk;         // @control color default=#111111 label="Ink"
uniform vec3 uPaper;       // @control color default=#EDEDED label="Paper"
uniform float uHint;       // @control min=0 max=1 default=0 label="Show the shape"`,
    HASH,
    MASK,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  // Distance travelled so far, so the noise never jumps back (a jump would show the shape for a frame).
  float period = uMove + uHold;
  float travelled = (floor(iTime / period) * uMove + min(mod(iTime, period), uMove)) * uSpeed;
  float a = radians(uAngle);
  float inside = step(0.5, maskAt(p));
  vec2 offset = inside * travelled * vec2(cos(a), sin(a));
  vec2 cell = floor((fragCoord - offset) / uGrain) + inside * vec2(37.0, 91.0);
  vec3 col = mix(uPaper, uInk, step(0.5, hash12(cell)));
  col = mix(col, col * vec3(1.0, 0.45, 0.45) + vec3(0.25, 0.0, 0.0), uHint * inside);
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "Showing the shape", values: { uHint: 0.6 } },
    { name: "Fine grain", values: { uGrain: 2, uSpeed: 40 } },
    { name: "Upward", values: { uAngle: 90 } },
    { name: "Logo", values: { uMask: SAMPLE_IMAGES.logo, uSize: 0.6 } },
  ],
};

export const kineticDepth: ShaderEffect = {
  kind: "shader",
  id: "kinetic-depth",
  name: "Kinetic depth",
  description:
    "A sphere of identical dots turning in space, with nothing to say which dots are in front, so its spin seems to flip direction from one moment to the next; turn on depth shading and it settles.",
  category: "optical",
  tags: ["optical", "illusion", "ambiguous", "sphere", "dots", "3d", "rotation", "minimal", "background"],
  loop: 10,
  source: glsl(
    `// Kinetic depth: dots on a turning sphere seen straight on, front and back drawn alike.
uniform vec3 uBackground; // @control color default=#0B0B10 label="Background"
uniform vec3 uDot;        // @control color default=#F2F2F2 label="Dots"
uniform float uBands;     // @control min=8 max=40 default=18 label="Dot rows"
uniform float uDotSize;   // @control min=0.003 max=0.02 default=0.008 label="Dot size"
uniform float uRadius;    // @control min=0.2 max=0.48 default=0.4 label="Sphere size"
uniform float uSeconds;   // @control min=4 max=30 default=10 label="Seconds a turn"
uniform float uDepthCue;  // @control min=0 max=1 default=0 label="Depth shading"`,
    HASH,
    `// The dot of row band and column col on the unit sphere, in the sphere's own frame.
vec3 dotAt(float band, float col, float bands) {
  float lat = ((band + 0.5) / bands - 0.5) * 3.14159;
  float n = max(1.0, floor(2.0 * bands * cos(lat)));
  float c = mod(col, n);
  vec2 jitter = hash22(vec2(band, c)) - 0.5;
  float lon = (c + 0.5 + 0.6 * jitter.x) / n * 6.28318;
  lat += 0.6 * jitter.y * 3.14159 / bands;
  return vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y / uRadius;
  float spin = iTime / uSeconds * 6.28318;
  float cs = cos(spin);
  float sn = sin(spin);
  float size = uDotSize / uRadius;
  float lit = 0.0;
  if (dot(p, p) < 1.0 + 4.0 * size) {
    float bands = floor(uBands);
    float zs = sqrt(max(1.0 - dot(p, p), 0.0));
    // The front and back of the sphere under this point, each turned back into the sphere's frame to find its dots.
    for (int side = 0; side < 2; side++) {
      vec3 s = vec3(p, side == 0 ? zs : -zs);
      vec3 o = vec3(cs * s.x + sn * s.z, s.y, -sn * s.x + cs * s.z);
      float lat = asin(clamp(o.y, -1.0, 1.0));
      float band = floor((lat / 3.14159 + 0.5) * bands);
      for (int db = -1; db <= 1; db++) {
        float b = clamp(band + float(db), 0.0, bands - 1.0);
        float latc = ((b + 0.5) / bands - 0.5) * 3.14159;
        float n = max(1.0, floor(2.0 * bands * cos(latc)));
        float col = floor(fract(atan(o.z, o.x) / 6.28318) * n);
        for (int dc = -1; dc <= 1; dc++) {
          vec3 d = dotAt(b, col + float(dc), bands);
          // Back into view: turn the dot with the sphere, and see it straight on.
          vec3 v = vec3(cs * d.x - sn * d.z, d.y, sn * d.x + cs * d.z);
          float m = 1.0 - smoothstep(size * 0.7, size, length(p - v.xy));
          lit = max(lit, m * mix(1.0, 0.35 + 0.65 * (0.5 + 0.5 * v.z), uDepthCue));
        }
      }
    }
  }
  fragColor = vec4(mix(uBackground, uDot, lit), 1.0);
}`,
  ),
  presets: [
    { name: "Depth shading (no flip)", values: { uDepthCue: 1 } },
    { name: "Dense", values: { uBands: 30, uDotSize: 0.005 } },
    { name: "Ink on paper", values: { uBackground: [0.96, 0.95, 0.92], uDot: [0.08, 0.08, 0.08] } },
    { name: "Slow", values: { uSeconds: 20 } },
  ],
};

export const autostereogram: ShaderEffect = {
  kind: "shader",
  id: "autostereogram",
  name: "Autostereogram",
  description:
    "A magic-eye picture: a field of coloured dots repeating across the frame, hiding a word or shape in depth that stands out when you look through the screen (or cross your eyes, with negative depth).",
  category: "optical",
  video: "none",
  tags: ["optical", "illusion", "stereogram", "magic-eye", "3d", "stereo", "dots", "retro", "text", "logo", "mask"],
  source: glsl(
    `// Autostereogram: each point copies the dot one repeat to its left, a repeat that shortens where the shape stands out.
uniform sampler2D uMask;    // @control wrap=clamp default=${textImage("3D")} label="Hidden shape (its alpha)"
uniform float uSize;        // @control min=0.2 max=1 default=0.6 label="Shape size"
uniform float uRepeats;     // @control min=5 max=14 default=9 label="Repeats across"
uniform float uDepth;       // @control min=-1 max=1 default=0.6 label="Depth (negative: cross-eyed)"
uniform float uGrain;       // @control min=1 max=6 default=2 label="Dot size (px)"
uniform vec3 uColourA;      // @control color default=#E63946 label="Colour A"
uniform vec3 uColourB;      // @control color default=#F1C453 label="Colour B"
uniform vec3 uColourC;      // @control color default=#2A9D8F label="Colour C"
uniform float uHint;        // @control min=0 max=1 default=0 label="Show the shape"`,
    HASH,
    MASK,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float period = iResolution.x / uRepeats;
  float shift = 0.12 * period * uDepth;
  // Walk left a repeat at a time (shorter where the shape is) to the first repeat, whose dots are the pattern.
  float x = fragCoord.x;
  for (int i = 0; i < 40; i++) {
    if (x < period) break;
    vec2 q = (vec2(x - 0.5 * period, fragCoord.y) - 0.5 * iResolution.xy) / iResolution.y;
    x -= period - maskAt(q) * shift;
  }
  vec2 cell = vec2(floor(mod(x, period) / uGrain), floor(fragCoord.y / uGrain));
  float n = hash12(cell);
  vec3 col = n < 0.34 ? uColourA : (n < 0.67 ? uColourB : uColourC);
  col *= 0.45 + 0.55 * hash12(cell + 17.0);
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  col = mix(col, vec3(1.0), 0.6 * uHint * maskAt(p));
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "Cross-eyed", values: { uDepth: -0.6 } },
    { name: "Showing the shape", values: { uHint: 0.7 } },
    { name: "Ocean", values: { uColourA: [0.05, 0.25, 0.55], uColourB: [0.2, 0.6, 0.85], uColourC: [0.85, 0.95, 1] } },
    { name: "Heart", values: { uMask: SAMPLE_IMAGES.heart, uSize: 0.7 } },
  ],
};

export const penroseTriangle: ShaderEffect = {
  kind: "shader",
  id: "penrose-triangle",
  name: "Penrose triangle",
  description:
    "Three square bars that look like a solid triangle where every corner is a right angle, impossible as it is, until the object turns and shows the open zigzag it really is, then turns back and closes up again.",
  category: "optical",
  tags: ["optical", "illusion", "impossible", "penrose", "escher", "3d", "geometric", "background"],
  loop: 10,
  source: glsl(
    `// Penrose triangle: three bars along x, y and z, seen along (1, 1, 1) so the far end lands on the start.
uniform vec3 uBackground;   // @control color default=#F2EFE8 label="Background"
uniform vec3 uFaceA;        // @control color default=#2F3E7A label="Face A"
uniform vec3 uFaceB;        // @control color default=#6C86D6 label="Face B"
uniform vec3 uFaceC;        // @control color default=#BCC9F2 label="Face C"
uniform vec3 uEdge;         // @control color default=#111111 label="Outline"
uniform float uSize;        // @control min=0.3 max=0.9 default=0.62 label="Size"
uniform float uThickness;   // @control min=0.08 max=0.3 default=0.18 label="Bar thickness"
uniform float uSwing;       // @control min=0 max=60 default=40 label="How far it turns (°)"
uniform float uSpeed;       // @control min=0 max=2 default=1 label="Speed"`,
    `float boxSdf(vec3 p, vec3 lo, vec3 hi) {
  vec3 d = abs(p - 0.5 * (lo + hi)) - 0.5 * (hi - lo);
  return length(max(d, 0.0)) + min(max(d.x, max(d.y, d.z)), 0.0);
}

// The three bars; with cut, the last one stops short of its far end, so whatever lies behind that end shows.
float bars(vec3 q, bool cut) {
  float w = 0.5 * uThickness;
  float a = boxSdf(q, vec3(-w), vec3(1.0 + w, w, w));
  float b = boxSdf(q, vec3(1.0 - w, -w, -w), vec3(1.0 + w, 1.0 + w, w));
  float c = boxSdf(q, vec3(1.0 - w, 1.0 - w, -w), vec3(1.0 + w, 1.0 + w, cut ? 1.0 - 3.0 * w : 1.0 + w));
  return min(a, min(b, c));
}

vec3 turn(vec3 v, vec3 k, float a) {
  return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a));
}

bool march(vec3 ro, vec3 f, vec3 up, vec3 centre, float a, bool cut, out vec3 q, out float closest) {
  float t = 0.0;
  closest = 1e3;
  q = vec3(0.0);
  for (int i = 0; i < 90; i++) {
    q = centre + turn(ro + f * t - centre, up, -a);
    float d = bars(q, cut);
    closest = min(closest, d);
    if (d < 1e-3) return true;
    t += d;
    if (t > 7.0) break;
  }
  return false;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / iResolution.y;
  vec2 p = (fragCoord - 0.5 * iResolution.xy) * px;
  vec3 f = -normalize(vec3(1.0));
  vec3 up = normalize(vec3(0.0, 1.0, 0.0) - f.y * f);
  vec3 right = normalize(cross(f, up));
  vec3 centre = vec3(2.0 / 3.0, 1.0 / 3.0, 0.0);
  float scale = 1.25 / uSize;
  // Rests on the impossible view and turns off it and back, about the screen's upright.
  float s = sin(iTime * uSpeed * 6.28318 / 10.0);
  float a = radians(uSwing) * s * s * s;
  vec3 ro = centre + (p.x * right + p.y * up) * scale - f * 3.0;
  vec3 q;
  float closest;
  bool hit = march(ro, f, up, centre, a, false, q, closest);
  bool cut = false;
  // Where the last bar's far end lies over the first bar's start, the start is drawn in front: the impossible join.
  if (hit && q.z > 1.0 - 3.0 * 0.5 * uThickness) {
    vec3 q2;
    float c2;
    if (march(ro, f, up, centre, a, true, q2, c2) && q2.x < uThickness) {
      q = q2;
      cut = true;
    }
  }
  vec3 col = uBackground;
  float line = 1.8 * px * scale;
  if (hit) {
    vec2 e = vec2(2e-3, 0.0);
    vec3 n = abs(vec3(bars(q + e.xyy, cut) - bars(q - e.xyy, cut), bars(q + e.yxy, cut) - bars(q - e.yxy, cut), bars(q + e.yyx, cut) - bars(q - e.yyx, cut)));
    col = n.x > n.y && n.x > n.z ? uFaceA : (n.y > n.z ? uFaceB : uFaceC);
  } else {
    col = mix(uEdge, uBackground, smoothstep(0.0, line, closest));
  }
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "Still impossible", values: { uSwing: 0 } },
    { name: "Wide turn", values: { uSwing: 60 } },
    { name: "Warm", values: { uFaceA: [0.55, 0.2, 0.1], uFaceB: [0.9, 0.5, 0.25], uFaceC: [1, 0.85, 0.6] } },
    { name: "Slim bars", values: { uThickness: 0.1 } },
  ],
};

export const fraserSpiral: ShaderEffect = {
  kind: "shader",
  id: "fraser-spiral",
  name: "Fraser spiral",
  description:
    "Rings of twisted black and white cord over a spiralling chequered ground that look like one spiral winding inward, though every ring is a circle; trace a ring round to prove it.",
  category: "optical",
  tags: ["optical", "illusion", "spiral", "fraser-spiral", "circle", "hypnotic", "background"],
  source: glsl(
    `// Fraser spiral: concentric rings of slanted cord segments on a log-spiral chequer, which the eye reads as one spiral.
uniform vec3 uInk;        // @control color default=#141414 label="Cord dark"
uniform vec3 uPaper;      // @control color default=#F5F3EE label="Cord light"
uniform vec3 uGroundA;    // @control color default=#2F5FB3 label="Ground A"
uniform vec3 uGroundB;    // @control color default=#7BC36A label="Ground B"
uniform vec3 uTrace;      // @control color default=#E63946 label="Trace"
uniform float uRings;     // @control min=4 max=14 default=7 label="Rings"
uniform float uDensity;   // @control min=20 max=120 default=60 label="Cord segments"
uniform float uCord;      // @control min=0.25 max=0.8 default=0.5 label="Cord width"
uniform float uTwist;     // @control min=-1 max=1 default=0.7 label="Twist"
uniform float uSpin;      // @control min=-0.1 max=0.1 default=0.015 label="Turn"
uniform bool uTraceRing;  // @control default=false label="Trace one ring"`,
    PATTERN_W,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / iResolution.y;
  vec2 p = (fragCoord - 0.5 * iResolution.xy) * px;
  float r = max(length(p), px);
  float a = atan(p.y, p.x) / 6.28318 + iTime * uSpin;
  // The angle's footprint, worked out directly (fwidth breaks where atan wraps).
  float wa = px / (6.28318 * r);
  float wl = px / r;
  float lr = log(r);
  vec3 col = mix(uGroundA, uGroundB, checkerW(vec2(a * 16.0 + lr * 3.0, lr * 3.0), vec2(16.0 * wa + 3.0 * wl, 3.0 * wl)));
  float spacing = 0.5 * length(vec2(iResolution.x * px, 1.0)) / uRings;
  float k = floor(r / spacing + 0.5);
  float halfCord = 0.5 * spacing * uCord;
  float dr = (r - k * spacing) / halfCord;
  float cord = (1.0 - smoothstep(1.0 - px / halfCord, 1.0 + px / halfCord, abs(dr))) * step(0.5, k);
  float n = max(6.0, floor(uDensity * k * spacing * 2.0));
  float v = a * n + dr * uTwist * 0.5;
  vec3 rope = mix(uPaper, uInk, bandW(v, 0.5, n * wa + abs(uTwist) * 0.5 * px / halfCord));
  col = mix(col, rope, cord);
  if (uTraceRing) {
    float ring = floor(uRings * 0.5);
    float along = fract(a - iTime * uSpin + 0.25);
    float drawn = fract(iTime / 6.0);
    col = mix(col, uTrace, 0.85 * cord * step(abs(k - ring), 0.5) * step(along, drawn));
  }
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "Trace a ring", values: { uTraceRing: true } },
    { name: "Monochrome", values: { uGroundA: [0.35, 0.35, 0.35], uGroundB: [0.65, 0.65, 0.65] } },
    { name: "Tight", values: { uRings: 12, uDensity: 90 } },
    { name: "Still", values: { uSpin: 0 } },
  ],
};

export const pinnaRings: ShaderEffect = {
  kind: "shader",
  id: "pinna-rings",
  name: "Pinna rings",
  description:
    "Rings of small grey squares edged in black on two sides and white on the other two, which seem to turn against each other as the picture zooms gently in and out, though nothing turns at all.",
  category: "optical",
  tags: ["optical", "illusion", "pinna", "ring", "squares", "rotation", "zoom", "monochrome", "background"],
  loop: 4,
  source: glsl(
    `// Pinna rings: each ring's squares have dark and light edges facing opposite ways round, so zooming reads as turning.
uniform vec3 uBackground; // @control color default=#8C8C8C label="Background"
uniform vec3 uFill;       // @control color default=#8C8C8C label="Squares"
uniform vec3 uDark;       // @control color default=#000000 label="Dark edges"
uniform vec3 uLight;      // @control color default=#FFFFFF label="Light edges"
uniform int uRings;       // @control min=2 max=6 default=2 label="Rings"
uniform float uSquare;    // @control min=0.02 max=0.08 default=0.042 label="Square size"
uniform float uEdge;      // @control min=0.1 max=0.35 default=0.2 label="Edge width"
uniform float uTilt;      // @control min=0 max=45 default=20 label="Square tilt (°)"
uniform float uZoom;      // @control min=0 max=0.5 default=0.3 label="Zoom in and out"
uniform float uSeconds;   // @control min=2 max=10 default=4 label="Seconds a zoom"`,
    ROTATE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float zoom = 1.0 + uZoom * sin(iTime * 6.28318 / uSeconds);
  float px = 1.0 / (iResolution.y * zoom);
  vec2 p = (fragCoord - 0.5 * iResolution.xy) * px;
  float r = length(p);
  float a = atan(p.y, p.x);
  float gap = uSquare * 2.6;
  float k = clamp(floor((r - 0.2) / gap + 0.5), 0.0, float(uRings - 1));
  float rk = 0.2 + k * gap;
  float n = floor(6.28318 * rk / (uSquare * 1.6));
  float ac = floor(a / 6.28318 * n + 0.5) / n * 6.28318;
  vec2 e = vec2(cos(ac), sin(ac));
  vec2 q = rot(radians(uTilt)) * vec2(dot(p - rk * e, e), dot(p - rk * e, vec2(-e.y, e.x)));
  float h = 0.5 * uSquare;
  float inside = 1.0 - smoothstep(h - px, h + px, max(abs(q.x), abs(q.y)));
  // Alternate rings face their edges the other way round, so they seem to turn against each other.
  float s = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
  float toDark = min(h - q.x, h - s * q.y);
  float toLight = min(h + q.x, h + s * q.y);
  float band = uEdge * uSquare;
  vec3 col = uFill;
  col = mix(col, uDark, (1.0 - smoothstep(band - px, band + px, toDark)) * step(toDark, toLight));
  col = mix(col, uLight, (1.0 - smoothstep(band - px, band + px, toLight)) * step(toLight, toDark));
  fragColor = vec4(mix(uBackground, col, inside), 1.0);
}`,
  ),
  presets: [
    { name: "Four rings", values: { uRings: 4, uSquare: 0.032 } },
    { name: "Diamonds", values: { uTilt: 45 } },
    { name: "Strong zoom", values: { uZoom: 0.45, uSeconds: 3 } },
    { name: "Blue", values: { uBackground: [0.3, 0.45, 0.75], uFill: [0.3, 0.45, 0.75] } },
  ],
};

export const checkerShadow: ShaderEffect = {
  kind: "shader",
  id: "checker-shadow",
  name: "Checker shadow",
  description:
    "A chequerboard with a green cylinder casting a soft shadow across it, where a dark square in the light and a light square in the shadow look plainly different but are the same grey, as a bar of that grey slides in to join them.",
  category: "optical",
  tags: ["optical", "illusion", "checker-shadow", "brightness", "shadow", "same-colour", "checkerboard", "background"],
  loop: 10,
  source: glsl(
    `// Checker shadow: the shadow darkens light squares by exactly the dark-to-light ratio, so one shaded light square matches a lit dark one.
uniform vec3 uBackground;    // @control color default=#A7ADB3 label="Background"
uniform vec3 uDarkSquare;    // @control color default=#5E5E5E label="Dark squares"
uniform vec3 uLightSquare;   // @control color default=#B8B8B8 label="Light squares"
uniform vec3 uCylinder;      // @control color default=#3F8F4E label="Cylinder"
uniform float uSoftness;     // @control min=0 max=1 default=0.5 label="Shadow softness"
uniform bool uReveal;        // @control default=true label="Prove it"
uniform float uSeconds;      // @control min=6 max=20 default=10 label="Seconds a cycle"`,
    ROTATE,
    LUMA,
    `// Board cells (0 to 5) to the frame and back: a board turned 45° and seen at a slant.
vec2 toBoard(vec2 p) { return rot(0.785398) * vec2(p.x, p.y / 0.6) / 0.85 * 5.0 + 2.5; }
vec2 toFrame(vec2 b) { vec2 q = rot(-0.785398) * ((b - 2.5) * 0.85 / 5.0); return vec2(q.x, q.y * 0.6); }

float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / iResolution.y;
  vec2 p = (fragCoord - 0.5 * iResolution.xy) * px + vec2(0.0, 0.06);
  vec2 b = toBoard(p);
  vec3 col = uBackground;
  if (b.x > 0.0 && b.x < 5.0 && b.y > 0.0 && b.y < 5.0) {
    // Cell (1, 1) is light and fully shaded; cell (4, 3) is dark and fully lit.
    bool light = mod(floor(b.x) + floor(b.y), 2.0) < 0.5;
    col = light ? uLightSquare : uDarkSquare;
    float s = luma(uDarkSquare) / max(luma(uLightSquare), 1e-3);
    // The shadow runs from the cylinder's foot over cell (1, 1).
    float d = segDist(b, vec2(0.3, 2.7), vec2(1.9, 1.1));
    float shade = smoothstep(0.75, 0.75 + 0.15 + uSoftness * 0.6, d);
    col *= mix(s, 1.0, shade);
  }
  // The cylinder standing on the board, casting the shadow.
  vec2 base = toFrame(vec2(0.3, 2.7));
  float cw = 0.075;
  float ch = 0.28;
  vec2 c = p - base;
  float body = step(abs(c.x), cw) * step(0.0, c.y) * step(c.y, ch);
  float bottom = step(length(c / vec2(cw, cw * 0.35)), 1.0);
  float top = step(length((c - vec2(0.0, ch)) / vec2(cw, cw * 0.35)), 1.0);
  float shading = 0.45 + 0.55 * clamp(cos(c.x / cw * 1.3 + 0.6), 0.0, 1.0);
  col = mix(col, uCylinder * shading, max(body, bottom));
  col = mix(col, uCylinder * 1.25, top);
  if (uReveal) {
    float tt = mod(iTime, uSeconds) / uSeconds;
    float show = smoothstep(0.45, 0.55, tt) - smoothstep(0.85, 0.95, tt);
    float d = segDist(p, toFrame(vec2(4.5, 3.5)), toFrame(vec2(1.5, 1.5)));
    float bar = 1.0 - smoothstep(0.012, 0.012 + px, d);
    col = mix(col, uDarkSquare, bar * show);
  }
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "No proof", values: { uReveal: false } },
    { name: "Hard shadow", values: { uSoftness: 0 } },
    { name: "Warm", values: { uDarkSquare: [0.45, 0.3, 0.22], uLightSquare: [0.88, 0.72, 0.55], uBackground: [0.7, 0.62, 0.55] } },
    { name: "Red cylinder", values: { uCylinder: [0.75, 0.15, 0.15] } },
  ],
};

export const sameGrey: ShaderEffect = {
  kind: "shader",
  id: "same-grey",
  name: "Same grey",
  description:
    "A bar of one even grey across a dark-to-light gradient, which looks light at one end and dark at the other until the gradient fades away and shows the bar was the same grey all along.",
  category: "optical",
  tags: ["optical", "illusion", "simultaneous-contrast", "brightness", "gradient", "same-colour", "minimal", "background"],
  loop: 10,
  source: glsl(
    `// Same grey: simultaneous contrast; the bar takes on the opposite of the gradient behind it.
uniform vec3 uFrom;          // @control color default=#141414 label="Gradient from"
uniform vec3 uTo;            // @control color default=#EDEDED label="Gradient to"
uniform vec3 uBar;           // @control color default=#808080 label="Bar"
uniform float uBarHeight;    // @control min=0.04 max=0.4 default=0.14 label="Bar height"
uniform float uAngle;        // @control min=-90 max=90 default=0 label="Angle (°)"
uniform bool uReveal;        // @control default=true label="Prove it"
uniform float uSeconds;      // @control min=6 max=20 default=10 label="Seconds a cycle"`,
    ROTATE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / iResolution.y;
  vec2 p = rot(radians(uAngle)) * ((fragCoord - 0.5 * iResolution.xy) * px);
  float aspect = iResolution.x * px;
  vec3 col = mix(uFrom, uTo, clamp(p.x / aspect + 0.5, 0.0, 1.0));
  if (uReveal) {
    float tt = mod(iTime, uSeconds) / uSeconds;
    float flatten = smoothstep(0.5, 0.6, tt) - smoothstep(0.85, 0.95, tt);
    col = mix(col, mix(uFrom, uTo, 0.15), flatten);
  }
  float bar = 1.0 - smoothstep(0.5 * uBarHeight - px, 0.5 * uBarHeight + px, abs(p.y));
  fragColor = vec4(mix(col, uBar, bar), 1.0);
}`,
  ),
  presets: [
    { name: "No proof", values: { uReveal: false } },
    { name: "Colour", values: { uFrom: [0.1, 0.2, 0.6], uTo: [1, 0.85, 0.3], uBar: [0.55, 0.5, 0.45] } },
    { name: "Vertical", values: { uAngle: 90 } },
    { name: "Thin bar", values: { uBarHeight: 0.05 } },
  ],
};

export const troxlerFade: ShaderEffect = {
  kind: "shader",
  id: "troxler-fade",
  name: "Troxler fade",
  description:
    "A ring of soft, blurry blobs of colour on grey around a small cross; keep your eyes on the cross and the blobs fade away into the grey, coming back the moment you look aside.",
  category: "optical",
  tags: ["optical", "illusion", "troxler", "fade", "soft", "colour", "stare", "minimal", "background"],
  source: glsl(
    `// Troxler fade: blurred blobs in the periphery, which a fixed gaze stops seeing.
uniform vec3 uBackground; // @control color default=#A8A8A8 label="Background"
uniform vec3 uColourA;    // @control color default=#E86FA8 label="Colour A"
uniform vec3 uColourB;    // @control color default=#7FB3E8 label="Colour B"
uniform vec3 uColourC;    // @control color default=#F2C14E label="Colour C"
uniform vec3 uCross;      // @control color default=#111111 label="Cross"
uniform int uBlobs;       // @control min=3 max=12 default=8 label="Blobs"
uniform float uRadius;    // @control min=0.12 max=0.45 default=0.3 label="Ring size"
uniform float uBlobSize;  // @control min=0.03 max=0.15 default=0.075 label="Blob size"
uniform float uStrength;  // @control min=0.2 max=1 default=0.7 label="Blob strength"
uniform bool uOneColour;  // @control default=false label="One colour"`,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / iResolution.y;
  vec2 p = (fragCoord - 0.5 * iResolution.xy) * px;
  vec3 col = uBackground;
  float n = float(uBlobs);
  for (int i = 0; i < 12; i++) {
    if (i >= uBlobs) break;
    float a = float(i) / n * 6.28318 + 0.3;
    vec2 c = uRadius * vec2(cos(a), sin(a));
    int which = uOneColour ? 0 : i - 3 * (i / 3);
    vec3 tint = which == 0 ? uColourA : (which == 1 ? uColourB : uColourC);
    float d = length(p - c);
    col = mix(col, tint, uStrength * exp(-d * d / (2.0 * uBlobSize * uBlobSize)));
  }
  vec2 q = abs(p);
  float arm = 0.012;
  float thick = 0.0022;
  float plus = max(step(q.x, thick) * step(q.y, arm), step(q.y, thick) * step(q.x, arm));
  fragColor = vec4(mix(col, uCross, plus), 1.0);
}`,
  ),
  presets: [
    { name: "Lilac", values: { uOneColour: true, uColourA: [0.85, 0.65, 0.88], uBackground: [0.6, 0.6, 0.6], uBlobs: 12 } },
    { name: "Faint", values: { uStrength: 0.4 } },
    { name: "Many small", values: { uBlobs: 12, uBlobSize: 0.05, uRadius: 0.36 } },
    { name: "Big and close", values: { uBlobs: 5, uBlobSize: 0.12, uRadius: 0.22 } },
  ],
};

/** The second batch of optical illusions, in catalog order. */
export const opticalMoreShaders: ShaderEffect[] = [
  motionAftereffect,
  steppingFeet,
  hiddenInMotion,
  kineticDepth,
  autostereogram,
  penroseTriangle,
  fraserSpiral,
  pinnaRings,
  checkerShadow,
  sameGrey,
  troxlerFade,
];
