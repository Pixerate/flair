// flair-metal-hash: 2d29d8d8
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
    float3 uColor;
    packed_float3 uCore;
    float uHeight;
    float uWidth;
    float uIntensity;
    float uSpeed;
    int uSparks;
};

struct flair_loot_beam_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float4 glow(thread const float4& acc, thread const float3& c, thread float& a)
{
    a = fast::clamp(a, 0.0, 1.0);
    return float4(acc.xyz + ((c * a) * (1.0 - (0.5 * acc.w))), acc.w + (a * (1.0 - acc.w)));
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
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float4 lit(thread const float4& acc)
{
    return float4(fast::min(acc.xyz / float3(fast::max(acc.w, 9.9999997473787516355514526367188e-05)), float3(1.0)), fast::clamp(acc.w, 0.0, 1.0));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _213)
{
    float t = _213.iTime * _213.uSpeed;
    float px = 1.5 / _213.iResolution[1u];
    float2 p = (fragCoord - (_213.uOrigin * float2(_213.iResolution[0], _213.iResolution[1]))) / float2(_213.iResolution[1u]);
    float4 acc = float4(0.0);
    float breathe = 0.85000002384185791015625 + (0.1500000059604644775390625 * sin(t * 2.400000095367431640625));
    float2 g = float2(p.x, p.y / 0.300000011920928955078125);
    float gr = length(g);
    float pool = _213.uWidth * 4.5;
    if (gr < (pool * 1.60000002384185791015625))
    {
        float4 param = acc;
        float3 param_1 = _213.uColor;
        float param_2 = ((0.60000002384185791015625 * _213.uIntensity) * breathe) * exp((-powr(gr / pool, 2.0)) * 3.0);
        float4 _302 = glow(param, param_1, param_2);
        acc = _302;
        float4 param_3 = acc;
        float3 param_4 = float3(_213.uCore);
        float param_5 = (0.699999988079071044921875 * _213.uIntensity) * smoothstep(0.01200000010430812835693359375 + px, 0.0, abs(gr - (pool * (0.550000011920928955078125 + (0.0500000007450580596923828125 * sin(t * 2.400000095367431640625))))));
        float4 _331 = glow(param_3, param_4, param_5);
        acc = _331;
    }
    bool _335 = p.y > (-0.00999999977648258209228515625);
    bool _344;
    if (_335)
    {
        _344 = p.y < _213.uHeight;
    }
    else
    {
        _344 = _335;
    }
    bool _355;
    if (_344)
    {
        _355 = abs(p.x) < (_213.uWidth * 5.0);
    }
    else
    {
        _355 = _344;
    }
    if (_355)
    {
        float h = p.y / _213.uHeight;
        float w = _213.uWidth * (1.0 - (0.449999988079071044921875 * h));
        float up = smoothstep(-0.00999999977648258209228515625, 0.0199999995529651641845703125, p.y) * powr(1.0 - h, 1.39999997615814208984375);
        float2 param_6 = float2((p.x / _213.uWidth) * 3.0, (p.y * 14.0) - (t * 3.0));
        float streak = 0.60000002384185791015625 + (0.4000000059604644775390625 * vnoise(param_6));
        float4 param_7 = acc;
        float3 param_8 = _213.uColor;
        float param_9 = (((_213.uIntensity * breathe) * up) * streak) * exp(((-abs(p.x)) / w) * 1.60000002384185791015625);
        float4 _425 = glow(param_7, param_8, param_9);
        acc = _425;
        float4 param_10 = acc;
        float3 param_11 = float3(_213.uCore);
        float param_12 = (_213.uIntensity * up) * exp(-powr(p.x / (w * 0.319999992847442626953125), 2.0));
        float4 _446 = glow(param_10, param_11, param_12);
        acc = _446;
    }
    int n = clamp(_213.uSparks, 0, 16);
    bool _460 = abs(p.x) < (pool + 0.02999999932944774627685546875);
    bool _467;
    if (_460)
    {
        _467 = p.y > (-0.02999999932944774627685546875);
    }
    else
    {
        _467 = _460;
    }
    bool _475;
    if (_467)
    {
        _475 = p.y < _213.uHeight;
    }
    else
    {
        _475 = _467;
    }
    if (_475)
    {
        for (int i = 0; i < 16; i++)
        {
            if (i >= n)
            {
                break;
            }
            float fi = float(i);
            float2 param_13 = float2(fi, 2.900000095367431640625);
            float2 h_1 = hash22(param_13);
            float life = fract(h_1.y + (t * (0.180000007152557373046875 + (0.20000000298023223876953125 * h_1.x))));
            float2 c = float2(((((h_1.x - 0.5) * 2.0) * pool) * (1.0 - (0.60000002384185791015625 * life))) + (0.00999999977648258209228515625 * sin((t * 3.0) + (fi * 2.099999904632568359375))), (life * _213.uHeight) * 0.800000011920928955078125);
            float2 param_14 = float2(fi, 6.599999904632568359375);
            float r = 0.0040000001899898052215576171875 + (0.0040000001899898052215576171875 * hash12(param_14));
            float4 param_15 = acc;
            float3 param_16 = float3(_213.uCore);
            float param_17 = (_213.uIntensity * smoothstep(r + px, r * 0.20000000298023223876953125, length(p - c))) * sin(life * 3.141590118408203125);
            float4 _575 = glow(param_15, param_16, param_17);
            acc = _575;
        }
    }
    float4 param_18 = acc;
    fragColor = lit(param_18);
}

fragment flair_loot_beam_frag_out flair_loot_beam_frag(constant FlairUniforms& _213 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_loot_beam_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _593;
    if (_213.flair_flipY > 0.5)
    {
        _593 = _213.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _593 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _593);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _213);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

