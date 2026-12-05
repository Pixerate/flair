// flair-metal-hash: db96b8a1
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
    float2 uOrigin;
    float3 uCoin;
    float3 uShade;
    packed_float3 uShine;
    int uShape;
    int uCount;
    float uSize;
    float uPower;
    float uSpread;
    uint uAnimate;
    float uProgress;
};

struct flair_coin_shower_frag_out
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
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
}

static inline __attribute__((always_inline))
float4 over(thread const float4& acc, thread const float3& c, thread const float& a)
{
    return float4((acc.xyz * (1.0 - a)) + (c * a), (acc.w * (1.0 - a)) + a);
}

static inline __attribute__((always_inline))
float4 unpremultiply(thread const float4& acc)
{
    return float4(acc.xyz / float3(fast::max(acc.w, 9.9999997473787516355514526367188e-05)), acc.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _146)
{
    float _153;
    if (_146.uAnimate != 0u)
    {
        _153 = fract(_146.iTime / 2.7999999523162841796875) / 0.89999997615814208984375;
    }
    else
    {
        _153 = fast::clamp(_146.uProgress, 0.0, 1.0);
    }
    float t = _153;
    if (t > 1.0)
    {
        fragColor = float4(0.0);
        return;
    }
    float age = t * 2.400000095367431640625;
    float px = 1.5 / _146.iResolution[1u];
    float2 p = (fragCoord - (_146.uOrigin * float2(_146.iResolution[0], _146.iResolution[1]))) / float2(_146.iResolution[1u]);
    float R = 0.0280000008642673492431640625 * _146.uSize;
    float2 rel = p + float2(0.0, (0.949999988079071044921875 * age) * age);
    if (length(rel) > ((((1.35000002384185791015625 * _146.uPower) * age) + R) + px))
    {
        fragColor = float4(0.0);
        return;
    }
    float4 acc = float4(0.0);
    int n = clamp(_146.uCount, 4, 40);
    float _411;
    float _511;
    for (int i = 0; i < 40; i++)
    {
        if (i >= n)
        {
            break;
        }
        float fi = float(i);
        float2 param = float2((fi * 3.1700000762939453125) + 1.0, 5.30000019073486328125);
        float2 h = hash22(param);
        float2 param_1 = float2(fi, 8.80000019073486328125);
        float a = age - (0.20000000298023223876953125 * hash12(param_1));
        if (a <= 0.0)
        {
            continue;
        }
        float ang = 1.57079994678497314453125 + ((h.x - 0.5) * _146.uSpread);
        float2 v = (float2(cos(ang), sin(ang)) * _146.uPower) * (0.75 + (0.60000002384185791015625 * h.y));
        float2 c = (v * a) - float2(0.0, (0.949999988079071044921875 * a) * a);
        float2 d = p - c;
        bool _334 = abs(d.x) > (R + px);
        bool _345;
        if (!_334)
        {
            _345 = abs(d.y) > (R + px);
        }
        else
        {
            _345 = _334;
        }
        if (_345)
        {
            continue;
        }
        float spin = cos((a * (7.0 + (6.0 * h.x))) + (h.y * 6.28318023681640625));
        float wide = fast::max(abs(spin), 0.14000000059604644775390625);
        float lean = (h.x - 0.5) * 0.89999997615814208984375;
        d = float2((d.x * cos(lean)) + (d.y * sin(lean)), ((-d.x) * sin(lean)) + (d.y * cos(lean)));
        float2 q = float2(d.x / wide, d.y);
        if (_146.uShape == 1)
        {
            _411 = (abs(q.x) + (abs(q.y) * 0.7200000286102294921875)) * 0.86000001430511474609375;
        }
        else
        {
            _411 = length(q);
        }
        float dist = _411;
        float edge = px / wide;
        float body = smoothstep(R + edge, R - edge, dist);
        if (body <= 0.0)
        {
            continue;
        }
        float fadeIn = smoothstep(0.0, 0.0599999986588954925537109375, a);
        float3 col = mix(_146.uCoin, _146.uShade, float3(smoothstep(R * 0.660000026226043701171875, R * 0.800000011920928955078125, dist)));
        col = mix(col, _146.uShade, float3((0.449999988079071044921875 * smoothstep(R * 0.37999999523162841796875, R * 0.300000011920928955078125, dist)) * step(0.5, float(_146.uShape == 0))));
        col = mix(col, _146.uCoin, float3(smoothstep(R * 0.300000011920928955078125, R * 0.2199999988079071044921875, dist) * step(0.5, float(_146.uShape == 0))));
        if (_146.uShape == 1)
        {
            _511 = 0.3499999940395355224609375 * step(0.0, q.x * q.y);
        }
        else
        {
            _511 = 0.0;
        }
        float facet = _511;
        col = mix(col, float3(_146.uShine), float3(fast::clamp(facet + ((0.75 * powr(abs(spin), 6.0)) * smoothstep(R * 0.89999997615814208984375, 0.0, length(q - (float2(-0.300000011920928955078125, 0.300000011920928955078125) * R)))), 0.0, 1.0)));
        col = mix(col, _146.uShade, float3(0.5 * (1.0 - smoothstep(0.14000000059604644775390625, 0.4000000059604644775390625, abs(spin)))));
        float4 param_2 = acc;
        float3 param_3 = col;
        float param_4 = body * fadeIn;
        acc = over(param_2, param_3, param_4);
    }
    float4 param_5 = acc;
    fragColor = unpremultiply(param_5);
}

fragment flair_coin_shower_frag_out flair_coin_shower_frag(constant FlairUniforms& _146 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_coin_shower_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _585;
    if (_146.flair_flipY > 0.5)
    {
        _585 = _146.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _585 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _585);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _146);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

