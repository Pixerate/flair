---
"@pixerate/flair": minor
---

Add follow-up text treatments and capabilities (`scribble-fix`, `hand-loop`, `beam-outline`, `thinking-dots`, `scramble-type`, `karaoke-wipe`, `focus-dim`, `caret-glow`), the `thinking` stage, curve generators (`zigzag`, `loop`, `outline`), `dots`/`halo`/`dim`/`frost` layers, scramble/glitch ghost styles, `flow: "words"` with `rangeRects(..., { words: true })`, radial gradients, even-odd cutout paths with blur, and full Swift conformance.

The `catalog.treatment` command takes a target's `words` and `container`, and reports layers' blur, even-odd holes and radial gradients. `flairEffects().textTreatmentPlan` and the Swift `FlairEffectProvider` give plans in the shapes `@pixerate/editor`'s contract has (radial halos as concentric circles, even-odd dims as rectangles, no blur) and refuse the `thinking` stage, which the contract has no name for.
