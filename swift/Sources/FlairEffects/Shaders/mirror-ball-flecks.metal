// flair-metal-hash: 4c012029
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
    packed_float3 uBackground;
    float uBackgroundAlpha;
    float3 uColorA;
    float3 uColorB;
    packed_float3 uColorC;
    float uFleckSize;
    float uDensity;
    float uSpeed;
    float uBrightness;
    float uHaze;
};

struct flair_mirror_ball_flecks_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float3 discoColor(thread const float& idx, constant FlairUniforms& _168)
{
    float m = mod(floor(idx), 3.0);
    if (m < 0.5)
    {
        return _168.uColorA;
    }
    if (m < 1.5)
    {
        return _168.uColorB;
    }
    return float3(_168.uColorC);
}

static inline __attribute__((always_inline))
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
}

static inline __attribute__((always_inline))
float vnoise(thread const float2& p)
{
    float2 i = floor(p);
    float2 f = fract(p);
    float2 u = (f * f) * (float2(3.0) - (f * 2.0));
    float2 param = i;
    float a = hash12(param);
    float2 param_1 = i + float2(1.0, 0.0);
    float b = hash12(param_1);
    float2 param_2 = i + float2(0.0, 1.0);
    float c = hash12(param_2);
    float2 param_3 = i + float2(1.0);
    float d = hash12(param_3);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _168)
{
    float2 p = (fragCoord - (float2(_168.iResolution[0], _168.iResolution[1]) * 0.5)) / float2(_168.iResolution[1u]);
    float t = _168.iTime * _168.uSpeed;
    float3 col = float3(_168.uBackground) * _168.uBackgroundAlpha;
    float3 flecks = float3(0.0);
    float lightAlpha = 0.0;
    for (int layer = 0; layer < 3; layer++)
    {
        float fl = float(layer);
        float scale = _168.uDensity * (0.7200000286102294921875 + (fl * 0.2800000011920928955078125));
        float dir = (layer == 1) ? (-0.85000002384185791015625) : 1.0;
        float2 sp = float2((precise::atan2(p.x, 0.85000002384185791015625 - (p.y * 0.4199999868869781494140625)) * 1.4500000476837158203125) + (((t * 0.3400000035762786865234375) * dir) * (0.800000011920928955078125 + (fl * 0.25))), ((p.y - 0.119999997317790985107421875) + (fl * 0.070000000298023223876953125)) / (0.62000000476837158203125 + (0.319999992847442626953125 * dot(p, p)))) * scale;
        float2 cell = floor(sp);
        float2 f = fract(sp) - float2(0.5);
        float2 param = cell + float2(fl * 23.700000762939453125);
        float2 h = hash22(param);
        float keep = step(0.319999992847442626953125, h.x);
        float2 q = f - ((h - float2(0.5)) * 0.2800000011920928955078125);
        float s = _168.uFleckSize * (0.2800000011920928955078125 + (0.180000007152557373046875 * h.y));
        float2 halfExt = float2(s * 1.17999994754791259765625, s * 0.819999992847442626953125);
        float boxD = length(fast::max(abs(q) - halfExt, float2(0.0)));
        float core = exp(((-boxD) * boxD) * 95.0);
        float halo = (exp(((-boxD) * boxD) * 14.0) * 0.3499999940395355224609375) * _168.uHaze;
        float shimmer = 0.60000002384185791015625 + (0.4000000059604644775390625 * sin(((t * 2.7999999523162841796875) + (h.y * 19.0)) + (cell.x * 0.800000011920928955078125)));
        float layerWeight = ((1.0 - (fl * 0.180000007152557373046875)) * keep) * shimmer;
        float param_1 = (floor(h.y * 3.0) + cell.y) + fl;
        float3 fc = discoColor(param_1, _168);
        float w = (core + halo) * layerWeight;
        flecks += (fc * w);
        lightAlpha += (((core * 0.89999997615814208984375) + (halo * 0.5)) * layerWeight);
    }
    float2 param_2 = (p * 2.7999999523162841796875) + float2(t * 0.1500000059604644775390625, (-t) * 0.07999999821186065673828125);
    float fog = vnoise(param_2);
    float3 hazeCol = ((mix(_168.uColorA, _168.uColorB, float3(0.5 + (0.5 * p.x))) * fog) * 0.07999999821186065673828125) * _168.uHaze;
    float3 added = ((flecks * 0.7200000286102294921875) + hazeCol) * _168.uBrightness;
    col += added;
    lightAlpha = fast::clamp(((lightAlpha * 0.7200000286102294921875) * _168.uBrightness) + ((fog * 0.0500000007450580596923828125) * _168.uHaze), 0.0, 1.0);
    float a = fast::clamp(_168.uBackgroundAlpha + (lightAlpha * (1.0 - _168.uBackgroundAlpha)), 0.0, 1.0);
    fragColor = float4(col / float3(fast::max(a, 9.9999997473787516355514526367188e-05)), a);
}

fragment flair_mirror_ball_flecks_frag_out flair_mirror_ball_flecks_frag(constant FlairUniforms& _168 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_mirror_ball_flecks_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _517;
    if (_168.flair_flipY > 0.5)
    {
        _517 = _168.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _517 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _517);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _168);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

