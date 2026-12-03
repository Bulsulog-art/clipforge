import Foundation
import XCTest
@testable import DentVideoCore

/// The app says what the web says. Read from the web's own source in this repository, so a change on
/// one side without the other fails here: the plans' copy on the paywall (web content/dentvideo-app.ts,
/// the same file the website's plan cards use), the "Spanish version" label
/// (content/dentvideo-practice.ts), the voice cards and their samples (content/dentvideo-voice.ts,
/// lib/dentvid/voices.ts), which plan has a second language (lib/dentvid/entitlements.ts), the
/// logo's chip and the marker it is read from (lib/dentvid/logo-chip.ts, remotion/logo-marker.ts),
/// and the download names (lib/dentvid/download-name.ts).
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
        // The samples' path: a Spanish clinic in the Americas hears the Latin American voices
        // (KM-87), with the same transcript; the same countries, read the same way.
        XCTAssertTrue(voices.contains(#"return `/dentvideo/voices/${americasSpanish(language, country) ? "es-americas" : language}-${narrator}.mp3`;"#), "the samples' path")
        XCTAssertTrue(voices.contains(#"return (language ?? "").toLowerCase().slice(0, 2) === "es" && AMERICAS_SPANISH.has((country ?? "").trim().toUpperCase());"#), "americasSpanish")
        XCTAssertTrue(voices.contains("VOICE_SAMPLE_TEXT_ES_AMERICAS: string = VOICE_SAMPLE_TEXT.es!;"), "the Latin American samples say the same sentence")
        let setStart = try XCTUnwrap(voices.range(of: "AMERICAS_SPANISH: ReadonlySet<string> = new Set(["))
        let setBody = String(voices[setStart.upperBound...].prefix { $0 != "]" })
        let codes = try NSRegularExpression(pattern: #""([A-Z]{2})""#)
            .matches(in: setBody, range: NSRange(setBody.startIndex..., in: setBody))
            .map { String(setBody[Range($0.range(at: 1), in: setBody)!]) }
        XCTAssertEqual(codes.count, NarratorVoices.americasSpanish.count, "\(codes)")
        XCTAssertEqual(Set(codes), NarratorVoices.americasSpanish)
        // Every sample the app can ask for is a file the site serves.
        let served = Self.repo.appendingPathComponent("web/public")
        for lang in ClinicProfile.nativeVoiceLanguages {
            for narrator in ClinicProfile.narratorVoices {
                for country in ["ES", "MX"] {
                    let path = try XCTUnwrap(NarratorVoices.samplePath(language: lang, narrator: narrator, country: country))
                    XCTAssertTrue(FileManager.default.fileExists(atPath: served.appendingPathComponent(String(path.dropFirst())).path), path)
                }
            }
        }
    }

    /// The logo's chip in the app's preview is the web's (lib/dentvid/logo-chip.ts): the same dark
    /// chip and the same order of rules, from the decision the web's cleaning writes into the PNG
    /// (remotion/logo-marker.ts: the same keyword, limits and values as LogoPlate reads).
    func testTheLogoChipAndItsMarkerAreTheWebs() throws {
        let chip = try web("lib/dentvid/logo-chip.ts")
        XCTAssertTrue(chip.contains("export const APP_DARK_CHIP = \"\(LogoPlate.darkChip)\";"), "the dark chip")
        let rules = [
            "if (!decision?.treatment) return \"\(LogoPlate.white)\";",
            "if (decision.plate && /^#[0-9A-Fa-f]{6}$/.test(decision.plate)) return decision.plate;",
            "if (decision.treatment === \"dark\") return APP_DARK_CHIP;",
            "return decision.treatment === \"none\" ? \"transparent\" : \"\(LogoPlate.white)\";",
        ]
        var at = chip.startIndex
        for rule in rules {
            let r = try XCTUnwrap(chip.range(of: rule, range: at..<chip.endIndex), "logo-chip.ts no longer has, in this order: \(rule)")
            at = r.upperBound
        }
        let marker = try web("remotion/logo-marker.ts")
        XCTAssertTrue(marker.contains("export const LOGO_MARKER_KEYWORD = \"\(LogoPlate.markerKeyword)\";"))
        XCTAssertTrue(marker.contains("if (type === \"IDAT\" || type === \"IEND\" || len > 4096 || i + 12 + len > b.length) return null;"), "read before the image data, 4 KB at most")
        XCTAssertTrue(marker.contains("o.v === 1 &&"))
        XCTAssertTrue(marker.contains("(o.mode === \"cleaned\" || o.mode === \"original\") &&"))
        XCTAssertTrue(marker.contains("(o.treatment === \"light\" || o.treatment === \"dark\" || o.treatment === \"none\") &&"))
        XCTAssertTrue(marker.contains("(o.plate === undefined || (typeof o.plate === \"string\" && /^#[0-9A-Fa-f]{6}$/.test(o.plate)))"))
        // Right after IHDR, where the fixtures (written by withLogoDecision) have it.
        XCTAssertTrue(marker.contains("const at = 8 + 12 + u32(clean, 8);"))
    }

    /// A video and its subtitles are saved under the web's download names: the server's `file`
    /// for every item of the mobile list (the same loader as the web's library), "<file>.mp4" as the
    /// web's share kit, "<file>.srt" as its subtitle download, and the web's fallback without one.
    func testDownloadNamesAreTheWebs() throws {
        XCTAssertTrue(try web("lib/dentvid/mobile.ts").contains("await loadItems(db, userId, { clinicName:"), "the mobile list carries the names")
        XCTAssertTrue(try web("lib/dentvid/items.ts").contains("file: downloadBase({ clinic: opts.clinicName, place: places.get(r.id), title: r.title,"))
        XCTAssertTrue(try web("components/dentvid/share-kit.tsx").contains("const name = `${args.file || downloadBase({ title: args.title, lang: args.lang, id: args.id })}.mp4`;"))
        XCTAssertTrue(try web("lib/dentvid/subtitles.ts").contains("return { ascii: `${downloadBase(parts)}.${format}`,"))
        let names = try web("lib/dentvid/download-name.ts")
        // The fallback VideoItem.fallbackBase follows: "dentvideo", title (40), the id's first 8, language.
        XCTAssertTrue(names.contains("const clinic = slug(p.clinic, clinicMax) || \"dentvideo\";"))
        XCTAssertTrue(names.contains("const id = !p.place && p.id ? p.id.replace(/[^0-9a-z]/gi, \"\").slice(0, 8).toLowerCase() : \"\";"))
        XCTAssertTrue(names.contains("return [clinic, where, title, id, lang].filter(Boolean).join(\"-\");"))
        XCTAssertTrue(names.contains("return parts(p, (t, max) => asciiSlug(t, { max, lang: p.language }), 32, 40);"))
        // The names the app accepts are the ones asciiSlug and the date and number make.
        XCTAssertTrue(names.contains(".replace(/[^a-z0-9]+/g, \"-\")"))
        // Its Latin letters are the app's.
        for (letter, plain) in RequestRules.latinLetters {
            XCTAssertTrue(names.contains("\(letter): \"\(plain)\""), "LATIN \(letter)")
        }
    }

    func testOnlyPracticeHasTheSecondLanguage() throws {
        let entitlements = try web("lib/dentvid/entitlements.ts")
        XCTAssertTrue(entitlements.contains("export function secondLanguageIncluded(tier: string | null | undefined): boolean {\n  return tier === \"practice\";"))
        XCTAssertTrue(entitlements.contains("export const SECOND_LANGUAGES: readonly string[] = SAMPLE_LANGUAGES;"))
        XCTAssertTrue(entitlements.contains("return !!second && SECOND_LANGUAGES.includes(second) && second !== (primary ?? \"\");"))
    }
}
