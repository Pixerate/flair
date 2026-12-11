<script lang="ts">
  import { createEventDispatcher, onDestroy, tick } from "svelte";
  import { ShaderPipeline } from "@pixerate/flair";
  import { getEffect, lookLayer, lookStack, type Look } from "@pixerate/flair/catalog";
  import DetailSheet from "./DetailSheet.svelte";
  import { drawBefore } from "./LookPreviewCard.svelte";

  export let look: Look;
  /** Where it sits in the list being browsed, for "3 of 40". */
  export let position = 0;
  export let total = 0;

  const dispatch = createEventDispatcher<{ close: void; step: number; tag: string; effect: string }>();

  let sheet: DetailSheet;
  let afterEl: HTMLCanvasElement;
  let beforeEl: HTMLCanvasElement;
  /** Where the before/after divider sits, as a percentage from the left. */
  let split = 50;
  let failure: string | null = null;
  let use: "video" | "scene" = "video";
  let copied = false;
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  let pipeline: ShaderPipeline | null = null;
  let before: { dispose(): void } | null = null;
  let raf = 0;
  /** The id being drawn, so a quick step past one drops its late start. */
  let showing = "";

  $: steps = look.steps.map((s) => ({ ...s, name: getEffect(s.effect)?.name ?? s.effect }));
  $: snippet =
    use === "video"
      ? `import { ShaderPipeline } from "@pixerate/flair";\nimport { lookStack } from "@pixerate/flair/catalog";\n\nconst video = document.querySelector("video");\nconst pipeline = new ShaderPipeline({\n  passes: lookStack("${look.id}", { source: video }),\n  width: 1280,\n  height: 720,\n  canvas: document.querySelector("canvas"),\n});\nawait pipeline.ready();\nrequestAnimationFrame(function draw(ms) {\n  pipeline.render(ms / 1000);\n  requestAnimationFrame(draw);\n});`
      : `// A scene layer graded with "${look.name}" (lookLayer(getLook("${look.id}")) writes it)\n${JSON.stringify({ subject: { video: "clip.mp4" }, ...lookLayer(look) }, null, 2)}`;
  $: show(look);

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    pipeline?.dispose();
    pipeline = null;
    before?.dispose();
    before = null;
  }

  async function show(l: Look) {
    showing = l.id;
    stop();
    failure = null;
    clearTimeout(copyTimer);
    copied = false;
    await tick();
    if (showing !== l.id || !afterEl) return;
    before = drawBefore(beforeEl, l, (ok) => {
      if (!ok) failure = "This preview needs WebGL2.";
    });
    try {
      const p = new ShaderPipeline({ passes: lookStack(l), width: 960, height: 540, canvas: afterEl });
      await p.ready();
      if (showing !== l.id) return p.dispose();
      pipeline = p;
      // Grain and gate weave move; with reduced motion it rests on one frame.
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const begin = performance.now();
      const draw = (now: number) => {
        p.render((now - begin) / 1000 + 1);
        if (!still) raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
    } catch (err) {
      if (showing !== l.id) return;
      failure = "This preview could not start.";
      console.warn(`Flair: could not show look ${l.id}`, err);
    }
    sheet?.focus();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet);
      copied = true;
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => (copied = false), 1600);
    } catch {
      // Clipboard refused: the snippet stays selectable.
    }
  }

  onDestroy(() => {
    clearTimeout(copyTimer);
    stop();
  });

  const pill = (on: boolean) =>
    `pressable rounded-full border px-3 py-1 text-xs ${on ? "border-transparent bg-[var(--flair-ink)] text-[var(--flair-page)]" : "border-[var(--flair-line)] text-muted hover:border-[var(--flair-line-strong)] hover:text-ink"}`;
</script>

<DetailSheet bind:this={sheet} label={look.name} on:close on:step let:close>
  <div class="relative aspect-video overflow-hidden rounded-2xl bg-[#0d0d14]">
    <canvas bind:this={afterEl} class="absolute inset-0 h-full w-full"></canvas>
    <canvas bind:this={beforeEl} class="absolute inset-0 h-full w-full" style="clip-path: inset(0 {100 - split}% 0 0)"></canvas>
    {#if failure}
      <span class="absolute inset-0 grid place-items-center text-sm text-white/60">{failure}</span>
    {:else}
      <span class="pointer-events-none absolute inset-y-0 w-px -translate-x-1/2 bg-white/90 shadow-[0_0_0_1px_rgba(0,0,0,0.3)]" style="left: {split}%"></span>
      <input type="range" min="0" max="100" step="0.5" bind:value={split} aria-label="Before and after divider" class="split-range absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
      <span class="glass-on-dark pointer-events-none absolute bottom-3 left-3 rounded-full px-2.5 py-1 text-[11px]">Before</span>
      <span class="glass-on-dark pointer-events-none absolute bottom-3 right-3 rounded-full px-2.5 py-1 text-[11px]">After</span>
    {/if}
    <div class="absolute right-3 top-3 flex gap-1.5">
      <button class="glass-on-dark grid h-8 w-8 place-items-center rounded-full" aria-label="Previous look" on:click={() => dispatch("step", -1)}>‹</button>
      <button class="glass-on-dark grid h-8 w-8 place-items-center rounded-full" aria-label="Next look" on:click={() => dispatch("step", 1)}>›</button>
      <button class="glass-on-dark grid h-8 w-8 place-items-center rounded-full" aria-label="Close" on:click={() => close()}>✕</button>
    </div>
  </div>

  <div class="px-3 pb-3 pt-5 md:px-5">
    <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h3 class="m-0 text-2xl font-semibold tracking-tight text-ink">{look.name}</h3>
      <span class="text-xs text-faint">look · {look.id}{total ? ` · ${position + 1} of ${total}` : ""}</span>
    </div>
    <p class="mt-2 text-[15px] leading-relaxed text-muted">{look.description}</p>

    <div class="mt-3 flex flex-wrap gap-1" role="group" aria-label="Tags">
      {#each look.tags as tag}
        <button
          on:click={() => close(() => dispatch("tag", tag))}
          title="Looks tagged {tag}"
          class="pressable rounded-md px-1.5 py-0.5 text-xs text-faint hover:bg-[var(--flair-glass-hover)] hover:text-ink"
        >
          #{tag}
        </button>
      {/each}
    </div>

    <div class="mt-5">
      <p class="m-0 text-xs text-faint">{steps.length === 1 ? "Made with" : `${steps.length} steps, each over the one before`}</p>
      <ol class="m-0 mt-2 flex list-none flex-wrap items-center gap-1.5 p-0">
        {#each steps as s, i}
          {#if i > 0}<li aria-hidden="true" class="text-faint">→</li>{/if}
          <li>
            <button class={pill(false)} title="Open the {s.name} effect" on:click={() => close(() => dispatch("effect", s.effect))}>
              {s.name}{s.preset ? ` · ${s.preset}` : ""}
            </button>
          </li>
        {/each}
      </ol>
    </div>

    <div class="mt-5 flex gap-1.5" role="group" aria-label="Use it on">
      <button class={pill(use === "video")} aria-pressed={use === "video"} on:click={() => (use = "video")}>Picture or video</button>
      <button class={pill(use === "scene")} aria-pressed={use === "scene"} on:click={() => (use = "scene")}>Scene layer</button>
    </div>
    <div class="relative mt-3 overflow-hidden rounded-xl bg-[#0b0b12] ring-1 ring-white/5">
      <pre class="m-0 overflow-x-auto bg-transparent p-4 pr-16 text-[12.5px] leading-relaxed text-slate-200"><code>{snippet}</code></pre>
      <button on:click={copy} class="absolute right-2 top-2 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] text-white/80 hover:bg-white/15">
        <span class="copy-swap">
          <span data-active={String(!copied)} aria-hidden={copied}>Copy</span>
          <span data-active={String(copied)} aria-hidden={!copied}>Copied</span>
        </span>
      </button>
    </div>
  </div>
</DetailSheet>
