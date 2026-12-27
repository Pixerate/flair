// flair-metal-hash: 205b7431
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
    float uUnit;
};

struct flair_melody_ribbon_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float melodyUnit(constant FlairUniforms& _254)
{
    float _860;
    if (_254.uUnit > 0.0)
    {
        _860 = _254.uUnit;
    }
    else
    {
        _860 = _254.iResolution[1u];
    }
    return _860;
}

static inline __attribute__((always_inline))
float3 pathFrame(texture2d<float> path, sampler pathSmplr, constant FlairUniforms& _254)
{
    float4 meta = path.read(uint2(int2(0, 1)), 0);
    if (meta.w < 0.5)
    {
        return float3(0.0, 0.0, 1.0);
    }
    float4 b = path.read(uint2(int2(1)), 0);
    float margin = path.read(uint2(int2(2, 1)), 0).x * fast::min(_254.iResolution[0u], _254.iResolution[1u]);
    float2 size = b.zw - b.xy;
    float2 s = (float2(_254.iResolution[0], _254.iResolution[1]) - float2(2.0 * margin)) / fast::max(size, float2(9.9999999747524270787835121154785e-07));
    float _287;
    if (size.x < 9.9999999747524270787835121154785e-07)
    {
        _287 = s.y;
    }
    else
    {
        float _296;
        if (size.y < 9.9999999747524270787835121154785e-07)
        {
            _296 = s.x;
        }
        else
        {
            float _306;
            if (meta.w < 1.5)
            {
                _306 = fast::min(s.x, s.y);
            }
            else
            {
                _306 = fast::max(s.x, s.y);
            }
            _296 = _306;
        }
        _287 = _296;
    }
    float k = _287;
    return float3((float2(_254.iResolution[0], _254.iResolution[1]) * 0.5) - ((b.xy + (size * 0.5)) * k), k);
}

static inline __attribute__((always_inline))
float pathLength(texture2d<float> path, sampler pathSmplr, constant FlairUniforms& _254)
{
    return path.read(uint2(int2(0, 1)), 0).y * pathFrame(path, pathSmplr, _254).z;
}

static inline __attribute__((always_inline))
float4 pathAt(texture2d<float> path, sampler pathSmplr, thread const float& along, constant FlairUniforms& _254)
{
    float4 meta = path.read(uint2(int2(0, 1)), 0);
    int n = int(meta.x);
    if (n < 2)
    {
        return float4(0.0, 0.0, 1.0, 0.0);
    }
    float3 f = pathFrame(path, pathSmplr, _254);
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
    float2 _790;
    if (b.w < 0.5)
    {
        _790 = a.xy;
    }
    else
    {
        _790 = mix(a.xy, b.xy, float2(fast::clamp((s - a.z) / fast::max(b.z - a.z, 9.999999717180685365747194737196e-10), 0.0, 1.0)));
    }
    float2 q = _790;
    float2 t = b.xy - a.xy;
    float2 _825;
    if (dot(t, t) > 0.0)
    {
        _825 = fast::normalize(t);
    }
    else
    {
        _825 = float2(1.0, 0.0);
    }
    t = _825;
    float2 at = (q * f.z) + f.xy;
    return float4(at.x, _254.iResolution[1u] - at.y, t.x, -t.y);
}

static inline __attribute__((always_inline))
float4 pathBox(constant FlairUniforms& _254, texture2d<float> uPath, sampler uPathSmplr)
{
    float3 f = pathFrame(uPath, uPathSmplr, _254);
    float4 b = uPath.read(uint2(int2(1)), 0);
    float2 lo = (b.xy * f.z) + f.xy;
    float2 hi = (b.zw * f.z) + f.xy;
    float unit = melodyUnit(_254);
    float2 a = (float2(lo.x, _254.iResolution[1u] - hi.y) - (float2(_254.iResolution[0], _254.iResolution[1]) * 0.5)) / float2(unit);
    float2 c = (float2(hi.x, _254.iResolution[1u] - lo.y) - (float2(_254.iResolution[0], _254.iResolution[1]) * 0.5)) / float2(unit);
    return float4(a, c);
}

static inline __attribute__((always_inline))
float2 pathUnits(thread const float3& f, thread const float2& p, constant FlairUniforms& _254)
{
    return (float2(p.x, _254.iResolution[1u] - p.y) - f.xy) / float2(f.z);
}

static inline __attribute__((always_inline))
int pathHits(texture2d<float> path, sampler pathSmplr, thread const float2& p, thread const float& radius, thread const float& gap, thread const float& from, thread const float& to, thread spvUnsafeArray<float4, 4>& hits, constant FlairUniforms& _254)
{
    for (int j = 0; j < 4; j++)
    {
        hits[j] = float4(100000002004087734272.0, 0.0, 1.0, 0.0);
    }
    float4 meta = path.read(uint2(int2(0, 1)), 0);
    float3 f = pathFrame(path, pathSmplr, _254);
    float3 param = f;
    float2 param_1 = p;
    float2 q = pathUnits(param, param_1, _254);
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
        int _474 = c * 16;
        for (int i = _474; i < last; i++)
        {
            float4 a = path.read(uint2(int2(i, 0)), 0);
            float4 b = path.read(uint2(int2(i + 1, 0)), 0);
            bool _498 = b.w < 0.5;
            bool _506;
            if (!_498)
            {
                _506 = b.z < lo;
            }
            else
            {
                _506 = _498;
            }
            bool _514;
            if (!_506)
            {
                _514 = a.z > hi;
            }
            else
            {
                _514 = _506;
            }
            if (_514)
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
                bool _638 = j_1 < count;
                bool _650;
                if (_638)
                {
                    _650 = abs(hits[j_1].y - hit.y) < gap;
                }
                else
                {
                    _650 = _638;
                }
                if (_650)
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
float3 ribGlowA(thread const float& d, thread const float& u, constant FlairUniforms& _254, thread float& gRibReach, thread float& gWBase, thread float& gPx)
{
    if (d >= gRibReach)
    {
        return float3(0.0);
    }
    float fade = smoothstep(1.0, 0.100000001490116119384765625, u);
    float width = gWBase * (0.3499999940395355224609375 + (0.949999988079071044921875 * (1.0 - u)));
    float core = exp(-powr(d / fast::max(width * 0.3400000035762786865234375, gPx), 2.0)) * fade;
    float halo = ((exp((-d) / (width * 2.5)) * 0.579999983310699462890625) * fade) * _254.uGlow;
    float3 tint = mix(_254.uColorA, float3(1.0, 0.9700000286102294921875, 0.86000001430511474609375), float3(core * 0.64999997615814208984375));
    return (tint * fast::clamp((core * 0.85000002384185791015625) + halo, 0.0, 1.0)) * smoothstep(gRibReach, gRibReach * 0.449999988079071044921875, d);
}

static inline __attribute__((always_inline))
float3 ribGlowB(thread const float& d, thread const float& u, constant FlairUniforms& _254, thread float& gRibReach, thread float& gWBase, thread float& gPx)
{
    if (d >= gRibReach)
    {
        return float3(0.0);
    }
    float fade = smoothstep(1.0, 0.1599999964237213134765625, u) * smoothstep(0.0199999995529651641845703125, 0.180000007152557373046875, u);
    float width = (gWBase * 0.87999999523162841796875) * (0.3499999940395355224609375 + (0.75 * (1.0 - u)));
    float core = exp(-powr(d / fast::max(width * 0.37999999523162841796875, gPx), 2.0)) * fade;
    float halo = ((exp((-d) / (width * 2.7999999523162841796875)) * 0.560000002384185791015625) * fade) * _254.uGlow;
    float3 tint = mix(_254.uColorB, float3(0.980000019073486328125, 0.87999999523162841796875, 1.0), float3(core * 0.5));
    return (tint * fast::clamp((core * 0.75) + halo, 0.0, 1.0)) * smoothstep(gRibReach, gRibReach * 0.449999988079071044921875, d);
}

static inline __attribute__((always_inline))
float3 ribGlowC(thread const float& d, thread const float& u, constant FlairUniforms& _254, thread float& gRibReach, thread float& gWBase, thread float& gPx)
{
    if (d >= gRibReach)
    {
        return float3(0.0);
    }
    float fade = smoothstep(0.959999978542327880859375, 0.14000000059604644775390625, u) * smoothstep(0.039999999105930328369140625, 0.2199999988079071044921875, u);
    float width = (gWBase * 0.64999997615814208984375) * (0.3499999940395355224609375 + (0.64999997615814208984375 * (1.0 - u)));
    float core = exp(-powr(d / fast::max(width * 0.4000000059604644775390625, gPx), 2.0)) * fade;
    float halo = ((exp((-d) / (width * 2.400000095367431640625)) * 0.4199999868869781494140625) * fade) * _254.uGlow;
    float3 tint = mix(_254.uColorC, float3(0.920000016689300537109375, 0.9900000095367431640625, 1.0), float3(core * 0.449999988079071044921875));
    return (tint * fast::clamp((core * 0.64999997615814208984375) + halo, 0.0, 1.0)) * smoothstep(gRibReach, gRibReach * 0.449999988079071044921875, d);
}

static inline __attribute__((always_inline))
void ribbonPasses(thread const float2& fc, thread const float& lo, thread const float& hi, thread const float& headAt, thread const float& phase, thread const float& pathReach, thread float3& gA, thread float3& gB, thread float3& gC, constant FlairUniforms& _254, thread float& gRibReach, thread float& gWBase, thread float& gPx, thread float& gLen, thread float& gTail, thread bool& gClosed, texture2d<float> uPath, sampler uPathSmplr)
{
    if (hi <= lo)
    {
        return;
    }
    float unit = melodyUnit(_254);
    float2 param = fc;
    float param_1 = pathReach * unit;
    float param_2 = 0.300000011920928955078125 * unit;
    float param_3 = lo;
    float param_4 = hi;
    spvUnsafeArray<float4, 4> param_5;
    int _1241 = pathHits(uPath, uPathSmplr, param, param_1, param_2, param_3, param_4, param_5, _254);
    spvUnsafeArray<float4, 4> hits = param_5;
    int count = _1241;
    float endTol = fast::max(0.001000000047497451305389404296875, gLen * 9.9999997473787516355514526367188e-06);
    float _1399;
    for (int j = 0; j < 4; j++)
    {
        if (j >= count)
        {
            break;
        }
        float u = (headAt - hits[j].y) / gTail;
        float d = hits[j].x / unit;
        float sd = d * hits[j].z;
        float env = (4.0 * u) * (1.0 - u);
        float angW = (u * 7.80000019073486328125) - (phase * 6.28318023681640625);
        float waveB = (sin(angW) * 0.06800000369548797607421875) * (0.25 + (0.75 * env));
        float waveC = (cos((angW * 0.819999992847442626953125) + 1.10000002384185791015625) * 0.05200000107288360595703125) * (0.20000000298023223876953125 + (0.800000011920928955078125 * env));
        float param_6 = d;
        float param_7 = u;
        gA = fast::max(gA, ribGlowA(param_6, param_7, _254, gRibReach, gWBase, gPx));
        float dB = abs(sd - waveB);
        float dC = abs((sd + waveC) + 0.014999999664723873138427734375);
        bool _1343 = !gClosed;
        bool _1362;
        if (_1343)
        {
            bool _1350 = hits[j].y <= endTol;
            bool _1361;
            if (!_1350)
            {
                _1361 = hits[j].y >= (gLen - endTol);
            }
            else
            {
                _1361 = _1350;
            }
            _1362 = _1361;
        }
        else
        {
            _1362 = _1343;
        }
        if (_1362)
        {
            float param_8 = (hits[j].y <= endTol) ? 0.0 : gLen;
            float4 ep = pathAt(uPath, uPathSmplr, param_8, _254);
            float2 rel = (fc - ep.xy) / float2(unit);
            float2 t = ep.zw;
            float2 n = float2(t.y, -t.x);
            if (hits[j].y <= endTol)
            {
                _1399 = -dot(rel, t);
            }
            else
            {
                _1399 = dot(rel, t);
            }
            float past = fast::max(0.0, _1399);
            float perp = dot(rel, n);
            dB = length(float2(past, perp - waveB));
            dC = length(float2(past, (perp + waveC) + 0.014999999664723873138427734375));
        }
        float param_9 = dB;
        float param_10 = u;
        gB = fast::max(gB, ribGlowB(param_9, param_10, _254, gRibReach, gWBase, gPx));
        float param_11 = dC;
        float param_12 = u;
        gC = fast::max(gC, ribGlowC(param_11, param_12, _254, gRibReach, gWBase, gPx));
    }
}

static inline __attribute__((always_inline))
float2 sdSegH(thread const float2& p, thread const float2& a, thread const float2& b)
{
    float2 pa = p - a;
    float2 ba = b - a;
    float h = fast::clamp(dot(pa, ba) / fast::max(dot(ba, ba), 9.9999999747524270787835121154785e-07), 0.0, 1.0);
    return float2(length(pa - (ba * h)), h);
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
float3 melodyPoint(thread const float& back, thread const float& phase, thread const float& aspect, constant FlairUniforms& _254, thread float& gLen, thread float& gHead, thread float& gTail, thread bool& gClosed, texture2d<float> uPath, sampler uPathSmplr)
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
    return float3((pathAt(uPath, uPathSmplr, param_3, _254).xy - (float2(_254.iResolution[0], _254.iResolution[1]) * 0.5)) / float2(melodyUnit(_254)), on);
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
float sdSeg(thread const float2& p, thread const float2& a, thread const float2& b)
{
    float2 pa = p - a;
    float2 ba = b - a;
    float h = fast::clamp(dot(pa, ba) / fast::max(dot(ba, ba), 9.9999999747524270787835121154785e-07), 0.0, 1.0);
    return length(pa - (ba * h));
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
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _254, thread float& gRibReach, thread float& gWBase, thread float& gPx, thread float& gLen, thread float& gHead, thread float& gTail, thread bool& gClosed, texture2d<float> uPath, sampler uPathSmplr)
{
    float unit = melodyUnit(_254);
    float2 p = (fragCoord - (float2(_254.iResolution[0], _254.iResolution[1]) * 0.5)) / float2(unit);
    float aspect = _254.iResolution[0u] / _254.iResolution[1u];
    float px = 1.0 / unit;
    float rx = fast::min(aspect * 0.37000000476837158203125, 0.60000002384185791015625);
    float _1860;
    if (_254.uAnimate != 0u)
    {
        _1860 = fract((_254.iTime * _254.uSpeed) / 8.0);
    }
    else
    {
        _1860 = _254.uProgress;
    }
    float phase = _1860;
    float ribReach = 0.100000001490116119384765625 + (0.07999999821186065673828125 * _254.uThickness);
    float pathReach = ribReach + 0.070000000298023223876953125;
    float headSz = 0.05200000107288360595703125 * _254.uThickness;
    float headReach = fast::max(0.2800000011920928955078125, headSz * 4.5);
    float maxNoteSz = 0.0185000002384185791015625 * (0.699999988079071044921875 + (0.300000011920928955078125 * _254.uThickness));
    float _1914;
    if (_254.uNotes > 0.00999999977648258209228515625)
    {
        _1914 = 0.0900000035762786865234375 + (9.19999980926513671875 * maxNoteSz);
    }
    else
    {
        _1914 = 0.20999999344348907470703125;
    }
    float padX = fast::max(fast::max(pathReach, headReach), _1914);
    float _1932;
    if (_254.uNotes > 0.00999999977648258209228515625)
    {
        _1932 = 0.1599999964237213134765625 + (10.30000019073486328125 * maxNoteSz);
    }
    else
    {
        _1932 = 0.23000000417232513427734375;
    }
    float padYUp = fast::max(fast::max(pathReach, headReach), _1932);
    float _1950;
    if (_254.uNotes > 0.00999999977648258209228515625)
    {
        _1950 = 0.10999999940395355224609375 + (8.1000003814697265625 * maxNoteSz);
    }
    else
    {
        _1950 = 0.189999997615814208984375;
    }
    float padYDown = fast::max(fast::max(pathReach, headReach), _1950);
    gLen = pathLength(uPath, uPathSmplr, _254);
    gClosed = false;
    gHead = 0.0;
    gTail = 0.0;
    float4 box = float4(((-rx) - 0.07999999821186065673828125) - padX, (-0.310000002384185791015625) - padYDown, (rx + 0.07999999821186065673828125) + padX, 0.310000002384185791015625 + padYUp);
    if (gLen > 0.0)
    {
        float param = 0.0;
        float param_1 = gLen;
        gClosed = length(pathAt(uPath, uPathSmplr, param, _254).xy - pathAt(uPath, uPathSmplr, param_1, _254).xy) < 2.0;
        gTail = fast::clamp(_254.uLength, 0.100000001490116119384765625, 1.0) * gLen;
        float _2000;
        if (gClosed)
        {
            _2000 = phase * gLen;
        }
        else
        {
            _2000 = phase * (gLen + gTail);
        }
        gHead = _2000;
        box = pathBox(_254, uPath, uPathSmplr) + float4(-padX, -padYDown, padX, padYUp);
    }
    float3 glowRgb = float3(0.0);
    bool _2027 = p.x >= box.x;
    bool _2035;
    if (_2027)
    {
        _2035 = p.y >= box.y;
    }
    else
    {
        _2035 = _2027;
    }
    bool _2043;
    if (_2035)
    {
        _2043 = p.x <= box.z;
    }
    else
    {
        _2043 = _2035;
    }
    bool _2051;
    if (_2043)
    {
        _2051 = p.y <= box.w;
    }
    else
    {
        _2051 = _2043;
    }
    if (_2051)
    {
        float arcLen = 0.7799999713897705078125;
        float wBase = 0.011500000022351741790771484375 * _254.uThickness;
        gWBase = wBase;
        gPx = px;
        gRibReach = ribReach;
        float3 gA = float3(0.0);
        float3 gB = float3(0.0);
        float3 gC = float3(0.0);
        if (gLen > 0.0)
        {
            float lo = gHead - gTail;
            float2 param_2 = fragCoord;
            float param_3 = fast::max(lo, 0.0);
            float param_4 = fast::min(gHead, gLen);
            float param_5 = gHead;
            float param_6 = phase;
            float param_7 = pathReach;
            float3 param_8 = gA;
            float3 param_9 = gB;
            float3 param_10 = gC;
            ribbonPasses(param_2, param_3, param_4, param_5, param_6, param_7, param_8, param_9, param_10, _254, gRibReach, gWBase, gPx, gLen, gTail, gClosed, uPath, uPathSmplr);
            gA = param_8;
            gB = param_9;
            gC = param_10;
            if (gClosed && (lo < 0.0))
            {
                float2 param_11 = fragCoord;
                float param_12 = gLen + lo;
                float param_13 = gLen;
                float param_14 = gHead + gLen;
                float param_15 = phase;
                float param_16 = pathReach;
                float3 param_17 = gA;
                float3 param_18 = gB;
                float3 param_19 = gC;
                ribbonPasses(param_11, param_12, param_13, param_14, param_15, param_16, param_17, param_18, param_19, _254, gRibReach, gWBase, gPx, gLen, gTail, gClosed, uPath, uPathSmplr);
                gA = param_17;
                gB = param_18;
                gC = param_19;
            }
        }
        else
        {
            bool _2139 = abs(p.x) <= ((rx + 0.07999999821186065673828125) + pathReach);
            bool _2148;
            if (_2139)
            {
                _2148 = abs(p.y) <= (0.310000002384185791015625 + pathReach);
            }
            else
            {
                _2148 = _2139;
            }
            if (_2148)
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
                    float2 bMin = fast::min(prevA, curA) - float2(pathReach);
                    float2 bMax = fast::max(prevA, curA) + float2(pathReach);
                    bool _2371 = p.x >= bMin.x;
                    bool _2379;
                    if (_2371)
                    {
                        _2379 = p.x <= bMax.x;
                    }
                    else
                    {
                        _2379 = _2371;
                    }
                    bool _2387;
                    if (_2379)
                    {
                        _2387 = p.y >= bMin.y;
                    }
                    else
                    {
                        _2387 = _2379;
                    }
                    bool _2395;
                    if (_2387)
                    {
                        _2395 = p.y <= bMax.y;
                    }
                    else
                    {
                        _2395 = _2387;
                    }
                    if (_2395)
                    {
                        float u0 = float(i - 1) / 12.0;
                        float2 param_20 = p;
                        float2 param_21 = prevA;
                        float2 param_22 = curA;
                        float2 hA = sdSegH(param_20, param_21, param_22);
                        float dA = hA.x;
                        float param_23 = dA;
                        float param_24 = u0 + (hA.y / 12.0);
                        gA = fast::max(gA, ribGlowA(param_23, param_24, _254, gRibReach, gWBase, gPx));
                        if (dA < pathReach)
                        {
                            float2 param_25 = p;
                            float2 param_26 = prevB;
                            float2 param_27 = curB;
                            float2 hB = sdSegH(param_25, param_26, param_27);
                            float param_28 = hB.x;
                            float param_29 = u0 + (hB.y / 12.0);
                            gB = fast::max(gB, ribGlowB(param_28, param_29, _254, gRibReach, gWBase, gPx));
                            float2 param_30 = p;
                            float2 param_31 = prevC;
                            float2 param_32 = curC;
                            float2 hC = sdSegH(param_30, param_31, param_32);
                            float param_33 = hC.x;
                            float param_34 = u0 + (hC.y / 12.0);
                            gC = fast::max(gC, ribGlowC(param_33, param_34, _254, gRibReach, gWBase, gPx));
                        }
                    }
                    prevA = curA;
                    prevB = curB;
                    prevC = curC;
                }
            }
        }
        glowRgb += ((gA + gB) + gC);
        float param_35 = 0.0;
        float param_36 = phase;
        float param_37 = aspect;
        float3 head = melodyPoint(param_35, param_36, param_37, _254, gLen, gHead, gTail, gClosed, uPath, uPathSmplr);
        float2 dHead = p - head.xy;
        bool _2496 = head.z > 0.5;
        bool _2504;
        if (_2496)
        {
            _2504 = abs(dHead.x) < headReach;
        }
        else
        {
            _2504 = _2496;
        }
        bool _2512;
        if (_2504)
        {
            _2512 = abs(dHead.y) < headReach;
        }
        else
        {
            _2512 = _2504;
        }
        if (_2512)
        {
            float rHead = length(dHead);
            if (rHead < headReach)
            {
                float2 param_38 = dHead;
                float param_39 = headSz;
                float headStar = sparkleStar(param_38, param_39);
                float headHalo = (exp((-rHead) * 16.0) * 0.64999997615814208984375) * _254.uGlow;
                float headWin = smoothstep(headReach, headReach * 0.550000011920928955078125, rHead);
                glowRgb += ((mix(_254.uColorA, float3(1.0, 0.980000019073486328125, 0.89999997615814208984375), float3(headStar * 0.60000002384185791015625)) * fast::clamp((headStar * 0.85000002384185791015625) + headHalo, 0.0, 1.0)) * headWin);
            }
        }
        if (_254.uNotes > 0.00999999977648258209228515625)
        {
            float _2745;
            for (int i_1 = 0; i_1 < 6; i_1++)
            {
                float fi = float(i_1);
                float life = fract((phase * 2.0) + (fi / 6.0));
                float noteAlpha = (smoothstep(0.0, 0.119999997317790985107421875, life) * (1.0 - smoothstep(0.680000007152557373046875, 1.0, life))) * _254.uNotes;
                if (noteAlpha <= 0.00999999977648258209228515625)
                {
                    continue;
                }
                float param_40 = life * 0.949999988079071044921875;
                float param_41 = phase;
                float param_42 = aspect;
                float3 from = melodyPoint(param_40, param_41, param_42, _254, gLen, gHead, gTail, gClosed, uPath, uPathSmplr);
                if (from.z < 0.5)
                {
                    continue;
                }
                float2 param_43 = float2((fi * 3.1700000762939453125) + 1.2999999523162841796875, 7.909999847412109375);
                float2 h = hash22(param_43);
                float2 origin = from.xy;
                float driftX = (((h.x - 0.5) * 0.14000000059604644775390625) * life) + (0.017999999225139617919921875 * sin((life * 9.0) + (fi * 2.099999904632568359375)));
                float driftY = ((0.039999999105930328369140625 + (0.119999997317790985107421875 * h.y)) * life) * ((h.x > 0.25) ? 1.0 : (-0.64999997615814208984375));
                float2 pos = origin + float2(driftX, driftY);
                float2 rel = p - pos;
                float sz = (0.0130000002682209014892578125 + (0.0054999999701976776123046875 * h.y)) * (0.699999988079071044921875 + (0.300000011920928955078125 * _254.uThickness));
                float reach = sz * 9.19999980926513671875;
                float2 cRel = rel - float2(0.0, sz * 1.10000002384185791015625);
                bool _2698 = abs(cRel.x) > reach;
                bool _2707;
                if (!_2698)
                {
                    _2707 = abs(cRel.y) > reach;
                }
                else
                {
                    _2707 = _2698;
                }
                bool _2718;
                if (!_2707)
                {
                    _2718 = dot(cRel, cRel) > (reach * reach);
                }
                else
                {
                    _2718 = _2707;
                }
                if (_2718)
                {
                    continue;
                }
                float tilt = ((h.x - 0.5) * 0.2800000011920928955078125) + (0.07999999821186065673828125 * sin((life * 7.0) + fi));
                float param_44 = tilt;
                float2 q = rot(param_44) * rel;
                if (spvSMod(i_1, 2) == 0)
                {
                    float2 param_45 = q;
                    float param_46 = sz;
                    _2745 = sdBeamedNotes(param_45, param_46);
                }
                else
                {
                    float2 param_47 = q;
                    float param_48 = sz;
                    _2745 = sdEighthNote(param_47, param_48);
                }
                float dNote = _2745;
                float fill = 1.0 - smoothstep((-px) * 1.2000000476837158203125, px * 1.39999997615814208984375, dNote);
                float noteWin = smoothstep(sz * 5.5, sz * 2.75, fast::max(dNote, 0.0));
                float aura = ((exp((-fast::max(dNote, 0.0)) / (sz * 1.39999997615814208984375)) * 0.449999988079071044921875) * _254.uGlow) * noteWin;
                float3 nCol = mix(_254.uColorA, _254.uColorB, float3(smoothstep(0.25, 0.89999997615814208984375, h.x) * 0.449999988079071044921875));
                float3 litNote = mix(nCol, float3(1.0, 0.9700000286102294921875, 0.85000002384185791015625), float3(fill * 0.5));
                glowRgb += (litNote * fast::clamp(((fill * 0.949999988079071044921875) + (aura * 0.550000011920928955078125)) * noteAlpha, 0.0, 1.0));
            }
        }
        if (_254.uSparkles > 0.00999999977648258209228515625)
        {
            for (int i_2 = 0; i_2 < 8; i_2++)
            {
                float fi_1 = float(i_2);
                float life_1 = fract((phase * 3.0) + (fi_1 / 8.0));
                float twinkle = 0.449999988079071044921875 + (0.550000011920928955078125 * sin((phase * 25.1326999664306640625) + (fi_1 * 4.30000019073486328125)));
                float fade = ((smoothstep(0.0, 0.100000001490116119384765625, life_1) * (1.0 - smoothstep(0.550000011920928955078125, 1.0, life_1))) * twinkle) * _254.uSparkles;
                if (fade <= 0.0199999995529651641845703125)
                {
                    continue;
                }
                float param_49 = life_1;
                float param_50 = phase;
                float param_51 = aspect;
                float3 from_1 = melodyPoint(param_49, param_50, param_51, _254, gLen, gHead, gTail, gClosed, uPath, uPathSmplr);
                if (from_1.z < 0.5)
                {
                    continue;
                }
                float2 param_52 = float2((fi_1 * 5.71000003814697265625) + 2.099999904632568359375, 13.3999996185302734375);
                float2 h_1 = hash22(param_52);
                float2 origin_1 = from_1.xy;
                float2 spread = ((h_1 - float2(0.5)) * float2(0.180000007152557373046875, 0.1500000059604644775390625)) * (0.3499999940395355224609375 + (0.85000002384185791015625 * life_1));
                float2 pos_1 = (origin_1 + spread) + float2(0.0, 0.039999999105930328369140625 * life_1);
                float2 rel_1 = p - pos_1;
                float2 param_53 = float2(fi_1, 4.69999980926513671875);
                float sz_1 = 0.009499999694526195526123046875 + (0.01200000010430812835693359375 * hash12(param_53));
                float reach_1 = sz_1 * 4.5;
                bool _2946 = abs(rel_1.x) > reach_1;
                bool _2955;
                if (!_2946)
                {
                    _2955 = abs(rel_1.y) > reach_1;
                }
                else
                {
                    _2955 = _2946;
                }
                if (_2955)
                {
                    continue;
                }
                float r2 = dot(rel_1, rel_1);
                if (r2 > (reach_1 * reach_1))
                {
                    continue;
                }
                float2 param_54 = rel_1;
                float param_55 = sz_1;
                float st = sparkleStar(param_54, param_55) * smoothstep(reach_1, reach_1 * 0.5, sqrt(r2));
                float3 sCol = mix(_254.uColorA, mix(_254.uColorB, _254.uColorC, float3(h_1.y)), float3(step(0.550000011920928955078125, h_1.x)));
                glowRgb += (mix(sCol, float3(1.0, 0.980000019073486328125, 0.920000016689300537109375), float3(st * 0.449999988079071044921875)) * fast::clamp((st * fade) * 0.85000002384185791015625, 0.0, 1.0));
            }
        }
    }
    float fxAlpha = fast::clamp(fast::max(glowRgb.x, fast::max(glowRgb.y, glowRgb.z)), 0.0, 1.0);
    float3 _3030;
    if (fxAlpha > 9.9999997473787516355514526367188e-05)
    {
        _3030 = fast::clamp(glowRgb / float3(fxAlpha), float3(0.0), float3(1.0));
    }
    else
    {
        _3030 = float3(0.0);
    }
    float3 fxRgb = _3030;
    float bgA = fast::clamp(_254.uBackgroundAlpha, 0.0, 1.0);
    float4 outPremul = float4((fxRgb * fxAlpha) + ((float3(_254.uBackground) * bgA) * (1.0 - fxAlpha)), fxAlpha + (bgA * (1.0 - fxAlpha)));
    float3 _3073;
    if (outPremul.w > 9.9999997473787516355514526367188e-05)
    {
        _3073 = outPremul.xyz / float3(outPremul.w);
    }
    else
    {
        _3073 = float3(_254.uBackground);
    }
    float3 outRgb = _3073;
    fragColor = float4(fast::clamp(outRgb, float3(0.0), float3(1.0)), fast::clamp(outPremul.w, 0.0, 1.0));
}

fragment flair_melody_ribbon_frag_out flair_melody_ribbon_frag(constant FlairUniforms& _254 [[buffer(0)]], texture2d<float> uPath [[texture(1)]], sampler uPathSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_melody_ribbon_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float gRibReach;
    float gWBase;
    float gPx;
    float gLen;
    float gHead;
    float gTail;
    bool gClosed;
    float _3109;
    if (_254.flair_flipY > 0.5)
    {
        _3109 = _254.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _3109 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _3109);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _254, gRibReach, gWBase, gPx, gLen, gHead, gTail, gClosed, uPath, uPathSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

