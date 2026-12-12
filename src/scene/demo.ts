import { textImage, textWidthEm } from '../catalog/images.js';
import { layerEffect } from '../catalog/layer-index.js';
import { parseColor, type ControlValue } from '../shader/controls.js';
import { DEMO_THEMES, type DemoEffect, type DemoFontFile, type DemoTheme } from './demo-themes.js';
import type { Rect } from './geometry.js';
import { transitionOverlay, type SceneLayer, type ShotTransition } from './layers.js';
import { layerOpacityAt, overlaysAt, sceneTimeline, shotAt, transitionAt } from './timeline.js';
import type { Scene, Shot } from './types.js';
import { validateScene } from './validate.js';
import { checkSceneLayers } from './layercheck.js';

export * from './demo-themes.js';

/**
 * A time in a recording: a mark's name, optionally with seconds added or
 * taken away (`"p1"`, `"p1-typed+0.4"`, `"end-0.3"`), or seconds into it.
 */
export type DemoMark = string | number;

/**
 * A screen recording a demo video plays, as a capture tool gives it: the
 * video, its marks (seconds into it, logged as the app did each step), the
 * app window's size in points, and named framings of the window
 * (`[x, y, width, height]` in window points).
 */
export interface DemoRecording {
  video: string;
  marks: Record<string, number>;
  pointSize: [number, number];
  framings?: Record<string, [number, number, number, number]>;
}

/** A stretch of a recording, from one mark to another, played at `rate` (default 1). */
export interface DemoClip {
  from: DemoMark;
  to: DemoMark;
  rate?: number;
}

/** A camera key in a footage shot: at a mark, a catalog camera move (`camera-glide`…) to a framing (`"stage"` for the whole window) over `ms`, or a hold move (`camera-ken-burns`…) for `ms`. */
export type DemoCameraKey =
  | { at: DemoMark; move: string; frame: string; ms: number; values?: Record<string, ControlValue> }
  | { at: DemoMark; hold: string; ms: number; values?: Record<string, ControlValue> };

/** Words over footage, from a mark for `dur` seconds, centred or at the right. */
export interface DemoCaption {
  at: DemoMark;
  dur: number;
  text: string;
  align?: 'center' | 'right';
}

/** One beat of a demo video. Durations (`dur`) are seconds; a footage shot lasts as long as its clips. */
export type DemoShot = { id?: string } & (
  | { type: 'splash'; dur: number; text: string }
  | { type: 'title'; dur: number; headline: string; subhead?: string }
  | {
      type: 'footage';
      /** The recording it plays, by name in `recordings`. */
      source: string;
      clips: DemoClip[];
      /** The framing it opens on, under the cut into it (default the whole window). */
      open?: string;
      camera?: DemoCameraKey[];
      captions?: DemoCaption[];
    }
  | { type: 'end'; dur: number; headline: string; subhead?: string; icon?: string }
);

/**
 * A demo video of an app, in a few lines: the stage, a theme, the recordings
 * it plays and its timeline of shots. `demoVideoScene` compiles it to a
 * `Scene`. `poster` is the still a store shows: seconds into the video, or a
 * shot's `id` (or its type, when only one shot has it) with seconds added
 * (`"splash+2.6"`); left out, the first frame.
 */
export interface DemoVideo {
  name: string;
  stage: { width: number; height: number; fps: number };
  theme: DemoTheme | 'apple' | 'material' | 'web';
  recordings: Record<string, DemoRecording>;
  timeline: DemoShot[];
  poster?: DemoMark;
}

/** Something wrong with a demo video or the scene it makes: `shot` is the timeline entry it is about (1-based; 0 for the whole video), and an `error` means the scene cannot be made as asked. */
export interface DemoIssue {
  shot: number;
  message: string;
  severity: 'error' | 'warning';
}

/** What {@link demoVideoScene} makes. */
export interface DemoVideoScene {
  scene: Scene;
  issues: DemoIssue[];
  /** The poster frame: ms into the video, and as an `HH:MM:SS:FF` timecode at the stage's frame rate. */
  poster: { ms: number; timecode: string };
  /** Where each timeline entry starts and how long it lasts, in ms. */
  shots: { type: DemoShot['type']; startMs: number; ms: number }[];
  /** The stage's frame rate, to record at. */
  fps: number;
}

/** The fields a demo video and its shots take, for refusals that list them. */
export const DEMO_VIDEO_FIELDS = ['name', 'stage', 'theme', 'recordings', 'timeline', 'poster'] as const;
export const DEMO_SHOT_TYPES = ['splash', 'title', 'footage', 'end'] as const;

/** Air round a framing, as a share of its size. */
const FRAMING_PAD = 0.08;
/** Ms captions and words fade over. */
const WORDS_FADE_MS = 300;
const DEFAULT_OVERLAY_CUT_MS = 1600;
const DEFAULT_BLEND_CUT_MS = 500;

const MARK = /^(.*?)([+-]\d+(?:\.\d+)?)?$/;

/** A mark's time in seconds, or a sentence saying what is wrong. */
export function demoMarkTime(marks: Record<string, number>, mark: DemoMark): { seconds: number } | { error: string } {
  if (typeof mark === 'number') return Number.isFinite(mark) ? { seconds: mark } : { error: `${mark} is not a time.` };
  if (typeof mark !== 'string') return { error: `A mark is a name ("p1", "p1+0.4") or seconds; this is ${JSON.stringify(mark)}.` };
  const m = MARK.exec(mark.trim())!;
  const name = m[1]!;
  if (!(name in marks)) {
    const names = Object.keys(marks);
    return { error: `There is no mark "${name}"; ${names.length ? `the marks are ${names.map((n) => `"${n}"`).join(', ')}` : 'the recording has none'}.` };
  }
  return { seconds: marks[name]! + (m[2] ? Number(m[2]) : 0) };
}

/** A timecode `HH:MM:SS:FF` for ms at `fps`. */
export function demoTimecode(ms: number, fps: number): string {
  const frames = Math.max(0, Math.round((ms / 1000) * fps));
  const f = frames % Math.round(fps);
  const s = Math.floor(frames / Math.round(fps));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}:${pad(f)}`;
}

const isObject = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const escapeXml = (s: string) => s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[c]!);
const round = (n: number) => Math.round(n * 1000) / 1000;

type Lazy = typeof import('../catalog/lazy.js');

const FONT_TYPES: Record<string, string> = { woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf' };
const FONT_FORMATS: Record<string, string> = { 'font/woff2': 'woff2', 'font/woff': 'woff', 'font/ttf': 'truetype', 'font/otf': 'opentype', 'font/sfnt': 'truetype', 'application/font-woff': 'woff' };

function base64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** The families a CSS font stack names, lowercased and unquoted. */
const families = (stack: string) => stack.split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, '').toLowerCase());

/**
 * The theme's font files as `@font-face` rules with `data:` URLs (a picture
 * loads nothing from outside), and a function giving the rules a font stack
 * needs. A file that cannot be read is a warning, and its words fall back.
 */
async function themeFonts(files: DemoFontFile[] | undefined, warn: (m: string) => void): Promise<(stack: string) => string> {
  const faces: { family: string; css: string }[] = [];
  for (const f of files ?? []) {
    let url = f.src;
    if (!/^data:/i.test(url)) {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const ext = /\.([a-z0-9]+)(?:[?#]|$)/i.exec(url)?.[1]?.toLowerCase() ?? '';
        const type = FONT_TYPES[ext] ?? res.headers.get('content-type')?.split(';')[0] ?? 'font/ttf';
        url = `data:${type};base64,${base64(new Uint8Array(await res.arrayBuffer()))}`;
      } catch (e) {
        warn(`The theme's font file for "${f.family}" (${f.src.slice(0, 80)}) could not be read (${(e as Error).message}); its words draw in the fallback families. Give a data: URL or a URL this page can fetch (flair demo render reads paths).`);
        continue;
      }
    }
    const type = /^data:([^;,]+)/i.exec(url)?.[1]?.toLowerCase() ?? '';
    const format = FONT_FORMATS[type];
    const family = f.family.replace(/["\\]/g, '');
    faces.push({
      family: family.toLowerCase(),
      css: `@font-face{font-family:"${family}";src:url(${url})${format ? ` format("${format}")` : ''};font-weight:${f.weight ?? 'normal'};font-style:${f.style ?? 'normal'};}`,
    });
  }
  return (stack) => {
    const named = families(stack);
    return faces.filter((f) => named.includes(f.family)).map((f) => f.css).join('');
  };
}

/** A `<style>` for an SVG, holding `css`. */
const styleTag = (css: string | undefined) => (css ? `<defs><style><![CDATA[${css}]]></style></defs>` : '');

/** A theme effect as an object, or undefined. */
const effectSpec = (e: string | DemoEffect | undefined): DemoEffect | undefined => (typeof e === 'string' ? { effect: e } : isObject(e) && typeof e.effect === 'string' ? e : undefined);

/**
 * An effect's values with the theme's colours: colour names in the values
 * become the theme's colours, and colour controls left out take the
 * accents in turn (background colours take the page).
 */
function recolour(lazy: Lazy, spec: DemoEffect, theme: DemoTheme, issues: (m: string) => void): Record<string, ControlValue> {
  const named: Record<string, string> = {
    accent1: theme.colors.accents[0],
    accent2: theme.colors.accents[1],
    accent3: theme.colors.accents[2],
    page: theme.colors.page,
    surface: theme.colors.surface,
    ink: theme.colors.ink,
    muted: theme.colors.muted,
  };
  const rgb = (css: string) => parseColor(css) ?? [1, 1, 1];
  const values: Record<string, ControlValue> = {};
  for (const [k, v] of Object.entries(spec.values ?? {})) values[k] = typeof v === 'string' && v in named ? rgb(named[v]!) : v;
  const meta = lazy.getEffectMeta(spec.effect);
  if (!meta) {
    issues(`The theme names "${spec.effect}", which is not in the catalog.`);
    return values;
  }
  if (spec.preset !== undefined) return values;
  let accent = 0;
  for (const c of meta.controls) {
    if (!(c.color && c.type === 'vec3') || c.name in values) continue;
    if (/background|backdrop/i.test(c.name)) values[c.name] = rgb(theme.colors.page);
    else if (/ink|text/i.test(c.name)) values[c.name] = rgb(theme.colors.ink);
    else values[c.name] = rgb(theme.colors.accents[accent++ % 3]);
  }
  return values;
}

/** The theme a demo video names, or a sentence. */
function themeOf(theme: DemoVideo['theme']): DemoTheme | string {
  if (typeof theme === 'string') return (DEMO_THEMES as Record<string, DemoTheme>)[theme] ?? `There is no theme "${theme}"; the themes are "apple", "material" and "web", or give a DemoTheme.`;
  if (!isObject(theme) || !isObject(theme.colors) || !isObject(theme.fonts) || !isObject(theme.window) || !isObject(theme.caption))
    return 'A theme is "apple", "material", "web" or a DemoTheme with colors, fonts, window, caption and effects; extend one: { ...DEMO_THEMES.apple, … }.';
  const accents = theme.colors.accents;
  if (!Array.isArray(accents) || accents.length !== 3) return 'The theme\'s colors.accents are three CSS colours.';
  for (const [k, v] of Object.entries({ ...theme.colors, accent1: accents[0], accent2: accents[1], accent3: accents[2] })) {
    if (k === 'accents') continue;
    if (typeof v !== 'string' || !parseColor(v)) return `The theme's colour "${k}" is not a CSS colour (${JSON.stringify(v)}).`;
  }
  if (!(typeof theme.window.scale === 'number' && theme.window.scale >= 0.3 && theme.window.scale <= 1)) return "The theme's window.scale is the share of the stage the window fits within, 0.3 to 1.";
  if (!['pill', 'lower-third', 'plain'].includes(theme.caption.style)) return 'The theme\'s caption.style is "pill", "lower-third" or "plain".';
  const files = theme.fonts.files;
  if (files !== undefined && !(Array.isArray(files) && files.every((f) => isObject(f) && typeof f.family === 'string' && f.family.trim() && typeof f.src === 'string' && f.src)))
    return 'The theme\'s fonts.files are [{ "family", "src", "weight"?, "style"? }]: the family its fonts name, and the font file (a data: URL, a URL, or for flair demo render a path).';
  return theme;
}

/** The stage-sized SVG of one line of words, centred on `y` (or right-aligned at `x`). */
function wordsSvg(stage: { width: number; height: number }, text: string, o: { font: string; size: number; weight: number | string; color: string; y: number; align?: 'center' | 'right'; tracking?: number; css?: string }): string {
  const x = o.align === 'right' ? stage.width * 0.95 : stage.width / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${stage.width} ${stage.height}" width="${stage.width}" height="${stage.height}">${styleTag(o.css)}<text x="${round(x)}" y="${round(o.y)}" dy="0.35em" text-anchor="${o.align === 'right' ? 'end' : 'middle'}" font-family="${escapeXml(o.font)}" font-weight="${o.weight}" font-size="${round(o.size)}"${o.tracking ? ` letter-spacing="${round(o.tracking * o.size)}"` : ''} fill="${escapeXml(o.color)}">${escapeXml(text)}</text></svg>`;
}

/**
 * A caption drawn whole (its pill or band and its words), as a stage-sized
 * SVG, so it fades as one. `css` goes in its `<style>` (the `@font-face`
 * rules of the theme's body font).
 */
export function demoCaptionSvg(stage: { width: number; height: number }, theme: DemoTheme, text: string, align: 'center' | 'right' = 'center', css?: string): string {
  const k = stage.height / 1080;
  const size = theme.caption.size * k;
  const font = theme.fonts.body;
  const width = textWidthEm(text) * size * 0.92;
  const right = align === 'right' || theme.caption.position === 'bottom-right';
  const ink = escapeXml(theme.colors.ink);
  const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${stage.width} ${stage.height}" width="${stage.width}" height="${stage.height}">${styleTag(css)}${body}</svg>`;
  const words = (x: number, y: number, anchor: string) =>
    `<text x="${round(x)}" y="${round(y)}" dy="0.35em" text-anchor="${anchor}" font-family="${escapeXml(font)}" font-weight="600" font-size="${round(size)}" fill="${ink}">${escapeXml(text)}</text>`;
  if (theme.caption.style === 'pill') {
    const h = size * 2.1;
    const w = width + size * 2;
    const x = right ? stage.width - w - 96 * k : (stage.width - w) / 2;
    const y = stage.height - 150 * k;
    const [r, g, b] = (parseColor(theme.colors.surface) ?? [0, 0, 0]).map((c) => Math.round(c * 255));
    const [ar, ag, ab] = (parseColor(theme.colors.accents[2]) ?? [1, 1, 1]).map((c) => Math.round(c * 255));
    return svg(
      `<defs><filter id="s" x="-20%" y="-60%" width="140%" height="220%"><feDropShadow dx="0" dy="${round(8 * k)}" stdDeviation="${round(20 * k)}" flood-color="#000" flood-opacity="0.5"/></filter></defs>` +
        `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${round(h / 2)}" fill="rgba(${r},${g},${b},0.92)" stroke="rgba(${ar},${ag},${ab},0.45)" stroke-width="${round(2 * k)}" filter="url(#s)"/>` +
        words(x + w / 2, y + h / 2, 'middle'),
    );
  }
  if (theme.caption.style === 'lower-third') {
    const h = size * 2.4;
    const y = stage.height - h - 72 * k;
    const w = width + size * 2.4;
    const x = right ? stage.width - w - 72 * k : 72 * k;
    const [r, g, b] = (parseColor(theme.colors.surface) ?? [0, 0, 0]).map((c) => Math.round(c * 255));
    return svg(
      `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${round(12 * k)}" fill="rgba(${r},${g},${b},0.94)"/>` +
        `<rect x="${round(x)}" y="${round(y)}" width="${round(6 * k)}" height="${round(h)}" rx="${round(3 * k)}" fill="${escapeXml(theme.colors.accents[0])}"/>` +
        words(x + size * 1.3, y + h / 2, 'start'),
    );
  }
  const y = stage.height - 110 * k;
  return svg(
    `<defs><filter id="s" x="-10%" y="-50%" width="120%" height="200%"><feDropShadow dx="0" dy="${round(2 * k)}" stdDeviation="${round(10 * k)}" flood-color="#000" flood-opacity="0.8"/></filter></defs>` +
      `<g filter="url(#s)">${words(right ? stage.width - 96 * k : stage.width / 2, y, right ? 'end' : 'middle')}</g>`,
  );
}

/** The page behind everything: a gradient from the surface colour to the page, with soft accent glows. */
function pageSvg(stage: { width: number; height: number }, theme: DemoTheme): string {
  const { width: W, height: H } = stage;
  const c = theme.colors;
  const glow = (id: string, color: string, a: number, cx: number, cy: number, r: number) =>
    `<radialGradient id="${id}" cx="${round(cx)}" cy="${round(cy)}" r="${round(r)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${escapeXml(color)}" stop-opacity="${a}"/><stop offset="1" stop-color="${escapeXml(color)}" stop-opacity="0"/></radialGradient>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>` +
    `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${escapeXml(c.surface)}"/><stop offset="1" stop-color="${escapeXml(c.page)}"/></linearGradient>` +
    glow('a', c.accents[2], 0.28, W * 0.81, H * 0.06, W * 0.47) +
    glow('b', c.accents[0], 0.24, W * 0.14, H * 0.83, W * 0.47) +
    `</defs><rect width="${W}" height="${H}" fill="url(#g)"/><rect width="${W}" height="${H}" fill="url(#a)"/><rect width="${W}" height="${H}" fill="url(#b)"/></svg>`
  );
}

interface Built {
  /** The scene's shots this timeline entry became. */
  shots: Shot[];
  ms: number;
  /** Layer ids of what it fades in and out (captions, words), and the ramps (ms into the entry) of its splash or headline. */
  fading: string[];
  ramps: { from: number; to: number }[];
}

/**
 * Compiles a {@link DemoVideo} into a `Scene` that `recordScene` (or
 * `mountScene`, or the standalone page) plays: a page and the theme's
 * backdrop behind everything; each footage shot as one video layer on a
 * board (the app window, scaled into the stage, with the theme's corners and
 * shadow), its clips one piecewise retime (`retime-clips`), cut into a scene
 * shot per camera key; captions drawn whole and faded as one; splash, title
 * and end cards with the theme's effects, played to rest before the cut out
 * arrives; and the theme's cut between shots, drawn over it when it is an
 * overlay. Marks resolve against each recording's marks.
 *
 * Timing follows the rules a demo video needs: a camera move never starts
 * before the one ahead of it ends, nor while the cut into its shot is still
 * crossing (it is pushed later); a move that would still be running when the
 * cut out arrives is a warning; the poster frame must be still (no cut,
 * caption fade, camera move or effect playing at it). The plan's own
 * problems are errors (an unknown mark, framing or recording); with any, the
 * scene is still made from what could be read, so check `issues` first.
 * It loads the lazy catalog's metadata, to recolour effects.
 */
export async function demoVideoScene(plan: DemoVideo): Promise<DemoVideoScene> {
  const issues: DemoIssue[] = [];
  const error = (shot: number, message: string) => issues.push({ shot, message, severity: 'error' });
  const warn = (shot: number, message: string) => issues.push({ shot, message, severity: 'warning' });
  const empty = (): DemoVideoScene => ({ scene: { name: 'demo', shots: [] }, issues, poster: { ms: 0, timecode: '00:00:00:00' }, shots: [], fps: 30 });

  if (!isObject(plan)) {
    error(0, `A demo video is an object with ${DEMO_VIDEO_FIELDS.map((f) => `"${f}"`).join(', ')}.`);
    return empty();
  }
  for (const key of Object.keys(plan)) if (!(DEMO_VIDEO_FIELDS as readonly string[]).includes(key)) error(0, `A demo video has no field "${key}"; it takes ${DEMO_VIDEO_FIELDS.map((f) => `"${f}"`).join(', ')}.`);
  const stage = plan.stage;
  if (!isObject(stage) || !(stage.width >= 16 && stage.height >= 16 && stage.fps > 0 && stage.fps <= 120)) {
    error(0, 'The stage is { "width", "height", "fps" }: pixels (16 or more) and frames per second (above 0, up to 120), as a destination preset gives them.');
    return empty();
  }
  const theme = themeOf(plan.theme);
  if (typeof theme === 'string') {
    error(0, theme);
    return empty();
  }
  if (!Array.isArray(plan.timeline) || !plan.timeline.length) {
    error(0, 'The timeline is a list of shots: { "type": "splash" | "title" | "footage" | "end", … }.');
    return empty();
  }
  const recordings = isObject(plan.recordings) ? plan.recordings : {};
  const W = stage.width;
  const H = stage.height;
  const k = H / 1080;
  const lazy: Lazy = await import('../catalog/lazy.js');
  const themeIssue = (m: string) => warn(0, m);
  const faces = await themeFonts(theme.fonts.files, themeIssue);

  // The cut between shots: drawn over it, or blending one shot into the next.
  const cutSpec = effectSpec(theme.effects.cut);
  let cut: ShotTransition | undefined;
  if (cutSpec) {
    const entry = layerEffect(cutSpec.effect);
    if (!entry) themeIssue(`The theme's cut "${cutSpec.effect}" is not in the catalog; the shots cut.`);
    else {
      const blend = entry.transition;
      const values = recolour(lazy, cutSpec, theme, themeIssue);
      cut = {
        effect: cutSpec.effect,
        ms: cutSpec.ms ?? (blend ? DEFAULT_BLEND_CUT_MS : DEFAULT_OVERLAY_CUT_MS),
        ...(cutSpec.preset ? { preset: cutSpec.preset } : {}),
        ...(Object.keys(values).length ? { values } : {}),
        ...(blend ? {} : { overlay: cutSpec.overlay ?? true }),
      };
    }
  }
  const overlay = transitionOverlay(cut);
  const cutMs = cut?.ms ?? 0;
  /** Ms before the cut the cut starts (overlays only). */
  const leadOut = overlay ? overlay.atCut * cutMs : 0;
  /** Ms of a shot's start the cut into it takes: a blend's lead-in, or what is left of an overlay after the cut. */
  const leadIn = cut ? (overlay ? cutMs - leadOut : cutMs) : 0;
  /** Ms a footage shot holds its camera still at its start: until the cut into it has passed. */
  const settle = leadIn;

  const font = { headline: theme.fonts.headline, body: theme.fonts.body };
  /** Words a headline effect draws: as text, or (with the theme's font files) as a picture that carries them. */
  const headlineSubject = (text: string): SceneLayer['subject'] => {
    const css = faces(font.headline);
    return css ? { svg: textImage(text, { font: font.headline, weight: 700, css }) } : { text, font: font.headline, weight: 700 };
  };
  const built: Built[] = [];
  const n = plan.timeline.length;

  const card = (i: number, shot: Extract<DemoShot, { type: 'splash' | 'title' | 'end' }>): Built => {
    const ms = Math.round(shot.dur * 1000);
    const blendIn = i > 0 && cut && !overlay ? cutMs : 0;
    const out = i < n - 1 ? leadOut : 0;
    const playMs = Math.max(0, ms - blendIn - out);
    const restMs = ms - blendIn - playMs;
    const id = `s${i + 1}`;
    const layers: SceneLayer[] = [];
    const behaviors: NonNullable<Shot['behaviors']> = [];
    const ramps: Built['ramps'] = [];
    const spanning = { until: { shots: restMs > 0 ? 2 : 1 } };
    // The opening card is there from the first frame, the poster's by default; later ones fade in under the cut.
    const fade = i === 0 ? 0 : 500;
    const words = (text: string, size: number, y: number, o: { headline?: boolean; color?: string; from?: number; id: string }) =>
      layers.push({
        id: o.id,
        subject: { svg: wordsSvg({ width: W, height: H }, text, { font: o.headline ? font.headline : font.body, size: size * k, weight: o.headline ? 700 : 400, color: o.color ?? theme.colors.ink, y: y * k, tracking: o.headline ? -0.025 : 0, css: faces(o.headline ? font.headline : font.body) }) },
        role: 'overlay',
        ...(fade ? { fade } : {}),
        ...(o.from ? { from: o.from } : {}),
        ...spanning,
      });
    const played = (spec: DemoEffect, layer: SceneLayer) => {
      const [from, to] = Array.isArray(spec.progress) && spec.progress.length === 2 ? spec.progress : [0, 1];
      const values = { ...recolour(lazy, spec, theme, themeIssue), uAnimate: false, uProgress: from };
      layers.push({ ...layer, effect: spec.effect, ...(spec.preset ? { preset: spec.preset } : {}), values, ...spanning });
      behaviors.push({ type: 'ramp', target: layer.id!, property: 'uProgress', from, to });
      ramps.push({ from: blendIn, to: blendIn + playMs });
    };
    if (shot.type === 'splash') {
      const spec = effectSpec(theme.effects.splash);
      if (spec && layerEffect(spec.effect)) played(spec, { id: `${id}-splash`, subject: headlineSubject(shot.text) });
      else {
        if (spec) themeIssue(`The theme's splash "${spec.effect}" is not in the catalog; the opening shows its words.`);
        words(shot.text, 160, 540, { headline: true, id: `${id}-words` });
      }
    } else {
      const spec = effectSpec(theme.effects.headline);
      const top = shot.type === 'end' ? 560 : 500;
      if (shot.type === 'end' && typeof shot.icon === 'string' && shot.icon)
        layers.push({ id: `${id}-icon`, subject: { image: shot.icon }, rect: { x: W / 2 - 85 * k, y: (top - 290) * k, width: 170 * k, height: 170 * k }, radius: 38 * k, ...(fade ? { fade } : {}), role: 'subject', ...spanning });
      if (spec && layerEffect(spec.effect)) {
        const w = W * 0.78;
        played(spec, { id: `${id}-headline`, subject: headlineSubject(shot.headline), rect: { x: (W - w) / 2, y: top * k - w / 8, width: w, height: w / 4 }, role: 'subject' });
      } else {
        if (spec) themeIssue(`The theme's headline "${spec.effect}" is not in the catalog; headlines are words.`);
        words(shot.headline, 150, top, { headline: true, id: `${id}-headline` });
      }
      if (shot.subhead) words(shot.subhead, 46, top + 150, { color: theme.colors.muted, from: i === 0 ? 0 : 450, id: `${id}-subhead` });
    }
    const full = { x: 0, y: 0, width: W, height: H, in: 'camera-cut' as const };
    const shots: Shot[] = [{ hold: playMs, camera: full, layers, ...(behaviors.length ? { behaviors } : {}) }];
    if (restMs > 0) shots.push({ hold: restMs });
    return { shots, ms, fading: fade ? layers.filter((l) => l.fade).map((l) => l.id!) : [], ramps };
  };

  const footage = (i: number, shot: Extract<DemoShot, { type: 'footage' }>): Built | undefined => {
    const rec = recordings[shot.source];
    if (!isObject(rec)) {
      const names = Object.keys(recordings);
      error(i + 1, `There is no recording "${shot.source}"; ${names.length ? `the recordings are ${names.map((r) => `"${r}"`).join(', ')}` : 'the demo video has none'}.`);
      return undefined;
    }
    if (typeof rec.video !== 'string' || !isObject(rec.marks) || !Array.isArray(rec.pointSize) || rec.pointSize.length !== 2 || !rec.pointSize.every((v) => typeof v === 'number' && v > 0)) {
      error(i + 1, `The recording "${shot.source}" is { "video": url, "marks": { name: seconds }, "pointSize": [width, height], "framings"?: { name: [x, y, w, h] } }.`);
      return undefined;
    }
    const at = (mark: DemoMark, what: string): number | undefined => {
      const r = demoMarkTime(rec.marks, mark);
      if ('error' in r) {
        error(i + 1, `${what}: ${r.error}`);
        return undefined;
      }
      return r.seconds;
    };
    if (!Array.isArray(shot.clips) || !shot.clips.length) {
      error(i + 1, 'A footage shot has "clips": [{ "from": mark, "to": mark, "rate"? }], at least one.');
      return undefined;
    }
    const clips: { from: number; to: number; rate: number; at: number }[] = [];
    let total = 0;
    shot.clips.forEach((c, j) => {
      const from = isObject(c) ? at(c.from, `Clip ${j + 1}'s "from"`) : undefined;
      const to = isObject(c) ? at(c.to, `Clip ${j + 1}'s "to"`) : undefined;
      const rate = isObject(c) && c.rate !== undefined ? c.rate : 1;
      if (!isObject(c)) return error(i + 1, `Clip ${j + 1} is { "from": mark, "to": mark, "rate"? }.`);
      if (from === undefined || to === undefined) return;
      if (!(typeof rate === 'number' && rate >= 0.05 && rate <= 16)) return error(i + 1, `Clip ${j + 1} plays at ${JSON.stringify(rate)}×; a rate is 0.05 to 16.`);
      if (!(to > from)) return error(i + 1, `Clip ${j + 1} ends (${round(to)} s) no later than it starts (${round(from)} s).`);
      if (from < 0) return error(i + 1, `Clip ${j + 1} starts ${round(-from)} s before the recording does.`);
      clips.push({ from, to, rate, at: total });
      total += (to - from) / rate;
    });
    if (!clips.length) return undefined;
    const ms = Math.round(total * 1000);
    /** Recording seconds to ms into the shot. */
    const local = (ft: number) => {
      for (const c of clips) if (ft >= c.from && ft <= c.to) return (c.at + (ft - c.from) / c.rate) * 1000;
      const after = clips.filter((c) => ft > c.to).pop();
      return after ? (after.at + (after.to - after.from) / after.rate) * 1000 : 0;
    };

    // The window on the stage, and framings on it.
    const [pw, ph] = rec.pointSize;
    const s = Math.min((W * theme.window.scale) / pw, (H * theme.window.scale) / ph);
    const board: Rect = { x: (W - pw * s) / 2, y: (H - ph * s) / 2, width: pw * s, height: ph * s };
    const framing = (name: string | undefined, what: string): Rect | undefined => {
      if (name === undefined || name === 'stage') return { x: 0, y: 0, width: W, height: H };
      const f = isObject(rec.framings) ? rec.framings[name] : undefined;
      if (!Array.isArray(f) || f.length !== 4) {
        const names = isObject(rec.framings) ? Object.keys(rec.framings) : [];
        error(i + 1, `${what}: there is no framing "${name}" in "${shot.source}"; ${names.length ? `its framings are ${names.map((x) => `"${x}"`).join(', ')}, or "stage"` : 'it has none but "stage"'}.`);
        return undefined;
      }
      const [x, y, w, h] = f as number[];
      const r = { x: board.x + x! * s, y: board.y + y! * s, width: w! * s, height: h! * s };
      return { x: r.x - r.width * FRAMING_PAD, y: r.y - r.height * FRAMING_PAD, width: r.width * (1 + 2 * FRAMING_PAD), height: r.height * (1 + 2 * FRAMING_PAD) };
    };

    // Camera keys, each pushed until the one before has played out and the cut in has passed.
    const keys = (Array.isArray(shot.camera) ? shot.camera : [])
      .map((key, j) => {
        const what = `Camera key ${j + 1}`;
        if (!isObject(key) || (typeof (key as Record<string, unknown>).move !== 'string' && typeof (key as Record<string, unknown>).hold !== 'string')) {
          error(i + 1, `${what} is { "at": mark, "move": id, "frame": name, "ms" } or { "at": mark, "hold": id, "ms", "values"? }.`);
          return undefined;
        }
        if (!(typeof key.ms === 'number' && key.ms >= 0)) {
          error(i + 1, `${what}'s "ms" is how long it plays, 0 or more.`);
          return undefined;
        }
        const t = at(key.at, what);
        if (t === undefined) return undefined;
        const frame = 'move' in key && typeof key.move === 'string' ? framing(key.frame, what) : undefined;
        if ('move' in key && typeof key.move === 'string' && !frame) return undefined;
        return { key, t: local(t), frame, what };
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
      .sort((a, b) => a.t - b.t);
    let busy = i > 0 ? settle : 0;
    for (const x of keys) {
      x.t = Math.max(x.t, busy);
      if ('move' in x.key) busy = x.t + x.key.ms;
    }

    // One scene shot from the start and from each key; a hold move plays for its ms, then the camera rests.
    type Segment = { t: number; camera?: Shot['camera']; leadMs: number };
    const opened = framing(shot.open, '"open"') ?? { x: 0, y: 0, width: W, height: H };
    const segments: Segment[] = [{ t: 0, camera: { ...opened, in: 'camera-cut' }, leadMs: i > 0 && cut && !overlay ? cutMs : 0 }];
    for (const x of keys) {
      if ('move' in x.key) {
        segments.push({ t: x.t, camera: { ...x.frame!, in: { move: x.key.move, ms: x.key.ms, ...(x.key.values ? { values: x.key.values } : {}) } }, leadMs: x.key.ms });
        if (x.t + x.key.ms > ms) warn(i + 1, `${x.what} (${x.key.move}) runs ${Math.round(x.t + x.key.ms - ms)} ms past the end of the footage; start it earlier or make it shorter.`);
        else if (i < n - 1 && overlay && x.t + x.key.ms > ms - leadOut)
          warn(i + 1, `${x.what} (${x.key.move}) is still moving ${Math.round(x.t + x.key.ms - (ms - leadOut))} ms after the cut out starts; start it earlier or make it shorter, so it finishes first.`);
      } else {
        segments.push({ t: x.t, camera: { in: 'camera-cut', during: { move: x.key.hold, ...(x.key.values ? { values: x.key.values } : {}) } }, leadMs: 0 });
        segments.push({ t: x.t + x.key.ms, leadMs: 0 });
      }
    }
    // Later segments win a tie; nothing starts past the end.
    const kept = segments.filter((seg, j) => seg.t < ms && !segments.slice(j + 1).some((later) => later.t <= seg.t));
    if (!kept.length || kept[0]!.t > 0) kept.unshift(segments[0]!);
    const shots: Shot[] = kept.map((seg, j) => {
      const end = j + 1 < kept.length ? kept[j + 1]!.t : ms;
      return { hold: Math.max(0, Math.round(end - seg.t - seg.leadMs)), ...(seg.camera ? { camera: seg.camera } : {}) };
    });

    const id = `s${i + 1}`;
    const clipsText = clips.map((c) => `${round(c.from)}-${round(c.to)}${c.rate === 1 ? '' : `@${round(c.rate)}`}`).join(', ');
    const layers: SceneLayer[] = [
      {
        id: `${id}-footage`,
        subject: { video: rec.video },
        timing: { effect: 'retime-clips', values: { clips: clipsText, smooth: false } },
        rect: board,
        radius: theme.window.cornerRadius * s,
        shadow: { ...theme.window.shadow, ...(typeof theme.window.shadow?.blur === 'number' ? { blur: theme.window.shadow.blur * s } : {}), ...(typeof theme.window.shadow?.y === 'number' ? { y: theme.window.shadow.y * s } : {}), ...(typeof theme.window.shadow?.x === 'number' ? { x: theme.window.shadow.x * s } : {}) },
        role: 'subject',
        until: { shots: shots.length },
      },
    ];
    const captions: string[] = [];
    (Array.isArray(shot.captions) ? shot.captions : []).forEach((c, j) => {
      if (!isObject(c) || typeof c.text !== 'string' || !(typeof c.dur === 'number' && c.dur > 0)) return error(i + 1, `Caption ${j + 1} is { "at": mark, "dur": seconds above 0, "text", "align"?: "center" | "right" }.`);
      const t = at(c.at, `Caption ${j + 1}`);
      if (t === undefined) return;
      const from = Math.round(local(t));
      const until = Math.min(ms, from + Math.round(c.dur * 1000));
      if (until <= from) return warn(i + 1, `Caption ${j + 1} starts at the end of the footage, so it never shows.`);
      const cid = `${id}-caption${j + 1}`;
      captions.push(cid);
      layers.push({ id: cid, subject: { svg: demoCaptionSvg({ width: W, height: H }, theme, c.text, c.align === 'right' ? 'right' : 'center', faces(font.body)) }, role: 'overlay', from, until, fade: WORDS_FADE_MS });
    });
    shots[0]!.layers = layers;
    return { shots, ms, fading: captions, ramps: [] };
  };

  plan.timeline.forEach((shot, i) => {
    if (!isObject(shot) || !(DEMO_SHOT_TYPES as readonly string[]).includes(shot.type)) {
      error(i + 1, `A timeline entry is { "type": ${DEMO_SHOT_TYPES.map((t) => `"${t}"`).join(' | ')}, … }.`);
      return;
    }
    if (shot.type !== 'footage' && !(typeof shot.dur === 'number' && shot.dur > 0)) {
      error(i + 1, `A ${shot.type} shot needs "dur": seconds above 0.`);
      return;
    }
    if (shot.type === 'splash' && typeof shot.text !== 'string') return error(i + 1, 'A splash shot needs "text": the words it opens on.');
    if ((shot.type === 'title' || shot.type === 'end') && typeof shot.headline !== 'string') return error(i + 1, `A ${shot.type} shot needs a "headline".`);
    const b = shot.type === 'footage' ? footage(i, shot) : card(i, shot);
    if (!b) return;
    if (shot.type !== 'footage' && i < n - 1 && overlay && b.ms < leadOut + (i > 0 ? leadIn : 0))
      warn(i + 1, `This ${shot.type} lasts ${b.ms} ms, less than the cuts either side of it take (${Math.round(leadOut + (i > 0 ? leadIn : 0))} ms); make it longer.`);
    built[i] = b;
  });

  // The scene: the page and backdrop under everything, then each entry's shots, with the cut into each.
  const sceneShots: Shot[] = [];
  const entryOf: number[] = [];
  const starts: number[] = [];
  let cursor = 0;
  const shotsOut: DemoVideoScene['shots'] = [];
  built.forEach((b, i) => {
    if (!b) return;
    const first = sceneShots.length;
    starts[i] = cursor;
    shotsOut.push({ type: plan.timeline[i]!.type, startMs: cursor, ms: b.ms });
    for (const s of b.shots) {
      sceneShots.push(s);
      entryOf.push(i);
    }
    if (first > 0 && cut) sceneShots[first]!.transition = { ...cut };
    cursor += b.ms;
  });
  if (!sceneShots.length) return { ...empty(), fps: stage.fps };
  const backdrop = effectSpec(theme.effects.backdrop);
  const under: SceneLayer[] = [{ id: 'page', subject: { svg: pageSvg({ width: W, height: H }, theme) }, role: 'background', until: { shots: sceneShots.length } }];
  if (backdrop && layerEffect(backdrop.effect)) under.push({ id: 'backdrop', effect: backdrop.effect, ...(backdrop.preset ? { preset: backdrop.preset } : {}), values: recolour(lazy, backdrop, theme, themeIssue), opacity: backdrop.opacity ?? 0.55, role: 'background', until: { shots: sceneShots.length } });
  else if (backdrop) themeIssue(`The theme's backdrop "${backdrop.effect}" is not in the catalog; it is left out.`);
  sceneShots[0]!.layers = [...under, ...(sceneShots[0]!.layers ?? [])];
  // The first shot has nothing to move from: its camera starts where it frames.
  const opening = sceneShots[0]!.camera as (Shot['camera'] & { in?: unknown }) | undefined;
  if (opening && 'in' in opening) {
    const { in: _in, ...still } = opening;
    sceneShots[0]!.camera = still as Shot['camera'];
  }

  const name = typeof plan.name === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(plan.name) ? plan.name : 'demo';
  if (name !== plan.name) error(0, `The demo video's "name" is lowercase words and dashes, like "app-preview"; it was ${JSON.stringify(plan.name)}.`);
  const scene: Scene = { name, stage: { width: W, height: H, caption: 0 }, shots: sceneShots };

  // The scene's own issues, said of the timeline entries they come from.
  const sceneIssues = validateScene(scene);
  for (const issue of await checkSceneLayers(scene)) if (!sceneIssues.some((i) => i.shot === issue.shot && i.message === issue.message)) sceneIssues.push(issue);
  for (const issue of sceneIssues) {
    const entry = issue.shot > 0 ? entryOf[issue.shot - 1] : undefined;
    warn(entry === undefined ? 0 : entry + 1, issue.message);
  }

  // The poster: still, with nothing moving or fading.
  const timeline = sceneTimeline(scene);
  let posterMs = 0;
  if (plan.poster !== undefined) {
    if (typeof plan.poster === 'number' && Number.isFinite(plan.poster)) posterMs = plan.poster * 1000;
    else if (typeof plan.poster === 'string') {
      const m = MARK.exec(plan.poster.trim())!;
      const ref = m[1]!;
      const byId = plan.timeline.findIndex((s) => isObject(s) && s.id === ref);
      const byType = plan.timeline.flatMap((s, j) => (isObject(s) && s.type === ref ? [j] : []));
      const j = byId >= 0 ? byId : byType.length === 1 ? byType[0]! : -1;
      if (j < 0 || starts[j] === undefined)
        error(0, `The poster "${plan.poster}" names no shot: give seconds, or a shot's "id" (or its type, when only one shot has it) with seconds added, like "splash+2.6".`);
      else posterMs = starts[j]! + (m[2] ? Number(m[2]) * 1000 : 0);
    } else error(0, 'The poster is seconds into the video, or a shot\'s "id" or type with seconds added ("splash+2.6").');
  }
  if (posterMs < 0 || posterMs >= timeline.durationMs) {
    error(0, `The poster is at ${round(posterMs / 1000)} s, outside the video (0 to ${round(timeline.durationMs / 1000)} s).`);
    posterMs = Math.min(Math.max(0, posterMs), Math.max(0, timeline.durationMs - 1));
  }
  const posterShot = shotAt(timeline, posterMs);
  const posterEntry = entryOf[posterShot]!;
  const where = `The poster (${round(posterMs / 1000)} s)`;
  if (overlaysAt(timeline, posterMs).length || transitionAt(timeline, posterMs)) warn(posterEntry + 1, `${where} falls while a cut is drawing; move it clear of the cut.`);
  const camera = timeline.shots[posterShot]!;
  const into = posterMs - camera.startMs;
  if ((camera.cameraMs > 0 && into < camera.cameraMs && camera.move?.move.id !== 'camera-cut') || camera.during)
    warn(posterEntry + 1, `${where} falls while the camera is moving; pick a moment when it rests.`);
  const fadingIds = new Set(built.flatMap((b) => b?.fading ?? []));
  for (const t of timeline.layers) {
    if (!fadingIds.has(t.key)) continue;
    const o = layerOpacityAt(t, posterMs);
    if (o > 0 && o < 1) warn(posterEntry + 1, `${where} falls while ${t.key.includes('caption') ? 'a caption is' : 'words are'} fading in or out; move it to when ${t.key.includes('caption') ? 'it is' : 'they are'} fully shown or gone.`);
  }
  for (const [i, b] of built.entries()) {
    if (!b) continue;
    for (const r of b.ramps) {
      const at = posterMs - starts[i]!;
      if (at > r.from && at < r.to) warn(i + 1, `${where} falls while the ${plan.timeline[i]!.type}'s effect is still playing; pick a moment before it starts or after it comes to rest.`);
    }
  }
  if (plan.poster === undefined && plan.timeline[0]?.type === 'footage')
    warn(1, 'The poster is the first frame, which is footage; open on a splash or title card that reads as a still, or set "poster".');

  return { scene, issues, poster: { ms: posterMs, timecode: demoTimecode(posterMs, stage.fps) }, shots: shotsOut, fps: stage.fps };
}
