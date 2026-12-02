import Foundation
import XCTest
@testable import DentVideoCore

/// The app says what the web says. Read from the web's own source in this repository, so a change on
/// one side without the other fails here: the plans' copy on the paywall (web content/dentvideo-app.ts,
/// the same file the website's plan cards use), the "Spanish version" label
/// (content/dentvideo-practice.ts), the voice cards and their samples (content/dentvideo-voice.ts,
/// lib/dentvid/voices.ts), and which plan has a second language (lib/dentvid/entitlements.ts).
final class WebParityTests: XCTestCase {
    static let repo: URL = {
        var u = URL(fileURLWithPath: #filePath)
        for _ in 0..<6 { u = u.deletingLastPathComponent() } // …/ios/DentVideo/Core/Tests/DentVideoCoreTests/this.swift
        return u
    }()

    func web(_ path: String) throws -> String {
        try String(contentsOf: Self.repo.appendingPathComponent("web/src").appendingPathComponent(path), encoding: .utf8)
    }

    /// Localizable.xcstrings as key → language → value.
    func strings() throws -> [String: [String: String]] {
        let url = LocalizationTests.appDir.appendingPathComponent("Resources/Localizable.xcstrings")
        let root = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
        let entries = try XCTUnwrap(root["strings"] as? [String: [String: Any]])
        var out: [String: [String: String]] = [:]
        for (k, e) in entries {
            var m: [String: String] = [:]
            for (l, v) in e["localizations"] as? [String: [String: Any]] ?? [:] {
                m[l] = (v["stringUnit"] as? [String: Any])?["value"] as? String
            }
            out[k] = m
        }
        return out
    }

    func testTheWebSourceIsWhereThisTestLooks() throws {
        XCTAssertTrue(try web("content/dentvideo-app.ts").contains("tiers: {"), "web/src not found from \(Self.repo.path)")
    }

    func testThePaywallsPlanCopyIsTheWebsPlanCopy() throws {
        let app = try web("content/dentvideo-app.ts")
        let cat = try strings()
        for tier in ["starter", "practice"] {
            for part in ["blurb", "f1", "f2", "f3"] {
                let key = "paywall.\(tier).\(part)"
                for l in LocalizationTests.languages {
                    let v = try XCTUnwrap(cat[key]?[l], "\(key) \(l)")
                    XCTAssertTrue(app.contains("\"\(v)\""), "\(key) \(l) is not the web's plan copy: \(v)")
                }
            }
        }
        // Practice: seven a week and a second language; Starter: five (owner decision 2026-12-02).
        XCTAssertTrue(cat["paywall.practice.f1"]?["en"]?.contains("seven videos every Monday") == true)
        XCTAssertTrue(cat["paywall.practice.f2"]?["en"]?.contains("second language") == true)
        XCTAssertTrue(cat["paywall.starter.f1"]?["en"]?.hasPrefix("Five") == true)
        XCTAssertTrue(cat["paywall.lead"]?["en"]?.contains("seven on Practice") == true)
    }

    func testTheVersionLabelAndThePlanCardPickerAreTheWebs() throws {
        let practice = try web("content/dentvideo-practice.ts")
        let cat = try strings()
        for l in LocalizationTests.languages {
            let v = try XCTUnwrap(cat["version.label"]?[l])
            let template = v.replacingOccurrences(of: "%@", with: "{language}")
            XCTAssertTrue(practice.contains("version: \"\(template)\""), "\(l): \(template)")
            // The second-language picker on the Practice plan card (web plan-panel.tsx).
            let card = try XCTUnwrap(cat["paywall.secondLanguage"]?[l])
            let later = try XCTUnwrap(cat["paywall.secondLanguage.later"]?[l])
            XCTAssertTrue(practice.contains("planCard: \"\(card)\""), "\(l) planCard: \(card)")
            XCTAssertTrue(practice.contains("planCardNone: \"\(later)\""), "\(l) planCardNone: \(later)")
        }
    }

    func testTheVoiceCardsAndSamplesAreTheWebs() throws {
        let voiceText = try web("content/dentvideo-voice.ts")
        let voices = try web("lib/dentvid/voices.ts")
        let cat = try strings()
        let fields = ["voice.female": "femaleCard", "voice.male": "maleCard", "voice.stop": "stop", "voice.chosen": "chosen", "voice.noSample": "noSample", "voice.listen": "listen"]
        for (key, field) in fields {
            for l in LocalizationTests.languages {
                // Arabic: the app speaks to one person ("استمع"), the web to the clinic ("استمعوا").
                if key == "voice.listen" && l == "ar" { continue }
                let v = try XCTUnwrap(cat[key]?[l])
                XCTAssertTrue(voiceText.contains("\(field): \"\(v)\""), "\(key) \(l): \(v)")
            }
        }
        // The same sample sentences, for the same eight languages, in the web's order.
        for (lang, text) in NarratorVoices.sampleText {
            XCTAssertTrue(voices.contains("\(lang): \"\(text)\""), "sample \(lang)")
        }
        let block = try XCTUnwrap(voices.range(of: "VOICE_SAMPLE_TEXT").map { String(voices[$0.upperBound...]) })
        let body = String(block[..<(block.range(of: "};")?.lowerBound ?? block.endIndex)])
        let re = try NSRegularExpression(pattern: #"(?m)^\s+([a-z]{2}): ""#)
        let order = re.matches(in: body, range: NSRange(body.startIndex..., in: body)).map { String(body[Range($0.range(at: 1), in: body)!]) }
        XCTAssertEqual(order, ClinicProfile.nativeVoiceLanguages)
        XCTAssertTrue(voices.contains("return `/dentvideo/voices/${language}-${narrator}.mp3`"), "the samples' path")
    }

    func testOnlyPracticeHasTheSecondLanguage() throws {
        let entitlements = try web("lib/dentvid/entitlements.ts")
        XCTAssertTrue(entitlements.contains("export function secondLanguageIncluded(tier: string | null | undefined): boolean {\n  return tier === \"practice\";"))
        XCTAssertTrue(entitlements.contains("export const SECOND_LANGUAGES: readonly string[] = SAMPLE_LANGUAGES;"))
        XCTAssertTrue(entitlements.contains("return !!second && SECOND_LANGUAGES.includes(second) && second !== (primary ?? \"\");"))
    }
}
