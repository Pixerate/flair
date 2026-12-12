// flair-metal-hash: 0059f79e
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
    packed_float3 uLace;
    float uScale;
    float uCells;
    float uComb;
    float uGloss;
    float uSpeed;
};

struct flair_acrylic_pour_frag_out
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
float fbm(thread float2& p, thread const int& octaves)
{
    float sum = 0.0;
    float amp = 0.5;
    float2x2 turn = float2x2(float2(0.800000011920928955078125, 0.60000002384185791015625), float2(-0.60000002384185791015625, 0.800000011920928955078125));
    for (int i = 0; i < 8; i++)
    {
        if (i >= octaves)
        {
            break;
        }
        float2 param = p;
        sum += (amp * vnoise(param));
        p = ((turn * p) * 2.019999980926513671875) + float2(17.0);
        amp *= 0.5;
    }
    return sum;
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
    float3 _309 = toOklab(param);
    float3 param_1 = b;
    float3 _312 = toOklab(param_1);
    float3 param_2 = mix(_309, _312, float3(t));
    return fromOklab(param_2);
}

static inline __attribute__((always_inline))
float3 pourBand(thread const float& v, constant FlairUniforms& _336)
{
    float f = fract(v);
    if (f < 0.3300000131130218505859375)
    {
        float3 param = _336.uColorA;
        float3 param_1 = _336.uColorB;
        float param_2 = smoothstep(0.0, 0.3300000131130218505859375, f);
        return oklabMix(param, param_1, param_2);
    }
    if (f < 0.660000026226043701171875)
    {
        float3 param_3 = _336.uColorB;
        float3 param_4 = _336.uColorC;
        float param_5 = smoothstep(0.3300000131130218505859375, 0.660000026226043701171875, f);
        return oklabMix(param_3, param_4, param_5);
    }
    float3 param_6 = _336.uColorC;
    float3 param_7 = _336.uColorA;
    float param_8 = smoothstep(0.660000026226043701171875, 1.0, f);
    return oklabMix(param_6, param_7, param_8);
}

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _336)
{
    float2 p = ((fragCoord - (float2(_336.iResolution[0], _336.iResolution[1]) * 0.5)) / float2(_336.iResolution[1u])) * _336.uScale;
    float t = _336.iTime * _336.uSpeed;
    float2 param = p + float2(0.0, t * 0.4000000059604644775390625);
    int param_1 = 4;
    float _413 = fbm(param, param_1);
    float2 param_2 = p + float2(5.19999980926513671875, 1.2999999523162841796875 - (t * 0.300000011920928955078125));
    int param_3 = 4;
    float _425 = fbm(param_2, param_3);
    float2 q = float2(_413, _425);
    float2 combed = p + (q * 1.64999997615814208984375);
    combed.y += ((_336.uComb * 0.2800000011920928955078125) * sin((combed.x * 5.19999980926513671875) + (1.39999997615814208984375 * sin((combed.y * 2.400000095367431640625) + (t * 0.5)))));
    combed.x += ((_336.uComb * 0.180000007152557373046875) * cos((combed.y * 4.099999904632568359375) - (t * 0.300000011920928955078125)));
    float2 param_4 = combed;
    int param_5 = 3;
    float _480 = fbm(param_4, param_5);
    float swirl = _480;
    float param_6 = (swirl * 2.400000095367431640625) + (combed.x * 0.1599999964237213134765625);
    float3 basePaint = pourBand(param_6, _336);
    float2 cp = (p + (q * 0.60000002384185791015625)) * 2.400000095367431640625;
    float2 baseCell = floor(cp);
    float f1 = 1000000000.0;
    float f2 = 1000000000.0;
    float2 bestId = baseCell;
    for (int j = -1; j <= 1; j++)
    {
        for (int i = -1; i <= 1; i++)
        {
            float2 c = baseCell + float2(float(i), float(j));
            float2 param_7 = c + float2(13.69999980926513671875);
            float2 h = hash22(param_7);
            float2 site = ((c + float2(0.20000000298023223876953125)) + (h * 0.60000002384185791015625)) + (float2(sin((t * 0.89999997615814208984375) + (h.x * 6.280000209808349609375)), cos((t * 0.800000011920928955078125) + (h.y * 6.280000209808349609375))) * 0.07999999821186065673828125);
            float d = distance(cp, site);
            if (d < f1)
            {
                f2 = f1;
                f1 = d;
                bestId = c;
            }
            else
            {
                if (d < f2)
                {
                    f2 = d;
                }
            }
        }
    }
    float2 param_8 = (bestId * 2.309999942779541015625) + float2(4.099999904632568359375);
    float cellSeed = hash12(param_8);
    float activeCell = step(1.0 - (_336.uCells * 0.87999999523162841796875), cellSeed) * smoothstep(0.1500000059604644775390625, 0.75, swirl);
    float edge = f2 - f1;
    float cellBody = smoothstep(0.0500000007450580596923828125, 0.1599999964237213134765625, edge) * activeCell;
    float laceRim = (smoothstep(0.0, 0.04500000178813934326171875, edge) * (1.0 - smoothstep(0.04500000178813934326171875, 0.12999999523162841796875, edge))) * activeCell;
    float param_9 = ((cellSeed * 2.7000000476837158203125) + (f1 * 0.85000002384185791015625)) + 0.3499999940395355224609375;
    float3 innerCell = pourBand(param_9, _336);
    float3 col = mix(basePaint, innerCell, float3(cellBody * 0.920000016689300537109375));
    float3 param_10 = col;
    float3 param_11 = float3(_336.uLace);
    float param_12 = laceRim * 0.7799999713897705078125;
    col = oklabMix(param_10, param_11, param_12);
    float ridge = (smoothstep(0.0599999986588954925537109375, 0.0, abs(fract((swirl * 2.400000095367431640625) + (combed.x * 0.1599999964237213134765625)) - 0.5)) * 0.3499999940395355224609375) + laceRim;
    col = fast::min(col + float3((ridge * _336.uGloss) * 0.23999999463558197021484375), float3(1.0));
    fragColor = float4(col, 1.0);
}

fragment flair_acrylic_pour_frag_out flair_acrylic_pour_frag(constant FlairUniforms& _336 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_acrylic_pour_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _705;
    if (_336.flair_flipY > 0.5)
    {
        _705 = _336.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _705 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _705);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _336);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

