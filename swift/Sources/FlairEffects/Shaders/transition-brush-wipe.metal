// flair-metal-hash: e03a38e4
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
    uint uAnimate;
    float uProgress;
    int uStrokes;
    float uAngle;
    packed_float3 uPaint;
    float uTintAmount;
    float uBristles;
    float uGloss;
    char _m21_pad[8];
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_transition_brush_wipe_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float progress(constant FlairUniforms& _170)
{
    float _336;
    if (_170.uAnimate != 0u)
    {
        _336 = smoothstep(0.07999999821186065673828125, 0.920000016689300537109375, 0.5 - (0.5 * cos((_170.iTime * 6.283185482025146484375) / 4.0)));
    }
    else
    {
        _336 = _170.uProgress;
    }
    return _336;
}

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _170)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_170.uBackdrop) * _170.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_170.uBackdropAlpha * (1.0 - s.w));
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
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _170)
{
    float4 _311;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _311 = overBackdrop(param, _170);
    }
    else
    {
        float2 param_1 = fract(uv);
        _311 = float4(testCard(param_1), 1.0);
    }
    return _311;
}

static inline __attribute__((always_inline))
float2x2 rot(thread const float& a)
{
    float c = cos(a);
    float s = sin(a);
    return float2x2(float2(c, s), float2(-s, c));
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
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _170, texture2d<float> uFrom, sampler uFromSmplr, texture2d<float> uTo, sampler uToSmplr)
{
    float2 uv = fragCoord / float2(_170.iResolution[0], _170.iResolution[1]);
    float k = progress(_170);
    if (k <= 9.9999997473787516355514526367188e-05)
    {
        float2 param = uv;
        fragColor = pictureRGBA(uFrom, uFromSmplr, param, _170);
        return;
    }
    if (k >= 0.99989998340606689453125)
    {
        float2 param_1 = uv;
        fragColor = pictureRGBA(uTo, uToSmplr, param_1, _170);
        return;
    }
    float2 param_2 = uv;
    float4 fromPic = pictureRGBA(uFrom, uFromSmplr, param_2, _170);
    float2 param_3 = uv;
    float4 toPic = pictureRGBA(uTo, uToSmplr, param_3, _170);
    float2 p = (fragCoord - (float2(_170.iResolution[0], _170.iResolution[1]) * 0.5)) / float2(_170.iResolution[1u]);
    float px = 1.0 / _170.iResolution[1u];
    float param_4 = radians(-_170.uAngle);
    float2 r = rot(param_4) * p;
    float aspect = _170.iResolution[0u] / _170.iResolution[1u];
    float extentX = (0.550000011920928955078125 * aspect) + 0.449999988079071044921875;
    float extentY = 0.579999983310699462890625 + (0.300000011920928955078125 * abs(sin(radians(_170.uAngle))));
    float strokes = float(_170.uStrokes);
    float bandH = (2.0 * extentY) / strokes;
    float yNorm = (r.y + extentY) / bandH;
    float cover = 0.0;
    float wetRim = 0.0;
    float fresh = 0.0;
    float shadow = 0.0;
    int centerRow = int(floor(yNorm));
    for (int dr = -1; dr <= 1; dr++)
    {
        int row = centerRow + dr;
        bool _478 = row < 0;
        bool _486;
        if (!_478)
        {
            _486 = row >= _170.uStrokes;
        }
        else
        {
            _486 = _478;
        }
        if (_486)
        {
            continue;
        }
        float fr = float(row);
        float span = 1.0 / ((0.64999997615814208984375 * strokes) + 0.3499999940395355224609375);
        float t0 = (fr / fast::max(strokes - 1.0, 1.0)) * (1.0 - span);
        float pass = fast::clamp((k - t0) / span, 0.0, 1.0);
        if (pass <= 0.0)
        {
            continue;
        }
        float dir = (mod(fr, 2.0) < 0.5) ? 1.0 : (-1.0);
        float headX = mix((-extentX) * dir, extentX * dir, smoothstep(0.0, 1.0, pass));
        float rowY = (-extentY) + ((fr + 0.5) * bandH);
        float dy = r.y - rowY;
        float2 param_5 = float2((r.x * 16.0) + (fr * 7.099999904632568359375), ((dy / bandH) * 36.0) + (fr * 3.7000000476837158203125));
        float bristle = vnoise(param_5);
        float2 param_6 = float2(r.x * 42.0, ((dy / bandH) * 72.0) + 11.30000019073486328125);
        float fineBristle = vnoise(param_6);
        float streak = (((bristle * 0.64999997615814208984375) + (fineBristle * 0.3499999940395355224609375)) - 0.5) * _170.uBristles;
        float halfBand = bandH * (0.63999998569488525390625 + (0.14000000059604644775390625 * streak));
        float edgeY = fast::clamp(0.5 - ((abs(dy) - halfBand) / (6.0 * px)), 0.0, 1.0);
        float along = ((headX - r.x) * dir) + (streak * 0.23999999463558197021484375);
        float edgeX = fast::clamp(0.5 + (along / (8.0 * px)), 0.0, 1.0);
        float dry = smoothstep(-0.0199999995529651641845703125, 0.14000000059604644775390625, along) * smoothstep(0.0, 0.180000007152557373046875, halfBand - abs(dy));
        float strokeMask = (edgeX * edgeY) * mix(1.0, smoothstep(-0.100000001490116119384765625, 0.1500000059604644775390625, dry + (streak * 0.60000002384185791015625)), _170.uBristles);
        float tipRim = ((exp(-powr(along / 0.02500000037252902984619140625, 2.0)) * edgeY) * step(0.0, pass)) * (1.0 - smoothstep(0.920000016689300537109375, 1.0, pass));
        float sideRim = exp(-powr((halfBand - abs(dy)) / 0.014999999664723873138427734375, 2.0)) * edgeX;
        wetRim = fast::max(wetRim, fast::max(tipRim, sideRim * 0.60000002384185791015625) * (0.60000002384185791015625 + (0.4000000059604644775390625 * bristle)));
        fresh = fast::max(fresh, (strokeMask * exp((-fast::max(along, 0.0)) / 0.3499999940395355224609375)) * (1.0 - smoothstep(0.75, 1.0, k)));
        shadow = fast::max(shadow, (exp(-powr(((abs(dy) - halfBand) - 0.008000000379979610443115234375) / 0.014999999664723873138427734375, 2.0)) * edgeX) * 0.2800000011920928955078125);
        cover = fast::max(cover, strokeMask);
    }
    float3 freshCol = mix(toPic.xyz, float3(_170.uPaint), float3(fresh * _170.uTintAmount));
    freshCol = fast::min(freshCol + float3((wetRim * _170.uGloss) * 0.3499999940395355224609375), float3(1.0));
    float3 under = fromPic.xyz * (1.0 - (shadow * (1.0 - cover)));
    float4 outCol = mix(float4(under, fromPic.w), float4(freshCol, toPic.w), float4(cover));
    fragColor = outCol;
}

fragment flair_transition_brush_wipe_frag_out flair_transition_brush_wipe_frag(constant FlairUniforms& _170 [[buffer(0)]], texture2d<float> uFrom [[texture(1)]], texture2d<float> uTo [[texture(2)]], sampler uFromSmplr [[sampler(1)]], sampler uToSmplr [[sampler(2)]], float4 gl_FragCoord [[position]])
{
    flair_transition_brush_wipe_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _796;
    if (_170.flair_flipY > 0.5)
    {
        _796 = _170.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _796 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _796);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _170, uFrom, uFromSmplr, uTo, uToSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

