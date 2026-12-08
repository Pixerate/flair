// flair-metal-hash: 3b302ad5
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
    float3 uColor;
    float3 uCore;
    packed_float3 uBackground;
    float uKey;
    float uWidth;
    float uParticles;
    float uCycle;
    uint uAnimate;
    float uProgress;
    float uBackgroundAlpha;
};

struct flair_teleport_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float4 teleportSample(thread const float2& uv, thread const float& keyTol, texture2d<float> uImage, sampler uImageSmplr, constant FlairUniforms& _214)
{
    if (int2(uImage.get_width(), uImage.get_height()).x <= 1)
    {
        float2 d = (uv - float2(0.5)) * float2(1.0, 0.699999988079071044921875);
        float s = smoothstep(0.2800000011920928955078125, 0.2599999904632568359375, length(d));
        return float4(0.75, 0.85000002384185791015625, 0.949999988079071044921875, s);
    }
    float2 ts = float2(int2(uImage.get_width(), uImage.get_height()));
    float boxAspect = _214.iResolution[0u] / fast::max(_214.iResolution[1u], 1.0);
    float texAspect = ts.x / fast::max(ts.y, 1.0);
    float2 _233;
    if (boxAspect > texAspect)
    {
        _233 = float2(boxAspect / texAspect, 1.0);
    }
    else
    {
        _233 = float2(1.0, texAspect / boxAspect);
    }
    float2 scale = _233;
    float2 st = ((uv - float2(0.5)) * scale) + float2(0.5);
    bool _256 = st.x < 0.0;
    bool _263;
    if (!_256)
    {
        _263 = st.x > 1.0;
    }
    else
    {
        _263 = _256;
    }
    bool _270;
    if (!_263)
    {
        _270 = st.y < 0.0;
    }
    else
    {
        _270 = _263;
    }
    bool _277;
    if (!_270)
    {
        _277 = st.y > 1.0;
    }
    else
    {
        _277 = _270;
    }
    if (_277)
    {
        return float4(0.0);
    }
    float4 c = uImage.sample(uImageSmplr, st, level(0.0));
    float a = c.w;
    if (keyTol > 0.0)
    {
        float4 corner = uImage.sample(uImageSmplr, float2(0.00999999977648258209228515625, 0.9900000095367431640625), level(0.0));
        if (corner.w > 0.5)
        {
            float3 keyCol = corner.xyz / float3(fast::max(corner.w, 0.001000000047497451305389404296875));
            float3 rgb = c.xyz / float3(fast::max(c.w, 0.001000000047497451305389404296875));
            a *= smoothstep(keyTol, keyTol + 0.14000000059604644775390625, distance(rgb, keyCol));
        }
    }
    return float4(c.xyz / float3(fast::max(c.w, 0.001000000047497451305389404296875)), a);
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
void flair_opaqueImage(thread float4& fragColor, thread const float2& fragCoord, texture2d<float> uImage, sampler uImageSmplr, constant FlairUniforms& _214)
{
    float2 uv = fragCoord / float2(_214.iResolution[0], _214.iResolution[1]);
    float _359;
    if (_214.uAnimate != 0u)
    {
        _359 = fract(_214.iTime / fast::max(_214.uCycle, 0.5));
    }
    else
    {
        _359 = _214.uProgress;
    }
    float phase = _359;
    float dissolve = smoothstep(0.07999999821186065673828125, 0.439999997615814208984375, phase) * (1.0 - smoothstep(0.560000002384185791015625, 0.920000016689300537109375, phase));
    float beamStrength = sin(fast::clamp(phase, 0.0, 1.0) * 3.141590118408203125);
    beamStrength = powr(fast::clamp(beamStrength, 0.0, 1.0), 0.699999988079071044921875);
    float2 param = uv;
    float param_1 = _214.uKey;
    float4 subj = teleportSample(param, param_1, uImage, uImageSmplr, _214);
    float2 param_2 = (uv * float2(26.0, 42.0)) + float2(0.0, (-_214.iTime) * 2.5);
    float grain = vnoise(param_2);
    float scanThreshold = 1.0 - (dissolve * 1.14999997615814208984375);
    float visible = subj.w * smoothstep(scanThreshold - 0.14000000059604644775390625, scanThreshold + 0.07999999821186065673828125, uv.y + ((grain - 0.5) * 0.25));
    float front = (exp(-powr((uv.y - scanThreshold) / 0.0599999986588954925537109375, 2.0)) * subj.w) * beamStrength;
    float dx = abs(uv.x - 0.5) / fast::max(_214.uWidth, 0.0500000007450580596923828125);
    float colMask = exp(((-dx) * dx) * 2.7999999523162841796875) * beamStrength;
    float2 param_3 = float2(uv.x * 24.0, (uv.y * 4.0) - (_214.iTime * 3.2000000476837158203125));
    float rays = 0.64999997615814208984375 + (0.3499999940395355224609375 * vnoise(param_3));
    float3 beamCol = (((_214.uColor * colMask) * rays) * 0.64999997615814208984375) + (((_214.uCore * exp(((-dx) * dx) * 16.0)) * beamStrength) * 0.449999988079071044921875);
    float motes = 0.0;
    float2 gridUV = float2(((uv.x - 0.5) / fast::max(_214.uWidth, 0.0500000007450580596923828125)) * 7.0, (uv.y * 16.0) - (_214.iTime * 3.400000095367431640625));
    float2 gid = floor(gridUV);
    float2 gf = fract(gridUV) - float2(0.5);
    float2 param_4 = gid;
    float2 h = hash22(param_4);
    float moteDist = length(gf - ((h - float2(0.5)) * 0.550000011920928955078125));
    float inCol = smoothstep(1.10000002384185791015625, 0.20000000298023223876953125, abs(uv.x - 0.5) / fast::max(_214.uWidth, 0.0500000007450580596923828125));
    motes = (((smoothstep(0.2199999988079071044921875, 0.0199999995529651641845703125, moteDist) * step(0.449999988079071044921875, h.x)) * inCol) * beamStrength) * _214.uParticles;
    float3 light = (beamCol + (_214.uCore * ((front * 1.10000002384185791015625) + (motes * 0.89999997615814208984375)))) + ((_214.uColor * motes) * 0.60000002384185791015625);
    float3 subjCol = mix(subj.xyz, _214.uCore, float3(fast::clamp((front * 0.800000011920928955078125) + (dissolve * 0.3499999940395355224609375), 0.0, 1.0)));
    float3 col = (float3(_214.uBackground) + (subjCol * visible)) + light;
    float alpha = fast::clamp(fast::max(visible, fast::max(light.x, fast::max(light.y, light.z))), 0.0, 1.0);
    fragColor = float4(fast::clamp(col, float3(0.0), float3(1.0)), alpha);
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
    float3 _698;
    if (a > 0.0)
    {
        _698 = bg + (d / float3(a));
    }
    else
    {
        _698 = bg;
    }
    float3 fg = _698;
    float alpha = a + (opacity * (1.0 - a));
    float3 _720;
    if (alpha > 0.0)
    {
        _720 = ((fg * a) + ((bg * opacity) * (1.0 - a))) / float3(alpha);
    }
    else
    {
        _720 = bg;
    }
    float3 col = _720;
    return float4(col, alpha * c.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, texture2d<float> uImage, sampler uImageSmplr, constant FlairUniforms& _214)
{
    float2 param_1 = fragCoord;
    float4 param;
    flair_opaqueImage(param, param_1, uImage, uImageSmplr, _214);
    fragColor = param;
    float4 param_2 = fragColor;
    float3 param_3 = float3(_214.uBackground);
    float param_4 = _214.uBackgroundAlpha;
    fragColor = flair_backgroundOpacity(param_2, param_3, param_4);
}

fragment flair_teleport_frag_out flair_teleport_frag(constant FlairUniforms& _214 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], sampler uImageSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_teleport_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _777;
    if (_214.flair_flipY > 0.5)
    {
        _777 = _214.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _777 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _777);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, uImage, uImageSmplr, _214);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

