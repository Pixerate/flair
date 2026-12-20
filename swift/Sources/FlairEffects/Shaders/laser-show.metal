// flair-metal-hash: 428e9cf5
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
    packed_float3 uBackground;
    float uBackgroundAlpha;
    float3 uColorA;
    float3 uColorB;
    packed_float3 uColorC;
    int uBeams;
    float uSpread;
    float uSpeed;
    float uBrightness;
    float uHaze;
    float uStrobe;
    uint uDemo;
};

struct flair_laser_show_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
bool soundDemo(constant FlairUniforms& _143)
{
    bool _148 = _143.uDemo != 0u;
    bool _156;
    if (_148)
    {
        _156 = _143.iBeat == 0.0;
    }
    else
    {
        _156 = _148;
    }
    bool _167;
    if (_156)
    {
        _167 = dot(_143.iAudio, _143.iAudio) == 0.0;
    }
    else
    {
        _167 = _156;
    }
    return _167;
}

static inline __attribute__((always_inline))
float demoKick(constant FlairUniforms& _143)
{
    return exp((-mod(_143.iTime, 0.5)) * 6.5);
}

static inline __attribute__((always_inline))
float4 sound(constant FlairUniforms& _143)
{
    if (!soundDemo(_143))
    {
        return _143.iAudio;
    }
    float k = demoKick(_143);
    float mid = (0.4000000059604644775390625 + (0.119999997317790985107421875 * sin(_143.iTime * 1.7000000476837158203125))) + (0.07999999821186065673828125 * sin(_143.iTime * 3.099999904632568359375));
    return float4((0.449999988079071044921875 + (0.300000011920928955078125 * k)) + (0.100000001490116119384765625 * mid), 0.300000011920928955078125 + (0.64999997615814208984375 * k), mid, 0.300000011920928955078125 + (0.25 * sin(_143.iTime * 4.19999980926513671875)));
}

static inline __attribute__((always_inline))
float beat(constant FlairUniforms& _143)
{
    float _234;
    if (soundDemo(_143))
    {
        _234 = mod(_143.iTime, 0.5);
    }
    else
    {
        _234 = _143.iBeat;
    }
    return _234;
}

static inline __attribute__((always_inline))
float fanBeams(thread const float2& p, thread const float2& orig, thread const float& baseAng, thread const float& spreadRad, thread const float& t, thread const float& seed, constant FlairUniforms& _143)
{
    float2 d = p - orig;
    float dist = length(d);
    float ang = precise::atan2(d.y, d.x);
    float acc = 0.0;
    float n = float(_143.uBeams);
    float _290;
    for (int i = 0; i < 14; i++)
    {
        if (i >= _143.uBeams)
        {
            break;
        }
        float fi = float(i);
        if (n > 1.0)
        {
            _290 = (fi / (n - 1.0)) - 0.5;
        }
        else
        {
            _290 = 0.0;
        }
        float frac = _290;
        float beamAng = (baseAng + (frac * spreadRad)) + (0.039999999105930328369140625 * sin(((t * 1.39999997615814208984375) + (fi * 1.2999999523162841796875)) + seed));
        float diff = abs(precise::atan2(sin(ang - beamAng), cos(ang - beamAng)));
        float perp = dist * diff;
        float core = exp((-perp) * 210.0);
        float bloom = exp((-perp) * 22.0) * 0.2199999988079071044921875;
        acc += (((core + bloom) * smoothstep(0.0, 0.02999999932944774627685546875, dist)) * exp((-dist) * 0.4199999868869781494140625));
    }
    acc += (exp((-dist) * 24.0) * 0.85000002384185791015625);
    return acc;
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
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _143)
{
    float2 p = (fragCoord - (float2(_143.iResolution[0], _143.iResolution[1]) * 0.5)) / float2(_143.iResolution[1u]);
    float aspect = _143.iResolution[0u] / _143.iResolution[1u];
    float t = _143.iTime * _143.uSpeed;
    float4 snd = sound(_143);
    float beatAge = beat(_143);
    float _409;
    if (beatAge >= 0.0)
    {
        _409 = exp((-beatAge) * 6.5);
    }
    else
    {
        _409 = 0.0;
    }
    float pulse = _409;
    float bass = snd.y;
    float spreadRad = radians(_143.uSpread);
    float sweep1 = ((-1.57079994678497314453125) + (0.37999999523162841796875 * sin(t * 0.7200000286102294921875))) + ((0.14000000059604644775390625 * bass) * sin(t * 1.5));
    float sweep2 = ((-1.57079994678497314453125) - (0.37999999523162841796875 * sin((t * 0.64999997615814208984375) + 0.89999997615814208984375))) - ((0.14000000059604644775390625 * bass) * cos(t * 1.2999999523162841796875));
    float2 origL = float2((-0.4799999892711639404296875) * aspect, 0.4799999892711639404296875);
    float2 origR = float2(0.4799999892711639404296875 * aspect, 0.4799999892711639404296875);
    float2 origC = float2(0.0, 0.519999980926513671875);
    float2 param = p;
    float2 param_1 = origL;
    float param_2 = sweep1 + 0.3400000035762786865234375;
    float param_3 = spreadRad;
    float param_4 = t;
    float param_5 = 1.10000002384185791015625;
    float fL = fanBeams(param, param_1, param_2, param_3, param_4, param_5, _143);
    float2 param_6 = p;
    float2 param_7 = origR;
    float param_8 = sweep2 - 0.3400000035762786865234375;
    float param_9 = spreadRad;
    float param_10 = t;
    float param_11 = 2.7000000476837158203125;
    float fR = fanBeams(param_6, param_7, param_8, param_9, param_10, param_11, _143);
    float2 param_12 = p;
    float2 param_13 = origC;
    float param_14 = (-1.57079994678497314453125) + (0.2800000011920928955078125 * cos(t * 0.519999980926513671875));
    float param_15 = spreadRad * 0.800000011920928955078125;
    float param_16 = t * 1.10000002384185791015625;
    float param_17 = 4.30000019073486328125;
    float fC = fanBeams(param_12, param_13, param_14, param_15, param_16, param_17, _143);
    float2 param_18 = (p * 3.2000000476837158203125) + float2(t * 0.25, (-t) * 0.180000007152557373046875);
    float fog = 0.550000011920928955078125 + (0.550000011920928955078125 * vnoise(param_18));
    float hazeMod = mix(1.0, fog, fast::clamp(_143.uHaze, 0.0, 1.0));
    float3 beams = (((_143.uColorA * fL) + (_143.uColorB * fR)) + ((float3(_143.uColorC) * fC) * 0.85000002384185791015625)) * hazeMod;
    float beatBoost = (0.89999997615814208984375 + (0.449999988079071044921875 * pulse)) + (0.25 * bass);
    float2 param_19 = float2(floor(_143.iTime * 1.5), 5.0);
    float burst = step(1.0 - (_143.uStrobe * 0.550000011920928955078125), hash12(param_19));
    float strobe = (_143.uStrobe * burst) * step(0.64999997615814208984375, fract(_143.iTime * 8.0));
    float3 added = ((beams * beatBoost) * _143.uBrightness) + float3(strobe * 0.449999988079071044921875);
    float3 col = (float3(_143.uBackground) * _143.uBackgroundAlpha) + added;
    float lum = fast::max(added.x, fast::max(added.y, added.z));
    float lightAlpha = fast::clamp(1.0 - exp((-lum) * 1.14999997615814208984375), 0.0, 1.0);
    float a = fast::clamp(_143.uBackgroundAlpha + (lightAlpha * (1.0 - _143.uBackgroundAlpha)), 0.0, 1.0);
    col /= (float3(1.0) + (fast::max(col - float3(1.0), float3(0.0)) * 0.5));
    fragColor = float4(col / float3(fast::max(a, 9.9999997473787516355514526367188e-05)), a);
}

fragment flair_laser_show_frag_out flair_laser_show_frag(constant FlairUniforms& _143 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_laser_show_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _685;
    if (_143.flair_flipY > 0.5)
    {
        _685 = _143.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _685 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _685);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _143);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

