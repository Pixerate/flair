<script lang="ts">
  import { createEventDispatcher, onDestroy, onMount } from "svelte";

  /** The dialog's accessible name. */
  export let label: string;

  const dispatch = createEventDispatcher<{ close: void; step: number }>();

  let panel: HTMLDivElement;
  /** The sheet slides (or, on wide screens, scales) in once it is on the page, and back out before it closes. */
  let isOpen = false;
  let isClosing = false;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;

  /** Plays the exit, then closes (or runs `after`, which closes it another way). */
  function requestClose(after: () => void = () => dispatch("close")) {
    if (isClosing) return;
    isClosing = true;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(closeTimer);
      panel?.removeEventListener("transitionend", onEnd);
      after();
    };
    const onEnd = (e: TransitionEvent) => {
      if (e.target === panel) finish();
    };
    panel?.addEventListener("transitionend", onEnd);
    // In case no transition runs (reduced motion, or closed before it opened).
    closeTimer = setTimeout(finish, 260);
  }

  function onKey(e: KeyboardEvent) {
    if (isClosing) return;
    const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if (e.key === "Escape") requestClose();
    else if (typing) return;
    else if (e.key === "ArrowRight") dispatch("step", 1);
    else if (e.key === "ArrowLeft") dispatch("step", -1);
  }

  /** Moves focus into the sheet, so the keyboard acts on it. */
  export function focus() {
    panel?.focus();
  }

  /** Moves the sheet to <body>, above Starlight's header whatever stacking context the page puts us in. */
  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy: () => node.remove() };
  }

  onMount(() => {
    // Commit the closed style first (reading layout does), so the change to open transitions.
    void panel?.offsetWidth;
    isOpen = true;
  });

  onDestroy(() => clearTimeout(closeTimer));
</script>

<svelte:window on:keydown={onKey} />

<div use:portal class="fixed inset-0 z-[1000] flex items-end justify-center md:items-center md:p-6" role="presentation">
  <button class="detail-backdrop absolute inset-0 cursor-default bg-black/55 backdrop-blur-sm" class:is-open={isOpen} class:is-closing={isClosing} aria-label="Close" on:click={() => requestClose()}></button>

  <div
    bind:this={panel}
    tabindex="-1"
    role="dialog"
    aria-modal="true"
    aria-label={label}
    class:is-open={isOpen}
    class:is-closing={isClosing}
    class="detail-sheet glass-strong relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl p-3 shadow-2xl outline-none md:rounded-3xl"
  >
    <slot close={requestClose} />
  </div>
</div>

<style>
  /* Scrim fades; the sheet slides up from the bottom on phones and scales in from 0.96 on wider screens.
     CSS transitions, so closing mid-entrance reverses from wherever it has got to. */
  .detail-backdrop {
    opacity: 0;
    transition: opacity 220ms var(--ease-out);
  }
  .detail-backdrop.is-open {
    opacity: 1;
  }
  .detail-backdrop.is-closing {
    opacity: 0;
    transition-duration: 160ms;
  }

  .detail-sheet {
    transform: translateY(100%);
    transition: transform 320ms var(--ease-drawer), opacity 220ms var(--ease-out);
  }
  .detail-sheet.is-open {
    transform: translateY(0);
  }
  .detail-sheet.is-closing {
    transform: translateY(100%);
    transition: transform 220ms var(--ease-out), opacity 160ms var(--ease-out);
  }

  @media (min-width: 768px) {
    .detail-sheet {
      opacity: 0;
      transform: scale(0.96);
      transition: transform 220ms var(--ease-out), opacity 220ms var(--ease-out);
    }
    .detail-sheet.is-open {
      opacity: 1;
      transform: scale(1);
    }
    .detail-sheet.is-closing {
      opacity: 0;
      transform: scale(0.96);
      transition-duration: 160ms;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .detail-sheet,
    .detail-sheet.is-open,
    .detail-sheet.is-closing {
      transform: none;
      opacity: 0;
      transition: opacity 150ms ease;
    }
    .detail-sheet.is-open {
      opacity: 1;
    }
    .detail-sheet.is-closing {
      opacity: 0;
    }
    .detail-backdrop {
      transition-duration: 150ms;
    }
  }
</style>
