// flair-metal-hash: 38fcab2d
#pragma clang diagnostic ignored "-Wunused-variable"
#pragma clang diagnostic ignored "-Wunused-const-variable"
#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Implementation of signed integer mod accurate to SPIR-V specification
template<typename Tx, typename Ty>
inline Tx spvSMod(Tx x, Ty y)
{
    Tx remainder = x - y * (x / y);
    return select(Tx(remainder + y), remainder, remainder == 0 || (x >= 0) == (y >= 0));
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
    float3 uColorA;
    float3 uColorB;
    float3 uColorC;
    packed_float3 uBackground;
    float uBackgroundAlpha;
    float uSpread;
    float uEdges;
    float uGranulation;
    float uCauliflower;
    uint uAnimate;
    float uProgress;
};

struct flair_watercolor_bloom_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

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
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float3 pickPigment(thread const int& i, constant FlairUniforms& _225)
{
    int k = spvSMod(i, 3);
    float3 _214;
    if (k == 0)
    {
        _214 = _225.uColorA;
    }
    else
    {
        float3 _233;
        if (k == 1)
        {
            _233 = _225.uColorB;
        }
        else
        {
            _233 = _225.uColorC;
        }
        _214 = _233;
    }
    return _214;
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _225)
{
    float2 p = (fragCoord - (float2(_225.iResolution[0], _225.iResolution[1]) * 0.5)) / float2(_225.iResolution[1u]);
    float px = 1.0 / _225.iResolution[1u];
    float aspect = _225.iResolution[0u] / _225.iResolution[1u];
    float _275;
    if (_225.uAnimate != 0u)
    {
        _275 = fract(_225.iTime / 10.0);
    }
    else
    {
        _275 = _225.uProgress;
    }
    float baseT = _275;
    float2 param = fragCoord / float2(5.0);
    int param_1 = 3;
    float _295 = fbm(param, param_1);
    float tooth = _295;
    float2 param_2 = fragCoord * 0.449999988079071044921875;
    float fibre = vnoise(param_2);
    float gran = (((tooth * 0.699999988079071044921875) + (fibre * 0.300000011920928955078125)) - 0.5) * _225.uGranulation;
    float2 param_3 = (p * 3.2000000476837158203125) + float2(1.7000000476837158203125);
    int param_4 = 3;
    float _324 = fbm(param_3, param_4);
    float warpA = _324 - 0.5;
    float2 param_5 = (p * 6.5) + float2(8.30000019073486328125);
    int param_6 = 3;
    float _335 = fbm(param_5, param_6);
    float warpB = _335 - 0.5;
    float3 tintAcc = float3(1.0);
    float totalCover = 0.0;
    for (int i = 0; i < 5; i++)
    {
        float fi = float(i);
        float age = fract(baseT + (fi * 0.20000000298023223876953125));
        float lifeAlpha = smoothstep(0.0, 0.100000001490116119384765625, age) * (1.0 - smoothstep(0.819999992847442626953125, 1.0, age));
        if (lifeAlpha <= 0.00200000009499490261077880859375)
        {
            continue;
        }
        float2 param_7 = float2((fi * 3.7000000476837158203125) + 1.10000002384185791015625, 9.19999980926513671875);
        float2 h = hash22(param_7);
        float2 centre = float2(((h.x - 0.5) * aspect) * 0.680000007152557373046875, (h.y - 0.5) * 0.62000000476837158203125);
        float2 d = p - centre;
        float radius = (0.100000001490116119384765625 + (0.3400000035762786865234375 * sqrt(age))) * _225.uSpread;
        if (dot(d, d) > ((radius + 0.25) * (radius + 0.25)))
        {
            continue;
        }
        float ang = precise::atan2(d.y, d.x);
        float lobe = (sin((ang * (3.0 + floor(h.x * 4.0))) + (fi * 2.099999904632568359375)) * 0.0350000001490116119384765625) + (cos((ang * 7.0) - (fi * 1.2999999523162841796875)) * 0.017999999225139617919921875);
        float backrun = ((warpA * 0.14000000059604644775390625) + (warpB * 0.070000000298023223876953125)) * (0.4000000059604644775390625 + (0.89999997615814208984375 * _225.uCauliflower));
        float dist = (length(d) - radius) - (((lobe * _225.uCauliflower) + backrun) * _225.uSpread);
        float cover = fast::clamp(0.5 - (dist / (14.0 * px)), 0.0, 1.0) * lifeAlpha;
        if (cover <= 0.001000000047497451305389404296875)
        {
            continue;
        }
        float rimBand = exp(-powr((dist + 0.01200000010430812835693359375) / 0.017999999225139617919921875, 2.0)) * _225.uEdges;
        float wetCore = smoothstep(0.0, (-radius) * 0.64999997615814208984375, dist) * 0.3499999940395355224609375;
        float density = fast::clamp(((0.550000011920928955078125 + (rimBand * 0.85000002384185791015625)) - wetCore) + (gran * 0.85000002384185791015625), 0.1500000059604644775390625, 1.7999999523162841796875) * cover;
        int param_8 = i;
        float3 pig = fast::clamp(pickPigment(param_8, _225), float3(0.02999999932944774627685546875), float3(0.980000019073486328125));
        tintAcc *= mix(float3(1.0), powr(pig, float3(density * 1.14999997615814208984375)), float3(fast::clamp(cover * 0.920000016689300537109375, 0.0, 1.0)));
        totalCover = fast::clamp(totalCover + ((cover * (0.699999988079071044921875 + (0.300000011920928955078125 * rimBand))) * (1.0 - (totalCover * 0.60000002384185791015625))), 0.0, 1.0);
    }
    float3 paper = fast::clamp(float3(_225.uBackground) * (1.0 - (0.0500000007450580596923828125 * (tooth - 0.5))), float3(0.0), float3(1.0));
    float3 onClear = fast::clamp(tintAcc, float3(0.0), float3(1.0));
    float3 onPaper = paper * tintAcc;
    float outA = mix(totalCover, 1.0, _225.uBackgroundAlpha);
    float3 outRgb = mix(onClear, onPaper, float3(_225.uBackgroundAlpha));
    fragColor = float4(outRgb, outA);
}

fragment flair_watercolor_bloom_frag_out flair_watercolor_bloom_frag(constant FlairUniforms& _225 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_watercolor_bloom_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _631;
    if (_225.flair_flipY > 0.5)
    {
        _631 = _225.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _631 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _631);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _225);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

