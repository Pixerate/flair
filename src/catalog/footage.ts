import type { ControlValue } from "../shader/controls.js";
import { MAX_EXTRA_FOOTAGE_FRAMES, type FootageFramesSpec } from "./types.js";

type Values = Readonly<Record<string, ControlValue>>;

const num = (values: Values, name: string, fallback: number): number => {
  const v = values[name];
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
};

const trailingEchoes = (timeMs: number, count: number, spacingSec: number): number[] => {
  const spacingMs = spacingSec * 1000;
  const n = Math.min(MAX_EXTRA_FOOTAGE_FRAMES, Math.max(1, Math.round(count)));
  return Array.from({ length: n }, (_, i) => timeMs - (i + 1) * spacingMs);
};

export const videoTrailFootage: FootageFramesSpec = {
  edge: "blank",
  sample: ({ time }, values) => trailingEchoes(time, num(values, "uEchoes", 5), num(values, "uSpacing", 0.1)),
};

export const motionTrailFootage: FootageFramesSpec = {
  edge: "blank",
  sample: ({ time }, values) => trailingEchoes(time, num(values, "uEchoes", 6), num(values, "uSpacing", 0.08)),
};

export const videoSlitScanFootage: FootageFramesSpec = {
  edge: "clamp",
  sample({ time }, values) {
    const spreadMs = num(values, "uSpread", 0.6) * 1000;
    return Array.from({ length: MAX_EXTRA_FOOTAGE_FRAMES }, (_, i) => time - ((i + 1) / MAX_EXTRA_FOOTAGE_FRAMES) * spreadMs);
  },
};

export const videoChronoSplitFootage: FootageFramesSpec = {
  edge: "clamp",
  sample({ time }, values) {
    const lagMs = num(values, "uLag", 0.1) * 1000;
    return [time - lagMs, time - 2 * lagMs];
  },
};

export const strobeSequenceFootage: FootageFramesSpec = {
  edge: "blank",
  sample({ time }, values) {
    const count = Math.min(MAX_EXTRA_FOOTAGE_FRAMES, Math.max(1, Math.round(num(values, "uCount", 5))));
    const intervalMs = Math.max(20, num(values, "uInterval", 0.4) * 1000);
    // Lock exposures to even interval marks so frozen poses stay planted as the subject moves on.
    const latest = Math.floor(time / intervalMs) * intervalMs;
    return Array.from({ length: count }, (_, i) => latest - i * intervalMs);
  },
};

export const timeGridFootage: FootageFramesSpec = {
  edge: "loop",
  sample({ time }, values) {
    const cols = Math.min(3, Math.max(2, Math.round(num(values, "uCols", 3))));
    const rows = Math.min(3, Math.max(2, Math.round(num(values, "uRows", 3))));
    const totalExtra = Math.min(MAX_EXTRA_FOOTAGE_FRAMES, cols * rows - 1);
    const delayMs = num(values, "uDelay", 0.25) * 1000;
    return Array.from({ length: totalExtra }, (_, i) => time - (i + 1) * delayMs);
  },
};

const FOOTAGE_SPECS: Readonly<Record<string, FootageFramesSpec>> = {
  "video-trail": videoTrailFootage,
  "motion-trail": motionTrailFootage,
  "video-slit-scan": videoSlitScanFootage,
  "video-chrono-split": videoChronoSplitFootage,
  "strobe-sequence": strobeSequenceFootage,
  "time-grid": timeGridFootage,
};

/** Multi-frame footage sampling spec for a catalog shader id, if it has one. */
export function getFootageSpec(id: string): FootageFramesSpec | undefined {
  return FOOTAGE_SPECS[id];
}
