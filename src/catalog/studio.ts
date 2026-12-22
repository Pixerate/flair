import { textWidthEm } from "./images.js";
import type { VectorEffect } from "./types.js";

/*
 * Vector effects for creative studio tools and onboarding moments:
 * - `bezier-pen`: anchor nodes, symmetric tangent handles, and a Pathfinder union flash.
 * - `color-grade-curves`: masked grading wipe paired with RGB tone curves.
 * - `palette-board`: swatch chips and type specimen connected by harmony threads.
 * - `alignment-snap-burst`: transparent CAD smart-guide snap moment.
 */

const SANS = `system-ui, -apple-system, 'Segoe UI', sans-serif`;

// ── Bezier pen ──────────────────────────────────────────────────────────

export const bezierPen: VectorEffect = {
  kind: "vector",
  id: "bezier-pen",
  name: "Bezier pen",
  description:
    "Vector anchor points drop onto a studio frame, symmetric tangent handles swing out to bend a curve, and an overlapping shape flashes a union outline.",
  category: "ui",
  tags: ["vector", "bezier", "pen", "design", "ui", "studio", "onboarding", "loop"],
  hold: 700,
  presets: [
    {
      name: "Violet",
      values: {
        background: [0.059, 0.059, 0.09],
        stroke: [0.557, 0.318, 1],
        handle: [0.882, 0.165, 0.984],
        accent: [0.22, 0.741, 0.973],
        fill: [0.157, 0.094, 0.271],
      },
    },
    {
      name: "Light",
      values: {
        background: [0.973, 0.973, 0.988],
        stroke: [0.427, 0.157, 0.851],
        handle: [0.753, 0.149, 0.827],
        accent: [0.008, 0.518, 0.78],
        fill: [0.918, 0.89, 0.988],
      },
    },
    {
      name: "Blueprint",
      values: {
        background: [0.047, 0.098, 0.173],
        stroke: [0.22, 0.741, 0.973],
        handle: [0.98, 0.8, 0.082],
        accent: [0.925, 0.973, 1],
        fill: [0.082, 0.188, 0.314],
      },
    },
  ],
  motion: {
    svg: `<svg viewBox="0 0 240 160" fill="none"><!-- {{background: color default=#0F0F17 label='Background'}} {{stroke: color default=#8E51FF label='Curve'}} {{handle: color default=#E12AFB label='Handles'}} {{accent: color default=#38BDF8 label='Accent'}} {{fill: color default=#281845 label='Union fill'}} {{width: float min=1 max=5 default=2.6 label='Stroke width'}} --><rect id="bezierPenBg" width="240" height="160" rx="12" fill="{{background}}"/><circle id="bezierPenOrb" cx="152" cy="70" r="34" fill="{{fill}}" fill-opacity="0.72" stroke="{{accent}}" stroke-width="1.6" stroke-dasharray="4 4" opacity="0"/><path id="bezierPenPath" d="M 42 114 C 72 34, 158 134, 198 50" stroke="{{stroke}}" stroke-width="{{width}}" stroke-linecap="round"/><g id="bezierPenHandleA" opacity="0"><line id="bezierPenLineA" x1="42" y1="114" x2="76" y2="34" stroke="{{handle}}" stroke-width="1.4" stroke-dasharray="3 2.5"/><circle id="bezierPenKnobA" cx="76" cy="34" r="4" fill="{{handle}}"/></g><g id="bezierPenHandleB" opacity="0"><line id="bezierPenLineB" x1="198" y1="50" x2="160" y2="128" stroke="{{handle}}" stroke-width="1.4" stroke-dasharray="3 2.5"/><circle id="bezierPenKnobB" cx="160" cy="128" r="4" fill="{{handle}}"/></g><rect id="bezierPenAnchorA" x="37" y="109" width="10" height="10" rx="2" fill="{{background}}" stroke="{{accent}}" stroke-width="2" opacity="0"/><rect id="bezierPenAnchorB" x="193" y="45" width="10" height="10" rx="2" fill="{{background}}" stroke="{{accent}}" stroke-width="2" opacity="0"/><circle id="bezierPenRing" cx="152" cy="70" r="34" stroke="{{handle}}" stroke-width="2.2" opacity="0"/></svg>`,
    animate: [
      { id: "bezierPenAnchorA", attrs: { opacity: [0, 1] }, delay: 80, ms: 180, ease: "out" },
      { id: "bezierPenAnchorB", attrs: { opacity: [0, 1] }, delay: 180, ms: 180, ease: "out" },
      { id: "bezierPenPath", draw: true, delay: 160, ms: 760, ease: "in-out" },
      { id: "bezierPenHandleA", attrs: { opacity: [0, 1] }, delay: 340, ms: 260, ease: "out" },
      {
        id: "bezierPenLineA",
        attrs: { x2: [42, 76], y2: [114, 34] },
        delay: 340,
        ms: 360,
        ease: { spring: { stiffness: 210, damping: 16 } },
      },
      {
        id: "bezierPenKnobA",
        attrs: { cx: [42, 76], cy: [114, 34] },
        delay: 340,
        ms: 360,
        ease: { spring: { stiffness: 210, damping: 16 } },
      },
      { id: "bezierPenHandleB", attrs: { opacity: [0, 1] }, delay: 500, ms: 260, ease: "out" },
      {
        id: "bezierPenLineB",
        attrs: { x2: [198, 160], y2: [50, 128] },
        delay: 500,
        ms: 360,
        ease: { spring: { stiffness: 210, damping: 16 } },
      },
      {
        id: "bezierPenKnobB",
        attrs: { cx: [198, 160], cy: [50, 128] },
        delay: 500,
        ms: 360,
        ease: { spring: { stiffness: 210, damping: 16 } },
      },
      { id: "bezierPenOrb", attrs: { opacity: [0, 1] }, delay: 680, ms: 340, ease: "out" },
      { id: "bezierPenRing", attrs: { opacity: [0, 0.9], r: [28, 42] }, delay: 980, ms: 380, ease: "out" },
      { id: "bezierPenRing", attrs: { opacity: [0.9, 0] }, delay: 1320, ms: 280, ease: "out" },
    ],
  },
};

// ── Color grade curves ──────────────────────────────────────────────────

export const colorGradeCurves: VectorEffect = {
  kind: "vector",
  id: "color-grade-curves",
  name: "Color grade curves",
  description:
    "A composition frame with a sweeping mask wipe revealing a color-graded pass beside RGB tone-curve splines drawing into place.",
  category: "ui",
  tags: ["photo", "grade", "curve", "mask", "color", "ui", "studio", "onboarding", "loop"],
  hold: 700,
  presets: [
    {
      name: "Violet",
      values: {
        background: [0.059, 0.059, 0.09],
        frame: [0.106, 0.106, 0.161],
        accentA: [0.557, 0.318, 1],
        accentB: [0.882, 0.165, 0.984],
        curve: [0.22, 0.741, 0.973],
      },
    },
    {
      name: "Editorial",
      values: {
        background: [0.075, 0.075, 0.086],
        frame: [0.133, 0.133, 0.149],
        accentA: [0.961, 0.62, 0.043],
        accentB: [0.957, 0.447, 0.714],
        curve: [0.98, 0.98, 0.98],
      },
    },
    {
      name: "Light",
      values: {
        background: [0.965, 0.965, 0.98],
        frame: [0.902, 0.902, 0.937],
        line: [0.094, 0.094, 0.106],
        accentA: [0.427, 0.157, 0.851],
        accentB: [0.753, 0.149, 0.827],
        curve: [0.008, 0.518, 0.78],
      },
    },
  ],
  motion: {
    svg: `<svg viewBox="0 0 320 180" fill="none"><!-- {{background: color default=#0F0F17 label='Background'}} {{frame: color default=#1B1B29 label='Frame'}} {{accentA: color default=#8E51FF label='Grade A'}} {{accentB: color default=#E12AFB label='Grade B'}} {{curve: color default=#38BDF8 label='Curve C'}} {{line: color default=#FFFFFF label='Lines'}} --><defs><linearGradient id="colorGradeCurvesGrad" x1="20" y1="20" x2="180" y2="160" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="{{accentA}}" stop-opacity="0.78"/><stop offset="100%" stop-color="{{accentB}}" stop-opacity="0.58"/></linearGradient><clipPath id="colorGradeCurvesClip"><rect id="colorGradeCurvesMask" x="20" y="20" width="24" height="140" rx="10"/></clipPath></defs><rect id="colorGradeCurvesBg" width="320" height="180" rx="12" fill="{{background}}"/><rect id="colorGradeCurvesCanvas" x="20" y="20" width="160" height="140" rx="10" fill="{{frame}}" stroke="{{line}}" stroke-opacity="0.14"/><circle id="colorGradeCurvesHeadRaw" cx="100" cy="70" r="22" fill="#3F3F46"/><path id="colorGradeCurvesBodyRaw" d="M 58 146 C 64 108, 136 108, 142 146 Z" fill="#3F3F46"/><g id="colorGradeCurvesGraded" clip-path="url(#colorGradeCurvesClip)"><rect id="colorGradeCurvesFill" x="20" y="20" width="160" height="140" rx="10" fill="url(#colorGradeCurvesGrad)"/><circle id="colorGradeCurvesHead" cx="100" cy="70" r="22" fill="#F5D0FE" fill-opacity="0.65"/><path id="colorGradeCurvesBody" d="M 58 146 C 64 108, 136 108, 142 146 Z" fill="#DDD6FE" fill-opacity="0.58"/></g><line id="colorGradeCurvesWipe" x1="44" y1="20" x2="44" y2="160" stroke="{{line}}" stroke-width="1.6" stroke-dasharray="4 3"/><rect id="colorGradeCurvesPanel" x="196" y="34" width="104" height="112" rx="10" fill="{{frame}}" stroke="{{line}}" stroke-opacity="0.14"/><path id="colorGradeCurvesAxes" d="M 210 130 H 286 M 210 50 V 130" stroke="{{line}}" stroke-opacity="0.18" stroke-width="1"/><path id="colorGradeCurvesSplineA" d="M 210 128 C 234 114, 258 64, 286 52" stroke="{{accentA}}" stroke-width="2.2" stroke-linecap="round"/><path id="colorGradeCurvesSplineB" d="M 210 128 C 238 110, 262 78, 286 58" stroke="{{accentB}}" stroke-width="2.2" stroke-linecap="round"/><path id="colorGradeCurvesSplineC" d="M 210 128 C 242 100, 262 72, 286 64" stroke="{{curve}}" stroke-width="2.2" stroke-linecap="round"/></svg>`,
    animate: [
      { id: "colorGradeCurvesMask", attrs: { width: [24, 118] }, delay: 120, ms: 900, ease: "in-out", repeat: 2, alternate: true },
      { id: "colorGradeCurvesWipe", attrs: { x1: [44, 138], x2: [44, 138] }, delay: 120, ms: 900, ease: "in-out", repeat: 2, alternate: true },
      { id: "colorGradeCurvesSplineA", draw: true, delay: 80, ms: 620, ease: "out" },
      { id: "colorGradeCurvesSplineB", draw: true, delay: 180, ms: 620, ease: "out" },
      { id: "colorGradeCurvesSplineC", draw: true, delay: 280, ms: 620, ease: "out" },
    ],
  },
};

// ── Palette board ───────────────────────────────────────────────────────

export const paletteBoard: VectorEffect = {
  kind: "vector",
  id: "palette-board",
  name: "Palette board",
  description:
    "A spatial moodboard with staggered swatch chips and a typography specimen card connected by animated color-harmony threads.",
  category: "ui",
  tags: ["moodboard", "palette", "swatch", "layout", "ui", "studio", "onboarding", "loop"],
  hold: 800,
  // The label shrinks to stay inside its card (82 units wide).
  derived: (v) => ({ labelSize: Math.round(Math.min(14, 82 / Math.max(0.6, textWidthEm(String(v.label ?? "")))) * 10) / 10 }),
  presets: [
    {
      name: "Violet",
      values: {
        background: [0.059, 0.059, 0.09],
        c1: [0.557, 0.318, 1],
        c2: [0.882, 0.165, 0.984],
        c3: [0.22, 0.741, 0.973],
        ink: [0.957, 0.957, 0.961],
      },
    },
    {
      name: "Warm",
      values: {
        background: [0.082, 0.067, 0.059],
        c1: [0.976, 0.451, 0.086],
        c2: [0.957, 0.247, 0.369],
        c3: [0.98, 0.8, 0.082],
        ink: [0.98, 0.969, 0.949],
      },
    },
    {
      name: "Light",
      values: {
        background: [0.969, 0.969, 0.984],
        c1: [0.427, 0.157, 0.851],
        c2: [0.753, 0.149, 0.827],
        c3: [0.008, 0.518, 0.78],
        ink: [0.094, 0.094, 0.106],
        card: [1, 1, 1],
      },
    },
  ],
  motion: {
    svg: `<svg viewBox="0 0 320 180" fill="none" font-family="${SANS}"><!-- {{background: color default=#0F0F17 label='Background'}} {{c1: color default=#8E51FF label='Swatch A'}} {{c2: color default=#E12AFB label='Swatch B'}} {{c3: color default=#38BDF8 label='Swatch C'}} {{ink: color default=#F4F4F5 label='Ink'}} {{card: color default=#1C1C28 label='Cards'}} {{label: text default='Moodboard' label='Specimen label'}} --><rect id="paletteBoardBg" width="320" height="180" rx="12" fill="{{background}}"/><path id="paletteBoardWireA" d="M 108 58 C 142 58, 148 92, 182 92" stroke="{{c2}}" stroke-width="2" stroke-linecap="round"/><path id="paletteBoardWireB" d="M 108 126 C 146 126, 150 106, 182 106" stroke="{{c3}}" stroke-width="2" stroke-linecap="round"/><g id="paletteBoardCardA" opacity="0" transform="translate(0 10)"><rect id="paletteBoardBoxA" x="30" y="28" width="78" height="58" rx="8" fill="{{card}}" stroke="{{ink}}" stroke-opacity="0.14"/><rect id="paletteBoardChipA" x="36" y="34" width="66" height="32" rx="5" fill="{{c1}}"/><rect id="paletteBoardMetaA" x="36" y="72" width="38" height="5" rx="2.5" fill="{{ink}}" fill-opacity="0.72"/></g><g id="paletteBoardCardB" opacity="0" transform="translate(0 10)"><rect id="paletteBoardBoxB" x="30" y="96" width="78" height="58" rx="8" fill="{{card}}" stroke="{{ink}}" stroke-opacity="0.14"/><rect id="paletteBoardChipB" x="36" y="102" width="66" height="32" rx="5" fill="{{c2}}"/><rect id="paletteBoardMetaB" x="36" y="140" width="44" height="5" rx="2.5" fill="{{ink}}" fill-opacity="0.72"/></g><g id="paletteBoardSpecimen" opacity="0" transform="translate(0 10)"><rect id="paletteBoardSpecBox" x="182" y="42" width="108" height="96" rx="10" fill="{{card}}" stroke="{{ink}}" stroke-opacity="0.16"/><rect id="paletteBoardPillC" x="196" y="56" width="34" height="12" rx="6" fill="{{c3}}"/><text id="paletteBoardTitle" x="196" y="94" font-size="{{labelSize}}" font-weight="700" fill="{{ink}}">{{label}}</text><rect id="paletteBoardLine1" x="196" y="106" width="76" height="5" rx="2.5" fill="{{ink}}" fill-opacity="0.5"/><rect id="paletteBoardLine2" x="196" y="118" width="52" height="5" rx="2.5" fill="{{ink}}" fill-opacity="0.3"/></g></svg>`,
    animate: [
      { id: "paletteBoardCardA", attrs: { opacity: [0, 1] }, delay: 80, ms: 260, ease: "out" },
      {
        id: "paletteBoardCardA",
        attrs: { transform: ["translate(0 10)", "translate(0 0)"] },
        delay: 80,
        ms: 360,
        ease: { spring: { stiffness: 220, damping: 18 } },
      },
      { id: "paletteBoardCardB", attrs: { opacity: [0, 1] }, delay: 190, ms: 260, ease: "out" },
      {
        id: "paletteBoardCardB",
        attrs: { transform: ["translate(0 10)", "translate(0 0)"] },
        delay: 190,
        ms: 360,
        ease: { spring: { stiffness: 220, damping: 18 } },
      },
      { id: "paletteBoardSpecimen", attrs: { opacity: [0, 1] }, delay: 300, ms: 280, ease: "out" },
      {
        id: "paletteBoardSpecimen",
        attrs: { transform: ["translate(0 10)", "translate(0 0)"] },
        delay: 300,
        ms: 380,
        ease: { spring: { stiffness: 220, damping: 18 } },
      },
      { id: "paletteBoardWireA", draw: true, delay: 480, ms: 460, ease: "out" },
      { id: "paletteBoardWireB", draw: true, delay: 580, ms: 460, ease: "out" },
    ],
  },
};

// ── Alignment snap burst ────────────────────────────────────────────────

export const alignmentSnapBurst: VectorEffect = {
  kind: "vector",
  id: "alignment-snap-burst",
  name: "Alignment snap burst",
  description:
    "Precision smart-guide hairlines sweep across a clear canvas, snap corner ticks into alignment, and pulse a geometric focus ring before fading out.",
  category: "icon",
  tags: ["alignment", "guides", "vector", "snap", "burst", "overlay", "one-shot", "ui"],
  hold: 250,
  presets: [
    {
      name: "Brand",
      values: {
        primary: [0.557, 0.318, 1],
        accent: [0.882, 0.165, 0.984],
        guide: [0.22, 0.741, 0.973],
      },
    },
    {
      name: "Cyan",
      values: {
        primary: [0.22, 0.741, 0.973],
        accent: [0.133, 0.827, 0.933],
        guide: [0.957, 0.957, 0.961],
      },
    },
    {
      name: "Gold",
      values: {
        primary: [0.98, 0.8, 0.082],
        accent: [0.961, 0.62, 0.043],
        guide: [1, 0.95, 0.78],
      },
    },
  ],
  motion: {
    svg: `<svg viewBox="0 0 200 200" fill="none"><!-- {{primary: color default=#8E51FF label='Primary'}} {{accent: color default=#E12AFB label='Accent'}} {{guide: color default=#38BDF8 label='Guide'}} {{width: float min=1 max=4 default=2 label='Stroke width'}} --><line id="alignmentSnapBurstH" x1="16" y1="100" x2="184" y2="100" stroke="{{guide}}" stroke-width="1.2" stroke-dasharray="4 4" opacity="0"/><line id="alignmentSnapBurstV" x1="100" y1="16" x2="100" y2="184" stroke="{{guide}}" stroke-width="1.2" stroke-dasharray="4 4" opacity="0"/><circle id="alignmentSnapBurstRing" cx="100" cy="100" r="24" stroke="{{primary}}" stroke-width="{{width}}" opacity="0"/><path id="alignmentSnapBurstTl" d="M 62 76 V 62 H 76" stroke="{{accent}}" stroke-width="{{width}}" stroke-linecap="round" stroke-linejoin="round" opacity="0"/><path id="alignmentSnapBurstTr" d="M 124 62 H 138 V 76" stroke="{{accent}}" stroke-width="{{width}}" stroke-linecap="round" stroke-linejoin="round" opacity="0"/><path id="alignmentSnapBurstBr" d="M 138 124 V 138 H 124" stroke="{{accent}}" stroke-width="{{width}}" stroke-linecap="round" stroke-linejoin="round" opacity="0"/><path id="alignmentSnapBurstBl" d="M 76 138 H 62 V 124" stroke="{{accent}}" stroke-width="{{width}}" stroke-linecap="round" stroke-linejoin="round" opacity="0"/><rect id="alignmentSnapBurstCore" x="95" y="95" width="10" height="10" rx="2" fill="{{accent}}" opacity="0"/></svg>`,
    animate: [
      { id: "alignmentSnapBurstH", attrs: { opacity: [0, 0.9] }, ms: 180, ease: "out" },
      { id: "alignmentSnapBurstV", attrs: { opacity: [0, 0.9] }, ms: 180, ease: "out" },
      { id: "alignmentSnapBurstH", attrs: { opacity: [0.9, 0] }, delay: 520, ms: 260, ease: "out" },
      { id: "alignmentSnapBurstV", attrs: { opacity: [0.9, 0] }, delay: 520, ms: 260, ease: "out" },
      {
        id: "alignmentSnapBurstRing",
        attrs: { r: [22, 62] },
        delay: 120,
        ms: 620,
        ease: "out",
      },
      // Faded in as it starts: a change's first value shows before its delay too.
      { id: "alignmentSnapBurstRing", attrs: { opacity: [0, 0.95] }, delay: 120, ms: 40 },
      { id: "alignmentSnapBurstRing", attrs: { opacity: [0.95, 0] }, delay: 160, ms: 580, ease: "out" },
      { id: "alignmentSnapBurstCore", attrs: { opacity: [0, 1] }, delay: 60, ms: 140, ease: "out" },
      { id: "alignmentSnapBurstCore", attrs: { opacity: [1, 0] }, delay: 440, ms: 220, ease: "out" },
      {
        id: "alignmentSnapBurstTl",
        attrs: { opacity: [0, 1], transform: ["translate(-10 -10)", "translate(0 0)"] },
        delay: 100,
        ms: 280,
        ease: "out",
      },
      {
        id: "alignmentSnapBurstTr",
        attrs: { opacity: [0, 1], transform: ["translate(10 -10)", "translate(0 0)"] },
        delay: 100,
        ms: 280,
        ease: "out",
      },
      {
        id: "alignmentSnapBurstBr",
        attrs: { opacity: [0, 1], transform: ["translate(10 10)", "translate(0 0)"] },
        delay: 100,
        ms: 280,
        ease: "out",
      },
      {
        id: "alignmentSnapBurstBl",
        attrs: { opacity: [0, 1], transform: ["translate(-10 10)", "translate(0 0)"] },
        delay: 100,
        ms: 280,
        ease: "out",
      },
      { id: "alignmentSnapBurstTl", attrs: { opacity: [1, 0] }, delay: 560, ms: 240, ease: "out" },
      { id: "alignmentSnapBurstTr", attrs: { opacity: [1, 0] }, delay: 560, ms: 240, ease: "out" },
      { id: "alignmentSnapBurstBr", attrs: { opacity: [1, 0] }, delay: 560, ms: 240, ease: "out" },
      { id: "alignmentSnapBurstBl", attrs: { opacity: [1, 0] }, delay: 560, ms: 240, ease: "out" },
    ],
  },
};

export const studioEffects: VectorEffect[] = [
  bezierPen,
  colorGradeCurves,
  paletteBoard,
  alignmentSnapBurst,
];
