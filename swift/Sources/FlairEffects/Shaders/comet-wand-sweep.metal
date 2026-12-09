// flair-metal-hash: 49bd46f8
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
    float uY;
    float uArch;
    float uTilt;
    float uThickness;
    float uTail;
    float3 uCoreColor;
    float3 uCyanColor;
    packed_float3 uVioletColor;
    int uSparkles;
    float uGlow;
    char _m25_pad[12];
    packed_float3 uBackground;
    float uBackgroundAlpha;
};

struct flair_comet_wand_sweep_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float waveY(thread const float& x, constant FlairUniforms& _132)
{
    return (_132.uY + ((x - 0.5) * _132.uTilt)) + (sin((x * 4.80000019073486328125) - 0.550000011920928955078125) * _132.uArch);
}

static inline __attribute__((always_inline))
float4 over(thread const float4& acc, thread const float3& c, thread const float& a)
{
    float ca = fast::clamp(a, 0.0, 1.0);
    return float4((acc.xyz * (1.0 - ca)) + (c * ca), (acc.w * (1.0 - ca)) + ca);
}

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float roundBoxSd(thread const float2& p, thread const float2& b, thread const float& r)
{
    float2 q = (abs(p) - b) + float2(r);
    return (length(fast::max(q, float2(0.0))) + fast::min(fast::max(q.x, q.y), 0.0)) - r;
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _132)
{
    float2 uv = fragCoord / float2(_132.iResolution[0], _132.iResolution[1]);
    float aspect = _132.iResolution[0u] / fast::max(_132.iResolution[1u], 1.0);
    float2 pAspect = float2(uv.x * aspect, uv.y);
    float _188;
    if (_132.uAnimate != 0u)
    {
        _188 = smoothstep(0.0, 0.920000016689300537109375, fract(_132.iTime / 1.39999997615814208984375));
    }
    else
    {
        _188 = fast::clamp(_132.uProgress, 0.0, 1.0);
    }
    float prog = _188;
    float headX = mix(0.1599999964237213134765625, 1.519999980926513671875, prog);
    float tailX = headX - _132.uTail;
    float4 acc = float4(0.0);
    float loX = fast::min(tailX, headX);
    float hiX = fast::max(tailX, headX);
    float spanX = fast::max(headX - tailX, 9.9999997473787516355514526367188e-05);
    float haloReach = fast::max(_132.uThickness * 26.0, 0.054999999701976776123046875);
    float xc = fast::clamp(uv.x, loX, hiX);
    float baseBandY = _132.uY + ((xc - 0.5) * _132.uTilt);
    float localYSpan = ((abs(_132.uArch) * 1.4500000476837158203125) + haloReach) + (abs(uv.x - xc) * abs(_132.uTilt));
    bool _280 = pAspect.x >= ((loX * aspect) - haloReach);
    bool _291;
    if (_280)
    {
        _291 = pAspect.x <= ((hiX * aspect) + haloReach);
    }
    else
    {
        _291 = _280;
    }
    bool _301;
    if (_291)
    {
        _301 = abs(uv.y - baseBandY) <= localYSpan;
    }
    else
    {
        _301 = _291;
    }
    if (_301)
    {
        float param = xc;
        float y1c = waveY(param, _132);
        float dy1 = _132.uTilt + ((4.80000019073486328125 * cos((xc * 4.80000019073486328125) - 0.550000011920928955078125)) * _132.uArch);
        float2 t1 = float2(aspect, dy1);
        float2 diff1 = pAspect - float2(xc * aspect, y1c);
        float x1 = fast::clamp(xc + (dot(diff1, t1) / dot(t1, t1)), loX, hiX);
        float param_1 = x1;
        float2 diff1p = pAspect - float2(x1 * aspect, waveY(param_1, _132));
        float d1cSq = dot(diff1, diff1);
        float d1pSq = dot(diff1p, diff1p);
        float minD1 = sqrt(fast::min(d1cSq, d1pSq));
        float bestS1 = fast::clamp((((d1pSq < d1cSq) ? x1 : xc) - tailX) / spanX, 0.0, 1.0);
        float phase2c = (xc * 8.5) + (prog * 2.5);
        float y2c = y1c + (sin(phase2c) * (_132.uArch * 0.36000001430511474609375));
        float dy2 = dy1 + ((8.5 * cos(phase2c)) * (_132.uArch * 0.36000001430511474609375));
        float2 t2 = float2(aspect, dy2);
        float2 diff2 = pAspect - float2(xc * aspect, y2c);
        float x2 = fast::clamp(xc + (dot(diff2, t2) / dot(t2, t2)), loX, hiX);
        float param_2 = x2;
        float y2p = waveY(param_2, _132) + (sin((x2 * 8.5) + (prog * 2.5)) * (_132.uArch * 0.36000001430511474609375));
        float2 diff2p = pAspect - float2(x2 * aspect, y2p);
        float d2cSq = dot(diff2, diff2);
        float d2pSq = dot(diff2p, diff2p);
        float minD2 = sqrt(fast::min(d2cSq, d2pSq));
        float bestS2 = fast::clamp((((d2pSq < d2cSq) ? x2 : xc) - tailX) / spanX, 0.0, 1.0);
        float taper1 = smoothstep(0.0, 0.4199999868869781494140625, bestS1) * smoothstep(1.0, 0.89999997615814208984375, bestS1 * 0.920000016689300537109375);
        float w1 = _132.uThickness * (0.2800000011920928955078125 + (1.0499999523162841796875 * taper1));
        float core1 = exp(-powr(minD1 / fast::max(w1 * 0.64999997615814208984375, 0.00200000009499490261077880859375), 2.0));
        float halo1 = (exp((-minD1) / fast::max(w1 * 3.7999999523162841796875, 0.00999999977648258209228515625)) * 0.819999992847442626953125) * taper1;
        float taper2 = smoothstep(0.07999999821186065673828125, 0.519999980926513671875, bestS2) * smoothstep(1.0, 0.87999999523162841796875, bestS2 * 0.939999997615814208984375);
        float w2 = (_132.uThickness * 0.7200000286102294921875) * (0.2800000011920928955078125 + (0.949999988079071044921875 * taper2));
        float core2 = exp(-powr(minD2 / fast::max(w2 * 0.62000000476837158203125, 0.00200000009499490261077880859375), 2.0));
        float halo2 = (exp((-minD2) / fast::max(w2 * 3.400000095367431640625, 0.00999999977648258209228515625)) * 0.7200000286102294921875) * taper2;
        float param_3 = headX;
        float2 headPos = float2(headX * aspect, waveY(param_3, _132));
        float dHead = length(pAspect - headPos);
        float headFlash = exp((-dHead) / (_132.uThickness * 3.7999999523162841796875)) * smoothstep(1.2999999523162841796875, 0.949999988079071044921875, headX);
        float4 param_4 = acc;
        float3 param_5 = float3(_132.uVioletColor);
        float param_6 = fast::clamp((halo1 * 0.7799999713897705078125) * _132.uGlow, 0.0, 1.0);
        acc = over(param_4, param_5, param_6);
        float4 param_7 = acc;
        float3 param_8 = mix(_132.uCoreColor, float3(1.0, 0.939999997615814208984375, 0.9900000095367431640625), float3(core1 * 0.839999973773956298828125));
        float param_9 = fast::clamp((core1 * taper1) * 1.25, 0.0, 1.0);
        acc = over(param_7, param_8, param_9);
        float4 param_10 = acc;
        float3 param_11 = _132.uCyanColor;
        float param_12 = fast::clamp((halo2 * 0.7599999904632568359375) * _132.uGlow, 0.0, 1.0);
        acc = over(param_10, param_11, param_12);
        float4 param_13 = acc;
        float3 param_14 = mix(_132.uCyanColor, float3(0.920000016689300537109375, 0.9900000095367431640625, 1.0), float3(core2 * 0.819999992847442626953125));
        float param_15 = fast::clamp((core2 * taper2) * 1.14999997615814208984375, 0.0, 1.0);
        acc = over(param_13, param_14, param_15);
        float4 param_16 = acc;
        float3 param_17 = mix(_132.uCyanColor, float3(1.0), float3(0.7200000286102294921875));
        float param_18 = headFlash * 0.87999999523162841796875;
        acc = over(param_16, param_17, param_18);
    }
    int nSpark = clamp(_132.uSparkles, 0, 28);
    float px = 1.0 / _132.iResolution[1u];
    float sparkBandY = _132.uY + ((fast::clamp(uv.x, 0.0, 1.0) - 0.5) * _132.uTilt);
    bool _703 = (nSpark > 0) && (headX > 0.0500000007450580596923828125);
    bool _714;
    if (_703)
    {
        _714 = uv.x <= fast::min(headX + 0.2199999988079071044921875, 1.17999994754791259765625);
    }
    else
    {
        _714 = _703;
    }
    bool _728;
    if (_714)
    {
        _728 = abs(uv.y - sparkBandY) <= (abs(_132.uArch) + 0.4799999892711639404296875);
    }
    else
    {
        _728 = _714;
    }
    if (_728)
    {
        float maxReach = 0.18240000307559967041015625 + (px * 4.0);
        float3 _977;
        for (int i = 0; i < 28; i++)
        {
            if (i >= nSpark)
            {
                break;
            }
            float fi = float(i);
            float2 param_19 = float2((fi * 4.1700000762939453125) + 2.099999904632568359375, (fi * 7.8299999237060546875) + 1.39999997615814208984375);
            float2 r1 = hash22(param_19);
            float sx = mix(0.0500000007450580596923828125, 0.959999978542327880859375, r1.x);
            float trigger = smoothstep(sx, sx + 0.1599999964237213134765625, headX);
            if (trigger <= 0.004999999888241291046142578125)
            {
                continue;
            }
            float spX = sx + ((r1.y - 0.5) * 0.0900000035762786865234375);
            float relX = (uv.x - spX) * aspect;
            if (abs(relX) > maxReach)
            {
                continue;
            }
            float2 param_20 = float2((fi * 3.36999988555908203125) + 5.19999980926513671875, (fi * 9.10999965667724609375) + 0.699999988079071044921875);
            float2 r2 = hash22(param_20);
            float sz = mix(0.014999999664723873138427734375, 0.0379999987781047821044921875, r2.y);
            float spReach = (sz * 4.80000019073486328125) + (px * 4.0);
            if (abs(relX) > spReach)
            {
                continue;
            }
            float age = fast::max(0.0, headX - sx);
            float param_21 = sx;
            float spY = (waveY(param_21, _132) + ((r2.x - 0.5) * 0.37999999523162841796875)) + ((age * (r2.x - 0.449999988079071044921875)) * 0.1599999964237213134765625);
            float relY = uv.y - spY;
            if (abs(relY) > spReach)
            {
                continue;
            }
            float fade = trigger * exp((-age) * 1.14999997615814208984375);
            float2 rel = float2(relX, relY);
            float ang = (r2.y * 6.28318023681640625) + (age * 2.2000000476837158203125);
            float ca = cos(ang);
            float sa = sin(ang);
            float2 q = float2((rel.x * ca) + (rel.y * sa), ((-rel.x) * sa) + (rel.y * ca));
            float2 param_22 = q;
            float2 param_23 = float2(sz * 0.5);
            float param_24 = sz * 0.2800000011920928955078125;
            float sd = roundBoxSd(param_22, param_23, param_24);
            float sRim = smoothstep((sz * 0.2199999988079071044921875) + (px * 1.5), 0.0, abs(sd));
            float sFill = smoothstep(px * 1.7999999523162841796875, (-px) * 1.7999999523162841796875, sd) * 0.550000011920928955078125;
            float sGlow = exp((-fast::max(sd, 0.0)) / (sz * 0.699999988079071044921875)) * 0.64999997615814208984375;
            float twinkle = 0.64999997615814208984375 + (0.3499999940395355224609375 * sin((age * 14.0) + (fi * 2.2999999523162841796875)));
            if (r1.y > 0.4199999868869781494140625)
            {
                _977 = mix(_132.uCoreColor, float3(_132.uVioletColor), float3(r2.x));
            }
            else
            {
                _977 = _132.uCyanColor;
            }
            float3 spCol = _977;
            spCol = mix(spCol, float3(0.959999978542327880859375, 0.980000019073486328125, 1.0), float3((sRim * 0.64999997615814208984375) + (sFill * 0.300000011920928955078125)));
            float4 param_25 = acc;
            float3 param_26 = spCol;
            float param_27 = fast::clamp((((sRim + sFill) + sGlow) * fade) * twinkle, 0.0, 1.0);
            acc = over(param_25, param_26, param_27);
        }
    }
    float bgA = fast::clamp(_132.uBackgroundAlpha, 0.0, 1.0);
    float4 outPremul = float4(acc.xyz + ((float3(_132.uBackground) * bgA) * (1.0 - acc.w)), acc.w + (bgA * (1.0 - acc.w)));
    float3 _1055;
    if (outPremul.w > 9.9999997473787516355514526367188e-05)
    {
        _1055 = outPremul.xyz / float3(outPremul.w);
    }
    else
    {
        _1055 = float3(_132.uBackground);
    }
    float3 outRgb = _1055;
    fragColor = float4(fast::clamp(outRgb, float3(0.0), float3(1.0)), fast::clamp(outPremul.w, 0.0, 1.0));
}

fragment flair_comet_wand_sweep_frag_out flair_comet_wand_sweep_frag(constant FlairUniforms& _132 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_comet_wand_sweep_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1091;
    if (_132.flair_flipY > 0.5)
    {
        _1091 = _132.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1091 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1091);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _132);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

