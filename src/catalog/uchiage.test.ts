import { describe, expect, it } from "vitest";
import { checkControlValue } from "../shader/controls.js";
import { svgAnimatedMarkup } from "../vector/animated.js";
import { svgFrame, svgMotionIssues } from "../vector/motion.js";
import { svgFrameMarkup } from "../vector/static.js";
import { svgDuration } from "../vector/svg.js";
import { textWidthEm } from "./images.js";
import {
  effectControls,
  effectDefaults,
  effectInputs,
  getEffect,
  renderVectorEffect,
  type VectorEffect,
} from "./index.js";

const VECTORS = ["hanabi-bloom", "hanko-stamp"] as const;
const SHADERS = ["sakura-drift", "critical-path-pulse"] as const;

const vector = (id: string) => getEffect(id) as VectorEffect;
const controlNames = (id: string) => effectControls(getEffect(id)!).map((c) => c.name);
const prefix = (id: string) => id.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

describe("uchiage effects", () => {
  it("are all in the catalog in the expected kinds, categories, and tags", () => {
    expect(VECTORS.map((id) => [id, getEffect(id)?.kind, getEffect(id)?.category])).toEqual([
      ["hanabi-bloom", "vector", "pyrotechnics"],
      ["hanko-stamp", "vector", "ui"],
    ]);
    expect(SHADERS.map((id) => [id, getEffect(id)?.kind, getEffect(id)?.category])).toEqual([
      ["sakura-drift", "shader", "overlay"],
      ["critical-path-pulse", "shader", "path"],
    ]);
    expect(getEffect("hanabi-bloom")?.tags).toEqual(expect.arrayContaining(["pyro", "hanabi"]));
    expect(getEffect("hanko-stamp")?.tags).toEqual(expect.arrayContaining(["ui", "hanko"]));
    expect(getEffect("sakura-drift")?.tags).toEqual(expect.arrayContaining(["overlay", "sakura"]));
    expect(getEffect("critical-path-pulse")?.tags).toEqual(expect.arrayContaining(["path", "critical-path"]));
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

  it("hanabi-bloom toggles launch trail with showTrail", () => {
    const effect = vector("hanabi-bloom");
    expect(effect.cues).toEqual({ rise: 0, burst: 360, twinkle: 920 });
    const hidden = renderVectorEffect(effect, { ...effectDefaults(effect), showTrail: false });
    expect(hidden.svg).toContain('<g opacity="0"><path id="hanabiBloomTrail"');
  });

  it("hanko-stamp handles unusual labels safely and toggles abstract seal mode", () => {
    const effect = vector("hanko-stamp");
    for (const label of ["", "A", "READY", "MISSION READY & VERIFIED", "打ち上げ"]) {
      const m = renderVectorEffect(effect, { ...effectDefaults(effect), label });
      expect(svgMotionIssues(m), `label=${label}`).toEqual([]);
      expect(JSON.stringify(m), `label=${label}`).not.toMatch(/\{\{|NaN|undefined|Infinity/);
      expect(svgAnimatedMarkup(m, { hold: effect.hold }), `label=${label}`).toMatch(/^<svg[\s\S]*<\/svg>$/);
    }
    const abstract = renderVectorEffect(effect, { ...effectDefaults(effect), showLabel: false });
    const end = svgFrameMarkup(abstract, { at: svgDuration(abstract) })!;
    expect(end).toContain('opacity="1"><rect x="-18" y="-18"');
  });

  it("the burst and ink rings stay hidden until they start", () => {
    for (const [id, ring, start] of [["hanabi-bloom", "hanabiBloomRing", 360], ["hanko-stamp", "hankoStampRing", 220]] as const) {
      const motion = renderVectorEffect(vector(id), effectDefaults(vector(id)));
      const opacity = (at: number) => Number(svgFrame(motion.animate!, [], at).get(ring)!.attrs.opacity);
      expect([opacity(0), opacity(start - 1), opacity(svgDuration(motion))], id).toEqual([0, 0, 0]);
      expect(opacity(start + 60), id).toBeGreaterThan(0.3);
    }
  });

  it("hanko-stamp's label fits inside the inner border with its letter spacing", () => {
    const effect = vector("hanko-stamp");
    for (const label of ["READY", "VALIDATED", "MISSION READY & VERIFIED"]) {
      const { svg } = renderVectorEffect(effect, { ...effectDefaults(effect), label });
      const size = Number(/font-size="([\d.]+)"/.exec(svg)![1]);
      expect((textWidthEm(label) + 0.08 * label.length) * size, label).toBeLessThan(58);
    }
  });

  it.each(SHADERS)("%s is a transparent shader with valid controls and presets", (id) => {
    const effect = getEffect(id)!;
    expect(effect).toMatchObject({ kind: "shader", transparent: true });
    const controls = effectControls(effect);
    for (const preset of effect.presets ?? []) {
      for (const [name, value] of Object.entries(preset.values)) {
        const control = controls.find((c) => c.name === name);
        expect(control, `${id}/${preset.name}: ${name}`).toBeDefined();
        expect(checkControlValue(control!, value).ok, `${id}/${preset.name}: ${name}`).toBe(true);
      }
    }
  });

  it("critical-path-pulse accepts path inputs and defines node/pulse controls", () => {
    expect(effectInputs(getEffect("critical-path-pulse")!).accepts).toContain("path");
    expect(controlNames("critical-path-pulse")).toEqual(
      expect.arrayContaining(["uBase", "uPulse", "uAlert", "uAlertMix", "uThickness", "uGlow", "uPulses", "uSpeed", "uNodes", "uPath"]),
    );
  });
});
