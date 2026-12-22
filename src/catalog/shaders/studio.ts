import { glsl } from "../glsl.js";
import type { ShaderEffect } from "../types.js";

/*
 * Transparent one-shot shaders for creative studio transitions and canvas wake-ups.
 * Both expose `uAnimate` + `uProgress` so `playMoment` and `mountEffect(..., { loop: false })`
 * play them once 0 → 1 and clear cleanly to `alpha = 0`.
 */

const ONE_SHOT = `
float studioOneShot(float period) {
  return clamp(fract(iTime / period) * 1.15, 0.0, 1.0);
}`.trim();

export const radialGridWake: ShaderEffect = {
  kind: "shader",
  id: "radial-grid-wake",
  name: "Radial grid wake",
  description:
    "An expanding circular wave from the centre illuminates fine coordinate grid lines and intersection crosshairs before fading cleanly to clear.",
  category: "ui",
  tags: ["grid", "canvas", "wake", "ui", "overlay", "one-shot", "ripple"],
  transparent: true,
  loop: 2.2,
  rest: 0.9,
  source: glsl(
    `// Radial grid wake: a luminous ring illuminating a coordinate grid as uProgress goes 0 → 1.
uniform vec3 uColor;     // @control color default=#8E51FF label="Grid colour"
uniform vec3 uAccent;    // @control color default=#E12AFB label="Leading ring"
uniform float uGridSize; // @control min=16 max=96 default=40 label="Grid size (px)"
uniform float uWidth;    // @control min=0.05 max=0.5 default=0.18 label="Wave width"
uniform bool uAnimate;   // @control default=true label="Animate"
uniform float uProgress; // @control min=0 max=1 default=0.45 label="Progress (when still)"`,
    ONE_SHOT,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float t = uAnimate ? studioOneShot(2.2) : clamp(uProgress, 0.0, 1.0);
  vec2 halfRes = 0.5 * iResolution.xy;
  float maxR = length(halfRes);
  float dist = length(fragCoord - halfRes) / max(maxR, 1.0);

  float front = mix(0.02, 1.08, t);
  float wave = exp(-pow((dist - front) / max(uWidth, 0.02), 2.0));
  float ring = exp(-pow((dist - front) / 0.024, 2.0));
  float fade = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.68, 1.0, t));

  vec2 cell = mod(fragCoord - halfRes + 0.5 * uGridSize, uGridSize) - 0.5 * uGridSize;
  float lineDist = min(abs(cell.x), abs(cell.y));
  float gridLine = 1.0 - smoothstep(0.5, 1.6, lineDist);

  float crossLen = 5.0;
  float crossH = (1.0 - smoothstep(0.5, 1.5, abs(cell.y))) * step(abs(cell.x), crossLen);
  float crossV = (1.0 - smoothstep(0.5, 1.5, abs(cell.x))) * step(abs(cell.y), crossLen);
  float crossMark = max(crossH, crossV);

  float gridEnergy = wave * (0.45 * gridLine + 0.9 * crossMark);
  float ringEnergy = ring * 0.85;
  float alpha = clamp((gridEnergy + ringEnergy) * fade, 0.0, 1.0);
  vec3 col = mix(uColor, uAccent, clamp(ring * 1.15 + crossMark * 0.35, 0.0, 1.0));
  fragColor = vec4(col, alpha);
}`,
  ),
  presets: [
    { name: "Violet", values: { uColor: [0.557, 0.318, 1], uAccent: [0.882, 0.165, 0.984] } },
    { name: "Cyan", values: { uColor: [0.22, 0.741, 0.973], uAccent: [0.133, 0.827, 0.933] } },
    { name: "Subtle", values: { uGridSize: 56, uWidth: 0.12 } },
  ],
};

export const apertureFlash: ShaderEffect = {
  kind: "shader",
  id: "aperture-flash",
  name: "Aperture flash",
  description:
    "A translucent polygonal camera aperture opens outward with crisp blade highlights and a brief anamorphic flare before clearing.",
  category: "transition",
  tags: ["aperture", "photo", "iris", "flare", "transition", "overlay", "one-shot"],
  transparent: true,
  loop: 2.0,
  rest: 0.7,
  source: glsl(
    `// Aperture flash: translucent iris blades opening with a chromatic streak as uProgress goes 0 → 1.
uniform vec3 uColorA;    // @control color default=#8E51FF label="Primary tint"
uniform vec3 uColorB;    // @control color default=#E12AFB label="Accent flare"
uniform int uBlades;     // @control min=5 max=12 default=6 label="Blades"
uniform float uGlow;     // @control min=0 max=2 default=1 label="Flare glow"
uniform bool uAnimate;   // @control default=true label="Animate"
uniform float uProgress; // @control min=0 max=1 default=0.45 label="Progress (when still)"`,
    ONE_SHOT,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float t = uAnimate ? studioOneShot(2.0) : clamp(uProgress, 0.0, 1.0);
  vec2 res = max(iResolution.xy, vec2(1.0));
  vec2 p = (fragCoord - 0.5 * res) / min(res.x, res.y);

  float n = float(max(uBlades, 3));
  float a = atan(p.y, p.x) + t * 0.65;
  float r = 6.2831853 / n;
  float sector = cos(floor(0.5 + a / r) * r - a) * length(p);

  float openR = mix(0.06, 0.92, smoothstep(0.0, 0.85, t));
  float rim = exp(-pow((sector - openR) / 0.032, 2.0));
  float veil = smoothstep(openR - 0.04, openR + 0.08, sector) * 0.28;

  // Brief horizontal anamorphic flare peaking near mid-open
  float flareTime = sin(t * 3.14159265);
  float streak = exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 2.2) * flareTime * 0.55 * uGlow;

  float fade = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.68, 1.0, t));
  float alpha = clamp((rim * 0.85 + veil + streak) * fade, 0.0, 1.0);
  vec3 col = mix(uColorA, uColorB, clamp(rim * 0.75 + streak * 0.9, 0.0, 1.0));
  col += vec3(0.95) * streak * 0.45;
  fragColor = vec4(col, alpha);
}`,
  ),
  presets: [
    { name: "Violet", values: { uColorA: [0.557, 0.318, 1], uColorB: [0.882, 0.165, 0.984] } },
    { name: "Golden", values: { uColorA: [0.98, 0.8, 0.082], uColorB: [0.961, 0.62, 0.043], uGlow: 1.25 } },
    { name: "Crisp", values: { uBlades: 8, uGlow: 0.4 } },
  ],
};

export const studioShaders: ShaderEffect[] = [radialGridWake, apertureFlash];
