import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import XCTest
@testable import DentVideoCore

/// "Forgot your password?": the server emails a link to dentvideo.com/reset (web password-reset
/// route). No session is needed or sent, and a failure is never reported as "the link is on its way".
final class PasswordResetTests: XCTestCase {
    private func expect(_ expected: APIError, _ work: () async throws -> Void, file: StaticString = #filePath, line: UInt = #line) async {
        do {
            try await work()
            XCTFail("should throw \(expected)", file: file, line: line)
        } catch {
            XCTAssertEqual(error as? APIError, expected, file: file, line: line)
        }
    }

    func testSendsTheCleanedAddressAndTheAppLanguageWithoutASession() async throws {
        let t = FakeTransport { _ in (200, ["ok": true], [:]) }
        // Signed in or not: the reset never carries the session's token.
        let a = APIClient(baseURL: base, transport: t, store: MemoryTokenStore(tokens()), languageCode: "tr")
        try await a.requestPasswordReset(email: "  Dr.Ayse@Klinik.Example \n")
        let r = try XCTUnwrap(t.requests.first)
        XCTAssertEqual(r.url?.path, "/api/dentvideo/mobile/v1/password-reset")
        XCTAssertEqual(r.httpMethod, "POST")
        XCTAssertNil(r.value(forHTTPHeaderField: "Authorization"))
        XCTAssertEqual(bodyJSON(r)["email"] as? String, "dr.ayse@klinik.example")
        XCTAssertEqual(bodyJSON(r)["locale"] as? String, "tr")
        XCTAssertEqual(t.requests.count, 1)
    }

    func testAProviderFailureIsAnErrorNotSuccess() async {
        let a = APIClient(baseURL: base, transport: FakeTransport { _ in (503, ["error": "Please try again."], [:]) }, store: MemoryTokenStore())
        await expect(.server(status: 503)) { try await a.requestPasswordReset(email: "a@clinic.example") }
    }

    func testABadAddressCarriesTheServersSentence() async {
        let a = APIClient(baseURL: base, transport: FakeTransport { _ in (400, ["error": "Check the email address."], [:]) }, store: MemoryTokenStore())
        await expect(.refused(code: nil, message: "Check the email address.")) { try await a.requestPasswordReset(email: "a@clinic.example") }
    }

    func testTooManyAndOffline() async {
        let limited = APIClient(baseURL: base, transport: FakeTransport { _ in (429, ["error": "Too many"], ["Retry-After": "60"]) }, store: MemoryTokenStore())
        await expect(.rateLimited(retryAfter: 60)) { try await limited.requestPasswordReset(email: "a@clinic.example") }
        let offline = APIClient(baseURL: base, transport: FakeTransport { _ in throw URLError(.notConnectedToInternet) }, store: MemoryTokenStore())
        await expect(.offline) { try await offline.requestPasswordReset(email: "a@clinic.example") }
    }

    /// A 401 here (no session involved) is not "sign out" and never triggers a token refresh.
    func testNoRefreshIsAttempted() async {
        let t = FakeTransport { _ in (401, [:] as [String: Any], [:]) }
        let store = MemoryTokenStore(tokens())
        let a = APIClient(baseURL: base, transport: t, store: store)
        await expect(.unauthorized) { try await a.requestPasswordReset(email: "a@clinic.example") }
        XCTAssertEqual(t.paths, ["/api/dentvideo/mobile/v1/password-reset"])
        XCTAssertNotNil(store.load(), "the phone's session is untouched")
    }
}
