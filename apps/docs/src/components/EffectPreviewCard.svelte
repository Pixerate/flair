<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { sharedThumbnailPool, SvgPlayer, ThumbnailPool, type ThumbnailHandle } from "@pixerate/flair";
  import { CAMERA_PREVIEW_SOURCE, cameraPreviewValues, effectDefaults, loadEffect, renderVectorEffect, SAMPLE_IMAGES } from "@pixerate/flair/catalog";
  import { mountEffect } from "@pixerate/flair/embed";
  import type { EffectMeta } from "@pixerate/flair/catalog/lazy";
  import { abPictures } from "../lib/abPictures";
  import { showsOverPicture } from "../lib/overPicture";

  export let effectMeta: EffectMeta;
  export let hovered = false;

  let containerEl: HTMLDivElement;
  let canvasEl: HTMLCanvasElement;
  let vectorHostEl: HTMLDivElement;
  let timingHostEl: HTMLDivElement;
  let cursorEl: HTMLDivElement;
  let ringEl: HTMLSpanElement;

  let visible = false;
  let loaded = false;
  let webglFailed = false;
  /** The effect's code did not load (e.g. a stale chunk after a deploy); scrolling back retries. */
  let loadFailed = false;
  let shaderHandle: ThumbnailHandle | null = null;
  let svgPlayer: SvgPlayer | null = null;
  let stopDemo: (() => void) | null = null;
  let observer: IntersectionObserver | null = null;
  /** Plays or pauses a timing effect's preview with the hover, when motion is reduced. */
  let timingHover: ((on: boolean) => void) | null = null;
  /** When a vector demo starts over after a real hover. */
  let restartAt = 0;
  /** Lets the demo cursor up after a click; cleared when a real hover takes over. */
  let releaseTimer: ReturnType<typeof setTimeout> | undefined;
  /** A strong ease-out: quick to answer, gentle to land. */
  const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

  $: isOverlay = showsOverPicture(effectMeta);
  $: lightGround = effectMeta.kind === "vector" && !isOverlay;
  $: trigger = effectMeta.trigger;
  $: shaderHandle?.setHovered(hovered);
  $: onHover(hovered);

  /** Overlays draw on transparent canvases, over a picture, so they show what they add. */
  function poolFor(transparent: boolean | undefined): ThumbnailPool {
    if (!transparent) return sharedThumbnailPool();
    const w = window as unknown as { __flairOverlayPool?: ThumbnailPool };
    return (w.__flairOverlayPool ??= new ThumbnailPool({ alpha: true }));
  }

  function onHover(on: boolean) {
    // A real hover takes over from the demo: the demo cursor steps briskly aside for the real one.
    if (on) {
      clearTimeout(releaseTimer);
      releaseTimer = undefined;
      if (cursorEl) {
        cursorEl.style.transitionDuration = "100ms";
        cursorEl.style.opacity = "0";
      }
    } else restartAt = performance.now() + 1200;
    if (trigger === "hover" || trigger === "press") svgPlayer?.setActive(on);
    timingHover?.(on);
  }

  async function start() {
    if (loaded) return;
    loaded = true;
    loadFailed = false;
    try {
      const effect = await loadEffect(effectMeta.id);
      if (!visible) return cleanup();
      if (effect.kind === "shader" && effect.footage) {
        // A multi-frame video shader plays on Flair's preview clip: on a still picture every earlier frame is the same.
        const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
        const mounted = mountEffect(timingHostEl, effect, { autoplay: !reduced || hovered, className: "absolute inset-0 h-full w-full" });
        timingHover = (on) => {
          if (!reduced) return;
          if (on) mounted.play();
          else mounted.pause();
        };
        stopDemo = () => {
          timingHover = null;
          mounted.dispose();
        };
      } else if (effect.kind === "shader") {
        const values = effectDefaults(effect);
        // Effects that build up (a path drawing on) replay it rather than sit settled.
        shaderHandle = poolFor(effect.transparent).register(canvasEl, effect.source, { ...values, ...abPictures(effect, values) }, (ok) => (webglFailed = !ok), { build: effect.build });
        shaderHandle.setHovered(hovered);
      } else if (effect.kind === "camera") {
        // A camera move previews on the sample landscape, its view worked out each frame.
        const values = effectDefaults(effect);
        const at = (ms: number) => ({ uImage: SAMPLE_IMAGES.landscape, ...cameraPreviewValues(effect, values, ms, 16 / 9) });
        const handle = sharedThumbnailPool().register(canvasEl, CAMERA_PREVIEW_SOURCE, at(0), (ok) => (webglFailed = !ok));
        shaderHandle = handle;
        // With reduced motion it plays only while hovered: no frames are asked for while it sits still.
        const media = matchMedia("(prefers-reduced-motion: reduce)");
        const begin = performance.now();
        let raf = 0;
        const step = (now: number) => {
          handle.update(CAMERA_PREVIEW_SOURCE, at(now - begin));
          raf = requestAnimationFrame(step);
        };
        const run = (on: boolean) => {
          if (on && !raf) raf = requestAnimationFrame(step);
          else if (!on && raf) {
            cancelAnimationFrame(raf);
            raf = 0;
          }
        };
        const sync = () => run(!media.matches || hovered);
        timingHover = (on) => run(!media.matches || on);
        media.addEventListener("change", sync);
        sync();
        stopDemo = () => {
          timingHover = null;
          media.removeEventListener("change", sync);
          run(false);
        };
      } else if (effect.kind === "text-treatment") {
        // A text treatment plays its scripted edit (check a sentence, fix two words) on a paragraph of its own.
        const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
        const mounted = mountEffect(timingHostEl, effect, { autoplay: !reduced || hovered });
        timingHover = (on) => {
          if (!reduced) return;
          if (on) mounted.play();
          else mounted.pause();
        };
        stopDemo = () => {
          timingHover = null;
          mounted.dispose();
        };
      } else if (effect.kind === "timing") {
        // A timing effect retimes Flair's preview clip, whose clock shows the footage's own time.
        const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
        const mounted = mountEffect(timingHostEl, effect, { autoplay: !reduced || hovered });
        timingHover = (on) => {
          if (!reduced) return;
          if (on) mounted.play();
          else mounted.pause();
        };
        stopDemo = () => {
          timingHover = null;
          mounted.dispose();
        };
      } else {
        // The player listens to nothing: the card's hover and the demo below drive it.
        // With reduced motion, one that plays by itself rests where it ends and plays only while hovered.
        const still = !effect.trigger && matchMedia("(prefers-reduced-motion: reduce)").matches;
        const player = new SvgPlayer(vectorHostEl, renderVectorEffect(effect, effectDefaults(effect)), {
          hold: effect.hold,
          trigger: effect.trigger,
          triggerTarget: document.createElement("div"),
          pauseWhenHidden: true,
          autoplay: !still,
        });
        svgPlayer = player;
        if (still) {
          if (hovered) player.play();
          else player.settle();
          timingHover = (on) => (on ? player.play() : player.pause());
          stopDemo = () => (timingHover = null);
        } else stopDemo = runDemo(player);
      }
    } catch (err) {
      // Drop anything half set up; `loaded` goes back to false so the card retries when shown again.
      cleanup();
      loadFailed = true;
      console.warn(`Flair: could not preview ${effectMeta.id}`, err);
    }
  }

  /**
   * While nobody hovers the card, an interactive vector effect acts out its own
   * interaction: a cursor glides in, hovers, holds or clicks, lets the picture
   * play out, then leaves. Scroll effects play as if the page scrolled down and back.
   */
  function runDemo(p: SvgPlayer): (() => void) | null {
    if (!trigger || matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
    if (trigger === "scroll") {
      let raf = 0;
      const begin = performance.now();
      const step = (now: number) => {
        raf = requestAnimationFrame(step);
        p.setProgress(0.5 - 0.5 * Math.cos((((now - begin) / 5000) % 1) * 2 * Math.PI));
      };
      raf = requestAnimationFrame(step);
      return () => cancelAnimationFrame(raf);
    }
    // Gliding in or out takes 240 ms; pressing down and letting go, 120 ms.
    const showCursor = (state: "out" | "in" | "down", release = false) => {
      if (!cursorEl) return;
      cursorEl.style.transitionDuration = release || state === "down" ? "120ms" : "240ms";
      cursorEl.style.opacity = state === "out" ? "0" : "1";
      cursorEl.style.transform = state === "out" ? "translate(28px, 28px)" : state === "down" ? "translate(0, 0) scale(0.92)" : "translate(0, 0)";
    };
    const ping = () =>
      ringEl?.animate(
        [
          { transform: "scale(0.85)", opacity: 0.85 },
          { transform: "scale(1.5)", opacity: 0 },
        ],
        { duration: 280, easing: EASE_OUT },
      );
    let phase = 0;
    let waitUntil = performance.now() + 600;
    const timer = setInterval(() => {
      if (hovered || !visible) return;
      const now = performance.now();
      if (restartAt) {
        if (now < restartAt) return;
        restartAt = 0;
        phase = 0;
      }
      if (now < waitUntil || p.isPlaying) return;
      if (trigger === "click") {
        if (phase === 0) showCursor("in");
        else {
          showCursor("down");
          clearTimeout(releaseTimer);
          releaseTimer = setTimeout(() => {
            releaseTimer = undefined;
            if (!hovered) showCursor("in", true);
          }, 120);
          ping();
          p.advance();
        }
        phase = 1;
        waitUntil = now + 900;
        return;
      }
      // Hover and press: in, act, (play to the end), let go, (play back), out, rest.
      if (phase === 0) {
        showCursor("in");
        waitUntil = now + 350;
      } else if (phase === 1) {
        if (trigger === "press") showCursor("down");
        p.setActive(true);
        waitUntil = now + 900;
      } else if (phase === 2) {
        showCursor(trigger === "press" ? "in" : "out", trigger === "press");
        p.setActive(false);
        waitUntil = now + 300;
      } else {
        showCursor("out");
        waitUntil = now + 900;
      }
      phase = (phase + 1) % 4;
    }, 100);
    return () => {
      clearInterval(timer);
      clearTimeout(releaseTimer);
      releaseTimer = undefined;
    };
  }

  function cleanup() {
    stopDemo?.();
    stopDemo = null;
    shaderHandle?.dispose();
    shaderHandle = null;
    svgPlayer?.dispose();
    svgPlayer = null;
    loaded = false;
  }

  onMount(() => {
    // Cards far out of view give back their drawing: a gallery of always-playing pictures swamps scrolling.
    observer = new IntersectionObserver(
      ([entry]) => {
        visible = Boolean(entry?.isIntersecting);
        if (visible) start();
        else cleanup();
      },
      { rootMargin: "200px 0px" },
    );
    observer.observe(containerEl);
  });

  onDestroy(() => {
    observer?.disconnect();
    cleanup();
  });
</script>

<div bind:this={containerEl} class="absolute inset-0 select-none {lightGround ? 'bg-[#f1f1f5]' : 'bg-[#0d0d14]'}">
  {#if isOverlay}
    <img src={SAMPLE_IMAGES.city} alt="" loading="lazy" class="pointer-events-none absolute inset-0 h-full w-full object-cover" />
  {/if}

  {#if effectMeta.kind === "timing"}
    <div bind:this={timingHostEl} class="pointer-events-none absolute inset-0"></div>
  {:else if effectMeta.kind === "text-treatment"}
    <div bind:this={timingHostEl} class="pointer-events-none absolute inset-0 flex items-center bg-white text-[13px] text-[#0d0d14]" style="font-family: Georgia, serif"></div>
  {:else if effectMeta.kind !== "vector"}
    <canvas bind:this={canvasEl} class="pointer-events-none absolute inset-0 h-full w-full"></canvas>
    <!-- Where a multi-frame video shader plays on the preview clip (empty for the rest). -->
    <div bind:this={timingHostEl} class="pointer-events-none absolute inset-0"></div>
    {#if webglFailed && !loadFailed}
      <span class="absolute inset-0 grid place-items-center text-xs text-white/50">Needs WebGL2</span>
    {/if}
  {:else}
    <div bind:this={vectorHostEl} class="pointer-events-none absolute {isOverlay ? 'inset-0' : 'inset-[12%]'}"></div>
    {#if trigger && trigger !== "scroll"}
      <div
        bind:this={cursorEl}
        aria-hidden="true"
        class="pointer-events-none absolute left-1/2 top-1/2 opacity-0 transition-[opacity,transform] duration-[240ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
        style="transform: translate(28px, 28px)"
      >
        <span bind:this={ringEl} class="absolute -left-3 -top-3 h-6 w-6 rounded-full border-2 border-violet-500 opacity-0"></span>
        <svg width="18" height="22" viewBox="0 0 18 22" class="drop-shadow">
          <path d="M1 1 L1 17 L5 13 L8 20 L11 19 L8 12 L14 12 Z" fill="#fff" stroke="#111827" stroke-width="1.5" stroke-linejoin="round" />
        </svg>
      </div>
    {/if}
  {/if}
  {#if loadFailed}
    <span class="pointer-events-none absolute inset-0 grid place-items-center text-xs {lightGround ? 'text-black/50' : 'text-white/50'}">Preview unavailable</span>
  {/if}
</div>
