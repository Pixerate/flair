# @pixerate/flair

<p align="center">
  <strong>Visual effects and motion graphics for the web: WebGL2 shader effects, animated vector effects, a catalog of ready-made looks, and a UI-agnostic, agent-ready effect editor.</strong>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@pixerate/flair"><img src="https://img.shields.io/npm/v/@pixerate/flair.svg?style=flat-square&color=violet" alt="npm version" /></a>
  <a href="https://github.com/Pixerate/flair/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Pixerate/flair/ci.yml?branch=main&style=flat-square" alt="CI build status" /></a>
  <a href="https://pixerate.github.io/flair/"><img src="https://img.shields.io/badge/demo-live-a855f7.svg?style=flat-square" alt="Live demo" /></a>
  <a href="https://github.com/Pixerate/flair/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square" alt="MIT License" /></a>
</p>

---

## 🌟 Overview

Flair gives products a library of good-looking, configurable visual effects — hero backgrounds, textures, light, image and video treatments, transitions, loaders, UI components, animated icons and charts — and the tools to author, direct and export more of them, by hand or with an agent.

### Core Capabilities

- 🎨 **Effect catalog (`@pixerate/flair/catalog`, `/catalog/lazy`)**: **824 effects** with controls and presets across 60 categories in 11 groups — **549** WebGL2 shaders, **240** animated SVGs, **18** inline text treatments, **10** footage retimings and **7** camera moves. [Browse them live](https://pixerate.github.io/flair/) or jump to [the catalog table](#-the-catalog).
- ⚡ **Shader engine**: Shadertoy-style GLSL ES 3.00 fragment and instanced sprite shaders with inline `// @control` uniforms, line-numbered compile errors, pointer/click/trail (`iPointer`, `iClicks`, `iTrail`), sound (`iAudio`, `iSpectrum`, `iBeat`) and scroll (`iScroll`) inputs, multi-pass pipelines, offscreen frame extraction, shared-context thumbnails and Metal/Swift export.
- ✒️ **Vector motion (`@pixerate/flair/vector`) & primitives (`@pixerate/flair/motion`)**: declarative SVG animation (`SvgMotion`) with `{{control}}` placeholders, springs and cubic-beziers, stroke draw-ons, path motion, shape morphs, letter-by-letter text, DOM number counters, and 25 reusable [motion primitives](#motion-primitives) — pure at any timestamp (`svgFrame`) or interactive (`SvgPlayer`).
- 🧩 **Drop-in embeds (`@pixerate/flair/embed`, `/react`, `/svelte`)**: mount any shader or vector effect onto an image, `<video>`, SVG, text or audio source in one call (`mountEffect`, `<FlairEffect>`, `use:flairEffect`), play one-shot UI overlays (`playMoment`), respect `prefers-reduced-motion`, and record MP4, WebM, GIF or PNG in the browser (`recordEffect`) or Node (`exportEffect`).
- 🎛️ **Effect editor (`@pixerate/flair/editor`)**: headless state for an effect's source, values, keyframes, presets and timeline, built on [`@pixerate/editor`](https://github.com/Pixerate/editor)'s undo history and command registry with no UI framework assumed.
- 🤖 **Agent-native, bring your own model**: every editing and scene action is a validated command exposed as MCP-shaped tools with model instructions; your app supplies the UI, model and keys.
- 🎬 **Directing and interchange**: multi-shot `Scene` timelines with layered effects, transitions, 3D camera moves and motion blur; layout/cut validation, headless simulation, and export to Lottie, Apple Motion, FCP7 XML and CMX 3600 EDL.

---

## 📦 Entry points

| Import | What it provides | Runtime dependencies |
| :--- | :--- | :--- |
| `@pixerate/flair` | Shader engine, vector motion, time and easing, colour, blending, transitions, scenes, interchange exporters | None (browser-safe) |
| `@pixerate/flair/catalog` | `EFFECTS`, `getEffect`, `findEffects` (also by `video` use and `tags`), `effectTags`, `effectDefaults`, `effectControlSchema`, `renderVectorEffect`, `vectorControls`, GLSL helpers, sample images, `textImage` | None |
| `@pixerate/flair/catalog/lazy` | The catalog loaded on demand: `EFFECT_META` (every effect's id, name, category, description, tags, controls, presets' names, inputs and video use), `findEffectMeta`, `effectTags`, `getEffectMeta`, and `loadEffect(id)` for an effect's shader or picture | None |
| `@pixerate/flair/vector` | `SvgMotion`, `svgFrame`, `svgView`, `SvgPlayer`, `svgFrameMarkup`, `svgViewBox`, `animateCount`, `formatCount`, `morphPaths`, `morphSequence`, `svgAnimatedMarkup` (an animated `.svg` file), `svgMotionIssues` | None |
| `@pixerate/flair/motion` | Motion primitives: `PRIMITIVES` (entrances, exits, emphasis and path motions as JSON descriptors), `applyPrimitive`, `removePrimitive`, `primitiveTags` | None |
| `@pixerate/flair/embed` | `mountEffect`, `subjectValues`: any catalog effect on a page, applied to a picture, video, SVG, words or a path; `playMoment`: an effect played once over an element; `playRouteTransition`: one that covers the page while the route changes; `recordEffect`: MP4, WebM, GIF or PNG frames in the browser; `mountScene`, `recordScene`, `SceneCompositor`: scenes with their layers and transitions | None |
| `@pixerate/flair/react` | `<FlairEffect>`: any catalog effect applied to a subject; `<VectorEffect>`, `<SvgPlayerView>`: vector effects as React components, server-rendered as a still; `useFlairMoment()` | `react` ≥ 18 (optional peer) |
| `@pixerate/flair/svelte` | `flairEffect` action: any catalog effect applied to a subject; `vectorEffect` action, `vectorEffectStill`: vector effects in Svelte, server-rendered as a still; `flairMoment` action | `svelte` ≥ 5 (optional peer; types only) |
| `@pixerate/flair/embed/lazy`, `/react/lazy`, `/svelte/lazy` | The same `mountEffect` (async), `playMoment`, components and actions, loading each effect by id when first used instead of the whole catalog (see [Loading the catalog on demand](#loading-the-catalog-on-demand)) | As their full entries |
| `@pixerate/flair/editor` | `EffectEditor`, effect documents, keyframe tracks, renderer bindings, parameter-panel binding, agent tools and instructions, and `effectDocumentFromAnimation` / `loadAnimation` for scenes from `@pixerate/editor`'s animation editor | `@pixerate/editor` ≥ 0.55 (optional peer; only its dependency-free `/history`, `/commands`, `/tools`, `/animation`, `/animation-editor` and `/parameters` subpaths) |
| `@pixerate/flair/integrations` | `flairEffects()`: Flair's catalog, camera moves and motion primitives as an effects provider for `@pixerate/editor`'s editors (its `@pixerate/editor/effects` contract) | `@pixerate/editor` ≥ 0.254 (optional peer, the first version with timing effects; ≥ 0.224 with `kinds` that leave out `timing`, ≥ 0.148 leaving out `camera` too): `/effects`, plus the subpaths `/editor` uses once an authoring session opens |
| `@pixerate/flair/testing` | `installFakeWebGl`, `FakeGl`: a fake WebGL2 context, so code that renders with Flair runs in jsdom, Node or CI with the same pixels every time (any test runner) | None |
| `@pixerate/flair/node` | `exportEffect` and `exportMotionGraphic`: render a catalog effect (on a picture, video, SVG, words or a path) or a shader to MP4, WebM, MOV, GIF, PNG frames or animated SVG, through headless Chrome (and ffmpeg for video) | Node.js |

The `flair` CLI inspects shaders, writes standalone pages and directs scenes (see [CLI](#-cli)).

---

## 🏗️ Architecture

```mermaid
graph TD
  subgraph Effects["Effects (no dependencies)"]
    Catalog["catalog: 824 effects + presets"]
    Shader["shader engine: controls, compile, render, GIF, HTML"]
    Vector["vector motion: SvgMotion, SvgPlayer"]
    Time["time: clocks, easing, keyframes, noise"]
  end
  subgraph Editing["Editing (@pixerate/flair/editor)"]
    Doc["EffectDocument: source, values, tracks, presets"]
    Editor["EffectEditor: state, playhead"]
    Cmds["commands → MCP tools"]
  end
  PE["@pixerate/editor: history, commands"]
  Host["Your app: UI (any framework) + your model"]

  Catalog --> Shader
  Catalog --> Vector
  Doc --> Editor
  Editor --> Cmds
  PE --> Editor
  PE --> Cmds
  Editor -- bindShaderRenderer / bindSvgView --> Shader
  Editor --> Vector
  Host --> Editor
  Host -- tool calls --> Cmds
```

Flair stays free of LLM SDKs and UI frameworks. Your app owns the interface and the model. Flair owns the rendering, the effect model and the tool surface.

---

## 🚀 Quickstart

```bash
npm install @pixerate/flair
# For the editor:
npm install @pixerate/flair @pixerate/editor
# For the ready-made React (or Svelte) controls panel:
npm install @pixerate/editor-react
```

Using a coding agent? Give it Flair's skills, so it finds effects and wires them up without reading this whole README (see [Agent skills](#agent-skills)). In Claude Code, install the plugin:

```text
/plugin marketplace add Pixerate/flair
/plugin install flair@pixerate
```

For other agents (Cursor and others), copy the skills into the project: `npx flair skills install`.

### 1. Drop in a catalog effect

```ts
import { ShaderRenderer, SvgPlayer, ThumbnailPool, animateCount } from "@pixerate/flair";
import { getEffect, effectDefaults, renderVectorEffect } from "@pixerate/flair/catalog";

// A shader background (overlay effects have `transparent: true`: render them with { alpha: true })
const aurora = getEffect("aurora")!;
if (aurora.kind === "shader") {
  const preview = new ShaderRenderer(document.querySelector("#hero")!);
  preview.setSource(aurora.source);
  preview.setValues(effectDefaults(aurora, { preset: "Ember", values: { uSpeed: 0.5 } }));
}

// Many shader cards sharing one WebGL context, animating only while hovered
const pool = new ThumbnailPool({ hoverOnly: true });
// An effect that builds up once (a path drawing on) replays it each time its card shows, held built when still
const tube = getEffect("glass-tube")!;
if (tube.kind === "shader") pool.register(card, tube.source, effectDefaults(tube), undefined, { build: tube.build });
// A grade splits its card: the picture before it on the left, graded on the right (its `before`, like { uAmount: 0 })
const grade = getEffect("colour-grade")!;
if (grade.kind === "shader") pool.register(gradeCard, grade.source, effectDefaults(grade), undefined, { before: grade.before });

// An animated SVG effect, with scroll-triggered playback or hover reset (hideWhenPaused + reset())
const spinner = getEffect("spinner")!;
if (spinner.kind === "vector") {
  new SvgPlayer(document.querySelector("#loading")!, renderVectorEffect(spinner, { accent: "#0ea5e9" }), {
    hold: spinner.hold,
  });
}

// A still sticker (no animation): any vector effect as markup, for a page or the server
import { svgFrameMarkup } from "@pixerate/flair/vector";
const sticker = getEffect("die-cut-sticker")!;
if (sticker.kind === "vector") document.querySelector("#badge")!.innerHTML = svgFrameMarkup(renderVectorEffect(sticker, { label: "NEW!", shape: 4 })) ?? "";
// Any animated sticker gives its settled still the same way: svgFrameMarkup shows the last frame by default.

// Standalone DOM number counter using Flair's clock and easing curves
animateCount({
  element: document.querySelector("#year")!,
  from: 2010,
  to: 2026,
  ms: 900,
  ease: "out",
});
```

With `loop: false` a player plays once and stays on its last frame (like CSS `animation-fill-mode: forwards`); add `hideWhenPaused` to hide it at the end instead.

Text effects (`category: "text"`) can sit inside a heading:

- **`inline: true`** frames just the text, from cap height to baseline. The backdrop is hidden, and outlines, glows, underlines and drips spill over the text around it. Inline text keeps its full size at any length: the picture gets wider instead of the text shrinking. Give the container `display: inline-block`, `height: 0.72em` and the viewBox's aspect ratio.
- **Overhang**: each text effect writes `data-overhang="top right bottom left"` (in ems) on its `<svg>`, saying how far it reaches past its box when it comes to rest. `svgInlineLayout(motion.svg)` (from `@pixerate/flair/vector`) reads the aspect ratio and the overhang. Use the overhang as a margin to keep room for drips and glows.
- **Typeface**: every text effect takes `font` and `weight`, and `font: "inherit"` uses the heading's font.
- **Colour**: colour controls take any CSS hex, `rgb()` or `hsl()` colour, or `currentColor` to follow the text colour around it, so one effect suits light and dark themes. Effects whose default text is light on a dark backdrop need an ink colour that shows on your page.

```ts
const motion = renderVectorEffect(getEffect("drip-text") as VectorEffect, { word: "Slop", inline: true, font: "inherit", outline: "currentColor" });
const { aspectRatio, overhang: o } = svgInlineLayout(motion.svg)!;
Object.assign(host.style, { display: "inline-block", height: "0.72em", aspectRatio: `${aspectRatio}`, margin: `${o.top}em ${o.right}em ${o.bottom}em ${o.left}em` });
new SvgPlayer(host, motion, { loop: false });
```

Find effects with `findEffects({ text: "glow", category: "light", kind: "shader" })` (or `findEffects({ category: "magic" })` for fantasy and sci-fi spell VFX), or by a group of related categories with `findEffects({ group: "Backgrounds" })` (`EFFECT_CATEGORY_GROUPS` lists them, and `categoryGroup(category)` gives a category's group). Each effect has an `id`, `name`, `description`, `category`, `tags` and optional `presets`. Tags cut across categories: `findEffects({ tags: ["glass"] })` gathers every glass look (text, panes, lenses, stained glass, a prism) and `tags: ["reflection"]` every mirror; several tags find effects with all of them. `effectTags()` lists every tag with how many effects carry it, the most used first, and `effectTags(query)` the tags of the effects a query finds (`effectTags({ category: "fire" })`: the tags to narrow fire effects by). Tags are written in kebab-case (`motion-blur`, `game-boy`); a query's tags are matched in any case, with spaces as hyphens. Image effects default to built-in sample pictures, so they look right before you set `uImage` to your own URL.

#### What an effect takes

`effectInputs(effect)` says what you can give an effect and how it answers the pointer, worked out from the effect itself:

```ts
import { effectInputs, findEffects, getEffect, textImage } from "@pixerate/flair/catalog";

effectInputs(getEffect("image-duotone")!);
// { accepts: ["image", "video", "svg"], images: [{ name: "uImage", wants: "picture" }], video: "filter", interactions: [], transparent: false, … }
effectInputs(getEffect("typewriter")!);
// { accepts: ["text"], texts: [{ name: "text", holds: "copy" }, { name: "font", holds: "font" }], interactions: [], … }
effectInputs(getEffect("click-ripple")!).interactions; // ["click"]

findEffects({ accepts: ["video"] }); // effects that run on video
findEffects({ accepts: ["text"], kind: "vector" }); // animated titles and labels
findEffects({ accepts: ["image"], interaction: ["hover"] }); // pictures that react to hovering
findEffects({ transparent: true }); // overlays to lay over a page, picture or video
```

- `accepts`: `image` (any picture URL), `video` (a live `<video>`, with `setLiveSource`), `svg` (an SVG URL, drawn with its transparency), `text` (words for a text control, or for a text mask through `textImage("…")`), `mask` (a shape with transparency whose silhouette the effect uses: an icon, a logo, a word), `path` (SVG path data for a shape control), `audio` (sound it reacts to, from reading `iAudio`, `iSpectrum` or `iBeat`).
- `images`: each image control's name, and whether it `wants` a `picture`, a `mask` or `text`.
- `texts`: each text control's name, and whether it `holds` `copy`, a `font`, a `path` or `glyphs`.
- `interactions`: `hover`, `press`, `click`, `trail` (follows where the pointer has been), `pointer` (follows where it is) or `scroll` (follows the page's scrolling), from the pointer and scroll built-ins a shader reads or a vector effect's `trigger`.
- `transparent`, `video` and `trigger`, as on the effect.

`findEffects` filters on `accepts` (all of them), `interaction` (any of them; `[]` for effects that don't answer the pointer), `transparent` and `output` (`image`: shaders that make a still, leaving out transitions and sound-driven effects; `video`: shaders that run on or make video; `vector` or `animation`: SVG effects), and the `catalog.search` command takes the same filters and lists each effect's `accepts` and `interactions`. The `interactive` tag is kept in step with `interactions`. `canOutputImage`, `canOutputVideo`, `canOutputVector`, `isTransitionEffect` and `isAudioReactiveEffect` answer the same questions for one effect.

#### Put an effect on a page

`@pixerate/flair/embed` pairs a catalog effect with what it takes and runs it, shader or vector, in one call. `mountEffect(host, effect, { subject })` takes a subject:
- `{ image }`: a picture's URL.
- `{ video }`: a playing `<video>`, shown live.
- `{ svg }`: an SVG, as markup or a URL.
- `{ text }`: words, typed into a vector effect, or drawn with `textImage` for a shader's text or mask.
- `{ path }`: path data.
- `{ audio }`: sound for an audio-reactive shader: a playing `<audio>` or `<video>` (still heard), a microphone's `MediaStream` (not played back) or a Web Audio node.

It puts the subject in the right control (see `effectInputs`) and throws a sentence if the effect can't take it.

```ts
import { mountEffect } from "@pixerate/flair/embed";

mountEffect(el, "image-duotone", { subject: { image: "/team.jpg" }, preset: "Spotify" });
mountEffect(el, "crt", { subject: { video: document.querySelector("video")! } });
mountEffect(el, "neon-outline", { subject: { svg: logoMarkup } });
mountEffect(el, "typewriter", { subject: { text: "Hello there" } });
mountEffect(el, "transition-wipe", { subject: [{ image: "/a.jpg" }, { image: "/b.jpg" }] });
mountEffect(el, "spectrum-bars", { subject: { audio: document.querySelector("audio")! } });
mountEffect(el, "scroll-draw"); // scroll effects follow the page by themselves
const m = mountEffect(el, "click-ripple"); // overlays get a transparent canvas, interactive effects answer the pointer
m.setValues({ uSpeed: 2 });
m.dispose();
```

`subjectValues(effect, subject)` gives the control values (and live sources) without mounting anything, for `ShaderRenderer`, `ShaderFrames` or `renderVectorEffect`.

In React, `<FlairEffect effect="image-duotone" subject={{ image: "/team.jpg" }} style={{ aspectRatio: "16 / 9" }} />` (from `@pixerate/flair/react`) does the same. In Svelte, use `<div use:flairEffect={{ effect, subject }}></div>` (from `@pixerate/flair/svelte`). Either way the effect fills its element, so size it with CSS.

**Interactive backdrops.** A shader that answers the pointer (`dot-grid`, `grid-spotlight`) only sees events that reach its canvas, so elements on top of it hide the pointer. Pass `pointerScope: "window"` to `mountEffect`, `<FlairEffect>`, `use:flairEffect` or `ShaderRenderer` and it follows the pointer over them too; hover and presses still count only inside the canvas's bounds.

**Reduced motion.** Every effect respects `prefers-reduced-motion` by default (`reducedMotion: "user"` on `mountEffect`, `<FlairEffect>` and `use:flairEffect`): a shader renders one rest frame and stops (its `rest` time in seconds, else its `build`, else 1; a one-shot driven by `uProgress` shows its end), a vector effect shows its last frame, a UI component its rest state. `"always"` forces the still; `"never"` always animates (editors and previews). The engine takes the same option: `new ShaderRenderer(el, { reducedMotion: "user", restTime: 2 })`, whose `play()` does nothing while it holds the still.

**Moments.** `playMoment(anchor, effect, options)` plays a shader or vector effect once over an element (or `"viewport"`): a transparent overlay that lets the pointer through, sized to the element (grown by `outset` for effects that spill), following it as the page scrolls, and removed with its canvas and GL context once it has played (`duration`, else the effect's own length). It settles `true` when it played, and `false` when it played nothing: under reduced motion, without WebGL2 for a shader, for an element off the page, or when `signal` aborts. Keep a CSS fallback for those.

```ts
import { playMoment } from "@pixerate/flair/embed";

await playMoment(card, "success-check", { outset: 16 });
```

In React, `useFlairMoment()` returns a function that plays one over a ref or element, and stops any still playing on unmount; in Svelte, `use:flairMoment={{ effect, key }}` plays each time `key` changes (once on mount without a `key`).

**Cues, holds and fit.** Some effects name points in their play (`effect.cues`, listed in the effect index and in `getEffectMeta(id).cues`): `goo-drop-reveal` has `covered` (890 ms, its splat over the whole frame) and `uncovering` (1150 ms, the wipe starting). `onCue(name)` is called at each one; `hold: { at, until }` pauses on the cue's frame (or at ms into the play) until the promise settles, fulfilled or rejected, then plays on. `fit: "cover"` fills the overlay with a vector effect's picture and crops its edges (SVG `preserveAspectRatio` `slice`; the default `"contain"` letterboxes it), so a 320×200 effect over `"viewport"` covers portrait and ultrawide screens alike. `momentCues(effect, values, length)` gives the cue times a moment will use.

```ts
await playMoment("viewport", "goo-drop-reveal", {
  values: { label: "" },
  fit: "cover",
  onCue: (cue) => cue === "covered" && swapContent(),
  hold: { at: "covered", until: contentRendered },
});
```

**Page and route transitions.** `playRouteTransition({ effect, navigate, ready })` puts those together: it plays the effect over the viewport with `fit: "cover"`, calls `navigate` at its `covered` cue (or `at`), holds covered until `ready()` settles (default: two animation frames after `navigate` settles), then uncovers the new page. When the moment plays nothing (reduced motion, no WebGL2 for a shader) it changes the route inside a `document.startViewTransition` crossfade where the browser has one, else at once (`fallback: "none"` skips the crossfade). It settles `"moment"`, `"crossfade"` or `"instant"`, and rejects with `navigate`'s or `ready`'s error once the page is uncovered.

```ts
import { playRouteTransition } from "@pixerate/flair/embed";

await playRouteTransition({ effect: "goo-drop-reveal", values: { label: "" }, navigate: () => router.push("/projects") });
```

Call it from a click handler or the router, not from a component that unmounts on navigation: `useFlairMoment()` stops its moments when its component unmounts, which would remove the cover mid-transition, so call `playMoment` / `playRouteTransition` from `@pixerate/flair/embed` directly for moments that outlive the component that starts them.

Effects that show a picture (image, transition, morph, time-warp and the like) take transparent pictures too, such as SVG icons (Lucide and similar sets draw black `currentColor` strokes on a clear background). They lay the picture over a backdrop: `uBackdrop` (white by default) shows through its clear parts. Set `uBackdropAlpha` to 0 to keep the picture's alpha instead, and render with `{ alpha: true }` to lay the result over the page (`mountEffect`, `recordEffect`, `exportEffect` and `effectStack` do this for you). `SAMPLE_IMAGES.icon` is a Lucide-style sample icon. SVGs are rasterised at 2048 px on the long edge, so icons stay sharp.

#### Recording an effect

`recordEffect(effect, options)` (from `@pixerate/flair/embed`) records a catalog effect, applied to a subject, to a file in the browser, with no server and no extra dependencies:

```ts
import { recordEffect } from "@pixerate/flair/embed";

const mp4 = await recordEffect("image-duotone", { subject: { image: "/team.jpg" }, preset: "Spotify" });
const webm = await recordEffect("crt", { subject: { video }, format: "webm", duration: 5 });
const music = await recordEffect("spectrum-bars", { audio: "/song.mp3", duration: 10 }); // the sound drives it and is muxed in
const gif = await recordEffect("typewriter", { subject: { text: "Hello there" }, format: "gif", width: 640, height: 360, fps: 25 });
const overlay = await recordEffect("click-ripple", {
  format: "webm",
  alpha: true,
  pointer: { clicks: [{ x: 640, y: 360, time: 0.2 }] }, // or (t) => ({ pointer: [x, y, hover, press] })
  onProgress: (f) => (bar.value = f),
});
download(mp4); // a Blob
```

- **Formats.** `mp4` (H.264) or `webm` (VP9, else VP8) are encoded with WebCodecs and written by small built-in muxers: a faststart MP4 (`moov` before `mdat`) and a WebM with no `Cues`. `gif` uses gifenc. `png` gives a ZIP of numbered frames (`frame-0001.png`, …), so every format is one `Blob`. The default is `mp4` where the browser encodes H.264, else `webm`. When the browser can't make a format, it rejects with a sentence that names the formats that would work.
- **Exact frames.** Frame `i` is drawn at `start + i / fps` off screen, so the result is the same whatever the page is doing. Shaders render with `ShaderFrames`. A `<video>` subject is paused and sought to each frame's time, then put back. A canvas subject is drawn as it is, so draw it for each frame in `beforeFrame(time)`. Vector effects are drawn with `svgView` and rasterised.
- **Defaults.** 1280 × 720 at 30 fps. The length is a shader's `loop`, or a vector effect's picture plus its `hold`, else 4 s. The bitrate is `width × height × fps × 0.15`. Video sizes round up to even numbers. `recordingPlan(effect, options)` tells you what a recording will be (format, size, frames, encoder) before any frame is drawn.
- **Interaction.** Shaders that answer the pointer play their idle demo unless `pointer` scripts it, with the same `pointer`, `clicks` and `trail` that `ShaderFrames.render` takes. Click-triggered vector effects take `steps` (ms). Scroll effects play their idle demos too.
- **Sound.** `audio` takes a decoded `AudioBuffer` or an audio file's URL (fetched and decoded at 48 kHz). Audio-reactive shaders follow it frame for frame: each frame's `iAudio`, `iSpectrum` and `iBeat` come from `analyseAudioBuffer` at that frame's time, so the same file always makes the same video. The stretch from `start` to `start + duration` becomes the video's sound track: AAC in an `mp4`, Opus in a `webm` (encoded with WebCodecs' `AudioEncoder`, muxed by the same built-in muxers). Where the browser has no AAC encoder, the default format falls back to `webm`, and an explicit `mp4` is refused with a sentence. Pass `audioTrack: false` for the picture alone. `gif` and `png` have no sound, so there the audio only drives the picture.
- **Motion blur.** `shutterAngle` (degrees, 0 to 360; default 0, off) blurs movement as a film camera does: the shutter is open for `(shutterAngle / 360) / fps` seconds from each frame's time, and the frame is the average of `shutterSamples` pictures (2 to 32, default 8) drawn at the middles of that time's slices. 180 is a film camera's usual. Pictures are averaged in premultiplied alpha, so transparent recordings get no dark fringes. The pointer, the sound, a `<video>` subject and `beforeFrame` are all taken at each sub-frame's time, and recording takes `shutterSamples` times as long. Out-of-range values are refused with a sentence naming the range. `checkShutter`, `shutterTimes` and `FrameAverager` are exported for frames of your own.
- **Transparency.** `alpha` defaults to `drawsAlpha(effect, values)`: true for an overlay (`transparent`) unless its `uBackgroundAlpha` is turned up to 1 (`sparkles` with its "With background" preset records an opaque mp4), and for a picture effect whose `uBackdropAlpha` is below 1. It is kept in `webm` (VP9/VP8 with an alpha channel, encoded as a second stream and stored as `BlockAdditions`, as Chrome does), in `png`, and in `gif` (one see-through colour, so edges are hard). An `mp4` has no alpha, so asking for both is refused. When alpha is off, transparent pixels are laid over `background` (black for shaders, white for vector effects).

Limits: video needs WebCodecs (Chrome and Edge 94+, Safari 16.4+ for H.264, and Firefox 130+). Safari doesn't play alpha WebM, so use PNG frames there. Everything is held in memory until the end, so record long or 4K clips in parts. Vector effects are rasterised once per frame, which is slower than shaders. A picture from another site needs CORS, as on screen.

#### Effects on video

Image controls can show a playing `<video>` (or a canvas) instead of a picture. `setLiveSource(name, video)` puts it in the control named `name`. The video's current frame is uploaded each time it changes, and a paused preview still follows the video. The renderer never plays, seeks or loops the video itself. The control's value keeps its URL, so documents, presets and agents still see a plain string.

```ts
const crt = getEffect("crt") as ShaderEffect;
const video = Object.assign(document.createElement("video"), { src: "/clip.mp4", muted: true, loop: true, crossOrigin: "anonymous" });
await video.play();
const preview = new ShaderRenderer(host);
preview.setSource(crt.source);
preview.setLiveSource("uImage", video); // null goes back to the URL
```

Each shader with an image control has a `video` field that says how it suits video:

- `filter`: treats each frame on its own, so it works as a live filter (CRT, film look, duotone, glitch, ASCII and others).
- `transition`: blends two pictures, so it works between two clips (put one video in `uFrom` and one in `uTo`).
- `interactive`: reacts to the pointer, and works over video too (magnifier, hover reveal and others).
- `stills`: runs on video but is made for a still picture. Time-warp effects move the picture to fake motion of their own, and the morph effects need shapes in fixed places. To retime real footage, use the timing effects (below).
- `none`: its picture is rendered text or a silhouette mask.

`findEffects({ video: ["filter", "transition"] })` lists the effects that suit video. The `catalog.search` command takes the same filter.

A video from another site needs `crossOrigin = "anonymous"` and that site's CORS consent. Without it, the control shows black and `onImageError` explains why. For frame-exact output, step the video with `ShaderFrames`: pause the video, then for each frame `await seekVideo(video, t); frames.render(t)`. Both `ShaderRenderer.ready()` and `ShaderFrames.ready()` wait for each live video's first frame.

#### Multi-frame video shaders

Shaders with `footage` (`category: "timewarp"`, `video: "filter"`) read up to 8 additional moments of a video (`iFootage1`..`iFootage8`, 9 frames total with `uImage`) in a single deterministic draw. Unlike `timing` effects (which blend whole frames on the CPU), each frame can be tinted, offset, scaled, masked by motion, or mapped to different regions of the canvas; unlike the `stills` timewarp shaders (`time-echo`, `chrono-split`, `image-slit-scan`), they sample the footage's own motion.

| Effect | What it does | Edge |
| --- | --- | --- |
| `video-trail` | Earlier video frames behind the current one, tinted, faded, offset and scaled by age. | `blank` |
| `motion-trail` | Only what moved leaves a tinted trail; the still background stays clean. | `blank` |
| `video-slit-scan` | Each row or column shows a slightly different moment, bending and stretching motion. | `clamp` |
| `video-chrono-split` | Red, green and blue from slightly different moments, fringing movement only. | `clamp` |
| `strobe-sequence` | Movement frozen at even intervals in one frame, like a multiple-exposure sports photo. | `blank` |
| `time-grid` | A wall of tiles all playing the same clip, each a beat behind the last. | `loop` |

- **Before start & at loops:** `blank` leaves out frames before `0` (no held ghost of frame 0); `clamp` holds the first/last frame; `loop` wraps modulo the clip's duration.
- **Subjects:** A seekable `<video>` (finite duration) samples its frames in `mountEffect`, `recordEffect` and scene layers. A still image (`{ image }`, `{ svg }`, `{ text }`, canvas) falls back to the single picture. A live stream (non-finite or zero `duration`) is refused with a clear error because it cannot be sought. A scene's `camera` move moves the stage over the layer as usual.

#### Retiming video: timing effects

Timing effects (`kind: "timing"`, category `timing`) retime footage. A shader sees one picture at one time, so these are not shaders. Each is a pure function that, for every moment of the result, names the footage frames to show, with weights, and how to blend them (`average`, or `lighten` where the brightest wins). Any frame can be drawn on its own, in any order, and only the footage it needs is decoded.

| Effect | What it does |
| --- | --- |
| `retime-speed` | Slower or faster throughout. Slowed, it blends the frames either side; sped up, it averages the frames it passes over. |
| `retime-ramp` | Eases from full speed into slow motion round one moment and back out, like a sports replay. |
| `retime-clips` | Stretches of footage back to back, each at its own speed: `clips: "0-2.4@2, 2.4-8"` plays footage seconds 0 to 2.4 at 2× (typing, say), then 2.4 to 8 at 1× (the result). A clip without `@rate` plays at 1×; a list it cannot read is refused with a sentence saying how to write one (`parseRetimeClips` from `@pixerate/flair/catalog` reads one). |
| `retime-reverse` | Plays backwards. |
| `retime-boomerang` | Forwards then backwards, `loops` times, sped up. |
| `retime-freeze` | Stops on one frame, holds it for `hold` seconds, and plays on. |
| `retime-stutter` | Replays short snatches a few times before moving on. |
| `retime-step` | Holds each frame at a low frame rate, for a stop-motion look. |
| `frame-echo` | Each frame with fading copies of the frames just before it. |
| `long-exposure` | A shutter held open for `exposure` seconds. Averaged, water turns silky and crowds melt away. With `lighten`, lights draw streaks. `build` keeps the shutter open from the start, and `fade` dims older frames. |

```ts
import { mountEffect, recordEffect } from "@pixerate/flair/embed";
import { getTimingEffect, timingLength, timingSample } from "@pixerate/flair/catalog";

mountEffect(host, "long-exposure", { subject: { video }, preset: "Light trails" }); // without a subject, a preview clip of Flair's own
const mp4 = await recordEffect("retime-ramp", { subject: { video }, preset: "Sports replay" }); // as long as the retimed clip

const longExposure = getTimingEffect("long-exposure")!;
timingLength(longExposure, 6000); // ms of the result for 6 s of footage
timingSample(longExposure, { time: 2000, footage: 6000 }, { exposure: 1 });
// { frames: [{ time: 1000, weight: 1/31 }, …, { time: 2000, weight: 1/31 }], blend: "average" }
```

`timingSample` holds times within the footage, snaps them to its frames (`fps`, default 30), merges repeats, caps a moment at `MAX_TIMING_FRAMES` (128, about 4 s at 30 fps; longer exposures take evenly spaced frames) and makes the weights add up to 1. `TimingRenderer` draws a moment from any `TimingFootage`: a size, a length and a `frame(ms, out)` that writes RGBA. It keeps the frames it read, so the next moment of a long exposure reads only what is new. `videoFootage(video, width, height)` (in `/embed`) makes footage from a `<video>`, and `previewFootage` makes Flair's preview clip, which shows its own time so a retime reads plainly. Blending runs on the CPU, so `mountEffect` previews at up to 640 pixels across.

For agents, `catalog.search` takes `kind: "timing"`, and the `catalog.timing` command gives a retime's length and the footage frames at given times. `effect.load` refuses timing effects. In a scene, a layer with a video subject takes one as its `timing` (see Layers and transitions, below). `flairEffects` offers them to `@pixerate/editor`'s editors through `timingLength` and `timingSample` (see 4b).

In Node, `exportEffect` (and `flair render <id> --video clip.mp4 -o out.mp4`) retimes a video file with no browser. ffmpeg decodes the clip once to raw frames in a temporary folder (`width × height × 4` bytes a frame, deleted afterwards). The output takes the video's own size and frame rate unless you set them, and lasts as long as the retimed clip. The clip's own sound would not follow a retime, so it is left out; pass `audio` (`--audio`) to mux another track. `shutterAngle` adds motion blur as usual.

#### Text treatments: how edits to text look

Text treatments (`kind: "text-treatment"`, category `treatment`) are the look of edits to a range of someone's text, as an agent (or a collaborator) makes them. A treatment never changes the text: the host passes its line rectangles (a range that wraps has several, and they may change while a stage plays), and the treatment draws in an overlay behind or above them. Each has six stages, each with its own timing, easing and colours:

- `caret`: the agent's insertion point, with a name tag when the host gives a `label` (loops until stopped; `blink` makes it blink).
- `thinking`: a typing indicator at the agent's caret while it works out its next edit (loops until stopped).
- `checking`: a sweep across the word or line being looked at.
- `selecting`: the selection appearing over what will be replaced.
- `typing`: the word being typed (the host's `text`), drawn over the one it replaces in the host's font, with the caret at its end.
- `landed`: what changed, tinted, then fading.

Every stage has a version without motion for Reduce Motion: its values are held at one moment and it fades instead (`reduced`, with a default for each stage). `color` is always the agent's colour, so several agents can be told apart.

| Treatment | Looks like | Adapted from |
| --- | --- | --- |
| `soft-sweep` (the default) | The writing partner's look: a soft gradient sweeping across each line, a selection growing in the agent's colour, a tint on what changed that fades. | Swash's `WritingPartnerOverlay` |
| `marker-swipe` | A highlighter swiping behind the words (multiplied, like ink). | `highlighter` |
| `glow-underline` | A glowing underline sweeping on and wiping away from its tail, and a glowing caret. | `swoosh-underline`, `cursor-glow` |
| `shimmer` | A loading skeleton: the words sit on rounded pills while a bright glint streaks across them twice. | `skeleton-shimmer`, `shine-sweep`, `animated-badge` |
| `scan-line` | A bright scanning line with a fading trail. | `scanline-sweep` |
| `presence` | A collaborator in a shared document: a blinking caret with a coloured name tag, an outline pulsing round what is checked. | `presence-cursors`, `typewriter` |
| `design-frame` | A design tool's selection: a thin box with square corner handles. | `selection-frame` |
| `ribbon-curl` | When an edit lands, a translucent gradient swash is drawn across the new word: a thin tail loops once and swells into an arc that hooks over the word's end, shedding sparkles, then dissolves into frosted particles (`frost`) as it erases (pale on light pages; `darkTheme`, or the *Dark theme* preset, makes it a glowing lilac for dark ones). It stays on the word it marks, weaving through it: under the letters along its tail and downstroke, over them on its loop and arc (any ribbon or sparkles layer can do this with `behind` stretches). The ribbon is drawn only once the edit has landed: while the word is being typed there is just a tint, the typed text and the caret. | `swoosh-underline`, `orbit-swoosh`, `sparkle-trail` |
| `scribble-fix` | While `selecting`, the old word is scribbled out in a back-and-forth cross-hatch (`zigzag`); when the edit lands, a hand-drawn underline settles under the new word. | `scribble-out` |
| `hand-loop` | While `checking`, a wobbly marker loop (`loop`) draws itself round the word or phrase; `bracket: true` (or the *Bracket* preset) draws a margin bracket down the side of a multi-line range. | `hand-circle`, `bracket-note` |
| `beam-outline` | While `checking`, a bright beam with a fading tail (`windowColors`) travels round a continuous rounded outline (`outline`) hugging the range's lines. | `border-beam`, `gradient-border` |
| `thinking-dots` | Three hopping dots (`dots`, staggered in turn) and a soft radial ping halo (`halo`) at the agent's caret while `thinking`. | `bouncing-dots`, `pulse-ping` |
| `scramble-type` | While `typing`, the ghost text settles out of flickering random glyphs (`ghostStyle: "scramble"`) or flashes red and cyan glitch copies (`ghostStyle: "glitch"`), then lands as plain text. | `scramble-text`, `glitch-text` |
| `karaoke-wipe` | When the edit lands, the new words light up one at a time, left to right (`flow: "words"` with `target.words` from `rangeRects(..., { words: true })`). | `caption-karaoke` |
| `focus-dim` | While `checking`, everything in `target.container` outside the range dims slightly with a soft feathered edge (`dim` even-odd cutout with `blur`). | `focus-box`, `spotlight` |
| `caret-glow` | A soft radial light (`halo` radial gradient) round the caret that breathes while present or thinking and brightens while typing. | `cursor-glow`, `pulsing-halo` |
| `comet-sweep` | While `checking`, twin interwoven ribbons (`ribbon`) arc across the range shedding `sparkles`; when the edit lands, a lit `outline` beam and `frost` frame what changed. | `comet-wand-sweep`, `arcane-block-transform`, `beam-outline` |
| `brush-wash` | Paints a tapered watercolour or gouache brushstroke (`ribbon` behind the text): a light wet wash sweeps across while `checking`, a firm stroke lays down on `selecting`, and a two-tone brush daub with a pooled lower rim settles behind what changed and dries away on `landed`. | `watercolor-bloom`, `image-watercolor`, `paint-swatch` |

A treatment's stages are data (fills, bands, carets, tags, covers, the typed word with optional scramble/glitch styles, corner handles, staggered dots, radial halos, even-odd container dimmers with feather blur, and tapering gradient ribbons, sparkles and frost particles along explicit or generated curves — `zigzag`, `loop`, `outline` — with `"{{control}}"` placeholders), so the web and Swift draw the same thing. `textTreatmentPlan` turns a stage at a moment into a layer plan: rectangles, gradients, text, colours and opacities in the host's coordinates (y down), and whether each goes behind or above the text. It is pure, so the same treatment, values, stage, time and target give the same plan everywhere. Swift's `FlairTextTreatments.plan` computes it with the same arithmetic from the same data, and the Swift tests check that it matches plans written by TypeScript (`pnpm swift:meta`).

```ts
import { caretAt, mountTextTreatment, rangeRects } from "@pixerate/flair/embed";

// An SVG behind the editor's text and one above it.
const overlay = mountTextTreatment(editor, "soft-sweep", { values: { color: "#af52de" } });
const caret = overlay.play("caret", () => ({ caret: caretAt(node, offset, editor), label: "Partner" })); // followed every frame
await overlay.play("checking", { lines: rangeRects(sentence, editor) }).finished;
overlay.play("selecting", { lines: rangeRects(word, editor), caret: caretAt(node, end, editor) });
// While typing over it: cover the old word and draw what has been typed, in the text's font.
const typing = overlay.play("typing", () => ({ lines: rangeRects(word, editor), text: typed, caret: typedCaret, background: "#fff", font: getComputedStyle(editor).font }));
```

`rangeRects(range, container)` gives a DOM `Range`'s lines in the container's coordinates (from the text it holds, rectangles on a line merged), and `caretAt(textNode, offset, container)` the insertion point. Several stages, and several agents' overlays, can play at once; `play` returns a playback to `update`, `stop` or await (`finished`). `reducedMotion` is `"user"` by default (the visitor's setting), or `"always"` / `"never"`; a host that draws its own frames passes `clock` and `autoplay: false` and calls `render()`. `mountEffect(el, "presence")` (and the docs gallery) plays a treatment's scripted edit on a paragraph of its own: the caret arrives, a sentence is checked and two words are fixed (`previewTextTreatment`). Recording, exporting and the effect editor refuse treatments, saying what to use instead.

For agents, `catalog.search` takes `kind: "text-treatment"`, and the `catalog.treatment` command shows what a stage draws over a range (its lines, and optionally its words and container) at given times, with or without motion (over a sample phrase, its words and a container when no range is given). `flairEffects()` offers them to `@pixerate/editor`'s editors as `text-treatment` effects (`capabilities.supportsTextTreatments`, with `soft-sweep` as `defaultTextTreatment`). Its `textTreatmentPlan(id, { stage, time, target, reduceMotion }, values)` gives Flair's own plan in the shapes the editor's contract has, with `color` (the agent's colour) as `"#rrggbb"`: radial halos become concentric circles, even-odd dims the rectangles between their holes, and blur is left out; it refuses `thinking`, which the contract has no name for (draw it with `textTreatmentPlan` from `/catalog` or `mountTextTreatment`). In Swift, `FlairEffectProvider` is a `TextTreatmentProvider`, and `FlairTextTreatmentLayers` a `TextTreatmentRenderer` (see 4b).

#### Pixels in and out, and Web Workers

Image controls also take pictures that are not on the page: an `ImageBitmap`, a WebCodecs `VideoFrame`, an `ImageData` or an `OffscreenCanvas`. A canvas is uploaded on every frame; a still is uploaded once, so pass the next picture to `setLiveSource` before each frame that should show it (the same object again uploads its changed pixels). A `VideoFrame` stays yours to `close()` once the frame that shows it has been rendered.

`ShaderFrames` runs in a Web Worker as it does on a page. Give it an `OffscreenCanvas` (or let it make one where there is no `document`), and take each frame out with `readImageData()` (RGBA, 8 bits a channel, rows top down, sRGB, not premultiplied: an `ImageData`) or `await toImageBitmap()`, which a Worker can transfer to the page without copying. In a Worker, image URLs load with `fetch` and `createImageBitmap`. SVG URLs cannot be decoded there: rasterise them on the page and pass the bitmap.

```ts
// worker.ts
import { ShaderFrames } from "@pixerate/flair";
const frames = new ShaderFrames({ source, width: 1920, height: 1080, canvas: new OffscreenCanvas(1920, 1080) });
self.onmessage = async ({ data: { time, frame } }: MessageEvent<{ time: number; frame: VideoFrame }>) => {
  frames.setLiveSource("uImage", frame);
  frames.render(time);
  frame.close();
  const bitmap = await frames.toImageBitmap();
  self.postMessage(bitmap, [bitmap]);
};
```

The demo's `#pixels` page checks that each kind of picture arrives the right way up, on the page and in a Worker, and times a 1080p frame rendered and read out each way.

#### Effect stacks and feedback

`ShaderPipeline` renders several shaders as one picture on one WebGL2 context. Each pass draws into a texture of its own, and the last pass is the output (on `canvas`, or from `readImageData()` / `toImageBitmap()`). A pass's image controls take their pictures from:

- `"previous"`: the pass before.
- `{ pass: n }`: another pass's output (the frame before's, for a later pass).
- `"feedback"`: the pass's own last frame, for trails, echoes and anything that builds on itself.
- A picture, as with `setLiveSource`.

`blend: "over"` draws a pass over the one before by its alpha, for overlays. `effectStack` (from the catalog) turns catalog shaders into passes: each filter reads the layer below, and overlays are drawn over it.

```ts
import { ShaderPipeline } from "@pixerate/flair";
import { effectStack } from "@pixerate/flair/catalog";

const stack = new ShaderPipeline({ passes: effectStack(["aurora", "crt", "vignette-grain"]), width: 1280, height: 720 });
stack.render(2.5);

// A trail: each frame mixes the pointer's glow into the frame before.
const trail = new ShaderPipeline({
  passes: [{ source: `uniform sampler2D uLast; // @control filter=linear wrap=clamp
void mainImage(out vec4 c, in vec2 f) {
  vec4 last = texture(uLast, f / iResolution.xy) * 0.94;
  c = max(last, vec4(smoothstep(24.0, 0.0, distance(f, iPointer.xy))));
}`, inputs: { uLast: "feedback" } }],
  width: 640, height: 360,
});
```

With feedback, a frame depends on the frames before it, so render them in order from the start (or from `resetFeedback()`) to get the same frames every time. Each pass costs about one draw plus a mipmap; at 1080p, a three-effect stack measured within a millisecond of a single `ShaderFrames`.

##### Masks and regions

`setMask(mask)` (or the `mask` option) limits where a pipeline's effect applies, on the GPU.

- **Coverage** comes from a picture's alpha (or its luminance, with `channel: "luminance"`), stretched to the output.
- **A region** is a rectangle in output pixels from the top left, with a soft edge `feather` pixels wide. Given both, coverage is the picture's times the region's.
- **`invert`** turns coverage round.
- **Where coverage is 0, `under` shows.** That's usually the picture the effect changes, either given directly or as `{ pass: n }` for a pass's output. Without `under`, coverage multiplies the output's alpha instead, as for a generator laid over something else.

0 means untouched and 1 means the full effect, as with `@pixerate/editor/effects`' render `mask`.

```ts
const filtered = new ShaderPipeline({
  passes: effectStack(["crt"], { source: photo }),
  width, height,
  mask: { picture: selection, under: photo }, // the CRT look only where the selection is
});
filtered.setMask({ region: [40, 40, 320, 180], feather: 12, under: photo });
```

##### In a host's WebGL context

A compositor or editor that draws with WebGL2 can give the pipeline its own context (`gl`) and keep frames on the GPU, with no read back:

- The host's textures go into image controls as `{ texture, width, height }` (rows bottom up). They are copied at each render, and their own filtering is left alone.
- The output is `outputTexture`, ready to sample, or it can be drawn into a framebuffer of the host's with `render(t, { target })`.

After every call the pipeline leaves the host's state as it found it: framebuffers, viewport, program, texture units, vertex array, scissor, depth, stencil, culling, blending, colour mask, clear colour and unpack flags. `dispose()` frees only what the pipeline made. At 1080p, drawing a two-effect stack into a host framebuffer measured 0.5 ms a frame, against 6.7 ms to read it back and upload it again.

```ts
const pipeline = new ShaderPipeline({ passes: effectStack(["crt"]), width, height, gl: hostGl });
pipeline.setInput(0, "uImage", { texture: layerTexture, width, height });
pipeline.render(t, { target: hostFramebuffer }); // or sample pipeline.outputTexture
```

##### Float layers, colour and alpha

`format: "rgba16f"` or `"rgba32f"` makes every pass draw into float textures, for 16- and 32-bit layers and HDR. The default is `"rgba8"`. Float formats need `EXT_color_buffer_float`, and `"rgba32f"` also needs `OES_texture_float_linear`; without them the constructor says which to use instead. The contract:

- **Shaders see sRGB-encoded colour in every format**, as they are written, so an effect looks the same at any depth. In a float format, values keep their precision between passes and may go above 1 or below 0.
- **8-bit in and out** (`readPixels`, `readImageData`, pictures in image controls) are sRGB-encoded, with straight (not premultiplied) alpha, as `ImageData` is.
- **Float in and out** are in **linear light** (sRGB primaries), with straight alpha. Colour may exceed 1, the same as `@pixerate/editor/effects`' `EffectPixels.float`. A float picture `{ width, height, data: Float32Array }` (rows top down) goes into an image control like any other input. `readFloatPixels()` gives the output.
- **Conversion runs on the GPU**, with the sRGB curves extended past 0–1 (sign-preserving), so HDR survives: an output of 2.0 reads back as 4.95 in linear light.

Overlay shaders (`category: "overlay"`) have `transparent: true`: they write coverage to `fragColor.a` and draw nothing elsewhere, so render them with `new ShaderRenderer(host, { alpha: true })` (or `new ThumbnailPool({ alpha: true })`) and lay the canvas over a picture, video or page. Overlays with a background opacity control (`sparkles`, `bokeh`, `circular-spectrum`, `bass-pulse`, `vinyl`, `gemstone`, `chrome-text`, `floor-reflection`) draw on clear by default; their "With background" preset ("On the platter" for `vinyl`) or `uBackgroundAlpha: 1` gives them a full-frame background. Every other shader that paints a `uBackground` colour gets the same "Background opacity" control, at 1 by default so it looks as before: below 1 the background colour is keyed out of the frame (colour to alpha, `withBackgroundOpacity`), so a generator such as `neon-ripple` keeps its glow and hue and sits over whatever is under it. `drawsAlpha(effect, values)` says when an effect needs an `alpha` canvas. Some overlays are added light: give `glare-sweep`'s canvas `mix-blend-mode: plus-lighter` and it adds exactly (over `image-duotone`, that is the duotone with the gliding glare it used to have built in). Interaction effects answer the pointer. Interactive shaders read `iPointer` and `iClicks`, so they work in any `ShaderRenderer` with no wiring, and play an idle demo when nobody is pointing (turn off "Demo when idle" to stop it). Vector micro-interactions carry a `trigger`: pass it to the player, `new SvgPlayer(host, renderVectorEffect(effect), { trigger: effect.trigger })`. A hover or press trigger plays to the end while hovered or held and back again after; a click trigger plays the next step on each click, so toggles turn on and off. Hosts can drive them too, with `player.setActive(on)` and `player.advance()` (from a keyboard handler, say).

To morph between any two SVG shapes, `morphPaths(from, to)` (from `@pixerate/flair/vector`) returns two paths with one structure, so `attrs: { d: [a, b] }` blends them point by point: curves and arcs are read, pieces are paired by position and size, and a piece with no partner grows from or shrinks to a point (draw them with `fill-rule="evenodd"`). `morphSequence` does the same for three or more shapes. `feature-morph` morphs two photos from five matching points, and `silhouette-morph` morphs any two silhouettes or logos (or words, through `textImage`).

#### Motion primitives

`@pixerate/flair/motion` holds the motion vocabulary as data: reusable entrances, exits, emphasis and path motions that work on any element of an `SvgMotion`. Each primitive is a JSON descriptor (`id`, `kind`, `description`, `params` with labels, defaults, units and ranges, and a default `ms` and `ease`), so people and agents can list and describe them without running anything; the expansion behind each id is a pure function.

| Kind | Primitives |
| :--- | :--- |
| Entrance (600 ms, ease out) | `entrance.fade`, `.pop`, `.slap` (a sticker slapped down: big and turned, past full size, settling straight), `.grow`, `.slide` (direction, distance), `.wipe` (direction), `.iris` (circle or box), `.split` (horizontal or vertical), `.zoom`, `.rise`, `.draw` (outline on, then the fill) |
| Exit (450 ms, ease in) | `exit.fade`, `.shrink`, `.slide`, `.wipe` (a wipe in reversed), `.undraw` |
| Emphasis | `emphasis.pulse`, `.shake` (settles), `.teeter`, `.wave`, `.color-pulse`, `.spin`, `.wiggle` (seeded noise) |
| Path | `path.follow` (along a path id, `orient`, from/to fractions), `path.text` (a `<text>`'s words set along a `<path>` by id, moving from/to fractions of its length, `lift` off it) |

```ts
import { applyPrimitive, removePrimitive, PRIMITIVES } from "@pixerate/flair/motion";

let motion = { svg: '<svg viewBox="0 0 200 100"><rect id="card" x="10" y="10" width="80" height="40"/></svg>' };
const pop = applyPrimitive(motion, { primitive: "entrance.pop", target: "card" });
if (pop.ok) motion = pop.motion; // else pop.message says what to fix ("Did you mean …?")
const pulse = applyPrimitive(motion, { primitive: "emphasis.pulse", target: "card", delay: 800, params: { count: 2 } });
// pulse.tag ("emphasis.pulse@card") takes it off again: removePrimitive(motion, pulse.tag)
```

A use is checked whole (primitive, target id, params, timing) before anything changes, and applies all or nothing. The result is plain `SvgAnimation`s (tagged with the use) and, where needed, a wrapper group round the element (so uses stack: an entrance, emphasis and an exit each move their own group) or a clip path in the element's own box (wipes, irises and splits, so text needs no measuring). Primitives that scale or turn round the centre measure the element's box from the markup; give `box` (viewBox units) for text. Emphasis takes `repeat` and `alternate` too. Defaults match `@pixerate/editor`'s animation editor.

#### An animated SVG file

`svgAnimatedMarkup(motion, options)` (from `@pixerate/flair/vector`) writes any `SvgMotion` as one self-contained `.svg` that plays and loops on its own, with no script and no player: put it in an `<img src>`, open it as a file, or inline it. The changes are written as SMIL, so it needs no DOM to make:

```ts
import { effectDefaults, getEffect, renderVectorEffect, type VectorEffect } from "@pixerate/flair/catalog";
import { svgAnimatedMarkup } from "@pixerate/flair/vector";

const effect = getEffect("stat-counter") as VectorEffect;
const svg = svgAnimatedMarkup(renderVectorEffect(effect, effectDefaults(effect)), { hold: effect.hold })!;
img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`; // or save it as stat-counter.svg
```

- **Options**: `hold` (ms on the last frame, default 600), `duration` (the loop, default the picture's length plus `hold`), `loop: false` to play once and stay on the last frame, `steps` (ms) for click-triggered effects, `fps` (default 30) for what is sampled, and `idSuffix`.
- **How it is written**: each attribute change is one `<animate>` (a `transform` is one `<animateTransform>` per function), and eases are exact `keySplines` (a cubic-bezier `ease` is written as given, unless it overshoots 0–1, which SMIL cannot spline, so it is sampled). Repeated cycles are written cycle by cycle (an alternating one with its spline turned round), a `strobe` as exact held frames, and a spring ease is sampled at `fps`. `draw` animates `stroke-dashoffset`, `along` becomes `<animateMotion>` on the path, `view` animates the `viewBox` (keeping `data-fixed` and `data-nonscaling` elements as the player does), and `solo` toggles `display`. Counts and written text are one `<tspan>` per text, shown in turn, sampled at `fps`. Every element starts on the first frame, so it still shows that where SMIL does not run.
- **Limits**: a count that changes faster than `fps` can be up to half a sample out. A change cut short by the next one, or a `matrix` transform, is sampled. A `view` that frames an element by id (it needs layout) is left out, as in `svgFrameMarkup`. Attributes SMIL cannot blend change in steps. Ids the picture refers to (gradients, filters, paths followed) get a suffix, a hash of the motion by default, so two files inlined in one page don't clash. `#id` selectors in a `<style>` are not renamed. Interaction triggers (hover, press, click) cannot be written as SMIL, so a click-triggered effect plays its `steps` on a timer.
- **Size**: catalog effects come out at 1 to 105 KB (`drip-text` is the largest).

### React

`@pixerate/flair/react` wraps the player, so a page needs no ref, effect or dispose of its own. `<VectorEffect>` plays a catalog vector effect by id, `<SvgPlayerView>` any `SvgMotion`:

```tsx
import { VectorEffect } from "@pixerate/flair/react";

<h1>
  Stop the <VectorEffect id="drip-text" values={{ word: "Slop", inline: true, font: "inherit" }} loop={false} />
</h1>;
```

- **Server rendering**: both render a still of the last frame as markup (`"first"` for hover and press triggers; set `poster` for another), sized from the viewBox, so the page hydrates with the picture in place. The `SvgPlayer` takes over after mount and is disposed on unmount.
- **Reduced motion**: under `prefers-reduced-motion: reduce` the still stays. `reducedMotion="always"` or `"never"` overrides it.
- **Size**: a block as wide as its container, with the viewBox's aspect ratio. With `inline` (or an effect whose `inline` control is on) it is an `inline-block` 0.72em high, sitting on the baseline like a capital letter; pass a CSS length to `inline` for another height. Add `contain` to keep room for what spills past the text (a margin of its overhang).
- **Plays when seen**: an effect that plays once (`loop={false}`, no trigger) waits until it is scrolled into view, so one further down the page doesn't finish before anyone sees it. Pass `playOnEnter={false}` to start at mount.
- **Props**: player options (`loop`, `autoplay`, `speed`, `hold`, `trigger`, `steps`, `pauseWhenHidden`, `playOnEnter`, `clock` …), `values` and `preset` for an effect, `onPlayer` for the player itself, and any `<span>` attribute (`elementId` sets the host's `id` on `<VectorEffect>`). Values are compared by content, so an inline object does not restart it; pass `<SvgPlayerView>` a memoised `motion`.

Without React or Svelte, `svgFrameMarkup(motion, { at: "last" })` (from `@pixerate/flair/vector`) gives the same still as safe `<svg>` markup with no DOM, for any server or framework.

### Svelte

`@pixerate/flair/svelte` does the same for Svelte 5, as plain TypeScript (no `.svelte` files, so nothing to compile). The `vectorEffect` action plays an effect by `id` (or any `motion`) in its element, and `vectorEffectStill` gives the server-rendered still:

```svelte
<script>
  import { vectorEffect, vectorEffectStill } from "@pixerate/flair/svelte";

  let { word = "Slop" } = $props();
  const params = $derived({ id: "drip-text", values: { word, inline: true, font: "inherit" }, loop: false });
  const still = $derived(vectorEffectStill(params));
</script>

<h1>Stop the <span use:vectorEffect={params} style={still.style}>{@html still.markup}</span></h1>
```

- **Params**: the React props, as one object: `id` with `values` and `preset`, or `motion`; player options; `poster`, `reducedMotion`, `inline`, `contain`, `onPlayer`. An effect that plays once waits until it is scrolled into view, as in React. A change remakes the player (values by content; `speed` without remaking), and it is disposed when the element goes.
- **Still**: `markup` is the still's layer and `style` the host's size from the viewBox, with the same rules as React. The action hides the still while the player runs and keeps it under `prefers-reduced-motion`. Without `vectorEffectStill` it makes its own still and sizes the element on the client.
- **Attachments**: `{@attach fromAction(vectorEffect, () => params)}`, with `fromAction` from `svelte/attachments`.

### Effects as UI components

Some effects are UI components in all but name, and say so: their metadata (`effectMeta(effect).ui`, `getEffectMeta(id).ui` from `/catalog/lazy`) and `flairEffects()`' summaries and descriptions carry a `ui` field, `@pixerate/schemas`' `UiDescriptor` (what component type it `implements`, its `contract`: props as JSON Schema, controlled `state` and `events`, `a11y`, `colorRoles`, `sizing`; the `platforms` it renders on; an `example`; and a `contentHash` that changes whenever its output does, so a sync can tell). Next to it, `uiBindings` says which controls the contract drives: `props` (prop → control), `colors` (colour role → colour control, e.g. `{ "track-on": "on", "track-off": "off", surface: "background" }`, so a theme restyles it by role) and `state` (`{ checked: { interaction: "click" } }`: a boolean the click steps flip; `{ open: { interaction: "hover" } }` for a tooltip; `{ open: { interaction: "click", mode: "dismiss", openAt } }` for a toast whose one step comes in and goes away, open resting `openAt` ms in; `{ value: { interaction: "scrub", control, min, max, track } }` for a slider). Effects without `ui` are not meant as UI. The hints are `UI_HINTS` in `@pixerate/flair/catalog` (and `/catalog/lazy`); so far `toggle-switch` (`switch`), `progress-bar` and `xp-bar` (`progress`), `gauge` (`gauge`, a `data-visual`), and the shader loaders `liquid-loader` and `flame-loader` (`loader`).

**Loaders with real progress.** A `loader` takes one prop, `value`: how far along a job is, 0–1, or `null` while the job cannot tell (the loader plays its own loop). `uiBindings.progress` says how: `value` fills its `control` (scaled into its range) and turns off its `animate` control, and `null` turns `animate` back on. To assistive tech it is a progress bar (`aria-valuenow` 0–100, left out while it cannot tell), named by the `label` option:

```tsx
<FlairEffect effect="liquid-loader" data={{ value: job.progress ?? null }} label="Generating image" style={{ height: 120 }} />
```

Hosts give them typed data and, for a switch, own its state:

```ts
import { mountEffect } from "@pixerate/flair/embed";

mountEffect(el, "gauge", { data: { value: 88, max: 160, unit: " km/h", label: "Speed" } });
const wifi = mountEffect(el2, "toggle-switch", {
  state: { checked: false },
  label: "Wi-Fi",
  onEvent: (event, { checked }) => save(checked).then(() => wifi.setState!({ checked })),
});
```

```tsx
const [checked, setChecked] = useState(false);
<FlairEffect effect="toggle-switch" state={{ checked }} onEvent={(_, d) => setChecked(d.checked as boolean)} label="Wi-Fi" />
<FlairEffect effect="progress-bar" data={{ value: 40, label: "Uploading" }} />
```

- **Discovery**: filter components with `findEffects({ ui: true })` (or `ui: "gauge"` for a specific `implements` type; `uiComponentTypes()` lists them), `findEffectMeta({ ui: true })`, or `npx flair effects --ui [type]`. Agents use `catalog.search` with `ui` (each result names its `ui` type; a type no effect implements is refused with the list), then `effect.load` and `ui.setData` `{ data }`, which fills the loaded component's controls from typed data, checked against its contract, all or nothing.
- **Data** fills the controls `uiBindings.props` names (including structured arrays like `stat-cards` `items`, `leaderboard` `items`, `insight-cards` `items`, `sparkline` `values`, and `step-progress` `steps`; `setData` merges new data in). A prop that is unknown, mistyped or out of range is refused with a sentence, and so is data that does not fit as a whole: an item holding the delimiter its control is split on (a `stat-cards` value of `"4,800"`: write `"4800"` or `"4.8k"`; a `step-progress` step holding `·`), more than one `flagged` insight card, a `step-progress` `current` past its `steps` (unused steps are hidden), and a `slider-scrub` `value` outside `[min, max]` or `min` not below `max`. Slot fields an item leaves out (`insight-cards` `source`, `body`) are blank, never the demo copy. `renderVectorEffect(effect, values, { data })` and `<VectorEffect data={…} />` / `use:vectorEffect={{ id, data }}` also accept `data` directly (`uiValues(effect, data)` exposes the resolved control values). Plain `values` (the text controls) still work, under the data.
- **State**: given `state` (`checked` for switches/checkboxes/toggles, `open` for tooltips/toasts, `value` for `slider-scrub`), user interactions fire `onEvent("change", { … })` and nothing moves until the host passes the new state (`setState`, or the `state` prop/param); without `state` the component manages itself and still fires `change`, keeping keyboard focus and a pointer drag as it changes. `setState` refuses a value of the wrong type or out of range, or a state the component does not have, with a sentence. An open `toast-notification` rests in view (its one click step slides in and away again, so open is part way in) until it is dismissed (a click or Escape). Stateless action buttons (`copy-button`, `press-button`, `send-button`, `download-button`, `link-hover`, `button-hover-fill`) fire `"copy"` or `"press"`.
- **Accessibility**: the element gets the contract's `role`, `tabindex` when it has keys, `aria-checked`/`aria-pressed`/`aria-expanded`, `aria-label` (from `label`/`tip`/`title` prop, `content`, or the `label` option) and `aria-valuemin`/`aria-valuemax`/`aria-valuenow`/`aria-valuetext`.
- **Motion**: continuous components (`contract.motion === true` without a trigger, such as `spinner` and `skeleton-shimmer`) loop when motion is allowed, and so does a loader without a `value` (or with `null`); a loader given a `value` shows it and settles. One-shot components play to `a11y.reducedMotionAt` and stay. Under `prefers-reduced-motion` every component shows its `reducedMotionAt` still frame (`reducedMotion: "always"` or `"never"` overrides).
- The Svelte `flairEffect` action takes the same `data`, `state`, `onEvent`, `label` and `reducedMotion` params.
- **Fallback**: a descriptor's `fallback` names the baseline type to show where the effect can't run (no script, WebGL or motion, or a host without Flair). `uiFallback(effect, data)` converts typed data to the baseline type's props (e.g. `gauge`, `step-progress`, and loaders to `progress` or `spinner`; `kpi-tile`, `number-ticker`, `stat-cards`, `sparkline`, `leaderboard`, `ai-prompt-bar`, and `insight-cards` to `badge`). It is undefined for effects without one.
- **Swift**: `platforms` includes `swiftui` only where Swift can show the component with its data: vector components through `FlairVectorEngine` (`FlairVectorEffect(id, dataJson:)` maps the data, a loader's `value` included, onto controls). The shader loaders (`liquid-loader`, `flame-loader`, `generating-field`) are web-only as components: in Swift the host would set their `uProgress` and `uAnimate` itself, from `uiBindings.progress`.
- **Encodings**: a descriptor's `encodings` (schemas `UiEncoding`) say how to read every data-visual and paradigm component: each visual channel and the prop path it shows (e.g. `value`, `items[].score`, `items[].title`), and the parts that are `decoration` and show no data.

`shader-text` fills letters from a text image: set its `uText` control to `textImage("Your title", { weight: 900 })`, a transparent SVG `data:` URL of any Unicode text.

A vector effect declares its controls in its picture, the way a shader declares its uniforms: the first `{{name: type …}}` declares a control (`float`, `int`, `bool`, `color` or `text`, with `@control`'s attributes; quote values with spaces in single quotes), and every `{{name}}` is filled with its value. Declarations can sit in an XML comment, which is dropped when the picture is filled in, and text is escaped, so any words are safe:

```ts
const title = { motion: { svg: `<svg viewBox="0 0 200 60"><!-- {{title: text default='Hello' label='Title'}} {{ink: color default=#6366F1}} --><text x="10" y="40" fill="{{ink}}">{{title}}</text></svg>` } };
vectorControls(title.motion); // [{ name: "title", type: "text", default: "Hello", … }, { name: "ink", type: "vec3", color: true, … }]
renderVectorEffect(title, { title: "Fish & chips" }); // …<text …>Fish &amp; chips</text>…
renderVectorEffect(getEffect("drip-text")!, { word: "UNSTOPPABLE" }); // drips follow the word
```

### 2. Write your own shader

```glsl
// Controls are uniforms annotated on the same line.
uniform vec3 uTint;    // @control color default=#77C16A label="Tint"
uniform float uSpeed;  // @control min=0 max=4 default=1 label="Speed"
uniform sampler2D uPhoto; // @control filter=linear wrap=clamp label="Photo"

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec3 photo = texture(uPhoto, uv + 0.01 * sin(uv.yx * 20.0 + iTime * uSpeed)).rgb;
  fragColor = vec4(photo * uTint, 1.0);
}
```

#### Paths

A `sampler2D` marked `path` is a path control: the effect draws along a path given at run time.

```glsl
uniform sampler2D uPath; // @control path default="M 10 80 C 40 10 65 10 95 80" fit=contain margin=0.1 label="Path"
```

Its value is SVG path data (`d`) or a list of points `[x0, y0, x1, y1, …]` in frame pixels from the top left (a painted stroke, a pointer's route). Path data is placed by `fit`: `contain` (the default) fits its bounds inside the frame, keeping `margin` (a fraction of the shorter side) clear; `cover` fills the frame; `none` reads it in frame pixels. Points are always pixels. The path is flattened, resampled evenly along its length (at most `MAX_PATH_POINTS`, 1024, points; longer paths are spaced further apart rather than refused) and packed into a small float texture, uploaded once per value. The fit happens in the shader, so the path follows resizes. `checkControlValue` refuses a value that is not a path, saying why, and `pathTexture(value)` / `pathPlacement(packed, width, height)` give the packed path and where it lands, for checking it without a GPU.

The catalog's GLSL helpers read it (`PATH` in `src/catalog/glsl.ts`, inlined into the effects that use it): `pathLength(path)`, `pathNearest(path, p)` (distance to the nearest point, how far along it is, which side `p` is on), `pathAt(path, along)` (the point and direction that far along) and `pathHits(path, p, radius, gap, from, to, hits)` (each pass of the path near `p`, for paths that cross themselves). `glass-tube` is built on them. Some effects draw their own shape until they are given a path (their path control defaults to `""`, no path): `border-beam` runs round any outline instead of its card border, `swoosh-underline` sweeps along any curve, and the pointer trails (`comet-trail`, `ribbon-trail`, `sparkle-trail`, `brush-trail`, `ghost-trail`, `light-painting`) follow a path while nobody is pointing, round a closed one or back and forth along an open one, so recordings can trace a route or a logo. These eight (the trails, `glass-tube` and `glass-writing`) size what they draw as a share of the frame unless `uUnit` ("Size unit", px) says otherwise: an editor painting one along a stroke sets `uUnit` from the brush's size, so a trail on a large canvas is as wide relative to the brush as it is in a small preview, while its positions stay in pixels. `findEffects({ accepts: ["path"] })` lists every effect that takes one, vector ones included (`scroll-draw`, `text-on-path`, `signature`, `route` and others, whose pictures fit the path).

Words become a path with `textPath(text, { font, size, align })` (from `@pixerate/flair/vector`): single-stroke handwriting, in `script` (joined up, the default) or `sans` (printed), each letter's strokes in the order a pen writes them, so a path effect writes the words on (`glass-writing`). It takes printable ASCII and line breaks, and refuses anything else, naming the letters (`textPathProblem`). In the editor, `values.set` turns `{"text": "…", "font"?, "align"?}` on a path control into that path data. The letters are the Hershey fonts (see `THIRD_PARTY_NOTICES.md`). In a control schema a path is a string with `format: "svg-path"` or an array of numbers; strict validators (Ajv's `strict: true`) need that format registered, for example with `pathProblem(d) === null`.

A declared `min=` or `max=` is a limit: `checkControlValue`, the editor's `values.set` and keyframes, and the CLI's `--set` refuse a number beyond it, naming the range. A control that declares neither keeps the default range (0 to 1, or 0 to 10 for `int`) for its slider, and takes any number.

```ts
import { ShaderRenderer, ShaderFrames, recordGif, standaloneHtml, parseControls } from "@pixerate/flair";

const status = renderer.setSource(source); // { ok, errors: [{ line, message }] }
parseControls(source); // [{ name: "uTint", type: "vec3", color: true, default: [...] }, ...]
const gif = await recordGif({ source, width: 480, height: 270, fps: 30, duration: 3 });
const frames = new ShaderFrames({ source, width: 480, height: 270, alpha: true }); // alpha: keep fragColor.a
frames.render(1.5);
frames.updateValues({ uProgress: 0.5 }); // changes only uProgress; setValues replaces them all (the rest go back to their defaults)
frames.readImageData(); // or await frames.toImageBitmap()
const page = standaloneHtml("My effect", source, { uSpeed: 2 }); // { audio: "song.mp3" } or { audio: "mic" } for sound
```

### 3. Build an editor (any UI)

```ts
import { createEffectEditor, bindShaderRenderer, bindSvgView } from "@pixerate/flair/editor";
import { ShaderRenderer } from "@pixerate/flair";

const editor = createEffectEditor({ from: "nebula" });
const renderer = new ShaderRenderer(previewElement);
bindShaderRenderer(editor, renderer); // source, values at the playhead, time; compile errors flow back

editor.subscribe((state) => render(state)); // state: document, controls, values, issues, compile, time, history
editor.setValue("uDensity", 1.4); // checked and undoable; slider drags merge into one step
editor.setKeyframe("uSpeed", 2000, 0.2, "ease-in-out");
editor.applyPreset("Ember");
editor.play();
editor.undo();

// Menus, shortcuts and command palettes run the same commands by id:
editor.commands.execute("values.randomize");
window.addEventListener("keydown", (e) => editor.commands.handleKeyDown(e)); // Space plays/pauses
```

`getState()` returns the same object until something changes, so React's `useSyncExternalStore` works as is. Documents are plain JSON (`EffectDocument`). Keyframe tracks use `@pixerate/editor/animation`'s track shape and easing engine.

For a ready-made controls panel, bind the effect to `@pixerate/editor`'s parameters editor. Every field, image pick and keyframe diamond goes through the effect editor and its undo history:

```tsx
import { bindEffectParameters } from "@pixerate/flair/editor";
import { ParametersPanel } from "@pixerate/editor-react/parameters"; // or @pixerate/editor-svelte/parameters

const { controller, dispose } = bindEffectParameters(editor);
<ParametersPanel controller={controller} showToolbar={false} showPresets={false} showKeyframes />;
```

`parameterSchemaFor(controls)` gives you the schema alone, for a UI of your own.

### 4. Let an agent drive it

This section is for agents running *inside* your app. For a coding agent writing your app's code, install Flair's [agent skills](#agent-skills) instead.

```ts
import { createEffectToolProvider, createEffectToolRegistry, toolDefinitions, callTool, EFFECT_AGENT_INSTRUCTIONS } from "@pixerate/flair/editor";

const tools = createEffectToolProvider(editor, {
  capture: () => renderer.capture({ type: "image/png" }), // adds a `view_effect` tool so the model can look
});

// Give your model EFFECT_AGENT_INSTRUCTIONS and toolDefinitions(tools), then for each tool call:
const result = await callTool(tools, call.name, call.input); // MCP tools/call result

// Or serve them through @pixerate/editor/tools' ToolRegistry (MCP tools/list and tools/call):
const registry = createEffectToolRegistry(editor); // registry.listTools(), registry.callTool(name, args)
```

The tools are `list_commands`, `run_command` and `run_commands`, plus `view_effect` when you can capture the preview. The commands they run:

- **Inspect and start:** `effect.describe`, `catalog.search` (`{ total, effects }`, each effect with its tags, 20 at a time unless you pass `limit`; `offset` pages on; filter by words, `category`, `group`, `kind`, `tags`, `video`, `accepts`, `interaction` and `transparent`), `catalog.tags` (`{ total, tags }`: the tags with how many effects carry each, 50 at a time, under the same filters; an unknown tag is refused with the nearest ones), `effect.load`.
- **Edit the effect:** `effect.setSource` for shaders (it returns the compile report when a preview is bound, or says the source has not been compiled yet), `effect.setMotion` for vector pictures.
- **Motion primitives** (vector pictures): `primitive.list` (by `kind`), `primitive.describe`, `primitive.apply` (returns the use's `tag` and the animations it added), `primitive.applied` and `primitive.remove`.
- **Values and presets:** `values.schema` (the JSON Schema of the effect's values), `values.set`, `values.reset`, `values.randomize`, `preset.apply` and `preset.save`. An image control that draws words from a `textImage` (a banner's or caption's `uText`, shown as `textMask: true` in `effect.describe`) takes the words themselves in `values.set` and `keyframe.set`: `{ "text": "GAME OVER", "font"?: "Georgia, serif", "weight"?: 400 }` becomes a text image in the default's font and weight unless you name others. A text image's URL still works; bare words are refused, since they would be read as a file path.
- **Keyframes:** `keyframe.set`, `keyframe.setTrack`, `keyframe.remove`, `keyframe.setEasing` and `keyframe.clear`.
- **Timeline:** `timeline.setTiming`, `timeline.play`, `timeline.pause` and `timeline.seek`.
- **History:** `history.undo` and `history.redo`.

Every change is one undo step, and refusals come back as messages the model can act on.

### 4b. Effects in `@pixerate/editor`'s editors

`@pixerate/editor`'s editors take an effects provider, and `flairEffects()` is Flair's. The editor never imports Flair; the host passes the provider in.

```ts
import { flairEffects } from "@pixerate/flair/integrations";

editor.setEffectsProvider(flairEffects());

const provider = flairEffects();
const [wipe] = await provider.search("wipe", { use: "transition" });
const renderer = await provider.createRenderer(wipe.id, { width: 1920, height: 1080 });
const frame = await renderer.render({ time: 0, progress: 0.5, inputs: { from: clipA, to: clipB } }); // { width, height, data }
```

- **Catalog.** Every shader and vector effect, the camera moves as `camera` effects, and the motion primitives as `motion` effects. Metadata comes from the lazy catalog; an effect's source loads when it is described or rendered.
- **Uses and inputs.**
  - Video filters (and stills and interactive effects over a picture) are `filter`, and read the input `source`.
  - Transitions read `from` and `to`. `progress` (0–1, default `time / duration`) drives them in place of their own clock.
  - Overlays, titles, generators and interactive effects follow from the catalog's categories and inputs.
  - Other image controls are optional inputs named after their uniform (`uMask`, `uText`); without one, the effect shows its own sample.
- **Values.** Controls come as a strict JSON Schema, with colours as `#rrggbb`. A bad value is refused with `invalid_values`.
- **Rendering.**
  - Shaders render through a `ShaderPipeline`, on a page or in a Worker, and take `ImageBitmap`, `VideoFrame`, `OffscreenCanvas` or `{ width, height, data, float? }` inputs.
  - At `depth` 16 or 32 they render in half or full floats and also return `float` (linear light, straight alpha, as the contract defines it). Where the GPU cannot render to floats, frames are 8-bit and `depth` says so.
  - A `mask` is composited on the GPU over the untouched input (`source`, or a transition's `from`). With no input, coverage multiplies alpha.
  - Vector effects render on a page. In a Worker, pass `rasterizeSvg` or use `applyVectorEffect`. Their masks multiply alpha.
- **Vector.** `applyVectorEffect(id, target, values)` returns a vector effect's own animated SVG with its values filled in, or applies a motion primitive to the target's elements: `nodeIds`, or each top-level element with an id.
- **Authoring.** `capabilities.supportsAuthoring` is true, so the editor's Effect Authoring tab and its `effect_authoring_*` agent tools edit Flair effects through `openAuthoring`, which wraps Flair's own `EffectEditor` (it loads with the first session).
  - Shaders open with their GLSL (`sourceLanguage: "glsl"`). `setSource` compiles straight away, so errors come back with their lines in the source even before a preview exists; a `// @control` uniform added to the source becomes a control.
  - Vector effects open with their controls, keyframes and presets, without source (`sourceLanguage: null`). Their preview needs a page, or `rasterizeSvg` in a Worker. Motion primitives cannot be authored.
  - `exportDocument()` keeps Flair's own document in `flair`, so the source survives `openAuthoring({ document })`.
- **Camera.** `capabilities.supportsCamera` is true. Camera moves have the use `camera` and say their role (`transition` into a shot, or `hold` while it holds), length and cut. `cameraView(id, { from, to, u, ms, stage }, values)` gives the view a scene's camera has `u` of the way through the move, exactly as Flair's scene player moves it, motion blur included. `sampleCameraMove` keys a move for an editor to bake, with two keys at a cut. Camera moves draw no picture, so `createRenderer` refuses them; for an editor older than 0.224, pass `kinds: ["shader", "vector", "motion"]`.
- **Timing.** `capabilities.supportsTiming` is true (editors from 0.254). Timing effects have the use `timing`, no inputs and no duration. `timingLength(id, footageMs, values)` gives how long the retime lasts, and `timingSample(id, { time, footage, fps }, values)` gives the footage frames one moment shows, with their weights and blend. Both are synchronous and exactly what Flair's own players draw. The editor decodes and blends the frames from its own footage, so `createRenderer` refuses them; for an editor older than 0.254, pass `kinds: ["shader", "vector", "motion", "camera"]`.
- **Text treatments.** `capabilities.supportsTextTreatments` is true (editors from 0.330), with `defaultTextTreatment: "soft-sweep"`. Treatments have the use `text-treatment`, no inputs, and a `color` control (the agent's colour, `"#rrggbb"`). `textTreatmentPlan(id, { stage, time, target, reduceMotion }, values)` is synchronous and gives the plan Flair's own renderers draw, in the contract's shapes: rectangles, linear gradients, tags and ribbons over the host's line rectangles. The contract has no radial gradients, blur, even-odd paths or `thinking` stage yet, so radial halos come as concentric circles, a dim as the rectangles around its holes, blur is left out and `thinking` is refused (the Swift adapter does the same). `createRenderer` and `openAuthoring` refuse them. For an editor older than 0.330, pass `kinds` without `text-treatment` (`["shader", "vector", "motion", "camera", "timing"]`).
- **Paint.** `capabilities.paintHints` is true: effects that make good paint in an editor that brushes with effects (the editor's effect paint) carry a `paint` hint on their summaries and descriptions, and the rest are not meant as paint (scenes and objects, loaders, UI, text and titles, banners, audio visualisers, cursor and click effects). `map` is `path` (the effect draws along the stroke, given its centreline as the path control), `stroke` (rendered into a strip bent along the stroke, with `repeat`: `repeat`, `mirror` or `clamp`) or `canvas` (fixed to the canvas, uncovered by strokes); `colors` are up to two colour controls the brush's colours fill, main first; `values` go over the defaults when painting (a clear backdrop, no draw-on); `live` says whether a stroke keeps playing; `size` is a suggested brush width when there is one. The hints are `PAINT_HINTS` in `@pixerate/flair/catalog` (and `/catalog/lazy`, and `EffectMeta.paint`, where `live: true` hints also carry `loopable` and `loopDuration` in seconds derived from `effect.loop`; `FlairEffectSummary` and `FlairEffectDescription` expose `loopable` and `loopDuration` at the top level so hosts know which effects loop cleanly on export and which require a temporal crossfade).

  ```json
  { "map": "stroke", "colors": ["uLava", "uHot"], "values": {}, "live": true, "repeat": "mirror" }
  ```
- **UI components.** `capabilities.uiHints` is true: effects that work as UI components carry `ui` (`@pixerate/schemas`' `UiDescriptor`, with a `contentHash`) and `uiBindings` (which controls its props, colour roles and state drive) on their summaries and descriptions, and the rest are not meant as UI. See [Effects as UI components](#effects-as-ui-components).
- **Templates.** `capabilities.supportsTemplates` is true (editors from 0.233 use it). `listTemplates` and `describeTemplate` give Flair's sequence templates and their slots, shaped for a form. `instantiateTemplate(id, values, { name })` fills one and returns an `EffectSequence`: each shot's framing (where Flair's camera settles, dynamic framings worked out), its camera moves, its catalog effect layers and its transition. Values that do not fit are refused all at once, and subject slots left for the host come back in `openSlots`. What a sequence cannot carry (custom shader layers, element commands, behaviors, camera angles, effects left out by `kinds`) is dropped and named in `notes`, along with `validateScene`'s issues.

```ts
const session = await provider.openAuthoring({ effectId: "aurora", preset: "Ember" });
const { issues } = await session.setSource(edited); // [{ message, line, severity: "error" }] when it does not compile
session.setValue("uSpeed", 1.2, { gesture: "speed-drag" }); // one undo step for the whole drag
session.setKeyframe("uGlowA", 2000, "#ff6b6b", "ease-in-out");
const preview = await session.createPreview({ width: 480, height: 270 });
const frame = await preview.render({ time: 1000 }); // keyframed values at 1 s
const saved = session.exportDocument(); // JSON; reopen with openAuthoring({ document: saved })
```

The demo's `#provider` page runs the editor's own conformance check (`checkEffectProvider`) over every effect on your GPU, and draws a few through the contract.

### 5. Let an agent direct a scene

Scenes have their own tools, `FLAIR_AGENT_TOOLS` (Anthropic-style `{ name, description, input_schema }`), applied by a pure state machine:

```ts
import { FLAIR_AGENT_TOOLS, applySceneTool } from "@pixerate/flair";

let scene = initialScene;
// Send FLAIR_AGENT_TOOLS to your model, then for each tool call:
const result = await applySceneTool(scene, call.name, call.input);
if (result.ok) scene = result.scene; // keep the new state
reply(call.id, result.output); // send the model only `output`
```

The tools are `get_scene` (the scene, or with `view: "outline"` just its structure: each shot's layers, transition and the slots the host fills), `write_scene`, `update_shot`, `insert_shots`, `delete_shots`, `set_rig_widget`, `find_layer_effects` (catalog effects for a shot's layers, a layer's `timing` or its transition, with where each goes, what it takes as a subject, its controls and presets, a page at a time), `retime_layer` (sets or removes the timing effect that retimes a layer's video: slow motion, a ramp, clips at their own speeds, a reverse, a freeze, a long exposure…), `set_layer_items` (gives a montage layer its list of media, saying how many show), `find_looks` and `apply_look` (finished colour grades, some with a finish after the grade, put on a layer as its `effect` and `then`), `find_camera_moves` (the camera moves a shot can use, with their controls), `find_templates`, `describe_template` and `use_template` (start the scene from a [sequence template](#-sequence-templates), filling its slots), `write_demo_video` (replaces the scene with a [demo video](#demo-videos-of-an-app) of an app compiled from a short plan, returning each shot's start, the poster frame and warnings), `preview_scene` (a headless run: length, warnings, notes), `export_scene` (the scene as a text template, Lottie, Motion, FCP7 XML or an EDL: the model gets a summary, its notes and the template's editable fields; the file is in the result's `export` for the host to keep) and `batch_scene`, which runs several of them as one all-or-nothing change and lets a step use an earlier step's result (`"$1.output.outline.shots[0].hold"`).

Arguments are checked against each tool's schema, and a call that cannot apply (a shot that does not exist, an unresolved reference) is refused with `ok: false` and a sentence saying what to fix, leaving the scene as it was. Edits that apply return the scene's validation issues (unknown shot fields, an unknown effect with the nearest ids, a subject an effect does not take, a transition used as a layer, presets and control values checked against the catalog) so the model can correct them. `output` keeps replies small: an edit returns a one-line summary and the issues, not the whole scene.

---

## 🎞️ Layers and transitions

A shot arranges **catalog effects as layers** over its board, and can name a **catalog transition** into it:

```json
{
  "title": "Compute",
  "transition": { "effect": "transition-film-burn", "ms": 900 },
  "run": [{ "type": "element", "element": { "id": "card", "type": "rectangle", "x": 900, "y": 400, "width": 500, "height": 280 } }],
  "layers": [
    { "id": "sky", "effect": "aurora", "role": "background", "until": { "shots": 3 } },
    { "effect": "image-duotone", "preset": "Spotify", "subject": { "slot": "productShot" }, "rect": { "x": 1450, "y": 400, "width": 280, "height": 280 } },
    { "effect": "tick-ring-burst", "ids": ["card"], "padding": 60, "role": "overlay" },
    { "effect": "lower-third", "role": "overlay", "values": { "name": "Ada Lovelace" }, "from": 300, "fade": 200 }
  ]
}
```

- **What it draws:** a catalog shader or vector effect (`effect`, with `preset` and `values`), a custom shader (`source`: GLSL with `mainImage` and `// @control` uniforms), or a bare picture (only a `subject`).
- **On what:** `subject` is `{ image }`, `{ video }` (a URL), `{ svg }`, `{ text }`, or `{ slot: "name" }`, which the host fills when it plays or records the scene: `playScene(scene, board, clock, { subjects: { productShot: { video: videoEl } } })`, `recordScene(scene, { subjects })`, `standaloneSceneHtml(scene, { subjects })`, `flair scene html --subject productShot=./shot.mp4`.
- **A list of media:** a montage layer (`"effect": "device-showcase"`, `"bento-montage"`, `"logo-wall"`…; `find_layer_effects` with `accepts: ["items"]` lists them, with how many items each takes and shows) takes `items` in place of a subject: `[{ "image": url, "device": "phone", "label": "Search" }, { "svg": markup }]`. The plan fills the effect's controls the way `mountEffect` does (`montageValues` from `@pixerate/flair/catalog`), so the standalone page, recordings and exports show them. A shader montage shows its first items, as many as it has slots, and a scene does not rotate the rest in (the plan notes it; give later shots their own layers); a vector montage draws every item, from SVG markup and `data:image/` URLs only. An effect that is not a montage, `items` beside a `subject`, a list out of range, a bad item or device are each an issue saying what to write. The scene tool `set_layer_items` sets or removes them.
- **Filters after the effect:** a layer's `then` is a list of picture filters (catalog shaders that take a picture, `video: "filter"`) run over what it draws, in order, each reading the one before: `{ "subject": { "image": "street.jpg" }, "effect": "colour-grade", "preset": "Teal and orange", "then": [{ "effect": "anamorphic-lens", "preset": "Subtle" }] }`. Each takes a `preset` and `values`, checked like the layer's own; at most 6. A look of several steps is a layer's `effect` and `then` (`lookLayer(look)`, or the scene tool `apply_look` with a look from `find_looks`). The plan carries them as the layer's `then` (`{ effect, source, values, input }`, every value worked out, `input` the image control the picture goes in). Formats that cannot draw shaders (Lottie, the editor's sequences) leave them out with a note.
- **Retimed video:** a layer whose subject is a video (`{ video }`, or a slot the host fills with one) takes a timing effect as its `timing`: an id (`"timing": "retime-reverse"`) or `{ "effect": "long-exposure", "preset"?, "values"? }`. The player draws the footage frames the effect picks for each moment, blended (`TimingRenderer`), and loops the retimed clip while the layer shows; any `effect` on the layer is applied to the retimed picture. `{ "subject": { "video": "surf.mp4" }, "timing": { "effect": "retime-speed", "preset": "Slow motion" } }` plays a clip at quarter speed with blended in-between frames. Timing effects ids are refused in `effect`, and a `timing` on a still subject is refused, each saying what to write instead. The plan carries it as the layer's `timing` (`{ effect, values }`, every value worked out). Blending runs on the CPU, so a retimed layer is drawn at up to 1280 pixels on its longer side. The scene tool `retime_layer` sets or removes it, and `find_layer_effects` with `kind: "timing"` lists the timing effects.
- **Artwork from a library:** `subject` can also be `{ asset: "provider:id" }`, artwork from the host's own library (a sticker pack, a brand kit, a user's uploads). Flair knows no library: the host passes a `resolveAsset(ref)` that returns `{ svg }` or `{ image }` (or `undefined` for a reference it does not have) to `scenePlan`, `mountScene`, `recordScene` and `standaloneSceneHtml`, and to `applySceneTool` as its fourth argument (`{ resolveAsset }`). `resolveSceneAssets(scene, resolveAsset)` swaps the artwork in and lists what did not resolve; an unresolved asset is a note in the plan, an issue for an agent, and draws nothing. Without a resolver, the scene tools refuse an edit that adds an asset. `mountEffect(el, "sticker-cutout", { subject: { asset: "acme:heart" }, resolveAsset })` works the same way for a single effect (`ready()` waits for the artwork), and `resolveSubject(subject, resolveAsset)` resolves one ahead of time.
- **Where:** without `rect` or `ids` a layer fills the screen; with them it sits on the board and moves with the camera (`ids` follow their elements, a path behavior included). `role` orders the stack: `background` under the board's elements, `subject` on the board over them (the default when placed), `overlay` above everything but the title and caption.
- **When:** `from` and `until` are ms after the shot starts, or `{ "shots": n }` for the start of the n-th shot after it. By default a layer lasts until the next shot. `opacity` (0–1) and `fade` (ms in and out).
- **Corners and shadow:** a placed layer (with `rect` or `ids`) takes `radius` (rounded corners, stage pixels) and `shadow` (`{ "color"?, "blur"?, "x"?, "y"? }`, a drop shadow under it, `rgba(0,0,0,0.5)` blurred 40 by default), so a screen recording reads as a window on the page.
- **Transitions:** `transition.effect` is a catalog transition (`findEffects({ video: ["transition"] })`; the scene tool `find_layer_effects` with `transition: true`). The last shot's final frame is its `uFrom`, the new shot its `uTo`, and `uProgress` runs 0 to 1 over `ms` (800 by default). With no camera `in` the camera cuts and the transition does the move; with one, both play together.
- **Overlays over a cut:** with `overlay`, the transition is drawn over the cut instead of blending the shots: any shader that draws on a clear canvas and takes `uProgress` (`find_layer_effects` marks them `overCut`), such as a sweep of light. The shots cut beneath it and it takes no time of its own: `uProgress` runs 0 to 1 over `ms` and reaches `atCut` (0.5 by default) on the cut. `overscan` draws the effect on a canvas reaching past the screen's edges (shares of its width and height) and crops it, so an effect that starts and ends inside its canvas enters and leaves off-screen; the layers that stop or start on the cut fade out and in over `dip` ms (300 by default) while layers running across it, a backdrop, stay; `fadeOut` fades its last share away, so lingering sparkles go rather than stop.

  ```json
  { "transition": { "effect": "comet-wand-sweep", "ms": 1600, "overlay": { "atCut": 0.42, "overscan": { "left": 0.25 }, "fadeOut": 0.25 } } }
  ```

  `validateScene` checks the timing too: an overlay must start after the cut before it and end before the cut after it (shots without a transition between are not cuts, so it may run on over several), camera moves into the shots before it should have finished by the time it arrives, and the shot it leads into should let its camera cut (the default under a transition) and no camera move in while it is still crossing. The plan carries it as a transition with `overlay` (`cutMs`, `atCut`, `overscan`, `dip`, `fadeOut`); `planLayerOpacity(layer, ms, plan.transitions)` gives a layer's opacity with the dip. The exporters cannot draw one: the shots cut there, and the notes say so.
- **Copies and paths:** a run command `{ "type": "replicate", "element": {…}, "pattern": "grid" | "line" | "circle" | "spiral", "count": 8, … }` draws copies `<id>_0…` (`sequence.delayPerItem` staggers them through the hold), and a behavior `{ "type": "path", "target": "card", "waypoints": [{ "point": [x, y], "inTangent"?, "outTangent"? }, …], "orient"? }` moves an element along a curve at an even speed while the shot holds.

`validateScene` checks all of it (with the nearest effect ids, the subjects an effect takes, the elements there are), and `checkSceneLayers(scene)` checks presets and control values against the catalog, which it loads on demand. `playScene` tells a board which layers show at every step (`board.setLayers(layers, ms)`, bottom of the stack first) and which transition plays (`board.setTransition`).

**Playing and recording.** `scenePlan(scene)` works a scene out into a `ScenePlan`: plain JSON with each shot's timing, the camera at every frame, every element as it changes, and each layer and transition with its shader source or vector picture and its values. It holds no code and needs no catalog, so any player can draw it (its JSON Schema is `@pixerate/flair/schemas/scene-plan.json`; a native player would compile the GLSL ES 3.00 shaders for its GPU). In the browser (`@pixerate/flair/embed`):
- `mountScene(host, scene, { subjects })` plays it in a page.
- `recordScene(scene, { subjects, format, fps, width, height })` records it in a browser as `recordEffect` records an effect: MP4, WebM, GIF or PNG frames, frame-exact.
- `renderScene(scene, { outputPath, subjects, fps, width, height, start, duration, alpha, words, shutterAngle, shutterSamples })` (from `@pixerate/flair/node`, with `planSceneRender` for validation) renders it headlessly in Node via Chrome + ffmpeg, as `flair scene render` does.
- `SceneCompositor` draws a plan at any time onto a canvas, for players of your own.

`standaloneSceneHtml(scene, options)` (async) is a page with the plan and the compositor in it, carrying only the effects the scene uses.

**Exporting.** The exporters carry what their formats can and name the rest (`sceneExportNotes(scene, format)`, written into each file and printed by `flair export`): Lottie takes picture layers as image layers and transitions as markers; Motion and FCP7 XML take every layer as a placeholder with its place and time (FCP7 on tracks above the shots, with each transition a cross dissolve); the EDL takes transitions as dissolve events and layers as comments. `await exportScene(scene, format, { frameRate })` exports to any of them by name (`SCENE_EXPORT_FORMATS`), as `flair scene export --format` and the `export_scene` agent tool do.

**Text templates.** `await exportTextTemplate(scene, { frameRate })` exports the scene's words as an animated title template for video editors: the Lottie animation with an editable text layer (`ty: 5`) for each shot title and caption (styled and placed as the player draws them), each element's text (hanging off its shape layer) and each layer with words (a text subject, or a vector effect's text controls, from a slot, its values, its preset or its defaults), and alongside it `fonts` (also the animation's `fonts.list`), `texts` (each one's font family, weight, size, tracking and line height, fill, alignment, an estimated box in stage px, in and out frames, and `segments`: its words' timings) and `fields`, what a template user fills. Each text document has a `sid` naming its Lottie slot in the animation's `slots` (Lottie 5.12), and a scene slot (`{ "slot": "headline" }`) is one field however many layers show it. Effects paced by a "Ms per word" or "Ms per letter" control get a timing a word, revealed in turn by a word range selector; their own look, lead-in and easing are not carried, and the notes say so. Boxes come from a width estimate, not measured fonts, and effect layers' words are fitted to the layer's box.

```bash
npx flair scene export ./scene.json --format text-template -o title.json
```

**Moving from scene media and effects:** `Scene.media`, `Shot.effects` and `Shot.stopEffects` were replaced by layers, and `validateScene` says what to write for each:

| Before | Now |
| --- | --- |
| `"media": { "plasma": { "type": "shader", "source": "…" } }` and `{ "type": "media", "media": "plasma" }` | `{ "layers": [{ "id": "plasma", "source": "…", "role": "background" }] }` on the shot that shows it |
| `{ "type": "glow", "ids": ["card"] }` (and the other built-in types) | a catalog effect: `{ "effect": "glow-ring-pulse", "ids": ["card"] }`; `find_layer_effects` finds one |
| `"stopEffects": ["glow"]` | the layer's `"until": { "shots": n }` (or ms) |
| rig target `media.plasma.speed` | `layers.plasma.speed` |
| `standaloneSceneHtml(scene)` | `await standaloneSceneHtml(scene)` |
| the `set_media` scene tool | `update_shot` with `layers` |

### Demo videos of an app

`demoVideoScene(plan)` compiles a short plan into a scene that plays and records like any other: a demo video of an app made from its screen recordings, for an app store's preview, a launch page or a walkthrough. The plan names a stage, a theme, the recordings (each with the marks the app logged as it did each step, its window's size in points and named framings of the window) and a timeline:

```ts
import { demoVideoScene, DEMO_THEMES } from "@pixerate/flair";

const { scene, issues, poster, shots } = await demoVideoScene({
  name: "notes-preview",
  stage: { width: 1920, height: 1080, fps: 30 },
  theme: "apple",
  recordings: {
    notes: { video: "notes.mp4", marks: { p1: 2.0, "p1-typed": 6.1, end: 12 }, pointSize: [1280, 800], framings: { table: [700, 400, 500, 300] } },
  },
  timeline: [
    { type: "splash", dur: 3, text: "Notes" },
    {
      type: "footage", source: "notes",
      clips: [{ from: "p1-0.5", to: "p1-typed", rate: 2 }, { from: "p1-typed", to: "end" }],
      camera: [{ at: "p1+1", move: "camera-glide", frame: "table", ms: 1000 }, { at: "p1-typed", hold: "camera-ken-burns", ms: 2000 }],
      captions: [{ at: "p1-typed", dur: 3, text: "It tidies up behind you." }],
    },
    { type: "end", dur: 3.4, headline: "Just write.", subhead: "Some features need a subscription." },
  ],
  poster: "splash+2.6",
});
```

- **Marks** are a mark's name with seconds added or taken away (`"p1+0.4"`, `"end-0.3"`), or seconds into the recording. `dur` is seconds.
- **Footage** plays as one video layer on the app window, scaled into the stage with the theme's corners and shadow; its clips play at their own speeds through one `retime-clips` timing. Each camera key starts a shot: a `move` to a framing (`"stage"` for the whole window, others padded 8%) over `ms`, or a `hold` move (`camera-ken-burns`…) that plays for `ms` before the camera rests. A move waits until the cut into the footage has passed and the move before it has finished. Captions are drawn whole (pill, band and words) and fade as one.
- **Cards** (`splash`, `title`, `end`) draw the theme's splash and headline effects with their `uProgress` ramped while the card plays, so the effect comes to rest before the cut out arrives; without them, words in the theme's fonts.
- **Themes** (`DEMO_THEMES`: `apple`, `material`, `web`) hold the design language: colours, fonts, the window's scale, corner radius and shadow, the caption style (`pill`, `lower-third` or `plain`) and the catalog effects for the backdrop, the splash, headlines and the cut between shots (an overlay such as a sweep of light, or a transition that blends). Effects take the theme's colours: colour values may say `"accent1"`…`"accent3"`, `"page"`, `"surface"`, `"ink"` or `"muted"`, and colour controls left out take the accents in turn. A brand extends one: `{ ...DEMO_THEMES.apple, id: "brand", colors: { … }, effects: { cut: { effect: "comet-wand-sweep", overlay: { atCut: 0.42 } } } }`.
- **Fonts** are CSS families (`fonts.headline`, `fonts.body`), drawn with what the rendering browser has: `ui-serif` and `-apple-system` reach New York and SF Pro only in Safari and WebKit, so headless Chrome draws the `apple` theme in Georgia and the system sans-serif. For the same letters in every browser, give the theme `fonts.files`: `[{ family: "New York", src: "data:font/ttf;base64,…", weight: "1 1000" }]`. Each file is embedded as an `@font-face` in the words that name its family (captions, subheads, headlines, and the words a splash or headline effect draws), since a picture loads nothing from outside; a `src` that is a URL is fetched and inlined, and a file that cannot be read is a warning and falls back. Flair ships no font files: give ones you may use under their licence (Apple's from its developer site under Apple's terms; Roboto Flex for `material` is under the SIL Open Font License).
- **Checks:** `issues` lists, by timeline shot (1-based; 0 for the whole video), errors in the plan (an unknown mark, framing, recording or theme) and warnings: a camera move still running when the cut out starts, a card shorter than the cuts either side of it, the scene's own issues, and a poster that is not still (a cut drawing, a caption fading, the camera moving or a card's effect playing). `poster` is the poster's ms and `HH:MM:SS:FF` timecode; `shots` gives each timeline shot's start and length.

Record it with `recordScene` in the browser at the stage's size and frame rate, or in Node with `flair demo render`, for a high-quality master that a transcoder takes to a store's specification. Agents write one with the `write_demo_video` tool, which replaces the scene, and refuses a plan with errors.

```bash
npx flair demo render plan.json --check                              # issues, each shot's start and length, the poster timecode
npx flair demo render plan.json --no-video --stills 2,8,14,20,27     # stills (plan-2s.png…) and a contact sheet (plan-stills.png)
npx flair demo render plan.json -o out/preview.mp4 --poster out/poster.png
```

`flair demo render` reads the plan as JSON (paths in it are relative to it; `"theme"` may name a theme `.json` file, and `fonts.files` may give font paths, read into `data:` URLs), compiles it with `demoVideoScene`, prints its errors and warnings by shot (and renders nothing while there is an error), then renders in headless Chrome with the scene compositor, the same drawing `recordScene` does: an H.264 master at the stage's size and frame rate (CRF 18, no audio; `.webm` and `.mov` too), the stills, and the poster frame, printed as an `HH:MM:SS:FF` timecode at the plan's frame rate for the upload step. Footage is made into VP9 WebM once (at most 2048 pixels and 60 fps, kept in the system's temporary folder), so any Chrome or Chromium seeks it exactly, whatever codecs it was built with. From code: `renderDemoVideo(plan, { outputPath, stills, poster })`, `prepareDemoVideo(plan, folder)` for a plan read from a file, and `renderScene(scene, { outputPath, times? })` for any scene, from `@pixerate/flair/node`. The [flair-demo-video skill](skills/flair-demo-video/SKILL.md) walks an agent through it.

---

## 🧩 Sequence templates

A template is a scene with declared **slots** that a person or an agent fills to get a finished scene. Slots are typed (`image`, `video`, `svg`, `text`, `color`, `number`), each with a label, a default and, where it makes sense, a range (`min`/`max`, `integer`) or a `maxLength`. Subject slots are the layer slots scenes already have (`"subject": { "slot": "product" }`); the others fill `{{name}}` placeholders in any of the scene's strings (titles, captions, layer and transition `values`, element text), the way vector effects fill `{{control}}`. A string that is just `"{{holdMs}}"` takes the slot's typed value, so `"hold": "{{holdMs}}"` is a number.

```ts
import { instantiateTemplate } from "@pixerate/flair";
import { sceneTemplate } from "@pixerate/flair/catalog";

const result = instantiateTemplate(sceneTemplate("product-reveal")!, {
  product: "https://example.com/mug.png", // or <svg> markup, a data: URL, or { slot: "product" } to leave it for the host
  productName: "Orbit Mug",
  accent: "#2266FF",
  holdMs: 2600,
});
if (result.ok) play(result.scene);       // result.issues: validateScene's; result.openSlots: slots the host still fills
else console.warn(result.errors);         // e.g. 'Slot "holdMs" takes a whole number from 1200 to 6000; 99 is out of range.'
```

`instantiateTemplate` is pure and never changes the template. It refuses an unknown slot, a value of the wrong type and one out of range, all at once, each with what the slot takes. Slots left out take their defaults; the catalog's subject slots default to a labelled placeholder picture, so every template plays as it is. `checkTemplate(template)` checks one of your own: its slots and defaults, placeholders and layer slots it does not declare, slots it never uses, and its scene with the defaults filled in.

The catalog's templates (`SCENE_TEMPLATES` in `@pixerate/flair/catalog`; the root loads them on demand) are built only from catalog effects, camera moves and transitions:

| Template | What it does |
| --- | --- |
| `product-reveal` | A product shot drifts in over a gradient, the camera punches in to a lower third with its name and price, and a flare wipes to a closing title card. |
| `before-after` | The before picture, a wipe to the after picture, then both side by side under a headline. |
| `stat-countdown` | A countdown, a counter running up to the number that matters, and a kinetic closing line. |
| `title-into-tour` | A title card focus-pulls into a tour of three features, the camera gliding and whip-panning between screenshots. |

Agents use `find_templates` (a page at a time, with a `total`), `describe_template` (each slot's type, label, default and range) and `use_template` (`{ template, values, name? }`, which replaces the working scene and returns its issues and open slots). From the command line:

```bash
npx flair template list
npx flair template show product-reveal
npx flair template fill product-reveal --values values.json --set accent=#2266FF --set product=./mug.png -o launch.scene.json --html launch.html
```

---

## 🎬 Camera moves

A shot's `camera` frames a box (`{ x, y, width, height }`) or elements (`{ frame: ["card"] }`), can turn in 3D, and plays **camera moves from the catalog**: `in` is how the camera gets into the shot, and `during` is how it moves while the shot holds.

```json
{ "camera": { "frame": ["dashboard"], "tilt": 35, "turn": -15, "in": { "move": "camera-whip-pan", "values": { "motionBlur": 3 } }, "during": "camera-ken-burns" } }
```

Camera moves are catalog effects of their own kind (`kind: "camera"`, category `camera`), with controls and presets like any other. Their `motion.role` says where they go:

| Move | Role | What it does |
| --- | --- | --- |
| `camera-glide` | transition (the default `in`) | Eases across from the last framing, blurring with its speed when `motionBlur` is above 0. |
| `camera-whip-pan` | transition | Whips off the last framing in a streak of blur and whips in onto the next, cutting at the blurriest moment. |
| `camera-punch-zoom` | transition | Punches into the last framing to `punch` ×, blurring every way, and cuts to the next settling out. |
| `camera-cut` | transition | Jumps straight there, taking no time. |
| `camera-ken-burns` | hold | Drifts across the framing from one zoom to another. |
| `camera-crash-zoom` | hold | Crashes in on a `target` point in a few sudden steps, each landing with a kick. |
| `camera-handheld` | hold | Held by hand: drifts, sways and rolls round the framing (`amount`, `speed`, `roll`, `footsteps`, `seed`), never showing past its edges. |

- `in` and `during` take a move's id, or `{ "move", "ms"?, "preset"?, "values"? }`. `ms` sets how long a move into the shot takes (its own length by default; 600 ms for the moving ones). A hold's move plays across the shot's `hold`, and the next shot's move starts where it ends.
- `validateScene` names an unknown move, a move in the wrong field (a hold's move given as `in`), and a bad value, with the moves and controls there are. The scene tool `find_camera_moves` lists them for an agent.
- `tilt` leans the board back (top away, like a desk seen from above), `turn` swings it round its vertical axis (left side nearer when positive), `roll` rolls it clockwise. Tilt and turn go up to ±75°. Angles carry over to later shots until a shot changes them; `{ "camera": { "tilt": 0, "turn": 0 } }` flattens the board in place.
- `perspective` is the lens distance as a multiple of the stage width (1.2 by default). Lower values look more dramatic.
- On their own, `mountEffect` and `recordEffect` preview a move on a picture (`subject: { image }`), the picture standing in for a scene's board.

Camera moves move the **scene's camera** across its whole board. The catalog's transitions (a screen melt, a film burn…) and its picture zooms (`image-ken-burns`, `dramatic-zoom`) are different: they change pixels within one effect.

**Moving from the old fields:** `transition` and `motionBlur` were replaced by camera moves, and `validateScene` says what to write for each:

| Before | Now |
| --- | --- |
| `"transition": "move"` (or none) | `"in": "camera-glide"` (or none) |
| `"transition": "whip"` | `"in": "camera-whip-pan"` |
| `"transition": "zoom"` | `"in": "camera-punch-zoom"` (it punched to 1 + motionBlur ×; set `punch` to match) |
| `"transition": "cut"` | `"in": "camera-cut"` |
| `"motionBlur": 1.5` | `"in": { "move": "camera-glide", "values": { "motionBlur": 1.5 } }` |

`playScene` hands boards views with these fields (`View.tilt`, `View.blur`, `View.blurAngle`, …). For renderers:
- `cameraTransform(view, stage, width)` gives the CSS `transform` for a board layer.
- `cameraBlur(...)` gives the `stdDeviation` for an SVG `feGaussianBlur` that streaks, and `cameraFilter(...)` gives a CSS `blur()`.
- `projectPoint` gives where a scene point lands on screen.
- `cameraTrack` and `cameraSamples` lay the camera out on a timeline: each shot's `move` and `during`, sampled through the move and through a hold that has one.

The standalone player (`flair scene html`) plays all of it, with the scene's layers and transitions. Layout checks (framing, edges, text size, the title) are judged on screen, where the angle puts each element.

The exporters carry the camera too, keyed through every move (a hold's move included):
- **Lottie:** a "Camera" null layer that the element layers hang off. When the camera is angled, it is a 3D layer with an AE camera (lottie-web draws it with its `html` renderer).
- **Apple Motion:** a keyframed "Camera" group around the shots.
- **FCP7 XML:** a keyframed Distort corner pin on each shot's clip, plus Motion Blur.
- **EDL:** a `* CAMERA:` note naming the moves, since CMX 3600 has no transforms.

#### Sound and scrolling

Two more inputs, beside the pointer, that shaders read as built-ins (declared by the wrapper, so never in a source):

| Built-in | What it holds |
| --- | --- |
| `vec4 iAudio` | x level (loudness from RMS, 0–1), y bass (20–250 Hz), z mid (250–2000 Hz), w treble (2–16 kHz), each 0–1, smoothed (quick attack, slower release) |
| `vec4 iSpectrum[16]` | 64 log-spaced frequency bins (about 30 Hz to 16 kHz), 0–1, four to a `vec4`, low to high: bin `i` is `iSpectrum[i / 4][i % 4]` |
| `float iBeat` | seconds since the last beat (an onset on the bass band over its recent average), -1 before the first |
| `vec4 iScroll` | x the canvas's progress through the viewport (0 as its top comes in at the bottom, 1 as its bottom leaves at the top), y the page's scroll (0–1), z velocity (viewport heights per second, positive scrolling down, smoothed), w 1 while scrolling, easing back to 0 |

With no audio at all every audio uniform is 0, `iBeat` included; with a source connected `iBeat` is -1 or above 0. So an effect can tell silence from "nothing connected". Where nothing scrolls (thumbnails, recordings), `iScroll` is all zero. The catalog's audio and scroll effects play an idle demo then (a synthetic 120 bpm beat, or a page scrolled down and back), which their "Demo" control turns off.

```ts
import { ShaderRenderer, sharedAudioContext, analyseAudioBuffer, ShaderFrames } from "@pixerate/flair";

const preview = new ShaderRenderer(host);
preview.setSource(getEffect("spectrum-bars").source);
button.onclick = () => preview.setAudioSource(audioElement); // or a mic MediaStream, or any AudioNode; null stops
preview.setScrollProgress(0.5); // pin iScroll for a scrubber; null follows the page again

// Frame-exact, offline: the uniforms at any time of a decoded track.
const track = analyseAudioBuffer(await sharedAudioContext().decodeAudioData(bytes));
frames.render(t, { audio: track.at(t), scroll: [0.5, 0.5, 0, 0] });
```

- **Live sound.** `setAudioSource` makes an `AudioContext` (shared by every renderer: `sharedAudioContext()`) and an `AnalyserNode` on first use, and reads them each frame. A media element keeps playing to the speakers through Web Audio (an element can only be wired in once, so the node is reused). A microphone `MediaStream` is listened to, not played. Any `AudioNode` is analysed in its own context. Browsers start an audio context suspended until the page has a click or key press (the autoplay policy). Call `setAudioSource` from a click, or the context resumes on the first one. A media file from another site needs `crossOrigin = "anonymous"` and CORS, or the browser feeds silence. While a source is set, a paused preview still follows the sound. Dispose (or `null`) disconnects it.
- **The analysis.** `AudioAnalysis` is pure and unit-tested: it turns byte or decibel frequency data (`fftSize / 2` values) into the uniforms with log binning, band averages, attack/release smoothing and beat detection, and the same data at the same times always gives the same result. `analyseAudioBuffer(buffer)` runs it over a decoded track: a Blackman-windowed radix-2 FFT (`fft`, no dependencies) of the samples just before each time, as `AnalyserNode` would hear them, stepped 120 times a second from the start and kept, so frames asked in any order agree.
- **Scrolling.** `ShaderRenderer` follows the page with passive scroll listeners and `getBoundingClientRect` each frame (only when the shader reads `iScroll`), so a page or a scrolling element moving the canvas both count, and a paused preview still follows. `ScrollTracker` and `viewportProgress` are the pure parts.
- **Vector effects.** `new SvgPlayer(host, motion, { trigger: "scroll" })` scrubs the picture with its element's progress through the viewport instead of playing it on a clock: from the start at progress 0.1 to the end at 0.6 by default (`scrollRange`), back again as you scroll up. Hosts can drive any player with `player.setProgress(p)` (0–1), which stops a scroll trigger following the page.
- **Standalone pages.** `standaloneHtml(title, source, values, { audio: "song.mp3" })` adds a looping player in the corner that the page listens to once it plays, and `{ audio: "mic" }` a microphone button. The page itself does not scroll, so scroll effects play their idle demos there.
- **Thumbnails and the Node exporter.** `ThumbnailPool` and `flair render`/`flair export` declare the built-ins but feed no sound or scroll, so audio and scroll effects show their idle demos.

## 🎨 The catalog

| Category | Effects |
| :--- | :--- |
| gradient | mesh gradient, aurora, gradient flow, conic sweep, silk, grainy gradient, Stripe gradient, holographic gradient, radial glow |
| organic | liquid marble, smoke, lava lamp, plasma, caustics, flames, reaction diffusion, cell division, coral growth, veins, ferrofluid, jellyfish, fur, blob morph, impasto canvas, acrylic pour, craquelure |
| pattern | dot wave, Truchet flow, hex pulse, living cells, moiré rings, kaleidoscope, stripes, Memphis pattern, chevron tunnel, neon circuit, pixel bloom |
| light / space | bokeh, god rays, sparkles, neon ripple, light ribbons, warp starfield, nebula, event horizon, planet, spiral galaxy, solar system, shooting star, meteor shower, comet, northern lights, satellite pass, star trails |
| lighting | relight, point light, studio lighting, time of day, gobo projection, neon spill, candlelight, pool caustics, party lights, lamp switch |
| retro | synthwave, digital rain, dithered gradient, 8-bit, Game Boy screen, pixel fire, pixel landscape, OutRun road, palette cycle, raster bars, tape loading, pixel water, pixel text, coin spin, space invader, heart health bar |
| image | ripple, glitch, duotone, halftone, pixel reveal, Ken Burns, ASCII art, shatter, melt, risograph, thermal, edge glow, tilt-shift, slit-scan, mosaic flip, chromatic lens, oil paint, impasto, pointillism & gouache, chroma key, pencil sketch, watercolour, pen and ink, charcoal and pastel, sketch reveal, film look |
| grade | colour grade (exposure, white balance, contrast and highlight roll-off in linear light, lift/gamma/gain, matte fade, vibrance, greens and blues secondaries, split toning, skin protection; looks such as teal and orange, golden hour, slide film, cross-processed, vintage 70s, noir), film emulation (a characteristic curve per dye layer with toe, shoulder and crossovers, dye coupling, black and white through a coloured filter, red halation, midtone grain; stocks such as warm portrait negative, vivid slide, cine negative, tungsten night, expired, Super 8, pushed, black and white), LUT grade (a 3D LUT from a `.cube` file or a LUT image, tiled or Hald; trilinear or tetrahedral) |
| beauty | skin smoothing, dewy glow, soft focus, brighten eyes and teeth, lip tint, blush, eyeshadow, highlighter, retouch reveal, product shine, lipstick swipe, swatch reveal |
| overlay | rain on glass, snowfall, lens flare, vignette & grain, scanline sweep, spotlight, embers, shine sweep, glare sweep, frost creep, viewfinder, pixel speckles, neon square drift, watercolour bloom, paint swatch, searchlight beam, vine growth, crystal cluster |
| text | shader text, drip text, typewriter, scramble text, kinetic stagger, word bounce, karaoke sweep, word pop, neon sign, stroke draw text, split reveal, highlighter, word cycle, liquid fill, glitch text, extruded text, circle text, zalgo text, fogged mirror writing, scratched text, ransom note, carved pumpkin text, stencil spray |
| morph | feature morph, silhouette morph, shape morph, icon toggle, morph sequence, gooey morph, particle morph, digit morph |
| interaction | dragover attract, click ripple, click burst, cursor glow, hover liquid, X-ray reveal, magnifier, holo card, press charge, hover swap, like button, toggle switch, checkbox, menu toggle, bookmark, copy button, send button, download button, link hover, button hover fill, tooltip pop, press button, toast notification, slider scrub, cursor-follow eyes, mirror mismatch, haunted hover |
| pyrotechnics | fireworks, sparkler, explosion, spark fountain, roman candle, fuse burn, smoke bomb, light show, firework burst, card complete burst |
| magic | magic portal, force field, teleport, disintegrate, energy blast, invisibility shimmer, power aura, neon splash burst, comet wand sweep, melody ribbon |
| timewarp | time echo, chrono split, time slice, VHS rewind, bullet time, time tunnel, speed ramp, stutter freeze, time-lapse clock |
| timing | retimes of real footage: speed change, speed ramp, reverse, boomerang, freeze frame, stutter, step frames, frame echo, long exposure |
| melt | drip melt, heat haze, wax melt, melting text, liquify, melting clock, lava flow, ice cube melt, candle |
| electric | lightning, Tesla arc, plasma ball, electric border, electric text, Jacob's ladder, short circuit, power surge, electric field, zap icon, power button |
| fire | fire border, flaming text, burn away, ring of fire, fireball, campfire, flame icon, match strike |
| hologram | hologram, hologram text, hologram projector, holo HUD, holo panel |
| splatter | paint splatter, ink splash, splash crown, goo splat, paint roller, water splash, slime curtain wipe, gooey frame, goo vortex, splat stamp |
| bubble | soap bubbles, underwater bubbles, fizz, foam, bubble wrap, lava bubbles, chat bubble |
| sticker | holo foil sticker, sticker cutout, sticker peel reveal, sticker slap, sticker peel, holo sticker, sticker sheet, stamp badge, washi tape, seal badge, die-cut sticker, sticker label, speech sticker, sticker wrap |
| trail | motion streak, dotted trail |
| path | glass tube, glass writing, swoosh underline, border beam, text on a path, route, signature, and the pointer trails that follow a path while idle: comet trail, ribbon trail, sparkle trail, brush trail, ghost trail, light painting |
| particles | flow particles, magnetic swarm, dust in light, boids, particle text, confetti cannon, fireflies |
| debris | rubble fall, glass shatter, crumbling text, paper shreds, leaves blowing, sand erosion |
| impact | shockwave, ground slam, impact frame, meteor strike, screen shake, hit marker |
| comic | comic book, cel shade, action lines, sound effect, speech bubble, fight cloud, dizzy stars, cartoon poof, line boil, doodle burst |
| film | film strip, film damage, dramatic letterbox, letterbox, academy leader, cinema projector, film projector |
| crt | CRT screen, CRT power, vertical roll, CRT television, TV static, CRT terminal |
| emergency | siren lights, red alert, caution tape, emergency alert |
| anime | manga tone, anime sky, sakura petals, shoujo sparkles, gloom lines, focus lines, menacing, eyecatch, anime emotes |
| horror | VHS tracking, night vision camcorder, signal lost, trail cam, emergency broadcast, ghost apparition, ectoplasm wisps, spirit orbs, possessed text, eyes in the dark, creeping dark, shadow hands, rust spread, mould bloom, wither, peeling wallpaper, aged photo, film burn, tentacles, bat swarm, passing silhouette, poltergeist, summoning circle, rune glow, cauldron, candle ring, scare cut, subliminal flicker, failing light, heartbeat vignette, blood drip border, bleeding text, claw slash, blood moon |
| meme | impact caption, deep fried, dramatic zoom, deal with it, laser eyes, to be continued, stonks chart, error cascade, bonk, hitmarker montage, reaction rain, word art, needs more JPEG, triggered, vaporwave grade, galaxy brain, sad mode, game over banner |
| atmosphere | volumetric clouds, fog banks, rising steam, mist over image, sky timelapse, smoke curl, dry ice fog |
| glow | aura, bloom (with an angled anamorphic streak), pulsing halo, neon outline, backlight glow, rim light, glow ring pulse, glow button |
| shadow | long shadow, drop shadow lift, light sweep shadows, contact shadow, window shadows, shadow puppets, lift card, exploded layers |
| relief | hexagon relief, ink-splashed hexagons, paper relief text, paper-cut waves, embossed picture |
| optical | peripheral drift, op art waves, op art bulge, scintillating grid, café wall, Ouchi float, barrier-grid animation, anaglyph 3D, lenticular flip, afterimage, motion aftereffect, stepping feet, hidden in motion, kinetic depth, autostereogram, Penrose triangle, Fraser spiral, Pinna rings, checker shadow, same grey, Troxler fade |
| distortion | twirl, pinch & bulge, fisheye, mirror tiles, wave warp, ribbed glass, shower glass, datamosh, polar warp, texture displace, corner pin |
| audio | spectrum bars, circular spectrum, waveform line, bass pulse, audio particles, audio plasma, vinyl, black hole spectrum, cymatics, liquid chrome, aurora curtain, neon skyline, fractal pulse, ferrofluid spikes, saturn rings, solar prominence, plasma globe, pulsar, nebula pillars, black hole silhouette, arcane sigil, spell trace, ripple dot |
| scroll | scroll reveal, parallax layers, scroll progress glow, scroll velocity blur, scroll zoom, scroll draw, scroll counter, scroll steps |
| broadcast | lower third, stacked lower third, title card, logo reveal, logo sting, end card, countdown, subscribe button, news ticker, scoreboard, chapter marker |
| annotation | hand circle, hand arrow, callout, bracket note, scribble out, step badges, focus box, fake cursor, tooltip tour |
| ui | gradient border, meteors, background beams, grid spotlight, dot grid, glass card, liquid glass, grainy glow background, marquee, number ticker, animated badge, arcane block transform, bubble menu |
| 3d | globe, rotating shapes, isometric city, wireframe terrain, 3D metaballs, torus knot |
| weather | rain streaks, thunderstorm, rainbow, wind gust, hail |
| water | ocean waves, underwater scene, pond ripples, waterfall |
| transition | push / slide / split, dip to colour (black / white / flash), liquid morph, displacement, luma fade, particle swap, ink bleed, cosmic vortex, pixel dissolve, comic panels, wipe, iris, block dissolve, grid wipe, glass wipe, twister, light leak, cross zoom, cube spin (cube, card flip, barn doors, swing), whip pan, brush wipe, claw tear, blood wipe, shadow swallow, static cut, burn through, pixel bloom |
| loader | spinner, bouncing dots, pulse ping, equalizer, skeleton shimmer, progress bar, indeterminate bar, step progress, circle dots loader, wave bars, upload card, progress ring, chomp loader, bubble pop loader, battery charge, hourglass, infinity loader, orbit loader, shape morph loader, liquid loader, glow ring spinner, metaball loader, flame loader, coffin loader, candle burndown, ghost loader, skeleton hand loader, pixel bloom reveal |
| icon / data | bar chart, line chart, stat counter, timeline track, success check, error cross, heartbeat, confetti, flow network, donut chart, pie chart, gauge, bar race, sparkline, leaderboard, area chart, KPI tile, weather icons, notification bell, animated arrows, emoji reactions, star rating, trash delete, lock and unlock, Wi-Fi signal, wish star, jack-o'-lantern, bat flap, skull chatter |
| game | XP bar, level-up banner, rank-up badge, achievement unlocked, item unlock, loot chest, reward card, combo counter, streak flame, stage stars, quest complete, level-up aura, coin shower, loot beam, XP orbs |

#### Montages: several pieces of media in one scene

A `montage` effect (browsed under Pictures) takes a list of media instead of one subject: screenshots of several features, the same app on phone, tablet and laptop, a gallery of generated outputs. Each item is `{ image }`, `{ video }` or `{ svg }` (or an `{ asset }` resolved through `resolveAsset`), and can carry a `device` hint (`phone`, `tablet`, `laptop`, `desktop`, `watch`, `browser`), a `label` and its own `duration`.

```ts
mountEffect(el, "device-showcase", {
  subject: [{ image: "/app-laptop.png", device: "laptop" }, { image: "/app-phone.png", device: "phone" }, { image: "/app-tablet.png", device: "tablet" }],
  itemDuration: 3000,
  onItem: (i) => (headline.textContent = features[i]),
});
<FlairEffect effect="screenshot-carousel" subject={shots} preset="Browser wipe" itemDuration={2500} />
```

- `device-showcase`: screenshots on two to five stylised devices in a staggered layout with depth, drifting in a slow parallax orbit. When there are more items than devices, the devices swap screens one after another. Presets: "Phone + laptop", "Device family", "Floating stack".
- `screenshot-carousel`: one device or browser frame cycling through screenshots, each swapped for the next with a slide, fade, zoom or wipe.
- `device-morph`: one screen whose frame morphs phone → tablet → laptop (each item's `device`), its screenshot changing to that breakpoint's layout.
- `bento-montage`: tiles that fly into a bento grid, then take the spotlight one at a time (pairs well with `card-spotlight`).
- `photo-scatter`: prints dealt onto a table at scattered angles, then picked up and shown in turn.
- `filmstrip-montage`: a film strip stepping along, the frame in the middle punching in.
- `split-grid-reveal`: a comic-panel or editorial split screen, each panel wiping its picture in a beat after the last.
- `orbit-gallery`: cards on a ring (or helix) in 3D that turns to bring each to the front.
- `before-after-series`: items taken in pairs, a divider sweeping each pair from before to after.
- `wall-zoom`: a picture breaks into a mosaic wall of the items and zooms into the next one, which becomes the next wall.
- `logo-wall` (vector): a card per item (SVG logos or `data:` pictures, with labels) in a grid that fits however many there are.

The shader montages show six items at a time (`device-morph` four), spotlight them one at a time on their `uHold` beat, and each has presets and a still `rest` frame with the items laid out. All bench at about 0.5 to 2.3 ms a frame at 1080p with six items.

How it works: the effect declares `items` (`EffectItems`): its `min` and `max` counts and the image controls (`slots`) items are shown in, plus optional `count`, per-slot `devices` and, for a carousel, a `progress` control. `effectInputs(effect).items` reports the counts, and `findEffects({ accepts: ["items"] })` or `{ category: "montage" }` finds montages. `subjectValues` fills the slots with the first items. On a page, `mountEffect` brings the rest in as it plays:
- `swap`: each step, the next slot in turn takes the next item.
- `carousel`: the effect's `progress` runs 0 → 1 to change to the next item.
- `repeat` (vector effects): every item is drawn at once, so the markup follows the item count. The items live, as JSON (`[{ "href": "data:image/…", "label": "…" }]`), in the text control the spec names as `list`; the picture's `{{#items}}…{{/items}}` blocks are written once per item, with `{{item.i}}`, `{{item.n}}`, `{{item.count}}`, `{{item.href}}`, `{{item.label}}` and whatever the effect's `itemDerived` (index, count, values) works out (where each sits), and each animation whose `id` names `{{item.…}}` runs once per item, `stagger` ms apart (`renderVectorEffect`; `vectorItems` reads a list). An SVG cannot load outside pictures, so a vector montage takes `{ svg }` items and `data:image/` URLs, and refuses others with a sentence pointing at the shader montages.

Playback options are `itemDuration`, `overlap`, `loop`, `shuffle` and `onItem(index)`; the same props and params exist on `<FlairEffect>` and `use:flairEffect`, and `setSubject(items)` swaps the list. Time only passes while the effect plays, so `pauseWhenHidden` holds a montage where it is. Video items play only while a slot shows them (`pauseOffscreenVideo`), which keeps the decode budget down. Under reduced motion the first items are laid out still. A shader shows at most a handful of items at once (one texture unit per slot); a long list rotates through those slots, so a montage stays within WebGL2's texture-unit limits at any length.

The device frames are a small shared library: `DEVICE_FRAMES` (each frame's size and its screen rectangle) and `DEVICE_GLSL` (the same shapes for shaders) in `@pixerate/flair/catalog`. They are generic shapes, not likenesses of real hardware. Agents set a montage's list with the `items.set` editor command (pictures by URL or as SVG markup, with a device and label; a vector montage keeps every item, so its picture follows the count), or with `values.set` on a vector montage's list control.

#### Effects for product moments

For the moments in an AI product's UI rather than full frames, sized for cards and list items and drawn on clear, so they lay over the page (`playMoment`, or a canvas over the element):

- `denoise-reveal` (transition): a generated picture resolving out of diffusion noise, coarse to fine, on `uProgress`.
- `generating-field` (loader): an ambient field over a card while a job runs, with presets per kind of job (Image, Video, Audio, Text, Vector) and `data: { value }` for real progress.
- `slop-vat` (loader): a stroked vat filling with bubbling slop to the job's `value`, dripping into a puddle.
- `agent-working-border` (ui): a calm beam round a region while an agent works on it; `uAgents` gives several agents a hue each.
- `change-pulse` (ui): a one-shot highlight on what just changed, by `uTone` (create, update, remove).
- `card-complete-burst` (pyrotechnics): a small burst on a card's edge when a task is done.
- `dragover-attract` (interaction): a drop zone pulled toward the pointer while something is dragged over it, rippling where it lands. Drag events don't move the pointer, so feed it `uHover`, `uTarget` and `uLanded` from `dragover` and `drop`.
- `goo-drop-reveal` (transition) and `memphis-burst` (icon): flat, ink-stroked counterparts to `slime-curtain-wipe` and `confetti`.

**Neubrutalist style.** The still stickers (`die-cut-sticker`, `sticker-label`, `speech-sticker`, `sticker-wrap`), `press-button` and the new vector effects take shared style controls: `shadowStyle` (0 soft, 1 hard), `shadowOffset`, `inkWidth`, `inkColor` and `sheen`. A hard shadow is offset by `shadowOffset` with no blur. Every sticker, comic, splatter, icon and loader effect with colours to set has a "Neubrutal" preset: ink `#09090b` on its outlines and text, pink `#ff2a85`, cyan `#06b6d4`, yellow `#facc15` and purple `#c084fc` on the rest, and an 8 px zero-blur shadow where it has the controls. `neubrutalValues(effect)` and `styleControls()` (from `@pixerate/flair/catalog`) give the same to your own effects.

#### Game progression

The `game` category (browsed under Interface) is the moments a game tells a player they got somewhere. The SVG ones play once from their "before" (the old level, the locked tile, the closed chest) and rest on their "after", so the last frame is the still to show under reduced motion (`svgFrameMarkup`'s default) before they loop. Their numbers and words are controls, to fill from your own data:

- `xp-bar`: an experience bar filling from `from` to `value` (percent) as `gain` points count up. With `levelUp` it fills to the end, flashes, bumps `level` and fills again from empty. A UI component too: `data: { value, label, level }` (`progress`).
- `level-up-banner`: rays, a shield whose number punches from the old `level` to the new one, and a ribbon with `title` and `subtitle`.
- `rank-up-badge`: a shield promoted to `rank` (1 bronze, 2 silver, 3 gold, 4 diamond) from the rank below, gaining a stripe; a ribbon writes the rank's name. `GAME_RANKS` holds the metals.
- `achievement-unlocked`: a toast with a medal (`icon`: trophy, star, bolt, crown), a `kicker`, the achievement's `name` and its `points`. `leave` slides it away after `stay` seconds.
- `item-unlock`: a locked inventory tile whose padlock drops away, lighting up in its `rarity` with the item (`icon`: gem, sword, potion, star) and a tag.
- `loot-chest`: a chest shaking and opening on a beam in its `rarity` colour, coins arcing out and the prize rising.
- `reward-card`: a face-down card flipping to its art, `title` and rarity.
- `combo-counter`: a multiplier counting `from` → `to`, punching once per hit (up to eight) and heating from `color` to `hot`, over a draining timer bar.
- `streak-flame`: a flame holding `days`, ticking up from the day before, over seven dots for the week.
- `stage-stars`: up to three `stars` slamming into their outlines while `score` counts up.
- `quest-complete`: three objectives (`task1` to `task3`) ticking off up to `done`; with all three done a `stamp` slams down and the `reward` pops.

`rarity` is one scale across the loot effects, 0 to 3 (common, rare, epic, legendary), each with a preset; its colours are `GAME_RARITIES`. The effects over a page draw on a rounded backdrop that `backdrop: false` (the "Over the page" preset) turns off.

Four shaders draw the light and particles round them, on clear, to lay over a character, a card or a HUD. The one-shots run on `uProgress` (0 → 1), with `uAnimate` looping them for previews:

- `level-up-aura`: a pillar of light from `uOrigin` (the character's feet), rings rising through it and across the floor, and motes.
- `coin-shower`: a fountain of spinning coins from `uOrigin` (`uShape` 1 for gems), falling away off the bottom.
- `loot-beam`: the beam that marks dropped loot, looping for as long as it lies there; presets per rarity set `uColor`.
- `xp-orbs`: orbs bursting from `uOrigin`, then streaking into `uTarget` (the XP bar, say), which pulses as each lands.

```ts
import { mountEffect } from "@pixerate/flair/embed";

mountEffect(hud, "xp-bar", { values: { level: 7, from: 70, value: 30, gain: 600, levelUp: true } });
mountEffect(overlay, "xp-orbs", { values: { uOrigin: [0.3, 0.4], uTarget: [0.82, 0.9] } });
```

#### Broadcast graphics and annotations

The `broadcast` and `annotation` effects are animated SVGs in a 1920 × 1080 (16:9) frame, with their text inside the title-safe area. Each animates in, holds for its `hold` control (seconds) and animates out, ending as it started, so it loops; the news ticker is a seamless crawl instead. Lower thirds, the ticker, the score bug, the chapter marker, the subscribe button and every annotation draw on a transparent frame, to lay over video or a screenshot (`flair render lower-third --text "Ada Lovelace" --alpha -o lt.webm`); annotations are placed with position controls in percent of the frame. Every label is a text control, fitted to its length. Logos (`lower-third-stacked`, `logo-reveal`, `logo-sting`) take SVG path data in their `logo` control (`--path "M…"`), scaled to fit their slot and recoloured by the effect, so they draw on, shine and export as animated SVG like the rest; anything that is not path data draws a stand-in mark.

#### Looks (colour grades)

A look is a finished colour grade for a picture or video: teal and orange, golden hour, a film stock, a bleach bypass, day for night, a built-in LUT. `LOOKS` (from `@pixerate/flair/catalog` and `/catalog/lazy`) has 45, each with a stable `id`, a `name`, a `description`, `tags` (warm, cool, film, mono, vintage, night, skin-safe…; `LOOK_TAGS` lists them) and its `steps`: the effects that make it, in order, each filtering the picture the one before made. Most looks are one step, a grade; some add a finish after it (`golden-hour-pro-mist` is the golden hour grade through `beauty-soft-focus`, `noir-on-film` adds `film-look`'s grain and gate weave, `teal-and-orange-anamorphic` adds lens streaks). `findLooks({ text, tags, effect })` searches them and `getLook(id)` finds one. To draw one, `lookStack(id, { source })` gives `ShaderPipeline` passes grading your picture or video, every step included, and `lookSteps(id)` gives each step's effect and full values:

```ts
import { ShaderPipeline, ShaderRenderer } from "@pixerate/flair";
import { findLooks, lookStack, lookSteps } from "@pixerate/flair/catalog";

findLooks({ text: "warm", tags: ["film"] }); // warm-portrait-negative, warm-slide-film, consumer-colour, super-8…
const pipeline = new ShaderPipeline({ passes: lookStack("golden-hour", { source: video }), width: 1280, height: 720, canvas });

const [{ effect, values }] = lookSteps("tungsten-night");
new ShaderRenderer(host, { source: effect.source, values: { ...values, uImage: "/photos/street.jpg" } });
```

The `colour-grade` and `film-emulation` looks are kept in the looks catalog and become those effects' presets, so a look and the preset of the same name are the same values (`{ effect: "colour-grade", preset: "Golden hour" }` works in stacks, embeds and scene layers). Looks run by other effects (`bleach-bypass`, `technicolor`, `day-for-night`, `image-lut-grade`) name that effect's preset. In a scene, a layer takes a look as its `effect` (the first step) and `then`, the filters run over its picture after it: `{ subject: { video: "clip.mp4" }, ...lookLayer(getLook("noir-on-film")!) }` writes `{ effect: "colour-grade", preset: "Noir", then: [{ effect: "film-look", values: { uTint: [1, 1, 1], uHalation: 0 } }] }`. Agents use the scene tools `find_looks` and `apply_look`, or the editor's `looks.search` and `look.apply`, which keep the picture being graded. The editor holds one effect, so `look.apply` refuses a look of several steps unless `gradeOnly: true` loads just its grade.

#### Colour LUTs (`.cube`)

`image-lut-grade` grades a picture or video with a 3D LUT. LUTs come as `.cube` files (Resolve, Premiere, Final Cut and LUT packs write them); `cubeLutDataUrl(text)` from `@pixerate/flair` reads one and lays it out as the LUT image the effect's `uLut` control takes. It is browser-safe and has no dependencies. 3D LUTs up to 65 points with the usual 0–1 domain keep their lattice exactly; 1D LUTs, other domains and bigger lattices are resampled. A file it cannot read throws an error naming the line. `uInterpolation` 1 looks colours up tetrahedrally, as grading apps do; 0 (the default) is trilinear.

```ts
import { cubeLutDataUrl } from "@pixerate/flair";
import { mountEffect } from "@pixerate/flair/embed";

const lut = cubeLutDataUrl(await (await fetch("/luts/warm.cube")).text());
mountEffect(el, "image-lut-grade", { values: { uImage: "/photos/beach.jpg", uLut: lut, uInterpolation: 1, uPreserveSkinTones: 0 } });
```

`parseCubeLut` gives the parsed LUT (title, size, domain, table), `applyCubeLut` grades one colour with it, and `cubeLutImage` gives the raw RGB image. On the command line, give the file to the control: `--set uLut=warm.cube`. Agents use the editor's `lut.load` command with the file's text.

#### JSON Schemas

`effectControlSchema(id)` gives the JSON Schema (draft 2020-12) of an effect's control values, for forms, validators and agent tool layers. It is strict: an object of the effect's controls and nothing else (`additionalProperties: false`). Each control's label is its title, and its description gives its unit, range and default. `float` maps to a number and `int` to an integer, each between its `min` and `max`. `bool` maps to a boolean. A vector maps to an array of 2 to 4 numbers in range. A colour takes sRGB channels from 0 to 1, or a CSS colour string such as hex, `rgb()` or `hsl()`; in vector effects it also takes `"currentColor"`. An image takes a URL, or `""` for none. Every control has a default, so none is required. Units come from a `unit=` attribute on the `@control` comment, or from the label ("Size (px)" is in pixels). `controlsSchema(parseControls(source))` does the same for any shader.

`EFFECT_DOCUMENT_SCHEMA` (from `@pixerate/flair/editor`, and as a file at `@pixerate/flair/schemas/effect-document.json`) is the schema of an effect document. It checks shape only: which controls exist depends on the effect, so check values with `effectControlSchema` or `documentIssues`.

#### Loading the catalog on demand

The full catalog is about 425 KB gzipped, because it holds every effect's shader and picture. Where effects are listed, searched or offered to an agent, and only a few are drawn, import `@pixerate/flair/catalog/lazy` instead. It loads every effect's metadata up front (about 91 KB gzipped): ids, names, categories, descriptions, tags, controls, preset names, inputs and video use. `loadEffect(id)` then fetches the effect's shader or picture from a small module of related effects (a median of 12 KB, at most 26 KB).

```ts
import { findEffectMeta, loadEffect } from "@pixerate/flair/catalog/lazy";

const filters = findEffectMeta({ video: ["filter"] }); // same queries as findEffects
const crt = await loadEffect("crt"); // a ShaderEffect, with its source and presets
```

For a page that only draws a few effects (a loader, a moment on a hot path), the lazy entries go further: `@pixerate/flair/embed/lazy`, `/react/lazy` and `/svelte/lazy` have the same API as their full entries but load an effect by id only when it is first used, from a compact index of which module holds each effect, without the metadata. Up front they cost the engine (the WebGL renderer and the SVG player: about 26–30 KB gzipped), then each effect's own module. There `mountEffect` returns a promise of the mounted effect; `<FlairEffect>` and `use:flairEffect` mount once it has loaded (an error goes to `onError`); `<VectorEffect>` and `vectorEffectStill`, which render on the server, take an effect already loaded (`await loadEffect(id)`, which each lazy entry exports). A test (`src/entries.test.ts`) fails if a lazy entry ever imports the full catalog.

```tsx
import { FlairEffect, useFlairMoment } from "@pixerate/flair/react/lazy";
```

The full catalog has `loadEffect` and `effectMeta` too, so code can be written once for either catalog. The lazy catalog's effects are equal to the full catalog's, but they are not the same objects. After changing the catalog, `pnpm catalog:meta` regenerates the lazy catalog's metadata; a test fails until it is up to date.

Every shader is self-contained and compiles on WebGL2. Open [`#check`](https://pixerate.github.io/flair/#check) on the demo to compile the catalog on your own GPU. [`#bench`](https://pixerate.github.io/flair/#bench) times every shader per frame on your GPU (`#bench?size=720&only=aurora,fur` for a size or a few effects; keep the tab in front, since a hidden tab or other drawing inflates every number).

### Instanced sprite pass (morphs, emitters, tiles)

Effects with an `// @instances` control (`sprite-morph`, `sprite-emitter`, `tile-fold`) draw many independently moving quads in one hardware-instanced pass (`// @vertex` + `// @fragment`) across both WebGL2 and Metal.

**TypeScript (two text layouts morphing via an atlas):**

```ts
import { mountEffect } from "@pixerate/flair/embed";

const mounted = mountEffect(el, "sprite-morph", {
  values: {
    uAtlas: atlasDataUrl,
    uAnimate: false,
    uProgress: 0.5,
    uItems: [
      { fromRect: [0.1, 0.2, 0.25, 0.1], toRect: [0.6, 0.3, 0.25, 0.1], atlasRect: [0, 0, 0.5, 1], params: [0, 0.8, 1, 1] },
      { fromRect: [0.4, 0.2, 0.25, 0.1], toRect: [0.6, 0.5, 0.25, 0.1], atlasRect: [0.5, 0, 0.5, 1], params: [0.1, 0.8, 1, 1] },
    ],
  },
});
// Or stream a packed Float32Array (2 items of the control's stride, interleaved):
mounted.setInstances("uItems", floatBuffer, 2);
```

`setInstances` throws for a name that is not an `instances` control, naming the ones the effect has (a vector effect has none). Data is uploaded only when it changes: pass the array again after refilling it in place. The same sources render in `ShaderFrames`, `ShaderPipeline` (an instanced pass hands the next pass straight alpha), thumbnails, `standaloneHtml` and the Node export (`flair export sprite-emitter out.mp4`). Write your own with `// @instances <name> max=… count=<control>`, then one `in <float|vec2|vec3|vec4> <name>; // @field default=… label="…"` line per per-item value (blank lines and comments may sit between them), a `// @vertex` section with `void mainVertex(out FlairVertex v, in int instanceId, in vec2 quadUv)` and a `// @fragment` section with `void mainSprite(out vec4 fragColor, in FlairFragment frag)`. On Metal the vertex stage has no textures: sample images in `mainSprite`.

**Swift (`FlairEffects`):**

```swift
var effect = SpriteMorph(preset: "Duo flip")
effect.atlas = .cgImage(atlasCGImage)
effect.items = [
    .init(fromRect: flairVec4(0.1, 0.2, 0.25, 0.1), toRect: flairVec4(0.6, 0.3, 0.25, 0.1), atlasRect: flairVec4(0, 0, 0.5, 1)),
    .init(fromRect: flairVec4(0.4, 0.2, 0.25, 0.1), toRect: flairVec4(0.6, 0.5, 0.25, 0.1), atlasRect: flairVec4(0.5, 0, 0.5, 1), params: flairVec4(0.1, 0.8, 1, 1)),
]
// Or stream raw floats / an MTLBuffer, for this effect only:
// renderer.setLiveInstances(floats, count: 2, for: "uItems", effectId: SpriteMorph.effectId)
```

---

## 💻 CLI

```bash
npx flair controls ./effect.frag            # list @control uniforms (--json for JSON)
npx flair html ./effect.frag --out page.html --open
npx flair scene validate ./scene.json        # layout, framing and timing checks
npx flair scene review ./scene.json          # fast headless simulation + review
npx flair scene html ./scene.json --subject logo=./logo.svg  # a standalone player, its slots filled
npx flair scene render ./scene.json --subject logo=./logo.svg -o out.mp4  # headless render to mp4/webm/mov/gif/png
npx flair scene lottie ./scene.json out.json # also: fcp7, edl, motn
npx flair scene export ./scene.json --format text-template  # any export format by name: editable Lottie title template
npx flair template fill stat-countdown --set value=4200 --html stats.html --render stats.mp4  # a template filled into a scene (list, show)

# Catalog effects to files
npx flair effects --accepts video            # pick an effect: what each takes (--interaction click, --category image, --kind, --search, --tag glass, --transparent, --swift, --json)
npx flair tags --category fire               # the tags there are, with how many effects carry each (--kind, --search, --tag, --limit, --json)
npx flair render image-duotone --image team.jpg --preset Spotify -o team.mp4
npx flair render image-lut-grade --video clip.mp4 --set uLut=./warm.cube --set uInterpolation=1 -o graded.mp4  # a .cube LUT
npx flair render crt --video clip.mp4 -o crt.mp4
npx flair render click-ripple --alpha -o ripple.webm
npx flair render shader-text --text "FLAIR" --set uSpeed=2 --size 1280x720 -o title.mov
npx flair render typewriter --text "Hello" -o hello.gif
npx flair render toggle-switch -o toggle.svg  # vector effects: an animated SVG, no browser needed
npx flair render aurora --duration 4 -o frames/   # PNG frames (or -o out_%04d.png)
npx flair render neon-warp --shutter-angle 180 -o warp.mp4   # motion blur: 8 sub-frames averaged per frame (--shutter-samples)

# A shader file of your own
npx flair export ./effect.frag -o out.mp4 -w 1280 -h 720 -d 5 --values '{"speed":2}'
npx flair export metal --out ./swift         # transpile all catalog shaders to Metal + Swift package (--only, --verify, --json)
npx flair export metal-document doc.json out.json  # add Metal compiled from a saved authoring document's GLSL, for the Swift adapter
npx flair controls ./headline.svg            # a vector effect's {{control}} declarations, and what keeps it from drawing (also .json)

# Demo videos of an app (DemoVideo JSON)
npx flair demo render plan.json -o preview.mp4 --stills 2,8,20 --poster poster.png   # --check, --no-video, --software

# Agent skills for coding agents
npx flair skills install                     # into .claude/skills (--dir for another folder, --skill to pick one)
npx flair skills list
```

#### Rendering in Node

`flair render` and `flair export` render in headless Chrome, so a shader draws exactly as `ShaderRenderer` draws it: the same GLSL wrapper and built-ins (`iPointer`, `iClicks`, `iTrail`, and `iAudio`, `iSpectrum`, `iBeat`, `iScroll`, left at 0 so those effects play their idle demos), image controls (SVGs sized up first), `int` and `bool` controls. The output format comes from the extension:

| Output | Notes |
| --- | --- |
| `.mp4` | H.264, yuv420p, BT.709. Always opaque (`--alpha` is refused). |
| `.webm` | VP9; `--alpha` keeps transparency (yuva420p). |
| `.mov` | ProRes 4444; `--alpha` keeps transparency. |
| `.gif` | 256 colours a frame; `--alpha` gives one-bit transparency. No ffmpeg needed. |
| `.png` | Frames: a folder (`-o frames/`) or a pattern (`-o out_%04d.png`). No ffmpeg needed. |
| `.svg` | Vector effects only: one animated SVG (`svgAnimatedMarkup`), with no browser at all. |

Subjects: `--image` (a file or URL), `--svg` (a file, URL or markup), `--text` (with `--font`, `--weight`), `--path` (path data) and `--video` (a file, decoded with ffmpeg to one frame per output frame, looping a short clip; the render lasts as long as the clip, up to 10 s, unless `--duration` says). Repeat a flag for effects that take two pictures, such as transitions. `--set name=value` sets a control (numbers, `true`/`false`, colours like `#ff0080`, or comma-separated vectors), over `--preset`.

Without `--alpha`, overlays are drawn over `--background` (black for shaders, white for vector effects).

`--shutter-angle <degrees>` (`shutterAngle`, 0 to 360, default 0) adds motion blur to video, GIF and PNG output, on `flair render` and `flair export` alike: each frame is the average, in premultiplied alpha, of `--shutter-samples` renders (`shutterSamples`, 2 to 32, default 8) spread across the time the shutter is open, `(angle / 360) / fps` seconds from the frame's time. 180 is a film camera's usual. The scripted pointer and a vector effect's timeline are acted out at every sub-frame; a `--video` subject shows the same frame across them. The render draws `shutterSamples` pictures per frame, so it takes about that much longer. `.svg` output has no frames to blur, so a shutter is refused there.

To see an overlay that takes no picture of its own (sparkles, bokeh, confetti) over a photo, give it a backdrop: `--backdrop photo.jpg` (a file or URL; `backdrop` in code, which also takes a `data:` URL, and `{ imageBuffer, ext }` in `exportEffectBuffer`) is drawn under the effect in every frame, and the frame takes the photo's size unless `--size` says (JPEG rotation included). `--backdrop-fit` is `cover` (the default: fill and crop), `contain` (fit whole, over `--background`) or `fill` (stretch). `--region x,y,w,h` (`region: [x, y, width, height]`, normalized 0 to 1 from the top left) confines the effect to part of the frame; it renders at that box's size, so it is not stretched. A backdrop is refused with `--alpha` (it fills the frame), with `.svg` output, and for a shader that draws every pixel itself (give an image effect the photo as `--image` instead).

```bash
flair render sparkles --backdrop beach.jpg -o beach.mp4
flair render sparkles --backdrop beach.jpg --region 0,0,1,0.5 --size 1280x720 -o sky.png
``` Effects that answer the pointer get a scripted one that hovers, wanders and clicks (`--no-pointer` leaves it still); click-triggered vector effects are clicked through their steps, and hover or press ones play through and back.

Chrome is found in the usual places, in Playwright's downloads, or at `CHROME_PATH`; ffmpeg on the `PATH` or at `FFMPEG_PATH`. The same from code:

```ts
import { exportEffect, exportMotionGraphic } from "@pixerate/flair/node";

await exportEffect("image-duotone", { subject: { image: "team.jpg" }, preset: "Spotify", outputPath: "team.mp4" });
await exportEffect("click-ripple", { alpha: true, outputPath: "ripple.webm" });
await exportEffect("toggle-switch", { outputPath: "toggle.svg" });
await exportEffect("sparkles", { backdrop: "beach.jpg", backdropFit: "cover", region: [0, 0, 1, 0.5], outputPath: "beach.mp4" });
await exportEffect("neon-warp", { shutterAngle: 180, shutterSamples: 8, outputPath: "warp.mp4" });
await exportMotionGraphic({ source, values: { speed: 2 }, outputPath: "out.gif", duration: 2 });
```

Limits: vector frames are drawn with `svgFrameMarkup`, so a change `along` a path and a `view` that frames an element by id stay where the markup puts them; GIF frame delays are whole hundredths of a second (30 fps plays at 33.3).

#### Swift & Metal (`FlairEffects`)

Every catalog shader effect compiles to Metal Shading Language (MSL 2.1) and ships as a native Swift package in [`swift/`](./swift) (`FlairEffects`, targeting iOS 17+ and macOS 14+):

- **493 shader effects**, typed as `FlairEffect & Sendable & Equatable & Codable` structs (`MeshGradient`, `Aurora`, `Crt`, `LiquidGlass`, …) with `@control` properties, presets, `std140` uniform packing, and web-compatible `Codable` JSON (`uSpeed`, hex or `[r, g, b]` colours).
- **Textures, text & SVG paths**: `sampler2D` inputs bind at `[[texture(0..7)]]` alongside a bilinear clamp sampler at `[[sampler(0)]]`, with native `FlairTextRasterizer` (CoreText) and `FlairPathRasterizer` (packs SVG path data or pixel points into the same `256 × 2` point texture as the web `pathTexture`, so the shader's `PATH` helpers fit it to the frame).
- **Multi-pass & feedback**: `FlairPipeline` executes multi-pass chains (`passes`, `inputs`) and ping-pongs double-buffered `feedback` targets across frames.
- **Interactive built-ins**: `iPointer`, `iClicks`, `iTrail` (`FlairPointerTracker`), `iAudio`, `iSpectrum`, `iBeat` (`FlairAudioTracker`), and `iScroll` (`FlairScrollTracker`).
- **SwiftUI & MetalKit**: `FlairEffectView`, `.flairBackground(...)`, `.flairOverlay(...)`, and offscreen `FlairRenderer` (`renderImage(effect:size:)`).
- **Text treatments**: `FlairTextTreatments` has the catalog's text treatments as data (`all`, `treatment(id:)`, `defaultID`) and plans a stage over line rectangles exactly as `textTreatmentPlan` does (`plan(_:stage:time:target:preset:values:reduceMotion:)`); `FlairTextTreatmentRenderer` draws plans with Core Animation layers (`behindLayer` under the text, `aboveLayer` over it), with no Metal. A feathered dim is blurred with a layer filter on macOS and drawn into a blurred image elsewhere (`featheredPath`), since only macOS layers take filters; blend modes (`multiply`, `screen`) are macOS-only too, so on iOS those marks draw as plain colour. The host drives time and passes `FlairTextTreatments.systemReduceMotion`.

The repository root has a `Package.swift` too, so a Swift app can depend on this repository directly. Each release commit carries a plain semver tag (`0.110.0`, from 0.110.0 on) next to npm's `@pixerate/flair@x.y.z`, so SwiftPM resolves Flair by version:

```swift
.package(url: "https://github.com/Pixerate/flair.git", from: "0.110.0"),
// …
.product(name: "FlairEffects", package: "flair"),
```

```swift
import SwiftUI
import FlairEffects

struct HeroCard: View {
    var body: some View {
        Text("Flair on Metal")
            .font(.largeTitle.bold())
            .padding(32)
            .flairBackground(MeshGradient(preset: "Sunset"))
    }
}
```

##### Vector effects in Swift (`FlairVectorEffects`)

The package's third library plays the catalog's vector effects (animated SVG pictures such as `item-unlock` or `loot-chest`) in SwiftUI:

```swift
.product(name: "FlairVectorEffects", package: "flair"),
```

```swift
import FlairVectorEffects

FlairVectorEffectView(FlairVectorEffect("item-unlock", preset: "Legendary", values: ["label": "FOUND"]), loops: false) {
    // called once, after the last frame's hold
}
```

Values are the effect's controls by name: numbers, switches, text, and colours as `#rrggbb`. `loops: false` plays once and stops on the last frame; `isPaused` shows the last frame, which is what to show for Reduce Motion. `FlairVectorEngine.shared` lists the effects (`effectIds`), describes one as the catalog's JSON (`describe`) and opens one for drawing yourself (`play(_:)` gives a `FlairVectorPlayback` with `draw(at:in:rect:)` and `image(at:width:height:)`).

How it works: the catalog and its timing are Flair's own JavaScript (`flair-vector.js`, rebuilt with `pnpm swift:vector` whenever a vector effect or the vector engine changes), run in JavaScriptCore, which gives each frame as SVG markup. The [Pixerate editors' Swift package](https://github.com/Pixerate/editor) reads the markup (`parseVectorSvg`) and draws it with CoreGraphics (`VectorSceneDrawer`). So a frame shows what the editor's Swift vector renderer can draw, and gains what that gains:

- Effects that need filters or luminance masks are refused for now (`play` works, drawing throws): 36 of the 203 offered. A test counts them.
- Pictures (`<image>` with a `data:image/` URL, such as `item-unlock`'s `picture`) are drawn by this library between the layers of markup, since the editor's vector model has no pictures. A clip or mask on a picture's ancestors is not applied to it.
- Words draw as outlines of the system's fonts: the library sets the editor's CoreText shaper unless the app has set a shaper with outlines.
- Effects that answer the pointer (`trigger`) or lay out a list of items are not offered.

##### Flair in the Pixerate editors' Swift package (`FlairEditorEffects`)

`FlairEditorEffects` is the Swift side of `flairEffects()`: `FlairEffectProvider` implements the `EffectProvider` of the [Pixerate editors' Swift package](https://github.com/Pixerate/editor) (`PixeratePaint`), so a Swift editor gets Flair's Metal shaders as effect paper, effect layers, fills and effect paint, saved and replayed like any provider's. The editor never depends on Flair; the product is optional, so an app that only takes `FlairEffects` never fetches the editor.

```swift
.product(name: "FlairEditorEffects", package: "flair"),
```

```swift
import FlairEditorEffects
import PixeratePaint

let controller = try PaintEditorController(width: 1024, height: 768)
controller.setEffectsProvider(FlairEffectProvider())
_ = try await controller.addEffectLayer("aurora", values: ["uSpeed": 0.5])
_ = try await controller.fillLayerWithEffect("image-duotone") // a filter: the layer is its source
```

It offers every shader in `FlairEffects`, described exactly as `flairEffects()` describes them (ids, uses, controls as JSON Schema, defaults, presets, inputs and durations, written by `pnpm swift:meta` into `swift/Sources/FlairEditorEffects/Resources/flair-effects.json`), so a document saved by a web editor opens in a Swift one and the other way round. Renderers draw on the GPU and return straight-alpha RGBA8: a filter's `source` and a transition's `from` / `to` are the shader's pictures, a transition follows `progress` (else `time` over its duration), colours take any CSS form the schema allows, and a mask keeps the untouched picture where it is 0. Refusals are `EffectError`s that say what to do (`unknown_effect`, `invalid_values`, `unsupported`, `disposed`). Paint hints come the same way (`paint` on summaries and descriptions, with `capabilities["paintHints"]`), so a new Flair effect with a hint becomes a paint after a version bump. Not yet offered: vector and motion effects (`VectorEffectProvider`), camera moves, timing effects and float pixels.

`FlairEffectProvider` is also an `AuthoringEffectProvider`, so the editor's Effect Authoring tab and its `effect_authoring_*` tools (and a paint editor's `open_effect_authoring`) edit Flair effects: `openAuthoring(.effect("aurora", preset: "Ember"))` opens a catalog effect in the editor's `GenericEffectAuthoringSession` for its values, presets, keyframes and timing, with undo and a preview, and `openAuthoring(.document(json))` opens a document saved by `exportDocument` on either side. The Swift adapter draws Flair's shaders compiled to Metal ahead of time and has no GLSL compiler on the device, so a catalog effect's session has no source to edit. A document keeps the catalog shader when its GLSL matches the `sourceHash` `pnpm swift:meta` writes. A document whose GLSL was edited on the web opens and draws when it carries Metal compiled from that GLSL in `provider.metal`: add it where the Metal tools are with `npx flair export metal-document doc.json out.json` (or `attachFlairMetal(doc)` from `@pixerate/flair/node`). Its session shows the GLSL (`sourceLanguage: "glsl"`) and saves it with the Metal; an edit to the GLSL on the device can't compile (the issue says so) and drops the Metal, and undo brings both back. Without Metal, or with Metal made from other GLSL, it is refused saying how to compile it. A shader, catalog or run-time (`FlairRuntimeEffect`, `FlairRenderer.loadLibrary`), gets 2 seconds to compile (`compileTimeoutMs`, as the editor's pixel expression shaders) before the renderer refuses. Paint editors keep a saved Flair document as an authored effect, and draw it through the provider, only with `PaintEditorController(rawShaders: true)` (default `false`); effects written at run time use the editor's own pixel expressions instead.

Use `npx flair effects --swift` (or `findEffects({ swiftReady: true })` / `findEffectMeta({ swiftReady: true })`) to filter catalog effects available in `FlairEffects`. After adding or editing a shader in the catalog, regenerate the Metal shaders and Swift sources with `npx flair export metal` (requires `glslangValidator` and `spirv-cross`, e.g. `brew install glslang spirv-cross`; add `--verify` on macOS to compile-check every `.metal` file with `xcrun -sdk macosx metal`). From Node, `compileShaderToMetal` and `exportMetalPackage` from `@pixerate/flair/node` run the same pipeline programmatically, and `attachFlairMetal(document)` adds a saved authoring document's Metal (`provider.metal`: the MSL, its uniform layout, the description for its controls and a SHA-256 of the GLSL it was made from).

#### Agent skills

Flair ships three [agent skills](https://docs.claude.com/en/docs/claude-code/skills) in the package's `skills/` folder, for coding agents (Claude Code, Cursor and others) writing code that uses Flair:

- **`flair-use`**: finding an effect (a generated index of every effect, one line each, by group), choosing an entry point (React, Svelte, embed, the lazy catalog, Node), controls, presets, camera moves, scenes, and checking the result.
- **`flair-author`**: writing custom shader and vector effects, with `flair controls` as the check.
- **`flair-demo-video`**: making a demo video of an app from its screen recordings: the `DemoVideo` plan (marks, clips, framings, camera keys, captions, cards), timing, themes and fonts, `flair demo render` with stills and the poster, and handing the master to a delivery spec.

**Claude Code plugin.** This repository is a Claude Code plugin marketplace (`pixerate`) with one plugin, `flair`, holding all three skills:

```text
/plugin marketplace add Pixerate/flair
/plugin install flair@pixerate
```

Claude uses them by itself when a task involves Flair, or call them as `/flair:flair-use`, `/flair:flair-author` and `/flair:flair-demo-video`. Add `--scope project` to both (`claude plugin marketplace add Pixerate/flair --scope project`, `claude plugin install flair@pixerate --scope project`) and commit `.claude/settings.json` to give a whole repository the plugin. The plugin's version follows the package's, so it updates with each release. The skills run the project's own CLI, so install `@pixerate/flair` in the project too.

**Copying them into a project** (any agent): `npx flair skills install` copies them into `.claude/skills` (`--dir` for another folder, such as one your agent reads; `--skill flair-use` for one of them). Run it again after upgrading Flair: it brings changed files up to date and leaves files of your own alone. From code, `installSkills({ dir, skills })` from `@pixerate/flair/node` does the same.

See [Agent Skills & Claude Code Plugin](https://flair.pixerate.com/editor-and-agents/agent-skills/) on the docs site. The skills are plain Markdown and name only what exists: a test checks every entry point, export, CLI command and flag, effect id, preset, template, motion primitive and agent tool they mention, and `pnpm catalog:meta` regenerates the effect index.

---

## 🧪 Interactive Browser Demo

The [live demo](https://pixerate.github.io/flair/) has three parts:

- **Gallery:** the whole catalog, live.
- **Editor:** controls, presets, keyframes, source and export, built with React on the headless editor.
- **Agent tools:** the tool surface, plus a sample agent plan you can run.

To run it locally:

```bash
pnpm install
pnpm dev   # http://localhost:3100
```

---

## 🧪 Testing code that uses Flair

There are two ways to test, depending on whether you need real pixels:

- **No GPU** (jsdom, Node, CI): `installFakeWebGl()` from `@pixerate/flair/testing` makes canvases, and `OffscreenCanvas`, hand out a fake WebGL2 context. `ShaderFrames`, `ShaderPipeline`, `ShaderRenderer` and `flairEffects()` then construct, compile and render as they would on a page.
  - No shader runs. Pixels come from `pixel(x, y, time)`, so the same calls always give the same frame.
  - Each fake records the calls made on it, including the uniforms set and the textures bound to each draw.
  - A source containing `COMPILE_ERROR` fails to compile with `compileLog`, to test error paths.
- **Real pixels that match across machines** (golden images): render with `software: true` (`exportEffect`, `exportMotionGraphic`), `--software` on `flair render` / `flair export`, or `FLAIR_SOFTWARE_GL=1`. Headless Chrome then draws with SwiftShader, its software GL, on every platform rather than the machine's GPU, so frames match wherever the same Chrome runs.

```ts
import { installFakeWebGl } from "@pixerate/flair/testing";
import { flairEffects } from "@pixerate/flair/integrations";

const webgl = installFakeWebGl({ pixel: (x, y, t) => [x, y, Math.round(t * 60), 255] });
const renderer = await flairEffects().createRenderer("crt", { width: 4, height: 4 });
const frame = await renderer.render({ time: 500, inputs: { source: { width: 4, height: 4, data: new Uint8ClampedArray(64) } } });
expect(webgl.last().uniform("iTime")).toEqual([0.5]);
webgl.restore();
```

## 🛠️ Development

```bash
pnpm typecheck && pnpm build && pnpm test
pnpm changeset   # describe consumer-facing changes; merging to main publishes them
```

See [AGENTS.md](./AGENTS.md) for the conventions contributors and coding agents follow.

---

## 📄 License

MIT © Pixerate
