// flair-metal-hash: e46f8ad8
#pragma clang diagnostic ignored "-Wunused-variable"
#pragma clang diagnostic ignored "-Wunused-const-variable"
#pragma clang diagnostic ignored "-Wmissing-prototypes"
#pragma clang diagnostic ignored "-Wmissing-braces"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

template<typename T, size_t Num>
struct spvUnsafeArray
{
    T elements[Num ? Num : 1];
    
    thread T& operator [] (size_t pos) thread
    {
        return elements[pos];
    }
    constexpr const thread T& operator [] (size_t pos) const thread
    {
        return elements[pos];
    }
    
    device T& operator [] (size_t pos) device
    {
        return elements[pos];
    }
    constexpr const device T& operator [] (size_t pos) const device
    {
        return elements[pos];
    }
    
    constexpr const constant T& operator [] (size_t pos) const constant
    {
        return elements[pos];
    }
    
    threadgroup T& operator [] (size_t pos) threadgroup
    {
        return elements[pos];
    }
    constexpr const threadgroup T& operator [] (size_t pos) const threadgroup
    {
        return elements[pos];
    }
};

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
    float uSize;
    uint uAnimate;
    float uProgress;
    float uAngle;
    float uSplash;
    float uGlow;
    float uShards;
    float3 uColorA;
    float3 uColorB;
    float3 uColorC;
    packed_float3 uBackground;
    float uBackgroundAlpha;
};

constant spvUnsafeArray<float2, 4> _815 = spvUnsafeArray<float2, 4>({ float2(0.707109987735748291015625), float2(-0.707109987735748291015625, 0.707109987735748291015625), float2(-0.707109987735748291015625), float2(0.707109987735748291015625, -0.707109987735748291015625) });

struct flair_neon_splash_burst_frag_out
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
float nsbFbm(thread const float2& q, thread const float& drift)
{
    float2x2 turn = float2x2(float2(0.800000011920928955078125, 0.60000002384185791015625), float2(-0.60000002384185791015625, 0.800000011920928955078125));
    float2 q0 = q + float2(0.0, -drift);
    float2 param = q0;
    float v0 = vnoise(param);
    float2 q1 = ((turn * q0) * 2.0699999332427978515625) + float2(3.099999904632568359375, (-drift) * 0.449999988079071044921875);
    float2 param_1 = q1;
    float v1 = vnoise(param_1);
    return (0.63999998569488525390625 * v0) + (0.36000001430511474609375 * v1);
}

static inline __attribute__((always_inline))
float subjectAt(thread const float2& q, thread const float& blur, thread const float2& fitBox, thread const float& mipScale, thread const bool& hasTex, texture2d<float> uSubject, sampler uSubjectSmplr)
{
    if (!hasTex)
    {
        float2 nq = q / float2(fast::max(fitBox.y, 0.00999999977648258209228515625));
        float r1 = length(nq - float2(0.0, 0.20999999344348907470703125));
        float r2 = length(nq - float2(0.0, -0.20999999344348907470703125));
        float b = fast::max(blur, 0.008000000379979610443115234375) * 1.5;
        float s1 = smoothstep(0.07999999821186065673828125, 0.07999999821186065673828125 - b, abs(r1 - 0.23000000417232513427734375)) * step(-0.180000007152557373046875, nq.y);
        float s2 = smoothstep(0.07999999821186065673828125, 0.07999999821186065673828125 - b, abs(r2 - 0.23000000417232513427734375)) * step(nq.y, 0.180000007152557373046875);
        return fast::clamp(s1 + s2, 0.0, 1.0);
    }
    float2 suv = (q / fitBox) + float2(0.5);
    bool _359 = suv.x < 0.0;
    bool _366;
    if (!_359)
    {
        _366 = suv.x > 1.0;
    }
    else
    {
        _366 = _359;
    }
    bool _373;
    if (!_366)
    {
        _373 = suv.y < 0.0;
    }
    else
    {
        _373 = _366;
    }
    bool _380;
    if (!_373)
    {
        _380 = suv.y > 1.0;
    }
    else
    {
        _380 = _373;
    }
    if (_380)
    {
        return 0.0;
    }
    float lod = fast::clamp(log2(fast::max(blur * mipScale, 1.0)), 0.0, 6.0);
    return uSubject.sample(uSubjectSmplr, suv, level(lod)).w;
}

static inline __attribute__((always_inline))
float3 neonGrad(thread const float& t, constant FlairUniforms& _220)
{
    float s = fast::clamp(t, 0.0, 1.0);
    if (s < 0.5)
    {
        return mix(_220.uColorC, _220.uColorB, float3(s * 2.0));
    }
    return mix(_220.uColorB, _220.uColorA, float3((s - 0.5) * 2.0));
}

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float roundBoxSd(thread const float2& p, thread const float2& b, thread const float& r)
{
    float2 q = (abs(p) - b) + float2(r);
    return (length(fast::max(q, float2(0.0))) + fast::min(fast::max(q.x, q.y), 0.0)) - r;
}

static inline __attribute__((always_inline))
void flair_opaqueImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _220, texture2d<float> uSubject, sampler uSubjectSmplr)
{
    float2 uv = fragCoord / float2(_220.iResolution[0], _220.iResolution[1]);
    float aspect = _220.iResolution[0u] / fast::max(_220.iResolution[1u], 1.0);
    float px = 1.0 / fast::max(_220.iResolution[1u], 1.0);
    float2 p = (uv - float2(0.5)) * float2(aspect, 1.0);
    float2 texSz = float2(int2(uSubject.get_width(), uSubject.get_height()));
    bool hasTex = texSz.x > 3.0;
    float _443;
    if (hasTex)
    {
        _443 = texSz.x / fast::max(texSz.y, 1.0);
    }
    else
    {
        _443 = 1.0;
    }
    float texAspect = _443;
    float fitH = fast::min(_220.uSize, (aspect * _220.uSize) / fast::max(texAspect, 0.00999999977648258209228515625));
    float2 fitBox = float2(fitH * texAspect, fitH);
    float2 fitHalf = fitBox * 0.5;
    float _477;
    if (hasTex)
    {
        _477 = texSz.y / fast::max(fitH, 0.00999999977648258209228515625);
    }
    else
    {
        _477 = 1.0;
    }
    float mipScale = _477;
    float _493;
    if (_220.uAnimate != 0u)
    {
        _493 = fract(_220.iTime / 3.400000095367431640625);
    }
    else
    {
        _493 = 0.3499999940395355224609375;
    }
    float cyc = _493;
    float _509;
    if (_220.uAnimate != 0u)
    {
        _509 = smoothstep(0.0, 0.10999999940395355224609375, cyc);
    }
    else
    {
        _509 = 1.0;
    }
    float ignite = _509;
    float _521;
    if (_220.uAnimate != 0u)
    {
        _521 = fast::clamp((cyc - 0.2199999988079071044921875) / 0.680000007152557373046875, 0.0, 1.0);
    }
    else
    {
        _521 = fast::clamp(_220.uProgress, 0.0, 1.0);
    }
    float burst = _521;
    float rad = radians(_220.uAngle);
    float2 dir = float2(cos(rad), sin(rad));
    float2 perp = float2(-dir.y, dir.x);
    float along = dot(p, dir);
    float across = dot(p, perp);
    float span = (abs(fitHalf.x * dir.x) + abs(fitHalf.y * dir.y)) + 0.0599999986588954925537109375;
    float front = mix(-span, span + 0.180000007152557373046875, smoothstep(0.0, 0.7200000286102294921875, burst));
    float2 param = p * 6.5;
    float param_1 = burst * 1.39999997615814208984375;
    float frontWarp = (nsbFbm(param, param_1) - 0.5) * 0.1599999964237213134765625;
    float waveDist = (along + frontWarp) - front;
    float _610;
    if (burst <= 0.001000000047497451305389404296875)
    {
        _610 = 1.0;
    }
    else
    {
        _610 = smoothstep(-0.04500000178813934326171875, 0.04500000178813934326171875, waveDist);
    }
    float keepMask = _610;
    float activeWave = smoothstep(0.0, 0.070000000298023223876953125, burst) * (1.0 - smoothstep(0.680000007152557373046875, 0.89999997615814208984375, burst));
    float frontFlare = exp(-powr(waveDist / 0.0320000015199184417724609375, 2.0)) * activeWave;
    float3 light = float3(0.0);
    float activity = mix(0.2800000011920928955078125, 1.0, ignite) * (1.0 - (smoothstep(0.87999999523162841796875, 0.99500000476837158203125, burst) * 0.7200000286102294921875));
    float stageHalo = (exp((-dot(p * float2(0.699999988079071044921875, 1.25), p * float2(0.699999988079071044921875, 1.25))) * 6.5) * 0.1500000059604644775390625) * activity;
    light += (mix(_220.uColorB, _220.uColorC, float3(0.3499999940395355224609375)) * stageHalo);
    float haloPad = 0.07999999821186065673828125;
    bool _679 = ignite > 0.00200000009499490261077880859375;
    bool _687;
    if (_679)
    {
        _687 = (keepMask > 0.00200000009499490261077880859375) || (frontFlare > 0.00999999977648258209228515625);
    }
    else
    {
        _687 = _679;
    }
    bool _698;
    if (_687)
    {
        _698 = abs(p.x) < (fitHalf.x + haloPad);
    }
    else
    {
        _698 = _687;
    }
    bool _709;
    if (_698)
    {
        _709 = abs(p.y) < (fitHalf.y + haloPad);
    }
    else
    {
        _709 = _698;
    }
    if (_709)
    {
        float2 param_2 = p;
        float param_3 = px * 1.0;
        float2 param_4 = fitBox;
        float param_5 = mipScale;
        bool param_6 = hasTex;
        float aRaw = subjectAt(param_2, param_3, param_4, param_5, param_6, uSubject, uSubjectSmplr);
        float2 param_7 = p;
        float param_8 = px * 4.5;
        float2 param_9 = fitBox;
        float param_10 = mipScale;
        bool param_11 = hasTex;
        float aSoft = subjectAt(param_7, param_8, param_9, param_10, param_11, uSubject, uSubjectSmplr);
        float eps = fast::max(px * 1.60000002384185791015625, 0.002199999988079071044921875);
        float2 param_12 = p + float2(eps, 0.0);
        float param_13 = px * 1.10000002384185791015625;
        float2 param_14 = fitBox;
        float param_15 = mipScale;
        bool param_16 = hasTex;
        float gx = subjectAt(param_12, param_13, param_14, param_15, param_16, uSubject, uSubjectSmplr) - aRaw;
        float2 param_17 = p + float2(0.0, eps);
        float param_18 = px * 1.10000002384185791015625;
        float2 param_19 = fitBox;
        float param_20 = mipScale;
        bool param_21 = hasTex;
        float gy = subjectAt(param_17, param_18, param_19, param_20, param_21, uSubject, uSubjectSmplr) - aRaw;
        float gradEdge = fast::clamp(length(float2(gx, gy)) * 2.2000000476837158203125, 0.0, 1.0);
        float coreEdge = powr(gradEdge, 2.2000000476837158203125);
        float bloom = 0.0;
        float rBloom = 0.0280000008642673492431640625;
        for (int k = 0; k < 4; k++)
        {
            float2 param_22 = p + (_815[k] * rBloom);
            float param_23 = rBloom * 0.699999988079071044921875;
            float2 param_24 = fitBox;
            float param_25 = mipScale;
            bool param_26 = hasTex;
            bloom += subjectAt(param_22, param_23, param_24, param_25, param_26, uSubject, uSubjectSmplr);
        }
        bloom = (bloom + aSoft) / 5.0;
        float colT = (0.5 + (0.519999980926513671875 * (p.y / fast::max(fitHalf.y, 0.100000001490116119384765625)))) + (0.180000007152557373046875 * (p.x / fast::max(fitHalf.x, 0.119999997317790985107421875)));
        float param_27 = colT;
        float3 subjTint = neonGrad(param_27, _220);
        float3 subjRim = mix(subjTint, float3(1.0, 0.920000016689300537109375, 1.0), float3(0.37999999523162841796875));
        float3 subjGlow = ((subjTint * (((bloom * 0.64999997615814208984375) + (aSoft * 0.1599999964237213134765625)) + (gradEdge * 1.5499999523162841796875))) + (subjRim * (coreEdge * 0.949999988079071044921875))) + (_220.uColorB * (aRaw * 0.14000000059604644775390625));
        light += ((subjGlow * keepMask) * ignite);
        float arcStrength = ((gradEdge + (aRaw * 0.75)) + (bloom * 0.3499999940395355224609375)) * frontFlare;
        light += (((mix(_220.uColorA, float3(1.0, 0.920000016689300537109375, 1.0), float3(0.449999988079071044921875)) * arcStrength) * 1.5499999523162841796875) * ignite);
    }
    float plumeOut = 1.0 - smoothstep(0.800000011920928955078125, 0.98500001430511474609375, burst);
    float plumeEnv = (smoothstep(0.014999999664723873138427734375, 0.1500000059604644775390625, burst) * plumeOut) * ignite;
    float maxTravel = (burst * _220.uSplash) * 0.579999983310699462890625;
    float splashPad = 0.2199999988079071044921875 * (0.3499999940395355224609375 + (0.64999997615814208984375 * burst));
    float2 splashLo = ((-fitHalf) + fast::min(float2(0.0), dir * maxTravel)) - float2(splashPad);
    float2 splashHi = (fitHalf + fast::max(float2(0.0), dir * maxTravel)) + float2(splashPad);
    bool _979 = plumeEnv > 0.00200000009499490261077880859375;
    bool _985;
    if (_979)
    {
        _985 = _220.uSplash > 0.001000000047497451305389404296875;
    }
    else
    {
        _985 = _979;
    }
    bool _993;
    if (_985)
    {
        _993 = p.x >= splashLo.x;
    }
    else
    {
        _993 = _985;
    }
    bool _1001;
    if (_993)
    {
        _1001 = p.x <= splashHi.x;
    }
    else
    {
        _1001 = _993;
    }
    bool _1009;
    if (_1001)
    {
        _1009 = p.y >= splashLo.y;
    }
    else
    {
        _1009 = _1001;
    }
    bool _1017;
    if (_1009)
    {
        _1017 = p.y <= splashHi.y;
    }
    else
    {
        _1017 = _1009;
    }
    if (_1017)
    {
        float3 splashLight = float3(0.0);
        for (int s = 0; s < 3; s++)
        {
            float fs = float(s) * 0.5;
            float travel = (burst * _220.uSplash) * (0.039999999105930328369140625 + (0.519999980926513671875 * fs));
            float2 qBase = p - (dir * travel);
            bool _1057 = abs(qBase.x) > (fitHalf.x + splashPad);
            bool _1069;
            if (!_1057)
            {
                _1069 = abs(qBase.y) > (fitHalf.y + splashPad);
            }
            else
            {
                _1069 = _1057;
            }
            if (_1069)
            {
                continue;
            }
            float2 flowUv = float2(((dot(qBase, dir) * 2.400000095367431640625) - (burst * 2.599999904632568359375)) + (fs * 0.75), (dot(qBase, perp) * 6.80000019073486328125) + (fs * 1.39999997615814208984375));
            float2 param_28 = flowUv;
            float param_29 = burst * 0.75;
            float n1 = nsbFbm(param_28, param_29);
            float2 param_30 = float2((flowUv.x * 2.2000000476837158203125) - (fs * 1.2999999523162841796875), (flowUv.y * 3.400000095367431640625) + (n1 * 2.599999904632568359375));
            float n2 = vnoise(param_30);
            float2 curl = (perp * (((n1 - 0.4699999988079071044921875) * 0.2199999988079071044921875) * (0.2800000011920928955078125 + (0.7200000286102294921875 * burst)))) + (dir * (((n2 - 0.449999988079071044921875) * 0.14000000059604644775390625) * burst));
            float2 param_31 = qBase + curl;
            float param_32 = 0.0040000001899898052215576171875 + (0.00999999977648258209228515625 * fs);
            float2 param_33 = fitBox;
            float param_34 = mipScale;
            bool param_35 = hasTex;
            float src = subjectAt(param_31, param_32, param_33, param_34, param_35, uSubject, uSubjectSmplr);
            if (src <= 0.00200000009499490261077880859375)
            {
                continue;
            }
            float ridge = powr(fast::clamp(1.0 - abs((2.0 * n1) - 1.0), 0.0, 1.0), 2.400000095367431640625);
            float tongue = smoothstep(0.3499999940395355224609375, 0.87999999523162841796875, n2) * (0.25 + (0.75 * ridge));
            float stepW = ((1.0 - (fs * 0.25)) * src) * tongue;
            float gradPos = fast::clamp(((0.20000000298023223876953125 + (0.550000011920928955078125 * fs)) + ((p.y / fast::max(fitH, 0.2199999988079071044921875)) * 0.37999999523162841796875)) + ((n1 - 0.5) * 0.23999999463558197021484375), 0.0, 1.0);
            float param_36 = gradPos;
            float3 stepTint = neonGrad(param_36, _220);
            float3 crestCol = (mix(stepTint, float3(1.0, 0.89999997615814208984375, 1.0), float3(0.4799999892711639404296875)) * powr(ridge * src, 2.2999999523162841796875)) * smoothstep(0.4600000083446502685546875, 0.89999997615814208984375, n2);
            splashLight += ((((stepTint * stepW) * 2.0499999523162841796875) + (crestCol * 1.14999997615814208984375)) * (1.0 - (fs * 0.1599999964237213134765625)));
        }
        float2 flowCoord = p - (dir * ((burst * _220.uSplash) * 0.4199999868869781494140625));
        float2 param_37 = flowCoord;
        float param_38 = 0.0320000015199184417724609375;
        float2 param_39 = fitBox;
        float param_40 = mipScale;
        bool param_41 = hasTex;
        float dropMask = subjectAt(param_37, param_38, param_39, param_40, param_41, uSubject, uSubjectSmplr);
        if (dropMask > 0.004999999888241291046142578125)
        {
            float sprayFade = smoothstep(0.0500000007450580596923828125, 0.23999999463558197021484375, burst);
            float2 flowLocal = float2(dot(flowCoord, dir), dot(flowCoord, perp));
            float2 g1 = flowLocal * 17.0;
            float2 param_42 = floor(g1) + float2(3.7000000476837158203125, 11.1000003814697265625);
            float2 h1 = hash22(param_42);
            float d1 = length((fract(g1) - float2(0.5)) - ((h1 - float2(0.5)) * 0.62000000476837158203125));
            float sp1 = ((exp(((-d1) * d1) * 64.0) * step(0.36000001430511474609375, h1.x)) * dropMask) * sprayFade;
            float param_43 = fast::clamp((0.20000000298023223876953125 + (0.75 * h1.y)) + ((p.y / fast::max(fitH, 0.25)) * 0.25), 0.0, 1.0);
            float3 c1 = neonGrad(param_43, _220);
            float2 g2 = (flowLocal * 29.0) + float2(4.19999980926513671875, 7.900000095367431640625);
            float2 param_44 = floor(g2) + float2(9.1000003814697265625, 2.2999999523162841796875);
            float2 h2 = hash22(param_44);
            float d2 = length((fract(g2) - float2(0.5)) - ((h2 - float2(0.5)) * 0.64999997615814208984375));
            float sp2 = ((exp(((-d2) * d2) * 72.0) * step(0.439999997615814208984375, h2.x)) * dropMask) * sprayFade;
            float param_45 = fast::clamp(0.1500000059604644775390625 + (0.800000011920928955078125 * h2.y), 0.0, 1.0);
            float3 c2 = neonGrad(param_45, _220);
            splashLight += (((c1 * sp1) * 2.099999904632568359375) + ((mix(c2, float3(1.0, 0.939999997615814208984375, 1.0), float3(0.300000011920928955078125)) * sp2) * 1.7000000476837158203125));
        }
        light += (splashLight * plumeEnv);
    }
    float shardFade = 1.0 - smoothstep(0.839999973773956298828125, 0.9900000095367431640625, burst);
    float2 shardLaunchMax = dir * ((burst * _220.uSplash) * 0.660000026226043701171875);
    float shardBound = fast::max(fitHalf.x, fitHalf.y) + 0.439999997615814208984375;
    float2 shardLo = fast::min(float2(0.0), shardLaunchMax) - float2(shardBound);
    float2 shardHi = fast::max(float2(0.0), shardLaunchMax) + float2(shardBound);
    bool _1450 = (_220.uShards > 0.004999999888241291046142578125) && (ignite > 0.00200000009499490261077880859375);
    bool _1458;
    if (_1450)
    {
        _1458 = p.x >= shardLo.x;
    }
    else
    {
        _1458 = _1450;
    }
    bool _1466;
    if (_1458)
    {
        _1466 = p.x <= shardHi.x;
    }
    else
    {
        _1466 = _1458;
    }
    bool _1474;
    if (_1466)
    {
        _1474 = p.y >= shardLo.y;
    }
    else
    {
        _1474 = _1466;
    }
    bool _1482;
    if (_1474)
    {
        _1482 = p.y <= shardHi.y;
    }
    else
    {
        _1482 = _1474;
    }
    if (_1482)
    {
        float cycPhase = cyc * 6.28318500518798828125;
        float2 shardCenter;
        float shardAlpha;
        float _1675;
        for (int i = 0; i < 12; i++)
        {
            float fi = float(i);
            float2 param_46 = float2((fi * 4.309999942779541015625) + 1.7000000476837158203125, (fi * 8.18999958038330078125) + 0.89999997615814208984375);
            float2 r1 = hash22(param_46);
            float2 param_47 = float2((fi * 6.730000019073486328125) + 3.2999999523162841796875, (fi * 2.4100000858306884765625) + 5.69999980926513671875);
            float2 r2 = hash22(param_47);
            bool isAmbient = i < 4;
            if (isAmbient)
            {
                float2 ambPos = float2((r1.x - 0.5) * (fitBox.x + 0.3400000035762786865234375), (r1.y - 0.5) * (fitBox.y + 0.23999999463558197021484375));
                shardCenter = ambPos + (float2(cos(cycPhase + (r2.x * 6.280000209808349609375)), sin(cycPhase + (r2.y * 6.280000209808349609375))) * 0.039999999105930328369140625);
                shardAlpha = ((ignite * (1.0 - smoothstep(0.75, 0.980000019073486328125, burst))) * _220.uShards) * 0.85000002384185791015625;
            }
            else
            {
                float2 basePos = float2(((r1.x - 0.5) * fitBox.x) * 0.89999997615814208984375, ((r1.y - 0.5) * fitBox.y) * 0.89999997615814208984375);
                float launch = (burst * _220.uSplash) * (0.14000000059604644775390625 + (0.540000021457672119140625 * r2.x));
                shardCenter = (basePos + (dir * launch)) + (perp * (((r2.y - 0.5) * 0.37999999523162841796875) * burst));
                shardAlpha = ((smoothstep(0.039999999105930328369140625, 0.20000000298023223876953125, burst) * shardFade) * ignite) * _220.uShards;
            }
            if (shardAlpha <= 0.0040000001899898052215576171875)
            {
                continue;
            }
            float sz = mix(0.010999999940395355224609375, 0.0280000008642673492431640625, r2.y);
            float2 rel = p - shardCenter;
            float reach = (sz * 3.400000095367431640625) + (px * 4.0);
            bool _1656 = abs(rel.x) > reach;
            bool _1665;
            if (!_1656)
            {
                _1665 = abs(rel.y) > reach;
            }
            else
            {
                _1665 = _1656;
            }
            if (_1665)
            {
                continue;
            }
            if (isAmbient)
            {
                _1675 = sin(cycPhase + fi) * 0.4000000059604644775390625;
            }
            else
            {
                _1675 = burst * (2.599999904632568359375 + (2.7999999523162841796875 * r1.x));
            }
            float ang = (r2.x * 6.28318023681640625) + _1675;
            float ca = cos(ang);
            float sa = sin(ang);
            float2 q = float2((rel.x * ca) + (rel.y * sa), ((-rel.x) * sa) + (rel.y * ca));
            float2 param_48 = q;
            float2 param_49 = float2(sz * 0.5);
            float param_50 = sz * 0.2199999988079071044921875;
            float d = roundBoxSd(param_48, param_49, param_50);
            float rim = exp(-powr(d / fast::max(px * 1.5, sz * 0.0949999988079071044921875), 2.0));
            float fillTint = smoothstep(px * 1.5, (-px) * 1.5, d) * 0.1599999964237213134765625;
            float bloomSh = exp((-fast::max(d, 0.0)) / fast::max(sz * 0.449999988079071044921875, 0.004999999888241291046142578125)) * 0.4199999868869781494140625;
            float param_51 = fast::clamp(0.119999997317790985107421875 + (0.800000011920928955078125 * r1.y), 0.0, 1.0);
            float3 shCol = neonGrad(param_51, _220);
            float3 shLight = (shCol * (((rim * 1.25) + fillTint) + bloomSh)) + ((mix(shCol, float3(1.0), float3(0.5)) * rim) * 0.2800000011920928955078125);
            light += (shLight * shardAlpha);
        }
    }
    if (uv.y < 0.20000000298023223876953125)
    {
        float floorEnv = mix(0.2800000011920928955078125, 1.0, ignite) * (1.0 - (smoothstep(0.839999973773956298828125, 0.99500000476837158203125, burst) * 0.7200000286102294921875));
        float floorY = smoothstep(0.20000000298023223876953125, 0.0, uv.y);
        float floorX = exp(((-p.x) * p.x) / fast::max((fitHalf.x * fitHalf.x) * 2.400000095367431640625, 0.1599999964237213134765625));
        light += ((((mix(_220.uColorC, _220.uColorB, float3(0.4799999892711639404296875)) * floorY) * floorX) * 0.3400000035762786865234375) * floorEnv);
    }
    float3 scaled = fast::max(light, float3(0.0)) * (0.4799999892711639404296875 + (_220.uGlow * 0.439999997615814208984375));
    float3 lit = float3(1.0) - exp(-scaled);
    fragColor = float4(fast::clamp(float3(_220.uBackground) + lit, float3(0.0), float3(1.0)), 1.0);
}

static inline __attribute__((always_inline))
float4 flair_backgroundOpacity(thread const float4& c, thread const float3& bg, thread const float& opacity)
{
    if (opacity >= 1.0)
    {
        return c;
    }
    float3 d = fast::clamp(c.xyz, float3(0.0), float3(1.0)) - bg;
    float3 room = mix(bg, float3(1.0) - bg, step(float3(0.0), d));
    float3 k = abs(d) / fast::max(room, float3(9.9999997473787516355514526367188e-05));
    float a = fast::clamp(fast::max(k.x, fast::max(k.y, k.z)), 0.0, 1.0);
    float3 _1914;
    if (a > 0.0)
    {
        _1914 = bg + (d / float3(a));
    }
    else
    {
        _1914 = bg;
    }
    float3 fg = _1914;
    float alpha = a + (opacity * (1.0 - a));
    float3 _1936;
    if (alpha > 0.0)
    {
        _1936 = ((fg * a) + ((bg * opacity) * (1.0 - a))) / float3(alpha);
    }
    else
    {
        _1936 = bg;
    }
    float3 col = _1936;
    return float4(col, alpha * c.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _220, texture2d<float> uSubject, sampler uSubjectSmplr)
{
    float2 param_1 = fragCoord;
    float4 param;
    flair_opaqueImage(param, param_1, _220, uSubject, uSubjectSmplr);
    fragColor = param;
    float4 param_2 = fragColor;
    float3 param_3 = float3(_220.uBackground);
    float param_4 = _220.uBackgroundAlpha;
    fragColor = flair_backgroundOpacity(param_2, param_3, param_4);
}

fragment flair_neon_splash_burst_frag_out flair_neon_splash_burst_frag(constant FlairUniforms& _220 [[buffer(0)]], texture2d<float> uSubject [[texture(1)]], sampler uSubjectSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_neon_splash_burst_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1993;
    if (_220.flair_flipY > 0.5)
    {
        _1993 = _220.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1993 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1993);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _220, uSubject, uSubjectSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

