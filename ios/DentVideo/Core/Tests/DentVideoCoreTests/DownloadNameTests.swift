import Foundation
import XCTest
@testable import DentVideoCore

/// The names a video and its subtitles get on the phone: the web's download names
/// (web/src/lib/dentvid/download-name.ts), sent by the server as each item's `file`
/// ("sample-dental-2026-11-30-2-bleeding-gums"), so a clinic's Photos and Files never fill up with
/// "9d1e2f3a-….mp4" or "dentvideo (1).mp4".
final class DownloadNameTests: XCTestCase {
    func item(_ extra: String = "", kind: String = "generated") throws -> VideoItem {
        let json = #"{"id":"9D1E2F3A-77aa-4b1c","kind":"\#(kind)","status":"ready","approval":"approved","title":"How long does whitening last?","week_of":"2026-11-16""# + extra + "}"
        return try JSONDecoder().decode(VideoItem.self, from: Data(json.utf8))
    }

    func testTheServersNameIsUsedForTheVideoAndItsSubtitles() throws {
        let v = try item(#","file":"sample-dental-2026-11-16-2-how-long-does-whitening-last""#)
        XCTAssertEqual(v.file, "sample-dental-2026-11-16-2-how-long-does-whitening-last")
        XCTAssertEqual(v.videoFileName, "sample-dental-2026-11-16-2-how-long-does-whitening-last.mp4")
        XCTAssertEqual(v.subtitleFileName, "sample-dental-2026-11-16-2-how-long-does-whitening-last.srt")
        // A second-language version's name ends in its language (the server's, kept as it is).
        let es = try item(#","lang":"es","versionOf":"x","file":"sample-dental-2026-11-16-2-cuanto-dura-es""#, kind: "translation")
        XCTAssertEqual(es.videoFileName, "sample-dental-2026-11-16-2-cuanto-dura-es.mp4")
        // A Japanese clinic and title: the web's ASCII name stops at the number.
        XCTAssertEqual(try item(#","file":"dentvideo-2026-11-30-2""#).videoFileName, "dentvideo-2026-11-30-2.mp4")
    }

    func testOnlyAPlainNameBecomesAFileName() throws {
        for bad in ["../../Library/x", "a/b", "name.mp4", "Sample-Dental", "with space", "", "-leading", "trailing-", "two--hyphens",
                    "ünïcode", String(repeating: "a", count: 161)] {
            let v = try item(",\"file\":\"\(bad)\"")
            XCTAssertNil(v.file, bad)
            XCTAssertFalse(v.videoFileName.contains("/"), bad)
        }
        XCTAssertNil(try item(#","file":42"#).file, "a number is no name, and no failure either")
        XCTAssertEqual(try item(",\"file\":\"\(String(repeating: "a", count: 160))\"").file?.count, 160)
    }

    func testWithoutANameTheWebsOwnFallback() throws {
        // downloadBase({ title, lang, id }): "dentvideo", the title, the id's first 8 letters and digits.
        let v = try item()
        XCTAssertNil(v.file)
        XCTAssertEqual(v.videoFileName, "dentvideo-how-long-does-whitening-last-9d1e2f3a.mp4")
        XCTAssertEqual(v.subtitleFileName, "dentvideo-how-long-does-whitening-last.srt", "the subtitles' older name")
        let es = try item(#","lang":"es","versionOf":"x""#, kind: "translation")
        XCTAssertEqual(es.videoFileName, "dentvideo-how-long-does-whitening-last-9d1e2f3a-es.mp4")
        let ja = VideoItem(id: "ab-12", status: .ready, approval: .approved, title: "ホワイトニングはどのくらい持ちますか", weekOf: "2026-11-16")
        XCTAssertEqual(ja.videoFileName, "dentvideo-ab12.mp4")
    }

    func testTheNameSurvivesTheOfflineSnapshot() throws {
        let v = try item(#","file":"sample-dental-2026-11-16-2-how-long""#)
        let back = try JSONDecoder().decode(VideoItem.self, from: JSONEncoder().encode(v))
        XCTAssertEqual(back.file, "sample-dental-2026-11-16-2-how-long")
        XCTAssertNil(VideoItem(id: "a", status: .ready, approval: .approved, title: "A", weekOf: "2026-11-16", file: "x/y").file)
    }

    func testThePlainSlugFoldsLettersAsTheWebDoes() {
        XCTAssertEqual(RequestRules.asciiSlug("Diş taşı temizliği", max: 40), "dis-tasi-temizligi")
        XCTAssertEqual(RequestRules.asciiSlug("Łódź: Zähne, Æsthetik & Smørrebrød", max: 60), "lodz-zahne-aesthetik-smorrebrod")
        XCTAssertEqual(RequestRules.asciiSlug("Q&A ホワイトニングはどのくらい", max: 40), "", "mostly another script: no guess")
        XCTAssertEqual(RequestRules.asciiSlug("كم يدوم تبييض الأسنان؟", max: 40), "")
        XCTAssertEqual(RequestRules.asciiSlug("  --  ", max: 40), "")
    }
}
