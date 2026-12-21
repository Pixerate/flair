// flair-metal-hash: 0a618dd5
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
    float3 uCore;
    float3 uFlame;
    float3 uAccent;
    packed_float3 uSmoke;
    float uThrust;
    float uSmokeAmount;
    int uSparks;
    float uSpeed;
    uint uAnimate;
    float uProgress;
};

struct flair_ignition_plume_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float4 over(thread const float4& acc, thread const float3& c, thread const float& a)
{
    float aa = fast::clamp(a, 0.0, 1.0);
    return float4((acc.xyz * (1.0 - aa)) + (c * aa), (acc.w * (1.0 - aa)) + aa);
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
float4 unpremultiply(thread const float4& acc)
{
    return float4(fast::clamp(acc.xyz / float3(fast::max(acc.w, 9.9999997473787516355514526367188e-05)), float3(0.0), float3(1.0)), fast::clamp(acc.w, 0.0, 1.0));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _237)
{
    float aspect = _237.iResolution[0u] / fast::max(_237.iResolution[1u], 1.0);
    float2 uv = fragCoord / float2(_237.iResolution[0], _237.iResolution[1]);
    float2 p = float2((uv.x - _237.uOrigin.x) * aspect, uv.y - _237.uOrigin.y);
    float t = _237.iTime * _237.uSpeed;
    float phase = fract(_237.iTime / 3.2000000476837158203125);
    float autoRamp = smoothstep(0.0, 0.25, phase) * (1.0 - smoothstep(0.87999999523162841796875, 1.0, phase));
    float _295;
    if (_237.uAnimate != 0u)
    {
        _295 = autoRamp;
    }
    else
    {
        _295 = fast::clamp(_237.uProgress, 0.0, 1.0);
    }
    float ramp = _295;
    float power = ramp * _237.uThrust;
    float4 acc = float4(0.0);
    if (power <= 0.00200000009499490261077880859375)
    {
        fragColor = float4(0.0);
        return;
    }
    float down = -p.y;
    float plumeLen = 0.560000002384185791015625 * (0.550000011920928955078125 + (0.449999988079071044921875 * fast::min(power, 1.60000002384185791015625)));
    float throatD = length(p * float2(1.0, 1.35000002384185791015625));
    float halo = (exp((-throatD) * 9.5) * 0.64999997615814208984375) * ramp;
    float4 param = acc;
    float3 param_1 = mix(_237.uFlame, _237.uCore, float3(0.449999988079071044921875));
    float param_2 = halo;
    acc = over(param, param_1, param_2);
    bool _365 = down > (-0.039999999105930328369140625);
    bool _373;
    if (_365)
    {
        _373 = down < (plumeLen * 1.25);
    }
    else
    {
        _373 = _365;
    }
    bool _385;
    if (_373)
    {
        _385 = abs(p.x) < (0.3400000035762786865234375 * fast::max(1.0, _237.uThrust));
    }
    else
    {
        _385 = _373;
    }
    if (_385)
    {
        float yNorm = fast::clamp(down / fast::max(plumeLen, 0.0500000007450580596923828125), 0.0, 1.25);
        float2 param_3 = float2(p.x * 16.0, (down * 10.0) + (t * 14.0));
        int param_4 = 3;
        float _411 = fbm(param_3, param_4);
        float nFlow = _411;
        float spread = mix(0.03599999845027923583984375, 0.14499999582767486572265625, powr(yNorm, 0.7200000286102294921875)) * (0.7200000286102294921875 + (0.2800000011920928955078125 * fast::min(power, 1.7999999523162841796875)));
        float wobble = ((nFlow - 0.5) * 0.04500000178813934326171875) * yNorm;
        float radial = abs(p.x + wobble) / fast::max(spread, 0.008000000379979610443115234375);
        float envY = smoothstep(-0.02500000037252902984619140625, 0.0350000001490116119384765625, down) * (1.0 - smoothstep(0.550000011920928955078125, 1.2200000286102294921875, yNorm));
        float outerCone = exp(((-radial) * radial) * 1.4500000476837158203125) * envY;
        float midCone = (exp(((-radial) * radial) * 3.7999999523162841796875) * envY) * (0.7799999713897705078125 + (0.3400000035762786865234375 * nFlow));
        float coreCone = (exp(((-radial) * radial) * 10.5) * smoothstep(-0.014999999664723873138427734375, 0.0199999995529651641845703125, down)) * (1.0 - smoothstep(0.319999992847442626953125, 0.920000016689300537109375, yNorm));
        float diamondWave = powr(fast::max(0.0, 0.5 + (0.5 * cos((yNorm * 22.0) - (t * 3.0)))), 3.0);
        float diamonds = ((exp(((-radial) * radial) * 16.0) * diamondWave) * envY) * (1.0 - smoothstep(0.64999997615814208984375, 1.0499999523162841796875, yNorm));
        float4 param_5 = acc;
        float3 param_6 = _237.uAccent;
        float param_7 = (outerCone * 0.36000001430511474609375) * fast::min(power, 1.2000000476837158203125);
        acc = over(param_5, param_6, param_7);
        float4 param_8 = acc;
        float3 param_9 = _237.uFlame;
        float param_10 = fast::clamp((midCone * 0.85000002384185791015625) * ramp, 0.0, 0.920000016689300537109375);
        acc = over(param_8, param_9, param_10);
        float4 param_11 = acc;
        float3 param_12 = _237.uCore;
        float param_13 = fast::clamp(((coreCone * 0.949999988079071044921875) + (diamonds * 0.800000011920928955078125)) * ramp, 0.0, 1.0);
        acc = over(param_11, param_12, param_13);
    }
    float smokeY = uv.y - fast::max(0.0599999986588954925537109375, _237.uOrigin.y - 0.439999997615814208984375);
    if (((_237.uSmokeAmount > 0.00999999977648258209228515625) && (smokeY > (-0.180000007152557373046875))) && (smokeY < 0.3400000035762786865234375))
    {
        float absX = abs(p.x);
        float side = (p.x >= 0.0) ? 1.0 : (-1.0);
        float2 param_14 = float2((absX * 4.80000019073486328125) - (t * 0.85000002384185791015625), (smokeY * 6.19999980926513671875) + (t * 0.25)) + float2(side * 3.099999904632568359375);
        int param_15 = 4;
        float _625 = fbm(param_14, param_15);
        float billow = _625;
        float puffHeight = (0.14000000059604644775390625 + (0.14000000059604644775390625 * smoothstep(0.0, 0.4199999868869781494140625, absX))) * (0.550000011920928955078125 + (0.449999988079071044921875 * ramp));
        float yMask = smoothstep(-0.14000000059604644775390625, 0.0199999995529651641845703125, smokeY) * (1.0 - smoothstep(0.00999999977648258209228515625, puffHeight, smokeY));
        float xMask = exp(((-absX) * absX) * 2.099999904632568359375) * (0.449999988079071044921875 + (0.550000011920928955078125 * smoothstep(0.0, 0.119999997317790985107421875, absX + 0.0199999995529651641845703125)));
        float density = (((smoothstep(0.2599999904632568359375, 0.7799999713897705078125, billow) * yMask) * xMask) * _237.uSmokeAmount) * (0.3499999940395355224609375 + (0.64999997615814208984375 * ramp));
        float heat = ((exp((-absX) * 3.7999999523162841796875) * smoothstep(0.180000007152557373046875, -0.0199999995529651641845703125, smokeY)) * 0.7799999713897705078125) * ramp;
        float3 steamCol = mix(float3(_237.uSmoke), _237.uFlame, float3(fast::clamp(heat, 0.0, 0.819999992847442626953125)));
        float4 param_16 = acc;
        float3 param_17 = steamCol;
        float param_18 = density * 0.87999999523162841796875;
        acc = over(param_16, param_17, param_18);
    }
    int nSparks = clamp(_237.uSparks, 0, 24);
    bool _725 = ((nSparks > 0) && (down > (-0.0500000007450580596923828125))) && (down < 0.75);
    bool _733;
    if (_725)
    {
        _733 = abs(p.x) < 0.62000000476837158203125;
    }
    else
    {
        _733 = _725;
    }
    if (_733)
    {
        float3 _876;
        for (int i = 0; i < 24; i++)
        {
            if (i >= nSparks)
            {
                break;
            }
            float fi = float(i);
            float2 param_19 = float2(fi, 1.7000000476837158203125);
            float2 param_20 = float2(fi, 4.30000019073486328125);
            float life = fract((t * (0.949999988079071044921875 + (0.550000011920928955078125 * hash12(param_19)))) + hash12(param_20));
            float2 param_21 = float2(fi, 2.900000095367431640625);
            float spreadX = (hash12(param_21) - 0.5) * 0.920000016689300537109375;
            float2 param_22 = float2(fi, 5.099999904632568359375);
            float2 vel = float2(spreadX, (-0.579999983310699462890625) - (0.4799999892711639404296875 * hash12(param_22))) * (0.64999997615814208984375 + (0.3499999940395355224609375 * fast::min(power, 1.60000002384185791015625)));
            float2 head = (vel * life) + float2(0.0, -0.02999999932944774627685546875);
            float2 tail = (vel * fast::max(life - 0.085000000894069671630859375, 0.0)) + float2(0.0, -0.02999999932944774627685546875);
            float2 pa = p - tail;
            float2 ba = head - tail;
            float h = fast::clamp(dot(pa, ba) / fast::max(dot(ba, ba), 9.9999997473787516355514526367188e-06), 0.0, 1.0);
            float d = length(pa - (ba * h)) * _237.iResolution[1u];
            float2 param_23 = float2(fi, 7.099999904632568359375);
            float w = 1.10000002384185791015625 + (1.2000000476837158203125 * hash12(param_23));
            float sparkFade = (smoothstep(0.0, 0.07999999821186065673828125, life) * (1.0 - smoothstep(0.579999983310699462890625, 1.0, life))) * ramp;
            float sparkA = smoothstep(w, fast::max(0.0, w - 1.10000002384185791015625), d) * sparkFade;
            float2 param_24 = float2(fi, 9.19999980926513671875);
            if (hash12(param_24) > 0.37999999523162841796875)
            {
                _876 = _237.uFlame;
            }
            else
            {
                _876 = _237.uCore;
            }
            float3 sc = _876;
            float4 param_25 = acc;
            float3 param_26 = sc;
            float param_27 = sparkA;
            acc = over(param_25, param_26, param_27);
        }
    }
    float4 param_28 = acc;
    fragColor = unpremultiply(param_28);
}

fragment flair_ignition_plume_frag_out flair_ignition_plume_frag(constant FlairUniforms& _237 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_ignition_plume_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _909;
    if (_237.flair_flipY > 0.5)
    {
        _909 = _237.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _909 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _909);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _237);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

