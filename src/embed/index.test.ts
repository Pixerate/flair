import { describe, expect, it, vi } from "vitest";
import { getEffect, textImage } from "../catalog/index.js";
import { mountEffect, resolveSubject, subjectValues } from "./index.js";
import { installFakeWebGl } from "../shader/test-utils.js";

const effect = (id: string) => getEffect(id)!;

describe("asset subjects", () => {
  const HEART = '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>';
  const library = async (ref: string) => (ref === "acme:heart" ? { svg: HEART } : undefined);

  it("resolve through the host's library, leaving other subjects alone", async () => {
    expect(await resolveSubject({ asset: "acme:heart" }, library)).toEqual({ svg: HEART });
    expect(await resolveSubject([{ asset: "acme:heart" }, { image: "/b.png" }], library)).toEqual([{ svg: HEART }, { image: "/b.png" }]);
    await expect(resolveSubject({ asset: "acme:nope" }, library)).rejects.toThrow(/no asset "acme:nope"/);
  });

  it("need a resolver: subjectValues says how to give one", () => {
    expect(() => subjectValues(effect("sticker-cutout"), { asset: "acme:heart" })).toThrow(/pass resolveAsset to mountEffect/);
  });

  it("are applied once resolved, and ready() waits for them", async () => {
    installFakeWebGl();
    const host = document.createElement("div");
    const mounted = mountEffect(host, "sticker-cutout", { subject: { asset: "acme:heart" }, resolveAsset: library, autoplay: false });
    const renderer = mounted.renderer!;
    const set = renderer.setValues.bind(renderer);
    const seen: Record<string, unknown>[] = [];
    renderer.setValues = (values) => {
      seen.push({ ...values });
      set(values);
    };
    await mounted.ready().catch(() => undefined);
    expect(String(seen.at(-1)?.uMask)).toMatch(/^data:image\/svg\+xml/);
    mounted.setSubject({ asset: "acme:nope" });
    await expect(mounted.ready()).rejects.toThrow(/no asset "acme:nope"/);
    mounted.dispose();
  });
});

describe("subjectValues", () => {
  it("puts a picture or an SVG into the effect's image control", () => {
    expect(subjectValues(effect("image-duotone"), { image: "/team.jpg" })).toEqual({ values: { uImage: "/team.jpg" }, live: {} });
    const svg = subjectValues(effect("image-duotone"), { svg: '<svg viewBox="0 0 10 10"><circle r="4"/></svg>' }).values.uImage as string;
    expect(svg.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
    expect(decodeURIComponent(svg)).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(subjectValues(effect("image-duotone"), { svg: "/logo.svg" }).values.uImage).toBe("/logo.svg");
  });

  it("shows a video live in a picture control, and refuses effects not made for video", () => {
    const video = {} as HTMLVideoElement;
    expect(subjectValues(effect("crt"), { video })).toEqual({ values: {}, live: { uImage: video } });
    expect(() => subjectValues(effect("shader-text"), { video })).toThrow(/takes no video/);
  });

  it("fills a transition's two pictures in order", () => {
    expect(subjectValues(effect("transition-wipe"), [{ image: "/a.jpg" }, { image: "/b.jpg" }]).values).toEqual({ uFrom: "/a.jpg", uTo: "/b.jpg" });
  });

  it("draws words into a shader's text or mask control, and writes them into a vector effect's text", () => {
    expect(subjectValues(effect("shader-text"), { text: "HELLO" }).values.uText).toBe(textImage("HELLO"));
    expect(subjectValues(effect("typewriter"), { text: "Hi there" }).values).toEqual({ text: "Hi there" });
    expect(subjectValues(effect("shape-morph"), { path: "M0 0 L10 0 L5 9 Z" }).values).toEqual({ from: "M0 0 L10 0 L5 9 Z" });
  });

  it("hands sound to an audio-reactive effect, and refuses it elsewhere", () => {
    const audio = {} as HTMLAudioElement;
    expect(subjectValues(effect("spectrum-bars"), { audio })).toEqual({ values: {}, live: {}, audio });
    expect(subjectValues(effect("bass-pulse"), [{ image: "/logo.svg" }, { audio }])).toEqual({ values: { uImage: "/logo.svg" }, live: {}, audio });
    expect(() => subjectValues(effect("aurora"), { audio })).toThrow(/"aurora" does not react to sound; findEffects\(\{ accepts: \["audio"\] \}\)/);
    expect(() => subjectValues(effect("typewriter"), { audio })).toThrow(/does not react to sound/);
  });

  it("explains a subject an effect can't take", () => {
    expect(() => subjectValues(effect("aurora"), { image: "/a.jpg" })).toThrow(/"aurora" takes no image/);
    expect(() => subjectValues(effect("typewriter"), { image: "/a.jpg" })).toThrow(/vector effect/);
    expect(() => subjectValues(effect("image-duotone"), { image: "/a.jpg" }, "uNope")).toThrow(/has no control "uNope"/);
  });
});

describe("mountEffect", () => {
  it("plays a vector effect with its subject and trigger, and rebuilds on new values", () => {
    const host = document.createElement("div");
    const mounted = mountEffect(host, "typewriter", { subject: { text: "Hello there" }, autoplay: false });
    // It types its text out over time: look once it has.
    mounted.player!.seek(mounted.player!.duration - 1);
    expect(host.querySelector("svg")!.outerHTML).toContain("Hello there");
    mounted.setSubject({ text: "Goodbye" });
    mounted.player!.seek(mounted.player!.duration - 1);
    expect(host.querySelectorAll("svg")).toHaveLength(1);
    expect(host.querySelector("svg")!.outerHTML).toContain("Goodbye");
    mounted.dispose();
    expect(host.querySelector("svg")).toBeNull();
    const toggle = mountEffect(host, "toggle-switch");
    expect(toggle.player).toBeDefined();
    toggle.dispose();
  });

  it("runs a shader effect on a canvas, transparent for overlays", () => {
    const host = document.createElement("div");
    const mounted = mountEffect(host, "click-ripple", { autoplay: false });
    expect(mounted.renderer).toBeDefined();
    expect(host.querySelector("canvas")).toBe(mounted.element);
    mounted.dispose();
    expect(() => mountEffect(host, "no-such-effect")).toThrow(/no effect "no-such-effect"/);
  });

  it("streams a Float32Array into a shader's instances control, and refuses where there is none", () => {
    const webgl = installFakeWebGl();
    const host = document.createElement("div");
    const mounted = mountEffect(host, "sprite-morph", { autoplay: false });
    mounted.setInstances("uItems", new Float32Array(20 * 3), 3);
    const gl = webgl.last();
    expect(gl.named("drawArraysInstanced").at(-1)?.args).toEqual([gl.TRIANGLES, 0, 6, 3]);
    expect(() => mounted.setInstances("uWords", null)).toThrow('has no instances control "uWords"; its instances controls are uItems');
    mounted.setInstances("uItems", null);
    // Back to the control's value: none given, so its default count (one sprite per letter of the atlas).
    expect(gl.named("drawArraysInstanced").at(-1)?.args).toEqual([gl.TRIANGLES, 0, 6, 5]);
    mounted.dispose();
    const vector = mountEffect(host, "typewriter", { autoplay: false });
    expect(() => vector.setInstances("uItems", new Float32Array(4))).toThrow(/"typewriter" is a vector effect, which has no instances control "uItems"/);
    vector.dispose();
  });

  it("draws on a transparent canvas when the effect can fade its backdrop, and an opaque one otherwise", () => {
    const webgl = installFakeWebGl();
    const host = document.createElement("div");
    mountEffect(host, "rainbow", { autoplay: false }).dispose();
    expect(webgl.last().attributes).toMatchObject({ alpha: true });
    mountEffect(host, "aurora", { autoplay: false }).dispose();
    expect(webgl.last().attributes).toMatchObject({ alpha: false });
  });
});

describe("UI components", () => {
  const knob = (host: HTMLElement) => host.querySelector("#slide")!.getAttribute("transform");
  const click = (host: HTMLElement) => host.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const key = (el: HTMLElement, k: string) => el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));

  it("a controlled switch shows the host's state, fires change on click and keys, and changes only when the host says", () => {
    const host = document.createElement("div");
    const events: [string, unknown][] = [];
    const toggle = mountEffect(host, "toggle-switch", { state: { checked: false }, onEvent: (name, detail) => events.push([name, detail]), label: "Wi-Fi", reducedMotion: "always" });
    expect(toggle.element.getAttribute("role")).toBe("switch");
    expect(toggle.element.getAttribute("aria-label")).toBe("Wi-Fi");
    expect(toggle.element.tabIndex).toBe(0);
    expect(toggle.element.getAttribute("aria-checked")).toBe("false");
    expect(knob(host)).toBe("translate(0 0)");

    click(host);
    expect(events).toEqual([["change", { checked: true }]]);
    // Controlled: nothing moves until the host passes the new state.
    expect(toggle.state).toEqual({ checked: false });
    expect(knob(host)).toBe("translate(0 0)");

    toggle.setState!({ checked: true });
    expect(toggle.state).toEqual({ checked: true });
    expect(toggle.element.getAttribute("aria-checked")).toBe("true");
    expect(knob(host)).toBe("translate(70 0)");

    key(toggle.element, " ");
    key(toggle.element, "Enter");
    key(toggle.element, "a");
    expect(events.slice(1)).toEqual([["change", { checked: false }], ["change", { checked: false }]]);
    toggle.setState!({ checked: false });
    expect(knob(host)).toBe("translate(0 0)");
    toggle.setState!({ checked: true });
    expect(knob(host)).toBe("translate(70 0)");
    toggle.dispose();
  });

  it("an uncontrolled switch flips itself and still fires change, starting from its data's state", () => {
    const host = document.createElement("div");
    const events: unknown[] = [];
    const toggle = mountEffect(host, "toggle-switch", { data: { checked: true }, onEvent: (_, detail) => events.push(detail), reducedMotion: "always" });
    expect(knob(host)).toBe("translate(70 0)");
    click(host);
    expect(toggle.state).toEqual({ checked: false });
    expect(knob(host)).toBe("translate(0 0)");
    click(host);
    expect(events).toEqual([{ checked: false }, { checked: true }]);
    expect(toggle.element.getAttribute("aria-checked")).toBe("true");
    toggle.dispose();
  });

  it("starts on a controlled checked state without playing to it", () => {
    const host = document.createElement("div");
    const toggle = mountEffect(host, "toggle-switch", { state: { checked: true } });
    expect(knob(host)).toBe("translate(70 0)");
    expect(toggle.player!.isPlaying).toBe(false);
    toggle.dispose();
  });

  it("takes typed data, shows its rest state under reduced motion, and describes its value", () => {
    const host = document.createElement("div");
    const bar = mountEffect(host, "progress-bar", { data: { value: 40, label: "Saving" }, reducedMotion: "always" });
    expect(bar.element.getAttribute("role")).toBe("progressbar");
    expect(bar.element.getAttribute("aria-label")).toBe("Saving");
    expect(bar.element.getAttribute("aria-valuenow")).toBe("40");
    // At rest: filled to 40% of the track, not faded out.
    expect(host.querySelector("#progressBarFill")!.getAttribute("width")).toBe("88");
    expect(host.querySelector("#progressBarBar")!.getAttribute("opacity")).toBe("1");
    expect(host.querySelector("#progressBarPercent")!.textContent).toBe("40%");
    bar.setData!({ value: 75 });
    expect(host.querySelector("#progressBarFill")!.getAttribute("width")).toBe("165");
    expect(host.textContent).toContain("Saving");
    expect(bar.element.getAttribute("aria-valuenow")).toBe("75");
    bar.dispose();

    const gauge = mountEffect(host, "gauge", { data: { value: 88, max: 160, unit: " km/h", label: "Speed" }, reducedMotion: "always" });
    expect(gauge.element.getAttribute("role")).toBe("meter");
    expect(gauge.element.getAttribute("aria-valuemax")).toBe("160");
    expect(gauge.element.getAttribute("aria-valuetext")).toBe("88 km/h");
    expect(host.querySelector("#gaugeValue")!.textContent).toBe("88 km/h");
    gauge.dispose();
  });

  it("plays once to its rest point, and keeps text controls working", () => {
    const host = document.createElement("div");
    const bar = mountEffect(host, "progress-bar", { values: { value: 30, label: "Old way" }, autoplay: false, reducedMotion: "never" });
    expect(bar.player!.duration).toBeLessThan(3300);
    bar.player!.seek(bar.player!.duration);
    expect(host.querySelector("#progressBarBar")!.getAttribute("opacity")).toBe("1");
    expect(host.textContent).toContain("Old way");
    bar.dispose();
  });

  it("refuses data that does not fit, and data for effects that are not UI", () => {
    const host = document.createElement("div");
    expect(() => mountEffect(host, "gauge", { data: { values: "1,2" } })).toThrow(/has no prop "values"/);
    expect(() => mountEffect(host, "typewriter", { data: { value: 1 } })).toThrow(/"typewriter" is not offered as a UI component/);
  });

  it("drives slider-scrub controlled state, keyboard stepping, and ARIA value attributes", () => {
    const host = document.createElement("div");
    const events: unknown[] = [];
    const slider = mountEffect(host, "slider-scrub", {
      data: { label: "Volume", min: 0, max: 100 },
      state: { value: 40 },
      onEvent: (name, detail) => events.push({ name, detail }),
      reducedMotion: "always",
    });
    expect(slider.element.getAttribute("role")).toBe("slider");
    expect(slider.element.getAttribute("aria-valuenow")).toBe("40");
    expect(host.querySelector("#value")!.textContent).toBe("40");
    slider.element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(events).toEqual([{ name: "change", detail: { value: 41 } }]);
    expect(slider.state).toEqual({ value: 40 });
    slider.setState!({ value: 80 });
    expect(slider.state).toEqual({ value: 80 });
    expect(slider.element.getAttribute("aria-valuenow")).toBe("80");
    expect(host.querySelector("#value")!.textContent).toBe("80");
    slider.dispose();
  });

  it("drives tooltip-pop and toast-notification open state and copy-button events", () => {
    const host = document.createElement("div");
    const tipEvents: unknown[] = [];
    const tip = mountEffect(host, "tooltip-pop", {
      data: { tip: "Help text" },
      state: { open: false },
      onEvent: (name, detail) => tipEvents.push({ name, detail }),
      reducedMotion: "always",
    });
    expect(tip.element.getAttribute("role")).toBe("tooltip");
    expect(tip.element.getAttribute("aria-expanded")).toBe("false");
    tip.element.dispatchEvent(new Event("pointerenter"));
    expect(tipEvents).toEqual([{ name: "change", detail: { open: true } }]);
    tip.setState!({ open: true });
    expect(tip.element.getAttribute("aria-expanded")).toBe("true");
    tip.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(tipEvents).toEqual([{ name: "change", detail: { open: true } }, { name: "change", detail: { open: false } }]);
    tip.dispose();

    const copyEvents: string[] = [];
    const copy = mountEffect(host, "copy-button", {
      data: { label: "Copy", doneText: "Copied!" },
      onEvent: (name) => copyEvents.push(name),
      reducedMotion: "always",
    });
    copy.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(copyEvents).toEqual(["copy"]);
    copy.dispose();
  });

  it("shows an open toast in view, with reduced motion on and off, and dismisses it", () => {
    const toast = (host: HTMLElement) => host.querySelector("#toast")!;
    const inView = (host: HTMLElement) => {
      const t = toast(host).getAttribute("transform")!;
      const x = Number(/translate\(\s*(-?[\d.]+)/.exec(t)?.[1]);
      return Math.abs(x) < 20 && Number(toast(host).getAttribute("opacity")) > 0;
    };
    for (const reducedMotion of ["always", "never"] as const) {
      const host = document.createElement("div");
      const events: unknown[] = [];
      const shown = mountEffect(host, "toast-notification", { data: { title: "Saved", message: "All good" }, state: { open: true }, onEvent: (_, d) => events.push(d), reducedMotion });
      expect(inView(host), reducedMotion).toBe(true);
      expect(Number(toast(host).getAttribute("opacity")), reducedMotion).toBe(1);
      // Escape asks to dismiss; controlled, it stays until the host says.
      shown.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      expect(events).toEqual([{ open: false }]);
      expect(inView(host)).toBe(true);
      shown.setState!({ open: false });
      expect(inView(host)).toBe(false);
      shown.setState!({ open: true });
      shown.player!.settle();
      expect(inView(host), reducedMotion).toBe(true);
      shown.dispose();

      // Its example, uncontrolled: open from its data, gone on Escape.
      const example = mountEffect(host, "toast-notification", { data: { title: "Key generated", message: "Ready", open: true }, reducedMotion });
      expect(inView(host), reducedMotion).toBe(true);
      example.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      expect(example.state).toEqual({ open: false });
      expect(inView(host)).toBe(false);
      example.dispose();
    }
  });

  it("keeps focus on an uncontrolled slider as arrow keys step it", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const events: unknown[] = [];
    const slider = mountEffect(host, "slider-scrub", { data: { label: "Volume", min: 0, max: 100, value: 40 }, onEvent: (_, d) => events.push(d), reducedMotion: "always" });
    slider.element.focus();
    expect(document.activeElement).toBe(slider.element);
    key(document.activeElement as HTMLElement, "ArrowRight");
    expect(document.activeElement).toBe(slider.element);
    key(document.activeElement as HTMLElement, "ArrowRight");
    expect(slider.state).toEqual({ value: 42 });
    expect(events).toEqual([{ value: 41 }, { value: 42 }]);
    expect(document.activeElement).toBe(slider.element);
    expect(slider.element.getAttribute("aria-valuenow")).toBe("42");
    slider.dispose();
    host.remove();
  });

  it("follows a slider drag across several moves, mapping the pointer onto the letterboxed track", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const events: number[] = [];
    const slider = mountEffect(host, "slider-scrub", { data: { label: "Volume", min: 0, max: 100, value: 0 }, onEvent: (_, d) => events.push(d.value as number), reducedMotion: "always" });
    // The element is 720 × 400; the 360 × 160 picture fits at 2× (720 × 320), letterboxed 40px top and bottom. The track spans x 40–320 of it, 80–640 on screen.
    const rect = { left: 0, top: 0, width: 720, height: 400, right: 720, bottom: 400, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    const proto = Element.prototype as unknown as { getBoundingClientRect: () => DOMRect };
    const original = proto.getBoundingClientRect;
    proto.getBoundingClientRect = () => rect;
    try {
      const pointer = (type: string, clientX: number, target: EventTarget) => target.dispatchEvent(new MouseEvent(type, { clientX, clientY: 200, bubbles: true }));
      pointer("pointerdown", 80 + 560 * 0.25, slider.element);
      expect(slider.state).toEqual({ value: 25 });
      // The picture is redrawn on each change; the drag carries on, heard on the window.
      pointer("pointermove", 80 + 560 * 0.5, window);
      pointer("pointermove", 80 + 560 * 0.75, window);
      pointer("pointermove", 700, window);
      expect(events).toEqual([25, 50, 75, 100]);
      expect(host.querySelector("#value")!.textContent).toBe("100");
      pointer("pointerup", 700, window);
      pointer("pointermove", 80, window);
      expect(slider.state).toEqual({ value: 100 });
    } finally {
      proto.getBoundingClientRect = original;
    }
    slider.dispose();
    host.remove();
  });

  it("refuses state that does not fit, with a sentence", () => {
    const host = document.createElement("div");
    const slider = mountEffect(host, "slider-scrub", { data: { min: 0, max: 100 }, state: { value: 10 }, reducedMotion: "always" });
    expect(() => slider.setState!({ value: "50" })).toThrow(/"slider-scrub"'s "value" must be a number, not "50"/);
    expect(() => slider.setState!({ value: 101 })).toThrow(/"value" is 101, outside its range; give a number from 0 to 100/);
    expect(() => slider.setState!({ checked: true })).toThrow(/"slider-scrub" has no state "checked"; its state is "value"/);
    expect(() => slider.setData!({ max: 5 })).toThrow(/"value" is 10, outside its range; give a number from 0 to 5/);
    expect(slider.state).toEqual({ value: 10 });
    slider.dispose();
    expect(() => mountEffect(host, "slider-scrub", { data: { min: 0, max: 100 }, state: { value: 300 } })).toThrow(/from 0 to 100/);
    const toggle = mountEffect(host, "toggle-switch", { state: { checked: false }, reducedMotion: "always" });
    expect(() => toggle.setState!({ checked: "yes" })).toThrow(/"toggle-switch"'s "checked" must be true or false, not "yes"/);
    toggle.dispose();
  });

  it("settles a loader given a real value, and loops one that cannot tell", () => {
    const host = document.createElement("div");
    const known = mountEffect(host, "slop-vat", { data: { value: 0.4 }, label: "Uploading", reducedMotion: "never" });
    expect(Number.isFinite(known.player!.duration)).toBe(true);
    known.player!.seek(known.player!.duration * 3);
    expect(known.player!.currentTime).toBe(known.player!.duration);
    known.setData!({ value: null });
    known.player!.seek(known.player!.duration * 2.5);
    expect(known.player!.currentTime).toBeLessThan(known.player!.duration);
    known.dispose();
  });

  it("loops continuous loaders when motion is allowed, and accepts structured data", () => {
    const host = document.createElement("div");
    const spin = mountEffect(host, "spinner", { label: "Loading", reducedMotion: "never" });
    spin.player!.seek(spin.player!.duration);
    expect(spin.player!.isPlaying).toBe(true);
    spin.dispose();

    const spinStill = mountEffect(host, "spinner", { label: "Loading", reducedMotion: "always" });
    expect(spinStill.player!.isPlaying).toBe(false);
    spinStill.dispose();

    const stats = mountEffect(host, "stat-cards", {
      data: { items: [{ value: "120+", label: "Regions" }, { value: "98%", label: "Uptime" }] },
      reducedMotion: "always",
    });
    expect(host.textContent).toContain("Regions");
    expect(host.textContent).toContain("Uptime");
    stats.setData!({ items: [{ value: "250", label: "Markets" }] });
    expect(host.textContent).toContain("Markets");
    stats.dispose();
  });
});

describe("multi-frame video shaders without a video", () => {
  /** A 2D canvas that draws nothing and reads back blank pixels: enough for the preview clip to run. */
  function stubCanvases() {
    const noop = () => undefined;
    const ctx = (width: number, height: number) =>
      new Proxy(
        { createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), getImageData: () => ({ data: new Uint8ClampedArray(width * height * 4) }) },
        { get: (target, key) => (key in target ? target[key as keyof typeof target] : noop), set: () => true },
      );
    class Canvas {
      constructor(public width: number, public height: number) {}
      getContext() {
        return ctx(this.width, this.height);
      }
    }
    class FakeImageData {
      constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
    }
    vi.stubGlobal("OffscreenCanvas", Canvas);
    vi.stubGlobal("ImageData", FakeImageData);
  }
  const liveOf = (mounted: ReturnType<typeof mountEffect>) => (mounted.renderer as unknown as { live: Map<string, unknown> }).live;

  it("play on Flair's preview clip, its frames bound to the picture and the earlier-frame slots", () => {
    installFakeWebGl();
    stubCanvases();
    try {
      const mounted = mountEffect(document.createElement("div"), "video-trail", { autoplay: false });
      const live = liveOf(mounted);
      expect(live.get("uImage")).toBeInstanceOf(OffscreenCanvas);
      expect(live.get("iFootage1")).toBeDefined();
      mounted.dispose();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keep a picture given to them still, and stop the clip when one is set later", () => {
    installFakeWebGl();
    stubCanvases();
    try {
      const given = mountEffect(document.createElement("div"), "video-trail", { subject: { image: "/still.png" }, autoplay: false });
      expect(liveOf(given).has("uImage")).toBe(false);
      given.dispose();

      vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => (queueMicrotask(() => f(0)), 1));
      const later = mountEffect(document.createElement("div"), "video-trail", { autoplay: false });
      expect(liveOf(later).has("uImage")).toBe(true);
      later.setValues({ uImage: "/still.png" });
      return new Promise<void>((resolve) =>
        queueMicrotask(() => {
          expect(liveOf(later).has("uImage")).toBe(false);
          later.dispose();
          resolve();
        }),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
