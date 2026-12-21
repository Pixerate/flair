#!/usr/bin/env node
import { Command } from 'commander';
import path from 'path';
import fs from 'fs';
import { exec } from 'child_process';
import { pathToFileURL } from 'url';
import { parseControls, standaloneHtml, type ControlValue } from './shader/index.js';
import { validateScene, simulateScene, standaloneSceneHtml, type Scene, type SceneSubject } from './scene/index.js';
import { instantiateTemplate, isSubjectSlotType, templateSlotSummary, type SceneTemplate, type TemplateValue, type TemplateValues } from './scene/template.js';
import { SCENE_EXPORT_FORMATS, sceneExportNotes, type SceneExportFormat } from './export/notes.js';

const program = new Command();

/** --shutter-angle and --shutter-samples as numbers (range-checked by the export, which names the valid range). */
function shutterFlags(options: { shutterAngle?: string; shutterSamples?: string }): { shutterAngle?: number; shutterSamples?: number } {
  const number = (flag: string, text: string | undefined, what: string) => {
    if (text === undefined) return undefined;
    const n = Number(text);
    if (text.trim() === '' || !Number.isFinite(n)) throw new Error(`${flag} takes ${what}, not "${text}".`);
    return n;
  };
  const shutterAngle = number('--shutter-angle', options.shutterAngle, "degrees from 0 to 360 (180 is a film camera's usual)");
  const shutterSamples = number('--shutter-samples', options.shutterSamples, 'a whole number of sub-frames from 2 to 32');
  return { ...(shutterAngle !== undefined ? { shutterAngle } : {}), ...(shutterSamples !== undefined ? { shutterSamples } : {}) };
}

program
  .name('flair')
  .description('Generative motion graphics, animation directing & bespoke WebGL shader engine')
  .version('2.0.0');

// ==========================================
// Shader Commands
// ==========================================
program
  .command('controls <shaderPath>')
  .description('Inspect and parse @control declarations in a WebGL shader file, or the {{control}} placeholders of a vector effect (.svg, or .json holding an SvgMotion)')
  .option('--json', 'Output controls as JSON', false)
  .action(async (shaderPath, options) => {
    const fullPath = path.resolve(process.cwd(), shaderPath);
    if (!fs.existsSync(fullPath)) {
      console.error(`Error: Shader file not found at: ${fullPath}`);
      process.exit(1);
    }

    const source = fs.readFileSync(fullPath, 'utf-8');
    const ext = path.extname(fullPath).toLowerCase();
    if (ext === '.svg' || ext === '.json') return vectorControlsReport(shaderPath, source, ext, options.json);
    const controls = parseControls(source);

    if (options.json) {
      console.log(JSON.stringify(controls, null, 2));
      return;
    }

    if (controls.length === 0) {
      console.log(`No @control annotations found in ${path.basename(shaderPath)}.`);
      return;
    }

    console.log(`Controls in ${path.basename(shaderPath)} (${controls.length}):`);
    for (const c of controls) {
      if (c.type === "instances" && c.instances) {
        const fields = c.instances.fields.map((f) => `${f.name}:${f.type}`).join(", ");
        console.log(
          `  • ${c.name} (instances): "${c.label}" | max=${c.instances.max} | stride=${c.instances.stride} floats | fields=[${fields}] (line ${c.line})`
        );
      } else {
        const defVal = Array.isArray(c.default) ? `[${c.default.join(', ')}]` : String(c.default);
        console.log(
          `  • ${c.name} (${c.type}): "${c.label}" | default=${defVal} | range=[${c.min}, ${c.max}] (line ${c.line})`
        );
      }
    }
  });

/**
 * `flair controls` for a vector effect: its declared controls, and what keeps
 * it from drawing (bad declarations, and the picture checked with its
 * defaults filled in). Exits 1 when there is anything to fix.
 */
async function vectorControlsReport(file: string, text: string, ext: string, json: boolean) {
  const { renderVectorEffect, vectorControlIssues, vectorControls } = await import('./catalog/index.js');
  const { svgMotionIssues } = await import('./vector/index.js');
  let motion: any;
  try {
    const parsed = ext === '.svg' ? { svg: text } : JSON.parse(text);
    motion = parsed && typeof parsed === 'object' && parsed.motion ? parsed.motion : parsed;
  } catch (err: any) {
    console.error(`Error: ${path.basename(file)} is not JSON (${err.message}); give an SvgMotion ({ "svg": "<svg …>", "animate": [...] }) or an .svg file.`);
    process.exit(1);
  }
  const drawable = !!motion && typeof motion === 'object' && typeof motion.svg === 'string';
  const controls = drawable ? vectorControls(motion) : [];
  // The picture is checked with its defaults filled in, as it is drawn.
  const filled = drawable ? renderVectorEffect({ motion } as any, {}) : undefined;
  const undeclared = [...new Set([...JSON.stringify(filled ?? {}).matchAll(/\{\{\s*([A-Za-z_]\w*)\s*\}\}/g)].map((m) => m[1]))];
  const issues = filled
    ? [
        ...vectorControlIssues(motion),
        ...undeclared.map((name) => `{{${name}}} is never declared: declare it once, like {{${name}: float default=1}} (or color, int, bool, text)`),
        ...svgMotionIssues(filled),
      ]
    : svgMotionIssues(motion);
  if (json) console.log(JSON.stringify({ controls, issues }, null, 2));
  else {
    if (!controls.length) console.log(`No {{control}} declarations found in ${path.basename(file)}.`);
    else console.log(`Controls in ${path.basename(file)} (${controls.length}):`);
    for (const c of controls) {
      const defVal = Array.isArray(c.default) ? `[${c.default.join(', ')}]` : JSON.stringify(c.default);
      console.log(`  • ${c.name} (${c.color ? 'color' : c.type}): "${c.label}" | default=${defVal}${c.type === 'float' || c.type === 'int' ? ` | range=[${c.min}, ${c.max}]` : ''}`);
    }
    if (issues.length) console.error(`\nTo fix (${issues.length}):\n${issues.map((i) => `  • ${i}`).join('\n')}`);
  }
  if (issues.length) process.exit(1);
}

program
  .command('html <shaderPath>')
  .description('Generate a self-contained standalone HTML page running the shader')
  .option('-t, --title <title>', 'Page title')
  .option('-o, --out <outputPath>', 'Output HTML path')
  .option('-v, --values <jsonOrFile>', 'Control values as JSON string or path to JSON file')
  .option('--open', 'Open generated HTML page in default browser', false)
  .action((shaderPath, options) => {
    const fullPath = path.resolve(process.cwd(), shaderPath);
    if (!fs.existsSync(fullPath)) {
      console.error(`Error: Shader file not found at: ${fullPath}`);
      process.exit(1);
    }

    const source = fs.readFileSync(fullPath, 'utf-8');
    const title = options.title || path.basename(shaderPath, path.extname(shaderPath));

    let values: Record<string, ControlValue> = {};
    if (options.values) {
      try {
        if (fs.existsSync(options.values)) {
          values = JSON.parse(fs.readFileSync(options.values, 'utf-8'));
        } else {
          values = JSON.parse(options.values);
        }
      } catch (err: any) {
        console.error(`Error parsing values: ${err.message}`);
        process.exit(1);
      }
    }

    const htmlContent = standaloneHtml(title, source, values);
    const outputPath = path.resolve(
      process.cwd(),
      options.out || `${path.basename(shaderPath, path.extname(shaderPath))}.html`
    );

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, htmlContent, 'utf-8');
    console.log(`Generated standalone shader page at: ${outputPath}`);

    if (options.open) {
      exec(`open "${outputPath}"`);
    }
  });

program
  .command('export <targetOrShader> [extraPath] [outputPath]')
  .description('Export a shader file to video (.mp4/.webm/.mov), .gif or .png frames, a scene to motn/lottie/fcp7/edl/text-template, or the shader catalog to a Metal/Swift package (`flair export metal`), or add Metal compiled from its GLSL to a saved authoring document for the Swift adapter (`flair export metal-document <document.json> [output.json]`)')
  .option('-o, --out <outputPath>', 'Output file or directory path')
  .option('-w, --width <width>', 'Canvas width', '720')
  .option('-h, --height <height>', 'Canvas height', '720')
  .option('--fps <fps>', 'Frames per second', '30')
  .option('-d, --duration <duration>', 'Duration in seconds', '3')
  .option('-v, --values <jsonOrFile>', 'Control values as JSON string or file')
  .option('--alpha', 'Keep the shader alpha (webm, mov, gif, png)', false)
  .option('--transparent', 'The shader is an overlay: composite its alpha over --background', false)
  .option('--background <css>', 'Colour under transparent pixels without --alpha', '#000000')
  .option('--pointer', 'Act out a pointer that hovers, wanders and clicks', false)
  .option('--software', 'Draw with software GL (SwiftShader) everywhere: the same frames on every machine', false)
  .option('--shutter-angle <degrees>', "Motion blur: the shutter angle, 0 to 360 (180 is a film camera's usual; default 0, off)")
  .option('--shutter-samples <n>', 'Sub-frames averaged into each blurred frame, 2 to 32 (default 8)')
  .option('--only <ids>', 'For `flair export metal`: comma-separated shader effect IDs to compile')
  .option('--verify', 'For `flair export metal` and `metal-document`: also compile the Metal with `xcrun metal` when available', false)
  .option('--json', 'For `flair export metal`: print the compile report as JSON', false)
  .action(async (targetOrShader, extraPath, outputPath, options) => {
    if (targetOrShader === 'metal') {
      try {
        const { exportMetalPackage } = await import('./export/metal.js');
        const outDir = options.out || extraPath || 'swift';
        const only = options.only
          ? String(options.only)
              .split(',')
              .map((s: string) => s.trim())
              .filter(Boolean)
          : undefined;
        const report = exportMetalPackage({
          outDir,
          ...(only ? { only } : {}),
          verify: Boolean(options.verify),
        });
        if (options.json) {
          console.log(JSON.stringify(report, null, 2));
        } else {
          console.log(
            `✅ Exported FlairEffects Swift package to ${report.outDir} (${report.compiled}/${report.total} shaders compiled: Phase 1=${report.phases[1]}, Phase 2=${report.phases[2]}, Phase 4=${report.phases[4]}${report.verifiedWithXcrun ? ', verified with xcrun metal' : ''}).`
          );
          if (!report.ok) {
            for (const eff of report.effects.filter((e) => !e.ok)) {
              console.error(`  • ${eff.id}: ${eff.errors?.map((e) => `line ${e.line}: ${e.message}`).join('; ')}`);
            }
          }
        }
        if (!report.ok) process.exit(1);
        return;
      } catch (err: any) {
        console.error(`Metal export failed: ${err.message}`);
        process.exit(1);
      }
    }

    if (targetOrShader === 'metal-document') {
      // A Flair authoring document with Metal compiled from its GLSL, for the Swift adapter to draw.
      const input = extraPath;
      if (!input) {
        console.error('Error: Please provide a document saved by Flair authoring: flair export metal-document <document.json> [output.json]');
        process.exit(1);
      }
      try {
        const { readFileSync, writeFileSync } = await import('node:fs');
        const { attachFlairMetal } = await import('./export/metal-document.js');
        const { metalToolsAvailable } = await import('./export/metal.js');
        const tools = metalToolsAvailable();
        if (!tools.ok) {
          console.error(`Error: ${tools.message}`);
          process.exit(1);
        }
        const result = attachFlairMetal(JSON.parse(readFileSync(input, 'utf8')), { verify: Boolean(options.verify) });
        if (!result.ok) {
          console.error(`Error: ${result.message}`);
          process.exit(1);
        }
        const out = options.out || outputPath;
        const text = `${JSON.stringify(result.document, null, 2)}\n`;
        if (out) {
          writeFileSync(out, text);
          console.log(`✅ Wrote ${out}: Metal for "${result.metal.description.name as string}" (${result.metal.functionName}, GLSL ${result.metal.sourceHash.slice(0, 12)}…).`);
        } else process.stdout.write(text);
        return;
      } catch (err: any) {
        console.error(`Metal document export failed: ${err.message}`);
        process.exit(1);
      }
    }

    if ((SCENE_EXPORT_FORMATS as readonly string[]).includes(targetOrShader)) {
      const sceneFile = extraPath;
      if (!sceneFile) {
        console.error(`Error: Please provide a scene JSON file to export: flair export ${targetOrShader} <scene.json> [output]`);
        process.exit(1);
      }
      await writeSceneExport(sceneFile, targetOrShader as SceneExportFormat, options.out || outputPath, { fps: options.fps });
      return;
    }

    const shaderPath = targetOrShader;
    const fullPath = path.resolve(process.cwd(), shaderPath);
    if (!fs.existsSync(fullPath)) {
      console.error(`Error: Shader file not found at: ${fullPath}`);
      process.exit(1);
    }

    if (!options.out) {
      console.error('Error: Output file path required (-o, --out <outputPath>)');
      process.exit(1);
    }

    const source = fs.readFileSync(fullPath, 'utf-8');

    let values: Record<string, ControlValue> = {};
    if (options.values) {
      try {
        if (fs.existsSync(options.values)) {
          values = JSON.parse(fs.readFileSync(options.values, 'utf-8'));
        } else {
          values = JSON.parse(options.values);
        }
      } catch (err: any) {
        console.error(`Error parsing values: ${err.message}`);
        process.exit(1);
      }
    }

    const width = parseInt(options.width, 10);
    const height = parseInt(options.height, 10);
    const fps = parseInt(options.fps, 10);
    const duration = parseFloat(options.duration);

    console.log(`Rendering ${duration}s (${duration * fps} frames at ${width}x${height}, ${fps}fps) to ${options.out}...`);

    try {
      const { exportMotionGraphic } = await import('./export/recorder.js');
      const savedPath = await exportMotionGraphic({
        source,
        values,
        outputPath: options.out,
        width,
        height,
        fps,
        duration,
        alpha: options.alpha,
        ...(options.software ? { software: true } : {}),
        transparent: options.transparent,
        background: options.background,
        pointer: options.pointer ? 'auto' : 'none',
        ...shutterFlags(options),
        onProgress: (frame, total) => {
          process.stdout.write(`\rRendering frame ${frame}/${total} (${Math.round((frame / total) * 100)}%)`);
        },
      });
      console.log(`\n✅ Successfully exported motion graphic to: ${savedPath}`);
    } catch (err: any) {
      console.error(`\nExport failed: ${err.message}`);
      process.exit(1);
    }
  });

// ==========================================
// Catalog Commands
// ==========================================
const collect = (value: string, previous: string[]) => [...previous, value];

program
  .command('effects')
  .description('List catalog effects with what they take (image, video, svg, text, mask, path) and how they answer the pointer')
  .option('--accepts <inputs>', 'Only effects that take all of these (image, video, svg, text, mask, path; comma-separated or repeated)', collect, [])
  .option('--interaction <ways>', 'Only effects that answer the pointer in one of these ways (hover, press, click, trail, pointer)', collect, [])
  .option('--category <category>', 'Only this category')
  .option('--kind <kind>', 'shader, vector, camera or timing')
  .option('--search <words>', 'Words to look for in the id, name, description and tags')
  .option('--tag <tags>', 'Only effects with every one of these tags (comma-separated or repeated; `flair tags` lists them)', collect, [])
  .option('--transparent', 'Only overlays: effects that draw over what is under them (they take a --backdrop in render)')
  .option('--swift', 'Only effects available in the FlairEffects Swift/Metal package')
  .option('--ui [type]', 'Only effects offered as UI components, or implementing a specific component type')
  .option('--json', 'Output JSON (id, name, kind, category, description, tags, inputs, presets, swiftReady)', false)
  .action(async (options) => {
    try {
      const { findEffects, effectInputs, effectUi } = await import('./catalog/index.js');
      const { effectQueryFromFlags, describeEffect } = await import('./export/effect.js');
      const effects = findEffects(effectQueryFromFlags(options));
      if (options.json) {
        console.log(JSON.stringify(effects.map((e) => ({ id: e.id, name: e.name, kind: e.kind, category: e.category, description: e.description, tags: e.tags, inputs: effectInputs(e), presets: e.presets?.map((p) => p.name) ?? [], ...(e.kind === 'shader' ? { swiftReady: true } : {}), ...(effectUi(e) ? { ui: effectUi(e)!.ui } : {}) })), null, 2));
        return;
      }
      if (!effects.length) {
        console.log('No effects match.');
        return;
      }
      for (const e of effects) console.log(describeEffect(e));
      console.log(`\n${effects.length} effect${effects.length === 1 ? '' : 's'}. Render one with: flair render <id> [--image p | --text "…" | …] -o out.mp4`);
    } catch (err: any) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  });

program
  .command('tags')
  .description('List the tags of catalog effects, each with how many effects carry it, the most used first')
  .option('--category <category>', 'Only tags of effects in this category')
  .option('--kind <kind>', 'shader, vector, camera or timing')
  .option('--search <words>', 'Only tags of effects matching these words')
  .option('--tag <tags>', 'Only tags of effects that have all of these tags too (comma-separated or repeated)', collect, [])
  .option('--limit <n>', 'Most tags to list (default all)')
  .option('--json', 'Output JSON ([{tag, count}])', false)
  .action(async (options) => {
    try {
      const { effectTags } = await import('./catalog/index.js');
      const { effectQueryFromFlags } = await import('./export/effect.js');
      const limit = options.limit === undefined ? Infinity : Number(options.limit);
      if (options.limit !== undefined && !(Number.isInteger(limit) && limit >= 1)) throw new Error(`--limit takes a whole number from 1; not "${options.limit}".`);
      const all = effectTags(effectQueryFromFlags(options));
      const tags = all.slice(0, limit);
      if (options.json) {
        console.log(JSON.stringify(tags, null, 2));
        return;
      }
      if (!tags.length) {
        console.log('No effects match.');
        return;
      }
      for (const { tag, count } of tags) console.log(`${String(count).padStart(4)}  ${tag}`);
      console.log(`\n${tags.length < all.length ? `${tags.length} of ${all.length}` : all.length} tag${all.length === 1 ? '' : 's'}. Find effects with one: flair effects --tag <tag>`);
    } catch (err: any) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  });

program
  .command('render <effect>')
  .description('Render a catalog effect, applied to a subject, to .mp4, .webm, .mov, .gif, .svg (vector effects) or .png frames')
  .option('--image <path>', 'A picture (file path or URL); repeat for effects that take two', collect, [])
  .option('--svg <path>', 'An SVG (file path, URL or markup)', collect, [])
  .option('--text <text>', 'Words, for a text effect or a text mask', collect, [])
  .option('--font <family>', 'CSS font family for --text drawn into a shader')
  .option('--weight <weight>', 'Font weight for --text drawn into a shader')
  .option('--path <d>', 'SVG path data, for a shape control', collect, [])
  .option('--video <path>', 'A video file, decoded to frames with ffmpeg', collect, [])
  .option('--preset <name>', 'A preset by name')
  .option('--set <name=value>', 'A control value (repeatable): --set uSpeed=2 --set uTint=#ff0080', collect, [])
  .option('--size <WxH>', 'Pixels, like 1280x720')
  .option('--fps <fps>', "Frames per second (default 30, or a timing effect's video's own)")
  .option('--duration <seconds>', 'Seconds (default: the effect\'s loop or play-through)')
  .option('--alpha', 'Keep transparency (webm, mov, gif, png, svg)', false)
  .option('--background <css>', 'Colour under transparent pixels without --alpha')
  .option('--backdrop <path>', 'A picture (file path or URL) drawn under an overlay effect in every frame; the frame takes its size unless --size says')
  .option('--backdrop-fit <fit>', 'How the backdrop fills the frame: cover (default), contain or fill')
  .option('--region <x,y,w,h>', 'Confine the effect to part of the frame, normalized 0-1 from the top left, like 0.5,0,0.5,1')
  .option('--no-pointer', 'Leave the pointer still (interactive effects otherwise get a scripted pointer)')
  .option('--software', 'Draw with software GL (SwiftShader) everywhere: the same frames on every machine, for golden-image tests', false)
  .option('--audio <path>', "A sound file to mux into .mp4, .webm or .mov (a timing effect leaves its video's own sound out, as it would not follow the retime)")
  .option('--shutter-angle <degrees>', "Motion blur: the shutter angle, 0 to 360 (180 is a film camera's usual; default 0, off). Not for .svg")
  .option('--shutter-samples <n>', 'Sub-frames averaged into each blurred frame, 2 to 32 (default 8); the render draws this many per frame')
  .option('-o, --out <outputPath>', 'Output: .mp4, .webm, .mov, .gif, .svg, a .png pattern (out_%04d.png) or a folder')
  .action(async (effectId, options) => {
    try {
      if (!options.out) throw new Error('Say where to write it: -o out.mp4 (or .webm, .mov, .gif, .svg, out_%04d.png, a folder/).');
      const { exportEffect, parseRegion, parseSets, parseSize, resolveEffect, subjectsFromFlags } = await import('./export/effect.js');
      const effect = resolveEffect(effectId);
      const subjects = subjectsFromFlags(options);
      const size = options.size ? parseSize(options.size) : undefined;
      const fps = options.fps === undefined ? undefined : Number(options.fps);
      if (fps !== undefined && !(fps > 0)) throw new Error(`--fps takes a positive number, not "${options.fps}".`);
      const duration = options.duration === undefined ? undefined : Number(options.duration);
      if (duration !== undefined && !(duration > 0)) throw new Error(`--duration takes seconds, more than 0, not "${options.duration}".`);
      console.log(`Rendering ${effect.id} to ${options.out}...`);
      const saved = await exportEffect(effect, {
        ...(subjects.length ? { subject: subjects } : {}),
        ...(options.preset ? { preset: options.preset } : {}),
        values: parseSets(effect, options.set),
        outputPath: options.out,
        ...(size ?? {}),
        ...(fps !== undefined ? { fps } : {}),
        ...(duration !== undefined ? { duration } : {}),
        alpha: options.alpha,
        ...(options.software ? { software: true } : {}),
        ...(options.background ? { background: options.background } : {}),
        ...(options.backdrop ? { backdrop: options.backdrop } : {}),
        ...(options.backdropFit ? { backdropFit: options.backdropFit } : {}),
        ...(options.region ? { region: parseRegion(options.region) } : {}),
        ...(options.audio ? { audio: options.audio } : {}),
        ...(options.pointer === false ? { pointer: 'none' as const } : {}),
        ...shutterFlags(options),
        onProgress: (frame, total) => {
          if (total > 1) process.stdout.write(`\rFrame ${frame}/${total} (${Math.round((frame / total) * 100)}%)`);
        },
      });
      console.log(`\nWrote ${saved}`);
    } catch (err: any) {
      console.error(`\nRender failed: ${err.message}`);
      process.exit(1);
    }
  });

// ==========================================
// Scene Directing Commands
// ==========================================
const sceneCmd = program
  .command('scene')
  .description('Direct, validate, simulate, and render multi-shot animated scenes');

sceneCmd
  .command('validate <sceneFile>')
  .description('Validate scene JSON structure, camera framing, and effect IDs')
  .action((sceneFile) => {
    const fullPath = path.resolve(process.cwd(), sceneFile);
    if (!fs.existsSync(fullPath)) {
      console.error(`Error: Scene file not found at: ${fullPath}`);
      process.exit(1);
    }

    try {
      const scene: Scene = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
      const issues = validateScene(scene);
      if (issues.length === 0) {
        console.log(`✅ Scene "${scene.name}" is valid (${scene.shots.length} shots).`);
      } else {
        console.warn(`Found ${issues.length} issue(s) in "${scene.name}":`);
        for (const iss of issues) {
          const loc = iss.shot === 0 ? 'Scene' : `Shot ${iss.shot}`;
          console.warn(`  • [${loc}] ${iss.message}`);
        }
        process.exit(1);
      }
    } catch (err: any) {
      console.error(`Error reading scene: ${err.message}`);
      process.exit(1);
    }
  });

sceneCmd
  .command('review <sceneFile>')
  .alias('preview')
  .description('Simulate scene off-screen and generate timing breakdown & diagnostic review')
  .action(async (sceneFile) => {
    const fullPath = path.resolve(process.cwd(), sceneFile);
    if (!fs.existsSync(fullPath)) {
      console.error(`Error: Scene file not found at: ${fullPath}`);
      process.exit(1);
    }

    try {
      const scene: Scene = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
      const { review } = await simulateScene(scene);
      console.log(review.markdown);
    } catch (err: any) {
      console.error(`Error reviewing scene: ${err.message}`);
      process.exit(1);
    }
  });

/** Prints what an export left out of the scene, or carries only in part. */
function printExportNotes(scene: Scene, format: SceneExportFormat) {
  printNotes(sceneExportNotes(scene, format));
}

function printNotes(notes: readonly string[]) {
  if (notes.length) console.warn(`Not carried over in full:\n${notes.map((n) => `  • ${n}`).join('\n')}`);
}

/** Exports a scene file to `format` (see `exportScene`), writes it to `out` (default `<scene name>.<ext>`), and prints its notes. */
async function writeSceneExport(sceneFile: string, format: SceneExportFormat, out: string | undefined, options: { fps?: string; reel?: string }) {
  const fullPath = path.resolve(process.cwd(), sceneFile);
  if (!fs.existsSync(fullPath)) {
    console.error(`Error: Scene file not found at: ${fullPath}`);
    process.exit(1);
  }
  try {
    const scene: Scene = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
    const { exportScene } = await import('./export/index.js');
    const result = await exportScene(scene, format, { frameRate: options.fps === undefined ? 30 : Number(options.fps), ...(options.reel !== undefined ? { reel: options.reel } : {}) });
    const destination = path.resolve(process.cwd(), out || `${scene.name || 'scene'}.${result.extension}`);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, result.content, 'utf-8');
    console.log(`✅ Successfully exported ${format === 'text-template' ? 'text template' : format.toUpperCase()} to: ${destination}`);
    if (result.template) console.log(`   ${result.template.texts.length} text layer(s), ${result.template.fields.length} editable field(s): ${result.template.fields.map((f) => f.id).join(', ') || 'none'}`);
    printNotes(result.notes);
  } catch (err: any) {
    console.error(`Error exporting scene to ${format}: ${err.message}`);
    process.exit(1);
  }
}

/**
 * Slots from `--subject slot=value`: words after `text:`, else a file or URL,
 * by its extension a video, an SVG or a picture. Local pictures and SVGs are
 * inlined as `data:` URLs so the page carries them.
 */
function sceneSubjects(given: string[], base: string): Record<string, SceneSubject> {
  const subjects: Record<string, SceneSubject> = {};
  for (const entry of given) {
    const at = entry.indexOf('=');
    if (at < 1) throw new Error(`--subject takes slot=value (like logo=./logo.png or title=text:Hello), not "${entry}".`);
    const value = entry.slice(at + 1);
    subjects[entry.slice(0, at)] = value.startsWith('text:') ? { text: value.slice(5) } : fileSubject(value, base);
  }
  return subjects;
}

/** A file or URL as a subject: by its extension a video, an SVG or a picture; local pictures and SVGs are inlined. */
function fileSubject(value: string, base: string): SceneSubject {
  const ext = path.extname(value.split('?')[0]!).toLowerCase();
  const file = path.resolve(base, value);
  const local = !/^[a-z]+:/i.test(value) && fs.existsSync(file);
  if (['.mp4', '.webm', '.mov', '.m4v'].includes(ext)) return { video: local ? pathToFileURL(file).href : value };
  if (ext === '.svg') return { svg: local ? fs.readFileSync(file, 'utf-8') : value };
  const types: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif' };
  return { image: local ? `data:${types[ext] ?? 'application/octet-stream'};base64,${fs.readFileSync(file).toString('base64')}` : value };
}

sceneCmd
  .command('render <sceneFile>')
  .description('Render a scene to .mp4, .webm, .mov, .gif or .png frames in headless Chrome')
  .option('-o, --out <outputPath>', 'Output: .mp4 (default <scene name>.mp4), .webm, .mov, .gif, a .png pattern (out_%04d.png) or a folder')
  .option('--subject <slot=value...>', 'Fill a slot: a picture, SVG or video file or URL (slot=./logo.png), or words (slot=text:Hello)')
  .option('--size <WxH>', 'Pixels, like 1280x720 (default the scene stage)')
  .option('--fps <fps>', 'Frames per second (default 30)', '30')
  .option('--start <seconds>', 'Start time in seconds (default 0)')
  .option('--duration <seconds>', 'Duration in seconds (default the rest of the scene)')
  .option('--times <seconds>', 'Render only these comma-separated moments as PNGs (like 0.5,2,4)')
  .option('--alpha', 'Keep transparency (webm, mov, gif, png)', false)
  .option('--background <css>', 'Colour under transparent pixels without --alpha')
  .option('--no-words', 'Omit shot titles and captions')
  .option('--software', 'Draw with software GL (SwiftShader) everywhere', false)
  .option('--shutter-angle <degrees>', "Motion blur: the shutter angle, 0 to 360 (180 is a film camera's usual; default 0, off)")
  .option('--shutter-samples <n>', 'Sub-frames averaged into each blurred frame, 2 to 32 (default 8)')
  .action(async (sceneFile, options) => {
    const fullPath = path.resolve(process.cwd(), sceneFile);
    if (!fs.existsSync(fullPath)) {
      console.error(`Error: Scene file not found at: ${fullPath}`);
      process.exit(1);
    }
    try {
      const scene: Scene = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
      const subjects = sceneSubjects(options.subject ?? [], path.dirname(fullPath));
      const { renderScene } = await import('./export/scene-render.js');
      const renderOpts = await sceneRenderFlagOptions(options);
      const outputPath = options.out || `${scene.name || 'scene'}.mp4`;
      const start = parseOptionalNumber('--start', options.start, (n) => n >= 0, '0 or more seconds');
      const duration = parseOptionalNumber('--duration', options.duration, (n) => n > 0, 'seconds above 0');
      const times = options.times !== undefined ? parseSeconds('--times', options.times) : undefined;
      console.log(`Rendering ${scene.name || path.basename(fullPath)} to ${outputPath}...`);
      const saved = await renderScene(scene, {
        outputPath,
        base: path.dirname(fullPath),
        ...(Object.keys(subjects).length ? { subjects } : {}),
        ...(start !== undefined ? { start } : {}),
        ...(duration !== undefined ? { duration } : {}),
        ...(times ? { times } : {}),
        ...renderOpts,
        onStep: (m) => console.log(m),
        onProgress: (frame, total) => {
          if (total > 1) process.stdout.write(`\rFrame ${frame}/${total} (${Math.round((frame / total) * 100)}%)${frame === total ? '\n' : ''}`);
        },
      });
      console.log(`Wrote ${saved}`);
    } catch (err: any) {
      console.error(`Error rendering scene: ${err.message}`);
      process.exit(1);
    }
  });

sceneCmd
  .command('html <sceneFile>')
  .description('Generate standalone interactive web player for the scene')
  .option('-o, --out <outputPath>', 'Output HTML path')
  .option('--open', 'Open generated HTML in browser', false)
  .option('--subject <slot=value...>', 'Fill a slot: a picture, SVG or video file or URL (slot=./logo.png), or words (slot=text:Hello)')
  .action(async (sceneFile, options) => {
    const fullPath = path.resolve(process.cwd(), sceneFile);
    if (!fs.existsSync(fullPath)) {
      console.error(`Error: Scene file not found at: ${fullPath}`);
      process.exit(1);
    }

    try {
      const scene: Scene = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
      const subjects = sceneSubjects(options.subject ?? [], path.dirname(fullPath));
      const htmlContent = await standaloneSceneHtml(scene, { subjects });
      const outputPath = path.resolve(
        process.cwd(),
        options.out || `${scene.name || 'scene'}.html`
      );

      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, htmlContent, 'utf-8');
      console.log(`Generated standalone scene player at: ${outputPath}`);

      if (options.open) {
        exec(`open "${outputPath}"`);
      }
    } catch (err: any) {
      console.error(`Error generating scene HTML: ${err.message}`);
      process.exit(1);
    }
  });

sceneCmd
  .command('export <sceneFile> [outFile]')
  .description(`Export a scene to another tool's format: ${SCENE_EXPORT_FORMATS.join(', ')} (text-template: editable Lottie text layers with fonts, boxes, slots and word timings)`)
  .requiredOption('-f, --format <format>', `One of ${SCENE_EXPORT_FORMATS.join(', ')}`)
  .option('-o, --out <outputPath>', 'Output file path (default <scene name>.<ext>)')
  .option('--fps <fps>', 'Target frame rate', '30')
  .option('--reel <reel>', 'Reel name identifier (edl)')
  .action(async (sceneFile, outFile, options) => {
    if (!(SCENE_EXPORT_FORMATS as readonly string[]).includes(options.format)) {
      console.error(`Error: There is no export format "${options.format}"; the formats are ${SCENE_EXPORT_FORMATS.join(', ')}.`);
      process.exit(1);
    }
    await writeSceneExport(sceneFile, options.format as SceneExportFormat, options.out || outFile, { fps: options.fps, ...(options.reel !== undefined ? { reel: options.reel } : {}) });
  });

sceneCmd
  .command('motn <sceneFile> [outFile]')
  .description('Export scene to Apple Motion ozml 4.0 XML (.motn) document')
  .option('--fps <fps>', 'Target frame rate', '30')
  .action(async (sceneFile, outFile, options) => {
    const fullPath = path.resolve(process.cwd(), sceneFile);
    if (!fs.existsSync(fullPath)) {
      console.error(`Error: Scene file not found at: ${fullPath}`);
      process.exit(1);
    }

    try {
      const scene: Scene = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
      const { exportMotn } = await import('./export/index.js');
      const xml = exportMotn(scene, { frameRate: parseInt(options.fps, 10) });
      const destination = path.resolve(
        process.cwd(),
        outFile || `${scene.name || 'scene'}.motn`
      );
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, xml, 'utf-8');
      console.log(`✅ Successfully exported Apple Motion scene to: ${destination}`);
      printExportNotes(scene, 'motn');
    } catch (err: any) {
      console.error(`Error exporting scene to .motn: ${err.message}`);
      process.exit(1);
    }
  });

sceneCmd
  .command('lottie <sceneFile> [outFile]')
  .description('Export scene vector shapes and animations to Lottie JSON')
  .option('--fps <fps>', 'Target frame rate', '30')
  .action(async (sceneFile, outFile, options) => {
    const fullPath = path.resolve(process.cwd(), sceneFile);
    if (!fs.existsSync(fullPath)) {
      console.error(`Error: Scene file not found at: ${fullPath}`);
      process.exit(1);
    }

    try {
      const scene: Scene = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
      const { exportLottie } = await import('./export/index.js');
      const animation = exportLottie(scene, { frameRate: parseInt(options.fps, 10) });
      const destination = path.resolve(
        process.cwd(),
        outFile || `${scene.name || 'scene'}.json`
      );
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, JSON.stringify(animation, null, 2), 'utf-8');
      console.log(`✅ Successfully exported Lottie animation to: ${destination}`);
      printExportNotes(scene, 'lottie');
    } catch (err: any) {
      console.error(`Error exporting scene to Lottie: ${err.message}`);
      process.exit(1);
    }
  });

sceneCmd
  .command('fcp7 <sceneFile> [outFile]')
  .description('Export scene timeline and markers to Final Cut Pro 7 XML (xmeml v4)')
  .option('--fps <fps>', 'Target frame rate', '30')
  .action(async (sceneFile, outFile, options) => {
    const fullPath = path.resolve(process.cwd(), sceneFile);
    if (!fs.existsSync(fullPath)) {
      console.error(`Error: Scene file not found at: ${fullPath}`);
      process.exit(1);
    }

    try {
      const scene: Scene = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
      const { exportFcp7Xml } = await import('./export/index.js');
      const xml = exportFcp7Xml(scene, { frameRate: parseInt(options.fps, 10) });
      const destination = path.resolve(
        process.cwd(),
        outFile || `${scene.name || 'scene'}.xml`
      );
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, xml, 'utf-8');
      console.log(`✅ Successfully exported FCP7 XML to: ${destination}`);
      printExportNotes(scene, 'fcp7');
    } catch (err: any) {
      console.error(`Error exporting scene to FCP7 XML: ${err.message}`);
      process.exit(1);
    }
  });

sceneCmd
  .command('edl <sceneFile> [outFile]')
  .description('Export scene edit decision list to standard CMX 3600 EDL')
  .option('--fps <fps>', 'Target frame rate', '30')
  .option('--reel <reel>', 'Reel name identifier', 'AX')
  .action(async (sceneFile, outFile, options) => {
    const fullPath = path.resolve(process.cwd(), sceneFile);
    if (!fs.existsSync(fullPath)) {
      console.error(`Error: Scene file not found at: ${fullPath}`);
      process.exit(1);
    }

    try {
      const scene: Scene = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
      const { exportCmx3600Edl } = await import('./export/index.js');
      const edl = exportCmx3600Edl(scene, {
        frameRate: parseInt(options.fps, 10),
        reel: options.reel,
      });
      const destination = path.resolve(
        process.cwd(),
        outFile || `${scene.name || 'scene'}.edl`
      );
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, edl, 'utf-8');
      console.log(`✅ Successfully exported CMX 3600 EDL to: ${destination}`);
      printExportNotes(scene, 'edl');
    } catch (err: any) {
      console.error(`Error exporting scene to CMX 3600 EDL: ${err.message}`);
      process.exit(1);
    }
  });


// ==========================================
// Template Commands
// ==========================================
const templateCmd = program
  .command('template')
  .description('List sequence templates and fill one into a scene');

/** A catalog template by id, or a template JSON file. */
async function loadTemplate(ref: string): Promise<SceneTemplate> {
  const { SCENE_TEMPLATES } = await import('./catalog/templates.js');
  const found = SCENE_TEMPLATES.find((t) => t.id === ref);
  if (found) return found;
  const file = path.resolve(process.cwd(), ref);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf-8'));
  throw new Error(`There is no template "${ref}" and no such file; the templates are ${SCENE_TEMPLATES.map((t) => t.id).join(', ')} (flair template list).`);
}

/**
 * A slot's value from the command line or a values file: a number for a
 * number slot, a file or URL (local files inlined) for a subject slot, else
 * the words as given.
 */
function templateValue(template: SceneTemplate, slot: string, value: unknown, base: string): TemplateValue {
  const declared = template.slots.find((s) => s.name === slot);
  if (typeof value !== 'string' || !declared) return value as TemplateValue;
  if (declared.type === 'number') return value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : value;
  if (isSubjectSlotType(declared.type) && !value.trimStart().startsWith('<') && !value.startsWith('data:')) return fileSubject(value, base);
  return value;
}

templateCmd
  .command('list')
  .description('List the catalog templates')
  .action(async () => {
    const { SCENE_TEMPLATES } = await import('./catalog/templates.js');
    for (const t of SCENE_TEMPLATES) {
      console.log(`${t.id} — ${t.name} (${t.scene.shots.length} shots)\n  ${t.description}\n  slots: ${t.slots.map((s) => `${s.name} (${s.type})`).join(', ')}`);
    }
  });

templateCmd
  .command('show <template>')
  .description("Describe a template's slots: type, label, default and range")
  .action(async (ref) => {
    try {
      const template = await loadTemplate(ref);
      console.log(`${template.name} (${template.id})\n${template.description}\n\nSlots:`);
      for (const slot of template.slots) console.log(`  • ${templateSlotSummary(slot)}`);
    } catch (err: any) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  });

templateCmd
  .command('fill <template>')
  .description('Fill a template (a catalog id or a template JSON file) with values, writing the scene JSON and optionally a standalone player')
  .option('--values <valuesFile>', 'A JSON file of values by slot name; picture paths in it are relative to it')
  .option('--set <slot=value...>', 'Set a slot: words, a #RRGGBB colour, a number, or a picture/SVG/video file or URL')
  .option('--name <name>', "The scene's name (default the template's id)")
  .option('-o, --out <sceneFile>', 'Output scene JSON path (default <name>.scene.json)')
  .option('--html <htmlFile>', 'Also write a standalone HTML player for the scene')
  .option('--render <outputPath>', 'Also render the filled scene to .mp4, .webm, .mov, .gif or .png frames')
  .option('--size <WxH>', 'Pixels for --render, like 1280x720 (default the scene stage)')
  .option('--fps <fps>', 'Frames per second for --render (default 30)', '30')
  .option('--alpha', 'Keep transparency for --render (webm, mov, gif, png)', false)
  .option('--background <css>', 'Colour under transparent pixels for --render without --alpha')
  .option('--no-words', 'Omit shot titles and captions in --render')
  .option('--software', 'Draw with software GL (SwiftShader) for --render', false)
  .option('--shutter-angle <degrees>', 'Motion blur shutter angle for --render, 0 to 360')
  .option('--shutter-samples <n>', 'Sub-frames per blurred frame for --render, 2 to 32 (default 8)')
  .option('--open', 'Open the HTML player in the browser', false)
  .action(async (ref, options) => {
    try {
      const template = await loadTemplate(ref);
      const values: TemplateValues = {};
      if (options.values) {
        const file = path.resolve(process.cwd(), options.values);
        const given = JSON.parse(fs.readFileSync(file, 'utf-8'));
        if (!given || typeof given !== 'object' || Array.isArray(given)) throw new Error(`${options.values} should hold an object of values by slot name.`);
        for (const [slot, value] of Object.entries(given)) values[slot] = templateValue(template, slot, value, path.dirname(file));
      }
      for (const entry of options.set ?? []) {
        const at = entry.indexOf('=');
        if (at < 1) throw new Error(`--set takes slot=value (like headline="Meet Nova" or product=./product.png), not "${entry}".`);
        values[entry.slice(0, at)] = templateValue(template, entry.slice(0, at), entry.slice(at + 1), process.cwd());
      }
      const result = instantiateTemplate(template, values, options.name ? { name: options.name } : {});
      if (!result.ok) {
        console.error(`Could not fill "${template.id}":`);
        for (const error of result.errors) console.error(`  • ${error}`);
        process.exit(1);
      }
      const scenePath = path.resolve(process.cwd(), options.out || `${result.scene.name}.scene.json`);
      fs.mkdirSync(path.dirname(scenePath), { recursive: true });
      fs.writeFileSync(scenePath, `${JSON.stringify(result.scene, null, 2)}\n`, 'utf-8');
      console.log(`Filled "${template.id}" into ${scenePath} (${result.scene.shots.length} shots).`);
      for (const issue of result.issues) console.warn(`  • [${issue.shot ? `Shot ${issue.shot}` : 'Scene'}] ${issue.message}`);
      if (result.openSlots.length) console.log(`Open slots for the host to fill: ${result.openSlots.join(', ')} (flair scene html --subject slot=value or flair scene render --subject slot=value).`);
      if (options.html) {
        const htmlPath = path.resolve(process.cwd(), options.html);
        fs.mkdirSync(path.dirname(htmlPath), { recursive: true });
        fs.writeFileSync(htmlPath, await standaloneSceneHtml(result.scene), 'utf-8');
        console.log(`Generated standalone scene player at: ${htmlPath}`);
        if (options.open) exec(`open "${htmlPath}"`);
      }
      if (options.render) {
        const { renderScene } = await import('./export/scene-render.js');
        const renderOpts = await sceneRenderFlagOptions(options);
        console.log(`Rendering ${result.scene.name} to ${options.render}...`);
        const saved = await renderScene(result.scene, {
          outputPath: options.render,
          base: process.cwd(),
          ...renderOpts,
          onStep: (m) => console.log(m),
          onProgress: (frame, total) => {
            if (total > 1) process.stdout.write(`\rFrame ${frame}/${total} (${Math.round((frame / total) * 100)}%)${frame === total ? '\n' : ''}`);
          },
        });
        console.log(`Rendered ${saved}`);
      }
    } catch (err: any) {
      console.error(`Error filling template: ${err.message}`);
      process.exit(1);
    }
  });

// ==========================================
// Demo videos
// ==========================================
const demoCmd = program
  .command('demo')
  .description('Demo videos of an app: a short plan (DemoVideo JSON) compiled with demoVideoScene and rendered');

function parseOptionalNumber(flag: string, text: string | undefined, valid: (n: number) => boolean, what: string): number | undefined {
  if (text === undefined) return undefined;
  const n = Number(text);
  if (text.trim() === '' || !Number.isFinite(n) || !valid(n)) throw new Error(`${flag} takes ${what}, not "${text}".`);
  return n;
}

async function sceneRenderFlagOptions(options: {
  size?: string;
  fps?: string;
  alpha?: boolean;
  background?: string;
  words?: boolean;
  software?: boolean;
  shutterAngle?: string;
  shutterSamples?: string;
}) {
  const { parseSize } = await import('./export/effect.js');
  const size = options.size ? parseSize(options.size) : undefined;
  const fps = parseOptionalNumber('--fps', options.fps, (n) => n > 0 && n <= 240, 'a number above 0 and up to 240');
  return {
    ...(size ?? {}),
    ...(fps !== undefined ? { fps } : {}),
    ...(options.alpha ? { alpha: true } : {}),
    ...(options.background ? { background: options.background } : {}),
    ...(options.words === false ? { words: false } : {}),
    ...(options.software ? { software: true } : {}),
    ...shutterFlags(options),
  };
}

/** "2,8,20" as seconds, or a sentence. */
function parseSeconds(flag: string, text: string): number[] {
  const parts = text.split(',').map((p) => p.trim()).filter(Boolean);
  const seconds = parts.map(Number);
  const bad = parts.find((p, i) => !Number.isFinite(seconds[i]) || seconds[i]! < 0);
  if (bad !== undefined || !parts.length) throw new Error(`${flag} takes seconds into the video, separated by commas (like 2,8,20), not "${text}".`);
  return seconds;
}

demoCmd
  .command('render <planFile>')
  .description('Compile a demo video plan, print its issues, shots and poster timecode, and render it in headless Chrome: the video, stills with a contact sheet, and the poster frame')
  .option('-o, --out <path>', 'The video: .mp4 (default <name>.mp4), .webm or .mov; stills are written next to it')
  .option('--stills <seconds>', 'Write these moments as PNGs next to the video (out-2s.png…), with a contact sheet (out-stills.png): --stills 2,8,20')
  .option('--poster <path>', "Write the poster frame (the plan's poster, else the first frame) as a PNG")
  .option('--no-video', 'Write only the stills and the poster, not the video')
  .option('--check', 'Only compile and check the plan: print its issues, shots and poster, render nothing', false)
  .option('--software', 'Draw with software GL (SwiftShader): the same frames on every machine', false)
  .action(async (planFile, options) => {
    try {
      const file = path.resolve(process.cwd(), planFile);
      if (!fs.existsSync(file)) throw new Error(`There is no plan at ${file}.`);
      let raw: any;
      try {
        raw = JSON.parse(fs.readFileSync(file, 'utf-8'));
      } catch (err: any) {
        throw new Error(`${path.basename(file)} is not JSON (${err.message}); give a DemoVideo: { "name", "stage", "theme", "recordings", "timeline", "poster"? }.`);
      }
      const { prepareDemoVideo, renderDemoVideo } = await import('./export/scene-render.js');
      const base = path.dirname(file);
      const plan = prepareDemoVideo(raw, base);
      const stills = options.stills ? parseSeconds('--stills', options.stills) : [];
      const out = options.out ?? `${typeof raw?.name === 'string' && raw.name ? raw.name : path.basename(file, path.extname(file))}.mp4`;
      if (options.video === false && !stills.length && !options.poster && !options.check) throw new Error('With --no-video, say what to write: --stills 2,8,20 and/or --poster poster.png.');
      const render = !options.check;
      const result = await renderDemoVideo(plan, {
        outputPath: out,
        base,
        ...(render ? {} : { video: false }),
        ...(render && options.video === false ? { video: false } : {}),
        ...(render && stills.length ? { stills } : {}),
        ...(render && options.poster ? { poster: options.poster } : {}),
        ...(options.software ? { software: true } : {}),
        onStep: (m) => console.log(m),
        onProgress: (frame, total) => process.stdout.write(`\rFrame ${frame}/${total} (${Math.round((frame / total) * 100)}%)${frame === total ? '\n' : ''}`),
      });
      const { demo } = result;
      const s = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
      console.log(`${demo.scene.name}: ${demo.shots.length} shots, ${s(demo.shots.reduce((e, x) => Math.max(e, x.startMs + x.ms), 0))} at ${demo.scene.stage?.width}×${demo.scene.stage?.height}, ${demo.fps} fps`);
      for (const [i, shot] of demo.shots.entries()) console.log(`  ${String(i + 1).padStart(2)}. ${shot.type.padEnd(8)} ${s(shot.startMs).padStart(8)} for ${s(shot.ms)}`);
      const errors = demo.issues.filter((i) => i.severity === 'error');
      const warnings = demo.issues.filter((i) => i.severity === 'warning');
      const line = (i: { shot: number; message: string }) => `  • ${i.shot ? `Shot ${i.shot}: ` : ''}${i.message}`;
      if (warnings.length) console.warn(`Warnings (${warnings.length}):\n${warnings.map(line).join('\n')}`);
      if (errors.length) {
        console.error(`Errors (${errors.length}), so nothing was rendered:\n${errors.map(line).join('\n')}`);
        process.exit(1);
      }
      console.log(`Poster: ${demo.poster.timecode} (${s(demo.poster.ms)}) at ${demo.fps} fps${result.poster ? ` → ${result.poster}` : ''}`);
      if (result.video) console.log(`Wrote ${result.video}`);
      for (const still of result.stills) console.log(`Wrote ${still.path}`);
      if (result.contactSheet) console.log(`Wrote ${result.contactSheet}`);
    } catch (err: any) {
      console.error(`\nDemo render failed: ${err.message}`);
      process.exit(1);
    }
  });

// ==========================================
// Agent Skills
// ==========================================
const skillsCmd = program
  .command('skills')
  .description('The agent skills Flair ships, for coding agents (Claude Code, Cursor…) writing code that uses Flair');

skillsCmd
  .command('list')
  .description('List the skills and what each is for')
  .action(async () => {
    const { FLAIR_SKILLS, DEFAULT_SKILLS_DIR } = await import('./skills.js');
    for (const s of FLAIR_SKILLS) console.log(`  • ${s.name}: ${s.description}`);
    console.log(`\nCopy them into this project with: flair skills install (into ${DEFAULT_SKILLS_DIR}; --dir for another folder)`);
  });

skillsCmd
  .command('install')
  .description('Copy the skills into this project, so a coding agent finds them (default .claude/skills; run it again after upgrading Flair)')
  .option('--dir <dir>', 'Folder to copy them into, relative to here', '.claude/skills')
  .option('--skill <name>', 'Only this skill (repeatable): flair-use, flair-author or flair-demo-video', collect, [])
  .action(async (options) => {
    try {
      const { installSkills, listNames } = await import('./skills.js');
      const result = installSkills({ dir: options.dir, skills: options.skill });
      const count = (status: string) => result.files.filter((f) => f.status === status).length;
      console.log(`Installed ${listNames(result.skills)} into ${result.dir}: ${count('added')} added, ${count('updated')} updated, ${count('unchanged')} unchanged.`);
    } catch (err: any) {
      console.error(`Error installing skills: ${err.message}`);
      process.exit(1);
    }
  });

program.parse(process.argv);
