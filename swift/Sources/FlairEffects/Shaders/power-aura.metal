// flair-metal-hash: c47592f4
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
    float3 uInner;
    packed_float3 uOuter;
    float uKey;
    float uHeight;
    float uStreaks;
    float uSparks;
    float uSpeed;
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_power_aura_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2 fitContainUV(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _215)
{
    int2 ts = int2(tex.get_width(), tex.get_height());
    bool _354 = ts.x <= 1;
    bool _361;
    if (!_354)
    {
        _361 = ts.y <= 1;
    }
    else
    {
        _361 = _354;
    }
    bool _368;
    if (!_361)
    {
        _368 = _215.iResolution[0u] <= 0.0;
    }
    else
    {
        _368 = _361;
    }
    bool _375;
    if (!_368)
    {
        _375 = _215.iResolution[1u] <= 0.0;
    }
    else
    {
        _375 = _368;
    }
    if (_375)
    {
        return uv;
    }
    float boxAspect = _215.iResolution[0u] / _215.iResolution[1u];
    float texAspect = float(ts.x) / float(ts.y);
    float2 _398;
    if (boxAspect > texAspect)
    {
        _398 = float2(texAspect / boxAspect, 1.0);
    }
    else
    {
        _398 = float2(1.0, boxAspect / texAspect);
    }
    float2 scale = _398;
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
    bool _467 = uv.x < 0.0;
    bool _474;
    if (!_467)
    {
        _474 = uv.x > 1.0;
    }
    else
    {
        _474 = _467;
    }
    bool _481;
    if (!_474)
    {
        _481 = uv.y < 0.0;
    }
    else
    {
        _481 = _474;
    }
    bool _488;
    if (!_481)
    {
        _488 = uv.y > 1.0;
    }
    else
    {
        _488 = _481;
    }
    if (_488)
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
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _215)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_215.uBackdrop) * _215.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_215.uBackdropAlpha * (1.0 - s.w));
    return float4(colour / float3(fast::max(alpha, 9.9999997473787516355514526367188e-05)), alpha);
}

static inline __attribute__((always_inline))
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _215)
{
    float4 _425;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _425 = overBackdrop(param, _215);
    }
    else
    {
        float2 param_1 = fract(uv);
        _425 = float4(testCard(param_1), 1.0);
    }
    return _425;
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _215, texture2d<float> uImage, sampler uImageSmplr)
{
    float2 uv = fragCoord / float2(_215.iResolution[0], _215.iResolution[1]);
    float2 param = uv;
    float2 st = fitContainUV(uImage, uImageSmplr, param, _215);
    float2 param_1 = st;
    float param_2 = _215.uKey;
    float4 subj = magicSubject(uImage, uImageSmplr, param_1, param_2);
    float t = _215.iTime * _215.uSpeed;
    float reach = _215.uHeight * 0.180000007152557373046875;
    float halo = 0.0;
    for (int i = 0; i < 8; i++)
    {
        float a = float(i) * 0.785398006439208984375;
        float2 off = float2(cos(a), sin(a)) * reach;
        float2 flameOff = off - float2(0.0, reach * 0.550000011920928955078125);
        float2 param_3 = st + flameOff;
        float param_4 = _215.uKey;
        halo += magicSubject(uImage, uImageSmplr, param_3, param_4).w;
    }
    halo /= 8.0;
    float2 param_5 = float2(uv.x * 9.0, (uv.y * 5.0) - (t * 2.599999904632568359375));
    int param_6 = 4;
    float _639 = fbm(param_5, param_6);
    float n1 = _639;
    float2 param_7 = float2(uv.x * 24.0, (uv.y * 10.0) - (t * 4.5));
    float n2 = vnoise(param_7);
    float jagged = fast::clamp((halo * (0.699999988079071044921875 + (0.89999997615814208984375 * n1))) - (0.1500000059604644775390625 * (1.0 - n2)), 0.0, 1.0);
    float outerBand = smoothstep(0.119999997317790985107421875, 0.519999980926513671875, jagged);
    float innerBand = smoothstep(0.449999988079071044921875, 0.85000002384185791015625, jagged);
    float2 param_8 = float2(uv.x * 38.0, (uv.y * 2.2000000476837158203125) - (t * 5.19999980926513671875));
    float streakNoise = powr(vnoise(param_8), 4.0);
    float streaks = (streakNoise * smoothstep(0.0500000007450580596923828125, 0.449999988079071044921875, halo)) * _215.uStreaks;
    float2 param_9 = float2((uv.x * 28.0) + (floor(t * 9.0) * 1.2999999523162841796875), uv.y * 28.0);
    float sparkCell = vnoise(param_9);
    float rim = fast::clamp((halo * (1.0 - subj.w)) * 2.5, 0.0, 1.0);
    float arcs = (smoothstep(0.819999992847442626953125, 0.959999978542327880859375, sparkCell) * rim) * _215.uSparks;
    float3 auraCol = (float3(_215.uOuter) * ((outerBand * 0.949999988079071044921875) + (streaks * 0.800000011920928955078125))) + (_215.uInner * ((innerBand * 0.85000002384185791015625) + (arcs * 1.39999997615814208984375)));
    float auraA = fast::clamp(((outerBand * 0.85000002384185791015625) + (streaks * 0.5)) + (arcs * 0.699999988079071044921875), 0.0, 1.0);
    float3 subjectLit = subj.xyz + (((_215.uInner * (1.0 - (subj.w * 0.699999988079071044921875))) * innerBand) * 0.25);
    float3 compRgb = mix(auraCol, subjectLit, float3(subj.w)) + ((_215.uInner * arcs) * 0.5);
    float compA = fast::clamp(fast::max(subj.w, auraA), 0.0, 1.0);
    float4 param_10 = float4(compRgb * compA, compA);
    float4 outCol = overBackdrop(param_10, _215);
    bool _820 = compA < 0.001000000047497451305389404296875;
    bool _826;
    if (_820)
    {
        _826 = _215.uBackdropAlpha < 0.001000000047497451305389404296875;
    }
    else
    {
        _826 = _820;
    }
    if (_826)
    {
        float2 param_11 = float2(-1.0);
        outCol = pictureRGBA(uImage, uImageSmplr, param_11, _215);
        outCol = float4(0.0);
    }
    fragColor = outCol;
}

fragment flair_power_aura_frag_out flair_power_aura_frag(constant FlairUniforms& _215 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], sampler uImageSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_power_aura_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _846;
    if (_215.flair_flipY > 0.5)
    {
        _846 = _215.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _846 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _846);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _215, uImage, uImageSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

