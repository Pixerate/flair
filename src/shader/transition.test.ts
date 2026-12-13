import { describe, it, expect } from 'vitest';
import {
  ALL_TRANSITION_TYPES,
  sampleTransition,
  blendTransitionPixel,
  getTransitionGLSL,
} from './transition.js';

describe('Procedural Shader Transitions', () => {
  it('covers all transition types with GLSL generators', () => {
    expect(ALL_TRANSITION_TYPES.length).toBe(11);
    for (const type of ALL_TRANSITION_TYPES) {
      const glsl = getTransitionGLSL(type);
      expect(glsl).toContain('vec4 flair_transition');
      expect(glsl).toContain('sampler2D texA');
      expect(glsl).toContain('sampler2D texB');
    }
  });

  it('linearWipe starts at A (weight=0) and ends at B (weight=1)', () => {
    const startCenter = sampleTransition('linearWipe', [0.5, 0.5], 0, { angle: 0 });
    const endCenter = sampleTransition('linearWipe', [0.5, 0.5], 1, { angle: 0 });

    expect(startCenter.weight).toBeCloseTo(0, 2);
    expect(endCenter.weight).toBeCloseTo(1, 2);

    // Left vs right at progress 0.5
    const left = sampleTransition('linearWipe', [0.1, 0.5], 0.5, { angle: 0, feather: 0.05 });
    const right = sampleTransition('linearWipe', [0.9, 0.5], 0.5, { angle: 0, feather: 0.05 });
    // Left side (early in wipe) has wiped to B, right side still on A
    expect(left.weight).toBeGreaterThan(0.9);
    expect(right.weight).toBeLessThan(0.1);
  });

  it('radialIris supports circle, box, and diamond shapes', () => {
    for (const shape of ['circle', 'box', 'diamond'] as const) {
      const atZero = sampleTransition('radialIris', [0.5, 0.5], 0, { shape });
      expect(atZero.weight).toBeCloseTo(0, 2);

      const atFull = sampleTransition('radialIris', [0.5, 0.5], 1, { shape });
      expect(atFull.weight).toBeCloseTo(1, 2);

      // Center opens first
      const centerMid = sampleTransition('radialIris', [0.5, 0.5], 0.4, { shape });
      const cornerMid = sampleTransition('radialIris', [0.95, 0.95], 0.4, { shape });
      expect(centerMid.weight).toBeGreaterThan(cornerMid.weight);
    }
  });

  it('blockDissolve produces deterministic pseudo-random blocks', () => {
    const s1 = sampleTransition('blockDissolve', [0.25, 0.25], 0.5, { seed: 100 });
    const s2 = sampleTransition('blockDissolve', [0.25, 0.25], 0.5, { seed: 100 });
    const s3 = sampleTransition('blockDissolve', [0.25, 0.25], 0.5, { seed: 999 });

    expect(s1.weight).toBe(s2.weight);
    // At boundaries
    const atZero = sampleTransition('blockDissolve', [0.3, 0.7], 0);
    const atOne = sampleTransition('blockDissolve', [0.3, 0.7], 1);
    expect(atZero.weight).toBe(0);
    expect(atOne.weight).toBe(1);
  });

  it('blockDissolve shows only the first image at 0 and only the second at 1, in every block', () => {
    for (const seed of [undefined, 1, 100, 999]) {
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          const uv: [number, number] = [(x + 0.5) / 32, (y + 0.5) / 32];
          expect(sampleTransition('blockDissolve', uv, 0, { seed }).weight).toBe(0);
          expect(sampleTransition('blockDissolve', uv, 1, { seed }).weight).toBe(1);
        }
      }
    }
  });

  it('gridWipe respects ordering patterns', () => {
    const ltrEarly = sampleTransition('gridWipe', [0.1, 0.1], 0.3, { order: 'ltr' });
    const ltrLate = sampleTransition('gridWipe', [0.9, 0.9], 0.3, { order: 'ltr' });
    expect(ltrEarly.weight).toBeGreaterThan(ltrLate.weight);
  });

  it('glassWipe produces refractive displacement during mid-transition and progresses from A to B', () => {
    const atStart = sampleTransition('glassWipe', [0.5, 0.5], 0.0);
    expect(atStart.weight).toBeCloseTo(0, 2);

    const atMid = sampleTransition('glassWipe', [0.5, 0.5], 0.5, { amplitude: 0.1 });
    // Coordinate displacement occurs
    expect(atMid.uvA[0] !== 0.5 || atMid.uvA[1] !== 0.5).toBe(true);

    // Near ends, displacement dies down and transitions fully to B
    const atEnd = sampleTransition('glassWipe', [0.5, 0.5], 1.0);
    expect(atEnd.uvA[0]).toBeCloseTo(0.5, 2);
    expect(atEnd.uvA[1]).toBeCloseTo(0.5, 2);
    expect(atEnd.weight).toBeCloseTo(1, 2);
  });

  it('twister twists coordinates around center', () => {
    const mid = sampleTransition('twister', [0.7, 0.5], 0.5);
    // Point should have rotated
    expect(mid.uvA[0]).not.toBeCloseTo(0.7, 2);

    const start = sampleTransition('twister', [0.7, 0.5], 0.0);
    expect(start.uvA[0]).toBeCloseTo(0.7, 2);
    expect(start.uvA[1]).toBeCloseTo(0.5, 2);
  });

  it('lightLeak injects warm optical additive bloom peaking at mid-transition', () => {
    const start = sampleTransition('lightLeak', [0.5, 0.5], 0.0);
    const mid = sampleTransition('lightLeak', [0.5, 0.5], 0.5, { intensity: 2.0 });
    const end = sampleTransition('lightLeak', [0.5, 0.5], 1.0);

    expect(start.additive[0]).toBeCloseTo(0, 3);
    expect(end.additive[0]).toBeCloseTo(0, 3);
    expect(mid.additive[0]).toBeGreaterThan(1.0);
    expect(mid.additive[1]).toBeGreaterThan(0.8);
  });

  it('crossZoom zooms into center and scales coordinates', () => {
    const sample = sampleTransition('crossZoom', [0.8, 0.8], 0.5, { strength: 0.5 });
    // Zoom in pulls UV closer to center [0.5, 0.5]
    expect(sample.uvA[0]).toBeLessThan(0.8);
    expect(sample.uvA[1]).toBeLessThan(0.8);
  });

  it('blendTransitionPixel accurately composites RGBA colors', () => {
    const colA: [number, number, number, number] = [1, 0, 0, 1]; // Red
    const colB: [number, number, number, number] = [0, 0, 1, 1]; // Blue

    const sampleA = { weight: 0, uvA: [0, 0] as [number, number], uvB: [0, 0] as [number, number], additive: [0, 0, 0] as [number, number, number] };
    const sampleB = { weight: 1, uvA: [0, 0] as [number, number], uvB: [0, 0] as [number, number], additive: [0, 0, 0] as [number, number, number] };
    const sampleMid = { weight: 0.5, uvA: [0, 0] as [number, number], uvB: [0, 0] as [number, number], additive: [0.1, 0.1, 0.1] as [number, number, number] };

    expect(blendTransitionPixel(colA, colB, sampleA)).toEqual([1, 0, 0, 1]);
    expect(blendTransitionPixel(colA, colB, sampleB)).toEqual([0, 0, 1, 1]);

    const midRes = blendTransitionPixel(colA, colB, sampleMid);
    expect(midRes[0]).toBeCloseTo(0.6, 2); // 0.5 * 1 + 0.1 additive
    expect(midRes[2]).toBeCloseTo(0.6, 2); // 0.5 * 1 + 0.1 additive
  });

  it('cube3d supports cube, flip, door, and swing modes across all directions', () => {
    for (const mode of ['cube', 'flip', 'door', 'swing'] as const) {
      for (const direction of ['left', 'right', 'up', 'down'] as const) {
        const start = sampleTransition('cube3d', [0.25, 0.75], 0, { mode, direction });
        expect(start.weight).toBe(0);
        expect(start.uvA).toEqual([0.25, 0.75]);
        expect(start.shade).toBe(1);
        expect(start.coverage).toBe(1);

        const end = sampleTransition('cube3d', [0.25, 0.75], 1, { mode, direction });
        expect(end.weight).toBe(1);
        expect(end.uvB).toEqual([0.25, 0.75]);
        expect(end.shade).toBe(1);
        expect(end.coverage).toBe(1);

        // Mid-transition at center hits a face with perspective displacement or shading
        const midP = mode === 'flip' ? 0.4 : 0.5;
        const mid = sampleTransition('cube3d', [0.5, 0.5], midP, { mode, direction, perspective: 0.6, zoomOut: 0.25 });
        expect(mid.coverage).toBe(1);
      }
    }

    // A leaves in the named direction, so B comes in from the opposite edge (v runs bottom-up).
    const flat = { mode: 'cube' as const, zoomOut: 0 };
    const at = (uv: [number, number], direction: 'left' | 'right' | 'up' | 'down') =>
      sampleTransition('cube3d', uv, 0.5, { ...flat, direction }).weight;
    expect(at([0.9, 0.5], 'left')).toBe(1);
    expect(at([0.1, 0.5], 'left')).toBe(0);
    expect(at([0.1, 0.5], 'right')).toBe(1);
    expect(at([0.9, 0.5], 'right')).toBe(0);
    expect(at([0.5, 0.1], 'up')).toBe(1);
    expect(at([0.5, 0.9], 'up')).toBe(0);
    expect(at([0.5, 0.9], 'down')).toBe(1);
    expect(at([0.5, 0.1], 'down')).toBe(0);

    // Seen from behind, the doors are dimmed below the darkest front-face shading (1 - 0.65 at shadow 1).
    const behind = { direction: 'left' as const, zoomOut: 0.6, perspective: 1, shadow: 1 };
    const doorBack = sampleTransition('cube3d', [0.02, 0.5], 0.9, { ...behind, mode: 'door' });
    expect(doorBack.weight).toBe(0);
    expect(doorBack.shade).toBeLessThan(0.35);
    const swingBack = sampleTransition('cube3d', [0.02, 0.5], 0.1, { ...behind, mode: 'swing' });
    expect(swingBack.weight).toBe(1);
    expect(swingBack.shade).toBeLessThan(0.35);

    // Corner at mid-transition with zoomOut uncovers stage (coverage = 0)
    const corner = sampleTransition('cube3d', [0.02, 0.02], 0.5, { mode: 'flip', zoomOut: 0.4, perspective: 0.7 });
    expect(corner.coverage).toBe(0);
  });

  it('push moves A and B in all 4 directions with clean endpoints and optional gap', () => {
    for (const direction of ['left', 'right', 'up', 'down'] as const) {
      const start = sampleTransition('push', [0.5, 0.5], 0, { direction });
      const end = sampleTransition('push', [0.5, 0.5], 1, { direction });
      expect(start.weight).toBe(0);
      expect(start.uvA).toEqual([0.5, 0.5]);
      expect(start.fill).toBeUndefined();
      expect(end.weight).toBe(1);
      expect(end.uvB).toEqual([0.5, 0.5]);
      expect(end.fill).toBeUndefined();
    }

    // Push left at midpoint (linear ease): left half is A shifted right, right half is B shifted left
    const leftSide = sampleTransition('push', [0.25, 0.5], 0.5, { direction: 'left', ease: 0 });
    const rightSide = sampleTransition('push', [0.75, 0.5], 0.5, { direction: 'left', ease: 0 });
    expect(leftSide.weight).toBe(0);
    expect(leftSide.uvA[0]).toBeCloseTo(0.75, 4);
    expect(rightSide.weight).toBe(1);
    expect(rightSide.uvB[0]).toBeCloseTo(0.25, 4);

    // Gap at midpoint
    const inGap = sampleTransition('push', [0.5, 0.5], 0.5, {
      direction: 'left',
      ease: 0,
      gap: 0.04,
      gapColor: [1, 0.5, 0],
    });
    expect(inGap.fill).toEqual([1, 0.5, 0, 1]);
    expect(blendTransitionPixel([1, 0, 0, 1], [0, 0, 1, 1], inGap)).toEqual([1, 0.5, 0, 1]);
  });

  it('dipToColor dips through colour, holds at midpoint, and supports flash curve', () => {
    const start = sampleTransition('dipToColor', [0.5, 0.5], 0, { color: [1, 1, 1], hold: 0.2 });
    const mid = sampleTransition('dipToColor', [0.5, 0.5], 0.5, { color: [1, 1, 1], hold: 0.2 });
    const plateau = sampleTransition('dipToColor', [0.5, 0.5], 0.55, { color: [1, 1, 1], hold: 0.2 });
    const end = sampleTransition('dipToColor', [0.5, 0.5], 1, { color: [1, 1, 1], hold: 0.2 });

    expect(start.fill?.[3]).toBe(0);
    expect(mid.fill).toEqual([1, 1, 1, 1]);
    expect(plateau.fill).toEqual([1, 1, 1, 1]);
    expect(end.fill?.[3]).toBe(0);

    expect(blendTransitionPixel([0.8, 0.2, 0.1, 1], [0.1, 0.4, 0.9, 1], mid)).toEqual([1, 1, 1, 1]);

    // Dip to black darkens bright pixels
    const midBlack = sampleTransition('dipToColor', [0.5, 0.5], 0.5, { color: [0, 0, 0] });
    expect(blendTransitionPixel([1, 1, 1, 1], [1, 1, 1, 1], midBlack)).toEqual([0, 0, 0, 1]);

    // Flash curve rises faster than it decays
    const flashEarly = sampleTransition('dipToColor', [0.5, 0.5], 0.25, { curve: 'flash', hold: 0 });
    const flashLate = sampleTransition('dipToColor', [0.5, 0.5], 0.75, { curve: 'flash', hold: 0 });
    expect(flashEarly.fill![3]).toBeGreaterThan(flashLate.fill![3]);
  });
});
