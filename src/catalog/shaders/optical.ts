import { glsl, ROTATE } from "../glsl.js";
import { SAMPLE_IMAGES } from "../images.js";
import type { ShaderEffect } from "../types.js";
import { BACKDROP_CONTROLS, PICTURE } from "./image.js";

/*
 * Optical illusions: patterns the eye animates, tilts or colours by itself
 * (op art, the café wall, a scintillating grid, a floating Ouchi disc) and
 * tricks played with pictures (a barrier-grid animation, a red-cyan
 * anaglyph, a lenticular flip card, a colour afterimage). Every effect here
 * is tagged "optical" and "illusion".
 *
 * More are in `optical-more.ts`: motion, depth and brightness illusions.
 *
 * Kept gentle: none flashes, the moving patterns drift slowly (a cycle takes
 * four seconds or more), and the afterimage switches its picture once a
 * cycle. Players show a still under prefers-reduced-motion, and the static
 * illusions (the peripheral drift, the grids) work as stills.
 */

/**
 * Antialiased pattern helpers:
 * - `checkerAA(p)`: a box-filtered checkerboard of unit cells, 0 or 1;
 * - `bandAA(v, duty)`: 1 in the middle `duty` of each unit period of v, 0 elsewhere.
 */
export const PATTERN_AA = `
float checkerAA(vec2 p) {
  vec2 w = fwidth(p) + 1e-4;
  vec2 i = 2.0 * (abs(fract((p - 0.5 * w) * 0.5) - 0.5) - abs(fract((p + 0.5 * w) * 0.5) - 0.5)) / w;
  return 0.5 - 0.5 * i.x * i.y;
}

float bandAA(float v, float duty) {
  float w = fwidth(v) * 0.75 + 1e-4;
  float x = abs(fract(v) - 0.5);
  return 1.0 - smoothstep(0.5 * duty - w, 0.5 * duty + w, x);
}`.trim();

/** Rec. 601 luma, for the picture illusions. */
export const LUMA = `float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }`;

export const peripheralDrift: ShaderEffect = {
  kind: "shader",
  id: "peripheral-drift",
  name: "Peripheral drift",
  description:
    "Rings of stepped black, blue, white and yellow segments on a field of discs that seem to turn on their own, each against its neighbours, out of the corner of the eye; it holds still where you look.",
  category: "optical",
  tags: ["optical", "illusion", "op-art", "rotating-snakes", "hypnotic", "background", "pattern"],
  source: glsl(
    `// Peripheral drift: luminance steps (dark, mid, light, mid) round each ring make the eye see rotation.
uniform vec3 uBackground; // @control color default=#3E7A3A label="Background"
uniform vec3 uInk;        // @control color default=#000000 label="Darkest step"
uniform vec3 uLow;        // @control color default=#2347C8 label="Dark-side step"
uniform vec3 uPaper;      // @control color default=#FFFFFF label="Lightest step"
uniform vec3 uHigh;       // @control color default=#E9D41C label="Light-side step"
uniform float uDiscs;     // @control min=1 max=8 default=2.5 label="Discs (down the frame)"
uniform float uSize;      // @control min=0.5 max=1 default=0.95 label="Disc size"
uniform float uRings;     // @control min=2 max=10 default=5 label="Rings"
uniform float uSegments;  // @control min=6 max=40 default=20 label="Segments a ring"
uniform float uSpin;      // @control min=-0.5 max=0.5 default=0 label="Real turn"`,
    `vec3 steps(float v, float w) {
  float f = fract(v);
  vec3 c = mix(uHigh, uInk, smoothstep(-w, w, f));
  c = mix(c, uLow, smoothstep(0.15 - w, 0.15 + w, f));
  c = mix(c, uPaper, smoothstep(0.5 - w, 0.5 + w, f));
  c = mix(c, uHigh, smoothstep(0.65 - w, 0.65 + w, f));
  c = mix(c, uInk, smoothstep(1.0 - w, 1.0 + w, f));
  // Too fine to draw (near a disc's centre): the steps' average.
  vec3 average = 0.15 * uInk + 0.35 * uLow + 0.15 * uPaper + 0.35 * uHigh;
  return mix(c, average, smoothstep(0.1, 0.3, w));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float cellPx = iResolution.y / uDiscs;
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / cellPx;
  vec2 cell = floor(p + 0.5);
  vec2 q = p - cell;
  float r = length(q) * 2.0 / uSize;
  // Neighbouring discs run the other way round, so they seem to turn against each other.
  float turn = mod(cell.x + cell.y, 2.0) < 0.5 ? 1.0 : -1.0;
  float segments = floor(uSegments);
  float a = atan(q.y, q.x) / 6.28318 * turn;
  float ring = floor(min(r, 0.999) * uRings);
  float v = a * segments + 0.5 * mod(ring, 2.0) + iTime * uSpin * turn;
  // The angle's footprint in steps, worked out directly (fwidth breaks where atan wraps).
  float w = segments / (6.28318 * max(length(q) * cellPx, 0.5));
  vec3 col = steps(v, min(w, 0.3));
  float edge = fwidth(r) + 1e-4;
  col = mix(col, uBackground, smoothstep(1.0 - edge, 1.0 + edge, r));
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "Greyscale", values: { uBackground: [0.5, 0.5, 0.5], uLow: [0.33, 0.33, 0.33], uHigh: [0.72, 0.72, 0.72] } },
    { name: "Red and green", values: { uBackground: [0.95, 0.9, 0.78], uLow: [0.75, 0.1, 0.12], uHigh: [0.2, 0.7, 0.3] } },
    { name: "One big disc", values: { uDiscs: 1, uRings: 8, uSegments: 32 } },
    { name: "Really turning", values: { uSpin: 0.08 } },
  ],
};

export const opArtWaves: ShaderEffect = {
  kind: "shader",
  id: "op-art-waves",
  name: "Op art waves",
  description:
    "Black and white stripes bent into slow travelling waves that crowd together and open out across the frame, so the flat page seems to ripple and shimmer, in the manner of 1960s op art.",
  category: "optical",
  tags: ["optical", "illusion", "op-art", "stripe", "wave", "hypnotic", "monochrome", "background", "pattern"],
  loop: 8,
  source: glsl(
    `// Op art waves: stripes displaced by a wave whose depth varies across the frame.
uniform vec3 uInk;        // @control color default=#111111 label="Ink"
uniform vec3 uPaper;      // @control color default=#F4F1EA label="Paper"
uniform float uStripes;   // @control min=8 max=120 default=44 label="Stripes (down the frame)"
uniform float uWeight;    // @control min=0.1 max=0.9 default=0.5 label="Stripe weight"
uniform float uAmplitude; // @control min=0 max=0.3 default=0.07 label="Wave depth"
uniform float uWaves;     // @control min=0.5 max=6 default=2.5 label="Waves"
uniform float uPinch;     // @control min=0 max=1 default=0.6 label="Pinch"
uniform float uAngle;     // @control min=-90 max=90 default=0 label="Angle (°)"
uniform float uSpeed;     // @control min=0 max=2 default=1 label="Speed"`,
    ROTATE,
    PATTERN_AA,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = rot(radians(uAngle)) * ((fragCoord - 0.5 * iResolution.xy) / iResolution.y);
  float t = iTime * uSpeed * 6.28318 / 8.0;
  // The wave's depth swells and fades across the frame, crowding the stripes in places.
  float depth = mix(1.0, 0.5 + 0.5 * sin(p.x * 3.0 + 1.3 + 0.6 * sin(t)), uPinch);
  float x = p.x + uAmplitude * depth * sin(p.y * uWaves * 6.28318 + p.x * 2.0 + t);
  float ink = bandAA(x * uStripes, uWeight);
  fragColor = vec4(mix(uPaper, uInk, ink), 1.0);
}`,
  ),
  presets: [
    { name: "Fine and deep", values: { uStripes: 90, uAmplitude: 0.14, uWaves: 3.5, uWeight: 0.45 } },
    { name: "Diagonal", values: { uAngle: 35, uStripes: 36 } },
    { name: "Colour", values: { uInk: [0.14, 0.2, 0.6], uPaper: [0.98, 0.62, 0.48] } },
    { name: "Still", values: { uSpeed: 0 } },
  ],
};

export const opArtBulge: ShaderEffect = {
  kind: "shader",
  id: "op-art-bulge",
  name: "Op art bulge",
  description:
    "A flat chequerboard with a dot in every square swelling into a sphere where the squares and dots grow and take on colour, the bulge drifting slowly round the frame or following the pointer.",
  category: "optical",
  tags: ["optical", "illusion", "op-art", "checkerboard", "sphere", "bulge", "3d", "interactive", "background"],
  loop: 10,
  source: glsl(
    `// Op art bulge: a chequerboard magnified inside a moving sphere, its dots growing with the magnification.
uniform vec3 uInk;        // @control color default=#141414 label="Ink"
uniform vec3 uPaper;      // @control color default=#F3EFE6 label="Paper"
uniform vec3 uAccent;     // @control color default=#E2413B label="Dots in the bulge"
uniform float uCells;     // @control min=6 max=40 default=18 label="Squares (down the frame)"
uniform float uBulge;     // @control min=0 max=0.9 default=0.62 label="Bulge"
uniform float uRadius;    // @control min=0.15 max=0.8 default=0.36 label="Bulge size"
uniform float uDots;      // @control min=0 max=1 default=0.7 label="Dot size"
uniform float uSpeed;     // @control min=0 max=2 default=1 label="Drift"
uniform bool uFollow;     // @control default=true label="Follow the pointer"`,
    PATTERN_AA,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float aspect = iResolution.x / iResolution.y;
  float t = iTime * uSpeed * 6.28318 / 10.0;
  vec2 drift = vec2(0.3 * aspect * sin(t), 0.18 * sin(2.0 * t));
  float hover = uFollow ? clamp(iPointer.z, 0.0, 1.0) : 0.0;
  vec2 c = mix(drift, (iPointer.xy - 0.5 * iResolution.xy) / iResolution.y, hover);
  vec2 d = p - c;
  float r = length(d) / uRadius;
  // Squeezing the coordinates inside the sphere magnifies the squares there; the squeeze fades to nothing at its rim.
  float k = 1.0 - uBulge * pow(max(1.0 - r * r, 0.0), 1.5);
  vec2 q = (c + d * k) * uCells;
  float ch = checkerAA(q);
  vec3 col = mix(uInk, uPaper, ch);
  float mag = (1.0 / k - 1.0) / max(1.0 / (1.0 - uBulge) - 1.0, 1e-4);
  vec2 f = fract(q) - 0.5;
  float dl = length(f);
  float fw = fwidth(dl) + 1e-4;
  float rad = uDots * 0.42 * (0.35 + 0.65 * mag);
  float dotMask = 1.0 - smoothstep(rad - fw, rad + fw, dl);
  vec3 dotCol = mix(mix(uPaper, uInk, ch), uAccent, smoothstep(0.0, 0.6, mag));
  col = mix(col, dotCol, dotMask * step(0.001, uDots));
  // A touch of shading on the sphere's lower edge sells the depth.
  col *= 1.0 - 0.18 * uBulge * smoothstep(0.4, 1.0, r) * step(r, 1.0) * clamp(0.5 - d.y / uRadius, 0.0, 1.0);
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "Monochrome", values: { uAccent: [0.08, 0.08, 0.08] } },
    { name: "Pop colour", values: { uInk: [0.12, 0.16, 0.55], uPaper: [0.98, 0.86, 0.2], uAccent: [0.95, 0.25, 0.45] } },
    { name: "Big and deep", values: { uRadius: 0.6, uBulge: 0.82, uCells: 24 } },
    { name: "Squares only", values: { uDots: 0 } },
  ],
};

export const scintillatingGrid: ShaderEffect = {
  kind: "shader",
  id: "scintillating-grid",
  name: "Scintillating grid",
  description:
    "Grey lines on black with a white disc at every crossing, where dark dots flicker in and out of the discs you are not looking at; or the Hermann grid, its white lines pooling grey at the crossings.",
  category: "optical",
  tags: ["optical", "illusion", "grid", "hermann-grid", "flicker", "minimal", "background", "pattern"],
  loop: 12,
  source: glsl(
    `// Scintillating grid: grey lines and white discs at the crossings; the eye supplies the dark dots.
uniform vec3 uBackground; // @control color default=#000000 label="Squares"
uniform vec3 uLine;       // @control color default=#7C7C7C label="Lines"
uniform vec3 uDisc;       // @control color default=#FFFFFF label="Discs"
uniform float uCells;     // @control min=3 max=24 default=8 label="Squares (down the frame)"
uniform float uLineWidth; // @control min=0.04 max=0.4 default=0.15 label="Line width"
uniform float uDiscSize;  // @control min=0 max=0.3 default=0.12 label="Disc size"
uniform float uAngle;     // @control min=-45 max=45 default=0 label="Angle (°)"
uniform float uDrift;     // @control min=0 max=1 default=0.25 label="Drift"`,
    ROTATE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float t = iTime * 6.28318 / 12.0;
  vec2 p = rot(radians(uAngle)) * ((fragCoord - 0.5 * iResolution.xy) / iResolution.y) * uCells;
  p += uDrift * vec2(sin(t), cos(t)) * 0.8;
  float px = uCells / iResolution.y;
  vec2 f = abs(fract(p) - 0.5);
  float toLine = min(0.5 - f.x, 0.5 - f.y);
  float line = 1.0 - smoothstep(0.5 * uLineWidth - px, 0.5 * uLineWidth + px, toLine);
  float toCrossing = length(0.5 - f);
  float disc = (1.0 - smoothstep(uDiscSize - px, uDiscSize + px, toCrossing)) * step(0.001, uDiscSize);
  vec3 col = mix(uBackground, uLine, line);
  col = mix(col, uDisc, disc);
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "Hermann grid", values: { uLine: [1, 1, 1], uDiscSize: 0, uLineWidth: 0.18 } },
    { name: "Blue", values: { uBackground: [0.02, 0.05, 0.2], uLine: [0.35, 0.45, 0.75], uDisc: [0.9, 0.97, 1] } },
    { name: "Tilted", values: { uAngle: 45, uCells: 10 } },
    { name: "Still", values: { uDrift: 0 } },
  ],
};

export const cafeWall: ShaderEffect = {
  kind: "shader",
  id: "cafe-wall",
  name: "Café wall",
  description:
    "Rows of black and white tiles with grey mortar between them, each row shifted from the last so the straight, parallel rows look wedged and sloping; the shift eases in and out so the slope comes and goes.",
  category: "optical",
  tags: ["optical", "illusion", "cafe-wall", "tiles", "geometric", "monochrome", "background", "pattern"],
  loop: 8,
  source: glsl(
    `// Café wall: rows of tiles shifted in a staircase, separated by thin mortar; the rows read as tilted.
uniform vec3 uDark;        // @control color default=#121212 label="Dark tiles"
uniform vec3 uLight;       // @control color default=#F5F3EE label="Light tiles"
uniform vec3 uMortarColor; // @control color default=#8C8C8C label="Mortar"
uniform float uRows;       // @control min=4 max=30 default=9 label="Rows"
uniform float uMortar;     // @control min=0 max=0.3 default=0.08 label="Mortar width"
uniform float uShift;      // @control min=0 max=0.5 default=0.25 label="Shift a row"
uniform bool uBreathe;     // @control default=true label="Ease the shift in and out"
uniform float uSpeed;      // @control min=0 max=2 default=1 label="Speed"`,
    PATTERN_AA,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y * uRows;
  float row = floor(p.y);
  // Shifts step 0, 1, 2, 1 rows' worth, so the wedges point one way then the other.
  float stair = mod(row, 4.0);
  stair = stair > 2.0 ? 4.0 - stair : stair;
  float shift = uShift * (uBreathe ? 0.5 - 0.5 * cos(iTime * uSpeed * 6.28318 / 8.0) : 1.0);
  float x = p.x + stair * shift;
  vec3 col = mix(uLight, uDark, bandAA(x * 0.5, 0.5));
  float fy = fract(p.y);
  float px = uRows / iResolution.y;
  float toEdge = min(fy, 1.0 - fy);
  float mortar = (1.0 - smoothstep(0.5 * uMortar - px, 0.5 * uMortar + px, toEdge)) * step(0.001, uMortar);
  fragColor = vec4(mix(col, uMortarColor, mortar), 1.0);
}`,
  ),
  presets: [
    { name: "Black mortar (no illusion)", values: { uMortarColor: [0.07, 0.07, 0.07] } },
    { name: "Held", values: { uBreathe: false } },
    { name: "Blue and cream", values: { uDark: [0.1, 0.2, 0.45], uLight: [0.97, 0.94, 0.85], uMortarColor: [0.55, 0.6, 0.65] } },
    { name: "Small tiles", values: { uRows: 18, uMortar: 0.1 } },
  ],
};

export const ouchiFloat: ShaderEffect = {
  kind: "shader",
  id: "ouchi-float",
  name: "Ouchi float",
  description:
    "A disc of chequered bricks laid across a field of the same bricks laid the other way; as the whole picture circles gently the disc seems to come loose and slide about on its own.",
  category: "optical",
  tags: ["optical", "illusion", "op-art", "checkerboard", "float", "monochrome", "background"],
  loop: 4,
  source: glsl(
    `// Ouchi float: a disc of vertical bricks inside a field of horizontal ones, both circling together.
uniform vec3 uDark;     // @control color default=#111111 label="Dark bricks"
uniform vec3 uLight;    // @control color default=#F5F3EE label="Light bricks"
uniform float uBricks;  // @control min=10 max=60 default=30 label="Bricks (down the frame)"
uniform float uLength;  // @control min=2 max=6 default=4 label="Brick length"
uniform float uRadius;  // @control min=0.1 max=0.45 default=0.24 label="Disc size"
uniform float uWobble;  // @control min=0 max=1 default=0.5 label="Circling"
uniform float uSpeed;   // @control min=0 max=2 default=1 label="Speed"`,
    PATTERN_AA,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float t = iTime * uSpeed * 6.28318 / 4.0;
  // Everything moves together, as when you move the page; only the eye lets the disc slip.
  vec2 q = p + uWobble * 0.018 * vec2(cos(t), sin(t));
  vec2 scale = vec2(uBricks / uLength, uBricks);
  float field = checkerAA(q * scale);
  float disc = checkerAA(q.yx * scale + 0.5);
  float r = length(q);
  float fw = fwidth(r) + 1e-4;
  float inside = 1.0 - smoothstep(uRadius - fw, uRadius + fw, r);
  fragColor = vec4(mix(uDark, uLight, mix(field, disc, inside)), 1.0);
}`,
  ),
  presets: [
    { name: "Fine", values: { uBricks: 48, uLength: 5 } },
    { name: "Big disc", values: { uRadius: 0.38 } },
    { name: "Colour", values: { uDark: [0.75, 0.12, 0.2], uLight: [0.98, 0.9, 0.75] } },
    { name: "Still", values: { uWobble: 0 } },
  ],
};

export const kinegram: ShaderEffect = {
  kind: "shader",
  id: "kinegram",
  name: "Barrier-grid animation",
  description:
    "A scrambled print of several frames sliced into thin interleaved strips, brought to life by a striped grid sliding over it: a spinning wheel, a turning spiral or rings spreading out, and the jumble shows again where the grid stops.",
  category: "optical",
  tags: ["optical", "illusion", "kinegram", "scanimation", "moire", "animation", "monochrome", "background"],
  source: glsl(
    `// Barrier-grid animation: frames interleaved in slits, shown one at a time by a sliding striped grid.
uniform vec3 uInk;         // @control color default=#151515 label="Ink"
uniform vec3 uPaper;       // @control color default=#F4F0E6 label="Paper"
uniform vec3 uGrid;        // @control color default=#0B0B0B label="Grid"
uniform int uFrames;       // @control min=2 max=8 default=4 label="Frames"
uniform float uSlit;       // @control min=1 max=12 default=4 label="Slit width (px)"
uniform float uFps;        // @control min=0 max=12 default=6 label="Frames a second"
uniform int uShape;        // @control min=0 max=2 default=0 label="Picture (wheel, spiral, rings)"
uniform float uSize;       // @control min=0.2 max=0.95 default=0.7 label="Picture size"
uniform float uCover;      // @control min=0 max=1 default=1 label="Grid covers"`,
    `// Frame phase (0 to 1) of the picture: whether p is inked.
float inked(vec2 p, float phase) {
  float r = length(p) / (0.5 * uSize);
  if (r > 1.0) return 0.0;
  float a = atan(p.y, p.x) / 6.28318;
  if (uShape == 1) return step(fract(a * 3.0 + r * 2.0 - phase), 0.5);
  if (uShape == 2) return step(fract(r * 5.0 - phase), 0.5);
  // A wheel of eight spokes, each frame turning it on by a fraction of a spoke.
  float rim = step(0.9, r);
  float hub = step(r, 0.14);
  return max(max(rim, hub), step(fract(a * 8.0 + phase), 0.35));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float n = float(uFrames);
  float slit = max(uSlit, 1.0);
  float frame = mod(floor(fragCoord.x / slit), n);
  vec3 col = mix(uPaper, uInk, inked(p, frame / n));
  // The grid slides one slit per frame; its one open slit in n shows the same frame everywhere.
  float off = iTime * uFps * slit;
  float open = step(mod(floor((fragCoord.x - off) / slit), n), 0.5);
  float covered = step(fragCoord.x / iResolution.x, uCover);
  fragColor = vec4(mix(col, uGrid, covered * (1.0 - open)), 1.0);
}`,
  ),
  presets: [
    { name: "Spiral", values: { uShape: 1 } },
    { name: "Rings", values: { uShape: 2, uFrames: 5 } },
    { name: "Half covered", values: { uCover: 0.5 } },
    { name: "Without the grid", values: { uCover: 0 } },
  ],
};

export const anaglyph3d: ShaderEffect = {
  kind: "shader",
  id: "anaglyph-3d",
  name: "Anaglyph 3D",
  description:
    "A picture or video split into red and cyan views for red-cyan 3D glasses, its bright parts pushed further apart so they pop out, in full colour or the grey of an old comic.",
  category: "optical",
  video: "filter",
  tags: ["optical", "illusion", "anaglyph", "3d", "stereo", "red-cyan", "retro", "image"],
  loop: 4,
  source: glsl(
    `// Anaglyph 3D: left and right views of the picture, shifted by depth read from brightness.
uniform sampler2D uImage;   // @control wrap=mirror default=${SAMPLE_IMAGES.landscape} label="Image"
uniform float uSeparation;  // @control min=0 max=0.03 default=0.008 label="Separation"
uniform float uDepth;       // @control min=-1 max=1 default=0.6 label="Depth from brightness"
uniform float uColour;      // @control min=0 max=1 default=0.6 label="Colour"
uniform bool uSwap;         // @control default=false label="Cyan on the left"
uniform float uWobble;      // @control min=0 max=1 default=0 label="Wobble"
${BACKDROP_CONTROLS}`,
    PICTURE,
    LUMA,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float depth = luma(picture(uImage, uv)) - 0.5;
  float sep = uSeparation * (1.0 + uWobble * 0.6 * sin(iTime * 6.28318 / 4.0));
  float shift = sep * (1.0 + 2.0 * uDepth * depth);
  vec4 l = pictureRGBA(uImage, uv + vec2(shift, 0.0));
  vec4 r = pictureRGBA(uImage, uv - vec2(shift, 0.0));
  vec3 left = mix(vec3(luma(l.rgb)), l.rgb, uColour);
  vec3 right = mix(vec3(luma(r.rgb)), r.rgb, uColour);
  vec3 col = uSwap ? vec3(right.r, left.g, left.b) : vec3(left.r, right.g, right.b);
  fragColor = vec4(col, max(l.a, r.a));
}`,
  ),
  presets: [
    { name: "Grey anaglyph", values: { uColour: 0 } },
    { name: "Pop out", values: { uSeparation: 0.016, uDepth: 1 } },
    { name: "Flat", values: { uDepth: 0 } },
    { name: "Wobble", values: { uWobble: 0.7, uSeparation: 0.012 } },
  ],
};

export const lenticularFlip: ShaderEffect = {
  kind: "shader",
  id: "lenticular-flip",
  name: "Lenticular flip",
  description:
    "Two pictures interleaved under the ridges of a lenticular print, flipping from one to the other ridge by ridge as the pointer tilts it, with a gloss sliding along the ridges and a faint ghost of the other picture.",
  category: "optical",
  video: "interactive",
  tags: ["optical", "illusion", "lenticular", "flip", "tilt", "card", "interactive", "hover", "image"],
  loop: 6,
  source: glsl(
    `// Lenticular flip: each ridge shows one picture or the other, depending on the angle it is seen from.
uniform sampler2D uImage;   // @control wrap=mirror default=${SAMPLE_IMAGES.landscape} label="First image"
uniform sampler2D uImageB;  // @control wrap=mirror default=${SAMPLE_IMAGES.city} label="Second image"
uniform float uRidges;      // @control min=20 max=240 default=90 label="Ridges"
uniform float uGhost;       // @control min=0 max=0.5 default=0.06 label="Ghosting"
uniform float uGloss;       // @control min=0 max=1 default=0.35 label="Gloss"
uniform float uSpeed;       // @control min=0 max=2 default=1 label="Speed"
uniform bool uDemo;         // @control default=true label="Tilt on its own when idle"
${BACKDROP_CONTROLS}`,
    PICTURE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float t = iTime * uSpeed * 6.28318 / 6.0;
  // Idle, it rests on each picture and tips over between them.
  float idle = uDemo ? clamp(1.8 * sin(t), -1.0, 1.0) : -1.0;
  float hover = clamp(iPointer.z, 0.0, 1.0);
  float tilt = mix(idle, clamp(2.0 * iPointer.x / iResolution.x - 1.0, -1.0, 1.0), hover);
  float u = fract(uv.x * uRidges);
  // Across each ridge the view changes picture at one angle, so a tilt sweeps the change over the ridge.
  float b = smoothstep(-0.3, 0.3, tilt + (u - 0.5) * 0.45);
  vec2 par = vec2(0.005 * tilt, 0.0);
  vec4 first = pictureRGBA(uImage, uv - par);
  vec4 second = pictureRGBA(uImageB, uv + par);
  vec4 col = mix(first, second, mix(uGhost, 1.0 - uGhost, b));
  col.rgb *= 0.88 + 0.12 * sin(3.14159 * u);
  float spec = exp(-pow((u - 0.5 - 0.35 * tilt) * 7.0, 2.0));
  col.rgb += uGloss * 0.22 * spec;
  fragColor = vec4(col.rgb, col.a);
}`,
  ),
  presets: [
    { name: "Fine ridges", values: { uRidges: 200, uGloss: 0.2 } },
    { name: "Cheap print", values: { uRidges: 50, uGhost: 0.2, uGloss: 0.5 } },
    { name: "Clean", values: { uGhost: 0, uGloss: 0 } },
    { name: "Hand only", values: { uDemo: false } },
  ],
};

export const afterimage: ShaderEffect = {
  kind: "shader",
  id: "afterimage",
  name: "Afterimage",
  description:
    "Stare at the dot on a picture in strange negative colours while a ring counts down; when it turns black and white the eye paints the real colours back in for a few seconds.",
  category: "optical",
  video: "filter",
  tags: ["optical", "illusion", "afterimage", "negative", "colour", "stare", "image"],
  loop: 18,
  source: glsl(
    `// Afterimage: the picture's colours inverted to stare at, then the picture in grey, which the eye colours.
uniform sampler2D uImage;    // @control wrap=mirror default=${SAMPLE_IMAGES.landscape} label="Image"
uniform float uStare;        // @control min=3 max=30 default=12 label="Stare (s)"
uniform float uAfter;        // @control min=2 max=15 default=6 label="Black and white (s)"
uniform float uStrength;     // @control min=0.5 max=2 default=1.3 label="Negative strength"
uniform bool uFullNegative;  // @control default=false label="Invert brightness too"
uniform vec3 uDot;           // @control color default=#FF2D2D label="Dot"
uniform float uDotSize;      // @control min=0.004 max=0.03 default=0.01 label="Dot size"
uniform bool uCountdown;     // @control default=true label="Countdown ring"
${BACKDROP_CONTROLS}`,
    PICTURE,
    LUMA,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float px = 1.0 / iResolution.y;
  vec2 p = (fragCoord - 0.5 * iResolution.xy) * px;
  float tt = mod(iTime, uStare + uAfter);
  float after = smoothstep(uStare, uStare + 0.12, tt);
  vec4 pic = pictureRGBA(uImage, uv);
  float g = luma(pic.rgb);
  // The opposite hues at the same brightness (or the full negative), which tire the eye toward the real ones.
  vec3 base = uFullNegative ? 1.0 - pic.rgb : pic.rgb;
  float gb = luma(base);
  vec3 neg = uFullNegative ? gb + (base - gb) * uStrength : g - (pic.rgb - g) * uStrength;
  vec3 col = mix(clamp(neg, 0.0, 1.0), vec3(g), after);
  float d = length(p);
  col = mix(col, uDot, 1.0 - smoothstep(uDotSize - px, uDotSize + px, d));
  if (uCountdown) {
    float ringR = uDotSize * 2.6;
    float ring = 1.0 - smoothstep(px, 2.0 * px, abs(d - ringR));
    float around = fract(atan(p.x, p.y) / 6.28318);
    float left = 1.0 - clamp(tt / uStare, 0.0, 1.0);
    col = mix(col, uDot, 0.85 * ring * step(around, left) * (1.0 - after));
  }
  fragColor = vec4(col, pic.a);
}`,
  ),
  presets: [
    { name: "Full negative", values: { uFullNegative: true, uStrength: 1 } },
    { name: "Quick", values: { uStare: 6, uAfter: 4 } },
    { name: "Portrait", values: { uImage: SAMPLE_IMAGES.portrait } },
    { name: "No countdown", values: { uCountdown: false } },
  ],
};

/** The optical illusions, in catalog order. */
export const opticalShaders: ShaderEffect[] = [
  peripheralDrift,
  opArtWaves,
  opArtBulge,
  scintillatingGrid,
  cafeWall,
  ouchiFloat,
  kinegram,
  anaglyph3d,
  lenticularFlip,
  afterimage,
];
