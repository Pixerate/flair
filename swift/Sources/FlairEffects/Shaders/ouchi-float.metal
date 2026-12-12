// flair-metal-hash: ed651b8e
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
    float3 uDark;
    packed_float3 uLight;
    float uBricks;
    float uLength;
    float uRadius;
    float uWobble;
    float uSpeed;
};

struct flair_ouchi_float_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float checkerAA(thread const float2& p)
{
    float2 w = fwidth(p) + float2(9.9999997473787516355514526367188e-05);
    float2 i = ((abs(fract((p - (w * 0.5)) * 0.5) - float2(0.5)) - abs(fract((p + (w * 0.5)) * 0.5) - float2(0.5))) * 2.0) / w;
    return 0.5 - ((0.5 * i.x) * i.y);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _76)
{
    float2 p = (fragCoord - (float2(_76.iResolution[0], _76.iResolution[1]) * 0.5)) / float2(_76.iResolution[1u]);
    float t = ((_76.iTime * _76.uSpeed) * 6.28318023681640625) / 4.0;
    float2 q = p + (float2(cos(t), sin(t)) * (_76.uWobble * 0.017999999225139617919921875));
    float2 scale = float2(_76.uBricks / _76.uLength, _76.uBricks);
    float2 param = q * scale;
    float field = checkerAA(param);
    float2 param_1 = (q.yx * scale) + float2(0.5);
    float disc = checkerAA(param_1);
    float r = length(q);
    float fw = fwidth(r) + 9.9999997473787516355514526367188e-05;
    float inside = 1.0 - smoothstep(_76.uRadius - fw, _76.uRadius + fw, r);
    fragColor = float4(mix(_76.uDark, float3(_76.uLight), float3(mix(field, disc, inside))), 1.0);
}

fragment flair_ouchi_float_frag_out flair_ouchi_float_frag(constant FlairUniforms& _76 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_ouchi_float_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _192;
    if (_76.flair_flipY > 0.5)
    {
        _192 = _76.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _192 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _192);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _76);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

