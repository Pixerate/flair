// flair-metal-hash: 481401f8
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
    float uSize;
    float uRepeats;
    float uDepth;
    float uGrain;
    float3 uColourA;
    float3 uColourB;
    packed_float3 uColourC;
    float uHint;
};

struct flair_autostereogram_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float maskAt(thread const float2& p, texture2d<float> uMask, sampler uMaskSmplr, constant FlairUniforms& _88)
{
    float2 size = float2(int2(uMask.get_width(), uMask.get_height()));
    if (size.x <= 1.0)
    {
        float2 q = abs(p) - float2(0.180000007152557373046875 * _88.uSize);
        return step((length(fast::max(q, float2(0.0))) + fast::min(fast::max(q.x, q.y), 0.0)) - (0.07999999821186065673828125 * _88.uSize), 0.0);
    }
    float aspect = size.x / size.y;
    float h = fast::min(_88.uSize, ((_88.iResolution[0u] / _88.iResolution[1u]) * _88.uSize) / aspect);
    float2 uv = (p / float2(h * aspect, h)) + float2(0.5);
    bool _148 = uv.x < 0.0;
    bool _155;
    if (!_148)
    {
        _155 = uv.x > 1.0;
    }
    else
    {
        _155 = _148;
    }
    bool _162;
    if (!_155)
    {
        _162 = uv.y < 0.0;
    }
    else
    {
        _162 = _155;
    }
    bool _169;
    if (!_162)
    {
        _169 = uv.y > 1.0;
    }
    else
    {
        _169 = _162;
    }
    if (_169)
    {
        return 0.0;
    }
    return uMask.sample(uMaskSmplr, uv).w;
}

static inline __attribute__((always_inline))
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, texture2d<float> uMask, sampler uMaskSmplr, constant FlairUniforms& _88)
{
    float period = _88.iResolution[0u] / _88.uRepeats;
    float shift = (0.119999997317790985107421875 * period) * _88.uDepth;
    float x = fragCoord.x;
    for (int i = 0; i < 40; i++)
    {
        if (x < period)
        {
            break;
        }
        float2 q = (float2(x - (0.5 * period), fragCoord.y) - (float2(_88.iResolution[0], _88.iResolution[1]) * 0.5)) / float2(_88.iResolution[1u]);
        float2 param = q;
        x -= (period - (maskAt(param, uMask, uMaskSmplr, _88) * shift));
    }
    float2 cell = float2(floor(mod(x, period) / _88.uGrain), floor(fragCoord.y / _88.uGrain));
    float2 param_1 = cell;
    float n = hash12(param_1);
    float3 _268;
    if (n < 0.3400000035762786865234375)
    {
        _268 = _88.uColourA;
    }
    else
    {
        float3 _278;
        if (n < 0.670000016689300537109375)
        {
            _278 = _88.uColourB;
        }
        else
        {
            _278 = float3(_88.uColourC);
        }
        _268 = _278;
    }
    float3 col = _268;
    float2 param_2 = cell + float2(17.0);
    col *= (0.449999988079071044921875 + (0.550000011920928955078125 * hash12(param_2)));
    float2 p = (fragCoord - (float2(_88.iResolution[0], _88.iResolution[1]) * 0.5)) / float2(_88.iResolution[1u]);
    float2 param_3 = p;
    col = mix(col, float3(1.0), float3((0.60000002384185791015625 * _88.uHint) * maskAt(param_3, uMask, uMaskSmplr, _88)));
    fragColor = float4(col, 1.0);
}

fragment flair_autostereogram_frag_out flair_autostereogram_frag(constant FlairUniforms& _88 [[buffer(0)]], texture2d<float> uMask [[texture(1)]], sampler uMaskSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_autostereogram_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _343;
    if (_88.flair_flipY > 0.5)
    {
        _343 = _88.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _343 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _343);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, uMask, uMaskSmplr, _88);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

