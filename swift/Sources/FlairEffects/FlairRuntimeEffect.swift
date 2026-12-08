import Foundation

/**
 * A shader compiled to Metal Shading Language outside this package (for instance by
 * `attachFlairMetal` in `@pixerate/flair/node`, from GLSL edited after the package was built), with
 * the `std140` layout of its `FlairUniforms` buffer. Wrap it with `AnyFlairEffect(runtime:)` to draw
 * it with `FlairRenderer`, after `FlairRenderer.loadLibrary(msl:functionName:timeoutMs:)` has
 * compiled its source.
 */
public struct FlairRuntimeEffect: Sendable, Equatable {
    /// One scalar or vector control in the uniform buffer.
    public struct Field: Sendable, Equatable {
        public let name: String
        public let type: FlairControlType
        /// Byte offset in `FlairUniforms` (at least `FlairFrameState.builtinByteLength`).
        public let offset: Int
        /// The range values are clamped to (per component for vectors).
        public let min: Float
        public let max: Float
        public let isColor: Bool

        public init(name: String, type: FlairControlType, offset: Int, min: Float, max: Float, isColor: Bool = false) {
            self.name = name
            self.type = type
            self.offset = offset
            self.min = min
            self.max = max
            self.isColor = isColor
        }
    }

    public let effectId: String
    public let effectName: String
    /// The fragment function in `msl`; it must not clash with a catalog effect's.
    public let functionName: String
    public let msl: String
    /// Optional vertex function name for instanced shaders.
    public let vertexFunctionName: String?
    /// Optional per-instance layout for instanced shaders.
    public let instanceBinding: FlairInstanceBinding?
    public let instanceDefaults: [Float]
    public let instanceCountControl: String?
    public let instanceDefaultCount: Int?
    public let uniformByteLength: Int
    public let fields: [Field]
    public let samplerBindings: [FlairSamplerBinding]
    public let isTransparent: Bool
    /// Control values by uniform name: numbers, booleans, channel arrays (or hex colour strings) and texture strings.
    public var values: [String: FlairJSONValue]

    public init(
        effectId: String,
        effectName: String,
        functionName: String,
        msl: String,
        uniformByteLength: Int,
        fields: [Field],
        samplerBindings: [FlairSamplerBinding] = [],
        isTransparent: Bool = false,
        values: [String: FlairJSONValue] = [:],
        vertexFunctionName: String? = nil,
        instanceBinding: FlairInstanceBinding? = nil,
        instanceDefaults: [Float] = [],
        instanceCountControl: String? = nil,
        instanceDefaultCount: Int? = nil
    ) {
        self.effectId = effectId
        self.effectName = effectName
        self.functionName = functionName
        self.msl = msl
        self.vertexFunctionName = vertexFunctionName
        self.instanceBinding = instanceBinding
        self.instanceDefaults = instanceDefaults
        self.instanceCountControl = instanceCountControl
        self.instanceDefaultCount = instanceDefaultCount
        self.uniformByteLength = Swift.max(uniformByteLength, FlairFrameState.builtinByteLength)
        self.fields = fields
        self.samplerBindings = samplerBindings
        self.isTransparent = isTransparent
        self.values = values
    }

    /// Writes the built-ins and every field (clamped to its range; zero when it has no value) into `buffer` (`uniformByteLength` bytes).
    public func encodeUniforms(into buffer: UnsafeMutableRawPointer, state: FlairFrameState) {
        memset(buffer, 0, uniformByteLength)
        state.encodeBuiltins(into: buffer)
        for f in fields where f.offset >= FlairFrameState.builtinByteLength {
            let value = values[f.name] ?? .null
            func clamp(_ x: Float) -> Float { Swift.min(f.max, Swift.max(f.min, x)) }
            switch f.type {
            case .float:
                if case .number(let n) = value { FlairUniformEncoder.writeFloat(clamp(Float(n)), to: buffer, at: f.offset) }
            case .int:
                if case .number(let n) = value { FlairUniformEncoder.writeInt(Int32(clamp(Float(n.rounded()))), to: buffer, at: f.offset) }
            case .bool:
                if case .bool(let b) = value { FlairUniformEncoder.writeBool(b, to: buffer, at: f.offset) }
            case .vec2, .vec3, .vec4:
                let count = f.type == .vec2 ? 2 : f.type == .vec3 ? 3 : 4
                var channels: [Float]
                switch value {
                case .array(let a): channels = a.map(Float.init)
                case .string(let s):
                    guard let c = FlairJSONBag.parseHexColor(s) else { continue }
                    channels = [c.x, c.y, c.z, c.w]
                default: continue
                }
                for i in 0..<count {
                    FlairUniformEncoder.writeFloat(clamp(i < channels.count ? channels[i] : 0), to: buffer, at: f.offset + i * 4)
                }
            case .sampler2D, .path, .instances:
                continue
            }
        }
    }

    /// Packs per-instance data from `values[binding.name]` (or falls back to `instanceCountControl` / `instanceDefaultCount`).
    public func packedInstances() -> FlairPackedInstances {
        guard let binding = instanceBinding, binding.stride > 0 else {
            return FlairPackedInstances(floats: [], count: 0)
        }
        let raw = values[binding.name] ?? values[binding.property]
        if case .array(let nums)? = raw, !nums.isEmpty {
            let count = Swift.min(binding.maxCount, nums.count / binding.stride)
            return FlairPackedInstances(floats: Array(nums.prefix(count * binding.stride)).map(Float.init), count: count)
        }
        if case .items(let list)? = raw, !list.isEmpty {
            let count = Swift.min(binding.maxCount, list.count)
            var out: [Float] = []
            out.reserveCapacity(count * binding.stride)
            for i in 0..<count {
                let obj: [String: FlairJSONValue]
                if case .object(let d) = list[i] { obj = d } else { obj = [:] }
                for field in binding.fields {
                    let val = obj[field.name]
                    if field.components == 1 {
                        if case .number(let n)? = val, n.isFinite {
                            out.append(Float(n))
                        } else {
                            out.append(field.offset < instanceDefaults.count ? instanceDefaults[field.offset] : 0)
                        }
                    } else {
                        let arr: [Double]? = {
                            if case .array(let a)? = val { return a }
                            if case .items(let a)? = val {
                                return a.compactMap { if case .number(let n) = $0 { return n }; return nil }
                            }
                            return nil
                        }()
                        for c in 0..<field.components {
                            if let arr, c < arr.count, arr[c].isFinite {
                                out.append(Float(arr[c]))
                            } else {
                                let idx = field.offset + c
                                out.append(idx < instanceDefaults.count ? instanceDefaults[idx] : 0)
                            }
                        }
                    }
                }
            }
            return FlairPackedInstances(floats: out, count: count)
        }
        var fallback = instanceDefaultCount ?? 0
        if let expr = instanceCountControl {
            let parts = expr.split(separator: "*").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
            if !parts.isEmpty {
                var product = 1
                for p in parts {
                    if case .number(let n)? = values[p], n.isFinite {
                        product *= Swift.max(0, Int(n.rounded()))
                    } else {
                        product = 0
                    }
                }
                fallback = product
            }
        }
        let count = Swift.min(binding.maxCount, Swift.max(0, fallback))
        guard count > 0 else { return FlairPackedInstances(floats: [], count: 0) }
        var out: [Float] = []
        out.reserveCapacity(count * binding.stride)
        for _ in 0..<count {
            for j in 0..<binding.stride {
                out.append(j < instanceDefaults.count ? instanceDefaults[j] : 0)
            }
        }
        return FlairPackedInstances(floats: out, count: count)
    }

    /// The texture a sampler shows: a texture string value (a sample image or SVG path data), else none.
    public func textureInput(for binding: Int) -> FlairTextureInput {
        guard let b = samplerBindings.first(where: { $0.binding == binding }), case .string(let s)? = values[b.name] else { return .none }
        return FlairTextureInput.fromControlString(s, defaultFit: b.pathFit, defaultMargin: b.pathMargin)
    }

    /// Control descriptors (fields, then samplers), as `AnyFlairEffect.controls` lists them.
    public var controls: [FlairControlDescriptor] {
        fields.map { FlairControlDescriptor(name: $0.name, property: $0.name, type: $0.type, label: $0.name, isColor: $0.isColor, min: $0.min, max: $0.max) }
            + samplerBindings.map { FlairControlDescriptor(name: $0.name, property: $0.property, type: $0.type, label: $0.name, filter: $0.filter, wrap: $0.wrap, pathFit: $0.pathFit, pathMargin: $0.pathMargin) }
    }
}
