// flair-metal-hash: 21dc4df5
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
    float3 uInk;
    float3 uPaper;
    packed_float3 uGrid;
    int uFrames;
    float uSlit;
    float uFps;
    int uShape;
    float uSize;
    float uCover;
};

struct flair_kinegram_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float inked(thread const float2& p, thread const float& phase, constant FlairUniforms& _37)
{
    float r = length(p) / (0.5 * _37.uSize);
    if (r > 1.0)
    {
        return 0.0;
    }
    float a = precise::atan2(p.y, p.x) / 6.28318023681640625;
    if (_37.uShape == 1)
    {
        return step(fract(((a * 3.0) + (r * 2.0)) - phase), 0.5);
    }
    if (_37.uShape == 2)
    {
        return step(fract((r * 5.0) - phase), 0.5);
    }
    float rim = step(0.89999997615814208984375, r);
    float hub = step(r, 0.14000000059604644775390625);
    return fast::max(fast::max(rim, hub), step(fract((a * 8.0) + phase), 0.3499999940395355224609375));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _37)
{
    float2 p = (fragCoord - (float2(_37.iResolution[0], _37.iResolution[1]) * 0.5)) / float2(_37.iResolution[1u]);
    float n = float(_37.uFrames);
    float slit = fast::max(_37.uSlit, 1.0);
    float frame = mod(floor(fragCoord.x / slit), n);
    float2 param = p;
    float param_1 = frame / n;
    float3 col = mix(_37.uPaper, _37.uInk, float3(inked(param, param_1, _37)));
    float off = (_37.iTime * _37.uFps) * slit;
    float open = step(mod(floor((fragCoord.x - off) / slit), n), 0.5);
    float covered = step(fragCoord.x / _37.iResolution[0u], _37.uCover);
    fragColor = float4(mix(col, float3(_37.uGrid), float3(covered * (1.0 - open))), 1.0);
}

fragment flair_kinegram_frag_out flair_kinegram_frag(constant FlairUniforms& _37 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_kinegram_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _222;
    if (_37.flair_flipY > 0.5)
    {
        _222 = _37.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _222 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _222);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _37);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

