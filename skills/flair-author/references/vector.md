# Vector effects

A vector effect is an `SvgMotion`: one self-contained `<svg>` with a `viewBox`, plus `animate`, a list of timed changes to its elements by id. Every frame is a function of time, so it plays in a page, scrubs, server-renders as a still and exports as a self-playing `.svg`.

## The shape

```json
{
  "svg": "<svg viewBox=\"0 0 400 120\"><!-- {{title: text default='Hello' label='Title'}} {{ink: color default=#6366F1 label='Ink'}} {{size: float min=24 max=72 default=48 label='Size'}} --><rect id=\"bar\" x=\"20\" y=\"92\" width=\"0\" height=\"6\" fill=\"{{ink}}\"/><text id=\"title\" x=\"20\" y=\"80\" font-size=\"{{size}}\" font-family=\"system-ui\" font-weight=\"800\" fill=\"{{ink}}\" opacity=\"0\">{{title}}</text></svg>",
  "animate": [
    { "id": "bar", "attrs": { "width": [0, 360] }, "ms": 500, "ease": "out" },
    { "id": "title", "attrs": { "opacity": [0, 1] }, "delay": 200, "ms": 400 },
    { "id": "title", "attrs": { "transform": ["translate(0 12)", "translate(0 0)"] }, "delay": 200, "ms": 600, "ease": { "spring": { "stiffness": 200, "damping": 14 } } }
  ]
}
```

## Controls: `{{placeholders}}`

- The first `{{name: type attributes…}}` declares a control; every `{{name}}` is filled with its value. Declare each name once, and put declarations in an XML comment (`<!-- … -->`) when the markup has no other place for them: the comment is dropped when the picture is filled in.
- Types: `float`, `int`, `bool`, `color`, `text`. Attributes as on a shader's `@control`: `default=`, `min=`, `max=`, `step=`, `label=`, `unit=`. Quote values with spaces in single quotes: `label='Bar colour'`.
- Placeholders work anywhere: attributes, text, and the values in `animate` (`"width": [0, "{{length}}"]`). A string that is only a placeholder becomes the value itself, so numbers stay numbers.
- Text is escaped when it is filled in, so any words are safe. Colours take any CSS colour or `currentColor` (the colour of the text around it).

## Changes: `animate`

Each change names an element `id` (it must exist in the SVG) and when it plays: `delay` and `ms` (milliseconds), `ease` (`linear`, `out` or `in-out`, the only named eases; a `[x1, y1, x2, y2]` cubic-bezier for any other curve, such as `[0.4, 0, 1, 1]` to ease in; or `{ "spring": { … } }`), `repeat` (how many whole cycles the change plays, 1 or more; there is no endless repeat, since the whole picture loops by itself after `hold`), `alternate`, and `step` (for click-triggered pictures). What it changes:

| Field | Does |
| --- | --- |
| `attrs` | `{ name: [from, to] }`: numbers, colours, or strings whose numbers change (a `d`, `transform`, `points`) |
| `draw` | draws a stroke on along its length (`true`, or `[from, to]` fractions) |
| `along`, `at`, `orient` | moves the element along a path by id (draw it round 0,0) |
| `count`, `format`, `decimals` | counts the element's text from one number to another (`"{n}%"`) |
| `write`, `scramble`, `caret` | types text in letter by letter: `write` is the text itself (`"write": "{{title}}"`), not `true` |
| `view` | zooms and pans the whole picture to a box or an element |
| `behavior` | `pulse`, `oscillate`, `wriggle` or `overshoot` between `from` and `to` |

For ready-made entrances, exits and emphasis on your own elements, apply motion primitives instead of writing changes by hand: `applyPrimitive(motion, { primitive: "entrance.pop", target: "title" })` from `@pixerate/flair/motion` (see the flair-use skill's controls reference).

## A list of items: repeat blocks

For a montage whose markup follows how many items it is given (a logo wall, a grid of cards), give the definition `items: { min, max, slots: [], cycle: "repeat", list: "items", stagger: 90 }` and list one text control, `items`, in `controls` (its default a JSON list of `{ "href": "data:image/…", "label": "…" }`; a `{{…}}` declaration cannot hold JSON). Write the per-item markup once between `{{#items}}` and `{{/items}}`: it is written once per item, with `{{item.i}}` (from 0), `{{item.n}}` (from 1), `{{item.count}}`, `{{item.href}}`, `{{item.label}}` and whatever the definition's `itemDerived` function returns (given the index, the count and the values) (lay each item out there: `cx`, `cy`, `w`, `h`). Give per-item elements ids like `card{{item.i}}`; an `animate` change whose `id` names `{{item.i}}` runs once per item, its `delay` growing by `stagger` ms each. `{{itemCount}}` is the count anywhere. People pass items as `{ svg }` or `data:image/` pictures with a `label`; see `logo-wall` in the catalog.

## A flat or soft look

To let people switch an effect between soft and glossy and flat with hard shadows (neubrutalism), declare the shared style controls with `styleControls()` from `@pixerate/flair/catalog`: `shadowStyle` (0 soft, 1 hard), `shadowOffset`, `inkWidth`, `inkColor`, `sheen`. Spread `styleDerived(values)` into your `derived` and use its `shDx`, `shDy`, `shBlur`, `shAlpha` in a `feDropShadow` (flood colour `{{inkColor}}`), `inkOn` for an ink outline's opacity and `sheenA` for a highlight's opacity. Hand-written `"Neubrutal"` presets use ink `#09090b`, pink `#ff2a85`, cyan `#06b6d4`, yellow `#facc15` and purple `#c084fc`, with an 8 px offset.

## Motion craft

- **Avoid robotic linear motion on spatial moves:** Reserve `linear` for continuous spinners, progress sweeps, and simple opacity fades. For entrances, slides, and pops, use asymmetric cubic-bezier curves (`[0.16, 1, 0.3, 1]` fast-out / slow-in entrances; `[0.7, 0, 0.84, 0]` exits) or tuned `spring` physics (`stiffness` / `damping`).
- **Stagger without freezing incoming layers:** For short sequences, stagger elements by `30–80` ms. For multi-tier UI cards or title lockups, prefer starting tiers together (`delay: 0`) from progressive offsets and cascading their `ms` end durations (`500` → `580` → `680` → `820` ms), with smooth cubic-bezier easing for text chrome and a spring settle for the focal mark.
- **Anticipation & micro-snaps:** For brisk accents under `400` ms, a single negative-`y1` curve such as `[0.55, -0.45, 0.2, 1.0]` gives crisp snap without extra keyframes. For slower hero moves, add subtle overshoot or settle so stops feel physical rather than abrupt.
- **Hierarchy & clean settled states:** Give kickers, labels, and secondary marks lighter visual weight and faster arrival than the hero headline or primary figure. Wrap rising or sliding text reveals in `<clipPath>` so hidden glyphs never peek outside their slot before entering. Size highlight bars and pill rects proportionally to the default text length rather than stretching across the full `viewBox`. Balance `hold` against entrance duration (`600–900` ms hold for a `700–1100` ms entrance) so the motion fills a healthy share of a looping preview rather than sitting mostly static. Land every settled element cleanly on `0` or `1` opacity (no residual washed-out translucency), and confirm the final frame reads crisply as a static picture for reduced-motion users.
- **Transparent-canvas contrast & breathing room:** Vector effects render on transparent canvases (often over light or white pages unless the SVG draws an opaque background rect). Never default text sitting on the bare canvas (such as a kicker or subtitle above a highlight bar) to `#FFFFFF` or very light tints—use a high-contrast dark ink such as `#0f172a` or `#334155` that reads cleanly on light backgrounds and over bright or pastel accent bars, or give bare canvas text and inverse bar text separate legible colours. Keep generous safe margins inside the `viewBox` and crisp `stroke-linecap: round` / `stroke-linejoin: round` caps on `draw`-animated paths.

## Not allowed

No `<script>`, event handlers, `<foreignObject>`, links outside the file (only `#id` and `data:image/` URLs), and no `<animate>`, `<animateTransform>`, `<animateMotion>` or `<set>` in the markup: changes go in `animate`. `svgMotionIssues(motion)` (from `@pixerate/flair/vector`) lists every problem as a sentence; `flair controls` prints them.

## Using it

```ts
import { mountEffect } from "@pixerate/flair/embed";
import { renderVectorEffect, vectorControls, type VectorEffect } from "@pixerate/flair/catalog";
import { SvgPlayer, svgAnimatedMarkup, svgMotionIssues } from "@pixerate/flair/vector";

const headline: VectorEffect = {
  id: "my-headline",
  name: "Underlined headline",
  kind: "vector",
  category: "text",
  description: "A title rising in over an underline that sweeps out under it.",
  tags: ["title", "text"],
  motion, // the SvgMotion above
  hold: 1200, // ms on the last frame before it loops
  presets: [{ name: "Big red", values: { ink: "#dc2626", size: 64 } }],
};

vectorControls(headline.motion); // [{ name: "title", type: "text", … }, { name: "ink", … }, { name: "size", … }]
const filled = renderVectorEffect(headline, { title: "Launch day" });
console.assert(svgMotionIssues(filled).length === 0);

mountEffect(el, headline, { subject: { text: "Launch day" } }); // the text subject fills the text control
new SvgPlayer(el2, filled, { hold: headline.hold });           // or play it yourself
const file = svgAnimatedMarkup(filled, { hold: headline.hold }); // a self-playing .svg, no script
```

Every field but `presets`, `hold` and `trigger` is required; `category` is one of `EFFECT_CATEGORIES` (from `@pixerate/flair/catalog`; the full list is in the skill's rules). Keep the motion in a `.json` (or `.svg`) file to check it with `flair controls`, and import it into app code (`import motion from "./headline.json"` with `resolveJsonModule`) or inline it.

In React, `<FlairEffect effect={headline} values={{ title: "Launch day" }} />` (from `@pixerate/flair/react`).

Interactive pictures set `trigger` on the definition (`"hover"`, `"press"`, `"click"` or `"scroll"`) and pass it to the player: `new SvgPlayer(el, filled, { trigger: headline.trigger })`.

## Check it

```bash
npx flair controls headline.json   # or headline.svg: the declared controls, then anything to fix (exits 1 until it is clean)
```

Then look at it: write `svgAnimatedMarkup(filled)` to a `.svg` file and open it in a browser, or mount it in the app.
