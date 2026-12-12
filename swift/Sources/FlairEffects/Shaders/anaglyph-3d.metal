// flair-metal-hash: e34eac85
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
    float uSeparation;
    float uDepth;
    float uColour;
    uint uSwap;
    float uWobble;
    char _m18_pad[12];
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_anaglyph_3d_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _62)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_62.uBackdrop) * _62.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_62.uBackdropAlpha * (1.0 - s.w));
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
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _62)
{
    float4 _206;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _206 = overBackdrop(param, _62);
    }
    else
    {
        float2 param_1 = fract(uv);
        _206 = float4(testCard(param_1), 1.0);
    }
    return _206;
}

static inline __attribute__((always_inline))
float3 picture(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _62)
{
    float2 param = uv;
    return pictureRGBA(tex, texSmplr, param, _62).xyz;
}

static inline __attribute__((always_inline))
float luma(thread const float3& c)
{
    return dot(c, float3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _62, texture2d<float> uImage, sampler uImageSmplr)
{
    float2 uv = fragCoord / float2(_62.iResolution[0], _62.iResolution[1]);
    float2 param = uv;
    float3 param_1 = picture(uImage, uImageSmplr, param, _62);
    float depth = luma(param_1) - 0.5;
    float sep = _62.uSeparation * (1.0 + ((_62.uWobble * 0.60000002384185791015625) * sin((_62.iTime * 6.28318023681640625) / 4.0)));
    float shift = sep * (1.0 + ((2.0 * _62.uDepth) * depth));
    float2 param_2 = uv + float2(shift, 0.0);
    float4 l = pictureRGBA(uImage, uImageSmplr, param_2, _62);
    float2 param_3 = uv - float2(shift, 0.0);
    float4 r = pictureRGBA(uImage, uImageSmplr, param_3, _62);
    float3 param_4 = l.xyz;
    float3 left = mix(float3(luma(param_4)), l.xyz, float3(_62.uColour));
    float3 param_5 = r.xyz;
    float3 right = mix(float3(luma(param_5)), r.xyz, float3(_62.uColour));
    float3 _330;
    if (_62.uSwap != 0u)
    {
        _330 = float3(right.x, left.y, left.z);
    }
    else
    {
        _330 = float3(left.x, right.y, right.z);
    }
    float3 col = _330;
    fragColor = float4(col, fast::max(l.w, r.w));
}

fragment flair_anaglyph_3d_frag_out flair_anaglyph_3d_frag(constant FlairUniforms& _62 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], sampler uImageSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_anaglyph_3d_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _372;
    if (_62.flair_flipY > 0.5)
    {
        _372 = _62.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _372 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _372);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _62, uImage, uImageSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

