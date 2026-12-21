/**
 * UI hints: which catalog effects work as UI components, and how a host
 * drives them. An effect with a hint is offered as a component that
 * implements a component type (`switch`, `progress`, `gauge` …); one without
 * is not meant as UI.
 *
 * A hint has two parts:
 * - `ui`: a {@link UiDescriptor}, exactly the shape `@pixerate/schemas` gives
 *   it (`UiDescriptorSchema` in its `src/genui.ts`), so a registry can store
 *   it as it is. Flair does not depend on `@pixerate/schemas`: the types
 *   below mirror it, and `src/catalog/ui-hints.test.ts` checks every
 *   descriptor against a copy of its JSON Schema.
 * - `bindings`: how the descriptor maps onto the effect's own controls
 *   ({@link UiBindings}). It is Flair's, kept next to the descriptor rather
 *   than in it, because the descriptor's schema allows no other fields.
 *
 * `ui.contentHash` is worked out from the effect (see {@link uiContentHash}),
 * so a sync can tell when a component's output changed.
 */

import { parseControls, type ControlDef, type ControlValue } from "../shader/controls.js";
import { SLIDER_TRACK } from "./slider-track.js";
import { renderVectorEffect, vectorEffectControls, type EffectDefinition } from "./types.js";

// ---------------------------------------------------------------------------
// Mirrored from @pixerate/schemas (src/genui.ts, Pixerate/schemas#80):
// UiDescriptorSchema, UiComponentContractSchema and what they use. Keep in step.
// ---------------------------------------------------------------------------

/** Any JSON value (`JsonValue` in `@pixerate/schemas`). */
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/** A JSON Schema document, kept as JSON (`JsonSchemaDocument` in `@pixerate/schemas`). */
export type JsonSchemaDocument = { [key: string]: JsonValue };

/** Where a component can be rendered (`PlatformTarget` in `@pixerate/schemas`). */
export type UiPlatformTarget = "svelte" | "react" | "webcomponent" | "swiftui" | "compose" | "html-page";

/** `baseline` (the shadcn set), `data-visual` (layout follows the data) or `paradigm` (new kinds of UI). */
export type UiComponentGroup = "baseline" | "data-visual" | "paradigm";

/** Standard colour roles (`UI_COLOR_ROLES` in `@pixerate/schemas`); other kebab-case roles are allowed. */
export const UI_COLOR_ROLES = [
  "surface",
  "surface-raised",
  "ink",
  "ink-muted",
  "accent",
  "accent-ink",
  "border",
  "focus",
  "track-on",
  "track-off",
  "success",
  "warning",
  "danger",
  "overlay",
] as const;

/** A controlled value and the event it fires when it changes (`UiStateField`). */
export interface UiStateField {
  /** The controlled value's prop name, e.g. `checked`, `value`. */
  name: string;
  schema?: JsonSchemaDocument;
  /** The event fired when it changes, e.g. `change`. */
  event?: string;
  description?: string;
}

/** An event a component fires (`UiEvent`). */
export interface UiEvent {
  name: string;
  payload?: JsonSchemaDocument;
  description?: string;
}

/** Accessibility (`UiA11y`). */
export interface UiA11y {
  /** ARIA role, e.g. `switch`, `progressbar`, `meter`. */
  role?: string;
  /** Key → what it does, e.g. `{ Space: "toggle", Enter: "toggle" }`. */
  keyboard: Record<string, string>;
  /** Where the accessible name comes from. */
  labelFrom?: "prop" | "children" | "aria-label" | "content";
  /** Progress (0–1) to show, still, under prefers-reduced-motion; 1 is the rest state. */
  reducedMotionAt?: number;
}

/** How a component sizes (`UiSizing`). */
export interface UiSizing {
  mode: "intrinsic" | "fill";
  /** CSS px. */
  minWidth?: number;
  /** CSS px. */
  minHeight?: number;
  /** width / height, for components that keep a shape. */
  aspectRatio?: number;
}

/** What a component type takes and does (`UiComponentContract`). */
export interface UiComponentContract {
  /** JSON Schema for props (typed data). */
  props?: JsonSchemaDocument;
  state: UiStateField[];
  events: UiEvent[];
  a11y?: UiA11y;
  /** The colour roles it draws with. */
  colorRoles: string[];
  /** Whether it follows the page motion contract. */
  motion: boolean;
  sizing?: UiSizing;
}

/**
 * How to read one part of a data visual or paradigm (`UiEncoding`, Pixerate/schemas#104): a visual
 * `channel` and the data `field` it shows, or `decoration: true` (and no field) for a part that
 * shows no data, so readers know not to read it as data.
 */
export interface UiEncoding {
  /** The channel as a reader sees it, e.g. "Needle angle". */
  channel: string;
  /** The data it shows, as a path into the props, e.g. `value`; absent for decoration. */
  field?: string;
  /** What it means, in a sentence. */
  meaning: string;
  /** True when it shows no data (style or motion only). */
  decoration?: boolean;
}

/** What a provider attaches to an item it offers as a UI component (`UiDescriptor`). */
export interface UiDescriptor {
  /** The component type id it implements, e.g. `switch`, or a new type such as `gauge`. */
  implements: string;
  /** For a new type: which group it belongs to. */
  group?: UiComponentGroup;
  /** Overrides or additions to the type's contract. */
  contract?: Partial<UiComponentContract>;
  /** Platforms the provider can render it on. */
  platforms: UiPlatformTarget[];
  swiftReady?: boolean;
  /** Example props (and state), for previews and checks. */
  example?: { [key: string]: JsonValue };
  /** The baseline type {@link uiFallback} renders it as where it can't run, e.g. `progress` (schemas 2.6.0). */
  fallback?: string;
  /** What each visual channel shows, and which parts are decoration, in reading order (schemas `UiEncoding`). */
  encodings?: UiEncoding[];
  /** Changes whenever the item's output changes, so a sync can tell. */
  contentHash?: string;
}

/** What a provider makes from an item's data for its fallback type (`UiFallback` in `@pixerate/schemas`). */
export interface UiFallback {
  /** The baseline type it renders as, e.g. `progress`. */
  implements: string;
  /** That type's props, made from the item's data. */
  props: { [key: string]: JsonValue };
}

// ---------------------------------------------------------------------------
// Flair's side: how a descriptor maps onto an effect's controls.
// ---------------------------------------------------------------------------

/**
 * How a prop in typed `data` maps onto the effect's controls:
 * - `string`: 1:1 scalar prop → control name.
 * - `{ control, join }`: primitive array joined into one delimited text control.
 * - `{ join, fields }`: object array unpacked into parallel delimited text controls.
 * - `{ count?, flagged?, slots }`: object array mapped onto indexed slot controls (`title1`, `title2`…).
 */
export interface UiJoinPropBinding {
  control: string;
  join: string;
}

export interface UiParallelPropBinding {
  join: string;
  fields: Readonly<Record<string, string>>;
}

export interface UiSlotPropBinding {
  count?: string;
  flagged?: string;
  slots: Readonly<Record<string, readonly string[]>>;
}

export type UiPropBinding = string | UiJoinPropBinding | UiParallelPropBinding | UiSlotPropBinding;

export type UiStateBinding =
  | {
      interaction: "click";
      /**
       * `toggle` (default): each click step flips the state. `dismiss`: the
       * one click step brings the component in and takes it away again (a
       * toast), so open rests `openAt` ms into the step, where it is in view.
       */
      mode?: "toggle" | "dismiss";
      /** With `mode: "dismiss"`: ms into the click step where an open component rests, fully in view. */
      openAt?: number;
    }
  | { interaction: "hover" }
  | {
      interaction: "scrub";
      control: string;
      min?: string;
      max?: string;
      /** Where the track lies along the picture's x axis, in viewBox units: a pointer at `x` is `min`, at `x + width` is `max`. */
      track?: { x: number; width: number };
    };

/**
 * How a {@link UiDescriptor} maps onto the effect's controls:
 * - `props`: prop (typed data) name → the control(s) it fills.
 * - `colors`: colour role → the colour control that draws it, e.g.
 *   `{ "track-on": "on", "track-off": "off", surface: "background" }`. Its keys are the
 *   contract's `colorRoles`, so a theme's tokens restyle the effect by role.
 * - `state`: controlled value → the interaction that changes it (`click`, `hover`, or `scrub`).
 * - `progress`: for a loader, how its `value` prop shows real progress
 *   (see {@link UiProgressBinding}). Its `value` is not in `props`.
 */
export interface UiBindings {
  props: Readonly<Record<string, UiPropBinding>>;
  colors: Readonly<Record<string, string>>;
  state?: Readonly<Record<string, UiStateBinding>>;
  progress?: UiProgressBinding;
}

/**
 * How a loader shows a job's progress: its `value` prop, 0–1, fills
 * `control` (scaled into the control's range), and `null` (or no value)
 * means the job cannot tell how far along it is, so the loader plays its own
 * loop. `animate`, a bool control, is what runs that loop: on while the
 * value is `null`, off once one is given.
 */
export interface UiProgressBinding {
  control: string;
  animate?: string;
}

/** A catalog effect's UI hint: its descriptor (without `contentHash`) and its bindings. */
export interface EffectUiHint {
  ui: Omit<UiDescriptor, "contentHash">;
  bindings: UiBindings;
  /**
   * With `ui.fallback`: the baseline type and its props from the component's
   * typed data (already checked against its contract). Flair's, like
   * `bindings`. Usually `ui.fallback` itself; a loader that can't tell how far
   * along it is gives `spinner` instead.
   */
  fallback?: (props: Readonly<Record<string, JsonValue>>) => UiFallback;
  /**
   * Checks the props together (what one prop's schema cannot say, like a
   * stepper's `current` against how many `steps` there are): a sentence
   * saying what is wrong and what fits, or undefined. `defaults` are the
   * effect's control values, for props left out. Flair's, like `bindings`.
   */
  check?: (input: Readonly<Record<string, unknown>>, defaults: Readonly<Record<string, ControlValue>>) => string | undefined;
}

/** A number written for people: up to two decimals, no trailing zeros. */
const reading = (n: number) => String(Math.round(n * 100) / 100);

/**
 * A gauge as the baseline `progress`: how far its reading is along the scale,
 * as a percent, with the reading itself in the label ("Performance: 72%").
 */
function gaugeAsProgress(props: Readonly<Record<string, JsonValue>>): UiFallback {
  const value = props.value as number;
  const max = typeof props.max === "number" ? props.max : 100;
  const unit = typeof props.unit === "string" ? props.unit : "";
  const label = typeof props.label === "string" && props.label.trim() ? props.label.trim() : "";
  const percent = Math.max(0, Math.min(100, (value / max) * 100));
  return { implements: "progress", props: { value: Math.round(percent * 100) / 100, label: label ? `${label}: ${reading(value)}${unit}` : `${reading(value)}${unit}` } };
}

/**
 * A loader as the baseline `progress`, its `value` (0–1) as a percent; while
 * the job cannot tell how far along it is (`null` or no value), the baseline
 * `spinner` instead. Both are labelled "Loading": a loader is named by its
 * host's `aria-label`, which is not in its data, and the baseline types take
 * their accessible name from `label`, so without one they would have none.
 */
function loaderAsProgress(props: Readonly<Record<string, JsonValue>>): UiFallback {
  const value = props.value;
  if (typeof value !== "number") return { implements: "spinner", props: { label: LOADING } };
  return { implements: "progress", props: { value: Math.round(value * 10000) / 100, label: LOADING } };
}

/** A loader fallback's accessible name. */
const LOADING = "Loading";

/** Where Flair renders vector components: its React and Svelte wrappers, and any page with `mountEffect`. */
const WEB: UiPlatformTarget[] = ["react", "svelte", "html-page"];
/** Web platforms plus Swift (`FlairVectorEffects` / `FlairEditorEffects`). */
const WEB_SWIFT: UiPlatformTarget[] = ["react", "svelte", "html-page", "swiftui"];

/** A stepper as the baseline `progress`: completed steps over total steps, labelled by the active step. */
function stepperAsProgress(props: Readonly<Record<string, JsonValue>>): UiFallback {
  const steps = Array.isArray(props.steps) ? (props.steps as string[]) : [];
  const total = Math.max(1, steps.length);
  const current = typeof props.current === "number" ? Math.max(0, Math.min(total, props.current)) : total;
  const percent = Math.round((current / total) * 100);
  const active = steps[Math.min(total - 1, Math.max(0, current - 1))] ?? "Step";
  return { implements: "progress", props: { value: percent, label: `${active} (${current}/${total})` } };
}

/** A KPI tile as a baseline `badge`: its label and formatted figure (a KPI has no scale, so no amount to show as progress). */
function kpiAsBadge(props: Readonly<Record<string, JsonValue>>): UiFallback {
  const label = typeof props.label === "string" && props.label.trim() ? `${props.label.trim()}: ` : "";
  const value = typeof props.value === "number" ? props.value : 0;
  const prefix = typeof props.prefix === "string" ? props.prefix : "";
  const suffix = typeof props.suffix === "string" ? props.suffix : "";
  const figure = typeof props.decimals === "number" ? value.toFixed(props.decimals) : reading(value);
  return { implements: "badge", props: { label: `${label}${prefix}${figure}${suffix}` } };
}

/** A number ticker as a baseline `badge` showing its formatted value. */
function tickerAsBadge(props: Readonly<Record<string, JsonValue>>): UiFallback {
  return { implements: "badge", props: { label: String(props.value ?? "") } };
}

/** An AI prompt bar as a baseline `badge` showing its agent and prompt. */
function promptAsBadge(props: Readonly<Record<string, JsonValue>>): UiFallback {
  const agent = typeof props.agent === "string" && props.agent.trim() ? `${props.agent.trim()}: ` : "";
  return { implements: "badge", props: { label: `${agent}${String(props.prompt ?? "")}` } };
}

/** Insight cards as a baseline `badge` showing heading and count. */
function insightsAsBadge(props: Readonly<Record<string, JsonValue>>): UiFallback {
  const heading = typeof props.heading === "string" && props.heading.trim() ? props.heading.trim() : "Insights";
  const count = Array.isArray(props.items) ? props.items.length : 0;
  return { implements: "badge", props: { label: `${heading} (${count})` } };
}

/** Stat cards as a baseline `badge` joining the headline values and labels. */
function statCardsAsBadge(props: Readonly<Record<string, JsonValue>>): UiFallback {
  const items = Array.isArray(props.items) ? (props.items as { value?: string; label?: string }[]) : [];
  return { implements: "badge", props: { label: items.map((i) => `${i.value ?? ""} ${i.label ?? ""}`.trim()).join(" · ") } };
}

/** A sparkline as a baseline `badge` showing its latest value. */
function sparklineAsBadge(props: Readonly<Record<string, JsonValue>>): UiFallback {
  const values = Array.isArray(props.values) ? (props.values as number[]) : [];
  return { implements: "badge", props: { label: values.length ? reading(values[values.length - 1]!) : "" } };
}

/** A leaderboard as a baseline `badge` showing the leader and score. */
function leaderboardAsBadge(props: Readonly<Record<string, JsonValue>>): UiFallback {
  const items = Array.isArray(props.items) ? (props.items as { name?: string; score?: number }[]) : [];
  const top = [...items].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
  return { implements: "badge", props: { label: top ? `${top.name ?? ""}: ${top.score ?? 0}` : "Leaderboard" } };
}

/** A code diff as a baseline `badge` showing filename, line counts, and status. */
function codeDiffAsBadge(props: Readonly<Record<string, JsonValue>>): UiFallback {
  const filename = typeof props.filename === "string" && props.filename.trim() ? props.filename.trim() : "Diff";
  const removed = Array.isArray(props.before) ? props.before.length : 0;
  const added = Array.isArray(props.after) ? props.after.length : 0;
  const status = typeof props.status === "string" && props.status.trim() ? ` (${props.status.trim()})` : "";
  return { implements: "badge", props: { label: `${filename}: -${removed} +${added}${status}` } };
}

/** A code block as a baseline `badge` showing filename, language, and line count. */
function codeBlockAsBadge(props: Readonly<Record<string, JsonValue>>): UiFallback {
  const filename = typeof props.filename === "string" && props.filename.trim() ? props.filename.trim() : "";
  const lang = typeof props.language === "string" && props.language.trim() ? props.language.trim() : "Code";
  const count = Array.isArray(props.lines) ? props.lines.length : 0;
  return { implements: "badge", props: { label: filename ? `${filename} (${lang}, ${count} lines)` : `${lang} (${count} lines)` } };
}

/**
 * A loader's contract: a `value` prop of how far along the job is, 0–1, or
 * `null` while it cannot tell (the loader then plays its own loop), shown as
 * a progress bar to assistive tech and named by `aria-label`.
 */
function loaderUi(colorRoles: string[], example: number | null, reading: LoaderReading, platforms: UiPlatformTarget[] = WEB): Omit<UiDescriptor, "contentHash"> {
  return {
    implements: "loader",
    group: "paradigm",
    contract: {
      props: {
        type: "object",
        properties: {
          value: {
            type: ["number", "null"],
            minimum: 0,
            maximum: 1,
            description: "How far along the job is, 0–1; null (or left out) while it cannot tell, so the loader plays its own loop.",
          },
        },
        additionalProperties: false,
      },
      state: [],
      events: [],
      a11y: { role: "progressbar", keyboard: {}, labelFrom: "aria-label", reducedMotionAt: 1 },
      colorRoles,
      motion: true,
      sizing: { mode: "fill" },
    },
    platforms,
    ...(platforms.includes("swiftui") && { swiftReady: true }),
    example: { value: example },
    fallback: "progress",
    encodings: [
      { channel: reading.channel, field: "value", meaning: reading.meaning },
      { channel: "Its own loop", field: "value", meaning: "While the value is null the loader plays its own loop, which means the job is running but cannot tell how far along it is; it shows no amount." },
      { channel: reading.decorationChannel, meaning: reading.decoration, decoration: true },
    ],
  };
}

/** How one loader shows its `value`, and the motion that is only style, for its {@link UiEncoding}s. */
interface LoaderReading {
  channel: string;
  meaning: string;
  decorationChannel: string;
  decoration: string;
}

/** Shared contract builder for a click-toggled button (`menu-toggle`, `bookmark`). */
function toggleButtonUi(colorRoles: string[], aspectRatio: number, exampleChecked: boolean, props: JsonSchemaDocument = { type: "object", properties: {}, additionalProperties: false }): Omit<UiDescriptor, "contentHash"> {
  return {
    implements: "toggle-button",
    contract: {
      props,
      state: [{ name: "checked", schema: { type: "boolean" }, event: "change", description: "Whether the toggle is active." }],
      events: [
        {
          name: "change",
          payload: { type: "object", properties: { checked: { type: "boolean" } }, required: ["checked"] },
          description: "The user toggled it; `checked` is the value asked for.",
        },
      ],
      a11y: { role: "button", keyboard: { Space: "toggle", Enter: "toggle" }, labelFrom: "aria-label", reducedMotionAt: 1 },
      colorRoles,
      motion: false,
      sizing: { mode: "intrinsic", aspectRatio },
    },
    platforms: WEB,
    example: { checked: exampleChecked },
  };
}

/** Shared contract builder for a stateless action button (`send-button`, `download-button`, `button-hover-fill`). */
function actionButtonUi(
  colorRoles: string[],
  aspectRatio: number,
  props: JsonSchemaDocument,
  example: Record<string, JsonValue>,
  labelFrom: "prop" | "aria-label" = "prop",
): Omit<UiDescriptor, "contentHash"> {
  return {
    implements: "button",
    contract: {
      props,
      state: [],
      events: [{ name: "press", payload: { type: "object", properties: {}, additionalProperties: false }, description: "The user activated the button." }],
      a11y: { role: "button", keyboard: { Space: "activate", Enter: "activate" }, labelFrom, reducedMotionAt: 1 },
      colorRoles,
      motion: false,
      sizing: { mode: "intrinsic", aspectRatio },
    },
    platforms: WEB,
    example,
  };
}

/** Every catalog effect offered as a UI component, by id. */
export const UI_HINTS: Readonly<Record<string, EffectUiHint>> = {
  // ── Interaction ──────────────────────────────────────────────────────────
  "toggle-switch": {
    ui: {
      implements: "switch",
      contract: {
        props: { type: "object", properties: {}, additionalProperties: false },
        state: [{ name: "checked", schema: { type: "boolean" }, event: "change", description: "Whether the switch is on." }],
        events: [
          {
            name: "change",
            payload: { type: "object", properties: { checked: { type: "boolean" } }, required: ["checked"] },
            description: "The user flipped it; `checked` is the value asked for.",
          },
        ],
        a11y: { role: "switch", keyboard: { Space: "toggle", Enter: "toggle" }, labelFrom: "aria-label", reducedMotionAt: 1 },
        colorRoles: ["surface", "track-off", "track-on", "surface-raised"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 5 / 3 },
      },
      platforms: WEB,
      example: { checked: true },
    },
    bindings: {
      props: {},
      colors: { surface: "background", "track-off": "off", "track-on": "on", "surface-raised": "knob" },
      state: { checked: { interaction: "click" } },
    },
  },
  checkbox: {
    ui: {
      implements: "checkbox",
      contract: {
        props: {
          type: "object",
          properties: { label: { type: "string", description: "Label shown beside the checkbox; also its accessible name." } },
          additionalProperties: false,
        },
        state: [{ name: "checked", schema: { type: "boolean" }, event: "change", description: "Whether the checkbox is checked." }],
        events: [
          {
            name: "change",
            payload: { type: "object", properties: { checked: { type: "boolean" } }, required: ["checked"] },
            description: "The user toggled it; `checked` is the value asked for.",
          },
        ],
        a11y: { role: "checkbox", keyboard: { Space: "toggle", Enter: "toggle" }, labelFrom: "prop", reducedMotionAt: 1 },
        colorRoles: ["surface", "border", "accent", "accent-ink", "ink"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 320 / 120 },
      },
      platforms: WEB,
      example: { label: "Remember me", checked: true },
    },
    bindings: {
      props: { label: "label" },
      colors: { surface: "background", border: "border", accent: "accent", "accent-ink": "tick", ink: "ink" },
      state: { checked: { interaction: "click" } },
    },
  },
  "slider-scrub": {
    ui: {
      implements: "slider",
      contract: {
        props: {
          type: "object",
          properties: {
            label: { type: "string", description: "Slider label; also its accessible name." },
            min: { type: "integer", minimum: 0, description: "Minimum value (default 0)." },
            max: { type: "integer", minimum: 1, description: "Maximum value (default 400)." },
          },
          additionalProperties: false,
        },
        state: [{ name: "value", schema: { type: "integer", minimum: 0 }, event: "change", description: "Current slider value." }],
        events: [
          {
            name: "change",
            payload: { type: "object", properties: { value: { type: "number" } }, required: ["value"] },
            description: "The user scrubbed or stepped the slider; `value` is the requested number.",
          },
        ],
        a11y: {
          role: "slider",
          keyboard: { ArrowLeft: "decrement", ArrowDown: "decrement", ArrowRight: "increment", ArrowUp: "increment", Home: "min", End: "max" },
          labelFrom: "prop",
          reducedMotionAt: 1,
        },
        colorRoles: ["surface", "accent", "track-off", "ink"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 360 / 160 },
      },
      platforms: WEB,
      example: { label: "Volume", min: 0, max: 100, value: 65 },
    },
    bindings: {
      props: { label: "label", min: "min", max: "max" },
      colors: { surface: "background", accent: "accent", "track-off": "track", ink: "ink" },
      state: { value: { interaction: "scrub", control: "value", min: "min", max: "max", track: { x: SLIDER_TRACK.x, width: SLIDER_TRACK.w } } },
    },
  },
  "tooltip-pop": {
    ui: {
      implements: "tooltip",
      contract: {
        props: {
          type: "object",
          properties: { tip: { type: "string", description: "Tooltip text; also its accessible name." } },
          additionalProperties: false,
        },
        state: [{ name: "open", schema: { type: "boolean" }, event: "change", description: "Whether the tooltip is open." }],
        events: [
          {
            name: "change",
            payload: { type: "object", properties: { open: { type: "boolean" } }, required: ["open"] },
            description: "The user hovered, focused or dismissed the tooltip.",
          },
        ],
        a11y: { role: "tooltip", keyboard: { Escape: "close" }, labelFrom: "prop", reducedMotionAt: 1 },
        colorRoles: ["surface", "ink-muted", "accent", "surface-raised", "ink"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 320 / 180 },
      },
      platforms: WEB,
      example: { tip: "Saved to your library", open: true },
    },
    bindings: {
      props: { tip: "tip" },
      colors: { surface: "background", "ink-muted": "badge", accent: "accent", "surface-raised": "bubble", ink: "tipInk" },
      state: { open: { interaction: "hover" } },
    },
  },
  "toast-notification": {
    ui: {
      implements: "toast",
      contract: {
        props: {
          type: "object",
          properties: {
            title: { type: "string", description: "Toast heading." },
            message: { type: "string", description: "Toast body message." },
            duration: { type: "number", minimum: 1, maximum: 5, description: "Seconds on screen when triggered standalone." },
          },
          additionalProperties: false,
        },
        state: [{ name: "open", schema: { type: "boolean" }, event: "change", description: "Whether the toast is visible." }],
        events: [
          {
            name: "change",
            payload: { type: "object", properties: { open: { type: "boolean" } }, required: ["open"] },
            description: "The toast was dismissed or opened.",
          },
        ],
        a11y: { role: "status", keyboard: { Escape: "dismiss" }, labelFrom: "prop", reducedMotionAt: 0.2 },
        colorRoles: ["surface", "surface-raised", "accent", "ink"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 360 / 200 },
      },
      platforms: WEB,
      example: { title: "Key generated", message: "Ready for remote calls", open: true },
    },
    bindings: {
      props: { title: "title", message: "message", duration: "duration" },
      colors: { surface: "background", "surface-raised": "card", accent: "accent", ink: "ink" },
      // In by 340 ms, past its place and back by 540, its badge's tick drawn by 700: open rests there, before the timer runs down.
      state: { open: { interaction: "click", mode: "dismiss", openAt: 720 } },
    },
  },
  "copy-button": {
    ui: {
      implements: "copy-button",
      group: "paradigm",
      contract: {
        props: {
          type: "object",
          properties: {
            label: { type: "string", description: "Idle button label; also its accessible name." },
            doneText: { type: "string", description: "Confirmation label shown after copying." },
          },
          additionalProperties: false,
        },
        state: [],
        events: [{ name: "copy", payload: { type: "object", properties: {}, additionalProperties: false }, description: "The user activated the copy button." }],
        a11y: { role: "button", keyboard: { Space: "activate", Enter: "activate" }, labelFrom: "prop", reducedMotionAt: 1 },
        colorRoles: ["surface", "surface-raised", "success", "ink"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 240 / 100 },
      },
      platforms: WEB,
      example: { label: "Copy", doneText: "Copied!" },
    },
    bindings: {
      props: { label: "label", doneText: "doneText" },
      colors: { surface: "background", "surface-raised": "button", success: "success", ink: "ink" },
    },
  },
  "press-button": {
    ui: actionButtonUi(
      ["surface", "accent", "accent-ink", "overlay", "border"],
      320 / 140,
      { type: "object", properties: { label: { type: "string", description: "Button label; also its accessible name." } }, additionalProperties: false },
      { label: "Press me" },
    ),
    bindings: {
      props: { label: "label" },
      colors: { surface: "background", accent: "face", "accent-ink": "ink", overlay: "shadow", border: "inkColor" },
    },
  },
  "like-button": {
    ui: {
      ...toggleButtonUi(
        ["surface", "surface-raised", "border", "danger", "accent", "ink"],
        240 / 120,
        true,
        { type: "object", properties: { count: { type: "integer", minimum: 0, maximum: 99999, description: "Initial like count." } }, additionalProperties: false },
      ),
      example: { count: 42, checked: true },
    },
    bindings: {
      props: { count: "count" },
      colors: { surface: "background", "surface-raised": "chip", border: "outline", danger: "heart", accent: "accent", ink: "ink" },
      state: { checked: { interaction: "click" } },
    },
  },
  "menu-toggle": {
    ui: toggleButtonUi(["surface", "surface-raised", "accent", "ink", "accent-ink"], 1, false),
    bindings: {
      props: {},
      colors: { surface: "background", "surface-raised": "button", accent: "active", ink: "ink", "accent-ink": "activeInk" },
      state: { checked: { interaction: "click" } },
    },
  },
  bookmark: {
    ui: toggleButtonUi(["surface", "border", "accent"], 1, true),
    bindings: {
      props: {},
      colors: { surface: "background", border: "outline", accent: "fill" },
      state: { checked: { interaction: "click" } },
    },
  },
  "send-button": {
    ui: actionButtonUi(
      ["surface", "accent", "success", "accent-ink"],
      240 / 100,
      {
        type: "object",
        properties: {
          label: { type: "string", description: "Idle button label; also its accessible name." },
          doneText: { type: "string", description: "Confirmation label shown after sending." },
        },
        additionalProperties: false,
      },
      { label: "Send", doneText: "Sent" },
    ),
    bindings: {
      props: { label: "label", doneText: "doneText" },
      colors: { surface: "background", accent: "button", success: "success", "accent-ink": "ink" },
    },
  },
  "download-button": {
    ui: actionButtonUi(
      ["surface", "accent", "success", "accent-ink", "track-off", "track-on"],
      1,
      { type: "object", properties: {}, additionalProperties: false },
      {},
      "aria-label",
    ),
    bindings: {
      props: {},
      colors: { surface: "background", accent: "button", success: "success", "accent-ink": "ink", "track-off": "track", "track-on": "progress" },
    },
  },
  "link-hover": {
    ui: {
      implements: "link",
      contract: {
        props: {
          type: "object",
          properties: { label: { type: "string", description: "Link text; also its accessible name." } },
          additionalProperties: false,
        },
        state: [],
        events: [{ name: "press", payload: { type: "object", properties: {}, additionalProperties: false }, description: "The user activated the link." }],
        a11y: { role: "link", keyboard: { Enter: "activate" }, labelFrom: "prop", reducedMotionAt: 1 },
        colorRoles: ["surface", "ink", "accent"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 320 / 100 },
      },
      platforms: WEB,
      example: { label: "Read the docs" },
    },
    bindings: {
      props: { label: "text" },
      colors: { surface: "background", ink: "ink", accent: "hover" },
    },
  },
  "button-hover-fill": {
    ui: actionButtonUi(
      ["surface", "surface-raised", "accent"],
      320 / 120,
      { type: "object", properties: { label: { type: "string", description: "Button label; also its accessible name." } }, additionalProperties: false },
      { label: "Get started" },
    ),
    bindings: {
      props: { label: "label" },
      colors: { surface: "background", "surface-raised": "surface", accent: "accent" },
    },
  },

  // ── Loaders ──────────────────────────────────────────────────────────────
  "progress-bar": {
    ui: {
      implements: "progress",
      contract: {
        props: {
          type: "object",
          properties: {
            value: { type: "number", minimum: 0, maximum: 100, description: "Percent done." },
            label: { type: "string", description: "What is in progress; also its accessible name." },
          },
          required: ["value"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        // At rest the bar is full to its value; its loop fades it out after.
        a11y: { role: "progressbar", keyboard: {}, labelFrom: "prop", reducedMotionAt: 0.5 },
        colorRoles: ["accent", "track-off", "ink"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 260 / 64 },
      },
      platforms: WEB_SWIFT,
      swiftReady: true,
      example: { value: 68, label: "Uploading" },
    },
    bindings: { props: { value: "value", label: "label" }, colors: { accent: "accent", "track-off": "track", ink: "ink" } },
  },
  "progress-ring": {
    ui: {
      implements: "progress",
      contract: {
        props: {
          type: "object",
          properties: { value: { type: "number", minimum: 0, maximum: 100, description: "Percent done." } },
          required: ["value"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        a11y: { role: "progressbar", keyboard: {}, labelFrom: "aria-label", reducedMotionAt: 1 },
        colorRoles: ["accent", "track-off", "ink"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 1 },
      },
      platforms: WEB_SWIFT,
      swiftReady: true,
      example: { value: 72 },
    },
    bindings: { props: { value: "value" }, colors: { accent: "accent", "track-off": "track", ink: "text" } },
  },
  "xp-bar": {
    ui: {
      implements: "progress",
      contract: {
        props: {
          type: "object",
          properties: {
            value: { type: "number", minimum: 0, maximum: 100, description: "Percent of the way to the next level." },
            label: { type: "string", description: "What is being earned; also its accessible name." },
            level: { type: "integer", minimum: 1, maximum: 998, description: "The current level, shown in the chip." },
          },
          required: ["value"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        // It rests on the bar filled to its value.
        a11y: { role: "progressbar", keyboard: {}, labelFrom: "prop", reducedMotionAt: 1 },
        colorRoles: ["accent", "track-off", "surface", "ink"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 320 / 76 },
      },
      platforms: WEB_SWIFT,
      swiftReady: true,
      example: { value: 80, label: "Experience", level: 7 },
    },
    bindings: { props: { value: "value", label: "label", level: "level" }, colors: { accent: "bar", "track-off": "track", surface: "panel", ink: "ink" } },
  },
  "step-progress": {
    ui: {
      implements: "stepper",
      group: "paradigm",
      contract: {
        props: {
          type: "object",
          properties: {
            steps: { type: "array", minItems: 1, maxItems: 4, items: { type: "string" }, description: "Ordered step labels (1 to 4)." },
            current: { type: "integer", minimum: 0, maximum: 4, description: "Number of completed steps (0–4)." },
          },
          required: ["steps"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        a11y: { role: "progressbar", keyboard: {}, labelFrom: "content", reducedMotionAt: 0.65 },
        colorRoles: ["accent", "track-off", "surface", "ink"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 300 / 96 },
      },
      platforms: WEB_SWIFT,
      swiftReady: true,
      example: { steps: ["Cart", "Details", "Payment", "Done"], current: 3 },
      fallback: "progress",
      encodings: [
        { channel: "Filled circles and checks", field: "current", meaning: "Steps up to the current count are filled and checked." },
        { channel: "Step captions", field: "steps", meaning: "The name of each step in order." },
        { channel: "Sequential fill-in", meaning: "Each step and connector fills in turn; only where it stops shows the current step.", decoration: true },
      ],
    },
    bindings: {
      props: { steps: { control: "labels", join: " · " }, current: "current" },
      colors: { accent: "accent", "track-off": "track", surface: "card", ink: "ink" },
    },
    fallback: stepperAsProgress,
    check: (input, defaults) => {
      if (typeof input.current !== "number") return undefined;
      const steps = Array.isArray(input.steps) ? input.steps.length : String(defaults.labels ?? "").split("·").length;
      return input.current > steps ? `"step-progress"'s "current" is ${input.current}, but there are only ${steps} step(s); give at most ${steps}, or more "steps".` : undefined;
    },
  },
  "skeleton-shimmer": {
    ui: {
      implements: "skeleton",
      contract: {
        props: { type: "object", properties: {}, additionalProperties: false },
        state: [],
        events: [],
        a11y: { role: "status", keyboard: {}, labelFrom: "aria-label", reducedMotionAt: 0.5 },
        colorRoles: ["surface", "track-off", "surface-raised"],
        motion: true,
        sizing: { mode: "intrinsic", aspectRatio: 240 / 172 },
      },
      platforms: WEB_SWIFT,
      swiftReady: true,
      example: {},
    },
    bindings: { props: {}, colors: { surface: "card", "track-off": "bone", "surface-raised": "shine" } },
  },
  spinner: {
    ui: {
      implements: "spinner",
      contract: {
        props: { type: "object", properties: {}, additionalProperties: false },
        state: [],
        events: [],
        a11y: { role: "progressbar", keyboard: {}, labelFrom: "aria-label", reducedMotionAt: 0.5 },
        colorRoles: ["accent", "track-off"],
        motion: true,
        sizing: { mode: "intrinsic", aspectRatio: 1 },
      },
      platforms: WEB_SWIFT,
      swiftReady: true,
      example: {},
    },
    bindings: { props: {}, colors: { accent: "accent", "track-off": "track" } },
  },
  "liquid-loader": {
    ui: loaderUi(["accent", "track-off", "border"], 0.6, {
      channel: "Liquid level",
      meaning: "How far along the job is: empty at the bottom of the glass, full at the top.",
      decorationChannel: "Waves and bubbles",
      decoration: "The waves rolling across the surface and the rising bubbles are motion only; read the level where the surface settles.",
    }),
    bindings: { props: {}, colors: { accent: "uLiquid", "track-off": "uBack", border: "uGlass" }, progress: { control: "uProgress", animate: "uAnimate" } },
    fallback: loaderAsProgress,
  },
  "flame-loader": {
    ui: loaderUi(["track-off"], 0.65, {
      channel: "Burnt length",
      meaning: "How far along the job is: the bar burns from the left, and the leading edge is where it has got to.",
      decorationChannel: "Flames and sparks",
      decoration: "The flames' height, the glow and the flying sparks are motion only; read where the burning edge is.",
    }),
    bindings: { props: {}, colors: { "track-off": "uTrack" }, progress: { control: "uProgress", animate: "uAnimate" } },
    fallback: loaderAsProgress,
  },
  "generating-field": {
    ui: loaderUi(["accent", "accent-ink", "focus"], null, {
      channel: "Glowing front",
      meaning: "How far along the job is: the front sweeps across the card from one side to the other.",
      decorationChannel: "Brewing field",
      decoration: "The soft field's colours and motion behind the front are style only.",
    }),
    bindings: { props: {}, colors: { accent: "uColorA", "accent-ink": "uColorB", focus: "uColorC" }, progress: { control: "uProgress", animate: "uAnimate" } },
    fallback: loaderAsProgress,
  },
  "slop-vat": {
    ui: loaderUi(
      ["accent", "surface", "ink"],
      0.4,
      {
        channel: "Slop level",
        meaning: "How far along the job is: an empty vat at the start, full at the end.",
        decorationChannel: "Bubbles, lobes and drips",
        decoration: "The bubbling, the bobbing lobes and the nozzle dripping into the puddle are motion only; read the level of the slop.",
      },
      // A vector loader: Swift's FlairVectorEngine takes its typed data (`dataJson`) and maps `value` onto its level. The shader loaders
      // stay web-only, as nothing on the Swift side maps `value` onto their uProgress / uAnimate.
      WEB_SWIFT,
    ),
    bindings: { props: {}, colors: { accent: "slop", surface: "vat", ink: "inkColor" }, progress: { control: "level", animate: "animate" } },
    fallback: loaderAsProgress,
  },
  "launchpad-fueling": {
    ui: loaderUi(
      ["accent", "surface", "ink"],
      0.65,
      {
        channel: "Propellant level",
        meaning: "How far along the job is: an empty rocket tank at the start, full at the end.",
        decorationChannel: "Vapour, bubbles and gantry lights",
        decoration: "The venting cryogenic vapour, rising bubbles and blinking gantry lights are motion only; read the propellant level inside the tank.",
      },
      WEB_SWIFT,
    ),
    bindings: { props: {}, colors: { accent: "fuel", surface: "hull", ink: "ink" }, progress: { control: "level", animate: "animate" } },
    fallback: loaderAsProgress,
  },

  // ── UI ───────────────────────────────────────────────────────────────────
  "number-ticker": {
    ui: {
      implements: "number-ticker",
      group: "paradigm",
      contract: {
        props: {
          type: "object",
          properties: { value: { type: ["string", "number"], description: "Formatted value to roll up to (e.g. \"$12,480\", \"98.6%\", 1024)." } },
          required: ["value"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        a11y: { role: "status", keyboard: {}, labelFrom: "content", reducedMotionAt: 1 },
        colorRoles: ["ink"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 320 / 100 },
      },
      platforms: WEB_SWIFT,
      swiftReady: true,
      example: { value: "$12,480" },
      fallback: "badge",
      encodings: [
        { channel: "Digits", field: "value", meaning: "The formatted value shown once the odometer stops." },
        { channel: "Digit roll", meaning: "Each digit spins up like an odometer before settling; only the final reading is data.", decoration: true },
      ],
    },
    bindings: { props: { value: "value" }, colors: { ink: "ink" } },
    fallback: tickerAsBadge,
  },
  "animated-badge": {
    ui: {
      implements: "badge",
      contract: {
        props: {
          type: "object",
          properties: { label: { type: "string", description: "Badge text; also its accessible name." } },
          required: ["label"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        a11y: { role: "status", keyboard: {}, labelFrom: "prop", reducedMotionAt: 1 },
        colorRoles: ["accent", "focus", "accent-ink"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 160 / 64 },
      },
      platforms: WEB,
      example: { label: "New" },
    },
    bindings: { props: { label: "label" }, colors: { accent: "colorA", focus: "colorB", "accent-ink": "ink" } },
  },
  "ai-prompt-bar": {
    ui: {
      implements: "ai-prompt-bar",
      group: "paradigm",
      contract: {
        props: {
          type: "object",
          properties: {
            prompt: { type: "string", description: "Request text typed into the prompt field." },
            placeholder: { type: "string", description: "Hint shown before typing begins." },
            agent: { type: "string", description: "Agent chip label." },
            action: { type: "string", description: "Action chip label." },
          },
          required: ["prompt"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        a11y: { role: "region", keyboard: {}, labelFrom: "content", reducedMotionAt: 0.65 },
        colorRoles: ["surface", "surface-raised", "track-off", "ink", "ink-muted", "accent", "focus"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 400 / 160 },
      },
      platforms: WEB,
      example: { prompt: "Summarise this quarter's customer feedback", placeholder: "Ask a question…", agent: "Insights", action: "Search" },
      fallback: "badge",
      encodings: [
        { channel: "Typed request", field: "prompt", meaning: "The prompt submitted to the assistant." },
        { channel: "Placeholder", field: "placeholder", meaning: "The empty-field hint shown before typing begins." },
        { channel: "Agent chip", field: "agent", meaning: "Which agent handles the request." },
        { channel: "Action chip", field: "action", meaning: "The mode or tool the assistant runs." },
        { channel: "Border beams and shimmer", meaning: "The chasing beams, button ripple and shimmer are motion and style only.", decoration: true },
      ],
    },
    bindings: {
      props: { prompt: "prompt", placeholder: "placeholder", agent: "agent", action: "action" },
      colors: { surface: "background", "surface-raised": "panel", "track-off": "field", ink: "text", "ink-muted": "ink", accent: "accent", focus: "accent2" },
    },
    fallback: promptAsBadge,
  },
  "insight-cards": {
    ui: {
      implements: "insight-cards",
      group: "paradigm",
      contract: {
        props: {
          type: "object",
          properties: {
            heading: { type: "string", description: "Panel heading." },
            items: {
              type: "array",
              minItems: 1,
              maxItems: 3,
              items: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  source: { type: "string" },
                  body: { type: "string" },
                  flagged: { type: "boolean" },
                },
                required: ["title"],
                additionalProperties: false,
              },
              description: "One to three finding cards.",
            },
            more: { type: "integer", minimum: 0, maximum: 99, description: "Count shown in the +n overflow pill (0 hides it)." },
          },
          required: ["items"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        a11y: { role: "region", keyboard: {}, labelFrom: "content", reducedMotionAt: 0.85 },
        colorRoles: ["surface", "surface-raised", "ink", "accent", "danger"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 400 / 250 },
      },
      platforms: WEB,
      example: {
        heading: "AI Analysis",
        items: [
          { title: "Critical concerns", source: "Federal Decree-Law No. 42", body: "These laws have run into unexpected challenges during implementation.", flagged: true },
          { title: "Propose deregulation", source: "Federal Law on Mental Health", body: "Several regulations were found to be out of date." },
        ],
        more: 3,
      },
      fallback: "badge",
      encodings: [
        { channel: "Panel heading", field: "heading", meaning: "The title of the analysis panel." },
        { channel: "Card title", field: "items[].title", meaning: "Each finding's headline." },
        { channel: "Source link", field: "items[].source", meaning: "The document or source each finding cites." },
        { channel: "Summary text", field: "items[].body", meaning: "The finding's short explanation." },
        { channel: "Red highlight and border", field: "items[].flagged", meaning: "Marks the flagged finding that needs attention." },
        { channel: "Overflow pill", field: "more", meaning: "How many additional findings are collapsed." },
        { channel: "Skeleton shimmer and pulse", meaning: "The loading shimmer and pulsing border are motion only.", decoration: true },
      ],
    },
    bindings: {
      props: {
        heading: "heading",
        more: "more",
        items: {
          count: "count",
          flagged: "flagged",
          slots: {
            title: ["title1", "title2", "title3"],
            source: ["source1", "source2", "source3"],
            body: ["body1", "body2", "body3"],
          },
        },
      },
      colors: { surface: "background", "surface-raised": "panel", ink: "ink", accent: "accent", danger: "alert" },
    },
    fallback: insightsAsBadge,
  },

  // ── Data ─────────────────────────────────────────────────────────────────
  gauge: {
    ui: {
      implements: "gauge",
      group: "data-visual",
      contract: {
        props: {
          type: "object",
          properties: {
            value: { type: "number", minimum: 0, description: "The reading." },
            max: { type: "number", exclusiveMinimum: 0, description: "The scale's maximum (default 100)." },
            unit: { type: "string", description: 'Written after the reading, e.g. "%" or " km/h".' },
            label: { type: "string", description: "What it measures; also its accessible name." },
          },
          required: ["value"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        a11y: { role: "meter", keyboard: {}, labelFrom: "prop", reducedMotionAt: 1 },
        colorRoles: ["success", "warning", "danger", "accent", "surface", "ink"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 24 / 17 },
      },
      platforms: WEB_SWIFT,
      swiftReady: true,
      example: { value: 72, max: 100, unit: "%", label: "Performance" },
      fallback: "progress",
      encodings: [
        { channel: "Needle angle", field: "value", meaning: "How far the reading is along the scale: 0 on the left, the scale's maximum on the right." },
        { channel: "Number on the right", field: "max", meaning: "The scale's maximum (100 when not given)." },
        { channel: "Reading under the dial", field: "value", meaning: "The value written out, with its unit." },
        { channel: "Caption", field: "label", meaning: "What the gauge measures." },
        { channel: "Green, amber and red bands", meaning: "Fixed shares of the scale (amber from 60%, red from 85%), not limits from the data; a reading in the red is not a judgement unless the scale was chosen to make it one.", decoration: true },
        { channel: "Needle sweep and count-up", meaning: "The needle swings past the value and settles, and the reading counts up; only where they come to rest shows the value.", decoration: true },
      ],
    },
    bindings: {
      props: { value: "value", max: "max", unit: "unit", label: "label" },
      colors: { success: "low", warning: "mid", danger: "high", accent: "needleColor", surface: "hub", ink: "ink" },
    },
    fallback: gaugeAsProgress,
  },
  "kpi-tile": {
    ui: {
      implements: "kpi-tile",
      group: "data-visual",
      contract: {
        props: {
          type: "object",
          properties: {
            label: { type: "string", description: "Metric title." },
            value: { type: "number", minimum: 0, maximum: 1000000, description: "Headline figure." },
            decimals: { type: "integer", minimum: 0, maximum: 3, description: "Decimal places." },
            prefix: { type: "string", description: "Prefix before the figure, e.g. \"$\"." },
            suffix: { type: "string", description: "Suffix after the figure, e.g. \"k\" or \"%\"." },
            delta: { type: "number", minimum: -100, maximum: 100, description: "Percent change." },
            caption: { type: "string", description: "Comparison caption." },
            trend: { type: "array", minItems: 2, maxItems: 24, items: { type: "number" }, description: "Mini sparkline values." },
          },
          required: ["label", "value"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        a11y: { role: "figure", keyboard: {}, labelFrom: "content", reducedMotionAt: 1 },
        colorRoles: ["surface", "ink", "accent", "success", "danger"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 240 / 140 },
      },
      platforms: WEB_SWIFT,
      swiftReady: true,
      example: { label: "Monthly revenue", value: 48.2, decimals: 1, prefix: "$", suffix: "k", delta: 12.4, caption: "vs last month", trend: [3, 4, 3.5, 5, 4.8, 6, 7.2] },
      fallback: "badge",
      encodings: [
        { channel: "Metric title", field: "label", meaning: "What the KPI measures." },
        { channel: "Headline figure", field: "value", meaning: "The current value, formatted with prefix, decimals and suffix." },
        { channel: "Delta arrow and percent", field: "delta", meaning: "Direction and size of change; green when positive, red when negative." },
        { channel: "Comparison caption", field: "caption", meaning: "The period or baseline the delta compares against." },
        { channel: "Mini sparkline", field: "trend", meaning: "Recent values over time, scaled to the mini chart's height." },
        { channel: "Count-up and line draw", meaning: "The figure counting up and the line drawing in are entrance motion only.", decoration: true },
      ],
    },
    bindings: {
      props: { label: "label", value: "value", decimals: "decimals", prefix: "prefix", suffix: "suffix", delta: "delta", caption: "caption", trend: { control: "trend", join: "," } },
      colors: { surface: "card", ink: "ink", accent: "accent", success: "up", danger: "down" },
    },
    fallback: kpiAsBadge,
  },
  "stat-cards": {
    ui: {
      implements: "stat-cards",
      group: "data-visual",
      contract: {
        props: {
          type: "object",
          properties: {
            items: {
              type: "array",
              minItems: 1,
              maxItems: 6,
              items: {
                type: "object",
                properties: {
                  value: { type: "string" },
                  label: { type: "string" },
                },
                required: ["value", "label"],
                additionalProperties: false,
              },
              description: "One to six headline stats.",
            },
          },
          required: ["items"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        a11y: { role: "region", keyboard: {}, labelFrom: "content", reducedMotionAt: 0.85 },
        colorRoles: ["surface", "surface-raised", "accent", "ink"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 400 / 240 },
      },
      platforms: WEB,
      example: {
        items: [
          { value: "120+", label: "Jurisdictions" },
          { value: "4800", label: "Regulations tracked" },
          { value: "98%", label: "Accuracy" },
          { value: "15 min", label: "Alert time" },
        ],
      },
      fallback: "badge",
      encodings: [
        { channel: "Headline value", field: "items[].value", meaning: "Each card's metric, keeping any prefix or suffix." },
        { channel: "Card label", field: "items[].label", meaning: "What each card's metric represents." },
        { channel: "Card glow and top edge", meaning: "The accent sweep, ring flash and status dot are emphasis and motion only.", decoration: true },
      ],
    },
    bindings: {
      props: { items: { join: ",", fields: { value: "values", label: "labels" } } },
      colors: { surface: "background", "surface-raised": "card", accent: "accent", ink: "ink" },
    },
    fallback: statCardsAsBadge,
  },
  sparkline: {
    ui: {
      implements: "sparkline",
      group: "data-visual",
      contract: {
        props: {
          type: "object",
          properties: {
            values: { type: "array", minItems: 2, maxItems: 32, items: { type: "number" }, description: "Ordered series values." },
          },
          required: ["values"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        a11y: { role: "img", keyboard: {}, labelFrom: "content", reducedMotionAt: 0.7 },
        colorRoles: ["accent", "ink"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 120 / 32 },
      },
      platforms: WEB_SWIFT,
      swiftReady: true,
      example: { values: [4, 6, 5, 8, 7, 10, 9, 13] },
      fallback: "badge",
      encodings: [
        { channel: "Line height", field: "values", meaning: "Each point's vertical position from left to right, scaled between the series minimum and maximum." },
        { channel: "End readout", field: "values", meaning: "The latest value in the series." },
        { channel: "Area gradient and pulsing dot", meaning: "The gradient fill under the curve and the pulsing tip dot are emphasis only.", decoration: true },
      ],
    },
    bindings: {
      props: { values: { control: "values", join: "," } },
      colors: { accent: "accent", ink: "ink" },
    },
    fallback: sparklineAsBadge,
  },
  leaderboard: {
    ui: {
      implements: "leaderboard",
      group: "data-visual",
      contract: {
        props: {
          type: "object",
          properties: {
            items: {
              type: "array",
              minItems: 1,
              maxItems: 6,
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  score: { type: "number" },
                },
                required: ["name", "score"],
                additionalProperties: false,
              },
              description: "One to six ranked entries.",
            },
          },
          required: ["items"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        a11y: { role: "region", keyboard: {}, labelFrom: "content", reducedMotionAt: 0.85 },
        colorRoles: ["surface-raised", "ink", "accent"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 260 / 214 },
      },
      platforms: WEB_SWIFT,
      swiftReady: true,
      example: {
        items: [
          { name: "Ava Stone", score: 870 },
          { name: "Ben Ito", score: 980 },
          { name: "Cleo Park", score: 640 },
        ],
      },
      fallback: "badge",
      encodings: [
        { channel: "Row order and rank", field: "items[].score", meaning: "Rows are sorted highest score first, with rank 1 at the top." },
        { channel: "Entry name", field: "items[].name", meaning: "The participant's name and initials avatar." },
        { channel: "Score readout", field: "items[].score", meaning: "Each participant's numeric score." },
        { channel: "Winner crown and ring", meaning: "The gold highlight and pulsing ring mark first place; avatar colours are categorical.", decoration: true },
      ],
    },
    bindings: {
      props: { items: { join: ",", fields: { name: "names", score: "scores" } } },
      colors: { "surface-raised": "card", ink: "ink", accent: "accent" },
    },
    fallback: leaderboardAsBadge,
  },
  "code-diff": {
    ui: {
      implements: "code-diff",
      group: "paradigm",
      contract: {
        props: {
          type: "object",
          properties: {
            filename: { type: "string", description: "File path shown in the editor header." },
            status: { type: "string", description: "Patch status pill label." },
            startLine: { type: "integer", minimum: 1, maximum: 9999, description: "First line number in the gutter." },
            contextBefore: { type: "array", maxItems: 8, items: { type: "string" }, description: "Unchanged lines before the edit." },
            before: { type: "array", maxItems: 8, items: { type: "string" }, description: "Removed (-) lines." },
            after: { type: "array", maxItems: 8, items: { type: "string" }, description: "Added (+) lines." },
            contextAfter: { type: "array", maxItems: 8, items: { type: "string" }, description: "Unchanged lines after the edit." },
          },
          required: ["before", "after"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        a11y: { role: "region", keyboard: {}, labelFrom: "content", reducedMotionAt: 1 },
        colorRoles: ["surface", "surface-raised", "ink", "ink-muted", "accent", "warning", "danger", "success"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 480 / 280 },
      },
      platforms: WEB,
      example: {
        filename: "src/api/fetchUser.ts",
        status: "Applied",
        startLine: 14,
        contextBefore: ["// Load user profile", "const url = `/api/users/${id}`;"],
        before: ["const res = await fetch(url);", "return res.json();"],
        after: ["const res = await fetch(url, { signal });", "if (!res.ok) throw new Error(res.statusText);", "return (await res.json()) as User;"],
        contextAfter: ["// Cache result for 60s"],
      },
      fallback: "badge",
      encodings: [
        { channel: "Header filename", field: "filename", meaning: "The file being patched." },
        { channel: "Status pill", field: "status", meaning: "The patch status shown in the header." },
        { channel: "Line numbers", field: "startLine", meaning: "Starting line number in the gutter." },
        { channel: "Context lines before", field: "contextBefore", meaning: "Unchanged lines preceding the edit." },
        { channel: "Removed lines (-)", field: "before", meaning: "Deleted lines highlighted in red and struck through." },
        { channel: "Added lines (+)", field: "after", meaning: "Replacement lines highlighted in green and revealed." },
        { channel: "Context lines after", field: "contextAfter", meaning: "Unchanged lines following the edit." },
        { channel: "Window chrome, syntax colours, caret and applied flash", meaning: "Traffic-light dots, token colours, scanning caret and status flash are visual styling and motion only.", decoration: true },
      ],
    },
    bindings: {
      props: {
        filename: "filename",
        status: "status",
        startLine: "startLine",
        contextBefore: { control: "contextBefore", join: "\n" },
        before: { control: "before", join: "\n" },
        after: { control: "after", join: "\n" },
        contextAfter: { control: "contextAfter", join: "\n" },
      },
      colors: {
        surface: "background",
        "surface-raised": "panel",
        ink: "ink",
        "ink-muted": "muted",
        accent: "accent",
        warning: "stringColor",
        danger: "removed",
        success: "added",
      },
    },
    fallback: codeDiffAsBadge,
  },
  "code-block": {
    ui: {
      implements: "code-block",
      group: "paradigm",
      contract: {
        props: {
          type: "object",
          properties: {
            filename: { type: "string", description: "Optional file or terminal title." },
            language: { type: "string", description: "Language badge label." },
            lines: { type: "array", minItems: 1, maxItems: 8, items: { type: "string" }, description: "Code lines to display." },
            startLine: { type: "integer", minimum: 1, maximum: 9999, description: "First line number in the gutter." },
            highlightLine: { type: "integer", minimum: 0, maximum: 8, description: "1-based line to spotlight after reveal (0 = off)." },
            copiedLabel: { type: "string", description: "Confirmation label shown on the copy pill." },
          },
          required: ["lines"],
          additionalProperties: false,
        },
        state: [],
        events: [],
        a11y: { role: "region", keyboard: {}, labelFrom: "content", reducedMotionAt: 1 },
        colorRoles: ["surface", "surface-raised", "ink", "ink-muted", "accent", "warning", "success"],
        motion: false,
        sizing: { mode: "intrinsic", aspectRatio: 460 / 250 },
      },
      platforms: WEB,
      example: {
        filename: "src/client.ts",
        language: "TypeScript",
        lines: [
          'import { mountEffect } from "@pixerate/flair/embed";',
          "// Mount a glowing background",
          'const target = document.getElementById("hero");',
          'mountEffect(target, "aurora", { preset: "Northern" });',
        ],
        startLine: 1,
        highlightLine: 4,
        copiedLabel: "Copied!",
      },
      fallback: "badge",
      encodings: [
        { channel: "Header filename", field: "filename", meaning: "Optional file or terminal title." },
        { channel: "Language badge", field: "language", meaning: "The language shown in the header chip." },
        { channel: "Code lines", field: "lines", meaning: "The syntax-tinted lines revealed in order." },
        { channel: "Line numbers", field: "startLine", meaning: "Starting line number in the gutter." },
        { channel: "Active-line spotlight", field: "highlightLine", meaning: "Optional 1-based line index highlighted after reveal (0 disables)." },
        { channel: "Copy confirmation", field: "copiedLabel", meaning: "Confirmation label shown when the copy pill activates." },
        { channel: "Syntax colours and reveal motion", meaning: "Token tinting and line-by-line sweep are visual styling and motion only.", decoration: true },
      ],
    },
    bindings: {
      props: {
        filename: "filename",
        language: "language",
        lines: { control: "code", join: "\n" },
        startLine: "startLine",
        highlightLine: "highlightLine",
        copiedLabel: "copiedLabel",
      },
      colors: {
        surface: "background",
        "surface-raised": "panel",
        ink: "ink",
        "ink-muted": "muted",
        accent: "accent",
        warning: "stringColor",
        success: "success",
      },
    },
    fallback: codeBlockAsBadge,
    check: (input, defaults) => {
      if (typeof input.highlightLine !== "number" || input.highlightLine <= 0) return undefined;
      const count = Array.isArray(input.lines) ? input.lines.length : String(defaults.code ?? "").split(/\r?\n/).length;
      return input.highlightLine > count
        ? `"code-block"'s "highlightLine" is ${input.highlightLine}, but there are only ${count} line(s); give at most ${count} (or 0 to turn spotlight off), or more "lines".`
        : undefined;
    },
  },
};

/** The UI component types catalog effects implement (their `ui.implements`), sorted: what a `ui` query filter takes. */
export function uiComponentTypes(): string[] {
  return [...new Set(Object.values(UI_HINTS).map((h) => h.ui.implements))].sort();
}

/**
 * Why `ui` is not a filter a catalog query takes (`true`, `false`, or a type
 * from {@link uiComponentTypes}), as a sentence listing the types, or
 * undefined when it is. `name` is what the filter is called where it was given.
 */
export function uiFilterIssue(ui: unknown, name = "ui"): string | undefined {
  if (ui === undefined || typeof ui === "boolean") return undefined;
  const types = uiComponentTypes();
  if (typeof ui === "string" && types.includes(ui)) return undefined;
  return `${name} takes true (every UI component), false (no UI) or a component type an effect implements: ${types.join(", ")}; not ${JSON.stringify(ui)}.`;
}

/** The UI hint for a catalog effect id, if it has one. */
export function uiHint(id: string): EffectUiHint | undefined {
  return Object.hasOwn(UI_HINTS, id) ? UI_HINTS[id] : undefined;
}

/** The control names referenced by one prop binding. */
export function propControlsOf(binding: UiPropBinding): string[] {
  if (typeof binding === "string") return [binding];
  if ("control" in binding) return [binding.control];
  if ("fields" in binding) return Object.values(binding.fields);
  return [...(binding.count ? [binding.count] : []), ...(binding.flagged ? [binding.flagged] : []), ...Object.values(binding.slots).flat()];
}

/** Every control name referenced anywhere in `bindings`. */
export function boundControlsOf(bindings: UiBindings): string[] {
  const names = new Set<string>();
  for (const b of Object.values(bindings.props)) for (const name of propControlsOf(b)) names.add(name);
  for (const name of Object.values(bindings.colors)) names.add(name);
  for (const s of Object.values(bindings.state ?? {})) {
    if (s.interaction === "scrub") {
      names.add(s.control);
      if (s.min) names.add(s.min);
      if (s.max) names.add(s.max);
    }
  }
  if (bindings.progress) {
    names.add(bindings.progress.control);
    if (bindings.progress.animate) names.add(bindings.progress.animate);
  }
  return [...names];
}

/**
 * The UI hint that applies to `effect`: a vector or shader effect with a
 * hinted id whose controls are still the ones its bindings name (an edited
 * copy may have lost some). Undefined otherwise.
 */
export function effectUi(effect: EffectDefinition, controls?: readonly ControlDef[]): EffectUiHint | undefined {
  if (effect.kind !== "vector" && effect.kind !== "shader") return undefined;
  const hint = uiHint(effect.id);
  if (!hint) return undefined;
  const byName = new Map((controls ?? (effect.kind === "shader" ? parseControls(effect.source) : vectorEffectControls(effect))).map((c) => [c.name, c]));
  const { props, colors, state, progress } = hint.bindings;
  if (!Object.values(props).every((b) => propControlsOf(b).every((name) => byName.has(name)))) return undefined;
  if (!Object.values(colors).every((name) => byName.get(name)?.color)) return undefined;
  if (state) {
    for (const s of Object.values(state)) {
      if (s.interaction === "click" && (effect.kind !== "vector" || effect.trigger !== "click")) return undefined;
      if (s.interaction === "hover" && (effect.kind !== "vector" || effect.trigger !== "hover")) return undefined;
      if (s.interaction === "scrub") {
        if (!byName.has(s.control)) return undefined;
        if (s.min && !byName.has(s.min)) return undefined;
        if (s.max && !byName.has(s.max)) return undefined;
      }
    }
  }
  if (progress) {
    const level = byName.get(progress.control);
    if (!level || (level.type !== "float" && level.type !== "int")) return undefined;
    if (progress.animate !== undefined && byName.get(progress.animate)?.type !== "bool") return undefined;
  }
  return hint;
}

/** The value a loader's progress binding shows, as control values: `null` runs its own loop. */
function progressValues(effect: EffectDefinition, binding: UiProgressBinding, value: number | null): Record<string, ControlValue> {
  const controls = effect.kind === "shader" ? parseControls(effect.source) : effect.kind === "vector" ? vectorEffectControls(effect) : [];
  const level = controls.find((c) => c.name === binding.control);
  if (value === null) return binding.animate ? { [binding.animate]: true } : {};
  const min = level?.min ?? 0;
  const max = level?.max ?? 1;
  return { [binding.control]: min + (max - min) * value, ...(binding.animate && { [binding.animate]: false }) };
}

/** A component's typed input, split: control values from its props, and its controlled state. */
export interface UiInput {
  values: Record<string, ControlValue>;
  state: Record<string, JsonValue>;
}

const typeOf = (v: unknown) => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);

/** Why `value` does not fit `schema` (the subset the hints use), or undefined when it does. */
function misfit(value: unknown, schema: JsonSchemaDocument | undefined, path = ""): string | undefined {
  if (!schema) return undefined;
  const at = (msg: string) => (path ? `${path} ${msg}` : msg);
  const type = schema.type;
  if (Array.isArray(type)) {
    const fits = type.some((t) => misfit(value, { ...schema, type: t }, path) === undefined);
    if (fits) return undefined;
    if (!type.some((t) => (t === "integer" || t === "number" ? typeof value === "number" : typeOf(value) === t))) {
      return at(`must be ${type.map((t) => (t === "null" ? "null" : t === "integer" ? "an integer" : `a ${String(t)}`)).join(" or ")}, not ${JSON.stringify(value)}`);
    }
    return misfit(value, { ...schema, type: typeOf(value) === "number" ? (type.includes("integer") ? "integer" : "number") : typeOf(value) }, path);
  }
  const wrong =
    type === "integer" ? !Number.isInteger(value) : type === "number" ? typeof value !== "number" || !Number.isFinite(value) : typeof type === "string" && typeOf(value) !== type;
  if (wrong) return at(`must be ${type === "integer" ? "an integer" : `a ${String(type)}`}, not ${JSON.stringify(value)}`);
  if (Array.isArray(schema.enum) && !schema.enum.includes(value as JsonValue)) {
    return at(`must be one of ${schema.enum.map((v) => JSON.stringify(v)).join(", ")}, not ${JSON.stringify(value)}`);
  }
  if (typeof value === "number") {
    if (typeof schema.minimum === "number" && value < schema.minimum) return at(`must be at least ${schema.minimum}, not ${value}`);
    if (typeof schema.maximum === "number" && value > schema.maximum) return at(`must be at most ${schema.maximum}, not ${value}`);
    if (typeof schema.exclusiveMinimum === "number" && value <= schema.exclusiveMinimum) return at(`must be more than ${schema.exclusiveMinimum}, not ${value}`);
  }
  if (typeof value === "string") {
    if (typeof schema.minLength === "number" && value.length < schema.minLength) return at(`must have at least ${schema.minLength} character(s)`);
    if (typeof schema.maxLength === "number" && value.length > schema.maxLength) return at(`must have at most ${schema.maxLength} character(s)`);
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === "number" && value.length < schema.minItems) return at(`must have at least ${schema.minItems} item(s), not ${value.length}`);
    if (typeof schema.maxItems === "number" && value.length > schema.maxItems) return at(`must have at most ${schema.maxItems} item(s), not ${value.length}`);
    const itemSchema = schema.items && typeof schema.items === "object" && !Array.isArray(schema.items) ? (schema.items as JsonSchemaDocument) : undefined;
    if (itemSchema) {
      for (let i = 0; i < value.length; i++) {
        const err = misfit(value[i], itemSchema, `${path}[${i}]`);
        if (err) return err;
      }
    }
  }
  if (type === "object" && value && typeof value === "object" && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;
    const required = Array.isArray(schema.required) ? (schema.required as string[]) : [];
    for (const req of required) {
      if (!Object.hasOwn(obj, req) || obj[req] === undefined) return at(`is missing required property "${req}"`);
    }
    const props = schema.properties && typeof schema.properties === "object" && !Array.isArray(schema.properties) ? (schema.properties as Record<string, JsonSchemaDocument>) : undefined;
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined) continue;
      if (props && Object.hasOwn(props, k)) {
        const err = misfit(v, props[k], path ? `${path}.${k}` : `.${k}`);
        if (err) return err;
      } else if (schema.additionalProperties === false) {
        return at(`has unknown property "${k}"`);
      }
    }
  }
  return undefined;
}

/**
 * Items joined into one delimited text control. The effect splits that text
 * on the delimiter (without its spaces: " · " splits on "·"), so an item that
 * contains it would come apart: refused with a sentence naming where, rather
 * than changed. `where(i)` names item `i` (`items[1].value`).
 */
function joinItems(effectId: string, items: readonly unknown[], join: string, control: string, where: (i: number) => string): string {
  const mark = join.trim() || join;
  const texts = items.map((item) => String(item ?? ""));
  const bad = mark ? texts.findIndex((t) => t.includes(mark)) : -1;
  if (bad >= 0) {
    throw new Error(
      `"${effectId}"'s ${where(bad)} is ${JSON.stringify(texts[bad])}, which contains ${JSON.stringify(mark)}: that character separates the items of its "${control}" control, so it cannot be in one; write it without ${JSON.stringify(mark)}${mark === "," ? ' (like "4800" or "4.8k" for "4,800")' : ""}.`,
    );
  }
  return texts.join(join);
}

/** The effect's control defaults, by name. */
function controlDefaults(controls: readonly Pick<ControlDef, "name" | "default">[]): Record<string, ControlValue> {
  return Object.fromEntries(controls.map((c) => [c.name, c.default]));
}

/**
 * Why a scrubbed value does not fit its range (`min` must be below `max`, and
 * the value between them), as a sentence, or undefined when it does.
 */
export function scrubRangeIssue(effectId: string, name: string, value: number | undefined, min: number, max: number): string | undefined {
  if (!(min < max)) return `"${effectId}"'s "min" (${min}) must be less than its "max" (${max}).`;
  if (value !== undefined && (value < min || value > max)) return `"${effectId}"'s "${name}" is ${value}, outside its range; give a number from ${min} to ${max} (its "min" and "max").`;
  return undefined;
}

/**
 * A component's typed input as control values: each prop fills the control(s)
 * its binding names (a loader's `value`, 0–1 or `null`, through its
 * progress binding), and controlled state (`checked`, `open`, `value`) comes back apart.
 * Props left out keep the effect's own values. Throws a sentence naming what
 * does not fit (an unknown prop, a wrong type, a value out of range) and
 * what the effect takes.
 *
 * ```ts
 * const gauge = getEffect("gauge")!;
 * const { values } = uiValues(gauge, { value: 88, max: 160, unit: " km/h", label: "Speed" });
 * renderVectorEffect(gauge, values);
 * ```
 */
export function uiValues(effect: EffectDefinition, input: Readonly<Record<string, unknown>>): UiInput {
  const hint = effectUi(effect);
  if (!hint) throw new Error(`"${effect.id}" is not offered as a UI component, so it takes no typed data; give it control values instead (UI_HINTS lists the effects that are).`);
  const props = (hint.ui.contract?.props?.properties ?? {}) as Record<string, JsonSchemaDocument>;
  const stateFields = hint.ui.contract?.state ?? [];
  const controls = effect.kind === "shader" ? parseControls(effect.source) : effect.kind === "vector" ? vectorEffectControls(effect) : [];
  const controlType = new Map(controls.map((c) => [c.name, c.type]));
  const out: UiInput = { values: {}, state: {} };
  for (const [name, value] of Object.entries(input)) {
    if (value === undefined) continue;
    const field = stateFields.find((s) => s.name === name);
    if (!field && !Object.hasOwn(props, name)) {
      const takes = [...Object.keys(props), ...stateFields.map((s) => s.name)].map((t) => `"${t}"`);
      throw new Error(`"${effect.id}" (${hint.ui.implements}) has no prop "${name}"; it takes ${takes.join(", ") || "nothing"}.`);
    }
    const why = misfit(value, field ? field.schema : props[name]);
    if (why) throw new Error(`"${effect.id}"'s "${name}" ${why}.`);
    if (field) {
      out.state[name] = value as JsonValue;
      const stateBinding = hint.bindings.state?.[name];
      if (stateBinding?.interaction === "scrub") out.values[stateBinding.control] = value as ControlValue;
    } else if (name === "value" && hint.bindings.progress) {
      Object.assign(out.values, progressValues(effect, hint.bindings.progress, value as number | null));
    } else {
      const binding = hint.bindings.props[name]!;
      if (typeof binding === "string") {
        out.values[binding] = (controlType.get(binding) === "text" && typeof value === "number" ? String(value) : value) as ControlValue;
      } else if ("control" in binding) {
        out.values[binding.control] = joinItems(effect.id, value as unknown[], binding.join, binding.control, (i) => `${name}[${i}]`);
      } else if ("fields" in binding) {
        const arr = value as Record<string, unknown>[];
        for (const [fieldKey, controlName] of Object.entries(binding.fields)) {
          out.values[controlName] = joinItems(
            effect.id,
            arr.map((item) => item[fieldKey]),
            binding.join,
            controlName,
            (i) => `${name}[${i}].${fieldKey}`,
          );
        }
      } else {
        const arr = value as Record<string, unknown>[];
        if (binding.count) out.values[binding.count] = arr.length;
        if (binding.flagged) {
          const flagged = arr.flatMap((item, i) => (item.flagged === true ? [i] : []));
          if (flagged.length > 1) {
            throw new Error(`"${effect.id}"'s "${name}" flags ${flagged.length} items (${flagged.map((i) => `${name}[${i}]`).join(", ")}), but it can mark only one; set "flagged": true on at most one item.`);
          }
          out.values[binding.flagged] = flagged.length ? flagged[0]! + 1 : 0;
        }
        // Every slot is written: a field an item leaves out (and every slot past the last item) is blank, not the effect's demo copy.
        for (const [fieldKey, slotControls] of Object.entries(binding.slots)) {
          for (let i = 0; i < slotControls.length; i++) {
            const field = i < arr.length ? arr[i]![fieldKey] : undefined;
            out.values[slotControls[i]!] = field === undefined || field === null ? "" : String(field);
          }
        }
      }
    }
  }
  const defaults = controlDefaults(controls);
  for (const [name, binding] of Object.entries(hint.bindings.state ?? {})) {
    if (binding.interaction !== "scrub") continue;
    const at = (prop: string | undefined, fallback: number) => {
      const v = prop === undefined ? undefined : (out.values[prop] ?? defaults[prop]);
      return typeof v === "number" ? v : fallback;
    };
    const given = input[name];
    const why = scrubRangeIssue(effect.id, name, typeof given === "number" ? given : undefined, at(binding.min, 0), at(binding.max, 1));
    if (why) throw new Error(why);
  }
  const why = hint.check?.(input, defaults);
  if (why) throw new Error(why);
  return out;
}

/**
 * A component's typed data as its fallback type (`ui.fallback`), for where
 * the effect can't run: no script, WebGL or motion, or a host without Flair.
 * A loader whose `value` is `null` (it cannot tell how far along the job is)
 * gives the baseline `spinner` rather than `progress`.
 * Undefined when the effect has no fallback. Throws, as {@link uiValues}
 * does, when the data does not fit the contract.
 *
 * ```ts
 * uiFallback(getEffect("gauge")!, { value: 88, max: 160, unit: " km/h", label: "Speed" });
 * // { implements: "progress", props: { value: 55, label: "Speed: 88 km/h" } }
 * ```
 */
export function uiFallback(effect: EffectDefinition, input: Readonly<Record<string, unknown>>): UiFallback | undefined {
  uiValues(effect, input);
  const hint = effectUi(effect);
  if (!hint?.ui.fallback || !hint.fallback) return undefined;
  const props = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) as Record<string, JsonValue>;
  return hint.fallback(props);
}

// ---------------------------------------------------------------------------
// Content hashes
// ---------------------------------------------------------------------------

/** UTF-8 bytes of `text`, without relying on `TextEncoder` (absent in JavaScriptCore). */
function utf8Bytes(text: string): Uint8Array | number[] {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(text);
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let c = text.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
      const lo = text.charCodeAt(++i);
      c = 0x10000 + ((c - 0xd800) << 10) + (lo - 0xdc00);
      out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  return out;
}

/** FNV-1a, 64 bits, as 16 hex digits: small, synchronous and the same everywhere. */
function fnv1a64(text: string): string {
  // Four 16-bit limbs, so it needs neither BigInt nor a library.
  let h0 = 0x2325;
  let h1 = 0x8422;
  let h2 = 0x9ce4;
  let h3 = 0xcbf2;
  for (const b of utf8Bytes(text)) {
    h0 ^= b;
    // × the FNV prime, 2^40 + 0x1b3.
    const t0 = h0 * 0x1b3;
    let t1 = h1 * 0x1b3;
    let t2 = h2 * 0x1b3 + (h0 << 8);
    let t3 = h3 * 0x1b3 + (h1 << 8);
    t1 += t0 >>> 16;
    t2 += t1 >>> 16;
    t3 += t2 >>> 16;
    h0 = t0 & 0xffff;
    h1 = t1 & 0xffff;
    h2 = t2 & 0xffff;
    h3 = t3 & 0xffff;
  }
  return [h3, h2, h1, h0].map((h) => h.toString(16).padStart(4, "0")).join("");
}

/** JSON with object keys sorted, so the same data always gives the same text. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

/**
 * A described effect's content hash (`ui.contentHash`): FNV-1a 64 (16 hex
 * digits) of its descriptor and bindings, its controls, presets and timing,
 * what it draws at its defaults and at its descriptor's example, and that
 * example's fallback. It
 * changes when any of those do, and is the same in every build.
 */
export function uiContentHash(effect: EffectDefinition, hint: EffectUiHint, controls: readonly ControlDef[]): string {
  const drawn = effect.kind === "vector" ? [renderVectorEffect(effect, {}), renderVectorEffect(effect, uiValues(effect, hint.ui.example ?? {}).values)] : effect.kind === "shader" ? [effect.source, uiValues(effect, hint.ui.example ?? {}).values] : [];
  return fnv1a64(
    canonical({
      id: effect.id,
      ui: hint.ui,
      bindings: hint.bindings,
      controls,
      presets: effect.presets ?? [],
      ...(effect.kind === "vector" && { hold: effect.hold ?? null, trigger: effect.trigger ?? null }),
      drawn,
      ...(hint.fallback && { fallback: hint.fallback(hint.ui.example ?? {}) }),
    }),
  );
}

/** The descriptor `effect` is offered with, its content hash worked out, and its bindings; undefined when it is not UI. */
export function uiDescription(effect: EffectDefinition, controls: readonly ControlDef[]): { ui: UiDescriptor; bindings: UiBindings } | undefined {
  const hint = effectUi(effect, controls);
  return hint && { ui: { ...hint.ui, contentHash: uiContentHash(effect, hint, controls) }, bindings: hint.bindings };
}
