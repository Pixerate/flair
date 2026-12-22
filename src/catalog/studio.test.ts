import { describe, expect, it } from "vitest";
import { checkControlValue, parseControls } from "../shader/controls.js";
import { svgAnimatedMarkup } from "../vector/animated.js";
import { svgFrame, svgMotionIssues } from "../vector/motion.js";
import { svgDuration } from "../vector/svg.js";
import {
  drawsAlpha,
  effectControls,
  effectDefaults,
  getEffect,
  renderVectorEffect,
  type ShaderEffect,
  type VectorEffect,
} from "./index.js";

const VECTORS = ["bezier-pen", "color-grade-curves", "palette-board", "alignment-snap-burst"] as const;
const SHADERS = ["radial-grid-wake", "aperture-flash"] as const;

const vector = (id: string) => getEffect(id) as VectorEffect;
const shader = (id: string) => getEffect(id) as ShaderEffect;
const prefix = (id: string) => id.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

describe("studio effects", () => {
  it("are all in the catalog in the expected kinds and categories", () => {
    expect(VECTORS.map((id) => [id, getEffect(id)?.kind, getEffect(id)?.category])).toEqual([
      ["bezier-pen", "vector", "ui"],
      ["color-grade-curves", "vector", "ui"],
      ["palette-board", "vector", "ui"],
      ["alignment-snap-burst", "vector", "icon"],
    ]);
    expect(SHADERS.map((id) => [id, getEffect(id)?.kind, getEffect(id)?.category])).toEqual([
      ["radial-grid-wake", "shader", "ui"],
      ["aperture-flash", "shader", "transition"],
    ]);
  });

  it.each(VECTORS)("%s renders cleanly across defaults and presets with prefixed ids", (id) => {
    const effect = vector(id);
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    expect(svgMotionIssues(motion)).toEqual([]);
    expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined|Infinity/);
    for (const [, name] of motion.svg.matchAll(/\sid="([^"]+)"/g)) {
      expect(name, id).toMatch(new RegExp(`^${prefix(id)}`));
    }

    const dur = svgDuration(motion);
    const start = JSON.stringify([...svgFrame(motion.animate!, [], 0)].sort());
    const mid = JSON.stringify([...svgFrame(motion.animate!, [], Math.round(dur * 0.5))].sort());
    expect(mid).not.toBe(start);

    for (const preset of [undefined, ...(effect.presets ?? []).map((p) => p.name)]) {
      const m = renderVectorEffect(effect, effectDefaults(effect, { preset }));
      expect(svgMotionIssues(m), `${id}/${preset ?? "default"}`).toEqual([]);
      const markup = svgAnimatedMarkup(m, { hold: effect.hold });
      expect(markup, `${id}/${preset ?? "default"}`).toMatch(/^<svg[\s\S]*<\/svg>$/);
      expect(markup, `${id}/${preset ?? "default"}`).not.toMatch(/\{\{|NaN|undefined|Infinity/);
    }
  });

  it("palette-board's label fits its card, and the light presets keep their ink readable", () => {
    const effect = vector("palette-board");
    const size = (label: string) =>
      Number(/id="paletteBoardTitle"[^>]*font-size="([\d.]+)"/.exec(renderVectorEffect(effect, { ...effectDefaults(effect), label }).svg)![1]);
    expect(size("Moodboard")).toBe(14);
    expect(size("A much longer specimen label")).toBeLessThan(6);
    const luma = (v: unknown) => (v as number[]).reduce((a, b) => a + b, 0) / 3;
    const palette = effectDefaults(effect, { preset: "Light" });
    expect(luma(palette.card) - luma(palette.ink)).toBeGreaterThan(0.5);
    const grade = effectDefaults(vector("color-grade-curves"), { preset: "Light" });
    expect(luma(grade.frame) - luma(grade.line)).toBeGreaterThan(0.5);
  });

  it("alignment-snap-burst starts and ends clear", () => {
    const motion = renderVectorEffect(vector("alignment-snap-burst"), {});
    for (const at of [0, svgDuration(motion)]) {
      for (const [id, frame] of svgFrame(motion.animate!, [], at)) expect(Number(frame.attrs.opacity), `${id} at ${at}`).toBe(0);
    }
  });

  it.each(SHADERS)("%s declares transparent one-shot controls and valid presets", (id) => {
    const effect = shader(id);
    expect(drawsAlpha(effect)).toBe(true);
    const controls = parseControls(effect.source);
    const names = controls.map((c) => c.name);
    expect(names).toContain("uAnimate");
    expect(names).toContain("uProgress");
    for (const preset of effect.presets ?? []) {
      for (const [k, v] of Object.entries(preset.values)) {
        const ctrl = effectControls(effect).find((c) => c.name === k);
        expect(ctrl, `${id}/${preset.name}: ${k}`).toBeDefined();
        expect(checkControlValue(ctrl!, v).ok, `${id}/${preset.name}: ${k}`).toBe(true);
      }
    }
  });
});
