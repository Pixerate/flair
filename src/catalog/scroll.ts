import { rgbToHex } from "../shader/controls.js";
import type { SvgAnimation } from "../vector/motion.js";
import { textWidthEm } from "./images.js";
import { isCurrentColor, type VectorEffect } from "./types.js";

/*
 * Vector effects that follow the page: `trigger: "scroll"`, so `SvgPlayer`
 * scrubs each picture with its element's progress through the viewport
 * (see `SvgPlayerOptions.scrollRange`) instead of playing it on a clock.
 * Every id is prefixed with the effect's name, so pictures can share a page.
 */

/** A derived or declared number in an animation's numeric field. */
const n = (name: string) => `{{${name}}}` as unknown as number;

const SANS = `system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`;

export const scrollDraw: VectorEffect = {
  kind: "vector",
  id: "scroll-draw",
  name: "Scroll draw",
  description: "A line drawing itself along its path as the page scrolls, a dot riding its tip, and undrawing as you scroll back.",
  category: "scroll",
  trigger: "scroll",
  tags: ["interactive", "scroll", "line", "path", "draw", "route", "storytelling"],
  motion: {
    svg: `<svg viewBox="0 0 400 200" fill="none"><!-- {{accent: color default=#6366F1 label='Line'}} {{track: color default=#CBD5E1 label='Track'}} {{width: float min=1 max=16 default=6 step=1 label='Width'}} --><path d="{{path: text default='M24 160 C84 20 150 24 196 100 S318 186 376 44' label='Path'}}" stroke="{{track}}" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round"/><path id="scrollDrawLine" d="{{path}}" stroke="{{accent}}" stroke-width="{{width}}" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1"/><circle id="scrollDrawDot" cx="0" cy="0" r="{{dot}}" fill="{{accent}}" stroke="#FFFFFF" stroke-width="3"/></svg>`,
    animate: [
      { id: "scrollDrawLine", draw: true, ms: 1000, ease: "linear" },
      { id: "scrollDrawDot", along: "scrollDrawLine", ms: 1000, ease: "linear" },
    ],
  },
  derived: (v) => ({ dot: Math.round((Number(v.width) * 0.9 + 4) * 10) / 10 }),
  presets: [
    { name: "Signature", values: { path: "M30 140 C60 60 90 60 100 120 C110 170 140 70 170 90 C200 110 190 150 220 130 C250 110 270 80 300 110 C320 130 350 120 370 90", width: 4, accent: [0.07, 0.09, 0.15] } },
    { name: "Bold", values: { width: 12, accent: [0.93, 0.27, 0.27] } },
  ],
};

export const scrollCounter: VectorEffect = {
  kind: "vector",
  id: "scroll-counter",
  name: "Scroll counter",
  description: "A big number counting up as it scrolls into view, with its label and a line growing under it.",
  category: "scroll",
  trigger: "scroll",
  tags: ["interactive", "scroll", "counter", "number", "stat", "kpi", "landing-page"],
  motion: {
    svg: `<svg viewBox="0 0 400 200" font-family="${SANS}"><!-- {{accent: color default=#0EA5E9 label='Accent'}} {{ink: color default=#0F172A label='Number'}} {{muted: color default=#64748B label='Label colour'}} {{value: float min=0 max=1000000 default=2400 step=1 label='Number'}} {{decimals: int min=0 max=3 default=0 label='Decimals'}} --><text id="scrollCounterValue" x="200" y="112" text-anchor="middle" font-size="76" font-weight="800" fill="{{ink}}" style="font-variant-numeric: tabular-nums">0</text><rect id="scrollCounterLine" x="140" y="132" width="0" height="6" rx="3" fill="{{accent}}"/><text x="200" y="170" text-anchor="middle" font-size="20" font-weight="500" fill="{{muted}}">{{label: text default='happy customers' label='Label'}}</text></svg>`,
    animate: [
      { id: "scrollCounterValue", count: [0, n("value")], format: "{{prefix: text default='' label='Before the number'}}{n}{{suffix: text default='+' label='After the number'}}", decimals: n("decimals"), ms: 1000, ease: "out" },
      { id: "scrollCounterLine", attrs: { width: [0, 120] }, ms: 1000, ease: "out" },
    ],
  },
  presets: [
    { name: "Revenue", values: { value: 12.5, decimals: 1, prefix: "$", suffix: "M", label: "raised so far" } },
    { name: "Percent", values: { value: 98, suffix: "%", label: "uptime", accent: [0.13, 0.77, 0.37] } },
  ],
};

const STEP_X = [60, 160, 260, 360];

export const scrollSteps: VectorEffect = {
  kind: "vector",
  id: "scroll-steps",
  name: "Scroll steps",
  description: "Four step markers joined by a line that fills as you scroll, each marker lighting up as the line reaches it.",
  category: "scroll",
  trigger: "scroll",
  tags: ["interactive", "scroll", "steps", "progress", "timeline", "onboarding", "ui"],
  motion: {
    svg: `<svg viewBox="0 0 420 160" font-family="${SANS}"><!-- {{accent: color default=#8B5CF6 label='Accent'}} {{track: color default=#E2E8F0 label='Track'}} {{text: color default=#334155 label='Text'}} --><line x1="60" y1="64" x2="360" y2="64" stroke="{{track}}" stroke-width="6" stroke-linecap="round"/><line id="scrollStepsLine" x1="60" y1="64" x2="360" y2="64" stroke="{{accent}}" stroke-width="6" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1"/>${STEP_X.map(
      (x, i) =>
        `<circle cx="${x}" cy="64" r="20" fill="#FFFFFF" stroke="{{track}}" stroke-width="4"/><circle id="scrollStepsDot${i}" cx="${x}" cy="64" r="0" fill="{{accent}}"/><text id="scrollStepsNum${i}" x="${x}" y="71" text-anchor="middle" font-size="19" font-weight="700" fill="#94A3B8">${i + 1}</text><text x="${x}" y="118" text-anchor="middle" font-size="15" font-weight="600" fill="{{text}}">{{step${i + 1}: text default='${["Sign up", "Connect", "Customise", "Launch"][i]}' label='Step ${i + 1}'}}</text>`,
    ).join("")}</svg>`,
    animate: [
      { id: "scrollStepsLine", draw: true, ms: 1000, ease: "linear" },
      ...STEP_X.flatMap((_, i): SvgAnimation[] => [
        { id: `scrollStepsDot${i}`, attrs: { r: [0, 22] as const }, delay: Math.round((i * 1000) / 3) - (i ? 60 : 0), ms: 160, ease: "out" as const },
        { id: `scrollStepsNum${i}`, attrs: { fill: ["#94A3B8", "#FFFFFF"] as const }, delay: Math.round((i * 1000) / 3) - (i ? 60 : 0), ms: 160, ease: "out" as const },
      ]),
    ],
  },
  presets: [
    { name: "Checkout", values: { step1: "Cart", step2: "Details", step3: "Payment", step4: "Done", accent: [0.06, 0.73, 0.51] } },
  ],
};

const HIGHLIGHT_SLOTS = 28;
const HIGHLIGHT_INDICES = Array.from({ length: HIGHLIGHT_SLOTS }, (_, i) => i);
const paint = (v: unknown) => (isCurrentColor(v) ? "currentColor" : Array.isArray(v) ? rgbToHex(v as number[]) : "#000000");
const r1 = (x: number) => Math.round(x * 10) / 10;

/** A word as highlights match it: lower case, without leading or trailing punctuation (any script). */
const normalizeWord = (w: string) => w.normalize("NFC").toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

function matchHighlightedWords(words: string[], rawHighlight: string): boolean[] {
  const flagged = words.map(() => false);
  const phrases = rawHighlight.split(",").filter((p) => p.trim());
  if (!phrases.length) return flagged;
  const normalized = words.map(normalizeWord);
  for (const phrase of phrases) {
    const parts = phrase.split(/\s+/).map(normalizeWord).filter(Boolean);
    if (!parts.length) continue;
    for (let i = 0; i <= normalized.length - parts.length; i++) {
      if (parts.every((p, k) => normalized[i + k] === p)) {
        for (let k = 0; k < parts.length; k++) flagged[i + k] = true;
      }
    }
  }
  return flagged;
}

function layoutHighlightLines(words: string[], maxW: number): { lines: number[][]; fontSize: number } {
  for (const size of [30, 26, 22, 18, 15]) {
    const spaceW = 0.28 * size;
    const lines: number[][] = [[]];
    let x = 0;
    for (let i = 0; i < words.length; i++) {
      const w = Math.max(0.4, textWidthEm(words[i])) * size;
      if (lines.at(-1)!.length > 0 && x + spaceW + w > maxW) {
        lines.push([i]);
        x = w;
      } else {
        x += (lines.at(-1)!.length > 0 ? spaceW : 0) + w;
        lines.at(-1)!.push(i);
      }
    }
    if (lines.length <= 4) return { lines, fontSize: size };
  }
  const size = 14;
  const perLine = Math.max(1, Math.ceil(words.length / 4));
  const lines: number[][] = [];
  for (let i = 0; i < words.length; i += perLine) lines.push(words.slice(i, i + perLine).map((_, k) => i + k));
  return { lines, fontSize: size };
}

export const scrollTextHighlight: VectorEffect = {
  kind: "vector",
  id: "scroll-text-highlight",
  name: "Scroll text highlight",
  description: "Headline or reading text whose words or lines illuminate from muted to full ink as you scroll, with optional marker highlights; Inline sets it in a line of text.",
  category: "scroll",
  trigger: "scroll",
  tags: ["interactive", "scroll", "text", "reading", "highlight", "editorial", "storytelling", "landing-page"],
  motion: {
    svg: `<svg viewBox="{{viewBox}}" overflow="{{overflow}}" data-overhang="{{overhang}}" font-family="{{font: text default='${SANS}' label='Font'}}"><!-- {{text: text default='Built for stories that unfold as you scroll through every word.' label='Text (up to 28 words)'}} {{highlight: text default='unfold,every word' label='Highlight words'}} {{byLines: bool default=false label='Step by line'}} {{accentStyle: int min=0 max=2 default=1 label='Highlight style (none, pill, colour)'}} {{ink: color default=#0F172A label='Active ink'}} {{muted: color default=#64748B label='Muted ink'}} {{mutedOpacity: float min=0.05 max=1 default=0.4 step=0.05 label='Muted opacity'}} {{accent: color default=#FDE047 label='Accent'}} {{align: int min=0 max=1 default=0 label='Align (left, centre)'}} {{weight: int min=300 max=900 default=700 step=100 label='Weight'}} {{inline: bool default=false label='Inline'}} -->${HIGHLIGHT_INDICES.map(
      (i) =>
        `<rect id="scrollTextHighlightMark${i}" display="{{show${i}}}" x="{{markX${i}}}" y="{{markY${i}}}" width="0" height="{{markH${i}}}" rx="{{markRx${i}}}" fill="{{accent}}" opacity="{{markOpacity}}"/><text id="scrollTextHighlightDim${i}" display="{{show${i}}}" x="{{x${i}}}" y="{{y${i}}}" font-family="{{font}}" font-size="{{fontSize}}" font-weight="{{weight}}" fill="{{muted}}" opacity="{{dimFrom${i}}}">{{word${i}}}</text><text id="scrollTextHighlightLit${i}" display="{{show${i}}}" x="{{x${i}}}" y="{{y${i}}}" font-family="{{font}}" font-size="{{fontSize}}" font-weight="{{weight}}" fill="{{litFill${i}}}" opacity="0">{{word${i}}}</text>`,
    ).join("")}</svg>`,
    animate: HIGHLIGHT_INDICES.flatMap((i): SvgAnimation[] => [
      { id: `scrollTextHighlightMark${i}`, attrs: { width: [0, n(`markTo${i}`)] }, delay: n(`delay${i}`), ms: n(`ms${i}`), ease: "out" },
      { id: `scrollTextHighlightDim${i}`, attrs: { opacity: [n(`dimFrom${i}`), n(`dimTo${i}`)] }, delay: n(`delay${i}`), ms: n(`ms${i}`), ease: "out" },
      { id: `scrollTextHighlightLit${i}`, attrs: { opacity: [0, n(`litTo${i}`)] }, delay: n(`delay${i}`), ms: n(`ms${i}`), ease: "out" },
    ]),
  },
  derived: (v) => {
    const rawWords = String(v.text ?? "").trim().split(/\s+/).filter(Boolean);
    const words = rawWords.slice(0, HIGHLIGHT_SLOTS);
    const flagged = matchHighlightedWords(words, String(v.highlight ?? ""));
    const inkPaint = paint(v.ink);
    const accentPaint = paint(v.accent);
    const accentStyle = Number(v.accentStyle ?? 1);
    const mutedOpacity = Math.min(1, Math.max(0.05, Number(v.mutedOpacity ?? 0.4)));
    const byLines = Boolean(v.byLines);
    const isInline = Boolean(v.inline);
    const centered = Number(v.align ?? 0) === 1;

    const out: Record<string, string | number> = {};
    const wordX = new Array<number>(words.length).fill(0);
    const wordY = new Array<number>(words.length).fill(0);
    const wordW = new Array<number>(words.length).fill(0);
    const wordLine = new Array<number>(words.length).fill(0);

    let fontSize = 30;
    let lineCount = 1;

    if (isInline) {
      fontSize = 48;
      const cap = fontSize * 0.72;
      const spaceW = 0.28 * fontSize;
      const baseline = 120;
      let cursor = 20;
      for (let i = 0; i < words.length; i++) {
        const w = Math.max(0.4, textWidthEm(words[i])) * fontSize;
        wordX[i] = r1(cursor);
        wordY[i] = baseline;
        wordW[i] = r1(w);
        wordLine[i] = 0;
        cursor += w + spaceW;
      }
      const totalW = Math.max(20, r1(cursor - spaceW - 20));
      out.viewBox = `20 ${r1(baseline - cap)} ${totalW} ${r1(cap)}`;
      out.overflow = "visible";
      out.overhang = "0.16 0.16 0.28 0.16";
    } else {
      const layout = layoutHighlightLines(words, 352);
      fontSize = layout.fontSize;
      lineCount = Math.max(1, layout.lines.length);
      const spaceW = 0.28 * fontSize;
      const lineH = fontSize * 1.32;
      const blockH = (lineCount - 1) * lineH + fontSize * 0.72;
      const firstY = 100 - blockH / 2 + fontSize * 0.72;
      layout.lines.forEach((indices, li) => {
        const widths = indices.map((idx) => Math.max(0.4, textWidthEm(words[idx])) * fontSize);
        const lineW = widths.reduce((a, b) => a + b, 0) + Math.max(0, indices.length - 1) * spaceW;
        let cursor = centered ? 200 - lineW / 2 : 24;
        const y = r1(firstY + li * lineH);
        indices.forEach((idx, k) => {
          wordX[idx] = r1(cursor);
          wordY[idx] = y;
          wordW[idx] = r1(widths[k]);
          wordLine[idx] = li;
          cursor += widths[k] + spaceW;
        });
      });
      out.viewBox = "0 0 400 200";
      out.overflow = "hidden";
      out.overhang = "0 0 0 0";
    }

    out.fontSize = fontSize;
    // A currentColor pill behind currentColor words would hide them: keep it faint.
    out.markOpacity = accentStyle === 1 && isCurrentColor(v.accent) && isCurrentColor(v.ink) ? 0.22 : 0.88;
    const steps = byLines ? lineCount : words.length;
    const stepMs = steps <= 1 ? 1000 : Math.min(360, Math.max(100, Math.round(1200 / steps)));
    const padX = fontSize * 0.14;

    for (let i = 0; i < HIGHLIGHT_SLOTS; i++) {
      if (i < words.length) {
        const isAccented = flagged[i];
        const stepIdx = byLines ? wordLine[i] : i;
        const delay = steps <= 1 ? 0 : Math.round((stepIdx / (steps - 1)) * (1000 - stepMs));
        out[`show${i}`] = "inline";
        out[`word${i}`] = words[i];
        out[`x${i}`] = wordX[i];
        out[`y${i}`] = wordY[i];
        out[`markX${i}`] = r1(wordX[i] - padX);
        out[`markY${i}`] = r1(wordY[i] - fontSize * 0.86);
        out[`markH${i}`] = r1(fontSize * 1.12);
        out[`markRx${i}`] = r1(fontSize * 0.2);
        out[`markTo${i}`] = isAccented && accentStyle === 1 ? r1(wordW[i] + padX * 2) : 0;
        out[`litFill${i}`] = isAccented && accentStyle === 2 ? accentPaint : inkPaint;
        out[`dimFrom${i}`] = mutedOpacity;
        out[`dimTo${i}`] = 0;
        out[`litTo${i}`] = 1;
        out[`delay${i}`] = delay;
        out[`ms${i}`] = stepMs;
      } else {
        out[`show${i}`] = "none";
        out[`word${i}`] = "";
        out[`x${i}`] = 0;
        out[`y${i}`] = 0;
        out[`markX${i}`] = 0;
        out[`markY${i}`] = 0;
        out[`markH${i}`] = 0;
        out[`markRx${i}`] = 0;
        out[`markTo${i}`] = 0;
        out[`litFill${i}`] = inkPaint;
        out[`dimFrom${i}`] = 0;
        out[`dimTo${i}`] = 0;
        out[`litTo${i}`] = 0;
        out[`delay${i}`] = 0;
        out[`ms${i}`] = 0;
      }
    }
    return out;
  },
  presets: [
    { name: "Editorial", values: { accentStyle: 1, mutedOpacity: 0.35 } },
    { name: "Dark indigo", values: { ink: [0.97, 0.98, 1], muted: [0.58, 0.64, 0.72], accent: [0.51, 0.55, 0.97], accentStyle: 2 } },
    { name: "Line by line", values: { byLines: true, accentStyle: 0, align: 1 } },
  ],
};

/** The scroll category's vector effects. */
export const scrollEffects: readonly VectorEffect[] = [scrollDraw, scrollCounter, scrollSteps, scrollTextHighlight];
