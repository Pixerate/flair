/**
 * Node-only tools: rendering a shader, or a catalog effect applied to a
 * picture, video, SVG, words or a path, to MP4, WebM, MOV, GIF, PNG frames
 * or (vector effects) animated SVG, through headless Chrome (and ffmpeg for
 * video); scenes (a demo video's among them) to video, GIF or PNG frames
 * with `renderScene`. Kept out of the main entry so it stays browser-safe.
 *
 * @packageDocumentation
 */

export {
  BACKDROP_FITS,
  chromeArgs,
  exportMotionGraphic,
  findChrome,
  ffmpegPath,
  planOutput,
  runRender,
  type BackdropFit,
  type ExportOptions,
  type OutputFormat,
  type OutputPlan,
  type PointerMode,
  type RenderJob,
} from "./export/recorder.js";
export {
  planSceneRender,
  prepareDemoVideo,
  renderDemoVideo,
  renderScene,
  type DemoRenderOptions,
  type DemoRenderResult,
  type SceneRenderOptions,
  type SceneRenderPlan,
} from "./export/scene-render.js";
export {
  backdropSize,
  checkRegion,
  effectFrameSize,
  exportEffect,
  exportEffectBuffer,
  imageNaturalSize,
  nodeSubjectValues,
  probeVideo,
  vectorTimeline,
  videoSeconds,
  type EffectBufferBackdrop,
  type EffectBufferExportOptions,
  type EffectBufferExportResult,
  type EffectBufferSubject,
  type EffectExportOptions,
  type EffectRegion,
  type NodeSubject,
  type NodeSubjectValues,
  type VideoProbe,
} from "./export/effect.js";
export { checkShutter, FrameAverager, shutterTimes, DEFAULT_SHUTTER_SAMPLES, type Shutter, type ShutterOptions } from "./export/shutter.js";
export {
  DEFAULT_SKILLS_DIR,
  FLAIR_SKILLS,
  installSkills,
  skillsSource,
  type FlairSkillName,
  type InstalledSkillFile,
  type InstalledSkills,
  type InstallSkillsOptions,
} from "./skills.js";
export { attachFlairMetal, documentGlsl, flairSourceHash, type AttachFlairMetalResult, type FlairMetalBlock } from "./export/metal-document.js";
export {
  compileShaderToMetal,
  effectMetalPhase,
  exportMetalPackage,
  FLAIR_METAL_BUILTIN_BYTE_LENGTH,
  generateSwiftEffectStruct,
  glslangPath,
  metalFunctionName,
  metalHashHeader,
  metalToolsAvailable,
  metalUniformLayout,
  packMetalUniforms,
  parseGlslangLog,
  spirvCrossPath,
  swiftIdentifier,
  swiftPropertyName,
  swiftTypeName,
  wrapMetalSource,
  xcrunMetalPath,
  type CompileMetalOptions,
  type CompileMetalResult,
  type ExportMetalPackageOptions,
  type MetalEffectPhase,
  type MetalEffectReport,
  type MetalExportReport,
  type MetalFrameState,
  type MetalSamplerField,
  type MetalToolchainStatus,
  type MetalUniformField,
  type MetalUniformLayout,
} from "./export/metal.js";
