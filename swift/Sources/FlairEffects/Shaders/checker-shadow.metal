// flair-metal-hash: 93c863cd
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
    float3 uBackground;
    float3 uDarkSquare;
    float3 uLightSquare;
    packed_float3 uCylinder;
    float uSoftness;
    uint uReveal;
    float uSeconds;
    float uBackgroundAlpha;
};

struct flair_checker_shadow_frag_out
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
float2 toBoard(thread const float2& p)
{
    float param = 0.785398006439208984375;
    return (((rot(param) * float2(p.x, p.y / 0.60000002384185791015625)) / float2(0.85000002384185791015625)) * 5.0) + float2(2.5);
}

static inline __attribute__((always_inline))
float luma(thread const float3& c)
{
    return dot(c, float3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625));
}

static inline __attribute__((always_inline))
float segDist(thread const float2& p, thread const float2& a, thread const float2& b)
{
    float2 pa = p - a;
    float2 ba = b - a;
    return length(pa - (ba * fast::clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)));
}

static inline __attribute__((always_inline))
float2 toFrame(thread const float2& b)
{
    float param = -0.785398006439208984375;
    float2 q = rot(param) * (((b - float2(2.5)) * 0.85000002384185791015625) / float2(5.0));
    return float2(q.x, q.y * 0.60000002384185791015625);
}

static inline __attribute__((always_inline))
void flair_opaqueImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _153)
{
    float px = 1.0 / _153.iResolution[1u];
    float2 p = ((fragCoord - (float2(_153.iResolution[0], _153.iResolution[1]) * 0.5)) * px) + float2(0.0, 0.0599999986588954925537109375);
    float2 param = p;
    float2 b = toBoard(param);
    float3 col = _153.uBackground;
    bool _184 = b.x > 0.0;
    bool _190;
    if (_184)
    {
        _190 = b.x < 5.0;
    }
    else
    {
        _190 = _184;
    }
    bool _196;
    if (_190)
    {
        _196 = b.y > 0.0;
    }
    else
    {
        _196 = _190;
    }
    bool _202;
    if (_196)
    {
        _202 = b.y < 5.0;
    }
    else
    {
        _202 = _196;
    }
    if (_202)
    {
        bool light = mod(floor(b.x) + floor(b.y), 2.0) < 0.5;
        float3 _218;
        if (light)
        {
            _218 = _153.uLightSquare;
        }
        else
        {
            _218 = _153.uDarkSquare;
        }
        col = _218;
        float3 param_1 = _153.uDarkSquare;
        float3 param_2 = _153.uLightSquare;
        float s = luma(param_1) / fast::max(luma(param_2), 0.001000000047497451305389404296875);
        float2 param_3 = b;
        float2 param_4 = float2(0.300000011920928955078125, 2.7000000476837158203125);
        float2 param_5 = float2(1.89999997615814208984375, 1.10000002384185791015625);
        float d = segDist(param_3, param_4, param_5);
        float shade = smoothstep(0.75, 0.89999997615814208984375 + (_153.uSoftness * 0.60000002384185791015625), d);
        col *= mix(s, 1.0, shade);
    }
    float2 param_6 = float2(0.300000011920928955078125, 2.7000000476837158203125);
    float2 base = toFrame(param_6);
    float cw = 0.07500000298023223876953125;
    float ch = 0.2800000011920928955078125;
    float2 c = p - base;
    float body = (step(abs(c.x), cw) * step(0.0, c.y)) * step(c.y, ch);
    float bottom = step(length(c / float2(cw, cw * 0.3499999940395355224609375)), 1.0);
    float top = step(length((c - float2(0.0, ch)) / float2(cw, cw * 0.3499999940395355224609375)), 1.0);
    float shading = 0.449999988079071044921875 + (0.550000011920928955078125 * fast::clamp(cos(((c.x / cw) * 1.2999999523162841796875) + 0.60000002384185791015625), 0.0, 1.0));
    col = mix(col, float3(_153.uCylinder) * shading, float3(fast::max(body, bottom)));
    col = mix(col, float3(_153.uCylinder) * 1.25, float3(top));
    if (_153.uReveal != 0u)
    {
        float tt = mod(_153.iTime, _153.uSeconds) / _153.uSeconds;
        float show = smoothstep(0.449999988079071044921875, 0.550000011920928955078125, tt) - smoothstep(0.85000002384185791015625, 0.949999988079071044921875, tt);
        float2 param_7 = float2(4.5, 3.5);
        float2 param_8 = float2(1.5);
        float2 param_9 = p;
        float2 param_10 = toFrame(param_7);
        float2 param_11 = toFrame(param_8);
        float d_1 = segDist(param_9, param_10, param_11);
        float bar = 1.0 - smoothstep(0.01200000010430812835693359375, 0.01200000010430812835693359375 + px, d_1);
        col = mix(col, _153.uDarkSquare, float3(bar * show));
    }
    fragColor = float4(col, 1.0);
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
    float3 _454;
    if (a > 0.0)
    {
        _454 = bg + (d / float3(a));
    }
    else
    {
        _454 = bg;
    }
    float3 fg = _454;
    float alpha = a + (opacity * (1.0 - a));
    float3 _476;
    if (alpha > 0.0)
    {
        _476 = ((fg * a) + ((bg * opacity) * (1.0 - a))) / float3(alpha);
    }
    else
    {
        _476 = bg;
    }
    float3 col = _476;
    return float4(col, alpha * c.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _153)
{
    float2 param_1 = fragCoord;
    float4 param;
    flair_opaqueImage(param, param_1, _153);
    fragColor = param;
    float4 param_2 = fragColor;
    float3 param_3 = _153.uBackground;
    float param_4 = _153.uBackgroundAlpha;
    fragColor = flair_backgroundOpacity(param_2, param_3, param_4);
}

fragment flair_checker_shadow_frag_out flair_checker_shadow_frag(constant FlairUniforms& _153 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_checker_shadow_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _534;
    if (_153.flair_flipY > 0.5)
    {
        _534 = _153.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _534 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _534);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _153);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

