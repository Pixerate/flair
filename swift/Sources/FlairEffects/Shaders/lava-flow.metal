// flair-metal-hash: 6154a226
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
    float uSpeed;
    float uCrust;
    float uScale;
    float3 uHot;
    float3 uLava;
    packed_float3 uCrustColor;
    float uGlow;
};

struct flair_lava_flow_frag_out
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
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float2 plates(thread const float2& q, thread const float& w)
{
    float2 cell = floor(q);
    float2 f = fract(q);
    float d1 = 8.0;
    float d2 = 8.0;
    float2 nearest = float2(0.0);
    for (int y = -1; y <= 1; y++)
    {
        for (int x = -1; x <= 1; x++)
        {
            float2 g = float2(float(x), float(y));
            float2 wc = float2(cell.x + g.x, mod(cell.y + g.y, 4.0));
            float2 param = wc;
            float2 h = hash22(param);
            float2 o = ((g + float2(0.5)) + (sin(float2(w) + (h * 6.283100128173828125)) * 0.37999999523162841796875)) - f;
            float d = dot(o, o);
            if (d < d1)
            {
                d2 = d1;
                d1 = d;
                nearest = wc;
            }
            else
            {
                if (d < d2)
                {
                    d2 = d;
                }
            }
        }
    }
    float2 param_1 = nearest;
    return float2(sqrt(d2) - sqrt(d1), hash12(param_1));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _325)
{
    float2 p = fragCoord / float2(_325.iResolution[1u]);
    float phase = (_325.iTime * (_325.uSpeed / 0.5)) / 8.0;
    float w = phase * 6.283185482025146484375;
    float2 param = (p * 2.0) + float2(0.0, phase * 2.0);
    float2 param_1 = float2(16.0, 2.0);
    int param_2 = 3;
    float _357 = fbmP(param, param_1, param_2);
    float2 param_3 = ((p * 2.0) + float2(0.0, phase * 2.0)) + float2(7.30000019073486328125);
    float2 param_4 = float2(16.0, 2.0);
    int param_5 = 3;
    float _370 = fbmP(param_3, param_4, param_5);
    float2 warp = float2(_357, _370) - float2(0.5);
    float2 q = ((p * _325.uScale) + (warp * 1.60000002384185791015625)) + float2(0.0, phase * 4.0);
    float2 param_6 = q;
    float param_7 = w;
    float2 v = plates(param_6, param_7);
    float2 param_8 = (((p * _325.uScale) * 0.89999997615814208984375) + float2(0.0, phase * 4.0)) + (warp * 3.0);
    float2 param_9 = float2(24.0, 4.0);
    int param_10 = 5;
    float _414 = fbmP(param_8, param_9, param_10);
    float churn = _414;
    float3 lava = mix(_325.uLava * 0.449999988079071044921875, _325.uLava, float3(smoothstep(0.300000011920928955078125, 0.5, churn)));
    lava = mix(lava, _325.uHot, float3(smoothstep(0.550000011920928955078125, 0.800000011920928955078125, churn)));
    float2 param_11 = (q * 0.5) + float2(3.0);
    float2 param_12 = float2(32.0, 2.0);
    int param_13 = 2;
    float _456 = fbmP(param_11, param_12, param_13);
    float crack = mix(0.300000011920928955078125, 0.0199999995529651641845703125, _325.uCrust) * (0.60000002384185791015625 + (0.800000011920928955078125 * _456));
    float molten = step(0.550000011920928955078125 + (0.449999988079071044921875 * _325.uCrust), v.y);
    float crust = smoothstep(crack, crack + 0.0599999986588954925537109375, v.x) * (1.0 - molten);
    float2 param_14 = q * 4.0;
    float2 param_15 = float2(64.0, 16.0);
    int param_16 = 3;
    float _487 = fbmP(param_14, param_15, param_16);
    float rough = _487;
    float heat = exp((-fast::max(v.x - crack, 0.0)) * 6.0);
    float3 rock = (float3(_325.uCrustColor) * (0.5 + (1.2000000476837158203125 * rough))) + (((_325.uLava * heat) * 0.60000002384185791015625) * _325.uGlow);
    rock += ((((_325.uLava * 0.300000011920928955078125) * _325.uGlow) * smoothstep(0.62000000476837158203125, 0.800000011920928955078125, rough)) * (1.0 - smoothstep(0.0, 0.4000000059604644775390625, v.x)));
    float3 col = mix(lava, rock, float3(crust));
    col += ((((_325.uHot * 0.20000000298023223876953125) * _325.uGlow) * (1.0 - crust)) * smoothstep(0.5, 0.89999997615814208984375, churn));
    col = fast::min(col, float3(1.0));
    fragColor = float4(col, 1.0);
}

fragment flair_lava_flow_frag_out flair_lava_flow_frag(constant FlairUniforms& _325 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_lava_flow_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _575;
    if (_325.flair_flipY > 0.5)
    {
        _575 = _325.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _575 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _575);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _325);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

