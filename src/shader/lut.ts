/**
 * Colour lookup tables from `.cube` files (Adobe's format, as DaVinci
 * Resolve, Premiere, Final Cut and most LUT packs write it), turned into the
 * LUT image the catalog's `image-lut-grade` effect reads: n³ colours laid
 * out as n × n tiles, blue picking the tile, red across it and green down.
 * Browser-safe and dependency-free: the image comes back as raw RGB or as a
 * PNG `data:` URL for an image control.
 *
 * @packageDocumentation
 */

import { crc32 } from "../export/zip.js";

/** A `.cube` file, read: its lattice and the input range it expects. */
export interface CubeLut {
  /** The file's `TITLE`, if it has one. */
  title?: string;
  /** 3 for a 3D LUT (`LUT_3D_SIZE`), 1 for a 1D LUT (`LUT_1D_SIZE`, a curve per channel). */
  dimensions: 1 | 3;
  /** Lattice points along each axis (3D) or entries in each curve (1D). */
  size: number;
  /** The input values the first lattice point stands for (`DOMAIN_MIN`, default 0 0 0). */
  domainMin: [number, number, number];
  /** The input values the last lattice point stands for (`DOMAIN_MAX`, default 1 1 1). */
  domainMax: [number, number, number];
  /** Output RGB triples: `size³` of them for 3D (red fastest, then green, then blue), `size` for 1D. */
  table: Float32Array;
  /** Keywords the reader did not use and skipped, by line (`LUT_IN_VIDEO_RANGE` and the like). */
  skipped: string[];
}

/** The largest 3D lattice the reader takes; bigger LUTs are rare and too big to upload as one image. */
export const MAX_CUBE_3D_SIZE = 256;
/** The largest lattice a LUT image holds; `cubeLutImage` resamples bigger (and 1D) LUTs to fit. */
export const MAX_LUT_IMAGE_SIZE = 65;

/**
 * Reads a `.cube` file's text. Throws an `Error` naming the line and what
 * was wrong ("line 12: expected three numbers (red green blue), found 2")
 * for anything it cannot use: no size, a size out of range, both a 1D and a
 * 3D size (a shaper LUT), a malformed row, or the wrong number of rows.
 */
export function parseCubeLut(text: string): CubeLut {
  let title: string | undefined;
  let size3 = 0;
  let size1 = 0;
  let domainMin: [number, number, number] = [0, 0, 0];
  let domainMax: [number, number, number] = [1, 1, 1];
  const skipped: string[] = [];
  const rows: number[] = [];
  let firstRowLine = 0;
  const lines = text.replace(/^﻿/, "").split(/\r\n|\r|\n/);
  const triple = (parts: string[], line: number, what: string): [number, number, number] => {
    const nums = parts.map(Number);
    if (nums.length !== 3 || nums.some((n) => !Number.isFinite(n))) throw new Error(`line ${line}: ${what} takes three numbers (red green blue), not "${parts.join(" ")}".`);
    return nums as [number, number, number];
  };
  const sizeOf = (parts: string[], line: number, keyword: string, max: number): number => {
    const n = Number(parts[0]);
    if (parts.length !== 1 || !Number.isInteger(n) || n < 2 || n > max) throw new Error(`line ${line}: ${keyword} takes a whole number from 2 to ${max}, not "${parts.join(" ")}".`);
    return n;
  };

  lines.forEach((raw, index) => {
    const line = index + 1;
    const content = raw.replace(/#.*$/, "").trim();
    if (!content) return;
    if (/^[-+.\d]/.test(content)) {
      if (!size3 && !size1) throw new Error(`line ${line}: a colour row comes before the LUT's size; a .cube file says LUT_3D_SIZE (or LUT_1D_SIZE) first.`);
      const parts = content.split(/\s+/);
      const nums = parts.map(Number);
      if (nums.length !== 3 || nums.some((n) => !Number.isFinite(n))) throw new Error(`line ${line}: expected three numbers (red green blue), found "${content}".`);
      if (!rows.length) firstRowLine = line;
      rows.push(nums[0]!, nums[1]!, nums[2]!);
      return;
    }
    if (rows.length) throw new Error(`line ${line}: "${content.split(/\s+/)[0]}" comes after the colour rows began (line ${firstRowLine}); keywords go before them.`);
    const match = /^(\S+)\s*(.*)$/.exec(content)!;
    const keyword = match[1]!.toUpperCase();
    const rest = match[2]!.trim();
    const parts = rest ? rest.split(/\s+/) : [];
    switch (keyword) {
      case "TITLE":
        title = rest.replace(/^"(.*)"$/, "$1");
        break;
      case "LUT_3D_SIZE":
        size3 = sizeOf(parts, line, keyword, MAX_CUBE_3D_SIZE);
        break;
      case "LUT_1D_SIZE":
        size1 = sizeOf(parts, line, keyword, 65536);
        break;
      case "DOMAIN_MIN":
        domainMin = triple(parts, line, keyword);
        break;
      case "DOMAIN_MAX":
        domainMax = triple(parts, line, keyword);
        break;
      case "LUT_1D_INPUT_RANGE":
      case "LUT_3D_INPUT_RANGE": {
        const nums = parts.map(Number);
        if (nums.length !== 2 || nums.some((n) => !Number.isFinite(n))) throw new Error(`line ${line}: ${keyword} takes two numbers (min max), not "${rest}".`);
        domainMin = [nums[0]!, nums[0]!, nums[0]!];
        domainMax = [nums[1]!, nums[1]!, nums[1]!];
        break;
      }
      default:
        if (!/^[A-Z][A-Z0-9_]*$/.test(match[1]!)) throw new Error(`line ${line}: "${content}" is neither a keyword (like LUT_3D_SIZE) nor a row of three numbers.`);
        skipped.push(`line ${line}: ${keyword}`);
    }
  });

  if (size3 && size1) throw new Error(`This .cube has both LUT_1D_SIZE and LUT_3D_SIZE (a shaper LUT); Flair reads one or the other. Export it from your grading app as a plain 3D LUT.`);
  if (!size3 && !size1) throw new Error(`This is not a .cube LUT: it has no LUT_3D_SIZE or LUT_1D_SIZE line.`);
  for (let c = 0; c < 3; c++) {
    if (!(domainMax[c]! > domainMin[c]!)) throw new Error(`DOMAIN_MAX (${domainMax.join(" ")}) must be above DOMAIN_MIN (${domainMin.join(" ")}) in every channel.`);
  }
  const dimensions = size3 ? 3 : 1;
  const size = size3 || size1;
  const expected = dimensions === 3 ? size ** 3 : size;
  const found = rows.length / 3;
  if (found !== expected) {
    const what = dimensions === 3 ? `LUT_3D_SIZE ${size} needs ${size}³ = ${expected} colour rows` : `LUT_1D_SIZE ${size} needs ${expected} colour rows`;
    throw new Error(`${what}, but the file has ${found}${found < expected ? "; it may be cut short" : ""}.`);
  }
  return { ...(title !== undefined ? { title } : {}), dimensions, size, domainMin, domainMax, table: Float32Array.from(rows), skipped };
}

/** The LUT's output for an input colour (each channel 0–1 as an image holds it), interpolated between lattice points. */
export function applyCubeLut(lut: CubeLut, rgb: readonly [number, number, number]): [number, number, number] {
  const n = lut.size;
  const t = lut.table;
  // Where the colour falls on the lattice, 0 to n - 1 on each axis, after the domain.
  const at = [0, 1, 2].map((c) => {
    const v = (rgb[c]! - lut.domainMin[c]!) / (lut.domainMax[c]! - lut.domainMin[c]!);
    return Math.min(Math.max(v, 0), 1) * (n - 1);
  }) as [number, number, number];
  if (lut.dimensions === 1) {
    return [0, 1, 2].map((c) => {
      const i = Math.min(Math.floor(at[c]!), n - 2);
      const f = at[c]! - i;
      return t[i * 3 + c]! * (1 - f) + t[(i + 1) * 3 + c]! * f;
    }) as [number, number, number];
  }
  const i = at.map((v) => Math.min(Math.floor(v), n - 2));
  const f = at.map((v, k) => v - i[k]!);
  const out: [number, number, number] = [0, 0, 0];
  for (let corner = 0; corner < 8; corner++) {
    const dr = corner & 1;
    const dg = (corner >> 1) & 1;
    const db = (corner >> 2) & 1;
    const w = (dr ? f[0]! : 1 - f[0]!) * (dg ? f[1]! : 1 - f[1]!) * (db ? f[2]! : 1 - f[2]!);
    if (w === 0) continue;
    const index = ((i[0]! + dr) + (i[1]! + dg) * n + (i[2]! + db) * n * n) * 3;
    out[0] += t[index]! * w;
    out[1] += t[index + 1]! * w;
    out[2] += t[index + 2]! * w;
  }
  return out;
}

/** A LUT image: 8-bit RGB rows from the top, `size` tiles' worth laid out as `image-lut-grade` reads them. */
export interface LutImage {
  width: number;
  height: number;
  /** The lattice the image holds (n): n³ colours. */
  size: number;
  /** Tiles across; each tile is n × n. */
  across: number;
  /** `width × height × 3` bytes, rows from the top. */
  rgb: Uint8Array;
  /** Whether the LUT was resampled to fit (a 1D LUT, another domain, or a lattice over 65), not copied point for point. */
  resampled: boolean;
}

/**
 * A `.cube` LUT (or its text) as a LUT image for `image-lut-grade`'s
 * `uLut` (with `uLutLayout` 0, tiles). A 3D LUT up to 65 points with the
 * usual 0–1 domain keeps its lattice exactly; a bigger one, a 1D LUT or one
 * over another domain is resampled to `size` points (default 33 for 1D, else
 * the LUT's own, capped at 65; and 65 for the few prime sizes too long to lay
 * out in 2048 pixels). Outputs are clamped to 0–1 and rounded to
 * 8 bits, which is finer than the 8-bit pictures they grade.
 */
export function cubeLutImage(lut: CubeLut | string, options: { size?: number } = {}): LutImage {
  const cube = typeof lut === "string" ? parseCubeLut(lut) : lut;
  let n = options.size ?? (cube.dimensions === 1 ? 33 : Math.min(cube.size, MAX_LUT_IMAGE_SIZE));
  // A prime lattice above 45 only lays out as an n × n² strip, longer than 2048 (all WebGL2 promises): resample it.
  if (options.size === undefined && n * Math.max(tilesAcross(n), n / tilesAcross(n)) > 2048) n = MAX_LUT_IMAGE_SIZE;
  if (!Number.isInteger(n) || n < 2 || n > MAX_LUT_IMAGE_SIZE) throw new Error(`A LUT image's size is a whole number from 2 to ${MAX_LUT_IMAGE_SIZE}, not ${n}.`);
  const across = tilesAcross(n);
  const width = n * across;
  const height = n * (n / across);
  const rgb = new Uint8Array(width * height * 3);
  const exact = cube.dimensions === 3 && cube.size === n && cube.domainMin.every((v) => v === 0) && cube.domainMax.every((v) => v === 1);
  const byte = (v: number) => Math.round(Math.min(Math.max(v, 0), 1) * 255);
  for (let b = 0; b < n; b++) {
    const x0 = (b % across) * n;
    const y0 = Math.floor(b / across) * n;
    for (let g = 0; g < n; g++) {
      for (let r = 0; r < n; r++) {
        let colour: [number, number, number];
        if (exact) {
          const i = (r + g * n + b * n * n) * 3;
          colour = [cube.table[i]!, cube.table[i + 1]!, cube.table[i + 2]!];
        } else {
          // The colour this lattice point stands for in the picture (0–1), as the LUT grades it over its own domain.
          colour = applyCubeLut(cube, [r / (n - 1), g / (n - 1), b / (n - 1)]);
        }
        const o = ((y0 + g) * width + x0 + r) * 3;
        rgb[o] = byte(colour[0]);
        rgb[o + 1] = byte(colour[1]);
        rgb[o + 2] = byte(colour[2]);
      }
    }
  }
  return { width, height, size: n, across, rgb, resampled: !exact };
}

/**
 * A `.cube` LUT (or its text) as a PNG `data:` URL, ready for
 * `image-lut-grade`'s `uLut` control (leave `uLutLayout` at 0). See
 * {@link cubeLutImage} for how it is laid out and resampled.
 */
export function cubeLutDataUrl(lut: CubeLut | string, options: { size?: number } = {}): string {
  return lutImageDataUrl(cubeLutImage(lut, options));
}

/** A LUT image (from {@link cubeLutImage}) as a PNG `data:` URL. */
export function lutImageDataUrl(image: LutImage): string {
  return `data:image/png;base64,${base64(encodeRgbPng(image.rgb, image.width, image.height))}`;
}

/** Tiles across for an n-point lattice: a divisor of n, so the image holds exactly n³ colours, keeping it near square. */
function tilesAcross(n: number): number {
  let best = 1;
  for (let d = 1; d <= n; d++) {
    if (n % d) continue;
    if (Math.abs(n * d - n * (n / d)) < Math.abs(n * best - n * (n / best))) best = d;
  }
  return best;
}

/** 8-bit RGB as a PNG (no filtering, deflate's stored blocks): exact, and small enough for a LUT. */
function encodeRgbPng(rgb: Uint8Array, width: number, height: number): Uint8Array {
  const row = width * 3;
  const raw = new Uint8Array((row + 1) * height);
  for (let y = 0; y < height; y++) raw.set(rgb.subarray(y * row, (y + 1) * row), y * (row + 1) + 1);
  const ihdr = new Uint8Array(13);
  const header = new DataView(ihdr.buffer);
  header.setUint32(0, width);
  header.setUint32(4, height);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return concat([
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlibStored(raw)),
    chunk("IEND", new Uint8Array(0)),
  ]);
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** A zlib stream of deflate's stored (uncompressed) blocks, with its Adler-32. */
function zlibStored(data: Uint8Array): Uint8Array {
  const blocks = Math.max(1, Math.ceil(data.length / 65535));
  const out = new Uint8Array(2 + data.length + blocks * 5 + 4);
  out[0] = 0x78;
  out[1] = 0x01;
  let o = 2;
  for (let i = 0; i < blocks; i++) {
    const start = i * 65535;
    const len = Math.min(65535, data.length - start);
    out[o] = i === blocks - 1 ? 1 : 0;
    out[o + 1] = len & 0xff;
    out[o + 2] = len >> 8;
    out[o + 3] = ~len & 0xff;
    out[o + 4] = (~len >> 8) & 0xff;
    out.set(data.subarray(start, start + len), o + 5);
    o += 5 + len;
  }
  let a = 1;
  let b = 0;
  for (let i = 0; i < data.length; i++) {
    a = (a + data[i]!) % 65521;
    b = (b + a) % 65521;
  }
  new DataView(out.buffer).setUint32(o, ((b << 16) | a) >>> 0);
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
