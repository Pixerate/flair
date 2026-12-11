/**
 * Shaders: Shadertoy-style WebGL2 fragment shaders for the browser.
 *
 * - Source and controls: `parseControls`, `controlValue`, `coerceControlValue`,
 *   `withBackgroundOpacity` (a background opacity for shaders with a background colour).
 * - Image controls: `sampler2D` uniforms load images through `TextureCache`.
 * - Compiling and drawing: `compileShader`, `drawFrame`, `wrapSource`.
 * - Running shaders: `ShaderRenderer` (a live preview), `ThumbnailPool`
 *   (many animated thumbnails on one context), `ShaderFrames` (frames at
 *   exact times, off screen).
 * - Inputs: the pointer (`PointerTracker`), sound (`AudioAnalysis`,
 *   `LiveAudio`, `analyseAudioBuffer`) and scrolling (`ScrollTracker`).
 * - Colour LUTs: `parseCubeLut`, `cubeLutImage` and `cubeLutDataUrl` turn a
 *   `.cube` file into the LUT image `image-lut-grade` reads.
 * - Output: `recordGif`, `standaloneHtml`.
 *
 * @packageDocumentation
 */

export {
  describeInstances,
  INSTANCE_FIELD_COMPONENTS,
  instanceData,
  InstanceStore,
  instancesProblem,
  MAX_INSTANCE_FIELDS,
  orphanedFieldErrors,
  packInstanceItems,
  requireInstancesControl,
  resolveInstanceCountFromControls,
  splitShaderStages,
  type InstanceFieldDef,
  type InstanceFieldType,
  type InstanceItem,
  type InstanceLayout,
  type LiveInstanceBuffer,
  type SplitShaderStages,
} from "./instances.js";
export {
  checkControlValue,
  coerceControlValue,
  componentCount,
  controlValue,
  describeValue,
  hexToRgb,
  parseColor,
  humanise,
  imageUrls,
  isImageUrl,
  parseControls,
  rgbToHex,
  type ControlCheck,
  type ControlDef,
  type ControlType,
  type ControlValue,
  type TextureSettings,
} from "./controls.js";
export { BACKGROUND_OPACITY_CONTROL, takesBackgroundOpacity, withBackgroundOpacity } from "./background.js";
export {
  applyTextureSettings,
  ImageLoadError,
  isSvgUrl,
  loadImage,
  loadImageSource,
  preloadImages,
  releaseImages,
  seekVideo,
  sizeSvg,
  SVG_EDGE,
  TextureCache,
  type LiveSource,
  type TextureSource,
} from "./textures.js";
export {
  BUILTIN_UNIFORMS,
  compileShader,
  createContext,
  premultiplyOutput,
  drawFrame,
  formatCompileError,
  parseCompileLog,
  resetGlCaches,
  ShaderCompileError,
  VERTEX_SOURCE,
  wrapInstancedFragmentSource,
  wrapInstancedVertexSource,
  wrapSource,
  type CompiledShader,
  type CompileError,
  type CompileResult,
  type FrameState,
} from "./program.js";
export {
  ShaderRenderer,
  type CompileStatus,
  type RendererStats,
  type ShaderRendererOptions,
} from "./renderer.js";
export {
  registerThumbnail,
  sharedThumbnailPool,
  ThumbnailPool,
  type ThumbnailHandle,
  type ThumbnailOptions,
  type ThumbnailPoolOptions,
} from "./thumbnails.js";
export {
  controlSchema,
  controlsSchema,
  controlUnit,
  CSS_COLOR_PATTERN,
  IMAGE_URL_PATTERN,
  JSON_SCHEMA_DIALECT,
  type JsonSchema,
  type SchemaOptions,
} from "./schema.js";
export {
  ShaderFrames,
  type FramePixels,
  type FramesCanvas,
  type RenderOptions,
  type ShaderFramesOptions,
} from "./frames.js";
export {
  PassCompileError,
  ShaderPipeline,
  type FloatPicture,
  type PassInput,
  type PipelineFormat,
  type PipelinePass,
  type PipelineMask,
  type ShaderPipelineOptions,
} from "./pipeline.js";
export {
  clicksUniform,
  HOVER_SECONDS,
  MAX_CLICKS,
  MAX_TRAIL,
  PointerTracker,
  TRAIL_SECONDS,
  trailUniform,
  type ShaderClick,
} from "./pointer.js";
export {
  MAX_PATH_POINTS,
  PATH_FITS,
  pathPlacement,
  pathProblem,
  pathTexture,
  type PathFit,
  type PathTexture,
  type PathValue,
} from "./path.js";
export {
  analyseAudioBuffer,
  AUDIO_BANDS,
  AudioAnalysis,
  fft,
  frequencyData,
  LiveAudio,
  rmsLevel,
  sharedAudioContext,
  SPECTRUM_BINS,
  type AudioAnalysisOptions,
  type AudioBufferAnalysis,
  type AudioBufferAnalysisOptions,
  type AudioFrame,
  type AudioSamples,
  type AudioSource,
} from "./audio.js";
export { SCROLL_SETTLE, SCROLL_SMOOTHING, ScrollTracker, viewportProgress } from "./scroll.js";
export { recordGif, type GifOptions } from "./gif.js";
export { standaloneHtml, type StandaloneOptions } from "./standalone.js";
export {
  type BlendMode,
  type ColorRgba,
  ALL_BLEND_MODES,
  blendRgba,
  getGlslBlendFunction,
} from "./blend.js";
export {
  type TransitionType,
  type TransitionOptions,
  type LinearWipeOptions,
  type RadialIrisOptions,
  type BlockDissolveOptions,
  type GridWipeOptions,
  type GlassWipeOptions,
  type TwisterOptions,
  type LightLeakOptions,
  type CrossZoomOptions,
  type Cube3dOptions,
  type PushOptions,
  type DipToColorOptions,
  type TransitionSample,
  ALL_TRANSITION_TYPES,
  sampleTransition,
  blendTransitionPixel,
  getTransitionGLSL,
} from "./transition.js";
export {
  type ColorRGB,
  type ColorRGBA,
  type ColorSpace,
  type AscCdl,
  type LiftGammaGain,
  srgbToLinear,
  linearToSrgb,
  srgbToLinearRgb,
  linearRgbToSrgb,
  linearSrgbToOklab,
  oklabToLinearSrgb,
  srgbToOklab,
  oklabToSrgb,
  oklabToOklch,
  oklchToOklab,
  interpolateOklab,
  interpolateOklch,
  convertColorSpace,
  applyAscCdl,
  applyLiftGammaGain,
  applyVibrance,
  getWhiteBalanceGains,
  getOklabGLSL,
  getColorGradingGLSL,
} from "./color.js";


export {
  applyCubeLut,
  cubeLutDataUrl,
  cubeLutImage,
  lutImageDataUrl,
  MAX_CUBE_3D_SIZE,
  MAX_LUT_IMAGE_SIZE,
  parseCubeLut,
  type CubeLut,
  type LutImage,
} from "./lut.js";
