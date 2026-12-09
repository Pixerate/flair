// flair-metal-hash: 255c56ca
#pragma clang diagnostic ignored "-Wunused-variable"
#pragma clang diagnostic ignored "-Wunused-const-variable"
#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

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
    uint uAnimate;
    float uProgress;
    float2 uBoxSize;
    float2 uBoxOffset;
    float uRadius;
    float uLineWidth;
    float3 uPrimary;
    float3 uSecondary;
    packed_float3 uAccent;
    float uSweep;
    int uParticles;
    char _m24_pad[12];
    packed_float3 uBackground;
    float uBackgroundAlpha;
};

struct flair_arcane_block_transform_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float boxSd(thread const float2& p, thread const float2& b, thread const float& r)
{
    float2 q = (abs(p) - b) + float2(r);
    return (length(fast::max(q, float2(0.0))) + fast::min(fast::max(q.x, q.y), 0.0)) - r;
}

static inline __attribute__((always_inline))
float4 over(thread const float4& acc, thread const float3& c, thread const float& a)
{
    return float4((acc.xyz * (1.0 - a)) + (c * a), (acc.w * (1.0 - a)) + a);
}

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float2 boxPerimeterPoint(thread const float& s, thread const float2& b)
{
    float perim = 4.0 * (b.x + b.y);
    float d = fract(s) * perim;
    if (d < (2.0 * b.x))
    {
        return float2((-b.x) + d, b.y);
    }
    d -= (2.0 * b.x);
    if (d < (2.0 * b.y))
    {
        return float2(b.x, b.y - d);
    }
    d -= (2.0 * b.y);
    if (d < (2.0 * b.x))
    {
        return float2(b.x - d, -b.y);
    }
    d -= (2.0 * b.x);
    return float2(-b.x, (-b.y) + d);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _219)
{
    float _225;
    if (_219.uAnimate != 0u)
    {
        _225 = smoothstep(0.0, 0.89999997615814208984375, fract(_219.iTime / 2.2000000476837158203125));
    }
    else
    {
        _225 = fast::clamp(_219.uProgress, 0.0, 1.0);
    }
    float prog = _225;
    float2 center = (float2(0.5) + _219.uBoxOffset) * float2(_219.iResolution[0], _219.iResolution[1]);
    float2 p = fragCoord - center;
    float2 b = fast::max((_219.uBoxSize * 0.5) * float2(_219.iResolution[0], _219.iResolution[1]), float2(8.0));
    float rad = fast::min(_219.uRadius, fast::min(b.x, b.y));
    float2 param = p;
    float2 param_1 = b;
    float param_2 = rad;
    float d = boxSd(param, param_1, param_2);
    float inside = smoothstep(1.2000000476837158203125, -1.2000000476837158203125, d);
    float line = smoothstep(_219.uLineWidth, fast::max(0.0, _219.uLineWidth - 1.10000002384185791015625), abs(d));
    float appear = smoothstep(0.180000007152557373046875, 0.4000000059604644775390625, prog);
    float flash = sin(smoothstep(0.23999999463558197021484375, 0.62000000476837158203125, prog) * 3.141590118408203125);
    float borderAlpha = appear * (0.550000011920928955078125 + (0.449999988079071044921875 * flash));
    float4 acc = float4(0.0);
    if ((inside > 0.001000000047497451305389404296875) && (appear > 0.001000000047497451305389404296875))
    {
        float2 localUv = (p / (b * 2.0)) + float2(0.5);
        float sweepT = smoothstep(0.2599999904632568359375, 0.60000002384185791015625, prog);
        float sweepPos = mix(-0.3499999940395355224609375, 1.35000002384185791015625, sweepT);
        float diag = (localUv.x * 0.7799999713897705078125) + ((1.0 - localUv.y) * 0.3499999940395355224609375);
        float wedge = smoothstep(0.2199999988079071044921875, 0.0, diag - sweepPos) * smoothstep(-0.37999999523162841796875, 0.0, diag - sweepPos);
        float sweepEnvelope = sin(sweepT * 3.141590118408203125);
        float fillTint = (appear * (0.119999997317790985107421875 + (0.180000007152557373046875 * flash))) + (((wedge * sweepEnvelope) * 0.449999988079071044921875) * _219.uSweep);
        float leftBar = (smoothstep(1.5, -0.5, p.x - ((-b.x) + 4.5)) * inside) * appear;
        float3 fillCol = mix(_219.uPrimary * 0.449999988079071044921875, (_219.uPrimary * 1.0499999523162841796875) + float3(0.119999997317790985107421875), float3(wedge * sweepEnvelope));
        float4 param_3 = acc;
        float3 param_4 = fillCol;
        float param_5 = fast::clamp(inside * fillTint, 0.0, 1.0);
        acc = over(param_3, param_4, param_5);
        if (leftBar > 0.001000000047497451305389404296875)
        {
            float4 param_6 = acc;
            float3 param_7 = mix(_219.uPrimary, float3(0.87999999523162841796875, 0.959999978542327880859375, 1.0), float3(0.3499999940395355224609375));
            float param_8 = fast::clamp(leftBar * (0.75 + (0.25 * flash)), 0.0, 1.0);
            acc = over(param_6, param_7, param_8);
        }
    }
    if ((abs(d) < 48.0) && (borderAlpha > 0.001000000047497451305389404296875))
    {
        float halo = exp((-abs(d)) / 7.5);
        float4 param_9 = acc;
        float3 param_10 = mix(_219.uPrimary, _219.uSecondary, float3(0.300000011920928955078125));
        float param_11 = fast::clamp((halo * 0.3400000035762786865234375) * borderAlpha, 0.0, 1.0);
        acc = over(param_9, param_10, param_11);
    }
    if ((line > 0.001000000047497451305389404296875) && (appear > 0.001000000047497451305389404296875))
    {
        float angleNorm = fract((precise::atan2(p.y / b.y, p.x / b.x) / 6.28318023681640625) + 0.5);
        float headA = fract(prog * 1.10000002384185791015625);
        float headB = fract(headA + 0.5);
        float beam = fast::max(smoothstep(0.2800000011920928955078125, 0.0, fract(headA - angleNorm)), smoothstep(0.2800000011920928955078125, 0.0, fract(headB - angleNorm))) * appear;
        float3 borderCol = mix(_219.uPrimary * 0.85000002384185791015625, float3(0.920000016689300537109375, 0.9700000286102294921875, 1.0), float3(beam * 0.550000011920928955078125));
        float4 param_12 = acc;
        float3 param_13 = borderCol;
        float param_14 = fast::clamp((line * borderAlpha) + ((beam * line) * 0.4000000059604644775390625), 0.0, 1.0);
        acc = over(param_12, param_13, param_14);
    }
    float burstT = smoothstep(0.319999992847442626953125, 1.0, prog);
    if (((burstT > 0.004999999888241291046142578125) && (d > (-45.0))) && (d < 120.0))
    {
        int nPart = clamp(_219.uParticles, 0, 28);
        float3 _813;
        for (int i = 0; i < 28; i++)
        {
            if (i >= nPart)
            {
                break;
            }
            float fi = float(i);
            float2 param_15 = float2((fi * 3.9100000858306884765625) + 1.2999999523162841796875, (fi * 7.13000011444091796875) + 2.7000000476837158203125);
            float2 r1 = hash22(param_15);
            float2 param_16 = float2((fi * 5.230000019073486328125) + 4.099999904632568359375, (fi * 1.87000000476837158203125) + 6.900000095367431640625);
            float2 r2 = hash22(param_16);
            float delay = r1.x * 0.2599999904632568359375;
            float lt = fast::clamp((burstT - delay) / fast::max(1.0 - delay, 0.00999999977648258209228515625), 0.0, 1.0);
            if (lt <= 0.001000000047497451305389404296875)
            {
                continue;
            }
            float param_17 = r1.y;
            float2 param_18 = b;
            float2 edgePt = boxPerimeterPoint(param_17, param_18);
            float2 outDir = fast::normalize(edgePt + float2(0.001000000047497451305389404296875));
            float push = (10.0 + (44.0 * r2.x)) * (1.0 - ((1.0 - lt) * (1.0 - lt)));
            float2 partPos = (edgePt + (outDir * push)) + float2(((r2.y - 0.5) * 24.0) * lt, ((r1.x - 0.300000011920928955078125) * 16.0) * lt);
            float2 rel = p - partPos;
            bool _718 = abs(rel.x) > 30.0;
            bool _726;
            if (!_718)
            {
                _726 = abs(rel.y) > 30.0;
            }
            else
            {
                _726 = _718;
            }
            if (_726)
            {
                continue;
            }
            float ang = (r2.x * 6.28318023681640625) + (lt * 2.099999904632568359375);
            float ca = cos(ang);
            float sa = sin(ang);
            float2 q = float2((rel.x * ca) + (rel.y * sa), ((-rel.x) * sa) + (rel.y * ca));
            float sz = mix(3.5, 9.5, r2.y) * smoothstep(0.0, 0.14000000059604644775390625, lt);
            float2 param_19 = q;
            float2 param_20 = float2(sz * 0.5);
            float param_21 = sz * 0.2800000011920928955078125;
            float sd = boxSd(param_19, param_20, param_21);
            float pRim = smoothstep(1.5, 0.0, abs(sd));
            float pFill = smoothstep(1.2000000476837158203125, -1.2000000476837158203125, sd) * 0.62000000476837158203125;
            float pGlow = exp((-fast::max(sd, 0.0)) / 4.19999980926513671875) * 0.449999988079071044921875;
            float fade = 1.0 - (smoothstep(0.680000007152557373046875, 1.0, lt) * 0.62000000476837158203125);
            if (r1.x > 0.86000001430511474609375)
            {
                _813 = float3(_219.uAccent);
            }
            else
            {
                _813 = mix(_219.uPrimary, _219.uSecondary, float3(r2.y * 0.550000011920928955078125));
            }
            float3 pCol = _813;
            pCol = mix(pCol, float3(0.939999997615814208984375, 0.980000019073486328125, 1.0), float3((pRim * 0.60000002384185791015625) + (pFill * 0.300000011920928955078125)));
            float4 param_22 = acc;
            float3 param_23 = pCol;
            float param_24 = fast::clamp(((pRim + pFill) + pGlow) * fade, 0.0, 1.0);
            acc = over(param_22, param_23, param_24);
        }
    }
    float bgA = fast::clamp(_219.uBackgroundAlpha, 0.0, 1.0);
    float4 outPremul = float4(acc.xyz + ((float3(_219.uBackground) * bgA) * (1.0 - acc.w)), acc.w + (bgA * (1.0 - acc.w)));
    float3 _892;
    if (outPremul.w > 9.9999997473787516355514526367188e-05)
    {
        _892 = outPremul.xyz / float3(outPremul.w);
    }
    else
    {
        _892 = float3(_219.uBackground);
    }
    float3 outRgb = _892;
    fragColor = float4(fast::clamp(outRgb, float3(0.0), float3(1.0)), fast::clamp(outPremul.w, 0.0, 1.0));
}

fragment flair_arcane_block_transform_frag_out flair_arcane_block_transform_frag(constant FlairUniforms& _219 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_arcane_block_transform_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _928;
    if (_219.flair_flipY > 0.5)
    {
        _928 = _219.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _928 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _928);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _219);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

