import type { ControlValue } from "../shader/controls.js";
import type { SvgAnimation, SvgEase } from "../vector/motion.js";
import { textWidthEm } from "./images.js";
import type { VectorEffect } from "./types.js";

/*
 * Game progression: the moments a game tells a player they got somewhere.
 * An XP bar filling and rolling over, a level-up banner, a rank-up badge, an
 * achievement toast, an item unlocking, a loot chest, a reward card, a combo
 * counter, a streak flame, stage-clear stars and a quest list.
 *
 * Each plays once from its "before" (the old level, the locked tile, the
 * closed chest) and rests on its "after", so the last frame is the picture
 * to show still (under reduced motion, or as a server-rendered frame), then
 * loops. Numbers and words are controls, so a host fills them from its own
 * data; the ones over a page draw on a rounded backdrop that `backdrop`
 * turns off. Loot shares one rarity scale (`rarity` 0 to 3: common, rare,
 * epic, legendary), the colours of `GAME_RARITIES`.
 *
 * Animated groups are drawn round 0,0 and placed with `pose`, so every
 * transform has the same shape and tweens number by number.
 */

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** A derived number in an animation's numeric field (`ms`, `delay`, `count`). */
const n = (name: string) => `{{${name}}}` as unknown as number;

/** A whole number from a control, kept to `lo`–`hi`. */
const whole = (v: ControlValue | undefined, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(v) || 0)));

/** A transform placing something drawn round 0,0 at (`x`, `y`), turned `rot` degrees and scaled `sx` by `sy`. */
const pose = (x: number, y: number, sx = 1, rot = 0, sy = sx) => `translate(${r1(x)} ${r1(y)}) rotate(${r1(rot)}) scale(${r2(sx)} ${r2(sy)})`;

/** The font size (at most `max`) at which `text` fits `width`, and its width at that size. */
function fit(text: ControlValue | undefined, width: number, max: number) {
  const em = Math.max(0.6, textWidthEm(String(text ?? "")));
  const size = Math.min(max, width / em);
  return { size: r1(size), length: r1(em * size) };
}

const DISPLAY = `'Arial Black', 'Helvetica Neue', Impact, system-ui, sans-serif`;
const SANS = `system-ui, -apple-system, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif`;

/** A springy pop, and how long it takes to settle. */
const POP: SvgEase = { spring: { stiffness: 260, damping: 13 } };
const POP_MS = 650;
/** Falling or slamming in: slow to start, fastest at the end. */
const SLAM: SvgEase = [0.55, 0, 1, 0.55];
/** A spring that barely overshoots: a card turning to face you. */
const SETTLE: SvgEase = { spring: { stiffness: 210, damping: 21 } };

/** The loot rarity scale: its name, colour, a darker shade and a lighter one. */
export const GAME_RARITIES = [
  { name: "COMMON", color: "#9CA3AF", dark: "#4B5563", light: "#E5E7EB" },
  { name: "RARE", color: "#3B82F6", dark: "#1D4ED8", light: "#BFDBFE" },
  { name: "EPIC", color: "#A855F7", dark: "#7E22CE", light: "#E9D5FF" },
  { name: "LEGENDARY", color: "#F59E0B", dark: "#B45309", light: "#FDE68A" },
] as const;

/** A `rarity` control: 0 common to 3 legendary. */
const rarityControl = (def: number) => `{{rarity: int min=0 max=3 default=${def} label='Rarity (0 common, 1 rare, 2 epic, 3 legendary)'}}`;

/** Placeholders for the picked rarity: `rc` its colour, `rd` darker, `rl` lighter, `rarityName` its name. */
function rarityDerived(v: Record<string, ControlValue>) {
  const r = GAME_RARITIES[whole(v.rarity, 0, 3)]!;
  return { rc: r.color, rd: r.dark, rl: r.light, rarityName: r.name };
}

/** One preset per rarity, by name. */
const RARITY_PRESETS = [
  { name: "Common", values: { rarity: 0 } },
  { name: "Rare", values: { rarity: 1 } },
  { name: "Epic", values: { rarity: 2 } },
  { name: "Legendary", values: { rarity: 3 } },
];

/** The optional rounded backdrop: its controls, its rectangle and its derived opacity (`bgA`). */
const backdropControls = (hex = "#0F1226") => `{{backdrop: bool default=true label='Backdrop'}} {{background: color default=${hex} label='Background'}}`;
const backdropRect = (w: number, h: number) => `<rect width="${w}" height="${h}" rx="20" fill="{{background}}" opacity="{{bgA}}"/>`;
const backdropDerived = (v: Record<string, ControlValue>) => ({ bgA: v.backdrop === false ? 0 : 1 });

/** A five-point star round 0,0, its points `R` out. */
const star = (R: number, inner = R * 0.46) =>
  `M${Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? inner : R;
    return `${r1(Math.cos(a) * q)} ${r1(Math.sin(a) * q)}`;
  }).join(" L")} Z`;

/** A four-point sparkle round 0,0, about 18 out. */
const SPARKLE = "M0 -18 C2 -6 6 -2 18 0 C6 2 2 6 0 18 C-2 6 -6 2 -18 0 C-6 -2 -2 -6 0 -18 Z";

/** A shield round 0,0, about 40 wide and 90 tall. */
const SHIELD = "M0 -44 L36 -30 V2 C36 24 20 38 0 46 C-20 38 -36 24 -36 2 V-30 Z";

/** One-path icons round 0,0, about 16 out. */
const ICONS = {
  trophy:
    "M-10 -14 H10 V-6 C10 2 5 7 0 7 C-5 7 -10 2 -10 -6 Z M-3 6 H3 V11 H7 V15 H-7 V11 H-3 Z M-10 -12 H-16 V-8 C-16 -2 -13 1 -9 2 L-9 -1 C-11 -2 -13 -4 -13 -9 H-10 Z M10 -12 H16 V-8 C16 -2 13 1 9 2 L9 -1 C11 -2 13 -4 13 -9 H10 Z",
  star: star(15),
  bolt: "M3 -16 L-10 2 H-1 L-4 16 L10 -3 H1 Z",
  crown: "M-14 11 L-16 -8 L-7 0 L0 -13 L7 0 L16 -8 L14 11 Z",
  gem: "M-13 -4 L-6 -12 H6 L13 -4 L0 14 Z",
  sword: "M0 -17 L4 -11 V4 H-4 V-11 Z M-10 4 H10 V7.5 H-10 Z M-2.2 7.5 H2.2 V14 H-2.2 Z M-3.5 14 H3.5 V17 H-3.5 Z",
  potion: "M-5 -15 H5 V-12 H3.5 V-5 L11 8 C13 13 10 16 5 16 H-5 C-10 16 -13 13 -11 8 L-3.5 -5 V-12 H-5 Z",
} as const;

const AWARD_ICONS = [ICONS.trophy, ICONS.star, ICONS.bolt, ICONS.crown];
const ITEM_ICONS = [ICONS.gem, ICONS.sword, ICONS.potion, ICONS.star];

/** A sparkle to pop in at (`x`, `y`): its markup, hidden until it pops. */
const sparkle = (id: string, x: number, y: number, fill: string) => `<g id="${id}" transform="${pose(x, y, 0)}"><path d="${SPARKLE}" fill="${fill}"/></g>`;

/** Pops a {@link sparkle} to scale `s` at `at` ms, then twinkles it twice. */
const sparklePop = (id: string, x: number, y: number, s: number, at: number): SvgAnimation[] => [
  { id, attrs: { transform: [pose(x, y, 0), pose(x, y, s)] }, delay: at, ms: 450, ease: POP },
  { id, attrs: { transform: [pose(x, y, s), pose(x, y, s * 0.55, 45)] }, delay: at + 450, ms: 500, repeat: 2, alternate: true },
];

/** A flash: opacity up to `peak` at `at` ms and back to nothing. */
const flash = (id: string, at: number, peak: number | string, down = 320): SvgAnimation[] => [
  { id, attrs: { opacity: [0, peak] }, delay: at, ms: 70, ease: "out" },
  { id, attrs: { opacity: [peak, 0] }, delay: at + 70, ms: down, ease: "out" },
];

/** A scale punch about (`x`, `y`): up to `s` at `at` ms, then springing back. */
const punch = (id: string, x: number, y: number, s: number, at: number, rot = 0): SvgAnimation[] => [
  { id, attrs: { transform: [pose(x, y, 1, rot), pose(x, y, s, rot)] }, delay: at, ms: 110, ease: "out" },
  { id, attrs: { transform: [pose(x, y, s, rot), pose(x, y, 1, rot)] }, delay: at + 110, ms: 500, ease: POP },
];

// ── XP bar ──────────────────────────────────────────────────────────────

/** The XP bar's track. */
const XP = { x: 72, y: 40, w: 228, h: 14 };
/** When the bar's first fill ends, and when a level-up's second one starts. */
const XP_FULL = 1100;
const XP_REFILL = 1350;

export const xpBar: VectorEffect = {
  kind: "vector",
  id: "xp-bar",
  name: "XP bar",
  description: "An experience bar on a HUD plate filling as the points gained count up; when the gain crosses a level it fills to the end, flashes, bumps the level number and fills again from empty.",
  category: "game",
  tags: ["game", "progression", "xp", "experience", "level", "progress", "bar", "hud", "ui"],
  hold: 1400,
  presets: [
    { name: "Level up", values: { from: 70, value: 30, gain: 600, levelUp: true } },
    { name: "Nearly there", values: { from: 62, value: 96, gain: 340 } },
    { name: "Mana blue", values: { bar: [0.22, 0.74, 0.97], label: "Mana", unit: "MP" } },
    { name: "Light", values: { panel: [1, 1, 1], track: [0.9, 0.91, 0.94], ink: [0.07, 0.09, 0.15] } },
  ],
  derived: (v) => {
    const share = (x: ControlValue | undefined) => Math.min(100, Math.max(0, Number(x) || 0)) / 100;
    const up = v.levelUp === true;
    const level = whole(v.level, 1, 998);
    const first = up ? XP.w : r1(share(v.value) * XP.w);
    return {
      a0: r1(share(v.from) * XP.w),
      a1: first,
      b0: up ? 0 : first,
      b1: r1(share(v.value) * XP.w),
      refillMs: up ? 650 : 0,
      lvA: level,
      lvB: up ? level + 1 : level,
      flashA: up ? 0.85 : 0,
      chipUp: pose(38, 38, up ? 1.25 : 1),
    };
  },
  motion: {
    svg: `<svg viewBox="0 0 320 76"><!-- {{label: text default='Experience' label='Label'}} {{level: int min=1 max=998 default=7 label='Level'}} {{from: float min=0 max=100 default=35 step=1 label='Bar at the start (%)'}} {{value: float min=0 max=100 default=80 step=1 label='Bar at the end (%)'}} {{gain: int min=0 max=99999 default=240 label='Points gained'}} {{unit: text default='XP' label='Unit'}} {{levelUp: bool default=false label='Level up on the way'}} {{bar: color default=#A3E635 label='Bar'}} {{track: color default=#2A2F45 label='Track'}} {{panel: color default=#14172A label='Plate'}} {{ink: color default=#F8FAFC label='Text'}} --><defs><clipPath id="xpBarClip"><rect x="${XP.x}" y="${XP.y}" width="${XP.w}" height="${XP.h}" rx="${XP.h / 2}"/></clipPath></defs><rect x="4" y="6" width="312" height="64" rx="18" fill="{{panel}}"/><text x="${XP.x}" y="30" font-family="${SANS}" font-size="12" font-weight="700" fill="{{ink}}" fill-opacity="0.72">{{label}}</text><text id="xpBarGain" x="${XP.x + XP.w}" y="30" text-anchor="end" font-family="${SANS}" font-size="12" font-weight="800" fill="{{bar}}">+0 {{unit}}</text><rect x="${XP.x}" y="${XP.y}" width="${XP.w}" height="${XP.h}" rx="${XP.h / 2}" fill="{{track}}"/><g clip-path="url(#xpBarClip)"><rect id="xpBarFill" x="${XP.x}" y="${XP.y}" width="{{a0}}" height="${XP.h}" fill="{{bar}}"/><rect x="${XP.x}" y="${XP.y}" width="${XP.w}" height="${XP.h / 2}" fill="#FFFFFF" opacity="0.16"/><g id="xpBarShine" transform="translate(-70 0)"><path d="M${XP.x + 14} ${XP.y} h26 l-12 ${XP.h} h-26 Z" fill="#FFFFFF" opacity="0.45"/></g><rect id="xpBarFlash" x="${XP.x}" y="${XP.y}" width="${XP.w}" height="${XP.h}" fill="#FFFFFF" opacity="0"/></g><g stroke="{{panel}}" stroke-opacity="0.45" stroke-width="1.5">${[0.25, 0.5, 0.75].map((u) => `<path d="M${XP.x + XP.w * u} ${XP.y} v${XP.h}"/>`).join("")}</g><circle id="xpBarRing" cx="38" cy="38" r="22" fill="none" stroke="{{bar}}" stroke-width="3" opacity="0"/><g id="xpBarChip" transform="${pose(38, 38, 1)}"><circle r="22" fill="{{bar}}"/><circle r="17.5" fill="none" stroke="{{panel}}" stroke-opacity="0.3" stroke-width="1.5"/><text y="-7" text-anchor="middle" font-family="${SANS}" font-size="8" font-weight="800" fill="{{panel}}" fill-opacity="0.75">LV</text><text id="xpBarLevel" y="11" text-anchor="middle" font-family="${DISPLAY}" font-size="19" font-weight="900" fill="{{panel}}">{{level}}</text></g></svg>`,
    animate: [
      { id: "xpBarFill", attrs: { width: ["{{a0}}", "{{a1}}"] }, delay: 200, ms: XP_FULL - 200, ease: "out" },
      { id: "xpBarFill", attrs: { width: ["{{b0}}", "{{b1}}"] }, delay: XP_REFILL, ms: n("refillMs"), ease: "out" },
      { id: "xpBarGain", count: [0, n("gain")], format: "+{n} {{unit}}", delay: 200, ms: 1500, ease: "out" },
      { id: "xpBarShine", attrs: { transform: ["translate(-70 0)", "translate(250 0)"] }, delay: 350, ms: 800, ease: "in-out" },
      ...flash("xpBarFlash", XP_FULL, "{{flashA}}", 200),
      ...flash("xpBarRing", XP_FULL + 80, "{{flashA}}", 520),
      { id: "xpBarRing", attrs: { r: [22, 40] }, delay: XP_FULL + 80, ms: 590, ease: "out" },
      { id: "xpBarLevel", count: [n("lvA"), n("lvB")], delay: XP_FULL + 80, ms: 0 },
      { id: "xpBarChip", attrs: { transform: [pose(38, 38, 1), "{{chipUp}}"] }, delay: XP_FULL + 80, ms: 110, ease: "out" },
      { id: "xpBarChip", attrs: { transform: ["{{chipUp}}", pose(38, 38, 1)] }, delay: XP_FULL + 190, ms: 500, ease: POP },
    ],
  },
};

// ── Level-up banner ─────────────────────────────────────────────────────

const LEVEL = { x: 180, y: 92 };
/** When the level number changes. */
const LEVEL_AT = 640;

export const levelUpBanner: VectorEffect = {
  kind: "vector",
  id: "level-up-banner",
  name: "Level-up banner",
  description: "A level-up moment: rays fan out and turn behind a shield that springs in, its number punching from the old level to the new one as a ribbon unfurls with the words and sparkles pop round it.",
  category: "game",
  tags: ["game", "progression", "level-up", "level", "banner", "celebration", "reward", "title", "rays"],
  hold: 1600,
  presets: [
    { name: "Royal purple", values: { banner: [0.49, 0.23, 0.93], shield: [0.18, 0.11, 0.4], accent: [0.98, 0.8, 0.08] } },
    { name: "Emerald", values: { banner: [0.02, 0.59, 0.41], shield: [0.03, 0.2, 0.17], accent: [0.65, 0.95, 0.82] } },
    { name: "Prestige", values: { title: "PRESTIGE", subtitle: "Rank reset. Rewards doubled.", level: 2 } },
    { name: "Over the page", values: { backdrop: false } },
  ],
  derived: (v) => {
    const level = whole(v.level, 1, 999);
    const title = fit(v.title, 176, 24);
    // The title sits on the ribbon's middle whatever size it was fitted to.
    return { lvA: Math.max(level - 1, 0), lvB: level, numSize: level > 99 ? 26 : 36, titleSize: title.size, titleLen: title.length, titleY: r1(title.size * 0.36), ...backdropDerived(v) };
  },
  motion: ((): { svg: string; animate: SvgAnimation[] } => {
    const rays = Array.from({ length: 12 }, (_, i) => {
      const a = (i * Math.PI) / 6;
      const half = i % 2 ? 0.1 : 0.15;
      const at = (t: number) => `${r1(Math.cos(t) * 200)} ${r1(Math.sin(t) * 200)}`;
      return `<path d="M0 0 L${at(a - half)} L${at(a + half)} Z"/>`;
    }).join("");
    const sparkles: [number, number, number][] = [
      [96, 64, 0.8],
      [264, 58, 0.65],
      [126, 26, 0.45],
      [240, 122, 0.5],
    ];
    return {
      svg: `<svg viewBox="0 0 360 220"><!-- {{title: text default='LEVEL UP' label='Title'}} {{level: int min=1 max=999 default=8 label='New level'}} {{subtitle: text default='New perks unlocked' label='Line under it (may be empty)'}} {{banner: color default=#E11D48 label='Ribbon'}} {{shield: color default=#1E1B4B label='Shield'}} {{accent: color default=#FACC15 label='Accent'}} {{ink: color default=#FFFFFF label='Text'}} ${backdropControls()} --><defs><radialGradient id="levelUpRayFade" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="190"><stop offset="0.15" stop-color="{{accent}}" stop-opacity="0.6"/><stop offset="1" stop-color="{{accent}}" stop-opacity="0"/></radialGradient><clipPath id="levelUpClip"><rect width="360" height="220" rx="20"/></clipPath></defs>${backdropRect(360, 220)}<g clip-path="url(#levelUpClip)"><g id="levelUpRays" transform="${pose(LEVEL.x, LEVEL.y, 0)}" fill="url(#levelUpRayFade)">${rays}</g></g><circle id="levelUpRing" cx="${LEVEL.x}" cy="${LEVEL.y}" r="40" fill="none" stroke="{{accent}}" stroke-width="4" opacity="0"/><g id="levelUpBadge" transform="${pose(LEVEL.x, LEVEL.y, 0)}"><path d="${SHIELD}" fill="{{shield}}" stroke="{{accent}}" stroke-width="5" stroke-linejoin="round"/><path d="M0 -36 L29 -25 V-8 C12 -14 -12 -14 -29 -8 V-25 Z" fill="#FFFFFF" opacity="0.12"/><g id="levelUpNumber" transform="${pose(0, 2, 1)}"><text id="levelUpValue" y="13" text-anchor="middle" font-family="${DISPLAY}" font-size="{{numSize}}" font-weight="900" fill="{{ink}}">{{lvA}}</text></g></g><g id="levelUpRibbon" transform="${pose(LEVEL.x, 164, 0, 0, 1)}"><path d="M-126 -12 H-98 V26 H-126 L-116 7 Z M126 -12 H98 V26 H126 L116 7 Z" fill="{{banner}}"/><path d="M-126 -12 H-98 V26 H-126 L-116 7 Z M126 -12 H98 V26 H126 L116 7 Z" fill="#000000" opacity="0.3"/><rect x="-106" y="-20" width="212" height="40" rx="4" fill="{{banner}}"/><rect x="-106" y="-20" width="212" height="12" rx="4" fill="#FFFFFF" opacity="0.14"/><text id="levelUpTitle" y="{{titleY}}" text-anchor="middle" textLength="{{titleLen}}" lengthAdjust="spacingAndGlyphs" font-family="${DISPLAY}" font-size="{{titleSize}}" font-weight="900" fill="{{ink}}" opacity="0">{{title}}</text></g><g id="levelUpSub" transform="translate(0 8)" opacity="0"><text x="${LEVEL.x}" y="206" text-anchor="middle" font-family="${SANS}" font-size="12" font-weight="600" fill="{{accent}}">{{subtitle}}</text></g>${sparkles.map(([x, y], i) => sparkle(`levelUpSparkle${i}`, x, y, "{{accent}}")).join("")}</svg>`,
      animate: [
        { id: "levelUpRays", attrs: { transform: [pose(LEVEL.x, LEVEL.y, 0), pose(LEVEL.x, LEVEL.y, 1, 15)] }, ms: 500, ease: "out" },
        { id: "levelUpRays", attrs: { transform: [pose(LEVEL.x, LEVEL.y, 1, 15), pose(LEVEL.x, LEVEL.y, 1, 75)] }, delay: 500, ms: 3200, ease: "linear" },
        { id: "levelUpBadge", attrs: { transform: [pose(LEVEL.x, LEVEL.y, 0), pose(LEVEL.x, LEVEL.y, 1)] }, delay: 120, ms: POP_MS, ease: POP },
        { id: "levelUpValue", count: [n("lvA"), n("lvB")], delay: LEVEL_AT, ms: 0 },
        ...punch("levelUpNumber", 0, 2, 1.5, LEVEL_AT),
        ...flash("levelUpRing", LEVEL_AT, 0.9, 520),
        { id: "levelUpRing", attrs: { r: [40, 104] }, delay: LEVEL_AT, ms: 590, ease: "out" },
        { id: "levelUpRibbon", attrs: { transform: [pose(LEVEL.x, 164, 0, 0, 1), pose(LEVEL.x, 164, 1, 0, 1)] }, delay: 380, ms: POP_MS, ease: POP },
        { id: "levelUpTitle", attrs: { opacity: [0, 1] }, delay: 540, ms: 200 },
        ...sparkles.flatMap(([x, y, s], i) => sparklePop(`levelUpSparkle${i}`, x, y, s, 760 + i * 90)),
        { id: "levelUpSub", attrs: { opacity: [0, 1], transform: ["translate(0 8)", "translate(0 0)"] }, delay: 950, ms: 320, ease: "out" },
      ],
    };
  })(),
};
// ── Rank-up badge ───────────────────────────────────────────────────────

/** The ranks, lowest first: the metal's name, colour, shade and highlight. */
export const GAME_RANKS = [
  { name: "IRON", color: "#6B7280", dark: "#374151", light: "#9CA3AF" },
  { name: "BRONZE", color: "#CD7F32", dark: "#8C5220", light: "#EDB27C" },
  { name: "SILVER", color: "#C0C7D1", dark: "#7B8794", light: "#F1F4F8" },
  { name: "GOLD", color: "#F5B921", dark: "#B7791F", light: "#FFE58A" },
  { name: "DIAMOND", color: "#67D4F5", dark: "#2A8FB8", light: "#DDF6FF" },
] as const;

const RANK = { x: 100, y: 88 };
/** When the badge turns into the new rank. */
const RANK_AT = 820;
/** A rank stripe: a chevron round 0,0. */
const CHEVRON = "M-17 -7 L0 4 L17 -7 V1 L0 12 L-17 1 Z";
const chevronY = (i: number) => 20 - i * 12;

export const rankUpBadge: VectorEffect = {
  kind: "vector",
  id: "rank-up-badge",
  name: "Rank-up badge",
  description: "A rank badge being promoted: the old metal shield rattles, flashes and turns into the next rank's metal as it gains a stripe, laurels draw on either side and a ribbon writes the new rank's name.",
  category: "game",
  tags: ["game", "progression", "rank", "tier", "badge", "promotion", "league", "shield", "reward"],
  hold: 1600,
  presets: [
    { name: "Bronze", values: { rank: 1 } },
    { name: "Silver", values: { rank: 2 } },
    { name: "Diamond", values: { rank: 4 } },
    { name: "Over the page", values: { backdrop: false } },
  ],
  derived: (v) => {
    const rank = whole(v.rank, 1, 4);
    const [old, now] = [GAME_RANKS[rank - 1]!, GAME_RANKS[rank]!];
    const stripes = Object.fromEntries([0, 1, 2, 3].flatMap((i) => [[`stripeA${i}`, i < rank ? 1 : 0], [`stripeS${i}`, i === rank - 1 ? 0 : 1]]));
    // The stripes sit centred on the shield however many there are.
    return { oc: old.color, od: old.dark, ol: old.light, nc: now.color, nd: now.dark, nl: now.light, rankName: now.name, stripesY: r1((rank - 1) * 6 - 14), ...stripes, ...backdropDerived(v) };
  },
  motion: ((): { svg: string; animate: SvgAnimation[] } => {
    const stripe = (i: number, s: string) => `translate(0 ${chevronY(i)}) rotate(0) scale(${s} ${s})`;
    // Leaves up an arc either side of the shield, each lying along it.
    const laurel = (side: 1 | -1) =>
      [0, 1, 2, 3, 4]
        .map((i) => {
          const deg = 24 + i * 21;
          const a = (deg * Math.PI) / 180;
          const [x, y] = [side * Math.sin(a) * 70, Math.cos(a) * 70 + 4];
          return `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="4.6" ry="11" transform="rotate(${r1(side * (70 - deg))} ${r1(x)} ${r1(y)})"/>`;
        })
        .join("");
    return {
      svg: `<svg viewBox="0 0 200 220"><!-- {{rank: int min=1 max=4 default=3 label='Rank reached (1 bronze, 2 silver, 3 gold, 4 diamond)'}} {{ribbon: color default=#BE123C label='Ribbon'}} {{ink: color default=#FFFFFF label='Ribbon text'}} ${backdropControls()} -->${backdropRect(200, 220)}<circle id="rankRing" cx="${RANK.x}" cy="${RANK.y}" r="50" fill="none" stroke="{{nl}}" stroke-width="4" opacity="0"/><g id="rankLaurels" fill="{{nc}}" opacity="0" transform="${pose(RANK.x, RANK.y, 0.7)}">${laurel(1)}${laurel(-1)}</g><g id="rankBadge" transform="${pose(RANK.x, RANK.y, 1)}"><g transform="scale(1.28)"><path id="rankOuter" d="${SHIELD}" fill="{{od}}"/><path id="rankInner" d="${SHIELD}" fill="{{oc}}" transform="scale(0.84)"/><path id="rankSheen" d="M0 -37 L30 -25 V-6 C12 -12 -12 -12 -30 -6 V-25 Z" fill="{{ol}}" opacity="0.55" transform="scale(0.84)"/><g id="rankStripes" fill="{{ol}}" stroke="{{od}}" stroke-width="1.5" stroke-linejoin="round" transform="translate(0 {{stripesY}})">${[0, 1, 2, 3].map((i) => `<g id="rankStripe${i}" transform="${stripe(i, `{{stripeS${i}}}`)}" opacity="{{stripeA${i}}}"><path d="${CHEVRON}"/></g>`).join("")}</g><path id="rankFlash" d="${SHIELD}" fill="#FFFFFF" opacity="0"/></g></g><g id="rankRibbon" transform="${pose(RANK.x, 184, 0, 0, 1)}"><path d="M-74 -8 H-52 V20 H-74 L-66 6 Z M74 -8 H52 V20 H74 L66 6 Z" fill="{{ribbon}}"/><path d="M-74 -8 H-52 V20 H-74 L-66 6 Z M74 -8 H52 V20 H74 L66 6 Z" fill="#000000" opacity="0.3"/><rect x="-60" y="-15" width="120" height="30" rx="4" fill="{{ribbon}}"/><text id="rankName" y="5.5" text-anchor="middle" font-family="${DISPLAY}" font-size="15" font-weight="900" letter-spacing="1.5" fill="{{ink}}">{{rankName}}</text></g>${sparkle("rankSparkle0", 36, 44, "{{nl}}")}${sparkle("rankSparkle1", 166, 34, "{{nl}}")}${sparkle("rankSparkle2", 160, 132, "{{nl}}")}</svg>`,
      animate: [
        // The old badge rattles, harder as it goes.
        { id: "rankBadge", attrs: { transform: [pose(RANK.x, RANK.y, 1, 0), pose(RANK.x, RANK.y, 1, 7)] }, behavior: { type: "oscillate", count: 5 }, delay: 180, ms: 600 },
        // It flashes and turns into the new metal.
        ...flash("rankFlash", RANK_AT - 40, 0.95, 300),
        { id: "rankOuter", attrs: { fill: ["{{od}}", "{{nd}}"] }, delay: RANK_AT, ms: 60 },
        { id: "rankInner", attrs: { fill: ["{{oc}}", "{{nc}}"] }, delay: RANK_AT, ms: 60 },
        { id: "rankSheen", attrs: { fill: ["{{ol}}", "{{nl}}"] }, delay: RANK_AT, ms: 60 },
        { id: "rankStripes", attrs: { fill: ["{{ol}}", "{{nl}}"], stroke: ["{{od}}", "{{nd}}"] }, delay: RANK_AT, ms: 60 },
        ...punch("rankBadge", RANK.x, RANK.y, 1.22, RANK_AT),
        ...flash("rankRing", RANK_AT, 0.9, 520),
        { id: "rankRing", attrs: { r: [50, 98] }, delay: RANK_AT, ms: 590, ease: "out" },
        // The new stripe lands, the laurels grow and the ribbon names the rank.
        ...[0, 1, 2, 3].map((i): SvgAnimation => ({ id: `rankStripe${i}`, attrs: { transform: [stripe(i, `{{stripeS${i}}}`), stripe(i, "1")] }, delay: RANK_AT + 160, ms: POP_MS, ease: POP })),
        { id: "rankLaurels", attrs: { opacity: [0, 1], transform: [pose(RANK.x, RANK.y, 0.7), pose(RANK.x, RANK.y, 1)] }, delay: RANK_AT + 120, ms: POP_MS, ease: POP },
        { id: "rankRibbon", attrs: { transform: [pose(RANK.x, 184, 0, 0, 1), pose(RANK.x, 184, 1, 0, 1)] }, delay: RANK_AT + 200, ms: POP_MS, ease: POP },
        { id: "rankName", write: "{{rankName}}", delay: RANK_AT + 380, ms: 360, ease: "linear" },
        ...sparklePop("rankSparkle0", 36, 44, 0.6, RANK_AT + 260),
        ...sparklePop("rankSparkle1", 166, 34, 0.75, RANK_AT + 360),
        ...sparklePop("rankSparkle2", 160, 132, 0.5, RANK_AT + 460),
      ],
    };
  })(),
};

// ── Achievement unlocked ────────────────────────────────────────────────

const ACH = { x: 190, y: 62, off: 150 };

export const achievementUnlocked: VectorEffect = {
  kind: "vector",
  id: "achievement-unlocked",
  name: "Achievement unlocked",
  description: "An achievement toast springing up from below: its medal spins in with a ring, the achievement's name slides in under a small heading, its points count up in a chip and a shine crosses the card.",
  category: "game",
  tags: ["game", "progression", "achievement", "unlock", "toast", "notification", "trophy", "reward", "ui"],
  hold: 1600,
  presets: [
    { name: "Trophy gold", values: { accent: [0.98, 0.8, 0.08], icon: 0 } },
    { name: "Secret found", values: { kicker: "SECRET FOUND", name: "Behind the waterfall", icon: 1, points: 0, accent: [0.22, 0.74, 0.97] } },
    { name: "Slides away", values: { leave: true } },
    { name: "Light", values: { card: [1, 1, 1], ink: [0.07, 0.09, 0.15], accent: [0.49, 0.23, 0.93] } },
  ],
  derived: (v) => {
    const points = whole(v.points, 0, 9999);
    const name = fit(v.name, points > 0 ? 170 : 236, 17);
    const leave = v.leave === true;
    const stay = Math.round(Math.min(6, Math.max(1, Number(v.stay) || 2.4)) * 1000);
    return {
      nameSize: name.size,
      nameLen: name.length,
      pointsOn: points > 0 ? 1 : 0,
      iconD: AWARD_ICONS[whole(v.icon, 0, 3)]!,
      leaveAt: 1500 + (leave ? stay : 0),
      leaveMs: leave ? 380 : 0,
      outPose: pose(ACH.x, leave ? ACH.off : ACH.y, 1),
      outA: leave ? 0 : 1,
    };
  },
  motion: {
    svg: `<svg viewBox="0 0 380 124"><!-- {{kicker: text default='ACHIEVEMENT UNLOCKED' label='Heading'}} {{name: text default='Speed Runner' label='Achievement'}} {{points: int min=0 max=9999 default=50 label='Points (0: none)'}} {{icon: int min=0 max=3 default=0 label='Medal (0 trophy, 1 star, 2 bolt, 3 crown)'}} {{leave: bool default=false label='Slide away at the end'}} {{stay: float min=1 max=6 default=2.4 step=0.1 label='Time on screen before it leaves (s)'}} {{card: color default=#171A2E label='Card'}} {{accent: color default=#34D399 label='Accent'}} {{ink: color default=#F8FAFC label='Text'}} --><defs><clipPath id="achievementClip"><rect x="-176" y="-42" width="352" height="84" rx="42"/></clipPath></defs><g id="achievementCard" transform="${pose(ACH.x, ACH.off, 0.9)}" opacity="0"><rect x="-176" y="-36" width="352" height="84" rx="42" fill="#000000" opacity="0.22"/><rect x="-176" y="-42" width="352" height="84" rx="42" fill="{{card}}"/><rect x="-175" y="-41" width="350" height="82" rx="41" fill="none" stroke="{{accent}}" stroke-opacity="0.45" stroke-width="2"/><circle id="achievementHalo" cx="-134" cy="0" r="30" fill="none" stroke="{{accent}}" stroke-width="3" opacity="0"/><g id="achievementMedal" transform="${pose(-134, 0, 0, -120)}"><circle r="30" fill="{{accent}}"/><circle r="24.5" fill="none" stroke="{{card}}" stroke-opacity="0.3" stroke-width="1.5"/><path d="{{iconD}}" fill="{{card}}" transform="scale(1.15)"/></g><text id="achievementKicker" x="-90" y="-9" font-family="${SANS}" font-size="10.5" font-weight="800" letter-spacing="1.4" fill="{{accent}}" opacity="0">{{kicker}}</text><g id="achievementName" transform="translate(-14 0)" opacity="0"><text x="-90" y="15" textLength="{{nameLen}}" lengthAdjust="spacingAndGlyphs" font-family="${SANS}" font-size="{{nameSize}}" font-weight="800" fill="{{ink}}">{{name}}</text></g><g opacity="{{pointsOn}}"><g id="achievementPoints" transform="${pose(126, 0, 0)}"><rect x="-34" y="-16" width="68" height="32" rx="16" fill="{{accent}}" fill-opacity="0.18"/><text id="achievementValue" y="5" text-anchor="middle" font-family="${DISPLAY}" font-size="14" font-weight="900" fill="{{accent}}">+0</text></g></g><g clip-path="url(#achievementClip)"><g id="achievementShine" transform="translate(-260 0)"><path d="M0 -42 h44 l-30 84 h-44 Z" fill="#FFFFFF" opacity="0.16"/></g></g></g></svg>`,
    animate: [
      { id: "achievementCard", attrs: { transform: [pose(ACH.x, ACH.off, 0.9), pose(ACH.x, ACH.y, 1)] }, ms: POP_MS, ease: POP },
      { id: "achievementCard", attrs: { opacity: [0, 1] }, ms: 140 },
      { id: "achievementMedal", attrs: { transform: [pose(-134, 0, 0, -120), pose(-134, 0, 1, 0)] }, delay: 240, ms: POP_MS, ease: POP },
      ...flash("achievementHalo", 480, 0.8, 520),
      { id: "achievementHalo", attrs: { r: [30, 52] }, delay: 480, ms: 590, ease: "out" },
      { id: "achievementKicker", attrs: { opacity: [0, 1] }, delay: 360, ms: 220 },
      { id: "achievementName", attrs: { opacity: [0, 1], transform: ["translate(-14 0)", "translate(0 0)"] }, delay: 460, ms: 320, ease: "out" },
      { id: "achievementPoints", attrs: { transform: [pose(126, 0, 0), pose(126, 0, 1)] }, delay: 680, ms: POP_MS, ease: POP },
      { id: "achievementValue", count: [0, n("points")], format: "+{n}", delay: 700, ms: 600, ease: "out" },
      { id: "achievementShine", attrs: { transform: ["translate(-260 0)", "translate(240 0)"] }, delay: 820, ms: 680, ease: "in-out" },
      // Only when it is told to leave: back down the way it came.
      { id: "achievementCard", attrs: { transform: [pose(ACH.x, ACH.y, 1), "{{outPose}}"] }, delay: n("leaveAt"), ms: n("leaveMs"), ease: SLAM },
      { id: "achievementCard", attrs: { opacity: [1, "{{outA}}"] }, delay: n("leaveAt"), ms: n("leaveMs") },
    ],
  },
};

// ── Item unlock ─────────────────────────────────────────────────────────

const ITEM = { x: 100, y: 100 };
/** When the lock gives. */
const ITEM_AT = 800;

/** A clear 1 × 1 picture, where an `<image>` has nothing to show (an empty `href` is not allowed). */
const BLANK_PICTURE = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

export const itemUnlock: VectorEffect = {
  kind: "vector",
  id: "item-unlock",
  name: "Item unlock",
  description: "A locked inventory tile rattling until its padlock springs open and drops away; the tile flashes, lights up in the item's rarity colour and the item (an icon, or a picture of your own) springs out with a tag and sparkles.",
  category: "game",
  tags: ["game", "progression", "unlock", "items", "inventory", "padlock", "rarity", "reward", "skill"],
  hold: 1600,
  presets: [...RARITY_PRESETS, { name: "Skill unlocked", values: { icon: 3, label: "SKILL", rarity: 1 } }],
  derived: (v) => {
    // Only a picture carried in the URL itself: nothing is fetched.
    const picture = /^data:image\//i.test(String(v.picture ?? "").trim()) ? String(v.picture).trim() : "";
    return { ...rarityDerived(v), iconD: ITEM_ICONS[whole(v.icon, 0, 3)]!, labelSize: fit(v.label, 38, 11).size, labelOn: String(v.label ?? "").trim() ? 1 : 0, pictureHref: picture || BLANK_PICTURE, pictureOn: picture ? 1 : 0, iconOn: picture ? 0 : 1 };
  },
  motion: {
    svg: `<svg viewBox="0 0 200 200"><!-- ${rarityControl(2)} {{icon: int min=0 max=3 default=0 label='Item (0 gem, 1 sword, 2 potion, 3 star)'}} {{label: text default='NEW' label='Tag (may be empty)'}} {{picture: text default='' label='Picture (a data:image/ URL; shown in place of the item)'}} {{tile: color default=#1E2233 label='Tile'}} {{lock: color default=#A8B1C4 label='Padlock'}} {{item: color default=#FFFFFF label='Item'}} --><defs><radialGradient id="itemUnlockGlow"><stop offset="0" stop-color="{{rc}}" stop-opacity="0.75"/><stop offset="1" stop-color="{{rc}}" stop-opacity="0"/></radialGradient><clipPath id="itemUnlockClip"><rect x="-62" y="-62" width="124" height="124" rx="22"/></clipPath></defs><g id="itemUnlockTile" transform="${pose(ITEM.x, ITEM.y, 1)}"><rect x="-62" y="-56" width="124" height="124" rx="22" fill="#000000" opacity="0.2"/><rect x="-62" y="-62" width="124" height="124" rx="22" fill="{{tile}}"/><g clip-path="url(#itemUnlockClip)"><circle id="itemUnlockGlowDisc" r="78" fill="url(#itemUnlockGlow)" opacity="0"/></g><rect id="itemUnlockBorder" x="-60" y="-60" width="120" height="120" rx="20" fill="none" stroke="{{rc}}" stroke-width="4" opacity="0"/><rect x="-60" y="-60" width="120" height="120" rx="20" fill="none" stroke="{{lock}}" stroke-opacity="0.25" stroke-width="2" stroke-dasharray="5 7"/><g id="itemUnlockItem" transform="${pose(0, 0, 0, -25)}"><g opacity="{{iconOn}}"><path d="{{iconD}}" fill="{{item}}" stroke="{{rd}}" stroke-width="1.6" stroke-linejoin="round" transform="scale(2.1)"/></g><g opacity="{{pictureOn}}"><image href="{{pictureHref}}" x="-42" y="-42" width="84" height="84" preserveAspectRatio="xMidYMid meet"/></g></g><g id="itemUnlockLock" transform="${pose(0, 0, 1)}"><g id="itemUnlockShackle" transform="translate(0 0)"><path d="M-11 -4 V-14 C-11 -28 11 -28 11 -14 V-4" fill="none" stroke="{{lock}}" stroke-width="6.5" stroke-linecap="round"/></g><rect x="-19" y="-6" width="38" height="31" rx="7" fill="{{lock}}"/><circle cy="6" r="4.2" fill="{{tile}}"/><path d="M-2 8 H2 L3 17 H-3 Z" fill="{{tile}}"/></g><rect id="itemUnlockFlash" x="-62" y="-62" width="124" height="124" rx="22" fill="#FFFFFF" opacity="0"/></g><g opacity="{{labelOn}}"><g id="itemUnlockTag" transform="${pose(152, 46, 0, 12)}"><rect x="-25" y="-12" width="50" height="24" rx="12" fill="{{rc}}" stroke="{{tile}}" stroke-width="3"/><text y="4" text-anchor="middle" font-family="${DISPLAY}" font-size="{{labelSize}}" font-weight="900" fill="#FFFFFF">{{label}}</text></g></g>${sparkle("itemUnlockSparkle0", 34, 150, "{{rl}}")}${sparkle("itemUnlockSparkle1", 170, 118, "{{rl}}")}${sparkle("itemUnlockSparkle2", 44, 34, "{{rl}}")}</svg>`,
    animate: [
      // The tile rattles against its lock.
      { id: "itemUnlockTile", attrs: { transform: [pose(ITEM.x, ITEM.y, 1, 0), pose(ITEM.x, ITEM.y, 1, 5)] }, behavior: { type: "oscillate", count: 5 }, delay: 150, ms: 520 },
      // The shackle springs, the lock drops away.
      { id: "itemUnlockShackle", attrs: { transform: ["translate(0 0)", "translate(0 -10)"] }, delay: ITEM_AT - 130, ms: 130, ease: "out" },
      { id: "itemUnlockLock", attrs: { transform: [pose(0, 0, 1, 0), pose(-10, 96, 0.8, -35)] }, delay: ITEM_AT + 20, ms: 440, ease: SLAM },
      { id: "itemUnlockLock", attrs: { opacity: [1, 0] }, delay: ITEM_AT + 240, ms: 220 },
      // The tile flashes and lights up in the item's rarity.
      ...flash("itemUnlockFlash", ITEM_AT, 0.85, 300),
      { id: "itemUnlockBorder", attrs: { opacity: [0, 1] }, delay: ITEM_AT, ms: 200 },
      { id: "itemUnlockGlowDisc", attrs: { opacity: [0, 1] }, delay: ITEM_AT, ms: 400, ease: "out" },
      ...punch("itemUnlockTile", ITEM.x, ITEM.y, 1.12, ITEM_AT),
      // The item springs out, then its tag and sparkles.
      { id: "itemUnlockItem", attrs: { transform: [pose(0, 0, 0, -25), pose(0, 1, 1, 0)] }, delay: ITEM_AT + 100, ms: POP_MS, ease: POP },
      { id: "itemUnlockTag", attrs: { transform: [pose(152, 46, 0, 12), pose(152, 46, 1, 12)] }, delay: ITEM_AT + 380, ms: POP_MS, ease: POP },
      ...sparklePop("itemUnlockSparkle0", 34, 150, 0.55, ITEM_AT + 260),
      ...sparklePop("itemUnlockSparkle1", 170, 118, 0.45, ITEM_AT + 360),
      ...sparklePop("itemUnlockSparkle2", 44, 34, 0.65, ITEM_AT + 460),
    ],
  },
};

// ── Loot chest ──────────────────────────────────────────────────────────

/** The chest: where its base and its hinge are, and when its lid opens. */
const CHEST = { x: 120, base: 190, hinge: 124 };
const CHEST_AT = 820;
/** Each coin: where it tops out and where it lands. */
const COINS: [number, number, number, number][] = [
  [70, 62, 40, 186],
  [96, 44, 66, 192],
  [150, 40, 182, 190],
  [176, 66, 204, 186],
  [58, 92, 22, 194],
  [188, 96, 222, 194],
];

export const lootChest: VectorEffect = {
  kind: "vector",
  id: "loot-chest",
  name: "Loot chest",
  description: "A treasure chest shaking, then throwing its lid open: a beam in the loot's rarity colour pours out, coins arc out to land either side and the prize rises out of it and hovers.",
  category: "game",
  tags: ["game", "progression", "loot", "chest", "treasure", "reward", "rarity", "coin", "open"],
  hold: 1800,
  presets: [...RARITY_PRESETS, { name: "Iron chest", values: { wood: [0.28, 0.32, 0.4], trim: [0.75, 0.78, 0.83] } }, { name: "Over the page", values: { backdrop: false } }],
  derived: (v) => ({ ...rarityDerived(v), iconD: ITEM_ICONS[whole(v.icon, 0, 3)]!, ...backdropDerived(v) }),
  motion: ((): { svg: string; animate: SvgAnimation[] } => {
    const lidShape = "M-56 4 V-18 C-56 -36 -30 -42 0 -42 C30 -42 56 -36 56 -18 V4 Z";
    const lid = (y: number, sy: number) => pose(0, y, 1, 0, sy);
    const hingeY = CHEST.hinge - CHEST.base;
    const coins = COINS.map((_, i) => `<g id="lootCoin${i}" transform="${pose(CHEST.x, CHEST.hinge + 8, 0.6)}"><circle r="8" fill="{{coin}}" stroke="{{trim}}" stroke-width="2"/><circle r="4" fill="none" stroke="#FFFFFF" stroke-opacity="0.6" stroke-width="1.5"/></g>`).join("");
    return {
      svg: `<svg viewBox="0 0 240 220"><!-- ${rarityControl(3)} {{icon: int min=0 max=3 default=0 label='Prize (0 gem, 1 sword, 2 potion, 3 star)'}} {{wood: color default=#8B5A2B label='Chest'}} {{trim: color default=#D99A1C label='Trim'}} {{coin: color default=#FDE047 label='Coins'}} ${backdropControls()} --><defs><linearGradient id="lootChestBeam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="{{rl}}" stop-opacity="0.95"/><stop offset="0.35" stop-color="{{rc}}" stop-opacity="0.6"/><stop offset="1" stop-color="{{rc}}" stop-opacity="0"/></linearGradient><clipPath id="lootChestClip"><rect width="240" height="220" rx="20"/></clipPath></defs>${backdropRect(240, 220)}<g clip-path="url(#lootChestClip)"><ellipse cx="${CHEST.x}" cy="${CHEST.base + 2}" rx="72" ry="9" fill="#000000" opacity="0.3"/><g id="lootChestBody" transform="${pose(CHEST.x, CHEST.base, 1)}"><g id="lootChestLid" transform="${lid(hingeY, 1)}"><path d="${lidShape}" fill="{{wood}}"/><path d="M-56 4 V-18 C-56 -29 -46 -35 -34 -38 V4 Z M56 4 V-18 C56 -29 46 -35 34 -38 V4 Z M-8 -42 H8 V4 H-8 Z" fill="{{trim}}"/><path d="${lidShape}" fill="#FFFFFF" opacity="0.1"/><path id="lootChestInside" d="${lidShape}" fill="#000000" opacity="0" transform="scale(0.86 0.8)"/></g></g><g id="lootChestRays" transform="${pose(CHEST.x, CHEST.hinge, 1, 0, 0)}" opacity="0"><path d="M-44 0 L-92 -150 H92 L44 0 Z" fill="url(#lootChestBeam)"/><path d="M-16 0 L-30 -150 H30 L16 0 Z" fill="url(#lootChestBeam)"/></g>${coins}<g id="lootChestFront" transform="${pose(CHEST.x, CHEST.base, 1)}"><ellipse id="lootChestMouth" cx="0" cy="${hingeY + 2}" rx="50" ry="8" fill="{{rl}}" opacity="0"/><rect x="-54" y="${hingeY}" width="108" height="${-hingeY}" rx="7" fill="{{wood}}"/><rect x="-54" y="${hingeY}" width="108" height="${-hingeY}" rx="7" fill="#000000" opacity="0.14"/><path d="M-54 ${hingeY + 7} a7 7 0 0 1 7 -7 H-34 V0 H-47 a7 7 0 0 1 -7 -7 Z M54 ${hingeY + 7} a7 7 0 0 0 -7 -7 H34 V0 H47 a7 7 0 0 0 7 -7 Z" fill="{{trim}}"/><rect x="-54" y="${hingeY}" width="108" height="9" rx="4" fill="{{trim}}"/><rect x="-11" y="${hingeY + 4}" width="22" height="26" rx="5" fill="{{trim}}" stroke="{{wood}}" stroke-width="2"/><circle cy="${hingeY + 15}" r="3.2" fill="{{wood}}"/><path d="M-1.6 ${hingeY + 16} h3.2 l1 7 h-5.2 Z" fill="{{wood}}"/></g><g id="lootChestPrize" transform="${pose(CHEST.x, CHEST.hinge, 0)}" opacity="0"><circle r="26" fill="{{rc}}" opacity="0.35"/><path d="{{iconD}}" fill="{{rl}}" stroke="#FFFFFF" stroke-width="1.4" stroke-linejoin="round" transform="scale(1.7)"/></g></g>${sparkle("lootChestSparkle0", 62, 40, "{{rl}}")}${sparkle("lootChestSparkle1", 186, 30, "{{rl}}")}${sparkle("lootChestSparkle2", 168, 96, "#FFFFFF")}</svg>`,
      animate: [
        // Something inside wants out: two rattles.
        ...["lootChestBody", "lootChestFront"].flatMap((id): SvgAnimation[] => [
          { id, attrs: { transform: [pose(CHEST.x, CHEST.base, 1, 0), pose(CHEST.x, CHEST.base, 1, 4)] }, behavior: { type: "oscillate", count: 3 }, delay: 150, ms: 280 },
          { id, attrs: { transform: [pose(CHEST.x, CHEST.base, 1, 0), pose(CHEST.x, CHEST.base, 1, 5)] }, behavior: { type: "oscillate", count: 3 }, delay: 500, ms: 280 },
        ]),
        // The lid is thrown back: seen from the front it shortens, and shows its inside.
        { id: "lootChestLid", attrs: { transform: [lid(hingeY, 1), lid(hingeY - 3, 0.5)] }, delay: CHEST_AT, ms: 520, ease: POP },
        { id: "lootChestInside", attrs: { opacity: [0, 0.5] }, delay: CHEST_AT, ms: 160 },
        { id: "lootChestMouth", attrs: { opacity: [0, 1] }, delay: CHEST_AT, ms: 160 },
        { id: "lootChestRays", attrs: { opacity: [0, 1], transform: [pose(CHEST.x, CHEST.hinge, 1, 0, 0), pose(CHEST.x, CHEST.hinge, 1, 0, 1)] }, delay: CHEST_AT + 40, ms: 420, ease: "out" },
        { id: "lootChestRays", attrs: { opacity: [1, 0.7] }, delay: CHEST_AT + 600, ms: 700, repeat: 2, alternate: true },
        // Coins arc out and land either side.
        ...COINS.flatMap(([ax, ay, lx, ly], i): SvgAnimation[] => [
          { id: `lootCoin${i}`, attrs: { transform: [pose(CHEST.x, CHEST.hinge + 8, 0.6), pose(ax, ay, 1, 0, 0.5)] }, delay: CHEST_AT + 60 + i * 55, ms: 330, ease: "out" },
          { id: `lootCoin${i}`, attrs: { transform: [pose(ax, ay, 1, 0, 0.5), pose(lx, ly, 1, 0, 1)] }, delay: CHEST_AT + 390 + i * 55, ms: 380, ease: SLAM },
          { id: `lootCoin${i}`, attrs: { transform: [pose(lx, ly, 1, 0, 1), pose(lx, ly - 7, 1, 0, 0.8)] }, behavior: { type: "pulse" }, delay: CHEST_AT + 770 + i * 55, ms: 240 },
        ]),
        // The prize rises out and hovers.
        { id: "lootChestPrize", attrs: { opacity: [0, 1] }, delay: CHEST_AT + 260, ms: 120 },
        { id: "lootChestPrize", attrs: { transform: [pose(CHEST.x, CHEST.hinge, 0), pose(CHEST.x, 70, 1)] }, delay: CHEST_AT + 260, ms: 700, ease: POP },
        { id: "lootChestPrize", attrs: { transform: [pose(CHEST.x, 70, 1), pose(CHEST.x, 63, 1)] }, delay: CHEST_AT + 960, ms: 700, repeat: 2, alternate: true },
        ...sparklePop("lootChestSparkle0", 62, 40, 0.6, CHEST_AT + 520),
        ...sparklePop("lootChestSparkle1", 186, 30, 0.75, CHEST_AT + 640),
        ...sparklePop("lootChestSparkle2", 168, 96, 0.4, CHEST_AT + 760),
      ],
    };
  })(),
};

// ── Reward card ─────────────────────────────────────────────────────────

const CARD = { x: 110, y: 138, w: 150, h: 208 };
/** When the card has turned edge-on. */
const CARD_AT = 820;

export const rewardCard: VectorEffect = {
  kind: "vector",
  id: "reward-card",
  name: "Reward card",
  description: "A face-down reward card floating in, wobbling, then flipping over to show what was won: its art, name and rarity, lit from behind in the rarity's colour as a shine crosses its face.",
  category: "game",
  tags: ["game", "progression", "reward", "card", "flip", "reveal", "rarity", "loot", "gacha"],
  hold: 1800,
  presets: [...RARITY_PRESETS, { name: "Over the page", values: { backdrop: false } }],
  derived: (v) => {
    const rarity = whole(v.rarity, 0, 3);
    const title = fit(v.title, CARD.w - 26, 15);
    const pips = Object.fromEntries([0, 1, 2, 3].map((i) => [`pip${i}`, i <= rarity ? 1 : 0.2]));
    return { ...rarityDerived(v), iconD: ITEM_ICONS[whole(v.icon, 0, 3)]!, titleSize: title.size, titleLen: title.length, ...pips, ...backdropDerived(v) };
  },
  motion: ((): { svg: string; animate: SvgAnimation[] } => {
    const [hw, hh] = [CARD.w / 2, CARD.h / 2];
    const edge = `<rect x="${-hw}" y="${-hh}" width="${CARD.w}" height="${CARD.h}" rx="14"`;
    const flip = (sx: number) => pose(0, 0, sx, 0, 1);
    return {
      svg: `<svg viewBox="0 0 220 276"><!-- ${rarityControl(2)} {{title: text default='Phoenix Blade' label='Reward'}} {{icon: int min=0 max=3 default=1 label='Art (0 gem, 1 sword, 2 potion, 3 star)'}} {{back: color default=#312E81 label='Card back'}} {{face: color default=#12152A label='Card face'}} {{ink: color default=#F8FAFC label='Text'}} ${backdropControls()} --><defs><radialGradient id="rewardCardGlow"><stop offset="0.3" stop-color="{{rc}}" stop-opacity="0.75"/><stop offset="1" stop-color="{{rc}}" stop-opacity="0"/></radialGradient><clipPath id="rewardCardClip">${edge}/></clipPath></defs>${backdropRect(220, 276)}<ellipse id="rewardCardAura" cx="${CARD.x}" cy="${CARD.y}" rx="108" ry="134" fill="url(#rewardCardGlow)" opacity="0"/><g id="rewardCardFloat" transform="${pose(CARD.x, CARD.y + 34, 0.9)}" opacity="0"><g id="rewardCardBack" transform="${flip(1)}">${edge} fill="{{back}}"/><rect x="${-hw + 8}" y="${-hh + 8}" width="${CARD.w - 16}" height="${CARD.h - 16}" rx="9" fill="none" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="2"/><path d="M0 -54 L38 0 L0 54 L-38 0 Z" fill="#FFFFFF" opacity="0.1"/><path d="M0 -34 L24 0 L0 34 L-24 0 Z" fill="none" stroke="#FFFFFF" stroke-opacity="0.4" stroke-width="2"/><text y="13" text-anchor="middle" font-family="${DISPLAY}" font-size="36" font-weight="900" fill="#FFFFFF" fill-opacity="0.85">?</text></g><g id="rewardCardFront" transform="${flip(0)}">${edge} fill="{{face}}"/><g clip-path="url(#rewardCardClip)"><rect x="${-hw}" y="${-hh}" width="${CARD.w}" height="118" fill="{{rd}}"/><circle cy="-44" r="62" fill="{{rc}}" opacity="0.55"/><circle cy="-44" r="40" fill="{{rl}}" opacity="0.3"/><g id="rewardCardShine" transform="translate(-170 0)"><path d="M0 ${-hh} h46 l-50 ${CARD.h} h-46 Z" fill="#FFFFFF" opacity="0.22"/></g></g><path d="{{iconD}}" fill="#FFFFFF" stroke="{{rd}}" stroke-width="1.2" stroke-linejoin="round" transform="translate(0 -44) scale(2.6)"/><text y="42" text-anchor="middle" textLength="{{titleLen}}" lengthAdjust="spacingAndGlyphs" font-family="${SANS}" font-size="{{titleSize}}" font-weight="800" fill="{{ink}}">{{title}}</text><text y="62" text-anchor="middle" font-family="${SANS}" font-size="9.5" font-weight="800" letter-spacing="2" fill="{{rc}}">{{rarityName}}</text><g fill="{{rc}}">${[0, 1, 2, 3].map((i) => `<path d="${star(6)}" transform="translate(${(i - 1.5) * 17} 82)" opacity="{{pip${i}}}"/>`).join("")}</g>${edge} fill="none" stroke="{{rc}}" stroke-width="4"/></g></g>${sparkle("rewardCardSparkle0", 26, 60, "{{rl}}")}${sparkle("rewardCardSparkle1", 196, 44, "{{rl}}")}${sparkle("rewardCardSparkle2", 190, 214, "{{rl}}")}</svg>`,
      animate: [
        // Floats in face down and wobbles.
        { id: "rewardCardFloat", attrs: { opacity: [0, 1] }, ms: 160 },
        { id: "rewardCardFloat", attrs: { transform: [pose(CARD.x, CARD.y + 34, 0.9), pose(CARD.x, CARD.y, 1)] }, ms: 420, ease: "out" },
        { id: "rewardCardFloat", attrs: { transform: [pose(CARD.x, CARD.y, 1, 0), pose(CARD.x, CARD.y, 1, 5)] }, behavior: { type: "oscillate", count: 2 }, delay: 440, ms: 230 },
        // Turns edge-on, then round to its face.
        { id: "rewardCardBack", attrs: { transform: [flip(1), flip(0)] }, delay: CARD_AT - 150, ms: 150, ease: SLAM },
        { id: "rewardCardFront", attrs: { transform: [flip(0), flip(1)] }, delay: CARD_AT, ms: 520, ease: SETTLE },
        ...punch("rewardCardFloat", CARD.x, CARD.y, 1.07, CARD_AT + 60),
        { id: "rewardCardAura", attrs: { opacity: [0, 1] }, delay: CARD_AT, ms: 320, ease: "out" },
        { id: "rewardCardAura", attrs: { opacity: [1, 0.6] }, delay: CARD_AT + 500, ms: 700, repeat: 2, alternate: true },
        { id: "rewardCardShine", attrs: { transform: ["translate(-170 0)", "translate(190 0)"] }, delay: CARD_AT + 420, ms: 620, ease: "in-out" },
        ...sparklePop("rewardCardSparkle0", 26, 60, 0.6, CARD_AT + 240),
        ...sparklePop("rewardCardSparkle1", 196, 44, 0.75, CARD_AT + 340),
        ...sparklePop("rewardCardSparkle2", 190, 214, 0.5, CARD_AT + 440),
      ],
    };
  })(),
};

// ── Combo counter ───────────────────────────────────────────────────────

const COMBO = { x: 130, y: 92 };
/** When the count starts and how long it runs. */
const COMBO_AT = 380;
const COMBO_MS = 900;
/** The most hits it punches for: a longer run still counts, at this many punches. */
const COMBO_HITS = 8;
const COMBO_BAR = { x: 62, w: 136 };

export const comboCounter: VectorEffect = {
  kind: "vector",
  id: "combo-counter",
  name: "Combo counter",
  description: "A slanted combo multiplier slamming in and punching bigger with every hit as it counts up and heats from one colour to another, speed lines flicking past and a timer bar draining under it.",
  category: "game",
  tags: ["game", "progression", "combo", "multiplier", "counter", "hit", "streak", "arcade", "hud"],
  hold: 1200,
  presets: [
    { name: "First hits", values: { from: 0, to: 3 } },
    { name: "Hundred chain", values: { from: 92, to: 100, label: "CHAIN" } },
    { name: "Ice", values: { color: [0.65, 0.91, 0.98], hot: [0.23, 0.51, 0.96], ink: [0.05, 0.1, 0.3] } },
    { name: "No timer", values: { timer: false } },
    { name: "Over the page", values: { backdrop: false } },
  ],
  derived: (v) => {
    const [from, to] = [whole(v.from, 0, 999), whole(v.to, 0, 999)];
    // One punch per hit, sharing the count's time. The punches there is no hit for come first and do nothing, so the real ones, later in the list, win.
    const hits = Math.min(COMBO_HITS, Math.max(1, Math.abs(to - from)));
    const hitMs = Math.round(COMBO_MS / hits);
    const punches = Object.fromEntries(
      Array.from({ length: COMBO_HITS }, (_, slot) => {
        const hit = slot - (COMBO_HITS - hits);
        return [[`hitAt${slot}`, COMBO_AT + Math.max(hit, 0) * hitMs], [`hitMs${slot}`, hit < 0 ? 0 : hitMs], [`hitUp${slot}`, pose(COMBO.x, COMBO.y, hit < 0 ? 1 : 1.22, -6)]];
      }).flat(),
    );
    return { ...punches, valueSize: Math.max(from, to) > 99 ? 58 : 76, labelSize: fit(v.label, 150, 20).size, timerA: v.timer === false ? 0 : 1, ...backdropDerived(v) };
  },
  motion: ((): { svg: string; animate: SvgAnimation[] } => {
    const lines: [number, number, number][] = [
      [34, 52, 46],
      [20, 84, 30],
      [40, 112, 38],
      [198, 44, 40],
      [214, 76, 30],
      [196, 108, 44],
    ];
    return {
      svg: `<svg viewBox="0 0 260 180"><!-- {{from: int min=0 max=999 default=7 label='Combo at the start'}} {{to: int min=0 max=999 default=12 label='Combo at the end'}} {{label: text default='COMBO' label='Word under it'}} {{timer: bool default=true label='Timer bar'}} {{color: color default=#FACC15 label='Number'}} {{hot: color default=#F43F5E label='Number at the end'}} {{ink: color default=#1F1235 label='Outline'}} {{text: color default=#F8FAFC label='Word and timer'}} ${backdropControls()} -->${backdropRect(260, 180)}<g stroke="{{text}}" stroke-width="4" stroke-linecap="round">${lines.map(([x, y, w], i) => `<path id="comboLine${i}" d="M${x} ${y} h${w}" opacity="0" transform="translate(0 0) skewX(-12)"/>`).join("")}</g><circle id="comboRing" cx="${COMBO.x}" cy="${COMBO.y - 22}" r="30" fill="none" stroke="{{hot}}" stroke-width="5" opacity="0"/><g id="comboNumber" transform="${pose(COMBO.x, COMBO.y, 0, -6)}"><text id="comboValue" text-anchor="middle" font-family="${DISPLAY}" font-size="{{valueSize}}" font-weight="900" font-style="italic" fill="{{color}}" stroke="{{ink}}" stroke-width="7" stroke-linejoin="round" paint-order="stroke">×{{from}}</text></g><g id="comboLabel" transform="${pose(COMBO.x, 134, 0, -6)}"><text text-anchor="middle" font-family="${DISPLAY}" font-size="{{labelSize}}" font-weight="900" font-style="italic" letter-spacing="3" fill="{{text}}" stroke="{{ink}}" stroke-width="4" stroke-linejoin="round" paint-order="stroke">{{label}}</text></g><g opacity="{{timerA}}"><rect x="${COMBO_BAR.x}" y="152" width="${COMBO_BAR.w}" height="7" rx="3.5" fill="{{text}}" opacity="0.2"/><rect id="comboTimer" x="${COMBO_BAR.x}" y="152" width="${COMBO_BAR.w}" height="7" rx="3.5" fill="{{color}}"/></g></svg>`,
      animate: [
        { id: "comboNumber", attrs: { transform: [pose(COMBO.x, COMBO.y, 0, -6), pose(COMBO.x, COMBO.y, 1, -6)] }, ms: 360, ease: POP },
        { id: "comboLabel", attrs: { transform: [pose(COMBO.x, 134, 0, -6), pose(COMBO.x, 134, 1, -6)] }, delay: 120, ms: 400, ease: POP },
        // One punch per hit as it counts, heating up.
        { id: "comboValue", count: [n("from"), n("to")], format: "×{n}", delay: COMBO_AT, ms: COMBO_MS, ease: "linear" },
        { id: "comboValue", attrs: { fill: ["{{color}}", "{{hot}}"] }, delay: COMBO_AT, ms: COMBO_MS, ease: "linear" },
        ...Array.from({ length: COMBO_HITS }, (_, slot): SvgAnimation => ({ id: "comboNumber", attrs: { transform: [pose(COMBO.x, COMBO.y, 1, -6), `{{hitUp${slot}}}`] }, behavior: { type: "pulse" }, delay: n(`hitAt${slot}`), ms: n(`hitMs${slot}`) })),
        ...lines.flatMap(([, , w], i): SvgAnimation[] => {
          const at = COMBO_AT + i * 130;
          const dx = i < 3 ? -w : w;
          return [...flash(`comboLine${i}`, at, 0.7, 200), { id: `comboLine${i}`, attrs: { transform: ["translate(0 0) skewX(-12)", `translate(${dx} 0) skewX(-12)`] }, delay: at, ms: 270, ease: "out" }];
        }),
        // The last hit lands hardest.
        ...punch("comboNumber", COMBO.x, COMBO.y, 1.4, COMBO_AT + COMBO_MS, -6),
        ...flash("comboRing", COMBO_AT + COMBO_MS, 0.9, 480),
        { id: "comboRing", attrs: { r: [30, 96] }, delay: COMBO_AT + COMBO_MS, ms: 550, ease: "out" },
        { id: "comboTimer", attrs: { width: [COMBO_BAR.w, r1(COMBO_BAR.w * 0.88)] }, delay: COMBO_AT, ms: COMBO_MS, ease: "linear" },
        { id: "comboTimer", attrs: { width: [COMBO_BAR.w, r1(COMBO_BAR.w * 0.45)] }, delay: COMBO_AT + COMBO_MS, ms: 1700, ease: "linear" },
      ],
    };
  })(),
};

// ── Streak flame ────────────────────────────────────────────────────────

const FLAME = { x: 100, y: 86 };
/** The flame at two moments of its flicker: the same curves, so one morphs to the other. */
const FLAME_A = "M0 -62 C10 -40 40 -22 40 10 C40 34 22 50 0 50 C-22 50 -40 34 -40 10 C-40 -6 -30 -16 -22 -26 C-20 -12 -12 -8 -8 -14 C-2 -24 -8 -44 0 -62 Z";
const FLAME_B = "M6 -67 C13 -43 37 -24 39 10 C39 35 22 50 0 50 C-22 50 -41 35 -40 9 C-40 -8 -33 -17 -27 -30 C-22 -14 -14 -9 -10 -16 C-3 -27 -5 -47 6 -67 Z";
const WEEK_X = (i: number) => 100 + (i - 3) * 19;
const WEEK_Y = 196;

export const streakFlame: VectorEffect = {
  kind: "vector",
  id: "streak-flame",
  name: "Streak flame",
  description: "A flickering flame holding a day count that ticks up by one with a punch, embers rising off it, over a row of seven dots for the week where today's dot pops in.",
  category: "game",
  tags: ["game", "progression", "streak", "flames", "daily", "habit", "counter", "fire", "retention"],
  hold: 600,
  presets: [
    { name: "First day", values: { days: 1 } },
    { name: "Blue flame", values: { flame: [0.23, 0.51, 0.96], core: [0.65, 0.95, 0.99], ink: [0.07, 0.15, 0.4] } },
    { name: "Hundred days", values: { days: 100, flame: [0.86, 0.15, 0.47], core: [0.99, 0.75, 0.3], ink: [0.4, 0.05, 0.2] } },
    { name: "Over the page", values: { backdrop: false } },
  ],
  derived: (v) => {
    const days = whole(v.days, 1, 9999);
    const today = (days - 1) % 7;
    const dots = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].flatMap((i) => [[`dotA${i}`, i <= today ? 1 : 0], [`dotS${i}`, i === today ? 0 : 1]]));
    return { dayA: days - 1, dayB: days, daySize: days > 999 ? 22 : days > 99 ? 28 : 36, labelSize: fit(v.label, 160, 13).size, ...dots, ...backdropDerived(v) };
  },
  motion: ((): { svg: string; animate: SvgAnimation[] } => {
    const dot = (i: number, s: string) => `translate(${WEEK_X(i)} ${WEEK_Y}) rotate(0) scale(${s} ${s})`;
    const embers: [number, number, number][] = [
      [-24, 0, 0],
      [20, 380, 1],
      [-6, 760, 0],
      [30, 1140, 1],
    ];
    return {
      svg: `<svg viewBox="0 0 200 220"><!-- {{days: int min=1 max=9999 default=12 label='Days in the streak'}} {{label: text default='DAY STREAK' label='Words under it'}} {{flame: color default=#F97316 label='Flame'}} {{core: color default=#FDE047 label='Flame core'}} {{ink: color default=#7C2D12 label='Number outline'}} {{text: color default=#F8FAFC label='Words and dots'}} ${backdropControls()} -->${backdropRect(200, 220)}<g fill="{{core}}">${embers.map((_, i) => `<circle id="streakEmber${i}" cx="${FLAME.x}" cy="${FLAME.y - 30}" r="3" opacity="0"/>`).join("")}</g><g id="streakFlame" transform="${pose(FLAME.x, FLAME.y, 0.5)}" opacity="0"><path id="streakOuter" d="${FLAME_A}" fill="{{flame}}"/><g transform="translate(0 17) scale(0.6)"><path id="streakCore" d="${FLAME_B}" fill="{{core}}"/></g><g id="streakNumber" transform="${pose(0, 22, 1)}"><text id="streakDays" y="12" text-anchor="middle" font-family="${DISPLAY}" font-size="{{daySize}}" font-weight="900" fill="#FFFFFF" stroke="{{ink}}" stroke-width="5" stroke-linejoin="round" paint-order="stroke">{{dayA}}</text></g></g><text x="${FLAME.x}" y="170" text-anchor="middle" font-family="${DISPLAY}" font-size="{{labelSize}}" font-weight="900" letter-spacing="2" fill="{{text}}">{{label}}</text><g fill="{{text}}" opacity="0.22">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<circle cx="${WEEK_X(i)}" cy="${WEEK_Y}" r="5.5"/>`).join("")}</g><g fill="{{flame}}">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<g id="streakDot${i}" transform="${dot(i, `{{dotS${i}}}`)}" opacity="{{dotA${i}}}"><circle r="5.5"/></g>`).join("")}</g></svg>`,
      animate: [
        { id: "streakFlame", attrs: { opacity: [0, 1] }, ms: 140 },
        { id: "streakFlame", attrs: { transform: [pose(FLAME.x, FLAME.y, 0.5), pose(FLAME.x, FLAME.y, 1)] }, ms: POP_MS, ease: POP },
        // The flicker: an even number of turns each, so both end as they began.
        { id: "streakOuter", attrs: { d: [FLAME_A, FLAME_B] }, ms: 380, repeat: 8, alternate: true },
        { id: "streakCore", attrs: { d: [FLAME_B, FLAME_A] }, ms: 304, repeat: 10, alternate: true },
        { id: "streakDays", count: [n("dayA"), n("dayB")], delay: 700, ms: 0 },
        ...punch("streakNumber", 0, 22, 1.5, 700),
        ...[0, 1, 2, 3, 4, 5, 6].map((i): SvgAnimation => ({ id: `streakDot${i}`, attrs: { transform: [dot(i, `{{dotS${i}}}`), dot(i, "1")] }, delay: 900, ms: POP_MS, ease: POP })),
        ...embers.flatMap(([dx, at, side], i): SvgAnimation[] => [
          { id: `streakEmber${i}`, attrs: { cx: [FLAME.x + dx, FLAME.x + dx + (side ? 14 : -14)], cy: [FLAME.y - 34, FLAME.y - 84], r: [3.2, 0.6] }, delay: 500 + at, ms: 900, repeat: 2, ease: "out" },
          { id: `streakEmber${i}`, attrs: { opacity: [0.95, 0] }, delay: 500 + at, ms: 900, repeat: 2, ease: SLAM },
        ]),
      ],
    };
  })(),
};

// ── Stage stars ─────────────────────────────────────────────────────────

/** Each star: where it sits, how big and how far it leans. */
const STARS: [number, number, number, number][] = [
  [82, 108, 26, -12],
  [150, 94, 33, 0],
  [218, 108, 26, 12],
];
const STAR_AT = (i: number) => 450 + i * 400;

export const stageStars: VectorEffect = {
  kind: "vector",
  id: "stage-stars",
  name: "Stage stars",
  description: "A stage-clear result: up to three stars slamming one after another into their empty outlines, each with a ring and a jolt, while the score counts up underneath.",
  category: "game",
  tags: ["game", "progression", "stars", "rating", "stage-clear", "result", "score", "reward", "level-complete"],
  hold: 1600,
  presets: [
    { name: "Two stars", values: { stars: 2, score: 8420, title: "NICE!" } },
    { name: "One star", values: { stars: 1, score: 3150, title: "CLEARED" } },
    { name: "Silver", values: { star: [0.82, 0.85, 0.9], ink: [0.33, 0.38, 0.45] } },
    { name: "Over the page", values: { backdrop: false } },
  ],
  derived: (v) => {
    const stars = whole(v.stars, 0, 3);
    const title = fit(v.title, 250, 24);
    const on = Object.fromEntries([0, 1, 2].flatMap((i) => [[`starA${i}`, i < stars ? 1 : 0], [`ringA${i}`, i < stars ? 0.85 : 0]]));
    return { ...on, titleSize: title.size, scoreMs: 400 + stars * 400, ...backdropDerived(v) };
  },
  motion: {
    svg: `<svg viewBox="0 0 300 210"><!-- {{stars: int min=0 max=3 default=3 label='Stars earned'}} {{score: int min=0 max=9999999 default=12850 label='Score'}} {{title: text default='STAGE CLEAR' label='Title'}} {{caption: text default='SCORE' label='Word over the score'}} {{star: color default=#FACC15 label='Stars'}} {{ink: color default=#A16207 label='Star outline'}} {{text: color default=#F8FAFC label='Text'}} ${backdropControls()} -->${backdropRect(300, 210)}<text x="150" y="42" text-anchor="middle" font-family="${DISPLAY}" font-size="{{titleSize}}" font-weight="900" letter-spacing="2" fill="{{text}}">{{title}}</text><g id="stageStarsRow" transform="translate(0 0)">${STARS.map(([x, y, R, rot]) => `<path d="${star(R)}" transform="${pose(x, y, 1, rot)}" fill="{{text}}" fill-opacity="0.08" stroke="{{text}}" stroke-opacity="0.35" stroke-width="2.5" stroke-linejoin="round"/>`).join("")}${STARS.map(([x, y, R], i) => `<circle id="stageRing${i}" cx="${x}" cy="${y}" r="${R * 0.7}" fill="none" stroke="{{star}}" stroke-width="4" opacity="0"/>`).join("")}${STARS.map(([x, y, R, rot], i) => `<g id="stageStar${i}" transform="${pose(x, y, 2.8, rot - 50)}" opacity="0"><path d="${star(R)}" fill="{{star}}" stroke="{{ink}}" stroke-width="3" stroke-linejoin="round"/><path d="${star(R * 0.5)}" fill="#FFFFFF" opacity="0.3" transform="translate(${r1(-R * 0.12)} ${r1(-R * 0.14)})"/></g>`).join("")}</g><text x="150" y="160" text-anchor="middle" font-family="${SANS}" font-size="10" font-weight="800" letter-spacing="3" fill="{{text}}" fill-opacity="0.6">{{caption}}</text><text id="stageScore" x="150" y="190" text-anchor="middle" font-family="${DISPLAY}" font-size="26" font-weight="900" fill="{{text}}">0</text></svg>`,
    animate: [
      ...STARS.flatMap(([x, y, R, rot], i): SvgAnimation[] => [
        { id: `stageStar${i}`, attrs: { opacity: [0, `{{starA${i}}}`] }, delay: STAR_AT(i), ms: 80 },
        { id: `stageStar${i}`, attrs: { transform: [pose(x, y, 2.8, rot - 50), pose(x, y, 0.86, rot)] }, delay: STAR_AT(i), ms: 230, ease: SLAM },
        { id: `stageStar${i}`, attrs: { transform: [pose(x, y, 0.86, rot), pose(x, y, 1, rot)] }, delay: STAR_AT(i) + 230, ms: 420, ease: POP },
        ...flash(`stageRing${i}`, STAR_AT(i) + 210, `{{ringA${i}}}`, 420),
        { id: `stageRing${i}`, attrs: { r: [R * 0.7, R * 1.9] }, delay: STAR_AT(i) + 210, ms: 490, ease: "out" },
      ]),
      // The row jolts as each star lands (a star that was not earned lands nothing, but the row still ticks).
      ...STARS.map((_, i): SvgAnimation => ({ id: "stageStarsRow", attrs: { transform: ["translate(0 0)", "translate(0 5)"] }, behavior: { type: "oscillate", count: 1.5, decay: 2 }, delay: STAR_AT(i) + 220, ms: 260 })),
      { id: "stageScore", count: [0, n("score")], delay: STAR_AT(0), ms: n("scoreMs"), ease: "out" },
    ],
  },
};

// ── Quest complete ──────────────────────────────────────────────────────

const QUEST_ROWS = [84, 118, 152];
const QUEST_AT = (i: number) => 450 + i * 450;
const QUEST_DONE = QUEST_AT(2) + 520;
const STAMP = { x: 244, y: 116, rot: -12 };

export const questComplete: VectorEffect = {
  kind: "vector",
  id: "quest-complete",
  name: "Quest complete",
  description: "A quest card whose objectives tick off one after another, each checkbox filling as its line is struck through and the count climbs, until a stamp slams across the card and the reward pops.",
  category: "game",
  tags: ["game", "progression", "quest", "mission", "objective", "checklist", "complete", "stamp", "reward"],
  hold: 1800,
  presets: [
    { name: "In progress", values: { done: 2 } },
    { name: "Just started", values: { done: 1, title: "Weekly challenge" } },
    { name: "Mission passed", values: { title: "Mission 12", stamp: "PASSED", stampColor: [0.2, 0.83, 0.6], reward: "$2,500" } },
    { name: "Parchment", values: { panel: [0.96, 0.91, 0.8], text: [0.25, 0.16, 0.08], accent: [0.6, 0.24, 0.1], stampColor: [0.7, 0.12, 0.12] } },
  ],
  derived: (v) => {
    const done = whole(v.done, 0, 3);
    const all = done === 3;
    const rows = Object.fromEntries(
      [0, 1, 2].flatMap((i) => {
        const task = fit(v[`task${i + 1}`], 190, 13);
        const on = i < done;
        return [[`taskSize${i}`, task.size], [`taskLen${i}`, task.length], [`taskEnd${i}`, r1(62 + task.length)], [`tickA${i}`, on ? 1 : 0], [`strikeA${i}`, on ? 0.7 : 0], [`dimA${i}`, on ? 0.5 : 1], [`count${i}`, Math.min(i + 1, done)]];
      }),
    );
    const stamp = fit(v.stamp, 104, 20);
    // Only a finished list gets the stamp, the jolt and the reward's pop.
    return { ...rows, stampA: all ? 1 : 0, stampSize: stamp.size, stampY: r1(stamp.size * 0.36), joltY: all ? 5 : 0, rewardUp: pose(310, 197, all ? 1.25 : 1), rewardFill: all ? 1 : 0.45 };
  },
  motion: ((): { svg: string; animate: SvgAnimation[] } => {
    const rows = QUEST_ROWS.map(
      (y, i) =>
        `<rect x="30" y="${y - 10}" width="20" height="20" rx="6" fill="none" stroke="{{text}}" stroke-opacity="0.4" stroke-width="2"/><g opacity="{{tickA${i}}}"><rect id="questBox${i}" x="30" y="${y - 10}" width="20" height="20" rx="6" fill="{{accent}}" opacity="0"/><path id="questTick${i}" d="M35 ${y} l4 4 l7 -8" fill="none" stroke="{{panel}}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></g><text id="questTask${i}" x="62" y="${y + 4.5}" textLength="{{taskLen${i}}}" lengthAdjust="spacingAndGlyphs" font-family="${SANS}" font-size="{{taskSize${i}}}" font-weight="600" fill="{{text}}">{{task${i + 1}}}</text><path id="questStrike${i}" d="M60 ${y} H{{taskEnd${i}}}" fill="none" stroke="{{text}}" stroke-width="1.8" stroke-linecap="round" opacity="{{strikeA${i}}}"/>`,
    ).join("");
    const stampAt = (s: number, rot: number) => pose(STAMP.x, STAMP.y, s, rot);
    return {
      svg: `<svg viewBox="0 0 340 230"><!-- {{title: text default='Daily quests' label='Title'}} {{task1: text default='Win 3 matches' label='Objective 1'}} {{task2: text default='Deal 5,000 damage' label='Objective 2'}} {{task3: text default='Open a loot chest' label='Objective 3'}} {{done: int min=0 max=3 default=3 label='Objectives done'}} {{reward: text default='+500 XP' label='Reward'}} {{stamp: text default='COMPLETE' label='Stamp'}} {{panel: color default=#171A2E label='Card'}} {{accent: color default=#34D399 label='Accent'}} {{text: color default=#F8FAFC label='Text'}} {{stampColor: color default=#FACC15 label='Stamp colour'}} --><g id="questCard" transform="translate(0 0)"><rect x="10" y="16" width="320" height="208" rx="18" fill="#000000" opacity="0.2"/><rect x="10" y="10" width="320" height="208" rx="18" fill="{{panel}}"/><rect x="11" y="11" width="318" height="206" rx="17" fill="none" stroke="{{accent}}" stroke-opacity="0.35" stroke-width="2"/><text x="30" y="46" font-family="${SANS}" font-size="16" font-weight="800" fill="{{text}}">{{title}}</text><text id="questCount" x="310" y="46" text-anchor="end" font-family="${DISPLAY}" font-size="13" font-weight="900" fill="{{accent}}">0/3</text><path d="M30 60 H310" stroke="{{text}}" stroke-opacity="0.12" stroke-width="1.5"/>${rows}<path d="M30 176 H310" stroke="{{text}}" stroke-opacity="0.12" stroke-width="1.5"/><text x="30" y="201" font-family="${SANS}" font-size="11" font-weight="700" letter-spacing="1.5" fill="{{text}}" fill-opacity="0.55">REWARD</text><g id="questReward" transform="${pose(310, 197, 1)}" opacity="{{rewardFill}}"><text y="5" text-anchor="end" font-family="${DISPLAY}" font-size="15" font-weight="900" fill="{{accent}}">{{reward}}</text></g><g opacity="{{stampA}}"><g id="questStamp" transform="${stampAt(2.6, STAMP.rot - 14)}" opacity="0"><rect x="-64" y="-23" width="128" height="46" rx="7" fill="{{panel}}" fill-opacity="0.82" stroke="{{stampColor}}" stroke-width="4"/><rect x="-57" y="-16" width="114" height="32" rx="4" fill="none" stroke="{{stampColor}}" stroke-opacity="0.55" stroke-width="1.5"/><text y="{{stampY}}" text-anchor="middle" font-family="${DISPLAY}" font-size="{{stampSize}}" font-weight="900" letter-spacing="1" fill="{{stampColor}}">{{stamp}}</text></g></g></g></svg>`,
      animate: [
        ...QUEST_ROWS.flatMap((_, i): SvgAnimation[] => [
          { id: `questBox${i}`, attrs: { opacity: [0, 1] }, delay: QUEST_AT(i), ms: 120 },
          { id: `questTick${i}`, draw: true, delay: QUEST_AT(i) + 60, ms: 220, ease: "out" },
          { id: `questStrike${i}`, draw: true, delay: QUEST_AT(i) + 120, ms: 260, ease: "out" },
          { id: `questTask${i}`, attrs: { "fill-opacity": [1, `{{dimA${i}}}`] }, delay: QUEST_AT(i) + 120, ms: 260 },
          { id: "questCount", count: [i === 0 ? 0 : n(`count${i - 1}`), n(`count${i}`)], format: "{n}/3", delay: QUEST_AT(i), ms: 0 },
        ]),
        // All three done: the stamp slams down, the card jolts and the reward pops.
        { id: "questStamp", attrs: { opacity: [0, 1] }, delay: QUEST_DONE, ms: 60 },
        { id: "questStamp", attrs: { transform: [stampAt(2.6, STAMP.rot - 14), stampAt(0.92, STAMP.rot)] }, delay: QUEST_DONE, ms: 220, ease: SLAM },
        { id: "questStamp", attrs: { transform: [stampAt(0.92, STAMP.rot), stampAt(1, STAMP.rot)] }, delay: QUEST_DONE + 220, ms: 380, ease: POP },
        { id: "questCard", attrs: { transform: ["translate(0 0)", "translate(0 {{joltY}})"] }, behavior: { type: "oscillate", count: 1.5, decay: 2 }, delay: QUEST_DONE + 210, ms: 280 },
        { id: "questReward", attrs: { transform: [pose(310, 197, 1), "{{rewardUp}}"] }, delay: QUEST_DONE + 300, ms: 110, ease: "out" },
        { id: "questReward", attrs: { transform: ["{{rewardUp}}", pose(310, 197, 1)] }, delay: QUEST_DONE + 410, ms: 500, ease: POP },
      ],
    };
  })(),
};
export const gameEffects: VectorEffect[] = [xpBar, levelUpBanner, rankUpBadge, achievementUnlocked, itemUnlock, lootChest, rewardCard, comboCounter, streakFlame, stageStars, questComplete];
