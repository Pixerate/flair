import { controlValue, type ControlDef, type ControlValue } from "./controls.js";
import { SPECTRUM_BINS } from "./audio.js";
import { MAX_CLICKS, MAX_TRAIL } from "./pointer.js";
import { bindPathTexture, type PathValue } from "./path.js";
import { applyTextureSettings, type TextureSource } from "./textures.js";
import { InstanceStore, orphanedFieldErrors, resolveInstanceCountFromControls, splitShaderStages } from "./instances.js";

/**
 * Shaders are written Shadertoy-style: the source defines
 * `void mainImage(out vec4 fragColor, in vec2 fragCoord)` and may use the
 * built-in uniforms below. It is compiled as GLSL ES 3.00 (WebGL2) inside a
 * small wrapper; `#line 1` keeps compiler line numbers matching the source.
 */
export const BUILTIN_UNIFORMS = [
  { name: "iResolution", type: "vec3", doc: "viewport size in pixels (z = 1)" },
  { name: "iTime", type: "float", doc: "seconds since the shader started" },
  { name: "iTimeDelta", type: "float", doc: "seconds since the previous frame" },
  { name: "iFrame", type: "int", doc: "frame number" },
  {
    name: "iMouse",
    type: "vec4",
    doc: "xy = pointer while pressed (pixels), zw = press position (negative once released)",
  },
  {
    name: "iPointer",
    type: "vec4",
    doc: "xy = pointer while over the canvas (pixels), z = how hovered (0–1, eased), w = seconds held while pressed, minus seconds since release after (0 before any press)",
  },
  {
    name: "iClicks",
    type: "vec4",
    size: MAX_CLICKS,
    doc: "the latest clicks, newest first: xy = where (pixels), z = when (iTime seconds), w = 1 for a click, 0 for an empty slot",
  },
  {
    name: "iTrail",
    type: "vec4",
    size: MAX_TRAIL,
    doc: "where the pointer has just been over the canvas, newest first (about 30 points a second, so a second of path): xy = where (pixels), z = when (iTime seconds), w = 1 for a point, 0 for an empty slot",
  },
  {
    name: "iAudio",
    type: "vec4",
    doc: "the sound (see setAudioSource): x = level (loudness 0–1), y = bass, z = mid, w = treble (0–1, smoothed); all zero with no audio",
  },
  {
    name: "iSpectrum",
    type: "vec4",
    size: SPECTRUM_BINS / 4,
    doc: "64 log-spaced frequency bins (about 30 Hz to 16 kHz), 0–1, four to a vec4, low to high: bin i is iSpectrum[i / 4][i % 4]",
  },
  {
    name: "iBeat",
    type: "float",
    doc: "seconds since the last beat (an onset on the bass), -1 before the first; 0 like every audio uniform when there is no audio at all",
  },
  {
    name: "iScroll",
    type: "vec4",
    doc: "scrolling: x = the canvas's progress through the viewport (0 as its top enters at the bottom, 1 as its bottom leaves at the top), y = page scroll (0–1), z = velocity (viewport heights per second, + down, smoothed), w = 1 while scrolling, easing to 0; all zero where nothing scrolls",
  },
  ...Array.from({ length: 8 }, (_, i) => ({
    name: `iFootage${i + 1}`,
    type: "sampler2D" as const,
    doc: `additional footage frame ${i + 1} for multi-frame video shaders (falls back to the first image control when unset)`,
  })),
] as const;

const PRELUDE = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 iResolution;
uniform float iTime;
uniform float iTimeDelta;
uniform int iFrame;
uniform vec4 iMouse;
uniform vec4 iPointer;
uniform vec4 iClicks[${MAX_CLICKS}];
uniform vec4 iTrail[${MAX_TRAIL}];
uniform vec4 iAudio;
uniform vec4 iSpectrum[${SPECTRUM_BINS / 4}];
uniform float iBeat;
uniform vec4 iScroll;
uniform sampler2D iFootage1;
uniform sampler2D iFootage2;
uniform sampler2D iFootage3;
uniform sampler2D iFootage4;
uniform sampler2D iFootage5;
uniform sampler2D iFootage6;
uniform sampler2D iFootage7;
uniform sampler2D iFootage8;
out vec4 flair_FragColor;
`;

const EPILOGUE = `
void main() {
  vec4 flair_color = vec4(0.0, 0.0, 0.0, 1.0);
  mainImage(flair_color, gl_FragCoord.xy);
  flair_FragColor = vec4(flair_color.rgb, clamp(flair_color.a, 0.0, 1.0));
}
`;

/** A full-screen triangle from `gl_VertexID` alone: no buffers or attributes. */
export const VERTEX_SOURCE = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

/** One compiler message, mapped back to the user's source. */
export interface CompileError {
  /** 1-based line in the user's source (0 when the driver gave none, or it is outside the source). */
  line: number;
  message: string;
}

/** A linked program and the uniform locations `drawFrame` sets. */
export interface CompiledShader {
  program: WebGLProgram;
  builtins: Record<string, WebGLUniformLocation | null>;
  uniforms: Map<string, WebGLUniformLocation | null>;
  instanced?: boolean;
  instanceControl?: ControlDef;
  footage?: boolean;
}

export type CompileResult =
  { ok: true; shader: CompiledShader } | { ok: false; errors: CompileError[] };

/** Thrown by the APIs that cannot carry on without a program (`ShaderFrames`, `recordGif`). */
export class ShaderCompileError extends Error {
  readonly errors: CompileError[];

  constructor(errors: CompileError[]) {
    super(formatCompileError(errors));
    this.name = "ShaderCompileError";
    this.errors = errors;
  }
}

/** "The shader does not compile (line 3): 'x' : undeclared identifier", from the first error. */
export function formatCompileError(errors: CompileError[]): string {
  const first = errors[0];
  return `The shader does not compile${first?.line ? ` (line ${first.line})` : ""}: ${first?.message ?? "unknown error"}`;
}

/** The complete GLSL ES 3.00 fragment shader for a `mainImage` source. */
export function wrapSource(source: string): string {
  // `#line 1` must follow the prelude; drop a user `#version` (the wrapper owns it).
  return `${PRELUDE}#line 1\n${source.replace(/^\s*#version[^\n]*/m, "")}\n${EPILOGUE}`;
}

const INSTANCED_VERTEX_UNIFORMS = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 iResolution;
uniform float iTime;
uniform float iTimeDelta;
uniform int iFrame;
uniform vec4 iMouse;
uniform vec4 iPointer;
uniform vec4 iClicks[${MAX_CLICKS}];
uniform vec4 iTrail[${MAX_TRAIL}];
uniform vec4 iAudio;
uniform vec4 iSpectrum[${SPECTRUM_BINS / 4}];
uniform float iBeat;
uniform vec4 iScroll;
struct FlairVertex {
  vec2 position;
  float depth;
  float w;
  vec2 uv;
  vec4 color;
  vec4 data;
};
out vec2 flair_vUv;
out vec4 flair_vColor;
out vec4 flair_vData;
`;

const INSTANCED_VERTEX_EPILOGUE = `
void main() {
  vec2 quadUvs[6] = vec2[6](
    vec2(0.0, 0.0), vec2(1.0, 0.0), vec2(0.0, 1.0),
    vec2(1.0, 0.0), vec2(1.0, 1.0), vec2(0.0, 1.0)
  );
  vec2 quadUv = quadUvs[gl_VertexID];
  FlairVertex v;
  v.position = quadUv * iResolution.xy;
  v.depth = 0.0;
  v.w = 1.0;
  v.uv = quadUv;
  v.color = vec4(1.0);
  v.data = vec4(0.0);
  mainVertex(v, gl_InstanceID, quadUv);
  float w = abs(v.w) > 1e-6 ? v.w : 1.0;
  vec2 ndc = vec2(
    (v.position.x / max(iResolution.x, 1.0)) * 2.0 - 1.0,
    1.0 - (v.position.y / max(iResolution.y, 1.0)) * 2.0
  );
  gl_Position = vec4(ndc * w, clamp(v.depth, -1.0, 1.0) * w, w);
  flair_vUv = v.uv;
  flair_vColor = v.color;
  flair_vData = v.data;
}
`;

const INSTANCED_FRAGMENT_STRUCT = `
struct FlairFragment {
  vec2 uv;
  vec4 color;
  vec4 data;
  vec2 fragCoord;
};
in vec2 flair_vUv;
in vec4 flair_vColor;
in vec4 flair_vData;
`;

const INSTANCED_FRAGMENT_EPILOGUE = `
void main() {
  vec4 flair_color = vec4(0.0);
  FlairFragment frag;
  frag.uv = flair_vUv;
  frag.color = flair_vColor;
  frag.data = flair_vData;
  frag.fragCoord = vec2(gl_FragCoord.x, iResolution.y - gl_FragCoord.y);
  mainSprite(flair_color, frag);
  flair_FragColor = vec4(flair_color.rgb, clamp(flair_color.a, 0.0, 1.0));
}
`;

/** The complete GLSL ES 3.00 vertex shader for an instanced `// @vertex` + `// @fragment` source. */
export function wrapInstancedVertexSource(source: string, instanceControl?: ControlDef): string {
  const stages = splitShaderStages(source);
  const fields = instanceControl?.instances?.fields ?? [];
  const attrDecls = fields
    .map((f, i) => `layout(location = ${i}) in ${f.type} ${f.name};`)
    .join("\n");
  return `${INSTANCED_VERTEX_UNIFORMS}${attrDecls ? `${attrDecls}\n` : ""}#line 1\n${stages.shared}\n#line ${stages.vertexLine}\n${stages.vertex}\n${INSTANCED_VERTEX_EPILOGUE}`;
}

/** The complete GLSL ES 3.00 fragment shader for an instanced `// @vertex` + `// @fragment` source. */
export function wrapInstancedFragmentSource(source: string): string {
  const stages = splitShaderStages(source);
  return `${PRELUDE}${INSTANCED_FRAGMENT_STRUCT}#line 1\n${stages.shared}\n#line ${stages.fragmentLine}\n${stages.fragment}\n${INSTANCED_FRAGMENT_EPILOGUE}`;
}

/** Turns a driver log ("ERROR: 0:12: 'foo' : undeclared identifier") into line-numbered errors. */
export function parseCompileLog(log: string, lineCount: number): CompileError[] {
  const errors: CompileError[] = [];
  for (const raw of log.split("\n")) {
    const text = raw.trim();
    if (!text) continue;
    const m = /^(?:ERROR|WARNING):\s*\d+:(\d+):\s*(.*)$/.exec(text);
    if (m) {
      const line = Number(m[1]);
      errors.push({ line: line >= 1 && line <= lineCount ? line : 0, message: m[2]!.trim() });
    } else if (!/^\W*$/.test(text)) {
      errors.push({ line: 0, message: text.replace(/^ERROR:\s*/, "") });
    }
  }
  if (!errors.length) errors.push({ line: 0, message: "The shader did not compile." });
  // Drivers often repeat the same error.
  const seen = new Set<string>();
  return errors.filter((e) => {
    const key = `${e.line}:${e.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

let vertexCache = new WeakMap<WebGL2RenderingContext, WebGLShader>();
let defaultInstanceStores = new WeakMap<WebGL2RenderingContext, InstanceStore>();
const defaultsByControls = new WeakMap<ControlDef[], Map<string, ControlValue>>();

/** The controls' defaults by name, made once per controls array (drawn every frame). */
function controlDefaults(controls: ControlDef[]): Map<string, ControlValue> {
  let defaults = defaultsByControls.get(controls);
  if (!defaults) {
    defaults = new Map(controls.map((c) => [c.name, c.default]));
    defaultsByControls.set(controls, defaults);
  }
  return defaults;
}

function vertexShader(gl: WebGL2RenderingContext): WebGLShader {
  let vs = vertexCache.get(gl);
  if (!vs) {
    vs = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(vs, VERTEX_SOURCE);
    gl.compileShader(vs);
    vertexCache.set(gl, vs);
  }
  return vs;
}

/**
 * Links a complete GLSL ES 3.00 fragment shader (not a `mainImage` source)
 * with the full-screen triangle, for Flair's own passes (copies,
 * composites). Throws with the driver's log when it does not compile:
 * these sources are Flair's, so that is a bug, not a user error.
 */
export function linkUtilityProgram(gl: WebGL2RenderingContext, fragment: string): WebGLProgram {
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  if (!fs) throw new Error("WebGL could not create a shader (the context may be lost).");
  gl.shaderSource(fs, fragment);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(fs);
    gl.deleteShader(fs);
    throw new Error(`Flair's own shader did not compile: ${log}`);
  }
  const program = gl.createProgram()!;
  gl.attachShader(program, vertexShader(gl));
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Flair's own shader did not link: ${gl.getProgramInfoLog(program)}`);
  return program;
}

/** Forgets cached GL objects. Call it after a context loss, before compiling on the restored context. */
export function resetGlCaches() {
  vertexCache = new WeakMap();
  defaultInstanceStores = new WeakMap();
}

/**
 * Compiles and links a `mainImage` source. Errors come back with lines in
 * the user's source, never thrown. `controls` (from `parseControls`) says
 * which uniform locations to look up.
 */
export function compileShader(
  gl: WebGL2RenderingContext,
  source: string,
  controls: ControlDef[],
): CompileResult {
  const lineCount = source.split("\n").length;
  if (gl.isContextLost()) {
    return {
      ok: false,
      errors: [
        {
          line: 0,
          message:
            "The graphics context was lost; reload the page if the preview does not come back.",
        },
      ],
    };
  }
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
    const orphaned = orphanedFieldErrors(source, controls);
    if (orphaned.length) return { ok: false, errors: orphaned };
    const instanceControl = controls.find((c) => c.type === "instances");
    const vs = gl.createShader(gl.VERTEX_SHADER);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return {
        ok: false,
        errors: [{ line: 0, message: "WebGL could not create a shader (the context may be lost)." }],
      };
    }
    gl.shaderSource(vs, wrapInstancedVertexSource(source, instanceControl));
    gl.compileShader(vs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
      const errors = parseCompileLog(gl.getShaderInfoLog(vs) ?? "", lineCount);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return { ok: false, errors };
    }
    gl.shaderSource(fs, wrapInstancedFragmentSource(source));
    gl.compileShader(fs);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      const errors = parseCompileLog(gl.getShaderInfoLog(fs) ?? "", lineCount);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return { ok: false, errors };
    }
    const program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const errors = parseCompileLog(gl.getProgramInfoLog(program) ?? "", lineCount);
      gl.deleteProgram(program);
      return { ok: false, errors };
    }
    const builtins: CompiledShader["builtins"] = {};
    for (const u of BUILTIN_UNIFORMS) builtins[u.name] = gl.getUniformLocation(program, u.name);
    const uniforms = new Map(
      controls
        .filter((c) => c.type !== "instances")
        .map((c) => [c.name, gl.getUniformLocation(program, c.name)] as const),
    );
    return {
      ok: true,
      shader: { program, builtins, uniforms, instanced: true, instanceControl },
    };
  }
  if (!/\bmainImage\s*\(/.test(source)) {
    return {
      ok: false,
      errors: [
        { line: 0, message: "Define void mainImage(out vec4 fragColor, in vec2 fragCoord)." },
      ],
    };
  }
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  if (!fs) {
    return {
      ok: false,
      errors: [{ line: 0, message: "WebGL could not create a shader (the context may be lost)." }],
    };
  }
  gl.shaderSource(fs, wrapSource(source));
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    const errors = parseCompileLog(gl.getShaderInfoLog(fs) ?? "", lineCount);
    gl.deleteShader(fs);
    return { ok: false, errors };
  }
  const program = gl.createProgram()!;
  gl.attachShader(program, vertexShader(gl));
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const errors = parseCompileLog(gl.getProgramInfoLog(program) ?? "", lineCount);
    gl.deleteProgram(program);
    return { ok: false, errors };
  }
  const builtins: CompiledShader["builtins"] = {};
  for (const u of BUILTIN_UNIFORMS) builtins[u.name] = gl.getUniformLocation(program, u.name);
  const uniforms = new Map(
    controls.map((c) => [c.name, gl.getUniformLocation(program, c.name)] as const),
  );
  const footage = /\biFootage[1-8]\b/.test(source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ""));
  return { ok: true, shader: { program, builtins, uniforms, ...(footage ? { footage: true } : {}) } };
}

const NO_CLICKS = new Float32Array(MAX_CLICKS * 4);
const NO_TRAIL = new Float32Array(MAX_TRAIL * 4);
const NO_SPECTRUM = new Float32Array(SPECTRUM_BINS);

/** What one frame shows: its size in pixels, its time, the pointer, the sound and the scroll. */
export interface FrameState {
  width: number;
  height: number;
  /** `iTime`, in seconds. */
  time: number;
  /** `iTimeDelta`, in seconds. */
  delta: number;
  /** `iFrame`. */
  frame: number;
  /** `iMouse`, Shadertoy semantics. */
  mouse: [number, number, number, number];
  /** `iPointer` (default all zero: nobody is pointing). */
  pointer?: readonly [number, number, number, number];
  /** `iClicks`: {@link MAX_CLICKS} × (x, y, time, 1), newest first (default none; see `clicksUniform`). */
  clicks?: Float32Array;
  /** `iTrail`: {@link MAX_TRAIL} × (x, y, time, 1), newest first (default none; see `trailUniform`). */
  trail?: Float32Array;
  /** `iAudio`: level, bass, mid, treble (default all zero: no audio). */
  audio?: readonly [number, number, number, number];
  /** `iSpectrum`: {@link SPECTRUM_BINS} values, 0–1, low to high (default all zero). */
  spectrum?: Float32Array;
  /** `iBeat`: seconds since the last beat, -1 before the first (default 0, with no audio at all). */
  beat?: number;
  /** `iScroll`: progress, page, velocity, scrolling (default all zero: nothing scrolls it). */
  scroll?: readonly [number, number, number, number];
}

/**
 * Draws one frame of a compiled shader into the bound framebuffer, from (0, 0).
 * Image controls are bound to texture units 0, 1, … in source order, with
 * textures from `textures` (a {@link TextureCache} for the same context): a
 * control's live source when it has one, else its URL's image. Without
 * `textures` they sample nothing.
 *
 * An instanced shader's sprites come from `instances` (one store per
 * renderer; without one, a store shared by the context), and blend over
 * the target, which is first cleared to `clear` (`false` keeps what is
 * there). Sprites leave premultiplied colour in the target.
 */
export function drawFrame(
  gl: WebGL2RenderingContext,
  shader: CompiledShader,
  controls: ControlDef[],
  values: Record<string, ControlValue> | undefined,
  state: FrameState,
  textures?: TextureSource,
  instances?: InstanceStore,
  clear: readonly [number, number, number, number] | false = [0, 0, 0, 0],
) {
  gl.viewport(0, 0, state.width, state.height);
  gl.useProgram(shader.program);
  const b = shader.builtins;
  if (b.iResolution) gl.uniform3f(b.iResolution, state.width, state.height, 1);
  if (b.iTime) gl.uniform1f(b.iTime, state.time);
  if (b.iTimeDelta) gl.uniform1f(b.iTimeDelta, state.delta);
  if (b.iFrame) gl.uniform1i(b.iFrame, state.frame);
  if (b.iMouse) gl.uniform4f(b.iMouse, ...state.mouse);
  if (b.iPointer) gl.uniform4f(b.iPointer, ...(state.pointer ?? [0, 0, 0, 0]));
  if (b.iClicks) gl.uniform4fv(b.iClicks, state.clicks ?? NO_CLICKS);
  if (b.iTrail) gl.uniform4fv(b.iTrail, state.trail ?? NO_TRAIL);
  if (b.iAudio) gl.uniform4f(b.iAudio, ...(state.audio ?? ([0, 0, 0, 0] as const)));
  if (b.iSpectrum) gl.uniform4fv(b.iSpectrum, state.spectrum ?? NO_SPECTRUM);
  if (b.iBeat) gl.uniform1f(b.iBeat, state.beat ?? 0);
  if (b.iScroll) gl.uniform4f(b.iScroll, ...(state.scroll ?? ([0, 0, 0, 0] as const)));
  let unit = 0;
  for (const control of controls) {
    const loc = shader.uniforms.get(control.name);
    if (!loc) continue;
    const v = controlValue(control, values);
    switch (control.type) {
      case "float":
        gl.uniform1f(loc, v as number);
        break;
      case "int":
        gl.uniform1i(loc, Math.round(v as number));
        break;
      case "bool":
        gl.uniform1i(loc, v ? 1 : 0);
        break;
      case "vec2":
        gl.uniform2fv(loc, v as number[]);
        break;
      case "vec3":
        gl.uniform3fv(loc, v as number[]);
        break;
      case "vec4":
        gl.uniform4fv(loc, v as number[]);
        break;
      case "sampler2D": {
        gl.activeTexture(gl.TEXTURE0 + unit);
        const live = textures?.liveTexture?.(control.name);
        const texture = (live === undefined ? textures?.texture(v as string) : live) ?? null;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        if (texture && control.texture) applyTextureSettings(gl, control.texture);
        gl.uniform1i(loc, unit++);
        break;
      }
      case "path": {
        gl.activeTexture(gl.TEXTURE0 + unit);
        bindPathTexture(gl, v as PathValue, control.path?.fit ?? "contain", control.path?.margin ?? 0.1);
        gl.uniform1i(loc, unit++);
        break;
      }
    }
  }
  // Multi-frame video shaders read iFootage1..iFootage8 alongside their primary image control.
  if (shader.footage) {
    const firstImage = controls.find((c) => c.type === "sampler2D");
    const fallback = firstImage
      ? (textures?.liveTexture?.(firstImage.name) ?? textures?.texture(controlValue(firstImage, values) as string)) ?? null
      : null;
    for (let k = 1; k <= 8; k++) {
      const loc = b[`iFootage${k}`];
      if (!loc) continue;
      gl.activeTexture(gl.TEXTURE0 + unit);
      const live = textures?.liveTexture?.(`iFootage${k}`);
      const texture = (live === undefined ? fallback : live) ?? null;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (texture) applyTextureSettings(gl, firstImage?.texture ?? { filter: "linear", wrap: "clamp" });
      gl.uniform1i(loc, unit++);
    }
  }
  if (shader.instanced) {
    // Sprites blend over what is in the target, so start from a clean one unless asked to keep it.
    if (clear !== false) {
      gl.clearColor(...clear);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    const instCtrl = shader.instanceControl ?? controls.find((c) => c.type === "instances");
    let count = 0;
    if (instCtrl?.instances) {
      let store = instances;
      if (!store) {
        store = defaultInstanceStores.get(gl);
        if (!store) {
          store = new InstanceStore();
          defaultInstanceStores.set(gl, store);
        }
      }
      const fallbackCount = resolveInstanceCountFromControls(instCtrl.instances, values, controlDefaults(controls));
      // The raw value: the store checks it against the layout only when it changes.
      count = store.bind(gl, instCtrl.name, instCtrl.instances, values?.[instCtrl.name], fallbackCount);
    }
    if (count > 0) {
      const wasBlend = gl.isEnabled(gl.BLEND);
      const prevBlend = wasBlend
        ? [
            gl.getParameter(gl.BLEND_SRC_RGB) as number,
            gl.getParameter(gl.BLEND_DST_RGB) as number,
            gl.getParameter(gl.BLEND_SRC_ALPHA) as number,
            gl.getParameter(gl.BLEND_DST_ALPHA) as number,
          ]
        : null;
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
      if (prevBlend) {
        gl.blendFuncSeparate(prevBlend[0]!, prevBlend[1]!, prevBlend[2]!, prevBlend[3]!);
      } else {
        gl.disable(gl.BLEND);
      }
    }
    gl.bindVertexArray(null);
    return;
  }
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/**
 * Has the blender premultiply what shaders write (`rgb * a`, `a`), so their
 * straight-alpha output lands right in a premultiplied drawing buffer
 * ({@link createContext} with `premultiplied`). Every draw replaces the
 * pixel, as without blending. `false` turns blending off again.
 */
export function premultiplyOutput(gl: WebGL2RenderingContext, on = true) {
  if (!on) {
    gl.disable(gl.BLEND);
    return;
  }
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ZERO, gl.ONE, gl.ZERO);
}

/**
 * A WebGL2 context set up for full-screen fragment shaders: opaque by default,
 * no depth, stencil or antialiasing. `preserveDrawingBuffer` keeps the last
 * frame readable after the task that drew it (for captures). `alpha` enables a
 * transparent drawing buffer for overlay shaders. `premultiplied` makes that
 * buffer premultiplied, for a canvas shown on the page: Safari shows a
 * straight-alpha WebGL canvas as if it were premultiplied, so faint pixels
 * come out bright. Whoever draws into it must premultiply (see
 * {@link premultiplyOutput}). Null without WebGL2.
 */
export function createContext(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  preserveDrawingBuffer = false,
  alpha = false,
  premultiplied = false,
): WebGL2RenderingContext | null {
  return canvas.getContext("webgl2", {
    alpha,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: alpha && premultiplied,
    preserveDrawingBuffer,
    powerPreference: "high-performance",
  }) as WebGL2RenderingContext | null;
}
