// flair-metal-hash: 2d2834c4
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
    int uMode;
    int uDirection;
    float uPerspective;
    float uZoomOut;
    float uReflection;
    float uShadow;
    float3 uStage;
    packed_float3 uBackdrop;
    float uBackdropAlpha;
};

struct flair_transition_cube_spin_frag_out
{
    float4 flair_FragColor [[color(0)]];
};

static inline __attribute__((always_inline))
float2 fitCoverUV(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _86)
{
    int2 ts = int2(tex.get_width(), tex.get_height());
    bool _232 = ts.x <= 1;
    bool _239;
    if (!_232)
    {
        _239 = ts.y <= 1;
    }
    else
    {
        _239 = _232;
    }
    bool _247;
    if (!_239)
    {
        _247 = _86.iResolution[0u] <= 0.0;
    }
    else
    {
        _247 = _239;
    }
    bool _254;
    if (!_247)
    {
        _254 = _86.iResolution[1u] <= 0.0;
    }
    else
    {
        _254 = _247;
    }
    if (_254)
    {
        return uv;
    }
    float boxAspect = _86.iResolution[0u] / _86.iResolution[1u];
    float texAspect = float(ts.x) / float(ts.y);
    float2 _277;
    if (boxAspect > texAspect)
    {
        _277 = float2(1.0, texAspect / boxAspect);
    }
    else
    {
        _277 = float2(boxAspect / texAspect, 1.0);
    }
    float2 scale = _277;
    return ((uv - float2(0.5)) * scale) + float2(0.5);
}

static inline __attribute__((always_inline))
float4 overBackdrop(thread const float4& s, constant FlairUniforms& _86)
{
    float3 colour = fast::min(s.xyz, float3(s.w)) + ((float3(_86.uBackdrop) * _86.uBackdropAlpha) * (1.0 - s.w));
    float alpha = s.w + (_86.uBackdropAlpha * (1.0 - s.w));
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
float4 pictureRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _86)
{
    float4 _304;
    if (int2(tex.get_width(), tex.get_height()).x > 1)
    {
        float4 param = tex.sample(texSmplr, uv);
        _304 = overBackdrop(param, _86);
    }
    else
    {
        float2 param_1 = fract(uv);
        _304 = float4(testCard(param_1), 1.0);
    }
    return _304;
}

static inline __attribute__((always_inline))
float4 pictureCoverRGBA(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant FlairUniforms& _86)
{
    float2 param = uv;
    float2 param_1 = fitCoverUV(tex, texSmplr, param, _86);
    return pictureRGBA(tex, texSmplr, param_1, _86);
}

static inline __attribute__((always_inline))
float4 cubeHitQuad(thread const float3& ro, thread const float3& rd, thread const float3& c, thread const float3& u, thread const float3& v, thread const float3& n, thread const float& hw, thread const float& hh, thread const float2& px, thread const bool& twoSided)
{
    float denom = dot(rd, n);
    if (abs(denom) < 9.9999999747524270787835121154785e-07)
    {
        return float4(0.0, 0.0, 0.0, 1000000000.0);
    }
    if ((!twoSided) && (denom > 0.0))
    {
        return float4(0.0, 0.0, 0.0, 1000000000.0);
    }
    float t = dot(c - ro, n) / denom;
    if (t <= 0.0)
    {
        return float4(0.0, 0.0, 0.0, 1000000000.0);
    }
    float3 d = (ro + (rd * t)) - c;
    float lx = dot(d, u) / hw;
    float ly = dot(d, v) / hh;
    float2 feather = fast::max((px * t) * 0.5, float2(9.9999999747524270787835121154785e-07));
    float covX = 1.0 - smoothstep(-feather.x, feather.x, (abs(lx) - 1.0) * hw);
    float covY = 1.0 - smoothstep(-feather.y, feather.y, (abs(ly) - 1.0) * hh);
    float cov = covX * covY;
    return float4(fast::clamp((lx * 0.5) + 0.5, 0.0, 1.0), fast::clamp((ly * 0.5) + 0.5, 0.0, 1.0), cov, t);
}

static inline __attribute__((always_inline))
float4 evalCubeScene(thread const float3& roIn, thread const float3& rdIn, thread const float& p, thread const float& zOff, thread const float2& pxIn, thread float& outCov, constant FlairUniforms& _86, texture2d<float> uFrom, sampler uFromSmplr, texture2d<float> uTo, sampler uToSmplr)
{
    int mode = clamp(_86.uMode, 0, 3);
    int dir = clamp(_86.uDirection, 0, 3);
    bool vert = dir >= 2;
    float s = ((dir == 0) || (dir == 3)) ? 1.0 : (-1.0);
    float3 _461;
    if (vert)
    {
        _461 = float3(roIn.y, roIn.x, roIn.z);
    }
    else
    {
        _461 = roIn;
    }
    float3 ro = _461;
    float3 _477;
    if (vert)
    {
        _477 = float3(rdIn.y, rdIn.x, rdIn.z);
    }
    else
    {
        _477 = rdIn;
    }
    float3 rd = _477;
    float2 _492;
    if (vert)
    {
        _492 = pxIn.yx;
    }
    else
    {
        _492 = pxIn;
    }
    float2 px = _492;
    float backDim = 1.0 - (_86.uShadow * 0.449999988079071044921875);
    outCov = 0.0;
    if (mode == 0)
    {
        float a = ((p * 3.1415927410125732421875) * 0.5) * s;
        float ca = cos(a);
        float sa = sin(a);
        float pz = 0.5 + zOff;
        float3 nA = float3(-sa, 0.0, -ca);
        float3 param = ro;
        float3 param_1 = rd;
        float3 param_2 = float3((-0.5) * sa, 0.0, pz - (0.5 * ca));
        float3 param_3 = float3(ca, 0.0, -sa);
        float3 param_4 = float3(0.0, 1.0, 0.0);
        float3 param_5 = nA;
        float param_6 = 0.5;
        float param_7 = 0.5;
        float2 param_8 = px;
        bool param_9 = false;
        float4 hA = cubeHitQuad(param, param_1, param_2, param_3, param_4, param_5, param_6, param_7, param_8, param_9);
        float3 nB = float3(s * ca, 0.0, (-s) * sa);
        float3 param_10 = ro;
        float3 param_11 = rd;
        float3 param_12 = float3((0.5 * s) * ca, 0.0, pz - ((0.5 * s) * sa));
        float3 param_13 = float3(s * sa, 0.0, s * ca);
        float3 param_14 = float3(0.0, 1.0, 0.0);
        float3 param_15 = nB;
        float param_16 = 0.5;
        float param_17 = 0.5;
        float2 param_18 = px;
        bool param_19 = false;
        float4 hB = cubeHitQuad(param_10, param_11, param_12, param_13, param_14, param_15, param_16, param_17, param_18, param_19);
        float cA = hA.z;
        float cB = hB.z;
        float sumC = cA + cB;
        if (sumC <= 0.0)
        {
            return float4(0.0);
        }
        float4 colA = float4(0.0);
        if (cA > 0.0)
        {
            float2 _629;
            if (vert)
            {
                _629 = float2(hA.y, hA.x);
            }
            else
            {
                _629 = hA.xy;
            }
            float2 uvA = _629;
            float2 param_20 = uvA;
            colA = pictureCoverRGBA(uFrom, uFromSmplr, param_20, _86);
            float shA = 1.0 - ((_86.uShadow * (1.0 - abs(nA.z))) * 0.64999997615814208984375);
            float specA = ((_86.uShadow * 0.07999999821186065673828125) * powr(fast::max(abs(nA.z), 0.0), 8.0)) * sin(3.1415927410125732421875 * p);
            float4 _669 = colA;
            float3 _675 = (_669.xyz * shA) + float3(specA);
            colA.x = _675.x;
            colA.y = _675.y;
            colA.z = _675.z;
        }
        float4 colB = float4(0.0);
        if (cB > 0.0)
        {
            float2 _689;
            if (vert)
            {
                _689 = float2(hB.y, hB.x);
            }
            else
            {
                _689 = hB.xy;
            }
            float2 uvB = _689;
            float2 param_21 = uvB;
            colB = pictureCoverRGBA(uTo, uToSmplr, param_21, _86);
            float shB = 1.0 - ((_86.uShadow * (1.0 - abs(nB.z))) * 0.64999997615814208984375);
            float specB = ((_86.uShadow * 0.07999999821186065673828125) * powr(fast::max(abs(nB.z), 0.0), 8.0)) * sin(3.1415927410125732421875 * p);
            float4 _729 = colB;
            float3 _735 = (_729.xyz * shB) + float3(specB);
            colB.x = _735.x;
            colB.y = _735.y;
            colB.z = _735.z;
        }
        outCov = fast::clamp(sumC, 0.0, 1.0);
        float4 blended = ((colA * cA) + (colB * cB)) / float4(fast::max(sumC, 9.9999997473787516355514526367188e-05));
        return blended;
    }
    if (mode == 1)
    {
        float a_1 = (p * 3.1415927410125732421875) * s;
        float ca_1 = cos(a_1);
        float sa_1 = sin(a_1);
        float3 n = float3(-sa_1, 0.0, -ca_1);
        float3 param_22 = ro;
        float3 param_23 = rd;
        float3 param_24 = float3(0.0, 0.0, zOff);
        float3 param_25 = float3(ca_1, 0.0, -sa_1);
        float3 param_26 = float3(0.0, 1.0, 0.0);
        float3 param_27 = n;
        float param_28 = 0.5;
        float param_29 = 0.5;
        float2 param_30 = px;
        bool param_31 = true;
        float4 h = cubeHitQuad(param_22, param_23, param_24, param_25, param_26, param_27, param_28, param_29, param_30, param_31);
        if (h.z <= 0.0)
        {
            return float4(0.0);
        }
        outCov = h.z;
        bool front = dot(rd, n) <= 0.0;
        float2 _817;
        if (front)
        {
            _817 = h.xy;
        }
        else
        {
            _817 = float2(1.0 - h.x, h.y);
        }
        float2 q = _817;
        float2 _832;
        if (vert)
        {
            _832 = float2(q.y, q.x);
        }
        else
        {
            _832 = q;
        }
        float2 uvS = _832;
        float4 _845;
        if (front)
        {
            float2 param_32 = uvS;
            _845 = pictureCoverRGBA(uFrom, uFromSmplr, param_32, _86);
        }
        else
        {
            float2 param_33 = uvS;
            _845 = pictureCoverRGBA(uTo, uToSmplr, param_33, _86);
        }
        float4 col = _845;
        float sh = 1.0 - ((_86.uShadow * (1.0 - abs(n.z))) * 0.64999997615814208984375);
        float rim = (_86.uShadow * 0.100000001490116119384765625) * powr(1.0 - abs(n.z), 3.0);
        float4 _878 = col;
        float3 _884 = (_878.xyz * sh) + float3(rim);
        col.x = _884.x;
        col.y = _884.y;
        col.z = _884.z;
        return col;
    }
    if (mode == 2)
    {
        float a_2 = (p * 3.1415927410125732421875) * 0.5;
        float ca_2 = cos(a_2);
        float sa_2 = sin(a_2);
        float3 nL = float3(-sa_2, 0.0, -ca_2);
        float3 param_34 = ro;
        float3 param_35 = rd;
        float3 param_36 = float3((-0.5) + (0.25 * ca_2), 0.0, zOff - (0.25 * sa_2));
        float3 param_37 = float3(ca_2, 0.0, -sa_2);
        float3 param_38 = float3(0.0, 1.0, 0.0);
        float3 param_39 = nL;
        float param_40 = 0.25;
        float param_41 = 0.5;
        float2 param_42 = px;
        bool param_43 = true;
        float4 hL = cubeHitQuad(param_34, param_35, param_36, param_37, param_38, param_39, param_40, param_41, param_42, param_43);
        float3 nR = float3(sa_2, 0.0, -ca_2);
        float3 param_44 = ro;
        float3 param_45 = rd;
        float3 param_46 = float3(0.5 - (0.25 * ca_2), 0.0, zOff - (0.25 * sa_2));
        float3 param_47 = float3(ca_2, 0.0, sa_2);
        float3 param_48 = float3(0.0, 1.0, 0.0);
        float3 param_49 = nR;
        float param_50 = 0.25;
        float param_51 = 0.5;
        float2 param_52 = px;
        bool param_53 = true;
        float4 hR = cubeHitQuad(param_44, param_45, param_46, param_47, param_48, param_49, param_50, param_51, param_52, param_53);
        float3 param_54 = ro;
        float3 param_55 = rd;
        float3 param_56 = float3(0.0, 0.0, zOff);
        float3 param_57 = float3(1.0, 0.0, 0.0);
        float3 param_58 = float3(0.0, 1.0, 0.0);
        float3 param_59 = float3(0.0, 0.0, -1.0);
        float param_60 = 0.5;
        float param_61 = 0.5;
        float2 param_62 = px;
        bool param_63 = false;
        float4 hB_1 = cubeHitQuad(param_54, param_55, param_56, param_57, param_58, param_59, param_60, param_61, param_62, param_63);
        float4 baseCol = float4(0.0);
        float baseCov = hB_1.z;
        if (baseCov > 0.0)
        {
            float2 _1003;
            if (vert)
            {
                _1003 = float2(hB_1.y, hB_1.x);
            }
            else
            {
                _1003 = hB_1.xy;
            }
            float2 uvB_1 = _1003;
            float2 param_64 = uvB_1;
            baseCol = pictureCoverRGBA(uTo, uToSmplr, param_64, _86);
            float seamShadow = 1.0 - (((_86.uShadow * 0.3499999940395355224609375) * sin(3.1415927410125732421875 * p)) * exp((-abs(hB_1.x - 0.5)) * 8.0));
            float4 _1037 = baseCol;
            float3 _1039 = _1037.xyz * seamShadow;
            baseCol.x = _1039.x;
            baseCol.y = _1039.y;
            baseCol.z = _1039.z;
        }
        float cL = hL.z;
        float cR = hR.z;
        float4 doorCol = float4(0.0);
        float doorCov = 0.0;
        if ((cL > 0.0) || (cR > 0.0))
        {
            bool _1064 = cL >= cR;
            bool _1078;
            if (_1064)
            {
                bool _1068 = cR <= 0.0;
                bool _1077;
                if (!_1068)
                {
                    _1077 = hL.w <= hR.w;
                }
                else
                {
                    _1077 = _1068;
                }
                _1078 = _1077;
            }
            else
            {
                _1078 = _1064;
            }
            bool pickL = _1078;
            float4 hD = select(hR, hL, bool4(pickL));
            doorCov = hD.z;
            float _1090;
            if (pickL)
            {
                _1090 = hD.x * 0.5;
            }
            else
            {
                _1090 = 0.5 + (hD.x * 0.5);
            }
            float uq = _1090;
            float2 _1104;
            if (vert)
            {
                _1104 = float2(hD.y, uq);
            }
            else
            {
                _1104 = float2(uq, hD.y);
            }
            float2 uvA_1 = _1104;
            float2 param_65 = uvA_1;
            doorCol = pictureCoverRGBA(uFrom, uFromSmplr, param_65, _86);
            float sh_1 = 1.0 - ((_86.uShadow * (1.0 - abs(ca_2))) * 0.550000011920928955078125);
            if (dot(rd, select(nR, nL, bool3(pickL))) > 0.0)
            {
                sh_1 *= backDim;
            }
            float4 _1145 = doorCol;
            float3 _1147 = _1145.xyz * sh_1;
            doorCol.x = _1147.x;
            doorCol.y = _1147.y;
            doorCol.z = _1147.z;
        }
        outCov = fast::clamp(baseCov + (doorCov * (1.0 - baseCov)), 0.0, 1.0);
        if (outCov <= 0.0)
        {
            return float4(0.0);
        }
        return mix(baseCol, doorCol, float4(doorCov));
    }
    float a_3 = ((1.0 - p) * 3.1415927410125732421875) * 0.5;
    float ca_3 = cos(a_3);
    float sa_3 = sin(a_3);
    float hinge = (-0.5) * s;
    float3 nS = float3((-s) * sa_3, 0.0, -ca_3);
    float3 param_66 = ro;
    float3 param_67 = rd;
    float3 param_68 = float3(hinge + ((0.5 * s) * ca_3), 0.0, zOff - (0.5 * sa_3));
    float3 param_69 = float3(ca_3, 0.0, (-s) * sa_3);
    float3 param_70 = float3(0.0, 1.0, 0.0);
    float3 param_71 = nS;
    float param_72 = 0.5;
    float param_73 = 0.5;
    float2 param_74 = px;
    bool param_75 = true;
    float4 hS = cubeHitQuad(param_66, param_67, param_68, param_69, param_70, param_71, param_72, param_73, param_74, param_75);
    float3 param_76 = ro;
    float3 param_77 = rd;
    float3 param_78 = float3(0.0, 0.0, zOff);
    float3 param_79 = float3(1.0, 0.0, 0.0);
    float3 param_80 = float3(0.0, 1.0, 0.0);
    float3 param_81 = float3(0.0, 0.0, -1.0);
    float param_82 = 0.5;
    float param_83 = 0.5;
    float2 param_84 = px;
    bool param_85 = false;
    float4 hA_1 = cubeHitQuad(param_76, param_77, param_78, param_79, param_80, param_81, param_82, param_83, param_84, param_85);
    float4 backCol = float4(0.0);
    float backCov = hA_1.z;
    if (backCov > 0.0)
    {
        float2 _1254;
        if (vert)
        {
            _1254 = float2(hA_1.y, hA_1.x);
        }
        else
        {
            _1254 = hA_1.xy;
        }
        float2 uvA_2 = _1254;
        float2 param_86 = uvA_2;
        backCol = pictureCoverRGBA(uFrom, uFromSmplr, param_86, _86);
        float castShadow = 1.0 - (((_86.uShadow * 0.4000000059604644775390625) * sin(3.1415927410125732421875 * p)) * exp((-fast::max(0.0, ((hA_1.x - 0.5) * s) + 0.5)) * 4.0));
        float4 _1292 = backCol;
        float3 _1294 = _1292.xyz * castShadow;
        backCol.x = _1294.x;
        backCol.y = _1294.y;
        backCol.z = _1294.z;
    }
    float4 swingCol = float4(0.0);
    float swingCov = hS.z;
    if (swingCov > 0.0)
    {
        float2 _1311;
        if (vert)
        {
            _1311 = float2(hS.y, hS.x);
        }
        else
        {
            _1311 = hS.xy;
        }
        float2 uvB_2 = _1311;
        float2 param_87 = uvB_2;
        swingCol = pictureCoverRGBA(uTo, uToSmplr, param_87, _86);
        float sh_2 = 1.0 - ((_86.uShadow * (1.0 - abs(ca_3))) * 0.550000011920928955078125);
        if (dot(rd, nS) > 0.0)
        {
            sh_2 *= backDim;
        }
        float4 _1345 = swingCol;
        float3 _1347 = _1345.xyz * sh_2;
        swingCol.x = _1347.x;
        swingCol.y = _1347.y;
        swingCol.z = _1347.z;
    }
    outCov = fast::clamp(backCov + (swingCov * (1.0 - backCov)), 0.0, 1.0);
    if (outCov <= 0.0)
    {
        return float4(0.0);
    }
    return mix(backCol, swingCol, float4(swingCov));
}

static inline __attribute__((always_inline))
void mainImage(thread float4& fragColor, thread const float2& fragCoord, constant FlairUniforms& _86, texture2d<float> uFrom, sampler uFromSmplr, texture2d<float> uTo, sampler uToSmplr)
{
    float2 uv = fragCoord / float2(_86.iResolution[0], _86.iResolution[1]);
    float _1385;
    if (_86.uAnimate != 0u)
    {
        _1385 = smoothstep(0.100000001490116119384765625, 0.89999997615814208984375, 0.5 - (0.5 * cos((_86.iTime * 6.28318023681640625) / 4.0)));
    }
    else
    {
        _1385 = fast::clamp(_86.uProgress, 0.0, 1.0);
    }
    float p = _1385;
    if (p <= 0.0)
    {
        float2 param = uv;
        fragColor = pictureCoverRGBA(uFrom, uFromSmplr, param, _86);
        return;
    }
    if (p >= 1.0)
    {
        float2 param_1 = uv;
        fragColor = pictureCoverRGBA(uTo, uToSmplr, param_1, _86);
        return;
    }
    float D = mix(8.0, 1.39999997615814208984375, fast::clamp(_86.uPerspective, 0.0, 1.0));
    float zoom = fast::clamp(_86.uZoomOut, 0.0, 0.60000002384185791015625) * sin(3.1415927410125732421875 * p);
    float zOff = zoom * D;
    float2 px = float2(1.0) / fast::max(float2(_86.iResolution[0], _86.iResolution[1]), float2(1.0));
    float3 ro = float3(0.0, 0.0, -D);
    float3 rd = float3(uv - float2(0.5), D);
    float cov = 0.0;
    float3 param_2 = ro;
    float3 param_3 = rd;
    float param_4 = p;
    float param_5 = zOff;
    float2 param_6 = px;
    float param_7;
    float4 _1474 = evalCubeScene(param_2, param_3, param_4, param_5, param_6, param_7, _86, uFrom, uFromSmplr, uTo, uToSmplr);
    cov = param_7;
    float4 face = _1474;
    float3 stageCol = _86.uStage;
    bool _1484 = _86.uReflection > 0.001000000047497451305389404296875;
    bool _1491;
    if (_1484)
    {
        _1491 = rd.y < (-9.9999997473787516355514526367188e-05);
    }
    else
    {
        _1491 = _1484;
    }
    if (_1491)
    {
        float tf = ((-0.5) - ro.y) / rd.y;
        if (tf > 0.0)
        {
            float3 fp = ro + (rd * tf);
            float3 rrd = float3(rd.x, -rd.y, rd.z);
            float rCov = 0.0;
            float3 param_8 = fp;
            float3 param_9 = rrd;
            float param_10 = p;
            float param_11 = zOff;
            float2 param_12 = px * 2.0;
            float param_13;
            float4 _1535 = evalCubeScene(param_8, param_9, param_10, param_11, param_12, param_13, _86, uFrom, uFromSmplr, uTo, uToSmplr);
            rCov = param_13;
            float4 refl = _1535;
            if (rCov > 0.0)
            {
                float distFade = exp((-fast::max(tf * rrd.y, 0.0)) * 3.5);
                float endFade = smoothstep(0.0, 0.07999999821186065673828125, p) * (1.0 - smoothstep(0.920000016689300537109375, 1.0, p));
                float rAmount = ((((_86.uReflection * rCov) * refl.w) * distFade) * endFade) * 0.64999997615814208984375;
                stageCol = mix(stageCol, refl.xyz, float3(rAmount));
            }
        }
    }
    float4 stage = float4(stageCol, _86.uBackdropAlpha);
    float3 pm = mix(stage.xyz * stage.w, face.xyz * face.w, float3(cov));
    float outA = mix(stage.w, face.w, cov);
    fragColor = float4(pm / float3(fast::max(outA, 9.9999997473787516355514526367188e-05)), outA);
}

fragment flair_transition_cube_spin_frag_out flair_transition_cube_spin_frag(constant FlairUniforms& _86 [[buffer(0)]], texture2d<float> uFrom [[texture(1)]], texture2d<float> uTo [[texture(2)]], sampler uFromSmplr [[sampler(1)]], sampler uToSmplr [[sampler(2)]], float4 gl_FragCoord [[position]])
{
    flair_transition_cube_spin_frag_out out = {};
    float4 flair_color = float4(0.0, 0.0, 0.0, 1.0);
    float _1628;
    if (_86.flair_flipY > 0.5)
    {
        _1628 = _86.iResolution[1u] - gl_FragCoord.y;
    }
    else
    {
        _1628 = gl_FragCoord.y;
    }
    float2 flair_coord = float2(gl_FragCoord.x, _1628);
    float2 param_1 = flair_coord;
    float4 param;
    mainImage(param, param_1, _86, uFrom, uFromSmplr, uTo, uToSmplr);
    flair_color = param;
    out.flair_FragColor = flair_color;
    return out;
}

