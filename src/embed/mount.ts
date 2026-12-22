/**
 * The embed core: everything `@pixerate/flair/embed` does with an effect it
 * has been handed, without the catalog's list of effects, so the lazy entry
 * (`@pixerate/flair/embed/lazy`) can share it while loading effects one by
 * one. Effects by id are looked up by the entries.
 *
 * @internal
 */

import { CAMERA_PREVIEW_SOURCE, cameraPreviewLength, cameraPreviewValues } from "../catalog/camera.js";
import { drawsAlpha, effectControls, effectDefaults, effectInputs, shaderRestTime } from "../catalog/core.js";
import { DEVICE_KINDS, deviceIndex, type DeviceKind } from "../catalog/devices.js";
import { SAMPLE_IMAGES, svgMarkupUrl, textImage } from "../catalog/images.js";
import type { ImageSlot, TextSlot } from "../catalog/inputs.js";
import { renderVectorEffect, type CameraEffect, type EffectDefinition, type EffectItems, type ShaderEffect, type VectorEffect, type VectorItem } from "../catalog/types.js";
import { effectUi, scrubRangeIssue, uiValues, type EffectUiHint, type JsonValue } from "../catalog/ui-hints.js";
import { resolveAsset as resolveOne } from "../scene/assets.js";
import type { SubjectResolver } from "../scene/layers.js";
import type { AudioSource } from "../shader/audio.js";
import type { ControlValue } from "../shader/controls.js";
import { holdsStill, ShaderRenderer } from "../shader/renderer.js";
import { preloadImages, type LiveSource } from "../shader/textures.js";
import { SvgPlayer, svgDuration } from "../vector/svg.js";
import { startMontage, type MontageItem, type MontageOptions } from "./montage.js";
import { createClipFootageSampler, createFootageSampler, type ClipFootageSampler, type FootageSampler } from "./footage.js";
import type { mountTiming, previewFootage } from "./timing.js";
import type { previewTextTreatment } from "./treatment.js";

/**
 * How the core mounts the kinds most pages never draw (a timing effect's
 * retimed footage, a text treatment's preview), handed in by the entry: the
 * full entry imports them, the lazy one loads them when one is mounted.
 */
export interface KindMounters {
  mountTiming: typeof mountTiming;
  previewTextTreatment: typeof previewTextTreatment;
  /** The clip a multi-frame video shader plays on when it is given no video. */
  previewFootage?: typeof previewFootage;
}

/**
 * Pixels of the preview clip a multi-frame video shader plays on without a
 * video: as wide as `host` shows it (up to 640), 16:9, so a small card does
 * not upload large frames for every earlier frame it shows.
 */
function footagePreviewSize(host: HTMLElement): [number, number] {
  const ratio = typeof devicePixelRatio === "number" ? devicePixelRatio : 1;
  const width = Math.round(Math.min(640, Math.max(320, (host.clientWidth || 640) * ratio)));
  return [width, Math.round((width * 9) / 16)];
}

/**
 * What an effect is applied to:
 * - `{ image }`: a picture's URL (or `data:` URL).
 * - `{ video }`: a playing `<video>` (or a canvas), shown live.
 * - `{ svg }`: an SVG, as markup (`"<svg …>"`) or a URL; drawn as a picture, keeping its transparency.
 * - `{ text }`: words, for a vector effect's text, or drawn with `textImage` for a shader's text or mask.
 * - `{ path }`: SVG path data (`d`), for a shape control.
 * - `{ asset }`: artwork from the host's library by reference
 *   (`"pixerate:cat-heart"`), which `MountOptions.resolveAsset` turns into
 *   an `{ svg }` or `{ image }`.
 * - `{ audio }`: sound for an audio-reactive shader (`iAudio`, `iSpectrum`,
 *   `iBeat`): a playing `<audio>` or `<video>` (still heard), a microphone's
 *   `MediaStream` (not played back) or a Web Audio node. See
 *   `ShaderRenderer.setAudioSource`; to record, pass `audio` to `recordEffect`.
 */
export type EffectSubject =
  | ({ image: string } & MontageItemMeta)
  | ({ video: LiveSource } & MontageItemMeta)
  | ({ svg: string } & MontageItemMeta)
  | { text: string; font?: string; weight?: number | string }
  | { path: string }
  | { asset: string }
  | { audio: AudioSource };

/**
 * What a piece of media in a montage's list can say about itself (see
 * `EffectItems`); effects that take one subject ignore it.
 */
export interface MontageItemMeta {
  /** The device it is a screenshot of, for montages with device frames: `phone`, `tablet`, `laptop`, `desktop`, `watch` or `browser`. */
  device?: DeviceKind;
  /** A caption or label for it (for the host page's own copy; see `MountOptions.onItem`). */
  label?: string;
  /** The point to keep in view when it is cropped, 0–1 from the top left (reserved for montages that crop to it). */
  focus?: readonly [number, number];
  /** Ms it stays before the next item comes in (overrides `itemDuration`). */
  duration?: number;
}

/** What a subject becomes for an effect: control values, live sources by image control, and the sound it hears. */
export interface SubjectValues {
  values: Record<string, ControlValue>;
  live: Record<string, LiveSource>;
  /** The sound, from an `{ audio }` subject. */
  audio?: AudioSource;
}

const META_KEYS = new Set(["font", "weight", "device", "label", "focus", "duration"]);
const kindOf = (subject: EffectSubject) => Object.keys(subject).find((k) => !META_KEYS.has(k)) as "image" | "video" | "svg" | "text" | "path" | "asset" | "audio";

const svgUrl = svgMarkupUrl;

function pick<T extends { name: string }>(slots: T[], wanted: (s: T) => boolean, name: string | undefined, effect: EffectDefinition, what: string): T {
  const slot = name ? slots.find((s) => s.name === name) : slots.find(wanted);
  if (!slot) {
    const names = slots.map((s) => s.name).join(", ");
    throw new Error(
      name
        ? `"${effect.id}" has no control "${name}" for ${what}${names ? `; it has ${names}` : ""}.`
        : `"${effect.id}" takes no ${what}; see effectInputs(effect).accepts, or findEffects({ accepts: [...] }) for effects that do.`,
    );
  }
  return slot;
}

/**
 * The control values (and live sources) that put `subject` in `effect`,
 * into the control named `slot` or the first that suits it: a picture or
 * SVG into an image control, a video into a picture control as a live
 * source, words into a vector effect's text or (drawn by `textImage`) a
 * shader's text or mask control, path data into a shape control. Several
 * subjects fill several controls in order (a transition's from and to).
 * Throws a sentence when the effect takes no such thing.
 */
export function subjectValues(effect: EffectDefinition, subject: EffectSubject | readonly EffectSubject[], slot?: string): SubjectValues {
  if (effect.items && slot === undefined) return itemValues(effect as EffectDefinition & { items: EffectItems }, Array.isArray(subject) ? subject : [subject as EffectSubject]);
  const out: SubjectValues = { values: {}, live: {} };
  const inputs = effectInputs(effect);
  const used = new Set<string>();
  if (effect.kind === "text-treatment")
    throw new Error(`"${effect.id}" is a text treatment: it draws over a host's own text, so it takes no subject. Put it over your text with mountTextTreatment(container, "${effect.id}") and play stages over rangeRects(range, container); mountEffect plays its scripted preview on a paragraph of its own.`);
  for (const s of Array.isArray(subject) ? subject : [subject as EffectSubject]) {
    const kind = kindOf(s);
    if (kind === "asset")
      throw new Error(`The subject is the asset "${(s as { asset: string }).asset}", which only the host's library can turn into artwork; pass resolveAsset to mountEffect, or resolve it first with resolveSubject().`);
    const free = <T extends { name: string }>(slots: T[]) => slots.filter((x) => !used.has(x.name));
    if (kind === "audio") {
      if (!inputs.accepts.includes("audio"))
        throw new Error(`"${effect.id}" does not react to sound; findEffects({ accepts: ["audio"] }) lists the effects that do.`);
      out.audio = (s as { audio: AudioSource }).audio;
      continue;
    }
    if (kind === "path" || (kind === "text" && effect.kind === "vector")) {
      const holds = kind === "path" ? "path" : "copy";
      const text = pick<TextSlot>(free(inputs.texts), (t) => t.holds === holds, slot, effect, kind === "path" ? "path data" : "text");
      out.values[text.name] = kind === "path" ? (s as { path: string }).path : (s as { text: string }).text;
      used.add(text.name);
      continue;
    }
    if (effect.kind === "timing" && kind !== "video")
      throw new Error(`"${effect.id}" is a timing effect: it retimes video footage, so give it { video: videoElement }, not ${{ svg: "an SVG", image: "an image", text: "words" }[kind as "svg" | "image" | "text"]}.`);
    if (effect.kind === "vector")
      throw new Error(`"${effect.id}" is a vector effect: it draws its own picture and takes words or path data (${inputs.accepts.join(", ") || "nothing"}), not ${{ svg: "an SVG", image: "an image", video: "a video" }[kind as "svg" | "image" | "video"]}.`);
    const wanted = (x: ImageSlot) =>
      kind === "text" ? x.wants !== "picture" : kind === "video" ? x.wants === "picture" : true;
    const image = pick<ImageSlot>(free(inputs.images), wanted, slot, effect, kind === "text" ? "text" : `${kind === "svg" ? "SVG" : kind}`);
    used.add(image.name);
    if (kind === "video") {
      if (!inputs.accepts.includes("video")) throw new Error(`"${effect.id}" is not made for video (video: "${inputs.video}"); give it a picture.`);
      out.live[image.name] = (s as { video: LiveSource }).video;
    } else if (kind === "text") {
      const t = s as { text: string; font?: string; weight?: number | string };
      out.values[image.name] = textImage(t.text, { ...(t.font ? { font: t.font } : {}), ...(t.weight !== undefined ? { weight: t.weight } : {}) });
    } else out.values[image.name] = kind === "svg" ? svgUrl((s as { svg: string }).svg) : (s as { image: string }).image;
  }
  return out;
}

/**
 * A montage's items as control values: the first items in its slots (a
 * carousel's shown and next), how many it shows, and each item's device.
 * Throws a sentence for a list too short or long, an item that is not a
 * picture, video or SVG, or a device that is not one of `DEVICE_KINDS`.
 */
function itemValues(effect: EffectDefinition & { items: EffectItems }, items: readonly EffectSubject[]): SubjectValues {
  const spec = effect.items;
  if (items.length < spec.min || items.length > spec.max)
    throw new Error(`"${effect.id}" is a montage that takes ${spec.min} to ${spec.max} items (pictures, videos or SVGs); it was given ${items.length}.`);
  const plain = { ...effect, items: undefined } as EffectDefinition;
  const out: SubjectValues = { values: {}, live: {} };
  items.forEach((item, i) => {
    const kind = kindOf(item);
    if (kind !== "image" && kind !== "video" && kind !== "svg" && kind !== "asset")
      throw new Error(`"${effect.id}" is a montage: its items are pictures, videos or SVGs ({ image }, { video }, { svg }), but item ${i + 1} is ${kind === "text" ? "words" : `a ${kind}`}.`);
    const device = (item as MontageItemMeta).device;
    if (device !== undefined && deviceIndex(device) === undefined)
      throw new Error(`Item ${i + 1} names the device ${JSON.stringify(device)}; devices are ${DEVICE_KINDS.join(", ")}.`);
  });
  if (spec.cycle === "repeat") {
    // A vector montage draws them all: its list control keeps them, pictures as data: URLs.
    out.values[spec.list!] = JSON.stringify(items.map((item, i) => vectorItem(effect, item, i)));
    return out;
  }
  const fill = (slot: string, item: EffectSubject) => {
    const one = subjectValues(plain, item, slot);
    Object.assign(out.values, one.values);
    Object.assign(out.live, one.live);
    const device = (item as MontageItemMeta).device;
    const at = spec.slots.indexOf(slot);
    const control = spec.devices?.[at];
    if (control && device) out.values[control] = deviceIndex(device)!;
  };
  if (spec.cycle === "carousel") {
    fill(spec.slots[0]!, items[0]!);
    fill(spec.slots[1]!, items[1 % items.length]!);
    if (spec.progress) out.values[spec.progress] = 0;
    // Given items, the effect follows them rather than its own preview loop.
    if (effectControls(effect).some((c) => c.name === "uAnimate")) out.values.uAnimate = false;
  } else {
    spec.slots.forEach((slot, i) => {
      if (i < items.length) fill(slot, items[i]!);
    });
  }
  if (spec.count) out.values[spec.count] = Math.min(items.length, spec.slots.length);
  return out;
}

/** A vector montage's item: an SVG or a `data:image/` picture, and its label. Throws a sentence for anything else. */
function vectorItem(effect: EffectDefinition, item: EffectSubject, i: number): VectorItem {
  const label = (item as MontageItemMeta).label;
  const out: VectorItem = label !== undefined ? { label } : {};
  if ("svg" in item) return { href: svgUrl(item.svg), ...out };
  if ("image" in item) {
    if (/^data:image\//i.test(item.image.trim())) return { href: item.image.trim(), ...out };
    throw new Error(`Item ${i + 1} of "${effect.id}" is the picture ${JSON.stringify(item.image.slice(0, 80))}; "${effect.id}" is a vector montage, drawn inside an SVG, which shows only pictures given as data:image/… URLs. Give it the SVG markup ({ svg }) or a data: URL, or use a shader montage for pictures by URL (findEffects({ category: "montage", kind: "shader" })).`);
  }
  if ("asset" in item) throw new Error(`Item ${i + 1} is the asset "${item.asset}", which only the host's library can turn into artwork; pass resolveAsset to mountEffect, or resolve it first with resolveSubject().`);
  throw new Error(`Item ${i + 1} of "${effect.id}" is a video; "${effect.id}" is a vector montage, which shows SVGs and data:image/… pictures, not video.`);
}

export interface MountOptions extends MontageOptions {
  /**
   * What to apply the effect to (see {@link EffectSubject}); several fill
   * several controls in order. For a montage (an effect with `items`): its
   * list of media, each with an optional `device`, `label` and `duration`;
   * more than it has slots come in as it plays (see `itemDuration`,
   * `overlap`, `shuffle`, `onItem`), and `setSubject` swaps the list.
   */
  subject?: EffectSubject | readonly EffectSubject[];
  /**
   * The host's asset library, for `{ asset }` subjects: each is resolved
   * (asynchronously; `ready()` waits for it) and applied as the `{ svg }` or
   * `{ image }` it gives. `ready()` rejects with a sentence when one cannot be resolved.
   */
  resolveAsset?: SubjectResolver;
  /** A preset by name, then these values, over the effect's defaults. */
  preset?: string;
  values?: Record<string, ControlValue>;
  /** Start playing at once (default true). */
  autoplay?: boolean;
  /** Class for the canvas (shaders) or the player's element (vector effects). */
  className?: string;
  /** Where pointer events are observed for shaders (`"canvas"` default, or `"window"` for interactive backdrops behind UI elements). */
  pointerScope?: "canvas" | "window";
  /** Pause while scrolled out of view (default true). */
  pauseWhenHidden?: boolean;
  /** Start again at the end (default true). For shaders with `uProgress`, false plays 0 → 1 once. */
  loop?: boolean;
  /** Wait to start playing until the element enters the viewport (default false). */
  playOnEnter?: boolean;
  /** Duration in ms for one-shot playback. */
  duration?: number;
  /**
   * For an effect offered as a UI component (one with `ui`, see `UI_HINTS`):
   * its typed data, by the props its `ui.contract.props` names
   * (`{ value: 72, max: 100, unit: "%", label: "CPU" }` for `gauge`), filling
   * the controls its bindings name over `preset` and `values`. Refused with
   * a sentence when a prop is unknown or does not fit.
   */
  data?: Readonly<Record<string, unknown>>;
  /**
   * For a UI component with controlled state (`toggle-switch`'s `checked`):
   * the state to show. Given, the host owns it: a click or key fires
   * `onEvent("change", { checked })` and changes nothing until the host
   * passes the new state (`setState`). Left out, the effect keeps its own
   * state, still firing `change` as it flips.
   */
  state?: Readonly<Record<string, JsonValue>>;
  /** For a UI component: called with each event its contract names (`"change"`, `{ checked: true }`). */
  onEvent?: (event: string, detail: Record<string, JsonValue>) => void;
  /** For a UI component whose name comes from `aria-label` (`ui.contract.a11y.labelFrom`): its accessible name. */
  label?: string;
  /**
   * When to show the effect at rest, still, instead of animating: `"user"`
   * (default) when the visitor prefers reduced motion; `"always"` always;
   * `"never"` never. A shader holds one rest frame (its `rest` time, or
   * `uProgress` 1 for a one-shot), a vector effect its last frame (one with
   * a pointer trigger still answers it), a UI component its rest state.
   */
  reducedMotion?: "user" | "always" | "never";
}

/** A running effect, from {@link mountEffect}. */
export interface MountedEffect {
  readonly effect: EffectDefinition;
  /** What it draws into: the shader's canvas, or the vector player's element. */
  readonly element: HTMLElement;
  /** The shader renderer, for a shader effect. */
  readonly renderer?: ShaderRenderer;
  /** The vector player, for a vector effect (replaced when values change). */
  readonly player?: SvgPlayer;
  /** Applies it to something else. */
  setSubject(subject: EffectSubject | readonly EffectSubject[]): void;
  /** Changes control values (merged over the current ones). */
  setValues(values: Record<string, ControlValue>): void;
  /**
   * Feeds a live `Float32Array` buffer to an `instances` control (`null`
   * goes back to the control's value): `count` items of the control's
   * stride, interleaved. Throws when the effect has no such control (only
   * shader effects that declare `// @instances` have one), naming the ones
   * it has. Pass the array again after refilling it in place.
   */
  setInstances(name: string, data: Float32Array | null, count?: number): void;
  play(): void;
  pause(): void;
  /** For a UI component: new typed data (see `MountOptions.data`), merged over the last. */
  setData?(data: Readonly<Record<string, unknown>>): void;
  /** For a UI component with controlled state: the state to show, animating to it (see `MountOptions.state`). */
  setState?(state: Readonly<Record<string, JsonValue>>): void;
  /** For a UI component with state: the state it shows now. */
  readonly state?: Readonly<Record<string, JsonValue>>;
  /** Stops it and removes what it drew. */
  dispose(): void;
  /** Settles once all textures/images and live sources are decoded and uploaded to the GPU. */
  ready(): Promise<void>;
  /**
   * For slideshows and transitions: smoothly transitions to the next subject,
   * preloading its images first to prevent black flickers.
   */
  transitionTo?(nextSubject: EffectSubject, options?: { duration?: number; easing?: (t: number) => number }): Promise<void>;
}

const asList = (subject: EffectSubject | readonly EffectSubject[]) => (Array.isArray(subject) ? subject : [subject as EffectSubject]);
const hasAsset = (subject: EffectSubject | readonly EffectSubject[] | undefined) => !!subject && asList(subject).some((s) => "asset" in s);

/**
 * `subject` with every `{ asset }` in it turned into the `{ svg }` or
 * `{ image }` that `resolve` gives. Rejects with a sentence naming an asset
 * the library does not have.
 */
export async function resolveSubject<S extends EffectSubject | readonly EffectSubject[]>(subject: S, resolve: SubjectResolver): Promise<S> {
  const out: EffectSubject[] = [];
  for (const s of asList(subject)) {
    if (!("asset" in s)) {
      out.push(s);
      continue;
    }
    const found = await resolveOne(s.asset, resolve);
    if (typeof found === "string") throw new Error(found);
    out.push(found);
  }
  return (Array.isArray(subject) ? out : out[0]) as S;
}

/** `setInstances` for an effect that is not a shader, so has no `instances` controls: it refuses, saying which do. */
function noInstances(def: EffectDefinition): MountedEffect["setInstances"] {
  return (name) => {
    throw new Error(`"${def.id}" is a ${def.kind} effect, which has no instances control "${name}": only shader effects that declare // @instances take setInstances (find them with findEffects({ accepts: ["instances"] })).`);
  };
}

/** A mounted effect that resolves `{ asset }` subjects through `resolve` before applying them. */
function resolvingAssets(mounted: MountedEffect, resolve: SubjectResolver, first: EffectSubject | readonly EffectSubject[] | undefined): MountedEffect {
  const set = mounted.setSubject.bind(mounted);
  const ready = mounted.ready.bind(mounted);
  const transition = mounted.transitionTo?.bind(mounted);
  let pending: Promise<void> = Promise.resolve();
  const take = (subject: EffectSubject | readonly EffectSubject[]) => {
    pending = resolveSubject(subject, resolve).then(set);
    // Seen through ready(); kept from being an unhandled rejection meanwhile.
    pending.catch(() => undefined);
  };
  if (first) take(first);
  mounted.setSubject = (subject) => (hasAsset(subject) ? take(subject) : set(subject));
  mounted.ready = async () => {
    await pending;
    await ready();
  };
  if (transition) mounted.transitionTo = async (next, options) => transition("asset" in next ? await resolveSubject(next, resolve) : next, options);
  return mounted;
}

/** `mountEffect` for an effect in hand (see `mountEffect` in `@pixerate/flair/embed`). */
export function mountDefinition(host: HTMLElement, def: EffectDefinition, options: MountOptions = {}, kinds?: KindMounters): MountedEffect {
  if (options.resolveAsset) {
    const { resolveAsset, subject, ...rest } = options;
    // Mounted without the assets; they arrive as they resolve.
    const first = hasAsset(subject) ? subject : undefined;
    const mounted = mountDefinition(host, def, first ? rest : { ...rest, ...(subject ? { subject } : {}) }, kinds);
    return resolvingAssets(mounted, resolveAsset, first);
  }
  let values: Record<string, ControlValue> = { ...effectDefaults(def, { ...(options.preset ? { preset: options.preset } : {}), ...(options.values ? { values: options.values } : {}) }) };
  let live: Record<string, LiveSource> = {};
  let audio: AudioSource | undefined;
  const apply = (subject: EffectSubject | readonly EffectSubject[] | undefined) => {
    if (!subject) return;
    const s = subjectValues(def, subject);
    values = { ...values, ...s.values };
    live = s.live;
    audio = s.audio;
  };
  apply(options.subject);

  if (def.kind === "camera") return mountCameraMove(host, def, values, live, options);
  if (def.kind === "text-treatment") {
    if (!kinds) throw new Error(`"${def.id}" is a text treatment, which this entry does not preview; use @pixerate/flair/embed.`);
    const preview = kinds.previewTextTreatment(host, def, {
      values,
      ...(options.loop !== undefined && { loop: options.loop }),
      ...(options.autoplay !== undefined && { autoplay: options.autoplay }),
      ...(options.reducedMotion && { reducedMotion: options.reducedMotion }),
    });
    if (options.className) preview.element.className += ` ${options.className}`;
    return {
      effect: def,
      element: preview.element,
      setSubject: (subject) => void subjectValues(def, subject),
      setValues: (next) => preview.setValues(next),
      setInstances: noInstances(def),
      play: () => preview.play(),
      pause: () => preview.pause(),
      dispose: () => preview.dispose(),
      ready: () => Promise.resolve(),
    };
  }
  if (def.kind === "timing") {
    if (!kinds) throw new Error(`"${def.id}" is a timing effect, which this entry does not mount; use @pixerate/flair/embed.`);
    const timing = kinds.mountTiming(host, def, values, live, options);
    return {
      effect: def,
      element: timing.element,
      setSubject(subject) {
        timing.setLive(subjectValues(def, subject).live);
      },
      setValues: (next) => timing.setValues(next),
      setInstances: noInstances(def),
      play: () => timing.play(),
      pause: () => timing.pause(),
      dispose: () => timing.dispose(),
      ready: () => timing.ready(),
    };
  }

  if (def.kind === "shader") {
    const still = holdsStill(options.reducedMotion);
    // A shader offered as a UI component (a loader): its typed data fills its bound controls.
    const ui = effectUi(def);
    if (!ui && (options.data || options.state)) throw new Error(`"${def.id}" is not offered as a UI component, so it takes no data or state; give it values instead (UI_HINTS lists the effects that are).`);
    if (ui && options.state) throw new Error(`"${def.id}" (${ui.ui.implements}) has no controlled state; give it data instead.`);
    let base = values;
    let data: Record<string, unknown> = {};
    const fill = (next: Record<string, unknown>) => {
      const input = uiValues(def, next);
      data = next;
      values = { ...base, ...input.values };
    };
    if (ui) fill(options.data ?? {});
    // A montage's progress control belongs to its cycle, not to a one-shot.
    const isOneShot = !def.items && options.loop === false && ("uProgress" in values || "uAnimate" in values);
    if (isOneShot) {
      if ("uAnimate" in values) values.uAnimate = false;
      // Under reduced motion a one-shot shows where it ends, still.
      if ("uProgress" in values) values.uProgress = still ? 1 : 0.0;
    }

    const renderer = new ShaderRenderer(host, {
      alpha: drawsAlpha(def),
      autoplay: isOneShot ? false : (options.autoplay ?? true),
      pauseWhenHidden: options.pauseWhenHidden ?? true,
      reducedMotion: still ? "always" : "never",
      restTime: shaderRestTime(def) ?? 0,
      ...(options.playOnEnter !== undefined ? { playOnEnter: options.playOnEnter } : {}),
      ...(options.pointerScope ? { pointerScope: options.pointerScope } : {}),
      ...(options.className ? { className: options.className } : {}),
    });
    renderer.setSource(def.source);
    renderer.setValues(values);
    const describe = () => {
      if (ui) describeUi(renderer.canvas, ui, values, data, options.label);
    };
    describe();

    // A montage brings in its items beyond its slots as it plays (not under reduced motion: the first items stay).
    let stopMontage = () => {};
    const runMontage = (subject: EffectSubject | readonly EffectSubject[] | undefined) => {
      stopMontage();
      stopMontage = () => {};
      if (!def.items || still || !subject) return;
      const list = asList(subject);
      const plain = { ...def, items: undefined } as ShaderEffect;
      const spec = def.items;
      const items: MontageItem[] = list.map((item) => ({
        ...("image" in item ? { url: item.image } : {}),
        ...("video" in item ? { video: item.video } : {}),
        ...((item as MontageItemMeta).duration !== undefined ? { duration: (item as MontageItemMeta).duration } : {}),
      }));
      stopMontage = startMontage(
        def as ShaderEffect & { items: EffectItems },
        {
          items,
          fill(slot, index) {
            if (index < 0) return;
            const item = list[index]!;
            const one = subjectValues(plain, item, slot);
            const device = (item as MontageItemMeta).device;
            const control = spec.devices?.[spec.slots.indexOf(slot)];
            values = { ...values, ...one.values, ...(control && device ? { [control]: deviceIndex(device)! } : {}) };
            renderer.setLiveSource(slot, one.live[slot] ?? null);
            renderer.setValues(values);
          },
          set(next) {
            values = { ...values, ...next };
            renderer.setValues(values);
          },
          playing: () => renderer.playing,
        },
        options,
      );
    };
    runMontage(options.subject);
    let footageSampler: FootageSampler | undefined;
    let clipSampler: ClipFootageSampler | undefined;
    let footageRaf = 0;
    let disposed = false;
    const stopFootage = () => {
      if (footageRaf) {
        cancelAnimationFrame(footageRaf);
        footageRaf = 0;
      }
      footageSampler?.dispose();
      footageSampler = undefined;
      clipSampler?.dispose();
      clipSampler = undefined;
    };
    // A multi-frame video shader given no video plays on Flair's preview clip, so it shows what it does
    // (on its still default picture every earlier frame would be the same). A picture of the page's own keeps it still.
    const footagePicture = def.footage ? effectInputs(def).images.find((x) => x.wants === "picture")?.name : undefined;
    const defaultPicture = footagePicture ? effectDefaults(def)[footagePicture] : undefined;
    const syncClip = () => {
      if (!clipSampler || disposed) return;
      // A picture set since (setValues) takes over from the clip.
      if (footagePicture && values[footagePicture] !== defaultPicture) return stopFootage();
      clipSampler.sync(renderer.time * 1000, values);
      footageRaf = requestAnimationFrame(syncClip);
    };
    const syncFootage = () => {
      if (!footageSampler || disposed) return;
      const vid = Object.values(live).find((s): s is HTMLVideoElement => typeof HTMLVideoElement !== "undefined" && s instanceof HTMLVideoElement);
      if (vid) footageSampler.sync(vid.currentTime * 1000, values);
      footageRaf = requestAnimationFrame(syncFootage);
    };
    const setLive = (previous: Record<string, LiveSource>) => {
      stopFootage();
      for (const name of Object.keys(previous)) if (!(name in live)) renderer.setLiveSource(name, null);
      for (const [name, source] of Object.entries(live)) renderer.setLiveSource(name, source);
      if (def.footage) {
        const vid = Object.values(live).find((s): s is HTMLVideoElement => typeof HTMLVideoElement !== "undefined" && s instanceof HTMLVideoElement);
        if (vid) {
          footageSampler = createFootageSampler({
            effectId: def.id,
            spec: def.footage,
            video: vid,
            setLiveSource: (slot, src) => renderer.setLiveSource(slot, src),
            onFrame: () => {
              if (!disposed && footageSampler) {
                footageSampler.sync(vid.currentTime * 1000, values);
                if (!renderer.playing) renderer.setValues(values);
              }
            },
          });
          footageRaf = requestAnimationFrame(syncFootage);
        } else if (kinds?.previewFootage && footagePicture && !(footagePicture in live) && values[footagePicture] === defaultPicture) {
          clipSampler = createClipFootageSampler({
            spec: def.footage,
            footage: kinds.previewFootage(...footagePreviewSize(host)),
            picture: footagePicture,
            setLiveSource: (slot, src) => renderer.setLiveSource(slot, src),
          });
          clipSampler.sync(renderer.time * 1000, values);
          footageRaf = requestAnimationFrame(syncClip);
        }
      }
    };
    setLive({});
    if (audio) renderer.setAudioSource(audio);

    let tweenRaf = 0;
    const cancelTween = () => {
      if (tweenRaf) {
        cancelAnimationFrame(tweenRaf);
        tweenRaf = 0;
      }
    };

    let observer: IntersectionObserver | undefined;

    const playOneShot = () => {
      cancelTween();
      if (still) return;
      const defDuration = "duration" in def && typeof (def as { duration?: number }).duration === "number"
        ? (def as { duration?: number }).duration
        : undefined;
      const dur = options.duration ?? (defDuration ?? 2500);
      const startTime = performance.now();
      renderer.play();
      const frame = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / dur);
        values = { ...values, uProgress: t };
        renderer.setValues(values);
        if (t < 1) {
          tweenRaf = requestAnimationFrame(frame);
        } else {
          tweenRaf = 0;
          renderer.pause();
        }
      };
      tweenRaf = requestAnimationFrame(frame);
    };

    if (isOneShot && (options.autoplay ?? true)) {
      if (options.playOnEnter && typeof IntersectionObserver !== "undefined") {
        observer = new IntersectionObserver(([entry]) => {
          if (entry?.isIntersecting) {
            observer?.disconnect();
            observer = undefined;
            playOneShot();
          }
        });
        observer.observe(renderer.canvas);
      } else {
        playOneShot();
      }
    }

    const transitionTo = async (
      nextSubject: EffectSubject,
      transitionOptions?: { duration?: number; easing?: (t: number) => number }
    ): Promise<void> => {
      cancelTween();
      const currentTo = values.uTo;
      const nextUrl = "image" in nextSubject ? nextSubject.image : "";
      if (nextUrl) {
        await preloadImages([nextUrl]);
      }
      values = {
        ...values,
        ...(currentTo ? { uFrom: currentTo } : {}),
        ...(nextUrl ? { uTo: nextUrl } : {}),
        uAnimate: false,
        uProgress: 0,
      };
      renderer.setValues(values);
      await renderer.ready();

      if (still) {
        // Under reduced motion it cuts to the next subject.
        values = { ...values, uProgress: 1 };
        renderer.setValues(values);
        return;
      }
      const dur = transitionOptions?.duration ?? options.duration ?? 1000;
      const easing = transitionOptions?.easing ?? ((t: number) => t);
      const startTime = performance.now();
      renderer.play();

      return new Promise<void>((resolve) => {
        const step = (now: number) => {
          const elapsed = now - startTime;
          const p = Math.min(1, elapsed / dur);
          values = { ...values, uProgress: easing(p) };
          renderer.setValues(values);
          if (p < 1) {
            tweenRaf = requestAnimationFrame(step);
          } else {
            tweenRaf = 0;
            resolve();
          }
        };
        tweenRaf = requestAnimationFrame(step);
      });
    };

    return {
      effect: def,
      element: renderer.canvas,
      renderer,
      setSubject(subject) {
        const before = live;
        const heard = audio;
        apply(subject);
        renderer.setValues(values);
        setLive(before);
        if (audio !== heard) renderer.setAudioSource(audio ?? null);
        runMontage(subject);
      },
      setValues(next) {
        base = { ...base, ...next };
        values = { ...values, ...next };
        renderer.setValues(values);
        describe();
      },
      setInstances(name, data, count) {
        renderer.setInstances(name, data, count);
      },
      ...(ui && {
        setData(next: Readonly<Record<string, unknown>>) {
          fill({ ...data, ...next });
          renderer.setValues(values);
          describe();
        },
      }),
      play() {
        if (isOneShot) playOneShot();
        else renderer.play();
      },
      pause() {
        cancelTween();
        renderer.pause();
      },
      dispose() {
        disposed = true;
        cancelTween();
        stopFootage();
        stopMontage();
        observer?.disconnect();
        renderer.dispose();
      },
      ready: async () => {
        await Promise.all([renderer.ready(), footageSampler?.ready()]);
      },
      transitionTo,
    };
  }

  const ui = effectUi(def);
  if (ui) return mountComponent(host, def, ui, values, options);
  if (options.data || options.state) throw new Error(`"${def.id}" is not offered as a UI component, so it takes no data or state; give it values instead (UI_HINTS lists the effects that are).`);

  let player: SvgPlayer;
  const still = holdsStill(options.reducedMotion);
  const build = () => {
    player?.dispose();
    player = new SvgPlayer(host, renderVectorEffect(def, values), {
      hold: def.hold,
      ...(options.loop !== undefined ? { loop: options.loop } : {}),
      ...(options.playOnEnter !== undefined ? { playOnEnter: options.playOnEnter } : {}),
      ...(options.duration !== undefined ? { duration: options.duration } : {}),
      ...(def.trigger ? { trigger: def.trigger } : {}),
      autoplay: !still && (options.autoplay ?? true),
      pauseWhenHidden: options.pauseWhenHidden ?? true,
    });
    if (options.className) player.view.element.className = options.className;
    // Under reduced motion it shows its last frame, still; one that answers the pointer waits for it.
    if (still && !def.trigger) player.settle();
  };
  build();
  return {
    effect: def,
    get element() {
      return player.view.element;
    },
    get player() {
      return player;
    },
    setSubject(subject) {
      apply(subject);
      build();
    },
    setValues(next) {
      values = { ...values, ...next };
      build();
    },
    setInstances: noInstances(def),
    play: () => {
      if (!still) player.play();
    },
    pause: () => player.pause(),
    dispose: () => player.dispose(),
    ready: async () => {},
  };
}

const KEYS: Record<string, string> = {
  " ": "Space",
  Spacebar: "Space",
  Enter: "Enter",
  Escape: "Escape",
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
  ArrowUp: "ArrowUp",
  ArrowDown: "ArrowDown",
  Home: "Home",
  End: "End",
};

/** Sets an element's role, name and value from a UI component's contract (a loader's `value` as 0–100%, absent while it cannot tell). */
function describeUi(el: HTMLElement, hint: EffectUiHint, values: Record<string, ControlValue>, data: Record<string, unknown>, label: string | undefined) {
  const contract = hint.ui.contract ?? {};
  const a11y = contract.a11y;
  if (a11y?.role) el.setAttribute("role", a11y.role);
  if (a11y && Object.keys(a11y.keyboard ?? {}).length) el.tabIndex = 0;
  let name: unknown;
  if (a11y?.labelFrom === "prop") {
    const p = hint.bindings.props;
    const key = typeof p.label === "string" ? p.label : typeof p.tip === "string" ? p.tip : typeof p.title === "string" ? p.title : "";
    name = key ? values[key] : undefined;
  } else if (a11y?.labelFrom === "aria-label") {
    name = label;
  } else if (a11y?.labelFrom === "content") {
    name =
      label ??
      (typeof data.label === "string"
        ? data.label
        : typeof data.heading === "string"
          ? data.heading
          : typeof data.prompt === "string"
            ? data.prompt
            : data.value !== undefined
              ? String(data.value)
              : undefined);
  }
  if (typeof name === "string" && name) el.setAttribute("aria-label", name);
  if (hint.bindings.progress) {
    const value = data.value;
    el.setAttribute("aria-valuemin", "0");
    el.setAttribute("aria-valuemax", "100");
    if (typeof value === "number") el.setAttribute("aria-valuenow", String(Math.round(value * 100)));
    else el.removeAttribute("aria-valuenow");
    return;
  }
  if (hint.ui.implements === "stepper") {
    // As many steps as the data gives, else as the labels control holds (split as the effect splits it).
    const binding = hint.bindings.props.steps;
    const labels = binding && typeof binding === "object" && "control" in binding ? String(values[binding.control] ?? "").split(binding.join.trim() || binding.join) : [];
    const total = Math.max(1, Array.isArray(data.steps) ? data.steps.length : labels.length || 1);
    const currentCtrl = typeof hint.bindings.props.current === "string" ? hint.bindings.props.current : "";
    const current = Math.min(total, currentCtrl && typeof values[currentCtrl] === "number" ? (values[currentCtrl] as number) : total);
    el.setAttribute("aria-valuemin", "0");
    el.setAttribute("aria-valuemax", String(total));
    el.setAttribute("aria-valuenow", String(current));
    return;
  }
  const valueControl = typeof hint.bindings.props.value === "string" ? hint.bindings.props.value : undefined;
  if (valueControl !== undefined && typeof values[valueControl] === "number") {
    const maxControl = typeof hint.bindings.props.max === "string" ? hint.bindings.props.max : undefined;
    const schemaMax = (contract.props?.properties as Record<string, { maximum?: number }> | undefined)?.value?.maximum;
    const max = maxControl !== undefined && typeof values[maxControl] === "number" ? values[maxControl] : (schemaMax ?? 100);
    const unitControl = typeof hint.bindings.props.unit === "string" ? hint.bindings.props.unit : undefined;
    const unit = unitControl !== undefined ? values[unitControl] : undefined;
    el.setAttribute("aria-valuemin", "0");
    el.setAttribute("aria-valuemax", String(max));
    el.setAttribute("aria-valuenow", String(values[valueControl]));
    if (typeof unit === "string" && unit) el.setAttribute("aria-valuetext", `${values[valueControl]}${unit}`);
  }
}

/**
 * A vector effect run as a UI component: typed data fills its bound
 * controls, controlled state (`checked`, `open`, `value`) is shown,
 * updated and reported through `onEvent`, its ARIA role, state and keys
 * are set from its contract, continuous loaders loop when motion is allowed
 * (and settle once given a value), and under reduced motion it shows
 * `a11y.reducedMotionAt` still. State changes play on the same player where
 * they can; a change that redraws the picture (a slider's value, new data)
 * keeps keyboard focus and a drag in progress.
 */
function mountComponent(host: HTMLElement, def: VectorEffect, hint: EffectUiHint, initial: Record<string, ControlValue>, options: MountOptions): MountedEffect {
  const contract = hint.ui.contract ?? {};
  const a11y = contract.a11y;
  const still = holdsStill(options.reducedMotion);
  const stateEntry = Object.entries(hint.bindings.state ?? {})[0];
  const stateName = stateEntry?.[0];
  const stateBinding = stateEntry?.[1];
  const scrub = stateBinding?.interaction === "scrub" ? stateBinding : undefined;
  const isHover = stateBinding?.interaction === "hover";
  const dismiss = stateBinding?.interaction === "click" && stateBinding.mode === "dismiss" ? stateBinding : undefined;
  const event = contract.state?.find((s) => s.name === stateName)?.event;
  const actionEvent = !stateName ? contract.events?.[0]?.name : undefined;

  let base = initial;
  let data: Record<string, unknown> = {};
  let values = initial;
  const fill = (next: Record<string, unknown>) => {
    const input = uiValues(def, next);
    data = next;
    values = { ...base, ...input.values };
    return input.state;
  };
  /** A scrubbed component's range, from its current values. */
  const range = () => {
    const at = (name: string | undefined, fallback: number) => {
      const v = name === undefined ? undefined : values[name];
      return typeof v === "number" ? v : fallback;
    };
    return { min: at(scrub?.min, 0), max: at(scrub?.max, 1) };
  };
  /** Refuses a state value that does not fit, with a sentence saying what does. */
  const checkState = (value: unknown): void => {
    if (!stateName) return;
    if (scrub) {
      if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`"${def.id}"'s "${stateName}" must be a number, not ${JSON.stringify(value)}.`);
      const { min, max } = range();
      const why = scrubRangeIssue(def.id, stateName, value, min, max);
      if (why) throw new Error(why);
    } else if (typeof value !== "boolean") {
      throw new Error(`"${def.id}"'s "${stateName}" must be true or false, not ${JSON.stringify(value)}.`);
    }
  };
  const given = fill(options.data ?? {});
  const controlled = !!stateName && options.state !== undefined && stateName in options.state;
  if (controlled) checkState(options.state![stateName!]);
  const startState = stateName ? (controlled ? options.state![stateName] : given[stateName]) : undefined;
  let on = !scrub && Boolean(startState ?? false);
  let numVal = 0;
  if (scrub) {
    numVal = typeof startState === "number" ? startState : Number(values[scrub.control] ?? range().min);
    if (!(numVal >= range().min)) numVal = range().min;
    values = { ...values, [scrub.control]: numVal };
  }
  const emit = (name: string, detail: Record<string, JsonValue>) => options.onEvent?.(name, detail);

  let player: SvgPlayer;
  /** While the picture is being redrawn: focus moving with it is not the visitor's. */
  let rebuilding = false;
  /** Plays the next click step (or jumps to its end, still). */
  const step = () => {
    player.advance();
    if (still) player.settle();
  };
  /** Shows `on` on the player there is: plays to it, or jumps there still. */
  const show = () => {
    if (dismiss) {
      // Its one step comes in and goes away again: open rests part way in, where it is in view; closed is before it starts.
      if (on) {
        player.advance(dismiss.openAt);
        if (still) player.settle();
      } else player.reset();
    } else if (isHover) {
      player.setActive(on);
      if (still) {
        if (on) player.settle();
        else player.reset();
      }
    } else step();
    describe();
  };
  /** Asks for state `next` (a click, a key, the pointer): reported, and shown unless the host owns it. */
  const request = (next: boolean) => {
    if (!stateName || scrub || next === on) return;
    if (!controlled) {
      on = next;
      show();
    }
    if (event) emit(event, { [stateName]: next });
  };
  const toggle = () => request(!on);
  const setScrub = (raw: number) => {
    if (!stateName || !scrub) return;
    const { min, max } = range();
    const next = Math.min(max, Math.max(min, Math.round(raw)));
    if (next === numVal) return;
    if (!controlled) {
      numVal = next;
      values = { ...values, [scrub.control]: next };
      build();
    }
    if (event) emit(event, { [stateName]: next });
  };
  const onKey = (e: KeyboardEvent) => {
    const action = a11y?.keyboard?.[KEYS[e.key] ?? e.key];
    if (!action) return;
    if (action === "toggle") {
      e.preventDefault();
      toggle();
    } else if (action === "dismiss" || action === "close") {
      if (on) {
        e.preventDefault();
        request(false);
      }
    } else if (action === "activate") {
      e.preventDefault();
      if (def.trigger === "click") player.advance();
      else player.play();
      if (still) player.settle();
      if (actionEvent) emit(actionEvent, {});
    } else if (scrub) {
      e.preventDefault();
      const { min, max } = range();
      const delta = e.shiftKey ? 10 : 1;
      if (action === "increment") setScrub(numVal + delta);
      else if (action === "decrement") setScrub(numVal - delta);
      else if (action === "min") setScrub(min);
      else if (action === "max") setScrub(max);
    }
  };
  /** The element's role, name, state and value, from the contract. */
  const describe = () => {
    const el = player.view.element;
    describeUi(el, hint, values, data, options.label);
    if (scrub) {
      const { min, max } = range();
      el.setAttribute("aria-valuemin", String(min));
      el.setAttribute("aria-valuemax", String(max));
      el.setAttribute("aria-valuenow", String(numVal));
    } else if (isHover) {
      el.setAttribute("aria-expanded", String(on));
    } else if (stateName && !dismiss) {
      el.setAttribute(a11y?.role === "button" ? "aria-pressed" : "aria-checked", String(on));
    }
  };

  // A slider follows the pointer from press to release, across redraws: the moves are heard on the window, not the element.
  let dragging = false;
  /** The pointer's place along the track, as a value: the picture is letterboxed into its element (`meet`), so its box is found first. */
  const scrubFromPointer = (ev: PointerEvent) => {
    if (!scrub) return;
    const svg = player.view.element.querySelector("svg");
    const rect = (svg ?? player.view.element).getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const box = (svg?.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
    const [bx, , bw, bh] = box.length === 4 && box.every(Number.isFinite) && box[2]! > 0 && box[3]! > 0 ? box : [0, 0, rect.width, rect.height];
    const stretch = svg?.getAttribute("preserveAspectRatio")?.trim() === "none";
    const scale = Math.min(rect.width / bw!, rect.height / bh!);
    const x = stretch ? bx! + ((ev.clientX - rect.left) / rect.width) * bw! : bx! + (ev.clientX - rect.left - (rect.width - bw! * scale) / 2) / scale;
    const track = scrub.track ?? { x: bx!, width: bw! };
    const t = Math.min(1, Math.max(0, (x - track.x) / track.width));
    const { min, max } = range();
    setScrub(min + t * (max - min));
  };
  const onDragMove = (ev: PointerEvent) => {
    if (dragging) scrubFromPointer(ev);
  };
  const endDrag = () => {
    dragging = false;
    if (typeof window === "undefined") return;
    window.removeEventListener("pointermove", onDragMove);
    window.removeEventListener("pointerup", endDrag);
    window.removeEventListener("pointercancel", endDrag);
  };
  const startDrag = (ev: PointerEvent) => {
    if (!dragging && typeof window !== "undefined") {
      window.addEventListener("pointermove", onDragMove);
      window.addEventListener("pointerup", endDrag);
      window.addEventListener("pointercancel", endDrag);
    }
    dragging = true;
    scrubFromPointer(ev);
  };

  const build = () => {
    const old = player?.view.element;
    const refocus = !!old && typeof document !== "undefined" && !!document.activeElement && old.contains(document.activeElement);
    rebuilding = true;
    try {
      player?.dispose();
      const motion = renderVectorEffect(def, values);
      // A loader given a real value shows it and stays; only one that cannot tell how far along it is loops.
      const known = Boolean(hint.bindings.progress) && typeof data.value === "number";
      const loop = !still && (options.loop ?? (!def.trigger && Boolean(contract.motion) && !known));
      const rest = Math.max(1, Math.round((a11y?.reducedMotionAt ?? 1) * (svgDuration(motion) + (def.hold ?? 600))));
      const trigger = scrub ? undefined : def.trigger;
      player = new SvgPlayer(host, motion, {
        hold: def.hold,
        loop,
        ...(loop ? (options.duration !== undefined ? { duration: options.duration } : {}) : { duration: options.duration ?? rest }),
        ...(options.playOnEnter !== undefined ? { playOnEnter: options.playOnEnter } : {}),
        ...(trigger ? { trigger } : {}),
        // A hovered component plays from its state (`setActive`), so a controlled one opens only when the host says: the player hears no pointer of its own.
        ...(isHover && typeof document !== "undefined" ? { triggerTarget: document.createElement("span") } : {}),
        ...(stateName && !scrub && !isHover
          ? {
              onTrigger: () => {
                toggle();
                return false;
              },
            }
          : actionEvent
            ? {
                onTrigger: () => {
                  emit(actionEvent, {});
                  return true;
                },
              }
            : {}),
        autoplay: !still && (options.autoplay ?? true),
        pauseWhenHidden: options.pauseWhenHidden ?? true,
      });
      const el = player.view.element;
      if (options.className) el.className = options.className;
      el.addEventListener("keydown", onKey);
      if (isHover) {
        el.addEventListener("pointerenter", () => request(true));
        el.addEventListener("pointerleave", () => request(false));
        el.addEventListener("focusin", () => {
          if (!rebuilding) request(true);
        });
        el.addEventListener("focusout", () => {
          if (!rebuilding) request(false);
        });
      }
      if (scrub) el.addEventListener("pointerdown", startDrag);
      if (dismiss) {
        if (on) {
          player.advance(dismiss.openAt);
          player.settle();
        }
      } else if (isHover) {
        if (on) player.settle();
      } else if (stateName && !scrub && on) {
        // Shown on from the start: the end of its first step, without playing it.
        player.advance();
        player.settle();
      } else if (still && !trigger) {
        player.settle();
      }
      describe();
      if (refocus) el.focus({ preventScroll: true });
    } finally {
      rebuilding = false;
    }
  };
  build();
  return {
    effect: def,
    get element() {
      return player.view.element;
    },
    get player() {
      return player;
    },
    get state() {
      if (!stateName) return {};
      return { [stateName]: scrub ? numVal : on };
    },
    setSubject(subject) {
      const taken = subjectValues(def, subject).values;
      base = { ...base, ...taken };
      values = { ...values, ...taken };
      build();
    },
    setValues(next) {
      base = { ...base, ...next };
      values = { ...values, ...next };
      build();
    },
    setInstances: noInstances(def),
    setData(next) {
      const nextState = fill({ ...data, ...next });
      if (scrub && stateName) {
        const want = typeof nextState[stateName] === "number" ? (nextState[stateName] as number) : numVal;
        const { min, max } = range();
        const why = scrubRangeIssue(def.id, stateName, want, min, max);
        if (why) throw new Error(`${why} Pass "${stateName}" with the new range.`);
        numVal = want;
        values = { ...values, [scrub.control]: numVal };
      } else if (stateName && !controlled && typeof nextState[stateName] === "boolean") {
        on = nextState[stateName] as boolean;
      }
      build();
    },
    setState(next) {
      const keys = Object.keys(next).filter((k) => next[k] !== undefined);
      const unknown = keys.find((k) => k !== stateName);
      if (unknown !== undefined) {
        throw new Error(stateName ? `"${def.id}" has no state "${unknown}"; its state is "${stateName}".` : `"${def.id}" has no state "${unknown}"; it has no controlled state (give it data instead).`);
      }
      if (!stateName || !keys.length) return;
      const value = next[stateName];
      checkState(value);
      if (scrub) {
        if (value === numVal) return;
        numVal = value as number;
        values = { ...values, [scrub.control]: numVal };
        build();
        return;
      }
      if (value === on) return;
      on = value as boolean;
      show();
    },
    play: () => player.play(),
    pause: () => player.pause(),
    dispose: () => {
      endDrag();
      player.dispose();
    },
    ready: async () => {},
  };
}

/**
 * A camera move previewed on its subject: the preview shader, with the
 * move's view worked out in TypeScript for each frame. `options.duration`
 * sets the move's length; `loop: false` plays it once.
 */
function mountCameraMove(
  host: HTMLElement,
  def: CameraEffect,
  initial: Record<string, ControlValue>,
  initialLive: Record<string, LiveSource>,
  options: MountOptions,
): MountedEffect {
  let values = initial;
  let live = initialLive;
  const renderer = new ShaderRenderer(host, {
    autoplay: false,
    pauseWhenHidden: options.pauseWhenHidden ?? true,
    ...(options.className ? { className: options.className } : {}),
  });
  renderer.setSource(CAMERA_PREVIEW_SOURCE);
  const picture = () => ({ uImage: typeof values.uImage === "string" && values.uImage ? values.uImage : SAMPLE_IMAGES.landscape });
  const setLive = (previous: Record<string, LiveSource>) => {
    for (const name of Object.keys(previous)) if (!(name in live)) renderer.setLiveSource(name, null);
    for (const [name, source] of Object.entries(live)) renderer.setLiveSource(name, source);
  };
  setLive({});
  const length = cameraPreviewLength(def, options.duration);
  const aspect = () => {
    const c = renderer.canvas;
    const w = c.clientWidth || c.width;
    const h = c.clientHeight || c.height;
    return w > 0 && h > 0 ? w / h : 16 / 9;
  };
  const draw = (ms: number) => renderer.setValues({ ...picture(), ...cameraPreviewValues(def, values, ms, aspect(), options.duration) });
  let raf = 0;
  let started = 0;
  let at = 0;
  const frame = (now: number) => {
    at = now - started;
    if (options.loop === false && at >= length) {
      draw(length - 1);
      raf = 0;
      renderer.pause();
      return;
    }
    draw(at);
    raf = requestAnimationFrame(frame);
  };
  const play = () => {
    if (raf) return;
    if (options.loop === false && at >= length) at = 0;
    started = performance.now() - at;
    renderer.play();
    raf = requestAnimationFrame(frame);
  };
  const pause = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    renderer.pause();
  };
  draw(0);
  let observer: IntersectionObserver | undefined;
  if (options.autoplay ?? true) {
    if (options.playOnEnter && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(([entry]) => {
        if (!entry?.isIntersecting) return;
        observer?.disconnect();
        observer = undefined;
        play();
      });
      observer.observe(renderer.canvas);
    } else play();
  }
  return {
    effect: def,
    element: renderer.canvas,
    renderer,
    setSubject(subject) {
      const before = live;
      const next = subjectValues(def, subject);
      values = { ...values, ...next.values };
      if (!("uImage" in next.values)) delete values.uImage;
      live = next.live;
      setLive(before);
      draw(at);
    },
    setValues(next) {
      values = { ...values, ...next };
      draw(at);
    },
    setInstances(name, data, count) {
      renderer.setInstances(name, data, count);
    },
    play,
    pause,
    dispose() {
      pause();
      observer?.disconnect();
      renderer.dispose();
    },
    ready: () => renderer.ready(),
  };
}
