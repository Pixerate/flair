import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findEffects, uiComponentTypes, UI_HINTS } from "../catalog/index.js";
import { createEffectToolRegistry } from "./agent.js";
import { createEffectEditor } from "./editor.js";

/** Runs a command the way a model does, through `run_command`: its result, or the refusal's text. */
async function run(registry: ReturnType<typeof createEffectToolRegistry>, id: string, params: unknown) {
  const res = await registry.callTool("run_command", { id, params });
  const text = (res.content[0] as { type: "text"; text: string }).text;
  if (res.isError) return { error: text };
  return { result: (JSON.parse(text) as { result: Record<string, unknown> }).result };
}

describe("UI components through the agent surface", () => {
  it("catalog.search finds UI components by type, and names each one's type", async () => {
    const registry = createEffectToolRegistry(createEffectEditor({ from: "aurora" }));
    const all = await run(registry, "catalog.search", { ui: true, limit: 200 });
    const effects = all.result!.effects as { id: string; ui?: string }[];
    expect(all.result!.total).toBe(Object.keys(UI_HINTS).length);
    for (const e of effects) expect(e.ui, e.id).toBe(UI_HINTS[e.id]!.ui.implements);

    const switches = await run(registry, "catalog.search", { ui: "switch" });
    expect((switches.result!.effects as { id: string; ui: string }[]).map((e) => [e.id, e.ui])).toEqual([["toggle-switch", "switch"]]);

    const codeDiffs = await run(registry, "catalog.search", { category: "ui", ui: "code-diff" });
    expect((codeDiffs.result!.effects as { id: string; ui: string }[]).map((e) => [e.id, e.ui])).toEqual([["code-diff", "code-diff"]]);

    const codeBlocks = await run(registry, "catalog.search", { category: "ui", ui: "code-block" });
    expect((codeBlocks.result!.effects as { id: string; ui: string }[]).map((e) => [e.id, e.ui])).toEqual([["code-block", "code-block"]]);

    // Not UI: no `ui` in the result.
    const plain = await run(registry, "catalog.search", { ui: false, limit: 3 });
    for (const e of plain.result!.effects as { ui?: string }[]) expect(e.ui).toBeUndefined();
  });

  it("catalog.search refuses a component type no effect implements, listing the ones there are", async () => {
    const registry = createEffectToolRegistry(createEffectEditor({ from: "aurora" }));
    const refused = await run(registry, "catalog.search", { ui: "nonsense" });
    expect(refused.error).toContain('ui takes true (every UI component), false (no UI) or a component type an effect implements');
    expect(refused.error).toContain(uiComponentTypes().join(", "));
    expect(refused.error).toContain('not "nonsense"');
    const tags = await run(registry, "catalog.tags", { ui: "nonsense" });
    expect(tags.error).toContain('not "nonsense"');
  });

  it("ui.setData fills a loaded component's controls from typed data", async () => {
    const editor = createEffectEditor({ from: "aurora" });
    const registry = createEffectToolRegistry(editor);
    expect((await run(registry, "effect.load", { id: "gauge" })).error).toBeUndefined();
    const set = await run(registry, "ui.setData", { data: { value: 88, max: 160, unit: " km/h", label: "Speed" } });
    expect(set.result).toMatchObject({ ok: true, implements: "gauge", set: ["value", "max", "unit", "label"], state: {} });
    expect(editor.document.values).toMatchObject({ value: 88, max: 160, unit: " km/h", label: "Speed" });

    expect((await run(registry, "effect.load", { id: "stat-cards" })).error).toBeUndefined();
    await run(registry, "ui.setData", { data: { items: [{ value: "120+", label: "Regions" }, { value: "98%", label: "Uptime" }] } });
    expect(editor.document.values).toMatchObject({ values: "120+,98%", labels: "Regions,Uptime" });
  });

  it("ui.setData refuses what does not fit, all or nothing, saying what does", async () => {
    const editor = createEffectEditor({ from: "aurora" });
    const registry = createEffectToolRegistry(editor);
    const notUi = await run(registry, "ui.setData", { data: { value: 1 } });
    expect(notUi.error).toMatch(/is not offered as a UI component, so it takes no typed data; set its controls with values\.set, or load a component \(catalog\.search with ui true/);

    await run(registry, "effect.load", { id: "stat-cards" });
    const before = { ...editor.document.values };
    const comma = await run(registry, "ui.setData", { data: { items: [{ value: "4,800", label: "Users" }] } });
    expect(comma.error).toMatch(/items\[0\]\.value is "4,800", which contains ","/);
    const unknown = await run(registry, "ui.setData", { data: { rows: [] } });
    expect(unknown.error).toMatch(/has no prop "rows"; it takes "items"/);
    const missing = await run(registry, "ui.setData", {});
    expect(missing.error).toBeDefined();
    expect(editor.document.values).toEqual(before);

    await run(registry, "effect.load", { id: "insight-cards" });
    const flagged = await run(registry, "ui.setData", { data: { items: [{ title: "A", flagged: true }, { title: "B", flagged: true }] } });
    expect(flagged.error).toMatch(/flags 2 items .* set "flagged": true on at most one item/);

    await run(registry, "effect.load", { id: "slider-scrub" });
    const out = await run(registry, "ui.setData", { data: { min: 0, max: 10, value: 20 } });
    expect(out.error).toMatch(/"value" is 20, outside its range; give a number from 0 to 10/);
  });

  it("every UI effect's example goes through ui.setData", async () => {
    const editor = createEffectEditor({ from: "aurora" });
    const registry = createEffectToolRegistry(editor);
    for (const e of findEffects({ ui: true })) {
      if (e.kind !== "vector" && e.kind !== "shader") continue;
      expect((await run(registry, "effect.load", { id: e.id })).error, e.id).toBeUndefined();
      const set = await run(registry, "ui.setData", { data: UI_HINTS[e.id]!.ui.example ?? {} });
      expect(set.error, e.id).toBeUndefined();
    }
  });
});

describe("flair effects --ui (the CLI)", () => {
  let project: string;
  let cwd: string;
  beforeEach(() => {
    project = mkdtempSync(join(tmpdir(), "flair-cli-ui-"));
    cwd = process.cwd();
  });
  afterEach(() => {
    process.chdir(cwd);
    rmSync(project, { recursive: true, force: true });
  });

  async function flair(...args: string[]) {
    const out: string[] = [];
    const err: string[] = [];
    vi.spyOn(console, "log").mockImplementation((...a) => void out.push(a.join(" ")));
    vi.spyOn(console, "error").mockImplementation((...a) => void err.push(a.join(" ")));
    let exited: number | undefined;
    vi.spyOn(process, "exit").mockImplementation(((code?: number) => void (exited ??= code ?? 0)) as never);
    const argv = process.argv;
    process.argv = ["node", "flair", ...args];
    process.chdir(project);
    vi.resetModules();
    try {
      await import("../cli.js");
      await vi.waitFor(() => expect(out.length + err.length).toBeGreaterThan(0));
    } finally {
      process.argv = argv;
      process.chdir(cwd);
    }
    return { out: out.join("\n"), err: err.join("\n"), exited };
  }

  it("lists the effects implementing a component type", async () => {
    const listed = await flair("effects", "--ui", "gauge", "--json");
    expect(listed.exited).toBeUndefined();
    const effects = JSON.parse(listed.out) as { id: string; ui: { implements: string } }[];
    expect(effects.map((e) => e.id)).toEqual(["gauge"]);
    expect(effects[0]!.ui.implements).toBe("gauge");
  });

  it("refuses a type no effect implements, listing the ones there are", async () => {
    const refused = await flair("effects", "--ui", "nonsense");
    expect(refused.exited).toBe(1);
    expect(refused.err).toContain('--ui takes true (every UI component), false (no UI) or a component type an effect implements');
    expect(refused.err).toContain("switch");
    expect(refused.err).toContain('not "nonsense". --ui on its own lists every UI component.');
  });
});
