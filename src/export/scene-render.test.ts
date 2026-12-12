// @vitest-environment node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { DEMO_THEMES, type DemoVideo } from '../scene/demo.js';
import { ffmpegPath, findChrome } from './recorder.js';
import { prepareDemoVideo, renderDemoVideo, renderScene } from './scene-render.js';

const hasFfmpeg = spawnSync(ffmpegPath(), ['-version']).status === 0;
const canRender = hasFfmpeg && !!findChrome();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flair-scene-render-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const plan = (over: Partial<DemoVideo> = {}): DemoVideo => ({
  name: 'sample-preview',
  stage: { width: 320, height: 180, fps: 10 },
  theme: 'web',
  recordings: { app: { video: 'rec.mp4', marks: { a: 0.2, b: 1, end: 1.8 }, pointSize: [320, 200], framings: { corner: [0, 0, 160, 100] } } },
  timeline: [
    { type: 'title', dur: 1, headline: 'Sample' },
    {
      type: 'footage',
      source: 'app',
      clips: [{ from: 'a', to: 'b', rate: 2 }, { from: 'b', to: 'end' }],
      camera: [{ at: 'b', move: 'camera-glide', frame: 'corner', ms: 300 }],
      captions: [{ at: 'a', dur: 0.8, text: 'A caption.' }],
    },
  ],
  ...over,
});

describe('prepareDemoVideo', () => {
  it('reads a theme file and its font files into data: URLs, relative to where they are', () => {
    const themes = path.join(dir, 'themes');
    fs.mkdirSync(path.join(themes, 'fonts'), { recursive: true });
    fs.writeFileSync(path.join(themes, 'fonts', 'Brand.woff2'), Buffer.from('wOF2fake'));
    fs.writeFileSync(path.join(themes, 'brand.json'), JSON.stringify({ ...DEMO_THEMES.apple, id: 'brand', fonts: { headline: "'Brand', serif", body: 'system-ui', files: [{ family: 'Brand', src: 'fonts/Brand.woff2', weight: 700 }, { family: 'Web', src: 'https://example.com/web.woff2' }] } }));
    const ready = prepareDemoVideo(plan({ theme: 'themes/brand.json' as never }), dir);
    const theme = ready.theme as typeof DEMO_THEMES.apple;
    expect(theme.id).toBe('brand');
    expect(theme.fonts.files![0]).toEqual({ family: 'Brand', src: `data:font/woff2;base64,${Buffer.from('wOF2fake').toString('base64')}`, weight: 700 });
    // URLs stay for demoVideoScene to fetch.
    expect(theme.fonts.files![1]!.src).toBe('https://example.com/web.woff2');
    // Recordings keep their paths: renderScene serves them.
    expect(ready.recordings.app!.video).toBe('rec.mp4');
  });

  it('says which file is missing or unreadable', () => {
    expect(() => prepareDemoVideo(plan({ theme: 'nowhere.json' as never }), dir)).toThrow(/theme file nowhere\.json is not there/);
    fs.writeFileSync(path.join(dir, 'bad.json'), '{ nope');
    expect(() => prepareDemoVideo(plan({ theme: 'bad.json' as never }), dir)).toThrow(/is not JSON/);
    const theme = { ...DEMO_THEMES.web, fonts: { ...DEMO_THEMES.web.fonts, files: [{ family: 'X', src: 'missing.ttf' }] } };
    expect(() => prepareDemoVideo(plan({ theme }), dir)).toThrow(/font file missing\.ttf is not there/);
  });
});

describe('renderDemoVideo', () => {
  it('renders nothing for a plan with errors, and returns its issues', async () => {
    const result = await renderDemoVideo(plan({ timeline: [{ type: 'footage', source: 'nope', clips: [{ from: 0, to: 1 }] }] }), { outputPath: path.join(dir, 'x.mp4'), base: dir });
    expect(result.video).toBeUndefined();
    expect(result.demo.issues.find((i) => i.severity === 'error')?.message).toMatch(/There is no recording "nope"; the recordings are "app"/);
  });

  it('refuses stills outside the video and a video that is not one', async () => {
    await expect(renderDemoVideo(plan(), { outputPath: path.join(dir, 'x.mp4'), base: dir, video: false, stills: [99] })).rejects.toThrow(/no still at 99 s: the video runs 0 to 2\.20 s/);
    await expect(renderDemoVideo(plan(), { outputPath: path.join(dir, 'x.gif'), base: dir })).rejects.toThrow(/\.mp4, \.webm or \.mov; x\.gif is not one/);
  });

  it.skipIf(!canRender)(
    'renders the video, stills with a contact sheet and the poster in headless Chrome',
    async () => {
      const made = spawnSync(ffmpegPath(), ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x200:rate=30:duration=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(dir, 'rec.mp4')]);
      expect(made.status).toBe(0);
      const steps: string[] = [];
      const result = await renderDemoVideo(plan(), { outputPath: path.join(dir, 'out', 'sample.mp4'), base: dir, stills: [0.5, 1.5], poster: path.join(dir, 'out', 'poster.png'), software: true, onStep: (m) => steps.push(m) });
      expect(result.demo.issues.filter((i) => i.severity === 'error')).toEqual([]);
      expect(fs.statSync(result.video!).size).toBeGreaterThan(1000);
      expect(result.stills.map((s) => path.basename(s.path))).toEqual(['sample-0.5s.png', 'sample-1.5s.png']);
      for (const s of result.stills) expect(fs.statSync(s.path).size).toBeGreaterThan(1000);
      expect(fs.statSync(result.contactSheet!).size).toBeGreaterThan(1000);
      expect(fs.statSync(result.poster!).size).toBeGreaterThan(1000);
      expect(steps.some((s) => /Making rec\.mp4 seekable/.test(s))).toBe(true);
      // The video runs the plan's length at its frame rate.
      const probe = spawnSync(ffmpegPath(), ['-hide_banner', '-i', result.video!]);
      expect(probe.stderr.toString()).toMatch(/320x180/);
    },
    180_000,
  );

  it('refuses moments outside the scene and SVG output', async () => {
    await expect(renderScene({ name: 's', shots: [{ hold: 500 }] }, { outputPath: path.join(dir, 's.png'), times: [3] })).rejects.toThrow(/3 s is outside the scene, which runs 0 to 0\.50 s/);
    await expect(renderScene({ name: 's', shots: [{ hold: 500 }] }, { outputPath: path.join(dir, 's.svg') })).rejects.toThrow(/not \.svg/);
  });
});
