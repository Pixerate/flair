<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  // The lazy entries load only the effects the hero plays, not the whole catalog.
  import { mountEffect, type MountedEffect } from "@pixerate/flair/embed/lazy";
  import { getEffectMeta, loadEffect, type ShaderEffect } from "@pixerate/flair/catalog/lazy";
  import { controlValue, parseControls } from "@pixerate/flair";

  type Theme = "dark" | "light";

  /** The live backgrounds the hero cycles through, with the preset each uses on a dark and on a light page. */
  const SCENES: { id: string; dark?: string; light: string }[] = [
    { id: "plexus-web", light: "Light" },
    { id: "prism-burst", dark: "Soft", light: "Light" },
    { id: "molten-web", light: "Light" },
    { id: "neon-warp", light: "Light" },
    { id: "neon-worms", light: "Light" },
  ];
  /** Ms each background plays before the next fades in. */
  const HOLD = 9000;
  /** Crossfades: a quick one when someone steps, a slow glide when the hero moves on by itself. */
  const MANUAL_FADE = { ms: 280, easing: "var(--ease-out)" };
  const AMBIENT_FADE = { ms: 1400, easing: "ease-out" };
  /** The most background renderers (WebGL contexts) alive at once, fading or waiting to. */
  const MAX_LAYERS = 3;

  /** A background playing (or loading) in its own element on the stage; the last is on top. */
  interface Layer {
    el: HTMLDivElement;
    mounted: MountedEffect;
    effect: ShaderEffect;
    scene: number;
    /** Fading in or in; until then it is transparent, so it can go at any time. */
    shown: boolean;
    cleanup?: ReturnType<typeof setTimeout>;
  }

  let stage: HTMLDivElement;
  let titleHost: HTMLDivElement;
  let layers: Layer[] = [];
  let index = 0;
  /** Bumped by every change of background, so a slow load that was overtaken is dropped. */
  let request = 0;
  let title: MountedEffect | null = null;
  let titleState: "loading" | "ready" | "fallback" = "loading";
  let destroyed = false;
  let webgl = true;
  let reducedMotion = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let copied = false;
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  let theme: Theme = "dark";
  let themeWatch: MutationObserver | null = null;

  $: scene = SCENES[index]!;
  $: sceneName = getEffectMeta(scene.id)?.name ?? scene.id;

  /** The page's theme, as Starlight's theme provider sets it on <html>. */
  function pageTheme(): Theme {
    return document.documentElement.dataset.theme === "light" ? "light" : "dark";
  }

  /** A scene's control values for a theme: its preset for that theme over the effect's defaults. */
  function valuesFor(effect: ShaderEffect, i: number, t: Theme) {
    const name = SCENES[i]![t];
    const preset = name ? effect.presets?.find((p) => p.name === name)?.values : undefined;
    return Object.fromEntries(parseControls(effect.source).map((c) => [c.name, controlValue(c, preset)]));
  }

  function schedule() {
    clearTimeout(timer);
    if (!reducedMotion) timer = setTimeout(() => show(index + 1, false), HOLD);
  }

  function drop(layer: Layer) {
    clearTimeout(layer.cleanup);
    layer.mounted.dispose();
    layer.el.remove();
    layers = layers.filter((l) => l !== layer);
  }

  /**
   * Moves to a background. The scene (its name and dot) changes at once, so quick
   * steps all count; the picture follows once it has loaded, fading in over the one
   * playing, which is let go only once it is covered.
   */
  async function show(next: number, manual: boolean) {
    const i = (next + SCENES.length) % SCENES.length;
    const mine = ++request;
    index = i;
    clearTimeout(timer);
    // A background still loading for an earlier step is not on screen yet: let it go.
    for (const layer of layers.filter((l) => !l.shown)) drop(layer);
    try {
      const effect = await loadEffect(SCENES[i]!.id);
      if (mine !== request || destroyed) return;
      if (effect.kind !== "shader") throw new Error(`"${effect.id}" is not a shader effect.`);
      const el = document.createElement("div");
      el.className = "absolute inset-0";
      el.style.opacity = "0";
      stage.appendChild(el);
      const mounted = await mountEffect(el, effect, {
        values: valuesFor(effect, i, theme),
        className: "absolute inset-0 h-full w-full",
      });
      const layer: Layer = { el, mounted, effect, scene: i, shown: false };
      layers = [...layers, layer];
      if (mine !== request || destroyed) return drop(layer);
      // Without WebGL2 the effect does not throw, it draws nothing: check, and fall back to the still.
      if (!mounted.renderer?.supported || !mounted.renderer.status.ok) {
        drop(layer);
        throw new Error(mounted.renderer?.supported ? "The background shader could not start." : "No WebGL2.");
      }
      // A full-screen background at device resolution costs a lot for little: one pixel per CSS pixel looks the same behind glass.
      mounted.renderer.setPixelRatio(1);
      // Keep the live renderers few when someone steps fast: the oldest is the most covered.
      while (layers.length > MAX_LAYERS) drop(layers[0]!);
      await mounted.ready();
      if (mine !== request || destroyed) return drop(layer);
      reveal(layer, manual);
    } catch (err) {
      if (mine !== request || destroyed) return;
      webgl = false;
      console.warn("Flair hero: no WebGL2, showing the still fallback.", err);
      return;
    }
    schedule();
  }

  /** Fades a layer in over the others, then lets go of the ones it covers. */
  function reveal(layer: Layer, manual: boolean) {
    const fade = manual ? MANUAL_FADE : AMBIENT_FADE;
    const ms = reducedMotion ? 0 : fade.ms;
    layer.shown = true;
    layer.el.style.transition = ms ? `opacity ${ms}ms ${fade.easing}` : "none";
    // Commit the transparent start, so the change of opacity transitions.
    void layer.el.offsetWidth;
    layer.el.style.opacity = "1";
    layer.cleanup = setTimeout(() => {
      const at = layers.indexOf(layer);
      if (at > 0) for (const old of layers.slice(0, at)) drop(old);
    }, ms + 50);
  }

  /** Repaints the playing backgrounds in the new theme's palette, in place. */
  function applyTheme(next: Theme) {
    if (next === theme) return;
    theme = next;
    for (const layer of layers) layer.mounted.setValues(valuesFor(layer.effect, layer.scene, theme));
  }

  async function copyInstall() {
    try {
      await navigator.clipboard.writeText("pnpm add @pixerate/flair");
      copied = true;
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => (copied = false), 1600);
    } catch {
      // Clipboard refused (an insecure origin, say): the command stays on screen to copy by hand.
    }
  }

  onMount(() => {
    reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    theme = pageTheme();
    themeWatch = new MutationObserver(() => applyTheme(pageTheme()));
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    show(0, false);
    mountEffect(titleHost, "iridescent-text", {
      values: { uSize: 0.96, uHalo: 0.55 },
      className: "absolute inset-0 h-full w-full",
    })
      .then(async (mounted) => {
        if (destroyed) return mounted.dispose();
        // Without WebGL2 (or when the shader cannot start) the effect draws nothing: show the plain word instead.
        if (!mounted.renderer?.supported || !mounted.renderer.status.ok) {
          mounted.dispose();
          titleState = "fallback";
          return;
        }
        title = mounted;
        await mounted.ready();
        if (!destroyed) titleState = "ready";
      })
      .catch(() => {
        if (!destroyed) titleState = "fallback";
      });
  });

  onDestroy(() => {
    destroyed = true;
    clearTimeout(timer);
    clearTimeout(copyTimer);
    themeWatch?.disconnect();
    request++;
    for (const layer of layers) {
      clearTimeout(layer.cleanup);
      layer.mounted.dispose();
    }
    layers = [];
    title?.dispose();
  });
</script>

<section class="relative left-1/2 w-screen -translate-x-1/2 overflow-hidden bg-[var(--flair-page)] text-ink">
  <!-- Live backgrounds, crossfading. -->
  <div aria-hidden="true" class="absolute inset-0">
    <!-- Each background mounts in its own layer here (see show), the newest on top. -->
    <div bind:this={stage} class="absolute inset-0"></div>
    {#if !webgl}
      <div class="absolute inset-0 bg-[radial-gradient(60%_60%_at_30%_40%,rgba(176,76,255,0.35),transparent),radial-gradient(50%_50%_at_75%_60%,rgba(47,230,224,0.25),transparent)]"></div>
    {/if}
    <!-- Quiet the background towards the page colour, most behind the title, and fade into the page below. -->
    <div class="absolute inset-0 bg-[var(--flair-page)] opacity-[var(--flair-hero-veil)]"></div>
    <div class="absolute inset-0 bg-[radial-gradient(55%_45%_at_50%_42%,var(--flair-page),transparent_75%)] opacity-[var(--flair-hero-centre)]"></div>
    <div class="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-[var(--flair-page)]"></div>
  </div>

  <div class="relative mx-auto flex min-h-[78vh] max-w-5xl flex-col items-center justify-center px-6 pb-24 pt-14 text-center">
    <!-- The title is drawn live by the iridescent-text effect and revealed once it has drawn. The plain word is
         for screen readers meanwhile, and shows only without WebGL2 (or without JavaScript). -->
    <h1 class="relative m-0 aspect-[5/2] w-full max-w-[880px]">
      <span class={titleState === "fallback" ? "iridescent-text absolute inset-0 grid place-items-center text-7xl font-black tracking-tight md:text-9xl" : "sr-only"}>Flair</span>
      <noscript>
        <span aria-hidden="true" class="iridescent-text absolute inset-0 grid place-items-center text-7xl font-black tracking-tight md:text-9xl">Flair</span>
      </noscript>
      <div bind:this={titleHost} aria-hidden="true" class="hero-title-stage absolute inset-0 {titleState === 'ready' ? 'is-ready' : ''}"></div>
    </h1>

    <p class="mt-2 max-w-xl text-lg text-muted md:text-xl">Visual effects and motion graphics for the web.</p>

    <div class="mt-10 flex flex-wrap items-center justify-center gap-3">
      <button
        on:click={copyInstall}
        class="pressable glass group inline-flex items-center gap-3 rounded-full py-2.5 pl-5 pr-3 font-mono text-sm text-ink hover:bg-[var(--flair-glass-hover)]"
        aria-label="Copy the install command"
      >
        <span class="text-faint">$</span>
        <span>pnpm add @pixerate/flair</span>
        <span class="copy-swap h-7 w-7 rounded-full bg-[var(--flair-glass-hover)] text-muted transition group-hover:text-ink" aria-hidden="true">
          <svg data-active={String(copied)} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12l5 5L20 7" /></svg>
          <svg data-active={String(!copied)} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
        </span>
        <span class="sr-only" aria-live="polite">{copied ? "Copied" : ""}</span>
      </button>
      <a href="#effects" class="pressable rounded-full bg-[var(--flair-ink)] px-5 py-2.5 text-sm font-medium text-[var(--flair-page)] no-underline hover:opacity-90">Browse effects</a>
      <a href="/getting-started/introduction/" class="pressable rounded-full px-4 py-2.5 text-sm font-medium text-muted no-underline hover:text-[var(--flair-ink)]">Docs →</a>
    </div>

    <!-- What is playing behind the title, and a way to step through. -->
    {#if webgl}
      <div class="pressable-each glass mt-12 flex items-center gap-1 whitespace-nowrap rounded-full p-1 text-xs">
        <button class="grid h-7 w-7 place-items-center rounded-full text-faint hover:bg-[var(--flair-glass-hover)] hover:text-[var(--flair-ink)]" aria-label="Previous background" on:click={() => show(index - 1, true)}>‹</button>
        <a href={`#effect/${scene.id}`} class="px-2 text-ink no-underline hover:opacity-80">{sceneName}</a>
        <div class="flex gap-1 px-1" aria-hidden="true">
          {#each SCENES as s, i (s.id)}
            <span class="h-1.5 w-1.5 rounded-full bg-[var(--flair-ink)] transition-[transform,opacity] duration-200 [transition-timing-function:var(--ease-out)] motion-reduce:transition-opacity {i === index ? 'scale-100 opacity-85' : 'scale-[0.67] opacity-30'}"></span>
          {/each}
        </div>
        <button class="grid h-7 w-7 place-items-center rounded-full text-faint hover:bg-[var(--flair-glass-hover)] hover:text-[var(--flair-ink)]" aria-label="Next background" on:click={() => show(index + 1, true)}>›</button>
      </div>
    {/if}
  </div>
</section>
