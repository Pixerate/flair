import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { applyCubeLut, cubeLutDataUrl, cubeLutImage, parseCubeLut } from "./lut.js";

/** An n-point 3D LUT's text from a function of the input colour. */
function cube(n: number, f: (r: number, g: number, b: number) => [number, number, number], head = ""): string {
  const rows: string[] = [];
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) rows.push(f(r / (n - 1), g / (n - 1), b / (n - 1)).join(" "));
  return `${head}LUT_3D_SIZE ${n}\n${rows.join("\n")}\n`;
}
const identity = (r: number, g: number, b: number): [number, number, number] => [r, g, b];

/** A PNG's 8-bit RGB pixels, rows from the top (no filtering, as lutImageDataUrl writes). */
function decodePng(url: string): { width: number; height: number; rgb: Uint8Array } {
  const bytes = Buffer.from(url.replace(/^data:image\/png;base64,/, ""), "base64");
  expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  let o = 8;
  let width = 0;
  let height = 0;
  const idat: Buffer[] = [];
  while (o < bytes.length) {
    const len = bytes.readUInt32BE(o);
    const type = bytes.toString("ascii", o + 4, o + 8);
    const data = bytes.subarray(o + 8, o + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      expect([...data.subarray(8)]).toEqual([8, 2, 0, 0, 0]);
    }
    if (type === "IDAT") idat.push(data);
    o += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const rgb = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    expect(raw[y * (width * 3 + 1)]).toBe(0);
    rgb.set(raw.subarray(y * (width * 3 + 1) + 1, (y + 1) * (width * 3 + 1)), y * width * 3);
  }
  return { width, height, rgb };
}

describe(".cube LUTs", () => {
  it("reads a 3D LUT with its title, domain and skipped keywords", () => {
    const lut = parseCubeLut(readFileSync("tests/fixtures/warm.cube", "utf8"));
    expect(lut).toMatchObject({ title: "Flair warm test", dimensions: 3, size: 5, domainMin: [0, 0, 0], domainMax: [1, 1, 1], skipped: [] });
    expect(lut.table).toHaveLength(5 ** 3 * 3);
    const withExtras = parseCubeLut(cube(2, identity, '# graded in Resolve\r\nTITLE "Neutral"\r\nLUT_IN_VIDEO_RANGE\r\n'));
    expect(withExtras).toMatchObject({ title: "Neutral", skipped: ["line 3: LUT_IN_VIDEO_RANGE"] });
  });

  it("refuses what it cannot use, saying the line and what was wrong", () => {
    expect(() => parseCubeLut("TITLE \"x\"\n0 0 0\n")).toThrow(/line 2: a colour row comes before the LUT's size/);
    expect(() => parseCubeLut("LUT_3D_SIZE 2\n0 0 0\n1 0\n")).toThrow(/line 3: expected three numbers \(red green blue\), found "1 0"/);
    expect(() => parseCubeLut("LUT_3D_SIZE 1\n")).toThrow(/line 1: LUT_3D_SIZE takes a whole number from 2 to 256, not "1"/);
    expect(() => parseCubeLut("LUT_3D_SIZE 2\n0 0 0\n")).toThrow(/LUT_3D_SIZE 2 needs 2³ = 8 colour rows, but the file has 1; it may be cut short/);
    expect(() => parseCubeLut("LUT_1D_SIZE 2\nLUT_3D_SIZE 2\n")).toThrow(/both LUT_1D_SIZE and LUT_3D_SIZE \(a shaper LUT\)/);
    expect(() => parseCubeLut("hello there\n")).toThrow(/line 1: "hello there" is neither a keyword/);
    expect(() => parseCubeLut("# nothing\n")).toThrow(/no LUT_3D_SIZE or LUT_1D_SIZE line/);
    expect(() => parseCubeLut(cube(2, identity).replace("0 0 0\n", "0 0 0\nDOMAIN_MIN 0 0 0\n"))).toThrow(/line 3: "DOMAIN_MIN" comes after the colour rows began \(line 2\)/);
    expect(() => parseCubeLut(cube(2, identity, "DOMAIN_MIN 1 0 0\n"))).toThrow(/DOMAIN_MAX \(1 1 1\) must be above DOMAIN_MIN \(1 0 0\)/);
  });

  it("looks colours up between lattice points, through the LUT's domain, for 3D and 1D LUTs", () => {
    const lut = parseCubeLut(cube(3, (r, g, b) => [r * 0.5, g, 1 - b]));
    const out = applyCubeLut(lut, [0.3, 0.6, 0.2]);
    [0.15, 0.6, 0.8].forEach((v, i) => expect(out[i]).toBeCloseTo(v, 6));
    const wide = parseCubeLut(cube(2, identity, "DOMAIN_MIN 0 0 0\nDOMAIN_MAX 2 2 2\n"));
    applyCubeLut(wide, [1, 0.5, 4]).forEach((v, i) => expect(v).toBeCloseTo([0.5, 0.25, 1][i]!, 6));
    const curve = parseCubeLut("LUT_1D_SIZE 3\n0 0 0\n0.25 0.5 0.75\n1 1 1\n");
    expect(curve).toMatchObject({ dimensions: 1, size: 3 });
    applyCubeLut(curve, [0.5, 0.25, 0.75]).forEach((v, i) => expect(v).toBeCloseTo([0.25, 0.25, 0.875][i]!, 6));
  });

  it("lays the lattice out as image-lut-grade reads it: blue picks the tile, red across, green down", () => {
    const n = 4;
    const image = cubeLutImage(cube(n, identity));
    expect(image).toMatchObject({ size: 4, across: 2, width: 8, height: 8, resampled: false });
    const at = (x: number, y: number) => [...image.rgb.subarray((y * image.width + x) * 3, (y * image.width + x) * 3 + 3)];
    // Lattice point (r 1, g 2, b 3): tile 3 is the second across in the second row.
    expect(at(1 * n + 1, 1 * n + 2)).toEqual([85, 170, 255]);
    expect(at(0, 0)).toEqual([0, 0, 0]);
    expect(at(7, 7)).toEqual([255, 255, 255]);
  });

  it("keeps common lattices exact and near square, and resamples 1D, big and long prime ones", () => {
    for (const [n, w, h] of [[17, 17, 289], [32, 128, 256], [33, 99, 363], [64, 512, 512], [65, 325, 845]] as const) {
      const image = cubeLutImage(cube(n, identity));
      expect([image.size, image.width, image.height, image.resampled], `${n}`).toEqual([n, w, h, false]);
      expect(image.width * image.height).toBe(n ** 3);
    }
    expect(cubeLutImage(cube(61, identity))).toMatchObject({ size: 65, resampled: true });
    expect(cubeLutImage("LUT_1D_SIZE 2\n0 0 0\n1 1 1\n")).toMatchObject({ size: 33, resampled: true });
    expect(() => cubeLutImage(cube(2, identity), { size: 80 })).toThrow(/from 2 to 65, not 80/);
  });

  it("writes a PNG data URL that decodes to the same pixels, clamped and rounded to 8 bits", () => {
    const text = cube(3, (r, g, b) => [r * 1.5, g - 0.25, b]);
    const decoded = decodePng(cubeLutDataUrl(text));
    const image = cubeLutImage(text);
    expect([decoded.width, decoded.height]).toEqual([image.width, image.height]);
    expect([...decoded.rgb]).toEqual([...image.rgb]);
    expect(Math.max(...decoded.rgb)).toBe(255);
    // A large lattice spans many stored deflate blocks.
    const big = cube(65, identity);
    expect([...decodePng(cubeLutDataUrl(big)).rgb]).toEqual([...cubeLutImage(big).rgb]);
  });
});
