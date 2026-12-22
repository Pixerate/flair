// flair-metal-hash: 707781e9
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
    packed_float3 uAccent;
    float uGridSize;
    float uWidth;
    uint uAnimate;
    float uProgress;
};

struct flair_radial_grid_wake_frag_out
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
        float param = 2.2000000476837158203125;
        _55 = studioOneShot(param, _32);
    }
    else
    {
        _55 = fast::clamp(_32.uProgress, 0.0, 1.0);
    }
    float t = _55;
    float2 halfRes = float2(_32.iResolution[0], _32.iResolution[1]) * 0.5;
    float maxR = length(halfRes);
    float dist = length(fragCoord - halfRes) / fast::max(maxR, 1.0);
    float front = mix(0.0199999995529651641845703125, 1.08000004291534423828125, t);
    float wave = exp(-powr((dist - front) / fast::max(_32.uWidth, 0.0199999995529651641845703125), 2.0));
    float ring = exp(-powr((dist - front) / 0.0240000002086162567138671875, 2.0));
    float fade = smoothstep(0.0, 0.07999999821186065673828125, t) * (1.0 - smoothstep(0.680000007152557373046875, 1.0, t));
    float2 cell = mod((fragCoord - halfRes) + float2(0.5 * _32.uGridSize), float2(_32.uGridSize)) - float2(0.5 * _32.uGridSize);
    float lineDist = fast::min(abs(cell.x), abs(cell.y));
    float gridLine = 1.0 - smoothstep(0.5, 1.60000002384185791015625, lineDist);
    float crossLen = 5.0;
    float crossH = (1.0 - smoothstep(0.5, 1.5, abs(cell.y))) * step(abs(cell.x), crossLen);
    float crossV = (1.0 - smoothstep(0.5, 1.5, abs(cell.x))) * step(abs(cell.y), crossLen);
    float crossMark = fast::max(crossH, crossV);
    float gridEnergy = wave * ((0.449999988079071044921875 * gridLine) + (0.89999997615814208984375 * crossMark));
    float ringEnergy = ring * 0.85000002384185791015625;
    float alpha = fast::clamp((gridEnergy + ringEnergy) * fade, 0.0, 1.0);
    float3 col = mix(_32.uColor, float3(_32.uAccent), float3(fast::clamp((ring * 1.14999997615814208984375) + (crossMark * 0.3499999940395355224609375), 0.0, 1.0)));
    fragColor = float4(col, alpha);
}

fragment flair_radial_grid_wake_frag_out flair_radial_grid_wake_frag(constant FlairUniforms& _32 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_radial_grid_wake_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _242;
    if (_32.flair_flipY > 0.5)
    {
        _242 = _32.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _242 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _242);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _32);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

