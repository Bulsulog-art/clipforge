import XCTest
import UIKit
import ImageIO
import DentVideoCore
@testable import DentVideo

/// The logo the app sends and shows, and the names its files get on the phone.
@MainActor
final class LogoAndFileTests: XCTestCase {
    // MARK: The logo sent to the server

    /// A Display P3 PNG, as a wide-colour iPhone saves a screenshot or an edited image: the colour
    /// given in sRGB, stored in P3 (its bytes differ: sRGB #0F5C5C is about (42, 91, 91) in P3).
    private func p3PNG(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, side: Int = 64) throws -> Data {
        let p3 = try XCTUnwrap(CGColorSpace(name: CGColorSpace.displayP3))
        let srgb = try XCTUnwrap(CGColorSpace(name: CGColorSpace.sRGB))
        let ctx = try XCTUnwrap(CGContext(data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: 0, space: p3,
                                          bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
        ctx.setFillColor(try XCTUnwrap(CGColor(colorSpace: srgb, components: [r, g, b, 1])))
        ctx.fill(CGRect(x: 0, y: 0, width: side, height: side))
        let image = try XCTUnwrap(ctx.makeImage())
        let data = NSMutableData()
        let dest = try XCTUnwrap(CGImageDestinationCreateWithData(data as CFMutableData, "public.png" as CFString, 1, nil))
        CGImageDestinationAddImage(dest, image, nil)
        XCTAssertTrue(CGImageDestinationFinalize(dest))
        return data as Data
    }

    /// The first pixel's stored values, read in the image's own colour space (no conversion).
    private func storedRGB(_ png: Data) throws -> (space: CGColorSpace, rgb: [Int]) {
        let source = try XCTUnwrap(CGImageSourceCreateWithData(png as CFData, nil))
        let image = try XCTUnwrap(CGImageSourceCreateImageAtIndex(source, 0, nil))
        let space = try XCTUnwrap(image.colorSpace)
        var px = [UInt8](repeating: 0, count: 4)
        let drawn: Bool = px.withUnsafeMutableBytes { buf in
            guard let ctx = CGContext(data: buf.baseAddress, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: space,
                                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
            ctx.draw(image, in: CGRect(x: 0, y: 0, width: 1, height: 1))
            return true
        }
        XCTAssertTrue(drawn, "an 8-bit context in the PNG's own colour space")
        return (space, px.prefix(3).map(Int.init))
    }

    func testAWideColourLogoIsSentAsSRGB() throws {
        let prepared = try XCTUnwrap(PreparedLogo(try p3PNG(15 / 255, 92 / 255, 92 / 255)))
        XCTAssertEqual(prepared.contentType, "image/png")
        let (space, rgb) = try storedRGB(prepared.data)
        XCTAssertFalse(space.isWideGamutRGB, "sRGB, not Display P3 or extended range: \(String(describing: space.name))")
        // The bytes are the sRGB colour itself, so the web's canvas, the worker and ffmpeg, which
        // read them as sRGB, draw the clinic's teal and not a shifted one.
        XCTAssertEqual(Double(rgb[0]), 15, accuracy: 3)
        XCTAssertEqual(Double(rgb[1]), 92, accuracy: 3)
        XCTAssertEqual(Double(rgb[2]), 92, accuracy: 3)
        // The colour offered from the logo is the same teal.
        let offered = try XCTUnwrap(PreviewLook.parse(PreparedLogo.suggestedColor(prepared.image)))
        XCTAssertEqual(offered.r * 255, 15, accuracy: 3)
        XCTAssertEqual(offered.g * 255, 92, accuracy: 3)
    }

    func testABigLogoIsMadeSmallerAndStaysAPNG() throws {
        let prepared = try XCTUnwrap(PreparedLogo(try p3PNG(1, 1, 1, side: 2048)))
        XCTAssertEqual(prepared.contentType, "image/png")
        XCTAssertEqual(prepared.image.size, CGSize(width: 1024, height: 1024))
        XCTAssertNil(PreparedLogo(Data("not an image".utf8)))
    }

    // MARK: The logo's chip in the preview

    /// The PNG with the web's marker right after IHDR (worker/src/remotion/logo-marker.ts).
    private func marked(_ json: String) throws -> Data {
        let base = try XCTUnwrap(UIGraphicsImageRenderer(size: CGSize(width: 8, height: 8)).image { c in
            UIColor.white.setFill()
            c.fill(CGRect(x: 0, y: 0, width: 8, height: 8))
        }.pngData())
        return Demo.marked(base, json)
    }

    func testAStoredLogoIsShownOnThePlateItsFileNames() throws {
        let preview = LogoPreviewModel()
        XCTAssertEqual(preview.chipFill, .color("#FFFFFF"), "no logo: the white chip with the initials")
        preview.showStored(try marked(#"{"v":1,"mode":"cleaned","treatment":"dark"}"#))
        XCTAssertNotNil(preview.logo)
        XCTAssertEqual(preview.logoPlate, LogoPlate.Decision(cleaned: true, treatment: .dark))
        XCTAssertEqual(preview.chipFill, .color(LogoPlate.darkChip), "a white mark is never shown on white")
        preview.showStored(try marked(##"{"v":1,"mode":"cleaned","treatment":"light","plate":"#C62828"}"##))
        XCTAssertEqual(preview.chipFill, .color("#C62828"), "a logo's own box colour")
        preview.showStored(try marked(#"{"v":1,"mode":"original","treatment":"none"}"#))
        XCTAssertEqual(preview.chipFill, .clear)
        preview.showStored(Data("not an image".utf8))
        XCTAssertEqual(preview.chipFill, .clear, "an unreadable file changes nothing")
    }

    func testALogoPickedHereIsShownOnWhiteUntilTheWorkerCleansIt() async throws {
        let preview = LogoPreviewModel()
        preview.showStored(try marked(#"{"v":1,"mode":"cleaned","treatment":"dark"}"#))
        await preview.use(Demo.sampleLogo())
        XCTAssertNil(preview.logoPlate)
        XCTAssertEqual(preview.chipFill, .color("#FFFFFF"))
    }

    func testTheDemosCleanedLogoIsMarkedDark() {
        XCTAssertEqual(LogoPlate.decision(inPNG: Demo.cleanedLogo()), LogoPlate.Decision(cleaned: true, treatment: .dark))
        XCTAssertNil(LogoPlate.decision(inPNG: Demo.sampleLogo()))
    }

    // MARK: File names on the phone

    func testASharedVideoCarriesTheWebsDownloadName() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("cache-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: dir) }
        let cached = dir.appendingPathComponent("9d1e2f3a.mp4")
        try Data("video".utf8).write(to: cached)

        let first = VideoCache.shareCopy(of: cached, named: "sample-dental-2026-11-16-2-bleeding-gums.mp4")
        XCTAssertEqual(first.lastPathComponent, "sample-dental-2026-11-16-2-bleeding-gums.mp4")
        XCTAssertEqual(try Data(contentsOf: first), Data("video".utf8))
        XCTAssertTrue(FileManager.default.fileExists(atPath: cached.path), "the cache keeps its own file")

        // The next one lets the previous name go.
        let second = VideoCache.shareCopy(of: cached, named: "sample-dental-2026-11-16-3-floss.mp4")
        XCTAssertEqual(second.lastPathComponent, "sample-dental-2026-11-16-3-floss.mp4")
        XCTAssertFalse(FileManager.default.fileExists(atPath: first.path))

        // A name that is not one file name is never used: the cached file is shared as it is.
        XCTAssertEqual(VideoCache.shareCopy(of: cached, named: "../escape.mp4"), cached)
    }

    func testSubtitlesAreSavedUnderTheWebsDownloadName() async throws {
        let srt = Data("1\n00:00:00,000 --> 00:00:01,500\nHello\n".utf8)
        let t = ScriptedTransport { r in
            if r.url!.path.hasSuffix("/subtitles") { return (200, srt) }
            return (404, ["error": "not found"])
        }
        let m = AppModel(store: TestStore(Fx.tokens), transport: t, uploads: UploadCenter(identifier: "test.\(UUID().uuidString)"))
        let named = VideoItem(id: "9d1e2f3a", status: .ready, approval: .approved, title: "Bleeding gums", weekOf: Fx.week, subtitles: true,
                              file: "sample-dental-2026-11-16-2-bleeding-gums")
        let a = try await m.subtitlesFile(for: named)
        XCTAssertEqual(a.lastPathComponent, "sample-dental-2026-11-16-2-bleeding-gums.srt")
        XCTAssertEqual(try Data(contentsOf: a), srt)
        let unnamed = VideoItem(id: "9d1e2f3a", status: .ready, approval: .approved, title: "Bleeding gums", weekOf: Fx.week, subtitles: true)
        let b = try await m.subtitlesFile(for: unnamed)
        XCTAssertEqual(b.lastPathComponent, "dentvideo-bleeding-gums.srt", "an older server: the title-only name")
    }
}
