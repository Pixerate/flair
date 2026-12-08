// flair-metal-hash: e2121dd1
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
    packed_float3 uTint;
    float uKey;
    float uRefraction;
    float uFringe;
    float uCloak;
    float uCycle;
    uint uAnimate;
    float uProgress;
    char _m21_pad[8];
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_invisibility_shimmer_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2 fitContainUV(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _157)
{
    int2 ts = int2(tex.get_width(), tex.get_height());
    bool _301 = ts.x <= 1;
    bool _308;
    if (!_301)
    {
        _308 = ts.y <= 1;
    }
    else
    {
        _308 = _301;
    }
    bool _315;
    if (!_308)
    {
        _315 = _157.iResolution[0u] <= 0.0;
    }
    else
    {
        _315 = _308;
    }
    bool _322;
    if (!_315)
    {
        _322 = _157.iResolution[1u] <= 0.0;
    }
    else
    {
        _322 = _315;
    }
    if (_322)
    {
        return uv;
    }
    float boxAspect = _157.iResolution[0u] / _157.iResolution[1u];
    float texAspect = float(ts.x) / float(ts.y);
    float2 _345;
    if (boxAspect > texAspect)
    {
        _345 = float2(texAspect / boxAspect, 1.0);
    }
    else
    {
        _345 = float2(1.0, boxAspect / texAspect);
    }
    float2 scale = _345;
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
    bool _414 = uv.x < 0.0;
    bool _421;
    if (!_414)
    {
        _421 = uv.x > 1.0;
    }
    else
    {
        _421 = _414;
    }
    bool _428;
    if (!_421)
    {
        _428 = uv.y < 0.0;
    }
    else
    {
        _428 = _421;
    }
    bool _435;
    if (!_428)
    {
        _435 = uv.y > 1.0;
    }
    else
    {
        _435 = _428;
    }
    if (_435)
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
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _157)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_157.uBackdrop) * _157.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_157.uBackdropAlpha * (1.0 - s.w));
    return float4(colour / float3(fast::max(alpha, 9.9999997473787516355514526367188e-05)), alpha);
}

static inline __attribute__((always_inline))
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _157)
{
    float4 _372;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _372 = overBackdrop(param, _157);
    }
    else
    {
        float2 param_1 = fract(uv);
        _372 = float4(testCard(param_1), 1.0);
    }
    return _372;
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _157, texture2d<float> uImage, sampler uImageSmplr)
{
    float2 uv = fragCoord / float2(_157.iResolution[0], _157.iResolution[1]);
    float _506;
    if (_157.uAnimate != 0u)
    {
        _506 = smoothstep(0.100000001490116119384765625, 0.89999997615814208984375, 0.5 - (0.5 * cos((_157.iTime * 6.28318023681640625) / fast::max(_157.uCycle, 0.5))));
    }
    else
    {
        _506 = _157.uProgress;
    }
    float phase = _506;
    float cloak = phase * _157.uCloak;
    float2 param = uv;
    float2 st = fitContainUV(uImage, uImageSmplr, param, _157);
    float2 param_1 = st;
    float param_2 = _157.uKey;
    float4 subj = magicSubject(uImage, uImageSmplr, param_1, param_2);
    float e = 0.008000000379979610443115234375;
    float2 param_3 = st + float2(e, 0.0);
    float param_4 = _157.uKey;
    float2 param_5 = st - float2(e, 0.0);
    float param_6 = _157.uKey;
    float ax = magicSubject(uImage, uImageSmplr, param_3, param_4).w - magicSubject(uImage, uImageSmplr, param_5, param_6).w;
    float2 param_7 = st + float2(0.0, e);
    float param_8 = _157.uKey;
    float2 param_9 = st - float2(0.0, e);
    float param_10 = _157.uKey;
    float ay = magicSubject(uImage, uImageSmplr, param_7, param_8).w - magicSubject(uImage, uImageSmplr, param_9, param_10).w;
    float2 grad = float2(ax, ay);
    float edge = fast::clamp(length(grad) * 2.2000000476837158203125, 0.0, 1.0) * subj.w;
    float2 param_11 = (uv * 14.0) + float2(_157.iTime * 1.39999997615814208984375, (-_157.iTime) * 1.89999997615814208984375);
    float wave = vnoise(param_11) - 0.5;
    float2 shift = (((grad * 0.5) + (float2(wave, -wave) * 0.3499999940395355224609375)) * _157.uRefraction) * cloak;
    float disp = ((_157.uRefraction * 0.64999997615814208984375) * _157.uFringe) * cloak;
    float2 param_12 = (st + shift) + float2(disp, 0.0);
    float param_13 = _157.uKey;
    float2 param_14 = st + shift;
    float param_15 = _157.uKey;
    float2 param_16 = (st + shift) - float2(disp, 0.0);
    float param_17 = _157.uKey;
    float3 refracted = float3(mix(_157.uBackdrop[0u], magicSubject(uImage, uImageSmplr, param_12, param_13).x, 0.449999988079071044921875), mix(_157.uBackdrop[1u], magicSubject(uImage, uImageSmplr, param_14, param_15).y, 0.449999988079071044921875), mix(_157.uBackdrop[2u], magicSubject(uImage, uImageSmplr, param_16, param_17).z, 0.449999988079071044921875));
    float sweep = exp(-powr((uv.y - (1.0 - phase)) / 0.070000000298023223876953125, 2.0)) * subj.w;
    float3 prismEdge = (float3(_157.uTint) * ((edge * 0.75) + (sweep * 0.89999997615814208984375))) * (0.300000011920928955078125 + (0.699999988079071044921875 * cloak));
    float3 visibleCol = mix(subj.xyz, refracted + prismEdge, float3(cloak));
    float visibleA = subj.w * mix(1.0, 0.319999992847442626953125 + (0.680000007152557373046875 * edge), cloak);
    float4 param_18 = float4(visibleCol * visibleA, visibleA);
    float4 outCol = overBackdrop(param_18, _157);
    bool _757 = visibleA < 0.001000000047497451305389404296875;
    bool _763;
    if (_757)
    {
        _763 = _157.uBackdropAlpha < 0.001000000047497451305389404296875;
    }
    else
    {
        _763 = _757;
    }
    if (_763)
    {
        float2 param_19 = float2(-1.0);
        outCol = pictureRGBA(uImage, uImageSmplr, param_19, _157);
        outCol = float4(0.0);
    }
    fragColor = outCol;
}

fragment flair_invisibility_shimmer_frag_out flair_invisibility_shimmer_frag(constant FlairUniforms& _157 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], sampler uImageSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_invisibility_shimmer_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _783;
    if (_157.flair_flipY > 0.5)
    {
        _783 = _157.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _783 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _783);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _157, uImage, uImageSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

