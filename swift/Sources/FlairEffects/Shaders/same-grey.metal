// flair-metal-hash: bf72b122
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
    float3 uFrom;
    float3 uTo;
    packed_float3 uBar;
    float uBarHeight;
    float uAngle;
    uint uReveal;
    float uSeconds;
};

struct flair_same_grey_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2x2 rot(thread const float& a)
{
    float c = cos(a);
    float s = sin(a);
    return float2x2(float2(c, s), float2(-s, c));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _52)
{
    float px = 1.0 / _52.iResolution[1u];
    float param = radians(_52.uAngle);
    float2 p = rot(param) * ((fragCoord - (float2(_52.iResolution[0], _52.iResolution[1]) * 0.5)) * px);
    float aspect = _52.iResolution[0u] * px;
    float3 col = mix(_52.uFrom, _52.uTo, float3(fast::clamp((p.x / aspect) + 0.5, 0.0, 1.0)));
    if (_52.uReveal != 0u)
    {
        float tt = mod(_52.iTime, _52.uSeconds) / _52.uSeconds;
        float flatten = smoothstep(0.5, 0.60000002384185791015625, tt) - smoothstep(0.85000002384185791015625, 0.949999988079071044921875, tt);
        col = mix(col, mix(_52.uFrom, _52.uTo, float3(0.1500000059604644775390625)), float3(flatten));
    }
    float bar = 1.0 - smoothstep((0.5 * _52.uBarHeight) - px, (0.5 * _52.uBarHeight) + px, abs(p.y));
    fragColor = float4(mix(col, float3(_52.uBar), float3(bar)), 1.0);
}

fragment flair_same_grey_frag_out flair_same_grey_frag(constant FlairUniforms& _52 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_same_grey_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _178;
    if (_52.flair_flipY > 0.5)
    {
        _178 = _52.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _178 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _178);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _52);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

