// flair-metal-hash: 37c37dfb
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
    float3 uInk;
    float3 uPaper;
    float3 uDark;
    packed_float3 uLight;
    float uStripes;
    float uBlock;
    float uStripeContrast;
    float uSeconds;
};

struct flair_stepping_feet_frag_out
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
float block(thread const float2& q, thread const float& x0, thread const float& y0, thread const float& px, constant FlairUniforms& _73)
{
    float2 lo = float2(x0, y0);
    float2 hi = float2(x0 + _73.uBlock, y0 + 0.100000001490116119384765625);
    float2 inside = smoothstep(lo - float2(px), lo + float2(px), q) * (float2(1.0) - smoothstep(hi - float2(px), hi + float2(px), q));
    return inside.x * inside.y;
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _73)
{
    float px = 1.0 / _73.iResolution[1u];
    float aspect = _73.iResolution[0u] * px;
    float2 q = fragCoord * px;
    float param = (fragCoord.x / _73.iResolution[0u]) * _73.uStripes;
    float param_1 = 0.5;
    float3 stripes = mix(_73.uPaper, _73.uInk, float3(bandAA(param, param_1)));
    float3 col = mix((_73.uPaper + _73.uInk) * 0.5, stripes, float3(_73.uStripeContrast));
    float x0 = (fract(_73.iTime / _73.uSeconds) * (aspect + _73.uBlock)) - _73.uBlock;
    float2 param_2 = q;
    float param_3 = x0;
    float param_4 = 0.579999983310699462890625;
    float param_5 = px;
    col = mix(col, _73.uDark, float3(block(param_2, param_3, param_4, param_5, _73)));
    float2 param_6 = q;
    float param_7 = x0;
    float param_8 = 0.319999992847442626953125;
    float param_9 = px;
    col = mix(col, float3(_73.uLight), float3(block(param_6, param_7, param_8, param_9, _73)));
    fragColor = float4(col, 1.0);
}

fragment flair_stepping_feet_frag_out flair_stepping_feet_frag(constant FlairUniforms& _73 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_stepping_feet_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _232;
    if (_73.flair_flipY > 0.5)
    {
        _232 = _73.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _232 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _232);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _73);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

