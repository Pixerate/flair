// flair-metal-hash: 0fca225c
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
    float3 uBackground;
    float3 uFaceA;
    float3 uFaceB;
    float3 uFaceC;
    packed_float3 uEdge;
    float uSize;
    float uThickness;
    float uSwing;
    float uSpeed;
    float uBackgroundAlpha;
};

struct flair_penrose_triangle_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float3 turn(thread const float3& v, thread const float3& k, thread const float& a)
{
    return ((v * cos(a)) + (cross(k, v) * sin(a))) + ((k * dot(k, v)) * (1.0 - cos(a)));
}

static inline __attribute__((always_inline))
float boxSdf(thread const float3& p, thread const float3& lo, thread const float3& hi)
{
    float3 d = abs(p - ((lo + hi) * 0.5)) - ((hi - lo) * 0.5);
    return length(fast::max(d, float3(0.0))) + fast::min(fast::max(d.x, fast::max(d.y, d.z)), 0.0);
}

static inline __attribute__((always_inline))
float bars(thread const float3& q, thread const bool& cut, constant FlairUniforms& _104)
{
    float w = 0.5 * _104.uThickness;
    float3 param = q;
    float3 param_1 = float3(-w);
    float3 param_2 = float3(1.0 + w, w, w);
    float a = boxSdf(param, param_1, param_2);
    float3 param_3 = q;
    float3 param_4 = float3(1.0 - w, -w, -w);
    float3 param_5 = float3(1.0 + w, 1.0 + w, w);
    float b = boxSdf(param_3, param_4, param_5);
    float _156;
    if (cut)
    {
        _156 = 1.0 - (3.0 * w);
    }
    else
    {
        _156 = 1.0 + w;
    }
    float3 param_6 = q;
    float3 param_7 = float3(1.0 - w, 1.0 - w, -w);
    float3 param_8 = float3(1.0 + w, 1.0 + w, _156);
    float c = boxSdf(param_6, param_7, param_8);
    return fast::min(a, fast::min(b, c));
}

static inline __attribute__((always_inline))
bool march(thread const float3& ro, thread const float3& f, thread const float3& up, thread const float3& centre, thread const float& a, thread const bool& cut, thread float3& q, thread float& closest, constant FlairUniforms& _104)
{
    float t = 0.0;
    closest = 1000.0;
    q = float3(0.0);
    for (int i = 0; i < 90; i++)
    {
        float3 param = (ro + (f * t)) - centre;
        float3 param_1 = up;
        float param_2 = -a;
        q = centre + turn(param, param_1, param_2);
        float3 param_3 = q;
        bool param_4 = cut;
        float d = bars(param_3, param_4, _104);
        closest = fast::min(closest, d);
        if (d < 0.001000000047497451305389404296875)
        {
            return true;
        }
        t += d;
        if (t > 7.0)
        {
            break;
        }
    }
    return false;
}

static inline __attribute__((always_inline))
void flair_opaqueImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _104)
{
    float px = 1.0 / _104.iResolution[1u];
    float2 p = (fragCoord - (float2(_104.iResolution[0], _104.iResolution[1]) * 0.5)) * px;
    float3 f = float3(-0.57735025882720947265625);
    float3 up = fast::normalize(float3(0.0, 1.0, 0.0) - (f * f.y));
    float3 right = fast::normalize(cross(f, up));
    float3 centre = float3(0.666666686534881591796875, 0.3333333432674407958984375, 0.0);
    float scale = 1.25 / _104.uSize;
    float s = sin(((_104.iTime * _104.uSpeed) * 6.28318023681640625) / 10.0);
    float a = ((radians(_104.uSwing) * s) * s) * s;
    float3 ro = (centre + (((right * p.x) + (up * p.y)) * scale)) - (f * 3.0);
    float3 param = ro;
    float3 param_1 = f;
    float3 param_2 = up;
    float3 param_3 = centre;
    float param_4 = a;
    bool param_5 = false;
    float3 param_6;
    float param_7;
    bool _360 = march(param, param_1, param_2, param_3, param_4, param_5, param_6, param_7, _104);
    float3 q = param_6;
    float closest = param_7;
    bool hit = _360;
    bool cut = false;
    bool _375;
    if (hit)
    {
        _375 = q.z > (1.0 - (1.5 * _104.uThickness));
    }
    else
    {
        _375 = hit;
    }
    if (_375)
    {
        float3 param_8 = ro;
        float3 param_9 = f;
        float3 param_10 = up;
        float3 param_11 = centre;
        float param_12 = a;
        bool param_13 = true;
        float3 param_14;
        float param_15;
        bool _393 = march(param_8, param_9, param_10, param_11, param_12, param_13, param_14, param_15, _104);
        float3 q2 = param_14;
        float c2 = param_15;
        bool _403;
        if (_393)
        {
            _403 = q2.x < _104.uThickness;
        }
        else
        {
            _403 = _393;
        }
        if (_403)
        {
            q = q2;
            cut = true;
        }
    }
    float3 col = _104.uBackground;
    float line = (1.7999999523162841796875 * px) * scale;
    if (hit)
    {
        float2 e = float2(0.00200000009499490261077880859375, 0.0);
        float3 param_16 = q + e.xyy;
        bool param_17 = cut;
        float3 param_18 = q - e.xyy;
        bool param_19 = cut;
        float3 param_20 = q + e.yxy;
        bool param_21 = cut;
        float3 param_22 = q - e.yxy;
        bool param_23 = cut;
        float3 param_24 = q + e.yyx;
        bool param_25 = cut;
        float3 param_26 = q - e.yyx;
        bool param_27 = cut;
        float3 n = abs(float3(bars(param_16, param_17, _104) - bars(param_18, param_19, _104), bars(param_20, param_21, _104) - bars(param_22, param_23, _104), bars(param_24, param_25, _104) - bars(param_26, param_27, _104)));
        bool _481 = n.x > n.y;
        bool _489;
        if (_481)
        {
            _489 = n.x > n.z;
        }
        else
        {
            _489 = _481;
        }
        float3 _490;
        if (_489)
        {
            _490 = _104.uFaceA;
        }
        else
        {
            float3 _502;
            if (n.y > n.z)
            {
                _502 = _104.uFaceB;
            }
            else
            {
                _502 = _104.uFaceC;
            }
            _490 = _502;
        }
        col = _490;
    }
    else
    {
        col = mix(float3(_104.uEdge), _104.uBackground, float3(smoothstep(0.0, line, closest)));
    }
    fragColor = float4(col, 1.0);
}

static inline __attribute__((always_inline))
float4 flair_backgroundOpacity(thread const float4& c, thread const float3& bg, thread const float& opacity)
{
    if (opacity >= 1.0)
    {
        return c;
    }
    float3 d = fast::clamp(c.xyz, float3(0.0), float3(1.0)) - bg;
    float3 room = mix(bg, float3(1.0) - bg, step(float3(0.0), d));
    float3 k = abs(d) / fast::max(room, float3(9.9999997473787516355514526367188e-05));
    float a = fast::clamp(fast::max(k.x, fast::max(k.y, k.z)), 0.0, 1.0);
    float3 _574;
    if (a > 0.0)
    {
        _574 = bg + (d / float3(a));
    }
    else
    {
        _574 = bg;
    }
    float3 fg = _574;
    float alpha = a + (opacity * (1.0 - a));
    float3 _596;
    if (alpha > 0.0)
    {
        _596 = ((fg * a) + ((bg * opacity) * (1.0 - a))) / float3(alpha);
    }
    else
    {
        _596 = bg;
    }
    float3 col = _596;
    return float4(col, alpha * c.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _104)
{
    float2 param_1 = fragCoord;
    float4 param;
    flair_opaqueImage(param, param_1, _104);
    fragColor = param;
    float4 param_2 = fragColor;
    float3 param_3 = _104.uBackground;
    float param_4 = _104.uBackgroundAlpha;
    fragColor = flair_backgroundOpacity(param_2, param_3, param_4);
}

fragment flair_penrose_triangle_frag_out flair_penrose_triangle_frag(constant FlairUniforms& _104 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_penrose_triangle_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _654;
    if (_104.flair_flipY > 0.5)
    {
        _654 = _104.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _654 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _654);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _104);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

