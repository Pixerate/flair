import Foundation

/// Documents saved by the TypeScript adapter's authoring session, for the tests of adapters that
/// open them. Written by `pnpm swift:meta`. Not for apps.
public enum FlairEditorDocuments {
    /// Aurora with a preset, a changed value, keyframes, timing and a saved preset.
    public static var aurora: URL? {
        Bundle.module.url(forResource: "aurora-ts-document", withExtension: "json")
    }

    /// The same document with its GLSL edited (a comment) and Metal compiled from it.
    public static var auroraEditedMetal: URL? {
        Bundle.module.url(forResource: "aurora-edited-metal-document", withExtension: "json")
    }
}
