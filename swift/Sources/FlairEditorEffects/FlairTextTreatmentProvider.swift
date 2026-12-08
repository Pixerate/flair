import CoreGraphics
import CoreText
import FlairEffects
import Foundation
import PixerateCore
import QuartzCore

// Flair's text treatments through the editors' Swift package: `FlairEffectProvider` is a
// `TextTreatmentProvider` (its plans are `FlairTextTreatments.plan`'s, the same as the TypeScript
// `flairEffects().textTreatmentPlan`), and `FlairTextTreatmentLayers` is a `TextTreatmentRenderer`
// that draws the editor's plans with `FlairTextTreatmentRenderer`'s Core Animation layers.

extension FlairEffectProvider: TextTreatmentProvider {
    /// The treatment for agents that don't choose one: the writing partner's soft sweep.
    public var defaultTextTreatment: String? { FlairTextTreatments.defaultID }

    /// What text treatment `id` draws for `request.stage` at `request.time` over `request.target`, with
    /// `values` over its defaults (`color` is the agent's colour, `"#rrggbb"`). Throws `TextTreatmentError`:
    /// `unknown_effect` for an id Flair does not have, `unsupported` for another kind of effect or a bad
    /// request, `invalid_values` for an unknown control or a value of the wrong type.
    public func textTreatmentPlan(_ id: String, _ request: PixerateCore.TextTreatmentPlanRequest, values: JSONObject?) throws -> PixerateCore.TextTreatmentPlan {
        guard let treatment = FlairTextTreatments.treatment(id: id) else {
            if hasEffect(id) {
                throw TextTreatmentError("unsupported", "\"\(id)\" is not a text treatment, so it draws nothing over text; the text treatments are \(FlairTextTreatments.all.map(\.id).joined(separator: ", ")).")
            }
            throw TextTreatmentError("unknown_effect", "Flair has no effect \"\(id)\"; the text treatments are \(FlairTextTreatments.all.map(\.id).joined(separator: ", ")).")
        }
        try checkTextTreatmentRequest(request)
        let given = try Self.treatmentValues(treatment, values)
        let plan = FlairTextTreatments.plan(treatment, stage: FlairTextTreatmentStage(rawValue: request.stage.rawValue)!, time: request.time,
                                            target: Self.flairTarget(request.target), values: given, reduceMotion: request.reduceMotion)
        return Self.editorPlan(plan, font: request.target.font)
    }


    /// Values from the editor, checked against the treatment's controls.
    static func treatmentValues(_ treatment: FlairTextTreatment, _ values: JSONObject?) throws -> [String: FlairJSON] {
        guard let values else { return [:] }
        var out: [String: FlairJSON] = [:]
        for key in values.keys {
            guard let control = treatment.controls.first(where: { $0.name == key }) else {
                throw TextTreatmentError("invalid_values", "\"\(treatment.id)\" has no control \"\(key)\"; its controls are \(treatment.controls.map(\.name).joined(separator: ", ")).")
            }
            let value = values[key]!
            switch (control.type, value) {
            case ("bool", .bool(let b)): out[key] = .bool(b)
            case ("float", .number(let n)), ("int", .number(let n)): out[key] = .number(n)
            case ("vec3", .string(let s)) where control.color && FlairRGBA(hex: s) != nil: out[key] = .string(s)
            default:
                let wants = control.color ? "a colour, \"#rrggbb\"" : control.type == "bool" ? "true or false" : "a number"
                throw TextTreatmentError("invalid_values", "\"\(treatment.id)\": \(key) takes \(wants).")
            }
        }
        return out
    }

    static func flairTarget(_ t: PixerateCore.TextTreatmentTarget) -> FlairTreatmentTarget {
        FlairTreatmentTarget(lines: t.lines.map { CGRect(x: $0.x, y: $0.y, width: $0.width, height: $0.height) },
                             caret: t.caret.map { FlairTreatmentCaret(x: $0.x, y: $0.y, height: $0.height) },
                             text: t.text, label: t.label,
                             color: t.color.map { FlairRGBA($0.r, $0.g, $0.b, $0.a) },
                             background: t.background.map { FlairRGBA($0.r, $0.g, $0.b, $0.a) })
    }

    static func editorColour(_ c: FlairRGBA) -> TextTreatmentRGBA { TextTreatmentRGBA(c.r, c.g, c.b, c.a) }

    /// Circles a radial gradient is drawn as: the editor's contract has only linear gradients.
    static let radialRings = 4

    /// A Flair layer as layers the editor's contract can draw, the same as the TypeScript `contractLayers`:
    /// a radial gradient becomes concentric circles whose stacked alpha follows it, an even-odd path the
    /// rectangles left between its holes, and blur (which the contract has no field for) is left out.
    static func contractLayers(_ l: FlairTreatmentPlanLayer) -> [FlairTreatmentPlanLayer] {
        var plain = l
        plain.blur = nil
        plain.evenOdd = nil
        if let g = l.gradient, g.kind == "radial" {
            plain.gradient = nil
            let r = g.r ?? max(l.width, l.height) / 2
            guard r > 0 else { return [] }
            let want = (0..<radialRings).map { stopAt(g.stops, (Double($0) + 0.5) / Double(radialRings)) }
            var out: [FlairTreatmentPlanLayer] = []
            for k in stride(from: radialRings - 1, through: 0, by: -1) {
                let a = min(want[k].a, 0.999)
                let outer = k + 1 < radialRings ? min(want[k + 1].a, 0.999) : 0
                let alpha = max(0, 1 - (1 - a) / (1 - outer))
                guard alpha > 0 else { continue }
                let rk = r * Double(k + 1) / Double(radialRings)
                var ring = plain
                ring.kind = .rect
                ring.x = g.x0 - rk; ring.y = g.y0 - rk; ring.width = rk * 2; ring.height = rk * 2; ring.radius = rk
                ring.color = FlairRGBA(want[k].r, want[k].g, want[k].b, alpha)
                out.append(ring)
            }
            return out
        }
        if l.evenOdd == true, l.kind == .path, let segments = l.segments, let outerSeg = segments.first {
            plain.segments = nil
            plain.gradient = nil
            func box(_ pts: [CGPoint]) -> (x0: Double, y0: Double, x1: Double, y1: Double) {
                (pts.map { Double($0.x) }.min() ?? 0, pts.map { Double($0.y) }.min() ?? 0, pts.map { Double($0.x) }.max() ?? 0, pts.map { Double($0.y) }.max() ?? 0)
            }
            let o = box(outerSeg.points)
            let holes = segments.dropFirst().map { box($0.points) }
                .map { (x0: max($0.x0, o.x0), y0: max($0.y0, o.y0), x1: min($0.x1, o.x1), y1: min($0.y1, o.y1)) }
                .filter { $0.x1 > $0.x0 && $0.y1 > $0.y0 }
            let ys = Array(Set([o.y0, o.y1] + holes.flatMap { [$0.y0, $0.y1] })).sorted()
            var out: [FlairTreatmentPlanLayer] = []
            for i in 0..<max(ys.count - 1, 0) {
                let y0 = ys[i], y1 = ys[i + 1]
                let covering = holes.filter { $0.y0 <= y0 && $0.y1 >= y1 }.sorted { $0.x0 < $1.x0 }
                var x = o.x0
                func emit(_ x0: Double, _ x1: Double) {
                    guard x1 > x0 else { return }
                    var band = plain
                    band.kind = .rect
                    band.x = x0; band.y = y0; band.width = x1 - x0; band.height = y1 - y0; band.radius = 0
                    out.append(band)
                }
                for h in covering {
                    emit(x, h.x0)
                    x = max(x, h.x1)
                }
                emit(x, o.x1)
            }
            return out
        }
        return [plain]
    }

    static func stopAt(_ stops: [(offset: Double, color: FlairRGBA)], _ t: Double) -> FlairRGBA {
        guard let first = stops.first else { return FlairRGBA(0, 0, 0, 0) }
        if t <= first.offset { return first.color }
        for i in 1..<stops.count {
            let a = stops[i - 1], b = stops[i]
            if t <= b.offset {
                let k = b.offset > a.offset ? (t - a.offset) / (b.offset - a.offset) : 1
                func mix(_ x: Double, _ y: Double) -> Double { x + (y - x) * k }
                return FlairRGBA(mix(a.color.r, b.color.r), mix(a.color.g, b.color.g), mix(a.color.b, b.color.b), mix(a.color.a, b.color.a))
            }
        }
        return stops[stops.count - 1].color
    }

    /// A Flair plan as the editor's (the typed word's layers carry the host's font back).
    static func editorPlan(_ p: FlairTextTreatmentPlan, font: String?) -> PixerateCore.TextTreatmentPlan {
        PixerateCore.TextTreatmentPlan(stage: TextTreatmentStage(rawValue: p.stage.rawValue)!, time: p.time, duration: p.duration, done: p.done, reduced: p.reduced,
                                       layers: p.layers.flatMap(contractLayers).map { l in
                                           TextTreatmentLayer(kind: TextTreatmentLayer.Kind(rawValue: l.kind.rawValue)!, source: l.source,
                                                              z: l.z == "behind" ? .behind : .above, x: l.x, y: l.y, width: l.width, height: l.height,
                                                              radius: l.radius, opacity: l.opacity, color: editorColour(l.color),
                                                              gradient: l.gradient.map { g in
                                                                  TextTreatmentGradient(x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1,
                                                                                        stops: g.stops.map { .init(offset: $0.offset, color: editorColour($0.color)) })
                                                              },
                                                              stroke: l.stroke, glow: l.glow, blend: l.blend, text: l.text,
                                                              font: l.kind == .text ? font : nil, size: l.size, padX: l.padX,
                                                              textColor: l.textColor.map(editorColour),
                                                              segments: l.segments.map { segs in
                                                                  segs.map { TextTreatmentSegment(points: $0.points.map { (x: Double($0.x), y: Double($0.y)) }, color: editorColour($0.color)) }
                                                              })
                                       })
    }

    /// The editor's plan as Flair's, for `FlairTextTreatmentRenderer`.
    static func flairPlan(_ p: PixerateCore.TextTreatmentPlan) -> FlairTextTreatmentPlan {
        let rgba = { (c: TextTreatmentRGBA) in FlairRGBA(c.r, c.g, c.b, c.a) }
        return FlairTextTreatmentPlan(stage: FlairTextTreatmentStage(rawValue: p.stage.rawValue)!, time: p.time, duration: p.duration, done: p.done, reduced: p.reduced,
                                      layers: p.layers.map { l in
                                          FlairTreatmentPlanLayer(kind: FlairTreatmentPlanLayer.Kind(rawValue: l.kind.rawValue)!, source: l.source, z: l.z.rawValue,
                                                                  x: l.x, y: l.y, width: l.width, height: l.height, radius: l.radius, opacity: l.opacity,
                                                                  color: rgba(l.color),
                                                                  gradient: l.gradient.map { g in
                                                                      FlairTreatmentGradient(x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1, stops: g.stops.map { (offset: $0.offset, color: rgba($0.color)) })
                                                                  },
                                                                  stroke: l.stroke, glow: l.glow, blend: l.blend, text: l.text, size: l.size, padX: l.padX,
                                                                  textColor: l.textColor.map(rgba),
                                                                  segments: l.segments.map { segs in
                                                                      segs.map { FlairTreatmentSegment(points: $0.points.map { CGPoint(x: $0.x, y: $0.y) }, color: rgba($0.color)) }
                                                                  })
                                      })
    }
}

/// The editors' `TextTreatmentRenderer` for Flair's (and the built-in) treatments: draws plans with
/// `FlairTextTreatmentRenderer`'s Core Animation layers. Put `behindLayer` under the text and
/// `aboveLayer` over it, in the text view's coordinates, y down.
@MainActor
public final class FlairTextTreatmentLayers: TextTreatmentRenderer {
    public let renderer = FlairTextTreatmentRenderer()
    /// The host text's font, for typed words.
    public var font: CTFont?

    public var behindLayer: CALayer { renderer.behindLayer }
    public var aboveLayer: CALayer { renderer.aboveLayer }

    public init(font: CTFont? = nil) {
        self.font = font
    }

    public func draw(_ plans: [PixerateCore.TextTreatmentPlan]) {
        renderer.draw(plans.map(FlairEffectProvider.flairPlan), font: font)
    }
}
