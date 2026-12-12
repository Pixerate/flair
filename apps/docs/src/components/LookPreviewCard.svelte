<script lang="ts" context="module">
  import { ShaderPipeline, sharedThumbnailPool } from "@pixerate/flair";
  import { getEffect, lookStack, lookSteps, type Look, type ShaderEffect } from "@pixerate/flair/catalog";

  /** The untouched picture: colour-grade at Amount 0 draws it as every grade does, cropped the same way. */
  export const PASS_THROUGH = getEffect("colour-grade") as ShaderEffect;

  /** Registers the look's picture, untouched, on `canvas`. */
  export function drawBefore(canvas: HTMLCanvasElement, look: Look, status: (ok: boolean) => void) {
    const { values } = lookSteps(look)[0]!;
    return sharedThumbnailPool().register(canvas, PASS_THROUGH.source, { uAmount: 0, uImage: values.uImage ?? "" }, status);
  }

  /** A look of several steps drawn once, a second in, onto a 2D `canvas` through a pipeline of its own that is let go after. */
  export function stackStill(canvas: HTMLCanvasElement, look: Look, status: (ok: boolean) => void): { dispose(): void } {
    let gone = false;
    (async () => {
      const width = 480, height = 270;
      let pipeline: ShaderPipeline | undefined;
      try {
        pipeline = new ShaderPipeline({ passes: lookStack(look), width, height });
        await pipeline.ready();
        if (gone) return;
        pipeline.render(1);
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d")!.drawImage(pipeline.canvas, 0, 0);
        status(true);
      } catch {
        if (!gone) status(false);
      } finally {
        pipeline?.dispose();
      }
    })();
    return { dispose: () => void (gone = true) };
  }
</script>

<script lang="ts">
  import { onDestroy, onMount } from "svelte";

  export let look: Look;

  let containerEl: HTMLDivElement;
  let afterEl: HTMLCanvasElement;
  let beforeEl: HTMLCanvasElement;
  let failed = false;
  let handles: { dispose(): void }[] = [];
  let observer: IntersectionObserver | null = null;

  function start() {
    if (handles.length) return;
    const status = (ok: boolean) => (failed = !ok);
    const { effect, values } = lookSteps(look)[0]!;
    // One step plays through the shared pool (grain keeps moving); several are drawn once through a pipeline.
    const after = look.steps.length > 1 ? stackStill(afterEl, look, status) : sharedThumbnailPool().register(afterEl, effect.source, values, status);
    handles = [after, drawBefore(beforeEl, look, status)];
  }

  function stop() {
    for (const h of handles) h.dispose();
    handles = [];
  }

  onMount(() => {
    // Cards far out of view give back their drawing, as the effect cards do.
    observer = new IntersectionObserver(([entry]) => (entry?.isIntersecting ? start() : stop()), { rootMargin: "200px 0px" });
    observer.observe(containerEl);
  });

  onDestroy(() => {
    observer?.disconnect();
    stop();
  });
</script>

<div bind:this={containerEl} class="absolute inset-0 select-none bg-[#0d0d14]">
  <canvas bind:this={afterEl} class="pointer-events-none absolute inset-0 h-full w-full"></canvas>
  <canvas bind:this={beforeEl} class="pointer-events-none absolute inset-0 h-full w-full" style="clip-path: inset(0 50% 0 0)"></canvas>
  {#if failed}
    <span class="absolute inset-0 grid place-items-center text-xs text-white/50">Needs WebGL2</span>
  {:else}
    <span class="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white/90 shadow-[0_0_0_1px_rgba(0,0,0,0.3)]"></span>
    <span class="split-label left-2">Before</span>
    <span class="split-label right-2">After</span>
  {/if}
</div>

<style>
  .split-label {
    pointer-events: none;
    position: absolute;
    bottom: 0.5rem;
    border-radius: 0.375rem;
    background: rgb(0 0 0 / 0.55);
    padding: 0.125rem 0.375rem;
    font-size: 10px;
    font-weight: 500;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: #fff;
  }
</style>
