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

    /// A cache in its own folders whose downloads are counted and never touch the network.
    private func testCache() throws -> (cache: VideoCache, root: URL, downloads: Counter) {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent("cache-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        addTeardownBlock { try? FileManager.default.removeItem(at: root) }
        let downloads = Counter()
        let cache = VideoCache(directory: root.appendingPathComponent("videos", isDirectory: true),
                               shareRoot: root.appendingPathComponent("share", isDirectory: true),
                               demoPlaceholders: false) { url in
            downloads.bump()
            let tmp = root.appendingPathComponent("download-\(UUID().uuidString)")
            try Data("video".utf8).write(to: tmp)
            return (tmp, HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: nil)!)
        }
        return (cache, root, downloads)
    }

    private let remote = URL(string: "https://video.example/9d1e2f3a.mp4")!

    func testASharedVideoCarriesTheWebsDownloadName() async throws {
        let (cache, _, downloads) = try testCache()
        let cached = try await cache.file(for: "9d1e2f3a", from: remote)
        XCTAssertEqual(downloads.value, 1)

        let first = try await cache.shareFile(for: "9d1e2f3a", from: remote, named: "sample-dental-2026-11-16-2-bleeding-gums.mp4")
        XCTAssertEqual(first.lastPathComponent, "sample-dental-2026-11-16-2-bleeding-gums.mp4")
        XCTAssertEqual(try Data(contentsOf: first), Data("video".utf8))
        XCTAssertTrue(FileManager.default.fileExists(atPath: cached.path), "the cache keeps its own file")
        XCTAssertEqual(downloads.value, 1, "a cached video is not downloaded again")

        // The next share gets a folder of its own and leaves the first in place: a share sheet may still have it.
        let second = try await cache.shareFile(for: "9d1e2f3a", from: remote, named: "sample-dental-2026-11-16-3-floss.mp4")
        XCTAssertEqual(second.lastPathComponent, "sample-dental-2026-11-16-3-floss.mp4")
        XCTAssertNotEqual(first.deletingLastPathComponent(), second.deletingLastPathComponent())
        XCTAssertTrue(FileManager.default.fileExists(atPath: first.path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: second.path))

        // A name that is not one file name is never used: the cached file is shared as it is.
        let escaped = try await cache.shareFile(for: "9d1e2f3a", from: remote, named: "../escape.mp4")
        XCTAssertEqual(escaped, cached)
    }

    /// The cached video was pruned (or never downloaded): it is downloaded again before linking,
    /// never shared as a path that no longer exists.
    func testAPrunedVideoIsDownloadedAgainBeforeSharing() async throws {
        let (cache, _, downloads) = try testCache()
        let cached = try await cache.file(for: "9d1e2f3a", from: remote)
        await cache.prune(keeping: [])
        XCTAssertFalse(FileManager.default.fileExists(atPath: cached.path))

        let shared = try await cache.shareFile(for: "9d1e2f3a", from: remote, named: "sample-dental-2026-11-16-2-bleeding-gums.mp4")
        XCTAssertEqual(downloads.value, 2)
        XCTAssertTrue(FileManager.default.fileExists(atPath: shared.path))
        XCTAssertEqual(try Data(contentsOf: shared), Data("video".utf8))
    }

    /// No cached file and no address to download from: an error (the sheet says "download failed"), not a dead path.
    func testAVideoWithNeitherFileNorAddressFails() async throws {
        let (cache, _, downloads) = try testCache()
        do {
            _ = try await cache.shareFile(for: "9d1e2f3a", from: nil, named: "sample-dental-2026-11-16-2-bleeding-gums.mp4")
            XCTFail("expected an error")
        } catch {}
        XCTAssertEqual(downloads.value, 0)
    }

    func testAGoneSourceIsNeverLinked() async throws {
        let (cache, root, _) = try testCache()
        let gone = root.appendingPathComponent("gone.mp4")
        let result = await cache.shareCopy(of: gone, named: "sample.mp4")
        XCTAssertNil(result)
    }

    /// Share folders older than an hour go on the next share; sign-out empties them all.
    func testOldShareFoldersAreSweptAndSignOutClearsThem() async throws {
        let (cache, _, _) = try testCache()
        let old = try await cache.shareFile(for: "9d1e2f3a", from: remote, named: "old.mp4")
        let oldFolder = old.deletingLastPathComponent()
        try FileManager.default.setAttributes([.modificationDate: Date().addingTimeInterval(-2 * VideoCache.shareMaxAge)], ofItemAtPath: oldFolder.path)
        let recent = try await cache.shareFile(for: "9d1e2f3a", from: remote, named: "recent.mp4")
        XCTAssertFalse(FileManager.default.fileExists(atPath: oldFolder.path), "an hour-old share is gone")
        XCTAssertTrue(FileManager.default.fileExists(atPath: recent.path))

        let shareRoot = recent.deletingLastPathComponent().deletingLastPathComponent()
        await cache.clearAll()
        XCTAssertFalse(FileManager.default.fileExists(atPath: shareRoot.path))
        XCTAssertNil(cache.localURL(for: "9d1e2f3a"))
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

/// A thread-safe count, for downloads made by a test cache.
final class Counter: @unchecked Sendable {
    private let lock = NSLock()
    private var n = 0
    func bump() { lock.lock(); n += 1; lock.unlock() }
    var value: Int { lock.lock(); defer { lock.unlock() }; return n }
}
