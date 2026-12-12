---
"@pixerate/flair": minor
---

Scenes can draw an effect over a cut and play one video at several speeds, the first pieces of demo-video plans (#290).

- **Overlay transitions.** A shot's `transition` takes `overlay` (`true`, or `{ atCut, overscan, dip, fadeOut }`): a transparent shader that takes `uProgress` (a sweep of light such as `comet-wand-sweep`) is drawn over the cut while the shots cut beneath it, taking no time of its own. `uProgress` reaches `atCut` on the cut; `overscan` draws it on a canvas reaching past the screen's edges and crops it, so it enters and leaves off-screen; the layers stopping or starting on the cut fade over `dip` ms; `fadeOut` fades its tail away. `scenePlan` carries it as a transition with `overlay`, `SceneCompositor` (and so `mountScene`, `recordScene` and the standalone page) draws it, and `validateScene` checks its fields and its timing: it fits within the shots either side of its cut, and no camera move runs under it. `overlaysAt`, `planOverlayDip`, `overlayAlpha` and `transitionOverlay` are exported. The exporters cut there and say so in their notes, rather than writing a cross dissolve.
- **`retime-clips`.** A timing effect that plays stretches of footage back to back, each at its own speed: `{ "clips": "0-2.4@2, 2.4-8" }` is footage seconds 0 to 2.4 at 2×, then 2.4 to 8 at 1×. A list it cannot read is refused with a sentence saying how to write one; `parseRetimeClips` reads one. Timing effects can now check their values beyond type and range (`TimingMotion.check`).
- **Agents.** The scene tools' guide describes overlay transitions, `find_layer_effects` marks effects that can be drawn over a cut (`overCut`), and edits report an overlay that is malformed, runs past its shots or crosses a camera move.
