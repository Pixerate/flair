import CoreGraphics
import ImageIO
import XCTest
@testable import FlairVectorEffects

@MainActor
final class FlairVectorEffectsTests: XCTestCase {
    func testTheCatalogLoads() {
        let ids = FlairVectorEngine.shared.effectIds
        XCTAssertGreaterThan(ids.count, 100)
        XCTAssertTrue(ids.contains("item-unlock"))
        XCTAssertNotNil(FlairVectorEngine.shared.describe("item-unlock"))
        XCTAssertNil(FlairVectorEngine.shared.describe("no-such-effect"))
    }

    func testAnUnknownEffectIsRefused() {
        XCTAssertThrowsError(try FlairVectorEngine.shared.play(FlairVectorEffect("no-such-effect")))
    }

    func testItemUnlockChangesOverTime() throws {
        let playback = try FlairVectorEngine.shared.play(FlairVectorEffect("item-unlock", preset: "Legendary"))
        XCTAssertGreaterThan(playback.duration, 1)
        XCTAssertEqual(playback.viewBox, CGRect(x: 0, y: 0, width: 200, height: 200))
        let first = try XCTUnwrap(playback.image(at: 0, width: 200, height: 200))
        let last = try XCTUnwrap(playback.image(at: playback.duration, width: 200, height: 200))
        let (a, b) = (bytes(first), bytes(last))
        XCTAssertTrue(a.contains { $0 != 0 }, "the first frame is empty")
        XCTAssertNotEqual(a, b, "the picture did not change")
        // The middle of the tile: the padlock's grey at first, lit by the rarity's glow at the end.
        XCTAssertNotEqual(Array(a[(100 * 200 + 100) * 4 ..< (100 * 200 + 100) * 4 + 3]), Array(b[(100 * 200 + 100) * 4 ..< (100 * 200 + 100) * 4 + 3]))
    }

    func testValuesReachThePicture() throws {
        let playback = try FlairVectorEngine.shared.play(FlairVectorEffect("item-unlock", values: ["label": "FOUND", "tile": "#102030"]))
        let markup = playback.markup(at: playback.duration)
        XCTAssertTrue(markup.contains("FOUND"))
        XCTAssertTrue(markup.lowercased().contains("#102030"))
    }

    func testWordsDrawAsLetters() throws {
        let playback = try FlairVectorEngine.shared.play(FlairVectorEffect("item-unlock", values: ["label": "NEW"]))
        // The tag is a filled pill; with letters on it, not all of it is the pill's colour or white.
        let image = try XCTUnwrap(playback.image(at: playback.duration, width: 800, height: 800))
        let px = bytes(image)
        var colours = Set<UInt32>()
        for y in stride(from: 150, to: 220, by: 1) { for x in stride(from: 560, to: 660, by: 1) {
            let i = (y * image.bytesPerRow) + x * 4
            colours.insert(UInt32(px[i]) << 16 | UInt32(px[i + 1]) << 8 | UInt32(px[i + 2]))
        } }
        XCTAssertGreaterThan(colours.count, 8, "the tag's words did not draw as letters")
        if let dir = ProcessInfo.processInfo.environment["FLAIR_VECTOR_SNAPSHOTS"] { try save(image, "\(dir)/item-unlock-end.png") }
    }

    func testAPictureOfTheHostsOwnIsDrawn() throws {
        // A 2 × 2 solid green PNG.
        let green = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGNQOGAARAwQCgAdjgRBbGh+QwAAAABJRU5ErkJggg=="
        let plain = try FlairVectorEngine.shared.play(FlairVectorEffect("item-unlock"))
        let own = try FlairVectorEngine.shared.play(FlairVectorEffect("item-unlock", values: ["picture": .text(green)]))
        let a = try XCTUnwrap(plain.image(at: plain.duration, width: 200, height: 200))
        let b = try XCTUnwrap(own.image(at: own.duration, width: 200, height: 200))
        let i = 100 * b.bytesPerRow + 100 * 4
        let (pa, pb) = (bytes(a), bytes(b))
        XCTAssertNotEqual(Array(pa[i ..< i + 3]), Array(pb[i ..< i + 3]))
        XCTAssertGreaterThan(pb[i + 1], pb[i], "the middle of the tile is not the picture's green")
        XCTAssertGreaterThan(pb[i + 1], pb[i + 2])
        // Before the lock opens, the picture is not there.
        let early = try XCTUnwrap(own.image(at: 0, width: 200, height: 200))
        XCTAssertEqual(bytes(early), bytes(try XCTUnwrap(plain.image(at: 0, width: 200, height: 200))))
        if let dir = ProcessInfo.processInfo.environment["FLAIR_VECTOR_SNAPSHOTS"] { try save(b, "\(dir)/item-unlock-picture.png") }
    }

    /// Every effect offered gives a frame the editor's vector reader can read, except those that
    /// need what its Swift port does not have yet (filters and luminance masks), which say so.
    func testEveryEffectDrawsOrSaysWhyNot() throws {
        var failures: [String] = []
        var waiting = 0
        for id in FlairVectorEngine.shared.effectIds {
            do {
                let playback = try FlairVectorEngine.shared.play(FlairVectorEffect(id))
                _ = try playback.scene(at: playback.duration / 2)
            } catch {
                if "\(error)".contains("not ported yet") { waiting += 1 } else { failures.append("\(id): \(error)") }
            }
        }
        XCTAssertEqual(failures, [])
        print("Vector effects waiting on the editor's Swift vector reader: \(waiting) of \(FlairVectorEngine.shared.effectIds.count)")
        XCTAssertLessThan(waiting, FlairVectorEngine.shared.effectIds.count / 2)
    }

    private func bytes(_ image: CGImage) -> [UInt8] {
        guard let data = image.dataProvider?.data else { return [] }
        return [UInt8](data as Data)
    }

    private func save(_ image: CGImage, _ path: String) throws {
        let dest = try XCTUnwrap(CGImageDestinationCreateWithURL(URL(fileURLWithPath: path) as CFURL, "public.png" as CFString, 1, nil))
        CGImageDestinationAddImage(dest, image, nil)
        XCTAssertTrue(CGImageDestinationFinalize(dest))
    }
}
