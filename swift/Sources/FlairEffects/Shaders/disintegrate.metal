// flair-metal-hash: 808bbd8e
#pragma clang diagnostic ignored "-Wunused-variable"
#pragma clang diagnostic ignored "-Wunused-const-variable"
#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Implementation of the GLSL radians() function
template<typename T>
inline T radians(T d)
{
    return d * T(0.01745329251);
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
    packed_float3 uEmber;
    float uKey;
    float uDirection;
    float uScatter;
    float uDensity;
    float uCycle;
    uint uAnimate;
    float uProgress;
    char _m21_pad[8];
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_disintegrate_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2 fitContainUV(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _189)
{
    int2 ts = int2(tex.get_width(), tex.get_height());
    bool _333 = ts.x <= 1;
    bool _340;
    if (!_333)
    {
        _340 = ts.y <= 1;
    }
    else
    {
        _340 = _333;
    }
    bool _347;
    if (!_340)
    {
        _347 = _189.iResolution[0u] <= 0.0;
    }
    else
    {
        _347 = _340;
    }
    bool _354;
    if (!_347)
    {
        _354 = _189.iResolution[1u] <= 0.0;
    }
    else
    {
        _354 = _347;
    }
    if (_354)
    {
        return uv;
    }
    float boxAspect = _189.iResolution[0u] / _189.iResolution[1u];
    float texAspect = float(ts.x) / float(ts.y);
    float2 _377;
    if (boxAspect > texAspect)
    {
        _377 = float2(texAspect / boxAspect, 1.0);
    }
    else
    {
        _377 = float2(1.0, boxAspect / texAspect);
    }
    float2 scale = _377;
    return ((uv - float2(0.5)) * scale) + float2(0.5);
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
float4 magicSubject(texture2d<float> tex, sampler texSmplr, thread const float2& uv, thread const float& keyTol)
{
    if (int2(tex.get_width(), tex.get_height()).x <= 1)
    {
        float2 param = fract(uv);
        return float4(testCard(param), 1.0);
    }
    float4 c = tex.sample(texSmplr, uv, level(0.0));
    bool _446 = uv.x < 0.0;
    bool _453;
    if (!_446)
    {
        _453 = uv.x > 1.0;
    }
    else
    {
        _453 = _446;
    }
    bool _460;
    if (!_453)
    {
        _460 = uv.y < 0.0;
    }
    else
    {
        _460 = _453;
    }
    bool _467;
    if (!_460)
    {
        _467 = uv.y > 1.0;
    }
    else
    {
        _467 = _460;
    }
    if (_467)
    {
        return float4(0.0);
    }
    float a = c.w;
    if (keyTol > 0.0)
    {
        float4 corner = tex.sample(texSmplr, float2(0.00999999977648258209228515625, 0.9900000095367431640625), level(0.0));
        if (corner.w > 0.5)
        {
            float3 keyCol = corner.xyz / float3(fast::max(corner.w, 0.001000000047497451305389404296875));
            float3 rgb = c.xyz / float3(fast::max(c.w, 0.001000000047497451305389404296875));
            a *= smoothstep(keyTol, keyTol + 0.14000000059604644775390625, distance(rgb, keyCol));
        }
    }
    return float4(c.xyz, a);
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
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _189)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_189.uBackdrop) * _189.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_189.uBackdropAlpha * (1.0 - s.w));
    return float4(colour / float3(fast::max(alpha, 9.9999997473787516355514526367188e-05)), alpha);
}

static inline __attribute__((always_inline))
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _189)
{
    float4 _404;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _404 = overBackdrop(param, _189);
    }
    else
    {
        float2 param_1 = fract(uv);
        _404 = float4(testCard(param_1), 1.0);
    }
    return _404;
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _189, texture2d<float> uImage, sampler uImageSmplr)
{
    float2 uv = fragCoord / float2(_189.iResolution[0], _189.iResolution[1]);
    float rad = radians(_189.uDirection);
    float2 wind = float2(cos(rad), sin(rad));
    float _549;
    if (_189.uAnimate != 0u)
    {
        _549 = smoothstep(0.0500000007450580596923828125, 0.949999988079071044921875, 0.5 - (0.5 * cos((_189.iTime * 6.28318023681640625) / fast::max(_189.uCycle, 0.5))));
    }
    else
    {
        _549 = _189.uProgress;
    }
    float phase = _549;
    float2 param = uv;
    float2 st = fitContainUV(uImage, uImageSmplr, param, _189);
    float2 param_1 = st;
    float param_2 = _189.uKey;
    float4 subj = magicSubject(uImage, uImageSmplr, param_1, param_2);
    float proj = dot(uv - float2(0.5), wind) + 0.5;
    float2 param_3 = uv * 9.0;
    float2 param_4 = uv * 27.0;
    float n = (vnoise(param_3) * 0.23999999463558197021484375) + (vnoise(param_4) * 0.100000001490116119384765625);
    float front = ((1.0 - phase) * 1.4500000476837158203125) - 0.2199999988079071044921875;
    float solid = smoothstep(front - 0.07999999821186065673828125, front + 0.0599999986588954925537109375, (1.0 - proj) + n);
    float emberBand = exp(-powr((((1.0 - proj) + n) - front) / 0.04500000178813934326171875, 2.0)) * subj.w;
    float4 dustAcc = float4(0.0);
    float2 cellScale = float2(_189.uDensity * (_189.iResolution[0u] / fast::max(_189.iResolution[1u], 1.0)), _189.uDensity);
    for (int i = 0; i < 4; i++)
    {
        float fi = float(i);
        float drift = ((0.119999997317790985107421875 + (fi * 0.23999999463558197021484375)) * _189.uScatter) * phase;
        float2 srcUV = (uv - (wind * drift)) + (((float2(-wind.y, wind.x) * sin((_189.iTime * 2.2000000476837158203125) + (fi * 1.7000000476837158203125))) * 0.02500000037252902984619140625) * phase);
        float2 cell = floor(srcUV * cellScale);
        float2 f = fract(srcUV * cellScale) - float2(0.5);
        float2 param_5 = cell + float2(fi * 13.69999980926513671875);
        float2 h = hash22(param_5);
        float dotDist = length(f - ((h - float2(0.5)) * 0.5));
        float grain = smoothstep(0.36000001430511474609375, 0.07999999821186065673828125, dotDist) * step(0.449999988079071044921875, h.x);
        float2 param_6 = srcUV;
        float2 param_7 = fitContainUV(uImage, uImageSmplr, param_6, _189);
        float param_8 = _189.uKey;
        float4 srcSubj = magicSubject(uImage, uImageSmplr, param_7, param_8);
        float srcProj = dot(srcUV - float2(0.5), wind) + 0.5;
        float2 param_9 = srcUV * 9.0;
        float2 param_10 = srcUV * 27.0;
        float srcN = (vnoise(param_9) * 0.23999999463558197021484375) + (vnoise(param_10) * 0.100000001490116119384765625);
        float eroded = smoothstep(front + 0.07999999821186065673828125, front - 0.1500000059604644775390625, (1.0 - srcProj) + srcN);
        float fade = (1.0 - (fi * 0.20000000298023223876953125)) * smoothstep(0.0, 0.20000000298023223876953125, phase);
        float ga = ((grain * srcSubj.w) * eroded) * fade;
        float3 gc = mix(srcSubj.xyz, float3(_189.uEmber) * 1.2999999523162841796875, float3(0.3499999940395355224609375 + (0.3499999940395355224609375 * h.y)));
        float4 _810 = dustAcc;
        float _815 = dustAcc.w;
        float3 _820 = mix(_810.xyz, gc, float3(ga * (1.0 - (_815 * 0.5))));
        dustAcc.x = _820.x;
        dustAcc.y = _820.y;
        dustAcc.z = _820.z;
        dustAcc.w = fast::clamp(dustAcc.w + (ga * (1.0 - dustAcc.w)), 0.0, 1.0);
    }
    float3 solidCol = subj.xyz + ((float3(_189.uEmber) * emberBand) * 1.39999997615814208984375);
    float solidA = subj.w * solid;
    float3 compRgb = mix(dustAcc.xyz, solidCol, float3(solidA));
    float compA = fast::clamp(solidA + (dustAcc.w * (1.0 - solidA)), 0.0, 1.0);
    float4 param_11 = float4(compRgb * compA, compA);
    float4 outCol = overBackdrop(param_11, _189);
    bool _882 = compA < 0.001000000047497451305389404296875;
    bool _888;
    if (_882)
    {
        _888 = _189.uBackdropAlpha < 0.001000000047497451305389404296875;
    }
    else
    {
        _888 = _882;
    }
    if (_888)
    {
        float2 param_12 = float2(-1.0);
        outCol = pictureRGBA(uImage, uImageSmplr, param_12, _189);
        outCol = float4(0.0);
    }
    fragColor = outCol;
}

fragment flair_disintegrate_frag_out flair_disintegrate_frag(constant FlairUniforms& _189 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], sampler uImageSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_disintegrate_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _908;
    if (_189.flair_flipY > 0.5)
    {
        _908 = _189.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _908 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _908);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _189, uImage, uImageSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

