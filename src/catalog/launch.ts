import type { ControlValue } from "../shader/controls.js";
import type { SvgAnimation, SvgEase, SvgMotion } from "../vector/motion.js";
import { textWidthEm } from "./images.js";
import type { VectorEffect } from "./types.js";

/*
 * Vector effects for rocket-launch moments: a sleek liftoff icon, a launchpad
 * fueling loader bound to progress, and a mission-control T-minus countdown
 * ring. Defaults use clean modern UI colours (Indigo, Cyan, Amber) that sit
 * naturally on light and dark surfaces, with Aerospace, Dark UI, and
 * Monochrome presets for general reuse.
 */

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** A derived number in an animation's numeric field (`ms`, `delay`). */
const n = (name: string) => `{{${name}}}` as unknown as number;

const SANS = `'Inter', 'Helvetica Neue', system-ui, -apple-system, sans-serif`;
const MONO = `'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, monospace`;

const POP: SvgEase = { spring: { stiffness: 260, damping: 14 } };

/** Text fitted to `width` units, at most `max` high: its font size. */
function fitSize(text: ControlValue | undefined, width: number, max: number): number {
  const em = Math.max(0.6, textWidthEm(String(text ?? "")));
  return r1(Math.min(max, width / em));
}

const FOUR_POINT_STAR = "M0 -10 C1.4 -3.2 3.2 -1.4 10 0 C3.2 1.4 1.4 3.2 0 10 C-1.4 3.2 -3.2 1.4 -10 0 C-3.2 -1.4 -1.4 -3.2 0 -10 Z";

// ── Rocket liftoff ──────────────────────────────────────────────────────

const shipPose = (x: number, y: number, rot = 0, sx = 1, sy = sx) =>
  `translate(${r1(x)} ${r1(y)}) rotate(${r1(rot)}) scale(${r2(sx)} ${r2(sy)})`;

const puffSpec = [
  { id: "rocketLiftoffPuff0", x0: 94, y0: 158, x1: 58, y1: 152, r: 10, s1: 1.5, delay: 440, ms: 620 },
  { id: "rocketLiftoffPuff1", x0: 106, y0: 158, x1: 142, y1: 152, r: 10, s1: 1.5, delay: 460, ms: 620 },
  { id: "rocketLiftoffPuff2", x0: 88, y0: 162, x1: 42, y1: 160, r: 13, s1: 1.75, delay: 620, ms: 680 },
  { id: "rocketLiftoffPuff3", x0: 112, y0: 162, x1: 158, y1: 160, r: 13, s1: 1.75, delay: 650, ms: 680 },
  { id: "rocketLiftoffPuff4", x0: 98, y0: 162, x1: 74, y1: 168, r: 11, s1: 1.9, delay: 840, ms: 720 },
  { id: "rocketLiftoffPuff5", x0: 102, y0: 162, x1: 126, y1: 168, r: 11, s1: 1.9, delay: 870, ms: 720 },
] as const;

const starSpec = [
  { id: "rocketLiftoffStar0", x: 46, y: 46, s: 1.0, rot: -10, delay: 1420 },
  { id: "rocketLiftoffStar1", x: 156, y: 38, s: 0.85, rot: 14, delay: 1520 },
  { id: "rocketLiftoffStar2", x: 164, y: 98, s: 0.65, rot: -16, delay: 1620 },
  { id: "rocketLiftoffStar3", x: 38, y: 106, s: 0.58, rot: 12, delay: 1720 },
] as const;

const rocketLiftoffMotion: SvgMotion = {
  svg: `<svg viewBox="0 0 200 200"><!-- {{hull: color default=#F8FAFC label='Hull'}} {{accent: color default=#6366F1 label='Accent'}} {{flame: color default=#F59E0B label='Flame'}} {{window: color default=#38BDF8 label='Window'}} {{smoke: color default=#CBD5E1 label='Smoke'}} {{ink: color default=#1E293B label='Outline'}} {{strokeWidth: float min=1 max=5 default=2.5 step=0.5 label='Stroke width'}} {{showStars: bool default=true label='Show stars'}} -->`
    + `<defs><linearGradient id="rocketLiftoffTrailGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{{flame}}" stop-opacity="0.72"/><stop offset="0.45" stop-color="{{accent}}" stop-opacity="0.28"/><stop offset="1" stop-color="{{accent}}" stop-opacity="0"/></linearGradient></defs>`
    + `<g opacity="{{starOpacity}}">${starSpec.map((s) => `<g id="${s.id}" transform="translate(${s.x} ${s.y}) rotate(0) scale(0 0)" opacity="0"><path d="${FOUR_POINT_STAR}" fill="{{accent}}"/></g>`).join("")}</g>`
    + `<rect id="rocketLiftoffTrail" x="92" y="102" width="16" height="0" rx="8" fill="url(#rocketLiftoffTrailGrad)" opacity="0"/>`
    + `<g id="rocketLiftoffPad" transform="translate(0 0)" opacity="1">`
    + `<g id="rocketLiftoffArmL" transform="translate(72 162) rotate(0)"><path d="M0 0 L0 -32 L10 -38" fill="none" stroke="{{ink}}" stroke-width="{{strokeWidth}}" stroke-linecap="round" stroke-linejoin="round"/></g>`
    + `<g id="rocketLiftoffArmR" transform="translate(128 162) rotate(0)"><path d="M0 0 L0 -32 L-10 -38" fill="none" stroke="{{ink}}" stroke-width="{{strokeWidth}}" stroke-linecap="round" stroke-linejoin="round"/></g>`
    + `</g>`
    + `<g id="rocketLiftoffSmoke">${puffSpec.map((p) => `<circle id="${p.id}" cx="${p.x0}" cy="${p.y0}" r="${p.r}" fill="{{smoke}}" opacity="0" transform="translate(0 0) scale(0.4 0.4)"/>`).join("")}</g>`
    + `<g id="rocketLiftoffShip" transform="${shipPose(100, 120)}">`
    + `<g id="rocketLiftoffFlameOuter" transform="translate(0 33) scale(1 0)" opacity="0"><path d="M-11 0 C-13 14 -6 28 0 40 C6 28 13 14 11 0 Z" fill="{{flame}}"/></g>`
    + `<g id="rocketLiftoffFlameCore" transform="translate(0 32) scale(1 0)" opacity="0"><path d="M-6 0 C-7 10 -3 19 0 26 C3 19 7 10 6 0 Z" fill="#FEF08A"/></g>`
    + `<path d="M-18 14 L-31 28 C-32 30 -31 32 -28 32 L-15 26 Z" fill="{{accent}}" stroke="{{ink}}" stroke-width="{{strokeWidth}}" stroke-linejoin="round"/>`
    + `<path d="M18 14 L31 28 C32 30 31 32 28 32 L15 26 Z" fill="{{accent}}" stroke="{{ink}}" stroke-width="{{strokeWidth}}" stroke-linejoin="round"/>`
    + `<path d="M-9 28 L-12 35 L12 35 L9 28 Z" fill="{{ink}}"/>`
    + `<path d="M0 -44 C13 -32 19 -14 19 8 L17 28 L-17 28 L-19 8 C-19 -14 -13 -32 0 -44 Z" fill="{{hull}}" stroke="{{ink}}" stroke-width="{{strokeWidth}}" stroke-linejoin="round"/>`
    + `<path d="M0 -44 C8 -36 13 -26 15.5 -16 L-15.5 -16 C-13 -26 -8 -36 0 -44 Z" fill="{{accent}}" stroke="{{ink}}" stroke-width="{{strokeWidth}}" stroke-linejoin="round"/>`
    + `<rect x="-18" y="16" width="36" height="5" rx="2.5" fill="{{accent}}" opacity="0.22"/>`
    + `<circle cx="0" cy="-2" r="8.5" fill="{{window}}" stroke="{{ink}}" stroke-width="{{strokeWidth}}"/>`
    + `<circle cx="-2.8" cy="-4.8" r="2.4" fill="#FFFFFF" opacity="0.85"/>`
    + `</g>`
    + `<g id="rocketLiftoffDeck" transform="translate(0 0)" opacity="1">`
    + `<rect x="44" y="162" width="112" height="8" rx="4" fill="{{ink}}"/>`
    + `<path d="M58 170 L50 182 M142 170 L150 182" stroke="{{ink}}" stroke-width="{{strokeWidth}}" stroke-linecap="round"/>`
    + `</g></svg>`,
  animate: [
    // Ignition: flames flare on and flicker during hold-down.
    { id: "rocketLiftoffFlameOuter", attrs: { opacity: [0, 1], transform: ["translate(0 33) scale(1 0)", "translate(0 33) scale(1 0.85)"] }, delay: 420, ms: 160, ease: "out" },
    { id: "rocketLiftoffFlameCore", attrs: { opacity: [0, 1], transform: ["translate(0 32) scale(1 0)", "translate(0 32) scale(1 0.8)"] }, delay: 450, ms: 150, ease: "out" },
    { id: "rocketLiftoffFlameOuter", attrs: { transform: ["translate(0 33) scale(1 0.85)", "translate(0 33) scale(1.08 1.05)"] }, delay: 580, ms: 110, repeat: 4, alternate: true, ease: "in-out" },
    { id: "rocketLiftoffFlameCore", attrs: { transform: ["translate(0 32) scale(1 0.8)", "translate(0 32) scale(1.05 1.02)"] }, delay: 600, ms: 100, repeat: 4, alternate: true, ease: "in-out" },
    // Gantry arms unlock at ignition.
    { id: "rocketLiftoffArmL", attrs: { transform: ["translate(72 162) rotate(0)", "translate(72 162) rotate(-32)"] }, delay: 500, ms: 340, ease: "out" },
    { id: "rocketLiftoffArmR", attrs: { transform: ["translate(128 162) rotate(0)", "translate(128 162) rotate(32)"] }, delay: 500, ms: 340, ease: "out" },
    // Pad rumble before release.
    { id: "rocketLiftoffShip", attrs: { transform: [shipPose(100, 120, 0), shipPose(97.8, 121.2, -1.4)] }, delay: 450, ms: 110, ease: "in-out" },
    { id: "rocketLiftoffShip", attrs: { transform: [shipPose(97.8, 121.2, -1.4), shipPose(102.2, 120.4, 1.5)] }, delay: 560, ms: 110, ease: "in-out" },
    { id: "rocketLiftoffShip", attrs: { transform: [shipPose(102.2, 120.4, 1.5), shipPose(98.2, 121.6, -1.2)] }, delay: 670, ms: 110, ease: "in-out" },
    { id: "rocketLiftoffShip", attrs: { transform: [shipPose(98.2, 121.6, -1.2), shipPose(101.8, 120.8, 1.1)] }, delay: 780, ms: 110, ease: "in-out" },
    { id: "rocketLiftoffShip", attrs: { transform: [shipPose(101.8, 120.8, 1.1), shipPose(100, 121, 0)] }, delay: 890, ms: 130, ease: "out" },
    // Billowing smoke puffs along the pad base.
    ...puffSpec.flatMap((p): SvgAnimation[] => [
      { id: p.id, attrs: { opacity: [0, 0.85] }, delay: p.delay, ms: 140, ease: "out" },
      { id: p.id, attrs: { opacity: [0.85, 0] }, delay: p.delay + Math.round(p.ms * 0.45), ms: Math.round(p.ms * 0.55), ease: "in-out" },
      {
        id: p.id,
        attrs: {
          cx: [p.x0, p.x1],
          cy: [p.y0, p.y1],
          r: [p.r, r1(p.r * p.s1)],
          transform: ["translate(0 0) scale(0.4 0.4)", "translate(0 0) scale(1 1)"],
        },
        delay: p.delay,
        ms: p.ms,
        ease: "out",
      },
    ]),
    // Liftoff: climb cleanly into an iconic soaring rest pose.
    { id: "rocketLiftoffShip", attrs: { transform: [shipPose(100, 121, 0, 1), shipPose(100, 66, 0, 0.96)] }, delay: 1050, ms: 950, ease: [0.35, 0, 0.15, 1] },
    { id: "rocketLiftoffFlameOuter", attrs: { transform: ["translate(0 33) scale(1.08 1.05)", "translate(0 33) scale(1.05 1.28)"] }, delay: 1080, ms: 320, ease: "out" },
    { id: "rocketLiftoffFlameOuter", attrs: { transform: ["translate(0 33) scale(1.05 1.28)", "translate(0 33) scale(0.95 1.06)"] }, delay: 1400, ms: 260, repeat: 2, alternate: true, ease: "in-out" },
    { id: "rocketLiftoffFlameCore", attrs: { transform: ["translate(0 32) scale(1.05 1.02)", "translate(0 32) scale(1 1.18)"] }, delay: 1080, ms: 320, ease: "out" },
    { id: "rocketLiftoffTrail", attrs: { opacity: [0, 0.9], y: [152, 100], height: [0, 82] }, delay: 1120, ms: 720, ease: "out" },
    // Launchpad falls away smoothly below frame.
    { id: "rocketLiftoffPad", attrs: { transform: ["translate(0 0)", "translate(0 38)"], opacity: [1, 0] }, delay: 1150, ms: 550, ease: "in-out" },
    { id: "rocketLiftoffDeck", attrs: { transform: ["translate(0 0)", "translate(0 38)"], opacity: [1, 0] }, delay: 1150, ms: 550, ease: "in-out" },
    // Four-point stars pop in around the ascending rocket.
    ...starSpec.flatMap((s): SvgAnimation[] => [
      { id: s.id, attrs: { opacity: [0, 1] }, delay: s.delay, ms: 160, ease: "out" },
      { id: s.id, attrs: { transform: [`translate(${s.x} ${s.y}) rotate(0) scale(0 0)`, `translate(${s.x} ${s.y}) rotate(${s.rot}) scale(${s.s} ${s.s})`] }, delay: s.delay, ms: 480, ease: POP },
    ]),
  ],
};

export const rocketLiftoff: VectorEffect = {
  kind: "vector",
  id: "rocket-liftoff",
  name: "Rocket liftoff",
  description: "A sleek rocket rumbling on the launchpad as exhaust clouds puff out, then igniting and blasting upward with a trailing plume and stars.",
  category: "icon",
  tags: ["rocket", "launch", "liftoff", "space", "celebration", "ship", "ui", "moment"],
  hold: 500,
  cues: { ignition: 450, liftoff: 1100, orbit: 2050 },
  presets: [
    { name: "Aerospace", values: { hull: [0.97, 0.98, 0.99], accent: [0.92, 0.25, 0.2], flame: [0.98, 0.57, 0.14], window: [0.22, 0.74, 0.97], ink: [0.09, 0.12, 0.18] } },
    { name: "Dark UI", values: { hull: [0.12, 0.15, 0.24], accent: [0.51, 0.55, 0.97], flame: [0.98, 0.75, 0.14], window: [0.13, 0.83, 0.93], smoke: [0.39, 0.45, 0.55], ink: [0.89, 0.91, 0.96] } },
    { name: "Monochrome", values: { hull: [1, 1, 1], accent: [0.09, 0.12, 0.18], flame: [0.39, 0.45, 0.55], window: [0.8, 0.84, 0.88], smoke: [0.8, 0.84, 0.88], ink: [0.06, 0.09, 0.15] } },
  ],
  derived: (v) => ({ starOpacity: v.showStars === false ? 0 : 1 }),
  motion: rocketLiftoffMotion,
};

// ── Launchpad fueling ───────────────────────────────────────────────────

/** The rocket tank sight-glass interior: empty and full liquid surface y values. */
const TANK = { x: 74, y: 54, w: 52, h: 98, full: 58, empty: 150 } as const;
const FUEL_FILL_MS = 2600;

const fuelBubbles = [
  { id: "launchpadFuelingBubble0", cx: 88, r: 2.8, delay: 180, ms: 920 },
  { id: "launchpadFuelingBubble1", cx: 102, r: 2.2, delay: 560, ms: 880 },
  { id: "launchpadFuelingBubble2", cx: 112, r: 3.1, delay: 940, ms: 960 },
  { id: "launchpadFuelingBubble3", cx: 95, r: 2.1, delay: 1320, ms: 860 },
] as const;

const steamPuffs = [
  { id: "launchpadFuelingSteam0", x0: 68, y0: 76, x1: 30, y1: 60, r0: 4.5, r1: 11, delay: 0, ms: 1300 },
  { id: "launchpadFuelingSteam1", x0: 68, y0: 76, x1: 24, y1: 72, r0: 4, r1: 12.5, delay: 460, ms: 1300 },
  { id: "launchpadFuelingSteam2", x0: 68, y0: 76, x1: 36, y1: 54, r0: 4, r1: 10, delay: 920, ms: 1300 },
] as const;

const launchpadFuelingMotion: SvgMotion = {
  svg: `<svg viewBox="0 0 200 200"><!-- {{level: float min=0 max=1 default=0.65 label='Fuel level (when still)'}} {{animate: bool default=true label='Animate'}} {{fuel: color default=#6366F1 label='Propellant'}} {{hull: color default=#F8FAFC label='Hull'}} {{accent: color default=#22D3EE label='Readiness glow'}} {{steam: color default=#CBD5E1 label='Vapour'}} {{ink: color default=#1E293B label='Outline'}} {{strokeWidth: float min=1 max=5 default=2.2 step=0.2 label='Stroke width'}} -->`
    + `<defs><clipPath id="launchpadFuelingClip"><rect x="${TANK.x}" y="${TANK.y}" width="${TANK.w}" height="${TANK.h}" rx="8"/></clipPath></defs>`
    // Cryogenic vapour puffs venting from the upper left relief valve.
    + `<g id="launchpadFuelingSteam">${steamPuffs.map((s) => `<circle id="${s.id}" cx="${s.x0}" cy="${s.y0}" r="${s.r0}" fill="{{steam}}" opacity="0"/>`).join("")}</g>`
    // Gantry tower on the right with umbilical arm and readiness LEDs.
    + `<g id="launchpadFuelingGantry">`
    + `<rect x="142" y="42" width="16" height="124" rx="3" fill="none" stroke="{{ink}}" stroke-width="{{strokeWidth}}"/>`
    + `<path d="M142 66 L158 84 M158 66 L142 84 M142 98 L158 116 M158 98 L142 116 M142 130 L158 148 M158 130 L142 148" stroke="{{ink}}" stroke-width="1.4" opacity="0.45"/>`
    + `<path d="M142 96 L126 96" stroke="{{ink}}" stroke-width="{{strokeWidth}}" stroke-linecap="round"/>`
    + `<circle cx="126" cy="96" r="2.8" fill="{{accent}}"/>`
    + `<circle id="launchpadFuelingLed0" cx="150" cy="54" r="3.4" fill="{{accent}}" opacity="0.22"/>`
    + `<circle id="launchpadFuelingLed1" cx="150" cy="88" r="3.4" fill="{{accent}}" opacity="0.22"/>`
    + `<circle id="launchpadFuelingLed2" cx="150" cy="122" r="3.4" fill="{{accent}}" opacity="0.22"/>`
    + `</g>`
    // Launchpad deck and support legs.
    + `<rect x="38" y="164" width="128" height="8" rx="4" fill="{{ink}}"/>`
    + `<path d="M54 172 L46 184 M150 172 L158 184" stroke="{{ink}}" stroke-width="{{strokeWidth}}" stroke-linecap="round"/>`
    // Rocket silhouette and fins.
    + `<path d="M74 132 L58 158 L74 158 Z" fill="{{fuel}}" opacity="0.88" stroke="{{ink}}" stroke-width="{{strokeWidth}}" stroke-linejoin="round"/>`
    + `<path d="M126 132 L142 158 L126 158 Z" fill="{{fuel}}" opacity="0.88" stroke="{{ink}}" stroke-width="{{strokeWidth}}" stroke-linejoin="round"/>`
    + `<path d="M88 154 L84 164 L116 164 L112 154 Z" fill="{{ink}}"/>`
    + `<path d="M100 20 C114 32 126 46 126 60 L126 152 C126 154 124 156 122 156 L78 156 C76 156 74 154 74 152 L74 60 C74 46 86 32 100 20 Z" fill="{{hull}}" stroke="{{ink}}" stroke-width="{{strokeWidth}}" stroke-linejoin="round"/>`
    + `<path d="M100 20 C111 30 120 40 123 50 L77 50 C80 40 89 30 100 20 Z" fill="{{fuel}}" stroke="{{ink}}" stroke-width="{{strokeWidth}}" stroke-linejoin="round"/>`
    // Relief valve nozzle on the left side.
    + `<rect x="66" y="72" width="8" height="6" rx="2" fill="{{ink}}"/>`
    // Clipped propellant tank sight-glass.
    + `<g clip-path="url(#launchpadFuelingClip)">`
    + `<g id="launchpadFuelingLevel" transform="translate(0 {{y0}})">`
    + `<rect x="${TANK.x - 4}" y="0" width="${TANK.w + 8}" height="${TANK.h + 24}" fill="{{fuel}}"/>`
    + `<ellipse id="launchpadFuelingWave0" cx="87" cy="0" rx="16" ry="4.5" fill="{{accent}}" opacity="0.72"/>`
    + `<ellipse id="launchpadFuelingWave1" cx="113" cy="1" rx="16" ry="4.5" fill="{{fuel}}"/>`
    + `${fuelBubbles.map((b) => `<circle id="${b.id}" cx="${b.cx}" cy="76" r="${b.r}" fill="#FFFFFF" opacity="0"/>`).join("")}`
    + `</g></g>`
    // Graduation tick marks across the tank window (25%, 50%, 75%).
    + `<path d="M74 79 H84 M74 103 H88 M74 127 H84" stroke="{{ink}}" stroke-width="1.6" stroke-linecap="round" opacity="0.35"/>`
    + `<rect x="${TANK.x}" y="${TANK.y}" width="${TANK.w}" height="${TANK.h}" rx="8" fill="none" stroke="{{ink}}" stroke-width="{{strokeWidth}}"/>`
    + `<rect x="82" y="62" width="5" height="72" rx="2.5" fill="#FFFFFF" opacity="0.28"/>`
    + `</svg>`,
  animate: [
    { id: "launchpadFuelingLevel", attrs: { transform: ["translate(0 {{y0}})", "translate(0 {{y1}})"] }, ms: FUEL_FILL_MS, ease: "in-out" },
    { id: "launchpadFuelingWave0", attrs: { cy: [-1.5, 2.5], cx: [85, 92] }, ms: 650, repeat: 4, alternate: true, ease: "in-out" },
    { id: "launchpadFuelingWave1", attrs: { cy: [2, -2], cx: [115, 108] }, ms: 650, repeat: 4, alternate: true, ease: "in-out" },
    ...fuelBubbles.flatMap((b): SvgAnimation[] => [
      { id: b.id, attrs: { cy: [84, 8] }, delay: b.delay, ms: b.ms, repeat: 2, ease: "in-out" },
      { id: b.id, attrs: { opacity: [0, 0.7] }, delay: b.delay, ms: 160, ease: "out" },
      { id: b.id, attrs: { opacity: [0.7, 0] }, delay: b.delay + b.ms - 180, ms: 180, ease: "in-out" },
    ]),
    ...steamPuffs.flatMap((s): SvgAnimation[] => [
      { id: s.id, attrs: { cx: [s.x0, s.x1], cy: [s.y0, s.y1], r: [s.r0, s.r1] }, delay: s.delay, ms: s.ms, repeat: 2, ease: "out" },
      { id: s.id, attrs: { opacity: [0, 0.78] }, delay: s.delay, ms: 220, repeat: 2, ease: "out" },
      { id: s.id, attrs: { opacity: [0.78, 0] }, delay: s.delay + 520, ms: s.ms - 520, repeat: 2, ease: "in-out" },
    ]),
    { id: "launchpadFuelingLed2", attrs: { opacity: [0.22, 1] }, delay: 300, ms: 240, ease: "out" },
    { id: "launchpadFuelingLed1", attrs: { opacity: [0.22, 1] }, delay: 1100, ms: 240, ease: "out" },
    { id: "launchpadFuelingLed0", attrs: { opacity: [0.22, 1] }, delay: 1900, ms: 240, ease: "out" },
    { id: "launchpadFuelingLed0", attrs: { opacity: [1, 0.35] }, delay: 2140, ms: 240, repeat: 2, alternate: true, ease: "in-out" },
  ],
};

export const launchpadFueling: VectorEffect = {
  kind: "vector",
  id: "launchpad-fueling",
  name: "Launchpad fueling",
  description: "A geometric rocket tank on its launchpad filling with glowing propellant to how far a job has got, venting cryogenic vapour puffs and blinking readiness lights along the gantry.",
  category: "loader",
  tags: ["loader", "progress", "rocket", "launch", "fuel", "launchpad", "space", "ui"],
  hold: 300,
  presets: [
    { name: "Aerospace", values: { fuel: [0.96, 0.62, 0.04], hull: [0.97, 0.98, 0.99], accent: [0.22, 0.74, 0.97], ink: [0.09, 0.12, 0.18] } },
    { name: "Dark UI", values: { fuel: [0.51, 0.55, 0.97], hull: [0.12, 0.15, 0.24], accent: [0.13, 0.83, 0.93], steam: [0.39, 0.45, 0.55], ink: [0.89, 0.91, 0.96] } },
    { name: "Half fueled", values: { animate: false, level: 0.5 } },
    { name: "Ready", values: { animate: false, level: 1, fuel: [0.06, 0.73, 0.51] } },
  ],
  derived: (v) => {
    const level = Math.max(0, Math.min(1, Number(v.level)));
    const still = r1(TANK.empty - level * (TANK.empty - TANK.full));
    const animate = v.animate === true;
    return {
      y0: animate ? TANK.empty : still,
      y1: animate ? TANK.full : still,
    };
  },
  motion: launchpadFuelingMotion,
};

// ── T-minus countdown ───────────────────────────────────────────────────

const COUNT_MAX = 10;
const COUNT_IN_MS = 200;

const burstRays = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4;
  return {
    id: `tMinusCountdownRay${i}`,
    x0: r1(120 + Math.cos(a) * 66),
    y0: r1(104 + Math.sin(a) * 66),
    x1: r1(120 + Math.cos(a) * 84),
    y1: r1(104 + Math.sin(a) * 84),
    delay: i * 18,
  };
});

const telemetryTicks = Array.from({ length: 24 }, (_, i) => {
  const a = (i * Math.PI) / 12;
  const rIn = i % 3 === 0 ? 74 : 77;
  return `M${r1(120 + Math.cos(a) * rIn)} ${r1(104 + Math.sin(a) * rIn)} L${r1(120 + Math.cos(a) * 81)} ${r1(104 + Math.sin(a) * 81)}`;
}).join(" ");

const tMinusCountdownMotion: SvgMotion = {
  svg: `<svg viewBox="0 0 240 200"><!-- {{from: int min=1 max=${COUNT_MAX} default=3 label='Count from'}} {{step: float min=0.35 max=2 default=0.75 step=0.05 label='Seconds per beat'}} {{prefix: text default='T-MINUS' label='Top label'}} {{finalLabel: text default='LIFTOFF' label='Ignition word'}} {{accent: color default=#6366F1 label='Countdown ring'}} {{ignition: color default=#D97706 label='Ignition flare'}} {{track: color default=#E2E8F0 label='Track'}} {{ink: color default=#0F172A label='Text'}} {{backdrop: bool default=false label='Card backdrop'}} {{background: color default=#FFFFFF label='Backdrop colour'}} -->`
    + `<rect x="8" y="8" width="224" height="184" rx="20" fill="{{background}}" opacity="{{bgA}}"/>`
    + `<g id="tMinusCountdownAll" opacity="0" transform="translate(120 104) scale(0.94 0.94)">`
    + `<g transform="translate(-120 -104)">`
    // Outer mission-control telemetry ticks.
    + `<path d="${telemetryTicks}" stroke="{{ink}}" stroke-width="1.5" stroke-linecap="round" opacity="0.22"/>`
    // Base circular track and draining progress arc.
    + `<circle cx="120" cy="104" r="64" fill="none" stroke="{{track}}" stroke-width="7"/>`
    + `<circle id="tMinusCountdownRing" cx="120" cy="104" r="64" fill="none" stroke="{{accent}}" stroke-width="7" stroke-linecap="round" transform="rotate(-90 120 104)"/>`
    // Ignition flash ring and 8 radial burst rays.
    + `<circle id="tMinusCountdownFlare" cx="120" cy="104" r="64" fill="none" stroke="{{ignition}}" stroke-width="7" opacity="0"/>`
    + `<g id="tMinusCountdownRays">${burstRays.map((ray) => `<line id="${ray.id}" x1="${ray.x0}" y1="${ray.y0}" x2="${ray.x0}" y2="${ray.y0}" stroke="{{ignition}}" stroke-width="3" stroke-linecap="round" opacity="0"/>`).join("")}</g>`
    // Top T-MINUS label.
    + `<text id="tMinusCountdownPrefix" x="120" y="76" text-anchor="middle" font-family="${MONO}" font-size="{{prefixSize}}" font-weight="700" letter-spacing="2" fill="{{ink}}" opacity="0.62">{{prefix}}</text>`
    + `</g></g>`
    // Center countdown digit.
    + `<g id="tMinusCountdownDigitWrap" transform="translate(120 112) scale(1 1)" opacity="1"><text id="tMinusCountdownDigit" x="0" y="18" text-anchor="middle" font-family="${SANS}" font-size="64" font-weight="800" fill="{{ink}}">{{d0}}</text></g>`
    // Final ignition word resting cleanly centered at the end.
    + `<g id="tMinusCountdownFinal" transform="translate(120 104) scale(0.7 0.7)" opacity="0"><text x="0" y="{{finalBase}}" text-anchor="middle" font-family="${SANS}" font-size="{{finalSize}}" font-weight="900" letter-spacing="1.5" fill="{{ignition}}">{{finalLabel}}</text></g>`
    + `</svg>`,
  animate: [
    { id: "tMinusCountdownAll", attrs: { opacity: [0, 1], transform: ["translate(120 104) scale(0.94 0.94)", "translate(120 104) scale(1 1)"] }, ms: COUNT_IN_MS, ease: "out" },
    ...Array.from({ length: COUNT_MAX + 1 }, (_, k): SvgAnimation[] => [
      { id: "tMinusCountdownRing", draw: [n(`ra${k}`), n(`rb${k}`)] as unknown as [number, number], delay: n(`t${k}`), ms: n(`rm${k}`), ease: "linear" },
      { id: "tMinusCountdownDigit", write: `{{d${k}}}`, delay: n(`t${k}`), ms: 0 },
      { id: "tMinusCountdownDigitWrap", attrs: { transform: ["translate(120 112) scale(0.75 0.75)", "translate(120 112) scale(1 1)"] }, delay: n(`t${k}`), ms: n(`pm${k}`), ease: "out" },
    ]).flat(),
    // At ignition: digit, prefix and drained arc clear, flare ring pops, radial ticks shoot out, final word springs in.
    { id: "tMinusCountdownDigitWrap", attrs: { opacity: [1, 0] }, delay: n("igAt"), ms: 80, ease: "out" },
    { id: "tMinusCountdownPrefix", attrs: { opacity: [0.62, 0] }, delay: n("igAt"), ms: 120, ease: "out" },
    { id: "tMinusCountdownRing", attrs: { opacity: [1, 0] }, delay: n("igAt"), ms: 60, ease: "out" },
    { id: "tMinusCountdownFlare", attrs: { opacity: [0, 1], r: [64, 72] }, delay: n("igAt"), ms: 260, ease: "out" },
    { id: "tMinusCountdownFlare", attrs: { opacity: [1, 0.92], r: [72, 64] }, delay: n("igSettle"), ms: 280, ease: "in-out" },
    ...burstRays.flatMap((ray): SvgAnimation[] => [
      { id: ray.id, attrs: { opacity: [0, 1], x2: [ray.x0, ray.x1], y2: [ray.y0, ray.y1] }, delay: n(`rayD${ray.id.slice(-1)}`), ms: 260, ease: "out" },
      { id: ray.id, attrs: { opacity: [1, 0.7], x1: [ray.x0, r1((ray.x0 + ray.x1) * 0.5)] , y1: [ray.y0, r1((ray.y0 + ray.y1) * 0.5)] }, delay: n(`rayF${ray.id.slice(-1)}`), ms: 340, ease: "out" },
    ]),
    { id: "tMinusCountdownFinal", attrs: { opacity: [0, 1], transform: ["translate(120 104) scale(0.7 0.7)", "translate(120 104) scale(1 1)"] }, delay: n("igAt"), ms: 440, ease: POP },
  ],
};

export const tMinusCountdown: VectorEffect = {
  kind: "vector",
  id: "t-minus-countdown",
  name: "T-minus countdown",
  description: "A mission-control T-minus countdown ring ticking down from three (or any start up to ten) with sweeping telemetry arcs and a final ignition burst.",
  category: "ui",
  tags: ["ui", "countdown", "rocket", "launch", "mission", "ignition", "timer", "moment"],
  hold: 900,
  cues: { ignition: 2450 },
  presets: [
    { name: "Dark UI", values: { accent: [0.51, 0.55, 0.97], ignition: [0.98, 0.75, 0.14], track: [0.16, 0.19, 0.29], ink: [0.95, 0.96, 0.99], backdrop: true, background: [0.06, 0.08, 0.14] } },
    { name: "Mission Control", values: { from: 5, step: 0.6, accent: [0.13, 0.83, 0.93], ignition: [0.96, 0.62, 0.04], track: [0.12, 0.16, 0.23], ink: [0.95, 0.96, 0.99], backdrop: true, background: [0.04, 0.06, 0.11] } },
    { name: "Card light", values: { backdrop: true, background: [1, 1, 1], track: [0.89, 0.91, 0.94], ink: [0.06, 0.09, 0.16] } },
    { name: "Quick 3-2-1", values: { from: 3, step: 0.5, prefix: "LAUNCH IN", finalLabel: "GO!" } },
  ],
  derived: (v) => {
    const from = Math.max(1, Math.min(COUNT_MAX, Math.round(Number(v.from)) || 3));
    const stepMs = Math.round(Math.max(0.35, Math.min(2, Number(v.step) || 0.75)) * 1000);
    const prefixSize = fitSize(v.prefix, 120, 11);
    const finalSize = fitSize(v.finalLabel, 126, 24);
    const igAt = COUNT_IN_MS + from * stepMs;
    const out: Record<string, string | number> = {
      bgA: v.backdrop ? 1 : 0,
      prefixSize,
      finalSize,
      finalBase: r1(finalSize * 0.36),
      igAt,
      igSettle: igAt + 260,
      // The ignition cue (declared at the defaults) moves with the count and beat.
      "cue:ignition": igAt,
    };
    for (let i = 0; i < burstRays.length; i++) {
      out[`rayD${i}`] = igAt + burstRays[i]!.delay;
      out[`rayF${i}`] = igAt + 220 + burstRays[i]!.delay;
    }
    for (let k = 0; k <= COUNT_MAX; k++) {
      const s = Math.min(k, from);
      const active = s < from;
      out[`t${k}`] = COUNT_IN_MS + s * stepMs;
      out[`d${k}`] = active ? String(from - s) : "";
      out[`ra${k}`] = active ? r3((from - s) / from) : 0;
      out[`rb${k}`] = active ? r3((from - s - 1) / from) : 0;
      out[`rm${k}`] = active ? stepMs : 0;
      out[`pm${k}`] = active ? Math.min(260, Math.round(stepMs * 0.45)) : 0;
    }
    return out;
  },
  motion: tMinusCountdownMotion,
};

export const launchEffects: VectorEffect[] = [rocketLiftoff, launchpadFueling, tMinusCountdown];
