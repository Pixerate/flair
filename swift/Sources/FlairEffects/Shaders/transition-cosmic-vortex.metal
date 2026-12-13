// flair-metal-hash: eccfa34d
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
    uint uAnimate;
    float uProgress;
    float3 uColorA;
    float3 uColorB;
    packed_float3 uGold;
    float uTwist;
    float uPixels;
    float uFlash;
    char _m21_pad[8];
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_transition_cosmic_vortex_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float progress(constant FlairUniforms& _209)
{
    float _375;
    if (_209.uAnimate != 0u)
    {
        _375 = smoothstep(0.07999999821186065673828125, 0.920000016689300537109375, 0.5 - (0.5 * cos((_209.iTime * 6.283185482025146484375) / 4.0)));
    }
    else
    {
        _375 = _209.uProgress;
    }
    return _375;
}

static inline __attribute__((always_inline))
float2x2 rot(thread const float& a)
{
    float c = cos(a);
    float s = sin(a);
    return float2x2(float2(c, s), float2(-s, c));
}

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _209)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_209.uBackdrop) * _209.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_209.uBackdropAlpha * (1.0 - s.w));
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
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _209)
{
    float4 _350;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _350 = overBackdrop(param, _209);
    }
    else
    {
        float2 param_1 = fract(uv);
        _350 = float4(testCard(param_1), 1.0);
    }
    return _350;
}

static inline __attribute__((always_inline))
float4 vortexSample(texture2d<float> tex, sampler texSmplr, thread const float2& uv, thread const float2& chromaShift, thread const float& chromaAmt, constant FlairUniforms& _209)
{
    float2 param = fast::clamp(uv, float2(0.0), float2(1.0));
    float4 center = pictureRGBA(tex, texSmplr, param, _209);
    if (chromaAmt <= 0.00019999999494757503271102905273438)
    {
        return center;
    }
    float2 param_1 = fast::clamp(uv + chromaShift, float2(0.0), float2(1.0));
    float4 rTap = pictureRGBA(tex, texSmplr, param_1, _209);
    float2 param_2 = fast::clamp(uv - chromaShift, float2(0.0), float2(1.0));
    float4 bTap = pictureRGBA(tex, texSmplr, param_2, _209);
    return float4(rTap.x, center.y, bTap.z, center.w);
}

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
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _209, texture2d<float> uFrom, sampler uFromSmplr, texture2d<float> uTo, sampler uToSmplr)
{
    float2 uv = fragCoord / float2(_209.iResolution[0], _209.iResolution[1]);
    float aspect = _209.iResolution[0u] / _209.iResolution[1u];
    float2 p = float2((uv.x - 0.5) * aspect, uv.y - 0.5);
    float r = length(p);
    float ang = precise::atan2(p.y, p.x);
    float t = progress(_209);
    float on = fast::max(sin(3.1415927410125732421875 * t), 0.0);
    float peak = powr(on, 1.35000002384185791015625);
    float spinFrom = ((_209.uTwist * t) * t) * (1.25 - (0.550000011920928955078125 * fast::clamp(r, 0.0, 1.2000000476837158203125)));
    float spinTo = (((-_209.uTwist) * (1.0 - t)) * (1.0 - t)) * (1.25 - (0.550000011920928955078125 * fast::clamp(r, 0.0, 1.2000000476837158203125)));
    float zoomFrom = 1.0 + ((0.550000011920928955078125 * t) * t);
    float zoomTo = 1.0 + ((0.550000011920928955078125 * (1.0 - t)) * (1.0 - t));
    float param = spinFrom;
    float2 pFrom = (rot(param) * p) * zoomFrom;
    float param_1 = spinTo;
    float2 pTo = (rot(param_1) * p) * zoomTo;
    float2 uvFrom = float2((pFrom.x / aspect) + 0.5, pFrom.y + 0.5);
    float2 uvTo = float2((pTo.x / aspect) + 0.5, pTo.y + 0.5);
    float chroma = (0.00999999977648258209228515625 * peak) * smoothstep(0.0500000007450580596923828125, 0.64999997615814208984375, r);
    float2 radDir = (p / float2(fast::max(r, 9.9999997473787516355514526367188e-05))) * float2(1.0 / aspect, 1.0);
    float2 param_2 = uvFrom;
    float2 param_3 = radDir * chroma;
    float param_4 = chroma;
    float4 cFrom = vortexSample(uFrom, uFromSmplr, param_2, param_3, param_4, _209);
    float2 param_5 = uvTo;
    float2 param_6 = radDir * chroma;
    float param_7 = chroma;
    float4 cTo = vortexSample(uTo, uToSmplr, param_5, param_6, param_7, _209);
    float blendCut = smoothstep(0.319999992847442626953125, 0.680000007152557373046875, t);
    float4 col = mix(cFrom, cTo, float4(blendCut));
    float4 _620 = col;
    float3 _622 = _620.xyz * mix(1.0, 0.1599999964237213134765625 + (0.36000001430511474609375 * smoothstep(0.0500000007450580596923828125, 0.7200000286102294921875, r)), peak * 0.920000016689300537109375);
    col.x = _622.x;
    col.y = _622.y;
    col.z = _622.z;
    float2 dir = float2(cos(ang), sin(ang));
    float logR = log(fast::max(r, 0.017999999225139617919921875));
    float2 param_8 = (dir * 2.2000000476837158203125) + float2((logR * 1.39999997615814208984375) - (t * 2.599999904632568359375), t * 1.7999999523162841796875);
    float warp = (vnoise(param_8) - 0.5) * 2.400000095367431640625;
    float armA = 0.5 + (0.5 * sin((((ang * 3.0) - (logR * 4.599999904632568359375)) - (t * 12.0)) + warp));
    float armB = 0.5 + (0.5 * sin(((((ang * 4.0) - (logR * 5.19999980926513671875)) - (t * 13.0)) - (warp * 0.800000011920928955078125)) + 2.0940001010894775390625));
    float ribbon1 = smoothstep(0.60000002384185791015625, 0.920000016689300537109375, armA) * 0.660000026226043701171875;
    float ribbon2 = smoothstep(0.62000000476837158203125, 0.930000007152557373046875, armB) * 0.7200000286102294921875;
    float goldLine = smoothstep(0.97200000286102294921875, 0.9969999790191650390625, abs(sin(((((ang * 2.0) - (logR * 4.19999980926513671875)) - (t * 11.0)) + (warp * 1.35000002384185791015625)) + 0.699999988079071044921875)));
    float radialMask = smoothstep(0.02999999932944774627685546875, 0.1500000059604644775390625, r) * (1.0 - smoothstep(0.680000007152557373046875, 1.17999994754791259765625, r));
    float3 vortexRgb = (((_209.uColorA * ribbon1) * 0.699999988079071044921875) + ((_209.uColorB * ribbon2) * 0.75)) + (float3(_209.uGold) * ((goldLine * 1.10000002384185791015625) + ((ribbon1 * ribbon2) * 0.2800000011920928955078125)));
    float4 _765 = col;
    float4 _767 = col;
    float3 _778 = mix(_765.xyz, fast::clamp(_767.xyz + vortexRgb, float3(0.0), float3(1.0)), float3(peak * radialMask));
    col.x = _778.x;
    col.y = _778.y;
    col.z = _778.z;
    if ((_209.uPixels > 0.00999999977648258209228515625) && (peak > 0.0199999995529651641845703125))
    {
        float param_9 = (-t) * 3.599999904632568359375;
        float2 sp = rot(param_9) * p;
        float gridScale = 22.0;
        float2 g = sp * gridScale;
        float2 cell = floor(g);
        float2 f = fract(g) - float2(0.5);
        float param_10 = t * 3.599999904632568359375;
        float2 cellWorld = rot(param_10) * ((cell + float2(0.5)) / float2(gridScale));
        float rc = length(cellWorld);
        float ac = precise::atan2(cellWorld.y, cellWorld.x);
        float armBand = 0.5 + (0.5 * sin(((ac * 2.0) - (log(fast::max(rc, 0.0199999995529651641845703125)) * 3.599999904632568359375)) - (t * 10.0)));
        float2 param_11 = (cell * 1.730000019073486328125) + float2(3.099999904632568359375);
        float h = hash12(param_11);
        float isLit = step(0.680000007152557373046875 - ((0.25 * armBand) * peak), h);
        if (isLit > 0.5)
        {
            float2 param_12 = cell + float2(9.3999996185302734375);
            float2 jitter = (hash22(param_12) - float2(0.5)) * 0.25;
            float2 q = f - jitter;
            float2 param_13 = cell + float2(21.700000762939453125);
            float sz = (0.14000000059604644775390625 + (0.180000007152557373046875 * hash12(param_13))) * (0.64999997615814208984375 + (0.449999988079071044921875 * peak));
            float box = fast::max(abs(q.x), abs(q.y)) - sz;
            float sqFill = 1.0 - smoothstep(-0.039999999105930328369140625, 0.039999999105930328369140625, box);
            float sqGlow = exp((-fast::max(box, 0.0)) * 10.0) * 0.3499999940395355224609375;
            float3 _933;
            if (h > 0.89999997615814208984375)
            {
                _933 = float3(1.0, 0.959999978542327880859375, 1.0);
            }
            else
            {
                float3 _942;
                if (h > 0.790000021457672119140625)
                {
                    _942 = _209.uColorB;
                }
                else
                {
                    _942 = _209.uColorA;
                }
                _933 = _942;
            }
            float3 sqCol = _933;
            float sqMask = ((smoothstep(0.0599999986588954925537109375, 0.20000000298023223876953125, rc) * (1.0 - smoothstep(0.550000011920928955078125, 1.019999980926513671875, rc))) * _209.uPixels) * peak;
            float4 _975 = col;
            float3 _977 = _975.xyz + ((sqCol * ((sqFill * 0.85000002384185791015625) + sqGlow)) * sqMask);
            col.x = _977.x;
            col.y = _977.y;
            col.z = _977.z;
        }
    }
    float flashPeak = powr(on, 2.7999999523162841796875) * _209.uFlash;
    float rays = 0.7799999713897705078125 + (0.2199999988079071044921875 * cos((ang * 10.0) + (t * 8.0)));
    float coreFlash = (exp(((-r) * r) * mix(48.0, 16.0, powr(on, 2.0))) * flashPeak) * 1.10000002384185791015625;
    float haloFlash = ((exp((-r) * 6.80000019073486328125) * rays) * flashPeak) * 0.4799999892711639404296875;
    float4 _1042 = col;
    float3 _1044 = _1042.xyz + (mix(float3(_209.uGold), float3(1.0, 0.980000019073486328125, 0.939999997615814208984375), float3(fast::clamp(coreFlash * 0.75, 0.0, 1.0))) * (coreFlash + haloFlash));
    col.x = _1044.x;
    col.y = _1044.y;
    col.z = _1044.z;
    fragColor = float4(fast::clamp(col.xyz, float3(0.0), float3(1.0)), col.w);
}

fragment flair_transition_cosmic_vortex_frag_out flair_transition_cosmic_vortex_frag(constant FlairUniforms& _209 [[buffer(0)]], texture2d<float> uFrom [[texture(1)]], texture2d<float> uTo [[texture(2)]], sampler uFromSmplr [[sampler(1)]], sampler uToSmplr [[sampler(2)]], float4 gl_FragCoord [[position]])
{
    flair_transition_cosmic_vortex_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1074;
    if (_209.flair_flipY > 0.5)
    {
        _1074 = _209.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1074 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1074);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _209, uFrom, uFromSmplr, uTo, uToSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

