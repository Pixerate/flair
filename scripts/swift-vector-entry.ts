/**
 * What the Pixerate editors' Swift vector player runs in JavaScriptCore (`pnpm swift:vector` bundles it
 * into `swift/Sources/FlairVectorData/Resources/flair-vector.js`): the catalog's vector
 * effects, their controls, and each one's picture at a moment as SVG markup, with no DOM.
 */
import { effectControls, effectDefaults, EFFECTS, renderVectorEffect, uiDescription, type ControlValue, type VectorEffect } from "../src/catalog/index.js";
import type { SvgMotion } from "../src/vector/motion.js";
import { transformMatrix } from "../src/vector/animated.js";
import { getAttr, parseViewBox, serialize, setAttr, svgFrameTree, svgViewBox, type SvgNode } from "../src/vector/static.js";
import { svgDuration } from "../src/vector/svg.js";

const vectors = new Map<string, VectorEffect>();
for (const e of EFFECTS) if (e.kind === "vector" && !e.trigger && !e.items) vectors.set(e.id, e);

const open = new Map<number, SvgMotion>();
let next = 1;

/** Elements that draw something themselves; all others only hold them. */
const DRAWN = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "image", "use"]);

/** A picture the host draws itself, between two layers of markup: where it goes in the view box's units. */
interface PictureLayer {
  href: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Its own and its ancestors' transforms as one matrix [a b c d e f]. */
  matrix: number[];
  opacity: number;
}

const times = (m: number[], n: number[]) => [m[0]! * n[0]! + m[2]! * n[1]!, m[1]! * n[0]! + m[3]! * n[1]!, m[0]! * n[2]! + m[2]! * n[3]!, m[1]! * n[2]! + m[3]! * n[3]!, m[0]! * n[4]! + m[2]! * n[5]! + m[4]!, m[1]! * n[4]! + m[3]! * n[5]! + m[5]!];

/**
 * Takes out every element scaled to nothing (an item before it springs out): it shows nothing, and
 * a renderer cannot place what it holds (a matrix with no inverse).
 */
function dropFlat(node: SvgNode): void {
  node.children = node.children.filter((child) => {
    if (typeof child === "string" || child.tag.toLowerCase() === "defs") return true;
    const t = getAttr(child, "transform");
    if (t) {
      const m = transformMatrix(t);
      if (Math.abs(m[0]! * m[3]! - m[1]! * m[2]!) < 1e-9) return false;
    }
    dropFlat(child);
    return true;
  });
}

/**
 * A frame as layers, bottom first: markup, and between the markup each `<image>` that shows (the
 * editor's vector reader has no pictures, so the host draws those). Clips and masks on a picture's
 * ancestors are not applied to it. A frame with no picture showing is one layer of markup.
 */
function frameLayers(motion: SvgMotion, ms: number): ({ svg: string } | { image: PictureLayer })[] {
  const tree = svgFrameTree(motion, [], ms);
  if (!tree) return [];
  dropFlat(tree.svg);
  const pictures: { at: number; layer: PictureLayer }[] = [];
  let count = 0;
  const find = (node: SvgNode, matrix: number[], opacity: number) => {
    if (node.tag.toLowerCase() === "defs") return;
    const t = getAttr(node, "transform");
    const m = t ? times(matrix, transformMatrix(t)) : matrix;
    const o = opacity * Math.max(0, Math.min(1, Number(getAttr(node, "opacity") ?? 1) || 0));
    if (DRAWN.has(node.tag.toLowerCase())) {
      const at = count++;
      const href = getAttr(node, "href") ?? getAttr(node, "xlink:href") ?? "";
      const n = (name: string) => Number(getAttr(node, name) ?? 0) || 0;
      if (node.tag.toLowerCase() === "image" && o > 0 && /^data:image\/(?!gif;base64,R0lGODlhAQABAAAAACH5)/i.test(href) && n("width") > 0 && n("height") > 0)
        pictures.push({ at, layer: { href, x: n("x"), y: n("y"), width: n("width"), height: n("height"), matrix: m, opacity: o } });
      return;
    }
    for (const child of node.children) if (typeof child !== "string") find(child, m, o);
  };
  find(tree.svg, [1, 0, 0, 1, 0, 0], 1);
  /** The tree with only the drawn elements numbered from `from` up to `to`, the pictures left out. */
  const slice = (from: number, to: number): string => {
    let at = 0;
    const cut = (node: SvgNode): SvgNode | undefined => {
      const tag = node.tag.toLowerCase();
      if (tag === "defs") return node;
      if (DRAWN.has(tag)) {
        const index = at++;
        return index >= from && index < to && tag !== "image" ? node : undefined;
      }
      const children = node.children.map((c) => (typeof c === "string" ? c : cut(c))).filter((c): c is SvgNode | string => c !== undefined);
      return { ...node, children };
    };
    const svg = cut(tree.svg)!;
    if (!getAttr(svg, "xmlns")) setAttr(svg, "xmlns", "http://www.w3.org/2000/svg");
    return serialize(svg);
  };
  const out: ({ svg: string } | { image: PictureLayer })[] = [];
  let from = 0;
  for (const p of pictures) {
    out.push({ svg: slice(from, p.at) }, { image: p.layer });
    from = p.at + 1;
  }
  out.push({ svg: slice(from, Infinity) });
  return out;
}

const api = {
  /** The ids of the vector effects it can play: those that play on their own (no pointer trigger, no item list). */
  ids: (): string => JSON.stringify([...vectors.keys()]),
  /** An effect's name, description, controls, presets, hold and UI hint (when offered as UI), as JSON; "null" when unknown. */
  describe(id: string): string {
    const e = vectors.get(id);
    if (!e) return "null";
    const controls = effectControls(e);
    const ui = uiDescription(e, controls);
    return JSON.stringify({
      id: e.id,
      name: e.name,
      description: e.description,
      category: e.category,
      hold: e.hold ?? 600,
      controls,
      presets: e.presets ?? [],
      ...(ui ? { ui: ui.ui, uiBindings: ui.bindings } : {}),
    });
  },
  /** Opens an effect with `values` over a preset's over its defaults, and optional typed `data` JSON; JSON of its handle, duration in ms and view box, or of an `error`. */
  open(id: string, valuesJson: string, preset: string, dataJson = ""): string {
    const e = vectors.get(id);
    if (!e) return JSON.stringify({ error: `No vector effect "${id}".` });
    try {
      const values = effectDefaults(e, { preset: preset || undefined, values: JSON.parse(valuesJson || "{}") as Record<string, ControlValue> });
      const data = dataJson ? (JSON.parse(dataJson) as Record<string, unknown>) : undefined;
      const motion = renderVectorEffect(e, values, data ? { data } : undefined);
      const box = svgViewBox(motion.svg) ?? parseViewBox("0 0 100 100")!;
      const handle = next++;
      open.set(handle, motion);
      return JSON.stringify({ handle, duration: svgDuration(motion), hold: e.hold ?? 600, viewBox: box });
    } catch (err) {
      return JSON.stringify({ error: String(err) });
    }
  },
  /** An open effect's picture at `ms`, as SVG markup; "" when it is not open. */
  frame(handle: number, ms: number): string {
    const motion = open.get(handle);
    const tree = motion && svgFrameTree(motion, [], ms);
    if (!tree) return "";
    dropFlat(tree.svg);
    if (!getAttr(tree.svg, "xmlns")) setAttr(tree.svg, "xmlns", "http://www.w3.org/2000/svg");
    return serialize(tree.svg);
  },
  /** An open effect's picture at `ms` as layers (see `frameLayers`), as JSON; "[]" when it is not open. */
  layers(handle: number, ms: number): string {
    const motion = open.get(handle);
    return JSON.stringify(motion ? frameLayers(motion, ms) : []);
  },
  close(handle: number): void {
    open.delete(handle);
  },
};

(globalThis as unknown as { FlairVector: typeof api }).FlairVector = api;
