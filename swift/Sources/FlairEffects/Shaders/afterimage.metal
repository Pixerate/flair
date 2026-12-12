// flair-metal-hash: 49d407c2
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
    float uStare;
    float uAfter;
    float uStrength;
    uint uFullNegative;
    packed_float3 uDot;
    float uDotSize;
    uint uCountdown;
    char _m20_pad[12];
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_afterimage_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _57)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_57.uBackdrop) * _57.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_57.uBackdropAlpha * (1.0 - s.w));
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
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _57)
{
    float4 _201;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _201 = overBackdrop(param, _57);
    }
    else
    {
        float2 param_1 = fract(uv);
        _201 = float4(testCard(param_1), 1.0);
    }
    return _201;
}

static inline __attribute__((always_inline))
float luma(thread const float3& c)
{
    return dot(c, float3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _57, texture2d<float> uImage, sampler uImageSmplr)
{
    float2 uv = fragCoord / float2(_57.iResolution[0], _57.iResolution[1]);
    float px = 1.0 / _57.iResolution[1u];
    float2 p = (fragCoord - (float2(_57.iResolution[0], _57.iResolution[1]) * 0.5)) * px;
    float tt = mod(_57.iTime, _57.uStare + _57.uAfter);
    float after = smoothstep(_57.uStare, _57.uStare + 0.119999997317790985107421875, tt);
    float2 param = uv;
    float4 pic = pictureRGBA(uImage, uImageSmplr, param, _57);
    float3 param_1 = pic.xyz;
    float g = luma(param_1);
    float3 _283;
    if (_57.uFullNegative != 0u)
    {
        _283 = float3(1.0) - pic.xyz;
    }
    else
    {
        _283 = pic.xyz;
    }
    float3 base = _283;
    float3 param_2 = base;
    float gb = luma(param_2);
    float3 _302;
    if (_57.uFullNegative != 0u)
    {
        _302 = float3(gb) + ((base - float3(gb)) * _57.uStrength);
    }
    else
    {
        _302 = float3(g) - ((pic.xyz - float3(g)) * _57.uStrength);
    }
    float3 neg = _302;
    float3 col = mix(fast::clamp(neg, float3(0.0), float3(1.0)), float3(g), float3(after));
    float d = length(p);
    col = mix(col, float3(_57.uDot), float3(1.0 - smoothstep(_57.uDotSize - px, _57.uDotSize + px, d)));
    if (_57.uCountdown != 0u)
    {
        float ringR = _57.uDotSize * 2.599999904632568359375;
        float ring = 1.0 - smoothstep(px, 2.0 * px, abs(d - ringR));
        float around = fract(precise::atan2(p.x, p.y) / 6.28318023681640625);
        float left = 1.0 - fast::clamp(tt / _57.uStare, 0.0, 1.0);
        col = mix(col, float3(_57.uDot), float3(((0.85000002384185791015625 * ring) * step(around, left)) * (1.0 - after)));
    }
    fragColor = float4(col, pic.w);
}

fragment flair_afterimage_frag_out flair_afterimage_frag(constant FlairUniforms& _57 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], sampler uImageSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_afterimage_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _433;
    if (_57.flair_flipY > 0.5)
    {
        _433 = _57.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _433 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _433);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _57, uImage, uImageSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

