// flair-metal-hash: 18b97c7f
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
bool soundDemo(constant FlairUniforms& _93)
{
    bool _99 = _93.uDemo != 0u;
    bool _108;
    if (_99)
    {
        _108 = _93.iBeat == 0.0;
    }
    else
    {
        _108 = _99;
    }
    bool _119;
    if (_108)
    {
        _119 = dot(_93.iAudio, _93.iAudio) == 0.0;
    }
    else
    {
        _119 = _108;
    }
    return _119;
}

static inline __attribute__((always_inline))
float demoKick(constant FlairUniforms& _93)
{
    return exp((-mod(_93.iTime, 0.5)) * 7.0);
}

static inline __attribute__((always_inline))
float demoHat(constant FlairUniforms& _93)
{
    return exp((-mod(_93.iTime + 0.25, 0.5)) * 16.0);
}

static inline __attribute__((always_inline))
float4 sound(constant FlairUniforms& _93)
{
    if (!soundDemo(_93))
    {
        return _93.iAudio;
    }
    float k = demoKick(_93);
    float mid = (0.4000000059604644775390625 + (0.119999997317790985107421875 * sin(_93.iTime * 1.7000000476837158203125))) + (0.100000001490116119384765625 * sin(_93.iTime * 3.099999904632568359375));
    return float4((0.449999988079071044921875 + (0.300000011920928955078125 * k)) + (0.100000001490116119384765625 * mid), 0.300000011920928955078125 + (0.64999997615814208984375 * k), mid, (0.25 + (0.4000000059604644775390625 * demoHat(_93))) + (0.07999999821186065673828125 * sin(_93.iTime * 5.30000019073486328125)));
}

static inline __attribute__((always_inline))
float beat(constant FlairUniforms& _93)
{
    float _199;
    if (soundDemo(_93))
    {
        _199 = mod(_93.iTime, 0.5);
    }
    else
    {
        _199 = _93.iBeat;
    }
    return _199;
}

static inline __attribute__((always_inline))
float slopEqHash(thread const float& n)
{
    return fract(sin((n * 127.09999847412109375) + 311.70001220703125) * 43758.546875);
}

static inline __attribute__((always_inline))
float spectrum(thread float& x, constant FlairUniforms& _93)
{
    x = fast::clamp(x, 0.0, 1.0);
    if (soundDemo(_93))
    {
        float tilt = 0.800000011920928955078125 - (0.5 * x);
        float wander = ((0.60000002384185791015625 + (0.25 * sin((_93.iTime * 0.699999988079071044921875) + (x * 5.0)))) + (0.100000001490116119384765625 * sin((x * 23.0) + (_93.iTime * 2.2999999523162841796875)))) + (0.070000000298023223876953125 * sin((x * 47.0) - (_93.iTime * 3.7000000476837158203125)));
        return fast::clamp(((tilt * wander) + ((0.550000011920928955078125 * demoKick(_93)) * exp((-x) * 7.0))) + ((0.3499999940395355224609375 * demoHat(_93)) * smoothstep(0.550000011920928955078125, 0.89999997615814208984375, x)), 0.0, 1.0);
    }
    float f = x * 63.0;
    int i = int(f);
    int j = min((i + 1), 63);
    return mix(_93.iSpectrum[i / 4][spvSMod(i, 4)], _93.iSpectrum[j / 4][spvSMod(j, 4)], f - float(i));
}

static inline __attribute__((always_inline))
float slopSmin(thread const float& a, thread const float& b, thread const float& k)
{
    float kk = fast::max(k, 0.001000000047497451305389404296875);
    float h = fast::clamp(0.5 + ((0.5 * (b - a)) / kk), 0.0, 1.0);
    return mix(b, a, h) - ((kk * h) * (1.0 - h));
}

static inline __attribute__((always_inline))
float slopSmax(thread const float& a, thread const float& b, thread const float& k)
{
    float param = -a;
    float param_1 = -b;
    float param_2 = k;
    return -slopSmin(param, param_1, param_2);
}

static inline __attribute__((always_inline))
float slopCapsuleTaper(thread const float2& p, thread const float2& a, thread const float2& b, thread const float& ra, thread const float& rb)
{
    float2 pa = p - a;
    float2 ba = b - a;
    float h = fast::clamp(dot(pa, ba) / fast::max(dot(ba, ba), 9.9999997473787516355514526367188e-05), 0.0, 1.0);
    return length(pa - (ba * h)) - mix(ra, rb, h);
}

static inline __attribute__((always_inline))
float slopWaveCrest(thread const float2& p, thread const float2& p0, thread const float2& p1, thread const float2& p2, thread const float& r0, thread const float& r2)
{
    float d = 1000000.0;
    float2 prev = p0;
    float prevR = r0;
    for (int i = 1; i <= 4; i++)
    {
        float t = float(i) * 0.25;
        float it = 1.0 - t;
        float2 cur = ((p0 * (it * it)) + (p1 * ((2.0 * it) * t))) + (p2 * (t * t));
        float curR = mix(r0, r2, t);
        float2 param = p;
        float2 param_1 = prev;
        float2 param_2 = cur;
        float param_3 = prevR;
        float param_4 = curR;
        d = fast::min(d, slopCapsuleTaper(param, param_1, param_2, param_3, param_4));
        prev = cur;
        prevR = curR;
    }
    return d;
}

static inline __attribute__((always_inline))
float slopColumnDist(thread const float2& p, thread const float& barW, thread const float& baseY, thread const float& roomH, thread const float& idx, thread const float& n, thread float& surfAtX, thread float& crestVis, thread float2& shinePt, constant FlairUniforms& _93)
{
    float4 s = sound(_93);
    float b = beat(_93);
    float _510;
    if (b >= 0.0)
    {
        _510 = fast::max(0.0, 1.0 - (b * 3.2000000476837158203125));
    }
    else
    {
        _510 = 0.0;
    }
    float kick = _510;
    float param = (idx * 1.37000000476837158203125) + 0.5;
    float h1 = slopEqHash(param);
    float param_1 = (idx * 2.9100000858306884765625) + 3.099999904632568359375;
    float h2 = slopEqHash(param_1);
    float param_2 = (idx * 4.730000019073486328125) + 7.69999980926513671875;
    float h3 = slopEqHash(param_2);
    float param_3 = (idx + 0.5) / n;
    float _548 = spectrum(param_3, _93);
    float raw = fast::clamp(_548 * _93.uGain, 0.0, 1.0);
    float wobble = (0.0199999995529651641845703125 + (0.02500000037252902984619140625 * s.x)) * sin((_93.iTime * 4.400000095367431640625) + (idx * 1.64999997615814208984375));
    float val = fast::clamp(raw + wobble, 0.07999999821186065673828125, 0.89999997615814208984375);
    float halfW = barW * 0.5;
    float colRoom = roomH * 0.60000002384185791015625;
    float barH = fast::max(val * colRoom, fast::max(barW * 0.519999980926513671875, 14.0));
    float barTop = baseY + barH;
    float splashEnergy = fast::clamp(_93.uSplash * ((0.2800000011920928955078125 + (0.7200000286102294921875 * val)) + ((0.449999988079071044921875 * kick) * kick)), 0.0, 2.0);
    float slosh = sin(((_93.iTime * (2.0 + (0.550000011920928955078125 * h1))) + (idx * 2.150000095367431640625)) + (h2 * 2.0));
    float u = fast::clamp(p.x / halfW, -1.0, 1.0);
    float cupAmp = barW * (0.10999999940395355224609375 + (0.189999997615814208984375 * splashEnergy));
    float tiltAmp = (slosh * barW) * (0.12999999523162841796875 + (0.20999999344348907470703125 * splashEnergy));
    float ripAmp = (barW * 0.0419999994337558746337890625) * (0.300000011920928955078125 + (0.699999988079071044921875 * splashEnergy));
    float ripPhase = ((u * 3.599999904632568359375) + (_93.iTime * 5.0)) + (idx * 1.89999997615814208984375);
    surfAtX = ((barTop + (((u * u) - 0.36000001430511474609375) * cupAmp)) + (u * tiltAmp)) + (sin(ripPhase) * ripAmp);
    float dSurfDu = (((2.0 * u) * cupAmp) + tiltAmp) + ((3.599999904632568359375 * cos(ripPhase)) * ripAmp);
    float slope = dSurfDu / fast::max(halfW, 1.0);
    float dTop = (p.y - surfAtX) / sqrt(1.0 + (slope * slope));
    float rBot = fast::min(barW * 0.07999999821186065673828125, 2.5);
    float dSides = abs(p.x) - halfW;
    float dBottom = baseY - p.y;
    float2 wb = float2(dSides + rBot, dBottom + rBot);
    float dWalls = (length(fast::max(wb, float2(0.0))) + fast::min(fast::max(wb.x, wb.y), 0.0)) - rBot;
    float rTop = fast::min(barW * 0.0599999986588954925537109375, 2.0);
    float param_4 = dWalls;
    float param_5 = dTop;
    float param_6 = rTop;
    float d = slopSmax(param_4, param_5, param_6);
    float sideSign = (slosh >= 0.0) ? 1.0 : (-1.0);
    float crestStrength = (smoothstep(0.1599999964237213134765625, 0.680000007152557373046875, abs(slosh)) * smoothstep(0.14000000059604644775390625, 0.4799999892711639404296875, val)) * fast::clamp(_93.uSplash, 0.0, 1.7999999523162841796875);
    crestVis = crestStrength;
    float wallRip = sin(((sideSign * 3.599999904632568359375) + (_93.iTime * 5.0)) + (idx * 1.89999997615814208984375)) * ripAmp;
    float wallSurfY = ((barTop + (0.63999998569488525390625 * cupAmp)) + abs(tiltAmp)) + wallRip;
    float crestH = (fast::min(roomH * 0.2800000011920928955078125, barW * (0.680000007152557373046875 + (0.449999988079071044921875 * h3))) * ((0.550000011920928955078125 + (0.449999988079071044921875 * val)) + ((0.3499999940395355224609375 * kick) * kick))) * crestStrength;
    float2 p0 = float2(sideSign * (halfW - (barW * 0.115000002086162567138671875)), wallSurfY - (barW * 0.119999997317790985107421875));
    float2 p1 = float2(sideSign * (halfW - (barW * 0.115000002086162567138671875)), fast::min(_93.iResolution[1u] - (barW * 0.2800000011920928955078125), wallSurfY + (crestH * 0.7200000286102294921875)));
    float curlIn = (barW * (0.3400000035762786865234375 + (0.23999999463558197021484375 * h2))) * fast::min(crestStrength, 1.25);
    float2 p2 = float2(sideSign * ((halfW - (barW * 0.1500000059604644775390625)) - curlIn), fast::min(_93.iResolution[1u] - (barW * 0.2199999988079071044921875), wallSurfY + crestH));
    if (crestStrength > 0.0199999995529651641845703125)
    {
        float2 param_7 = p;
        float2 param_8 = p0;
        float2 param_9 = p1;
        float2 param_10 = p2;
        float param_11 = barW * 0.125;
        float param_12 = barW * 0.048000000417232513427734375;
        float dCrest = slopWaveCrest(param_7, param_8, param_9, param_10, param_11, param_12);
        dCrest = fast::max(dCrest, dSides);
        float param_13 = d;
        float param_14 = dCrest;
        float param_15 = barW * 0.12999999523162841796875;
        d = slopSmin(param_13, param_14, param_15);
    }
    shinePt = mix(p1, p2, float2(0.4199999868869781494140625));
    if ((_93.uSplash > 0.07999999821186065673828125) && (val > 0.2199999988079071044921875))
    {
        float2 _995;
        float _1075;
        for (int di = 0; di < 2; di++)
        {
            if ((di == 1) && (val < 0.4199999868869781494140625))
            {
                continue;
            }
            float df = float(di);
            float param_16 = ((idx * 5.30000019073486328125) + (df * 13.1000003814697265625)) + 7.30000019073486328125;
            float seed = slopEqHash(param_16);
            float life = fract((((_93.iTime * (0.680000007152557373046875 + (0.2599999904632568359375 * seed))) + seed) + (df * 0.4699999988079071044921875)) + (kick * 0.07999999821186065673828125));
            if (crestStrength > 0.1500000059604644775390625)
            {
                _995 = p2;
            }
            else
            {
                _995 = float2((sideSign * halfW) * 0.64999997615814208984375, wallSurfY);
            }
            float2 dropOrigin = _995;
            float vx = ((-sideSign) * barW) * (0.1599999964237213134765625 + (0.23999999463558197021484375 * seed));
            float v0 = ((roomH * (0.4000000059604644775390625 + (0.180000007152557373046875 * seed))) * fast::clamp(_93.uSplash, 0.25, 1.7999999523162841796875)) * (0.64999997615814208984375 + (0.449999988079071044921875 * val));
            float g = v0 * 2.0499999523162841796875;
            float dy = (v0 * life) - (((0.5 * g) * life) * life);
            float dx = fast::clamp(dropOrigin.x + (vx * life), (-halfW) * 0.7799999713897705078125, halfW * 0.7799999713897705078125);
            float py = fast::min(_93.iResolution[1u] - (barW * 0.1599999964237213134765625), dropOrigin.y + fast::max(0.0, dy));
            if (di == 0)
            {
                _1075 = 0.06800000369548797607421875 + (0.0240000002086162567138671875 * seed);
            }
            else
            {
                _1075 = 0.048000000417232513427734375 + (0.017999999225139617919921875 * seed);
            }
            float baseDropR = _1075;
            float dropR = (((barW * baseDropR) * (1.0 - (0.300000011920928955078125 * life))) * smoothstep(0.0, 0.07999999821186065673828125, life)) * smoothstep(1.0, 0.839999973773956298828125, life);
            if (dropR > 0.800000011920928955078125)
            {
                float param_17 = d;
                float param_18 = length(p - float2(dx, py)) - dropR;
                float param_19 = barW * 0.054999999701976776123046875;
                d = slopSmin(param_17, param_18, param_19);
            }
        }
    }
    return d;
}

static inline __attribute__((always_inline))
float3 slopBarColor(thread const float& idx, constant FlairUniforms& _93)
{
    int c = int(mod(idx, 4.0));
    if (c == 0)
    {
        return _93.uColorMid;
    }
    if (c == 1)
    {
        return _93.uColorLow;
    }
    if (c == 2)
    {
        return _93.uColorHigh;
    }
    return mix(float3(_93.uInk), float3(0.23999999463558197021484375, 0.23999999463558197021484375, 0.2800000011920928955078125), float3(0.37999999523162841796875));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _93)
{
    float n = float(_93.uBars);
    float marginX = fast::max(10.0, _93.iResolution[0u] * 0.039999999105930328369140625);
    float usableW = fast::max(24.0, _93.iResolution[0u] - (marginX * 2.0));
    float cellW = usableW / n;
    float barW = fast::max(6.0, ((cellW * (1.0 - _93.uGap)) - (_93.uInkWidth * 1.35000002384185791015625)) - (_93.uShadowOffset * 0.4000000059604644775390625));
    float baseY = fast::max(5.0, _93.iResolution[1u] * 0.0500000007450580596923828125);
    float roomH = fast::max(24.0, (_93.iResolution[1u] - baseY) - fast::max(6.0, _93.iResolution[1u] * 0.039999999105930328369140625));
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
        float2 param = (fragCoord - float2(_93.uShadowOffset, -_93.uShadowOffset)) - origin;
        float param_1 = barW;
        float param_2 = baseY;
        float param_3 = roomH;
        float param_4 = idx;
        float param_5 = n;
        float _1269 = slopColumnDist(param, param_1, param_2, param_3, param_4, param_5, param_6, param_7, param_8, _93);
        float sSurf = param_6;
        float sCrest = param_7;
        float2 sShine = param_8;
        float dSh = _1269 - _93.uInkWidth;
        float shMask = fast::clamp(0.5 - dSh, 0.0, 1.0);
        col = mix(col, float3(_93.uInk), float3(shMask));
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
        float _1344 = slopColumnDist(param_9, param_10, param_11, param_12, param_13, param_14, param_15, param_16, param_17, _93);
        float surfAtX = param_15;
        float crestVis = param_16;
        float2 shinePt = param_17;
        float d = _1344;
        float inkMask = fast::clamp(0.5 - (d - _93.uInkWidth), 0.0, 1.0);
        float fillMask = fast::clamp(0.5 - d, 0.0, 1.0);
        float param_18 = idx_1;
        float3 fillCol = slopBarColor(param_18, _93);
        float hlX = smoothstep((-barW) * 0.3400000035762786865234375, (-barW) * 0.2899999916553497314453125, p.x) * (1.0 - smoothstep((-barW) * 0.17000000178813934326171875, (-barW) * 0.119999997317790985107421875, p.x));
        float hlY = step(baseY + 3.0, p.y) * step(p.y, surfAtX - (barW * 0.1599999964237213134765625));
        fillCol = mix(fillCol, float3(1.0), float3((hlX * hlY) * 0.64999997615814208984375));
        float dShineDot = length(p - shinePt) - fast::max(1.60000002384185791015625, barW * 0.054999999701976776123046875);
        fillCol = mix(fillCol, float3(1.0), float3((fast::clamp(0.5 - dShineDot, 0.0, 1.0) * smoothstep(0.25, 0.550000011920928955078125, crestVis)) * 0.85000002384185791015625));
        float3 barRgb = mix(float3(_93.uInk), fillCol, float3(fillMask));
        col = mix(col, barRgb, float3(inkMask));
        alpha = fast::max(alpha, inkMask);
    }
    float4 s = sound(_93);
    float pxNorm = fast::clamp((fragCoord.x - marginX) / usableW, 0.0, 1.0);
    float edgeTaper = smoothstep(0.0, 0.0599999986588954925537109375, pxNorm) * smoothstep(1.0, 0.939999997615814208984375, pxNorm);
    float puddleWave = (((baseY * (1.2799999713897705078125 + (0.3499999940395355224609375 * s.y))) * edgeTaper) + ((fast::max(2.0, _93.iResolution[1u] * 0.0240000002086162567138671875) * (0.5 + (0.5 * sin((fragCoord.x * 0.054999999701976776123046875) + (_93.iTime * 3.099999904632568359375))))) * edgeTaper)) + ((fast::max(1.5, _93.iResolution[1u] * 0.01600000075995922088623046875) * sin((fragCoord.x * 0.10999999940395355224609375) - (_93.iTime * 4.400000095367431640625))) * edgeTaper);
    float dPuddle = fragCoord.y - fast::max(2.0, puddleWave);
    float puddleMask = (fast::clamp(0.5 - dPuddle, 0.0, 1.0) * step(marginX - (barW * 0.5), fragCoord.x)) * step(fragCoord.x, (_93.iResolution[0u] - marginX) + (barW * 0.5));
    float3 puddleCol = mix(float3(_93.uInk), float3(0.20000000298023223876953125, 0.20000000298023223876953125, 0.25), float3(0.37999999523162841796875));
    float rimBand = fast::clamp(0.5 - (abs(dPuddle + (_93.uInkWidth * 0.60000002384185791015625)) - (_93.uInkWidth * 0.550000011920928955078125)), 0.0, 1.0);
    puddleCol = mix(puddleCol, float3(_93.uInk), float3(rimBand));
    float pStreak = (step(0.7599999904632568359375, sin((fragCoord.x * 0.0900000035762786865234375) + (_93.iTime * 1.39999997615814208984375))) * step(0.449999988079071044921875 * puddleWave, fragCoord.y)) * step(fragCoord.y, 0.63999998569488525390625 * puddleWave);
    puddleCol = mix(puddleCol, float3(1.0), float3(pStreak * 0.449999988079071044921875));
    col = mix(col, puddleCol, float3(puddleMask));
    alpha = fast::max(alpha, puddleMask);
    fragColor = float4(col, alpha);
}

fragment flair_slop_eq_frag_out flair_slop_eq_frag(constant FlairUniforms& _93 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_slop_eq_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1621;
    if (_93.flair_flipY > 0.5)
    {
        _1621 = _93.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1621 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1621);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _93);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

