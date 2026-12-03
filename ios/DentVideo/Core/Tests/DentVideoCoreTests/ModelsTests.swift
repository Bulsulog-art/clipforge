import XCTest
@testable import DentVideoCore

final class ModelsTests: XCTestCase {
    func testDecodesMe() throws {
        let me = try JSONDecoder().decode(Me.self, from: fixture("me"))
        XCTAssertEqual(me.clinic?.profile.name, "Praxis Sonne")
        XCTAssertEqual(me.clinic?.profile.narratorVoice, "male")
        XCTAssertEqual(me.plan?.state, .active)
        XCTAssertEqual(me.plan?.recordings, true)
        XCTAssertEqual(AccessState.of(me), .active(recordings: true))
    }

    func testDecodesItemsAndToleratesUnknownValues() throws {
        let r = try JSONDecoder().decode(ItemsResponse.self, from: fixture("items"))
        XCTAssertEqual(r.items.count, 5)
        let a1 = r.items[0]
        XCTAssertEqual(a1.weekOf, "2026-11-16")
        XCTAssertEqual(a1.slot, Slot(date: "2026-11-17", time: "12:30"))
        XCTAssertFalse(a1.isPosted)
        XCTAssertEqual(a1.videoUrl?.host, "liman.example")
        // An unknown reason code reads as the generic sentence, never a crash.
        XCTAssertEqual(r.items[1].reasons, [.pause, .generic])
        XCTAssertEqual(r.items[1].shootCard?.points, ["Eins", "Zwei"])
        XCTAssertTrue(r.items[3].isPosted)
        // An unknown status is "being made"; a broken URL is dropped, not fatal.
        XCTAssertEqual(r.items[4].status, .unknown)
        XCTAssertEqual(WeekBoard.state(of: r.items[4]), .making)
        XCTAssertNil(r.items[4].videoUrl)
        XCTAssertEqual(r.items[4].kind, .recording)
    }

    func testAccessStates() throws {
        var me = try JSONDecoder().decode(Me.self, from: fixture("me"))
        me.plan?.recordings = false
        XCTAssertEqual(AccessState.of(me), .active(recordings: false))
        me.plan?.canMake = false
        me.plan?.state = .trial
        XCTAssertEqual(AccessState.of(me), .noPlan)
        me.plan?.adminPaused = true
        XCTAssertEqual(AccessState.of(me), .paused)
        me.clinic = nil
        me.plan = nil
        XCTAssertEqual(AccessState.of(me), .noClinic)
    }

    func testProfileCleanedForTheServer() {
        let p = ClinicProfile(name: "  Clinic ", city: " ", country: "DE", language: "de", services: ["Implants", "  "], handle: "@clinic", bookingUrl: "", closingLine: "  ")
        let c = p.cleaned()
        XCTAssertEqual(c.name, "Clinic")
        XCTAssertNil(c.city)
        XCTAssertEqual(c.handle, "clinic")
        XCTAssertNil(c.bookingUrl)
        XCTAssertNil(c.closingLine)
        XCTAssertEqual(c.services, ["Implants"])
        // Empty optionals are absent in the JSON, not "".
        let json = String(data: try! JSONEncoder().encode(c), encoding: .utf8)!
        XCTAssertFalse(json.contains("\"city\""))
    }

    func testTokensExpiry() {
        let t = tokens(expiresAt: 1_000)
        XCTAssertTrue(t.expiresSoon(now: Date(timeIntervalSince1970: 950)))
        XCTAssertFalse(t.expiresSoon(now: Date(timeIntervalSince1970: 900)))
    }

    // MARK: Practice: second-language versions and the second language (web 0031, entitlements.ts)

    private func item(_ json: [String: Any]) throws -> VideoItem {
        var o: [String: Any] = ["id": "v1", "status": "ready", "approval": "pending", "title": "¿Cuánto dura el blanqueamiento?", "week_of": "2026-11-16", "reasons": []]
        for (k, v) in json { o[k] = v }
        return try JSONDecoder().decode(VideoItem.self, from: JSONSerialization.data(withJSONObject: o))
    }

    func testASecondLanguageVersionDecodesWithItsLanguageAndOriginal() throws {
        let v = try item(["kind": "translation", "lang": "es", "versionOf": "d1"])
        XCTAssertEqual(v.kind, .translation)
        XCTAssertEqual(v.versionLanguage, "es")
        XCTAssertEqual(v.versionOf, "d1")
        // A version is a video like any other: its own state, approval and post kit.
        XCTAssertEqual(WeekBoard.state(of: v), .review)
        // Kept through the offline snapshot (encode, decode).
        let again = try JSONDecoder().decode(VideoItem.self, from: JSONEncoder().encode(v))
        XCTAssertEqual(again, v)
    }

    func testOnlyAVersionNamesALanguageAndOnlyATwoLetterCode() throws {
        // A week video or a recording never carries a version label, whatever the server sends.
        XCTAssertNil(try item(["kind": "generated", "lang": "es", "versionOf": "d1"]).versionLanguage)
        XCTAssertNil(try item(["kind": "generated", "lang": "es", "versionOf": "d1"]).versionOf)
        XCTAssertNil(try item(["kind": "recording", "lang": "es"]).versionLanguage)
        let bads: [Any] = ["ES", "spa", "e", "", "<b>", 3, NSNull()]
        for bad in bads {
            XCTAssertNil(try item(["kind": "translation", "lang": bad]).versionLanguage, "\(bad)")
        }
        // A version from a server that does not say its language is still listed, without a label.
        let bare = try item(["kind": "translation"])
        XCTAssertEqual(bare.kind, .translation)
        XCTAssertNil(bare.versionLanguage)
        XCTAssertNil(bare.versionOf)
        // A kind this build does not know yet is still a video, never a decoding failure.
        XCTAssertEqual(try item(["kind": "remix"]).kind, .unknown)
        // The memberwise init applies the same rule.
        XCTAssertNil(VideoItem(id: "x", kind: .generated, status: .ready, approval: .pending, title: "t", weekOf: "2026-11-16", lang: "es").versionLanguage)
        XCTAssertNil(VideoItem(id: "x", kind: .translation, status: .ready, approval: .pending, title: "t", weekOf: "2026-11-16", lang: "ESP").versionLanguage)
    }

    func testSecondLanguageChoicesMirrorTheServer() {
        XCTAssertEqual(ClinicProfile.nativeVoiceLanguages, ["en", "tr", "de", "es", "fr", "ja", "ar", "pl"])
        // Never the videos' own language; Italian and Portuguese (no native voice) never offered.
        XCTAssertEqual(ClinicProfile.secondLanguageChoices(for: "de"), ["en", "tr", "es", "fr", "ja", "ar", "pl"])
        XCTAssertEqual(ClinicProfile.secondLanguageChoices(for: "it"), ClinicProfile.nativeVoiceLanguages)
        XCTAssertFalse(ClinicProfile.allowsSecondLanguage("de", primary: "de"))
        XCTAssertFalse(ClinicProfile.allowsSecondLanguage("it", primary: "de"))
        XCTAssertFalse(ClinicProfile.allowsSecondLanguage(nil, primary: "de"))
        XCTAssertTrue(ClinicProfile.allowsSecondLanguage("es", primary: "de"))
    }

    func testSecondLanguageIsReadAndDroppedWhenItBecomesTheVideoLanguage() throws {
        let json = #"{"name":"Praxis","country":"DE","language":"de","services":["Implantate"],"secondLanguage":"es","narratorVoiceId":"rKiu7lQ4c5P3az3745s3"}"#
        var p = try JSONDecoder().decode(ClinicProfile.self, from: Data(json.utf8))
        XCTAssertEqual(p.secondLanguage, "es")
        XCTAssertEqual(p.cleaned().secondLanguage, "es")
        // Switching the videos to Spanish drops Spanish as the second language (the server does the same).
        p.language = "es"
        XCTAssertNil(p.cleaned().secondLanguage)
    }

    func testPracticeIncludesTheSecondLanguage() {
        func plan(_ tier: String?) -> PlanInfo { PlanInfo(state: .active, tier: tier, canMake: true, adminPaused: false, recordings: tier != "starter", renewsAt: nil) }
        XCTAssertTrue(plan("practice").includesSecondLanguage)
        XCTAssertFalse(plan("starter").includesSecondLanguage)
        XCTAssertFalse(plan("group").includesSecondLanguage)
        XCTAssertFalse(plan(nil).includesSecondLanguage)
    }

    func testVoiceSamplesExistForTheEightNativeLanguagesOnly() {
        XCTAssertEqual(Set(NarratorVoices.sampleText.keys), Set(ClinicProfile.nativeVoiceLanguages))
        XCTAssertEqual(NarratorVoices.samplePath(language: "es", narrator: "male", country: "ES"), "/dentvideo/voices/es-male.mp3")
        XCTAssertEqual(NarratorVoices.samplePath(language: "ja", narrator: "female", country: "JP"), "/dentvideo/voices/ja-female.mp3")
        XCTAssertNil(NarratorVoices.samplePath(language: "it", narrator: "female", country: "IT"))
        XCTAssertNil(NarratorVoices.samplePath(language: "pt", narrator: "male", country: "BR"))
        XCTAssertNil(NarratorVoices.samplePath(language: "en", narrator: "robot", country: "US"))
        XCTAssertNil(NarratorVoices.samplePath(language: "../etc", narrator: "male", country: "US"))
    }

    /// A Spanish clinic in the Americas is narrated by the Latin American voices, so it hears their
    /// samples (web voiceSampleUrl); Spain and every other country hears the Castilian ones.
    func testASpanishClinicInTheAmericasHearsTheLatinAmericanVoices() {
        XCTAssertEqual(NarratorVoices.samplePath(language: "es", narrator: "female", country: "MX"), "/dentvideo/voices/es-americas-female.mp3")
        XCTAssertEqual(NarratorVoices.samplePath(language: "es", narrator: "male", country: "US"), "/dentvideo/voices/es-americas-male.mp3")
        XCTAssertEqual(NarratorVoices.samplePath(language: "es", narrator: "male", country: " ar "), "/dentvideo/voices/es-americas-male.mp3")
        XCTAssertEqual(NarratorVoices.samplePath(language: "es", narrator: "female", country: "ES"), "/dentvideo/voices/es-female.mp3")
        XCTAssertEqual(NarratorVoices.samplePath(language: "es", narrator: "female", country: "DE"), "/dentvideo/voices/es-female.mp3")
        XCTAssertEqual(NarratorVoices.samplePath(language: "es", narrator: "female", country: nil), "/dentvideo/voices/es-female.mp3")
        // Only Spanish changes: an English clinic in Mexico hears the English voices.
        XCTAssertEqual(NarratorVoices.samplePath(language: "en", narrator: "female", country: "MX"), "/dentvideo/voices/en-female.mp3")
        XCTAssertTrue(NarratorVoices.isAmericasSpanish(language: "ES", country: "pr"))
        XCTAssertFalse(NarratorVoices.isAmericasSpanish(language: "pt", country: "BR"))
        XCTAssertEqual(NarratorVoices.americasSpanish.count, 21)
    }
}
