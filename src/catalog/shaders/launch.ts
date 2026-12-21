import { FBM, glsl, HASH, NOISE } from "../glsl.js";
import type { ShaderEffect } from "../types.js";

/*
 * Transparent WebGL2 overlays for rocket-launch moments: a roaring thruster
 * plume with Mach shock diamonds and billowing launchpad steam, and a crisp
 * one-shot liftoff shockwave with upward-biased ember streaks.
 */

const OVER = `
vec4 over(vec4 acc, vec3 c, float a) {
  float aa = clamp(a, 0.0, 1.0);
  return vec4(acc.rgb * (1.0 - aa) + c * aa, acc.a * (1.0 - aa) + aa);
}
vec4 unpremultiply(vec4 acc) {
  return vec4(clamp(acc.rgb / max(acc.a, 1e-4), 0.0, 1.0), clamp(acc.a, 0.0, 1.0));
}`.trim();

export const ignitionPlume: ShaderEffect = {
  kind: "shader",
  id: "ignition-plume",
  name: "Ignition plume",
  description: "A glowing rocket thruster plume with Mach shock diamonds, flying embers and billowing launchpad steam on a clear background, ramping up on ignition.",
  category: "pyrotechnics",
  tags: ["pyro", "rocket", "launch", "ignition", "plume", "thruster", "smoke", "flames", "overlay", "ui"],
  transparent: true,
  loop: 3.2,
  rest: 1.6,
  source: glsl(
    `// Ignition plume: rocket exhaust cone with Mach shock diamonds, embers and pad steam on a clear background.
uniform vec2 uOrigin;          // @control min=0 max=1 default=0.5,0.68 label="Nozzle origin (0-1)"
uniform vec3 uCore;            // @control color default=#E0F2FE label="Plume core"
uniform vec3 uFlame;           // @control color default=#F59E0B label="Flame glow"
uniform vec3 uAccent;          // @control color default=#6366F1 label="Ion rim"
uniform vec3 uSmoke;           // @control color default=#CBD5E1 label="Pad steam"
uniform float uThrust;         // @control min=0.2 max=2 default=1 label="Thrust"
uniform float uSmokeAmount;    // @control min=0 max=1 default=0.75 label="Steam amount"
uniform int uSparks;           // @control min=0 max=24 default=16 label="Embers"
uniform float uSpeed;          // @control min=0.2 max=3 default=1 label="Speed"
uniform bool uAnimate;         // @control default=true label="Animate"
uniform float uProgress;       // @control min=0 max=1 default=0.75 label="Thrust ramp (when still)"`,
    HASH,
    NOISE,
    FBM,
    OVER,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float aspect = iResolution.x / max(iResolution.y, 1.0);
  vec2 uv = fragCoord / iResolution.xy;
  vec2 p = vec2((uv.x - uOrigin.x) * aspect, uv.y - uOrigin.y);
  float t = iTime * uSpeed;

  // Ignition ramp: quick spool-up over the first quarter of the loop, gentle tail fade near restart.
  float phase = fract(iTime / 3.2);
  float autoRamp = smoothstep(0.0, 0.25, phase) * (1.0 - smoothstep(0.88, 1.0, phase));
  float ramp = uAnimate ? autoRamp : clamp(uProgress, 0.0, 1.0);
  float power = ramp * uThrust;

  vec4 acc = vec4(0.0);
  if (power <= 0.002) {
    fragColor = vec4(0.0);
    return;
  }

  // Distance downward from the nozzle (positive below uOrigin).
  float down = -p.y;
  float plumeLen = 0.56 * (0.55 + 0.45 * min(power, 1.6));

  // Soft nozzle halo above and around the throat.
  float throatD = length(p * vec2(1.0, 1.35));
  float halo = exp(-throatD * 9.5) * 0.65 * ramp;
  acc = over(acc, mix(uFlame, uCore, 0.45), halo);

  // Downward thruster cone with Mach diamonds and turbulent shear layer.
  if (down > -0.04 && down < plumeLen * 1.25 && abs(p.x) < 0.34 * max(1.0, uThrust)) {
    float yNorm = clamp(down / max(plumeLen, 0.05), 0.0, 1.25);
    float nFlow = fbm(vec2(p.x * 16.0, down * 10.0 + t * 14.0), 3);
    float spread = mix(0.036, 0.145, pow(yNorm, 0.72)) * (0.72 + 0.28 * min(power, 1.8));
    float wobble = (nFlow - 0.5) * 0.045 * yNorm;
    float radial = abs(p.x + wobble) / max(spread, 0.008);

    float envY = smoothstep(-0.025, 0.035, down) * (1.0 - smoothstep(0.55, 1.22, yNorm));
    float outerCone = exp(-radial * radial * 1.45) * envY;
    float midCone = exp(-radial * radial * 3.8) * envY * (0.78 + 0.34 * nFlow);
    float coreCone = exp(-radial * radial * 10.5) * smoothstep(-0.015, 0.02, down) * (1.0 - smoothstep(0.32, 0.92, yNorm));

    // Standing Mach shock diamonds along the centerline.
    float diamondWave = pow(max(0.0, 0.5 + 0.5 * cos(yNorm * 22.0 - t * 3.0)), 3.0);
    float diamonds = exp(-radial * radial * 16.0) * diamondWave * envY * (1.0 - smoothstep(0.65, 1.05, yNorm));

    acc = over(acc, uAccent, outerCone * 0.36 * min(power, 1.2));
    acc = over(acc, uFlame, clamp(midCone * 0.85 * ramp, 0.0, 0.92));
    acc = over(acc, uCore, clamp((coreCone * 0.95 + diamonds * 0.8) * ramp, 0.0, 1.0));
  }

  // Billowing launchpad steam spreading horizontally along the base below the nozzle.
  float smokeY = uv.y - max(0.06, uOrigin.y - 0.44);
  if (uSmokeAmount > 0.01 && smokeY > -0.18 && smokeY < 0.34) {
    float absX = abs(p.x);
    float side = p.x >= 0.0 ? 1.0 : -1.0;
    float billow = fbm(vec2(absX * 4.8 - t * 0.85, smokeY * 6.2 + t * 0.25) + side * 3.1, 4);
    float puffHeight = (0.14 + 0.14 * smoothstep(0.0, 0.42, absX)) * (0.55 + 0.45 * ramp);
    float yMask = smoothstep(-0.14, 0.02, smokeY) * (1.0 - smoothstep(0.01, puffHeight, smokeY));
    float xMask = exp(-absX * absX * 2.1) * (0.45 + 0.55 * smoothstep(0.0, 0.12, absX + 0.02));
    float density = smoothstep(0.26, 0.78, billow) * yMask * xMask * uSmokeAmount * (0.35 + 0.65 * ramp);
    float heat = exp(-absX * 3.8) * smoothstep(0.18, -0.02, smokeY) * 0.78 * ramp;
    vec3 steamCol = mix(uSmoke, uFlame, clamp(heat, 0.0, 0.82));
    acc = over(acc, steamCol, density * 0.88);
  }

  // Fast downward-and-outward ember streaks with tight bounds.
  int nSparks = clamp(uSparks, 0, 24);
  if (nSparks > 0 && down > -0.05 && down < 0.75 && abs(p.x) < 0.62) {
    for (int i = 0; i < 24; i++) {
      if (i >= nSparks) break;
      float fi = float(i);
      float life = fract(t * (0.95 + 0.55 * hash12(vec2(fi, 1.7))) + hash12(vec2(fi, 4.3)));
      float spreadX = (hash12(vec2(fi, 2.9)) - 0.5) * 0.92;
      vec2 vel = vec2(spreadX, -0.58 - 0.48 * hash12(vec2(fi, 5.1))) * (0.65 + 0.35 * min(power, 1.6));
      vec2 head = vel * life + vec2(0.0, -0.03);
      vec2 tail = vel * max(life - 0.085, 0.0) + vec2(0.0, -0.03);
      vec2 pa = p - tail;
      vec2 ba = head - tail;
      float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
      float d = length(pa - ba * h) * iResolution.y;
      float w = 1.1 + 1.2 * hash12(vec2(fi, 7.1));
      float sparkFade = smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.58, 1.0, life)) * ramp;
      float sparkA = smoothstep(w, max(0.0, w - 1.1), d) * sparkFade;
      vec3 sc = hash12(vec2(fi, 9.2)) > 0.38 ? uFlame : uCore;
      acc = over(acc, sc, sparkA);
    }
  }

  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Aerospace", values: { uCore: [1, 0.97, 0.85], uFlame: [0.98, 0.45, 0.09], uAccent: [0.94, 0.27, 0.27], uSmoke: [0.89, 0.91, 0.94] } },
    { name: "Ion cyan", values: { uCore: [0.93, 0.99, 1], uFlame: [0.13, 0.83, 0.93], uAccent: [0.39, 0.4, 0.95], uSmokeAmount: 0.45 } },
    { name: "Full burn", values: { uThrust: 1.45, uSmokeAmount: 0.95, uSparks: 24, uSpeed: 1.35 } },
    { name: "Subtle glow", values: { uThrust: 0.6, uSmokeAmount: 0.35, uSparks: 8 } },
  ],
};

export const liftoffShockwave: ShaderEffect = {
  kind: "shader",
  id: "liftoff-shockwave",
  name: "Liftoff shockwave",
  description: "A one-shot launch shockwave and ember burst: an expanding sonic ring, a secondary plasma halo and crisp upward-biased sparks for milestone and launch moments.",
  category: "pyrotechnics",
  tags: ["pyro", "rocket", "launch", "liftoff", "shockwave", "burst", "celebration", "success", "overlay", "one-shot", "ui"],
  transparent: true,
  loop: 1.8,
  rest: 0.55,
  source: glsl(
    `// Liftoff shockwave: expanding sonic ring, secondary plasma halo, radial rays and upward-biased sparks.
uniform vec2 uOrigin;          // @control min=0 max=1 default=0.5,0.5 label="Origin (0-1)"
uniform vec3 uPrimary;         // @control color default=#6366F1 label="Primary wave"
uniform vec3 uSecondary;       // @control color default=#22D3EE label="Secondary halo"
uniform vec3 uFlame;           // @control color default=#F59E0B label="Ignition embers"
uniform float uSize;           // @control min=0.25 max=1.8 default=0.68 label="Size"
uniform float uLift;           // @control min=0 max=1 default=0.45 label="Upward lift"
uniform int uSparks;           // @control min=6 max=28 default=20 label="Sparks"
uniform bool uAnimate;         // @control default=true label="Animate"
uniform float uProgress;       // @control min=0 max=1 default=0.35 label="Progress (when still)"`,
    HASH,
    OVER,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float t = uAnimate ? fract(iTime / 1.8) / 0.88 : clamp(uProgress, 0.0, 1.0);
  if (t > 1.0) {
    fragColor = vec4(0.0);
    return;
  }

  float unit = max(iResolution.y * uSize, 1.0);
  vec2 p = (fragCoord - uOrigin * iResolution.xy) / unit;
  float r = length(p);
  if (r > 1.8) {
    fragColor = vec4(0.0);
    return;
  }

  vec4 acc = vec4(0.0);
  float ang = atan(p.y, p.x);

  // Brief bright ignition flash at uOrigin.
  float flashEnv = 1.0 - smoothstep(0.0, 0.3, t);
  float flash = exp(-r * 6.5) * flashEnv * flashEnv;
  acc = over(acc, mix(uFlame, vec3(1.0), 0.65), flash * 0.92);

  // Primary supersonic ring with subtle angular scalloping.
  float easePrimary = 1.0 - pow(max(0.0, 1.0 - min(t * 1.15, 1.0)), 3.0);
  float scallop = 1.0 + 0.025 * sin(ang * 10.0 + t * 5.0);
  float r1 = (0.04 + 0.58 * easePrimary) * scallop;
  float w1 = 0.014 + 0.026 * t;
  float ring1Fade = (1.0 - smoothstep(0.28, 0.98, t)) * smoothstep(0.0, 0.04, t);
  float ring1 = exp(-pow(abs(r - r1) / max(w1, 0.005), 1.6)) * ring1Fade;
  float crest1 = exp(-abs(r - r1) * unit / 2.2) * ring1Fade;
  acc = over(acc, uPrimary, ring1 * 0.72);
  acc = over(acc, vec3(0.95, 0.98, 1.0), crest1 * 0.68);

  // Secondary delayed plasma ring trailing inside the primary wave.
  float t2 = clamp((t - 0.1) / 0.85, 0.0, 1.0);
  if (t2 > 0.0) {
    float ease2 = 1.0 - pow(max(0.0, 1.0 - t2), 2.6);
    float r2 = 0.02 + 0.46 * ease2;
    float w2 = 0.012 + 0.02 * t2;
    float ring2Fade = (1.0 - smoothstep(0.25, 1.0, t2)) * smoothstep(0.0, 0.06, t2);
    float ring2 = exp(-pow(abs(r - r2) / max(w2, 0.005), 1.8)) * ring2Fade;
    acc = over(acc, uSecondary, ring2 * 0.62);
  }

  // Eight thin off-axis radial launch rays flashing outward during the early burst.
  float rayEnv = smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.18, 0.56, t));
  if (rayEnv > 0.005 && r > 0.05 && r < 0.72) {
    float spoke = pow(max(0.0, cos((ang + 0.3927) * 4.0)), 36.0);
    float rayLen = 0.12 + 0.44 * easePrimary;
    float rayMask = smoothstep(0.06, 0.16, r) * (1.0 - smoothstep(rayLen - 0.16, rayLen, r));
    acc = over(acc, mix(uSecondary, vec3(1.0), 0.35), spoke * rayMask * rayEnv * 0.48);
  }

  // Tapered ember streaks radiating with upward velocity lift.
  float sparkFade = 1.0 - smoothstep(0.55, 1.0, t);
  int nSparks = clamp(uSparks, 6, 28);
  for (int i = 0; i < 28; i++) {
    if (i >= nSparks) break;
    float fi = float(i);
    float a = fi / float(nSparks) * 6.28318 + 0.42 * (hash12(vec2(fi, 1.3)) - 0.5);
    float speed = 0.52 + 0.68 * hash12(vec2(fi, 2.7));
    float dist = speed * (1.0 - pow(max(0.0, 1.0 - t), 2.5));
    vec2 dir = vec2(cos(a), sin(a));
    vec2 liftVec = vec2(0.0, 0.45 * uLift * t * t);
    vec2 head = dir * dist + liftVec;
    vec2 tail = dir * max(dist - 0.14 * (1.0 - t * 0.65), 0.0) + vec2(0.0, 0.45 * uLift * max(t - 0.08, 0.0) * max(t - 0.08, 0.0));
    vec2 pa = p - tail;
    vec2 ba = head - tail;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
    float seg = length(pa - ba * h) * unit;
    float w = 1.4 + 1.3 * hash12(vec2(fi, 3.9));
    float k = smoothstep(w, max(0.0, w - 1.0), seg) * sparkFade;
    float pick = hash12(vec2(fi, 5.1));
    vec3 c = pick < 0.36 ? uFlame : pick < 0.72 ? uSecondary : uPrimary;
    acc = over(acc, c, k);
  }

  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Aerospace", values: { uPrimary: [0.97, 0.45, 0.09], uSecondary: [0.98, 0.75, 0.14], uFlame: [1, 0.96, 0.78] } },
    { name: "Emerald launch", values: { uPrimary: [0.06, 0.73, 0.51], uSecondary: [0.13, 0.83, 0.93], uFlame: [0.98, 0.8, 0.08] } },
    { name: "Bottom launch", values: { uOrigin: [0.5, 0.15], uLift: 0.95, uSize: 1.05 } },
    { name: "Compact card", values: { uSize: 0.55, uSparks: 14, uLift: 0.3 } },
  ],
};

export const launchShaders: ShaderEffect[] = [ignitionPlume, liftoffShockwave];
