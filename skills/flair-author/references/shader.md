# Shader effects

A shader effect is a GLSL ES 3.00 fragment shader written Shadertoy-style. Flair wraps it: it adds `#version 300 es`, precision, the built-in uniforms and `main()`, then `#line 1`, so compiler errors name lines of your source.

## The shape

```glsl
// Controls are uniforms annotated on the same line.
uniform vec3 uTint;       // @control color default=#77C16A label="Tint"
uniform float uSpeed;     // @control min=0 max=4 default=1 label="Speed"
uniform int uRings;       // @control min=1 max=12 default=5
uniform bool uGrain;      // @control default=true label="Film grain"
uniform sampler2D uPhoto; // @control filter=linear wrap=clamp label="Photo"

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec3 photo = texture(uPhoto, uv + 0.01 * sin(uv.yx * 20.0 + iTime * uSpeed)).rgb;
  float ring = 0.5 + 0.5 * sin(length(uv - 0.5) * float(uRings) * 6.2832 - iTime * uSpeed);
  vec3 color = photo * mix(vec3(1.0), uTint, ring);
  if (uGrain) color += 0.04 * (fract(sin(dot(fragCoord, vec2(12.9898, 78.233))) * 43758.5453) - 0.5);
  fragColor = vec4(color, 1.0);
}
```

- Define `void mainImage(out vec4 fragColor, in vec2 fragCoord)`. Do not write `#version`, `precision`, `main()`, an `out` variable or the built-in uniforms: the wrapper declares them, and declaring them again fails to compile.
- `fragCoord` is in pixels from the bottom left; divide by `iResolution.xy` for 0–1.
- Write `1.0`, not `1`, where a float is wanted: GLSL ES does not convert ints to floats.

## Built-in uniforms (never declare these)

| Uniform | What it holds |
| --- | --- |
| `vec3 iResolution` | canvas size in pixels (z = 1) |
| `float iTime`, `float iTimeDelta`, `int iFrame` | seconds since start, since the last frame; frame number |
| `vec4 iPointer` | xy pointer in pixels, z how hovered (0–1), w seconds held (negative after release) |
| `vec4 iMouse` | Shadertoy's mouse: xy while pressed, zw press position |
| `vec4 iClicks[]`, `vec4 iTrail[]` | recent clicks; where the pointer has been |
| `vec4 iAudio`, `vec4 iSpectrum[16]`, `float iBeat` | sound: level, bass, mid, treble; 64 frequency bins; seconds since the last beat (-1 before any) |
| `vec4 iScroll` | x the canvas's progress through the viewport, y page scroll, z velocity, w scrolling |

Reading `iPointer`, `iClicks`, `iAudio` or `iScroll` is enough: the renderer feeds them, and the effect answers the pointer, sound or scrolling with no wiring. With nothing connected they are 0, so give the effect an idle look.

## Controls

A uniform is a control when its line ends with `// @control` and attributes:

| Attribute | Means |
| --- | --- |
| `default=` | the starting value: a number, `true`/`false`, `#rrggbb` for a colour, `x,y,z` for a vector, a URL or `"…"` for an image or path |
| `min=` `max=` | the range; a declared bound is a limit, and a value past it is refused |
| `step=` | slider step |
| `label="…"` | the name shown in panels (default: the name made readable, `uFlowSpeed` → "Flow speed") |
| `color` | a `vec3`/`vec4` shown as a colour picker |
| `unit=` | what a number measures (`degrees`, `pixels`) |
| `filter=` `wrap=` | sampling of a `sampler2D`: `mipmap`/`linear`/`nearest`; `repeat`/`clamp`/`mirror` |
| `path` | a `sampler2D` that takes SVG path data or points (`fit=contain|cover|none`, `margin=`) |

Types: `float`, `int`, `bool`, `vec2`, `vec3`, `vec4`, `sampler2D`, `instances`. Every uniform the effect reads should be a control (except the built-ins), so people and agents can set it. One declaration per line.

### Instanced sprite pass (`// @vertex` & `// @fragment`)

For many independently moving quads (word reflows, particles, 3D tile grids), declare an `// @instances` block and split the shader into `// @vertex` and `// @fragment`:

```glsl
// @instances uItems max=2048 label="Sprites"
in vec4 fromRect;  // @field label="From" default=0,0,0,0
in vec4 toRect;    // @field label="To" default=0,0,0,0

// @vertex
void mainVertex(out FlairVertex v, in int instanceId, in vec2 quadUv) {
  // v.position is in top-left pixels (y down); v.depth in [-1, 1]; v.w for perspective.
}

// @fragment
void mainSprite(out vec4 fragColor, in FlairFragment frag) {
  fragColor = vec4(frag.color.rgb, frag.color.a);
}
```

## Overlays and alpha

An effect that draws over other content writes coverage to `fragColor.a` (0 where it draws nothing). Mark its definition `transparent: true`, so `mountEffect`, `<FlairEffect>` and recordings give it a transparent canvas.

## Helpers

`@pixerate/flair/catalog` exports the catalog's GLSL helpers as strings (`HASH`, `NOISE`, `FBM`, `NOISE_PERIODIC`, `FBM_PERIODIC`, `PALETTE`, `OKLAB_MIX`, `COLOUR_SPACE`, `SPECTRUM`, `ROTATE`, `PATH`, …). Paste them into the source (a template literal: `` `${HASH}\n${NOISE}\nvoid mainImage(...)` ``), so the source stays self-contained, in the order their comments give (`NOISE` and `NOISE_PERIODIC` need `HASH`; `FBM_PERIODIC` needs `NOISE_PERIODIC`).

## Visual craft

- **Aspect-corrected coordinates:** Dividing `fragCoord` by `iResolution.xy` stretches circles on non-square canvases. For procedural SDFs, caustics, and radial patterns, center and scale by height inside `mainImage`; for screen-space optical filters, sample normalized UVs while keeping a separate aspect-scaled radial vector:

```glsl
// Procedural SDFs & radial patterns: circular unit space, cached global uv0
vec2 uv = (fragCoord * 2.0 - iResolution.xy) / iResolution.y;
vec2 uv0 = uv;

// Screen-space optics (vignette, chromatic aberration): circular falloff over [0, 1] UVs
vec2 texUv = fragCoord / iResolution.xy;
vec2 radial = (texUv - 0.5) * vec2(iResolution.x / iResolution.y, 1.0);
float distSq = dot(radial, radial);
```

- **Metric-safe SDF rounding & anti-aliasing:** Subtracting a corner radius shifts the surface outward. Shrink the box's half-extents first so silhouette dimensions stay constant, and derive edge anti-aliasing from screen derivatives so lines stay crisp at any canvas size:

```glsl
// uSize: the box's half-extents; q: how far p is past the shrunk box on each axis
vec2 q = abs(p) - max(uSize - uRadius, 0.0);
float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
float aa = max(fwidth(d), 1.5 / min(iResolution.x, iResolution.y));
float coverage = 1.0 - smoothstep(-aa, aa, d); // keep the edges in order: reversed ones are undefined in GLSL
```

- **Glow falloff & highlight roll-off:** Keep additive glow numerators small (`0.01` to `0.02` over distance) so bright seams do not clip to flat white. For lit or saturated gradients, blend hues smoothly with `OKLAB_MIX`, compress intense peaks toward luminance rather than clamping raw channels, and add tiny `HASH` dithering in deep dark corners to prevent 8-bit banding:

```glsl
// Filmic peak compression with hue-preserving desaturation
vec3 mapped = hdr / (1.0 + hdr);
float peak = max(mapped.r, max(mapped.g, mapped.b));
float luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
mapped = mix(mapped, vec3(luma), smoothstep(0.55, 1.0, peak) * uHighlightDesat);
```

- **Optical restraint:** Gate radial chromatic aberration with a center-zero smoothstep so focal text stays sharp, keep resting strength subtle (`0.002` to `0.008`), and invert radial vignette math (`1.0 - distSq * strength`) so the center stays bright and corners fall off naturally.
- **Seamless loops & sharp grids:** When an effect declares a `loop` period, wrap time on a circular phase so `iTime` at `0` and at `loop` match identically: offsets that go round a circle loop with any noise. To scroll noise in a straight line instead, use `vnoiseP` or `fbmP` (from `NOISE_PERIODIC` and `FBM_PERIODIC`) with a whole-number `period`, and move `p` by exactly that period (or a multiple) each loop (keep default `loop` cycles concise, such as `4–6` s, unless asked for longer):

```glsl
const float LOOP_SEC = 6.0;
float phase = 6.2831853 * fract(iTime / LOOP_SEC);
vec2 drift = 0.35 * vec2(cos(phase), sin(phase));                        // round a circle: any noise
float n = fbmP(p * 4.0 + vec2(8.0 * fract(iTime / LOOP_SEC), 0.0), vec2(8.0), 4); // straight: 8 cells a loop
```

  On cellular or caustic distance fields, lightly domain-warp coordinates before the cell lookup and compress bright intersections so caustic ridges curve organically without rigid polygonal kinks or hot spots. On halftone or repeating dot grids, compute anti-aliasing from cell derivatives so dots stay crisp as scale changes.
- **Transitions & overlays:** Drive transitions strictly from `uProgress` with eased curves (exact `uFrom` at `0.0`, exact `uTo` at `1.0`). On transparent overlays, write true coverage to `fragColor.a` (`0.0` where nothing draws).

## Using it

```ts
import { ShaderRenderer } from "@pixerate/flair";
import { mountEffect } from "@pixerate/flair/embed";
import type { ShaderEffect } from "@pixerate/flair/catalog";

const ripple: ShaderEffect = {
  id: "my-ripple",
  name: "Ripple tint",
  kind: "shader",
  category: "image",
  description: "A photo tinted in rings that ripple out from the centre.",
  tags: ["image", "ripple"],
  source, // the GLSL above
  presets: [{ name: "Fast teal", values: { uSpeed: 3, uTint: "#14b8a6" } }],
};

mountEffect(el, ripple, { subject: { image: "/photo.jpg" }, preset: "Fast teal" });

// Or drive a renderer directly, and read the compile report:
const renderer = new ShaderRenderer(el);
const status = renderer.setSource(source); // { ok, errors: [{ line, message }] }
if (!status.ok) console.error(status.errors);
renderer.setValues({ uSpeed: 2 });
```

Every field but `presets` is required (`transparent`, `loop`, `build`, `rest` and `video` are optional extras; `build` is the seconds a shader takes to build up once before it settles, such as a path drawing on, so previews replay it; `rest` is the `iTime` shown, still, under `prefers-reduced-motion`, defaulting to `build`, else 1 s, so pick a frame that reads as the effect at rest). A one-shot (a reveal, a burst) runs on a `uProgress` control (0 → 1) with a `uAnimate` bool that loops it for previews: `mountEffect(el, effect, { loop: false })` and `playMoment` play it once, over its `duration` (ms, default 2500), and reduced motion shows `uProgress` 1. `id` is your own kebab-case id; `category` is one of `EFFECT_CATEGORIES` (from `@pixerate/flair/catalog`; the full list is in the skill's rules), such as `gradient`, `image`, `overlay` or `text`, and only sorts it.

### A montage: an effect that takes N items

Declare one image control per item it shows at once (a handful, since each takes a texture unit), then describe them with `items` on the definition: `{ min, max, slots: ["uItem0", …], cycle: "swap" | "carousel", count?: "uCount", devices?: ["uDevice0", …], progress?: "uProgress" }`. `count` is an int control told how many items it shows, `devices` are int controls told each item's device (0 phone … 5 browser, `DEVICE_KINDS`), and a carousel has two slots (shown and next) and a `progress` control that runs 0 → 1 to change between them. `mountEffect` then fills the slots and rotates longer lists through them, and `effectInputs(effect).items` reports it. Draw devices with `DEVICE_GLSL` (paste it in; its `deviceFrame` function gives a frame's colour and coverage and its screen's coverage and position), and fit each screenshot to its screen's aspect yourself, since a screen is not the canvas. Use category `montage`.

GLSL picks a sampler only by a constant, so read item `i` through a function that branches over the slots (`if (i == 0) return texture(uItem0, uv); …`), and work out which item a pixel shows before sampling, so each pixel reads one or two items rather than all of them; a montage of six stays within a couple of ms at 1080p that way. Lay the items out from `uCount` (a grid of 1 to 6 tiles, a ring of n cards), step through them on a `uHold` seconds-per-item beat so a page can follow along with `onItem`, and set `rest` to a time when every item is laid out and still.

A vector montage draws every item at once instead: give it `items: { min, max, slots: [], cycle: "repeat", list: "items", stagger: 90 }`, list the `items` text control (its default a JSON list of `{ href, label }`, which a `{{…}}` declaration cannot hold) in `controls`, and write the per-item markup once inside `{{#items}}…{{/items}}` with `{{item.i}}`, `{{item.label}}`, `{{item.href}}` and the placeholders your `itemDerived` function (given the index, the count and the values) returns (each item's position and size). An animation whose `id` names `{{item.i}}` runs once per item, `stagger` ms apart. `logo-wall` is the example. Its pictures must be `data:image/` URLs; an SVG cannot load others.

### Getting the source into app code

The `.frag` file is for checking; the app needs the GLSL as a string:

- **Inline it** as a template literal in a `.ts` file (simplest; keep the `.frag` as the file you check with `flair controls`, or check the string with `parseControls` in a test).
- **Vite**: `import source from "./pulse.frag?raw";` and, for TypeScript, a `src/raw.d.ts` with `declare module "*?raw" { const text: string; export default text; }`. Other bundlers have their own raw-text loaders (webpack `asset/source`).
- **Node** (scripts, servers): `readFileSync("effects/pulse.frag", "utf8")`.

`parseControls(source)` (from `@pixerate/flair`) returns the controls without a GPU, as `flair controls` prints them: use it in a unit test to pin the control surface. A uniform whose `@control` comment is not on its own declaration line is not a control, and `flair controls` will not list it.

## Check it

```bash
npx flair controls effect.frag            # the controls as parsed (colours print as 0–1 channels); --json for JSON
npx flair export effect.frag -o check/ -d 0.1 --values '{"uSpeed":2}'   # compiles in headless Chrome, writes PNG frames (no ffmpeg needed); exits 1 with ERROR: 0:<your line> when it does not compile
npx flair html effect.frag --out effect.html --open   # a standalone page with sliders, to look at it
```

Keep it cheap: a background runs every frame at full resolution. Avoid loops of more than a few dozen steps per pixel, and prefer a closed form or fewer octaves.
