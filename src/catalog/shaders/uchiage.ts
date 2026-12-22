import { glsl, HASH, PATH } from "../glsl.js";
import type { ShaderEffect } from "../types.js";

/*
 * Transparent WebGL2 overlays inspired by Uchiage's brand language:
 * drifting notched sakura petals (day-mode companion to fireworks) and
 * directional critical-path pulses running along a DAG curve or custom path.
 */

const OVER = `
vec4 over(vec4 acc, vec3 c, float a) {
  float aa = clamp(a, 0.0, 1.0);
  return vec4(acc.rgb * (1.0 - aa) + c * aa, acc.a * (1.0 - aa) + aa);
}
vec4 unpremultiply(vec4 acc) {
  return vec4(clamp(acc.rgb / max(acc.a, 1e-4), 0.0, 1.0), clamp(acc.a, 0.0, 1.0));
}`.trim();

export const sakuraDrift: ShaderEffect = {
  kind: "shader",
  id: "sakura-drift",
  name: "Sakura drift",
  description: "Sparse layers of notched cherry blossom petals drifting and fluttering gently across the frame, a calm day-mode companion to fireworks.",
  category: "overlay",
  tags: ["overlay", "sakura", "petals", "japanese", "spring", "particles", "loop", "uchiage"],
  transparent: true,
  loop: 8,
  source: glsl(
    `// Sakura drift: layered notched cherry blossom petals fluttering softly in the breeze.
uniform vec3 uColorA;    // @control color default=#F5B5C0 label="Petal light"
uniform vec3 uColorB;    // @control color default=#F08A96 label="Petal blush"
uniform float uDensity;  // @control min=0 max=1 default=0.45 label="Density"
uniform float uWind;     // @control min=-2 max=2 default=0.55 label="Wind"
uniform float uSpeed;    // @control min=0 max=3 default=0.65 label="Fall speed"
uniform float uSize;     // @control min=0.3 max=2 default=1 label="Size"
uniform int uLayers;     // @control min=1 max=5 default=3 label="Layers"`,
    OVER,
    HASH,
    `float sakuraPetalSd(vec2 p, float r) {
  // Teardrop petal with a gentle cherry-blossom notch at the tip (+y).
  vec2 q = vec2(abs(p.x), p.y);
  float w = r * (0.62 - 0.16 * clamp(-q.y / max(r, 1e-4), -1.0, 1.0));
  vec2 s = q / vec2(max(w, 1e-4), max(r, 1e-4));
  float body = length(s * vec2(1.0, 0.92 + 0.12 * clamp(s.y, -1.0, 1.0))) - 1.0;
  float notch = length(vec2(q.x, q.y - r * 0.98)) - r * 0.28;
  return max(body * r * 0.72, -notch);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = fragCoord / iResolution.y;
  float px = 1.0 / iResolution.y;
  vec4 acc = vec4(0.0);

  for (int i = 0; i < 5; i++) {
    if (i >= uLayers) break;
    float fi = float(i);
    float depth = (fi + 1.0) / float(max(uLayers, 1));
    float scale = mix(11.0, 4.4, depth);
    float phaseT = iTime / 8.0;
    float w = phaseT * 6.2831853;
    float cellsX = floor((uWind / 0.55) * mix(10.0, 6.0, depth) + 0.5);
    float cellsY = -floor(uSpeed * mix(9.0, 6.0, depth) + 0.5);
    vec2 q = p * scale - vec2(cellsX, cellsY) * phaseT + fi * 13.7;
    // One loop moves the grid by (cellsX, cellsY): only cells that far apart share a petal.
    vec2 id = floor(q);
    if (abs(cellsY) >= 1.0) id -= floor((id.y + 0.5) / cellsY) * vec2(cellsX, cellsY);
    else if (abs(cellsX) >= 1.0) id.x -= floor((id.x + 0.5) / cellsX) * cellsX;
    vec2 h = hash22(id + fi * 7.3);
    if (hash12(id + 4.1 + fi * 2.9) > uDensity) continue;

    float phase = w * (1.0 + floor(h.x * 2.0)) + h.y * 6.2831853;
    vec2 centre = (h - 0.5) * 0.26 + vec2(sin(phase) * 0.14, cos(phase * 1.0) * 0.05);
    vec2 dp = fract(q) - 0.5 - centre;

    // Gentle tumble and 3D foreshortening as the petal catches the breeze.
    float ang = phase + h.x * 6.2831853;
    float ca = cos(ang);
    float sa = sin(ang);
    vec2 rp = mat2(ca, -sa, sa, ca) * dp;
    float flutter = 0.42 + 0.58 * abs(cos(phase * 1.0 + h.y * 4.2));
    rp.x /= max(flutter, 0.28);

    float r = 0.115 * uSize * (0.68 + 0.55 * hash12(id + 11.4));
    float sd = sakuraPetalSd(rp, r);
    float aa = max(px * scale * 1.25, r * mix(0.28, 0.09, depth));
    float mask = 1.0 - smoothstep(-aa * 0.4, aa, sd);
    if (mask <= 0.002) continue;

    float grad = clamp(0.5 - rp.y / max(r * 1.9, 1e-4), 0.0, 1.0);
    vec3 col = mix(uColorA, uColorB, grad);
    float alpha = mask * mix(0.42, 0.88, depth);
    acc = over(acc, col, alpha);
  }

  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Spring breeze", values: { uColorA: [0.96, 0.71, 0.75], uColorB: [0.94, 0.54, 0.59], uDensity: 0.45, uWind: 0.55, uSpeed: 0.65, uLayers: 3 } },
    { name: "Night sakura", values: { uColorA: [1, 0.62, 0.71], uColorB: [0.85, 0.35, 0.55], uDensity: 0.38, uWind: 0.35, uSpeed: 0.45, uLayers: 4 } },
    { name: "Full bloom", values: { uDensity: 0.82, uWind: 0.9, uSpeed: 0.95, uSize: 1.15, uLayers: 5 } },
    { name: "Whisper", values: { uDensity: 0.22, uWind: 0.25, uSpeed: 0.35, uSize: 0.85, uLayers: 2 } },
  ],
};

export const criticalPathPulse: ShaderEffect = {
  kind: "shader",
  id: "critical-path-pulse",
  name: "Critical path pulse",
  description: "Directional pulses gliding along a DAG curve or custom SVG path, with milestone nodes that brighten as each pulse crosses them.",
  category: "path",
  tags: ["path", "dag", "critical-path", "timeline", "glow", "overlay", "ui", "uchiage"],
  transparent: true,
  loop: 4,
  source: glsl(
    `// Critical path pulse: glowing directional pulses travelling along a DAG curve or uPath with milestone nodes.
uniform vec3 uBase;         // @control color default=#6366F1 label="Base path"
uniform vec3 uPulse;        // @control color default=#818CF8 label="Pulse colour"
uniform vec3 uAlert;        // @control color default=#F59E0B label="Critical accent"
uniform float uAlertMix;    // @control min=0 max=1 default=0.35 label="Critical blend"
uniform float uThickness;   // @control min=0.002 max=0.03 default=0.007 label="Line thickness"
uniform float uGlow;        // @control min=0 max=2 default=0.9 label="Glow"
uniform int uPulses;        // @control min=1 max=4 default=2 label="Pulses"
uniform float uSpeed;       // @control min=0.1 max=3 default=1 label="Speed"
uniform int uNodes;         // @control min=0 max=5 default=3 label="Milestone nodes"
uniform sampler2D uPath;    // @control path default="" label="Custom path"`,
    OVER,
    PATH,
    `vec2 cpmDefaultPt(float t, float aspect) {
  float x = mix(-0.38 * aspect, 0.38 * aspect, t);
  // Smooth S-stepped DAG route between milestones.
  float s1 = smoothstep(0.08, 0.36, t);
  float s2 = smoothstep(0.42, 0.72, t);
  float s3 = smoothstep(0.76, 0.94, t);
  float y = 0.0 + 0.14 * s1 - 0.28 * s2 + 0.14 * s3;
  return vec2(x, y);
}

// Nearest point on the default curve between t = a and b: distance and t.
vec2 cpmNearestIn(vec2 p, float aspect, float a, float b) {
  vec2 best = vec2(1e6, a);
  vec2 prev = cpmDefaultPt(a, aspect);
  const int STEPS = 14;
  for (int i = 1; i <= STEPS; i++) {
    vec2 cur = cpmDefaultPt(mix(a, b, float(i) / float(STEPS)), aspect);
    vec2 ab = cur - prev;
    float h = clamp(dot(p - prev, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
    float d = length(p - (prev + ab * h));
    if (d < best.x) best = vec2(d, mix(a, b, (float(i - 1) + h) / float(STEPS)));
    prev = cur;
  }
  return best;
}

// A coarse pass over the curve, then a fine one round the best point.
vec2 cpmDefaultNearest(vec2 p, float aspect) {
  float t = cpmNearestIn(p, aspect, 0.0, 1.0).y;
  return cpmNearestIn(p, aspect, max(t - 0.08, 0.0), min(t + 0.08, 1.0));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / max(iResolution.y, 1.0);
  float aspect = iResolution.x * px;
  vec2 p = (fragCoord - 0.5 * iResolution.xy) * px;

  bool onPath = pathLength(uPath) > 0.0;
  float totalLen = onPath ? pathLength(uPath) : 1.0;
  vec4 near = onPath ? pathNearest(uPath, fragCoord) : vec4(0.0);
  vec2 fallback = onPath ? vec2(0.0) : cpmDefaultNearest(p, aspect);
  float d = onPath ? near.x * px : fallback.x;
  float s = onPath ? clamp(near.y / max(totalLen, 1e-4), 0.0, 1.0) : fallback.y;

  float w = max(uThickness, px);
  float lineCore = clamp(1.0 - (d - 0.5 * w) / max(px * 1.1, 1e-4), 0.0, 1.0);
  float lineGlow = exp(-d / max(w * 2.4 + 0.012, px));

  // Directional travelling pulses along s in [0, 1].
  int nPulses = clamp(uPulses, 1, 4);
  float tailLen = 0.24;
  float pulseStrength = 0.0;
  float pulseHead = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= nPulses) break;
    float head = fract(iTime * 0.25 * uSpeed + float(i) / float(nPulses));
    float dist = fract(head - s);
    float tail = dist < tailLen ? pow(1.0 - dist / tailLen, 1.5) * smoothstep(0.0, 0.018, dist) : 0.0;
    // Falls off ahead of the head as well, so the glow has no hard edge.
    float ahead = min(dist, 1.0 - dist);
    float tip = exp(-ahead * ahead / 0.0008);
    pulseStrength = max(pulseStrength, tail);
    pulseHead = max(pulseHead, tip);
  }

  vec3 pulseCol = mix(uPulse, uAlert, clamp(uAlertMix, 0.0, 1.0));
  vec4 acc = vec4(0.0);
  acc = over(acc, uBase, lineCore * 0.42);
  acc = over(acc, pulseCol, lineCore * pulseStrength * 0.95);
  acc = over(acc, mix(pulseCol, vec3(1.0), 0.5), lineCore * pulseHead * 0.9);
  acc = over(acc, pulseCol, lineGlow * (pulseStrength * 0.55 + pulseHead * 0.35) * uGlow);

  // Milestone nodes along the curve that brighten when a pulse passes.
  int nNodes = clamp(uNodes, 0, 5);
  for (int k = 0; k < 5; k++) {
    if (k >= nNodes) break;
    float nt = nNodes == 1 ? 0.5 : float(k) / float(nNodes - 1);
    float sNode = mix(0.06, 0.94, nt);
    vec2 nodePos;
    if (onPath) {
      vec4 np = pathAt(uPath, sNode * totalLen);
      nodePos = (np.xy - 0.5 * iResolution.xy) * px;
    } else {
      nodePos = cpmDefaultPt(sNode, aspect);
    }

    float nd = length(p - nodePos);
    float nodeR = max(w * 2.1, 0.018);
    float ring = clamp(1.0 - (abs(nd - nodeR) - w * 0.65) / max(px * 1.1, 1e-4), 0.0, 1.0);
    float fill = clamp(1.0 - (nd - nodeR * 0.48) / max(px * 1.1, 1e-4), 0.0, 1.0);

    float lit = 0.0;
    for (int i = 0; i < 4; i++) {
      if (i >= nPulses) break;
      float head = fract(iTime * 0.25 * uSpeed + float(i) / float(nPulses));
      float dS = abs(fract(head - sNode + 0.5) - 0.5);
      lit = max(lit, exp(-dS * dS / 0.0045));
    }

    float nHalo = exp(-nd / max(nodeR * 1.8, px)) * lit * 0.65 * uGlow;
    vec3 nCol = mix(uBase, pulseCol, lit);
    acc = over(acc, pulseCol, nHalo);
    acc = over(acc, nCol, ring * (0.55 + 0.45 * lit));
    acc = over(acc, mix(uBase, vec3(1.0), lit * 0.85), fill * (0.5 + 0.5 * lit));
  }

  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Indigo flow", values: { uBase: [0.39, 0.4, 0.95], uPulse: [0.51, 0.55, 0.97], uAlert: [0.96, 0.62, 0.04], uAlertMix: 0.35 } },
    { name: "Zero-slack critical", values: { uBase: [0.96, 0.62, 0.04], uPulse: [0.98, 0.75, 0.14], uAlert: [0.96, 0.25, 0.37], uAlertMix: 0.65, uSpeed: 1.4, uPulses: 3 } },
    { name: "Completed chain", values: { uBase: [0.06, 0.73, 0.51], uPulse: [0.2, 0.83, 0.6], uAlert: [0.65, 0.95, 0.82], uAlertMix: 0.5, uSpeed: 0.75, uPulses: 1 } },
    { name: "Subtle edge", values: { uThickness: 0.004, uGlow: 0.45, uNodes: 0, uPulses: 1, uAlertMix: 0.1 } },
  ],
};

/** Uchiage-inspired transparent shaders: drifting sakura petals and directional critical-path pulses. */
export const uchiageShaders: ShaderEffect[] = [sakuraDrift, criticalPathPulse];
