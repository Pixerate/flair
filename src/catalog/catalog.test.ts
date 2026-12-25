import { describe, expect, it } from "vitest";
import { checkControlValue, parseControls } from "../shader/controls.js";
import { svgFrame, svgMotionIssues } from "../vector/motion.js";
import { svgFrameMarkup, svgInlineLayout } from "../vector/static.js";
import { svgAnimatedMarkup } from "../vector/animated.js";
import { svgDuration } from "../vector/svg.js";
import { subjectValues } from "../embed/mount.js";
import type { EffectCategory, ShaderEffect, VectorEffect } from "./types.js";
import { CREDIT_SLOTS, parseCredits } from "./cinematic.js";
import { parseTerminalLines, TERMINAL_LINES } from "./crt.js";
import { EMERGENCY_MAX_RATE } from "./shaders/emergency.js";
import { detailPanel, insightCards, tokenizeCodeLine, wrapText } from "./ui.js";
import {
  EFFECT_CATEGORIES,
  EFFECT_CATEGORY_GROUPS,
  categoryGroup,
  drawsAlpha,
  EFFECTS,
  effectControls,
  effectDefaults,
  findEffects,
  getEffect,
  renderVectorEffect,
  SAMPLE_IMAGES,
  SHADER_EFFECTS,
  SPECTRUM,
  textImage,
  vectorControlIssues,
  vectorControls,
  VIDEO_USES,
  effectInputs,
  isSinglePictureEffect,
  isMotionEffect,
  nonImageEffectControls,
  sanitizeEffectValues,
  canOutputAnimatedSvg,
  canOutputImage,
  canOutputVector,
  canOutputVideo,
  isAudioReactiveEffect,
  isTransitionEffect,
  isHumanReadableControl,
  getPromptVariables,
  getEffectReferenceSvg,
  effectTags,
  normaliseTag,
  TAG_FORMAT,
} from "./index.js";

describe("catalog", () => {
  it("has unique kebab-case ids in known categories", () => {
    const ids = EFFECTS.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const effect of EFFECTS) {
      expect(effect.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(EFFECT_CATEGORIES).toContain(effect.category);
      expect(effect.description.length).toBeGreaterThan(10);
      expect(effect.tags.length).toBeGreaterThan(0);
    }
    expect(EFFECTS.length).toBeGreaterThanOrEqual(50);
  });

  it("covers every category", () => {
    for (const category of EFFECT_CATEGORIES) expect(findEffects({ category }).length).toBeGreaterThan(0);
  });

  it.each(SHADER_EFFECTS.map((e) => [e.id, e] as const))("shader %s declares mainImage and controls", (_, effect) => {
    const controls = parseControls(effect.source);
    const isInstanced = controls.some((c) => c.type === "instances");
    if (isInstanced) {
      expect(effect.source).toMatch(/void mainVertex\(out FlairVertex v, in int instanceId, in vec2 quadUv\)/);
      expect(effect.source).toMatch(/void mainSprite\(out vec4 fragColor, in FlairFragment frag\)/);
    } else {
      expect(effect.source).toMatch(/void mainImage\(out vec4 fragColor, in vec2 fragCoord\)/);
    }
    expect(controls.length).toBeGreaterThan(0);
    // Every uniform the source declares is a control (the built-ins come from the wrapper).
    const uniforms = [...effect.source.matchAll(/^\s*uniform\s+\w+\s+(\w+)\s*;/gm)].map((m) => m[1]);
    expect(controls.filter((c) => c.type !== "instances").map((c) => c.name).sort()).toEqual(uniforms.sort());
    for (const c of controls) expect(c.label).not.toBe("");
  });

  it.each(EFFECTS.filter((e) => e.presets).map((e) => [e.id, e] as const))("presets of %s are valid values", (_, effect) => {
    const controls = effectControls(effect);
    for (const preset of effect.presets!) {
      for (const [name, value] of Object.entries(preset.values)) {
        const control = controls.find((c) => c.name === name);
        expect(control, `${effect.id}/${preset.name}: ${name}`).toBeDefined();
        expect(checkControlValue(control!, value).ok, `${effect.id}/${preset.name}: ${name}`).toBe(true);
      }
    }
  });

  it.each(EFFECTS.filter((e) => e.kind === "vector").map((e) => [e.id, e] as const))(
    "vector %s renders with no issues or leftover placeholders",
    (_, effect) => {
      if (effect.kind !== "vector") return;
      const motion = renderVectorEffect(effect, effectDefaults(effect));
      expect(svgMotionIssues(motion)).toEqual([]);
      expect(JSON.stringify(motion)).not.toMatch(/\{\{/);
    },
  );

  it.each(EFFECTS.filter((e) => e.kind === "vector").map((e) => [e.id, e] as const))(
    "vector %s declares its controls in its picture",
    (_, effect) => {
      if (effect.kind !== "vector") return;
      // A montage's item list (JSON, which a {{…}} declaration cannot hold) is the one control that may be listed.
      expect(effect.controls?.filter((c) => c.name !== effect.items?.list) ?? []).toEqual([]);
      expect(vectorControlIssues(effect.motion)).toEqual([]);
      expect(vectorControls(effect.motion).length).toBeGreaterThan(0);
    },
  );

  it("reads vector controls from {{name: type …}} placeholders", () => {
    const controls = vectorControls({
      svg: `<svg viewBox="0 0 10 10"><!-- {{size: float min=1 max=9 default=4 step=0.5 label='Size'}} --><text fill="{{ink: color default=#FF0000}}">{{title: text default='Hello there' label="Title"}}</text><rect width="{{size}}"/></svg>`,
      animate: [{ id: "x", attrs: { opacity: [0, "{{on: bool default=true}}"] } }],
    });
    expect(controls.map((c) => [c.name, c.type, c.default])).toEqual([
      ["size", "float", 4],
      ["ink", "vec3", [1, 0, 0]],
      ["title", "text", "Hello there"],
      ["on", "bool", true],
    ]);
    expect(controls[0]).toMatchObject({ min: 1, max: 9, step: 0.5, label: "Size" });
    expect(controls[1]!.color).toBe(true);
    expect(controls[2]!.label).toBe("Title");
    expect(vectorControlIssues({ svg: `<svg>{{a: vec5}}{{b: float}}{{b: float default=2}}</svg>` })).toEqual([
      "{{a: vec5}}: a control's type is one of float, int, bool, color, text",
      '"b" is declared twice; declare it once and write {{b}} everywhere else',
    ]);
  });

  it("fills text safely, drops comments and keeps whole placeholders typed", () => {
    const motion = renderVectorEffect(
      {
        motion: {
          svg: `<svg viewBox="0 0 10 10"><!-- {{n: float default=3}} --><text>{{t: text default=hi}}</text><g data-t="{{t}}"/></svg>`,
          animate: [{ id: "x", attrs: { r: [0, "{{n}}"], d: ["M0 0", "M{{n}} 0"] } }],
        },
      },
      { t: `Fish & "chips" <b>--` },
    );
    expect(motion.svg).toBe(`<svg viewBox="0 0 10 10"><text>Fish &amp; &quot;chips&quot; &lt;b&gt;--</text><g data-t="Fish &amp; &quot;chips&quot; &lt;b&gt;--"/></svg>`);
    expect(motion.animate![0]!.attrs!.r).toEqual([0, 3]);
    expect(motion.animate![0]!.attrs!.d).toEqual(["M0 0", "M3 0"]);
  });

  it("still takes controls listed outside the picture", () => {
    const effect = { motion: { svg: `<svg viewBox="0 0 1 1" fill="{{c}}"/>` }, controls: [{ name: "c", type: "vec3" as const, color: true, default: [0, 0, 1] }] };
    expect(renderVectorEffect(effect).svg).toContain('fill="#0000ff"');
    expect(renderVectorEffect(effect, { c: "#00ff00" }).svg).toContain('fill="#00ff00"');
  });

  it("drip text writes any word, with its drips under it", () => {
    const drip = getEffect("drip-text")!;
    if (drip.kind !== "vector") throw new Error("vector expected");
    expect(effectControls(drip).find((c) => c.name === "word")).toMatchObject({ type: "text", default: "SLOP" });
    const short = renderVectorEffect(drip, { word: "OK" }).svg;
    const long = renderVectorEffect(drip, { word: "UNSTOPPABLE" }).svg;
    expect(short).toContain(">OK</text>");
    expect(short).toContain('textLength="154"');
    // A long word keeps its letters' shapes: drawn at its own width and scaled down to fit the stage.
    expect(long).toContain('textLength="847"');
    expect(long).toContain('scale(0.449) translate(-200 -100)"><g id="word"');
    expect(svgMotionIssues(renderVectorEffect(drip, { word: "Slop & Co" }))).toEqual([]);
  });

  it("drip text repeats its drips along a long word", () => {
    const drip = getEffect("drip-text") as VectorEffect;
    const drips = (word: string) => (renderVectorEffect(drip, { word, inline: true }).svg.match(/<circle id="fc\d+"/g) ?? []).length;
    const shown = (word: string) => (renderVectorEffect(drip, { word, inline: true }).svg.match(/<g display="inline"><rect id="fr/g) ?? []).length;
    expect(drips("SLOP")).toBe(56);
    expect(shown("SLOP")).toBe(7);
    expect(shown("PRODUCT ONBOARDING")).toBeGreaterThanOrEqual(28);
    const inline = renderVectorEffect(drip, { word: "PRODUCT ONBOARDING", inline: true }).svg;
    // Inline, the picture widens with the word rather than squeezing it.
    expect(inline).toMatch(/viewBox="-[\d.]+ 45 (\d+) 75"/);
    expect(Number(/viewBox="[^ ]+ 45 (\d+) 75"/.exec(inline)![1])).toBeGreaterThan(1000);
    expect(inline).toContain('scale(1) translate(-200 -100)');
  });

  it("drip text takes a font and sits inline on the baseline", () => {
    const drip = getEffect("drip-text")!;
    if (drip.kind !== "vector") throw new Error("vector expected");
    const block = renderVectorEffect(drip).svg;
    expect(block).toContain('viewBox="0 0 400 200" overflow="hidden"');
    expect(block).toContain(`font-family="Arial Black, Impact, system-ui, sans-serif"`);
    expect(block).toContain('font-weight="900"');
    const inline = renderVectorEffect(drip, { word: "SLOP", inline: true, font: "inherit", weight: 400 }).svg;
    // The word's capitals only: cap height (y 45) down to its baseline (y 120).
    expect(inline).toContain('viewBox="46 45 308 75" overflow="visible"');
    expect(inline).toContain('font-family="inherit"');
    expect(inline).toContain('font-weight="400"');
    expect(renderVectorEffect(drip, { font: `'Rubik Wet Paint', cursive` }).svg).toContain(`font-family="&#39;Rubik Wet Paint&#39;, cursive"`);
  });

  it("fills vector controls: colours as hex, numbers as numbers, derived values too", () => {
    const ring = getEffect("progress-ring")!;
    if (ring.kind !== "vector") throw new Error("vector expected");
    const motion = renderVectorEffect(ring, { value: 50, accent: [1, 0, 0] });
    expect(motion.svg).toContain('stroke="#ff0000"');
    expect(motion.animate!.find((a) => a.id === "label")!.count).toEqual([0, 50]);
    expect(motion.animate!.find((a) => a.id === "ring")!.draw).toEqual([0, 0.5]);
  });

  it("finds effects by words, kind and tags", () => {
    expect(findEffects({ text: "aurora" }).map((e) => e.id)).toEqual(["aurora", "northern-lights", "aurora-curtain"]);
    expect(findEffects({ kind: "vector" }).every((e) => e.kind === "vector")).toBe(true);
    expect(findEffects({ tags: ["loader"] }).length).toBeGreaterThan(2);
    expect(findEffects({ text: "no such thing anywhere" })).toEqual([]);
  });

  it("writes tags one way: kebab-case, each once, and never both a word and its plural", () => {
    for (const effect of EFFECTS) {
      for (const tag of effect.tags) expect(tag, effect.id).toMatch(TAG_FORMAT);
      expect(new Set(effect.tags).size, `${effect.id} repeats a tag`).toBe(effect.tags.length);
    }
    // Different words that only look like a plural.
    const apart = new Set(["new"]);
    const tags = new Set(effectTags().map((t) => t.tag));
    for (const tag of tags) if (!apart.has(tag)) expect(tags.has(`${tag}s`), `"${tag}" and "${tag}s" are both tags; use one`).toBe(false);
  });

  it("lists tags with how many effects carry them, the most used first", () => {
    const all = effectTags();
    expect(all.reduce((n, t) => n + t.count, 0)).toBe(EFFECTS.reduce((n, e) => n + e.tags.length, 0));
    for (let i = 1; i < all.length; i++) expect(all[i - 1]!.count).toBeGreaterThanOrEqual(all[i]!.count);
    const fire = effectTags({ category: "fire" });
    expect(fire.find((t) => t.tag === "fire")!.count).toBe(findEffects({ category: "fire", tags: ["fire"] }).length);
    for (const { tag, count } of fire) expect(findEffects({ category: "fire", tags: [tag] }).length).toBe(count);
  });

  it("finds tags in any case, with spaces for hyphens", () => {
    expect(normaliseTag(" Game Boy ")).toBe("game-boy");
    expect(findEffects({ tags: ["Game Boy"] }).map((e) => e.id)).toEqual(findEffects({ tags: ["game-boy"] }).map((e) => e.id));
    expect(findEffects({ tags: ["game-boy"] }).length).toBeGreaterThan(0);
  });

  it("says how every shader with an image control suits video, and only those", () => {
    for (const effect of EFFECTS) {
      if (effect.kind !== "shader") continue;
      const images = parseControls(effect.source).some((c) => c.type === "sampler2D");
      if (images) expect(VIDEO_USES, `${effect.id} needs a video use`).toContain(effect.video);
      else expect(effect.video, `${effect.id} takes no image, so no video`).toBeUndefined();
    }
    expect(getEffect("crt")).toMatchObject({ video: "filter" });
    expect(getEffect("transition-wipe")).toMatchObject({ video: "transition" });
    expect(getEffect("magnifier")).toMatchObject({ video: "interactive" });
    expect(getEffect("time-echo")).toMatchObject({ video: "stills" });
    expect(getEffect("shader-text")).toMatchObject({ video: "none" });
  });

  it("finds effects by how they suit video", () => {
    const filters = findEffects({ video: ["filter"] });
    expect(filters.length).toBeGreaterThan(15);
    expect(filters.every((e) => e.kind === "shader" && e.video === "filter")).toBe(true);
    const clips = findEffects({ video: ["filter", "transition"] }).map((e) => e.id);
    expect(clips).toContain("transition-luma");
    expect(clips).not.toContain("aurora");
  });

  it("merges defaults, presets and values", () => {
    const aurora = getEffect("aurora")!;
    const values = effectDefaults(aurora, { preset: "Ember", values: { uSpeed: 2 } });
    expect(values.uSpeed).toBe(2);
    expect(values.uGlowA).toEqual([1, 0.45, 0.1]);
    expect(values.uHeight).toBe(0.55);
  });

  it("gives image effects sample pictures", () => {
    expect(effectDefaults(getEffect("transition-wipe")!).uTo).toBe(SAMPLE_IMAGES.city);
    expect(effectDefaults(getEffect("image-glitch")!).uImage).toBe(SAMPLE_IMAGES.landscape);
    expect(SAMPLE_IMAGES.landscape).toMatch(/^data:image\/svg\+xml;base64,/);
  });

  // Effects that show a picture lay it over a backdrop, so transparent images (Lucide icons:
  // black strokes on clear) are not black on black, and pass its alpha on for overlays.
  const PICTURE_EFFECTS = SHADER_EFFECTS.filter((e) => /\b(picture|pictureRGBA|flair_transition|magicSubject)\(/.test(e.source));
  // These draw a whole opaque device, ticket or scene around the picture, so they stay opaque.
  const OPAQUE = new Set(["gameboy-screen", "scratch-card", "polaroid-develop", "cover-flow", "tarot-reveal", "cinema-projector", "crt-television"]);

  it.each(PICTURE_EFFECTS.map((e) => [e.id, e] as const))("%s lays its image over a backdrop and keeps its alpha", (_, effect) => {
    expect(effectDefaults(effect)).toMatchObject({ uBackdrop: [1, 1, 1], uBackdropAlpha: 1 });
    expect(effect.source).toContain("vec4 overBackdrop(vec4 s)");
    const main = effect.source.slice(effect.source.indexOf("void mainImage"));
    if (OPAQUE.has(effect.id)) return;
    expect(main, "no opaque output: the picture's alpha goes to fragColor").not.toMatch(/fragColor\s*=\s*vec4\([^;]*,\s*1\.0\);/);
    expect(main).not.toMatch(/\btexture\(/);
  });

  it("covers the image and transition effects, and samples a Lucide-style icon", () => {
    expect(PICTURE_EFFECTS.length).toBeGreaterThanOrEqual(50);
    for (const id of ["image-duotone", "transition-wipe", "transition-push", "transition-dip", "feature-morph", "time-echo", "hover-swap"]) {
      expect(PICTURE_EFFECTS.map((e) => e.id)).toContain(id);
    }
    const icon = atob(SAMPLE_IMAGES.icon.split(",")[1]!);
    expect(icon).toContain('stroke="currentColor"');
    expect(icon).toContain('fill="none"');
  });

  it("draws the generators with a background opacity as overlays, with their background a preset away", () => {
    for (const id of ["sparkles", "bokeh", "circular-spectrum", "bass-pulse", "vinyl", "gemstone", "chrome-text", "floor-reflection"]) {
      const effect = getEffect(id)!;
      expect(effect, id).toMatchObject({ transparent: true });
      expect(effect.tags, id).toContain("overlay");
      expect(effectDefaults(effect).uBackgroundAlpha, id).toBe(0);
      expect(effect.presets?.some((p) => p.values.uBackgroundAlpha === 1), id).toBe(true);
    }
  });

  it("exposes background alpha and sparsity controls on sparkles and bokeh", () => {
    const sparkles = getEffect("sparkles")!;
    const bokeh = getEffect("bokeh")!;
    expect(effectDefaults(sparkles)).toMatchObject({ uBackgroundAlpha: 0, uChance: 1 });
    expect(effectDefaults(bokeh)).toMatchObject({ uBackgroundAlpha: 0 });
  });

  it("draws any text as a white-on-clear SVG image", () => {
    const url = textImage(`Café <&> 日本 🎉 'quoted'`);
    expect(url).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
    expect(url).not.toMatch(/[\s'"()]/);
    const svg = decodeURIComponent(url.slice(url.indexOf(",") + 1));
    expect(svg).toContain(`>Café &lt;&amp;&gt; 日本 🎉 &#39;quoted&#39;</text>`);
    expect(svg).toContain('viewBox="0 0 1024 256"');
    expect(svg).toContain('fill="#fff"');
    // Longer text is set smaller, so it still fits.
    const size = (u: string) => Number(/font-size="([\d.]+)"/.exec(decodeURIComponent(u))![1]);
    expect(size(textImage("A LONGER TITLE HERE"))).toBeLessThan(size(textImage("HI")));
    expect(decodeURIComponent(textImage("x", { font: "Georgia", weight: 400, size: 80 }))).toMatch(/font-family="Georgia" font-weight="400" font-size="80"/);
    expect(effectDefaults(getEffect("shader-text")!).uText).toBe(textImage("FLAIR"));
  });

  it.each(findEffects({ category: "text", kind: "vector" }).map((e) => [e.id, e] as const))(
    "text effect %s fits short, long and unusual text",
    (_, effect) => {
      if (effect.kind !== "vector") return;
      const text = effectControls(effect).find((c) => c.type === "text")!;
      for (const word of ["A", "Supercalifragilistic & <co>", "Café 日本 🎉"]) {
        const motion = renderVectorEffect(effect, { [text.name]: word });
        expect(svgMotionIssues(motion)).toEqual([]);
        expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
      }
    },
  );

  it("every text effect takes a font and weight, and sits inline on the baseline", () => {
    const texts = findEffects({ kind: "vector", category: "text" }) as VectorEffect[];
    expect(texts.length).toBeGreaterThan(10);
    for (const effect of texts) {
      expect(effectControls(effect).map((c) => c.name), effect.id).toEqual(expect.arrayContaining(["font", "weight", "inline"]));
      const block = renderVectorEffect(effect).svg;
      expect(block, effect.id).toMatch(/^<svg viewBox="0 0 400 200" overflow="hidden"/);
      const inline = renderVectorEffect(effect, { inline: true, font: "inherit", weight: 300 });
      expect(inline.svg, effect.id).toMatch(/^<svg viewBox="[\d.-]+ [\d.-]+ [\d.]+ [\d.]+" overflow="visible"/);
      expect(inline.svg, effect.id).not.toContain('viewBox="0 0 400 200"');
      // Every word takes the font, and no backdrop covers the line.
      expect(inline.svg.match(/font-family="([^"]*)"/g)!.every((f) => f === 'font-family="inherit"'), effect.id).toBe(true);
      expect(inline.svg, effect.id).toContain('font-weight="300"');
      expect(inline.svg, effect.id).not.toMatch(/<rect width="400" height="200"[^>]*opacity="1"/);
      expect(svgMotionIssues(inline), effect.id).toEqual([]);
    }
  });

  it("text effects keep long text full size inline, and say how far they spill", () => {
    const long = "The quick brown fox jumps over";
    for (const effect of findEffects({ kind: "vector", category: "text" }) as VectorEffect[]) {
      // Text on a path is framed by its path, not its words: long text runs along it instead.
      if (effect.motion.svg.includes("<textPath")) continue;
      const values = { text: long, word: long, prefix: long, inline: true };
      const block = svgInlineLayout(renderVectorEffect(effect, { ...values, inline: false }).svg)!;
      const inline = svgInlineLayout(renderVectorEffect(effect, values).svg)!;
      // Inline, the picture widens rather than the text shrinking to the stage.
      expect(inline.aspectRatio, effect.id).toBeGreaterThan(400 / (200 * 0.72) + 1);
      expect(block.viewBox, effect.id).toEqual([0, 0, 400, 200]);
      expect(inline.overhang.bottom, effect.id).toBeGreaterThan(0);
    }
  });

  it("colours take CSS colours and currentColor, through effectDefaults too", () => {
    const drip = getEffect("drip-text") as VectorEffect;
    expect(effectDefaults(drip, { values: { fill: "#000", outline: "rgb(255 255 255)" } })).toMatchObject({ fill: [0, 0, 0], outline: [1, 1, 1] });
    expect(renderVectorEffect(drip, effectDefaults(drip, { values: { fill: "hsl(0 100% 50%)" } })).svg).toContain('fill="#ff0000"');
    for (const effect of findEffects({ kind: "vector", category: "text" }) as VectorEffect[]) {
      const colours = effectControls(effect).filter((c) => c.color);
      const values = effectDefaults(effect, { values: Object.fromEntries(colours.map((c) => [c.name, "currentColor"])) });
      expect(colours.every((c) => values[c.name] === "currentColor"), effect.id).toBe(true);
      const motion = renderVectorEffect(effect, values);
      expect(motion.svg, effect.id).toContain('"currentColor"');
      expect(motion.svg, effect.id).not.toMatch(/#[0-9a-f]{6}"/i);
      expect(svgMotionIssues(motion), effect.id).toEqual([]);
    }
    // Shaders take no currentColor: it falls back to the default.
    const aurora = getEffect("aurora")!;
    const colour = effectControls(aurora).find((c) => c.color)!;
    expect(effectDefaults(aurora, { values: { [colour.name]: "currentColor" } })[colour.name]).toEqual(colour.default);
  });

  it("typewriter writes its text with a caret, kinetic stagger one letter per slot", () => {
    const typed = renderVectorEffect(getEffect("typewriter") as never, { text: "Hi there" });
    expect(typed.animate![0]).toMatchObject({ id: "typed", write: "Hi there", caret: "▌", ms: 720 });
    const kinetic = renderVectorEffect(getEffect("kinetic-stagger") as never, { text: "Go!" }).svg;
    expect(kinetic).toMatch(/id="l0"[^>]*>G</);
    expect(kinetic).toMatch(/id="l2"[^>]*>!</);
    expect(kinetic).toMatch(/id="l3"[^>]*><\/text>/);
  });

  it("caption effects put one word per slot, leave the rest empty and stagger the words", () => {
    const at = (svg: string, id: string) => Number(svg.match(new RegExp(`id="${id}"[^>]*?translate\\((-?[\\d.]+)`))![1]);
    const bounce = renderVectorEffect(getEffect("caption-word-bounce") as never, { text: "  one two   three ", stagger: 100 });
    expect(bounce.svg).toMatch(/id="bw0"[^>]*>one</);
    expect(bounce.svg).toMatch(/id="bw2"[^>]*>three</);
    expect(bounce.svg).toMatch(/id="bw3"[^>]*><\/text>/);
    expect(at(bounce.svg, "bw0")).toBeLessThan(at(bounce.svg, "bw1"));
    expect(at(bounce.svg, "bw1")).toBeLessThan(at(bounce.svg, "bw2"));
    const rises = bounce.animate!.filter((a) => a.ms === 260);
    expect(rises.slice(0, 4).map((a) => a.delay)).toEqual([0, 100, 200, 0]);
    expect(bounce.animate!.find((a) => a.id === "bw0" && a.ms === 260)!.attrs!.transform![1]).toContain("scale(1.15)");
    // Thirteen words: the twelfth is the last that shows.
    const many = renderVectorEffect(getEffect("caption-pop") as never, { text: Array.from({ length: 13 }, (_, i) => `w${i}`).join(" ") }).svg;
    expect(many).toMatch(/id="pw11"[^>]*>w11</);
    expect(many).not.toContain(">w12<");

    const karaoke = renderVectorEffect(getEffect("caption-karaoke") as never, { text: "sing it loud", pace: 300 });
    const wipes = karaoke.animate!.filter((a) => /^kc\d+$/.test(a.id!));
    expect(wipes).toHaveLength(12);
    expect(wipes.slice(0, 3).map((a) => [a.delay, a.ms])).toEqual([[400, 300], [700, 300], [1000, 300]]);
    expect(wipes[0]!.attrs!.width![1]).toBeGreaterThan(0);
    expect(wipes[3]!.attrs!.width![1]).toBe(0);
    expect(karaoke.svg).toContain('clip-path="url(#kclip1)"');
    expect(karaoke.svg).toContain('fill="#facc15"');

    // Pop: alternating tilts, and each word lit until the next one lands.
    const pop = renderVectorEffect(getEffect("caption-pop") as never, { text: "a b c", pace: 200 });
    expect(pop.svg).toMatch(/id="pw0"[^>]*rotate\(-4\)/);
    expect(pop.svg).toMatch(/id="pw1"[^>]*rotate\(4\)/);
    const fills = pop.animate!.filter((a) => a.id === "pw1" && a.attrs!.fill);
    expect(fills.map((a) => a.delay)).toEqual([200, 400]);
  });

  it("caption effects wrap a long caption onto two lines, but never inline", () => {
    const text = "this caption is long enough that it wraps";
    const effect = getEffect("caption-pop") as VectorEffect;
    const ys = (svg: string) => new Set([...svg.matchAll(/id="pw\d+"[^>]*?translate\([\d.-]+ ([\d.-]+)\)[^>]*>[^<]/g)].map((m) => m[1]));
    expect(ys(renderVectorEffect(effect, { text }).svg).size).toBe(2);
    expect(ys(renderVectorEffect(effect, { text, inline: true }).svg).size).toBe(1);
    expect(ys(renderVectorEffect(effect, { text: "short one" }).svg).size).toBe(1);
  });

  it("split-flap starts blank for a single message, flips top then bottom flaps, and settles on text", () => {
    const effect = getEffect("split-flap") as VectorEffect;
    const motion = renderVectorEffect(effect, { text: "HI", columns: 4, charset: 0, order: 0, speed: 10 });
    expect(svgMotionIssues(motion)).toEqual([]);

    // 1 row of 4 columns: short text "HI" is centred in columns 1 and 2 (" HI ").
    const at0 = svgFrame(motion.animate!, [], 0);
    expect([0, 1, 2, 3].map((i) => at0.get(`splitFlapFace${i}`)!.text)).toEqual([" ", " ", " ", " "]);
    expect([0, 1, 2, 3].map((i) => at0.get(`splitFlapCur${i}`)!.text)).toEqual([" ", " ", " ", " "]);
    expect(at0.get("splitFlapTop1")!.attrs.transform).toBe("scale(1 1)");
    expect(at0.get("splitFlapBot1")!.attrs.transform).toBe("scale(1 0)");

    // Mid-way through a flip on cell 1: top flap scales down with shade, then bottom flap unfolds.
    const firstFlip = motion.animate!.find((a) => a.id === "splitFlapTop1" && a.attrs?.transform?.[1] === "scale(1 0)")!;
    const tStart = firstFlip.delay ?? 0;
    const midTop = svgFrame(motion.animate!, [], tStart + (firstFlip.ms ?? 0) / 2);
    expect(midTop.get("splitFlapTop1")!.attrs.transform).not.toBe("scale(1 1)");
    expect(Number(midTop.get("splitFlapShade1")!.attrs.opacity)).toBeGreaterThan(0);
    // The falling flap still shows the old card while the next one shows above the hinge.
    expect(midTop.get("splitFlapFace1")!.text).toBe(" ");
    expect(midTop.get("splitFlapNext1")!.text).not.toBe(" ");
    const midBot = svgFrame(motion.animate!, [], tStart + (firstFlip.ms ?? 0) * 1.5);
    expect(midBot.get("splitFlapFace1")!.text).toBe(midTop.get("splitFlapNext1")!.text);
    expect(midBot.get("splitFlapCur1")!.text).toBe(" ");

    const end = svgDuration(motion);
    const atEnd = svgFrame(motion.animate!, [], end);
    expect([0, 1, 2, 3].map((i) => atEnd.get(`splitFlapNext${i}`)!.text)).toEqual([" ", "H", "I", " "]);
    expect([0, 1, 2, 3].map((i) => atEnd.get(`splitFlapFace${i}`)!.text)).toEqual([" ", "H", "I", " "]);
    // Below the hinge the settled card shows: on the bottom flap if it is down, else printed on the card.
    expect([0, 1, 2, 3].map((i) => (atEnd.get(`splitFlapBot${i}`)!.attrs.transform === "scale(1 1)" ? atEnd.get(`splitFlapFace${i}`) : atEnd.get(`splitFlapCur${i}`))!.text)).toEqual([" ", "H", "I", " "]);
  });

  it("split-flap cycles through multiple messages seamlessly, wraps rows, and caps flips per cell", () => {
    const effect = getEffect("split-flap") as VectorEffect;
    const cycle = renderVectorEffect(effect, { text: "A1", text2: "B2", text3: "C3", columns: 4, charset: 1, order: 2 });
    expect(svgMotionIssues(cycle)).toEqual([]);

    const atStart = svgFrame(cycle.animate!, [], 0);
    const atEnd = svgFrame(cycle.animate!, [], svgDuration(cycle));
    expect([0, 1, 2, 3].map((i) => atStart.get(`splitFlapFace${i}`)!.text)).toEqual([" ", "A", "1", " "]);
    expect([0, 1, 2, 3].map((i) => atEnd.get(`splitFlapNext${i}`)!.text)).toEqual([" ", "A", "1", " "]);

    // Visits text2 ("B2") and text3 ("C3") in the middle of the loop.
    const textsAt = (ms: number) => [0, 1, 2, 3].map((i) => svgFrame(cycle.animate!, [], ms).get(`splitFlapNext${i}`)!.text).join("");
    const samples = Array.from({ length: 40 }, (_, k) => textsAt((svgDuration(cycle) * k) / 40));
    expect(samples).toContain(" B2 ");
    expect(samples).toContain(" C3 ");

    // Multi-row wrapping, digits charset + out-of-charset fallback.
    const wrapped = renderVectorEffect(effect, { text: "GATE 12B TOKYO 🎉", columns: 8, charset: 2, order: 1, speed: 20 });
    expect(svgMotionIssues(wrapped)).toEqual([]);
    const endWrapped = svgFrame(wrapped.animate!, [], svgDuration(wrapped));
    const settled = Array.from({ length: 16 }, (_, i) => endWrapped.get(`splitFlapNext${i}`)!.text).join("");
    expect(settled).toContain("GATE 12B");
    expect(settled).toContain("TOKYO 🎉");

    // Three messages far apart on the drum (A, Z, M): every card's scheduled flips stay within the budget.
    const far = renderVectorEffect(effect, { text: "AAAA", text2: "ZZZZ", text3: "MMMM", columns: 4, charset: 0 });
    for (let i = 0; i < 4; i++) {
      const flips = far.animate!.filter((a) => a.id === `splitFlapTop${i}` && a.attrs?.transform?.[1] === "scale(1 0)" && (a.ms ?? 0) > 0);
      expect(flips.length).toBeGreaterThan(3);
      expect(flips.length).toBeLessThanOrEqual(12);
    }
    const farEnd = svgFrame(far.animate!, [], svgDuration(far));
    expect([0, 1, 2, 3].map((i) => farEnd.get(`splitFlapNext${i}`)!.text).join("")).toBe("AAAA");
  });

  it("split-flap gives each grapheme one card and keeps cases it cannot upper-case in one card", () => {
    const effect = getEffect("split-flap") as VectorEffect;
    const settledCards = (text: string, inline = false) => {
      const motion = renderVectorEffect(effect, { text, columns: 4, charset: 1, inline });
      const end = svgFrame(motion.animate!, [], svgDuration(motion));
      return Array.from({ length: 48 }, (_, i) => end.get(`splitFlapNext${i}`)?.text).filter((t) => t !== undefined && t !== " " && t !== "");
    };
    expect(settledCards("👨‍👩‍👧")).toEqual(["👨‍👩‍👧"]);
    expect(settledCards("é")).toEqual(["É"]);
    expect(settledCards("🇬🇧")).toEqual(["🇬🇧"]);
    expect(settledCards("ß")).toEqual(["ß"]);
    expect(settledCards("é", true)).toEqual(["É"]);
    // Inline, a line break is a space: one row, both words.
    expect(settledCards("AB\nCD", true)).toEqual(["A", "B", "C", "D"]);
    const inline = renderVectorEffect(effect, { text: "AB\nCD", inline: true });
    expect(svgFrame(inline.animate!, [], svgDuration(inline)).get("splitFlapNext2")!.text).toBe(" ");
  });

  it("split-flap ends text that does not fit in an ellipsis card", () => {
    const effect = getEffect("split-flap") as VectorEffect;
    const cardsAt = (values: Record<string, string | number | boolean>, count: number) => {
      const motion = renderVectorEffect(effect, values);
      const end = svgFrame(motion.animate!, [], svgDuration(motion));
      return Array.from({ length: count }, (_, i) => end.get(`splitFlapNext${i}`)!.text);
    };
    // 12 columns hold 4 rows: the fifth row's words are cut, and the last card says so.
    const board = cardsAt({ text: "ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE TEN ELEVEN TWELVE", columns: 12, charset: 1 }, 48);
    expect(board.filter((c) => c === ".")).toHaveLength(1);
    expect(board.join("")).toContain("SEVEN EIGHT.");
    expect(cardsAt({ text: "ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE TEN ELEVEN TWELVE", columns: 12, charset: 0 }, 48)).toContain("…");
    // Inline, 48 cards: the 48th is the ellipsis.
    const inline = cardsAt({ text: "X".repeat(60), inline: true, charset: 0 }, 48);
    expect(inline.slice(0, 47).every((c) => c === "X")).toBe(true);
    expect(inline[47]).toBe("…");
    // Text that fits is not marked.
    expect(cardsAt({ text: "NOW BOARDING", charset: 1 }, 12).join("")).toBe("NOW BOARDING");
  });

  it("split-flap's inline overhang covers its cards", () => {
    const effect = getEffect("split-flap") as VectorEffect;
    for (const text of ["GATE 4", "W"]) {
      const motion = renderVectorEffect(effect, { text, inline: true });
      const svg = motion.svg;
      const [vx, vy, vw, vh] = /viewBox="([^"]+)"/.exec(svg)![1]!.split(" ").map(Number) as [number, number, number, number];
      const [top, right, bottom, left] = /data-overhang="([^"]+)"/.exec(svg)![1]!.split(" ").map(Number) as [number, number, number, number];
      const size = Number(/font-size="([^"]+)"/.exec(svg)![1]);
      const card = /<rect id="splitFlapCard" x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"[^>]*stroke-width="([^"]+)"/.exec(svg)!.slice(1).map(Number) as number[];
      const [cx0, cy0, cw, ch, sw] = card as [number, number, number, number, number];
      const cells = [...svg.matchAll(/display="inline" transform="translate\(([-\d.]+) ([-\d.]+)\)"/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
      expect(cells.length).toBe(Array.from(text).length);
      const eps = 0.11; // values are written to 0.1
      for (const [x, y] of cells) {
        expect(x + cx0 - sw / 2).toBeGreaterThanOrEqual(vx - left * size - eps);
        expect(x + cx0 + cw + sw / 2).toBeLessThanOrEqual(vx + vw + right * size + eps);
        expect(y + cy0 - sw / 2).toBeGreaterThanOrEqual(vy - top * size - eps);
        expect(y + cy0 + ch + sw / 2).toBeLessThanOrEqual(vy + vh + bottom * size + eps);
      }
      expect(top).toBeGreaterThan(0.3);
      expect(bottom).toBeGreaterThan(0.3);
    }
  });

  it("gives the image morphs two pictures and a progress control", () => {
    for (const id of ["feature-morph", "silhouette-morph", "transition-liquid-morph", "transition-displacement", "transition-luma", "transition-particle-swap", "transition-ink-bleed", "transition-whip-pan"]) {
      const effect = getEffect(id)!;
      expect(effect, id).toBeDefined();
      const names = effectControls(effect).map((c) => c.name);
      expect(names, id).toEqual(expect.arrayContaining(["uFrom", "uTo", "uAnimate", "uProgress"]));
      expect(effect.kind === "shader" && effect.loop, id).toBe(4);
    }
    expect(effectDefaults(getEffect("feature-morph")!)).toMatchObject({ uFrom: SAMPLE_IMAGES.portrait, uTo: SAMPLE_IMAGES.portrait2, uFromA: [0.461, 0.583] });
    expect(effectDefaults(getEffect("silhouette-morph")!, { preset: "Hello → World" }).uTo).toBe(textImage("WORLD"));
    for (const key of ["portrait2", "logo", "heart"] as const) expect(SAMPLE_IMAGES[key]).toMatch(/^data:image\/svg\+xml;base64,/);
  });
});

describe("morph effects", () => {
  const NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
  const skeleton = (d: unknown) => String(d).replace(NUMBER, "#");
  const render = (id: string, values: Record<string, unknown> = {}) => {
    const effect = getEffect(id)!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    return renderVectorEffect(effect, values as never);
  };
  /** Every `d` change blends: both ends have one structure. */
  const blends = (motion: ReturnType<typeof render>) => {
    for (const a of motion.animate ?? []) if (a.attrs?.d) expect(skeleton(a.attrs.d[0])).toBe(skeleton(a.attrs.d[1]));
  };

  it.each(findEffects({ category: "morph", kind: "vector" }).map((e) => [e.id] as const))("%s morphs shapes of one structure", (id) => {
    blends(render(id));
  });

  it("shape morph fits any paths to its picture and falls back on unreadable ones", () => {
    const motion = render("shape-morph", { from: "M0 0 H1000 V500 H0 Z M200 100 H400 V400 H200 Z", to: "m5 5 l1 0 l0 1z" });
    blends(motion);
    const numbers = String(motion.animate![0]!.attrs!.d[0]).match(NUMBER)!.map(Number);
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(11.9);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(88.1);
    const broken = render("shape-morph", { from: "not a path", to: "M0 0 X" });
    expect(svgMotionIssues(broken)).toEqual([]);
    expect(broken.animate![0]!.attrs!.d).toEqual(render("shape-morph").animate![0]!.attrs!.d);
  });

  it("icon toggle morphs every pair", () => {
    for (let pair = 0; pair <= 4; pair++) {
      const motion = render("icon-toggle", { pair });
      expect(svgMotionIssues(motion)).toEqual([]);
      blends(motion);
    }
  });

  it("word to icons types the word, collapses its letters and pops in the icons it is asked for", () => {
    const effect = getEffect("word-to-icons") as VectorEffect;
    const controls = new Set(effectControls(effect).map((c) => c.name));
    expect(Object.keys(effect.derived!(effectDefaults(effect) as never)).filter((k) => controls.has(k))).toEqual([]);
    for (const values of [{}, ...effect.presets!.map((p) => p.values), { word: "Café & <b>", chip: "" }, { word: "", count: 3 }, { word: "x".repeat(40), size: 260 }]) {
      const motion = render("word-to-icons", values);
      expect(svgMotionIssues(motion)).toEqual([]);
      expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
    }
    const motion = render("word-to-icons", { word: "Docs", count: 4 });
    const letters = [...motion.svg.matchAll(/id="wordToIconsL\d+"[^>]*><text[^>]*>([^<]*)</g)].map((m) => m[1]);
    expect(letters.slice(0, 5)).toEqual(["D", "o", "c", "s", ""]);
    const shown = [...motion.svg.matchAll(/opacity="([01])"><g id="wordToIconsI\d+"/g)].map((m) => m[1]);
    expect(shown).toEqual(["1", "1", "1", "1", "0", "0", "0"]);
    // Letters go one after another, then the icons pop in left to right, each settling after its pop, and all leave after the hold.
    const at = (id: string) => motion.animate!.filter((a) => a.id === id).map((a) => a.delay as number);
    const [, , collapse0] = at("wordToIconsL0");
    const [, , collapse1] = at("wordToIconsL1");
    const [pop0, settle0, out0] = at("wordToIconsI0");
    const [pop1] = at("wordToIconsI1");
    expect(collapse1).toBeGreaterThan(collapse0!);
    expect(pop1).toBeGreaterThan(pop0!);
    expect(settle0).toBeGreaterThan(pop0!);
    expect(out0! - settle0!).toBeGreaterThan(1500);
    expect(render("word-to-icons", { chip: "" }).svg).toMatch(/opacity="0"><g id="wordToIconsChip"/);
  });

  it("particle morph keeps one dot per element whatever the shapes", () => {
    for (const to of ["M0 0 H10 V10 H0 Z M20 0 H30 V10 H20 Z M40 0 H50 V10 H40 Z", "M0 0 L100 0", "nonsense"]) {
      const motion = render("particle-morph", { to });
      expect(svgMotionIssues(motion)).toEqual([]);
      expect(motion.svg.match(/<circle id="p\d+"/g)).toHaveLength(48);
      expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
    }
  });

  it("digit morph counts through at most a few numbers, up or down", () => {
    for (const [from, to] of [[12, 20], [9999, 0], [98, 103], [5, 5], [0, 7]]) {
      const motion = render("digit-morph", { from, to });
      expect(svgMotionIssues(motion)).toEqual([]);
      expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
      blends(motion);
    }
    // 98 → 103 shows a hundreds digit only from 100 on.
    const slot = render("digit-morph", { from: 98, to: 103 }).animate!.filter((a) => a.id === "s1");
    expect(slot.map((a) => a.attrs!.opacity)).toEqual([[0, 0], [0, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 0]]);
  });
});

describe("interaction effects", () => {
  const interactive = findEffects({ category: "interaction", kind: "shader" });

  it("include the pointer-driven shaders", () => {
    const ids = interactive.map((e) => e.id);
    for (const id of ["click-ripple", "click-burst", "cursor-glow", "hover-liquid", "hover-reveal", "magnifier", "holo-card", "card-flip", "press-charge", "hover-swap"])
      expect(ids).toContain(id);
  });

  it.each(interactive.map((e) => [e.id, e] as const))("%s reads the pointer built-ins and can turn its idle demo off", (_, effect) => {
    if (effect.kind !== "shader") return;
    expect(effect.tags).toContain("interactive");
    expect(effect.tags.some((t) => ["hover", "click", "press"].includes(t))).toBe(true);
    expect(effect.source).toMatch(/\biPointer\b|\biClicks\b/);
    expect(effect.source).not.toMatch(/uniform\s+vec4\s+(iPointer|iClicks)/);
    expect(effectControls(effect).find((c) => c.name === "uDemo")).toMatchObject({ type: "bool", default: true });
  });

  it("marks the overlays transparent", () => {
    for (const id of ["click-ripple", "click-burst", "cursor-glow", "holo-card", "card-flip", "press-charge"]) {
      const effect = getEffect(id)!;
      expect(effect.kind === "shader" && effect.transparent).toBe(true);
    }
  });
});

describe("interaction vector effects", () => {
  const effects = findEffects({ category: "interaction", kind: "vector" });
  const render = (effect: (typeof effects)[number], values: Record<string, unknown> = {}) => {
    if (effect.kind !== "vector") throw new Error("vector expected");
    return renderVectorEffect(effect, values as never);
  };
  const lastStep = (motion: ReturnType<typeof render>) => Math.max(0, ...(motion.animate ?? []).map((a) => a.step ?? 0));

  it("are all triggered and tagged for it", () => {
    expect(effects.length).toBeGreaterThanOrEqual(12);
    for (const effect of effects) {
      if (effect.kind !== "vector") continue;
      expect(effect.trigger, effect.id).toBeDefined();
      expect(effect.tags, effect.id).toEqual(expect.arrayContaining(["interactive", "ui", effect.trigger!]));
    }
  });

  it.each(effects.filter((e) => e.kind === "vector" && e.trigger === "click").map((e) => [e.id, e] as const))(
    "click effect %s changes on its steps and ends a round as it started",
    (_, effect) => {
      const motion = render(effect);
      const steps = lastStep(motion);
      expect(steps === 1 || steps === 2, `${effect.id} has ${steps} steps`).toBe(true);
      // Step 0 never plays: everything waits for a click.
      expect(motion.animate!.every((a) => (a.step ?? 0) >= 1)).toBe(true);
      const at = (clicks: number[], ms: number) => JSON.stringify([...svgFrame(motion.animate!, clicks, ms)].sort());
      const start = at([], 0);
      // A toggle is on after step 1; every round ends where it began.
      if (steps === 2) expect(at([0], 5000)).not.toBe(start);
      else expect(at([0], 400)).not.toBe(start);
      expect(at(steps === 2 ? [0, 5000] : [0], 10000)).toBe(start);
    },
  );

  it.each(effects.filter((e) => e.kind === "vector" && e.trigger !== "click").map((e) => [e.id, e] as const))(
    "hover or press effect %s plays from rest to a different end",
    (_, effect) => {
      const motion = render(effect);
      expect(lastStep(motion)).toBe(0);
      const frame = (ms: number) => JSON.stringify([...svgFrame(motion.animate!, [], ms)].sort());
      expect(frame(svgDuration(motion))).not.toBe(frame(0));
    },
  );

  it.each(effects.flatMap((e) => effectControls(e).filter((c) => c.type === "text").map((c) => [e.id, c.name, e] as const)))(
    "%s fits short, long and unusual %s",
    (_, name, effect) => {
      for (const word of ["A", "Supercalifragilistic & <co>", "Café 日本 🎉", ""]) {
        const motion = render(effect, { [name]: word });
        expect(svgMotionIssues(motion)).toEqual([]);
        expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
      }
    },
  );

  it("like button counts up from its start count and back", () => {
    const like = render(getEffect("like-button")!, { count: 99 });
    expect(like.animate!.filter((a) => a.count).map((a) => a.count)).toEqual([[99, 100], [100, 99]]);
  });

  it("menu toggle morphs bars and cross of one structure at any weight", () => {
    const skeleton = (d: unknown) => String(d).replace(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi, "#");
    for (const weight of [1, 2, 3.5]) {
      const d = render(getEffect("menu-toggle")!, { weight }).animate!.find((a) => a.id === "glyph")!.attrs!.d!;
      expect(skeleton(d[0])).toBe(skeleton(d[1]));
      expect(d[0]).not.toBe(d[1]);
    }
  });
});

describe("timewarp effects", () => {
  const timewarp = findEffects({ category: "timewarp" });

  it("include the echoes, rewinds, freezes and the clock", () => {
    const ids = timewarp.map((e) => e.id);
    for (const id of ["time-echo", "chrono-split", "time-slice", "rewind", "bullet-time", "time-tunnel", "speed-ramp", "stutter-freeze", "time-lapse-clock"])
      expect(ids).toContain(id);
    for (const effect of timewarp) expect(effect.tags).toContain("time");
  });

  it("shaders take an image and draw opaque", () => {
    for (const effect of timewarp) {
      if (effect.kind !== "shader") continue;
      expect(effect.transparent).toBeFalsy();
      expect(effectControls(effect).find((c) => c.name === "uImage")).toMatchObject({ type: "sampler2D" });
      expect(effect.source).not.toMatch(/uniform\s+vec4\s+(iPointer|iClicks)/);
    }
    const bullet = getEffect("bullet-time")!;
    expect(bullet.kind === "shader" && bullet.source).toMatch(/\biClicks\[0\]/);
  });

  it("time-lapse clock turns its hands whole turns and ends the sky where it began", () => {
    const effect = getEffect("time-lapse-clock")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    const motion = renderVectorEffect(effect, { day: "#112233" } as never);
    const turns = (id: string) => motion.animate!.filter((a) => a.id === id).map((a) => a.attrs!.transform);
    expect(turns("minute")).toEqual([["rotate(0 100 100)", "rotate(4320 100 100)"]]);
    expect(turns("hour")).toEqual([["rotate(0 100 100)", "rotate(360 100 100)"]]);
    const sky = motion.animate!.filter((a) => a.id === "sky").map((a) => a.attrs!.fill);
    expect(sky[0]![0]).toBe("#112233");
    expect(sky.at(-1)![1]).toBe("#112233");
    expect(motion.svg).toContain('fill="#112233"');
  });
});

describe("pyrotechnics", () => {
  const pyro = findEffects({ category: "pyrotechnics" });

  it("has the fireworks, sparks, explosions and smoke", () => {
    const ids = pyro.map((e) => e.id);
    for (const id of ["fireworks", "sparkler", "explosion", "spark-fountain", "roman-candle", "fuse-burn", "smoke-bomb", "light-show", "firework-burst"])
      expect(ids).toContain(id);
    for (const effect of pyro) expect(effect.tags).toContain("pyro");
  });

  it("draws the shaders as transparent overlays, all but the opaque light show", () => {
    for (const effect of pyro) {
      if (effect.kind !== "shader") continue;
      expect(effect.transparent ?? false, effect.id).toBe(effect.id !== "light-show");
    }
  });

  it("fires fireworks and explosions at clicks, and moves the sparkler with the pointer", () => {
    for (const id of ["fireworks", "explosion"]) {
      const effect = getEffect(id)!;
      expect(effect.kind === "shader" && effect.source, id).toMatch(/\biClicks\[/);
    }
    const sparkler = getEffect("sparkler")!;
    expect(sparkler.kind === "shader" && sparkler.source).toMatch(/\biPointer\b/);
  });
});

describe("melt effects", () => {
  const NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
  const skeleton = (d: unknown) => String(d).replace(NUMBER, "#");

  it("include drips, haze, wax, text, liquify, a clock, lava and vector melts", () => {
    const ids = findEffects({ category: "melt" }).map((e) => e.id);
    for (const id of ["drip-melt", "heat-haze", "wax-melt", "melting-text", "liquify", "dali-clock", "lava-flow", "ice-cube-melt", "candle"]) expect(ids).toContain(id);
    for (const effect of findEffects({ category: "melt" })) expect(effect.tags).toContain("melt");
  });

  it("loops the melt-and-reform shaders, with a still progress control", () => {
    for (const id of ["drip-melt", "wax-melt", "melting-text"]) {
      const effect = getEffect(id)!;
      expect(effect.kind === "shader" && effect.loop, id).toBe(8);
      expect(effectControls(effect).map((c) => c.name), id).toEqual(expect.arrayContaining(["uAnimate", "uProgress"]));
    }
    expect(effectDefaults(getEffect("melting-text")!).uText).toBe(textImage("MELT"));
    expect(effectDefaults(getEffect("wax-melt")!).uMask).toBe(textImage("WAX"));
    const text = getEffect("melting-text")!;
    expect(text.kind === "shader" && text.transparent).toBe(true);
    expect(effectDefaults(text).uBackgroundAlpha).toBe(0);
    // Liquify reads the pointer built-in without declaring it.
    const liquify = getEffect("liquify")!;
    expect(liquify.kind === "shader" && liquify.source).toMatch(/\biPointer\b/);
    expect(liquify.kind === "shader" && liquify.source).not.toMatch(/uniform\s+vec4\s+iPointer/);
  });

  it.each([["ice-cube-melt"], ["candle"]])("%s blends every change and ends where it starts", (id) => {
    const effect = getEffect(id)!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    for (const a of motion.animate ?? []) for (const [name, [from, to]] of Object.entries(a.attrs ?? {}))
        if (!String(from).startsWith("#")) expect(skeleton(from), `${id} ${a.id} ${name}`).toBe(skeleton(to));
    // Each attribute's last change returns it to its first value, so the loop is seamless.
    const first = new Map<string, unknown>();
    const last = new Map<string, unknown>();
    const timed = [...(motion.animate ?? [])].map((a, i) => ({ a, i })).sort((x, y) => (x.a.delay ?? 0) - (y.a.delay ?? 0) || x.i - y.i);
    for (const { a } of timed)
      for (const [name, [from, to]] of Object.entries(a.attrs ?? {})) {
        const key = `${a.id}.${name}`;
        if (!first.has(key)) first.set(key, from);
        last.set(key, to);
      }
    for (const [key, value] of first) expect(last.get(key), key).toEqual(value);
  });
});

describe("artist's media effects", () => {
  const MEDIA = ["image-pencil-sketch", "image-watercolor", "image-crosshatch", "image-charcoal", "sketch-reveal"];

  it("are video filters found by the medium's name", () => {
    for (const id of MEDIA) expect(getEffect(id), id).toMatchObject({ kind: "shader", category: "image", video: "filter" });
    for (const [words, id] of [
      ["pencil", "image-pencil-sketch"],
      ["watercolour", "image-watercolor"],
      ["watercolor", "image-watercolor"],
      ["stipple", "image-crosshatch"],
      ["woodcut", "image-crosshatch"],
      ["chalk", "image-charcoal"],
      ["crayon", "image-charcoal"],
      ["pastel", "image-charcoal"],
      ["sketch reveal", "sketch-reveal"],
    ] as const) {
      expect(findEffects({ text: words }).map((e) => e.id), words).toContain(id);
    }
  });

  it("pen and ink draws hatching, stippling or engraving, with a preset for each", () => {
    const pen = getEffect("image-crosshatch")!;
    expect(effectControls(pen).find((c) => c.name === "uStyle")).toMatchObject({ min: 0, max: 2, default: 0 });
    const styles = (pen.presets ?? []).map((p) => p.values.uStyle ?? 0);
    expect(new Set(styles)).toEqual(new Set([0, 1, 2]));
  });

  it("charcoal draws in colour for its crayon and pastel presets", () => {
    const charcoal = getEffect("image-charcoal")!;
    expect(effectDefaults(charcoal).uColour).toBe(0);
    for (const preset of ["Crayon", "Soft pastel"]) expect(effectDefaults(charcoal, { preset }).uColour, preset).toBe(1);
  });

  it("sketch reveal loops, with a still progress control", () => {
    const reveal = getEffect("sketch-reveal")!;
    expect(reveal.kind === "shader" && reveal.loop).toBe(6);
    expect(effectControls(reveal).map((c) => c.name)).toEqual(expect.arrayContaining(["uAnimate", "uProgress"]));
  });
});

describe("electric effects", () => {
  const electric = findEffects({ category: "electric" });

  it("has the lightning, arcs, plasma, sparks and icons", () => {
    const ids = electric.map((e) => e.id);
    for (const id of ["lightning", "tesla-arc", "plasma-ball", "electric-border", "electric-text", "jacobs-ladder", "short-circuit", "power-surge", "electric-field", "zap-icon", "power-button"])
      expect(ids).toContain(id);
    for (const effect of electric) expect(effect.tags).toContain("electric");
  });

  it("draws the overlays transparent and the rest opaque", () => {
    const overlays = ["lightning", "tesla-arc", "electric-border", "short-circuit"];
    for (const effect of electric) {
      if (effect.kind !== "shader") continue;
      expect(effect.transparent ?? false, effect.id).toBe(overlays.includes(effect.id));
    }
  });

  it("strikes at clicks and follows the pointer", () => {
    const lightning = getEffect("lightning")!;
    expect(lightning.kind === "shader" && lightning.source).toMatch(/\biClicks\[/);
    for (const id of ["tesla-arc", "plasma-ball", "electric-field"]) {
      const effect = getEffect(id)!;
      expect(effect.kind === "shader" && effect.source, id).toMatch(/\biPointer\b/);
      expect(effect.kind === "shader" && effect.source, id).not.toMatch(/uniform\s+vec4\s+(iPointer|iClicks)/);
    }
  });

  it("power button turns on with its first click and back off with its second", () => {
    const effect = getEffect("power-button")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    expect(motion.animate!.every((a) => a.step === 1 || a.step === 2)).toBe(true);
    const at = (clicks: number[], ms: number) => JSON.stringify([...svgFrame(motion.animate!, clicks, ms)].sort());
    const start = at([], 0);
    expect(at([0], 5000)).not.toBe(start);
    expect(at([0, 5000], 10000)).toBe(start);
  });

  it("battery counts up to a full charge", () => {
    const effect = getEffect("battery-charge")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    expect(motion.animate!.find((a) => a.count)!.count).toEqual([0, 100]);
  });
});

describe("pixel effects", () => {
  const SHADERS = [
    "image-8bit",
    "gameboy-screen",
    "pixel-fire",
    "pixel-landscape",
    "outrun-road",
    "palette-cycle",
    "raster-bars",
    "loading-stripes",
    "pixel-water",
    "image-pixel-sort",
    "image-led-wall",
    "image-subpixel",
    "image-bricks",
    "pixel-sprites",
    "pixel-city",
  ];
  const VECTORS = ["pixel-text", "coin-spin", "space-invader", "pixel-heart-health", "chomp-loader", "rpg-dialog", "led-ticker", "pixel-snake-loader", "pixel-weather", "pixel-explosion"];
  /** Pixel effects filed with what they are for rather than under retro. */
  const ELSEWHERE: Record<string, string> = { "chomp-loader": "loader", "pixel-snake-loader": "loader", "pixel-weather": "icon", "pixel-explosion": "impact" };

  it("are retro (or filed with the loaders, icons and impacts) and tagged pixel or retro", () => {
    for (const id of [...SHADERS, ...VECTORS]) {
      const effect = getEffect(id)!;
      expect(effect, id).toBeDefined();
      expect(effect.category, id).toBe(ELSEWHERE[id] ?? "retro");
      expect(effect.tags.some((t) => t === "pixel" || t === "retro"), id).toBe(true);
    }
    for (const id of VECTORS) {
      const effect = getEffect(id)!;
      expect(effect.kind === "vector" && effect.motion.svg, id).toContain('shape-rendering="crispEdges"');
    }
  });

  it("8-bit has a preset per palette", () => {
    const effect = getEffect("image-8bit")!;
    expect(effect.presets!.map((p) => p.values.uPalette)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it.each(["transition-pixel-dissolve", "transition-screen-melt", "transition-pixel-staircase"])("%s is a looping two-image transition", (id) => {
    const effect = getEffect(id)!;
    expect(effect.category).toBe("transition");
    expect(effect.tags).toEqual(expect.arrayContaining(["transition", "pixel"]));
    expect(effectControls(effect).map((c) => c.name)).toEqual(expect.arrayContaining(["uFrom", "uTo", "uAnimate", "uProgress"]));
    expect(effect.kind === "shader" && effect.loop).toBe(4);
  });

  it("image treatments are video filters with a preset per style or layout", () => {
    for (const id of ["image-pixel-sort", "image-led-wall", "image-subpixel", "image-bricks"]) expect(getEffect(id), id).toMatchObject({ video: "filter" });
    expect(getEffect("image-subpixel")!.presets!.map((p) => p.values.uLayout)).toEqual([0, 1, 2]);
    expect(getEffect("image-bricks")!.presets!.map((p) => p.values.uStyle)).toEqual([0, 1, 2]);
  });

  it("rpg dialog wraps any text onto its lines and types it out in order, the arrow ending lit", () => {
    const effect = getEffect("rpg-dialog")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    for (const text of ["", "Hi", "Hello, world & <co>!", "Café 日本 🎉", "SUPERCALIFRAGILISTICEXPIALIDOCIOUS IS QUITE A LONG WORD", "A ".repeat(200)]) {
      const motion = renderVectorEffect(effect, { text, speaker: text });
      expect(svgMotionIssues(motion), text).toEqual([]);
      expect(JSON.stringify(motion), text).not.toMatch(/\{\{|NaN|undefined/);
      expect(motion.svg.match(/<path id="c\d+"/g)).toHaveLength(75);
    }
    // Twenty letters and a word that would run past 25 columns: the word wraps to the second line.
    const two = renderVectorEffect(effect, { text: `${"A".repeat(20)} BBBBBBBB`, pace: 50 });
    expect(two.svg).toMatch(/<path id="c25"[^>]*d="M24 80/);
    const typed = two.animate!.filter((a) => /^c\d+$/.test(a.id!));
    expect(typed.find((a) => a.id === "c0")!.delay).toBe(350);
    expect(typed.find((a) => a.id === "c25")!.delay).toBe(350 + 21 * 50);
    const arrow = two.animate!.filter((a) => a.id === "arrow");
    expect(arrow.at(-1)!.attrs).toEqual({ opacity: [1, 1] });
    // No speaker, no name tab.
    expect(renderVectorEffect(effect, { speaker: "" }).svg).toContain('<g opacity="0">');
  });

  it("snake loader steps every segment round the track and eats each piece of food once a lap", () => {
    const effect = getEffect("pixel-snake-loader")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    const motion = renderVectorEffect(effect);
    expect(svgMotionIssues(motion)).toEqual([]);
    const head = motion.animate!.filter((a) => a.id === "snake0");
    // A step a cell long each 100 ms, round a 26-cell lap; the hold is the last step back to the start.
    expect(head).toHaveLength(25);
    expect(head.map((a) => a.delay)).toEqual(Array.from({ length: 25 }, (_, s) => (s + 1) * 100));
    expect(effect.hold).toBe(100);
    const food = motion.animate!.filter((a) => /^snakeFood/.test(a.id!));
    expect(food.map((a) => [a.id, a.attrs!.opacity![0], a.delay])).toEqual([
      ["snakeFoodA", 0, 800],
      ["snakeFoodB", 1, 800],
      ["snakeFoodB", 0, 2100],
      ["snakeFoodA", 1, 2100],
    ]);
  });

  it("pixel weather shows exactly the chosen kind, clamping out-of-range picks", () => {
    const effect = getEffect("pixel-weather")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    for (const [kind, shown] of [[0, 0], [3, 3], [5, 5], [9, 5], [-2, 0]] as const) {
      const motion = renderVectorEffect(effect, { kind });
      expect(svgMotionIssues(motion), String(kind)).toEqual([]);
      expect(motion.svg.match(/display="inline"/g), String(kind)).toHaveLength(1);
      const groups = motion.svg.split('<g display="').slice(1).map((g) => g.startsWith("inline"));
      expect(groups.indexOf(true), String(kind)).toBe(shown);
    }
  });

  it("pixel explosion plays its frames one after another, then its sparks fade", () => {
    const effect = getEffect("pixel-explosion")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    const motion = renderVectorEffect(effect);
    expect(svgMotionIssues(motion)).toEqual([]);
    expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
    const shown = motion.animate!.filter((a) => /^boom\d$/.test(a.id!) && a.attrs!.opacity![0] === 1).map((a) => [a.id, a.delay]);
    expect(shown).toEqual(Array.from({ length: 7 }, (_, f) => [`boom${f}`, f * 80]));
    // Frames are generated the same every time.
    expect(renderVectorEffect(effect).svg).toBe(motion.svg);
    expect(motion.animate!.filter((a) => /^spark\d$/.test(a.id!) && a.attrs!.opacity?.[0] === 0)).toHaveLength(8);
  });

  it("led ticker crawls one LED column a frame, in from the right and out to the left", () => {
    const effect = getEffect("led-ticker")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    for (const text of ["", " ", "GO", "Café 日本 🎉 <b>", "X".repeat(300)]) {
      const motion = renderVectorEffect(effect, { text, speed: 25 });
      expect(svgMotionIssues(motion), text).toEqual([]);
      expect(JSON.stringify(motion), text).not.toMatch(/\{\{|NaN|undefined/);
      const [crawl] = motion.animate!;
      const [from, to] = crawl!.attrs!.transform!.map((t) => Number(/translate\((-?[\d.]+)/.exec(String(t))![1]));
      // Each 1/25 s frame moves exactly one 5-unit column.
      expect(((from! - to!) / ((crawl!.ms as number) / 1000)) / 25).toBeCloseTo(5, 1);
      expect(crawl!.strobe).toBe(25);
    }
  });

  it("pixel text draws any text as one path per letter, cut to its slots", () => {
    const effect = getEffect("pixel-text")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    for (const text of ["A", "", "Hello, world & <co>!", "Café 日本 🎉", "A VERY LONG TITLE INDEED"]) {
      const motion = renderVectorEffect(effect, { text });
      expect(svgMotionIssues(motion)).toEqual([]);
      expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
      expect(motion.svg.match(/<g id="g\d+"/g)).toHaveLength(16);
    }
    const hi = renderVectorEffect(effect, { text: "Hi" }).svg;
    // H's path is drawn; the slots after the text are empty.
    expect(hi).toMatch(/<g id="g0"[^>]*><path[^>]*d="M0 0h1v1h-1zM4 0h1v1h-1z/);
    expect(hi).toMatch(/<g id="g2"[^>]*><path[^>]*d="M0 0"/);
    const delays = renderVectorEffect(effect, { stagger: 100 }).animate!.filter((a) => a.id === "g3").map((a) => a.delay);
    expect(delays).toEqual([300, 300, 560, 670]);
  });
});

describe("growth effects", () => {
  const IDS = ["reaction-diffusion", "cell-division", "coral-growth", "veins", "ferrofluid", "jellyfish", "fur"];

  it("are opaque organic shaders with presets", () => {
    for (const id of IDS) {
      const effect = getEffect(id)!;
      expect(effect, id).toBeDefined();
      expect(effect.kind, id).toBe("shader");
      expect(effect.category, id).toBe("organic");
      expect(effect.tags, id).toContain("organic");
      expect(effect.presets?.length, id).toBeGreaterThan(0);
      if (effect.kind === "shader") {
        expect(effect.transparent, id).toBeUndefined();
        expect(effect.video, id).toBeUndefined();
      }
    }
  });

  it("follow the pointer where they are interactive, and cell division loops", () => {
    for (const id of ["ferrofluid", "fur"]) {
      const effect = getEffect(id)!;
      expect(effect.kind === "shader" && effect.source, id).toContain("iPointer");
      expect(effect.tags, id).toContain("hover");
    }
    expect(getEffect("cell-division")).toMatchObject({ loop: 8 });
    expect(getEffect("reaction-diffusion")!.presets!.map((p) => p.name)).toEqual(["Coral", "Zebra", "Leopard spots"]);
    expect(getEffect("veins")!.presets!.map((p) => p.name)).toEqual(["Leaf veins", "Blood vessels", "Tree roots"]);
    expect(getEffect("fur")!.presets!.map((p) => p.name)).toEqual(["Moss", "Fur", "Grass"]);
  });
});

describe("splatter effects", () => {
  const splatter = findEffects({ category: "splatter" });

  it("has paint, ink, crowns, goo, a roller, water and a stamp", () => {
    const ids = splatter.map((e) => e.id);
    for (const id of ["paint-splatter", "ink-splash", "splash-crown", "goo-splat", "paint-roller", "water-splash", "splat-stamp"]) expect(ids).toContain(id);
    for (const effect of splatter) expect(effect.tags).toContain("splatter");
  });

  it("draws the overlays transparent, splats at clicks with an idle demo, and loops", () => {
    for (const id of ["paint-splatter", "goo-splat", "water-splash"]) expect(getEffect(id)).toMatchObject({ transparent: true });
    for (const id of ["paint-splatter", "goo-splat"]) {
      const effect = getEffect(id)!;
      expect(effect.kind === "shader" && effect.source, id).toMatch(/\biClicks\[/);
      expect(effectControls(effect).map((c) => c.name), id).toContain("uDemo");
    }
    for (const effect of splatter) if (effect.kind === "shader") expect(effect.loop, effect.id).toBeGreaterThan(0);
    expect(getEffect("paint-roller")).toMatchObject({ video: "transition" });
  });

  it("stamps a splat that morphs from a dot and back, for any shape", () => {
    const effect = getEffect("splat-stamp")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    const NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
    for (const shape of [0, 5, 9]) {
      const motion = renderVectorEffect(effect, { shape, size: 50 });
      expect(svgMotionIssues(motion)).toEqual([]);
      const ds = (motion.animate ?? []).filter((a) => a.id === "splat").flatMap((a) => a.attrs!.d!);
      expect(new Set(ds.map((d) => String(d).replace(NUMBER, "#"))).size).toBe(1);
      expect(ds[0]).toBe(ds[ds.length - 1]);
    }
  });
});

describe("bubble effects", () => {
  const bubbles = findEffects({ category: "bubble" });

  it("has the soap, underwater, fizz, foam, wrap, lava and chat bubbles", () => {
    const ids = bubbles.map((e) => e.id);
    for (const id of ["soap-bubbles", "underwater-bubbles", "fizz", "foam", "bubble-wrap", "lava-bubbles", "chat-bubble"])
      expect(ids).toContain(id);
    for (const effect of bubbles) expect(effect.tags).toContain("bubble");
  });

  it("draws soap bubbles as an overlay and pops them, and bubble wrap, at clicks", () => {
    expect(getEffect("soap-bubbles")).toMatchObject({ transparent: true });
    expect(getEffect("underwater-bubbles")).toMatchObject({ video: "filter" });
    for (const id of ["soap-bubbles", "bubble-wrap"]) {
      const effect = getEffect(id)!;
      expect(effect.kind === "shader" && effect.source, id).toMatch(/\biClicks\[/);
      expect(effect.kind === "shader" && effect.source, id).not.toMatch(/uniform\s+vec4\s+iClicks/);
      expect(effectControls(effect).map((c) => c.name), id).toContain("uDemo");
    }
  });

  it("chat bubble writes its message", () => {
    const effect = getEffect("chat-bubble")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    for (const text of ["Hi", "A much longer message that has to shrink to fit the bubble"]) {
      const motion = renderVectorEffect(effect, { text });
      expect(svgMotionIssues(motion)).toEqual([]);
      expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
      expect(motion.animate!.find((a) => a.write)!.write).toBe(text);
    }
  });

  it("bubble pop loader ends every attribute where it starts", () => {
    const effect = getEffect("bubble-pop-loader")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    const first = new Map<string, unknown>();
    const last = new Map<string, unknown>();
    const timed = [...motion.animate!].map((a, i) => ({ a, i })).sort((x, y) => (x.a.delay ?? 0) - (y.a.delay ?? 0) || x.i - y.i);
    for (const { a } of timed)
      for (const [name, [from, to]] of Object.entries(a.attrs ?? {})) {
        const key = `${a.id}.${name}`;
        if (!first.has(key)) first.set(key, from);
        last.set(key, to);
      }
    for (const [key, value] of first) expect(last.get(key), key).toEqual(value);
  });
});

describe("sticker effects", () => {
  const stickers = findEffects({ category: "sticker" });
  const render = (effect: (typeof stickers)[number], values: Record<string, unknown> = {}) => {
    if (effect.kind !== "vector") throw new Error("vector expected");
    return renderVectorEffect(effect, values as never);
  };
  const frameAt = (motion: ReturnType<typeof render>, clicks: number[], ms: number) => JSON.stringify([...svgFrame(motion.animate!, clicks, ms)].sort());

  it("has the slapped, peeled, holo, stamped and taped stickers, all tagged", () => {
    const ids = stickers.map((e) => e.id);
    for (const id of ["sticker-slap", "sticker-peel", "holo-sticker", "sticker-sheet", "stamp-badge", "washi-tape", "holo-foil-sticker", "sticker-peel-reveal"])
      expect(ids).toContain(id);
    for (const effect of stickers) expect(effect.tags).toContain("sticker");
  });

  it("slap replays on every click and the stamp toggles, each ending a round as it started", () => {
    for (const [id, steps] of [["sticker-slap", 1], ["stamp-badge", 2]] as const) {
      const effect = getEffect(id)!;
      expect(effect.kind === "vector" && effect.trigger, id).toBe("click");
      const motion = render(effect);
      expect(motion.animate!.every((a) => (a.step ?? 0) >= 1 && (a.step ?? 0) <= steps), id).toBe(true);
      const start = frameAt(motion, [], 0);
      expect(frameAt(motion, [0], 300), id).not.toBe(start);
      expect(frameAt(motion, steps === 2 ? [0, 5000] : [0], 10000), id).toBe(start);
    }
  });

  it("still stickers have no animation or trigger, so they show as they are", () => {
    for (const id of ["die-cut-sticker", "sticker-label", "speech-sticker", "sticker-wrap"]) {
      const effect = getEffect(id)!;
      expect(effect.kind, id).toBe("vector");
      expect(effect.kind === "vector" && effect.trigger, id).toBeFalsy();
      expect(effect.tags, id).toContain("static");
      const motion = render(effect);
      expect(motion.animate ?? [], id).toEqual([]);
      expect(svgMotionIssues(motion), id).toEqual([]);
      for (const preset of effect.presets ?? []) expect(svgMotionIssues(render(effect, preset.values)), `${id} ${preset.name}`).toEqual([]);
    }
  });

  it("die-cut sticker draws every shape, the pill and bolt among them", () => {
    const effect = getEffect("die-cut-sticker")!;
    const paths = [0, 1, 2, 3, 4, 5].map((shape) => /<path d="([^"]+)"/.exec(render(effect, { shape }).svg)![1]);
    expect(new Set(paths).size).toBe(6);
    expect(paths[4]).toContain("A");
  });

  it("sticker wrap fits any silhouette into the frame, with the border the same width at any scale", () => {
    const effect = getEffect("sticker-wrap")!;
    expect(effectInputs(effect).texts).toEqual([expect.objectContaining({ name: "silhouette", holds: "path" })]);
    expect(effectInputs(effect).accepts).toContain("path");
    const small = render(effect, { silhouette: "M0 0 L10 0 L10 10 Z", cut: 10 }).svg;
    const big = render(effect, { silhouette: "M0 0 L1000 0 L1000 1000 Z", cut: 10 }).svg;
    expect(small).toContain('d="M0 0 L10 0 L10 10 Z"');
    expect(small).toContain('transform="translate(42 42) scale(15.6)"');
    expect(big).toContain('transform="translate(42 42) scale(0.156)"');
    const stroke = (svg: string) => Number(/stroke-width="([\d.]+)" stroke-linejoin/.exec(svg)![1]);
    expect(stroke(small) * 15.6).toBeCloseTo(20, 2);
    expect(stroke(big) * 0.156).toBeCloseTo(20, 2);
  });

  it("sticker cutout takes any artwork with transparency and draws a transparent sticker", () => {
    const inputs = effectInputs(getEffect("sticker-cutout")!);
    expect(inputs.images).toEqual([expect.objectContaining({ name: "uMask", wants: "mask" })]);
    expect(inputs.accepts).toEqual(expect.arrayContaining(["image", "svg", "mask"]));
    expect((getEffect("sticker-cutout") as ShaderEffect).transparent).toBe(true);
  });

  it("peels on hover to a different end", () => {
    const effect = getEffect("sticker-peel")!;
    expect(effect.kind === "vector" && effect.trigger).toBe("hover");
    const motion = render(effect);
    expect(frameAt(motion, [], svgDuration(motion))).not.toBe(frameAt(motion, [], 0));
  });

  it("holo sticker loops seamlessly: everything plays inside one sweep, which moves its gradient a whole period", () => {
    const effect = getEffect("holo-sticker")!;
    for (const speed of [1, 3, 8]) {
      const motion = render(effect, { speed });
      expect(svgDuration(motion)).toBe(speed * 1000);
      const shift = (id: string) => motion.animate!.find((a) => a.id === id)!.attrs!.gradientTransform!.map((t) => Number(/translate\((-?[\d.]+)/.exec(String(t))![1]));
      expect(shift("holoFoil")).toEqual([0, 150]);
      // The grain's gradient repeats every 30 (reflected, so every 60).
      expect(shift("holoGrain")).toEqual([0, -60]);
      // Sparkles and sheen are gone again by the end, as at the start.
      expect(frameAt(motion, [], speed * 1000)).toMatch(/"glint3",\{"attrs":\{"transform":"[^"]*scale\(0\)/);
    }
  });

  it.each(stickers.flatMap((e) => effectControls(e).filter((c) => c.type === "text" && c.name !== "font").map((c) => [e.id, c.name, e] as const)))(
    "%s fits short, long and unusual %s",
    (_, name, effect) => {
      for (const word of ["A", "Supercalifragilistic & <co>", "Café 日本 🎉", ""]) {
        const motion = render(effect, { [name]: word });
        expect(svgMotionIssues(motion)).toEqual([]);
        expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
      }
    },
  );

  it("switches the slap and holo shapes", () => {
    for (const id of ["sticker-slap", "holo-sticker"]) {
      const shapes = new Set([0, 1, 2, 3].map((shape) => render(getEffect(id)!, { shape }).svg));
      expect(shapes.size, id).toBe(4);
    }
  });

  it("draws the foil sticker over a transparent canvas from a mask, tilting with the pointer", () => {
    const foil = getEffect("holo-foil-sticker")!;
    expect(foil).toMatchObject({ transparent: true, video: "none" });
    expect(effectDefaults(foil).uMask).toBe(textImage("WOW"));
    expect(foil.kind === "shader" && foil.source).toMatch(/\biPointer\b/);
    expect(foil.kind === "shader" && foil.source).not.toMatch(/uniform\s+vec4\s+(iPointer|iClicks)/);
  });

  it("peel reveal is a looping two-image transition", () => {
    const peel = getEffect("sticker-peel-reveal")!;
    expect(peel).toMatchObject({ video: "transition", loop: 4 });
    expect(effectControls(peel).map((c) => c.name)).toEqual(expect.arrayContaining(["uFrom", "uTo", "uAnimate", "uProgress"]));
  });
});

describe("impact effects", () => {
  const impacts = findEffects({ category: "impact" });

  it("has the shockwave, slam, impact frame, meteor, shake and hit marker, all tagged", () => {
    const ids = impacts.map((e) => e.id);
    for (const id of ["shockwave", "ground-slam", "impact-frame", "meteor-strike", "screen-shake", "hit-marker"]) expect(ids).toContain(id);
    for (const effect of impacts) expect(effect.tags).toContain("impact");
  });

  it.each(impacts.filter((e) => e.kind === "shader").map((e) => [e.id, e] as const))("%s strikes at clicks and on a schedule while idle", (_, effect) => {
    if (effect.kind !== "shader") return;
    expect(effect.source).toMatch(/\biClicks\b/);
    expect(effect.source).not.toMatch(/uniform\s+vec4\s+(iPointer|iClicks)/);
    expect(effectControls(effect).find((c) => c.name === "uDemo")).toMatchObject({ type: "bool", default: true });
    const image = effectControls(effect).some((c) => c.type === "sampler2D");
    expect(effect.video === "interactive").toBe(image);
    expect(effect.transparent).toBeFalsy();
  });

  it("hit marker replays on every click, ending as it started, and can hide its number", () => {
    const effect = getEffect("hit-marker")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    expect(effect.trigger).toBe("click");
    const motion = renderVectorEffect(effect, { damage: 1234 });
    expect(motion.svg).toContain(">1234</text>");
    expect(motion.animate!.every((a) => a.step === 1)).toBe(true);
    const frameAt = (clicks: number[], ms: number) => JSON.stringify([...svgFrame(motion.animate!, clicks, ms)].sort());
    const start = frameAt([], 0);
    expect(frameAt([0], 200)).not.toBe(start);
    expect(frameAt([0], 10000)).toBe(start);
    const hidden = renderVectorEffect(effect, { showNumber: false });
    expect(hidden.animate!.find((a) => a.id === "hitMarkerNumber")!.attrs!.opacity).toEqual([0, 0]);
  });
});

describe("particle effects", () => {
  const particles = findEffects({ category: "particles" });

  it("has the flow, swarm, dust, flock, text, confetti and firefly systems, all tagged", () => {
    const ids = particles.map((e) => e.id);
    for (const id of ["flow-particles", "magnetic-swarm", "dust-in-light", "boids", "particle-text", "confetti-cannon", "fireflies"]) expect(ids).toContain(id);
    for (const effect of particles) expect(effect.tags).toContain("particles");
  });

  it("draws the swarm, dust and confetti as transparent overlays", () => {
    for (const id of ["magnetic-swarm", "dust-in-light", "confetti-cannon"]) expect(getEffect(id)!).toMatchObject({ transparent: true });
  });

  it("reads the pointer built-ins without declaring them, with idle demos where clicks matter", () => {
    for (const id of ["magnetic-swarm", "confetti-cannon", "fireflies"]) {
      const effect = getEffect(id)!;
      if (effect.kind !== "shader") throw new Error("shader expected");
      expect(effect.tags, id).toContain("interactive");
      expect(effect.source, id).toMatch(/\biPointer\b|\biClicks\b/);
      expect(effect.source, id).not.toMatch(/uniform\s+vec4\s+(iPointer|iClicks|iTrail)/);
    }
    for (const id of ["magnetic-swarm", "confetti-cannon"])
      expect(effectControls(getEffect(id)!).find((c) => c.name === "uDemo"), id).toMatchObject({ type: "bool", default: true });
  });

  it("dissolves FLAIR by default on a 6 s loop, an image control not meant for video", () => {
    const text = getEffect("particle-text")!;
    expect(text).toMatchObject({ video: "none", loop: 6 });
    expect(effectDefaults(text).uText).toBe(textImage("FLAIR"));
    for (const effect of particles.filter((e) => e.id !== "particle-text" && e.id !== "sprite-emitter")) expect(effect.kind === "shader" && effect.video, effect.id).toBeUndefined();
  });
});

describe("trail effects", () => {
  const trails = findEffects({ tags: ["trail"] });
  const shaders = ["comet-trail", "ribbon-trail", "sparkle-trail", "pixerate-paint", "brush-trail", "ghost-trail", "light-painting", "rocket-trail"];

  it("has the comet, ribbon, sparkle, Pixerate paint, brush, ghost, light painting, streak and dotted trails, the ones taking a path under paths", () => {
    const ids = trails.map((e) => e.id);
    for (const id of [...shaders, "motion-streak", "dotted-trail"]) expect(ids).toContain(id);
    for (const id of shaders) expect(getEffect(id)!.category, id).toBe("path");
    for (const effect of findEffects({ category: "trail" })) expect(effect.tags).toContain("trail");
  });

  it("follow iTrail with an idle demo, draw over the page (light painting opaque) and take no pictures", () => {
    for (const id of shaders) {
      const effect = getEffect(id)!;
      if (effect.kind !== "shader") throw new Error("shader expected");
      expect(effect.source, id).toMatch(/\biTrail\[/);
      expect(effect.source, id).not.toMatch(/uniform\s+vec4\s+(iTrail|iPointer|iClicks)/);
      expect(effectControls(effect).map((c) => c.name), id).toContain("uDemo");
      expect(effect.transparent ?? false, id).toBe(id !== "light-painting");
      expect(effect.video, id).toBeUndefined();
    }
  });

  it("ghost trail switches between its shapes", () => {
    const ghost = getEffect("ghost-trail")!;
    expect(effectControls(ghost).find((c) => c.name === "uShape")).toMatchObject({ type: "int", min: 0, max: 2 });
  });

  it("motion streak switches shape, and the dotted trail moves its dots along its paths", () => {
    const streak = getEffect("motion-streak")!;
    const dotted = getEffect("dotted-trail")!;
    if (streak.kind !== "vector" || dotted.kind !== "vector") throw new Error("vector expected");
    expect(renderVectorEffect(streak, { shape: 0 }).svg).not.toBe(renderVectorEffect(streak, { shape: 1 }).svg);
    const motion = renderVectorEffect(dotted, {});
    expect(motion.animate!.filter((a) => a.along).length).toBe(12);
    // The stagger moves the two sides apart.
    expect(renderVectorEffect(dotted, { stagger: 0 }).svg).not.toBe(renderVectorEffect(dotted, { stagger: 20 }).svg);
    for (const values of [{}, { keep: 2, gap: 60 }, { keep: 12, gap: 400, footprints: true }] as Record<string, number | boolean>[])
      expect(JSON.stringify(renderVectorEffect(dotted, values))).not.toMatch(/\{\{|NaN|undefined/);
  });
});

describe("comic effects", () => {
  const comics = findEffects({ category: "comic" });
  const render = (id: string, values: Record<string, unknown> = {}) => {
    const effect = getEffect(id)!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    return renderVectorEffect(effect, { ...effectDefaults(effect), ...values } as never);
  };
  const frameAt = (motion: ReturnType<typeof render>, clicks: number[], ms: number) => JSON.stringify([...svgFrame(motion.animate!, clicks, ms)].sort());

  it("has the inked, toon, speed-line, panel and cartoon effects, all tagged", () => {
    const ids = comics.map((e) => e.id);
    for (const id of ["comic-book", "cel-shade", "action-lines", "sound-effect", "speech-bubble", "fight-cloud", "dizzy-stars", "cartoon-poof", "line-boil"])
      expect(ids).toContain(id);
    for (const effect of comics) expect(effect.tags.some((t) => t === "comic" || t === "cartoon"), effect.id).toBe(true);
    expect(getEffect("transition-comic-panels")).toMatchObject({ category: "transition", video: "transition", loop: 4 });
    expect(getEffect("transition-comic-panels")!.tags).toEqual(expect.arrayContaining(["transition", "comic"]));
  });

  it("says how the image ones suit video", () => {
    for (const id of ["comic-book", "cel-shade", "action-lines"]) expect(getEffect(id), id).toMatchObject({ video: "filter" });
  });

  it("sound effect and speech bubble take any text", () => {
    for (const [id, name] of [["sound-effect", "word"], ["speech-bubble", "text"], ["cartoon-poof", "word"]] as const)
      for (const text of ["A", "Supercalifragilistic expialidocious & <co> with a very long tail of words that goes on and on", "Café 日本 🎉", ""]) {
        for (const thought of [false, true]) {
          const motion = render(id, { [name]: text, thought });
          expect(svgMotionIssues(motion), id).toEqual([]);
          expect(JSON.stringify(motion), id).not.toMatch(/\{\{|NaN|undefined/);
        }
      }
    const written = render("speech-bubble", { text: "Holy guacamole, it really works" }).animate!.filter((a) => a.write !== undefined).map((a) => a.write).join(" ");
    expect(written.trim()).toBe("Holy guacamole, it really works");
  });

  it("speech bubble switches to a thought cloud with trailing circles", () => {
    const speech = render("speech-bubble").svg;
    const thought = render("speech-bubble", { thought: true }).svg;
    expect(speech).not.toBe(thought);
    expect(thought).toMatch(/<g display="inline"><circle id="sbTrail0"/);
    expect(speech).toMatch(/<g display="none"><circle id="sbTrail0"/);
  });

  it("cartoon poof vanishes on a click and comes back as it was", () => {
    const effect = getEffect("cartoon-poof")!;
    expect(effect.kind === "vector" && effect.trigger).toBe("click");
    for (const shape of [0, 1, 2]) {
      const motion = render("cartoon-poof", { shape });
      expect(motion.animate!.every((a) => a.step === 1)).toBe(true);
      const start = frameAt(motion, [], 0);
      expect(frameAt(motion, [0], 500)).not.toBe(start);
      expect(frameAt(motion, [0], 10000)).toBe(start);
    }
  });

  it("loops end where they start", () => {
    for (const id of ["fight-cloud", "dizzy-stars"]) {
      const motion = render(id);
      expect(frameAt(motion, [], svgDuration(motion)), id).toBe(frameAt(motion, [], 0));
    }
  });

  it("line boil redraws its noise in steps over any path", () => {
    const motion = render("line-boil", { rate: 100, d: "M0 0 L10 10" });
    expect(motion.svg).toContain('d="M0 0 L10 10"');
    expect(motion.svg).toMatch(/<feTurbulence id="lineBoilNoise"/);
    expect(svgDuration(motion)).toBe(400);
    const seeds = new Set([0, 150, 250, 350].map((t) => svgFrame(motion.animate!, [], t).get("lineBoilNoise")!.attrs.seed));
    expect(seeds.size).toBe(4);
  });
});

describe("anime effects", () => {
  const anime = findEffects({ category: "anime" });
  const render = (id: string, values: Record<string, unknown> = {}) => {
    const effect = getEffect(id)!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    return renderVectorEffect(effect, { ...effectDefaults(effect), ...values } as never);
  };
  const frameAt = (motion: ReturnType<typeof render>, ms: number) => JSON.stringify([...svgFrame(motion.animate!, [], ms)].sort());

  it("has the manga page, sky, petals, sparkles, gloom, menace, eyecatch, emotes and focus lines, all tagged", () => {
    const ids = anime.map((e) => e.id);
    for (const id of ["manga-tone", "anime-sky", "sakura-petals", "shoujo-sparkles", "gloom-lines", "menacing", "eyecatch", "anime-emotes", "focus-lines"]) expect(ids).toContain(id);
    for (const effect of anime) expect(effect.tags.some((t) => t === "anime" || t === "manga"), effect.id).toBe(true);
    expect(categoryGroup("anime").name).toBe("Pictures");
  });

  it("manga tone is a video filter, and the overlays draw transparent", () => {
    expect(getEffect("manga-tone")).toMatchObject({ video: "filter" });
    for (const id of ["sakura-petals", "gloom-lines", "focus-lines"]) expect(getEffect(id), id).toMatchObject({ transparent: true });
    expect(effectDefaults(getEffect("sakura-petals")!).uBackgroundAlpha).toBe(0);
    expect(drawsAlpha(getEffect("shoujo-sparkles")!, { uBackgroundAlpha: 0 })).toBe(true);
    expect(drawsAlpha(getEffect("shoujo-sparkles")!)).toBe(true);
  });

  it("focus lines follow the pointer", () => {
    const focus = getEffect("focus-lines")!;
    expect(focus.kind === "shader" && focus.source).toMatch(/\biPointer\b/);
    expect(focus.kind === "shader" && focus.source).not.toMatch(/uniform\s+vec4\s+iPointer/);
  });

  it("anime emotes show one emote at a time", () => {
    for (const emote of [0, 1, 2, 3]) {
      const svg = render("anime-emotes", { emote }).svg;
      expect(svg.match(/display="inline"/g)!.length, String(emote)).toBe(1);
    }
  });

  it("menacing and eyecatch take any text", () => {
    for (const [id, names] of [["menacing", ["glyph"]], ["eyecatch", ["title", "subtitle"]]] as const)
      for (const text of ["A", "ゴゴゴゴゴゴゴゴ", "Supercalifragilistic expialidocious & <co> with a long tail", "Café 日本 🎉", ""]) {
        const motion = render(id, Object.fromEntries(names.map((n) => [n, text])));
        expect(svgMotionIssues(motion), id).toEqual([]);
        expect(JSON.stringify(motion), id).not.toMatch(/\{\{|NaN|undefined/);
      }
    const long = render("eyecatch", { title: "An extraordinarily long anime title" }).svg;
    expect(Number(long.match(/font-size="([\d.]+)"/)![1])).toBeLessThan(76);
  });

  it("loops end where they start", () => {
    for (const id of ["menacing", "eyecatch", "anime-emotes"]) {
      const motion = render(id);
      expect(frameAt(motion, svgDuration(motion)), id).toBe(frameAt(motion, 0));
    }
  });
});

describe("emergency effects", () => {
  const render = (id: string, values: Record<string, unknown> = {}) => {
    const effect = getEffect(id)!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    return renderVectorEffect(effect, { ...effectDefaults(effect), ...values } as never);
  };
  const frameAt = (motion: ReturnType<typeof render>, ms: number) => JSON.stringify([...svgFrame(motion.animate!, [], ms)].sort());

  it("has the siren lights, red alert, caution tape and phone alert, all tagged, browsed under Pictures", () => {
    const ids = findEffects({ category: "emergency" }).map((e) => e.id);
    expect(ids.sort()).toEqual(["caution-tape", "emergency-alert", "red-alert", "siren-lights"]);
    for (const id of ids) expect(getEffect(id)!.tags, id).toContain("emergency");
    expect(categoryGroup("emergency").name).toBe("Pictures");
    expect(getEffect("red-alert")).toMatchObject({ video: "filter" });
    const siren = getEffect("siren-lights")!;
    expect(siren).toMatchObject({ transparent: true });
    expect(effectDefaults(siren).uBackgroundAlpha).toBe(0);
    expect(siren.presets?.some((p) => p.values.uBackgroundAlpha === 1)).toBe(true);
  });

  it("cannot be set to light up more than one and a half times a second", () => {
    expect(EMERGENCY_MAX_RATE).toBeLessThanOrEqual(1.5);
    for (const id of ["siren-lights", "red-alert"]) {
      const effect = getEffect(id) as ShaderEffect;
      expect(effectControls(effect).find((c) => c.name === "uRate")!.max, id).toBeLessThanOrEqual(EMERGENCY_MAX_RATE);
      // Clamped in the shader too, whatever value is sent.
      expect(effect.source, id).toMatch(new RegExp(`clamp\\(uRate, [\\d.]+, ${EMERGENCY_MAX_RATE.toFixed(1)}\\)`));
    }
  });

  it("caution tape and the alert take any text", () => {
    for (const [id, names] of [["caution-tape", ["text"]], ["emergency-alert", ["label", "level", "title", "body"]]] as const)
      for (const text of ["A", "Supercalifragilistic expialidocious & <co> with a long tail that goes on and on and on and on and on and on and on", "Café 日本 🎉", ""]) {
        const motion = render(id, Object.fromEntries(names.map((n) => [n, text])));
        expect(svgMotionIssues(motion), id).toEqual([]);
        expect(JSON.stringify(motion), id).not.toMatch(/\{\{|NaN|undefined/);
      }
  });

  it("the alert wraps its message onto at most three lines, its card sized to fit, and starts and ends out of sight", () => {
    const shown = (body: string) => (render("emergency-alert", { body }).svg.match(/display="inline"/g) ?? []).length;
    expect(shown("Short.")).toBe(1);
    expect(shown("Move to higher ground now. Avoid walking or driving through flood water. Check local news for updates.")).toBe(2);
    expect(shown("word ".repeat(200))).toBe(3);
    const card = (body: string) => Number(render("emergency-alert", { body }).svg.match(/height="([\d.]+)" rx="40"/)![1]);
    expect(card("word ".repeat(200))).toBeGreaterThan(card("Short."));
    const motion = render("emergency-alert");
    expect(frameAt(motion, svgDuration(motion))).toBe(frameAt(motion, 0));
  });

  it("caution tape crosses two tapes, or shows one band", () => {
    expect(render("caution-tape").svg.match(/display="none"/g)).toBeNull();
    expect(render("caution-tape", { cross: false }).svg).toContain('<g id="cautionTape1" display="none"');
  });
});

describe("film effects", () => {
  it("has the film strip, damage, dramatic letterbox and projector, with the cinema's letterbox, leader and projector", () => {
    const ids = findEffects({ category: "film" }).map((e) => e.id);
    expect(ids.sort()).toEqual(["academy-leader", "cinema-projector", "dramatic-letterbox", "film-damage", "film-projector", "film-strip", "letterbox"]);
    for (const id of ids) expect(getEffect(id)!.tags, id).toContain("film");
    expect(categoryGroup("film").name).toBe("Pictures");
    for (const id of ["film-strip", "film-damage", "dramatic-letterbox"]) expect(getEffect(id), id).toMatchObject({ kind: "shader", video: "filter" });
    for (const word of ["sprocket", "scratches", "letterbox", "projector", "negative", "splice"]) expect(findEffects({ text: word, category: "film" }).length, word).toBeGreaterThan(0);
  });

  it("the dramatic letterbox loops, or holds still at a progress", () => {
    const effect = getEffect("dramatic-letterbox")!;
    expect(effect).toMatchObject({ loop: 6 });
    expect(effectDefaults(effect)).toMatchObject({ uAnimate: true, uProgress: 1, uAspect: 2.39 });
  });

  it("the film strip runs either way, as a negative too, on a backdrop that can go clear", () => {
    const names = effectControls(getEffect("film-strip")!).map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(["uDirection", "uSpeed", "uAngle", "uNegative", "uBackdropAlpha"]));
    expect(getEffect("film-strip")!.presets?.find((p) => p.name === "Overlay")?.values.uBackdropAlpha).toBe(0);
  });

  it("the projector loops seamlessly", () => {
    const effect = getEffect("film-projector") as VectorEffect;
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    expect(svgDuration(motion)).toBe(2400);
    expect(svgMotionIssues(motion)).toEqual([]);
  });
});

describe("CRT effects", () => {
  const render = (values: Record<string, unknown> = {}) => {
    const effect = getEffect("crt-terminal") as VectorEffect;
    return renderVectorEffect(effect, { ...effectDefaults(effect), ...values } as never);
  };

  it("has the tube effects, with the CRT screen and TV static, browsed under Pictures", () => {
    const ids = findEffects({ category: "crt" }).map((e) => e.id);
    expect(ids.sort()).toEqual(["crt", "crt-power", "crt-television", "crt-terminal", "tv-static", "vertical-roll"]);
    for (const id of ids) expect(getEffect(id)!.tags, id).toContain("crt");
    expect(categoryGroup("crt").name).toBe("Pictures");
    for (const id of ["crt", "crt-power", "vertical-roll", "crt-television"]) expect(getEffect(id), id).toMatchObject({ kind: "shader", video: "filter" });
    expect(getEffect("crt-power")).toMatchObject({ loop: 5 });
  });

  it("the terminal reads lines separated by semicolons, at most six", () => {
    expect(parseTerminalLines("> one; ;two\nthree")).toEqual(["> one", "two", "three"]);
    expect(parseTerminalLines(Array.from({ length: 9 }, (_, k) => `L${k}`).join(";"))).toHaveLength(TERMINAL_LINES);
    expect(parseTerminalLines("")).toEqual([]);
  });

  it("the terminal types its lines one after another, whatever they say", () => {
    const motion = render();
    const starts = motion.animate!.filter((a) => a.write !== undefined && a.write !== "").map((a) => a.delay!);
    expect(starts.length).toBe(5);
    for (let i = 1; i < starts.length; i++) expect(starts[i]!).toBeGreaterThan(starts[i - 1]!);
    for (const lines of ["", "x", "A very long line indeed that will need the type to shrink to fit the screen & <more>; 日本 🎉"]) {
      const m = render({ lines });
      expect(svgMotionIssues(m), lines).toEqual([]);
      expect(JSON.stringify(m), lines).not.toMatch(/\{\{|NaN|undefined/);
    }
    const small = Number(render({ lines: "x".repeat(80) }).svg.match(/font-size="([\d.]+)"/)![1]);
    expect(small).toBeLessThan(26);
  });
});

describe("debris effects", () => {
  const debris = findEffects({ category: "debris" });
  const source = (id: string) => {
    const effect = getEffect(id)!;
    return effect.kind === "shader" ? effect.source : "";
  };

  it("has rubble, glass, crumbling text, shreds, leaves, sand, money rain and falling petals", () => {
    const ids = debris.map((e) => e.id);
    for (const id of ["rubble-fall", "glass-shatter", "crumbling-text", "paper-shreds", "leaves-blowing", "sand-erosion", "money-rain", "petal-fall"]) expect(ids).toContain(id);
    for (const effect of debris) expect(effect.tags).toContain("debris");
  });

  it("draws the falling debris as transparent overlays, and says how pictures take video", () => {
    for (const id of ["rubble-fall", "paper-shreds", "leaves-blowing", "crumbling-text", "sand-erosion", "money-rain", "petal-fall"]) expect(getEffect(id), id).toMatchObject({ transparent: true });
    expect(getEffect("glass-shatter")).toMatchObject({ video: "interactive" });
    expect(getEffect("crumbling-text")).toMatchObject({ video: "none", loop: 8 });
    expect(getEffect("sand-erosion")).toMatchObject({ video: "none", loop: 8 });
    for (const id of ["rubble-fall", "paper-shreds", "leaves-blowing", "money-rain", "petal-fall"]) expect(getEffect(id), id).not.toHaveProperty("video");
  });

  it("shatters glass at clicks, with a demo while idle, and reads the built-in without declaring it", () => {
    expect(source("glass-shatter")).toMatch(/\biClicks\[0\]/);
    expect(source("glass-shatter")).not.toMatch(/uniform\s+vec4\s+iClicks/);
    expect(effectControls(getEffect("glass-shatter")!).map((c) => c.name)).toContain("uDemo");
  });

  it("crumbles and erodes text masks by default, with a still progress control", () => {
    expect(effectDefaults(getEffect("crumbling-text")!).uText).toBe(textImage("DECAY"));
    expect(effectDefaults(getEffect("sand-erosion")!).uMask).toBe(textImage("SAND"));
    for (const id of ["crumbling-text", "sand-erosion"])
      expect(effectControls(getEffect(id)!).map((c) => c.name), id).toEqual(expect.arrayContaining(["uAnimate", "uProgress"]));
  });

  it("lets the wind blow either way", () => {
    const wind = effectControls(getEffect("leaves-blowing")!).find((c) => c.name === "uWind")!;
    expect(wind.min).toBeLessThan(0);
    expect(wind.max).toBeGreaterThan(0);
  });

  it("bursts money rain on click with an idle demo and expected presets", () => {
    const money = getEffect("money-rain")!;
    expect(source("money-rain")).toMatch(/\biClicks\[/);
    expect(source("money-rain")).not.toMatch(/uniform\s+vec4\s+iClicks/);
    expect(effectControls(money).find((c) => c.name === "uDemo")).toMatchObject({ type: "bool", default: true });
    expect(money.presets?.map((p) => p.name)).toEqual(["Jackpot", "Cash", "Silver", "Burst only"]);
  });

  it("bursts falling petals on click with a signed breeze and expected presets", () => {
    const petals = getEffect("petal-fall")!;
    expect(source("petal-fall")).toMatch(/\biClicks\[/);
    expect(source("petal-fall")).not.toMatch(/uniform\s+vec4\s+iClicks/);
    const breeze = effectControls(petals).find((c) => c.name === "uBreeze")!;
    expect(breeze.min).toBeLessThan(0);
    expect(breeze.max).toBeGreaterThan(0);
    expect(petals.presets?.map((p) => p.name)).toEqual(["Sakura", "Rose petals", "White wedding", "Night blossoms"]);
  });
});

describe("atmosphere effects", () => {
  const atmosphere = findEffects({ category: "atmosphere" });
  const source = (id: string) => {
    const effect = getEffect(id)!;
    return effect.kind === "shader" ? effect.source : "";
  };

  it("has clouds, fog banks, steam, mist, a sky timelapse, a smoke curl and dry ice fog", () => {
    const ids = atmosphere.map((e) => e.id);
    for (const id of ["volumetric-clouds", "fog-banks", "rising-steam", "mist-over-image", "sky-timelapse", "smoke-curl", "dry-ice-fog"])
      expect(ids).toContain(id);
    for (const effect of atmosphere) expect(effect.tags).toContain("atmosphere");
  });

  it("draws fog, steam and smoke as transparent overlays, and mist filters video", () => {
    for (const id of ["fog-banks", "rising-steam", "smoke-curl", "dry-ice-fog"]) expect(getEffect(id), id).toMatchObject({ transparent: true });
    for (const id of ["volumetric-clouds", "sky-timelapse", "mist-over-image"]) expect(getEffect(id), id).not.toHaveProperty("transparent");
    expect(getEffect("mist-over-image")).toMatchObject({ video: "filter" });
    for (const id of ["volumetric-clouds", "fog-banks", "rising-steam", "sky-timelapse", "smoke-curl", "dry-ice-fog"])
      expect(getEffect(id), id).not.toHaveProperty("video");
  });

  it("keeps the cloud ray march bounded, with a sun direction and the three looks", () => {
    const loops = [...source("volumetric-clouds").matchAll(/for \(int \w+ = \d+; \w+ <=? (\d+);/g)].map((m) => Number(m[1]));
    expect(Math.max(...loops)).toBeLessThanOrEqual(48);
    expect(effectControls(getEffect("volumetric-clouds")!).map((c) => c.name)).toEqual(expect.arrayContaining(["uSunAzimuth", "uSunHeight"]));
    expect(getEffect("volumetric-clouds")!.presets!.map((p) => p.name)).toEqual(["Midday", "Sunset", "Storm"]);
    expect(getEffect("rising-steam")!.presets!.map((p) => p.name)).toEqual(["Coffee cup", "Vent", "Kettle burst"]);
  });

  it("lets steam and smoke rise from a source anywhere", () => {
    for (const id of ["rising-steam", "smoke-curl"]) {
      const src = effectControls(getEffect(id)!).find((c) => c.name === "uSource")!;
      expect(src.type, id).toBe("vec2");
    }
  });
});

describe("distortion effects", () => {
  const distortion = findEffects({ category: "distortion" });
  const ids = [
    "twirl",
    "pinch-bulge",
    "fisheye",
    "mirror-tiles",
    "wave-warp",
    "ribbed-glass",
    "shower-glass",
    "datamosh",
    "polar-warp",
    "texture-displace",
  ];
  const source = (id: string) => {
    const effect = getEffect(id)!;
    return effect.kind === "shader" ? effect.source : "";
  };

  it("has swirls, bulges, lenses, mirrors, waves, glass, moshing, polar and displacement", () => {
    const found = distortion.map((e) => e.id);
    for (const id of ids) expect(found).toContain(id);
    for (const effect of distortion) expect(effect.tags).toContain("distortion");
  });

  it("distorts a picture, and says how it takes video", () => {
    for (const id of ids) {
      expect(effectControls(getEffect(id)!).find((c) => c.name === "uImage")?.type, id).toBe("sampler2D");
      expect(getEffect(id), id).toHaveProperty("video");
    }
    for (const id of ["twirl", "pinch-bulge"]) expect(getEffect(id), id).toMatchObject({ video: "interactive" });
  });

  it("centres twirl and pinch on the pointer while hovered, reading the built-in without declaring it", () => {
    for (const id of ["twirl", "pinch-bulge"]) {
      expect(source(id), id).toMatch(/\biPointer\.z\b/);
      expect(source(id), id).not.toMatch(/uniform\s+vec4\s+iPointer/);
      expect(effectControls(getEffect(id)!).map((c) => c.name), id).toEqual(expect.arrayContaining(["uCentre", "uFollow"]));
    }
  });

  it("folds mirror tiles 2 to 8 ways, square or hex", () => {
    const fold = effectControls(getEffect("mirror-tiles")!).find((c) => c.name === "uFold")!;
    expect(fold).toMatchObject({ type: "int", min: 2, max: 8 });
    expect(effectControls(getEffect("mirror-tiles")!).map((c) => c.name)).toContain("uHex");
  });

  it("wraps or unwraps polar coordinates, and displaces by a second texture", () => {
    expect(getEffect("polar-warp")!.presets!.map((p) => p.name)).toContain("Tiny planet");
    expect(effectControls(getEffect("polar-warp")!).find((c) => c.name === "uUnwrap")?.type).toBe("bool");
    expect(effectControls(getEffect("texture-displace")!).find((c) => c.name === "uMap")?.type).toBe("sampler2D");
  });
});

describe("censor effects", () => {
  const ids = ["censor-pixelate", "censor-blur", "censor-scramble", "redaction-bars"];
  const names = (id: string) => effectControls(getEffect(id)!).map((c) => c.name);

  it("hide part of a picture or a live video, found by the words people use", () => {
    for (const id of ids) {
      expect(getEffect(id), id).toMatchObject({ kind: "shader", category: "image", video: "filter" });
      expect(getEffect(id)!.tags, id).toEqual(expect.arrayContaining(["censor", "redact", "privacy"]));
    }
    for (const word of ["censor", "redact", "privacy", "mosaic", "blur"]) expect(findEffects({ text: word }).length, word).toBeGreaterThan(0);
    expect(findEffects({ tags: ["censor"] }).map((e) => e.id)).toEqual(expect.arrayContaining([...ids, "redact-box"]));
  });

  it("place a box or ellipse region, which can be turned inside out, over the sample face by default", () => {
    for (const id of ["censor-pixelate", "censor-blur", "censor-scramble"]) {
      expect(names(id), id).toEqual(expect.arrayContaining(["uCentre", "uSize", "uShape", "uFeather", "uInvert"]));
      expect(effectControls(getEffect(id)!).find((c) => c.name === "uShape"), id).toMatchObject({ type: "int", min: 0, max: 1 });
      expect(effectDefaults(getEffect(id)!), id).toMatchObject({ uImage: SAMPLE_IMAGES.portrait, uInvert: false });
    }
  });

  it("blur from explicit mipmap levels, so scattered taps stay smooth", () => {
    const blur = getEffect("censor-blur")!;
    expect(effectControls(blur).find((c) => c.name === "uImage")).toMatchObject({ texture: { filter: "mipmap" } });
    expect(blur.kind === "shader" && blur.source).toMatch(/textureLod\(uImage/);
  });

  it("draw redaction bars on a loop, or hold them at a coverage when still", () => {
    const bars = getEffect("redaction-bars")!;
    expect(bars).toMatchObject({ loop: 5 });
    expect(effectControls(bars).find((c) => c.name === "uLines")).toMatchObject({ type: "int", min: 1, max: 8 });
    expect(names("redaction-bars")).toEqual(expect.arrayContaining(["uAnimate", "uProgress", "uInk", "uRough"]));
  });
});

describe("cinematic effects", () => {
  const shaders = ["anamorphic-lens", "rack-focus", "bleach-bypass", "technicolor", "day-for-night", "cinema-projector", "dolly-zoom"];

  it("browse under Pictures, are tagged cinematic and are found by the words people use", () => {
    expect(categoryGroup("cinematic").name).toBe("Pictures");
    expect(findEffects({ category: "cinematic" }).map((e) => e.id).sort()).toEqual([
      "anamorphic-lens",
      "bleach-bypass",
      "day-for-night",
      "daydream",
      "dolly-zoom",
      "end-credits-roll",
      "opening-credits",
      "rack-focus",
      "technicolor",
      "trailer-title-slam",
    ]);
    // The letterbox, the leader and the projector moved to film, still tagged cinematic.
    expect(findEffects({ tags: ["cinematic"] }).map((e) => e.id)).toEqual(
      expect.arrayContaining(["transition-focus-pull", "transition-flare-wipe", "film-look", "vignette-grain", "camera-handheld", "letterbox", "academy-leader", "cinema-projector"]),
    );
    for (const id of shaders) {
      expect(getEffect(id), id).toMatchObject({ kind: "shader", category: id === "cinema-projector" ? "film" : "cinematic", video: "filter" });
      expect(effectInputs(getEffect(id)!).accepts, id).toContain("video");
    }
    for (const word of ["anamorphic", "focus", "bokeh", "letterbox", "credits", "grade", "countdown", "trailer", "moonlight", "projector", "vertigo", "handheld"]) expect(findEffects({ text: word, tags: ["cinematic"] }).length, word).toBeGreaterThan(0);
  });

  it("daydream filters a picture into a looping reverie that floats over a backdrop", () => {
    const dream = getEffect("daydream") as ShaderEffect;
    expect(dream).toMatchObject({ kind: "shader", category: "cinematic", video: "filter", loop: 20 });
    expect(dream).not.toHaveProperty("transparent");
    expect(dream.tags).toEqual(expect.arrayContaining(["dreamy", "ethereal", "memory", "flashback", "filter"]));
    expect(effectInputs(dream).accepts).toContain("video");
    for (const word of ["dream", "memory", "flashback", "reverie", "ethereal"]) expect(findEffects({ text: word }).map((e) => e.id), word).toContain("daydream");
    const controls = effectControls(dream);
    expect(controls.map((c) => c.name)).toEqual(["uImage", "uGlow", "uBreathe", "uWisps", "uTint", "uFeather", "uShimmer", "uFade", "uBackdrop", "uBackdropAlpha"]);
    expect(controls.find((c) => c.name === "uImage")).toMatchObject({ texture: { filter: "mipmap" } });
    // A pale lavender tint, a low shimmer and wisps light enough to keep a small picture legible.
    const defaults = effectDefaults(dream);
    expect(defaults.uTint).toEqual([expect.closeTo(0.91, 2), expect.closeTo(0.875, 2), expect.closeTo(0.973, 2)]);
    expect(defaults.uShimmer).toBeLessThanOrEqual(0.2);
    expect(defaults.uWisps).toBeLessThanOrEqual(0.5);
    expect(dream.presets?.map((p) => p.name)).toEqual(["Daydream", "Memory", "Reverie", "Floating"]);
    expect(dream.presets?.find((p) => p.name === "Floating")?.values).toEqual({ uBackdropAlpha: 0 });
    // Every motion comes back round on the loop: the wisps' noise tiles across, the rest turn whole sines of one phase.
    expect(dream.source).toContain("mod(iTime, 20.0) / 20.0");
    expect(dream.source.match(/iTime/g)).toHaveLength(1);
    expect(dream.source).not.toMatch(/\b(half|short)\b\s*[=;]/);
  });

  it("loop their focus pulls, bars, countdown, title and flare seamlessly", () => {
    expect(getEffect("rack-focus")).toMatchObject({ loop: 6 });
    expect(getEffect("academy-leader")).toMatchObject({ loop: 7 });
    expect(getEffect("trailer-title-slam")).toMatchObject({ loop: 4 });
    expect(getEffect("transition-flare-wipe")).toMatchObject({ category: "transition", video: "transition", loop: 4 });
    expect(getEffect("letterbox")).toMatchObject({ loop: 5, transparent: true });
    expect(getEffect("transition-focus-pull")).toMatchObject({ category: "transition", video: "transition", loop: 4 });
    expect(getEffect("dolly-zoom")).toMatchObject({ loop: 5, video: "filter" });
    // Falling away starts from a grown background and ends as the picture is, so it never samples past its edges.
    expect((getEffect("dolly-zoom") as ShaderEffect).source).toContain("p - step(uStretch, 0.0)");
    // Letterbox bars stand still unless asked to slide.
    expect(effectDefaults(getEffect("letterbox")!)).toMatchObject({ uAnimate: false, uProgress: 1, uAspect: 2.39 });
  });

  it("blur through a lens: a disc of taps whose highlights weigh more", () => {
    for (const id of ["rack-focus", "transition-focus-pull"]) expect((getEffect(id) as ShaderEffect).source, id).toMatch(/vec3 lensBlur\(sampler2D tex, vec2 uv, float radius, float bloom, float oval\)/);
    const names = effectControls(getEffect("transition-focus-pull")!).map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(["uFrom", "uTo", "uAnimate", "uProgress", "uAperture", "uBloom", "uOval"]));
  });

  it("count down without a picture, and slam a title from text that can sit over video", () => {
    expect(effectInputs(getEffect("academy-leader")!).images).toEqual([]);
    expect((getEffect("academy-leader") as ShaderEffect).video).toBeUndefined();
    const slam = effectInputs(getEffect("trailer-title-slam")!);
    expect(slam.images.map((i) => i.wants)).toEqual(["text"]);
    expect(slam.accepts).toContain("text");
    expect(effectControls(getEffect("trailer-title-slam")!).map((c) => c.name)).toEqual(expect.arrayContaining(["uBackgroundAlpha", "uAnimate", "uMoment"]));
    // Technicolor prints two or three strips.
    const strips = effectControls(getEffect("technicolor")!).find((c) => c.name === "uStrips")!;
    expect([strips.min, strips.max, strips.default]).toEqual([2, 3, 3]);
  });

  it("reads credits as roles and names, headings and lines on their own", () => {
    expect(parseCredits("Directed by: Ada; # Cast\nThe Pilot: Amelia: Earhart;; Filmed on location")).toEqual([
      { kind: "credit", role: "Directed by", name: "Ada" },
      { kind: "heading", role: "Cast", name: "" },
      { kind: "credit", role: "The Pilot", name: "Amelia: Earhart" },
      { kind: "line", role: "", name: "Filmed on location" },
    ]);
    expect(parseCredits(Array.from({ length: 30 }, (_, k) => `Role ${k}: Name ${k}`).join(";"))).toHaveLength(CREDIT_SLOTS);
    expect(parseCredits("  ; \n ")).toEqual([]);
  });

  it("rolls its credits up off the frame, longer and slower for more of them", () => {
    const effect = getEffect("end-credits-roll") as VectorEffect;
    const roll = (values: Record<string, unknown>) => renderVectorEffect(effect, values as never);
    const short = roll({ credits: "Directed by: Ada Lovelace" });
    const long = roll({});
    expect(svgMotionIssues(long)).toEqual([]);
    expect(long.svg).toContain("Katherine Johnson");
    expect(long.svg).toContain(">CAST<");
    expect(svgDuration(long)).toBeGreaterThan(svgDuration(short));
    expect(svgDuration(roll({ speed: 300 }))).toBeLessThan(svgDuration(long));
    // Text is escaped, and unused slots stay hidden.
    expect(roll({ credits: "Music: <b>Delia</b>" }).svg).toContain("&lt;b&gt;Delia");
    expect(short.svg.match(/ opacity="1"/g)?.length).toBe(2);
  });
});

describe("opening credits", () => {
  const effect = () => getEffect("opening-credits") as VectorEffect;
  const cards = (values: Record<string, unknown>) => renderVectorEffect(effect(), values as never);

  it("shows one card per line, the title last and larger, and hides the rest", () => {
    const motion = cards({});
    expect(svgMotionIssues(motion)).toEqual([]);
    expect(motion.svg).toContain(">A FILM BY<");
    expect(motion.svg).toContain(">The Long Way Home<");
    const two = cards({ credits: "Starring: Grace Hopper; # Night Train" });
    // Each card fades in, eases larger and fades out: its first change fades it in to its peak.
    const peaks = (two.animate ?? []).filter((_, i) => i % 3 === 0).map((a) => a.attrs!.opacity![1]);
    expect(peaks).toEqual([1, 1, 0, 0, 0, 0]);
    expect(two.svg).toMatch(/font-weight="800"[^>]*>Night Train</);
  });

  it("lasts longer for more cards and longer holds", () => {
    const one = svgDuration(cards({ credits: "A film by: Ada Lovelace" }));
    const four = svgDuration(cards({ credits: "A: B; C: D; E: F; # G" }));
    expect(four).toBeGreaterThan(one * 3);
    expect(svgDuration(cards({ credits: "A: B; C: D; E: F; # G", hold: 5 }))).toBeGreaterThan(four);
  });

  it("places the cards centred or in a lower corner", () => {
    expect(cards({ place: 1 }).svg).toMatch(/translate\(192 860\)[^"]*"><text x="0" y="[^"]*" text-anchor="start"/);
    expect(cards({ place: 2 }).svg).toContain('text-anchor="end"');
    expect(cards({}).svg).toContain("translate(960 540)");
  });
});

describe("beauty effects", () => {
  const shaders = ["beauty-skin-smooth", "beauty-dewy-glow", "beauty-soft-focus", "beauty-brighten", "beauty-lip-tint", "beauty-blush", "beauty-eyeshadow", "beauty-highlighter", "beauty-retouch-reveal", "beauty-product-shine"];
  const names = (id: string) => effectControls(getEffect(id)!).map((c) => c.name);
  const defaults = (id: string) => effectDefaults(getEffect(id)!) as Record<string, number[]>;
  // The sample portrait's face: a circle at (0.5, 0.583) in 0–1 of the frame, y up, 0.109 wide and 0.194 tall (radii).
  const onFace = ([x, y]: number[]) => ((x! - 0.5) / 0.109) ** 2 + ((y! - 0.583) / 0.194) ** 2 < 1;

  it("browse under Pictures, take a live video or a still, and are found by the words people use", () => {
    expect(categoryGroup("beauty").name).toBe("Pictures");
    expect(findEffects({ category: "beauty" }).map((e) => e.id)).toEqual(expect.arrayContaining([...shaders, "lipstick-swipe", "swatch-reveal"]));
    for (const id of shaders) {
      expect(getEffect(id), id).toMatchObject({ kind: "shader", category: "beauty", video: "filter" });
      expect(effectInputs(getEffect(id)!).accepts, id).toContain("video");
      expect(getEffect(id)!.presets?.length ?? 0, id).toBeGreaterThan(1);
    }
    for (const word of ["makeup", "lipstick", "blush", "skin", "retouch", "cosmetics"]) expect(findEffects({ text: word, category: "beauty" }).length, word).toBeGreaterThan(0);
  });

  it("place their regions on the sample face by default", () => {
    for (const id of ["beauty-skin-smooth", "beauty-dewy-glow", "beauty-brighten", "beauty-lip-tint"]) {
      expect(names(id), id).toEqual(expect.arrayContaining(["uCentre", "uSize", "uShape", "uFeather", "uInvert"]));
      expect(onFace(defaults(id).uCentre!), id).toBe(true);
    }
    // Pairs (cheeks, lids, cheekbones): both of the mirrored ellipses on the face.
    for (const id of ["beauty-blush", "beauty-eyeshadow", "beauty-highlighter"]) {
      expect(names(id), id).toEqual(expect.arrayContaining(["uCentre", "uSpacing", "uSize", "uFeather"]));
      const [x, y] = defaults(id).uCentre!;
      const s = defaults(id).uSpacing as unknown as number;
      expect(onFace([x! - s, y!]) && onFace([x! + s, y!]), id).toBe(true);
    }
  });

  it("keep make-up to skin, and lay a shade's hue over the picture's own lightness", () => {
    const source = (id: string) => (getEffect(id) as ShaderEffect).source;
    for (const id of ["beauty-skin-smooth", "beauty-blush", "beauty-eyeshadow", "beauty-highlighter"]) expect(source(id), id).toMatch(/skinLike\(/);
    for (const id of ["beauty-lip-tint", "beauty-blush", "beauty-eyeshadow"]) expect(source(id), id).toMatch(/tintKeepLight\(/);
  });

  it("loop their shimmer and sweeps seamlessly, and shine a product with transparency kept", () => {
    expect(getEffect("beauty-eyeshadow")).toMatchObject({ loop: 4 });
    expect(getEffect("beauty-highlighter")).toMatchObject({ loop: 4 });
    expect(getEffect("beauty-retouch-reveal")).toMatchObject({ loop: 6 });
    expect(getEffect("beauty-product-shine")).toMatchObject({ loop: 3 });
    expect(effectDefaults(getEffect("beauty-product-shine")!).uImage).toBe(SAMPLE_IMAGES.cutout);
  });

  it("swipe a lipstick swatch and pop a row of shades, ending as they start", () => {
    for (const id of ["lipstick-swipe", "swatch-reveal"]) {
      const effect = getEffect(id) as VectorEffect;
      expect(effect, id).toMatchObject({ kind: "vector", category: "beauty" });
      const motion = renderVectorEffect(effect);
      expect(svgMotionIssues(motion), id).toEqual([]);
      expect(motion.svg, id).not.toMatch(/\{\{/);
    }
    // Shades beyond the count are hidden.
    const three = renderVectorEffect(getEffect("swatch-reveal") as VectorEffect, { count: 3 });
    expect(three.svg.match(/opacity="1"/g)?.length).toBe(3);
  });
});

describe("glow effects", () => {
  const glows = findEffects({ category: "glow" });
  const ids = ["aura", "bloom", "pulsing-halo", "neon-outline", "backlight-glow", "rim-light", "glow-ring-pulse", "glow-button"];
  const render = (id: string, values: Record<string, unknown> = {}) => {
    const effect = getEffect(id)!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    return renderVectorEffect(effect, values as never);
  };
  const frameAt = (motion: ReturnType<typeof render>, ms: number) => JSON.stringify([...svgFrame(motion.animate!, [], ms)].sort());

  it("has the auras, halos, outlines and glowing UI, all tagged", () => {
    expect(glows.map((e) => e.id)).toEqual(expect.arrayContaining(ids));
    for (const effect of glows) expect(effect.tags, effect.id).toContain("glow");
    for (const effect of glows) expect(effect.presets?.length ?? 0, effect.id).toBeGreaterThan(0);
  });

  it("says how pictures take video, and the overlays draw on a transparent canvas", () => {
    expect(getEffect("aura")).toMatchObject({ video: "stills" });
    for (const id of ["bloom", "rim-light"]) expect(getEffect(id), id).toMatchObject({ video: "filter" });
    for (const id of ["neon-outline", "backlight-glow"]) expect(getEffect(id), id).toMatchObject({ video: "none" });
    for (const id of ["pulsing-halo", "neon-outline"]) expect(getEffect(id), id).toMatchObject({ transparent: true });
    expect(getEffect("pulsing-halo")).not.toHaveProperty("video");
    expect(effectDefaults(getEffect("neon-outline")!).uMask).toBe(textImage("GLOW"));
    expect(effectDefaults(getEffect("aura")!).uMask).toBe(SAMPLE_IMAGES.portrait);
  });

  it("ring pulse loops seamlessly at any speed: the last ring has faded out as the first is born under the core", () => {
    for (const period of [0.8, 2.4, 6]) {
      const motion = render("glow-ring-pulse", { period });
      const ms = Math.round(period * 1000);
      expect(svgDuration(motion)).toBe(ms);
      const start = new Map(svgFrame(motion.animate!, [], 0));
      const end = new Map(svgFrame(motion.animate!, [], ms));
      for (const id of ["glowRingPulseCore", "glowRingPulseRing1", "glowRingPulseRing2"]) expect(end.get(id), id).toEqual(start.get(id));
      expect(end.get("glowRingPulseRing0")).toMatchObject({ attrs: { opacity: "0" } });
      expect(frameAt(motion, Math.round(period * 500))).not.toBe(frameAt(motion, 0));
    }
  });

  it("glow button plays on hover to a lifted, brighter end and fits any label", () => {
    expect(getEffect("glow-button")).toMatchObject({ trigger: "hover" });
    const motion = render("glow-button");
    expect(frameAt(motion, svgDuration(motion))).not.toBe(frameAt(motion, 0));
    for (const label of ["A", "Supercalifragilistic & <co>", "Café 日本 🎉", ""]) {
      const m = render("glow-button", { label });
      expect(svgMotionIssues(m)).toEqual([]);
      expect(JSON.stringify(m)).not.toMatch(/\{\{|NaN|undefined/);
    }
  });

  it("prefixes every vector id with the effect's name", () => {
    for (const [id, prefix] of [["glow-ring-pulse", "glowRingPulse"], ["glow-button", "glowButton"]] as const)
      for (const [, name] of render(id).svg.matchAll(/\sid="([^"]+)"/g)) expect(name, id).toMatch(new RegExp(`^${prefix}`));
  });
});

describe("optical illusions", () => {
  const ids = [
    "peripheral-drift", "op-art-waves", "op-art-bulge", "scintillating-grid", "cafe-wall", "ouchi-float", "kinegram", "anaglyph-3d", "lenticular-flip", "afterimage",
    "motion-aftereffect", "stepping-feet", "hidden-in-motion", "kinetic-depth", "autostereogram", "penrose-triangle", "fraser-spiral", "pinna-rings", "checker-shadow", "same-grey", "troxler-fade",
  ];
  const source = (id: string) => (getEffect(id) as ShaderEffect).source;

  it("browse under Backgrounds and are found by the words people use", () => {
    expect(categoryGroup("optical").name).toBe("Backgrounds");
    expect(findEffects({ category: "optical" }).map((e) => e.id)).toEqual(ids);
    for (const id of ids) {
      expect(getEffect(id)!.presets?.length ?? 0, id).toBeGreaterThan(2);
      expect(getEffect(id)!.tags, id).toEqual(expect.arrayContaining(["optical", "illusion"]));
    }
    for (const word of ["illusion", "op art", "anaglyph", "lenticular", "afterimage", "cafe wall", "hermann grid", "scanimation", "magic eye", "stereogram", "penrose", "impossible", "waterfall illusion", "checker shadow", "same colour", "troxler"]) {
      expect(findEffects({ text: word, category: "optical" }).length, word).toBeGreaterThan(0);
    }
  });

  it("take pictures and video where they are picture tricks, and answer the pointer where they say so", () => {
    expect(getEffect("anaglyph-3d")).toMatchObject({ video: "filter" });
    expect(getEffect("afterimage")).toMatchObject({ video: "filter" });
    expect(getEffect("lenticular-flip")).toMatchObject({ video: "interactive" });
    expect(effectInputs(getEffect("anaglyph-3d")!).accepts).toContain("video");
    expect(effectInputs(getEffect("lenticular-flip")!).interactions).toEqual(expect.arrayContaining(["pointer", "hover"]));
    expect(effectInputs(getEffect("op-art-bulge")!).interactions).toEqual(expect.arrayContaining(["pointer", "hover"]));
  });

  it("stay slow: every moving pattern's cycle is four seconds or more", () => {
    for (const id of ids) {
      const loop = (getEffect(id) as ShaderEffect).loop;
      if (loop !== undefined) expect(loop, id).toBeGreaterThanOrEqual(4);
    }
    // The aftereffect's spiral passes a point arms × turns times a second: under 3 Hz at the controls' limits.
    const controls = effectControls(getEffect("motion-aftereffect")!);
    const max = (name: string) => controls.find((c) => c.name === name)!.limits!.max!;
    expect(max("uArms") * max("uTurns")).toBeLessThan(3);
    for (const id of ["motion-aftereffect", "afterimage"]) expect(source(id), id).toContain("smoothstep(uStare, uStare + 0.12, tt)");
    for (const id of ["checker-shadow", "same-grey"]) expect(source(id), id).toMatch(/smoothstep\(0\.\d+, 0\.\d+, tt\) - smoothstep/);
    // The afterimage switches its picture once a cycle, with a short ease rather than a cut.
    expect(source("afterimage")).toContain("smoothstep(uStare, uStare + 0.12, tt)");
  });

  it("hide shapes in text or a mask, and keep the checker shadow's two squares the same grey", () => {
    for (const id of ["hidden-in-motion", "autostereogram"]) {
      expect(getEffect(id), id).toMatchObject({ video: "none" });
      expect(effectInputs(getEffect(id)!).accepts, id).toEqual(expect.arrayContaining(["text", "mask"]));
    }
    // The shadow darkens by the dark-to-light ratio, whatever colours are chosen.
    expect(source("checker-shadow")).toContain("luma(uDarkSquare) / max(luma(uLightSquare), 1e-3)");
  });

  it("draw their fine patterns antialiased", () => {
    for (const id of ["op-art-waves", "op-art-bulge", "cafe-wall", "ouchi-float"]) expect(source(id), id).toMatch(/checkerAA\(|bandAA\(/);
  });
});

describe("relief effects", () => {
  const ids = ["relief-hex-tiles", "relief-hex-ink", "relief-paper-text", "relief-paper-waves", "relief-emboss"];
  const source = (id: string) => (getEffect(id) as ShaderEffect).source;

  it("browse under Backgrounds and are found by the words people use", () => {
    expect(categoryGroup("relief").name).toBe("Backgrounds");
    expect(findEffects({ category: "relief" }).map((e) => e.id)).toEqual(ids);
    for (const id of ids) expect(getEffect(id)!.presets?.length ?? 0, id).toBeGreaterThan(2);
    for (const word of ["hexagon", "emboss", "deboss", "paper", "letterpress", "honeycomb"]) expect(findEffects({ text: word, category: "relief" }).length, word).toBeGreaterThan(0);
  });

  it("share one light, shading and shadow march over each effect's height field", () => {
    for (const id of ["relief-hex-tiles", "relief-hex-ink", "relief-paper-text"]) {
      expect(source(id), id).toMatch(/float heightAt\(vec2 p\)/);
      for (const fn of ["reliefTrace(", "reliefShadow(", "reliefShade("]) expect(source(id), `${id} ${fn}`).toContain(fn);
      expect(effectControls(getEffect(id)!).map((c) => c.name), id).toEqual(expect.arrayContaining(["uLight", "uElevation", "uSoftness", "uTilt"]));
    }
  });

  it("raise or cut a picture's shape, and emboss a picture or video", () => {
    expect(getEffect("relief-paper-text")).toMatchObject({ video: "none" });
    expect(effectControls(getEffect("relief-paper-text")!).find((c) => c.name === "uDepthStart")).toMatchObject({ min: -1, max: 1 });
    expect(getEffect("relief-emboss")).toMatchObject({ video: "filter" });
    expect(effectInputs(getEffect("relief-emboss")!).accepts).toContain("video");
  });

  it("key everything random per tile on a whole-number tile id, so no tile splits along the grid's seams", () => {
    for (const id of ["relief-hex-tiles", "relief-hex-ink"]) {
      // A tile's centre comes out a hair different either side of a seam: hashing it split tiles in two.
      expect(source(id), id).not.toMatch(/hash12\((c|h\.zw)\s*\+/);
      expect(source(id), id).toContain("hash12(hexId(c) + 13.0)");
    }
    // Whether an ink tile is black is judged at its centre, not per pixel.
    expect(source("relief-hex-ink")).toContain("dot(h.zw / uCells, dir)");
  });

  it("loop their motion seamlessly", () => {
    expect(getEffect("relief-hex-tiles")).toMatchObject({ loop: 8 });
    expect(getEffect("relief-hex-ink")).toMatchObject({ loop: 8 });
    expect(getEffect("relief-paper-waves")).toMatchObject({ loop: 10 });
    // Every time term turns a whole number of times over the loop: the tiles' wave twice in 8 s, the paper waves once in 10 s.
    expect(source("relief-hex-tiles")).toContain("iTime * uSpeed / 4.0");
    expect(source("relief-paper-waves")).toContain("iTime * uSpeed / 10.0");
  });
});

/** Every preset sets every control of its look (all but the picture and its backdrop), so it does not change when the defaults do. */
function expectCompletePresets(effect: ShaderEffect) {
  const names = effectControls(effect).filter((c) => c.type !== "sampler2D" && !c.name.startsWith("uBackdrop")).map((c) => c.name);
  for (const preset of effect.presets!) expect(Object.keys(preset.values).sort(), preset.name).toEqual(expect.arrayContaining(names));
}

describe("grade effects", () => {
  const grade = () => getEffect("colour-grade") as ShaderEffect;

  it("browse under Pictures, filter video and are found by the words people use", () => {
    expect(categoryGroup("grade").name).toBe("Pictures");
    expect(findEffects({ category: "grade" }).map((e) => e.id).sort()).toEqual(["colour-grade", "film-emulation", "image-lut-grade"]);
    expect(grade()).toMatchObject({ video: "filter" });
    expect(effectInputs(grade()).accepts).toEqual(expect.arrayContaining(["image", "video"]));
    for (const word of ["grade", "grading", "teal", "lut", "white-balance", "split-toning"]) expect(findEffects({ text: word, category: "grade" }).map((e) => e.id), word).toContain("colour-grade");
  });

  it("shows a grade by default, has a Neutral preset that leaves the picture alone, and looks that say their whole grade", () => {
    const neutral = {
      uAmount: 1, uExposure: 0, uTemperature: 0, uTint: 0, uContrast: 1, uShoulder: 0, uLift: [0, 0, 0], uGamma: [1, 1, 1], uGain: [1, 1, 1],
      uFade: 0, uSaturation: 1, uVibrance: 0, uGreenHue: 0, uGreenSat: 0, uBlueHue: 0, uBlueSat: 0, uSplit: 0, uSkinProtect: 0,
    };
    // Applied as it comes, it grades (teal and orange), as every other effect does something.
    expect(effectDefaults(grade())).toMatchObject({ uContrast: 1.15, uSplit: 0.7, uSkinProtect: 0.8 });
    expect(effectDefaults(grade())).not.toMatchObject(neutral);
    expect(effectDefaults(grade(), { preset: "Neutral (no grade)" })).toMatchObject(neutral);
    const names = grade().presets!.map((p) => p.name);
    expect(names.length).toBeGreaterThanOrEqual(13);
    for (const look of ["Neutral (no grade)", "Teal and orange", "Golden hour", "Cross-processed", "Noir"]) expect(names).toContain(look);
    expectCompletePresets(grade());
  });

  it("show the picture before the grade beside it in previews: a before of declared controls, in range", () => {
    expect(Object.fromEntries(findEffects({ category: "grade" }).map((e) => [e.id, (e as ShaderEffect).before]))).toEqual({
      "colour-grade": { uAmount: 0 },
      "film-emulation": { uAmount: 0 },
      "image-lut-grade": { uIntensity: 0 },
    });
    for (const effect of SHADER_EFFECTS.filter((e) => e.before)) {
      const controls = effectControls(effect);
      for (const [name, value] of Object.entries(effect.before!)) {
        const control = controls.find((c) => c.name === name);
        expect(control, `${effect.id}: ${name}`).toBeDefined();
        expect(control!.type, `${effect.id}: ${name}`).not.toBe("sampler2D");
        expect(checkControlValue(control!, value).ok, `${effect.id}: ${name}`).toBe(true);
      }
    }
  });

  it("grades in linear light and Oklab with the exact sRGB curve, not a gamma shortcut", () => {
    const source = grade().source;
    for (const fn of ["vec3 srgbToLinear(", "vec3 linearToSrgb(", "vec3 linearToOklab(", "vec3 oklabToLinear(", "float hueBand("]) expect(source).toContain(fn);
    expect(source).not.toContain("pow(max(c, 0.0), vec3(2.2))");
  });

  it("refuses values outside a control's range", () => {
    const controls = effectControls(grade());
    const control = (name: string) => controls.find((c) => c.name === name)!;
    expect(checkControlValue(control("uExposure"), 4).ok).toBe(false);
    expect(checkControlValue(control("uGamma"), [0.2, 1, 1]).ok).toBe(false);
    expect(checkControlValue(control("uLift"), [0.1, 0, -0.1]).ok).toBe(true);
  });

  describe("film emulation", () => {
    const film = () => getEffect("film-emulation") as ShaderEffect;

    it("filters video and is found by the words people use for film stocks", () => {
      expect(film()).toMatchObject({ category: "grade", video: "filter" });
      expect(effectInputs(film()).accepts).toEqual(expect.arrayContaining(["image", "video"]));
      for (const word of ["film", "film-stock", "halation", "grain", "analog", "black-and-white"]) expect(findEffects({ text: word, category: "grade" }).map((e) => e.id), word).toContain("film-emulation");
    });

    it("works in linear light and log exposure, with a curve per dye layer and grain that can hold still", () => {
      const source = film().source;
      for (const fn of ["vec3 srgbToLinear(", "vec3 filmCurve(", "log2(max(lin, 1e-6) / 0.18)", "uGrainMoves ? floor(iTime * 24.0)"]) expect(source).toContain(fn);
    });

    it("has stocks as presets, colour and black and white, each within its controls", () => {
      const presets = film().presets!;
      const names = presets.map((p) => p.name);
      expect(names.length).toBeGreaterThanOrEqual(10);
      for (const stock of ["Warm portrait negative", "Vivid slide", "Tungsten night", "Super 8", "Classic black and white"]) expect(names).toContain(stock);
      const controls = effectControls(film());
      for (const preset of presets) {
        for (const [name, value] of Object.entries(preset.values)) {
          const control = controls.find((c) => c.name === name);
          expect(control, `${preset.name}: ${name}`).toBeDefined();
          expect(checkControlValue(control!, value).ok, `${preset.name}: ${name}`).toBe(true);
        }
      }
      expect(presets.filter((p) => p.values.uSaturation === 0).length).toBeGreaterThanOrEqual(3);
      expectCompletePresets(film());
    });

    it("looks like film as it comes: grain, halation and a warm, rich negative", () => {
      expect(effectDefaults(film())).toMatchObject({ uGrain: 0.35, uHalation: 0.35, uDyeCoupling: 0.35, uLayerBalance: [0.12, 0.08, -0.15] });
    });

    it("refuses values outside a control's range", () => {
      const controls = effectControls(film());
      const control = (name: string) => controls.find((c) => c.name === name)!;
      expect(checkControlValue(control("uGrainSize"), 8).ok).toBe(false);
      expect(checkControlValue(control("uLayerBalance"), [2, 0, 0]).ok).toBe(false);
      expect(checkControlValue(control("uLayerContrast"), [1.1, 1, 0.9]).ok).toBe(true);
    });
  });
});

describe("shadow effects", () => {
  const shadows = findEffects({ category: "shadow" });
  const shaders = ["long-shadow", "drop-shadow-lift", "light-sweep-shadows", "contact-shadow", "window-shadows", "shadow-puppets"];

  it("has the long, lifting, swept, contact, window and puppet shadows and the lift card, all tagged", () => {
    const ids = shadows.map((e) => e.id);
    for (const id of [...shaders, "lift-card"]) expect(ids).toContain(id);
    for (const effect of shadows) expect(effect.tags).toContain("shadow");
  });

  it("say how their pictures suit video, draw opaque and read the pointer from the built-in", () => {
    const video: Record<string, string | undefined> = { "long-shadow": "none", "drop-shadow-lift": "none", "window-shadows": "filter" };
    for (const id of shaders) {
      const effect = getEffect(id)!;
      if (effect.kind !== "shader") throw new Error("shader expected");
      expect(effect.video, id).toBe(video[id]);
      expect(effect.transparent ?? false, id).toBe(false);
      expect(effect.source, id).not.toMatch(/uniform\s+vec4\s+(iPointer|iClicks|iTrail)/);
    }
    for (const id of ["drop-shadow-lift", "light-sweep-shadows"]) {
      const effect = getEffect(id)!;
      expect(effect.kind === "shader" && effect.source, id).toMatch(/\biPointer\b/);
    }
    expect(effectControls(getEffect("drop-shadow-lift")!).map((c) => c.name)).toContain("uDemo");
  });

  it("switch between their shapes and patterns", () => {
    expect(effectControls(getEffect("shadow-puppets")!).find((c) => c.name === "uPuppet")).toMatchObject({ type: "int", min: 0, max: 2 });
    expect(effectControls(getEffect("window-shadows")!).find((c) => c.name === "uPattern")).toMatchObject({ type: "int", min: 0, max: 1 });
    expect(effectControls(getEffect("contact-shadow")!).find((c) => c.name === "uShape")).toMatchObject({ type: "int", min: 0, max: 2 });
  });

  it("lift card rises on hover with any title", () => {
    const effect = getEffect("lift-card")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    expect(effect.trigger).toBe("hover");
    for (const title of ["", "A", "A much longer card title that goes on & on <with> markup", "Café 日本 🎉"]) {
      const motion = renderVectorEffect(effect, { title });
      expect(svgMotionIssues(motion), title).toEqual([]);
      expect(JSON.stringify(motion), title).not.toMatch(/\{\{|NaN|undefined/);
      for (const [, id] of motion.svg.matchAll(/\sid="([^"]+)"/g)) expect(id).toMatch(/^liftCard/);
    }
    const motion = renderVectorEffect(effect, {});
    const frame = (ms: number) => JSON.stringify([...svgFrame(motion.animate!, [], ms)].sort());
    expect(frame(svgDuration(motion))).not.toBe(frame(0));
    expect(frame(svgDuration(motion))).toContain("scale(1.02)");
  });
});

describe("lighting effects", () => {
  const lighting = findEffects({ category: "lighting" });
  const shaders = ["relight", "point-light", "studio-lighting", "time-of-day", "gobo-projection", "neon-spill", "candlelight", "pool-caustics", "party-lights"];

  it("has the relights, lamps, gobos, neon, candles, caustics, party lights and the lamp switch, all tagged", () => {
    expect(lighting.map((e) => e.id)).toEqual(expect.arrayContaining([...shaders, "lamp-switch"]));
    for (const effect of lighting) expect(effect.tags, effect.id).toContain("lighting");
    for (const effect of lighting) expect(effect.presets?.length ?? 0, effect.id).toBeGreaterThan(0);
    expect(EFFECT_CATEGORIES.indexOf("lighting")).toBe(EFFECT_CATEGORIES.indexOf("light") + 1);
  });

  it("relight pictures opaque, say how they suit video, and follow the pointer from the built-in", () => {
    for (const id of shaders) {
      const effect = getEffect(id)!;
      if (effect.kind !== "shader") throw new Error("shader expected");
      expect(effect.video, id).toBe(id === "point-light" ? "interactive" : "filter");
      expect(effect.transparent ?? false, id).toBe(false);
      expect(effectControls(effect).find((c) => c.name === "uImage"), id).toMatchObject({ type: "sampler2D" });
      expect(effect.source, id).not.toMatch(/uniform\s+vec4\s+(iPointer|iClicks|iTrail)/);
    }
    const point = getEffect("point-light")!;
    expect(point.kind === "shader" && point.source).toMatch(/\biPointer\b/);
  });

  it("gobo projection picks a pattern or the gobo image, text by default", () => {
    const gobo = getEffect("gobo-projection")!;
    expect(effectControls(gobo).find((c) => c.name === "uPattern")).toMatchObject({ type: "int", min: 0, max: 4 });
    expect(effectDefaults(gobo).uGobo).toBe(textImage("LIGHTS"));
  });

  it("lamp switch turns on with its first click and back off with its second, its ids prefixed", () => {
    const effect = getEffect("lamp-switch")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    expect(effect.trigger).toBe("click");
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    expect(motion.animate!.every((a) => a.step === 1 || a.step === 2)).toBe(true);
    for (const [, id] of motion.svg.matchAll(/\sid="([^"]+)"/g)) expect(id).toMatch(/^lampSwitch/);
    const at = (clicks: number[], ms: number) => JSON.stringify([...svgFrame(motion.animate!, clicks, ms)].sort());
    const start = at([], 0);
    expect(at([0], 5000)).not.toBe(start);
    expect(at([0, 5000], 10000)).toBe(start);
  });
});

describe("duotone", () => {
  it("only maps colours: no glare and no motion of its own (glare-sweep adds it back)", () => {
    const duotone = getEffect("image-duotone")!;
    if (duotone.kind !== "shader") throw new Error("shader expected");
    expect(duotone.source).not.toMatch(/\biTime\b|uSweep/);
    expect(effectControls(duotone).map((c) => c.name)).not.toContain("uSweep");
    expect(getEffect("glare-sweep")).toMatchObject({ category: "overlay", transparent: true });
  });
});

describe("glare sweep", () => {
  it("is duotone's old light sweep on its own: the same band, the same speed and strength by default", () => {
    const glare = getEffect("glare-sweep")!;
    if (glare.kind !== "shader") throw new Error("shader expected");
    expect(glare.source).toContain("exp(-pow((uv.x + uv.y * uTilt - fract(iTime * uSpeed) * 2.0 + 0.4) * uSharpness, 2.0))");
    expect(effectDefaults(glare)).toMatchObject({ uStrength: 0.3, uSpeed: 0.15, uTilt: 0.4, uSharpness: 6, uColor: [1, 1, 1] });
    expect(glare.loop).toBeCloseTo(1 / 0.15);
    expect(effectInputs(glare)).toMatchObject({ accepts: [], transparent: true, interactions: [] });
  });
});

describe("audio effects", () => {
  const audio = findEffects({ category: "audio" });

  it("has the bars, ring, waveform, pulse, particles, plasma, vinyl and the scenes", () => {
    expect(audio.map((e) => e.id)).toEqual([
      "spectrum-bars",
      "circular-spectrum",
      "waveform-line",
      "bass-pulse",
      "audio-particles",
      "audio-plasma",
      "vinyl",
      "black-hole-spectrum",
      "cymatics",
      "liquid-chrome",
      "aurora-curtain",
      "neon-skyline",
      "fractal-pulse",
      "ferrofluid-spikes",
      "saturn-rings",
      "solar-prominence",
      "plasma-globe",
      "pulsar",
      "nebula-pillars",
      "black-hole-silhouette",
      "arcane-sigil",
      "spell-trace",
      "ripple-dot",
      "slop-eq",
      "slop-splash",
      "slop-turntable",
      "slop-voice-blob",
    ]);
  });

  it.each(audio.map((e) => [e.id, e] as const))("%s hears sound, plays a demo when silent, and is not tagged interactive", (_, effect) => {
    if (effect.kind !== "shader") throw new Error("shader expected");
    expect(effectInputs(effect).accepts).toContain("audio");
    expect(effect.tags).toContain("audio");
    expect(effect.tags).not.toContain("interactive");
    expect(effect.source).not.toMatch(/uniform\s+\w+\s+(iAudio|iSpectrum|iBeat)\b/);
    // The demo plays only with no audio at all: iBeat and iAudio both 0.
    expect(effect.source).toContain("iBeat == 0.0 && dot(iAudio, iAudio) == 0.0");
    expect(effectControls(effect).find((c) => c.name === "uDemo")).toMatchObject({ type: "bool", default: true });
  });

  it("finds them by what they take", () => {
    expect(findEffects({ accepts: ["audio"] }).map((e) => e.id).sort()).toEqual([...audio.map((e) => e.id), "disco-floor", "laser-show"].sort());
    expect(findEffects({ accepts: ["audio", "image"] }).map((e) => e.id)).toEqual(["circular-spectrum", "bass-pulse", "vinyl", "black-hole-silhouette", "arcane-sigil", "spell-trace"]);
    expect(findEffects({ accepts: ["audio", "mask"] }).map((e) => e.id)).toEqual(["black-hole-silhouette", "arcane-sigil", "spell-trace"]);
  });
});

describe("disco light effects", () => {
  const ids = ["disco-ball", "mirror-ball-flecks", "disco-floor", "laser-show"] as const;

  it.each(ids)("%s shares the disco mood presets and palette/speed/brightness/haze controls", (id) => {
    const effect = getEffect(id);
    expect(effect).toBeDefined();
    if (!effect || effect.kind !== "shader") throw new Error(`Expected shader effect ${id}`);
    const controlNames = effectControls(effect).map((c) => c.name);
    expect(controlNames).toEqual(expect.arrayContaining(["uColorA", "uColorB", "uColorC", "uSpeed", "uBrightness", "uHaze"]));
    const presetNames = (effect.presets ?? []).map((p) => p.name);
    expect(presetNames).toEqual(expect.arrayContaining(["70s gold", "Neon club", "Pastel roller rink"]));
  });

  it("wires audio reactivity on disco-floor and laser-show and keeps flashing gentle by default", () => {
    const floor = getEffect("disco-floor")!;
    const lasers = getEffect("laser-show")!;
    expect(effectInputs(floor).accepts).toContain("audio");
    expect(effectInputs(lasers).accepts).toContain("audio");
    expect(effectDefaults(lasers).uStrobe).toBe(0);
    expect(effectDefaults(lasers).uBackgroundAlpha).toBe(0);
    expect(effectDefaults(getEffect("mirror-ball-flecks")!).uBackgroundAlpha).toBe(0);
  });
});

describe("scroll effects", () => {
  const scroll = findEffects({ category: "scroll" });

  it("has the shaders and the vector effects", () => {
    expect(scroll.map((e) => e.id)).toEqual([
      "scroll-reveal",
      "parallax-layers",
      "scroll-progress-glow",
      "scroll-velocity-blur",
      "scroll-zoom",
      "scroll-mask-expand",
      "scroll-tilt",
      "scroll-compare",
      "scroll-draw",
      "scroll-counter",
      "scroll-steps",
      "scroll-text-highlight",
    ]);
  });

  it.each(scroll.map((e) => [e.id, e] as const))("%s follows the scroll and is tagged for it", (_, effect) => {
    expect(effectInputs(effect).interactions).toEqual(["scroll"]);
    expect(effect.tags).toEqual(expect.arrayContaining(["interactive", "scroll"]));
    if (effect.kind === "vector") expect(effect.trigger).toBe("scroll");
    else if (effect.kind === "shader") {
      expect(effect.source).toContain("dot(iScroll, iScroll) == 0.0");
      expect(effectControls(effect).find((c) => c.name === "uDemo")).toMatchObject({ type: "bool", default: true });
    }
  });

  it("prefixes every vector id with the effect's name, and scrubs from start to end", () => {
    for (const [id, prefix] of [
      ["scroll-draw", "scrollDraw"],
      ["scroll-counter", "scrollCounter"],
      ["scroll-steps", "scrollSteps"],
      ["scroll-text-highlight", "scrollTextHighlight"],
    ] as const) {
      const effect = getEffect(id) as VectorEffect;
      const motion = renderVectorEffect(effect, effectDefaults(effect));
      for (const [, name] of motion.svg.matchAll(/\sid="([^"]+)"/g)) expect(name, id).toMatch(new RegExp(`^${prefix}`));
      expect(motion.svg).not.toMatch(/<animate|<set\b/);
      const end = JSON.stringify([...svgFrame(motion.animate!, [], svgDuration(motion))]);
      expect(end).not.toBe(JSON.stringify([...svgFrame(motion.animate!, [], 0)]));
    }
    const counter = renderVectorEffect(getEffect("scroll-counter") as VectorEffect, { value: 12.5, decimals: 1, prefix: "$", suffix: "M" });
    expect(counter.animate![0]).toMatchObject({ count: [0, 12.5], decimals: 1, format: "$" + "{n}M" });
    expect(effectInputs(getEffect("scroll-draw")!).accepts).toEqual(["path"]);
  });

  it("marks the overlays transparent", () => {
    for (const id of ["scroll-reveal", "scroll-progress-glow", "scroll-mask-expand", "scroll-tilt"]) {
      expect(getEffect(id)).toMatchObject({ transparent: true });
    }
  });

  it("scroll-text-highlight supports currentColor, font inherit, inline mode, byLines, and svgAnimatedMarkup", () => {
    const effect = getEffect("scroll-text-highlight") as VectorEffect;
    const colours = effectControls(effect).filter((c) => c.color);
    const curValues = effectDefaults(effect, { values: Object.fromEntries(colours.map((c) => [c.name, "currentColor"])) });
    const curMotion = renderVectorEffect(effect, curValues);
    expect(curMotion.svg).toContain('"currentColor"');
    expect(curMotion.svg).not.toMatch(/#[0-9a-f]{6}"/i);

    const inlineMotion = renderVectorEffect(effect, { inline: true, font: "inherit", weight: 300 });
    expect(inlineMotion.svg).toMatch(/^<svg viewBox="[\d.-]+ [\d.-]+ [\d.]+ [\d.]+" overflow="visible"/);
    expect(inlineMotion.svg).toContain('font-family="inherit"');
    expect(inlineMotion.svg).toContain('font-weight="300"');

    const byLinesMotion = renderVectorEffect(effect, { byLines: true, text: "First line words here\nSecond line words here", accentStyle: 2 });
    expect(svgDuration(byLinesMotion)).toBe(1000);
    expect(svgAnimatedMarkup(byLinesMotion)).toContain("<svg");
  });

  it("scroll-compare exposes two image slots and binds subjects in order", () => {
    const effect = getEffect("scroll-compare") as ShaderEffect;
    const samplers = effectControls(effect).filter((c) => c.type === "sampler2D");
    expect(samplers.map((p) => p.name)).toEqual(["uImage", "uAfter"]);
    const values = subjectValues(effect, [{ image: "before.png" }, { image: "after.png" }]);
    expect(values.values.uImage).toBe("before.png");
    expect(values.values.uAfter).toBe("after.png");
  });

  it("scroll-compare starts on Before and ends on After, Before on the left or top of the divider", () => {
    const source = (getEffect("scroll-compare") as ShaderEffect).source;
    const main = source.slice(source.indexOf("void mainImage"));
    // The shader's own expressions, which this mirrors on the CPU.
    expect(main).toContain("vec2 dir = uDirection == 0 ? vec2(1.0, 0.0) : vec2(0.0, -1.0);");
    expect(main).toContain("float splitPos = mix(halfSpan, -halfSpan, r);");
    expect(main).toContain("float d = dot(p, dir) - splitPos;");
    expect(main).toContain("float side = smoothstep(-feather, feather, d);");
    expect(main).toContain("mix(pictureCoverRGBA(uImage, uv), pictureCoverRGBA(uAfter, uv), side)");
    const aspect = 16 / 9;
    const mix = (a: number, b: number, t: number) => a + (b - a) * t;
    // How much After shows at p (centred, in canvas heights), 0 Before to 1 After.
    const after = (p: [number, number], r: number, direction: 0 | 1) => {
      const dir = direction === 0 ? [1, 0] : [0, -1];
      const halfSpan = Math.abs(dir[0]) * 0.5 * aspect + Math.abs(dir[1]) * 0.5;
      const d = p[0] * dir[0] + p[1] * dir[1] - mix(halfSpan, -halfSpan, r);
      return d > 0 ? 1 : 0;
    };
    const inset = 0.49;
    const corners: [number, number][] = [[-inset * aspect, -inset], [-inset * aspect, inset], [inset * aspect, -inset], [inset * aspect, inset]];
    for (const direction of [0, 1] as const) {
      for (const c of corners) {
        expect(after(c, 0, direction), `start, direction ${direction}`).toBe(0);
        expect(after(c, 1, direction), `end, direction ${direction}`).toBe(1);
      }
    }
    // Halfway: Before on the left (horizontal) or top (vertical), After on the other side.
    expect(after([-0.4 * aspect, 0], 0.5, 0)).toBe(0);
    expect(after([0.4 * aspect, 0], 0.5, 0)).toBe(1);
    expect(after([0, 0.4], 0.5, 1)).toBe(0);
    expect(after([0, -0.4], 0.5, 1)).toBe(1);
  });

  it("scroll-text-highlight matches highlights in any script, ignoring punctuation on both sides", () => {
    const effect = getEffect("scroll-text-highlight") as VectorEffect;
    const marked = (text: string, highlight: string) => {
      const out = effect.derived!(effectDefaults(effect, { values: { text, highlight, accentStyle: 1 } }));
      return text.split(/\s+/).map((_, i) => Number(out[`markTo${i}`]) > 0);
    };
    expect(marked("Un café, s'il vous plaît.", "Café")).toEqual([false, true, false, false, false]);
    expect(marked("We ship every week, rain or shine.", "every week,")).toEqual([false, false, true, true, false, false, false]);
    expect(marked("Ünïcode wörds — «quoted»!", "«ünïcode», QUOTED")).toEqual([true, false, false, true]);
  });

  it("scroll-text-highlight keeps a currentColor pill faint so the word shows through", () => {
    const effect = getEffect("scroll-text-highlight") as VectorEffect;
    const both = effect.derived!(effectDefaults(effect, { values: { accent: "currentColor", ink: "currentColor", accentStyle: 1 } }));
    expect(Number(both.markOpacity)).toBeLessThan(0.5);
    const coloured = effect.derived!(effectDefaults(effect, { values: { accentStyle: 1 } }));
    expect(coloured.markOpacity).toBe(0.88);
    const inline = effect.derived!(effectDefaults(effect, { values: { inline: true } }));
    expect(inline.overhang).toBe("0.16 0.16 0.28 0.16");
  });
});

describe("ui effects", () => {
  const ui = findEffects({ category: "ui" });
  const shaders = ["border-beam", "gradient-border", "meteors", "background-beams", "grid-spotlight", "dot-grid", "glass-card", "liquid-glass", "noise-grain-bg", "dichroic-glass", "metal-card", "card-spotlight", "agent-working-border", "change-pulse", "arcane-block-transform", "radial-grid-wake"];
  const vectors = ["marquee", "number-ticker", "animated-badge", "app-window", "swipe-stack", "pack-opening", "ai-prompt-bar", "insight-cards", "detail-panel", "logo-cloud", "bubble-menu", "code-diff", "code-block", "t-minus-countdown", "bezier-pen", "color-grade-curves", "palette-board", "hanko-stamp"];
  const render = (id: string, values: Record<string, unknown> = {}) => {
    const effect = getEffect(id)!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    return renderVectorEffect(effect, values as never);
  };

  it("has the frames, backgrounds, glass and the marquee, ticker and badge, all tagged and with presets", () => {
    // The border beam runs round any path, so it is browsed under paths.
    expect(ui.map((e) => e.id).sort()).toEqual([...shaders, ...vectors].filter((id) => id !== "border-beam").sort());
    for (const effect of ui) {
      expect(effect.tags, effect.id).toContain("ui");
      expect(effect.presets?.length ?? 0, effect.id).toBeGreaterThan(1);
    }
  });

  it("draws the frames and meteors over the page, says how the glass takes video, and follows the pointer with an idle demo", () => {
    for (const id of ["border-beam", "gradient-border", "meteors"]) expect(getEffect(id), id).toMatchObject({ transparent: true });
    for (const id of ["background-beams", "grid-spotlight", "dot-grid", "noise-grain-bg", "glass-card", "liquid-glass"]) expect(getEffect(id), id).not.toHaveProperty("transparent");
    expect(getEffect("glass-card")).toMatchObject({ video: "filter" });
    expect(getEffect("liquid-glass")).toMatchObject({ video: "interactive" });
    for (const id of ["grid-spotlight", "dot-grid", "liquid-glass"]) {
      expect(effectInputs(getEffect(id)!).interactions, id).toEqual(["hover", "pointer"]);
      expect(effectDefaults(getEffect(id)!).uDemo, id).toBe(true);
    }
  });

  it("prefixes every vector id with the effect's name", () => {
    for (const [id, prefix] of [["marquee", "marquee"], ["number-ticker", "numberTicker"], ["animated-badge", "animatedBadge"], ["swipe-stack", "swipeStack"], ["pack-opening", "packOpening"], ["ai-prompt-bar", "aiPromptBar"], ["insight-cards", "insightCards"], ["detail-panel", "detailPanel"], ["logo-cloud", "logoCloud"], ["bubble-menu", "bubbleMenu"], ["code-diff", "codeDiff"], ["code-block", "codeBlock"], ["t-minus-countdown", "tMinusCountdown"]] as const)
      for (const [, name] of render(id).svg.matchAll(/\sid="([^"]+)"/g)) expect(name, id).toMatch(new RegExp(`^${prefix}`));
  });

  it("swipe stack shows its first card until the first swipe and comes round to it after three", () => {
    const motion = render("swipe-stack");
    const frame = (ms: number) => [...svgFrame(motion.animate!, [], ms)].sort();
    const top = (ms: number) => frame(ms).filter(([id, f]) => /^swipeStackFront\d$/.test(id) && String(f.attrs.opacity) === "1").map(([id]) => id);
    expect(top(0)).toEqual(["swipeStackFront0"]);
    expect(JSON.stringify(frame(400))).toBe(JSON.stringify(frame(0)));
    expect(top(2000)).toEqual(["swipeStackFront1"]);
    expect(JSON.stringify(frame(svgDuration(motion)))).toBe(JSON.stringify(frame(0)));
  });

  it("AI prompt bar types its request after the placeholder, presses send once it is written, and never reuses an id", () => {
    const motion = render("ai-prompt-bar");
    const ids = [...motion.svg.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
    const frame = (ms: number) => new Map(svgFrame(motion.animate!, [], ms));
    const typed = (ms: number) => frame(ms).get("aiPromptBarText");
    // Before typing: the placeholder shows and the empty field has no caret.
    expect(typed(200)?.attrs.opacity).toBe("0");
    expect(frame(200).get("aiPromptBarHint")?.attrs.opacity).toBe("0.45");
    const write = motion.animate!.find((a) => a.id === "aiPromptBarText" && a.write)!;
    const sent = motion.animate!.find((a) => a.id === "aiPromptBarSendLit")!;
    expect(Number(write.delay) + Number(write.ms)).toBeLessThan(Number(sent.delay));
    expect(typed(Number(write.delay) + Number(write.ms) / 2)?.text).toMatch(/^Analyse .*\|$/);
    expect(typed(Number(sent.delay))?.text).toBe("Analyse Federal Decree-Law No. 45 of 2021 in healthcare");
    // A request too long for the field is cut short with an ellipsis, and types for longer.
    const long = render("ai-prompt-bar", { prompt: "word ".repeat(60) });
    const longWrite = long.animate!.find((a) => a.id === "aiPromptBarText" && a.write)!;
    expect(String(longWrite.write)).toMatch(/\u2026$/);
    expect(Number(longWrite.ms)).toBeGreaterThan(Number(write.ms));
  });

  it("insight cards wrap each summary to two lines, flag only the chosen finding, and keep counts in range", () => {
    expect(wrapText("one two three", 400, 9, 2)).toEqual(["one two three"]);
    const long = wrapText("word ".repeat(80), 200, 9, 2);
    expect(long).toHaveLength(2);
    expect(long[1]).toMatch(/\u2026$/);
    const derive = (values: Record<string, unknown>) => {
      const all = { ...Object.fromEntries(effectControls(insightCards).map((c) => [c.name, c.default])), ...values };
      return insightCards.derived!(all as never) as Record<string, string | number>;
    };
    const d = derive({});
    expect([d.show0, d.show1, d.show2]).toEqual(["inline", "inline", "inline"]);
    expect([d.wash0, d.wash1, d.wash2]).toEqual([1, 0, 0]);
    // Out of range: no more than three findings, and a flag past the last finding lands on the last.
    const many = derive({ count: 9, flagged: 9 });
    expect(many.show2).toBe("inline");
    expect([many.wash0, many.wash1, many.wash2]).toEqual([0, 0, 1]);
    const one = derive({ count: 1, flagged: 0 });
    expect([one.show0, one.show1]).toEqual(["inline", "none"]);
    expect(one.flagShow).toBe("none");
    // Fewer findings shrink the panel and keep it centred.
    expect(Number(one.panelH)).toBeLessThan(Number(d.panelH));
    expect(Number(one.offsetY)).toBeGreaterThan(Number(d.offsetY));
    // The flag only traces round once every card is in.
    const motion = render("insight-cards");
    const lastText = Math.max(...motion.animate!.filter((a) => /^insightCardsText\d$/.test(a.id ?? "")).map((a) => Number(a.delay)));
    const flagDraw = motion.animate!.find((a) => a.id === "insightCardsFlag" && a.draw)!;
    expect(Number(flagDraw.delay)).toBeGreaterThan(lastText);
  });

  it("detail panel swings in from a shape it can morph from, and counts its stats with their prefixes and suffixes", () => {
    const derive = (values: Record<string, unknown>) => {
      const all = { ...Object.fromEntries(effectControls(detailPanel).map((c) => [c.name, c.default])), ...values };
      return detailPanel.derived!(all as never) as Record<string, string | number>;
    };
    const d = derive({});
    // The swing morphs one outline into the other, so both are drawn with the same commands.
    const commands = (path: string | number) => String(path).replace(/[^A-Z]/g, "");
    expect(commands(d.outlineOut)).toBe(commands(d.outlineIn));
    expect(d.outlineOut).not.toBe(d.outlineIn);
    const product = derive({ stats: "$4.2M,99.9%,Live,12" });
    expect([product.statVal0, product.statFmt0, product.statVal1, product.statDec1, product.statFmt2]).toEqual([4.2, "${n}M", 99.9, 1, "Live"]);
    // Long text is fitted, never left to run off the panel; an empty chip is hidden.
    const long = derive({ title: "word ".repeat(40), rating: "" });
    expect(String(long.titleText).length).toBeLessThan(80);
    expect(long.ratingShow).toBe("none");
    for (const text of ["", "x".repeat(300), "{n} & <b>"]) {
      const motion = render("detail-panel", { title: text, stats: text, statLabels: text, noteBody: text });
      expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
    }
  });

  it("marquee scrolls exactly one copy per loop, either way, for any words", () => {
    for (const values of [{}, { words: "A" }, { words: "One · Two · Three · Four · Five · Six · Seven · Eight", reverse: true, size: 30 }]) {
      const motion = render("marquee", values);
      const xs = [...motion.svg.matchAll(/<text x="([-\d.]+)"/g)].map((m) => Number(m[1]));
      const period = xs[1]! - xs[0]!;
      expect(xs.length).toBe(6);
      // The five copies after the first always reach past the right edge.
      expect(period * 5).toBeGreaterThanOrEqual(399);
      const [from, to] = motion.animate![0]!.attrs!.transform!;
      const shift = (s: string | number) => Number(/translate\(([-\d.]+)/.exec(String(s))![1]);
      expect(Math.abs(shift(to) - shift(from))).toBeCloseTo(period, 1);
      expect(svgMotionIssues(motion)).toEqual([]);
    }
  });

  it("number ticker rolls each digit to its value and keeps the rest of the format", () => {
    const motion = render("number-ticker", { value: "$12,480" });
    const end = svgFrame(motion.animate!, [], svgDuration(motion));
    const rolls = [0, 1, 2, 3, 4, 5, 6].map((i) => end.get(`numberTickerDigit${i}`)!.attrs.transform);
    expect(rolls).toEqual(["translate(0 0)", "translate(0 -704)", "translate(0 -768)", "translate(0 0)", "translate(0 -896)", "translate(0 -1152)", "translate(0 -640)"]);
    expect(motion.svg).toContain(">$</text>");
    expect(motion.svg).toContain(">,</text>");
    for (const value of ["", "98.6%", "1,234,567,890,123", "<b>&"]) {
      const m = render("number-ticker", { value });
      expect(svgMotionIssues(m)).toEqual([]);
      expect(JSON.stringify(m)).not.toMatch(/\{\{|NaN|undefined/);
    }
  });

  it("badge fits any label", () => {
    for (const label of ["A", "Early access & more", "Café 日本 🎉", ""]) {
      const m = render("animated-badge", { label });
      expect(svgMotionIssues(m)).toEqual([]);
      expect(JSON.stringify(m)).not.toMatch(/\{\{|NaN|undefined/);
    }
  });

  it("tokenizeCodeLine highlights keywords, strings, comments and numbers and truncates long lines", () => {
    const colors = { ink: "#E2E8F0", accent: "#60A5FA", stringColor: "#FBBF24", muted: "#64748B" };
    const tokens = tokenizeCodeLine('const n = 42; // "hi"', 40, colors);
    expect(tokens.length).toBe(10);
    expect(tokens[0]).toEqual({ text: "const", color: colors.accent });
    expect(tokens.some((t) => t.text === "42" && t.color === colors.stringColor)).toBe(true);
    expect(tokens.some((t) => t.text.includes("//") && t.color === colors.muted)).toBe(true);

    const clipped = tokenizeCodeLine("const veryLongVariableName = 'abcdefghijklmnopqrstuvwxyz0123456789';", 20, colors);
    const joined = clipped.map((t) => t.text).join("");
    expect(Array.from(joined).length).toBe(20);
    expect(joined.endsWith("…")).toBe(true);
  });

  it("code-diff strikes deletions, reveals additions, and handles XML-sensitive code safely", () => {
    const motion = render("code-diff", {
      contextBefore: "type Box<T> = { value: T };",
      before: 'const x = a < b && c > d ? "old" : "none";',
      after: 'const x = a <= b && c >= d ? "new" : "ok";',
    });
    expect(svgMotionIssues(motion)).toEqual([]);
    expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
    expect(motion.svg).toContain("&lt;T&gt;");
    expect(motion.svg).toContain("&amp;&amp;");

    const start = new Map(svgFrame(motion.animate!, [], 0));
    const end = new Map(svgFrame(motion.animate!, [], svgDuration(motion)));
    expect(Number(start.get("codeDiffStrike1")?.attrs.width)).toBe(0);
    expect(Number(end.get("codeDiffStrike1")?.attrs.width)).toBeGreaterThan(0);
    expect(Number(end.get("codeDiffRow1")?.attrs.opacity)).toBeCloseTo(0.45, 2);
    expect(Number(start.get("codeDiffLineClipRect2")?.attrs.width)).toBe(0);
    expect(Number(end.get("codeDiffLineClipRect2")?.attrs.width)).toBe(364);
    expect(Number(end.get("codeDiffStatus")?.attrs.opacity)).toBe(1);

    const frame = svgFrameMarkup(motion, { at: 500 });
    expect(frame).toContain("<svg");
    const animated = svgAnimatedMarkup(motion);
    expect(animated).toContain("<svg");
  });

  it("code-diff and code-block paint their syntax tints and signs as CSS colours", () => {
    for (const id of ["code-diff", "code-block"]) {
      const motion = render(id, { ink: [1, 1, 1], accent: [0, 0, 1], stringColor: [1, 0.5, 0], muted: [0.5, 0.5, 0.5] });
      const fills = [...motion.svg.matchAll(/<tspan fill="([^"]*)"/g)].map((m) => m[1]!);
      expect(fills.length, id).toBeGreaterThan(0);
      for (const fill of fills) expect(fill, id).toMatch(/^#[0-9a-f]{6}$/i);
      expect(new Set(fills), id).toEqual(new Set(["#ffffff", "#0000ff", "#ff8000", "#808080"].filter((c) => fills.includes(c))));
      expect(fills, id).toContain("#0000ff");
    }
    const signs = render("code-diff", { removed: [1, 0, 0], added: [0, 1, 0] }).svg;
    expect(signs).toMatch(/fill="#ff0000"[^>]*>-</);
    expect(signs).toMatch(/fill="#00ff00"[^>]*>\+</);
  });

  it("code-diff and code-block shrink, then cut, a long filename so it stays clear of the pills", () => {
    const name = "a really long path/that/keeps/going/src/components/thing.tsx";
    const diff = render("code-diff", { filename: name }).svg;
    const block = render("code-block", { filename: name }).svg;
    for (const svg of [diff, block]) expect(svg).toMatch(/\u2026<\/text>/);
    // Monospace glyphs are 0.6 em wide: the name must end before the status pill starts.
    const head = /<text x="86" y="40" font-size="([\d.]+)"[^>]*>([^<]*)<\/text>/.exec(diff)!;
    const pillX = Number(/id="codeDiffStatusBg" x="([\d.]+)"/.exec(diff)![1]);
    expect(86 + Array.from(head[2]!).length * 0.6 * Number(head[1])).toBeLessThan(pillX);
    expect(render("code-diff", { filename: "src/a.ts" }).svg).toContain(">src/a.ts</text>");
  });

  it("code-block reveals lines, toggles highlightLine spotlight, and animates copy confirmation", () => {
    const withSpotlight = render("code-block", {
      code: 'const a = 1;\nconst b = "two";\nreturn a;',
      highlightLine: 2,
    });
    expect(svgMotionIssues(withSpotlight)).toEqual([]);
    expect(JSON.stringify(withSpotlight)).not.toMatch(/\{\{|NaN|undefined/);

    const endSpot = new Map(svgFrame(withSpotlight.animate!, [], svgDuration(withSpotlight)));
    expect(Number(endSpot.get("codeBlockFocus")?.attrs.opacity)).toBe(1);
    expect(Number(endSpot.get("codeBlockRow0")?.attrs.opacity)).toBeCloseTo(0.48, 2);
    expect(Number(endSpot.get("codeBlockRow1")?.attrs.opacity)).toBe(1);
    expect(Number(endSpot.get("codeBlockCopyDone")?.attrs.opacity)).toBe(1);

    const noSpotlight = render("code-block", {
      code: 'const a = 1;\nconst b = "two";',
      highlightLine: 0,
    });
    const endNoSpot = new Map(svgFrame(noSpotlight.animate!, [], svgDuration(noSpotlight)));
    expect(Number(endNoSpot.get("codeBlockFocus")?.attrs.opacity)).toBe(0);
    expect(Number(endNoSpot.get("codeBlockRow0")?.attrs.opacity)).toBe(1);
    expect(Number(endNoSpot.get("codeBlockRow1")?.attrs.opacity)).toBe(1);
  });
});

describe("more loaders", () => {
  const ids = ["skeleton-shimmer", "progress-bar", "indeterminate-bar", "step-progress", "circle-dots-loader", "wave-bars", "hourglass", "infinity-loader", "orbit-loader", "shape-morph-loader", "riffle-shuffle"];
  const render = (id: string, values: Record<string, unknown> = {}) => {
    const effect = getEffect(id)!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    return renderVectorEffect(effect, values as never);
  };
  const frameAt = (motion: ReturnType<typeof render>, ms: number) => JSON.stringify([...svgFrame(motion.animate!, [], ms)].sort()).replace(/rotate\(360 /g, "rotate(0 "); // A whole turn ends where it starts.

  it("are vector loaders, tagged and prefixed with their names", () => {
    for (const id of ids) {
      const effect = getEffect(id)!;
      expect(effect, id).toMatchObject({ kind: "vector", category: "loader" });
      expect(effect.tags, id).toContain("loader");
      const prefix = id.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
      for (const [, name] of render(id).svg.matchAll(/\sid="([^"]+)"/g)) expect(name, id).toMatch(new RegExp(`^${prefix}`));
    }
  });

  it("loop seamlessly: each ends as it starts (the shimmer and racing bars end off the track, the progress bar fades its fill out first)", () => {
    for (const id of ids.filter((i) => !["progress-bar", "skeleton-shimmer", "indeterminate-bar"].includes(i))) {
      const motion = render(id);
      expect(frameAt(motion, svgDuration(motion)), id).toBe(frameAt(motion, 0));
      expect(frameAt(motion, svgDuration(motion) / 2), id).not.toBe(frameAt(motion, 0));
    }
    // The racing segments start and end off the track.
    const race = render("indeterminate-bar");
    for (const ms of [0, svgDuration(race)])
      for (const [, f] of svgFrame(race.animate!, [], ms)) expect(Number(f.attrs.x) + Number(f.attrs.width) <= 0 || Number(f.attrs.x) >= 240).toBe(true);
    const bar = render("progress-bar", { value: 50 });
    expect(svgFrame(bar.animate!, [], svgDuration(bar)).get("progressBarBar")!.attrs.opacity).toBe("0");
    expect(svgFrame(bar.animate!, [], 2000).get("progressBarFill")!.attrs.width).toBe("110");
  });

  it("step progress labels its steps from one text", () => {
    const motion = render("step-progress", { labels: "One · Two" });
    expect(motion.svg).toContain(">One</text>");
    expect(motion.svg).toContain(">Two</text>");
    expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
  });
});

describe("more gradients", () => {
  it("are opaque full-frame shaders with presets, taking no pictures or pointer", () => {
    for (const id of ["grainy-gradient", "stripe-gradient", "holographic-gradient", "radial-glow"]) {
      const effect = getEffect(id)!;
      expect(effect, id).toMatchObject({ kind: "shader", category: "gradient" });
      expect(effectInputs(effect), id).toMatchObject({ accepts: [], interactions: [], transparent: false });
      expect(effect.presets?.length ?? 0, id).toBeGreaterThan(1);
    }
    expect(getEffect("grainy-gradient")!.presets!.map((p) => p.name)).toContain("Stripe-like");
  });
});

describe("3d, space, weather and water effects", () => {
  const ids = (category: EffectCategory) => findEffects({ category }).map((e) => e.id);

  it("fill the new categories and add to space", () => {
    expect(ids("3d")).toEqual(["globe", "rotating-shapes", "isometric-city", "wireframe-terrain", "metaballs-3d", "torus-knot", "cover-flow", "tile-fold", "gemstone"]);
    expect(ids("weather")).toEqual(["rain-streaks", "thunderstorm", "rainbow", "wind-gust", "hail"]);
    expect(ids("water")).toEqual(["ocean-waves", "underwater-scene", "pond-ripples", "waterfall", "flowing-water", "water-reflection"]);
    for (const id of ["planet", "spiral-galaxy", "solar-system"]) expect(ids("space")).toContain(id);
  });

  it("lay the weather overlays over other content and filter pictures", () => {
    for (const id of ["rain-streaks", "wind-gust", "hail"]) expect(getEffect(id), id).toMatchObject({ transparent: true });
    for (const id of ["rainbow", "pond-ripples"]) {
      expect(getEffect(id), id).toMatchObject({ video: "filter" });
      expect(effectInputs(getEffect(id)!).accepts).toContain("video");
    }
  });

  it("streak shooting stars, a meteor shower and a comet across the sky", () => {
    for (const id of ["shooting-star", "meteor-shower", "comet"]) expect(ids("space")).toContain(id);
    // The shooting star lays over a page by default and keeps a preset for the old opaque sky.
    expect(getEffect("shooting-star")).toMatchObject({ transparent: true });
    expect(effectControls(getEffect("shooting-star")!).find((c) => c.name === "uBackgroundAlpha")).toMatchObject({ default: 0 });
    expect(getEffect("shooting-star")!.presets!.map((p) => p.name)).toContain("Night sky");
    // Clicking launches one from the pointer.
    expect(effectInputs(getEffect("shooting-star")!).interactions).toContain("click");
    for (const id of ["meteor-shower", "comet"]) expect(getEffect(id), id).not.toMatchObject({ transparent: true });
  });

  it("show the northern lights, satellites and star trails over a skyline, and a wish star icon", () => {
    for (const id of ["northern-lights", "satellite-pass", "star-trails"]) {
      expect(ids("space")).toContain(id);
      expect(effectControls(getEffect(id)!).find((c) => c.name === "uHorizon"), id).toBeDefined();
    }
    expect(getEffect("satellite-pass")!.presets!.map((p) => p.name)).toEqual(["Starlink train", "Iridium flare", "Long exposure"]);
    expect(findEffects({ category: "icon" }).map((e) => e.id)).toContain("wish-star");
    const effect = getEffect("wish-star")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    const wish = renderVectorEffect(effect, {});
    expect(wish.svg).toContain('id="wishStarRoute"');
    expect((wish.animate ?? []).some((a) => a.along === "wishStarRoute")).toBe(true);
  });

  it("let the globe be dragged and the pond take stones, with idle demos", () => {
    expect(effectInputs(getEffect("globe")!).interactions).toEqual(expect.arrayContaining(["press", "pointer"]));
    expect(effectInputs(getEffect("pond-ripples")!).interactions).toContain("click");
    for (const id of ["globe", "pond-ripples"]) {
      expect(effectControls(getEffect(id)!).find((c) => c.name === "uDemo"), id).toMatchObject({ type: "bool", default: true });
    }
  });
});

describe("fire effects", () => {
  const ids = findEffects({ category: "fire" }).map((e) => e.id);
  const skeleton = (d: unknown) => String(d).replace(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi, "#");

  it("fill the fire category, browsed under Light", () => {
    expect(ids).toEqual(["fire-border", "flaming-text", "burn-away", "fire-ring", "fireball", "campfire", "flame-icon", "match-strike"]);
    expect(categoryGroup("fire").name).toBe("Light");
  });

  it("draw the burning overlays on clear, with their background a preset away", () => {
    for (const id of ["fire-border", "flaming-text", "fire-ring", "fireball"]) {
      const effect = getEffect(id)!;
      expect(effect, id).toMatchObject({ transparent: true });
      expect(effect.tags, id).toContain("overlay");
      expect(effectDefaults(effect).uBackgroundAlpha, id).toBe(0);
      expect(effect.presets?.some((p) => p.values.uBackgroundAlpha === 1), id).toBe(true);
    }
    expect(getEffect("campfire")).not.toMatchObject({ transparent: true });
  });

  it("set words and pictures alight, burning pictures away on a loop with a still progress control", () => {
    expect(effectInputs(getEffect("flaming-text")!).accepts).toContain("text");
    expect(effectDefaults(getEffect("flaming-text")!).uText).toBe(textImage("FIRE"));
    const burn = getEffect("burn-away")!;
    expect(burn).toMatchObject({ video: "filter", loop: 8 });
    expect(effectInputs(burn).accepts).toEqual(expect.arrayContaining(["image", "video"]));
    expect(effectControls(burn).map((c) => c.name)).toEqual(expect.arrayContaining(["uAnimate", "uProgress"]));
  });

  it("flare the ring on hover and send the fireball after the pointer", () => {
    expect(effectInputs(getEffect("fire-ring")!).interactions).toContain("hover");
    const fireball = getEffect("fireball")!;
    expect(fireball.kind === "shader" && fireball.source).toMatch(/\biTrail\b/);
    expect(effectInputs(fireball).interactions).toEqual(expect.arrayContaining(["pointer"]));
  });

  it.each([["flame-icon"], ["match-strike"]])("%s tweens like with like and ends where it starts", (id) => {
    const effect = getEffect(id)!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    for (const a of motion.animate ?? []) for (const [name, [from, to]] of Object.entries(a.attrs ?? {}))
        if (!String(from).startsWith("#")) expect(skeleton(from), `${id} ${a.id} ${name}`).toBe(skeleton(to));
    const first = new Map<string, unknown>();
    const last = new Map<string, unknown>();
    const timed = [...(motion.animate ?? [])].map((a, i) => ({ a, i })).sort((x, y) => (x.a.delay ?? 0) - (y.a.delay ?? 0) || x.i - y.i);
    for (const { a } of timed)
      for (const [name, [from, to]] of Object.entries(a.attrs ?? {})) {
        const key = `${a.id}.${name}`;
        if (!first.has(key)) first.set(key, from);
        last.set(key, to);
      }
    for (const [key, value] of first) expect(last.get(key), key).toEqual(value);
  });
});

describe("hologram effects", () => {
  const ids = findEffects({ category: "hologram" }).map((e) => e.id);

  it("fill the hologram category, browsed under Light", () => {
    expect(ids).toEqual(["hologram", "hologram-text", "hologram-projector", "holo-hud", "holo-panel"]);
    expect(categoryGroup("hologram").name).toBe("Light");
  });

  it("draw the shader holograms as overlays, with their background a preset away", () => {
    for (const id of ["hologram", "hologram-text", "hologram-projector"]) {
      const effect = getEffect(id)!;
      expect(effect, id).toMatchObject({ transparent: true });
      expect(effectDefaults(effect).uBackgroundAlpha, id).toBe(0);
      expect(effect.presets?.some((p) => p.values.uBackgroundAlpha === 1), id).toBe(true);
    }
  });

  it("project pictures and video, keying out a plain background, and words", () => {
    expect(getEffect("hologram")).toMatchObject({ video: "filter" });
    expect(effectInputs(getEffect("hologram")!).accepts).toEqual(expect.arrayContaining(["image", "video"]));
    expect(effectControls(getEffect("hologram")!).find((c) => c.name === "uKey")).toMatchObject({ default: 0.6 });
    expect(effectInputs(getEffect("hologram-text")!).accepts).toContain("text");
  });

  it("loop the HUD and panel, with their words as text controls", () => {
    for (const id of ["holo-hud", "holo-panel"]) {
      const effect = getEffect(id)!;
      if (effect.kind !== "vector") throw new Error("vector expected");
      const motion = renderVectorEffect(effect, {});
      expect(motion.svg, id).toContain("feGaussianBlur");
    }
    const panel = getEffect("holo-panel")!;
    if (panel.kind !== "vector") throw new Error("vector expected");
    const motion = renderVectorEffect(panel, { title: "HELLO" });
    expect((motion.animate ?? []).find((a) => a.id === "holoPanelTitle" && a.write)).toMatchObject({ write: "HELLO" });
  });
});

describe("loaders", () => {
  const SHADERS = ["liquid-loader", "glow-ring-spinner", "metaball-loader", "flame-loader"];

  it("include shader loaders drawn on clear, with their background a preset away", () => {
    for (const id of SHADERS) {
      const effect = getEffect(id)!;
      expect(effect, id).toMatchObject({ kind: "shader", category: "loader", transparent: true });
      expect(effect.tags, id).toEqual(expect.arrayContaining(["loader", "overlay"]));
      expect(effectDefaults(effect).uBackgroundAlpha, id).toBe(0);
      expect(effect.presets?.some((p) => p.values.uBackgroundAlpha === 1), id).toBe(true);
      expect(effectInputs(effect), id).toMatchObject({ accepts: [], interactions: [] });
    }
  });

  it("loop the filling loaders, with a still progress control", () => {
    for (const id of ["liquid-loader", "flame-loader"]) {
      const effect = getEffect(id)!;
      expect(effect.kind === "shader" && effect.loop, id).toBe(6);
      expect(effectControls(effect).map((c) => c.name), id).toEqual(expect.arrayContaining(["uAnimate", "uProgress"]));
    }
  });

  it("morph the shape through square, circle and triangle and back, turning a whole turn", () => {
    const effect = getEffect("shape-morph-loader")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    const shapes = (motion.animate ?? []).filter((a) => a.id === "shapeMorphLoaderShape").map((a) => a.attrs!.d!);
    expect(shapes).toHaveLength(3);
    expect(shapes[2]![1]).toBe(shapes[0]![0]);
    expect(svgFrame(motion.animate!, [], svgDuration(motion)).get("shapeMorphLoaderTurn")!.attrs.transform).toBe("rotate(360 60 60)");
  });

  it("are browsed in their own group, gathered from the themed effects too", () => {
    expect(categoryGroup("loader").name).toBe("Loaders");
    const ids = findEffects({ group: "loaders" }).map((e) => e.id);
    for (const id of ["spinner", "progress-bar", "chomp-loader", "bubble-pop-loader", "progress-ring", "battery-charge", ...SHADERS, "hourglass", "infinity-loader", "orbit-loader", "shape-morph-loader"]) expect(ids, id).toContain(id);
    for (const id of ids) expect(getEffect(id)!.category, id).toBe("loader");
  });
});

describe("path effects", () => {
  const along = ["glass-tube", "glass-writing", "swoosh-underline", "border-beam", "text-on-path", "route", "signature"];

  it("gather every effect that moves along a path it is given under paths, tagged path (scroll draw stays with the scroll effects)", () => {
    const paths = findEffects({ category: "path" });
    for (const effect of findEffects()) {
      if (effect.kind === "shader" && effectControls(effect).some((c) => c.type === "path")) expect(effect.category, effect.id).toBe("path");
    }
    for (const id of along) expect(getEffect(id)!.category, id).toBe("path");
    for (const effect of paths) {
      expect(effect.tags, effect.id).toContain("path");
      expect(effectInputs(effect).accepts, effect.id).toContain("path");
    }
    expect(categoryGroup("path").name).toBe("Paths");
  });
});

describe("effects that build up", () => {
  it("say how long they take, so previews replay it", () => {
    const built = findEffects().filter((e) => e.kind === "shader" && e.build !== undefined);
    expect(built.map((e) => e.id)).toEqual(expect.arrayContaining(["glass-tube", "glass-writing", "light-strand-text", "wind-gust", "isometric-city"]));
    for (const effect of built) {
      if (effect.kind !== "shader") continue;
      expect(effect.build, effect.id).toBeGreaterThan(0);
      expect(effect.loop, effect.id).toBeUndefined();
      expect(effect.source, effect.id).toMatch(/\biTime\b/);
    }
  });
});

describe("category groups", () => {
  it("hold every category exactly once", () => {
    const grouped = EFFECT_CATEGORY_GROUPS.flatMap((g) => g.categories);
    expect([...grouped].sort()).toEqual([...EFFECT_CATEGORIES].sort());
    expect(new Set(EFFECT_CATEGORY_GROUPS.map((g) => g.name)).size).toBe(EFFECT_CATEGORY_GROUPS.length);
  });

  it("find a category's group and filter by it", () => {
    expect(categoryGroup("melt").name).toBe("Pictures");
    const lights = findEffects({ group: "light" });
    expect(lights.length).toBeGreaterThan(0);
    expect(lights.every((e) => categoryGroup(e.category).name === "Light")).toBe(true);
    expect(findEffects({ group: "nope" })).toEqual([]);
  });
});

describe("single picture effects", () => {
  it("recognises effects tailored to a single picture input", () => {
    expect(isSinglePictureEffect(getEffect("image-duotone")!)).toBe(true);
    expect(isSinglePictureEffect(getEffect("image-glitch")!)).toBe(true);
    expect(isSinglePictureEffect(getEffect("crt")!)).toBe(true);
    expect(isSinglePictureEffect(getEffect("image-pixelate")!)).toBe(true);

    // Procedural/gradient background effects take no image
    expect(isSinglePictureEffect(getEffect("holographic-gradient")!)).toBe(false);
    expect(isSinglePictureEffect(getEffect("aurora")!)).toBe(false);

    // Multi-image transitions take more than 1 image
    const transition = findEffects({ category: "transition" })[0];
    if (transition) {
      expect(isSinglePictureEffect(transition)).toBe(false);
    }
  });

  it("filters the catalog by singlePicture", () => {
    const single = findEffects({ singlePicture: true });
    expect(single.length).toBeGreaterThan(10);
    expect(single.every(isSinglePictureEffect)).toBe(true);

    const nonSingle = findEffects({ singlePicture: false });
    expect(nonSingle.length).toBeGreaterThan(10);
    expect(nonSingle.some(isSinglePictureEffect)).toBe(false);
    expect(single.length + nonSingle.length).toBe(EFFECTS.length);
  });
});

describe("capabilities and prompt helpers", () => {
  it("determines output capability for animated SVG vs video vs image vs vector", () => {
    const vectorEffect = EFFECTS.find((e) => e.kind === "vector")!;
    const shaderEffect = EFFECTS.find((e) => e.kind === "shader" && e.video !== "none")!;
    const stillShader = getEffect("deep-fried")!;
    const transitionEffect = getEffect("transition-claw-slash")!;
    const audioEffect = getEffect("spectrum-bars")!;

    expect(canOutputAnimatedSvg(vectorEffect)).toBe(true);
    expect(canOutputAnimatedSvg(shaderEffect)).toBe(false);

    expect(canOutputVector(vectorEffect)).toBe(true);
    expect(canOutputVector(shaderEffect)).toBe(false);
    expect(canOutputVector(undefined)).toBe(false);

    expect(canOutputVideo(vectorEffect)).toBe(false);
    expect(canOutputVideo(shaderEffect)).toBe(true);

    expect(canOutputImage(shaderEffect)).toBe(true);
    expect(canOutputImage(stillShader)).toBe(true);
    expect(canOutputImage(vectorEffect)).toBe(false);
    expect(canOutputImage(transitionEffect)).toBe(false);
    expect(canOutputImage(audioEffect)).toBe(false);
    expect(canOutputImage(undefined)).toBe(false);

    expect(isTransitionEffect(transitionEffect)).toBe(true);
    expect(isTransitionEffect(shaderEffect)).toBe(false);
    expect(isTransitionEffect(undefined)).toBe(false);

    expect(isAudioReactiveEffect(audioEffect)).toBe(true);
    expect(isAudioReactiveEffect(shaderEffect)).toBe(false);
    expect(isAudioReactiveEffect(undefined)).toBe(false);
  });

  it("filters catalog effects by output query", () => {
    const animations = findEffects({ output: "animation" });
    expect(animations.length).toBeGreaterThan(0);
    expect(animations.every((e) => canOutputAnimatedSvg(e))).toBe(true);

    const vectors = findEffects({ output: "vector" });
    expect(vectors.length).toBe(animations.length);
    expect(vectors.every((e) => canOutputVector(e))).toBe(true);

    const videos = findEffects({ output: "video" });
    expect(videos.length).toBeGreaterThan(0);
    expect(videos.every((e) => canOutputVideo(e))).toBe(true);

    const images = findEffects({ output: "image" });
    expect(images.length).toBeGreaterThan(0);
    expect(images.every((e) => canOutputImage(e))).toBe(true);
    expect(images.some((e) => e.id === "aurora")).toBe(true);
    expect(images.some((e) => e.id === "deep-fried")).toBe(true);
    expect(images.some((e) => e.id === "chrome-text")).toBe(true);
    expect(images.some((e) => e.id === "transition-claw-slash")).toBe(false);
    expect(images.some((e) => e.id === "spectrum-bars")).toBe(false);
    // Tags alone don't make an effect sound-driven: these don't read audio and make stills.
    for (const id of ["kaleidoscope", "neon-ripple", "synthwave"]) expect(isAudioReactiveEffect(getEffect(id))).toBe(false);
    expect(images.every((e) => !isTransitionEffect(e) && !isAudioReactiveEffect(e))).toBe(true);
  });

  it("identifies human-readable controls and filters internal engine uniforms", () => {
    expect(isHumanReadableControl({ name: "speed", type: "float", default: 1, min: 0, max: 2, step: 0.1, line: 0 })).toBe(true);
    expect(isHumanReadableControl({ name: "color", type: "vec3", color: true, default: [1, 0, 0], min: 0, max: 1, step: 0.01, line: 0 })).toBe(true);

    // Filtered internal uniforms & samplers
    expect(isHumanReadableControl({ name: "_internal", type: "float", default: 0, min: 0, max: 1, step: 0.1, line: 0 })).toBe(false);
    expect(isHumanReadableControl({ name: "uImage", type: "sampler2D", default: 0, min: 0, max: 1, step: 0.1, line: 0 })).toBe(false);
    expect(isHumanReadableControl({ name: "uResolution", type: "vec2", default: [0, 0], min: 0, max: 1, step: 0.1, line: 0 })).toBe(false);
    expect(isHumanReadableControl({ name: "iTime", type: "float", default: 0, min: 0, max: 1, step: 0.1, line: 0 })).toBe(false);
    expect(isHumanReadableControl({ name: "uAspect", type: "float", default: 1, min: 0, max: 1, step: 0.1, line: 0 })).toBe(false);
    expect(isHumanReadableControl({ name: "x1", type: "float", default: 0, min: 0, max: 1, step: 0.1, line: 0 })).toBe(false);
  });

  it("extracts prompt variables with options or defaults", () => {
    const effect = EFFECTS.find((e) => effectControls(e).some((c: any) => c.options && c.options.length > 0)) || EFFECTS[0];
    const vars = getPromptVariables(effect);
    expect(Array.isArray(vars)).toBe(true);
    for (const v of vars) {
      expect(v.name).toBeDefined();
      expect(v.label).toBeDefined();
      expect(v.type).toBeDefined();
    }
  });

  it("extracts reference SVG from vector effects", () => {
    const vectorEffect = EFFECTS.find((e) => e.kind === "vector")!;
    const svg = getEffectReferenceSvg(vectorEffect.id);
    expect(svg).toBeDefined();
    expect(typeof svg).toBe("string");
    expect(svg!.includes("<svg") || svg!.includes("<path") || svg!.includes("<g")).toBe(true);

    const shaderEffect = EFFECTS.find((e) => e.kind === "shader")!;
    expect(getEffectReferenceSvg(shaderEffect.id)).toBeUndefined();
    expect(getEffectReferenceSvg("non-existent-effect")).toBeUndefined();
  });

  it("identifies motion vs static effects with isMotionEffect", () => {
    expect(isMotionEffect(undefined)).toBe(false);
    const vectorEffect = EFFECTS.find((e) => e.kind === "vector")!;
    expect(isMotionEffect(vectorEffect)).toBe(true);
    expect(isMotionEffect(getEffect("image-ripple"))).toBe(true);
    expect(isMotionEffect(getEffect("image-duotone"))).toBe(false);
  });

  it("filters out image slots and sampler2D controls with nonImageEffectControls", () => {
    expect(nonImageEffectControls(undefined)).toEqual([]);
    const duotone = getEffect("image-duotone")!;
    const controls = nonImageEffectControls(duotone);
    expect(controls.length).toBeGreaterThan(0);
    expect(controls.some((c) => c.name === "uImage" || c.type === "sampler2D")).toBe(false);
    expect(controls.some((c) => c.name === "uContrast")).toBe(true);
  });

  it("strips image inputs, sample SVGs, and unknown controls with sanitizeEffectValues", () => {
    const duotone = getEffect("image-duotone")!;
    const defaults = effectDefaults(duotone);
    const sanitized = sanitizeEffectValues(duotone, {
      ...defaults,
      uContrast: 1.4,
      uImage: "https://example.com/photo.png",
      uImage2: "https://example.com/photo2.png",
      unknownControl: 42,
      nullVal: null,
    });
    expect(sanitized.uContrast).toBe(1.4);
    expect(sanitized.uImage).toBeUndefined();
    expect(sanitized.uImage2).toBeUndefined();
    expect(sanitized.unknownControl).toBeUndefined();
    expect(sanitized.nullVal).toBeUndefined();
  });
});


describe("glass and mirror effects", () => {
  const GLASS = ["glass-text", "glass-orb", "glass-blocks", "cracked-glass", "condensation-wipe", "stained-glass", "image-stained-glass", "gemstone", "prism-light", "dichroic-glass"];
  const MIRROR = ["chrome-text", "floor-reflection", "water-reflection", "infinity-mirror", "funhouse-mirror", "transition-mirror-fold"];

  it("gathers glass under one tag, with the glass looks in other categories, and mirrors under another", () => {
    const glass = findEffects({ tags: ["glass"] }).map((e) => e.id);
    for (const id of [...GLASS, "ribbed-glass", "shower-glass", "glass-card", "liquid-glass", "rain-on-glass", "glass-shatter", "magnifier"]) expect(glass, id).toContain(id);
    const mirrors = findEffects({ tags: ["reflection"] }).map((e) => e.id);
    for (const id of MIRROR) {
      expect(mirrors, id).toContain(id);
      expect(getEffect(id)!.tags, id).toContain("mirror");
    }
  });

  it("glass text takes a word and a picture behind it, and sweeps a beam of light that splits at the bevels", () => {
    const effect = getEffect("glass-text")!;
    expect(effect).toMatchObject({ category: "text", video: "filter", loop: 4 });
    const inputs = effectInputs(effect);
    expect(inputs.images.map((s) => s.wants)).toEqual(["text", "picture"]);
    expect(inputs.accepts).toEqual(expect.arrayContaining(["text", "image", "video"]));
    const defaults = effectDefaults(effect);
    expect(defaults.uText).toBe(textImage("GLASS"));
    expect(defaults).toMatchObject({ uBeam: 1, uPrism: 0.6, uSweepTime: 4 });
    expect(effect.kind === "shader" && effect.source).toContain("vec3 spectrum(float x)");
    expect(effectDefaults(effect, { preset: "Still" }).uBeam).toBe(0);
  });

  it("chrome text is made from a word alone, on a background that can be cleared", () => {
    const effect = getEffect("chrome-text")!;
    expect(effect).toMatchObject({ category: "text", video: "none" });
    expect(effectInputs(effect).images.map((s) => s.wants)).toEqual(["text"]);
    expect(effectDefaults(effect, { preset: "Gold" }).uTint).toEqual([1, 0.78, 0.38]);
    expect(effectControls(effect).find((c) => c.name === "uBackgroundAlpha")).toMatchObject({ default: 0 });
  });

  it("answer the pointer the way their tags say", () => {
    const answers = (id: string) => effectInputs(getEffect(id)!).interactions;
    expect(answers("cracked-glass")).toContain("click");
    expect(answers("condensation-wipe")).toEqual(expect.arrayContaining(["trail", "hover"]));
    expect(answers("glass-orb")).toEqual(expect.arrayContaining(["hover", "pointer"]));
    expect(answers("dichroic-glass")).toEqual(expect.arrayContaining(["hover", "pointer"]));
    for (const id of ["cracked-glass", "condensation-wipe", "glass-orb", "dichroic-glass"]) {
      expect(getEffect(id), id).toMatchObject({ video: "interactive" });
      expect(effectControls(getEffect(id)!).find((c) => c.name === "uDemo"), id).toMatchObject({ type: "bool", default: true });
    }
    for (const id of ["stained-glass", "prism-light", "gemstone", "infinity-mirror", "funhouse-mirror", "water-reflection", "floor-reflection"])
      expect(effectInputs(getEffect(id)!).interactions, id).toEqual([]);
  });

  it("the mirror fold is a transition between two pictures", () => {
    const effect = getEffect("transition-mirror-fold")!;
    expect(effect).toMatchObject({ category: "transition", video: "transition", loop: 4 });
    expect(effectControls(effect).filter((c) => c.type === "sampler2D").map((c) => c.name)).toEqual(["uFrom", "uTo"]);
  });

  it("transition-cube-spin provides 3D perspective modes, controls, and presets", () => {
    const effect = getEffect("transition-cube-spin")!;
    expect(effect).toMatchObject({ category: "transition", video: "transition", loop: 4 });
    const controls = effectControls(effect);
    expect(controls.filter((c) => c.type === "sampler2D").map((c) => c.name)).toEqual(["uFrom", "uTo"]);
    expect(controls.find((c) => c.name === "uMode")).toMatchObject({ type: "int", min: 0, max: 3, default: 0 });
    expect(controls.find((c) => c.name === "uDirection")).toMatchObject({ type: "int", min: 0, max: 3, default: 0 });
    expect(controls.find((c) => c.name === "uPerspective")).toMatchObject({ type: "float", min: 0, max: 1, default: 0.55 });
    expect(effect.presets?.map((p) => p.name)).toEqual([
      "Cube left",
      "Card flip",
      "Barn doors",
      "Swing in",
      "Flat & fast",
    ]);
    expect(effectDefaults(effect, { preset: "Card flip" }).uMode).toBe(1);
    expect(effectDefaults(effect, { preset: "Barn doors" }).uMode).toBe(2);
    expect(effectDefaults(effect, { preset: "Swing in" }).uMode).toBe(3);
  });

  it("ribbed and shower glass can split light, off by default so their look is unchanged", () => {
    for (const id of ["ribbed-glass", "shower-glass"]) {
      const effect = getEffect(id)!;
      expect(effectDefaults(effect).uDispersion, id).toBe(0);
      expect(effectDefaults(effect, { preset: "Prismatic" }).uDispersion, id).toBeGreaterThan(0.5);
    }
  });

  it("shares the spectrum helper with consumers", () => {
    expect(SPECTRUM).toMatch(/^vec3 spectrum\(float x\)/);
  });
});

describe("iridescent and neon effects", () => {
  const IDS = ["iridescent-text", "neon-fluid", "neon-worms", "molten-web", "prism-burst", "neon-warp", "iridescent-blobs"];

  it("are found together by their tags", () => {
    const found = new Set([...findEffects({ tags: ["iridescent"] }), ...findEffects({ tags: ["neon"] })].map((e) => e.id));
    for (const id of IDS.filter((id) => id !== "molten-web")) expect(found, id).toContain(id);
    expect(getEffect("molten-web")!.category).toBe("organic");
  });

  it("iridescent text is a transparent title over clear, with a background preset", () => {
    const effect = getEffect("iridescent-text")!;
    expect(effect).toMatchObject({ category: "text", video: "none", transparent: true });
    expect(effect.tags).toContain("overlay");
    expect(effectInputs(effect).images.map((s) => s.wants)).toEqual(["text"]);
    expect(effectDefaults(effect).uBackgroundAlpha).toBe(0);
    expect(effectDefaults(effect, { preset: "With background" }).uBackgroundAlpha).toBe(1);
  });

  it("the backgrounds are opaque and size their lines in pixels where they say so", () => {
    for (const id of IDS.filter((id) => id !== "iridescent-text")) expect(getEffect(id), id).not.toMatchObject({ transparent: true });
    expect(effectControls(getEffect("neon-worms")!).find((c) => c.name === "uWidth")!.label).toMatch(/px/);
    expect(effectControls(getEffect("neon-warp")!).find((c) => c.name === "uWidth")!.label).toMatch(/px/);
  });

  it("the hero backgrounds have a Light preset on a light ground, for light pages", () => {
    for (const [id, ground] of [["neon-fluid", "uBackground"], ["neon-worms", "uBackground"], ["neon-warp", "uBackground"], ["prism-burst", "uBackground"], ["molten-web", "uRock"]] as const) {
      const dark = effectDefaults(getEffect(id)!)[ground] as number[];
      const light = effectDefaults(getEffect(id)!, { preset: "Light" })[ground] as number[];
      expect(Math.min(...light), id).toBeGreaterThan(0.85);
      expect(Math.max(...dark), id).toBeLessThan(0.1);
    }
  });
});

describe("webbing effects", () => {
  const IDS = ["spider-web", "cobweb-corners", "web-shot", "plexus-web", "spider-web-loader"];

  it("are found together by their tag", () => {
    const found = findEffects({ tags: ["web"] }).map((e) => e.id);
    for (const id of IDS) expect(found, id).toContain(id);
  });

  it("draws the cobwebs and web shot as transparent overlays, the backgrounds opaque", () => {
    for (const id of ["cobweb-corners", "web-shot"]) expect(getEffect(id), id).toMatchObject({ transparent: true });
    for (const id of ["spider-web", "plexus-web"]) expect(getEffect(id), id).not.toMatchObject({ transparent: true });
  });

  it("shoots a web at every click, with an idle demo", () => {
    const effect = getEffect("web-shot")!;
    expect(effect.kind === "shader" && effect.source).toMatch(/\biClicks\[/);
    expect(effectDefaults(effect).uDemo).toBe(true);
  });

  it("the backgrounds have a Light preset on a light ground", () => {
    for (const id of ["spider-web", "plexus-web"]) {
      expect(Math.max(...(effectDefaults(getEffect(id)!).uBackground as number[])), id).toBeLessThan(0.1);
      expect(Math.min(...(effectDefaults(getEffect(id)!, { preset: "Light" }).uBackground as number[])), id).toBeGreaterThan(0.85);
    }
  });

  it("the loader weaves, drops its spider and leaves the frame as empty as it found it", () => {
    const effect = getEffect("spider-web-loader")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    expect(svgMotionIssues(motion)).toEqual([]);
    expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
    const end = svgDuration(motion);
    const frame = (ms: number) => svgFrame(motion.animate!, [], ms);
    expect(frame(0).get("spider")!.attrs.transform).toBe(frame(end).get("spider")!.attrs.transform);
    expect(frame(1800).get("spider")!.attrs.transform).not.toBe(frame(0).get("spider")!.attrs.transform);
    expect(Number(frame(end).get("web")!.attrs.opacity)).toBe(0);
  });
});

describe("promo effects", () => {
  const IDS = ["orbit-swoosh", "tick-ring-burst", "swoosh-underline", "knockout-wipe", "before-after", "slime-drop", "app-window"];
  const OVERLAYS = ["orbit-swoosh", "tick-ring-burst", "swoosh-underline"];

  it("are found together by their tag", () => {
    const found = findEffects({ tags: ["promo"] }).map((e) => e.id);
    for (const id of IDS) expect(found, id).toContain(id);
  });

  it("draws the title accents as clear overlays, with a cream background a preset away", () => {
    for (const id of OVERLAYS) {
      const effect = getEffect(id)!;
      expect(effect, id).toMatchObject({ transparent: true });
      expect(effect.tags, id).toContain("overlay");
      expect(effectDefaults(effect).uBackgroundAlpha, id).toBe(0);
      expect(effectDefaults(effect, { preset: "Cream" }).uBackgroundAlpha, id).toBe(1);
    }
  });

  it("the accents hold still when not animated, for laying under a title", () => {
    for (const id of ["tick-ring-burst", "swoosh-underline"]) expect(effectControls(getEffect(id)!).find((c) => c.name === "uAnimate"), id).toMatchObject({ type: "bool", default: true });
  });

  it("knocks a picture out to its cut-out over a checkerboard, as a transition", () => {
    const effect = getEffect("knockout-wipe")!;
    expect(effect).toMatchObject({ video: "transition", loop: 4 });
    expect(effectDefaults(effect)).toMatchObject({ uFrom: SAMPLE_IMAGES.portrait, uTo: SAMPLE_IMAGES.cutout, uChecker: true });
    expect(effectInputs(effect).images.map((i) => i.name)).toEqual(["uFrom", "uTo"]);
  });

  it("compares two pictures at the pointer while hovered, sweeping while idle", () => {
    const effect = getEffect("before-after")!;
    expect(effect).toMatchObject({ video: "interactive" });
    expect(effectDefaults(effect)).toMatchObject({ uBefore: SAMPLE_IMAGES.portrait, uAfter: SAMPLE_IMAGES.cutout, uDemo: true });
    expect(effectInputs(effect).interactions).toEqual(expect.arrayContaining(["hover", "pointer"]));
  });

  it("samples the portrait cut out of its background, lined up with it", () => {
    const svg = (url: string) => atob(url.split(",")[1]!);
    const portrait = svg(SAMPLE_IMAGES.portrait);
    const cutout = svg(SAMPLE_IMAGES.cutout);
    expect(cutout).not.toContain("<rect");
    expect(portrait.replace(/<rect [^>]*\/>\n/, "")).toBe(cutout);
  });

  it("drops the slime title in from above, squashes and settles, leaving the splash", () => {
    const effect = getEffect("slime-drop")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    for (const word of ["SLOP", "A", "Supercalifragilistic & <co>"]) {
      const motion = renderVectorEffect(effect, { word });
      expect(svgMotionIssues(motion), word).toEqual([]);
      expect(JSON.stringify(motion), word).not.toMatch(/\{\{|NaN|undefined/);
    }
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    const end = svgDuration(motion);
    const frame = (ms: number) => svgFrame(motion.animate!, [], ms);
    expect(frame(0).get("drop")!.attrs.transform).toBe("translate(0 -240)");
    expect(frame(end).get("drop")!.attrs.transform).toBe("translate(0 0)");
    expect(frame(end).get("squash")!.attrs.transform).toContain("scale(1 1)");
    expect(Number(frame(end).get("d0")!.attrs.opacity)).toBe(1);
    // A bigger splash throws its droplets further.
    const far = renderVectorEffect(effect, { spread: 2 });
    const x = (m: typeof motion) => Math.abs(Number(svgFrame(m.animate!, [], svgDuration(m)).get("d0")!.attrs.cx) - 200);
    expect(x(far)).toBeGreaterThan(x(motion));
  });

  it("app window fills its ring, draws its tick, says it is done and leaves as it came", () => {
    const effect = getEffect("app-window")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    expect(svgMotionIssues(motion)).toEqual([]);
    expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
    const frame = (ms: number) => svgFrame(motion.animate!, [], ms);
    expect(Number(frame(0).get("card")!.attrs.opacity)).toBe(0);
    expect(Number(frame(2600).get("label")!.attrs.opacity)).toBe(0);
    expect(Number(frame(2600).get("doneLabel")!.attrs.opacity)).toBe(1);
    expect(Number(frame(svgDuration(motion)).get("card")!.attrs.opacity)).toBe(0);
    // Long labels shrink to fit the window.
    const long = renderVectorEffect(effect, { label: "Transcoding every clip in the project" });
    expect(Number(/id="label"[^>]*font-size="([\d.]+)"/.exec(long.svg)![1])).toBeLessThan(18);
  });
});

describe("horror effects", () => {
  const IDS = ["vhs-tracking", "night-vision-cam", "signal-lost", "trail-cam", "emergency-broadcast", "ghost-apparition", "ectoplasm-wisps", "spirit-orbs", "possessed-text", "eyes-in-the-dark", "creeping-dark", "shadow-hands", "rust-spread", "mold-bloom", "wither", "peeling-wallpaper", "aged-photo", "film-burn", "tentacles", "bat-swarm", "passing-silhouette", "poltergeist", "summoning-circle", "rune-glow", "cauldron", "candle-ring", "scare-cut", "subliminal-flicker", "failing-light", "heartbeat-vignette", "blood-drip-border", "bleeding-text", "claw-slash", "blood-moon"];

  it("have a category of their own, browsed with the pictures, and are tagged by kind", () => {
    expect(categoryGroup("horror").name).toBe("Pictures");
    const found = findEffects({ category: "horror" }).map((e) => e.id);
    for (const id of IDS) expect(found, id).toContain(id);
    for (const effect of findEffects({ category: "horror" })) expect(effect.tags, effect.id).toContain("horror");
    expect(findEffects({ category: "horror", tags: ["analog-horror"] }).map((e) => e.id).sort()).toEqual(["emergency-broadcast", "night-vision-cam", "signal-lost", "trail-cam", "vhs-tracking"]);
    expect(findEffects({ tags: ["spectral"] }).map((e) => e.id).sort()).toEqual(["ectoplasm-wisps", "ghost-apparition", "poltergeist", "possessed-text", "spirit-orbs"]);
    expect(findEffects({ category: "horror", tags: ["creature"] }).map((e) => e.id).sort()).toEqual(["bat-swarm", "creeping-dark", "eyes-in-the-dark", "passing-silhouette", "shadow-hands", "tentacles"]);
  });

  it("the tape and the camcorder filter video, with a display that can be switched off", () => {
    for (const id of ["vhs-tracking", "night-vision-cam"]) {
      const effect = getEffect(id)!;
      expect(effect, id).toMatchObject({ video: "filter" });
      expect(effectDefaults(effect), id).toMatchObject({ uOsd: true, uClock: 3 });
      expect(isSinglePictureEffect(effect), id).toBe(true);
    }
  });

  it("signal lost freezes a still into a hidden picture, and holds any moment", () => {
    const effect = getEffect("signal-lost")!;
    expect(effect).toMatchObject({ video: "stills", loop: 6 });
    expect(effectInputs(effect).images.map((i) => i.name)).toEqual(["uImage", "uHidden"]);
    expect(effectDefaults(effect)).toMatchObject({ uHidden: SAMPLE_IMAGES.portrait, uAnimate: true });
    expect(effectDefaults(effect, { preset: "Frozen reveal" })).toMatchObject({ uAnimate: false, uProgress: 0.65 });
  });

  it("the apparition fades over any picture, with a second one inside it a preset away", () => {
    const effect = getEffect("ghost-apparition")!;
    expect(effect).toMatchObject({ video: "filter", loop: 8 });
    expect(effectDefaults(effect).uDouble).toBe(false);
    expect(effectDefaults(effect, { preset: "Double exposure" }).uDouble).toBe(true);
  });

  it("eyes in the dark watch the pointer, and can sit over other content", () => {
    const effect = getEffect("eyes-in-the-dark")!;
    expect(effectInputs(effect).interactions).toEqual(expect.arrayContaining(["hover", "pointer"]));
    expect(effectDefaults(effect).uBackgroundAlpha).toBe(1);
    expect(effectDefaults(effect, { preset: "Transparent" }).uBackgroundAlpha).toBe(0);
  });

  it("the trail cam holds each shot, stamps it, and runs on stills", () => {
    const effect = getEffect("trail-cam")!;
    if (effect.kind !== "shader") throw new Error("shader expected");
    expect(effect).toMatchObject({ video: "stills" });
    expect(effectDefaults(effect)).toMatchObject({ uInterval: 1.2, uFigure: true, uMonth: 10, uDay: 31, uYear: 2026 });
    expect(effectDefaults(effect, { preset: "Empty woods" }).uFigure).toBe(false);
    // Eight shots a cycle at the default interval, so its loop is whole.
    expect(effect.loop).toBeCloseTo(8 * 1.2);
  });

  it("the wisps and the dark answer the pointer; the orbs and hands lay over any picture", () => {
    expect(effectInputs(getEffect("ectoplasm-wisps")!).interactions).toEqual(expect.arrayContaining(["hover", "pointer"]));
    expect(effectDefaults(getEffect("ectoplasm-wisps")!, { preset: "Transparent" }).uBackgroundAlpha).toBe(0);
    const dark = getEffect("creeping-dark")!;
    expect(dark).toMatchObject({ video: "interactive" });
    expect(effectInputs(dark).interactions).toEqual(expect.arrayContaining(["hover", "pointer"]));
    for (const id of ["spirit-orbs", "shadow-hands"]) {
      expect(getEffect(id), id).toMatchObject({ video: "filter" });
      expect(isSinglePictureEffect(getEffect(id)!), id).toBe(true);
    }
  });

  it("the emergency broadcast switches on, holds, and switches off to how it started", () => {
    const effect = getEffect("emergency-broadcast")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    for (const values of <Record<string, string>[]>[{}, { title: "A" }, { message: "", footer: "" }, { title: "Supercalifragilistic & <co> 日本 🎉 and some more words" }]) {
      const motion = renderVectorEffect(effect, { ...effectDefaults(effect), ...values });
      expect(svgMotionIssues(motion)).toEqual([]);
      expect(motion.svg).toMatch(/^<svg viewBox="0 0 1920 1080"/);
      expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined|Infinity/);
      for (const [, id] of motion.svg.matchAll(/\sid="([^"]+)"/g)) expect(id).toMatch(/^emergencyBroadcast/);
    }
    const at = (hold: number) => renderVectorEffect(effect, { ...effectDefaults(effect), hold });
    expect(svgDuration(at(5)) - svgDuration(at(2))).toBe(3000);
    const motion = at(2);
    const frame = (ms: number) => svgFrame(motion.animate!, [], ms);
    const off = frame(0).get("emergencyBroadcastAll")!.attrs.transform;
    expect(off).toContain("scale(0 0.01)");
    expect(Number(frame(0).get("emergencyBroadcastFooter")!.attrs.opacity)).toBe(0);
    expect(frame(2000).get("emergencyBroadcastAll")!.attrs.transform).toContain("scale(1 1)");
    expect(Number(frame(2000).get("emergencyBroadcastTitleWipe")!.attrs.width)).toBe(1536);
    expect(frame(svgDuration(motion)).get("emergencyBroadcastAll")!.attrs.transform).toBe(off);
  });

  it("the decay effects eat at a picture, and the growing ones hold any moment", () => {
    const decay = ["rust-spread", "mold-bloom", "wither", "peeling-wallpaper", "aged-photo", "film-burn"];
    expect(findEffects({ category: "horror", tags: ["decay"] }).map((e) => e.id).sort()).toEqual([...decay].sort());
    for (const id of decay) {
      const effect = getEffect(id)!;
      if (effect.kind !== "shader") throw new Error("shader expected");
      expect(effectInputs(effect).images.length, id).toBeGreaterThan(0);
      if (id === "aged-photo") continue;
      // Each grows over a cycle as long as its loop, or holds still at a moment.
      expect(effect.loop, id).toBe(effectDefaults(effect).uCycle);
      expect(effectControls(effect).map((c) => c.name), id).toEqual(expect.arrayContaining(["uAnimate", "uProgress"]));
    }
    expect(effectInputs(getEffect("peeling-wallpaper")!).images.map((i) => i.name)).toEqual(["uImage", "uUnder"]);
    expect(getEffect("peeling-wallpaper")).toMatchObject({ video: "stills" });
    expect(getEffect("film-burn")).toMatchObject({ video: "stills" });
    for (const id of ["rust-spread", "mold-bloom", "wither", "aged-photo"]) expect(getEffect(id), id).toMatchObject({ video: "filter" });
    expect(effectDefaults(getEffect("film-burn")!, { preset: "Burning open" })).toMatchObject({ uAnimate: false, uProgress: 0.72 });
  });

  it("the occult set gathers under its tag; the circle and the candles loop over their cycle", () => {
    expect(findEffects({ category: "horror", tags: ["occult"] }).map((e) => e.id).sort()).toEqual(["candle-ring", "cauldron", "rune-glow", "summoning-circle"]);
    for (const id of ["summoning-circle", "candle-ring", "passing-silhouette"]) {
      const effect = getEffect(id)!;
      if (effect.kind !== "shader") throw new Error("shader expected");
      expect(effect.loop, id).toBe(effectDefaults(effect).uCycle);
    }
    for (const id of ["summoning-circle", "cauldron", "candle-ring", "tentacles", "bat-swarm"]) {
      expect(effectDefaults(getEffect(id)!, { preset: "Transparent" }).uBackgroundAlpha, id).toBe(0);
    }
    for (const id of ["tentacles", "bat-swarm"]) expect(effectInputs(getEffect(id)!).interactions, id).toEqual(expect.arrayContaining(["hover", "pointer"]));
    expect(getEffect("passing-silhouette")).toMatchObject({ video: "filter" });
  });

  it("the poltergeist lifts the interface, wobbles it, and slams every piece back where it was", () => {
    const effect = getEffect("poltergeist")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    for (const values of <Record<string, unknown>[]>[{}, { title: "", label: "A much longer button label than fits" }, { amount: 2 }, { amount: 0.2 }]) {
      const motion = renderVectorEffect(effect, { ...effectDefaults(effect), ...values } as never);
      expect(svgMotionIssues(motion)).toEqual([]);
      expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined|Infinity/);
    }
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    const frame = (ms: number) => svgFrame(motion.animate!, [], ms);
    const rest = frame(0).get("poltergeistCard")!.attrs.transform;
    expect(rest).toBe("translate(150 140) rotate(0)");
    expect(frame(2000).get("poltergeistCard")!.attrs.transform).not.toBe(rest);
    const end = svgDuration(motion);
    for (const id of ["poltergeistCard", "poltergeistButton", "poltergeistAvatar", "poltergeistToggle"]) expect(frame(end).get(id)!.attrs.transform, id).toBe(frame(0).get(id)!.attrs.transform);
    expect(frame(end).get("poltergeistScreen")!.attrs.transform).toBe("translate(0 0)");
  });

  it("rune glow lights its letters in turn, then lets them sink back into the stone", () => {
    const effect = getEffect("rune-glow")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    for (const text of ["NOX AETERNA", "A", "Ｈｅｌｌｏ 🕯 & <you> and some other words"]) {
      const motion = renderVectorEffect(effect, { text });
      expect(svgMotionIssues(motion), text).toEqual([]);
      expect(JSON.stringify(motion), text).not.toMatch(/\{\{|NaN|undefined/);
    }
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    const frame = (ms: number) => svgFrame(motion.animate!, [], ms);
    const glow = (ms: number, i: number) => Number(frame(ms).get(`g${i}`)!.attrs.opacity);
    // N lights before X; the space between words is skipped, so A follows X straight on.
    expect(glow(300, 0)).toBe(1);
    expect(glow(300, 2)).toBeLessThan(1);
    expect(glow(1200, 4)).toBe(1);
    expect(glow(svgDuration(motion), 0)).toBe(0);
    // Inline, in the surrounding font.
    const inline = renderVectorEffect(effect, { inline: true, font: "inherit", weight: 300 });
    expect(inline.svg).toMatch(/^<svg viewBox="[\d.-]+ [\d.-]+ [\d.]+ [\d.]+" overflow="visible"/);
    expect(inline.svg.match(/font-family="([^"]*)"/g)!.every((f) => f === 'font-family="inherit"')).toBe(true);
    expect(svgMotionIssues(inline)).toEqual([]);
  });

  it("the jump scares cannot be set to flash more than three times a second", () => {
    expect(findEffects({ category: "horror", tags: ["shock"] }).map((e) => e.id).sort()).toEqual(["failing-light", "heartbeat-vignette", "scare-cut", "subliminal-flicker"]);
    const control = (id: string, name: string) => effectControls(getEffect(id)!).find((c) => c.name === name)!;
    const shader = (id: string) => {
      const effect = getEffect(id)!;
      if (effect.kind !== "shader") throw new Error("shader expected");
      return effect.source;
    };
    // One cut a cycle, a cycle at least three seconds; one hidden frame at least every two.
    expect(control("scare-cut", "uCycle").min).toBeGreaterThanOrEqual(3);
    expect(control("subliminal-flicker", "uEvery").min).toBeGreaterThanOrEqual(2);
    expect(control("subliminal-flicker", "uLength").max).toBeLessThanOrEqual(0.12);
    // The tube switches on beats of a third of a second, so at most 1.5 flashes a second.
    expect(shader("failing-light")).toContain("float beat = floor(iTime * 3.0);");
    // The heartbeat: two pulses a second at most, clamped in the shader whatever the controls say.
    expect(control("heartbeat-vignette", "uFastest").max).toBeLessThanOrEqual(120);
    expect(control("heartbeat-vignette", "uRest").max).toBeLessThanOrEqual(120);
    expect(shader("heartbeat-vignette")).toMatch(/min\(mix\(uRest, max\(uFastest, uRest\), near\), 120\.0\)/);
    expect(getEffect("heartbeat-vignette")).toMatchObject({ video: "interactive" });
  });

  it("the gore stays stylised, as an overlay, a filter and a background", () => {
    expect(findEffects({ category: "horror", tags: ["gore"] }).map((e) => e.id).sort()).toEqual(["bleeding-text", "blood-drip-border", "blood-moon", "claw-slash"]);
    const drips = getEffect("blood-drip-border")!;
    expect(drips).toMatchObject({ transparent: true });
    expect(effectDefaults(drips).uBackgroundAlpha).toBe(0);
    expect(effectDefaults(drips, { preset: "Paper" }).uBackgroundAlpha).toBe(1);
    expect(getEffect("claw-slash")).toMatchObject({ video: "filter", loop: 4 });
    expect(effectDefaults(getEffect("blood-moon")!, { preset: "Sky only" }).uLand).toBe(false);
  });

  it("bleeding text seeps, drips and drops, then clears back to clean letters", () => {
    const effect = getEffect("bleeding-text")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    for (const text of ["BLEED", "A", "Ｈｅｌｌｏ 🩸 & <you> and some other words"]) {
      const motion = renderVectorEffect(effect, { text });
      expect(svgMotionIssues(motion), text).toEqual([]);
      expect(JSON.stringify(motion), text).not.toMatch(/\{\{|NaN|undefined/);
    }
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    const frame = (ms: number) => svgFrame(motion.animate!, [], ms);
    const end = svgDuration(motion);
    for (const ms of [0, end]) {
      expect(Number(frame(ms).get("seep")!.attrs.height), `seep at ${ms}`).toBe(0);
      expect(Number(frame(ms).get("stem1")!.attrs.height), `stem at ${ms}`).toBe(0);
      expect(Number(frame(ms).get("bead1")!.attrs.r), `bead at ${ms}`).toBe(0);
      expect(Number(frame(ms).get("drop1")!.attrs.r), `drop at ${ms}`).toBe(0);
    }
    expect(Number(frame(2600).get("stem1")!.attrs.height)).toBeGreaterThan(0);
    expect(Number(frame(2000).get("seep")!.attrs.height)).toBeGreaterThan(0);
    const inline = renderVectorEffect(effect, { inline: true, font: "inherit", weight: 300 });
    expect(inline.svg).toMatch(/^<svg viewBox="[\d.-]+ [\d.-]+ [\d.]+ [\d.]+" overflow="visible"/);
    expect(inline.svg.match(/font-family="([^"]*)"/g)!.every((f) => f === 'font-family="inherit"')).toBe(true);
    expect(svgMotionIssues(inline)).toEqual([]);
  });

  it("the horror transitions go from one picture to the next like every transition", () => {
    const ids = ["transition-claw-slash", "transition-blood-wipe", "transition-shadow-swallow", "transition-static-cut", "transition-film-burn"];
    expect(findEffects({ category: "transition", tags: ["horror"] }).map((e) => e.id).sort()).toEqual([...ids].sort());
    for (const id of ids) {
      const effect = getEffect(id)!;
      expect(effect, id).toMatchObject({ category: "transition", video: "transition", loop: 4 });
      expect(effectInputs(effect).images.map((i) => i.name), id).toEqual(["uFrom", "uTo"]);
      expect(effectDefaults(effect), id).toMatchObject({ uFrom: SAMPLE_IMAGES.landscape, uTo: SAMPLE_IMAGES.city, uAnimate: true });
      expect(effect.description, id).toMatch(/Loops back and forth; or turn Animate off and set Progress\.$/);
    }
  });

  it("the horror text effects: zalgo marks, mixed faces, a trace that fades and a candle that goes out", () => {
    expect(findEffects({ category: "text", tags: ["horror"] }).map((e) => e.id).sort()).toEqual(["carved-pumpkin-text", "fogged-mirror-writing", "ransom-note", "scratched-text", "zalgo-text"]);
    const render = (id: string, values: Record<string, unknown> = {}) => {
      const effect = getEffect(id)!;
      if (effect.kind !== "vector") throw new Error("vector expected");
      return renderVectorEffect(effect, { ...effectDefaults(effect), ...values } as never);
    };
    // Zalgo: the overrun version carries combining marks, more with more corruption; the plain one none.
    const marks = (svg: string) => (svg.match(/[\u0300-\u036f]/g) ?? []).length;
    expect(marks(render("zalgo-text", { amount: 2 }).svg)).toBeGreaterThan(marks(render("zalgo-text", { amount: 0.5 }).svg));
    expect(render("zalgo-text").svg).toMatch(/id="z0"[^>]*>HE COMES</);
    // Ransom note: a face per letter by default, one face for all once a font is set.
    const faces = (svg: string) => new Set([...svg.matchAll(/font-family="([^"]*)"/g)].map((m) => m[1])).size;
    expect(faces(render("ransom-note").svg)).toBeGreaterThan(2);
    expect(faces(render("ransom-note", { font: "Georgia" }).svg)).toBe(1);
    // Every one ends as it started.
    for (const [id, el, attr] of [
      ["fogged-mirror-writing", "trace", "stroke-dasharray"],
      ["fogged-mirror-writing", "wiped", "opacity"],
      ["scratched-text", "pass0", "stroke-dasharray"],
      ["ransom-note", "cut0", "transform"],
      ["carved-pumpkin-text", "candle", "opacity"],
      ["zalgo-text", "z0", "opacity"],
    ] as const) {
      const motion = render(id);
      const at = (ms: number) => svgFrame(motion.animate!, [], ms).get(el)!.attrs[attr];
      expect(at(svgDuration(motion)), `${id} ${el}`).toEqual(at(0));
    }
    // The candle is lit in the middle of it.
    const candle = render("carved-pumpkin-text");
    expect(Number(svgFrame(candle.animate!, [], 2000).get("candle")!.attrs.opacity)).toBeGreaterThan(0.5);
  });

  it("the last of issue 97: horror loaders, interactions and icons in their own categories", () => {
    const loaders = ["coffin-loader", "candle-burndown", "ghost-loader", "skeleton-hand-loader"];
    const icons = ["jack-o-lantern", "bat-flap", "skull-chatter"];
    const interactions = ["cursor-follow-eyes", "mirror-mismatch", "haunted-hover"];
    expect(findEffects({ category: "loader", tags: ["horror"] }).map((e) => e.id).sort()).toEqual([...loaders].sort());
    expect(findEffects({ category: "icon", tags: ["horror"] }).map((e) => e.id).sort()).toEqual([...icons].sort());
    expect(findEffects({ category: "interaction", tags: ["horror"] }).map((e) => e.id).sort()).toEqual([...interactions].sort());
    const render = (id: string) => {
      const effect = getEffect(id)!;
      if (effect.kind !== "vector") throw new Error("vector expected");
      return renderVectorEffect(effect, effectDefaults(effect));
    };
    // A whole turn ends where it starts.
    const frameAt = (motion: ReturnType<typeof render>, ms: number) => JSON.stringify([...svgFrame(motion.animate!, [], ms)].sort()).replace(/rotate\(360 /g, "rotate(0 ");
    for (const id of [...loaders, ...icons]) {
      const motion = render(id);
      expect(svgMotionIssues(motion), id).toEqual([]);
      expect(frameAt(motion, svgDuration(motion)), id).toBe(frameAt(motion, 0));
      expect(frameAt(motion, svgDuration(motion) / 2), id).not.toBe(frameAt(motion, 0));
      const prefix = id.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
      for (const [, name] of motion.svg.matchAll(/\sid="([^"]+)"/g)) expect(name, id).toMatch(new RegExp(`^${prefix}`));
    }
    // The hover flinches away and comes back; the eyes and the mirror follow the pointer, the mirror late.
    expect(getEffect("haunted-hover")).toMatchObject({ trigger: "hover" });
    const eyes = getEffect("cursor-follow-eyes")!;
    expect(eyes).toMatchObject({ transparent: true });
    expect(effectInputs(eyes).interactions).toEqual(expect.arrayContaining(["hover", "pointer"]));
    expect(effectInputs(getEffect("mirror-mismatch")!).interactions).toEqual(expect.arrayContaining(["hover", "pointer", "trail"]));
  });

  it("possessed text writhes, lifts letters out of line and snaps them all back", () => {
    const effect = getEffect("possessed-text")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    for (const text of ["GET OUT", "A", "Ｈｅｌｌｏ 👻 & <you> and everyone else"]) {
      const motion = renderVectorEffect(effect, { text });
      expect(svgMotionIssues(motion), text).toEqual([]);
      expect(JSON.stringify(motion), text).not.toMatch(/\{\{|NaN|undefined/);
    }
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    const frame = (ms: number) => svgFrame(motion.animate!, [], ms);
    const rest = frame(0).get("l1")!.attrs.transform;
    expect(rest).toMatch(/rotate\(0\) scale\(1\)$/);
    // Mid-writhe the letters are off their marks, the floaters up and the haze showing.
    expect(frame(2000).get("l1")!.attrs.transform).not.toBe(rest);
    expect(frame(2400).get("f1")!.attrs.transform).not.toBe("translate(0 0)");
    expect(Number(frame(2000).get("aura")!.attrs.opacity)).toBeGreaterThan(0.5);
    // After the snap, everything is back where it started.
    const end = svgDuration(motion);
    expect(frame(end).get("l1")!.attrs.transform).toBe(rest);
    expect(frame(end).get("f1")!.attrs.transform).toBe("translate(0 0)");
    expect(frame(end).get("word")!.attrs.transform).toContain("scale(1)");
    expect(Number(frame(end).get("aura")!.attrs.opacity)).toBe(0);
    // No intensity, no possession.
    const calm = renderVectorEffect(effect, { amount: 0 });
    expect(svgFrame(calm.animate!, [], 2000).get("l1")!.attrs.transform).toBe(rest);
  });

  it("possessed text sits inline on the baseline in the surrounding font", () => {
    const effect = getEffect("possessed-text")!;
    if (effect.kind !== "vector") throw new Error("vector expected");
    expect(renderVectorEffect(effect).svg).toMatch(/^<svg viewBox="0 0 400 200" overflow="hidden"/);
    const inline = renderVectorEffect(effect, { inline: true, font: "inherit", weight: 300 });
    expect(inline.svg).toMatch(/^<svg viewBox="[\d.-]+ [\d.-]+ [\d.]+ [\d.]+" overflow="visible"/);
    expect(inline.svg.match(/font-family="([^"]*)"/g)!.every((f) => f === 'font-family="inherit"')).toBe(true);
    expect(inline.svg).not.toMatch(/<rect width="400" height="200"[^>]*opacity="1"/);
    expect(svgMotionIssues(inline)).toEqual([]);
  });
});

describe("meme effects", () => {
  const IDS = [
    "impact-caption",
    "deep-fried",
    "dramatic-zoom",
    "deal-with-it",
    "laser-eyes",
    "to-be-continued",
    "needs-more-jpeg",
    "triggered",
    "vaporwave-grade",
    "galaxy-brain",
    "sad-mode",
    "game-over-banner",
    "stonks-chart",
    "error-cascade",
    "bonk",
    "hitmarker-montage",
    "reaction-rain",
    "wordart-text",
  ];
  const render = (id: string, values: Record<string, unknown> = {}) => {
    const effect = getEffect(id) as VectorEffect;
    return renderVectorEffect(effect, { ...effectDefaults(effect), ...values } as Parameters<typeof renderVectorEffect>[1]);
  };

  it("have a category of their own, browsed with the pictures, and are tagged by kind", () => {
    expect(categoryGroup("meme").name).toBe("Pictures");
    expect(findEffects({ category: "meme" }).map((e) => e.id).sort()).toEqual([...IDS].sort());
    for (const effect of findEffects({ category: "meme" })) expect(effect.tags, effect.id).toContain("meme");
    expect(findEffects({ category: "meme", tags: ["reaction"] }).map((e) => e.id).sort()).toEqual(["bonk", "deal-with-it", "dramatic-zoom", "galaxy-brain", "hitmarker-montage", "laser-eyes", "reaction-rain", "triggered"]);
    expect(findEffects({ category: "meme", tags: ["retro"] }).map((e) => e.id).sort()).toEqual(["error-cascade", "vaporwave-grade", "wordart-text"]);
    expect(findEffects({ category: "meme", tags: ["chart"] }).map((e) => e.id)).toEqual(["stonks-chart"]);
    expect(findEffects({ category: "meme", tags: ["comic"] }).map((e) => e.id)).toEqual(["bonk"]);
    expect(findEffects({ category: "meme", tags: ["caption"] }).map((e) => e.id).sort()).toEqual(["deal-with-it", "impact-caption", "wordart-text"]);
    expect(findEffects({ category: "meme", tags: ["treatment"] }).map((e) => e.id).sort()).toEqual(["deep-fried", "needs-more-jpeg"]);
    expect(findEffects({ category: "meme", tags: ["ending"] }).map((e) => e.id).sort()).toEqual(["game-over-banner", "to-be-continued"]);
    expect(findEffects({ category: "meme", tags: ["aesthetic"] }).map((e) => e.id)).toEqual(["vaporwave-grade"]);
    expect(findEffects({ category: "meme", tags: ["mood"] }).map((e) => e.id)).toEqual(["sad-mode"]);
  });

  it("vector memes render cleanly in every preset, with an overlay preset that drops the background", () => {
    for (const effect of findEffects({ category: "meme" })) {
      if (effect.kind !== "vector") continue;
      expect(effect.presets?.find((p) => p.name === "Overlay")?.values.backdrop, effect.id).toBe(0);
      for (const preset of effect.presets ?? []) {
        const motion = render(effect.id, preset.values);
        expect(svgMotionIssues(motion), `${effect.id}/${preset.name}`).toEqual([]);
        expect(JSON.stringify(motion), `${effect.id}/${preset.name}`).not.toMatch(/\{\{/);
      }
    }
  });

  it("stonks chart rises or crashes, its value counting with the sign and units around it", () => {
    const up = render("stonks-chart");
    const down = render("stonks-chart", { crash: true, prefix: "$", suffix: "B" });
    const line = (m: ReturnType<typeof render>) => /id="scLine" d="M([\d.]+) ([\d.]+)[^"]* L([\d.]+) ([\d.]+)"/.exec(m.svg)!.slice(1).map(Number);
    const [, upStart, , upEnd] = line(up);
    const [, downStart, , downEnd] = line(down);
    expect(upEnd).toBeLessThan(upStart!);
    expect(downEnd).toBeGreaterThan(downStart!);
    const count = (m: ReturnType<typeof render>) => m.animate!.find((a) => a.id === "scValue")!;
    expect(count(up)).toMatchObject({ count: [0, 420], format: "+{n}%" });
    expect(count(down)).toMatchObject({ format: "−${n}B" });
    expect(up.animate!.find((a) => a.id === "scArrow")).toMatchObject({ along: "scLine", orient: true });
    // A smooth line has no zig-zag: it only ever climbs.
    const ys = [...render("stonks-chart", { jag: 0 }).svg.match(/id="scLine" d="([^"]*)"/)![1]!.matchAll(/[\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
    for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeLessThanOrEqual(ys[i - 1]!);
  });

  it("error cascade shows as many dialogs as asked, stepping down or trailing across, in order", () => {
    const motion = render("error-cascade", { count: 3, title: "Uh oh", message: "Task failed successfully." });
    expect(motion.svg.match(/display="inline"/g)).toHaveLength(3);
    expect(motion.svg).toContain(">Task failed successfully.</text>");
    expect(motion.svg).not.toMatch(/Windows|Microsoft|Mac ?OS/i);
    const delays = motion.animate!.slice(0, 3).map((a) => a.delay!);
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    const places = (m: ReturnType<typeof render>) => [...m.svg.matchAll(/id="ecWin\d+" transform="translate\(([\d.]+) ([\d.]+)\)"/g)].map((p) => [Number(p[1]), Number(p[2])]);
    const cascade = places(render("error-cascade"));
    const trail = places(render("error-cascade", { trail: true }));
    expect(cascade.slice(0, 10).every(([x, y], i) => i === 0 || (x! > cascade[i - 1]![0]! && y! > cascade[i - 1]![1]!))).toBe(true);
    expect(trail.slice(0, 10)).not.toEqual(cascade.slice(0, 10));
    for (const [x, y] of [...cascade, ...trail]) {
      expect(x! + 260).toBeLessThanOrEqual(640);
      expect(y! + 112).toBeLessThanOrEqual(360);
    }
  });

  it("bonk swings the mallet onto the hit point, the star beside it on the side with room", () => {
    const motion = render("bonk", { x: 0.25, y: 0.5, size: 1, word: "BOINK" });
    expect(motion.svg).toContain('translate(160 180) scale(1)"><g id="bkLines"');
    expect(motion.svg).toContain(">BOINK</text>");
    expect(motion.svg).toMatch(/id="bkStar" transform="translate\(300 170\)/);
    expect(render("bonk", { x: 0.75, y: 0.5, size: 1 }).svg).toMatch(/id="bkStar" transform="translate\(340 170\)/);
    // The swing ends at rest on the point, and the squashed head springs back to where it was.
    const end = svgDuration(motion);
    const frame = svgFrame(motion.animate!, [], end);
    expect(frame.get("bkFace")!.attrs.transform).toBe(render("bonk", { x: 0.25, y: 0.5 }).animate!.find((a) => a.id === "bkFace")!.attrs!.transform![0]);
    expect(Number(frame.get("bkMallet")!.attrs.opacity)).toBe(0);
  });

  it("hitmarker montage lands a marker at each point, the last in red, and falls back when the points cannot be read", () => {
    const motion = render("hitmarker-montage", { points: "0.1,0.9 0.9,0.1 0.5,0.5" });
    expect(motion.svg.match(/display="inline"/g)).toHaveLength(3);
    expect(motion.svg).toContain('translate(64 36) scale(1.25)');
    expect(motion.svg).toContain('translate(576 324) scale(1.25)');
    const strokes = [...motion.svg.matchAll(/id="hmMark\d" [^>]*><path d="[^"]*" fill="none" stroke="(#\w+)"/g)].map((m) => m[1]);
    expect(strokes.slice(0, 3)).toEqual(["#ffffff", "#ffffff", "#ff2a2a"].map((c) => expect.stringMatching(new RegExp(c, "i"))));
    expect(render("hitmarker-montage", { finale: false }).svg).not.toMatch(/stroke="#ff2a2a"/i);
    // Garbage points fall back to the default volley rather than nothing.
    expect(render("hitmarker-montage", { points: "everywhere" }).svg.match(/display="inline"/g)).toHaveLength(5);
    // Hidden slots never shake the frame.
    const shakes = motion.animate!.filter((a) => a.id === "hmShake").map((a) => a.attrs!.transform![1]);
    expect(shakes.slice(3).every((t) => t === "translate(0 0)")).toBe(true);
    expect(render("hitmarker-montage", { shake: 0 }).animate!.filter((a) => a.id === "hmShake").every((a) => a.attrs!.transform![1] === "translate(0 0)")).toBe(true);
  });

  it("reaction rain floats whole emoji, or words split at spaces, up the chosen side", () => {
    const glyphs = (m: ReturnType<typeof render>) => [...m.svg.matchAll(/font-size="[\d.]+">([^<]*)<\/text>/g)].map((g) => g[1]);
    expect(new Set(glyphs(render("reaction-rain", { glyphs: "❤️👍🏽" })))).toEqual(new Set(["❤️", "👍🏽"]));
    expect(new Set(glyphs(render("reaction-rain", { glyphs: "W  LOL gg" })))).toEqual(new Set(["W", "LOL", "gg"]));
    expect(glyphs(render("reaction-rain", { glyphs: "" })).every((g) => g === "❤")).toBe(true);
    const xs = (m: ReturnType<typeof render>) => [...m.svg.matchAll(/id="rrRise\d+" transform="translate\(([\d.]+) 410\)"/g)].map((x) => Number(x[1]));
    expect(xs(render("reaction-rain", { side: 0.1, spread: 0.05 })).every((x) => x >= 24 && x <= 96)).toBe(true);
    expect(render("reaction-rain", { count: 4 }).svg.match(/display="inline"/g)).toHaveLength(4);
  });

  it("word art sets each letter along its wave or arch, with the extrude and flow switchable", () => {
    const list = (m: ReturnType<typeof render>, attr: string) => /<text x="([^"]*)" y="([^"]*)" rotate="([^"]*)"/.exec(m.svg)!.slice(1)[["x", "y", "rotate"].indexOf(attr)]!.split(" ").map(Number);
    const arch = render("wordart-text", { text: "ARCHED", arch: 1, wave: 0 });
    expect(list(arch, "x")).toHaveLength(6);
    const ys = list(arch, "y");
    expect(Math.min(...ys)).toBeLessThan(ys[0]!);
    expect(list(arch, "rotate")[0]).toBeLessThan(0);
    expect(list(arch, "rotate")[5]).toBeGreaterThan(0);
    const flat = render("wordart-text", { text: "FLAT", arch: 0, wave: 0, depth: 0, flow: false });
    expect(new Set(list(flat, "y")).size).toBe(1);
    expect(flat.animate!.filter((a) => a.id?.startsWith("waLayer")).every((a) => a.attrs!.transform![1] === "translate(0 0)")).toBe(true);
    const flow = flat.animate!.find((a) => a.id === "waRainbow")!;
    expect(flow.attrs!.x1![0]).toBe(flow.attrs!.x1![1]);
    expect(render("wordart-text", { text: "a very long line of word art that must shrink to fit" }).svg).toMatch(/font-size="(\d|[1-3]\d)(\.\d)?"/);
  });

  it("shaders take a picture, with their points on the sample portrait's face", () => {
    const filters = ["needs-more-jpeg", "vaporwave-grade"];
    for (const id of ["deep-fried", "dramatic-zoom", "laser-eyes", "to-be-continued", ...filters, "triggered", "galaxy-brain", "sad-mode", "game-over-banner"]) {
      const effect = getEffect(id)!;
      expect(effect, id).toMatchObject({ kind: "shader", video: filters.includes(id) ? "filter" : "stills" });
      expect((effect.presets ?? []).length, id).toBeGreaterThanOrEqual(3);
      expect(effectDefaults(effect).uImage, id).toBe(SAMPLE_IMAGES.portrait);
    }
    expect(effectDefaults(getEffect("laser-eyes")!)).toMatchObject({ uEyeA: [0.461, 0.583], uEyeB: [0.539, 0.583] });
    expect(effectInputs(getEffect("to-be-continued")!).images).toEqual([
      { name: "uImage", label: "Image", wants: "picture" },
      { name: "uText", label: "Text", wants: "text" },
    ]);
  });

  it("batch two's words come from a text image fitted by its ink, with fitting defaults", () => {
    for (const id of ["triggered", "vaporwave-grade", "game-over-banner"]) {
      const effect = getEffect(id) as ShaderEffect;
      expect(effectInputs(effect).images.map((s) => s.name), id).toEqual(["uImage", "uText"]);
      expect(effect.source, id).toContain("vec4 inkBox()");
      // Mipmapped (the default), which inkBox measures with.
      expect(parseControls(effect.source).find((c) => c.name === "uText")!.texture?.filter ?? "mipmap", id).toBe("mipmap");
    }
    expect(effectDefaults(getEffect("triggered")!).uText).toBe(textImage("TRIGGERED"));
    expect(decodeURIComponent(effectDefaults(getEffect("game-over-banner")!).uText as string)).toMatch(/font-family="Georgia[^"]*serif"[^>]*>GAME OVER</);
    // The jitter is capped in the source, whatever the control says, and nothing flashes.
    const triggered = getEffect("triggered") as ShaderEffect;
    expect(triggered.source).toMatch(/const float MAX_SHIFT = 0\.02;/);
    expect(parseControls(triggered.source).find((c) => c.name === "uShake")).toMatchObject({ min: 0, max: 1 });
    expect(parseControls(triggered.source).map((c) => c.name)).not.toContain("uFlash");
  });

  it("galaxy brain climbs at most four levels from a head point, and the steppers say how many steps", () => {
    const galaxy = parseControls((getEffect("galaxy-brain") as ShaderEffect).source);
    expect(galaxy.find((c) => c.name === "uLevel")).toMatchObject({ type: "int", min: 1, max: 4, default: 4 });
    expect(galaxy.find((c) => c.name === "uHead")).toMatchObject({ type: "vec2", min: 0, max: 1 });
    const jpeg = parseControls((getEffect("needs-more-jpeg") as ShaderEffect).source);
    expect(jpeg.find((c) => c.name === "uSteps")).toMatchObject({ type: "int", min: 1, max: 8 });
    expect(jpeg.find((c) => c.name === "uBlock")).toMatchObject({ default: 8 });
  });

  it("impact caption sets both lines in capitals, fitted to the frame, and can leave one out", () => {
    const effect = getEffect("impact-caption") as VectorEffect;
    const motion = renderVectorEffect(effect, { ...effectDefaults(effect), top: "when the build passes", bottom: "on the first try somehow, against every expectation" });
    expect(motion.svg).toContain(">WHEN THE BUILD PASSES</text>");
    const widths = [...motion.svg.matchAll(/textLength="([\d.]+)"/g)].map((m) => Number(m[1]));
    for (const w of widths) expect(w).toBeLessThanOrEqual(600);
    const lower = renderVectorEffect(effect, { ...effectDefaults(effect), upper: false, top: "" });
    expect(lower.svg).toContain(">BOTTOM TEXT</text>");
    expect(svgMotionIssues(lower)).toEqual([]);
  });

  it("deal with it drops the glasses onto the eye point, over the sample face or none", () => {
    const effect = getEffect("deal-with-it") as VectorEffect;
    const motion = renderVectorEffect(effect, { ...effectDefaults(effect), x: 0.25, y: 0.5, width: 0.22 });
    const scale = (0.22 * 640) / 22;
    const landing = motion.animate![0]!.attrs!.transform![1] as string;
    expect(landing).toBe(`translate(${Math.round((160 - 11 * scale) * 10) / 10} ${Math.round((180 - 2 * scale) * 10) / 10}) scale(${Math.round(scale * 100) / 100})`);
    expect(renderVectorEffect(effect, { ...effectDefaults(effect), face: false }).svg).toContain('<g opacity="0"><circle');
  });
});

describe("recap effects", () => {
  const IDS = [
    "ribbon-bands",
    "concentric-shapes",
    "shape-tiles",
    "stepped-gradient",
    "echo-text",
    "stretch-text",
    "image-pixel-stretch",
    "image-photocopy",
    "transition-color-blocks",
  ];

  it("are found together by their tag, each filed under the category it belongs to", () => {
    expect(findEffects({ tags: ["recap"] }).map((e) => e.id).sort()).toEqual([...IDS].sort());
    const categories = Object.fromEntries(IDS.map((id) => [id, getEffect(id)!.category]));
    expect(categories).toEqual({
      "ribbon-bands": "pattern",
      "concentric-shapes": "pattern",
      "shape-tiles": "pattern",
      "stepped-gradient": "gradient",
      "echo-text": "text",
      "stretch-text": "text",
      "image-pixel-stretch": "image",
      "image-photocopy": "image",
      "transition-color-blocks": "transition",
    });
  });

  it("the backgrounds are opaque, take no pictures and share four flat colours (the gradient three)", () => {
    for (const id of ["ribbon-bands", "concentric-shapes", "shape-tiles", "stepped-gradient"]) {
      const effect = getEffect(id) as ShaderEffect;
      expect(effect, id).not.toMatchObject({ transparent: true });
      expect(effect.video, id).toBeUndefined();
      const colours = parseControls(effect.source).filter((c) => c.type === "vec3").map((c) => c.name);
      expect(colours, id).toEqual(id === "stepped-gradient" ? ["uColorA", "uColorB", "uColorC"] : ["uColorA", "uColorB", "uColorC", "uColorD"]);
      expect(effect.presets!.length, id).toBeGreaterThanOrEqual(4);
    }
    expect(effectControls(getEffect("shape-tiles")!).find((c) => c.name === "uSize")!.label).toMatch(/px/);
    expect(effectControls(getEffect("stepped-gradient")!).find((c) => c.name === "uBlock")!.label).toMatch(/px/);
    expect(parseControls((getEffect("concentric-shapes") as ShaderEffect).source).find((c) => c.name === "uShape")).toMatchObject({ type: "int", min: 0, max: 4, default: 4 });
  });

  it("the titles take any text, loop every 4 s and can sit over other content", () => {
    for (const id of ["echo-text", "stretch-text"]) {
      const effect = getEffect(id)!;
      expect(effect, id).toMatchObject({ category: "text", video: "none", loop: 4 });
      expect(effectInputs(effect).images.map((s) => s.wants), id).toEqual(["text"]);
      expect(effectDefaults(effect).uText, id).toBe(textImage("FLAIR"));
      expect(effectDefaults(effect).uBackgroundAlpha, id).toBe(1);
    }
    const echoes = parseControls((getEffect("echo-text") as ShaderEffect).source);
    expect(echoes.find((c) => c.name === "uEchoes")).toMatchObject({ type: "int", min: 1, max: 12 });
    // An outline width of 0 fills the echoes, and a preset shows it.
    expect(echoes.find((c) => c.name === "uOutline")).toMatchObject({ min: 0 });
    expect(effectDefaults(getEffect("echo-text")!, { preset: "Solid stack" }).uOutline).toBe(0);
  });

  it("the picture treatments are video filters with a preset per look", () => {
    for (const id of ["image-pixel-stretch", "image-photocopy"]) {
      const effect = getEffect(id)!;
      expect(effect, id).toMatchObject({ category: "image", video: "filter" });
      expect(effectDefaults(effect).uImage, id).toBe(SAMPLE_IMAGES.landscape);
      expect(effect.presets!.length, id).toBeGreaterThanOrEqual(4);
    }
    const stretch = parseControls((getEffect("image-pixel-stretch") as ShaderEffect).source);
    expect(stretch.find((c) => c.name === "uDirection")).toMatchObject({ type: "int", min: 0, max: 3 });
    expect(effectDefaults(getEffect("image-photocopy")!, { preset: "Clean copy" })).toMatchObject({ uJitter: 0, uStreaks: 0, uEdge: 0 });
  });

  it("colour blocks is a looping two-image transition with a still progress control", () => {
    const effect = getEffect("transition-color-blocks") as ShaderEffect;
    expect(effect).toMatchObject({ category: "transition", video: "transition", loop: 4 });
    expect(effect.description).toContain("turn Animate off and set Progress");
    expect(effectDefaults(effect)).toMatchObject({ uFrom: SAMPLE_IMAGES.landscape, uTo: SAMPLE_IMAGES.city, uAnimate: true, uProgress: 0.5 });
    expect(parseControls(effect.source).find((c) => c.name === "uBands")).toMatchObject({ type: "int", min: 1, max: 4 });
  });
});

describe("magic effects", () => {
  const MAGIC_IDS = [
    "magic-portal",
    "force-field",
    "teleport",
    "disintegrate",
    "energy-blast",
    "invisibility-shimmer",
    "power-aura",
    "neon-splash-burst",
    "comet-wand-sweep",
  ];

  it("places magic under Particles & FX and returns all 9 effects with the magic tag", () => {
    expect(categoryGroup("magic").name).toBe("Particles & FX");
    const found = findEffects({ category: "magic" });
    expect(found.map((e) => e.id)).toEqual(MAGIC_IDS);
    for (const effect of found) {
      expect(effect.tags, effect.id).toContain("magic");
    }
  });

  it("cross-tags existing magic-adjacent effects while keeping their categories", () => {
    const tagged = findEffects({ tags: ["magic"] }).map((e) => e.id);
    for (const id of [...MAGIC_IDS, "sparkles", "summoning-circle", "rune-glow", "cauldron", "aura", "melody-ribbon"]) {
      expect(tagged, id).toContain(id);
    }
    expect(getEffect("summoning-circle")!.category).toBe("horror");
    // It takes a path, so it sits with the path effects.
    expect(getEffect("melody-ribbon")!.category).toBe("path");
    expect(getEffect("cauldron")!.category).toBe("horror");
    expect(getEffect("aura")!.category).toBe("glow");
  });

  it("defines magic-portal as a looping two-picture transition", () => {
    const portal = getEffect("magic-portal") as ShaderEffect;
    expect(isTransitionEffect(portal)).toBe(true);
    expect(portal).toMatchObject({ category: "magic", video: "transition", loop: 4 });
    expect(effectDefaults(portal)).toMatchObject({
      uFrom: SAMPLE_IMAGES.landscape,
      uTo: SAMPLE_IMAGES.city,
      uAnimate: true,
      uProgress: 0.5,
    });
    expect(portal.presets!.map((p) => p.name)).toEqual(["Sling ring", "Arcane blue", "Void"]);
  });

  it("defines force-field as an interactive hover/click shield", () => {
    const shield = getEffect("force-field") as ShaderEffect;
    expect(shield).toMatchObject({ category: "magic", video: "interactive" });
    expect(effectInputs(shield).interactions).toEqual(expect.arrayContaining(["hover", "click"]));
    expect(effectDefaults(shield)).toMatchObject({ uDemo: true });
    expect(shield.presets!.map((p) => p.name)).toEqual(["Sci-fi hex", "Soap shield", "Red alert"]);
  });

  it("defines energy-blast as a transparent click overlay with a solid-background preset", () => {
    const blast = getEffect("energy-blast") as ShaderEffect;
    expect(blast).toMatchObject({ category: "magic", transparent: true });
    expect(effectInputs(blast).interactions).toContain("click");
    expect(effectDefaults(blast)).toMatchObject({ uDemo: true, uBackgroundAlpha: 0 });
    expect(effectDefaults(blast, { preset: "With background" }).uBackgroundAlpha).toBe(1);
  });

  it("defaults subject-based magic effects to SAMPLE_IMAGES.cutout with uKey", () => {
    const teleport = getEffect("teleport") as ShaderEffect;
    expect(effectInputs(teleport).accepts).toEqual(["image", "svg", "text", "mask"]);
    for (const id of ["teleport", "disintegrate", "invisibility-shimmer", "power-aura"]) {
      const effect = getEffect(id) as ShaderEffect;
      expect(effectDefaults(effect).uImage, id).toBe(SAMPLE_IMAGES.cutout);
      expect(parseControls(effect.source).some((c) => c.name === "uKey"), id).toBe(true);
    }
  });

  it("offers everyday push, slide, split and dip-to-colour transitions", () => {
    const push = getEffect("transition-push");
    const dip = getEffect("transition-dip");
    expect(push).toBeDefined();
    expect(dip).toBeDefined();
    expect(isTransitionEffect(push!)).toBe(true);
    expect(isTransitionEffect(dip!)).toBe(true);
    expect(push!.category).toBe("transition");
    expect(dip!.category).toBe("transition");
    expect(push!.presets?.map((p) => p.name)).toEqual(["Push left", "Slide up", "Barn doors", "Split up/down"]);
    expect(dip!.presets?.map((p) => p.name)).toEqual(["Dip to black", "Dip to white", "Flash"]);

    const pushControls = effectControls(push!).map((c) => c.name);
    expect(pushControls).toEqual(
      expect.arrayContaining(["uFrom", "uTo", "uAnimate", "uProgress", "uMode", "uDirection", "uEase", "uMotionBlur", "uGap", "uGapColor"]),
    );
    const dipControls = effectControls(dip!).map((c) => c.name);
    expect(dipControls).toEqual(
      expect.arrayContaining(["uFrom", "uTo", "uAnimate", "uProgress", "uColor", "uHold", "uCurve"]),
    );
  });

  it("defines Swash-inspired overlays, magic splash/comet and block transform cleanly", () => {
    const drift = getEffect("neon-square-drift") as ShaderEffect;
    expect(drift).toMatchObject({ category: "overlay", transparent: true });
    expect(effectDefaults(drift).uBackgroundAlpha).toBe(0);
    expect(effectDefaults(drift, { preset: "With background" }).uBackgroundAlpha).toBe(1);

    const splash = getEffect("neon-splash-burst") as ShaderEffect;
    expect(splash).toMatchObject({ category: "magic", video: "none", loop: 3.4 });
    expect(splash.transparent).toBeUndefined();
    expect(effectInputs(splash).images).toEqual([expect.objectContaining({ name: "uSubject", wants: "text" })]);
    expect(effectDefaults(splash).uBackgroundAlpha).toBe(1);
    expect(effectDefaults(splash, { preset: "Transparent" }).uBackgroundAlpha).toBe(0);
    expect(effectControls(splash).map((c) => c.name)).toEqual(expect.arrayContaining(["uSubject", "uSize", "uAnimate", "uProgress"]));

    const comet = getEffect("comet-wand-sweep") as ShaderEffect;
    expect(comet).toMatchObject({ category: "magic", transparent: true });
    expect(effectControls(comet).map((c) => c.name)).toEqual(expect.arrayContaining(["uAnimate", "uProgress"]));

    const block = getEffect("arcane-block-transform") as ShaderEffect;
    expect(block).toMatchObject({ category: "ui", transparent: true });
    expect(effectDefaults(block, { preset: "With background" }).uBackgroundAlpha).toBe(1);
  });

  it("defines the 5 video-reference shaders with clean categories, defaults and presets", () => {
    const melody = getEffect("melody-ribbon") as ShaderEffect;
    expect(melody).toMatchObject({ category: "path", transparent: true, loop: 8, rest: 4 });
    expect(effectDefaults(melody).uBackgroundAlpha).toBe(0);
    expect(effectDefaults(melody, { preset: "With background" }).uBackgroundAlpha).toBe(1);
    expect(effectControls(melody).map((c) => c.name)).toEqual(
      expect.arrayContaining(["uColorA", "uColorB", "uColorC", "uNotes", "uSparkles", "uAnimate", "uProgress", "uPath", "uLength"]),
    );
    // It winds along a path it is given (its own figure-eight without one), so it sits with the path effects.
    expect(effectControls(melody).find((c) => c.name === "uPath")?.type).toBe("path");
    expect(effectDefaults(melody).uPath).toBe("");
    expect(effectInputs(melody).accepts).toContain("path");
    expect(melody.tags).toContain("path");

    const beam = getEffect("searchlight-beam") as ShaderEffect;
    expect(beam).toMatchObject({ category: "overlay", transparent: true, loop: 8 });
    expect(effectDefaults(beam).uBackgroundAlpha).toBe(0);
    expect(effectDefaults(beam, { preset: "With background" }).uBackgroundAlpha).toBe(1);
    expect(effectControls(beam).map((c) => c.name)).toEqual(
      expect.arrayContaining(["uOrigin", "uAngle", "uSweep", "uSpread", "uHaloRing", "uDust"]),
    );

    const vine = getEffect("vine-growth") as ShaderEffect;
    expect(vine).toMatchObject({ category: "overlay", transparent: true, loop: 8, rest: 4.5 });
    expect(effectDefaults(vine).uBackgroundAlpha).toBe(0);
    expect(effectDefaults(vine, { preset: "Still canopy" }).uAnimate).toBe(false);

    const crystal = getEffect("crystal-cluster") as ShaderEffect;
    expect(crystal).toMatchObject({ category: "overlay", transparent: true, loop: 8, rest: 4.5 });
    expect(effectDefaults(crystal).uBackgroundAlpha).toBe(0);
    expect(effectDefaults(crystal, { preset: "Still cluster" }).uAnimate).toBe(false);

    const vortex = getEffect("transition-cosmic-vortex") as ShaderEffect;
    expect(vortex).toMatchObject({ category: "transition", video: "transition", loop: 4 });
    expect(isTransitionEffect(vortex)).toBe(true);
    expect(effectControls(vortex).map((c) => c.name)).toEqual(
      expect.arrayContaining(["uFrom", "uTo", "uAnimate", "uProgress", "uTwist", "uPixels", "uFlash"]),
    );
  });

  it("starry-sky fades faint stars in where the drifting sky meets the Milky Way band's denser threshold", () => {
    const sky = getEffect("starry-sky") as ShaderEffect;
    // The band stays put while the stars drift, so a faint star's density threshold changes as it moves:
    // stars near it fade in and out instead of popping (about 9 a second at the defaults without this).
    expect(sky.source).toContain("smoothstep(threshold, threshold - 0.02, h)");
    expect(sky.source).toContain("* fadeIn");
  });

  it("melody-ribbon windows all glows inside thickness-scaled bounds and handles open-path endpoints (Fixes Pixerate/flair#306)", () => {
    const melody = getEffect("melody-ribbon") as ShaderEffect;
    // Glows must be smoothly windowed to 0 before their culling boundaries so no hard box/line cutoffs appear on dark backgrounds
    expect(melody.source).toContain("ribReach");
    expect(melody.source).toContain("pathReach");
    expect(melody.source).toContain("headReach");
    expect(melody.source).toContain("smoothstep(gRibReach");
    // Every pass near a pixel adds its glow through max(), so the glow does not jump where the nearest pass changes
    expect(melody.source).toContain("gA = max(gA, ribGlowA(");
    expect(melody.source).not.toContain("minDA");
    expect(melody.source).toContain("smoothstep(headReach");
    expect(melody.source).toContain("smoothstep(sz * 5.5");
    expect(melody.source).toContain("smoothstep(reach");
    // Open-path endpoint handling must project onto endpoint tangent/normal rather than using discontinuous sd
    expect(melody.source).toContain("endTol");
    // Old tight fixed cutoffs must not remain
    expect(melody.source).not.toContain("abs(dHead.x) < 0.15");
    expect(melody.source).not.toContain("sz * 2.1");
  });
});

describe("paint and painting effects", () => {
  const PAINT_IDS = [
    "impasto-canvas",
    "acrylic-pour",
    "watercolor-bloom",
    "craquelure",
    "image-impasto",
    "image-pointillism",
    "transition-brush-wipe",
    "stencil-spray",
    "paint-swatch",
  ];

  it("are all tagged paint and found by painting searches", () => {
    for (const id of PAINT_IDS) {
      const effect = getEffect(id);
      expect(effect, id).toBeDefined();
      expect(effect!.tags, id).toContain("paint");
      expect(effect!.tags, id).toContain("painting");
    }
    for (const [word, expected] of [
      ["impasto", "impasto-canvas"],
      ["acrylic", "acrylic-pour"],
      ["watercolour bloom", "watercolor-bloom"],
      ["craquelure", "craquelure"],
      ["pointillism", "image-pointillism"],
      ["brush wipe", "transition-brush-wipe"],
      ["stencil", "stencil-spray"],
      ["paint swatch", "paint-swatch"],
    ] as const) {
      expect(findEffects({ text: word }).map((e) => e.id), word).toContain(expected);
    }
  });

  it("configures overlay, filter, transition, and text modes cleanly", () => {
    expect(getEffect("impasto-canvas")).toMatchObject({ kind: "shader", category: "organic", loop: 8 });
    expect(getEffect("acrylic-pour")).toMatchObject({ kind: "shader", category: "organic" });
    expect(getEffect("craquelure")).toMatchObject({ kind: "shader", category: "organic", loop: 10 });

    const bloom = getEffect("watercolor-bloom") as ShaderEffect;
    expect(bloom).toMatchObject({ category: "overlay", transparent: true, loop: 10 });
    expect(effectDefaults(bloom).uBackgroundAlpha).toBe(0);
    expect(effectDefaults(bloom, { preset: "With background" }).uBackgroundAlpha).toBe(1);

    const stencil = getEffect("stencil-spray") as ShaderEffect;
    expect(stencil).toMatchObject({ category: "text", transparent: true, video: "none", loop: 5 });
    expect(effectDefaults(stencil).uBackgroundAlpha).toBe(0);
    expect(effectDefaults(stencil, { preset: "With background" }).uBackgroundAlpha).toBe(1);
    expect(effectDefaults(stencil).uText).toBe(textImage("REBEL"));

    expect(getEffect("image-impasto")).toMatchObject({ kind: "shader", category: "image", video: "filter" });
    expect(getEffect("image-pointillism")).toMatchObject({ kind: "shader", category: "image", video: "filter" });
    expect(getEffect("transition-brush-wipe")).toMatchObject({ kind: "shader", category: "transition", video: "transition", loop: 4 });
    expect(isTransitionEffect(getEffect("transition-brush-wipe")!)).toBe(true);
  });

  it("paint-swatch prefixes every SVG id, renders cleanly, and escapes labels", () => {
    const swatch = getEffect("paint-swatch") as VectorEffect;
    expect(swatch).toMatchObject({ kind: "vector", category: "overlay" });
    const motion = renderVectorEffect(swatch, { count: 4, l1: "Cobalt & <Blue>" });
    expect(svgMotionIssues(motion)).toEqual([]);
    expect(JSON.stringify(motion)).not.toMatch(/\{\{|NaN|undefined/);
    expect(motion.svg).toContain("Cobalt &amp; &lt;Blue&gt;");
    for (const [, name] of motion.svg.matchAll(/\sid="([^"]+)"/g)) {
      expect(name).toMatch(/^paintSwatch/);
    }
    const noCard = renderVectorEffect(swatch, effectDefaults(swatch, { preset: "Strokes only" }));
    expect(noCard.svg).toContain('id="paintSwatchCard" display="none"');
  });
});
