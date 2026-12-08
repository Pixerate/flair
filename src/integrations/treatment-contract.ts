import type { TextTreatmentPlan as ContractTreatmentPlan, TextTreatmentLayer as ContractTreatmentLayer, TextTreatmentStage as ContractStage } from "@pixerate/editor/effects";
import type { TextTreatmentPlan, TreatmentPlanLayer, TreatmentRGBA } from "../catalog/treatment.js";

/** The stages `@pixerate/editor`'s text treatment contract has (it has no `thinking`). */
export const CONTRACT_TREATMENT_STAGES: readonly string[] = ["caret", "checking", "selecting", "typing", "landed"];

/** Circles a radial gradient is drawn as, for editors whose contract has only linear gradients. */
const RADIAL_RINGS = 4;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function stopAt(stops: { offset: number; color: TreatmentRGBA }[], t: number): TreatmentRGBA {
  const first = stops[0];
  if (!first) return [0, 0, 0, 0];
  if (t <= first.offset) return first.color;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1]!;
    const b = stops[i]!;
    if (t <= b.offset) {
      const k = b.offset > a.offset ? (t - a.offset) / (b.offset - a.offset) : 1;
      return [lerp(a.color[0], b.color[0], k), lerp(a.color[1], b.color[1], k), lerp(a.color[2], b.color[2], k), lerp(a.color[3], b.color[3], k)];
    }
  }
  return stops[stops.length - 1]!.color;
}

/**
 * A radial gradient as concentric filled circles whose stacked alpha follows the gradient's
 * alpha at each ring's middle (solved from the outside in), so it reads as the same soft halo.
 */
function radialAsCircles(l: TreatmentPlanLayer): TreatmentPlanLayer[] {
  const g = l.gradient!;
  const r = g.r ?? Math.max(l.width, l.height) / 2;
  if (!(r > 0)) return [];
  const want = Array.from({ length: RADIAL_RINGS }, (_, k) => stopAt(g.stops, (k + 0.5) / RADIAL_RINGS));
  const out: TreatmentPlanLayer[] = [];
  for (let k = RADIAL_RINGS - 1; k >= 0; k--) {
    const a = Math.min(want[k]![3], 0.999);
    const outer = k + 1 < RADIAL_RINGS ? Math.min(want[k + 1]![3], 0.999) : 0;
    const alpha = Math.max(0, 1 - (1 - a) / (1 - outer));
    if (alpha <= 0) continue;
    const rk = (r * (k + 1)) / RADIAL_RINGS;
    const { gradient: _gradient, blur: _blur, evenOdd: _evenOdd, ...rest } = l;
    const c = want[k]!;
    out.push({ ...rest, kind: "rect", x: g.x0 - rk, y: g.y0 - rk, width: rk * 2, height: rk * 2, radius: rk, color: [c[0], c[1], c[2], alpha] });
  }
  return out;
}

/** An even-odd path of an outer rectangle and rectangular holes, as the rectangles left between the holes (none overlap). */
function evenOddAsRects(l: TreatmentPlanLayer): TreatmentPlanLayer[] {
  const [outer, ...holes] = l.segments ?? [];
  if (!outer) return [];
  const box = (pts: [number, number][]) => {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  };
  const o = box(outer.points);
  const hs = holes.map((h) => box(h.points)).map((h) => ({ x0: Math.max(h.x0, o.x0), y0: Math.max(h.y0, o.y0), x1: Math.min(h.x1, o.x1), y1: Math.min(h.y1, o.y1) })).filter((h) => h.x1 > h.x0 && h.y1 > h.y0);
  const ys = [...new Set([o.y0, o.y1, ...hs.flatMap((h) => [h.y0, h.y1])])].sort((a, b) => a - b);
  const { segments: _segments, evenOdd: _evenOdd, blur: _blur, gradient: _gradient, ...rest } = l;
  const out: TreatmentPlanLayer[] = [];
  for (let i = 0; i + 1 < ys.length; i++) {
    const y0 = ys[i]!;
    const y1 = ys[i + 1]!;
    const covering = hs.filter((h) => h.y0 <= y0 && h.y1 >= y1).sort((a, b) => a.x0 - b.x0);
    let x = o.x0;
    const emit = (x0: number, x1: number) => {
      if (x1 > x0) out.push({ ...rest, kind: "rect", x: x0, y: y0, width: x1 - x0, height: y1 - y0, radius: 0 });
    };
    for (const h of covering) {
      emit(x, h.x0);
      x = Math.max(x, h.x1);
    }
    emit(x, o.x1);
  }
  return out;
}

/** One Flair layer as layers `@pixerate/editor`'s contract can draw: radial gradients and even-odd paths are rebuilt from plain shapes, and blur (which it has no field for) is left out. */
export function contractLayers(l: TreatmentPlanLayer): ContractTreatmentLayer[] {
  let layers: TreatmentPlanLayer[];
  if (l.gradient?.kind === "radial") layers = radialAsCircles(l);
  else if (l.evenOdd && l.kind === "path") layers = evenOddAsRects(l);
  else layers = [l];
  return layers.map((layer) => {
    const { blur: _blur, evenOdd: _evenOdd, gradient, ...rest } = layer;
    return {
      ...rest,
      ...(gradient && { gradient: { x0: gradient.x0, y0: gradient.y0, x1: gradient.x1, y1: gradient.y1, stops: gradient.stops } }),
    } as ContractTreatmentLayer;
  });
}

/** A Flair plan as `@pixerate/editor`'s contract describes one; refuses a stage the contract has no name for. */
export function contractTreatmentPlan(plan: TextTreatmentPlan): ContractTreatmentPlan {
  if (!CONTRACT_TREATMENT_STAGES.includes(plan.stage)) {
    throw new Error(`The editor's text treatment contract has no "${plan.stage}" stage; its stages are ${CONTRACT_TREATMENT_STAGES.join(", ")}. Draw "${plan.stage}" with Flair's own textTreatmentPlan or mountTextTreatment.`);
  }
  return { ...plan, stage: plan.stage as ContractStage, layers: plan.layers.flatMap(contractLayers) };
}
