// flair-metal-hash: 5aecac0e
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
    float3 uSkyTop;
    float3 uSkyHorizon;
    float3 uFoliage;
    packed_float3 uSunColor;
    float uWindSpeed;
    float uWindGust;
    float uWarmth;
    float uHaze;
    float uMotes;
    float uWildflowers;
};

struct flair_meadow_breeze_frag_out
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
float windField(thread const float& x, thread const float& t, thread const float& gustStr, thread const float& seed)
{
    float primary = (sin(((x * 1.4500000476837158203125) - (t * 2.099999904632568359375)) + sin((x * 0.449999988079071044921875) - (t * 0.75))) * 0.5) + 0.5;
    float2 param = float2((x * 0.550000011920928955078125) - (t * 0.64999997615814208984375), seed);
    float gust = vnoise(param);
    return mix(primary, (primary * 0.550000011920928955078125) + (gust * 0.75), gustStr);
}

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float4 meadowLayer(thread const float& x, thread const float& y, thread const float& px, thread const float& baseH, thread const float& freq, thread const float& t, thread const float& gustStr, thread const float& seed, thread float& flowerKind, constant FlairUniforms& _436)
{
    flowerKind = 0.0;
    float maxReach = 0.2199999988079071044921875;
    if (y > (baseH + maxReach))
    {
        return float4(0.0);
    }
    if (y < (baseH - 0.00999999977648258209228515625))
    {
        float param = x;
        float param_1 = t;
        float param_2 = gustStr;
        float param_3 = seed;
        return float4(1.0, 0.0, windField(param, param_1, param_2, param_3), 0.0);
    }
    float ci = floor(x * freq);
    int reach = int(ceil(0.07999999821186065673828125 * freq)) + 1;
    float cov = 0.0;
    float sumH = 0.0;
    float sumWave = 0.0;
    float flower = 0.0;
    for (int k = -1; k <= 6; k++)
    {
        if ((k > reach) || (cov > 0.99500000476837158203125))
        {
            break;
        }
        float id = ci - float(k);
        float2 param_4 = float2(id, seed);
        float2 rnd = hash22(param_4);
        float bx = ((id + 0.25) + (0.5 * rnd.x)) / freq;
        float2 param_5 = float2(bx * 2.5, seed + 4.099999904632568359375);
        float bh = (0.07500000298023223876953125 + (0.104999996721744537353515625 * rnd.y)) * (0.85000002384185791015625 + (0.300000011920928955078125 * vnoise(param_5)));
        float rise = y - baseH;
        if (rise > (bh + 0.01200000010430812835693359375))
        {
            continue;
        }
        float param_6 = bx;
        float param_7 = t;
        float param_8 = gustStr;
        float param_9 = seed;
        float wv = windField(param_6, param_7, param_8, param_9);
        float lean = ((rnd.x - 0.4199999868869781494140625) * 0.017999999225139617919921875) + ((0.01200000010430812835693359375 + (0.054999999701976776123046875 * wv)) * (0.60000002384185791015625 + (0.4000000059604644775390625 * rnd.y)));
        float2 param_10 = float2(id, seed + 19.299999237060546875);
        float fRnd = hash12(param_10);
        bool _441 = _436.uWildflowers > 0.00999999977648258209228515625;
        bool _450;
        if (_441)
        {
            _450 = fRnd < (_436.uWildflowers * 0.180000007152557373046875);
        }
        else
        {
            _450 = _441;
        }
        if (_450)
        {
            float fd = length(float2((x - bx) - lean, rise - bh));
            float fRadius = (0.0054999999701976776123046875 + (0.0035000001080334186553955078125 * rnd.y)) * (0.800000011920928955078125 + (0.20000000298023223876953125 * sin((t * 2.0) + id)));
            float w = (1.0 - cov) * (1.0 - smoothstep(fRadius - px, fRadius + px, fd));
            if (w > 0.0)
            {
                if (flower <= 0.0)
                {
                    flowerKind = 0.300000011920928955078125 + (0.699999988079071044921875 * fract(fRnd * 37.0));
                }
                cov += w;
                flower += w;
                sumH += w;
                sumWave += (w * wv);
            }
        }
        float fy = fast::clamp(rise / bh, 0.0, 1.0);
        float cx = bx + ((lean * fy) * fy);
        float halfW = (0.800000011920928955078125 / freq) * (1.0 - (0.949999988079071044921875 * fy));
        float blade = 1.0 - smoothstep((-px) * 1.2000000476837158203125, px * 1.2000000476837158203125, abs(x - cx) - halfW);
        float tip = 1.0 - smoothstep(bh - (px * 2.0), bh + px, rise);
        float w_1 = ((1.0 - cov) * blade) * tip;
        cov += w_1;
        sumH += (w_1 * fy);
        sumWave += (w_1 * wv);
    }
    if (cov <= 0.0)
    {
        return float4(0.0);
    }
    return float4(cov, sumH / cov, sumWave / cov, flower / cov);
}

static inline __attribute__((always_inline))
float motesLayer(thread const float2& p, thread const float& t, thread const float& windStr, thread const float& scale, thread const float& seed)
{
    float2 mp = p * scale;
    mp.x -= (t * (0.2800000011920928955078125 + (0.3499999940395355224609375 * windStr)));
    mp.y -= (t * 0.0500000007450580596923828125);
    float2 id = floor(mp);
    float2 gv = fract(mp) - float2(0.5);
    float2 param = id + float2(seed);
    float2 rnd = hash22(param);
    if (rnd.x < 0.550000011920928955078125)
    {
        return 0.0;
    }
    float2 off = (rnd - float2(0.5)) * 0.550000011920928955078125;
    off.x += (0.119999997317790985107421875 * sin((t * 1.2999999523162841796875) + (rnd.y * 6.280000209808349609375)));
    off.y += (0.14000000059604644775390625 * cos((t * 1.7000000476837158203125) + (rnd.x * 6.280000209808349609375)));
    float d = length(gv - off);
    float r = 0.02999999932944774627685546875 + (0.039999999105930328369140625 * rnd.y);
    float glow = (smoothstep(r * 2.7999999523162841796875, 0.0, d) * 0.449999988079071044921875) + (smoothstep(r, r * 0.20000000298023223876953125, d) * 0.75);
    return glow * (0.60000002384185791015625 + (0.4000000059604644775390625 * sin((t * 2.5) + (rnd.x * 12.0))));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _436)
{
    float2 uv = fragCoord / float2(_436.iResolution[0], _436.iResolution[1]);
    float aspect = _436.iResolution[0u] / _436.iResolution[1u];
    float x = uv.x * aspect;
    float y = uv.y;
    float px = 1.0 / _436.iResolution[1u];
    float t = _436.iTime * _436.uWindSpeed;
    float3 goldTop = mix(_436.uSkyTop, float3(0.2800000011920928955078125, 0.36000001430511474609375, 0.579999983310699462890625), float3(0.550000011920928955078125));
    float3 goldHorizon = mix(_436.uSkyHorizon, float3(1.0, 0.680000007152557373046875, 0.4199999868869781494140625), float3(0.7799999713897705078125));
    float3 skyTop = mix(_436.uSkyTop, goldTop, float3(_436.uWarmth));
    float3 skyHorizon = mix(_436.uSkyHorizon, goldHorizon, float3(_436.uWarmth));
    float3 sunCol = mix(float3(_436.uSunColor), float3(1.0, 0.7200000286102294921875, 0.3499999940395355224609375), float3(_436.uWarmth * 0.75));
    float3 col = mix(skyHorizon, skyTop, float3(powr(fast::clamp(y, 0.0, 1.0), 0.64999997615814208984375)));
    float2 sunPos = float2(aspect * 0.7400000095367431640625, mix(0.7599999904632568359375, 0.4199999868869781494140625, _436.uWarmth));
    float sd = length(float2(x, y) - sunPos);
    col += (sunCol * ((exp((-sd) * 3.7999999523162841796875) * (0.319999992847442626953125 + (0.2800000011920928955078125 * _436.uWarmth))) + (smoothstep(0.054999999701976776123046875, 0.02500000037252902984619140625, sd) * 0.550000011920928955078125)));
    if (y > 0.3400000035762786865234375)
    {
        float2 param = float2((x * 1.14999997615814208984375) - (t * 0.02500000037252902984619140625), (y * 4.19999980926513671875) + 1.7000000476837158203125);
        int param_1 = 3;
        float _868 = fbm(param, param_1);
        float cloudN = _868;
        float cloudMask = smoothstep(0.4799999892711639404296875, 0.7799999713897705078125, cloudN) * smoothstep(0.3400000035762786865234375, 0.550000011920928955078125, y);
        float3 cloudCol = mix(float3(0.980000019073486328125, 0.9900000095367431640625, 1.0), sunCol * 1.0499999523162841796875, float3(0.25 + (0.449999988079071044921875 * _436.uWarmth)));
        col = mix(col, cloudCol, float3(cloudMask * 0.519999980926513671875));
    }
    float2 param_2 = float2(x * 2.7999999523162841796875, 1.2000000476837158203125);
    float farRidge = ((0.439999997615814208984375 + (0.048000000417232513427734375 * sin((x * 1.5499999523162841796875) + 0.4000000059604644775390625))) + (0.02199999988079071044921875 * sin((x * 3.400000095367431640625) - 1.10000002384185791015625))) + (0.02500000037252902984619140625 * vnoise(param_2));
    float2 param_3 = float2(x * 26.0, 3.7000000476837158203125);
    float2 param_4 = float2(x * 58.0, 9.1000003814697265625);
    float treeCanopy = ((0.0240000002086162567138671875 * vnoise(param_3)) + (0.01400000043213367462158203125 * vnoise(param_4))) + (0.008000000379979610443115234375 * abs(sin(x * 42.0)));
    float hTrees = farRidge + treeCanopy;
    float farMask = 1.0 - smoothstep(hTrees - (px * 2.0), hTrees + (px * 2.0), y);
    float3 treeBase = _436.uFoliage * float3(0.4199999868869781494140625, 0.519999980926513671875, 0.540000021457672119140625);
    float3 treeCol = mix(treeBase, skyHorizon, float3(0.4199999868869781494140625 + (0.4799999892711639404296875 * _436.uHaze)));
    col = mix(col, treeCol, float3(farMask));
    float2 param_5 = float2(x * 3.599999904632568359375, 5.30000019073486328125);
    float hMid = ((0.300000011920928955078125 + (0.0419999994337558746337890625 * sin((x * 1.25) + 2.2000000476837158203125))) + (0.01600000075995922088623046875 * sin((x * 2.900000095367431640625) + 0.60000002384185791015625))) + (0.017999999225139617919921875 * vnoise(param_5));
    float midMask = 1.0 - smoothstep(hMid - (px * 2.0), hMid + (px * 2.0), y);
    if (midMask > 0.001000000047497451305389404296875)
    {
        float2 param_6 = float2((x * 1.5) - (t * 0.070000000298023223876953125), (y * 4.5) + 2.0);
        float dapple = smoothstep(0.300000011920928955078125, 0.7200000286102294921875, vnoise(param_6));
        float param_7 = x * 1.2000000476837158203125;
        float param_8 = t * 0.89999997615814208984375;
        float param_9 = _436.uWindGust;
        float param_10 = 7.099999904632568359375;
        float midWave = windField(param_7, param_8, param_9, param_10);
        float3 midShade = _436.uFoliage * mix(float3(0.449999988079071044921875, 0.550000011920928955078125, 0.4199999868869781494140625), float3(0.550000011920928955078125, 0.449999988079071044921875, 0.319999992847442626953125), float3(_436.uWarmth * 0.5));
        float3 midLit = mix(_436.uFoliage * float3(1.14999997615814208984375, 1.2200000286102294921875, 0.7799999713897705078125), sunCol * 0.920000016689300537109375, float3(0.25 + (0.300000011920928955078125 * _436.uWarmth)));
        float3 midCol = mix(midShade, midLit, float3(fast::clamp((dapple * 0.7200000286102294921875) + (midWave * 0.2800000011920928955078125), 0.0, 1.0)));
        midCol = mix(midCol, skyHorizon, float3((0.180000007152557373046875 + (0.4199999868869781494140625 * _436.uHaze)) * smoothstep(0.180000007152557373046875, hMid, y)));
        col = mix(col, midCol, float3(midMask));
    }
    float param_11 = x;
    float param_12 = y;
    float param_13 = px;
    float param_14 = 0.189999997615814208984375 + (0.014999999664723873138427734375 * sin((x * 1.89999997615814208984375) + 0.5));
    float param_15 = 54.0;
    float param_16 = t;
    float param_17 = _436.uWindGust;
    float param_18 = 11.30000019073486328125;
    float param_19;
    float4 _1145 = meadowLayer(param_11, param_12, param_13, param_14, param_15, param_16, param_17, param_18, param_19, _436);
    float backKind = param_19;
    float4 backGrass = _1145;
    if (backGrass.x > 0.001000000047497451305389404296875)
    {
        float2 param_20 = float2((x * 1.39999997615814208984375) - (t * 0.0900000035762786865234375), 8.19999980926513671875);
        float dappleBack = smoothstep(0.2800000011920928955078125, 0.7400000095367431640625, vnoise(param_20));
        float3 gDark = _436.uFoliage * float3(0.36000001430511474609375, 0.4600000083446502685546875, 0.3400000035762786865234375);
        float3 gLit = mix(_436.uFoliage * float3(1.12000000476837158203125, 1.25, 0.7200000286102294921875), sunCol * 0.949999988079071044921875, float3(0.2199999988079071044921875 + (0.319999992847442626953125 * _436.uWarmth)));
        float3 gCol = mix(gDark, gLit, float3(fast::clamp(((backGrass.y * 0.550000011920928955078125) + (backGrass.z * 0.3499999940395355224609375)) + (dappleBack * 0.3499999940395355224609375), 0.0, 1.0)));
        if (backGrass.w > 0.001000000047497451305389404296875)
        {
            float3 flCol = mix(float3(1.0, 0.959999978542327880859375, 0.75), float3(0.980000019073486328125, 0.7799999713897705078125, 0.87999999523162841796875), float3(step(0.64999997615814208984375, backKind)));
            gCol = mix(gCol, flCol * mix(float3(1.0), sunCol, float3(_436.uWarmth * 0.5)), float3(0.89999997615814208984375 * backGrass.w));
        }
        gCol = mix(gCol, skyHorizon, float3(0.07999999821186065673828125 + (0.2199999988079071044921875 * _436.uHaze)));
        col = mix(col, gCol, float3(backGrass.x));
    }
    float param_21 = x;
    float param_22 = y;
    float param_23 = px;
    float param_24 = 0.085000000894069671630859375 + (0.01200000010430812835693359375 * sin((x * 1.39999997615814208984375) - 0.800000011920928955078125));
    float param_25 = 36.0;
    float param_26 = t * 1.08000004291534423828125;
    float param_27 = _436.uWindGust;
    float param_28 = 23.700000762939453125;
    float param_29;
    float4 _1273 = meadowLayer(param_21, param_22, param_23, param_24, param_25, param_26, param_27, param_28, param_29, _436);
    float fgKind = param_29;
    float4 fgGrass = _1273;
    if (fgGrass.x > 0.001000000047497451305389404296875)
    {
        float3 fgRoot = _436.uFoliage * float3(0.1599999964237213134765625, 0.23999999463558197021484375, 0.17000000178813934326171875);
        float3 fgTip = mix(_436.uFoliage * float3(0.87999999523162841796875, 1.08000004291534423828125, 0.579999983310699462890625), sunCol * 0.89999997615814208984375, float3(0.2800000011920928955078125 + (0.3499999940395355224609375 * _436.uWarmth)));
        float3 fgCol = mix(fgRoot, fgTip, float3(fast::clamp(powr(fgGrass.y, 1.35000002384185791015625) * (0.64999997615814208984375 + (0.449999988079071044921875 * fgGrass.z)), 0.0, 1.0)));
        if (fgGrass.w > 0.001000000047497451305389404296875)
        {
            float3 flCol_1 = mix(float3(1.0, 0.920000016689300537109375, 0.449999988079071044921875), float3(0.980000019073486328125, 0.959999978542327880859375, 0.920000016689300537109375), float3(step(0.5, fgKind)));
            fgCol = mix(fgCol, flCol_1 * mix(float3(1.0), sunCol, float3(_436.uWarmth * 0.449999988079071044921875)), float3(0.949999988079071044921875 * fgGrass.w));
        }
        col = mix(col, fgCol, float3(fgGrass.x));
    }
    if (_436.uMotes > 0.004999999888241291046142578125)
    {
        float2 param_30 = float2(x, y);
        float param_31 = t;
        float param_32 = _436.uWindSpeed;
        float param_33 = 6.5;
        float param_34 = 31.1000003814697265625;
        float m1 = motesLayer(param_30, param_31, param_32, param_33, param_34);
        float2 param_35 = float2(x, y);
        float param_36 = t * 1.25;
        float param_37 = _436.uWindSpeed;
        float param_38 = 11.0;
        float param_39 = 47.90000152587890625;
        float m2 = motesLayer(param_35, param_36, param_37, param_38, param_39) * 0.75;
        float3 moteCol = mix(float3(1.0, 0.980000019073486328125, 0.87999999523162841796875), sunCol, float3(0.449999988079071044921875 + (0.4000000059604644775390625 * _436.uWarmth)));
        col += (((moteCol * (m1 + m2)) * _436.uMotes) * 0.75);
    }
    fragColor = float4(col, 1.0);
}

fragment flair_meadow_breeze_frag_out flair_meadow_breeze_frag(constant FlairUniforms& _436 [[buffer(0)]], float4 gl_FragCoord [[position]])
{
    flair_meadow_breeze_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1424;
    if (_436.flair_flipY > 0.5)
    {
        _1424 = _436.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1424 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1424);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _436);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

