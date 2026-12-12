// flair-metal-hash: 69d2ea41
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
    float3 uDark;
    float3 uLight;
    packed_float3 uMortarColor;
    float uRows;
    float uMortar;
    float uShift;
    uint uBreathe;
    float uSpeed;
};

struct flair_cafe_wall_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float bandAA(thread const float& v, thread const float& duty)
{
    float w = (fwidth(v) * 0.75) + 9.9999997473787516355514526367188e-05;
    float x = abs(fract(v) - 0.5);
    return 1.0 - smoothstep((0.5 * duty) - w, (0.5 * duty) + w, x);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _62)
{
    float2 p = ((fragCoord - (float2(_62.iResolution[0], _62.iResolution[1]) * 0.5)) / float2(_62.iResolution[1u])) * _62.uRows;
    float row = floor(p.y);
    float stair = mod(row, 4.0);
    float _92;
    if (stair > 2.0)
    {
        _92 = 4.0 - stair;
    }
    else
    {
        _92 = stair;
    }
    stair = _92;
    float _110;
    if (_62.uBreathe != 0u)
    {
        _110 = 0.5 - (0.5 * cos(((_62.iTime * _62.uSpeed) * 6.28318023681640625) / 8.0));
    }
    else
    {
        _110 = 1.0;
    }
    float shift = _62.uShift * _110;
    float x = p.x + (stair * shift);
    float param = x * 0.5;
    float param_1 = 0.5;
    float3 col = mix(_62.uLight, _62.uDark, float3(bandAA(param, param_1)));
    float fy = fract(p.y);
    float px = _62.uRows / _62.iResolution[1u];
    float toEdge = fast::min(fy, 1.0 - fy);
    float mortar = (1.0 - smoothstep((0.5 * _62.uMortar) - px, (0.5 * _62.uMortar) + px, toEdge)) * step(0.001000000047497451305389404296875, _62.uMortar);
    fragColor = float4(mix(col, float3(_62.uMortarColor), float3(mortar)), 1.0);
}

fragment flair_cafe_wall_frag_out flair_cafe_wall_frag(constant FlairUniforms& _62 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_cafe_wall_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _211;
    if (_62.flair_flipY > 0.5)
    {
        _211 = _62.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _211 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _211);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _62);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

