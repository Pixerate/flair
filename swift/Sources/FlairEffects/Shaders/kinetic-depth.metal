// flair-metal-hash: 6fe8e214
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
    float3 uBackground;
    packed_float3 uDot;
    float uBands;
    float uDotSize;
    float uRadius;
    float uSeconds;
    float uDepthCue;
    float uBackgroundAlpha;
};

struct flair_kinetic_depth_frag_out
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
float3 dotAt(thread const float& band, thread const float& col, thread const float& bands)
{
    float lat = (((band + 0.5) / bands) - 0.5) * 3.141590118408203125;
    float n = fast::max(1.0, floor((2.0 * bands) * cos(lat)));
    float c = mod(col, n);
    float2 param = float2(band, c);
    float2 jitter = hash22(param) - float2(0.5);
    float lon = (((c + 0.5) + (0.60000002384185791015625 * jitter.x)) / n) * 6.28318023681640625;
    lat += (((0.60000002384185791015625 * jitter.y) * 3.141590118408203125) / bands);
    return float3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
}

static inline __attribute__((always_inline))
void flair_opaqueImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _149)
{
    float2 p = ((fragCoord - (float2(_149.iResolution[0], _149.iResolution[1]) * 0.5)) / float2(_149.iResolution[1u])) / float2(_149.uRadius);
    float spin = (_149.iTime / _149.uSeconds) * 6.28318023681640625;
    float cs = cos(spin);
    float sn = sin(spin);
    float size = _149.uDotSize / _149.uRadius;
    float lit = 0.0;
    if (dot(p, p) < (1.0 + (4.0 * size)))
    {
        float bands = floor(_149.uBands);
        float zs = sqrt(fast::max(1.0 - dot(p, p), 0.0));
        float _228;
        for (int side = 0; side < 2; side++)
        {
            if (side == 0)
            {
                _228 = zs;
            }
            else
            {
                _228 = -zs;
            }
            float3 s = float3(p, _228);
            float3 o = float3((cs * s.x) + (sn * s.z), s.y, ((-sn) * s.x) + (cs * s.z));
            float lat = asin(fast::clamp(o.y, -1.0, 1.0));
            float band = floor(((lat / 3.141590118408203125) + 0.5) * bands);
            for (int db = -1; db <= 1; db++)
            {
                float b = fast::clamp(band + float(db), 0.0, bands - 1.0);
                float latc = (((b + 0.5) / bands) - 0.5) * 3.141590118408203125;
                float n = fast::max(1.0, floor((2.0 * bands) * cos(latc)));
                float col = floor(fract(precise::atan2(o.z, o.x) / 6.28318023681640625) * n);
                for (int dc = -1; dc <= 1; dc++)
                {
                    float param = b;
                    float param_1 = col + float(dc);
                    float param_2 = bands;
                    float3 d = dotAt(param, param_1, param_2);
                    float3 v = float3((cs * d.x) - (sn * d.z), d.y, (sn * d.x) + (cs * d.z));
                    float m = 1.0 - smoothstep(size * 0.699999988079071044921875, size, length(p - v.xy));
                    lit = fast::max(lit, m * mix(1.0, 0.3499999940395355224609375 + (0.64999997615814208984375 * (0.5 + (0.5 * v.z))), _149.uDepthCue));
                }
            }
        }
    }
    fragColor = float4(mix(_149.uBackground, float3(_149.uDot), float3(lit)), 1.0);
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
    float3 _451;
    if (a > 0.0)
    {
        _451 = bg + (d / float3(a));
    }
    else
    {
        _451 = bg;
    }
    float3 fg = _451;
    float alpha = a + (opacity * (1.0 - a));
    float3 _473;
    if (alpha > 0.0)
    {
        _473 = ((fg * a) + ((bg * opacity) * (1.0 - a))) / float3(alpha);
    }
    else
    {
        _473 = bg;
    }
    float3 col = _473;
    return float4(col, alpha * c.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _149)
{
    float2 param_1 = fragCoord;
    float4 param;
    flair_opaqueImage(param, param_1, _149);
    fragColor = param;
    float4 param_2 = fragColor;
    float3 param_3 = _149.uBackground;
    float param_4 = _149.uBackgroundAlpha;
    fragColor = flair_backgroundOpacity(param_2, param_3, param_4);
}

fragment flair_kinetic_depth_frag_out flair_kinetic_depth_frag(constant FlairUniforms& _149 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_kinetic_depth_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _531;
    if (_149.flair_flipY > 0.5)
    {
        _531 = _149.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _531 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _531);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _149);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

