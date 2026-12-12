import { describe, expect, it, vi } from "vitest";
import { FakeGl, type FakeGlOptions } from "../testing/fake-gl.js";
import { scenePlan } from "../scene/plan.js";
import type { Scene } from "../scene/types.js";
import { SceneCompositor } from "./compositor.js";
import { sceneRecordingPlan } from "./scene.js";

const SHADER = "uniform float speed; // @control min=0 max=4 default=1\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) { fragColor = vec4(speed); }";

const scene: Scene = {
  name: "composite",
  stage: { width: 320, height: 180 },
  shots: [
    {
      hold: 400,
      title: "One",
      run: [{ type: "element", element: { id: "card", type: "rectangle", x: 40, y: 40, width: 100, height: 60, text: "Card" } }],
      layers: [
        { id: "bg", source: SHADER, until: { shots: 2 } },
        { id: "over", source: SHADER, role: "overlay", rect: { x: 0, y: 0, width: 50, height: 50 } },
      ],
    },
    { hold: 400, transition: { effect: "transition-wipe", ms: 200 } },
  ],
};

/** Fake WebGL2 contexts, and 2D contexts that take any call and record them in order (the canvas first). */
function fakeCanvases(options: FakeGlOptions = {}) {
  const calls: { name: string; args: unknown[] }[] = [];
  const gl: FakeGl[] = [];
  const contexts = new Map<HTMLCanvasElement, unknown>();
  const make = (canvas: HTMLCanvasElement) =>
    new Proxy(
      { canvas, measureText: (t: string) => ({ width: t.length * 10 }), getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) } as Record<string, unknown>,
      {
        get(target, key: string) {
          if (key in target) return target[key];
          return (...args: unknown[]) => calls.push({ name: key, args: [canvas, ...args] });
        },
        set(target, key: string, value) {
          target[key] = value;
          return true;
        },
      },
    );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement, kind: string, attributes?: unknown) {
    if (!contexts.has(this)) {
      if (kind === "webgl2") gl.push(new FakeGl(options, attributes) as never);
      contexts.set(this, kind === "webgl2" ? gl.at(-1) : make(this));
    }
    return contexts.get(this) as never;
  } as never);
  return { calls, gl, contexts };
}

describe("SceneCompositor", () => {
  it("draws background layers, the board, then overlays and words, each shader at the layer's time", async () => {
    const { calls, gl } = fakeCanvases();
    const plan = await scenePlan(scene);
    const compositor = new SceneCompositor(plan);
    await compositor.ready();
    expect(compositor.width).toBe(320);
    // Two layers and the transition each compile a shader.
    expect(gl).toHaveLength(3);

    calls.length = 0;
    await compositor.draw(200);
    const out = calls.filter((c) => c.args[0] === compositor.canvas).map((c) => c.name);
    const firstImage = out.indexOf("drawImage");
    expect(firstImage).toBeGreaterThan(out.indexOf("fillRect"));
    // The card is drawn after the background and before the overlay.
    const card = out.indexOf("rect");
    expect(card).toBeGreaterThan(firstImage);
    expect(out.lastIndexOf("drawImage")).toBeGreaterThan(card);
    expect(out).toContain("fillText");
    compositor.dispose();
  });

  it("blends the last frame into the next shot through the transition, with its progress", async () => {
    const { calls } = fakeCanvases();
    const plan = await scenePlan(scene);
    const compositor = new SceneCompositor(plan, { words: false });
    await compositor.ready();
    calls.length = 0;
    await compositor.draw(500);
    // The outgoing frame and the incoming shot are each drawn on their own canvas, then the transition over the output.
    const canvases = new Set(calls.filter((c) => c.name === "fillRect").map((c) => c.args[0]));
    expect(canvases.size).toBe(2);
    expect(canvases.has(compositor.canvas)).toBe(false);
    const onOutput = calls.filter((c) => c.args[0] === compositor.canvas && c.name === "drawImage");
    expect(onOutput).toHaveLength(1);
    compositor.dispose();
  });

  it("draws an overlay transition over the cut, cropped from its overscan, with the shots dipping under it", async () => {
    const { calls } = fakeCanvases();
    const overlaid: Scene = {
      name: "overlaid",
      stage: { width: 320, height: 180 },
      shots: [
        { hold: 400, layers: [{ id: "one", source: SHADER }] },
        { hold: 400, layers: [{ id: "two", source: SHADER }], transition: { effect: "comet-wand-sweep", ms: 400, overlay: { overscan: { left: 0.25 }, dip: 200, fadeOut: 0.5 } } },
      ],
    };
    const plan = await scenePlan(overlaid);
    expect(plan.transitions[0]).toMatchObject({ startMs: 200, ms: 400, overlay: { cutMs: 400, atCut: 0.5, dip: 200, fadeOut: 0.5 } });
    expect(plan.durationMs).toBe(800);
    const compositor = new SceneCompositor(plan, { words: false });
    await compositor.ready();
    const record = () => {
      calls.length = 0;
    };
    const drawn = () => calls.filter((c) => c.args[0] === compositor.canvas && c.name === "drawImage");

    record();
    await compositor.draw(300);
    // No blend: the scene is drawn straight onto the output, then the overlay over it, cropped to the screen.
    const images = drawn();
    expect(images).toHaveLength(2);
    const [canvas, sx, sy, sw, sh, dx, dy, dw, dh] = images[1]!.args.slice(1) as [HTMLCanvasElement, ...number[]];
    expect([canvas.width, canvas.height]).toEqual([400, 180]);
    expect([sx, sy, sw, sh, dx, dy, dw, dh]).toEqual([80, 0, 320, 180, 0, 0, 320, 180]);

    // Outside the overlay, only the layer is drawn.
    record();
    await compositor.draw(100);
    expect(drawn()).toHaveLength(1);
    record();
    await compositor.draw(700);
    expect(drawn()).toHaveLength(1);
    compositor.dispose();
  });

  it("runs a layer's filters over its picture in turn, and draws the last one", async () => {
    const { calls, gl, contexts } = fakeCanvases();
    const plan = await scenePlan({ name: "graded", stage: { width: 320, height: 180 }, shots: [{ hold: 400, layers: [{ id: "shot", source: SHADER, then: [{ effect: "film-look" }, { effect: "bloom", preset: "Dreamy" }] }] }] });
    expect(plan.layers[0]!.then!.map((f) => f.effect)).toEqual(["film-look", "bloom"]);
    const compositor = new SceneCompositor(plan, { words: false });
    await compositor.ready();
    // The layer's shader and each filter compile their own.
    expect(gl).toHaveLength(3);
    calls.length = 0;
    await compositor.draw(200);
    const canvasOf = (g: FakeGl) => [...contexts].find(([, c]) => c === g)![0];
    const drawn = calls.filter((c) => c.args[0] === compositor.canvas && c.name === "drawImage").map((c) => c.args[1]);
    expect(drawn).toEqual([canvasOf(gl[2]!)]);
    compositor.dispose();
  });

  it("refuses a plan of another version, saying how to make one", async () => {
    const plan = { ...(await scenePlan(scene)), version: 2 as never };
    expect(() => new SceneCompositor(plan)).toThrow(/version 1; this one is version 2\. Make it again with scenePlan/);
  });

  it("names the layer whose shader does not compile", async () => {
    fakeCanvases({ failMarker: "oops", compileLog: "ERROR: 0:3: 'oops' : syntax error" });
    const plan = await scenePlan({ name: "broken", shots: [{ layers: [{ id: "bad", source: `${SHADER}\n// oops` }] }] });
    const compositor = new SceneCompositor(plan);
    await expect(compositor.ready()).rejects.toThrow(/Layer "bad" cannot be drawn/);
    compositor.dispose();
  });
});

describe("sceneRecordingPlan", () => {
  it("records the whole scene at the stage's size by default", async () => {
    const rec = await sceneRecordingPlan(scene, { format: "gif", fps: 10 });
    expect({ ...rec, plan: undefined }).toMatchObject({ format: "gif", width: 320, height: 180, fps: 10, duration: 1, frames: 10, alpha: false });
    expect(rec.plan.layers.map((l) => l.key)).toEqual(["bg", "over"]);
  });

  it("refuses options out of range with what they should be", async () => {
    await expect(sceneRecordingPlan(scene, { format: "gif", fps: 0 })).rejects.toThrow(/fps must be a number above 0/);
    await expect(sceneRecordingPlan(scene, { format: "gif", duration: -1 })).rejects.toThrow(/duration must be a number above 0/);
    await expect(sceneRecordingPlan(scene, { format: "mov" as never })).rejects.toThrow(/format is one of "mp4", "webm", "gif" or "png"/);
  });
});
