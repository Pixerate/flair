// flair-metal-hash: 57e459cb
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
    uint uHasAtlas;
    int uStyle;
    int uCount;
    float uGravity;
    float uDrag;
    float uSway;
    float uSpin;
    float uSpeed;
    float uSize;
    float3 uColorA;
    float3 uColorB;
    float3 uColorC;
};

constant spvUnsafeArray<float2, 6> _425 = spvUnsafeArray<float2, 6>({ float2(0.0), float2(1.0, 0.0), float2(0.0, 1.0), float2(1.0, 0.0), float2(1.0), float2(0.0, 1.0) });

struct flair_sprite_emitter_vert_out
{
    float2 flair_vUv [[user(locn0)]];
    float4 flair_vColor [[user(locn1)]];
    float4 flair_vData [[user(locn2)]];
    float4 gl_Position [[position]];
};

struct flair_sprite_emitter_vert_in
{
    float4 origin [[attribute(0)]];
    float4 velocity [[attribute(1)]];
    float4 color [[attribute(2)]];
    float4 atlasRect [[attribute(3)]];
};

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
void mainVertex(thread FlairVertex& v, thread const int& instanceId, thread const float2& quadUv, constant FlairUniforms& _66, thread float4& origin, thread float4& velocity, thread float4& color, thread float4& atlasRect)
{
    float2 res = fast::max(float2(_66.iResolution[0], _66.iResolution[1]), float2(1.0));
    float4 org = origin;
    float4 vel = velocity;
    float4 col = color;
    float4 aRect = atlasRect;
    if (org.z <= 0.0)
    {
        float id = float(instanceId);
        float2 param = float2(id + 1.0, 17.299999237060546875);
        float2 param_1 = float2(id + 1.0, 53.700000762939453125);
        float4 h = float4(hash22(param), hash22(param_1));
        org = float4(res.x * (0.1500000059604644775390625 + (0.699999988079071044921875 * h.x)), res.y * (0.119999997317790985107421875 + (0.25 * h.y)), _66.uSize * (0.60000002384185791015625 + (0.800000011920928955078125 * h.z)), h.w);
        float ang = (h.x - 0.5) * 2.2000000476837158203125;
        float spd = mix(120.0, 420.0, h.y);
        vel = float4(sin(ang) * spd, ((-cos(ang)) * spd) * 0.85000002384185791015625, 2.2000000476837158203125 + (1.60000002384185791015625 * h.z), h.w * 2.5);
        int cIdx = int(mod(id, 3.0));
        float3 _195;
        if (cIdx == 0)
        {
            _195 = _66.uColorA;
        }
        else
        {
            float3 _205;
            if (cIdx == 1)
            {
                _205 = _66.uColorB;
            }
            else
            {
                _205 = _66.uColorC;
            }
            _195 = _205;
        }
        col = float4(_195, 1.0);
    }
    float life = fast::max(vel.z, 0.4000000059604644775390625);
    float age = mod((_66.iTime * _66.uSpeed) + vel.w, life);
    float normAge = age / life;
    float k = fast::max(_66.uDrag, 0.001000000047497451305389404296875);
    float expDrag = (1.0 - exp((-k) * age)) / k;
    float2 pos = (org.xy + (vel.xy * expDrag)) + float2(0.0, ((0.5 * _66.uGravity) * age) * age);
    pos.x += ((sin((age * 3.099999904632568359375) + (org.w * 6.283185482025146484375)) * _66.uSway) * normAge);
    float spinAng = (age * _66.uSpin) + (org.w * 6.283185482025146484375);
    float tumble = cos(spinAng * 1.2999999523162841796875);
    float ca = cos(spinAng);
    float sa = sin(spinAng);
    float2 local = (quadUv - float2(0.5)) * org.z;
    local.y *= mix(0.25, 1.0, abs(tumble));
    float2 rotated = float2((local.x * ca) - (local.y * sa), (local.x * sa) + (local.y * ca));
    v.position = pos + rotated;
    v.depth = fast::clamp(sin(spinAng) * 0.5, -0.89999997615814208984375, 0.89999997615814208984375);
    v.w = 1.0;
    v.uv = float2(aRect.x + (quadUv.x * aRect.z), 1.0 - (aRect.y + (quadUv.y * aRect.w)));
    float fade = smoothstep(0.0, 0.07999999821186065673828125, normAge) * (1.0 - smoothstep(0.7200000286102294921875, 1.0, normAge));
    v.color = float4(col.xyz * mix(0.75, 1.14999997615814208984375, abs(tumble)), col.w * fade);
    v.data = float4(quadUv, normAge, org.w);
}

vertex flair_sprite_emitter_vert_out flair_sprite_emitter_vert(flair_sprite_emitter_vert_in in [[stage_in]], constant FlairUniforms& _66 [[buffer(0)]], uint gl_VertexIndex [[vertex_id]], uint gl_InstanceIndex [[instance_id]])
{
    flair_sprite_emitter_vert_out out = {};
    float2 quadUv = _425[int(gl_VertexIndex)];
    FlairVertex v;
    v.position = quadUv * float2(_66.iResolution[0], _66.iResolution[1]);
    v.depth = 0.0;
    v.w = 1.0;
    v.uv = quadUv;
    v.color = float4(1.0);
    v.data = float4(0.0);
    int param_1 = int(gl_InstanceIndex);
    float2 param_2 = quadUv;
    FlairVertex param;
    mainVertex(param, param_1, param_2, _66, in.origin, in.velocity, in.color, in.atlasRect);
    v = param;
    float _461;
    if (abs(v.w) > 9.9999999747524270787835121154785e-07)
    {
        _461 = v.w;
    }
    else
    {
        _461 = 1.0;
    }
    float w = _461;
    float2 ndc = float2(((v.position.x / fast::max(_66.iResolution[0u], 1.0)) * 2.0) - 1.0, 1.0 - ((v.position.y / fast::max(_66.iResolution[1u], 1.0)) * 2.0));
    if (_66.flair_flipY < 0.5)
    {
        ndc.y = -ndc.y;
    }
    out.gl_Position = float4(ndc * w, ((fast::clamp(v.depth, -1.0, 1.0) * 0.5) + 0.5) * w, w);
    out.flair_vUv = v.uv;
    out.flair_vColor = v.color;
    out.flair_vData = v.data;
    return out;
}

