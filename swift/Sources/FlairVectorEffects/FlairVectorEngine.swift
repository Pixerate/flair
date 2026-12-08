import CoreGraphics
import Foundation
import ImageIO
import JavaScriptCore
import PixerateCore
import PixerateVector
import PixerateVectorUI

/// A control value of a vector effect: a number, a switch, text, or a colour as `#rrggbb`.
public enum FlairVectorValue: Sendable, Hashable, ExpressibleByFloatLiteral, ExpressibleByIntegerLiteral, ExpressibleByBooleanLiteral, ExpressibleByStringLiteral {
    case number(Double)
    case bool(Bool)
    case text(String)

    public init(floatLiteral value: Double) { self = .number(value) }
    public init(integerLiteral value: Int) { self = .number(Double(value)) }
    public init(booleanLiteral value: Bool) { self = .bool(value) }
    public init(stringLiteral value: String) { self = .text(value) }

    var json: Any {
        switch self {
        case let .number(n): return n
        case let .bool(b): return b
        case let .text(s): return s
        }
    }
}

/// One of Flair's vector effects (an animated SVG picture such as `item-unlock`) with its values.
public struct FlairVectorEffect: Sendable, Hashable {
    /// The effect's catalog id, kebab-case.
    public var id: String
    /// A preset's name, laid over the defaults; nil for none.
    public var preset: String?
    /// Control values by name, laid over the preset. Colours are `#rrggbb` text.
    public var values: [String: FlairVectorValue]
    /// Optional typed component data as JSON, laid over `values` for UI-hinted effects.
    public var dataJson: String?

    public init(_ id: String, preset: String? = nil, values: [String: FlairVectorValue] = [:], dataJson: String? = nil) {
        self.id = id
        self.preset = preset
        self.values = values
        self.dataJson = dataJson
    }
}

public struct FlairVectorError: Error, CustomStringConvertible, Sendable {
    public let description: String
}

/**
 * Flair's vector effects in Swift. The catalog and its timing run as they do on the web: the
 * package carries Flair's own JavaScript (`flair-vector.js`, built by `pnpm swift:vector`) and runs
 * it in JavaScriptCore, which gives each frame as SVG markup. The Pixerate editor's Swift package
 * reads that markup (`parseVectorSvg`) and draws it with CoreGraphics (`VectorSceneDrawer`), so
 * what a frame can show is what the editor's vector renderer can draw.
 *
 * Effects that answer the pointer or lay out a list of items are not offered.
 */
@MainActor
public final class FlairVectorEngine {
    /// The engine every `FlairVectorEffectView` shares.
    public static let shared = FlairVectorEngine()

    private let context: JSContext
    private let api: JSValue?

    public init() {
        context = JSContext()
        // JavaScriptCore has no `btoa`, which the catalog uses for its built-in pictures.
        let btoa: @convention(block) (String) -> String = { Data($0.unicodeScalars.map { UInt8(truncatingIfNeeded: $0.value) }).base64EncodedString() }
        context.setObject(btoa, forKeyedSubscript: "btoa" as NSString)
        if let url = Bundle.module.url(forResource: "flair-vector", withExtension: "js"), let source = try? String(contentsOf: url, encoding: .utf8) {
            context.evaluateScript(source, withSourceURL: url)
        }
        // Words draw as their fonts' outlines. The editor's default shaper has none (it is the one
        // its tests measure with), so the CoreText one is set unless the app has set its own.
        if !vectorTextHasOutlines() { setVectorTextShaper(CoreTextVectorShaper()) }
        let found = context.objectForKeyedSubscript("FlairVector")
        api = found?.isObject == true ? found : nil
    }

    /// The ids of the vector effects that can be played.
    public lazy var effectIds: [String] = {
        guard let text = api?.invokeMethod("ids", withArguments: [])?.toString(), let data = text.data(using: .utf8) else { return [] }
        return (try? JSONDecoder().decode([String].self, from: data)) ?? []
    }()

    /// An effect's name, description, controls and presets, as the catalog's JSON; nil when unknown.
    public func describe(_ id: String) -> String? {
        let text = api?.invokeMethod("describe", withArguments: [id])?.toString()
        return text == "null" ? nil : text
    }

    /// Opens `effect` for playing. Throws when the id is unknown or its values cannot be read.
    public func play(_ effect: FlairVectorEffect) throws -> FlairVectorPlayback {
        guard let api else { throw FlairVectorError(description: "Flair's vector engine did not load.") }
        let values = try JSONSerialization.data(withJSONObject: effect.values.mapValues(\.json))
        guard let text = api.invokeMethod("open", withArguments: [effect.id, String(decoding: values, as: UTF8.self), effect.preset ?? "", effect.dataJson ?? ""])?.toString(),
              let reply = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any]
        else { throw FlairVectorError(description: "Flair's vector engine gave no answer for \"\(effect.id)\".") }
        if let message = reply["error"] as? String { throw FlairVectorError(description: message) }
        guard let handle = reply["handle"] as? Int, let duration = reply["duration"] as? Double, let box = reply["viewBox"] as? [Double], box.count == 4 else {
            throw FlairVectorError(description: "Flair's vector engine gave an answer that cannot be read for \"\(effect.id)\".")
        }
        return FlairVectorPlayback(engine: self, handle: handle, duration: duration / 1000, hold: (reply["hold"] as? Double ?? 600) / 1000, viewBox: CGRect(x: box[0], y: box[1], width: box[2], height: box[3]))
    }

    fileprivate func frame(_ handle: Int, ms: Double) -> String {
        api?.invokeMethod("frame", withArguments: [handle, ms])?.toString() ?? ""
    }

    fileprivate func layers(_ handle: Int, ms: Double) -> [[String: Any]] {
        guard let text = api?.invokeMethod("layers", withArguments: [handle, ms])?.toString() else { return [] }
        return (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [[String: Any]] ?? []
    }

    fileprivate func close(_ handle: Int) {
        api?.invokeMethod("close", withArguments: [handle])
    }
}

/// A vector effect opened for playing: its length, and its picture at any moment.
@MainActor
public final class FlairVectorPlayback {
    private let engine: FlairVectorEngine
    private let handle: Int
    /// Seconds until its last change ends.
    public let duration: TimeInterval
    /// Seconds it rests on its last frame before it would loop.
    public let hold: TimeInterval
    /// The picture's own box, in its units.
    public let viewBox: CGRect

    private var lastTime: TimeInterval = -1
    private var lastLayers: [Layer] = []
    private var pictures: [String: CGImage] = [:]

    /// A frame is markup the editor draws, with any pictures (`<image>`) between, drawn here.
    private enum Layer {
        case scene(JSONValue)
        case picture(CGImage, rect: CGRect, matrix: CGAffineTransform, opacity: CGFloat)
    }

    fileprivate init(engine: FlairVectorEngine, handle: Int, duration: TimeInterval, hold: TimeInterval, viewBox: CGRect) {
        self.engine = engine
        self.handle = handle
        self.duration = duration
        self.hold = hold
        self.viewBox = viewBox
    }

    deinit {
        let (engine, handle) = (engine, handle)
        Task { @MainActor in engine.close(handle) }
    }

    /// The picture at `time` seconds as SVG markup, as the web player would show it.
    public func markup(at time: TimeInterval) -> String {
        engine.frame(handle, ms: max(0, time) * 1000)
    }

    /// The picture at `time` seconds as the editor's scene render data, without any `<image>` in
    /// it. Throws when the editor's vector reader cannot read the picture.
    public func scene(at time: TimeInterval) throws -> JSONValue {
        try getVectorSceneRenderData(parseVectorSvg(markup(at: time)))
    }

    private func layers(at time: TimeInterval) throws -> [Layer] {
        if time == lastTime { return lastLayers }
        var out: [Layer] = []
        for layer in engine.layers(handle, ms: max(0, time) * 1000) {
            if let svg = layer["svg"] as? String {
                out.append(.scene(try getVectorSceneRenderData(parseVectorSvg(svg))))
            } else if let p = layer["image"] as? [String: Any], let href = p["href"] as? String, let image = picture(href),
                      let m = p["matrix"] as? [Double], m.count == 6,
                      let x = p["x"] as? Double, let y = p["y"] as? Double, let w = p["width"] as? Double, let h = p["height"] as? Double {
                out.append(.picture(image, rect: CGRect(x: x, y: y, width: w, height: h), matrix: CGAffineTransform(a: m[0], b: m[1], c: m[2], d: m[3], tx: m[4], ty: m[5]), opacity: p["opacity"] as? Double ?? 1))
            }
        }
        lastTime = time
        lastLayers = out
        return out
    }

    /// The image in a `data:image/…;base64,` URL, decoded once.
    private func picture(_ href: String) -> CGImage? {
        if let known = pictures[href] { return known }
        guard let comma = href.firstIndex(of: ","), href[..<comma].lowercased().hasSuffix(";base64"),
              let data = Data(base64Encoded: String(href[href.index(after: comma)...]), options: .ignoreUnknownCharacters),
              let source = CGImageSourceCreateWithData(data as CFData, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
        else { return nil }
        pictures[href] = image
        return image
    }

    /// Draws the picture at `time` seconds into `rect` of `ctx` (y down), fitted whole and centred.
    public func draw(at time: TimeInterval, in ctx: CGContext, rect: CGRect) throws {
        let layers = try layers(at: time)
        guard viewBox.width > 0, viewBox.height > 0 else { return }
        let scale = min(rect.width / viewBox.width, rect.height / viewBox.height)
        ctx.saveGState()
        ctx.translateBy(x: rect.midX - viewBox.width * scale / 2, y: rect.midY - viewBox.height * scale / 2)
        ctx.scaleBy(x: scale, y: scale)
        for layer in layers {
            switch layer {
            case let .scene(scene):
                VectorSceneDrawer.draw(scene, in: ctx, artboard: false)
            case let .picture(image, box, matrix, opacity):
                // Fitted whole in its box and centred (`preserveAspectRatio="xMidYMid meet"`).
                let fit = min(box.width / CGFloat(image.width), box.height / CGFloat(image.height))
                let size = CGSize(width: CGFloat(image.width) * fit, height: CGFloat(image.height) * fit)
                ctx.saveGState()
                ctx.translateBy(x: -viewBox.minX, y: -viewBox.minY)
                ctx.concatenate(matrix)
                ctx.setAlpha(opacity)
                // CoreGraphics draws images y up.
                ctx.translateBy(x: box.midX - size.width / 2, y: box.midY + size.height / 2)
                ctx.scaleBy(x: 1, y: -1)
                ctx.draw(image, in: CGRect(origin: .zero, size: size))
                ctx.restoreGState()
            }
        }
        ctx.restoreGState()
    }

    /// The picture at `time` seconds as an image `width` × `height` pixels, with a clear background.
    public func image(at time: TimeInterval, width: Int, height: Int) throws -> CGImage? {
        guard width > 0, height > 0,
              let ctx = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
        else { return nil }
        ctx.translateBy(x: 0, y: CGFloat(height))
        ctx.scaleBy(x: 1, y: -1)
        try draw(at: time, in: ctx, rect: CGRect(x: 0, y: 0, width: width, height: height))
        return ctx.makeImage()
    }
}
