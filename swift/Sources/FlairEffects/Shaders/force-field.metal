// flair-metal-hash: 1a1537ec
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
    packed_float3 uColor;
    float uRadius;
    float uHexScale;
    float uRim;
    float uRipple;
    uint uDemo;
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_force_field_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2 hash22(thread const float2& p)
{
    float3 p3 = fract(p.xyx * float3(0.103100001811981201171875, 0.10300000011920928955078125, 0.097300000488758087158203125));
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.xx + p3.yz) * p3.zy);
}

static inline __attribute__((always_inline))
float4 fieldClick(thread const int& i, thread const bool& demo, constant FlairUniforms& _143)
{
    bool _450 = !demo;
    bool _458;
    if (!_450)
    {
        _458 = _143.iClicks[0].w > 0.5;
    }
    else
    {
        _458 = _450;
    }
    if (_458)
    {
        return _143.iClicks[i];
    }
    float k = floor(_143.iTime / 2.2000000476837158203125) - float(i);
    float2 param = float2((k * 1.730000019073486328125) + 0.5, 4.099999904632568359375);
    float2 h = hash22(param);
    return float4((float2(0.2800000011920928955078125) + (h * 0.439999997615814208984375)) * float2(_143.iResolution[0], _143.iResolution[1]), k * 2.2000000476837158203125, 1.0);
}

static inline __attribute__((always_inline))
float2 fitCoverUV(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _143)
{
    int2 ts = int2(tex.get_width(), tex.get_height());
    bool _286 = ts.x <= 1;
    bool _293;
    if (!_286)
    {
        _293 = ts.y <= 1;
    }
    else
    {
        _293 = _286;
    }
    bool _301;
    if (!_293)
    {
        _301 = _143.iResolution[0u] <= 0.0;
    }
    else
    {
        _301 = _293;
    }
    bool _308;
    if (!_301)
    {
        _308 = _143.iResolution[1u] <= 0.0;
    }
    else
    {
        _308 = _301;
    }
    if (_308)
    {
        return uv;
    }
    float boxAspect = _143.iResolution[0u] / _143.iResolution[1u];
    float texAspect = float(ts.x) / float(ts.y);
    float2 _331;
    if (boxAspect > texAspect)
    {
        _331 = float2(1.0, texAspect / boxAspect);
    }
    else
    {
        _331 = float2(boxAspect / texAspect, 1.0);
    }
    float2 scale = _331;
    return ((uv - float2(0.5)) * scale) + float2(0.5);
}

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _143)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_143.uBackdrop) * _143.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_143.uBackdropAlpha * (1.0 - s.w));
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
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _143)
{
    float4 _358;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _358 = overBackdrop(param, _143);
    }
    else
    {
        float2 param_1 = fract(uv);
        _358 = float4(testCard(param_1), 1.0);
    }
    return _358;
}

static inline __attribute__((always_inline))
float4 pictureCoverRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _143)
{
    float2 param = uv;
    float2 param_1 = fitCoverUV(tex, texSmplr, param, _143);
    return pictureRGBA(tex, texSmplr, param_1, _143);
}

static inline __attribute__((always_inline))
float hexDist(thread float2& p)
{
    p = abs(p);
    return fast::max(dot(p, float2(0.500000178813934326171875, 0.86602532863616943359375)), p.x);
}

static inline __attribute__((always_inline))
float4 hexGrid(thread const float2& p)
{
    float2 r = float2(1.0, 1.7320499420166015625);
    float2 h = r * 0.5;
    float2 a = mod(p, r) - h;
    float2 b = mod(p - h, r) - h;
    float2 gv = select(b, a, bool2(dot(a, a) < dot(b, b)));
    float2 param = gv;
    float _433 = hexDist(param);
    float edge = 0.5 - _433;
    float2 id = p - gv;
    return float4(edge, id.x, id.y, length(gv));
}

static inline __attribute__((always_inline))
float hash12(thread const float2& p)
{
    float3 p3 = fract(p.xyx * 0.103100001811981201171875);
    p3 += float3(dot(p3, p3.yzx + float3(33.3300018310546875)));
    return fract((p3.x + p3.y) * p3.z);
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _143, texture2d<float> uImage, sampler uImageSmplr)
{
    float2 uv = fragCoord / float2(_143.iResolution[0], _143.iResolution[1]);
    float aspect = _143.iResolution[0u] / fast::max(_143.iResolution[1u], 1.0);
    float2 p = (uv - float2(0.5)) * float2(aspect, 1.0);
    float r = length(p);
    float domeMask = smoothstep(_143.uRadius + 0.014999999664723873138427734375, _143.uRadius - 0.014999999664723873138427734375, r);
    float fresnel = powr(fast::clamp(r / fast::max(_143.uRadius, 0.001000000047497451305389404296875), 0.0, 1.0), 3.0) * domeMask;
    float2 drift = float2(_143.iResolution[0], _143.iResolution[1]) * (float2(0.5) + float2(0.180000007152557373046875 * sin(_143.iTime * 0.699999988079071044921875), 0.14000000059604644775390625 * cos(_143.iTime * 0.89999997615814208984375)));
    float h = fast::clamp(_143.iPointer.z, 0.0, 1.0);
    float2 hoverPx = mix(drift, _143.iPointer.xy, float2(h));
    float2 hp = ((hoverPx / float2(_143.iResolution[0], _143.iResolution[1])) - float2(0.5)) * float2(aspect, 1.0);
    float hoverGlow = (exp((-dot(p - hp, p - hp)) / 0.02500000037252902984619140625) * mix((_143.uDemo != 0u) ? 0.449999988079071044921875 : 0.0, 1.0, h)) * domeMask;
    float impact = 0.0;
    float2 refractShift = float2(0.0);
    float2 _719;
    for (int i = 0; i < 4; i++)
    {
        int param = i;
        bool param_1 = _143.uDemo != 0u;
        float4 clk = fieldClick(param, param_1, _143);
        if (clk.w < 0.5)
        {
            continue;
        }
        float age = _143.iTime - clk.z;
        if ((age < 0.0) || (age > 1.7999999523162841796875))
        {
            continue;
        }
        float2 cp = ((clk.xy / float2(_143.iResolution[0], _143.iResolution[1])) - float2(0.5)) * float2(aspect, 1.0);
        float d = length(p - cp);
        float waveR = age * 0.4799999892711639404296875;
        float ring = exp(-powr((d - waveR) / 0.0280000008642673492431640625, 2.0)) * exp((-age) * 2.099999904632568359375);
        float flash = exp(((-d) * d) / 0.01200000010430812835693359375) * exp((-age) * 5.0);
        impact += ((ring + (flash * 0.699999988079071044921875)) * _143.uRipple);
        if (d > 9.9999997473787516355514526367188e-05)
        {
            _719 = (p - cp) / float2(d);
        }
        else
        {
            _719 = float2(0.0);
        }
        float2 n = _719;
        refractShift += (((n * ring) * 0.01400000043213367462158203125) * _143.uRipple);
    }
    float2 domeWarp = ((p * domeMask) * 0.0350000001490116119384765625) * (r / fast::max(_143.uRadius, 0.001000000047497451305389404296875));
    float2 param_2 = (uv + domeWarp) + refractShift;
    float4 pic = pictureCoverRGBA(uImage, uImageSmplr, param_2, _143);
    float hexLine = 0.0;
    if (_143.uHexScale > 0.5)
    {
        float3 surf = float3(p / float2(fast::max(_143.uRadius, 0.001000000047497451305389404296875)), sqrt(fast::max(0.0, 1.0 - (dot(p, p) / fast::max(_143.uRadius * _143.uRadius, 9.9999997473787516355514526367188e-05)))));
        float2 hexUV = (surf.xy / float2(0.64999997615814208984375 + (0.3499999940395355224609375 * surf.z))) * _143.uHexScale;
        float2 param_3 = hexUV;
        float4 hx = hexGrid(param_3);
        float2 param_4 = hx.yz;
        float pulse = 0.64999997615814208984375 + (0.3499999940395355224609375 * sin((_143.iTime * 2.400000095367431640625) + (hash12(param_4) * 6.28318023681640625)));
        hexLine = (smoothstep(0.0599999986588954925537109375, 0.00999999977648258209228515625, hx.x) * pulse) * domeMask;
    }
    float rimRing = exp(-powr((r - _143.uRadius) / 0.00999999977648258209228515625, 2.0)) * _143.uRim;
    float shieldEnergy = (((((fresnel * _143.uRim) * 0.699999988079071044921875) + rimRing) + (hexLine * ((0.2199999988079071044921875 + (0.85000002384185791015625 * impact)) + (0.60000002384185791015625 * hoverGlow)))) + ((impact * domeMask) * 0.75)) + (hoverGlow * 0.3499999940395355224609375);
    float3 col = (pic.xyz + (float3(_143.uColor) * shieldEnergy)) + ((float3(0.85000002384185791015625, 0.9700000286102294921875, 1.0) * ((impact * 0.449999988079071044921875) + (rimRing * 0.3499999940395355224609375))) * domeMask);
    float a = fast::max(pic.w, fast::clamp(shieldEnergy, 0.0, 1.0));
    fragColor = float4(fast::clamp(col, float3(0.0), float3(1.0)), a);
}

fragment flair_force_field_frag_out flair_force_field_frag(constant FlairUniforms& _143 [[buffer(0)]], texture2d<float> uImage [[texture(1)]], sampler uImageSmplr [[sampler(1)]], float4 gl_FragCoord [[position]])
{
    flair_force_field_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _922;
    if (_143.flair_flipY > 0.5)
    {
        _922 = _143.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _922 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _922);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _143, uImage, uImageSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

