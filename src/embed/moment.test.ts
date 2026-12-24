import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getEffect, shaderRestTime } from "../catalog/index.js";
import { ShaderRenderer } from "../shader/renderer.js";
import { installFakeWebGl } from "../shader/test-utils.js";
import { momentCues, momentLength, mountEffect, playMoment, playRouteTransition } from "./index.js";
import { effectDefaults } from "../catalog/index.js";
import * as lazy from "./lazy.js";

function reducedMotion(on: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: on && query.includes("reduce"), media: query }));
}

beforeEach(() => {
  reducedMotion(false);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("shaders under reduced motion", () => {
  it("ShaderRenderer holds one rest frame and will not play", () => {
    installFakeWebGl();
    reducedMotion(true);
    const renderer = new ShaderRenderer(document.createElement("div"), { restTime: 2.5 });
    expect(renderer.reducedMotion).toBe(true);
    expect(renderer.playing).toBe(false);
    expect(renderer.time).toBe(2.5);
    renderer.play();
    expect(renderer.playing).toBe(false);
    renderer.dispose();
  });

  it("animates with reducedMotion: \"never\", and holds a still with \"always\" whatever the visitor prefers", () => {
    installFakeWebGl();
    reducedMotion(true);
    const never = new ShaderRenderer(document.createElement("div"), { reducedMotion: "never" });
    expect(never.playing).toBe(true);
    never.dispose();
    reducedMotion(false);
    const always = new ShaderRenderer(document.createElement("div"), { reducedMotion: "always" });
    expect(always.playing).toBe(false);
    always.dispose();
  });

  it("mountEffect holds a shader at its rest time, and a one-shot at uProgress 1", () => {
    installFakeWebGl();
    reducedMotion(true);
    const aurora = mountEffect(document.createElement("div"), "aurora");
    expect(aurora.renderer!.playing).toBe(false);
    expect(aurora.renderer!.time).toBe(shaderRestTime(getEffect("aurora")!));
    aurora.play();
    expect(aurora.renderer!.playing).toBe(false);
    aurora.dispose();

    const host = document.createElement("div");
    const wipe = mountEffect(host, "transition-wipe", { loop: false, values: { uFrom: "/a.jpg", uTo: "/b.jpg" } });
    const seen: number[] = [];
    const set = wipe.renderer!.setValues.bind(wipe.renderer!);
    wipe.renderer!.setValues = (v) => {
      seen.push(Number(v?.uProgress));
      set(v);
    };
    wipe.play();
    vi.advanceTimersByTime(3000);
    expect(seen.every((p) => p === 1)).toBe(true);
    wipe.dispose();
  });
});

describe("playMoment", () => {
  it("plays once over the anchor, then removes its overlay and releases its GL context", async () => {
    installFakeWebGl();
    const disposed = vi.spyOn(ShaderRenderer.prototype, "dispose");
    const card = document.createElement("div");
    document.body.appendChild(card);
    const played = playMoment(card, "aurora", { duration: 500 });
    await vi.advanceTimersByTimeAsync(0);
    const overlay = document.querySelector<HTMLElement>("[data-flair-moment]")!;
    expect(overlay.dataset.flairMoment).toBe("aurora");
    expect(overlay.style.pointerEvents).toBe("none");
    expect(overlay.style.position).toBe("fixed");
    expect(overlay.getAttribute("aria-hidden")).toBe("true");
    expect(overlay.querySelector("canvas")).not.toBeNull();
    await vi.advanceTimersByTimeAsync(600);
    expect(await played).toBe(true);
    expect(document.querySelector("[data-flair-moment]")).toBeNull();
    // Disposing the renderer releases its context (WEBGL_lose_context) and removes its canvas.
    expect(disposed).toHaveBeenCalledTimes(1);
  });

  it("plays nothing under reduced motion, without WebGL2, for an anchor off the page, or once aborted", async () => {
    installFakeWebGl();
    const card = document.createElement("div");
    expect(await playMoment(card, "aurora")).toBe(false);
    document.body.appendChild(card);
    reducedMotion(true);
    expect(await playMoment(card, "aurora")).toBe(false);
    reducedMotion(false);
    const aborted = new AbortController();
    aborted.abort();
    expect(await playMoment(card, "aurora", { signal: aborted.signal })).toBe(false);
    vi.restoreAllMocks();
    installFakeWebGl({ webgl: false });
    expect(await playMoment(card, "aurora")).toBe(false);
    expect(document.querySelector("[data-flair-moment]")).toBeNull();
  });

  it("stops early when aborted, and when the anchor leaves the page", async () => {
    installFakeWebGl();
    const card = document.createElement("div");
    document.body.appendChild(card);
    const stop = new AbortController();
    const played = playMoment(card, "aurora", { duration: 5000, signal: stop.signal });
    await vi.advanceTimersByTimeAsync(20);
    stop.abort();
    expect(await played).toBe(false);
    expect(document.querySelector("[data-flair-moment]")).toBeNull();
    const gone = playMoment(card, "aurora", { duration: 5000 });
    await vi.advanceTimersByTimeAsync(20);
    card.remove();
    await vi.advanceTimersByTimeAsync(50);
    expect(await gone).toBe(false);
    expect(document.querySelector("[data-flair-moment]")).toBeNull();
  });

  it("plays vector effects, and refuses kinds that are not drawn over an element", async () => {
    const card = document.createElement("div");
    document.body.appendChild(card);
    const played = playMoment("viewport", "success-check");
    await vi.advanceTimersByTimeAsync(0);
    expect(document.querySelector("[data-flair-moment] svg")).not.toBeNull();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await played).toBe(true);
    await expect(playMoment(card, "camera-glide")).rejects.toThrow(/is a camera effect; a moment plays a shader or vector effect/);
    expect(() => playMoment(card, "nope")).toThrow(/no effect "nope"/);
  });
});

describe("moment cues, holds and fit", () => {
  const goo = () => getEffect("goo-drop-reveal")!;

  it("reports the effect's cues in order as it reaches them", async () => {
    const cues: [string, number][] = [];
    const start = performance.now();
    const played = playMoment("viewport", "goo-drop-reveal", { onCue: (name) => cues.push([name, performance.now() - start]) });
    await vi.advanceTimersByTimeAsync(880);
    expect(cues).toEqual([]);
    await vi.advanceTimersByTimeAsync(20);
    expect(cues.map(([n]) => n)).toEqual(["covered"]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await played).toBe(true);
    expect(cues).toEqual([["covered", 890], ["uncovering", 1150]]);
  });

  it("scales a one-shot shader's cues with duration and leaves out cues past it", () => {
    const wipe = { ...getEffect("transition-wipe")!, cues: { half: 1250 } };
    const values = effectDefaults(wipe);
    expect(momentCues(wipe, values, 5000)).toEqual([["half", 2500]]);
    expect(momentCues(goo(), effectDefaults(goo()), 1000)).toEqual([["covered", 890]]);
  });

  it("plays a one-shot shader for its own duration, 2500 ms without one, unless given another", () => {
    const bloom = getEffect("bloom-reveal")!;
    const values = effectDefaults(bloom);
    expect(momentLength(bloom, values)).toBe(950);
    expect(momentLength(bloom, values, 400)).toBe(400);
    const pulse = getEffect("change-pulse")!;
    expect(momentLength(pulse, effectDefaults(pulse))).toBe(2500);
    // Its cues are declared at its own length.
    expect(momentCues({ ...bloom, cues: { half: 475 } } as typeof bloom, values)).toEqual([["half", 475]]);
    expect(momentCues({ ...bloom, cues: { half: 475 } } as typeof bloom, values, 1900)).toEqual([["half", 950]]);
  });

  it("takes a vector effect's cue from its derived values when its timing follows its controls", () => {
    const countdown = getEffect("t-minus-countdown")!;
    expect(momentCues(countdown, effectDefaults(countdown))).toEqual([["ignition", 2450]]);
    // Mission Control counts from 5 at 0.6 s a beat: ignition at 200 + 5 × 600 ms.
    expect(momentCues(countdown, effectDefaults(countdown, { preset: "Mission Control" }))).toEqual([["ignition", 3200]]);
    expect(momentCues(countdown, effectDefaults(countdown, { values: { from: 1, step: 2 } }))).toEqual([["ignition", 2200]]);
  });

  it("holds on the cue's frame until the promise settles, then plays on", async () => {
    let ready!: () => void;
    const until = new Promise<void>((resolve) => (ready = resolve));
    const cues: string[] = [];
    let done = false;
    const played = playMoment("viewport", "goo-drop-reveal", { hold: { at: "covered", until }, onCue: (n) => cues.push(n) }).then((p) => ((done = true), p));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(cues).toEqual(["covered"]);
    expect(done).toBe(false);
    const drop = document.querySelector("[data-flair-moment] [data-flair-id='gooDrop'], [data-flair-moment] [id^='gooDrop']:not([id^='gooDropShadow'])")!;
    expect(drop.getAttribute("transform")).toBe("translate(160 100) scale(7.5 5.5)");
    ready();
    await vi.advanceTimersByTimeAsync(259);
    expect(cues).toEqual(["covered"]);
    await vi.advanceTimersByTimeAsync(2);
    expect(cues).toEqual(["covered", "uncovering"]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await played).toBe(true);
    expect(document.querySelector("[data-flair-moment]")).toBeNull();
  });

  it("does not wait at a hold that settled before it got there, and lets go on a rejection too", async () => {
    const early = playMoment("viewport", "goo-drop-reveal", { hold: { at: "covered", until: Promise.resolve() } });
    await vi.advanceTimersByTimeAsync(1800);
    expect(await early).toBe(true);
    const failed = Promise.reject(new Error("no route"));
    failed.catch(() => undefined);
    const late = playMoment("viewport", "goo-drop-reveal", { hold: { at: 300, until: failed } });
    await vi.advanceTimersByTimeAsync(1800);
    expect(await late).toBe(true);
  });

  it("is stopped by its signal while it holds", async () => {
    const stop = new AbortController();
    const played = playMoment("viewport", "goo-drop-reveal", { hold: { at: "covered", until: new Promise(() => undefined) }, signal: stop.signal });
    await vi.advanceTimersByTimeAsync(2000);
    stop.abort();
    expect(await played).toBe(false);
    expect(document.querySelector("[data-flair-moment]")).toBeNull();
  });

  it("refuses a hold at a cue the effect lacks, naming its cues", async () => {
    await expect(playMoment("viewport", "goo-drop-reveal", { hold: { at: "cover", until: Promise.resolve() } })).rejects.toThrow(/no cue "cover"; its cues are covered, uncovering/);
    await expect(playMoment("viewport", "goo-drop-reveal", { duration: 500, hold: { at: "covered", until: Promise.resolve() } })).rejects.toThrow(/after the moment's 500 ms/);
    expect(document.querySelector("[data-flair-moment]")).toBeNull();
  });

  it("fits a vector picture to cover the viewport with fit: \"cover\", and letterboxes it by default", async () => {
    const cover = playMoment("viewport", "goo-drop-reveal", { fit: "cover" });
    await vi.advanceTimersByTimeAsync(0);
    expect(document.querySelector("[data-flair-moment] svg")!.getAttribute("preserveAspectRatio")).toBe("xMidYMid slice");
    await vi.advanceTimersByTimeAsync(2000);
    await cover;
    const contain = playMoment("viewport", "goo-drop-reveal");
    await vi.advanceTimersByTimeAsync(0);
    expect(document.querySelector("[data-flair-moment] svg")!.hasAttribute("preserveAspectRatio")).toBe(false);
    await vi.advanceTimersByTimeAsync(2000);
    await contain;
  });
});

describe("playRouteTransition", () => {
  it("navigates while covered, holds until the new page is ready, then uncovers it", async () => {
    const order: string[] = [];
    let ready!: () => void;
    const result = playRouteTransition({
      effect: "goo-drop-reveal",
      navigate: () => order.push("navigate"),
      ready: () => new Promise<void>((resolve) => (ready = resolve)).then(() => void order.push("ready")),
      onCue: (n) => order.push(n),
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(document.querySelector("[data-flair-moment] svg")!.getAttribute("preserveAspectRatio")).toBe("xMidYMid slice");
    await vi.advanceTimersByTimeAsync(3000);
    expect(order).toEqual(["navigate", "covered"]);
    expect(document.querySelector("[data-flair-moment]")).not.toBeNull();
    ready();
    await vi.advanceTimersByTimeAsync(1000);
    expect(order).toEqual(["navigate", "covered", "ready", "uncovering"]);
    expect(await result).toBe("moment");
    expect(document.querySelector("[data-flair-moment]")).toBeNull();
  });

  it("waits two frames after navigate by default, and rejects with its error once uncovered", async () => {
    const result = playRouteTransition({ effect: "goo-drop-reveal", navigate: () => Promise.reject(new Error("404")) });
    result.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(3000);
    await expect(result).rejects.toThrow("404");
    expect(document.querySelector("[data-flair-moment]")).toBeNull();
  });

  it("crossfades under reduced motion with a view transition, else changes the route at once", async () => {
    reducedMotion(true);
    const navigate = vi.fn();
    const startViewTransition = vi.fn((update: () => Promise<void>) => {
      const done = update();
      return { updateCallbackDone: done, finished: done };
    });
    vi.stubGlobal("document", Object.assign(document, { startViewTransition }));
    expect(await playRouteTransition({ effect: "goo-drop-reveal", navigate, ready: () => Promise.resolve() })).toBe("crossfade");
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(await playRouteTransition({ effect: "goo-drop-reveal", navigate, ready: () => Promise.resolve(), fallback: "none" })).toBe("instant");
    expect(navigate).toHaveBeenCalledTimes(2);
    delete (document as { startViewTransition?: unknown }).startViewTransition;
    expect(await lazy.playRouteTransition({ effect: "goo-drop-reveal", navigate, ready: () => Promise.resolve() })).toBe("instant");
    expect(navigate).toHaveBeenCalledTimes(3);
    expect(document.querySelector("[data-flair-moment]")).toBeNull();
  });
});

describe("@pixerate/flair/embed/lazy", () => {
  it("loads an effect by id and mounts it, the same effect the catalog has", async () => {
    installFakeWebGl();
    vi.useRealTimers();
    const mounted = await lazy.mountEffect(document.createElement("div"), "liquid-loader", { data: { value: 0.3 }, label: "Generating", autoplay: false });
    expect(mounted.effect.id).toBe("liquid-loader");
    expect(mounted.renderer).toBeDefined();
    expect(lazy.getLoadedEffect("liquid-loader")).toBe(mounted.effect);
    mounted.dispose();
  });

  it("rejects an unknown id, naming the nearest", async () => {
    vi.useRealTimers();
    await expect(lazy.mountEffect(document.createElement("div"), "auroa")).rejects.toThrow(/no effect "auroa".*"aurora"/);
  });

  it("does not load anything for a moment under reduced motion", async () => {
    vi.useRealTimers();
    reducedMotion(true);
    expect(await lazy.playMoment(document.body, "confetti-nonexistent-id")).toBe(false);
  });
});

describe("loaders take progress", () => {
  it("a shader loader shows a value, then plays its loop for null, and tells assistive tech", () => {
    installFakeWebGl();
    const mounted = mountEffect(document.createElement("div"), "liquid-loader", { data: { value: 0.4 }, label: "Generating image", autoplay: false });
    const canvas = mounted.renderer!.canvas;
    const values = () => (mounted.renderer as unknown as { values: Record<string, unknown> }).values;
    expect(values()).toMatchObject({ uProgress: 0.4, uAnimate: false });
    expect(canvas.getAttribute("role")).toBe("progressbar");
    expect(canvas.getAttribute("aria-label")).toBe("Generating image");
    expect(canvas.getAttribute("aria-valuenow")).toBe("40");
    mounted.setData!({ value: null });
    expect(values()).toMatchObject({ uAnimate: true });
    expect(canvas.hasAttribute("aria-valuenow")).toBe(false);
    expect(() => mounted.setData!({ value: 2 })).toThrow(/at most 1/);
    mounted.dispose();
  });

  it("a shader that is not a component refuses data", () => {
    installFakeWebGl();
    expect(() => mountEffect(document.createElement("div"), "aurora", { data: { value: 1 } })).toThrow(/not offered as a UI component/);
  });
});
