// flair-metal-hash: 3c3fab41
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
    float uAmount;
    float uExposure;
    float uTemperature;
    float uTint;
    float uContrast;
    float uShoulder;
    float3 uLift;
    float3 uGamma;
    packed_float3 uGain;
    float uFade;
    float uSaturation;
    float uVibrance;
    float uGreenHue;
    float uGreenSat;
    float uBlueHue;
    float uBlueSat;
    float3 uShadowTone;
    packed_float3 uHighlightTone;
    float uSplit;
    float uSplitBalance;
    float uSkinProtect;
    char _m34_pad[8];
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_colour_grade_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _110)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_110.uBackdrop) * _110.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_110.uBackdropAlpha * (1.0 - s.w));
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
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _110)
{
    float4 _252;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _252 = overBackdrop(param, _110);
    }
    else
    {
        float2 param_1 = fract(uv);
        _252 = float4(testCard(param_1), 1.0);
    }
    return _252;
}

static inline __attribute__((always_inline))
float3 srgbToLinear(thread float3& c)
{
    c = fast::max(c, float3(0.0));
    return mix(c / float3(12.9200000762939453125), powr((c + float3(0.054999999701976776123046875)) / float3(1.05499994754791259765625), float3(2.400000095367431640625)), step(float3(0.040449999272823333740234375), c));
}

static inline __attribute__((always_inline))
float3 linearToSrgb(thread float3& c)
{
    c = fast::max(c, float3(0.0));
    return mix(c * 12.9200000762939453125, (powr(c, float3(0.4166666567325592041015625)) * 1.05499994754791259765625) - float3(0.054999999701976776123046875), step(float3(0.003130800090730190277099609375), c));
}

static inline __attribute__((always_inline))
float3 linearToOklab(thread const float3& c)
{
    float3 lms = float3x3(float3(0.4122214615345001220703125, 0.21190349757671356201171875, 0.0883024632930755615234375), float3(0.536332547664642333984375, 0.680699527263641357421875, 0.28171885013580322265625), float3(0.0514459945261478424072265625, 0.10739696025848388671875, 0.629978716373443603515625)) * c;
    lms = sign(lms) * powr(abs(lms), float3(0.3333333432674407958984375));
    return float3x3(float3(0.2104542553424835205078125, 1.9779984951019287109375, 0.025904037058353424072265625), float3(0.793617784976959228515625, -2.428592205047607421875, 0.782771766185760498046875), float3(-0.004072046838700771331787109375, 0.4505937099456787109375, -0.8086757659912109375)) * lms;
}

static inline __attribute__((always_inline))
float hueBand(thread const float& h, thread const float& centre, thread const float& width)
{
    float d = abs(mod((h - centre) + 3.1415927410125732421875, 6.283185482025146484375) - 3.1415927410125732421875);
    float t = fast::clamp(1.0 - (d / width), 0.0, 1.0);
    return (t * t) * (3.0 - (2.0 * t));
}

static inline __attribute__((always_inline))
float2 toneDirection(thread const float3& tone)
{
    float3 param = tone;
    float3 _422 = srgbToLinear(param);
    float3 param_1 = _422;
    float2 ab = linearToOklab(param_1).yz;
    float len = length(ab);
    float2 _432;
    if (len > 0.001000000047497451305389404296875)
    {
        _432 = (ab / float2(len)) * 0.100000001490116119384765625;
    }
    else
    {
        _432 = float2(0.0);
    }
    return _432;
}

static inline __attribute__((always_inline))
float3 oklabToLinear(thread const float3& lab)
{
    float3 lms = float3x3(float3(1.0), float3(0.3963377773761749267578125, -0.1055613458156585693359375, -0.089484177529811859130859375), float3(0.21580375730991363525390625, -0.06385417282581329345703125, -1.2914855480194091796875)) * lab;
    return float3x3(float3(4.076741695404052734375, -1.26843798160552978515625, -0.0041960864327847957611083984375), float3(-3.30771160125732421875, 2.60975742340087890625, -0.70341861248016357421875), float3(0.2309699356555938720703125, -0.341319382190704345703125, 1.7076146602630615234375)) * ((lms * lms) * lms);
}

static inline __attribute__((always_inline))
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _110, texture2d<float> uImage, sampler uImageSmplr)
{
    float2 uv = fragCoord / float2(_110.iResolution[0], _110.iResolution[1]);
    float2 param = uv;
    float4 pic = pictureRGBA(uImage, uImageSmplr, param, _110);
    float3 source = fast::clamp(pic.xyz, float3(0.0), float3(1.0));
    float3 param_1 = source;
    float3 _466 = srgbToLinear(param_1);
    float3 lin = _466 * exp2(_110.uExposure);
    float3 wb = float3(exp2(0.1500000059604644775390625 * _110.uTemperature), exp2((-0.20000000298023223876953125) * _110.uTint), exp2((-0.449999988079071044921875) * _110.uTemperature));
    float whiteLum = dot(float3x3(float3(4.076741695404052734375, -1.26843798160552978515625, -0.0041960864327847957611083984375), float3(-3.30771160125732421875, 2.60975742340087890625, -0.70341861248016357421875), float3(0.2309699356555938720703125, -0.341319382190704345703125, 1.7076146602630615234375)) * wb, float3(0.2125999927520751953125, 0.715200006961822509765625, 0.072200000286102294921875));
    lin = (float3x3(float3(4.076741695404052734375, -1.26843798160552978515625, -0.0041960864327847957611083984375), float3(-3.30771160125732421875, 2.60975742340087890625, -0.70341861248016357421875), float3(0.2309699356555938720703125, -0.341319382190704345703125, 1.7076146602630615234375)) * ((float3x3(float3(0.4122214615345001220703125, 0.21190349757671356201171875, 0.0883024632930755615234375), float3(0.536332547664642333984375, 0.680699527263641357421875, 0.28171885013580322265625), float3(0.0514459945261478424072265625, 0.10739696025848388671875, 0.629978716373443603515625)) * lin) * wb)) / float3(whiteLum);
    lin = powr(fast::max(lin, float3(0.0)) / float3(0.180000007152557373046875), float3(_110.uContrast)) * 0.180000007152557373046875;
    float knee = 1.0 - (0.75 * _110.uShoulder);
    if (_110.uShoulder > 0.0)
    {
        float span = 1.0 - knee;
        float3 over = fast::max(lin - float3(knee), float3(0.0));
        lin = mix(lin, float3(knee) + ((float3(1.0) - exp((-over) / float3(span))) * span), step(float3(knee), lin));
    }
    float3 param_2 = lin;
    float3 _562 = linearToSrgb(param_2);
    float3 d = fast::clamp(_562, float3(0.0), float3(1.0));
    d = powr(fast::max(float3(_110.uGain) * (d + (_110.uLift * (float3(1.0) - d))), float3(0.0)), float3(1.0) / _110.uGamma);
    float black = 0.2199999988079071044921875 * _110.uFade;
    d = float3(black) + (d * ((1.0 - black) - (0.0599999986588954925537109375 * _110.uFade)));
    float3 param_3 = d;
    float3 _607 = srgbToLinear(param_3);
    float3 param_4 = _607;
    float3 lab = linearToOklab(param_4);
    float2 primaryAB = lab.yz;
    float chroma = length(lab.yz);
    float _621;
    if (chroma > 9.9999999747524270787835121154785e-07)
    {
        _621 = precise::atan2(lab.z, lab.y);
    }
    else
    {
        _621 = 0.0;
    }
    float hue = _621;
    float colourful = smoothstep(0.00999999977648258209228515625, 0.0500000007450580596923828125, chroma);
    float param_5 = hue;
    float param_6 = 2.2999999523162841796875;
    float param_7 = 0.75;
    float greens = hueBand(param_5, param_6, param_7) * colourful;
    float param_8 = hue;
    float param_9 = 4.400000095367431640625;
    float param_10 = 0.699999988079071044921875;
    float blues = hueBand(param_8, param_9, param_10) * colourful;
    float param_11 = hue;
    float param_12 = 0.949999988079071044921875;
    float param_13 = 0.449999988079071044921875;
    float skin = (hueBand(param_11, param_12, param_13) * colourful) * (1.0 - smoothstep(0.119999997317790985107421875, 0.20000000298023223876953125, chroma));
    hue += (0.699999988079071044921875 * ((_110.uGreenHue * greens) + (_110.uBlueHue * blues)));
    chroma *= fast::max((1.0 + (_110.uGreenSat * greens)) + (_110.uBlueSat * blues), 0.0);
    chroma *= (_110.uSaturation * fast::max(1.0 + (_110.uVibrance * (1.0 - smoothstep(0.0, 0.180000007152557373046875, chroma))), 0.0));
    float2 _719 = float2(cos(hue), sin(hue)) * chroma;
    lab.y = _719.x;
    lab.z = _719.y;
    float pivot = fast::clamp(0.5 + (0.300000011920928955078125 * _110.uSplitBalance), 0.0500000007450580596923828125, 0.949999988079071044921875);
    float shadows = 1.0 - smoothstep(0.0, pivot, lab.x);
    float highlights = smoothstep(pivot, 1.0, lab.x);
    float3 param_14 = _110.uShadowTone;
    float3 param_15 = float3(_110.uHighlightTone);
    float3 _762 = lab;
    float2 _764 = _762.yz + (((toneDirection(param_14) * shadows) + (toneDirection(param_15) * highlights)) * _110.uSplit);
    lab.y = _764.x;
    lab.z = _764.y;
    float3 _769 = lab;
    float2 _782 = mix(_769.yz, primaryAB * fast::min(_110.uSaturation, 1.0), float2(skin * _110.uSkinProtect));
    lab.y = _782.x;
    lab.z = _782.y;
    float3 param_16 = lab;
    float3 param_17 = oklabToLinear(param_16);
    float3 _792 = linearToSrgb(param_17);
    float3 graded = fast::clamp(_792, float3(0.0), float3(1.0));
    float3 col = mix(source, graded, float3(_110.uAmount));
    float2 param_18 = fragCoord;
    col += float3((hash12(param_18) - 0.5) / 255.0);
    fragColor = float4(col, pic.w);
}

fragment flair_colour_grade_frag_out flair_colour_grade_frag(constant FlairUniforms& _110 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], sampler uImageSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_colour_grade_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _832;
    if (_110.flair_flipY > 0.5)
    {
        _832 = _110.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _832 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _832);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _110, uImage, uImageSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

