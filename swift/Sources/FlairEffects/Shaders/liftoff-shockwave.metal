// flair-metal-hash: 7da0344b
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
    float3 uPrimary;
    float3 uSecondary;
    packed_float3 uFlame;
    float uSize;
    float uLift;
    int uSparks;
    uint uAnimate;
    float uProgress;
};

struct flair_liftoff_shockwave_frag_out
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
float4 unpremultiply(thread const float4& acc)
{
    return float4(fast::clamp(acc.xyz / float3(fast::max(acc.w, 9.9999997473787516355514526367188e-05)), float3(0.0), float3(1.0)), fast::clamp(acc.w, 0.0, 1.0));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _122)
{
    float _129;
    if (_122.uAnimate != 0u)
    {
        _129 = fract(_122.iTime / 1.7999999523162841796875) / 0.87999999523162841796875;
    }
    else
    {
        _129 = fast::clamp(_122.uProgress, 0.0, 1.0);
    }
    float t = _129;
    if (t > 1.0)
    {
        fragColor = float4(0.0);
        return;
    }
    float unit = fast::max(_122.iResolution[1u] * _122.uSize, 1.0);
    float2 p = (fragCoord - (_122.uOrigin * float2(_122.iResolution[0], _122.iResolution[1]))) / float2(unit);
    float r = length(p);
    if (r > 1.7999999523162841796875)
    {
        fragColor = float4(0.0);
        return;
    }
    float4 acc = float4(0.0);
    float ang = precise::atan2(p.y, p.x);
    float flashEnv = 1.0 - smoothstep(0.0, 0.300000011920928955078125, t);
    float flash = (exp((-r) * 6.5) * flashEnv) * flashEnv;
    float4 param = acc;
    float3 param_1 = mix(float3(_122.uFlame), float3(1.0), float3(0.64999997615814208984375));
    float param_2 = flash * 0.920000016689300537109375;
    acc = over(param, param_1, param_2);
    float easePrimary = 1.0 - powr(fast::max(0.0, 1.0 - fast::min(t * 1.14999997615814208984375, 1.0)), 3.0);
    float scallop = 1.0 + (0.02500000037252902984619140625 * sin((ang * 10.0) + (t * 5.0)));
    float r1 = (0.039999999105930328369140625 + (0.579999983310699462890625 * easePrimary)) * scallop;
    float w1 = 0.01400000043213367462158203125 + (0.026000000536441802978515625 * t);
    float ring1Fade = (1.0 - smoothstep(0.2800000011920928955078125, 0.980000019073486328125, t)) * smoothstep(0.0, 0.039999999105930328369140625, t);
    float ring1 = exp(-powr(abs(r - r1) / fast::max(w1, 0.004999999888241291046142578125), 1.60000002384185791015625)) * ring1Fade;
    float crest1 = exp(((-abs(r - r1)) * unit) / 2.2000000476837158203125) * ring1Fade;
    float4 param_3 = acc;
    float3 param_4 = _122.uPrimary;
    float param_5 = ring1 * 0.7200000286102294921875;
    acc = over(param_3, param_4, param_5);
    float4 param_6 = acc;
    float3 param_7 = float3(0.949999988079071044921875, 0.980000019073486328125, 1.0);
    float param_8 = crest1 * 0.680000007152557373046875;
    acc = over(param_6, param_7, param_8);
    float t2 = fast::clamp((t - 0.100000001490116119384765625) / 0.85000002384185791015625, 0.0, 1.0);
    if (t2 > 0.0)
    {
        float ease2 = 1.0 - powr(fast::max(0.0, 1.0 - t2), 2.599999904632568359375);
        float r2 = 0.0199999995529651641845703125 + (0.4600000083446502685546875 * ease2);
        float w2 = 0.01200000010430812835693359375 + (0.0199999995529651641845703125 * t2);
        float ring2Fade = (1.0 - smoothstep(0.25, 1.0, t2)) * smoothstep(0.0, 0.0599999986588954925537109375, t2);
        float ring2 = exp(-powr(abs(r - r2) / fast::max(w2, 0.004999999888241291046142578125), 1.7999999523162841796875)) * ring2Fade;
        float4 param_9 = acc;
        float3 param_10 = _122.uSecondary;
        float param_11 = ring2 * 0.62000000476837158203125;
        acc = over(param_9, param_10, param_11);
    }
    float rayEnv = smoothstep(0.0, 0.0500000007450580596923828125, t) * (1.0 - smoothstep(0.180000007152557373046875, 0.560000002384185791015625, t));
    if (((rayEnv > 0.004999999888241291046142578125) && (r > 0.0500000007450580596923828125)) && (r < 0.7200000286102294921875))
    {
        float spoke = powr(fast::max(0.0, cos((ang + 0.3926999866962432861328125) * 4.0)), 36.0);
        float rayLen = 0.119999997317790985107421875 + (0.439999997615814208984375 * easePrimary);
        float rayMask = smoothstep(0.0599999986588954925537109375, 0.1599999964237213134765625, r) * (1.0 - smoothstep(rayLen - 0.1599999964237213134765625, rayLen, r));
        float4 param_12 = acc;
        float3 param_13 = mix(_122.uSecondary, float3(1.0), float3(0.3499999940395355224609375));
        float param_14 = ((spoke * rayMask) * rayEnv) * 0.4799999892711639404296875;
        acc = over(param_12, param_13, param_14);
    }
    float sparkFade = 1.0 - smoothstep(0.550000011920928955078125, 1.0, t);
    int nSparks = clamp(_122.uSparks, 6, 28);
    float3 _612;
    float3 _620;
    for (int i = 0; i < 28; i++)
    {
        if (i >= nSparks)
        {
            break;
        }
        float fi = float(i);
        float2 param_15 = float2(fi, 1.2999999523162841796875);
        float a = ((fi / float(nSparks)) * 6.28318023681640625) + (0.4199999868869781494140625 * (hash12(param_15) - 0.5));
        float2 param_16 = float2(fi, 2.7000000476837158203125);
        float speed = 0.519999980926513671875 + (0.680000007152557373046875 * hash12(param_16));
        float dist = speed * (1.0 - powr(fast::max(0.0, 1.0 - t), 2.5));
        float2 dir = float2(cos(a), sin(a));
        float2 liftVec = float2(0.0, ((0.449999988079071044921875 * _122.uLift) * t) * t);
        float2 head = (dir * dist) + liftVec;
        float2 tail = (dir * fast::max(dist - (0.14000000059604644775390625 * (1.0 - (t * 0.64999997615814208984375))), 0.0)) + float2(0.0, ((0.449999988079071044921875 * _122.uLift) * fast::max(t - 0.07999999821186065673828125, 0.0)) * fast::max(t - 0.07999999821186065673828125, 0.0));
        float2 pa = p - tail;
        float2 ba = head - tail;
        float h = fast::clamp(dot(pa, ba) / fast::max(dot(ba, ba), 9.9999997473787516355514526367188e-06), 0.0, 1.0);
        float seg = length(pa - (ba * h)) * unit;
        float2 param_17 = float2(fi, 3.900000095367431640625);
        float w = 1.39999997615814208984375 + (1.2999999523162841796875 * hash12(param_17));
        float k = smoothstep(w, fast::max(0.0, w - 1.0), seg) * sparkFade;
        float2 param_18 = float2(fi, 5.099999904632568359375);
        float pick = hash12(param_18);
        if (pick < 0.36000001430511474609375)
        {
            _612 = float3(_122.uFlame);
        }
        else
        {
            if (pick < 0.7200000286102294921875)
            {
                _620 = _122.uSecondary;
            }
            else
            {
                _620 = _122.uPrimary;
            }
            _612 = _620;
        }
        float3 c = _612;
        float4 param_19 = acc;
        float3 param_20 = c;
        float param_21 = k;
        acc = over(param_19, param_20, param_21);
    }
    float4 param_22 = acc;
    fragColor = unpremultiply(param_22);
}

fragment flair_liftoff_shockwave_frag_out flair_liftoff_shockwave_frag(constant FlairUniforms& _122 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_liftoff_shockwave_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _654;
    if (_122.flair_flipY > 0.5)
    {
        _654 = _122.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _654 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _654);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _122);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

