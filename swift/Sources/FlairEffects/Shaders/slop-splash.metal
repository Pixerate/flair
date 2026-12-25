// flair-metal-hash: 5153822a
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

struct Column
{
    float x;
    float h;
    float lean;
    float foot;
    float tip;
    float web;
    float t;
    float seed;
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
    float uGain;
    float uSplash;
    float uMerge;
    float uSpeed;
    float uPuddle;
    float uGloss;
    float uRim;
    float uShadow;
    uint uFlat;
    float uInkWidth;
    float3 uLiquid;
    float3 uRimLeft;
    float3 uRimRight;
    float3 uInk;
    packed_float3 uBackground;
    float uBackgroundAlpha;
    uint uDemo;
};

struct flair_slop_splash_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
void over(thread float4& acc, thread const float3& c, thread const float& a)
{
    acc = float4(c * a, a) + (acc * (1.0 - a));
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
bool soundDemo(constant FlairUniforms& _321)
{
    bool _434 = _321.uDemo != 0u;
    bool _441;
    if (_434)
    {
        _441 = _321.iBeat == 0.0;
    }
    else
    {
        _441 = _434;
    }
    bool _452;
    if (_441)
    {
        _452 = dot(_321.iAudio, _321.iAudio) == 0.0;
    }
    else
    {
        _452 = _441;
    }
    return _452;
}

static inline __attribute__((always_inline))
float demoKick(constant FlairUniforms& _321)
{
    return exp((-mod(_321.iTime, 0.5)) * 7.0);
}

static inline __attribute__((always_inline))
float demoHat(constant FlairUniforms& _321)
{
    return exp((-mod(_321.iTime + 0.25, 0.5)) * 16.0);
}

static inline __attribute__((always_inline))
float spectrum(thread float& x, constant FlairUniforms& _321)
{
    x = fast::clamp(x, 0.0, 1.0);
    if (soundDemo(_321))
    {
        float tilt = 0.800000011920928955078125 - (0.5 * x);
        float wander = ((0.60000002384185791015625 + (0.25 * sin((_321.iTime * 0.699999988079071044921875) + (x * 5.0)))) + (0.100000001490116119384765625 * sin((x * 23.0) + (_321.iTime * 2.2999999523162841796875)))) + (0.070000000298023223876953125 * sin((x * 47.0) - (_321.iTime * 3.7000000476837158203125)));
        return fast::clamp(((tilt * wander) + ((0.550000011920928955078125 * demoKick(_321)) * exp((-x) * 7.0))) + ((0.3499999940395355224609375 * demoHat(_321)) * smoothstep(0.550000011920928955078125, 0.89999997615814208984375, x)), 0.0, 1.0);
    }
    float f = x * 63.0;
    int i = int(f);
    int j = min((i + 1), 63);
    return mix(_321.iSpectrum[i / 4][spvSMod(i, 4)], _321.iSpectrum[j / 4][spvSMod(j, 4)], f - float(i));
}

static inline __attribute__((always_inline))
Column columnAt(thread const float& i, constant FlairUniforms& _321, thread float& gN, thread float& gRoom)
{
    float z = i / fast::max(gN - 1.0, 1.0);
    float2 param = float2(i, 3.2999999523162841796875);
    float turn = ((_321.iTime * _321.uSpeed) / 1.7000000476837158203125) + (0.1599999964237213134765625 * hash12(param));
    Column c;
    c.t = fract(turn);
    float2 param_1 = float2((i * 3.0) + 5.0, mod(floor(turn), 512.0));
    c.seed = 1.0 + (40.0 * hash12(param_1));
    float param_2 = c.seed;
    float param_3 = 1.0;
    float4 k = rnd(param_2, param_3);
    bool _629 = i < 0.0;
    bool _637;
    if (!_629)
    {
        _637 = i > (gN - 1.0);
    }
    else
    {
        _637 = _629;
    }
    float _638;
    if (_637)
    {
        _638 = 0.0;
    }
    else
    {
        float param_4 = (i + 0.25) / gN;
        float _647 = spectrum(param_4, _321);
        float param_5 = (i + 0.75) / gN;
        float _654 = spectrum(param_5, _321);
        _638 = fast::clamp(((0.5 * (_647 + _654)) * _321.uGain) * (1.0 + (0.699999988079071044921875 * z)), 0.0, 1.0);
    }
    float loud = _638;
    float surge = smoothstep(0.0, 0.2800000011920928955078125, c.t) * (1.0 - smoothstep(0.5, 0.959999978542327880859375, c.t));
    c.x = i;
    c.h = (gRoom * loud) * (0.20000000298023223876953125 + ((0.550000011920928955078125 * surge) * (0.699999988079071044921875 + (0.5 * k.x))));
    c.lean = (((k.y - 0.5) * 0.75) * surge) * smoothstep(0.300000011920928955078125, 1.5, c.h);
    float thin = smoothstep(0.1500000059604644775390625, 0.699999988079071044921875, c.t);
    c.foot = mix(0.4199999868869781494140625, 0.300000011920928955078125, z) * (1.0 - (0.25 * thin));
    c.tip = (mix(0.319999992847442626953125, 0.12999999523162841796875, z) * mix(1.0, 0.449999988079071044921875 + (0.3499999940395355224609375 * k.z), thin)) * smoothstep(0.0, 0.25, c.h);
    c.web = (c.h * fast::min((_321.uMerge * mix(1.75, 0.4000000059604644775390625, sqrt(z))) * (0.60000002384185791015625 + (0.5 * k.w)), 0.959999978542327880859375)) * smoothstep(0.07999999821186065673828125, 0.300000011920928955078125, c.t);
    c.web *= smoothstep(0.25, 0.699999988079071044921875, c.web);
    return c;
}

static inline __attribute__((always_inline))
void strandAt(thread const Column& c, thread const float& which, thread float4& root, thread float3& tip, constant FlairUniforms& _321, thread float& gN, thread float& gRoom)
{
    float param = c.seed;
    float param_1 = 20.0 + which;
    float4 k = rnd(param, param_1);
    float z = c.x / fast::max(gN - 1.0, 1.0);
    float whip = ((smoothstep(0.07999999821186065673828125, 0.449999988079071044921875, c.t) * (1.0 - smoothstep(0.62000000476837158203125, 0.920000016689300537109375, c.t))) * smoothstep(0.100000001490116119384765625, 0.800000011920928955078125, c.h)) * fast::min(_321.uSplash, 1.5);
    float _816;
    if (which < 0.5)
    {
        _816 = 0.939999997615814208984375;
    }
    else
    {
        _816 = 0.550000011920928955078125 + (0.25 * k.x);
    }
    float at = _816;
    float _829;
    if (which < 0.5)
    {
        _829 = sign(c.lean + 9.9999997473787516355514526367188e-05);
    }
    else
    {
        _829 = -sign(c.lean + 9.9999997473787516355514526367188e-05);
    }
    float side = _829;
    float2 from = float2(c.x + ((c.lean * at) * at), c.h * at);
    float _869;
    if (which < 0.5)
    {
        _869 = 1.0 + (0.5 * z);
    }
    else
    {
        _869 = 0.800000011920928955078125;
    }
    float reach = ((gRoom * (0.07999999821186065673828125 + (0.17000000178813934326171875 * k.y))) * _869) * whip;
    float _884;
    if (which < 0.5)
    {
        _884 = 0.0500000007450580596923828125 + (0.20000000298023223876953125 * k.z);
    }
    else
    {
        _884 = 0.25 + (0.25 * k.z);
    }
    float out_ = (side * _884) * whip;
    root = float4(from, from + float2(out_ * ((which < 0.5) ? 0.100000001490116119384765625 : 0.89999997615814208984375), reach * 0.449999988079071044921875));
    float _927;
    if (which < 0.5)
    {
        _927 = (0.60000002384185791015625 * c.tip) + 0.02999999932944774627685546875;
    }
    else
    {
        _927 = 0.085000000894069671630859375;
    }
    tip = float3(from.x + out_, from.y + reach, (_927 * whip) + 9.9999997473787516355514526367188e-05);
}

static inline __attribute__((always_inline))
float3 dropAt(thread const Column& c, thread const float& i, constant FlairUniforms& _321, thread float& gN, thread float& gRoom)
{
    float param = c.seed;
    float param_1 = 30.0 + i;
    float4 k = rnd(param, param_1);
    float born = 0.2199999988079071044921875 + (0.20000000298023223876953125 * k.x);
    float age = fast::clamp((c.t - born) / (1.0 - born), 0.0, 1.0);
    float x = (c.x + c.lean) + (((k.y - 0.5) * 0.89999997615814208984375) * age);
    float y = (c.h * (1.0 - (age * age))) + (((((gRoom * (0.3499999940395355224609375 + (0.75 * k.z))) * _321.uSplash) * 2.2000000476837158203125) * age) * (1.0 - age));
    float r = ((((((_321.uFlat != 0u) ? 1.5 : 1.0) * (0.02999999932944774627685546875 + ((0.054999999701976776123046875 * k.w) * k.w))) * smoothstep(0.0, 0.100000001490116119384765625, age)) * step(age, 0.999000012874603271484375)) * smoothstep(0.100000001490116119384765625, 0.60000002384185791015625, c.h + age)) * smoothstep(0.0, 0.300000011920928955078125, _321.uSplash);
    bool _1037 = c.x < 0.0;
    bool _1046;
    if (!_1037)
    {
        _1046 = c.x > (gN - 1.0);
    }
    else
    {
        _1046 = _1037;
    }
    if (_1046)
    {
        r = 0.0;
    }
    return float3(x, y, r);
}

static inline __attribute__((always_inline))
float webTop(thread const float& x, thread const Column& a, thread const Column& b, thread float& gN)
{
    float u = fast::clamp(x - a.x, 0.0, 1.0);
    bool _1063 = a.x < 0.0;
    bool _1072;
    if (!_1063)
    {
        _1072 = b.x > (gN - 1.0);
    }
    else
    {
        _1072 = _1063;
    }
    if (_1072)
    {
        float _1083;
        if (a.x < 0.0)
        {
            _1083 = 1.0 - u;
        }
        else
        {
            _1083 = u;
        }
        return fast::max(a.web, b.web) * (1.0 - smoothstep(0.0, 0.5, _1083));
    }
    float sag = (((16.0 * u) * u) * (1.0 - u)) * (1.0 - u);
    return mix(a.web, b.web, (u * u) * (3.0 - (2.0 * u))) * (1.0 - (sag * (0.119999997317790985107421875 + (0.4000000059604644775390625 * fract(a.seed * 3.7000000476837158203125)))));
}

static inline __attribute__((always_inline))
void layOut(thread const Column& a, thread const Column& b, constant FlairUniforms& _321, thread float& gN, thread float& gRoom, thread float4& gRootA0, thread float3& gTipA0, thread float4& gRootA1, thread float3& gTipA1, thread float4& gRootB0, thread float3& gTipB0, thread float4& gRootB1, thread float3& gTipB1, thread float3& gDropA0, thread float3& gDropA1, thread float3& gDropA2, thread float3& gDropB0, thread float3& gDropB1, thread float3& gDropB2, thread float4& gHole0, thread float4& gHole1)
{
    Column param = a;
    float param_1 = 0.0;
    float4 param_2;
    float3 param_3;
    strandAt(param, param_1, param_2, param_3, _321, gN, gRoom);
    gRootA0 = param_2;
    gTipA0 = param_3;
    Column param_4 = a;
    float param_5 = 1.0;
    float4 param_6;
    float3 param_7;
    strandAt(param_4, param_5, param_6, param_7, _321, gN, gRoom);
    gRootA1 = param_6;
    gTipA1 = param_7;
    Column param_8 = b;
    float param_9 = 0.0;
    float4 param_10;
    float3 param_11;
    strandAt(param_8, param_9, param_10, param_11, _321, gN, gRoom);
    gRootB0 = param_10;
    gTipB0 = param_11;
    Column param_12 = b;
    float param_13 = 1.0;
    float4 param_14;
    float3 param_15;
    strandAt(param_12, param_13, param_14, param_15, _321, gN, gRoom);
    gRootB1 = param_14;
    gTipB1 = param_15;
    Column param_16 = a;
    float param_17 = 0.0;
    gDropA0 = dropAt(param_16, param_17, _321, gN, gRoom);
    Column param_18 = a;
    float param_19 = 1.0;
    gDropA1 = dropAt(param_18, param_19, _321, gN, gRoom);
    Column param_20 = a;
    float param_21 = 2.0;
    gDropA2 = dropAt(param_20, param_21, _321, gN, gRoom);
    Column param_22 = b;
    float param_23 = 0.0;
    gDropB0 = dropAt(param_22, param_23, _321, gN, gRoom);
    Column param_24 = b;
    float param_25 = 1.0;
    gDropB1 = dropAt(param_24, param_25, _321, gN, gRoom);
    Column param_26 = b;
    float param_27 = 2.0;
    gDropB2 = dropAt(param_26, param_27, _321, gN, gRoom);
    float param_28 = a.seed;
    float param_29 = 40.0;
    float4 k = rnd(param_28, param_29);
    float tear = smoothstep(0.1599999964237213134765625, 0.550000011920928955078125, a.t);
    float param_30 = a.x + 0.5;
    Column param_31 = a;
    Column param_32 = b;
    float top = webTop(param_30, param_31, param_32, gN);
    tear *= smoothstep(0.449999988079071044921875, 0.85000002384185791015625, top);
    bool _1229 = a.x < 0.0;
    bool _1238;
    if (!_1229)
    {
        _1238 = b.x > (gN - 1.0);
    }
    else
    {
        _1238 = _1229;
    }
    if (_1238)
    {
        tear = 0.0;
    }
    gHole0 = float4((a.x + 0.4199999868869781494140625) + (0.1599999964237213134765625 * k.x), top * 0.2599999904632568359375, (float2(0.23999999463558197021484375, top * 0.319999992847442626953125) * tear) + float2(0.001000000047497451305389404296875));
    gHole1 = float4((a.x + 0.300000011920928955078125) + (0.4000000059604644775390625 * k.y), top * (0.579999983310699462890625 + (0.14000000059604644775390625 * k.z)), ((float2(0.17000000178813934326171875, 0.0500000007450580596923828125 + (0.12999999523162841796875 * top)) * tear) * step(0.3499999940395355224609375, k.w)) + float2(0.001000000047497451305389404296875));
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
float3 puddle(thread const float2& p, constant FlairUniforms& _321, thread float& gN)
{
    float x = p.x - (0.5 * (gN - 1.0));
    float2 param = float2(p.y * 2.0, _321.iTime * 0.300000011920928955078125);
    float half_ = ((0.5 * gN) + 0.20000000298023223876953125) + (_321.uPuddle * (0.449999988079071044921875 + (0.25 * vnoise(param))));
    float2 param_1 = float2(p.x * 0.89999997615814208984375, _321.iTime * 0.3499999940395355224609375);
    float front = 0.0599999986588954925537109375 + ((0.4600000083446502685546875 * _321.uPuddle) * (0.75 + (0.5 * vnoise(param_1))));
    float _2051;
    if (_321.uFlat != 0u)
    {
        _2051 = 0.100000001490116119384765625;
    }
    else
    {
        _2051 = 0.039999999105930328369140625 + (0.2199999988079071044921875 * _321.uPuddle);
    }
    float rear = _2051;
    float2 r = float2(half_, (p.y < 0.0) ? front : rear);
    float k = length(float2(x, p.y) / r);
    float round_ = sqrt(fast::max(1.0 - ((x * x) / (half_ * half_)), 0.0));
    float tip = (abs(x) - half_) + 0.1500000059604644775390625;
    float _2118;
    if (tip > 0.0)
    {
        _2118 = length(float2(tip, p.y)) - 0.1500000059604644775390625;
    }
    else
    {
        _2118 = -1000.0;
    }
    return float3((-front) * round_, rear * round_, fast::max((k * (k - 1.0)) / fast::max(length(float2(x, p.y) / (r * r)), 9.9999997473787516355514526367188e-05), _2118));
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
    float param_2 = 0.07999999821186065673828125;
    return -smin(param, param_1, param_2);
}

static inline __attribute__((always_inline))
float columnDist(thread const float2& p, thread const Column& c)
{
    if (c.h < 0.0199999995529651641845703125)
    {
        return 1000.0;
    }
    float t = fast::clamp(p.y / c.h, 0.0, 1.0);
    float wide = mix(c.foot, c.tip, smoothstep(0.0, 0.85000002384185791015625, t));
    float slope = ((2.0 * c.lean) * t) / c.h;
    float d = (abs((p.x - c.x) - ((c.lean * t) * t)) - wide) / sqrt(1.0 + (slope * slope));
    float crown = c.h - c.tip;
    if (p.y > crown)
    {
        d = fast::max(d, length(p - float2(c.x + ((c.lean * t) * t), crown)) - fast::max(c.tip, wide));
    }
    return fast::max(d, p.y - c.h);
}

static inline __attribute__((always_inline))
float strand(thread const float2& p, thread const float2& a, thread const float2& c, thread const float2& b, thread const float& r, constant FlairUniforms& _321)
{
    float d = 1000.0;
    float2 from = a;
    int joints = (_321.uFlat != 0u) ? 8 : 4;
    for (int i = 1; i <= joints; i++)
    {
        float t = float(i) / float(joints);
        float2 to = mix(mix(a, c, float2(t)), mix(c, b, float2(t)), float2(t));
        float2 pa = p - from;
        float2 ba = to - from;
        float h = fast::clamp(dot(pa, ba) / fast::max(dot(ba, ba), 9.9999997473787516355514526367188e-06), 0.0, 1.0);
        d = fast::min(d, length(pa - (ba * h)) - (r * mix(1.0, 0.37999999523162841796875, t - ((1.0 - h) / float(joints)))));
        from = to;
    }
    float param = d;
    float param_1 = length(p - b) - (r * 0.85000002384185791015625);
    float param_2 = r;
    return smin(param, param_1, param_2);
}

static inline __attribute__((always_inline))
float addStrand(thread const float& d, thread const float2& p, thread const float4& root, thread const float3& tip, constant FlairUniforms& _321)
{
    bool _1393 = tip.z < 0.0040000001899898052215576171875;
    bool _1403;
    if (!_1393)
    {
        _1403 = d < ((-tip.z) - 0.14000000059604644775390625);
    }
    else
    {
        _1403 = _1393;
    }
    if (_1403)
    {
        return d;
    }
    float _1415;
    if (_321.uFlat != 0u)
    {
        _1415 = _321.uInkWidth;
    }
    else
    {
        _1415 = 0.0;
    }
    float reach = (tip.z + 0.14000000059604644775390625) + _1415;
    float2 lo = fast::min(fast::min(root.xy, root.zw), tip.xy) - float2(reach);
    float2 hi = fast::max(fast::max(root.xy, root.zw), tip.xy) + float2(reach);
    bool _1452 = any(p < lo);
    bool _1460;
    if (!_1452)
    {
        _1460 = any(p > hi);
    }
    else
    {
        _1460 = _1452;
    }
    if (_1460)
    {
        return d;
    }
    float2 param = p;
    float2 param_1 = root.xy;
    float2 param_2 = root.zw;
    float2 param_3 = tip.xy;
    float param_4 = tip.z;
    float param_5 = d;
    float param_6 = strand(param, param_1, param_2, param_3, param_4, _321);
    float param_7 = 0.14000000059604644775390625;
    return smin(param_5, param_6, param_7);
}

static inline __attribute__((always_inline))
float addDrop(thread const float& d, thread const float2& p, thread const float3& drop)
{
    float _1490;
    if (drop.z > 0.0)
    {
        float param = d;
        float param_1 = length((p - drop.xy) * float2(1.0, 0.87999999523162841796875)) - drop.z;
        float param_2 = 0.0500000007450580596923828125;
        _1490 = smin(param, param_1, param_2);
    }
    else
    {
        _1490 = d;
    }
    return _1490;
}

static inline __attribute__((always_inline))
float liquid(thread const float2& p, thread const float2& push, thread const Column& a, thread const Column& b, constant FlairUniforms& _321, thread float& gN, thread float& gRoom, thread float4& gRootA0, thread float3& gTipA0, thread float4& gRootA1, thread float3& gTipA1, thread float4& gRootB0, thread float3& gTipB0, thread float4& gRootB1, thread float3& gTipB1, thread float3& gDropA0, thread float3& gDropA1, thread float3& gDropA2, thread float3& gDropB0, thread float3& gDropB1, thread float3& gDropB2, thread float4& gHole0, thread float4& gHole1)
{
    float d = 1000.0;
    float2 q = p + push;
    float reach = fast::max(a.h, b.h);
    float ends = fast::max((-0.5) - p.x, (p.x - gN) + 0.5);
    if (p.y < (reach + (0.60000002384185791015625 * gRoom)))
    {
        float param = q.x;
        Column param_1 = a;
        Column param_2 = b;
        float web = webTop(param, param_1, param_2, gN);
        if (fast::max(a.web, b.web) > 0.02999999932944774627685546875)
        {
            float param_3 = q.x + 0.02999999932944774627685546875;
            Column param_4 = a;
            Column param_5 = b;
            float slope = (webTop(param_3, param_4, param_5, gN) - web) / 0.02999999932944774627685546875;
            d = fast::max((q.y - web) / sqrt(1.0 + (slope * slope)), ends);
            float param_6 = d;
            float2 param_7 = q;
            float4 param_8 = gHole0;
            d = cutHole(param_6, param_7, param_8);
            float param_9 = d;
            float2 param_10 = q;
            float4 param_11 = gHole1;
            d = cutHole(param_9, param_10, param_11);
        }
        float2 param_12 = q;
        Column param_13 = a;
        float param_14 = d;
        float param_15 = columnDist(param_12, param_13);
        float param_16 = 0.1599999964237213134765625;
        d = smin(param_14, param_15, param_16);
        float2 param_17 = q;
        Column param_18 = b;
        float param_19 = d;
        float param_20 = columnDist(param_17, param_18);
        float param_21 = 0.1599999964237213134765625;
        d = smin(param_19, param_20, param_21);
        float param_22 = d;
        float2 param_23 = q;
        float4 param_24 = gRootA0;
        float3 param_25 = gTipA0;
        d = addStrand(param_22, param_23, param_24, param_25, _321);
        float param_26 = d;
        float2 param_27 = q;
        float4 param_28 = gRootA1;
        float3 param_29 = gTipA1;
        d = addStrand(param_26, param_27, param_28, param_29, _321);
        float param_30 = d;
        float2 param_31 = q;
        float4 param_32 = gRootB0;
        float3 param_33 = gTipB0;
        d = addStrand(param_30, param_31, param_32, param_33, _321);
        float param_34 = d;
        float2 param_35 = q;
        float4 param_36 = gRootB1;
        float3 param_37 = gTipB1;
        d = addStrand(param_34, param_35, param_36, param_37, _321);
    }
    float param_38 = d;
    float2 param_39 = p;
    float3 param_40 = gDropA0;
    d = addDrop(param_38, param_39, param_40);
    float param_41 = d;
    float2 param_42 = p;
    float3 param_43 = gDropA1;
    d = addDrop(param_41, param_42, param_43);
    float param_44 = d;
    float2 param_45 = p;
    float3 param_46 = gDropA2;
    d = addDrop(param_44, param_45, param_46);
    float param_47 = d;
    float2 param_48 = p;
    float3 param_49 = gDropB0;
    d = addDrop(param_47, param_48, param_49);
    float param_50 = d;
    float2 param_51 = p;
    float3 param_52 = gDropB1;
    d = addDrop(param_50, param_51, param_52);
    float param_53 = d;
    float2 param_54 = p;
    float3 param_55 = gDropB2;
    d = addDrop(param_53, param_54, param_55);
    float param_56 = d;
    float param_57 = (p.y - 0.0199999995529651641845703125) + (0.449999988079071044921875 * smoothstep(-0.4000000059604644775390625, 0.4000000059604644775390625, ends));
    float param_58 = 0.300000011920928955078125;
    return smin(param_56, param_57, param_58);
}

static inline __attribute__((always_inline))
float2 warp(thread const float2& p, constant FlairUniforms& _321)
{
    float2 at = (p * float2(2.099999904632568359375, 1.7000000476837158203125)) + float2(0.0, (-_321.iTime) * 0.60000002384185791015625);
    float2 param = at;
    float2 param_1 = at + float2(31.0);
    return (float2(vnoise(param), vnoise(param_1)) - float2(0.5)) * (0.1599999964237213134765625 * smoothstep(0.100000001490116119384765625, 0.800000011920928955078125, p.y));
}

static inline __attribute__((always_inline))
float thickness(thread const float2& p, thread const float& d, constant FlairUniforms& _321)
{
    float e = 1.0 - fast::clamp((-d) / 0.2599999904632568359375, 0.0, 1.0);
    float round_ = 0.2599999904632568359375 * sqrt(fast::max(1.0 - (e * e), 0.0));
    float2 param = float2(p.x * 2.599999904632568359375, (p.y * 1.5) - (_321.iTime * 0.89999997615814208984375)) + float2(7.0);
    float folds = vnoise(param);
    return round_ + (((0.1599999964237213134765625 * folds) * (1.0 - e)) * smoothstep(0.100000001490116119384765625, 0.800000011920928955078125, p.y));
}

static inline __attribute__((always_inline))
void bead(thread float3& n, thread const float2& p, thread const float3& ball, thread const float& d)
{
    float2 v = (p - ball.xy) / float2(fast::max(ball.z, 0.001000000047497451305389404296875));
    float l = dot(v, v);
    bool _1922 = l < 1.0;
    bool _1931;
    if (_1922)
    {
        _1931 = d > ((-1.10000002384185791015625) * ball.z);
    }
    else
    {
        _1931 = _1922;
    }
    if (_1931)
    {
        n = fast::normalize(mix(n, float3(v, sqrt(1.0 - l)), float3(smoothstep(1.0, 0.699999988079071044921875, l))));
    }
}

static inline __attribute__((always_inline))
float3 shine(thread const float3& n, thread const float& across, constant FlairUniforms& _321)
{
    float3 c = _321.uLiquid + ((float3(0.100000001490116119384765625, 0.100000001490116119384765625, 0.0949999988079071044921875) * smoothstep(0.60000002384185791015625, 1.0, n.z)) * _321.uGloss);
    float top = smoothstep(0.5, 0.75, dot(n, float3(0.098893634974956512451171875, 0.890042722225189208984375, 0.4450213611125946044921875)));
    float key = smoothstep(0.964999973773956298828125, 0.9900000095367431640625, dot(n, float3(-0.3419723808765411376953125, 0.4396787583827972412109375, 0.830504357814788818359375)));
    c += ((float3(0.949999988079071044921875, 0.930000007152557373046875, 0.87999999523162841796875) * ((0.2199999988079071044921875 * top) + (0.75 * key))) * _321.uGloss);
    float left = smoothstep(0.839999973773956298828125, 0.9700000286102294921875, (-n.x) - (0.1500000059604644775390625 * n.y)) * mix(1.0, 0.0, across * 1.2000000476837158203125);
    float right = smoothstep(0.839999973773956298828125, 0.9700000286102294921875, n.x - (0.1500000059604644775390625 * n.y)) * mix(0.100000001490116119384765625, 1.0, across);
    return c + ((((_321.uRimLeft * left) + (_321.uRimRight * right)) * _321.uRim) * 0.89999997615814208984375);
}

static inline __attribute__((always_inline))
float dotOn(thread const float2& p, thread const float3& drop)
{
    return (length((p - drop.xy) - (float2(-0.300000011920928955078125, 0.3499999940395355224609375) * drop.z)) - (0.300000011920928955078125 * drop.z)) + step(drop.z, 0.02999999932944774627685546875);
}

static inline __attribute__((always_inline))
float barOn(thread const float2& p, thread const Column& c)
{
    float t = fast::clamp(p.y / fast::max(c.h, 0.00999999977648258209228515625), 0.0, 1.0);
    float wide = mix(c.foot, c.tip, smoothstep(0.0, 0.85000002384185791015625, t));
    return fast::max(abs(((p.x - c.x) - ((c.lean * t) * t)) + (0.4199999868869781494140625 * wide)) - 0.039999999105930328369140625, abs(p.y - (0.449999988079071044921875 * c.h)) - (0.17000000178813934326171875 * c.h)) + (1000.0 * step(c.h, 1.0));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _321, thread float& gN, thread float& gRoom, thread float4& gRootA0, thread float3& gTipA0, thread float4& gRootA1, thread float3& gTipA1, thread float4& gRootB0, thread float3& gTipB0, thread float4& gRootB1, thread float3& gTipB1, thread float3& gDropA0, thread float3& gDropA1, thread float3& gDropA2, thread float3& gDropB0, thread float3& gDropB1, thread float3& gDropB2, thread float4& gHole0, thread float4& gHole1)
{
    gN = float(_321.uBars);
    float w = (_321.iResolution[0u] * 0.939999997615814208984375) / (gN + 1.39999997615814208984375);
    gRoom = fast::min((0.7200000286102294921875 * _321.iResolution[1u]) / w, 6.5);
    float px = 1.0 / w;
    float floorY = (0.5 * _321.iResolution[1u]) - (w * ((0.5 * gRoom) - 0.100000001490116119384765625));
    float2 p = float2(((fragCoord.x - (0.5 * _321.iResolution[0u])) / w) + (0.5 * (gN - 1.0)), (fragCoord.y - floorY) / w);
    float mid = 0.5 * (gN - 1.0);
    float across = fast::clamp(p.x / fast::max(gN - 1.0, 1.0), 0.0, 1.0);
    float _2225;
    if (_321.uFlat != 0u)
    {
        _2225 = _321.uInkWidth;
    }
    else
    {
        _2225 = 0.0;
    }
    float ink = _2225;
    float4 acc = float4(0.0);
    if (_321.uBackgroundAlpha > 0.0)
    {
        float down = fast::max(0.89999997615814208984375 - p.y, 0.0);
        float _2259;
        if (p.y > 0.0)
        {
            _2259 = p.y;
        }
        else
        {
            _2259 = (p.y * 1.60000002384185791015625) - ((0.300000011920928955078125 * p.y) * p.y);
        }
        float2 g = float2((p.x - mid) / (1.0 + ((0.1599999964237213134765625 * down) * down)), _2259) / float2(1.10000002384185791015625);
        float2 cell = abs(fract(g + float2(0.5)) - float2(0.5)) * 1.10000002384185791015625;
        float lines = 1.0 - smoothstep(0.006000000052154064178466796875, 0.006000000052154064178466796875 + (1.5 * px), fast::min(cell.x, cell.y));
        float _2309;
        if (_321.uFlat != 0u)
        {
            _2309 = 1.0;
        }
        else
        {
            _2309 = 1.0299999713897705078125 - (0.100000001490116119384765625 * abs(across - 0.449999988079071044921875));
        }
        float3 wall = float3(_321.uBackground) * _2309;
        if (!(_321.uFlat != 0u))
        {
            wall = mix(wall, wall * mix(float3(1.0), _321.uRimRight, float3(0.070000000298023223876953125)), float3(smoothstep(0.4000000059604644775390625, 1.0, fragCoord.x / _321.iResolution[0u])));
        }
        float4 param = acc;
        float3 param_1 = mix(wall, float3(_321.uBackground) * 0.5, float3(lines * 0.550000011920928955078125));
        float param_2 = _321.uBackgroundAlpha;
        over(param, param_1, param_2);
        acc = param;
    }
    float i = fast::clamp(floor(p.x), -1.0, gN - 1.0);
    float param_3 = i;
    Column a = columnAt(param_3, _321, gN, gRoom);
    float param_4 = i + 1.0;
    Column b = columnAt(param_4, _321, gN, gRoom);
    Column param_5 = a;
    Column param_6 = b;
    layOut(param_5, param_6, _321, gN, gRoom, gRootA0, gTipA0, gRootA1, gTipA1, gRootB0, gTipB0, gRootB1, gTipB1, gDropA0, gDropA1, gDropA2, gDropB0, gDropB1, gDropB2, gHole0, gHole1);
    float2 param_7 = p;
    float3 pool = puddle(param_7, _321, gN);
    if (_321.uFlat != 0u)
    {
        float2 param_8 = p + (float2(-0.4000000059604644775390625, 0.449999988079071044921875) * _321.uShadow);
        float3 under = puddle(param_8, _321, gN);
        float4 param_9 = acc;
        float3 param_10 = _321.uInk;
        float param_11 = fast::clamp(0.5 - ((under.z - ink) * w), 0.0, 1.0) * step(0.001000000047497451305389404296875, _321.uShadow);
        over(param_9, param_10, param_11);
        acc = param_9;
    }
    else
    {
        float half_ = (0.5 * gN) + (0.4000000059604644775390625 * _321.uPuddle);
        float shade = 1.0 - smoothstep(-0.100000001490116119384765625, 0.449999988079071044921875, length(fast::max(abs(float2(p.x - mid, p.y + 0.2199999988079071044921875)) - float2(half_ - 0.300000011920928955078125, 0.07999999821186065673828125), float2(0.0))) - 0.1500000059604644775390625);
        float4 param_12 = acc;
        float3 param_13 = float3(0.0500000007450580596923828125, 0.039999999105930328369140625, 0.039999999105930328369140625);
        float param_14 = shade * _321.uShadow;
        over(param_12, param_13, param_14);
        acc = param_12;
        if (pool.z < px)
        {
            float depth = fast::clamp((p.y - pool.x) / fast::max(pool.y - pool.x, 0.001000000047497451305389404296875), 0.0, 1.0);
            float2 param_15 = float2(p.x * 1.60000002384185791015625, (p.y * 9.0) - (_321.iTime * 0.800000011920928955078125));
            float ripple = vnoise(param_15) - 0.5;
            float3 c = _321.uLiquid + ((float3(0.4199999868869781494140625, 0.4099999964237213134765625, 0.37999999523162841796875) * _321.uGloss) * smoothstep(0.100000001490116119384765625, 1.0, depth + (0.699999988079071044921875 * ripple)));
            float2 up = float2(p.x + (0.119999997317790985107421875 * ripple), ((-p.y) * 3.0) + 0.0500000007450580596923828125);
            if (p.y < 0.0)
            {
                float2 param_16 = up;
                float2 param_17 = float2(0.0);
                Column param_18 = a;
                Column param_19 = b;
                c = mix(c, _321.uLiquid * 1.2000000476837158203125, float3((0.800000011920928955078125 * smoothstep(0.100000001490116119384765625, -0.100000001490116119384765625, liquid(param_16, param_17, param_18, param_19, _321, gN, gRoom, gRootA0, gTipA0, gRootA1, gTipA1, gRootB0, gTipB0, gRootB1, gTipB1, gDropA0, gDropA1, gDropA2, gDropB0, gDropB1, gDropB2, gHole0, gHole1))) * smoothstep(0.0500000007450580596923828125, 0.25, up.y)));
            }
            float lip = smoothstep(0.0500000007450580596923828125, 0.0, abs((p.y - pool.x) - 0.070000000298023223876953125));
            c += (((((mix(_321.uRimLeft, _321.uRimRight, float3(across)) * abs(across - 0.5)) * 1.60000002384185791015625) * _321.uRim) + float3(0.25 * _321.uGloss)) * lip);
            c *= smoothstep(-0.00999999977648258209228515625, 0.039999999105930328369140625, p.y - pool.x);
            float4 param_20 = acc;
            float3 param_21 = c;
            float param_22 = fast::clamp(0.5 - (pool.z * w), 0.0, 1.0);
            over(param_20, param_21, param_22);
            acc = param_20;
        }
    }
    float flat_ = pool.z;
    bool _2611 = p.y > (-0.0199999995529651641845703125);
    bool _2620;
    if (_2611)
    {
        _2620 = p.y < (1.7999999523162841796875 * gRoom);
    }
    else
    {
        _2620 = _2611;
    }
    if (_2620)
    {
        float e = fast::max(0.01200000010430812835693359375, px);
        float edge = (4.0 * px) + (1.5 * ink);
        float2 param_23 = p;
        float2 push = warp(param_23, _321);
        float3 d = float3(1000.0);
        float3 h = float3(0.0);
        for (int k = 0; k < 3; k++)
        {
            float2 at = p + (float2(float(k == 1), float(k == 2)) * e);
            float2 param_24 = at;
            float2 param_25 = push;
            Column param_26 = a;
            Column param_27 = b;
            d[k] = liquid(param_24, param_25, param_26, param_27, _321, gN, gRoom, gRootA0, gTipA0, gRootA1, gTipA1, gRootB0, gTipB0, gRootB1, gTipB1, gDropA0, gDropA1, gDropA2, gDropB0, gDropB1, gDropB2, gHole0, gHole1);
            if (d.x >= edge)
            {
                break;
            }
            if (!(_321.uFlat != 0u))
            {
                float2 param_28 = at;
                float param_29 = d[k];
                h[k] = thickness(param_28, param_29, _321);
            }
        }
        if (d.x < edge)
        {
            float slope = length(d.yz - float2(d.x)) / e;
            float dist = d.x / fast::clamp(slope, 0.4000000059604644775390625, (_321.uFlat != 0u) ? 1.2000000476837158203125 : 1.5);
            if (_321.uFlat != 0u)
            {
                flat_ = fast::min(flat_, dist);
            }
            else
            {
                float3 nrm = fast::normalize(float3(float2(h.x) - h.yz, e * 0.89999997615814208984375));
                float2 q = p + push;
                float3 param_30 = nrm;
                float2 param_31 = q;
                float3 param_32 = gTipA0 * float3(1.0, 1.0, 0.85000002384185791015625);
                float param_33 = d.x;
                bead(param_30, param_31, param_32, param_33);
                nrm = param_30;
                float3 param_34 = nrm;
                float2 param_35 = q;
                float3 param_36 = gTipA1 * float3(1.0, 1.0, 0.85000002384185791015625);
                float param_37 = d.x;
                bead(param_34, param_35, param_36, param_37);
                nrm = param_34;
                float3 param_38 = nrm;
                float2 param_39 = q;
                float3 param_40 = gTipB0 * float3(1.0, 1.0, 0.85000002384185791015625);
                float param_41 = d.x;
                bead(param_38, param_39, param_40, param_41);
                nrm = param_38;
                float3 param_42 = nrm;
                float2 param_43 = q;
                float3 param_44 = gTipB1 * float3(1.0, 1.0, 0.85000002384185791015625);
                float param_45 = d.x;
                bead(param_42, param_43, param_44, param_45);
                nrm = param_42;
                float3 param_46 = nrm;
                float2 param_47 = p;
                float3 param_48 = gDropA0;
                float param_49 = d.x;
                bead(param_46, param_47, param_48, param_49);
                nrm = param_46;
                float3 param_50 = nrm;
                float2 param_51 = p;
                float3 param_52 = gDropA1;
                float param_53 = d.x;
                bead(param_50, param_51, param_52, param_53);
                nrm = param_50;
                float3 param_54 = nrm;
                float2 param_55 = p;
                float3 param_56 = gDropA2;
                float param_57 = d.x;
                bead(param_54, param_55, param_56, param_57);
                nrm = param_54;
                float3 param_58 = nrm;
                float2 param_59 = p;
                float3 param_60 = gDropB0;
                float param_61 = d.x;
                bead(param_58, param_59, param_60, param_61);
                nrm = param_58;
                float3 param_62 = nrm;
                float2 param_63 = p;
                float3 param_64 = gDropB1;
                float param_65 = d.x;
                bead(param_62, param_63, param_64, param_65);
                nrm = param_62;
                float3 param_66 = nrm;
                float2 param_67 = p;
                float3 param_68 = gDropB2;
                float param_69 = d.x;
                bead(param_66, param_67, param_68, param_69);
                nrm = param_66;
                float3 param_70 = nrm;
                float param_71 = across;
                float4 param_72 = acc;
                float3 param_73 = shine(param_70, param_71, _321);
                float param_74 = fast::clamp(0.5 - (dist * w), 0.0, 1.0) * smoothstep(-0.0199999995529651641845703125, 0.0599999986588954925537109375, p.y);
                over(param_72, param_73, param_74);
                acc = param_72;
            }
        }
    }
    bool _2886 = _321.uFlat != 0u;
    bool _2894;
    if (_2886)
    {
        _2894 = flat_ < (ink + px);
    }
    else
    {
        _2894 = _2886;
    }
    if (_2894)
    {
        float4 param_75 = acc;
        float3 param_76 = _321.uInk;
        float param_77 = fast::clamp(0.5 - ((flat_ - ink) * w), 0.0, 1.0);
        over(param_75, param_76, param_77);
        acc = param_75;
        float2 param_78 = p;
        float3 param_79 = gDropA0;
        float2 param_80 = p;
        float3 param_81 = gDropA1;
        float2 param_82 = p;
        float3 param_83 = gDropA2;
        float2 param_84 = p;
        float3 param_85 = gDropB0;
        float2 param_86 = p;
        float3 param_87 = gDropB1;
        float2 param_88 = p;
        float3 param_89 = gDropB2;
        float glint = fast::min(fast::min(fast::min(dotOn(param_78, param_79), dotOn(param_80, param_81)), dotOn(param_82, param_83)), fast::min(fast::min(dotOn(param_84, param_85), dotOn(param_86, param_87)), dotOn(param_88, param_89)));
        glint = fast::max(glint, (-flat_) - 0.119999997317790985107421875);
        float2 param_90 = p;
        float2 q_1 = p + warp(param_90, _321);
        float2 param_91 = q_1;
        Column param_92 = a;
        float2 param_93 = q_1;
        Column param_94 = b;
        glint = fast::min(glint, fast::min(barOn(param_91, param_92), barOn(param_93, param_94)));
        float4 param_95 = acc;
        float3 param_96 = mix(_321.uLiquid, float3(1.0), float3(fast::clamp(0.5 - (glint * w), 0.0, 1.0) * step(0.00999999977648258209228515625, _321.uGloss)));
        float param_97 = fast::clamp(0.5 - (flat_ * w), 0.0, 1.0);
        over(param_95, param_96, param_97);
        acc = param_95;
    }
    fragColor = float4(acc.xyz / float3(fast::max(acc.w, 9.9999997473787516355514526367188e-05)), acc.w);
}

fragment flair_slop_splash_frag_out flair_slop_splash_frag(constant FlairUniforms& _321 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_slop_splash_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float gN;
    float gRoom;
    float4 gRootA0;
    float3 gTipA0;
    float4 gRootA1;
    float3 gTipA1;
    float4 gRootB0;
    float3 gTipB0;
    float4 gRootB1;
    float3 gTipB1;
    float3 gDropA0;
    float3 gDropA1;
    float3 gDropA2;
    float3 gDropB0;
    float3 gDropB1;
    float3 gDropB2;
    float4 gHole0;
    float4 gHole1;
    float _3020;
    if (_321.flair_flipY > 0.5)
    {
        _3020 = _321.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _3020 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _3020);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _321, gN, gRoom, gRootA0, gTipA0, gRootA1, gTipA1, gRootB0, gTipB0, gRootB1, gTipB1, gDropA0, gDropA1, gDropA2, gDropB0, gDropB1, gDropB2, gHole0, gHole1);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

