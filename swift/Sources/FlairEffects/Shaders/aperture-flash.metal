// flair-metal-hash: 83061bb0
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
    float3 uColorA;
    packed_float3 uColorB;
    int uBlades;
    float uGlow;
    uint uAnimate;
    float uProgress;
};

struct flair_aperture_flash_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float studioOneShot(thread const float& period, constant FlairUniforms& _32)
{
    return fast::clamp(fract(_32.iTime / period) * 1.14999997615814208984375, 0.0, 1.0);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _32)
{
    float _55;
    if (_32.uAnimate != 0u)
    {
        float param = 2.0;
        _55 = studioOneShot(param, _32);
    }
    else
    {
        _55 = fast::clamp(_32.uProgress, 0.0, 1.0);
    }
    float t = _55;
    float2 res = fast::max(float2(_32.iResolution[0], _32.iResolution[1]), float2(1.0));
    float2 p = (fragCoord - (res * 0.5)) / float2(fast::min(res.x, res.y));
    float n = float(max(_32.uBlades, 3));
    float a = precise::atan2(p.y, p.x) + (t * 0.64999997615814208984375);
    float r = 6.283185482025146484375 / n;
    float sector = cos((floor(0.5 + (a / r)) * r) - a) * length(p);
    float openR = mix(0.0599999986588954925537109375, 0.920000016689300537109375, smoothstep(0.0, 0.85000002384185791015625, t));
    float rim = exp(-powr((sector - openR) / 0.0320000015199184417724609375, 2.0));
    float veil = smoothstep(openR - 0.039999999105930328369140625, openR + 0.07999999821186065673828125, sector) * 0.2800000011920928955078125;
    float flareTime = sin(t * 3.1415927410125732421875);
    float streak = (((exp((-abs(p.y)) * 26.0) * exp((-abs(p.x)) * 2.2000000476837158203125)) * flareTime) * 0.550000011920928955078125) * _32.uGlow;
    float fade = smoothstep(0.0, 0.07999999821186065673828125, t) * (1.0 - smoothstep(0.680000007152557373046875, 1.0, t));
    float alpha = fast::clamp((((rim * 0.85000002384185791015625) + veil) + streak) * fade, 0.0, 1.0);
    float3 col = mix(_32.uColorA, float3(_32.uColorB), float3(fast::clamp((rim * 0.75) + (streak * 0.89999997615814208984375), 0.0, 1.0)));
    col += ((float3(0.949999988079071044921875) * streak) * 0.449999988079071044921875);
    fragColor = float4(col, alpha);
}

fragment flair_aperture_flash_frag_out flair_aperture_flash_frag(constant FlairUniforms& _32 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_aperture_flash_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _243;
    if (_32.flair_flipY > 0.5)
    {
        _243 = _32.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _243 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _243);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _32);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

