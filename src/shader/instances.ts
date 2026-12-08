import type { ControlValue } from "./controls.js";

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

export interface LiveInstanceBuffer {
  data: Float32Array;
  count: number;
}

interface GlInstanceSlot {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  capacityFloats: number;
  scratch?: Float32Array;
}

/**
 * Per-context manager for WebGL2 instanced vertex arrays, interleaved buffers,
 * and host-supplied `Float32Array` live buffers.
 */
export class InstanceStore {
  private live = new Map<string, LiveInstanceBuffer>();
  private slots = new Map<string, GlInstanceSlot>();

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
    this.live.set(name, { data, count: inferred });
  }

  getLive(name: string): LiveInstanceBuffer | undefined {
    return this.live.get(name);
  }

  clearLive() {
    this.live.clear();
  }

  /**
   * Binds the VAO for `controlName`, uploads instance data if needed, and returns
   * the resolved instance count to draw.
   */
  bind(
    gl: WebGL2RenderingContext,
    controlName: string,
    layout: InstanceLayout,
    value: ControlValue | undefined,
    fallbackCount: number,
  ): number {
    let slot = this.slots.get(controlName);
    if (!slot) {
      const vao = gl.createVertexArray();
      const vbo = gl.createBuffer();
      if (!vao || !vbo) return 0;
      slot = { vao, vbo, capacityFloats: 0 };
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
    let data: Float32Array;
    let count: number;
    if (live) {
      const maxFromData = layout.stride > 0 ? Math.floor(live.data.length / layout.stride) : live.count;
      count = Math.min(layout.max, Math.max(0, Math.min(live.count, maxFromData)));
      data = live.data;
    } else {
      const packed = packInstanceItems(layout, value, slot.scratch);
      slot.scratch = packed.data;
      data = packed.data;
      count = packed.count;
      if (count === 0 && fallbackCount > 0) {
        count = Math.min(layout.max, fallbackCount);
        const needed = count * layout.stride;
        if (needed > 0) {
          if (!slot.scratch || slot.scratch.length < needed) {
            slot.scratch = new Float32Array(needed);
          }
          for (let i = 0; i < count; i++) {
            const base = i * layout.stride;
            for (const field of layout.fields) {
              if (field.components === 1) {
                slot.scratch[base + field.offset] = field.default as number;
              } else {
                const def = field.default as number[];
                for (let c = 0; c < field.components; c++) {
                  slot.scratch[base + field.offset + c] = def[c] ?? 0;
                }
              }
            }
          }
          data = slot.scratch;
        }
      }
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
    return count;
  }

  dispose(gl: WebGL2RenderingContext) {
    for (const slot of this.slots.values()) {
      gl.deleteVertexArray(slot.vao);
      gl.deleteBuffer(slot.vbo);
    }
    this.slots.clear();
  }
}
