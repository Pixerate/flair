/*
 * Looks: the catalog of colour grades, browsed and applied by look rather
 * than by effect. A look is a finished grade (teal and orange, golden hour,
 * a film stock, a bleach bypass) run by one of the grading effects, its
 * engine. The colour-grade and film-emulation looks are kept here, and each
 * engine's presets are made from them (`enginePresets`), so a look and the
 * preset of the same name are the same values. Looks run by other effects
 * (bleach-bypass, technicolor, a built-in LUT) name that effect's preset.
 *
 * Plain data with no shaders, so the lazy catalog carries it whole.
 */

import type { ControlValue } from "../shader/controls.js";
import type { EffectPreset } from "./types.js";

/**
 * One step of a look: a catalog shader effect (a picture filter) with one of
 * its presets and/or values over its defaults (and the preset).
 */
export interface LookStep {
  /** The effect's id: its engine, a shader with `video: "filter"`. */
  effect: string;
  /** One of the effect's presets, by name. */
  preset?: string;
  /** Control values over the effect's defaults (and the preset's). */
  values?: Readonly<Record<string, ControlValue>>;
}

/**
 * A look: a colour grade with a stable id, a name, what it does and tags to
 * find it by. Its `steps` are the effects that make it, in order, each
 * filtering the picture the one before made: most looks are one step (a
 * grade), some add a finish after it (diffusion, grain, an anamorphic lens).
 * Apply it with `lookStack` (passes for a `ShaderPipeline`, over your picture
 * or video), `lookSteps` (each effect with its values), as a scene layer
 * (`lookLayer`, or the scene tool `apply_look`), or, for a one-step look,
 * the editor's `look.apply`.
 */
export interface Look {
  /** Kebab-case, stable: what saved work refers to. */
  id: string;
  name: string;
  /** One or two sentences: what it does to a picture. */
  description: string;
  /** Lowercase words to find it by (`LOOK_TAGS` lists them). */
  tags: readonly string[];
  steps: readonly LookStep[];
}

/** A search of the looks; every part given must match (see {@link findLooks}). */
export interface LookQuery {
  /** Words that must each appear in a look's id, name, description or tags. */
  text?: string;
  /** Tags a look must all have. */
  tags?: readonly string[];
  /** Only looks run by this effect (an engine's id, like "film-emulation"). */
  effect?: string;
}

/**
 * colour-grade's controls at rest: each does nothing. Every colour-grade
 * look is these with its own changes, so it says its whole grade and never
 * depends on the effect's defaults (which show a look of their own).
 */
export const GRADE_NEUTRAL: Readonly<Record<string, ControlValue>> = {
  uAmount: 1, uExposure: 0, uTemperature: 0, uTint: 0, uContrast: 1, uShoulder: 0, uLift: [0, 0, 0], uGamma: [1, 1, 1], uGain: [1, 1, 1],
  uFade: 0, uSaturation: 1, uVibrance: 0, uGreenHue: 0, uGreenSat: 0, uBlueHue: 0, uBlueSat: 0,
  uShadowTone: [31 / 255, 111 / 255, 128 / 255], uHighlightTone: [1, 165 / 255, 79 / 255], uSplit: 0, uSplitBalance: 0, uSkinProtect: 0,
};

/**
 * film-emulation's controls as a nearly clean scan: the base every stock is
 * built from, so a stock says its whole film and never depends on the
 * effect's defaults.
 */
export const FILM_BASE: Readonly<Record<string, ControlValue>> = {
  uAmount: 1, uExposure: 0, uContrast: 1, uLayerContrast: [1, 1, 1], uLayerBalance: [0, 0, 0], uToe: 0.5, uShoulder: 0.5, uBlack: 0.02, uWhite: 0.99,
  uDyeCoupling: 0.15, uSaturation: 1, uMonoFilter: [1, 1, 1], uHalation: 0.25, uHalationRadius: 0.012, uHalationColor: [1, 74 / 255, 26 / 255],
  uGrain: 0.25, uGrainSize: 1, uGrainColour: 0.35, uGrainMoves: true,
};

const grade = (values: Record<string, ControlValue>): LookStep[] => [{ effect: "colour-grade", values: { ...GRADE_NEUTRAL, ...values } }];
const film = (values: Record<string, ControlValue>): LookStep[] => [{ effect: "film-emulation", values: { ...FILM_BASE, ...values } }];
const preset = (effect: string, name?: string): LookStep[] => [name === undefined ? { effect } : { effect, preset: name }];
const step = (effect: string, name?: string): LookStep => (name === undefined ? { effect } : { effect, preset: name });

/** Every look, grouped by engine: colour grades, then film stocks, then the cinematic grades and LUTs, then grades with a finish. */
export const LOOKS: readonly Look[] = [
  // colour-grade
  {
    id: "teal-and-orange",
    name: "Teal and orange",
    description: "Shadows pushed teal and highlights orange, greens turned toward teal, with skin tones held back: the blockbuster grade.",
    tags: ["cinematic", "warm", "cool", "contrast", "skin-safe"],
    steps: grade({ uContrast: 1.15, uShoulder: 0.5, uSplit: 0.7, uShadowTone: [0.1, 0.45, 0.5], uHighlightTone: [1, 0.62, 0.3], uSkinProtect: 0.8, uVibrance: 0.2, uGreenHue: 0.45, uGreenSat: -0.3, uBlueHue: -0.3 }),
  },
  {
    id: "golden-hour",
    name: "Golden hour",
    description: "Warm, low-sun light: gold highlights, soft violet shadows and a gentle highlight roll-off.",
    tags: ["warm", "soft", "sunset"],
    steps: grade({ uTemperature: 0.45, uTint: 0.1, uGain: [1.04, 1, 0.92], uShoulder: 0.45, uVibrance: 0.25, uSplit: 0.35, uSplitBalance: 0.3, uHighlightTone: [1, 0.7, 0.35], uShadowTone: [0.45, 0.3, 0.45] }),
  },
  {
    id: "steel-thriller",
    name: "Steel thriller",
    description: "Cold, desaturated and contrasty, with green-teal shadows and pale highlights: a tense crime-thriller grade.",
    tags: ["cool", "muted", "cinematic", "contrast"],
    steps: grade({ uTemperature: -0.3, uTint: -0.2, uSaturation: 0.7, uContrast: 1.2, uShoulder: 0.6, uLift: [-0.02, 0, 0.01], uSplit: 0.4, uShadowTone: [0.2, 0.5, 0.42], uHighlightTone: [0.95, 0.95, 0.8], uSkinProtect: 0.5 }),
  },
  {
    id: "matte-film",
    name: "Matte film",
    description: "Lifted, milky blacks, low contrast and softened colour, cool shadows and creamy highlights.",
    tags: ["faded", "soft", "muted", "film"],
    steps: grade({ uFade: 0.5, uContrast: 0.9, uSaturation: 0.85, uShoulder: 0.7, uSplit: 0.3, uShadowTone: [0.3, 0.4, 0.5], uHighlightTone: [1, 0.85, 0.65] }),
  },
  {
    id: "warm-slide-film",
    name: "Warm slide film",
    description: "Rich, punchy colour and deep blacks with a warm balance, like daylight slide film.",
    tags: ["warm", "vivid", "contrast", "film"],
    steps: grade({ uContrast: 1.25, uSaturation: 1.15, uVibrance: 0.2, uTemperature: 0.15, uLift: [-0.015, -0.015, -0.01], uGreenHue: -0.2, uBlueHue: -0.15, uBlueSat: 0.2, uShoulder: 0.3, uSkinProtect: 0.4 }),
  },
  {
    id: "cool-slide-film",
    name: "Cool slide film",
    description: "Crisp, saturated colour with a cool balance and lush greens, like a cool-toned slide film.",
    tags: ["cool", "vivid", "film", "landscape"],
    steps: grade({ uContrast: 1.15, uSaturation: 1.1, uTemperature: -0.1, uTint: -0.05, uGreenHue: 0.35, uGreenSat: 0.3, uBlueSat: 0.2, uShoulder: 0.35, uSkinProtect: 0.5 }),
  },
  {
    id: "cross-processed",
    name: "Cross-processed",
    description: "Slide film developed as negative: yellow-green highlights, blue-lifted shadows, hard contrast and loud colour.",
    tags: ["vivid", "vintage", "contrast", "stylised"],
    steps: grade({ uGain: [1.05, 1.08, 0.85], uLift: [0, 0.02, 0.12], uGamma: [0.95, 1.05, 0.9], uContrast: 1.3, uSaturation: 1.2, uTint: -0.2, uShoulder: 0.3 }),
  },
  {
    id: "vintage-70s",
    name: "Vintage 70s",
    description: "Warm, faded and slightly magenta, with brown shadows and creamy highlights: a print left in the sun.",
    tags: ["vintage", "warm", "faded"],
    steps: grade({ uTemperature: 0.35, uTint: 0.1, uFade: 0.3, uSaturation: 0.85, uGain: [1.04, 1, 0.88], uLift: [0.03, 0.02, 0], uGreenHue: -0.3, uShoulder: 0.5, uSplit: 0.3, uHighlightTone: [1, 0.8, 0.5], uShadowTone: [0.5, 0.35, 0.25] }),
  },
  {
    id: "pastel",
    name: "Pastel",
    description: "Bright, airy and low in contrast, colours softened toward lilac shadows and pink highlights.",
    tags: ["soft", "faded", "bright"],
    steps: grade({ uExposure: 0.3, uFade: 0.35, uContrast: 0.8, uSaturation: 0.75, uGamma: [1.15, 1.15, 1.15], uShoulder: 0.6, uSplit: 0.3, uShadowTone: [0.55, 0.5, 0.8], uHighlightTone: [1, 0.75, 0.8] }),
  },
  {
    id: "bright-and-airy",
    name: "Bright and airy",
    description: "Lifted exposure and midtones, gentle contrast and clean, slightly cool whites: the light lifestyle look.",
    tags: ["bright", "soft", "clean", "skin-safe"],
    steps: grade({ uExposure: 0.4, uShoulder: 0.6, uContrast: 0.9, uTemperature: -0.05, uGamma: [1.1, 1.1, 1.1], uLift: [0.02, 0.02, 0.02], uSaturation: 0.9, uVibrance: 0.1, uSkinProtect: 0.6 }),
  },
  {
    id: "moody-forest",
    name: "Moody forest",
    description: "Darker and cooler, greens pulled toward deep teal and muted, with a slight matte.",
    tags: ["cool", "dark", "muted", "landscape"],
    steps: grade({ uExposure: -0.3, uContrast: 1.15, uTemperature: -0.15, uGreenHue: 0.3, uGreenSat: -0.4, uFade: 0.15, uSplit: 0.4, uShadowTone: [0.15, 0.4, 0.35], uHighlightTone: [0.95, 0.85, 0.65], uShoulder: 0.5 }),
  },
  {
    id: "noir",
    name: "Noir",
    description: "Hard black and white: deep blacks, bright highlights and strong contrast.",
    tags: ["mono", "contrast", "dark", "cinematic"],
    steps: grade({ uSaturation: 0, uContrast: 1.4, uShoulder: 0.5, uLift: [-0.02, -0.02, -0.02], uGain: [1.05, 1.05, 1.05] }),
  },
  {
    id: "warm-mono",
    name: "Warm mono",
    description: "Black and white toned brown in the shadows and cream in the highlights, softly faded: a sepia print.",
    tags: ["mono", "warm", "vintage", "faded"],
    steps: grade({ uSaturation: 0, uContrast: 1.1, uFade: 0.2, uSplit: 0.6, uShadowTone: [0.45, 0.3, 0.2], uHighlightTone: [1, 0.85, 0.6], uShoulder: 0.4 }),
  },
  // film-emulation
  {
    id: "warm-portrait-negative",
    name: "Warm portrait negative",
    description: "A forgiving colour negative made for skin: warm, soft contrast, gentle highlights, light grain.",
    tags: ["film", "warm", "soft", "grain", "skin-safe"],
    steps: film({ uExposure: 0.3, uContrast: 0.9, uLayerBalance: [0.3, 0.1, -0.3], uToe: 0.7, uShoulder: 0.8, uBlack: 0.035, uDyeCoupling: 0.1, uSaturation: 0.95, uHalation: 0.15, uGrain: 0.15, uGrainSize: 0.9 }),
  },
  {
    id: "vivid-slide",
    name: "Vivid slide",
    description: "Saturated, contrasty slide film with deep blacks and almost no grain: made for landscapes.",
    tags: ["film", "vivid", "contrast", "landscape"],
    steps: film({ uContrast: 1.25, uLayerContrast: [1, 1.02, 1.03], uLayerBalance: [0, 0, 0.03], uToe: 0.25, uShoulder: 0.3, uBlack: 0.005, uDyeCoupling: 0.4, uSaturation: 1.1, uHalation: 0.05, uGrain: 0.08, uGrainSize: 0.7 }),
  },
  {
    id: "cine-negative",
    name: "Cine negative",
    description: "Motion-picture negative printed for the screen: soft highlights, cool-leaning shadows, halation and fine grain.",
    tags: ["film", "cinematic", "grain", "soft"],
    steps: film({ uContrast: 1.05, uLayerContrast: [1.04, 1, 0.94], uLayerBalance: [0.05, 0, 0.08], uToe: 0.55, uShoulder: 0.7, uBlack: 0.03, uDyeCoupling: 0.2, uSaturation: 0.95, uHalation: 0.3, uGrain: 0.2 }),
  },
  {
    id: "tungsten-night",
    name: "Tungsten night",
    description: "Tungsten-balanced film for night: blue-shifted, strong red halation round lights, visible grain.",
    tags: ["film", "night", "cool", "grain"],
    steps: film({ uExposure: 0.2, uContrast: 1.05, uLayerBalance: [-0.45, -0.05, 0.45], uToe: 0.5, uShoulder: 0.6, uBlack: 0.03, uDyeCoupling: 0.2, uHalation: 0.6, uHalationRadius: 0.018, uHalationColor: [1, 0.22, 0.08], uGrain: 0.4, uGrainSize: 1.2 }),
  },
  {
    id: "consumer-colour",
    name: "Consumer colour",
    description: "Everyday drugstore colour film: warm, a little saturated, with grain you can see.",
    tags: ["film", "warm", "grain", "vintage"],
    steps: film({ uExposure: 0.15, uContrast: 1.1, uLayerContrast: [1.02, 1, 0.95], uLayerBalance: [0.12, 0.08, -0.15], uToe: 0.45, uShoulder: 0.55, uBlack: 0.025, uDyeCoupling: 0.35, uSaturation: 1.1, uHalation: 0.2, uGrain: 0.3, uGrainSize: 1.1 }),
  },
  {
    id: "expired-film",
    name: "Expired film",
    description: "Film long past its date: colour shifted and crossed, washed-out blacks, dim whites and heavy coloured grain.",
    tags: ["film", "faded", "vintage", "grain", "stylised"],
    steps: film({ uExposure: 0.4, uContrast: 0.8, uLayerContrast: [1.12, 0.92, 0.85], uLayerBalance: [0.15, -0.12, 0.2], uToe: 0.85, uShoulder: 0.9, uBlack: 0.12, uWhite: 0.9, uDyeCoupling: -0.1, uSaturation: 0.75, uHalation: 0.3, uGrain: 0.55, uGrainSize: 1.4, uGrainColour: 0.6 }),
  },
  {
    id: "super-8",
    name: "Super 8",
    description: "Home-movie film: warm, contrasty, glowing highlights and big, coarse grain.",
    tags: ["film", "vintage", "warm", "grain"],
    steps: film({ uContrast: 1.25, uLayerBalance: [0.15, 0.05, -0.2], uToe: 0.3, uShoulder: 0.45, uBlack: 0.04, uWhite: 0.94, uDyeCoupling: 0.4, uSaturation: 1.05, uHalation: 0.4, uHalationRadius: 0.02, uGrain: 0.8, uGrainSize: 2.6, uGrainColour: 0.5 }),
  },
  {
    id: "pushed-two-stops",
    name: "Pushed two stops",
    description: "Film shot underexposed and developed longer: hard contrast, dense blacks and strong grain.",
    tags: ["film", "contrast", "grain", "dark"],
    steps: film({ uExposure: -0.3, uContrast: 1.4, uToe: 0.15, uShoulder: 0.35, uBlack: 0.01, uDyeCoupling: 0.3, uSaturation: 0.95, uHalation: 0.35, uGrain: 0.7, uGrainSize: 1.5 }),
  },
  {
    id: "classic-black-and-white",
    name: "Classic black and white",
    description: "Black-and-white film through a yellow filter, which darkens skies a little: rich contrast and visible grain.",
    tags: ["film", "mono", "grain"],
    steps: film({ uSaturation: 0, uMonoFilter: [1, 0.9, 0.55], uContrast: 1.2, uToe: 0.4, uShoulder: 0.5, uBlack: 0.02, uHalation: 0, uGrain: 0.55, uGrainSize: 1.3, uGrainColour: 0 }),
  },
  {
    id: "fine-grain-black-and-white",
    name: "Fine-grain black and white",
    description: "Smooth, low-grain black and white with gentle contrast and a long tonal range.",
    tags: ["film", "mono", "soft"],
    steps: film({ uSaturation: 0, uContrast: 1, uToe: 0.6, uShoulder: 0.7, uBlack: 0.015, uHalation: 0, uGrain: 0.15, uGrainSize: 0.7, uGrainColour: 0 }),
  },
  {
    id: "red-filter-black-and-white",
    name: "Red-filter black and white",
    description: "Black and white through a red filter: skies and blues go dark, skin and reds go light, contrast is dramatic.",
    tags: ["film", "mono", "contrast", "landscape"],
    steps: film({ uSaturation: 0, uMonoFilter: [1, 0.35, 0.12], uContrast: 1.3, uToe: 0.3, uShoulder: 0.45, uBlack: 0.01, uHalation: 0, uGrain: 0.4, uGrainSize: 1.1, uGrainColour: 0 }),
  },
  // Other grading effects' presets
  {
    id: "bleach-bypass",
    name: "Bleach bypass",
    description: "Film that skipped the bleach: the silver left in lays a black-and-white image over the colour, so contrast rises and colour drains.",
    tags: ["cinematic", "muted", "contrast", "film"],
    steps: preset("bleach-bypass"),
  },
  {
    id: "bleach-bypass-war-film",
    name: "War film",
    description: "A heavy bleach bypass: colour drained hard, high contrast, crushed blacks and more grain: gritty.",
    tags: ["cinematic", "muted", "contrast", "dark"],
    steps: preset("bleach-bypass", "War film"),
  },
  {
    id: "bleach-bypass-steel-blue",
    name: "Steel blue bypass",
    description: "A bleach bypass leaning cold and blue.",
    tags: ["cinematic", "cool", "muted", "contrast"],
    steps: preset("bleach-bypass", "Steel blue"),
  },
  {
    id: "bleach-bypass-warm-bronze",
    name: "Warm bronze bypass",
    description: "A bleach bypass leaning warm and bronze.",
    tags: ["cinematic", "warm", "muted", "contrast"],
    steps: preset("bleach-bypass", "Warm bronze"),
  },
  {
    id: "technicolor",
    name: "Technicolor",
    description: "Three-strip dye-transfer print: separate colour records laid down as dyes, saturated and jewel-like.",
    tags: ["vintage", "vivid", "cinematic", "film"],
    steps: preset("technicolor"),
  },
  {
    id: "technicolor-two-strip",
    name: "Two-strip Technicolor",
    description: "Early two-colour print: reds and cyans only, so blues and greens turn teal and skin goes coral.",
    tags: ["vintage", "stylised", "film"],
    steps: preset("technicolor", "Two-strip"),
  },
  {
    id: "technicolor-musical",
    name: "Technicolor musical",
    description: "A lush, extra-saturated three-strip print: candy colours of a studio musical.",
    tags: ["vintage", "vivid", "film"],
    steps: preset("technicolor", "Musical"),
  },
  {
    id: "technicolor-faded-print",
    name: "Faded Technicolor print",
    description: "An old dye-transfer print: faded, with its colour records slipped further out of register.",
    tags: ["vintage", "faded", "film"],
    steps: preset("technicolor", "Faded print"),
  },
  {
    id: "day-for-night",
    name: "Day for night",
    description: "Daylight graded into moonlit night, the way films shot night by day: underexposed, drained and blue.",
    tags: ["night", "cool", "dark", "cinematic"],
    steps: preset("day-for-night"),
  },
  {
    id: "day-for-night-deep",
    name: "Deep night",
    description: "Day for night pushed darker and almost colourless, with the sky darkened further.",
    tags: ["night", "cool", "dark"],
    steps: preset("day-for-night", "Deep night"),
  },
  {
    id: "day-for-night-silver-moon",
    name: "Silver moon",
    description: "Day for night in silvery, desaturated moonlight.",
    tags: ["night", "cool", "muted"],
    steps: preset("day-for-night", "Silver moon"),
  },
  {
    id: "day-for-night-dusk",
    name: "Dusk",
    description: "Day for night caught at dusk: dim, cool, with some colour left.",
    tags: ["night", "cool", "soft"],
    steps: preset("day-for-night", "Dusk"),
  },
  {
    id: "lut-teal-and-orange",
    name: "Teal and orange LUT",
    description: "A built-in 3D LUT grade: teal shadows and orange highlights with skin protected.",
    tags: ["lut", "cinematic", "warm", "cool", "skin-safe"],
    steps: preset("image-lut-grade", "Teal & Orange (Protected Face)"),
  },
  {
    id: "lut-punchy-contrast",
    name: "Punchy contrast LUT",
    description: "A built-in 3D LUT grade: punchy contrast and saturation.",
    tags: ["lut", "contrast", "vivid"],
    steps: preset("image-lut-grade", "Punchy Contrast"),
  },
  {
    id: "lut-faded-film-noir",
    name: "Faded film noir LUT",
    description: "A built-in 3D LUT grade: nearly monochrome with lifted, faded blacks.",
    tags: ["lut", "mono", "faded"],
    steps: preset("image-lut-grade", "Faded Film Noir"),
  },
  // A grade, then a finish over it
  {
    id: "golden-hour-pro-mist",
    name: "Golden hour, Pro-Mist",
    description: "The golden hour grade through a diffusion filter: warm light, highlights blooming softly into the picture, contrast eased.",
    tags: ["warm", "soft", "sunset", "skin-safe"],
    steps: [step("colour-grade", "Golden hour"), step("beauty-soft-focus", "Pro-Mist")],
  },
  {
    id: "teal-and-orange-anamorphic",
    name: "Teal and orange, anamorphic",
    description: "The blockbuster grade shot through an anamorphic lens: teal shadows, orange highlights, and long horizontal streaks off the lights.",
    tags: ["cinematic", "warm", "cool", "contrast"],
    steps: [step("colour-grade", "Teal and orange"), step("anamorphic-lens", "Subtle")],
  },
  {
    id: "noir-on-film",
    name: "Noir on film",
    description: "Hard black and white printed on film: deep blacks, then grain, gate weave and a vignette, staying neutral grey.",
    tags: ["mono", "contrast", "film", "grain"],
    // film-look's warm print tint and red halation would colour the black and white.
    steps: [step("colour-grade", "Noir"), { effect: "film-look", values: { uTint: [1, 1, 1], uHalation: 0 } }],
  },
  {
    id: "day-for-night-city-lights",
    name: "Day for night, city lights",
    description: "Daylight graded into moonlit night, then an anamorphic lens streaking the lights blue like a night street.",
    tags: ["night", "cool", "dark", "cinematic"],
    steps: [step("day-for-night"), step("anamorphic-lens", "Night city")],
  },
  {
    id: "archive-print",
    name: "Archive print",
    description: "A faded Technicolor print that has been through the projector: scratches and dust that come and go over the colour.",
    tags: ["vintage", "faded", "film"],
    steps: [step("technicolor", "Faded print"), step("film-damage", "Light wear")],
  },
  {
    id: "dreamy-pastel",
    name: "Dreamy pastel",
    description: "The pastel grade with soft bloom: airy, low in contrast, the bright areas bleeding light.",
    tags: ["soft", "bright", "faded"],
    // Dreamy's bloom at full strength washes a light grade out to white; this keeps its softness and tint.
    steps: [step("colour-grade", "Pastel"), { effect: "bloom", preset: "Dreamy", values: { uThreshold: 0.7, uIntensity: 0.8 } }],
  },
];

const byId = new Map(LOOKS.map((l) => [l.id, l]));

/** A look by id, or undefined. */
export function getLook(id: string): Look | undefined {
  return byId.get(id);
}

const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const haystacks = new Map(LOOKS.map((l) => [l.id, words(`${l.id} ${l.name} ${l.description} ${l.tags.join(" ")}`)]));

/**
 * Looks matching a query, in catalog order: every word of `text` begins a
 * word of the look's id, name, description or tags ("warm" finds "warm" and
 * "warmer"), every tag is the look's, and `effect` runs a step.
 */
export function findLooks(query: LookQuery = {}): Look[] {
  const want = words(query.text ?? "");
  const tags = (query.tags ?? []).map((t) => t.toLowerCase());
  return LOOKS.filter(
    (l) =>
      want.every((w) => haystacks.get(l.id)!.some((h) => h.startsWith(w))) &&
      tags.every((t) => l.tags.includes(t)) &&
      (query.effect === undefined || l.steps.some((s) => s.effect === query.effect)),
  );
}

/** The looks' tags, each with how many looks carry it, the most used first (then by name). */
export function lookTags(looks: readonly Look[] = LOOKS): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const l of looks) for (const t of l.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** Every tag a look carries, alphabetically. */
export const LOOK_TAGS: readonly string[] = lookTags().map((t) => t.tag).sort();

/**
 * An engine's presets made from its looks: each look whose one step runs
 * `effect` with its own values (not another preset), named as the look.
 */
export function enginePresets(effect: string): EffectPreset[] {
  return LOOKS.filter((l) => l.steps.length === 1 && l.steps[0]!.effect === effect && l.steps[0]!.values && l.steps[0]!.preset === undefined).map((l) => ({
    name: l.name,
    values: { ...l.steps[0]!.values! },
  }));
}

/** A filter run over a scene layer's picture after its effect (a step of a look); a scene layer's `then`. */
export interface LookLayerFilter {
  effect: string;
  preset?: string;
  values?: Record<string, ControlValue>;
}

/**
 * A look as the fields of a scene layer: its first step as the layer's
 * `effect` (with `preset` and `values`), the rest as `then`, filters run in
 * order over the layer's picture. Spread it into a layer with a subject:
 *
 *     { subject: { video: "clip.mp4" }, ...lookLayer(getLook("noir-on-film")!) }
 *
 * A colour-grade or film-emulation look of one step is that effect's preset
 * of the same name.
 */
export function lookLayer(look: Look): { effect: string; preset?: string; values?: Record<string, ControlValue>; then?: LookLayerFilter[] } {
  const [first, ...rest] = look.steps;
  const own = first!.preset === undefined && first!.values !== undefined;
  const layer: { effect: string; preset?: string; values?: Record<string, ControlValue>; then?: LookLayerFilter[] } = { effect: first!.effect };
  // A one-step look an engine owns is that engine's preset of the same name.
  if (own && look.steps.length === 1) layer.preset = look.name;
  else {
    if (first!.preset !== undefined) layer.preset = first!.preset;
    if (first!.values) layer.values = { ...first!.values };
  }
  if (rest.length) layer.then = rest.map((s) => ({ effect: s.effect, ...(s.preset !== undefined && { preset: s.preset }), ...(s.values && { values: { ...s.values } }) }));
  return layer;
}
