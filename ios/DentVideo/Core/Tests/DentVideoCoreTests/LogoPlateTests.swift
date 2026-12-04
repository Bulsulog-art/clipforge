import Foundation
import XCTest
@testable import DentVideoCore

/// The logo's chip in the app's preview, from the decision the web's cleaning writes into the PNG
/// (worker/src/remotion/logo-marker.ts) and the web's logo-chip.ts rules. The marked fixtures were
/// written by the web's own withLogoDecision (ios/DentVideo/scripts/logo-marker-fixtures.mjs), so
/// the byte layout here is the web's, not this test's idea of it.
final class LogoPlateTests: XCTestCase {
    func png(_ name: String) throws -> Data {
        let url = try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: "png", subdirectory: "Fixtures"))
        return try Data(contentsOf: url)
    }

    /// A tEXt chunk with a correct checksum (or a wrong one).
    func chunk(_ text: String, crc ok: Bool = true) -> [UInt8] {
        let body = Array(text.utf8)
        let typed = Array("tEXt".utf8) + body
        let crc = ok ? LogoPlate.crc32(typed) : 0
        func be(_ v: UInt32) -> [UInt8] { [UInt8(v >> 24 & 0xFF), UInt8(v >> 16 & 0xFF), UInt8(v >> 8 & 0xFF), UInt8(v & 0xFF)] }
        return be(UInt32(body.count)) + typed + be(crc)
    }

    /// The unmarked fixture with a chunk right after IHDR (byte 33), or after its first IDAT.
    func with(_ c: [UInt8], afterIDAT: Bool = false) throws -> Data {
        let b = [UInt8](try png("logo-unmarked"))
        var at = 33
        if afterIDAT {
            var i = 8
            while i + 8 <= b.count {
                let len = Int(b[i]) << 24 | Int(b[i + 1]) << 16 | Int(b[i + 2]) << 8 | Int(b[i + 3])
                let type = String(decoding: b[(i + 4)..<(i + 8)], as: UTF8.self)
                i += 12 + len
                if type == "IDAT" { break }
            }
            at = i
        }
        return Data(Array(b[0..<at]) + c + Array(b[at...]))
    }

    func marker(_ json: String) -> String { "dentvideo-logo\u{0}\(json)" }

    // MARK: Reading the web's marker

    func testReadsTheDecisionTheWebWrote() throws {
        XCTAssertEqual(LogoPlate.decision(inPNG: try png("logo-marked-plate")), LogoPlate.Decision(cleaned: true, treatment: .dark, plate: "#C62828"))
        XCTAssertEqual(LogoPlate.decision(inPNG: try png("logo-marked-none")), LogoPlate.Decision(cleaned: false, treatment: .none))
        XCTAssertNil(LogoPlate.decision(inPNG: try png("logo-unmarked")), "a logo picked in the app carries no decision")
    }

    func testAChunkWhoseChecksumFailsIsNotADecision() throws {
        var b = [UInt8](try png("logo-marked-plate"))
        // "#C62828" → "#C62829": a decision the web could write, refused only by the checksum.
        let i = try XCTUnwrap(b.indices.first { b[$0...].starts(with: Array("C62828".utf8)) })
        b[i + 5] = UInt8(ascii: "9")
        XCTAssertNil(LogoPlate.decision(inPNG: Data(b)))
        XCTAssertNil(LogoPlate.decision(inPNG: try with(chunk(marker(#"{"v":1,"mode":"cleaned","treatment":"dark"}"#), crc: false))))
    }

    func testOnlyChunksBeforeTheImageDataAreRead() throws {
        let good = chunk(marker(#"{"v":1,"mode":"cleaned","treatment":"dark"}"#))
        XCTAssertEqual(LogoPlate.decision(inPNG: try with(good))?.treatment, .dark)
        XCTAssertNil(LogoPlate.decision(inPNG: try with(good, afterIDAT: true)))
    }

    func testValuesTheWebWouldNotWriteAreRefused() throws {
        for json in [
            #"{"v":2,"mode":"cleaned","treatment":"dark"}"#,
            #"{"v":"1","mode":"cleaned","treatment":"dark"}"#,
            #"{"v":1,"mode":"raw","treatment":"dark"}"#,
            #"{"v":1,"mode":"cleaned","treatment":"grey"}"#,
            #"{"v":1,"mode":"cleaned"}"#,
            #"{"v":1,"mode":"cleaned","treatment":"light","plate":"red"}"#,
            ##"{"v":1,"mode":"cleaned","treatment":"light","plate":"#12345"}"##,
            #"{"v":1,"mode":"cleaned","treatment":"light","plate":null}"#,
            #"{"v":1,"mode":"cleaned","treatment":"light""#,
        ] {
            XCTAssertNil(LogoPlate.decision(inPNG: try with(chunk(marker(json)))), json)
        }
        // Another tEXt chunk is not ours; keys the web does not know are left out.
        XCTAssertNil(LogoPlate.decision(inPNG: try with(chunk("Software\u{0}DentVideo"))))
        XCTAssertEqual(
            LogoPlate.decision(inPNG: try with(chunk(marker(##"{"v":1,"mode":"original","treatment":"light","plate":"#a1b2c3","note":"x"}"##)))),
            LogoPlate.Decision(cleaned: false, treatment: .light, plate: "#A1B2C3"))
    }

    func testNotAPNGOrCutShortIsNoDecision() throws {
        XCTAssertNil(LogoPlate.decision(inPNG: Data()))
        XCTAssertNil(LogoPlate.decision(inPNG: Data("GIF89a not a png at all, but long enough to read".utf8)))
        let b = [UInt8](try png("logo-marked-plate"))
        XCTAssertNil(LogoPlate.decision(inPNG: Data(b[0..<50])), "a chunk that runs past the end")
        // A length field claiming more than the web reads (4 KB) stops the reading.
        var long = b
        long[33] = 0; long[34] = 0; long[35] = 0x10; long[36] = 0x01
        XCTAssertNil(LogoPlate.decision(inPNG: Data(long)))
    }

    func testTheChecksumIsPNGs() {
        XCTAssertEqual(LogoPlate.crc32(Array("123456789".utf8)), 0xCBF4_3926)
        XCTAssertEqual(LogoPlate.crc32(Array("IEND".utf8)), 0xAE42_6082)
    }

    // MARK: The chip (web lib/dentvid/logo-chip.ts logoChipBackground)

    func testTheChipFollowsTheWebsRules() {
        typealias D = LogoPlate.Decision
        XCTAssertEqual(LogoPlate.fill(D(cleaned: true, treatment: .dark, plate: "#C62828")), .color("#C62828"), "the logo's own plate first")
        XCTAssertEqual(LogoPlate.fill(D(cleaned: true, treatment: .light, plate: "#c62828")), .color("#C62828"))
        XCTAssertEqual(LogoPlate.fill(D(cleaned: true, treatment: .dark)), .color("#0F172A"), "then the dark chip")
        XCTAssertEqual(LogoPlate.fill(D(cleaned: true, treatment: .light)), .color("#FFFFFF"))
        XCTAssertEqual(LogoPlate.fill(D(cleaned: false, treatment: .none)), .clear, "its own background: no chip")
        XCTAssertEqual(LogoPlate.fill(nil), .color("#FFFFFF"), "no decision known: white, as before")
        XCTAssertEqual(LogoPlate.fill(D(cleaned: true, treatment: .dark, plate: "red")), .color("#0F172A"))
    }
}
