// flair-metal-hash: ec44d983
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
    float3 uBase;
    float3 uPulse;
    packed_float3 uAlert;
    float uAlertMix;
    float uThickness;
    float uGlow;
    int uPulses;
    float uSpeed;
    int uNodes;
};

struct flair_critical_path_pulse_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float3 pathFrame(texture2d<float> path, sampler pathSmplr, constant FlairUniforms& _167)
{
    float4 meta = path.read(uint2(int2(0, 1)), 0);
    if (meta.w < 0.5)
    {
        return float3(0.0, 0.0, 1.0);
    }
    float4 b = path.read(uint2(int2(1)), 0);
    float margin = path.read(uint2(int2(2, 1)), 0).x * fast::min(_167.iResolution[0u], _167.iResolution[1u]);
    float2 size = b.zw - b.xy;
    float2 s = (float2(_167.iResolution[0], _167.iResolution[1]) - float2(2.0 * margin)) / fast::max(size, float2(9.9999999747524270787835121154785e-07));
    float _201;
    if (size.x < 9.9999999747524270787835121154785e-07)
    {
        _201 = s.y;
    }
    else
    {
        float _210;
        if (size.y < 9.9999999747524270787835121154785e-07)
        {
            _210 = s.x;
        }
        else
        {
            float _220;
            if (meta.w < 1.5)
            {
                _220 = fast::min(s.x, s.y);
            }
            else
            {
                _220 = fast::max(s.x, s.y);
            }
            _210 = _220;
        }
        _201 = _210;
    }
    float k = _201;
    return float3((float2(_167.iResolution[0], _167.iResolution[1]) * 0.5) - ((b.xy + (size * 0.5)) * k), k);
}

static inline __attribute__((always_inline))
float pathLength(texture2d<float> path, sampler pathSmplr, constant FlairUniforms& _167)
{
    return path.read(uint2(int2(0, 1)), 0).y * pathFrame(path, pathSmplr, _167).z;
}

static inline __attribute__((always_inline))
float2 pathUnits(thread const float3& f, thread const float2& p, constant FlairUniforms& _167)
{
    return (float2(p.x, _167.iResolution[1u] - p.y) - f.xy) / float2(f.z);
}

static inline __attribute__((always_inline))
float4 pathNearest(texture2d<float> path, sampler pathSmplr, thread const float2& p, thread const float& from, thread const float& to, constant FlairUniforms& _167)
{
    float4 meta = path.read(uint2(int2(0, 1)), 0);
    float3 f = pathFrame(path, pathSmplr, _167);
    float3 param = f;
    float2 param_1 = p;
    float2 q = pathUnits(param, param_1, _167);
    float lo = from / f.z;
    float hi = to / f.z;
    int n = int(meta.x);
    int chunks = int(meta.z);
    float best = 100000002004087734272.0;
    float4 found = float4(100000002004087734272.0, 0.0, 1.0, 0.0);
    for (int c = 0; c < 64; c++)
    {
        if (c >= chunks)
        {
            break;
        }
        float4 bb = path.read(uint2(int2(3 + c, 1)), 0);
        float2 out_ = fast::max(fast::max(bb.xy - q, q - bb.zw), float2(0.0));
        if (dot(out_, out_) >= best)
        {
            continue;
        }
        int last = min(((c * 16) + 16), (n - 1));
        int _370 = c * 16;
        for (int i = _370; i < last; i++)
        {
            float4 a = path.read(uint2(int2(i, 0)), 0);
            float4 b = path.read(uint2(int2(i + 1, 0)), 0);
            bool _394 = b.w < 0.5;
            bool _402;
            if (!_394)
            {
                _402 = b.z < lo;
            }
            else
            {
                _402 = _394;
            }
            bool _410;
            if (!_402)
            {
                _410 = a.z > hi;
            }
            else
            {
                _410 = _402;
            }
            if (_410)
            {
                continue;
            }
            float span = fast::max(b.z - a.z, 9.999999717180685365747194737196e-10);
            float2 a2 = mix(a.xy, b.xy, float2(fast::clamp((lo - a.z) / span, 0.0, 1.0)));
            float2 b2 = mix(a.xy, b.xy, float2(fast::clamp((hi - a.z) / span, 0.0, 1.0)));
            float2 ab = b2 - a2;
            float2 aq = q - a2;
            float h = fast::clamp(dot(aq, ab) / fast::max(dot(ab, ab), 9.9999999600419720025001879548654e-13), 0.0, 1.0);
            float2 e = aq - (ab * h);
            float dd = dot(e, e);
            if (dd < best)
            {
                best = dd;
                found = float4(sqrt(dd) * f.z, mix(fast::max(a.z, lo), fast::min(b.z, hi), h) * f.z, (((ab.x * aq.y) - (ab.y * aq.x)) < 0.0) ? (-1.0) : 1.0, 1.0);
            }
        }
    }
    return found;
}

static inline __attribute__((always_inline))
float4 pathNearest(texture2d<float> path, sampler pathSmplr, thread const float2& p, constant FlairUniforms& _167)
{
    float2 param = p;
    float param_1 = 0.0;
    float param_2 = 100000002004087734272.0;
    return pathNearest(path, pathSmplr, param, param_1, param_2, _167);
}

static inline __attribute__((always_inline))
float2 cpmDefaultPt(thread const float& t, thread const float& aspect)
{
    float x = mix((-0.37999999523162841796875) * aspect, 0.37999999523162841796875 * aspect, t);
    float s1 = smoothstep(0.07999999821186065673828125, 0.36000001430511474609375, t);
    float s2 = smoothstep(0.4199999868869781494140625, 0.7200000286102294921875, t);
    float s3 = smoothstep(0.7599999904632568359375, 0.939999997615814208984375, t);
    float y = ((0.0 + (0.14000000059604644775390625 * s1)) - (0.2800000011920928955078125 * s2)) + (0.14000000059604644775390625 * s3);
    return float2(x, y);
}

static inline __attribute__((always_inline))
float2 cpmNearestIn(thread const float2& p, thread const float& aspect, thread const float& a, thread const float& b)
{
    float2 best = float2(1000000.0, a);
    float param = a;
    float param_1 = aspect;
    float2 prev = cpmDefaultPt(param, param_1);
    for (int i = 1; i <= 14; i++)
    {
        float param_2 = mix(a, b, float(i) / 14.0);
        float param_3 = aspect;
        float2 cur = cpmDefaultPt(param_2, param_3);
        float2 ab = cur - prev;
        float h = fast::clamp(dot(p - prev, ab) / fast::max(dot(ab, ab), 9.9999999392252902907785028219223e-09), 0.0, 1.0);
        float d = length(p - (prev + (ab * h)));
        if (d < best.x)
        {
            best = float2(d, mix(a, b, (float(i - 1) + h) / 14.0));
        }
        prev = cur;
    }
    return best;
}

static inline __attribute__((always_inline))
float2 cpmDefaultNearest(thread const float2& p, thread const float& aspect)
{
    float2 param = p;
    float param_1 = aspect;
    float param_2 = 0.0;
    float param_3 = 1.0;
    float t = cpmNearestIn(param, param_1, param_2, param_3).y;
    float2 param_4 = p;
    float param_5 = aspect;
    float param_6 = fast::max(t - 0.07999999821186065673828125, 0.0);
    float param_7 = fast::min(t + 0.07999999821186065673828125, 1.0);
    return cpmNearestIn(param_4, param_5, param_6, param_7);
}

static inline __attribute__((always_inline))
float4 over(thread const float4& acc, thread const float3& c, thread const float& a)
{
    float aa = fast::clamp(a, 0.0, 1.0);
    return float4((acc.xyz * (1.0 - aa)) + (c * aa), (acc.w * (1.0 - aa)) + aa);
}

static inline __attribute__((always_inline))
float4 pathAt(texture2d<float> path, sampler pathSmplr, thread const float& along, constant FlairUniforms& _167)
{
    float4 meta = path.read(uint2(int2(0, 1)), 0);
    int n = int(meta.x);
    if (n < 2)
    {
        return float4(0.0, 0.0, 1.0, 0.0);
    }
    float3 f = pathFrame(path, pathSmplr, _167);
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
    float2 _612;
    if (b.w < 0.5)
    {
        _612 = a.xy;
    }
    else
    {
        _612 = mix(a.xy, b.xy, float2(fast::clamp((s - a.z) / fast::max(b.z - a.z, 9.999999717180685365747194737196e-10), 0.0, 1.0)));
    }
    float2 q = _612;
    float2 t = b.xy - a.xy;
    float2 _647;
    if (dot(t, t) > 0.0)
    {
        _647 = fast::normalize(t);
    }
    else
    {
        _647 = float2(1.0, 0.0);
    }
    t = _647;
    float2 at = (q * f.z) + f.xy;
    return float4(at.x, _167.iResolution[1u] - at.y, t.x, -t.y);
}

static inline __attribute__((always_inline))
float4 unpremultiply(thread const float4& acc)
{
    return float4(fast::clamp(acc.xyz / float3(fast::max(acc.w, 9.9999997473787516355514526367188e-05)), float3(0.0), float3(1.0)), fast::clamp(acc.w, 0.0, 1.0));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _167, texture2d<float> uPath, sampler uPathSmplr)
{
    float px = 1.0 / fast::max(_167.iResolution[1u], 1.0);
    float aspect = _167.iResolution[0u] * px;
    float2 p = (fragCoord - (float2(_167.iResolution[0], _167.iResolution[1]) * 0.5)) * px;
    bool onPath = pathLength(uPath, uPathSmplr, _167) > 0.0;
    float _849;
    if (onPath)
    {
        _849 = pathLength(uPath, uPathSmplr, _167);
    }
    else
    {
        _849 = 1.0;
    }
    float totalLen = _849;
    float4 _857;
    if (onPath)
    {
        float2 param = fragCoord;
        _857 = pathNearest(uPath, uPathSmplr, param, _167);
    }
    else
    {
        _857 = float4(0.0);
    }
    float4 near = _857;
    float2 _868;
    if (onPath)
    {
        _868 = float2(0.0);
    }
    else
    {
        float2 param_1 = p;
        float param_2 = aspect;
        _868 = cpmDefaultNearest(param_1, param_2);
    }
    float2 fallback = _868;
    float _881;
    if (onPath)
    {
        _881 = near.x * px;
    }
    else
    {
        _881 = fallback.x;
    }
    float d = _881;
    float _894;
    if (onPath)
    {
        _894 = fast::clamp(near.y / fast::max(totalLen, 9.9999997473787516355514526367188e-05), 0.0, 1.0);
    }
    else
    {
        _894 = fallback.y;
    }
    float s = _894;
    float w = fast::max(_167.uThickness, px);
    float lineCore = fast::clamp(1.0 - ((d - (0.5 * w)) / fast::max(px * 1.10000002384185791015625, 9.9999997473787516355514526367188e-05)), 0.0, 1.0);
    float lineGlow = exp((-d) / fast::max((w * 2.400000095367431640625) + 0.01200000010430812835693359375, px));
    int nPulses = clamp(_167.uPulses, 1, 4);
    float tailLen = 0.23999999463558197021484375;
    float pulseStrength = 0.0;
    float pulseHead = 0.0;
    float _987;
    for (int i = 0; i < 4; i++)
    {
        if (i >= nPulses)
        {
            break;
        }
        float head = fract(((_167.iTime * 0.25) * _167.uSpeed) + (float(i) / float(nPulses)));
        float dist = fract(head - s);
        if (dist < tailLen)
        {
            _987 = powr(1.0 - (dist / tailLen), 1.5) * smoothstep(0.0, 0.017999999225139617919921875, dist);
        }
        else
        {
            _987 = 0.0;
        }
        float tail = _987;
        float ahead = fast::min(dist, 1.0 - dist);
        float tip = exp(((-ahead) * ahead) / 0.0007999999797903001308441162109375);
        pulseStrength = fast::max(pulseStrength, tail);
        pulseHead = fast::max(pulseHead, tip);
    }
    float3 pulseCol = mix(_167.uPulse, float3(_167.uAlert), float3(fast::clamp(_167.uAlertMix, 0.0, 1.0)));
    float4 acc = float4(0.0);
    float4 param_3 = acc;
    float3 param_4 = _167.uBase;
    float param_5 = lineCore * 0.4199999868869781494140625;
    acc = over(param_3, param_4, param_5);
    float4 param_6 = acc;
    float3 param_7 = pulseCol;
    float param_8 = (lineCore * pulseStrength) * 0.949999988079071044921875;
    acc = over(param_6, param_7, param_8);
    float4 param_9 = acc;
    float3 param_10 = mix(pulseCol, float3(1.0), float3(0.5));
    float param_11 = (lineCore * pulseHead) * 0.89999997615814208984375;
    acc = over(param_9, param_10, param_11);
    float4 param_12 = acc;
    float3 param_13 = pulseCol;
    float param_14 = (lineGlow * ((pulseStrength * 0.550000011920928955078125) + (pulseHead * 0.3499999940395355224609375))) * _167.uGlow;
    acc = over(param_12, param_13, param_14);
    int nNodes = clamp(_167.uNodes, 0, 5);
    float _1111;
    float2 nodePos;
    for (int k = 0; k < 5; k++)
    {
        if (k >= nNodes)
        {
            break;
        }
        if (nNodes == 1)
        {
            _1111 = 0.5;
        }
        else
        {
            _1111 = float(k) / float(nNodes - 1);
        }
        float nt = _1111;
        float sNode = mix(0.0599999986588954925537109375, 0.939999997615814208984375, nt);
        if (onPath)
        {
            float param_15 = sNode * totalLen;
            float4 np = pathAt(uPath, uPathSmplr, param_15, _167);
            nodePos = (np.xy - (float2(_167.iResolution[0], _167.iResolution[1]) * 0.5)) * px;
        }
        else
        {
            float param_16 = sNode;
            float param_17 = aspect;
            nodePos = cpmDefaultPt(param_16, param_17);
        }
        float nd = length(p - nodePos);
        float nodeR = fast::max(w * 2.099999904632568359375, 0.017999999225139617919921875);
        float ring = fast::clamp(1.0 - ((abs(nd - nodeR) - (w * 0.64999997615814208984375)) / fast::max(px * 1.10000002384185791015625, 9.9999997473787516355514526367188e-05)), 0.0, 1.0);
        float fill = fast::clamp(1.0 - ((nd - (nodeR * 0.4799999892711639404296875)) / fast::max(px * 1.10000002384185791015625, 9.9999997473787516355514526367188e-05)), 0.0, 1.0);
        float lit = 0.0;
        for (int i_1 = 0; i_1 < 4; i_1++)
        {
            if (i_1 >= nPulses)
            {
                break;
            }
            float head_1 = fract(((_167.iTime * 0.25) * _167.uSpeed) + (float(i_1) / float(nPulses)));
            float dS = abs(fract((head_1 - sNode) + 0.5) - 0.5);
            lit = fast::max(lit, exp(((-dS) * dS) / 0.00449999980628490447998046875));
        }
        float nHalo = ((exp((-nd) / fast::max(nodeR * 1.7999999523162841796875, px)) * lit) * 0.64999997615814208984375) * _167.uGlow;
        float3 nCol = mix(_167.uBase, pulseCol, float3(lit));
        float4 param_18 = acc;
        float3 param_19 = pulseCol;
        float param_20 = nHalo;
        acc = over(param_18, param_19, param_20);
        float4 param_21 = acc;
        float3 param_22 = nCol;
        float param_23 = ring * (0.550000011920928955078125 + (0.449999988079071044921875 * lit));
        acc = over(param_21, param_22, param_23);
        float4 param_24 = acc;
        float3 param_25 = mix(_167.uBase, float3(1.0), float3(lit * 0.85000002384185791015625));
        float param_26 = fill * (0.5 + (0.5 * lit));
        acc = over(param_24, param_25, param_26);
    }
    float4 param_27 = acc;
    fragColor = unpremultiply(param_27);
}

fragment flair_critical_path_pulse_frag_out flair_critical_path_pulse_frag(constant FlairUniforms& _167 [[buffer(0)]], texture2d<float> uPath [[texture(1)]], sampler uPathSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_critical_path_pulse_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1311;
    if (_167.flair_flipY > 0.5)
    {
        _1311 = _167.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1311 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1311);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _167, uPath, uPathSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

