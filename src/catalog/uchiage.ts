import type { ControlValue } from "../shader/controls.js";
import type { SvgAnimation, SvgEase, SvgMotion } from "../vector/motion.js";
import { textWidthEm } from "./images.js";
import type { VectorEffect } from "./types.js";

/*
 * Vector effects inspired by Uchiage's brand language: a traditional
 * Japanese firework burst (hanabi-bloom) and a vermilion artist/approval seal
 * (hanko-stamp). Defaults pair Uchiage Indigo with gold leaf, sakura, washi,
 * and vermilion ink.
 */

const r1 = (v: number) => Math.round(v * 10) / 10;

const SANS = `'Inter', 'Helvetica Neue', system-ui, -apple-system, sans-serif`;
const STAMP_POP: SvgEase = { spring: { stiffness: 320, damping: 16 } };

/** Letter spacing of the stamp's label, in ems. */
const LABEL_SPACING = 0.08;

/** Text (with its letter spacing) fitted to `width` units, at most `max` high: its font size. */
function fitSize(text: ControlValue | undefined, width: number, max: number): number {
  const label = String(text ?? "");
  const em = Math.max(0.6, textWidthEm(label) + LABEL_SPACING * Array.from(label).length);
  return r1(Math.min(max, width / em));
}

// ── Hanabi bloom ────────────────────────────────────────────────────────

const hanabiOuter = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const colours = ["{{primary}}", "{{gold}}", "{{sakura}}", "{{vermilion}}"];
  const radius = i % 2 === 0 ? 74 : 58;
  return { id: `hanabiBloomRay${i}`, c, s, radius, colour: colours[i % colours.length]!, delay: 360 + (i % 2) * 35 };
});

const hanabiInner = Array.from({ length: 12 }, (_, i) => {
  const a = ((i + 0.5) / 12) * Math.PI * 2 - Math.PI / 2;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const colours = ["{{gold}}", "{{sakura}}", "{{primary}}"];
  return { id: `hanabiBloomBud${i}`, c, s, colour: colours[i % colours.length]!, delay: 470 };
});

const hanabiDots = Array.from({ length: 10 }, (_, i) => {
  const a = ((i + 0.25) / 10) * Math.PI * 2 - Math.PI / 2;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { id: `hanabiBloomTwinkle${i}`, c, s, delay: 840 + (i % 3) * 65 };
});

const hanabiPt = (c: number, s: number, r: number) => [r1(c * r), r1(s * r)] as const;

const hanabiBloomMotion: SvgMotion = {
  svg: `<svg viewBox="0 0 200 200"><!-- {{primary: color default=#6366F1 label='Indigo'}} {{gold: color default=#E9BF62 label='Gold leaf'}} {{sakura: color default=#F5B5C0 label='Sakura'}} {{vermilion: color default=#E0483E label='Vermilion'}} {{strokeWidth: float min=1 max=5 default=2.6 step=0.2 label='Stroke width'}} {{showTrail: bool default=true label='Show launch trail'}} -->`
    + `<g opacity="{{trailOpacity}}">`
    + `<path id="hanabiBloomTrail" d="M100 186 Q96 142 100 94" fill="none" stroke="{{gold}}" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="4 6" opacity="0"/>`
    + `<circle id="hanabiBloomShell" cx="100" cy="186" r="3.4" fill="{{gold}}" opacity="0"/>`
    + `</g>`
    + `<g transform="translate(100 94)">`
    + `<circle id="hanabiBloomRing" cx="0" cy="0" r="6" fill="none" stroke="{{gold}}" stroke-width="2" opacity="0"/>`
    + `<circle id="hanabiBloomFlash" cx="0" cy="0" r="0" fill="{{sakura}}" opacity="0"/>`
    + hanabiOuter.map(({ id, c, s, colour }) => {
      const [x, y] = hanabiPt(c, s, 8);
      return `<line id="${id}" x1="${x}" y1="${y}" x2="${x}" y2="${y}" stroke="${colour}" stroke-width="{{strokeWidth}}" stroke-linecap="round" opacity="0"/>`;
    }).join("")
    + hanabiInner.map(({ id, c, s, colour }) => {
      const [x, y] = hanabiPt(c, s, 6);
      return `<circle id="${id}" cx="${x}" cy="${y}" r="3.2" fill="${colour}" opacity="0"/>`;
    }).join("")
    + hanabiDots.map(({ id, c, s }) => {
      const [x, y] = hanabiPt(c, s, 52);
      return `<circle id="${id}" cx="${x}" cy="${y}" r="2.2" fill="{{gold}}" opacity="0"/>`;
    }).join("")
    + `</g></svg>`,
  animate: [
    // Rising launch shell
    { id: "hanabiBloomTrail", attrs: { opacity: [0, 0.7] }, ms: 60, ease: "out" },
    { id: "hanabiBloomTrail", draw: [0, 1], ms: 340, ease: "out" },
    { id: "hanabiBloomTrail", attrs: { opacity: [0.7, 0] }, delay: 320, ms: 260, ease: "in-out" },
    { id: "hanabiBloomShell", attrs: { opacity: [0, 1], cy: [186, 94] }, ms: 350, ease: "out" },
    { id: "hanabiBloomShell", attrs: { opacity: [1, 0], r: [3.4, 0.8] }, delay: 350, ms: 90, ease: "out" },
    // Ignition flash and ring
    { id: "hanabiBloomFlash", attrs: { r: [0, 26], opacity: [0.85, 0] }, delay: 360, ms: 380, ease: "out" },
    { id: "hanabiBloomRing", attrs: { r: [6, 54] }, delay: 360, ms: 560, ease: "out" },
    // Faded in as it starts: a change's first value shows before its delay too.
    { id: "hanabiBloomRing", attrs: { opacity: [0, 0.75] }, delay: 360, ms: 40 },
    { id: "hanabiBloomRing", attrs: { opacity: [0.75, 0] }, delay: 400, ms: 520, ease: "out" },
    // Outer chrysanthemum rays
    ...hanabiOuter.flatMap(({ id, c, s, radius, delay }): SvgAnimation[] => {
      const [x0, y0] = hanabiPt(c, s, 8);
      const [x1, y1] = hanabiPt(c, s, radius * 0.42);
      const [x2, y2] = hanabiPt(c, s, radius * 0.88);
      const [x3, y3] = hanabiPt(c, s, radius);
      const droop = 10;
      return [
        { id, attrs: { opacity: [0, 1] }, delay, ms: 45 },
        { id, attrs: { x1: [x0, x1], y1: [y0, y1], x2: [x0, x2], y2: [y0, y2] }, delay, ms: 460, ease: "out" },
        { id, attrs: { x1: [x1, x3], y1: [y1, r1(y3 + droop)], x2: [x2, x3], y2: [y2, r1(y3 + droop)], opacity: [1, 0] }, delay: delay + 460, ms: 520, ease: "in-out" },
      ];
    }),
    // Inner peony buds
    ...hanabiInner.flatMap(({ id, c, s, delay }): SvgAnimation[] => {
      const [x0, y0] = hanabiPt(c, s, 6);
      const [x1, y1] = hanabiPt(c, s, 38);
      return [
        { id, attrs: { opacity: [0, 1] }, delay, ms: 50 },
        { id, attrs: { cx: [x0, x1], cy: [y0, y1], r: [3.4, 2.2] }, delay, ms: 420, ease: "out" },
        { id, attrs: { cy: [y1, r1(y1 + 8)], r: [2.2, 0.5], opacity: [1, 0] }, delay: delay + 420, ms: 420, ease: "in-out" },
      ];
    }),
    // Gold-leaf afterglow twinkle
    ...hanabiDots.flatMap(({ id, c, s, delay }): SvgAnimation[] => {
      const [x, y] = hanabiPt(c, s, 52);
      const [xEnd, yEnd] = hanabiPt(c, s, 66);
      return [
        { id, attrs: { opacity: [0, 0.95], cx: [x, xEnd], cy: [y, r1(yEnd + 6)] }, delay, ms: 340, ease: "out" },
        { id, attrs: { opacity: [0.95, 0], r: [2.2, 0.4] }, delay: delay + 340, ms: 320, ease: "in-out" },
      ];
    }),
  ],
};

export const hanabiBloom: VectorEffect = {
  kind: "vector",
  id: "hanabi-bloom",
  name: "Hanabi bloom",
  description: "A traditional Japanese firework shell rising on a fine trail and opening into a layered chrysanthemum burst with indigo, gold leaf, sakura, and vermilion sparks.",
  category: "pyrotechnics",
  tags: ["pyro", "fireworks", "hanabi", "japanese", "celebration", "success", "uchiage", "moment"],
  hold: 450,
  cues: { rise: 0, burst: 360, twinkle: 920 },
  derived: (v) => ({
    trailOpacity: v.showTrail === false ? 0 : 1,
  }),
  motion: hanabiBloomMotion,
  presets: [
    { name: "Uchiage night", values: { primary: [0.39, 0.4, 0.95], gold: [0.91, 0.75, 0.38], sakura: [1, 0.62, 0.71], vermilion: [1, 0.36, 0.3] } },
    { name: "Day festival", values: { primary: [0.18, 0.31, 0.53], gold: [0.84, 0.64, 0.24], sakura: [0.96, 0.71, 0.75], vermilion: [0.88, 0.28, 0.24] } },
    { name: "Gold willow", values: { primary: [0.95, 0.78, 0.37], gold: [1, 0.91, 0.68], sakura: [0.96, 0.62, 0.04], vermilion: [0.85, 0.47, 0.02], strokeWidth: 2.2 } },
    { name: "Subtle card", values: { showTrail: false, strokeWidth: 2 } },
  ],
};

// ── Hanko stamp ─────────────────────────────────────────────────────────

const hankoStampMotion: SvgMotion = {
  svg: `<svg viewBox="0 0 200 200"><!-- {{ink: color default=#E0483E label='Seal ink'}} {{paper: color default=#FBF4E6 label='Paper'}} {{label: text default='READY' label='Stamp label'}} {{tilt: float min=-18 max=18 default=-6 step=1 label='Resting tilt'}} {{showLabel: bool default=true label='Show label'}} -->`
    + `<g transform="translate(100 100)">`
    + `<rect id="hankoStampRing" x="-52" y="-52" width="104" height="104" rx="18" fill="none" stroke="{{ink}}" stroke-width="2.5" opacity="0" transform="rotate({{tilt}}) scale(0.92 0.92)"/>`
    + `<g id="hankoStampBody" opacity="0" transform="rotate({{tilt}}) scale(1.65 1.65)">`
    + `<rect x="-46" y="-46" width="92" height="92" rx="14" fill="{{ink}}"/>`
    + `<rect x="-38" y="-38" width="76" height="76" rx="9" fill="none" stroke="{{paper}}" stroke-width="3.5"/>`
    + `<rect x="-31" y="-31" width="62" height="62" rx="5" fill="none" stroke="{{paper}}" stroke-width="1.2" opacity="0.55"/>`
    + `<g opacity="{{labelOpacity}}">`
    + `<text x="0" y="{{labelY}}" text-anchor="middle" font-family="${SANS}" font-size="{{labelSize}}" font-weight="800" letter-spacing="{{labelSpacing}}" fill="{{paper}}">{{labelText}}</text>`
    + `</g>`
    + `<g opacity="{{markOpacity}}">`
    + `<rect x="-18" y="-18" width="36" height="36" rx="4" fill="none" stroke="{{paper}}" stroke-width="3.2"/>`
    + `<circle cx="0" cy="0" r="6" fill="{{paper}}"/>`
    + `</g>`
    + `<circle cx="23" cy="23" r="2.6" fill="{{paper}}" opacity="{{cornerDotOpacity}}"/>`
    + `</g></g></svg>`,
  animate: [
    { id: "hankoStampBody", attrs: { opacity: [0, 1] }, delay: 0, ms: 90, ease: "out" },
    { id: "hankoStampBody", attrs: { transform: ["rotate({{tilt}}) scale(1.65 1.65)", "rotate({{tilt}}) scale(1 1)"] }, delay: 0, ms: 380, ease: STAMP_POP },
    { id: "hankoStampRing", attrs: { opacity: [0, 0.55] }, delay: 220, ms: 40 },
    { id: "hankoStampRing", attrs: { opacity: [0.55, 0] }, delay: 260, ms: 420, ease: "out" },
    { id: "hankoStampRing", attrs: { transform: ["rotate({{tilt}}) scale(0.95 0.95)", "rotate({{tilt}}) scale(1.36 1.36)"] }, delay: 220, ms: 460, ease: "out" },
  ],
};

export const hankoStamp: VectorEffect = {
  kind: "vector",
  id: "hanko-stamp",
  name: "Hanko stamp",
  description: "A rounded-square Japanese vermilion hanko seal stamping down with a crisp spring impact, subtle ink halo ring, and either a fitted label or an abstract geometric mark.",
  category: "ui",
  tags: ["ui", "stamp", "seal", "hanko", "japanese", "approval", "badge", "uchiage", "moment"],
  hold: 1100,
  cues: { drop: 0, impact: 340, settled: 680 },
  derived: (v) => {
    const raw = String(v.label ?? "").trim();
    const showLabel = v.showLabel !== false && raw.length > 0;
    const text = raw.toUpperCase();
    const size = fitSize(text, 54, 18);
    return {
      showLabel: showLabel ? 1 : 0,
      labelOpacity: showLabel ? 1 : 0,
      markOpacity: showLabel ? 0 : 1,
      cornerDotOpacity: showLabel ? 0.85 : 0,
      labelText: text,
      labelSize: size,
      labelSpacing: r1(size * LABEL_SPACING),
      labelY: r1(size * 0.36),
    };
  },
  motion: hankoStampMotion,
  presets: [
    { name: "Vermilion (Day)", values: { ink: [0.88, 0.28, 0.24], paper: [0.98, 0.96, 0.9], label: "READY", tilt: -6 } },
    { name: "Vermilion (Night)", values: { ink: [1, 0.36, 0.3], paper: [0.95, 0.91, 0.81], label: "APPROVED", tilt: -5 } },
    { name: "Indigo verified", values: { ink: [0.39, 0.4, 0.95], paper: [0.98, 0.98, 1], label: "VALIDATED", tilt: -4 } },
    { name: "Abstract seal", values: { ink: [0.88, 0.28, 0.24], paper: [0.98, 0.96, 0.9], showLabel: false, tilt: -7 } },
  ],
};

/** Uchiage-inspired vector effects: traditional Japanese firework bloom and hanko approval seal. */
export const uchiageEffects: VectorEffect[] = [hanabiBloom, hankoStamp];
