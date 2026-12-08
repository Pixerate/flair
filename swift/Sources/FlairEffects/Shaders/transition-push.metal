// flair-metal-hash: 77f0ddbb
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
    int uMode;
    int uDirection;
    float uEase;
    float uMotionBlur;
    float uGap;
    float3 uGapColor;
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_transition_push_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2 fitCoverUV(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _69)
{
    int2 ts = int2(tex.get_width(), tex.get_height());
    bool _216 = ts.x <= 1;
    bool _223;
    if (!_216)
    {
        _223 = ts.y <= 1;
    }
    else
    {
        _223 = _216;
    }
    bool _231;
    if (!_223)
    {
        _231 = _69.iResolution[0u] <= 0.0;
    }
    else
    {
        _231 = _223;
    }
    bool _238;
    if (!_231)
    {
        _238 = _69.iResolution[1u] <= 0.0;
    }
    else
    {
        _238 = _231;
    }
    if (_238)
    {
        return uv;
    }
    float boxAspect = _69.iResolution[0u] / _69.iResolution[1u];
    float texAspect = float(ts.x) / float(ts.y);
    float2 _261;
    if (boxAspect > texAspect)
    {
        _261 = float2(1.0, texAspect / boxAspect);
    }
    else
    {
        _261 = float2(boxAspect / texAspect, 1.0);
    }
    float2 scale = _261;
    return ((uv - float2(0.5)) * scale) + float2(0.5);
}

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _69)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_69.uBackdrop) * _69.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_69.uBackdropAlpha * (1.0 - s.w));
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
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _69)
{
    float4 _288;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _288 = overBackdrop(param, _69);
    }
    else
    {
        float2 param_1 = fract(uv);
        _288 = float4(testCard(param_1), 1.0);
    }
    return _288;
}

static inline __attribute__((always_inline))
float4 pictureCoverRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _69)
{
    float2 param = uv;
    float2 param_1 = fitCoverUV(tex, texSmplr, param, _69);
    return pictureRGBA(tex, texSmplr, param_1, _69);
}

static inline __attribute__((always_inline))
float4 pushSample(texture2d<float> tex, sampler texSmplr, thread const float2& puv, thread const float2& axis, thread const float& blurLen, constant FlairUniforms& _69)
{
    if (blurLen <= 9.9999997473787516355514526367188e-05)
    {
        float2 param = fast::clamp(puv, float2(0.0), float2(1.0));
        return pictureCoverRGBA(tex, texSmplr, param, _69);
    }
    float4 sum = float4(0.0);
    for (int i = 0; i < 9; i++)
    {
        float k = ((float(i) + 0.5) / 9.0) - 0.5;
        float2 param_1 = fast::clamp(puv + (axis * (blurLen * k)), float2(0.0), float2(1.0));
        sum += pictureCoverRGBA(tex, texSmplr, param_1, _69);
    }
    return sum / float4(9.0);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _69, texture2d<float> uFrom, sampler uFromSmplr, texture2d<float> uTo, sampler uToSmplr)
{
    float2 uv = fragCoord / float2(_69.iResolution[0], _69.iResolution[1]);
    float _376;
    if (_69.uAnimate != 0u)
    {
        _376 = smoothstep(0.100000001490116119384765625, 0.89999997615814208984375, 0.5 - (0.5 * cos((_69.iTime * 6.28318023681640625) / 4.0)));
    }
    else
    {
        _376 = _69.uProgress;
    }
    float p = fast::clamp(_376, 0.0, 1.0);
    float ease = fast::clamp(_69.uEase, 0.0, 1.0);
    float t = mix(p, (p * p) * (3.0 - (2.0 * p)), ease);
    float vel = mix(1.0, (6.0 * p) * (1.0 - p), ease);
    float activeMask = ((p <= 0.0) || (p >= 1.0)) ? 0.0 : 1.0;
    float blurLen = ((fast::clamp(_69.uMotionBlur, 0.0, 1.0) * 0.07999999821186065673828125) * vel) * activeMask;
    float _458;
    if (_69.uDirection < 2)
    {
        _458 = _69.iResolution[0u];
    }
    else
    {
        _458 = _69.iResolution[1u];
    }
    float g = (fast::clamp(_69.uGap, 0.0, 0.100000001490116119384765625) * fast::min(_69.iResolution[0u], _69.iResolution[1u])) / _458;
    float2 axis = select(float2(0.0, 1.0), float2(1.0, 0.0), bool2(_69.uDirection < 2));
    float4 gapCol = float4(_69.uGapColor, 1.0);
    if (_69.uMode == 0)
    {
        float shift = t * (1.0 + g);
        bool _498 = _69.uDirection == 0;
        bool _506;
        if (!_498)
        {
            _506 = _69.uDirection == 3;
        }
        else
        {
            _506 = _498;
        }
        if (_506)
        {
            float _513;
            if (_69.uDirection == 0)
            {
                _513 = uv.x;
            }
            else
            {
                _513 = uv.y;
            }
            float coord = _513;
            float seamA = 1.0 - shift;
            float seamB = seamA + g;
            bool _531 = coord < seamA;
            bool _541;
            if (!_531)
            {
                _541 = (t == 0.0) && (coord <= seamA);
            }
            else
            {
                _541 = _531;
            }
            if (_541)
            {
                float2 param = uv + (axis * shift);
                float2 param_1 = axis;
                float param_2 = blurLen;
                fragColor = pushSample(uFrom, uFromSmplr, param, param_1, param_2, _69);
            }
            else
            {
                if (coord < seamB)
                {
                    fragColor = gapCol;
                }
                else
                {
                    float2 param_3 = uv - (axis * seamB);
                    float2 param_4 = axis;
                    float param_5 = blurLen;
                    fragColor = pushSample(uTo, uToSmplr, param_3, param_4, param_5, _69);
                }
            }
        }
        else
        {
            float _581;
            if (_69.uDirection == 1)
            {
                _581 = uv.x;
            }
            else
            {
                _581 = uv.y;
            }
            float coord_1 = _581;
            float seamB_1 = shift - g;
            float seamA_1 = shift;
            if (coord_1 < seamB_1)
            {
                float2 param_6 = uv + (axis * (1.0 - seamB_1));
                float2 param_7 = axis;
                float param_8 = blurLen;
                fragColor = pushSample(uTo, uToSmplr, param_6, param_7, param_8, _69);
            }
            else
            {
                if (coord_1 < seamA_1)
                {
                    fragColor = gapCol;
                }
                else
                {
                    float2 param_9 = uv - (axis * shift);
                    float2 param_10 = axis;
                    float param_11 = blurLen;
                    fragColor = pushSample(uFrom, uFromSmplr, param_9, param_10, param_11, _69);
                }
            }
        }
    }
    else
    {
        if (_69.uMode == 1)
        {
            bool _640 = _69.uDirection == 0;
            bool _647;
            if (!_640)
            {
                _647 = _69.uDirection == 3;
            }
            else
            {
                _647 = _640;
            }
            if (_647)
            {
                float _654;
                if (_69.uDirection == 0)
                {
                    _654 = uv.x;
                }
                else
                {
                    _654 = uv.y;
                }
                float coord_2 = _654;
                float edge = (1.0 - (t * (1.0 + g))) + g;
                if (coord_2 >= edge)
                {
                    float2 param_12 = uv - (axis * edge);
                    float2 param_13 = axis;
                    float param_14 = blurLen;
                    fragColor = pushSample(uTo, uToSmplr, param_12, param_13, param_14, _69);
                }
                else
                {
                    if (coord_2 >= (edge - g))
                    {
                        fragColor = gapCol;
                    }
                    else
                    {
                        float2 param_15 = uv;
                        fragColor = pictureCoverRGBA(uFrom, uFromSmplr, param_15, _69);
                    }
                }
            }
            else
            {
                float _705;
                if (_69.uDirection == 1)
                {
                    _705 = uv.x;
                }
                else
                {
                    _705 = uv.y;
                }
                float coord_3 = _705;
                float edge_1 = (t * (1.0 + g)) - g;
                if (coord_3 < edge_1)
                {
                    float2 param_16 = uv + (axis * (1.0 - edge_1));
                    float2 param_17 = axis;
                    float param_18 = blurLen;
                    fragColor = pushSample(uTo, uToSmplr, param_16, param_17, param_18, _69);
                }
                else
                {
                    if (coord_3 < (edge_1 + g))
                    {
                        fragColor = gapCol;
                    }
                    else
                    {
                        float2 param_19 = uv;
                        fragColor = pictureCoverRGBA(uFrom, uFromSmplr, param_19, _69);
                    }
                }
            }
        }
        else
        {
            if (_69.uMode == 2)
            {
                bool _759 = _69.uDirection == 0;
                bool _766;
                if (!_759)
                {
                    _766 = _69.uDirection == 3;
                }
                else
                {
                    _766 = _759;
                }
                if (_766)
                {
                    float _773;
                    if (_69.uDirection == 0)
                    {
                        _773 = uv.x;
                    }
                    else
                    {
                        _773 = uv.y;
                    }
                    float coord_4 = _773;
                    float shift_1 = t * (1.0 + g);
                    float edge_2 = 1.0 - shift_1;
                    if (coord_4 < edge_2)
                    {
                        float2 param_20 = uv + (axis * shift_1);
                        float2 param_21 = axis;
                        float param_22 = blurLen;
                        fragColor = pushSample(uFrom, uFromSmplr, param_20, param_21, param_22, _69);
                    }
                    else
                    {
                        if (coord_4 < (edge_2 + g))
                        {
                            fragColor = gapCol;
                        }
                        else
                        {
                            float2 param_23 = uv;
                            fragColor = pictureCoverRGBA(uTo, uToSmplr, param_23, _69);
                        }
                    }
                }
                else
                {
                    float _824;
                    if (_69.uDirection == 1)
                    {
                        _824 = uv.x;
                    }
                    else
                    {
                        _824 = uv.y;
                    }
                    float coord_5 = _824;
                    float edge_3 = t * (1.0 + g);
                    if (coord_5 >= edge_3)
                    {
                        float2 param_24 = uv - (axis * edge_3);
                        float2 param_25 = axis;
                        float param_26 = blurLen;
                        fragColor = pushSample(uFrom, uFromSmplr, param_24, param_25, param_26, _69);
                    }
                    else
                    {
                        if (coord_5 >= (edge_3 - g))
                        {
                            fragColor = gapCol;
                        }
                        else
                        {
                            float2 param_27 = uv;
                            fragColor = pictureCoverRGBA(uTo, uToSmplr, param_27, _69);
                        }
                    }
                }
            }
            else
            {
                bool horiz = _69.uDirection < 2;
                bool _876 = _69.uDirection == 0;
                bool _883;
                if (!_876)
                {
                    _883 = _69.uDirection == 2;
                }
                else
                {
                    _883 = _876;
                }
                bool open = _883;
                float2 splitAxis = select(float2(0.0, 1.0), float2(1.0, 0.0), bool2(horiz));
                float _890;
                if (horiz)
                {
                    _890 = uv.x;
                }
                else
                {
                    _890 = uv.y;
                }
                float c = _890;
                float d = abs(c - 0.5);
                float side = (c < 0.5) ? 1.0 : (-1.0);
                float halfGap = g * 0.5;
                if (open)
                {
                    float cut = (t * (0.5 + halfGap)) - halfGap;
                    if (d < cut)
                    {
                        float2 param_28 = uv;
                        fragColor = pictureCoverRGBA(uTo, uToSmplr, param_28, _69);
                    }
                    else
                    {
                        if (d < (cut + halfGap))
                        {
                            fragColor = gapCol;
                        }
                        else
                        {
                            float2 param_29 = uv + (splitAxis * (side * (cut + halfGap)));
                            float2 param_30 = splitAxis;
                            float param_31 = blurLen * 0.5;
                            fragColor = pushSample(uFrom, uFromSmplr, param_29, param_30, param_31, _69);
                        }
                    }
                }
                else
                {
                    float cut_1 = (0.5 + halfGap) * (1.0 - t);
                    if (d >= cut_1)
                    {
                        float2 param_32 = uv + (splitAxis * (side * cut_1));
                        float2 param_33 = splitAxis;
                        float param_34 = blurLen * 0.5;
                        fragColor = pushSample(uTo, uToSmplr, param_32, param_33, param_34, _69);
                    }
                    else
                    {
                        if (d >= (cut_1 - halfGap))
                        {
                            fragColor = gapCol;
                        }
                        else
                        {
                            float2 param_35 = uv;
                            fragColor = pictureCoverRGBA(uFrom, uFromSmplr, param_35, _69);
                        }
                    }
                }
            }
        }
    }
}

fragment flair_transition_push_frag_out flair_transition_push_frag(constant FlairUniforms& _69 [[buffer(0)]], texture2d<float> uFrom [[texture(1)]], texture2d<float> uTo [[texture(2)]], sampler uFromSmplr [[sampler(1)]], sampler uToSmplr [[sampler(2)]], float4 gl_FragCoord [[position]])
{
    flair_transition_push_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1006;
    if (_69.flair_flipY > 0.5)
    {
        _1006 = _69.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1006 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1006);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _69, uFrom, uFromSmplr, uTo, uToSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

