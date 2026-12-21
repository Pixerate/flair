// flair-metal-hash: fa759b08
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
    float3 uSkyTop;
    float3 uSkyHorizon;
    packed_float3 uAirglow;
    float uAirglowAmount;
    float uDensity;
    float uTwinkleSpeed;
    float uTwinkle;
    float uDrift;
    float uMilkyWay;
    float uMilkyWayAngle;
    float uGlow;
};

struct flair_starry_sky_frag_out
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
float fbm(thread float2& p, thread const int& octaves)
{
    float sum = 0.0;
    float amp = 0.5;
    float2x2 turn = float2x2(float2(0.800000011920928955078125, 0.60000002384185791015625), float2(-0.60000002384185791015625, 0.800000011920928955078125));
    for (int i = 0; i < 8; i++)
    {
        if (i >= octaves)
        {
            break;
        }
        float2 param = p;
        sum += (amp * vnoise(param));
        p = ((turn * p) * 2.019999980926513671875) + float2(17.0);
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
float twinkle(thread const float2& seed, thread const float& yNorm, constant FlairUniforms& _291)
{
    float rate = (1.10000002384185791015625 + (2.400000095367431640625 * seed.x)) * _291.uTwinkleSpeed;
    float phase = seed.y * 62.831798553466796875;
    float wave = (0.5 + (0.25 * sin((_291.iTime * rate) + phase))) + (0.25 * cos(((_291.iTime * rate) * 0.730000019073486328125) + (phase * 1.37000000476837158203125)));
    float airmass = mix(1.0, 0.449999988079071044921875, smoothstep(0.0, 0.85000002384185791015625, yNorm));
    float depth = _291.uTwinkle * airmass;
    return 1.0 - (depth * (1.0 - wave));
}

static inline __attribute__((always_inline))
float3 starTint(thread const float& seed)
{
    if (seed < 0.2800000011920928955078125)
    {
        return mix(float3(0.680000007152557373046875, 0.819999992847442626953125, 1.0), float3(0.86000001430511474609375, 0.920000016689300537109375, 1.0), float3(seed / 0.2800000011920928955078125));
    }
    if (seed < 0.680000007152557373046875)
    {
        return mix(float3(0.920000016689300537109375, 0.949999988079071044921875, 1.0), float3(1.0, 0.9700000286102294921875, 0.89999997615814208984375), float3((seed - 0.2800000011920928955078125) / 0.4000000059604644775390625));
    }
    return mix(float3(1.0, 0.89999997615814208984375, 0.7200000286102294921875), float3(1.0, 0.7400000095367431640625, 0.4799999892711639404296875), float3((seed - 0.680000007152557373046875) / 0.319999992847442626953125));
}

static inline __attribute__((always_inline))
float3 starLayer(thread const float2& p, thread const float& scale, thread const float& threshold, thread const float& radiusPx, thread const float& px, thread const float& yNorm, thread const float& seedOffset, constant FlairUniforms& _291)
{
    float2 q = p * scale;
    float2 cell = floor(q);
    float2 f = fract(q);
    float2 param = cell + float2(seedOffset);
    float h = hash12(param);
    if (h > threshold)
    {
        return float3(0.0);
    }
    float fadeIn = smoothstep(threshold, threshold - 0.0199999995529651641845703125, h);
    float2 param_1 = (cell + float2(seedOffset)) + float2(13.69999980926513671875);
    float2 j = hash22(param_1);
    float2 at = float2(0.20000000298023223876953125) + (j * 0.60000002384185791015625);
    float d = length(f - at) / (scale * px);
    float core = exp((-(d * d)) / fast::max(radiusPx * radiusPx, 0.0500000007450580596923828125));
    float2 param_2 = (cell + float2(seedOffset)) + float2(31.1000003814697265625);
    float lum = 0.2199999988079071044921875 + (0.7799999713897705078125 * powr(hash12(param_2), 2.2000000476837158203125));
    float2 param_3 = float2(h, j.x);
    float param_4 = yNorm;
    float tw = twinkle(param_3, param_4, _291);
    float param_5 = j.y;
    return (((starTint(param_5) * core) * lum) * tw) * fadeIn;
}

static inline __attribute__((always_inline))
float3 heroStarLayer(thread const float2& p, thread const float& scale, thread const float& threshold, thread const float& px, thread const float& yNorm, constant FlairUniforms& _291)
{
    float2 q = p * scale;
    float2 cell = floor(q);
    float2 f = fract(q);
    float3 acc = float3(0.0);
    for (int y = -1; y <= 1; y++)
    {
        for (int x = -1; x <= 1; x++)
        {
            float2 off = float2(float(x), float(y));
            float2 id = cell + off;
            float2 param = id + float2(71.3000030517578125);
            float h = hash12(param);
            if (h > threshold)
            {
                continue;
            }
            float2 param_1 = id + float2(97.09999847412109375);
            float2 j = hash22(param_1);
            float2 at = (off + float2(0.1500000059604644775390625)) + (j * 0.699999988079071044921875);
            float d = length(f - at) / (scale * px);
            float2 param_2 = id + float2(5.900000095367431640625);
            float lum = 0.449999988079071044921875 + (0.75 * powr(hash12(param_2), 2.0));
            float2 param_3 = float2(h, j.x);
            float param_4 = yNorm;
            float tw = twinkle(param_3, param_4, _291);
            float core = exp((-(d * d)) / 0.949999988079071044921875);
            float halo = (_291.uGlow * 0.2800000011920928955078125) * exp((-d) / (2.400000095367431640625 + (1.7999999523162841796875 * _291.uGlow)));
            float param_5 = j.y;
            acc += (((starTint(param_5) * (core + halo)) * lum) * tw);
        }
    }
    return acc;
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _291)
{
    float px = 1.0 / _291.iResolution[1u];
    float2 p = fragCoord * px;
    float2 uv = fragCoord / float2(_291.iResolution[0], _291.iResolution[1]);
    float aspect = _291.iResolution[0u] * px;
    float skyCurve = powr(smoothstep(0.0, 1.0, uv.y), 0.7200000286102294921875);
    float3 col = mix(_291.uSkyHorizon, _291.uSkyTop, float3(skyCurve));
    float glowBand = exp((-uv.y) * 5.19999980926513671875) * (0.85000002384185791015625 + (0.1500000059604644775390625 * sin(uv.x * 3.141590118408203125)));
    col += (((float3(_291.uAirglow) * glowBand) * _291.uAirglowAmount) * 0.449999988079071044921875);
    float2 drift = float2(0.920000016689300537109375, 0.38999998569488525390625) * (_291.iTime * _291.uDrift);
    float2 skyP = p + drift;
    float bandMask = 0.0;
    if (_291.uMilkyWay > 0.001000000047497451305389404296875)
    {
        float2 axis = float2(cos(_291.uMilkyWayAngle), sin(_291.uMilkyWayAngle));
        float2 center = float2(aspect * 0.5, 0.519999980926513671875) + drift;
        float across = dot(skyP - center, float2(-axis.y, axis.x));
        float env = exp((-(across * across)) / 0.0320000015199184417724609375);
        if (env > 0.00200000009499490261077880859375)
        {
            float along = dot(skyP - center, axis);
            float2 param = float2(along * 2.7999999523162841796875, across * 5.5);
            int param_1 = 4;
            float _733 = fbm(param, param_1);
            float cloud = 0.4799999892711639404296875 + (0.62000000476837158203125 * _733);
            float2 param_2 = float2((along * 4.599999904632568359375) + 2.2999999523162841796875, across * 13.0);
            int param_3 = 3;
            float _750 = fbm(param_2, param_3);
            float rift = smoothstep(0.4199999868869781494140625, 0.7400000095367431640625, _750) * exp((-(across * across)) / 0.0035999999381601810455322265625);
            bandMask = (env * cloud) * (1.0 - (0.7200000286102294921875 * rift));
            float3 mwCol = mix((_291.uSkyHorizon * 1.5499999523162841796875) + float3(0.0599999986588954925537109375, 0.07999999821186065673828125, 0.14000000059604644775390625), float3(0.86000001430511474609375, 0.839999973773956298828125, 0.959999978542327880859375), float3(0.37999999523162841796875));
            float core = exp((-((along + 0.1500000059604644775390625) * (along + 0.1500000059604644775390625))) / 0.3499999940395355224609375);
            mwCol = mix(mwCol, float3(0.959999978542327880859375, 0.86000001430511474609375, 0.7599999904632568359375), float3(core * 0.2800000011920928955078125));
            col += (((mwCol * bandMask) * 0.319999992847442626953125) * _291.uMilkyWay);
        }
    }
    float localDensity = _291.uDensity * (1.0 + ((1.60000002384185791015625 * bandMask) * _291.uMilkyWay));
    float faintThresh = fast::clamp(0.1599999964237213134765625 * localDensity, 0.0, 0.75);
    float midThresh = fast::clamp(0.064999997615814208984375 * _291.uDensity, 0.0, 0.449999988079071044921875);
    float heroThresh = fast::clamp(0.0320000015199184417724609375 * _291.uDensity, 0.0, 0.25);
    float3 stars = float3(0.0);
    float2 param_4 = skyP;
    float param_5 = 135.0;
    float param_6 = faintThresh;
    float param_7 = 0.64999997615814208984375;
    float param_8 = px;
    float param_9 = uv.y;
    float param_10 = 1.10000002384185791015625;
    stars += (starLayer(param_4, param_5, param_6, param_7, param_8, param_9, param_10, _291) * 0.550000011920928955078125);
    float2 param_11 = skyP + float2(0.37000000476837158203125, 0.189999997615814208984375);
    float param_12 = 64.0;
    float param_13 = midThresh;
    float param_14 = 0.949999988079071044921875;
    float param_15 = px;
    float param_16 = uv.y;
    float param_17 = 29.299999237060546875;
    stars += (starLayer(param_11, param_12, param_13, param_14, param_15, param_16, param_17, _291) * 0.949999988079071044921875);
    float2 param_18 = skyP + float2(0.10999999940395355224609375, 0.62999999523162841796875);
    float param_19 = 23.0;
    float param_20 = heroThresh;
    float param_21 = px;
    float param_22 = uv.y;
    stars += (heroStarLayer(param_18, param_19, param_20, param_21, param_22, _291) * 1.14999997615814208984375);
    float horizonFade = smoothstep(0.0, 0.07999999821186065673828125, uv.y);
    col += (stars * mix(0.3499999940395355224609375, 1.0, horizonFade));
    col /= (float3(1.0) + (col * 0.119999997317790985107421875));
    fragColor = float4(col, 1.0);
}

fragment flair_starry_sky_frag_out flair_starry_sky_frag(constant FlairUniforms& _291 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_starry_sky_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _933;
    if (_291.flair_flipY > 0.5)
    {
        _933 = _291.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _933 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _933);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _291);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

