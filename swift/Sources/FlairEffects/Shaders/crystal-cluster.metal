// flair-metal-hash: 61bc629e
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
    float3 uColorA;
    float3 uColorB;
    float3 uHighlight;
    packed_float3 uBackground;
    float uBackgroundAlpha;
    float uScale;
    float uShimmer;
    float uFrost;
    uint uAnimate;
    float uProgress;
};

struct flair_crystal_cluster_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float4 overPremul(thread const float4& acc, thread const float3& rgb, thread const float& a)
{
    float k = fast::clamp(a, 0.0, 1.0);
    return float4((acc.xyz * (1.0 - k)) + (rgb * k), (acc.w * (1.0 - k)) + k);
}

static inline __attribute__((always_inline))
float2x2 rot(thread const float& a)
{
    float c = cos(a);
    float s = sin(a);
    return float2x2(float2(c, s), float2(-s, c));
}

static inline __attribute__((always_inline))
float sdCrystal(thread const float2& q, thread const float& w, thread const float& h, thread const float& apexH)
{
    float bodyH = fast::max(h - apexH, 0.00200000009499490261077880859375);
    float taperW = w * (0.819999992847442626953125 + (0.180000007152557373046875 * fast::clamp(q.y / bodyH, 0.0, 1.0)));
    float dSide = abs(q.x) - taperW;
    float dBot = -q.y;
    float2 roofN = fast::normalize(float2(apexH, taperW));
    float dRoof = dot(float2(abs(q.x), q.y - bodyH), roofN) - (taperW * roofN.x);
    float dTop = q.y - h;
    return fast::max(fast::max(dSide, dBot), fast::max(dRoof, dTop));
}

static inline __attribute__((always_inline))
float4 drawSpire(thread const float4& acc, thread const float2& p, thread const float2& basePos, thread const float& angle, thread const float& wBase, thread const float& h, thread const float& grow, thread const float& tintBias, thread const float& lightPhase, thread const float& px, constant FlairUniforms& _414)
{
    if (grow <= 0.02999999932944774627685546875)
    {
        return acc;
    }
    float w = wBase * (0.3499999940395355224609375 + (0.64999997615814208984375 * smoothstep(0.02999999932944774627685546875, 0.3499999940395355224609375, grow)));
    float curH = fast::max(h * grow, w * 1.4500000476837158203125);
    float apexH = fast::min(curH * 0.36000001430511474609375, w * 1.5);
    float2 d = p - basePos;
    float maxR = curH + (w * 1.60000002384185791015625);
    bool _221 = abs(d.x) > maxR;
    bool _230;
    if (!_221)
    {
        _230 = abs(d.y) > maxR;
    }
    else
    {
        _230 = _221;
    }
    if (_230)
    {
        return acc;
    }
    float param = -angle;
    float2 q = rot(param) * d;
    bool _245 = q.y < (-0.0199999995529651641845703125);
    bool _255;
    if (!_245)
    {
        _255 = q.y > (curH + 0.0199999995529651641845703125);
    }
    else
    {
        _255 = _245;
    }
    bool _266;
    if (!_255)
    {
        _266 = abs(q.x) > (w * 1.2999999523162841796875);
    }
    else
    {
        _266 = _255;
    }
    if (_266)
    {
        return acc;
    }
    float2 param_1 = q;
    float param_2 = w;
    float param_3 = curH;
    float param_4 = apexH;
    float sd = sdCrystal(param_1, param_2, param_3, param_4);
    float cov = 1.0 - smoothstep((-px) * 1.2000000476837158203125, px * 1.2000000476837158203125, sd);
    if (cov <= 0.00200000009499490261077880859375)
    {
        return acc;
    }
    float bodyH = fast::max(curH - apexH, 0.00200000009499490261077880859375);
    float u = fast::clamp(q.y / fast::max(curH, 9.9999997473787516355514526367188e-05), 0.0, 1.0);
    float taperW = w * (0.819999992847442626953125 + (0.180000007152557373046875 * fast::clamp(q.y / bodyH, 0.0, 1.0)));
    float xn = q.x / fast::max(taperW, 9.9999997473787516355514526367188e-05);
    float ridgeL = -0.36000001430511474609375;
    float ridgeR = 0.37999999523162841796875;
    bool inCrown = q.y > (bodyH - (((1.0 - abs(xn)) * apexH) * 0.180000007152557373046875));
    float lightDir = sin(lightPhase + (angle * 1.5));
    float facetShade;
    if (inCrown)
    {
        float _356;
        if (xn < 0.039999999105930328369140625)
        {
            _356 = 0.939999997615814208984375 + (0.20000000298023223876953125 * lightDir);
        }
        else
        {
            _356 = 1.15999996662139892578125 - (0.14000000059604644775390625 * lightDir);
        }
        facetShade = _356;
    }
    else
    {
        if (xn < ridgeL)
        {
            facetShade = 0.63999998569488525390625 + (0.14000000059604644775390625 * lightDir);
        }
        else
        {
            if (xn < ridgeR)
            {
                facetShade = 1.019999980926513671875 + (0.119999997317790985107421875 * lightDir);
            }
            else
            {
                facetShade = 0.800000011920928955078125 - (0.180000007152557373046875 * lightDir);
            }
        }
    }
    float purpleMix = fast::clamp(smoothstep(0.1599999964237213134765625, 0.819999992847442626953125, u) * tintBias, 0.0, 1.0);
    float3 baseCol = mix(_414.uColorA, _414.uColorB, float3(purpleMix));
    float innerGlow = (1.0 - smoothstep(0.0, 0.85000002384185791015625, abs(xn))) * (0.25 + (0.4000000059604644775390625 * (1.0 - u)));
    float striation = 0.959999978542327880859375 + (0.039999999105930328369140625 * sin((q.y * 140.0) + (xn * 6.0)));
    float3 col = ((baseCol * facetShade) * striation) + ((mix(_414.uColorA, _414.uHighlight, float3(0.5)) * innerGlow) * 0.4000000059604644775390625);
    float vRidge = fast::min(abs(xn - ridgeL), abs(xn - ridgeR)) * taperW;
    float crownSeam = abs(q.y - (bodyH - (((1.0 - abs(xn)) * apexH) * 0.180000007152557373046875)));
    float edgeGlow = ((exp((-vRidge) / fast::max(px * 2.400000095367431640625, 0.002799999900162220001220703125)) * (inCrown ? 0.3499999940395355224609375 : 0.7200000286102294921875)) + (exp((-crownSeam) / fast::max(px * 2.5, 0.0030000000260770320892333984375)) * 0.7799999713897705078125)) + (exp((-abs(sd)) / fast::max(px * 2.400000095367431640625, 0.0030000000260770320892333984375)) * 0.819999992847442626953125);
    float band = (exp(-powr((u - fract((lightPhase * 0.1599999964237213134765625) + (tintBias * 0.4000000059604644775390625))) / 0.14000000059604644775390625, 2.0)) * _414.uShimmer) * 0.4199999868869781494140625;
    col += (_414.uHighlight * ((edgeGlow * 0.560000002384185791015625) + (band * (inCrown ? 0.949999988079071044921875 : 0.550000011920928955078125))));
    float crystalAlpha = cov * fast::clamp(0.86000001430511474609375 + (0.14000000059604644775390625 * edgeGlow), 0.0, 1.0);
    float4 param_5 = acc;
    float3 param_6 = fast::clamp(col, float3(0.0), float3(1.0));
    float param_7 = crystalAlpha;
    return overPremul(param_5, param_6, param_7);
}

static inline __attribute__((always_inline))
float starGlint(thread const float2& d, thread const float& sz)
{
    float r = length(d);
    float c = exp(((-r) * r) / fast::max((sz * sz) * 0.14000000059604644775390625, 9.9999999747524270787835121154785e-07));
    float ax = exp((-abs(d.x)) / (sz * 0.0900000035762786865234375)) * exp((-abs(d.y)) / sz);
    float ay = exp((-abs(d.y)) / (sz * 0.0900000035762786865234375)) * exp((-abs(d.x)) / sz);
    return c + (0.75 * (ax + ay));
}

static inline __attribute__((always_inline))
float4 addGlint(thread const float4& acc, thread const float2& p, thread const float2& gPos, thread const float& idx, thread const float& grow, thread const float& lightPhase, constant FlairUniforms& _414)
{
    float2 rel = p - gPos;
    float sz = 0.054999999701976776123046875;
    bool _658 = abs(rel.x) > (sz * 1.39999997615814208984375);
    bool _668;
    if (!_658)
    {
        _668 = abs(rel.y) > (sz * 1.39999997615814208984375);
    }
    else
    {
        _668 = _658;
    }
    if (_668)
    {
        return acc;
    }
    float tw = 0.3499999940395355224609375 + (0.64999997615814208984375 * powr(0.5 + (0.5 * sin((lightPhase * 2.0) + (idx * 1.89999997615814208984375))), 2.0));
    float2 param = rel;
    float param_1 = sz * (0.64999997615814208984375 + (0.3499999940395355224609375 * tw));
    float gl = ((starGlint(param, param_1) * tw) * _414.uShimmer) * smoothstep(0.4000000059604644775390625, 0.85000002384185791015625, grow);
    float4 param_2 = acc;
    float3 param_3 = _414.uHighlight;
    float param_4 = fast::clamp(gl * 0.89999997615814208984375, 0.0, 1.0);
    return overPremul(param_2, param_3, param_4);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _414)
{
    float2 p = ((fragCoord - (float2(_414.iResolution[0], _414.iResolution[1]) * 0.5)) / float2(_414.iResolution[1u])) / float2(_414.uScale);
    float px = 1.0 / (_414.iResolution[1u] * _414.uScale);
    float tLoop = fract(_414.iTime / 8.0);
    float _754;
    if (_414.uAnimate != 0u)
    {
        _754 = smoothstep(0.0, 0.36000001430511474609375, tLoop);
    }
    else
    {
        _754 = _414.uProgress;
    }
    float grow = _754;
    float _768;
    if (_414.uAnimate != 0u)
    {
        _768 = 1.0 - smoothstep(0.89999997615814208984375, 1.0, tLoop);
    }
    else
    {
        _768 = 1.0;
    }
    float endFade = _768;
    float _780;
    if (_414.uAnimate != 0u)
    {
        _780 = _414.iTime * 1.5707962512969970703125;
    }
    else
    {
        _780 = _414.uProgress * 6.283185482025146484375;
    }
    float lightPhase = _780;
    float2 root = float2(0.0, -0.300000011920928955078125);
    float4 acc = float4(0.0);
    if (_414.uFrost > 0.00999999977648258209228515625)
    {
        float2 df = (p - (root + float2(0.0, 0.14000000059604644775390625))) * float2(0.85000002384185791015625, 1.14999997615814208984375);
        float rf = length(df);
        if (rf < 0.64999997615814208984375)
        {
            float ang = precise::atan2(df.y, df.x);
            float rays = 0.60000002384185791015625 + (0.4000000059604644775390625 * powr(abs(cos(ang * 6.0)), 3.0));
            float mist = (((exp((-rf) * 4.19999980926513671875) * rays) * _414.uFrost) * grow) * 0.4600000083446502685546875;
            float4 param = acc;
            float3 param_1 = mix(_414.uColorA, _414.uHighlight, float3(0.4199999868869781494140625));
            float param_2 = mist;
            acc = overPremul(param, param_1, param_2);
        }
    }
    float4 param_3 = acc;
    float2 param_4 = p;
    float2 param_5 = root + float2(-0.07999999821186065673828125, 0.0199999995529651641845703125);
    float param_6 = 0.1500000059604644775390625;
    float param_7 = 0.08200000226497650146484375;
    float param_8 = 0.560000002384185791015625;
    float param_9 = fast::clamp(grow * 1.2000000476837158203125, 0.0, 1.0);
    float param_10 = 1.0499999523162841796875;
    float param_11 = lightPhase;
    float param_12 = px;
    acc = drawSpire(param_3, param_4, param_5, param_6, param_7, param_8, param_9, param_10, param_11, param_12, _414);
    float4 param_13 = acc;
    float2 param_14 = p;
    float2 param_15 = root + float2(0.0900000035762786865234375, 0.00999999977648258209228515625);
    float param_16 = -0.180000007152557373046875;
    float param_17 = 0.092000000178813934326171875;
    float param_18 = 0.63999998569488525390625;
    float param_19 = fast::clamp((grow - 0.02999999932944774627685546875) * 1.2000000476837158203125, 0.0, 1.0);
    float param_20 = 1.2000000476837158203125;
    float param_21 = lightPhase;
    float param_22 = px;
    acc = drawSpire(param_13, param_14, param_15, param_16, param_17, param_18, param_19, param_20, param_21, param_22, _414);
    float4 param_23 = acc;
    float2 param_24 = p;
    float2 param_25 = root + float2(-0.189999997615814208984375, 0.0);
    float param_26 = 0.4799999892711639404296875;
    float param_27 = 0.0719999969005584716796875;
    float param_28 = 0.4600000083446502685546875;
    float param_29 = fast::clamp((grow - 0.0599999986588954925537109375) * 1.2200000286102294921875, 0.0, 1.0);
    float param_30 = 0.85000002384185791015625;
    float param_31 = lightPhase;
    float param_32 = px;
    acc = drawSpire(param_23, param_24, param_25, param_26, param_27, param_28, param_29, param_30, param_31, param_32, _414);
    float4 param_33 = acc;
    float2 param_34 = p;
    float2 param_35 = root + float2(0.20999999344348907470703125, 0.0);
    float param_36 = -0.519999980926513671875;
    float param_37 = 0.070000000298023223876953125;
    float param_38 = 0.439999997615814208984375;
    float param_39 = fast::clamp((grow - 0.07999999821186065673828125) * 1.2200000286102294921875, 0.0, 1.0);
    float param_40 = 0.800000011920928955078125;
    float param_41 = lightPhase;
    float param_42 = px;
    acc = drawSpire(param_33, param_34, param_35, param_36, param_37, param_38, param_39, param_40, param_41, param_42, _414);
    float4 param_43 = acc;
    float2 param_44 = p;
    float2 param_45 = root + float2(-0.2700000107288360595703125, -0.0199999995529651641845703125);
    float param_46 = 0.800000011920928955078125;
    float param_47 = 0.0579999983310699462890625;
    float param_48 = 0.36000001430511474609375;
    float param_49 = fast::clamp((grow - 0.100000001490116119384765625) * 1.25, 0.0, 1.0);
    float param_50 = 0.5;
    float param_51 = lightPhase;
    float param_52 = px;
    acc = drawSpire(param_43, param_44, param_45, param_46, param_47, param_48, param_49, param_50, param_51, param_52, _414);
    float4 param_53 = acc;
    float2 param_54 = p;
    float2 param_55 = root + float2(0.2899999916553497314453125, -0.0199999995529651641845703125);
    float param_56 = -0.839999973773956298828125;
    float param_57 = 0.056000001728534698486328125;
    float param_58 = 0.3400000035762786865234375;
    float param_59 = fast::clamp((grow - 0.119999997317790985107421875) * 1.25, 0.0, 1.0);
    float param_60 = 0.4600000083446502685546875;
    float param_61 = lightPhase;
    float param_62 = px;
    acc = drawSpire(param_53, param_54, param_55, param_56, param_57, param_58, param_59, param_60, param_61, param_62, _414);
    float4 param_63 = acc;
    float2 param_64 = p;
    float2 param_65 = root + float2(-0.0199999995529651641845703125);
    float param_66 = -0.0599999986588954925537109375;
    float param_67 = 0.06800000369548797607421875;
    float param_68 = 0.4199999868869781494140625;
    float param_69 = fast::clamp((grow - 0.0900000035762786865234375) * 1.2400000095367431640625, 0.0, 1.0);
    float param_70 = 0.89999997615814208984375;
    float param_71 = lightPhase;
    float param_72 = px;
    acc = drawSpire(param_63, param_64, param_65, param_66, param_67, param_68, param_69, param_70, param_71, param_72, _414);
    float4 param_73 = acc;
    float2 param_74 = p;
    float2 param_75 = root + float2(-0.1500000059604644775390625, -0.039999999105930328369140625);
    float param_76 = 0.3400000035762786865234375;
    float param_77 = 0.0500000007450580596923828125;
    float param_78 = 0.2800000011920928955078125;
    float param_79 = fast::clamp((grow - 0.14000000059604644775390625) * 1.2799999713897705078125, 0.0, 1.0);
    float param_80 = 0.319999992847442626953125;
    float param_81 = lightPhase;
    float param_82 = px;
    acc = drawSpire(param_73, param_74, param_75, param_76, param_77, param_78, param_79, param_80, param_81, param_82, _414);
    float4 param_83 = acc;
    float2 param_84 = p;
    float2 param_85 = root + float2(0.1500000059604644775390625, -0.039999999105930328369140625);
    float param_86 = -0.36000001430511474609375;
    float param_87 = 0.05200000107288360595703125;
    float param_88 = 0.300000011920928955078125;
    float param_89 = fast::clamp((grow - 0.1500000059604644775390625) * 1.2799999713897705078125, 0.0, 1.0);
    float param_90 = 0.36000001430511474609375;
    float param_91 = lightPhase;
    float param_92 = px;
    acc = drawSpire(param_83, param_84, param_85, param_86, param_87, param_88, param_89, param_90, param_91, param_92, _414);
    float4 param_93 = acc;
    float2 param_94 = p;
    float2 param_95 = root + float2(-0.319999992847442626953125, -0.039999999105930328369140625);
    float param_96 = 1.059999942779541015625;
    float param_97 = 0.0439999997615814208984375;
    float param_98 = 0.23999999463558197021484375;
    float param_99 = fast::clamp((grow - 0.17000000178813934326171875) * 1.32000005245208740234375, 0.0, 1.0);
    float param_100 = 0.2199999988079071044921875;
    float param_101 = lightPhase;
    float param_102 = px;
    acc = drawSpire(param_93, param_94, param_95, param_96, param_97, param_98, param_99, param_100, param_101, param_102, _414);
    float4 param_103 = acc;
    float2 param_104 = p;
    float2 param_105 = root + float2(0.3300000131130218505859375, -0.039999999105930328369140625);
    float param_106 = -1.08000004291534423828125;
    float param_107 = 0.0439999997615814208984375;
    float param_108 = 0.23000000417232513427734375;
    float param_109 = fast::clamp((grow - 0.180000007152557373046875) * 1.32000005245208740234375, 0.0, 1.0);
    float param_110 = 0.2199999988079071044921875;
    float param_111 = lightPhase;
    float param_112 = px;
    acc = drawSpire(param_103, param_104, param_105, param_106, param_107, param_108, param_109, param_110, param_111, param_112, _414);
    if ((_414.uShimmer > 0.00999999977648258209228515625) && (grow > 0.4000000059604644775390625))
    {
        float param_113 = -0.180000007152557373046875;
        float4 param_114 = acc;
        float2 param_115 = p;
        float2 param_116 = (root + float2(0.0900000035762786865234375, 0.00999999977648258209228515625)) + (rot(param_113) * float2(0.0, 0.62000000476837158203125 * grow));
        float param_117 = 0.0;
        float param_118 = grow;
        float param_119 = lightPhase;
        acc = addGlint(param_114, param_115, param_116, param_117, param_118, param_119, _414);
        float param_120 = 0.1500000059604644775390625;
        float4 param_121 = acc;
        float2 param_122 = p;
        float2 param_123 = (root + float2(-0.07999999821186065673828125, 0.0199999995529651641845703125)) + (rot(param_120) * float2(0.0, 0.540000021457672119140625 * grow));
        float param_124 = 1.0;
        float param_125 = grow;
        float param_126 = lightPhase;
        acc = addGlint(param_121, param_122, param_123, param_124, param_125, param_126, _414);
        float param_127 = 0.4799999892711639404296875;
        float4 param_128 = acc;
        float2 param_129 = p;
        float2 param_130 = (root + float2(-0.189999997615814208984375, 0.0)) + (rot(param_127) * float2(0.0, 0.439999997615814208984375 * grow));
        float param_131 = 2.0;
        float param_132 = grow;
        float param_133 = lightPhase;
        acc = addGlint(param_128, param_129, param_130, param_131, param_132, param_133, _414);
        float param_134 = -0.519999980926513671875;
        float4 param_135 = acc;
        float2 param_136 = p;
        float2 param_137 = (root + float2(0.20999999344348907470703125, 0.0)) + (rot(param_134) * float2(0.0, 0.4199999868869781494140625 * grow));
        float param_138 = 3.0;
        float param_139 = grow;
        float param_140 = lightPhase;
        acc = addGlint(param_135, param_136, param_137, param_138, param_139, param_140, _414);
    }
    acc *= endFade;
    float bgA = fast::clamp(_414.uBackgroundAlpha, 0.0, 1.0);
    float4 outPremul = float4(acc.xyz + ((float3(_414.uBackground) * bgA) * (1.0 - acc.w)), acc.w + (bgA * (1.0 - acc.w)));
    float3 _1277;
    if (outPremul.w > 9.9999997473787516355514526367188e-05)
    {
        _1277 = outPremul.xyz / float3(outPremul.w);
    }
    else
    {
        _1277 = float3(_414.uBackground);
    }
    float3 outRgb = _1277;
    fragColor = float4(fast::clamp(outRgb, float3(0.0), float3(1.0)), fast::clamp(outPremul.w, 0.0, 1.0));
}

fragment flair_crystal_cluster_frag_out flair_crystal_cluster_frag(constant FlairUniforms& _414 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_crystal_cluster_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1313;
    if (_414.flair_flipY > 0.5)
    {
        _1313 = _414.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1313 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1313);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _414);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

