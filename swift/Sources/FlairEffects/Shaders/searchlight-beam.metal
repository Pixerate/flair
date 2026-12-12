// flair-metal-hash: c5bfa823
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
    float3 uColor;
    float3 uCoreColor;
    packed_float3 uBackground;
    float uBackgroundAlpha;
    float2 uOrigin;
    float uAngle;
    float uSweep;
    float uSpread;
    float uReach;
    float uIntensity;
    float uHaloRing;
    float uDust;
    float uDualBeam;
    uint uAnimate;
    float uProgress;
};

struct flair_searchlight_beam_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float angleDiff(thread const float& a, thread const float& b)
{
    return precise::atan2(sin(a - b), cos(a - b));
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
float beamCone(thread const float2& d, thread const float& dist, thread const float& dirAng, thread const float& halfRad, thread const float& phase, constant FlairUniforms& _269)
{
    float a = precise::atan2(d.y, d.x);
    float param = a;
    float param_1 = dirAng;
    float diff = abs(angleDiff(param, param_1));
    float edge = 1.0 - smoothstep(halfRad * 0.3499999940395355224609375, halfRad * 1.14999997615814208984375, diff);
    float inner = exp(-powr(diff / fast::max(halfRad * 0.5, 0.0199999995529651641845703125), 2.0));
    if (edge <= 0.001000000047497451305389404296875)
    {
        return 0.0;
    }
    float2 param_2 = float2((diff * 14.0) + (phase * 1.2000000476837158203125), (dist * 2.0) - (phase * 0.699999988079071044921875));
    float rayNoise = vnoise(param_2);
    float2 param_3 = (d * 3.0) + float2((-phase) * 1.5, phase * 0.4000000059604644775390625);
    float haze = 0.7799999713897705078125 + (0.2800000011920928955078125 * vnoise(param_3));
    float rays = 0.800000011920928955078125 + (0.2800000011920928955078125 * rayNoise);
    float atten = exp((-dist) / fast::max(_269.uReach * 0.87999999523162841796875, 0.20000000298023223876953125)) * smoothstep(0.0, 0.02999999932944774627685546875, dist);
    return ((((edge * 0.560000002384185791015625) + (inner * 0.519999980926513671875)) * rays) * haze) * atten;
}

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float dustLayer(thread const float2& p, thread const float& scale, thread const float& phase, thread const float& seed)
{
    float2 q = (p * scale) + float2(phase * 0.64999997615814208984375, (-phase) * 0.319999992847442626953125);
    float2 cell = floor(q);
    float2 f = fract(q);
    float2 param = cell + float2(seed);
    float2 h = hash22(param);
    float2 center = (float2(0.20000000298023223876953125) + (h * 0.60000002384185791015625)) + (float2(sin((phase * 6.28318023681640625) + (h.x * 6.280000209808349609375)), cos((phase * 6.28318023681640625) + (h.y * 6.280000209808349609375))) * 0.14000000059604644775390625);
    float d = length(f - center);
    float r = 0.039999999105930328369140625 + (0.07500000298023223876953125 * h.x);
    float twinkle = 0.449999988079071044921875 + (0.550000011920928955078125 * sin((phase * 12.5663700103759765625) + (h.y * 19.0)));
    float2 param_1 = (cell * 1.89999997615814208984375) + float2(seed);
    return (exp(-powr(d / r, 2.0)) * twinkle) * step(0.36000001430511474609375, hash12(param_1));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _269)
{
    float2 uv = fragCoord / float2(_269.iResolution[0], _269.iResolution[1]);
    float aspect = _269.iResolution[0u] / _269.iResolution[1u];
    float2 p = float2((uv.x - 0.5) * aspect, uv.y - 0.5);
    float2 orig = float2((_269.uOrigin.x - 0.5) * aspect, _269.uOrigin.y - 0.5);
    float2 d = p - orig;
    float dist = length(d);
    float _446;
    if (_269.uAnimate != 0u)
    {
        _446 = fract(_269.iTime / 8.0);
    }
    else
    {
        _446 = _269.uProgress;
    }
    float phase = _446;
    float _464;
    if (_269.uAnimate != 0u)
    {
        _464 = sin(phase * 6.283185482025146484375);
    }
    else
    {
        _464 = mix(-1.0, 1.0, _269.uProgress);
    }
    float sweepWave = _464;
    float dirAng = radians(_269.uAngle + (sweepWave * _269.uSweep));
    float halfRad = radians(_269.uSpread * 0.5);
    float2 param = d;
    float param_1 = dist;
    float param_2 = dirAng;
    float param_3 = halfRad;
    float param_4 = phase;
    float mainBeam = beamCone(param, param_1, param_2, param_3, param_4, _269);
    float _512;
    if (_269.uDualBeam > 0.00999999977648258209228515625)
    {
        float2 param_5 = d;
        float param_6 = dist;
        float param_7 = dirAng + 3.1415927410125732421875;
        float param_8 = halfRad * 0.85000002384185791015625;
        float param_9 = phase;
        _512 = (beamCone(param_5, param_6, param_7, param_8, param_9, _269) * _269.uDualBeam) * 0.550000011920928955078125;
    }
    else
    {
        _512 = 0.0;
    }
    float backBeam = _512;
    float beam = (mainBeam + backBeam) * _269.uIntensity;
    float core = (exp(((-dist) * dist) * 380.0) * 1.35000002384185791015625) * _269.uIntensity;
    float bloom = (exp((-dist) * 5.80000019073486328125) * 0.7200000286102294921875) * _269.uIntensity;
    float ringRadius = 0.13500000536441802978515625;
    float ring = ((exp(-powr((dist - ringRadius) / 0.01400000043213367462158203125, 2.0)) * 0.3400000035762786865234375) * _269.uHaloRing) * _269.uIntensity;
    float glint = ((exp((-abs(d.y)) * 90.0) * exp((-abs(d.x)) * 4.5)) * 0.319999992847442626953125) * _269.uIntensity;
    float lightMask = fast::clamp((beam * 1.39999997615814208984375) + (bloom * 0.85000002384185791015625), 0.0, 1.0);
    float motes = 0.0;
    if ((_269.uDust > 0.00999999977648258209228515625) && (lightMask > 0.02999999932944774627685546875))
    {
        float2 param_10 = p;
        float param_11 = 10.5;
        float param_12 = phase;
        float param_13 = 4.19999980926513671875;
        float m1 = dustLayer(param_10, param_11, param_12, param_13);
        float2 param_14 = p;
        float param_15 = 18.0;
        float param_16 = phase * 1.2000000476837158203125;
        float param_17 = 17.799999237060546875;
        float m2 = dustLayer(param_14, param_15, param_16, param_17) * 0.75;
        motes = (((m1 + m2) * lightMask) * _269.uDust) * 1.14999997615814208984375;
    }
    float3 beamHue = mix(_269.uColor, _269.uCoreColor, float3(fast::clamp((core * 0.85000002384185791015625) + (beam * 0.25), 0.0, 1.0)));
    float3 lightRgb = ((_269.uColor * (((beam * 0.7799999713897705078125) + (bloom * 0.680000007152557373046875)) + (ring * 0.920000016689300537109375))) + (beamHue * ((motes * 0.87999999523162841796875) + (core * 0.449999988079071044921875)))) + (_269.uCoreColor * ((core * 0.7200000286102294921875) + glint));
    float fxAlpha = fast::clamp(fast::max(lightRgb.x, fast::max(lightRgb.y, lightRgb.z)), 0.0, 1.0);
    float3 _718;
    if (fxAlpha > 9.9999997473787516355514526367188e-05)
    {
        _718 = fast::clamp(lightRgb / float3(fxAlpha), float3(0.0), float3(1.0));
    }
    else
    {
        _718 = float3(0.0);
    }
    float3 fxRgb = _718;
    float bgA = fast::clamp(_269.uBackgroundAlpha, 0.0, 1.0);
    float4 outPremul = float4((fxRgb * fxAlpha) + ((float3(_269.uBackground) * bgA) * (1.0 - fxAlpha)), fxAlpha + (bgA * (1.0 - fxAlpha)));
    float3 _764;
    if (outPremul.w > 9.9999997473787516355514526367188e-05)
    {
        _764 = outPremul.xyz / float3(outPremul.w);
    }
    else
    {
        _764 = float3(_269.uBackground);
    }
    float3 outRgb = _764;
    fragColor = float4(fast::clamp(outRgb, float3(0.0), float3(1.0)), fast::clamp(outPremul.w, 0.0, 1.0));
}

fragment flair_searchlight_beam_frag_out flair_searchlight_beam_frag(constant FlairUniforms& _269 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_searchlight_beam_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _800;
    if (_269.flair_flipY > 0.5)
    {
        _800 = _269.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _800 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _800);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _269);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

