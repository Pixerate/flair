import Foundation

/// Flair's vector catalog and engine as one JavaScript file for JavaScriptCore, which defines
/// `FlairVector` (`scripts/swift-vector-entry.ts`). Written by `pnpm swift:vector`.
public enum FlairVectorScript {
    /// The script; nil only when the app was built without the package's resources.
    public static var url: URL? {
        Bundle.module.url(forResource: "flair-vector", withExtension: "js")
    }
}
