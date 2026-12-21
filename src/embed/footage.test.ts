import { describe, expect, it, vi } from "vitest";
import { getEffect } from "../catalog/index.js";
import { MAX_EXTRA_FOOTAGE_FRAMES, type ShaderEffect } from "../catalog/types.js";
import { asGl, FakeGl } from "../testing/fake-gl.js";
import { compileShader, drawFrame } from "../shader/program.js";
import { parseControls } from "../shader/controls.js";
import type { LiveSource } from "../shader/textures.js";
import { createClipFootageSampler, createFootageSampler, resolveFootageTime, sampleFootageTimes, transparentFootageFrame } from "./footage.js";

function mockVideo(opts: { duration: number; readyState?: number; currentTime?: number; paused?: boolean }) {
  const listeners = new Map<string, Set<() => void>>();
  let currentTime = opts.currentTime ?? 0;
  let paused = opts.paused ?? false;
  const seeks: number[] = [];
  const video = {
    duration: opts.duration,
    readyState: opts.readyState ?? 2,
    videoWidth: 64,
    videoHeight: 36,
    currentSrc: "",
    src: "",
    get currentTime() {
      return currentTime;
    },
    set currentTime(t: number) {
      currentTime = t;
      seeks.push(t);
      queueMicrotask(() => {
        for (const fn of listeners.get("seeked") ?? []) fn();
      });
    },
    get paused() {
      return paused;
    },
    pause: vi.fn(() => {
      paused = true;
    }),
    play: vi.fn(async () => {
      paused = false;
    }),
    addEventListener(type: string, fn: () => void) {
      let set = listeners.get(type);
      if (!set) listeners.set(type, (set = new Set()));
      set.add(fn);
    },
    removeEventListener(type: string, fn: () => void) {
      listeners.get(type)?.delete(fn);
    },
  };
  return { video: video as unknown as HTMLVideoElement, seeks };
}

describe("resolveFootageTime", () => {
  it("clamps, loops, and blanks out-of-range times", () => {
    expect(resolveFootageTime(-100, 2000, 30, "clamp")).toBe(0);
    expect(resolveFootageTime(2500, 2000, 30, "clamp")).toBeCloseTo(2000 - 1000 / 60, 3);

    expect(resolveFootageTime(-100, 2000, 30, "loop")).toBe(1900);
    expect(resolveFootageTime(2250, 2000, 30, "loop")).toBe(250);

    expect(resolveFootageTime(-10, 2000, 30, "blank")).toBeNull();
    expect(resolveFootageTime(2000, 2000, 30, "blank")).toBeNull();
    expect(resolveFootageTime(500, 2000, 30, "blank")).toBe(500);
  });
});

describe("sampleFootageTimes", () => {
  it("declares expected footage timestamps for the multi-frame catalog effects", () => {
    const videoTrail = getEffect("video-trail") as ShaderEffect;
    expect(videoTrail.footage).toBeDefined();
    // At t = 150ms with spacing 0.1s (100ms) and 3 echoes: 50ms, -50ms (blank), -150ms (blank).
    expect(sampleFootageTimes(videoTrail.footage!, { time: 150, duration: 5000, fps: 30 }, { uEchoes: 3, uSpacing: 0.1 })).toEqual([
      50,
      null,
      null,
    ]);

    const timeGrid = getEffect("time-grid") as ShaderEffect;
    expect(sampleFootageTimes(timeGrid.footage!, { time: 100, duration: 2000, fps: 30 }, { uCols: 2, uRows: 2, uDelay: 0.25 })).toEqual([
      1850,
      1600,
      1350,
    ]);

    const chrono = getEffect("video-chrono-split") as ShaderEffect;
    expect(sampleFootageTimes(chrono.footage!, { time: 500, duration: 2000, fps: 30 }, { uLag: 0.1 })).toEqual([400, 300]);

    const slit = getEffect("video-slit-scan") as ShaderEffect;
    const slitTimes = sampleFootageTimes(slit.footage!, { time: 1000, duration: 3000, fps: 30 }, { uSpread: 0.8 });
    expect(slitTimes).toHaveLength(MAX_EXTRA_FOOTAGE_FRAMES);
    expect(slitTimes[0]).toBe(900);
    expect(slitTimes[7]).toBe(200);
  });
});

describe("createFootageSampler", () => {
  it("refuses live streams with a clear reason", async () => {
    const { video } = mockVideo({ duration: Infinity });
    const sampler = createFootageSampler({
      effectId: "video-trail",
      spec: (getEffect("video-trail") as ShaderEffect).footage!,
      video,
      setLiveSource: () => undefined,
      exact: true,
    });
    await expect(sampler.ready()).rejects.toThrow(/live stream/i);
    await expect(sampler.prepare(100, { uEchoes: 2, uSpacing: 0.1 })).rejects.toThrow(/video-trail.*known length/i);
    sampler.dispose();
  });

  it("seeks, caches decoded frames, binds blank slots before start, and restores video state", async () => {
    const { video, seeks } = mockVideo({ duration: 4, currentTime: 1.25, paused: false });
    const bound = new Map<string, LiveSource | null>();
    const sampler = createFootageSampler({
      effectId: "video-trail",
      spec: (getEffect("video-trail") as ShaderEffect).footage!,
      video,
      setLiveSource: (slot, src) => bound.set(slot, src),
      exact: true,
      fps: 10,
    });

    await sampler.prepare(150, { uEchoes: 3, uSpacing: 0.1 });
    expect(video.pause).toHaveBeenCalledTimes(1);
    expect(bound.get("iFootage1")).toBeTruthy();
    expect(bound.get("iFootage1")).not.toBe(transparentFootageFrame());
    expect(bound.get("iFootage2")).toBe(transparentFootageFrame());
    expect(bound.get("iFootage3")).toBe(transparentFootageFrame());
    expect(bound.get("iFootage4")).toBeNull();

    const seekCountAfterFirst = seeks.length;
    // Next frame at 250ms needs 150ms (new), 50ms (cached!), -50ms (blank).
    await sampler.prepare(250, { uEchoes: 3, uSpacing: 0.1 });
    // Only 2 seeks: 150ms (new echo) + 250ms (current frame), not 50ms.
    expect(seeks.length - seekCountAfterFirst).toBe(2);

    sampler.dispose();
    expect(video.currentTime).toBe(1.25);
    expect(video.play).toHaveBeenCalledTimes(1);
  });
});

describe("exact sampling under a full cache", () => {
  it("binds the right frame to every slot for a whole clip, however wide the spread", async () => {
    // A canvas that remembers which moment of the video was drawn into it.
    class StampCanvas {
      at = -1;
      constructor(public width: number, public height: number) {}
      getContext() {
        return { drawImage: (v: HTMLVideoElement) => (this.at = v.currentTime) };
      }
    }
    vi.stubGlobal("document", undefined);
    vi.stubGlobal("OffscreenCanvas", StampCanvas);
    try {
      for (const id of ["time-grid", "video-trail", "video-slit-scan"]) {
        const effect = getEffect(id) as ShaderEffect;
        const values = Object.fromEntries(parseControls(effect.source).map((c) => [c.name, c.default])) as Record<string, number>;
        const { video } = mockVideo({ duration: 6 });
        const bound = new Map<string, unknown>();
        const sampler = createFootageSampler({ effectId: id, spec: effect.footage!, video, exact: true, fps: 30, setLiveSource: (name, source: LiveSource | null) => void bound.set(name, source) });
        for (let i = 0; i < 180; i++) {
          const time = (i * 1000) / 30;
          await sampler.prepare(time, values);
          sampleFootageTimes(effect.footage!, { time, duration: 6000, fps: 30 }, values).forEach((ms, k) => {
            if (ms === null) return;
            const shown = (bound.get(`iFootage${k + 1}`) as StampCanvas).at;
            expect(Math.floor(shown * 30), `${id} frame ${i} slot ${k + 1}`).toBe(Math.round(ms / (1000 / 30)));
          });
        }
        sampler.dispose();
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("createClipFootageSampler", () => {
  it("plays a multi-frame shader on a self-drawn clip: the current frame to its picture, earlier frames to its slots", () => {
    // A canvas that keeps the first pixel written into it: the clip writes its frame's index there.
    class PixelCanvas {
      first = -1;
      constructor(public width: number, public height: number) {}
      getContext() {
        return { putImageData: (data: ImageData) => (this.first = data.data[0]!) };
      }
    }
    class FakeImageData {
      constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
    }
    vi.stubGlobal("document", undefined);
    vi.stubGlobal("OffscreenCanvas", PixelCanvas);
    vi.stubGlobal("ImageData", FakeImageData);
    try {
      const fps = 30;
      const frameMs = 1000 / fps;
      let drawn = 0;
      // 6 s of footage whose frame n has n (mod 256) in its first pixel.
      const footage = {
        width: 4,
        height: 2,
        duration: 6000,
        fps,
        frame(ms: number, out: Uint8ClampedArray) {
          drawn += 1;
          out[0] = Math.round(ms / frameMs) % 256;
        },
      };
      for (const id of ["video-trail", "time-grid", "strobe-sequence"]) {
        const effect = getEffect(id) as ShaderEffect;
        const values = Object.fromEntries(parseControls(effect.source).map((c) => [c.name, c.default])) as Record<string, number>;
        const bound = new Map<string, unknown>();
        const sampler = createClipFootageSampler({ spec: effect.footage!, footage, picture: "uImage", setLiveSource: (name, source) => void bound.set(name, source) });
        // Past the clip's end it loops.
        for (const time of [0, 1500, 4000, 6000 + 2500]) {
          sampler.sync(time, values);
          const at = time % 6000;
          expect((bound.get("uImage") as PixelCanvas).first, `${id} picture at ${time}`).toBe(Math.floor(at / frameMs) % 256);
          sampleFootageTimes(effect.footage!, { time: at, duration: 6000, fps }, values).forEach((ms, k) => {
            const slot = bound.get(`iFootage${k + 1}`);
            if (ms === null) expect(slot).toBe(transparentFootageFrame());
            else expect((slot as PixelCanvas).first, `${id} slot ${k + 1} at ${time}`).toBe(Math.round(ms / frameMs) % 256);
          });
        }
        // Frames are kept: the same moment again draws nothing new.
        const before = drawn;
        sampler.sync(1500, values);
        expect(drawn).toBe(before);
        sampler.dispose();
        expect(bound.get("uImage")).toBeNull();
        for (let k = 1; k <= MAX_EXTRA_FOOTAGE_FRAMES; k++) expect(bound.get(`iFootage${k}`)).toBeNull();
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("drawFrame iFootage bindings", () => {
  it("binds iFootage1..iFootageN when used by a multi-frame shader", () => {
    const gl = new FakeGl();
    const effect = getEffect("video-chrono-split") as ShaderEffect;
    const controls = parseControls(effect.source);
    const compiled = compileShader(asGl(gl), effect.source, controls);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    const tex0 = { id: "uImageTex" } as unknown as WebGLTexture;
    const tex1 = { id: "iFootage1Tex" } as unknown as WebGLTexture;
    const tex2 = { id: "iFootage2Tex" } as unknown as WebGLTexture;
    drawFrame(
      asGl(gl),
      compiled.shader,
      controls,
      undefined,
      { width: 320, height: 180, time: 1, delta: 1 / 30, frame: 30, mouse: [0, 0, 0, 0] },
      {
        texture: () => tex0,
        liveTexture: (name) => (name === "iFootage1" ? tex1 : name === "iFootage2" ? tex2 : undefined),
      },
    );
    const boundTextures = gl.named("bindTexture").map((c) => c.args[1]);
    expect(boundTextures).toContain(tex0);
    expect(boundTextures).toContain(tex1);
    expect(boundTextures).toContain(tex2);
  });
});
