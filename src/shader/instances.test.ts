import { Ajv2020 } from "ajv/dist/2020.js";
import { afterEach, describe, expect, it } from "vitest";
import {
  compileShader,
  controlSchema,
  controlsSchema,
  checkControlValue,
  describeValue,
  drawFrame,
  packInstanceItems,
  parseControls,
  ShaderFrames,
  ShaderPipeline,
  ShaderRenderer,
  splitShaderStages,
  standaloneHtml,
} from "./index.js";
import { FakeGl, asGl, installFakeWebGl } from "./test-utils.js";
import { findEffects } from "../catalog/index.js";
import { callTool, createEffectToolProvider, EffectEditor } from "../editor/index.js";
import { applySceneTool } from "../agent/index.js";
import type { Scene } from "../scene/index.js";

const SAMPLE_INSTANCED = `
uniform float uProgress; // @control min=0 max=1 default=0.5 label="Progress"
// @instances uItems max=16 label="Words"
in vec4 fromRect; // @field label="From" default=0,0,100,40
in vec4 toRect;   // @field label="To" default=10,20,100,40
in float angle;   // @field label="Angle" default=0

// @vertex
void mainVertex(out FlairVertex v, in int instanceId, in vec2 quadUv) {
  vec4 r = mix(fromRect, toRect, uProgress);
  v.position = r.xy + quadUv * r.zw;
  v.uv = quadUv;
  v.data = vec4(angle, float(instanceId), 0.0, 1.0);
}

// @fragment
void mainSprite(out vec4 fragColor, in FlairFragment frag) {
  fragColor = vec4(frag.uv, 0.5, 1.0);
}
`.trim();

describe("instanced sprite pass", () => {
  let restore: (() => void) | undefined;
  afterEach(() => {
    restore?.();
    restore = undefined;
  });

  it("parses @instances and @field declarations with exact offsets and strides", () => {
    const controls = parseControls(SAMPLE_INSTANCED);
    expect(controls.map((c) => [c.name, c.type])).toEqual([
      ["uProgress", "float"],
      ["uItems", "instances"],
    ]);
    const inst = controls[1]!;
    expect(inst.label).toBe("Words");
    expect(inst.max).toBe(16);
    expect(inst.instances?.stride).toBe(9);
    expect(inst.instances?.byteStride).toBe(36);
    expect(inst.instances?.fields.map((f) => [f.name, f.type, f.offset, f.components])).toEqual([
      ["fromRect", "vec4", 0, 4],
      ["toRect", "vec4", 4, 4],
      ["angle", "float", 8, 1],
    ]);
  });

  it("splits stages while preserving exact 1-based line numbers", () => {
    const stages = splitShaderStages(SAMPLE_INSTANCED);
    expect(stages.instanced).toBe(true);
    const lines = SAMPLE_INSTANCED.split("\n");
    expect(stages.vertexLine).toBe(lines.findIndex((l) => l.includes("// @vertex")) + 2);
    expect(stages.fragmentLine).toBe(lines.findIndex((l) => l.includes("// @fragment")) + 2);
    // Shared section blanks out @instances and @field lines without shifting line numbers.
    expect(stages.shared.split("\n").length).toBe(lines.findIndex((l) => l.includes("// @vertex")));
  });

  it("validates item objects and flat arrays, refusing bad inputs with actionable messages", () => {
    const inst = parseControls(SAMPLE_INSTANCED)[1]!;
    const okObj = checkControlValue(inst, [{ fromRect: [0, 0, 50, 20], angle: 1.5 }]);
    expect(okObj.ok).toBe(true);

    const okFlat = checkControlValue(inst, [0, 0, 50, 20, 10, 10, 50, 20, 0]);
    expect(okFlat.ok).toBe(true);

    const badKey = checkControlValue(inst, [{ nope: 1 }]);
    expect(badKey.ok).toBe(false);
    if (!badKey.ok) expect(badKey.message).toContain('unknown field "nope"');

    const badArity = checkControlValue(inst, [{ fromRect: [0, 0] }]);
    expect(badArity.ok).toBe(false);
    if (!badArity.ok) expect(badArity.message).toContain("takes 4 finite numbers");

    const badStride = checkControlValue(inst, [1, 2, 3]);
    expect(badStride.ok).toBe(false);
    if (!badStride.ok) expect(badStride.message).toContain("multiple of stride 9");

    const tooMany = checkControlValue(inst, Array.from({ length: 17 }, () => ({})));
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.message).toContain("exceeding max=16");

    expect(describeValue(inst, [{}, {}])).toBe("2 items (stride 9 floats, max 16)");
  });

  it("generates draft 2020-12 JSON Schema for instances controls", () => {
    const controls = parseControls(SAMPLE_INSTANCED);
    const schema = controlsSchema(controls);
    const ajv = new Ajv2020();
    const validate = ajv.compile(schema);
    expect(validate({ uItems: [{ fromRect: [1, 2, 3, 4], angle: 0.5 }] })).toBe(true);
    expect(validate({ uItems: [0, 0, 10, 10, 20, 20, 10, 10, 0] })).toBe(true);
    expect(validate({ uItems: [{ unknown: 1 }] })).toBe(false);
    expect(controlSchema(controls[1]!).anyOf).toHaveLength(2);
  });

  it("packs item objects with defaults into a contiguous Float32Array", () => {
    const inst = parseControls(SAMPLE_INSTANCED)[1]!.instances!;
    const packed = packInstanceItems(inst, [{ fromRect: [1, 2, 3, 4] }]);
    expect(packed.count).toBe(1);
    expect(Array.from(packed.data)).toEqual([1, 2, 3, 4, 10, 20, 100, 40, 0]);
  });

  it("compiles both stages, maps line errors, and draws instanced quads via FakeGl", () => {
    const gl = new FakeGl();
    const controls = parseControls(SAMPLE_INSTANCED);
    const compiled = compileShader(asGl(gl), SAMPLE_INSTANCED, controls);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;
    expect(compiled.shader.instanced).toBe(true);

    drawFrame(
      asGl(gl),
      compiled.shader,
      controls,
      { uItems: [{ fromRect: [0, 0, 50, 20] }, { fromRect: [50, 0, 50, 20] }] },
      { width: 320, height: 180, time: 0, delta: 0, frame: 0, mouse: [0, 0, 0, 0] },
    );
    const drawCall = gl.named("drawArraysInstanced")[0];
    expect(drawCall?.args).toEqual([gl.TRIANGLES, 0, 6, 2]);
    const divCalls = gl.named("vertexAttribDivisor");
    expect(divCalls.map((c) => c.args)).toEqual([
      [0, 1],
      [1, 1],
      [2, 1],
    ]);

    // Error line mapping in vertex stage
    const errGl = new FakeGl({ failMarker: "mainVertex", compileLog: "ERROR: 0:11: 'badVar' : undeclared identifier" });
    const errRes = compileShader(asGl(errGl), SAMPLE_INSTANCED, controls);
    expect(errRes.ok).toBe(false);
    if (!errRes.ok) expect(errRes.errors[0]?.line).toBe(11);
  });

  it("supports setInstances on ShaderFrames, ShaderRenderer, ShaderPipeline, and standaloneHtml", () => {
    const installed = installFakeWebGl();

    const frames = new ShaderFrames({ source: SAMPLE_INSTANCED, width: 128, height: 128, alpha: true });
    frames.setInstances("uItems", new Float32Array(9 * 3), 3);
    frames.render(0.5);
    const glFrames = installed.contexts[0]!;
    expect(glFrames.named("drawArraysInstanced")[0]?.args).toEqual([glFrames.TRIANGLES, 0, 6, 3]);
    frames.dispose();

    const hostGl = new FakeGl();
    const userBuf = hostGl.createBuffer();
    hostGl.bindBuffer(hostGl.ARRAY_BUFFER, userBuf);
    const pipeline = new ShaderPipeline({
      gl: asGl(hostGl),
      width: 128,
      height: 128,
      passes: [{ source: SAMPLE_INSTANCED }],
    });
    pipeline.setInstances(0, "uItems", new Float32Array(9 * 4), 4);
    pipeline.render(0.2);
    expect(hostGl.named("drawArraysInstanced")[0]?.args).toEqual([hostGl.TRIANGLES, 0, 6, 4]);
    expect(hostGl.getParameter(hostGl.ARRAY_BUFFER_BINDING)).toBe(userBuf);
    pipeline.dispose();

    const canvas = document.createElement("canvas");
    const renderer = new ShaderRenderer(canvas, { autoplay: false });
    renderer.setSource(SAMPLE_INSTANCED);
    renderer.setInstances("uItems", new Float32Array(9 * 2), 2);
    const glRend = installed.last();
    expect(glRend.named("drawArraysInstanced").length).toBeGreaterThan(0);
    renderer.dispose();

    const html = standaloneHtml("Instanced test", SAMPLE_INSTANCED, {
      uItems: [{ fromRect: [0, 0, 10, 10] }],
    });
    expect(html).toContain("drawArraysInstanced");
    expect(html).toContain("vertexAttribDivisor");
  });

  it("exposes instances controls to catalog search, editor tools, and scene agent tools", async () => {
    const found = findEffects({ accepts: ["instances"] }).map((e) => e.id);
    expect(found).toContain("sprite-morph");
    expect(found).toContain("sprite-emitter");
    expect(found).toContain("tile-fold");

    const editor = new EffectEditor();
    const provider = createEffectToolProvider(editor);
    const searchRes = await callTool(provider, "run_command", {
      id: "catalog.search",
      params: { accepts: ["instances"] },
    });
    expect(searchRes.isError).not.toBe(true);
    const foundEffects = (searchRes.structuredContent as { result: { effects: { id: string }[] } }).result.effects;
    expect(foundEffects.map((e) => e.id)).toContain("sprite-morph");

    await callTool(provider, "run_command", { id: "effect.load", params: { id: "sprite-morph" } });
    const goodSet = await callTool(provider, "run_command", {
      id: "values.set",
      params: { values: { uItems: [{ fromRect: [0.1, 0.2, 0.2, 0.1], toRect: [0.5, 0.6, 0.2, 0.1] }] } },
    });
    expect(goodSet.isError).not.toBe(true);

    const badSet = await callTool(provider, "run_command", {
      id: "values.set",
      params: { values: { uItems: [{ bogusField: 1 }] } },
    });
    expect(badSet.isError).toBe(true);
    expect(JSON.stringify(badSet)).toContain("unknown field");

    const scene: Scene = { name: "Test", shots: [] };
    const findLayer = await applySceneTool(scene, "find_layer_effects", { accepts: ["instances"] });
    expect(findLayer.ok).toBe(true);
    expect((findLayer.output as unknown as { effects: { id: string }[] }).effects.map((e) => e.id)).toContain("sprite-morph");
  });
});
