// flair-metal-hash: 2144243d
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
    float3 uLight;
    float2 uSource;
    float uRays;
    float uSpeed;
    float uStrength;
    float uBackgroundAlpha;
};

struct flair_god_rays_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
}

static inline __attribute__((always_inline))
float vnoiseP(thread const float2& p, thread const float2& period)
{
    float2 i = floor(p);
    float2 f = fract(p);
    float2 u = (f * f) * (float2(3.0) - (f * 2.0));
    float2 param = mod(i, period);
    float a = hash12(param);
    float2 param_1 = mod(i + float2(1.0, 0.0), period);
    float b = hash12(param_1);
    float2 param_2 = mod(i + float2(0.0, 1.0), period);
    float c = hash12(param_2);
    float2 param_3 = mod(i + float2(1.0), period);
    float d = hash12(param_3);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

static inline __attribute__((always_inline))
void flair_opaqueImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _145)
{
    float2 p = (fragCoord - (float2(_145.iResolution[0], _145.iResolution[1]) * 0.5)) / float2(_145.iResolution[1u]);
    float2 d = p - ((_145.uSource * float2(_145.iResolution[0u] / _145.iResolution[1u], 1.0)) * 0.5);
    float a = precise::atan2(d.x, -d.y);
    float r = length(d);
    float phase = (_145.iTime * (_145.uSpeed / 0.300000011920928955078125)) / 8.0;
    float2 param = float2(a * _145.uRays, phase * 3.0);
    float2 param_1 = float2(4096.0, 3.0);
    float2 param_2 = float2((a * _145.uRays) * 2.2999999523162841796875, (-phase) * 4.0);
    float2 param_3 = float2(4096.0, 4.0);
    float rays = (vnoiseP(param, param_1) * 0.60000002384185791015625) + (vnoiseP(param_2, param_3) * 0.4000000059604644775390625);
    rays = powr(rays, 2.0) * smoothstep(1.60000002384185791015625, 0.0, r);
    float glow = exp((-r) * 4.0);
    float3 col = _145.uBackground + ((_145.uLight * ((rays * 0.89999997615814208984375) + (glow * 0.800000011920928955078125))) * _145.uStrength);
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
    float3 _310;
    if (a > 0.0)
    {
        _310 = bg + (d / float3(a));
    }
    else
    {
        _310 = bg;
    }
    float3 fg = _310;
    float alpha = a + (opacity * (1.0 - a));
    float3 _332;
    if (alpha > 0.0)
    {
        _332 = ((fg * a) + ((bg * opacity) * (1.0 - a))) / float3(alpha);
    }
    else
    {
        _332 = bg;
    }
    float3 col = _332;
    return float4(col, alpha * c.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _145)
{
    float2 param_1 = fragCoord;
    float4 param;
    flair_opaqueImage(param, param_1, _145);
    fragColor = param;
    float4 param_2 = fragColor;
    float3 param_3 = _145.uBackground;
    float param_4 = _145.uBackgroundAlpha;
    fragColor = flair_backgroundOpacity(param_2, param_3, param_4);
}

fragment flair_god_rays_frag_out flair_god_rays_frag(constant FlairUniforms& _145 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_god_rays_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _390;
    if (_145.flair_flipY > 0.5)
    {
        _390 = _145.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _390 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _390);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _145);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

