// flair-metal-hash: 14bc010d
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
    uint uAnimate;
    float uProgress;
    char _m15_pad[8];
    packed_float3 uColor;
    float uHold;
    int uCurve;
    char _m18_pad[12];
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_transition_dip_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2 fitCoverUV(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _62)
{
    int2 ts = int2(tex.get_width(), tex.get_height());
    bool _209 = ts.x <= 1;
    bool _216;
    if (!_209)
    {
        _216 = ts.y <= 1;
    }
    else
    {
        _216 = _209;
    }
    bool _224;
    if (!_216)
    {
        _224 = _62.iResolution[0u] <= 0.0;
    }
    else
    {
        _224 = _216;
    }
    bool _231;
    if (!_224)
    {
        _231 = _62.iResolution[1u] <= 0.0;
    }
    else
    {
        _231 = _224;
    }
    if (_231)
    {
        return uv;
    }
    float boxAspect = _62.iResolution[0u] / _62.iResolution[1u];
    float texAspect = float(ts.x) / float(ts.y);
    float2 _254;
    if (boxAspect > texAspect)
    {
        _254 = float2(1.0, texAspect / boxAspect);
    }
    else
    {
        _254 = float2(boxAspect / texAspect, 1.0);
    }
    float2 scale = _254;
    return ((uv - float2(0.5)) * scale) + float2(0.5);
}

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
    float4 _281;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _281 = overBackdrop(param, _62);
    }
    else
    {
        float2 param_1 = fract(uv);
        _281 = float4(testCard(param_1), 1.0);
    }
    return _281;
}

static inline __attribute__((always_inline))
float4 pictureCoverRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _62)
{
    float2 param = uv;
    float2 param_1 = fitCoverUV(tex, texSmplr, param, _62);
    return pictureRGBA(tex, texSmplr, param_1, _62);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _62, texture2d<float> uFrom, sampler uFromSmplr, texture2d<float> uTo, sampler uToSmplr)
{
    float2 uv = fragCoord / float2(_62.iResolution[0], _62.iResolution[1]);
    float _320;
    if (_62.uAnimate != 0u)
    {
        _320 = smoothstep(0.100000001490116119384765625, 0.89999997615814208984375, 0.5 - (0.5 * cos((_62.iTime * 6.28318023681640625) / 4.0)));
    }
    else
    {
        _320 = _62.uProgress;
    }
    float p = fast::clamp(_320, 0.0, 1.0);
    float halfHold = fast::clamp(_62.uHold, 0.0, 0.800000011920928955078125) * 0.5;
    float tInEnd = 0.5 - halfHold;
    float tOutStart = 0.5 + halfHold;
    float amount = 0.0;
    if ((p <= 0.0) || (p >= 1.0))
    {
        amount = 0.0;
    }
    else
    {
        if ((p >= tInEnd) && (p <= tOutStart))
        {
            amount = 1.0;
        }
        else
        {
            if (p < tInEnd)
            {
                float x = fast::clamp(p / fast::max(tInEnd, 9.9999999747524270787835121154785e-07), 0.0, 1.0);
                if (_62.uCurve == 1)
                {
                    amount = x;
                }
                else
                {
                    if (_62.uCurve == 2)
                    {
                        amount = 1.0 - powr(1.0 - x, 3.0);
                    }
                    else
                    {
                        amount = (x * x) * (3.0 - (2.0 * x));
                    }
                }
            }
            else
            {
                float x_1 = fast::clamp((p - tOutStart) / fast::max(1.0 - tOutStart, 9.9999999747524270787835121154785e-07), 0.0, 1.0);
                if (_62.uCurve == 1)
                {
                    amount = 1.0 - x_1;
                }
                else
                {
                    if (_62.uCurve == 2)
                    {
                        amount = powr(1.0 - x_1, 2.5);
                    }
                    else
                    {
                        amount = 1.0 - ((x_1 * x_1) * (3.0 - (2.0 * x_1)));
                    }
                }
            }
        }
    }
    float4 _453;
    if (p < 0.5)
    {
        float2 param = uv;
        _453 = pictureCoverRGBA(uFrom, uFromSmplr, param, _62);
    }
    else
    {
        float2 param_1 = uv;
        _453 = pictureCoverRGBA(uTo, uToSmplr, param_1, _62);
    }
    float4 base = _453;
    if (_62.uCurve == 2)
    {
        float4 _481 = base;
        float3 _483 = _481.xyz + (float3(_62.uColor) * ((0.20000000298023223876953125 * amount) * (1.0 - amount)));
        base.x = _483.x;
        base.y = _483.y;
        base.z = _483.z;
    }
    fragColor = mix(base, float4(_62.uColor[0], _62.uColor[1], _62.uColor[2], 1.0), float4(amount));
}

fragment flair_transition_dip_frag_out flair_transition_dip_frag(constant FlairUniforms& _62 [[buffer(0)]], texture2d<float> uFrom [[texture(1)]], texture2d<float> uTo [[texture(2)]], sampler uFromSmplr [[sampler(1)]], sampler uToSmplr [[sampler(2)]], float4 gl_FragCoord [[position]])
{
    flair_transition_dip_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _513;
    if (_62.flair_flipY > 0.5)
    {
        _513 = _62.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _513 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _513);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _62, uFrom, uFromSmplr, uTo, uToSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

