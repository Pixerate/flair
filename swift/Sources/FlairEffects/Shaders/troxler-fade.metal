// flair-metal-hash: 41bc17de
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
    float3 uBackground;
    float3 uColourA;
    float3 uColourB;
    float3 uColourC;
    packed_float3 uCross;
    int uBlobs;
    float uRadius;
    float uBlobSize;
    float uStrength;
    uint uOneColour;
    float uBackgroundAlpha;
};

struct flair_troxler_fade_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
void flair_opaqueImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _41)
{
    float px = 1.0 / _41.iResolution[1u];
    float2 p = (fragCoord - (float2(_41.iResolution[0], _41.iResolution[1]) * 0.5)) * px;
    float3 col = _41.uBackground;
    float n = float(_41.uBlobs);
    int _113;
    float3 _127;
    float3 _137;
    for (int i = 0; i < 12; i++)
    {
        if (i >= _41.uBlobs)
        {
            break;
        }
        float a = ((float(i) / n) * 6.28318023681640625) + 0.300000011920928955078125;
        float2 c = float2(cos(a), sin(a)) * _41.uRadius;
        if (_41.uOneColour != 0u)
        {
            _113 = 0;
        }
        else
        {
            _113 = i - (3 * (i / 3));
        }
        int which = _113;
        if (which == 0)
        {
            _127 = _41.uColourA;
        }
        else
        {
            if (which == 1)
            {
                _137 = _41.uColourB;
            }
            else
            {
                _137 = _41.uColourC;
            }
            _127 = _137;
        }
        float3 tint = _127;
        float d = length(p - c);
        col = mix(col, tint, float3(_41.uStrength * exp(((-d) * d) / ((2.0 * _41.uBlobSize) * _41.uBlobSize))));
    }
    float2 q = abs(p);
    float arm = 0.01200000010430812835693359375;
    float thick = 0.002199999988079071044921875;
    float plus = fast::max(step(q.x, thick) * step(q.y, arm), step(q.y, thick) * step(q.x, arm));
    fragColor = float4(mix(col, float3(_41.uCross), float3(plus)), 1.0);
}

static inline __attribute__((always_inline))
float4 flair_backgroundOpacity(thread const float4& c, thread const float3& bg, thread const float& opacity)
{
    if (opacity >= 1.0)
    {
        return c;
    }
    float3 d = fast::clamp(c.xyz, float3(0.0), float3(1.0)) - bg;
    float3 room = mix(bg, float3(1.0) - bg, step(float3(0.0), d));
    float3 k = abs(d) / fast::max(room, float3(9.9999997473787516355514526367188e-05));
    float a = fast::clamp(fast::max(k.x, fast::max(k.y, k.z)), 0.0, 1.0);
    float3 _262;
    if (a > 0.0)
    {
        _262 = bg + (d / float3(a));
    }
    else
    {
        _262 = bg;
    }
    float3 fg = _262;
    float alpha = a + (opacity * (1.0 - a));
    float3 _284;
    if (alpha > 0.0)
    {
        _284 = ((fg * a) + ((bg * opacity) * (1.0 - a))) / float3(alpha);
    }
    else
    {
        _284 = bg;
    }
    float3 col = _284;
    return float4(col, alpha * c.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _41)
{
    float2 param_1 = fragCoord;
    float4 param;
    flair_opaqueImage(param, param_1, _41);
    fragColor = param;
    float4 param_2 = fragColor;
    float3 param_3 = _41.uBackground;
    float param_4 = _41.uBackgroundAlpha;
    fragColor = flair_backgroundOpacity(param_2, param_3, param_4);
}

fragment flair_troxler_fade_frag_out flair_troxler_fade_frag(constant FlairUniforms& _41 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_troxler_fade_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _342;
    if (_41.flair_flipY > 0.5)
    {
        _342 = _41.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _342 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _342);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _41);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

