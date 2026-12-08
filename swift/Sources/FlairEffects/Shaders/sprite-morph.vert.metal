// flair-metal-hash: f8a528d7
#pragma clang diagnostic ignored "-Wunused-variable"
#pragma clang diagnostic ignored "-Wunused-const-variable"
#pragma clang diagnostic ignored "-Wmissing-prototypes"
#pragma clang diagnostic ignored "-Wmissing-braces"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

template<typename T, size_t Num>
struct spvUnsafeArray
{
    T elements[Num ? Num : 1];
    
    thread T& operator [] (size_t pos) thread
    {
        return elements[pos];
    }
    constexpr const thread T& operator [] (size_t pos) const thread
    {
        return elements[pos];
    }
    
    device T& operator [] (size_t pos) device
    {
        return elements[pos];
    }
    constexpr const device T& operator [] (size_t pos) const device
    {
        return elements[pos];
    }
    
    constexpr const constant T& operator [] (size_t pos) const constant
    {
        return elements[pos];
    }
    
    threadgroup T& operator [] (size_t pos) threadgroup
    {
        return elements[pos];
    }
    constexpr const threadgroup T& operator [] (size_t pos) const threadgroup
    {
        return elements[pos];
    }
};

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

struct FlairVertex
{
    float2 position;
    float depth;
    float w;
    float2 uv;
    float4 color;
    float4 data;
};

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
    uint uAnimate;
    float uProgress;
    float uArc;
    float uFlip;
    uint uBackMirror;
    float uPerspective;
    float uPixelCoords;
    float uGlow;
    float3 uTint;
};

constant spvUnsafeArray<float2, 6> _405 = spvUnsafeArray<float2, 6>({ float2(0.0), float2(1.0, 0.0), float2(0.0, 1.0), float2(1.0, 0.0), float2(1.0), float2(0.0, 1.0) });

struct flair_sprite_morph_vert_out
{
    float2 flair_vUv [[user(locn0)]];
    float4 flair_vColor [[user(locn1)]];
    float4 flair_vData [[user(locn2)]];
    float4 gl_Position [[position]];
};

struct flair_sprite_morph_vert_in
{
    float4 fromRect [[attribute(0)]];
    float4 toRect [[attribute(1)]];
    float4 atlasRect [[attribute(2)]];
    float4 params [[attribute(3)]];
    float4 tint [[attribute(4)]];
};

static inline __attribute__((always_inline))
float morphEase(thread const float& t)
{
    float x = fast::clamp(t, 0.0, 1.0);
    return (x * x) * (3.0 - (2.0 * x));
}

static inline __attribute__((always_inline))
void mainVertex(thread FlairVertex& v, thread const int& instanceId, thread const float2& quadUv, constant FlairUniforms& _52, thread float4& fromRect, thread float4& toRect, thread float4& atlasRect, thread float4& params, thread float4& tint)
{
    float _60;
    if (_52.uAnimate != 0u)
    {
        _60 = 0.5 - (0.5 * cos((_52.iTime * 6.283185482025146484375) / 4.0));
    }
    else
    {
        _60 = fast::clamp(_52.uProgress, 0.0, 1.0);
    }
    float globalT = _60;
    float4 fRect = fromRect;
    float4 tRect = toRect;
    float4 aRect = atlasRect;
    float4 p = params;
    float4 col = tint;
    bool _101 = fRect.z <= 0.0;
    bool _109;
    if (!_101)
    {
        _109 = fRect.w <= 0.0;
    }
    else
    {
        _109 = _101;
    }
    if (_109)
    {
        float idx = float(instanceId);
        float colA = mod(idx, 4.0);
        float rowA = floor(idx / 4.0);
        fRect = float4(0.119999997317790985107421875 + (colA * 0.20000000298023223876953125), 0.3400000035762786865234375 + (rowA * 0.1599999964237213134765625), 0.1599999964237213134765625, 0.119999997317790985107421875);
        float colB = mod(idx, 2.0);
        float rowB = floor(idx / 2.0);
        tRect = float4(0.23999999463558197021484375 + (colB * 0.2800000011920928955078125), 0.180000007152557373046875 + (rowB * 0.1599999964237213134765625), 0.2199999988079071044921875, 0.119999997317790985107421875);
        aRect = float4(mod(idx, 4.0) * 0.25, 0.0, 0.25, 1.0);
        p = float4(idx * 0.0500000007450580596923828125, 0.64999997615814208984375, 1.0, 1.0);
    }
    else
    {
        if (_52.uPixelCoords < 0.5)
        {
        }
    }
    float2 res = fast::max(float2(_52.iResolution[0], _52.iResolution[1]), float2(1.0));
    bool _178 = _52.uPixelCoords >= 0.5;
    bool _185;
    if (_178)
    {
        _185 = fromRect.z > 0.0;
    }
    else
    {
        _185 = _178;
    }
    if (_185)
    {
        fRect = float4(fRect.xy / res, fRect.zw / res);
        tRect = float4(tRect.xy / res, tRect.zw / res);
    }
    float delay = fast::clamp(p.x, 0.0, 0.949999988079071044921875);
    float dur = fast::max(p.y, 0.0500000007450580596923828125);
    float param = (globalT - delay) / dur;
    float t = morphEase(param);
    float4 rect = mix(fRect, tRect, float4(t));
    float arcOffset = (((sin(t * 3.1415927410125732421875) * _52.uArc) * p.w) * res.y) * 0.3499999940395355224609375;
    float2 center = ((rect.xy + (rect.zw * 0.5)) * res) + float2(0.0, -arcOffset);
    float2 halfSize = (rect.zw * 0.5) * res;
    float2 local = ((quadUv - float2(0.5)) * 2.0) * halfSize;
    float angle = radians(_52.uFlip * p.z) * t;
    float ca = cos(angle);
    float sa = sin(angle);
    float rx = local.x * ca;
    float rz = local.x * sa;
    float persp = fast::max(_52.uPerspective, 50.0);
    float w = fast::max(0.1500000059604644775390625, 1.0 + (rz / persp));
    float2 proj = float2(rx, local.y) / float2(w);
    v.position = center + proj;
    v.depth = fast::clamp(rz / persp, -0.949999988079071044921875, 0.949999988079071044921875);
    v.w = w;
    float uCoord = quadUv.x;
    if ((!(_52.uBackMirror != 0u)) && (ca < 0.0))
    {
        uCoord = 1.0 - uCoord;
    }
    v.uv = float2(aRect.x + (uCoord * aRect.z), 1.0 - (aRect.y + (quadUv.y * aRect.w)));
    v.color = float4(col.xyz * _52.uTint, col.w);
    v.data = float4(quadUv, abs(ca), t);
}

vertex flair_sprite_morph_vert_out flair_sprite_morph_vert(flair_sprite_morph_vert_in in [[stage_in]], constant FlairUniforms& _52 [[buffer(0)]], uint gl_VertexIndex [[vertex_id]], uint gl_InstanceIndex [[instance_id]])
{
    flair_sprite_morph_vert_out out = {};
    float2 quadUv = _405[int(gl_VertexIndex)];
    FlairVertex v;
    v.position = quadUv * float2(_52.iResolution[0], _52.iResolution[1]);
    v.depth = 0.0;
    v.w = 1.0;
    v.uv = quadUv;
    v.color = float4(1.0);
    v.data = float4(0.0);
    int param_1 = int(gl_InstanceIndex);
    float2 param_2 = quadUv;
    FlairVertex param;
    mainVertex(param, param_1, param_2, _52, in.fromRect, in.toRect, in.atlasRect, in.params, in.tint);
    v = param;
    float _441;
    if (abs(v.w) > 9.9999999747524270787835121154785e-07)
    {
        _441 = v.w;
    }
    else
    {
        _441 = 1.0;
    }
    float w = _441;
    float2 ndc = float2(((v.position.x / fast::max(_52.iResolution[0u], 1.0)) * 2.0) - 1.0, 1.0 - ((v.position.y / fast::max(_52.iResolution[1u], 1.0)) * 2.0));
    if (_52.flair_flipY < 0.5)
    {
        ndc.y = -ndc.y;
    }
    out.gl_Position = float4(ndc * w, ((fast::clamp(v.depth, -1.0, 1.0) * 0.5) + 0.5) * w, w);
    out.flair_vUv = v.uv;
    out.flair_vColor = v.color;
    out.flair_vData = v.data;
    return out;
}

