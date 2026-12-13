// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromeArgs, findChrome } from '../export/recorder.js';

/**
 * `flairEffects()` renderers on a real GPU: a page in headless Chrome renders
 * catalog effects with `createRenderer` and reports what it drew. Skipped
 * where no Chrome is installed.
 */

// Runs in the page. Pictures are flat colours, so a frame can be checked against the colour it should show.
const PAGE = `
import { flairEffects } from './index.ts';

const W = 32, H = 32;
const FROM = [230, 40, 30], TO = [20, 60, 220];
const canvas = (rgb) => {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(' + rgb.join(',') + ')';
  g.fillRect(0, 0, W, H);
  return c;
};
const pixels = (rgb) => {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < data.length; i += 4) data.set([...rgb, 255], i);
  return { width: W, height: H, data };
};
const bitmap = (rgb) => createImageBitmap(canvas(rgb));
/** The largest and mean difference of a frame's colour from rgb, and its middle pixel. */
const against = (frame, rgb) => {
  let max = 0, sum = 0;
  for (let i = 0; i < frame.data.length; i += 4) for (let c = 0; c < 3; c++) { const e = Math.abs(frame.data[i + c] - rgb[c]); max = Math.max(max, e); sum += e; }
  const m = ((H / 2) * W + W / 2) * 4;
  return { max, mean: sum / (W * H * 3), middle: Array.from(frame.data.slice(m, m + 4)) };
};
/** The mean difference of two frames' channels. */
const differ = (a, b) => { let sum = 0; for (let i = 0; i < a.data.length; i++) sum += Math.abs(a.data[i] - b.data[i]); return sum / a.data.length; };

async function run() {
  const provider = flairEffects();
  const effects = [];
  for (const summary of provider.list()) {
    const d = await provider.describe(summary.id);
    if (d.kind === 'shader' && d.inputs.some((i) => i.required)) effects.push(d);
  }
  const result = { effects: effects.length, hostImages: [], transitions: [] };
  for (const [n, d] of effects.entries()) {
    document.title = n + ' ' + d.id;
    const inputs = d.inputs.filter((i) => i.required);
    // One renderer (one WebGL context) per effect: browsers keep only a few contexts alive.
    const renderer = await provider.createRenderer(d.id, { width: W, height: H });
    const render = async (make, progress) => {
      const given = {};
      for (const [k, i] of inputs.entries()) given[i.name] = await make(i.name === 'to' || (k > 0 && i.name !== 'from') ? TO : FROM);
      return renderer.render({ time: 500, progress, inputs: given });
    };
    try {
      const fromBitmaps = await render(bitmap, 0.5);
      result.hostImages.push({ id: d.id, difference: differ(fromBitmaps, await render(pixels, 0.5)), blank: fromBitmaps.data.every((v) => v === 0) });
      // Transitions from one picture to another (a reveal from noise takes one picture, and is not checked here).
      if (d.category === 'transition' && ['from', 'to'].every((name) => inputs.some((i) => i.name === name))) {
        result.transitions.push({ id: d.id, start: against(await render(pixels, 0), FROM), end: against(await render(pixels, 1), TO) });
      }
    } finally {
      renderer.dispose();
    }
  }
  return result;
}

run().then(
  (r) => fetch('/result', { method: 'POST', body: JSON.stringify(r) }),
  (e) => fetch('/result', { method: 'POST', body: JSON.stringify({ error: String(e && e.stack || e) }) }),
);
`;

interface Report {
  error?: string;
  effects: number;
  hostImages: { id: string; difference: number; blank: boolean }[];
  transitions: { id: string; start: { max: number; mean: number; middle: number[] }; end: { max: number; mean: number; middle: number[] } }[];
}

const chrome = findChrome();

describe.skipIf(!chrome)('flairEffects renderers in headless Chrome', () => {
  let report: Report;
  let server: http.Server | undefined;
  let browser: ChildProcess | undefined;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flair-gpu-test-'));

  beforeAll(async () => {
    const bundle = await build({
      stdin: { contents: PAGE, resolveDir: __dirname, sourcefile: 'page.js', loader: 'js' },
      bundle: true,
      splitting: true,
      format: 'esm',
      // The page is stdin.js, beside the chunks it loads.
      outdir: '/page',
      write: false,
      logLevel: 'silent',
    });
    const files = new Map(bundle.outputFiles.map((f) => [`/${path.basename(f.path)}`, f.text]));
    report = await new Promise<Report>((resolve, reject) => {
      server = http.createServer((req, res) => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        if (url.pathname === '/') {
          res.writeHead(200, { 'content-type': 'text/html' });
          return res.end('<!doctype html><script type="module" src="/stdin.js"></script>');
        }
        if (url.pathname === '/result' && req.method === 'POST') {
          let body = '';
          req.on('data', (d) => (body += d));
          req.on('end', () => {
            res.end();
            resolve(JSON.parse(body) as Report);
          });
          return;
        }
        const file = files.get(url.pathname);
        res.writeHead(file === undefined ? 404 : 200, { 'content-type': 'text/javascript' });
        res.end(file ?? '');
      });
      server.listen(0, '127.0.0.1', () => {
        const { port } = server!.address() as import('node:net').AddressInfo;
        browser = spawn(chrome!, chromeArgs(userDataDir, 64, 64, `http://127.0.0.1:${port}/`), { stdio: 'ignore' });
        browser.on('error', reject);
      });
    });
    if (report.error) throw new Error(`The page failed: ${report.error}`);
  }, 240_000);

  afterAll(() => {
    browser?.kill('SIGKILL');
    server?.close();
    server?.closeAllConnections();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  });

  it('draws ImageBitmap inputs as it draws the same pixels, for every effect that takes pictures', () => {
    expect(report.hostImages.length).toBe(report.effects);
    expect(report.hostImages.length).toBeGreaterThan(100);
    // Software GL rounds a little differently, which a colour grade can magnify; an input that fails to draw is far off.
    expect(report.hostImages.filter((e) => e.blank || e.difference > 4)).toEqual([]);
  });

  it('shows the from picture at progress 0 and the to picture at progress 1, in every transition', () => {
    expect(report.transitions.length).toBeGreaterThan(20);
    const off = report.transitions
      .filter((t) => t.start.max > 6 || t.end.max > 6)
      .map((t) => `${t.id}: at 0 off by ${t.start.max} (mean ${t.start.mean.toFixed(2)}), middle ${t.start.middle}; at 1 off by ${t.end.max} (mean ${t.end.mean.toFixed(2)}), middle ${t.end.middle}`);
    expect(off).toEqual([]);
  });
});
