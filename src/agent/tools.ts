import type { Scene, Shot } from '../scene/types.js';
import { validateScene, type SceneIssue } from '../scene/validate.js';
import { checkSceneLayers, timingIssues } from '../scene/layercheck.js';
import { layerKey, layerRole, layerTiming, layerWhat, isAsset, isSlot, type LayerTime, type LayerTiming, type SceneItem, type SceneLayer, type SubjectResolver } from '../scene/layers.js';
import { montageValues } from '../catalog/montage.js';
import { findLooks, getLook, lookLayer, LOOK_TAGS, LOOKS } from '../catalog/looks.js';
import { getTimingEffect, timingValues } from '../catalog/timing.js';
import { resolveSceneAssets, sceneAssets } from '../scene/assets.js';
import { simulateScene } from '../scene/player.js';
import type { Review } from '../scene/report.js';
import { applyRig, setRigWidget } from '../scene/rig.js';
import { cameraEffects, cameraMoveControls } from '../catalog/camera.js';
import { describeTemplateSlots, instantiateTemplate, templateSlotSummary, type SceneTemplate } from '../scene/template.js';
import { applySceneBatch } from './batch.js';
import { exportScene, type SceneExport } from '../export/scene-export.js';
import { checkShutter, type Shutter } from '../export/shutter.js';
import { sceneStage } from '../scene/cameratrack.js';
import { scenePlan, opaqueAlphaWarnings } from '../scene/plan.js';
import { sceneTimeline } from '../scene/timeline.js';
import { checkSchema } from './schema.js';
import { didYouMean } from '../motion/params.js';
import { demoVideoScene, type DemoVideo } from '../scene/demo.js';

export interface AgentToolDefinition {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

/** How a shot arranges layers, a transition, copies and paths, for the tools' descriptions. */
const SHOT_GUIDE =
  'A shot\'s "layers" are catalog effects ({"effect": id, "preset"?, "values"?}), custom shaders ({"source": GLSL with void mainImage, or an instanced sprite pass with mainVertex and mainSprite}) or bare pictures, each with an optional "subject" ({"image": url}, {"video": url}, {"svg": markup}, {"text": words}, {"slot": name} that the host fills when it plays or records, or {"asset": "provider:id"} for artwork from the host\'s asset library, when it has one), "items" for a montage effect in place of a subject (a list of {"image": url} or {"svg": markup}, each with an optional "device" and "label"; set_layer_items sets it), a "timing" that retimes a video subject ("retime-speed", or {"effect": "long-exposure", "preset"?, "values"?}; retime_layer sets it), "then", picture filters run over what it draws in order ([{"effect": "film-look"}, {"effect": "bloom", "preset": "Dreamy"}]; apply_look sets "effect" and "then" from a look that find_looks finds), a "role" ("background", "subject" or "overlay"), a place on the board ("rect" {x, y, width, height} or "ids" of elements; without either it fills the screen), "from"/"until" (ms after the shot starts, or {"shots": n}; by default it lasts until the next shot), "opacity" and "fade" (ms), and for a placed layer "radius" (rounded corners, stage pixels) and "shadow" ({"color"?, "blur"?, "x"?, "y"?}, a drop shadow under it). find_layer_effects finds effects and what they take. A shot\'s "transition" is a catalog transition from the last shot ({"effect": "transition-push", "ms"?, "preset"?, "values"?}, {"effect": "transition-dip", "preset": "Dip to black"}, {"effect": "transition-wipe"}, or "transition-cube-spin" for 3D perspective moves; find_layer_effects lists their presets); without a camera "in" the camera cuts and the transition does the move. With "overlay", a transparent shader that takes "uProgress" is drawn over the cut instead while the shots cut beneath it, taking no time of its own: {"effect": "comet-wand-sweep", "ms": 1600, "overlay": {"atCut": 0.42, "overscan": {"left": 0.25}, "fadeOut": 0.25}} ("atCut": how far through the effect the cut falls, default 0.5; "overscan": canvas drawn past each edge and cropped, so it enters and leaves off-screen; "dip": ms the layers stopping or starting on the cut fade over, default 300; "fadeOut": the share at its end it fades over). Let the camera cut under an overlay and move once it has passed; the issues after an edit say when an overlay runs past its shots or over a camera move. A run command {"type": "replicate", "element": {...}, "pattern": "grid"|"line"|"circle"|"spiral", "count"} draws copies <id>_0…, and a behavior {"type": "path", "target": id, "waypoints": [{"point": [x, y]}, ...], "orient"?} moves an element along a curve while the shot holds.';

export const FLAIR_AGENT_TOOLS: AgentToolDefinition[] = [
  {
    name: 'get_scene',
    description: 'Returns the current scene JSON, or with view "outline" a concise structural outline instead, and any static validation issues. Start here.',
    input_schema: {
      type: 'object',
      properties: {
        view: {
          type: 'string',
          enum: ['full', 'outline'],
          description:
            'When "outline", returns scene hierarchy, timing, and framing without dense commands or raw media sources.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'write_scene',
    description: 'Overwrites the entire scene with a new specification and validates it. Prefer update_shot, insert_shots and delete_shots for smaller changes, and use_template to start from a ready-made scene (find_templates lists them).',
    input_schema: {
      type: 'object',
      properties: {
        scene: {
          type: 'object',
          description:
            'Full Scene object with name, stage and shots. ' + SHOT_GUIDE + ' A shot camera frames a box {x, y, width, height} or elements {frame: [ids]}, and may add tilt, turn, roll (degrees, tilt/turn up to 75) and perspective (default 1.2); angles persist until changed. Its "in" is the camera move into the shot ("camera-glide" by default; "camera-whip-pan", "camera-punch-zoom", "camera-cut") and its "during" a move while the shot holds ("camera-ken-burns", "camera-crash-zoom", "camera-handheld"): an id, or {move, ms?, preset?, values?} like {"move": "camera-whip-pan", "values": {"motionBlur": 3}}. find_camera_moves lists the moves with their controls.',
        },
      },
      required: ['scene'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_shot',
    description: 'Updates fields of a specific shot (1-based index) without rewriting the whole scene.',
    input_schema: {
      type: 'object',
      properties: {
        shot: { type: 'integer', minimum: 1, description: '1-based index of the shot to update.' },
        set: {
          type: 'object',
          description: 'Fields to set or replace on this shot: caption, title, camera, hold (ms), run, layers, transition, behaviors. ' + SHOT_GUIDE,
        },
        remove: {
          type: 'array',
          items: { type: 'string' },
          description: 'Field names to delete from this shot.',
        },
      },
      required: ['shot'],
      additionalProperties: false,
    },
  },
  {
    name: 'insert_shots',
    description: 'Inserts one or more shots at a given position.',
    input_schema: {
      type: 'object',
      properties: {
        after: {
          type: 'integer',
          minimum: 0,
          description: '0 to insert at the beginning, or 1-based index of shot to insert after.',
        },
        shots: {
          type: 'array',
          items: { type: 'object' },
          description: 'Shot objects to insert (fields as for update_shot).',
        },
      },
      required: ['after', 'shots'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_shots',
    description: 'Deletes one or more shots by 1-based index.',
    input_schema: {
      type: 'object',
      properties: {
        shots: {
          type: 'array',
          items: { type: 'integer', minimum: 1 },
          description: '1-based shot numbers to delete.',
        },
      },
      required: ['shots'],
      additionalProperties: false,
    },
  },
  {
    name: 'find_layer_effects',
    description:
      'Searches the catalog for effects a shot can use as layers (shader and vector effects, including "magic" fantasy/sci-fi spell VFX like portals, force fields, teleports, disintegration, spell blasts, invisibility and power auras), as a layer\'s "timing" (timing effects, which retime a video subject: speed changes, ramps, clips at their own speeds, reverses, freezes, long exposures) or as its transition (everyday cuts like \`transition-push\` for push/slide/barn-door and \`transition-dip\` for dip-to-black/white/flash, plus \`transition-wipe\` and \`magic-portal\`), with where each goes ("goesIn"; "overCut": true marks a transparent shader that can also be drawn over a cut, as a transition with "overlay"), what it takes as a subject, its controls (name, type, range, default) and presets. Results are limited; "total" says how many match, and "offset" pages through them.',
    input_schema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Words to look for in the id, name, description, category and tags (all must match).' },
        accepts: { type: 'array', items: { type: 'string', enum: ['image', 'video', 'svg', 'text', 'items', 'instances'] }, description: 'Only effects that take all of these as a subject ("items": montages, which take a list of media; set_layer_items gives them one; "instances": instanced sprite effects taking per-item buffers).' },
        kind: { type: 'string', enum: ['shader', 'vector', 'timing'], description: 'Only shaders (WebGL), only vector (animated SVG) effects, or only timing effects (for a layer\'s "timing").' },
        transition: { type: 'boolean', description: 'true: only transitions (for a shot\'s "transition"); false: only effects for "layers".' },
        transparent: { type: 'boolean', description: 'true: only shaders that draw over what is under them (overlays).' },
        limit: { type: 'integer', minimum: 1, description: 'How many to return (default 10, at most 50).' },
        offset: { type: 'integer', minimum: 0, description: 'How many matches to skip, to page through them (default 0).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'retime_layer',
    description:
      'Retimes a layer\'s video with a timing effect, setting the layer\'s "timing" (or removing it with null): slow motion, a speed ramp, a reverse, a boomerang, a freeze frame, a stutter, step frames, frame echoes or a long exposure. The layer needs a {"video": url} subject (or a {"slot": name} the host fills with a video); any "effect" on the layer is applied to the retimed video. find_layer_effects with {"kind": "timing"} lists the timing effects with their controls and presets. A bad effect, preset or value is refused and the scene is left as it was.',
    input_schema: {
      type: 'object',
      properties: {
        shot: { type: 'integer', minimum: 1, description: '1-based index of the layer\'s shot.' },
        layer: { type: ['integer', 'string'], description: 'The layer: its 1-based place in the shot\'s "layers", or its id (get_scene with view "outline" lists them).' },
        timing: {
          type: ['string', 'object', 'null'],
          description: 'A timing effect\'s id ("retime-speed"), or {"effect": id, "preset"?: name, "values"?: {control: value}} like {"effect": "long-exposure", "values": {"exposure": 2}}; null removes the layer\'s timing.',
        },
      },
      required: ['shot', 'layer', 'timing'],
      additionalProperties: false,
    },
  },
  {
    name: 'set_layer_items',
    description:
      'Gives a montage layer (an effect find_layer_effects lists with "items", like "device-showcase", "bento-montage" or "logo-wall") its list of media, setting the layer\'s "items" (or removing them with null). Each item is {"image": url} (a URL or data: URL) or {"svg": markup}, with an optional "device" (phone, tablet, laptop, desktop, watch, browser) and "label". A shader montage shows its first few items (as many as it has slots; "shown" says how many); a vector montage draws every item, but takes only SVG markup and data:image/ URLs. A list out of the effect\'s range, a bad item or device, or a layer that is not a montage is refused and the scene is left as it was.',
    input_schema: {
      type: 'object',
      properties: {
        shot: { type: 'integer', minimum: 1, description: '1-based index of the layer\'s shot.' },
        layer: { type: ['integer', 'string'], description: 'The layer: its 1-based place in the shot\'s "layers", or its id (get_scene with view "outline" lists them).' },
        items: {
          type: ['array', 'null'],
          items: {
            type: 'object',
            properties: {
              image: { type: 'string', description: 'A picture: a URL or data: URL.' },
              svg: { type: 'string', description: 'SVG markup, instead of image.' },
              device: { type: 'string', enum: ['phone', 'tablet', 'laptop', 'desktop', 'watch', 'browser'] },
              label: { type: 'string' },
            },
            additionalProperties: false,
          },
          description: 'The media in order; null removes the layer\'s items.',
        },
      },
      required: ['shot', 'layer', 'items'],
      additionalProperties: false,
    },
  },
  {
    name: 'find_looks',
    description:
      'Searches the catalog of looks: finished colour grades for a picture or video (teal and orange, golden hour, film stocks, noir, bleach bypass, day for night…), some with a finish after the grade (diffusion, grain, an anamorphic lens). Each has an id, a name, what it does, tags and its steps (the effects that make it, in order). apply_look puts one on a layer. Results are limited; "total" says how many match, and "offset" pages through them.',
    input_schema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Words to look for in the id, name, description and tags (each must start a word in them).' },
        tags: { type: 'array', items: { type: 'string', enum: [...LOOK_TAGS] }, description: 'Only looks with all of these tags.' },
        limit: { type: 'integer', minimum: 1, description: 'How many to return (default 10, at most 50).' },
        offset: { type: 'integer', minimum: 0, description: 'How many matches to skip, to page through them (default 0).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'apply_look',
    description:
      'Grades a layer\'s picture or video with a look from find_looks: sets the layer\'s "effect" (with its "preset" and "values") to the look\'s first step and its "then" to the rest, filters run in order over the picture. The layer keeps its subject (an {"image"}, {"video"} or {"slot"}), timing and place; a layer with no subject is refused, since a look grades a picture. Tune a step afterwards with update_shot. An unknown look is refused with the nearest ids, and the scene is left as it was.',
    input_schema: {
      type: 'object',
      properties: {
        shot: { type: 'integer', minimum: 1, description: '1-based index of the layer\'s shot.' },
        layer: { type: ['integer', 'string'], description: 'The layer: its 1-based place in the shot\'s "layers", or its id (get_scene with view "outline" lists them).' },
        look: { type: 'string', description: 'The look\'s id, from find_looks (like "teal-and-orange" or "noir-on-film").' },
      },
      required: ['shot', 'layer', 'look'],
      additionalProperties: false,
    },
  },
  {
    name: 'find_camera_moves',
    description:
      'Lists the camera moves a shot can use: "transition" moves for its camera "in" (how the camera gets into the shot) and "hold" moves for its camera "during" (how it moves while the shot holds), each with its controls, defaults and presets.',
    input_schema: {
      type: 'object',
      properties: {
        role: { type: 'string', enum: ['transition', 'hold'], description: 'Only moves for camera "in" (transition) or camera "during" (hold).' },
        text: { type: 'string', description: 'Words to look for in the id, name, description and tags (all must match).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'find_templates',
    description:
      'Lists sequence templates: finished scenes (a product reveal, a before and after, a stat countdown, a title card into a feature tour…) with slots to fill (pictures, words, colours, numbers). Start a new scene from one with use_template. Results are limited; "total" says how many match, and "offset" pages through them.',
    input_schema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Words to look for in the id, name, description and tags (all must match).' },
        limit: { type: 'integer', minimum: 1, description: 'How many to return (default 10, at most 20).' },
        offset: { type: 'integer', minimum: 0, description: 'How many matches to skip, to page through them (default 0).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'describe_template',
    description:
      'Describes one template: each slot\'s name, type ("image", "video", "svg", "text", "color" or "number"), label, default and range or length, and an outline of its shots. Read it before use_template.',
    input_schema: {
      type: 'object',
      properties: { template: { type: 'string', description: 'The template\'s id, from find_templates.' } },
      required: ['template'],
      additionalProperties: false,
    },
  },
  {
    name: 'use_template',
    description:
      'Replaces the scene with a template filled with values, and validates it. Slots left out take their defaults (subject slots show a placeholder picture). Values: words for text, "#RRGGBB" for a colour, a number within the slot\'s range, and for an image, video or svg slot a URL, a data: URL or <svg> markup, or {"slot": name} to leave it for the host to fill at play time. A value that does not fit is refused and the scene is left as it was. Edit the result with update_shot and the other tools.',
    input_schema: {
      type: 'object',
      properties: {
        template: { type: 'string', description: 'The template\'s id, from find_templates.' },
        values: { type: 'object', description: 'Values by slot name, as describe_template lists them: {"headline": "Meet Nova", "accent": "#FF5A36", "product": "https://…/product.png"}.' },
        name: { type: 'string', description: 'The new scene\'s name, lowercase words and dashes (default the template\'s id).' },
      },
      required: ['template'],
      additionalProperties: false,
    },
  },
  {
    name: 'write_demo_video',
    description:
      'Replaces the scene with a demo video of an app, compiled from a short plan: a stage, a theme ("apple", "material", "web", or a DemoTheme of colours, fonts (CSS families, and font files as data: URLs so every renderer draws them), window corners and shadow, caption style and catalog effects), screen recordings with their marks and framings, and a timeline of splash, title, footage and end shots. Footage plays its clips at their own speeds on the app window, with camera keys and captions at marks; the theme\'s cut is drawn between shots, and camera moves wait for it. Refused, with nothing changed, when the plan has errors (an unknown mark, framing, recording or theme). Returns each timeline shot\'s start and length, the poster frame and its timecode, warnings by timeline shot (a poster that is not still, a move under a cut), and the scene\'s issues. Edit the result with the other tools, or change the plan and write it again.',
    input_schema: {
      type: 'object',
      properties: {
        plan: {
          type: 'object',
          description:
            'The DemoVideo: {"name": "notes-preview", "stage": {"width": 1920, "height": 1080, "fps": 30}, "theme": "apple", "recordings": {"notes": {"video": url, "marks": {"p1": 2.0, "p1-typed": 6.1, "end": 12}, "pointSize": [1280, 800], "framings": {"table": [700, 400, 500, 300]}}}, "timeline": [{"type": "splash", "dur": 3, "text": "Notes"}, {"type": "title", "dur": 2.5, "headline": "…", "subhead"?}, {"type": "footage", "source": "notes", "clips": [{"from": "p1-0.5", "to": "p1-typed", "rate": 2}, {"from": "p1-typed", "to": "end"}], "open"?: framing, "camera"?: [{"at": mark, "move": "camera-glide", "frame": "table", "ms": 1000}, {"at": mark, "hold": "camera-ken-burns", "ms": 2000, "values"?}], "captions"?: [{"at": mark, "dur": 3, "text": "…", "align"?: "center"|"right"}]}, {"type": "end", "dur": 3.4, "headline": "…", "subhead"?, "icon"?: url}], "poster"?: seconds or "splash+2.6"}. Marks are a recording\'s mark names with seconds added or taken away ("p1+0.4"), or seconds; "dur" is seconds; framings are [x, y, width, height] in window points, or "stage" for the whole window.',
        },
      },
      required: ['plan'],
      additionalProperties: false,
    },
  },
  {
    name: 'preview_scene',
    description: 'Simulates the scene fast and off-screen, returning its total length, layout and timing warnings, and notes. Run it after a round of edits.',
    input_schema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'export_scene',
    description:
      'Exports the scene for another tool and returns a summary: its notes (what the format leaves out) and, for "text-template", the editable text fields. The host keeps the file. Formats: "text-template" (an animated Lottie title template for video editors: editable text layers for titles, captions, element text and text effects, with fonts, boxes, Lottie slots and word timings), "lottie" (Lottie JSON), "motn" (Apple Motion), "fcp7" (Final Cut Pro 7 XML), "edl" (CMX 3600). The scene is not changed.',
    input_schema: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['text-template', 'lottie', 'motn', 'fcp7', 'edl'], description: 'The format to export to.' },
        frameRate: { type: 'number', minimum: 1, maximum: 240, description: 'Frames per second (default 30).' },
        reel: { type: 'string', description: 'For "edl": the reel name, up to 8 characters (default "AX").' },
      },
      required: ['format'],
      additionalProperties: false,
    },
  },
  {
    name: 'render_scene',
    description:
      'Validates scene render parameters and returns a host-executable video/image render plan for headless rendering (MP4, WebM, ProRes MOV, GIF, or PNG frames) without modifying the scene. Reports any validation issues, open subject slots, and alpha warnings for full-frame opaque background layers.',
    input_schema: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['mp4', 'webm', 'mov', 'gif', 'png'], description: 'Output format to render.' },
        width: { type: 'number', minimum: 1, description: 'Output width in pixels (default: scene stage width).' },
        height: { type: 'number', minimum: 1, description: 'Output height in pixels (default: scene stage height).' },
        fps: { type: 'number', minimum: 0.001, maximum: 240, description: 'Frames per second (default 30).' },
        start: { type: 'number', minimum: 0, description: 'Start time in seconds (default 0). Cannot be combined with times.' },
        duration: { type: 'number', minimum: 0.001, description: 'Duration in seconds (default: remainder of scene). Cannot be combined with times.' },
        times: {
          type: 'array',
          items: { type: 'number', minimum: 0 },
          minItems: 1,
          description: 'Specific timestamps in seconds to render as stills (PNG). Cannot be combined with start or duration.',
        },
        alpha: { type: 'boolean', description: 'Keep transparency (webm, mov, gif, png; not supported for mp4).' },
        background: { type: 'string', description: 'CSS background color when alpha is false (default "#000000").' },
        words: { type: 'boolean', description: 'Draw shot titles and captions (default true).' },
        shutterAngle: { type: 'number', minimum: 0, maximum: 360, description: 'Motion blur shutter angle in degrees, 0 to 360 (default 0, off).' },
        shutterSamples: { type: 'number', minimum: 2, maximum: 32, description: 'Sub-frames averaged per frame when shutterAngle > 0, whole number 2 to 32 (default 8).' },
      },
      required: ['format'],
      additionalProperties: false,
    },
  },
  {
    name: 'set_rig_widget',
    description: 'Adjusts a high-level creative rig widget (slider, popup, or toggle) and propagates parameters to shaders and elements.',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Rig widget identifier/name.' },
        value: {
          type: ['number', 'string', 'boolean'],
          description: 'New value (number for slider, string for popup, boolean for toggle).',
        },
      },
      required: ['name', 'value'],
      additionalProperties: false,
    },
  },
  {
    name: 'batch_scene',
    description:
      'Runs several of these tools in order as one all-or-nothing change: if a step fails, none of the steps apply. A string param "$N.path" is replaced by that path in step N\'s result (1-based; e.g. "$1.output.outline.shots[0].hold" or "$2.scene.shots[1].title"), and "$N.path" inside a longer string is filled in; a reference that does not resolve fails its step.',
    input_schema: {
      type: 'object',
      properties: {
        steps: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              tool: { type: 'string', description: 'A tool name (not batch_scene).' },
              params: { type: 'object', description: 'That tool\'s arguments.' },
            },
            required: ['tool'],
            additionalProperties: false,
          },
          description: 'The tool calls to run, in order.',
        },
      },
      required: ['steps'],
      additionalProperties: false,
    },
  },
];

/** A layer as the outline lists it: what it draws, where, and when. */
export interface SceneOutlineLayer {
  /** Its id, or `shot<N>.layer<M>`. */
  layer: string;
  /** Its effect's id, `shader` for a custom source, or `picture`. */
  draws: string;
  role: string;
  /** The slot its subject comes from, when the host fills it. */
  slot?: string;
  /** The asset its subject is, when the host's library resolves it. */
  asset?: string;
  /** How many items a montage layer has. */
  items?: number;
  /** The timing effect retiming its video, by id. */
  timing?: string;
  from?: LayerTime;
  until?: LayerTime;
}

export interface SceneOutlineShot {
  shot: number;
  caption?: string;
  title?: string;
  hold?: number;
  camera?: Shot['camera'];
  commandCount: number;
  layers?: SceneOutlineLayer[];
  /** The transition into it, by id. */
  transition?: string;
}

export interface SceneOutline {
  name: string;
  title?: string;
  description?: string;
  stage?: Scene['stage'];
  target?: Scene['target'];
  /** The slots the host fills, by name. */
  slots: string[];
  shots: SceneOutlineShot[];
}

export type SceneRenderFormat = 'mp4' | 'webm' | 'mov' | 'gif' | 'png';

/** Validated render plan returned by `render_scene` for the host to execute. */
export interface SceneRenderToolPlan {
  format: SceneRenderFormat;
  width: number;
  height: number;
  fps: number;
  frames: number;
  start: number;
  duration: number;
  times?: number[];
  alpha: boolean;
  background?: string;
  words: boolean;
  shutter?: Shutter;
  openSlots: string[];
  cliCommand: string;
}

export type SceneToolResult =
  | {
      ok: true;
      /** The scene after the tool ran: keep it as the new state. */
      scene: Scene;
      outline?: SceneOutline;
      issues: SceneIssue[];
      review?: Review;
      /** For `export_scene`: the exported file, for the host to keep (only a summary goes to the model). */
      export?: SceneExport;
      /** For `render_scene`: the validated render plan for the host to execute. */
      render?: SceneRenderToolPlan;
      /**
       * What to send back to the model as the tool's result: only what the
       * call asked for (the outline without the full scene, a summary of an
       * edit, the review without its markdown), so the conversation stays small.
       */
      output: SceneToolOutput;
    }
  | { ok: false; error: string; failedStep?: number; output: SceneToolOutput };

/** The model-facing result of a scene tool call (see `SceneToolResult.output`). */
export type SceneToolOutput = { ok: boolean; [field: string]: unknown };

/** The names of the scene tools, for listing them in refusals. */
const TOOL_NAMES = FLAIR_AGENT_TOOLS.map((t) => t.name);

function fail(error: string, failedStep?: number): SceneToolResult {
  return { ok: false, error, ...(failedStep !== undefined && { failedStep }), output: { ok: false, error } };
}

/** A scene's issues: its shape (`validateScene`), then its layers' presets and values against the catalog (`checkSceneLayers`). */
async function sceneIssues(scene: Scene): Promise<SceneIssue[]> {
  const issues = validateScene(scene);
  for (const issue of await checkSceneLayers(scene)) if (!issues.some((i) => i.shot === issue.shot && i.message === issue.message)) issues.push(issue);
  return issues;
}

/** An edited scene, with its issues and a one-line summary for the model. */
async function edited(scene: Scene, summary: string): Promise<SceneToolResult> {
  const issues = await sceneIssues(scene);
  return { ok: true, scene, issues, output: { ok: true, summary, shotCount: scene.shots.length, issues } };
}

const shotsWord = (n: number) => `${n} shot${n === 1 ? '' : 's'}`;

export function outlineScene(scene: Scene): SceneOutline {
  return {
    name: scene.name,
    title: scene.title,
    description: scene.description,
    stage: scene.stage,
    target: scene.target,
    slots: [...new Set(scene.shots.flatMap((s) => (Array.isArray(s.layers) ? s.layers : []).map((l) => (isSlot(l?.subject) ? l.subject.slot : undefined)).filter((x): x is string => !!x)))],
    shots: scene.shots.map((s, i) => ({
      shot: i + 1,
      caption: s.caption,
      title: s.title,
      hold: s.hold,
      camera: s.camera,
      commandCount: Array.isArray(s.run) ? s.run.length : 0,
      ...(Array.isArray(s.layers) && s.layers.length
        ? {
            layers: s.layers.map((l, j) => ({
              layer: layerKey(l ?? {}, i, j),
              draws: layerWhat(l ?? {}),
              role: layerRole(l ?? {}),
              ...(isSlot(l?.subject) ? { slot: l.subject.slot } : {}),
              ...(isAsset(l?.subject) ? { asset: l.subject.asset } : {}),
              ...(Array.isArray(l?.items) ? { items: l.items.length } : {}),
              ...(l?.timing !== undefined ? { timing: layerTiming(l)?.effect ?? String(l.timing) } : {}),
              ...(l?.from !== undefined ? { from: l.from } : {}),
              ...(l?.until !== undefined ? { until: l.until } : {}),
            })),
          }
        : {}),
      ...(s.transition && typeof s.transition.effect === 'string' ? { transition: s.transition.effect } : {}),
    })),
  };
}

/** The catalog's templates, loaded on demand so the root entry carries none of them. */
async function catalogTemplates(): Promise<readonly SceneTemplate[]> {
  return (await import('../catalog/templates.js')).SCENE_TEMPLATES;
}

/** A catalog template by id, or a refusal listing the ids there are. */
async function findTemplate(id: string): Promise<SceneTemplate | string> {
  const templates = await catalogTemplates();
  return templates.find((t) => t.id === id) ?? `There is no template "${id}"; the templates are ${templates.map((t) => t.id).join(', ')} (find_templates describes them).`;
}

/** What the host gives the scene tools beyond the scene. */
export interface SceneToolOptions {
  /**
   * The host's asset library. With it, layers can show `{ "asset": ref }`
   * subjects and a reference it cannot resolve comes back as an issue;
   * without it, an edit that adds an asset is refused.
   */
  resolveAsset?: SubjectResolver;
}

/**
 * Pure state machine that applies tool operations to a Scene. Arguments are
 * checked against the tool's `input_schema` first; a refusal (`ok: false`)
 * leaves the scene as it was and says what to fix. Send `result.output` to
 * the model and keep `result.scene` as the new state.
 */
export async function applySceneTool(
  scene: Scene,
  toolName: string,
  input: Record<string, any> = {},
  options: SceneToolOptions = {},
): Promise<SceneToolResult> {
  const result = await runSceneTool(scene, toolName, input, options);
  if (!result.ok) return result;
  const assets = sceneAssets(result.scene);
  if (!assets.size) return result;
  const before = sceneAssets(scene);
  const added = [...assets.keys()].filter((ref) => !before.has(ref));
  if (added.length && !options.resolveAsset)
    return fail(`This host has no asset library, so a layer cannot show ${added.map((r) => `{ "asset": "${r}" }`).join(', ')}; use an { "image" }, { "svg" } or { "slot" } subject instead. Nothing was changed.`);
  // Assets the library cannot resolve are issues, like any other.
  const { issues } = await resolveSceneAssets(result.scene, options.resolveAsset);
  const fresh = issues.filter((i) => !result.issues.some((r) => r.shot === i.shot && r.message === i.message));
  if (!fresh.length) return result;
  const all = [...result.issues, ...fresh];
  return { ...result, issues: all, output: { ...result.output, ...('issues' in result.output ? { issues: all } : {}) } };
}

/** A layer by shot (1-based) and place (1-based) or id, or a sentence saying what there is. `none` finishes "Shot n has no layers to …". */
function findLayer(scene: Scene, shot: number, which: number | string, none: string): { idx: number; layers: SceneLayer[]; at: number; key: string } | { error: string } {
  const idx = shot - 1;
  const count = scene.shots.length;
  if (idx >= count) return { error: `There is no shot ${shot}; the scene has ${shotsWord(count)} (1 to ${count}).` };
  const layers: SceneLayer[] = Array.isArray(scene.shots[idx]!.layers) ? scene.shots[idx]!.layers! : [];
  const keys = layers.map((l, j) => layerKey(l ?? {}, idx, j));
  if (!layers.length) return { error: `Shot ${shot} has no layers to ${none}.` };
  const at = typeof which === 'number' ? which - 1 : keys.indexOf(which);
  if (at < 0 || at >= layers.length)
    return {
      error:
        typeof which === 'number'
          ? `There is no layer ${which} in shot ${shot}; it has ${layers.length} (1 to ${layers.length}): ${keys.map((k) => `"${k}"`).join(', ')}.`
          : `Shot ${shot} has no layer "${which}"; its layers are ${keys.map((k) => `"${k}"`).join(', ')} (or 1 to ${layers.length} by place).`,
    };
  return { idx, layers, at, key: keys[at]! };
}

async function runSceneTool(scene: Scene, toolName: string, input: Record<string, any>, options: SceneToolOptions): Promise<SceneToolResult> {
  const definition = FLAIR_AGENT_TOOLS.find((t) => t.name === toolName);
  if (!definition) {
    return fail(`There is no tool "${toolName}"; the tools are ${TOOL_NAMES.join(', ')}.`);
  }
  const problems = checkSchema(definition.input_schema, input ?? {});
  if (problems.length) return fail(`Invalid arguments for ${toolName}: ${problems.join(' ')}`);
  const shotCount = scene.shots.length;
  const shotRange = `the scene has ${shotsWord(shotCount)} (1 to ${shotCount})`;

  switch (toolName) {
    case 'get_scene': {
      const issues = await sceneIssues(scene);
      if (input.view === 'outline') {
        const outline = outlineScene(scene);
        return { ok: true, scene, outline, issues, output: { ok: true, outline, issues } };
      }
      return { ok: true, scene, issues, output: { ok: true, scene, issues } };
    }

    case 'write_scene': {
      const next = input.scene as Scene;
      if (!Array.isArray(next.shots) || next.shots.some((s) => !s || typeof s !== 'object' || Array.isArray(s))) {
        return fail('The scene needs a shots array of shot objects; nothing was written.');
      }
      if (next.shots.length === 0) return fail('The scene needs at least one shot; nothing was written.');
      return edited(next, `Wrote the scene "${next.name}" with ${shotsWord(next.shots.length)}.`);
    }

    case 'update_shot': {
      const idx = input.shot - 1;
      if (idx >= shotCount) return fail(`There is no shot ${input.shot}; ${shotRange}.`);
      if (input.set === undefined && input.remove === undefined) {
        return fail('Give fields to change in "set", field names to delete in "remove", or both.');
      }
      const updated: Record<string, any> = { ...scene.shots[idx]!, ...(input.set || {}) };
      for (const k of input.remove ?? []) delete updated[k];
      const shots = [...scene.shots];
      shots[idx] = updated as Shot;
      const changed = [...Object.keys(input.set ?? {}), ...(input.remove ?? []).map((k: string) => `-${k}`)];
      return edited({ ...scene, shots }, `Updated shot ${input.shot} (${changed.join(', ')}).`);
    }

    case 'insert_shots': {
      const after = input.after;
      if (after > shotCount) return fail(`Cannot insert after shot ${after}; ${shotRange}, so "after" is 0 to ${shotCount}.`);
      if (input.shots.length === 0) return fail('Give at least one shot to insert.');
      const shots = [...scene.shots.slice(0, after), ...input.shots, ...scene.shots.slice(after)];
      const first = after + 1;
      const last = after + input.shots.length;
      return edited(
        { ...scene, shots },
        `Inserted ${shotsWord(input.shots.length)} as ${first === last ? `shot ${first}` : `shots ${first}-${last}`}; later shots moved down.`,
      );
    }

    case 'delete_shots': {
      const numbers: number[] = input.shots;
      if (numbers.length === 0) return fail('Give the shot numbers to delete.');
      const missing = numbers.filter((n) => n > shotCount);
      if (missing.length) return fail(`There is no shot ${missing.join(', ')}; ${shotRange}. Nothing was deleted.`);
      const toDelete = new Set(numbers.map((n) => n - 1));
      const shots = scene.shots.filter((_, i) => !toDelete.has(i));
      if (shots.length === 0) return fail('Cannot delete every shot; a scene needs at least one. Nothing was deleted.');
      return edited({ ...scene, shots }, `Deleted ${shotsWord(toDelete.size)}; the scene has ${shotsWord(shots.length)} now.`);
    }

    case 'find_layer_effects': {
      const { EFFECT_META } = await import('../catalog/lazy.js');
      const words = String(input.text ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      const accepts: string[] = input.accepts ?? [];
      const limit = Math.min(50, input.limit ?? 10);
      const offset = input.offset ?? 0;
      const matches = EFFECT_META.filter((m) => m.kind !== 'camera' && m.kind !== 'text-treatment')
        .filter((m) => !input.kind || m.kind === input.kind)
        .filter((m) => input.transition === undefined || (input.transition ? m.video === 'transition' : m.video !== 'transition' && m.kind !== 'timing'))
        .filter((m) => input.transparent === undefined || !!m.transparent === input.transparent)
        .filter((m) => accepts.every((a) => m.inputs.accepts.includes(a as never) || (a === 'text' && m.inputs.accepts.includes('mask'))))
        .filter((m) => words.every((w) => [m.id, m.name, m.description, m.category, ...m.tags].join(' ').toLowerCase().includes(w)));
      const player = ['uFrom', 'uTo', 'uProgress', 'uAnimate'];
      const effects = matches.slice(offset, offset + limit).map((m) => {
        const transition = m.video === 'transition';
        return {
          id: m.id,
          name: m.name,
          kind: m.kind,
          goesIn: transition ? 'transition' : m.kind === 'timing' ? 'timing' : 'layers',
          description: m.description,
          accepts: m.inputs.accepts.filter((a) => ['image', 'video', 'svg', 'text', 'mask', 'items', 'instances'].includes(a)),
          ...(m.inputs.items && { items: { min: m.inputs.items.min, max: m.inputs.items.max, ...(m.inputs.items.cycle === 'repeat' ? { drawsAll: true } : { shows: m.inputs.items.cycle === 'carousel' ? 1 : m.inputs.items.slots.length }) } }),
          ...(m.transparent ? { transparent: true } : {}),
          ...(m.kind === 'shader' && m.transparent && !transition && m.controls.some((c) => c.name === 'uProgress') ? { overCut: true } : {}),
          controls: m.controls
            .filter((c) => !(transition && player.includes(c.name)) && !m.inputs.images.some((x) => x.name === c.name) && c.name !== m.inputs.items?.list)
            .map((c) => ({ name: c.name, type: c.type, ...(c.type === 'float' || c.type === 'int' ? { min: c.min, max: c.max } : {}), default: c.default })),
          presets: m.presets,
        };
      });
      const output: SceneToolOutput = { ok: true, total: matches.length, effects };
      if (matches.length > offset + effects.length) output.more = `${matches.length - offset - effects.length} more match; ask again with offset ${offset + effects.length}, or narrow with text, accepts or kind.`;
      if (!matches.length) output.note = `No layer effect matches${words.length ? ` "${words.join(' ')}"` : ''}${accepts.length ? ` taking ${accepts.join(' and ')}` : ''}; try fewer words, or leave out a filter.`;
      return { ok: true, scene, issues: [], output };
    }

    case 'set_layer_items': {
      const found = findLayer(scene, input.shot, input.layer, 'give media to; add a montage with update_shot, like { "set": { "layers": [{ "effect": "bento-montage", "items": [{ "image": url }, …] }] } }');
      if ('error' in found) return fail(found.error);
      const { idx, layers, at, key } = found;
      const { items: _old, ...rest } = layers[at]!;
      let layer: SceneLayer = rest;
      let shown = 0;
      if (input.items === null) {
        if (layers[at]!.items === undefined) return fail(`Layer "${key}" in shot ${input.shot} has no items to remove; nothing was changed.`);
      } else {
        const id = rest.effect;
        const { getEffectMeta } = await import('../catalog/lazy.js');
        const spec = typeof id === 'string' ? getEffectMeta(id)?.inputs.items : undefined;
        if (!spec) {
          const { EFFECT_META } = await import('../catalog/lazy.js');
          const montages = EFFECT_META.filter((m) => m.inputs.items).map((m) => m.id);
          return fail(`Layer "${key}" in shot ${input.shot} ${typeof id === 'string' ? `is "${id}", which is not a montage` : 'has no catalog effect'}, so it takes no items; montages are ${montages.join(', ')}. Set its "effect" to one with update_shot first. Nothing was changed.`);
        }
        const filled = montageValues(id!, spec, input.items);
        if (!filled.ok) return fail(`${filled.issues.join(' ')} Nothing was changed.`);
        shown = filled.shown;
        const { subject: _subject, ...noSubject } = rest;
        layer = { ...noSubject, items: input.items as SceneItem[] };
      }
      const shots = [...scene.shots];
      shots[idx] = { ...scene.shots[idx]!, layers: layers.map((l, j) => (j === at ? layer : l)) };
      const result = await edited({ ...scene, shots }, '');
      if (!result.ok) return result;
      if (input.items === null) return { ...result, output: { ...result.output, summary: `Removed the items from layer "${key}" in shot ${input.shot}; it shows its sample pictures.` } };
      const count = (input.items as unknown[]).length;
      return {
        ...result,
        output: {
          ...result.output,
          summary: `Layer "${key}" in shot ${input.shot} now has ${count} item${count === 1 ? '' : 's'} and shows ${shown === count ? 'them all' : `the first ${shown}`}${shown < count ? '; a scene does not rotate the rest in, so give later shots their own layers for them' : ''}.`,
          shown,
          of: count,
        },
      };
    }

    case 'retime_layer': {
      const found = findLayer(scene, input.shot, input.layer, 'retime; add one with update_shot, like { "set": { "layers": [{ "subject": { "video": url }, "timing": "retime-speed" }] } }');
      if ('error' in found) return fail(found.error);
      const { idx, layers, at, key } = found;
      const { timing: _old, ...rest } = layers[at]!;
      let layer: SceneLayer = rest;
      if (input.timing === null) {
        if (layers[at]!.timing === undefined) return fail(`Layer "${key}" in shot ${input.shot} has no timing to remove; nothing was changed.`);
      } else {
        layer = { ...rest, timing: input.timing as LayerTiming };
        const problems = timingIssues(layer as unknown as Record<string, unknown>, `Layer "${key}"`);
        if (problems.length) return fail(`${problems.join(' ')} Nothing was changed.`);
      }
      const shots = [...scene.shots];
      shots[idx] = { ...scene.shots[idx]!, layers: layers.map((l, j) => (j === at ? layer : l)) };
      const result = await edited({ ...scene, shots }, '');
      if (!result.ok) return result;
      const spec = layerTiming(layer);
      if (!spec) return { ...result, output: { ...result.output, summary: `Removed the timing from layer "${key}" in shot ${input.shot}; its video plays as it is.` } };
      const effect = getTimingEffect(spec.effect)!;
      const { values } = timingValues(effect, { ...(spec.preset !== undefined ? { preset: spec.preset } : {}), ...(spec.values ? { values: spec.values } : {}) });
      return {
        ...result,
        output: {
          ...result.output,
          summary: `Layer "${key}" in shot ${input.shot} now plays its video through "${effect.id}" (${effect.name}), looping the retimed clip while the layer shows. How long the retimed clip runs depends on the video, which is only known when it plays or records.`,
          timing: { effect: effect.id, values },
        },
      };
    }

    case 'find_looks': {
      const limit = Math.min(50, input.limit ?? 10);
      const offset = input.offset ?? 0;
      const matches = findLooks({ ...(input.text !== undefined && { text: input.text }), ...(input.tags && { tags: input.tags }) });
      const looks = matches.slice(offset, offset + limit).map((l) => ({
        id: l.id,
        name: l.name,
        description: l.description,
        tags: l.tags,
        steps: l.steps.map((st) => (st.preset !== undefined ? `${st.effect} ("${st.preset}")` : st.effect)),
      }));
      const output: SceneToolOutput = { ok: true, total: matches.length, looks };
      if (matches.length > offset + looks.length) output.more = `${matches.length - offset - looks.length} more match; ask again with offset ${offset + looks.length}, or narrow with text or tags.`;
      if (!matches.length) output.note = `No look matches; there are ${LOOKS.length}. Try fewer words or tags; the tags are ${LOOK_TAGS.join(', ')}.`;
      return { ok: true, scene, issues: [], output };
    }

    case 'apply_look': {
      const look = getLook(input.look);
      if (!look) {
        return fail(`There is no look "${input.look}".${didYouMean(input.look, LOOKS.map((l) => l.id))} find_looks lists them. Nothing was changed.`);
      }
      const found = findLayer(scene, input.shot, input.layer, 'grade; add one with update_shot, like { "set": { "layers": [{ "subject": { "image": url } }] } }');
      if ('error' in found) return fail(found.error);
      const { idx, layers, at, key } = found;
      const current = layers[at]!;
      if (current.subject === undefined) return fail(`Layer "${key}" in shot ${input.shot} has no subject, and a look grades a picture; give it one ({"image": url}, {"video": url} or {"slot": name}) with update_shot first. Nothing was changed.`);
      const { effect: _e, source: _s, preset: _p, values: _v, then: _t, items: _i, ...rest } = current;
      const layer: SceneLayer = { ...rest, ...lookLayer(look) };
      const shots = [...scene.shots];
      shots[idx] = { ...scene.shots[idx]!, layers: layers.map((l, j) => (j === at ? layer : l)) };
      const result = await edited({ ...scene, shots }, '');
      if (!result.ok) return result;
      const steps = look.steps.length;
      return {
        ...result,
        output: {
          ...result.output,
          summary: `Layer "${key}" in shot ${input.shot} is graded with "${look.name}": "${layer.effect}"${layer.preset ? ` ("${layer.preset}")` : ''}${steps > 1 ? `, then ${layer.then!.map((f) => `"${f.effect}"${f.preset ? ` ("${f.preset}")` : ''}`).join(', then ')} in its "then"` : ''}.${current.effect !== undefined || current.source !== undefined ? ' It replaces the effect the layer had.' : ''}`,
          layer: { effect: layer.effect, ...(layer.preset && { preset: layer.preset }), ...(layer.then && { then: layer.then.map((f) => f.effect) }) },
        },
      };
    }

    case 'find_camera_moves': {
      const words = String(input.text ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      const moves = cameraEffects
        .filter((m) => !input.role || m.motion.role === input.role)
        .filter((m) => words.every((w) => [m.id, m.name, m.description, ...m.tags].join(' ').toLowerCase().includes(w)))
        .map((m) => ({
          id: m.id,
          name: m.name,
          role: m.motion.role,
          field: m.motion.role === 'transition' ? 'in' : 'during',
          ...(m.motion.role === 'transition' && { ms: m.motion.duration }),
          description: m.description,
          controls: cameraMoveControls(m).map((c) => ({ name: c.name, type: c.type, label: c.label, min: c.min, max: c.max, default: c.default })),
          presets: (m.presets ?? []).map((p) => p.name),
        }));
      const note = moves.length ? undefined : `No camera move matches; there are ${cameraEffects.length}: ${cameraEffects.map((m) => m.id).join(', ')}.`;
      return { ok: true, scene, issues: [], output: { ok: true, total: moves.length, moves, ...(note && { note }) } };
    }

    case 'find_templates': {
      const words = String(input.text ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      const limit = Math.min(20, input.limit ?? 10);
      const offset = input.offset ?? 0;
      const all = await catalogTemplates();
      const matches = all.filter((t) => words.every((w) => [t.id, t.name, t.description, ...(t.tags ?? [])].join(' ').toLowerCase().includes(w)));
      const templates = matches.slice(offset, offset + limit).map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        tags: t.tags ?? [],
        shots: t.scene.shots.length,
        slots: t.slots.map((s) => `${s.name} (${s.type})`),
      }));
      const output: SceneToolOutput = { ok: true, total: matches.length, templates };
      if (matches.length > offset + templates.length) output.more = `${matches.length - offset - templates.length} more match; ask again with offset ${offset + templates.length}, or narrow with text.`;
      if (!matches.length) output.note = `No template matches "${words.join(' ')}"; there are ${all.length}: ${all.map((t) => t.id).join(', ')}.`;
      return { ok: true, scene, issues: [], output };
    }

    case 'describe_template': {
      const template = await findTemplate(input.template);
      if (typeof template === 'string') return fail(template);
      const outline = outlineScene(template.scene as unknown as Scene).shots.map(({ shot, title, caption, layers, transition }) => ({
        shot,
        ...(title !== undefined && { title }),
        ...(caption !== undefined && { caption }),
        ...(layers && { layers: layers.map((l) => `${l.draws}${l.slot ? ` showing slot ${l.slot}` : ''}`) }),
        ...(transition && { transition }),
      }));
      return {
        ok: true,
        scene,
        issues: [],
        output: { ok: true, id: template.id, name: template.name, description: template.description, slots: describeTemplateSlots(template), summary: template.slots.map(templateSlotSummary), shots: outline },
      };
    }

    case 'use_template': {
      const template = await findTemplate(input.template);
      if (typeof template === 'string') return fail(template);
      const result = instantiateTemplate(template, input.values ?? {}, input.name !== undefined ? { name: input.name } : {});
      if (!result.ok) return fail(`${result.errors.join(' ')} Nothing was changed.`);
      const issues = await sceneIssues(result.scene);
      const given = Object.keys(input.values ?? {});
      const defaults = template.slots.map((s) => s.name).filter((n) => !given.includes(n));
      const summary =
        `Started the scene "${result.scene.name}" from the template "${template.id}" with ${shotsWord(result.scene.shots.length)}` +
        `${given.length ? `, filling ${given.join(', ')}` : ''}${defaults.length ? `; ${defaults.join(', ')} took their defaults` : ''}.`;
      return {
        ok: true,
        scene: result.scene,
        issues,
        output: {
          ok: true,
          summary,
          shotCount: result.scene.shots.length,
          ...(result.openSlots.length && { openSlots: result.openSlots, note: `The host fills ${result.openSlots.map((s) => `"${s}"`).join(', ')} at play time.` }),
          issues,
        },
      };
    }

    case 'write_demo_video': {
      const made = await demoVideoScene(input.plan as DemoVideo);
      const errors = made.issues.filter((i) => i.severity === 'error');
      const at = (i: { shot: number; message: string }) => (i.shot > 0 ? `Timeline shot ${i.shot}: ${i.message}` : i.message);
      if (errors.length) return fail(`${errors.map(at).join(' ')} Nothing was changed.`);
      const issues = await sceneIssues(made.scene);
      // Scene issues are said once, by scene shot; the warnings keep what is the plan's own.
      const warnings = made.issues.filter((w) => !issues.some((i) => i.message === w.message)).map(at);
      const seconds = (ms: number) => Math.round(ms) / 1000;
      return {
        ok: true,
        scene: made.scene,
        issues,
        output: {
          ok: true,
          summary: `Wrote the demo video "${made.scene.name}": ${made.shots.length} timeline shot${made.shots.length === 1 ? '' : 's'}, ${seconds(made.shots.reduce((t, s) => t + s.ms, 0))} s at ${made.fps} fps, as ${shotsWord(made.scene.shots.length)}.`,
          timeline: made.shots.map((s, i) => ({ shot: i + 1, type: s.type, start: seconds(s.startMs), seconds: seconds(s.ms) })),
          poster: { seconds: seconds(made.poster.ms), timecode: made.poster.timecode },
          ...(warnings.length ? { warnings } : {}),
          issues,
        },
      };
    }

    case 'preview_scene': {
      const { review } = await simulateScene(scene);
      const issues = await sceneIssues(scene);
      const { markdown: _markdown, ...summary } = review;
      return { ok: true, scene, issues, review, output: { ok: true, issues, review: summary } };
    }

    case 'export_scene': {
      if (input.reel !== undefined && input.format !== 'edl') return fail(`"reel" is only for the "edl" format, not "${input.format}"; leave it out.`);
      let result: SceneExport;
      try {
        result = await exportScene(scene, input.format, { ...(input.frameRate !== undefined ? { frameRate: input.frameRate } : {}), ...(input.reel !== undefined ? { reel: input.reel } : {}) });
      } catch (err: any) {
        return fail(`Could not export the scene to ${input.format}: ${err.message || String(err)}. Check it with get_scene, whose issues say what to fix.`);
      }
      const NOTES = 10;
      const FIELDS = 20;
      const template = result.template;
      const output: SceneToolOutput = {
        ok: true,
        format: result.format,
        extension: result.extension,
        characters: result.content.length,
        summary: template
          ? `Exported a text template: ${template.texts.length} text layer${template.texts.length === 1 ? '' : 's'} and ${template.fields.length} editable field${template.fields.length === 1 ? '' : 's'}, ${(template.durationMs / 1000).toFixed(1)} s at ${template.frameRate} fps.`
          : `Exported the scene to ${result.format} (${result.content.length} characters).`,
        ...(template
          ? {
              fields: template.fields.slice(0, FIELDS).map((f) => ({ id: f.id, label: f.label, default: f.default.length > 80 ? `${f.default.slice(0, 79)}…` : f.default, texts: f.texts.length })),
              fieldCount: template.fields.length,
              ...(template.fields.length > FIELDS ? { moreFields: `Showing ${FIELDS} of ${template.fields.length} fields.` } : {}),
            }
          : {}),
        notes: result.notes.slice(0, NOTES),
        ...(result.notes.length > NOTES ? { moreNotes: `Showing ${NOTES} of ${result.notes.length} notes.` } : {}),
      };
      return { ok: true, scene, issues: [], export: result, output };
    }

    case 'render_scene': {
      const format = input.format as SceneRenderFormat;
      const alpha = Boolean(input.alpha);
      if (format === 'mp4' && alpha) {
        return fail('MP4 (H.264) cannot hold alpha; use "webm", "mov", "gif", or "png", or set alpha to false.');
      }
      const fps = input.fps ?? 30;
      if (typeof fps !== 'number' || !Number.isFinite(fps) || !(fps > 0 && fps <= 240)) {
        return fail(`fps must be above 0 and up to 240; it was ${String(input.fps)}.`);
      }
      const stage = sceneStage(scene);
      if (input.width !== undefined && (typeof input.width !== 'number' || !Number.isFinite(input.width) || input.width <= 0)) {
        return fail(`width must be a positive number of pixels; it was ${String(input.width)}.`);
      }
      if (input.height !== undefined && (typeof input.height !== 'number' || !Number.isFinite(input.height) || input.height <= 0)) {
        return fail(`height must be a positive number of pixels; it was ${String(input.height)}.`);
      }
      const width = Math.round(input.width ?? stage.width);
      const height = Math.round(input.height ?? stage.height);
      if (input.times !== undefined && (input.start !== undefined || input.duration !== undefined)) {
        return fail('times cannot be combined with start or duration; pass either times for specific still moments or start/duration for a continuous range.');
      }
      let shutter: Shutter | undefined;
      try {
        shutter = checkShutter({
          ...(input.shutterAngle !== undefined ? { shutterAngle: input.shutterAngle } : {}),
          ...(input.shutterSamples !== undefined ? { shutterSamples: input.shutterSamples } : {}),
        });
      } catch (err: any) {
        return fail(err.message || String(err));
      }
      const timeline = sceneTimeline(scene);
      const sceneDuration = timeline.durationMs / 1000;
      const times = input.times ? [...(input.times as number[])] : undefined;
      if (times) {
        if (!times.length) return fail('times lists the seconds to draw; it is empty.');
        const bad = times.find((t) => !(typeof t === 'number' && Number.isFinite(t) && t >= 0 && t * 1000 < timeline.durationMs));
        if (bad !== undefined) return fail(`${bad} s is outside the scene, which runs 0 to ${sceneDuration.toFixed(2)} s.`);
      }
      const start = input.start ?? 0;
      if (input.start !== undefined && (typeof start !== 'number' || !Number.isFinite(start) || start < 0 || (sceneDuration > 0 && start >= sceneDuration))) {
        return fail(`start must be between 0 and ${sceneDuration.toFixed(2)} s (the scene's length); it was ${String(input.start)}.`);
      }
      const duration = input.duration ?? Math.max(0.001, sceneDuration - start);
      if (input.duration !== undefined && (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0)) {
        return fail(`duration must be a number of seconds above 0; it was ${String(input.duration)}.`);
      }
      const frames = times ? times.length : Math.max(1, Math.round(duration * fps));
      const words = input.words !== false;
      const issues = await sceneIssues(scene);
      if (alpha) {
        const plan = await scenePlan(scene, { fps });
        for (const w of opaqueAlphaWarnings(plan)) issues.push(w);
      }
      const openSlots = outlineScene(scene).slots;
      const outName = `${scene.name || 'scene'}.${format === 'png' ? 'png' : format}`;
      const cliParts = [
        `flair scene render ${scene.name || 'scene'}.scene.json -o ${outName}`,
        ...(width !== stage.width || height !== stage.height ? [`--size ${width}x${height}`] : []),
        ...(fps !== 30 ? [`--fps ${fps}`] : []),
        ...(input.start !== undefined ? [`--start ${start}`] : []),
        ...(input.duration !== undefined ? [`--duration ${duration}`] : []),
        ...(times ? [`--times ${times.join(',')}`] : []),
        ...(alpha ? ['--alpha'] : []),
        ...(input.background ? [`--background ${JSON.stringify(input.background)}`] : []),
        ...(!words ? ['--no-words'] : []),
        ...(shutter ? [`--shutter-angle ${shutter.angle} --shutter-samples ${shutter.samples}`] : []),
        ...openSlots.map((s) => `--subject ${s}=<path>`),
      ];
      const renderPlan: SceneRenderToolPlan = {
        format,
        width,
        height,
        fps,
        frames,
        start,
        duration,
        ...(times ? { times } : {}),
        alpha,
        ...(input.background ? { background: input.background } : {}),
        words,
        ...(shutter ? { shutter } : {}),
        openSlots,
        cliCommand: cliParts.join(' '),
      };
      const summary = `Planned ${format.toUpperCase()} render: ${frames} frame${frames === 1 ? '' : 's'} at ${width}x${height}, ${fps} fps${shutter ? `, shutter ${shutter.angle}° (${shutter.samples} samples)` : ''}${alpha ? ', alpha' : ''}.`;
      return { ok: true, scene, issues, render: renderPlan, output: { ok: true, summary, render: renderPlan, issues } };
    }

    case 'set_rig_widget': {
      const widgets = scene.rig?.widgets ?? {};
      if (!scene.rig || !widgets[input.name]) {
        const names = Object.keys(widgets);
        return fail(`Scene does not have a rig widget named "${input.name}"; ${names.length ? `its widgets are ${names.join(', ')}` : 'it has no rig widgets'}.`);
      }
      try {
        const updatedRig = setRigWidget(scene.rig, input.name, input.value);
        return edited(applyRig(updatedRig, scene), `Set rig widget "${input.name}" to ${JSON.stringify(input.value)}.`);
      } catch (err: any) {
        return fail(err.message || String(err));
      }
    }

    case 'batch_scene': {
      const batch = await applySceneBatch(scene, input.steps, options);
      if (!batch.ok) return fail(`${batch.error} No steps were applied.`, batch.failedStep);
      const issues = await sceneIssues(batch.scene);
      return {
        ok: true,
        scene: batch.scene,
        issues,
        output: {
          ok: true,
          summary: `Ran ${batch.steps.length} step${batch.steps.length === 1 ? '' : 's'}.`,
          steps: batch.steps.map((s) => ({ step: s.step, tool: s.tool, ...s.result.output })),
          shotCount: batch.scene.shots.length,
          issues,
        },
      };
    }
  }
  return fail(`There is no tool "${toolName}".`);
}
