import CoreGraphics
import Foundation
import Metal
import XCTest
@testable import FlairEffects

final class FlairEffectsTests: XCTestCase {
    func testCatalogMetadataAndLookup() {
        XCTAssertGreaterThanOrEqual(FlairCatalog.all.count, 440)
        let mesh = FlairCatalog.effect(id: "mesh-gradient")
        XCTAssertNotNil(mesh)
        XCTAssertEqual(mesh?.effectName, "Mesh gradient")
        XCTAssertEqual(mesh?.category, "gradient")
        XCTAssertEqual(mesh?.functionName, "flair_mesh_gradient_frag")
        XCTAssertTrue(mesh?.presetNames.contains("Sunset") == true)

        let gradients = FlairCatalog.effects(inCategory: "gradient")
        XCTAssertFalse(gradients.isEmpty)
        let neonTagged = FlairCatalog.effects(withTag: "neon")
        XCTAssertFalse(neonTagged.isEmpty)
    }

    func testTypedStructPresetsAndUniformPacking() {
        var mesh = MeshGradient(preset: "Sunset")
        XCTAssertEqual(MeshGradient.effectId, "mesh-gradient")
        XCTAssertGreaterThanOrEqual(MeshGradient.uniformByteLength, 992)

        mesh.speed = 1.5
        let state = FlairFrameState(width: 800, height: 600, time: 1.25, delta: 1.0 / 60.0, frame: 75)
        let data = mesh.packedUniforms(state: state)
        XCTAssertEqual(data.count, MeshGradient.uniformByteLength)

        data.withUnsafeBytes { raw in
            let w = raw.load(fromByteOffset: 0, as: Float.self)
            let h = raw.load(fromByteOffset: 4, as: Float.self)
            let t = raw.load(fromByteOffset: 12, as: Float.self)
            let f = raw.load(fromByteOffset: 20, as: Int32.self)
            XCTAssertEqual(w, 800)
            XCTAssertEqual(h, 600)
            XCTAssertEqual(t, 1.25, accuracy: 1e-5)
            XCTAssertEqual(f, 75)
        }
    }

    func testCodableJSONCompatibilityWithWebControls() throws {
        // Test decoding web control JSON (uniform names + hex colors + property names)
        let json = """
        {
          "uSpeed": 1.75,
          "uColorA": "#ff0080",
          "grain": 0.15
        }
        """.data(using: .utf8)!

        let decoded = try JSONDecoder().decode(MeshGradient.self, from: json)
        XCTAssertEqual(decoded.speed, 1.75, accuracy: 1e-5)
        XCTAssertEqual(decoded.colorA.x, 1.0, accuracy: 0.01)
        XCTAssertEqual(decoded.colorA.y, 0.0, accuracy: 0.01)
        XCTAssertEqual(decoded.colorA.z, 128.0 / 255.0, accuracy: 0.01)
        XCTAssertEqual(decoded.grain, 0.15, accuracy: 1e-5)

        let reencoded = try JSONEncoder().encode(decoded)
        let roundTrip = try JSONDecoder().decode(MeshGradient.self, from: reencoded)
        XCTAssertEqual(roundTrip, decoded)
    }

    func testPathAndTextRasterizers() {
        let pathFloats = FlairPathRasterizer.rasterize(
            path: "M 0 0 L 100 0 L 100 100 Z",
            fit: .contain,
            margin: 0.1,
            width: 200,
            height: 200
        )
        XCTAssertEqual(pathFloats.count, 256 * 2 * 4)
        // Row 1 texel 0: (pointsCount, totalLength, chunks, fitCode)
        let pointCount = pathFloats[256 * 4 + 0]
        let totalLength = pathFloats[256 * 4 + 1]
        let chunks = pathFloats[256 * 4 + 2]
        let fitCode = pathFloats[256 * 4 + 3]
        XCTAssertGreaterThanOrEqual(pointCount, 4)
        XCTAssertGreaterThan(totalLength, 300)
        XCTAssertGreaterThanOrEqual(chunks, 1)
        XCTAssertEqual(fitCode, 1.0)

        let ptsFloats = FlairPathRasterizer.rasterize(
            points: [SIMD2<Float>(10, 20), SIMD2<Float>(110, 20), SIMD2<Float>(110, 80)],
            width: 200,
            height: 200
        )
        XCTAssertGreaterThanOrEqual(ptsFloats[256 * 4 + 0], 2)
        XCTAssertEqual(ptsFloats[256 * 4 + 1], 160, accuracy: 1e-3)
        XCTAssertEqual(ptsFloats[256 * 4 + 3], 0.0) // fitCode == 0 for point arrays

        let textBytes = FlairTextRasterizer.rasterize(text: "FLAIR", width: 256, height: 64)
        XCTAssertEqual(textBytes.count, 256 * 64 * 4)
        let nonZeroAlpha = textBytes.stride(by: 4, offset: 3).filter { $0 > 0 }.count
        XCTAssertGreaterThan(nonZeroAlpha, 50)
    }

    func testPointerAudioAndScrollTrackers() {
        var state = FlairFrameState(width: 400, height: 300, time: 1.0, delta: 1.0 / 60.0)
        let pointer = FlairPointerTracker()
        pointer.down(x: 120, y: 80, time: 1.0)
        pointer.move(x: 140, y: 95, time: 1.016)
        pointer.apply(to: &state)
        XCTAssertEqual(state.mouse.x, 140)
        XCTAssertEqual(state.mouse.y, 95)
        XCTAssertEqual(state.clicks.count, 1)
        XCTAssertFalse(state.trail.isEmpty)

        let audio = FlairAudioAnalyzer()
        let sineWave = (0..<512).map { sin(Float($0) * 0.15) * 0.8 }
        audio.update(samples: sineWave, sampleRate: 44100, time: 1.0)
        audio.apply(to: &state)
        XCTAssertGreaterThan(state.audio.x, 0.1)

        let scroll = FlairScrollTracker()
        scroll.update(progress: 0.5, page: 1.2, time: 1.0)
        scroll.apply(to: &state)
        XCTAssertEqual(state.scroll.x, 0.5, accuracy: 1e-5)
        XCTAssertEqual(state.scroll.y, 1.2, accuracy: 1e-5)
    }

    /// A transparent effect's faint pixels carry full colour and a small alpha. Shown as they are
    /// in a layer, which reads its drawable as premultiplied, they come out bright.
    func testPremultipliedOutputForTransparentEffects() throws {
        guard MTLCreateSystemDefaultDevice() != nil else {
            throw XCTSkip("No Metal device available.")
        }
        let renderer = try FlairRenderer()
        let halo = try XCTUnwrap(FlairCatalog.effect(id: "pulsing-halo"))
        XCTAssertTrue(halo.isTransparent)

        let straight = try renderer.renderBytes(anyEffect: halo, width: 96, height: 96, time: 1)
        let premultiplied = try renderer.renderBytes(anyEffect: halo, width: 96, height: 96, time: 1, premultiplied: true)
        var brighterThanAlpha = 0
        for i in stride(from: 0, to: straight.count, by: 4) {
            let a = Int(straight[i + 3])
            if Int(max(straight[i], straight[i + 1], straight[i + 2])) > a + 2 { brighterThanAlpha += 1 }
            XCTAssertEqual(Int(premultiplied[i + 3]), a, accuracy: 1)
            for c in 0..<3 {
                XCTAssertLessThanOrEqual(Int(premultiplied[i + c]), a + 2)
                XCTAssertEqual(Int(premultiplied[i + c]), Int(straight[i + c]) * a / 255, accuracy: 2)
            }
        }
        XCTAssertGreaterThan(brighterThanAlpha, 100, "the straight output should have faint, fully coloured pixels")
    }

    /// An opaque effect floated with `uBackgroundAlpha` below 1 has to be shown as a transparent one.
    func testFloatedEffectCountsAsTransparent() {
        var aura = Aura()
        XCTAssertFalse(AnyFlairEffect(aura).isTransparent)
        aura.backgroundAlpha = 0
        XCTAssertTrue(AnyFlairEffect(aura).isTransparent)
        XCTAssertTrue(AnyFlairEffect(LootBeam()).isTransparent)
    }

    func testOffscreenMetalRenderingAcrossAllPhases() throws {
        guard MTLCreateSystemDefaultDevice() != nil else {
            throw XCTSkip("No Metal device available.")
        }
        let renderer = try FlairRenderer()

        // Phase 1: Single-pass procedural shader (MeshGradient)
        let meshImage = try renderer.renderCGImage(effect: MeshGradient(preset: "Prism"), width: 96, height: 64, time: 0.5)
        XCTAssertEqual(meshImage.width, 96)
        XCTAssertEqual(meshImage.height, 64)

        // Phase 2: Sampler2D / Text / Path shaders (Crt, ShaderText, LaserWrite)
        let crtImage = try renderer.renderCGImage(effect: Crt(), width: 96, height: 64, time: 0.5)
        XCTAssertEqual(crtImage.width, 96)
        let textImage = try renderer.renderCGImage(effect: ShaderText(), width: 96, height: 64, time: 0.5)
        XCTAssertEqual(textImage.width, 96)
        if let pathEffect = FlairCatalog.effect(id: "glass-tube") {
            var configured = pathEffect
                .withPreset("Neon")
                .applying(values: [
                    "uBackgroundAlpha": .number(0.0),
                    "uDrawOn": .number(0.0),
                    "uProgress": .number(1.0),
                ])
            configured.setTextureInput(.points([SIMD2<Float>(12, 32), SIMD2<Float>(84, 32)]), for: 1)
            let bytes = try renderer.renderBytes(anyEffect: configured, width: 96, height: 64, time: 0.5)
            XCTAssertEqual(bytes.count, 96 * 64 * 4)
            let strokeOpaqueCount = bytes.stride(by: 4, offset: 3).filter { $0 > 16 }.count
            XCTAssertGreaterThan(strokeOpaqueCount, 50)
        }

        // Phase 3: Multi-pass pipeline (MeshGradient -> Crt filter -> Sparkles overlay)
        let pipeline = FlairPipeline.effectStack(
            renderer: renderer,
            base: AnyFlairEffect(MeshGradient(preset: "Prism")),
            overlays: [
                AnyFlairEffect(Crt()),
                AnyFlairEffect(Sparkles())
            ]
        )
        let stackedImage = try pipeline.renderCGImage(width: 96, height: 64, time: 0.5)
        XCTAssertEqual(stackedImage.width, 96)
        XCTAssertEqual(stackedImage.height, 64)

        // Phase 4: Audio / pointer reactive shader
        var state = FlairFrameState(width: 96, height: 64, time: 0.8)
        state.audio = SIMD4<Float>(0.7, 0.8, 0.5, 0.4)
        state.pointer = SIMD4<Float>(10, -5, 1, 1)
        if let audioEffect = FlairCatalog.effect(id: "audio-spectrum") ?? FlairCatalog.all.first(where: { $0.phase == 4 }) {
            let audioImage = try renderer.renderCGImage(anyEffect: audioEffect, width: 96, height: 64, time: 0.8, state: state)
            XCTAssertEqual(audioImage.width, 96)
        }
    }

    /// Pictures are sampled with straight alpha, as WebGL uploads them, not Core Graphics' premultiplied colour.
    func testPicturesAreSampledWithStraightAlpha() throws {
        let ctx = try XCTUnwrap(CGContext(
            data: nil, width: 2, height: 1, bitsPerComponent: 8, bytesPerRow: 8,
            space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ))
        // Half-transparent pure red (premultiplied: 128, 0, 0, 128), then opaque blue.
        ctx.setFillColor(CGColor(red: 1, green: 0, blue: 0, alpha: 0.5))
        ctx.fill(CGRect(x: 0, y: 0, width: 1, height: 1))
        ctx.setFillColor(CGColor(red: 0, green: 0, blue: 1, alpha: 1))
        ctx.fill(CGRect(x: 1, y: 0, width: 1, height: 1))
        let image = try XCTUnwrap(ctx.makeImage())
        let pixels = FlairRenderer.straightAlphaPixels(image)
        XCTAssertEqual(Int(pixels[0]), 255, accuracy: 1)
        XCTAssertEqual(Int(pixels[3]), 128, accuracy: 1)
        // Opaque pixels are as drawn (give or take colour matching): blue, alpha 255.
        XCTAssertEqual(pixels[6], 255)
        XCTAssertEqual(pixels[7], 255)
    }

    func testInstancedSpritePassRendering() throws {
        guard MTLCreateSystemDefaultDevice() != nil else {
            throw XCTSkip("No Metal device available.")
        }
        let renderer = try FlairRenderer()

        // 1. SpriteMorph with typed Item struct (including 180-degree Y flip)
        var morph = SpriteMorph(preset: "Duo flip")
        morph.animate = false
        morph.progress = 1.0
        morph.items = [
            SpriteMorph.Item(
                fromRect: flairVec4(0.1, 0.1, 0.35, 0.35),
                toRect: flairVec4(0.3, 0.3, 0.4, 0.4),
                atlasRect: flairVec4(0, 0, 1, 1),
                params: flairVec4(0, 1, 1, 1),
                tint: flairVec4(1, 1, 1, 1)
            ),
        ]
        let morphBytes = try renderer.renderBytes(anyEffect: AnyFlairEffect(morph), width: 96, height: 64, time: 0.0)
        XCTAssertEqual(morphBytes.count, 96 * 64 * 4)
        XCTAssertGreaterThan(morphBytes.stride(by: 4, offset: 3).filter { $0 > 0 }.count, 10)

        // 2. SpriteMorph via live instance float buffer
        var liveFloats: [Float] = []
        morph.items[0].appendFloats(to: &liveFloats)
        renderer.setLiveInstances(liveFloats, count: 1, for: "uItems")
        let liveBytes = try renderer.renderBytes(anyEffect: AnyFlairEffect(SpriteMorph()), width: 96, height: 64, time: 0.5)
        XCTAssertGreaterThan(liveBytes.stride(by: 4, offset: 3).filter { $0 > 0 }.count, 10)
        // TileFold's uItems has another stride (8 floats): the morph's one 20-float item is not fed to it.
        let ownTiles = try renderer.renderBytes(anyEffect: AnyFlairEffect(TileFold()), width: 96, height: 64, time: 0.5)
        renderer.setLiveInstances(nil, for: "uItems")
        let tiles = try renderer.renderBytes(anyEffect: AnyFlairEffect(TileFold()), width: 96, height: 64, time: 0.5)
        XCTAssertEqual(ownTiles, tiles)
        // Scoped to one effect, the floats feed only that effect.
        renderer.setLiveInstances(liveFloats, count: 1, for: "uItems", effectId: SpriteMorph.effectId)
        XCTAssertEqual(try renderer.renderBytes(anyEffect: AnyFlairEffect(SpriteMorph()), width: 96, height: 64, time: 0.5), liveBytes)
        renderer.setLiveInstances(nil, for: "uItems", effectId: SpriteMorph.effectId)

        // More than 4 KB of items go through a buffer kept while they are unchanged.
        morph.items = Array(repeating: morph.items[0], count: 64)
        let many = try renderer.renderBytes(anyEffect: AnyFlairEffect(morph), width: 96, height: 64, time: 0.0)
        XCTAssertEqual(try renderer.renderBytes(anyEffect: AnyFlairEffect(morph), width: 96, height: 64, time: 0.0), many)

        // 3. SpriteEmitter procedural fallback (uCount instances)
        let emitterBytes = try renderer.renderBytes(anyEffect: AnyFlairEffect(SpriteEmitter()), width: 96, height: 64, time: 0.5)
        XCTAssertGreaterThan(emitterBytes.stride(by: 4, offset: 3).filter { $0 > 0 }.count, 10)

        // 4. TileFold procedural grid (uCols * uRows instances)
        let tileBytes = try renderer.renderBytes(anyEffect: AnyFlairEffect(TileFold()), width: 96, height: 64, time: 0.5)
        XCTAssertGreaterThan(tileBytes.stride(by: 4, offset: 3).filter { $0 > 0 }.count, 100)
    }

    func testPaintHintedLiveLoopingShadersLoopSeamlessly() throws {
        try XCTSkipIf(MTLCreateSystemDefaultDevice() == nil, "No Metal device.")
        let renderer = try FlairRenderer()
        let loopingPaintIds: Set<String> = [
            "plasma", "ribbon-bands", "pixel-water", "dot-wave", "neon-ripple", "op-art-waves", "cafe-wall", "border-beam",
            "caustics", "light-ribbons", "bokeh", "plexus-web", "neon-circuit", "shape-tiles",
            "lava-lamp", "moire", "kaleidoscope", "hex-pulse", "concentric-shapes", "sparkles", "starfield", "veins",
            "snowfall", "embers", "neon-square-drift", "rain-streaks", "leaves-blowing", "digital-rain", "tv-static", "fizz",
            "aurora", "smoke", "flames", "pixel-fire", "neon-fluid", "iridescent-blobs", "neon-worms", "lava-flow",
            "lava-bubbles", "god-rays", "mirror-ball-flecks",
        ]
        var checked = 0
        for effect in FlairCatalog.all {
            let id = effect.effectId
            guard loopingPaintIds.contains(id) else { continue }
            guard let loop = effect.loopDuration else {
                XCTFail("\(id): expected non-nil loopDuration")
                continue
            }
            let t0: Float = 1.0
            let tQuarter: Float = t0 + Float(loop) * 0.17
            let tMid: Float = t0 + Float(loop) * 0.5
            let t1: Float = t0 + Float(loop)
            let f0 = try renderer.renderBytes(anyEffect: effect, width: 64, height: 64, time: t0)
            let fQuarter = try renderer.renderBytes(anyEffect: effect, width: 64, height: 64, time: tQuarter)
            let fMid = try renderer.renderBytes(anyEffect: effect, width: 64, height: 64, time: tMid)
            let f1 = try renderer.renderBytes(anyEffect: effect, width: 64, height: 64, time: t1)
            var seamSum = 0.0
            var quarterSum = 0.0
            var midSum = 0.0
            for i in 0..<f0.count {
                seamSum += abs(Double(f0[i]) - Double(f1[i]))
                quarterSum += abs(Double(f0[i]) - Double(fQuarter[i]))
                midSum += abs(Double(f0[i]) - Double(fMid[i]))
            }
            let meanSeamDiff = seamSum / Double(f0.count) / 255.0
            let meanMotionDiff = max(quarterSum, midSum) / Double(f0.count) / 255.0
            XCTAssertLessThan(meanSeamDiff, 1.5 / 255.0, "\(id): seam diff \(meanSeamDiff) exceeds tolerance")
            XCTAssertGreaterThan(meanMotionDiff, 0.5 / 255.0, "\(id): shader appears frozen over loop")
            checked += 1
        }
        XCTAssertEqual(checked, loopingPaintIds.count)
    }
}

private extension Array {
    func stride(by step: Int, offset: Int = 0) -> [Element] {
        var result: [Element] = []
        var i = offset
        while i < count {
            result.append(self[i])
            i += step
        }
        return result
    }
}
