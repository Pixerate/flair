// flair-metal-hash: 40e22bfb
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
    int uStyle;
    float uDabSize;
    float uVibration;
    float uCoverage;
    packed_float3 uGround;
    float uChalk;
    float uBoil;
    char _m20_pad[12];
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_image_pointillism_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2 fitCoverUV(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _300)
{
    int2 ts = int2(tex.get_width(), tex.get_height());
    bool _444 = ts.x <= 1;
    bool _451;
    if (!_444)
    {
        _451 = ts.y <= 1;
    }
    else
    {
        _451 = _444;
    }
    bool _458;
    if (!_451)
    {
        _458 = _300.iResolution[0u] <= 0.0;
    }
    else
    {
        _458 = _451;
    }
    bool _465;
    if (!_458)
    {
        _465 = _300.iResolution[1u] <= 0.0;
    }
    else
    {
        _465 = _458;
    }
    if (_465)
    {
        return uv;
    }
    float boxAspect = _300.iResolution[0u] / _300.iResolution[1u];
    float texAspect = float(ts.x) / float(ts.y);
    float2 _488;
    if (boxAspect > texAspect)
    {
        _488 = float2(1.0, texAspect / boxAspect);
    }
    else
    {
        _488 = float2(boxAspect / texAspect, 1.0);
    }
    float2 scale = _488;
    return ((uv - float2(0.5)) * scale) + float2(0.5);
}

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _300)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_300.uBackdrop) * _300.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_300.uBackdropAlpha * (1.0 - s.w));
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
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _300)
{
    float4 _515;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _515 = overBackdrop(param, _300);
    }
    else
    {
        float2 param_1 = fract(uv);
        _515 = float4(testCard(param_1), 1.0);
    }
    return _515;
}

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float2 boilSeed(constant FlairUniforms& _300)
{
    float2 _539;
    if (_300.uBoil > 0.0)
    {
        float2 param = float2(floor(_300.iTime * _300.uBoil), 5.30000019073486328125);
        _539 = hash22(param) * 200.0;
    }
    else
    {
        _539 = float2(0.0);
    }
    return _539;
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
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _300, texture2d<float> uImage, sampler uImageSmplr)
{
    float2 param = fragCoord / float2(_300.iResolution[0], _300.iResolution[1]);
    float2 uv = fitCoverUV(uImage, uImageSmplr, param, _300);
    float2 param_1 = uv;
    float4 pic = pictureRGBA(uImage, uImageSmplr, param_1, _300);
    float2 seed = boilSeed(_300);
    float sz = _300.uDabSize * fast::clamp(_300.iResolution[1u] / 360.0, 0.4000000059604644775390625, 1.0);
    float2 grid = (fragCoord + seed) / float2(sz);
    float pxCell = 1.0 / sz;
    float dabCover = 0.0;
    float topScore = -1.0;
    float2 bestCell = float2(0.0);
    float3 bestH = float3(0.0);
    float bestLayer = 0.0;
    float2 bestCentre = float2(0.0);
    float bestSd = 0.0;
    float2 _736;
    for (int layer = 2; layer >= 0; layer--)
    {
        float fl = float(layer);
        float2 g = grid + float2(fl * 0.4099999964237213134765625, fl * 0.670000016689300537109375);
        float2 base = floor(g - float2(0.5));
        for (int j = 0; j <= 1; j++)
        {
            for (int i = 0; i <= 1; i++)
            {
                float2 cell = base + float2(float(i), float(j));
                float2 param_2 = (cell * 2.13000011444091796875) + float2(fl * 13.69999980926513671875);
                float hz = hash12(param_2);
                if (hz > _300.uCoverage)
                {
                    continue;
                }
                float order = fl + (hz * 0.800000011920928955078125);
                if (order <= topScore)
                {
                    continue;
                }
                float2 param_3 = (cell + float2(fl * 23.1000003814697265625)) + (seed * 0.100000001490116119384765625);
                float2 hxy = hash22(param_3);
                float2 centre = (cell + float2(0.2199999988079071044921875)) + (hxy * 0.560000002384185791015625);
                float2 delta = g - centre;
                float ang = (hxy.x - 0.5) * ((_300.uStyle == 0) ? 1.7999999523162841796875 : 2.7999999523162841796875);
                float param_4 = -ang;
                float2 q = rot(param_4) * delta;
                if (_300.uStyle == 0)
                {
                    _736 = float2(0.4000000059604644775390625 + (0.119999997317790985107421875 * hxy.x), 0.319999992847442626953125 + (0.0900000035762786865234375 * hxy.y));
                }
                else
                {
                    _736 = float2(0.519999980926513671875 + (0.180000007152557373046875 * hxy.x), 0.3400000035762786865234375 + (0.119999997317790985107421875 * hxy.y));
                }
                float2 radii = _736;
                float2 r = q / radii;
                float sd = (length(r) - 1.0) * fast::min(radii.x, radii.y);
                float m = 1.0 - smoothstep(-pxCell, pxCell, sd);
                if (m > 0.0199999995529651641845703125)
                {
                    topScore = order;
                    dabCover = m;
                    bestCell = cell;
                    bestH = float3(hxy, hz);
                    bestLayer = fl;
                    bestCentre = centre;
                    bestSd = sd;
                }
            }
        }
        if (dabCover >= 0.9900000095367431640625)
        {
            break;
        }
    }
    float3 dabCol = float3(_300.uGround);
    float dabAlpha = 0.0;
    if (dabCover > 0.0199999995529651641845703125)
    {
        float2 param_5 = ((bestCentre - float2(bestLayer * 0.4099999964237213134765625, bestLayer * 0.670000016689300537109375)) * sz) / float2(_300.iResolution[0], _300.iResolution[1]);
        float2 cellUv = fitCoverUV(uImage, uImageSmplr, param_5, _300);
        float2 param_6 = cellUv;
        float4 cPic = mix(pictureRGBA(uImage, uImageSmplr, param_6, _300), pic, float4(0.3499999940395355224609375));
        dabAlpha = cPic.w;
        if (_300.uStyle == 0)
        {
            float3 param_7 = cPic.xyz;
            float3 _856 = toOklab(param_7);
            float3 lab = _856;
            float split = ((bestH.y - 0.5) * 2.0) * _300.uVibration;
            float lShift = ((bestH.x - 0.5) * 0.119999997317790985107421875) * _300.uVibration;
            lab.x = fast::clamp(lab.x + lShift, 0.0199999995529651641845703125, 0.980000019073486328125);
            lab.y += (split * 0.0900000035762786865234375);
            float2 param_8 = (bestCell * 5.69999980926513671875) + float2(bestLayer);
            lab.z += (((hash12(param_8) - 0.5) * 0.1599999964237213134765625) * _300.uVibration);
            float3 param_9 = lab;
            dabCol = fast::clamp(fromOklab(param_9), float3(0.0), float3(1.0));
        }
        else
        {
            float3 flatCol = floor((cPic.xyz * 7.0) + float3(0.5)) / float3(7.0);
            float3 chalky = mix(flatCol, mix(flatCol, (float3(_300.uGround) * 0.949999988079071044921875) + float3(0.0500000007450580596923828125), float3(0.2199999988079071044921875)), float3(_300.uChalk));
            float edgePool = smoothstep(-0.3499999940395355224609375, -0.0199999995529651641845703125, bestSd);
            dabCol = fast::clamp(chalky * (1.0 - (0.0599999986588954925537109375 * edgePool)), float3(0.0), float3(1.0));
        }
    }
    float2 param_10 = fragCoord * 0.37999999523162841796875;
    float2 param_11 = fragCoord;
    float paperGrain = ((vnoise(param_10) - 0.5) * 0.0599999986588954925537109375) + ((hash12(param_11) - 0.5) * 0.02999999932944774627685546875);
    float3 paper = fast::clamp(float3(_300.uGround) * (1.0 + paperGrain), float3(0.0), float3(1.0));
    float3 col = mix(paper, dabCol, float3(dabCover));
    float outAlpha = fast::clamp(fast::max(pic.w, dabCover * dabAlpha), 0.0, 1.0);
    fragColor = float4(col, outAlpha);
}

fragment flair_image_pointillism_frag_out flair_image_pointillism_frag(constant FlairUniforms& _300 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], sampler uImageSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_image_pointillism_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1006;
    if (_300.flair_flipY > 0.5)
    {
        _1006 = _300.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1006 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1006);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _300, uImage, uImageSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

