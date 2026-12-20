/**
 * The standalone scene page's script (see `standaloneSceneHtml`): it reads
 * the scene's plan from the page, draws it with a {@link SceneCompositor}
 * on the page's clock, and wires the play, previous, next and timeline
 * controls. Bundled into `src/scene/runtime.generated.ts` by `pnpm scene:runtime`.
 *
 * With a `flair-scene-render` config in the page (see `renderScene` in
 * `src/export/scene-render.ts`), it records instead: each frame asks
 * `/state?i=` for its time, draws it exactly (videos sought to it) and posts
 * its pixels to `/frame?i=` (PNG, or raw RGBA when `send` says), reporting a
 * failure to `/error`.
 */

import type { ScenePlan } from "../scene/plan-types.js";
import { SceneCompositor, shotIndexAt } from "./compositor.js";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** What a render page records: the frame count, and how pixels go back. */
interface RenderConfig {
  frames: number;
  send: "png" | "rgba";
  width?: number;
  height?: number;
  alpha?: boolean;
  words?: boolean;
  background?: string;
}

async function record(plan: ScenePlan, config: RenderConfig) {
  const report = (message: string) => fetch("/error", { method: "POST", body: message });
  try {
    const compositor = new SceneCompositor(plan, {
      exact: true,
      ...(config.width ? { width: config.width, height: config.height } : {}),
      ...(config.alpha ? { alpha: true } : {}),
      ...(config.words !== undefined ? { words: config.words } : {}),
      ...(config.background ? { background: config.background } : {}),
    });
    await compositor.ready();
    const ctx = compositor.canvas.getContext("2d")!;
    for (let i = 0; i < config.frames; i++) {
      const state = (await (await fetch(`/state?i=${i}`)).json()) as { time: number };
      await compositor.draw(state.time * 1000);
      const body =
        config.send === "rgba"
          ? ctx.getImageData(0, 0, compositor.width, compositor.height).data
          : await new Promise<Blob>((resolve, reject) => compositor.canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The frame could not be read back as a PNG."))), "image/png"));
      const r = await fetch(`/frame?i=${i}`, { method: "POST", body });
      if (!r.ok) return;
    }
  } catch (e) {
    await report((e as Error)?.message ?? String(e));
  }
}

async function main() {
  const plan = JSON.parse($("flair-scene-plan").textContent ?? "{}") as ScenePlan;
  for (const note of plan.notes ?? []) console.warn(`Flair: ${note}`);
  const render = document.getElementById("flair-scene-render");
  if (render) return record(plan, JSON.parse(render.textContent ?? "{}") as RenderConfig);
  const canvas = $<HTMLCanvasElement>("scene");
  const play = $<HTMLButtonElement>("playBtn");
  const prev = $<HTMLButtonElement>("prevBtn");
  const next = $<HTMLButtonElement>("nextBtn");
  const timeline = $("timeline");
  const progress = $("progress");
  const badge = $("shotBadge");
  const status = $("status");

  const compositor = new SceneCompositor(plan, { canvas, exact: false });
  try {
    await compositor.ready();
  } catch (e) {
    status.textContent = (e as Error).message;
    status.hidden = false;
  }

  let time = 0;
  let from = 0;
  let playing = false;
  let drawing = false;
  const end = Math.max(1, plan.durationMs);

  const show = async () => {
    if (drawing) return;
    drawing = true;
    try {
      await compositor.draw(time);
    } catch (e) {
      status.textContent = (e as Error).message;
      status.hidden = false;
    }
    drawing = false;
    const shot = shotIndexAt(plan, time);
    badge.textContent = `Shot ${shot + 1} / ${plan.shots.length}`;
    progress.style.transform = `scaleX(${Math.min(1, Math.max(0, time / end))})`;
  };

  const tick = async () => {
    if (!playing) return;
    time = Math.min(end - 1, performance.now() - from);
    await show();
    if (time >= end - 1) {
      playing = false;
      play.textContent = "Play";
      return;
    }
    requestAnimationFrame(tick);
  };

  const seek = (ms: number) => {
    time = Math.min(Math.max(0, ms), end - 1);
    from = performance.now() - time;
    if (!playing) void show();
  };

  play.addEventListener("click", () => {
    playing = !playing;
    play.textContent = playing ? "Pause" : "Play";
    if (playing) {
      if (time >= end - 1) time = 0;
      from = performance.now() - time;
      requestAnimationFrame(tick);
    }
  });
  // Back to the start of this shot (or the one before, when at its start); on to the next shot's start.
  prev.addEventListener("click", () => {
    const shot = shotIndexAt(plan, time);
    const start = plan.shots[shot]!.startMs;
    seek(time - start > 300 || shot === 0 ? start : plan.shots[shot - 1]!.startMs);
  });
  next.addEventListener("click", () => {
    const shot = shotIndexAt(plan, time);
    if (shot < plan.shots.length - 1) seek(plan.shots[shot + 1]!.startMs);
  });
  timeline.addEventListener("click", (event) => {
    const box = timeline.getBoundingClientRect();
    seek(((event.clientX - box.left) / box.width) * end);
  });
  await show();
}

void main();
