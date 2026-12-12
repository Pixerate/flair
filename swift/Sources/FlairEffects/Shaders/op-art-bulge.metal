// flair-metal-hash: e165a053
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
    float3 uInk;
    float3 uPaper;
    packed_float3 uAccent;
    float uCells;
    float uBulge;
    float uRadius;
    float uDots;
    float uSpeed;
    uint uFollow;
};

struct flair_op_art_bulge_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float checkerAA(thread const float2& p)
{
    float2 w = fwidth(p) + float2(9.9999997473787516355514526367188e-05);
    float2 i = ((abs(fract((p - (w * 0.5)) * 0.5) - float2(0.5)) - abs(fract((p + (w * 0.5)) * 0.5) - float2(0.5))) * 2.0) / w;
    return 0.5 - ((0.5 * i.x) * i.y);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _76)
{
    float2 p = (fragCoord - (float2(_76.iResolution[0], _76.iResolution[1]) * 0.5)) / float2(_76.iResolution[1u]);
    float aspect = _76.iResolution[0u] / _76.iResolution[1u];
    float t = ((_76.iTime * _76.uSpeed) * 6.28318023681640625) / 10.0;
    float2 drift = float2((0.300000011920928955078125 * aspect) * sin(t), 0.180000007152557373046875 * sin(2.0 * t));
    float _127;
    if (_76.uFollow != 0u)
    {
        _127 = fast::clamp(_76.iPointer.z, 0.0, 1.0);
    }
    else
    {
        _127 = 0.0;
    }
    float hover = _127;
    float2 c = mix(drift, (_76.iPointer.xy - (float2(_76.iResolution[0], _76.iResolution[1]) * 0.5)) / float2(_76.iResolution[1u]), float2(hover));
    float2 d = p - c;
    float r = length(d) / _76.uRadius;
    float k = 1.0 - (_76.uBulge * powr(fast::max(1.0 - (r * r), 0.0), 1.5));
    float2 q = (c + (d * k)) * _76.uCells;
    float2 param = q;
    float ch = checkerAA(param);
    float3 col = mix(_76.uInk, _76.uPaper, float3(ch));
    float mag = ((1.0 / k) - 1.0) / fast::max((1.0 / (1.0 - _76.uBulge)) - 1.0, 9.9999997473787516355514526367188e-05);
    float2 f = fract(q) - float2(0.5);
    float dl = length(f);
    float fw = fwidth(dl) + 9.9999997473787516355514526367188e-05;
    float rad = (_76.uDots * 0.4199999868869781494140625) * (0.3499999940395355224609375 + (0.64999997615814208984375 * mag));
    float dotMask = 1.0 - smoothstep(rad - fw, rad + fw, dl);
    float3 dotCol = mix(mix(_76.uPaper, _76.uInk, float3(ch)), float3(_76.uAccent), float3(smoothstep(0.0, 0.60000002384185791015625, mag)));
    col = mix(col, dotCol, float3(dotMask * step(0.001000000047497451305389404296875, _76.uDots)));
    col *= (1.0 - ((((0.180000007152557373046875 * _76.uBulge) * smoothstep(0.4000000059604644775390625, 1.0, r)) * step(r, 1.0)) * fast::clamp(0.5 - (d.y / _76.uRadius), 0.0, 1.0)));
    fragColor = float4(col, 1.0);
}

fragment flair_op_art_bulge_frag_out flair_op_art_bulge_frag(constant FlairUniforms& _76 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_op_art_bulge_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _315;
    if (_76.flair_flipY > 0.5)
    {
        _315 = _76.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _315 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _315);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _76);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

