// flair-metal-hash: d0bfe709
#pragma clang diagnostic ignored "-Wunused-variable"
#pragma clang diagnostic ignored "-Wunused-const-variable"
#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Implementation of the GLSL radians() function
template<typename T>
inline T radians(T d)
{
    return d * T(0.01745329251);
}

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
    float3 uShallow;
    float3 uDeep;
    float3 uSky;
    float3 uSun;
    packed_float3 uFoam;
    float uSpeed;
    float uAngle;
    float uScale;
    float uChop;
    float uGlint;
    float uFoamAmount;
    float uPebbles;
    float uCaustics;
};

struct flair_flowing_water_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2x2 rot(thread const float& a)
{
    float c = cos(a);
    float s = sin(a);
    return float2x2(float2(c, s), float2(-s, c));
}

static inline __attribute__((always_inline))
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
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
float fbm(thread float2& p, thread const int& octaves)
{
    float sum = 0.0;
    float amp = 0.5;
    float2x2 turn = float2x2(float2(0.800000011920928955078125, 0.60000002384185791015625), float2(-0.60000002384185791015625, 0.800000011920928955078125));
    for (int i = 0; i < 8; i++)
    {
        if (i >= octaves)
        {
            break;
        }
        float2 param = p;
        sum += (amp * vnoise(param));
        p = ((turn * p) * 2.019999980926513671875) + float2(17.0);
        amp *= 0.5;
    }
    return sum;
}

static inline __attribute__((always_inline))
float waterHeight(thread const float2& q, thread const float& t, constant FlairUniforms& _246)
{
    float chop = _246.uChop;
    float h = 0.0;
    float2 param = float2((q.x * 0.75) - (t * 0.85000002384185791015625), (q.y * 1.7000000476837158203125) + (sin((q.x * 0.4000000059604644775390625) - (t * 0.300000011920928955078125)) * 0.3499999940395355224609375));
    h += (vnoise(param) * 0.5);
    float2 qa = float2x2(float2(0.87999999523162841796875, 0.4699999988079071044921875), float2(-0.4699999988079071044921875, 0.87999999523162841796875)) * q;
    float2 qb = float2x2(float2(0.87999999523162841796875, -0.4699999988079071044921875), float2(0.4699999988079071044921875, 0.87999999523162841796875)) * q;
    float2 param_1 = float2((qa.x * 1.60000002384185791015625) - (t * 1.0499999523162841796875), qa.y * 2.2000000476837158203125);
    h += ((vnoise(param_1) * 0.2800000011920928955078125) * (0.4000000059604644775390625 + (0.60000002384185791015625 * chop)));
    float2 param_2 = float2((qb.x * 1.89999997615814208984375) - (t * 0.7200000286102294921875), (qb.y * 2.400000095367431640625) + 4.099999904632568359375);
    h += ((vnoise(param_2) * 0.2199999988079071044921875) * (0.4000000059604644775390625 + (0.60000002384185791015625 * chop)));
    float2 param_3 = float2((q.x * 4.19999980926513671875) - (t * 1.5499999523162841796875), (q.y * 5.0) - (t * 0.1500000059604644775390625));
    h += ((vnoise(param_3) * 0.14000000059604644775390625) * chop);
    float2 param_4 = float2((q.x * 8.5) - (t * 2.099999904632568359375), (q.y * 9.0) + (t * 0.3499999940395355224609375));
    h += ((vnoise(param_4) * 0.070000000298023223876953125) * chop);
    return h;
}

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float3 riverbed(thread const float2& q)
{
    float2 g = q * 2.2000000476837158203125;
    float2 base = floor(g);
    float minD = 8.0;
    float2 bestId = base;
    for (int j = -1; j <= 1; j++)
    {
        for (int i = -1; i <= 1; i++)
        {
            float2 cell = base + float2(float(i), float(j));
            float2 param = cell;
            float2 jitter = float2(0.180000007152557373046875) + (hash22(param) * 0.63999998569488525390625);
            float2 diff = (cell + jitter) - g;
            diff.x *= 0.819999992847442626953125;
            float d = dot(diff, diff);
            if (d < minD)
            {
                minD = d;
                bestId = cell;
            }
        }
    }
    float2 param_1 = bestId + float2(11.30000019073486328125);
    float shade = 0.449999988079071044921875 + (0.449999988079071044921875 * hash12(param_1));
    float2 param_2 = bestId + float2(27.8999996185302734375);
    float warm = hash12(param_2);
    float3 stone = mix(float3(0.319999992847442626953125, 0.3400000035762786865234375, 0.3499999940395355224609375), float3(0.4799999892711639404296875, 0.4199999868869781494140625, 0.3400000035762786865234375), float3(warm)) * shade;
    float edge = smoothstep(0.319999992847442626953125, 0.07999999821186065673828125, sqrt(minD));
    return stone * (0.550000011920928955078125 + (0.449999988079071044921875 * edge));
}

static inline __attribute__((always_inline))
float causticPattern(thread const float2& q, thread const float& t)
{
    float2 param = (q * 0.89999997615814208984375) - float2(t * 0.3499999940395355224609375, 0.0);
    float2 param_1 = (q * 0.89999997615814208984375) + float2((-t) * 0.2800000011920928955078125, 5.19999980926513671875);
    float2 w = float2(vnoise(param), vnoise(param_1));
    float2 p = (q * 1.60000002384185791015625) + (w * 0.89999997615814208984375);
    float2 param_2 = p - float2(t * 0.449999988079071044921875, 0.0);
    float a = 1.0 - abs((vnoise(param_2) * 2.0) - 1.0);
    float2 param_3 = (p * 1.5) + float2((-t) * 0.319999992847442626953125, 3.099999904632568359375);
    float b = 1.0 - abs((vnoise(param_3) * 2.0) - 1.0);
    return ((powr(a, 5.0) * 0.64999997615814208984375) + (powr(b, 5.0) * 0.449999988079071044921875)) + (powr(a * b, 3.0) * 1.10000002384185791015625);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _246)
{
    float2 p = (fragCoord - (float2(_246.iResolution[0], _246.iResolution[1]) * 0.5)) / float2(_246.iResolution[1u]);
    float t = _246.iTime * _246.uSpeed;
    float param = -radians(_246.uAngle);
    float2 q = (rot(param) * p) * (4.5 * _246.uScale);
    float2 param_1 = float2((q.x * 0.180000007152557373046875) - (t * 0.0599999986588954925537109375), (q.y * 0.3499999940395355224609375) + 2.2999999523162841796875);
    int param_2 = 3;
    float _633 = fbm(param_1, param_2);
    float depthNoise = _633;
    float depth = smoothstep(0.23999999463558197021484375, 0.7799999713897705078125, depthNoise);
    float eps = 0.02500000037252902984619140625;
    float2 param_3 = q;
    float param_4 = t;
    float h = waterHeight(param_3, param_4, _246);
    float2 param_5 = q + float2(eps, 0.0);
    float param_6 = t;
    float hx = waterHeight(param_5, param_6, _246);
    float2 param_7 = q + float2(0.0, eps);
    float param_8 = t;
    float hy = waterHeight(param_7, param_8, _246);
    float3 n = fast::normalize(float3(h - hx, h - hy, eps * (6.5 - (1.5 * fast::min(_246.uChop, 1.5)))));
    float2 bedUv = q + (n.xy * 0.3499999940395355224609375);
    float3 waterTint = mix(_246.uShallow, _246.uDeep, float3(depth));
    float3 col = waterTint;
    bool _704 = _246.uPebbles > 0.001000000047497451305389404296875;
    bool _712;
    if (!_704)
    {
        _712 = _246.uCaustics > 0.001000000047497451305389404296875;
    }
    else
    {
        _712 = _704;
    }
    if (_712)
    {
        float clarity = 1.0 - (depth * 0.62000000476837158203125);
        float3 bed = waterTint;
        if (_246.uPebbles > 0.001000000047497451305389404296875)
        {
            float2 param_9 = bedUv;
            float3 stones = riverbed(param_9);
            bed = mix(waterTint, stones * mix(float3(1.0), _246.uShallow * 1.4500000476837158203125, float3(0.550000011920928955078125)), float3((_246.uPebbles * clarity) * 0.85000002384185791015625));
        }
        if (_246.uCaustics > 0.001000000047497451305389404296875)
        {
            float2 param_10 = bedUv;
            float param_11 = t * 0.699999988079071044921875;
            float c = causticPattern(param_10, param_11);
            bed += ((((mix(_246.uShallow, _246.uSun, float3(0.550000011920928955078125)) * c) * _246.uCaustics) * clarity) * 0.37999999523162841796875);
        }
        col = bed;
    }
    col *= (0.89999997615814208984375 + (0.180000007152557373046875 * h));
    float3 v = fast::normalize(float3((-p.x) * 0.119999997317790985107421875, (-p.y) * 0.119999997317790985107421875, 1.0));
    float fres = 0.02999999932944774627685546875 + (0.37999999523162841796875 * powr(1.0 - fast::max(dot(n, v), 0.0), 4.0));
    float3 refl = mix(_246.uSky * 0.819999992847442626953125, _246.uSky * 1.0499999523162841796875, float3(fast::clamp(0.5 + (n.y * 1.7999999523162841796875), 0.0, 1.0)));
    col = mix(col, refl, float3(fres));
    float3 sunDir = float3(0.319792211055755615234375, 0.419727265834808349609375, 0.849448025226593017578125);
    float3 halfVec = fast::normalize(sunDir + v);
    float ndh = fast::max(dot(n, halfVec), 0.0);
    float glint = (powr(ndh, 220.0) * 1.14999997615814208984375) + (powr(ndh, 24.0) * 0.07999999821186065673828125);
    col += ((_246.uSun * glint) * _246.uGlint);
    if (_246.uFoamAmount > 0.001000000047497451305389404296875)
    {
        float2 param_12 = q * 0.3499999940395355224609375;
        float meander = sin(((q.x * 0.449999988079071044921875) - (t * 0.2800000011920928955078125)) + (vnoise(param_12) * 2.0)) * 0.3499999940395355224609375;
        float2 fq = float2((q.x * 0.89999997615814208984375) - (t * 1.14999997615814208984375), (q.y * 5.19999980926513671875) + (meander * 2.2000000476837158203125));
        float2 param_13 = fq;
        int param_14 = 3;
        float _904 = fbm(param_13, param_14);
        float2 param_15 = (fq * 2.400000095367431640625) + float2((-t) * 0.800000011920928955078125, 1.7000000476837158203125);
        float streak = (_904 * 0.75) + (vnoise(param_15) * 0.3499999940395355224609375);
        float foamMask = smoothstep(0.7799999713897705078125 - (_246.uFoamAmount * 0.20000000298023223876953125), 0.9700000286102294921875 - (_246.uFoamAmount * 0.119999997317790985107421875), streak + (h * 0.119999997317790985107421875));
        col = mix(col, float3(_246.uFoam), float3(fast::clamp(foamMask * (0.3499999940395355224609375 + (0.449999988079071044921875 * _246.uFoamAmount)), 0.0, 0.64999997615814208984375)));
    }
    fragColor = float4(fast::clamp(col, float3(0.0), float3(1.0)), 1.0);
}

fragment flair_flowing_water_frag_out flair_flowing_water_frag(constant FlairUniforms& _246 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_flowing_water_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _966;
    if (_246.flair_flipY > 0.5)
    {
        _966 = _246.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _966 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _966);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _246);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

