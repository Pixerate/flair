// flair-metal-hash: 2f6069e1
#pragma clang diagnostic ignored "-Wunused-variable"
#pragma clang diagnostic ignored "-Wunused-const-variable"
#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Implementation of the GLSL mod() function, which is slightly different than Metal fmod()
template<typename Tx, typename Ty>
inline Tx mod(Tx x, Ty y)
{
    return x - y * floor(x / y);
}

// Implementation of signed integer mod accurate to SPIR-V specification
template<typename Tx, typename Ty>
inline Tx spvSMod(Tx x, Ty y)
{
    Tx remainder = x - y * (x / y);
    return select(Tx(remainder + y), remainder, remainder == 0 || (x >= 0) == (y >= 0));
}

struct Splash
{
    float amp;
    float t;
    float seed;
    float3 lean;
};

struct FlairUniforms
{
    packed_float3 iResolution;
    float iTime;
    float iTimeDelta;
    int iFrame;
    float iBeat;
    float flair_flipY;
    float4 iMouse;
    float4 iPointer;
    float4 iClicks[8];
    float4 iTrail[32];
    float4 iAudio;
    float4 iSpectrum[16];
    float4 iScroll;
    int uBars;
    float uGap;
    float uGain;
    float uSplash;
    float uSpeed;
    float uGloss;
    float uFrameWidth;
    float uDepth;
    float uShadow;
    float3 uColorA;
    float3 uColorB;
    float3 uColorC;
    float3 uColorD;
    float3 uColorE;
    float3 uInk;
    packed_float3 uBackground;
    float uBackgroundAlpha;
    uint uDemo;
};

struct flair_slop_eq_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
void over(thread float4& acc, thread const float3& c, thread const float& a)
{
    acc = float4(c * a, a) + (acc * (1.0 - a));
}

static inline __attribute__((always_inline))
float boxDist(thread const float2& p, thread const float2& lo, thread const float2& hi)
{
    float2 d = fast::max(lo - p, p - hi);
    return length(fast::max(d, float2(0.0))) + fast::min(fast::max(d.x, d.y), 0.0);
}

static inline __attribute__((always_inline))
float3 paintColor(thread const float& idx, constant FlairUniforms& _252)
{
    int c = int(mod(idx, 5.0));
    if (c == 0)
    {
        return _252.uColorA;
    }
    if (c == 1)
    {
        return _252.uColorB;
    }
    if (c == 2)
    {
        return _252.uColorC;
    }
    if (c == 3)
    {
        return _252.uColorD;
    }
    return _252.uColorE;
}

static inline __attribute__((always_inline))
bool soundDemo(constant FlairUniforms& _252)
{
    bool _257 = _252.uDemo != 0u;
    bool _265;
    if (_257)
    {
        _265 = _252.iBeat == 0.0;
    }
    else
    {
        _265 = _257;
    }
    bool _276;
    if (_265)
    {
        _276 = dot(_252.iAudio, _252.iAudio) == 0.0;
    }
    else
    {
        _276 = _265;
    }
    return _276;
}

static inline __attribute__((always_inline))
float demoKick(constant FlairUniforms& _252)
{
    return exp((-mod(_252.iTime, 0.5)) * 7.0);
}

static inline __attribute__((always_inline))
float demoHat(constant FlairUniforms& _252)
{
    return exp((-mod(_252.iTime + 0.25, 0.5)) * 16.0);
}

static inline __attribute__((always_inline))
float spectrum(thread float& x, constant FlairUniforms& _252)
{
    x = fast::clamp(x, 0.0, 1.0);
    if (soundDemo(_252))
    {
        float tilt = 0.800000011920928955078125 - (0.5 * x);
        float wander = ((0.60000002384185791015625 + (0.25 * sin((_252.iTime * 0.699999988079071044921875) + (x * 5.0)))) + (0.100000001490116119384765625 * sin((x * 23.0) + (_252.iTime * 2.2999999523162841796875)))) + (0.070000000298023223876953125 * sin((x * 47.0) - (_252.iTime * 3.7000000476837158203125)));
        return fast::clamp(((tilt * wander) + ((0.550000011920928955078125 * demoKick(_252)) * exp((-x) * 7.0))) + ((0.3499999940395355224609375 * demoHat(_252)) * smoothstep(0.550000011920928955078125, 0.89999997615814208984375, x)), 0.0, 1.0);
    }
    float f = x * 63.0;
    int i = int(f);
    int j = min((i + 1), 63);
    return mix(_252.iSpectrum[i / 4][spvSMod(i, 4)], _252.iSpectrum[j / 4][spvSMod(j, 4)], f - float(i));
}

static inline __attribute__((always_inline))
float band(thread const float& idx, thread const float& n, constant FlairUniforms& _252)
{
    float sum = 0.0;
    for (int i = 0; i < 4; i++)
    {
        float param = (idx + ((float(i) + 0.5) / 4.0)) / n;
        float _540 = spectrum(param, _252);
        sum += _540;
    }
    return fast::clamp((sum * 0.25) * _252.uGain, 0.0, 1.0);
}

static inline __attribute__((always_inline))
float beat(constant FlairUniforms& _252)
{
    float _302;
    if (soundDemo(_252))
    {
        _302 = mod(_252.iTime, 0.5);
    }
    else
    {
        _302 = _252.iBeat;
    }
    return _302;
}

static inline __attribute__((always_inline))
float segDist(thread const float2& p, thread const float2& a, thread const float2& b)
{
    float2 ba = b - a;
    return length((p - a) - (ba * fast::clamp(dot(p - a, ba) / fast::max(dot(ba, ba), 9.9999997473787516355514526367188e-06), 0.0, 1.0)));
}

static inline __attribute__((always_inline))
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
}

static inline __attribute__((always_inline))
float4 rnd(thread const float& seed, thread const float& n)
{
    float4 p = fract((float4(seed + (n * 17.0)) * float4(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125, 0.109899997711181640625)) + float4(n * 0.37000000476837158203125));
    p += float4(dot(p, p.wzxy + float4(33.3300018310546875)));
    return fract((p.xxyz + p.yzzw) * p.zywx);
}

static inline __attribute__((always_inline))
float4 holeAt(thread const float& i, thread const Splash& s, thread float& gTear)
{
    float param = s.seed;
    float param_1 = 10.0 + i;
    float4 k = rnd(param, param_1);
    float2 at = float2((k.x - 0.5) * 0.75, s.amp * ((0.20000000298023223876953125 + (0.23999999463558197021484375 * i)) + (0.119999997317790985107421875 * k.y)));
    return float4(at, (float2(0.12999999523162841796875 + (0.14000000059604644775390625 * k.z), 0.12999999523162841796875 + (0.20000000298023223876953125 * k.w)) * gTear) + float2(0.001000000047497451305389404296875));
}

static inline __attribute__((always_inline))
float vnoise(thread const float2& p)
{
    float2 i = floor(p);
    float2 f = fract(p);
    float2 u = (f * f) * (float2(3.0) - (f * 2.0));
    float2 param = i;
    float a = hash12(param);
    float2 param_1 = i + float2(1.0, 0.0);
    float b = hash12(param_1);
    float2 param_2 = i + float2(0.0, 1.0);
    float c = hash12(param_2);
    float2 param_3 = i + float2(1.0);
    float d = hash12(param_3);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

static inline __attribute__((always_inline))
float rim(thread const float& x, thread const Splash& s)
{
    float u = (x * 2.0) + s.lean.x;
    float side = mix(s.lean.y, s.lean.z, smoothstep(-0.699999988079071044921875, 0.699999988079071044921875, u));
    float cup = ((u * u) / (0.2199999988079071044921875 + (u * u))) * 1.2000000476837158203125;
    float2 param = float2((x * 6.0) + (s.seed * 9.0), s.t * 2.0);
    float fingers = vnoise(param) - 0.4000000059604644775390625;
    return s.amp * ((side * (0.23999999463558197021484375 + (0.7599999904632568359375 * cup))) + ((0.4199999868869781494140625 * fingers) * smoothstep(0.0500000007450580596923828125, 0.4000000059604644775390625, s.t)));
}

static inline __attribute__((always_inline))
void strandAt(thread const float& i, thread const float& wall, thread const Splash& s, thread float4& root, thread float3& tip)
{
    float param = s.seed;
    float param_1 = 20.0 + i;
    float4 k = rnd(param, param_1);
    float whip = 1.0 - smoothstep(0.60000002384185791015625, 0.920000016689300537109375, s.t);
    float x = wall * (0.439999997615814208984375 - (0.119999997317790985107421875 * k.x));
    float param_2 = x;
    Splash param_3 = s;
    float y = rim(param_2, param_3) * (0.920000016689300537109375 - (0.119999997317790985107421875 * i));
    float reach = ((whip * s.amp) * (0.20000000298023223876953125 + (0.319999992847442626953125 * k.y))) * smoothstep(0.100000001490116119384765625, 0.5, s.t);
    float lean = ((whip * wall) * (0.100000001490116119384765625 + (0.5 * k.z))) * smoothstep(0.1500000059604644775390625, 0.699999988079071044921875, s.t);
    float r = (((0.054999999701976776123046875 * smoothstep(0.0199999995529651641845703125, 0.3499999940395355224609375, s.t)) * smoothstep(0.0, 0.300000011920928955078125, s.amp)) * (1.0 - (0.449999988079071044921875 * s.t))) * whip;
    root = float4(x, y - 0.100000001490116119384765625, x + (0.039999999105930328369140625 * wall), y + reach);
    tip = float3(x - lean, y + (reach * (1.0 - ((0.3499999940395355224609375 * s.t) * k.w))), r + 9.9999997473787516355514526367188e-05);
}

static inline __attribute__((always_inline))
float3 dropAt(thread const float& i, thread const Splash& s, constant FlairUniforms& _252)
{
    float param = s.seed;
    float param_1 = 30.0 + i;
    float4 k = rnd(param, param_1);
    float born = 0.119999997317790985107421875 + (0.20000000298023223876953125 * k.x);
    float age = fast::max((s.t - born) / (1.0 - born), 0.0);
    float x = ((k.y - 0.5) * 0.75) + (((fract(k.x * 7.0) - 0.5) * 0.5) * age);
    float up = (1.10000002384185791015625 + (1.5 * k.z)) * _252.uSplash;
    float r = ((0.017999999225139617919921875 + (0.0280000008642673492431640625 * k.w)) * smoothstep(0.0, 0.100000001490116119384765625, age)) * smoothstep(0.0, 0.4000000059604644775390625, _252.uSplash);
    return float3(fast::clamp(x, -0.430000007152557373046875, 0.430000007152557373046875), (0.3499999940395355224609375 * s.amp) + ((up * age) * (2.0 - (2.400000095367431640625 * age))), r);
}

static inline __attribute__((always_inline))
void layOut(thread const Splash& s, constant FlairUniforms& _252, thread float& gTear, thread float4& gHole0, thread float4& gHole1, thread float4& gHole2, thread float4& gRoot0, thread float3& gTip0, thread float4& gRoot1, thread float3& gTip1, thread float4& gRoot2, thread float3& gTip2, thread float3& gDrop0, thread float3& gDrop1, thread float3& gDrop2, thread float3& gDrop3, thread float3& gDrop4)
{
    gTear = (smoothstep(0.14000000059604644775390625, 0.5, s.t) * (1.0 - smoothstep(0.699999988079071044921875, 0.949999988079071044921875, s.t))) * smoothstep(0.3499999940395355224609375, 1.10000002384185791015625, s.amp);
    float param = 0.0;
    Splash param_1 = s;
    gHole0 = holeAt(param, param_1, gTear);
    float param_2 = 1.0;
    Splash param_3 = s;
    gHole1 = holeAt(param_2, param_3, gTear);
    float param_4 = 2.0;
    Splash param_5 = s;
    gHole2 = holeAt(param_4, param_5, gTear);
    float wall = (s.lean.y > s.lean.z) ? (-1.0) : 1.0;
    float param_6 = 0.0;
    float param_7 = wall;
    Splash param_8 = s;
    float4 param_9;
    float3 param_10;
    strandAt(param_6, param_7, param_8, param_9, param_10);
    gRoot0 = param_9;
    gTip0 = param_10;
    float param_11 = 1.0;
    float param_12 = -wall;
    Splash param_13 = s;
    float4 param_14;
    float3 param_15;
    strandAt(param_11, param_12, param_13, param_14, param_15);
    gRoot1 = param_14;
    gTip1 = param_15;
    float param_16 = 2.0;
    float param_17 = (fract(s.seed * 7.69999980926513671875) > 0.5) ? 1.0 : (-1.0);
    Splash param_18 = s;
    float4 param_19;
    float3 param_20;
    strandAt(param_16, param_17, param_18, param_19, param_20);
    gRoot2 = param_19;
    gTip2 = param_20;
    float param_21 = 0.0;
    Splash param_22 = s;
    gDrop0 = dropAt(param_21, param_22, _252);
    float param_23 = 1.0;
    Splash param_24 = s;
    gDrop1 = dropAt(param_23, param_24, _252);
    float param_25 = 2.0;
    Splash param_26 = s;
    gDrop2 = dropAt(param_25, param_26, _252);
    float param_27 = 3.0;
    Splash param_28 = s;
    gDrop3 = dropAt(param_27, param_28, _252);
    float param_29 = 4.0;
    Splash param_30 = s;
    gDrop4 = dropAt(param_29, param_30, _252);
}

static inline __attribute__((always_inline))
float2 warp(thread const float2& p, thread const Splash& s)
{
    float2 at = (p * 3.099999904632568359375) + float2(s.seed * 5.0);
    float2 param = at;
    float2 param_1 = at + float2(31.0);
    return (float2(vnoise(param), vnoise(param_1)) - float2(0.5)) * ((0.20000000298023223876953125 * smoothstep(0.0, 0.300000011920928955078125, p.y)) * fast::min(s.amp, 1.0));
}

static inline __attribute__((always_inline))
float smin(thread const float& a, thread const float& b, thread const float& k)
{
    float h = fast::max(k - abs(a - b), 0.0) / k;
    return fast::min(a, b) - (((h * h) * k) * 0.25);
}

static inline __attribute__((always_inline))
float cutHole(thread const float& d, thread const float2& p, thread const float4& hole)
{
    float param = -d;
    float param_1 = (length((p - hole.xy) / hole.zw) - 1.0) * fast::min(hole.z, hole.w);
    float param_2 = 0.070000000298023223876953125;
    return -smin(param, param_1, param_2);
}

static inline __attribute__((always_inline))
float strand(thread const float2& p, thread const float2& a, thread const float2& c, thread const float2& b, thread const float& r)
{
    float d = 1000.0;
    float2 from = a;
    for (int i = 1; i <= 4; i++)
    {
        float t = float(i) / 4.0;
        float2 to = mix(mix(a, c, float2(t)), mix(c, b, float2(t)), float2(t));
        float2 pa = p - from;
        float2 ba = to - from;
        float h = fast::clamp(dot(pa, ba) / fast::max(dot(ba, ba), 9.9999997473787516355514526367188e-06), 0.0, 1.0);
        d = fast::min(d, length(pa - (ba * h)) - (r * mix(1.0, 0.37999999523162841796875, t - ((1.0 - h) * 0.20000000298023223876953125))));
        from = to;
    }
    float param = d;
    float param_1 = length(p - b) - (r * 0.85000002384185791015625);
    float param_2 = r;
    return smin(param, param_1, param_2);
}

static inline __attribute__((always_inline))
float addStrand(thread const float& d, thread const float2& p, thread const float4& root, thread const float3& tip)
{
    float2 lo = fast::min(fast::min(root.xy, root.zw), tip.xy) - float2(0.1599999964237213134765625);
    float2 hi = fast::max(fast::max(root.xy, root.zw), tip.xy) + float2(0.1599999964237213134765625);
    bool _1111 = any(p < lo);
    bool _1119;
    if (!_1111)
    {
        _1119 = any(p > hi);
    }
    else
    {
        _1119 = _1111;
    }
    if (_1119)
    {
        return d;
    }
    float2 param = p;
    float2 param_1 = root.xy;
    float2 param_2 = root.zw;
    float2 param_3 = tip.xy;
    float param_4 = tip.z;
    float param_5 = d;
    float param_6 = strand(param, param_1, param_2, param_3, param_4);
    float param_7 = 0.0900000035762786865234375;
    return smin(param_5, param_6, param_7);
}

static inline __attribute__((always_inline))
float addDrop(thread const float& d, thread const float2& p, thread const float3& drop)
{
    float _1150;
    if (drop.z > 0.0)
    {
        float param = d;
        float param_1 = length((p - drop.xy) * float2(1.0, 0.85000002384185791015625)) - drop.z;
        float param_2 = 0.039999999105930328369140625;
        _1150 = smin(param, param_1, param_2);
    }
    else
    {
        _1150 = d;
    }
    return _1150;
}

static inline __attribute__((always_inline))
float thrown(thread const float2& p, thread const float2& push, thread const Splash& s, thread float& gTear, thread float4& gHole0, thread float4& gHole1, thread float4& gHole2, thread float4& gRoot0, thread float3& gTip0, thread float4& gRoot1, thread float3& gTip1, thread float4& gRoot2, thread float3& gTip2, thread float3& gDrop0, thread float3& gDrop1, thread float3& gDrop2, thread float3& gDrop3, thread float3& gDrop4)
{
    float d = 1000.0;
    if (p.y < ((1.89999997615814208984375 * s.amp) + 0.25))
    {
        float2 q = p + push;
        float param = q.x;
        Splash param_1 = s;
        float top = rim(param, param_1);
        float param_2 = q.x + 0.02999999932944774627685546875;
        Splash param_3 = s;
        float slope = (rim(param_2, param_3) - top) / 0.02999999932944774627685546875;
        d = (q.y - top) / sqrt(1.0 + (slope * slope));
        if (gTear > 0.001000000047497451305389404296875)
        {
            float param_4 = d;
            float2 param_5 = q;
            float4 param_6 = gHole0;
            d = cutHole(param_4, param_5, param_6);
            float param_7 = d;
            float2 param_8 = q;
            float4 param_9 = gHole1;
            d = cutHole(param_7, param_8, param_9);
            float param_10 = d;
            float2 param_11 = q;
            float4 param_12 = gHole2;
            d = cutHole(param_10, param_11, param_12);
        }
        float param_13 = d;
        float2 param_14 = p;
        float4 param_15 = gRoot0;
        float3 param_16 = gTip0;
        d = addStrand(param_13, param_14, param_15, param_16);
        float param_17 = d;
        float2 param_18 = p;
        float4 param_19 = gRoot1;
        float3 param_20 = gTip1;
        d = addStrand(param_17, param_18, param_19, param_20);
        float param_21 = d;
        float2 param_22 = p;
        float4 param_23 = gRoot2;
        float3 param_24 = gTip2;
        d = addStrand(param_21, param_22, param_23, param_24);
    }
    float param_25 = d;
    float2 param_26 = p;
    float3 param_27 = gDrop0;
    d = addDrop(param_25, param_26, param_27);
    float param_28 = d;
    float2 param_29 = p;
    float3 param_30 = gDrop1;
    d = addDrop(param_28, param_29, param_30);
    float param_31 = d;
    float2 param_32 = p;
    float3 param_33 = gDrop2;
    d = addDrop(param_31, param_32, param_33);
    float param_34 = d;
    float2 param_35 = p;
    float3 param_36 = gDrop3;
    d = addDrop(param_34, param_35, param_36);
    float param_37 = d;
    float2 param_38 = p;
    float3 param_39 = gDrop4;
    d = addDrop(param_37, param_38, param_39);
    float param_40 = d;
    float param_41 = p.y + 0.0199999995529651641845703125;
    float param_42 = 0.1599999964237213134765625;
    return smin(param_40, param_41, param_42);
}

static inline __attribute__((always_inline))
float thickness(thread const float2& p, thread const float& d, thread const Splash& s)
{
    float e = 1.0 - fast::clamp((-d) / 0.12999999523162841796875, 0.0, 1.0);
    float round_ = 0.12999999523162841796875 * sqrt(fast::max(1.0 - (e * e), 0.0));
    float2 param = float2(p.x * 5.0, (p.y * 2.599999904632568359375) - (s.t * 1.5)) + float2(s.seed * 11.0);
    float folds = vnoise(param);
    return round_ + (((0.10999999940395355224609375 * folds) * (1.0 - e)) * smoothstep(-0.0199999995529651641845703125, 0.25, p.y));
}

static inline __attribute__((always_inline))
float3 gloss(thread const float3& base, thread const float3& n, constant FlairUniforms& _252)
{
    float key = fast::max(dot(n, float3(0.4396787583827972412109375, 0.6350915431976318359375, 0.6350915431976318359375)), 0.0);
    float3 c = base * (0.4199999868869781494140625 + (0.7200000286102294921875 * key));
    float spec = smoothstep(0.954999983310699462890625, 0.9900000095367431640625, dot(n, float3(0.26913678646087646484375, 0.44856131076812744140625, 0.852266490459442138671875)));
    float box = smoothstep(0.949999988079071044921875, 0.98500001430511474609375, dot(n, float3(-0.574695765972137451171875, 0.2873478829860687255859375, 0.766261041164398193359375))) * 0.449999988079071044921875;
    float edge = powr(1.0 - fast::clamp(n.z, 0.0, 1.0), 3.0) * 0.20000000298023223876953125;
    return mix(c, float3(1.0), float3(fast::clamp((((spec * 0.85000002384185791015625) + box) + edge) * _252.uGloss, 0.0, 1.0)));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _252, thread float& gTear, thread float4& gHole0, thread float4& gHole1, thread float4& gHole2, thread float4& gRoot0, thread float3& gTip0, thread float4& gRoot1, thread float3& gTip1, thread float4& gRoot2, thread float3& gTip2, thread float3& gDrop0, thread float3& gDrop1, thread float3& gDrop2, thread float3& gDrop3, thread float3& gDrop4)
{
    float n = float(_252.uBars);
    float pitch = (_252.iResolution[0u] * 0.939999997615814208984375) / (n + 0.20000000298023223876953125);
    float w = pitch * (1.0 - _252.uGap);
    float tall = fast::min(_252.iResolution[1u] * 0.839999973773956298828125, w * 6.0);
    w = fast::min(w, tall * 0.4000000059604644775390625);
    pitch = w / (1.0 - _252.uGap);
    float H = tall / w;
    float px = 1.0 / w;
    float2 scene = ((fragCoord - (float2(_252.iResolution[0], _252.iResolution[1]) * 0.5)) / float2(w)) + float2(0.0, 0.5 * H);
    float step_ = pitch / w;
    float mid = 0.5 * (n - 1.0);
    float near = fast::clamp(floor(((scene.x / step_) + mid) + 0.5), 0.0, n - 1.0);
    float k = _252.uDepth * fast::min(0.1599999964237213134765625, (step_ - 1.0) / fast::max((mid * step_) + 0.5, 0.5));
    float line = 0.5 * _252.uFrameWidth;
    float4 acc = float4(0.0);
    if (_252.uBackgroundAlpha > 0.0)
    {
        float2 g = abs(fract((scene / float2(0.62000000476837158203125)) + float2(0.5, 0.20000000298023223876953125)) - float2(0.5)) * 0.62000000476837158203125;
        float grout = 1.0 - smoothstep(0.0040000001899898052215576171875, 0.0040000001899898052215576171875 + (1.5 * px), fast::min(g.x, g.y));
        float2 v = (fragCoord / float2(_252.iResolution[0], _252.iResolution[1])) - float2(0.75, 0.800000011920928955078125);
        float4 param = acc;
        float3 param_1 = mix(float3(_252.uBackground), float3(_252.uBackground) * 0.550000011920928955078125, float3(grout * 0.699999988079071044921875)) * (1.03999996185302734375 - (0.2199999988079071044921875 * dot(v, v)));
        float param_2 = _252.uBackgroundAlpha;
        over(param, param_1, param_2);
        acc = param;
    }
    float shade = 0.0;
    float inside = 0.0;
    for (int o = -1; o <= 1; o++)
    {
        float idx = near + float(o);
        if ((idx < 0.0) || (idx >= n))
        {
            continue;
        }
        float2 p = scene - float2((idx - mid) * step_, 0.0);
        float2 param_3 = p + float2(0.20000000298023223876953125, 0.2199999988079071044921875);
        float2 param_4 = float2(-0.5, 0.0);
        float2 param_5 = float2(0.5, H);
        float d = boxDist(param_3, param_4, param_5);
        shade = fast::max(shade, 1.0 - smoothstep(-0.25, 0.4000000059604644775390625, d));
        float2 param_6 = p;
        float2 param_7 = float2(-0.5, 0.0);
        float2 param_8 = float2(0.5, H);
        inside = fast::max(inside, step(boxDist(param_6, param_7, param_8), 0.0));
    }
    float4 param_9 = acc;
    float3 param_10 = float3(0.039999999105930328369140625, 0.039999999105930328369140625, 0.0599999986588954925537109375);
    float param_11 = (shade * _252.uShadow) * (1.0 - (0.75 * inside));
    over(param_9, param_10, param_11);
    acc = param_9;
    float _1850;
    float _2036;
    Splash s;
    for (int o_1 = -1; o_1 <= 1; o_1++)
    {
        float idx_1 = near + float(o_1);
        if ((idx_1 < 0.0) || (idx_1 >= n))
        {
            continue;
        }
        float cx = (idx_1 - mid) * step_;
        float2 p_1 = scene - float2(cx, 0.0);
        float2 vp = float2(-cx, 0.62000000476837158203125 * H);
        float2 reach = (float2(fast::max(0.5, 0.5 + (k * (abs(cx) - 0.5))), 0.5 * H) + float2(line)) + float2(2.0 * px);
        bool _1818 = abs(p_1.x) > reach.x;
        bool _1831;
        if (!_1818)
        {
            _1831 = abs(p_1.y - (0.5 * H)) > reach.y;
        }
        else
        {
            _1831 = _1818;
        }
        if (_1831)
        {
            continue;
        }
        float param_12 = idx_1;
        float3 base = paintColor(param_12, _252);
        float param_13 = idx_1;
        float param_14 = n;
        float loud = band(param_13, param_14, _252);
        float b = beat(_252);
        if (b >= 0.0)
        {
            _1850 = exp((-b) * 6.0);
        }
        else
        {
            _1850 = 0.0;
        }
        float kick = _1850;
        float2 lo = mix(float2(-0.5, 0.0), vp, float2(k));
        float2 hi = mix(float2(0.5, H), vp, float2(k));
        float level0 = H * (0.12999999523162841796875 + (0.4699999988079071044921875 * loud));
        float clock = _252.iTime * _252.uSpeed;
        float slosh = sin((clock * 3.099999904632568359375) + (idx_1 * 2.2999999523162841796875));
        float face = (level0 + ((0.0500000007450580596923828125 * slosh) * p_1.x)) + (0.01200000010430812835693359375 * sin(((p_1.x * 9.0) + (clock * 5.0)) + idx_1));
        float back = mix(level0, vp.y, k);
        float2 param_15 = p_1;
        float2 param_16 = fast::min(lo, float2(-0.5, 0.0));
        float2 param_17 = fast::max(hi, float2(0.5, H));
        float inBack = 1.0 - smoothstep(-px, px, boxDist(param_15, param_16, param_17));
        float4 param_18 = acc;
        float3 param_19 = float3(0.89999997615814208984375, 0.930000007152557373046875, 0.949999988079071044921875);
        float param_20 = 0.100000001490116119384765625 * inBack;
        over(param_18, param_19, param_20);
        acc = param_18;
        float2 param_21 = p_1;
        float2 param_22 = lo;
        float2 param_23 = hi;
        float bars = abs(boxDist(param_21, param_22, param_23)) - (line * 0.64999997615814208984375);
        float2 param_24 = p_1;
        float2 param_25 = float2(-0.5, H);
        float2 param_26 = float2(lo.x, hi.y);
        bars = fast::min(bars, segDist(param_24, param_25, param_26) - (line * 0.60000002384185791015625));
        float2 param_27 = p_1;
        float2 param_28 = float2(0.5, H);
        float2 param_29 = hi;
        bars = fast::min(bars, segDist(param_27, param_28, param_29) - (line * 0.60000002384185791015625));
        float2 param_30 = p_1;
        float2 param_31 = float2(-0.5, 0.0);
        float2 param_32 = lo;
        bars = fast::min(bars, segDist(param_30, param_31, param_32) - (line * 0.60000002384185791015625));
        float2 param_33 = p_1;
        float2 param_34 = float2(0.5, 0.0);
        float2 param_35 = float2(hi.x, lo.y);
        bars = fast::min(bars, segDist(param_33, param_34, param_35) - (line * 0.60000002384185791015625));
        float4 param_36 = acc;
        float3 param_37 = _252.uInk;
        float param_38 = fast::clamp(0.5 - (bars * w), 0.0, 1.0);
        over(param_36, param_37, param_38);
        acc = param_36;
        float s1 = (cx < 0.0) ? 1.0 : (-1.0);
        if (s1 > 0.0)
        {
            _2036 = hi.x;
        }
        else
        {
            _2036 = lo.x;
        }
        float outer = _2036;
        float along = (p_1.x - (0.5 * s1)) / ((outer - (0.5 * s1)) + (9.9999997473787516355514526367188e-05 * s1));
        bool _2063 = (along > 0.0) && (along < 1.0);
        bool _2069;
        if (_2063)
        {
            _2069 = abs(outer) > 0.5;
        }
        else
        {
            _2069 = _2063;
        }
        if (_2069)
        {
            float topY = mix(level0, back, along);
            float side = smoothstep(px, -px, p_1.y - topY) * smoothstep(-px, px, p_1.y - (lo.y * along));
            float4 param_39 = acc;
            float3 param_40 = base * (0.62000000476837158203125 - (0.20000000298023223876953125 * along));
            float param_41 = side * 0.939999997615814208984375;
            over(param_39, param_40, param_41);
            acc = param_39;
        }
        bool _2114 = abs(p_1.x) < 0.5;
        bool _2120;
        if (_2114)
        {
            _2120 = p_1.y > 0.0;
        }
        else
        {
            _2120 = _2114;
        }
        bool _2127;
        if (_2120)
        {
            _2127 = p_1.y < H;
        }
        else
        {
            _2127 = _2120;
        }
        if (_2127)
        {
            float2 param_42 = float2(idx_1, 4.69999980926513671875);
            float period = 2.099999904632568359375 + (0.89999997615814208984375 * hash12(param_42));
            float2 param_43 = float2(idx_1, 9.1000003814697265625);
            float turn = (clock / period) + hash12(param_43);
            float t = fract(turn);
            float2 param_44 = float2((idx_1 * 3.0) + 1.0, mod(floor(turn), 512.0));
            float seed = 1.0 + (40.0 * hash12(param_44));
            float life = smoothstep(0.0, 0.300000011920928955078125, t) * (1.0 - smoothstep(0.5, 1.0, t));
            float room = (H - fast::max(back, level0)) - 0.25;
            float param_45 = seed;
            float param_46 = 1.0;
            float4 roll = rnd(param_45, param_46);
            float amp = fast::min((_252.uSplash * ((0.449999988079071044921875 + (1.7000000476837158203125 * loud)) + (0.25 * kick))) * (0.699999988079071044921875 + (0.60000002384185791015625 * roll.y)), room) * life;
            if (p_1.y > (face - (2.0 * px)))
            {
                float2 q = p_1 - float2(0.0, 0.5 * (level0 + back));
                s.amp = amp;
                s.t = t;
                s.seed = seed;
                s.lean = float3((roll.x - 0.5) * 0.699999988079071044921875, mix(1.0, 0.449999988079071044921875, roll.z), mix(0.449999988079071044921875, 1.0, roll.z));
                Splash param_47 = s;
                layOut(param_47, _252, gTear, gHole0, gHole1, gHole2, gRoot0, gTip0, gRoot1, gTip1, gRoot2, gTip2, gDrop0, gDrop1, gDrop2, gDrop3, gDrop4);
                Splash far = s;
                far.amp *= 0.550000011920928955078125;
                far.seed += 17.0;
                far.lean = float3(-s.lean.x, s.lean.z, s.lean.y);
                float param_48 = -p_1.x;
                Splash param_49 = far;
                float farD = (q.y - rim(param_48, param_49)) * 0.60000002384185791015625;
                float4 param_50 = acc;
                float3 param_51 = base * 0.60000002384185791015625;
                float param_52 = fast::clamp(0.5 - (farD * w), 0.0, 1.0) * smoothstep(0.0199999995529651641845703125, 0.20000000298023223876953125, s.amp);
                over(param_50, param_51, param_52);
                acc = param_50;
                float4 param_53 = acc;
                float3 param_54 = mix(base, float3(1.0), float3(0.1599999964237213134765625));
                float param_55 = smoothstep(px, -px, p_1.y - fast::max(back, face));
                over(param_53, param_54, param_55);
                acc = param_53;
                float e = fast::max(0.01200000010430812835693359375, px);
                float2 param_56 = q;
                Splash param_57 = s;
                float2 push = warp(param_56, param_57);
                float3 d_1 = float3(1000.0);
                float3 h = float3(0.0);
                for (int i = 0; i < 3; i++)
                {
                    float2 at = q + (float2(float(i == 1), float(i == 2)) * e);
                    float2 param_58 = at;
                    float2 param_59 = push;
                    Splash param_60 = s;
                    d_1[i] = thrown(param_58, param_59, param_60, gTear, gHole0, gHole1, gHole2, gRoot0, gTip0, gRoot1, gTip1, gRoot2, gTip2, gDrop0, gDrop1, gDrop2, gDrop3, gDrop4);
                    if (d_1.x >= (4.0 * px))
                    {
                        break;
                    }
                    float2 param_61 = at;
                    float param_62 = d_1[i];
                    Splash param_63 = s;
                    h[i] = thickness(param_61, param_62, param_63);
                }
                if (d_1.x < (4.0 * px))
                {
                    float cover = fast::clamp(0.5 - ((d_1.x * w) / fast::max(length(d_1.yz - float2(d_1.x)) / e, 0.25)), 0.0, 1.0);
                    float3 param_64 = base;
                    float3 param_65 = fast::normalize(float3(float2(h.x) - h.yz, e * 0.89999997615814208984375));
                    float4 param_66 = acc;
                    float3 param_67 = gloss(param_64, param_65, _252);
                    float param_68 = cover;
                    over(param_66, param_67, param_68);
                    acc = param_66;
                }
            }
            float body = smoothstep(px, -px, p_1.y - face);
            float lip = smoothstep(0.02999999932944774627685546875, 0.0, abs((p_1.y - face) + 0.017999999225139617919921875));
            float3 flat_ = (base * (0.86000001430511474609375 + (0.14000000059604644775390625 * smoothstep(0.0, level0, p_1.y)))) * (1.0 - (0.119999997317790985107421875 * smoothstep(0.300000011920928955078125, 0.5, abs(p_1.x))));
            float4 param_69 = acc;
            float3 param_70 = mix(flat_, float3(1.0), float3((lip * 0.4000000059604644775390625) * _252.uGloss));
            float param_71 = body;
            over(param_69, param_70, param_71);
            acc = param_69;
            float streak = smoothstep(0.0199999995529651641845703125, 0.0, abs((p_1.x + 0.3300000131130218505859375) - (0.0199999995529651641845703125 * p_1.y)) - 0.0350000001490116119384765625) * smoothstep(0.100000001490116119384765625, 0.5, p_1.y / H);
            float4 param_72 = acc;
            float3 param_73 = float3(1.0);
            float param_74 = (0.070000000298023223876953125 * streak) * _252.uGloss;
            over(param_72, param_73, param_74);
            acc = param_72;
        }
        float2 param_75 = p_1;
        float2 param_76 = float2(-0.5, 0.0);
        float2 param_77 = float2(0.5, H);
        float front = abs(boxDist(param_75, param_76, param_77)) - line;
        float4 param_78 = acc;
        float3 param_79 = _252.uInk;
        float param_80 = fast::clamp(0.5 - (front * w), 0.0, 1.0);
        over(param_78, param_79, param_80);
        acc = param_78;
        float bevel = smoothstep(1.5 * px, 0.0, abs(front + (line * 0.550000011920928955078125))) * step(front, 0.0);
        float4 param_81 = acc;
        float3 param_82 = float3(1.0);
        float param_83 = 0.100000001490116119384765625 * bevel;
        over(param_81, param_82, param_83);
        acc = param_81;
    }
    fragColor = float4(acc.xyz / float3(fast::max(acc.w, 9.9999997473787516355514526367188e-05)), acc.w);
}

fragment flair_slop_eq_frag_out flair_slop_eq_frag(constant FlairUniforms& _252 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_slop_eq_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float gTear;
    float4 gHole0;
    float4 gHole1;
    float4 gHole2;
    float4 gRoot0;
    float3 gTip0;
    float4 gRoot1;
    float3 gTip1;
    float4 gRoot2;
    float3 gTip2;
    float3 gDrop0;
    float3 gDrop1;
    float3 gDrop2;
    float3 gDrop3;
    float3 gDrop4;
    float _2572;
    if (_252.flair_flipY > 0.5)
    {
        _2572 = _252.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _2572 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _2572);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _252, gTear, gHole0, gHole1, gHole2, gRoot0, gTip0, gRoot1, gTip1, gRoot2, gTip2, gDrop0, gDrop1, gDrop2, gDrop3, gDrop4);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

