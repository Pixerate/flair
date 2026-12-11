import { useEffect, useRef, useState } from "react";
import { sharedThumbnailPool, SvgPlayer, ThumbnailPool, type ThumbnailHandle } from "@pixerate/flair";
import {
  CAMERA_PREVIEW_SOURCE,
  cameraPreviewValues,
  EFFECT_CATEGORY_GROUPS,
  effectDefaults,
  findEffects,
  renderVectorEffect,
  SAMPLE_IMAGES,
  type EffectCategory,
  type EffectDefinition,
} from "@pixerate/flair/catalog";
import { mountEffect } from "@pixerate/flair/embed";
import { showsOverPicture } from "../overPicture";
import { CameraMoves } from "./CameraMoves";
import { TextTreatments } from "./TextTreatments";

let overlayPool: ThumbnailPool | undefined;

/** Overlays draw on transparent canvases, over a picture, so they show what they add. */
function poolFor(effect: Extract<EffectDefinition, { kind: "shader" }>): ThumbnailPool {
  if (!effect.transparent) return sharedThumbnailPool();
  return (overlayPool ??= new ThumbnailPool({ alpha: true }));
}

function ShaderThumb({ effect, hovered }: { effect: Extract<EffectDefinition, { kind: "shader" }>; hovered: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<ThumbnailHandle | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    // Effects that build up (a path drawing on) replay it rather than sit settled.
    // Grades and other changes that only read beside the original show it on the left, split down the middle.
    handle.current = poolFor(effect).register(canvas.current!, effect.source, effectDefaults(effect), (ok) => setFailed(!ok), { build: effect.build, before: effect.before });
    return () => handle.current!.dispose();
  }, [effect]);
  // Interactive shaders see a hovered card as the pointer over its middle.
  useEffect(() => handle.current?.setHovered(hovered), [hovered]);
  return (
    <>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      {effect.before && !failed && (
        <>
          <span className={`${SPLIT_LABEL} left-2`}>Before</span>
          <span className={`${SPLIT_LABEL} right-2`}>After</span>
        </>
      )}
      {failed && <span className="absolute inset-0 grid place-items-center text-sm text-slate-400">Needs WebGL2</span>}
    </>
  );
}

/** A label on one half of a before/after thumbnail. */
const SPLIT_LABEL = "pointer-events-none absolute bottom-2 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-white";

/** A camera move previewed on the sample landscape: its view worked out each frame, drawn by the shared pool. */
function CameraThumb({ effect, hovered }: { effect: Extract<EffectDefinition, { kind: "camera" }>; hovered: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const hoveredRef = useRef(hovered);
  hoveredRef.current = hovered;
  const sync = useRef<() => void>(() => {});
  useEffect(() => {
    const values = effectDefaults(effect);
    const at = (ms: number) => ({ uImage: SAMPLE_IMAGES.landscape, ...cameraPreviewValues(effect, values, ms, 16 / 9) });
    const handle = sharedThumbnailPool().register(canvas.current!, CAMERA_PREVIEW_SOURCE, at(0), (ok) => setFailed(!ok));
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const start = performance.now();
    let visible = false;
    let raf = 0;
    const step = (now: number) => {
      handle.update(CAMERA_PREVIEW_SOURCE, at(now - start));
      raf = requestAnimationFrame(step);
    };
    // Frames are asked for only near the viewport and, with reduced motion, only while hovered.
    sync.current = () => {
      const run = visible && (!media.matches || hoveredRef.current);
      if (run && !raf) raf = requestAnimationFrame(step);
      else if (!run && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = Boolean(entry?.isIntersecting);
        sync.current();
      },
      { rootMargin: "200px 0px" },
    );
    observer.observe(canvas.current!);
    const onChange = () => sync.current();
    media.addEventListener("change", onChange);
    return () => {
      sync.current = () => {};
      cancelAnimationFrame(raf);
      media.removeEventListener("change", onChange);
      observer.disconnect();
      handle.dispose();
    };
  }, [effect]);
  useEffect(() => sync.current(), [hovered]);
  return (
    <>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      {failed && <span className="absolute inset-0 grid place-items-center text-sm text-slate-400">Needs WebGL2</span>}
    </>
  );
}

/** A timing effect retiming Flair's preview clip (whose clock shows the footage's own time); with reduced motion, only while hovered. */
function TimingThumb({ effect, hovered }: { effect: Extract<EffectDefinition, { kind: "timing" }>; hovered: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const mounted = useRef<ReturnType<typeof mountEffect> | undefined>(undefined);
  useEffect(() => {
    mounted.current = mountEffect(host.current!, effect, { autoplay: !prefersReducedMotion() });
    return () => mounted.current!.dispose();
  }, [effect]);
  useEffect(() => {
    if (!prefersReducedMotion()) return;
    if (hovered) mounted.current?.play();
    else mounted.current?.pause();
  }, [hovered]);
  return <div ref={host} className="absolute inset-0" />;
}

/** A text treatment playing its scripted edit on a small paragraph; with reduced motion, only while hovered. */
function TreatmentThumb({ effect, hovered }: { effect: Extract<EffectDefinition, { kind: "text-treatment" }>; hovered: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const mounted = useRef<ReturnType<typeof mountEffect> | undefined>(undefined);
  useEffect(() => {
    mounted.current = mountEffect(host.current!, effect, { autoplay: !prefersReducedMotion() });
    return () => mounted.current!.dispose();
  }, [effect]);
  useEffect(() => {
    if (!prefersReducedMotion()) return;
    if (hovered) mounted.current?.play();
    else mounted.current?.pause();
  }, [hovered]);
  return <div ref={host} className="absolute inset-0 flex items-center text-[13px] text-slate-900" style={{ fontFamily: "Georgia, serif" }} />;
}

const prefersReducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A strong ease-out: quick to answer, gentle to land. */
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

/**
 * A pointer drawn over an interactive thumbnail while it plays its own demo:
 * it glides in to hover, presses down to press, and pings to click.
 */
function DemoCursor({ cursor, ring }: { cursor: React.RefObject<HTMLDivElement | null>; ring: React.RefObject<HTMLSpanElement | null> }) {
  return (
    <div
      ref={cursor}
      aria-hidden
      className="pointer-events-none absolute left-1/2 top-1/2 opacity-0 transition-[opacity,transform] duration-[240ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
      style={{ transform: "translate(28px, 28px)" }}
    >
      <span ref={ring} className="absolute -left-3 -top-3 h-6 w-6 rounded-full border-2 border-violet-500 opacity-0" />
      <svg width="18" height="22" viewBox="0 0 18 22" className="drop-shadow">
        <path d="M1 1 L1 17 L5 13 L8 20 L11 19 L8 12 L14 12 Z" fill="#fff" stroke="#111827" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function VectorThumb({ effect, hovered }: { effect: Extract<EffectDefinition, { kind: "vector" }>; hovered: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLSpanElement>(null);
  const player = useRef<SvgPlayer | undefined>(undefined);
  const hoveredRef = useRef(hovered);
  /** When the demo starts over (after a real hover, say). */
  const restartAt = useRef(0);
  /** Lets the demo cursor up after a click; cleared when a real hover takes over. */
  const releaseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Plays or pauses a still picture with the hover, when motion is reduced. */
  const stillHover = useRef<((on: boolean) => void) | undefined>(undefined);
  const trigger = effect.trigger;
  useEffect(() => {
    const motion = renderVectorEffect(effect, effectDefaults(effect));
    // With reduced motion, one that plays by itself rests where it ends and plays only while hovered.
    const still = !trigger && prefersReducedMotion();
    // Clicking a card opens it, so the player listens to nothing: the card's hover and the demo below drive it.
    // Cards scrolled out of view stop drawing: a gallery of always-playing pictures swamps scrolling.
    const p = new SvgPlayer(host.current!, motion, {
      hold: effect.hold,
      trigger,
      triggerTarget: document.createElement("div"),
      pauseWhenHidden: true,
      autoplay: !still,
    });
    player.current = p;
    if (still) {
      if (hoveredRef.current) p.play();
      else p.settle();
      stillHover.current = (on) => (on ? p.play() : p.pause());
      return () => {
        stillHover.current = undefined;
        p.dispose();
      };
    }
    if (!trigger || prefersReducedMotion()) return () => p.dispose();

    let visible = false;
    let onVisible = () => {};
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = Boolean(entry?.isIntersecting);
        onVisible();
      },
      { rootMargin: "200px 0px" },
    );
    observer.observe(host.current!);

    if (trigger === "scroll") {
      // A scroll effect's demo: as if the page scrolled it down and back up, every 5 s, while near the viewport.
      let raf = 0;
      const start = performance.now();
      const step = (now: number) => {
        const u = ((now - start) / 5000) % 1;
        p.setProgress(0.5 - 0.5 * Math.cos(u * 2 * Math.PI));
        raf = requestAnimationFrame(step);
      };
      onVisible = () => {
        if (visible && !raf) raf = requestAnimationFrame(step);
        else if (!visible && raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      };
      return () => {
        cancelAnimationFrame(raf);
        observer.disconnect();
        p.dispose();
      };
    }

    // While nobody hovers the card, it acts out its own interaction, the way interactive shaders play an idle demo:
    // the cursor glides in, hovers / holds / clicks, waits for the picture to play out, then lets go and leaves.
    // Gliding in or out takes 240 ms; pressing down and letting go, 120 ms.
    const showCursor = (state: "out" | "in" | "down", release = false) => {
      const el = cursor.current;
      if (!el) return;
      el.style.transitionDuration = release || state === "down" ? "120ms" : "240ms";
      el.style.opacity = state === "out" ? "0" : "1";
      el.style.transform = state === "out" ? "translate(28px, 28px)" : state === "down" ? "translate(0, 0) scale(0.92)" : "translate(0, 0)";
    };
    const ping = () =>
      ring.current?.animate(
        [
          { transform: "scale(0.85)", opacity: 0.85 },
          { transform: "scale(1.5)", opacity: 0 },
        ],
        { duration: 280, easing: EASE_OUT },
      );
    let phase = 0;
    let waitUntil = performance.now() + 600;
    const timer = setInterval(() => {
      if (hoveredRef.current || !visible) return;
      const now = performance.now();
      if (restartAt.current) {
        if (now < restartAt.current) return;
        restartAt.current = 0;
        phase = 0;
      }
      if (now < waitUntil || p.isPlaying) return;
      if (trigger === "click") {
        // In, click, let it play out, pause; every other round the cursor steps away.
        if (phase === 0) showCursor("in");
        else {
          showCursor("down");
          clearTimeout(releaseTimer.current);
          releaseTimer.current = setTimeout(() => {
            releaseTimer.current = undefined;
            if (!hoveredRef.current) showCursor("in", true);
          }, 120);
          ping();
          p.advance();
        }
        phase = 1;
        waitUntil = now + 900;
        return;
      }
      // Hover and press: in, act, (play to the end), hold, let go, (play back), out, rest.
      switch (phase) {
        case 0:
          showCursor("in");
          waitUntil = now + 350;
          break;
        case 1:
          if (trigger === "press") showCursor("down");
          p.setActive(true);
          waitUntil = now + 900;
          break;
        case 2:
          showCursor(trigger === "press" ? "in" : "out", trigger === "press");
          p.setActive(false);
          waitUntil = now + 300;
          break;
        case 3:
          showCursor("out");
          waitUntil = now + 900;
          break;
      }
      phase = (phase + 1) % 4;
    }, 100);
    return () => {
      clearInterval(timer);
      clearTimeout(releaseTimer.current);
      releaseTimer.current = undefined;
      observer.disconnect();
      p.dispose();
    };
  }, [effect, trigger]);
  useEffect(() => {
    hoveredRef.current = hovered;
    // A real hover takes over from the demo: the demo cursor steps briskly aside for the real one.
    if (hovered) {
      clearTimeout(releaseTimer.current);
      releaseTimer.current = undefined;
      if (cursor.current) {
        cursor.current.style.transitionDuration = "100ms";
        cursor.current.style.opacity = "0";
      }
    } else restartAt.current = performance.now() + 1200;
    if (trigger === "hover" || trigger === "press") player.current?.setActive(hovered);
    stillHover.current?.(hovered);
  }, [trigger, hovered]);
  return (
    <>
      <div ref={host} className={showsOverPicture(effect) ? "absolute inset-0" : "absolute inset-[12%]"} />
      {trigger && trigger !== "scroll" && <DemoCursor cursor={cursor} ring={ring} />}
    </>
  );
}

function EffectCard({ effect, onOpen }: { effect: EffectDefinition; onOpen: () => void }) {
  const [hovered, setHovered] = useState(false);
  const trigger =
    effect.kind === "vector" ? effect.trigger : effect.category === "interaction" ? "pointer" : effect.category === "scroll" || effect.category === "audio" ? effect.category : undefined;
  return (
    <button
      onClick={onOpen}
      // A touch has no hover: a tap opens the card rather than starting its hover-only demo.
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch") setHovered(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") setHovered(false);
      }}
      className="card-press group text-left rounded-xl border border-slate-800 bg-slate-900 overflow-hidden hover:border-violet-500/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500"
    >
      <div className={`relative aspect-video ${effect.kind === "text-treatment" ? "bg-white" : effect.kind === "vector" && !showsOverPicture(effect) ? "bg-slate-100" : "bg-black"}`}>
        {showsOverPicture(effect) && <img src={SAMPLE_IMAGES.city} alt="" className="absolute inset-0 h-full w-full object-cover" />}
        {effect.kind === "shader" ? (
          <ShaderThumb effect={effect} hovered={hovered} />
        ) : effect.kind === "camera" ? (
          <CameraThumb effect={effect} hovered={hovered} />
        ) : effect.kind === "timing" ? (
          <TimingThumb effect={effect} hovered={hovered} />
        ) : effect.kind === "text-treatment" ? (
          <TreatmentThumb effect={effect} hovered={hovered} />
        ) : (
          <VectorThumb effect={effect} hovered={hovered} />
        )}
        <span className="absolute top-2 left-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-slate-200">
          {effect.kind}
          {trigger && ` · ${trigger}`}
        </span>
      </div>
      <div className="p-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-medium text-slate-100 group-hover:text-white">{effect.name}</h3>
          <code className="text-[11px] text-slate-500">{effect.id}</code>
        </div>
        <p className="mt-1 text-sm text-slate-400 line-clamp-2">{effect.description}</p>
      </div>
    </button>
  );
}

export function GalleryTab({ onOpen }: { onOpen: (id: string) => void }) {
  const [text, setText] = useState("");
  const [group, setGroup] = useState<string | "all">("all");
  const [category, setCategory] = useState<EffectCategory | "all">("all");
  const effects = findEffects({ text, group: group === "all" ? undefined : group, category: category === "all" ? undefined : category });
  const categories = EFFECT_CATEGORY_GROUPS.find((g) => g.name === group)?.categories ?? [];
  const count = (query: { group?: string; category?: EffectCategory }) => findEffects({ text, ...query }).length;
  const chip = (on: boolean) =>
    `btn-press rounded-full px-3 py-1 text-sm border ${on ? "border-violet-500 bg-violet-500/15 text-violet-100" : "border-slate-700 text-slate-400 hover:text-slate-100"}`;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-violet-950/40 p-6">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Visual effects for the web, ready to drop in.</h1>
        <p className="mt-2 max-w-3xl text-slate-400">
          {findEffects().length} effects: WebGL2 shaders (backgrounds, textures, light, image treatments, overlays, text fills, transitions) and animated SVG
          (loaders, icons, titles, charts). Each has controls and presets; open one to edit it, keyframe it, or hand it to an agent.
        </p>
        <pre className="mt-4 overflow-x-auto rounded-lg bg-slate-950 border border-slate-800 p-3 text-sm text-slate-300">
          <code>{`import { ShaderRenderer } from "@pixerate/flair";
import { getEffect, effectDefaults } from "@pixerate/flair/catalog";

const aurora = getEffect("aurora");
const preview = new ShaderRenderer(document.querySelector("#hero"));
preview.setSource(aurora.source);
preview.setValues(effectDefaults(aurora, { preset: "Ember" }));`}</code>
        </pre>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search effects…"
          className="w-full sm:w-64 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
          aria-label="Search effects"
        />
        {(["all", ...EFFECT_CATEGORY_GROUPS.map((g) => g.name)] as const).map((g) => (
          <button
            key={g}
            onClick={() => {
              setGroup(g);
              setCategory("all");
            }}
            className={chip(group === g)}
            aria-pressed={group === g}
          >
            {g} <span className="text-slate-500">{count(g === "all" ? {} : { group: g })}</span>
          </button>
        ))}
      </div>
      {categories.length > 1 && (
        <div className="-mt-2 flex flex-wrap items-center gap-2" aria-label={`${group} categories`}>
          {(["all", ...categories] as const).map((c) => (
            <button key={c} onClick={() => setCategory(c)} className={chip(category === c)} aria-pressed={category === c}>
              {c === "all" ? `all ${group.toLowerCase()}` : c} <span className="text-slate-500">{count(c === "all" ? { group } : { category: c })}</span>
            </button>
          ))}
        </div>
      )}

      {group === "all" && !text && <CameraMoves />}
      {!text && (group === "all" || category === "treatment" || (group === "Type & titles" && category === "all")) && <TextTreatments />}

      {effects.length === 0 ? (
        <p className="text-slate-400">No effects match.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {effects.map((e) => (
            <EffectCard key={e.id} effect={e} onOpen={() => onOpen(e.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
