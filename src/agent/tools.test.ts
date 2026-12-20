import { describe, it, expect } from 'vitest';
import { applySceneTool } from './tools.js';
import type { Scene } from '../scene/types.js';

describe('applySceneTool', () => {
  const initialScene: Scene = {
    name: 'test-flow',
    title: 'Initial Flow',
    shots: [
      { caption: 'First shot', hold: 500 },
      { caption: 'Second shot', hold: 600 },
    ],
  };

  it('updates shot surgical fields', async () => {
    const res = await applySceneTool(initialScene, 'update_shot', {
      shot: 1,
      set: { caption: 'Updated First Shot', title: 'Step 1' },
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.scene.shots[0]!.caption).toBe('Updated First Shot');
      expect(res.scene.shots[0]!.title).toBe('Step 1');
      expect(res.scene.shots[1]!.caption).toBe('Second shot');
    }
  });

  it('inserts shots at given index', async () => {
    const res = await applySceneTool(initialScene, 'insert_shots', {
      after: 1,
      shots: [{ caption: 'Interlude', hold: 400 }],
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.scene.shots).toHaveLength(3);
      expect(res.scene.shots[1]!.caption).toBe('Interlude');
    }
  });

  it('deletes shots by index', async () => {
    const res = await applySceneTool(initialScene, 'delete_shots', {
      shots: [1],
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.scene.shots).toHaveLength(1);
      expect(res.scene.shots[0]!.caption).toBe('Second shot');
    }
  });

  it('previews scene and returns structured review', async () => {
    const res = await applySceneTool(initialScene, 'preview_scene');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.review).toBeDefined();
      expect(res.review?.markdown).toContain('Scene Preview Review');
    }
  });

  it('returns outline view with structural summary', async () => {
    const sceneWithCommands: Scene = {
      ...initialScene,
      shots: [
        {
          caption: 'Shot 1',
          hold: 500,
          run: [{ type: 'clear' }, { type: 'delete', id: 'old' }],
          layers: [{ id: 'bg', source: '// heavy source code' }, { effect: 'image-duotone', subject: { slot: 'hero' }, role: 'overlay', until: { shots: 1 } }],
        },
        { transition: { effect: 'transition-wipe' } },
      ],
    };
    const res = await applySceneTool(sceneWithCommands, 'get_scene', { view: 'outline' });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.outline).toBeDefined();
      expect(res.outline?.name).toBe('test-flow');
      expect(res.outline?.slots).toEqual(['hero']);
      expect(res.outline?.shots).toHaveLength(2);
      expect(res.outline?.shots[0]?.shot).toBe(1);
      expect(res.outline?.shots[0]?.commandCount).toBe(2);
      expect(res.outline?.shots[0]?.layers).toEqual([
        { layer: 'bg', draws: 'shader', role: 'background' },
        { layer: 'shot1.layer2', draws: 'image-duotone', role: 'overlay', slot: 'hero', until: { shots: 1 } },
      ]);
      expect(res.outline?.shots[1]?.transition).toBe('transition-wipe');
      expect(JSON.stringify(res.output)).not.toContain('heavy source code');
    }
  });

  it('refuses arguments that do not fit the tool schema, leaving the scene alone', async () => {
    const cases: [string, Record<string, unknown>, RegExp][] = [
      ['update_shot', {}, /arguments\.shot is required/],
      ['update_shot', { shot: '1', set: {} }, /shot must be a whole number/],
      ['update_shot', { shot: 0, set: {} }, /at least 1/],
      ['update_shot', { shot: 1, sett: {} }, /"sett"|sett is not a parameter/],
      ['update_shot', { shot: 9, set: { hold: 1 } }, /no shot 9; the scene has 2 shots/],
      ['update_shot', { shot: 1 }, /Give fields to change/],
      ['delete_shots', { shots: [99] }, /no shot 99.*Nothing was deleted/],
      ['insert_shots', { after: 5, shots: [{}] }, /"after" is 0 to 2/],
      ['insert_shots', { after: 0, shots: [3] }, /shots\[0\] must be an object/],
      ['write_scene', { scene: { foo: 1 } }, /shots array/],
      ['set_media', { id: 'x', media: null }, /no tool "set_media"; the tools are .*find_layer_effects/],
      ['find_layer_effects', { accepts: ['gif'] }, /accepts\[0\] must be one of "image", "video", "svg", "text"/],
      ['find_layer_effects', { limit: 0 }, /limit must be at least 1/],
      ['get_scene', { view: 'brief' }, /one of "full", "outline"/],
      ['make_coffee', {}, /no tool "make_coffee"; the tools are get_scene/],
    ];
    for (const [tool, input, message] of cases) {
      const res = await applySceneTool(initialScene, tool, input);
      expect(res.ok, tool).toBe(false);
      if (!res.ok) {
        expect(res.error).toMatch(message);
        expect(res.output).toEqual({ ok: false, error: res.error });
      }
    }
  });

  it('reports what is wrong inside shots and their layers as issues', async () => {
    const res = await applySceneTool(initialScene, 'insert_shots', {
      after: 0,
      shots: [{ nonsense: true, hold: 'long', run: [{}] }],
    });
    expect(res.ok).toBe(true);
    const messages = res.ok ? res.issues.map((i) => i.message).join('\n') : '';
    expect(messages).toMatch(/unknown field "nonsense"/);
    expect(messages).toMatch(/hold must be a number/);
    expect(messages).toMatch(/Command 1 in run needs a string type/);

    const shader = await applySceneTool(initialScene, 'update_shot', { shot: 1, set: { layers: [{ source: 'not glsl' }] } });
    expect(shader.ok && shader.issues.map((i) => i.message)).toEqual([expect.stringMatching(/mainImage/)]);
  });

  it('gives the model only what it asked for', async () => {
    const outline = await applySceneTool(initialScene, 'get_scene', { view: 'outline' });
    expect(outline.ok && Object.keys(outline.output)).toEqual(['ok', 'outline', 'issues']);

    const full = await applySceneTool(initialScene, 'get_scene', {});
    expect(full.ok && full.output.scene).toBe(initialScene);

    const edit = await applySceneTool(initialScene, 'insert_shots', { after: 1, shots: [{ caption: 'Mid' }] });
    expect(edit.ok && edit.output).toEqual({ ok: true, summary: expect.stringMatching(/as shot 2/), shotCount: 3, issues: [] });
    expect(JSON.stringify(edit.ok && edit.output)).not.toContain('First shot');

    const preview = await applySceneTool(initialScene, 'preview_scene', {});
    expect(preview.ok && preview.output.review).not.toHaveProperty('markdown');
  });

  it('runs batch_scene as one all-or-nothing tool', async () => {
    const res = await applySceneTool(initialScene, 'batch_scene', {
      steps: [
        { tool: 'get_scene', params: { view: 'outline' } },
        { tool: 'update_shot', params: { shot: 2, set: { hold: '$1.output.outline.shots[0].hold' } } },
        { tool: 'delete_shots', params: { shots: [1] } },
      ],
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.scene.shots).toEqual([{ caption: 'Second shot', hold: 500 }]);
      expect(res.output.steps).toHaveLength(3);
    }

    const failed = await applySceneTool(initialScene, 'batch_scene', {
      steps: [
        { tool: 'delete_shots', params: { shots: [1] } },
        { tool: 'update_shot', params: { shot: 1, set: { hold: '$1.nope' } } },
      ],
    });
    expect(failed.ok).toBe(false);
    if (!failed.ok) {
      expect(failed.failedStep).toBe(2);
      expect(failed.error).toMatch(/does not resolve.*No steps were applied/);
    }

    const nested = await applySceneTool(initialScene, 'batch_scene', { steps: [{ tool: 'batch_scene', params: { steps: [] } }] });
    expect(!nested.ok && nested.error).toMatch(/cannot be nested/);
  });
});


describe('camera moves through the scene tools', () => {
  const cards: Scene = {
    name: 'cards',
    shots: [
      { camera: { frame: ['a'] }, hold: 300, run: [{ type: 'element', element: { id: 'a', type: 'rectangle', x: 100, y: 100, width: 300, height: 200 } }, { type: 'element', element: { id: 'b', type: 'rectangle', x: 1200, y: 600, width: 300, height: 200 } }] },
      { camera: { frame: ['b'] }, hold: 300 },
    ],
  };
  const issuesAfter = async (camera: Record<string, unknown>) => {
    const res = await applySceneTool(cards, 'update_shot', { shot: 2, set: { camera: { frame: ['b'], ...camera } } });
    expect(res.ok).toBe(true);
    return res.ok ? res.issues.map((i) => i.message) : [];
  };

  it('lists the moves for camera "in" and "during", with their controls', async () => {
    const all = await applySceneTool(cards, 'find_camera_moves', {});
    expect(all.output.total).toBe(7);
    const hold = await applySceneTool(cards, 'find_camera_moves', { role: 'hold' });
    expect((hold.output.moves as { id: string; field: string }[]).map((m) => [m.id, m.field])).toEqual([
      ['camera-ken-burns', 'during'],
      ['camera-crash-zoom', 'during'],
      ['camera-handheld', 'during'],
    ]);
    const whip = await applySceneTool(cards, 'find_camera_moves', { text: 'whip' });
    expect(whip.output.moves).toEqual([expect.objectContaining({ id: 'camera-whip-pan', ms: 600, controls: [expect.objectContaining({ name: 'motionBlur', min: 0, max: 3, default: 2 })], presets: ['Soft', 'Hard'] })]);
    const none = await applySceneTool(cards, 'find_camera_moves', { text: 'dolly' });
    expect(none.output.note).toMatch(/^No camera move matches; there are 7: camera-glide/);
    const bad = await applySceneTool(cards, 'find_camera_moves', { role: 'sideways' });
    expect(bad.ok).toBe(false);
  });

  it('takes a whip with values, and previews it at its length', async () => {
    expect(await issuesAfter({ in: { move: 'camera-whip-pan', ms: 400, values: { motionBlur: 3 } } })).toEqual([]);
    const res = await applySceneTool(cards, 'batch_scene', {
      steps: [
        { tool: 'update_shot', params: { shot: 2, set: { camera: { frame: ['b'], in: { move: 'camera-whip-pan', ms: 400 }, during: 'camera-ken-burns' } } } },
        { tool: 'preview_scene' },
      ],
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.issues).toEqual([]);
  });

  it('says what is wrong with a move and what to use instead', async () => {
    expect(await issuesAfter({ in: 'camera-dolly' })).toEqual(['There is no camera move "camera-dolly"; camera "in" takes one of "camera-glide", "camera-whip-pan", "camera-punch-zoom", "camera-cut".']);
    expect((await issuesAfter({ in: 'camera-ken-burns' }))[0]).toMatch(/while a shot holds, so it goes in camera "during", not "in"/);
    expect(await issuesAfter({ in: { move: 'camera-glide', values: { motionBlur: 7 } } })).toEqual(['"camera-glide": motionBlur takes a number from 0 to 3, not 7.']);
    expect(await issuesAfter({ in: { move: 'camera-glide', values: { blur: 1 } } })).toEqual(['"camera-glide" has no control "blur"; its controls are motionBlur.']);
    expect((await issuesAfter({ transition: 'zoom' }))[0]).toMatch(/replaced by camera moves from the catalog; write \{ "in": "camera-punch-zoom" \}/);
  });
});

describe('layers through the scene tools', () => {
  const board: Scene = {
    name: 'launch',
    shots: [
      { hold: 600, run: [{ type: 'element', element: { id: 'card', type: 'rectangle', x: 200, y: 200, width: 600, height: 340 } }] },
      { hold: 600 },
    ],
  };
  const issuesAfter = async (set: Record<string, unknown>, shot = 1) => {
    const res = await applySceneTool(board, 'update_shot', { shot, set });
    expect(res.ok).toBe(true);
    return res.ok ? res.issues.map((i) => i.message) : [];
  };

  it('finds effects for layers and transitions, with what they take, a page at a time', async () => {
    const pictures = await applySceneTool(board, 'find_layer_effects', { accepts: ['image'], text: 'duotone' });
    expect(pictures.ok).toBe(true);
    const found = pictures.output.effects as { id: string; goesIn: string; accepts: string[]; controls: { name: string }[]; presets: string[] }[];
    expect(found[0]).toMatchObject({ id: 'image-duotone', goesIn: 'layers', kind: 'shader' });
    expect(found[0]!.accepts).toContain('image');
    expect(found[0]!.controls.some((c) => c.name === 'uImage')).toBe(false);
    expect(found[0]!.presets).toContain('Spotify');

    const transitions = await applySceneTool(board, 'find_layer_effects', { transition: true, limit: 5 });
    expect(transitions.output.total).toBeGreaterThan(20);
    expect((transitions.output.effects as unknown[]).length).toBe(5);
    expect(transitions.output.more).toMatch(/more match; ask again with offset 5/);
    for (const e of transitions.output.effects as { goesIn: string; controls: { name: string }[] }[]) {
      expect(e.goesIn).toBe('transition');
      expect(e.controls.map((c) => c.name)).not.toContain('uProgress');
    }
    const page2 = await applySceneTool(board, 'find_layer_effects', { transition: true, limit: 5, offset: 5 });
    expect((page2.output.effects as { id: string }[])[0]!.id).not.toBe((transitions.output.effects as { id: string }[])[0]!.id);

    const vector = await applySceneTool(board, 'find_layer_effects', { kind: 'vector', text: 'lower third' });
    expect((vector.output.effects as { kind: string }[]).every((e) => e.kind === 'vector')).toBe(true);

    const codeDiffSearch = await applySceneTool(board, 'find_layer_effects', { kind: 'vector', text: 'code diff' });
    expect((codeDiffSearch.output.effects as { id: string }[]).map((e) => e.id)).toContain('code-diff');

    const codeBlockSearch = await applySceneTool(board, 'find_layer_effects', { kind: 'vector', text: 'code block' });
    expect((codeBlockSearch.output.effects as { id: string }[]).map((e) => e.id)).toContain('code-block');

    const none = await applySceneTool(board, 'find_layer_effects', { text: 'zzzz' });
    expect(none.output).toMatchObject({ total: 0, effects: [], note: expect.stringMatching(/No layer effect matches "zzzz"/) });
  });

  it('takes layers, a slot and a transition, and previews them', async () => {
    const res = await applySceneTool(board, 'batch_scene', {
      steps: [
        { tool: 'update_shot', params: { shot: 1, set: { layers: [{ id: 'bg', effect: 'aurora', until: { shots: 2 } }, { effect: 'image-duotone', preset: 'Spotify', subject: { slot: 'product' }, ids: ['card'] }] } } },
        { tool: 'update_shot', params: { shot: 2, set: { transition: { effect: 'transition-wipe', ms: 500 }, layers: [{ effect: 'lower-third', role: 'overlay', from: 200 }] } } },
        { tool: 'preview_scene' },
      ],
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.issues).toEqual([]);
      expect(res.scene.shots[1]!.transition).toEqual({ effect: 'transition-wipe', ms: 500 });
    }
  });

  it('draws an effect over a cut with "overlay", and says what is wrong with one', async () => {
    const sweep = { effect: 'comet-wand-sweep', ms: 1000, overlay: { atCut: 0.4, overscan: { left: 0.25 }, fadeOut: 0.25 } };
    const res = await applySceneTool(board, 'batch_scene', { steps: [{ tool: 'update_shot', params: { shot: 2, set: { transition: sweep } } }, { tool: 'preview_scene' }] });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.issues).toEqual([]);
      expect(res.scene.shots[1]!.transition).toEqual(sweep);
    }
    const found = await applySceneTool(board, 'find_layer_effects', { text: 'comet wand' });
    expect((found.output.effects as { id: string; overCut?: boolean }[]).find((e) => e.id === 'comet-wand-sweep')).toMatchObject({ overCut: true, goesIn: 'layers' });

    const issues = (set: Record<string, unknown>) => issuesAfter(set, 2);
    expect((await issues({ transition: { effect: 'transition-wipe', overlay: true } }))[0]).toMatch(/"transition-wipe" blends one shot into the next, so it cannot be drawn over the cut; leave out "overlay"/);
    expect((await issues({ transition: { effect: 'aurora', overlay: true } }))[0]).toMatch(/"aurora" fills the screen.*"comet-wand-sweep"/);
    expect((await issues({ transition: { effect: 'comet-wand-swep', overlay: true } }))[0]).toMatch(/no effect "comet-wand-swep".*Did you mean .*"comet-wand-sweep"/);
    expect((await issues({ transition: { effect: 'comet-wand-sweep', overlay: { atCut: 2, overscan: { side: 1 }, dip: -1, fade: 1 } } }))).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/"overlay" has no field "fade"; it takes "atCut", "overscan", "dip", "fadeOut"/),
        expect.stringMatching(/"atCut" is how far through the effect the cut falls, 0 to 1/),
        expect.stringMatching(/"overscan" has no edge "side"/),
        expect.stringMatching(/"dip" is ms/),
      ]),
    );
    expect((await issues({ transition: { effect: 'comet-wand-sweep', overlay: true, values: { uProgress: 0.5 } } }))[0]).toMatch(/sets "uProgress", which the player drives/);
    expect((await issues({ transition: { effect: 'shooting-star', overlay: true } })).join(' ')).toMatch(/"shooting-star" has no "uProgress" control, so it cannot be played across the cut/);
    // An overlay longer than the shots either side of its cut, or over a camera move.
    expect(await issues({ transition: { effect: 'comet-wand-sweep', ms: 2000, overlay: true } })).toEqual([expect.stringMatching(/starts 1000 ms before the cut, but shot 1 lasts only 600 ms/)]);
    expect(await issues({ camera: { frame: ['card'], in: 'camera-glide' }, transition: { effect: 'comet-wand-sweep', ms: 1000, overlay: true } })).toEqual([
      expect.stringMatching(/camera moves in \(camera-glide\) while the overlay "comet-wand-sweep" is still crossing, for 500 ms after the cut; let the camera cut here/),
    ]);
  });

  it('says what is wrong with a layer and what to use instead', async () => {
    expect((await issuesAfter({ layers: [{ effect: 'aurara' }] }))[0]).toMatch(/no catalog effect "aurara".*Did you mean "aurora".*find_layer_effects/);
    expect((await issuesAfter({ layers: [{ effect: 'transition-wipe' }] }))[0]).toMatch(/is a transition: .*"transition": \{ "effect": "transition-wipe" \}/);
    expect((await issuesAfter({ layers: [{ effect: 'aurora', subject: { image: 'a.png' } }] }))[0]).toMatch(/takes no subject.*find_layer_effects with \{ "accepts": \["image"\] \}/);
    expect((await issuesAfter({ layers: [{ effect: 'aurora', ids: ['crad'] }] }))[0]).toMatch(/placed over "crad".*the elements are "card"/);
    expect(await issuesAfter({ layers: [{ effect: 'image-duotone', preset: 'Spotfy', values: { uStrength: 'lots' } }] })).toEqual([
      expect.stringMatching(/"image-duotone" has no preset "Spotfy"; its presets are "Spotify"/),
      expect.stringMatching(/"image-duotone"/),
    ]);
    expect((await issuesAfter({ transition: { effect: 'transition-wipe' } }))[0]).toMatch(/first shot has nothing to come from/);
    expect((await issuesAfter({ transition: { effect: 'aurora' } }, 2))[0]).toMatch(/"aurora" is not a transition.*The transitions are/);
    expect((await issuesAfter({ effects: [{ type: 'glow', id: 'g', ids: ['card'] }] }))[0]).toMatch(/"effects" were replaced by "layers".*glow → \{ "effect": "glow-ring-pulse"/);
  });

  it('discovers, applies, and validates 3D perspective transitions (transition-cube-spin)', async () => {
    const found = await applySceneTool(board, 'find_layer_effects', { transition: true, text: 'cube' });
    expect(found.ok).toBe(true);
    if (found.ok) {
      expect((found.output.effects as { id: string }[]).some((r) => r.id === 'transition-cube-spin')).toBe(true);
    }

    const okRes = await applySceneTool(board, 'update_shot', {
      shot: 2,
      set: {
        transition: {
          effect: 'transition-cube-spin',
          ms: 600,
          preset: 'Card flip',
          values: { uPerspective: 0.7 },
        },
      },
    });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.issues).toEqual([]);
      expect(okRes.scene.shots[1]!.transition).toMatchObject({
        effect: 'transition-cube-spin',
        preset: 'Card flip',
        values: { uPerspective: 0.7 },
      });
    }

    const badMode = await issuesAfter({ transition: { effect: 'transition-cube-spin', values: { uMode: 9 } } }, 2);
    expect(badMode[0]).toMatch(/uMode/);

    const badType = await issuesAfter({ transition: { effect: 'transition-cube-spin', values: { uMode: 'cube' } } }, 2);
    expect(badType[0]).toMatch(/uMode/);

    const badPreset = await issuesAfter({ transition: { effect: 'transition-cube-spin', preset: 'Spinning top' } }, 2);
    expect(badPreset[0]).toMatch(/no preset "Spinning top"/);

    const badProgress = await issuesAfter({ transition: { effect: 'transition-cube-spin', values: { uProgress: 0.5 } } }, 2);
    expect(badProgress[0]).toMatch(/uProgress/);
  });

  it('discovers, authors and validates transition-push and transition-dip through scene tools', async () => {
    const pushSearch = await applySceneTool(board, 'find_layer_effects', { transition: true, text: 'push' });
    expect(pushSearch.ok).toBe(true);
    const pushEffects = pushSearch.output.effects as { id: string; goesIn: string; presets?: string[]; controls: { name: string }[] }[];
    const pushMeta = pushEffects.find((e) => e.id === 'transition-push');
    expect(pushMeta).toBeDefined();
    expect(pushMeta!.goesIn).toBe('transition');
    expect(pushMeta!.presets).toEqual(['Push left', 'Slide up', 'Barn doors', 'Split up/down']);
    expect(pushMeta!.controls.map((c) => c.name)).toContain('uMode');
    expect(pushMeta!.controls.map((c) => c.name)).not.toContain('uFrom');

    const dipSearch = await applySceneTool(board, 'find_layer_effects', { transition: true, text: 'dip' });
    expect(dipSearch.ok).toBe(true);
    const dipEffects = dipSearch.output.effects as { id: string; goesIn: string; presets?: string[]; controls: { name: string }[] }[];
    const dipMeta = dipEffects.find((e) => e.id === 'transition-dip');
    expect(dipMeta).toBeDefined();
    expect(dipMeta!.goesIn).toBe('transition');
    expect(dipMeta!.presets).toEqual(['Dip to black', 'Dip to white', 'Flash']);
    expect(dipMeta!.controls.map((c) => c.name)).toContain('uHold');

    // Author shots using transition-push and transition-dip and preview
    const authored = await applySceneTool(board, 'batch_scene', {
      steps: [
        {
          tool: 'update_shot',
          params: {
            shot: 2,
            set: { transition: { effect: 'transition-push', ms: 600, preset: 'Barn doors', values: { uGap: 0.02 } } },
          },
        },
        {
          tool: 'insert_shots',
          params: {
            after: 2,
            shots: [
              {
                caption: 'Shot 3',
                camera: { x: 0, y: 0, width: 1200, height: 800 },
                hold: 1200,
                transition: { effect: 'transition-dip', ms: 500, preset: 'Dip to white', values: { uHold: 0.15 } },
              },
            ],
          },
        },
        { tool: 'preview_scene' },
      ],
    });
    expect(authored.ok).toBe(true);
    if (authored.ok) {
      expect(authored.issues).toEqual([]);
      expect(authored.scene.shots[1]!.transition).toEqual({
        effect: 'transition-push',
        ms: 600,
        preset: 'Barn doors',
        values: { uGap: 0.02 },
      });
      expect(authored.scene.shots[2]!.transition).toEqual({
        effect: 'transition-dip',
        ms: 500,
        preset: 'Dip to white',
        values: { uHold: 0.15 },
      });
    }

    // Refusals and bad arguments
    expect((await issuesAfter({ layers: [{ effect: 'transition-push' }] }))[0]).toMatch(/is a transition: .*"transition": \{ "effect": "transition-push" \}/);
    expect((await issuesAfter({ transition: { effect: 'transition-dip' } }))[0]).toMatch(/first shot has nothing to come from/);
    expect((await issuesAfter({ transition: { effect: 'transition-push', preset: 'Barn door' } }, 2))[0]).toMatch(/has no preset "Barn door"; its presets are/);
    expect((await issuesAfter({ transition: { effect: 'transition-push', values: { uMode: 9 } } }, 2))[0]).toMatch(/uMode takes a number from 0 to 3, not 9/);
    expect((await issuesAfter({ transition: { effect: 'transition-dip', values: { uHold: 2 } } }, 2))[0]).toMatch(/uHold takes a number from 0 to 0\.8, not 2/);
    expect((await issuesAfter({ transition: { effect: 'transition-push', values: { uMod: 1 } } }, 2))[0]).toMatch(/Did you mean "uMode"/);

    // Schema-invalid tool input leaves scene untouched
    const badSchema = await applySceneTool(board, 'update_shot', { shot: 0, set: { hold: 500 } });
    expect(badSchema.ok).toBe(false);
  });

  it('takes replicate commands and path behaviors, and says what is wrong with them', async () => {
    expect(
      await issuesAfter({
        run: [{ type: 'replicate', element: { id: 'dot', type: 'ellipse', x: 100, y: 100, width: 20, height: 20 }, pattern: 'grid', count: 9, columns: 3 }],
        behaviors: [{ type: 'path', target: 'dot_4', waypoints: [{ point: [0, 0] }, { point: [400, 300] }], orient: true }],
      }),
    ).toEqual([]);
    const bad = await issuesAfter({ run: [{ type: 'replicate', element: { id: 'dot', x: 0, y: 0, width: 1, height: 1 }, pattern: 'hexagon', count: 9 }], behaviors: [{ type: 'path', target: 'dot', waypoints: [] }] });
    expect(bad).toContainEqual(expect.stringMatching(/pattern is one of "grid", "line", "circle", "spiral", not "hexagon"/));
    expect(bad).toContainEqual(expect.stringMatching(/"waypoints" are at least two/));
  });
});

describe('templates, as a model calls them', () => {
  const start: Scene = { name: 'draft', shots: [{ caption: 'Draft', hold: 500 }] };

  it('lists templates with a total, a limit and a way to page', async () => {
    const all = await applySceneTool(start, 'find_templates', {});
    expect(all.ok).toBe(true);
    expect(all.output.total).toBeGreaterThanOrEqual(4);
    const page = await applySceneTool(start, 'find_templates', { limit: 1 });
    expect(page.output.templates).toHaveLength(1);
    expect(page.output.more).toMatch(/more match; ask again with offset 1/);
    const product = await applySceneTool(start, 'find_templates', { text: 'product reveal' });
    expect((product.output.templates as any[]).map((t) => t.id)).toContain('product-reveal');
    expect((product.output.templates as any[])[0].slots).toContain('product (image)');
    const none = await applySceneTool(start, 'find_templates', { text: 'zzz' });
    expect(none.output.note).toMatch(/No template matches "zzz"; there are \d+: .*before-after/);
    expect(none.ok && none.scene).toBe(start);
  });

  it('describes a template\'s slots without dumping its placeholder pictures', async () => {
    const res = await applySceneTool(start, 'describe_template', { template: 'stat-countdown' });
    expect(res.ok).toBe(true);
    const slots = res.output.slots as any[];
    expect(slots.find((s) => s.name === 'value')).toMatchObject({ type: 'number', min: 0, max: 100000, default: 12500 });
    expect(res.output.shots).toHaveLength(3);
    const tour = await applySceneTool(start, 'describe_template', { template: 'title-into-tour' });
    expect(tour.output.slots as any[]).toContainEqual(expect.objectContaining({ name: 'screen1', type: 'image', hasDefault: true }));
    expect(JSON.stringify(tour.output)).not.toContain('<svg xmlns');
  });

  it('fills a template into the working scene', async () => {
    const res = await applySceneTool(start, 'use_template', { template: 'product-reveal', values: { productName: 'Orbit Mug', accent: '#2266FF', holdMs: 1800, product: { slot: 'hero' } }, name: 'orbit-launch' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.scene.name).toBe('orbit-launch');
    expect(res.scene.shots[0]!.hold).toBe(1800);
    expect(res.issues).toEqual([]);
    expect(res.output.summary).toMatch(/Started the scene "orbit-launch" from the template "product-reveal" with 3 shots, filling productName, accent, holdMs, product; tagline, price took their defaults\./);
    expect(res.output.openSlots).toEqual(['hero']);
    expect(JSON.stringify(res.output)).not.toContain('"shots":[');
  });

  it('refuses bad arguments and leaves the scene alone', async () => {
    const refusals = [
      [{ template: 'product-reveel' }, /There is no template "product-reveel"; the templates are product-reveal, before-after/],
      [{ template: 'product-reveal', values: { colour: '#000000' } }, /There is no slot "colour"; "product-reveal" has product \(image\), productName \(text\)/],
      [{ template: 'product-reveal', values: { accent: 'blue' } }, /Slot "accent" takes a colour like "#FF5A36", not the words "blue"\. Nothing was changed\./],
      [{ template: 'product-reveal', values: { holdMs: 100 } }, /Slot "holdMs" takes a whole number from 1200 to 6000; 100 is out of range/],
      [{ template: 'product-reveal', values: { product: 42 } }, /Slot "product" takes a picture: a URL, a data: URL or <svg> markup \(or \{ "slot": "product" \} to leave it for the host\), not the number 42/],
      [{ template: 'product-reveal', name: 'Big Launch' }, /lowercase words and dashes/],
      [{ template: 'product-reveal', valuez: {} }, /arguments\.valuez is not a parameter; expected "template", "values", "name"/],
      [{ values: {} }, /arguments\.template is required/],
      [{ template: 'product-reveal', values: 'headline=Hi' }, /arguments\.values must be an object/],
    ] as const;
    for (const [input, message] of refusals) {
      const res = await applySceneTool(start, 'use_template', input as any);
      expect(res.ok, JSON.stringify(input)).toBe(false);
      expect(res.output.error).toMatch(message);
    }
    expect((await applySceneTool(start, 'describe_template', { template: 'nope' })).output.error).toMatch(/the templates are/);
    expect((await applySceneTool(start, 'find_templates', { limit: 0 })).output.error).toMatch(/limit must be at least 1/);
  });

  it('works inside batch_scene, editing the filled scene', async () => {
    const res = await applySceneTool(start, 'batch_scene', {
      steps: [
        { tool: 'use_template', params: { template: 'before-after', values: { headline: 'Kitchen makeover' } } },
        { tool: 'update_shot', params: { shot: 1, set: { caption: 'Day one' } } },
      ],
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.scene.shots[2]!.title).toBe('Kitchen makeover');
    expect(res.scene.shots[0]!.caption).toBe('Day one');
  });
});

describe('export_scene, as a model calls it', () => {
  const scene: Scene = {
    name: 'promo',
    shots: [
      { title: 'Launch day', hold: 1000 },
      { hold: 1500, layers: [{ id: 'head', effect: 'caption-word-bounce', subject: { slot: 'headline' } }, { id: 'sky', effect: 'aurora' }] },
    ],
  };

  it('exports a text template, giving the model a summary and the host the file', async () => {
    const res = await applySceneTool(scene, 'export_scene', { format: 'text-template', frameRate: 25 });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.scene).toBe(scene);
    expect(res.export?.template?.frameRate).toBe(25);
    expect(JSON.parse(res.export!.content).format).toBe('flair-text-template');
    expect(res.output).toEqual({
      ok: true,
      format: 'text-template',
      extension: 'json',
      characters: res.export!.content.length,
      summary: 'Exported a text template: 2 text layers and 2 editable fields, 2.5 s at 25 fps.',
      fields: [
        { id: 'shot1.title', label: 'Title', default: 'Launch day', texts: 1 },
        { id: 'headline', label: 'Text', default: 'Words that bounce into place', texts: 1 },
      ],
      fieldCount: 2,
      notes: [expect.stringMatching(/^Layer "head" \(caption-word-bounce\) is editable text/), expect.stringMatching(/^Layer "sky" \(aurora\) is left out of the text template/)],
    });
    // The file stays with the host.
    expect(JSON.stringify(res.output)).not.toContain('"layers"');
  });

  it('exports the other formats, with their notes', async () => {
    const edl = await applySceneTool(scene, 'export_scene', { format: 'edl', reel: 'B2' });
    expect(edl.ok && edl.export?.content).toContain('B2');
    expect(edl.ok && edl.output.summary).toMatch(/^Exported the scene to edl/);
    for (const format of ['lottie', 'motn', 'fcp7']) expect((await applySceneTool(scene, 'export_scene', { format })).ok).toBe(true);
  });

  it('refuses bad arguments, saying what to give', async () => {
    const missing = await applySceneTool(scene, 'export_scene', {});
    expect(missing.ok).toBe(false);
    expect(missing.output.error).toMatch(/Invalid arguments for export_scene/);
    expect(missing.output.error).toMatch(/format/);
    const unknown = await applySceneTool(scene, 'export_scene', { format: 'gif' });
    expect(unknown.ok).toBe(false);
    expect(unknown.output.error).toMatch(/text-template/);
    const fps = await applySceneTool(scene, 'export_scene', { format: 'lottie', frameRate: 0 });
    expect(fps.ok).toBe(false);
    expect(fps.output.error).toMatch(/frameRate/);
    const reel = await applySceneTool(scene, 'export_scene', { format: 'lottie', reel: 'A' });
    expect(reel.ok).toBe(false);
    expect(reel.output.error).toBe('"reel" is only for the "edl" format, not "lottie"; leave it out.');
  });
});

describe('render_scene', () => {
  const scene: Scene = {
    name: 'launch',
    stage: { width: 1280, height: 720 },
    shots: [
      {
        title: 'Intro',
        hold: 1500,
        layers: [{ id: 'bg', effect: 'aurora', role: 'background' }],
      },
      {
        hold: 1500,
        layers: [{ id: 'hero', subject: { slot: 'product' }, rect: { x: 100, y: 100, width: 400, height: 400 } }],
      },
    ],
  };

  it('returns a validated render plan for mp4, webm+alpha, png+times, and shutterAngle', async () => {
    const mp4 = await applySceneTool(scene, 'render_scene', { format: 'mp4', fps: 24, start: 0.5, duration: 2, words: false });
    expect(mp4.ok).toBe(true);
    if (!mp4.ok) return;
    expect(mp4.scene).toEqual(scene);
    expect(mp4.render).toMatchObject({
      format: 'mp4',
      width: 1280,
      height: 720,
      fps: 24,
      frames: 48,
      start: 0.5,
      duration: 2,
      alpha: false,
      words: false,
      openSlots: ['product'],
    });
    expect(mp4.render?.cliCommand).toContain('flair scene render launch.scene.json -o launch.mp4');
    expect(mp4.render?.cliCommand).toContain('--subject product=<path>');

    const webm = await applySceneTool(scene, 'render_scene', { format: 'webm', alpha: true, shutterAngle: 180, shutterSamples: 4 });
    expect(webm.ok).toBe(true);
    if (!webm.ok) return;
    expect(webm.render?.alpha).toBe(true);
    expect(webm.render?.shutter).toEqual({ angle: 180, samples: 4 });
    // Non-fatal alpha warning for full-frame opaque shader background
    expect(webm.issues.some((i) => /full-frame opaque shader/.test(i.message))).toBe(true);

    const png = await applySceneTool(scene, 'render_scene', { format: 'png', times: [0.25, 1.75] });
    expect(png.ok).toBe(true);
    if (!png.ok) return;
    expect(png.render?.frames).toBe(2);
    expect(png.render?.times).toEqual([0.25, 1.75]);
  });

  it('refuses invalid render arguments and leaves scene untouched', async () => {
    const mp4Alpha = await applySceneTool(scene, 'render_scene', { format: 'mp4', alpha: true });
    expect(mp4Alpha.ok).toBe(false);
    expect(mp4Alpha.output.error).toMatch(/MP4 \(H\.264\) cannot hold alpha/);

    const badFps = await applySceneTool(scene, 'render_scene', { format: 'webm', fps: 0 });
    expect(badFps.ok).toBe(false);

    const badShutter = await applySceneTool(scene, 'render_scene', { format: 'webm', shutterAngle: 450 });
    expect(badShutter.ok).toBe(false);

    const badStart = await applySceneTool(scene, 'render_scene', { format: 'webm', start: 99 });
    expect(badStart.ok).toBe(false);
    expect(badStart.output.error).toMatch(/start must be between 0/);

    const badTimes = await applySceneTool(scene, 'render_scene', { format: 'png', times: [99] });
    expect(badTimes.ok).toBe(false);
    expect(badTimes.output.error).toMatch(/outside the scene/);

    const both = await applySceneTool(scene, 'render_scene', { format: 'png', times: [0.5], start: 0.1 });
    expect(both.ok).toBe(false);
    expect(both.output.error).toMatch(/times cannot be combined/);

    const extra = await applySceneTool(scene, 'render_scene', { format: 'mp4', bogus: 1 });
    expect(extra.ok).toBe(false);
  });
});

describe('retiming a layer\'s video through the scene tools', () => {
  const clip: Scene = {
    name: 'surf',
    shots: [{ hold: 2000, layers: [{ id: 'wave', subject: { video: 'https://example.com/surf.mp4' } }, { id: 'sky', effect: 'aurora' }] }, { hold: 800 }],
  };

  it('finds the timing effects, with their controls and presets', async () => {
    const res = await applySceneTool(clip, 'find_layer_effects', { kind: 'timing', limit: 20 });
    expect(res.ok).toBe(true);
    const found = res.output.effects as { id: string; goesIn: string; accepts: string[]; controls: { name: string }[]; presets: string[] }[];
    expect(res.output.total).toBe(10);
    expect(found.map((e) => e.id)).toContain('long-exposure');
    for (const e of found) expect(e).toMatchObject({ goesIn: 'timing', accepts: ['video'] });
    const speed = found.find((e) => e.id === 'retime-speed')!;
    expect(speed.controls.map((c) => c.name)).toEqual(['speed', 'smooth']);
    expect(speed.presets).toContain('Slow motion');

    const search = await applySceneTool(clip, 'find_layer_effects', { text: 'slow motion', accepts: ['video'] });
    expect((search.output.effects as { id: string; goesIn: string }[]).find((e) => e.id === 'retime-speed')?.goesIn).toBe('timing');
    const layersOnly = await applySceneTool(clip, 'find_layer_effects', { transition: false, text: 'retime' });
    expect(layersOnly.output.total).toBe(0);
  });

  it('retimes a layer by place or id, says what it set, and removes it again', async () => {
    const slow = await applySceneTool(clip, 'retime_layer', { shot: 1, layer: 1, timing: { effect: 'retime-speed', preset: 'Slow motion' } });
    expect(slow.ok).toBe(true);
    if (!slow.ok) return;
    expect(slow.scene.shots[0]!.layers![0]).toEqual({ id: 'wave', subject: { video: 'https://example.com/surf.mp4' }, timing: { effect: 'retime-speed', preset: 'Slow motion' } });
    expect(slow.issues).toEqual([]);
    expect(slow.output).toMatchObject({ ok: true, summary: expect.stringMatching(/Layer "wave" in shot 1 now plays its video through "retime-speed"/), timing: { effect: 'retime-speed', values: { speed: 0.25, smooth: true } } });
    expect(JSON.stringify(slow.output)).not.toContain('surf.mp4');

    const exposure = await applySceneTool(slow.scene, 'retime_layer', { shot: 1, layer: 'wave', timing: 'long-exposure' });
    expect(exposure.ok && exposure.scene.shots[0]!.layers![0]!.timing).toBe('long-exposure');
    const outline = await applySceneTool(exposure.ok ? exposure.scene : clip, 'get_scene', { view: 'outline' });
    expect((outline.output.outline as { shots: { layers?: { layer: string; timing?: string }[] }[] }).shots[0]!.layers![0]).toMatchObject({ layer: 'wave', timing: 'long-exposure' });

    const removed = await applySceneTool(exposure.ok ? exposure.scene : clip, 'retime_layer', { shot: 1, layer: 'wave', timing: null });
    expect(removed.ok && removed.scene.shots[0]!.layers![0]).toEqual({ id: 'wave', subject: { video: 'https://example.com/surf.mp4' } });
    expect(removed.output.summary).toMatch(/Removed the timing from layer "wave"/);
  });

  it('refuses what cannot be retimed, saying what to give, and leaves the scene alone', async () => {
    const refused = async (input: Record<string, unknown>) => {
      const res = await applySceneTool(clip, 'retime_layer', input);
      expect(res.ok).toBe(false);
      return res.ok ? '' : res.error;
    };
    expect(await refused({ shot: 1, layer: 1 })).toMatch(/arguments\.timing is required/);
    expect(await refused({ shot: 1, layer: 1, timing: 5 })).toMatch(/arguments\.timing must be a string or an object or null/);
    expect(await refused({ shot: 3, layer: 1, timing: 'retime-speed' })).toMatch(/There is no shot 3; the scene has 2 shots \(1 to 2\)/);
    expect(await refused({ shot: 2, layer: 1, timing: 'retime-speed' })).toMatch(/Shot 2 has no layers to retime; add one with update_shot/);
    expect(await refused({ shot: 1, layer: 4, timing: 'retime-speed' })).toMatch(/There is no layer 4 in shot 1; it has 2 \(1 to 2\): "wave", "sky"/);
    expect(await refused({ shot: 1, layer: 'waves', timing: 'retime-speed' })).toMatch(/Shot 1 has no layer "waves"; its layers are "wave", "sky"/);
    expect(await refused({ shot: 1, layer: 'wave', timing: 'retime-sped' })).toMatch(/There is no timing effect "retime-sped".*Did you mean "retime-speed".*The timing effects are/);
    expect(await refused({ shot: 1, layer: 'wave', timing: 'aurora' })).toMatch(/"aurora", which is not a timing effect: it draws a picture, so it goes in the layer's "effect"/);
    expect(await refused({ shot: 1, layer: 'wave', timing: 'camera-whip-pan' })).toMatch(/a camera move: it goes in the shot's camera "in" or "during"/);
    expect(await refused({ shot: 1, layer: 'wave', timing: { effect: 'retime-speed', values: { speed: 50 } } })).toMatch(/"retime-speed".*speed.*Nothing was changed/);
    expect(await refused({ shot: 1, layer: 'wave', timing: { effect: 'retime-speed', values: { sped: 2 } } })).toMatch(/"retime-speed" has no control "sped"; its controls are speed, smooth/);
    expect(await refused({ shot: 1, layer: 'wave', timing: { effect: 'retime-speed', preset: 'Slowmo' } })).toMatch(/"retime-speed" has no preset "Slowmo"; its presets are "Slow motion"/);
    expect(await refused({ shot: 1, layer: 'wave', timing: { effect: 'retime-speed', speed: 2 } })).toMatch(/"timing" has no field "speed"; it takes "effect", "preset", "values"/);
    expect(await refused({ shot: 1, layer: 'sky', timing: 'retime-speed' })).toMatch(/retimes a video, but no subject; give it \{ "subject": \{ "video": url \} \}/);
    expect(await refused({ shot: 1, layer: 'wave', timing: null })).toMatch(/has no timing to remove; nothing was changed/);
  });

  it('checks a timing written straight into the layers, as update_shot does', async () => {
    const issues = async (layer: Record<string, unknown>) => {
      const res = await applySceneTool(clip, 'update_shot', { shot: 1, set: { layers: [layer] } });
      return res.ok ? res.issues.map((i) => i.message) : [res.error];
    };
    expect(await issues({ subject: { video: 'a.mp4' }, timing: 'retime-boomerang' })).toEqual([]);
    expect(await issues({ effect: 'image-duotone', subject: { video: 'a.mp4' }, timing: { effect: 'frame-echo', values: { echoes: 3 } } })).toEqual([]);
    expect(await issues({ subject: { slot: 'clip' }, timing: 'retime-freeze' })).toEqual([]);
    expect((await issues({ subject: { image: 'a.png' }, timing: 'retime-speed' }))[0]).toMatch(/its subject is an image, with only the one frame; give it \{ "video": url \} or leave "timing" out/);
    expect((await issues({ effect: 'long-exposure', subject: { video: 'a.mp4' } }))[0]).toMatch(/"long-exposure", a timing effect.*goes in the layer's "timing": "long-exposure"/);
    expect((await issues({ subject: { video: 'a.mp4' }, timing: { effect: 'retime-step', values: { rate: 100 } } }))[0]).toMatch(/"timing": "retime-step"/);
  });

  it('plays clips of a video at their own speeds with retime-clips, and refuses a list it cannot read', async () => {
    const clips = await applySceneTool(clip, 'retime_layer', { shot: 1, layer: 'wave', timing: { effect: 'retime-clips', values: { clips: '0-2.4@2, 2.4-8' } } });
    expect(clips.ok).toBe(true);
    if (clips.ok) expect(clips.output.timing).toEqual({ effect: 'retime-clips', values: { clips: '0-2.4@2, 2.4-8', smooth: true } });
    const bad = await applySceneTool(clip, 'retime_layer', { shot: 1, layer: 'wave', timing: { effect: 'retime-clips', values: { clips: '0-2@fast' } } });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toMatch(/Clip 1 \("0-2@fast"\) is not "from-to" or "from-to@rate".*Nothing was changed/);
  });

  it('previews a retimed scene', async () => {
    const res = await applySceneTool(clip, 'batch_scene', {
      steps: [{ tool: 'retime_layer', params: { shot: 1, layer: 'wave', timing: { effect: 'retime-ramp', preset: 'Sports replay' } } }, { tool: 'preview_scene' }],
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.issues).toEqual([]);
  });
});

describe('montage layers: set_layer_items', () => {
  const LOGO = '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>';
  const shots = (n: number) => Array.from({ length: n }, (_, i) => ({ image: `https://example.com/shot-${i + 1}.png` }));
  const scene: Scene = {
    name: 'tour',
    shots: [{ hold: 2000, layers: [{ id: 'grid', effect: 'bento-montage' }, { id: 'sky', effect: 'aurora' }, { id: 'logos', effect: 'logo-wall' }] }, { hold: 800 }],
  };

  it('finds montages, with how many items each takes and shows', async () => {
    const res = await applySceneTool(scene, 'find_layer_effects', { accepts: ['items'], limit: 50 });
    const found = res.output.effects as { id: string; accepts: string[]; items: { min: number; max: number; shows?: number; drawsAll?: boolean }; controls: { name: string }[] }[];
    expect(found.map((e) => e.id)).toEqual(expect.arrayContaining(['device-showcase', 'bento-montage', 'logo-wall']));
    expect(found.find((e) => e.id === 'bento-montage')).toMatchObject({ accepts: expect.arrayContaining(['items']), items: { min: 1, max: 24, shows: 6 } });
    const wall = found.find((e) => e.id === 'logo-wall')!;
    expect(wall.items).toEqual({ min: 1, max: 24, drawsAll: true });
    expect(wall.controls.map((c) => c.name)).not.toContain('items');
  });

  it('gives a layer its items, says how many show, and plans them into the layer', async () => {
    const res = await applySceneTool(scene, 'set_layer_items', { shot: 1, layer: 'grid', items: [{ image: 'https://example.com/a.png', label: 'Search' }, ...shots(7)] });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.issues).toEqual([]);
    expect(res.scene.shots[0]!.layers![0]!.items).toHaveLength(8);
    expect(res.output).toMatchObject({ shown: 6, of: 8, summary: expect.stringMatching(/8 items and shows the first 6; a scene does not rotate the rest in/) });
    expect(JSON.stringify(res.output)).not.toContain('example.com');
    const outline = await applySceneTool(res.scene, 'get_scene', { view: 'outline' });
    expect((outline.output.outline as { shots: { layers?: { layer: string; items?: number }[] }[] }).shots[0]!.layers![0]).toMatchObject({ layer: 'grid', items: 8 });

    const { scenePlan } = await import('../scene/plan.js');
    const plan = await scenePlan(res.scene);
    const grid = plan.layers.find((l) => l.key === 'grid')!;
    expect(grid.draw).toMatchObject({ kind: 'shader', values: { uItem0: 'https://example.com/a.png', uItem5: 'https://example.com/shot-5.png', uCount: 6 } });
    expect(plan.notes.join(' ')).toMatch(/"grid" shows the first 6 of its 8 items/);
  });

  it('draws every item of a vector montage, so its picture follows the count', async () => {
    const res = await applySceneTool(scene, 'set_layer_items', { shot: 1, layer: 3, items: [{ svg: LOGO, label: 'Acme' }, { svg: LOGO }, { image: 'data:image/png;base64,AA' }] });
    expect(res.ok && res.output).toMatchObject({ shown: 3, of: 3 });
    if (!res.ok) return;
    const { scenePlan } = await import('../scene/plan.js');
    const plan = await scenePlan(res.scene);
    const logos = plan.layers.find((l) => l.key === 'logos')!;
    expect(logos.draw.kind).toBe('vector');
    if (logos.draw.kind === 'vector') expect(logos.draw.motion.svg.match(/<rect id="logoWallCard\d+"/g)).toHaveLength(3);

    const removed = await applySceneTool(res.scene, 'set_layer_items', { shot: 1, layer: 'logos', items: null });
    expect(removed.ok && removed.scene.shots[0]!.layers![2]).toEqual({ id: 'logos', effect: 'logo-wall' });
  });

  it('refuses what a montage cannot take, saying what to give, and leaves the scene alone', async () => {
    const refused = async (input: Record<string, unknown>) => {
      const res = await applySceneTool(scene, 'set_layer_items', input);
      expect(res.ok).toBe(false);
      return res.ok ? '' : res.error;
    };
    expect(await refused({ shot: 1, layer: 'grid' })).toMatch(/arguments\.items is required/);
    expect(await refused({ shot: 3, layer: 1, items: shots(2) })).toMatch(/There is no shot 3; the scene has 2 shots \(1 to 2\)/);
    expect(await refused({ shot: 2, layer: 1, items: shots(2) })).toMatch(/Shot 2 has no layers to give media to; add a montage with update_shot/);
    expect(await refused({ shot: 1, layer: 'sky', items: shots(2) })).toMatch(/"aurora", which is not a montage.*montages are .*device-showcase/);
    expect(await refused({ shot: 1, layer: 'grid', items: shots(25) })).toMatch(/"bento-montage" takes 1 to 24 items; 25 were given\. Nothing was changed/);
    expect(await refused({ shot: 1, layer: 'grid', items: [{ image: 'a.png', device: 'fridge' }] })).toMatch(/arguments\.items\[0\]\.device must be one of/);
    expect(await refused({ shot: 1, layer: 'grid', items: [{ label: 'nothing' }] })).toMatch(/Item 1 needs one picture.*not neither/);
    expect(await refused({ shot: 1, layer: 'logos', items: [{ image: 'https://example.com/logo.png' }] })).toMatch(/vector montage, drawn inside an SVG/);
    expect(await refused({ shot: 1, layer: 'grid', items: null })).toMatch(/has no items to remove/);
  });

  it('checks items written straight into a scene', async () => {
    const written = async (layer: Record<string, unknown>) => {
      const res = await applySceneTool(scene, 'write_scene', { scene: { ...scene, shots: [{ hold: 1000, layers: [layer] }] } });
      return { issues: res.ok ? res.issues : [{ message: res.error }] };
    };
    const notMontage = await written({ effect: 'aurora', items: shots(2) });
    expect(notMontage.issues.map((i) => i.message).join(' ')).toMatch(/"aurora" is not a montage, so it takes no "items"/);
    const both = await written({ effect: 'bento-montage', items: shots(2), subject: { image: 'a.png' } });
    expect(both.issues.map((i) => i.message).join(' ')).toMatch(/both "subject" and "items"/);
    const tooMany = await written({ effect: 'before-after-series', items: shots(7) });
    expect(tooMany.issues.map((i) => i.message).join(' ')).toMatch(/"before-after-series" takes 2 to 6 items; 7 were given/);
    const fine = await written({ effect: 'device-showcase', items: [{ image: 'a.png', device: 'laptop' }, { image: 'b.png', device: 'phone' }] });
    expect(fine.issues).toEqual([]);
  });

  it('finds magic spell VFX via find_layer_effects and validates magic-portal as a shot transition', async () => {
    const portal = await applySceneTool(scene, 'find_layer_effects', { text: 'portal', transition: true });
    expect(portal.ok).toBe(true);
    if (portal.ok) {
      expect((portal.output.effects as { id: string }[]).map((e) => e.id)).toContain('magic-portal');
    }

    const teleport = await applySceneTool(scene, 'find_layer_effects', { text: 'teleport' });
    expect(teleport.ok).toBe(true);
    if (teleport.ok) {
      expect((teleport.output.effects as { id: string }[]).map((e) => e.id)).toContain('teleport');
    }

    const forceField = await applySceneTool(scene, 'find_layer_effects', { text: 'force field' });
    expect(forceField.ok).toBe(true);
    if (forceField.ok) {
      expect((forceField.output.effects as { id: string }[]).map((e) => e.id)).toContain('force-field');
    }

    const withTransition = await applySceneTool(scene, 'write_scene', {
      scene: {
        ...scene,
        shots: [
          { hold: 1000, layers: [{ effect: 'aurora' }] },
          { hold: 1000, transition: { effect: 'magic-portal', ms: 800 }, layers: [{ effect: 'nebula' }] },
        ],
      },
    });
    expect(withTransition.ok).toBe(true);
    if (withTransition.ok) expect(withTransition.issues).toEqual([]);
  });

  it('finds and attaches new scroll effects to a scene shot', async () => {
    const found = await applySceneTool(scene, 'find_layer_effects', { text: 'scroll', limit: 20 });
    expect(found.ok).toBe(true);
    if (found.ok) {
      const ids = (found.output.effects as { id: string }[]).map((e) => e.id);
      expect(ids).toEqual(expect.arrayContaining(['scroll-mask-expand', 'scroll-tilt', 'scroll-compare', 'scroll-text-highlight']));
    }

    const added = await applySceneTool(scene, 'update_shot', {
      shot: 1,
      set: {
        layers: [
          { effect: 'scroll-tilt', subject: { image: 'hero.png' }, values: { uTilt: 24, uDemo: true } },
          { effect: 'scroll-text-highlight', subject: { text: 'Hello scrolling world' } },
        ],
      },
    });
    expect(added.ok).toBe(true);
    if (added.ok) expect(added.issues).toEqual([]);

    const bad = await applySceneTool(scene, 'update_shot', {
      shot: 1,
      set: {
        layers: [
          { effect: 'scroll-compare', subject: [{ image: 'before.png' }, { image: 'after.png' }], values: { uDirection: 2 } },
          { effect: 'scroll-text-highlight', subject: { text: 'Hello scrolling world' }, values: { accentStyle: 3 } },
        ],
      },
    });
    expect(bad.ok).toBe(true);
    if (bad.ok) {
      const messages = bad.issues.map((i) => i.message);
      expect(messages).toContain('"scroll-compare": uDirection takes a number from 0 to 1, not 2.');
      expect(messages).toContain('"scroll-text-highlight": accentStyle takes a number from 0 to 2, not 3.');
    }
  });
});

describe('looks through the scene tools', () => {
  const street: Scene = {
    name: 'street',
    shots: [{ hold: 2000, layers: [{ id: 'clip', subject: { video: 'https://example.com/street.mp4' }, timing: 'retime-reverse', fade: 200 }, { id: 'sky', effect: 'aurora' }] }],
  };

  it('finds looks by words and tags, with their steps, a page at a time', async () => {
    const res = await applySceneTool(street, 'find_looks', { text: 'golden' });
    expect(res.ok).toBe(true);
    const looks = res.output.looks as { id: string; steps: string[] }[];
    expect(looks.map((l) => l.id)).toEqual(['golden-hour', 'golden-hour-pro-mist']);
    expect(looks[1]!.steps).toEqual(['colour-grade ("Golden hour")', 'beauty-soft-focus ("Pro-Mist")']);
    const mono = await applySceneTool(street, 'find_looks', { tags: ['mono'], limit: 2 });
    expect(mono.output.total).toBeGreaterThan(2);
    expect(mono.output.more).toMatch(/more match; ask again with offset 2/);
    const none = await applySceneTool(street, 'find_looks', { text: 'zebra' });
    expect(none.output.note).toMatch(/No look matches; there are \d+\. .*the tags are /);
    const bad = await applySceneTool(street, 'find_looks', { tags: ['purple'] });
    expect(bad.ok).toBe(false);
  });

  it('applies a look of several steps to a layer, keeping its subject, timing and place', async () => {
    const res = await applySceneTool(street, 'apply_look', { shot: 1, layer: 'clip', look: 'golden-hour-pro-mist' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.scene.shots[0]!.layers![0]).toEqual({
      id: 'clip',
      subject: { video: 'https://example.com/street.mp4' },
      timing: 'retime-reverse',
      fade: 200,
      effect: 'colour-grade',
      preset: 'Golden hour',
      then: [{ effect: 'beauty-soft-focus', preset: 'Pro-Mist' }],
    });
    expect(res.issues).toEqual([]);
    expect(res.output.summary).toMatch(/Layer "clip" in shot 1 is graded with "Golden hour, Pro-Mist": "colour-grade" \("Golden hour"\), then "beauty-soft-focus" \("Pro-Mist"\) in its "then"\./);
    expect(JSON.stringify(res.output)).not.toContain('street.mp4');

    // Another look replaces the whole thing, "then" included.
    const again = await applySceneTool(res.scene, 'apply_look', { shot: 1, layer: 1, look: 'tungsten-night' });
    expect(again.ok && again.scene.shots[0]!.layers![0]).toMatchObject({ effect: 'film-emulation', preset: 'Tungsten night' });
    expect(again.ok && again.scene.shots[0]!.layers![0]!.then).toBeUndefined();
    expect(again.output.summary).toMatch(/It replaces the effect the layer had\./);

    // The plan carries the filters, resolved, for any player.
    const { scenePlan } = await import('../scene/plan.js');
    const plan = await scenePlan(res.scene);
    const layer = plan.layers.find((l) => l.key === 'clip')!;
    expect(layer.draw).toMatchObject({ kind: 'shader', effect: 'colour-grade', subjectControl: 'uImage' });
    expect(layer.then).toHaveLength(1);
    expect(layer.then![0]).toMatchObject({ effect: 'beauty-soft-focus', input: 'uImage' });
    expect(layer.then![0]!.values.uImage).toBeUndefined();
    expect(layer.then![0]!.source).toContain('mainImage');
  });

  it('refuses what cannot take a look, saying what to give, and leaves the scene alone', async () => {
    const refused = async (input: Record<string, unknown>) => {
      const res = await applySceneTool(street, 'apply_look', input);
      expect(res.ok).toBe(false);
      return res.ok ? '' : res.error;
    };
    expect(await refused({ shot: 1, layer: 'clip' })).toMatch(/arguments\.look is required/);
    expect(await refused({ shot: 1, layer: 'clip', look: 'golden-hor' })).toMatch(/There is no look "golden-hor"\. Did you mean "golden-hour".*find_looks lists them\. Nothing was changed\./);
    expect(await refused({ shot: 2, layer: 1, look: 'noir' })).toMatch(/There is no shot 2; the scene has 1 shot \(1 to 1\)/);
    expect(await refused({ shot: 1, layer: 'clips', look: 'noir' })).toMatch(/Shot 1 has no layer "clips"; its layers are "clip", "sky"/);
    expect(await refused({ shot: 1, layer: 'sky', look: 'noir' })).toMatch(/has no subject, and a look grades a picture; give it one .* with update_shot first\. Nothing was changed\./);
  });

  it('checks a "then" written straight into the layers, as update_shot does', async () => {
    const issues = async (then: unknown) => {
      const res = await applySceneTool(street, 'update_shot', { shot: 1, set: { layers: [{ subject: { image: 'a.png' }, effect: 'colour-grade', then }] } });
      return res.ok ? res.issues.map((i) => i.message) : [res.error];
    };
    expect(await issues([{ effect: 'film-look' }, { effect: 'bloom', preset: 'Dreamy', values: { uThreshold: 0.6 } }])).toEqual([]);
    expect(await issues({ effect: 'film-look' })).toEqual([expect.stringMatching(/"then" is a list of picture filters run over what it draws/)]);
    expect(await issues([{ effect: 'film-lok' }])).toEqual([expect.stringMatching(/There is no catalog effect "film-lok".*Did you mean "film-look"/)]);
    expect(await issues([{ effect: 'aurora' }])).toEqual([expect.stringMatching(/"aurora" does not filter a picture, so it cannot go in layer 1's "then"/)]);
    expect(await issues([{ effect: 'transition-push' }])).toEqual([expect.stringMatching(/"transition-push" does not filter a picture/)]);
    expect(await issues([{ effect: 'bloom', strength: 2 }])).toEqual([expect.stringMatching(/filter 1 has no field "strength"; a filter has "effect", "preset" and "values"/)]);
    expect(await issues([{ effect: 'bloom', preset: 'Dreamier' }])).toEqual([expect.stringMatching(/"bloom" has no preset "Dreamier"; its presets are/)]);
    expect(await issues([{ effect: 'bloom', values: { uNope: 1 } }])).toEqual([expect.stringMatching(/"bloom" has no control "uNope"/)]);
    expect(await issues(Array.from({ length: 7 }, () => ({ effect: 'film-look' })))).toEqual([expect.stringMatching(/has 7 filters in "then"; it takes at most 6/)]);
  });
});

describe('write_demo_video', () => {
  const start: Scene = { name: 'blank', shots: [{ hold: 500 }] };
  const plan = {
    name: 'notes-preview',
    stage: { width: 1920, height: 1080, fps: 30 },
    theme: 'apple',
    recordings: { notes: { video: 'https://example.com/notes.mp4', marks: { p1: 2, 'p1-typed': 6, end: 12 }, pointSize: [1280, 800], framings: { table: [700, 400, 500, 300] } } },
    timeline: [
      { type: 'title', dur: 2.5, headline: 'Notes, fast.' },
      { type: 'footage', source: 'notes', clips: [{ from: 'p1', to: 'p1-typed', rate: 2 }, { from: 'p1-typed', to: 'end' }], camera: [{ at: 'p1+1', move: 'camera-glide', frame: 'table', ms: 800 }], captions: [{ at: 'p1-typed', dur: 2, text: 'It tidies up.' }] },
      { type: 'end', dur: 3, headline: 'Just write.' },
    ],
    poster: 'title+2',
  };

  it('replaces the scene with the compiled demo video, saying where each shot starts and where the poster is', async () => {
    const res = await applySceneTool(start, 'write_demo_video', { plan });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.scene.name).toBe('notes-preview');
    expect(res.issues).toEqual([]);
    expect(res.output).toMatchObject({
      ok: true,
      summary: expect.stringMatching(/^Wrote the demo video "notes-preview": 3 timeline shots, 13\.5 s at 30 fps, as \d+ shots\.$/),
      timeline: [
        { shot: 1, type: 'title', start: 0, seconds: 2.5 },
        { shot: 2, type: 'footage', start: 2.5, seconds: 8 },
        { shot: 3, type: 'end', start: 10.5, seconds: 3 },
      ],
      poster: { seconds: 2, timecode: '00:00:02:00' },
      issues: [],
    });
    expect(res.output.warnings).toBeUndefined();
    // The model gets a summary, not the scene.
    expect(res.output.scene).toBeUndefined();
  });

  it('warns, by timeline shot, when the poster is not still', async () => {
    const res = await applySceneTool(start, 'write_demo_video', { plan: { ...plan, poster: 2.5 } });
    expect(res.ok && res.output.warnings).toEqual([expect.stringMatching(/^Timeline shot 2: The poster \(2\.5 s\) falls while a cut is drawing/)]);
  });

  it('refuses a plan with errors, saying what to give, and leaves the scene alone', async () => {
    const refused = async (input: Record<string, unknown>) => {
      const res = await applySceneTool(start, 'write_demo_video', input);
      expect(res.ok).toBe(false);
      return res.ok ? '' : res.error;
    };
    expect(await refused({})).toMatch(/arguments\.plan is required/);
    expect(await refused({ plan: { ...plan, theme: 'glass' } })).toMatch(/There is no theme "glass"; the themes are "apple", "material" and "web".*Nothing was changed\.$/);
    const badMark = { ...plan, timeline: [{ type: 'footage', source: 'notes', clips: [{ from: 'p2', to: 'end' }] }] };
    expect(await refused({ plan: badMark })).toMatch(/^Timeline shot 1: Clip 1's "from": There is no mark "p2"; the marks are "p1", "p1-typed", "end"\. Nothing was changed\.$/);
    const badFraming = { ...plan, timeline: [{ type: 'footage', source: 'notes', clips: [{ from: 'p1', to: 'end' }], camera: [{ at: 'p1', move: 'camera-glide', frame: 'sidebar', ms: 500 }] }] };
    expect(await refused({ plan: badFraming })).toMatch(/no framing "sidebar" in "notes"; its framings are "table", or "stage"/);
  });
});

describe('multi-frame video effects', () => {
  const base: Scene = {
    name: 'video-fx',
    shots: [{ hold: 2000, layers: [{ id: 'clip', effect: 'video-trail', subject: { video: 'https://example.com/a.mp4' } }] }],
  };

  it('finds all six multi-frame video effects as video filters', async () => {
    const res = await applySceneTool(base, 'find_layer_effects', { text: 'timewarp', accepts: ['video'], limit: 20 });
    expect(res.ok).toBe(true);
    const ids = (res.output.effects as { id: string }[]).map((e) => e.id);
    expect(ids).toEqual(
      expect.arrayContaining(['video-trail', 'motion-trail', 'video-slit-scan', 'video-chrono-split', 'strobe-sequence', 'time-grid']),
    );
  });

  it('configures video-trail and time-grid on a layer and reports/refuses bad arguments', async () => {
    const ok = await applySceneTool(base, 'update_shot', {
      shot: 1,
      set: {
        layers: [{ id: 'clip', effect: 'time-grid', preset: '2×2 Quartet', values: { uDelay: 0.5 }, subject: { video: 'https://example.com/a.mp4' } }],
      },
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.issues).toEqual([]);

    const badCount = await applySceneTool(base, 'update_shot', {
      shot: 1,
      set: {
        layers: [{ id: 'clip', effect: 'time-grid', values: { uCols: 9 }, subject: { video: 'https://example.com/a.mp4' } }],
      },
    });
    expect(badCount.ok).toBe(true);
    if (badCount.ok) expect(JSON.stringify(badCount.issues)).toMatch(/uCols/i);

    const badPreset = await applySceneTool(base, 'update_shot', {
      shot: 1,
      set: {
        layers: [{ id: 'clip', effect: 'video-trail', preset: 'NoSuchPreset', subject: { video: 'https://example.com/a.mp4' } }],
      },
    });
    expect(badPreset.ok).toBe(true);
    if (badPreset.ok) expect(JSON.stringify(badPreset.issues)).toMatch(/NoSuchPreset/i);
  });
});
