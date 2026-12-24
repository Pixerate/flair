// flair-metal-hash: 8b676b4a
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
    float uInkWidth;
    float uShadowOffset;
    float3 uColorLow;
    float3 uColorMid;
    float3 uColorHigh;
    packed_float3 uInk;
    uint uDemo;
};

struct flair_slop_eq_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
bool soundDemo(constant FlairUniforms& _85)
{
    bool _91 = _85.uDemo != 0u;
    bool _100;
    if (_91)
    {
        _100 = _85.iBeat == 0.0;
    }
    else
    {
        _100 = _91;
    }
    bool _111;
    if (_100)
    {
        _111 = dot(_85.iAudio, _85.iAudio) == 0.0;
    }
    else
    {
        _111 = _100;
    }
    return _111;
}

static inline __attribute__((always_inline))
float demoKick(constant FlairUniforms& _85)
{
    return exp((-mod(_85.iTime, 0.5)) * 7.0);
}

static inline __attribute__((always_inline))
float demoHat(constant FlairUniforms& _85)
{
    return exp((-mod(_85.iTime + 0.25, 0.5)) * 16.0);
}

static inline __attribute__((always_inline))
float4 sound(constant FlairUniforms& _85)
{
    if (!soundDemo(_85))
    {
        return _85.iAudio;
    }
    float k = demoKick(_85);
    float mid = (0.4000000059604644775390625 + (0.119999997317790985107421875 * sin(_85.iTime * 1.7000000476837158203125))) + (0.100000001490116119384765625 * sin(_85.iTime * 3.099999904632568359375));
    return float4((0.449999988079071044921875 + (0.300000011920928955078125 * k)) + (0.100000001490116119384765625 * mid), 0.300000011920928955078125 + (0.64999997615814208984375 * k), mid, (0.25 + (0.4000000059604644775390625 * demoHat(_85))) + (0.07999999821186065673828125 * sin(_85.iTime * 5.30000019073486328125)));
}

static inline __attribute__((always_inline))
float beat(constant FlairUniforms& _85)
{
    float _191;
    if (soundDemo(_85))
    {
        _191 = mod(_85.iTime, 0.5);
    }
    else
    {
        _191 = _85.iBeat;
    }
    return _191;
}

static inline __attribute__((always_inline))
float slopEqHash(thread const float& n)
{
    return fract(sin((n * 127.09999847412109375) + 311.70001220703125) * 43758.546875);
}

static inline __attribute__((always_inline))
float spectrum(thread float& x, constant FlairUniforms& _85)
{
    x = fast::clamp(x, 0.0, 1.0);
    if (soundDemo(_85))
    {
        float tilt = 0.800000011920928955078125 - (0.5 * x);
        float wander = ((0.60000002384185791015625 + (0.25 * sin((_85.iTime * 0.699999988079071044921875) + (x * 5.0)))) + (0.100000001490116119384765625 * sin((x * 23.0) + (_85.iTime * 2.2999999523162841796875)))) + (0.070000000298023223876953125 * sin((x * 47.0) - (_85.iTime * 3.7000000476837158203125)));
        return fast::clamp(((tilt * wander) + ((0.550000011920928955078125 * demoKick(_85)) * exp((-x) * 7.0))) + ((0.3499999940395355224609375 * demoHat(_85)) * smoothstep(0.550000011920928955078125, 0.89999997615814208984375, x)), 0.0, 1.0);
    }
    float f = x * 63.0;
    int i = int(f);
    int j = min((i + 1), 63);
    return mix(_85.iSpectrum[i / 4][spvSMod(i, 4)], _85.iSpectrum[j / 4][spvSMod(j, 4)], f - float(i));
}

static inline __attribute__((always_inline))
float slopEqBox(thread const float2& p, thread const float2& hs, thread const float& r)
{
    float2 q = abs(p) - fast::max(hs - float2(r), float2(0.0));
    return (length(fast::max(q, float2(0.0))) + fast::min(fast::max(q.x, q.y), 0.0)) - r;
}

static inline __attribute__((always_inline))
float slopTendril(thread const float2& p, thread const float2& a, thread const float2& b, thread const float& ra, thread const float& rb)
{
    float2 pa = p - a;
    float2 ba = b - a;
    float denom = fast::max(dot(ba, ba), 9.9999997473787516355514526367188e-05);
    float h = fast::clamp(dot(pa, ba) / denom, 0.0, 1.0);
    float pinch = 1.0 - (0.36000001430511474609375 * sin(h * 3.1415927410125732421875));
    float r = mix(ra, rb, h) * pinch;
    return length(pa - (ba * h)) - r;
}

static inline __attribute__((always_inline))
float slopSmin(thread const float& a, thread const float& b, thread const float& k)
{
    float kk = fast::max(k, 0.001000000047497451305389404296875);
    float h = fast::clamp(0.5 + ((0.5 * (b - a)) / kk), 0.0, 1.0);
    return mix(b, a, h) - ((kk * h) * (1.0 - h));
}

static inline __attribute__((always_inline))
float slopColumnDist(thread const float2& p, thread const float& barW, thread const float& baseY, thread const float& roomH, thread const float& idx, thread const float& n, thread float& barH, thread float& val, thread float2& shinePt, constant FlairUniforms& _85)
{
    float4 s = sound(_85);
    float b = beat(_85);
    float _464;
    if (b >= 0.0)
    {
        _464 = fast::max(0.0, 1.0 - (b * 3.2000000476837158203125));
    }
    else
    {
        _464 = 0.0;
    }
    float kick = _464;
    float param = (idx * 1.37000000476837158203125) + 0.5;
    float h1 = slopEqHash(param);
    float param_1 = (idx * 2.9100000858306884765625) + 3.099999904632568359375;
    float h2 = slopEqHash(param_1);
    float param_2 = (idx * 4.730000019073486328125) + 7.69999980926513671875;
    float h3 = slopEqHash(param_2);
    float param_3 = (idx + 0.5) / n;
    float _502 = spectrum(param_3, _85);
    float raw = fast::clamp(_502 * _85.uGain, 0.0, 1.0);
    float wobble = (0.0199999995529651641845703125 + (0.02999999932944774627685546875 * s.x)) * sin((_85.iTime * 4.80000019073486328125) + (idx * 1.64999997615814208984375));
    val = fast::clamp(raw + wobble, 0.07999999821186065673828125, 0.920000016689300537109375);
    float colRoom = roomH * 0.660000026226043701171875;
    barH = fast::max(val * colRoom, fast::max(barW * 0.64999997615814208984375, 16.0));
    float barTop = baseY + barH;
    float r = fast::min(barW * 0.2199999988079071044921875, barH * 0.3499999940395355224609375);
    float2 param_4 = p - float2(0.0, baseY + (barH * 0.5));
    float2 param_5 = float2(barW * 0.5, barH * 0.5);
    float param_6 = r;
    float dCol = slopEqBox(param_4, param_5, param_6);
    float topWave = (0.04500000178813934326171875 * barW) * sin(((p.x * 0.2199999988079071044921875) + (_85.iTime * 4.5)) + (idx * 2.099999904632568359375));
    float d = dCol + (topWave * smoothstep(barTop - (barW * 0.4000000059604644775390625), barTop + (barW * 0.100000001490116119384765625), p.y));
    float splashAmt = _85.uSplash * ((0.37999999523162841796875 + (0.680000007152557373046875 * val)) + ((0.550000011920928955078125 * kick) * kick));
    float spScale = (roomH * 0.189999997615814208984375) * splashAmt;
    float tPhase = (_85.iTime * 2.7999999523162841796875) + (h1 * 6.283185482025146484375);
    float leanC = (((h2 - 0.5) * barW) * 0.85000002384185791015625) + ((0.2199999988079071044921875 * barW) * sin(tPhase));
    float hC = spScale * (1.0499999523162841796875 + (0.449999988079071044921875 * h3));
    float2 cBase = float2(((h1 - 0.5) * barW) * 0.23999999463558197021484375, barTop - (barW * 0.14000000059604644775390625));
    float2 cTip = float2(leanC, fast::min(_85.iResolution[1u] - (barW * 0.3499999940395355224609375), barTop + hC));
    float2 param_7 = p;
    float2 param_8 = cBase;
    float2 param_9 = cTip;
    float param_10 = barW * 0.2599999904632568359375;
    float param_11 = barW * 0.14000000059604644775390625;
    float dC = slopTendril(param_7, param_8, param_9, param_10, param_11);
    float leanL = ((-barW) * (0.4799999892711639404296875 + (0.3499999940395355224609375 * h1))) - ((0.1599999964237213134765625 * barW) * sin((tPhase * 1.2000000476837158203125) + 1.10000002384185791015625));
    float hL = spScale * (0.62000000476837158203125 + (0.37999999523162841796875 * h2));
    float2 lBase = float2((-barW) * 0.2800000011920928955078125, barTop - (barW * 0.119999997317790985107421875));
    float2 lTip = float2(leanL, fast::min(_85.iResolution[1u] - (barW * 0.319999992847442626953125), barTop + hL));
    float2 param_12 = p;
    float2 param_13 = lBase;
    float2 param_14 = lTip;
    float param_15 = barW * 0.20000000298023223876953125;
    float param_16 = barW * 0.104999996721744537353515625;
    float dL = slopTendril(param_12, param_13, param_14, param_15, param_16);
    float leanR = (barW * (0.4600000083446502685546875 + (0.37999999523162841796875 * h3))) + ((0.1599999964237213134765625 * barW) * cos((tPhase * 1.10000002384185791015625) + 0.699999988079071044921875));
    float hR = spScale * (0.560000002384185791015625 + (0.4199999868869781494140625 * h1));
    float2 rBase = float2(barW * 0.2800000011920928955078125, barTop - (barW * 0.119999997317790985107421875));
    float2 rTip = float2(leanR, fast::min(_85.iResolution[1u] - (barW * 0.319999992847442626953125), barTop + hR));
    float2 param_17 = p;
    float2 param_18 = rBase;
    float2 param_19 = rTip;
    float param_20 = barW * 0.189999997615814208984375;
    float param_21 = barW * 0.100000001490116119384765625;
    float dR = slopTendril(param_17, param_18, param_19, param_20, param_21);
    float kUnion = barW * 0.23999999463558197021484375;
    float param_22 = d;
    float param_23 = dC;
    float param_24 = kUnion;
    float dSplash = slopSmin(param_22, param_23, param_24);
    float param_25 = dSplash;
    float param_26 = dL;
    float param_27 = kUnion * 0.85000002384185791015625;
    dSplash = slopSmin(param_25, param_26, param_27);
    float param_28 = dSplash;
    float param_29 = dR;
    float param_30 = kUnion * 0.85000002384185791015625;
    dSplash = slopSmin(param_28, param_29, param_30);
    float param_31 = dSplash;
    float param_32 = length(p - cTip) - (barW * 0.14499999582767486572265625);
    float param_33 = barW * 0.10999999940395355224609375;
    dSplash = slopSmin(param_31, param_32, param_33);
    float param_34 = dSplash;
    float param_35 = length(p - lTip) - (barW * 0.104999996721744537353515625);
    float param_36 = barW * 0.07999999821186065673828125;
    dSplash = slopSmin(param_34, param_35, param_36);
    float param_37 = dSplash;
    float param_38 = length(p - rTip) - (barW * 0.0949999988079071044921875);
    float param_39 = barW * 0.07999999821186065673828125;
    dSplash = slopSmin(param_37, param_38, param_39);
    shinePt = cTip + float2((-barW) * 0.04500000178813934326171875, barW * 0.04500000178813934326171875);
    if (_85.uSplash > 0.0500000007450580596923828125)
    {
        float kDrop = barW * 0.14000000059604644775390625;
        float2 _940;
        float _956;
        float _963;
        for (int di = 0; di < 3; di++)
        {
            float df = float(di);
            float param_40 = (idx * 5.30000019073486328125) + (df * 11.69999980926513671875);
            float seed = slopEqHash(param_40);
            float life = fract(((_85.iTime * (0.7200000286102294921875 + (0.37999999523162841796875 * seed))) + seed) + (kick * 0.119999997317790985107421875));
            if (di == 0)
            {
                _940 = cTip;
            }
            else
            {
                _940 = select(rTip, lTip, bool2(di == 1));
            }
            float2 origin = _940;
            if (di == 1)
            {
                _956 = -1.0;
            }
            else
            {
                if (di == 2)
                {
                    _963 = 1.0;
                }
                else
                {
                    _963 = (h2 - 0.5) * 1.39999997615814208984375;
                }
                _956 = _963;
            }
            float vx = (_956 * barW) * (0.3499999940395355224609375 + (0.550000011920928955078125 * seed));
            float v0 = ((roomH * (0.2800000011920928955078125 + (0.2199999988079071044921875 * seed))) * fast::clamp(_85.uSplash, 0.20000000298023223876953125, 2.0)) * (0.64999997615814208984375 + (0.5 * val));
            float g = v0 * 2.150000095367431640625;
            float dy = (v0 * life) - (((0.5 * g) * life) * life);
            float2 dropPos = float2(origin.x + (vx * life), fast::min(_85.iResolution[1u] - (barW * 0.180000007152557373046875), origin.y + fast::max((-barW) * 0.20000000298023223876953125, dy)));
            float dropR = (((barW * (0.06800000369548797607421875 + (0.048000000417232513427734375 * seed))) * (1.0 - (0.449999988079071044921875 * life))) * smoothstep(0.0, 0.100000001490116119384765625, life)) * smoothstep(1.0, 0.87999999523162841796875, life);
            if (dropR > 0.800000011920928955078125)
            {
                float param_41 = dSplash;
                float param_42 = length(p - dropPos) - dropR;
                float param_43 = kDrop;
                dSplash = slopSmin(param_41, param_42, param_43);
            }
        }
    }
    return dSplash;
}

static inline __attribute__((always_inline))
float3 slopBarColor(thread const float& idx, constant FlairUniforms& _85)
{
    int c = int(mod(idx, 4.0));
    if (c == 0)
    {
        return _85.uColorMid;
    }
    if (c == 1)
    {
        return _85.uColorLow;
    }
    if (c == 2)
    {
        return _85.uColorHigh;
    }
    return mix(float3(_85.uInk), float3(0.23999999463558197021484375, 0.23999999463558197021484375, 0.2800000011920928955078125), float3(0.37999999523162841796875));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _85)
{
    float n = float(_85.uBars);
    float marginX = fast::max(10.0, _85.iResolution[0u] * 0.039999999105930328369140625);
    float usableW = fast::max(24.0, _85.iResolution[0u] - (marginX * 2.0));
    float cellW = usableW / n;
    float barW = fast::max(6.0, ((cellW * (1.0 - _85.uGap)) - (_85.uInkWidth * 1.35000002384185791015625)) - (_85.uShadowOffset * 0.4000000059604644775390625));
    float baseY = fast::max(7.0, _85.iResolution[1u] * 0.064999997615814208984375);
    float roomH = fast::max(24.0, (_85.iResolution[1u] - baseY) - fast::max(6.0, _85.iResolution[1u] * 0.039999999105930328369140625));
    float xNorm = (fragCoord.x - marginX) / usableW;
    float centerIdx = fast::clamp(floor(xNorm * n), 0.0, n - 1.0);
    float3 col = float3(0.0);
    float alpha = 0.0;
    float param_6;
    float param_7;
    float2 param_8;
    for (int o = -1; o <= 1; o++)
    {
        float idx = centerIdx + float(o);
        if ((idx < 0.0) || (idx >= n))
        {
            continue;
        }
        float2 origin = float2(marginX + ((idx + 0.5) * cellW), 0.0);
        float2 param = (fragCoord - float2(_85.uShadowOffset, -_85.uShadowOffset)) - origin;
        float param_1 = barW;
        float param_2 = baseY;
        float param_3 = roomH;
        float param_4 = idx;
        float param_5 = n;
        float _1212 = slopColumnDist(param, param_1, param_2, param_3, param_4, param_5, param_6, param_7, param_8, _85);
        float sBarH = param_6;
        float sVal = param_7;
        float2 sShine = param_8;
        float dSh = _1212 - _85.uInkWidth;
        float shMask = fast::clamp(0.5 - dSh, 0.0, 1.0);
        col = mix(col, float3(_85.uInk), float3(shMask));
        alpha = fast::max(alpha, shMask);
    }
    float param_15;
    float param_16;
    float2 param_17;
    for (int o_1 = -1; o_1 <= 1; o_1++)
    {
        float idx_1 = centerIdx + float(o_1);
        if ((idx_1 < 0.0) || (idx_1 >= n))
        {
            continue;
        }
        float2 origin_1 = float2(marginX + ((idx_1 + 0.5) * cellW), 0.0);
        float2 p = fragCoord - origin_1;
        float2 param_9 = p;
        float param_10 = barW;
        float param_11 = baseY;
        float param_12 = roomH;
        float param_13 = idx_1;
        float param_14 = n;
        float _1287 = slopColumnDist(param_9, param_10, param_11, param_12, param_13, param_14, param_15, param_16, param_17, _85);
        float barH = param_15;
        float val = param_16;
        float2 shinePt = param_17;
        float d = _1287;
        float inkMask = fast::clamp(0.5 - (d - _85.uInkWidth), 0.0, 1.0);
        float fillMask = fast::clamp(0.5 - d, 0.0, 1.0);
        float param_18 = idx_1;
        float3 fillCol = slopBarColor(param_18, _85);
        float hlX = smoothstep((-barW) * 0.3400000035762786865234375, (-barW) * 0.2899999916553497314453125, p.x) * (1.0 - smoothstep((-barW) * 0.17000000178813934326171875, (-barW) * 0.119999997317790985107421875, p.x));
        float hlY = step(baseY + 4.0, p.y) * step(p.y, (baseY + barH) - (barW * 0.180000007152557373046875));
        fillCol = mix(fillCol, float3(1.0), float3((hlX * hlY) * 0.64999997615814208984375));
        float dShineDot = length(p - shinePt) - fast::max(1.60000002384185791015625, barW * 0.054999999701976776123046875);
        fillCol = mix(fillCol, float3(1.0), float3(fast::clamp(0.5 - dShineDot, 0.0, 1.0) * 0.85000002384185791015625));
        float3 barRgb = mix(float3(_85.uInk), fillCol, float3(fillMask));
        col = mix(col, barRgb, float3(inkMask));
        alpha = fast::max(alpha, inkMask);
    }
    float4 s = sound(_85);
    float pxNorm = fast::clamp((fragCoord.x - marginX) / usableW, 0.0, 1.0);
    float edgeTaper = smoothstep(0.0, 0.0599999986588954925537109375, pxNorm) * smoothstep(1.0, 0.939999997615814208984375, pxNorm);
    float puddleWave = (((baseY * (1.2799999713897705078125 + (0.3499999940395355224609375 * s.y))) * edgeTaper) + ((fast::max(2.0, _85.iResolution[1u] * 0.0240000002086162567138671875) * (0.5 + (0.5 * sin((fragCoord.x * 0.054999999701976776123046875) + (_85.iTime * 3.099999904632568359375))))) * edgeTaper)) + ((fast::max(1.5, _85.iResolution[1u] * 0.01600000075995922088623046875) * sin((fragCoord.x * 0.10999999940395355224609375) - (_85.iTime * 4.400000095367431640625))) * edgeTaper);
    float dPuddle = fragCoord.y - fast::max(2.0, puddleWave);
    float puddleMask = (fast::clamp(0.5 - dPuddle, 0.0, 1.0) * step(marginX - (barW * 0.5), fragCoord.x)) * step(fragCoord.x, (_85.iResolution[0u] - marginX) + (barW * 0.5));
    float3 puddleCol = mix(float3(_85.uInk), float3(0.20000000298023223876953125, 0.20000000298023223876953125, 0.25), float3(0.37999999523162841796875));
    float rimBand = fast::clamp(0.5 - (abs(dPuddle + (_85.uInkWidth * 0.60000002384185791015625)) - (_85.uInkWidth * 0.550000011920928955078125)), 0.0, 1.0);
    puddleCol = mix(puddleCol, float3(_85.uInk), float3(rimBand));
    float pStreak = (step(0.7599999904632568359375, sin((fragCoord.x * 0.0900000035762786865234375) + (_85.iTime * 1.39999997615814208984375))) * step(0.449999988079071044921875 * puddleWave, fragCoord.y)) * step(fragCoord.y, 0.63999998569488525390625 * puddleWave);
    puddleCol = mix(puddleCol, float3(1.0), float3(pStreak * 0.449999988079071044921875));
    col = mix(col, puddleCol, float3(puddleMask));
    alpha = fast::max(alpha, puddleMask);
    fragColor = float4(col, alpha);
}

fragment flair_slop_eq_frag_out flair_slop_eq_frag(constant FlairUniforms& _85 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_slop_eq_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1565;
    if (_85.flair_flipY > 0.5)
    {
        _1565 = _85.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1565 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1565);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _85);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

