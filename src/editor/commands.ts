/**
 * The effect editor's commands. Menus, shortcuts, a command palette and
 * agents (through `createCommandToolProvider`) all run these by id, so every
 * entry point shares the same checks and undo steps.
 */

import type { CommandSpec } from "@pixerate/editor/commands";
import { EFFECT_CATEGORIES, EFFECT_CATEGORY_GROUPS, VIDEO_USES, type VectorControl, type VideoUse } from "../catalog/types.js";
import type { SvgEase, SvgMotion } from "../vector/motion.js";
import { getPrimitive, listPrimitives, PRIMITIVE_KINDS, PRIMITIVES, primitiveTags, type PrimitiveKind } from "../motion/index.js";
import { didYouMean } from "../motion/params.js";
import {
  EFFECT_INPUTS,
  EFFECT_INTERACTIONS,
  effectDefaults,
  effectInputs,
  effectTags,
  effectUi,
  findEffects,
  findLooks,
  getEffect,
  getLook,
  LOOK_TAGS,
  LOOKS,
  normaliseTag,
  uiComponentTypes,
  uiFilterIssue,
  uiValues,
  type EffectInput,
  type EffectInteraction,
  type EffectQuery,
} from "../catalog/index.js";
import { DEFAULT_FOOTAGE_FPS, timingEffects, timingLength, timingSample, timingValues } from "../catalog/timing.js";
import { checkStage, TEXT_TREATMENT_STAGE_NOTES, TEXT_TREATMENT_STAGES, textTreatmentPlan, textTreatments, textTreatmentValues, type TextTreatmentTarget, type TreatmentPlanLayer } from "../catalog/treatment.js";
import { rgbToHex } from "../shader/controls.js";
import { cubeLutImage, lutImageDataUrl, parseCubeLut, type CubeLut, type LutImage } from "../shader/lut.js";
import { DEVICE_KINDS } from "../catalog/devices.js";
import { montageValues } from "../catalog/montage.js";
import type { EditResult, EffectEditor } from "./editor.js";
import { editorControlSchema, holdsPath, isTextMask } from "./textmask.js";
import { EASING_PRESETS, type Easing } from "./timeline.js";
import { controlsSchema } from "../shader/schema.js";

/** Throws the refusal, so the command registry reports it as a failed command with its message. */
function done(result: EditResult): { ok: true } {
  if (!result.ok) throw new Error(result.message);
  return result;
}

const easingSchema = {
  description: `An easing preset (${EASING_PRESETS.join(", ")}) or {"type":"cubic-bezier","x1","y1","x2","y2"} or {"type":"spring","stiffness","damping","mass"}.`,
} as const;

const valueSchema = {
  description:
    'A control value: a number (float, int), true/false (bool), an array of numbers (vec2–vec4; colours 0–1), a "#RRGGBB" colour, an image URL (sampler2D), {"text": "…", "font"?, "weight"?} for a text mask (an image control drawing words, textMask in effect.describe), a string (text), or SVG path data like "M 10 80 C 40 10 65 10 95 80" or points [x0, y0, x1, y1, …] in frame pixels (path).',
} as const;

const easeSchema = {
  description:
    'The main ease: "linear", "out", "in-out", a cubic-bezier [x1, y1, x2, y2] (x1 and x2 from 0 to 1; y may overshoot), or a spring {spring: {mass?, stiffness?, damping?, velocity?}} (defaults 1, 170, 26, 0; it runs for `ms`, so give an ms long enough to settle). Default: the primitive\'s.',
} as const;

/** A refusal for a primitive id that does not exist, with the nearest ids. */
function unknownPrimitive(id: unknown): Error {
  const ids = PRIMITIVES.map((p) => p.id);
  return new Error(`There is no primitive ${JSON.stringify(id)}.${typeof id === "string" ? didYouMean(id, ids) : ""} See primitive.list; the ids are ${ids.join(", ")}.`);
}

/** The vector picture being edited, or a refusal for a shader effect. */
function vectorMotion(editor: EffectEditor): SvgMotion {
  const effect = editor.getState().document.effect;
  if (effect.kind !== "vector") throw new Error("This is a shader effect; motion primitives work on a vector effect's picture. Load one first (catalog.search with kind \"vector\", then effect.load).");
  return effect.motion;
}

/** Catalog results `catalog.search` returns when no `limit` is given. */
export const CATALOG_SEARCH_LIMIT = 20;
/** Most looks `looks.search` returns unless asked for more. */
export const LOOKS_SEARCH_LIMIT = 20;

/** Tags `catalog.tags` returns when no `limit` is given. */
export const CATALOG_TAGS_LIMIT = 50;

/** The filters `catalog.search` and `catalog.tags` share. */
const catalogFilters = {
  text: { type: "string", description: "Words to look for in the id, name, description, category and tags (all must match)." },
  category: { type: "string", enum: EFFECT_CATEGORIES },
  group: {
    type: "string",
    enum: EFFECT_CATEGORY_GROUPS.map((g) => g.name),
    description: `A set of related categories: ${EFFECT_CATEGORY_GROUPS.map((g) => `${g.name} (${g.categories.join(", ")})`).join("; ")}.`,
  },
  kind: {
    type: "string",
    enum: ["shader", "vector", "camera", "timing", "text-treatment"],
    description:
      "shader (WebGL), vector (animated SVG), camera (a move for a scene's camera, used in a shot's camera.in or camera.during rather than loaded here), timing (a retime of video footage: see what it does with catalog.timing rather than loading it here) or text-treatment (the look of edits to a range of text: see what each stage draws with catalog.treatment rather than loading it here).",
  },
  tags: {
    type: "array",
    items: { type: "string" },
    description: "Only effects with every one of these tags, like [\"glass\", \"hover\"] (see catalog.tags for the tags there are).",
  },
  video: {
    type: "array",
    items: { type: "string", enum: VIDEO_USES },
    description: "Only effects that suit video in one of these ways: filter (live video filter), transition (between two clips), interactive (pointer over video), stills (runs on video, made for stills), none.",
  },
  accepts: {
    type: "array",
    items: { type: "string", enum: EFFECT_INPUTS },
    description: "Only effects that can be given all of these: image (a picture), video, svg, text (words), mask (a shape with transparency: icon, logo, word), path (SVG path data).",
  },
  interaction: {
    type: "array",
    items: { type: "string", enum: EFFECT_INTERACTIONS },
    description: "Only effects that answer the pointer in one of these ways: hover, press, click, trail (follows where it has been), pointer (follows where it is). An empty list finds effects that don't answer it.",
  },
  transparent: { type: "boolean", description: "Only overlays (true), drawn over other content, or only effects that fill their frame (false)." },
  swiftReady: { type: "boolean", description: "Only effects available in the FlairEffects Swift/Metal package (true), or not (false)." },
  ui: {
    type: ["boolean", "string"],
    description: `Only effects offered as UI components (true), not UI (false), or implementing one component type: ${uiComponentTypes().join(", ")}. Each UI effect's result carries its \`ui\` type; set its typed data with ui.setData after effect.load.`,
  },
  output: {
    type: "string",
    enum: ["image", "video", "vector", "animation"],
    description: "Only effects that can make this: image (a still from a shader; no transitions or sound-driven effects), video (a shader that runs on or makes video), vector or animation (an SVG effect).",
  },
} as const;

type CatalogFilters = Pick<EffectQuery, "text" | "category" | "group" | "kind" | "tags" | "video" | "accepts" | "interaction" | "transparent" | "swiftReady" | "ui" | "output">;

/** The catalog's tags, worked out on first use. */
let knownTags: Set<string> | undefined;

/** A catalog query from command params, with its tags written as the catalog writes them; refuses a tag no effect has. */
function catalogQuery(filters: CatalogFilters): EffectQuery {
  const uiIssue = uiFilterIssue(filters.ui);
  if (uiIssue) throw new Error(`${uiIssue} catalog.search with ui true lists every UI component.`);
  if (!filters.tags) return filters;
  knownTags ??= new Set(effectTags().map((t) => t.tag));
  const tags = filters.tags.map(normaliseTag);
  const unknown = tags.find((t) => !knownTags!.has(t));
  if (unknown !== undefined) throw new Error(`No effect is tagged ${JSON.stringify(unknown)}.${didYouMean(unknown, [...knownTags])} catalog.tags lists the tags there are; text searches descriptions too.`);
  return { ...filters, tags };
}

/** Times `catalog.timing` answers for in one call. */
export const TIMING_TIMES_LIMIT = 20;

/** Footage frames `catalog.timing` lists for one time before it summarises them. */
const TIMING_FRAMES_LISTED = 8;

/** What a timing effect does to footage, for `catalog.timing`; refuses an id that is not a timing effect, or bad values. */
function describeTiming(p: { id: string; footage: number; times?: number[]; fps?: number; preset?: string; values?: Record<string, unknown> }) {
  const effect = getEffect(p.id);
  const ids = timingEffects.map((e) => e.id);
  if (!effect) throw new Error(`There is no effect ${JSON.stringify(p.id)}.${didYouMean(p.id, ids)} The timing effects are ${ids.join(", ")}.`);
  if (effect.kind !== "timing") throw new Error(`"${effect.id}" is a ${effect.kind} effect, not a timing effect; the timing effects are ${ids.join(", ")} (catalog.search with kind "timing").`);
  const checked = timingValues(effect, { ...(p.preset !== undefined && { preset: p.preset }), ...(p.values && { values: p.values }) });
  if (checked.issues.length) throw new Error(checked.issues.join(" "));
  const fps = p.fps ?? DEFAULT_FOOTAGE_FPS;
  const length = timingLength(effect, p.footage, checked.values);
  const times = p.times ?? [0, length / 2, Math.max(0, length - 1000 / fps)];
  return {
    id: effect.id,
    values: checked.values,
    footage: p.footage,
    fps,
    length: Math.round(length * 1000) / 1000,
    samples: times.map((time) => {
      const { frames, blend } = timingSample(effect, { time, footage: p.footage, fps }, checked.values);
      const round = (n: number) => Math.round(n * 1000) / 1000;
      const listed = frames.length <= TIMING_FRAMES_LISTED;
      return {
        time,
        blend,
        count: frames.length,
        ...(listed
          ? { frames: frames.map((f) => ({ time: round(f.time), weight: round(f.weight) })) }
          : { from: round(frames[0]!.time), to: round(frames[frames.length - 1]!.time), note: `${frames.length} footage frames from ${round(frames[0]!.time)} to ${round(frames[frames.length - 1]!.time)} ms are blended; the list is left out.` }),
      };
    }),
  };
}

/** Times `catalog.treatment` answers for in one call. */
export const TREATMENT_TIMES_LIMIT = 20;

/** Layers `catalog.treatment` lists for one time before it leaves the rest out. */
const TREATMENT_LAYERS_LISTED = 16;

/** The range `catalog.treatment` draws over when it is not given one: a phrase wrapping onto a second line, the caret at its end. */
export const SAMPLE_TREATMENT_TARGET: TextTreatmentTarget = {
  lines: [
    { x: 40, y: 0, width: 120, height: 20 },
    { x: 0, y: 24, width: 64, height: 20 },
  ],
  words: [
    { x: 40, y: 0, width: 52, height: 20 },
    { x: 100, y: 0, width: 60, height: 20 },
    { x: 0, y: 24, width: 64, height: 20 },
  ],
  container: { x: 0, y: -16, width: 200, height: 76 },
  caret: { x: 64, y: 24, height: 20 },
  text: "word",
  label: "Agent",
  color: "#1d1d1f",
  background: "#ffffff",
};

const round2 = (v: number) => Math.round(v * 100) / 100;

/** A plan layer, compactly, for agents. */
function compactLayer(l: TreatmentPlanLayer) {
  return {
    kind: l.kind,
    source: l.source,
    z: l.z,
    rect: [round2(l.x), round2(l.y), round2(l.width), round2(l.height)],
    color: rgbToHex(l.color),
    alpha: round2(l.color[3]),
    opacity: round2(l.opacity),
    ...(l.gradient && {
      gradient:
        l.gradient.kind === "radial"
          ? { kind: "radial", center: [round2(l.gradient.x0), round2(l.gradient.y0)], r: round2(l.gradient.r ?? 0), alphas: l.gradient.stops.map((s) => round2(s.color[3])) }
          : { from: round2(l.gradient.x0), to: round2(l.gradient.x1), alphas: l.gradient.stops.map((s) => round2(s.color[3])) },
    }),
    ...(l.radius > 0 && { radius: round2(l.radius) }),
    ...(l.stroke && { stroke: l.stroke }),
    ...(l.glow && { glow: l.glow }),
    ...(l.blur && { blur: round2(l.blur) }),
    ...(l.evenOdd && { evenOdd: true, note: "filled even-odd: the inner rectangles are holes" }),
    ...(l.blend !== "normal" && { blend: l.blend }),
    ...(l.text !== undefined && { text: l.text }),
  };
}

/** What a text treatment draws for a stage, for `catalog.treatment`; refuses an id that is not a treatment, a bad stage, target, time or value. */
function describeTreatment(p: { id: string; stage: string; times?: number[]; target?: TextTreatmentTarget; preset?: string; values?: Record<string, unknown>; reduceMotion?: boolean }) {
  const effect = getEffect(p.id);
  const ids = textTreatments.map((e) => e.id);
  if (!effect) throw new Error(`There is no effect ${JSON.stringify(p.id)}.${didYouMean(p.id, ids)} The text treatments are ${ids.join(", ")}.`);
  if (effect.kind !== "text-treatment") throw new Error(`"${effect.id}" is a ${effect.kind} effect, not a text treatment; the text treatments are ${ids.join(", ")} (catalog.search with kind "text-treatment").`);
  const stage = checkStage(p.stage);
  const checked = textTreatmentValues(effect, { ...(p.preset !== undefined && { preset: p.preset }), ...(p.values && { values: p.values }) });
  if (checked.issues.length) throw new Error(checked.issues.join(" "));
  const target = p.target ?? SAMPLE_TREATMENT_TARGET;
  const options = { stage, target, values: checked.values, reduceMotion: p.reduceMotion ?? false };
  const first = textTreatmentPlan(effect, { ...options, time: 0 });
  const times = p.times ?? [0, first.duration / 2, first.duration];
  times.forEach((t, i) => {
    if (typeof t !== "number" || !Number.isFinite(t) || t < 0) throw new Error(`times[${i}] is ms into the stage, 0 or more; it was ${String(t)}.`);
  });
  const loop = effect.stages[stage].loop === true;
  return {
    id: effect.id,
    stage,
    about: TEXT_TREATMENT_STAGE_NOTES[stage],
    duration: round2(first.duration),
    ...(loop && { loop: true }),
    ...(options.reduceMotion && { reduced: true }),
    ...(!p.target && { target: "a sample: a phrase wrapping onto a second line, with the caret at its end; pass target for your own" }),
    samples: times.map((time) => {
      const plan = textTreatmentPlan(effect, { ...options, time });
      const listed = plan.layers.slice(0, TREATMENT_LAYERS_LISTED).map(compactLayer);
      return {
        time,
        ...(plan.done && { done: true }),
        count: plan.layers.length,
        layers: listed,
        ...(plan.layers.length > listed.length && { note: `${plan.layers.length - listed.length} more layers are left out.` }),
      };
    }),
  };
}

const treatmentRectSchema = {
  type: "object",
  properties: { x: { type: "number" }, y: { type: "number" }, width: { type: "number", minimum: 0 }, height: { type: "number", minimum: 0 } },
  required: ["x", "y", "width", "height"],
  additionalProperties: false,
} as const;

/** What an agent should know about the compile: the report, or why there is none yet. */
function compileStatus(editor: EffectEditor) {
  const state = editor.getState();
  if (state.document.effect.kind !== "shader") return undefined;
  return state.compile ?? "not compiled yet: no renderer has compiled this source, so compile errors are unknown";
}

/** A summary of the editor's state for agents: the document, controls, values at the playhead, issues and compile errors. */
export function describeEditor(editor: EffectEditor) {
  const state = editor.getState();
  const doc = state.document;
  return {
    name: doc.name,
    basedOn: doc.basedOn,
    kind: doc.effect.kind,
    ...(doc.effect.kind === "shader" ? { source: doc.effect.source } : { motion: doc.effect.motion, ...(doc.effect.controls && { vectorControls: doc.effect.controls }) }),
    controls: state.controls.map((c) => ({
      name: c.name,
      type: c.type,
      label: c.label,
      ...(c.color && { color: true }),
      ...(isTextMask(c) && { textMask: true }),
      ...(c.type !== "bool" && c.type !== "sampler2D" && c.type !== "text" && c.type !== "path" && { min: c.min, max: c.max, step: c.step }),
      default: c.default,
    })),
    values: state.values,
    tracks: doc.tracks,
    presets: doc.presets.map((p) => p.name),
    timeline: { duration: doc.duration, loop: doc.loop, time: state.time, playing: state.playing, recording: state.recording },
    issues: state.issues,
    ...(doc.effect.kind === "shader" && { compile: compileStatus(editor) }),
    history: { canUndo: state.history.canUndo, canRedo: state.history.canRedo },
  };
}

/** The effect editor's commands (the registry adds `history.undo` / `history.redo`). */
export function effectCommands(): CommandSpec<EffectEditor>[] {
  return [
    {
      id: "effect.describe",
      label: "Describe effect",
      group: "Effect",
      description: "The effect being edited: its source (or picture), controls, values at the playhead, keyframes, presets, timeline, issues and compile errors.",
      readOnly: true,
      run: (editor) => describeEditor(editor),
    },
    {
      id: "values.schema",
      label: "Values schema",
      group: "Values",
      description:
        "The JSON Schema of the effect's control values, for checking values before values.set or preset.save: each control with its type, range, unit, default and what it takes (colours as sRGB 0–1 or a CSS colour, images as URLs, text masks as {\"text\": \"…\"}). Unknown names are refused.",
      readOnly: true,
      run: (editor) => {
        const { document: doc, controls } = editor.getState();
        const schema = controlsSchema(controls, { title: `${doc.name} controls`, currentColor: doc.effect.kind === "vector" });
        // Text masks take words as well as a URL.
        const properties = schema.properties as Record<string, unknown>;
        for (const c of controls) if (isTextMask(c) || holdsPath(c)) properties[c.name] = editorControlSchema(c);
        return schema;
      },
    },
    {
      id: "catalog.search",
      label: "Search effects",
      group: "Catalog",
      description: `Searches the built-in effect catalog: {total, effects}, at most \`limit\` effects (default ${CATALOG_SEARCH_LIMIT}). Each effect comes with its tags; narrow with words, tags (catalog.tags lists them) and filters rather than raising the limit. Load one with effect.load to start from it.`,
      readOnly: true,
      params: {
        type: "object",
        properties: {
          ...catalogFilters,
          limit: { type: "integer", minimum: 1, description: `Most effects to return (default ${CATALOG_SEARCH_LIMIT}).` },
          offset: { type: "integer", minimum: 0, description: "Effects to skip first, to page through more (default 0)." },
        },
        additionalProperties: false,
      },
      run: (_, params: CatalogFilters & { limit?: number; offset?: number }) => {
        const { limit = CATALOG_SEARCH_LIMIT, offset = 0, ...filters } = params ?? {};
        const found = findEffects(catalogQuery(filters));
        const effects = found.slice(offset, offset + limit).map((e) => {
          const inputs = effectInputs(e);
          const ui = effectUi(e);
          return {
            id: e.id,
            name: e.name,
            kind: e.kind,
            category: e.category,
            description: e.description,
            tags: e.tags,
            ...(e.kind === "shader" && e.video ? { video: e.video } : {}),
            ...(e.kind === "camera" ? { role: e.motion.role } : {}),
            accepts: inputs.accepts,
            ...(inputs.interactions.length ? { interactions: inputs.interactions } : {}),
            ...(inputs.transparent ? { transparent: true } : {}),
            ...(e.kind === "shader" ? { swiftReady: true } : {}),
            ...(ui ? { ui: ui.ui.implements } : {}),
            presets: e.presets?.map((p) => p.name) ?? [],
          };
        });
        const more = found.length - offset - effects.length;
        return {
          total: found.length,
          effects,
          ...(more > 0 && { more: `${more} more match; narrow the search, or pass offset ${offset + effects.length} for the next ones.` }),
        };
      },
    },
    {
      id: "catalog.timing",
      label: "Timing effect frames",
      group: "Catalog",
      description: `What a timing effect (kind "timing" in catalog.search: a speed change, ramp, reverse, boomerang, freeze frame, stutter, step frames, frame echo or long exposure) does to footage \`footage\` ms long, with its defaults, a preset and/or values: {length} the retimed clip's ms, and for each of \`times\` (ms into the retimed clip, at most ${TIMING_TIMES_LIMIT}; default its start, middle and last frame) the footage frames it shows, with their weights (which add up to 1) and how they blend (average, or lighten: brightest wins). Timing effects play on a video with mountEffect or recordEffect; effect.load refuses them.`,
      readOnly: true,
      params: {
        type: "object",
        properties: {
          id: { type: "string", description: "A timing effect's id (catalog.search with kind \"timing\")." },
          footage: { type: "number", exclusiveMinimum: 0, description: "Ms of footage it retimes." },
          times: { type: "array", items: { type: "number" }, maxItems: TIMING_TIMES_LIMIT, description: "Ms into the retimed clip to show the footage frames for." },
          fps: { type: "number", exclusiveMinimum: 0, maximum: 240, description: `The footage's frames per second (default ${DEFAULT_FOOTAGE_FPS}).` },
          preset: { type: "string", description: "One of the effect's presets, by name." },
          values: { type: "object", description: "Control values over the defaults (and the preset), by control name." },
        },
        required: ["id", "footage"],
        additionalProperties: false,
      },
      run: (_, p: { id: string; footage: number; times?: number[]; fps?: number; preset?: string; values?: Record<string, unknown> }) => describeTiming(p),
    },
    {
      id: "catalog.treatment",
      label: "Text treatment stage",
      group: "Catalog",
      description: `What a text treatment (kind "text-treatment" in catalog.search: the look of edits to a range of text) draws for one stage over a range of text, with its defaults, a preset and/or values: {duration} the stage's ms over that range, and for each of \`times\` (ms into the stage, at most ${TREATMENT_TIMES_LIMIT}; default its start, middle and end) the layers it draws, back to front: rectangles ([x, y, width, height] in the host's px, y down), colours, alphas, opacities, gradients, and whether each is behind or above the text. Stages: ${TEXT_TREATMENT_STAGES.map((s) => `${s} (${TEXT_TREATMENT_STAGE_NOTES[s]})`).join("; ")}. Without a target it draws over a sample phrase that wraps onto a second line. reduceMotion shows the stage without motion (held, and faded). Treatments play over a page's text with mountTextTreatment, and in Swift with FlairTextTreatmentRenderer; effect.load refuses them.`,
      readOnly: true,
      params: {
        type: "object",
        properties: {
          id: { type: "string", description: "A text treatment's id (catalog.search with kind \"text-treatment\")." },
          stage: { type: "string", enum: TEXT_TREATMENT_STAGES, description: "The stage to draw." },
          times: { type: "array", items: { type: "number", minimum: 0 }, maxItems: TREATMENT_TIMES_LIMIT, description: "Ms into the stage to show the layers at." },
          target: {
            type: "object",
            description: "The range it draws over: its line rectangles in reading order, the caret, word rectangles, the container's bounds, and for some stages what has been typed (typing), a name tag (caret) and the text's colours.",
            properties: {
              lines: { type: "array", items: treatmentRectSchema, maxItems: 50 },
              words: { type: "array", items: treatmentRectSchema, maxItems: 200, description: "Word rectangles in reading order, for treatments that flow word by word (else they follow the lines)." },
              container: { ...treatmentRectSchema, description: "The bounds of the text's container, for treatments that dim the rest of it (focus-dim)." },
              caret: { type: "object", properties: { x: { type: "number" }, y: { type: "number" }, height: { type: "number", minimum: 0 } }, required: ["x", "y", "height"], additionalProperties: false },
              text: { type: "string" },
              label: { type: "string" },
              color: { type: "string", description: "The text's colour, #rrggbb." },
              background: { type: "string", description: "The colour behind the text, #rrggbb (the typing stage's cover needs it)." },
            },
            additionalProperties: false,
          },
          preset: { type: "string", description: "One of the treatment's presets, by name." },
          values: { type: "object", description: "Control values over the defaults (and the preset), by control name; color is the agent's colour." },
          reduceMotion: { type: "boolean", description: "Show the stage as it plays without motion (default false)." },
        },
        required: ["id", "stage"],
        additionalProperties: false,
      },
      run: (_, p: { id: string; stage: string; times?: number[]; target?: TextTreatmentTarget; preset?: string; values?: Record<string, unknown>; reduceMotion?: boolean }) => describeTreatment(p),
    },
    {
      id: "catalog.tags",
      label: "Effect tags",
      group: "Catalog",
      description: `The tags of the catalog's effects, each with how many effects carry it, the most used first: {total, tags}, at most \`limit\` tags (default ${CATALOG_TAGS_LIMIT}). Takes catalog.search's filters, to list only the tags of the effects they find (the tags to narrow a search by). Pass tags to catalog.search's \`tags\`.`,
      readOnly: true,
      params: {
        type: "object",
        properties: {
          ...catalogFilters,
          limit: { type: "integer", minimum: 1, description: `Most tags to return (default ${CATALOG_TAGS_LIMIT}).` },
          offset: { type: "integer", minimum: 0, description: "Tags to skip first, to page through more (default 0)." },
        },
        additionalProperties: false,
      },
      run: (_, params: CatalogFilters & { limit?: number; offset?: number }) => {
        const { limit = CATALOG_TAGS_LIMIT, offset = 0, ...filters } = params ?? {};
        const all = effectTags(catalogQuery(filters));
        const tags = all.slice(offset, offset + limit);
        const more = all.length - offset - tags.length;
        return {
          total: all.length,
          tags,
          ...(more > 0 && { more: `${more} more tags, each on fewer effects; pass offset ${offset + tags.length} for the next ones, or narrow with filters.` }),
        };
      },
    },
    {
      id: "looks.search",
      label: "Search looks",
      group: "Catalog",
      keywords: ["look", "grade", "colour grade", "color grade", "film stock", "lut", "filter", "mood"],
      description: `Searches the catalog of looks: finished colour grades for a picture or video (teal and orange, golden hour, film stocks, bleach bypass, day for night, LUTs…), each run by a grading effect. Returns {total, looks}, at most \`limit\` (default ${LOOKS_SEARCH_LIMIT}), each with its id, name, what it does, tags and the effect that runs it. Narrow with words and tags (${LOOK_TAGS.join(", ")}). Apply one with look.apply.`,
      readOnly: true,
      params: {
        type: "object",
        properties: {
          text: { type: "string", description: "Words that must each appear in a look's name, description or tags, like \"warm film\" or \"moody\"." },
          tags: { type: "array", items: { type: "string", enum: [...LOOK_TAGS] }, description: "Tags a look must all have." },
          effect: { type: "string", description: "Only looks run by this effect, like \"film-emulation\"." },
          limit: { type: "integer", minimum: 1, description: `Most looks to return (default ${LOOKS_SEARCH_LIMIT}).` },
          offset: { type: "integer", minimum: 0, description: "Looks to skip first, to page through more (default 0)." },
        },
        additionalProperties: false,
      },
      run: (_, p: { text?: string; tags?: string[]; effect?: string; limit?: number; offset?: number }) => {
        const { limit = LOOKS_SEARCH_LIMIT, offset = 0, ...query } = p ?? {};
        if (query.effect !== undefined && !LOOKS.some((l) => l.steps.some((s) => s.effect === query.effect))) {
          const engines = [...new Set(LOOKS.flatMap((l) => l.steps.map((s) => s.effect)))];
          throw new Error(`No look is run by "${query.effect}".${didYouMean(query.effect, engines)} Looks are run by ${engines.join(", ")}.`);
        }
        const found = findLooks(query);
        const looks = found.slice(offset, offset + limit).map((l) => ({
          id: l.id,
          name: l.name,
          description: l.description,
          tags: l.tags,
          effect: l.steps[0]!.effect,
          ...(l.steps.length > 1 && { then: l.steps.slice(1).map((st) => st.effect) }),
        }));
        const more = found.length - offset - looks.length;
        return {
          total: found.length,
          looks,
          ...(found.length === 0 && { hint: "Nothing matches every word and tag; try fewer words, or one tag." }),
          ...(more > 0 && { more: `${more} more match; narrow the search, or pass offset ${offset + looks.length} for the next ones.` }),
        };
      },
    },
    {
      id: "look.apply",
      label: "Apply look",
      group: "Effect",
      keywords: ["look", "grade", "colour grade", "color grade", "film stock", "filter"],
      description:
        "Grades with a look from the catalog (looks.search finds them), by id: loads the effect that runs it with the look's values, keeping the picture or video being graded (the current effect's picture, when it was set) unless keepPicture is false. Returns the effect and preset it loaded; tune it after with values.set (effect.describe lists its controls). The editor holds one effect, so a look with a finish after its grade (looks.search shows it as \"then\") is refused unless gradeOnly is true, which loads just its grade; the whole look plays as a scene layer (the scene tool apply_look) or through lookStack.",
      params: {
        type: "object",
        properties: {
          id: { type: "string", description: "The look's id, like \"golden-hour\" (looks.search lists them)." },
          keepPicture: { type: "boolean", description: "Keep the current effect's picture or video (default true)." },
          gradeOnly: { type: "boolean", description: "For a look with steps after its grade: load just the grade (its first step), leaving the rest out (default false, which refuses such a look)." },
        },
        required: ["id"],
        additionalProperties: false,
      },
      run: (editor, p: { id: string; keepPicture?: boolean; gradeOnly?: boolean }) => {
        const look = getLook(p.id);
        if (!look) throw new Error(`There is no look "${p.id}".${didYouMean(p.id, LOOKS.map((l) => l.id))} looks.search finds them by words or tags.`);
        if (look.steps.length > 1 && !p.gradeOnly)
          throw new Error(
            `"${look.id}" is ${look.steps.length} steps (${look.steps.map((st) => st.effect).join(", then ")}), and the editor holds one effect. Pass gradeOnly: true to load just its grade ("${look.steps[0]!.effect}"), or play the whole look as a scene layer (the scene tool apply_look) or through lookStack.`,
          );
        const step = look.steps[0]!;
        const engine = getEffect(step.effect)!;
        // The picture being graded: the current effect's picture control, when it was set to something of its own.
        const state = editor.getState();
        const current = state.document.basedOn ? getEffect(state.document.basedOn) : undefined;
        const from = current && effectInputs(current).images.find((slot) => slot.wants === "picture");
        const to = effectInputs(engine).images.find((slot) => slot.wants === "picture");
        const picture = p.keepPicture !== false && from && to ? state.values[from.name] : undefined;
        const ownPicture = picture !== undefined && current && JSON.stringify(picture) !== JSON.stringify(effectDefaults(current)[from!.name]) ? picture : undefined;
        // A one-step look an engine owns is that engine's preset of the same name.
        const preset = step.preset ?? (step.values && look.steps.length === 1 ? look.name : undefined);
        done(editor.load(step.effect, preset));
        if (step.values && preset !== look.name) done(editor.setValues({ ...step.values }));
        if (ownPicture !== undefined) done(editor.setValues({ [to!.name]: ownPicture }));
        return {
          ok: true,
          look: look.id,
          effect: engine.id,
          ...(preset && { preset }),
          keptPicture: ownPicture !== undefined,
          ...(look.steps.length > 1 && { leftOut: look.steps.slice(1).map((st) => st.effect) }),
          issues: editor.getState().issues,
        };
      },
    },
    {
      id: "effect.load",
      label: "Load effect",
      group: "Effect",
      description: "Starts over from a catalog effect (by id, optionally with one of its presets), or from a shader's source.",
      params: {
        type: "object",
        properties: {
          id: { type: "string", description: "A catalog effect id (see catalog.search)." },
          preset: { type: "string" },
          source: { type: "string", description: "A shader source to start from instead of a catalog effect." },
          name: { type: "string" },
        },
        additionalProperties: false,
      },
      run: (editor, p: { id?: string; preset?: string; source?: string; name?: string }) =>
        done(p?.source !== undefined ? editor.load({ source: p.source, name: p.name }) : editor.load(p?.id, p?.preset)),
    },
    {
      id: "effect.loadAnimation",
      label: "Open animation",
      group: "Effect",
      description:
        "Starts over from an animation made with @pixerate/editor's animation editor: a MotionScene ({version: 1, name, artwork, shots, controls?, presets?, …}) becomes a vector effect, its colour controls become {{name: color}} placeholders and its presets are kept. Refuses a scene with errors (unknown node ids, malformed commands) and lists them; returns the scene's warnings and the document's issues.",
      params: {
        type: "object",
        properties: {
          scene: { type: "object", description: "The MotionScene, as stored by the animation editor." },
          fps: { type: "number", minimum: 1, maximum: 120, description: "Sampling rate for motion Flair cannot express exactly (default: the scene's fps, else 30)." },
        },
        required: ["scene"],
        additionalProperties: false,
      },
      run: (editor, p: { scene: unknown; fps?: number }) => {
        const result = editor.loadAnimation(p.scene, p.fps ? { fps: p.fps } : {});
        done(result);
        return { ok: true, warnings: result.ok ? (result.warnings ?? []) : [], issues: editor.getState().issues };
      },
    },
    {
      id: "effect.setSource",
      label: "Set shader source",
      group: "Effect",
      description:
        "Replaces a shader effect's GLSL ES 3.00 source (Shadertoy-style mainImage, or an instanced sprite pass: `// @vertex` with mainVertex and `// @fragment` with mainSprite; controls are uniforms annotated `// @control`). Returns the compile report when a preview compiled it (errors carry your source's line numbers), and the document's issues.",
      params: { type: "object", properties: { source: { type: "string" } }, required: ["source"], additionalProperties: false },
      run: (editor, p: { source: string }) => {
        done(editor.setSource(p.source));
        return { ok: true, compile: compileStatus(editor), issues: editor.getState().issues };
      },
    },
    {
      id: "effect.setMotion",
      label: "Set vector picture",
      group: "Effect",
      description:
        "Replaces a vector effect's picture: {svg, animate?}. `svg` is one self-contained <svg> with a viewBox (no scripts); `{{name: type …}}` placeholders in it declare controls and `{{name}}` fills them. `animate` lists changes to elements by id: {id, step?, delay?, ms?, ease?, attrs?: {name: [from, to]}, draw?, view?, along?, count?, write?}. Returns the document's issues.",
      params: {
        type: "object",
        properties: {
          motion: {
            type: "object",
            properties: { svg: { type: "string" }, animate: { type: "array", items: { type: "object" } } },
            required: ["svg"],
            description: "The picture and its animation.",
          },
          controls: {
            type: "array",
            items: { type: "object" },
            description: "Controls declared outside the picture, for older pictures: {name, type, default, label?, color?, min?, max?, step?}. Leave out to keep the current list.",
          },
        },
        required: ["motion"],
        additionalProperties: false,
      },
      run: (editor, p: { motion: SvgMotion; controls?: VectorControl[] }) => {
        done(editor.setMotion(p.motion, p.controls));
        return { ok: true, issues: editor.getState().issues };
      },
    },
    {
      id: "primitive.list",
      label: "List motion primitives",
      group: "Primitives",
      description:
        "Lists the motion primitives: reusable entrances, exits, emphasis and path motions for any element of a vector picture, each {id, kind, name, description, ms, needsBox}. primitive.describe gives one's parameters; primitive.apply puts one on an element.",
      readOnly: true,
      params: {
        type: "object",
        properties: { kind: { type: "string", enum: PRIMITIVE_KINDS, description: "Only this kind: entrance, emphasis, path or exit." } },
        additionalProperties: false,
      },
      run: (_, p: { kind?: PrimitiveKind }) => {
        if (p?.kind !== undefined && !PRIMITIVE_KINDS.includes(p.kind))
          throw new Error(`\`kind\` is one of ${PRIMITIVE_KINDS.join(", ")}; it was given ${JSON.stringify(p.kind)}.`);
        const list = listPrimitives(p?.kind);
        return { total: list.length, primitives: list.map(({ id, kind, name, description, ms, needsBox }) => ({ id, kind, name, description, ms, needsBox })) };
      },
    },
    {
      id: "primitive.describe",
      label: "Describe motion primitive",
      group: "Primitives",
      description: "One motion primitive in full: what it applies to, its parameters (type, default, unit, range or choices), and its default ms and ease.",
      readOnly: true,
      params: {
        type: "object",
        properties: { id: { type: "string", enum: PRIMITIVES.map((p) => p.id), description: "A primitive id from primitive.list, e.g. entrance.pop." } },
        required: ["id"],
        additionalProperties: false,
      },
      run: (_, p: { id: string }) => {
        const primitive = typeof p?.id === "string" ? getPrimitive(p.id) : undefined;
        if (!primitive) throw unknownPrimitive(p?.id);
        return primitive;
      },
    },
    {
      id: "primitive.applied",
      label: "List applied primitives",
      group: "Primitives",
      description: "The motion primitives applied to the vector picture: each use's tag (for primitive.remove), primitive, target and how many animations it added.",
      readOnly: true,
      run: (editor) => {
        const motion = vectorMotion(editor);
        const uses = primitiveTags(motion).map((tag) => {
          const [primitive, rest = ""] = tag.split("@");
          return { tag, primitive, target: rest.replace(/#\d+$/, ""), animations: (motion.animate ?? []).filter((a) => a.tag === tag).length };
        });
        return { total: uses.length, uses };
      },
    },
    {
      id: "primitive.apply",
      label: "Apply motion primitive",
      group: "Primitives",
      description:
        "Puts a motion primitive on one element of the vector picture (by id), as one undo step: its animations are added (tagged), with a wrapper group or clip path round the element where it needs one. Refuses, changing nothing, an unknown primitive or element, bad params or timing. Returns {tag, added, elements, issues}; check the result with view_effect when you can.",
      params: {
        type: "object",
        properties: {
          primitive: { type: "string", enum: PRIMITIVES.map((p) => p.id), description: "A primitive id from primitive.list." },
          target: { type: "string", description: "The id of the element in the picture to move." },
          params: { type: "object", description: "Parameter values by name (primitive.describe lists them); left out, they take their defaults." },
          step: { type: "integer", minimum: 0, description: "The step it plays on: 0 (default) when the picture starts, 1 on the next click or shot, …" },
          delay: { type: "number", minimum: 0, description: "Ms after its step starts (default 0)." },
          ms: { type: "number", exclusiveMinimum: 0, description: "How long it takes, in ms (default: the primitive's)." },
          ease: easeSchema,
          repeat: { type: "integer", minimum: 1, description: "Emphasis only: plays it this many whole times (default 1); it takes ms × repeat in all." },
          alternate: { type: "boolean", description: "Emphasis only, with repeat: every other cycle runs backwards." },
          box: {
            type: "array",
            items: { type: "number" },
            minItems: 4,
            maxItems: 4,
            description: "The element's [x, y, width, height] in the viewBox's units, for primitives that need its centre (needsBox) when Flair cannot measure it (text).",
          },
        },
        required: ["primitive", "target"],
        additionalProperties: false,
      },
      run: (editor, p: { primitive: string; target: string; params?: Record<string, unknown>; step?: number; delay?: number; ms?: number; ease?: SvgEase; repeat?: number; alternate?: boolean; box?: [number, number, number, number] }) => {
        const result = editor.applyPrimitive(p);
        done(result);
        return { ok: true, tag: result.tag, added: result.added, elements: result.elements, issues: editor.getState().issues };
      },
    },
    {
      id: "primitive.remove",
      label: "Remove motion primitive",
      group: "Primitives",
      description: "Takes off everything one use of a primitive added (by the tag primitive.apply returned, see primitive.applied), as one undo step; the element is put back as it was.",
      params: {
        type: "object",
        properties: { tag: { type: "string", description: 'The use\'s tag, e.g. "entrance.pop@logo".' } },
        required: ["tag"],
        additionalProperties: false,
      },
      run: (editor, p: { tag: string }) => {
        const result = editor.removePrimitive(p?.tag);
        done(result);
        return { ok: true, removed: result.removed, issues: editor.getState().issues };
      },
    },
    {
      id: "effect.rename",
      label: "Rename effect",
      group: "Effect",
      params: { type: "object", properties: { name: { type: "string" } }, required: ["name"], additionalProperties: false },
      run: (editor, p: { name: string }) => done(editor.rename(p.name)),
    },
    {
      id: "values.set",
      label: "Set values",
      group: "Values",
      description: "Sets control values by name, all or nothing. A keyframed control (or any, while recording) gets a keyframe at the playhead instead.",
      params: {
        type: "object",
        properties: { values: { type: "object", additionalProperties: valueSchema, description: "Control name → value." } },
        required: ["values"],
        additionalProperties: false,
      },
      run: (editor, p: { values: Record<string, unknown> }) => done(editor.setValues(p.values)),
    },
    {
      id: "items.set",
      label: "Set montage items",
      group: "Values",
      keywords: ["montage", "screenshots", "gallery", "devices", "media", "list"],
      description: `For a montage (an effect with items, catalog.search category "montage"): its list of pictures in order, each an image URL (or data: URL) or SVG markup, with an optional device (${DEVICE_KINDS.join(", ")}) and label. A shader montage fills its slots with the first items, how many it shows, and each item's device; the rest of a long list comes in as it plays on a page (mountEffect with the same list), and here the document keeps the first items. A vector montage (kind "vector") draws every item, so its picture follows the count; it shows SVG markup and data:image/… URLs only. All or nothing.`,
      params: {
        type: "object",
        properties: {
          items: {
            type: "array",
            minItems: 1,
            items: {
              type: "object",
              properties: {
                image: { type: "string", description: "The picture's URL (or data: URL)." },
                svg: { type: "string", description: "SVG markup, instead of image (a logo, an icon)." },
                label: { type: "string", description: "A caption; vector montages show it." },
                device: { type: "string", enum: [...DEVICE_KINDS] },
              },
              additionalProperties: false,
            },
          },
        },
        required: ["items"],
        additionalProperties: false,
      },
      run: (editor, p: { items: { image?: string; svg?: string; label?: string; device?: string }[] }) => {
        const { document: doc, controls } = editor.getState();
        const spec = doc.basedOn ? getEffect(doc.basedOn)?.items : undefined;
        const montages = findEffects({ category: "montage" }).map((e) => e.id).join(", ");
        if (!spec) throw new Error(`"${doc.name}" is not a montage, so it takes no items; montages are ${montages} (catalog.search with category "montage", then effect.load). Give a picture to an image control with values.set.`);
        const missing = [...(spec.list ? [spec.list] : []), ...spec.slots, ...(spec.devices ?? []), ...(spec.count ? [spec.count] : [])].filter((name) => !controls.some((c) => c.name === name));
        if (missing.length) throw new Error(`"${doc.name}" was edited and no longer has the controls its items go in (${missing.join(", ")}); load "${doc.basedOn}" again with effect.load, or set its image controls with values.set.`);
        // The same check and filling as a scene layer's items (set_layer_items).
        const filled = montageValues(doc.basedOn!, spec, p.items);
        if (!filled.ok) throw new Error(filled.issues.join(" "));
        done(editor.setValues(filled.values));
        return { ok: true, shown: filled.shown, of: p.items.length, issues: editor.getState().issues };
      },
    },
    {
      id: "lut.load",
      label: "Load a .cube LUT",
      group: "Values",
      keywords: ["lut", "cube", "3d lut", "colour grade", "color grade", "look"],
      description:
        'Grades with a colour LUT from a .cube file: give the file\'s text as `cube`. It is read (3D or 1D, with its DOMAIN), laid out as a LUT image and put in the effect\'s LUT control (`control`, default "uLut"), with its layout set to tiles. Load "image-lut-grade" first (effect.load); it then grades its picture with the LUT, `interpolation` "tetrahedral" (as grading apps do) or "trilinear". A file it cannot read is refused with the line and what was wrong, and nothing changes. Returns the LUT\'s title and sizes, not the image.',
      params: {
        type: "object",
        properties: {
          cube: { type: "string", minLength: 1, description: "The .cube file's text, from TITLE / LUT_3D_SIZE through its colour rows." },
          control: { type: "string", description: 'The image control the LUT goes in; default "uLut".' },
          interpolation: { type: "string", enum: ["trilinear", "tetrahedral"], description: "How colours between lattice points are found, for effects with an Interpolation control." },
        },
        required: ["cube"],
        additionalProperties: false,
      },
      run: (editor, p: { cube: string; control?: string; interpolation?: "trilinear" | "tetrahedral" }) => {
        const { document: doc, controls } = editor.getState();
        const name = p.control ?? "uLut";
        const control = controls.find((c) => c.name === name);
        if (!control || control.type !== "sampler2D") {
          const images = controls.filter((c) => c.type === "sampler2D").map((c) => c.name);
          throw new Error(
            control
              ? `"${name}" is a ${control.type} control, not an image control, so it cannot hold a LUT${images.length ? `; "${doc.name}" has image controls ${images.join(", ")}` : ""}.`
              : `"${doc.name}" has no "${name}" control to hold a LUT. Load "image-lut-grade" with effect.load first${images.length ? `, or name one of its image controls (${images.join(", ")}) as control` : ""}.`,
          );
        }
        if (p.interpolation && !controls.some((c) => c.name === "uInterpolation")) throw new Error(`"${doc.name}" has no Interpolation control (uInterpolation), so it cannot take interpolation "${p.interpolation}"; leave it out, or load "image-lut-grade".`);
        let lut: CubeLut;
        let image: LutImage;
        try {
          lut = parseCubeLut(p.cube);
          image = cubeLutImage(lut);
        } catch (err) {
          throw new Error(`The LUT could not be read: ${(err as Error).message}`);
        }
        const values: Record<string, unknown> = { [name]: lutImageDataUrl(image) };
        if (controls.some((c) => c.name === "uLutLayout")) values.uLutLayout = 0;
        if (p.interpolation) values.uInterpolation = p.interpolation === "tetrahedral" ? 1 : 0;
        done(editor.setValues(values));
        return {
          ok: true,
          ...(lut.title !== undefined ? { title: lut.title } : {}),
          dimensions: lut.dimensions,
          size: lut.size,
          latticeShown: image.size,
          resampled: image.resampled,
          ...(lut.skipped.length ? { skippedKeywords: lut.skipped.slice(0, 5), skippedTotal: lut.skipped.length } : {}),
          issues: editor.getState().issues,
        };
      },
    },
    {
      id: "ui.setData",
      label: "Set component data",
      group: "Values",
      keywords: ["ui", "component", "props", "data", "state", "typed"],
      description:
        "For an effect offered as a UI component (catalog.search with ui true or a component type; each result names its `ui` type): sets its controls from typed data, by the props and state its contract names (gauge: {value, max, unit, label}; stat-cards: {items: [{value, label}]}; toggle-switch: {checked}), checked against the contract first and refused, all or nothing, with a sentence naming what does not fit. Props left out keep their values. Returns {implements, set: the controls it set, state: the controlled state it took}. effect.describe shows the controls; a page passes the same data to mountEffect's `data`.",
      params: {
        type: "object",
        properties: { data: { type: "object", description: "Prop (or state) name → value, as the component's contract takes them." } },
        required: ["data"],
        additionalProperties: false,
      },
      run: (editor, p: { data: Record<string, unknown> }) => {
        const { document: doc, controls } = editor.getState();
        const effect = doc.basedOn ? getEffect(doc.basedOn) : undefined;
        const components = uiComponentTypes().join(", ");
        if (!effect || !effectUi(effect)) {
          throw new Error(`"${doc.name}" is not offered as a UI component, so it takes no typed data; set its controls with values.set, or load a component (catalog.search with ui true, or one of ${components}, then effect.load).`);
        }
        if (!effectUi(effect, controls)) {
          throw new Error(`"${doc.name}" was edited and no longer has the controls its UI bindings fill; load "${effect.id}" again with effect.load, or set its controls with values.set.`);
        }
        if (!p?.data || typeof p.data !== "object" || Array.isArray(p.data)) throw new Error(`data must be an object of "${effect.id}"'s props, like ${JSON.stringify(effectUi(effect)!.ui.example ?? {})}.`);
        const { values, state } = uiValues(effect, p.data);
        done(editor.setValues(values));
        return { ok: true, implements: effectUi(effect)!.ui.implements, set: Object.keys(values), state, issues: editor.getState().issues };
      },
    },
    {
      id: "values.reset",
      label: "Reset values",
      group: "Values",
      description: "Puts controls back to their defaults: the named ones, or all.",
      params: { type: "object", properties: { names: { type: "array", items: { type: "string" } } }, additionalProperties: false },
      run: (editor, p: { names?: string[] }) => done(editor.resetValues(p?.names)),
    },
    {
      id: "values.randomize",
      label: "Randomize values",
      group: "Values",
      keywords: ["shuffle", "surprise", "explore"],
      params: { type: "object", properties: { names: { type: "array", items: { type: "string" } } }, additionalProperties: false },
      run: (editor, p: { names?: string[] }) => done(editor.randomize(p?.names)),
    },
    {
      id: "preset.apply",
      label: "Apply preset",
      group: "Presets",
      params: { type: "object", properties: { name: { type: "string" } }, required: ["name"], additionalProperties: false },
      run: (editor, p: { name: string }) => done(editor.applyPreset(p.name)),
    },
    {
      id: "preset.save",
      label: "Save preset",
      group: "Presets",
      description: "Saves the values at the playhead (all, or the named controls) as a preset.",
      params: {
        type: "object",
        properties: { name: { type: "string" }, names: { type: "array", items: { type: "string" } } },
        required: ["name"],
        additionalProperties: false,
      },
      run: (editor, p: { name: string; names?: string[] }) => done(editor.savePreset(p.name, p.names)),
    },
    {
      id: "preset.delete",
      label: "Delete preset",
      group: "Presets",
      params: { type: "object", properties: { name: { type: "string" } }, required: ["name"], additionalProperties: false },
      run: (editor, p: { name: string }) => done(editor.deletePreset(p.name)),
    },
    {
      id: "keyframe.set",
      label: "Set keyframe",
      group: "Keyframes",
      description: "Keyframes a control at a time (ms). Without a value, keyframes its current value there. The easing shapes the segment leaving this keyframe.",
      params: {
        type: "object",
        properties: { name: { type: "string" }, time: { type: "number", minimum: 0 }, value: valueSchema, easing: easingSchema },
        required: ["name", "time"],
        additionalProperties: false,
      },
      run: (editor, p: { name: string; time: number; value?: unknown; easing?: Easing }) => done(editor.setKeyframe(p.name, p.time, p.value, p.easing)),
    },
    {
      id: "keyframe.remove",
      label: "Delete keyframe",
      group: "Keyframes",
      params: { type: "object", properties: { name: { type: "string" }, time: { type: "number" } }, required: ["name", "time"], additionalProperties: false },
      run: (editor, p: { name: string; time: number }) => done(editor.removeKeyframe(p.name, p.time)),
    },
    {
      id: "keyframe.setEasing",
      label: "Set keyframe easing",
      group: "Keyframes",
      params: {
        type: "object",
        properties: { name: { type: "string" }, time: { type: "number" }, easing: easingSchema },
        required: ["name", "time", "easing"],
        additionalProperties: false,
      },
      run: (editor, p: { name: string; time: number; easing: Easing }) => done(editor.setKeyframeEasing(p.name, p.time, p.easing)),
    },
    {
      id: "keyframe.setTrack",
      label: "Set keyframes",
      group: "Keyframes",
      description: "Replaces all of a control's keyframes at once (an empty list removes them). Times are ms; each easing shapes the segment leaving its keyframe.",
      params: {
        type: "object",
        properties: {
          name: { type: "string" },
          keyframes: {
            type: "array",
            items: {
              type: "object",
              properties: { time: { type: "number", minimum: 0 }, value: valueSchema, easing: easingSchema },
              required: ["time", "value"],
            },
          },
        },
        required: ["name", "keyframes"],
        additionalProperties: false,
      },
      run: (editor, p: { name: string; keyframes: { time: number; value: unknown; easing?: unknown }[] }) => done(editor.setTrack(p.name, { keyframes: p.keyframes })),
    },
    {
      id: "keyframe.clear",
      label: "Clear keyframes",
      group: "Keyframes",
      description: "Removes a control's keyframes; it keeps the value it has at the playhead.",
      params: { type: "object", properties: { name: { type: "string" } }, required: ["name"], additionalProperties: false },
      run: (editor, p: { name: string }) => done(editor.clearTrack(p.name)),
    },
    {
      id: "timeline.setTiming",
      label: "Set timing",
      group: "Timeline",
      params: {
        type: "object",
        properties: { duration: { type: "number", exclusiveMinimum: 0, description: "Ms." }, loop: { type: "boolean" } },
        additionalProperties: false,
      },
      run: (editor, p: { duration?: number; loop?: boolean }) => done(editor.setTiming(p ?? {})),
    },
    {
      id: "timeline.play",
      label: "Play",
      group: "Timeline",
      run: (editor) => editor.play(),
    },
    {
      id: "timeline.pause",
      label: "Pause",
      group: "Timeline",
      run: (editor) => editor.pause(),
    },
    {
      id: "timeline.toggle",
      label: "Play / pause",
      group: "Timeline",
      shortcut: "Space",
      run: (editor) => editor.toggle(),
    },
    {
      id: "timeline.seek",
      label: "Go to time",
      group: "Timeline",
      params: { type: "object", properties: { time: { type: "number", minimum: 0, description: "Ms." } }, required: ["time"], additionalProperties: false },
      run: (editor, p: { time: number }) => editor.seek(p.time),
    },
    {
      id: "timeline.stop",
      label: "Stop",
      group: "Timeline",
      run: (editor) => editor.stop(),
    },
    {
      id: "timeline.toggleRecording",
      label: "Record keyframes",
      group: "Timeline",
      description: "While recording, changing a value keyframes it at the playhead.",
      run: (editor) => editor.setRecording(!editor.getState().recording),
    },
  ];
}
