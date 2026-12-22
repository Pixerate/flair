// flair-metal-hash: 740eccff
#pragma clang diagnostic ignored "-Wunused-variable"
#pragma clang diagnostic ignored "-Wunused-const-variable"
#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Implementation of the GLSL mod() function, which is slightly different than Metal fmod()
template<typename Tx, typename Ty>
inline Tx mod(Tx x, Ty y)
{
    return x - y * floor(x / y);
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
    packed_float3 uColorB;
    float uDensity;
    float uWind;
    float uSpeed;
    float uSize;
    int uLayers;
};

struct flair_sakura_drift_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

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
float sakuraPetalSd(thread const float2& p, thread const float& r)
{
    float2 q = float2(abs(p.x), p.y);
    float w = r * (0.62000000476837158203125 - (0.1599999964237213134765625 * fast::clamp((-q.y) / fast::max(r, 9.9999997473787516355514526367188e-05), -1.0, 1.0)));
    float2 s = q / float2(fast::max(w, 9.9999997473787516355514526367188e-05), fast::max(r, 9.9999997473787516355514526367188e-05));
    float body = length(s * float2(1.0, 0.920000016689300537109375 + (0.119999997317790985107421875 * s.y))) - 1.0;
    float notch = length(float2(q.x, q.y - (r * 0.980000019073486328125))) - (r * 0.2800000011920928955078125);
    return fast::max((body * r) * 0.7200000286102294921875, -notch);
}

static inline __attribute__((always_inline))
float4 over(thread const float4& acc, thread const float3& c, thread const float& a)
{
    float aa = fast::clamp(a, 0.0, 1.0);
    return float4((acc.xyz * (1.0 - aa)) + (c * aa), (acc.w * (1.0 - aa)) + aa);
}

static inline __attribute__((always_inline))
float4 unpremultiply(thread const float4& acc)
{
    return float4(fast::clamp(acc.xyz / float3(fast::max(acc.w, 9.9999997473787516355514526367188e-05)), float3(0.0), float3(1.0)), fast::clamp(acc.w, 0.0, 1.0));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _227)
{
    float2 p = fragCoord / float2(_227.iResolution[1u]);
    float px = 1.0 / _227.iResolution[1u];
    float4 acc = float4(0.0);
    float _333;
    float _348;
    for (int i = 0; i < 5; i++)
    {
        if (i >= _227.uLayers)
        {
            break;
        }
        float fi = float(i);
        float depth = (fi + 1.0) / float(max(_227.uLayers, 1));
        float scale = mix(11.0, 4.400000095367431640625, depth);
        float phaseT = _227.iTime / 8.0;
        float w = phaseT * 6.283185482025146484375;
        float cellsX = floor(((_227.uWind / 0.550000011920928955078125) * mix(10.0, 6.0, depth)) + 0.5);
        float cellsY = -floor((_227.uSpeed * mix(9.0, 6.0, depth)) + 0.5);
        float2 q = ((p * scale) - (float2(cellsX, cellsY) * phaseT)) + float2(fi * 13.69999980926513671875);
        float2 rawId = floor(q);
        if (abs(cellsX) >= 1.0)
        {
            _333 = mod(rawId.x, abs(cellsX));
        }
        else
        {
            _333 = rawId.x;
        }
        if (abs(cellsY) >= 1.0)
        {
            _348 = mod(rawId.y, abs(cellsY));
        }
        else
        {
            _348 = rawId.y;
        }
        float2 id = float2(_333, _348);
        float2 param = id + float2(fi * 7.30000019073486328125);
        float2 h = hash22(param);
        float2 param_1 = (id + float2(4.099999904632568359375)) + float2(fi * 2.900000095367431640625);
        if (hash12(param_1) > _227.uDensity)
        {
            continue;
        }
        float phase = (w * (1.0 + floor(h.x * 2.0))) + (h.y * 6.283185482025146484375);
        float2 centre = ((h - float2(0.5)) * 0.2599999904632568359375) + float2(sin(phase) * 0.14000000059604644775390625, cos(phase * 1.0) * 0.0500000007450580596923828125);
        float2 dp = (fract(q) - float2(0.5)) - centre;
        float ang = phase + (h.x * 6.283185482025146484375);
        float ca = cos(ang);
        float sa = sin(ang);
        float2 rp = float2x2(float2(ca, -sa), float2(sa, ca)) * dp;
        float flutter = 0.4199999868869781494140625 + (0.579999983310699462890625 * abs(cos((phase * 1.0) + (h.y * 4.19999980926513671875))));
        rp.x /= fast::max(flutter, 0.2800000011920928955078125);
        float2 param_2 = id + float2(11.3999996185302734375);
        float r = (0.115000002086162567138671875 * _227.uSize) * (0.680000007152557373046875 + (0.550000011920928955078125 * hash12(param_2)));
        float2 param_3 = rp;
        float param_4 = r;
        float sd = sakuraPetalSd(param_3, param_4);
        float aa = fast::max((px * scale) * 1.25, r * mix(0.2800000011920928955078125, 0.0900000035762786865234375, depth));
        float mask = 1.0 - smoothstep((-aa) * 0.4000000059604644775390625, aa, sd);
        if (mask <= 0.00200000009499490261077880859375)
        {
            continue;
        }
        float grad = fast::clamp(0.5 - (rp.y / fast::max(r * 1.89999997615814208984375, 9.9999997473787516355514526367188e-05)), 0.0, 1.0);
        float3 col = mix(_227.uColorA, float3(_227.uColorB), float3(grad));
        float alpha = mask * mix(0.4199999868869781494140625, 0.87999999523162841796875, depth);
        float4 param_5 = acc;
        float3 param_6 = col;
        float param_7 = alpha;
        acc = over(param_5, param_6, param_7);
    }
    float4 param_8 = acc;
    fragColor = unpremultiply(param_8);
}

fragment flair_sakura_drift_frag_out flair_sakura_drift_frag(constant FlairUniforms& _227 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_sakura_drift_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _568;
    if (_227.flair_flipY > 0.5)
    {
        _568 = _227.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _568 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _568);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _227);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

