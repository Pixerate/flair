// flair-metal-hash: b6870a91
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
    float uTilt;
    float uTurn;
    float uStart;
    float uEnd;
    float uPerspective;
    float uScale;
    float uCorner;
    float uSheen;
    float uShadow;
    uint uExitTilt;
    char _m23_pad[8];
    packed_float3 uBackdrop;
    float uBackdropAlpha;
    uint uDemo;
};

struct flair_scroll_tilt_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
bool scrollDemo(constant FlairUniforms& _84)
{
    bool _370 = _84.uDemo != 0u;
    bool _381;
    if (_370)
    {
        _381 = dot(_84.iScroll, _84.iScroll) == 0.0;
    }
    else
    {
        _381 = _370;
    }
    return _381;
}

static inline __attribute__((always_inline))
float4 scroll(constant FlairUniforms& _84)
{
    if (!scrollDemo(_84))
    {
        return _84.iScroll;
    }
    float ph = fract(_84.iTime / 6.0);
    float _400;
    if (ph < 0.5)
    {
        _400 = (ph * 2.400000095367431640625) - 0.100000001490116119384765625;
    }
    else
    {
        _400 = ((1.0 - ph) * 2.400000095367431640625) - 0.100000001490116119384765625;
    }
    float u = fast::clamp(_400, 0.0, 1.0);
    float x = (u * u) * (3.0 - (2.0 * u));
    float moving = float((u > 0.0) && (u < 1.0));
    float v = (((((moving * 6.0) * u) * (1.0 - u)) * 0.4000000059604644775390625) * 2.0) * ((ph < 0.5) ? 1.0 : (-1.0));
    return float4(x, x, v, moving);
}

static inline __attribute__((always_inline))
float tiltBoxSDF(thread const float2& p, thread const float2& b, thread const float& r)
{
    float2 q = abs(p) - (b - float2(r));
    return (length(fast::max(q, float2(0.0))) + fast::min(fast::max(q.x, q.y), 0.0)) - r;
}

static inline __attribute__((always_inline))
float2 fitCoverUV(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _84)
{
    int2 ts = int2(tex.get_width(), tex.get_height());
    bool _230 = ts.x <= 1;
    bool _237;
    if (!_230)
    {
        _237 = ts.y <= 1;
    }
    else
    {
        _237 = _230;
    }
    bool _245;
    if (!_237)
    {
        _245 = _84.iResolution[0u] <= 0.0;
    }
    else
    {
        _245 = _237;
    }
    bool _252;
    if (!_245)
    {
        _252 = _84.iResolution[1u] <= 0.0;
    }
    else
    {
        _252 = _245;
    }
    if (_252)
    {
        return uv;
    }
    float boxAspect = _84.iResolution[0u] / _84.iResolution[1u];
    float texAspect = float(ts.x) / float(ts.y);
    float2 _275;
    if (boxAspect > texAspect)
    {
        _275 = float2(1.0, texAspect / boxAspect);
    }
    else
    {
        _275 = float2(boxAspect / texAspect, 1.0);
    }
    float2 scale = _275;
    return ((uv - float2(0.5)) * scale) + float2(0.5);
}

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _84)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_84.uBackdrop) * _84.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_84.uBackdropAlpha * (1.0 - s.w));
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
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _84)
{
    float4 _302;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _302 = overBackdrop(param, _84);
    }
    else
    {
        float2 param_1 = fract(uv);
        _302 = float4(testCard(param_1), 1.0);
    }
    return _302;
}

static inline __attribute__((always_inline))
float4 pictureCoverRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _84)
{
    float2 param = uv;
    float2 param_1 = fitCoverUV(tex, texSmplr, param, _84);
    return pictureRGBA(tex, texSmplr, param_1, _84);
}

static inline __attribute__((always_inline))
float4 over(thread const float4& acc, thread const float3& c, thread const float& a)
{
    return float4((acc.xyz * (1.0 - a)) + (c * a), (acc.w * (1.0 - a)) + a);
}

static inline __attribute__((always_inline))
float4 unpremultiply(thread const float4& acc)
{
    return float4(acc.xyz / float3(fast::max(acc.w, 9.9999997473787516355514526367188e-05)), acc.w);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _84, texture2d<float> uImage, sampler uImageSmplr)
{
    float aspect = _84.iResolution[0u] / fast::max(_84.iResolution[1u], 1.0);
    float2 sp = (((fragCoord / float2(_84.iResolution[0], _84.iResolution[1])) - float2(0.5)) * float2(aspect, 1.0)) * 2.0;
    float4 s = scroll(_84);
    float rIn = smoothstep(_84.uStart, fast::max(_84.uEnd, _84.uStart + 0.001000000047497451305389404296875), s.x);
    float _518;
    if (_84.uExitTilt != 0u)
    {
        _518 = smoothstep(fast::min(fast::max(_84.uEnd, 0.550000011920928955078125), 0.9700000286102294921875), 0.980000019073486328125, s.x);
    }
    else
    {
        _518 = 0.0;
    }
    float rOut = _518;
    float k = (1.0 - rIn) - rOut;
    float ax = radians(_84.uTilt) * k;
    float ay = radians(_84.uTurn) * k;
    float cx = cos(ax);
    float sx = sin(ax);
    float cy = cos(ay);
    float sy = sin(ay);
    float3 uAxis = float3(cy, 0.0, -sy);
    float3 vAxis = float3(sy * sx, cx, cy * sx);
    float3 nAxis = float3(sy * cx, -sx, cy * cx);
    float D = mix(4.19999980926513671875, 1.60000002384185791015625, fast::clamp(_84.uPerspective, 0.100000001490116119384765625, 1.0)) * fast::max(aspect, 1.0);
    float3 ro = float3(0.0, 0.0, D);
    float3 rd = fast::normalize(float3(sp.x, sp.y, -D));
    float denom = dot(rd, nAxis);
    float _617;
    if (abs(denom) > 9.9999997473787516355514526367188e-05)
    {
        _617 = (-dot(ro, nAxis)) / denom;
    }
    else
    {
        _617 = -1.0;
    }
    float t = _617;
    float3 hit = ro + (rd * t);
    float2 halfExt = float2(aspect, 1.0) * _84.uScale;
    float2 local = float2(dot(hit, uAxis), dot(hit, vAxis));
    float2 cardUV = (local / (halfExt * 2.0)) + float2(0.5);
    float rad = fast::min(_84.uCorner * 2.0, fast::min(halfExt.x, halfExt.y));
    float2 param = local;
    float2 param_1 = halfExt;
    float param_2 = rad;
    float sd = tiltBoxSDF(param, param_1, param_2);
    float aa = fast::max(fwidth(sd), 0.0030000000260770320892333984375);
    float _683;
    if (t > 0.0)
    {
        _683 = 1.0 - smoothstep((-0.5) * aa, 0.5 * aa, sd);
    }
    else
    {
        _683 = 0.0;
    }
    float cardMask = _683;
    float2 shadOff = float2(0.0599999986588954925537109375 * sy, (-0.07999999821186065673828125) - (0.0500000007450580596923828125 * abs(sx)));
    float2 param_3 = sp - shadOff;
    float2 param_4 = halfExt * 0.9700000286102294921875;
    float param_5 = rad;
    float ssd = tiltBoxSDF(param_3, param_4, param_5);
    float shad = (((1.0 - smoothstep(-0.039999999105930328369140625, 0.180000007152557373046875, ssd)) * _84.uShadow) * 0.4199999868869781494140625) * (0.25 + (0.75 * abs(k)));
    float2 param_6 = fast::clamp(cardUV, float2(0.0), float2(1.0));
    float4 pic = pictureCoverRGBA(uImage, uImageSmplr, param_6, _84);
    float sheenPos = ((cardUV.x * 0.699999988079071044921875) + (cardUV.y * 0.300000011920928955078125)) - (0.5 - (k * 0.449999988079071044921875));
    float q = sheenPos / 0.14000000059604644775390625;
    float sheen = ((exp((-q) * q) * _84.uSheen) * 0.4000000059604644775390625) * (0.25 + (0.75 * abs(k)));
    float rim = (exp((-abs(sd)) / fast::max(aa * 2.0, 0.00999999977648258209228515625)) * 0.180000007152557373046875) * abs(k);
    float3 cardCol = fast::clamp(pic.xyz + float3(sheen + rim), float3(0.0), float3(1.0));
    float4 acc = float4(0.0);
    float4 param_7 = acc;
    float3 param_8 = float3(0.0);
    float param_9 = shad;
    acc = over(param_7, param_8, param_9);
    float4 param_10 = acc;
    float3 param_11 = cardCol;
    float param_12 = cardMask * pic.w;
    acc = over(param_10, param_11, param_12);
    float4 param_13 = acc;
    fragColor = unpremultiply(param_13);
}

fragment flair_scroll_tilt_frag_out flair_scroll_tilt_frag(constant FlairUniforms& _84 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], sampler uImageSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_scroll_tilt_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _836;
    if (_84.flair_flipY > 0.5)
    {
        _836 = _84.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _836 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _836);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _84, uImage, uImageSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

