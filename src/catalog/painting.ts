import type { SvgAnimation, SvgMotion } from "../vector/motion.js";
import { after, fit, holdControl, ms, outTimes, r1, SANS } from "./broadcast.js";
import type { VectorEffect } from "./types.js";

/*
 * Atelier paint swatch card: a textured cotton-paper colour card where
 * bristle-ragged gouache strokes sweep across one after another with wet
 * ridge highlights and dry-brush flecks, each labelled with its pigment name.
 */

const SWATCHES = 4;
const STROKE_GAP = 180;
const DEFAULT_COLORS = ["#1D4ED8", "#F59E0B", "#B91C1C", "#15803D"];
const DEFAULT_NAMES = ["Ultramarine", "Yellow Ochre", "Alizarin", "Viridian"];

const px = (v: unknown) => r1((Number(v) / 100) * 1920);
const py = (v: unknown) => r1((Number(v) / 100) * 1080);

const at = (name: string, value: number, label: string, axis: "x" | "y") =>
  `{{${name}: float min=0 max=100 default=${value} step=0.5 label='${label} ${axis} (%)'}}`;

const paintSwatchMotion: SvgMotion = {
  svg: `<svg viewBox="0 0 1920 1080"><!-- {{count: int min=1 max=${SWATCHES} default=3 label='Strokes'}} ${Array.from({ length: SWATCHES }, (_, i) => `{{c${i + 1}: color default=${DEFAULT_COLORS[i]} label='Pigment ${i + 1}'}} {{l${i + 1}: text default='${DEFAULT_NAMES[i]}' label='Pigment ${i + 1} name'}}`).join(" ")} ${at("x", 50, "Card", "x")} ${at("y", 50, "Card", "y")} {{scale: float min=0.5 max=1.6 default=1 step=0.05 label='Scale'}} {{roughness: float min=0 max=20 default=8 step=1 label='Bristle edge'}} {{showCard: bool default=true label='Show paper card'}} {{card: color default=#FAF6EE label='Paper card'}} {{ink: color default=#1E293B label='Label colour'}} ${holdControl(2.5)} {{font: text default="${SANS}" label='Font'}} --><defs><filter id="paintSwatchBristle" x="-12%" y="-40%" width="124%" height="180%"><feTurbulence type="fractalNoise" baseFrequency="0.015 0.14" numOctaves="2" seed="11" result="noise"/><feDisplacementMap in="SourceGraphic" in2="noise" scale="{{roughness}}" xChannelSelector="R" yChannelSelector="G"/></filter><filter id="paintSwatchShadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="16" stdDeviation="18" flood-color="#0F172A" flood-opacity="0.16"/></filter></defs><g id="paintSwatchAll" opacity="1"><g transform="translate({{x}} {{y}}) scale({{scale}})"><g id="paintSwatchCard" display="{{cardDisplay}}" opacity="0" transform="translate(0 18)" filter="url(#paintSwatchShadow)"><rect x="{{cardX}}" y="{{cardY}}" width="{{cardW}}" height="{{cardH}}" rx="18" fill="{{card}}" stroke="#000000" stroke-opacity="0.08" stroke-width="2"/><line x1="{{ruleX1}}" y1="{{ruleY}}" x2="{{ruleX2}}" y2="{{ruleY}}" stroke="{{ink}}" stroke-opacity="0.12" stroke-width="2"/></g>${Array.from({ length: SWATCHES }, (_, i) => {
    const k = i + 1;
    return `<g display="{{disp${k}}}" transform="translate(0 {{rowY${k}}})"><g filter="url(#paintSwatchBristle)" fill="none" stroke-linecap="round"><path id="paintSwatchDaub${k}" d="{{d${k}}}" stroke="{{c${k}}}" stroke-width="58"/><path id="paintSwatchShade${k}" d="{{d${k}}}" stroke="#000000" stroke-opacity="0.14" stroke-width="58" transform="translate(0 14)"/><path id="paintSwatchRidge${k}" d="{{dr${k}}}" stroke="#FFFFFF" stroke-opacity="0.34" stroke-width="11"/></g><g id="paintSwatchDry${k}" opacity="0" fill="{{c${k}}}"><circle cx="{{fx1}}" cy="-14" r="5"/><circle cx="{{fx2}}" cy="11" r="3.5"/><circle cx="{{fx3}}" cy="-3" r="4"/></g><g id="paintSwatchText${k}" opacity="0" transform="translate(18 0)" fill="{{ink}}" font-family="{{font}}"><text x="{{labelX}}" y="-2" font-size="{{ls${k}}}" font-weight="600" textLength="{{lw${k}}}" lengthAdjust="spacingAndGlyphs">{{l${k}}}</text><text x="{{labelX}}" y="24" font-size="18" font-weight="500" letter-spacing="2" opacity="0.55">{{idx${k}}}</text></g></g>`;
  }).join("")}</g></g></svg>`,
  animate: [
    { id: "paintSwatchCard", attrs: { opacity: [0, 1], transform: ["translate(0 18)", "translate(0 0)"] }, ms: 340, ease: "out" },
    ...Array.from({ length: SWATCHES }, (_, i): SvgAnimation[] => {
      const k = i + 1;
      const start = 180 + i * STROKE_GAP;
      return [
        { id: `paintSwatchDaub${k}`, draw: true, delay: start, ms: 520, ease: "in-out" },
        { id: `paintSwatchShade${k}`, draw: true, delay: start, ms: 520, ease: "in-out" },
        { id: `paintSwatchRidge${k}`, draw: true, delay: start + 110, ms: 440, ease: "in-out" },
        { id: `paintSwatchDry${k}`, attrs: { opacity: [0, 0.8] }, delay: start + 410, ms: 180, ease: "out" },
        { id: `paintSwatchText${k}`, attrs: { opacity: [0, 1], transform: ["translate(18 0)", "translate(0 0)"] }, delay: start + 260, ms: 320, ease: "out" },
      ];
    }).flat(),
    { id: "paintSwatchAll", attrs: { opacity: [1, 0] }, delay: after(0), ms: 400, ease: "in-out" },
  ],
};

export const paintSwatch: VectorEffect = {
  kind: "vector",
  id: "paint-swatch",
  name: "Paint swatch",
  description: "An atelier colour card where bristle-ragged gouache strokes sweep across one after another with wet ridge highlights, dry-brush flecks and pigment labels.",
  category: "overlay",
  tags: ["paint", "painting", "gouache", "swatch", "palette", "brush", "card", "colour", "overlay", "artistic"],
  hold: 300,
  presets: [
    { name: "Impressionist", values: { count: 4, c1: [0.16, 0.35, 0.72], c2: [0.95, 0.68, 0.14], c3: [0.82, 0.25, 0.34], c4: [0.22, 0.56, 0.44], l1: "Cobalt Blue", l2: "Cadmium Yellow", l3: "Rose Madder", l4: "Viridian" } },
    { name: "Bauhaus primaries", values: { count: 3, c1: [0.85, 0.16, 0.16], c2: [0.96, 0.76, 0.08], c3: [0.09, 0.34, 0.76], l1: "Carmine", l2: "Chrome Yellow", l3: "Prussian Blue", roughness: 4 } },
    { name: "Botanical", values: { count: 3, c1: [0.18, 0.36, 0.24], c2: [0.58, 0.68, 0.42], c3: [0.82, 0.54, 0.44], l1: "Hooker's Green", l2: "Sap Green", l3: "Terracotta" } },
    { name: "Strokes only", values: { showCard: false, ink: [0.96, 0.95, 0.92] } },
  ],
  derived: (v) => {
    const count = Math.min(SWATCHES, Math.max(1, Math.round(Number(v.count)) || 1));
    const rowH = 118;
    const cardW = 860;
    const cardH = Math.max(240, count * rowH + 128);
    const strokeLeft = -cardW / 2 + 78;
    const strokeRight = 96;
    const labelX = strokeRight + 54;
    const labelMaxW = cardW / 2 - labelX - 44;

    const out: Record<string, string | number> = {
      ...outTimes(paintSwatchMotion, 180 + (count - 1) * STROKE_GAP + 620 + ms(v.hold)),
      x: px(v.x),
      y: py(v.y),
      cardDisplay: v.showCard === false ? "none" : "inline",
      cardX: r1(-cardW / 2),
      cardY: r1(-cardH / 2),
      cardW,
      cardH,
      ruleX1: r1(-cardW / 2 + 44),
      ruleX2: r1(cardW / 2 - 44),
      ruleY: r1(cardH / 2 - 42),
      fx1: r1(strokeRight + 16),
      fx2: r1(strokeRight + 28),
      fx3: r1(strokeRight + 36),
      labelX: r1(labelX),
    };

    for (let i = 0; i < SWATCHES; i++) {
      const k = i + 1;
      const rowY = (i - (count - 1) / 2) * rowH - 10;
      const sway = (i % 2 === 0 ? 1 : -1) * 9;
      const endTilt = (i % 2 === 0 ? -1 : 1) * 5;
      const midX = (strokeLeft + strokeRight) / 2;
      const label = fit(v[`l${k}`], labelMaxW, 34);
      out[`disp${k}`] = i < count ? "inline" : "none";
      out[`rowY${k}`] = r1(rowY);
      out[`d${k}`] = `M${r1(strokeLeft)} ${r1(endTilt)} C${r1(strokeLeft + 120)} ${r1(-sway)} ${r1(midX + 60)} ${r1(sway)} ${r1(strokeRight)} ${r1(-endTilt)}`;
      out[`dr${k}`] = `M${r1(strokeLeft + 18)} ${r1(endTilt - 10)} C${r1(strokeLeft + 130)} ${r1(-sway - 10)} ${r1(midX + 50)} ${r1(sway - 10)} ${r1(strokeRight - 14)} ${r1(-endTilt - 10)}`;
      out[`ls${k}`] = label.size;
      out[`lw${k}`] = label.width;
      out[`idx${k}`] = `NO. 0${k}`;
    }
    return out;
  },
  motion: paintSwatchMotion,
};

/** Painting graphics as animated SVGs. */
export const paintingEffects: VectorEffect[] = [paintSwatch];
