/**
 * The catalog's plans and descriptions for the effects contract: what an effect
 * is, its controls and its presets, as `@pixerate/editor/effects` describes them.
 *
 * Kept apart from `effects.ts`, and importing only types from the editor, so
 * Node-only code (`src/export/metal-document.ts`, and through it `/node`) can use
 * them without loading `@pixerate/editor`, an optional peer.
 */

import type { EffectDescription, EffectInputSpec, EffectPreset, EffectProvider, EffectProviderCapabilities, EffectSearchOptions, EffectSummary, EffectUse, EffectValues } from "@pixerate/editor/effects";
import { cameraMoveControls, getCameraMove } from "../catalog/camera.js";
import { getTextTreatment, textTreatmentControls } from "../catalog/treatment.js";
import { getTimingEffect, timingControls } from "../catalog/timing.js";
import { boundControlsOf, type EffectMeta, type UiBindings, type UiDescriptor } from "../catalog/lazy.js";
import type { PrimitiveDescriptor, PrimitiveParam } from "../motion/types.js";
import { BACKGROUND_OPACITY_CONTROL } from "../shader/background.js";
import { checkControlValue, rgbToHex, type ControlDef, type ControlValue } from "../shader/controls.js";
import { controlsSchema, JSON_SCHEMA_DIALECT, type JsonSchema } from "../shader/schema.js";

/** The provider's id, saved next to effect ids. */
export const FLAIR_PROVIDER_ID = "flair";

/**
 * How an effect paints, as `flairEffects()` gives it on summaries and descriptions (`paint`), for
 * an editor that brushes with effects. Only effects that make good paint have one: with the
 * provider's `paintHints` capability, an effect without one is not meant as paint.
 * - `map`: `path` (the effect draws along the stroke, given its centreline as the path control
 *   `pathControlsOf` names), `stroke` (rendered into a strip bent along the stroke) or `canvas`
 *   (fixed to the canvas; strokes uncover it).
 * - `colors`: up to two colour controls the brush's main and second colours fill, main first.
 * - `values`: values to apply over the defaults when painting (contract values: colours as hex).
 * - `live`: whether a stroke keeps playing the effect.
 * - `repeat`: for `stroke`, past the end of the strip (`repeat`, `mirror` or `clamp`).
 * - `size`: a suggested brush width (px), when it has one.
 */
export interface EffectPaint {
  map: "path" | "stroke" | "canvas";
  colors: readonly string[];
  values: EffectValues;
  live: boolean;
  repeat?: "repeat" | "mirror" | "clamp";
  size?: number;
}

/**
 * How an effect works as a UI component, as `flairEffects()` gives it on summaries and
 * descriptions: `ui` is `@pixerate/schemas`' `UiDescriptor` (what it implements, its contract,
 * platforms, an example and a `contentHash` that changes when its output does), and `uiBindings`
 * says which of its controls the contract's props, colour roles and state drive. Only effects
 * that work as components have them: with the provider's `uiHints` capability, an effect without
 * `ui` is not meant as UI.
 */
export interface EffectUiFields {
  ui?: UiDescriptor;
  uiBindings?: UiBindings;
}

/** Loopability metadata exposed at the top level of Flair summaries and descriptions (in seconds). */
export interface EffectLoopFields {
  /** Whether the effect loops seamlessly at its default/paint values without needing a temporal crossfade. */
  loopable: boolean;
  /** Seconds of one seamless loop when `loopable` is true. */
  loopDuration?: number;
}

/** A Flair summary: the contract's, with its paint hint, loopability metadata, and UI descriptor when it has them. */
export type FlairEffectSummary = EffectSummary & { paint?: EffectPaint } & EffectLoopFields & EffectUiFields;

/** A Flair description: the contract's, with its paint hint, loopability metadata, and UI descriptor when it has them. */
export type FlairEffectDescription = EffectDescription & { paint?: EffectPaint } & EffectLoopFields & EffectUiFields;

/**
 * Flair's capabilities: the contract's, `paintHints` (effects that make good paint say how
 * with `paint`, and those without one are not meant as paint) and `uiHints` (effects that work
 * as UI components say how with `ui`, and those without one are not meant as UI).
 */
export type FlairEffectProviderCapabilities = EffectProviderCapabilities & { paintHints: true; uiHints: true };

/** The provider `flairEffects()` returns: an `EffectProvider` whose summaries and descriptions carry paint hints. */
export type FlairEffectProvider = Omit<EffectProvider, "capabilities" | "list" | "search" | "describe"> & {
  readonly capabilities: FlairEffectProviderCapabilities;
  list(options?: EffectSearchOptions): FlairEffectSummary[];
  search(query: string, options?: EffectSearchOptions): FlairEffectSummary[];
  describe(id: string): Promise<FlairEffectDescription>;
};

// ---------------------------------------------------------------------------
// The catalog as the contract sees it
// ---------------------------------------------------------------------------

/** Categories whose effects are type or a graphic meant as a title. */
const TITLE_CATEGORIES = new Set(["text", "broadcast"]);

/** A transition's uniforms the contract drives itself (`progress`), so they are not controls. */
const TRANSITION_DRIVEN = new Set(["uAnimate", "uProgress"]);

/** Where an input of the contract goes: the image control (sampler) it fills. */
interface InputBinding extends EffectInputSpec {
  uniform: string;
}

/** What it takes to describe and render one catalog effect. */
export interface Plan {
  meta: EffectMeta;
  uses: EffectUse[];
  inputs: InputBinding[];
  /** The controls the contract shows: the effect's, less its image inputs and what the contract drives. */
  controls: ControlDef[];
  transition: boolean;
}

function wantsText(wants: string): string {
  if (wants === "mask") return "a shape whose transparency the effect uses (an icon, a logo, a word)";
  if (wants === "text") return "rendered words on transparency";
  return "a picture";
}

/** How the contract sees a catalog effect: its uses, the image controls its inputs fill, and the controls it shows. */
export function planOf(meta: EffectMeta): Plan {
  // A camera move draws no picture: it has no inputs (its preview picture is Flair's own) and only the use "camera".
  const move = meta.kind === "camera" ? getCameraMove(meta.id) : undefined;
  if (move) return { meta, uses: ["camera"], inputs: [], controls: cameraMoveControls(move), transition: false };
  // A timing effect retimes footage the host decodes: it has no inputs and only the use "timing".
  const retime = meta.kind === "timing" ? getTimingEffect(meta.id) : undefined;
  if (retime) return { meta, uses: ["timing"], inputs: [], controls: timingControls(retime), transition: false };
  // A text treatment draws over the host's text: no inputs, only the use "text-treatment", and `color` is the agent's colour.
  const treatment = meta.kind === "text-treatment" ? getTextTreatment(meta.id) : undefined;
  if (treatment) return { meta, uses: ["text-treatment"], inputs: [], controls: textTreatmentControls(treatment), transition: false };
  const transition = meta.video === "transition";
  const uses = new Set<EffectUse>();
  const images = meta.inputs.images;
  const firstPicture = images.find((i) => i.wants === "picture");
  if (transition) uses.add("transition");
  else if (meta.video === "filter" || meta.video === "stills" || meta.video === "interactive") uses.add("filter");
  if (meta.video === "interactive" || meta.inputs.interactions.length || meta.category === "audio") uses.add("interactive");
  if (TITLE_CATEGORIES.has(meta.category) || images.some((i) => i.wants === "text")) uses.add("title");
  if (meta.transparent || meta.kind === "vector") uses.add("overlay");
  if (!uses.size || (!uses.has("filter") && !uses.has("transition") && !uses.has("title") && meta.kind === "shader" && !meta.transparent)) uses.add("generator");

  const inputs: InputBinding[] = images.map((slot) => {
    if (transition && slot.name === "uFrom") return { uniform: slot.name, name: "from", kind: "image", required: true, description: "The picture the transition starts from." };
    if (transition && slot.name === "uTo") return { uniform: slot.name, name: "to", kind: "image", required: true, description: "The picture the transition ends on." };
    if (uses.has("filter") && slot === firstPicture) return { uniform: slot.name, name: "source", kind: "image", required: true, description: `The picture the effect changes (${slot.label}).` };
    return {
      uniform: slot.name,
      name: slot.name,
      kind: "image",
      required: false,
      description: `${slot.label}: ${wantsText(slot.wants)}. Without it the effect shows its own sample.`,
    };
  });
  return withControls({ meta, uses: [...uses], inputs, controls: [], transition }, meta.controls);
}

/**
 * The plan with the effect's controls as they are now (after its source
 * changed, while authoring): the contract shows them less the image inputs
 * and what the contract drives.
 */
export function withControls(plan: Plan, controls: readonly ControlDef[]): Plan {
  const bound = new Set(plan.inputs.map((i) => i.uniform));
  return { ...plan, controls: controls.filter((c) => !bound.has(c.name) && c.type !== "sampler2D" && !(plan.transition && TRANSITION_DRIVEN.has(c.name))) };
}

/**
 * How long one play of a shader that moves but never repeats is said to last (ms): the contract
 * gives an effect that changes over time a `duration`, and editors size a clip or an animation
 * from it.
 */
export const ENDLESS_PLAY_MS = 4000;

/** The effect's play (ms): its loop, a vector picture's length, else `ENDLESS_PLAY_MS` for a shader that moves. */
function playOf(meta: EffectMeta): number | undefined {
  if (meta.duration !== undefined && meta.duration > 0) return meta.duration;
  return meta.kind === "shader" && meta.animated ? ENDLESS_PLAY_MS : undefined;
}

/** The plan's paint hint as the contract gives it, when the effect has one and its controls are still the hint's. */
export function paintOf(plan: Plan): EffectPaint | undefined {
  const hint = plan.meta.paint;
  if (!hint) return undefined;
  const controls = new Map(plan.controls.map((c) => [c.name, c]));
  const named = [...(hint.colors ?? []), ...Object.keys(hint.values ?? {})];
  if (!named.every((name) => controls.has(name)) || (hint.map === "path" && !plan.controls.some((c) => c.type === "path"))) return undefined;
  return {
    map: hint.map,
    colors: [...(hint.colors ?? [])],
    values: Object.fromEntries(Object.entries(hint.values ?? {}).map(([name, value]) => [name, contractValue(controls.get(name)!, value)])) as EffectValues,
    live: hint.live ?? false,
    ...(hint.map === "stroke" && { repeat: hint.repeat ?? "mirror" }),
    ...(hint.size !== undefined && { size: hint.size }),
  };
}

/** The plan's UI descriptor and bindings, when the effect has them and its controls are still the bindings'. */
export function uiOf(plan: Plan): EffectUiFields {
  const { ui, uiBindings } = plan.meta;
  if (!ui || !uiBindings) return {};
  const controls = new Set(plan.controls.map((c) => c.name));
  return boundControlsOf(uiBindings).every((name) => controls.has(name)) ? { ui, uiBindings } : {};
}

export function summaryOf(plan: Plan): FlairEffectSummary {
  const { meta } = plan;
  const paint = paintOf(plan);
  const duration = playOf(meta);
  const move = meta.kind === "camera" ? getCameraMove(meta.id) : undefined;
  const background = plan.controls.find((c) => c.name === BACKGROUND_OPACITY_CONTROL && c.type === "float");
  const loop = meta.kind === "vector" ? !meta.trigger : meta.kind !== "timing" && meta.loop !== undefined;
  const loopDuration = meta.kind === "shader" ? meta.loop : loop && duration !== undefined ? duration / 1000 : undefined;
  return {
    id: meta.id,
    name: meta.name,
    kind: meta.kind,
    category: meta.category,
    uses: plan.uses,
    description: meta.description,
    tags: meta.tags,
    transparent: meta.kind === "vector" || Boolean(meta.transparent),
    loop,
    loopable: loop,
    ...(loop && loopDuration !== undefined && { loopDuration }),
    ...(duration !== undefined && { duration }),
    ...(background && { backgroundOpacity: background.name }),
    // Effects that draw along a path given at run time say so, for search.
    ...(plan.controls.some((c) => c.type === "path") && { accepts: ["path"] as const }),
    ...(move && { camera: { role: move.motion.role, durationMs: move.motion.duration, ...(move.motion.cut !== undefined && { cut: move.motion.cut }) } }),
    ...(paint && { paint }),
    ...uiOf(plan),
  };
}

export function primitiveSummary(p: PrimitiveDescriptor): EffectSummary {
  return {
    id: p.id,
    name: p.name,
    kind: "motion",
    category: p.kind,
    uses: ["motion"],
    description: p.description,
    tags: ["motion", p.kind],
    transparent: false,
    loop: false,
    duration: p.ms,
  };
}

// ---------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------

const round = (n: number) => Math.round(n * 1000) / 1000;

/** A colour value as the contract writes colours: `#rrggbb`, or `#rrggbbaa` with alpha below 1. */
function hex(value: ControlValue): ControlValue {
  if (!Array.isArray(value)) return value;
  const nums = value as number[];
  const alpha = nums.length === 4 && nums[3]! < 1 ? Math.round(Math.min(1, Math.max(0, nums[3]!)) * 255).toString(16).padStart(2, "0") : "";
  return rgbToHex(nums) + alpha;
}

/** A control value as the contract shows it: colours as hex. */
export function contractValue(control: ControlDef, value: ControlValue): ControlValue {
  return control.color ? hex(value) : value;
}

export function controlSchemaOf(plan: Plan): EffectDescription["controls"] {
  const schema = controlsSchema(plan.controls, { title: `${plan.meta.name} controls`, description: plan.meta.description, currentColor: plan.meta.kind === "vector" });
  const treatment = plan.meta.kind === "text-treatment";
  for (const control of plan.controls) {
    if (!control.color) continue;
    const prop = schema.properties![control.name]!;
    // A text treatment's colours are "#rrggbb" strings, as the contract has them (its `color` is the agent's colour).
    schema.properties![control.name] = treatment
      ? { type: "string", title: prop.title, description: `${control.label}: a colour, "#rrggbb" (default ${hex(control.default)}).`, pattern: "^#[0-9A-Fa-f]{6}$", default: hex(control.default) }
      : { ...prop, default: hex(control.default) };
  }
  return schema as unknown as EffectDescription["controls"];
}

/** Contract values (checked against the schema) as Flair's: CSS colours become channels. */
export function flairValues(controls: readonly ControlDef[], values: Record<string, unknown>): Record<string, ControlValue> {
  const out: Record<string, ControlValue> = {};
  for (const control of controls) {
    const value = values[control.name];
    if (value === undefined) continue;
    if (control.color && typeof value === "string" && value.trim().toLowerCase() === "currentcolor") {
      out[control.name] = value;
      continue;
    }
    const checked = checkControlValue(control, value);
    out[control.name] = checked.ok ? checked.value : (value as ControlValue);
  }
  return out;
}

function primitiveParamSchema(param: PrimitiveParam): JsonSchema {
  const unit = param.unit ? ` in ${param.unit}` : "";
  const about = param.description ? ` ${param.description.replace(/\.?$/, ".")}` : "";
  const def = JSON.stringify(param.default);
  switch (param.type) {
    case "float":
    case "int": {
      const range = param.min !== undefined && param.max !== undefined ? ` From ${round(param.min)} to ${round(param.max)}.` : "";
      return {
        type: param.type === "int" ? "integer" : "number",
        title: param.label,
        description: `${param.label}${unit}.${about}${range} Default ${def}.`,
        ...(param.min !== undefined && { minimum: param.min }),
        ...(param.max !== undefined && { maximum: param.max }),
        default: param.default,
      };
    }
    case "bool":
      return { type: "boolean", title: param.label, description: `${param.label}: on or off.${about} Default ${def}.`, default: param.default };
    case "color":
      return { type: "string", title: param.label, description: `${param.label}: a colour, "#rrggbb".${about} Default ${def}.`, pattern: "^#[0-9A-Fa-f]{6}$", default: param.default };
    case "enum":
      return { enum: [...(param.options ?? [])], title: param.label, description: `${param.label}: one of ${(param.options ?? []).join(", ")}.${about} Default ${def}.`, default: param.default };
    default:
      return { type: "string", title: param.label, description: `${param.label}: text.${about} Default ${def}.`, default: param.default };
  }
}

export function describePrimitive(p: PrimitiveDescriptor): EffectDescription {
  const controls = {
    $schema: JSON_SCHEMA_DIALECT,
    title: `${p.name} parameters`,
    description: p.description,
    type: "object",
    properties: Object.fromEntries(p.params.map((param) => [param.name, primitiveParamSchema(param)])),
    additionalProperties: false,
  } as unknown as EffectDescription["controls"];
  return {
    ...primitiveSummary(p),
    controls,
    defaults: Object.fromEntries(p.params.map((param) => [param.name, param.default])),
    presets: [],
    inputs: [],
  };
}

/** A catalog effect's description from its plan, with these presets (Flair's values; controls the contract does not show are left out). */
export function describePlan(plan: Plan, presets: readonly { name: string; values: Record<string, ControlValue> }[]): FlairEffectDescription {
  const controls = new Map(plan.controls.map((c) => [c.name, c]));
  return {
    ...summaryOf(plan),
    controls: controlSchemaOf(plan),
    defaults: Object.fromEntries(plan.controls.map((c) => [c.name, contractValue(c, c.default)])) as EffectValues,
    presets: presets.map(
      (preset): EffectPreset => ({
        name: preset.name,
        values: Object.fromEntries(
          Object.entries(preset.values)
            .filter(([name]) => controls.has(name))
            .map(([name, value]) => [name, contractValue(controls.get(name)!, value)]),
        ) as EffectValues,
      }),
    ),
    inputs: plan.inputs.map(({ uniform: _, ...spec }) => spec),
  };
}
