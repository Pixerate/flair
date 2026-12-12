// flair-metal-hash: d9f87ca5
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
    float3 uFill;
    float3 uDark;
    packed_float3 uLight;
    int uRings;
    float uSquare;
    float uEdge;
    float uTilt;
    float uZoom;
    float uSeconds;
    float uBackgroundAlpha;
};

struct flair_pinna_rings_frag_out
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
    float zoom = 1.0 + (_63.uZoom * sin((_63.iTime * 6.28318023681640625) / _63.uSeconds));
    float px = 1.0 / (_63.iResolution[1u] * zoom);
    float2 p = (fragCoord - (float2(_63.iResolution[0], _63.iResolution[1]) * 0.5)) * px;
    float r = length(p);
    float a = precise::atan2(p.y, p.x);
    float gap = _63.uSquare * 2.599999904632568359375;
    float k = fast::clamp(floor(((r - 0.20000000298023223876953125) / gap) + 0.5), 0.0, float(_63.uRings - 1));
    float rk = 0.20000000298023223876953125 + (k * gap);
    float n = floor((6.28318023681640625 * rk) / (_63.uSquare * 1.60000002384185791015625));
    float ac = (floor(((a / 6.28318023681640625) * n) + 0.5) / n) * 6.28318023681640625;
    float2 e = float2(cos(ac), sin(ac));
    float param = radians(_63.uTilt);
    float2 q = rot(param) * float2(dot(p - (e * rk), e), dot(p - (e * rk), float2(-e.y, e.x)));
    float h = 0.5 * _63.uSquare;
    float inside = 1.0 - smoothstep(h - px, h + px, fast::max(abs(q.x), abs(q.y)));
    float s = (mod(k, 2.0) < 0.5) ? 1.0 : (-1.0);
    float toDark = fast::min(h - q.x, h - (s * q.y));
    float toLight = fast::min(h + q.x, h + (s * q.y));
    float band = _63.uEdge * _63.uSquare;
    float3 col = _63.uFill;
    col = mix(col, _63.uDark, float3((1.0 - smoothstep(band - px, band + px, toDark)) * step(toDark, toLight)));
    col = mix(col, float3(_63.uLight), float3((1.0 - smoothstep(band - px, band + px, toLight)) * step(toLight, toDark)));
    fragColor = float4(mix(_63.uBackground, col, float3(inside)), 1.0);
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
    float3 _345;
    if (a > 0.0)
    {
        _345 = bg + (d / float3(a));
    }
    else
    {
        _345 = bg;
    }
    float3 fg = _345;
    float alpha = a + (opacity * (1.0 - a));
    float3 _367;
    if (alpha > 0.0)
    {
        _367 = ((fg * a) + ((bg * opacity) * (1.0 - a))) / float3(alpha);
    }
    else
    {
        _367 = bg;
    }
    float3 col = _367;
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

fragment flair_pinna_rings_frag_out flair_pinna_rings_frag(constant FlairUniforms& _63 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_pinna_rings_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _425;
    if (_63.flair_flipY > 0.5)
    {
        _425 = _63.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _425 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _425);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _63);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

