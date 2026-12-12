// flair-metal-hash: 80fd17ae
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
    float uRidges;
    float uGhost;
    float uGloss;
    float uSpeed;
    uint uDemo;
    char _m18_pad[12];
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_lenticular_flip_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _53)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_53.uBackdrop) * _53.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_53.uBackdropAlpha * (1.0 - s.w));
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
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _53)
{
    float4 _197;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _197 = overBackdrop(param, _53);
    }
    else
    {
        float2 param_1 = fract(uv);
        _197 = float4(testCard(param_1), 1.0);
    }
    return _197;
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _53, texture2d<float> uImage, sampler uImageSmplr, texture2d<float> uImageB, sampler uImageBSmplr)
{
    float2 uv = fragCoord / float2(_53.iResolution[0], _53.iResolution[1]);
    float t = ((_53.iTime * _53.uSpeed) * 6.28318023681640625) / 6.0;
    float _240;
    if (_53.uDemo != 0u)
    {
        _240 = fast::clamp(1.7999999523162841796875 * sin(t), -1.0, 1.0);
    }
    else
    {
        _240 = -1.0;
    }
    float idle = _240;
    float hover = fast::clamp(_53.iPointer.z, 0.0, 1.0);
    float tilt = mix(idle, fast::clamp(((2.0 * _53.iPointer.x) / _53.iResolution[0u]) - 1.0, -1.0, 1.0), hover);
    float u = fract(uv.x * _53.uRidges);
    float b = smoothstep(-0.300000011920928955078125, 0.300000011920928955078125, tilt + ((u - 0.5) * 0.449999988079071044921875));
    float2 par = float2(0.004999999888241291046142578125 * tilt, 0.0);
    float2 param = uv - par;
    float4 first = pictureRGBA(uImage, uImageSmplr, param, _53);
    float2 param_1 = uv + par;
    float4 second = pictureRGBA(uImageB, uImageBSmplr, param_1, _53);
    float4 col = mix(first, second, float4(mix(_53.uGhost, 1.0 - _53.uGhost, b)));
    float4 _328 = col;
    float3 _330 = _328.xyz * (0.87999999523162841796875 + (0.119999997317790985107421875 * sin(3.141590118408203125 * u)));
    col.x = _330.x;
    col.y = _330.y;
    col.z = _330.z;
    float spec = exp(-powr(((u - 0.5) - (0.3499999940395355224609375 * tilt)) * 7.0, 2.0));
    float4 _356 = col;
    float3 _359 = _356.xyz + float3((_53.uGloss * 0.2199999988079071044921875) * spec);
    col.x = _359.x;
    col.y = _359.y;
    col.z = _359.z;
    fragColor = float4(col.xyz, col.w);
}

fragment flair_lenticular_flip_frag_out flair_lenticular_flip_frag(constant FlairUniforms& _53 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], texture2d<float> uImageB [[texture(2)]], sampler uImageSmplr [[sampler(1)]], sampler uImageBSmplr [[sampler(2)]], float4 gl_FragCoord [[position]])
{
    flair_lenticular_flip_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _386;
    if (_53.flair_flipY > 0.5)
    {
        _386 = _53.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _386 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _386);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _53, uImage, uImageSmplr, uImageB, uImageBSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

