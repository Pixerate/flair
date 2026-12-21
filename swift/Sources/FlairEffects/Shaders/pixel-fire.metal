// flair-metal-hash: 186531d0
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
    float uPixel;
    float uHeight;
    float uWind;
    float uSpeed;
    float uFlicker;
    int uLevels;
    float3 uEmber;
    float3 uFlame;
    float3 uCore;
    packed_float3 uBackground;
    float uBackgroundAlpha;
};

struct flair_pixel_fire_frag_out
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
float fbmP(thread float2& p, thread float2& period, thread const int& octaves)
{
    float sum = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 8; i++)
    {
        if (i >= octaves)
        {
            break;
        }
        float2 param = p;
        float2 param_1 = period;
        sum += (amp * vnoiseP(param, param_1));
        p = (p * 2.0) + float2(13.69999980926513671875, 29.299999237060546875);
        period *= 2.0;
        amp *= 0.5;
    }
    return sum;
}

static inline __attribute__((always_inline))
float3 ramp(thread const float& t, constant FlairUniforms& _199)
{
    float3 c = mix(float3(_199.uBackground), _199.uEmber, float3(smoothstep(0.0, 0.300000011920928955078125, t)));
    c = mix(c, _199.uFlame, float3(smoothstep(0.300000011920928955078125, 0.60000002384185791015625, t)));
    c = mix(c, _199.uCore, float3(smoothstep(0.60000002384185791015625, 0.85000002384185791015625, t)));
    return mix(c, float3(1.0, 1.0, 0.939999997615814208984375), float3(smoothstep(0.85000002384185791015625, 1.0, t)));
}

static inline __attribute__((always_inline))
void flair_opaqueImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _199)
{
    float2 cell = floor(fragCoord / float2(_199.uPixel));
    float rows = fast::max(floor(_199.iResolution[1u] / _199.uPixel), 1.0);
    float t = _199.iTime * _199.uSpeed;
    float phase = t / 4.0;
    float y = cell.y / rows;
    float x = ((cell.x / rows) - (((_199.uWind * y) * y) * 0.800000011920928955078125)) + ((0.20000000298023223876953125 * _199.uWind) * sin(phase * 6.283185482025146484375));
    float2 period = float2(24.0, 10.0);
    float2 param = float2(x * 7.0, (y * 4.0) - (phase * period.y));
    float2 param_1 = period;
    int param_2 = 4;
    float _318 = fbmP(param, param_1, param_2);
    float n = _318;
    float2 param_3 = cell + float2(mod(floor(t * 14.0), 56.0) * 7.309999942779541015625);
    float flick = hash12(param_3) - 0.5;
    float heat = (1.0499999523162841796875 - ((y / _199.uHeight) * (0.3499999940395355224609375 + (1.5 * n)))) + ((flick * 0.2199999988079071044921875) * _199.uFlicker);
    float levels = float(_199.uLevels);
    float lvl = fast::clamp(floor(heat * levels), 0.0, levels - 1.0);
    float param_4 = lvl / (levels - 1.0);
    fragColor = float4(ramp(param_4, _199), 1.0);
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
    float3 _424;
    if (a > 0.0)
    {
        _424 = bg + (d / float3(a));
    }
    else
    {
        _424 = bg;
    }
    float3 fg = _424;
    float alpha = a + (opacity * (1.0 - a));
    float3 _446;
    if (alpha > 0.0)
    {
        _446 = ((fg * a) + ((bg * opacity) * (1.0 - a))) / float3(alpha);
    }
    else
    {
        _446 = bg;
    }
    float3 col = _446;
    return float4(col, alpha * c.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _199)
{
    float2 param_1 = fragCoord;
    float4 param;
    flair_opaqueImage(param, param_1, _199);
    fragColor = param;
    float4 param_2 = fragColor;
    float3 param_3 = float3(_199.uBackground);
    float param_4 = _199.uBackgroundAlpha;
    fragColor = flair_backgroundOpacity(param_2, param_3, param_4);
}

fragment flair_pixel_fire_frag_out flair_pixel_fire_frag(constant FlairUniforms& _199 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_pixel_fire_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _504;
    if (_199.flair_flipY > 0.5)
    {
        _504 = _199.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _504 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _504);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _199);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

