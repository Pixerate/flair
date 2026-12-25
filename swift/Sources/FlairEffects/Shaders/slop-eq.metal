// flair-metal-hash: f0f6d61f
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
    uint uFlat;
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
float3 paintColor(thread const float& idx, constant FlairUniforms& _257)
{
    int c = int(mod(idx, 5.0));
    if (c == 0)
    {
        return _257.uColorA;
    }
    if (c == 1)
    {
        return _257.uColorB;
    }
    if (c == 2)
    {
        return _257.uColorC;
    }
    if (c == 3)
    {
        return _257.uColorD;
    }
    return _257.uColorE;
}

static inline __attribute__((always_inline))
bool soundDemo(constant FlairUniforms& _257)
{
    bool _262 = _257.uDemo != 0u;
    bool _270;
    if (_262)
    {
        _270 = _257.iBeat == 0.0;
    }
    else
    {
        _270 = _262;
    }
    bool _281;
    if (_270)
    {
        _281 = dot(_257.iAudio, _257.iAudio) == 0.0;
    }
    else
    {
        _281 = _270;
    }
    return _281;
}

static inline __attribute__((always_inline))
float demoKick(constant FlairUniforms& _257)
{
    return exp((-mod(_257.iTime, 0.5)) * 7.0);
}

static inline __attribute__((always_inline))
float demoHat(constant FlairUniforms& _257)
{
    return exp((-mod(_257.iTime + 0.25, 0.5)) * 16.0);
}

static inline __attribute__((always_inline))
float spectrum(thread float& x, constant FlairUniforms& _257)
{
    x = fast::clamp(x, 0.0, 1.0);
    if (soundDemo(_257))
    {
        float tilt = 0.800000011920928955078125 - (0.5 * x);
        float wander = ((0.60000002384185791015625 + (0.25 * sin((_257.iTime * 0.699999988079071044921875) + (x * 5.0)))) + (0.100000001490116119384765625 * sin((x * 23.0) + (_257.iTime * 2.2999999523162841796875)))) + (0.070000000298023223876953125 * sin((x * 47.0) - (_257.iTime * 3.7000000476837158203125)));
        return fast::clamp(((tilt * wander) + ((0.550000011920928955078125 * demoKick(_257)) * exp((-x) * 7.0))) + ((0.3499999940395355224609375 * demoHat(_257)) * smoothstep(0.550000011920928955078125, 0.89999997615814208984375, x)), 0.0, 1.0);
    }
    float f = x * 63.0;
    int i = int(f);
    int j = min((i + 1), 63);
    return mix(_257.iSpectrum[i / 4][spvSMod(i, 4)], _257.iSpectrum[j / 4][spvSMod(j, 4)], f - float(i));
}

static inline __attribute__((always_inline))
float band(thread const float& idx, thread const float& n, constant FlairUniforms& _257)
{
    float sum = 0.0;
    for (int i = 0; i < 4; i++)
    {
        float param = (idx + ((float(i) + 0.5) / 4.0)) / n;
        float _545 = spectrum(param, _257);
        sum += _545;
    }
    return fast::clamp((sum * 0.25) * _257.uGain, 0.0, 1.0);
}

static inline __attribute__((always_inline))
float beat(constant FlairUniforms& _257)
{
    float _307;
    if (soundDemo(_257))
    {
        _307 = mod(_257.iTime, 0.5);
    }
    else
    {
        _307 = _257.iBeat;
    }
    return _307;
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
float rim(thread const float& x, thread const Splash& s, constant FlairUniforms& _257)
{
    float u = (x * 2.0) + s.lean.x;
    float side = mix(s.lean.y, s.lean.z, smoothstep(-0.699999988079071044921875, 0.699999988079071044921875, u));
    float cup = ((u * u) / (0.2199999988079071044921875 + (u * u))) * 1.2000000476837158203125;
    float2 param = float2((x * 6.0) + (s.seed * 9.0), s.t * 2.0);
    float fingers = vnoise(param) - 0.4000000059604644775390625;
    return s.amp * ((side * (0.23999999463558197021484375 + (0.7599999904632568359375 * cup))) + ((((_257.uFlat != 0u) ? 0.20000000298023223876953125 : 0.4199999868869781494140625) * fingers) * smoothstep(0.0500000007450580596923828125, 0.4000000059604644775390625, s.t)));
}

static inline __attribute__((always_inline))
void strandAt(thread const float& i, thread const float& wall, thread const Splash& s, thread float4& root, thread float3& tip, constant FlairUniforms& _257)
{
    float param = s.seed;
    float param_1 = 20.0 + i;
    float4 k = rnd(param, param_1);
    float whip = 1.0 - smoothstep(0.60000002384185791015625, 0.920000016689300537109375, s.t);
    float x = wall * (0.439999997615814208984375 - (0.119999997317790985107421875 * k.x));
    float param_2 = x;
    Splash param_3 = s;
    float y = rim(param_2, param_3, _257) * (0.920000016689300537109375 - (0.119999997317790985107421875 * i));
    float reach = ((whip * s.amp) * (0.20000000298023223876953125 + (0.319999992847442626953125 * k.y))) * smoothstep(0.100000001490116119384765625, 0.5, s.t);
    float lean = ((whip * wall) * (0.100000001490116119384765625 + (0.5 * k.z))) * smoothstep(0.1500000059604644775390625, 0.699999988079071044921875, s.t);
    float r = (((((_257.uFlat != 0u) ? 0.07500000298023223876953125 : 0.054999999701976776123046875) * smoothstep(0.0199999995529651641845703125, 0.3499999940395355224609375, s.t)) * smoothstep(0.0, 0.300000011920928955078125, s.amp)) * (1.0 - (0.449999988079071044921875 * s.t))) * whip;
    root = float4(x, y - 0.100000001490116119384765625, x + (0.039999999105930328369140625 * wall), y + reach);
    tip = float3(x - lean, y + (reach * (1.0 - ((0.3499999940395355224609375 * s.t) * k.w))), r + 9.9999997473787516355514526367188e-05);
}

static inline __attribute__((always_inline))
float3 dropAt(thread const float& i, thread const Splash& s, constant FlairUniforms& _257)
{
    float param = s.seed;
    float param_1 = 30.0 + i;
    float4 k = rnd(param, param_1);
    float born = 0.119999997317790985107421875 + (0.20000000298023223876953125 * k.x);
    float age = fast::max((s.t - born) / (1.0 - born), 0.0);
    float x = ((k.y - 0.5) * 0.75) + (((fract(k.x * 7.0) - 0.5) * 0.5) * age);
    float up = (1.10000002384185791015625 + (1.5 * k.z)) * _257.uSplash;
    float r = ((((_257.uFlat != 0u) ? 1.7999999523162841796875 : 1.0) * (0.017999999225139617919921875 + (0.0280000008642673492431640625 * k.w))) * smoothstep(0.0, 0.100000001490116119384765625, age)) * smoothstep(0.0, 0.4000000059604644775390625, _257.uSplash);
    return float3(fast::clamp(x, -0.430000007152557373046875, 0.430000007152557373046875), (0.3499999940395355224609375 * s.amp) + ((up * age) * (2.0 - (2.400000095367431640625 * age))), r);
}

static inline __attribute__((always_inline))
void layOut(thread const Splash& s, constant FlairUniforms& _257, thread float& gTear, thread float4& gHole0, thread float4& gHole1, thread float4& gHole2, thread float4& gRoot0, thread float3& gTip0, thread float4& gRoot1, thread float3& gTip1, thread float4& gRoot2, thread float3& gTip2, thread float3& gDrop0, thread float3& gDrop1, thread float3& gDrop2, thread float3& gDrop3, thread float3& gDrop4)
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
    strandAt(param_6, param_7, param_8, param_9, param_10, _257);
    gRoot0 = param_9;
    gTip0 = param_10;
    float param_11 = 1.0;
    float param_12 = -wall;
    Splash param_13 = s;
    float4 param_14;
    float3 param_15;
    strandAt(param_11, param_12, param_13, param_14, param_15, _257);
    gRoot1 = param_14;
    gTip1 = param_15;
    float param_16 = 2.0;
    float param_17 = (fract(s.seed * 7.69999980926513671875) > 0.5) ? 1.0 : (-1.0);
    Splash param_18 = s;
    float4 param_19;
    float3 param_20;
    strandAt(param_16, param_17, param_18, param_19, param_20, _257);
    gRoot2 = param_19;
    gTip2 = param_20;
    float param_21 = 0.0;
    Splash param_22 = s;
    gDrop0 = dropAt(param_21, param_22, _257);
    float param_23 = 1.0;
    Splash param_24 = s;
    gDrop1 = dropAt(param_23, param_24, _257);
    float param_25 = 2.0;
    Splash param_26 = s;
    gDrop2 = dropAt(param_25, param_26, _257);
    float param_27 = 3.0;
    Splash param_28 = s;
    gDrop3 = dropAt(param_27, param_28, _257);
    float param_29 = 4.0;
    Splash param_30 = s;
    gDrop4 = dropAt(param_29, param_30, _257);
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
float strand(thread const float2& p, thread const float2& a, thread const float2& c, thread const float2& b, thread const float& r, constant FlairUniforms& _257)
{
    float d = 1000.0;
    float2 from = a;
    int joints = (_257.uFlat != 0u) ? 8 : 4;
    for (int i = 1; i <= joints; i++)
    {
        float t = float(i) / float(joints);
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
float addStrand(thread const float& d, thread const float2& p, thread const float4& root, thread const float3& tip, constant FlairUniforms& _257)
{
    float2 lo = fast::min(fast::min(root.xy, root.zw), tip.xy) - float2(0.1599999964237213134765625);
    float2 hi = fast::max(fast::max(root.xy, root.zw), tip.xy) + float2(0.1599999964237213134765625);
    bool _1141 = any(p < lo);
    bool _1149;
    if (!_1141)
    {
        _1149 = any(p > hi);
    }
    else
    {
        _1149 = _1141;
    }
    if (_1149)
    {
        return d;
    }
    float2 param = p;
    float2 param_1 = root.xy;
    float2 param_2 = root.zw;
    float2 param_3 = tip.xy;
    float param_4 = tip.z;
    float param_5 = d;
    float param_6 = strand(param, param_1, param_2, param_3, param_4, _257);
    float param_7 = 0.0900000035762786865234375;
    return smin(param_5, param_6, param_7);
}

static inline __attribute__((always_inline))
float addDrop(thread const float& d, thread const float2& p, thread const float3& drop)
{
    float _1180;
    if (drop.z > 0.0)
    {
        float param = d;
        float param_1 = length((p - drop.xy) * float2(1.0, 0.85000002384185791015625)) - drop.z;
        float param_2 = 0.039999999105930328369140625;
        _1180 = smin(param, param_1, param_2);
    }
    else
    {
        _1180 = d;
    }
    return _1180;
}

static inline __attribute__((always_inline))
float thrown(thread const float2& p, thread const float2& push, thread const Splash& s, constant FlairUniforms& _257, thread float& gTear, thread float4& gHole0, thread float4& gHole1, thread float4& gHole2, thread float4& gRoot0, thread float3& gTip0, thread float4& gRoot1, thread float3& gTip1, thread float4& gRoot2, thread float3& gTip2, thread float3& gDrop0, thread float3& gDrop1, thread float3& gDrop2, thread float3& gDrop3, thread float3& gDrop4)
{
    float d = 1000.0;
    if (p.y < ((1.89999997615814208984375 * s.amp) + 0.25))
    {
        float2 q = p + push;
        float param = q.x;
        Splash param_1 = s;
        float top = rim(param, param_1, _257);
        float param_2 = q.x + 0.02999999932944774627685546875;
        Splash param_3 = s;
        float slope = (rim(param_2, param_3, _257) - top) / 0.02999999932944774627685546875;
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
        d = addStrand(param_13, param_14, param_15, param_16, _257);
        float param_17 = d;
        float2 param_18 = p;
        float4 param_19 = gRoot1;
        float3 param_20 = gTip1;
        d = addStrand(param_17, param_18, param_19, param_20, _257);
        float param_21 = d;
        float2 param_22 = p;
        float4 param_23 = gRoot2;
        float3 param_24 = gTip2;
        d = addStrand(param_21, param_22, param_23, param_24, _257);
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
float dotOn(thread const float2& p, thread const float3& drop)
{
    return length((p - drop.xy) - (float2(-0.300000011920928955078125, 0.3499999940395355224609375) * drop.z)) - (0.300000011920928955078125 * drop.z);
}

static inline __attribute__((always_inline))
float3 gloss(thread const float3& base, thread const float3& n, constant FlairUniforms& _257)
{
    float key = fast::max(dot(n, float3(0.4396787583827972412109375, 0.6350915431976318359375, 0.6350915431976318359375)), 0.0);
    float3 c = base * (0.4199999868869781494140625 + (0.7200000286102294921875 * key));
    float spec = smoothstep(0.954999983310699462890625, 0.9900000095367431640625, dot(n, float3(0.26913678646087646484375, 0.44856131076812744140625, 0.852266490459442138671875)));
    float box = smoothstep(0.949999988079071044921875, 0.98500001430511474609375, dot(n, float3(-0.574695765972137451171875, 0.2873478829860687255859375, 0.766261041164398193359375))) * 0.449999988079071044921875;
    float edge = powr(1.0 - fast::clamp(n.z, 0.0, 1.0), 3.0) * 0.20000000298023223876953125;
    return mix(c, float3(1.0), float3(fast::clamp((((spec * 0.85000002384185791015625) + box) + edge) * _257.uGloss, 0.0, 1.0)));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _257, thread float& gTear, thread float4& gHole0, thread float4& gHole1, thread float4& gHole2, thread float4& gRoot0, thread float3& gTip0, thread float4& gRoot1, thread float3& gTip1, thread float4& gRoot2, thread float3& gTip2, thread float3& gDrop0, thread float3& gDrop1, thread float3& gDrop2, thread float3& gDrop3, thread float3& gDrop4)
{
    float n = float(_257.uBars);
    float pitch = (_257.iResolution[0u] * 0.939999997615814208984375) / (n + 0.20000000298023223876953125);
    float w = pitch * (1.0 - _257.uGap);
    float tall = fast::min(_257.iResolution[1u] * 0.839999973773956298828125, w * 6.0);
    w = fast::min(w, tall * 0.4000000059604644775390625);
    pitch = w / (1.0 - _257.uGap);
    float H = tall / w;
    float px = 1.0 / w;
    float2 scene = ((fragCoord - (float2(_257.iResolution[0], _257.iResolution[1]) * 0.5)) / float2(w)) + float2(0.0, 0.5 * H);
    float step_ = pitch / w;
    float mid = 0.5 * (n - 1.0);
    float near = fast::clamp(floor(((scene.x / step_) + mid) + 0.5), 0.0, n - 1.0);
    float _1642;
    if (_257.uFlat != 0u)
    {
        _1642 = 0.0;
    }
    else
    {
        _1642 = _257.uDepth * fast::min(0.1599999964237213134765625, (step_ - 1.0) / fast::max((mid * step_) + 0.5, 0.5));
    }
    float k = _1642;
    float line = 0.5 * _257.uFrameWidth;
    float _1669;
    if (_257.uFlat != 0u)
    {
        _1669 = 0.5 * _257.uFrameWidth;
    }
    else
    {
        _1669 = 0.0;
    }
    float ink = _1669;
    float4 acc = float4(0.0);
    if (_257.uBackgroundAlpha > 0.0)
    {
        float2 g = abs(fract((scene / float2(0.62000000476837158203125)) + float2(0.5, 0.20000000298023223876953125)) - float2(0.5)) * 0.62000000476837158203125;
        float grout = 1.0 - smoothstep(0.0040000001899898052215576171875, 0.0040000001899898052215576171875 + (1.5 * px), fast::min(g.x, g.y));
        float2 v = (fragCoord / float2(_257.iResolution[0], _257.iResolution[1])) - float2(0.75, 0.800000011920928955078125);
        float _1730;
        if (_257.uFlat != 0u)
        {
            _1730 = 1.0;
        }
        else
        {
            _1730 = 1.03999996185302734375 - (0.2199999988079071044921875 * dot(v, v));
        }
        float4 param = acc;
        float3 param_1 = mix(float3(_257.uBackground), float3(_257.uBackground) * 0.550000011920928955078125, float3(grout * 0.699999988079071044921875)) * _1730;
        float param_2 = _257.uBackgroundAlpha;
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
        if (_257.uFlat != 0u)
        {
            float2 param_6 = p + (float2(-0.300000011920928955078125, 0.300000011920928955078125) * _257.uShadow);
            float2 param_7 = float2(-0.5, 0.0);
            float2 param_8 = float2(0.5, H);
            d = boxDist(param_6, param_7, param_8) - line;
            shade = fast::max(shade, fast::clamp(0.5 - (d * w), 0.0, 1.0) * step(0.001000000047497451305389404296875, _257.uShadow));
            continue;
        }
        shade = fast::max(shade, 1.0 - smoothstep(-0.25, 0.4000000059604644775390625, d));
        float2 param_9 = p;
        float2 param_10 = float2(-0.5, 0.0);
        float2 param_11 = float2(0.5, H);
        inside = fast::max(inside, step(boxDist(param_9, param_10, param_11), 0.0));
    }
    if (_257.uFlat != 0u)
    {
        float4 param_12 = acc;
        float3 param_13 = _257.uInk;
        float param_14 = shade;
        over(param_12, param_13, param_14);
        acc = param_12;
    }
    else
    {
        float4 param_15 = acc;
        float3 param_16 = float3(0.039999999105930328369140625, 0.039999999105930328369140625, 0.0599999986588954925537109375);
        float param_17 = (shade * _257.uShadow) * (1.0 - (0.75 * inside));
        over(param_15, param_16, param_17);
        acc = param_15;
    }
    float _1972;
    float3 _2073;
    float _2084;
    float _2189;
    Splash s;
    float _2563;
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
        bool _1940 = abs(p_1.x) > reach.x;
        bool _1953;
        if (!_1940)
        {
            _1953 = abs(p_1.y - (0.5 * H)) > reach.y;
        }
        else
        {
            _1953 = _1940;
        }
        if (_1953)
        {
            continue;
        }
        float param_18 = idx_1;
        float3 base = paintColor(param_18, _257);
        float param_19 = idx_1;
        float param_20 = n;
        float loud = band(param_19, param_20, _257);
        float b = beat(_257);
        if (b >= 0.0)
        {
            _1972 = exp((-b) * 6.0);
        }
        else
        {
            _1972 = 0.0;
        }
        float kick = _1972;
        float2 lo = mix(float2(-0.5, 0.0), vp, float2(k));
        float2 hi = mix(float2(0.5, H), vp, float2(k));
        float level0 = H * (0.12999999523162841796875 + (0.4699999988079071044921875 * loud));
        float clock = _257.iTime * _257.uSpeed;
        float slosh = sin((clock * 3.099999904632568359375) + (idx_1 * 2.2999999523162841796875));
        float face = (level0 + ((0.0500000007450580596923828125 * slosh) * p_1.x)) + (0.01200000010430812835693359375 * sin(((p_1.x * 9.0) + (clock * 5.0)) + idx_1));
        float back = mix(level0, vp.y, k);
        float surface = 0.5 * (level0 + back);
        if (_257.uFlat != 0u)
        {
            surface = face;
            face -= 0.0500000007450580596923828125;
        }
        float2 param_21 = p_1;
        float2 param_22 = fast::min(lo, float2(-0.5, 0.0));
        float2 param_23 = fast::max(hi, float2(0.5, H));
        float inBack = 1.0 - smoothstep(-px, px, boxDist(param_21, param_22, param_23));
        if (_257.uFlat != 0u)
        {
            _2073 = float3(_257.uBackground);
        }
        else
        {
            _2073 = float3(0.89999997615814208984375, 0.930000007152557373046875, 0.949999988079071044921875);
        }
        if (_257.uFlat != 0u)
        {
            _2084 = inBack;
        }
        else
        {
            _2084 = 0.100000001490116119384765625 * inBack;
        }
        float4 param_24 = acc;
        float3 param_25 = _2073;
        float param_26 = _2084;
        over(param_24, param_25, param_26);
        acc = param_24;
        float2 param_27 = p_1;
        float2 param_28 = lo;
        float2 param_29 = hi;
        float bars = abs(boxDist(param_27, param_28, param_29)) - (line * 0.64999997615814208984375);
        float2 param_30 = p_1;
        float2 param_31 = float2(-0.5, H);
        float2 param_32 = float2(lo.x, hi.y);
        bars = fast::min(bars, segDist(param_30, param_31, param_32) - (line * 0.60000002384185791015625));
        float2 param_33 = p_1;
        float2 param_34 = float2(0.5, H);
        float2 param_35 = hi;
        bars = fast::min(bars, segDist(param_33, param_34, param_35) - (line * 0.60000002384185791015625));
        float2 param_36 = p_1;
        float2 param_37 = float2(-0.5, 0.0);
        float2 param_38 = lo;
        bars = fast::min(bars, segDist(param_36, param_37, param_38) - (line * 0.60000002384185791015625));
        float2 param_39 = p_1;
        float2 param_40 = float2(0.5, 0.0);
        float2 param_41 = float2(hi.x, lo.y);
        bars = fast::min(bars, segDist(param_39, param_40, param_41) - (line * 0.60000002384185791015625));
        float4 param_42 = acc;
        float3 param_43 = _257.uInk;
        float param_44 = fast::clamp(0.5 - (bars * w), 0.0, 1.0);
        over(param_42, param_43, param_44);
        acc = param_42;
        float s1 = (cx < 0.0) ? 1.0 : (-1.0);
        if (s1 > 0.0)
        {
            _2189 = hi.x;
        }
        else
        {
            _2189 = lo.x;
        }
        float outer = _2189;
        float along = (p_1.x - (0.5 * s1)) / ((outer - (0.5 * s1)) + (9.9999997473787516355514526367188e-05 * s1));
        bool _2216 = (along > 0.0) && (along < 1.0);
        bool _2222;
        if (_2216)
        {
            _2222 = abs(outer) > 0.5;
        }
        else
        {
            _2222 = _2216;
        }
        if (_2222)
        {
            float topY = mix(level0, back, along);
            float side = smoothstep(px, -px, p_1.y - topY) * smoothstep(-px, px, p_1.y - (lo.y * along));
            float4 param_45 = acc;
            float3 param_46 = base * (0.62000000476837158203125 - (0.20000000298023223876953125 * along));
            float param_47 = side * 0.939999997615814208984375;
            over(param_45, param_46, param_47);
            acc = param_45;
        }
        bool _2267 = abs(p_1.x) < 0.5;
        bool _2273;
        if (_2267)
        {
            _2273 = p_1.y > 0.0;
        }
        else
        {
            _2273 = _2267;
        }
        bool _2280;
        if (_2273)
        {
            _2280 = p_1.y < H;
        }
        else
        {
            _2280 = _2273;
        }
        if (_2280)
        {
            float2 param_48 = float2(idx_1, 4.69999980926513671875);
            float period = 2.099999904632568359375 + (0.89999997615814208984375 * hash12(param_48));
            float2 param_49 = float2(idx_1, 9.1000003814697265625);
            float turn = (clock / period) + hash12(param_49);
            float t = fract(turn);
            float2 param_50 = float2((idx_1 * 3.0) + 1.0, mod(floor(turn), 512.0));
            float seed = 1.0 + (40.0 * hash12(param_50));
            float life = smoothstep(0.0, 0.300000011920928955078125, t) * (1.0 - smoothstep(0.5, 1.0, t));
            float room = (H - fast::max(back, level0)) - 0.25;
            float param_51 = seed;
            float param_52 = 1.0;
            float4 roll = rnd(param_51, param_52);
            float amp = fast::min((_257.uSplash * ((0.449999988079071044921875 + (1.7000000476837158203125 * loud)) + (0.25 * kick))) * (0.699999988079071044921875 + (0.60000002384185791015625 * roll.y)), room) * life;
            if (p_1.y > (face - (2.0 * px)))
            {
                float2 q = p_1 - float2(0.0, surface);
                s.amp = amp;
                s.t = t;
                s.seed = seed;
                s.lean = float3((roll.x - 0.5) * 0.699999988079071044921875, mix(1.0, 0.449999988079071044921875, roll.z), mix(0.449999988079071044921875, 1.0, roll.z));
                Splash param_53 = s;
                layOut(param_53, _257, gTear, gHole0, gHole1, gHole2, gRoot0, gTip0, gRoot1, gTip1, gRoot2, gTip2, gDrop0, gDrop1, gDrop2, gDrop3, gDrop4);
                if (!(_257.uFlat != 0u))
                {
                    Splash far = s;
                    far.amp *= 0.550000011920928955078125;
                    far.seed += 17.0;
                    far.lean = float3(-s.lean.x, s.lean.z, s.lean.y);
                    float param_54 = -p_1.x;
                    Splash param_55 = far;
                    float farD = (q.y - rim(param_54, param_55, _257)) * 0.60000002384185791015625;
                    float4 param_56 = acc;
                    float3 param_57 = base * 0.60000002384185791015625;
                    float param_58 = fast::clamp(0.5 - (farD * w), 0.0, 1.0) * smoothstep(0.0199999995529651641845703125, 0.20000000298023223876953125, s.amp);
                    over(param_56, param_57, param_58);
                    acc = param_56;
                    float4 param_59 = acc;
                    float3 param_60 = mix(base, float3(1.0), float3(0.1599999964237213134765625));
                    float param_61 = smoothstep(px, -px, p_1.y - fast::max(back, face));
                    over(param_59, param_60, param_61);
                    acc = param_59;
                }
                float e = fast::max(0.01200000010430812835693359375, px);
                float2 param_62 = q;
                Splash param_63 = s;
                float2 push = warp(param_62, param_63);
                float3 d_1 = float3(1000.0);
                float edge = (4.0 * px) + (1.5 * ink);
                float3 h = float3(0.0);
                for (int i = 0; i < 3; i++)
                {
                    float2 at = q + (float2(float(i == 1), float(i == 2)) * e);
                    float2 param_64 = at;
                    float2 param_65 = push;
                    Splash param_66 = s;
                    d_1[i] = thrown(param_64, param_65, param_66, _257, gTear, gHole0, gHole1, gHole2, gRoot0, gTip0, gRoot1, gTip1, gRoot2, gTip2, gDrop0, gDrop1, gDrop2, gDrop3, gDrop4);
                    if (d_1.x >= edge)
                    {
                        break;
                    }
                    if (!(_257.uFlat != 0u))
                    {
                        float2 param_67 = at;
                        float param_68 = d_1[i];
                        Splash param_69 = s;
                        h[i] = thickness(param_67, param_68, param_69);
                    }
                }
                if (d_1.x < edge)
                {
                    float slope = length(d_1.yz - float2(d_1.x)) / e;
                    if (_257.uFlat != 0u)
                    {
                        _2563 = fast::clamp(slope, 0.4000000059604644775390625, 1.2000000476837158203125);
                    }
                    else
                    {
                        _2563 = fast::max(slope, 0.25);
                    }
                    float dist = d_1.x / _2563;
                    float cover = fast::clamp(0.5 - (dist * w), 0.0, 1.0);
                    if (_257.uFlat != 0u)
                    {
                        float4 param_70 = acc;
                        float3 param_71 = _257.uInk;
                        float param_72 = fast::clamp(0.5 - ((dist - ink) * w), 0.0, 1.0);
                        over(param_70, param_71, param_72);
                        acc = param_70;
                        float2 param_73 = q;
                        float3 param_74 = gDrop0;
                        float2 param_75 = q;
                        float3 param_76 = gDrop1;
                        float2 param_77 = q;
                        float3 param_78 = gDrop2;
                        float2 param_79 = q;
                        float3 param_80 = gDrop3;
                        float2 param_81 = q;
                        float3 param_82 = gDrop4;
                        float shine = fast::min(fast::min(dotOn(param_73, param_74), dotOn(param_75, param_76)), fast::min(fast::min(dotOn(param_77, param_78), dotOn(param_79, param_80)), dotOn(param_81, param_82)));
                        float4 param_83 = acc;
                        float3 param_84 = mix(base, float3(1.0), float3((fast::clamp(0.5 - (shine * w), 0.0, 1.0) * step(0.00999999977648258209228515625, _257.uGloss)) * step(-0.100000001490116119384765625, dist)));
                        float param_85 = cover;
                        over(param_83, param_84, param_85);
                        acc = param_83;
                    }
                    else
                    {
                        float3 param_86 = base;
                        float3 param_87 = fast::normalize(float3(float2(h.x) - h.yz, e * 0.89999997615814208984375));
                        float4 param_88 = acc;
                        float3 param_89 = gloss(param_86, param_87, _257);
                        float param_90 = cover;
                        over(param_88, param_89, param_90);
                        acc = param_88;
                    }
                }
            }
            float body = smoothstep(px, -px, p_1.y - face);
            float lip = smoothstep(0.02999999932944774627685546875, 0.0, abs((p_1.y - face) + 0.017999999225139617919921875));
            float3 flat_ = (base * (0.86000001430511474609375 + (0.14000000059604644775390625 * smoothstep(0.0, level0, p_1.y)))) * (1.0 - (0.119999997317790985107421875 * smoothstep(0.300000011920928955078125, 0.5, abs(p_1.x))));
            if (_257.uFlat != 0u)
            {
                float2 param_91 = p_1;
                float2 param_92 = float2(-0.36000001430511474609375, 0.20000000298023223876953125);
                float2 param_93 = float2(-0.2700000107288360595703125, fast::max(level0 - 0.2800000011920928955078125, 0.20000000298023223876953125));
                float shine_1 = boxDist(param_91, param_92, param_93) * w;
                float4 param_94 = acc;
                float3 param_95 = mix(base, float3(1.0), float3((fast::clamp(0.5 - shine_1, 0.0, 1.0) * step(0.00999999977648258209228515625, _257.uGloss)) * step(0.60000002384185791015625, level0)));
                float param_96 = body;
                over(param_94, param_95, param_96);
                acc = param_94;
            }
            else
            {
                float4 param_97 = acc;
                float3 param_98 = mix(flat_, float3(1.0), float3((lip * 0.4000000059604644775390625) * _257.uGloss));
                float param_99 = body;
                over(param_97, param_98, param_99);
                acc = param_97;
            }
            float streak = smoothstep(0.0199999995529651641845703125, 0.0, abs((p_1.x + 0.3300000131130218505859375) - (0.0199999995529651641845703125 * p_1.y)) - 0.0350000001490116119384765625) * smoothstep(0.100000001490116119384765625, 0.5, p_1.y / H);
            if (!(_257.uFlat != 0u))
            {
                float4 param_100 = acc;
                float3 param_101 = float3(1.0);
                float param_102 = (0.070000000298023223876953125 * streak) * _257.uGloss;
                over(param_100, param_101, param_102);
                acc = param_100;
            }
        }
        float2 param_103 = p_1;
        float2 param_104 = float2(-0.5, 0.0);
        float2 param_105 = float2(0.5, H);
        float front = abs(boxDist(param_103, param_104, param_105)) - line;
        float4 param_106 = acc;
        float3 param_107 = _257.uInk;
        float param_108 = fast::clamp(0.5 - (front * w), 0.0, 1.0);
        over(param_106, param_107, param_108);
        acc = param_106;
        float bevel = smoothstep(1.5 * px, 0.0, abs(front + (line * 0.550000011920928955078125))) * step(front, 0.0);
        if (!(_257.uFlat != 0u))
        {
            float4 param_109 = acc;
            float3 param_110 = float3(1.0);
            float param_111 = 0.100000001490116119384765625 * bevel;
            over(param_109, param_110, param_111);
            acc = param_109;
        }
    }
    fragColor = float4(acc.xyz / float3(fast::max(acc.w, 9.9999997473787516355514526367188e-05)), acc.w);
}

fragment flair_slop_eq_frag_out flair_slop_eq_frag(constant FlairUniforms& _257 [[buffer(0)]], float4 gl_FragCoord [[position]])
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
    float _2881;
    if (_257.flair_flipY > 0.5)
    {
        _2881 = _257.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _2881 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _2881);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _257, gTear, gHole0, gHole1, gHole2, gRoot0, gTip0, gRoot1, gTip1, gRoot2, gTip2, gDrop0, gDrop1, gDrop2, gDrop3, gDrop4);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

