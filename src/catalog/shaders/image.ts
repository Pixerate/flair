import { getTransitionGLSL, type TransitionType } from "../../shader/transition.js";
import { glsl, HASH, NOISE } from "../glsl.js";
import { SAMPLE_IMAGES } from "../images.js";
import type { ShaderEffect } from "../types.js";

/**
 * The controls {@link BACKDROP} reads: what shows through an image's
 * transparent parts. At opacity 1 an icon or cut-out (a Lucide icon, a logo)
 * sits on the backdrop colour; at 0 the effect keeps the image's alpha, for
 * overlays on a transparent canvas.
 */
export const BACKDROP_CONTROLS = `
uniform vec3 uBackdrop;          // @control color default=#FFFFFF label="Backdrop"
uniform float uBackdropAlpha;    // @control min=0 max=1 default=1 label="Backdrop opacity"`.trim();

/**
 * `overBackdrop(sample)`: an image sample laid over the backdrop (see
 * {@link BACKDROP_CONTROLS}), as straight colour and alpha.
 */
export const BACKDROP = `
// The sample is read as premultiplied: filtering a straight-alpha image whose clear pixels are
// black (as browsers decode them) premultiplies it, and the clamp clears colour a clear pixel kept.
vec4 overBackdrop(vec4 s) {
  vec3 colour = min(s.rgb, vec3(s.a)) + uBackdrop * uBackdropAlpha * (1.0 - s.a);
  float alpha = s.a + uBackdropAlpha * (1.0 - s.a);
  return vec4(colour / max(alpha, 1e-4), alpha);
}`.trim();

/**
 * `picture(tex, uv)`: the image over the backdrop (see {@link BACKDROP}), or a
 * test card while there is none (an empty image control is bound to a 1 × 1
 * placeholder), so effects show something before an image is chosen.
 * `pictureRGBA(tex, uv)` also gives its alpha, which effects pass on. Needs
 * the {@link BACKDROP_CONTROLS} uniforms.
 */
export const PICTURE = `
${BACKDROP}
vec3 testCard(vec2 uv) {
  vec3 sky = mix(vec3(0.98, 0.62, 0.42), vec3(0.24, 0.32, 0.72), uv.y);
  float sun = smoothstep(0.16, 0.15, length((uv - vec2(0.65, 0.58)) * vec2(1.6, 1.0)));
  float hills = step(uv.y, 0.32 + 0.06 * sin(uv.x * 9.0) + 0.04 * sin(uv.x * 23.0 + 1.0));
  vec3 col = mix(sky, vec3(1.0, 0.92, 0.7), sun);
  col = mix(col, vec3(0.12, 0.28, 0.24) + 0.08 * sin(uv.x * 40.0), hills);
  vec2 grid = abs(fract(uv * 8.0) - 0.5);
  col += 0.04 * step(0.48, max(grid.x, grid.y));
  return col;
}
vec2 fitCoverUV(sampler2D tex, vec2 uv) {
  ivec2 ts = textureSize(tex, 0);
  if (ts.x <= 1 || ts.y <= 1 || iResolution.x <= 0.0 || iResolution.y <= 0.0) return uv;
  float boxAspect = iResolution.x / iResolution.y;
  float texAspect = float(ts.x) / float(ts.y);
  vec2 scale = boxAspect > texAspect
    ? vec2(1.0, texAspect / boxAspect)
    : vec2(boxAspect / texAspect, 1.0);
  return (uv - 0.5) * scale + 0.5;
}
vec2 fitContainUV(sampler2D tex, vec2 uv) {
  ivec2 ts = textureSize(tex, 0);
  if (ts.x <= 1 || ts.y <= 1 || iResolution.x <= 0.0 || iResolution.y <= 0.0) return uv;
  float boxAspect = iResolution.x / iResolution.y;
  float texAspect = float(ts.x) / float(ts.y);
  vec2 scale = boxAspect > texAspect
    ? vec2(texAspect / boxAspect, 1.0)
    : vec2(1.0, boxAspect / texAspect);
  return (uv - 0.5) * scale + 0.5;
}
vec4 pictureRGBA(sampler2D tex, vec2 uv) {
  return textureSize(tex, 0).x > 1 ? overBackdrop(texture(tex, uv)) : vec4(testCard(fract(uv)), 1.0);
}
vec3 picture(sampler2D tex, vec2 uv) {
  return pictureRGBA(tex, uv).rgb;
}
vec4 pictureCoverRGBA(sampler2D tex, vec2 uv) {
  return pictureRGBA(tex, fitCoverUV(tex, uv));
}
vec3 pictureCover(sampler2D tex, vec2 uv) {
  return pictureCoverRGBA(tex, uv).rgb;
}`.trim();

export const imageRipple: ShaderEffect = {
  kind: "shader",
  id: "image-ripple",
  name: "Ripple",
  description: "An image rippling as if seen through water, from the pointer or the centre.",
  category: "image",
  video: "filter",
  tags: ["image", "water", "interactive", "distortion"],
  source: glsl(
    `// Ripple: an image rippling as if under water.
uniform sampler2D uImage;  // @control filter=linear wrap=mirror default=${SAMPLE_IMAGES.landscape} label="Image"
uniform float uAmplitude;  // @control min=0 max=0.05 default=0.012 label="Amplitude"
uniform float uFrequency;  // @control min=5 max=80 default=30 label="Frequency"
uniform float uSpeed;      // @control min=0 max=6 default=2 label="Speed"
${BACKDROP_CONTROLS}`,
    PICTURE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec2 centre = (iMouse.z > 0.0 ? iMouse.xy : 0.5 * iResolution.xy) / iResolution.xy;
  vec2 d = uv - centre;
  d.x *= iResolution.x / iResolution.y;
  float r = length(d);
  float wave = sin(r * uFrequency - iTime * uSpeed) * smoothstep(0.9, 0.0, r);
  vec2 offset = normalize(d + 1e-5) * wave * uAmplitude;
  vec4 pic = pictureRGBA(uImage, uv + offset);
  vec3 col = pic.rgb + 0.6 * max(wave, 0.0) * uAmplitude * 8.0;
  fragColor = vec4(col, pic.a);
}`,
  ),
};

export const imageGlitch: ShaderEffect = {
  kind: "shader",
  id: "image-glitch",
  name: "Glitch",
  description: "Digital glitch on an image: RGB split, slice displacement and blocky corruption in bursts.",
  category: "image",
  video: "filter",
  tags: ["image", "glitch", "cyber", "transition"],
  source: glsl(
    `// Glitch: RGB split, slice displacement and blocky corruption in bursts.
uniform sampler2D uImage;  // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform float uAmount;     // @control min=0 max=1 default=0.5 label="Amount"
uniform float uSplit;      // @control min=0 max=0.05 default=0.012 label="RGB split"
uniform float uRate;       // @control min=0.5 max=12 default=4 label="Bursts per second"
${BACKDROP_CONTROLS}`,
    HASH,
    PICTURE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float tick = floor(iTime * uRate);
  float burst = step(1.0 - uAmount * 0.6, hash12(vec2(tick, 1.0)));
  float slice = floor(uv.y * mix(8.0, 40.0, hash12(vec2(tick, 2.0))));
  float shift = (hash12(vec2(slice, tick)) - 0.5) * 0.15 * burst * step(0.6, hash12(vec2(slice, tick + 3.0)));
  vec2 block = floor(uv * vec2(16.0, 9.0));
  float corrupt = burst * step(0.97 - uAmount * 0.05, hash12(block + tick));
  vec2 st = uv + vec2(shift, 0.0);
  st = mix(st, floor(st * 24.0) / 24.0, corrupt);
  float split = uSplit * (0.3 + burst);
  vec4 r = pictureRGBA(uImage, st + vec2(split, 0.0));
  vec4 g = pictureRGBA(uImage, st);
  vec4 b = pictureRGBA(uImage, st - vec2(split, 0.0));
  vec3 col = vec3(r.r, g.g, b.b);
  col = mix(col, col.bgr, corrupt);
  col *= 0.92 + 0.08 * sin(fragCoord.y * 2.0);
  fragColor = vec4(col, max(max(r.a, g.a), b.a));
}`,
  ),
};

export const imageDuotone: ShaderEffect = {
  kind: "shader",
  id: "image-duotone",
  name: "Duotone",
  description: "An image mapped onto two colours, from its shadows to its highlights. For the gliding glare it used to have, lay `glare-sweep` over it.",
  category: "image",
  video: "filter",
  tags: ["image", "brand", "editorial", "colour"],
  source: glsl(
    `// Duotone: an image mapped onto two colours by its brightness.
uniform sampler2D uImage;  // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform vec3 uShadow;      // @control color default=#1E1B4B label="Shadows"
uniform vec3 uHighlight;   // @control color default=#FB7185 label="Highlights"
uniform float uContrast;   // @control min=0.5 max=3 default=1.2 label="Contrast"
${BACKDROP_CONTROLS}`,
    PICTURE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec4 src = pictureRGBA(uImage, uv);
  float l = dot(src.rgb, vec3(0.2126, 0.7152, 0.0722));
  l = clamp((l - 0.5) * uContrast + 0.5, 0.0, 1.0);
  fragColor = vec4(mix(uShadow, uHighlight, l), src.a);
}`,
  ),
  presets: [
    { name: "Spotify", values: { uShadow: [0.07, 0.1, 0.35], uHighlight: [0.12, 0.84, 0.38] } },
    { name: "Newsprint", values: { uShadow: [0.1, 0.1, 0.1], uHighlight: [0.96, 0.94, 0.88] } },
  ],
};

export const imagePixelate: ShaderEffect = {
  kind: "shader",
  id: "image-pixelate",
  name: "Pixel reveal",
  description: "An image resolving from big blocks to full detail, then back, in a loop.",
  category: "image",
  video: "filter",
  tags: ["image", "reveal", "transition", "8-bit"],
  loop: 4,
  source: glsl(
    `// Pixel reveal: an image resolving from blocks to full detail and back.
uniform sampler2D uImage;  // @control filter=nearest wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform float uMaxBlock;   // @control min=4 max=128 default=48 label="Largest block (px)"
uniform bool uAnimate;     // @control default=true label="Animate"
uniform float uProgress;   // @control min=0 max=1 default=1 label="Detail (when still)"
${BACKDROP_CONTROLS}`,
    PICTURE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float k = uAnimate ? 0.5 - 0.5 * cos(iTime * 6.28318 / 4.0) : uProgress;
  float block = max(1.0, floor(mix(uMaxBlock, 1.0, k)));
  vec2 cell = (floor(fragCoord / block) + 0.5) * block;
  fragColor = pictureRGBA(uImage, cell / iResolution.xy);
}`,
  ),
};

export const imageHalftone: ShaderEffect = {
  kind: "shader",
  id: "image-halftone",
  name: "Halftone",
  description: "An image printed as rotated halftone dots, breathing slightly.",
  category: "image",
  video: "filter",
  tags: ["image", "print", "comic", "pop-art"],
  source: glsl(
    `// Halftone: an image as rotated print dots.
uniform sampler2D uImage;  // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform vec3 uInk;         // @control color default=#111827 label="Ink"
uniform vec3 uPaper;       // @control color default=#FEF3C7 label="Paper"
uniform float uSpacing;    // @control min=3 max=30 default=8 label="Dot spacing (px)"
uniform float uAngle;      // @control min=0 max=90 default=45 label="Screen angle (°)"
${BACKDROP_CONTROLS}`,
    PICTURE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float a = radians(uAngle);
  mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
  vec2 q = r * fragCoord / uSpacing;
  vec2 cell = floor(q) + 0.5;
  vec2 centre = transpose(r) * cell * uSpacing;
  vec4 pic = pictureRGBA(uImage, centre / iResolution.xy);
  float l = dot(pic.rgb, vec3(0.2126, 0.7152, 0.0722));
  float radius = sqrt(1.0 - l) * 0.62 * (0.95 + 0.05 * sin(iTime * 2.0));
  float d = length(q - cell);
  float ink = smoothstep(radius + 0.06, radius - 0.06, d);
  fragColor = vec4(mix(uPaper, uInk, ink), pic.a);
}`,
  ),
};

export const crt: ShaderEffect = {
  kind: "shader",
  id: "crt",
  name: "CRT screen",
  description: "An image on a curved CRT: scanlines, shadow mask, bloom and flicker.",
  category: "crt",
  video: "filter",
  tags: ["crt", "tv", "image", "retro", "screen", "arcade"],
  source: glsl(
    `// CRT screen: an image on a curved tube with scanlines and a shadow mask.
uniform sampler2D uImage;   // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform float uCurve;       // @control min=0 max=0.5 default=0.15 label="Curvature"
uniform float uScanlines;   // @control min=0 max=1 default=0.5 label="Scanlines"
uniform float uMask;        // @control min=0 max=1 default=0.35 label="Shadow mask"
uniform float uFlicker;     // @control min=0 max=0.2 default=0.03 label="Flicker"
${BACKDROP_CONTROLS}`,
    HASH,
    PICTURE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy * 2.0 - 1.0;
  uv *= 1.0 + uCurve * dot(uv.yx, uv.yx) * 0.5;
  vec2 st = uv * 0.5 + 0.5;
  if (st.x < 0.0 || st.x > 1.0 || st.y < 0.0 || st.y > 1.0) {
    fragColor = vec4(0.0, 0.0, 0.0, uBackdropAlpha);
    return;
  }
  vec4 pic = pictureRGBA(uImage, st);
  vec3 col = pic.rgb;
  col += 0.25 * picture(uImage, st + vec2(0.003, 0.0)) * col;
  float scan = 1.0 - uScanlines * 0.5 * (1.0 - cos(st.y * iResolution.y * 3.14159));
  float m = mod(fragCoord.x, 3.0);
  vec3 mask = mix(vec3(1.0), vec3(m < 1.0 ? 1.2 : 0.8, m >= 1.0 && m < 2.0 ? 1.2 : 0.8, m >= 2.0 ? 1.2 : 0.8), uMask);
  col *= scan * mask;
  col *= 1.0 - uFlicker * hash12(vec2(floor(iTime * 24.0), 0.0));
  col *= smoothstep(1.0, 0.7, max(abs(uv.x), abs(uv.y)) * 0.98 + 0.02 * length(uv));
  fragColor = vec4(col, pic.a);
}`,
  ),
};

export const filmGrain: ShaderEffect = {
  kind: "shader",
  id: "film-look",
  name: "Film look",
  description: "An image graded like film: grain, gate weave, halation and vignette.",
  category: "image",
  video: "filter",
  tags: ["image", "cinematic", "grain", "vintage"],
  source: glsl(
    `// Film look: grain, gate weave, halation and vignette.
uniform sampler2D uImage;   // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform float uGrain;       // @control min=0 max=0.3 default=0.08 label="Grain"
uniform float uWeave;       // @control min=0 max=0.01 default=0.0015 label="Gate weave"
uniform float uHalation;    // @control min=0 max=1 default=0.3 label="Halation"
uniform float uVignette;    // @control min=0 max=1 default=0.45 label="Vignette"
uniform vec3 uTint;         // @control color default=#FFF1DC label="Print tint"
${BACKDROP_CONTROLS}`,
    HASH,
    NOISE,
    PICTURE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float frame = floor(iTime * 24.0);
  uv += uWeave * (vec2(vnoise(vec2(frame * 0.3, 0.0)), vnoise(vec2(0.0, frame * 0.3))) - 0.5);
  vec4 pic = pictureRGBA(uImage, uv);
  vec3 col = pic.rgb;
  vec3 blur = (picture(uImage, uv + vec2(0.006, 0.0)) + picture(uImage, uv - vec2(0.006, 0.0)) +
               picture(uImage, uv + vec2(0.0, 0.006)) + picture(uImage, uv - vec2(0.0, 0.006))) * 0.25;
  float bright = smoothstep(0.6, 1.0, dot(blur, vec3(0.333)));
  col += vec3(1.0, 0.3, 0.1) * bright * uHalation * 0.5;
  col *= uTint;
  col += (hash12(fragCoord + frame * 31.7) - 0.5) * uGrain;
  col *= 1.0 - uVignette * smoothstep(0.3, 0.9, length(uv - 0.5) * 1.3);
  fragColor = vec4(col, pic.a);
}`,
  ),
};

const TRANSITIONS: { type: TransitionType; id: string; name: string; description: string }[] = [
  { type: "linearWipe", id: "wipe", name: "Wipe", description: "A soft-edged wipe from one image to the next." },
  { type: "radialIris", id: "iris", name: "Iris", description: "A circle opening from the centre onto the next image." },
  { type: "blockDissolve", id: "block-dissolve", name: "Block dissolve", description: "Random blocks switching to the next image." },
  { type: "gridWipe", id: "grid-wipe", name: "Grid wipe", description: "A diagonal cascade of cells revealing the next image." },
  { type: "glassWipe", id: "glass-wipe", name: "Glass wipe", description: "A refracting glass edge sweeping across." },
  { type: "twister", id: "twister", name: "Twister", description: "A swirl that twists one image into the next." },
  { type: "lightLeak", id: "light-leak", name: "Light leak", description: "A warm flare of light burning through to the next image." },
  { type: "crossZoom", id: "cross-zoom", name: "Cross zoom", description: "A zoom blur punching through to the next image." },
];

/** The transitions (see `getTransitionGLSL`) as looping effects between two images. */
export const transitions: ShaderEffect[] = TRANSITIONS.map(({ type, id, name, description }) => ({
  kind: "shader",
  id: `transition-${id}`,
  name,
  description: `${description} Loops back and forth; or turn Animate off and set Progress.`,
  category: "transition",
  video: "transition",
  tags: ["transition", "image", "slideshow"],
  loop: 4,
  source: glsl(
    `// ${name} transition between two images. Progress runs 0 → 1 → 0 when animated.
uniform sampler2D uFrom;   // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="From image"
uniform sampler2D uTo;     // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.city} label="To image"
uniform bool uAnimate;     // @control default=true label="Animate"
uniform float uProgress;   // @control min=0 max=1 default=0.5 label="Progress (when still)"
${BACKDROP_CONTROLS}`,
    BACKDROP,
    getTransitionGLSL(type),
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float p = uAnimate ? smoothstep(0.1, 0.9, 0.5 - 0.5 * cos(iTime * 6.28318 / 4.0)) : uProgress;
  fragColor = overBackdrop(flair_transition(uFrom, uTo, uv, p));
}`,
  ),
}));

export const transitionPush: ShaderEffect = {
  kind: "shader",
  id: "transition-push",
  name: "Push",
  description: "Push, slide over, slide away or split (barn doors) between two images, with easing, motion blur and an optional gap line. In split mode Direction picks the doors: 0 opens horizontally from the centre, 1 closes horizontally from the edges, 2 opens vertically, 3 closes vertically. Loops back and forth; or turn Animate off and set Progress.",
  category: "transition",
  video: "transition",
  tags: ["transition", "push", "slide", "split", "barn-door", "image", "slideshow"],
  loop: 4,
  source: glsl(
    `// Push / Slide / Split transition between two images. Progress runs 0 -> 1 -> 0 when animated.
uniform sampler2D uFrom;   // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="From image"
uniform sampler2D uTo;     // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.city} label="To image"
uniform bool uAnimate;     // @control default=true label="Animate"
uniform float uProgress;   // @control min=0 max=1 default=0.5 label="Progress (when still)"
uniform int uMode;         // @control min=0 max=3 default=0 label="Mode (0 push, 1 slide over, 2 slide away, 3 split)"
uniform int uDirection;    // @control min=0 max=3 default=0 label="Direction (0 left, 1 right, 2 up, 3 down; split: 0/2 open, 1/3 close)"
uniform float uEase;       // @control min=0 max=1 default=0.7 label="Ease"
uniform float uMotionBlur; // @control min=0 max=1 default=0 label="Motion blur"
uniform float uGap;        // @control min=0 max=0.1 default=0 label="Gap (fraction of the shorter side)"
uniform vec3 uGapColor;    // @control color default=#000000 label="Gap colour"
${BACKDROP_CONTROLS}`,
    PICTURE,
    `vec4 pushSample(sampler2D tex, vec2 puv, vec2 axis, float blurLen) {
  if (blurLen <= 1e-4) {
    return pictureCoverRGBA(tex, clamp(puv, 0.0, 1.0));
  }
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 9; i++) {
    float k = (float(i) + 0.5) / 9.0 - 0.5;
    sum += pictureCoverRGBA(tex, clamp(puv + axis * (blurLen * k), 0.0, 1.0));
  }
  return sum / 9.0;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float p = clamp(uAnimate ? smoothstep(0.1, 0.9, 0.5 - 0.5 * cos(iTime * 6.28318 / 4.0)) : uProgress, 0.0, 1.0);
  float ease = clamp(uEase, 0.0, 1.0);
  float t = mix(p, p * p * (3.0 - 2.0 * p), ease);
  float vel = mix(1.0, 6.0 * p * (1.0 - p), ease);
  float activeMask = (p <= 0.0 || p >= 1.0) ? 0.0 : 1.0;
  float blurLen = clamp(uMotionBlur, 0.0, 1.0) * 0.08 * vel * activeMask;
  // The gap is a fraction of the shorter side, so it is the same width in pixels whichever way it runs.
  float g = clamp(uGap, 0.0, 0.1) * min(iResolution.x, iResolution.y) / (uDirection < 2 ? iResolution.x : iResolution.y);
  vec2 axis = uDirection < 2 ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 gapCol = vec4(uGapColor, 1.0);

  if (uMode == 0) {
    // Push: both shots move together.
    float shift = t * (1.0 + g);
    if (uDirection == 0 || uDirection == 3) {
      float coord = uDirection == 0 ? uv.x : uv.y;
      float seamA = 1.0 - shift;
      float seamB = seamA + g;
      if (coord < seamA || (t == 0.0 && coord <= seamA)) {
        fragColor = pushSample(uFrom, uv + axis * shift, axis, blurLen);
      } else if (coord < seamB) {
        fragColor = gapCol;
      } else {
        fragColor = pushSample(uTo, uv - axis * seamB, axis, blurLen);
      }
    } else {
      float coord = uDirection == 1 ? uv.x : uv.y;
      float seamB = shift - g;
      float seamA = shift;
      if (coord < seamB) {
        fragColor = pushSample(uTo, uv + axis * (1.0 - seamB), axis, blurLen);
      } else if (coord < seamA) {
        fragColor = gapCol;
      } else {
        fragColor = pushSample(uFrom, uv - axis * shift, axis, blurLen);
      }
    }
  } else if (uMode == 1) {
    // Slide over: To slides over stationary From. The gap travels with To's edge, so it starts and ends off screen.
    if (uDirection == 0 || uDirection == 3) {
      float coord = uDirection == 0 ? uv.x : uv.y;
      float edge = 1.0 - t * (1.0 + g) + g;
      if (coord >= edge) {
        fragColor = pushSample(uTo, uv - axis * edge, axis, blurLen);
      } else if (coord >= edge - g) {
        fragColor = gapCol;
      } else {
        fragColor = pictureCoverRGBA(uFrom, uv);
      }
    } else {
      float coord = uDirection == 1 ? uv.x : uv.y;
      float edge = t * (1.0 + g) - g;
      if (coord < edge) {
        fragColor = pushSample(uTo, uv + axis * (1.0 - edge), axis, blurLen);
      } else if (coord < edge + g) {
        fragColor = gapCol;
      } else {
        fragColor = pictureCoverRGBA(uFrom, uv);
      }
    }
  } else if (uMode == 2) {
    // Slide away: From slides off revealing stationary To, the gap trailing behind it.
    if (uDirection == 0 || uDirection == 3) {
      float coord = uDirection == 0 ? uv.x : uv.y;
      float shift = t * (1.0 + g);
      float edge = 1.0 - shift;
      if (coord < edge) {
        fragColor = pushSample(uFrom, uv + axis * shift, axis, blurLen);
      } else if (coord < edge + g) {
        fragColor = gapCol;
      } else {
        fragColor = pictureCoverRGBA(uTo, uv);
      }
    } else {
      float coord = uDirection == 1 ? uv.x : uv.y;
      float edge = t * (1.0 + g);
      if (coord >= edge) {
        fragColor = pushSample(uFrom, uv - axis * edge, axis, blurLen);
      } else if (coord >= edge - g) {
        fragColor = gapCol;
      } else {
        fragColor = pictureCoverRGBA(uTo, uv);
      }
    }
  } else {
    // Split (barn doors): 0 (horizontal) / 2 (vertical) open from the centre revealing To;
    // 1 (horizontal) / 3 (vertical) close from the edges over From.
    bool horiz = uDirection < 2;
    bool open = (uDirection == 0 || uDirection == 2);
    vec2 splitAxis = horiz ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    float c = horiz ? uv.x : uv.y;
    float d = abs(c - 0.5);
    float side = c < 0.5 ? 1.0 : -1.0;
    float halfGap = g * 0.5;
    if (open) {
      float cut = t * (0.5 + halfGap) - halfGap;
      if (d < cut) {
        fragColor = pictureCoverRGBA(uTo, uv);
      } else if (d < cut + halfGap) {
        fragColor = gapCol;
      } else {
        fragColor = pushSample(uFrom, uv + splitAxis * (side * (cut + halfGap)), splitAxis, blurLen * 0.5);
      }
    } else {
      float cut = (0.5 + halfGap) * (1.0 - t);
      if (d >= cut) {
        fragColor = pushSample(uTo, uv + splitAxis * (side * cut), splitAxis, blurLen * 0.5);
      } else if (d >= cut - halfGap) {
        fragColor = gapCol;
      } else {
        fragColor = pictureCoverRGBA(uFrom, uv);
      }
    }
  }
}`,
  ),
  presets: [
    { name: "Push left", values: { uMode: 0, uDirection: 0 } },
    { name: "Slide up", values: { uMode: 1, uDirection: 2 } },
    { name: "Barn doors", values: { uMode: 3, uDirection: 0 } },
    { name: "Split up/down", values: { uMode: 3, uDirection: 2 } },
  ],
};

export const transitionDip: ShaderEffect = {
  kind: "shader",
  id: "transition-dip",
  name: "Dip to colour",
  description: "Dips the outgoing image into a solid colour (black, white, or any tint), holds briefly, and fades into the next image. Loops back and forth; or turn Animate off and set Progress.",
  category: "transition",
  video: "transition",
  tags: ["transition", "dip", "fade", "black", "white", "flash", "image", "slideshow"],
  loop: 4,
  source: glsl(
    `// Dip to colour transition between two images. Progress runs 0 -> 1 -> 0 when animated.
uniform sampler2D uFrom;   // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="From image"
uniform sampler2D uTo;     // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.city} label="To image"
uniform bool uAnimate;     // @control default=true label="Animate"
uniform float uProgress;   // @control min=0 max=1 default=0.5 label="Progress (when still)"
uniform vec3 uColor;       // @control color default=#000000 label="Dip colour"
uniform float uHold;       // @control min=0 max=0.8 default=0.12 label="Hold"
uniform int uCurve;        // @control min=0 max=2 default=0 label="Curve (0 smooth, 1 linear, 2 flash)"
${BACKDROP_CONTROLS}`,
    PICTURE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float p = clamp(uAnimate ? smoothstep(0.1, 0.9, 0.5 - 0.5 * cos(iTime * 6.28318 / 4.0)) : uProgress, 0.0, 1.0);
  float halfHold = clamp(uHold, 0.0, 0.8) * 0.5;
  float tInEnd = 0.5 - halfHold;
  float tOutStart = 0.5 + halfHold;
  float amount = 0.0;
  if (p <= 0.0 || p >= 1.0) {
    amount = 0.0;
  } else if (p >= tInEnd && p <= tOutStart) {
    amount = 1.0;
  } else if (p < tInEnd) {
    float x = clamp(p / max(tInEnd, 1e-6), 0.0, 1.0);
    if (uCurve == 1) amount = x;
    else if (uCurve == 2) amount = 1.0 - pow(1.0 - x, 3.0);
    else amount = x * x * (3.0 - 2.0 * x);
  } else {
    float x = clamp((p - tOutStart) / max(1.0 - tOutStart, 1e-6), 0.0, 1.0);
    if (uCurve == 1) amount = 1.0 - x;
    else if (uCurve == 2) amount = pow(1.0 - x, 2.5);
    else amount = 1.0 - x * x * (3.0 - 2.0 * x);
  }
  vec4 base = p < 0.5 ? pictureCoverRGBA(uFrom, uv) : pictureCoverRGBA(uTo, uv);
  if (uCurve == 2) {
    base.rgb += uColor * (0.2 * amount * (1.0 - amount));
  }
  fragColor = mix(base, vec4(uColor, 1.0), amount);
}`,
  ),
  presets: [
    { name: "Dip to black", values: { uColor: [0, 0, 0], uHold: 0.12, uCurve: 0 } },
    { name: "Dip to white", values: { uColor: [1, 1, 1], uHold: 0.1, uCurve: 0 } },
    { name: "Flash", values: { uColor: [1, 1, 1], uHold: 0, uCurve: 2 } },
  ],
};
