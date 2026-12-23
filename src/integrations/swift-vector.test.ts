// @vitest-environment node
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { buildSync } from "esbuild";
import { describe, expect, it } from "vitest";

/**
 * The Swift vector player (`FlairVectorEffects`, in the Pixerate editors' Swift package) runs Flair's own vector engine and
 * catalog in JavaScriptCore, from a file bundled here (the `FlairVectorData` product). When a vector effect or the vector engine
 * changes, this test fails until the file is written again with `pnpm swift:vector`.
 */
const OUT_FILE = resolve("swift/Sources/FlairVectorData/Resources/flair-vector.js");

const bundle = () =>
  buildSync({ entryPoints: [resolve("scripts/swift-vector-entry.ts")], bundle: true, format: "iife", target: "es2020", minify: true, legalComments: "none", logLevel: "silent", write: false }).outputFiles[0]!.text;

interface Api {
  ids(): string;
  describe(id: string): string;
  open(id: string, values: string, preset: string, data?: string): string;
  frame(handle: number, ms: number): string;
  layers(handle: number, ms: number): string;
}

describe("the Swift vector player's JavaScript", () => {
  it("is the bundle of the current catalog and vector engine", () => {
    const built = bundle();
    if (process.env.UPDATE_SWIFT_VECTOR) writeFileSync(OUT_FILE, built);
    expect(readFileSync(OUT_FILE, "utf8") === built, "flair-vector.js is out of date: run `pnpm swift:vector`").toBe(true);
  });

  it("runs with no DOM and no Node, as JavaScriptCore runs it", () => {
    // JavaScriptCore has no `btoa`; the Swift engine gives it one, as here.
    const sandbox: { btoa: typeof btoa; FlairVector?: Api } = { btoa };
    runInNewContext(readFileSync(OUT_FILE, "utf8"), sandbox);
    const api = sandbox.FlairVector!;
    const ids = JSON.parse(api.ids()) as string[];
    expect(ids.length).toBeGreaterThan(100);
    for (const id of ids) {
      const opened = JSON.parse(api.open(id, "{}", "")) as { handle?: number; duration?: number; error?: string };
      expect(opened.error, id).toBeUndefined();
      expect(api.frame(opened.handle!, (opened.duration ?? 0) / 2), id).toMatch(/^<svg/);
    }
    expect(JSON.parse(api.open("no-such-effect", "{}", ""))).toHaveProperty("error");
  });

  it("gives a frame with a picture as layers: markup under it, the picture, markup over it", () => {
    const sandbox: { btoa: typeof btoa; FlairVector?: Api } = { btoa };
    runInNewContext(readFileSync(OUT_FILE, "utf8"), sandbox);
    const api = sandbox.FlairVector!;
    const png = "data:image/png;base64,iVBORw0KGgo=";
    const plain = JSON.parse(api.open("item-unlock", "{}", "")) as { handle: number; duration: number };
    expect(JSON.parse(api.layers(plain.handle, plain.duration))).toHaveLength(1);
    const own = JSON.parse(api.open("item-unlock", JSON.stringify({ picture: png }), "")) as { handle: number; duration: number };
    // Before the item springs out it has no size, but it is in the picture; at rest it is whole.
    const layers = JSON.parse(api.layers(own.handle, own.duration)) as { svg?: string; image?: { href: string; matrix: number[]; opacity: number; width: number } }[];
    expect(layers.map((l) => Object.keys(l)[0])).toEqual(["svg", "image", "svg"]);
    expect(layers[1]!.image).toMatchObject({ href: png, opacity: 1, width: 84 });
    // The tile sits at the middle of the 200 × 200 picture; the item rests 1 below it.
    expect(layers[1]!.image!.matrix).toEqual([1, 0, 0, 1, 100, 101]);
    expect(layers[0]!.svg).toContain("itemUnlockGlowDisc");
    // Before the tag pops in it is scaled to nothing, and is left out whole.
    expect(api.frame(plain.handle, 0)).not.toContain(">NEW<");
    expect(api.frame(plain.handle, plain.duration)).toContain(">NEW<");
    // What is drawn after the picture (the tag's word) is only in the layer over it.
    expect(layers[0]!.svg).not.toContain(">NEW<");
    expect(layers[2]!.svg).toContain(">NEW<");
    expect(`${layers[0]!.svg}${layers[2]!.svg}`).not.toContain("<image");
  });

  it("includes ui and uiBindings in describe() and accepts typed data in open()", () => {
    const sandbox: { btoa: typeof btoa; FlairVector?: Api } = { btoa };
    runInNewContext(readFileSync(OUT_FILE, "utf8"), sandbox);
    const api = sandbox.FlairVector!;
    const gaugeDesc = JSON.parse(api.describe("gauge")) as { ui?: { implements?: string; swiftReady?: boolean; contentHash?: string }; uiBindings?: { props?: Record<string, unknown> } };
    expect(gaugeDesc.ui?.implements).toBe("gauge");
    expect(gaugeDesc.ui?.swiftReady).toBe(true);
    expect(gaugeDesc.ui?.contentHash).toMatch(/^[0-9a-f]{16}$/);
    expect(gaugeDesc.uiBindings?.props).toHaveProperty("value", "value");

    const opened = JSON.parse(api.open("gauge", "{}", "", JSON.stringify({ value: 88, max: 160, unit: " km/h", label: "Speed" }))) as { handle: number; duration: number };
    expect(api.frame(opened.handle, opened.duration)).toContain("Speed");
  });
});
