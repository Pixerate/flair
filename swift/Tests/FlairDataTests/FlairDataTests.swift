import FlairEditorFixtures
import FlairEffectData
import FlairEffects
import FlairVectorData
import Foundation
import JavaScriptCore
import XCTest

/// The data other Swift packages build Flair adapters on is in the package and loads.
final class FlairDataTests: XCTestCase {
    private func object(_ url: URL?) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: XCTUnwrap(url))) as? [String: Any])
    }

    func testDescriptionsCoverTheCatalog() throws {
        let effects = try XCTUnwrap(object(FlairEffectDescriptions.url)["effects"] as? [[String: Any]])
        let ids = Set(effects.compactMap { ($0["description"] as? [String: Any])?["id"] as? String })
        XCTAssertEqual(ids.count, effects.count)
        XCTAssertTrue(ids.contains("aurora"))
        XCTAssertGreaterThan(ids.count, 400)
    }

    func testTheVectorScriptRuns() throws {
        let context = try XCTUnwrap(JSContext())
        // JavaScriptCore has no `btoa`, which the catalog uses for its built-in pictures.
        let btoa: @convention(block) (String) -> String = { Data($0.utf8).base64EncodedString() }
        context.setObject(btoa, forKeyedSubscript: "btoa" as NSString)
        try context.evaluateScript(String(contentsOf: XCTUnwrap(FlairVectorScript.url), encoding: .utf8))
        XCTAssertNil(context.exception)
        XCTAssertTrue(try XCTUnwrap(context.objectForKeyedSubscript("FlairVector")).isObject)
    }

    func testDocumentsLoad() throws {
        XCTAssertNotNil(try object(FlairEditorDocuments.aurora)["flair"])
        XCTAssertNotNil(try object(FlairEditorDocuments.auroraEditedMetal)["provider"])
    }
}
