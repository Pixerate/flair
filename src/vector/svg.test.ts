import { describe, expect, it } from "vitest";
import { ManualClock } from "../time/clock.js";
import { animateCount, parseSvg, svgDuration, SvgPlayer, svgView } from "./svg.js";
import { formatCount, type SvgMotion } from "./motion.js";

const media: SvgMotion = {
  svg: `<svg viewBox="0 0 200 100" onload="evil()">
    <script>evil()</script>
    <rect id="bar" x="10" y="100" width="20" height="0" fill="#000000"/>
    <path id="route" d="M0 50 L200 50" stroke="#333"/>
    <text id="total">0</text>
    <image href="https://x.test/a.png"/>
  </svg>`,
  animate: [
    { id: "bar", attrs: { y: [100, 20], height: [0, 80] }, ms: 1000, ease: "linear" },
    { id: "bar", step: 1, attrs: { fill: ["#000000", "#ff0000"] }, ms: 0 },
    { id: "route", step: 1, draw: true, ms: 1000, ease: "linear" },
    { id: "total", count: [0, 80], format: "{n}%", ms: 1000, ease: "linear" },
  ],
};

describe("parseSvg", () => {
  it("drops scripts, handlers and outside links", () => {
    const svg = parseSvg(media.svg)!;
    expect(svg.querySelector("script")).toBeNull();
    expect(svg.getAttribute("onload")).toBeNull();
    expect(svg.querySelector("image")!.getAttribute("href")).toBeNull();
    expect(parseSvg("<div>no</div>")).toBeUndefined();
  });

  it("drops SMIL animations that would set a link or handler while running", () => {
    for (const [tag, target] of [
      ["set", "href"],
      ["animate", "xlink:href"],
      ["set", " SRC "],
      ["animate", "onbegin"],
      ["animateTransform", "onclick"],
      ["animateMotion", "href"],
    ]) {
      const svg = parseSvg(
        `<svg xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10"><a href="#ok"><circle r="4"/>` +
          `<${tag} attributeName="${target}" to="javascript:alert(1)" values="javascript:alert(1)" begin="0s"><set attributeName="r" to="1"/></${tag}></a></svg>`,
      )!;
      expect(svg.querySelector("a")!.getAttribute("href"), `${tag} ${target}`).toBe("#ok");
      expect(svg.innerHTML, `${tag} ${target}`).not.toMatch(/javascript|attributeName/);
    }
  });

  it("keeps harmless SMIL animations", () => {
    const svg = parseSvg(`<svg viewBox="0 0 10 10"><circle r="4"><animate attributeName="r" from="1" to="4" dur="1s"/><set attributeName="fill" to="red"/></circle></svg>`)!;
    expect(svg.querySelector("animate")!.getAttribute("attributeName")).toBe("r");
    expect(svg.querySelector("set")!.getAttribute("attributeName")).toBe("fill");
  });
});

describe("svgView", () => {
  it("draws each frame from the time and steps alone", () => {
    const view = svgView(media);
    const bar = () => view.element.querySelector("#bar")!;
    view.draw(500, []);
    expect(bar().getAttribute("height")).toBe("40");
    expect(bar().getAttribute("y")).toBe("60");
    expect(view.element.querySelector("#total")!.textContent).toBe("40%");
    // The route waits for step 1, hidden until then
    const route = view.element.querySelector("#route")!;
    expect(route.getAttribute("stroke-dashoffset")).toBe("1");
    view.draw(3500, [3000]);
    expect(route.getAttribute("stroke-dashoffset")).toBe("0.5");
    expect(bar().getAttribute("fill")).toBe("#ff0000");
    // Back in time (a seek) gives the earlier frame again
    view.draw(500, []);
    expect(bar().getAttribute("fill")).toBe("#000000");
    expect(bar().getAttribute("height")).toBe("40");
  });
});

describe("svgView views and variables", () => {
  it("zooms the picture to a box and back to the whole", () => {
    const view = svgView({
        svg: '<svg viewBox="0 0 800 500"><rect id="r" width="10" height="10"/></svg>',
      animate: [
        { view: [100, 100, 400, 250], ms: 1000, ease: "linear" },
        { view: [0, 0, 800, 500], step: 1, ms: 1000, ease: "linear" },
      ],
    });
    const box = () => view.element.querySelector("svg")!.getAttribute("viewBox");
    view.draw(500, []);
    expect(box()).toBe("50 50 600 375");
    view.draw(5000, [9000]);
    expect(box()).toBe("100 100 400 250");
    view.draw(9500, [9000]);
    expect(box()).toBe("50 50 600 375");
  });

  it("keeps the whole picture where an element cannot be measured", () => {
    // jsdom lays nothing out, so an element's box is unknown
    const view = svgView({
        svg: '<svg viewBox="0 0 800 500"><path id="leg" d="M0 0 L10 10"/><circle id="dot"/></svg>',
      animate: [
        { view: "leg", ms: 0 },
        { id: "dot", along: "leg", ms: 0 },
      ],
    });
    view.draw(100, []);
    expect(view.element.querySelector("svg")!.getAttribute("viewBox")).toBe("0 0 800 500");
  });

  it("keeps data-fixed elements in an unzoomed layer over the picture", () => {
    const view = svgView({
        svg: '<svg viewBox="0 0 800 500" font-family="Inter"><text id="title" data-fixed="">Route</text><path id="leg" d="M0 0 L10 10"/></svg>',
      animate: [
        { view: [0, 0, 400, 250], ms: 0 },
        { id: "title", attrs: { opacity: [0, 1] }, ms: 0 },
      ],
    });
    view.draw(100, []);
    const [picture, layer] = [...view.element.querySelectorAll("svg")];
    expect(picture!.getAttribute("viewBox")).toBe("0 0 400 250");
    expect(layer!.getAttribute("viewBox")).toBe("0 0 800 500");
    expect(layer!.getAttribute("font-family")).toBe("Inter");
    // Still animated by id where it moved
    expect(layer!.querySelector("#title")!.getAttribute("opacity")).toBe("1");
    expect(picture!.querySelector("#title")).toBeNull();
  });

  it("keeps data-nonscaling elements the same size on screen as the picture zooms", () => {
    const view = svgView({
        svg: '<svg viewBox="0 0 800 500"><g transform="translate(100 100)"><g id="pin" data-nonscaling=""><circle r="6"/></g></g></svg>',
      animate: [{ view: [0, 0, 200, 125], step: 1, ms: 0 }],
    });
    const pin = () => view.element.querySelector("#pin")!;
    view.draw(0, []);
    expect(pin().getAttribute("transform")).toBeNull();
    // Zoomed in 4×: drawn at a quarter of its size, so it looks the same
    view.draw(5000, [1000]);
    expect(pin().getAttribute("transform")).toBe("scale(0.25)");
  });
});

describe("SvgPlayer", () => {
  it("loops the picture on its clock, and seeks", async () => {
    const clock = new ManualClock();
    const host = document.createElement("div");
    const player = new SvgPlayer(host, media, { clock, hold: 0 });
    expect(player.duration).toBe(svgDuration(media));
    expect(player.duration).toBe(1000);
    const height = () => host.querySelector("#bar")!.getAttribute("height");
    expect(height()).toBe("0");
    await clock.advance(16);
    await clock.advance(484);
    expect(height()).toBe("40");
    player.seek(1250);
    expect(height()).toBe("20");
    player.pause();
    await clock.advance(400);
    expect(height()).toBe("20");
    player.dispose();
    expect(host.querySelector("svg")).toBeNull();
  });

  it("pauses and resumes when scrolled out of view with pauseWhenHidden", () => {
    let callback: IntersectionObserverCallback | null = null;
    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        callback = cb;
      }
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
      takeRecords = vi.fn().mockReturnValue([]);
      root = null;
      rootMargin = "";
      thresholds = [];
    }
    const origObserver = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = MockIntersectionObserver as unknown as typeof IntersectionObserver;
    try {
      const clock = new ManualClock();
      const host = document.createElement("div");
      const player = new SvgPlayer(host, media, { clock, pauseWhenHidden: true });
      expect(player.isPlaying).toBe(true);

      // Scrolled out of view
      callback!([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver);
      expect(player.isPlaying).toBe(false);

      // Scrolled back into view
      callback!([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
      expect(player.isPlaying).toBe(true);

      player.dispose();
    } finally {
      globalThis.IntersectionObserver = origObserver;
    }
  });

  it("defers playback until scrolled into view with playOnEnter", () => {
    let callback: IntersectionObserverCallback | null = null;
    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        callback = cb;
      }
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
      takeRecords = vi.fn().mockReturnValue([]);
      root = null;
      rootMargin = "";
      thresholds = [];
    }
    const origObserver = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = MockIntersectionObserver as unknown as typeof IntersectionObserver;
    try {
      const clock = new ManualClock();
      const host = document.createElement("div");
      const player = new SvgPlayer(host, media, { clock, playOnEnter: true });
      // Should not start playing initially when playOnEnter is true
      expect(player.isPlaying).toBe(false);

      // Enters view
      callback!([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
      expect(player.isPlaying).toBe(true);

      player.dispose();
    } finally {
      globalThis.IntersectionObserver = origObserver;
    }
  });

  it("resets playback to 0 ms and hides the view when hideWhenPaused is true", async () => {
    const clock = new ManualClock();
    const host = document.createElement("div");
    const player = new SvgPlayer(host, media, {
      clock,
      autoplay: false,
      hideWhenPaused: true,
      hold: 0,
    });
    expect(player.view.element.style.visibility).toBe("hidden");

    player.play();
    expect(player.view.element.style.visibility).toBe("visible");
    await clock.advance(500);
    expect(player.currentTime).toBe(500);
    expect(host.querySelector("#bar")!.getAttribute("height")).toBe("40");

    player.reset();
    expect(player.isPlaying).toBe(false);
    expect(player.currentTime).toBe(0);
    expect(host.querySelector("#bar")!.getAttribute("height")).toBe("0");
    expect(player.view.element.style.visibility).toBe("hidden");
    player.dispose();
  });
});

describe("formatCount and animateCount", () => {
  it("formats numbers with decimals and custom templates", () => {
    expect(formatCount(42.6)).toBe("43");
    expect(formatCount(42.678, { decimals: 1, format: "${n}M" })).toBe("$42.7M");
  });

  it("counts from start to finish on a clock and can be cancelled", async () => {
    const clock = new ManualClock();
    const values: string[] = [];
    const cancel = animateCount({
      from: 2000,
      to: 2024,
      ms: 1000,
      ease: "linear",
      clock,
      onUpdate: (text) => values.push(text),
    });
    expect(values).toEqual(["2000"]);
    await clock.advance(500);
    expect(values).toEqual(["2000", "2012"]);
    cancel();
    await clock.advance(500);
    expect(values).toEqual(["2000", "2012"]);
  });
});


describe("SvgPlayer triggers", () => {
  it("plays to the end while hovered and back to the start after", async () => {
    const clock = new ManualClock();
    const host = document.createElement("div");
    const player = new SvgPlayer(host, media, { clock, trigger: "hover" });
    const height = () => host.querySelector("#bar")!.getAttribute("height");
    await clock.advance(500);
    expect(player.isPlaying).toBe(false);
    expect(height()).toBe("0");
    host.dispatchEvent(new Event("pointerenter"));
    await clock.advance(16);
    await clock.advance(1100);
    expect(player.currentTime).toBe(player.duration);
    expect(player.isPlaying).toBe(false);
    host.dispatchEvent(new Event("pointerleave"));
    await clock.advance(16);
    await clock.advance(1100);
    expect(player.currentTime).toBe(0);
    expect(height()).toBe("0");
    player.dispose();
  });

  it("plays the next step on each click, starting over after the last", async () => {
    const clock = new ManualClock();
    const host = document.createElement("div");
    const toggle = {
      svg: `<svg viewBox="0 0 10 10"><rect id="knob" x="0" width="2" height="2"/></svg>`,
      animate: [
        { id: "knob", step: 1, attrs: { x: [0, 8] as const }, ms: 100, ease: "linear" as const },
        { id: "knob", step: 2, attrs: { x: [8, 0] as const }, ms: 100, ease: "linear" as const },
      ],
    };
    const player = new SvgPlayer(host, toggle, { clock, trigger: "click" });
    const x = () => host.querySelector("#knob")!.getAttribute("x");
    expect(x()).toBe("0");
    host.dispatchEvent(new Event("click"));
    await clock.advance(16);
    await clock.advance(200);
    expect(x()).toBe("8");
    expect(player.isPlaying).toBe(false);
    host.dispatchEvent(new Event("click"));
    await clock.advance(16);
    await clock.advance(200);
    expect(x()).toBe("0");
    host.dispatchEvent(new Event("click"));
    await clock.advance(16);
    await clock.advance(60);
    expect(Number(x())).toBeGreaterThan(0);
    expect(Number(x())).toBeLessThan(8);
    await clock.advance(200);
    expect(x()).toBe("8");
    player.dispose();
  });

  it("scrubs with the page under a scroll trigger, over its scroll range", () => {
    vi.stubGlobal("innerHeight", 1000);
    vi.stubGlobal("requestAnimationFrame", undefined);
    const host = document.createElement("div");
    let top = 1000;
    host.getBoundingClientRect = () => ({ top, height: 0, bottom: top, left: 0, right: 0, width: 0, x: 0, y: top, toJSON() {} }) as DOMRect;
    const player = new SvgPlayer(host, media, { trigger: "scroll" });
    const height = () => Number(host.querySelector("#bar")!.getAttribute("height"));
    expect(player.currentTime).toBe(0);
    expect(player.isPlaying).toBe(false);
    // Progress 0.35, halfway through the default range [0.1, 0.6].
    top = 650;
    window.dispatchEvent(new Event("scroll"));
    expect(player.currentTime).toBeCloseTo(player.duration / 2);
    expect(height()).toBeGreaterThan(0);
    top = 0;
    window.dispatchEvent(new Event("scroll"));
    expect(player.currentTime).toBe(player.duration);
    top = 950;
    window.dispatchEvent(new Event("scroll"));
    expect(player.currentTime).toBe(0);
    expect(player.scrollPosition(0.6)).toBe(1);
    player.dispose();
  });

  it("can be scrubbed by its host, which stops it following the page", () => {
    vi.stubGlobal("requestAnimationFrame", undefined);
    const host = document.createElement("div");
    const player = new SvgPlayer(host, media, { trigger: "scroll", scrollRange: [0, 1] });
    player.setProgress(0.25);
    expect(player.currentTime).toBeCloseTo(player.duration / 4);
    window.dispatchEvent(new Event("scroll"));
    expect(player.currentTime).toBeCloseTo(player.duration / 4);
    player.dispose();
  });

  it("can be driven by its host", async () => {
    const clock = new ManualClock();
    const host = document.createElement("div");
    const player = new SvgPlayer(host, media, { clock, trigger: "press" });
    player.setActive(true);
    await clock.advance(16);
    await clock.advance(400);
    expect(player.currentTime).toBeGreaterThan(300);
    window.dispatchEvent(new Event("pointerup"));
    await clock.advance(16);
    await clock.advance(1000);
    expect(player.currentTime).toBe(0);
    player.dispose();
  });
});

describe("ids in live views", () => {
  const picture: SvgMotion = {
    svg: `<svg viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/></linearGradient><path id="shape" d="M0 0 L5 5"/></defs><rect id="box" fill="url(#g)" style="stroke: url('#g')" width="4" height="4"/><use id="copy" href="#shape"/></svg>`,
    animate: [{ id: "box", attrs: { width: [4, 8], fill: ["url(#g)", "url(#g)"] }, ms: 100 }],
  };

  it("gives the ids a picture refers to a suffix of its own, so two pictures never share them", () => {
    const [a, b] = [svgView(picture), svgView(picture)];
    a.draw(50);
    b.draw(50);
    const gradient = (v: typeof a) => v.element.querySelector("linearGradient")!.id;
    expect(gradient(a)).not.toBe(gradient(b));
    for (const v of [a, b]) {
      const box = v.element.querySelector("rect")!;
      expect(box.id).toBe("box");
      expect(box.getAttribute("fill")).toBe(`url(#${gradient(v)})`);
      expect(box.getAttribute("style")).toContain(`url('#${gradient(v)}')`);
      expect(box.getAttribute("width")).not.toBe("4");
      expect(v.element.querySelector("use")!.getAttribute("href")).toBe(`#${v.element.querySelector("path")!.id}`);
      expect(v.element.querySelector("linearGradient")!.getAttribute("data-flair-id")).toBe("g");
    }
  });

  it("reports picked elements by the ids as written", () => {
    const picked: string[] = [];
    const view = svgView(picture, { onPick: (id) => picked.push(id) });
    view.draw(0);
    view.element.querySelector("path")!.dispatchEvent(new Event("click", { bubbles: true }));
    expect(picked).toEqual(["shape"]);
  });
});
