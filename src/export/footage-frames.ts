/**
 * Earlier (or later) footage frames for multi-frame video shaders in Node:
 * which frames of the clip each rendered frame reads as `iFootage1`..`iFootage8`,
 * decoded by ffmpeg at the clip's own frame rate.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { FootageFramesSpec } from '../catalog/types.js';
import { sampleFootageTimes } from '../embed/footage.js';
import type { ControlValue } from '../shader/controls.js';
import { encodePng } from './recorder.js';
import { ffmpeg } from './timing.js';

/** Frames of a clip closer together than this are decoded in one pass. */
const MAX_GAP_SECONDS = 1;

export interface FootagePlan {
  /** For each rendered frame, the clip frame each slot shows (`null`: a blank frame). */
  slots: (number | null)[][];
  /** Clip frames to decode: `[first, last]`, in order and apart. */
  ranges: [number, number][];
}

/**
 * Plans the clip frames that `frames` rendered frames at `fps` read, for a clip of
 * `durationMs` at `footageFps`. A render longer than the clip loops it, as the
 * current frame (`uImage`) does.
 */
export function planFootageFrames(
  spec: FootageFramesSpec,
  values: Readonly<Record<string, ControlValue>>,
  render: { frames: number; fps: number },
  clip: { durationMs: number; footageFps: number },
): FootagePlan {
  const { durationMs, footageFps } = clip;
  const last = Math.max(0, Math.round((durationMs * footageFps) / 1000) - 1);
  const needed = new Set<number>();
  const slots = Array.from({ length: render.frames }, (_, i) => {
    const time = ((i * 1000) / render.fps) % durationMs;
    return sampleFootageTimes(spec, { time, duration: durationMs, fps: footageFps }, values).map((ms) => {
      if (ms === null) return null;
      const index = Math.min(last, Math.round((ms * footageFps) / 1000));
      needed.add(index);
      return index;
    });
  });
  const ranges: [number, number][] = [];
  for (const index of [...needed].sort((a, b) => a - b)) {
    const range = ranges[ranges.length - 1];
    if (range && index - range[1] <= MAX_GAP_SECONDS * footageFps) range[1] = index;
    else ranges.push([index, index]);
  }
  return { slots, ranges };
}

/**
 * Decodes a plan's frames of `file` into PNGs in `dir`, at most 2048 px on the long
 * edge (as the current frame is), and gives the files of each rendered frame by slot name.
 */
export async function extractFootageFrames(file: string, footageFps: number, plan: FootagePlan, dir: string): Promise<Record<string, string>[]> {
  fs.mkdirSync(dir, { recursive: true });
  // 2×2, as a shader takes a 1×1 texture for one that has not loaded.
  const blank = path.join(dir, 'blank.png');
  fs.writeFileSync(blank, encodePng(new Uint8Array(16), 2, 2));
  const name = (index: number) => path.join(dir, `${String(index).padStart(6, '0')}.png`);
  for (const [first, end] of plan.ranges) {
    const { code, stderr } = await ffmpeg([
      '-hide_banner', '-loglevel', 'error', '-y',
      '-i', file, '-an',
      '-vf', `fps=${footageFps},trim=start_frame=${first}:end_frame=${end + 1},scale='if(gte(iw,ih),min(2048,iw),-2)':'if(gte(iw,ih),-2,min(2048,ih))'`,
      '-fps_mode', 'passthrough', '-start_number', String(first),
      path.join(dir, '%06d.png'),
    ]);
    if (code !== 0) throw new Error(`ffmpeg could not decode the video at ${file}: ${stderr.trim() || `exit ${code}`}`);
  }
  const decoded = fs.readdirSync(dir).filter((f) => /^\d+\.png$/.test(f)).map((f) => parseInt(f, 10)).sort((a, b) => a - b);
  if (!decoded.length && plan.ranges.length) throw new Error(`ffmpeg could not decode the video at ${file}: no frames came out.`);
  const have = new Set(decoded);
  // A clip can hold a frame or so less than its reported length: its end is then the last frame decoded.
  const nearest = (index: number) => {
    if (have.has(index)) return index;
    let best = decoded[0]!;
    for (const d of decoded) if (d <= index) best = d;
    return best;
  };
  return plan.slots.map((frame) => Object.fromEntries(frame.map((index, k) => [`iFootage${k + 1}`, index === null ? blank : name(nearest(index))])));
}
