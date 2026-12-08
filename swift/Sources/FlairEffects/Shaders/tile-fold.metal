// flair-metal-hash: 51fec09e
#pragma clang diagnostic ignored "-Wunused-variable"
#pragma clang diagnostic ignored "-Wunused-const-variable"
#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct FlairFragment
{
    float2 uv;
    float4 color;
    float4 data;
    float2 fragCoord;
};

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
    int uCols;
    int uRows;
    uint uAnimate;
    float uProgress;
    int uMode;
    float uPerspective;
    float uShade;
    float uGap;
};

struct flair_tile_fold_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

struct flair_tile_fold_frag_in
{
    float2 flair_vUv [[user(locn0)]];
    float4 flair_vColor [[user(locn1)]];
    float4 flair_vData [[user(locn2)]];
};

static inline __attribute__((always_inline))
void mainSprite(thread float4& fragColor, thread const FlairFragment& frag, texture2d<float> uImage, sampler uImageSmplr)
{
    float4 tex = uImage.sample(uImageSmplr, frag.uv);
    fragColor = float4(tex.xyz * frag.color.xyz, tex.w * frag.color.w);
}

fragment flair_tile_fold_frag_out flair_tile_fold_frag(flair_tile_fold_frag_in in [[stage_in]], constant FlairUniforms& _79 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], sampler uImageSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_tile_fold_frag_out out = {};
    float4 flair_color = float4(0.0);
    FlairFragment frag;
    frag.uv = in.flair_vUv;
    frag.color = in.flair_vColor;
    frag.data = in.flair_vData;
    float _87;
    if (_79.flair_flipY > 0.5)
    {
        _87 = gl_FragCoord.y;
    }
    else
    {
        _87 = _79.iResolution[1u] - gl_FragCoord.y;
    }
    frag.fragCoord = float2(gl_FragCoord.x, _87);
    FlairFragment param_1 = frag;
    float4 param;
    mainSprite(param, param_1, uImage, uImageSmplr);
    flair_color = param;
    out.flair_FragColor = float4(flair_color.xyz, fast::clamp(flair_color.w, 0.0, 1.0));
    return out;
}

