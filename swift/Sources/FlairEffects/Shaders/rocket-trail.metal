// flair-metal-hash: 627f5bfa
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
    float3 uHull;
    float3 uAccent;
    float3 uFlame;
    packed_float3 uTrail;
    float uSize;
    float uWidth;
    float uGlow;
    float uSparkles;
    float uLife;
    uint uDemo;
    float uUnit;
};

struct flair_rocket_trail_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float trailUnit(constant FlairUniforms& _204)
{
    float _451;
    if (_204.uUnit > 0.0)
    {
        _451 = _204.uUnit;
    }
    else
    {
        _451 = _204.iResolution[1u];
    }
    return _451;
}

static inline __attribute__((always_inline))
bool trailLive(thread const bool& demo, constant FlairUniforms& _204)
{
    bool _570 = !demo;
    bool _585;
    if (!_570)
    {
        bool _577 = _204.iTrail[0].w > 0.5;
        bool _584;
        if (_577)
        {
            _584 = _204.iPointer.z > 0.0;
        }
        else
        {
            _584 = _577;
        }
        _585 = _584;
    }
    else
    {
        _585 = _570;
    }
    return _585;
}

static inline __attribute__((always_inline))
float3 pathFrame(texture2d<float> path, sampler pathSmplr, constant FlairUniforms& _204)
{
    float4 meta = path.read(uint2(int2(0, 1)), 0);
    if (meta.w < 0.5)
    {
        return float3(0.0, 0.0, 1.0);
    }
    float4 b = path.read(uint2(int2(1)), 0);
    float margin = path.read(uint2(int2(2, 1)), 0).x * fast::min(_204.iResolution[0u], _204.iResolution[1u]);
    float2 size = b.zw - b.xy;
    float2 s = (float2(_204.iResolution[0], _204.iResolution[1]) - float2(2.0 * margin)) / fast::max(size, float2(9.9999999747524270787835121154785e-07));
    float _237;
    if (size.x < 9.9999999747524270787835121154785e-07)
    {
        _237 = s.y;
    }
    else
    {
        float _246;
        if (size.y < 9.9999999747524270787835121154785e-07)
        {
            _246 = s.x;
        }
        else
        {
            float _256;
            if (meta.w < 1.5)
            {
                _256 = fast::min(s.x, s.y);
            }
            else
            {
                _256 = fast::max(s.x, s.y);
            }
            _246 = _256;
        }
        _237 = _246;
    }
    float k = _237;
    return float3((float2(_204.iResolution[0], _204.iResolution[1]) * 0.5) - ((b.xy + (size * 0.5)) * k), k);
}

static inline __attribute__((always_inline))
float pathLength(texture2d<float> path, sampler pathSmplr, constant FlairUniforms& _204)
{
    return path.read(uint2(int2(0, 1)), 0).y * pathFrame(path, pathSmplr, _204).z;
}

static inline __attribute__((always_inline))
float4 pathAt(texture2d<float> path, sampler pathSmplr, thread const float& along, constant FlairUniforms& _204)
{
    float4 meta = path.read(uint2(int2(0, 1)), 0);
    int n = int(meta.x);
    if (n < 2)
    {
        return float4(0.0, 0.0, 1.0, 0.0);
    }
    float3 f = pathFrame(path, pathSmplr, _204);
    float s = fast::clamp(along / f.z, 0.0, meta.y);
    int lo = 0;
    int hi = n - 1;
    for (int k = 0; k < 11; k++)
    {
        if ((hi - lo) <= 1)
        {
            break;
        }
        int mid = (lo + hi) / 2;
        if (path.read(uint2(int2(mid, 0)), 0).z <= s)
        {
            lo = mid;
        }
        else
        {
            hi = mid;
        }
    }
    float4 a = path.read(uint2(int2(lo, 0)), 0);
    float4 b = path.read(uint2(int2(hi, 0)), 0);
    float2 _380;
    if (b.w < 0.5)
    {
        _380 = a.xy;
    }
    else
    {
        _380 = mix(a.xy, b.xy, float2(fast::clamp((s - a.z) / fast::max(b.z - a.z, 9.999999717180685365747194737196e-10), 0.0, 1.0)));
    }
    float2 q = _380;
    float2 t = b.xy - a.xy;
    float2 _416;
    if (dot(t, t) > 0.0)
    {
        _416 = fast::normalize(t);
    }
    else
    {
        _416 = float2(1.0, 0.0);
    }
    t = _416;
    float2 at = (q * f.z) + f.xy;
    return float4(at.x, _204.iResolution[1u] - at.y, t.x, -t.y);
}

static inline __attribute__((always_inline))
float2 demoPath(thread const float& t, constant FlairUniforms& _204, texture2d<float> uPath, sampler uPathSmplr)
{
    float s = t * 1.85000002384185791015625;
    float len = pathLength(uPath, uPathSmplr, _204);
    if (len > 0.0)
    {
        float lap = s / 6.283185482025146484375;
        float param = 0.0;
        float param_1 = len;
        bool closed = length(pathAt(uPath, uPathSmplr, param, _204).xy - pathAt(uPath, uPathSmplr, param_1, _204).xy) < 2.0;
        float _489;
        if (closed)
        {
            _489 = fract(lap) * len;
        }
        else
        {
            _489 = (0.5 - (0.5 * cos(3.1415927410125732421875 * lap))) * len;
        }
        float param_2 = _489;
        return pathAt(uPath, uPathSmplr, param_2, _204).xy;
    }
    float2 q = float2((0.3400000035762786865234375 * sin(s)) + (0.0500000007450580596923828125 * sin((s * 2.2999999523162841796875) + 1.0)), (0.2700000107288360595703125 * sin((s * 2.0) + 0.4000000059604644775390625)) + (0.039999999105930328369140625 * cos(s * 3.099999904632568359375)));
    return float2(_204.iResolution[0], _204.iResolution[1]) * (float2(0.5) + q);
}

static inline __attribute__((always_inline))
float4 trailAt(thread const int& i, thread const bool& live, constant FlairUniforms& _204, texture2d<float> uPath, sampler uPathSmplr)
{
    if (live)
    {
        return _204.iTrail[i];
    }
    float _599;
    if (i == 0)
    {
        _599 = _204.iTime;
    }
    else
    {
        _599 = ((floor(_204.iTime / 0.0277800001204013824462890625) + 1.0) - float(i)) * 0.0277800001204013824462890625;
    }
    float t = _599;
    float param = t;
    return float4(demoPath(param, _204, uPath, uPathSmplr), t, 1.0);
}

static inline __attribute__((always_inline))
bool trailJump(thread const float4& a, thread const float4& b, constant FlairUniforms& _204)
{
    bool _553 = (a.z - b.z) > 0.25;
    bool _566;
    if (_553)
    {
        _566 = length(a.xy - b.xy) > (0.02999999932944774627685546875 * trailUnit(_204));
    }
    else
    {
        _566 = _553;
    }
    return _566;
}

static inline __attribute__((always_inline))
void trailFrom(thread const int& i, thread const bool& live, constant FlairUniforms& _204, texture2d<float> uPath, sampler uPathSmplr, thread int& gWalkI, thread float& gWalkBase, thread bool& gWalkPath, thread float4& gWalkCos, thread float4& gWalkSin)
{
    gWalkI = i;
    if (live)
    {
        return;
    }
    gWalkBase = floor(_204.iTime / 0.0277800001204013824462890625) + 1.0;
    gWalkPath = pathLength(uPath, uPathSmplr, _204) > 0.0;
    float s = ((gWalkBase - float(i)) * 0.0277800001204013824462890625) * 1.85000002384185791015625;
    float4 phase = float4(s, (s * 2.2999999523162841796875) + 1.0, (s * 2.0) + 0.4000000059604644775390625, s * 3.099999904632568359375);
    gWalkCos = cos(phase);
    gWalkSin = sin(phase);
}

static inline __attribute__((always_inline))
float4 trailNext(thread const bool& live, constant FlairUniforms& _204, texture2d<float> uPath, sampler uPathSmplr, thread int& gWalkI, thread float& gWalkBase, thread bool& gWalkPath, thread float4& gWalkCos, thread float4& gWalkSin)
{
    int i = gWalkI;
    gWalkI++;
    if (live)
    {
        return _204.iTrail[min(i, 31)];
    }
    if (gWalkPath)
    {
        float param = (gWalkBase - float(i)) * 0.0277800001204013824462890625;
        return float4(demoPath(param, _204, uPath, uPathSmplr), (gWalkBase - float(i)) * 0.0277800001204013824462890625, 1.0);
    }
    float2 q = float2((0.3400000035762786865234375 * gWalkSin.x) + (0.0500000007450580596923828125 * gWalkSin.y), (0.2700000107288360595703125 * gWalkSin.z) + (0.039999999105930328369140625 * gWalkCos.w));
    float4 point = float4(float2(_204.iResolution[0], _204.iResolution[1]) * (float2(0.5) + q), (gWalkBase - float(i)) * 0.0277800001204013824462890625, 1.0);
    float4 c = (gWalkCos * float4(0.9986798763275146484375, 0.9930231571197509765625, 0.994723021984100341796875, 0.98733770847320556640625)) + (gWalkSin * float4(0.051366269588470458984375, 0.117919437587261199951171875, 0.102596931159496307373046875, 0.15863259136676788330078125));
    gWalkSin = (gWalkSin * float4(0.9986798763275146484375, 0.9930231571197509765625, 0.994723021984100341796875, 0.98733770847320556640625)) - (gWalkCos * float4(0.051366269588470458984375, 0.117919437587261199951171875, 0.102596931159496307373046875, 0.15863259136676788330078125));
    gWalkCos = c;
    return point;
}

static inline __attribute__((always_inline))
float2 segment(thread const float2& p, thread const float2& a, thread const float2& b)
{
    float2 ab = b - a;
    float t = fast::clamp(dot(p - a, ab) / fast::max(dot(ab, ab), 1.0000000133514319600180897396058e-10), 0.0, 1.0);
    return float2(length((p - a) - (ab * t)), t);
}

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
}

static inline __attribute__((always_inline))
float4 rtOver(thread const float4& acc, thread const float3& c, thread const float& a)
{
    float aa = fast::clamp(a, 0.0, 1.0);
    return float4((acc.xyz * (1.0 - aa)) + (c * aa), (acc.w * (1.0 - aa)) + aa);
}

static inline __attribute__((always_inline))
float rtEdgeSd(thread const float2& q, thread const float2& a, thread const float2& b)
{
    float2 pa = q - a;
    float2 ba = b - a;
    float t = fast::clamp(dot(pa, ba) / fast::max(dot(ba, ba), 9.9999999392252902907785028219223e-09), 0.0, 1.0);
    return length(pa - (ba * t));
}

static inline __attribute__((always_inline))
float rtFinSd(thread const float2& lp)
{
    float2 q = float2(lp.x, abs(lp.y));
    float2 v0 = float2(-0.119999997317790985107421875, 0.189999997615814208984375);
    float2 v1 = float2(-0.62000000476837158203125, 0.550000011920928955078125);
    float2 v2 = float2(-0.839999973773956298828125, 0.449999988079071044921875);
    float2 v3 = float2(-0.62000000476837158203125, 0.1500000059604644775390625);
    float c0 = ((v1.x - v0.x) * (q.y - v0.y)) - ((v1.y - v0.y) * (q.x - v0.x));
    float c1 = ((v2.x - v1.x) * (q.y - v1.y)) - ((v2.y - v1.y) * (q.x - v1.x));
    float c2 = ((v3.x - v2.x) * (q.y - v2.y)) - ((v3.y - v2.y) * (q.x - v2.x));
    float c3 = ((v0.x - v3.x) * (q.y - v3.y)) - ((v0.y - v3.y) * (q.x - v3.x));
    float2 param = q;
    float2 param_1 = v0;
    float2 param_2 = v1;
    float2 param_3 = q;
    float2 param_4 = v1;
    float2 param_5 = v2;
    float2 param_6 = q;
    float2 param_7 = v2;
    float2 param_8 = v3;
    float2 param_9 = q;
    float2 param_10 = v3;
    float2 param_11 = v0;
    float d = fast::min(fast::min(rtEdgeSd(param, param_1, param_2), rtEdgeSd(param_3, param_4, param_5)), fast::min(rtEdgeSd(param_6, param_7, param_8), rtEdgeSd(param_9, param_10, param_11)));
    bool _1058 = (((c0 >= 0.0) && (c1 >= 0.0)) && (c2 >= 0.0)) && (c3 >= 0.0);
    bool _1073;
    if (!_1058)
    {
        _1073 = (((c0 <= 0.0) && (c1 <= 0.0)) && (c2 <= 0.0)) && (c3 <= 0.0);
    }
    else
    {
        _1073 = _1058;
    }
    bool inside = _1073;
    float _1075;
    if (inside)
    {
        _1075 = -d;
    }
    else
    {
        _1075 = d;
    }
    return _1075;
}

static inline __attribute__((always_inline))
float rtHalfW(thread const float& x)
{
    if ((x > 0.959999978542327880859375) || (x < (-0.660000026226043701171875)))
    {
        return 0.0;
    }
    if (x >= (-0.0199999995529651641845703125))
    {
        float u = (0.959999978542327880859375 - x) / 0.980000019073486328125;
        return 0.2599999904632568359375 * powr(fast::max(u, 0.0), 0.62000000476837158203125);
    }
    float v = (x + 0.660000026226043701171875) / 0.63999998569488525390625;
    return mix(0.16500000655651092529296875, 0.2599999904632568359375, smoothstep(0.0, 1.0, v));
}

static inline __attribute__((always_inline))
float4 rtUnpremul(thread const float4& acc)
{
    return float4(fast::clamp(acc.xyz / float3(fast::max(acc.w, 9.9999997473787516355514526367188e-05)), float3(0.0), float3(1.0)), fast::clamp(acc.w, 0.0, 1.0));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _204, texture2d<float> uPath, sampler uPathSmplr, thread int& gWalkI, thread float& gWalkBase, thread bool& gWalkPath, thread float4& gWalkCos, thread float4& gWalkSin)
{
    float px = 1.0 / trailUnit(_204);
    float2 p = fragCoord * px;
    bool param = _204.uDemo != 0u;
    bool live = trailLive(param, _204);
    int param_1 = 0;
    bool param_2 = live;
    float4 h0 = trailAt(param_1, param_2, _204, uPath, uPathSmplr);
    if (h0.w < 0.5)
    {
        fragColor = float4(0.0);
        return;
    }
    int param_3 = 1;
    bool param_4 = live;
    float4 h1 = trailAt(param_3, param_4, _204, uPath, uPathSmplr);
    float2 head = h0.xy * px;
    float2 vel = float2(1.0, 0.0);
    float4 _1125;
    if (live)
    {
        _1125 = _204.iTrail[2];
    }
    else
    {
        _1125 = float4(0.0);
    }
    float4 h2 = _1125;
    if (!live)
    {
        float param_5 = _204.iTime + 0.0199999995529651641845703125;
        vel = demoPath(param_5, _204, uPath, uPathSmplr) - h0.xy;
    }
    else
    {
        bool _1148 = h2.w > 0.5;
        bool _1157;
        if (_1148)
        {
            float4 param_6 = h0;
            float4 param_7 = h2;
            _1157 = !trailJump(param_6, param_7, _204);
        }
        else
        {
            _1157 = _1148;
        }
        if (_1157)
        {
            vel = h0.xy - h2.xy;
        }
        else
        {
            bool _1168 = h1.w > 0.5;
            bool _1177;
            if (_1168)
            {
                float4 param_8 = h0;
                float4 param_9 = h1;
                _1177 = !trailJump(param_8, param_9, _204);
            }
            else
            {
                _1177 = _1168;
            }
            if (_1177)
            {
                vel = h0.xy - h1.xy;
            }
        }
    }
    float2 _1190;
    if (length(vel) > 0.001000000047497451305389404296875)
    {
        _1190 = fast::normalize(vel);
    }
    else
    {
        _1190 = float2(1.0, 0.0);
    }
    float2 fwd = _1190;
    float2 sideVec = float2(-fwd.y, fwd.x);
    float light = dot(sideVec, float2(-0.34200000762939453125, 0.939999997615814208984375));
    float invLife = 1.0 / fast::max(_204.uLife, 0.100000001490116119384765625);
    float headFade = fast::clamp(1.0 - ((_204.iTime - h0.z) * (invLife / 2.2000000476837158203125)), 0.0, 1.0);
    float4 acc = float4(0.0);
    float glowClamp = fast::max(_204.uGlow, 0.20000000298023223876953125);
    float glowScale = 0.449999988079071044921875 + (0.550000011920928955078125 * fast::min(_204.uGlow, 1.5));
    float trailMargin = (_204.uWidth * (3.7999999523162841796875 + (2.2000000476837158203125 * fast::min(_204.uGlow, 1.5)))) + (2.0 * px);
    float sparkMax = (_204.uWidth * 4.19999980926513671875) + 0.048000000417232513427734375;
    bool doSparkles = _204.uSparkles > 0.00999999977648258209228515625;
    float bestCore = 0.0;
    float bestAura = 0.0;
    float bestD = 1000000.0;
    float bestU = 0.0;
    float bestSgn = 1.0;
    float bestFade = 0.0;
    float sparkRgbSum = 0.0;
    float sparkA = 0.0;
    if (h1.w > 0.5)
    {
        float4 a = h0;
        float2 ap = head;
        int param_10 = 1;
        bool param_11 = live;
        trailFrom(param_10, param_11, _204, uPath, uPathSmplr, gWalkI, gWalkBase, gWalkPath, gWalkCos, gWalkSin);
        float invN = 0.0322580635547637939453125;
        for (int k = 0; k < 31; k++)
        {
            bool param_12 = live;
            float4 _1304 = trailNext(param_12, _204, uPath, uPathSmplr, gWalkI, gWalkBase, gWalkPath, gWalkCos, gWalkSin);
            float4 b = _1304;
            if (b.w < 0.5)
            {
                break;
            }
            float ageB = _204.iTime - b.z;
            if (ageB > _204.uLife)
            {
                break;
            }
            float2 bp = b.xy * px;
            float4 param_13 = a;
            float4 param_14 = b;
            if (!trailJump(param_13, param_14, _204))
            {
                float2 lo = fast::min(ap, bp) - float2(trailMargin);
                float2 hi = fast::max(ap, bp) + float2(trailMargin);
                bool _1355 = all(p > lo);
                bool _1362;
                if (_1355)
                {
                    _1362 = all(p < hi);
                }
                else
                {
                    _1362 = _1355;
                }
                if (_1362)
                {
                    float2 param_15 = p;
                    float2 param_16 = ap;
                    float2 param_17 = bp;
                    float2 s = segment(param_15, param_16, param_17);
                    float d = s.x;
                    if (d < trailMargin)
                    {
                        float u = (float(k) + s.y) * invN;
                        float age = _204.iTime - mix(a.z, b.z, s.y);
                        float fade = (1.0 - smoothstep(0.07999999821186065673828125, 1.0, u)) * fast::clamp(1.0 - (age * invLife), 0.0, 1.0);
                        float startMask = smoothstep(0.014999999664723873138427734375, 0.07500000298023223876953125, u);
                        float wCore = (_204.uWidth * mix(0.839999973773956298828125, 0.100000001490116119384765625, u * 0.85000002384185791015625)) * sqrt(fast::max(fade, 0.0));
                        float core = ((1.0 - smoothstep((-px) * 0.89999997615814208984375, px * 1.10000002384185791015625, d - wCore)) * fade) * startMask;
                        float wAura = (_204.uWidth * mix(2.7000000476837158203125, 1.10000002384185791015625, u)) * glowClamp;
                        float aura = ((exp((-d) / fast::max(wAura, px)) * fade) * startMask) * glowScale;
                        aura *= (1.0 - smoothstep(trailMargin * 0.3499999940395355224609375, trailMargin, d));
                        bool _1480 = d < bestD;
                        bool _1487;
                        if (_1480)
                        {
                            _1487 = (fade * startMask) > 0.0199999995529651641845703125;
                        }
                        else
                        {
                            _1487 = _1480;
                        }
                        if (_1487)
                        {
                            bestD = d;
                            float2 segDir = bp - ap;
                            bestSgn = (((segDir.x * (p.y - ap.y)) - (segDir.y * (p.x - ap.x))) >= 0.0) ? 1.0 : (-1.0);
                            if ((bestCore < 0.0500000007450580596923828125) && (bestAura < 0.0500000007450580596923828125))
                            {
                                bestU = u;
                                bestFade = fade;
                            }
                        }
                        if (core > bestCore)
                        {
                            bestCore = core;
                            bestU = u;
                            bestFade = fade;
                        }
                        if (aura > bestAura)
                        {
                            bestAura = aura;
                            if (bestCore < 0.0500000007450580596923828125)
                            {
                                bestU = u;
                                bestFade = fade;
                            }
                        }
                    }
                }
            }
            if ((doSparkles && (k >= 1)) && (ageB >= 0.0))
            {
                float2 rel = p - bp;
                bool _1561 = abs(rel.x) < sparkMax;
                bool _1569;
                if (_1561)
                {
                    _1569 = abs(rel.y) < sparkMax;
                }
                else
                {
                    _1569 = _1561;
                }
                if (_1569)
                {
                    float uk = float(k + 1) * invN;
                    float life = ageB * invLife;
                    float keep = 1.0 - smoothstep(25.0, 31.0, float(k + 1));
                    float env = (((smoothstep(0.039999999105930328369140625, 0.1599999964237213134765625, uk) * (1.0 - life)) * (1.0 - (life * 0.4000000059604644775390625))) * keep) * _204.uSparkles;
                    if (env > 0.00999999977648258209228515625)
                    {
                        float2 param_18 = float2(b.z * 57.09999847412109375, 0.5);
                        float2 h = hash22(param_18);
                        float drift = ((0.01200000010430812835693359375 + (0.02999999932944774627685546875 * h.x)) * (0.25 + (1.35000002384185791015625 * life))) + (_204.uWidth * 0.800000011920928955078125);
                        float ang = h.y * 6.283185482025146484375;
                        float2 d_1 = rel - (float2(cos(ang), sin(ang)) * drift);
                        float2 param_19 = h * 19.299999237060546875;
                        float sz = (0.00449999980628490447998046875 + (0.0074999998323619365692138671875 * hash12(param_19))) * (1.0 - (0.3499999940395355224609375 * life));
                        float d2 = dot(d_1, d_1);
                        if (d2 < ((sz * sz) * 5.0))
                        {
                            float tw = 0.4000000059604644775390625 + (0.60000002384185791015625 * (0.5 + (0.5 * sin((_204.iTime * (7.0 + (7.0 * h.x))) + (h.y * 6.283185482025146484375)))));
                            float dotGlow = exp((-d2) / fast::max((sz * sz) * 0.23999999463558197021484375, 9.9999999392252902907785028219223e-09));
                            float crossRay = (exp((-abs(d_1.x)) / fast::max(sz * 0.14000000059604644775390625, 9.9999997473787516355514526367188e-06)) * exp((-abs(d_1.y)) / fast::max(sz * 0.949999988079071044921875, 9.9999997473787516355514526367188e-06))) + (exp((-abs(d_1.y)) / fast::max(sz * 0.14000000059604644775390625, 9.9999997473787516355514526367188e-06)) * exp((-abs(d_1.x)) / fast::max(sz * 0.949999988079071044921875, 9.9999997473787516355514526367188e-06)));
                            float sa = fast::clamp((((dotGlow * 0.89999997615814208984375) + (crossRay * 0.60000002384185791015625)) * env) * tw, 0.0, 1.0);
                            if (sa > sparkA)
                            {
                                sparkA = sa;
                                sparkRgbSum = fast::clamp((dotGlow * 0.800000011920928955078125) + 0.20000000298023223876953125, 0.0, 1.0);
                            }
                        }
                    }
                }
            }
            a = b;
            ap = bp;
        }
        if (((bestAura > 0.00200000009499490261077880859375) || (bestCore > 0.00200000009499490261077880859375)) || (bestD < trailMargin))
        {
            float warmMix = 1.0 - smoothstep(0.0199999995529651641845703125, 0.1599999964237213134765625, bestU);
            float3 auraCol = mix(float3(_204.uTrail), _204.uFlame, float3(warmMix * 0.62000000476837158203125));
            float3 coreCol = mix(float3(0.9700000286102294921875, 0.9900000095367431640625, 1.0), float3(1.0, 0.930000007152557373046875, 0.7200000286102294921875), float3(warmMix * 0.550000011920928955078125));
            float wave = sin(((bestU * 15.0) - (_204.iTime * 5.19999980926513671875)) + (bestSgn * 1.39999997615814208984375));
            float wispOff = (_204.uWidth * (1.5499999523162841796875 + (2.0499999523162841796875 * bestU))) * (0.7400000095367431640625 + (0.2599999904632568359375 * wave));
            float wisp = ((exp((-abs(bestD - wispOff)) / fast::max((_204.uWidth * 0.2599999904632568359375) + (px * 0.89999997615814208984375), px)) * bestFade) * smoothstep(0.0599999986588954925537109375, 0.2199999988079071044921875, bestU)) * (0.62000000476837158203125 + (0.300000011920928955078125 * sin((bestU * 23.0) + (_204.iTime * 2.0))));
            float3 wispCol = mix(float3(_204.uTrail), float3(0.89999997615814208984375, 0.980000019073486328125, 1.0), float3(0.4799999892711639404296875));
            float4 param_20 = acc;
            float3 param_21 = auraCol;
            float param_22 = bestAura * 0.680000007152557373046875;
            acc = rtOver(param_20, param_21, param_22);
            float4 param_23 = acc;
            float3 param_24 = wispCol;
            float param_25 = (wisp * 0.7200000286102294921875) * (0.60000002384185791015625 + (0.4000000059604644775390625 * bestFade));
            acc = rtOver(param_23, param_24, param_25);
            float4 param_26 = acc;
            float3 param_27 = coreCol;
            float param_28 = bestCore * 0.959999978542327880859375;
            acc = rtOver(param_26, param_27, param_28);
        }
        if (sparkA > 0.0040000001899898052215576171875)
        {
            float4 param_29 = acc;
            float3 param_30 = mix(float3(_204.uTrail), float3(1.0), float3(sparkRgbSum));
            float param_31 = sparkA;
            acc = rtOver(param_29, param_30, param_31);
        }
    }
    float rSize = fast::max(_204.uSize, px * 4.0);
    float2 headRel = p - head;
    bool _1940 = headFade > 0.00999999977648258209228515625;
    bool _1952;
    if (_1940)
    {
        _1952 = dot(headRel, headRel) < ((rSize * rSize) * 6.25);
    }
    else
    {
        _1952 = _1940;
    }
    if (_1952)
    {
        float2 lp = float2(dot(headRel, fwd), dot(headRel, sideVec)) / float2(rSize);
        float lpx = px / rSize;
        bool _1973 = lp.x < (-0.680000007152557373046875);
        bool _1980;
        if (_1973)
        {
            _1980 = lp.x > (-2.349999904632568359375);
        }
        else
        {
            _1980 = _1973;
        }
        bool _1987;
        if (_1980)
        {
            _1987 = abs(lp.y) < 0.4799999892711639404296875;
        }
        else
        {
            _1987 = _1980;
        }
        if (_1987)
        {
            float fDist = (-lp.x) - 0.7200000286102294921875;
            float flicker = 0.89999997615814208984375 + ((0.100000001490116119384765625 * sin(_204.iTime * 42.0)) * sin((_204.iTime * 19.0) + 1.2999999523162841796875));
            float fLen = 1.32000005245208740234375 * flicker;
            float fn = fast::clamp(fDist / fast::max(fLen, 0.100000001490116119384765625), 0.0, 1.2999999523162841796875);
            float coneW = mix(0.14499999582767486572265625, 0.0320000015199184417724609375, powr(fn, 0.64999997615814208984375)) * (1.0 + (0.100000001490116119384765625 * sin((fDist * 18.0) - (_204.iTime * 36.0))));
            float fr = abs(lp.y) / fast::max(coneW, 0.00999999977648258209228515625);
            float fEnv = smoothstep(-0.039999999105930328369140625, 0.07999999821186065673828125, fDist) * (1.0 - smoothstep(0.519999980926513671875, 1.08000004291534423828125, fn));
            float fOuter = exp(((-fr) * fr) * 1.5499999523162841796875) * fEnv;
            float fMid = exp(((-fr) * fr) * 4.19999980926513671875) * fEnv;
            float fCore = (exp(((-fr) * fr) * 11.0) * smoothstep(-0.0199999995529651641845703125, 0.0599999986588954925537109375, fDist)) * (1.0 - smoothstep(0.2800000011920928955078125, 0.85000002384185791015625, fn));
            float3 coral = mix(_204.uFlame, float3(1.0, 0.3400000035762786865234375, 0.180000007152557373046875), float3(0.4799999892711639404296875));
            float4 param_32 = acc;
            float3 param_33 = coral;
            float param_34 = (fOuter * 0.62000000476837158203125) * headFade;
            acc = rtOver(param_32, param_33, param_34);
            float4 param_35 = acc;
            float3 param_36 = _204.uFlame;
            float param_37 = (fMid * 0.87999999523162841796875) * headFade;
            acc = rtOver(param_35, param_36, param_37);
            float4 param_38 = acc;
            float3 param_39 = float3(1.0, 0.9900000095367431640625, 0.87999999523162841796875);
            float param_40 = (fCore * 0.980000019073486328125) * headFade;
            acc = rtOver(param_38, param_39, param_40);
        }
        float2 param_41 = lp;
        float fSd = rtFinSd(param_41);
        if (fSd < (lpx * 1.5))
        {
            float finMask = 1.0 - smoothstep((-lpx) * 0.699999988079071044921875, lpx * 0.89999997615814208984375, fSd);
            float _2154;
            if (lp.y >= 0.0)
            {
                _2154 = light;
            }
            else
            {
                _2154 = -light;
            }
            float sideShade = 0.89999997615814208984375 + (0.180000007152557373046875 * _2154);
            float rootAO = smoothstep(0.14000000059604644775390625, 0.300000011920928955078125, abs(lp.y));
            float3 finCol = (_204.uAccent * sideShade) * (0.7599999904632568359375 + (0.23999999463558197021484375 * rootAO));
            float finRim = 1.0 - smoothstep(0.0, lpx * 1.25, abs(fSd));
            finCol = mix(finCol, float3(0.07999999821186065673828125, 0.119999997317790985107421875, 0.2199999988079071044921875), float3(finRim * 0.37999999523162841796875));
            float4 param_42 = acc;
            float3 param_43 = finCol;
            float param_44 = finMask * headFade;
            acc = rtOver(param_42, param_43, param_44);
        }
        bool _2208 = lp.x <= (-0.60000002384185791015625);
        bool _2214;
        if (_2208)
        {
            _2214 = lp.x >= (-0.839999973773956298828125);
        }
        else
        {
            _2214 = _2208;
        }
        if (_2214)
        {
            float nt = fast::clamp((lp.x + 0.839999973773956298828125) / 0.23999999463558197021484375, 0.0, 1.0);
            float nHw = mix(0.17499999701976776123046875, 0.1319999992847442626953125, nt);
            float nSd = fast::max(fast::max(abs(lp.y) - nHw, (-0.839999973773956298828125) - lp.x), lp.x - (-0.60000002384185791015625));
            float nMask = 1.0 - smoothstep((-lpx) * 0.60000002384185791015625, lpx * 0.89999997615814208984375, nSd);
            float nCyl = fast::clamp(lp.y / fast::max(nHw, 0.00999999977648258209228515625), -1.0, 1.0);
            float3 nozCol = mix(float3(0.10999999940395355224609375, 0.14000000059604644775390625, 0.20000000298023223876953125), float3(0.4600000083446502685546875, 0.519999980926513671875, 0.62000000476837158203125), float3(0.5 + ((0.5 * nCyl) * light)));
            nozCol = mix(nozCol, _204.uFlame, float3(smoothstep(-0.699999988079071044921875, -0.839999973773956298828125, lp.x) * 0.449999988079071044921875));
            float4 param_45 = acc;
            float3 param_46 = nozCol;
            float param_47 = nMask * headFade;
            acc = rtOver(param_45, param_46, param_47);
        }
        float hullX = fast::clamp(lp.x, -0.660000026226043701171875, 0.959999978542327880859375);
        float dxEnd = abs(lp.x - hullX);
        float param_48 = hullX;
        float hw = rtHalfW(param_48);
        float _2306;
        if (dxEnd > 0.0)
        {
            _2306 = length(float2(dxEnd, fast::max(abs(lp.y) - hw, 0.0)));
        }
        else
        {
            _2306 = abs(lp.y) - hw;
        }
        float hullSd = _2306;
        hullSd *= ((lp.x > 0.20000000298023223876953125) ? 0.87999999523162841796875 : 1.0);
        if (hullSd < (lpx * 2.0))
        {
            float hullMask = 1.0 - smoothstep((-lpx) * 0.64999997615814208984375, lpx * 0.949999988079071044921875, hullSd);
            float cy = fast::clamp(lp.y / fast::max(hw, 0.00999999977648258209228515625), -1.0, 1.0);
            float nz = sqrt(fast::max(1.0 - (cy * cy), 0.0));
            float lit = fast::clamp((0.439999997615814208984375 + ((0.4799999892711639404296875 * cy) * light)) + (0.2599999904632568359375 * nz), 0.0, 1.14999997615814208984375);
            float3 shadeCool = mix(_204.uHull * 0.560000002384185791015625, float3(0.4199999868869781494140625, 0.4900000095367431640625, 0.62999999523162841796875), float3(0.4199999868869781494140625));
            float3 bodyCol = mix(shadeCool, _204.uHull, float3(smoothstep(0.0500000007450580596923828125, 0.920000016689300537109375, lit)));
            float noseAccent = smoothstep(0.540000021457672119140625, 0.579999983310699462890625, lp.x);
            float stripe = smoothstep(0.319999992847442626953125, 0.3400000035762786865234375, lp.x) * (1.0 - smoothstep(0.4000000059604644775390625, 0.4199999868869781494140625, lp.x));
            float accentMask = fast::clamp(fast::max(noseAccent, stripe), 0.0, 1.0);
            float3 accShaded = mix(_204.uAccent * 0.579999983310699462890625, _204.uAccent * 1.12000000476837158203125, float3(smoothstep(-0.60000002384185791015625, 0.85000002384185791015625, cy * light)));
            bodyCol = mix(bodyCol, accShaded, float3(accentMask));
            float specD = (cy - (0.37999999523162841796875 * light)) * 3.7999999523162841796875;
            float spec = exp((-specD) * specD) * smoothstep(-0.550000011920928955078125, 0.3499999940395355224609375, lp.x);
            bodyCol = mix(bodyCol, float3(1.0), float3(spec * 0.4799999892711639404296875));
            float bounce = smoothstep(-0.20000000298023223876953125, -0.660000026226043701171875, lp.x) * smoothstep(0.20000000298023223876953125, -0.85000002384185791015625, cy * light);
            bodyCol = mix(bodyCol, _204.uFlame, float3(bounce * 0.2199999988079071044921875));
            float portD = length(lp - float2(0.10999999940395355224609375, 0.0));
            float bezelMask = 1.0 - smoothstep(0.11200000345706939697265625 - lpx, 0.11200000345706939697265625 + lpx, portD);
            float glassMask = 1.0 - smoothstep(0.08200000226497650146484375 - lpx, 0.08200000226497650146484375 + lpx, portD);
            float2 glintD = lp - float2(0.13799999654293060302734375, 0.0280000008642673492431640625 * light);
            float glint = exp((-dot(glintD, glintD)) / 0.000750000006519258022308349609375);
            float3 glassCol = mix(float3(0.0599999986588954925537109375, 0.2199999988079071044921875, 0.4199999868869781494140625), float3(_204.uTrail), float3(smoothstep(-0.07999999821186065673828125, 0.070000000298023223876953125, lp.y * light)));
            glassCol = mix(glassCol, float3(1.0), float3(glint * 0.87999999523162841796875));
            bodyCol = mix(bodyCol, float3(0.119999997317790985107421875, 0.1599999964237213134765625, 0.2599999904632568359375), float3(bezelMask));
            bodyCol = mix(bodyCol, glassCol, float3(glassMask));
            float rim = 1.0 - smoothstep(0.0, lpx * 1.39999997615814208984375, abs(hullSd));
            bodyCol = mix(bodyCol, float3(0.119999997317790985107421875, 0.1599999964237213134765625, 0.2599999904632568359375), float3(rim * 0.4199999868869781494140625));
            float4 param_49 = acc;
            float3 param_50 = bodyCol;
            float param_51 = hullMask * headFade;
            acc = rtOver(param_49, param_50, param_51);
        }
    }
    float4 param_52 = acc;
    fragColor = rtUnpremul(param_52);
}

fragment flair_rocket_trail_frag_out flair_rocket_trail_frag(constant FlairUniforms& _204 [[buffer(0)]], texture2d<float> uPath [[texture(1)]], sampler uPathSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_rocket_trail_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    int gWalkI;
    float gWalkBase;
    bool gWalkPath;
    float4 gWalkCos;
    float4 gWalkSin;
    float _2576;
    if (_204.flair_flipY > 0.5)
    {
        _2576 = _204.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _2576 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _2576);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _204, uPath, uPathSmplr, gWalkI, gWalkBase, gWalkPath, gWalkCos, gWalkSin);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

