// flair-metal-hash: b3a28156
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
    float3 uBackground;
    float3 uUndercoat;
    packed_float3 uGold;
    float uInlay;
    float uScale;
    float uFine;
    float uCurl;
    float uPatina;
    float uGloss;
    float uSpeed;
    float uBackgroundAlpha;
};

struct flair_craquelure_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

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
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float4 crackField(thread const float2& x)
{
    float2 n = floor(x);
    float2 f = fract(x);
    float2 mg = float2(0.0);
    float2 mr = float2(0.0);
    float2 mid = n;
    float md = 8.0;
    for (int j = -1; j <= 1; j++)
    {
        for (int i = -1; i <= 1; i++)
        {
            float2 g = float2(float(i), float(j));
            float2 cell = n + g;
            float2 param = cell;
            float2 o = float2(0.180000007152557373046875) + (hash22(param) * 0.63999998569488525390625);
            float2 r = (g + o) - f;
            float d = dot(r, r);
            if (d < md)
            {
                md = d;
                mr = r;
                mg = g;
                mid = cell;
            }
        }
    }
    md = 8.0;
    float2 edgeDir = float2(0.0);
    for (int j_1 = -1; j_1 <= 1; j_1++)
    {
        for (int i_1 = -1; i_1 <= 1; i_1++)
        {
            float2 g_1 = mg + float2(float(i_1), float(j_1));
            float2 param_1 = n + g_1;
            float2 o_1 = float2(0.180000007152557373046875) + (hash22(param_1) * 0.63999998569488525390625);
            float2 r_1 = (g_1 + o_1) - f;
            if (dot(mr - r_1, mr - r_1) > 9.9999997473787516355514526367188e-06)
            {
                float2 dir = fast::normalize(r_1 - mr);
                float d_1 = dot((mr + r_1) * 0.5, dir);
                if (d_1 < md)
                {
                    md = d_1;
                    edgeDir = dir;
                }
            }
        }
    }
    float2 param_2 = (mid * 3.1700000762939453125) + float2(1.89999997615814208984375);
    return float4(md, edgeDir, hash12(param_2));
}

static inline __attribute__((always_inline))
float2x2 rot(thread const float& a)
{
    float c = cos(a);
    float s = sin(a);
    return float2x2(float2(c, s), float2(-s, c));
}

static inline __attribute__((always_inline))
float fineCracks(thread const float2& x)
{
    float2 n = floor(x);
    float2 f = fract(x);
    float f1 = 8.0;
    float f2 = 8.0;
    for (int j = -1; j <= 1; j++)
    {
        for (int i = -1; i <= 1; i++)
        {
            float2 g = float2(float(i), float(j));
            float2 param = n + g;
            float2 r = ((g + float2(0.20000000298023223876953125)) + (hash22(param) * 0.60000002384185791015625)) - f;
            float d = dot(r, r);
            if (d < f1)
            {
                f2 = f1;
                f1 = d;
            }
            else
            {
                if (d < f2)
                {
                    f2 = d;
                }
            }
        }
    }
    return sqrt(f2) - sqrt(f1);
}

static inline __attribute__((always_inline))
void flair_opaqueImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _485)
{
    float2 p = (fragCoord - (float2(_485.iResolution[0], _485.iResolution[1]) * 0.5)) / float2(_485.iResolution[1u]);
    float px = (1.0 / _485.iResolution[1u]) * _485.uScale;
    float2 param = (p * 3.0) + float2(2.099999904632568359375);
    int param_1 = 2;
    float _514 = fbm(param, param_1);
    float2 param_2 = (p * 3.0) + float2(7.400000095367431640625);
    int param_3 = 2;
    float _522 = fbm(param_2, param_3);
    float2 warp = float2(_514, _522) - float2(0.5);
    float2 sp = (p * _485.uScale) + (warp * 0.4199999868869781494140625);
    float2 param_4 = sp;
    float4 c1 = crackField(param_4);
    float w1 = fast::max(0.0280000008642673492431640625, 1.39999997615814208984375 * px);
    float crack1 = 1.0 - smoothstep(w1 * 0.449999988079071044921875, w1, c1.x);
    float crack2 = 0.0;
    if ((_485.uFine > 0.00999999977648258209228515625) && (crack1 < 0.9900000095367431640625))
    {
        float param_5 = c1.w * 3.141590118408203125;
        float2 sp2 = rot(param_5) * ((sp * 2.2000000476837158203125) + float2(c1.w * 7.30000019073486328125));
        float2 param_6 = sp2;
        float d2 = fineCracks(param_6);
        float w2 = fast::max(0.02199999988079071044921875, 1.39999997615814208984375 * px);
        crack2 = ((1.0 - smoothstep(w2 * 0.3499999940395355224609375, w2, d2)) * _485.uFine) * smoothstep(0.25, 0.699999988079071044921875, c1.w);
    }
    float fissure = fast::max(crack1, crack2 * 0.75);
    float rimSlope = (exp((-c1.x) * 5.0) * _485.uCurl) * 0.949999988079071044921875;
    float3 n = fast::normalize(float3((-c1.yz) * rimSlope, 1.0));
    float lightAng = 2.0 + ((0.550000011920928955078125 * sin((6.283185482025146484375 * _485.iTime) / 10.0)) * _485.uSpeed);
    float3 light = fast::normalize(float3(cos(lightAng) * 0.7200000286102294921875, sin(lightAng) * 0.7200000286102294921875, 1.0));
    float diff = 0.7200000286102294921875 + (0.3499999940395355224609375 * fast::max(dot(n, light), 0.0));
    float3 halfVec = fast::normalize(light + float3(0.0, 0.0, 1.0));
    float spec = (powr(fast::max(dot(n, halfVec), 0.0), 42.0) * _485.uGloss) * 0.550000011920928955078125;
    float2 param_7 = (p * 4.5) + float2(11.0);
    float2 param_8 = (p * 11.0) + float2(3.0);
    float age = (vnoise(param_7) * 0.64999997615814208984375) + (vnoise(param_8) * 0.3499999940395355224609375);
    float3 islandTint = (_485.uBackground * (0.930000007152557373046875 + (0.14000000059604644775390625 * c1.w))) * (1.0 - ((_485.uPatina * 0.2199999988079071044921875) * age));
    islandTint = mix(islandTint, islandTint * float3(0.75, 0.660000026226043701171875, 0.519999980926513671875), float3((exp((-c1.x) * 12.0) * _485.uPatina) * 0.64999997615814208984375));
    float3 glazeCol = fast::clamp((islandTint * diff) + (float3(spec) * (1.0 - fissure)), float3(0.0), float3(1.0));
    float3 floorCol = _485.uUndercoat * (0.699999988079071044921875 + (0.300000011920928955078125 * age));
    float goldMask = fast::clamp((crack1 * _485.uInlay) + ((crack2 * _485.uInlay) * 0.449999988079071044921875), 0.0, 1.0);
    float goldSpec = powr(fast::max(dot(n, halfVec), 0.0), 18.0) * 0.64999997615814208984375;
    float3 goldCol = fast::clamp((float3(_485.uGold) * (0.7799999713897705078125 + (0.449999988079071044921875 * fast::max(dot(n, light), 0.0)))) + float3(goldSpec), float3(0.0), float3(1.0));
    float3 col = mix(glazeCol, floorCol, float3(fissure * (1.0 - goldMask)));
    col = mix(col, goldCol, float3(goldMask));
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
    float3 _868;
    if (a > 0.0)
    {
        _868 = bg + (d / float3(a));
    }
    else
    {
        _868 = bg;
    }
    float3 fg = _868;
    float alpha = a + (opacity * (1.0 - a));
    float3 _890;
    if (alpha > 0.0)
    {
        _890 = ((fg * a) + ((bg * opacity) * (1.0 - a))) / float3(alpha);
    }
    else
    {
        _890 = bg;
    }
    float3 col = _890;
    return float4(col, alpha * c.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _485)
{
    float2 param_1 = fragCoord;
    float4 param;
    flair_opaqueImage(param, param_1, _485);
    fragColor = param;
    float4 param_2 = fragColor;
    float3 param_3 = _485.uBackground;
    float param_4 = _485.uBackgroundAlpha;
    fragColor = flair_backgroundOpacity(param_2, param_3, param_4);
}

fragment flair_craquelure_frag_out flair_craquelure_frag(constant FlairUniforms& _485 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_craquelure_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _947;
    if (_485.flair_flipY > 0.5)
    {
        _947 = _485.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _947 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _947);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _485);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

