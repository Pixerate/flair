---
name: flair-from-video
description: Generate new Flair effects (WebGL2 GLSL shaders, animated SVGs, or text treatments) from a reference video clip or screen recording — decomposing moments, checking catalog overlap, extracting cropped frame strips, verifying GLSL/Metal + controls, and iterating against side-by-side rendered comparison strips.
---

# Authoring Flair effects from video references

Turn a video clip or screen recording into verified Flair effects (`shader`, `vector`, or `text-treatment`), checking the existing catalog first and iterating visually against side-by-side frame strips.

## Prerequisites

Ensure Flair's build output is current at the repo root:

```bash
pnpm build
```

All commands below invoke the bundled helper at `scripts/video-ref.mjs` (`node .agents/skills/flair-from-video/scripts/video-ref.mjs`).

## 0. Dream a reference clip from a brief (optional)

When starting from a written brief rather than an existing clip or screen recording, generate a short reference video study first (for example using `buildEffectDreamPrompt` from `@pixerate/jazz/agent-core` with your video model, or `POST /api/agent/effect-dream`). Ask for a single continuous shot with no camera cuts, watermarks, or UI chrome; a uniform dark backdrop for transparent overlays; and a smooth return to the opening frame for seamless loops.

Save the generated clip as `<workDir>/dream.mp4` and feed it straight into Step 1 (`overview`) and Step 3 (`extract`). The extracted keyframes map directly to `EffectDreamClip.keyframes` (`id`, `ref`, `atMs`, `width`, `height`, `label`) for `buildEffectAuthorPrompt`.

## 1. Survey & decompose the clip

Generate an overview contact sheet across the full video:

```bash
node .agents/skills/flair-from-video/scripts/video-ref.mjs overview <video.mp4> --out <workDir>/overview --frames 16 --cols 4 --width 360
```

Inspect `<workDir>/overview/contact-sheet.png` (and the video directly if your vision tool supports video). Decompose multi-shot clips into discrete VFX moments with:
- exact `[start, end]` timestamps,
- tight spatial crop (`w:h:x:y` in source pixels) around the active effect on UI/screen recordings,
- effect kind & layer role:
  - `shader` (`background`, `overlay`, `filter`, `transition`) for per-pixel lighting, bloom, curl-noise fluid/plasma advection, and bokeh depth,
  - `vector` (`ui`, `icon`, `loader`, `text`, `annotation`, `data`) for crisp UI choreography (floating toolbars/menus, badges, callouts, icons, kinetic typography),
  - `text-treatment` for inline editor range stages (`caret`, `thinking`, `checking`, `selecting`, `typing`, `landed` in `src/catalog/treatment.ts`).

## 2. Check the catalog before writing

Flair already ships 600+ effects. Search before authoring:

- Grep the index under `skills/flair-use/references/effects/*.md`
- Query the CLI:
  ```bash
  node ./dist/cli.js effects --search <words>
  ```

Classify each moment as **Covered**, **Partial overlap** (note closest IDs and why they differ), or **Missing gap**.

## 3. Extract tight reference strips

Extract 6 evenly spaced frames per target moment, cropped tightly to the active effect region so comparison strips and structural metrics focus on the effect rather than static window chrome:

```bash
node .agents/skills/flair-from-video/scripts/video-ref.mjs extract <video.mp4> --start 4.2 --end 5.6 --frames 6 --crop 780:220:250:280 --out <workDir>/<id>/ref
```

For UI overlays, also extract a clean pre-effect frame (`--frames 1`) or pick a matching dark/light `--background` colour for contextual comparison.

## 4. Author standalone & verify controls + Metal

Follow `skills/flair-author/SKILL.md` (`references/shader.md` and `references/vector.md`) for syntax, `// @control` annotations, `{{control}}` SVG placeholders, and `EFFECT_CATEGORIES`. When writing GLSL shaders for video-reference effects:

- **Never redeclare** `#version`, `precision`, `main()`, `out vec4`, or built-ins (`iResolution`, `iTime`, `iPointer`, `iClicks`, etc.).
- **Every `uniform` must declare `// @control`** on the same line.
- **Avoid Metal reserved keywords** in GLSL identifiers so `xcrun metal` passes cleanly: never name variables or functions `half`, `sample`, `metal`, `fragment`, `vertex`, `filter`, `thread`, or `texture2D`.
- **Use constant loop bounds** (`for (int i = 0; i < 32; i++) { if (i >= uCount) break; }`).
- **Straight-alpha overlays**: accumulate premultiplied RGB/alpha and end with `unpremultiply(acc)`, plus `uBackground` and `uBackgroundAlpha` (`default=0`) so the effect composites cleanly over pages and can still be previewed on a backdrop.
- **Deterministic one-shots**: give bursts/sweeps `uAnimate` (`bool default=true`) and `uProgress` (`float min=0 max=1`) so `compare --progress 0,1` steps cleanly across reference frames.
- **Stay cheap at 1080p (`<= 4 ms` on `#bench`)**: put cheap spatial AABB early-outs (`if (abs(rel.x) > reach || abs(rel.y) > reach) continue;`) before per-particle trig/SDF/`exp`, and gate noise or `texture` taps outside active bounds so empty background pixels exit early.

Check controls, static rules, and Metal compilation (`glslangValidator` → `spirv-cross` → `xcrun metal`):

```bash
node .agents/skills/flair-from-video/scripts/video-ref.mjs check <workDir>/<id>/<id>.frag
```

## 5. Render & iterate visually against `comparison.png`

Render the draft at the exact reference dimensions and stack Reference (top row) above Candidate (bottom row):

```bash
node .agents/skills/flair-from-video/scripts/video-ref.mjs compare <workDir>/<id>/<id>.frag \
  --ref <workDir>/<id>/ref \
  --out <workDir>/<id>/eval \
  --progress 0,1 \
  --background "#0b0b12" \
  --html <workDir>/<id>/preview.html
```

Always inspect `<workDir>/<id>/eval/comparison.png` with vision:
1. Compare Row 1 (reference) vs Row 2 (candidate) frame-by-frame for silhouette, core/halo glow falloff, particle shape, palette, and motion arc.
2. Do not trust SSIM alone for stochastic particles — check visual fidelity directly and run at least one tuning pass to close visible gaps, then re-run `check` and `compare`.

## 6. Deliver standalone first, then promote

Present the standalone `.frag`/`.json` files, `comparison.png` strips, and interactive `preview.html` files first. Once the user picks which effects to ship in Flair's catalog, follow [references/catalog-promotion.md](references/catalog-promotion.md).
