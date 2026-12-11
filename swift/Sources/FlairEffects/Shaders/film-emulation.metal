// flair-metal-hash: cc85feb3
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
    float uAmount;
    float uExposure;
    float uContrast;
    float3 uLayerContrast;
    packed_float3 uLayerBalance;
    float uToe;
    float uShoulder;
    float uBlack;
    float uWhite;
    float uDyeCoupling;
    float uSaturation;
    char _m24_pad[12];
    packed_float3 uMonoFilter;
    float uHalation;
    float uHalationRadius;
    char _m27_pad[12];
    packed_float3 uHalationColor;
    float uGrain;
    float uGrainSize;
    float uGrainColour;
    uint uGrainMoves;
    char _m32_pad[4];
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_film_emulation_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _172)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_172.uBackdrop) * _172.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_172.uBackdropAlpha * (1.0 - s.w));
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
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _172)
{
    float4 _313;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _313 = overBackdrop(param, _172);
    }
    else
    {
        float2 param_1 = fract(uv);
        _313 = float4(testCard(param_1), 1.0);
    }
    return _313;
}

static inline __attribute__((always_inline))
float3 srgbToLinear(thread float3& c)
{
    c = fast::max(c, float3(0.0));
    return mix(c / float3(12.9200000762939453125), powr((c + float3(0.054999999701976776123046875)) / float3(1.05499994754791259765625), float3(2.400000095367431640625)), step(float3(0.040449999272823333740234375), c));
}

static inline __attribute__((always_inline))
float3 picture(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _172)
{
    float2 param = uv;
    return pictureRGBA(tex, texSmplr, param, _172).xyz;
}

static inline __attribute__((always_inline))
float3 linearToSrgb(thread float3& c)
{
    c = fast::max(c, float3(0.0));
    return mix(c * 12.9200000762939453125, (powr(c, float3(0.4166666567325592041015625)) * 1.05499994754791259765625) - float3(0.054999999701976776123046875), step(float3(0.003130800090730190277099609375), c));
}

static inline __attribute__((always_inline))
float3 filmCurve(thread const float3& stops, thread const float3& gamma, thread const float& black, thread const float& white, thread const float& toe, thread const float& shoulder)
{
    float3 x = exp2(stops * gamma) * 0.180000007152557373046875;
    x /= powr(float3(1.0) + powr(x, float3(shoulder)), float3(1.0 / shoulder));
    x = (x * x) / (x + float3(toe));
    float3 param = x;
    float3 _415 = linearToSrgb(param);
    return float3(black) + (fast::clamp(_415, float3(0.0), float3(1.0)) * (white - black));
}

static inline __attribute__((always_inline))
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
}

static inline __attribute__((always_inline))
float vnoise(thread const float2& p)
{
    float2 i = floor(p);
    float2 f = fract(p);
    float2 u = (f * f) * (float2(3.0) - (f * 2.0));
    float2 param = i;
    float a = hash12(param);
    float2 param_1 = i + float2(1.0, 0.0);
    float b = hash12(param_1);
    float2 param_2 = i + float2(0.0, 1.0);
    float c = hash12(param_2);
    float2 param_3 = i + float2(1.0);
    float d = hash12(param_3);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

static inline __attribute__((always_inline))
float grain(thread const float2& p, thread const float& seed)
{
    float2 o = float2(seed * 37.09999847412109375, seed * 91.6999969482421875);
    float2 param = p + o;
    float2 param_1 = ((p * 1.92999994754791259765625) + o.yx) + float2(13.0);
    return (vnoise(param) + vnoise(param_1)) - 1.0;
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _172, texture2d<float> uImage, sampler uImageSmplr)
{
    float2 uv = fragCoord / float2(_172.iResolution[0], _172.iResolution[1]);
    float2 param = uv;
    float4 pic = pictureRGBA(uImage, uImageSmplr, param, _172);
    float3 source = fast::clamp(pic.xyz, float3(0.0), float3(1.0));
    float gain = exp2(_172.uExposure);
    float3 param_1 = source;
    float3 _477 = srgbToLinear(param_1);
    float3 lin = _477 * gain;
    if (_172.uHalation > 0.0)
    {
        float2 radius = float2(_172.iResolution[1u] / fast::max(_172.iResolution[0u], 1.0), 1.0) * _172.uHalationRadius;
        float3 glow = float3(0.0);
        for (int i = 0; i < 16; i++)
        {
            float r = sqrt((float(i) + 0.5) / 16.0);
            float a = float(i) * 2.3999631404876708984375;
            float2 param_2 = uv + ((radius * r) * float2(cos(a), sin(a)));
            float3 param_3 = fast::clamp(picture(uImage, uImageSmplr, param_2, _172), float3(0.0), float3(1.0));
            float3 _540 = srgbToLinear(param_3);
            float3 tap = _540 * gain;
            float lum = dot(tap, float3(0.2125999927520751953125, 0.715200006961822509765625, 0.072200000286102294921875));
            glow += (tap * smoothstep(0.3499999940395355224609375, 1.0, lum));
        }
        float3 param_4 = float3(_172.uHalationColor);
        float3 _563 = srgbToLinear(param_4);
        lin += (((_563 * dot(glow / float3(16.0), float3(0.2125999927520751953125, 0.715200006961822509765625, 0.072200000286102294921875))) * _172.uHalation) * 1.5);
    }
    float3 param_5 = float3(_172.uMonoFilter);
    float3 _581 = srgbToLinear(param_5);
    float3 weights = float3(0.2125999927520751953125, 0.715200006961822509765625, 0.072200000286102294921875) * _581;
    float mono = dot(lin, weights) / fast::max(dot(weights, float3(1.0)), 9.9999997473787516355514526367188e-05);
    lin = fast::max(mix(float3(mono), lin, float3(_172.uSaturation)), float3(0.0));
    float3 stops = log2(fast::max(lin, float3(9.9999999747524270787835121154785e-07)) / float3(0.180000007152557373046875)) + float3(_172.uLayerBalance);
    stops += ((stops - float3(dot(stops, float3(0.3333333432674407958984375)))) * _172.uDyeCoupling);
    float3 param_6 = stops;
    float3 param_7 = _172.uLayerContrast * _172.uContrast;
    float param_8 = _172.uBlack;
    float param_9 = _172.uWhite;
    float param_10 = (0.02999999932944774627685546875 * _172.uToe) * _172.uToe;
    float param_11 = mix(8.0, 1.5, _172.uShoulder);
    float3 print = filmCurve(param_6, param_7, param_8, param_9, param_10, param_11);
    float cell = fast::max((_172.uGrainSize * _172.iResolution[1u]) / 1080.0, 1.0);
    float2 gp = fragCoord / float2(cell);
    float _681;
    if (_172.uGrainMoves != 0u)
    {
        _681 = floor(_172.iTime * 24.0);
    }
    else
    {
        _681 = 0.0;
    }
    float frame = _681;
    float2 param_12 = gp;
    float param_13 = frame;
    float lumaGrain = grain(param_12, param_13);
    float2 param_14 = gp;
    float param_15 = frame + 0.310000002384185791015625;
    float2 param_16 = gp;
    float param_17 = frame + 0.569999992847442626953125;
    float2 param_18 = gp;
    float param_19 = frame + 0.829999983310699462890625;
    float3 layers = float3(grain(param_14, param_15), grain(param_16, param_17), grain(param_18, param_19));
    float3 g = mix(float3(lumaGrain), layers, float3(_172.uGrainColour));
    print += ((g * (_172.uGrain * 0.119999997317790985107421875)) * (float3(0.20000000298023223876953125) + ((print * 3.2000000476837158203125) * (float3(1.0) - print))));
    float3 col = mix(source, fast::clamp(print, float3(0.0), float3(1.0)), float3(_172.uAmount));
    float2 param_20 = fragCoord;
    col += float3((hash12(param_20) - 0.5) / 255.0);
    fragColor = float4(col, pic.w);
}

fragment flair_film_emulation_frag_out flair_film_emulation_frag(constant FlairUniforms& _172 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], sampler uImageSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_film_emulation_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _787;
    if (_172.flair_flipY > 0.5)
    {
        _787 = _172.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _787 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _787);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _172, uImage, uImageSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

