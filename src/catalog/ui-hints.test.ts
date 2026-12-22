import { Ajv } from "ajv";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { flairEffects } from "../integrations/effects.js";
import { boundControlsOf, effectControls, effectMeta, findEffects, getEffect, propControlsOf, renderVectorEffect, UI_COLOR_ROLES, UI_HINTS, uiContentHash, uiFallback, uiHint, uiValues, type VectorEffect } from "./index.js";
import { getEffectMeta } from "./lazy.js";
import { effectUi } from "./ui-hints.js";

// UiDescriptor's JSON Schema, copied from @pixerate/schemas (see the file's $comment).
const descriptorSchema = JSON.parse(readFileSync(resolve(__dirname, "../../tests/fixtures/ui-descriptor.schema.json"), "utf8"));
const ajv = new Ajv({ strict: false, allErrors: true });
const validDescriptor = ajv.compile(descriptorSchema);
const validFallback = ajv.compile(JSON.parse(readFileSync(resolve(__dirname, "../../tests/fixtures/ui-fallback.schema.json"), "utf8")));

const ids = Object.keys(UI_HINTS);
const vector = (id: string) => getEffect(id) as VectorEffect;

describe("UI hints", () => {
  it("covers the 36 UI components across interaction, loader, ui and data", () => {
    expect(ids.length).toBe(36);
    expect(findEffects({ ui: true }).map((e) => e.id).sort()).toEqual([...ids].sort());
    expect(findEffects({ ui: "gauge" }).map((e) => e.id)).toEqual(["gauge"]);
    expect(findEffects({ ui: "progress" }).map((e) => e.id).sort()).toEqual(["progress-bar", "progress-ring", "xp-bar"]);
    expect(uiHint("aurora")).toBeUndefined();
    expect(uiHint("constructor")).toBeUndefined();
    expect(uiHint("card-fan")).toBeUndefined();
  });

  it.each(ids)("%s: its descriptor is a UiDescriptor and its bindings name real controls", (id) => {
    const effect = getEffect(id)!;
    const meta = effectMeta(effect);
    expect(["vector", "shader"]).toContain(effect.kind);
    expect(validDescriptor(meta.ui), JSON.stringify(validDescriptor.errors)).toBe(true);
    const { ui, bindings } = UI_HINTS[id]!;
    const contract = ui.contract!;
    const controls = new Map(effectControls(effect).map((c) => [c.name, c]));
    // Every colour role is a kebab-case role, drawn by a colour control.
    expect(contract.colorRoles).toEqual(Object.keys(bindings.colors));
    for (const [role, control] of Object.entries(bindings.colors)) {
      expect(role).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(controls.get(control)?.color, `${id}: ${role} → ${control}`).toBe(true);
    }
    expect(contract.colorRoles!.filter((r) => !(UI_COLOR_ROLES as readonly string[]).includes(r))).toEqual([]);
    // Every prop fills one or more controls, and every control a binding names exists.
    const props = (contract.props?.properties ?? {}) as Record<string, unknown>;
    const viaProgress = bindings.progress ? ["value"] : [];
    expect([...Object.keys(bindings.props), ...viaProgress].sort()).toEqual(Object.keys(props).sort());
    if (bindings.progress) {
      expect(["float", "int"]).toContain(controls.get(bindings.progress.control)?.type);
      if (bindings.progress.animate) expect(controls.get(bindings.progress.animate)?.type).toBe("bool");
    }
    for (const binding of Object.values(bindings.props)) {
      for (const control of propControlsOf(binding)) expect(controls.has(control), `${id}: ${control}`).toBe(true);
    }
    for (const control of boundControlsOf(bindings)) expect(controls.has(control), `${id}: ${control}`).toBe(true);
    // Props are a JSON Schema the example's props meet; state is bound to an interaction the effect answers.
    const stateNames = (contract.state ?? []).map((s) => s.name);
    const exampleProps = Object.fromEntries(Object.entries(ui.example ?? {}).filter(([k]) => !stateNames.includes(k)));
    const validProps = ajv.compile(contract.props!);
    expect(validProps(exampleProps), JSON.stringify(validProps.errors)).toBe(true);
    for (const name of stateNames) {
      const sb = bindings.state?.[name];
      expect(sb).toBeDefined();
      if (sb?.interaction === "scrub") {
        expect(controls.has(sb.control)).toBe(true);
      } else {
        expect(sb?.interaction).toBe(effect.kind === "vector" ? effect.trigger : undefined);
      }
      const field = contract.state!.find((s) => s.name === name)!;
      expect(contract.events?.map((e) => e.name)).toContain(field.event);
    }
    expect(contract.a11y?.role).toBeTruthy();
    expect(contract.a11y?.reducedMotionAt).toBeGreaterThan(0);
    expect(ui.platforms).toEqual(ui.swiftReady ? ["react", "svelte", "html-page", "swiftui"] : ["react", "svelte", "html-page"]);
  });

  it("are left off effects that are not UI, and off an edited copy that lost a bound control", () => {
    expect(effectMeta(getEffect("aurora")!).ui).toBeUndefined();
    expect(effectMeta(getEffect("card-fan")!).ui).toBeUndefined();
    const gauge = vector("gauge");
    const edited: VectorEffect = { ...gauge, motion: { ...gauge.motion, svg: gauge.motion.svg.replace("{{needleColor: color default=#0F172A label='Needle'}}", "") } };
    expect(effectUi(edited)).toBeUndefined();
    expect(effectMeta(edited).ui).toBeUndefined();
  });

  it("render every vector component from its example via both uiValues and renderVectorEffect({ data })", () => {
    const words: Record<string, string[]> = {
      "toggle-switch": [],
      "progress-bar": ["Uploading"],
      gauge: ["Performance", "100"],
      "xp-bar": ["Experience", ">7<"],
      checkbox: ["Remember me"],
      "slider-scrub": ["Volume", "65"],
      "tooltip-pop": ["Saved to your library"],
      "toast-notification": ["Key generated", "Ready for remote calls"],
      "copy-button": ["Copy", "Copied!"],
      "press-button": ["Press me"],
      "kpi-tile": ["Monthly revenue", "vs last month"],
      "stat-cards": ["Jurisdictions", "Regulations tracked"],
      leaderboard: ["Ava Stone", "Ben Ito"],
      "step-progress": ["Cart", "Details"],
      "insight-cards": ["AI ANALYSIS", "Critical concerns"],
      "code-diff": ["src/api/fetchUser.ts", "Applied", "fetch"],
      "code-block": ["src/client.ts", "TypeScript", "Copied!"],
    };
    for (const id of ids.filter((i) => getEffect(i)!.kind === "vector")) {
      const effect = vector(id);
      const example = UI_HINTS[id]!.ui.example ?? {};
      const { values } = uiValues(effect, example);
      const motion = renderVectorEffect(effect, values);
      const viaData = renderVectorEffect(effect, {}, { data: example });
      expect(motion.svg, id).not.toMatch(/\{\{/);
      expect(viaData.svg, id).toBe(motion.svg);
      for (const word of words[id] ?? []) expect(motion.svg, id).toContain(word);
    }
  });
});

describe("uiValues", () => {
  it("fills the bound controls from typed data, and keeps state apart", () => {
    expect(uiValues(vector("gauge"), { value: 88, max: 160, unit: " km/h", label: "Speed" })).toEqual({ values: { value: 88, max: 160, unit: " km/h", label: "Speed" }, state: {} });
    expect(uiValues(vector("progress-bar"), { value: 40 })).toEqual({ values: { value: 40 }, state: {} });
    expect(uiValues(vector("toggle-switch"), { checked: true })).toEqual({ values: {}, state: { checked: true } });
    const gauge = renderVectorEffect(vector("gauge"), uiValues(vector("gauge"), { value: 88, max: 160, unit: " km/h", label: "Speed" }).values);
    expect(gauge.svg).toContain("Speed");
    expect(gauge.svg).toContain("160");
  });

  it("refuses data that does not fit, saying what it takes", () => {
    expect(() => uiValues(vector("gauge"), { values: "1,2,3" })).toThrow(/"gauge" \(gauge\) has no prop "values"; it takes "value", "max", "unit", "label"/);
    expect(() => uiValues(vector("gauge"), { value: "72" })).toThrow(/"gauge"'s "value" must be a number, not "72"/);
    expect(() => uiValues(vector("gauge"), { value: 1, max: 0 })).toThrow(/"max" must be more than 0/);
    expect(() => uiValues(vector("progress-bar"), { value: 120 })).toThrow(/must be at most 100, not 120/);
    expect(() => uiValues(vector("toggle-switch"), { checked: "yes" })).toThrow(/"checked" must be a boolean/);
    expect(() => uiValues(getEffect("aurora")!, { value: 1 })).toThrow(/"aurora" is not offered as a UI component/);
    expect(() => uiValues(vector("stat-cards"), { items: [] })).toThrow(/must have at least 1 item/);
    expect(() => uiValues(vector("stat-cards"), { items: [{ value: "10" }] })).toThrow(/\[0\] is missing required property "label"/);
    expect(() => uiValues(vector("sparkline"), { values: [1] })).toThrow(/must have at least 2 item/);
    expect(() => uiValues(vector("insight-cards"), { items: [{ title: "A", extra: 1 }] })).toThrow(/\[0\] has unknown property "extra"/);
  });

  it("maps structured arrays and objects onto flat and slot controls", () => {
    expect(uiValues(vector("stat-cards"), { items: [{ value: "4.8k", label: "Users" }, { value: "98%", label: "Uptime" }] }).values).toEqual({
      values: "4.8k,98%",
      labels: "Users,Uptime",
    });
    expect(uiValues(vector("leaderboard"), { items: [{ name: "Ada", score: 100 }, { name: "Bob", score: 80 }] }).values).toEqual({
      names: "Ada,Bob",
      scores: "100,80",
    });
    expect(uiValues(vector("step-progress"), { steps: ["Plan", "Build", "Ship"], current: 2 }).values).toEqual({
      labels: "Plan · Build · Ship",
      current: 2,
    });
    expect(uiValues(vector("insight-cards"), { heading: "Findings", items: [{ title: "T1", source: "S1", body: "B1" }, { title: "T2", flagged: true }], more: 4 }).values).toEqual({
      heading: "Findings",
      count: 2,
      flagged: 2,
      title1: "T1",
      source1: "S1",
      body1: "B1",
      title2: "T2",
      // Fields an item leaves out, and slots past the last item, are blank rather than the effect's demo copy.
      source2: "",
      body2: "",
      title3: "",
      source3: "",
      body3: "",
      more: 4,
    });
  });

  it("writes blank slot fields for what an item leaves out, so none of the demo copy shows", () => {
    const { values } = uiValues(vector("insight-cards"), { items: [{ title: "Mine" }] });
    expect(values).toMatchObject({ count: 1, flagged: 0, title1: "Mine", source1: "", body1: "", title2: "", title3: "" });
    const svg = renderVectorEffect(vector("insight-cards"), values).svg;
    expect(svg).toContain("Mine");
    for (const demo of ["Federal Decree-Law", "Critical concerns", "Propose deregulation"]) expect(svg).not.toContain(demo);
  });

  it("refuses an item that holds its control's delimiter, rather than changing it", () => {
    expect(() => uiValues(vector("stat-cards"), { items: [{ value: "4,800", label: "Users" }] })).toThrow(
      /"stat-cards"'s items\[0\]\.value is "4,800", which contains ",": that character separates the items of its "values" control.*write it without ","/,
    );
    expect(() => uiValues(vector("leaderboard"), { items: [{ name: "Smith, J", score: 1 }, { name: "B", score: 2 }] })).toThrow(/items\[0\]\.name is "Smith, J"/);
    // The stepper joins with " · " and the effect splits on "·": a label holding "·" is refused, one with spaces is fine.
    expect(() => uiValues(vector("step-progress"), { steps: ["A·B", "C"] })).toThrow(/steps\[0\] is "A·B", which contains "·"/);
    const { values } = uiValues(vector("step-progress"), { steps: ["Sign up", "Pay now"], current: 1 });
    expect(values.labels).toBe("Sign up · Pay now");
    expect(renderVectorEffect(vector("step-progress"), values).svg).toContain("Pay now");
  });

  it("refuses more than one flagged item", () => {
    expect(() => uiValues(vector("insight-cards"), { items: [{ title: "A", flagged: true }, { title: "B" }, { title: "C", flagged: true }] })).toThrow(
      /"insight-cards"'s "items" flags 2 items \(items\[0\], items\[2\]\), but it can mark only one; set "flagged": true on at most one item/,
    );
  });

  it("refuses a stepper's current past its steps, and hides the steps it does not have", () => {
    expect(() => uiValues(vector("step-progress"), { steps: ["A", "B"], current: 3 })).toThrow(/"current" is 3, but there are only 2 step\(s\); give at most 2/);
    expect(() => uiValues(vector("step-progress"), { current: 4 })).not.toThrow();
    const svg = renderVectorEffect(vector("step-progress"), uiValues(vector("step-progress"), { steps: ["A", "B"], current: 2 }).values).svg;
    expect(svg.match(/<g display="inline"><circle/g)?.length).toBe(2);
    expect(svg.match(/<g display="none"><circle/g)?.length).toBe(2);
  });

  it("refuses a slider value outside its range, and a range that is empty", () => {
    expect(() => uiValues(vector("slider-scrub"), { min: 0, max: 100, value: 150 })).toThrow(/"slider-scrub"'s "value" is 150, outside its range; give a number from 0 to 100/);
    expect(() => uiValues(vector("slider-scrub"), { min: 50, max: 50 })).toThrow(/"min" \(50\) must be less than its "max" \(50\)/);
    expect(() => uiValues(vector("slider-scrub"), { min: 80, max: 20, value: 30 })).toThrow(/must be less than/);
    // Left out, min and max are the effect's own (0 and 400).
    expect(() => uiValues(vector("slider-scrub"), { value: 300 })).not.toThrow();
    expect(() => uiValues(vector("slider-scrub"), { value: 500 })).toThrow(/from 0 to 400/);
  });
});

describe("uiFallback", () => {
  it("names progress as the gauge's fallback and makes its props from the gauge's data", () => {
    expect(UI_HINTS.gauge!.ui.fallback).toBe("progress");
    expect(effectMeta(vector("gauge")).ui!.fallback).toBe("progress");
    expect(uiFallback(vector("gauge"), { value: 72, max: 100, unit: "%", label: "Performance" })).toEqual({ implements: "progress", props: { value: 72, label: "Performance: 72%" } });
    expect(uiFallback(vector("gauge"), { value: 88, max: 160, unit: " km/h", label: "Speed" })).toEqual({ implements: "progress", props: { value: 55, label: "Speed: 88 km/h" } });
    // No max means 100; a reading past the scale fills it; no label leaves the reading alone.
    expect(uiFallback(vector("gauge"), { value: 1 / 3 })).toEqual({ implements: "progress", props: { value: 0.33, label: "0.33" } });
    expect(uiFallback(vector("gauge"), { value: 250, max: 200 })!.props.value).toBe(100);
  });

  it("gives props the baseline progress takes, in the shape @pixerate/schemas gives UiFallback", () => {
    const out = uiFallback(vector("gauge"), UI_HINTS.gauge!.ui.example!)!;
    expect(validFallback(out), JSON.stringify(validFallback.errors)).toBe(true);
    const progress = UI_HINTS["progress-bar"]!.ui.contract!.props!;
    expect(Object.keys(out.props).every((k) => Object.hasOwn(progress.properties as object, k))).toBe(true);
    expect(() => uiValues(vector("progress-bar"), out.props)).not.toThrow();
  });

  it("shows a loader as progress, or as a spinner while the job cannot tell how far along it is", () => {
    for (const id of ["liquid-loader", "flame-loader", "generating-field", "slop-vat", "launchpad-fueling"]) {
      const loader = getEffect(id)!;
      expect(UI_HINTS[id]!.ui.fallback).toBe("progress");
      expect(uiFallback(loader, { value: 0.6 })).toEqual({ implements: "progress", props: { value: 60, label: "Loading" } });
      expect(uiFallback(loader, { value: null })).toEqual({ implements: "spinner", props: { label: "Loading" } });
      expect(uiFallback(loader, {})).toEqual({ implements: "spinner", props: { label: "Loading" } });
      for (const value of [0.6, null]) {
        const out = uiFallback(loader, { value })!;
        expect(validFallback(out), JSON.stringify(validFallback.errors)).toBe(true);
      }
    }
    expect(uiFallback(getEffect("slop-vat")!, { value: 0.12345 })!.props.value).toBe(12.35);
    expect(() => uiFallback(getEffect("slop-vat")!, { value: 2 })).toThrow(/must be at most 1/);
  });

  it("is undefined for effects without one, and refuses data that does not fit", () => {
    expect(uiFallback(vector("progress-bar"), { value: 40 })).toBeUndefined();
    expect(uiFallback(vector("toggle-switch"), { checked: true })).toBeUndefined();
    expect(() => uiFallback(vector("gauge"), { value: "72" })).toThrow(/"gauge"'s "value" must be a number/);
    expect(() => uiFallback(getEffect("aurora")!, {})).toThrow(/not offered as a UI component/);
  });
});

describe("encodings", () => {
  it("say how to read every effect with a fallback: data channels name a prop, decoration names none", () => {
    const withFallback = ids.filter((id) => UI_HINTS[id]!.ui.fallback);
    expect(withFallback.sort()).toEqual([
      "ai-prompt-bar",
      "code-block",
      "code-diff",
      "flame-loader",
      "gauge",
      "generating-field",
      "insight-cards",
      "kpi-tile",
      "launchpad-fueling",
      "leaderboard",
      "liquid-loader",
      "number-ticker",
      "slop-vat",
      "sparkline",
      "stat-cards",
      "step-progress",
    ]);
    for (const id of withFallback) {
      const { encodings, contract } = UI_HINTS[id]!.ui;
      const props = Object.keys((contract?.props?.properties ?? {}) as object);
      expect(encodings?.some((e) => !e.decoration), id).toBe(true);
      expect(encodings?.some((e) => e.decoration), id).toBe(true);
      for (const e of encodings!) {
        const rootProp = e.field?.split(".")[0]?.replace(/\[\]$/, "");
        expect(e.decoration ? e.field : props.includes(rootProp!), `${id} · ${e.channel}`).toBe(e.decoration ? undefined : true);
        expect(e.meaning, `${id} · ${e.channel}`).toMatch(/\.$/);
      }
    }
    // The pilot's baseline types implement types that already say how to read them.
    expect(UI_HINTS["toggle-switch"]!.ui.encodings).toBeUndefined();
    expect(UI_HINTS["progress-bar"]!.ui.encodings).toBeUndefined();
  });

  it("read the gauge's needle as its value and its coloured bands as decoration", () => {
    const encodings = UI_HINTS.gauge!.ui.encodings!;
    expect(encodings[0]).toMatchObject({ channel: "Needle angle", field: "value" });
    expect(encodings.find((e) => e.channel.includes("bands"))?.decoration).toBe(true);
  });
});

describe("content hashes", () => {
  it("are 16 hex digits, one per effect, the same each time and the same in the lazy catalog", () => {
    const hashes = ids.map((id) => effectMeta(vector(id)).ui!.contentHash!);
    for (const hash of hashes) expect(hash).toMatch(/^[0-9a-f]{16}$/);
    expect(new Set(hashes).size).toBe(ids.length);
    expect(ids.map((id) => effectMeta(vector(id)).ui!.contentHash)).toEqual(hashes);
    expect(ids.map((id) => getEffectMeta(id)!.ui!.contentHash)).toEqual(hashes);
    // A copy with the same content hashes the same.
    const copy = structuredClone({ ...vector("gauge"), derived: undefined });
    const gauge = vector("gauge");
    expect(uiContentHash({ ...copy, derived: gauge.derived }, UI_HINTS.gauge!, effectControls(gauge))).toBe(hashes[ids.indexOf("gauge")]);
  });

  it("change when the effect's picture, controls or descriptor change", () => {
    const toggle = vector("toggle-switch");
    const hint = UI_HINTS["toggle-switch"]!;
    const before = uiContentHash(toggle, hint, effectControls(toggle));
    const recoloured: VectorEffect = { ...toggle, motion: { ...toggle.motion, svg: toggle.motion.svg.replace("default=#6366F1", "default=#22C55E") } };
    expect(uiContentHash(recoloured, hint, effectControls(recoloured))).not.toBe(before);
    const redrawn: VectorEffect = { ...toggle, motion: { ...toggle.motion, svg: toggle.motion.svg.replace('rx="25"', 'rx="20"') } };
    expect(uiContentHash(redrawn, hint, effectControls(redrawn))).not.toBe(before);
    const slower: VectorEffect = { ...toggle, hold: 1200 };
    expect(uiContentHash(slower, hint, effectControls(slower))).not.toBe(before);
    expect(uiContentHash(toggle, { ...hint, ui: { ...hint.ui, implements: "toggle" } }, effectControls(toggle))).not.toBe(before);
    const gauge = vector("gauge");
    const gaugeHint = UI_HINTS.gauge!;
    expect(uiContentHash(gauge, { ...gaugeHint, fallback: () => ({ implements: "progress", props: { value: 0 } }) }, effectControls(gauge))).not.toBe(uiContentHash(gauge, gaugeHint, effectControls(gauge)));
  });
});

describe("flairEffects()", () => {
  it("declares uiHints, and gives each UI effect its descriptor and bindings on its summary and description", async () => {
    const provider = flairEffects();
    expect(provider.capabilities.uiHints).toBe(true);
    const components = provider.list().filter((s) => s.ui);
    expect(components.map((s) => s.id).sort()).toEqual([...ids].sort());
    for (const summary of components) {
      const description = await provider.describe(summary.id);
      expect(description.ui, summary.id).toEqual(summary.ui);
      expect(description.uiBindings, summary.id).toEqual(UI_HINTS[summary.id]!.bindings);
      expect(summary.ui!.contentHash).toBe(getEffectMeta(summary.id)!.ui!.contentHash);
    }
    expect((await provider.describe("aurora")).ui).toBeUndefined();
  });
});

describe("loader progress", () => {
  const liquid = getEffect("liquid-loader")!;

  it("shows a value 0–1 in the loader's level, stopping its own loop", () => {
    expect(uiValues(liquid, { value: 0.25 }).values).toEqual({ uProgress: 0.25, uAnimate: false });
    expect(uiValues(liquid, { value: 1 }).values).toEqual({ uProgress: 1, uAnimate: false });
  });

  it("plays the loader's own loop while the job cannot tell (null)", () => {
    expect(uiValues(liquid, { value: null }).values).toEqual({ uAnimate: true });
  });

  it("refuses a value out of range or of the wrong type, saying what it takes", () => {
    expect(() => uiValues(liquid, { value: 1.5 })).toThrow(/"value" must be at most 1, not 1.5/);
    expect(() => uiValues(liquid, { value: "half" })).toThrow(/"value" must be a number or null, not "half"/);
    expect(() => uiValues(liquid, { percent: 50 })).toThrow(/has no prop "percent"; it takes "value"/);
  });

  it("is a loader contract, a progress bar to assistive tech", () => {
    const { ui } = UI_HINTS["flame-loader"]!;
    expect(ui.implements).toBe("loader");
    expect(ui.contract?.a11y?.role).toBe("progressbar");
    expect(effectMeta(getEffect("flame-loader")!).ui?.contentHash).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe("code-diff and code-block UI hints", () => {
  it("accepts code containing commas, semicolons, braces and angle brackets via newline join", () => {
    const diff = getEffect("code-diff")!;
    const diffRes = uiValues(diff, {
      filename: "src/app.ts",
      status: "Merged",
      before: ['const a = fn<T>(1, 2);'],
      after: ['const a = fn<T>(1, 2, { ok: true });'],
    });
    expect(diffRes.values.before).toBe('const a = fn<T>(1, 2);');
    expect(diffRes.values.after).toBe('const a = fn<T>(1, 2, { ok: true });');
    expect(uiFallback(diff, { filename: "src/app.ts", status: "Merged", before: ["a"], after: ["b", "c"] })).toEqual({
      implements: "badge",
      props: { label: "src/app.ts: -1 +2 (Merged)" },
    });

    const block = getEffect("code-block")!;
    const blockRes = uiValues(block, {
      filename: "src/index.ts",
      language: "TypeScript",
      lines: ['import { a, b } from "./m";', "export const x: Array<string> = [];"],
      highlightLine: 2,
    });
    expect(blockRes.values.code).toBe('import { a, b } from "./m";\nexport const x: Array<string> = [];');
    expect(uiFallback(block, { filename: "src/index.ts", language: "TypeScript", lines: ["a", "b"] })).toEqual({
      implements: "badge",
      props: { label: "src/index.ts (TypeScript, 2 lines)" },
    });
  });

  it("refuses highlightLine exceeding lines.length and embedded newlines inside a single line", () => {
    const block = getEffect("code-block")!;
    expect(() => uiValues(block, { lines: ["const a = 1;", "const b = 2;"], highlightLine: 3 })).toThrow(
      /"highlightLine" is 3, but there are only 2 line\(s\)/,
    );
    expect(() => uiValues(block, { lines: ["const a = 1;\nconst b = 2;"] })).toThrow(
      /contains "\\n"/,
    );
  });
});
