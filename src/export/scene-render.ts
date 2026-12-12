/**
 * Scenes rendered in Node: the scene's plan drawn frame by frame in headless
 * Chrome by the same compositor `recordScene` uses (the standalone page's
 * runtime, in its render mode), and encoded with ffmpeg by `runRender`.
 * Node-only.
 */

import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import type http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scenePlan } from '../scene/plan.js';
import type { ScenePlan } from '../scene/plan-types.js';
import type { DemoTheme, DemoVideo, DemoVideoScene } from '../scene/demo.js';
import type { Scene } from '../scene/types.js';
import { ffmpegPath, planOutput, runRender, type FrameState } from './recorder.js';

/** How {@link renderScene} renders. */
export interface SceneRenderOptions {
  /** Where to write: `.mp4`, `.webm`, `.mov`, `.gif`, or PNG frames (a folder, or a pattern like `out_%04d.png`). */
  outputPath: string;
  /** Frames per second (default 30). */
  fps?: number;
  /**
   * Seconds into the scene of each frame to draw, in order, instead of the
   * whole scene (stills: write them as PNG frames).
   */
  times?: readonly number[];
  /** Pixels (default the scene's stage). */
  width?: number;
  height?: number;
  /** The colour under everything (default black). */
  background?: string;
  /** Where relative media paths in the scene are found (default the working directory). */
  base?: string;
  /** Draw with SwiftShader (see `ExportOptions.software`). */
  software?: boolean;
  /** Called with each step of preparing media (a video made seekable), before frames are drawn. */
  onStep?: (message: string) => void;
  onProgress?: (frame: number, total: number) => void;
}

const VIDEO_TYPES: Record<string, string> = { '.webm': 'video/webm', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime' };
const IMAGE_TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.svg': 'image/svg+xml' };
/** Most pixels along a footage's longer side, as the compositor reads it when recording. */
const FOOTAGE_MAX_PIXELS = 2048;

/** JSON that is safe inside a `<script>`. */
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

/** A local file a subject names, or undefined for a URL (or a file that is not there). */
function localFile(value: string, base: string): string | undefined {
  if (value.startsWith('file:')) return fileURLToPath(value);
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return undefined;
  const file = path.resolve(base, value);
  return fs.existsSync(file) ? file : undefined;
}

/**
 * A local video as WebM (VP9), made once and kept in the system's temporary
 * folder: any Chrome or Chromium decodes it (H.264 and HEVC are not in every
 * build), at a constant 60 fps or less, no larger than the compositor reads
 * footage, with a key frame every quarter second so seeking stays quick.
 */
async function seekableVideo(file: string, onStep?: (message: string) => void): Promise<string> {
  if (path.extname(file).toLowerCase() === '.webm') return file;
  const stat = fs.statSync(file);
  const key = createHash('sha1').update(`${file}\n${stat.size}\n${stat.mtimeMs}`).digest('hex').slice(0, 16);
  const dir = path.join(os.tmpdir(), 'flair-footage');
  const out = path.join(dir, `${path.basename(file, path.extname(file))}-${key}.webm`);
  if (fs.existsSync(out)) return out;
  fs.mkdirSync(dir, { recursive: true });
  onStep?.(`Making ${path.basename(file)} seekable in Chrome (VP9, once; kept in ${dir})…`);
  const partial = `${out}.partial.webm`;
  const scale = `scale=w='if(gte(iw,ih),min(${FOOTAGE_MAX_PIXELS},iw),-2)':h='if(gte(iw,ih),-2,min(${FOOTAGE_MAX_PIXELS},ih))'`;
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-i', file, '-an', '-vf', `fps=60,${scale}`, '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', '-row-mt', '1', '-crf', '14', '-b:v', '0', '-g', '15', '-pix_fmt', 'yuv420p', partial];
  await new Promise<void>((resolve, reject) => {
    const proc = spawn(ffmpegPath(), args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr!.on('data', (d) => (stderr += d.toString()));
    proc.on('error', (err) => reject(new Error(`ffmpeg could not start to make ${path.basename(file)} seekable: ${err.message}`)));
    proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg could not read ${path.basename(file)} (exit ${code}): ${stderr.trim() || 'no message'}`))));
  });
  fs.renameSync(partial, out);
  return out;
}

/** Streams a file, answering a `Range` request with the part asked for, so a `<video>` can seek. */
function sendFile(file: string, type: string, req: http.IncomingMessage, res: http.ServerResponse) {
  const size = fs.statSync(file).size;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}` });
      res.end();
      return;
    }
    res.writeHead(206, { 'Content-Type': type, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
  fs.createReadStream(file).pipe(res);
}

/**
 * The plan with its local media served: every `video` and `image` string
 * that names a local file (a path, relative to `base`, or a `file:` URL)
 * becomes a `/media/…` URL the render server answers, videos made seekable
 * first. URLs and `data:` URLs stay as they are.
 */
async function servePlanMedia(plan: ScenePlan, base: string, onStep?: (message: string) => void): Promise<{ plan: ScenePlan; media: Map<string, { file: string; type: string }> }> {
  const media = new Map<string, { file: string; type: string }>();
  const byFile = new Map<string, string>();
  const visit = async (value: unknown): Promise<unknown> => {
    if (Array.isArray(value)) return Promise.all(value.map(visit));
    if (!value || typeof value !== 'object') return value;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const file = (k === 'video' || k === 'image') && typeof v === 'string' ? localFile(v, base) : undefined;
      if (!file) {
        out[k] = await visit(v);
        continue;
      }
      let url = byFile.get(`${k}:${file}`);
      if (!url) {
        const served = k === 'video' ? await seekableVideo(file, onStep) : file;
        const ext = path.extname(served).toLowerCase();
        url = `/media/${media.size}${ext}`;
        media.set(url, { file: served, type: (k === 'video' ? VIDEO_TYPES : IMAGE_TYPES)[ext] ?? 'application/octet-stream' });
        byFile.set(`${k}:${file}`, url);
      }
      out[k] = url;
    }
    return out;
  };
  return { plan: (await visit(plan)) as ScenePlan, media };
}

/**
 * Renders a scene to a video, a GIF or PNG frames in headless Chrome, drawn
 * by the scene compositor exactly as `recordScene` draws it in a browser:
 * layers, transitions (overlays included), camera moves, retimed footage and
 * words. Local videos and pictures the scene names are served to the page
 * (videos made into seekable VP9 WebM once, so any Chrome decodes them).
 * With `times`, only those moments are drawn, one frame each. Resolves with
 * the path written; rejects with a sentence when Chrome, ffmpeg or a layer
 * fails.
 */
export async function renderScene(scene: Scene, options: SceneRenderOptions): Promise<string> {
  const fps = options.fps ?? 30;
  if (!(fps > 0 && fps <= 240)) throw new Error(`fps is frames per second, above 0 and up to 240; it was ${String(options.fps)}.`);
  const made = await scenePlan(scene, { fps });
  const times = options.times ? [...options.times] : undefined;
  if (times) {
    const bad = times.find((t) => !(typeof t === 'number' && t >= 0 && t * 1000 < made.durationMs));
    if (bad !== undefined) throw new Error(`${bad} s is outside the scene, which runs 0 to ${(made.durationMs / 1000).toFixed(2)} s.`);
    if (!times.length) throw new Error('times lists the seconds to draw; it is empty.');
  }
  const frames = times ? times.length : Math.max(1, Math.round((made.durationMs / 1000) * fps));
  const plan = planOutput(options.outputPath, { frames });
  if (plan.format === 'svg') throw new Error('A scene renders to .mp4, .webm, .mov, .gif or .png frames, not .svg.');
  const { plan: served, media } = await servePlanMedia(made, options.base ?? process.cwd(), options.onStep);
  const width = Math.round(options.width ?? made.stage.width);
  const height = Math.round(options.height ?? made.stage.height);
  // Raw pixels: a PNG made in the page for every frame costs more than the drawing.
  const send = 'rgba';
  const { SCENE_RUNTIME } = await import('../scene/runtime.generated.js');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#000}</style></head><body>
<script type="application/json" id="flair-scene-plan">${scriptJson(served)}</script>
<script type="application/json" id="flair-scene-render">${scriptJson({ frames, send, width, height, ...(options.background ? { background: options.background } : {}) })}</script>
<script>${SCENE_RUNTIME.replace(/<\/script/gi, '<\\/script')}</script>
</body></html>`;
  const state = (i: number): FrameState => {
    const time = times ? times[i]! : i / fps;
    return { time, delta: 1 / fps, frame: i, mouse: [0, 0, 0, 0], pointer: [0, 0, 0, 0], clicks: [], trail: [] };
  };
  return runRender({
    page: { width, height, frames, alpha: false, background: options.background ?? '#000000', send },
    html,
    raw: true,
    // The canvas is not in the page, so the window's size is free: headless Chrome stalls decoding video in a window under about 400 pixels wide.
    window: { width: Math.max(width, 800), height: Math.max(height, 600) },
    state,
    plan,
    fps,
    ...(options.software ? { software: true } : {}),
    serve: (url, req, res) => {
      const entry = media.get(url.pathname);
      if (!entry) return false;
      sendFile(entry.file, entry.type, req, res);
      return true;
    },
    ...(options.onProgress ? { onProgress: options.onProgress } : {}),
  });
}

// ==========================================
// Demo videos
// ==========================================

const FONT_FILE_TYPES: Record<string, string> = { '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf' };

/**
 * A demo video read from a file, made ready for `demoVideoScene` in Node:
 * a `theme` naming a `.json` file is read from it, and the theme's font
 * files given as paths are read into `data:` URLs (paths are relative to
 * `base`, the plan's folder). Recordings and icons keep their paths:
 * {@link renderScene} serves them. Throws a sentence for a file it cannot read.
 */
export function prepareDemoVideo(plan: DemoVideo, base: string): DemoVideo {
  if (!plan || typeof plan !== 'object') return plan;
  let theme = plan.theme as DemoVideo['theme'] | string;
  if (typeof theme === 'string' && /\.json$/i.test(theme)) {
    const file = path.resolve(base, theme);
    if (!fs.existsSync(file)) throw new Error(`The theme file ${theme} is not there (looked in ${path.dirname(file)}).`);
    try {
      theme = JSON.parse(fs.readFileSync(file, 'utf-8')) as DemoTheme;
    } catch (e) {
      throw new Error(`The theme file ${theme} is not JSON: ${(e as Error).message}`);
    }
    base = path.dirname(file);
  }
  if (theme && typeof theme === 'object' && theme.fonts && Array.isArray(theme.fonts.files)) {
    const files = theme.fonts.files.map((f) => {
      if (!f || typeof f.src !== 'string' || /^[a-z][a-z0-9+.-]*:/i.test(f.src) && !f.src.startsWith('file:')) return f;
      const file = f.src.startsWith('file:') ? fileURLToPath(f.src) : path.resolve(base, f.src);
      if (!fs.existsSync(file)) throw new Error(`The theme's font file ${f.src} is not there (looked in ${path.dirname(file)}).`);
      const type = FONT_FILE_TYPES[path.extname(file).toLowerCase()] ?? 'font/ttf';
      return { ...f, src: `data:${type};base64,${fs.readFileSync(file).toString('base64')}` };
    });
    theme = { ...theme, fonts: { ...theme.fonts, files } };
  }
  return { ...plan, theme: theme as DemoVideo['theme'] };
}

/** How {@link renderDemoVideo} renders. */
export interface DemoRenderOptions {
  /** The video to write (`.mp4`, `.webm`, `.mov`), and the name stills are written next to (`out-2s.png`). */
  outputPath: string;
  /** Write the video (default true): false writes only the stills and the poster. */
  video?: boolean;
  /** Seconds into the video to write as stills, each a PNG, with a contact sheet of them all (`out-stills.png`) when there are two or more. */
  stills?: readonly number[];
  /** Where to write the poster frame as a PNG. */
  poster?: string;
  /** Where relative media paths are found (default the working directory). */
  base?: string;
  software?: boolean;
  onStep?: (message: string) => void;
  onProgress?: (frame: number, total: number) => void;
}

/** What {@link renderDemoVideo} made. */
export interface DemoRenderResult {
  /** The compiled scene, its issues, shots and poster. With errors among the issues, nothing is rendered. */
  demo: DemoVideoScene;
  video?: string;
  stills: { seconds: number; path: string }[];
  contactSheet?: string;
  poster?: string;
}

/** Tiles PNG frames (`pattern`, numbered from 0) into one contact sheet, three across, each 640 wide. */
async function contactSheet(pattern: string, count: number, out: string): Promise<void> {
  const across = Math.min(3, count);
  const down = Math.ceil(count / across);
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-start_number', '0', '-i', pattern, '-frames:v', '1', '-vf', `scale=640:-2,tile=${across}x${down}:padding=8:margin=8:color=0x202020`, out];
  await new Promise<void>((resolve, reject) => {
    const proc = spawn(ffmpegPath(), args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr!.on('data', (d) => (stderr += d.toString()));
    proc.on('error', (err) => reject(new Error(`ffmpeg could not start for the contact sheet: ${err.message}`)));
    proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg could not make the contact sheet (exit ${code}): ${stderr.trim() || 'no message'}`))));
  });
}

/** Seconds as a file name's part: `2`, `8.5`. */
const secondsName = (s: number) => `${Math.round(s * 1000) / 1000}s`;

/**
 * Compiles a demo video with `demoVideoScene` and renders it with
 * {@link renderScene}: the video at the stage's size and frame rate, the
 * stills (and a contact sheet of them) next to it, and the poster frame. A
 * plan with errors renders nothing: check `demo.issues`.
 */
export async function renderDemoVideo(plan: DemoVideo, options: DemoRenderOptions): Promise<DemoRenderResult> {
  const { demoVideoScene } = await import('../scene/demo.js');
  const demo = await demoVideoScene(plan);
  const result: DemoRenderResult = { demo, stills: [] };
  if (demo.issues.some((i) => i.severity === 'error')) return result;
  const out = path.resolve(process.cwd(), options.outputPath);
  const ext = path.extname(out).toLowerCase();
  if (options.video !== false && !['.mp4', '.m4v', '.webm', '.mov'].includes(ext)) throw new Error(`A demo video is written as .mp4, .webm or .mov; ${path.basename(out)} is not one.`);
  const base = options.base ?? process.cwd();
  const common = { fps: demo.fps, base, ...(options.software ? { software: true } : {}), ...(options.onStep ? { onStep: options.onStep } : {}) };
  const stills = [...(options.stills ?? [])];
  const durationS = demo.shots.reduce((end, s) => Math.max(end, s.startMs + s.ms), 0) / 1000;
  const outside = stills.find((s) => !(s >= 0 && s < durationS));
  if (outside !== undefined) throw new Error(`There is no still at ${outside} s: the video runs 0 to ${durationS.toFixed(2)} s.`);

  if (options.video !== false) {
    options.onStep?.(`Rendering ${path.basename(out)}…`);
    result.video = await renderScene(demo.scene, { ...common, outputPath: out, ...(options.onProgress ? { onProgress: options.onProgress } : {}) });
  }
  const times = [...stills, ...(options.poster ? [demo.poster.ms / 1000] : [])];
  if (times.length) {
    options.onStep?.(`Drawing ${stills.length ? `${stills.length} still${stills.length === 1 ? '' : 's'}` : ''}${stills.length && options.poster ? ' and ' : ''}${options.poster ? 'the poster' : ''}…`);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flair-stills-'));
    try {
      const pattern = path.join(dir, 'frame_%04d.png');
      await renderScene(demo.scene, { ...common, outputPath: pattern, times });
      const stem = path.join(path.dirname(out), path.basename(out, path.extname(out)));
      const frame = (i: number) => path.join(dir, `frame_${String(i).padStart(4, '0')}.png`);
      stills.forEach((seconds, i) => {
        const file = `${stem}-${secondsName(seconds)}.png`;
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.copyFileSync(frame(i), file);
        result.stills.push({ seconds, path: file });
      });
      if (options.poster) {
        const poster = path.resolve(process.cwd(), options.poster);
        fs.mkdirSync(path.dirname(poster), { recursive: true });
        fs.copyFileSync(frame(stills.length), poster);
        fs.rmSync(frame(stills.length));
        result.poster = poster;
      }
      // The sheet tiles the frames left in the folder: the stills.
      if (stills.length >= 2) {
        result.contactSheet = `${stem}-stills.png`;
        await contactSheet(pattern, stills.length, result.contactSheet);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  return result;
}
