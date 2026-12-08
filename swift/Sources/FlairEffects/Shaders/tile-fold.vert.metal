// flair-metal-hash: 5ee198e8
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

// Implementation of signed integer mod accurate to SPIR-V specification
template<typename Tx, typename Ty>
inline Tx spvSMod(Tx x, Ty y)
{
    Tx remainder = x - y * (x / y);
    return select(Tx(remainder + y), remainder, remainder == 0 || (x >= 0) == (y >= 0));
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
    int uCols;
    int uRows;
    uint uAnimate;
    float uProgress;
    int uMode;
    float uPerspective;
    float uShade;
    float uGap;
};

constant spvUnsafeArray<float2, 6> _358 = spvUnsafeArray<float2, 6>({ float2(0.0), float2(1.0, 0.0), float2(0.0, 1.0), float2(1.0, 0.0), float2(1.0), float2(0.0, 1.0) });

struct flair_tile_fold_vert_out
{
    float2 flair_vUv [[user(locn0)]];
    float4 flair_vColor [[user(locn1)]];
    float4 flair_vData [[user(locn2)]];
    float4 gl_Position [[position]];
};

struct flair_tile_fold_vert_in
{
    float4 tileRect [[attribute(0)]];
    float4 params [[attribute(1)]];
};

static inline __attribute__((always_inline))
void mainVertex(thread FlairVertex& v, thread const int& instanceId, thread const float2& quadUv, constant FlairUniforms& _31, thread float4& tileRect, thread float4& params)
{
    float2 res = fast::max(float2(_31.iResolution[0], _31.iResolution[1]), float2(1.0));
    int cols = max(1, _31.uCols);
    int rows = max(1, _31.uRows);
    float _61;
    if (_31.uAnimate != 0u)
    {
        _61 = 0.5 - (0.5 * cos((_31.iTime * 6.283185482025146484375) / 4.0));
    }
    else
    {
        _61 = fast::clamp(_31.uProgress, 0.0, 1.0);
    }
    float globalT = _61;
    float4 rect = tileRect;
    float4 p = params;
    bool _93 = rect.z <= 0.0;
    bool _101;
    if (!_93)
    {
        _101 = rect.w <= 0.0;
    }
    else
    {
        _101 = _93;
    }
    if (_101)
    {
        float col = float(spvSMod(instanceId, cols));
        float row = float(instanceId / cols);
        float2 cell = float2(1.0 / float(cols), 1.0 / float(rows));
        rect = float4(col * cell.x, row * cell.y, cell.x, cell.y);
        float diag = ((col / float(cols)) + (row / float(rows))) * 0.5;
        p = float4(diag * 0.449999988079071044921875, 3.1415927410125732421875, 60.0, 1.0);
    }
    float localT = smoothstep(0.0, 1.0, (globalT - p.x) / fast::max(1.0 - p.x, 0.1500000059604644775390625));
    float2 center = (rect.xy + (rect.zw * 0.5)) * res;
    float2 halfSize = ((rect.zw * 0.5) * res) * (1.0 - _31.uGap);
    float2 local = (((quadUv - float2(0.5)) * 2.0) * halfSize) * p.w;
    float angle = p.y * localT;
    float ca = cos(angle);
    float sa = sin(angle);
    float3 pos3 = float3(local, 0.0);
    if (_31.uMode == 1)
    {
        pos3 = float3(local.x, local.y * ca, local.y * sa);
    }
    else
    {
        if (_31.uMode == 2)
        {
            float sc = mix(1.0, 0.64999997615814208984375, sin(localT * 3.1415927410125732421875));
            pos3 = float3((local.x * sc) * ca, local.y * sc, (local.x * sa) - (sin(localT * 3.1415927410125732421875) * p.z));
        }
        else
        {
            pos3 = float3(local.x * ca, local.y, local.x * sa);
        }
    }
    float persp = fast::max(_31.uPerspective, 100.0);
    float w = fast::max(0.20000000298023223876953125, 1.0 + (pos3.z / persp));
    v.position = center + (pos3.xy / float2(w));
    v.depth = fast::clamp(pos3.z / persp, -0.949999988079071044921875, 0.949999988079071044921875);
    v.w = w;
    float2 uv = rect.xy + (quadUv * rect.zw);
    v.uv = float2(uv.x, 1.0 - uv.y);
    float light = 1.0 - (_31.uShade * (1.0 - abs(ca)));
    v.color = float4(float3(light), 1.0);
    v.data = float4(quadUv, abs(ca), localT);
}

vertex flair_tile_fold_vert_out flair_tile_fold_vert(flair_tile_fold_vert_in in [[stage_in]], constant FlairUniforms& _31 [[buffer(0)]], uint gl_VertexIndex [[vertex_id]], uint gl_InstanceIndex [[instance_id]])
{
    flair_tile_fold_vert_out out = {};
    float2 quadUv = _358[int(gl_VertexIndex)];
    FlairVertex v;
    v.position = quadUv * float2(_31.iResolution[0], _31.iResolution[1]);
    v.depth = 0.0;
    v.w = 1.0;
    v.uv = quadUv;
    v.color = float4(1.0);
    v.data = float4(0.0);
    int param_1 = int(gl_InstanceIndex);
    float2 param_2 = quadUv;
    FlairVertex param;
    mainVertex(param, param_1, param_2, _31, in.tileRect, in.params);
    v = param;
    float _394;
    if (abs(v.w) > 9.9999999747524270787835121154785e-07)
    {
        _394 = v.w;
    }
    else
    {
        _394 = 1.0;
    }
    float w = _394;
    float2 ndc = float2(((v.position.x / fast::max(_31.iResolution[0u], 1.0)) * 2.0) - 1.0, 1.0 - ((v.position.y / fast::max(_31.iResolution[1u], 1.0)) * 2.0));
    if (_31.flair_flipY < 0.5)
    {
        ndc.y = -ndc.y;
    }
    out.gl_Position = float4(ndc * w, ((fast::clamp(v.depth, -1.0, 1.0) * 0.5) + 0.5) * w, w);
    out.flair_vUv = v.uv;
    out.flair_vColor = v.color;
    out.flair_vData = v.data;
    return out;
}

