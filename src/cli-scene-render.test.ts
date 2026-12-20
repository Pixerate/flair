// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('flair scene render & template fill --render CLI validation', () => {
  let dir: string;
  let cwd: string;
  let sceneFile: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'flair-cli-scene-render-'));
    cwd = process.cwd();
    sceneFile = join(dir, 'sample.scene.json');
    writeFileSync(
      sceneFile,
      JSON.stringify({
        name: 'sample',
        stage: { width: 320, height: 180 },
        shots: [{ hold: 500, layers: [{ id: 'bg', effect: 'aurora', role: 'background' }] }],
      }),
    );
  });

  afterEach(() => {
    process.chdir(cwd);
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
  });

  async function runCli(...args: string[]) {
    const out: string[] = [];
    const err: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...a) => void out.push(a.join(' ')));
    vi.spyOn(console, 'warn').mockImplementation((...a) => void out.push(a.join(' ')));
    vi.spyOn(console, 'error').mockImplementation((...a) => void err.push(a.join(' ')));
    let exited: number | undefined;
    vi.spyOn(process, 'exit').mockImplementation(((code?: number) => void (exited ??= code ?? 0)) as never);
    const argv = process.argv;
    process.argv = ['node', 'flair', ...args];
    process.chdir(dir);
    vi.resetModules();
    try {
      await import('./cli.js');
      await vi.waitFor(() => expect(exited).toBeDefined(), { timeout: 30_000 });
    } finally {
      process.argv = argv;
      process.chdir(cwd);
    }
    return { out: out.join('\n'), err: err.join('\n'), exited };
  }

  it('refuses missing scene file', async () => {
    const res = await runCli('scene', 'render', 'missing.scene.json', '-o', 'out.mp4');
    expect(res.exited).toBe(1);
    expect(res.err).toMatch(/Scene file not found/);
  });

  it('refuses invalid --size, --fps, --alpha with .mp4, --subject, and --shutter-angle', async () => {
    const badSize = await runCli('scene', 'render', sceneFile, '-o', 'out.mp4', '--size', 'wide');
    expect(badSize.exited).toBe(1);
    expect(badSize.err).toMatch(/--size/);

    const badFps = await runCli('scene', 'render', sceneFile, '-o', 'out.mp4', '--fps', '0');
    expect(badFps.exited).toBe(1);
    expect(badFps.err).toMatch(/--fps/);

    const mp4Alpha = await runCli('scene', 'render', sceneFile, '-o', 'out.mp4', '--alpha');
    expect(mp4Alpha.exited).toBe(1);
    expect(mp4Alpha.err).toMatch(/MP4 \(H\.264\) cannot hold alpha/);

    const badSubject = await runCli('scene', 'render', sceneFile, '-o', 'out.mp4', '--subject', 'noslot');
    expect(badSubject.exited).toBe(1);
    expect(badSubject.err).toMatch(/--subject takes slot=value/);

    const badShutter = await runCli('scene', 'render', sceneFile, '-o', 'out.mp4', '--shutter-angle', '999');
    expect(badShutter.exited).toBe(1);
    expect(badShutter.err).toMatch(/shutterAngle is 0 to 360/);
  }, 60_000);

  it('validates --render options on flair template fill', async () => {
    const res = await runCli('template', 'fill', 'stat-countdown', '--set', 'value=100', '--render', 'stats.mp4', '--alpha');
    expect(res.exited).toBe(1);
    expect(res.err).toMatch(/MP4 \(H\.264\) cannot hold alpha/);
  }, 30_000);
});
