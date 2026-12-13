/**
 * Procedural WebGL Fragment Shader Transitions & CPU Compositing.
 * Inspired by professional NLE/After Effects/EffectCraft transitions:
 * Linear Wipe, Radial Iris, Block Dissolve, Grid Wipe, Glass Wipe,
 * Twister, Light Leak, Cross Zoom, Push, Dip to Colour, and 3D Cube/Flip/Door/Swing.
 */

export type TransitionType =
  | 'linearWipe'
  | 'radialIris'
  | 'blockDissolve'
  | 'gridWipe'
  | 'glassWipe'
  | 'twister'
  | 'lightLeak'
  | 'crossZoom'
  | 'cube3d'
  | 'push'
  | 'dipToColor';

export const ALL_TRANSITION_TYPES: readonly TransitionType[] = [
  'linearWipe',
  'radialIris',
  'blockDissolve',
  'gridWipe',
  'glassWipe',
  'twister',
  'lightLeak',
  'crossZoom',
  'cube3d',
  'push',
  'dipToColor',
];

export interface LinearWipeOptions {
  /** Angle in degrees clockwise from right (0 = left-to-right, 90 = top-to-bottom). Default: 0 */
  angle?: number;
  /** Feather softness width [0..1]. Default: 0.1 */
  feather?: number;
}

export interface RadialIrisOptions {
  /** Center point in normalized UV coordinates [0..1]. Default: [0.5, 0.5] */
  center?: [number, number];
  /** Geometric iris shape. Default: 'circle' */
  shape?: 'circle' | 'box' | 'diamond';
  /** Feather softness [0..1]. Default: 0.1 */
  feather?: number;
}

export interface BlockDissolveOptions {
  /** Block cell count along width. Default: 32 */
  blockCount?: number;
  /** Pseudo-random seed integer. Default: 1337 */
  seed?: number;
  /** Softness of dissolve per block. Default: 0.05 */
  feather?: number;
}

export interface GridWipeOptions {
  /** Number of grid cells [x, y]. Default: [16, 10] */
  gridSize?: [number, number];
  /** Order in which cells wipe: 'ltr' | 'diagonal' | 'radial' | 'random'. Default: 'diagonal' */
  order?: 'ltr' | 'diagonal' | 'radial' | 'random';
}

export interface GlassWipeOptions {
  /** Angle in degrees. Default: 45 */
  angle?: number;
  /** Wave displacement amplitude. Default: 0.08 */
  amplitude?: number;
  /** Wave frequency. Default: 12.0 */
  frequency?: number;
}

export interface TwisterOptions {
  /** Maximum twist angle in radians. Default: Math.PI * 2 */
  twist?: number;
  /** Center of swirl. Default: [0.5, 0.5] */
  center?: [number, number];
}

export interface LightLeakOptions {
  /** Leak tint RGB [0..1]. Default: [1.0, 0.85, 0.6] (warm golden light) */
  color?: [number, number, number];
  /** Peak intensity of light bloom at progress 0.5. Default: 1.5 */
  intensity?: number;
}

export interface CrossZoomOptions {
  /** Zoom strength. Default: 0.3 */
  strength?: number;
  /** Center of zoom. Default: [0.5, 0.5] */
  center?: [number, number];
}

/**
 * Options for the `cube3d` transition. They apply to the CPU sampler ({@link sampleTransition});
 * the library GLSL from `getTransitionGLSL('cube3d')` is fixed to the default cube mode turning left
 * (perspective 0.55, zoom-out 0.25, shadow 0.5) and leaves uncovered pixels transparent, matching the
 * sampler's `coverage: 0`. The catalog effect `transition-cube-spin` exposes every option as a control.
 */
export interface Cube3dOptions {
  /** 3D transition style. Default: 'cube' */
  mode?: 'cube' | 'flip' | 'door' | 'swing';
  /**
   * Direction picture A leaves in (v runs bottom-up, so 'up' is toward the top of the frame).
   * In 'door' mode the doors open symmetrically, so 'left'/'right' look alike, as do 'up'/'down'.
   * Default: 'left'
   */
  direction?: 'left' | 'right' | 'up' | 'down';
  /** Perspective strength [0..1]. Default: 0.55 */
  perspective?: number;
  /** Midpoint pullback [0..0.6]. Default: 0.25 */
  zoomOut?: number;
  /** Shading strength on angled faces [0..1]. Default: 0.5 */
  shadow?: number;
}

export interface PushOptions {
  /** Direction the outgoing scene moves toward. Default: 'left' */
  direction?: 'left' | 'right' | 'up' | 'down';
  /** Easing from linear (0) to smooth (1). Default: 0.7 */
  ease?: number;
  /** Gap width between outgoing and incoming scenes [0..0.1]. Default: 0 */
  gap?: number;
  /** Gap colour RGB [0..1]. Default: [0, 0, 0] */
  gapColor?: [number, number, number];
}

export interface DipToColorOptions {
  /** Dip colour RGB [0..1]. Default: [0, 0, 0] */
  color?: [number, number, number];
  /** Fraction of the transition spent holding on the solid colour [0..0.8]. Default: 0.12 (the catalog's `transition-dip` default) */
  hold?: number;
  /** Shape of the dip curve. Default: 'smooth' */
  curve?: 'smooth' | 'linear' | 'flash';
}

export type TransitionOptions =
  | LinearWipeOptions
  | RadialIrisOptions
  | BlockDissolveOptions
  | GridWipeOptions
  | GlassWipeOptions
  | TwisterOptions
  | LightLeakOptions
  | CrossZoomOptions
  | Cube3dOptions
  | PushOptions
  | DipToColorOptions;

export interface TransitionSample {
  /** Weight of scene B in [0..1] (0 = fully A, 1 = fully B). */
  weight: number;
  /** Sample coordinate for scene A [u, v]. */
  uvA: [number, number];
  /** Sample coordinate for scene B [u, v]. */
  uvB: [number, number];
  /** Additive color light bloom [r, g, b]. */
  additive: [number, number, number];
  /** Optional face shading multiplier [0..1] (defaults to 1). */
  shade?: number;
  /** Optional geometric quad coverage [0..1] (defaults to 1). */
  coverage?: number;
  /** Optional solid-colour fill [r, g, b, amount] mixed over the A/B blend. */
  fill?: [number, number, number, number];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (Math.abs(edge1 - edge0) < 1e-7) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** 2D integer spatial hash for block dissolve and random grid wipes */
function hash2d(x: number, y: number, seed: number): number {
  let n = (x * 374761393 + y * 668265263 + seed * 362827313) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/**
 * Evaluates the transition at a given UV coordinate and progress [0..1].
 * Returns displaced UVs, B weight, and any additive optical bloom.
 *
 * `push` and `dipToColor` take their options here (`PushOptions`, `DipToColorOptions`), but cover
 * less than the catalog's `transition-push` and `transition-dip` effects: `push` only pushes (no
 * slide or split modes, no motion blur, and its gap is a fraction of the moving axis rather than
 * of the shorter side), and `dipToColor` has no flash highlight.
 */
export function sampleTransition(
  type: TransitionType,
  uv: [number, number],
  progress: number,
  options?: TransitionOptions
): TransitionSample {
  const p = clamp01(progress);
  const u = uv[0];
  const v = uv[1];

  switch (type) {
    case 'linearWipe': {
      const opts = (options as LinearWipeOptions) || {};
      const deg = opts.angle ?? 0;
      const feather = Math.max(1e-4, opts.feather ?? 0.1);
      const rad = (deg * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);

      // Project UV onto normal vector centered at 0.5
      // Max projection span along unit square is sqrt(2) * 0.5
      const proj = (u - 0.5) * dx + (v - 0.5) * dy;
      // Map progress [0, 1] across projected range [-0.707, 0.707]
      const span = Math.abs(dx) + Math.abs(dy); // exact bounding box projection span
      const halfSpan = span * 0.5;
      const edge = -halfSpan - feather + p * (span + 2 * feather);
      const weight = 1 - smoothstep(edge - feather * 0.5, edge + feather * 0.5, proj);

      return { weight, uvA: [u, v], uvB: [u, v], additive: [0, 0, 0] };
    }

    case 'radialIris': {
      const opts = (options as RadialIrisOptions) || {};
      const center = opts.center ?? [0.5, 0.5];
      const shape = opts.shape ?? 'circle';
      const feather = Math.max(1e-4, opts.feather ?? 0.1);

      const du = u - center[0];
      const dv = v - center[1];
      let dist = 0;
      let maxDist = 1;

      if (shape === 'circle') {
        dist = Math.sqrt(du * du + dv * dv);
        // Corner distance from center
        const cdu = Math.max(center[0], 1 - center[0]);
        const cdv = Math.max(center[1], 1 - center[1]);
        maxDist = Math.sqrt(cdu * cdu + cdv * cdv);
      } else if (shape === 'box') {
        dist = Math.max(Math.abs(du), Math.abs(dv));
        maxDist = Math.max(center[0], 1 - center[0], center[1], 1 - center[1]);
      } else {
        // diamond
        dist = Math.abs(du) + Math.abs(dv);
        const cdu = Math.max(center[0], 1 - center[0]);
        const cdv = Math.max(center[1], 1 - center[1]);
        maxDist = cdu + cdv;
      }

      const radius = p * (maxDist + feather);
      const weight = 1 - smoothstep(radius - feather, radius, dist);

      return { weight, uvA: [u, v], uvB: [u, v], additive: [0, 0, 0] };
    }

    case 'blockDissolve': {
      const opts = (options as BlockDissolveOptions) || {};
      const count = opts.blockCount ?? 32;
      const seed = opts.seed ?? 1337;
      const feather = Math.max(1e-4, opts.feather ?? 0.05);

      const bx = Math.floor(u * count);
      const by = Math.floor(v * count);
      const h = hash2d(bx, by, seed);

      // A block switches as p passes its h, from h to h + feather, so none has switched at 0 and all have by 1.
      const edge = p * (1 + feather);
      const weight = smoothstep(h, h + feather, edge);

      return { weight, uvA: [u, v], uvB: [u, v], additive: [0, 0, 0] };
    }

    case 'gridWipe': {
      const opts = (options as GridWipeOptions) || {};
      const [cols, rows] = opts.gridSize ?? [16, 10];
      const order = opts.order ?? 'diagonal';

      const cx = Math.floor(u * cols);
      const cy = Math.floor(v * rows);

      let cellRank = 0;
      if (order === 'ltr') {
        cellRank = (cx + cy * cols) / (cols * rows);
      } else if (order === 'diagonal') {
        cellRank = (cx / (cols - 1 || 1) + cy / (rows - 1 || 1)) * 0.5;
      } else if (order === 'radial') {
        const nx = (cx + 0.5) / cols - 0.5;
        const ny = (cy + 0.5) / rows - 0.5;
        cellRank = Math.sqrt(nx * nx + ny * ny) * Math.SQRT2;
      } else {
        cellRank = hash2d(cx, cy, 42);
      }

      const width = 0.15;
      const weight = smoothstep(cellRank - width, cellRank + width, p * (1 + 2 * width) - width);

      return { weight, uvA: [u, v], uvB: [u, v], additive: [0, 0, 0] };
    }

    case 'glassWipe': {
      const opts = (options as GlassWipeOptions) || {};
      const deg = opts.angle ?? 45;
      const amp = opts.amplitude ?? 0.08;
      const freq = opts.frequency ?? 12.0;

      const rad = (deg * Math.PI) / 180;
      const nx = Math.cos(rad);
      const ny = Math.sin(rad);

      // Distance along sweep line
      const sweep = (u - 0.5) * nx + (v - 0.5) * ny;
      const waveCenter = (p - 0.5) * 1.6;
      const waveDist = sweep - waveCenter;

      // Bell curve packet around the wavefront with non-zero peak at the wavefront
      const envelope = Math.exp(-waveDist * waveDist * 30);
      const disp = Math.cos(waveDist * freq) * amp * envelope;

      const uvA: [number, number] = [clamp01(u + disp * ny), clamp01(v - disp * nx)];
      const uvB: [number, number] = [clamp01(u - disp * ny), clamp01(v + disp * nx)];
      const weight = 1 - smoothstep(-0.1, 0.1, waveDist);

      return { weight, uvA, uvB, additive: [0, 0, 0] };
    }

    case 'twister': {
      const opts = (options as TwisterOptions) || {};
      const maxTwist = opts.twist ?? Math.PI * 2;
      const center = opts.center ?? [0.5, 0.5];

      const du = u - center[0];
      const dv = v - center[1];
      const dist = Math.sqrt(du * du + dv * dv);

      // Twist angle peaks at progress 0.5
      const angle = (1 - Math.cos(p * Math.PI * 2)) * 0.5 * maxTwist * Math.max(0, 1 - dist);

      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const ru = du * cosA - dv * sinA + center[0];
      const rv = du * sinA + dv * cosA + center[1];

      const weight = smoothstep(0.4, 0.6, p);
      return {
        weight,
        uvA: [clamp01(ru), clamp01(rv)],
        uvB: [clamp01(ru), clamp01(rv)],
        additive: [0, 0, 0],
      };
    }

    case 'lightLeak': {
      const opts = (options as LightLeakOptions) || {};
      const color = opts.color ?? [1.0, 0.85, 0.6];
      const intensity = opts.intensity ?? 1.5;

      // Light flash peaks symmetrically at progress 0.5
      const peak = Math.sin(p * Math.PI);
      const leak = Math.pow(peak, 3) * intensity;
      const additive: [number, number, number] = [
        color[0] * leak,
        color[1] * leak,
        color[2] * leak,
      ];

      const weight = smoothstep(0.3, 0.7, p);
      return { weight, uvA: [u, v], uvB: [u, v], additive };
    }

    case 'crossZoom': {
      const opts = (options as CrossZoomOptions) || {};
      const str = opts.strength ?? 0.3;
      const center = opts.center ?? [0.5, 0.5];

      const du = u - center[0];
      const dv = v - center[1];

      // Zoom in on A up to 0.5, zoom out on B from 0.5 to 1.0
      const zoomA = 1 + p * str;
      const zoomB = 1 + (1 - p) * str;

      const uvA: [number, number] = [
        clamp01(center[0] + du / zoomA),
        clamp01(center[1] + dv / zoomA),
      ];
      const uvB: [number, number] = [
        clamp01(center[0] + du / zoomB),
        clamp01(center[1] + dv / zoomB),
      ];

      const weight = smoothstep(0.4, 0.6, p);
      return { weight, uvA, uvB, additive: [0, 0, 0] };
    }

    case 'cube3d': {
      const opts = (options as Cube3dOptions) || {};
      const mode = opts.mode ?? 'cube';
      const dir = opts.direction ?? 'left';
      const perspective = clamp01(opts.perspective ?? 0.55);
      const zoomOut = Math.max(0, Math.min(0.6, opts.zoomOut ?? 0.25));
      const shadow = clamp01(opts.shadow ?? 0.5);

      if (p <= 0) return { weight: 0, uvA: [u, v], uvB: [u, v], additive: [0, 0, 0], shade: 1, coverage: 1 };
      if (p >= 1) return { weight: 1, uvA: [u, v], uvB: [u, v], additive: [0, 0, 0], shade: 1, coverage: 1 };

      const D = 8.0 - (8.0 - 1.4) * perspective;
      const zOff = zoomOut * Math.sin(Math.PI * p) * D;
      const vertical = dir === 'up' || dir === 'down';
      // Vertical directions swap u and v (a mirror), so their turn sign is flipped: 'up' moves A toward
      // +v, the top of the frame (v runs bottom-up, like fragCoord.y).
      const s = dir === 'left' || dir === 'down' ? 1 : -1;
      // Back faces of the doors (door and swing modes) are dimmed, as seen from behind.
      const backDim = 1 - shadow * 0.45;

      const rx = (vertical ? v : u) - 0.5;
      const ry = (vertical ? u : v) - 0.5;
      const rd: [number, number, number] = [rx, ry, D];

      type Hit = { t: number; uq: number; vq: number; shade: number; back: boolean };
      const hitQuad = (
        cx: number, cy: number, cz: number,
        ux: number, uy: number, uz: number,
        vx: number, vy: number, vz: number,
        nx: number, ny: number, nz: number,
        hw: number, hh: number,
        twoSided: boolean
      ): Hit | null => {
        const denom = rd[0] * nx + rd[1] * ny + rd[2] * nz;
        if (Math.abs(denom) < 1e-6) return null;
        if (!twoSided && denom > 0) return null;
        const t = ((cx - 0) * nx + (cy - 0) * ny + (cz - (-D)) * nz) / denom;
        if (t <= 0) return null;
        const px = t * rd[0] - cx;
        const py = t * rd[1] - cy;
        const pz = -D + t * rd[2] - cz;
        const lx = (px * ux + py * uy + pz * uz) / hw;
        const ly = (px * vx + py * vy + pz * vz) / hh;
        if (Math.abs(lx) > 1 || Math.abs(ly) > 1) return null;
        const facing = Math.abs(nz);
        const sh = 1 - shadow * (1 - facing) * 0.65;
        return { t, uq: lx * 0.5 + 0.5, vq: ly * 0.5 + 0.5, shade: sh, back: denom > 0 };
      };

      const toUv = (uq: number, vq: number): [number, number] =>
        vertical ? [clamp01(vq), clamp01(uq)] : [clamp01(uq), clamp01(vq)];

      if (mode === 'cube') {
        const a = p * Math.PI * 0.5 * s;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const pivotZ = 0.5 + zOff;
        // Face A: initial offset (0, 0, -0.5), U=(1,0,0), N=(0,0,-1)
        const hA = hitQuad(
          -0.5 * sa, 0, pivotZ - 0.5 * ca,
          ca, 0, -sa,
          0, 1, 0,
          -sa, 0, -ca,
          0.5, 0.5,
          false
        );
        // Face B: initial offset (0.5*s, 0, 0), U=(0,0,s), N=(s,0,0)
        const hB = hitQuad(
          0.5 * s * ca, 0, pivotZ - 0.5 * s * sa,
          s * sa, 0, s * ca,
          0, 1, 0,
          s * ca, 0, -s * sa,
          0.5, 0.5,
          false
        );
        if (hA && (!hB || hA.t <= hB.t)) {
          return { weight: 0, uvA: toUv(hA.uq, hA.vq), uvB: [u, v], additive: [0, 0, 0], shade: hA.shade, coverage: 1 };
        }
        if (hB) {
          return { weight: 1, uvA: [u, v], uvB: toUv(hB.uq, hB.vq), additive: [0, 0, 0], shade: hB.shade, coverage: 1 };
        }
        return { weight: 0, uvA: [u, v], uvB: [u, v], additive: [0, 0, 0], shade: 1, coverage: 0 };
      }

      if (mode === 'flip') {
        const a = p * Math.PI * s;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const nx = -sa;
        const nz = -ca;
        const denom = rd[0] * nx + rd[2] * nz;
        const h = hitQuad(0, 0, zOff, ca, 0, -sa, 0, 1, 0, nx, 0, nz, 0.5, 0.5, true);
        if (!h) {
          return { weight: 0, uvA: [u, v], uvB: [u, v], additive: [0, 0, 0], shade: 1, coverage: 0 };
        }
        if (denom <= 0) {
          return { weight: 0, uvA: toUv(h.uq, h.vq), uvB: [u, v], additive: [0, 0, 0], shade: h.shade, coverage: 1 };
        }
        return { weight: 1, uvA: [u, v], uvB: toUv(1 - h.uq, h.vq), additive: [0, 0, 0], shade: h.shade, coverage: 1 };
      }

      if (mode === 'door') {
        const a = p * Math.PI * 0.5;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        // Left door hinged at (-0.5, 0, zOff), swings toward -Z
        const hL = hitQuad(
          -0.5 + 0.25 * ca, 0, zOff - 0.25 * sa,
          ca, 0, -sa,
          0, 1, 0,
          -sa, 0, -ca,
          0.25, 0.5,
          true
        );
        // Right door hinged at (+0.5, 0, zOff), swings toward -Z
        const hR = hitQuad(
          0.5 - 0.25 * ca, 0, zOff - 0.25 * sa,
          ca, 0, sa,
          0, 1, 0,
          sa, 0, -ca,
          0.25, 0.5,
          true
        );
        const hA = hL && (!hR || hL.t <= hR.t) ? { h: hL, isLeft: true } : hR ? { h: hR, isLeft: false } : null;
        if (hA) {
          const uq = hA.isLeft ? hA.h.uq * 0.5 : 0.5 + hA.h.uq * 0.5;
          const shade = hA.h.back ? hA.h.shade * backDim : hA.h.shade;
          return { weight: 0, uvA: toUv(uq, hA.h.vq), uvB: [u, v], additive: [0, 0, 0], shade, coverage: 1 };
        }
        const hB = hitQuad(0, 0, zOff, 1, 0, 0, 0, 1, 0, 0, 0, -1, 0.5, 0.5, false);
        if (hB) {
          const seamShadow = 1 - shadow * 0.35 * Math.sin(Math.PI * p) * Math.exp(-Math.abs(hB.uq - 0.5) * 8);
          return { weight: 1, uvA: [u, v], uvB: toUv(hB.uq, hB.vq), additive: [0, 0, 0], shade: seamShadow, coverage: 1 };
        }
        return { weight: 1, uvA: [u, v], uvB: [u, v], additive: [0, 0, 0], shade: 1, coverage: 0 };
      }

      // mode === 'swing': B swings in from 90° at edge -0.5*s to 0° flat over A
      const a = (1 - p) * Math.PI * 0.5;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const hinge = -0.5 * s;
      const hB = hitQuad(
        hinge + 0.5 * s * ca, 0, zOff - 0.5 * sa,
        ca, 0, -s * sa,
        0, 1, 0,
        -s * sa, 0, -ca,
        0.5, 0.5,
        true
      );
      if (hB) {
        const shade = hB.back ? hB.shade * backDim : hB.shade;
        return { weight: 1, uvA: [u, v], uvB: toUv(hB.uq, hB.vq), additive: [0, 0, 0], shade, coverage: 1 };
      }
      const hA = hitQuad(0, 0, zOff, 1, 0, 0, 0, 1, 0, 0, 0, -1, 0.5, 0.5, false);
      if (hA) {
        const castShadow = 1 - shadow * 0.4 * Math.sin(Math.PI * p) * Math.exp(-Math.max(0, (hA.uq - 0.5) * s + 0.5) * 4);
        return { weight: 0, uvA: toUv(hA.uq, hA.vq), uvB: [u, v], additive: [0, 0, 0], shade: castShadow, coverage: 1 };
      }
      return { weight: 0, uvA: [u, v], uvB: [u, v], additive: [0, 0, 0], shade: 1, coverage: 0 };
    }

    case 'push': {
      const opts = (options as PushOptions) || {};
      const dir = opts.direction ?? 'left';
      const ease = clamp01(opts.ease ?? 0.7);
      const gap = Math.max(0, Math.min(0.1, opts.gap ?? 0));
      const gapColor = opts.gapColor ?? [0, 0, 0];

      const s = p * p * (3 - 2 * p);
      const t = p + (s - p) * ease;
      const shift = t * (1 + gap);

      let weight = 0;
      let fillAmount = 0;
      let uvA: [number, number] = [u, v];
      let uvB: [number, number] = [u, v];

      if (dir === 'left' || dir === 'down') {
        const coord = dir === 'left' ? u : v;
        const seamA = 1 - shift;
        const seamB = seamA + gap;
        if (coord < seamA || (t === 0 && coord <= seamA)) {
          weight = 0;
        } else if (coord < seamB) {
          fillAmount = 1;
        } else {
          weight = 1;
        }
        uvA = dir === 'left' ? [clamp01(u + shift), v] : [u, clamp01(v + shift)];
        uvB = dir === 'left' ? [clamp01(u - seamB), v] : [u, clamp01(v - seamB)];
      } else {
        const coord = dir === 'right' ? u : v;
        const seamB = shift - gap;
        const seamA = shift;
        if (coord < seamB) {
          weight = 1;
        } else if (coord < seamA) {
          fillAmount = 1;
        } else {
          weight = 0;
        }
        uvA = dir === 'right' ? [clamp01(u - shift), v] : [u, clamp01(v - shift)];
        uvB = dir === 'right' ? [clamp01(u + (1 - seamB)), v] : [u, clamp01(v + (1 - seamB))];
      }

      const sample: TransitionSample = { weight, uvA, uvB, additive: [0, 0, 0] };
      if (fillAmount > 0) sample.fill = [gapColor[0], gapColor[1], gapColor[2], fillAmount];
      return sample;
    }

    case 'dipToColor': {
      const opts = (options as DipToColorOptions) || {};
      const color = opts.color ?? [0, 0, 0];
      const hold = Math.max(0, Math.min(0.8, opts.hold ?? 0.12));
      const curve = opts.curve ?? 'smooth';

      const halfHold = hold * 0.5;
      const tInEnd = 0.5 - halfHold;
      const tOutStart = 0.5 + halfHold;

      let amount = 0;
      if (p <= 0 || p >= 1) {
        amount = 0;
      } else if (p >= tInEnd && p <= tOutStart) {
        amount = 1;
      } else if (p < tInEnd) {
        const x = clamp01(p / Math.max(tInEnd, 1e-6));
        if (curve === 'linear') amount = x;
        else if (curve === 'flash') amount = 1 - Math.pow(1 - x, 3);
        else amount = x * x * (3 - 2 * x);
      } else {
        const x = clamp01((p - tOutStart) / Math.max(1 - tOutStart, 1e-6));
        if (curve === 'linear') amount = 1 - x;
        else if (curve === 'flash') amount = Math.pow(1 - x, 2.5);
        else amount = 1 - x * x * (3 - 2 * x);
      }

      const weight = p < 0.5 ? 0 : 1;
      return {
        weight,
        uvA: [u, v],
        uvB: [u, v],
        additive: [0, 0, 0],
        fill: [color[0], color[1], color[2], amount],
      };
    }
  }
}

/**
 * CPU Compositing: blends two RGBA pixels across a transition.
 */
export function blendTransitionPixel(
  colA: [number, number, number, number],
  colB: [number, number, number, number],
  sample: TransitionSample
): [number, number, number, number] {
  const w = sample.weight;
  const invW = 1 - w;
  const shade = sample.shade ?? 1;
  const cov = sample.coverage ?? 1;

  let r = (colA[0] * invW + colB[0] * w) * shade * cov;
  let g = (colA[1] * invW + colB[1] * w) * shade * cov;
  let b = (colA[2] * invW + colB[2] * w) * shade * cov;
  let a = (colA[3] * invW + colB[3] * w) * cov;

  if (sample.fill && sample.fill[3] > 0) {
    const f = clamp01(sample.fill[3]);
    const invF = 1 - f;
    r = r * invF + sample.fill[0] * f;
    g = g * invF + sample.fill[1] * f;
    b = b * invF + sample.fill[2] * f;
    a = a * invF + f;
  }

  return [
    clamp01(r + sample.additive[0]),
    clamp01(g + sample.additive[1]),
    clamp01(b + sample.additive[2]),
    clamp01(a),
  ];
}

/**
 * Returns self-contained WebGL GLSL fragment shader code implementing
 * the selected transition function.
 * Signature: `vec4 flair_transition(sampler2D texA, sampler2D texB, vec2 uv, float progress)`
 *
 * The GLSL takes no options, so each transition is fixed at its defaults. In particular `push`
 * always pushes left with an ease of 0.7 and no gap, and `dipToColor` always dips to black with a
 * hold of 0.12 on the smooth curve. For direction, slide and split modes, gap lines, motion blur,
 * other colours or the flash curve, use the catalog's `transition-push` and `transition-dip`
 * effects (or `sampleTransition` with options on the CPU).
 */
export function getTransitionGLSL(type: TransitionType): string {
  switch (type) {
    case 'linearWipe':
      return `
// Flair Transition: Linear Wipe
vec4 flair_transition(sampler2D texA, sampler2D texB, vec2 uv, float progress) {
  float p = clamp(progress, 0.0, 1.0);
  float feather = 0.1;
  float span = 1.0;
  float edge = -0.5 - feather + p * (span + 2.0 * feather);
  float proj = uv.x - 0.5;
  float w = 1.0 - smoothstep(edge - feather * 0.5, edge + feather * 0.5, proj);
  vec4 a = texture(texA, uv);
  vec4 b = texture(texB, uv);
  return mix(a, b, w);
}
`.trim();

    case 'radialIris':
      return `
// Flair Transition: Radial Iris
vec4 flair_transition(sampler2D texA, sampler2D texB, vec2 uv, float progress) {
  float p = clamp(progress, 0.0, 1.0);
  float dist = distance(uv, vec2(0.5));
  float maxDist = 0.70710678;
  float radius = p * (maxDist + 0.1);
  float w = 1.0 - smoothstep(radius - 0.1, radius, dist);
  vec4 a = texture(texA, uv);
  vec4 b = texture(texB, uv);
  return mix(a, b, w);
}
`.trim();

    case 'blockDissolve':
      return `
// Flair Transition: Block Dissolve
float flair_hash(vec2 p) {
  vec2 k = vec2(0.3183099, 0.3678794);
  p = p * k + vec2(k.y, k.x);
  return fract(16.0 * k.x * fract(p.x * p.y * (p.x + p.y)));
}

vec4 flair_transition(sampler2D texA, sampler2D texB, vec2 uv, float progress) {
  float p = clamp(progress, 0.0, 1.0);
  float blocks = 32.0;
  vec2 cell = floor(uv * blocks);
  float h = flair_hash(cell);
  // A block switches from h to h + 0.05, so none has at 0 and every one has by 1.
  float w = smoothstep(h, h + 0.05, p * 1.05);
  vec4 a = texture(texA, uv);
  vec4 b = texture(texB, uv);
  return mix(a, b, w);
}
`.trim();

    case 'gridWipe':
      return `
// Flair Transition: Grid Wipe
vec4 flair_transition(sampler2D texA, sampler2D texB, vec2 uv, float progress) {
  float p = clamp(progress, 0.0, 1.0);
  vec2 grid = vec2(16.0, 10.0);
  vec2 cell = floor(uv * grid) / grid;
  float rank = (cell.x + cell.y) * 0.5;
  float w = smoothstep(rank - 0.15, rank + 0.15, p * 1.3 - 0.15);
  vec4 a = texture(texA, uv);
  vec4 b = texture(texB, uv);
  return mix(a, b, w);
}
`.trim();

    case 'glassWipe':
      return `
// Flair Transition: Glass Wipe
vec4 flair_transition(sampler2D texA, sampler2D texB, vec2 uv, float progress) {
  float p = clamp(progress, 0.0, 1.0);
  float sweep = (uv.x - 0.5) * 0.7071 + (uv.y - 0.5) * 0.7071;
  float waveCenter = (p - 0.5) * 1.6;
  float waveDist = sweep - waveCenter;
  float envelope = exp(-waveDist * waveDist * 30.0);
  float disp = sin(waveDist * 12.0) * 0.08 * envelope;
  vec2 uvA = clamp(uv + vec2(disp * 0.7071, -disp * 0.7071), 0.0, 1.0);
  vec2 uvB = clamp(uv - vec2(disp * 0.7071, -disp * 0.7071), 0.0, 1.0);
  float w = 1.0 - smoothstep(-0.1, 0.1, waveDist);
  vec4 a = texture(texA, uvA);
  vec4 b = texture(texB, uvB);
  return mix(a, b, w);
}
`.trim();

    case 'twister':
      return `
// Flair Transition: Twister
vec4 flair_transition(sampler2D texA, sampler2D texB, vec2 uv, float progress) {
  float p = clamp(progress, 0.0, 1.0);
  vec2 d = uv - vec2(0.5);
  float dist = length(d);
  float angle = (1.0 - cos(p * 6.2831853)) * 0.5 * 6.2831853 * max(0.0, 1.0 - dist);
  float c = cos(angle);
  float s = sin(angle);
  vec2 ruv = clamp(vec2(d.x * c - d.y * s, d.x * s + d.y * c) + vec2(0.5), 0.0, 1.0);
  float w = smoothstep(0.4, 0.6, p);
  vec4 a = texture(texA, ruv);
  vec4 b = texture(texB, ruv);
  return mix(a, b, w);
}
`.trim();

    case 'lightLeak':
      return `
// Flair Transition: Light Leak
vec4 flair_transition(sampler2D texA, sampler2D texB, vec2 uv, float progress) {
  float p = clamp(progress, 0.0, 1.0);
  float peak = sin(p * 3.14159265);
  float leak = pow(peak, 3.0) * 1.5;
  vec3 tint = vec3(1.0, 0.85, 0.6) * leak;
  float w = smoothstep(0.3, 0.7, p);
  vec4 a = texture(texA, uv);
  vec4 b = texture(texB, uv);
  vec4 res = mix(a, b, w);
  return vec4(clamp(res.rgb + tint, 0.0, 1.0), res.a);
}
`.trim();

    case 'crossZoom':
      return `
// Flair Transition: Cross Zoom
vec4 flair_transition(sampler2D texA, sampler2D texB, vec2 uv, float progress) {
  float p = clamp(progress, 0.0, 1.0);
  vec2 d = uv - vec2(0.5);
  float zA = 1.0 + p * 0.3;
  float zB = 1.0 + (1.0 - p) * 0.3;
  vec2 uvA = clamp(vec2(0.5) + d / zA, 0.0, 1.0);
  vec2 uvB = clamp(vec2(0.5) + d / zB, 0.0, 1.0);
  float w = smoothstep(0.4, 0.6, p);
  vec4 a = texture(texA, uvA);
  vec4 b = texture(texB, uvB);
  return mix(a, b, w);
}
`.trim();

    case 'cube3d':
      return `
// Flair Transition: 3D Cube Spin
vec4 flair_cubeHit(vec3 ro, vec3 rd, vec3 c, vec3 u, vec3 v, vec3 n) {
  float denom = dot(rd, n);
  if (denom >= -1e-6) return vec4(-1.0);
  float t = dot(c - ro, n) / denom;
  if (t <= 0.0) return vec4(-1.0);
  vec3 d = ro + t * rd - c;
  float lx = dot(d, u) * 2.0;
  float ly = dot(d, v) * 2.0;
  if (abs(lx) > 1.0 || abs(ly) > 1.0) return vec4(-1.0);
  float shade = 1.0 - 0.5 * (1.0 - abs(n.z)) * 0.65;
  return vec4(lx * 0.5 + 0.5, ly * 0.5 + 0.5, shade, t);
}

vec4 flair_transition(sampler2D texA, sampler2D texB, vec2 uv, float progress) {
  float p = clamp(progress, 0.0, 1.0);
  if (p <= 0.0) return texture(texA, uv);
  if (p >= 1.0) return texture(texB, uv);
  float D = mix(8.0, 1.4, 0.55);
  float zOff = 0.25 * sin(3.14159265 * p) * D;
  vec3 ro = vec3(0.0, 0.0, -D);
  vec3 rd = vec3(uv - 0.5, D);
  float a = p * 1.57079633;
  float ca = cos(a);
  float sa = sin(a);
  float pz = 0.5 + zOff;
  vec4 hA = flair_cubeHit(ro, rd, vec3(-0.5 * sa, 0.0, pz - 0.5 * ca), vec3(ca, 0.0, -sa), vec3(0.0, 1.0, 0.0), vec3(-sa, 0.0, -ca));
  vec4 hB = flair_cubeHit(ro, rd, vec3(0.5 * ca, 0.0, pz - 0.5 * sa), vec3(sa, 0.0, ca), vec3(0.0, 1.0, 0.0), vec3(ca, 0.0, -sa));
  if (hA.w > 0.0 && (hB.w < 0.0 || hA.w <= hB.w)) {
    vec4 c = texture(texA, clamp(hA.xy, 0.0, 1.0));
    return vec4(c.rgb * hA.z, c.a);
  }
  if (hB.w > 0.0) {
    vec4 c = texture(texB, clamp(hB.xy, 0.0, 1.0));
    return vec4(c.rgb * hB.z, c.a);
  }
  return vec4(0.0);
}
`.trim();

    case 'push':
      return `
// Flair Transition: Push
vec4 flair_transition(sampler2D texA, sampler2D texB, vec2 uv, float progress) {
  float p = clamp(progress, 0.0, 1.0);
  float t = mix(p, smoothstep(0.0, 1.0, p), 0.7);
  float seam = 1.0 - t;
  vec2 uvA = clamp(vec2(uv.x + t, uv.y), 0.0, 1.0);
  vec2 uvB = clamp(vec2(uv.x - seam, uv.y), 0.0, 1.0);
  float w = uv.x < seam || (t == 0.0 && uv.x <= seam) ? 0.0 : 1.0;
  return mix(texture(texA, uvA), texture(texB, uvB), w);
}
`.trim();

    case 'dipToColor':
      return `
// Flair Transition: Dip to Colour
vec4 flair_transition(sampler2D texA, sampler2D texB, vec2 uv, float progress) {
  float p = clamp(progress, 0.0, 1.0);
  float halfHold = 0.06;
  float tInEnd = 0.5 - halfHold;
  float tOutStart = 0.5 + halfHold;
  float amount = 0.0;
  if (p <= 0.0 || p >= 1.0) {
    amount = 0.0;
  } else if (p >= tInEnd && p <= tOutStart) {
    amount = 1.0;
  } else if (p < tInEnd) {
    amount = smoothstep(0.0, tInEnd, p);
  } else {
    amount = 1.0 - smoothstep(tOutStart, 1.0, p);
  }
  vec4 base = p < 0.5 ? texture(texA, uv) : texture(texB, uv);
  return mix(base, vec4(0.0, 0.0, 0.0, 1.0), amount);
}
`.trim();
  }
}
