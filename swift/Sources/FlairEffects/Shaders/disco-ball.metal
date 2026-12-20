// flair-metal-hash: c188bab5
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
    float uBallSize;
    int uTiles;
    float uSpeed;
    float uBrightness;
    float uHaze;
    float uBackgroundAlpha;
};

struct flair_disco_ball_frag_out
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
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float3 discoColor(thread const float& idx, constant FlairUniforms& _187)
{
    float m = mod(floor(idx), 3.0);
    if (m < 0.5)
    {
        return _187.uColorA;
    }
    if (m < 1.5)
    {
        return _187.uColorB;
    }
    return float3(_187.uColorC);
}

static inline __attribute__((always_inline))
float3 rotateX(thread const float3& v, thread const float& a)
{
    float c = cos(a);
    float s = sin(a);
    return float3(v.x, (c * v.y) - (s * v.z), (s * v.y) + (c * v.z));
}

static inline __attribute__((always_inline))
float3 rotateY(thread const float3& v, thread const float& a)
{
    float c = cos(a);
    float s = sin(a);
    return float3((c * v.x) + (s * v.z), v.y, ((-s) * v.x) + (c * v.z));
}

static inline __attribute__((always_inline))
void flair_opaqueImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _187)
{
    float2 p = (fragCoord - (float2(_187.iResolution[0], _187.iResolution[1]) * 0.5)) / float2(_187.iResolution[1u]);
    float px = 1.0 / _187.iResolution[1u];
    float t = _187.iTime * _187.uSpeed;
    float2 ballPos = float2(0.0, 0.039999999105930328369140625);
    float2 param = (p * 2.5) + float2(t * 0.07999999821186065673828125, (-t) * 0.0500000007450580596923828125);
    float roomNoise = vnoise(param);
    float3 col = _187.uBackground * (0.85000002384185791015625 + (0.300000011920928955078125 * (0.5 - p.y)));
    float2 fromBall = p - ballPos;
    float distBall = length(fromBall);
    float angleBall = precise::atan2(fromBall.y, fromBall.x);
    float2 param_1 = float2((angleBall * 9.0) + (t * 0.3499999940395355224609375), (distBall * 3.0) - (t * 0.25));
    float shaft = 0.550000011920928955078125 + (0.449999988079071044921875 * vnoise(param_1));
    float3 hazeTint = mix(mix(_187.uColorA, _187.uColorB, float3(0.5 + (0.5 * sin((angleBall * 2.0) + (t * 0.4000000059604644775390625))))), float3(_187.uColorC), float3(0.3499999940395355224609375));
    col += ((((hazeTint * exp((-distBall) * 2.400000095367431640625)) * (0.2800000011920928955078125 + (0.319999992847442626953125 * shaft))) * _187.uHaze) * _187.uBrightness);
    col += (((hazeTint * roomNoise) * 0.0599999986588954925537109375) * _187.uHaze);
    float fleckMask = smoothstep(_187.uBallSize * 1.019999980926513671875, _187.uBallSize * 1.35000002384185791015625, distBall);
    for (int layer = 0; layer < 2; layer++)
    {
        float fl = float(layer);
        float scale = mix(9.0, 14.0, fl);
        float2 sp = float2((precise::atan2(fromBall.x, 0.800000011920928955078125 - (fromBall.y * 0.3499999940395355224609375)) * 1.60000002384185791015625) + (t * (0.2800000011920928955078125 + (fl * 0.14000000059604644775390625))), fromBall.y / (0.64999997615814208984375 + (0.300000011920928955078125 * dot(fromBall, fromBall)))) * scale;
        float2 cell = floor(sp);
        float2 f = fract(sp) - float2(0.5);
        float2 param_2 = cell + float2(fl * 17.299999237060546875);
        float2 h = hash22(param_2);
        float keep = step(0.4199999868869781494140625, h.x);
        float2 q = f - ((h - float2(0.5)) * 0.3499999940395355224609375);
        float r = 0.180000007152557373046875 + (0.07999999821186065673828125 * h.y);
        float boxD = length(fast::max(abs(q) - float2(r * 1.14999997615814208984375, r * 0.85000002384185791015625), float2(0.0)));
        float fleck = exp(((-boxD) * boxD) * 110.0) * keep;
        float shimmer = 0.550000011920928955078125 + (0.449999988079071044921875 * sin(((t * 2.599999904632568359375) + (h.y * 18.0)) + (cell.x * 0.699999988079071044921875)));
        float param_3 = floor(h.y * 3.0) + cell.y;
        float3 fc = discoColor(param_3, _187);
        col += ((((((fc * fleck) * shimmer) * fleckMask) * exp((-distBall) * 0.89999997615814208984375)) * 0.550000011920928955078125) * _187.uBrightness);
    }
    float cableTop = ballPos.y + (_187.uBallSize * 0.959999978542327880859375);
    if (p.y > cableTop)
    {
        float dx = abs(p.x - ballPos.x);
        float cable = smoothstep(3.5 * px, 1.0 * px, dx);
        float spec = smoothstep(1.7999999523162841796875 * px, 0.0, abs((p.x - ballPos.x) + (0.699999988079071044921875 * px)));
        float3 cableCol = float3(0.180000007152557373046875, 0.17000000178813934326171875, 0.2199999988079071044921875) + (float3(0.449999988079071044921875) * spec);
        col = mix(col, cableCol, float3(cable));
    }
    float2 q_1 = (p - ballPos) / float2(_187.uBallSize);
    float r2 = dot(q_1, q_1);
    if (r2 < 1.0)
    {
        float z = sqrt(fast::max(1.0 - r2, 0.0));
        float3 n = float3(q_1, z);
        float aa = smoothstep(1.0, 1.0 - ((3.0 * px) / _187.uBallSize), r2);
        float3 param_4 = n;
        float param_5 = 0.180000007152557373046875;
        float3 param_6 = rotateX(param_4, param_5);
        float param_7 = t * 0.550000011920928955078125;
        float3 nr = rotateY(param_6, param_7);
        float lat = asin(fast::clamp(nr.y, -1.0, 1.0));
        float lon = precise::atan2(nr.z, nr.x);
        float rows = float(_187.uTiles);
        float latNorm = (lat / 3.1415927410125732421875) + 0.5;
        float rowIdx = floor(latNorm * rows);
        float rowLat = (((rowIdx + 0.5) / rows) - 0.5) * 3.1415927410125732421875;
        float cols = fast::max(4.0, floor(((rows * 2.0) * cos(rowLat)) + 0.5));
        float lonNorm = (lon / 6.283185482025146484375) + 0.5;
        float colIdx = floor(lonNorm * cols);
        float2 tileF = float2(fract(lonNorm * cols), fract(latNorm * rows)) - float2(0.5);
        float edge = fast::max(abs(tileF.x), abs(tileF.y));
        float tileMask = smoothstep(0.4900000095367431640625, 0.4099999964237213134765625, edge);
        float colLon = (((colIdx + 0.5) / cols) - 0.5) * 6.283185482025146484375;
        float2 param_8 = float2(rowIdx, colIdx);
        float2 jitter = (hash22(param_8) - float2(0.5)) * 0.14000000059604644775390625;
        float fLat = rowLat + jitter.y;
        float fLon = colLon + jitter.x;
        float3 localN = float3(cos(fLat) * cos(fLon), sin(fLat), cos(fLat) * sin(fLon));
        float3 param_9 = localN;
        float param_10 = (-t) * 0.550000011920928955078125;
        float3 param_11 = rotateY(param_9, param_10);
        float param_12 = -0.180000007152557373046875;
        float3 facetN = fast::normalize(rotateX(param_11, param_12));
        float3 V = float3(0.0, 0.0, 1.0);
        float3 R = reflect(-V, facetN);
        float3 l1 = float3(-0.646695911884307861328125, 0.560469806194305419921875, 0.51735675334930419921875);
        float3 l2 = float3(0.660978972911834716796875, 0.484717905521392822265625, 0.57284843921661376953125);
        float3 l3 = float3(0.0, -0.5432512760162353515625, 0.83957016468048095703125);
        float s1 = powr(fast::max(dot(R, l1), 0.0), 28.0);
        float s2 = powr(fast::max(dot(R, l2), 0.0), 28.0);
        float s3 = powr(fast::max(dot(R, l3), 0.0), 22.0);
        float d1 = fast::max(dot(facetN, l1), 0.0) * 0.2800000011920928955078125;
        float d2 = fast::max(dot(facetN, l2), 0.0) * 0.2800000011920928955078125;
        float d3 = fast::max(dot(facetN, l3), 0.0) * 0.2199999988079071044921875;
        float2 param_13 = float2(rowIdx * 3.099999904632568359375, colIdx * 1.7000000476837158203125);
        float env = 0.119999997317790985107421875 + (0.1599999964237213134765625 * hash12(param_13));
        float3 tileCol = (_187.uBackground * 1.7999999523162841796875) + (float3(env) * (0.5 + (0.5 * facetN.y)));
        tileCol += (_187.uColorA * (d1 + (s1 * 1.60000002384185791015625)));
        tileCol += (_187.uColorB * (d2 + (s2 * 1.60000002384185791015625)));
        tileCol += (float3(_187.uColorC) * (d3 + (s3 * 1.39999997615814208984375)));
        tileCol += ((float3(1.0) * powr(fast::max((s1 + s2) + s3, 0.0), 2.5)) * 0.699999988079071044921875);
        float fresnel = powr(1.0 - z, 3.0) * 0.3499999940395355224609375;
        tileCol += (mix(_187.uColorA, _187.uColorB, float3(0.5)) * fresnel);
        float3 grout = float3(0.039999999105930328369140625, 0.02999999932944774627685546875, 0.0599999986588954925537109375);
        float3 ballCol = mix(grout, tileCol * _187.uBrightness, float3(tileMask));
        col = mix(col, ballCol, float3(aa));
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
    float3 _1024;
    if (a > 0.0)
    {
        _1024 = bg + (d / float3(a));
    }
    else
    {
        _1024 = bg;
    }
    float3 fg = _1024;
    float alpha = a + (opacity * (1.0 - a));
    float3 _1046;
    if (alpha > 0.0)
    {
        _1046 = ((fg * a) + ((bg * opacity) * (1.0 - a))) / float3(alpha);
    }
    else
    {
        _1046 = bg;
    }
    float3 col = _1046;
    return float4(col, alpha * c.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _187)
{
    float2 param_1 = fragCoord;
    float4 param;
    flair_opaqueImage(param, param_1, _187);
    fragColor = param;
    float4 param_2 = fragColor;
    float3 param_3 = _187.uBackground;
    float param_4 = _187.uBackgroundAlpha;
    fragColor = flair_backgroundOpacity(param_2, param_3, param_4);
}

fragment flair_disco_ball_frag_out flair_disco_ball_frag(constant FlairUniforms& _187 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_disco_ball_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1104;
    if (_187.flair_flipY > 0.5)
    {
        _1104 = _187.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1104 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1104);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _187);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

