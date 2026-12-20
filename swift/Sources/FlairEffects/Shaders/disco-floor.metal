// flair-metal-hash: 8e426830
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
    float3 uColorA;
    float3 uColorB;
    packed_float3 uColorC;
    int uPattern;
    float uTileSize;
    float uSpeed;
    float uBrightness;
    float uHaze;
    uint uDemo;
    float uBackgroundAlpha;
};

struct flair_disco_floor_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
bool soundDemo(constant FlairUniforms& _148)
{
    bool _153 = _148.uDemo != 0u;
    bool _161;
    if (_153)
    {
        _161 = _148.iBeat == 0.0;
    }
    else
    {
        _161 = _153;
    }
    bool _172;
    if (_161)
    {
        _172 = dot(_148.iAudio, _148.iAudio) == 0.0;
    }
    else
    {
        _172 = _161;
    }
    return _172;
}

static inline __attribute__((always_inline))
float demoKick(constant FlairUniforms& _148)
{
    return exp((-mod(_148.iTime, 0.5)) * 6.5);
}

static inline __attribute__((always_inline))
float4 sound(constant FlairUniforms& _148)
{
    if (!soundDemo(_148))
    {
        return _148.iAudio;
    }
    float k = demoKick(_148);
    float mid = (0.4000000059604644775390625 + (0.119999997317790985107421875 * sin(_148.iTime * 1.7000000476837158203125))) + (0.07999999821186065673828125 * sin(_148.iTime * 3.099999904632568359375));
    return float4((0.449999988079071044921875 + (0.300000011920928955078125 * k)) + (0.100000001490116119384765625 * mid), 0.300000011920928955078125 + (0.64999997615814208984375 * k), mid, 0.300000011920928955078125 + (0.25 * sin(_148.iTime * 4.19999980926513671875)));
}

static inline __attribute__((always_inline))
float beat(constant FlairUniforms& _148)
{
    float _239;
    if (soundDemo(_148))
    {
        _239 = mod(_148.iTime, 0.5);
    }
    else
    {
        _239 = _148.iBeat;
    }
    return _239;
}

static inline __attribute__((always_inline))
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
}

static inline __attribute__((always_inline))
float3 discoColor(thread const float& idx, constant FlairUniforms& _148)
{
    float m = mod(floor(idx), 3.0);
    if (m < 0.5)
    {
        return _148.uColorA;
    }
    if (m < 1.5)
    {
        return _148.uColorB;
    }
    return float3(_148.uColorC);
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
void flair_opaqueImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _148)
{
    float2 p = (fragCoord - (float2(_148.iResolution[0], _148.iResolution[1]) * 0.5)) / float2(_148.iResolution[1u]);
    float t = _148.iTime * _148.uSpeed;
    float4 snd = sound(_148);
    float beatAge = beat(_148);
    float _304;
    if (beatAge >= 0.0)
    {
        _304 = exp((-beatAge) * 6.0);
    }
    else
    {
        _304 = 0.0;
    }
    float pulse = _304;
    float bass = snd.y;
    float horizon = 0.1599999964237213134765625;
    float3 col = _148.uBackground;
    if (p.y < horizon)
    {
        float dy = fast::max(horizon - p.y, 0.01200000010430812835693359375);
        float depth = 1.0 / dy;
        float2 fp = float2(p.x * depth, depth * 0.699999988079071044921875);
        float2 grid = fp / float2(fast::max(_148.uTileSize, 0.100000001490116119384765625));
        float2 id = floor(grid);
        float2 f = fract(grid) - float2(0.5);
        float cIdx = 0.0;
        float patLit = 1.0;
        if (_148.uPattern == 0)
        {
            float wave = ((id.x * 0.449999988079071044921875) + (id.y * 0.699999988079071044921875)) - (t * 2.599999904632568359375);
            cIdx = floor(wave * 0.5);
            patLit = 0.449999988079071044921875 + (0.550000011920928955078125 * (0.5 + (0.5 * sin(wave * 2.2000000476837158203125))));
        }
        else
        {
            if (_148.uPattern == 1)
            {
                float chk = mod(id.x + id.y, 2.0);
                float flip = mod(floor(t * 1.5), 2.0);
                cIdx = chk + floor(t * 0.60000002384185791015625);
                patLit = mix(0.2800000011920928955078125, 1.0, abs(chk - flip));
            }
            else
            {
                if (_148.uPattern == 2)
                {
                    float ring = length(id - float2(0.0, 5.5)) - (t * 3.2000000476837158203125);
                    cIdx = floor(ring * 0.550000011920928955078125);
                    patLit = 0.3499999940395355224609375 + (0.64999997615814208984375 * powr(0.5 + (0.5 * cos(ring * 2.400000095367431640625)), 2.0));
                }
                else
                {
                    float2 param = id;
                    float stepT = floor((t * 2.0) + (hash12(param) * 4.0));
                    float2 param_1 = id + float2(stepT * 0.12999999523162841796875);
                    float h = hash12(param_1);
                    cIdx = floor(h * 3.0);
                    patLit = 0.25 + (0.75 * smoothstep(0.25, 0.85000002384185791015625, h));
                }
            }
        }
        float param_2 = cIdx;
        float3 tileCol = discoColor(param_2, _148);
        float groutFade = smoothstep(22.0, 3.0, depth);
        float boxD = fast::max(abs(f.x), abs(f.y));
        float tileMask = mix(0.85000002384185791015625, smoothstep(0.4699999988079071044921875, 0.4000000059604644775390625, boxD), groutFade);
        float bulb = mix(0.800000011920928955078125, 0.5 + (0.64999997615814208984375 * exp((-dot(f, f)) * 4.0)), groutFade);
        float beatBoost = (1.0 + (0.4199999868869781494140625 * pulse)) + (0.25 * bass);
        float3 lit = (((tileCol * patLit) * bulb) * beatBoost) * _148.uBrightness;
        float gloss = (powr(fast::max(1.0 - (abs(p.x) * 0.75), 0.0), 3.0) * exp((-dy) * 2.2000000476837158203125)) * 0.3499999940395355224609375;
        float3 floorCol = mix(_148.uBackground * 0.5, lit + (float3(gloss) * mix(tileCol, float3(1.0), float3(0.5))), float3(tileMask));
        float fog = 1.0 - exp((-dy) * 2.599999904632568359375);
        float3 horizonGlow = (mix(_148.uColorA, _148.uColorB, float3(0.5 + (0.5 * sin(t * 0.4000000059604644775390625)))) * (0.2800000011920928955078125 + (0.20000000298023223876953125 * pulse))) * _148.uHaze;
        col = mix(_148.uBackground + horizonGlow, floorCol, float3(fog));
    }
    else
    {
        float above = p.y - horizon;
        float2 param_3 = float2((p.x * 2.2000000476837158203125) + (t * 0.119999997317790985107421875), (p.y * 3.0) - (t * 0.07999999821186065673828125));
        float mist = vnoise(param_3);
        float3 glow = mix(_148.uColorA, _148.uColorB, float3(0.5 + (0.5 * sin((p.x * 1.7999999523162841796875) + (t * 0.4000000059604644775390625)))));
        glow = mix(glow, float3(_148.uColorC), float3(0.25 * mist));
        col += ((((glow * exp((-above) * 3.2000000476837158203125)) * ((0.3499999940395355224609375 + (0.25 * pulse)) + (0.1500000059604644775390625 * bass))) * _148.uHaze) * _148.uBrightness);
    }
    col /= (float3(1.0) + (fast::max(col - float3(1.0), float3(0.0)) * 0.550000011920928955078125));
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
    float3 _732;
    if (a > 0.0)
    {
        _732 = bg + (d / float3(a));
    }
    else
    {
        _732 = bg;
    }
    float3 fg = _732;
    float alpha = a + (opacity * (1.0 - a));
    float3 _754;
    if (alpha > 0.0)
    {
        _754 = ((fg * a) + ((bg * opacity) * (1.0 - a))) / float3(alpha);
    }
    else
    {
        _754 = bg;
    }
    float3 col = _754;
    return float4(col, alpha * c.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _148)
{
    float2 param_1 = fragCoord;
    float4 param;
    flair_opaqueImage(param, param_1, _148);
    fragColor = param;
    float4 param_2 = fragColor;
    float3 param_3 = _148.uBackground;
    float param_4 = _148.uBackgroundAlpha;
    fragColor = flair_backgroundOpacity(param_2, param_3, param_4);
}

fragment flair_disco_floor_frag_out flair_disco_floor_frag(constant FlairUniforms& _148 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_disco_floor_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _812;
    if (_148.flair_flipY > 0.5)
    {
        _812 = _148.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _812 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _812);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _148);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

