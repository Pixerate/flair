// flair-metal-hash: 52b38d66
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
    float3 uAccent;
    packed_float3 uBackground;
    float uBackgroundAlpha;
    float uDensity;
    float uLeafSize;
    float uGlow;
    float uSway;
    uint uAnimate;
    float uProgress;
};

struct flair_vine_growth_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2 bezPos(thread const float2& a, thread const float2& b, thread const float2& c, thread const float& t)
{
    float mt = 1.0 - t;
    return ((a * (mt * mt)) + (b * ((2.0 * mt) * t))) + (c * (t * t));
}

static inline __attribute__((always_inline))
float4 overPremul(thread const float4& acc, thread const float3& rgb, thread const float& a)
{
    float k = fast::clamp(a, 0.0, 1.0);
    return float4((acc.xyz * (1.0 - k)) + (rgb * k), (acc.w * (1.0 - k)) + k);
}

static inline __attribute__((always_inline))
float2 bezTan(thread const float2& a, thread const float2& b, thread const float2& c, thread const float& t)
{
    return ((b - a) * (2.0 * (1.0 - t))) + ((c - b) * (2.0 * t));
}

static inline __attribute__((always_inline))
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
}

static inline __attribute__((always_inline))
float sdLeaf(thread const float2& q, thread const float& len, thread const float& wid, thread const float& side)
{
    float u = fast::clamp(q.x / fast::max(len, 9.9999997473787516355514526367188e-05), 0.0, 1.0);
    float curve = (((u * u) * wid) * 0.449999988079071044921875) * side;
    float env = (((4.0 * u) * (1.0 - u)) * (1.2200000286102294921875 - (0.300000011920928955078125 * u))) * wid;
    float dx = fast::max(0.0, fast::max(-q.x, q.x - len));
    float dy = abs(q.y - curve) - env;
    float _196;
    if (dx > 0.0)
    {
        _196 = length(float2(dx, fast::max(dy, 0.0)));
    }
    else
    {
        _196 = dy;
    }
    return _196;
}

static inline __attribute__((always_inline))
float4 drawBranch(thread float4& acc, thread const float2& p, thread const float2& a, thread const float2& b, thread const float2& c, thread const float& grow, thread const float& baseThick, thread const float& seed, thread const float& px, thread const int& leafPairs, constant FlairUniforms& _263)
{
    if (grow <= 0.004999999888241291046142578125)
    {
        return acc;
    }
    float pad = 0.115000002086162567138671875 * _263.uLeafSize;
    float2 lo = fast::min(fast::min(a, b), c) - float2(pad);
    float2 hi = fast::max(fast::max(a, b), c) + float2(pad);
    bool _291 = p.x < lo.x;
    bool _300;
    if (!_291)
    {
        _300 = p.x > hi.x;
    }
    else
    {
        _300 = _291;
    }
    bool _309;
    if (!_300)
    {
        _309 = p.y < lo.y;
    }
    else
    {
        _309 = _300;
    }
    bool _318;
    if (!_309)
    {
        _318 = p.y > hi.y;
    }
    else
    {
        _318 = _309;
    }
    if (_318)
    {
        return acc;
    }
    float2 chord = c - a;
    float proj = fast::clamp(dot(p - a, chord) / fast::max(dot(chord, chord), 9.9999999747524270787835121154785e-07), 0.0, 1.0);
    float archR = (0.5 * length(b - ((a + c) * 0.5))) + pad;
    float2 dChord = p - (a + (chord * proj));
    if (dot(dChord, dChord) > (archR * archR))
    {
        return acc;
    }
    float minStem = 1000000.0;
    float bestT = 0.0;
    float2 prev = a;
    for (int i = 1; i <= 6; i++)
    {
        float t = (float(i) / 6.0) * grow;
        float2 param = a;
        float2 param_1 = b;
        float2 param_2 = c;
        float param_3 = t;
        float2 cur = bezPos(param, param_1, param_2, param_3);
        float2 pa = p - prev;
        float2 ba = cur - prev;
        float h = fast::clamp(dot(pa, ba) / fast::max(dot(ba, ba), 9.9999999747524270787835121154785e-07), 0.0, 1.0);
        float d = length(pa - (ba * h));
        if (d < minStem)
        {
            minStem = d;
            bestT = mix((float(i - 1) / 6.0) * grow, t, h);
        }
        prev = cur;
    }
    float stemR = baseThick * (1.0 - (0.64999997615814208984375 * bestT));
    float stemCov = 1.0 - smoothstep((-px) * 1.10000002384185791015625, px * 1.2999999523162841796875, minStem - stemR);
    if (stemCov > 0.00200000009499490261077880859375)
    {
        float3 stemCol = mix(_263.uColorA * 0.7799999713897705078125, _263.uColorB * 0.85000002384185791015625, float3(bestT * 0.64999997615814208984375));
        stemCol += (_263.uAccent * ((0.23999999463558197021484375 * _263.uGlow) * smoothstep(stemR * 0.60000002384185791015625, 0.0, minStem)));
        float4 param_4 = acc;
        float3 param_5 = fast::clamp(stemCol, float3(0.0), float3(1.0));
        float param_6 = stemCov;
        acc = overPremul(param_4, param_5, param_6);
    }
    float _639;
    for (int i_1 = 0; i_1 < 8; i_1++)
    {
        if (i_1 >= leafPairs)
        {
            break;
        }
        float fi = float(i_1);
        float t_1 = fast::clamp((fi + 0.3499999940395355224609375) / float(leafPairs), 0.0500000007450580596923828125, 0.939999997615814208984375);
        if (t_1 > grow)
        {
            break;
        }
        float unfurl = smoothstep(t_1, fast::min(t_1 + 0.2199999988079071044921875, 1.019999980926513671875), grow);
        if (unfurl <= 0.00999999977648258209228515625)
        {
            continue;
        }
        float2 param_7 = a;
        float2 param_8 = b;
        float2 param_9 = c;
        float param_10 = t_1;
        float2 basePos = bezPos(param_7, param_8, param_9, param_10);
        float reach = (0.125 * _263.uLeafSize) * unfurl;
        float2 dBase = p - basePos;
        if (dot(dBase, dBase) > (reach * reach))
        {
            continue;
        }
        float2 param_11 = a;
        float2 param_12 = b;
        float2 param_13 = c;
        float param_14 = t_1;
        float2 tanDir = fast::normalize(bezTan(param_11, param_12, param_13, param_14) + float2(9.9999997473787516355514526367188e-06, 0.0));
        float taper = (0.4799999892711639404296875 + (0.560000002384185791015625 * sin((t_1 * 2.849999904632568359375) + 0.25))) * unfurl;
        for (int side = -1; side <= 1; side += 2)
        {
            float fs = float(side);
            if (side > 0)
            {
                _639 = 0.017999999225139617919921875 * taper;
            }
            else
            {
                _639 = 0.0;
            }
            float2 attach = basePos + (tanDir * _639);
            float2 param_15 = float2(fi + fs, seed);
            float leafLen = ((0.06800000369548797607421875 + (0.02199999988079071044921875 * hash12(param_15))) * _263.uLeafSize) * taper;
            float leafWid = leafLen * 0.310000002384185791015625;
            float2 param_16 = float2((fi * 3.099999904632568359375) + fs, seed + 2.7000000476837158203125);
            float jitter = (hash12(param_16) - 0.5) * 0.20000000298023223876953125;
            float angOff = (fs * (0.62000000476837158203125 + (0.180000007152557373046875 * (1.0 - unfurl)))) + jitter;
            float cO = cos(angOff);
            float sO = sin(angOff);
            float2 uAx = float2((tanDir.x * cO) - (tanDir.y * sO), (tanDir.x * sO) + (tanDir.y * cO));
            float2 dA = p - attach;
            float2 q = float2(dot(dA, uAx), dot(dA, float2(-uAx.y, uAx.x)));
            bool _742 = q.x < (-0.00999999977648258209228515625);
            bool _752;
            if (!_742)
            {
                _752 = q.x > (leafLen + 0.0199999995529651641845703125);
            }
            else
            {
                _752 = _742;
            }
            bool _764;
            if (!_752)
            {
                _764 = abs(q.y) > ((leafWid * 1.4500000476837158203125) + 0.0199999995529651641845703125);
            }
            else
            {
                _764 = _752;
            }
            if (_764)
            {
                continue;
            }
            float2 param_17 = q;
            float param_18 = leafLen;
            float param_19 = leafWid;
            float param_20 = fs;
            float dL = sdLeaf(param_17, param_18, param_19, param_20);
            float cov = 1.0 - smoothstep((-px) * 1.10000002384185791015625, px * 1.2999999523162841796875, dL);
            if (cov > 0.00200000009499490261077880859375)
            {
                float uCoord = fast::clamp(q.x / fast::max(leafLen, 9.9999997473787516355514526367188e-05), 0.0, 1.0);
                float curveY = q.y - ((((uCoord * uCoord) * leafWid) * 0.449999988079071044921875) * fs);
                float upper = smoothstep((-leafWid) * 0.4000000059604644775390625, leafWid * 0.449999988079071044921875, curveY * fs);
                float vein = exp((-abs(curveY)) / fast::max(leafWid * 0.12999999523162841796875, px)) * smoothstep(1.0, 0.1500000059604644775390625, uCoord);
                float rim = smoothstep((-leafWid) * 0.4199999868869781494140625, 0.0, dL) * 0.4799999892711639404296875;
                float3 leafCol = mix(_263.uColorA, _263.uColorB, float3((0.2599999904632568359375 + (0.4600000083446502685546875 * uCoord)) + (0.2599999904632568359375 * upper)));
                leafCol = mix(leafCol, _263.uAccent, float3(fast::clamp(((vein * 0.4199999868869781494140625) + (rim * 0.449999988079071044921875)) * (0.300000011920928955078125 + (0.64999997615814208984375 * _263.uGlow)), 0.0, 0.85000002384185791015625)));
                float outline = smoothstep((-px) * 2.2000000476837158203125, 0.0, dL) * 0.23999999463558197021484375;
                leafCol *= (1.0 - outline);
                float4 param_21 = acc;
                float3 param_22 = fast::clamp(leafCol, float3(0.0), float3(1.0));
                float param_23 = cov;
                acc = overPremul(param_21, param_22, param_23);
            }
        }
    }
    float2 param_24 = a;
    float2 param_25 = b;
    float2 param_26 = c;
    float param_27 = grow;
    float2 tip = bezPos(param_24, param_25, param_26, param_27);
    float2 dTip = p - tip;
    if (dot(dTip, dTip) < 0.0024999999441206455230712890625)
    {
        float tipGlow = ((exp((-dot(dTip, dTip)) * 1100.0) * _263.uGlow) * smoothstep(0.0199999995529651641845703125, 0.180000007152557373046875, grow)) * (1.0 - (smoothstep(0.87999999523162841796875, 1.0, grow) * 0.60000002384185791015625));
        float4 param_28 = acc;
        float3 param_29 = _263.uAccent;
        float param_30 = tipGlow * 0.7200000286102294921875;
        acc = overPremul(param_28, param_29, param_30);
    }
    return acc;
}

static inline __attribute__((always_inline))
float childGrow(thread const float& parentGrow, thread const float& forkT)
{
    return fast::clamp((parentGrow - forkT) / fast::max(1.0 - forkT, 0.100000001490116119384765625), 0.0, 1.0);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _263)
{
    float2 p = (fragCoord - (float2(_263.iResolution[0], _263.iResolution[1]) * 0.5)) / float2(_263.iResolution[1u]);
    float px = 1.0 / _263.iResolution[1u];
    float tLoop = fract(_263.iTime / 8.0);
    float _983;
    if (_263.uAnimate != 0u)
    {
        _983 = smoothstep(0.0, 0.5, tLoop);
    }
    else
    {
        _983 = _263.uProgress;
    }
    float grow = _983;
    float _997;
    if (_263.uAnimate != 0u)
    {
        _997 = 1.0 - smoothstep(0.87999999523162841796875, 1.0, tLoop);
    }
    else
    {
        _997 = 1.0;
    }
    float endFade = _997;
    float4 acc = float4(0.0);
    bool _1011 = abs(p.x) <= 0.839999973773956298828125;
    bool _1018;
    if (_1011)
    {
        _1018 = p.y >= (-0.560000002384185791015625);
    }
    else
    {
        _1018 = _1011;
    }
    bool _1025;
    if (_1018)
    {
        _1025 = p.y <= 0.579999983310699462890625;
    }
    else
    {
        _1025 = _1018;
    }
    if (_1025)
    {
        float _1032;
        if (_263.uAnimate != 0u)
        {
            _1032 = _263.iTime * 1.5707962512969970703125;
        }
        else
        {
            _1032 = _263.uProgress * 4.0;
        }
        float windT = _1032;
        float swayAmt = (_263.uSway * 0.02199999988079071044921875) * smoothstep(-0.449999988079071044921875, 0.449999988079071044921875, p.y);
        float2 pw = p - float2(sin(windT + (p.y * 4.19999980926513671875)) * swayAmt, (cos((windT * 0.699999988079071044921875) + (p.x * 3.5)) * swayAmt) * 0.3499999940395355224609375);
        int mainLeaves = int(fast::clamp(round(5.0 * _263.uDensity), 3.0, 7.0));
        int subLeaves = int(fast::clamp(round(3.0 * _263.uDensity), 2.0, 5.0));
        float gCenter = fast::clamp(grow * 1.12000000476837158203125, 0.0, 1.0);
        float gLeft = fast::clamp((grow - 0.0500000007450580596923828125) * 1.13999998569488525390625, 0.0, 1.0);
        float gRight = fast::clamp((grow - 0.0900000035762786865234375) * 1.15999996662139892578125, 0.0, 1.0);
        if (pw.x < 0.07999999821186065673828125)
        {
            float2 lA = float2(-0.07999999821186065673828125, -0.4799999892711639404296875);
            float2 lB = float2(-0.36000001430511474609375, -0.119999997317790985107421875);
            float2 lC = float2(-0.579999983310699462890625, 0.2800000011920928955078125);
            float4 param = acc;
            float2 param_1 = pw;
            float2 param_2 = lA;
            float2 param_3 = lB;
            float2 param_4 = lC;
            float param_5 = gLeft;
            float param_6 = 0.010999999940395355224609375;
            float param_7 = 1.10000002384185791015625;
            float param_8 = px;
            int param_9 = mainLeaves;
            float4 _1152 = drawBranch(param, param_1, param_2, param_3, param_4, param_5, param_6, param_7, param_8, param_9, _263);
            acc = _1152;
            float2 param_10 = lA;
            float2 param_11 = lB;
            float2 param_12 = lC;
            float param_13 = 0.3400000035762786865234375;
            float param_14 = gLeft;
            float param_15 = 0.3400000035762786865234375;
            float4 param_16 = acc;
            float2 param_17 = pw;
            float2 param_18 = bezPos(param_10, param_11, param_12, param_13);
            float2 param_19 = float2(-0.5, -0.2599999904632568359375);
            float2 param_20 = float2(-0.660000026226043701171875, -0.039999999105930328369140625);
            float param_21 = childGrow(param_14, param_15);
            float param_22 = 0.007199999876320362091064453125;
            float param_23 = 2.2999999523162841796875;
            float param_24 = px;
            int param_25 = subLeaves;
            float4 _1188 = drawBranch(param_16, param_17, param_18, param_19, param_20, param_21, param_22, param_23, param_24, param_25, _263);
            acc = _1188;
            float2 param_26 = lA;
            float2 param_27 = lB;
            float2 param_28 = lC;
            float param_29 = 0.62000000476837158203125;
            float param_30 = gLeft;
            float param_31 = 0.62000000476837158203125;
            float4 param_32 = acc;
            float2 param_33 = pw;
            float2 param_34 = bezPos(param_26, param_27, param_28, param_29);
            float2 param_35 = float2(-0.2800000011920928955078125, 0.2199999988079071044921875);
            float2 param_36 = float2(-0.300000011920928955078125, 0.430000007152557373046875);
            float param_37 = childGrow(param_30, param_31);
            float param_38 = 0.0068000000901520252227783203125;
            float param_39 = 3.7000000476837158203125;
            float param_40 = px;
            int param_41 = subLeaves;
            float4 _1222 = drawBranch(param_32, param_33, param_34, param_35, param_36, param_37, param_38, param_39, param_40, param_41, _263);
            acc = _1222;
        }
        if (abs(pw.x) < 0.4600000083446502685546875)
        {
            float2 cA = float2(0.0199999995529651641845703125, -0.5);
            float2 cB = float2(-0.119999997317790985107421875, 0.039999999105930328369140625);
            float2 cC = float2(0.14000000059604644775390625, 0.449999988079071044921875);
            float4 param_42 = acc;
            float2 param_43 = pw;
            float2 param_44 = cA;
            float2 param_45 = cB;
            float2 param_46 = cC;
            float param_47 = gCenter;
            float param_48 = 0.012500000186264514923095703125;
            float param_49 = 4.900000095367431640625;
            float param_50 = px;
            int param_51 = mainLeaves;
            float4 _1257 = drawBranch(param_42, param_43, param_44, param_45, param_46, param_47, param_48, param_49, param_50, param_51, _263);
            acc = _1257;
            float2 param_52 = cA;
            float2 param_53 = cB;
            float2 param_54 = cC;
            float param_55 = 0.4199999868869781494140625;
            float param_56 = gCenter;
            float param_57 = 0.4199999868869781494140625;
            float4 param_58 = acc;
            float2 param_59 = pw;
            float2 param_60 = bezPos(param_52, param_53, param_54, param_55);
            float2 param_61 = float2(0.1599999964237213134765625, -0.0199999995529651641845703125);
            float2 param_62 = float2(0.300000011920928955078125, 0.180000007152557373046875);
            float param_63 = childGrow(param_56, param_57);
            float param_64 = 0.0074999998323619365692138671875;
            float param_65 = 5.400000095367431640625;
            float param_66 = px;
            int param_67 = subLeaves;
            float4 _1290 = drawBranch(param_58, param_59, param_60, param_61, param_62, param_63, param_64, param_65, param_66, param_67, _263);
            acc = _1290;
            float2 param_68 = cA;
            float2 param_69 = cB;
            float2 param_70 = cC;
            float param_71 = 0.680000007152557373046875;
            float param_72 = gCenter;
            float param_73 = 0.680000007152557373046875;
            float4 param_74 = acc;
            float2 param_75 = pw;
            float2 param_76 = bezPos(param_68, param_69, param_70, param_71);
            float2 param_77 = float2(-0.14000000059604644775390625, 0.2800000011920928955078125);
            float2 param_78 = float2(-0.2199999988079071044921875, 0.449999988079071044921875);
            float param_79 = childGrow(param_72, param_73);
            float param_80 = 0.0068000000901520252227783203125;
            float param_81 = 6.19999980926513671875;
            float param_82 = px;
            int param_83 = subLeaves;
            float4 _1323 = drawBranch(param_74, param_75, param_76, param_77, param_78, param_79, param_80, param_81, param_82, param_83, _263);
            acc = _1323;
        }
        if (pw.x > (-0.039999999105930328369140625))
        {
            float2 rA = float2(0.14000000059604644775390625, -0.4799999892711639404296875);
            float2 rB = float2(0.4000000059604644775390625, -0.100000001490116119384765625);
            float2 rC = float2(0.60000002384185791015625, 0.2800000011920928955078125);
            float4 param_84 = acc;
            float2 param_85 = pw;
            float2 param_86 = rA;
            float2 param_87 = rB;
            float2 param_88 = rC;
            float param_89 = gRight;
            float param_90 = 0.010999999940395355224609375;
            float param_91 = 7.80000019073486328125;
            float param_92 = px;
            int param_93 = mainLeaves;
            float4 _1355 = drawBranch(param_84, param_85, param_86, param_87, param_88, param_89, param_90, param_91, param_92, param_93, _263);
            acc = _1355;
            float2 param_94 = rA;
            float2 param_95 = rB;
            float2 param_96 = rC;
            float param_97 = 0.36000001430511474609375;
            float param_98 = gRight;
            float param_99 = 0.36000001430511474609375;
            float4 param_100 = acc;
            float2 param_101 = pw;
            float2 param_102 = bezPos(param_94, param_95, param_96, param_97);
            float2 param_103 = float2(0.540000021457672119140625, -0.20000000298023223876953125);
            float2 param_104 = float2(0.660000026226043701171875, 0.039999999105930328369140625);
            float param_105 = childGrow(param_98, param_99);
            float param_106 = 0.007199999876320362091064453125;
            float param_107 = 8.5;
            float param_108 = px;
            int param_109 = subLeaves;
            float4 _1389 = drawBranch(param_100, param_101, param_102, param_103, param_104, param_105, param_106, param_107, param_108, param_109, _263);
            acc = _1389;
            float2 param_110 = rA;
            float2 param_111 = rB;
            float2 param_112 = rC;
            float param_113 = 0.63999998569488525390625;
            float param_114 = gRight;
            float param_115 = 0.63999998569488525390625;
            float4 param_116 = acc;
            float2 param_117 = pw;
            float2 param_118 = bezPos(param_110, param_111, param_112, param_113);
            float2 param_119 = float2(0.300000011920928955078125, 0.23999999463558197021484375);
            float2 param_120 = float2(0.36000001430511474609375, 0.439999997615814208984375);
            float param_121 = childGrow(param_114, param_115);
            float param_122 = 0.0068000000901520252227783203125;
            float param_123 = 9.1000003814697265625;
            float param_124 = px;
            int param_125 = subLeaves;
            float4 _1421 = drawBranch(param_116, param_117, param_118, param_119, param_120, param_121, param_122, param_123, param_124, param_125, _263);
            acc = _1421;
        }
        acc *= endFade;
    }
    float bgA = fast::clamp(_263.uBackgroundAlpha, 0.0, 1.0);
    float4 outPremul = float4(acc.xyz + ((float3(_263.uBackground) * bgA) * (1.0 - acc.w)), acc.w + (bgA * (1.0 - acc.w)));
    float3 _1459;
    if (outPremul.w > 9.9999997473787516355514526367188e-05)
    {
        _1459 = outPremul.xyz / float3(outPremul.w);
    }
    else
    {
        _1459 = float3(_263.uBackground);
    }
    float3 outRgb = _1459;
    fragColor = float4(fast::clamp(outRgb, float3(0.0), float3(1.0)), fast::clamp(outPremul.w, 0.0, 1.0));
}

fragment flair_vine_growth_frag_out flair_vine_growth_frag(constant FlairUniforms& _263 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_vine_growth_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1495;
    if (_263.flair_flipY > 0.5)
    {
        _1495 = _263.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1495 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1495);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _263);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

