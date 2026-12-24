// flair-metal-hash: f0690e56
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
    float3 uInner;
    float3 uMiddle;
    packed_float3 uOuter;
    float uMarkSize;
    float uStagger;
    uint uAnimate;
    float uProgress;
    char _m20_pad[4];
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_bloom_reveal_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _63)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_63.uBackdrop) * _63.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_63.uBackdropAlpha * (1.0 - s.w));
    return float4(colour / float3(fast::max(alpha, 9.9999997473787516355514526367188e-05)), alpha);
}

static inline __attribute__((always_inline))
float3 testCard(thread const float2& uv)
{
    float3 sky = mix(float3(0.980000019073486328125, 0.62000000476837158203125, 0.4199999868869781494140625), float3(0.23999999463558197021484375, 0.319999992847442626953125, 0.7200000286102294921875), float3(uv.y));
    float sun = smoothstep(0.1599999964237213134765625, 0.1500000059604644775390625, length((uv - float2(0.64999997615814208984375, 0.579999983310699462890625)) * float2(1.60000002384185791015625, 1.0)));
    float hills = step(uv.y, (0.319999992847442626953125 + (0.0599999986588954925537109375 * sin(uv.x * 9.0))) + (0.039999999105930328369140625 * sin((uv.x * 23.0) + 1.0)));
    float3 col = mix(sky, float3(1.0, 0.920000016689300537109375, 0.699999988079071044921875), float3(sun));
    col = mix(col, float3(0.119999997317790985107421875, 0.2800000011920928955078125, 0.23999999463558197021484375) + float3(0.07999999821186065673828125 * sin(uv.x * 40.0)), float3(hills));
    float2 grid = abs(fract(uv * 8.0) - float2(0.5));
    col += float3(0.039999999105930328369140625 * step(0.4799999892711639404296875, fast::max(grid.x, grid.y)));
    return col;
}

static inline __attribute__((always_inline))
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _63)
{
    float4 _207;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _207 = overBackdrop(param, _63);
    }
    else
    {
        float2 param_1 = fract(uv);
        _207 = float4(testCard(param_1), 1.0);
    }
    return _207;
}

static inline __attribute__((always_inline))
float markAngle(thread const float& n)
{
    return mod(n * 2.3999631404876708984375, 6.283185482025146484375);
}

static inline __attribute__((always_inline))
float markRadius(thread const float& n)
{
    return 3.5 * sqrt(n);
}

static inline __attribute__((always_inline))
float markHalf(thread const float& r)
{
    return 2.7997000217437744140625 - (0.084990002214908599853515625 * r);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _63, texture2d<float> uImage, sampler uImageSmplr)
{
    float _253;
    if (_63.uAnimate != 0u)
    {
        _253 = fast::clamp((mod(_63.iTime, 3.0) - 0.5) / 0.949999988079071044921875, 0.0, 1.0);
    }
    else
    {
        _253 = fast::clamp(_63.uProgress, 0.0, 1.0);
    }
    float t = _253;
    float2 param = fragCoord / float2(_63.iResolution[0], _63.iResolution[1]);
    float4 pic = pictureRGBA(uImage, uImageSmplr, param, _63);
    if (t >= 1.0)
    {
        fragColor = pic;
        return;
    }
    float4 open = float4(pic.xyz * pic.w, pic.w);
    float2 p = fragCoord - (float2(_63.iResolution[0], _63.iResolution[1]) * 0.5);
    p.y = -p.y;
    float unit = (_63.uMarkSize * fast::min(_63.iResolution[0u], _63.iResolution[1u])) / 64.0;
    float reach = 0.5 * length(float2(_63.iResolution[0], _63.iResolution[1]));
    float lead = smoothstep(0.0, 1.0, t / (0.939999997615814208984375 - _63.uStagger));
    float corner = (1.5 * ((2.7000000476837158203125 * unit) + ((0.2060000002384185791015625 * reach) * powr(lead, 1.35000002384185791015625)))) + 2.0;
    float bound = mix(30.0 * unit, 1.13999998569488525390625 * reach, powr(lead, 0.699999988079071044921875)) + corner;
    float4 acc = float4(0.0);
    if (dot(p, p) > (bound * bound))
    {
        fragColor = open * smoothstep(0.86000001430511474609375, 1.0, t);
        float _381 = fragColor.w;
        float4 _383 = fragColor;
        float3 _386 = _383.xyz / float3(fast::max(_381, 9.9999997473787516355514526367188e-05));
        fragColor.x = _386.x;
        fragColor.y = _386.y;
        fragColor.z = _386.z;
        return;
    }
    float param_1 = 69.0;
    float last = markAngle(param_1);
    float2 dir = float2(cos(last), sin(last));
    float2 _466;
    float3 _574;
    for (int i = 69; i >= 1; i--, dir = float2x2(float2(-0.737368881702423095703125, -0.675490319728851318359375), float2(0.675490319728851318359375, -0.737368881702423095703125)) * dir)
    {
        bool _428 = abs((p.x * dir.y) - (p.y * dir.x)) > corner;
        bool _438;
        if (!_428)
        {
            _438 = dot(p, dir) < (-corner);
        }
        else
        {
            _438 = _428;
        }
        if (_438)
        {
            continue;
        }
        float n = float(i);
        float e = smoothstep(0.0, 1.0, (t - ((_63.uStagger * (n - 1.0)) / 69.0)) / (0.939999997615814208984375 - _63.uStagger));
        float param_2 = n;
        float r = markRadius(param_2);
        if (e > 0.0)
        {
            _466 = exp2(float2(0.699999988079071044921875, 1.35000002384185791015625) * log2(e));
        }
        else
        {
            _466 = float2(0.0);
        }
        float2 power = _466;
        float away = r * mix(unit, (1.13999998569488525390625 * reach) / 30.0, power.x);
        float param_3 = r;
        float halfSide = ((markHalf(param_3) * unit) * (1.0 - e)) + ((0.2060000002384185791015625 * reach) * power.y);
        float2 d = p - (dir * away);
        if (dot(d, d) > ((2.0 * (halfSide + 1.0)) * (halfSide + 1.0)))
        {
            continue;
        }
        float param_4 = n;
        float turn = mod(markAngle(param_4), 1.5707962512969970703125) * (1.0 - e);
        float c = cos(turn);
        float s = sin(turn);
        float2 q = abs(float2((d.x * c) + (d.y * s), (d.y * c) - (d.x * s)));
        float cover = fast::clamp((halfSide - fast::max(q.x, q.y)) + 0.5, 0.0, 1.0);
        float v = r / 30.0;
        if (v < 0.550000011920928955078125)
        {
            _574 = mix(_63.uInner, _63.uMiddle, float3(v / 0.550000011920928955078125));
        }
        else
        {
            _574 = mix(_63.uMiddle, float3(_63.uOuter), float3((v - 0.550000011920928955078125) / 0.449999988079071044921875));
        }
        float3 ink = _574;
        acc += (mix(float4(ink, 1.0), open, float4(smoothstep(0.20000000298023223876953125, 0.85000002384185791015625, e))) * ((1.0 - acc.w) * cover));
        if (acc.w > 0.995999991893768310546875)
        {
            break;
        }
    }
    acc = mix(acc, open, float4(smoothstep(0.86000001430511474609375, 1.0, t)));
    fragColor = float4(acc.xyz / float3(fast::max(acc.w, 9.9999997473787516355514526367188e-05)), acc.w);
}

fragment flair_bloom_reveal_frag_out flair_bloom_reveal_frag(constant FlairUniforms& _63 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], sampler uImageSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_bloom_reveal_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _669;
    if (_63.flair_flipY > 0.5)
    {
        _669 = _63.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _669 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _669);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _63, uImage, uImageSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

