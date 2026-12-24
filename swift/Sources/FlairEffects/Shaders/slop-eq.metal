// flair-metal-hash: 028b0dea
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
bool soundDemo(constant FlairUniforms& _65)
{
    bool _71 = _65.uDemo != 0u;
    bool _80;
    if (_71)
    {
        _80 = _65.iBeat == 0.0;
    }
    else
    {
        _80 = _71;
    }
    bool _91;
    if (_80)
    {
        _91 = dot(_65.iAudio, _65.iAudio) == 0.0;
    }
    else
    {
        _91 = _80;
    }
    return _91;
}

static inline __attribute__((always_inline))
float demoKick(constant FlairUniforms& _65)
{
    return exp((-mod(_65.iTime, 0.5)) * 7.0);
}

static inline __attribute__((always_inline))
float demoHat(constant FlairUniforms& _65)
{
    return exp((-mod(_65.iTime + 0.25, 0.5)) * 16.0);
}

static inline __attribute__((always_inline))
float4 sound(constant FlairUniforms& _65)
{
    if (!soundDemo(_65))
    {
        return _65.iAudio;
    }
    float k = demoKick(_65);
    float mid = (0.4000000059604644775390625 + (0.119999997317790985107421875 * sin(_65.iTime * 1.7000000476837158203125))) + (0.100000001490116119384765625 * sin(_65.iTime * 3.099999904632568359375));
    return float4((0.449999988079071044921875 + (0.300000011920928955078125 * k)) + (0.100000001490116119384765625 * mid), 0.300000011920928955078125 + (0.64999997615814208984375 * k), mid, (0.25 + (0.4000000059604644775390625 * demoHat(_65))) + (0.07999999821186065673828125 * sin(_65.iTime * 5.30000019073486328125)));
}

static inline __attribute__((always_inline))
float spectrum(thread float& x, constant FlairUniforms& _65)
{
    x = fast::clamp(x, 0.0, 1.0);
    if (soundDemo(_65))
    {
        float tilt = 0.800000011920928955078125 - (0.5 * x);
        float wander = ((0.60000002384185791015625 + (0.25 * sin((_65.iTime * 0.699999988079071044921875) + (x * 5.0)))) + (0.100000001490116119384765625 * sin((x * 23.0) + (_65.iTime * 2.2999999523162841796875)))) + (0.070000000298023223876953125 * sin((x * 47.0) - (_65.iTime * 3.7000000476837158203125)));
        return fast::clamp(((tilt * wander) + ((0.550000011920928955078125 * demoKick(_65)) * exp((-x) * 7.0))) + ((0.3499999940395355224609375 * demoHat(_65)) * smoothstep(0.550000011920928955078125, 0.89999997615814208984375, x)), 0.0, 1.0);
    }
    float f = x * 63.0;
    int i = int(f);
    int j = min((i + 1), 63);
    return mix(_65.iSpectrum[i / 4][spvSMod(i, 4)], _65.iSpectrum[j / 4][spvSMod(j, 4)], f - float(i));
}

static inline __attribute__((always_inline))
float slopEqBox(thread const float2& p, thread const float2& hs, thread const float& r)
{
    float2 q = abs(p) - fast::max(hs - float2(r), float2(0.0));
    return (length(fast::max(q, float2(0.0))) + fast::min(fast::max(q.x, q.y), 0.0)) - r;
}

static inline __attribute__((always_inline))
float beat(constant FlairUniforms& _65)
{
    float _171;
    if (soundDemo(_65))
    {
        _171 = mod(_65.iTime, 0.5);
    }
    else
    {
        _171 = _65.iBeat;
    }
    return _171;
}

static inline __attribute__((always_inline))
float2 slopEqBar(thread const float2& p, thread const float& cellW, thread const float& barW, thread const float& baseY, thread const float& roomH, thread const float& cellIdx, thread const float& n, thread float& barH, thread float& capY, thread float& val, constant FlairUniforms& _65)
{
    float4 s = sound(_65);
    float param = (cellIdx + 0.5) / n;
    float _319 = spectrum(param, _65);
    float raw = fast::clamp(_319 * _65.uGain, 0.0, 1.0);
    float wobble = (0.017999999225139617919921875 + (0.0320000015199184417724609375 * s.x)) * sin((_65.iTime * 5.19999980926513671875) + (cellIdx * 1.4700000286102294921875));
    val = fast::clamp(raw + wobble, 0.0599999986588954925537109375, 0.959999978542327880859375);
    barH = fast::max(val * roomH, fast::max(barW * 0.449999988079071044921875, 10.0));
    float r = fast::min(barW * 0.3400000035762786865234375, barH * 0.4799999892711639404296875);
    float2 bodyC = float2(0.0, baseY + (barH * 0.5));
    float2 param_1 = p - bodyC;
    float2 param_2 = float2(barW * 0.5, barH * 0.5);
    float param_3 = r;
    float dBody = slopEqBox(param_1, param_2, param_3);
    float b = beat(_65);
    float _389;
    if (b >= 0.0)
    {
        _389 = fast::max(0.0, 1.0 - (b * 3.400000095367431640625));
    }
    else
    {
        _389 = 0.0;
    }
    float kick = _389;
    float capLift = fast::max(6.0, roomH * (0.04500000178813934326171875 + (((0.12999999523162841796875 * val) * kick) * kick)));
    float capH = fast::max(5.0, fast::min(barW * 0.23999999463558197021484375, 11.0));
    capY = fast::min(((_65.iResolution[1u] - capH) - _65.uInkWidth) - 2.0, (baseY + barH) + capLift);
    float2 capC = float2(0.0, capY);
    float2 param_4 = p - capC;
    float2 param_5 = float2(barW * 0.4799999892711639404296875, capH * 0.5);
    float param_6 = capH * 0.449999988079071044921875;
    float dCap = slopEqBox(param_4, param_5, param_6);
    return float2(dBody, dCap);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _65)
{
    float n = float(_65.uBars);
    float marginX = fast::max(8.0, _65.iResolution[0u] * 0.039999999105930328369140625);
    float usableW = fast::max(16.0, _65.iResolution[0u] - (marginX * 2.0));
    float cellW = usableW / n;
    float barW = fast::max(4.0, ((cellW * (1.0 - _65.uGap)) - (_65.uInkWidth * 1.7999999523162841796875)) - (_65.uShadowOffset * 0.60000002384185791015625));
    float baseY = fast::max((_65.uShadowOffset + _65.uInkWidth) + 3.0, _65.iResolution[1u] * 0.07999999821186065673828125);
    float roomH = fast::max(12.0, (_65.iResolution[1u] - baseY) - fast::max(10.0, _65.iResolution[1u] * 0.1599999964237213134765625));
    float xNorm = (fragCoord.x - marginX) / usableW;
    float cellIdx = fast::clamp(floor(xNorm * n), 0.0, n - 1.0);
    float2 cellOrigin = float2(marginX + ((cellIdx + 0.5) * cellW), 0.0);
    float2 p = fragCoord - cellOrigin;
    float3 col = float3(0.0);
    float alpha = 0.0;
    if ((xNorm >= (-0.0500000007450580596923828125)) && (xNorm <= 1.0499999523162841796875))
    {
        float2 param = p;
        float param_1 = cellW;
        float param_2 = barW;
        float param_3 = baseY;
        float param_4 = roomH;
        float param_5 = cellIdx;
        float param_6 = n;
        float param_7;
        float param_8;
        float param_9;
        float2 _589 = slopEqBar(param, param_1, param_2, param_3, param_4, param_5, param_6, param_7, param_8, param_9, _65);
        float barH = param_7;
        float capY = param_8;
        float val = param_9;
        float2 d = _589;
        float shCellIdx = fast::clamp(floor((((fragCoord.x - _65.uShadowOffset) - marginX) / usableW) * n), 0.0, n - 1.0);
        float2 shOrigin = float2(marginX + ((shCellIdx + 0.5) * cellW), 0.0);
        float2 param_10 = (fragCoord - float2(_65.uShadowOffset, -_65.uShadowOffset)) - shOrigin;
        float param_11 = cellW;
        float param_12 = barW;
        float param_13 = baseY;
        float param_14 = roomH;
        float param_15 = shCellIdx;
        float param_16 = n;
        float param_17;
        float param_18;
        float param_19;
        float2 _647 = slopEqBar(param_10, param_11, param_12, param_13, param_14, param_15, param_16, param_17, param_18, param_19, _65);
        float shBarH = param_17;
        float shCapY = param_18;
        float shVal = param_19;
        float2 dSh = _647;
        float shEdge = fast::min(dSh.x, dSh.y) - _65.uInkWidth;
        float shMask = fast::clamp(0.5 - shEdge, 0.0, 1.0);
        col = mix(col, float3(_65.uInk), float3(shMask));
        alpha = fast::max(alpha, shMask);
        float inkMask = fast::clamp(0.5 - (d.x - _65.uInkWidth), 0.0, 1.0);
        float fillMask = fast::clamp(0.5 - d.x, 0.0, 1.0);
        float hNorm = fast::clamp((p.y - baseY) / fast::max(roomH, 1.0), 0.0, 1.0);
        float3 _701;
        if (hNorm < 0.36000001430511474609375)
        {
            _701 = _65.uColorLow;
        }
        else
        {
            float3 _711;
            if (hNorm < 0.680000007152557373046875)
            {
                _711 = _65.uColorMid;
            }
            else
            {
                _711 = _65.uColorHigh;
            }
            _701 = _711;
        }
        float3 tubeFill = _701;
        float band1 = abs(hNorm - 0.36000001430511474609375) * roomH;
        float band2 = abs(hNorm - 0.680000007152557373046875) * roomH;
        float divider = fast::clamp(1.0 - (fast::min(band1, band2) - (_65.uInkWidth * 0.449999988079071044921875)), 0.0, 1.0);
        tubeFill = mix(tubeFill, float3(_65.uInk), float3(divider * 0.89999997615814208984375));
        float hl = smoothstep((-barW) * 0.319999992847442626953125, (-barW) * 0.2800000011920928955078125, p.x) * (1.0 - smoothstep((-barW) * 0.189999997615814208984375, (-barW) * 0.1500000059604644775390625, p.x));
        float hlCap = step(baseY + 4.0, p.y) * step(p.y, (baseY + barH) - 4.0);
        tubeFill = mix(tubeFill, float3(1.0), float3(((hl * hlCap) * 0.550000011920928955078125) * (1.0 - divider)));
        float3 bodyCol = mix(float3(_65.uInk), tubeFill, float3(fillMask));
        col = mix(col, bodyCol, float3(inkMask));
        alpha = fast::max(alpha, inkMask);
        float capInk = fast::clamp(0.5 - (d.y - _65.uInkWidth), 0.0, 1.0);
        float capFill = fast::clamp(0.5 - d.y, 0.0, 1.0);
        float3 _834;
        if (val > 0.660000026226043701171875)
        {
            _834 = _65.uColorHigh;
        }
        else
        {
            float3 _842;
            if (val > 0.36000001430511474609375)
            {
                _842 = _65.uColorMid;
            }
            else
            {
                _842 = _65.uColorLow;
            }
            _834 = _842;
        }
        float3 capTone = _834;
        float3 capCol = mix(float3(_65.uInk), capTone, float3(capFill));
        col = mix(col, capCol, float3(capInk));
        alpha = fast::max(alpha, capInk);
    }
    fragColor = float4(col, alpha);
}

fragment flair_slop_eq_frag_out flair_slop_eq_frag(constant FlairUniforms& _65 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_slop_eq_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _885;
    if (_65.flair_flipY > 0.5)
    {
        _885 = _65.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _885 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _885);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _65);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

