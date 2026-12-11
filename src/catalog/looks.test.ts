import { checkControlValue } from "../shader/controls.js";
import { ShaderPipeline } from "../shader/pipeline.js";
import { installFakeWebGl } from "../shader/test-utils.js";
import { effectControls, effectDefaults, effectInputs, getEffect, lookStack, lookSteps, type ShaderEffect } from "./index.js";
import * as lazy from "./lazy.js";
import { enginePresets, findLooks, getLook, LOOK_TAGS, LOOKS, lookTags } from "./looks.js";

describe("looks", () => {
  it("have unique kebab-case ids and names, a description and known tags", () => {
    expect(new Set(LOOKS.map((l) => l.id)).size).toBe(LOOKS.length);
    expect(new Set(LOOKS.map((l) => l.name)).size).toBe(LOOKS.length);
    for (const look of LOOKS) {
      expect(look.id, look.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(look.description.length, look.id).toBeGreaterThan(20);
      expect(look.tags.length, look.id).toBeGreaterThan(0);
      for (const tag of look.tags) expect(tag, look.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
    }
    expect(LOOK_TAGS).toEqual([...new Set(LOOKS.flatMap((l) => l.tags))].sort());
  });

  it("are each one step of a picture filter, with a preset it has and values in range", () => {
    for (const look of LOOKS) {
      // One step for now: the editor and scene layers hold one effect. Allowing more means teaching them stacks.
      expect(look.steps, look.id).toHaveLength(1);
      for (const step of look.steps) {
        const effect = getEffect(step.effect);
        expect(effect?.kind, `${look.id}: ${step.effect}`).toBe("shader");
        expect((effect as ShaderEffect).video, `${look.id}: ${step.effect}`).toBe("filter");
        expect(effectInputs(effect!).images.some((s) => s.wants === "picture"), look.id).toBe(true);
        if (step.preset !== undefined) expect(effect!.presets?.map((p) => p.name), look.id).toContain(step.preset);
        const controls = effectControls(effect!);
        for (const [name, value] of Object.entries(step.values ?? {})) {
          const control = controls.find((c) => c.name === name);
          expect(control, `${look.id}: ${name}`).toBeDefined();
          expect(control!.type, `${look.id}: ${name}`).not.toBe("sampler2D");
          expect(checkControlValue(control!, value).ok, `${look.id}: ${name}`).toBe(true);
        }
      }
    }
  });

  it("are the grade engines' presets: one source for both, every look a full grade", () => {
    for (const engine of ["colour-grade", "film-emulation"]) {
      const effect = getEffect(engine)!;
      const own = LOOKS.filter((l) => l.steps[0]!.effect === engine && l.steps[0]!.values);
      expect(own.length, engine).toBeGreaterThan(5);
      expect(enginePresets(engine)).toEqual(own.map((l) => ({ name: l.name, values: { ...l.steps[0]!.values! } })));
      for (const look of own) {
        expect(effect.presets!.find((p) => p.name === look.name)!.values, look.id).toEqual(look.steps[0]!.values);
        // Each says every control of the grade, so changing the engine's defaults never moves a look (the backdrop is the host's).
        const controls = effectControls(effect).filter((c) => c.type !== "sampler2D" && !c.name.startsWith("uBackdrop")).map((c) => c.name);
        expect(Object.keys(look.steps[0]!.values!).sort(), look.id).toEqual(controls.sort());
      }
    }
    // colour-grade keeps a neutral preset before its looks.
    expect(getEffect("colour-grade")!.presets![0]!.name).toBe("Neutral (no grade)");
    expect(enginePresets("bleach-bypass")).toEqual([]);
  });

  it("find by words (as word starts), tags and effect, in catalog order", () => {
    expect(findLooks().length).toBe(LOOKS.length);
    expect(findLooks({ text: "golden" }).map((l) => l.id)).toEqual(["golden-hour"]);
    expect(findLooks({ text: "teal orange" }).map((l) => l.id)).toEqual(["teal-and-orange", "lut-teal-and-orange"]);
    expect(findLooks({ tags: ["mono"] }).every((l) => l.tags.includes("mono"))).toBe(true);
    expect(findLooks({ tags: ["mono", "film"] }).map((l) => l.id)).toEqual(["classic-black-and-white", "fine-grain-black-and-white", "red-filter-black-and-white"]);
    expect(findLooks({ effect: "technicolor" }).map((l) => l.id)).toEqual(["technicolor", "technicolor-two-strip", "technicolor-musical", "technicolor-faded-print"]);
    expect(findLooks({ text: "WARM", tags: ["Film"] }).every((l) => l.tags.includes("film"))).toBe(true);
    expect(findLooks({ text: "nothing like this" })).toEqual([]);
    expect(lookTags()[0]!.count).toBeGreaterThanOrEqual(lookTags().at(-1)!.count);
    expect(getLook("noir")?.name).toBe("Noir");
    expect(getLook("nope")).toBeUndefined();
  });

  it("resolve to an effect and its full values, and to pipeline passes over a source", () => {
    const [step] = lookSteps("golden-hour");
    expect(step!.effect.id).toBe("colour-grade");
    expect(step!.values).toEqual(effectDefaults(step!.effect, { preset: "Golden hour" }));
    expect(lookSteps("bleach-bypass-war-film")[0]!.values).toEqual(effectDefaults(getEffect("bleach-bypass")!, { preset: "War film" }));
    expect(lookSteps(getLook("noir")!)[0]!.values.uSaturation).toBe(0);

    const source = { data: new Uint8ClampedArray(4), width: 1, height: 1 } as unknown as ImageData;
    const passes = lookStack("tungsten-night", { source });
    expect(passes).toHaveLength(1);
    expect(passes[0]).toMatchObject({ name: "film-emulation", inputs: { uImage: source } });
    expect(passes[0]!.values).toEqual(lookSteps("tungsten-night")[0]!.values);
    installFakeWebGl();
    const pipeline = new ShaderPipeline({ passes: lookStack("noir"), width: 4, height: 4 });
    pipeline.render(0);
    expect(pipeline.readImageData().data).toHaveLength(64);
  });

  it("refuse an id there is no look for, naming the nearest", () => {
    expect(() => lookSteps("golden-hor")).toThrow('There is no look "golden-hor". Did you mean "golden-hour"? findLooks lists them.');
    expect(() => lookStack("noire")).toThrow(/Did you mean "noir"/);
  });

  it("are in the lazy catalog whole", () => {
    expect(lazy.LOOKS).toBe(LOOKS);
    expect(lazy.findLooks({ text: "super" }).map((l) => l.id)).toEqual(["super-8"]);
    expect(lazy.getLook("pastel")?.steps[0]!.effect).toBe("colour-grade");
  });
});
