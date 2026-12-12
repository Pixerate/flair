// flair-metal-hash: ec4e3e88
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

// Implementation of the GLSL radians() function
template<typename T>
inline T radians(T d)
{
    return d * T(0.01745329251);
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
    float uGrain;
    float uSpeed;
    float uAngle;
    float uMove;
    float uHold;
    float3 uInk;
    packed_float3 uPaper;
    float uHint;
};

struct flair_hidden_in_motion_frag_out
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
    float2 p = (fragCoord - (float2(_88.iResolution[0], _88.iResolution[1]) * 0.5)) / float2(_88.iResolution[1u]);
    float period = _88.uMove + _88.uHold;
    float travelled = ((floor(_88.iTime / period) * _88.uMove) + fast::min(mod(_88.iTime, period), _88.uMove)) * _88.uSpeed;
    float a = radians(_88.uAngle);
    float2 param = p;
    float inside = step(0.5, maskAt(param, uMask, uMaskSmplr, _88));
    float2 offset = float2(cos(a), sin(a)) * (inside * travelled);
    float2 cell = floor((fragCoord - offset) / float2(_88.uGrain)) + (float2(37.0, 91.0) * inside);
    float2 param_1 = cell;
    float3 col = mix(float3(_88.uPaper), _88.uInk, float3(step(0.5, hash12(param_1))));
    col = mix(col, (col * float3(1.0, 0.449999988079071044921875, 0.449999988079071044921875)) + float3(0.25, 0.0, 0.0), float3(_88.uHint * inside));
    fragColor = float4(col, 1.0);
}

fragment flair_hidden_in_motion_frag_out flair_hidden_in_motion_frag(constant FlairUniforms& _88 [[buffer(0)]], texture2d<float> uMask [[texture(1)]], sampler uMaskSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_hidden_in_motion_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _303;
    if (_88.flair_flipY > 0.5)
    {
        _303 = _88.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _303 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _303);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, uMask, uMaskSmplr, _88);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

