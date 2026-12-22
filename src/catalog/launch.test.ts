import { describe, expect, it } from "vitest";
import { checkControlValue } from "../shader/controls.js";
import { svgAnimatedMarkup } from "../vector/animated.js";
import { svgFrame, svgMotionIssues } from "../vector/motion.js";
import { svgFrameMarkup } from "../vector/static.js";
import { svgDuration } from "../vector/svg.js";
import {
  effectControls,
  effectDefaults,
  getEffect,
  renderVectorEffect,
  shaderRestTime,
  uiValues,
  type VectorEffect,
} from "./index.js";

const VECTORS = ["rocket-liftoff", "launchpad-fueling", "t-minus-countdown"] as const;
const SHADERS = ["ignition-plume", "liftoff-shockwave"] as const;

const vector = (id: string) => getEffect(id) as VectorEffect;
const controlNames = (id: string) => effectControls(getEffect(id)!).map((c) => c.name);
const prefix = (id: string) => id.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

describe("rocket launch effects", () => {
  it("are all in the catalog in the expected kinds and categories", () => {
    expect(VECTORS.map((id) => [id, getEffect(id)?.kind, getEffect(id)?.category])).toEqual([
      ["rocket-liftoff", "vector", "icon"],
      ["launchpad-fueling", "vector", "loader"],
      ["t-minus-countdown", "vector", "ui"],
    ]);
    expect(SHADERS.map((id) => [id, getEffect(id)?.kind, getEffect(id)?.category])).toEqual([
      ["ignition-plume", "shader", "pyrotechnics"],
      ["liftoff-shockwave", "shader", "pyrotechnics"],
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

  it("rocket-liftoff rests in flight and toggles stars with showStars", () => {
    const effect = vector("rocket-liftoff");
    expect(effect.cues).toEqual({ ignition: 450, liftoff: 1100, orbit: 2050 });
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    const end = svgFrameMarkup(motion, { at: svgDuration(motion) })!;
    expect(end).toContain('id="rocketLiftoffShip"');
    expect(end).toContain("translate(100 66)");
    const hiddenStars = renderVectorEffect(effect, { ...effectDefaults(effect), showStars: false });
    expect(hiddenStars.svg).toContain('opacity="0"');
    expect(hiddenStars.svg).not.toContain('<g opacity="1"><g id="rocketLiftoffStar0"');
  });

  it("launchpad-fueling binds progress via uiValues for both determinate and indeterminate states", () => {
    const effect = vector("launchpad-fueling");
    const half = uiValues(effect, { value: 0.5 }).values;
    expect(half).toEqual({ level: 0.5, animate: false });
    const still = renderVectorEffect(effect, { ...effectDefaults(effect), ...half });
    expect(still.svg).toContain('transform="translate(0 104)"');
    expect(still.animate!.find((a) => a.id === "launchpadFuelingLevel")!.attrs!.transform).toEqual([
      "translate(0 104)",
      "translate(0 104)",
    ]);

    const looping = renderVectorEffect(effect, { ...effectDefaults(effect), ...uiValues(effect, { value: null }).values });
    expect(looping.animate!.find((a) => a.id === "launchpadFuelingLevel")!.attrs!.transform).toEqual([
      "translate(0 150)",
      "translate(0 58)",
    ]);
  });

  it("t-minus-countdown ticks down from `from` to ignition and handles unusual text safely", () => {
    const effect = vector("t-minus-countdown");
    const motion = renderVectorEffect(effect, { ...effectDefaults(effect), from: 4, step: 0.5 });
    const writes = motion.animate!.filter((a) => a.write !== undefined);
    expect([...new Set(writes.map((w) => w.write))]).toEqual(["4", "3", "2", "1", ""]);
    expect([...new Set(writes.map((w) => w.delay))]).toEqual([200, 700, 1200, 1700, 2200]);
    const end = svgFrameMarkup(motion, { at: svgDuration(motion) })!;
    expect(end).toContain("LIFTOFF");

    for (const label of ["A", "GO!", "", "Mission Control Launch Sequence & Beyond", "打ち上げ 🚀"]) {
      for (const field of ["prefix", "finalLabel"] as const) {
        const m = renderVectorEffect(effect, { ...effectDefaults(effect), [field]: label });
        expect(svgMotionIssues(m), `${field}=${label}`).toEqual([]);
        expect(JSON.stringify(m), `${field}=${label}`).not.toMatch(/\{\{|NaN|undefined|Infinity/);
        expect(svgAnimatedMarkup(m), `${field}=${label}`).toMatch(/^<svg[\s\S]*<\/svg>$/);
      }
    }
  });

  it.each(SHADERS)("%s is a transparent pyro overlay with uAnimate/uProgress and valid presets", (id) => {
    const effect = getEffect(id)!;
    expect(effect).toMatchObject({ kind: "shader", category: "pyrotechnics", transparent: true });
    expect(effect.tags).toContain("pyro");
    expect(effect.tags).toContain("rocket");
    expect(shaderRestTime(effect)).toBeGreaterThan(0);
    expect(controlNames(id)).toEqual(expect.arrayContaining(["uAnimate", "uProgress"]));

    const controls = effectControls(effect);
    for (const preset of effect.presets ?? []) {
      for (const [name, value] of Object.entries(preset.values)) {
        const control = controls.find((c) => c.name === name);
        expect(control, `${id}/${preset.name}: ${name}`).toBeDefined();
        expect(checkControlValue(control!, value).ok, `${id}/${preset.name}: ${name}`).toBe(true);
      }
    }
  });

  it("rocket-trail is a transparent path/pointer shader with valid controls and presets", () => {
    const effect = getEffect("rocket-trail")!;
    expect(effect).toMatchObject({ kind: "shader", category: "path", transparent: true });
    if (effect.kind !== "shader") throw new Error("shader expected");
    expect(effect.tags).toEqual(expect.arrayContaining(["trail", "rocket", "path"]));
    expect(effect.source).toMatch(/\biTrail\[/);
    // Sparkles are seeded by their point's time only: its index changes every step, which would move them.
    expect(effect.source).toContain("hash22(vec2(b.z * 57.1, 0.5))");
    expect(controlNames("rocket-trail")).toEqual(
      expect.arrayContaining([
        "uPath",
        "uUnit",
        "uDemo",
        "uHull",
        "uAccent",
        "uFlame",
        "uTrail",
        "uSize",
        "uWidth",
        "uGlow",
        "uSparkles",
        "uLife",
      ]),
    );

    const controls = effectControls(effect);
    for (const preset of effect.presets ?? []) {
      for (const [name, value] of Object.entries(preset.values)) {
        const control = controls.find((c) => c.name === name);
        expect(control, `rocket-trail/${preset.name}: ${name}`).toBeDefined();
        expect(checkControlValue(control!, value).ok, `rocket-trail/${preset.name}: ${name}`).toBe(true);
      }
    }
  });
});
