// flair-metal-hash: dbb01ccf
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
    float3 uPaint;
    float3 uAccent;
    packed_float3 uBackground;
    float uBackgroundAlpha;
    float uSize;
    float uOverspray;
    float uDrips;
    float uBridges;
    uint uAnimate;
    float uProgress;
};

struct flair_stencil_spray_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float letters(thread const float2& p, texture2d<float> uText, sampler uTextSmplr, constant FlairUniforms& _236)
{
    float2 size = float2(int2(uText.get_width(), uText.get_height()));
    float aspect = size.x / fast::max(size.y, 1.0);
    float frame = _236.iResolution[0u] / _236.iResolution[1u];
    float h = fast::min(_236.uSize, (frame * _236.uSize) / aspect);
    float2 uv = (p / float2(h * aspect, h)) + float2(0.5);
    bool _266 = uv.x < 0.0;
    bool _273;
    if (!_266)
    {
        _273 = uv.x > 1.0;
    }
    else
    {
        _273 = _266;
    }
    bool _280;
    if (!_273)
    {
        _280 = uv.y < 0.0;
    }
    else
    {
        _280 = _273;
    }
    bool _287;
    if (!_280)
    {
        _287 = uv.y > 1.0;
    }
    else
    {
        _287 = _280;
    }
    if (_287)
    {
        return 0.0;
    }
    return uText.sample(uTextSmplr, uv).w;
}

static inline __attribute__((always_inline))
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
}

static inline __attribute__((always_inline))
float stencilMask(thread const float2& p, texture2d<float> uText, sampler uTextSmplr, constant FlairUniforms& _236)
{
    float2 param = p;
    float m = letters(param, uText, uTextSmplr, _236);
    bool _304 = m <= 0.001000000047497451305389404296875;
    bool _312;
    if (!_304)
    {
        _312 = _236.uBridges <= 0.001000000047497451305389404296875;
    }
    else
    {
        _312 = _304;
    }
    if (_312)
    {
        return m;
    }
    float cell = floor(p.x * 11.0);
    float fx = fract(p.x * 11.0);
    float2 param_1 = float2(cell, 4.69999980926513671875);
    float cut = step(0.3499999940395355224609375, hash12(param_1));
    float gap = smoothstep(0.0, 0.0599999986588954925537109375 * _236.uBridges, abs(fx - 0.5)) + (1.0 - cut);
    return m * fast::clamp(gap, 0.0, 1.0);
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
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, texture2d<float> uText, sampler uTextSmplr, constant FlairUniforms& _236)
{
    float2 p = (fragCoord - (float2(_236.iResolution[0], _236.iResolution[1]) * 0.5)) / float2(_236.iResolution[1u]);
    float aspect = _236.iResolution[0u] / _236.iResolution[1u];
    float cyc = fract(_236.iTime / 5.0);
    float _384;
    if (_236.uAnimate != 0u)
    {
        _384 = smoothstep(0.039999999105930328369140625, 0.4600000083446502685546875, cyc);
    }
    else
    {
        _384 = _236.uProgress;
    }
    float prog = _384;
    float _400;
    if (_236.uAnimate != 0u)
    {
        _400 = 1.0 - smoothstep(0.86000001430511474609375, 1.0, cyc);
    }
    else
    {
        _400 = 1.0;
    }
    float fadeOut = _400;
    float sweepX = mix((-0.75) * aspect, 0.75 * aspect, prog);
    float swept = smoothstep(sweepX + 0.14000000059604644775390625, sweepX - 0.0599999986588954925537109375, p.x);
    float2 param = p;
    float mainMask = stencilMask(param, uText, uTextSmplr, _236);
    float2 param_1 = p - float2(0.01400000043213367462158203125, -0.01400000043213367462158203125);
    float shadowMask = stencilMask(param_1, uText, uTextSmplr, _236);
    float2 param_2 = fragCoord + float2(3.099999904632568359375);
    float sprayDot = hash12(param_2);
    float2 param_3 = (p * 18.0) + float2(2.2999999523162841796875);
    int param_4 = 3;
    float _456 = fbm(param_3, param_4);
    float sprayCloud = _456;
    float halo = 0.0;
    for (int i = 0; i < 8; i++)
    {
        float a = float(i) * 0.785398006439208984375;
        float2 param_5 = p + (float2(cos(a), sin(a)) * 0.026000000536441802978515625);
        float2 param_6 = p + (float2(cos(a), sin(a)) * 0.0599999986588954925537109375);
        halo += ((letters(param_5, uText, uTextSmplr, _236) * 0.64999997615814208984375) + (letters(param_6, uText, uTextSmplr, _236) * 0.3499999940395355224609375));
    }
    halo /= 8.0;
    float mist = fast::clamp(((halo - (mainMask * 0.60000002384185791015625)) * _236.uOverspray) * 1.39999997615814208984375, 0.0, 1.0);
    float mistSpeckle = smoothstep(0.3499999940395355224609375, 0.89999997615814208984375, sprayCloud) * step(0.319999992847442626953125, sprayDot);
    float mistAlpha = (mist * (0.2800000011920928955078125 + (0.7200000286102294921875 * mistSpeckle))) * swept;
    float bodyGran = 0.7200000286102294921875 + ((0.2800000011920928955078125 * smoothstep(0.1500000059604644775390625, 0.85000002384185791015625, sprayCloud)) * (0.64999997615814208984375 + (0.3499999940395355224609375 * sprayDot)));
    float mainAlpha = fast::clamp((mainMask * bodyGran) * swept, 0.0, 1.0);
    float shadowAlpha = fast::clamp((((shadowMask * (1.0 - (mainMask * 0.75))) * bodyGran) * swept) * 0.85000002384185791015625, 0.0, 1.0);
    float dripAlpha = 0.0;
    if (_236.uDrips > 0.00999999977648258209228515625)
    {
        float colId = floor(p.x * 28.0);
        float2 param_7 = float2(colId, 7.900000095367431640625);
        float2 hd = hash22(param_7);
        if (hd.x < (_236.uDrips * 0.64999997615814208984375))
        {
            float cx = ((colId + 0.25) + (0.5 * hd.y)) / 28.0;
            float dx = abs(p.x - cx);
            float w = 0.002799999900162220001220703125 + (0.0024999999441206455230712890625 * hd.x);
            if (dx < (w * 1.7999999523162841796875))
            {
                float _624;
                if (_236.uAnimate != 0u)
                {
                    _624 = smoothstep(0.2199999988079071044921875, 0.7599999904632568359375, cyc);
                }
                else
                {
                    _624 = _236.uProgress;
                }
                float runProg = _624;
                float len = ((0.039999999105930328369140625 + (0.14000000059604644775390625 * hd.y)) * _236.uDrips) * runProg;
                float2 param_8 = float2(cx, p.y + (len * 0.449999988079071044921875));
                float aboveA = letters(param_8, uText, uTextSmplr, _236);
                float2 param_9 = float2(cx, p.y + (len * 0.89999997615814208984375));
                float aboveB = letters(param_9, uText, uTextSmplr, _236);
                float source = fast::max(aboveA, aboveB);
                float tip = 1.0 - smoothstep(0.0, w, dx);
                dripAlpha = ((source * (1.0 - mainMask)) * tip) * 0.89999997615814208984375;
            }
        }
    }
    float3 paintCol = _236.uPaint * (0.89999997615814208984375 + (0.14000000059604644775390625 * sprayCloud));
    float inkA = fast::clamp(fast::max(fast::max(mainAlpha, dripAlpha), fast::max(shadowAlpha, mistAlpha)), 0.0, 1.0) * fadeOut;
    float3 inkRgb = mix(_236.uAccent, paintCol, float3(fast::clamp(fast::max(mainAlpha, fast::max(dripAlpha, mistAlpha * 0.85000002384185791015625)) / fast::max(((shadowAlpha + mainAlpha) + dripAlpha) + mistAlpha, 9.9999997473787516355514526367188e-05), 0.0, 1.0)));
    float2 param_10 = p * 14.0;
    int param_11 = 3;
    float _731 = fbm(param_10, param_11);
    float2 param_12 = fragCoord;
    float wallNoise = (_731 * 0.07999999821186065673828125) + ((hash12(param_12) - 0.5) * 0.039999999105930328369140625);
    float3 wall = fast::clamp(float3(_236.uBackground) * (0.959999978542327880859375 + wallNoise), float3(0.0), float3(1.0));
    float outA = mix(inkA, 1.0, _236.uBackgroundAlpha);
    float3 outRgb = mix(inkRgb, mix(wall, inkRgb, float3(inkA)), float3(_236.uBackgroundAlpha));
    fragColor = float4(outRgb, outA);
}

fragment flair_stencil_spray_frag_out flair_stencil_spray_frag(constant FlairUniforms& _236 [[buffer(0)]], texture2d<float> uText [[texture(1)]], sampler uTextSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_stencil_spray_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _786;
    if (_236.flair_flipY > 0.5)
    {
        _786 = _236.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _786 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _786);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, uText, uTextSmplr, _236);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

