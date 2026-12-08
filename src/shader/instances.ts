import type { ControlDef, ControlValue } from "./controls.js";

/** Supported GLSL types for per-instance vertex attributes. */
export type InstanceFieldType = "float" | "vec2" | "vec3" | "vec4";

/** One per-item attribute declared by `in <type> <name>; // @field …` after `// @instances`. */
export interface InstanceFieldDef {
  /** GLSL attribute identifier. */
  name: string;
  /** JSON property key (matches `name`). */
  key: string;
  type: InstanceFieldType;
  /** Float components: 1 for `float`, 2–4 for `vec2`–`vec4`. */
  components: number;
  /** Offset in floats from the start of one instance. */
  offset: number;
  /** Default value when an item omits this field. */
  default: number | number[];
  /** Human-readable label (`label="…"` or humanised `name`). */
  label: string;
  /** 1-based line number of the `@field` declaration. */
  line: number;
}

/** A single item object passed to an `instances` control. */
export type InstanceItem = Record<string, number | number[]>;

/** Interleaved per-instance buffer layout parsed from `// @instances` and its `@field` lines. */
export interface InstanceLayout {
  /** Maximum number of instances allowed (`max=…`, default 1024). */
  max: number;
  /** Floats per instance (sum of field components). */
  stride: number;
  /** Bytes per instance (`stride * 4`). */
  byteStride: number;
  /** Ordered per-instance fields (at most {@link MAX_INSTANCE_FIELDS}). */
  fields: InstanceFieldDef[];
  /** Optional uniform name (or `a*b` product of uniform names) used when no host buffer/items are set. */
  countControl?: string;
  /** Optional default instance count when no items or `countControl` are set. */
  defaultCount?: number;
}

/** WebGL2 guarantees at least 16 vertex attribute slots. */
export const MAX_INSTANCE_FIELDS = 16;

export const INSTANCE_FIELD_COMPONENTS: Record<InstanceFieldType, number> = {
  float: 1,
  vec2: 2,
  vec3: 3,
  vec4: 4,
};

/** Result of splitting a shader source into shared, `// @vertex`, and `// @fragment` sections. */
export interface SplitShaderStages {
  /** True when the source declares both `// @vertex` and `// @fragment` (or either stage marker). */
  instanced: boolean;
  /** Shared header lines (with `// @instances` and `@field` lines blanked to preserve line numbers). */
  shared: string;
  /** Body of the `// @vertex` section. */
  vertex: string;
  /** Body of the `// @fragment` section. */
  fragment: string;
  /** 1-based line number where `vertex` begins (for `#line`). */
  vertexLine: number;
  /** 1-based line number where `fragment` begins (for `#line`). */
  fragmentLine: number;
  /** Total lines in the original source. */
  lineCount: number;
}

const INSTANCES_LINE = /^\s*\/\/\s*@instances\b/;
const FIELD_LINE = /^\s*in\s+(float|vec2|vec3|vec4)\s+([A-Za-z_]\w*)\s*;\s*\/\/\s*@field\b/;
const VERTEX_MARKER = /^\s*\/\/\s*@vertex\b/;
const FRAGMENT_MARKER = /^\s*\/\/\s*@fragment\b/;

/**
 * Splits a single-source instanced shader at `// @vertex` and `// @fragment`,
 * blanking `// @instances` and `in …; // @field` declarations in `shared` so
 * `#line 1` and `#line <stageLine>` keep compiler errors at exact 1-based lines.
 */
export function splitShaderStages(source: string): SplitShaderStages {
  const lines = source.split("\n");
  let vertexIdx = -1;
  let fragmentIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (vertexIdx === -1 && VERTEX_MARKER.test(line)) vertexIdx = i;
    else if (fragmentIdx === -1 && FRAGMENT_MARKER.test(line)) fragmentIdx = i;
  }
  if (vertexIdx === -1 && fragmentIdx === -1) {
    return {
      instanced: false,
      shared: source,
      vertex: "",
      fragment: source,
      vertexLine: 1,
      fragmentLine: 1,
      lineCount: lines.length,
    };
  }
  const firstMarker =
    vertexIdx !== -1 && fragmentIdx !== -1
      ? Math.min(vertexIdx, fragmentIdx)
      : Math.max(vertexIdx, fragmentIdx);

  const sharedLines = lines.slice(0, firstMarker).map((line) => {
    if (/^\s*#\s*version\b/.test(line)) return `// ${line}`;
    if (INSTANCES_LINE.test(line) || FIELD_LINE.test(line)) return "";
    return line;
  });

  let vertex = "";
  let fragment = "";
  let vertexLine = 1;
  let fragmentLine = 1;

  if (vertexIdx !== -1 && fragmentIdx !== -1) {
    if (vertexIdx < fragmentIdx) {
      vertex = lines.slice(vertexIdx + 1, fragmentIdx).join("\n");
      vertexLine = vertexIdx + 2;
      fragment = lines.slice(fragmentIdx + 1).join("\n");
      fragmentLine = fragmentIdx + 2;
    } else {
      fragment = lines.slice(fragmentIdx + 1, vertexIdx).join("\n");
      fragmentLine = fragmentIdx + 2;
      vertex = lines.slice(vertexIdx + 1).join("\n");
      vertexLine = vertexIdx + 2;
    }
  } else if (vertexIdx !== -1) {
    vertex = lines.slice(vertexIdx + 1).join("\n");
    vertexLine = vertexIdx + 2;
  } else {
    fragment = lines.slice(fragmentIdx + 1).join("\n");
    fragmentLine = fragmentIdx + 2;
  }

  return {
    instanced: true,
    shared: sharedLines.join("\n"),
    vertex,
    fragment,
    vertexLine,
    fragmentLine,
    lineCount: lines.length,
  };
}

/** The two forms a shader source takes, for refusals. */
export const SHADER_ENTRY_POINTS =
  "void mainImage(out vec4 fragColor, in vec2 fragCoord), or for an instanced sprite pass a // @vertex section with void mainVertex(out FlairVertex v, in int instanceId, in vec2 quadUv) and a // @fragment section with void mainSprite(out vec4 fragColor, in FlairFragment frag)";

/**
 * What is missing from a shader source's entry points, as a sentence, or
 * null when it has them: `mainImage`, or for an instanced source (one with
 * `// @vertex` / `// @fragment` markers) `mainVertex` in its vertex section
 * and `mainSprite` in its fragment section. Compile errors are the GPU's.
 */
export function shaderEntryProblem(source: string): string | null {
  const stages = splitShaderStages(source);
  if (!stages.instanced) {
    return /\bmainImage\s*\(/.test(source) ? null : `The shader needs ${SHADER_ENTRY_POINTS}.`;
  }
  const missing = [
    ...(/\bmainVertex\s*\(/.test(stages.vertex) ? [] : ["void mainVertex(out FlairVertex v, in int instanceId, in vec2 quadUv) in its // @vertex section"]),
    ...(/\bmainSprite\s*\(/.test(stages.fragment) ? [] : ["void mainSprite(out vec4 fragColor, in FlairFragment frag) in its // @fragment section"]),
  ];
  return missing.length ? `The instanced shader needs ${missing.join(" and ")}.` : null;
}

/**
 * `in …; // @field` lines that belong to no `// @instances` block (after
 * other code, past {@link MAX_INSTANCE_FIELDS}, or with no `// @instances`
 * at all), as errors with their 1-based lines: the stage split drops them,
 * so the shader would otherwise fail with an unexplained undeclared name.
 */
export function orphanedFieldErrors(source: string, controls: readonly ControlDef[]): { line: number; message: string }[] {
  const declared = new Set(controls.flatMap((c) => c.instances?.fields.map((f) => f.line) ?? []));
  const block = controls.find((c) => c.type === "instances");
  const errors: { line: number; message: string }[] = [];
  source.split("\n").forEach((text, i) => {
    const m = FIELD_LINE.exec(text);
    if (!m || declared.has(i + 1)) return;
    errors.push({
      line: i + 1,
      message: block
        ? `The field "${m[2]}" is not part of the // @instances ${block.name} block: put its line among the field lines that follow // @instances (only blank lines and comments may come between them; at most ${MAX_INSTANCE_FIELDS} fields).`
        : `The field "${m[2]}" has no // @instances line above it: declare the per-item data with // @instances <name>, then its in …; // @field lines.`,
    });
  });
  return errors;
}

/** Validates an `instances` control value against its layout, returning an actionable error or null. */
export function instancesProblem(layout: InstanceLayout, raw: unknown): string | null {
  if (!Array.isArray(raw) && !(raw instanceof Float32Array)) {
    return `takes an array of item objects or a flat number array (up to ${layout.max} items)`;
  }
  if (raw.length === 0) return null;

  if (raw instanceof Float32Array || typeof raw[0] === "number") {
    const arr = raw as ArrayLike<unknown>;
    if (layout.stride <= 0) return "has no declared fields";
    if (arr.length % layout.stride !== 0) {
      return `flat number array length (${arr.length}) must be a multiple of stride ${layout.stride}`;
    }
    const count = arr.length / layout.stride;
    if (count > layout.max) {
      return `has ${count} items, exceeding max=${layout.max}`;
    }
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i];
      if (typeof v !== "number" || !Number.isFinite(v)) {
        return `flat number array element ${i} must be a finite number`;
      }
    }
    return null;
  }

  if (raw.length > layout.max) {
    return `has ${raw.length} items, exceeding max=${layout.max}`;
  }

  const byKey = new Map(layout.fields.map((f) => [f.key, f]));
  const validKeys = layout.fields.map((f) => f.key).join(", ");
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return `item ${i} must be an object with fields (${validKeys})`;
    }
    for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
      const field = byKey.get(k);
      if (!field) {
        return `item ${i} has unknown field "${k}" (valid fields: ${validKeys})`;
      }
      if (field.components === 1) {
        if (typeof v !== "number" || !Number.isFinite(v)) {
          return `item ${i} field "${k}" takes a finite number`;
        }
      } else {
        if (
          !Array.isArray(v) ||
          v.length !== field.components ||
          !v.every((n) => typeof n === "number" && Number.isFinite(n))
        ) {
          return `item ${i} field "${k}" takes ${field.components} finite numbers`;
        }
      }
    }
  }
  return null;
}

/** Packs structured `InstanceItem[]` or flat `number[]` / `Float32Array` into a contiguous `Float32Array`. */
export function packInstanceItems(
  layout: InstanceLayout,
  value: ControlValue | Float32Array | undefined,
  reuse?: Float32Array,
): { data: Float32Array; count: number } {
  if (layout.stride <= 0 || !value) {
    return { data: reuse ?? new Float32Array(0), count: 0 };
  }
  if (value instanceof Float32Array) {
    const count = Math.min(layout.max, Math.floor(value.length / layout.stride));
    return { data: value, count };
  }
  if (!Array.isArray(value) || value.length === 0) {
    return { data: reuse ?? new Float32Array(0), count: 0 };
  }
  if (typeof value[0] === "number") {
    const flat = value as number[];
    const count = Math.min(layout.max, Math.floor(flat.length / layout.stride));
    const needed = count * layout.stride;
    const out = reuse && reuse.length >= needed ? reuse : new Float32Array(needed);
    for (let i = 0; i < needed; i++) {
      const n = flat[i];
      out[i] = typeof n === "number" && Number.isFinite(n) ? n : 0;
    }
    return { data: out, count };
  }

  const items = value as InstanceItem[];
  const count = Math.min(layout.max, items.length);
  const needed = count * layout.stride;
  const out = reuse && reuse.length >= needed ? reuse : new Float32Array(needed);
  for (let i = 0; i < count; i++) {
    const item = items[i] ?? {};
    const base = i * layout.stride;
    for (const field of layout.fields) {
      const raw = item[field.key];
      if (field.components === 1) {
        out[base + field.offset] =
          typeof raw === "number" && Number.isFinite(raw) ? raw : (field.default as number);
      } else {
        const arr = Array.isArray(raw) ? raw : (field.default as number[]);
        const def = field.default as number[];
        for (let c = 0; c < field.components; c++) {
          const n = arr[c];
          out[base + field.offset + c] = typeof n === "number" && Number.isFinite(n) ? n : (def[c] ?? 0);
        }
      }
    }
  }
  return { data: out, count };
}

/**
 * What an `instances` control draws: its value packed (when it fits the
 * layout; else none), or with no items, `fallbackCount` items of the
 * fields' defaults (see {@link resolveInstanceCountFromControls}).
 */
export function instanceData(
  layout: InstanceLayout,
  value: ControlValue | Float32Array | undefined,
  fallbackCount: number,
  reuse?: Float32Array,
): { data: Float32Array; count: number } {
  const fits = value !== undefined && !instancesProblem(layout, value);
  const packed = packInstanceItems(layout, fits ? value : undefined, reuse);
  if (packed.count > 0 || fallbackCount <= 0) return packed;
  const count = Math.min(layout.max, fallbackCount);
  const needed = count * layout.stride;
  if (needed <= 0) return { data: packed.data, count };
  const data = packed.data !== value && packed.data.length >= needed ? packed.data : new Float32Array(needed);
  for (let i = 0; i < count; i++) {
    const base = i * layout.stride;
    for (const field of layout.fields) {
      if (field.components === 1) {
        data[base + field.offset] = field.default as number;
      } else {
        const def = field.default as number[];
        for (let c = 0; c < field.components; c++) data[base + field.offset + c] = def[c] ?? 0;
      }
    }
  }
  return { data, count };
}

/** Compact summary of an `instances` value for agent tool responses. */
export function describeInstances(layout: InstanceLayout, value: unknown): string {
  let count = 0;
  if (value instanceof Float32Array) {
    count = layout.stride > 0 ? Math.min(layout.max, Math.floor(value.length / layout.stride)) : 0;
  } else if (Array.isArray(value) && value.length > 0) {
    count =
      typeof value[0] === "number"
        ? layout.stride > 0
          ? Math.min(layout.max, Math.floor(value.length / layout.stride))
          : 0
        : Math.min(layout.max, value.length);
  }
  return `${count} ${count === 1 ? "item" : "items"} (stride ${layout.stride} floats, max ${layout.max})`;
}

/** Evaluates `layout.countControl` against control values (supports `uCount` or `uCols*uRows`). */
export function resolveInstanceCountFromControls(
  layout: InstanceLayout,
  values: Record<string, ControlValue> | undefined,
  defaults: Map<string, ControlValue>,
): number {
  if (layout.countControl) {
    const parts = layout.countControl.split("*").map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) {
      let product = 1;
      for (const name of parts) {
        const raw = values?.[name] ?? defaults.get(name);
        const n = typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
        product *= Math.max(0, Math.round(n));
      }
      return Math.min(layout.max, product);
    }
  }
  return Math.min(layout.max, Math.max(0, layout.defaultCount ?? 0));
}

/**
 * The `instances` control `name` of `controls`, or throws a sentence naming
 * the ones there are, for `setInstances` on a renderer, frames or mount.
 */
export function requireInstancesControl(controls: readonly ControlDef[], name: string, owner = "The shader"): ControlDef {
  const control = controls.find((c) => c.name === name);
  if (control?.type === "instances" && control.instances) return control;
  const names = controls.filter((c) => c.type === "instances").map((c) => c.name);
  throw new Error(
    `${owner} has no instances control "${name}"; ${names.length ? `its instances controls are ${names.join(", ")}` : "it has none (declare one with // @instances)"}.`,
  );
}

export interface LiveInstanceBuffer {
  data: Float32Array;
  count: number;
  /** Bumped by every `setLive`, so a host refilling the same array in place is uploaded again. */
  version: number;
}

/** A string that changes whenever the GPU attribute layout of `layout` does. */
export function instanceLayoutSignature(layout: InstanceLayout): string {
  return `${layout.stride}:${layout.fields.map((f) => `${f.name}/${f.components}@${f.offset}`).join(",")}`;
}

interface GlInstanceSlot {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  /** The layout the VAO's attribute pointers were set up for. */
  signature: string;
  capacityFloats: number;
  scratch?: Float32Array;
  /** What the buffer holds now, so an unchanged value is not re-validated, re-packed or re-uploaded. */
  uploaded?: { source: unknown; version: number; fallback: number; count: number };
}

/**
 * Per-renderer manager for WebGL2 instanced vertex arrays, interleaved buffers,
 * and host-supplied `Float32Array` live buffers.
 *
 * Vertex arrays are keyed by control name and rebuilt when the control's
 * layout changes (a recompiled source, or another effect using the same
 * name), and the buffer is only uploaded when the value (by identity), the
 * live buffer or the fallback count changes. Values mutated in place are not
 * seen: pass a new array, or call {@link invalidate}.
 */
export class InstanceStore {
  private live = new Map<string, LiveInstanceBuffer>();
  private slots = new Map<string, GlInstanceSlot>();
  private liveVersion = 0;

  setLive(name: string, data: Float32Array | null, count?: number, stride?: number) {
    if (!data) {
      this.live.delete(name);
      return;
    }
    const inferred =
      count !== undefined
        ? Math.max(0, Math.floor(count))
        : stride && stride > 0
          ? Math.floor(data.length / stride)
          : data.length;
    this.live.set(name, { data, count: inferred, version: ++this.liveVersion });
  }

  getLive(name: string): LiveInstanceBuffer | undefined {
    return this.live.get(name);
  }

  clearLive() {
    this.live.clear();
  }

  /** Forgets what was uploaded, so the next `bind` uploads again (after mutating a value in place). */
  invalidate() {
    for (const slot of this.slots.values()) slot.uploaded = undefined;
  }

  /**
   * Binds the VAO for `controlName` (rebuilding it when `layout` differs from
   * the one it was made for), uploads instance data when it changed, and
   * returns the instance count to draw. `value` is the control's raw value:
   * it is checked against the layout once per new value, and the control's
   * default (no items) is used when it does not fit.
   */
  bind(
    gl: WebGL2RenderingContext,
    controlName: string,
    layout: InstanceLayout,
    value: ControlValue | Float32Array | undefined,
    fallbackCount: number,
  ): number {
    const signature = instanceLayoutSignature(layout);
    let slot = this.slots.get(controlName);
    if (slot && slot.signature !== signature) {
      gl.deleteVertexArray(slot.vao);
      gl.deleteBuffer(slot.vbo);
      this.slots.delete(controlName);
      slot = undefined;
    }
    if (!slot) {
      const vao = gl.createVertexArray();
      const vbo = gl.createBuffer();
      if (!vao || !vbo) return 0;
      slot = { vao, vbo, signature, capacityFloats: 0 };
      this.slots.set(controlName, slot);

      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      for (let i = 0; i < layout.fields.length; i++) {
        const field = layout.fields[i]!;
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, field.components, gl.FLOAT, false, layout.byteStride, field.offset * 4);
        gl.vertexAttribDivisor(i, 1);
      }
    } else {
      gl.bindVertexArray(slot.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, slot.vbo);
    }

    const live = this.live.get(controlName);
    const source = live ?? value;
    const version = live?.version ?? 0;
    const prev = slot.uploaded;
    if (prev && prev.source === source && prev.version === version && prev.fallback === fallbackCount) {
      return prev.count;
    }

    let data: Float32Array;
    let count: number;
    if (live) {
      const maxFromData = layout.stride > 0 ? Math.floor(live.data.length / layout.stride) : live.count;
      count = Math.min(layout.max, Math.max(0, Math.min(live.count, maxFromData)));
      data = live.data;
    } else {
      ({ data, count } = instanceData(layout, value, fallbackCount, slot.scratch));
      if (data !== value) slot.scratch = data;
    }

    const neededFloats = count * layout.stride;
    if (neededFloats > 0) {
      const view = data.subarray(0, neededFloats);
      if (neededFloats > slot.capacityFloats) {
        gl.bufferData(gl.ARRAY_BUFFER, view, gl.DYNAMIC_DRAW);
        slot.capacityFloats = neededFloats;
      } else {
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, view);
      }
    }
    slot.uploaded = { source, version, fallback: fallbackCount, count };
    return count;
  }

  /** Frees the vertex arrays and buffers (live buffers stay set, for the next program). */
  dispose(gl: WebGL2RenderingContext) {
    for (const slot of this.slots.values()) {
      gl.deleteVertexArray(slot.vao);
      gl.deleteBuffer(slot.vbo);
    }
    this.slots.clear();
  }
}
