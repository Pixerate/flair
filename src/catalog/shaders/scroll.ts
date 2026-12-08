import { glsl, HASH, NOISE } from "../glsl.js";
import { SAMPLE_IMAGES } from "../images.js";
import type { ShaderEffect } from "../types.js";
import { BACKDROP_CONTROLS, PICTURE } from "./image.js";

/*
 * These read the scroll built-in the wrapper declares, `iScroll`: x the
 * canvas's progress through the viewport (0 as its top comes in at the
 * bottom, 1 as its bottom leaves at the top), y the page's scroll (0–1), z
 * the velocity (viewport heights a second, + down), w 1 while scrolling.
 * Where nothing scrolls (thumbnails, recordings) it is all zero, and each
 * effect plays an idle demo, a page scrolled slowly down and back up, that a
 * `uDemo` control turns off.
 */

/** `scrollDemo()`, and `scroll()`: `iScroll`, or the demo's. Needs a `uDemo` bool control. */
const SCROLL = `
bool scrollDemo() { return uDemo && dot(iScroll, iScroll) == 0.0; }
vec4 scroll() {
  if (!scrollDemo()) return iScroll;
  // Down and back up every 6 s, resting a moment at each end.
  float ph = fract(iTime / 6.0);
  float u = clamp(ph < 0.5 ? ph * 2.4 - 0.1 : (1.0 - ph) * 2.4 - 0.1, 0.0, 1.0);
  float x = u * u * (3.0 - 2.0 * u);
  float moving = u > 0.0 && u < 1.0 ? 1.0 : 0.0;
  // dx/dt in viewport heights a second (progress 0 to 1 being about two viewport heights): u moves 2.4 per 6 s.
  float v = moving * 6.0 * u * (1.0 - u) * (2.4 / 6.0) * 2.0 * (ph < 0.5 ? 1.0 : -1.0);
  return vec4(x, x, v, moving);
}`.trim();

const DEMO = `uniform bool uDemo;         // @control default=true label="Demo when not scrolled"`;

const OVER = `
vec4 over(vec4 acc, vec3 c, float a) {
  return vec4(acc.rgb * (1.0 - a) + c * a, acc.a * (1.0 - a) + a);
}
vec4 unpremultiply(vec4 acc) {
  return vec4(acc.rgb / max(acc.a, 1e-4), acc.a);
}`.trim();

export const scrollReveal: ShaderEffect = {
  kind: "shader",
  id: "scroll-reveal",
  name: "Scroll reveal",
  description: "A picture revealed by a soft wipe, dissolve, iris or blinds as it scrolls into view, settling from a slight zoom.",
  category: "scroll",
  video: "filter",
  transparent: true,
  tags: ["interactive", "scroll", "reveal", "wipe", "dissolve", "image", "landing-page"],
  source: glsl(
    `// Scroll reveal: the picture's coverage follows how far the canvas has come into view.
uniform sampler2D uImage;    // @control filter=mipmap wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform int uStyle;          // @control min=0 max=3 default=0 label="Style (wipe, dissolve, iris, blinds)"
uniform float uStart;        // @control min=0 max=1 default=0.1 label="Starts at"
uniform float uEnd;          // @control min=0 max=1 default=0.5 label="Done at"
uniform float uSoftness;     // @control min=0 max=0.4 default=0.12 label="Edge softness"
uniform float uZoom;         // @control min=0 max=0.3 default=0.08 label="Settle zoom"
uniform vec3 uEdge;          // @control color default=#FFFFFF label="Edge glow"
uniform float uEdgeGlow;     // @control min=0 max=1 default=0.35 label="Edge glow strength"
${BACKDROP_CONTROLS}
${DEMO}`,
    PICTURE,
    HASH,
    NOISE,
    SCROLL,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec4 s = scroll();
  float r = smoothstep(uStart, max(uEnd, uStart + 1e-3), s.x);
  // The field the reveal sweeps across, 0–1, and how far it has swept.
  float field;
  if (uStyle == 0) field = 1.0 - uv.y + 0.04 * (vnoise(vec2(uv.x * 9.0, 0.0)) - 0.5);
  else if (uStyle == 1) field = vnoise(fragCoord / iResolution.y * 18.0) * 0.6 + vnoise(fragCoord / iResolution.y * 60.0) * 0.4;
  else if (uStyle == 2) field = length((uv - 0.5) * vec2(iResolution.x / iResolution.y, 1.0)) / 0.9;
  else field = fract(uv.y * 8.0) * 0.9 + uv.y * 0.1;
  float soft = max(uSoftness, 1e-3);
  float edge = r * (1.0 + soft) - soft;
  float shown = smoothstep(edge + soft, edge, field);
  float rq = (field - edge - soft * 0.5) / (soft * 0.35 + 0.01);
  float rim = exp(-rq * rq) * (1.0 - step(0.999, r)) * step(0.001, r);
  // The picture settles from a slight zoom as it is revealed.
  vec2 at = (uv - 0.5) / (1.0 + uZoom * (1.0 - r)) + 0.5;
  vec4 pic = pictureRGBA(uImage, at);
  vec3 col = pic.rgb + uEdge * rim * uEdgeGlow;
  float alpha = pic.a * shown;
  fragColor = vec4(col, clamp(max(alpha, rim * uEdgeGlow * pic.a), 0.0, 1.0));
}`,
  ),
  presets: [
    { name: "Dissolve", values: { uStyle: 1, uSoftness: 0.2 } },
    { name: "Iris", values: { uStyle: 2, uSoftness: 0.05, uImage: SAMPLE_IMAGES.portrait } },
    { name: "Blinds", values: { uStyle: 3, uSoftness: 0.05, uEdgeGlow: 0, uImage: SAMPLE_IMAGES.city } },
  ],
};

export const parallaxLayers: ShaderEffect = {
  kind: "shader",
  id: "parallax-layers",
  name: "Parallax layers",
  description: "Layered hills under a sky, the near ones sliding further than the far ones as the page scrolls, for depth.",
  category: "scroll",
  tags: ["interactive", "scroll", "parallax", "landscape", "hills", "depth", "hero", "background"],
  source: glsl(
    `// Parallax layers: five ridgelines, each shifted by the scroll in proportion to how near it is.
uniform vec3 uSkyTop;        // @control color default=#1E3A8A label="Sky top"
uniform vec3 uSkyBottom;     // @control color default=#FDBA74 label="Sky horizon"
uniform vec3 uFar;           // @control color default=#A78BFA label="Far hills"
uniform vec3 uNear;          // @control color default=#1E1B4B label="Near hills"
uniform vec3 uSun;           // @control color default=#FFF7D6 label="Sun"
uniform float uDepth;        // @control min=0 max=1.5 default=0.6 label="Parallax depth"
uniform float uRough;        // @control min=0 max=1 default=0.5 label="Ruggedness"
uniform float uDrift;        // @control min=0 max=0.2 default=0.02 label="Drift"
${DEMO}`,
    HASH,
    NOISE,
    SCROLL,
    `float ridge(float x, float seed) {
  float h = vnoise(vec2(x * 1.3, seed)) * 0.6 + vnoise(vec2(x * 3.1, seed + 7.0)) * 0.3 * (0.5 + uRough) + vnoise(vec2(x * 8.0, seed + 3.0)) * 0.1 * uRough;
  return h;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float aspect = iResolution.x / iResolution.y;
  vec4 s = scroll();
  float shift = (s.x - 0.5) * uDepth;
  // The sky (and sun) move least: further away.
  float skyY = uv.y + shift * 0.15;
  vec3 col = mix(uSkyBottom, uSkyTop, smoothstep(0.1, 1.0, skyY));
  vec2 sun = vec2(0.68 * aspect, 0.62 - shift * 0.2);
  float d = length(vec2(uv.x * aspect, uv.y) - sun);
  col = mix(col, uSun, smoothstep(0.075, 0.07, d));
  col += uSun * exp(-d * 6.0) * 0.25;
  for (int i = 0; i < 5; i++) {
    float k = float(i) / 4.0;
    // Nearer layers sit lower, rise higher with the scroll, and drift faster.
    float base = 0.55 - 0.1 * float(i) + shift * (0.15 + 0.85 * k * k) ;
    float x = uv.x * aspect * (0.6 + 0.5 * k) + iTime * uDrift * (0.3 + k) + float(i) * 11.3;
    float top = base + ridge(x, float(i) * 5.0) * (0.18 + 0.05 * k);
    float layer = smoothstep(top + 1.5 / iResolution.y, top, uv.y);
    vec3 tint = mix(mix(uFar, uSkyBottom, 0.35), uNear, k);
    // Mist at each layer's foot.
    tint = mix(tint, uSkyBottom, 0.25 * (1.0 - k) * smoothstep(top - 0.25, top, uv.y) * 0.5);
    col = mix(col, tint, layer);
  }
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: [
    { name: "Night", values: { uSkyTop: [0.02, 0.03, 0.1], uSkyBottom: [0.15, 0.2, 0.4], uFar: [0.2, 0.25, 0.45], uNear: [0.02, 0.02, 0.06], uSun: [0.9, 0.92, 1] } },
    { name: "Forest", values: { uSkyTop: [0.55, 0.78, 0.95], uSkyBottom: [0.9, 0.95, 0.9], uFar: [0.45, 0.65, 0.55], uNear: [0.05, 0.2, 0.12], uRough: 0.9 } },
    { name: "Desert", values: { uSkyTop: [0.95, 0.55, 0.3], uSkyBottom: [1, 0.85, 0.6], uFar: [0.85, 0.55, 0.4], uNear: [0.45, 0.2, 0.12], uRough: 0.2 } },
  ],
};

export const scrollProgressGlow: ShaderEffect = {
  kind: "shader",
  id: "scroll-progress-glow",
  name: "Scroll progress glow",
  description: "A reading-progress bar along the top of the page, filling as you scroll, its glowing head flaring while you move.",
  category: "scroll",
  transparent: true,
  tags: ["interactive", "scroll", "progress", "reading", "bar", "overlay", "ui"],
  source: glsl(
    `// Scroll progress glow: a bar as long as the page's scroll, with a glow under it and a bright head.
uniform vec3 uColorA;        // @control color default=#22D3EE label="Start colour"
uniform vec3 uColorB;        // @control color default=#A855F7 label="End colour"
uniform float uHeight;       // @control min=1 max=16 default=4 label="Thickness (px)"
uniform float uGlow;         // @control min=0 max=2 default=1 label="Glow"
uniform bool uBottom;        // @control default=false label="Along the bottom"
uniform vec3 uTrack;         // @control color default=#FFFFFF label="Track"
uniform float uTrackAlpha;   // @control min=0 max=1 default=0.08 label="Track opacity"
${DEMO}`,
    SCROLL,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec4 s = scroll();
  float progress = clamp(s.y, 0.0, 1.0);
  float x = fragCoord.x;
  // Pixels from the bar's edge, into the page.
  float y = uBottom ? fragCoord.y : iResolution.y - fragCoord.y;
  float end = progress * iResolution.x;
  float inBar = clamp(uHeight - y + 0.5, 0.0, 1.0);
  float filled = clamp(end - x + 0.5, 0.0, 1.0);
  vec3 tint = mix(uColorA, uColorB, x / iResolution.x);
  float lit = 0.35 + 0.65 * s.w;
  // A glow spilling down from the filled part, and a flare round the head while scrolling.
  float under = filled * exp(-max(y - uHeight, 0.0) / (6.0 + 10.0 * s.w)) * 0.5 * uGlow * lit;
  float head = exp(-length(vec2(x - end, max(y - uHeight * 0.5, 0.0))) / (8.0 + 20.0 * s.w)) * uGlow * (0.4 + 0.9 * s.w) * step(0.001, progress);
  vec3 light = tint * (under + head * 1.4);
  vec4 bar = vec4(mix(uTrack, tint * (1.0 + 0.3 * s.w), filled), inBar * mix(uTrackAlpha, 1.0, filled));
  // Light over the bar, as straight colour with alpha.
  vec3 g = 1.0 - exp(-light);
  float ga = max(g.r, max(g.g, g.b));
  float alpha = bar.a + ga * (1.0 - bar.a);
  vec3 col = (bar.rgb * bar.a + g * (1.0 - bar.a)) / max(alpha, 1e-4);
  fragColor = vec4(col, alpha);
}`,
  ),
  presets: [
    { name: "Fire", values: { uColorA: [1, 0.8, 0.2], uColorB: [1, 0.2, 0.1], uHeight: 3 } },
    { name: "Thick, bottom", values: { uBottom: true, uHeight: 10, uGlow: 0.5, uTrackAlpha: 0.15 } },
  ],
};

export const scrollVelocityBlur: ShaderEffect = {
  kind: "shader",
  id: "scroll-velocity-blur",
  name: "Scroll velocity blur",
  description: "A picture smeared with motion blur and a colour split as fast as the page scrolls, sharp again when it stops.",
  category: "scroll",
  video: "filter",
  tags: ["interactive", "scroll", "motion-blur", "speed", "image", "chromatic"],
  source: glsl(
    `// Scroll velocity blur: samples along the scroll direction, as many viewport heights as it is moving per second.
uniform sampler2D uImage;    // @control filter=mipmap wrap=clamp default=${SAMPLE_IMAGES.city} label="Image"
uniform float uAmount;       // @control min=0 max=0.3 default=0.08 label="Blur per speed"
uniform float uMax;          // @control min=0.01 max=0.4 default=0.15 label="Most blur"
uniform float uSplit;        // @control min=0 max=1 default=0.4 label="Colour split"
uniform float uStretch;      // @control min=0 max=0.2 default=0.04 label="Stretch"
${BACKDROP_CONTROLS}
${DEMO}`,
    PICTURE,
    SCROLL,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec4 s = scroll();
  float v = s.z;
  float len = clamp(abs(v) * uAmount, 0.0, uMax) * sign(v);
  // A slight stretch along the scroll while moving.
  uv.y = (uv.y - 0.5) / (1.0 + uStretch * abs(len) / max(uMax, 1e-3)) + 0.5;
  vec4 acc = vec4(0.0);
  vec3 split = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    float t = (float(i) + 0.5) / 16.0 - 0.5;
    float w = 1.0 - abs(t) * 1.2;
    vec4 c = pictureRGBA(uImage, uv + vec2(0.0, t * len));
    acc += c * w;
    // Red trails, blue leads: a colour split along the motion.
    split += vec3(c.r * max(-t, 0.0), 0.0, c.b * max(t, 0.0)) * w;
  }
  acc /= 6.4;
  split /= 6.4;
  vec3 col = acc.rgb + (split * 2.0 - vec3(acc.r, 0.0, acc.b) * 0.5) * uSplit * clamp(abs(len) * 10.0, 0.0, 1.0);
  fragColor = vec4(clamp(col, 0.0, 1.0), clamp(acc.a, 0.0, 1.0));
}`,
  ),
  presets: [
    { name: "Subtle", values: { uAmount: 0.03, uSplit: 0.1, uStretch: 0 } },
    { name: "Warp speed", values: { uAmount: 0.2, uMax: 0.35, uSplit: 1, uStretch: 0.15 } },
  ],
};

export const scrollZoom: ShaderEffect = {
  kind: "shader",
  id: "scroll-zoom",
  name: "Scroll zoom",
  description: "A picture zooming in (or out) and drifting as it passes through the viewport, with an optional turn and vignette.",
  category: "scroll",
  video: "filter",
  tags: ["interactive", "scroll", "zoom", "ken-burns", "image", "hero"],
  source: glsl(
    `// Scroll zoom: the picture's scale, pan and turn follow its progress through the viewport.
uniform sampler2D uImage;    // @control filter=mipmap wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform float uFrom;         // @control min=0.5 max=3 default=1 label="Zoom entering"
uniform float uTo;           // @control min=0.5 max=3 default=1.6 label="Zoom leaving"
uniform vec2 uFocus;         // @control min=0 max=1 default=0.62,0.5 label="Zoom towards"
uniform float uPan;          // @control min=-0.3 max=0.3 default=0.06 label="Vertical drift"
uniform float uTurn;         // @control min=-30 max=30 default=0 label="Turn (degrees)"
uniform float uVignette;     // @control min=0 max=1 default=0.3 label="Vignette"
${BACKDROP_CONTROLS}
${DEMO}`,
    PICTURE,
    SCROLL,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec4 s = scroll();
  float k = s.x * s.x * (3.0 - 2.0 * s.x);
  float zoom = mix(uFrom, uTo, k);
  float a = radians(uTurn) * (k - 0.5);
  vec2 aspect = vec2(iResolution.x / iResolution.y, 1.0);
  vec2 p = (uv - uFocus) * aspect;
  p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p / zoom;
  vec2 at = p / aspect + uFocus + vec2(0.0, uPan * (k - 0.5));
  vec4 pic = pictureRGBA(uImage, at);
  float vig = 1.0 - uVignette * smoothstep(0.35, 0.95, length((uv - 0.5) * aspect) / length(aspect * 0.5));
  fragColor = vec4(pic.rgb * vig, pic.a);
}`,
  ),
  presets: [
    { name: "Zoom out", values: { uFrom: 1.8, uTo: 1 } },
    { name: "Dramatic turn", values: { uTo: 2.2, uTurn: 18, uVignette: 0.6, uImage: SAMPLE_IMAGES.city } },
  ],
};

export const scrollMaskExpand: ShaderEffect = {
  kind: "shader",
  id: "scroll-mask-expand",
  name: "Scroll mask expand",
  description: "A picture framed in a rounded card or pill window that expands smoothly to full-bleed as it scrolls into view.",
  category: "scroll",
  video: "filter",
  transparent: true,
  tags: ["interactive", "scroll", "mask", "reveal", "card", "hero", "image", "landing-page"],
  source: glsl(
    `// Scroll mask expand: a rounded card or pill window that opens to full-bleed as the canvas enters view.
uniform sampler2D uImage;    // @control filter=mipmap wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform float uStart;        // @control min=0 max=1 default=0.1 label="Starts at"
uniform float uEnd;          // @control min=0 max=1 default=0.55 label="Done at"
uniform float uInset;        // @control min=0.05 max=0.42 default=0.22 label="Initial inset"
uniform float uRadius;       // @control min=0 max=0.5 default=0.18 label="Corner radius"
uniform float uZoom;         // @control min=0 max=0.35 default=0.1 label="Settle zoom"
uniform float uShadow;       // @control min=0 max=1 default=0.35 label="Drop shadow"
uniform float uBorder;       // @control min=0 max=1 default=0.25 label="Border glow"
uniform vec3 uBorderColor;   // @control color default=#FFFFFF label="Border colour"
${BACKDROP_CONTROLS}
${DEMO}`,
    PICTURE,
    OVER,
    SCROLL,
    `float roundedBoxSDF(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - (b - r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec4 s = scroll();
  float r = smoothstep(uStart, max(uEnd, uStart + 1e-3), s.x);
  vec2 p = fragCoord - 0.5 * iResolution.xy;
  float minDim = min(iResolution.x, iResolution.y);
  vec2 startHalf = 0.5 * iResolution.xy * (1.0 - 2.0 * uInset);
  vec2 halfSize = mix(startHalf, 0.5 * iResolution.xy, r);
  float rad = mix(min(uRadius * minDim, min(halfSize.x, halfSize.y)), 0.0, r);
  float sd = roundedBoxSDF(p, halfSize, rad);
  float aa = max(fwidth(sd), 1.0);
  float mask = 1.0 - smoothstep(-0.5 * aa, 0.5 * aa, sd);
  // Soft drop shadow behind the inset frame, fading away as it reaches full-bleed.
  float ssd = roundedBoxSDF(p - vec2(0.0, -0.025 * minDim), halfSize, rad);
  float shad = (1.0 - smoothstep(-0.01 * minDim, 0.055 * minDim, ssd)) * uShadow * 0.45 * (1.0 - r);
  vec2 at = (uv - 0.5) / (1.0 + uZoom * (1.0 - r)) + 0.5;
  vec4 pic = pictureCoverRGBA(uImage, at);
  float rim = exp(-abs(sd) / max(aa * 1.6, 1.5)) * uBorder * (1.0 - r);
  vec4 acc = vec4(0.0);
  acc = over(acc, vec3(0.0), shad);
  acc = over(acc, mix(pic.rgb, uBorderColor, clamp(rim * 0.65, 0.0, 1.0)), mask * pic.a);
  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Pill window", values: { uRadius: 0.5, uInset: 0.25 } },
    { name: "Minimal card", values: { uShadow: 0.15, uBorder: 0, uZoom: 0.04 } },
    { name: "Cinema reveal", values: { uInset: 0.14, uRadius: 0.06, uImage: SAMPLE_IMAGES.city } },
  ],
};

export const scrollTilt: ShaderEffect = {
  kind: "shader",
  id: "scroll-tilt",
  name: "Scroll 3D tilt",
  description: "A product screenshot or card pitching from a 3D perspective angle into flat alignment with a soft shadow and gloss sheen as it scrolls into view.",
  category: "scroll",
  video: "filter",
  transparent: true,
  tags: ["interactive", "scroll", "3d", "perspective", "tilt", "card", "hero", "image", "landing-page"],
  source: glsl(
    `// Scroll 3D tilt: ray-plane homography pitching a card from tilted 3D to flat as it centres in the viewport.
uniform sampler2D uImage;    // @control filter=mipmap wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform float uTilt;         // @control min=-55 max=55 default=28 label="Pitch (degrees)"
uniform float uTurn;         // @control min=-40 max=40 default=-8 label="Yaw (degrees)"
uniform float uStart;        // @control min=0 max=1 default=0.08 label="Starts at"
uniform float uEnd;          // @control min=0 max=1 default=0.52 label="Flat at"
uniform float uPerspective;  // @control min=0.1 max=1 default=0.55 label="Perspective"
uniform float uScale;        // @control min=0.5 max=1 default=0.82 label="Card scale"
uniform float uCorner;       // @control min=0 max=0.25 default=0.06 label="Corner radius"
uniform float uSheen;        // @control min=0 max=1 default=0.45 label="Gloss sheen"
uniform float uShadow;       // @control min=0 max=1 default=0.5 label="Drop shadow"
uniform bool uExitTilt;      // @control default=false label="Tilt on exit"
${BACKDROP_CONTROLS}
${DEMO}`,
    PICTURE,
    OVER,
    SCROLL,
    `float tiltBoxSDF(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - (b - r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float aspect = iResolution.x / max(iResolution.y, 1.0);
  vec2 sp = (fragCoord / iResolution.xy - 0.5) * vec2(aspect, 1.0) * 2.0;
  vec4 s = scroll();
  float rIn = smoothstep(uStart, max(uEnd, uStart + 1e-3), s.x);
  float rOut = uExitTilt ? smoothstep(min(max(uEnd, 0.55), 0.97), 0.98, s.x) : 0.0;
  float k = (1.0 - rIn) - rOut;

  float ax = radians(uTilt) * k;
  float ay = radians(uTurn) * k;
  float cx = cos(ax), sx = sin(ax);
  float cy = cos(ay), sy = sin(ay);

  vec3 uAxis = vec3(cy, 0.0, -sy);
  vec3 vAxis = vec3(sy * sx, cx, cy * sx);
  vec3 nAxis = vec3(sy * cx, -sx, cy * cx);

  // Further back on wide canvases, so a yawed card's far corners stay in front of the camera.
  float D = mix(4.2, 1.6, clamp(uPerspective, 0.1, 1.0)) * max(aspect, 1.0);
  vec3 ro = vec3(0.0, 0.0, D);
  vec3 rd = normalize(vec3(sp.x, sp.y, -D));
  float denom = dot(rd, nAxis);
  float t = abs(denom) > 1e-4 ? -dot(ro, nAxis) / denom : -1.0;
  vec3 hit = ro + t * rd;

  vec2 halfExt = vec2(aspect, 1.0) * uScale;
  vec2 local = vec2(dot(hit, uAxis), dot(hit, vAxis));
  vec2 cardUV = local / (2.0 * halfExt) + 0.5;
  float rad = min(uCorner * 2.0, min(halfExt.x, halfExt.y));
  float sd = tiltBoxSDF(local, halfExt, rad);
  float aa = max(fwidth(sd), 0.003);
  float cardMask = t > 0.0 ? (1.0 - smoothstep(-0.5 * aa, 0.5 * aa, sd)) : 0.0;

  // Soft drop shadow offset in screen space.
  vec2 shadOff = vec2(0.06 * sy, -0.08 - 0.05 * abs(sx));
  float ssd = tiltBoxSDF(sp - shadOff, halfExt * 0.97, rad);
  float shad = (1.0 - smoothstep(-0.04, 0.18, ssd)) * uShadow * 0.42 * (0.25 + 0.75 * abs(k));

  vec4 pic = pictureCoverRGBA(uImage, clamp(cardUV, 0.0, 1.0));
  float sheenPos = (cardUV.x * 0.7 + cardUV.y * 0.3) - (0.5 - k * 0.45);
  float q = sheenPos / 0.14;
  float sheen = exp(-q * q) * uSheen * 0.4 * (0.25 + 0.75 * abs(k));
  float rim = exp(-abs(sd) / max(aa * 2.0, 0.01)) * 0.18 * abs(k);
  vec3 cardCol = clamp(pic.rgb + vec3(sheen + rim), 0.0, 1.0);

  vec4 acc = vec4(0.0);
  acc = over(acc, vec3(0.0), shad);
  acc = over(acc, cardCol, cardMask * pic.a);
  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Hero screenshot", values: { uTilt: 28, uTurn: -8, uScale: 0.82 } },
    { name: "Isometric pitch", values: { uTilt: 38, uTurn: 22, uPerspective: 0.75, uImage: SAMPLE_IMAGES.city } },
    { name: "Full bleed settle", values: { uTilt: 24, uTurn: 0, uScale: 1, uCorner: 0.02, uShadow: 0.3 } },
  ],
};

export const scrollCompare: ShaderEffect = {
  kind: "shader",
  id: "scroll-compare",
  name: "Scroll compare",
  description: "Two pictures compared across a divider that scrubs with the page's scroll, with an optional slanted wipe and dual-arrow handle.",
  category: "scroll",
  video: "filter",
  tags: ["interactive", "scroll", "compare", "before-after", "split-screen", "wipe", "image", "landing-page"],
  source: glsl(
    `// Scroll compare: two pictures wiped across by the canvas's scroll progress.
uniform sampler2D uImage;    // @control filter=mipmap wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Before image"
uniform sampler2D uAfter;    // @control filter=mipmap wrap=clamp default=${SAMPLE_IMAGES.city} label="After image"
uniform float uStart;        // @control min=0 max=1 default=0.15 label="Starts at"
uniform float uEnd;          // @control min=0 max=1 default=0.75 label="Done at"
uniform int uDirection;      // @control min=0 max=1 default=0 label="Direction (horizontal, vertical)"
uniform float uAngle;        // @control min=-45 max=45 default=0 label="Divider angle (degrees)"
uniform float uSoftness;     // @control min=0 max=0.2 default=0 label="Feather"
uniform vec3 uLine;          // @control color default=#FFFFFF label="Divider"
uniform float uLineWidth;    // @control min=0 max=16 default=3 label="Divider width"
uniform vec3 uHandle;        // @control color default=#0F172A label="Handle"
uniform float uHandleSize;   // @control min=0 max=0.15 default=0.055 label="Handle size"
${BACKDROP_CONTROLS}
${DEMO}`,
    PICTURE,
    SCROLL,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float aspect = iResolution.x / max(iResolution.y, 1.0);
  vec4 s = scroll();
  float r = smoothstep(uStart, max(uEnd, uStart + 1e-3), s.x);

  vec2 dir = uDirection == 0 ? vec2(1.0, 0.0) : vec2(0.0, -1.0);
  float a = radians(uAngle);
  float ca = cos(a), sa = sin(a);
  dir = vec2(dir.x * ca - dir.y * sa, dir.x * sa + dir.y * ca);
  vec2 perp = vec2(-dir.y, dir.x);

  vec2 p = (fragCoord - 0.5 * iResolution.xy) / max(iResolution.y, 1.0);
  float halfSpan = abs(dir.x) * 0.5 * aspect + abs(dir.y) * 0.5;
  // Before fills the canvas at the start; the divider sweeps back as the scroll goes on, After showing behind it.
  float splitPos = mix(halfSpan, -halfSpan, r);
  float d = dot(p, dir) - splitPos;

  float px = 1.0 / max(iResolution.y, 1.0);
  float feather = max(uSoftness * 0.5, px);
  float side = smoothstep(-feather, feather, d);
  vec4 col = mix(pictureCoverRGBA(uImage, uv), pictureCoverRGBA(uAfter, uv), side);

  float dPx = abs(d) * iResolution.y;
  float lw = uLineWidth;
  col.rgb *= 1.0 - 0.22 * exp(-dPx / (3.0 * lw + 1.0)) * step(0.01, lw);
  col = mix(col, vec4(uLine, col.a), clamp(0.5 * lw + 0.5 - dPx, 0.0, 1.0) * step(0.01, lw));

  float R = uHandleSize * iResolution.y;
  if (R >= 0.5) {
    vec2 c = dir * splitPos;
    vec2 off = (p - c) * iResolution.y;
    float dist = length(off);
    float shadow = (1.0 - smoothstep(R, R + 0.6 * R, length(off + vec2(0.0, 0.12 * R)))) * 0.25;
    col.rgb *= 1.0 - shadow;
    col = mix(col, vec4(uLine, col.a), clamp(R + lw - dist + 0.5, 0.0, 1.0));
    float disc = clamp(R - dist + 0.5, 0.0, 1.0);
    col = mix(col, vec4(uHandle, col.a), disc);
    vec2 l = vec2(dot(off, dir), dot(off, perp)) / max(R, 1.0);
    float ax = abs(l.x);
    float arrow = max(0.18 - ax, (abs(l.y) - 0.75 * (0.62 - ax)) * 0.8);
    col = mix(col, vec4(uLine, col.a), clamp(0.5 - arrow * R, 0.0, 1.0) * disc);
  }
  fragColor = col;
}`,
  ),
  presets: [
    { name: "Slanted wipe", values: { uAngle: 12, uLineWidth: 4 } },
    { name: "Soft blend", values: { uSoftness: 0.12, uLineWidth: 0, uHandleSize: 0 } },
    { name: "Vertical split", values: { uDirection: 1, uAngle: 0 } },
  ],
};

/** The scroll category's shaders: effects that follow the page's scrolling. */
export const scrollShaders: readonly ShaderEffect[] = [scrollReveal, parallaxLayers, scrollProgressGlow, scrollVelocityBlur, scrollZoom, scrollMaskExpand, scrollTilt, scrollCompare];
