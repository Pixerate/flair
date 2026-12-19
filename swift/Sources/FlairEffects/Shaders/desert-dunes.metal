// flair-metal-hash: 6177aacf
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
    float3 uSkyTop;
    float3 uSkyHorizon;
    float3 uSunColor;
    float3 uSandLight;
    packed_float3 uSandShadow;
    float uSunElevation;
    float uRidgeSharpness;
    float uWindSpeed;
    float uWisps;
    float uHaze;
};

struct flair_desert_dunes_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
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
float duneProfile(thread const float& x, thread const float& seed, thread const float& sharp)
{
    float2 param = float2(x * 0.449999988079071044921875, seed);
    float w = vnoise(param) * 1.39999997615814208984375;
    float2 param_1 = float2((x * 0.85000002384185791015625) + (w * 0.5), seed + 3.7000000476837158203125);
    float r1 = 1.0 - abs((vnoise(param_1) * 2.0) - 1.0);
    float2 param_2 = float2((x * 1.89999997615814208984375) - (w * 0.300000011920928955078125), seed + 9.1000003814697265625);
    float r2 = 1.0 - abs((vnoise(param_2) * 2.0) - 1.0);
    return (powr(fast::clamp(r1, 0.0, 1.0), sharp) * 0.7200000286102294921875) + (powr(fast::clamp(r2, 0.0, 1.0), sharp * 0.85000002384185791015625) * 0.2800000011920928955078125);
}

static inline __attribute__((always_inline))
float fbm(thread float2& p, thread const int& octaves)
{
    float sum = 0.0;
    float amp = 0.5;
    float2x2 turn = float2x2(float2(0.800000011920928955078125, 0.60000002384185791015625), float2(-0.60000002384185791015625, 0.800000011920928955078125));
    for (int i = 0; i < 8; i++)
    {
        if (i >= octaves)
        {
            break;
        }
        float2 param = p;
        sum += (amp * vnoise(param));
        p = ((turn * p) * 2.019999980926513671875) + float2(17.0);
        amp *= 0.5;
    }
    return sum;
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _281)
{
    float2 uv = fragCoord / float2(_281.iResolution[0], _281.iResolution[1]);
    float x = (fragCoord.x - (0.5 * _281.iResolution[0u])) / _281.iResolution[1u];
    float px = 1.0 / _281.iResolution[1u];
    float t = _281.iTime * _281.uWindSpeed;
    float3 col = mix(_281.uSkyHorizon, _281.uSkyTop, float3(powr(fast::clamp(uv.y, 0.0, 1.0), 0.62000000476837158203125)));
    float2 sunPos = float2(0.319999992847442626953125, 0.439999997615814208984375 + (_281.uSunElevation * 0.519999980926513671875));
    float sd = length(float2(x, uv.y) - sunPos);
    float sunDisc = smoothstep(0.03599999845027923583984375, 0.0309999994933605194091796875, sd) * smoothstep(-0.0500000007450580596923828125, 0.0500000007450580596923828125, _281.uSunElevation);
    float sunGlow = (exp((-sd) * 4.5) * 0.4199999868869781494140625) + (exp((-sd) * 14.0) * 0.3499999940395355224609375);
    col += (_281.uSunColor * ((sunDisc * 1.7999999523162841796875) + sunGlow));
    float skyLum = dot(_281.uSkyTop, float3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625));
    float night = (1.0 - smoothstep(0.0599999986588954925537109375, 0.25, skyLum)) * smoothstep(0.449999988079071044921875, 0.85000002384185791015625, uv.y);
    if (night > 0.001000000047497451305389404296875)
    {
        float2 starGrid = float2(x, uv.y) * 95.0;
        float2 sid = floor(starGrid);
        float2 sf = fract(starGrid) - float2(0.5);
        float2 param = sid;
        float2 rnd = hash22(param);
        float star = smoothstep(0.14000000059604644775390625, 0.0199999995529651641845703125, length(sf - ((rnd - float2(0.5)) * 0.64999997615814208984375)));
        float twinkle = 0.64999997615814208984375 + (0.3499999940395355224609375 * sin((_281.iTime * 1.7999999523162841796875) + (rnd.x * 40.0)));
        star *= ((step(0.920000016689300537109375, rnd.y) * twinkle) * night);
        col += (float3(0.89999997615814208984375, 0.939999997615814208984375, 1.0) * star);
    }
    float3 hazeCol = mix(_281.uSkyHorizon, _281.uSunColor, float3(0.20000000298023223876953125 * exp((-abs(x - sunPos.x)) * 2.0)));
    for (int i = 0; i < 6; i++)
    {
        float fi = float(i);
        float depth = fi / 5.0;
        float seed = (fi * 17.299999237060546875) + 2.099999904632568359375;
        float scale = mix(2.7999999523162841796875, 0.85000002384185791015625, depth);
        float qx = (x * scale) + (fi * 1.89999997615814208984375);
        float amp = mix(0.07500000298023223876953125, 0.189999997615814208984375, powr(depth, 0.89999997615814208984375));
        float baseY = mix(0.430000007152557373046875, 0.039999999105930328369140625, powr(depth, 0.87999999523162841796875));
        float param_1 = qx;
        float param_2 = seed;
        float param_3 = _281.uRidgeSharpness;
        float prof = duneProfile(param_1, param_2, param_3);
        float h = baseY + (prof * amp);
        bool _544 = _281.uWisps > 0.001000000047497451305389404296875;
        bool _553;
        if (_544)
        {
            _553 = uv.y > (h - 0.006000000052154064178466796875);
        }
        else
        {
            _553 = _544;
        }
        bool _562;
        if (_553)
        {
            _562 = uv.y < (h + 0.064999997615814208984375);
        }
        else
        {
            _562 = _553;
        }
        if (_562)
        {
            float dyWisp = fast::max(uv.y - h, 0.0);
            float2 wq = float2((qx * 1.60000002384185791015625) - (t * (1.10000002384185791015625 + (depth * 0.60000002384185791015625))), (dyWisp * 18.0) + (fi * 3.099999904632568359375));
            float2 param_4 = wq;
            int param_5 = 3;
            float _595 = fbm(param_4, param_5);
            float wispNoise = _595;
            float wisp = ((smoothstep(0.439999997615814208984375, 0.819999992847442626953125, wispNoise) * exp((-dyWisp) / (0.01400000043213367462158203125 + (0.02199999988079071044921875 * depth)))) * smoothstep(-0.0040000001899898052215576171875, 0.0030000000260770320892333984375, uv.y - h)) * smoothstep(0.25, 0.7799999713897705078125, prof);
            float3 wispCol = mix(_281.uSandLight, _281.uSunColor, float3(0.449999988079071044921875));
            wispCol = mix(wispCol, hazeCol, float3((powr(1.0 - depth, 1.60000002384185791015625) * _281.uHaze) * 0.64999997615814208984375));
            col = mix(col, wispCol, float3(fast::clamp((wisp * _281.uWisps) * 0.75, 0.0, 1.0)));
        }
        float mask = smoothstep(h + (px * 1.2000000476837158203125), h - (px * 1.2000000476837158203125), uv.y);
        if (mask > 0.001000000047497451305389404296875)
        {
            float dy = fast::max(h - uv.y, 0.0) / amp;
            float spineShift = dy * 1.0499999523162841796875;
            float param_6 = qx - spineShift;
            float param_7 = seed;
            float param_8 = _281.uRidgeSharpness;
            float pA = duneProfile(param_6, param_7, param_8);
            float param_9 = (qx - spineShift) + 0.0599999986588954925537109375;
            float param_10 = seed;
            float param_11 = _281.uRidgeSharpness;
            float pB = duneProfile(param_9, param_10, param_11);
            float faceSlope = (pA - pB) / 0.0599999986588954925537109375;
            float lit = smoothstep(-0.180000007152557373046875, 0.2199999988079071044921875, faceSlope);
            float sunBoost = mix(0.64999997615814208984375, 1.14999997615814208984375, fast::clamp(_281.uSunElevation + 0.20000000298023223876953125, 0.0, 1.0));
            float3 shadowCol = mix(float3(_281.uSandShadow), (float3(_281.uSandShadow) * 0.64999997615814208984375) + (_281.uSkyTop * 0.20000000298023223876953125), float3(0.25));
            float3 duneCol = mix(shadowCol, _281.uSandLight * sunBoost, float3(lit));
            if (depth > 0.25)
            {
                float2 param_12 = float2(qx * 7.0, dy * 7.0);
                float ripple = sin(((qx * 52.0) + (dy * 34.0)) + (vnoise(param_12) * 3.0));
                duneCol += ((((_281.uSandLight * ripple) * 0.02500000037252902984619140625) * depth) * lit);
            }
            float crestRim = exp((-dy) * 22.0) * (0.180000007152557373046875 + (0.2199999988079071044921875 * lit));
            duneCol += ((_281.uSunColor * crestRim) * 0.3499999940395355224609375);
            float layerHaze = (powr(1.0 - depth, 1.5499999523162841796875) * _281.uHaze) * 0.85000002384185791015625;
            duneCol = mix(duneCol, hazeCol, float3(layerHaze));
            col = mix(col, duneCol, float3(mask));
        }
    }
    fragColor = float4(fast::clamp(col, float3(0.0), float3(1.0)), 1.0);
}

fragment flair_desert_dunes_frag_out flair_desert_dunes_frag(constant FlairUniforms& _281 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_desert_dunes_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _838;
    if (_281.flair_flipY > 0.5)
    {
        _838 = _281.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _838 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _838);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _281);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

