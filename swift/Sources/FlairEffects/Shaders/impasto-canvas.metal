// flair-metal-hash: 4580f8b3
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
    float3 uColorA;
    float3 uColorB;
    float3 uColorC;
    packed_float3 uBackground;
    float uBackgroundAlpha;
    float uScale;
    float uThickness;
    float uBristles;
    float uGloss;
    float uWeave;
    float uCoverage;
    float uSpeed;
};

struct flair_impasto_canvas_frag_out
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
float2x2 rot(thread const float& a)
{
    float c = cos(a);
    float s = sin(a);
    return float2x2(float2(c, s), float2(-s, c));
}

static inline __attribute__((always_inline))
float3 toOklab(thread float3& c)
{
    c = powr(fast::max(c, float3(0.0)), float3(2.2000000476837158203125));
    float3 lms = float3x3(float3(0.4122000038623809814453125, 0.2118999958038330078125, 0.088299997150897979736328125), float3(0.536300003528594970703125, 0.680700004100799560546875, 0.2816999852657318115234375), float3(0.051399998366832733154296875, 0.107400000095367431640625, 0.62999999523162841796875)) * c;
    lms = powr(lms, float3(0.3333333432674407958984375));
    return float3x3(float3(0.2105000019073486328125, 1.97800004482269287109375, 0.02590000070631504058837890625), float3(0.793600022792816162109375, -2.4286000728607177734375, 0.782800018787384033203125), float3(-0.0041000000201165676116943359375, 0.4505999982357025146484375, -0.808700025081634521484375)) * lms;
}

static inline __attribute__((always_inline))
float3 fromOklab(thread const float3& c)
{
    float3 lms = float3x3(float3(1.0), float3(0.3962999880313873291015625, -0.10559999942779541015625, -0.089500002562999725341796875), float3(0.21580000221729278564453125, -0.063900001347064971923828125, -1.29149997234344482421875)) * c;
    lms = (lms * lms) * lms;
    float3 rgb = float3x3(float3(4.0767002105712890625, -1.2683999538421630859375, -0.0041999998502433300018310546875), float3(-3.3076999187469482421875, 2.6098001003265380859375, -0.70340001583099365234375), float3(0.231000006198883056640625, -0.34130001068115234375, 1.70759999752044677734375)) * lms;
    return powr(fast::max(rgb, float3(0.0)), float3(0.4545454680919647216796875));
}

static inline __attribute__((always_inline))
float3 oklabMix(thread const float3& a, thread const float3& b, thread const float& t)
{
    float3 param = a;
    float3 _279 = toOklab(param);
    float3 param_1 = b;
    float3 _282 = toOklab(param_1);
    float3 param_2 = mix(_279, _282, float3(t));
    return fromOklab(param_2);
}

static inline __attribute__((always_inline))
float3 pickImpasto(thread const float& h, thread const float& mixSeed, constant FlairUniforms& _307)
{
    float3 _295;
    if (h < 0.449999988079071044921875)
    {
        _295 = _307.uColorA;
    }
    else
    {
        float3 _316;
        if (h < 0.800000011920928955078125)
        {
            _316 = _307.uColorB;
        }
        else
        {
            _316 = _307.uColorC;
        }
        _295 = _316;
    }
    float3 base = _295;
    float3 _331;
    if (h < 0.449999988079071044921875)
    {
        _331 = _307.uColorB;
    }
    else
    {
        float3 _339;
        if (h < 0.800000011920928955078125)
        {
            _339 = _307.uColorC;
        }
        else
        {
            _339 = _307.uColorA;
        }
        _331 = _339;
    }
    float3 buddy = _331;
    float3 param = base;
    float3 param_1 = buddy;
    float param_2 = smoothstep(0.20000000298023223876953125, 0.85000002384185791015625, mixSeed) * 0.64999997615814208984375;
    return oklabMix(param, param_1, param_2);
}

static inline __attribute__((always_inline))
float dabHeight(thread const float2& q, thread const float2& halfSize, thread const float2& seed, thread const float& mask, constant FlairUniforms& _307)
{
    float2 d = abs(q) - halfSize;
    float sd = length(fast::max(d, float2(0.0))) + fast::min(fast::max(d.x, d.y), 0.0);
    float inside = fast::clamp((-sd) / fast::min(halfSize.x, halfSize.y), 0.0, 1.0);
    float berm = exp(-powr((inside - 0.1599999964237213134765625) / 0.180000007152557373046875, 2.0)) * 0.550000011920928955078125;
    float crown = smoothstep(0.0, 0.550000011920928955078125, inside) * 0.64999997615814208984375;
    float2 param = float2((q.x * 4.0) + (seed.x * 13.0), (q.y * 28.0) + (seed.y * 29.0));
    float groove = vnoise(param);
    float2 param_1 = float2((q.x * 8.0) + (seed.y * 7.0), q.y * 54.0);
    float fine = vnoise(param_1);
    float ridge = ((((groove * 0.699999988079071044921875) + (fine * 0.300000011920928955078125)) - 0.5) * _307.uBristles) * smoothstep(0.0199999995529651641845703125, 0.20000000298023223876953125, inside);
    return (((crown + berm) + ridge) * _307.uThickness) * mask;
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _307)
{
    float2 p = (fragCoord - (float2(_307.iResolution[0], _307.iResolution[1]) * 0.5)) / float2(_307.iResolution[1u]);
    float px = 1.0 / _307.iResolution[1u];
    float2 sc = p * _307.uScale;
    float cellPx = px * _307.uScale;
    float2 weave = fragCoord * 0.4199999868869781494140625;
    float warp = 0.5 + (0.5 * sin(weave.x + (0.5 * sin(weave.y * 0.25))));
    float weft = 0.5 + (0.5 * sin(weave.y + (0.5 * sin(weave.x * 0.25))));
    float thread0 = mix(warp, weft, step(fract((weave.x + weave.y) / 6.28318023681640625), 0.5));
    float2 param = fragCoord * 0.119999997317790985107421875;
    float linenTooth = (((thread0 - 0.5) * 0.14000000059604644775390625) * _307.uWeave) + (((vnoise(param) - 0.5) * 0.0599999986588954925537109375) * _307.uWeave);
    float3 linen = fast::clamp(float3(_307.uBackground) * (1.0 + linenTooth), float3(0.0), float3(1.0));
    float2 param_1 = sc * 0.2599999904632568359375;
    float baseFlow = vnoise(param_1) * 6.283185482025146484375;
    float topMask = 0.0;
    float3 topCol = linen;
    float2 topQ = float2(0.0);
    float2 topSize = float2(0.5);
    float2 topSeed = float2(0.0);
    float2 topCell = float2(0.0);
    float topLayer = 0.0;
    float topAngle = 0.0;
    float topScore = -1.0;
    for (int layer = 2; layer >= 0; layer--)
    {
        float fl = float(layer);
        bool _612 = topMask >= 0.9900000095367431640625;
        bool _619;
        if (_612)
        {
            _619 = topScore >= (fl + 1.0);
        }
        else
        {
            _619 = _612;
        }
        if (_619)
        {
            break;
        }
        float2 g = sc + float2(fl * 0.37000000476837158203125, fl * 0.61000001430511474609375);
        float2 base = floor(g - float2(0.5));
        for (int j = 0; j <= 1; j++)
        {
            for (int i = 0; i <= 1; i++)
            {
                float2 cell = base + float2(float(i), float(j));
                float2 param_2 = (cell * 1.730000019073486328125) + float2(fl * 19.1000003814697265625);
                float present = hash12(param_2);
                if (present > _307.uCoverage)
                {
                    continue;
                }
                float order = fl + (present * 0.85000002384185791015625);
                if (order <= topScore)
                {
                    continue;
                }
                float2 param_3 = (cell + float2(fl * 31.700000762939453125)) + float2(2.2999999523162841796875);
                float2 h2 = hash22(param_3);
                float2 centre = (cell + float2(0.2199999988079071044921875)) + (h2 * 0.560000002384185791015625);
                float2 delta = g - centre;
                if (dot(delta, delta) > 0.63999998569488525390625)
                {
                    continue;
                }
                float flow = (baseFlow + ((h2.x - 0.5) * 0.64999997615814208984375)) + (fl * 0.1500000059604644775390625);
                float param_4 = -flow;
                float2 q = rot(param_4) * delta;
                float2 halfSize = float2(0.4000000059604644775390625 + (0.180000007152557373046875 * h2.x), 0.180000007152557373046875 + (0.0900000035762786865234375 * h2.y));
                float2 d = abs(q) - halfSize;
                float sd = length(fast::max(d, float2(0.0))) + fast::min(fast::max(d.x, d.y), 0.0);
                float mask = 1.0 - smoothstep((-cellPx) * 1.2999999523162841796875, cellPx * 1.2999999523162841796875, sd);
                if (mask > 0.0199999995529651641845703125)
                {
                    topMask = fast::max(topMask, mask);
                    topQ = q;
                    topSize = halfSize;
                    topSeed = h2;
                    topCell = cell;
                    topLayer = fl;
                    topAngle = flow;
                    topScore = order;
                }
            }
        }
        if (topMask >= 0.9900000095367431640625)
        {
            break;
        }
    }
    float3 dabCol = linen;
    if (topMask > 0.00999999977648258209228515625)
    {
        float2 param_5 = float2((topQ.x * 1.7999999523162841796875) + (topSeed.x * 9.0), (topQ.y * 7.0) + (topSeed.y * 5.0));
        float streak = vnoise(param_5);
        float2 param_6 = (topCell * 3.1700000762939453125) + float2(topLayer * 11.30000019073486328125);
        float param_7 = hash12(param_6);
        float param_8 = streak;
        float3 baseCol = pickImpasto(param_7, param_8, _307);
        float2 param_9 = topQ;
        float2 param_10 = topSize;
        float2 param_11 = topSeed;
        float param_12 = topMask;
        float topH = dabHeight(param_9, param_10, param_11, param_12, _307);
        float eps = fast::max(cellPx * 1.39999997615814208984375, 0.00999999977648258209228515625);
        float2 param_13 = topQ + float2(eps, 0.0);
        float2 param_14 = topSize;
        float2 param_15 = topSeed;
        float param_16 = topMask;
        float hx = dabHeight(param_13, param_14, param_15, param_16, _307) - topH;
        float2 param_17 = topQ + float2(0.0, eps);
        float2 param_18 = topSize;
        float2 param_19 = topSeed;
        float param_20 = topMask;
        float hy = dabHeight(param_17, param_18, param_19, param_20, _307) - topH;
        float param_21 = topAngle;
        float2 gradWorld = rot(param_21) * (float2(hx, hy) / float2(eps));
        float3 n = fast::normalize(float3((-gradWorld) * 0.85000002384185791015625, 1.0));
        float lightAng = 2.099999904632568359375 + ((0.550000011920928955078125 * sin((6.283185482025146484375 * _307.iTime) / 8.0)) * _307.uSpeed);
        float3 light = fast::normalize(float3(cos(lightAng) * 0.699999988079071044921875, sin(lightAng) * 0.699999988079071044921875, 1.0));
        float diff = 0.680000007152557373046875 + (0.36000001430511474609375 * fast::max(dot(n, light), 0.0));
        float3 halfVec = fast::normalize(light + float3(0.0, 0.0, 1.0));
        float spec = (powr(fast::max(dot(n, halfVec), 0.0), 34.0) * _307.uGloss) * 0.64999997615814208984375;
        float sheen = (powr(fast::max(dot(n, halfVec), 0.0), 8.0) * _307.uGloss) * 0.119999997317790985107421875;
        dabCol = fast::clamp((baseCol * diff) + float3(spec + sheen), float3(0.0), float3(1.0));
    }
    float outAlpha = mix(topMask, 1.0, _307.uBackgroundAlpha);
    float3 outRgb = mix(dabCol, mix(linen, dabCol, float3(topMask)), float3(_307.uBackgroundAlpha));
    fragColor = float4(outRgb, outAlpha);
}

fragment flair_impasto_canvas_frag_out flair_impasto_canvas_frag(constant FlairUniforms& _307 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_impasto_canvas_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1019;
    if (_307.flair_flipY > 0.5)
    {
        _1019 = _307.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1019 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1019);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _307);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

