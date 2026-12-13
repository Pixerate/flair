/**
 * Route transitions: a moment over the viewport that covers the page, swaps
 * the route underneath while covered, holds until the new page is ready,
 * then uncovers it. Shared by `@pixerate/flair/embed` and
 * `@pixerate/flair/embed/lazy`, which play moments in their own way.
 *
 * @internal
 */

import type { EffectDefinition } from "../catalog/types.js";
import { holdsStill } from "../shader/renderer.js";
import type { MomentAnchor, MomentOptions } from "./moment.js";

export interface RouteTransitionOptions extends Omit<MomentOptions, "hold" | "onCue"> {
  /** The effect that covers the page: one with the cue `at` (default `"goo-drop-reveal"`'s `"covered"`). */
  effect: EffectDefinition | string;
  /**
   * Changes the route, called once while the page is covered (or inside
   * the fallback). It may return a promise; the page stays covered until
   * it settles, and then until `ready`.
   */
  navigate: () => unknown;
  /**
   * Settles when the new page has rendered and can be shown. Default: two
   * animation frames after `navigate` settles.
   */
  ready?: () => PromiseLike<unknown>;
  /** The cue at which the page is covered and the route changes (default `"covered"`). */
  at?: string;
  /**
   * What happens when the moment plays nothing (reduced motion, no WebGL2
   * for a shader): `"crossfade"` (default) changes the route inside
   * `document.startViewTransition` where the browser has it (its default
   * is a short crossfade), else at once; `"none"` changes it at once.
   */
  fallback?: "crossfade" | "none";
  /** Called with each of the effect's cues, as `MomentOptions.onCue` is. */
  onCue?: (name: string) => void;
}

/** How a route transition went: the moment played, the fallback crossfaded, or the route just changed. */
export type RouteTransitionResult = "moment" | "crossfade" | "instant";

type Play = (anchor: MomentAnchor, effect: EffectDefinition | string, options?: MomentOptions) => Promise<boolean>;

const frame = () => new Promise<void>((resolve) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(() => resolve()) : setTimeout(resolve, 16)));

type ViewTransitionDocument = Document & { startViewTransition?: (update: () => Promise<void>) => { finished: Promise<void>; updateCallbackDone: Promise<void> } };

/**
 * Plays `options.effect` over the viewport as a route transition; see
 * `playRouteTransition` in `@pixerate/flair/embed`.
 */
export async function playRouteTransitionWith(play: Play, options: RouteTransitionOptions): Promise<RouteTransitionResult> {
  const { effect, navigate, ready, at = "covered", fallback = "crossfade", onCue, ...moment } = options;
  let swapped: Promise<void> | undefined;
  // Navigates once, then waits for the new page; failures are kept for the caller.
  const swap = () =>
    (swapped ??= (async () => {
      await navigate();
      if (ready) await ready();
      else {
        await frame();
        await frame();
      }
    })());

  const fall = async (): Promise<RouteTransitionResult> => {
    const doc = typeof document === "undefined" ? undefined : (document as ViewTransitionDocument);
    if (fallback === "crossfade" && doc?.startViewTransition && !swapped) {
      const transition = doc.startViewTransition(swap);
      await transition.updateCallbackDone;
      await transition.finished.catch(() => undefined);
      return "crossfade";
    }
    await swap();
    return "instant";
  };

  if (holdsStill(moment.reducedMotion) || typeof document === "undefined") return fall();

  let covered: (() => void) | undefined;
  const released = new Promise<void>((resolve) => (covered = resolve));
  const played = await play("viewport", effect, {
    fit: "cover",
    ...moment,
    onCue: (name) => {
      if (name === at) {
        // Held until the new page is ready, failed or not.
        swap().then(covered, covered);
      }
      onCue?.(name);
    },
    hold: { at, until: released },
  });
  covered?.();
  if (!swapped) return fall();
  await swapped;
  return played ? "moment" : "instant";
}
