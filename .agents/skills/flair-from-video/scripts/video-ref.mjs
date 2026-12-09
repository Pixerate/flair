#!/usr/bin/env node
/**
 * Reference-video tooling for Flair effect authoring:
 *   overview <video> --out <dir> [--frames 16] [--cols 4] [--width 320]
 *   extract  <video> --out <dir> --start <sec> --end <sec> [--frames 6] [--crop w:h:x:y] [--width 420]
 *   check    <effectFile> [--id <kebab-id>]
 *   compare  <effectFile> --ref <refDir> --out <outDir> [options]
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { crc32, deflateSync } from "node:zlib";

function findRepoRoot() {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (;;) {
    const pkgPath = path.join(dir, "package.json");
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
        if (pkg.name === "@pixerate/flair") return dir;
      } catch {}
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

const REPO_ROOT = findRepoRoot();
const DIST_NODE = path.join(REPO_ROOT, "dist/node.js");
const DIST_INDEX = path.join(REPO_ROOT, "dist/index.js");
const DIST_CATALOG = path.join(REPO_ROOT, "dist/catalog/index.js");
const DIST_VECTOR = path.join(REPO_ROOT, "dist/vector/index.js");

if (!fs.existsSync(DIST_NODE) || !fs.existsSync(DIST_INDEX)) {
  console.error("Run pnpm build at the Flair repo root first so dist/ exists.");
  process.exit(1);
}

const flairNode = await import(pathToFileURL(DIST_NODE).href);
const flairIndex = await import(pathToFileURL(DIST_INDEX).href);
const flairCatalog = await import(pathToFileURL(DIST_CATALOG).href);
const flairVector = await import(pathToFileURL(DIST_VECTOR).href);

const { compileShaderToMetal, exportEffect, ffmpegPath, metalToolsAvailable, probeVideo } = flairNode;
const { parseControls, standaloneHtml } = flairIndex;
const { renderVectorEffect, vectorControlIssues, vectorControls } = flairCatalog;
const { svgAnimatedMarkup, svgMotionIssues } = flairVector;

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      positionals.push(token);
      continue;
    }
    const eq = token.indexOf("=");
    if (eq !== -1) {
      flags[token.slice(2, eq)] = token.slice(eq + 1);
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith("--")) {
      flags[key] = next;
      i++;
    } else {
      flags[key] = true;
    }
  }
  return { positionals, flags };
}

function toKebab(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "custom-effect";
}

function evenDim(n) {
  const rounded = Math.max(2, Math.round(n));
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

function runFfmpeg(args) {
  try {
    return execFileSync(ffmpegPath(), ["-v", "error", ...args], {
      encoding: "buffer",
      maxBuffer: 512 * 1024 * 1024,
    });
  } catch (err) {
    const stderr = err.stderr ? err.stderr.toString("utf8").trim() : err.message;
    fail(`ffmpeg failed: ${stderr}`);
  }
}

function splitRgbaFrames(raw, width, height) {
  const frameBytes = width * height * 4;
  const data = [];
  for (let at = 0; at + frameBytes <= raw.length; at += frameBytes) {
    data.push(Buffer.from(raw.subarray(at, at + frameBytes)));
  }
  return { width, height, data };
}

function pickEvenly(frames, count) {
  const n = frames.data.length;
  if (n === 0) fail("No frames were decoded.");
  if (count === 1) return { ...frames, data: [frames.data[0]] };
  const data = Array.from({ length: count }, (_, i) => {
    const idx = Math.min(n - 1, Math.round((i * (n - 1)) / (count - 1)));
    return frames.data[idx];
  });
  return { ...frames, data };
}

function encodePng(rgba, width, height) {
  const stride = width * 4;
  const rows = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    rgba.copy(rows, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const chunk = (type, body) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length, 0);
    head.write(type, 4, "ascii");
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])) >>> 0, 0);
    return Buffer.concat([head, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function fillRgba(width, height, r = 20, g = 20, b = 28, a = 255) {
  const buf = Buffer.alloc(width * height * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
    buf[i + 3] = a;
  }
  return buf;
}

function makeStripBuffer(frames, gap = 6) {
  const { width, height, data } = frames;
  const totalW = data.length * width + Math.max(0, data.length - 1) * gap;
  const out = fillRgba(totalW, height, 20, 20, 28, 255);
  data.forEach((frame, n) => {
    const x0 = n * (width + gap);
    for (let y = 0; y < height; y++) {
      frame.copy(out, (y * totalW + x0) * 4, y * width * 4, (y + 1) * width * 4);
    }
  });
  return { width: totalW, height, rgba: out };
}

function makeContactSheetBuffer(frames, cols = 4, gap = 8) {
  const { width, height, data } = frames;
  const rows = Math.ceil(data.length / cols);
  const totalW = cols * width + Math.max(0, cols - 1) * gap;
  const totalH = rows * height + Math.max(0, rows - 1) * gap;
  const out = fillRgba(totalW, totalH, 20, 20, 28, 255);
  data.forEach((frame, n) => {
    const col = n % cols;
    const row = Math.floor(n / cols);
    const x0 = col * (width + gap);
    const y0 = row * (height + gap);
    for (let y = 0; y < height; y++) {
      frame.copy(out, ((y0 + y) * totalW + x0) * 4, y * width * 4, (y + 1) * width * 4);
    }
  });
  return { width: totalW, height: totalH, rgba: out };
}

function stackRows(topRow, bottomRow, gap = 8) {
  const width = Math.max(topRow.width, bottomRow.width);
  const height = topRow.height + gap + bottomRow.height;
  const out = fillRgba(width, height, 20, 20, 28, 255);
  for (let y = 0; y < topRow.height; y++) {
    topRow.rgba.copy(out, y * width * 4, y * topRow.width * 4, (y + 1) * topRow.width * 4);
  }
  for (let y = 0; y < bottomRow.height; y++) {
    bottomRow.rgba.copy(out, (topRow.height + gap + y) * width * 4, y * bottomRow.width * 4, (y + 1) * bottomRow.width * 4);
  }
  return { width, height, rgba: out };
}

function overChecker(frames, cell = 16) {
  const { width, height } = frames;
  const data = frames.data.map((src) => {
    const out = Buffer.alloc(src.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const bg = ((Math.floor(x / cell) ^ Math.floor(y / cell)) & 1) ? 72 : 48;
        const a = src[i + 3] / 255;
        for (let c = 0; c < 3; c++) out[i + c] = Math.round(src[i + c] * a + bg * (1 - a));
        out[i + 3] = 255;
      }
    }
    return out;
  });
  return { width, height, data };
}

function writeFramesDir(dir, frames) {
  fs.mkdirSync(dir, { recursive: true });
  const pad = Math.max(2, String(frames.data.length).length);
  const files = [];
  frames.data.forEach((rgba, i) => {
    const name = `frame_${String(i + 1).padStart(pad, "0")}.png`;
    const filePath = path.join(dir, name);
    fs.writeFileSync(filePath, encodePng(rgba, frames.width, frames.height));
    files.push(name);
  });
  return files;
}

// Metrics (aligned with evals/src/metrics.ts)
const METRIC_SIDE = 48;

function shrinkFrame(frame, width, height, side = METRIC_SIDE) {
  const out = new Float32Array(side * side * 4);
  const counts = new Float32Array(side * side);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(side - 1, Math.floor((y * side) / height));
    for (let x = 0; x < width; x++) {
      const sx = Math.min(side - 1, Math.floor((x * side) / width));
      const i = (y * width + x) * 4;
      const o = sy * side + sx;
      for (let c = 0; c < 4; c++) out[o * 4 + c] += frame[i + c] / 255;
      counts[o]++;
    }
  }
  for (let o = 0; o < side * side; o++) {
    for (let c = 0; c < 4; c++) out[o * 4 + c] /= Math.max(1, counts[o]);
  }
  return out;
}

function measureContent(frames) {
  if (!frames.data.length) return 0;
  let sum = 0;
  const n = frames.width * frames.height;
  for (const frame of frames.data) {
    const counts = new Map();
    for (let i = 0; i < n; i++) {
      const key = ((frame[i * 4] >> 4) << 12) | ((frame[i * 4 + 1] >> 4) << 8) | ((frame[i * 4 + 2] >> 4) << 4) | (frame[i * 4 + 3] >> 4);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    let commonest = 0;
    for (const c of counts.values()) commonest = Math.max(commonest, c);
    sum += 1 - commonest / n;
  }
  return sum / frames.data.length;
}

function measureMotion(frames) {
  const small = frames.data.map((f) => shrinkFrame(f, frames.width, frames.height));
  if (small.length < 2) return 0;
  let sum = 0;
  for (let i = 1; i < small.length; i++) {
    let diff = 0;
    for (let j = 0; j < small[i].length; j++) diff += Math.abs(small[i - 1][j] - small[i][j]);
    sum += diff / small[i].length;
  }
  return sum / (small.length - 1);
}

function paletteSimilarity(a, b) {
  const hist = (frames) => {
    const bins = new Float64Array(64);
    let total = 0;
    for (const frame of frames.data) {
      for (let i = 0; i < frame.length; i += 4) {
        const alpha = frame[i + 3] / 255;
        const bin = ((frame[i] >> 6) << 4) | ((frame[i + 1] >> 6) << 2) | (frame[i + 2] >> 6);
        bins[bin] += alpha;
        total += alpha;
      }
    }
    if (total > 0) for (let i = 0; i < 64; i++) bins[i] /= total;
    return bins;
  };
  const ha = hist(a);
  const hb = hist(b);
  let sum = 0;
  for (let i = 0; i < 64; i++) sum += Math.min(ha[i], hb[i]);
  return sum;
}

function ssimBlock(a, b, side = METRIC_SIDE) {
  const luma = (f, i) => (0.2126 * f[i * 4] + 0.7152 * f[i * 4 + 1] + 0.0722 * f[i * 4 + 2]) * f[i * 4 + 3];
  const C1 = 0.01 ** 2;
  const C2 = 0.03 ** 2;
  const block = 8;
  let sum = 0;
  let weightSum = 0;
  for (let by = 0; by < side; by += block) {
    for (let bx = 0; bx < side; bx += block) {
      let ma = 0, mb = 0, n = 0;
      for (let y = by; y < by + block; y++) {
        for (let x = bx; x < bx + block; x++) {
          ma += luma(a, y * side + x);
          mb += luma(b, y * side + x);
          n++;
        }
      }
      ma /= n;
      mb /= n;
      let va = 0, vb = 0, cov = 0;
      for (let y = by; y < by + block; y++) {
        for (let x = bx; x < bx + block; x++) {
          const da = luma(a, y * side + x) - ma;
          const db = luma(b, y * side + x) - mb;
          va += da * da;
          vb += db * db;
          cov += da * db;
        }
      }
      va /= n;
      vb /= n;
      cov /= n;
      const w = va + vb + C2;
      sum += w * (((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2)));
      weightSum += w;
    }
  }
  return sum / weightSum;
}

function structureSimilarity(a, b) {
  const n = Math.min(a.data.length, b.data.length);
  if (!n) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const ia = Math.round((i * (a.data.length - 1)) / Math.max(1, n - 1));
    const ib = Math.round((i * (b.data.length - 1)) / Math.max(1, n - 1));
    sum += ssimBlock(shrinkFrame(a.data[ia], a.width, a.height), shrinkFrame(b.data[ib], b.width, b.height));
  }
  return Math.max(0, Math.min(1, sum / n));
}

function motionSimilarity(a, b) {
  const ma = measureMotion(a);
  const mb = measureMotion(b);
  const top = Math.max(ma, mb);
  return top < 0.002 ? 1 : 1 - Math.abs(ma - mb) / top;
}

function computeMetrics(candidate, reference) {
  const content = measureContent(candidate);
  const candMotion = measureMotion(candidate);
  const refMotion = measureMotion(reference);
  const palette = paletteSimilarity(candidate, reference);
  const structure = structureSimilarity(candidate, reference);
  const motionSim = motionSimilarity(candidate, reference);
  const score = 0.4 * palette + 0.35 * structure + 0.25 * motionSim;
  return { content, candidateMotion: candMotion, referenceMotion: refMotion, palette, structure, motionSim, score };
}

function decodePngFiles(files, width, height) {
  const data = [];
  for (const file of files) {
    const raw = runFfmpeg(["-i", file, "-frames:v", "1", "-vf", `scale=${width}:${height}:flags=area`, "-f", "rawvideo", "-pix_fmt", "rgba", "-"]);
    data.push(...splitRgbaFrames(raw, width, height).data);
  }
  return { width, height, data };
}

function staticShaderIssues(source) {
  const issues = [];
  const builtins = new Set([
    "iResolution", "iTime", "iTimeDelta", "iFrame",
    "iPointer", "iMouse", "iClicks", "iTrail",
    "iAudio", "iSpectrum", "iBeat", "iScroll",
  ]);
  const lines = source.split("\n");
  let inBlockComment = false;
  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    let line = rawLine;
    if (inBlockComment) {
      const endIdx = line.indexOf("*/");
      if (endIdx === -1) return;
      line = line.slice(endIdx + 2);
      inBlockComment = false;
    }
    line = line.replace(/\/\*[\s\S]*?\*\//g, "");
    const openBlock = line.indexOf("/*");
    if (openBlock !== -1) {
      line = line.slice(0, openBlock);
      inBlockComment = true;
    }
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("//")) return;
    if (/^\s*#\s*version\b/.test(trimmed)) issues.push(`line ${lineNo}: remove #version (Flair's wrapper adds it).`);
    if (/^\s*precision\s+(highp|mediump|lowp)\s+float\b/.test(trimmed)) issues.push(`line ${lineNo}: remove precision qualifier (Flair's wrapper adds it).`);
    if (/\bvoid\s+main\s*\(/.test(trimmed)) issues.push(`line ${lineNo}: define mainImage(out vec4 fragColor, in vec2 fragCoord), not main().`);
    if (/^\s*out\s+vec4\b/.test(trimmed)) issues.push(`line ${lineNo}: remove out vec4 declaration (Flair's wrapper declares fragColor).`);
    const u = /^\s*uniform\s+\w+\s+([A-Za-z_]\w*)(?:\s*\[\s*\d+\s*\])?\s*;(.*)$/.exec(line);
    if (u) {
      const [, name, rest] = u;
      if (builtins.has(name)) issues.push(`line ${lineNo}: never redeclare built-in uniform ${name}.`);
      else if (!/\/\/\s*@control\b/.test(rest)) issues.push(`line ${lineNo}: uniform "${name}" must carry a // @control comment on the same line.`);
    }
  });
  return issues;
}

async function cmdOverview(pos, flags) {
  const video = pos[0];
  if (!video) fail("Usage: overview <video> --out <dir> [--frames 16] [--cols 4] [--width 320]");
  const videoPath = path.resolve(video);
  if (!fs.existsSync(videoPath)) fail(`Video file not found: ${videoPath}`);
  if (!flags.out || typeof flags.out !== "string") fail("--out <dir> is required.");

  const outDir = path.resolve(flags.out);
  const count = Math.max(2, parseInt(String(flags.frames ?? "16"), 10));
  const cols = Math.max(1, parseInt(String(flags.cols ?? "4"), 10));
  const outW = evenDim(parseInt(String(flags.width ?? "320"), 10));

  const probe = await probeVideo(videoPath);
  const srcW = probe.width || 1280;
  const srcH = probe.height || 720;
  const duration = probe.duration && probe.duration > 0 ? probe.duration : 1;
  const outH = evenDim((outW * srcH) / srcW);

  const sampleFps = Math.max(count * 2, 24) / duration;
  const raw = runFfmpeg([
    "-i", videoPath,
    "-vf", `fps=${sampleFps.toFixed(4)},scale=${outW}:${outH}:flags=area`,
    "-f", "rawvideo", "-pix_fmt", "rgba", "-",
  ]);
  const all = splitRgbaFrames(raw, outW, outH);
  const picked = pickEvenly(all, count);
  const files = writeFramesDir(outDir, picked);

  const stripBuf = makeStripBuffer(picked, 6);
  fs.writeFileSync(path.join(outDir, "strip.png"), encodePng(stripBuf.rgba, stripBuf.width, stripBuf.height));

  const sheetBuf = makeContactSheetBuffer(picked, cols, 8);
  fs.writeFileSync(path.join(outDir, "contact-sheet.png"), encodePng(sheetBuf.rgba, sheetBuf.width, sheetBuf.height));

  const timestamps = Array.from({ length: count }, (_, i) => Number(((i * duration) / Math.max(1, count - 1)).toFixed(3)));
  const manifest = { video: videoPath, probe, frames: count, width: outW, height: outH, timestamps, files };
  fs.writeFileSync(path.join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

  console.log(`Overview: ${srcW}x${srcH}, ${duration.toFixed(2)}s → ${count} frames (${outW}x${outH}) in ${outDir}`);
  console.log(`  • contact-sheet.png (${cols} cols), strip.png, manifest.json`);
}

async function cmdExtract(pos, flags) {
  const video = pos[0];
  if (!video) fail("Usage: extract <video> --out <dir> --start <sec> --end <sec> [--frames 6] [--crop w:h:x:y] [--width 420]");
  const videoPath = path.resolve(video);
  if (!fs.existsSync(videoPath)) fail(`Video file not found: ${videoPath}`);
  if (!flags.out || typeof flags.out !== "string") fail("--out <dir> is required.");
  if (flags.start === undefined || flags.end === undefined) fail("--start <sec> and --end <sec> are required.");

  const start = Number(flags.start);
  const end = Number(flags.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= end) {
    fail(`Invalid window: start=${flags.start}, end=${flags.end} (need 0 <= start < end).`);
  }

  const probe = await probeVideo(videoPath);
  const srcW = probe.width || 1280;
  const srcH = probe.height || 720;
  const duration = probe.duration && probe.duration > 0 ? probe.duration : end;
  if (end > duration + 0.5) {
    fail(`Window end ${end}s exceeds video duration ${duration.toFixed(2)}s.`);
  }

  let cropSpec;
  let cropW = srcW;
  let cropH = srcH;
  if (flags.crop) {
    if (typeof flags.crop !== "string") fail("--crop takes w:h:x:y.");
    const parts = flags.crop.split(":").map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
      fail(`--crop must be w:h:x:y numbers, got "${flags.crop}".`);
    }
    const [cw, ch, cx, cy] = parts;
    if (cw <= 0 || ch <= 0 || cx < 0 || cy < 0 || cx + cw > srcW || cy + ch > srcH) {
      fail(`Crop ${cw}x${ch}+${cx}+${cy} is out of bounds for ${srcW}x${srcH}.`);
    }
    cropW = cw;
    cropH = ch;
    cropSpec = { w: cw, h: ch, x: cx, y: cy };
  }

  const outDir = path.resolve(flags.out);
  const count = Math.max(1, parseInt(String(flags.frames ?? "6"), 10));
  const outW = evenDim(parseInt(String(flags.width ?? "420"), 10));
  const outH = evenDim((outW * cropH) / cropW);
  const winDuration = end - start;

  const filters = [];
  if (cropSpec) filters.push(`crop=${cropSpec.w}:${cropSpec.h}:${cropSpec.x}:${cropSpec.y}`);
  if (winDuration > 8) filters.push(`fps=${(Math.max(count * 2, 24) / winDuration).toFixed(4)}`);
  filters.push(`scale=${outW}:${outH}:flags=area`);

  const raw = runFfmpeg([
    "-ss", String(start),
    "-to", String(end),
    "-i", videoPath,
    "-vf", filters.join(","),
    "-f", "rawvideo", "-pix_fmt", "rgba", "-",
  ]);
  const all = splitRgbaFrames(raw, outW, outH);
  const picked = pickEvenly(all, count);
  const files = writeFramesDir(outDir, picked);

  const stripBuf = makeStripBuffer(picked, 6);
  fs.writeFileSync(path.join(outDir, "strip.png"), encodePng(stripBuf.rgba, stripBuf.width, stripBuf.height));

  const timestamps = Array.from({ length: count }, (_, i) =>
    Number((start + (i * winDuration) / Math.max(1, count - 1)).toFixed(3)),
  );
  const manifest = {
    video: videoPath,
    start,
    end,
    duration: Number(winDuration.toFixed(3)),
    crop: cropSpec ?? null,
    frames: count,
    width: outW,
    height: outH,
    timestamps,
    files,
  };
  fs.writeFileSync(path.join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

  console.log(`Extracted ${count} frames (${outW}x${outH}) from ${start}s–${end}s${cropSpec ? ` crop ${flags.crop}` : ""} into ${outDir}`);
}

function parseVectorEffectFile(filePath, text) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".svg") return { motion: { svg: text, animate: [] }, hold: undefined };
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    fail(`${path.basename(filePath)} is not valid JSON: ${err.message}`);
  }
  const motion = parsed && typeof parsed === "object" && parsed.motion ? parsed.motion : parsed;
  if (!motion || typeof motion !== "object" || typeof motion.svg !== "string") {
    fail(`${path.basename(filePath)} must hold { "svg": "<svg …>", "animate": [...] } or { "motion": { ... } }.`);
  }
  return { motion, hold: typeof parsed.hold === "number" ? parsed.hold : undefined, meta: parsed };
}

async function cmdCheck(pos, flags) {
  const effectFile = pos[0];
  if (!effectFile) fail("Usage: check <effectFile> [--id <kebab-id>]");
  const fullPath = path.resolve(effectFile);
  if (!fs.existsSync(fullPath)) fail(`Effect file not found: ${fullPath}`);

  const ext = path.extname(fullPath).toLowerCase();
  const id = toKebab(typeof flags.id === "string" ? flags.id : path.basename(fullPath, ext));
  const text = fs.readFileSync(fullPath, "utf8");

  if (ext === ".svg" || ext === ".json") {
    const { motion } = parseVectorEffectFile(fullPath, text);
    const controls = vectorControls(motion);
    const filled = renderVectorEffect({ motion }, {});
    const undeclared = [...new Set([...JSON.stringify(filled).matchAll(/\{\{\s*([A-Za-z_]\w*)\s*\}\}/g)].map((m) => m[1]))];
    const issues = [
      ...vectorControlIssues(motion),
      ...undeclared.map((name) => `{{${name}}} is never declared`),
      ...svgMotionIssues(filled),
    ];
    console.log(`Vector controls in ${path.basename(fullPath)} (${controls.length}):`);
    for (const c of controls) {
      console.log(`  • ${c.name} (${c.color ? "color" : c.type}): "${c.label}" | default=${JSON.stringify(c.default)}`);
    }
    if (issues.length) {
      console.error(`\nIssues (${issues.length}):\n${issues.map((i) => `  • ${i}`).join("\n")}`);
      process.exit(1);
    }
    console.log("✅ Vector check passed.");
    return;
  }

  const staticIssues = staticShaderIssues(text);
  const controls = parseControls(text);
  console.log(`Shader controls in ${path.basename(fullPath)} (${controls.length}):`);
  for (const c of controls) {
    const defVal = Array.isArray(c.default) ? `[${c.default.join(", ")}]` : String(c.default);
    console.log(`  • ${c.name} (${c.type}): "${c.label}" | default=${defVal} | range=[${c.min}, ${c.max}] (line ${c.line})`);
  }
  if (staticIssues.length) {
    console.error(`\nStatic shader issues (${staticIssues.length}):\n${staticIssues.map((i) => `  • ${i}`).join("\n")}`);
    process.exit(1);
  }

  const tools = metalToolsAvailable();
  if (!tools.ok) {
    console.log(`⚠️ Metal toolchain unavailable (${tools.message}); skipped Metal check.`);
    return;
  }
  const metal = compileShaderToMetal(text, { id, controls, verify: true });
  if (!metal.ok) {
    console.error(`\nMetal compilation failed for "${id}":`);
    for (const err of metal.errors ?? []) {
      console.error(`  • line ${err.line}: ${err.message}`);
    }
    process.exit(1);
  }
  console.log(`✅ Metal check passed (${metal.functionName}, phase ${metal.phase}, ${metal.layout.byteLength}B uniforms, xcrun verified).`);
}

function parseValuesFlag(raw) {
  if (!raw || raw === true) return {};
  try {
    const maybeFile = path.resolve(String(raw));
    if (fs.existsSync(maybeFile) && fs.statSync(maybeFile).isFile()) {
      return JSON.parse(fs.readFileSync(maybeFile, "utf8"));
    }
    return JSON.parse(String(raw));
  } catch (err) {
    fail(`Could not parse --values: ${err.message}`);
  }
}

async function cmdCompare(pos, flags) {
  const effectFile = pos[0];
  if (!effectFile) fail("Usage: compare <effectFile> --ref <refDir> --out <outDir> [options]");
  const fullPath = path.resolve(effectFile);
  if (!fs.existsSync(fullPath)) fail(`Effect file not found: ${fullPath}`);
  if (!flags.ref || typeof flags.ref !== "string") fail("--ref <refDir> is required.");
  if (!flags.out || typeof flags.out !== "string") fail("--out <outDir> is required.");

  const refDir = path.resolve(flags.ref);
  const manifestPath = path.join(refDir, "manifest.json");
  if (!fs.existsSync(manifestPath)) fail(`Reference manifest not found: ${manifestPath}`);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

  const refFiles = (manifest.files ?? fs.readdirSync(refDir).filter((f) => /^frame_\d+\.png$/.test(f)).sort())
    .map((f) => path.join(refDir, f));
  if (!refFiles.length) fail(`No reference frames found in ${refDir}`);
  const refFrames = decodePngFiles(refFiles, manifest.width, manifest.height);
  const count = refFrames.data.length;

  const outDir = path.resolve(flags.out);
  fs.mkdirSync(outDir, { recursive: true });

  const ext = path.extname(fullPath).toLowerCase();
  const id = toKebab(typeof flags.id === "string" ? flags.id : path.basename(fullPath, ext));
  const text = fs.readFileSync(fullPath, "utf8");
  const values = parseValuesFlag(flags.values);

  let def;
  let controls = [];
  if (ext === ".svg" || ext === ".json") {
    const { motion, hold } = parseVectorEffectFile(fullPath, text);
    def = {
      kind: "vector",
      id,
      name: id,
      category: "ui",
      description: "Video reference draft.",
      tags: [],
      motion,
      ...(hold !== undefined ? { hold } : {}),
    };
  } else {
    controls = parseControls(text);
    const hasAlpha = Boolean(flags.transparent || flags.checker || flags.backdrop || /uBackgroundAlpha/.test(text));
    def = {
      kind: "shader",
      id,
      name: id,
      category: hasAlpha ? "overlay" : "gradient",
      description: "Video reference draft.",
      tags: [],
      transparent: hasAlpha,
      source: text,
    };
  }

  let subject;
  if (flags["subject-text"] && typeof flags["subject-text"] === "string") {
    subject = { text: flags["subject-text"] };
  } else if (flags["subject-image"] && typeof flags["subject-image"] === "string") {
    subject = { image: path.resolve(flags["subject-image"]) };
  } else if (flags["subject-svg"] && typeof flags["subject-svg"] === "string") {
    const rawSvg = flags["subject-svg"];
    subject = { svg: rawSvg.trim().startsWith("<") ? rawSvg : path.resolve(rawSvg) };
  }

  const backdrop = flags.backdrop && typeof flags.backdrop === "string" ? path.resolve(flags.backdrop) : undefined;
  const useChecker = Boolean(flags.checker) && !backdrop;
  const background = typeof flags.background === "string" ? flags.background : undefined;
  const software = Boolean(flags.software);

  const tmpFramesDir = path.join(outDir, "_raw");
  fs.rmSync(tmpFramesDir, { recursive: true, force: true });
  fs.mkdirSync(tmpFramesDir, { recursive: true });

  async function exportWithRetry(effectDef, opts) {
    try {
      return await exportEffect(effectDef, { ...opts, stallTimeoutMs: 12_000 });
    } catch {
      try {
        return await exportEffect(effectDef, { ...opts, stallTimeoutMs: 15_000 });
      } catch {
        return await exportEffect(effectDef, { ...opts, software: true, stallTimeoutMs: 20_000 });
      }
    }
  }

  const renderScale = Math.min(refFrames.width, refFrames.height) < 160 ? Math.ceil(160 / Math.min(refFrames.width, refFrames.height)) : 1;
  const renderW = refFrames.width * renderScale;
  const renderH = refFrames.height * renderScale;

  let renderedFrames;
  if (flags.progress !== undefined && flags.progress !== false) {
    let p0 = 0;
    let p1 = 1;
    if (typeof flags.progress === "string" && flags.progress.includes(",")) {
      const parts = flags.progress.split(",").map(Number);
      if (parts.length !== 2 || parts.some((n) => !Number.isFinite(n))) fail(`--progress takes p0,p1, got "${flags.progress}".`);
      [p0, p1] = parts;
    }
    const stillControl = controls.some((c) => c.name === "uAnimate") ? { uAnimate: false } : {};
    const stepFiles = [];
    for (let i = 0; i < count; i++) {
      const p = count === 1 ? p1 : p0 + ((p1 - p0) * i) / (count - 1);
      const stepOut = path.join(tmpFramesDir, `step_${String(i + 1).padStart(2, "0")}.png`);
      await exportWithRetry(def, {
        outputPath: stepOut,
        subject,
        values: { ...stillControl, ...values, uProgress: p },
        width: renderW,
        height: renderH,
        fps: 1,
        duration: 1,
        ...(useChecker ? { alpha: true } : {}),
        ...(background ? { background } : {}),
        ...(backdrop ? { backdrop } : {}),
        software,
        ignoreUnknownControls: true,
      });
      stepFiles.push(stepOut);
    }
    renderedFrames = decodePngFiles(stepFiles, refFrames.width, refFrames.height);
  } else {
    const seconds = Number(flags.duration ?? manifest.duration ?? 2);
    if (!Number.isFinite(seconds) || seconds <= 0) fail(`--duration must be > 0, got "${flags.duration}".`);
    await exportWithRetry(def, {
      outputPath: path.join(tmpFramesDir, "f_%03d.png"),
      subject,
      values,
      width: renderW,
      height: renderH,
      fps: count / seconds,
      duration: seconds,
      ...(useChecker ? { alpha: true } : {}),
      ...(background ? { background } : {}),
      ...(backdrop ? { backdrop } : {}),
      software,
      ignoreUnknownControls: true,
    });
    const produced = fs.readdirSync(tmpFramesDir).filter((f) => f.endsWith(".png")).sort().map((f) => path.join(tmpFramesDir, f));
    if (!produced.length) fail("exportEffect wrote no frames.");
    renderedFrames = decodePngFiles(produced.slice(0, count), refFrames.width, refFrames.height);
  }
  fs.rmSync(tmpFramesDir, { recursive: true, force: true });

  const candidateFrames = useChecker ? overChecker(renderedFrames) : renderedFrames;
  writeFramesDir(outDir, candidateFrames);

  const candStrip = makeStripBuffer(candidateFrames, 6);
  fs.writeFileSync(path.join(outDir, "candidate-strip.png"), encodePng(candStrip.rgba, candStrip.width, candStrip.height));

  const refStrip = makeStripBuffer(refFrames, 6);
  const compBuf = stackRows(refStrip, candStrip, 8);
  fs.writeFileSync(path.join(outDir, "comparison.png"), encodePng(compBuf.rgba, compBuf.width, compBuf.height));

  if (flags.html && typeof flags.html === "string") {
    const htmlPath = path.resolve(flags.html);
    fs.mkdirSync(path.dirname(htmlPath), { recursive: true });
    if (def.kind === "shader") {
      fs.writeFileSync(htmlPath, standaloneHtml(id, text, values), "utf8");
    } else {
      const filled = renderVectorEffect(def, values);
      fs.writeFileSync(htmlPath, svgAnimatedMarkup(filled, def.hold ? { hold: def.hold } : {}), "utf8");
    }
  }

  const metrics = computeMetrics(candidateFrames, refFrames);
  fs.writeFileSync(path.join(outDir, "metrics.json"), `${JSON.stringify(metrics, null, 2)}\n`);

  console.log(`Compared ${id} (${count} frames at ${refFrames.width}x${refFrames.height}):`);
  console.log(`  • comparison.png: ${path.join(outDir, "comparison.png")}`);
  console.log(
    `  • metrics: score=${(metrics.score * 100).toFixed(1)}% (palette=${(metrics.palette * 100).toFixed(1)}%, structure=${(metrics.structure * 100).toFixed(1)}%, motion=${(metrics.motionSim * 100).toFixed(1)}%), content=${(metrics.content * 100).toFixed(1)}%`,
  );
  if (metrics.content < 0.005) {
    console.warn("⚠️ Candidate appears nearly blank (content < 0.5%). Inspect shader alpha/coordinates.");
  }
}

const { positionals, flags } = parseArgs(process.argv.slice(2));
const cmd = positionals[0];
const rest = positionals.slice(1);

switch (cmd) {
  case "overview":
    await cmdOverview(rest, flags);
    break;
  case "extract":
    await cmdExtract(rest, flags);
    break;
  case "check":
    await cmdCheck(rest, flags);
    break;
  case "compare":
    await cmdCompare(rest, flags);
    break;
  default:
    fail('Unknown command. Use "overview", "extract", "check", or "compare".');
}
