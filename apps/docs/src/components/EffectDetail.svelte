<script lang="ts">
  import { createEventDispatcher, onDestroy, tick } from "svelte";
  import DetailSheet from "./DetailSheet.svelte";
  import { mountEffect, type MountedEffect } from "@pixerate/flair/embed";
  import { effectDefaults, loadEffect, SAMPLE_IMAGES, type EffectDefinition } from "@pixerate/flair/catalog";
  import type { EffectMeta } from "@pixerate/flair/catalog/lazy";
  import { showsOverPicture } from "../lib/overPicture";

  export let meta: EffectMeta;
  /** One of the catalog's latest additions. */
  export let isNew = false;
  /** Where it sits in the list being browsed, for "3 of 40". */
  export let position = 0;
  export let total = 0;

  const dispatch = createEventDispatcher<{ close: void; step: number; tag: string }>();

  let stage: HTMLDivElement;
  let sheet: DetailSheet;
  let mounted: MountedEffect | null = null;
  let effect: EffectDefinition | null = null;
  let preset = "";
  let copied = false;
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  /** Whether the controls list is shown; kept as the reader steps between effects. */
  let controlsOpen = false;
  /** Why the preview is not showing, or `null` while it is. */
  let failure: string | null = null;
  /** The id whose effect is mounted, so a quick step past one drops its late load. */
  let showing = "";

  $: isOverlay = showsOverPicture(meta);
  // A montage takes a list of pictures: drop several on the preview, or choose them.
  $: items = meta.inputs.items;
  let dragging = false;
  let picker: HTMLInputElement;
  /** How many of the reader's own pictures it is showing, or 0 for its samples. */
  let own = 0;
  $: lightGround = meta.kind === "vector" && !isOverlay;
  // A text treatment plays over a paragraph: on paper, or on a dark page for a preset made for dark themes.
  $: treatment = meta.kind === "text-treatment";
  $: darkPage = treatment && !!effect && effectDefaults(effect, preset ? { preset } : {}).darkTheme === true;
  // A timing effect retimes a video, and a multi-frame video shader samples its earlier frames; without one
  // either plays Flair's preview clip, so the code to copy gives it the page's video.
  $: takesVideo = meta.kind === "timing" || (effect?.id === meta.id && effect.kind === "shader" && !!effect.footage);
  $: snippet = meta.kind === "text-treatment" ? `import { mountTextTreatment, rangeRects } from "@pixerate/flair/embed";\n\nconst editor = document.querySelector("#editor");\nconst overlay = mountTextTreatment(editor, "${meta.id}"${preset ? `, { preset: "${preset}" }` : ""});\noverlay.play("checking", { lines: rangeRects(sentenceRange, editor) });` : `import { mountEffect } from "@pixerate/flair/embed";\n\nmountEffect(document.querySelector("#hero"), "${meta.id}"${takesVideo ? `, { subject: { video: document.querySelector("video") }${preset ? `, preset: "${preset}"` : ""} }` : preset ? `, { preset: "${preset}" }` : ""});`;
  $: load(meta.id);

  async function load(id: string) {
    showing = id;
    preset = "";
    own = 0;
    clearTimeout(copyTimer);
    copied = false;
    failure = null;
    mounted?.dispose();
    mounted = null;
    await tick();
    try {
      const next = await loadEffect(id);
      if (showing !== id || !stage) return;
      effect = next;
      mounted = mountEffect(stage, next, next.kind === "text-treatment" ? {} : { className: "absolute inset-0 h-full w-full" });
      if (mounted.renderer && !mounted.renderer.supported) failure = "This preview needs WebGL2.";
      else if (mounted.renderer && !mounted.renderer.status.ok) failure = "This preview could not start.";
    } catch (err) {
      if (showing !== id) return;
      failure = "This preview could not load. Try reloading the page.";
      console.warn(`Flair: could not show ${id}`, err);
    }
    sheet?.focus();
  }

  const readAsDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });

  /** Shows the reader's pictures in the montage (as data: URLs, which vector montages need too). */
  async function useFiles(list: FileList | null | undefined) {
    if (!items || !mounted || !list) return;
    const files = [...list].filter((f) => f.type.startsWith("image/")).slice(0, items.max);
    if (files.length < items.min) {
      failure = `Drop ${items.min === 1 ? "a picture" : `at least ${items.min} pictures`} (it takes ${items.min} to ${items.max}).`;
      return;
    }
    try {
      const urls = await Promise.all(files.map(readAsDataUrl));
      mounted.setSubject(urls.map((image, i) => ({ image, label: files[i]!.name.replace(/\.[^.]+$/, "") })));
      own = files.length;
      failure = null;
    } catch (err) {
      failure = err instanceof Error ? err.message : "Those pictures could not be read.";
    }
  }

  function onDrop(e: DragEvent) {
    dragging = false;
    if (!items) return;
    e.preventDefault();
    void useFiles(e.dataTransfer?.files);
  }

  function choose(name: string) {
    preset = name;
    if (effect && mounted) mounted.setValues(effectDefaults(effect, name ? { preset: name } : {}));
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
    mounted?.dispose();
  });
</script>

<DetailSheet bind:this={sheet} label={meta.name} on:close on:step let:close>
    <!-- Dropping pictures is a shortcut; the montage's "choose" button does the same from the keyboard. -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      on:dragover={(e) => {
        if (!items) return;
        e.preventDefault();
        dragging = true;
      }}
      on:dragleave={() => (dragging = false)}
      on:drop={onDrop}
      class="relative aspect-video overflow-hidden rounded-2xl {dragging ? 'ring-2 ring-[var(--flair-ink)]' : ''} {treatment ? (darkPage ? 'bg-[#111827] text-[#e5e7eb]' : 'bg-[#fbfaf7] text-[#1f2937]') : lightGround ? 'bg-[#f1f1f5]' : 'bg-[#0d0d14]'}">
      {#if isOverlay}
        <img src={SAMPLE_IMAGES.city} alt="" class="absolute inset-0 h-full w-full object-cover" />
      {/if}
      <div bind:this={stage} class="absolute {treatment ? 'inset-x-[6%] inset-y-0 flex items-center text-[clamp(15px,2.6vw,22px)]' : lightGround ? 'inset-[10%]' : 'inset-0'}" style={treatment ? "font-family: Georgia, 'Times New Roman', serif" : undefined}></div>
      {#if failure}
        <span class="absolute inset-0 grid place-items-center text-sm text-white/60">{failure}</span>
      {/if}
      <div class="absolute right-3 top-3 flex gap-1.5">
        <button class="glass-on-dark grid h-8 w-8 place-items-center rounded-full" aria-label="Previous effect" on:click={() => dispatch("step", -1)}>‹</button>
        <button class="glass-on-dark grid h-8 w-8 place-items-center rounded-full" aria-label="Next effect" on:click={() => dispatch("step", 1)}>›</button>
        <button class="glass-on-dark grid h-8 w-8 place-items-center rounded-full" aria-label="Close" on:click={() => close()}>✕</button>
      </div>
      {#if items}
        <div class="absolute bottom-3 left-3 flex items-center gap-2">
          <button class="glass-on-dark rounded-full px-2.5 py-1 text-[11px]" on:click={() => picker.click()}>{own ? `Your ${own} pictures · change` : `Drop ${items.min > 1 ? `${items.min}–${items.max}` : `up to ${items.max}`} pictures, or choose`}</button>
          <input bind:this={picker} type="file" accept="image/*" multiple class="hidden" on:change={(e) => useFiles(e.currentTarget.files)} />
        </div>
      {/if}
      {#if meta.trigger}
        <span class="glass-on-dark absolute bottom-3 left-3 rounded-full px-2.5 py-1 text-[11px]">{meta.trigger} to play</span>
      {/if}
    </div>

    <div class="px-3 pb-3 pt-5 md:px-5">
      <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 class="m-0 flex items-center gap-2.5 text-2xl font-semibold tracking-tight text-ink">
          {meta.name}
          {#if isNew}
            <span class="rounded-full bg-[var(--flair-ink)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--flair-page)]">New</span>
          {/if}
        </h3>
        <span class="text-xs text-faint">{meta.category} · {meta.kind}{total ? ` · ${position + 1} of ${total}` : ""}</span>
      </div>
      <p class="mt-2 text-[15px] leading-relaxed text-muted">{meta.description}</p>

      <div class="mt-3 flex flex-wrap gap-1" role="group" aria-label="Tags">
        {#each meta.tags as tag}
          <button
            on:click={() => close(() => dispatch("tag", tag))}
            title="Effects tagged {tag}"
            class="pressable rounded-md px-1.5 py-0.5 text-xs text-faint hover:bg-[var(--flair-glass-hover)] hover:text-ink"
          >
            #{tag}
          </button>
        {/each}
      </div>

      {#if meta.presets.length}
        <div class="mt-5 flex flex-wrap gap-1.5" role="group" aria-label="Presets">
          {#each ["", ...meta.presets] as name}
            <button
              on:click={() => choose(name)}
              aria-pressed={preset === name}
              class="pressable rounded-full border px-3 py-1 text-xs {preset === name
                ? 'border-transparent bg-[var(--flair-ink)] text-[var(--flair-page)]'
                : 'border-[var(--flair-line)] text-muted hover:border-[var(--flair-line-strong)] hover:text-ink'}"
            >
              {name || "Default"}
            </button>
          {/each}
        </div>
      {/if}

      <div class="relative mt-5 overflow-hidden rounded-xl bg-[#0b0b12] ring-1 ring-white/5">
        <pre class="m-0 overflow-x-auto bg-transparent p-4 pr-16 text-[12.5px] leading-relaxed text-slate-200"><code>{snippet}</code></pre>
        <button on:click={copy} class="absolute right-2 top-2 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] text-white/80 hover:bg-white/15">
          <!-- Both labels stay laid out, so the button keeps the width of the longer one. -->
          <span class="copy-swap">
            <span data-active={String(!copied)} aria-hidden={copied}>Copy</span>
            <span data-active={String(copied)} aria-hidden={!copied}>Copied</span>
          </span>
        </button>
      </div>

      {#if meta.controls.length}
        <div class="mt-4">
          <button
            type="button"
            aria-expanded={controlsOpen}
            aria-controls="effect-controls-panel"
            on:click={() => (controlsOpen = !controlsOpen)}
            class="flex cursor-pointer items-center gap-1 text-xs text-faint transition-colors duration-150 hover:text-ink"
          >
            <span class="controls-chevron inline-block" class:rotate-90={controlsOpen}>›</span>
            <span>{meta.controls.length} {meta.controls.length === 1 ? "control" : "controls"}</span>
          </button>
          <!-- Rows animate 0fr to 1fr; the padding sits inside the clipped box, so closed it takes no space. -->
          <div id="effect-controls-panel" aria-hidden={!controlsOpen} class="controls-disclosure grid" class:is-open={controlsOpen}>
            <div class="overflow-hidden">
              <div class="flex flex-wrap gap-1.5 pt-3">
                {#each meta.controls as control}
                  <span class="rounded-md border border-[var(--flair-line)] px-2 py-0.5 font-mono text-[11px] text-muted" title={control.type}>{control.name}</span>
                {/each}
              </div>
            </div>
          </div>
        </div>
      {/if}
    </div>
</DetailSheet>

<style>
  /* The controls list: its row grows from 0fr to 1fr, in step with the chevron. */
  .controls-chevron {
    transition: transform 200ms var(--ease-out);
  }
  .controls-disclosure {
    grid-template-rows: 0fr;
    opacity: 0;
    transition: grid-template-rows 200ms var(--ease-out), opacity 180ms var(--ease-out);
  }
  .controls-disclosure.is-open {
    grid-template-rows: 1fr;
    opacity: 1;
  }

  @media (prefers-reduced-motion: reduce) {
    .controls-chevron {
      transition: none;
    }
    .controls-disclosure {
      transition: opacity 150ms ease;
    }
  }
</style>
