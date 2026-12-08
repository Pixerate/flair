// flair-metal-hash: 6a91fcf9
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
    float g = fast::clamp(_69.uGap, 0.0, 0.100000001490116119384765625);
    float2 axis = select(float2(0.0, 1.0), float2(1.0, 0.0), bool2(_69.uDirection < 2));
    float4 gapCol = float4(_69.uGapColor, 1.0);
    if (_69.uMode == 0)
    {
        float shift = t * (1.0 + g);
        bool _479 = _69.uDirection == 0;
        bool _487;
        if (!_479)
        {
            _487 = _69.uDirection == 3;
        }
        else
        {
            _487 = _479;
        }
        if (_487)
        {
            float _494;
            if (_69.uDirection == 0)
            {
                _494 = uv.x;
            }
            else
            {
                _494 = uv.y;
            }
            float coord = _494;
            float seamA = 1.0 - shift;
            float seamB = seamA + g;
            bool _512 = coord < seamA;
            bool _522;
            if (!_512)
            {
                _522 = (t == 0.0) && (coord <= seamA);
            }
            else
            {
                _522 = _512;
            }
            if (_522)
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
            float _562;
            if (_69.uDirection == 1)
            {
                _562 = uv.x;
            }
            else
            {
                _562 = uv.y;
            }
            float coord_1 = _562;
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
                bool _597 = coord_1 < seamA_1;
                bool _607;
                if (_597)
                {
                    _607 = !((t == 0.0) && (coord_1 >= seamA_1));
                }
                else
                {
                    _607 = _597;
                }
                if (_607)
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
            bool _631 = _69.uDirection == 0;
            bool _638;
            if (!_631)
            {
                _638 = _69.uDirection == 3;
            }
            else
            {
                _638 = _631;
            }
            if (_638)
            {
                float _645;
                if (_69.uDirection == 0)
                {
                    _645 = uv.x;
                }
                else
                {
                    _645 = uv.y;
                }
                float coord_2 = _645;
                float edge = 1.0 - t;
                if ((t > 0.0) && (coord_2 >= edge))
                {
                    float2 param_12 = uv - (axis * edge);
                    float2 param_13 = axis;
                    float param_14 = blurLen;
                    fragColor = pushSample(uTo, uToSmplr, param_12, param_13, param_14, _69);
                }
                else
                {
                    bool _684 = ((g > 0.0) && (t > 0.0)) && (t < 1.0);
                    bool _692;
                    if (_684)
                    {
                        _692 = coord_2 >= (edge - g);
                    }
                    else
                    {
                        _692 = _684;
                    }
                    if (_692)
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
                float edge_1 = t;
                if ((t > 0.0) && (coord_3 < edge_1))
                {
                    float2 param_16 = uv + (axis * (1.0 - edge_1));
                    float2 param_17 = axis;
                    float param_18 = blurLen;
                    fragColor = pushSample(uTo, uToSmplr, param_16, param_17, param_18, _69);
                }
                else
                {
                    bool _744 = ((g > 0.0) && (t > 0.0)) && (t < 1.0);
                    bool _752;
                    if (_744)
                    {
                        _752 = coord_3 < (edge_1 + g);
                    }
                    else
                    {
                        _752 = _744;
                    }
                    if (_752)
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
                bool _768 = _69.uDirection == 0;
                bool _775;
                if (!_768)
                {
                    _775 = _69.uDirection == 3;
                }
                else
                {
                    _775 = _768;
                }
                if (_775)
                {
                    float _782;
                    if (_69.uDirection == 0)
                    {
                        _782 = uv.x;
                    }
                    else
                    {
                        _782 = uv.y;
                    }
                    float coord_4 = _782;
                    float edge_2 = 1.0 - t;
                    if ((t == 0.0) || (coord_4 < edge_2))
                    {
                        float2 param_20 = uv + (axis * t);
                        float2 param_21 = axis;
                        float param_22 = blurLen;
                        fragColor = pushSample(uFrom, uFromSmplr, param_20, param_21, param_22, _69);
                    }
                    else
                    {
                        bool _818 = (g > 0.0) && (t < 1.0);
                        bool _826;
                        if (_818)
                        {
                            _826 = coord_4 < (edge_2 + g);
                        }
                        else
                        {
                            _826 = _818;
                        }
                        if (_826)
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
                    float _839;
                    if (_69.uDirection == 1)
                    {
                        _839 = uv.x;
                    }
                    else
                    {
                        _839 = uv.y;
                    }
                    float coord_5 = _839;
                    float edge_3 = t;
                    if ((t == 0.0) || (coord_5 >= edge_3))
                    {
                        float2 param_24 = uv - (axis * t);
                        float2 param_25 = axis;
                        float param_26 = blurLen;
                        fragColor = pushSample(uFrom, uFromSmplr, param_24, param_25, param_26, _69);
                    }
                    else
                    {
                        bool _874 = (g > 0.0) && (t < 1.0);
                        bool _882;
                        if (_874)
                        {
                            _882 = coord_5 >= (edge_3 - g);
                        }
                        else
                        {
                            _882 = _874;
                        }
                        if (_882)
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
                bool _899 = _69.uDirection == 0;
                bool _906;
                if (!_899)
                {
                    _906 = _69.uDirection == 2;
                }
                else
                {
                    _906 = _899;
                }
                bool open = _906;
                float2 splitAxis = select(float2(0.0, 1.0), float2(1.0, 0.0), bool2(horiz));
                float _913;
                if (horiz)
                {
                    _913 = uv.x;
                }
                else
                {
                    _913 = uv.y;
                }
                float c = _913;
                float d = abs(c - 0.5);
                float side = (c < 0.5) ? 1.0 : (-1.0);
                float halfGap = g * 0.5;
                if (open)
                {
                    float cut = t * 0.5;
                    if (d < cut)
                    {
                        float2 param_28 = uv;
                        fragColor = pictureCoverRGBA(uTo, uToSmplr, param_28, _69);
                    }
                    else
                    {
                        bool _956 = ((g > 0.0) && (t > 0.0)) && (t < 1.0);
                        bool _964;
                        if (_956)
                        {
                            _964 = d < (cut + halfGap);
                        }
                        else
                        {
                            _964 = _956;
                        }
                        if (_964)
                        {
                            fragColor = gapCol;
                        }
                        else
                        {
                            float2 param_29 = uv + (splitAxis * (side * cut));
                            float2 param_30 = splitAxis;
                            float param_31 = blurLen * 0.5;
                            fragColor = pushSample(uFrom, uFromSmplr, param_29, param_30, param_31, _69);
                        }
                    }
                }
                else
                {
                    float cut_1 = 0.5 * (1.0 - t);
                    if ((t > 0.0) && (d >= cut_1))
                    {
                        float2 param_32 = uv + (splitAxis * (side * cut_1));
                        float2 param_33 = splitAxis;
                        float param_34 = blurLen * 0.5;
                        fragColor = pushSample(uTo, uToSmplr, param_32, param_33, param_34, _69);
                    }
                    else
                    {
                        bool _1018 = ((g > 0.0) && (t > 0.0)) && (t < 1.0);
                        bool _1026;
                        if (_1018)
                        {
                            _1026 = d >= (cut_1 - halfGap);
                        }
                        else
                        {
                            _1026 = _1018;
                        }
                        if (_1026)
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
    float _1046;
    if (_69.flair_flipY > 0.5)
    {
        _1046 = _69.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1046 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1046);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _69, uFrom, uFromSmplr, uTo, uToSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

