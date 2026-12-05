import { glsl, HASH, NOISE } from "../glsl.js";
import type { ShaderEffect } from "../types.js";

/*
 * Light and particles for game progression moments, to lay over a character,
 * a card or a HUD: the aura of a level-up, coins fountaining out of a reward,
 * the beam that marks dropped loot and orbs of XP flying to the bar. They
 * draw on clear. The one-shots run on `uProgress` (0 → 1) with an `uAnimate`
 * loop for previews; the loot beam plays for as long as the loot lies there.
 * Lengths are in screen heights times `uSize`, so each keeps its shape at
 * any aspect ratio.
 */

/** `over(acc, colour, alpha)` onto a premultiplied accumulator; `unpremultiply(acc)` as the output. */
const OVER = `
vec4 over(vec4 acc, vec3 c, float a) {
  return vec4(acc.rgb * (1.0 - a) + c * a, acc.a * (1.0 - a) + a);
}
vec4 unpremultiply(vec4 acc) {
  return vec4(acc.rgb / max(acc.a, 1e-4), acc.a);
}`.trim();

/** `glow(acc, colour, amount)`: light added to a premultiplied accumulator, its coverage growing with it. */
const GLOW = `
vec4 glow(vec4 acc, vec3 c, float a) {
  a = clamp(a, 0.0, 1.0);
  return vec4(acc.rgb + c * a * (1.0 - 0.5 * acc.a), acc.a + a * (1.0 - acc.a));
}
vec4 lit(vec4 acc) {
  return vec4(min(acc.rgb / max(acc.a, 1e-4), 1.0), clamp(acc.a, 0.0, 1.0));
}`.trim();

export const levelUpAura: ShaderEffect = {
  kind: "shader",
  id: "level-up-aura",
  name: "Level-up aura",
  description: "The light a character stands in when it levels up: a pillar shooting up from a point on the ground, rings rising through it and spreading across the floor, and motes drifting up as it fades.",
  category: "game",
  tags: ["game", "progression", "level-up", "aura", "pillars", "light", "ring", "overlay", "one-shot"],
  transparent: true,
  loop: 2.6,
  rest: 0.9,
  source: glsl(
    `// Level-up aura: a pillar of light, rings rising through it and across the floor, and motes, as uProgress goes 0 → 1.
uniform vec2 uOrigin;          // @control min=0 max=1 default=0.5,0.18 label="Feet (0–1)"
uniform vec3 uColor;           // @control color default=#FACC15 label="Light"
uniform vec3 uColor2;          // @control color default=#FFF7D6 label="Core"
uniform float uSize;           // @control min=0.3 max=1.6 default=1 label="Size"
uniform float uWidth;          // @control min=0.05 max=0.5 default=0.16 label="Pillar width"
uniform int uMotes;            // @control min=0 max=24 default=14 label="Motes"
uniform bool uAnimate;         // @control default=true label="Animate"
uniform float uProgress;       // @control min=0 max=1 default=0.35 label="Progress (when still)"`,
    HASH,
    GLOW,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float t = uAnimate ? fract(iTime / 2.6) / 0.92 : clamp(uProgress, 0.0, 1.0);
  if (t > 1.0) {
    fragColor = vec4(0.0);
    return;
  }
  float unit = iResolution.y * uSize;
  float px = 1.5 / unit;
  vec2 p = (fragCoord - uOrigin * iResolution.xy) / unit;
  float fade = 1.0 - smoothstep(0.6, 1.0, t);
  float rise = 1.0 - pow(1.0 - min(t * 3.0, 1.0), 3.0);
  vec4 acc = vec4(0.0);

  // The pillar: bright in the middle, shooting up from the floor and thinning as it fades.
  float w = uWidth * (0.55 + 0.45 * fade);
  float top = 1.5 * rise;
  if (abs(p.x) < w * 3.0 && p.y > -0.05) {
    float across = exp(-pow(p.x / w, 2.0) * 2.4);
    float up = smoothstep(-0.03, 0.03, p.y) * (1.0 - smoothstep(top * 0.55, top + 0.02, p.y));
    float streak = 0.75 + 0.25 * sin(p.x / w * 9.0 + sin(p.y * 7.0 - t * 16.0));
    acc = glow(acc, uColor, 0.75 * across * up * streak * fade);
    acc = glow(acc, uColor2, 0.9 * exp(-pow(p.x / (w * 0.38), 2.0)) * up * fade);
  }

  // Rings across the floor, flattened as a floor is seen: two, one after the other.
  for (int i = 0; i < 2; i++) {
    float tr = t * 1.5 - float(i) * 0.22;
    if (tr <= 0.0 || tr >= 1.0) continue;
    float rr = (0.12 + 0.75 * (1.0 - pow(1.0 - tr, 2.5))) * (0.8 + 2.0 * uWidth);
    float d = abs(length(vec2(p.x, p.y / 0.28)) - rr);
    acc = glow(acc, uColor, smoothstep(0.02 + px, 0.0, d) * (1.0 - tr) * (1.0 - tr));
  }

  // Rings rising through the pillar, narrowing as they climb.
  if (abs(p.x) < w * 2.6) {
    for (int i = 0; i < 3; i++) {
      float y = 1.35 * (t * 1.25 - float(i) * 0.16);
      if (y <= 0.0 || y > top) continue;
      float rr = w * (1.9 - 0.7 * y);
      float d = abs(length(vec2(p.x, (p.y - y) / 0.26)) - rr);
      acc = glow(acc, uColor2, smoothstep(0.012 + px, 0.0, d) * fade * (1.0 - smoothstep(0.9, 1.4, y)));
    }
  }

  // Motes drifting up either side.
  int n = clamp(uMotes, 0, 24);
  if (abs(p.x) < w * 4.0 + 0.05 && p.y > -0.05 && p.y < 1.5) {
    for (int i = 0; i < 24; i++) {
      if (i >= n) break;
      float fi = float(i);
      vec2 h = hash22(vec2(fi, 3.7));
      float life = fract(h.y + t * (0.7 + 0.6 * h.x));
      vec2 c = vec2((h.x - 0.5) * w * 7.0 + 0.02 * sin(t * 9.0 + fi), 1.3 * life * rise);
      float r = (0.006 + 0.008 * hash12(vec2(fi, 9.1))) * (1.0 - life);
      float d = length(p - c);
      acc = glow(acc, uColor2, smoothstep(r + px, r * 0.3, d) * fade * smoothstep(0.0, 0.1, life));
    }
  }
  fragColor = lit(acc);
}`,
  ),
  presets: [
    { name: "Arcane", values: { uColor: [0.66, 0.33, 0.97], uColor2: [0.93, 0.85, 1] } },
    { name: "Heal", values: { uColor: [0.2, 0.83, 0.6], uColor2: [0.86, 1, 0.93], uWidth: 0.22 } },
    { name: "Frost", values: { uColor: [0.22, 0.74, 0.97], uColor2: [0.9, 0.98, 1], uMotes: 22 } },
    { name: "Centre", values: { uOrigin: [0.5, 0.4], uSize: 0.6 } },
  ],
};

export const coinShower: ShaderEffect = {
  kind: "shader",
  id: "coin-shower",
  name: "Coin shower",
  description: "A fountain of spinning coins thrown up from a point, each flashing as it turns edge-on and back, arcing over and falling away off the bottom; gems instead of coins at a switch.",
  category: "game",
  tags: ["game", "progression", "coin", "reward", "currency", "fountain", "gem", "loot", "overlay", "one-shot"],
  transparent: true,
  loop: 2.8,
  rest: 0.8,
  source: glsl(
    `// Coin shower: coins (or gems) thrown up from a point, spinning, under gravity, as uProgress goes 0 → 1.
uniform vec2 uOrigin;          // @control min=0 max=1 default=0.5,0.3 label="Origin (0–1)"
uniform vec3 uCoin;            // @control color default=#FACC15 label="Coin"
uniform vec3 uShade;           // @control color default=#B45309 label="Rim"
uniform vec3 uShine;           // @control color default=#FFF9DB label="Shine"
uniform int uShape;            // @control min=0 max=1 default=0 label="Shape (0 coins, 1 gems)"
uniform int uCount;            // @control min=4 max=40 default=22 label="Pieces"
uniform float uSize;           // @control min=0.4 max=2.5 default=1 label="Piece size"
uniform float uPower;          // @control min=0.4 max=2 default=1 label="Power"
uniform float uSpread;         // @control min=0.1 max=3.1 default=1.3 label="Spread (radians)"
uniform bool uAnimate;         // @control default=true label="Animate"
uniform float uProgress;       // @control min=0 max=1 default=0.3 label="Progress (when still)"`,
    HASH,
    OVER,
    `const float LIFE = 2.4;
const float GRAVITY = 1.9;

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float t = uAnimate ? fract(iTime / 2.8) / 0.9 : clamp(uProgress, 0.0, 1.0);
  if (t > 1.0) {
    fragColor = vec4(0.0);
    return;
  }
  float age = t * LIFE;
  float px = 1.5 / iResolution.y;
  vec2 p = (fragCoord - uOrigin * iResolution.xy) / iResolution.y;
  float R = 0.028 * uSize;
  // Every piece is thrown at 1.35 × uPower at most and falls together: nothing is further out than that.
  vec2 rel = p + vec2(0.0, 0.5 * GRAVITY * age * age);
  if (length(rel) > 1.35 * uPower * age + R + px) {
    fragColor = vec4(0.0);
    return;
  }
  vec4 acc = vec4(0.0);
  int n = clamp(uCount, 4, 40);
  for (int i = 0; i < 40; i++) {
    if (i >= n) break;
    float fi = float(i);
    vec2 h = hash22(vec2(fi * 3.17 + 1.0, 5.3));
    // Thrown one after another over the first fifth of a second.
    float a = age - 0.2 * hash12(vec2(fi, 8.8));
    if (a <= 0.0) continue;
    float ang = 1.5708 + (h.x - 0.5) * uSpread;
    vec2 v = vec2(cos(ang), sin(ang)) * uPower * (0.75 + 0.6 * h.y);
    vec2 c = v * a - vec2(0.0, 0.5 * GRAVITY * a * a);
    vec2 d = p - c;
    if (abs(d.x) > R + px || abs(d.y) > R + px) continue;
    // Spinning about its upright axis: it narrows to its edge and widens again.
    float spin = cos(a * (7.0 + 6.0 * h.x) + h.y * 6.28318);
    float wide = max(abs(spin), 0.14);
    float lean = (h.x - 0.5) * 0.9;
    d = vec2(d.x * cos(lean) + d.y * sin(lean), -d.x * sin(lean) + d.y * cos(lean));
    vec2 q = vec2(d.x / wide, d.y);
    float dist = uShape == 1 ? (abs(q.x) + abs(q.y) * 0.72) * 0.86 : length(q);
    float edge = px / wide;
    float body = smoothstep(R + edge, R - edge, dist);
    if (body <= 0.0) continue;
    float fadeIn = smoothstep(0.0, 0.06, a);
    // Rim, face, a raised centre and a flash as it comes face-on.
    vec3 col = mix(uCoin, uShade, smoothstep(R * 0.66, R * 0.8, dist));
    col = mix(col, uShade, 0.45 * smoothstep(R * 0.38, R * 0.3, dist) * step(0.5, float(uShape == 0)));
    col = mix(col, uCoin, smoothstep(R * 0.3, R * 0.22, dist) * step(0.5, float(uShape == 0)));
    float facet = uShape == 1 ? 0.35 * step(0.0, q.x * q.y) : 0.0;
    col = mix(col, uShine, clamp(facet + 0.75 * pow(abs(spin), 6.0) * smoothstep(R * 0.9, 0.0, length(q - vec2(-0.3, 0.3) * R)), 0.0, 1.0));
    col = mix(col, uShade, 0.5 * (1.0 - smoothstep(0.14, 0.4, abs(spin))));
    acc = over(acc, col, body * fadeIn);
  }
  fragColor = unpremultiply(acc);
}`,
  ),
  presets: [
    { name: "Gems", values: { uShape: 1, uCoin: [0.2, 0.83, 0.92], uShade: [0.06, 0.38, 0.6], uShine: [0.9, 1, 1] } },
    { name: "Silver", values: { uCoin: [0.82, 0.85, 0.9], uShade: [0.39, 0.45, 0.55], uShine: [1, 1, 1] } },
    { name: "Jackpot", values: { uCount: 40, uPower: 1.4, uSpread: 2.2 } },
    { name: "From the bottom", values: { uOrigin: [0.5, 0], uPower: 1.5, uSpread: 0.9 } },
  ],
};

export const lootBeam: ShaderEffect = {
  kind: "shader",
  id: "loot-beam",
  name: "Loot beam",
  description: "The beam that marks loot on the ground: a column of light in the loot's rarity colour rising from a glowing pool, streaks running up it, the pool breathing and sparks floating off.",
  category: "game",
  tags: ["game", "progression", "loot", "beam", "rarity", "drop", "light", "pillars", "overlay", "loop"],
  transparent: true,
  rest: 1,
  source: glsl(
    `// Loot beam: a column of light over a pool on the ground, in a rarity's colour.
uniform vec2 uOrigin;          // @control min=0 max=1 default=0.5,0.16 label="Loot (0–1)"
uniform vec3 uColor;           // @control color default=#F59E0B label="Rarity colour"
uniform vec3 uCore;            // @control color default=#FFF4D6 label="Core"
uniform float uHeight;         // @control min=0.2 max=1.5 default=0.85 label="Height"
uniform float uWidth;          // @control min=0.01 max=0.2 default=0.045 label="Width"
uniform float uIntensity;      // @control min=0 max=1.5 default=1 label="Intensity"
uniform float uSpeed;          // @control min=0 max=3 default=1 label="Speed"
uniform int uSparks;           // @control min=0 max=16 default=9 label="Sparks"`,
    HASH,
    NOISE,
    GLOW,
    `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float t = iTime * uSpeed;
  float px = 1.5 / iResolution.y;
  vec2 p = (fragCoord - uOrigin * iResolution.xy) / iResolution.y;
  vec4 acc = vec4(0.0);
  float breathe = 0.85 + 0.15 * sin(t * 2.4);

  // The pool on the ground: a flattened disc of light with a brighter rim.
  vec2 g = vec2(p.x, p.y / 0.3);
  float gr = length(g);
  float pool = uWidth * 4.5;
  if (gr < pool * 1.6) {
    acc = glow(acc, uColor, 0.6 * uIntensity * breathe * exp(-pow(gr / pool, 2.0) * 3.0));
    acc = glow(acc, uCore, 0.7 * uIntensity * smoothstep(0.012 + px, 0.0, abs(gr - pool * (0.55 + 0.05 * sin(t * 2.4)))));
  }

  // The column: a hard core in a soft sleeve, thinning and fading with height, streaks running up it.
  if (p.y > -0.01 && p.y < uHeight && abs(p.x) < uWidth * 5.0) {
    float h = p.y / uHeight;
    float w = uWidth * (1.0 - 0.45 * h);
    float up = smoothstep(-0.01, 0.02, p.y) * pow(1.0 - h, 1.4);
    float streak = 0.6 + 0.4 * vnoise(vec2(p.x / uWidth * 3.0, p.y * 14.0 - t * 3.0));
    acc = glow(acc, uColor, uIntensity * breathe * up * streak * exp(-abs(p.x) / w * 1.6));
    acc = glow(acc, uCore, uIntensity * up * exp(-pow(p.x / (w * 0.32), 2.0)));
  }

  // Sparks floating up off the pool.
  int n = clamp(uSparks, 0, 16);
  if (abs(p.x) < pool + 0.03 && p.y > -0.03 && p.y < uHeight) {
    for (int i = 0; i < 16; i++) {
      if (i >= n) break;
      float fi = float(i);
      vec2 h = hash22(vec2(fi, 2.9));
      float life = fract(h.y + t * (0.18 + 0.2 * h.x));
      vec2 c = vec2((h.x - 0.5) * 2.0 * pool * (1.0 - 0.6 * life) + 0.01 * sin(t * 3.0 + fi * 2.1), life * uHeight * 0.8);
      float r = 0.004 + 0.004 * hash12(vec2(fi, 6.6));
      acc = glow(acc, uCore, uIntensity * smoothstep(r + px, r * 0.2, length(p - c)) * sin(life * 3.14159));
    }
  }
  fragColor = lit(acc);
}`,
  ),
  presets: [
    { name: "Common", values: { uColor: [0.61, 0.64, 0.69], uCore: [1, 1, 1], uIntensity: 0.7, uSparks: 0 } },
    { name: "Rare", values: { uColor: [0.23, 0.51, 0.96], uCore: [0.86, 0.93, 1] } },
    { name: "Epic", values: { uColor: [0.66, 0.33, 0.97], uCore: [0.95, 0.88, 1] } },
    { name: "Legendary", values: { uColor: [0.96, 0.62, 0.04], uCore: [1, 0.96, 0.84], uHeight: 1.2, uSparks: 16 } },
  ],
};

export const xpOrbs: ShaderEffect = {
  kind: "shader",
  id: "xp-orbs",
  name: "XP orbs",
  description: "Orbs of experience bursting out of a point, hanging for a beat, then streaking one after another along curved paths into a target such as the XP bar, which pulses as each one lands.",
  category: "game",
  tags: ["game", "progression", "xp", "experience", "orbs", "collect", "pickup", "reward", "overlay", "one-shot"],
  transparent: true,
  loop: 2.4,
  rest: 0.7,
  source: glsl(
    `// XP orbs: orbs burst from uOrigin, hang, then fly into uTarget, which pulses as each lands, as uProgress goes 0 → 1.
uniform vec2 uOrigin;          // @control min=0 max=1 default=0.3,0.35 label="From (0–1)"
uniform vec2 uTarget;          // @control min=0 max=1 default=0.82,0.82 label="To (0–1)"
uniform vec3 uColor;           // @control color default=#A3E635 label="Orbs"
uniform vec3 uCore;            // @control color default=#F7FEE7 label="Core"
uniform int uCount;            // @control min=3 max=24 default=12 label="Orbs"
uniform float uSize;           // @control min=0.4 max=2.5 default=1 label="Orb size"
uniform float uScatter;        // @control min=0.05 max=0.5 default=0.2 label="Scatter"
uniform bool uAnimate;         // @control default=true label="Animate"
uniform float uProgress;       // @control min=0 max=1 default=0.62 label="Progress (when still)"`,
    HASH,
    GLOW,
    `// Where orb i is at time t (0–1), in screen heights; w is how far through its flight it is (1: landed).
vec3 orbAt(float fi, float t, vec2 o, vec2 target) {
  vec2 h = hash22(vec2(fi * 5.3 + 2.0, 1.7));
  float a = h.x * 6.28318;
  vec2 rest = o + vec2(cos(a), sin(a)) * uScatter * (0.35 + 0.65 * h.y) * (1.0 - pow(1.0 - min(t / 0.22, 1.0), 3.0));
  rest.y += 0.012 * sin(t * 14.0 + fi);
  float start = 0.28 + 0.34 * hash12(vec2(fi, 4.4));
  float u = clamp((t - start) / 0.3, 0.0, 1.0);
  float e = u * u * (3.0 - 2.0 * u);
  e *= e;
  vec2 way = target - rest;
  vec2 side = vec2(-way.y, way.x) * (h.y - 0.5) * 0.7;
  return vec3(mix(rest, target, e) + side * sin(3.14159 * e), u);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float t = uAnimate ? fract(iTime / 2.4) / 0.9 : clamp(uProgress, 0.0, 1.0);
  if (t > 1.0) {
    fragColor = vec4(0.0);
    return;
  }
  float px = 1.5 / iResolution.y;
  vec2 p = fragCoord / iResolution.y;
  vec2 o = uOrigin * iResolution.xy / iResolution.y;
  vec2 target = uTarget * iResolution.xy / iResolution.y;
  float R = 0.011 * uSize;
  vec4 acc = vec4(0.0);
  float landed = 0.0;
  int n = clamp(uCount, 3, 24);
  for (int i = 0; i < 24; i++) {
    if (i >= n) break;
    float fi = float(i);
    vec3 head = orbAt(fi, t, o, target);
    // Each landing rings the target for a moment.
    float since = t - (0.28 + 0.34 * hash12(vec2(fi, 4.4)) + 0.3);
    if (since > 0.0) landed += exp(-since * 22.0);
    if (head.z >= 1.0) continue;
    // Its streak trails at most a quarter of a screen behind it: nothing of it is further off than that.
    if (length(p - head.xy) > 0.25 + R * 4.0) continue;
    vec3 tail = orbAt(fi, t - 0.035 * step(0.001, head.z), o, target);
    vec2 pa = p - tail.xy;
    vec2 ba = head.xy - tail.xy;
    float k = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    float d = length(pa - ba * k);
    if (d > R * 4.0 + px) continue;
    float born = smoothstep(0.0, 0.05, t);
    // A soft halo, a streak that thins towards its tail, and a hard core at the head.
    float taper = mix(0.35, 1.0, k);
    acc = glow(acc, uColor, 0.55 * born * exp(-pow(d / (R * 1.9), 2.0)) * taper);
    acc = glow(acc, uColor, born * smoothstep(R * taper + px, R * taper - px, d));
    acc = glow(acc, uCore, born * smoothstep(R * 0.55 + px, R * 0.2, length(p - head.xy)));
  }
  // The target: a pulse that swells with every orb that lands.
  float dt = length(p - target);
  if (landed > 0.001 && dt < R * 9.0) {
    float pulse = min(landed, 1.5);
    acc = glow(acc, uColor, 0.7 * pulse * exp(-pow(dt / (R * 3.0), 2.0)));
    acc = glow(acc, uCore, pulse * smoothstep(R * 1.2, R * 0.2, dt));
    acc = glow(acc, uColor, 0.8 * pulse * smoothstep(0.006 + px, 0.0, abs(dt - R * (2.5 + 3.0 * (1.0 - min(landed, 1.0))))));
  }
  fragColor = lit(acc);
}`,
  ),
  presets: [
    { name: "Gold to the corner", values: { uColor: [0.98, 0.8, 0.08], uCore: [1, 0.98, 0.86], uTarget: [0.92, 0.9] } },
    { name: "Souls", values: { uColor: [0.4, 0.91, 0.98], uCore: [1, 1, 1], uCount: 20, uScatter: 0.32 } },
    { name: "Down to the bar", values: { uOrigin: [0.5, 0.6], uTarget: [0.5, 0.08], uCount: 16 } },
    { name: "Mid flight", values: { uAnimate: false, uProgress: 0.5 } },
  ],
};

export const gameShaders: ShaderEffect[] = [levelUpAura, coinShower, lootBeam, xpOrbs];
