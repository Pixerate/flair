import Foundation

/// Every shader effect in `FlairEffects` as `flairEffects()` (TypeScript) describes it, as JSON: its
/// description, the image control each input fills, and a hash of the GLSL its Metal shader was made
/// from. Written by `pnpm swift:meta`, so it always matches the `FlairEffects` of the same release.
public enum FlairEffectDescriptions {
    /// The JSON file; nil only when the app was built without the package's resources.
    public static var url: URL? {
        Bundle.module.url(forResource: "flair-effects", withExtension: "json")
    }
}
