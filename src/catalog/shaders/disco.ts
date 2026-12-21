import { glsl, HASH, NOISE, NOISE_PERIODIC, ROTATE } from "../glsl.js";
import type { ShaderEffect } from "../types.js";

const DISCO_MOOD_PRESETS = [
  { name: "70s gold", values: { uColorA: [1, 0.78, 0.25], uColorB: [1, 0.42, 0.18], uColorC: [1, 0.96, 0.82] } },
  { name: "Neon club", values: { uColorA: [1, 0.12, 0.58], uColorB: [0.12, 0.85, 1], uColorC: [0.65, 0.25, 1] } },
  { name: "Pastel roller rink", values: { uColorA: [1, 0.56, 0.78], uColorB: [0.48, 0.92, 0.88], uColorC: [0.76, 0.65, 1] } },
];

const SOUND_PULSE = `
bool soundDemo() { return uDemo && iBeat == 0.0 && dot(iAudio, iAudio) == 0.0; }
float demoKick() { return exp(-mod(iTime, 0.5) * 6.5); }
vec4 sound() {
  if (!soundDemo()) return iAudio;
  float k = demoKick();
  float mid = 0.4 + 0.12 * sin(iTime * 1.7) + 0.08 * sin(iTime * 3.1);
  return vec4(0.45 + 0.3 * k + 0.1 * mid, 0.3 + 0.65 * k, mid, 0.3 + 0.25 * sin(iTime * 4.2));
}
float beat() { return soundDemo() ? mod(iTime, 0.5) : iBeat; }
`.trim();

const PICK_PALETTE = `
vec3 discoColor(float idx) {
  float m = mod(floor(idx), 3.0);
  if (m < 0.5) return uColorA;
  if (m < 1.5) return uColorB;
  return uColorC;
}
`.trim();

export const discoBall: ShaderEffect = {
  kind: "shader",
  id: "disco-ball",
  name: "Disco ball",
  description:
    "Faceted mirror ball turning on its cable, its tiles glinting in coloured spots while throwing drifting flecks of light round the room.",
  category: "light",
  tags: ["disco", "background", "hero", "club", "party", "retro", "3d", "light"],
  source: glsl(
    `// Disco ball: faceted mirror ball hanging on a cable, catching coloured spots and throwing light flecks round a hazy room.
uniform vec3 uBackground;   // @control color default=#090612 label="Background"
uniform vec3 uColorA;       // @control color default=#FF2D95 label="Colour A"
uniform vec3 uColorB;       // @control color default=#2DD4FF label="Colour B"
uniform vec3 uColorC;       // @control color default=#FFD166 label="Colour C"
uniform float uBallSize;    // @control min=0.12 max=0.42 default=0.24 label="Ball size"
uniform int uTiles;         // @control min=8 max=36 default=20 label="Tile rows"
uniform float uSpeed;       // @control min=0 max=3 default=1 label="Speed"
uniform float uBrightness;  // @control min=0.2 max=2.5 default=1.2 label="Brightness"
uniform float uHaze;        // @control min=0 max=1.5 default=0.55 label="Haze"`,
    HASH,
    NOISE,
    ROTATE,
    PICK_PALETTE,
    `vec3 rotateY(vec3 v, float a) {
  float c = cos(a), s = sin(a);
  return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
}
vec3 rotateX(vec3 v, float a) {
  float c = cos(a), s = sin(a);
  return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float px = 1.0 / iResolution.y;
  float t = iTime * uSpeed;
  vec2 ballPos = vec2(0.0, 0.04);

  // Dark club backdrop with soft atmospheric haze.
  float roomNoise = vnoise(p * 2.5 + vec2(t * 0.08, -t * 0.05));
  vec3 col = uBackground * (0.85 + 0.3 * (0.5 - p.y));
  vec2 fromBall = p - ballPos;
  float distBall = length(fromBall);
  float angleBall = atan(fromBall.y, fromBall.x);

  // Volumetric haze halo and subtle radial shafts from the ball.
  float shaft = 0.55 + 0.45 * vnoise(vec2(angleBall * 9.0 + t * 0.35, distBall * 3.0 - t * 0.25));
  vec3 hazeTint = mix(mix(uColorA, uColorB, 0.5 + 0.5 * sin(angleBall * 2.0 + t * 0.4)), uColorC, 0.35);
  col += hazeTint * exp(-distBall * 2.4) * (0.28 + 0.32 * shaft) * uHaze * uBrightness;
  col += hazeTint * roomNoise * 0.06 * uHaze;

  // Thrown light flecks sweeping in curved latitude arcs around the room.
  float fleckMask = smoothstep(uBallSize * 1.02, uBallSize * 1.35, distBall);
  for (int layer = 0; layer < 2; layer++) {
    float fl = float(layer);
    float scale = mix(9.0, 14.0, fl);
    vec2 sp = vec2(
      atan(fromBall.x, 0.8 - fromBall.y * 0.35) * 1.6 + t * (0.28 + fl * 0.14),
      fromBall.y / (0.65 + 0.3 * dot(fromBall, fromBall))
    ) * scale;
    vec2 cell = floor(sp);
    vec2 f = fract(sp) - 0.5;
    vec2 h = hash22(cell + fl * 17.3);
    float keep = step(0.42, h.x);
    vec2 q = f - (h - 0.5) * 0.35;
    float r = 0.18 + 0.08 * h.y;
    float boxD = length(max(abs(q) - vec2(r * 1.15, r * 0.85), 0.0));
    float fleck = exp(-boxD * boxD * 110.0) * keep;
    float shimmer = 0.55 + 0.45 * sin(t * 2.6 + h.y * 18.0 + cell.x * 0.7);
    vec3 fc = discoColor(floor(h.y * 3.0) + cell.y);
    col += fc * fleck * shimmer * fleckMask * exp(-distBall * 0.9) * 0.55 * uBrightness;
  }

  // Hanging cable above the ball.
  float cableTop = ballPos.y + uBallSize * 0.96;
  if (p.y > cableTop) {
    float dx = abs(p.x - ballPos.x);
    float cable = smoothstep(3.5 * px, 1.0 * px, dx);
    float spec = smoothstep(1.8 * px, 0.0, abs(p.x - ballPos.x + 0.7 * px));
    vec3 cableCol = vec3(0.18, 0.17, 0.22) + vec3(0.45) * spec;
    col = mix(col, cableCol, cable);
  }

  // Faceted mirror ball sphere.
  vec2 q = (p - ballPos) / uBallSize;
  float r2 = dot(q, q);
  if (r2 < 1.0) {
    float z = sqrt(max(1.0 - r2, 0.0));
    vec3 n = vec3(q, z);
    float aa = smoothstep(1.0, 1.0 - 3.0 * px / uBallSize, r2);

    // Tilt slightly and spin around Y.
    vec3 nr = rotateY(rotateX(n, 0.18), t * 0.55);
    float lat = asin(clamp(nr.y, -1.0, 1.0));
    float lon = atan(nr.z, nr.x);

    float rows = float(uTiles);
    float latNorm = lat / 3.14159265 + 0.5;
    float rowIdx = floor(latNorm * rows);
    float rowLat = ((rowIdx + 0.5) / rows - 0.5) * 3.14159265;
    float cols = max(4.0, floor(rows * 2.0 * cos(rowLat) + 0.5));
    float lonNorm = lon / 6.2831853 + 0.5;
    float colIdx = floor(lonNorm * cols);

    vec2 tileF = vec2(fract(lonNorm * cols), fract(latNorm * rows)) - 0.5;
    float edge = max(abs(tileF.x), abs(tileF.y));
    float tileMask = smoothstep(0.49, 0.41, edge);

    // Perturbed flat facet normal in local space, then rotated back to view space.
    float colLon = ((colIdx + 0.5) / cols - 0.5) * 6.2831853;
    vec2 jitter = (hash22(vec2(rowIdx, colIdx)) - 0.5) * 0.14;
    float fLat = rowLat + jitter.y;
    float fLon = colLon + jitter.x;
    vec3 localN = vec3(cos(fLat) * cos(fLon), sin(fLat), cos(fLat) * sin(fLon));
    vec3 facetN = normalize(rotateX(rotateY(localN, -t * 0.55), -0.18));

    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 R = reflect(-V, facetN);

    // Three coloured spot lights illuminating the facets.
    vec3 l1 = normalize(vec3(-0.75, 0.65, 0.6));
    vec3 l2 = normalize(vec3(0.75, 0.55, 0.65));
    vec3 l3 = normalize(vec3(0.0, -0.55, 0.85));

    float s1 = pow(max(dot(R, l1), 0.0), 28.0);
    float s2 = pow(max(dot(R, l2), 0.0), 28.0);
    float s3 = pow(max(dot(R, l3), 0.0), 22.0);
    float d1 = max(dot(facetN, l1), 0.0) * 0.28;
    float d2 = max(dot(facetN, l2), 0.0) * 0.28;
    float d3 = max(dot(facetN, l3), 0.0) * 0.22;

    // Mirror reflection of the room + coloured spots.
    float env = 0.12 + 0.16 * hash12(vec2(rowIdx * 3.1, colIdx * 1.7));
    vec3 tileCol = uBackground * 1.8 + vec3(env) * (0.5 + 0.5 * facetN.y);
    tileCol += uColorA * (d1 + s1 * 1.6);
    tileCol += uColorB * (d2 + s2 * 1.6);
    tileCol += uColorC * (d3 + s3 * 1.4);
    tileCol += vec3(1.0) * pow(max(s1 + s2 + s3, 0.0), 2.5) * 0.7;

    float fresnel = pow(1.0 - z, 3.0) * 0.35;
    tileCol += mix(uColorA, uColorB, 0.5) * fresnel;

    vec3 grout = vec3(0.04, 0.03, 0.06);
    vec3 ballCol = mix(grout, tileCol * uBrightness, tileMask);
    col = mix(col, ballCol, aa);
  }

  col = col / (1.0 + max(col - 1.0, 0.0) * 0.55);
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: DISCO_MOOD_PRESETS,
};

export const mirrorBallFlecks: ShaderEffect = {
  kind: "shader",
  id: "mirror-ball-flecks",
  name: "Mirror ball flecks",
  description:
    "Rows of soft squarish light flecks sweeping across the frame, curving as they would off a turning mirror ball.",
  category: "overlay",
  transparent: true,
  tags: ["disco", "overlay", "light", "party", "club", "sparkle", "retro", "loop"],
  loop: 8,
  source: glsl(
    `// Mirror ball flecks: thrown light flecks sweeping in curved rows across the frame.
uniform vec3 uBackground;       // @control color default=#090612 label="Background"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=0 label="Background opacity"
uniform vec3 uColorA;           // @control color default=#FF2D95 label="Colour A"
uniform vec3 uColorB;           // @control color default=#2DD4FF label="Colour B"
uniform vec3 uColorC;           // @control color default=#FFD166 label="Colour C"
uniform float uFleckSize;       // @control min=0.15 max=0.85 default=0.42 label="Fleck size"
uniform float uDensity;         // @control min=4 max=24 default=11 label="Density"
uniform float uSpeed;           // @control min=0 max=3 default=1 label="Speed"
uniform float uBrightness;      // @control min=0.2 max=2.5 default=1.15 label="Brightness"
uniform float uHaze;            // @control min=0 max=1.5 default=0.45 label="Haze"`,
    HASH,
    NOISE_PERIODIC,
    PICK_PALETTE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float phase = iTime * uSpeed / 8.0;
  float wAng = phase * 6.2831853;

  vec3 col = uBackground * uBackgroundAlpha;
  vec3 flecks = vec3(0.0);
  float lightAlpha = 0.0;

  // Three curved latitude-projected layers sweeping across the frame.
  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer);
    float scale = uDensity * (0.72 + fl * 0.28);
    float dirSign = (layer == 1) ? -1.0 : 1.0;
    float cellsPerLoop = floor(8.0 * 0.34 * (0.8 + fl * 0.25) * scale + 0.5);

    // Spherical/wall projection so rows curve naturally as from a turning ball above.
    vec2 sp = vec2(
      atan(p.x, 0.85 - p.y * 0.42) * 1.45 * scale + phase * dirSign * cellsPerLoop,
      (p.y - 0.12 + fl * 0.07) / (0.62 + 0.32 * dot(p, p)) * scale
    );

    vec2 cell = floor(sp);
    vec2 wCell = vec2(mod(cell.x, max(cellsPerLoop, 1.0)), cell.y);
    vec2 f = fract(sp) - 0.5;
    vec2 h = hash22(wCell + fl * 23.7);

    float keep = step(0.32, h.x);
    vec2 q = f - (h - 0.5) * 0.28;
    float s = uFleckSize * (0.28 + 0.18 * h.y);
    // Soft squarish fleck, slightly stretched along the sweep arc.
    vec2 halfExt = vec2(s * 1.18, s * 0.82);
    float boxD = length(max(abs(q) - halfExt, 0.0));
    float core = exp(-boxD * boxD * 95.0);
    float halo = exp(-boxD * boxD * 14.0) * 0.35 * uHaze;

    float shimmer = 0.6 + 0.4 * sin(wAng * 4.0 + h.y * 19.0 + wCell.x * 0.8);
    float layerWeight = (1.0 - fl * 0.18) * keep * shimmer;
    vec3 fc = discoColor(floor(h.y * 3.0) + wCell.y + fl);

    float w = (core + halo) * layerWeight;
    flecks += fc * w;
    lightAlpha += (core * 0.9 + halo * 0.5) * layerWeight;
  }

  // Subtle atmospheric haze between flecks.
  float fog = vnoiseP(p * 2.8 + vec2(phase * 3.0, -phase * 3.0), vec2(3.0, 3.0));
  vec3 hazeCol = mix(uColorA, uColorB, 0.5 + 0.5 * p.x) * fog * 0.08 * uHaze;

  vec3 added = (flecks * 0.72 + hazeCol) * uBrightness;
  col += added;
  lightAlpha = clamp(lightAlpha * 0.72 * uBrightness + fog * 0.05 * uHaze, 0.0, 1.0);

  float a = clamp(uBackgroundAlpha + lightAlpha * (1.0 - uBackgroundAlpha), 0.0, 1.0);
  fragColor = vec4(col / max(a, 1e-4), a);
}`,
  ),
  presets: [
    ...DISCO_MOOD_PRESETS,
    { name: "With background", values: { uBackgroundAlpha: 1 } },
  ],
};

export const discoFloor: ShaderEffect = {
  kind: "shader",
  id: "disco-floor",
  name: "Disco floor",
  description:
    "Light-up dance floor in perspective with glossy reflections and colour patterns pulsing on the beat.",
  category: "light",
  tags: ["disco", "background", "floor", "club", "party", "audio", "beat", "retro"],
  source: glsl(
    `// Disco floor: perspective illuminated dance floor with chase, checker, ripple and random patterns, glossy reflection and beat pulse.
uniform vec3 uBackground;   // @control color default=#070510 label="Background"
uniform vec3 uColorA;       // @control color default=#FF2D95 label="Colour A"
uniform vec3 uColorB;       // @control color default=#2DD4FF label="Colour B"
uniform vec3 uColorC;       // @control color default=#FFD166 label="Colour C"
uniform int uPattern;       // @control min=0 max=3 default=0 label="Pattern (0 chase, 1 checker, 2 ripple, 3 random)"
uniform float uTileSize;    // @control min=0.25 max=1.5 default=0.65 label="Tile size"
uniform float uSpeed;       // @control min=0 max=3 default=1 label="Speed"
uniform float uBrightness;  // @control min=0.2 max=2.5 default=1.2 label="Brightness"
uniform float uHaze;        // @control min=0 max=1.5 default=0.55 label="Haze"
uniform bool uDemo;         // @control default=true label="Demo when silent"`,
    HASH,
    NOISE,
    SOUND_PULSE,
    PICK_PALETTE,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float t = iTime * uSpeed;
  vec4 snd = sound();
  float beatAge = beat();
  float pulse = beatAge >= 0.0 ? exp(-beatAge * 6.0) : 0.0;
  float bass = snd.y;

  float horizon = 0.16;
  vec3 col = uBackground;

  if (p.y < horizon) {
    float dy = max(horizon - p.y, 0.012);
    float depth = 1.0 / dy;
    vec2 fp = vec2(p.x * depth, depth * 0.7);
    vec2 grid = fp / max(uTileSize, 0.1);
    vec2 id = floor(grid);
    vec2 f = fract(grid) - 0.5;

    // Pattern selection: 0 chase, 1 checker, 2 ripple, 3 random.
    float cIdx = 0.0;
    float patLit = 1.0;
    if (uPattern == 0) {
      float wave = id.x * 0.45 + id.y * 0.7 - t * 2.6;
      cIdx = floor(wave * 0.5);
      patLit = 0.45 + 0.55 * (0.5 + 0.5 * sin(wave * 2.2));
    } else if (uPattern == 1) {
      float chk = mod(id.x + id.y, 2.0);
      float flip = mod(floor(t * 1.5), 2.0);
      cIdx = chk + floor(t * 0.6);
      patLit = mix(0.28, 1.0, abs(chk - flip));
    } else if (uPattern == 2) {
      float ring = length(id - vec2(0.0, 5.5)) - t * 3.2;
      cIdx = floor(ring * 0.55);
      patLit = 0.35 + 0.65 * pow(0.5 + 0.5 * cos(ring * 2.4), 2.0);
    } else {
      float stepT = floor(t * 2.0 + hash12(id) * 4.0);
      float h = hash12(id + stepT * 0.13);
      cIdx = floor(h * 3.0);
      patLit = 0.25 + 0.75 * smoothstep(0.25, 0.85, h);
    }

    vec3 tileCol = discoColor(cIdx);
    // Anti-alias grout lines as depth increases.
    float groutFade = smoothstep(22.0, 3.0, depth);
    float boxD = max(abs(f.x), abs(f.y));
    float tileMask = mix(0.85, smoothstep(0.47, 0.40, boxD), groutFade);
    float bulb = mix(0.8, 0.5 + 0.65 * exp(-dot(f, f) * 4.0), groutFade);

    float beatBoost = 1.0 + 0.42 * pulse + 0.25 * bass;
    vec3 lit = tileCol * patLit * bulb * beatBoost * uBrightness;

    // Glossy specular sheen across the glass tiles.
    float gloss = pow(max(1.0 - abs(p.x) * 0.75, 0.0), 3.0) * exp(-dy * 2.2) * 0.35;
    vec3 floorCol = mix(uBackground * 0.5, lit + vec3(gloss) * mix(tileCol, vec3(1.0), 0.5), tileMask);

    // Horizon distance fog.
    float fog = 1.0 - exp(-dy * 2.6);
    vec3 horizonGlow = mix(uColorA, uColorB, 0.5 + 0.5 * sin(t * 0.4)) * (0.28 + 0.2 * pulse) * uHaze;
    col = mix(uBackground + horizonGlow, floorCol, fog);
  } else {
    // Upper club haze reflecting the floor's colours.
    float above = p.y - horizon;
    float mist = vnoise(vec2(p.x * 2.2 + t * 0.12, p.y * 3.0 - t * 0.08));
    vec3 glow = mix(uColorA, uColorB, 0.5 + 0.5 * sin(p.x * 1.8 + t * 0.4));
    glow = mix(glow, uColorC, 0.25 * mist);
    col += glow * exp(-above * 3.2) * (0.35 + 0.25 * pulse + 0.15 * bass) * uHaze * uBrightness;
  }

  col = col / (1.0 + max(col - 1.0, 0.0) * 0.55);
  fragColor = vec4(col, 1.0);
}`,
  ),
  presets: DISCO_MOOD_PRESETS,
};

export const laserShow: ShaderEffect = {
  kind: "shader",
  id: "laser-show",
  name: "Laser show",
  description:
    "Fans of thin laser beams sweeping and crossing through haze, pulsing on the beat.",
  category: "light",
  transparent: true,
  tags: ["disco", "background", "overlay", "laser", "club", "party", "audio", "beat"],
  source: glsl(
    `// Laser show: fans of thin beams sweeping and crossing through haze, pulsing on the beat.
uniform vec3 uBackground;       // @control color default=#05040D label="Background"
uniform float uBackgroundAlpha; // @control min=0 max=1 default=0 label="Background opacity"
uniform vec3 uColorA;           // @control color default=#FF2D95 label="Colour A"
uniform vec3 uColorB;           // @control color default=#2DD4FF label="Colour B"
uniform vec3 uColorC;           // @control color default=#FFD166 label="Colour C"
uniform int uBeams;             // @control min=3 max=14 default=7 label="Beams per fan"
uniform float uSpread;          // @control min=15 max=115 default=62 label="Spread (deg)"
uniform float uSpeed;           // @control min=0 max=3 default=1 label="Speed"
uniform float uBrightness;      // @control min=0.2 max=2.5 default=1.2 label="Brightness"
uniform float uHaze;            // @control min=0 max=1.5 default=0.6 label="Haze"
uniform float uStrobe;          // @control min=0 max=1 default=0 label="Strobe"
uniform bool uDemo;             // @control default=true label="Demo when silent"`,
    HASH,
    NOISE,
    SOUND_PULSE,
    PICK_PALETTE,
    `float fanBeams(vec2 p, vec2 orig, float baseAng, float spreadRad, float t, float seed) {
  vec2 d = p - orig;
  float dist = length(d);
  float ang = atan(d.y, d.x);
  float acc = 0.0;
  float n = float(uBeams);
  for (int i = 0; i < 14; i++) {
    if (i >= uBeams) break;
    float fi = float(i);
    float frac = n > 1.0 ? (fi / (n - 1.0) - 0.5) : 0.0;
    float beamAng = baseAng + frac * spreadRad + 0.04 * sin(t * 1.4 + fi * 1.3 + seed);
    float diff = abs(atan(sin(ang - beamAng), cos(ang - beamAng)));
    float perp = dist * diff;
    float core = exp(-perp * 210.0);
    float bloom = exp(-perp * 22.0) * 0.22;
    acc += (core + bloom) * smoothstep(0.0, 0.03, dist) * exp(-dist * 0.42);
  }
  // Emitter diode glow.
  acc += exp(-dist * 24.0) * 0.85;
  return acc;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float aspect = iResolution.x / iResolution.y;
  float t = iTime * uSpeed;
  vec4 snd = sound();
  float beatAge = beat();
  float pulse = beatAge >= 0.0 ? exp(-beatAge * 6.5) : 0.0;
  float bass = snd.y;

  float spreadRad = radians(uSpread);
  float sweep1 = -1.5708 + 0.38 * sin(t * 0.72) + 0.14 * bass * sin(t * 1.5);
  float sweep2 = -1.5708 - 0.38 * sin(t * 0.65 + 0.9) - 0.14 * bass * cos(t * 1.3);

  vec2 origL = vec2(-0.48 * aspect, 0.48);
  vec2 origR = vec2(0.48 * aspect, 0.48);
  vec2 origC = vec2(0.0, 0.52);

  float fL = fanBeams(p, origL, sweep1 + 0.34, spreadRad, t, 1.1);
  float fR = fanBeams(p, origR, sweep2 - 0.34, spreadRad, t, 2.7);
  float fC = fanBeams(p, origC, -1.5708 + 0.28 * cos(t * 0.52), spreadRad * 0.8, t * 1.1, 4.3);

  // Atmospheric haze catching the lasers.
  float fog = 0.55 + 0.55 * vnoise(p * 3.2 + vec2(t * 0.25, -t * 0.18));
  float hazeMod = mix(1.0, fog, clamp(uHaze, 0.0, 1.0));

  vec3 beams = (uColorA * fL + uColorB * fR + uColorC * fC * 0.85) * hazeMod;
  float beatBoost = 0.9 + 0.45 * pulse + 0.25 * bass;

  // Optional opt-in strobe (0 by default).
  float burst = step(1.0 - uStrobe * 0.55, hash12(vec2(floor(iTime * 1.5), 5.0)));
  float strobe = uStrobe * burst * step(0.65, fract(iTime * 8.0));

  vec3 added = beams * beatBoost * uBrightness + vec3(strobe * 0.45);
  vec3 col = uBackground * uBackgroundAlpha + added;

  float lum = max(added.r, max(added.g, added.b));
  float lightAlpha = clamp(1.0 - exp(-lum * 1.15), 0.0, 1.0);
  float a = clamp(uBackgroundAlpha + lightAlpha * (1.0 - uBackgroundAlpha), 0.0, 1.0);

  col = col / (1.0 + max(col - 1.0, 0.0) * 0.5);
  fragColor = vec4(col / max(a, 1e-4), a);
}`,
  ),
  presets: [
    ...DISCO_MOOD_PRESETS,
    { name: "With background", values: { uBackgroundAlpha: 1 } },
  ],
};

/** Disco light effects: faceted mirror ball, thrown flecks, perspective dance floor and laser show. */
export const discoShaders: ShaderEffect[] = [
  discoBall,
  mirrorBallFlecks,
  discoFloor,
  laserShow,
];
