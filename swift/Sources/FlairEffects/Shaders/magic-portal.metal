// flair-metal-hash: beac119d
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
    float3 uColor;
    packed_float3 uCore;
    float uRadius;
    float uSparks;
    float uSpin;
    char _m20_pad[8];
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_magic_portal_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2 fitCoverUV(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _176)
{
    int2 ts = int2(tex.get_width(), tex.get_height());
    bool _320 = ts.x <= 1;
    bool _327;
    if (!_320)
    {
        _327 = ts.y <= 1;
    }
    else
    {
        _327 = _320;
    }
    bool _334;
    if (!_327)
    {
        _334 = _176.iResolution[0u] <= 0.0;
    }
    else
    {
        _334 = _327;
    }
    bool _341;
    if (!_334)
    {
        _341 = _176.iResolution[1u] <= 0.0;
    }
    else
    {
        _341 = _334;
    }
    if (_341)
    {
        return uv;
    }
    float boxAspect = _176.iResolution[0u] / _176.iResolution[1u];
    float texAspect = float(ts.x) / float(ts.y);
    float2 _364;
    if (boxAspect > texAspect)
    {
        _364 = float2(1.0, texAspect / boxAspect);
    }
    else
    {
        _364 = float2(boxAspect / texAspect, 1.0);
    }
    float2 scale = _364;
    return ((uv - float2(0.5)) * scale) + float2(0.5);
}

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _176)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_176.uBackdrop) * _176.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_176.uBackdropAlpha * (1.0 - s.w));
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
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _176)
{
    float4 _391;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _391 = overBackdrop(param, _176);
    }
    else
    {
        float2 param_1 = fract(uv);
        _391 = float4(testCard(param_1), 1.0);
    }
    return _391;
}

static inline __attribute__((always_inline))
float4 pictureCoverRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _176)
{
    float2 param = uv;
    float2 param_1 = fitCoverUV(tex, texSmplr, param, _176);
    return pictureRGBA(tex, texSmplr, param_1, _176);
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
float2x2 rot(thread const float& a)
{
    float c = cos(a);
    float s = sin(a);
    return float2x2(float2(c, s), float2(-s, c));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _176, texture2d<float> uFrom, sampler uFromSmplr, texture2d<float> uTo, sampler uToSmplr)
{
    float2 uv = fragCoord / float2(_176.iResolution[0], _176.iResolution[1]);
    float aspect = _176.iResolution[0u] / fast::max(_176.iResolution[1u], 1.0);
    float2 p = (uv - float2(0.5)) * float2(aspect, 1.0);
    float _444;
    if (_176.uAnimate != 0u)
    {
        _444 = smoothstep(0.07999999821186065673828125, 0.920000016689300537109375, 0.5 - (0.5 * cos((_176.iTime * 6.28318023681640625) / 4.0)));
    }
    else
    {
        _444 = _176.uProgress;
    }
    float open = _444;
    float r = length(p);
    float ang = precise::atan2(p.y, p.x);
    float cover = smoothstep(0.699999988079071044921875, 1.0, open);
    float R = mix(mix(0.0199999995529651641845703125, _176.uRadius, smoothstep(0.0, 0.699999988079071044921875, open)), (0.5 * length(float2(aspect, 1.0))) + 0.100000001490116119384765625, cover);
    float rimDist = abs(r - R);
    float warpZone = exp(((-rimDist) * rimDist) / 0.0024999999441206455230712890625) * open;
    float2 _508;
    if (r > 9.9999997473787516355514526367188e-05)
    {
        _508 = p / float2(r);
    }
    else
    {
        _508 = float2(1.0, 0.0);
    }
    float2 dir = _508;
    float2 uvFrom = uv + (((dir * warpZone) * 0.02500000037252902984619140625) * sin((ang * 4.0) - ((_176.iTime * _176.uSpin) * 3.0)));
    float2 uvTo = uv - ((dir * warpZone) * 0.017999999225139617919921875);
    float2 param = uvFrom;
    float4 fromPic = pictureCoverRGBA(uFrom, uFromSmplr, param, _176);
    float2 param_1 = uvTo;
    float4 toPic = pictureCoverRGBA(uTo, uToSmplr, param_1, _176);
    float inside = smoothstep(R + 0.01200000010430812835693359375, R - 0.01200000010430812835693359375, r) * smoothstep(0.0199999995529651641845703125, 0.14000000059604644775390625, open);
    float4 base = mix(fromPic, toPic, float4(inside));
    float t = _176.iTime * _176.uSpin;
    float2 param_2 = float2((ang * 5.0) - (t * 3.2000000476837158203125), (r * 28.0) - (t * 2.0));
    float ringNoise = vnoise(param_2);
    float ring = exp(-powr((r - R) / (0.01400000043213367462158203125 + (0.00999999977648258209228515625 * ringNoise)), 2.0));
    float innerGlow = exp((-rimDist) / 0.0350000001490116119384765625) * 0.3499999940395355224609375;
    float sparks = 0.0;
    for (int i = 0; i < 3; i++)
    {
        float fi = float(i);
        float param_3 = (t * (1.10000002384185791015625 + (fi * 0.3499999940395355224609375))) + (fi * 2.099999904632568359375);
        float2 sp = rot(param_3) * p;
        float sa = precise::atan2(sp.y, sp.x);
        float sr = length(sp);
        float cell = floor((sa + 3.141590118408203125) * (10.0 + (fi * 6.0)));
        float2 param_4 = float2(cell, (fi * 7.30000019073486328125) + floor(_176.iTime * 4.0));
        float h = hash12(param_4);
        float band = smoothstep(R - 0.00999999977648258209228515625, (R + 0.07999999821186065673828125) + (h * 0.070000000298023223876953125), sr) * exp((-abs(sr - ((R + 0.0199999995529651641845703125) + (h * 0.0500000007450580596923828125)))) * 45.0);
        float streak = powr(0.5 + (0.5 * sin((sa * (10.0 + (fi * 6.0))) + ((sr * 25.0) * sign(_176.uSpin + 0.001000000047497451305389404296875)))), 6.0);
        sparks += ((band * streak) * step(0.3499999940395355224609375, h));
    }
    float energy = ((((ring * (0.85000002384185791015625 + (0.5 * ringNoise))) + innerGlow) * smoothstep(0.0, 0.119999997317790985107421875, open)) + ((sparks * _176.uSparks) * smoothstep(0.0500000007450580596923828125, 0.25, open))) * (1.0 - cover);
    float3 ringCol = (_176.uColor * energy) + (((float3(_176.uCore) * powr(ring, 2.2000000476837158203125)) * 1.10000002384185791015625) * (1.0 - cover));
    float3 col = base.xyz + ringCol;
    float a = fast::max(base.w, fast::clamp(energy, 0.0, 1.0));
    fragColor = float4(fast::clamp(col, float3(0.0), float3(1.0)), a);
}

fragment flair_magic_portal_frag_out flair_magic_portal_frag(constant FlairUniforms& _176 [[buffer(0)]], texture2d<float> uFrom [[texture(1)]], texture2d<float> uTo [[texture(2)]], sampler uFromSmplr [[sampler(1)]], sampler uToSmplr [[sampler(2)]], float4 gl_FragCoord [[position]])
{
    flair_magic_portal_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _808;
    if (_176.flair_flipY > 0.5)
    {
        _808 = _176.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _808 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _808);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _176, uFrom, uFromSmplr, uTo, uToSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

