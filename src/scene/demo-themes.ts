import type { ControlValue } from '../shader/controls.js';
import type { LayerShadow, TransitionOverlay } from './layers.js';

/**
 * An effect a demo theme uses, by catalog id, or with a preset and values.
 * Colour values may name the theme's colours (`"accent1"`, `"accent2"`,
 * `"accent3"`, `"page"`, `"surface"`, `"ink"`, `"muted"`); colour controls
 * left out take the theme's accents in turn (see `demoVideoScene`).
 */
export interface DemoEffect {
  effect: string;
  preset?: string;
  values?: Record<string, ControlValue>;
  /** For `splash` and `headline`: the `uProgress` it runs from and to while its card plays (default 0 to 1). */
  progress?: [number, number];
  /** For `backdrop`: how opaque it is over the page (default 0.55). */
  opacity?: number;
  /** For `cut`: ms it takes (default 1600 drawn over the cut, 500 for a transition that blends). */
  ms?: number;
  /** For `cut`: how it sits over the cut, when it is drawn over it rather than blending (see `TransitionOverlay`). */
  overlay?: TransitionOverlay;
}

/**
 * A font file a theme draws with, as an `@font-face`: its CSS `family` (the
 * name the theme's `fonts` families use), where it is (`src`: a `data:` URL,
 * or a URL `demoVideoScene` fetches and inlines; `flair demo render` reads a
 * path relative to the plan), and the `weight` (`700`, or `"100 900"` for a
 * variable font) and `style` it covers. Flair ships no font files: give ones
 * your team may use, under their own licence.
 */
export interface DemoFontFile {
  family: string;
  src: string;
  weight?: number | string;
  style?: 'normal' | 'italic';
}

/**
 * The brand and design language of a demo video, as data: its colours, fonts,
 * how the app window sits on the stage, how captions look, and the catalog
 * effects it uses for the backdrop, the opening, headlines and cuts. An app's
 * brand extends one of {@link DEMO_THEMES}:
 *
 * ```ts
 * const brand: DemoTheme = { ...DEMO_THEMES.apple, id: "brand", colors: { ...DEMO_THEMES.apple.colors, accents: ["#8E51FF", "#6D63F0", "#EE6BFF"] },
 *   effects: { splash: "neon-splash-burst", cut: { effect: "comet-wand-sweep", overlay: { atCut: 0.42, overscan: { left: 0.25 }, fadeOut: 0.25 } } } };
 * ```
 */
export interface DemoTheme {
  id: string;
  /** CSS colours: the page behind everything (a gradient from `surface` at the top to `page`), text (`ink`, `muted`), and three accents. */
  colors: { page: string; surface: string; ink: string; muted: string; accents: [string, string, string] };
  /**
   * CSS font families (with fallbacks) for headlines and for subheads and
   * captions, and the font `files` that draw them: each is embedded in the
   * words that name its family, so every browser draws the same letters.
   * Without files, a family draws only where the rendering browser has it.
   */
  fonts: { headline: string; body: string; files?: DemoFontFile[] };
  /**
   * The app window on the stage: the share of the stage it fits within
   * (`scale`, 0.3 to 1), its corner radius in window points, and its shadow
   * (blur and offsets in window points).
   */
  window: { cornerRadius: number; shadow: LayerShadow; scale: number };
  /** Captions over footage: a `pill`, a `lower-third` band or `plain` words with a shadow; text `size` in stage pixels at 1080 high; where they sit. */
  caption: { style: 'pill' | 'lower-third' | 'plain'; size: number; position: 'bottom' | 'bottom-right' };
  /** Catalog effects: behind everything, the opening splash, headlines on title and end cards, and the cut between shots. */
  effects: { backdrop?: string | DemoEffect; splash?: string | DemoEffect; headline?: string | DemoEffect; cut?: string | DemoEffect };
}

/** The names a theme's colours go by in effect values. */
export const DEMO_THEME_COLORS = ['accent1', 'accent2', 'accent3', 'page', 'surface', 'ink', 'muted'] as const;

/**
 * Starting points for a demo video's look, by design language:
 *
 * - `apple`: SF Pro and New York, glassy pill captions, a soft window shadow, a short dip between shots.
 * - `material`: Roboto Flex, Material 3 surface tones, lower-third captions, shared-axis-style pushes.
 * - `web`: system fonts, neutral greys, plain captions, cuts.
 *
 * Their fonts are CSS families with no files: what they draw depends on the
 * rendering browser. `ui-serif` and `-apple-system` (New York and SF Pro)
 * reach Apple's fonts only in Safari and WebKit; headless Chrome, which
 * `flair demo render` uses, falls back to Georgia and the system sans-serif.
 * For the same letters everywhere, extend a theme with `fonts.files`: an
 * app's own licensed font files, or open fonts such as Roboto Flex (SIL Open
 * Font License) for `material`.
 */
export const DEMO_THEMES: Record<'apple' | 'material' | 'web', DemoTheme> = {
  apple: {
    id: 'apple',
    colors: { page: '#000000', surface: '#1C1C1E', ink: '#F5F5F7', muted: '#A1A1A6', accents: ['#0A84FF', '#5E5CE6', '#BF5AF2'] },
    fonts: { headline: "ui-serif, 'New York', Georgia, serif", body: "-apple-system, 'SF Pro Display', system-ui, sans-serif" },
    window: { cornerRadius: 16, shadow: { color: 'rgba(0,0,0,0.55)', blur: 58, y: 22 }, scale: 0.89 },
    caption: { style: 'pill', size: 44, position: 'bottom' },
    effects: { cut: { effect: 'transition-dip', preset: 'Dip to black', ms: 500 } },
  },
  material: {
    id: 'material',
    colors: { page: '#141218', surface: '#211F26', ink: '#E6E0E9', muted: '#CAC4D0', accents: ['#D0BCFF', '#CCC2DC', '#EFB8C8'] },
    fonts: { headline: "'Roboto Flex', Roboto, 'Google Sans', system-ui, sans-serif", body: "'Roboto Flex', Roboto, system-ui, sans-serif" },
    window: { cornerRadius: 12, shadow: { color: 'rgba(0,0,0,0.4)', blur: 32, y: 12 }, scale: 0.87 },
    caption: { style: 'lower-third', size: 40, position: 'bottom' },
    effects: { cut: { effect: 'transition-push', ms: 450, values: { uMode: 1 } } },
  },
  web: {
    id: 'web',
    colors: { page: '#0B0B0F', surface: '#18181B', ink: '#FAFAFA', muted: '#A1A1AA', accents: ['#3B82F6', '#8B5CF6', '#EC4899'] },
    fonts: { headline: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", body: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
    window: { cornerRadius: 10, shadow: { color: 'rgba(0,0,0,0.45)', blur: 40, y: 16 }, scale: 0.88 },
    caption: { style: 'plain', size: 42, position: 'bottom' },
    effects: {},
  },
};
