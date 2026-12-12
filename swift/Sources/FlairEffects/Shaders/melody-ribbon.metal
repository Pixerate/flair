// flair-metal-hash: 9750c97f
#pragma clang diagnostic ignored "-Wunused-variable"
#pragma clang diagnostic ignored "-Wunused-const-variable"
#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Implementation of signed integer mod accurate to SPIR-V specification
template<typename Tx, typename Ty>
inline Tx spvSMod(Tx x, Ty y)
{
    Tx remainder = x - y * (x / y);
    return select(Tx(remainder + y), remainder, remainder == 0 || (x >= 0) == (y >= 0));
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
    float3 uColorA;
    float3 uColorB;
    float3 uColorC;
    packed_float3 uBackground;
    float uBackgroundAlpha;
    float uThickness;
    float uNotes;
    float uSparkles;
    float uGlow;
    float uSpeed;
    uint uAnimate;
    float uProgress;
};

struct flair_melody_ribbon_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float sdSeg(thread const float2& p, thread const float2& a, thread const float2& b)
{
    float2 pa = p - a;
    float2 ba = b - a;
    float h = fast::clamp(dot(pa, ba) / fast::max(dot(ba, ba), 9.9999999747524270787835121154785e-07), 0.0, 1.0);
    return length(pa - (ba * h));
}

static inline __attribute__((always_inline))
float2 ribbonPoint(thread const float& s, thread const float& phase, thread const float& aspect)
{
    float a = (s - phase) * 6.283185482025146484375;
    float rx = fast::min(aspect * 0.37000000476837158203125, 0.60000002384185791015625);
    float x = (sin(a) * rx) + (0.07999999821186065673828125 * sin((a * 2.0) + 0.89999997615814208984375));
    float y = (0.2199999988079071044921875 * sin((a * 2.0) + 0.3499999940395355224609375)) + (0.0900000035762786865234375 * cos(a - 0.5));
    return float2(x, y);
}

static inline __attribute__((always_inline))
float sparkleStar(thread const float2& d, thread const float& sz)
{
    float r = length(d);
    float core = exp(((-r) * r) / fast::max((sz * sz) * 0.180000007152557373046875, 9.9999999747524270787835121154785e-07));
    float ax = exp((-abs(d.x)) / (sz * 0.10999999940395355224609375)) * exp((-abs(d.y)) / (sz * 1.0499999523162841796875));
    float ay = exp((-abs(d.y)) / (sz * 0.10999999940395355224609375)) * exp((-abs(d.x)) / (sz * 1.0499999523162841796875));
    return core + (0.7200000286102294921875 * (ax + ay));
}

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float2x2 rot(thread const float& a)
{
    float c = cos(a);
    float s = sin(a);
    return float2x2(float2(c, s), float2(-s, c));
}

static inline __attribute__((always_inline))
float sdNoteHead(thread const float2& p, thread const float& sz)
{
    float param = -0.4199999868869781494140625;
    float2 q = rot(param) * p;
    return length(q * float2(0.7599999904632568359375, 1.08000004291534423828125)) - sz;
}

static inline __attribute__((always_inline))
float sdBeamedNotes(thread const float2& p, thread const float& sz)
{
    float2 oL = float2((-sz) * 1.4500000476837158203125, (-sz) * 0.180000007152557373046875);
    float2 oR = float2(sz * 1.4500000476837158203125, sz * 0.2199999988079071044921875);
    float2 param = p - oL;
    float param_1 = sz * 0.920000016689300537109375;
    float hL = sdNoteHead(param, param_1);
    float2 param_2 = p - oR;
    float param_3 = sz * 0.920000016689300537109375;
    float hR = sdNoteHead(param_2, param_3);
    float2 sLB = oL + float2(sz * 0.85000002384185791015625, sz * 0.100000001490116119384765625);
    float2 sLT = oL + float2(sz * 0.85000002384185791015625, sz * 2.9500000476837158203125);
    float2 sRB = oR + float2(sz * 0.85000002384185791015625, sz * 0.100000001490116119384765625);
    float2 sRT = oR + float2(sz * 0.85000002384185791015625, sz * 2.9500000476837158203125);
    float2 param_4 = p;
    float2 param_5 = sLB;
    float2 param_6 = sLT;
    float2 param_7 = p;
    float2 param_8 = sRB;
    float2 param_9 = sRT;
    float stems = fast::min(sdSeg(param_4, param_5, param_6), sdSeg(param_7, param_8, param_9)) - (sz * 0.189999997615814208984375);
    float2 param_10 = p;
    float2 param_11 = sLT;
    float2 param_12 = sRT;
    float beam = sdSeg(param_10, param_11, param_12) - (sz * 0.3400000035762786865234375);
    return fast::min(fast::min(hL, hR), fast::min(stems, beam));
}

static inline __attribute__((always_inline))
float sdEighthNote(thread const float2& p, thread const float& sz)
{
    float2 param = p;
    float param_1 = sz;
    float head = sdNoteHead(param, param_1);
    float2 stemBot = float2(sz * 0.920000016689300537109375, sz * 0.119999997317790985107421875);
    float2 stemTop = float2(sz * 0.920000016689300537109375, sz * 3.150000095367431640625);
    float2 param_2 = p;
    float2 param_3 = stemBot;
    float2 param_4 = stemTop;
    float stem = sdSeg(param_2, param_3, param_4) - (sz * 0.20000000298023223876953125);
    float2 f1 = stemTop + float2(sz * 1.2000000476837158203125, (-sz) * 0.64999997615814208984375);
    float2 f2 = stemTop + float2(sz * 1.4500000476837158203125, (-sz) * 1.64999997615814208984375);
    float2 param_5 = p;
    float2 param_6 = stemTop;
    float2 param_7 = f1;
    float2 param_8 = p;
    float2 param_9 = f1;
    float2 param_10 = f2;
    float flag = fast::min(sdSeg(param_5, param_6, param_7), sdSeg(param_8, param_9, param_10)) - (sz * 0.2199999988079071044921875);
    return fast::min(fast::min(head, stem), flag);
}

static inline __attribute__((always_inline))
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _490)
{
    float2 p = (fragCoord - (float2(_490.iResolution[0], _490.iResolution[1]) * 0.5)) / float2(_490.iResolution[1u]);
    float aspect = _490.iResolution[0u] / _490.iResolution[1u];
    float px = 1.0 / _490.iResolution[1u];
    float rx = fast::min(aspect * 0.37000000476837158203125, 0.60000002384185791015625);
    float _524;
    if (_490.uAnimate != 0u)
    {
        _524 = fract((_490.iTime * _490.uSpeed) / 8.0);
    }
    else
    {
        _524 = _490.uProgress;
    }
    float phase = _524;
    float3 glowRgb = float3(0.0);
    bool _549 = abs(p.x) <= (rx + 0.180000007152557373046875);
    bool _557;
    if (_549)
    {
        _557 = abs(p.y) <= 0.4199999868869781494140625;
    }
    else
    {
        _557 = _549;
    }
    if (_557)
    {
        float arcLen = 0.7799999713897705078125;
        float wBase = 0.011500000022351741790771484375 * _490.uThickness;
        bool _574 = abs(p.x) <= (rx + 0.14000000059604644775390625);
        bool _581;
        if (_574)
        {
            _581 = abs(p.y) <= 0.37000000476837158203125;
        }
        else
        {
            _581 = _574;
        }
        if (_581)
        {
            float dStep = (-(arcLen / 12.0)) * 6.283185482025146484375;
            float cSt = cos(dStep);
            float sSt = sin(dStep);
            float a0 = (-phase) * 6.283185482025146484375;
            float2 cs = float2(cos(a0), sin(a0));
            float2 prevA = float2((cs.y * rx) + (0.07999999821186065673828125 * sin((a0 * 2.0) + 0.89999997615814208984375)), (0.2199999988079071044921875 * sin((a0 * 2.0) + 0.3499999940395355224609375)) + (0.0900000035762786865234375 * cos(a0 - 0.5)));
            float2 prevB = prevA + float2(0.0, 0.0280000008642673492431640625);
            float2 prevC = prevA - float2(0.0, 0.02199999988079071044921875);
            float minDA = 1000000.0;
            float bestUA = 0.0;
            float minDB = 1000000.0;
            float bestUB = 0.0;
            float minDC = 1000000.0;
            float bestUC = 0.0;
            for (int i = 1; i <= 12; i++)
            {
                float u = float(i) / 12.0;
                cs = float2((cs.x * cSt) - (cs.y * sSt), (cs.x * sSt) + (cs.y * cSt));
                float s2 = (2.0 * cs.y) * cs.x;
                float c2 = (cs.x * cs.x) - (cs.y * cs.y);
                float sin2a09 = (s2 * 0.621609985828399658203125) + (c2 * 0.783330023288726806640625);
                float sin2a35 = (s2 * 0.939369976520538330078125) + (c2 * 0.3429000079631805419921875);
                float cosam05 = (cs.x * 0.877579987049102783203125) + (cs.y * 0.4794299900531768798828125);
                float2 curA = float2((cs.y * rx) + (0.07999999821186065673828125 * sin2a09), (0.2199999988079071044921875 * sin2a35) + (0.0900000035762786865234375 * cosam05));
                float env = (4.0 * u) * (1.0 - u);
                float angW = (u * 7.80000019073486328125) - (phase * 6.28318023681640625);
                float waveB = (sin(angW) * 0.06800000369548797607421875) * (0.25 + (0.75 * env));
                float waveC = (cos((angW * 0.819999992847442626953125) + 1.10000002384185791015625) * 0.05200000107288360595703125) * (0.20000000298023223876953125 + (0.800000011920928955078125 * env));
                float2 tang = fast::normalize((curA - prevA) + float2(9.9999997473787516355514526367188e-06, 0.0));
                float2 norm = float2(-tang.y, tang.x);
                float2 curB = curA + (norm * waveB);
                float2 curC = curA - (norm * (waveC + 0.014999999664723873138427734375));
                float2 bMin = fast::min(prevA, curA) - float2(0.12999999523162841796875);
                float2 bMax = fast::max(prevA, curA) + float2(0.12999999523162841796875);
                bool _822 = p.x >= bMin.x;
                bool _830;
                if (_822)
                {
                    _830 = p.x <= bMax.x;
                }
                else
                {
                    _830 = _822;
                }
                bool _838;
                if (_830)
                {
                    _838 = p.y >= bMin.y;
                }
                else
                {
                    _838 = _830;
                }
                bool _846;
                if (_838)
                {
                    _846 = p.y <= bMax.y;
                }
                else
                {
                    _846 = _838;
                }
                if (_846)
                {
                    float2 param = p;
                    float2 param_1 = prevA;
                    float2 param_2 = curA;
                    float dA = sdSeg(param, param_1, param_2);
                    if (dA < minDA)
                    {
                        minDA = dA;
                        bestUA = u;
                    }
                    if (dA < 0.119999997317790985107421875)
                    {
                        float2 param_3 = p;
                        float2 param_4 = prevB;
                        float2 param_5 = curB;
                        float dB = sdSeg(param_3, param_4, param_5);
                        if (dB < minDB)
                        {
                            minDB = dB;
                            bestUB = u;
                        }
                        float2 param_6 = p;
                        float2 param_7 = prevC;
                        float2 param_8 = curC;
                        float dC = sdSeg(param_6, param_7, param_8);
                        if (dC < minDC)
                        {
                            minDC = dC;
                            bestUC = u;
                        }
                    }
                }
                prevA = curA;
                prevB = curB;
                prevC = curC;
            }
            if (minDA < 0.119999997317790985107421875)
            {
                float fadeA = smoothstep(1.0, 0.100000001490116119384765625, bestUA);
                float widthA = wBase * (0.3499999940395355224609375 + (0.949999988079071044921875 * (1.0 - bestUA)));
                float coreA = exp(-powr(minDA / fast::max(widthA * 0.3400000035762786865234375, px), 2.0)) * fadeA;
                float haloA = ((exp((-minDA) / (widthA * 2.5)) * 0.579999983310699462890625) * fadeA) * _490.uGlow;
                float3 tintA = mix(_490.uColorA, float3(1.0, 0.9700000286102294921875, 0.86000001430511474609375), float3(coreA * 0.64999997615814208984375));
                glowRgb += (tintA * fast::clamp((coreA * 0.85000002384185791015625) + haloA, 0.0, 1.0));
            }
            if (minDB < 0.119999997317790985107421875)
            {
                float fadeB = smoothstep(1.0, 0.1599999964237213134765625, bestUB) * smoothstep(0.0199999995529651641845703125, 0.180000007152557373046875, bestUB);
                float widthB = (wBase * 0.87999999523162841796875) * (0.3499999940395355224609375 + (0.75 * (1.0 - bestUB)));
                float coreB = exp(-powr(minDB / fast::max(widthB * 0.37999999523162841796875, px), 2.0)) * fadeB;
                float haloB = ((exp((-minDB) / (widthB * 2.7999999523162841796875)) * 0.560000002384185791015625) * fadeB) * _490.uGlow;
                float3 tintB = mix(_490.uColorB, float3(0.980000019073486328125, 0.87999999523162841796875, 1.0), float3(coreB * 0.5));
                glowRgb += (tintB * fast::clamp((coreB * 0.75) + haloB, 0.0, 1.0));
            }
            if (minDC < 0.119999997317790985107421875)
            {
                float fadeC = smoothstep(0.959999978542327880859375, 0.14000000059604644775390625, bestUC) * smoothstep(0.039999999105930328369140625, 0.2199999988079071044921875, bestUC);
                float widthC = (wBase * 0.64999997615814208984375) * (0.3499999940395355224609375 + (0.64999997615814208984375 * (1.0 - bestUC)));
                float coreC = exp(-powr(minDC / fast::max(widthC * 0.4000000059604644775390625, px), 2.0)) * fadeC;
                float haloC = ((exp((-minDC) / (widthC * 2.400000095367431640625)) * 0.4199999868869781494140625) * fadeC) * _490.uGlow;
                float3 tintC = mix(_490.uColorC, float3(0.920000016689300537109375, 0.9900000095367431640625, 1.0), float3(coreC * 0.449999988079071044921875));
                glowRgb += (tintC * fast::clamp((coreC * 0.64999997615814208984375) + haloC, 0.0, 1.0));
            }
        }
        float param_9 = 0.0;
        float param_10 = phase;
        float param_11 = aspect;
        float2 headPos = ribbonPoint(param_9, param_10, param_11);
        float2 dHead = p - headPos;
        bool _1116 = abs(dHead.x) < 0.1500000059604644775390625;
        bool _1123;
        if (_1116)
        {
            _1123 = abs(dHead.y) < 0.1500000059604644775390625;
        }
        else
        {
            _1123 = _1116;
        }
        if (_1123)
        {
            float2 param_12 = dHead;
            float param_13 = 0.05200000107288360595703125 * _490.uThickness;
            float headStar = sparkleStar(param_12, param_13);
            float headHalo = (exp((-length(dHead)) * 16.0) * 0.64999997615814208984375) * _490.uGlow;
            glowRgb += (mix(_490.uColorA, float3(1.0, 0.980000019073486328125, 0.89999997615814208984375), float3(headStar * 0.60000002384185791015625)) * fast::clamp((headStar * 0.85000002384185791015625) + headHalo, 0.0, 1.0));
        }
        if (_490.uNotes > 0.00999999977648258209228515625)
        {
            float _1326;
            for (int i_1 = 0; i_1 < 6; i_1++)
            {
                float fi = float(i_1);
                float life = fract((phase * 2.0) + (fi / 6.0));
                float noteAlpha = (smoothstep(0.0, 0.119999997317790985107421875, life) * (1.0 - smoothstep(0.680000007152557373046875, 1.0, life))) * _490.uNotes;
                if (noteAlpha <= 0.00999999977648258209228515625)
                {
                    continue;
                }
                float2 param_14 = float2((fi * 3.1700000762939453125) + 1.2999999523162841796875, 7.909999847412109375);
                float2 h = hash22(param_14);
                float param_15 = ((-life) * arcLen) * 0.949999988079071044921875;
                float param_16 = phase;
                float param_17 = aspect;
                float2 origin = ribbonPoint(param_15, param_16, param_17);
                float driftX = (((h.x - 0.5) * 0.14000000059604644775390625) * life) + (0.017999999225139617919921875 * sin((life * 9.0) + (fi * 2.099999904632568359375)));
                float driftY = ((0.039999999105930328369140625 + (0.119999997317790985107421875 * h.y)) * life) * ((h.x > 0.25) ? 1.0 : (-0.64999997615814208984375));
                float2 pos = origin + float2(driftX, driftY);
                float2 rel = p - pos;
                float sz = (0.0130000002682209014892578125 + (0.0054999999701976776123046875 * h.y)) * (0.699999988079071044921875 + (0.300000011920928955078125 * _490.uThickness));
                float reach = sz * 4.5;
                bool _1288 = abs(rel.x) > reach;
                bool _1297;
                if (!_1288)
                {
                    _1297 = abs(rel.y) > reach;
                }
                else
                {
                    _1297 = _1288;
                }
                if (_1297)
                {
                    continue;
                }
                float tilt = ((h.x - 0.5) * 0.2800000011920928955078125) + (0.07999999821186065673828125 * sin((life * 7.0) + fi));
                float param_18 = tilt;
                float2 q = rot(param_18) * rel;
                if (spvSMod(i_1, 2) == 0)
                {
                    float2 param_19 = q;
                    float param_20 = sz;
                    _1326 = sdBeamedNotes(param_19, param_20);
                }
                else
                {
                    float2 param_21 = q;
                    float param_22 = sz;
                    _1326 = sdEighthNote(param_21, param_22);
                }
                float dNote = _1326;
                float fill = 1.0 - smoothstep((-px) * 1.2000000476837158203125, px * 1.39999997615814208984375, dNote);
                float aura = (exp((-fast::max(dNote, 0.0)) / (sz * 1.39999997615814208984375)) * 0.449999988079071044921875) * _490.uGlow;
                float3 nCol = mix(_490.uColorA, _490.uColorB, float3(smoothstep(0.25, 0.89999997615814208984375, h.x) * 0.449999988079071044921875));
                float3 litNote = mix(nCol, float3(1.0, 0.9700000286102294921875, 0.85000002384185791015625), float3(fill * 0.5));
                glowRgb += (litNote * fast::clamp(((fill * 0.949999988079071044921875) + (aura * 0.550000011920928955078125)) * noteAlpha, 0.0, 1.0));
            }
        }
        if (_490.uSparkles > 0.00999999977648258209228515625)
        {
            for (int i_2 = 0; i_2 < 8; i_2++)
            {
                float fi_1 = float(i_2);
                float life_1 = fract((phase * 3.0) + (fi_1 / 8.0));
                float twinkle = 0.449999988079071044921875 + (0.550000011920928955078125 * sin((phase * 25.1326999664306640625) + (fi_1 * 4.30000019073486328125)));
                float fade = ((smoothstep(0.0, 0.100000001490116119384765625, life_1) * (1.0 - smoothstep(0.550000011920928955078125, 1.0, life_1))) * twinkle) * _490.uSparkles;
                if (fade <= 0.0199999995529651641845703125)
                {
                    continue;
                }
                float2 param_23 = float2((fi_1 * 5.71000003814697265625) + 2.099999904632568359375, 13.3999996185302734375);
                float2 h_1 = hash22(param_23);
                float param_24 = (-life_1) * arcLen;
                float param_25 = phase;
                float param_26 = aspect;
                float2 origin_1 = ribbonPoint(param_24, param_25, param_26);
                float2 spread = ((h_1 - float2(0.5)) * float2(0.180000007152557373046875, 0.1500000059604644775390625)) * (0.3499999940395355224609375 + (0.85000002384185791015625 * life_1));
                float2 pos_1 = (origin_1 + spread) + float2(0.0, 0.039999999105930328369140625 * life_1);
                float2 rel_1 = p - pos_1;
                float2 param_27 = float2(fi_1, 4.69999980926513671875);
                float sz_1 = 0.009499999694526195526123046875 + (0.01200000010430812835693359375 * hash12(param_27));
                bool _1507 = abs(rel_1.x) > (sz_1 * 2.099999904632568359375);
                bool _1517;
                if (!_1507)
                {
                    _1517 = abs(rel_1.y) > (sz_1 * 2.099999904632568359375);
                }
                else
                {
                    _1517 = _1507;
                }
                if (_1517)
                {
                    continue;
                }
                float2 param_28 = rel_1;
                float param_29 = sz_1;
                float st = sparkleStar(param_28, param_29);
                float3 sCol = mix(_490.uColorA, mix(_490.uColorB, _490.uColorC, float3(h_1.y)), float3(step(0.550000011920928955078125, h_1.x)));
                glowRgb += (mix(sCol, float3(1.0, 0.980000019073486328125, 0.920000016689300537109375), float3(st * 0.449999988079071044921875)) * fast::clamp((st * fade) * 0.85000002384185791015625, 0.0, 1.0));
            }
        }
    }
    float fxAlpha = fast::clamp(fast::max(glowRgb.x, fast::max(glowRgb.y, glowRgb.z)), 0.0, 1.0);
    float3 _1573;
    if (fxAlpha > 9.9999997473787516355514526367188e-05)
    {
        _1573 = fast::clamp(glowRgb / float3(fxAlpha), float3(0.0), float3(1.0));
    }
    else
    {
        _1573 = float3(0.0);
    }
    float3 fxRgb = _1573;
    float bgA = fast::clamp(_490.uBackgroundAlpha, 0.0, 1.0);
    float4 outPremul = float4((fxRgb * fxAlpha) + ((float3(_490.uBackground) * bgA) * (1.0 - fxAlpha)), fxAlpha + (bgA * (1.0 - fxAlpha)));
    float3 _1618;
    if (outPremul.w > 9.9999997473787516355514526367188e-05)
    {
        _1618 = outPremul.xyz / float3(outPremul.w);
    }
    else
    {
        _1618 = float3(_490.uBackground);
    }
    float3 outRgb = _1618;
    fragColor = float4(fast::clamp(outRgb, float3(0.0), float3(1.0)), fast::clamp(outPremul.w, 0.0, 1.0));
}

fragment flair_melody_ribbon_frag_out flair_melody_ribbon_frag(constant FlairUniforms& _490 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_melody_ribbon_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1654;
    if (_490.flair_flipY > 0.5)
    {
        _1654 = _490.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1654 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1654);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _490);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

