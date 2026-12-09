// flair-metal-hash: f77aa98c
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
    int uCount;
    float uSpeed;
    float uSize;
    float uDrift;
    float uTilt;
    float uGlow;
    float uFloorGlow;
    float3 uColorA;
    float3 uColorB;
    float3 uColorC;
    packed_float3 uBackground;
    float uBackgroundAlpha;
};

struct flair_neon_square_drift_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float4 over(thread const float4& acc, thread const float3& c, thread const float& a)
{
    return float4((acc.xyz * (1.0 - a)) + (c * a), (acc.w * (1.0 - a)) + a);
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
float roundBoxSd(thread const float2& p, thread const float2& b, thread const float& r)
{
    float2 q = (abs(p) - b) + float2(r);
    return (length(fast::max(q, float2(0.0))) + fast::min(fast::max(q.x, q.y), 0.0)) - r;
}

static inline __attribute__((always_inline))
float3 pickTint(thread const float& t, constant FlairUniforms& _165)
{
    if (t < 0.4199999868869781494140625)
    {
        return mix(_165.uColorA, _165.uColorB, float3(t / 0.4199999868869781494140625));
    }
    if (t < 0.7799999713897705078125)
    {
        return mix(_165.uColorB, _165.uColorC, float3((t - 0.4199999868869781494140625) / 0.36000001430511474609375));
    }
    return mix(_165.uColorC, _165.uColorA, float3((t - 0.7799999713897705078125) / 0.2199999988079071044921875));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _165)
{
    float2 uv = fragCoord / float2(_165.iResolution[0], _165.iResolution[1]);
    float aspect = _165.iResolution[0u] / fast::max(_165.iResolution[1u], 1.0);
    float2 p = (uv - float2(0.5)) * float2(aspect, 1.0);
    float tSec = _165.iTime * _165.uSpeed;
    float px = 1.0 / _165.iResolution[1u];
    float4 acc = float4(0.0);
    bool _248 = _165.uFloorGlow > 0.001000000047497451305389404296875;
    bool _255;
    if (_248)
    {
        _255 = uv.y < 0.2800000011920928955078125;
    }
    else
    {
        _255 = _248;
    }
    if (_255)
    {
        float floorFade = smoothstep(0.2800000011920928955078125, 0.0, uv.y) * _165.uFloorGlow;
        float spread = exp(((-p.x) * p.x) * 2.5);
        float3 hazeCol = mix(_165.uColorB, _165.uColorA, float3(0.2800000011920928955078125)) * 0.4799999892711639404296875;
        float4 param = acc;
        float3 param_1 = hazeCol;
        float param_2 = fast::clamp(floorFade * (0.2800000011920928955078125 + (0.550000011920928955078125 * spread)), 0.0, 1.0);
        acc = over(param, param_1, param_2);
    }
    int total = clamp(_165.uCount, 1, 32);
    for (int i = 0; i < 32; i++)
    {
        if (i >= total)
        {
            break;
        }
        float fi = float(i);
        float2 param_3 = float2((fi * 3.1700000762939453125) + 1.10000002384185791015625, (fi * 7.429999828338623046875) + 2.2999999523162841796875);
        float2 r1 = hash22(param_3);
        float2 param_4 = float2((fi * 5.71000003814697265625) + 4.69999980926513671875, (fi * 2.13000011444091796875) + 9.1000003814697265625);
        float2 r2 = hash22(param_4);
        float r1x = r1.x;
        float depth = mix(0.25, 1.0, r1x);
        float speedMul = mix(0.3499999940395355224609375, 1.14999997615814208984375, depth);
        float2 origin = float2(((r1.y - 0.5) * aspect) * 0.89999997615814208984375, (r2.x - 0.4199999868869781494140625) * 0.839999973773956298828125);
        float2 driftVec = (float2((r2.y - 0.5) * 0.14000000059604644775390625, _165.uDrift * 0.2599999904632568359375) * tSec) * speedMul;
        float2 wobble = (float2(sin((tSec * 0.85000002384185791015625) + (fi * 1.7000000476837158203125)), cos((tSec * 0.7200000286102294921875) + (fi * 2.2999999523162841796875))) * 0.0199999995529651641845703125) * depth;
        float2 center = (origin + driftVec) + wobble;
        float wrapX = aspect * 0.560000002384185791015625;
        float wrapY = 0.560000002384185791015625;
        center.x = mod(center.x + wrapX, 2.0 * wrapX) - wrapX;
        center.y = mod(center.y + wrapY, 2.0 * wrapY) - wrapY;
        float sz = _165.uSize * mix(0.4199999868869781494140625, 1.37999999523162841796875, depth * depth);
        float2 rel = p - center;
        float reach = (sz * 4.5) + (px * 8.0);
        bool _471 = abs(rel.x) > reach;
        bool _480;
        if (!_471)
        {
            _480 = abs(rel.y) > reach;
        }
        else
        {
            _480 = _471;
        }
        if (_480)
        {
            continue;
        }
        float2 param_5 = float2(fi * 11.30000019073486328125, fi * 1.9700000286102294921875);
        float r3 = hash12(param_5);
        float ang = (r3 * 6.28318023681640625) + ((tSec * (0.20000000298023223876953125 + (0.3499999940395355224609375 * r2.y))) * ((r1.y > 0.5) ? 1.0 : (-1.0)));
        float ca = cos(ang);
        float sa = sin(ang);
        float2 q = float2((rel.x * ca) + (rel.y * sa), ((-rel.x) * sa) + (rel.y * ca));
        float tumble = mix(1.0, fast::max(0.7200000286102294921875, abs(cos((tSec * 0.699999988079071044921875) + (fi * 1.89999997615814208984375)))), _165.uTilt);
        q.y /= tumble;
        float rad = sz * 0.23999999463558197021484375;
        float2 param_6 = q;
        float2 param_7 = float2(sz * 0.5);
        float param_8 = rad;
        float d = roundBoxSd(param_6, param_7, param_8);
        float softness = px * (1.60000002384185791015625 + ((1.0 - depth) * 6.5));
        float rimWidth = (sz * 0.119999997317790985107421875) + (px * 1.10000002384185791015625);
        float rim = smoothstep(rimWidth + softness, fast::max(0.0, rimWidth - softness), abs(d));
        float fill = smoothstep(softness, -softness, d) * mix(0.319999992847442626953125, 0.4199999868869781494140625, depth);
        float halo = ((exp((-fast::max(d, 0.0)) / (sz * 0.64999997615814208984375)) * 0.519999980926513671875) * _165.uGlow) * depth;
        float twinkle = 0.7200000286102294921875 + (0.2800000011920928955078125 * sin((tSec * (1.0 + (r3 * 1.2000000476837158203125))) + (fi * 2.099999904632568359375)));
        float alpha = fast::clamp(((((rim * 0.939999997615814208984375) + fill) + halo) * twinkle) * mix(0.449999988079071044921875, 1.0, depth), 0.0, 1.0);
        float param_9 = fract((fi * 0.2899999916553497314453125) + (r3 * 0.3499999940395355224609375));
        float3 tint = pickTint(param_9, _165);
        float3 coreCol = mix(tint, float3(0.949999988079071044921875, 0.9700000286102294921875, 1.0), float3(((rim * 0.680000007152557373046875) + (fill * 0.3499999940395355224609375)) * depth));
        float4 param_10 = acc;
        float3 param_11 = coreCol;
        float param_12 = alpha;
        acc = over(param_10, param_11, param_12);
    }
    float bgA = fast::clamp(_165.uBackgroundAlpha, 0.0, 1.0);
    float4 outPremul = float4(acc.xyz + ((float3(_165.uBackground) * bgA) * (1.0 - acc.w)), acc.w + (bgA * (1.0 - acc.w)));
    float3 _725;
    if (outPremul.w > 9.9999997473787516355514526367188e-05)
    {
        _725 = outPremul.xyz / float3(outPremul.w);
    }
    else
    {
        _725 = float3(_165.uBackground);
    }
    float3 outRgb = _725;
    fragColor = float4(fast::clamp(outRgb, float3(0.0), float3(1.0)), fast::clamp(outPremul.w, 0.0, 1.0));
}

fragment flair_neon_square_drift_frag_out flair_neon_square_drift_frag(constant FlairUniforms& _165 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_neon_square_drift_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _761;
    if (_165.flair_flipY > 0.5)
    {
        _761 = _165.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _761 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _761);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _165);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

