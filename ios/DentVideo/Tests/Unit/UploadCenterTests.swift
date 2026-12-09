import XCTest
import DentVideoCore
@testable import DentVideo

/// The recording queue's states after the storage PUT: stored → "processing" → POST recording →
/// done, and every failure on the way. The background URLSession itself is iOS's; these tests
/// drive the queue through the same callbacks its delegate forwards.
@MainActor
final class UploadCenterTests: XCTestCase {
    private var center: UploadCenter!

    override func setUp() async throws {
        center = UploadCenter(identifier: "test.\(UUID().uuidString)")
        center.reset()
    }

    override func tearDown() async throws {
        center.reset()
        center = nil
    }

    private func api(_ t: ScriptedTransport) -> APIClient {
        APIClient(baseURL: URL(string: "https://dentvideo.test/api/dentvideo/mobile/v1")!, transport: t, store: TestStore(Fx.tokens))
    }

    /// An entry whose file is on its way to storage (its path already signed), with a real file.
    private func uploading() throws -> UploadCenter.Entry {
        let id = UUID()
        let name = "\(id.uuidString).mov"
        try Data(repeating: 7, count: 1024).write(to: UploadCenter.folder.appendingPathComponent(name))
        let e = UploadCenter.Entry(id: id, fileName: name, title: "Card", bytes: 1024, contentType: "video/quicktime", state: .uploading, progress: 0.4, path: "u1/recordings/\(id.uuidString).mov", problem: nil, createdAt: Date())
        center.insertForTesting(e)
        return e
    }

    private func entry(_ id: UUID) -> UploadCenter.Entry? { center.entries.first { $0.id == id } }

    private func waitUntil(_ condition: @escaping () -> Bool, timeout: TimeInterval = 3) async {
        let end = Date().addingTimeInterval(timeout)
        while !condition() && Date() < end { try? await Task.sleep(for: .milliseconds(20)) }
    }

    func testAStoredFileIsHandedToTheServerAndTheCopyRemoved() async throws {
        let t = ScriptedTransport { _ in (200, ["ok": true]) }
        center.setAPIForTesting(api(t))
        let e = try uploading()
        center.completed(e.id.uuidString, status: 200, failed: false)
        await waitUntil { self.entry(e.id)?.state == .done }
        XCTAssertEqual(entry(e.id)?.state, .done)
        let sent = try XCTUnwrap(t.last("/recording"))
        let body = try JSONSerialization.jsonObject(with: sent.httpBody ?? Data()) as? [String: String]
        XCTAssertEqual(body?["path"], e.path)
        XCTAssertFalse(FileManager.default.fileExists(atPath: UploadCenter.folder.appendingPathComponent(e.fileName).path))
    }

    /// iOS woke the app for the finished upload before the session was attached: the entry is
    /// saved as "processing" (never left "uploading", which a later launch would upload again)
    /// and is handed to the server once the app attaches.
    func testABackgroundWakeBeforeTheSessionIsAttachedDoesNotUploadAgain() async throws {
        let e = try uploading()
        center.completed(e.id.uuidString, status: 200, failed: false)
        XCTAssertEqual(entry(e.id)?.state, .processing)
        XCTAssertEqual(UploadCenter.savedQueue().first { $0.id == e.id }?.state, .processing, "saved before anything else can happen")

        let t = ScriptedTransport { _ in (200, ["ok": true]) }
        center.setAPIForTesting(api(t))
        await center.resume()
        await waitUntil { self.entry(e.id)?.state == .done }
        XCTAssertEqual(entry(e.id)?.state, .done)
        XCTAssertNil(t.last("/upload-url"), "no second upload ticket: the file is not sent again")
        XCTAssertNotNil(t.last("/recording"))
    }

    func testAFailedPutIsANetworkProblemAndARefusedPutAServerProblem() async throws {
        let a = try uploading()
        center.completed(a.id.uuidString, status: 0, failed: true)
        XCTAssertEqual(entry(a.id)?.state, .failed)
        XCTAssertEqual(entry(a.id)?.problem, .network)

        let b = try uploading()
        center.completed(b.id.uuidString, status: 403, failed: false)
        XCTAssertEqual(entry(b.id)?.state, .failed)
        XCTAssertEqual(entry(b.id)?.problem, .server)
    }

    func testNoConnectionWhenAskingTheServerKeepsItProcessingUntilTheNextResume() async throws {
        let t = ScriptedTransport { _ in throw URLError(.notConnectedToInternet) }
        center.setAPIForTesting(api(t))
        let e = try uploading()
        center.completed(e.id.uuidString, status: 200, failed: false)
        await waitUntil { t.last("/recording") != nil }
        try? await Task.sleep(for: .milliseconds(100))
        XCTAssertEqual(entry(e.id)?.state, .processing, "asked again later, not shown as failed")

        t.handler = { _ in (200, ["ok": true]) }
        await center.resume()
        await waitUntil { self.entry(e.id)?.state == .done }
        XCTAssertEqual(entry(e.id)?.state, .done)
    }

    func testAServerRefusalAfterStorageSaysWhy() async throws {
        let t = ScriptedTransport { _ in (402, ["code": "plan"]) }
        center.setAPIForTesting(api(t))
        let e = try uploading()
        center.completed(e.id.uuidString, status: 200, failed: false)
        await waitUntil { self.entry(e.id)?.state == .failed }
        XCTAssertEqual(entry(e.id)?.problem, .needsPlan)
    }

    func testACallbackForAnEntryThatIsGoneChangesNothing() async throws {
        let e = try uploading()
        center.remove(e.id)
        center.completed(e.id.uuidString, status: 200, failed: false)
        center.completed("not-a-uuid", status: 200, failed: false)
        XCTAssertTrue(center.entries.isEmpty)
        XCTAssertTrue(UploadCenter.savedQueue().isEmpty)
    }

    func testProgressStaysBetweenZeroAndOne() async throws {
        let e = try uploading()
        center.progressed(e.id.uuidString, 1.7)
        XCTAssertEqual(entry(e.id)?.progress, 1)
        center.progressed(e.id.uuidString, -0.2)
        XCTAssertEqual(entry(e.id)?.progress, 0)
    }

    func testSignOutForgetsTheQueueAndItsFiles() async throws {
        let e = try uploading()
        center.reset()
        XCTAssertTrue(center.entries.isEmpty)
        XCTAssertTrue(UploadCenter.savedQueue().isEmpty)
        XCTAssertFalse(FileManager.default.fileExists(atPath: UploadCenter.folder.appendingPathComponent(e.fileName).path))
    }
}
