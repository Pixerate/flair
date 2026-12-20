import { controlValue, parseControls, type ControlDef, type ControlValue } from '../shader/controls.js';
import { ManualClock } from '../time/clock.js';
import { cameraSamples, sceneStage } from './cameratrack.js';
import type { SceneElement } from './geometry.js';
import { resolveSceneAssets } from './assets.js';
import { montageValues } from '../catalog/montage.js';
import { getTimingEffect, timingValues } from '../catalog/timing.js';
import { isAsset, isSlot, layerTiming, subjectKind, TRANSITION_CONTROLS, type SceneSubject, type SubjectResolver, type SubjectSlot } from './layers.js';
import { MemorySceneBoard, playScene, type ActiveLayer } from './player.js';
import { SCENE_PLAN_VERSION, type PlanDraw, type PlanFilter, type PlanLayer, type PlanPlacement, type PlanShot, type PlanTiming, type PlanTransition, type ScenePlan } from './plan-types.js';
import { sceneTimeline } from './timeline.js';
import type { Scene } from './types.js';
import type { SceneIssue } from './validate.js';

export * from './plan-types.js';

export interface ScenePlanOptions {
  /** Subjects for the scene's slots, written as the scene would (a live `<video>` is given to the player instead). */
  subjects?: Record<string, SceneSubject>;
  /** The rate the camera is keyed at (default 30). */
  fps?: number;
  /**
   * The host's asset library: turns each `{ "asset": ref }` subject into an
   * SVG or a picture. An asset it cannot resolve (or any asset, without
   * one) is left out of the plan with a note.
   */
  resolveAsset?: SubjectResolver;
}

/** Records the elements' and layers' state at every step `playScene` takes. */
class RecordingBoard extends MemorySceneBoard {
  readonly elementKeys = new Map<string, { ms: number; element: SceneElement | null }[]>();
  readonly layerTracks = new Map<string, { ms: number; values: Record<string, number> }[]>();
  private last = new Map<string, string>();

  setLayers(layers: readonly ActiveLayer[], ms: number): void {
    super.setLayers(layers);
    const now = new Map(this.elements().map((e) => [e.id, e]));
    for (const id of new Set([...this.last.keys(), ...now.keys()])) {
      const el = now.get(id);
      const json = el ? JSON.stringify(el) : 'null';
      if (this.last.get(id) === json || (!el && !this.last.has(id))) continue;
      const keys = this.elementKeys.get(id) ?? [];
      keys.push({ ms, element: el ? { ...el } : null });
      this.elementKeys.set(id, keys);
      if (el) this.last.set(id, json);
      else this.last.delete(id);
    }
    for (const layer of layers) {
      const changed = Object.fromEntries(Object.entries(layer.values).filter(([k, v]) => typeof v === 'number' && layer.layer.values?.[k] !== v)) as Record<string, number>;
      if (!Object.keys(changed).length) continue;
      const track = this.layerTracks.get(layer.key) ?? [];
      if (JSON.stringify(track.at(-1)?.values) !== JSON.stringify(changed)) track.push({ ms, values: changed });
      this.layerTracks.set(layer.key, track);
    }
  }
}

type Lazy = typeof import('../catalog/lazy.js');
type Meta = NonNullable<ReturnType<Lazy['getEffectMeta']>>;

/** The image control a subject goes in, as `subjectValues` picks it: a picture or SVG in the first image control, a video in a picture control, words in a mask or text one. */
function imageControlFor(meta: Pick<Meta, 'inputs'>, kind: string): string | undefined {
  const images = meta.inputs.images;
  const slot = kind === 'text' ? images.find((x) => x.wants !== 'picture') : kind === 'video' ? images.find((x) => x.wants === 'picture') : images[0];
  return slot?.name;
}

/** Every control's value from a preset and given values over the defaults. */
function resolved(controls: readonly ControlDef[], preset: Record<string, ControlValue> | undefined, values: Record<string, ControlValue> | undefined, leaveOut: readonly string[]) {
  const merged = { ...preset, ...values };
  return Object.fromEntries(controls.filter((c) => !leaveOut.includes(c.name)).map((c) => [c.name, controlValue(c, merged)]));
}

/**
 * Works out a scene's {@link ScenePlan}: plays it on a manual clock to key
 * its elements and behaviors, keys its camera at `fps`, and loads the
 * catalog effects its layers and transitions use (on demand, from the lazy
 * catalog), resolving their presets and values.
 */
export async function scenePlan(given: Scene, options: ScenePlanOptions = {}): Promise<ScenePlan> {
  const assets = await resolveSceneAssets(given, options.resolveAsset);
  const scene = assets.scene;
  const fps = options.fps ?? 30;
  const stage = sceneStage(scene);
  const timeline = sceneTimeline(scene);
  const notes: string[] = assets.issues.map((i) => `Shot ${i.shot}: ${i.message}`);

  // Play it to see where everything is at each step.
  const board = new RecordingBoard(stage);
  const clock = new ManualClock();
  let done = false;
  const played = playScene(scene, board, clock, options.subjects ? { subjects: options.subjects } : {}).finally(() => (done = true));
  for (let i = 0; i < 100000 && !done; i++) await clock.advance(50);
  await played;

  const ids = new Set<string>();
  for (const t of timeline.layers) if (typeof t.layer.effect === 'string') ids.add(t.layer.effect);
  for (const t of timeline.layers) for (const f of Array.isArray(t.layer.then) ? t.layer.then : []) if (typeof f?.effect === 'string') ids.add(f.effect);
  for (const t of timeline.transitions) ids.add(t.transition.effect);
  const lazy: Lazy | undefined = ids.size ? await import('../catalog/lazy.js') : undefined;
  const effects = new Map<string, { meta: Meta; def: import('../catalog/types.js').EffectDefinition }>();
  for (const id of ids) {
    const meta = lazy!.getEffectMeta(id);
    if (!meta || meta.kind === 'camera' || meta.kind === 'timing' || meta.kind === 'text-treatment') {
      notes.push(`There is no catalog effect "${id}" for a layer; it is left out.`);
      continue;
    }
    effects.set(id, { meta, def: await lazy!.loadEffect(id) });
  }
  const { renderVectorEffect } = await import('../catalog/types.js');
  const presetOf = (def: { presets?: readonly { name: string; values: Record<string, ControlValue> }[] }, name: unknown) =>
    typeof name === 'string' ? def.presets?.find((p) => p.name === name)?.values : undefined;

  const fill = (subject: unknown): SceneSubject | SubjectSlot | undefined => {
    if (isSlot(subject)) return options.subjects?.[subject.slot] ?? subject;
    // An asset left unresolved (noted above) shows nothing.
    if (isAsset(subject)) return undefined;
    return subject as SceneSubject | undefined;
  };

  const layers: PlanLayer[] = [];
  for (const t of timeline.layers) {
    const { layer } = t;
    const subject = fill(layer.subject);
    const kind = subject && !isSlot(subject) ? subjectKind(subject) : undefined;
    let draw: PlanDraw | undefined;
    if (typeof layer.source === 'string') {
      const controls = parseControls(layer.source);
      const images = controls.filter((c) => c.type === 'sampler2D');
      const subjectControl = subject ? images[0]?.name : undefined;
      draw = { kind: 'shader', source: layer.source, values: resolved(controls, undefined, layer.values, subjectControl ? [subjectControl] : []), transparent: false, ...(subjectControl ? { subjectControl } : {}) };
    } else if (typeof layer.effect === 'string') {
      const found = effects.get(layer.effect);
      if (!found) continue;
      const { meta, def } = found;
      // A montage's items become values: its first items in its slots, or a vector montage's whole list.
      const spec = meta.inputs.items;
      let itemValues: Record<string, ControlValue> = {};
      if (spec && Array.isArray(layer.items)) {
        const filled = montageValues(def.id, spec, layer.items);
        if (!filled.ok) notes.push(`Layer "${t.key}"'s items are left out: ${filled.issues.join(' ')}`);
        else {
          itemValues = filled.values;
          if (layer.items.length > filled.shown && spec.cycle === 'swap') notes.push(`Layer "${t.key}" shows the first ${filled.shown} of its ${layer.items.length} items (a scene does not rotate them in); give later shots their own layers for the rest.`);
          if (spec.cycle === 'carousel' && layer.items.length > 2) notes.push(`Layer "${t.key}" swaps between its first 2 of ${layer.items.length} items (a scene does not rotate them in); give later shots their own layers for the rest.`);
        }
      }
      if (def.kind === 'shader') {
        const subjectControl = subject ? imageControlFor(meta, kind ?? 'image') : undefined;
        draw = {
          kind: 'shader',
          effect: def.id,
          source: def.source,
          values: resolved(meta.controls, presetOf(def, layer.preset), { ...layer.values, ...itemValues }, subjectControl ? [subjectControl] : []),
          transparent: !!def.transparent,
          ...(subjectControl ? { subjectControl } : {}),
        };
      } else if (def.kind === 'vector') {
        const values = resolved(meta.controls, presetOf(def, layer.preset), { ...layer.values, ...itemValues }, []);
        if (kind === 'text') {
          const copy = meta.inputs.texts.find((x) => x.holds === 'copy');
          if (copy) values[copy.name] = (subject as { text: string }).text;
        } else if (isSlot(subject)) notes.push(`Layer "${t.key}" takes its words from the slot "${subject.slot}", which was not filled when the plan was made; it shows its default words.`);
        draw = { kind: 'vector', effect: def.id, motion: renderVectorEffect(def, values), holdMs: def.hold ?? 600 };
      }
    } else {
      draw = { kind: 'picture' };
    }
    if (!draw) continue;
    if (isSlot(subject)) notes.push(`Layer "${t.key}" shows the slot "${subject.slot}", which the player fills (it was not given when the plan was made).`);
    let timing: PlanTiming | undefined;
    const retime = layerTiming(layer);
    if (retime) {
      const effect = getTimingEffect(retime.effect);
      const checked = effect && timingValues(effect, { ...(retime.preset !== undefined ? { preset: retime.preset } : {}), ...(retime.values ? { values: retime.values } : {}) });
      if (!effect) notes.push(`Layer "${t.key}" names "${retime.effect}" as its timing, which is not a timing effect; its video plays as it is.`);
      else if (kind !== undefined && kind !== 'video') notes.push(`Layer "${t.key}" retimes its subject with "${effect.id}", but the subject is not a video; it is shown as it is.`);
      else {
        if (checked!.issues.length) notes.push(`Layer "${t.key}"'s timing: ${checked!.issues.join(' ')} Those values keep their defaults.`);
        timing = { effect: effect.id, values: checked!.values };
      }
    }
    // Filters over what it draws: each a catalog picture filter, reading the picture before.
    const then: PlanFilter[] = [];
    for (const [i, f] of (Array.isArray(layer.then) ? layer.then : []).entries()) {
      const found = typeof f?.effect === 'string' ? effects.get(f.effect) : undefined;
      const input = found?.def.kind === 'shader' ? found.meta.inputs.images.find((x) => x.wants === 'picture')?.name : undefined;
      if (!found || found.def.kind !== 'shader' || !input) {
        notes.push(`Layer "${t.key}"'s filter ${i + 1}${typeof f?.effect === 'string' ? ` ("${f.effect}")` : ''} is not a catalog shader that takes a picture; it is left out.`);
        continue;
      }
      then.push({ effect: found.def.id, source: found.def.source, values: resolved(found.meta.controls, presetOf(found.def, f.preset), f.values, [input]), input });
    }
    const place: PlanPlacement = layer.rect ? { rect: { ...layer.rect } } : layer.ids ? { ids: [...layer.ids], padding: layer.padding ?? 0 } : { screen: true };
    const tracks = board.layerTracks.get(t.key);
    layers.push({
      key: t.key,
      shot: t.shot,
      role: t.role,
      startMs: t.startMs,
      endMs: t.endMs,
      opacity: typeof layer.opacity === 'number' ? layer.opacity : 1,
      fade: typeof layer.fade === 'number' ? layer.fade : 0,
      place,
      ...(!('screen' in place) && typeof layer.radius === 'number' && layer.radius > 0 ? { radius: layer.radius } : {}),
      ...(!('screen' in place) && layer.shadow && typeof layer.shadow === 'object'
        ? { shadow: { color: typeof layer.shadow.color === 'string' ? layer.shadow.color : 'rgba(0,0,0,0.5)', blur: typeof layer.shadow.blur === 'number' ? layer.shadow.blur : 40, x: typeof layer.shadow.x === 'number' ? layer.shadow.x : 0, y: typeof layer.shadow.y === 'number' ? layer.shadow.y : 0 } }
        : {}),
      draw,
      ...(subject !== undefined ? { subject } : {}),
      ...(timing ? { timing } : {}),
      ...(tracks?.length ? { tracks } : {}),
      ...(then.length ? { then } : {}),
    });
  }

  const transitions: PlanTransition[] = [];
  for (const t of timeline.transitions) {
    const found = effects.get(t.transition.effect);
    if (!found || found.def.kind !== 'shader') continue;
    const { meta, def } = found;
    if (t.overlay && !meta.controls.some((c) => c.name === TRANSITION_CONTROLS.progress)) {
      notes.push(`Shot ${t.shot + 1}'s overlay transition "${def.id}" has no "${TRANSITION_CONTROLS.progress}" control to play it across the cut; it is left out.`);
      continue;
    }
    const values = resolved(meta.controls, presetOf(def, t.transition.preset), t.transition.values, [TRANSITION_CONTROLS.from, TRANSITION_CONTROLS.to]);
    if (meta.controls.some((c) => c.name === TRANSITION_CONTROLS.animate)) values[TRANSITION_CONTROLS.animate] = false;
    transitions.push({
      shot: t.shot,
      startMs: t.startMs,
      ms: t.ms,
      draw: { kind: 'shader', effect: def.id, source: def.source, values, transparent: !!def.transparent },
      controls: TRANSITION_CONTROLS,
      ...(t.overlay ? { overlay: { ...t.overlay, overscan: { ...t.overlay.overscan }, cutMs: t.cutMs } } : {}),
    });
  }

  let title: string | undefined;
  let caption: string | undefined;
  const shots = timeline.shots.map((entry): PlanShot => {
    title = entry.shot.title ?? title;
    caption = entry.shot.caption ?? caption;
    return { index: entry.index, startMs: entry.startMs, moveMs: entry.moveMs, holdMs: entry.holdMs, ...(title !== undefined ? { title } : {}), ...(caption !== undefined ? { caption } : {}) };
  });

  return {
    version: SCENE_PLAN_VERSION,
    name: scene.name,
    ...(scene.title ? { title: scene.title } : {}),
    stage,
    durationMs: timeline.durationMs,
    fps,
    shots,
    camera: cameraSamples(scene, fps, 1).map((s) => ({ ms: Math.round((s.frame / fps) * 1000 * 1000) / 1000, view: s.view })),
    elements: [...board.elementKeys].map(([id, keys]) => ({ id, keys })),
    layers,
    transitions,
    notes,
  };
}

/**
 * Warnings for an alpha render when the plan contains full-frame opaque
 * shader layers (which cover the canvas opaquely even when the backdrop is
 * cleared). Only flags layers reliably known to be full-frame and opaque.
 */
export function opaqueAlphaWarnings(plan: ScenePlan): SceneIssue[] {
  const warnings: SceneIssue[] = [];
  for (const layer of plan.layers) {
    if ('screen' in layer.place && layer.place.screen && layer.draw.kind === 'shader' && !layer.draw.transparent && layer.opacity >= 1) {
      const what = layer.draw.effect ? `"${layer.draw.effect}"` : 'custom shader';
      warnings.push({
        shot: layer.shot + 1,
        message: `Layer "${layer.key}" is a full-frame opaque shader (${what}), so frames while it plays will be opaque even with alpha enabled.`,
      });
    }
  }
  return warnings;
}
