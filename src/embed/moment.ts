/**
 * One-shot moments: an effect played once over an element (or the whole
 * viewport) on a transparent overlay that lets the pointer through, then
 * removed with its canvas and GL context. Shared by `@pixerate/flair/embed`
 * and `@pixerate/flair/embed/lazy`, which look effects up in their own way.
 *
 * @internal
 */

import { effectDefaults } from "../catalog/core.js";
import { renderVectorEffect, type EffectDefinition } from "../catalog/types.js";
import type { SubjectResolver } from "../scene/layers.js";
import type { ControlValue } from "../shader/controls.js";
import { holdsStill } from "../shader/renderer.js";
import { svgDuration } from "../vector/svg.js";
import { mountDefinition, type EffectSubject, type MountedEffect } from "./mount.js";

/** Where a moment plays: over an element (following it as the page scrolls), or over the whole viewport. */
export type MomentAnchor = Element | "viewport";

export interface MomentOptions {
  /** What to apply the effect to, as `mountEffect` takes it. Most moments take none. */
  subject?: EffectSubject | readonly EffectSubject[];
  /** The host's asset library, for `{ asset }` subjects (see `MountOptions.resolveAsset`). */
  resolveAsset?: SubjectResolver;
  /** A preset by name, then these values, over the effect's defaults. */
  preset?: string;
  values?: Record<string, ControlValue>;
  /**
   * Ms it plays for before it is removed. Default: the effect's own
   * `duration`, else 2500, for a one-shot shader (its `uProgress` runs 0 → 1 over it), one loop of a looping shader (2000 when it does not loop), or a vector
   * effect's animations.
   */
  duration?: number;
  /**
   * Px the overlay reaches past the anchor on each side (or `[x, y]`), for
   * effects that spill over its edges (a burst, a glow). Default 0.
   */
  outset?: number | readonly [number, number];
  /**
   * `"user"` (default) plays nothing when the visitor prefers reduced
   * motion, `"always"` never plays, `"never"` always plays. Either way the
   * page's own state (and any CSS fallback) is left as it is.
   */
  reducedMotion?: "user" | "always" | "never";
  /** Stops it early: the overlay is removed and the moment settles `false`. */
  signal?: AbortSignal;
  /** The overlay's `z-index` (default 2147483000, over nearly everything). */
  zIndex?: number;
  /** Class for the overlay element. */
  className?: string;
  /**
   * Called with the name of each of the effect's cues (`effect.cues`, such
   * as `"covered"` on `goo-drop-reveal`) as the moment reaches it, in
   * order: the time to swap what is underneath a transition. Cues past
   * `duration` never come, and none come when it plays nothing.
   */
  onCue?: (name: string) => void;
  /**
   * Pauses at a cue (by name, or at ms into the play) until `until`
   * settles, either way, then plays on: a route transition stays covered
   * until the new page has rendered. A cue the effect does not have
   * throws a sentence naming the ones it has.
   */
  hold?: MomentHold;
  /**
   * How a vector effect's picture fits the overlay when their shapes
   * differ: `"contain"` (default) shows all of it, letterboxed; `"cover"`
   * fills the overlay and crops the picture's edges (SVG
   * `preserveAspectRatio` `meet` / `slice`), so a transition over
   * `"viewport"` covers portrait and ultrawide screens alike. A shader
   * always fills its overlay.
   */
  fit?: "contain" | "cover";
}

/** Where a moment waits, and what for (see {@link MomentOptions.hold}). */
export interface MomentHold {
  /** A cue's name (see `effect.cues`), or ms into the play. */
  at: string | number;
  /** Plays on once this settles (fulfilled or rejected). */
  until: PromiseLike<unknown>;
}

/** The overlay's layout: fixed over the anchor's box, grown by `outset`. */
function place(overlay: HTMLElement, anchor: MomentAnchor, outset: MomentOptions["outset"]) {
  const [ox, oy] = typeof outset === "number" ? [outset, outset] : (outset ?? [0, 0]);
  const rect = anchor === "viewport" ? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight } : anchor.getBoundingClientRect();
  overlay.style.left = `${rect.left - ox}px`;
  overlay.style.top = `${rect.top - oy}px`;
  overlay.style.width = `${Math.max(1, rect.width + 2 * ox)}px`;
  overlay.style.height = `${Math.max(1, rect.height + 2 * oy)}px`;
}

/** Ms a one-shot shader plays for when its definition gives no `duration`. */
export const ONE_SHOT_MS = 2500;

/** Ms a moment plays: `duration`, else the effect's own length (see {@link MomentOptions.duration}). */
export function momentLength(effect: EffectDefinition, values: Record<string, ControlValue>, duration?: number): number {
  if (duration !== undefined) return Math.max(0, duration);
  if (effect.kind === "shader") {
    if ("uProgress" in values || "uAnimate" in values) return effect.duration ?? ONE_SHOT_MS;
    return effect.loop ? effect.loop * 1000 : 2000;
  }
  if (effect.kind === "vector") return svgDuration(renderVectorEffect(effect, values));
  return 0;
}

/**
 * Ms of each of the effect's cues in a moment of `length` ms, earliest
 * first: its `cues` as declared, scaled with `duration` for a one-shot
 * shader (declared at its own `duration`, 2500 ms by default), or as a vector effect's
 * `derived` gives them for these values (`cue:<name>`, for a cue that moves
 * with its controls). Cues past `length` are left out.
 */
export function momentCues(effect: EffectDefinition, values: Record<string, ControlValue>, length = momentLength(effect, values)): [name: string, ms: number][] {
  const scale = effect.kind === "shader" && ("uProgress" in values || "uAnimate" in values) ? length / (effect.duration ?? ONE_SHOT_MS) : 1;
  const derived = effect.kind === "vector" && effect.cues && effect.derived ? effect.derived(values) : {};
  return Object.entries(effect.cues ?? {})
    .map(([name, ms]) => {
      const at = derived[`cue:${name}`];
      return [name, Math.max(0, (typeof at === "number" ? at : ms) * scale)] as [string, number];
    })
    .filter(([, ms]) => ms <= length)
    .sort((a, b) => a[1] - b[1]);
}

/** Ms into the play where `hold` waits; throws a sentence for a cue the effect lacks. */
function holdTime(effect: EffectDefinition, cues: readonly [string, number][], at: string | number, length: number): number {
  if (typeof at === "number") return Math.min(Math.max(0, at), length);
  const cue = cues.find(([name]) => name === at);
  if (cue) return cue[1];
  const names = Object.keys(effect.cues ?? {});
  throw new Error(
    effect.cues?.[at] !== undefined
      ? `"${effect.id}" reaches its cue "${at}" at ${effect.cues[at]} ms, after the moment's ${length} ms; lengthen duration, or hold at ms into the play.`
      : `"${effect.id}" has no cue "${at}"; ${names.length ? `its cues are ${names.join(", ")}` : "it has no cues"}. Hold at one of them, or at ms into the play (hold: { at: 800, until }).`,
  );
}

/**
 * Plays `effect` once over `anchor`; see `playMoment` in
 * `@pixerate/flair/embed`. `load` is the effect, or loads it (only called
 * when the moment will play).
 */
export async function playMomentWith(anchor: MomentAnchor, load: EffectDefinition | (() => Promise<EffectDefinition>), options: MomentOptions = {}): Promise<boolean> {
  if (holdsStill(options.reducedMotion) || typeof document === "undefined" || options.signal?.aborted) return false;
  const def = typeof load === "function" ? await load() : load;
  if (def.kind !== "shader" && def.kind !== "vector")
    throw new Error(`"${def.id}" is a ${def.kind} effect; a moment plays a shader or vector effect over an element (findEffects({ kind: "shader" }) or { kind: "vector" }).`);
  if (options.signal?.aborted) return false;
  if (anchor !== "viewport" && !anchor.isConnected) return false;

  const values = effectDefaults(def, { ...(options.preset ? { preset: options.preset } : {}), ...(options.values ? { values: options.values } : {}) });
  const length = momentLength(def, values, options.duration);
  const cues = momentCues(def, values, length);
  const holdAt = options.hold ? holdTime(def, cues, options.hold.at, length) : undefined;

  const overlay = document.createElement("div");
  overlay.setAttribute("aria-hidden", "true");
  overlay.dataset.flairMoment = def.id;
  if (options.className) overlay.className = options.className;
  Object.assign(overlay.style, { position: "fixed", pointerEvents: "none", zIndex: String(options.zIndex ?? 2147483000), overflow: "visible", contain: "layout paint" });
  place(overlay, anchor, options.outset);
  document.body.appendChild(overlay);

  let mounted: MountedEffect;
  try {
    mounted = mountDefinition(overlay, def, {
      ...(options.subject ? { subject: options.subject } : {}),
      ...(options.resolveAsset ? { resolveAsset: options.resolveAsset } : {}),
      ...(options.preset ? { preset: options.preset } : {}),
      ...(options.values ? { values: options.values } : {}),
      loop: false,
      autoplay: true,
      pauseWhenHidden: false,
      reducedMotion: "never",
      duration: length,
    });
  } catch (error) {
    overlay.remove();
    throw error;
  }
  Object.assign(mounted.element.style, { display: "block", width: "100%", height: "100%" });
  if (options.fit === "cover") for (const svg of mounted.element.querySelectorAll(":scope > svg")) svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
  // No WebGL2: nothing to show, so the caller's fallback stands.
  if (mounted.renderer && !mounted.renderer.supported) {
    mounted.dispose();
    overlay.remove();
    return false;
  }

  return new Promise<boolean>((resolve) => {
    let raf = 0;
    let done = false;
    let waiting = false;
    let released = holdAt === undefined;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const finish = (played: boolean) => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      for (const t of timers) clearTimeout(t);
      options.signal?.removeEventListener("abort", abort);
      mounted.dispose();
      overlay.remove();
      resolve(played);
    };
    const abort = () => finish(false);
    const cue = (name: string) => {
      if (done) return;
      try {
        options.onCue?.(name);
      } catch (error) {
        // A host's mistake should not strand its overlay over the page.
        setTimeout(() => {
          throw error;
        });
      }
    };
    // Plays from `from` ms (cues at it included when `first`) to `to`, then holds or ends.
    const run = (from: number, to: number, first: boolean) => {
      for (const [name, ms] of cues) if ((first ? ms >= from : ms > from) && ms <= to) timers.push(setTimeout(() => cue(name), ms - from));
      const last = to >= length;
      timers.push(setTimeout(() => (last ? finish(true) : reach()), to - from + (last ? 32 : 0)));
    };
    // At the hold: wait there, on that very frame, unless it has already been let go.
    const reach = () => {
      if (done) return;
      if (released) return run(holdAt!, length, false);
      waiting = true;
      mounted.pause();
      mounted.player?.seek(holdAt!);
    };
    const release = () => {
      released = true;
      if (!waiting || done) return;
      waiting = false;
      mounted.play();
      run(holdAt!, length, false);
    };
    options.hold?.until.then(release, release);
    // Follows the anchor as the page scrolls or reflows; stops if it leaves the page.
    const follow = () => {
      if (anchor !== "viewport" && !anchor.isConnected) return finish(false);
      place(overlay, anchor, options.outset);
      raf = requestAnimationFrame(follow);
    };
    run(0, holdAt ?? length, true);
    options.signal?.addEventListener("abort", abort, { once: true });
    raf = requestAnimationFrame(follow);
  });
}
