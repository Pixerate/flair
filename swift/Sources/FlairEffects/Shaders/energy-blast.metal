// flair-metal-hash: c69d751d
#pragma clang diagnostic ignored "-Wunused-variable"
#pragma clang diagnostic ignored "-Wunused-const-variable"
#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Implementation of the GLSL radians() function
template<typename T>
inline T radians(T d)
{
    return d * T(0.01745329251);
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
    float3 uColor;
    float3 uCore;
    packed_float3 uBackground;
    float uBackgroundAlpha;
    float uAngle;
    float uCharge;
    float uWidth;
    float uLife;
    uint uDemo;
};

struct flair_energy_blast_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float4 blastClick(thread const int& i, thread const bool& demo, thread const float& period, constant FlairUniforms& _81)
{
    bool _69 = !demo;
    bool _90;
    if (!_69)
    {
        _90 = _81.iClicks[0].w > 0.5;
    }
    else
    {
        _90 = _69;
    }
    if (_90)
    {
        return _81.iClicks[i];
    }
    float k = floor(_81.iTime / period) - float(i);
    return float4(float2(0.23999999463558197021484375, 0.5) * float2(_81.iResolution[0], _81.iResolution[1]), k * period, 1.0);
}

static inline __attribute__((always_inline))
float4 magicGlow(thread float3& c)
{
    c = float3(1.0) - exp(-fast::max(c, float3(0.0)));
    float a = fast::max(c.x, fast::max(c.y, c.z));
    return float4(c / float3(fast::max(a, 9.9999997473787516355514526367188e-05)), a);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _81)
{
    float2 uv = fragCoord / float2(_81.iResolution[0], _81.iResolution[1]);
    float aspect = _81.iResolution[0u] / fast::max(_81.iResolution[1u], 1.0);
    float2 p = (uv - float2(0.5)) * float2(aspect, 1.0);
    float2 aim = float2(cos(radians(_81.uAngle)), sin(radians(_81.uAngle)));
    float3 light = float3(0.0);
    for (int i = 0; i < 4; i++)
    {
        int param = i;
        bool param_1 = _81.uDemo != 0u;
        float param_2 = fast::max(_81.uLife * 1.14999997615814208984375, 1.2000000476837158203125);
        float4 clk = blastClick(param, param_1, param_2, _81);
        if (clk.w < 0.5)
        {
            continue;
        }
        float age = _81.iTime - clk.z;
        bool _196 = age < 0.0;
        bool _204;
        if (!_196)
        {
            _204 = age > _81.uLife;
        }
        else
        {
            _204 = _196;
        }
        if (_204)
        {
            continue;
        }
        float2 origin = ((clk.xy / float2(_81.iResolution[0], _81.iResolution[1])) - float2(0.5)) * float2(aspect, 1.0);
        float2 q = p - origin;
        float along = dot(q, aim);
        float perp = dot(q, float2(-aim.y, aim.x));
        float d = length(q);
        float chargeT = fast::clamp(age / fast::max(_81.uCharge, 0.0500000007450580596923828125), 0.0, 1.0);
        float postFade = 1.0 - smoothstep(_81.uCharge, _81.uLife, age);
        float orbR = mix(0.014999999664723873138427734375, _81.uWidth * 0.75, chargeT) * (1.0 - (0.4000000059604644775390625 * smoothstep(_81.uCharge, _81.uCharge + 0.1500000059604644775390625, age)));
        float orb = exp(((-d) * d) / fast::max(orbR * orbR, 9.9999997473787516355514526367188e-06)) * postFade;
        float ang = precise::atan2(q.y, q.x);
        float gather = (sin(((ang * 8.0) + (d * 18.0)) - (age * 14.0)) * 0.5) + 0.5;
        float sparks = (exp((-abs(d - ((1.0 - chargeT) * 0.25))) * 28.0) * powr(gather, 3.0)) * (1.0 - smoothstep(_81.uCharge, _81.uCharge + 0.100000001490116119384765625, age));
        float fireAge = fast::max(0.0, age - _81.uCharge);
        float fired = step(_81.uCharge, age);
        float fireFade = exp(((-fireAge) * 2.400000095367431640625) / fast::max(_81.uLife - _81.uCharge, 0.20000000298023223876953125));
        float beamLen = fireAge * 3.7999999523162841796875;
        float inBeam = smoothstep(-0.0199999995529651641845703125, 0.039999999105930328369140625, along) * smoothstep(beamLen + 0.07999999821186065673828125, beamLen - 0.039999999105930328369140625, along);
        float wobble = ((0.01200000010430812835693359375 * sin((along * 16.0) - (_81.iTime * 22.0))) * _81.uWidth) / 0.07999999821186065673828125;
        float beamCore = ((exp(-powr((perp + wobble) / fast::max(_81.uWidth * 0.319999992847442626953125, 0.008000000379979610443115234375), 2.0)) * inBeam) * fired) * fireFade;
        float beamHalo = ((exp(-powr(perp / fast::max(_81.uWidth * 1.14999997615814208984375, 0.0199999995529651641845703125), 2.0)) * inBeam) * fired) * fireFade;
        float ringR = fireAge * 0.949999988079071044921875;
        float shock = (exp(-powr((d - ringR) / 0.0199999995529651641845703125, 2.0)) * fired) * exp((-fireAge) * 4.5);
        light += (_81.uColor * ((((orb * 1.10000002384185791015625) + (sparks * 0.89999997615814208984375)) + (beamHalo * 1.2000000476837158203125)) + (shock * 0.949999988079071044921875)));
        light += (_81.uCore * (((powr(orb, 2.0) * 0.89999997615814208984375) + (beamCore * 1.39999997615814208984375)) + (shock * 0.449999988079071044921875)));
    }
    float3 param_3 = light;
    float4 _496 = magicGlow(param_3);
    float4 g = _496;
    float3 col = mix(float3(_81.uBackground), g.xyz, float3(g.w));
    float a = fast::clamp(_81.uBackgroundAlpha + (g.w * (1.0 - _81.uBackgroundAlpha)), 0.0, 1.0);
    float3 _523;
    if (_81.uBackgroundAlpha > 0.00999999977648258209228515625)
    {
        _523 = col;
    }
    else
    {
        _523 = g.xyz;
    }
    fragColor = float4(_523, a);
}

fragment flair_energy_blast_frag_out flair_energy_blast_frag(constant FlairUniforms& _81 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_energy_blast_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _548;
    if (_81.flair_flipY > 0.5)
    {
        _548 = _81.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _548 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _548);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _81);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

