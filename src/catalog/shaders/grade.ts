import { COLOUR_SPACE, glsl, HASH, NOISE } from "../glsl.js";
import { SAMPLE_IMAGES } from "../images.js";
import type { ControlValue } from "../../shader/controls.js";
import type { ShaderEffect } from "../types.js";
import { BACKDROP_CONTROLS, PICTURE } from "./image.js";

/*
 * Colour grading: a picture or video put through the steps a colourist works
 * in, in the colour spaces they belong in. Exposure, white balance, contrast
 * and a highlight shoulder in linear light; lift, gamma and gain and a matte
 * fade on the display curve; saturation, vibrance, hue secondaries and split
 * toning in Oklab, where hue and chroma stay even; with skin tones held back
 * from the grade. The defaults show a teal and orange grade, so the effect
 * does something when applied; "Neutral (no grade)" leaves the picture alone,
 * and the looks are presets: a starting grade to tune.
 * Each is in the "grade" category, browsed under Pictures.
 */

/**
 * `hueBand(h, centre, width)`: how far the Oklab hue `h` (radians) lies
 * inside a band `width` radians either side of `centre`, smoothly from 1 at
 * its centre to 0 at its edges, wrapping round the hue circle.
 */
const HUE_BAND = `
float hueBand(float h, float centre, float width) {
  float d = abs(mod(h - centre + 3.14159265, 6.28318531) - 3.14159265);
  float t = clamp(1.0 - d / width, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}`.trim();

/**
 * The grade's controls at rest: each does nothing. Every look is these with
 * its own changes, so a preset says its whole grade and never depends on the
 * defaults (which show a look, so the effect does something when applied).
 */
const GRADE_NEUTRAL: Record<string, ControlValue> = {
  uAmount: 1, uExposure: 0, uTemperature: 0, uTint: 0, uContrast: 1, uShoulder: 0, uLift: [0, 0, 0], uGamma: [1, 1, 1], uGain: [1, 1, 1],
  uFade: 0, uSaturation: 1, uVibrance: 0, uGreenHue: 0, uGreenSat: 0, uBlueHue: 0, uBlueSat: 0,
  uShadowTone: [31 / 255, 111 / 255, 128 / 255], uHighlightTone: [1, 165 / 255, 79 / 255], uSplit: 0, uSplitBalance: 0, uSkinProtect: 0,
};

export const colourGrade: ShaderEffect = {
  kind: "shader",
  id: "colour-grade",
  name: "Colour grade",
  description:
    "A picture or video graded the way a colourist grades it: exposure, white balance, contrast and a soft highlight roll-off in linear light; lift, gamma and gain per channel; a matte fade; saturation and vibrance; greens and blues shifted on their own; shadows and highlights split-toned; and skin tones protected from it all. It shows a teal and orange grade by default; start from the Neutral preset for an untouched picture, or from a look: teal and orange, golden hour, slide film, cross-processed, noir and more.",
  category: "grade",
  video: "filter",
  before: { uAmount: 0 },
  tags: ["grade", "colour-grade", "color-grading", "color-correction", "lut", "look", "cinematic", "film", "teal-orange", "white-balance", "split-toning", "image", "video"],
  source: glsl(
    `// Colour grade: sRGB decoded to linear light; exposure (stops), white balance (a von Kries scale of the cone
// responses, keeping white's luminance), contrast as a power about mid grey (0.18) and a shoulder rolling highlights
// off toward white instead of clipping. Back on the display curve: lift, gamma and gain per channel and a matte fade
// lifting the blacks. Then in Oklab: greens and blues turned and saturated on their own, saturation, vibrance
// (weighted to muted colours) and split toning (shadows and highlights pushed toward two hues), with skin hues held
// back toward their primary grade. Mixed with the original by Amount and dithered so gradients don't band.
uniform sampler2D uImage;     // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform float uAmount;        // @control min=0 max=1 default=1 label="Amount"
uniform float uExposure;      // @control min=-3 max=3 step=0.05 default=0 unit="stops" label="Exposure"
uniform float uTemperature;   // @control min=-1 max=1 default=0 label="Temperature (cool − / warm +)"
uniform float uTint;          // @control min=-1 max=1 default=0 label="Tint (green − / magenta +)"
uniform float uContrast;      // @control min=0.5 max=2 default=1.15 label="Contrast"
uniform float uShoulder;      // @control min=0 max=1 default=0.5 label="Highlight roll-off"
uniform vec3 uLift;           // @control min=-0.25 max=0.25 step=0.005 default=0 label="Lift (shadows, R G B)"
uniform vec3 uGamma;          // @control min=0.5 max=2 step=0.01 default=1 label="Gamma (midtones, R G B)"
uniform vec3 uGain;           // @control min=0.5 max=1.5 step=0.01 default=1 label="Gain (highlights, R G B)"
uniform float uFade;          // @control min=0 max=1 default=0 label="Matte fade"
uniform float uSaturation;    // @control min=0 max=2 default=1 label="Saturation"
uniform float uVibrance;      // @control min=-1 max=1 default=0.2 label="Vibrance"
uniform float uGreenHue;      // @control min=-1 max=1 default=0.45 label="Greens hue (yellow − / teal +)"
uniform float uGreenSat;      // @control min=-1 max=1 default=-0.3 label="Greens saturation"
uniform float uBlueHue;       // @control min=-1 max=1 default=-0.3 label="Blues hue (cyan − / violet +)"
uniform float uBlueSat;       // @control min=-1 max=1 default=0 label="Blues saturation"
uniform vec3 uShadowTone;     // @control color default=#1A7380 label="Shadow tone"
uniform vec3 uHighlightTone;  // @control color default=#FF9E4D label="Highlight tone"
uniform float uSplit;         // @control min=0 max=1 default=0.7 label="Split toning"
uniform float uSplitBalance;  // @control min=-1 max=1 default=0 label="Split balance (shadows − / highlights +)"
uniform float uSkinProtect;   // @control min=0 max=1 default=0.8 label="Protect skin tones"
${BACKDROP_CONTROLS}`,
    HASH,
    PICTURE,
    COLOUR_SPACE,
    HUE_BAND,
    `// The direction a tone colour pushes Oklab's a and b, scaled to a full push of 0.1 (none for a grey).
vec2 toneDirection(vec3 tone) {
  vec2 ab = linearToOklab(srgbToLinear(tone)).yz;
  float len = length(ab);
  return len > 1e-3 ? ab / len * 0.1 : vec2(0.0);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec4 pic = pictureRGBA(uImage, uv);
  vec3 source = clamp(pic.rgb, 0.0, 1.0);

  // Linear light: exposure, white balance, contrast about mid grey, then the shoulder.
  vec3 lin = srgbToLinear(source) * exp2(uExposure);
  vec3 wb = vec3(exp2(0.15 * uTemperature), exp2(-0.2 * uTint), exp2(-0.45 * uTemperature));
  float whiteLum = dot(LMS_TO_LIN * wb, vec3(0.2126, 0.7152, 0.0722));
  lin = LMS_TO_LIN * (LIN_TO_LMS * lin * wb) / whiteLum;
  lin = 0.18 * pow(max(lin, 0.0) / 0.18, vec3(uContrast));
  float knee = 1.0 - 0.75 * uShoulder;
  if (uShoulder > 0.0) {
    float span = 1.0 - knee;
    vec3 over = max(lin - knee, 0.0);
    lin = mix(lin, knee + span * (1.0 - exp(-over / span)), step(knee, lin));
  }

  // Display curve: lift, gamma and gain, then the matte fade.
  vec3 d = clamp(linearToSrgb(lin), 0.0, 1.0);
  d = pow(max(uGain * (d + uLift * (1.0 - d)), 0.0), 1.0 / uGamma);
  float black = 0.22 * uFade;
  d = black + d * (1.0 - black - 0.06 * uFade);

  // Oklab: secondaries, saturation, vibrance and split toning.
  vec3 lab = linearToOklab(srgbToLinear(d));
  vec2 primaryAB = lab.yz;
  float chroma = length(lab.yz);
  // A grey has no hue (atan(0, 0) is undefined), and its chroma of 0 keeps it grey whatever hue it is given.
  float hue = chroma > 1e-6 ? atan(lab.z, lab.y) : 0.0;
  float colourful = smoothstep(0.01, 0.05, chroma);
  float greens = hueBand(hue, 2.3, 0.75) * colourful;
  float blues = hueBand(hue, 4.4, 0.7) * colourful;
  float skin = hueBand(hue, 0.95, 0.45) * colourful * (1.0 - smoothstep(0.12, 0.2, chroma));
  hue += 0.7 * (uGreenHue * greens + uBlueHue * blues);
  chroma *= max(1.0 + uGreenSat * greens + uBlueSat * blues, 0.0);
  chroma *= uSaturation * max(1.0 + uVibrance * (1.0 - smoothstep(0.0, 0.18, chroma)), 0.0);
  lab.yz = chroma * vec2(cos(hue), sin(hue));
  float pivot = clamp(0.5 + 0.3 * uSplitBalance, 0.05, 0.95);
  float shadows = 1.0 - smoothstep(0.0, pivot, lab.x);
  float highlights = smoothstep(pivot, 1.0, lab.x);
  lab.yz += uSplit * (shadows * toneDirection(uShadowTone) + highlights * toneDirection(uHighlightTone));
  lab.yz = mix(lab.yz, primaryAB * min(uSaturation, 1.0), skin * uSkinProtect);

  vec3 graded = clamp(linearToSrgb(oklabToLinear(lab)), 0.0, 1.0);
  vec3 col = mix(source, graded, uAmount);
  col += (hash12(fragCoord) - 0.5) / 255.0;
  fragColor = vec4(col, pic.a);
}`,
  ),
  presets: [
    { name: "Neutral (no grade)", values: { ...GRADE_NEUTRAL } },
    {
      name: "Teal and orange",
      values: { ...GRADE_NEUTRAL, uContrast: 1.15, uShoulder: 0.5, uSplit: 0.7, uShadowTone: [0.1, 0.45, 0.5], uHighlightTone: [1, 0.62, 0.3], uSkinProtect: 0.8, uVibrance: 0.2, uGreenHue: 0.45, uGreenSat: -0.3, uBlueHue: -0.3 },
    },
    {
      name: "Golden hour",
      values: { ...GRADE_NEUTRAL, uTemperature: 0.45, uTint: 0.1, uGain: [1.04, 1, 0.92], uShoulder: 0.45, uVibrance: 0.25, uSplit: 0.35, uSplitBalance: 0.3, uHighlightTone: [1, 0.7, 0.35], uShadowTone: [0.45, 0.3, 0.45] },
    },
    {
      name: "Steel thriller",
      values: { ...GRADE_NEUTRAL, uTemperature: -0.3, uTint: -0.2, uSaturation: 0.7, uContrast: 1.2, uShoulder: 0.6, uLift: [-0.02, 0, 0.01], uSplit: 0.4, uShadowTone: [0.2, 0.5, 0.42], uHighlightTone: [0.95, 0.95, 0.8], uSkinProtect: 0.5 },
    },
    {
      name: "Matte film",
      values: { ...GRADE_NEUTRAL, uFade: 0.5, uContrast: 0.9, uSaturation: 0.85, uShoulder: 0.7, uSplit: 0.3, uShadowTone: [0.3, 0.4, 0.5], uHighlightTone: [1, 0.85, 0.65] },
    },
    {
      name: "Warm slide film",
      values: { ...GRADE_NEUTRAL, uContrast: 1.25, uSaturation: 1.15, uVibrance: 0.2, uTemperature: 0.15, uLift: [-0.015, -0.015, -0.01], uGreenHue: -0.2, uBlueHue: -0.15, uBlueSat: 0.2, uShoulder: 0.3, uSkinProtect: 0.4 },
    },
    {
      name: "Cool slide film",
      values: { ...GRADE_NEUTRAL, uContrast: 1.15, uSaturation: 1.1, uTemperature: -0.1, uTint: -0.05, uGreenHue: 0.35, uGreenSat: 0.3, uBlueSat: 0.2, uShoulder: 0.35, uSkinProtect: 0.5 },
    },
    {
      name: "Cross-processed",
      values: { ...GRADE_NEUTRAL, uGain: [1.05, 1.08, 0.85], uLift: [0, 0.02, 0.12], uGamma: [0.95, 1.05, 0.9], uContrast: 1.3, uSaturation: 1.2, uTint: -0.2, uShoulder: 0.3 },
    },
    {
      name: "Vintage 70s",
      values: { ...GRADE_NEUTRAL, uTemperature: 0.35, uTint: 0.1, uFade: 0.3, uSaturation: 0.85, uGain: [1.04, 1, 0.88], uLift: [0.03, 0.02, 0], uGreenHue: -0.3, uShoulder: 0.5, uSplit: 0.3, uHighlightTone: [1, 0.8, 0.5], uShadowTone: [0.5, 0.35, 0.25] },
    },
    {
      name: "Pastel",
      values: { ...GRADE_NEUTRAL, uExposure: 0.3, uFade: 0.35, uContrast: 0.8, uSaturation: 0.75, uGamma: [1.15, 1.15, 1.15], uShoulder: 0.6, uSplit: 0.3, uShadowTone: [0.55, 0.5, 0.8], uHighlightTone: [1, 0.75, 0.8] },
    },
    {
      name: "Bright and airy",
      values: { ...GRADE_NEUTRAL, uExposure: 0.4, uShoulder: 0.6, uContrast: 0.9, uTemperature: -0.05, uGamma: [1.1, 1.1, 1.1], uLift: [0.02, 0.02, 0.02], uSaturation: 0.9, uVibrance: 0.1, uSkinProtect: 0.6 },
    },
    {
      name: "Moody forest",
      values: { ...GRADE_NEUTRAL, uExposure: -0.3, uContrast: 1.15, uTemperature: -0.15, uGreenHue: 0.3, uGreenSat: -0.4, uFade: 0.15, uSplit: 0.4, uShadowTone: [0.15, 0.4, 0.35], uHighlightTone: [0.95, 0.85, 0.65], uShoulder: 0.5 },
    },
    {
      name: "Noir",
      values: { ...GRADE_NEUTRAL, uSaturation: 0, uContrast: 1.4, uShoulder: 0.5, uLift: [-0.02, -0.02, -0.02], uGain: [1.05, 1.05, 1.05] },
    },
    {
      name: "Warm mono",
      values: { ...GRADE_NEUTRAL, uSaturation: 0, uContrast: 1.1, uFade: 0.2, uSplit: 0.6, uShadowTone: [0.45, 0.3, 0.2], uHighlightTone: [1, 0.85, 0.6], uShoulder: 0.4 },
    },
  ],
};

/**
 * `filmCurve(stops, gamma, black, white, toe, shoulder)`: film characteristic
 * curves, one per dye layer. `stops` is each layer's log exposure from mid
 * grey, raised to the layer's `gamma` (its contrast) about mid grey; a
 * shoulder of hardness `shoulder` (about 1.5 soft to 8 hard) rolls highlights
 * off toward white and a toe of size `toe` sinks the deepest shadows toward
 * black; the result, sRGB-encoded, is laid between the base-plus-fog `black`
 * and the print `white`. Needs COLOUR_SPACE.
 */
const FILM_CURVE = `
vec3 filmCurve(vec3 stops, vec3 gamma, float black, float white, float toe, float shoulder) {
  vec3 x = 0.18 * exp2(stops * gamma);
  x = x / pow(1.0 + pow(x, vec3(shoulder)), vec3(1.0 / shoulder));
  x = x * x / (x + toe);
  return black + (white - black) * clamp(linearToSrgb(x), 0.0, 1.0);
}`.trim();

/**
 * The film's controls as a nearly clean scan: the base every stock is built
 * from, so a preset says its whole stock and never depends on the defaults.
 */
const FILM_BASE: Record<string, ControlValue> = {
  uAmount: 1, uExposure: 0, uContrast: 1, uLayerContrast: [1, 1, 1], uLayerBalance: [0, 0, 0], uToe: 0.5, uShoulder: 0.5, uBlack: 0.02, uWhite: 0.99,
  uDyeCoupling: 0.15, uSaturation: 1, uMonoFilter: [1, 1, 1], uHalation: 0.25, uHalationRadius: 0.012, uHalationColor: [1, 74 / 255, 26 / 255],
  uGrain: 0.25, uGrainSize: 1, uGrainColour: 0.35, uGrainMoves: true,
};

export const filmEmulation: ShaderEffect = {
  kind: "shader",
  id: "film-emulation",
  name: "Film emulation",
  description:
    "A picture or video as if shot on film and printed: exposure in stops, each dye layer with its own characteristic curve (toe, shoulder, contrast and balance, so colours cross over the way stocks do), dye coupling that richens colour, black and white through a coloured filter, red halation glowing round highlights, and grain that is strongest in the midtones, sized and coloured like a real emulsion. Stocks as presets: warm portrait negative, vivid slide, cine negative, tungsten night, expired, Super 8, pushed, and black and white.",
  category: "grade",
  video: "filter",
  before: { uAmount: 0 },
  tags: ["grade", "film", "film-emulation", "film-stock", "analog", "halation", "grain", "negative", "print", "black-and-white", "cinematic", "vintage", "image", "video"],
  source: glsl(
    `// Film emulation: sRGB decoded to linear light and exposed (stops). Red halation is light scattered back through
// the emulsion from the film base: a wide blur of the highlights added to the exposure in the halation colour.
// Saturation (0 is black and white) mixes toward a luminance weighted by a coloured filter, as on mono stock.
// Each dye layer then takes the log of its exposure (stops from mid grey, plus its balance), with dye coupling pushing
// layers apart from their mean, and goes through its own characteristic curve: a gamma about mid grey (contrast times
// the layer's contrast, so layers cross over), a shoulder rolling highlights off and a toe sinking the deepest shadows,
// laid between the base-plus-fog black and the print white. Grain is
// added on the print, strongest in the midtones, partly per layer, sized relative to 1080 lines and moving at 24 fps.
// Mixed with the original by Amount.
uniform sampler2D uImage;       // @control filter=linear wrap=clamp default=${SAMPLE_IMAGES.landscape} label="Image"
uniform float uAmount;          // @control min=0 max=1 default=1 label="Amount"
uniform float uExposure;        // @control min=-3 max=3 step=0.05 default=0.15 unit="stops" label="Exposure"
uniform float uContrast;        // @control min=0.5 max=2 default=1.1 label="Contrast"
uniform vec3 uLayerContrast;    // @control min=0.7 max=1.3 step=0.01 default=1.02,1,0.95 label="Layer contrast (R G B)"
uniform vec3 uLayerBalance;     // @control min=-1 max=1 step=0.01 default=0.12,0.08,-0.15 unit="stops" label="Layer balance (R G B)"
uniform float uToe;             // @control min=0 max=1 default=0.45 label="Toe softness"
uniform float uShoulder;        // @control min=0 max=1 default=0.55 label="Shoulder softness"
uniform float uBlack;           // @control min=0 max=0.25 step=0.005 default=0.025 label="Black (base and fog)"
uniform float uWhite;           // @control min=0.75 max=1 step=0.005 default=0.99 label="Print white"
uniform float uDyeCoupling;     // @control min=-1 max=1 default=0.35 label="Dye coupling (colour richness)"
uniform float uSaturation;      // @control min=0 max=1.5 default=1.1 label="Saturation (0 black and white)"
uniform vec3 uMonoFilter;       // @control color default=#FFFFFF label="Mono filter colour"
uniform float uHalation;        // @control min=0 max=1 default=0.35 label="Halation"
uniform float uHalationRadius;  // @control min=0.002 max=0.05 step=0.001 default=0.012 label="Halation radius"
uniform vec3 uHalationColor;    // @control color default=#FF4A1A label="Halation colour"
uniform float uGrain;           // @control min=0 max=1 default=0.35 label="Grain"
uniform float uGrainSize;       // @control min=0.5 max=4 step=0.05 default=1.1 label="Grain size"
uniform float uGrainColour;     // @control min=0 max=1 default=0.35 label="Grain colour (per layer)"
uniform bool uGrainMoves;       // @control default=true label="Grain moves"
${BACKDROP_CONTROLS}`,
    HASH,
    NOISE,
    PICTURE,
    COLOUR_SPACE,
    FILM_CURVE,
    `const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// Grain about zero (roughly −1 to 1): two octaves of value noise, seeded per layer and per frame.
float grain(vec2 p, float seed) {
  vec2 o = vec2(seed * 37.1, seed * 91.7);
  return vnoise(p + o) + vnoise(p * 1.93 + o.yx + 13.0) - 1.0;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec4 pic = pictureRGBA(uImage, uv);
  vec3 source = clamp(pic.rgb, 0.0, 1.0);
  float gain = exp2(uExposure);
  vec3 lin = srgbToLinear(source) * gain;

  // Halation: highlights blurred over a golden-angle spiral, added back as light in the halation colour.
  if (uHalation > 0.0) {
    vec2 radius = uHalationRadius * vec2(iResolution.y / max(iResolution.x, 1.0), 1.0);
    vec3 glow = vec3(0.0);
    for (int i = 0; i < 16; i++) {
      float r = sqrt((float(i) + 0.5) / 16.0);
      float a = float(i) * 2.39996323;
      vec3 tap = srgbToLinear(clamp(picture(uImage, uv + radius * r * vec2(cos(a), sin(a))), 0.0, 1.0)) * gain;
      float lum = dot(tap, LUMA);
      glow += tap * smoothstep(0.35, 1.0, lum);
    }
    lin += srgbToLinear(uHalationColor) * dot(glow / 16.0, LUMA) * uHalation * 1.5;
  }

  // Saturation toward a filtered luminance (a coloured filter on mono stock).
  vec3 weights = LUMA * srgbToLinear(uMonoFilter);
  float mono = dot(lin, weights) / max(dot(weights, vec3(1.0)), 1e-4);
  lin = max(mix(vec3(mono), lin, uSaturation), 0.0);

  // Log exposure per layer, dye coupling, then each layer's characteristic curve.
  vec3 stops = log2(max(lin, 1e-6) / 0.18) + uLayerBalance;
  stops += uDyeCoupling * (stops - dot(stops, vec3(1.0 / 3.0)));
  vec3 print = filmCurve(stops, uContrast * uLayerContrast, uBlack, uWhite, 0.03 * uToe * uToe, mix(8.0, 1.5, uShoulder));

  // Grain on the print: strongest in the midtones, partly per layer.
  float cell = max(uGrainSize * iResolution.y / 1080.0, 1.0);
  vec2 gp = fragCoord / cell;
  float frame = uGrainMoves ? floor(iTime * 24.0) : 0.0;
  float lumaGrain = grain(gp, frame);
  vec3 layers = vec3(grain(gp, frame + 0.31), grain(gp, frame + 0.57), grain(gp, frame + 0.83));
  vec3 g = mix(vec3(lumaGrain), layers, uGrainColour);
  print += uGrain * 0.12 * g * (0.2 + 3.2 * print * (1.0 - print));

  vec3 col = mix(source, clamp(print, 0.0, 1.0), uAmount);
  col += (hash12(fragCoord) - 0.5) / 255.0;
  fragColor = vec4(col, pic.a);
}`,
  ),
  presets: [
    {
      name: "Warm portrait negative",
      values: { ...FILM_BASE, uExposure: 0.3, uContrast: 0.9, uLayerBalance: [0.3, 0.1, -0.3], uToe: 0.7, uShoulder: 0.8, uBlack: 0.035, uDyeCoupling: 0.1, uSaturation: 0.95, uHalation: 0.15, uGrain: 0.15, uGrainSize: 0.9 },
    },
    {
      name: "Vivid slide",
      values: { ...FILM_BASE, uContrast: 1.3, uLayerContrast: [1, 1.03, 1.06], uLayerBalance: [0, 0, 0.06], uToe: 0.25, uShoulder: 0.3, uBlack: 0.005, uDyeCoupling: 0.55, uSaturation: 1.15, uHalation: 0.05, uGrain: 0.08, uGrainSize: 0.7 },
    },
    {
      name: "Cine negative",
      values: { ...FILM_BASE, uContrast: 1.05, uLayerContrast: [1.04, 1, 0.94], uLayerBalance: [0.05, 0, 0.08], uToe: 0.55, uShoulder: 0.7, uBlack: 0.03, uDyeCoupling: 0.2, uSaturation: 0.95, uHalation: 0.3, uGrain: 0.2 },
    },
    {
      name: "Tungsten night",
      values: { ...FILM_BASE, uExposure: 0.2, uContrast: 1.05, uLayerBalance: [-0.45, -0.05, 0.45], uToe: 0.5, uShoulder: 0.6, uBlack: 0.03, uDyeCoupling: 0.2, uHalation: 0.6, uHalationRadius: 0.018, uHalationColor: [1, 0.22, 0.08], uGrain: 0.4, uGrainSize: 1.2 },
    },
    {
      name: "Consumer colour",
      values: { ...FILM_BASE, uExposure: 0.15, uContrast: 1.1, uLayerContrast: [1.02, 1, 0.95], uLayerBalance: [0.12, 0.08, -0.15], uToe: 0.45, uShoulder: 0.55, uBlack: 0.025, uDyeCoupling: 0.35, uSaturation: 1.1, uHalation: 0.2, uGrain: 0.3, uGrainSize: 1.1 },
    },
    {
      name: "Expired film",
      values: { ...FILM_BASE, uExposure: 0.4, uContrast: 0.8, uLayerContrast: [1.12, 0.92, 0.85], uLayerBalance: [0.15, -0.12, 0.2], uToe: 0.85, uShoulder: 0.9, uBlack: 0.12, uWhite: 0.9, uDyeCoupling: -0.1, uSaturation: 0.75, uHalation: 0.3, uGrain: 0.55, uGrainSize: 1.4, uGrainColour: 0.6 },
    },
    {
      name: "Super 8",
      values: { ...FILM_BASE, uContrast: 1.25, uLayerBalance: [0.15, 0.05, -0.2], uToe: 0.3, uShoulder: 0.45, uBlack: 0.04, uWhite: 0.94, uDyeCoupling: 0.4, uSaturation: 1.05, uHalation: 0.4, uHalationRadius: 0.02, uGrain: 0.8, uGrainSize: 2.6, uGrainColour: 0.5 },
    },
    {
      name: "Pushed two stops",
      values: { ...FILM_BASE, uExposure: -0.3, uContrast: 1.4, uToe: 0.15, uShoulder: 0.35, uBlack: 0.01, uDyeCoupling: 0.3, uSaturation: 0.95, uHalation: 0.35, uGrain: 0.7, uGrainSize: 1.5 },
    },
    {
      name: "Classic black and white",
      values: { ...FILM_BASE, uSaturation: 0, uMonoFilter: [1, 0.9, 0.55], uContrast: 1.2, uToe: 0.4, uShoulder: 0.5, uBlack: 0.02, uHalation: 0, uGrain: 0.55, uGrainSize: 1.3, uGrainColour: 0 },
    },
    {
      name: "Fine-grain black and white",
      values: { ...FILM_BASE, uSaturation: 0, uContrast: 1, uToe: 0.6, uShoulder: 0.7, uBlack: 0.015, uHalation: 0, uGrain: 0.15, uGrainSize: 0.7, uGrainColour: 0 },
    },
    {
      name: "Red-filter black and white",
      values: { ...FILM_BASE, uSaturation: 0, uMonoFilter: [1, 0.35, 0.12], uContrast: 1.3, uToe: 0.3, uShoulder: 0.45, uBlack: 0.01, uHalation: 0, uGrain: 0.4, uGrainSize: 1.1, uGrainColour: 0 },
    },
  ],
};

export const gradeShaders: readonly ShaderEffect[] = [colourGrade, filmEmulation];
