import { checkEffectProvider, checkEffectSequence, isEffectError, type EffectPixels } from "@pixerate/editor/effects";
import { getCameraMove } from "../catalog/camera.js";
import { getTimingEffect, timingLength, timingSample } from "../catalog/timing.js";
import { getTextTreatment, textTreatmentPlan, textTreatments } from "../catalog/treatment.js";
import { EFFECTS } from "../catalog/index.js";
import { SCENE_TEMPLATES } from "../catalog/templates.js";
import type { Scene } from "../scene/types.js";
import { EFFECT_META } from "../catalog/lazy.js";
import { PAINT_HINTS } from "../catalog/paint.js";
import { PRIMITIVES } from "../motion/library.js";
import { installFakeImages, installFakeWebGl, type FakeGl } from "../shader/test-utils.js";
import { ENDLESS_PLAY_MS } from "./effects.js";
import { sequenceOf } from "./templates.js";
import { flairEffects, type FlairEffectProvider, type SvgRasterizer } from "./index.js";

/** Draws a vector frame as a solid picture: jsdom has no SVG layout. */
const fakeRaster: SvgRasterizer = async (_motion, _time, { width, height }) => ({ width, height, data: new Uint8ClampedArray(width * height * 4).fill(200) });

const pixels = (width: number, height: number, value = 128): EffectPixels => ({ width, height, data: new Uint8ClampedArray(width * height * 4).fill(value) });

/** The error a call fails with, as an editor sees it: its `code` and message. */
async function failure(run: () => unknown): Promise<{ code?: string; message: string }> {
  try {
    await run();
  } catch (e) {
    return { code: isEffectError(e) ? e.code : undefined, message: (e as Error).message };
  }
  throw new Error("It did not fail.");
}

function setup(options: Parameters<typeof flairEffects>[0] = {}, gl: Parameters<typeof installFakeWebGl>[0] = {}) {
  const webgl = installFakeWebGl(gl);
  installFakeImages();
  return { webgl, provider: flairEffects({ rasterizeSvg: fakeRaster, ...options }) };
}

describe("flairEffects conforms to @pixerate/editor/effects", () => {
  it("passes checkEffectProvider over the whole catalog and every primitive", async () => {
    const { provider } = setup();
    expect(await checkEffectProvider(provider)).toEqual([]);
  }, 120_000);

  it("lists every effect and primitive once, with search('') the same as list()", async () => {
    const { provider } = setup();
    const list = await provider.list();
    expect(list).toHaveLength(EFFECTS.length + PRIMITIVES.length);
    expect(await provider.search("")).toEqual(list);
    expect(provider).toMatchObject({ id: "flair", name: "Flair", capabilities: { supportsHostImages: true, supportsVector: true, supportsMask: true, supportsFloat: true, supportsCamera: true, supportsTiming: true, supportsTextTreatments: true, defaultTextTreatment: "soft-sweep" } });
  });
});

describe("the catalog as the contract sees it", () => {
  let provider: FlairEffectProvider;
  beforeEach(() => {
    provider = setup().provider;
  });

  it("makes video filters filters that read source", async () => {
    const crt = await provider.describe("crt");
    expect(crt.uses).toContain("filter");
    expect(crt.inputs).toEqual([expect.objectContaining({ name: "source", kind: "image", required: true })]);
    expect(Object.keys(crt.controls.properties)).not.toContain("uImage");
  });

  it("makes transitions read from and to, with progress rather than uAnimate and uProgress controls", async () => {
    const wipe = await provider.describe("transition-wipe");
    expect(wipe.uses).toEqual(["transition"]);
    expect(wipe.inputs.map((i) => [i.name, i.required])).toEqual([
      ["from", true],
      ["to", true],
    ]);
    expect(Object.keys(wipe.controls.properties)).not.toEqual(expect.arrayContaining(["uAnimate"]));
    expect(wipe.controls.properties.uProgress).toBeUndefined();
    expect(wipe).toMatchObject({ loop: true, duration: 4000 });
  });

  it("names a background opacity control and gives every moving shader a play", async () => {
    const ripple = await provider.describe("neon-ripple");
    expect(ripple).toMatchObject({ backgroundOpacity: "uBackgroundAlpha", loop: true, duration: 2000 });
    expect(ripple.controls.properties.uBackgroundAlpha).toMatchObject({ type: "number", minimum: 0, maximum: 1 });
    expect(ripple.defaults.uBackgroundAlpha).toBe(1);
    // A shader that moves without repeating plays for ENDLESS_PLAY_MS; a still one has no duration.
    expect(await provider.describe("flow-particles")).toMatchObject({ loop: false, loopable: false, duration: ENDLESS_PLAY_MS, backgroundOpacity: "uBackgroundAlpha" });
    expect((await provider.describe("flow-particles")).loopDuration).toBeUndefined();
    expect(await provider.describe("starfield")).toMatchObject({ loop: true, loopable: true, loopDuration: 8, duration: 8000 });
    const still = (await provider.list()).find((e) => e.kind === "shader" && !EFFECT_META.find((m) => m.id === e.id)!.animated)!;
    expect(still.duration).toBeUndefined();
    expect((await provider.list()).filter((e) => (e as { backgroundOpacity?: string }).backgroundOpacity).length).toBeGreaterThan(50);
  });

  it("sorts the rest into generators, overlays and titles", async () => {
    expect((await provider.describe("aurora")).uses).toEqual(["generator"]);
    const overlay = (await provider.list()).find((e) => e.kind === "shader" && e.transparent)!;
    expect(overlay.uses).toContain("overlay");
    expect((await provider.describe("lower-third")).uses).toContain("title");
    expect((await provider.list({ use: "transition" })).length).toBe(38);
  });

  it("gives colours as #rrggbb, with defaults and presets that validate", async () => {
    const duotone = await provider.describe("image-duotone");
    expect(duotone.defaults.uShadow).toMatch(/^#[0-9a-f]{6}$/);
    expect(duotone.controls.properties.uShadow!.default).toBe(duotone.defaults.uShadow);
    expect(duotone.presets.map((p) => p.name)).toEqual(["Spotify", "Newsprint"]);
    expect(Object.values(duotone.presets[0]!.values).some((v) => typeof v === "string" && v.startsWith("#"))).toBe(true);
  });

  it("describes motion primitives with their parameters", async () => {
    const pop = await provider.describe("entrance.pop");
    expect(pop).toMatchObject({ kind: "motion", uses: ["motion"], category: "entrance", inputs: [] });
    for (const property of Object.values(pop.controls.properties)) expect(property.description).toBeTruthy();
  });

  it("searches by words, best first, and filters by use and kind", async () => {
    const fire = await provider.search("fire");
    expect(fire.length).toBeGreaterThan(0);
    expect(fire.every((e) => JSON.stringify(e).toLowerCase().includes("fire"))).toBe(true);
    expect((await provider.search("", { kind: "motion" })).length).toBe(PRIMITIVES.length);
    expect(await provider.search("", { limit: 3 })).toHaveLength(3);
  });

  it("refuses unknown ids with unknown_effect", async () => {
    expect(await failure(() => provider.describe("auroa"))).toMatchObject({ code: "unknown_effect", message: expect.stringContaining("auroa") });
    expect(await failure(() => provider.createRenderer("auroa", { width: 4, height: 4 }))).toMatchObject({ code: "unknown_effect" });
    expect(await failure(() => provider.applyVectorEffect!("auroa", "<svg/>"))).toMatchObject({ code: "unknown_effect" });
  });

  it("offers only the kinds asked for", async () => {
    const shaders = flairEffects({ kinds: ["shader"] });
    expect((await shaders.list()).every((e) => e.kind === "shader")).toBe(true);
    expect(shaders.capabilities.supportsVector).toBe(false);
    expect(await failure(() => shaders.describe("entrance.pop"))).toMatchObject({ code: "unknown_effect" });
  });
});

describe("paint hints", () => {
  it("declares paintHints, and gives each hinted effect its hint on its summary and description", async () => {
    const { provider } = setup();
    expect(provider.capabilities.paintHints).toBe(true);
    const painted = (await provider.list()).filter((s) => s.paint);
    expect(painted.map((s) => s.id).sort()).toEqual(Object.keys(PAINT_HINTS).sort());
    for (const summary of painted) expect((await provider.describe(summary.id)).paint, summary.id).toEqual(summary.paint);
    expect((await provider.describe("planet")).paint).toBeUndefined();
    expect((await provider.describe("click-ripple")).paint).toBeUndefined();
  });

  it("fills in what the hint leaves out: colours, values, live and a strip's repeat", async () => {
    const { provider } = setup();
    expect((await provider.describe("lava-flow")).paint).toEqual({ map: "stroke", colors: ["uLava", "uHot"], values: {}, live: true, repeat: "mirror" });
    expect((await provider.describe("glass-writing")).paint).toEqual({ map: "path", colors: ["uColorA", "uColorC"], values: { uBackgroundAlpha: 0, uDrawOn: 0 }, live: false, size: 32 });
    expect((await provider.describe("comet-trail")).paint).toEqual({ map: "path", colors: ["uTail", "uHead"], values: {}, live: true });
    expect((await provider.describe("starfield")).paint).toMatchObject({ map: "canvas", colors: ["uStar"], live: true });
    // Light painting draws the whole stroke, still, on a clear ground (its vignette and grain fade with it).
    expect((await provider.describe("light-painting")).paint).toEqual({ map: "path", colors: [], values: { uBackgroundAlpha: 0 }, live: false });
    expect((await provider.describe("neon-ripple")).paint).toEqual({ map: "canvas", colors: ["uNeon"], values: { uBackgroundAlpha: 0 }, live: true });
    // Top-level loopability metadata distinguishes clean loops from crossfade-required live paints.
    expect(await provider.describe("aurora")).toMatchObject({ loop: true, loopable: true, loopDuration: 8, duration: 8000 });
    expect(await provider.describe("prism-burst")).toMatchObject({ loop: false, loopable: false, duration: ENDLESS_PLAY_MS });
    expect(await provider.describe("comet-trail")).toMatchObject({ loop: false, loopable: false, duration: ENDLESS_PLAY_MS });
    // A single prism and its beam: painting only uncovers a fragment of it.
    expect((await provider.describe("prism-light")).paint).toBeUndefined();
  });

  it("gives hints an editor can apply as they are: colours and values its controls take, and a path control for path paint", async () => {
    const { provider } = setup({ kinds: ["shader"] });
    for (const id of Object.keys(PAINT_HINTS)) {
      const d = await provider.describe(id);
      const paint = d.paint!;
      const properties = d.controls.properties as Record<string, { anyOf?: { format?: string }[] }>;
      for (const name of [...paint.colors, ...Object.keys(paint.values)]) expect(properties[name], `${id}: ${name}`).toBeDefined();
      if (paint.map === "path") expect(Object.values(properties).some((p) => p.anyOf?.some((o) => o.format === "svg-path")), id).toBe(true);
      // Applied over the defaults, the hint's values render.
      const renderer = await provider.createRenderer(id, { width: 8, height: 8 });
      await expect(renderer.render({ time: 500, values: paint.values })).resolves.toMatchObject({ width: 8, height: 8 });
      renderer.dispose();
    }
  });
});

describe("rendering", () => {
  const lastGl = (webgl: ReturnType<typeof installFakeWebGl>): FakeGl => webgl.last();

  it("renders a shader at the time asked for, in ms, with contract values as Flair's", async () => {
    const { webgl, provider } = setup();
    const renderer = await provider.createRenderer("aurora", { width: 6, height: 4 });
    const out = await renderer.render({ time: 1500, values: { uSpeed: 2 } });
    expect([out.width, out.height, out.data.length]).toEqual([6, 4, 96]);
    expect(out.data).toBeInstanceOf(Uint8ClampedArray);
    const gl = lastGl(webgl);
    expect(gl.uniform("iTime")).toEqual([1.5]);
    expect(gl.uniform("uSpeed")).toEqual([2]);
    renderer.dispose();
  });

  it("takes hex colours, and refuses bad values with invalid_values, leaving the renderer usable", async () => {
    const { webgl, provider } = setup();
    const renderer = await provider.createRenderer("image-duotone", { width: 2, height: 2 });
    const source = pixels(2, 2);
    await renderer.render({ time: 0, inputs: { source }, values: { uShadow: "#ff0000" } });
    expect(lastGl(webgl).uniform("uShadow")).toEqual([[1, 0, 0]]);
    expect(await failure(() => renderer.render({ time: 0, inputs: { source }, values: { uShadow: "red" } }))).toMatchObject({ code: "invalid_values", message: expect.stringContaining("uShadow") });
    expect(await failure(() => renderer.render({ time: 0, inputs: { source }, values: { uContrast: 99 } }))).toMatchObject({ code: "invalid_values" });
    expect(await failure(() => renderer.render({ time: 0, inputs: { source }, values: { uNope: 1 } }))).toMatchObject({ code: "invalid_values" });
    await expect(renderer.render({ time: 0, inputs: { source } })).resolves.toMatchObject({ width: 2 });
  });

  it("shows inputs in their image controls, and says which inputs exist or are missing", async () => {
    const { webgl, provider } = setup();
    const renderer = await provider.createRenderer("crt", { width: 2, height: 2 });
    const source = pixels(3, 3, 7);
    await renderer.render({ time: 0, inputs: { source } });
    const uploaded = lastGl(webgl).textures.find((t) => (t.image as ImageData | undefined)?.data?.[0] === 7);
    expect(uploaded).toMatchObject({ flipped: true });
    expect(await failure(() => renderer.render({ time: 0, inputs: { source, extra: source } }))).toMatchObject({ code: "unsupported", message: expect.stringMatching(/no input "extra".*"source"/) });
    expect(await failure(() => renderer.render({ time: 0 }))).toMatchObject({ code: "unsupported", message: expect.stringContaining('needs the input "source"') });
  });

  it("drives a transition's progress: given, or time over its duration", async () => {
    const { webgl, provider } = setup();
    const renderer = await provider.createRenderer("transition-wipe", { width: 2, height: 2 });
    const inputs = { from: pixels(2, 2, 0), to: pixels(2, 2, 255) };
    await renderer.render({ time: 0, inputs, progress: 0.25 });
    const gl = lastGl(webgl);
    expect([gl.uniform("uAnimate"), gl.uniform("uProgress")]).toEqual([[0], [0.25]]);
    await renderer.render({ time: 3000, inputs });
    expect(gl.uniform("uProgress")).toEqual([0.75]);
    await renderer.render({ time: 9000, inputs });
    expect(gl.uniform("uProgress")).toEqual([1]);
  });

  it("refuses a render after dispose with disposed, and a time that is not a number", async () => {
    const { provider } = setup();
    const renderer = await provider.createRenderer("aurora", { width: 2, height: 2 });
    expect(await failure(() => renderer.render({ time: Number.NaN }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("time") });
    renderer.dispose();
    expect(await failure(() => renderer.render({ time: 0 }))).toMatchObject({ code: "disposed" });
  });

  it("refuses sizes below a pixel, a depth that is not 8, 16 or 32, and pixels from a primitive", async () => {
    const { provider } = setup();
    expect(await failure(() => provider.createRenderer("aurora", { width: 0, height: 4 }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("width and height") });
    expect(await failure(() => provider.createRenderer("aurora", { width: 2, height: 2, depth: 12 as never }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("8, 16 or 32") });
    expect(await failure(() => provider.createRenderer("entrance.pop", { width: 2, height: 2 }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("applyVectorEffect") });
  });

  it("renders deep layers in floats, giving float pixels in linear light with their 8-bit encoding", async () => {
    const { webgl, provider } = setup();
    const renderer = await provider.createRenderer("aurora", { width: 2, height: 2, depth: 16 });
    expect(renderer.depth).toBe(16);
    const out = await renderer.render({ time: 0 });
    expect(out.float).toBeInstanceOf(Float32Array);
    expect([out.float!.length, out.data.length]).toEqual([16, 16]);
    expect(lastGl(webgl).named("texImage2D").some((c) => c.args[2] === lastGl(webgl).RGBA16F)).toBe(true);
    const full = await provider.createRenderer("aurora", { width: 2, height: 2, depth: 32 });
    expect(full.depth).toBe(32);
  });

  it("gives 8-bit frames where the GPU cannot render to floats, and says so", async () => {
    installFakeWebGl({ extensions: [] });
    installFakeImages();
    const renderer = await flairEffects().createRenderer("aurora", { width: 2, height: 2, depth: 32 });
    expect(renderer.depth).toBe(8);
    expect((await renderer.render({ time: 0 })).float).toBeUndefined();
  });

  it("takes float pictures in, uploaded as floats", async () => {
    const { webgl, provider } = setup();
    const renderer = await provider.createRenderer("crt", { width: 2, height: 2, depth: 16 });
    const source: EffectPixels = { ...pixels(2, 2), float: new Float32Array(16).fill(2) };
    await renderer.render({ time: 0, inputs: { source } });
    expect(lastGl(webgl).named("texImage2D").some((c) => c.args[8] === source.float)).toBe(true);
  });

  it("masks a filter on the GPU, over its source", async () => {
    const { webgl, provider } = setup();
    const renderer = await provider.createRenderer("crt", { width: 2, height: 2 });
    const source = pixels(2, 2, 9);
    const mask = pixels(2, 2, 255);
    await renderer.render({ time: 0, inputs: { source }, mask });
    const gl = lastGl(webgl);
    const composite = gl.draws.find((d) => d.program?.shaders.some((sh) => sh.source.includes("flair_mask")))!;
    expect(composite).toBeDefined();
    expect((composite.textures[1] as { image?: { data?: Uint8ClampedArray } }).image?.data?.[0]).toBe(255);
    expect((composite.textures[2] as { image?: { data?: Uint8ClampedArray } }).image?.data?.[0]).toBe(9);
    // Without a mask the next frame is the effect alone.
    await renderer.render({ time: 0, inputs: { source } });
    expect(gl.draws.filter((d) => d.program?.shaders.some((sh) => sh.source.includes("flair_mask")))).toHaveLength(1);
  });

  it("renders vector effects with the rasteriser, at the time and values asked for", async () => {
    installFakeWebGl();
    const rasterize = vi.fn(fakeRaster);
    const provider = flairEffects({ rasterizeSvg: rasterize });
    const renderer = await provider.createRenderer("lower-third", { width: 4, height: 2 });
    const out = await renderer.render({ time: 250, values: { title: "Ada Lovelace" } as never });
    expect(out.width).toBe(4);
    const [motion, time, size] = rasterize.mock.calls[0]!;
    expect([time, size]).toEqual([250, { width: 4, height: 2 }]);
    expect(motion.svg).toContain("Ada Lovelace");
  });

  it("masks a vector effect by multiplying its alpha, and gives floats at depth 16", async () => {
    const { provider } = setup();
    const renderer = await provider.createRenderer("lower-third", { width: 2, height: 1, depth: 16 });
    const mask = { width: 2, height: 1, data: new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 0]) };
    const out = await renderer.render({ time: 0, mask });
    expect([out.data[3], out.data[7]]).toEqual([200, 0]);
    expect(out.float![3]).toBeCloseTo(200 / 255);
    expect(await failure(() => renderer.render({ time: 0, mask: pixels(4, 4) }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("2 × 1") });
  });

  it("in a Worker, refuses vector pixels without a rasteriser, saying what to do", async () => {
    installFakeWebGl();
    vi.stubGlobal("document", undefined);
    const provider = flairEffects();
    expect(provider.capabilities.supportsWorker).toBe(true);
    expect(await failure(() => provider.createRenderer("lower-third", { width: 4, height: 2 }))).toMatchObject({ code: "unsupported", message: expect.stringMatching(/Worker.*rasterizeSvg.*applyVectorEffect/) });
  });
});

describe("camera moves", () => {
  const stage = { width: 1920, height: 1080 };
  const wide = { zoom: 1, scrollX: 0, scrollY: 0 };
  const close = { zoom: 2, scrollX: -400, scrollY: -200 };
  let provider: FlairEffectProvider;
  beforeEach(() => {
    provider = setup().provider;
  });

  it("lists the moves as camera effects, with their role, length and cut", async () => {
    const moves = await provider.list({ kind: "camera" });
    expect(moves.map((m) => m.id)).toEqual(EFFECTS.filter((e) => e.kind === "camera").map((e) => e.id));
    expect(moves.find((m) => m.id === "camera-whip-pan")).toMatchObject({ kind: "camera", uses: ["camera"], camera: { role: "transition", durationMs: 600, cut: 0.5 } });
    expect(moves.find((m) => m.id === "camera-cut")).toMatchObject({ camera: { role: "transition", durationMs: 0 } });
    expect(moves.find((m) => m.id === "camera-cut")!.duration).toBeUndefined();
    expect(moves.find((m) => m.id === "camera-ken-burns")!.camera!.role).toBe("hold");
    const whip = await provider.describe("camera-whip-pan");
    expect(whip.inputs).toEqual([]);
    expect(whip.controls.properties.motionBlur).toMatchObject({ type: "number", minimum: 0, maximum: 3 });
    expect(whip.presets.map((p) => p.name)).toEqual(["Soft", "Hard"]);
  });

  it("gives the view the scene player gives, blur included", () => {
    const ctx = { from: wide, to: close, u: 0.25, ms: 600, stage };
    const view = provider.cameraView!("camera-whip-pan", ctx, { motionBlur: 3 });
    expect(view).toEqual(getCameraMove("camera-whip-pan")!.motion.view(ctx, { motionBlur: 3 }));
    expect(view.blur).toBeGreaterThan(0);
    expect(provider.cameraView!("camera-glide", { ...ctx, u: 1 })).toMatchObject({ zoom: 2, scrollX: -400, scrollY: -200 });
  });

  it("keys a move with the two keys of its cut", async () => {
    const sample = await provider.sampleCameraMove!("camera-whip-pan", { from: wide, to: close, ms: 600, stage, fps: 30 });
    expect(sample.cut).toBe(300);
    expect(sample.keys[0]!.t).toBe(0);
    expect(sample.keys.at(-1)!.t).toBe(600);
    expect(sample.keys.filter((k) => k.t === 300)).toHaveLength(2);
  });

  it("refuses what is not a camera move, a bad u and bad values, saying what to do", async () => {
    const ctx = { from: wide, to: close, u: 0.5, ms: 600, stage };
    expect(await failure(() => provider.cameraView!("no-such-move", ctx))).toMatchObject({ code: "unknown_effect" });
    expect(await failure(() => provider.cameraView!("crt", ctx))).toMatchObject({ code: "unsupported", message: expect.stringContaining('list({ kind: "camera" })') });
    expect(await failure(() => provider.cameraView!("camera-glide", { ...ctx, u: 2 }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("0 to 1") });
    expect(await failure(() => provider.cameraView!("camera-glide", { ...ctx, from: { zoom: 0, scrollX: 0, scrollY: 0 } }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("ctx.from") });
    expect(await failure(() => provider.cameraView!("camera-whip-pan", ctx, { motionBlur: 9 }))).toMatchObject({ code: "invalid_values" });
    expect(await failure(() => provider.sampleCameraMove!("camera-glide", { from: wide, to: close, ms: 600, stage, fps: 0 }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("fps") });
    expect(await failure(() => provider.createRenderer("camera-glide", { width: 8, height: 8 }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("cameraView") });
    expect(await failure(() => provider.openAuthoring!({ effectId: "camera-glide" }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("cameraView") });
  });

  it("leaves the moves out when the camera kind is not asked for", async () => {
    const without = setup({ kinds: ["shader", "vector", "motion"] }).provider;
    expect(without.capabilities.supportsCamera).toBe(false);
    expect((await without.list()).some((e) => e.kind === "camera")).toBe(false);
    expect(await failure(() => without.cameraView!("camera-glide", { from: wide, to: close, u: 0.5, ms: 600, stage }))).toMatchObject({ code: "unknown_effect" });
  });
});

describe("timing effects", () => {
  let provider: FlairEffectProvider;
  beforeEach(() => {
    provider = setup().provider;
  });

  it("lists them as timing effects with no inputs and no duration", async () => {
    const retimes = await provider.list({ kind: "timing" });
    expect(retimes.map((m) => m.id)).toEqual(EFFECTS.filter((e) => e.kind === "timing").map((e) => e.id));
    for (const r of retimes) {
      expect(r).toMatchObject({ kind: "timing", uses: ["timing"], loop: false });
      expect(r.duration).toBeUndefined();
    }
    const exposure = await provider.describe("long-exposure");
    expect(exposure.inputs).toEqual([]);
    expect(exposure.controls.properties.exposure).toMatchObject({ type: "number", minimum: 0.1, maximum: 10 });
    expect(exposure.presets.map((p) => p.name)).toContain("Light trails");
  });

  it("gives the lengths and samples Flair's own players use", () => {
    const speed = getTimingEffect("retime-speed")!;
    expect(provider.timingLength!("retime-speed", 6000, { speed: 0.5 })).toBe(timingLength(speed, 6000, { speed: 0.5 }));
    const exposure = getTimingEffect("long-exposure")!;
    const request = { time: 2000, footage: 6000, fps: 25 };
    const sample = provider.timingSample!("long-exposure", request, { exposure: 1, lighten: true });
    expect(sample).toEqual(timingSample(exposure, request, { exposure: 1, lighten: true }));
    expect(sample.blend).toBe("lighten");
    expect(sample.frames).toHaveLength(26);
  });

  it("refuses what is not a timing effect, bad footage and bad values, saying what to do", async () => {
    const request = { time: 0, footage: 1000 };
    expect(await failure(() => provider.timingSample!("no-such-retime", request))).toMatchObject({ code: "unknown_effect" });
    expect(await failure(() => provider.timingSample!("crt", request))).toMatchObject({ code: "unsupported", message: expect.stringContaining('list({ kind: "timing" })') });
    expect(await failure(() => provider.timingLength!("retime-speed", 0))).toMatchObject({ code: "unsupported", message: expect.stringContaining("above 0") });
    expect(await failure(() => provider.timingSample!("retime-speed", { ...request, fps: 0 }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("fps") });
    expect(await failure(() => provider.timingSample!("retime-speed", { ...request, time: Number.NaN }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("request.time") });
    expect(await failure(() => provider.timingLength!("retime-speed", 1000, { speed: 99 }))).toMatchObject({ code: "invalid_values" });
    expect(await failure(() => provider.createRenderer("retime-speed", { width: 8, height: 8 }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("timingSample") });
    expect(await failure(() => provider.openAuthoring!({ effectId: "retime-speed" }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("timingSample") });
  });

  it("leaves them out when the timing kind is not asked for", async () => {
    const without = setup({ kinds: ["shader", "vector", "motion", "camera"] }).provider;
    expect(without.capabilities.supportsTiming).toBe(false);
    expect((await without.list()).some((e) => e.kind === "timing")).toBe(false);
    expect(await failure(() => without.timingSample!("retime-speed", { time: 0, footage: 1000 }))).toMatchObject({ code: "unknown_effect" });
  });
});

describe("text treatments", () => {
  let provider: FlairEffectProvider;
  beforeEach(() => {
    provider = setup().provider;
  });
  const target = { lines: [{ x: 10, y: 20, width: 100, height: 18 }], caret: { x: 110, y: 20, height: 18 }, label: "Agent" };

  it("lists every treatment with the use text-treatment, no inputs, and the agent's colour as a string control", async () => {
    const listed = await provider.list({ kind: "text-treatment" });
    expect(listed.map((m) => m.id)).toEqual(textTreatments.map((e) => e.id));
    for (const t of listed) expect(t).toMatchObject({ kind: "text-treatment", uses: ["text-treatment"] });
    const sweep = await provider.describe("soft-sweep");
    expect(sweep.inputs).toEqual([]);
    expect(sweep.controls.properties.color).toMatchObject({ type: "string", pattern: "^#[0-9A-Fa-f]{6}$" });
    expect(sweep.defaults.color).toBe("#af52de");
    expect(sweep.presets.map((p) => p.name)).toContain("Blue");
  });

  it("plans exactly what Flair's own textTreatmentPlan plans, with colours as #rrggbb", () => {
    const curl = getTextTreatment("ribbon-curl")!;
    const request = { stage: "landed" as const, time: 700, target };
    const plan = provider.textTreatmentPlan!("ribbon-curl", request, { color: "#3366cc", darkTheme: true });
    expect(plan).toEqual(textTreatmentPlan(curl, { ...request, values: { color: [0x33 / 255, 0x66 / 255, 0xcc / 255], darkTheme: true } }));
    expect(plan.layers.some((l) => l.kind === "path" && l.segments!.length > 3)).toBe(true);
    expect(provider.textTreatmentPlan!("soft-sweep", { stage: "caret", time: 0, target, reduceMotion: true }).reduced).toBe(true);
  });

  it("draws radial halos, dims and blur only with shapes the editor's contract has", () => {
    const halo = provider.textTreatmentPlan!("caret-glow", { stage: "caret", time: 300, target });
    const flairHalo = textTreatmentPlan(getTextTreatment("caret-glow")!, { stage: "caret", time: 300, target });
    expect(flairHalo.layers.some((l) => l.gradient?.kind === "radial")).toBe(true);
    for (const l of halo.layers) {
      expect(l).not.toHaveProperty("blur");
      expect(l).not.toHaveProperty("evenOdd");
      if (l.gradient) expect(l.gradient).not.toHaveProperty("kind");
    }
    // The halo becomes concentric circles, brightest in the middle.
    const rings = halo.layers.filter((l) => l.source === "halo");
    expect(rings.length).toBeGreaterThan(1);
    for (const r of rings) expect(r.radius).toBeCloseTo(r.width / 2);

    // focus-dim, given a container (hosts can pass one through), dims around the lines without covering them.
    const lines = [
      { x: 10, y: 10, width: 80, height: 18 },
      { x: 10, y: 30, width: 50, height: 18 },
    ];
    const dimTarget = { ...target, lines, container: { x: 0, y: 0, width: 200, height: 60 } } as typeof target;
    const flairDim = textTreatmentPlan(getTextTreatment("focus-dim")!, { stage: "checking", time: 400, target: dimTarget }).layers.find((l) => l.source === "dim")!;
    expect(flairDim).toMatchObject({ kind: "path", evenOdd: true });
    const dims = provider.textTreatmentPlan!("focus-dim", { stage: "checking", time: 400, target: dimTarget }).layers.filter((l) => l.source === "dim");
    expect(dims.length).toBeGreaterThan(1);
    expect(dims.every((l) => l.kind === "rect")).toBe(true);
    const covered = (x: number, y: number) => dims.filter((l) => x >= l.x && x < l.x + l.width && y >= l.y && y < l.y + l.height).length;
    expect(covered(1, 1)).toBe(1);
    expect(covered(199, 59)).toBe(1);
    expect(covered(40, 19)).toBe(0);
    expect(covered(30, 35)).toBe(0);
    // Where the padded line boxes overlap, the area is a hole once, not dimmed again.
    for (let y = 0; y < 60; y += 0.5) expect(covered(40, y)).toBeLessThanOrEqual(1);
  });

  it("refuses the thinking stage, which the editor's contract has no name for", async () => {
    const request = { stage: "thinking" as "caret", time: 0, target };
    expect(await failure(() => provider.textTreatmentPlan!("soft-sweep", request))).toMatchObject({ code: "unsupported", message: expect.stringMatching(/no "thinking" stage.*mountTextTreatment/) });
  });

  it("refuses an unknown id, another kind, a bad request or bad values, saying what to do", async () => {
    const request = { stage: "caret" as const, time: 0, target };
    expect(await failure(() => provider.textTreatmentPlan!("no-such-look", request))).toMatchObject({ code: "unknown_effect" });
    expect(await failure(() => provider.textTreatmentPlan!("aurora", request))).toMatchObject({ code: "unsupported", message: expect.stringContaining('list({ kind: "text-treatment" })') });
    expect(await failure(() => provider.textTreatmentPlan!("soft-sweep", { ...request, stage: "wiggling" as "caret" }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("checking") });
    expect(await failure(() => provider.textTreatmentPlan!("soft-sweep", { ...request, time: -1 }))).toMatchObject({ code: "unsupported" });
    expect(await failure(() => provider.textTreatmentPlan!("soft-sweep", { ...request, target: { lines: [{ x: 0, y: 0, width: -1, height: 10 }] } }))).toMatchObject({ code: "unsupported" });
    expect(await failure(() => provider.textTreatmentPlan!("soft-sweep", request, { nope: 1 }))).toMatchObject({ code: "invalid_values" });
    expect(await failure(() => provider.textTreatmentPlan!("soft-sweep", request, { color: "purple-ish" }))).toMatchObject({ code: "invalid_values" });
    expect(await failure(() => provider.createRenderer("soft-sweep", { width: 8, height: 8 }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("textTreatmentPlan") });
    expect(await failure(() => provider.openAuthoring!({ effectId: "soft-sweep" }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("textTreatmentPlan") });
  });

  it("leaves them out when the text-treatment kind is not asked for", async () => {
    const without = setup({ kinds: ["shader", "vector", "motion", "camera", "timing"] }).provider;
    expect(without.capabilities.supportsTextTreatments).toBe(false);
    expect(without.capabilities.defaultTextTreatment).toBeUndefined();
    expect((await without.list()).some((e) => e.kind === "text-treatment")).toBe(false);
    expect(await failure(() => without.textTreatmentPlan!("soft-sweep", { stage: "caret", time: 0, target }))).toMatchObject({ code: "unknown_effect" });
  });
});

describe("sequence templates", () => {
  let provider: FlairEffectProvider;
  beforeEach(() => {
    provider = setup().provider;
  });

  it("lists the catalog's templates with their shots and length, and searches them", async () => {
    expect(provider.capabilities.supportsTemplates).toBe(true);
    const list = await provider.listTemplates!();
    expect(list.map((t) => t.id)).toEqual(SCENE_TEMPLATES.map((t) => t.id));
    expect(list.find((t) => t.id === "product-reveal")).toMatchObject({ name: "Product reveal", shots: 3, durationMs: expect.any(Number) });
    expect((await provider.listTemplates!({ query: "before after" })).map((t) => t.id)).toEqual(["before-after"]);
    expect(await provider.listTemplates!({ limit: 1 })).toHaveLength(1);
  });

  it("describes slots for a form, without subject defaults", async () => {
    const reveal = await provider.describeTemplate!("product-reveal");
    expect(reveal.slots.find((s) => s.name === "product")).toEqual(expect.objectContaining({ type: "image", hasDefault: true }));
    expect(reveal.slots.find((s) => s.name === "product")).not.toHaveProperty("default");
    expect(reveal.slots.find((s) => s.name === "holdMs")).toMatchObject({ type: "number", default: 2200, min: 1200, max: 6000, integer: true });
    expect(await failure(() => provider.describeTemplate!("no-such-template"))).toMatchObject({ code: "unknown_template" });
  });

  it("fills a template to a sequence of offered effects, camera moves and transitions", async () => {
    const result = await provider.instantiateTemplate!("product-reveal", { productName: "Orbit", holdMs: 3000, product: { slot: "hero" } }, { name: "orbit-launch" });
    if (!result.ok) throw new Error(result.errors.join(" "));
    const { sequence } = result;
    expect(sequence).toMatchObject({ name: "orbit-launch", title: "Orbit", stage: { width: 1920, height: 1080 } });
    expect(result.openSlots).toEqual(["hero"]);
    expect(result.notes).toEqual([]);
    expect(checkEffectSequence(sequence, await provider.list())).toEqual([]);
    const [first, second, third] = sequence.shots;
    expect(first).toMatchObject({ hold: 3000, camera: { framing: { x: 0, y: 0, width: 1920, height: 1080 }, during: "camera-ken-burns" } });
    expect(first!.layers.map((l) => l.effect)).toEqual(["mesh-gradient", "image-ken-burns"]);
    expect(first!.layers[1]!.subject).toEqual({ slot: "hero" });
    expect(second).toMatchObject({ camera: { framing: { x: 520, y: 200, width: 880, height: 495 }, in: "camera-punch-zoom" } });
    expect(second!.layers[0]!.values).toMatchObject({ name: "Orbit" });
    expect(third!.transition).toEqual({ effect: "transition-flare-wipe", ms: 900, values: { uColor: "#FF5A36" } });
  });

  it("refuses values that do not fit, all at once, naming each slot", async () => {
    const result = await provider.instantiateTemplate!("product-reveal", { holdMs: 99, mystery: 1, accent: "orange" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toHaveLength(3);
    expect(result.errors.join(" ")).toMatch(/holdMs/);
    expect(result.errors.join(" ")).toMatch(/no slot "mystery"/);
    expect(await failure(() => provider.instantiateTemplate!("no-such-template"))).toMatchObject({ code: "unknown_template" });
  });

  it("leaves out what the provider does not offer, saying so in notes", async () => {
    const without = setup({ kinds: ["shader", "vector", "motion"] }).provider;
    const result = await without.instantiateTemplate!("product-reveal");
    if (!result.ok) throw new Error(result.errors.join(" "));
    expect(result.sequence.shots[0]!.camera).not.toHaveProperty("during");
    expect(result.notes).toContainEqual(expect.stringContaining('"camera-ken-burns"'));
    expect(checkEffectSequence(result.sequence, await without.list())).toEqual([]);
  });
});

describe("a scene as a sequence", () => {
  it("frames dynamic framings, places layers by elements, and notes what a sequence cannot carry", () => {
    const scene: Scene = {
      name: "notes",
      shots: [
        {
          camera: { frame: ["card"], tilt: 20 },
          run: [{ type: "element", element: { id: "card", type: "rectangle", x: 100, y: 100, width: 400, height: 200 } }],
          layers: [
            { effect: "image-duotone", ids: ["card"], padding: 10, subject: { image: "a.png" } },
            { source: "void mainImage(out vec4 c, in vec2 p) { c = vec4(1.0); }" },
          ],
        },
        { camera: { x: 0, y: 0, width: 1920, height: 1080 }, transition: { effect: "transition-wipe" } },
      ],
    };
    const { sequence, notes } = sequenceOf(scene, (id) => id !== "transition-wipe");
    expect(sequence.shots[0]!.layers).toEqual([{ effect: "image-duotone", subject: { image: "a.png" }, rect: { x: 90, y: 90, width: 420, height: 220 } }]);
    expect(sequence.shots[0]!.camera!.framing!.width).toBeGreaterThan(400);
    expect(sequence.shots[1]!.camera).toMatchObject({ in: "camera-glide" });
    expect(sequence.shots[1]).not.toHaveProperty("transition");
    for (const said of ["camera angle", "element command", "placed by elements", "custom shader", '"transition-wipe"']) expect(notes.join(" ")).toContain(said);
  });
});

describe("applyVectorEffect", () => {
  const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><clipPath id="clip"><rect id="cliprect" width="10" height="10"/></clipPath></defs><g id="logo"><circle id="dot" cx="50" cy="50" r="10"/></g><rect id="bar" x="0" y="80" width="100" height="10"/></svg>';

  it("applies a primitive to each top-level element with an id, or the ones asked for", async () => {
    const { provider } = setup();
    const all = await provider.applyVectorEffect!("entrance.fade", SVG);
    // Each use is tagged with what it moved (primitives may wrap the element).
    expect(new Set(all.animate!.map((a) => a.tag))).toEqual(new Set(["entrance.fade@logo", "entrance.fade@bar"]));
    expect(all).toMatchObject({ loop: false });
    expect(all.duration).toBeGreaterThan(0);
    const one = await provider.applyVectorEffect!("entrance.fade", { svg: SVG, nodeIds: ["dot"] });
    expect(new Set(one.animate!.map((a) => a.tag))).toEqual(new Set(["entrance.fade@dot"]));
  });

  it("applies primitives that need more once given it: a fill to tint, a path to follow", async () => {
    const { provider } = setup();
    const art = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path id="route" d="M0 0 L100 100" fill="none"/><circle id="ball" r="5" fill="#ff0000"/></svg>';
    await expect(provider.applyVectorEffect!("emphasis.color-pulse", { svg: art, nodeIds: ["ball"] })).resolves.toMatchObject({ svg: expect.stringContaining("ball") });
    await expect(provider.applyVectorEffect!("path.follow", { svg: art, nodeIds: ["ball"] }, { path: "route" })).resolves.toMatchObject({ animate: [expect.objectContaining({ along: "route" })] });
  });

  it("checks a primitive's parameters against its schema", async () => {
    const { provider } = setup();
    expect(await failure(() => provider.applyVectorEffect!("entrance.fade", SVG, { nope: 1 }))).toMatchObject({ code: "invalid_values" });
  });

  it("says what to do with an SVG without ids, or no SVG", async () => {
    const { provider } = setup();
    expect(await failure(() => provider.applyVectorEffect!("entrance.fade", '<svg viewBox="0 0 1 1"><rect/></svg>'))).toMatchObject({ code: "unsupported", message: expect.stringContaining("nodeIds") });
    expect(await failure(() => provider.applyVectorEffect!("entrance.fade", "not svg"))).toMatchObject({ code: "unsupported" });
  });

  it("gives a vector effect's own animated SVG, with values filled in", async () => {
    const { provider } = setup();
    const motion = await provider.applyVectorEffect!("lower-third", SVG);
    expect(motion.svg).toContain("<svg");
    expect(motion).toMatchObject({ loop: true, hold: expect.any(Number) });
    expect(motion.duration).toBeGreaterThan(motion.hold!);
  });

  it("refuses shaders, which are pixels", async () => {
    const { provider } = setup();
    expect(await failure(() => provider.applyVectorEffect!("aurora", SVG))).toMatchObject({ code: "unsupported", message: expect.stringContaining("createRenderer") });
  });
});

describe("authoring", () => {
  /** The fake GPU fails a source containing COMPILE_ERROR, at line 3. */
  const BROKEN = { compileLog: "ERROR: 0:3: 'oops' : syntax error\n" };

  async function open(source: Parameters<NonNullable<FlairEffectProvider["openAuthoring"]>>[0] = { effectId: "aurora" }, gl: Parameters<typeof installFakeWebGl>[0] = BROKEN) {
    const { webgl, provider } = setup({}, gl);
    const session = await provider.openAuthoring!(source);
    return { webgl, provider, session };
  }

  it("passes the editor's authoring checks, opening shaders with their GLSL", async () => {
    const { provider } = setup();
    expect(provider.capabilities.supportsAuthoring).toBe(true);
    expect(await checkEffectProvider(provider, { ids: ["aurora", "crt", "transition-wipe"] })).toEqual([]);
    expect(flairEffects({ kinds: ["motion"] }).capabilities.supportsAuthoring).toBe(false);
  });

  it("gives compile errors from setSource on the source's lines, and clears them when fixed", async () => {
    const { session } = await open();
    expect(session.getState()).toMatchObject({ providerId: "flair", effectId: "aurora", kind: "shader", sourceLanguage: "glsl", compiled: true, issues: [] });
    const good = session.getState().source!;
    const lines = good.split("\n");
    lines.splice(2, 0, "COMPILE_ERROR");
    const result = await session.setSource!(lines.join("\n"));
    expect(result).toEqual({ ok: true, issues: [{ message: expect.stringContaining("oops"), line: 3, severity: "error" }] });
    expect(session.getState()).toMatchObject({ compiled: false, issues: [{ line: 3, severity: "error" }] });
    expect(await session.setSource!(good)).toEqual({ ok: true, issues: [] });
    expect(session.getState()).toMatchObject({ compiled: true, issues: [] });
    expect(await session.setSource!(42 as never)).toMatchObject({ ok: false, message: expect.stringContaining("string") });
  });

  it("adds a // @control uniform added to the source to the description", async () => {
    const { session } = await open();
    const before = session.getState().description;
    await session.setSource!(`${session.getState().source}\nuniform float uNew; // @control min=0 max=1 default=0.5 label="New"`);
    const { description, values } = session.getState();
    expect(description).not.toBe(before);
    expect(description.controls.properties.uNew).toMatchObject({ type: "number", minimum: 0, maximum: 1 });
    expect([description.defaults.uNew, values.uNew]).toEqual([0.5, 0.5]);
    expect(session.setValue("uNew", 0.75)).toEqual({ ok: true });
  });

  it("refuses bad values naming the control, all or nothing, changing nothing", async () => {
    const { session } = await open();
    const before = session.getState();
    expect(session.setValue("uSpeed", 9)).toEqual({ ok: false, message: expect.stringContaining('control "uSpeed"') });
    expect(session.setValue("uSped", 1)).toEqual({ ok: false, message: expect.stringMatching(/no control "uSped"; the controls are uSky, uGlowA/) });
    expect(session.setValues({ uSpeed: 1, uGlowA: 42 } as never)).toEqual({ ok: false, message: expect.stringContaining('control "uGlowA"') });
    expect(session.resetValues(["uNope"])).toMatchObject({ ok: false, message: expect.stringContaining("the controls are") });
    expect(session.setKeyframe("uSpeed", -1, 1)).toMatchObject({ ok: false, message: expect.stringContaining("0 or more") });
    expect(session.removeKeyframe("uSpeed", 10)).toMatchObject({ ok: false, message: expect.stringContaining("has none") });
    expect(session.applyPreset("Nope")).toMatchObject({ ok: false, message: expect.stringContaining('"Arctic", "Ember", "Ice"') });
    expect(session.setTiming({ duration: 0 })).toMatchObject({ ok: false });
    expect(session.getState()).toBe(before);
    expect(session.setValues({ uSpeed: 1, uGlowA: "#ff0000" })).toEqual({ ok: true });
    expect(session.getState().values).toMatchObject({ uSpeed: 1, uGlowA: "#ff0000" });
  });

  it("merges a gesture into one undo step, and undoes and redoes values and source", async () => {
    const { session } = await open();
    const { values, source } = session.getState();
    session.setValue("uSpeed", 0.5, { gesture: "drag" });
    session.setValue("uHeight", 0.9, { gesture: "drag" });
    session.setValue("uSpeed", 1.5, { gesture: "drag" });
    expect(session.getState().values).toMatchObject({ uSpeed: 1.5, uHeight: 0.9 });
    expect(session.undo()).toBe(true);
    expect(session.getState()).toMatchObject({ values, canUndo: false, canRedo: true });
    expect(session.redo()).toBe(true);
    expect(session.getState().values).toMatchObject({ uSpeed: 1.5, uHeight: 0.9 });

    await session.setSource!(`${source}\n// COMPILE_ERROR`);
    expect(session.getState().compiled).toBe(false);
    session.undo();
    expect(session.getState()).toMatchObject({ source, compiled: true });
    session.redo();
    expect(session.getState()).toMatchObject({ source: `${source}\n// COMPILE_ERROR`, compiled: false });
  });

  it("keeps the state object until something changes, and tells subscribers", async () => {
    const { session } = await open();
    const seen: unknown[] = [];
    const unsubscribe = session.subscribe((state) => seen.push(state));
    expect(session.getState()).toBe(session.getState());
    session.seek(99_999);
    expect(session.getState().time).toBe(session.getState().duration);
    expect(seen.at(-1)).toBe(session.getState());
    unsubscribe();
    session.seek(0);
    expect(seen).toHaveLength(1);
  });

  it("previews the keyframed values at each time, unless values are given", async () => {
    const { webgl, session } = await open();
    expect(session.setKeyframe("uSpeed", 0, 0)).toEqual({ ok: true });
    expect(session.setKeyframe("uSpeed", 1000, 2)).toEqual({ ok: true });
    expect(session.getState().tracks.uSpeed).toEqual([
      { time: 0, value: 0 },
      { time: 1000, value: 2 },
    ]);
    const preview = await session.createPreview({ width: 4, height: 4 });
    const out = await preview.render({ time: 500 });
    expect([out.width, out.height]).toEqual([4, 4]);
    expect(webgl.last().uniform("uSpeed")).toEqual([1]);
    expect(webgl.last().uniform("iTime")).toEqual([0.5]);
    await preview.render({ time: 1000 });
    expect(webgl.last().uniform("uSpeed")).toEqual([2]);
    await preview.render({ time: 500, values: { uSpeed: 0.25 } });
    expect(webgl.last().uniform("uSpeed")).toEqual([0.25]);
    await expect(preview.render({ time: 0, values: { uSpeed: "fast" } as never })).rejects.toMatchObject({ code: "invalid_values" });
  });

  it("previews the source as it is now: one that fails draws nothing, a fixed one draws again", async () => {
    const { webgl, session } = await open(undefined, { ...BROKEN, pixel: () => [9, 9, 9, 255] });
    const preview = await session.createPreview({ width: 2, height: 2 });
    expect((await preview.render({ time: 0 })).data[0]).toBe(9);
    const source = session.getState().source!;
    await session.setSource!(`${source}\n// COMPILE_ERROR`);
    const contexts = webgl.contexts.length;
    const failed = await preview.render({ time: 0 });
    expect([...failed.data]).toEqual(new Array(16).fill(0));
    expect(session.getState()).toMatchObject({ compiled: false, issues: [{ line: 3, severity: "error" }] });
    await session.setSource!(`${source}\n// fixed`);
    expect((await preview.render({ time: 0 })).data[0]).toBe(9);
    // Each new source got a pipeline of its own.
    expect(webgl.contexts.length).toBe(contexts + 2);
    expect(session.getState().compiled).toBe(true);
  });

  it("feeds a transition's from and to, and its progress over the timeline", async () => {
    const { webgl, session } = await open({ effectId: "transition-wipe" });
    const preview = await session.createPreview({ width: 2, height: 2 });
    await expect(preview.render({ time: 0 })).rejects.toMatchObject({ code: "unsupported", message: expect.stringContaining('"from"') });
    await preview.render({ time: session.getState().duration / 4, inputs: { from: pixels(2, 2), to: pixels(2, 2, 10) } });
    expect(webgl.last().uniform("uProgress")).toEqual([0.25]);
  });

  it("exports a document that reopens with its source, values, tracks and presets", async () => {
    const { provider, session } = await open();
    await session.setSource!(`${session.getState().source}\n// edited`);
    session.setValue("uGlowA", "#112233");
    session.setKeyframe("uHeight", 0, 0.1);
    session.setKeyframe("uHeight", 2000, 0.9, "ease-in");
    expect(session.savePreset("Mine")).toEqual({ ok: true });
    session.setTiming({ duration: 6000, loop: false });
    const saved = JSON.parse(JSON.stringify(session.exportDocument()));
    expect(saved).toMatchObject({ version: 1, providerId: "flair", effectId: "aurora", duration: 6000, loop: false, values: { uGlowA: "#112233" } });

    const state = session.getState();
    const reopened = (await provider.openAuthoring!({ document: saved })).getState();
    expect(reopened).toMatchObject({ source: state.source, values: state.values, tracks: state.tracks, duration: 6000, loop: false });
    expect(reopened.description.presets.map((p) => p.name)).toEqual(["Arctic", "Ember", "Ice", "Mine"]);
    expect(reopened.description.presets).toEqual(state.description.presets);

    // Only the contract's fields: the catalog effect with them over it.
    const { flair: _, ...contract } = saved;
    const fromContract = (await provider.openAuthoring!({ document: contract })).getState();
    expect(fromContract).toMatchObject({ values: state.values, tracks: state.tracks, duration: 6000 });
    expect(fromContract.description.presets.map((p) => p.name)).toEqual(["Arctic", "Ember", "Ice", "Mine"]);
  });

  it("opens GLSL given as the contract's source (as the Swift adapter saves it)", async () => {
    const { provider, session } = await open();
    const edited = `${session.getState().source}\n// edited on Swift's side`;
    const { flair: _, ...contract } = JSON.parse(JSON.stringify(session.exportDocument()));
    const opened = (await provider.openAuthoring!({ document: { ...contract, source: edited, sourceLanguage: "glsl" } })).getState();
    expect(opened.source).toBe(edited);
    expect(await failure(() => provider.openAuthoring!({ document: { ...contract, source: edited, sourceLanguage: "pixel" } }))).toMatchObject({
      code: "invalid_values",
      message: expect.stringContaining('/sourceLanguage: is "pixel"'),
    });
    expect(await failure(() => provider.openAuthoring!({ document: { ...contract, source: 7 } }))).toMatchObject({ code: "invalid_values", message: expect.stringContaining("/source") });
  });

  it("keeps a document's provider data until its source is edited", async () => {
    const { provider, session } = await open();
    const data = { metal: { sourceHash: "abc", msl: "…" } };
    const doc = { ...JSON.parse(JSON.stringify(session.exportDocument())), provider: data };
    const reopened = await provider.openAuthoring!({ document: doc });
    reopened.setValue("uSpeed", 0.9);
    expect(reopened.exportDocument()).toMatchObject({ provider: data, values: { uSpeed: 0.9 } });
    await reopened.setSource!(`${reopened.getState().source}\n// edited`);
    expect("provider" in reopened.exportDocument()).toBe(false);
    reopened.undo();
    expect(reopened.exportDocument()).toMatchObject({ provider: data });
    expect(await failure(() => provider.openAuthoring!({ document: { ...doc, provider: "metal" } }))).toMatchObject({ code: "invalid_values", message: expect.stringContaining("/provider") });
  });

  it("refuses a corrupted document with invalid_values, naming what is wrong", async () => {
    const { provider, session } = await open();
    const saved = JSON.parse(JSON.stringify(session.exportDocument()));
    const { flair: _, ...contract } = saved;
    expect(await failure(() => provider.openAuthoring!({ document: { ...saved, values: { uSpeed: "fast" } } }))).toMatchObject({ code: "invalid_values", message: expect.stringContaining("/values/uSpeed") });
    expect(await failure(() => provider.openAuthoring!({ document: { ...saved, flair: { version: 2 } } }))).toMatchObject({ code: "invalid_values", message: expect.stringContaining("/flair") });
    expect(await failure(() => provider.openAuthoring!({ document: { ...contract, tracks: { uNope: [] } } }))).toMatchObject({ code: "invalid_values", message: expect.stringContaining("/tracks/uNope") });
    expect(await failure(() => provider.openAuthoring!({ document: { ...contract, providerId: "other" } }))).toMatchObject({ code: "invalid_values", message: expect.stringContaining("/providerId") });
    expect(await failure(() => provider.openAuthoring!({ document: "nope" }))).toMatchObject({ code: "invalid_values" });
  });

  it("opens vector effects without source, with a preset's values, and refuses primitives and unknown ids", async () => {
    const { provider } = setup();
    const vector = (await provider.list({ kind: "vector" }))[0]!;
    const session = await provider.openAuthoring!({ effectId: vector.id });
    expect(session.getState()).toMatchObject({ kind: "vector", source: null, sourceLanguage: null, compiled: null });
    expect(await session.setSource!("<svg/>")).toMatchObject({ ok: false, message: expect.stringContaining("sourceLanguage is null") });
    const out = await (await session.createPreview({ width: 4, height: 2 })).render({ time: 0 });
    expect([out.width, out.height]).toEqual([4, 2]);

    const ember = (await provider.describe("aurora")).presets.find((p) => p.name === "Ember")!;
    expect((await provider.openAuthoring!({ effectId: "aurora", preset: "Ember" })).getState().values).toMatchObject(ember.values);
    expect(await failure(() => provider.openAuthoring!({ effectId: "aurora", preset: "Nope" }))).toMatchObject({ code: "unsupported", message: expect.stringContaining('"Arctic"') });
    expect(await failure(() => provider.openAuthoring!({ effectId: "entrance.pop" }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("applyVectorEffect") });
    expect(await failure(() => provider.openAuthoring!({ effectId: "auroa" }))).toMatchObject({ code: "unknown_effect" });
  });

  it("in a Worker without a rasteriser, refuses a vector preview saying what to do", async () => {
    const { provider } = setup();
    const vector = (await provider.list({ kind: "vector" }))[0]!;
    vi.stubGlobal("document", undefined);
    const worker = flairEffects();
    vi.unstubAllGlobals();
    const session = await worker.openAuthoring!({ effectId: vector.id });
    expect(await failure(() => session.createPreview({ width: 2, height: 2 }))).toMatchObject({ code: "unsupported", message: expect.stringContaining("rasterizeSvg") });
  });

  it("disposes its previews, and refuses writes once closed", async () => {
    const { session } = await open();
    const preview = await session.createPreview({ width: 2, height: 2 });
    session.dispose();
    expect(await failure(() => preview.render({ time: 0 }))).toMatchObject({ code: "disposed" });
    expect(session.setValue("uSpeed", 1)).toMatchObject({ ok: false, message: expect.stringContaining("closed") });
    expect(await session.setSource!("void mainImage(out vec4 c, in vec2 p) {}")).toMatchObject({ ok: false });
    expect(session.undo()).toBe(false);
    expect(() => session.dispose()).not.toThrow();
  });
});
