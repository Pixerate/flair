import { describe, expect, it } from 'vitest';
import { parseColor } from '../shader/controls.js';
import { DEMO_THEMES, demoCaptionSvg, demoMarkTime, demoTimecode, demoVideoScene, type DemoTheme, type DemoVideo } from './demo.js';
import { scenePlan } from './plan.js';
import { sceneTimeline } from './timeline.js';
import { validateScene } from './validate.js';

const brand: DemoTheme = {
  ...DEMO_THEMES.apple,
  id: 'brand',
  colors: { page: '#0D061A', surface: '#1A0B2E', ink: '#F4EEFB', muted: '#A99CBD', accents: ['#8E51FF', '#6D63F0', '#EE6BFF'] },
  effects: {
    backdrop: { effect: 'neon-square-drift', values: { uCount: 9 } },
    splash: 'neon-splash-burst',
    headline: { effect: 'swash-text', progress: [0.08, 0.58] },
    cut: { effect: 'comet-wand-sweep', ms: 1600, values: { uCoreColor: 'accent3' }, overlay: { atCut: 0.42, overscan: { left: 0.25 }, fadeOut: 0.25 } },
  },
};

const notes = {
  video: 'https://example.com/notes.mp4',
  marks: { top: 1, p1: 2, 'p1-typed': 6, end: 12 },
  pointSize: [1280, 800] as [number, number],
  framings: { diagram: [100, 120, 600, 300] as [number, number, number, number], table: [700, 400, 500, 300] as [number, number, number, number] },
};

const video = (over: Partial<DemoVideo> = {}): DemoVideo => ({
  name: 'notes-preview',
  stage: { width: 1920, height: 1080, fps: 30 },
  theme: brand,
  recordings: { notes },
  timeline: [
    { type: 'splash', dur: 3, text: 'Notes' },
    {
      type: 'footage',
      source: 'notes',
      clips: [
        { from: 'p1-0.5', to: 'p1-typed', rate: 2 },
        { from: 'p1-typed', to: 'end-1' },
      ],
      open: 'diagram',
      camera: [
        { at: 'p1', move: 'camera-glide', frame: 'table', ms: 1000 },
        { at: 'p1-typed', hold: 'camera-ken-burns', ms: 2000, values: { zoomStart: 1, zoomEnd: 1.04, angle: 0 } },
      ],
      captions: [{ at: 'p1+1', dur: 3, text: 'Type fast. It tidies up behind you.' }],
    },
    { type: 'end', dur: 3.4, headline: 'Just write.', subhead: 'Some features need a subscription.', icon: 'https://example.com/icon.png' },
  ],
  ...over,
});

const errors = (r: { issues: { severity: string; message: string }[] }) => r.issues.filter((i) => i.severity === 'error').map((i) => i.message);

describe('demoVideoScene', () => {
  it('compiles a demo video into a valid scene, its shots back to back with the sweep over each cut', async () => {
    const r = await demoVideoScene(video());
    expect(errors(r)).toEqual([]);
    expect(r.issues).toEqual([]);
    expect(validateScene(r.scene)).toEqual([]);
    // 4.5 s at 2× and 5 s at 1×: 7.25 s of footage.
    expect(r.shots).toEqual([
      { type: 'splash', startMs: 0, ms: 3000 },
      { type: 'footage', startMs: 3000, ms: 7250 },
      { type: 'end', startMs: 10250, ms: 3400 },
    ]);
    const timeline = sceneTimeline(r.scene);
    expect(timeline.durationMs).toBe(13650);
    expect(timeline.transitions.map((t) => [t.cutMs, t.transition.effect, !!t.overlay])).toEqual([
      [3000, 'comet-wand-sweep', true],
      [10250, 'comet-wand-sweep', true],
    ]);
    // The sweep is recoloured: named colours and the accents in turn.
    const values = r.scene.shots.find((s) => s.transition)!.transition!.values!;
    expect(values.uCoreColor).toEqual(parseColor('#EE6BFF'));
    expect(values.uCyanColor).toEqual(parseColor('#8E51FF'));
    expect(r.poster).toEqual({ ms: 0, timecode: '00:00:00:00' });
    expect(r.fps).toBe(30);
  });

  it('plays the footage as one retimed video on the window board, with captions drawn whole', async () => {
    const r = await demoVideoScene(video());
    const layers = r.scene.shots.flatMap((s) => s.layers ?? []);
    const footage = layers.find((l) => l.id === 's2-footage')!;
    expect(footage.timing).toEqual({ effect: 'retime-clips', values: { clips: '1.5-6@2, 6-11', smooth: false } });
    expect(footage.subject).toEqual({ video: notes.video });
    // The 1280 × 800 window fits 89% of the stage's height: 1.2015 stage pixels a point.
    const s = (1080 * 0.89) / 800;
    expect(footage.rect).toEqual({ x: (1920 - 1280 * s) / 2, y: (1080 - 800 * s) / 2, width: 1280 * s, height: 800 * s });
    expect(footage.radius).toBeCloseTo(16 * s, 6);
    expect(footage.shadow).toMatchObject({ color: 'rgba(0,0,0,0.55)' });
    const caption = layers.find((l) => l.id === 's2-caption1')!;
    // p1+1 is 3 s into the recording, 0.75 s into the footage at 2×.
    expect(caption).toMatchObject({ role: 'overlay', from: 750, until: 3750, fade: 300 });
    expect((caption.subject as { svg: string }).svg).toContain('Type fast. It tidies up behind you.');
    expect(layers.find((l) => l.id === 'page')!.until).toEqual({ shots: r.scene.shots.length });
    expect(layers.find((l) => l.id === 'backdrop')).toMatchObject({ effect: 'neon-square-drift', opacity: 0.55 });
  });

  it('pushes a camera move until the sweep in has passed, and plays a hold move for its ms', async () => {
    const r = await demoVideoScene(video());
    const timeline = sceneTimeline(r.scene);
    const footage = timeline.shots.filter((s) => s.startMs >= 3000 && s.startMs < 10250);
    // Opens on "diagram"; the glide at p1 (0.25 s in, at 2×) waits for the sweep to pass (0.928 s after the cut);
    // the Ken Burns at p1-typed (2.25 s in) plays for 2 s, then the camera rests.
    expect(footage.map((s) => [Math.round(s.startMs - 3000), s.moveMs])).toEqual([
      [0, 0],
      [928, 1000],
      [2250, 0],
      [4250, 0],
    ]);
    expect(footage[2]!.during?.move.id).toBe('camera-ken-burns');
    // A move keyed while the one before is still playing waits for it.
    const busy = video();
    (busy.timeline[1] as { camera: unknown[] }).camera = [
      { at: 'p1+1', move: 'camera-glide', frame: 'table', ms: 1000 },
      { at: 'p1+1.5', move: 'camera-glide', frame: 'diagram', ms: 600 },
    ];
    const moves = sceneTimeline((await demoVideoScene(busy)).scene).shots.filter((s) => s.moveMs > 0);
    expect(moves.map((s) => Math.round(s.startMs - 3000))).toEqual([928, 1928]);
  });

  it('plays a card\'s effect to rest before the sweep out arrives', async () => {
    const r = await demoVideoScene(video());
    const [play, rest] = r.scene.shots;
    // 3 s, less the 0.672 s the sweep out starts before the cut.
    expect(play!.hold).toBe(Math.round(3000 - 1600 * 0.42));
    expect(rest!.hold).toBe(3000 - play!.hold!);
    expect(play!.behaviors).toEqual([{ type: 'ramp', target: 's1-splash', property: 'uProgress', from: 0, to: 1 }]);
    const splash = play!.layers!.find((l) => l.id === 's1-splash')!;
    expect(splash).toMatchObject({ effect: 'neon-splash-burst', subject: { text: 'Notes' }, until: { shots: 2 }, values: { uAnimate: false, uProgress: 0 } });
    const end = r.scene.shots.flatMap((s) => s.behaviors ?? []).find((b) => b.target === 's3-headline');
    expect(end).toMatchObject({ from: 0.08, to: 0.58 });
  });

  it('plans and plays: the scene works out with its overlays, retime and ramps', async () => {
    const r = await demoVideoScene(video());
    const plan = await scenePlan(r.scene);
    expect(plan.notes).toEqual([]);
    expect(plan.transitions.every((t) => t.overlay)).toBe(true);
    const footage = plan.layers.find((l) => l.key === 's2-footage')!;
    expect(footage.timing?.effect).toBe('retime-clips');
    expect(footage.radius).toBeGreaterThan(0);
    expect(plan.layers.find((l) => l.key === 's1-splash')!.tracks?.at(-1)?.values.uProgress).toBeCloseTo(1, 1);
  });

  it.each(['apple', 'material', 'web'] as const)('renders a sample plan with the %s theme', async (theme) => {
    const r = await demoVideoScene(video({ theme }));
    expect(errors(r)).toEqual([]);
    expect(validateScene(r.scene)).toEqual([]);
    const plan = await scenePlan(r.scene);
    expect(plan.notes).toEqual([]);
    expect(plan.durationMs).toBe(13650);
  });

  it('refuses what it cannot read, saying what to give', async () => {
    const bad = (over: Partial<DemoVideo>) => demoVideoScene(video(over)).then(errors);
    expect(await bad({ theme: 'glass' as never })).toEqual([expect.stringMatching(/no theme "glass"; the themes are "apple", "material" and "web"/)]);
    expect(await bad({ stage: { width: 0, height: 1080, fps: 30 } })).toEqual([expect.stringMatching(/The stage is \{ "width", "height", "fps" \}/)]);
    expect(await bad({ timeline: [{ type: 'footage', source: 'note', clips: [{ from: 'p1', to: 'end' }] }] })).toEqual([expect.stringMatching(/no recording "note"; the recordings are "notes"/)]);
    expect(await bad({ timeline: [{ type: 'footage', source: 'notes', clips: [{ from: 'p2', to: 'end' }] }] })).toEqual([expect.stringMatching(/Clip 1's "from": There is no mark "p2"; the marks are "top", "p1", "p1-typed", "end"/)]);
    expect(await bad({ timeline: [{ type: 'footage', source: 'notes', clips: [{ from: 'p1', to: 'end' }], open: 'sidebar' }] })).toEqual([expect.stringMatching(/no framing "sidebar" in "notes"; its framings are "diagram", "table", or "stage"/)]);
    expect(await bad({ timeline: [{ type: 'footage', source: 'notes', clips: [{ from: 'end', to: 'p1' }] }] })).toEqual([expect.stringMatching(/Clip 1 ends \(2 s\) no later than it starts \(12 s\)/)]);
    expect(await bad({ timeline: [{ type: 'trailer', dur: 2 } as never] })).toEqual([expect.stringMatching(/"type": "splash" \| "title" \| "footage" \| "end"/)]);
    expect(await bad({ poster: 'intro+1' })).toEqual([expect.stringMatching(/The poster "intro\+1" names no shot/)]);
    expect(await bad({ timeline: [{ type: 'splash', dur: 2, text: 'A' }], extra: 1 } as never)).toEqual([expect.stringMatching(/no field "extra"/)]);
  });

  it('warns when the poster is not still, or a move runs under the sweep out', async () => {
    const warnings = (r: { issues: { severity: string; message: string }[] }) => r.issues.filter((i) => i.severity === 'warning').map((i) => i.message);
    expect(warnings(await demoVideoScene(video({ poster: 3 })))).toEqual([expect.stringMatching(/The poster \(3 s\) falls while a cut is drawing/)]);
    expect(warnings(await demoVideoScene(video({ poster: 'splash+1' })))).toEqual([expect.stringMatching(/while the splash's effect is still playing/)]);
    expect(warnings(await demoVideoScene(video({ poster: 4.5 })))).toEqual([expect.stringMatching(/while the camera is moving/)]);
    expect(warnings(await demoVideoScene(video({ poster: 3.85 })))).toEqual(expect.arrayContaining([expect.stringMatching(/while a caption is fading in or out/)]));
    const late = video();
    (late.timeline[1] as { camera: unknown[] }).camera = [{ at: 'end-2.5', move: 'camera-glide', frame: 'table', ms: 1000 }];
    expect(warnings(await demoVideoScene(late))).toEqual(expect.arrayContaining([expect.stringMatching(/Camera key 1 \(camera-glide\) is still moving \d+ ms after the cut out starts/)]));
    expect((await demoVideoScene(video({ poster: 'end+2' }))).poster).toEqual({ ms: 12250, timecode: '00:00:12:08' });
    // The end card's words fade in under the cut; the opening card's are there from the first frame.
    expect(warnings(await demoVideoScene(video({ poster: 'end+0.8' })))).toEqual(expect.arrayContaining([expect.stringMatching(/while words are fading in or out/)]));
    const opening = (await demoVideoScene(video({ theme: 'apple' }))).scene.shots[0]!.layers!.filter((l) => l.id?.startsWith('s1-'));
    expect(opening.map((l) => [l.id, l.fade, l.from])).toEqual([['s1-words', undefined, undefined]]);
  });
});

describe('demo video fonts', () => {
  const face = `data:font/woff2;base64,${btoa('wOF2fake')}`;
  const withFonts = (files: unknown): DemoTheme => ({ ...brand, effects: { ...brand.effects, headline: undefined }, fonts: { headline: "'Brand Serif', Georgia, serif", body: "'Brand Sans', system-ui", files: files as never } });
  const svgOf = (layer: { subject?: unknown } | undefined) => decodeURIComponent(String((layer?.subject as { svg?: string })?.svg ?? ''));

  it('embeds each font file in the words that name its family', async () => {
    const theme = withFonts([
      { family: 'Brand Serif', src: face, weight: 700 },
      { family: 'Brand Sans', src: face, weight: '100 900' },
    ]);
    const r = await demoVideoScene(video({ theme }));
    expect(errors(r)).toEqual([]);
    const layers = r.scene.shots.flatMap((s) => s.layers ?? []);
    // The splash effect draws its words from a picture that carries the headline face.
    const splash = svgOf(layers.find((l) => l.id === 's1-splash'));
    expect(splash).toContain('@font-face{font-family:"Brand Serif";src:url(data:font/woff2;base64,');
    expect(splash).toContain('format("woff2");font-weight:700');
    expect(splash).not.toContain('Brand Sans"');
    // Captions carry the body face only.
    const caption = layers.find((l) => l.id === 's2-caption1')!.subject as { svg: string };
    expect(caption.svg).toContain('font-family:"Brand Sans"');
    expect(caption.svg).toContain('font-weight:100 900');
    expect(caption.svg).not.toContain('"Brand Serif"');
    // Headline words (no headline effect) carry the headline face; the subhead the body face.
    expect((layers.find((l) => l.id === 's3-headline')!.subject as { svg: string }).svg).toContain('"Brand Serif"');
    expect((layers.find((l) => l.id === 's3-subhead')!.subject as { svg: string }).svg).toContain('"Brand Sans"');
  });

  it('leaves words as text when the theme has no files, and warns when a file cannot be read', async () => {
    const plain = await demoVideoScene(video());
    expect(plain.scene.shots[0]!.layers!.find((l) => l.id === 's1-splash')!.subject).toEqual({ text: 'Notes', font: brand.fonts.headline, weight: 700 });
    const r = await demoVideoScene(video({ theme: withFonts([{ family: 'Brand Sans', src: 'http://127.0.0.1:9/none.woff2' }]) }));
    expect(errors(r)).toEqual([]);
    expect(r.issues.find((i) => /font file for "Brand Sans"/.test(i.message))?.message).toMatch(/could not be read .*fallback families/);
    expect((r.scene.shots.flatMap((s) => s.layers ?? []).find((l) => l.id === 's2-caption1')!.subject as { svg: string }).svg).not.toContain('@font-face');
  });

  it('refuses files that are not { family, src }', async () => {
    const r = await demoVideoScene(video({ theme: withFonts([{ family: 'X' }]) }));
    expect(errors(r)[0]).toMatch(/fonts\.files are \[\{ "family", "src"/);
  });
});

describe('demo video helpers', () => {
  it('reads marks and timecodes', () => {
    expect(demoMarkTime({ p1: 2 }, 'p1+0.4')).toEqual({ seconds: 2.4 });
    expect(demoMarkTime({ 'p1-typed': 6 }, 'p1-typed-0.5')).toEqual({ seconds: 5.5 });
    expect(demoMarkTime({ p1: 2 }, 3)).toEqual({ seconds: 3 });
    expect(demoMarkTime({ p1: 2 }, 'p9')).toEqual({ error: 'There is no mark "p9"; the marks are "p1".' });
    expect(demoTimecode(5033.3, 30)).toBe('00:00:05:01');
    expect(demoTimecode(3_723_500, 24)).toBe('01:02:03:12');
  });

  it('draws captions in each style', () => {
    for (const theme of Object.values(DEMO_THEMES)) {
      const svg = demoCaptionSvg({ width: 1920, height: 1080 }, theme, 'Hello & goodbye');
      expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 1920 1080"/);
      expect(svg).toContain('Hello &amp; goodbye');
    }
  });
});
