import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { effectDefaults, getEffect } from '../catalog/index.js';
import type { ShaderEffect } from '../catalog/types.js';
import { extractFootageFrames, planFootageFrames } from './footage-frames.js';
import { ffmpegPath } from './recorder.js';

const hasFfmpeg = (() => {
  try {
    execFileSync(ffmpegPath(), ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

const grid = getEffect('time-grid') as ShaderEffect;
const clip = { durationMs: 3000, footageFps: 30 };

describe('planFootageFrames', () => {
  it('gives the slots of a frame different moments of the clip', () => {
    const { slots } = planFootageFrames(grid.footage!, effectDefaults(grid), { frames: 90, fps: 30 }, clip);
    const late = slots[80]!.filter((i): i is number => i !== null);
    expect(late.length).toBeGreaterThan(4);
    expect(new Set(late).size).toBe(late.length);
    for (const i of slots.flat()) if (i !== null) expect(i >= 0 && i < 90).toBe(true);
  });

  it('loops a clip shorter than the render', () => {
    const { slots } = planFootageFrames(grid.footage!, effectDefaults(grid), { frames: 180, fps: 30 }, clip);
    expect(slots[90 + 75]).toEqual(slots[75]);
  });

  it('covers every planned frame with its ranges', () => {
    const { slots, ranges } = planFootageFrames(grid.footage!, effectDefaults(grid), { frames: 5, fps: 2 }, clip);
    for (const i of slots.flat()) if (i !== null) expect(ranges.some(([a, b]) => a <= i && i <= b)).toBe(true);
  });
});

describe.skipIf(!hasFfmpeg)('extractFootageFrames', () => {
  it('writes the planned clip frames, the last one past the end, and a blank', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flair-footage-frames-'));
    try {
      const file = path.join(dir, 'clip.mp4');
      execFileSync(ffmpegPath(), ['-y', '-f', 'lavfi', '-i', 'testsrc=s=64x36:r=10:d=2', '-pix_fmt', 'yuv420p', file], { stdio: 'ignore' });
      const [frame] = await extractFootageFrames(file, 10, { slots: [[3, 12, 25, null]], ranges: [[3, 3], [12, 12], [25, 25]] }, path.join(dir, 'out'));
      expect(Object.values(frame!).map((f) => path.basename(f))).toEqual(['000003.png', '000012.png', '000012.png', 'blank.png']);
      for (const f of Object.values(frame!)) expect(fs.existsSync(f)).toBe(true);
      expect(fs.readFileSync(frame!.iFootage1!).equals(fs.readFileSync(frame!.iFootage2!))).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
