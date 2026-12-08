import { describe, expect, it } from "vitest";
import { svgFrameMarkup } from "../vector/static.js";
import { svgMotionIssues } from "../vector/motion.js";
import { categoryGroup, effectControls, effectDefaults, effectMeta, findEffects, GAME_RANKS, GAME_RARITIES, getEffect, paintHint, renderVectorEffect, shaderRestTime, uiValues, type ShaderEffect, type VectorEffect } from "./index.js";
import { gameEffects } from "./game.js";
import { loadEffect } from "./load.js";
import { gameShaders } from "./shaders/game.js";

const VECTORS = ["xp-bar", "level-up-banner", "rank-up-badge", "achievement-unlocked", "item-unlock", "loot-chest", "reward-card", "combo-counter", "streak-flame", "stage-stars", "quest-complete"];
const SHADERS = ["level-up-aura", "coin-shower", "loot-beam", "xp-orbs"];
const vector = (id: string) => getEffect(id) as VectorEffect;
const shader = (id: string) => getEffect(id) as ShaderEffect;
const controlNames = (id: string) => effectControls(getEffect(id)!).map((c) => c.name);
/** The effect drawn with `values` over its defaults (or over a preset's). */
const draw = (id: string, values: Record<string, unknown> = {}, preset?: string) => renderVectorEffect(vector(id), { ...effectDefaults(vector(id), preset ? { preset } : {}), ...values } as never);
/** Its resting picture: the last frame, as markup. */
const rest = (id: string, values: Record<string, unknown> = {}, preset?: string) => svgFrameMarkup(draw(id, values, preset))!;
const change = (id: string, values: Record<string, unknown>, element: string, attr: string) =>
  draw(id, values)
    .animate!.filter((a) => a.id === element && a.attrs?.[attr])
    .map((a) => a.attrs![attr]);

describe("game progression effects", () => {
  it("are the game category, browsed under Interface: eleven vector pieces and four shader overlays", () => {
    expect(gameEffects.map((e) => e.id)).toEqual(VECTORS);
    expect(gameShaders.map((e) => e.id)).toEqual(SHADERS);
    expect(findEffects({ category: "game" }).map((e) => e.id).sort()).toEqual([...VECTORS, ...SHADERS].sort());
    expect(categoryGroup("game").name).toBe("Interface");
    for (const id of [...VECTORS, ...SHADERS]) expect(getEffect(id)!.tags, id).toEqual(expect.arrayContaining(["game", "progression"]));
  });

  it("are found by the mechanic's name", () => {
    const first = (text: string) => findEffects({ text, category: "game" }).map((e) => e.id);
    expect(first("level up")).toEqual(expect.arrayContaining(["level-up-banner", "level-up-aura"]));
    expect(first("unlock")).toEqual(expect.arrayContaining(["achievement-unlocked", "item-unlock"]));
    expect(first("loot")).toEqual(expect.arrayContaining(["loot-chest", "loot-beam"]));
    expect(first("combo")).toContain("combo-counter");
    expect(first("streak")).toContain("streak-flame");
    expect(first("quest")).toContain("quest-complete");
  });

  it.each(VECTORS)("%s draws cleanly at its defaults and every preset, and rests on a frame with nothing unfilled", (id) => {
    const effect = vector(id);
    for (const preset of [undefined, ...(effect.presets ?? []).map((p) => p.name)]) {
      const motion = draw(id, {}, preset);
      expect(svgMotionIssues(motion), preset).toEqual([]);
      expect(JSON.stringify(motion), preset).not.toMatch(/\{\{/);
      expect(rest(id, {}, preset), preset).not.toMatch(/NaN|undefined|\{\{/);
    }
  });

  it.each(VECTORS.flatMap((id) => effectControls(getEffect(id)!).filter((c) => c.type === "text" && c.name !== "picture").map((c) => [id, c.name] as const)))("%s writes any words into %s, escaped", (id, name) => {
    const svg = draw(id, { [name]: `<b>Tom & "Jerry"</b>` }).svg;
    expect(svg).toContain("&lt;b&gt;Tom &amp;");
    expect(svg).not.toContain("<b>");
    expect(svgMotionIssues(draw(id, { [name]: "A very long line of words that would never fit where it has to go" }))).toEqual([]);
  });

  it("keep out-of-range numbers inside what they can draw", () => {
    for (const [id, values] of [
      ["xp-bar", { level: 5000, from: -20, value: 900 }],
      ["rank-up-badge", { rank: 99 }],
      ["item-unlock", { rarity: 12, icon: -3 }],
      ["stage-stars", { stars: 7 }],
      ["quest-complete", { done: 9 }],
      ["streak-flame", { days: 0 }],
    ] as const) {
      const motion = draw(id, values);
      expect(svgMotionIssues(motion), id).toEqual([]);
      expect(JSON.stringify(motion), id).not.toMatch(/NaN|undefined|\{\{/);
    }
  });

  it("the ones over a page draw a backdrop that can be turned off", () => {
    for (const id of ["level-up-banner", "rank-up-badge", "loot-chest", "reward-card", "combo-counter", "streak-flame", "stage-stars"]) {
      expect(controlNames(id), id).toEqual(expect.arrayContaining(["backdrop", "background"]));
      expect(vector(id).presets!.find((p) => p.name === "Over the page")?.values, id).toEqual({ backdrop: false });
      expect(draw(id).svg, id).toMatch(/<rect width="\d+" height="\d+" rx="20" fill="#[0-9a-f]{6}" opacity="1"\/>/i);
      expect(draw(id, { backdrop: false }).svg, id).toMatch(/<rect width="\d+" height="\d+" rx="20" fill="#[0-9a-f]{6}" opacity="0"\/>/i);
    }
  });
});

describe("xp bar", () => {
  it("fills from where it was to where it is, counting the points gained", () => {
    expect(change("xp-bar", { from: 25, value: 75 }, "xpBarFill", "width")).toEqual([[57, 171], [171, 171]]);
    expect(draw("xp-bar", { gain: 420, unit: "pts" }).animate!.find((a) => a.id === "xpBarGain")).toMatchObject({ count: [0, 420], format: "+{n} pts" });
    expect(rest("xp-bar", { from: 25, value: 75, level: 7 })).toMatch(/id="xpBarFill"[^>]* width="171"/);
    expect(rest("xp-bar", { level: 7 })).toContain(">7</text>");
  });

  it("levelling up fills to the end, bumps the level and fills again from empty", () => {
    const up = { from: 70, value: 30, level: 7, levelUp: true };
    expect(change("xp-bar", up, "xpBarFill", "width")).toEqual([[159.6, 228], [0, 68.4]]);
    expect(draw("xp-bar", up).animate!.find((a) => a.id === "xpBarLevel")!.count).toEqual([7, 8]);
    expect(rest("xp-bar", up)).toContain(">8</text>");
    expect(rest("xp-bar", up)).toMatch(/id="xpBarFill"[^>]* width="68.4"/);
    // Without it nothing flashes and the level stays.
    expect(draw("xp-bar", { level: 7 }).animate!.find((a) => a.id === "xpBarLevel")!.count).toEqual([7, 7]);
    expect(change("xp-bar", {}, "xpBarFlash", "opacity")[0]).toEqual([0, 0]);
  });

  it("is a progress component: typed data fills its value, label and level", () => {
    expect(effectMeta(vector("xp-bar")).ui).toMatchObject({ implements: "progress", example: { value: 80, label: "Experience", level: 7 } });
    expect(uiValues(vector("xp-bar"), { value: 42, label: "Reputation", level: 3 })).toEqual({ values: { value: 42, label: "Reputation", level: 3 }, state: {} });
    expect(() => uiValues(vector("xp-bar"), { value: 140 })).toThrow(/must be at most 100, not 140/);
    expect(() => uiValues(vector("xp-bar"), { xp: 5 })).toThrow(/"xp-bar" \(progress\) has no prop "xp"; it takes "value", "label", "level"/);
  });
});

describe("levels, ranks and achievements", () => {
  it("the level-up banner punches from the level before to the new one, and rests on it", () => {
    expect(draw("level-up-banner", { level: 30 }).animate!.find((a) => a.id === "levelUpValue")!.count).toEqual([29, 30]);
    const still = rest("level-up-banner", { level: 30, title: "RANK UP", subtitle: "Arena unlocked" });
    for (const word of [">30</text>", ">RANK UP</text>", ">Arena unlocked</text>"]) expect(still).toContain(word);
  });

  it("the rank badge turns from the rank below into the one reached, gaining its stripe, and names it", () => {
    expect(GAME_RANKS.map((r) => r.name)).toEqual(["IRON", "BRONZE", "SILVER", "GOLD", "DIAMOND"]);
    for (const rank of [1, 2, 3, 4]) {
      const [old, now] = [GAME_RANKS[rank - 1]!, GAME_RANKS[rank]!];
      expect(change("rank-up-badge", { rank }, "rankInner", "fill"), now.name).toEqual([[old.color, now.color]]);
      const motion = draw("rank-up-badge", { rank });
      expect(motion.animate!.find((a) => a.id === "rankName")!.write).toBe(now.name);
      // One stripe per rank: the ones it had stay, the new one grows from nothing, the rest are hidden.
      const shown = [0, 1, 2, 3].map((i) => Number(new RegExp(`id="rankStripe${i}"[^>]* opacity="(\\d)"`).exec(motion.svg)![1]));
      expect(shown).toEqual([0, 1, 2, 3].map((i) => (i < rank ? 1 : 0)));
      expect(change("rank-up-badge", { rank }, `rankStripe${rank - 1}`, "transform")[0]![0]).toContain("scale(0 0)");
      expect(rest("rank-up-badge", { rank })).toContain(`>${now.name}</text>`);
    }
  });

  it("the achievement toast shows a medal, the name and its points, and leaves only when told to", () => {
    const paths = [0, 1, 2, 3].map((icon) => /<path d="([^"]+)" fill="#[0-9a-f]{6}" transform="scale\(1.15\)"/i.exec(draw("achievement-unlocked", { icon }).svg)![1]);
    expect(new Set(paths).size).toBe(4);
    expect(draw("achievement-unlocked", { points: 75 }).animate!.find((a) => a.id === "achievementValue")).toMatchObject({ count: [0, 75], format: "+{n}" });
    expect(draw("achievement-unlocked", { points: 0 }).svg).toContain('<g opacity="0"><g id="achievementPoints"');
    expect(rest("achievement-unlocked", { name: "Pacifist" })).toMatch(/id="achievementCard"[^>]* opacity="1"/);
    const leaving = draw("achievement-unlocked", { leave: true, stay: 3 }).animate!.filter((a) => a.id === "achievementCard" && a.delay === 4500);
    expect(leaving.map((a) => a.ms)).toEqual([380, 380]);
    expect(rest("achievement-unlocked", { leave: true })).toMatch(/id="achievementCard"[^>]* opacity="0"/);
  });
});

describe("loot", () => {
  it("shares one rarity scale, with a preset for each", () => {
    expect(GAME_RARITIES.map((r) => r.name)).toEqual(["COMMON", "RARE", "EPIC", "LEGENDARY"]);
    for (const id of ["item-unlock", "loot-chest", "reward-card"]) {
      expect(effectControls(vector(id)).find((c) => c.name === "rarity"), id).toMatchObject({ type: "int", min: 0, max: 3 });
      expect(vector(id).presets!.slice(0, 4).map((p) => [p.name, p.values.rarity]), id).toEqual([["Common", 0], ["Rare", 1], ["Epic", 2], ["Legendary", 3]]);
      GAME_RARITIES.forEach((r, rarity) => expect(draw(id, { rarity }).svg.toUpperCase(), `${id} ${r.name}`).toContain(r.color));
    }
    expect(shader("loot-beam").presets!.map((p) => p.name)).toEqual(["Common", "Rare", "Epic", "Legendary"]);
  });

  it("the item tile ends unlocked: its padlock gone, the item out and its tag on", () => {
    const still = rest("item-unlock", { label: "RELIC" });
    expect(still).toMatch(/id="itemUnlockLock"[^>]* opacity="0"/);
    expect(still).toMatch(/id="itemUnlockBorder"[^>]* opacity="1"/);
    expect(still).toMatch(/id="itemUnlockItem" transform="translate\(0 1\) rotate\(0\) scale\(1 1\)"/);
    expect(still).toContain(">RELIC</text>");
    expect(draw("item-unlock", { label: "" }).svg).toContain('<g opacity="0"><g id="itemUnlockTag"');
    // A picture of the host's own takes the icon's place; anything but a data:image URL is left out.
    const png = "data:image/png;base64,iVBORw0KGgo=";
    expect(draw("item-unlock").svg).toContain('<g opacity="1"><path');
    expect(draw("item-unlock").svg).toContain('<g opacity="0"><image href="data:image/gif;');
    expect(draw("item-unlock", { picture: png }).svg).toContain(`<g opacity="1"><image href="${png}"`);
    expect(draw("item-unlock", { picture: png }).svg).toContain('<g opacity="0"><path');
    expect(draw("item-unlock", { picture: "https://example.com/a.png" }).svg).not.toContain("example.com");
    expect(rest("item-unlock", { picture: png })).toContain(`href="${png}"`);
  });

  it("the chest throws every coin out and down to the ground, and lifts its prize", () => {
    const motion = draw("loot-chest");
    for (let i = 0; i < 6; i++) expect(motion.animate!.filter((a) => a.id === `lootCoin${i}`).length, `coin ${i}`).toBe(3);
    const still = rest("loot-chest");
    expect(still).toMatch(/id="lootChestPrize"[^>]* opacity="1"/);
    expect([...still.matchAll(/id="lootCoin\d" transform="translate\([\d.]+ (\d+)/g)].map((m) => Number(m[1]))).toEqual([186, 192, 190, 186, 194, 194]);
  });

  it("the reward card turns from its back to its face, which names the reward and its rarity", () => {
    const still = rest("reward-card", { title: "Moon Boots", rarity: 3 });
    expect(still).toMatch(/id="rewardCardBack" transform="translate\(0 0\) rotate\(0\) scale\(0 1\)"/);
    expect(still).toMatch(/id="rewardCardFront" transform="translate\(0 0\) rotate\(0\) scale\(1 1\)"/);
    for (const word of [">Moon Boots</text>", ">LEGENDARY</text>"]) expect(still).toContain(word);
    // One pip per step of rarity, the rest dimmed.
    expect([...draw("reward-card", { rarity: 1 }).svg.matchAll(/translate\([-\d.]+ 82\)" opacity="([\d.]+)"/g)].map((m) => Number(m[1]))).toEqual([1, 1, 0.2, 0.2]);
  });
});

describe("combos, streaks, stars and quests", () => {
  it("the combo counter counts from one number to the other, a punch per hit up to eight", () => {
    // The punches: when each starts, for those that do anything.
    const hits = (from: number, to: number) =>
      draw("combo-counter", { from, to })
        .animate!.filter((a) => a.id === "comboNumber" && a.behavior?.type === "pulse" && a.ms! > 0)
        .map((a) => a.delay);
    expect(draw("combo-counter", { from: 4, to: 9 }).animate!.find((a) => a.id === "comboValue" && a.count)).toMatchObject({ count: [4, 9], format: "×{n}" });
    expect(hits(4, 9)).toEqual([380, 560, 740, 920, 1100]);
    expect(hits(0, 300).length).toBe(8);
    expect(hits(5, 5)).toEqual([380]);
    expect(rest("combo-counter", { from: 4, to: 9 })).toContain(">×9</text>");
    expect(draw("combo-counter", { timer: false }).svg).toContain('<g opacity="0"><rect x="62"');
  });

  it("the streak flame ticks up from the day before and fills the week's dots up to today", () => {
    expect(draw("streak-flame", { days: 12 }).animate!.find((a) => a.id === "streakDays")!.count).toEqual([11, 12]);
    expect(rest("streak-flame", { days: 12 })).toContain(">12</text>");
    const dots = (days: number) => [...draw("streak-flame", { days }).svg.matchAll(/id="streakDot\d"[^>]* opacity="(\d)"/g)].map((m) => Number(m[1]));
    expect(dots(1)).toEqual([1, 0, 0, 0, 0, 0, 0]);
    expect(dots(12)).toEqual([1, 1, 1, 1, 1, 0, 0]);
    expect(dots(14)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(dots(15)).toEqual([1, 0, 0, 0, 0, 0, 0]);
    // The flicker ends as it began, so the loop does not jump.
    for (const id of ["streakOuter", "streakCore"]) expect(draw("streak-flame").animate!.find((a) => a.id === id)!.repeat! % 2, id).toBe(0);
  });

  it("stage stars land only the stars earned, and count the score", () => {
    for (const stars of [0, 1, 2, 3]) {
      const still = rest("stage-stars", { stars, score: 990 });
      const shown = [0, 1, 2].map((i) => Number(new RegExp(`id="stageStar${i}"[^>]* opacity="(\\d)"`).exec(still)![1]));
      expect(shown, `${stars} stars`).toEqual([0, 1, 2].map((i) => (i < stars ? 1 : 0)));
      expect(still).toContain(">990</text>");
    }
  });

  it("the quest card ticks off what is done, and stamps only a finished list", () => {
    const count = (done: number) => draw("quest-complete", { done }).animate!.filter((a) => a.id === "questCount").map((a) => a.count);
    expect(count(3)).toEqual([[0, 1], [1, 2], [2, 3]]);
    expect(count(1)).toEqual([[0, 1], [1, 1], [1, 1]]);
    expect(rest("quest-complete", { done: 2 })).toContain(">2/3</text>");
    expect(draw("quest-complete", { done: 2 }).svg).toContain('<g opacity="0"><g id="questStamp"');
    const done = rest("quest-complete", { done: 3, stamp: "PASSED", reward: "$900", task2: "Find the key" });
    expect(done).toContain('<g opacity="1"><g id="questStamp"');
    for (const word of [">PASSED</text>", ">$900</text>", ">Find the key</text>", ">3/3</text>"]) expect(done).toContain(word);
  });
});

describe("game progression shaders", () => {
  it("draw over the page and say when they are at rest", () => {
    for (const id of SHADERS) {
      expect(shader(id), id).toMatchObject({ kind: "shader", category: "game", transparent: true });
      expect(shaderRestTime(shader(id)), id).toBeGreaterThan(0);
      expect(shader(id).tags, id).toContain("overlay");
    }
  });

  it("run their one-shots on uProgress with an uAnimate loop for previews; the loot beam just plays", () => {
    for (const id of ["level-up-aura", "coin-shower", "xp-orbs"]) {
      expect(controlNames(id), id).toEqual(expect.arrayContaining(["uProgress", "uAnimate", "uOrigin"]));
      expect(shader(id).loop, id).toBeGreaterThan(1);
    }
    expect(controlNames("loot-beam")).not.toContain("uProgress");
    expect(controlNames("xp-orbs")).toContain("uTarget");
    expect(effectControls(shader("coin-shower")).find((c) => c.name === "uShape")).toMatchObject({ type: "int", min: 0, max: 1, default: 0 });
  });

  it("are no paint: each is one moment at one place", () => {
    for (const id of SHADERS) expect(paintHint(id), id).toBeUndefined();
  });

  it("load lazily by id, the same effects", async () => {
    expect((await loadEffect("xp-orbs")).id).toBe("xp-orbs");
    expect(((await loadEffect("loot-chest")) as VectorEffect).motion.svg).toBe(vector("loot-chest").motion.svg);
  });
});
