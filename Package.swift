// swift-tools-version: 5.9
// The manifest is at the repository root so the package can be used as a git dependency;
// its sources live under swift/.
import PackageDescription

let package = Package(
    name: "FlairEffects",
    platforms: [
        .macOS(.v14),
        .iOS(.v17),
    ],
    products: [
        .library(
            name: "FlairEffects",
            targets: ["FlairEffects"]
        ),
        // What Flair adapters outside this package are built on, such as those in the Pixerate editors'
        // Swift package: data only, written from the TypeScript catalog, so it always matches the
        // `FlairEffects` it is released with. This package depends on no other.
        .library(
            name: "FlairEffectData",
            targets: ["FlairEffectData"]
        ),
        .library(
            name: "FlairVectorData",
            targets: ["FlairVectorData"]
        ),
        // For those adapters' tests.
        .library(
            name: "FlairEditorFixtures",
            targets: ["FlairEditorFixtures"]
        ),
    ],
    targets: [
        .target(
            name: "FlairEffects",
            dependencies: [],
            path: "swift/Sources/FlairEffects",
            resources: [
                .process("Shaders"),
                .copy("Resources/flair-text-treatments.json"),
            ]
        ),
        .target(
            name: "FlairEffectData",
            path: "swift/Sources/FlairEffectData",
            resources: [
                .copy("Resources/flair-effects.json"),
            ]
        ),
        .target(
            name: "FlairVectorData",
            path: "swift/Sources/FlairVectorData",
            resources: [
                .copy("Resources/flair-vector.js"),
            ]
        ),
        .target(
            name: "FlairEditorFixtures",
            path: "swift/Sources/FlairEditorFixtures",
            resources: [
                .copy("Resources/aurora-ts-document.json"),
                .copy("Resources/aurora-edited-metal-document.json"),
            ]
        ),
        .testTarget(
            name: "FlairEffectsTests",
            dependencies: ["FlairEffects"],
            path: "swift/Tests/FlairEffectsTests"
        ),
        .testTarget(
            name: "FlairDataTests",
            dependencies: ["FlairEffectData", "FlairVectorData", "FlairEditorFixtures", "FlairEffects"],
            path: "swift/Tests/FlairDataTests"
        ),
    ]
)
