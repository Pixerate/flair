// flair-metal-hash: 76dd634f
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
    float uWobble;
    float uGain;
    float uInkWidth;
    float uShadowOffset;
    float3 uFill;
    float3 uCore;
    float3 uRing;
    packed_float3 uInk;
    uint uDemo;
};

struct flair_slop_voice_blob_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
bool soundDemo(constant FlairUniforms& _52)
{
    bool _58 = _52.uDemo != 0u;
    bool _67;
    if (_58)
    {
        _67 = _52.iBeat == 0.0;
    }
    else
    {
        _67 = _58;
    }
    bool _78;
    if (_67)
    {
        _78 = dot(_52.iAudio, _52.iAudio) == 0.0;
    }
    else
    {
        _78 = _67;
    }
    return _78;
}

static inline __attribute__((always_inline))
float demoKick(constant FlairUniforms& _52)
{
    return exp((-mod(_52.iTime, 0.5)) * 7.0);
}

static inline __attribute__((always_inline))
float demoHat(constant FlairUniforms& _52)
{
    return exp((-mod(_52.iTime + 0.25, 0.5)) * 16.0);
}

static inline __attribute__((always_inline))
float4 sound(constant FlairUniforms& _52)
{
    if (!soundDemo(_52))
    {
        return _52.iAudio;
    }
    float k = demoKick(_52);
    float mid = (0.4000000059604644775390625 + (0.119999997317790985107421875 * sin(_52.iTime * 1.7000000476837158203125))) + (0.100000001490116119384765625 * sin(_52.iTime * 3.099999904632568359375));
    return float4((0.449999988079071044921875 + (0.300000011920928955078125 * k)) + (0.100000001490116119384765625 * mid), 0.300000011920928955078125 + (0.64999997615814208984375 * k), mid, (0.25 + (0.4000000059604644775390625 * demoHat(_52))) + (0.07999999821186065673828125 * sin(_52.iTime * 5.30000019073486328125)));
}

static inline __attribute__((always_inline))
float beat(constant FlairUniforms& _52)
{
    float _158;
    if (soundDemo(_52))
    {
        _158 = mod(_52.iTime, 0.5);
    }
    else
    {
        _158 = _52.iBeat;
    }
    return _158;
}

static inline __attribute__((always_inline))
float spectrum(thread float& x, constant FlairUniforms& _52)
{
    x = fast::clamp(x, 0.0, 1.0);
    if (soundDemo(_52))
    {
        float tilt = 0.800000011920928955078125 - (0.5 * x);
        float wander = ((0.60000002384185791015625 + (0.25 * sin((_52.iTime * 0.699999988079071044921875) + (x * 5.0)))) + (0.100000001490116119384765625 * sin((x * 23.0) + (_52.iTime * 2.2999999523162841796875)))) + (0.070000000298023223876953125 * sin((x * 47.0) - (_52.iTime * 3.7000000476837158203125)));
        return fast::clamp(((tilt * wander) + ((0.550000011920928955078125 * demoKick(_52)) * exp((-x) * 7.0))) + ((0.3499999940395355224609375 * demoHat(_52)) * smoothstep(0.550000011920928955078125, 0.89999997615814208984375, x)), 0.0, 1.0);
    }
    float f = x * 63.0;
    int i = int(f);
    int j = min((i + 1), 63);
    return mix(_52.iSpectrum[i / 4][spvSMod(i, 4)], _52.iSpectrum[j / 4][spvSMod(j, 4)], f - float(i));
}

static inline __attribute__((always_inline))
float slopBlobDist(thread const float2& p, thread const float4& s, thread const float& b, constant FlairUniforms& _52)
{
    float mid = fast::clamp(s.z * _52.uGain, 0.0, 1.2000000476837158203125);
    float lvl = fast::clamp(s.x * _52.uGain, 0.0, 1.2000000476837158203125);
    float _292;
    if (b >= 0.0)
    {
        _292 = fast::max(0.0, 1.0 - (b * 4.0));
    }
    else
    {
        _292 = 0.0;
    }
    float kick = _292;
    float stretch = (1.0 + (0.14000000059604644775390625 * (mid - 0.3499999940395355224609375))) + (0.07999999821186065673828125 * kick);
    float2 q = float2(p.x / stretch, p.y * stretch);
    float ang = precise::atan2(q.y, q.x);
    float baseR = (0.439999997615814208984375 + (0.07999999821186065673828125 * lvl)) + (0.039999999105930328369140625 * kick);
    float lobes = ((0.054999999701976776123046875 * sin((ang * 3.0) + (_52.iTime * 3.099999904632568359375))) + (0.0419999994337558746337890625 * sin((ang * 5.0) - (_52.iTime * 4.69999980926513671875)))) + (0.02500000037252902984619140625 * cos((ang * 7.0) + (_52.iTime * 6.30000019073486328125)));
    float param = (abs(ang) / 3.1415927410125732421875) * 0.699999988079071044921875;
    float _377 = spectrum(param, _52);
    float specBump = _377 * 0.0949999988079071044921875;
    float rMod = baseR + (((lobes + specBump) * _52.uWobble) * (0.449999988079071044921875 + (0.89999997615814208984375 * fast::max(mid, lvl))));
    return length(q) - rMod;
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _52)
{
    float scale = fast::min(_52.iResolution[0u], _52.iResolution[1u]) * 0.5;
    float px = 1.0 / fast::max(scale, 1.0);
    float inkU = _52.uInkWidth * px;
    float shU = _52.uShadowOffset * px;
    float2 p = ((fragCoord * 2.0) - float2(_52.iResolution[0], _52.iResolution[1])) / float2(2.0 * fast::max(scale, 1.0));
    float4 s = sound(_52);
    float b = beat(_52);
    float lvl = fast::clamp(s.x * _52.uGain, 0.0, 1.2000000476837158203125);
    float3 col = float3(0.0);
    float alpha = 0.0;
    float3 _533;
    for (int i = 0; i < 2; i++)
    {
        float lag = float(i) * 0.1599999964237213134765625;
        float bt = b - lag;
        if ((bt >= 0.0) && (bt < 0.550000011920928955078125))
        {
            float prog = bt / 0.550000011920928955078125;
            float rRing = 0.519999980926513671875 + (prog * 0.4199999868869781494140625);
            float thick = mix(inkU * 2.2000000476837158203125, inkU * 0.85000002384185791015625, prog);
            float dR = abs(length(p) - rRing) - (thick * 0.5);
            float rInk = fast::clamp(0.5 - ((dR - (inkU * 0.449999988079071044921875)) / px), 0.0, 1.0) * (1.0 - (prog * 0.75));
            float rFill = fast::clamp(0.5 - (dR / px), 0.0, 1.0);
            if (i == 0)
            {
                _533 = _52.uRing;
            }
            else
            {
                _533 = _52.uCore;
            }
            float3 rCol = mix(float3(_52.uInk), _533, float3(rFill));
            col = mix(col, rCol, float3(rInk));
            alpha = fast::max(alpha, rInk);
        }
    }
    float2 param = p + float2(-shU, shU);
    float4 param_1 = s;
    float param_2 = b;
    float dSh = slopBlobDist(param, param_1, param_2, _52) - inkU;
    float shMask = fast::clamp(0.5 - (dSh / px), 0.0, 1.0);
    col = mix(col, float3(_52.uInk), float3(shMask));
    alpha = fast::max(alpha, shMask);
    float2 param_3 = p;
    float4 param_4 = s;
    float param_5 = b;
    float dBlob = slopBlobDist(param_3, param_4, param_5, _52);
    float blobInk = fast::clamp(0.5 - ((dBlob - inkU) / px), 0.0, 1.0);
    float blobFill = fast::clamp(0.5 - (dBlob / px), 0.0, 1.0);
    float3 body = _52.uFill;
    float coreR = (0.17000000178813934326171875 + (0.10999999940395355224609375 * lvl)) + (0.02999999932944774627685546875 * sin(_52.iTime * 6.0));
    float dCore = length(p - float2(0.0, -0.0199999995529651641845703125)) - coreR;
    float coreInk = fast::clamp(0.5 - ((dCore - (inkU * 0.75)) / px), 0.0, 1.0);
    float coreFill = fast::clamp(0.5 - (dCore / px), 0.0, 1.0);
    body = mix(body, mix(float3(_52.uInk), _52.uCore, float3(coreFill)), float3(coreInk));
    float dDot1 = length(p - float2(-0.180000007152557373046875, 0.20999999344348907470703125)) - 0.064999997615814208984375;
    float dDot2 = length(p - float2(-0.070000000298023223876953125, 0.2700000107288360595703125)) - 0.0280000008642673492431640625;
    float dots = fast::clamp(0.5 - (fast::min(dDot1, dDot2) / px), 0.0, 1.0);
    body = mix(body, float3(1.0), float3(dots));
    float3 blobCol = mix(float3(_52.uInk), body, float3(blobFill));
    col = mix(col, blobCol, float3(blobInk));
    alpha = fast::max(alpha, blobInk);
    fragColor = float4(col, alpha);
}

fragment flair_slop_voice_blob_frag_out flair_slop_voice_blob_frag(constant FlairUniforms& _52 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_slop_voice_blob_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _725;
    if (_52.flair_flipY > 0.5)
    {
        _725 = _52.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _725 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _725);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _52);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

