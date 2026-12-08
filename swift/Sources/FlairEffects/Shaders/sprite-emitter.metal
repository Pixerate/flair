// flair-metal-hash: f454843b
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
    uint uHasAtlas;
    int uStyle;
    int uCount;
    float uGravity;
    float uDrag;
    float uSway;
    float uSpin;
    float uSpeed;
    float uSize;
    float3 uColorA;
    float3 uColorB;
    float3 uColorC;
};

struct flair_sprite_emitter_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

struct flair_sprite_emitter_frag_in
{
    float2 flair_vUv [[user(locn0)]];
    float4 flair_vColor [[user(locn1)]];
    float4 flair_vData [[user(locn2)]];
};

static inline __attribute__((always_inline))
void mainSprite(thread float4& fragColor, thread const FlairFragment& frag, constant FlairUniforms& _28, texture2d<float> uAtlas, sampler uAtlasSmplr)
{
    if (_28.uHasAtlas != 0u)
    {
        float4 tex = uAtlas.sample(uAtlasSmplr, frag.uv);
        fragColor = float4(tex.xyz * frag.color.xyz, fast::clamp(tex.w * frag.color.w, 0.0, 1.0));
        return;
    }
    float2 p = (frag.data.xy * 2.0) - float2(1.0);
    float alpha = 0.0;
    if (_28.uStyle == 0)
    {
        float2 d = abs(p) - float2(0.7799999713897705078125, 0.4799999892711639404296875);
        float dist = length(fast::max(d, float2(0.0))) + fast::min(fast::max(d.x, d.y), 0.0);
        alpha = 1.0 - smoothstep(-0.07999999821186065673828125, 0.0599999986588954925537109375, dist);
    }
    else
    {
        if (_28.uStyle == 1)
        {
            float dist_1 = length(p * float2(1.0, 1.7999999523162841796875));
            alpha = exp(((-dist_1) * dist_1) * 4.5);
        }
        else
        {
            float2 q = p * float2(1.10000002384185791015625, 1.35000002384185791015625);
            q.x += ((0.180000007152557373046875 * q.y) * q.y);
            float dist_2 = length(q) - 0.7200000286102294921875;
            alpha = 1.0 - smoothstep(-0.07999999821186065673828125, 0.0599999986588954925537109375, dist_2);
        }
    }
    fragColor = float4(frag.color.xyz, fast::clamp(alpha * frag.color.w, 0.0, 1.0));
}

fragment flair_sprite_emitter_frag_out flair_sprite_emitter_frag(flair_sprite_emitter_frag_in in [[stage_in]], constant FlairUniforms& _28 [[buffer(0)]], texture2d<float> uAtlas [[texture(1)]], sampler uAtlasSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_sprite_emitter_frag_out out = {};
    float4 flair_color = float4(0.0);
    FlairFragment frag;
    frag.uv = in.flair_vUv;
    frag.color = in.flair_vColor;
    frag.data = in.flair_vData;
    float _195;
    if (_28.flair_flipY > 0.5)
    {
        _195 = gl_FragCoord.y;
    }
    else
    {
        _195 = _28.iResolution[1u] - gl_FragCoord.y;
    }
    frag.fragCoord = float2(gl_FragCoord.x, _195);
    FlairFragment param_1 = frag;
    float4 param;
    mainSprite(param, param_1, _28, uAtlas, uAtlasSmplr);
    flair_color = param;
    out.flair_FragColor = float4(flair_color.xyz, fast::clamp(flair_color.w, 0.0, 1.0));
    return out;
}

