// flair-metal-hash: baf55336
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
    float uStart;
    float uEnd;
    int uDirection;
    float uAngle;
    float uSoftness;
    char _m18_pad[12];
    packed_float3 uLine;
    float uLineWidth;
    packed_float3 uHandle;
    float uHandleSize;
    packed_float3 uBackdrop;
    float uBackdropAlpha;
    uint uDemo;
};

struct flair_scroll_compare_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
bool scrollDemo(constant FlairUniforms& _69)
{
    bool _318 = _69.uDemo != 0u;
    bool _329;
    if (_318)
    {
        _329 = dot(_69.iScroll, _69.iScroll) == 0.0;
    }
    else
    {
        _329 = _318;
    }
    return _329;
}

static inline __attribute__((always_inline))
float4 scroll(constant FlairUniforms& _69)
{
    if (!scrollDemo(_69))
    {
        return _69.iScroll;
    }
    float ph = fract(_69.iTime / 6.0);
    float _348;
    if (ph < 0.5)
    {
        _348 = (ph * 2.400000095367431640625) - 0.100000001490116119384765625;
    }
    else
    {
        _348 = ((1.0 - ph) * 2.400000095367431640625) - 0.100000001490116119384765625;
    }
    float u = fast::clamp(_348, 0.0, 1.0);
    float x = (u * u) * (3.0 - (2.0 * u));
    float moving = float((u > 0.0) && (u < 1.0));
    float v = (((((moving * 6.0) * u) * (1.0 - u)) * 0.4000000059604644775390625) * 2.0) * ((ph < 0.5) ? 1.0 : (-1.0));
    return float4(x, x, v, moving);
}

static inline __attribute__((always_inline))
float2 fitCoverUV(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _69)
{
    int2 ts = int2(tex.get_width(), tex.get_height());
    bool _215 = ts.x <= 1;
    bool _222;
    if (!_215)
    {
        _222 = ts.y <= 1;
    }
    else
    {
        _222 = _215;
    }
    bool _230;
    if (!_222)
    {
        _230 = _69.iResolution[0u] <= 0.0;
    }
    else
    {
        _230 = _222;
    }
    bool _237;
    if (!_230)
    {
        _237 = _69.iResolution[1u] <= 0.0;
    }
    else
    {
        _237 = _230;
    }
    if (_237)
    {
        return uv;
    }
    float boxAspect = _69.iResolution[0u] / _69.iResolution[1u];
    float texAspect = float(ts.x) / float(ts.y);
    float2 _260;
    if (boxAspect > texAspect)
    {
        _260 = float2(1.0, texAspect / boxAspect);
    }
    else
    {
        _260 = float2(boxAspect / texAspect, 1.0);
    }
    float2 scale = _260;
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
    float4 _287;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _287 = overBackdrop(param, _69);
    }
    else
    {
        float2 param_1 = fract(uv);
        _287 = float4(testCard(param_1), 1.0);
    }
    return _287;
}

static inline __attribute__((always_inline))
float4 pictureCoverRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _69)
{
    float2 param = uv;
    float2 param_1 = fitCoverUV(tex, texSmplr, param, _69);
    return pictureRGBA(tex, texSmplr, param_1, _69);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _69, texture2d<float> uImage, sampler uImageSmplr, texture2d<float> uAfter, sampler uAfterSmplr)
{
    float2 uv = fragCoord / float2(_69.iResolution[0], _69.iResolution[1]);
    float aspect = _69.iResolution[0u] / fast::max(_69.iResolution[1u], 1.0);
    float4 s = scroll(_69);
    float r = smoothstep(_69.uStart, fast::max(_69.uEnd, _69.uStart + 0.001000000047497451305389404296875), s.x);
    float2 dir = select(float2(0.0, -1.0), float2(1.0, 0.0), bool2(_69.uDirection == 0));
    float a = radians(_69.uAngle);
    float ca = cos(a);
    float sa = sin(a);
    dir = float2((dir.x * ca) - (dir.y * sa), (dir.x * sa) + (dir.y * ca));
    float2 perp = float2(-dir.y, dir.x);
    float2 p = (fragCoord - (float2(_69.iResolution[0], _69.iResolution[1]) * 0.5)) / float2(fast::max(_69.iResolution[1u], 1.0));
    float halfSpan = ((abs(dir.x) * 0.5) * aspect) + (abs(dir.y) * 0.5);
    float splitPos = mix(-halfSpan, halfSpan, r);
    float d = dot(p, dir) - splitPos;
    float px = 1.0 / fast::max(_69.iResolution[1u], 1.0);
    float feather = fast::max(_69.uSoftness * 0.5, px);
    float side = smoothstep(-feather, feather, d);
    float2 param = uv;
    float2 param_1 = uv;
    float4 col = mix(pictureCoverRGBA(uImage, uImageSmplr, param, _69), pictureCoverRGBA(uAfter, uAfterSmplr, param_1, _69), float4(side));
    float dPx = abs(d) * _69.iResolution[1u];
    float lw = _69.uLineWidth;
    float4 _570 = col;
    float3 _572 = _570.xyz * (1.0 - ((0.2199999988079071044921875 * exp((-dPx) / ((3.0 * lw) + 1.0))) * step(0.00999999977648258209228515625, lw)));
    col.x = _572.x;
    col.y = _572.y;
    col.z = _572.z;
    col = mix(col, float4(_69.uLine[0], _69.uLine[1], _69.uLine[2], col.w), float4(fast::clamp(((0.5 * lw) + 0.5) - dPx, 0.0, 1.0) * step(0.00999999977648258209228515625, lw)));
    float R = _69.uHandleSize * _69.iResolution[1u];
    if (R >= 0.5)
    {
        float2 c = dir * splitPos;
        float2 off = (p - c) * _69.iResolution[1u];
        float dist = length(off);
        float shadow = (1.0 - smoothstep(R, R + (0.60000002384185791015625 * R), length(off + float2(0.0, 0.119999997317790985107421875 * R)))) * 0.25;
        float4 _645 = col;
        float3 _647 = _645.xyz * (1.0 - shadow);
        col.x = _647.x;
        col.y = _647.y;
        col.z = _647.z;
        col = mix(col, float4(_69.uLine[0], _69.uLine[1], _69.uLine[2], col.w), float4(fast::clamp(((R + lw) - dist) + 0.5, 0.0, 1.0)));
        float disc = fast::clamp((R - dist) + 0.5, 0.0, 1.0);
        col = mix(col, float4(_69.uHandle[0], _69.uHandle[1], _69.uHandle[2], col.w), float4(disc));
        float2 l = float2(dot(off, dir), dot(off, perp)) / float2(fast::max(R, 1.0));
        float ax = abs(l.x);
        float arrow = fast::max(0.180000007152557373046875 - ax, (abs(l.y) - (0.75 * (0.62000000476837158203125 - ax))) * 0.800000011920928955078125);
        col = mix(col, float4(_69.uLine[0], _69.uLine[1], _69.uLine[2], col.w), float4(fast::clamp(0.5 - (arrow * R), 0.0, 1.0) * disc));
    }
    fragColor = col;
}

fragment flair_scroll_compare_frag_out flair_scroll_compare_frag(constant FlairUniforms& _69 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], texture2d<float> uAfter [[texture(2)]], sampler uImageSmplr [[sampler(1)]], sampler uAfterSmplr [[sampler(2)]], float4 gl_FragCoord [[position]])
{
    flair_scroll_compare_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _753;
    if (_69.flair_flipY > 0.5)
    {
        _753 = _69.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _753 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _753);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _69, uImage, uImageSmplr, uAfter, uAfterSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

