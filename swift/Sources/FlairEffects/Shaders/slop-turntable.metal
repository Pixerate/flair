// flair-metal-hash: 53f0c866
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
    float uSpinSpeed;
    float uGooAmp;
    float uInkWidth;
    float uShadowOffset;
    float3 uVinyl;
    float3 uLabel;
    float3 uGoo;
    float3 uAccent;
    packed_float3 uInk;
    uint uDemo;
};

struct flair_slop_turntable_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
bool soundDemo(constant FlairUniforms& _62)
{
    bool _68 = _62.uDemo != 0u;
    bool _77;
    if (_68)
    {
        _77 = _62.iBeat == 0.0;
    }
    else
    {
        _77 = _68;
    }
    bool _88;
    if (_77)
    {
        _88 = dot(_62.iAudio, _62.iAudio) == 0.0;
    }
    else
    {
        _88 = _77;
    }
    return _88;
}

static inline __attribute__((always_inline))
float demoKick(constant FlairUniforms& _62)
{
    return exp((-mod(_62.iTime, 0.5)) * 7.0);
}

static inline __attribute__((always_inline))
float demoHat(constant FlairUniforms& _62)
{
    return exp((-mod(_62.iTime + 0.25, 0.5)) * 16.0);
}

static inline __attribute__((always_inline))
float4 sound(constant FlairUniforms& _62)
{
    if (!soundDemo(_62))
    {
        return _62.iAudio;
    }
    float k = demoKick(_62);
    float mid = (0.4000000059604644775390625 + (0.119999997317790985107421875 * sin(_62.iTime * 1.7000000476837158203125))) + (0.100000001490116119384765625 * sin(_62.iTime * 3.099999904632568359375));
    return float4((0.449999988079071044921875 + (0.300000011920928955078125 * k)) + (0.100000001490116119384765625 * mid), 0.300000011920928955078125 + (0.64999997615814208984375 * k), mid, (0.25 + (0.4000000059604644775390625 * demoHat(_62))) + (0.07999999821186065673828125 * sin(_62.iTime * 5.30000019073486328125)));
}

static inline __attribute__((always_inline))
float beat(constant FlairUniforms& _62)
{
    float _168;
    if (soundDemo(_62))
    {
        _168 = mod(_62.iTime, 0.5);
    }
    else
    {
        _168 = _62.iBeat;
    }
    return _168;
}

static inline __attribute__((always_inline))
float spectrum(thread float& x, constant FlairUniforms& _62)
{
    x = fast::clamp(x, 0.0, 1.0);
    if (soundDemo(_62))
    {
        float tilt = 0.800000011920928955078125 - (0.5 * x);
        float wander = ((0.60000002384185791015625 + (0.25 * sin((_62.iTime * 0.699999988079071044921875) + (x * 5.0)))) + (0.100000001490116119384765625 * sin((x * 23.0) + (_62.iTime * 2.2999999523162841796875)))) + (0.070000000298023223876953125 * sin((x * 47.0) - (_62.iTime * 3.7000000476837158203125)));
        return fast::clamp(((tilt * wander) + ((0.550000011920928955078125 * demoKick(_62)) * exp((-x) * 7.0))) + ((0.3499999940395355224609375 * demoHat(_62)) * smoothstep(0.550000011920928955078125, 0.89999997615814208984375, x)), 0.0, 1.0);
    }
    float f = x * 63.0;
    int i = int(f);
    int j = min((i + 1), 63);
    return mix(_62.iSpectrum[i / 4][spvSMod(i, 4)], _62.iSpectrum[j / 4][spvSMod(j, 4)], f - float(i));
}

static inline __attribute__((always_inline))
float slopGooRadius(thread const float& ang, thread const float& baseR, thread const float4& s, thread const float& b, constant FlairUniforms& _62)
{
    float sym = abs(ang) / 3.1415927410125732421875;
    float param = sym * 0.85000002384185791015625;
    float _292 = spectrum(param, _62);
    float spec = _292;
    float wave = (0.02500000037252902984619140625 * sin((ang * 6.0) + (_62.iTime * 2.599999904632568359375))) + (0.017999999225139617919921875 * sin((ang * 11.0) - (_62.iTime * 3.400000095367431640625)));
    float _320;
    if (b >= 0.0)
    {
        _320 = fast::max(0.0, 1.0 - (b * 3.599999904632568359375));
    }
    else
    {
        _320 = 0.0;
    }
    float kick = _320;
    return (baseR + (((0.04500000178813934326171875 + ((spec * _62.uGooAmp) * 1.14999997615814208984375)) + fast::max(0.0, wave)) * (0.85000002384185791015625 + (0.3499999940395355224609375 * s.y)))) + (kick * 0.0320000015199184417724609375);
}

static inline __attribute__((always_inline))
float4 slopDiscSample(thread const float2& p, thread const float& px, thread const float& inkU, thread const float& baseR, thread const float4& s, thread const float& b, constant FlairUniforms& _62)
{
    float r = length(p);
    float ang = precise::atan2(p.y, p.x);
    float param = ang;
    float param_1 = baseR;
    float4 param_2 = s;
    float param_3 = b;
    float gooR = slopGooRadius(param, param_1, param_2, param_3, _62);
    float dGoo = r - gooR;
    float dDisc = r - baseR;
    float holeR = baseR * 0.115000002086162567138671875;
    float labelR = baseR * 0.4199999868869781494140625;
    float holeCut = fast::clamp(((r - holeR) / px) + 0.5, 0.0, 1.0);
    float holeInk = fast::clamp((1.0 - (abs(r - holeR) / px)) + ((inkU / px) * 0.449999988079071044921875), 0.0, 1.0);
    float3 col = float3(0.0);
    float alpha = 0.0;
    float gooInk = fast::clamp(0.5 - ((dGoo - inkU) / px), 0.0, 1.0);
    float gooFill = fast::clamp(0.5 - (dGoo / px), 0.0, 1.0);
    float3 gooCol = mix(float3(_62.uInk), _62.uGoo, float3(gooFill));
    col = mix(col, gooCol, float3(gooInk));
    alpha = fast::max(alpha, gooInk);
    float discInk = fast::clamp(0.5 - ((dDisc - inkU) / px), 0.0, 1.0);
    float discFill = fast::clamp(0.5 - (dDisc / px), 0.0, 1.0);
    float spinAng = (_62.iTime * _62.uSpinSpeed) * 2.2000000476837158203125;
    float relAng = mod((ang - spinAng) + 6.283185482025146484375, 6.283185482025146484375);
    float grooveFreq = sin(r * 135.0);
    float grooves = smoothstep(0.64999997615814208984375, 0.85000002384185791015625, grooveFreq) * smoothstep(labelR + inkU, (labelR + inkU) + 0.0199999995529651641845703125, r);
    float3 vinylCol = mix(_62.uVinyl, mix(_62.uVinyl, _62.uAccent, float3(0.23999999463558197021484375)), float3(grooves * 0.699999988079071044921875));
    float wedgeA = smoothstep(0.180000007152557373046875, 0.2199999988079071044921875, abs(sin(ang + 0.64999997615814208984375)));
    float wedge = ((1.0 - wedgeA) * smoothstep(labelR + 0.039999999105930328369140625, labelR + 0.07999999821186065673828125, r)) * (1.0 - smoothstep(baseR - 0.0599999986588954925537109375, baseR - 0.02999999932944774627685546875, r));
    vinylCol = mix(vinylCol, float3(1.0), float3(wedge * 0.14000000059604644775390625));
    float dLabel = r - labelR;
    float labelInk = fast::clamp(0.5 - ((dLabel - (inkU * 0.85000002384185791015625)) / px), 0.0, 1.0);
    float labelFill = fast::clamp(0.5 - (dLabel / px), 0.0, 1.0);
    float cue = step(relAng, 1.14999997615814208984375);
    float cueDot = fast::clamp(0.5 - ((length(p - ((float2(cos(spinAng + 0.569999992847442626953125), sin(spinAng + 0.569999992847442626953125)) * labelR) * 0.62000000476837158203125)) - (labelR * 0.12999999523162841796875)) / px), 0.0, 1.0);
    float3 labelCol = mix(_62.uLabel, _62.uAccent, float3(cue * 0.920000016689300537109375));
    labelCol = mix(labelCol, float3(_62.uInk), float3(fast::clamp(0.5 - (((abs(relAng) * r) - (inkU * 0.5)) / px), 0.0, 1.0)));
    labelCol = mix(labelCol, float3(_62.uInk), float3(fast::clamp(0.5 - (((abs(relAng - 1.14999997615814208984375) * r) - (inkU * 0.5)) / px), 0.0, 1.0)));
    labelCol = mix(labelCol, _62.uGoo, float3(cueDot));
    float innerRing = fast::clamp(0.5 - ((abs(r - (labelR * 0.3400000035762786865234375)) - (inkU * 0.449999988079071044921875)) / px), 0.0, 1.0);
    labelCol = mix(labelCol, float3(_62.uInk), float3(innerRing));
    vinylCol = mix(vinylCol, mix(float3(_62.uInk), labelCol, float3(labelFill)), float3(labelInk));
    col = mix(col, mix(float3(_62.uInk), vinylCol, float3(discFill)), float3(discInk));
    alpha = fast::max(alpha, discInk);
    col = mix(col, float3(_62.uInk), float3(holeInk * ((1.0 - holeCut) + 0.0)));
    float spindleMask = fast::max(holeCut, fast::clamp(0.5 - (((r - holeR) - (inkU * 0.699999988079071044921875)) / px), 0.0, 1.0) * (1.0 - fast::clamp(0.5 - (((r - holeR) + (inkU * 0.25)) / px), 0.0, 1.0)));
    alpha *= spindleMask;
    if (r < holeR)
    {
        col = float3(_62.uInk);
        alpha = fast::clamp(0.5 - (((holeR - r) - (inkU * 0.64999997615814208984375)) / px), 0.0, 1.0) * (1.0 - fast::clamp(0.5 - ((holeR - r) / px), 0.0, 1.0));
    }
    return float4(col, alpha);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _62)
{
    float scale = fast::min(_62.iResolution[0u], _62.iResolution[1u]) * 0.5;
    float px = 1.0 / fast::max(scale, 1.0);
    float inkU = _62.uInkWidth * px;
    float shU = _62.uShadowOffset * px;
    float2 p = ((fragCoord * 2.0) - float2(_62.iResolution[0], _62.iResolution[1])) / float2(2.0 * fast::max(scale, 1.0));
    float4 s = sound(_62);
    float b = beat(_62);
    float baseR = 0.579999983310699462890625 * (1.0 + (0.054999999701976776123046875 * s.y));
    float3 col = float3(0.0);
    float alpha = 0.0;
    if ((b >= 0.0) && (b < 0.4799999892711639404296875))
    {
        float prog = b / 0.4799999892711639404296875;
        float pulseR = (baseR + 0.100000001490116119384765625) + (prog * 0.300000011920928955078125);
        float thick = mix(inkU * 2.400000095367431640625, inkU * 0.699999988079071044921875, prog);
        float dPulse = abs(length(p) - pulseR) - (thick * 0.5);
        float pMask = fast::clamp(0.5 - (dPulse / px), 0.0, 1.0) * (1.0 - (prog * 0.85000002384185791015625));
        col = mix(col, _62.uAccent, float3(pMask));
        alpha = fast::max(alpha, pMask);
    }
    float2 pSh = p + float2(-shU, shU);
    float param = precise::atan2(pSh.y, pSh.x);
    float param_1 = baseR;
    float4 param_2 = s;
    float param_3 = b;
    float shGooR = slopGooRadius(param, param_1, param_2, param_3, _62);
    float dSh = (length(pSh) - shGooR) - inkU;
    float shMask = fast::clamp(0.5 - (dSh / px), 0.0, 1.0);
    col = mix(col, float3(_62.uInk), float3(shMask));
    alpha = fast::max(alpha, shMask);
    float2 param_4 = p;
    float param_5 = px;
    float param_6 = inkU;
    float param_7 = baseR;
    float4 param_8 = s;
    float param_9 = b;
    float4 disc = slopDiscSample(param_4, param_5, param_6, param_7, param_8, param_9, _62);
    col = mix(col, disc.xyz, float3(disc.w));
    alpha = fast::max(alpha, disc.w);
    fragColor = float4(col, alpha);
}

fragment flair_slop_turntable_frag_out flair_slop_turntable_frag(constant FlairUniforms& _62 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_slop_turntable_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _953;
    if (_62.flair_flipY > 0.5)
    {
        _953 = _62.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _953 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _953);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _62);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

