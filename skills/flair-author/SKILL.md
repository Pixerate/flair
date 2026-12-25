---
name: flair-author
description: Use when writing a custom effect for @pixerate/flair - a WebGL2 shader (GLSL with a Shadertoy-style mainImage and // @control uniforms) or an animated vector effect (an SVG with {{control}} placeholders and timed changes) - and checking it with `flair controls`. To use an existing catalog effect instead, use flair-use; check the catalog first, since 600+ effects may already do it.
---

# Authoring Flair effects

A Flair effect is one of two kinds. Pick by what it draws:

- **Shader** (GLSL ES 3.00 fragment shader): per-pixel looks: backgrounds, image filters, glows, distortions, particles. See [references/shader.md](references/shader.md).
- **Vector** (an animated SVG): crisp shapes and text that move: titles, icons, loaders, charts, lower thirds. Small, resolution-independent, and exportable as a self-playing `.svg`. See [references/vector.md](references/vector.md).

Before writing one, search the catalog (`npx flair effects --search <words>`): a preset or a few values on an existing effect is often enough.

## The rules

- **The source is the single source of truth.** Every value a person or an agent may change is a declared control: `// @control` on a shader uniform, `{{name: type …}}` in a vector picture. Defaults live in the declaration.
- **Self-contained.** A shader inlines every helper it uses (no `#include`); a vector picture has no scripts, no outside links, and no `<animate>` of its own.
- **Presets use only declared controls.** A preset is `{ name, values }` whose keys are control names.
- **`category` is one of these, exactly** (`EFFECT_CATEGORIES`); anything else is refused, including the group names the catalog browses them under (`background`, `chart`, `interface`, …): `gradient`, `organic`, `pattern`, `light`, `lighting`, `space`, `retro`, `crt`, `image`, `grade`, `cinematic`, `film`, `beauty`, `overlay`, `text`, `treatment`, `morph`, `interaction`, `pyrotechnics`, `magic`, `timewarp`, `timing`, `melt`, `montage`, `electric`, `fire`, `hologram`, `splatter`, `bubble`, `sticker`, `trail`, `path`, `particles`, `debris`, `impact`, `comic`, `anime`, `horror`, `emergency`, `meme`, `atmosphere`, `glow`, `shadow`, `relief`, `optical`, `distortion`, `audio`, `scroll`, `broadcast`, `annotation`, `ui`, `3d`, `weather`, `water`, `transition`, `loader`, `data`, `icon`, `game`, `camera`.
- **Errors keep your line numbers.** Compile errors point at lines of your own source (the wrapper compiles it after `#line 1`), so fix the line the error names.
- **Reference videos for complex motion.** For complex fluid, particle, or choreographed motion effects, generating or capturing a short reference video clip first and inspecting evenly spaced keyframes gives a concrete motion and palette target before writing GLSL or SVG.

## The check loop

1. Write the source to a file: `effect.frag` for a shader, `effect.svg` (or `effect.json` holding `{ "svg": …, "animate": [ … ] }`) for a vector effect.
2. Run `npx flair controls <file>`: it lists the parsed controls (name, type, label, default, range). For a vector file it also lists what keeps the picture from drawing and exits 1 until it is fixed. Every control you meant to declare must be there, with the default you meant.
3. Compile and look:
   - Shader: `npx flair export effect.frag -o check/ -d 0.1` renders PNG frames in headless Chrome and fails with the compiler's message (`ERROR: 0:<line>: …`, the line in your file) when it does not compile. In a page, `renderer.setSource(source)` returns `{ ok, errors: [{ line, message }] }`.
   - Vector: render it in a page with `SvgPlayer`, or write a self-playing file with `svgAnimatedMarkup` and open it.
4. Use it: `mountEffect(el, effect)` or `<FlairEffect effect={effect} />` take your own definition as well as a catalog id (see the flair-use skill).
