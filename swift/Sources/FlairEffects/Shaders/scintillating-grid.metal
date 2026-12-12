// flair-metal-hash: d0177cac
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
    float3 uBackground;
    float3 uLine;
    packed_float3 uDisc;
    float uCells;
    float uLineWidth;
    float uDiscSize;
    float uAngle;
    float uDrift;
    float uBackgroundAlpha;
};

struct flair_scintillating_grid_frag_out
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
void flair_opaqueImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _63)
{
    float t = (_63.iTime * 6.28318023681640625) / 12.0;
    float param = radians(_63.uAngle);
    float2 p = (rot(param) * ((fragCoord - (float2(_63.iResolution[0], _63.iResolution[1]) * 0.5)) / float2(_63.iResolution[1u]))) * _63.uCells;
    p += ((float2(sin(t), cos(t)) * _63.uDrift) * 0.800000011920928955078125);
    float px = _63.uCells / _63.iResolution[1u];
    float2 f = abs(fract(p) - float2(0.5));
    float toLine = fast::min(0.5 - f.x, 0.5 - f.y);
    float line = 1.0 - smoothstep((0.5 * _63.uLineWidth) - px, (0.5 * _63.uLineWidth) + px, toLine);
    float toCrossing = length(float2(0.5) - f);
    float disc = (1.0 - smoothstep(_63.uDiscSize - px, _63.uDiscSize + px, toCrossing)) * step(0.001000000047497451305389404296875, _63.uDiscSize);
    float3 col = mix(_63.uBackground, _63.uLine, float3(line));
    col = mix(col, float3(_63.uDisc), float3(disc));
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
    float3 _238;
    if (a > 0.0)
    {
        _238 = bg + (d / float3(a));
    }
    else
    {
        _238 = bg;
    }
    float3 fg = _238;
    float alpha = a + (opacity * (1.0 - a));
    float3 _260;
    if (alpha > 0.0)
    {
        _260 = ((fg * a) + ((bg * opacity) * (1.0 - a))) / float3(alpha);
    }
    else
    {
        _260 = bg;
    }
    float3 col = _260;
    return float4(col, alpha * c.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _63)
{
    float2 param_1 = fragCoord;
    float4 param;
    flair_opaqueImage(param, param_1, _63);
    fragColor = param;
    float4 param_2 = fragColor;
    float3 param_3 = _63.uBackground;
    float param_4 = _63.uBackgroundAlpha;
    fragColor = flair_backgroundOpacity(param_2, param_3, param_4);
}

fragment flair_scintillating_grid_frag_out flair_scintillating_grid_frag(constant FlairUniforms& _63 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_scintillating_grid_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _318;
    if (_63.flair_flipY > 0.5)
    {
        _318 = _63.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _318 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _318);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _63);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

