import { imageUrls, parseControls, type ControlDef, type ControlValue } from "./controls.js";
import {
  compileShader,
  createContext,
  drawFrame,
  resetGlCaches,
  type CompiledShader,
} from "./program.js";
import { TextureCache } from "./textures.js";
import { InstanceStore } from "./instances.js";

/** Controls a registered thumbnail. */
export interface ThumbnailHandle {
  /** Shows another source or other values. A new source is recompiled; new values only redraw. */
  update(source: string, values?: Record<string, ControlValue>): void;
  /** With reduced motion, a hovered thumbnail animates and the others hold a still frame. */
  setHovered(hovered: boolean): void;
  /** Stops drawing into the canvas and frees its program. */
  dispose(): void;
}

export interface ThumbnailPoolOptions {
  /** Size of the shared render canvas (default 480 × 270). Thumbnails are drawn at most this large, then scaled. */
  renderWidth?: number;
  renderHeight?: number;
  /** Animation rate (default 30). */
  fps?: number;
  /** `iTime` of the still frame shown with reduced motion or hover-only mode (default 2). */
  stillTime?: number;
  /** Hold still frames unless hovered (default: the `prefers-reduced-motion` media query). */
  reducedMotion?: boolean;
  /** Only animate hovered thumbnails, holding `stillTime` on all others (default false). */
  hoverOnly?: boolean;
  /** Animation policy: `"always"` (animate all visible), `"hover"` (only animate hovered), or `"reduced-motion"` (default: follow `reducedMotion` / `prefers-reduced-motion`). */
  animateMode?: "always" | "hover" | "reduced-motion";
  /** Enable a transparent WebGL drawing buffer and clear each thumbnail canvas before copying (default false). */
  alpha?: boolean;
}

/** How one thumbnail plays. */
export interface ThumbnailOptions {
  /**
   * Seconds the shader takes to build up before it settles (a catalog
   * effect's `build`). The thumbnail plays it from the start each time it
   * comes into view, rests built for a moment, then plays it again, and its
   * still frame is the built picture.
   */
  build?: number;
  /**
   * Values that show the picture before the effect (a catalog effect's
   * `before`, like `{ uAmount: 0 }`): the thumbnail is split, the left half
   * drawn with these over its values, the right half as the effect, with a
   * divider between. For effects that only read beside the original, such as
   * colour grades.
   */
  before?: Record<string, ControlValue>;
}

/** Seconds a thumbnail that builds up rests built before it plays again. */
const BUILT_REST = 2;

interface Entry {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  source: string;
  values?: Record<string, ControlValue>;
  controls: ControlDef[];
  shader: CompiledShader | null;
  /** Its own instance buffers: thumbnails share a context, and effects reuse control names with other layouts. */
  instances?: InstanceStore;
  failed: boolean;
  dirty: boolean;
  visible: boolean;
  hovered: boolean;
  build?: number;
  before?: Record<string, ControlValue>;
  /** When its own clock started (`performance.now()` ms), for a thumbnail that builds up; null until it next shows. */
  since: number | null;
  onStatus?: (ok: boolean) => void;
}

/**
 * Animated thumbnails from a single WebGL context. Browsers cap live WebGL
 * contexts (about 16), so a gallery cannot give every card its own: the pool
 * renders each visible thumbnail in turn on one hidden canvas and copies the
 * frame into the thumbnail's own 2D canvas, cropped to its aspect ratio like
 * `object-fit: cover`. Thumbnails off screen (by `IntersectionObserver`) cost
 * nothing, and programs compile once per source.
 *
 * Nothing is created until the first `register`.
 */
export class ThumbnailPool {
  private readonly renderWidth: number;
  private readonly renderHeight: number;
  private readonly interval: number;
  private readonly fps: number;
  private readonly stillTime: number;
  private readonly reducedMotion: boolean;
  private readonly alpha: boolean;
  private readonly entries = new Set<Entry>();
  private readonly byCanvas = new WeakMap<Element, Entry>();
  private observer: IntersectionObserver | null | undefined;
  private glCanvas: HTMLCanvasElement | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private textures: TextureCache | null = null;
  private raf = 0;
  private last = 0;
  private start: number | null = null;

  constructor(options: ThumbnailPoolOptions = {}) {
    this.renderWidth = options.renderWidth ?? 480;
    this.renderHeight = options.renderHeight ?? 270;
    this.fps = options.fps ?? 30;
    this.interval = 1000 / this.fps;
    this.stillTime = options.stillTime ?? 2;
    this.alpha = Boolean(options.alpha);
    const mode = options.animateMode ?? (options.hoverOnly ? "hover" : "reduced-motion");
    this.reducedMotion =
      mode === "hover"
        ? true
        : mode === "always"
          ? false
          : (options.reducedMotion ??
            (typeof matchMedia !== "undefined" &&
              matchMedia("(prefers-reduced-motion: reduce)").matches));
  }

  /**
   * Starts drawing `source` into `canvas`, which should be sized with CSS; its
   * drawing buffer follows its CSS size and the device pixel ratio (up to 2).
   * `onStatus` hears whether the source compiled (and `false` without WebGL2).
   */
  register(
    canvas: HTMLCanvasElement,
    source: string,
    values?: Record<string, ControlValue>,
    onStatus?: (ok: boolean) => void,
    options: ThumbnailOptions = {},
  ): ThumbnailHandle {
    const observer = this.intersection();
    const entry: Entry = {
      canvas,
      ctx: canvas.getContext("2d")!,
      source,
      values,
      controls: [],
      shader: null,
      failed: false,
      dirty: true,
      visible: observer === null,
      hovered: false,
      build: options.build && options.build > 0 ? options.build : undefined,
      before: options.before && Object.keys(options.before).length ? options.before : undefined,
      since: null,
      onStatus,
    };
    this.entries.add(entry);
    this.byCanvas.set(canvas, entry);
    observer?.observe(canvas);
    if (!this.context()) onStatus?.(false);
    this.schedule();
    return {
      update: (nextSource, nextValues) => {
        if (nextSource !== entry.source) {
          this.release(entry);
          entry.source = nextSource;
          entry.failed = false;
        }
        entry.values = nextValues;
        entry.dirty = true;
        this.retainTextures();
        this.schedule();
      },
      setHovered: (hovered) => {
        // With reduced motion, a hovered thumbnail that builds up plays from the start.
        if (hovered && !entry.hovered && this.reducedMotion) entry.since = null;
        entry.hovered = hovered;
        entry.dirty = true;
        this.schedule();
      },
      dispose: () => {
        observer?.unobserve(canvas);
        this.entries.delete(entry);
        this.byCanvas.delete(canvas);
        this.release(entry);
        this.retainTextures();
      },
    };
  }

  /** The number of registered thumbnails. */
  get size(): number {
    return this.entries.size;
  }

  private intersection(): IntersectionObserver | null {
    if (this.observer !== undefined) return this.observer;
    this.observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            (records) => {
              for (const r of records) {
                const entry = this.byCanvas.get(r.target);
                if (!entry) continue;
                entry.visible = r.isIntersecting;
                if (entry.visible) entry.dirty = true;
                // One that builds up starts over each time it comes into view.
                else entry.since = null;
              }
              this.schedule();
            },
            { rootMargin: "100px" },
          );
    return this.observer;
  }

  private context(): WebGL2RenderingContext | null {
    if (this.gl && !this.gl.isContextLost()) return this.gl;
    const canvas = document.createElement("canvas");
    canvas.width = this.renderWidth;
    canvas.height = this.renderHeight;
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      for (const entry of this.entries) {
        entry.shader = null;
        // Its buffers went with the context.
        entry.instances = undefined;
      }
      this.textures?.dispose();
    });
    canvas.addEventListener("webglcontextrestored", () => {
      resetGlCaches();
      if (this.gl) this.textures = this.textureCache(this.gl);
      for (const entry of this.entries) entry.dirty = true;
      this.schedule();
    });
    resetGlCaches();
    this.glCanvas = canvas;
    this.gl = createContext(canvas, false, this.alpha);
    this.textures = this.gl && this.textureCache(this.gl);
    return this.gl;
  }

  private textureCache(gl: WebGL2RenderingContext): TextureCache {
    return new TextureCache(gl, (url) => {
      // A thumbnail showing the image redraws with it.
      for (const entry of this.entries) {
        if (imageUrls(entry.controls, entry.values).includes(url)) entry.dirty = true;
      }
      this.schedule();
    });
  }

  /** Frees the textures no thumbnail shows any more. */
  private retainTextures() {
    this.textures?.retain(
      [...this.entries].flatMap((entry) => imageUrls(entry.controls, entry.values)),
    );
  }

  private release(entry: Entry) {
    if (entry.shader) this.gl?.deleteProgram(entry.shader.program);
    entry.shader = null;
    if (entry.instances && this.gl) entry.instances.dispose(this.gl);
    entry.instances = undefined;
  }

  private compile(entry: Entry, gl: WebGL2RenderingContext) {
    entry.controls = parseControls(entry.source);
    const result = compileShader(gl, entry.source, entry.controls);
    entry.shader = result.ok ? result.shader : null;
    entry.failed = !result.ok;
    entry.onStatus?.(result.ok);
  }

  private renderEntry(entry: Entry, gl: WebGL2RenderingContext, time: number) {
    if (!entry.shader && !entry.failed) this.compile(entry, gl);
    if (!entry.shader) return;
    sizeCanvas(entry.canvas);
    // Fill the thumbnail the way `object-fit: cover` would, at its aspect ratio.
    const aspect = entry.canvas.width / entry.canvas.height;
    const w = Math.min(this.renderWidth, Math.round(this.renderHeight * aspect));
    const h = Math.min(this.renderHeight, Math.round(w / aspect));
    const draw = (values: Record<string, ControlValue> | undefined) =>
      drawFrame(
        gl,
        entry.shader!,
        entry.controls,
        values,
        {
          width: w,
          height: h,
          time,
          delta: this.interval / 1000,
          frame: Math.floor(time * this.fps),
          mouse: [0, 0, 0, 0],
          // A hovered thumbnail is pointed at in its middle, for effects that answer hovers.
          pointer: [w / 2, h / 2, entry.hovered ? 1 : 0, 0],
        },
        this.textures ?? undefined,
        entry.shader!.instanced ? (entry.instances ??= new InstanceStore()) : undefined,
        [0, 0, 0, this.alpha ? 0 : 1],
      );
    // The GL canvas's drawing buffer is valid until this task ends; copy each frame as it is drawn.
    // WebGL draws from the bottom left, so the frame sits at the bottom of the canvas.
    const copy = (part: number) => {
      const cw = entry.canvas.width;
      entry.ctx.drawImage(this.glCanvas!, 0, this.renderHeight - h, w * part, h, 0, 0, cw * part, entry.canvas.height);
    };
    if (this.alpha) {
      entry.ctx.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
    }
    draw(entry.values);
    copy(1);
    if (entry.before) {
      // Before on the left, the effect on the right.
      draw({ ...entry.values, ...entry.before });
      if (this.alpha) entry.ctx.clearRect(0, 0, entry.canvas.width / 2, entry.canvas.height);
      copy(0.5);
      drawDivider(entry.ctx, entry.canvas.width / 2, entry.canvas.height);
    }
    entry.dirty = false;
  }

  private schedule() {
    if (!this.raf && this.entries.size) this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    const gl = this.context();
    if (!gl) return;
    this.start ??= now;
    const animate = now - this.last >= this.interval;
    const time = (now - this.start) / 1000;
    let keepGoing = false;
    // Compiling is the slow part, so a row of thumbnails scrolling into view compiles one per frame.
    let compiles = 1;
    for (const entry of this.entries) {
      if (!entry.visible) continue;
      if (!entry.shader && !entry.failed) {
        if (!compiles) {
          keepGoing = true;
          continue;
        }
        compiles--;
      }
      const moving = !this.reducedMotion || entry.hovered;
      if (entry.dirty || (moving && animate)) {
        this.renderEntry(entry, gl, moving ? this.timeOf(entry, now, time) : (entry.build ?? this.stillTime));
      }
      if (moving && entry.shader) keepGoing = true;
    }
    if (animate) this.last = now;
    if (keepGoing) this.schedule();
  };

  /** The `iTime` to draw an entry at: the pool's clock, or for one that builds up its own, replaying. */
  private timeOf(entry: Entry, now: number, time: number): number {
    if (entry.build === undefined) return time;
    entry.since ??= now;
    return ((now - entry.since) / 1000) % (entry.build + BUILT_REST);
  }
}

function sizeCanvas(canvas: HTMLCanvasElement) {
  // The layout size, not the bounding box: a rotated or scaled canvas keeps its own proportions.
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(canvas.clientWidth * ratio));
  const h = Math.max(1, Math.round(canvas.clientHeight * ratio));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

let shared: ThumbnailPool | null = null;

/** The pool `registerThumbnail` uses, created on first use. */
export function sharedThumbnailPool(): ThumbnailPool {
  shared ??= new ThumbnailPool();
  return shared;
}

/** Registers a thumbnail with the shared pool. See {@link ThumbnailPool.register}. */
export function registerThumbnail(
  canvas: HTMLCanvasElement,
  source: string,
  values?: Record<string, ControlValue>,
  onStatus?: (ok: boolean) => void,
  options?: ThumbnailOptions,
): ThumbnailHandle {
  return sharedThumbnailPool().register(canvas, source, values, onStatus, options);
}

/** The line between a split thumbnail's before and after: white with a soft shadow, so it shows on light and dark pictures. */
function drawDivider(ctx: CanvasRenderingContext2D, x: number, height: number) {
  const scale = Math.min(Math.max(ctx.canvas.width / 320, 1), 2);
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.fillRect(Math.round(x - 1.5 * scale), 0, Math.round(3 * scale), height);
  ctx.fillStyle = "#fff";
  ctx.fillRect(Math.round(x - 0.5 * scale), 0, Math.max(1, Math.round(scale)), height);
  ctx.restore();
}
