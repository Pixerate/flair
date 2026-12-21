import { describe, expect, it } from "vitest";
import { checkControlValue } from "../shader/controls.js";
import { planOf } from "../integrations/effects.js";
import { effectMeta, getEffect } from "./index.js";
import { EFFECT_META, getEffectMeta } from "./lazy.js";
import { PAINT_HINTS, PAINT_MAPS, PAINT_REPEATS, paintHint } from "./paint.js";

const hinted = Object.entries(PAINT_HINTS);

/** Categories whose effects never make good paint: they need sound, or are type, widgets, banners or one moment at one place (a game's reward). */
const NEVER_PAINT = new Set(["audio", "text", "loader", "meme", "broadcast", "annotation", "icon", "scroll", "3d", "camera", "timing", "transition", "game"]);

describe("paint hints", () => {
  it("are on some of the effects that draw a picture of their own, well under half of them", () => {
    const candidates = EFFECT_META.filter((m) => m.kind === "shader" && planOf(m).uses.some((u) => u === "generator" || u === "overlay" || u === "title"));
    expect(hinted.length).toBeGreaterThan(40);
    expect(hinted.length).toBeLessThan(candidates.length / 2);
  });

  it.each(hinted)("%s names a catalog shader that shows something without audio, a pointer or a picture", (id) => {
    const meta = getEffectMeta(id);
    expect(meta, `no catalog effect "${id}"`).toBeDefined();
    expect(meta!.kind).toBe("shader");
    const plan = planOf(meta!);
    expect(plan.uses.some((u) => u === "generator" || u === "overlay")).toBe(true);
    expect(plan.uses).not.toContain("title");
    expect(NEVER_PAINT.has(meta!.category), `${id} is ${meta!.category}`).toBe(false);
    expect(plan.inputs.filter((i) => i.required)).toEqual([]);
    expect(meta!.inputs.accepts).not.toContain("audio");
    expect(meta!.inputs.accepts).not.toContain("image");
    // Click and cursor effects wait for the pointer; hover effects show themselves without it.
    expect(meta!.inputs.interactions).not.toContain("click");
  });

  it.each(hinted)("%s names real controls, with values they take", (id, hint) => {
    const controls = new Map(getEffectMeta(id)!.controls.map((c) => [c.name, c]));
    expect(PAINT_MAPS).toContain(hint.map);
    const colors = hint.colors ?? [];
    expect(colors.length).toBeLessThanOrEqual(2);
    expect(new Set(colors).size).toBe(colors.length);
    for (const name of colors) {
      expect(controls.get(name)?.color, `${id}: colour ${name} is not one of its colour controls`).toBe(true);
    }
    for (const [name, value] of Object.entries(hint.values ?? {})) {
      const control = controls.get(name);
      expect(control, `${id}: ${name} is not one of its controls`).toBeDefined();
      expect(checkControlValue(control!, value)).toMatchObject({ ok: true });
      expect(value, `${id}: ${name} is already ${JSON.stringify(value)} by default`).not.toEqual(control!.default);
      expect(control!.type).not.toBe("path");
    }
    if (hint.map === "path") expect([...controls.values()].some((c) => c.type === "path"), `${id} has no path control`).toBe(true);
    if (hint.repeat !== undefined) {
      expect(hint.map).toBe("stroke");
      expect(PAINT_REPEATS).toContain(hint.repeat);
    }
    if (hint.size !== undefined) expect(hint.size > 0 && hint.size <= 512).toBe(true);
  });

  it("follow the stroke for every path effect drawn along a path given at run time", () => {
    // A path effect that makes good paint draws along the stroke; one whose path is a scene's (a title's, say) gets none.
    for (const [id, hint] of hinted) {
      if (getEffectMeta(id)!.controls.some((c) => c.type === "path") && getEffectMeta(id)!.category === "path") expect(hint.map, id).toBe("path");
    }
  });

  it("reach the catalog's metadata (the lazy catalog's and effectMeta's)", () => {
    for (const meta of EFFECT_META) {
      const hint = paintHint(meta.id);
      if (hint?.live) {
        expect(meta.paint, meta.id).toEqual({ ...hint, loopable: meta.loop !== undefined, ...(meta.loop !== undefined && { loopDuration: meta.loop }) });
      } else {
        expect(meta.paint, meta.id).toEqual(hint);
      }
    }
    expect(effectMeta(getEffect("lava-flow")!).paint).toEqual({ ...PAINT_HINTS["lava-flow"], loopable: true, loopDuration: 8 });
    expect(paintHint("planet")).toBeUndefined();
    expect(paintHint("toString")).toBeUndefined();
  });

  it("are dropped from an edited copy whose controls no longer match", () => {
    const lava = getEffect("lava-flow")!;
    if (lava.kind !== "shader") throw new Error("lava-flow is a shader");
    const edited = { ...lava, source: lava.source.replace(/uniform vec3 uLava;[^\n]*\n/, "") };
    expect(effectMeta(edited).paint).toBeUndefined();
  });

  it("maps bokeh, plexus-web and relief-hex-tiles along the stroke at brush scale", () => {
    expect(paintHint("bokeh")).toEqual({
      map: "stroke",
      colors: ["uWarm", "uCool"],
      values: { uCount: 45, uSize: 0.15 },
      live: true,
      size: 72,
    });
    expect(paintHint("plexus-web")).toEqual({
      map: "stroke",
      colors: ["uColorA", "uColorB"],
      values: { uBackgroundAlpha: 0, uDensity: 3, uWidth: 3, uPoints: 2, uGlow: 0.75, uReach: 1.5 },
      live: true,
      size: 90,
    });
    expect(paintHint("relief-hex-tiles")).toEqual({
      map: "stroke",
      colors: ["uSurface", "uShade"],
      values: { uCoverage: 1, uScatter: 0.2, uCells: 4, uHeight: 0.045, uGap: 0.05, uTilt: 0, uElevation: 45, uSoftness: 0.22, uVariation: 0.35 },
      size: 90,
    });
  });

  it("leaves paint-medium shaders out of paint hints so editors use their native paint simulation", () => {
    expect(paintHint("impasto-canvas")).toBeUndefined();
    expect(paintHint("acrylic-pour")).toBeUndefined();
    expect(paintHint("watercolor-bloom")).toBeUndefined();
    expect(paintHint("craquelure")).toBeUndefined();
  });

  it("exposes loopable and loopDuration metadata on live paint hints matching effect.loop", () => {
    for (const [id, hint] of hinted) {
      if (!hint.live) continue;
      const meta = getEffectMeta(id)!;
      if (meta.loop !== undefined) {
        expect(meta.paint?.loopable, `${id} loopable`).toBe(true);
        expect(meta.paint?.loopDuration, `${id} loopDuration`).toBe(meta.loop);
        expect(meta.paint!.loopDuration!).toBeGreaterThan(0);
      } else {
        expect(meta.paint?.loopable, `${id} loopable`).toBe(false);
        expect(meta.paint?.loopDuration, `${id} loopDuration`).toBeUndefined();
      }
    }
    // Live stroke/canvas shaders refactored to loop seamlessly should declare loopable: true.
    expect(getEffectMeta("aurora")?.paint?.loopable).toBe(true);
    expect(getEffectMeta("starfield")?.paint?.loopable).toBe(true);
  });
});
