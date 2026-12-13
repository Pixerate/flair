// flair-metal-hash: c8f2c3df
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

// Implementation of the GLSL mod() function, which is slightly different than Metal fmod()
template<typename Tx, typename Ty>
inline Tx mod(Tx x, Ty y)
{
    return x - y * floor(x / y);
}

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
    float uLength;
};

struct flair_melody_ribbon_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float3 pathFrame(texture2d<float> path, sampler pathSmplr, constant FlairUniforms& _231)
{
    float4 meta = path.read(uint2(int2(0, 1)), 0);
    if (meta.w < 0.5)
    {
        return float3(0.0, 0.0, 1.0);
    }
    float4 b = path.read(uint2(int2(1)), 0);
    float margin = path.read(uint2(int2(2, 1)), 0).x * fast::min(_231.iResolution[0u], _231.iResolution[1u]);
    float2 size = b.zw - b.xy;
    float2 s = (float2(_231.iResolution[0], _231.iResolution[1]) - float2(2.0 * margin)) / fast::max(size, float2(9.9999999747524270787835121154785e-07));
    float _264;
    if (size.x < 9.9999999747524270787835121154785e-07)
    {
        _264 = s.y;
    }
    else
    {
        float _273;
        if (size.y < 9.9999999747524270787835121154785e-07)
        {
            _273 = s.x;
        }
        else
        {
            float _283;
            if (meta.w < 1.5)
            {
                _283 = fast::min(s.x, s.y);
            }
            else
            {
                _283 = fast::max(s.x, s.y);
            }
            _273 = _283;
        }
        _264 = _273;
    }
    float k = _264;
    return float3((float2(_231.iResolution[0], _231.iResolution[1]) * 0.5) - ((b.xy + (size * 0.5)) * k), k);
}

static inline __attribute__((always_inline))
float pathLength(texture2d<float> path, sampler pathSmplr, constant FlairUniforms& _231)
{
    return path.read(uint2(int2(0, 1)), 0).y * pathFrame(path, pathSmplr, _231).z;
}

static inline __attribute__((always_inline))
float4 pathAt(texture2d<float> path, sampler pathSmplr, thread const float& along, constant FlairUniforms& _231)
{
    float4 meta = path.read(uint2(int2(0, 1)), 0);
    int n = int(meta.x);
    if (n < 2)
    {
        return float4(0.0, 0.0, 1.0, 0.0);
    }
    float3 f = pathFrame(path, pathSmplr, _231);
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
    float2 _767;
    if (b.w < 0.5)
    {
        _767 = a.xy;
    }
    else
    {
        _767 = mix(a.xy, b.xy, float2(fast::clamp((s - a.z) / fast::max(b.z - a.z, 9.999999717180685365747194737196e-10), 0.0, 1.0)));
    }
    float2 q = _767;
    float2 t = b.xy - a.xy;
    float2 _802;
    if (dot(t, t) > 0.0)
    {
        _802 = fast::normalize(t);
    }
    else
    {
        _802 = float2(1.0, 0.0);
    }
    t = _802;
    float2 at = (q * f.z) + f.xy;
    return float4(at.x, _231.iResolution[1u] - at.y, t.x, -t.y);
}

static inline __attribute__((always_inline))
float4 pathBox(constant FlairUniforms& _231, texture2d<float> uPath, sampler uPathSmplr)
{
    float3 f = pathFrame(uPath, uPathSmplr, _231);
    float4 b = uPath.read(uint2(int2(1)), 0);
    float2 lo = (b.xy * f.z) + f.xy;
    float2 hi = (b.zw * f.z) + f.xy;
    float2 a = (float2(lo.x, _231.iResolution[1u] - hi.y) - (float2(_231.iResolution[0], _231.iResolution[1]) * 0.5)) / float2(_231.iResolution[1u]);
    float2 c = (float2(hi.x, _231.iResolution[1u] - lo.y) - (float2(_231.iResolution[0], _231.iResolution[1]) * 0.5)) / float2(_231.iResolution[1u]);
    return float4(a, c);
}

static inline __attribute__((always_inline))
float2 pathUnits(thread const float3& f, thread const float2& p, constant FlairUniforms& _231)
{
    return (float2(p.x, _231.iResolution[1u] - p.y) - f.xy) / float2(f.z);
}

static inline __attribute__((always_inline))
int pathHits(texture2d<float> path, sampler pathSmplr, thread const float2& p, thread const float& radius, thread const float& gap, thread const float& from, thread const float& to, thread spvUnsafeArray<float4, 4>& hits, constant FlairUniforms& _231)
{
    for (int j = 0; j < 4; j++)
    {
        hits[j] = float4(100000002004087734272.0, 0.0, 1.0, 0.0);
    }
    float4 meta = path.read(uint2(int2(0, 1)), 0);
    float3 f = pathFrame(path, pathSmplr, _231);
    float3 param = f;
    float2 param_1 = p;
    float2 q = pathUnits(param, param_1, _231);
    float r = radius / f.z;
    float lo = from / f.z;
    float hi = to / f.z;
    int n = int(meta.x);
    int chunks = int(meta.z);
    int count = 0;
    for (int c = 0; c < 64; c++)
    {
        if (c >= chunks)
        {
            break;
        }
        float4 bb = path.read(uint2(int2(3 + c, 1)), 0);
        float2 out_ = fast::max(fast::max(bb.xy - q, q - bb.zw), float2(0.0));
        if (dot(out_, out_) > (r * r))
        {
            continue;
        }
        int last = min(((c * 16) + 16), (n - 1));
        int _451 = c * 16;
        for (int i = _451; i < last; i++)
        {
            float4 a = path.read(uint2(int2(i, 0)), 0);
            float4 b = path.read(uint2(int2(i + 1, 0)), 0);
            bool _475 = b.w < 0.5;
            bool _483;
            if (!_475)
            {
                _483 = b.z < lo;
            }
            else
            {
                _483 = _475;
            }
            bool _491;
            if (!_483)
            {
                _491 = a.z > hi;
            }
            else
            {
                _491 = _483;
            }
            if (_491)
            {
                continue;
            }
            float span = fast::max(b.z - a.z, 9.999999717180685365747194737196e-10);
            float2 a2 = mix(a.xy, b.xy, float2(fast::clamp((lo - a.z) / span, 0.0, 1.0)));
            float2 b2 = mix(a.xy, b.xy, float2(fast::clamp((hi - a.z) / span, 0.0, 1.0)));
            float z0 = fast::max(a.z, lo);
            float z1 = fast::min(b.z, hi);
            float2 ab = b2 - a2;
            float2 aq = q - a2;
            float h = fast::clamp(dot(aq, ab) / fast::max(dot(ab, ab), 9.9999999600419720025001879548654e-13), 0.0, 1.0);
            float2 e = aq - (ab * h);
            float d = length(e);
            if (d > r)
            {
                continue;
            }
            float4 hit = float4(d * f.z, mix(z0, z1, h) * f.z, (((ab.x * aq.y) - (ab.y * aq.x)) < 0.0) ? (-1.0) : 1.0, 1.0);
            int slot = -1;
            int worst = 0;
            for (int j_1 = 0; j_1 < 4; j_1++)
            {
                bool _615 = j_1 < count;
                bool _627;
                if (_615)
                {
                    _627 = abs(hits[j_1].y - hit.y) < gap;
                }
                else
                {
                    _627 = _615;
                }
                if (_627)
                {
                    slot = j_1;
                }
                if (hits[j_1].x > hits[worst].x)
                {
                    worst = j_1;
                }
            }
            if (slot >= 0)
            {
                if (hit.x < hits[slot].x)
                {
                    hits[slot] = hit;
                }
            }
            else
            {
                if (count < 4)
                {
                    hits[count] = hit;
                    count++;
                }
                else
                {
                    if (hit.x < hits[worst].x)
                    {
                        hits[worst] = hit;
                    }
                }
            }
        }
    }
    return count;
}

static inline __attribute__((always_inline))
void ribbonPasses(thread const float2& fc, thread const float& lo, thread const float& hi, thread const float& headAt, thread const float& phase, thread float2& bestA, thread float2& bestB, thread float2& bestC, constant FlairUniforms& _231, thread float& gTail, texture2d<float> uPath, sampler uPathSmplr)
{
    if (hi <= lo)
    {
        return;
    }
    float2 param = fc;
    float param_1 = 0.119999997317790985107421875 * _231.iResolution[1u];
    float param_2 = 0.300000011920928955078125 * _231.iResolution[1u];
    float param_3 = lo;
    float param_4 = hi;
    spvUnsafeArray<float4, 4> param_5;
    int _969 = pathHits(uPath, uPathSmplr, param, param_1, param_2, param_3, param_4, param_5, _231);
    spvUnsafeArray<float4, 4> hits = param_5;
    int count = _969;
    for (int j = 0; j < 4; j++)
    {
        if (j >= count)
        {
            break;
        }
        float u = (headAt - hits[j].y) / gTail;
        float d = hits[j].x / _231.iResolution[1u];
        float sd = d * hits[j].z;
        float env = (4.0 * u) * (1.0 - u);
        float angW = (u * 7.80000019073486328125) - (phase * 6.28318023681640625);
        float waveB = (sin(angW) * 0.06800000369548797607421875) * (0.25 + (0.75 * env));
        float waveC = (cos((angW * 0.819999992847442626953125) + 1.10000002384185791015625) * 0.05200000107288360595703125) * (0.20000000298023223876953125 + (0.800000011920928955078125 * env));
        if (d < bestA.x)
        {
            bestA = float2(d, u);
        }
        float dB = abs(sd - waveB);
        if (dB < bestB.x)
        {
            bestB = float2(dB, u);
        }
        float dC = abs((sd + waveC) + 0.014999999664723873138427734375);
        if (dC < bestC.x)
        {
            bestC = float2(dC, u);
        }
    }
}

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
float3 melodyPoint(thread const float& back, thread const float& phase, thread const float& aspect, constant FlairUniforms& _231, thread float& gLen, thread float& gHead, thread float& gTail, thread bool& gClosed, texture2d<float> uPath, sampler uPathSmplr)
{
    if (gLen <= 0.0)
    {
        float param = (-back) * 0.7799999713897705078125;
        float param_1 = phase;
        float param_2 = aspect;
        return float3(ribbonPoint(param, param_1, param_2), 1.0);
    }
    float a = gHead - (back * gTail);
    float on = 1.0;
    if (gClosed)
    {
        a = mod(a, gLen);
    }
    else
    {
        on = step(0.0, a) * step(a, gLen);
        a = fast::clamp(a, 0.0, gLen);
    }
    float param_3 = a;
    return float3((pathAt(uPath, uPathSmplr, param_3, _231).xy - (float2(_231.iResolution[0], _231.iResolution[1]) * 0.5)) / float2(_231.iResolution[1u]), on);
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
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _231, thread float& gLen, thread float& gHead, thread float& gTail, thread bool& gClosed, texture2d<float> uPath, sampler uPathSmplr)
{
    float2 p = (fragCoord - (float2(_231.iResolution[0], _231.iResolution[1]) * 0.5)) / float2(_231.iResolution[1u]);
    float aspect = _231.iResolution[0u] / _231.iResolution[1u];
    float px = 1.0 / _231.iResolution[1u];
    float rx = fast::min(aspect * 0.37000000476837158203125, 0.60000002384185791015625);
    float _1480;
    if (_231.uAnimate != 0u)
    {
        _1480 = fract((_231.iTime * _231.uSpeed) / 8.0);
    }
    else
    {
        _1480 = _231.uProgress;
    }
    float phase = _1480;
    gLen = pathLength(uPath, uPathSmplr, _231);
    gClosed = false;
    gHead = 0.0;
    gTail = 0.0;
    float4 box = float4((-rx) - 0.180000007152557373046875, -0.4199999868869781494140625, rx + 0.180000007152557373046875, 0.4199999868869781494140625);
    if (gLen > 0.0)
    {
        float param = 0.0;
        float param_1 = gLen;
        gClosed = length(pathAt(uPath, uPathSmplr, param, _231).xy - pathAt(uPath, uPathSmplr, param_1, _231).xy) < 2.0;
        gTail = fast::clamp(_231.uLength, 0.100000001490116119384765625, 1.0) * gLen;
        float _1528;
        if (gClosed)
        {
            _1528 = phase * gLen;
        }
        else
        {
            _1528 = phase * (gLen + gTail);
        }
        gHead = _1528;
        box = pathBox(_231, uPath, uPathSmplr) + float4(-0.20000000298023223876953125, -0.20000000298023223876953125, 0.20000000298023223876953125, 0.20000000298023223876953125);
    }
    float3 glowRgb = float3(0.0);
    bool _1551 = p.x >= box.x;
    bool _1559;
    if (_1551)
    {
        _1559 = p.y >= box.y;
    }
    else
    {
        _1559 = _1551;
    }
    bool _1567;
    if (_1559)
    {
        _1567 = p.x <= box.z;
    }
    else
    {
        _1567 = _1559;
    }
    bool _1575;
    if (_1567)
    {
        _1575 = p.y <= box.w;
    }
    else
    {
        _1575 = _1567;
    }
    if (_1575)
    {
        float arcLen = 0.7799999713897705078125;
        float wBase = 0.011500000022351741790771484375 * _231.uThickness;
        float minDA = 1000000.0;
        float bestUA = 0.0;
        float minDB = 1000000.0;
        float bestUB = 0.0;
        float minDC = 1000000.0;
        float bestUC = 0.0;
        if (gLen > 0.0)
        {
            float2 bestA = float2(1000000.0, 0.0);
            float2 bestB = float2(1000000.0, 0.0);
            float2 bestC = float2(1000000.0, 0.0);
            float lo = gHead - gTail;
            float2 param_2 = fragCoord;
            float param_3 = fast::max(lo, 0.0);
            float param_4 = fast::min(gHead, gLen);
            float param_5 = gHead;
            float param_6 = phase;
            float2 param_7 = bestA;
            float2 param_8 = bestB;
            float2 param_9 = bestC;
            ribbonPasses(param_2, param_3, param_4, param_5, param_6, param_7, param_8, param_9, _231, gTail, uPath, uPathSmplr);
            bestA = param_7;
            bestB = param_8;
            bestC = param_9;
            if (gClosed && (lo < 0.0))
            {
                float2 param_10 = fragCoord;
                float param_11 = gLen + lo;
                float param_12 = gLen;
                float param_13 = gHead + gLen;
                float param_14 = phase;
                float2 param_15 = bestA;
                float2 param_16 = bestB;
                float2 param_17 = bestC;
                ribbonPasses(param_10, param_11, param_12, param_13, param_14, param_15, param_16, param_17, _231, gTail, uPath, uPathSmplr);
                bestA = param_15;
                bestB = param_16;
                bestC = param_17;
            }
            minDA = bestA.x;
            bestUA = bestA.y;
            minDB = bestB.x;
            bestUB = bestB.y;
            minDC = bestC.x;
            bestUC = bestC.y;
        }
        else
        {
            bool _1676 = abs(p.x) <= (rx + 0.14000000059604644775390625);
            bool _1683;
            if (_1676)
            {
                _1683 = abs(p.y) <= 0.37000000476837158203125;
            }
            else
            {
                _1683 = _1676;
            }
            if (_1683)
            {
                float dStep = (-(arcLen / 12.0)) * 6.283185482025146484375;
                float cSt = cos(dStep);
                float sSt = sin(dStep);
                float a0 = (-phase) * 6.283185482025146484375;
                float2 cs = float2(cos(a0), sin(a0));
                float2 prevA = float2((cs.y * rx) + (0.07999999821186065673828125 * sin((a0 * 2.0) + 0.89999997615814208984375)), (0.2199999988079071044921875 * sin((a0 * 2.0) + 0.3499999940395355224609375)) + (0.0900000035762786865234375 * cos(a0 - 0.5)));
                float2 prevB = prevA + float2(0.0, 0.0280000008642673492431640625);
                float2 prevC = prevA - float2(0.0, 0.02199999988079071044921875);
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
                    bool _1905 = p.x >= bMin.x;
                    bool _1913;
                    if (_1905)
                    {
                        _1913 = p.x <= bMax.x;
                    }
                    else
                    {
                        _1913 = _1905;
                    }
                    bool _1921;
                    if (_1913)
                    {
                        _1921 = p.y >= bMin.y;
                    }
                    else
                    {
                        _1921 = _1913;
                    }
                    bool _1929;
                    if (_1921)
                    {
                        _1929 = p.y <= bMax.y;
                    }
                    else
                    {
                        _1929 = _1921;
                    }
                    if (_1929)
                    {
                        float2 param_18 = p;
                        float2 param_19 = prevA;
                        float2 param_20 = curA;
                        float dA = sdSeg(param_18, param_19, param_20);
                        if (dA < minDA)
                        {
                            minDA = dA;
                            bestUA = u;
                        }
                        if (dA < 0.119999997317790985107421875)
                        {
                            float2 param_21 = p;
                            float2 param_22 = prevB;
                            float2 param_23 = curB;
                            float dB = sdSeg(param_21, param_22, param_23);
                            if (dB < minDB)
                            {
                                minDB = dB;
                                bestUB = u;
                            }
                            float2 param_24 = p;
                            float2 param_25 = prevC;
                            float2 param_26 = curC;
                            float dC = sdSeg(param_24, param_25, param_26);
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
            }
        }
        if (minDA < 0.119999997317790985107421875)
        {
            float fadeA = smoothstep(1.0, 0.100000001490116119384765625, bestUA);
            float widthA = wBase * (0.3499999940395355224609375 + (0.949999988079071044921875 * (1.0 - bestUA)));
            float coreA = exp(-powr(minDA / fast::max(widthA * 0.3400000035762786865234375, px), 2.0)) * fadeA;
            float haloA = ((exp((-minDA) / (widthA * 2.5)) * 0.579999983310699462890625) * fadeA) * _231.uGlow;
            float3 tintA = mix(_231.uColorA, float3(1.0, 0.9700000286102294921875, 0.86000001430511474609375), float3(coreA * 0.64999997615814208984375));
            glowRgb += (tintA * fast::clamp((coreA * 0.85000002384185791015625) + haloA, 0.0, 1.0));
        }
        if (minDB < 0.119999997317790985107421875)
        {
            float fadeB = smoothstep(1.0, 0.1599999964237213134765625, bestUB) * smoothstep(0.0199999995529651641845703125, 0.180000007152557373046875, bestUB);
            float widthB = (wBase * 0.87999999523162841796875) * (0.3499999940395355224609375 + (0.75 * (1.0 - bestUB)));
            float coreB = exp(-powr(minDB / fast::max(widthB * 0.37999999523162841796875, px), 2.0)) * fadeB;
            float haloB = ((exp((-minDB) / (widthB * 2.7999999523162841796875)) * 0.560000002384185791015625) * fadeB) * _231.uGlow;
            float3 tintB = mix(_231.uColorB, float3(0.980000019073486328125, 0.87999999523162841796875, 1.0), float3(coreB * 0.5));
            glowRgb += (tintB * fast::clamp((coreB * 0.75) + haloB, 0.0, 1.0));
        }
        if (minDC < 0.119999997317790985107421875)
        {
            float fadeC = smoothstep(0.959999978542327880859375, 0.14000000059604644775390625, bestUC) * smoothstep(0.039999999105930328369140625, 0.2199999988079071044921875, bestUC);
            float widthC = (wBase * 0.64999997615814208984375) * (0.3499999940395355224609375 + (0.64999997615814208984375 * (1.0 - bestUC)));
            float coreC = exp(-powr(minDC / fast::max(widthC * 0.4000000059604644775390625, px), 2.0)) * fadeC;
            float haloC = ((exp((-minDC) / (widthC * 2.400000095367431640625)) * 0.4199999868869781494140625) * fadeC) * _231.uGlow;
            float3 tintC = mix(_231.uColorC, float3(0.920000016689300537109375, 0.9900000095367431640625, 1.0), float3(coreC * 0.449999988079071044921875));
            glowRgb += (tintC * fast::clamp((coreC * 0.64999997615814208984375) + haloC, 0.0, 1.0));
        }
        float param_27 = 0.0;
        float param_28 = phase;
        float param_29 = aspect;
        float3 head = melodyPoint(param_27, param_28, param_29, _231, gLen, gHead, gTail, gClosed, uPath, uPathSmplr);
        float2 dHead = p - head.xy;
        bool _2198 = head.z > 0.5;
        bool _2206;
        if (_2198)
        {
            _2206 = abs(dHead.x) < 0.1500000059604644775390625;
        }
        else
        {
            _2206 = _2198;
        }
        bool _2213;
        if (_2206)
        {
            _2213 = abs(dHead.y) < 0.1500000059604644775390625;
        }
        else
        {
            _2213 = _2206;
        }
        if (_2213)
        {
            float2 param_30 = dHead;
            float param_31 = 0.05200000107288360595703125 * _231.uThickness;
            float headStar = sparkleStar(param_30, param_31);
            float headHalo = (exp((-length(dHead)) * 16.0) * 0.64999997615814208984375) * _231.uGlow;
            glowRgb += (mix(_231.uColorA, float3(1.0, 0.980000019073486328125, 0.89999997615814208984375), float3(headStar * 0.60000002384185791015625)) * fast::clamp((headStar * 0.85000002384185791015625) + headHalo, 0.0, 1.0));
        }
        if (_231.uNotes > 0.00999999977648258209228515625)
        {
            float _2420;
            for (int i_1 = 0; i_1 < 6; i_1++)
            {
                float fi = float(i_1);
                float life = fract((phase * 2.0) + (fi / 6.0));
                float noteAlpha = (smoothstep(0.0, 0.119999997317790985107421875, life) * (1.0 - smoothstep(0.680000007152557373046875, 1.0, life))) * _231.uNotes;
                if (noteAlpha <= 0.00999999977648258209228515625)
                {
                    continue;
                }
                float param_32 = life * 0.949999988079071044921875;
                float param_33 = phase;
                float param_34 = aspect;
                float3 from = melodyPoint(param_32, param_33, param_34, _231, gLen, gHead, gTail, gClosed, uPath, uPathSmplr);
                if (from.z < 0.5)
                {
                    continue;
                }
                float2 param_35 = float2((fi * 3.1700000762939453125) + 1.2999999523162841796875, 7.909999847412109375);
                float2 h = hash22(param_35);
                float2 origin = from.xy;
                float driftX = (((h.x - 0.5) * 0.14000000059604644775390625) * life) + (0.017999999225139617919921875 * sin((life * 9.0) + (fi * 2.099999904632568359375)));
                float driftY = ((0.039999999105930328369140625 + (0.119999997317790985107421875 * h.y)) * life) * ((h.x > 0.25) ? 1.0 : (-0.64999997615814208984375));
                float2 pos = origin + float2(driftX, driftY);
                float2 rel = p - pos;
                float sz = (0.0130000002682209014892578125 + (0.0054999999701976776123046875 * h.y)) * (0.699999988079071044921875 + (0.300000011920928955078125 * _231.uThickness));
                float reach = sz * 4.5;
                bool _2383 = abs(rel.x) > reach;
                bool _2392;
                if (!_2383)
                {
                    _2392 = abs(rel.y) > reach;
                }
                else
                {
                    _2392 = _2383;
                }
                if (_2392)
                {
                    continue;
                }
                float tilt = ((h.x - 0.5) * 0.2800000011920928955078125) + (0.07999999821186065673828125 * sin((life * 7.0) + fi));
                float param_36 = tilt;
                float2 q = rot(param_36) * rel;
                if (spvSMod(i_1, 2) == 0)
                {
                    float2 param_37 = q;
                    float param_38 = sz;
                    _2420 = sdBeamedNotes(param_37, param_38);
                }
                else
                {
                    float2 param_39 = q;
                    float param_40 = sz;
                    _2420 = sdEighthNote(param_39, param_40);
                }
                float dNote = _2420;
                float fill = 1.0 - smoothstep((-px) * 1.2000000476837158203125, px * 1.39999997615814208984375, dNote);
                float aura = (exp((-fast::max(dNote, 0.0)) / (sz * 1.39999997615814208984375)) * 0.449999988079071044921875) * _231.uGlow;
                float3 nCol = mix(_231.uColorA, _231.uColorB, float3(smoothstep(0.25, 0.89999997615814208984375, h.x) * 0.449999988079071044921875));
                float3 litNote = mix(nCol, float3(1.0, 0.9700000286102294921875, 0.85000002384185791015625), float3(fill * 0.5));
                glowRgb += (litNote * fast::clamp(((fill * 0.949999988079071044921875) + (aura * 0.550000011920928955078125)) * noteAlpha, 0.0, 1.0));
            }
        }
        if (_231.uSparkles > 0.00999999977648258209228515625)
        {
            for (int i_2 = 0; i_2 < 8; i_2++)
            {
                float fi_1 = float(i_2);
                float life_1 = fract((phase * 3.0) + (fi_1 / 8.0));
                float twinkle = 0.449999988079071044921875 + (0.550000011920928955078125 * sin((phase * 25.1326999664306640625) + (fi_1 * 4.30000019073486328125)));
                float fade = ((smoothstep(0.0, 0.100000001490116119384765625, life_1) * (1.0 - smoothstep(0.550000011920928955078125, 1.0, life_1))) * twinkle) * _231.uSparkles;
                if (fade <= 0.0199999995529651641845703125)
                {
                    continue;
                }
                float param_41 = life_1;
                float param_42 = phase;
                float param_43 = aspect;
                float3 from_1 = melodyPoint(param_41, param_42, param_43, _231, gLen, gHead, gTail, gClosed, uPath, uPathSmplr);
                if (from_1.z < 0.5)
                {
                    continue;
                }
                float2 param_44 = float2((fi_1 * 5.71000003814697265625) + 2.099999904632568359375, 13.3999996185302734375);
                float2 h_1 = hash22(param_44);
                float2 origin_1 = from_1.xy;
                float2 spread = ((h_1 - float2(0.5)) * float2(0.180000007152557373046875, 0.1500000059604644775390625)) * (0.3499999940395355224609375 + (0.85000002384185791015625 * life_1));
                float2 pos_1 = (origin_1 + spread) + float2(0.0, 0.039999999105930328369140625 * life_1);
                float2 rel_1 = p - pos_1;
                float2 param_45 = float2(fi_1, 4.69999980926513671875);
                float sz_1 = 0.009499999694526195526123046875 + (0.01200000010430812835693359375 * hash12(param_45));
                bool _2607 = abs(rel_1.x) > (sz_1 * 2.099999904632568359375);
                bool _2617;
                if (!_2607)
                {
                    _2617 = abs(rel_1.y) > (sz_1 * 2.099999904632568359375);
                }
                else
                {
                    _2617 = _2607;
                }
                if (_2617)
                {
                    continue;
                }
                float2 param_46 = rel_1;
                float param_47 = sz_1;
                float st = sparkleStar(param_46, param_47);
                float3 sCol = mix(_231.uColorA, mix(_231.uColorB, _231.uColorC, float3(h_1.y)), float3(step(0.550000011920928955078125, h_1.x)));
                glowRgb += (mix(sCol, float3(1.0, 0.980000019073486328125, 0.920000016689300537109375), float3(st * 0.449999988079071044921875)) * fast::clamp((st * fade) * 0.85000002384185791015625, 0.0, 1.0));
            }
        }
    }
    float fxAlpha = fast::clamp(fast::max(glowRgb.x, fast::max(glowRgb.y, glowRgb.z)), 0.0, 1.0);
    float3 _2673;
    if (fxAlpha > 9.9999997473787516355514526367188e-05)
    {
        _2673 = fast::clamp(glowRgb / float3(fxAlpha), float3(0.0), float3(1.0));
    }
    else
    {
        _2673 = float3(0.0);
    }
    float3 fxRgb = _2673;
    float bgA = fast::clamp(_231.uBackgroundAlpha, 0.0, 1.0);
    float4 outPremul = float4((fxRgb * fxAlpha) + ((float3(_231.uBackground) * bgA) * (1.0 - fxAlpha)), fxAlpha + (bgA * (1.0 - fxAlpha)));
    float3 _2716;
    if (outPremul.w > 9.9999997473787516355514526367188e-05)
    {
        _2716 = outPremul.xyz / float3(outPremul.w);
    }
    else
    {
        _2716 = float3(_231.uBackground);
    }
    float3 outRgb = _2716;
    fragColor = float4(fast::clamp(outRgb, float3(0.0), float3(1.0)), fast::clamp(outPremul.w, 0.0, 1.0));
}

fragment flair_melody_ribbon_frag_out flair_melody_ribbon_frag(constant FlairUniforms& _231 [[buffer(0)]], texture2d<float> uPath [[texture(1)]], sampler uPathSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_melody_ribbon_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float gLen;
    float gHead;
    float gTail;
    bool gClosed;
    float _2752;
    if (_231.flair_flipY > 0.5)
    {
        _2752 = _231.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _2752 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _2752);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _231, gLen, gHead, gTail, gClosed, uPath, uPathSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

