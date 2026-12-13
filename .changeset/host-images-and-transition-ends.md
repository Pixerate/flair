---
"@pixerate/flair": patch
---

Fix `ImageBitmap` inputs drawing nothing, and two transitions that missed their ends.

- An `ImageBitmap` given to an image control (through `ShaderPipeline.setInput`, `setLiveSource`, or a `flairEffects()` renderer's `inputs`) no longer gives a blank frame. Flipping it on the GPU left the pass drawing to the canvas instead of its own target; the flip now puts back the framebuffers it found bound. This affected every effect that takes pictures, not only transitions.
- `transition-cosmic-vortex` shows the `to` picture at progress 1 instead of a black frame (a `pow` of a sine that rounds just below 0 there gave NaN).
- `transition-block-dissolve` (and `sampleTransition("blockDissolve")`) shows only the `from` picture at progress 0: blocks with the lowest thresholds had already switched.
