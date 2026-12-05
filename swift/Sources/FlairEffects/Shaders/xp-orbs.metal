// flair-metal-hash: 189bc0c7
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
    float2 uTarget;
    float3 uColor;
    packed_float3 uCore;
    int uCount;
    float uSize;
    float uScatter;
    uint uAnimate;
    float uProgress;
};

struct flair_xp_orbs_frag_out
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
float3 orbAt(thread const float& fi, thread const float& t, thread const float2& o, thread const float2& target, constant FlairUniforms& _184)
{
    float2 param = float2((fi * 5.30000019073486328125) + 2.0, 1.7000000476837158203125);
    float2 h = hash22(param);
    float a = h.x * 6.28318023681640625;
    float2 rest = o + (((float2(cos(a), sin(a)) * _184.uScatter) * (0.3499999940395355224609375 + (0.64999997615814208984375 * h.y))) * (1.0 - powr(1.0 - fast::min(t / 0.2199999988079071044921875, 1.0), 3.0)));
    rest.y += (0.01200000010430812835693359375 * sin((t * 14.0) + fi));
    float2 param_1 = float2(fi, 4.400000095367431640625);
    float start = 0.2800000011920928955078125 + (0.3400000035762786865234375 * hash12(param_1));
    float u = fast::clamp((t - start) / 0.300000011920928955078125, 0.0, 1.0);
    float e = (u * u) * (3.0 - (2.0 * u));
    e *= e;
    float2 way = target - rest;
    float2 side = (float2(-way.y, way.x) * (h.y - 0.5)) * 0.699999988079071044921875;
    return float3(mix(rest, target, float2(e)) + (side * sin(3.141590118408203125 * e)), u);
}

static inline __attribute__((always_inline))
float4 glow(thread const float4& acc, thread const float3& c, thread float& a)
{
    a = fast::clamp(a, 0.0, 1.0);
    return float4(acc.xyz + ((c * a) * (1.0 - (0.5 * acc.w))), acc.w + (a * (1.0 - acc.w)));
}

static inline __attribute__((always_inline))
float4 lit(thread const float4& acc)
{
    return float4(fast::min(acc.xyz / float3(fast::max(acc.w, 9.9999997473787516355514526367188e-05)), float3(1.0)), fast::clamp(acc.w, 0.0, 1.0));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _184)
{
    float _289;
    if (_184.uAnimate != 0u)
    {
        _289 = fract(_184.iTime / 2.400000095367431640625) / 0.89999997615814208984375;
    }
    else
    {
        _289 = fast::clamp(_184.uProgress, 0.0, 1.0);
    }
    float t = _289;
    if (t > 1.0)
    {
        fragColor = float4(0.0);
        return;
    }
    float px = 1.5 / _184.iResolution[1u];
    float2 p = fragCoord / float2(_184.iResolution[1u]);
    float2 o = (_184.uOrigin * float2(_184.iResolution[0], _184.iResolution[1])) / float2(_184.iResolution[1u]);
    float2 target = (_184.uTarget * float2(_184.iResolution[0], _184.iResolution[1])) / float2(_184.iResolution[1u]);
    float R = 0.010999999940395355224609375 * _184.uSize;
    float4 acc = float4(0.0);
    float landed = 0.0;
    int n = clamp(_184.uCount, 3, 24);
    for (int i = 0; i < 24; i++)
    {
        if (i >= n)
        {
            break;
        }
        float fi = float(i);
        float param = fi;
        float param_1 = t;
        float2 param_2 = o;
        float2 param_3 = target;
        float3 head = orbAt(param, param_1, param_2, param_3, _184);
        float2 param_4 = float2(fi, 4.400000095367431640625);
        float since = t - ((0.2800000011920928955078125 + (0.3400000035762786865234375 * hash12(param_4))) + 0.300000011920928955078125);
        if (since > 0.0)
        {
            landed += exp((-since) * 22.0);
        }
        if (head.z >= 1.0)
        {
            continue;
        }
        if (length(p - head.xy) > (0.25 + (R * 4.0)))
        {
            continue;
        }
        float param_5 = fi;
        float param_6 = t - (0.0350000001490116119384765625 * step(0.001000000047497451305389404296875, head.z));
        float2 param_7 = o;
        float2 param_8 = target;
        float3 tail = orbAt(param_5, param_6, param_7, param_8, _184);
        float2 pa = p - tail.xy;
        float2 ba = head.xy - tail.xy;
        float k = fast::clamp(dot(pa, ba) / fast::max(dot(ba, ba), 9.9999999747524270787835121154785e-07), 0.0, 1.0);
        float d = length(pa - (ba * k));
        if (d > ((R * 4.0) + px))
        {
            continue;
        }
        float born = smoothstep(0.0, 0.0500000007450580596923828125, t);
        float taper = mix(0.3499999940395355224609375, 1.0, k);
        float4 param_9 = acc;
        float3 param_10 = _184.uColor;
        float param_11 = ((0.550000011920928955078125 * born) * exp(-powr(d / (R * 1.89999997615814208984375), 2.0))) * taper;
        float4 _518 = glow(param_9, param_10, param_11);
        acc = _518;
        float4 param_12 = acc;
        float3 param_13 = _184.uColor;
        float param_14 = born * smoothstep((R * taper) + px, (R * taper) - px, d);
        float4 _539 = glow(param_12, param_13, param_14);
        acc = _539;
        float4 param_15 = acc;
        float3 param_16 = float3(_184.uCore);
        float param_17 = born * smoothstep((R * 0.550000011920928955078125) + px, R * 0.20000000298023223876953125, length(p - head.xy));
        float4 _562 = glow(param_15, param_16, param_17);
        acc = _562;
    }
    float dt = length(p - target);
    bool _571 = landed > 0.001000000047497451305389404296875;
    bool _579;
    if (_571)
    {
        _579 = dt < (R * 9.0);
    }
    else
    {
        _579 = _571;
    }
    if (_579)
    {
        float pulse = fast::min(landed, 1.5);
        float4 param_18 = acc;
        float3 param_19 = _184.uColor;
        float param_20 = (0.699999988079071044921875 * pulse) * exp(-powr(dt / (R * 3.0), 2.0));
        float4 _601 = glow(param_18, param_19, param_20);
        acc = _601;
        float4 param_21 = acc;
        float3 param_22 = float3(_184.uCore);
        float param_23 = pulse * smoothstep(R * 1.2000000476837158203125, R * 0.20000000298023223876953125, dt);
        float4 _617 = glow(param_21, param_22, param_23);
        acc = _617;
        float4 param_24 = acc;
        float3 param_25 = _184.uColor;
        float param_26 = (0.800000011920928955078125 * pulse) * smoothstep(0.006000000052154064178466796875 + px, 0.0, abs(dt - (R * (2.5 + (3.0 * (1.0 - fast::min(landed, 1.0)))))));
        float4 _643 = glow(param_24, param_25, param_26);
        acc = _643;
    }
    float4 param_27 = acc;
    fragColor = lit(param_27);
}

fragment flair_xp_orbs_frag_out flair_xp_orbs_frag(constant FlairUniforms& _184 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_xp_orbs_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _659;
    if (_184.flair_flipY > 0.5)
    {
        _659 = _184.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _659 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _659);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _184);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

