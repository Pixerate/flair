// flair-metal-hash: a157b10e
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
    uint uAnimate;
    float uProgress;
    float uArc;
    float uFlip;
    uint uBackMirror;
    float uPerspective;
    float uPixelCoords;
    float uGlow;
    float3 uTint;
};

struct flair_sprite_morph_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

struct flair_sprite_morph_frag_in
{
    float2 flair_vUv [[user(locn0)]];
    float4 flair_vColor [[user(locn1)]];
    float4 flair_vData [[user(locn2)]];
};

static inline __attribute__((always_inline))
void mainSprite(thread float4& fragColor, thread const FlairFragment& frag, texture2d<float> uAtlas, sampler uAtlasSmplr, constant FlairUniforms& _63)
{
    float4 tex = uAtlas.sample(uAtlasSmplr, frag.uv);
    float edge = fast::min(fast::min(frag.data.x, 1.0 - frag.data.x), fast::min(frag.data.y, 1.0 - frag.data.y));
    float rim = smoothstep(0.07999999821186065673828125, 0.0, edge) * _63.uGlow;
    float3 rgb = (tex.xyz * frag.color.xyz) + (frag.color.xyz * rim);
    float a = fast::clamp(tex.w * frag.color.w, 0.0, 1.0);
    fragColor = float4(rgb, a);
}

fragment flair_sprite_morph_frag_out flair_sprite_morph_frag(flair_sprite_morph_frag_in in [[stage_in]], constant FlairUniforms& _63 [[buffer(0)]], texture2d<float> uAtlas [[texture(1)]], sampler uAtlasSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_sprite_morph_frag_out out = {};
    float4 flair_color = float4(0.0);
    FlairFragment frag;
    frag.uv = in.flair_vUv;
    frag.color = in.flair_vColor;
    frag.data = in.flair_vData;
    float _123;
    if (_63.flair_flipY > 0.5)
    {
        _123 = gl_FragCoord.y;
    }
    else
    {
        _123 = _63.iResolution[1u] - gl_FragCoord.y;
    }
    frag.fragCoord = float2(gl_FragCoord.x, _123);
    FlairFragment param_1 = frag;
    float4 param;
    mainSprite(param, param_1, uAtlas, uAtlasSmplr, _63);
    flair_color = param;
    out.flair_FragColor = float4(flair_color.xyz, fast::clamp(flair_color.w, 0.0, 1.0));
    return out;
}

