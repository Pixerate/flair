// flair-metal-hash: 832f19e5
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
    uint uAnimate;
    float uProgress;
    float3 uTopColor;
    float3 uMidColor;
    packed_float3 uBotColor;
    float uAngle;
    float uForce;
    float uSplash;
    int uShards;
    float uGlow;
    packed_float3 uBackground;
    float uBackgroundAlpha;
};

struct flair_neon_splash_burst_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2 subjectFitUv(thread const float2& uv, thread const float2& sz, constant FlairUniforms& _238)
{
    float canvasAspect = _238.iResolution[0u] / fast::max(_238.iResolution[1u], 1.0);
    float _370;
    if (sz.x > 3.0)
    {
        _370 = sz.x / fast::max(sz.y, 1.0);
    }
    else
    {
        _370 = 1.0;
    }
    float texAspect = _370;
    float2 q = uv - float2(0.5);
    q.x *= (canvasAspect / texAspect);
    q *= 1.37999999523162841796875;
    return q + float2(0.5);
}

static inline __attribute__((always_inline))
float sampleSubjectAlpha(thread const float2& uv, thread const float2& sz, texture2d<float> uSubject, sampler uSubjectSmplr)
{
    bool _266 = sz.x < 4.0;
    bool _272;
    if (_266)
    {
        _272 = sz.y < 4.0;
    }
    else
    {
        _272 = _266;
    }
    if (_272)
    {
        float2 p = (uv - float2(0.5)) * 2.0;
        float r1 = length(p - float2(0.0, 0.23999999463558197021484375));
        float r2 = length(p - float2(0.0, -0.23999999463558197021484375));
        float ring1 = smoothstep(0.0900000035762786865234375, 0.0199999995529651641845703125, abs(r1 - 0.2599999904632568359375)) * step(-0.20000000298023223876953125, p.y);
        float ring2 = smoothstep(0.0900000035762786865234375, 0.0199999995529651641845703125, abs(r2 - 0.2599999904632568359375)) * step(p.y, 0.20000000298023223876953125);
        return fast::clamp(ring1 + ring2, 0.0, 1.0);
    }
    bool _322 = uv.x < 0.0;
    bool _329;
    if (!_322)
    {
        _329 = uv.x > 1.0;
    }
    else
    {
        _329 = _322;
    }
    bool _336;
    if (!_329)
    {
        _336 = uv.y < 0.0;
    }
    else
    {
        _336 = _329;
    }
    bool _343;
    if (!_336)
    {
        _343 = uv.y > 1.0;
    }
    else
    {
        _343 = _336;
    }
    if (_343)
    {
        return 0.0;
    }
    return uSubject.sample(uSubjectSmplr, uv).w;
}

static inline __attribute__((always_inline))
float3 neonGrad(thread const float& y, constant FlairUniforms& _238)
{
    float t = fast::clamp(y, 0.0, 1.0);
    if (t < 0.5)
    {
        return mix(float3(_238.uBotColor), _238.uMidColor, float3(t * 2.0));
    }
    return mix(_238.uMidColor, _238.uTopColor, float3((t - 0.5) * 2.0));
}

static inline __attribute__((always_inline))
float4 over(thread const float4& acc, thread const float3& c, thread const float& a)
{
    float ca = fast::clamp(a, 0.0, 1.0);
    return float4((acc.xyz * (1.0 - ca)) + (c * ca), (acc.w * (1.0 - ca)) + ca);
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
float roundBoxSd(thread const float2& p, thread const float2& b, thread const float& r)
{
    float2 q = (abs(p) - b) + float2(r);
    return (length(fast::max(q, float2(0.0))) + fast::min(fast::max(q.x, q.y), 0.0)) - r;
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _238, texture2d<float> uSubject, sampler uSubjectSmplr)
{
    float2 uv = fragCoord / float2(_238.iResolution[0], _238.iResolution[1]);
    float aspect = _238.iResolution[0u] / fast::max(_238.iResolution[1u], 1.0);
    float2 p = (uv - float2(0.5)) * float2(aspect, 1.0);
    float2 texSz = float2(int2(uSubject.get_width(), uSubject.get_height()));
    float _432;
    if (_238.uAnimate != 0u)
    {
        _432 = smoothstep(0.0, 0.87999999523162841796875, fract(_238.iTime / 2.2000000476837158203125));
    }
    else
    {
        _432 = fast::clamp(_238.uProgress, 0.0, 1.0);
    }
    float prog = _432;
    float burst = smoothstep(0.0599999986588954925537109375, 0.980000019073486328125, prog);
    float rad = radians(_238.uAngle);
    float2 dir = float2(cos(rad), sin(rad));
    float2 perp = float2(-dir.y, dir.x);
    float2 param = uv;
    float2 param_1 = texSz;
    float2 suv = subjectFitUv(param, param_1, _238);
    float dissolve = smoothstep(0.14000000059604644775390625, 0.7200000286102294921875, prog);
    float intact = 1.0 - dissolve;
    float4 acc = float4(0.0);
    bool _490 = intact > 0.00200000009499490261077880859375;
    bool _497;
    if (_490)
    {
        _497 = suv.x > (-0.0350000001490116119384765625);
    }
    else
    {
        _497 = _490;
    }
    bool _504;
    if (_497)
    {
        _504 = suv.x < 1.03499996662139892578125;
    }
    else
    {
        _504 = _497;
    }
    bool _510;
    if (_504)
    {
        _510 = suv.y > (-0.0350000001490116119384765625);
    }
    else
    {
        _510 = _504;
    }
    bool _516;
    if (_510)
    {
        _516 = suv.y < 1.03499996662139892578125;
    }
    else
    {
        _516 = _510;
    }
    if (_516)
    {
        float px = 1.60000002384185791015625 / fast::min(_238.iResolution[0u], _238.iResolution[1u]);
        float2 param_2 = suv;
        float2 param_3 = texSz;
        float aCenter = sampleSubjectAlpha(param_2, param_3, uSubject, uSubjectSmplr);
        float2 param_4 = suv + float2(px, 0.0);
        float2 param_5 = texSz;
        float2 param_6 = suv - float2(px, 0.0);
        float2 param_7 = texSz;
        float aGradX = sampleSubjectAlpha(param_4, param_5, uSubject, uSubjectSmplr) - sampleSubjectAlpha(param_6, param_7, uSubject, uSubjectSmplr);
        float2 param_8 = suv + float2(0.0, px);
        float2 param_9 = texSz;
        float2 param_10 = suv - float2(0.0, px);
        float2 param_11 = texSz;
        float aGradY = sampleSubjectAlpha(param_8, param_9, uSubject, uSubjectSmplr) - sampleSubjectAlpha(param_10, param_11, uSubject, uSubjectSmplr);
        float edge = fast::clamp(length(float2(aGradX, aGradY)) * 1.5, 0.0, 1.0);
        float halo = 0.0;
        for (int k = 0; k < 4; k++)
        {
            float ang = (float(k) * 1.57079601287841796875) + 0.3926990032196044921875;
            float2 off = float2(cos(ang), sin(ang)) * 0.0240000002086162567138671875;
            float2 param_12 = suv + off;
            float2 param_13 = texSz;
            halo += sampleSubjectAlpha(param_12, param_13, uSubject, uSubjectSmplr);
        }
        halo = (halo + aCenter) / 5.0;
        float param_14 = (uv.y * 1.37999999523162841796875) - 0.20000000298023223876953125;
        float3 monoTint = neonGrad(param_14, _238);
        float3 monoCol = mix(monoTint * 0.7799999713897705078125, float3(0.980000019073486328125, 0.959999978542327880859375, 1.0), float3(fast::clamp((edge * 0.920000016689300537109375) + (0.180000007152557373046875 * aCenter), 0.0, 1.0)));
        float4 param_15 = acc;
        float3 param_16 = monoTint;
        float param_17 = ((halo * 0.680000007152557373046875) * _238.uGlow) * intact;
        acc = over(param_15, param_16, param_17);
        float4 param_18 = acc;
        float3 param_19 = monoCol;
        float param_20 = fast::clamp((aCenter * 0.7200000286102294921875) + (edge * 0.980000019073486328125), 0.0, 1.0) * intact;
        acc = over(param_18, param_19, param_20);
    }
    float maxShift = (burst * _238.uForce) * 0.3400000035762786865234375;
    float swirlPad = 0.20999999344348907470703125 * burst;
    float2 plasmaLo = fast::min(float2(0.0), dir * maxShift) - float2(swirlPad);
    float2 plasmaHi = fast::max(float2(1.0), float2(1.0) + (dir * maxShift)) + float2(swirlPad);
    bool _703 = burst > 0.004999999888241291046142578125;
    bool _711;
    if (_703)
    {
        _711 = _238.uSplash > 0.001000000047497451305389404296875;
    }
    else
    {
        _711 = _703;
    }
    bool _719;
    if (_711)
    {
        _719 = suv.x >= plasmaLo.x;
    }
    else
    {
        _719 = _711;
    }
    bool _727;
    if (_719)
    {
        _727 = suv.x <= plasmaHi.x;
    }
    else
    {
        _727 = _719;
    }
    bool _735;
    if (_727)
    {
        _735 = suv.y >= plasmaLo.y;
    }
    else
    {
        _735 = _727;
    }
    bool _743;
    if (_735)
    {
        _743 = suv.y <= plasmaHi.y;
    }
    else
    {
        _743 = _735;
    }
    if (_743)
    {
        float splashAcc = 0.0;
        float ridgeAcc = 0.0;
        float colorBias = 0.0;
        float2x2 turn = float2x2(float2(0.800000011920928955078125, 0.60000002384185791015625), float2(-0.60000002384185791015625, 0.800000011920928955078125));
        for (int s = 0; s < 4; s++)
        {
            float fs = float(s) / 3.0;
            float travel = (burst * _238.uForce) * (0.039999999105930328369140625 + (0.4199999868869781494140625 * fs));
            float2 samplePos = suv - ((dir * travel) * 0.7200000286102294921875);
            bool _792 = samplePos.x < (-swirlPad);
            bool _801;
            if (!_792)
            {
                _801 = samplePos.x > (1.0 + swirlPad);
            }
            else
            {
                _801 = _792;
            }
            bool _810;
            if (!_801)
            {
                _810 = samplePos.y < (-swirlPad);
            }
            else
            {
                _810 = _801;
            }
            bool _819;
            if (!_810)
            {
                _819 = samplePos.y > (1.0 + swirlPad);
            }
            else
            {
                _819 = _810;
            }
            if (_819)
            {
                continue;
            }
            float2 q0 = ((samplePos * 4.80000019073486328125) + float2(0.0, (-prog) * 1.7999999523162841796875)) + float2(fs * 1.2000000476837158203125);
            float2 param_21 = q0;
            float v0 = vnoise(param_21);
            float2 q1 = (((turn * q0) * 2.019999980926513671875) + float2(3.099999904632568359375, (-prog) * 0.699999988079071044921875)) + float2(fs * 0.800000011920928955078125);
            float2 param_22 = q1;
            float v1 = vnoise(param_22);
            float2 q2 = ((turn * q1) * 2.019999980926513671875) + float2(17.0);
            float2 param_23 = q2;
            float v2 = vnoise(param_23);
            float n1 = (0.62000000476837158203125 * v0) + (0.37999999523162841796875 * v1);
            float n2 = (0.550000011920928955078125 * v1) + (0.449999988079071044921875 * v2);
            float2 swirl = (perp * (((n1 - 0.4799999892711639404296875) * 0.36000001430511474609375) * burst)) + (dir * (((n2 - 0.5) * 0.180000007152557373046875) * burst));
            float2 param_24 = samplePos + swirl;
            float2 param_25 = texSz;
            float srcA = sampleSubjectAlpha(param_24, param_25, uSubject, uSubjectSmplr);
            if (srcA <= 0.001000000047497451305389404296875)
            {
                continue;
            }
            float filament = powr(smoothstep(0.2199999988079071044921875, 0.7799999713897705078125, n2), 1.35000002384185791015625) * (0.449999988079071044921875 + (0.550000011920928955078125 * abs(sin(n1 * 16.0))));
            float weight = (1.0 - (fs * 0.4199999868869781494140625)) * smoothstep(0.0199999995529651641845703125, 0.2599999904632568359375, burst);
            splashAcc += (((srcA * filament) * weight) * 0.805000007152557373046875);
            ridgeAcc += (((srcA * powr(filament, 1.7999999523162841796875)) * weight) * 1.2599999904632568359375);
            colorBias += (((srcA * fs) * weight) * 1.75);
        }
        if (splashAcc > 0.001000000047497451305389404296875)
        {
            float fadeTail = 1.0 - (smoothstep(0.800000011920928955078125, 1.0, prog) * 0.3499999940395355224609375);
            float plasmaA = fast::clamp((splashAcc * _238.uSplash) * fadeTail, 0.0, 1.0);
            float param_26 = ((uv.y * 1.32000005245208740234375) - 0.119999997317790985107421875) + (colorBias * 0.14000000059604644775390625);
            float3 basePlasma = neonGrad(param_26, _238);
            float3 brightPlasma = mix(basePlasma * 1.17999994754791259765625, float3(0.980000019073486328125, 0.920000016689300537109375, 1.0), float3(fast::clamp(ridgeAcc * 0.819999992847442626953125, 0.0, 0.920000016689300537109375)));
            float4 param_27 = acc;
            float3 param_28 = fast::clamp(brightPlasma, float3(0.0), float3(1.0));
            float param_29 = plasmaA;
            acc = over(param_27, param_28, param_29);
        }
    }
    int shardTotal = clamp(_238.uShards, 0, 24);
    float2 maxLaunch = dir * ((burst * _238.uForce) * 0.7200000286102294921875);
    float shardPad = 0.37999999523162841796875 + (0.180000007152557373046875 * burst);
    float2 shardLo = fast::min(float2(0.0), maxLaunch) - float2(shardPad);
    float2 shardHi = fast::max(float2(0.0), maxLaunch) + float2(shardPad);
    bool _1056 = shardTotal > 0;
    bool _1064;
    if (_1056)
    {
        _1064 = p.x >= shardLo.x;
    }
    else
    {
        _1064 = _1056;
    }
    bool _1072;
    if (_1064)
    {
        _1072 = p.x <= shardHi.x;
    }
    else
    {
        _1072 = _1064;
    }
    bool _1080;
    if (_1072)
    {
        _1080 = p.y >= shardLo.y;
    }
    else
    {
        _1080 = _1072;
    }
    bool _1088;
    if (_1080)
    {
        _1088 = p.y <= shardHi.y;
    }
    else
    {
        _1088 = _1080;
    }
    if (_1088)
    {
        float pix = 1.0 / _238.iResolution[1u];
        float pulse = 0.87999999523162841796875 + (0.2800000011920928955078125 * sin(prog * 3.141590118408203125));
        float life = 1.0 - (smoothstep(0.7799999713897705078125, 1.0, prog) * 0.4000000059604644775390625);
        for (int i = 0; i < 24; i++)
        {
            if (i >= shardTotal)
            {
                break;
            }
            float fi = float(i);
            float2 param_30 = float2((fi * 4.309999942779541015625) + 1.7000000476837158203125, (fi * 8.18999958038330078125) + 0.89999997615814208984375);
            float2 r1 = hash22(param_30);
            float2 param_31 = float2((fi * 6.730000019073486328125) + 3.2999999523162841796875, (fi * 2.4100000858306884765625) + 5.69999980926513671875);
            float2 r2 = hash22(param_31);
            float2 basePos = float2((r1.x - 0.36000001430511474609375) * 0.4199999868869781494140625, (r1.y - 0.5) * 0.4600000083446502685546875);
            float launch = (burst * _238.uForce) * (0.2199999988079071044921875 + (0.4799999892711639404296875 * r2.x));
            float2 shardCenter = (basePos + (dir * launch)) + (perp * (((r2.y - 0.5) * 0.3400000035762786865234375) * burst));
            float sz = mix(0.01400000043213367462158203125, 0.039999999105930328369140625, r2.y) * pulse;
            float2 rel = p - shardCenter;
            float reach = (sz * 4.30000019073486328125) + (pix * 4.0);
            bool _1212 = abs(rel.x) > reach;
            bool _1221;
            if (!_1212)
            {
                _1221 = abs(rel.y) > reach;
            }
            else
            {
                _1221 = _1212;
            }
            if (_1221)
            {
                continue;
            }
            float ang_1 = (r2.x * 6.28318023681640625) + (prog * (2.2000000476837158203125 + (2.7999999523162841796875 * r1.x)));
            float ca = cos(ang_1);
            float sa = sin(ang_1);
            float2 q = float2((rel.x * ca) + (rel.y * sa), ((-rel.x) * sa) + (rel.y * ca));
            float2 param_32 = q;
            float2 param_33 = float2(sz * 0.5);
            float param_34 = sz * 0.23999999463558197021484375;
            float d = roundBoxSd(param_32, param_33, param_34);
            float rim = smoothstep((sz * 0.1500000059604644775390625) + (pix * 2.0), 0.0, abs(d));
            float fill = smoothstep(pix * 2.0, (-pix) * 2.0, d) * 0.4199999868869781494140625;
            float glow = (exp((-fast::max(d, 0.0)) / (sz * 0.579999983310699462890625)) * 0.540000021457672119140625) * _238.uGlow;
            float param_35 = 0.180000007152557373046875 + (0.7200000286102294921875 * r1.y);
            float3 shardCol = mix(neonGrad(param_35, _238), float3(0.959999978542327880859375, 0.980000019073486328125, 1.0), float3((rim * 0.64999997615814208984375) + (fill * 0.25)));
            float4 param_36 = acc;
            float3 param_37 = shardCol;
            float param_38 = fast::clamp(((rim + fill) + glow) * life, 0.0, 1.0);
            acc = over(param_36, param_37, param_38);
        }
    }
    if (uv.y < 0.180000007152557373046875)
    {
        float floorFade = (smoothstep(0.180000007152557373046875, 0.0, uv.y) * 0.3400000035762786865234375) * (1.0 - (dissolve * 0.60000002384185791015625));
        float xSpread = exp(((-p.x) * p.x) * 8.0);
        float4 param_39 = acc;
        float3 param_40 = mix(float3(_238.uBotColor), _238.uMidColor, float3(0.3499999940395355224609375));
        float param_41 = floorFade * xSpread;
        acc = over(param_39, param_40, param_41);
    }
    float bgA = fast::clamp(_238.uBackgroundAlpha, 0.0, 1.0);
    float4 outPremul = float4(acc.xyz + ((float3(_238.uBackground) * bgA) * (1.0 - acc.w)), acc.w + (bgA * (1.0 - acc.w)));
    float3 _1414;
    if (outPremul.w > 9.9999997473787516355514526367188e-05)
    {
        _1414 = outPremul.xyz / float3(outPremul.w);
    }
    else
    {
        _1414 = float3(_238.uBackground);
    }
    float3 outRgb = _1414;
    fragColor = float4(fast::clamp(outRgb, float3(0.0), float3(1.0)), fast::clamp(outPremul.w, 0.0, 1.0));
}

fragment flair_neon_splash_burst_frag_out flair_neon_splash_burst_frag(constant FlairUniforms& _238 [[buffer(0)]], texture2d<float> uSubject [[texture(1)]], sampler uSubjectSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_neon_splash_burst_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1450;
    if (_238.flair_flipY > 0.5)
    {
        _1450 = _238.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1450 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1450);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _238, uSubject, uSubjectSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

