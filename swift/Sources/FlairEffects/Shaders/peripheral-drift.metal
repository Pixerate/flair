// flair-metal-hash: 4838356f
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
    float3 uInk;
    float3 uLow;
    float3 uPaper;
    packed_float3 uHigh;
    float uDiscs;
    float uSize;
    float uRings;
    float uSegments;
    float uSpin;
    float uBackgroundAlpha;
};

struct flair_peripheral_drift_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float3 steps(thread const float& v, thread const float& w, constant FlairUniforms& _48)
{
    float f = fract(v);
    float3 c = mix(float3(_48.uHigh), _48.uInk, float3(smoothstep(-w, w, f)));
    c = mix(c, _48.uLow, float3(smoothstep(0.1500000059604644775390625 - w, 0.1500000059604644775390625 + w, f)));
    c = mix(c, _48.uPaper, float3(smoothstep(0.5 - w, 0.5 + w, f)));
    c = mix(c, float3(_48.uHigh), float3(smoothstep(0.64999997615814208984375 - w, 0.64999997615814208984375 + w, f)));
    c = mix(c, _48.uInk, float3(smoothstep(1.0 - w, 1.0 + w, f)));
    float3 average = (((_48.uInk * 0.1500000059604644775390625) + (_48.uLow * 0.3499999940395355224609375)) + (_48.uPaper * 0.1500000059604644775390625)) + (float3(_48.uHigh) * 0.3499999940395355224609375);
    return mix(c, average, float3(smoothstep(0.100000001490116119384765625, 0.300000011920928955078125, w)));
}

static inline __attribute__((always_inline))
void flair_opaqueImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _48)
{
    float cellPx = _48.iResolution[1u] / _48.uDiscs;
    float2 p = (fragCoord - (float2(_48.iResolution[0], _48.iResolution[1]) * 0.5)) / float2(cellPx);
    float2 cell = floor(p + float2(0.5));
    float2 q = p - cell;
    float r = (length(q) * 2.0) / _48.uSize;
    float turn = (mod(cell.x + cell.y, 2.0) < 0.5) ? 1.0 : (-1.0);
    float segments = floor(_48.uSegments);
    float a = (precise::atan2(q.y, q.x) / 6.28318023681640625) * turn;
    float ring = floor(fast::min(r, 0.999000012874603271484375) * _48.uRings);
    float v = ((a * segments) + (0.5 * mod(ring, 2.0))) + ((_48.iTime * _48.uSpin) * turn);
    float w = segments / (6.28318023681640625 * fast::max(length(q) * cellPx, 0.5));
    float param = v;
    float param_1 = fast::min(w, 0.300000011920928955078125);
    float3 col = steps(param, param_1, _48);
    float edge = fwidth(r) + 9.9999997473787516355514526367188e-05;
    col = mix(col, _48.uBackground, float3(smoothstep(1.0 - edge, 1.0 + edge, r)));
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
    float3 _315;
    if (a > 0.0)
    {
        _315 = bg + (d / float3(a));
    }
    else
    {
        _315 = bg;
    }
    float3 fg = _315;
    float alpha = a + (opacity * (1.0 - a));
    float3 _337;
    if (alpha > 0.0)
    {
        _337 = ((fg * a) + ((bg * opacity) * (1.0 - a))) / float3(alpha);
    }
    else
    {
        _337 = bg;
    }
    float3 col = _337;
    return float4(col, alpha * c.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _48)
{
    float2 param_1 = fragCoord;
    float4 param;
    flair_opaqueImage(param, param_1, _48);
    fragColor = param;
    float4 param_2 = fragColor;
    float3 param_3 = _48.uBackground;
    float param_4 = _48.uBackgroundAlpha;
    fragColor = flair_backgroundOpacity(param_2, param_3, param_4);
}

fragment flair_peripheral_drift_frag_out flair_peripheral_drift_frag(constant FlairUniforms& _48 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_peripheral_drift_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _395;
    if (_48.flair_flipY > 0.5)
    {
        _395 = _48.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _395 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _395);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _48);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

