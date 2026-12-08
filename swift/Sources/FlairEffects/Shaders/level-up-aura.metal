// flair-metal-hash: 8df20ef6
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
    packed_float3 uColor2;
    float uSize;
    float uWidth;
    int uMotes;
    uint uAnimate;
    float uProgress;
};

struct flair_level_up_aura_frag_out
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
float4 lit(thread const float4& acc)
{
    return float4(fast::min(acc.xyz / float3(fast::max(acc.w, 9.9999997473787516355514526367188e-05)), float3(1.0)), fast::clamp(acc.w, 0.0, 1.0));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _156)
{
    float _163;
    if (_156.uAnimate != 0u)
    {
        _163 = fract(_156.iTime / 2.599999904632568359375) / 0.920000016689300537109375;
    }
    else
    {
        _163 = fast::clamp(_156.uProgress, 0.0, 1.0);
    }
    float t = _163;
    if (t > 1.0)
    {
        fragColor = float4(0.0);
        return;
    }
    float unit = _156.iResolution[1u] * _156.uSize;
    float px = 1.5 / unit;
    float2 p = (fragCoord - (_156.uOrigin * float2(_156.iResolution[0], _156.iResolution[1]))) / float2(unit);
    float fade = 1.0 - smoothstep(0.60000002384185791015625, 1.0, t);
    float rise = 1.0 - powr(1.0 - fast::min(t * 3.0, 1.0), 3.0);
    float4 acc = float4(0.0);
    float w = _156.uWidth * (0.550000011920928955078125 + (0.449999988079071044921875 * fade));
    float top = 1.5 * rise;
    bool _246 = abs(p.x) < (w * 3.0);
    bool _253;
    if (_246)
    {
        _253 = p.y > (-0.0500000007450580596923828125);
    }
    else
    {
        _253 = _246;
    }
    if (_253)
    {
        float across = exp((-powr(p.x / w, 2.0)) * 2.400000095367431640625);
        float up = smoothstep(-0.02999999932944774627685546875, 0.02999999932944774627685546875, p.y) * (1.0 - smoothstep(top * 0.550000011920928955078125, top + 0.0199999995529651641845703125, p.y));
        float streak = 0.75 + (0.25 * sin(((p.x / w) * 9.0) + sin((p.y * 7.0) - (t * 16.0))));
        float4 param = acc;
        float3 param_1 = _156.uColor;
        float param_2 = (((0.75 * across) * up) * streak) * fade;
        float4 _320 = glow(param, param_1, param_2);
        acc = _320;
        float4 param_3 = acc;
        float3 param_4 = float3(_156.uColor2);
        float param_5 = ((0.89999997615814208984375 * exp(-powr(p.x / (w * 0.37999999523162841796875), 2.0))) * up) * fade;
        float4 _343 = glow(param_3, param_4, param_5);
        acc = _343;
    }
    for (int i = 0; i < 2; i++)
    {
        float tr = (t * 1.5) - (float(i) * 0.2199999988079071044921875);
        if ((tr <= 0.0) || (tr >= 1.0))
        {
            continue;
        }
        float rr = (0.119999997317790985107421875 + (0.75 * (1.0 - powr(1.0 - tr, 2.5)))) * (0.800000011920928955078125 + (2.0 * _156.uWidth));
        float d = abs(length(float2(p.x, p.y / 0.2800000011920928955078125)) - rr);
        float4 param_6 = acc;
        float3 param_7 = _156.uColor;
        float param_8 = (smoothstep(0.0199999995529651641845703125 + px, 0.0, d) * (1.0 - tr)) * (1.0 - tr);
        float4 _413 = glow(param_6, param_7, param_8);
        acc = _413;
    }
    if (abs(p.x) < (w * 2.599999904632568359375))
    {
        for (int i_1 = 0; i_1 < 3; i_1++)
        {
            float y = 1.35000002384185791015625 * ((t * 1.25) - (float(i_1) * 0.1599999964237213134765625));
            if ((y <= 0.0) || (y > top))
            {
                continue;
            }
            float rr_1 = w * (1.89999997615814208984375 - (0.699999988079071044921875 * y));
            float d_1 = abs(length(float2(p.x, (p.y - y) / 0.2599999904632568359375)) - rr_1);
            float4 param_9 = acc;
            float3 param_10 = float3(_156.uColor2);
            float param_11 = (smoothstep(0.01200000010430812835693359375 + px, 0.0, d_1) * fade) * (1.0 - smoothstep(0.89999997615814208984375, 1.39999997615814208984375, y));
            float4 _493 = glow(param_9, param_10, param_11);
            acc = _493;
        }
    }
    int n = clamp(_156.uMotes, 0, 24);
    bool _511 = abs(p.x) < ((w * 4.0) + 0.0500000007450580596923828125);
    bool _517;
    if (_511)
    {
        _517 = p.y > (-0.0500000007450580596923828125);
    }
    else
    {
        _517 = _511;
    }
    bool _523;
    if (_517)
    {
        _523 = p.y < 1.5;
    }
    else
    {
        _523 = _517;
    }
    if (_523)
    {
        for (int i_2 = 0; i_2 < 24; i_2++)
        {
            if (i_2 >= n)
            {
                break;
            }
            float fi = float(i_2);
            float2 param_12 = float2(fi, 3.7000000476837158203125);
            float2 h = hash22(param_12);
            float life = fract(h.y + (t * (0.699999988079071044921875 + (0.60000002384185791015625 * h.x))));
            float2 c = float2((((h.x - 0.5) * w) * 7.0) + (0.0199999995529651641845703125 * sin((t * 9.0) + fi)), (1.2999999523162841796875 * life) * rise);
            float2 param_13 = float2(fi, 9.1000003814697265625);
            float r = (0.006000000052154064178466796875 + (0.008000000379979610443115234375 * hash12(param_13))) * (1.0 - life);
            float d_2 = length(p - c);
            float4 param_14 = acc;
            float3 param_15 = float3(_156.uColor2);
            float param_16 = (smoothstep(r + px, r * 0.300000011920928955078125, d_2) * fade) * smoothstep(0.0, 0.100000001490116119384765625, life);
            float4 _618 = glow(param_14, param_15, param_16);
            acc = _618;
        }
    }
    float4 param_17 = acc;
    fragColor = lit(param_17);
}

fragment flair_level_up_aura_frag_out flair_level_up_aura_frag(constant FlairUniforms& _156 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_level_up_aura_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _636;
    if (_156.flair_flipY > 0.5)
    {
        _636 = _156.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _636 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _636);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _156);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

