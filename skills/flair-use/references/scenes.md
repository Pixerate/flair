# Scenes

A scene is plain JSON: a board (`stage`, 1920 × 1080 by default) and `shots`. Each shot can draw elements on the board, frame them with the camera, lay catalog effects over or under them as `layers`, and name a catalog `transition` into it. Use a scene for anything with several beats (a product reveal, an explainer, a title sequence); for one effect on a page, use `mountEffect` or `<FlairEffect>` instead.

## A minimal scene

```json
{
  "name": "launch",
  "shots": [
    {
      "title": "Meet Orbit",
      "hold": 2000,
      "camera": { "frame": ["card"], "during": "camera-ken-burns" },
      "run": [{ "type": "element", "element": { "id": "card", "type": "rectangle", "x": 760, "y": 400, "width": 400, "height": 280, "text": "Orbit" } }],
      "layers": [
        { "effect": "aurora", "preset": "Ember", "role": "background" },
        { "effect": "lower-third", "preset": "News", "role": "overlay", "values": { "name": "Orbit", "title": "Now shipping" }, "from": 300 }
      ]
    },
    {
      "title": "Details",
      "hold": 2400,
      "transition": { "effect": "transition-flare-wipe", "ms": 900 },
      "camera": { "x": 0, "y": 0, "width": 1920, "height": 1080, "in": "camera-whip-pan" },
      "layers": [{ "effect": "image-duotone", "subject": { "slot": "productShot" }, "rect": { "x": 1300, "y": 300, "width": 480, "height": 480 } }]
    }
  ]
}
```

- **Layers**: `effect` (a catalog id, with `preset` and `values`) or `source` (your own GLSL, see the flair-author skill). `subject` is `{ image }`, `{ video }`, `{ svg }`, `{ text }` or `{ slot: "name" }`, filled by the host when it plays or records. `role` is `background`, `subject` or `overlay`; `rect` or `ids` place it on the board; `from`, `until`, `fade` and `opacity` time it. A layer with a `{ video }` subject (or a slot filled with a video) can be retimed with a timing effect: `"timing": "retime-speed"` or `{ "timing": { "effect": "long-exposure", "preset": "Light trails" } }` (the timing effects are the `timing` category in [pictures.md](effects/pictures.md)). `retime-clips` plays stretches of one recording at their own speeds: `{ "effect": "retime-clips", "values": { "clips": "0-2.4@2, 2.4-8" } }` is footage seconds 0 to 2.4 at 2×, then 2.4 to 8 at 1×.
- **Transitions**: an effect from [transitions.md](effects/transitions.md), with `ms`. Or, with `"overlay"`, a transparent effect that takes `uProgress` drawn over the cut while the shots cut beneath it, taking no time of its own: `{ "effect": "comet-wand-sweep", "ms": 1600, "overlay": { "atCut": 0.42, "overscan": { "left": 0.25 }, "fadeOut": 0.25 } }` (`atCut`: how far through it the cut falls; `overscan`: canvas past each edge, cropped, so it enters and leaves off-screen; `dip`: ms the shots' own layers fade either side of the cut; `fadeOut`: the share at its end it fades over). Let the camera cut under it and move once it has passed; `validateScene` says when an overlay runs past its shots or over a camera move.
- **Camera**: `frame` (element ids) or a box, `in` and `during` camera moves ([camera.md](effects/camera.md)), and `tilt`, `turn`, `roll` for 3D.

## Starting from a template

Templates are scenes with typed slots: `npx flair template list`, `npx flair template show product-reveal`, then

```bash
npx flair template fill product-reveal --set productName="Orbit Mug" --set product=./mug.png -o launch.scene.json --html launch.html
```

In code: `instantiateTemplate(sceneTemplate("product-reveal")!, values)` (from `@pixerate/flair` and `@pixerate/flair/catalog`) returns `{ ok, scene, issues, openSlots }` or `{ ok: false, errors }`.

## A demo video of an app

To turn an app's screen recordings into a demo video (a store preview, a launch video), write a plan rather than the shots: `await demoVideoScene(plan)` (from `@pixerate/flair`) compiles `{ name, stage: { width, height, fps }, theme: "apple" | "material" | "web" | DemoTheme, recordings: { name: { video, marks, pointSize, framings } }, timeline: [splash | title | footage | end], poster? }` into a scene, returning `{ scene, issues, poster, shots }`. Footage shots name their `clips` (`{ from, to, rate? }` between marks like `"p1-0.5"`), camera keys and captions at marks; `DEMO_THEMES` holds the design languages to extend with a brand. Fix every `issues` entry with severity `error`, and move the poster until no warning names it. To render it, check its stills and hand it to a delivery spec, use the flair-demo-video skill (`npx flair demo render plan.json`).

## Checking a scene

Always check before playing or exporting:

```bash
npx flair scene validate launch.scene.json   # structure, unknown effects (with the nearest ids), subjects, camera moves
npx flair scene review launch.scene.json     # a fast headless run: timing per shot, framing, text size, warnings
```

In code: `validateScene(scene)` returns issues (`[{ shot, message }]`; none means valid), `await checkSceneLayers(scene)` checks presets and control values against the catalog, and `await simulateScene(scene)` returns `{ review }` whose `review.markdown` is the same report as `flair scene review`. Fix every issue it names; the messages say what to write instead.

## Playing and exporting

- Page: `mountScene(host, scene, { subjects: { productShot: { image: "/mug.png" } } })` from `@pixerate/flair/embed`.
- Recording in the browser: `recordScene(scene, { subjects, format: "mp4" })`.
- Headless rendering in Node / CLI: `renderScene(scene, { outputPath: "launch.mp4", subjects, fps: 30, alpha, start, duration, words, shutterAngle, shutterSamples })` (from `@pixerate/flair/node`, with `planSceneRender` to validate and plan before launching Chrome) or `npx flair scene render launch.scene.json --subject productShot=./mug.png -o launch.mp4` (and `npx flair template fill product-reveal --set product=./mug.png --render launch.mp4`).
- A standalone page: `npx flair scene html launch.scene.json --subject productShot=./mug.png`.
- Editors: `npx flair scene lottie launch.scene.json out.json` (also `fcp7`, `edl`, `motn`).
- Editable title templates for video editors: `npx flair scene export launch.scene.json --format text-template -o title.json`, or `await exportTextTemplate(scene)`: Lottie text layers for titles, captions and text effects, with fonts, boxes, slots and word timings.

## Agents directing scenes at runtime

If the app itself lets a model edit scenes, give the model `FLAIR_AGENT_TOOLS` and apply each call with `applySceneTool(scene, name, input)` (from `@pixerate/flair`); its tools include `find_layer_effects`, `retime_layer`, `set_layer_items`, `find_camera_moves`, `use_template`, `write_demo_video`, `preview_scene`, `export_scene` and `render_scene`. That is the app's agent surface, separate from this skill.
