import { COLOUR_SPACE, glsl, HASH } from "../glsl.js";
import { SAMPLE_IMAGES } from "../images.js";
import type { ShaderEffect } from "../types.js";
import { BACKDROP_CONTROLS, PICTURE } from "./image.js";

/*
 * Colour grading: a picture or video put through the steps a colourist works
 * in, in the colour spaces they belong in. Exposure, white balance, contrast
 * and a highlight shoulder in linear light; lift, gamma and gain and a matte
 * fade on the display curve; saturation, vibrance, hue secondaries and split
 * toning in Oklab, where hue and chroma stay even; with skin tones held back
 * from the grade. Every control is neutral at its default, so the looks are
 * presets: a starting grade to tune, not a filter to take or leave.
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

export const colourGrade: ShaderEffect = {
  kind: "shader",
  id: "colour-grade",
  name: "Colour grade",
  description:
    "A picture or video graded the way a colourist grades it: exposure, white balance, contrast and a soft highlight roll-off in linear light; lift, gamma and gain per channel; a matte fade; saturation and vibrance; greens and blues shifted on their own; shadows and highlights split-toned; and skin tones protected from it all. Neutral by default, with looks as presets: teal and orange, golden hour, slide film, cross-processed, noir and more.",
  category: "grade",
  video: "filter",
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
uniform float uContrast;      // @control min=0.5 max=2 default=1 label="Contrast"
uniform float uShoulder;      // @control min=0 max=1 default=0 label="Highlight roll-off"
uniform vec3 uLift;           // @control min=-0.25 max=0.25 step=0.005 default=0 label="Lift (shadows, R G B)"
uniform vec3 uGamma;          // @control min=0.5 max=2 step=0.01 default=1 label="Gamma (midtones, R G B)"
uniform vec3 uGain;           // @control min=0.5 max=1.5 step=0.01 default=1 label="Gain (highlights, R G B)"
uniform float uFade;          // @control min=0 max=1 default=0 label="Matte fade"
uniform float uSaturation;    // @control min=0 max=2 default=1 label="Saturation"
uniform float uVibrance;      // @control min=-1 max=1 default=0 label="Vibrance"
uniform float uGreenHue;      // @control min=-1 max=1 default=0 label="Greens hue (yellow − / teal +)"
uniform float uGreenSat;      // @control min=-1 max=1 default=0 label="Greens saturation"
uniform float uBlueHue;       // @control min=-1 max=1 default=0 label="Blues hue (cyan − / violet +)"
uniform float uBlueSat;       // @control min=-1 max=1 default=0 label="Blues saturation"
uniform vec3 uShadowTone;     // @control color default=#1F6F80 label="Shadow tone"
uniform vec3 uHighlightTone;  // @control color default=#FFA54F label="Highlight tone"
uniform float uSplit;         // @control min=0 max=1 default=0 label="Split toning"
uniform float uSplitBalance;  // @control min=-1 max=1 default=0 label="Split balance (shadows − / highlights +)"
uniform float uSkinProtect;   // @control min=0 max=1 default=0 label="Protect skin tones"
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
    {
      name: "Teal and orange",
      values: { uContrast: 1.15, uShoulder: 0.5, uSplit: 0.7, uShadowTone: [0.1, 0.45, 0.5], uHighlightTone: [1, 0.62, 0.3], uSkinProtect: 0.8, uVibrance: 0.2, uGreenHue: 0.45, uGreenSat: -0.3, uBlueHue: -0.3 },
    },
    {
      name: "Golden hour",
      values: { uTemperature: 0.45, uTint: 0.1, uGain: [1.04, 1, 0.92], uShoulder: 0.45, uVibrance: 0.25, uSplit: 0.35, uSplitBalance: 0.3, uHighlightTone: [1, 0.7, 0.35], uShadowTone: [0.45, 0.3, 0.45] },
    },
    {
      name: "Steel thriller",
      values: { uTemperature: -0.3, uTint: -0.2, uSaturation: 0.7, uContrast: 1.2, uShoulder: 0.6, uLift: [-0.02, 0, 0.01], uSplit: 0.4, uShadowTone: [0.2, 0.5, 0.42], uHighlightTone: [0.95, 0.95, 0.8], uSkinProtect: 0.5 },
    },
    {
      name: "Matte film",
      values: { uFade: 0.5, uContrast: 0.9, uSaturation: 0.85, uShoulder: 0.7, uSplit: 0.3, uShadowTone: [0.3, 0.4, 0.5], uHighlightTone: [1, 0.85, 0.65] },
    },
    {
      name: "Warm slide film",
      values: { uContrast: 1.25, uSaturation: 1.15, uVibrance: 0.2, uTemperature: 0.15, uLift: [-0.015, -0.015, -0.01], uGreenHue: -0.2, uBlueHue: -0.15, uBlueSat: 0.2, uShoulder: 0.3, uSkinProtect: 0.4 },
    },
    {
      name: "Cool slide film",
      values: { uContrast: 1.15, uSaturation: 1.1, uTemperature: -0.1, uTint: -0.05, uGreenHue: 0.35, uGreenSat: 0.3, uBlueSat: 0.2, uShoulder: 0.35, uSkinProtect: 0.5 },
    },
    {
      name: "Cross-processed",
      values: { uGain: [1.05, 1.08, 0.85], uLift: [0, 0.02, 0.12], uGamma: [0.95, 1.05, 0.9], uContrast: 1.3, uSaturation: 1.2, uTint: -0.2, uShoulder: 0.3 },
    },
    {
      name: "Vintage 70s",
      values: { uTemperature: 0.35, uTint: 0.1, uFade: 0.3, uSaturation: 0.85, uGain: [1.04, 1, 0.88], uLift: [0.03, 0.02, 0], uGreenHue: -0.3, uShoulder: 0.5, uSplit: 0.3, uHighlightTone: [1, 0.8, 0.5], uShadowTone: [0.5, 0.35, 0.25] },
    },
    {
      name: "Pastel",
      values: { uExposure: 0.3, uFade: 0.35, uContrast: 0.8, uSaturation: 0.75, uGamma: [1.15, 1.15, 1.15], uShoulder: 0.6, uSplit: 0.3, uShadowTone: [0.55, 0.5, 0.8], uHighlightTone: [1, 0.75, 0.8] },
    },
    {
      name: "Bright and airy",
      values: { uExposure: 0.4, uShoulder: 0.6, uContrast: 0.9, uTemperature: -0.05, uGamma: [1.1, 1.1, 1.1], uLift: [0.02, 0.02, 0.02], uSaturation: 0.9, uVibrance: 0.1, uSkinProtect: 0.6 },
    },
    {
      name: "Moody forest",
      values: { uExposure: -0.3, uContrast: 1.15, uTemperature: -0.15, uGreenHue: 0.3, uGreenSat: -0.4, uFade: 0.15, uSplit: 0.4, uShadowTone: [0.15, 0.4, 0.35], uHighlightTone: [0.95, 0.85, 0.65], uShoulder: 0.5 },
    },
    {
      name: "Noir",
      values: { uSaturation: 0, uContrast: 1.4, uShoulder: 0.5, uLift: [-0.02, -0.02, -0.02], uGain: [1.05, 1.05, 1.05] },
    },
    {
      name: "Warm mono",
      values: { uSaturation: 0, uContrast: 1.1, uFade: 0.2, uSplit: 0.6, uShadowTone: [0.45, 0.3, 0.2], uHighlightTone: [1, 0.85, 0.6], uShoulder: 0.4 },
    },
  ],
};

export const gradeShaders: readonly ShaderEffect[] = [colourGrade];
