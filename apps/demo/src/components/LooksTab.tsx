import { useEffect, useRef, useState } from "react";
import { ShaderPipeline, sharedThumbnailPool } from "@pixerate/flair";
import { findLooks, getEffect, LOOK_TAGS, LOOKS, lookStack, lookSteps, lookTags, type Look, type ShaderEffect } from "@pixerate/flair/catalog";

/** The untouched picture: colour-grade at Amount 0 passes it through as every grade draws it. */
const PASS_THROUGH = getEffect("colour-grade") as ShaderEffect;

/** A label on one half of a before/after thumbnail. */
const SPLIT_LABEL = "pointer-events-none absolute bottom-2 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-white";

/** A look's steps drawn once, at a second in, onto `canvas` (2D), through a `ShaderPipeline` of its own that is let go after. */
function stackStill(canvas: HTMLCanvasElement, look: Look, status: (ok: boolean) => void): { dispose(): void } {
  let gone = false;
  (async () => {
    const width = 480, height = 270;
    let pipeline: ShaderPipeline | undefined;
    try {
      pipeline = new ShaderPipeline({ passes: lookStack(look), width, height });
      await pipeline.ready();
      if (gone) return;
      pipeline.render(1);
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d")!.drawImage(pipeline.canvas, 0, 0);
      status(true);
    } catch {
      if (!gone) status(false);
    } finally {
      pipeline?.dispose();
    }
  })();
  return { dispose: () => void (gone = true) };
}

/** A look over its engine's sample picture, with the picture untouched on the left half. */
function LookThumb({ look }: { look: Look }) {
  const after = useRef<HTMLCanvasElement>(null);
  const before = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const [{ effect, values }] = lookSteps(look);
    const pool = sharedThumbnailPool();
    const status = (ok: boolean) => setFailed(!ok);
    // A look of several steps is drawn once through a pipeline, each step filtering the one before.
    const a = look.steps.length > 1 ? stackStill(after.current!, look, status) : pool.register(after.current!, effect.source, values, status);
    const passValues = { uAmount: 0, uImage: values.uImage };
    const b = pool.register(before.current!, PASS_THROUGH.source, passValues, status);
    return () => {
      a.dispose();
      b.dispose();
    };
  }, [look]);
  return (
    <>
      <canvas ref={after} className="absolute inset-0 h-full w-full" />
      <canvas ref={before} className="absolute inset-0 h-full w-full" style={{ clipPath: "inset(0 50% 0 0)" }} />
      {!failed && (
        <>
          <span className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.35)]" />
          <span className={`${SPLIT_LABEL} left-2`}>Before</span>
          <span className={`${SPLIT_LABEL} right-2`}>After</span>
        </>
      )}
      {failed && <span className="absolute inset-0 grid place-items-center text-sm text-slate-400">Needs WebGL2</span>}
    </>
  );
}

function LookCard({ look, onOpen }: { look: Look; onOpen: () => void }) {
  const engine = getEffect(look.steps[0]!.effect)!;
  return (
    <button
      onClick={onOpen}
      className="card-press group text-left rounded-xl border border-slate-800 bg-slate-900 overflow-hidden hover:border-violet-500/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500"
    >
      <div className="relative aspect-video bg-black">
        <LookThumb look={look} />
      </div>
      <div className="p-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-medium text-slate-100 group-hover:text-white">{look.name}</h3>
          <code className="text-[11px] text-slate-500">{look.id}</code>
        </div>
        <p className="mt-1 text-sm text-slate-400 line-clamp-2">{look.description}</p>
        <p className="mt-2 flex flex-wrap gap-1 text-[11px] text-slate-500">
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
            {[engine, ...look.steps.slice(1).map((st) => getEffect(st.effect)!)].map((e) => e.name).join(" + ")}
          </span>
          {look.tags.map((t) => (
            <span key={t} className="rounded border border-slate-800 px-1.5 py-0.5">
              {t}
            </span>
          ))}
        </p>
      </div>
    </button>
  );
}

export function LooksTab({ onOpen }: { onOpen: (id: string) => void }) {
  const [text, setText] = useState("");
  const [tag, setTag] = useState<string | "all">("all");
  const looks = findLooks({ text, tags: tag === "all" ? undefined : [tag] });
  const counts = new Map(lookTags(findLooks({ text })).map((t) => [t.tag, t.count]));
  const chip = (on: boolean) =>
    `btn-press rounded-full px-3 py-1 text-sm border ${on ? "border-violet-500 bg-violet-500/15 text-violet-100" : "border-slate-700 text-slate-400 hover:text-slate-100"}`;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-violet-950/40 p-6">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Looks: colour grades for pictures and video.</h1>
        <p className="mt-2 max-w-3xl text-slate-400">
          {LOOKS.length} finished grades, from teal and orange to film stocks, bleach bypass and day for night, each run by one of the grading effects. Apply
          one to your picture or video, then tune it; open one to edit it.
        </p>
        <pre className="mt-4 overflow-x-auto rounded-lg bg-slate-950 border border-slate-800 p-3 text-sm text-slate-300">
          <code>{`import { ShaderPipeline } from "@pixerate/flair";
import { lookStack } from "@pixerate/flair/catalog";

// Grade a video with a look
const pipeline = new ShaderPipeline({ passes: lookStack("golden-hour", { source: video }), width, height, canvas });`}</code>
        </pre>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search looks…"
          className="w-full sm:w-64 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
          aria-label="Search looks"
        />
        {(["all", ...LOOK_TAGS] as const)
          .filter((t) => t === "all" || counts.has(t))
          .map((t) => (
            <button key={t} onClick={() => setTag(t)} className={chip(tag === t)} aria-pressed={tag === t}>
              {t} <span className="text-slate-500">{t === "all" ? findLooks({ text }).length : counts.get(t)}</span>
            </button>
          ))}
      </div>

      {looks.length === 0 ? (
        <p className="text-slate-400">No looks match.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {looks.map((l) => (
            <LookCard key={l.id} look={l} onOpen={() => onOpen(l.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
