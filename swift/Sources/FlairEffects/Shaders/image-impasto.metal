// flair-metal-hash: f7e31dd4
#pragma clang diagnostic ignored "-Wunused-variable"
#pragma clang diagnostic ignored "-Wunused-const-variable"
#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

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
    float uStroke;
    float uRelief;
    float uBristles;
    float uGloss;
    float uCanvas;
    float uLight;
    float uSaturation;
    float uBoil;
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_image_impasto_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2 fitCoverUV(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _228)
{
    int2 ts = int2(tex.get_width(), tex.get_height());
    bool _372 = ts.x <= 1;
    bool _379;
    if (!_372)
    {
        _379 = ts.y <= 1;
    }
    else
    {
        _379 = _372;
    }
    bool _386;
    if (!_379)
    {
        _386 = _228.iResolution[0u] <= 0.0;
    }
    else
    {
        _386 = _379;
    }
    bool _393;
    if (!_386)
    {
        _393 = _228.iResolution[1u] <= 0.0;
    }
    else
    {
        _393 = _386;
    }
    if (_393)
    {
        return uv;
    }
    float boxAspect = _228.iResolution[0u] / _228.iResolution[1u];
    float texAspect = float(ts.x) / float(ts.y);
    float2 _416;
    if (boxAspect > texAspect)
    {
        _416 = float2(1.0, texAspect / boxAspect);
    }
    else
    {
        _416 = float2(boxAspect / texAspect, 1.0);
    }
    float2 scale = _416;
    return ((uv - float2(0.5)) * scale) + float2(0.5);
}

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _228)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_228.uBackdrop) * _228.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_228.uBackdropAlpha * (1.0 - s.w));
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
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _228)
{
    float4 _443;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _443 = overBackdrop(param, _228);
    }
    else
    {
        float2 param_1 = fract(uv);
        _443 = float4(testCard(param_1), 1.0);
    }
    return _443;
}

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float2 boilSeed(constant FlairUniforms& _228)
{
    float2 _481;
    if (_228.uBoil > 0.0)
    {
        float2 param = float2(floor(_228.iTime * _228.uBoil), 5.30000019073486328125);
        _481 = hash22(param) * 200.0;
    }
    else
    {
        _481 = float2(0.0);
    }
    return _481;
}

static inline __attribute__((always_inline))
float3 picture(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _228)
{
    float2 param = uv;
    return pictureRGBA(tex, texSmplr, param, _228).xyz;
}

static inline __attribute__((always_inline))
float luma(thread const float3& c)
{
    return dot(c, float3(0.2125999927520751953125, 0.715200006961822509765625, 0.072200000286102294921875));
}

static inline __attribute__((always_inline))
float edgeAngle(thread const float2& uv, thread const float2& stepUv, constant FlairUniforms& _228, texture2d<float> uImage, sampler uImageSmplr)
{
    float2 param = uv + float2(stepUv.x, 0.0);
    float3 param_1 = picture(uImage, uImageSmplr, param, _228);
    float2 param_2 = uv - float2(stepUv.x, 0.0);
    float3 param_3 = picture(uImage, uImageSmplr, param_2, _228);
    float gx = luma(param_1) - luma(param_3);
    float2 param_4 = uv + float2(0.0, stepUv.y);
    float3 param_5 = picture(uImage, uImageSmplr, param_4, _228);
    float2 param_6 = uv - float2(0.0, stepUv.y);
    float3 param_7 = picture(uImage, uImageSmplr, param_6, _228);
    float gy = luma(param_5) - luma(param_7);
    float2 g = float2(gx, gy);
    float _551;
    if (dot(g, g) > 9.9999997473787516355514526367188e-06)
    {
        _551 = precise::atan2(g.x, -g.y);
    }
    else
    {
        _551 = 0.449999988079071044921875;
    }
    return _551;
}

static inline __attribute__((always_inline))
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
}

static inline __attribute__((always_inline))
float2x2 rot(thread const float& a)
{
    float c = cos(a);
    float s = sin(a);
    return float2x2(float2(c, s), float2(-s, c));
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
float strokeHeight(thread const float2& q, thread const float2& halfSize, thread const float2& seed, thread const float& mask, constant FlairUniforms& _228)
{
    float2 d = abs(q) - halfSize;
    float sd = length(fast::max(d, float2(0.0))) + fast::min(fast::max(d.x, d.y), 0.0);
    float inside = fast::clamp((-sd) / fast::min(halfSize.x, halfSize.y), 0.0, 1.0);
    float berm = exp(-powr((inside - 0.180000007152557373046875) / 0.20000000298023223876953125, 2.0)) * 0.449999988079071044921875;
    float crown = smoothstep(0.0, 0.60000002384185791015625, inside) * 0.60000002384185791015625;
    float2 param = float2((q.x * 4.0) + (seed.x * 11.0), (q.y * 26.0) + (seed.y * 17.0));
    float ridge = ((vnoise(param) - 0.5) * _228.uBristles) * smoothstep(0.0500000007450580596923828125, 0.25, inside);
    return (((crown + berm) + ridge) * _228.uRelief) * mask;
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _228, texture2d<float> uImage, sampler uImageSmplr)
{
    float2 param = fragCoord / float2(_228.iResolution[0], _228.iResolution[1]);
    float2 uv = fitCoverUV(uImage, uImageSmplr, param, _228);
    float2 param_1 = uv;
    float4 pic = pictureRGBA(uImage, uImageSmplr, param_1, _228);
    float2 seed = boilSeed(_228);
    float sc = _228.uStroke * fast::clamp(_228.iResolution[1u] / 360.0, 0.3499999940395355224609375, 1.0);
    float2 grid = (fragCoord + seed) / float2(sc);
    float2 stepUv = float2(sc * 0.60000002384185791015625) / float2(_228.iResolution[0], _228.iResolution[1]);
    float pxCell = 1.0 / sc;
    float2 param_2 = uv;
    float2 param_3 = stepUv;
    float baseAngle = edgeAngle(param_2, param_3, _228, uImage, uImageSmplr);
    float bestScore = -1.0;
    float dabMask = 0.0;
    float2 bestQ = float2(0.0);
    float2 bestHalf = float2(0.5);
    float2 bestSeed = float2(0.0);
    float2 bestCellUv = uv;
    float bestAng = baseAngle;
    for (int layer = 1; layer >= 0; layer--)
    {
        float fl = float(layer);
        float2 g = grid + float2(fl * 0.4799999892711639404296875, fl * 0.5299999713897705078125);
        float2 base = floor(g - float2(0.5));
        for (int j = 0; j <= 1; j++)
        {
            for (int i = 0; i <= 1; i++)
            {
                float2 cell = base + float2(float(i), float(j));
                float2 param_4 = (cell * 1.90999996662139892578125) + float2(fl * 17.299999237060546875);
                float score = fl + hash12(param_4);
                if (score <= bestScore)
                {
                    continue;
                }
                float2 param_5 = (cell + float2(fl * 29.1000003814697265625)) + (seed * 0.100000001490116119384765625);
                float2 h = hash22(param_5);
                float2 centre = (cell + float2(0.2199999988079071044921875)) + (h * 0.560000002384185791015625);
                float2 delta = g - centre;
                if (dot(delta, delta) > 0.7200000286102294921875)
                {
                    continue;
                }
                float ang = baseAngle + ((h.x - 0.5) * 0.4000000059604644775390625);
                float param_6 = -ang;
                float2 q = rot(param_6) * delta;
                float2 halfSize = float2(0.4799999892711639404296875 + (0.20000000298023223876953125 * h.x), 0.2199999988079071044921875 + (0.07999999821186065673828125 * h.y));
                float2 d = abs(q) - halfSize;
                float sd = length(fast::max(d, float2(0.0))) + fast::min(fast::max(d.x, d.y), 0.0);
                float mask = 1.0 - smoothstep(-pxCell, pxCell, sd);
                if (mask > 0.0500000007450580596923828125)
                {
                    bestScore = score;
                    dabMask = mask;
                    bestQ = q;
                    bestHalf = halfSize;
                    bestSeed = h;
                    float2 param_7 = ((centre - float2(fl * 0.4799999892711639404296875, fl * 0.5299999713897705078125)) * sc) / float2(_228.iResolution[0], _228.iResolution[1]);
                    bestCellUv = fitCoverUV(uImage, uImageSmplr, param_7, _228);
                    bestAng = ang;
                }
            }
        }
        if (dabMask >= 0.9900000095367431640625)
        {
            break;
        }
    }
    float4 _902;
    if (dabMask > 0.0500000007450580596923828125)
    {
        float2 param_8 = bestCellUv;
        _902 = mix(pictureRGBA(uImage, uImageSmplr, param_8, _228), pic, float4(0.3499999940395355224609375));
    }
    else
    {
        _902 = pic;
    }
    float4 dabSrc = _902;
    float3 baseCol = mix(pic.xyz * 0.89999997615814208984375, dabSrc.xyz, float3(dabMask));
    float3 param_9 = baseCol;
    float l = luma(param_9);
    float3 pigment = fast::clamp(mix(float3(l), baseCol, float3(_228.uSaturation)), float3(0.0), float3(1.0));
    float2 weave = fragCoord * 0.5;
    float tooth = ((sin(weave.x) * sin(weave.y)) * 0.0599999986588954925537109375) * _228.uCanvas;
    float2 gradWorld = float2(0.0);
    if (dabMask > 0.0500000007450580596923828125)
    {
        float2 param_10 = bestQ;
        float2 param_11 = bestHalf;
        float2 param_12 = bestSeed;
        float param_13 = dabMask;
        float dabH = strokeHeight(param_10, param_11, param_12, param_13, _228);
        float eps = fast::max(1.2000000476837158203125 * pxCell, 0.02999999932944774627685546875);
        float2 param_14 = bestQ + float2(eps, 0.0);
        float2 param_15 = bestHalf;
        float2 param_16 = bestSeed;
        float param_17 = dabMask;
        float hx = strokeHeight(param_14, param_15, param_16, param_17, _228) - dabH;
        float2 param_18 = bestQ + float2(0.0, eps);
        float2 param_19 = bestHalf;
        float2 param_20 = bestSeed;
        float param_21 = dabMask;
        float hy = strokeHeight(param_18, param_19, param_20, param_21, _228) - dabH;
        float param_22 = bestAng;
        gradWorld = rot(param_22) * (float2(hx, hy) / float2(eps));
    }
    float3 n = fast::normalize(float3(((-gradWorld) * 0.89999997615814208984375) - ((float2(cos(weave.x), cos(weave.y)) * 0.1500000059604644775390625) * _228.uCanvas), 1.0));
    float la = radians(_228.uLight);
    float3 light = fast::normalize(float3(cos(la) * 0.75, sin(la) * 0.75, 1.0));
    float diff = 0.7400000095367431640625 + (0.319999992847442626953125 * fast::max(dot(n, light), 0.0));
    float3 halfVec = fast::normalize(light + float3(0.0, 0.0, 1.0));
    float spec = ((powr(fast::max(dot(n, halfVec), 0.0), 32.0) * _228.uGloss) * 0.550000011920928955078125) * dabMask;
    float3 col = fast::clamp(((pigment * diff) * (1.0 - tooth)) + float3(spec), float3(0.0), float3(1.0));
    float outAlpha = fast::clamp(fast::max(pic.w, dabMask * dabSrc.w), 0.0, 1.0);
    fragColor = float4(col, outAlpha);
}

fragment flair_image_impasto_frag_out flair_image_impasto_frag(constant FlairUniforms& _228 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], sampler uImageSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_image_impasto_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1120;
    if (_228.flair_flipY > 0.5)
    {
        _1120 = _228.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1120 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1120);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _228, uImage, uImageSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

