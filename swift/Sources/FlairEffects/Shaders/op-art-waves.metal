// flair-metal-hash: 462e83f1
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
    float3 uInk;
    packed_float3 uPaper;
    float uStripes;
    float uWeight;
    float uAmplitude;
    float uWaves;
    float uPinch;
    float uAngle;
    float uSpeed;
};

struct flair_op_art_waves_frag_out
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
float bandAA(thread const float& v, thread const float& duty)
{
    float w = (fwidth(v) * 0.75) + 9.9999997473787516355514526367188e-05;
    float x = abs(fract(v) - 0.5);
    return 1.0 - smoothstep((0.5 * duty) - w, (0.5 * duty) + w, x);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _83)
{
    float param = radians(_83.uAngle);
    float2 p = rot(param) * ((fragCoord - (float2(_83.iResolution[0], _83.iResolution[1]) * 0.5)) / float2(_83.iResolution[1u]));
    float t = ((_83.iTime * _83.uSpeed) * 6.28318023681640625) / 8.0;
    float depth = mix(1.0, 0.5 + (0.5 * sin(((p.x * 3.0) + 1.2999999523162841796875) + (0.60000002384185791015625 * sin(t)))), _83.uPinch);
    float x = p.x + ((_83.uAmplitude * depth) * sin((((p.y * _83.uWaves) * 6.28318023681640625) + (p.x * 2.0)) + t));
    float param_1 = x * _83.uStripes;
    float param_2 = _83.uWeight;
    float ink = bandAA(param_1, param_2);
    fragColor = float4(mix(float3(_83.uPaper), _83.uInk, float3(ink)), 1.0);
}

fragment flair_op_art_waves_frag_out flair_op_art_waves_frag(constant FlairUniforms& _83 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_op_art_waves_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _200;
    if (_83.flair_flipY > 0.5)
    {
        _200 = _83.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _200 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _200);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _83);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

