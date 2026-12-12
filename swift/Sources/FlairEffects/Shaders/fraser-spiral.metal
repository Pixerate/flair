// flair-metal-hash: 9a8beedc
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
    float3 uGroundA;
    float3 uGroundB;
    packed_float3 uTrace;
    float uRings;
    float uDensity;
    float uCord;
    float uTwist;
    float uSpin;
    uint uTraceRing;
};

struct flair_fraser_spiral_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float checkerW(thread const float2& p, thread float2& w)
{
    w = fast::max(w, float2(9.9999997473787516355514526367188e-05));
    float2 i = ((abs(fract((p - (w * 0.5)) * 0.5) - float2(0.5)) - abs(fract((p + (w * 0.5)) * 0.5) - float2(0.5))) * 2.0) / w;
    return 0.5 - ((0.5 * i.x) * i.y);
}

static inline __attribute__((always_inline))
float bandW(thread const float& v, thread const float& duty, thread const float& w)
{
    float e = fast::max(w, 9.9999997473787516355514526367188e-05) * 0.75;
    float x = abs(fract(v) - 0.5);
    float b = 1.0 - smoothstep((0.5 * duty) - e, (0.5 * duty) + e, x);
    return mix(b, duty, smoothstep(0.20000000298023223876953125, 0.449999988079071044921875, w));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _112)
{
    float px = 1.0 / _112.iResolution[1u];
    float2 p = (fragCoord - (float2(_112.iResolution[0], _112.iResolution[1]) * 0.5)) * px;
    float r = fast::max(length(p), px);
    float a = (precise::atan2(p.y, p.x) / 6.28318023681640625) + (_112.iTime * _112.uSpin);
    float wa = px / (6.28318023681640625 * r);
    float wl = px / r;
    float lr = log(r);
    float2 param = float2((a * 16.0) + (lr * 3.0), lr * 3.0);
    float2 param_1 = float2((16.0 * wa) + (3.0 * wl), 3.0 * wl);
    float _189 = checkerW(param, param_1);
    float3 col = mix(_112.uGroundA, _112.uGroundB, float3(_189));
    float spacing = (0.5 * length(float2(_112.iResolution[0u] * px, 1.0))) / _112.uRings;
    float k = floor((r / spacing) + 0.5);
    float halfCord = (0.5 * spacing) * _112.uCord;
    float dr = (r - (k * spacing)) / halfCord;
    float cord = (1.0 - smoothstep(1.0 - (px / halfCord), 1.0 + (px / halfCord), abs(dr))) * step(0.5, k);
    float n = fast::max(6.0, floor(((_112.uDensity * k) * spacing) * 2.0));
    float v = (a * n) + ((dr * _112.uTwist) * 0.5);
    float param_2 = v;
    float param_3 = 0.5;
    float param_4 = (n * wa) + (((abs(_112.uTwist) * 0.5) * px) / halfCord);
    float3 rope = mix(_112.uPaper, _112.uInk, float3(bandW(param_2, param_3, param_4)));
    col = mix(col, rope, float3(cord));
    if (_112.uTraceRing != 0u)
    {
        float ring = floor(_112.uRings * 0.5);
        float along = fract((a - (_112.iTime * _112.uSpin)) + 0.25);
        float drawn = fract(_112.iTime / 6.0);
        col = mix(col, float3(_112.uTrace), float3(((0.85000002384185791015625 * cord) * step(abs(k - ring), 0.5)) * step(along, drawn)));
    }
    fragColor = float4(col, 1.0);
}

fragment flair_fraser_spiral_frag_out flair_fraser_spiral_frag(constant FlairUniforms& _112 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_fraser_spiral_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _361;
    if (_112.flair_flipY > 0.5)
    {
        _361 = _112.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _361 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _361);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _112);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

