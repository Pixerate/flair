/**
 * Automated GLSL → Metal Shading Language (MSL) compiler and Swift package
 * generator (`FlairEffects`).
 *
 * Wraps Flair's Shadertoy-style `mainImage(out vec4, in vec2)` fragment
 * shaders into Vulkan GLSL 450 with an explicit `std140` uniform block
 * (`FlairUniforms` at `[[buffer(0)]]`) and explicit sampler bindings
 * (`[[texture(1)]]`, `[[sampler(1)]]`, …), compiles them to SPIR-V with
 * `glslangValidator`, cross-compiles to MSL with `spirv-cross`, and generates
 * the `FlairEffects` Swift package (`swift/Package.swift`).
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { effectControls, SHADER_EFFECTS } from "../catalog/index.js";
import { SAMPLE_IMAGES } from "../catalog/images.js";
import { isTextImage } from "../catalog/inputs.js";
import type { ShaderEffect } from "../catalog/types.js";
import { MAX_CLICKS, MAX_TRAIL } from "../shader/pointer.js";
import { SPECTRUM_BINS } from "../shader/audio.js";
import { splitShaderStages, type InstanceLayout } from "../shader/instances.js";
import {
  controlValue,
  parseControls,
  type ControlDef,
  type ControlType,
  type ControlValue,
  type TextureSettings,
} from "../shader/controls.js";
import type { CompileError, FrameState } from "../shader/program.js";
import type { PathFit } from "../shader/path.js";

/** Fixed byte length of Flair's built-in uniform prefix in `FlairUniforms` (`std140`, 62 × 16 bytes). */
export const FLAIR_METAL_BUILTIN_BYTE_LENGTH = 992;

/**
 * Built-in phase classification for a shader effect in the Metal pipeline:
 * - `1`: Single-pass procedural shader (no texture samplers or interactive/audio built-ins).
 * - `2`: Uses `sampler2D` or `path` texture inputs (`[[texture(N)]]`, `[[sampler(N)]]`).
 * - `3`: Multi-pass pipeline / feedback (`FlairPipeline`).
 * - `4`: Uses audio (`iAudio`, `iSpectrum`, `iBeat`), rich pointer (`iPointer`, `iClicks`, `iTrail`) or scroll (`iScroll`) built-ins.
 */
export type MetalEffectPhase = 1 | 2 | 3 | 4;

/** One scalar or vector control field in the `FlairUniforms` `std140` buffer. */
export interface MetalUniformField {
  /** GLSL uniform name (e.g. `"uSpeed"`). */
  name: string;
  /** Swift property name on the generated effect struct (e.g. `"speed"`). */
  property: string;
  /** Control type (`float`, `int`, `bool`, `vec2`, `vec3`, `vec4`). */
  type: Exclude<ControlType, "sampler2D" | "text" | "path">;
  /** Byte offset in `FlairUniforms` (`>= FLAIR_METAL_BUILTIN_BYTE_LENGTH`). */
  offset: number;
  /** Byte size of the value in `std140` (`4`, `8`, `12`, or `16`). */
  size: number;
  /** Byte alignment in `std140` (`4`, `8`, or `16`). */
  align: number;
}

/** One texture or path sampler bound outside the uniform buffer. */
export interface MetalSamplerField {
  /** GLSL uniform name (e.g. `"uTexture"` or `"uPath"`). */
  name: string;
  /** Swift property name on the generated effect struct (e.g. `"texture"` or `"path"`). */
  property: string;
  /** `"sampler2D"` for images/masks/text, or `"path"` for packed SVG paths. */
  type: "sampler2D" | "path";
  /** Metal `[[texture(N)]]` and `[[sampler(N)]]` index (`1, 2, …`). */
  binding: number;
  /** Texture filter mode (`"nearest"` for path textures). */
  filter: TextureSettings["filter"];
  /** Texture wrap mode (`"clamp"` for path textures). */
  wrap: TextureSettings["wrap"];
  /** Path fitting mode when `type === "path"`. */
  pathFit?: PathFit;
  /** Path margin when `type === "path"`. */
  pathMargin?: number;
}

/** One per-instance vertex attribute in a {@link MetalInstanceLayout}. */
export interface MetalInstanceField {
  name: string;
  key: string;
  type: "float" | "vec2" | "vec3" | "vec4";
  components: number;
  offset: number;
  byteOffset: number;
  default: number | number[];
}

/** Interleaved per-instance vertex buffer layout (`[[buffer(1)]]`) for instanced shaders. */
export interface MetalInstanceLayout {
  name: string;
  property: string;
  max: number;
  stride: number;
  byteStride: number;
  fields: MetalInstanceField[];
  countControl?: string;
  defaultCount?: number;
}

/** Deterministic `std140` buffer layout and sampler bindings for a shader's controls. */
export interface MetalUniformLayout {
  /** Total byte size of `FlairUniforms`, rounded up to a 16-byte multiple (`>= 992`). */
  byteLength: number;
  /** Scalar and vector control fields in declaration order. */
  fields: MetalUniformField[];
  /** Texture and path sampler bindings (`binding = 1, 2, …`) in declaration order. */
  samplers: MetalSamplerField[];
  /** Per-instance buffer layout for `// @vertex` + `// @fragment` shaders. */
  instances?: MetalInstanceLayout;
}

/** Frame state for packing `FlairUniforms` bytes, with optional `flipY` (defaults to `true`). */
export interface MetalFrameState extends Partial<FrameState> {
  /**
   * Whether to flip `gl_FragCoord.y` so `fragCoord.y = 0` is at the bottom of
   * a top-left Metal drawable/texture. Defaults to `true` for final views and
   * `CGImage` renders; set `false` for intermediate multi-pass textures.
   */
  flipY?: boolean;
}

/** Availability of the external command-line tools used by the Metal pipeline. */
export interface MetalToolchainStatus {
  /** True when both `glslangValidator` and `spirv-cross` were found. */
  ok: boolean;
  /** Resolved path to `glslangValidator`, or `null`. */
  glslang: string | null;
  /** Resolved path to `spirv-cross`, or `null`. */
  spirvCross: string | null;
  /** Resolved path to `xcrun metal` (macOS only), or `null`. */
  xcrunMetal: string | null;
  /** Actionable installation hint when `ok` is `false`. */
  message?: string;
}

/** Options for compiling a single GLSL fragment shader to Metal Shading Language. */
export interface CompileMetalOptions {
  /** Effect identifier (used to name the MSL entry point `flair_<id>_frag`). Defaults to `"shader"`. */
  id?: string;
  /** Parsed controls (if omitted, parsed from `source`). */
  controls?: ControlDef[];
  /** Also verify the generated MSL with `xcrun metal -c` when available on macOS. */
  verify?: boolean;
}

/** Result of compiling a single shader to Metal Shading Language. */
export type CompileMetalResult =
  | {
      ok: true;
      /** Generated Metal Shading Language (`.metal`) source. */
      msl: string;
      /** Unique fragment entry-point name (e.g. `"flair_mesh_gradient_frag"`). */
      functionName: string;
      /** Generated vertex Metal Shading Language (`.vert.metal`) source for instanced shaders. */
      vertexMsl?: string;
      /** Unique vertex entry-point name (e.g. `"flair_sprite_morph_vert"`). */
      vertexFunctionName?: string;
      /** Deterministic uniform buffer and sampler binding layout. */
      layout: MetalUniformLayout;
      /** Effect phase (1, 2, or 4). */
      phase: MetalEffectPhase;
    }
  | {
      ok: false;
      /** Line-mapped diagnostics in the original GLSL source (`#line 1` convention). */
      errors: CompileError[];
    };

/** Per-effect status entry in a {@link MetalExportReport}. */
export interface MetalEffectReport {
  id: string;
  name: string;
  category: string;
  swiftType: string;
  functionName: string;
  phase: MetalEffectPhase;
  ok: boolean;
  uniformByteLength: number;
  samplers: number;
  presets: number;
  errors?: CompileError[];
}

/** Summary returned by {@link exportMetalPackage}. */
export interface MetalExportReport {
  ok: boolean;
  outDir: string;
  total: number;
  compiled: number;
  failed: number;
  verifiedWithXcrun: boolean;
  phases: Record<MetalEffectPhase, number>;
  effects: MetalEffectReport[];
}

/** Options for {@link exportMetalPackage}. */
export interface ExportMetalPackageOptions {
  /** Output directory for the Swift package (defaults to `<repo>/swift`). */
  outDir?: string;
  /** Optional subset of shader effect IDs to compile (when omitted, compiles all catalog shader effects). */
  only?: readonly string[];
  /** Verify generated `.metal` shaders with `xcrun metal` when available on macOS. */
  verify?: boolean;
  /** Write generated files to disk (defaults to `true`; set `false` for a dry-run compile check). */
  write?: boolean;
}

const EXTRA_BIN_DIRS = ["/opt/homebrew/bin", "/usr/local/bin"];

function findExecutable(envVar: string, names: readonly string[]): string | null {
  const fromEnv = process.env[envVar]?.trim();
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  const pathDirs = (process.env.PATH ?? "")
    .split(":")
    .map((d) => d.trim())
    .filter(Boolean);
  const dirs = [...pathDirs, ...EXTRA_BIN_DIRS.filter((d) => !pathDirs.includes(d))];
  for (const dir of dirs) {
    for (const name of names) {
      const candidate = join(dir, name);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

/** Resolved path to `glslangValidator` (from `GLSLANG_PATH`, `PATH`, `/opt/homebrew/bin` or `/usr/local/bin`), or `null`. */
export function glslangPath(): string | null {
  return findExecutable("GLSLANG_PATH", ["glslangValidator", "glslang"]);
}

/** Resolved path to `spirv-cross` (from `SPIRV_CROSS_PATH`, `PATH`, `/opt/homebrew/bin` or `/usr/local/bin`), or `null`. */
export function spirvCrossPath(): string | null {
  return findExecutable("SPIRV_CROSS_PATH", ["spirv-cross"]);
}

let cachedXcrunMetal: string | null | undefined;

/** Resolved path to Apple's `metal` compiler via `xcrun -f metal`, or `null` when unavailable. */
export function xcrunMetalPath(): string | null {
  if (cachedXcrunMetal !== undefined) return cachedXcrunMetal;
  if (process.platform !== "darwin") {
    cachedXcrunMetal = null;
    return null;
  }
  const res = spawnSync("xcrun", ["-f", "metal"], { encoding: "utf8" });
  cachedXcrunMetal = res.status === 0 && res.stdout.trim() ? res.stdout.trim() : null;
  return cachedXcrunMetal;
}

/** Checks whether `glslangValidator` and `spirv-cross` (and optionally `xcrun metal`) are installed. */
export function metalToolsAvailable(): MetalToolchainStatus {
  const glslang = glslangPath();
  const spirvCross = spirvCrossPath();
  const xcrunMetal = xcrunMetalPath();
  if (glslang && spirvCross) {
    return { ok: true, glslang, spirvCross, xcrunMetal };
  }
  const missing = [
    !glslang ? "glslangValidator (or set GLSLANG_PATH)" : null,
    !spirvCross ? "spirv-cross (or set SPIRV_CROSS_PATH)" : null,
  ].filter(Boolean);
  const installHint =
    process.platform === "darwin"
      ? "Install them with Homebrew: brew install glslang spirv-cross"
      : "Install them with your package manager (e.g. apt-get install glslang-tools spirv-cross) or brew install glslang spirv-cross";
  return {
    ok: false,
    glslang,
    spirvCross,
    xcrunMetal,
    message: `Missing required Metal shader tools: ${missing.join(", ")}. ${installHint}.`,
  };
}

/** Unique Metal fragment entry-point name for an effect ID: `"mesh-gradient"` → `"flair_mesh_gradient_frag"`. */
export function metalFunctionName(id: string): string {
  const snake = id
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  return `flair_${snake || "shader"}_frag`;
}

/** Unique Metal vertex entry-point name for an instanced effect ID: `"sprite-morph"` → `"flair_sprite_morph_vert"`. */
export function metalVertexFunctionName(id: string): string {
  const snake = id
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  return `flair_${snake || "shader"}_vert`;
}

const SWIFT_RESERVED_TYPES = new Set([
  "FlairEffect",
  "AnyFlairEffect",
  "FlairCatalog",
  "FlairRenderer",
  "FlairPipeline",
  "FlairEffectView",
  "FlairPipelineView",
  "FlairFrameState",
  "FlairTextureInput",
  "Type",
  "Self",
  "Protocol",
  "Error",
  "String",
  "Float",
  "Int",
  "Bool",
]);

/** PascalCase Swift struct name for an effect ID: `"mesh-gradient"` → `"MeshGradient"`. */
export function swiftTypeName(id: string): string {
  const parts = id
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1));
  const raw = parts.join("") || "ShaderEffect";
  const prefixed = /^\d/.test(raw) ? `Effect${raw}` : raw;
  return SWIFT_RESERVED_TYPES.has(prefixed) ? `${prefixed}Effect` : prefixed;
}

const SWIFT_KEYWORDS = new Set([
  "associatedtype",
  "break",
  "case",
  "catch",
  "class",
  "continue",
  "default",
  "defer",
  "deinit",
  "do",
  "else",
  "enum",
  "extension",
  "fallthrough",
  "false",
  "fileprivate",
  "for",
  "func",
  "guard",
  "if",
  "import",
  "in",
  "init",
  "inout",
  "internal",
  "is",
  "let",
  "nil",
  "open",
  "operator",
  "private",
  "precedencegroup",
  "protocol",
  "public",
  "repeat",
  "rethrows",
  "return",
  "self",
  "Self",
  "static",
  "struct",
  "subscript",
  "super",
  "switch",
  "throw",
  "throws",
  "true",
  "try",
  "typealias",
  "var",
  "where",
  "while",
  "Any",
  "Type",
]);

/** CamelCase Swift property name for a GLSL uniform: `"uFlowSpeed"` → `"flowSpeed"`, `"uBGColor"` → `"bgColor"`. */
export function swiftPropertyName(uniformName: string): string {
  const stripped = /^u[A-Z]/.test(uniformName) ? uniformName.slice(1) : uniformName;
  const camel = stripped.replace(/^[A-Z]+/, (caps) =>
    caps.length > 1 && caps.length < stripped.length
      ? caps.slice(0, -1).toLowerCase() + caps.slice(-1)
      : caps.toLowerCase(),
  );
  return /^\d/.test(camel) ? `_${camel}` : camel;
}

/** Escapes a Swift property name with backticks when it is a Swift keyword (e.g. `"case"` → ``"`case`"``). */
export function swiftIdentifier(name: string): string {
  return SWIFT_KEYWORDS.has(name) ? `\`${name}\`` : name;
}

/** Strips comments from GLSL source before scanning for built-in references. */
function stripGlslComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
}

/**
 * Classifies a shader effect into its Metal roadmap phase:
 * - Phase 4 when it reads audio (`iAudio`, `iSpectrum`, `iBeat`), rich pointer (`iPointer`, `iClicks`, `iTrail`) or scroll (`iScroll`).
 * - Phase 2 when it declares `sampler2D` or `path` controls.
 * - Phase 1 otherwise.
 */
export function effectMetalPhase(source: string, controls?: readonly ControlDef[]): MetalEffectPhase {
  const code = stripGlslComments(source);
  if (/\b(iAudio|iSpectrum|iBeat|iPointer|iClicks|iTrail|iScroll|iFootage[1-8])\b/.test(code)) {
    return 4;
  }
  const list = controls ?? parseControls(source);
  if (list.some((c) => c.type === "sampler2D" || c.type === "path")) {
    return 2;
  }
  return 1;
}

function alignTo(offset: number, align: number): number {
  return Math.ceil(offset / align) * align;
}

function std140Metrics(type: Exclude<ControlType, "sampler2D" | "text" | "path" | "instances">): { size: number; align: number } {
  switch (type) {
    case "float":
    case "int":
    case "bool":
      return { size: 4, align: 4 };
    case "vec2":
      return { size: 8, align: 8 };
    case "vec3":
      return { size: 12, align: 16 };
    case "vec4":
      return { size: 16, align: 16 };
  }
}

/**
 * Computes the deterministic `std140` uniform buffer layout and explicit
 * texture/sampler binding slots (`1, 2, …`) for a shader's controls.
 */
export function metalUniformLayout(controls: readonly ControlDef[]): MetalUniformLayout {
  const fields: MetalUniformField[] = [];
  const samplers: MetalSamplerField[] = [];
  let instances: MetalInstanceLayout | undefined;
  let offset = FLAIR_METAL_BUILTIN_BYTE_LENGTH;
  let nextBinding = 1;
  const usedProps = new Set<string>();

  const uniqueProp = (rawName: string): string => {
    const base = swiftPropertyName(rawName);
    let candidate = base;
    let i = 2;
    while (usedProps.has(candidate)) {
      candidate = `${base}${i++}`;
    }
    usedProps.add(candidate);
    return candidate;
  };

  for (const control of controls) {
    if (control.type === "text") continue;
    const property = uniqueProp(control.name);
    if (control.type === "instances") {
      const layout: InstanceLayout | undefined = control.instances;
      if (layout) {
        instances = {
          name: control.name,
          property,
          max: layout.max,
          stride: layout.stride,
          byteStride: layout.byteStride,
          fields: layout.fields.map((f) => ({
            name: f.name,
            key: f.key,
            type: f.type,
            components: f.components,
            offset: f.offset,
            byteOffset: f.offset * 4,
            default: f.default,
          })),
          ...(layout.countControl ? { countControl: layout.countControl } : {}),
          ...(layout.defaultCount !== undefined ? { defaultCount: layout.defaultCount } : {}),
        };
      }
      continue;
    }
    if (control.type === "sampler2D") {
      samplers.push({
        name: control.name,
        property,
        type: "sampler2D",
        binding: nextBinding++,
        filter: control.texture?.filter ?? "mipmap",
        wrap: control.texture?.wrap ?? "repeat",
      });
      continue;
    }
    if (control.type === "path") {
      samplers.push({
        name: control.name,
        property,
        type: "path",
        binding: nextBinding++,
        filter: "nearest",
        wrap: "clamp",
        pathFit: control.path?.fit ?? "contain",
        pathMargin: control.path?.margin ?? 0.1,
      });
      continue;
    }
    const { size, align } = std140Metrics(control.type);
    offset = alignTo(offset, align);
    fields.push({
      name: control.name,
      property,
      type: control.type,
      offset,
      size,
      align,
    });
    offset += size;
  }

  const byteLength = Math.max(FLAIR_METAL_BUILTIN_BYTE_LENGTH, alignTo(offset, 16));
  return { byteLength, fields, samplers, ...(instances ? { instances } : {}) };
}

/**
 * Packs built-in uniforms and control values into a `Uint8Array` matching
 * `FlairUniforms`'s `std140` layout (`[[buffer(0)]]`).
 */
export function packMetalUniforms(
  controls: readonly ControlDef[],
  values?: Record<string, ControlValue>,
  state: MetalFrameState = {},
  layout: MetalUniformLayout = metalUniformLayout(controls),
): Uint8Array {
  const buffer = new ArrayBuffer(layout.byteLength);
  const view = new DataView(buffer);
  const f32 = new Float32Array(buffer);

  const width = state.width ?? 640;
  const height = state.height ?? 360;
  const time = state.time ?? 0;
  const delta = state.delta ?? 1 / 60;
  const frame = state.frame ?? 0;
  const beat = state.beat ?? 0;
  const flipY = state.flipY ?? true;
  const mouse = state.mouse ?? [0, 0, 0, 0];
  const pointer = state.pointer ?? [0, 0, 0, 0];
  const audio = state.audio ?? [0, 0, 0, 0];
  const scroll = state.scroll ?? [0, 0, 0, 0];

  // Offset 0: vec3 iResolution (0..11) + float iTime (12..15)
  view.setFloat32(0, width, true);
  view.setFloat32(4, height, true);
  view.setFloat32(8, 1, true);
  view.setFloat32(12, time, true);

  // Offset 16: float iTimeDelta (16) + int iFrame (20) + float iBeat (24) + float flair_flipY (28)
  view.setFloat32(16, delta, true);
  view.setInt32(20, Math.trunc(frame), true);
  view.setFloat32(24, beat, true);
  view.setFloat32(28, flipY ? 1 : 0, true);

  // Offset 32: vec4 iMouse
  for (let i = 0; i < 4; i++) view.setFloat32(32 + i * 4, mouse[i] ?? 0, true);
  // Offset 48: vec4 iPointer
  for (let i = 0; i < 4; i++) view.setFloat32(48 + i * 4, pointer[i] ?? 0, true);

  // Offset 64: vec4 iClicks[8] (128 bytes)
  if (state.clicks) {
    f32.set(state.clicks.subarray(0, MAX_CLICKS * 4), 64 / 4);
  }
  // Offset 192: vec4 iTrail[32] (512 bytes)
  if (state.trail) {
    f32.set(state.trail.subarray(0, MAX_TRAIL * 4), 192 / 4);
  }
  // Offset 704: vec4 iAudio
  for (let i = 0; i < 4; i++) view.setFloat32(704 + i * 4, audio[i] ?? 0, true);
  // Offset 720: vec4 iSpectrum[16] (256 bytes = 64 floats)
  if (state.spectrum) {
    f32.set(state.spectrum.subarray(0, SPECTRUM_BINS), 720 / 4);
  }
  // Offset 976: vec4 iScroll
  for (let i = 0; i < 4; i++) view.setFloat32(976 + i * 4, scroll[i] ?? 0, true);

  // Control fields starting at offset 992
  const byName = new Map(controls.map((c) => [c.name, c] as const));
  for (const field of layout.fields) {
    const control = byName.get(field.name);
    if (!control) continue;
    const val = controlValue(control, values);
    switch (field.type) {
      case "float":
        view.setFloat32(field.offset, typeof val === "number" ? val : Number(control.default) || 0, true);
        break;
      case "int":
        view.setInt32(field.offset, Math.round(typeof val === "number" ? val : Number(control.default) || 0), true);
        break;
      case "bool":
        view.setUint32(field.offset, val ? 1 : 0, true);
        break;
      case "vec2":
      case "vec3":
      case "vec4": {
        const arr = Array.isArray(val) ? (val as number[]) : (control.default as number[]);
        const count = field.type === "vec2" ? 2 : field.type === "vec3" ? 3 : 4;
        for (let i = 0; i < count; i++) {
          view.setFloat32(field.offset + i * 4, arr[i] ?? 0, true);
        }
        break;
      }
    }
  }

  return new Uint8Array(buffer);
}

const CONTROL_DECLARATION_LINE =
  /^(\s*)uniform\s+(float|int|bool|vec2|vec3|vec4|sampler2D)\s+([A-Za-z_]\w*)\s*;(\s*\/\/\s*@control\b.*)$/;

/**
 * Wraps a Shadertoy-style `mainImage` fragment shader into Vulkan GLSL 450
 * with a `std140` `FlairUniforms` block (`set = 0, binding = 0`) and explicit
 * sampler bindings (`set = 0, binding = 1, 2, …`).
 *
 * Line count and line numbers of `source` are strictly preserved via `#line 1`.
 */
export function wrapMetalSource(
  source: string,
  controls?: readonly ControlDef[],
): { glsl: string; layout: MetalUniformLayout; lineCount: number } {
  const parsedControls = controls ?? parseControls(source);
  const layout = metalUniformLayout(parsedControls);
  const controlNames = new Set(parsedControls.map((c) => c.name));
  const stages = splitShaderStages(source);

  const transformLine = (line: string): string => {
    if (/^\s*#\s*version\b/.test(line)) return `// ${line}`;
    if (/^\s*precision\s+(lowp|mediump|highp)\s+(float|int|sampler2D)\s*;/.test(line)) return `// ${line}`;
    const m = CONTROL_DECLARATION_LINE.exec(line);
    if (m && controlNames.has(m[3]!)) return `${m[1] ?? ""}${m[4]!.trimStart()}`;
    return line;
  };

  const uniformFieldLines = layout.fields.map((f) => `  ${f.type} ${f.name};`);
  const codeWithoutComments = stripGlslComments(source);
  let extraBinding = layout.samplers.reduce((max, s) => Math.max(max, s.binding), 0) + 1;
  const footageSamplerLines: string[] = [];
  for (let k = 1; k <= 8; k++) {
    const name = `iFootage${k}`;
    if (new RegExp(`\\b${name}\\b`).test(codeWithoutComments)) {
      footageSamplerLines.push(`layout(set = 0, binding = ${extraBinding++}) uniform sampler2D ${name};`);
    }
  }
  const samplerLines = [
    ...layout.samplers.map((s) => `layout(set = 0, binding = ${s.binding}) uniform sampler2D ${s.name};`),
    ...footageSamplerLines,
  ];

  if (stages.instanced) {
    const sharedTransformed = stages.shared.split("\n").map(transformLine).join("\n");
    const fragTransformed = stages.fragment.split("\n").map(transformLine).join("\n");
    const prelude = [
      "#version 450",
      "layout(location = 0) out vec4 flair_FragColor;",
      "layout(location = 0) in vec2 flair_vUv;",
      "layout(location = 1) in vec4 flair_vColor;",
      "layout(location = 2) in vec4 flair_vData;",
      "layout(set = 0, binding = 0, std140) uniform FlairUniforms {",
      "  vec3 iResolution;",
      "  float iTime;",
      "  float iTimeDelta;",
      "  int iFrame;",
      "  float iBeat;",
      "  float flair_flipY;",
      "  vec4 iMouse;",
      "  vec4 iPointer;",
      `  vec4 iClicks[${MAX_CLICKS}];`,
      `  vec4 iTrail[${MAX_TRAIL}];`,
      "  vec4 iAudio;",
      `  vec4 iSpectrum[${SPECTRUM_BINS / 4}];`,
      "  vec4 iScroll;",
      ...uniformFieldLines,
      "};",
      ...samplerLines,
      "struct FlairFragment {",
      "  vec2 uv;",
      "  vec4 color;",
      "  vec4 data;",
      "  vec2 fragCoord;",
      "};",
      "#line 1",
    ].join("\n");
    const epilogue = [
      "",
      `#line ${stages.lineCount + 1}`,
      "void main() {",
      "  vec4 flair_color = vec4(0.0);",
      "  FlairFragment frag;",
      "  frag.uv = flair_vUv;",
      "  frag.color = flair_vColor;",
      "  frag.data = flair_vData;",
      "  frag.fragCoord = vec2(gl_FragCoord.x, flair_flipY > 0.5 ? gl_FragCoord.y : iResolution.y - gl_FragCoord.y);",
      "  mainSprite(flair_color, frag);",
      "  flair_FragColor = vec4(flair_color.rgb, clamp(flair_color.a, 0.0, 1.0));",
      "}",
    ].join("\n");
    return {
      glsl: `${prelude}\n${sharedTransformed}\n#line ${stages.fragmentLine}\n${fragTransformed}${epilogue}\n`,
      layout,
      lineCount: stages.lineCount,
    };
  }

  const lines = source.split("\n");
  const transformedLines = lines.map(transformLine);

  const prelude = [
    "#version 450",
    "layout(location = 0) out vec4 flair_FragColor;",
    "layout(set = 0, binding = 0, std140) uniform FlairUniforms {",
    "  vec3 iResolution;",
    "  float iTime;",
    "  float iTimeDelta;",
    "  int iFrame;",
    "  float iBeat;",
    "  float flair_flipY;",
    "  vec4 iMouse;",
    "  vec4 iPointer;",
    `  vec4 iClicks[${MAX_CLICKS}];`,
    `  vec4 iTrail[${MAX_TRAIL}];`,
    "  vec4 iAudio;",
    `  vec4 iSpectrum[${SPECTRUM_BINS / 4}];`,
    "  vec4 iScroll;",
    ...uniformFieldLines,
    "};",
    ...samplerLines,
    "#line 1",
  ].join("\n");

  const epilogue = [
    "",
    `#line ${lines.length + 1}`,
    "void main() {",
    "  vec4 flair_color = vec4(0.0, 0.0, 0.0, 1.0);",
    "  vec2 flair_coord = vec2(gl_FragCoord.x, flair_flipY > 0.5 ? iResolution.y - gl_FragCoord.y : gl_FragCoord.y);",
    "  mainImage(flair_color, flair_coord);",
    "  flair_FragColor = flair_color;",
    "}",
  ].join("\n");

  return {
    glsl: `${prelude}\n${transformedLines.join("\n")}${epilogue}\n`,
    layout,
    lineCount: lines.length,
  };
}

/**
 * Lines where an instanced shader's vertex stage (its `// @vertex` section,
 * or the shared code before the stage markers, which both stages get) uses
 * an image or path control. The Metal vertex function has no textures bound,
 * so these are refused with their 1-based lines rather than left to fail as
 * undeclared names.
 */
export function metalVertexSamplerErrors(source: string, controls: readonly ControlDef[]): { line: number; message: string }[] {
  const samplers = controls.filter((c) => c.type === "sampler2D" || c.type === "path").map((c) => c.name);
  if (!samplers.length) return [];
  const stages = splitShaderStages(source);
  if (!stages.instanced) return [];
  const uses = new RegExp(`\\b(${samplers.join("|")})\\b`);
  const errors: { line: number; message: string }[] = [];
  const scan = (text: string, firstLine: number, where: string) =>
    text.split("\n").forEach((line, i) => {
      if (CONTROL_DECLARATION_LINE.test(line)) return;
      const code = line.replace(/\/\/.*$/, "");
      const m = uses.exec(code);
      if (m) {
        errors.push({
          line: firstLine + i,
          message: `${where} uses the image control ${m[1]}, but Metal's vertex stage has no textures: sample it in the // @fragment section (mainSprite) and pass what the vertex needs through per-item fields or v.data.`,
        });
      }
    });
  scan(stages.shared, 1, "Code shared by both stages");
  scan(stages.vertex, stages.vertexLine, "The // @vertex section");
  return errors;
}

/**
 * Wraps the `// @vertex` stage of an instanced shader into Vulkan GLSL 450
 * with `FlairUniforms` (`set = 0, binding = 0`) and `layout(location = i) in`
 * per-instance attributes.
 */
export function wrapMetalVertexSource(
  source: string,
  controls?: readonly ControlDef[],
): { glsl: string; layout: MetalUniformLayout; lineCount: number } {
  const parsedControls = controls ?? parseControls(source);
  const layout = metalUniformLayout(parsedControls);
  const controlNames = new Set(parsedControls.map((c) => c.name));
  const stages = splitShaderStages(source);

  const transformLine = (line: string): string => {
    if (/^\s*#\s*version\b/.test(line)) return `// ${line}`;
    if (/^\s*precision\s+(lowp|mediump|highp)\s+(float|int|sampler2D)\s*;/.test(line)) return `// ${line}`;
    const m = CONTROL_DECLARATION_LINE.exec(line);
    if (m && controlNames.has(m[3]!)) return `${m[1] ?? ""}${m[4]!.trimStart()}`;
    return line;
  };

  const uniformFieldLines = layout.fields.map((f) => `  ${f.type} ${f.name};`);
  const attrLines = (layout.instances?.fields ?? []).map(
    (f, i) => `layout(location = ${i}) in ${f.type} ${f.name};`,
  );
  const sharedTransformed = stages.shared.split("\n").map(transformLine).join("\n");
  const vertTransformed = stages.vertex.split("\n").map(transformLine).join("\n");

  const prelude = [
    "#version 450",
    "layout(set = 0, binding = 0, std140) uniform FlairUniforms {",
    "  vec3 iResolution;",
    "  float iTime;",
    "  float iTimeDelta;",
    "  int iFrame;",
    "  float iBeat;",
    "  float flair_flipY;",
    "  vec4 iMouse;",
    "  vec4 iPointer;",
    `  vec4 iClicks[${MAX_CLICKS}];`,
    `  vec4 iTrail[${MAX_TRAIL}];`,
    "  vec4 iAudio;",
    `  vec4 iSpectrum[${SPECTRUM_BINS / 4}];`,
    "  vec4 iScroll;",
    ...uniformFieldLines,
    "};",
    ...attrLines,
    "layout(location = 0) out vec2 flair_vUv;",
    "layout(location = 1) out vec4 flair_vColor;",
    "layout(location = 2) out vec4 flair_vData;",
    "struct FlairVertex {",
    "  vec2 position;",
    "  float depth;",
    "  float w;",
    "  vec2 uv;",
    "  vec4 color;",
    "  vec4 data;",
    "};",
    "#line 1",
  ].join("\n");

  const epilogue = [
    "",
    `#line ${stages.lineCount + 1}`,
    "void main() {",
    "  vec2 quadUvs[6] = vec2[6](",
    "    vec2(0.0, 0.0), vec2(1.0, 0.0), vec2(0.0, 1.0),",
    "    vec2(1.0, 0.0), vec2(1.0, 1.0), vec2(0.0, 1.0)",
    "  );",
    "  vec2 quadUv = quadUvs[gl_VertexIndex];",
    "  FlairVertex v;",
    "  v.position = quadUv * iResolution.xy;",
    "  v.depth = 0.0;",
    "  v.w = 1.0;",
    "  v.uv = quadUv;",
    "  v.color = vec4(1.0);",
    "  v.data = vec4(0.0);",
    "  mainVertex(v, int(gl_InstanceIndex), quadUv);",
    "  float w = abs(v.w) > 1e-6 ? v.w : 1.0;",
    "  vec2 ndc = vec2(",
    "    (v.position.x / max(iResolution.x, 1.0)) * 2.0 - 1.0,",
    "    1.0 - (v.position.y / max(iResolution.y, 1.0)) * 2.0",
    "  );",
    "  if (flair_flipY < 0.5) ndc.y = -ndc.y;",
    "  gl_Position = vec4(ndc * w, (clamp(v.depth, -1.0, 1.0) * 0.5 + 0.5) * w, w);",
    "  flair_vUv = v.uv;",
    "  flair_vColor = v.color;",
    "  flair_vData = v.data;",
    "}",
  ].join("\n");

  return {
    glsl: `${prelude}\n${sharedTransformed}\n#line ${stages.vertexLine}\n${vertTransformed}${epilogue}\n`,
    layout,
    lineCount: stages.lineCount,
  };
}

/**
 * Parses `glslangValidator` output into line-numbered {@link CompileError}s
 * mapped back to the user/catalog source (`1..lineCount`, or `0` for whole-program errors).
 */
export function parseGlslangLog(log: string, lineCount?: number): CompileError[] {
  const errors: CompileError[] = [];
  for (const raw of log.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const match = /^ERROR:\s*(?:.+?):(\d+):\s*(.+)$/.exec(line);
    if (match) {
      const n = Number(match[1]);
      const mapped =
        lineCount !== undefined && (n < 1 || n > lineCount)
          ? 0
          : Math.max(0, n);
      errors.push({ line: mapped, message: match[2]!.trim() });
      continue;
    }
    const unnumbered = /^ERROR:\s*(.+)$/.exec(line);
    if (unnumbered && !/^\d+\s+compilation errors/i.test(unnumbered[1]!)) {
      errors.push({ line: 0, message: unnumbered[1]!.trim() });
    }
  }
  if (errors.length === 0 && log.trim()) {
    errors.push({ line: 0, message: log.trim() });
  }
  return errors;
}

/** Pragmas after the hash header of every generated `.metal` file (see `transpileToMetal`). */
const METAL_UNUSED_PRAGMAS = '#pragma clang diagnostic ignored "-Wunused-variable"\n#pragma clang diagnostic ignored "-Wunused-const-variable"\n';

/**
 * The `// flair-metal-hash: …` header line a shader's generated `.metal` file
 * starts with; a file without it is out of date (`flair export metal` rebuilds it).
 */
export function metalHashHeader(id: string, source: string, controls?: readonly ControlDef[]): string {
  const { glsl } = wrapMetalSource(source, controls);
  return `// flair-metal-hash: ${fnv1aHash(`${metalFunctionName(id)}\n${glsl}`)}`;
}

function fnv1aHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/**
 * Compiles a Shadertoy-style `mainImage` GLSL source to Metal Shading Language
 * (`.metal`) using `glslangValidator` and `spirv-cross` (plus optional `xcrun metal` verification).
 */
export function compileShaderToMetal(source: string, options: CompileMetalOptions = {}): CompileMetalResult {
  const lineCount = source.split("\n").length;
  const stages = splitShaderStages(source);
  if (stages.instanced) {
    if (!/\bmainVertex\s*\(/.test(stages.vertex) || !/\bmainSprite\s*\(/.test(stages.fragment)) {
      return {
        ok: false,
        errors: [
          {
            line: 0,
            message:
              "Define void mainVertex(out FlairVertex v, in int instanceId, in vec2 quadUv) and void mainSprite(out vec4 fragColor, in FlairFragment frag).",
          },
        ],
      };
    }
  } else if (!/\bmainImage\s*\(/.test(source)) {
    return {
      ok: false,
      errors: [{ line: 0, message: "Define void mainImage(out vec4 fragColor, in vec2 fragCoord)." }],
    };
  }

  if (stages.instanced) {
    const sampled = metalVertexSamplerErrors(source, options.controls ?? parseControls(source));
    if (sampled.length) return { ok: false, errors: sampled };
  }

  const tools = metalToolsAvailable();
  if (!tools.ok || !tools.glslang || !tools.spirvCross) {
    return {
      ok: false,
      errors: [{ line: 0, message: tools.message ?? "Missing glslangValidator or spirv-cross." }],
    };
  }

  const id = options.id ?? "shader";
  const controls = options.controls ?? parseControls(source);
  const functionName = metalFunctionName(id);
  const vertexFunctionName = stages.instanced ? metalVertexFunctionName(id) : undefined;
  const phase = effectMetalPhase(source, controls);
  const { glsl, layout } = wrapMetalSource(source, controls);
  const hashHeader = `// flair-metal-hash: ${fnv1aHash(`${functionName}\n${glsl}`)}\n`;

  const scratch = mkdtempSync(join(tmpdir(), "flair-metal-"));
  const fragPath = join(scratch, `${id}.frag`);
  const spvPath = join(scratch, `${id}.spv`);
  const metalPath = join(scratch, `${id}.metal`);
  const airPath = join(scratch, `${id}.air`);

  try {
    const compileStage = (
      stage: "frag" | "vert",
      stageGlsl: string,
      entryPoint: string,
      hash: string,
    ): { ok: true; msl: string } | { ok: false; errors: CompileError[] } => {
      const srcPath = stage === "frag" ? fragPath : join(scratch, `${id}.vert`);
      const stageSpv = stage === "frag" ? spvPath : join(scratch, `${id}.vert.spv`);
      const stageMetal = stage === "frag" ? metalPath : join(scratch, `${id}.vert.metal`);
      const stageAir = stage === "frag" ? airPath : join(scratch, `${id}.vert.air`);
      writeFileSync(srcPath, stageGlsl, "utf8");
      const glslangRes = spawnSync(tools.glslang!, ["-V", "-S", stage, "-o", stageSpv, srcPath], {
        encoding: "utf8",
      });
      if (glslangRes.status !== 0 || !existsSync(stageSpv)) {
        const log = `${glslangRes.stdout ?? ""}\n${glslangRes.stderr ?? ""}`.trim();
        return { ok: false, errors: parseGlslangLog(log, lineCount) };
      }
      const spirvRes = spawnSync(
        tools.spirvCross!,
        [
          stageSpv,
          "--msl",
          "--msl-version",
          "20100",
          "--msl-decoration-binding",
          "--rename-entry-point",
          "main",
          entryPoint,
          stage,
        ],
        { encoding: "utf8" },
      );
      if (spirvRes.status !== 0 || !spirvRes.stdout) {
        const msg = (spirvRes.stderr || spirvRes.stdout || "spirv-cross failed to generate Metal source.").trim();
        return { ok: false, errors: [{ line: 0, message: msg }] };
      }
      const msl = `${hash}${METAL_UNUSED_PRAGMAS}${spirvRes.stdout}`;
      if (options.verify && tools.xcrunMetal) {
        writeFileSync(stageMetal, msl, "utf8");
        const metalRes = spawnSync(
          "xcrun",
          ["metal", "-std=macos-metal2.1", "-c", stageMetal, "-o", stageAir],
          { encoding: "utf8" },
        );
        if (metalRes.status !== 0) {
          const msg = (metalRes.stderr || metalRes.stdout || "xcrun metal failed to compile MSL.").trim();
          return { ok: false, errors: [{ line: 0, message: msg }] };
        }
      }
      return { ok: true, msl };
    };

    const fragRes = compileStage("frag", glsl, functionName, hashHeader);
    if (!fragRes.ok) return fragRes;

    let vertexMsl: string | undefined;
    if (stages.instanced && vertexFunctionName) {
      const { glsl: vertGlsl } = wrapMetalVertexSource(source, controls);
      const vertHashHeader = `// flair-metal-hash: ${fnv1aHash(`${vertexFunctionName}\n${vertGlsl}`)}\n`;
      const vertRes = compileStage("vert", vertGlsl, vertexFunctionName, vertHashHeader);
      if (!vertRes.ok) return vertRes;
      vertexMsl = vertRes.msl;
    }

    return {
      ok: true,
      msl: fragRes.msl,
      functionName,
      ...(vertexMsl !== undefined && vertexFunctionName ? { vertexMsl, vertexFunctionName } : {}),
      layout,
      phase,
    };
  } finally {
    try {
      rmSync(scratch, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup errors.
    }
  }
}

import {
  FLAIR_EFFECT_SWIFT,
  FLAIR_RUNTIME_EFFECT_SWIFT,
  FLAIR_EFFECT_VIEW_SWIFT,
  FLAIR_INPUTS_SWIFT,
  FLAIR_PATH_AND_TEXT_SWIFT,
  FLAIR_PIPELINE_SWIFT,
  FLAIR_RENDERER_SWIFT,
  FLAIR_TESTS_SWIFT,
  FLAIR_TYPES_SWIFT,
  PACKAGE_SWIFT_TEMPLATE,
  VERTEX_METAL_TEMPLATE,
} from "./metal-swift-templates.js";

const SAMPLE_BY_URL = new Map<string, string>(
  Object.entries(SAMPLE_IMAGES).map(([name, url]) => [url, name]),
);

function swiftString(value: string): string {
  return (
    '"' +
    value
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/\n/g, "\\n")
      .replace(/\r/g, "\\r")
      .replace(/\t/g, "\\t") +
    '"'
  );
}

function swiftFloat(value: number): string {
  if (!Number.isFinite(value)) return "0.0";
  const rounded = Number(value.toFixed(6));
  if (Object.is(rounded, -0)) return "0.0";
  const str = String(rounded);
  return /^[+-]?\d+$/.test(str) ? `${str}.0` : str;
}

function swiftInt(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return String(Math.round(value));
}

function extractTextImageContent(url: string): string {
  try {
    const encoded = url.slice(url.indexOf(",") + 1);
    const xml = decodeURIComponent(encoded);
    const match = /<text[^>]*>([\s\S]*?)<\/text>/.exec(xml);
    if (!match) return "FLAIR";
    return match[1]!
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
  } catch {
    return "FLAIR";
  }
}

function swiftTextureExpr(control: ControlDef, rawValue: ControlValue): string {
  if (control.type === "path") {
    const fit = control.path?.fit ?? "contain";
    const margin = control.path?.margin ?? 0.1;
    if (Array.isArray(rawValue) && rawValue.length >= 2) {
      const pts: string[] = [];
      for (let i = 0; i + 1 < rawValue.length; i += 2) {
        pts.push(`flairVec2(${swiftFloat(Number(rawValue[i]) || 0)}, ${swiftFloat(Number(rawValue[i + 1]) || 0)})`);
      }
      return `.points([${pts.join(", ")}])`;
    }
    const str = typeof rawValue === "string" ? rawValue.trim() : "";
    if (!str) return ".none";
    return `.path(${swiftString(str)}, fit: .${fit}, margin: ${swiftFloat(margin)})`;
  }
  const str = typeof rawValue === "string" ? rawValue.trim() : "";
  if (!str) return ".none";
  const sample = SAMPLE_BY_URL.get(str);
  if (sample) return `.sample(.${sample})`;
  if (isTextImage(str)) return `.text(${swiftString(extractTextImageContent(str))})`;
  return `.url(${swiftString(str)})`;
}

function swiftValueExpr(control: ControlDef, rawValue: ControlValue | undefined): string {
  const val = rawValue !== undefined ? controlValue(control, { [control.name]: rawValue }) : control.default;
  switch (control.type) {
    case "float":
      return swiftFloat(typeof val === "number" ? val : Number(control.default) || 0);
    case "int":
      return swiftInt(typeof val === "number" ? val : Number(control.default) || 0);
    case "bool":
      return val ? "true" : "false";
    case "vec2": {
      const a = (Array.isArray(val) ? val : [0, 0]) as number[];
      return `flairVec2(${swiftFloat(a[0] ?? 0)}, ${swiftFloat(a[1] ?? 0)})`;
    }
    case "vec3": {
      const a = (Array.isArray(val) ? val : [0, 0, 0]) as number[];
      return `flairVec3(${swiftFloat(a[0] ?? 0)}, ${swiftFloat(a[1] ?? 0)}, ${swiftFloat(a[2] ?? 0)})`;
    }
    case "vec4": {
      const a = (Array.isArray(val) ? val : [0, 0, 0, 1]) as number[];
      return `flairVec4(${swiftFloat(a[0] ?? 0)}, ${swiftFloat(a[1] ?? 0)}, ${swiftFloat(a[2] ?? 0)}, ${swiftFloat(a[3] ?? 1)})`;
    }
    case "sampler2D":
    case "path":
      return swiftTextureExpr(control, val);
    case "text":
      return swiftString(String(val ?? ""));
    case "instances":
      return "[]";
  }
}

function swiftTypeForControl(type: ControlType): string {
  switch (type) {
    case "float":
      return "Float";
    case "int":
      return "Int32";
    case "bool":
      return "Bool";
    case "vec2":
      return "SIMD2<Float>";
    case "vec3":
      return "SIMD3<Float>";
    case "vec4":
      return "SIMD4<Float>";
    case "sampler2D":
    case "path":
      return "FlairTextureInput";
    case "text":
      return "String";
    case "instances":
      return "[Item]";
  }
}

/** Generates the typed Swift struct for a single {@link ShaderEffect}. */
export function generateSwiftEffectStruct(
  effect: ShaderEffect,
  controls: readonly ControlDef[] = effectControls(effect),
  layout: MetalUniformLayout = metalUniformLayout(controls),
): string {
  const structName = swiftTypeName(effect.id);
  const fnName = metalFunctionName(effect.id);
  const phase = effectMetalPhase(effect.source, controls);
  const byName = new Map(controls.map((c) => [c.name, c] as const));

  const propByUniform = new Map<string, string>();
  for (const f of layout.fields) propByUniform.set(f.name, f.property);
  for (const s of layout.samplers) propByUniform.set(s.name, s.property);
  if (layout.instances) propByUniform.set(layout.instances.name, layout.instances.property);

  const activeControls = controls.filter((c) => propByUniform.has(c.name));

  const controlDescriptorLines = activeControls.map((c) => {
    const prop = propByUniform.get(c.name)!;
    const args: string[] = [
      `name: ${swiftString(c.name)}`,
      `property: ${swiftString(prop)}`,
      `type: .${c.type}`,
      `label: ${swiftString(c.label)}`,
    ];
    if (c.color) args.push("isColor: true");
    args.push(`min: ${swiftFloat(c.min)}`);
    args.push(`max: ${swiftFloat(c.max)}`);
    args.push(`step: ${swiftFloat(c.step)}`);
    if (c.unit) args.push(`unit: ${swiftString(c.unit)}`);
    if (c.texture) {
      args.push(`filter: .${c.texture.filter}`);
      args.push(`wrap: .${c.texture.wrap}`);
    }
    if (c.path) {
      args.push(`pathFit: .${c.path.fit}`);
      args.push(`pathMargin: ${swiftFloat(c.path.margin)}`);
    }
    return `        FlairControlDescriptor(${args.join(", ")}),`;
  });

  const samplerBindingLines = layout.samplers.map((s) => {
    const args: string[] = [
      `name: ${swiftString(s.name)}`,
      `property: ${swiftString(s.property)}`,
      `type: .${s.type}`,
      `binding: ${s.binding}`,
      `filter: .${s.filter}`,
      `wrap: .${s.wrap}`,
    ];
    if (s.pathFit) args.push(`pathFit: .${s.pathFit}`);
    if (s.pathMargin !== undefined) args.push(`pathMargin: ${swiftFloat(s.pathMargin)}`);
    return `        FlairSamplerBinding(${args.join(", ")}),`;
  });

  const propertyLines = activeControls.map((c) => {
    const prop = propByUniform.get(c.name)!;
    const ident = swiftIdentifier(prop);
    const sType = swiftTypeForControl(c.type);
    const defExpr = swiftValueExpr(c, undefined);
    return `    /// ${c.label} (\`${c.name}\`).\n    public var ${ident}: ${sType} = ${defExpr}`;
  });

  const presetLines = (effect.presets ?? []).map((p) => {
    const assigns: string[] = [];
    for (const c of activeControls) {
      if (Object.prototype.hasOwnProperty.call(p.values, c.name)) {
        const prop = propByUniform.get(c.name)!;
        const ident = swiftIdentifier(prop);
        assigns.push(`p.${ident} = ${swiftValueExpr(c, p.values[c.name])}`);
      }
    }
    const body = assigns.length ? `${assigns.join("; ")}; ` : "";
    return `        do { var p = ${structName}(); ${body}map[${swiftString(p.name)}] = p }`;
  });

  const encodeFieldLines = layout.fields.map((f) => {
    const c = byName.get(f.name)!;
    const ident = swiftIdentifier(f.property);
    const minArg = c.limits?.min !== undefined ? `min: ${f.type === "int" ? swiftInt(c.limits.min) : swiftFloat(c.limits.min)}` : null;
    const maxArg = c.limits?.max !== undefined ? `max: ${f.type === "int" ? swiftInt(c.limits.max) : swiftFloat(c.limits.max)}` : null;
    const boundsArgs = [minArg, maxArg].filter(Boolean).join(", ");

    switch (f.type) {
      case "float": {
        const vExpr = boundsArgs ? `FlairUniformEncoder.clampFloat(${ident}, ${boundsArgs})` : ident;
        return `        FlairUniformEncoder.writeFloat(${vExpr}, to: buffer, at: ${f.offset})`;
      }
      case "int": {
        const vExpr = boundsArgs ? `FlairUniformEncoder.clampInt(${ident}, ${boundsArgs})` : ident;
        return `        FlairUniformEncoder.writeInt(${vExpr}, to: buffer, at: ${f.offset})`;
      }
      case "bool":
        return `        FlairUniformEncoder.writeBool(${ident}, to: buffer, at: ${f.offset})`;
      case "vec2": {
        const vExpr = boundsArgs ? `FlairUniformEncoder.clampVec2(${ident}, ${boundsArgs})` : ident;
        return `        FlairUniformEncoder.writeVec2(${vExpr}, to: buffer, at: ${f.offset})`;
      }
      case "vec3": {
        const vExpr = c.color
          ? `FlairUniformEncoder.clampVec3(${ident}, min: 0.0, max: 1.0)`
          : boundsArgs
            ? `FlairUniformEncoder.clampVec3(${ident}, ${boundsArgs})`
            : ident;
        return `        FlairUniformEncoder.writeVec3(${vExpr}, to: buffer, at: ${f.offset})`;
      }
      case "vec4": {
        const vExpr = c.color
          ? `FlairUniformEncoder.clampVec4(${ident}, min: 0.0, max: 1.0)`
          : boundsArgs
            ? `FlairUniformEncoder.clampVec4(${ident}, ${boundsArgs})`
            : ident;
        return `        FlairUniformEncoder.writeVec4(${vExpr}, to: buffer, at: ${f.offset})`;
      }
    }
  });

  const decodeLines = activeControls.map((c) => {
    const prop = propByUniform.get(c.name)!;
    const ident = swiftIdentifier(prop);
    const defExpr = swiftValueExpr(c, undefined);
    const uStr = swiftString(c.name);
    const pStr = swiftString(prop);
    const minFloat = c.limits?.min !== undefined ? `, min: ${swiftFloat(c.limits.min)}` : "";
    const maxFloat = c.limits?.max !== undefined ? `, max: ${swiftFloat(c.limits.max)}` : "";
    const minInt = c.limits?.min !== undefined ? `, min: ${swiftInt(c.limits.min)}` : "";
    const maxInt = c.limits?.max !== undefined ? `, max: ${swiftInt(c.limits.max)}` : "";

    switch (c.type) {
      case "float":
        return `        self.${ident} = bag.decodeFloat(${uStr}, ${pStr}, default: ${defExpr}${minFloat}${maxFloat})`;
      case "int":
        return `        self.${ident} = bag.decodeInt(${uStr}, ${pStr}, default: ${defExpr}${minInt}${maxInt})`;
      case "bool":
        return `        self.${ident} = bag.decodeBool(${uStr}, ${pStr}, default: ${defExpr})`;
      case "vec2":
        return `        self.${ident} = bag.decodeVec2(${uStr}, ${pStr}, default: ${defExpr}${minFloat}${maxFloat})`;
      case "vec3":
        return `        self.${ident} = bag.decodeVec3(${uStr}, ${pStr}, default: ${defExpr}, isColor: ${c.color ? "true" : "false"}${minFloat}${maxFloat})`;
      case "vec4":
        return `        self.${ident} = bag.decodeVec4(${uStr}, ${pStr}, default: ${defExpr}, isColor: ${c.color ? "true" : "false"}${minFloat}${maxFloat})`;
      case "sampler2D":
      case "path": {
        const fit = c.path?.fit ?? "contain";
        const margin = c.path?.margin ?? 0.1;
        return `        self.${ident} = bag.decodeTexture(${uStr}, ${pStr}, default: ${defExpr}, fit: .${fit}, margin: ${swiftFloat(margin)})`;
      }
      case "text":
        return "";
      case "instances":
        return `        self.${ident} = bag.decodeInstances(${uStr}, ${pStr})`;
    }
  });

  const encodeJsonLines = activeControls.map((c) => {
    const prop = propByUniform.get(c.name)!;
    const ident = swiftIdentifier(prop);
    const uStr = swiftString(c.name);
    switch (c.type) {
      case "float":
        return `        bag.encodeFloat(self.${ident}, for: ${uStr})`;
      case "int":
        return `        bag.encodeInt(self.${ident}, for: ${uStr})`;
      case "bool":
        return `        bag.encodeBool(self.${ident}, for: ${uStr})`;
      case "vec2":
        return `        bag.encodeVec2(self.${ident}, for: ${uStr})`;
      case "vec3":
        return `        bag.encodeVec3(self.${ident}, for: ${uStr})`;
      case "vec4":
        return `        bag.encodeVec4(self.${ident}, for: ${uStr})`;
      case "sampler2D":
      case "path":
        return `        bag.encodeTexture(self.${ident}, for: ${uStr})`;
      case "text":
        return "";
      case "instances":
        return `        bag.encodeInstances(self.${ident}, for: ${uStr})`;
    }
  });

  const textureMethods =
    layout.samplers.length === 0
      ? []
      : [
          "    public func textureInput(for binding: Int) -> FlairTextureInput {",
          "        switch binding {",
          ...layout.samplers.map(
            (s) => `        case ${s.binding}: return self.${swiftIdentifier(s.property)}`,
          ),
          "        default: return .none",
          "        }",
          "    }",
          "",
          "    public mutating func setTextureInput(_ input: FlairTextureInput, for binding: Int) {",
          "        switch binding {",
          ...layout.samplers.map(
            (s) => `        case ${s.binding}: self.${swiftIdentifier(s.property)} = input`,
          ),
          "        default: break",
          "        }",
          "    }",
        ];

  const inst = layout.instances;
  const vertFnName = inst ? metalVertexFunctionName(effect.id) : null;

  const fieldSwiftType = (t: "float" | "vec2" | "vec3" | "vec4") =>
    t === "float" ? "Float" : t === "vec2" ? "SIMD2<Float>" : t === "vec3" ? "SIMD3<Float>" : "SIMD4<Float>";

  const fieldDefaultExpr = (t: "float" | "vec2" | "vec3" | "vec4", def: number | number[]) => {
    if (t === "float") return swiftFloat(typeof def === "number" ? def : 0);
    const a = Array.isArray(def) ? def : [0, 0, 0, 0];
    if (t === "vec2") return `flairVec2(${swiftFloat(a[0] ?? 0)}, ${swiftFloat(a[1] ?? 0)})`;
    if (t === "vec3") return `flairVec3(${swiftFloat(a[0] ?? 0)}, ${swiftFloat(a[1] ?? 0)}, ${swiftFloat(a[2] ?? 0)})`;
    return `flairVec4(${swiftFloat(a[0] ?? 0)}, ${swiftFloat(a[1] ?? 0)}, ${swiftFloat(a[2] ?? 0)}, ${swiftFloat(a[3] ?? 0)})`;
  };

  const fallbackCountExpr = (): string => {
    if (!inst) return "0";
    if (inst.countControl) {
      const parts = inst.countControl.split("*").map((s) => s.trim()).filter(Boolean);
      const terms = parts
        .map((name) => {
          const prop = propByUniform.get(name);
          // Rounded, and 0 when not finite, as `resolveInstanceCountFromControls` does.
          return prop ? `{ let n = Float(self.${swiftIdentifier(prop)}).rounded(); return n.isFinite ? Int(min(max(n, 0), 65536)) : 0 }()` : null;
        })
        .filter((x): x is string => x !== null);
      if (terms.length > 0) return `min(${inst.max}, ${terms.join(" * ")})`;
    }
    return String(inst.defaultCount ?? 0);
  };

  const instanceStructLines = !inst
    ? []
    : [
        `    public struct Item: FlairInstanceItem, Codable, Sendable, Equatable {`,
        `        public static let floatStride: Int = ${inst.stride}`,
        ...inst.fields.map((f) => {
          const fIdent = swiftIdentifier(f.key);
          return `        public var ${fIdent}: ${fieldSwiftType(f.type)}`;
        }),
        "",
        `        public init(${inst.fields.map((f) => `${swiftIdentifier(f.key)}: ${fieldSwiftType(f.type)} = ${fieldDefaultExpr(f.type, f.default)}`).join(", ")}) {`,
        ...inst.fields.map((f) => {
          const fIdent = swiftIdentifier(f.key);
          return `            self.${fIdent} = ${fIdent}`;
        }),
        `        }`,
        "",
        `        public func appendFloats(to out: inout [Float]) {`,
        ...inst.fields.flatMap((f) => {
          const fIdent = swiftIdentifier(f.key);
          if (f.type === "float") return [`            out.append(${fIdent})`];
          if (f.type === "vec2") return [`            out.append(${fIdent}.x)`, `            out.append(${fIdent}.y)`];
          if (f.type === "vec3") return [`            out.append(${fIdent}.x)`, `            out.append(${fIdent}.y)`, `            out.append(${fIdent}.z)`];
          return [`            out.append(${fIdent}.x)`, `            out.append(${fIdent}.y)`, `            out.append(${fIdent}.z)`, `            out.append(${fIdent}.w)`];
        }),
        `        }`,
        "",
        `        public static func fromFloats(_ floats: ArraySlice<Float>) -> Item {`,
        `            var item = Item()`,
        `            let base = floats.startIndex`,
        ...inst.fields.map((f) => {
          const fIdent = swiftIdentifier(f.key);
          const off = f.offset;
          if (f.type === "float") return `            if base + ${off} < floats.endIndex { item.${fIdent} = floats[base + ${off}] }`;
          if (f.type === "vec2") return `            if base + ${off + 1} < floats.endIndex { item.${fIdent} = SIMD2<Float>(floats[base + ${off}], floats[base + ${off + 1}]) }`;
          if (f.type === "vec3") return `            if base + ${off + 2} < floats.endIndex { item.${fIdent} = SIMD3<Float>(floats[base + ${off}], floats[base + ${off + 1}], floats[base + ${off + 2}]) }`;
          return `            if base + ${off + 3} < floats.endIndex { item.${fIdent} = SIMD4<Float>(floats[base + ${off}], floats[base + ${off + 1}], floats[base + ${off + 2}], floats[base + ${off + 3}]) }`;
        }),
        `            return item`,
        `        }`,
        `    }`,
      ];

  const instanceStaticLines = !inst || !vertFnName
    ? []
    : [
        `    public static let vertexFunctionName: String? = ${swiftString(vertFnName)}`,
        `    public static let instanceBinding: FlairInstanceBinding? = FlairInstanceBinding(`,
        `        name: ${swiftString(inst.name)},`,
        `        property: ${swiftString(inst.property)},`,
        `        maxCount: ${inst.max},`,
        `        stride: ${inst.stride},`,
        `        byteStride: ${inst.byteStride},`,
        `        fields: [`,
        ...inst.fields.map(
          (f) =>
            `            FlairInstanceField(name: ${swiftString(f.name)}, type: .${f.type}, components: ${f.components}, offset: ${f.offset}, byteOffset: ${f.byteOffset}),`,
        ),
        `        ]`,
        `    )`,
      ];

  const instancePackLines = !inst
    ? []
    : [
        `    public func packedInstances() -> FlairPackedInstances {`,
        `        let items = self.${swiftIdentifier(inst.property)}`,
        `        if !items.isEmpty {`,
        `            let count = min(items.count, ${inst.max})`,
        `            var floats: [Float] = []`,
        `            floats.reserveCapacity(count * ${inst.stride})`,
        `            for i in 0..<count { items[i].appendFloats(to: &floats) }`,
        `            return FlairPackedInstances(floats: floats, count: count)`,
        `        }`,
        `        let fallback = ${fallbackCountExpr()}`,
        `        guard fallback > 0 else { return FlairPackedInstances(floats: [], count: 0) }`,
        `        var floats: [Float] = []`,
        `        floats.reserveCapacity(fallback * ${inst.stride})`,
        `        let defItem = Item()`,
        `        for _ in 0..<fallback { defItem.appendFloats(to: &floats) }`,
        `        return FlairPackedInstances(floats: floats, count: fallback)`,
        `    }`,
      ];

  return [
    `/// **${effect.name}** (\`${effect.id}\`, category: \`${effect.category}\`).`,
    `/// ${effect.description}`,
    `public struct ${structName}: FlairEffect, Codable, Sendable, Equatable {`,
    `    public static let effectId = ${swiftString(effect.id)}`,
    `    public static let effectName = ${swiftString(effect.name)}`,
    `    public static let category = ${swiftString(effect.category)}`,
    `    public static let effectDescription = ${swiftString(effect.description)}`,
    `    public static let tags: [String] = [${effect.tags.map(swiftString).join(", ")}]`,
    `    public static let phase: Int = ${phase}`,
    `    public static let functionName = ${swiftString(fnName)}`,
    ...instanceStaticLines,
    `    public static let uniformByteLength: Int = ${layout.byteLength}`,
    `    public static let isTransparent: Bool = ${effect.transparent ? "true" : "false"}`,
    `    public static let loopDuration: Double? = ${effect.loop !== undefined ? swiftFloat(effect.loop) : "nil"}`,
    `    public static let controls: [FlairControlDescriptor] = [`,
    ...controlDescriptorLines,
    `    ]`,
    ...(layout.samplers.length > 0
      ? [
          `    public static let samplerBindings: [FlairSamplerBinding] = [`,
          ...samplerBindingLines,
          `    ]`,
        ]
      : []),
    ...(instanceStructLines.length > 0 ? ["", ...instanceStructLines] : []),
    ...(presetLines.length === 0
      ? [`    public static let presets: [String: ${structName}] = [:]`]
      : [
          `    public static let presets: [String: ${structName}] = {`,
          `        var map: [String: ${structName}] = [:]`,
          ...presetLines,
          `        return map`,
          `    }()`,
        ]),
    ...(propertyLines.length > 0 ? ["", ...propertyLines] : []),
    "",
    `    public init() {}`,
    "",
    `    public func encodeUniforms(into buffer: UnsafeMutableRawPointer, state: FlairFrameState) {`,
    `        state.encodeBuiltins(into: buffer)`,
    ...encodeFieldLines,
    `    }`,
    ...(instancePackLines.length > 0 ? ["", ...instancePackLines] : []),
    ...(textureMethods.length > 0 ? ["", ...textureMethods] : []),
    "",
    `    public init(from decoder: Decoder) throws {`,
    `        let bag = try FlairJSONBag(from: decoder)`,
    ...decodeLines.filter(Boolean),
    `    }`,
    "",
    `    public func encode(to encoder: Encoder) throws {`,
    `        var bag = FlairJSONBag()`,
    ...encodeJsonLines.filter(Boolean),
    `        try bag.encode(to: encoder)`,
    `    }`,
    `}`,
  ].join("\n");
}

/** Generates the `FlairCatalog` lookup registry in Swift. */
function generateSwiftCatalogRegistry(effects: readonly ShaderEffect[]): string {
  const entries = effects.map((e) => `        AnyFlairEffect(${swiftTypeName(e.id)}()),`);
  return [
    "// GENERATED BY `@pixerate/flair` (`flair export metal`) — DO NOT EDIT BY HAND.",
    "import Foundation",
    "import simd",
    "",
    "/// Registry of all Flair shader effects compiled for Metal.",
    "public enum FlairCatalog {",
    "    /// Every compiled shader effect in catalog order.",
    "    public static let all: [AnyFlairEffect] = [",
    ...entries,
    "    ]",
    "",
    "    private static let byId: [String: AnyFlairEffect] = {",
    "        var map: [String: AnyFlairEffect] = [:]",
    "        map.reserveCapacity(all.count)",
    "        for item in all { map[item.effectId] = item }",
    "        return map",
    "    }()",
    "",
    "    /// Looks up a catalog effect by its ID (e.g. `\"mesh-gradient\"`), or `nil`.",
    "    public static func effect(id: String) -> AnyFlairEffect? {",
    "        byId[id]",
    "    }",
    "",
    "    /// Looks up a catalog effect by its ID and applies a named preset.",
    "    public static func effect(id: String, preset: String) -> AnyFlairEffect? {",
    "        byId[id]?.withPreset(preset)",
    "    }",
    "",
    "    /// Returns all effects in `category` (case-insensitive).",
    "    public static func effects(inCategory category: String) -> [AnyFlairEffect] {",
    "        let lower = category.lowercased()",
    "        return all.filter { $0.category.lowercased() == lower }",
    "    }",
    "",
    "    /// Returns all effects carrying `tag` (case-insensitive).",
    "    public static func effects(withTag tag: String) -> [AnyFlairEffect] {",
    "        let lower = tag.lowercased()",
    "        return all.filter { $0.tags.contains { $0.lowercased() == lower } }",
    "    }",
    "}",
  ].join("\n");
}

function writeIfChanged(filePath: string, content: string) {
  mkdirSync(dirname(filePath), { recursive: true });
  if (existsSync(filePath)) {
    const existing = readFileSync(filePath, "utf8");
    if (existing === content) return;
  }
  writeFileSync(filePath, content, "utf8");
}

/**
 * Compiles catalog shader effects to Metal Shading Language (`.metal`),
 * generates typed Swift models and the `FlairEffects` Swift package (`Package.swift`),
 * and returns a {@link MetalExportReport}.
 */
export function exportMetalPackage(options: ExportMetalPackageOptions = {}): MetalExportReport {
  const outDir = resolve(options.outDir ?? "swift");
  const write = options.write ?? true;
  const verify = options.verify ?? false;

  const onlySet =
    options.only && options.only.length > 0
      ? new Set(options.only.map((id) => id.trim()).filter(Boolean))
      : null;

  if (onlySet) {
    const known = new Set(SHADER_EFFECTS.map((e) => e.id));
    const unknown = [...onlySet].filter((id) => !known.has(id));
    if (unknown.length > 0) {
      throw new Error(
        `There is no shader effect ${unknown.map((id) => `"${id}"`).join(", ")}; \`flair effects --kind shader\` lists the ${known.size} shader effect ids.`,
      );
    }
  }

  const tools = metalToolsAvailable();
  if (!tools.ok) {
    throw new Error(tools.message ?? "Missing glslangValidator or spirv-cross.");
  }

  const shadersDir = join(outDir, "Sources", "FlairEffects", "Shaders");
  const generatedDir = join(outDir, "Sources", "FlairEffects", "Generated");
  const sourcesDir = join(outDir, "Sources", "FlairEffects");
  const testsDir = join(outDir, "Tests", "FlairEffectsTests");

  if (write) {
    mkdirSync(shadersDir, { recursive: true });
    mkdirSync(generatedDir, { recursive: true });
    mkdirSync(testsDir, { recursive: true });

    writeIfChanged(join(outDir, "Package.swift"), PACKAGE_SWIFT_TEMPLATE);
    writeIfChanged(join(shadersDir, "_FlairVertex.metal"), VERTEX_METAL_TEMPLATE);
    writeIfChanged(join(sourcesDir, "FlairTypes.swift"), FLAIR_TYPES_SWIFT);
    writeIfChanged(join(sourcesDir, "FlairEffect.swift"), FLAIR_EFFECT_SWIFT);
    writeIfChanged(join(sourcesDir, "FlairRuntimeEffect.swift"), FLAIR_RUNTIME_EFFECT_SWIFT);
    writeIfChanged(join(sourcesDir, "FlairPathAndText.swift"), FLAIR_PATH_AND_TEXT_SWIFT);
    writeIfChanged(join(sourcesDir, "FlairInputs.swift"), FLAIR_INPUTS_SWIFT);
    writeIfChanged(join(sourcesDir, "FlairRenderer.swift"), FLAIR_RENDERER_SWIFT);
    writeIfChanged(join(sourcesDir, "FlairPipeline.swift"), FLAIR_PIPELINE_SWIFT);
    writeIfChanged(join(sourcesDir, "FlairEffectView.swift"), FLAIR_EFFECT_VIEW_SWIFT);
    if (!onlySet) {
      writeIfChanged(join(testsDir, "FlairEffectsTests.swift"), FLAIR_TESTS_SWIFT);
    }
  }

  const reports: MetalEffectReport[] = [];
  const phases: Record<MetalEffectPhase, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const compiledEffects: ShaderEffect[] = [];
  const structChunks: string[] = [];

  for (const effect of SHADER_EFFECTS) {
    if (effect.footage) continue;
    const controls = effectControls(effect);
    const phase = effectMetalPhase(effect.source, controls);
    const functionName = metalFunctionName(effect.id);
    const { glsl, layout } = wrapMetalSource(effect.source, controls);
    const swiftType = swiftTypeName(effect.id);
    const expectedHash = `// flair-metal-hash: ${fnv1aHash(`${functionName}\n${glsl}`)}\n`;
    const targetMetalPath = join(shadersDir, `${effect.id}.metal`);
    const existing = existsSync(targetMetalPath) ? readFileSync(targetMetalPath, "utf8") : null;

    // With `only`, the other effects keep their committed shaders, so the
    // generated Swift registry and structs still cover the whole package.
    if (onlySet && !onlySet.has(effect.id)) {
      if (existing !== null) {
        compiledEffects.push(effect);
        structChunks.push(generateSwiftEffectStruct(effect, controls, layout));
      }
      continue;
    }

    const cachedMsl = !verify && existing?.startsWith(expectedHash) ? existing : null;
    const vertPath = join(shadersDir, `${effect.id}.vert.metal`);
    let cachedVertMsl: string | undefined;
    if (cachedMsl && layout.instances) {
      const vertFn = metalVertexFunctionName(effect.id);
      const { glsl: vertGlsl } = wrapMetalVertexSource(effect.source, controls);
      const expectedVertHash = `// flair-metal-hash: ${fnv1aHash(`${vertFn}\n${vertGlsl}`)}\n`;
      const existingVert = existsSync(vertPath) ? readFileSync(vertPath, "utf8") : null;
      if (existingVert?.startsWith(expectedVertHash)) cachedVertMsl = existingVert;
    }
    const cacheHit = cachedMsl !== null && (!layout.instances || cachedVertMsl !== undefined);

    const res: CompileMetalResult = cacheHit
      ? {
          ok: true,
          msl: cachedMsl!,
          functionName,
          ...(cachedVertMsl !== undefined
            ? { vertexMsl: cachedVertMsl, vertexFunctionName: metalVertexFunctionName(effect.id) }
            : {}),
          layout,
          phase,
        }
      : compileShaderToMetal(effect.source, {
          id: effect.id,
          controls,
          verify,
        });

    if (res.ok) {
      phases[phase] += 1;
      compiledEffects.push(effect);
      if (write) {
        writeIfChanged(join(shadersDir, `${effect.id}.metal`), res.msl);
        if (res.vertexMsl) {
          writeIfChanged(join(shadersDir, `${effect.id}.vert.metal`), res.vertexMsl);
        }
      }
      structChunks.push(generateSwiftEffectStruct(effect, controls, layout));
      reports.push({
        id: effect.id,
        name: effect.name,
        category: effect.category,
        swiftType,
        functionName,
        phase,
        ok: true,
        uniformByteLength: layout.byteLength,
        samplers: layout.samplers.length,
        presets: (effect.presets ?? []).length,
      });
    } else {
      reports.push({
        id: effect.id,
        name: effect.name,
        category: effect.category,
        swiftType,
        functionName,
        phase,
        ok: false,
        uniformByteLength: layout.byteLength,
        samplers: layout.samplers.length,
        presets: (effect.presets ?? []).length,
        errors: res.errors,
      });
    }
  }

  if (write) {
    // Clean up any stale .metal files when doing a full catalog export.
    if (!onlySet && existsSync(shadersDir)) {
      const expectedMetal = new Set([
        "_FlairVertex.metal",
        ...compiledEffects.map((e) => `${e.id}.metal`),
        ...compiledEffects
          .filter((e) => splitShaderStages(e.source).instanced)
          .map((e) => `${e.id}.vert.metal`),
      ]);
      for (const file of readdirSync(shadersDir)) {
        if (file.endsWith(".metal") && !expectedMetal.has(file)) {
          unlinkSync(join(shadersDir, file));
        }
      }
    }

    const catalogFileContent = `${generateSwiftCatalogRegistry(compiledEffects)}\n`;
    writeIfChanged(join(generatedDir, "FlairEffectsCatalog.swift"), catalogFileContent);

    const chunkSize = 50;
    const expectedSwiftFiles = new Set<string>(["FlairEffectsCatalog.swift"]);
    for (let i = 0; i < structChunks.length; i += chunkSize) {
      const partIndex = Math.floor(i / chunkSize) + 1;
      const fileName = `FlairEffectsPart${partIndex}.swift`;
      expectedSwiftFiles.add(fileName);
      const partContent = [
        "// GENERATED BY `@pixerate/flair` (`flair export metal`) — DO NOT EDIT BY HAND.",
        "import Foundation",
        "import simd",
        "",
        ...structChunks.slice(i, i + chunkSize),
        "",
      ].join("\n\n");
      writeIfChanged(join(generatedDir, fileName), partContent);
    }

    if (!onlySet && existsSync(generatedDir)) {
      for (const file of readdirSync(generatedDir)) {
        if (file.endsWith(".swift") && !expectedSwiftFiles.has(file)) {
          unlinkSync(join(generatedDir, file));
        }
      }
    }
  }

  const compiled = reports.filter((r) => r.ok).length;
  const failed = reports.length - compiled;

  return {
    ok: failed === 0,
    outDir,
    total: reports.length,
    compiled,
    failed,
    verifiedWithXcrun: Boolean(verify && tools.xcrunMetal),
    phases,
    effects: reports,
  };
}
