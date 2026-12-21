import { DEFAULT_FOOTAGE_FPS, type TimingFootage } from "../catalog/timing.js";
import { MAX_EXTRA_FOOTAGE_FRAMES, type FootageContext, type FootageEdge, type FootageFramesSpec } from "../catalog/types.js";
import type { ControlValue } from "../shader/controls.js";
import { seekVideo, type LiveSource } from "../shader/textures.js";

/** Decoded frames kept: enough for the widest default spread (`time-grid`, 2 s at 30 fps). */
const MAX_CACHE_FRAMES = 72;
const MAX_CACHE_EDGE = 1280;
/** Exact draws keep fewer, larger frames: a frame softer than the current one would read as movement. */
const MAX_CACHE_FRAMES_EXACT = 48;
const MAX_CACHE_EDGE_EXACT = 2048;
/** Background decodes waiting at once; later syncs ask again for what is still missing. */
const MAX_PENDING_DECODES = 16;

let blankFrame: LiveSource | undefined;

/**
 * A 2×2 transparent black frame (`rgba(0,0,0,0)`), used for `"blank"`
 * out-of-range footage slots (`t < 0` or `t >= duration`). Sized 2×2 rather
 * than 1×1 so shaders that check `textureSize(tex, 0).x > 1` do not mistake
 * it for an unloaded placeholder.
 */
export function transparentFootageFrame(): LiveSource {
  if (blankFrame) return blankFrame;
  if (typeof ImageData !== "undefined") {
    blankFrame = new ImageData(new Uint8ClampedArray(16), 2, 2);
    return blankFrame;
  }
  if (typeof OffscreenCanvas !== "undefined") {
    blankFrame = new OffscreenCanvas(2, 2);
    return blankFrame;
  }
  const c = document.createElement("canvas");
  c.width = 2;
  c.height = 2;
  blankFrame = c;
  return blankFrame;
}

/**
 * Resolves a requested footage time `timeMs` against a clip of `durationMs`
 * according to `edge`:
 * - `"clamp"` (default): holds the first (`0`) or last frame.
 * - `"loop"`: wraps modulo `durationMs`.
 * - `"blank"`: returns `null` when `timeMs < 0` or `timeMs >= durationMs`.
 */
export function resolveFootageTime(
  timeMs: number,
  durationMs: number,
  fps = DEFAULT_FOOTAGE_FPS,
  edge: FootageEdge = "clamp",
): number | null {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return null;
  const frameMs = 1000 / Math.max(1, fps);
  const maxTime = Math.max(0, durationMs - frameMs * 0.5);
  if (edge === "blank") {
    if (timeMs < 0 || timeMs >= durationMs) return null;
    return Math.min(timeMs, maxTime);
  }
  if (edge === "loop") {
    const wrapped = ((timeMs % durationMs) + durationMs) % durationMs;
    return Math.min(wrapped, maxTime);
  }
  return Math.min(Math.max(0, timeMs), maxTime);
}

/**
 * Resolves up to {@link MAX_EXTRA_FOOTAGE_FRAMES} extra footage times for a
 * multi-frame shader at `ctx.time`.
 */
export function sampleFootageTimes(
  spec: FootageFramesSpec,
  ctx: FootageContext,
  values: Readonly<Record<string, ControlValue>>,
): (number | null)[] {
  const raw = spec.sample(ctx, values);
  const limit = Math.min(raw.length, MAX_EXTRA_FOOTAGE_FRAMES);
  const edge = spec.edge ?? "clamp";
  const out: (number | null)[] = [];
  for (let i = 0; i < limit; i++) {
    out.push(resolveFootageTime(raw[i]!, ctx.duration, ctx.fps, edge));
  }
  return out;
}

function makeFrameCanvas(width: number, height: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function drawVideoToCanvas(video: HTMLVideoElement, maxEdge: number): HTMLCanvasElement | OffscreenCanvas {
  const vw = Math.max(2, video.videoWidth || 640);
  const vh = Math.max(2, video.videoHeight || 360);
  const scale = Math.min(1, maxEdge / Math.max(vw, vh));
  const w = Math.max(2, Math.round(vw * scale));
  const h = Math.max(2, Math.round(vh * scale));
  const canvas = makeFrameCanvas(w, h);
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  ctx?.drawImage(video, 0, 0, w, h);
  return canvas;
}

async function waitForMetadata(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= 1) return;
  await new Promise<void>((resolve, reject) => {
    const onLoad = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Could not load the video's footage."));
    };
    const cleanup = () => {
      video.removeEventListener("loadedmetadata", onLoad);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("loadedmetadata", onLoad, { once: true });
    video.addEventListener("error", onError, { once: true });
  });
}

export interface FootageSamplerOptions {
  effectId: string;
  spec: FootageFramesSpec;
  video: HTMLVideoElement;
  setLiveSource: (name: string, source: LiveSource | null) => void;
  /** Seek deterministically for every missing frame (used by `recordEffect` and exact scene renders). */
  exact?: boolean;
  fps?: number;
  /** Called in live mode when a background-decoded frame becomes available. */
  onFrame?: () => void;
}

export interface FootageSampler {
  ready(): Promise<void>;
  /** Prepares and binds `iFootage1..iFootage8` for `timeMs` (async when `exact: true`). */
  prepare(timeMs: number, values: Readonly<Record<string, ControlValue>>): Promise<void>;
  /** Synchronously binds cached/nearest frames in live mode and schedules background decodes if needed. */
  sync(timeMs: number, values: Readonly<Record<string, ControlValue>>): void;
  dispose(): void;
}

/**
 * Decodes, caches and binds `iFootage1..iFootage8` for a multi-frame video
 * shader from a seekable `<video>`. Refuses live streams (non-finite or zero
 * duration) with a clear error.
 */
export function createFootageSampler(options: FootageSamplerOptions): FootageSampler {
  const { effectId, spec, video, setLiveSource, exact = false, fps = DEFAULT_FOOTAGE_FPS, onFrame } = options;
  const frameMs = 1000 / Math.max(1, fps);
  const maxFrames = exact ? MAX_CACHE_FRAMES_EXACT : MAX_CACHE_FRAMES;
  const maxEdge = exact ? MAX_CACHE_EDGE_EXACT : MAX_CACHE_EDGE;
  const cache = new Map<number, HTMLCanvasElement | OffscreenCanvas>();
  const initialTime = video.currentTime;
  const initialPaused = video.paused;
  let pausedForExact = false;
  let disposed = false;
  let shadow: HTMLVideoElement | undefined;
  let shadowQueue: Promise<void> = Promise.resolve();
  const pending = new Set<number>();

  const checkDuration = async () => {
    await waitForMetadata(video);
    if (!Number.isFinite(video.duration) || video.duration <= 0) {
      throw new Error(
        `"${effectId}" needs video footage of a known length to sample multiple frames; this video has none (a live stream cannot be sought).`,
      );
    }
  };
  const readyPromise = checkDuration();
  readyPromise.catch(() => undefined);

  const putCache = (idx: number, canvas: HTMLCanvasElement | OffscreenCanvas) => {
    if (cache.has(idx)) cache.delete(idx);
    cache.set(idx, canvas);
    if (cache.size > maxFrames) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
  };

  const getCached = (idx: number) => {
    const hit = cache.get(idx);
    if (!hit) return undefined;
    cache.delete(idx);
    cache.set(idx, hit);
    return hit;
  };

  const nearestCached = (idx: number): HTMLCanvasElement | OffscreenCanvas | undefined => {
    let best: HTMLCanvasElement | OffscreenCanvas | undefined;
    let bestDist = Infinity;
    for (const [k, v] of cache) {
      const d = Math.abs(k - idx);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  };

  const scheduleShadowDecode = (idx: number) => {
    if (disposed || pending.has(idx) || pending.size >= MAX_PENDING_DECODES) return;
    const src = video.currentSrc || video.src;
    if (!src || typeof document === "undefined") return;
    pending.add(idx);
    shadowQueue = shadowQueue
      .then(async () => {
        if (disposed || cache.has(idx)) return;
        if (!shadow) {
          shadow = document.createElement("video");
          shadow.muted = true;
          shadow.playsInline = true;
          if (video.crossOrigin) shadow.crossOrigin = video.crossOrigin;
          shadow.preload = "auto";
          shadow.src = src;
          await waitForMetadata(shadow);
        }
        if (disposed) return;
        await seekVideo(shadow, (idx * frameMs + frameMs * 0.5) / 1000);
        if (disposed) return;
        putCache(idx, drawVideoToCanvas(shadow, maxEdge));
        onFrame?.();
      })
      .catch(() => undefined)
      .finally(() => pending.delete(idx));
  };

  const bindSlots = (resolved: (number | null)[], allowShadow: boolean, held?: ReadonlyMap<number, LiveSource>) => {
    for (let k = 0; k < MAX_EXTRA_FOOTAGE_FRAMES; k++) {
      const slot = `iFootage${k + 1}`;
      if (k >= resolved.length) {
        setLiveSource(slot, null);
        continue;
      }
      const ms = resolved[k]!;
      if (ms === null) {
        setLiveSource(slot, transparentFootageFrame());
        continue;
      }
      const idx = Math.round(ms / frameMs);
      const cached = held?.get(idx) ?? getCached(idx);
      if (cached) {
        setLiveSource(slot, cached);
      } else {
        if (allowShadow) scheduleShadowDecode(idx);
        const near = nearestCached(idx);
        setLiveSource(slot, near ?? null);
      }
    }
  };

  return {
    ready: () => readyPromise,

    sync(timeMs, values) {
      if (disposed || !Number.isFinite(video.duration) || video.duration <= 0) return;
      if (video.readyState >= 2) {
        const curIdx = Math.round((video.currentTime * 1000) / frameMs);
        if (!cache.has(curIdx)) putCache(curIdx, drawVideoToCanvas(video, maxEdge));
      }
      const resolved = sampleFootageTimes(spec, { time: timeMs, duration: video.duration * 1000, fps }, values);
      bindSlots(resolved, true);
    },

    async prepare(timeMs, values) {
      await readyPromise;
      if (disposed) return;
      if (exact && !pausedForExact) {
        video.pause();
        pausedForExact = true;
      }
      const durationMs = video.duration * 1000;
      const resolved = sampleFootageTimes(spec, { time: timeMs, duration: durationMs, fps }, values);
      // Held for this draw, so decoding one slot's frame cannot evict another's.
      const held = new Map<number, LiveSource>();
      for (const ms of resolved) {
        if (ms === null) continue;
        const idx = Math.round(ms / frameMs);
        let frame = getCached(idx);
        if (!frame) {
          await seekVideo(video, (idx * frameMs + frameMs * 0.5) / 1000);
          if (disposed) return;
          frame = drawVideoToCanvas(video, maxEdge);
          putCache(idx, frame);
        }
        held.set(idx, frame);
      }
      const targetSec = Math.min(Math.max(0, (timeMs + frameMs * 0.5) / 1000), video.duration);
      await seekVideo(video, targetSec);
      if (disposed) return;
      bindSlots(resolved, false, held);
    },

    dispose() {
      disposed = true;
      cache.clear();
      for (let k = 1; k <= MAX_EXTRA_FOOTAGE_FRAMES; k++) setLiveSource(`iFootage${k}`, null);
      if (shadow) {
        shadow.removeAttribute("src");
        shadow.load();
        shadow = undefined;
      }
      if (pausedForExact) {
        video.currentTime = initialTime;
        if (!initialPaused) void video.play().catch(() => undefined);
      }
    },
  };
}

export interface ClipFootageSamplerOptions {
  spec: FootageFramesSpec;
  /** The clip: frames drawn from their time alone, such as Flair's preview clip. */
  footage: TimingFootage;
  /** The image control the clip's current frame goes to. */
  picture: string;
  setLiveSource: (name: string, source: LiveSource | null) => void;
}

export interface ClipFootageSampler {
  /** Binds the clip's frame at `timeMs` (looped over the clip) to the picture and its earlier frames to `iFootage1..iFootage8`. */
  sync(timeMs: number, values: Readonly<Record<string, ControlValue>>): void;
  dispose(): void;
}

/**
 * Plays a multi-frame shader on a clip that draws its own frames (Flair's
 * preview clip) rather than a `<video>`, so the effect shows with no footage
 * given: the clip loops, its current frame goes to `picture` and the frames
 * the effect asks for to `iFootage1..iFootage8`. Frames are drawn as they are
 * first needed and kept, so a frame costs one draw while it stays in use.
 */
export function createClipFootageSampler(options: ClipFootageSamplerOptions): ClipFootageSampler {
  const { spec, footage, picture, setLiveSource } = options;
  const fps = footage.fps ?? DEFAULT_FOOTAGE_FPS;
  const frameMs = 1000 / Math.max(1, fps);
  const duration = footage.duration;
  const { width, height } = footage;
  const cache = new Map<number, HTMLCanvasElement | OffscreenCanvas>();
  let disposed = false;

  const frameAt = (idx: number): HTMLCanvasElement | OffscreenCanvas | undefined => {
    const hit = cache.get(idx);
    if (hit) {
      cache.delete(idx);
      cache.set(idx, hit);
      return hit;
    }
    const pixels = new Uint8ClampedArray(width * height * 4);
    // A clip that draws later (a promise) has nothing to show yet.
    if (footage.frame(idx * frameMs, pixels) instanceof Promise) return undefined;
    const canvas = makeFrameCanvas(width, height);
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (!ctx) return undefined;
    ctx.putImageData(new ImageData(pixels, width, height), 0, 0);
    cache.set(idx, canvas);
    if (cache.size > MAX_CACHE_FRAMES) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    return canvas;
  };

  return {
    sync(timeMs, values) {
      if (disposed || duration <= 0) return;
      const time = ((timeMs % duration) + duration) % duration;
      const resolved = sampleFootageTimes(spec, { time, duration, fps }, values);
      const current = frameAt(Math.min(Math.floor(time / frameMs), Math.ceil(duration / frameMs) - 1));
      if (current) setLiveSource(picture, current);
      for (let k = 0; k < MAX_EXTRA_FOOTAGE_FRAMES; k++) {
        const slot = `iFootage${k + 1}`;
        const ms = k < resolved.length ? resolved[k]! : undefined;
        if (ms === undefined) setLiveSource(slot, null);
        else if (ms === null) setLiveSource(slot, transparentFootageFrame());
        else setLiveSource(slot, frameAt(Math.round(ms / frameMs)) ?? null);
      }
    },

    dispose() {
      disposed = true;
      cache.clear();
      setLiveSource(picture, null);
      for (let k = 1; k <= MAX_EXTRA_FOOTAGE_FRAMES; k++) setLiveSource(`iFootage${k}`, null);
    },
  };
}
