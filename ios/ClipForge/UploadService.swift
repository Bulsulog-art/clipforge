import Foundation
import UIKit

/// Background-capable video uploader for the `source_type='upload'` job flow.
///
/// Direct to storage, in three steps (web/src/app/api/jobs/direct-upload):
///  1. `POST /api/jobs/direct-upload` → a one-time signed upload URL in the
///     user's own storage folder (auth, quota, credits and size checked there);
///  2. a background `PUT` of the file to that URL, so the bytes never pass
///     through our web server (its body limit cut every real video before);
///  3. `POST /api/jobs/direct-upload/complete` → the server checks the stored
///     object and only then creates the job and returns its id.
///
/// The PUT runs on a background `URLSession`, so it continues if the user
/// backgrounds the app; the pending step 3 is persisted and retried on the
/// next launch if iOS finished the transfer while the app was not running.
@MainActor
final class UploadService: NSObject, ObservableObject {
    static let shared = UploadService()

    @Published var progress: Double = 0
    @Published var inFlight: Bool = false
    /// True between the end of the transfer and the server's answer.
    @Published var finalizing: Bool = false
    @Published var lastError: String?
    @Published var lastJobId: String?

    /// Identifier MUST match across launches so iOS can wake us up.
    private static let sessionId = "com.bulsulabs.clipforge.upload.background"
    private static let pendingKey = "clipforge.upload.pending"

    private lazy var session: URLSession = {
        let cfg = URLSessionConfiguration.background(withIdentifier: Self.sessionId)
        cfg.isDiscretionary = false
        cfg.sessionSendsLaunchEvents = true
        cfg.allowsCellularAccess = true
        cfg.waitsForConnectivity = true
        cfg.shouldUseExtendedBackgroundIdleMode = true
        return URLSession(configuration: cfg, delegate: self, delegateQueue: nil)
    }()

    /// AppDelegate must call this when iOS hands back completion events for
    /// the background session (see application:handleEventsForBackgroundURLSession).
    var backgroundCompletionHandler: (() -> Void)? {
        didSet { _ = session } // reconnect so the delegate receives the events
    }

    private override init() { super.init() }

    /// What step 3 needs, saved before the transfer starts so a relaunch can finish it.
    struct Pending: Codable {
        let path: String
        let fileURL: URL
        let niche: String
        let language: String
        let thumbnailStyle: String?
        let title: String?
    }

    private var pending: [String: Pending] {
        get {
            guard let data = UserDefaults.standard.data(forKey: Self.pendingKey) else { return [:] }
            return (try? JSONDecoder().decode([String: Pending].self, from: data)) ?? [:]
        }
        set {
            UserDefaults.standard.set(try? JSONEncoder().encode(newValue), forKey: Self.pendingKey)
        }
    }

    // MARK: - Limits

    /// The server's limits (web/src/lib/upload-guard.ts, the one place the
    /// number lives). Read from the API so raising the storage limit later
    /// needs no app release; the bundled values are used only offline.
    struct Limits: Codable, Equatable {
        var maxMB: Int
        var maxBytes: Int64
        var minSourceSeconds: Double
        var freeSourceSeconds: Double
        /// A clips job costs 1 credit per started this many seconds. Optional:
        /// older servers and saved values do not have it.
        var sourceSecondsPerCredit: Double? = nil
        static let bundled = Limits(maxMB: 50, maxBytes: 50 * 1024 * 1024, minSourceSeconds: 5, freeSourceSeconds: 300, sourceSecondsPerCredit: 900)
    }

    @Published private(set) var limits: Limits = {
        if let data = UserDefaults.standard.data(forKey: "clipforge.upload.limits"),
           let saved = try? JSONDecoder().decode(Limits.self, from: data), saved.maxBytes > 0 {
            return saved
        }
        return .bundled
    }()

    func refreshLimits() async {
        let url = Secrets.apiBaseURL.appendingPathComponent("/api/jobs/direct-upload")
        guard let (data, resp) = try? await URLSession.shared.data(from: url),
              let http = resp as? HTTPURLResponse, http.statusCode == 200,
              let fresh = try? JSONDecoder().decode(Limits.self, from: data),
              fresh.maxBytes > 0
        else { return }
        limits = fresh
        UserDefaults.standard.set(try? JSONEncoder().encode(fresh), forKey: "clipforge.upload.limits")
    }

    // MARK: - Upload

    /// Step 1 and the start of step 2. Returns once iOS has accepted the
    /// transfer; completion arrives through the delegate. Throws with the
    /// server's own words when it refuses (too big, no credits, quota).
    func upload(
        fileURL: URL,
        niche: String,
        language: String = "en",
        thumbnailStyle: String? = nil,
        title: String? = nil
    ) async throws {
        guard let token = SupabaseService.shared.session?.accessToken else {
            throw APIError.unauthorized
        }
        let ext = fileURL.pathExtension.isEmpty ? "mp4" : fileURL.pathExtension.lowercased()
        let bytes = (try? FileManager.default.attributesOfItem(atPath: fileURL.path)[.size] as? NSNumber)?.int64Value ?? 0

        struct TicketBody: Encodable { let ext: String; let bytes: Int64 }
        struct Ticket: Decodable { let path: String; let uploadUrl: URL; let contentType: String }
        var req = URLRequest(url: Secrets.apiBaseURL.appendingPathComponent("/api/jobs/direct-upload"))
        req.httpMethod = "POST"
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONEncoder().encode(TicketBody(ext: ext, bytes: bytes))
        let (data, resp) = try await URLSession.shared.data(for: req)
        let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status), let ticket = try? JSONDecoder().decode(Ticket.self, from: data) else {
            let message = Self.serverMessage(data) ?? Self.message(forStatus: status)
            AnalyticsService.shared.track("upload_failed", props: ["reason": message, "step": "ticket"])
            throw ClipForgeAPI.ServerMessage(message: message)
        }

        var list = pending
        list[ticket.path] = Pending(path: ticket.path, fileURL: fileURL, niche: niche, language: language,
                                    thumbnailStyle: thumbnailStyle, title: title)
        pending = list

        var put = URLRequest(url: ticket.uploadUrl)
        put.httpMethod = "PUT"
        put.setValue(ticket.contentType, forHTTPHeaderField: "Content-Type")
        put.setValue("false", forHTTPHeaderField: "x-upsert")
        // The signed token authorises the write; the public anon key only
        // satisfies the storage gateway, it grants nothing on its own.
        put.setValue(Secrets.supabaseAnonKey, forHTTPHeaderField: "apikey")
        // Background sessions require uploadTask(with:fromFile:).
        let task = session.uploadTask(with: put, fromFile: fileURL)
        task.taskDescription = ticket.path
        inFlight = true
        finalizing = false
        progress = 0
        lastError = nil
        lastJobId = nil
        task.resume()
    }

    /// Step 3 for transfers iOS finished while the app was not running.
    /// Call on launch; harmless when nothing is pending.
    func resumePending() async {
        let running = await withCheckedContinuation { (c: CheckedContinuation<Set<String>, Never>) in
            session.getAllTasks { tasks in c.resume(returning: Set(tasks.compactMap(\.taskDescription))) }
        }
        for (path, _) in pending where !running.contains(path) {
            await finalize(path: path, announce: false)
        }
    }

    private func finalize(path: String, announce: Bool = true) async {
        guard let p = pending[path] else { return }
        guard let token = SupabaseService.shared.session?.accessToken else {
            if announce { lastError = Self.message(forStatus: 401) }
            return // kept: retried after the next sign-in / launch
        }
        finalizing = true
        defer { finalizing = false }

        struct Body: Encodable {
            let path: String; let niche: String; let language: String
            let thumbnailStyle: String?; let title: String?
        }
        var req = URLRequest(url: Secrets.apiBaseURL.appendingPathComponent("/api/jobs/direct-upload/complete"))
        req.httpMethod = "POST"
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONEncoder().encode(Body(path: p.path, niche: p.niche, language: p.language,
                                                      thumbnailStyle: p.thumbnailStyle, title: p.title))
        do {
            let (data, resp) = try await URLSession.shared.data(for: req)
            let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
            struct Resp: Decodable { let jobId: String? }
            if (200..<300).contains(status), let id = try? JSONDecoder().decode(Resp.self, from: data).jobId {
                forget(path, deleteFile: true)
                if announce { lastJobId = id }
                // Activation milestone: the server has the file and a job exists.
                AnalyticsService.shared.track("job_created", props: ["source": "upload"])
                return
            }
            let message = Self.serverMessage(data) ?? Self.message(forStatus: status)
            // 402 keeps the file on the server for after a purchase; anything
            // else is final for this transfer.
            if status != 402 { forget(path) }
            if announce { lastError = message }
            AnalyticsService.shared.track("upload_failed", props: ["reason": message, "step": "complete"])
        } catch {
            // Offline: kept and retried on the next launch.
            if announce { lastError = error.localizedDescription }
        }
    }

    /// Drop the pending step 3. The local copy (often a compressed temp file)
    /// is deleted only once the server has the job; after a failure it stays,
    /// so "Start render" can be pressed again without re-preparing the video.
    private func forget(_ path: String, deleteFile: Bool = false) {
        guard let p = pending[path] else { return }
        var list = pending
        list[path] = nil
        pending = list
        if deleteFile { try? FileManager.default.removeItem(at: p.fileURL) }
    }

    fileprivate func transferFinished(path: String?, status: Int, error: Error?) {
        inFlight = false
        guard let path else { return }
        if let error {
            lastError = error.localizedDescription
            forget(path)
            Telemetry.capture(error, context: ["op": "upload_video"])
            AnalyticsService.shared.track("upload_failed", props: ["reason": "network", "step": "put"])
            return
        }
        guard (200..<300).contains(status) else {
            // Storage refused the object (a 413 here means the server-side
            // limit is below what the app was told).
            lastError = Self.message(forStatus: status)
            forget(path)
            AnalyticsService.shared.track("upload_failed", props: ["reason": "storage_\(status)", "step": "put"])
            return
        }
        progress = 1
        Task { await finalize(path: path) }
    }

    nonisolated static func serverMessage(_ data: Data) -> String? {
        struct Resp: Decodable { let error: String? }
        guard let msg = (try? JSONDecoder().decode(Resp.self, from: data))?.error, !msg.isEmpty else { return nil }
        return msg
    }
}

extension UploadService: URLSessionTaskDelegate, URLSessionDataDelegate {
    nonisolated func urlSession(
        _ session: URLSession,
        task: URLSessionTask,
        didSendBodyData bytesSent: Int64,
        totalBytesSent: Int64,
        totalBytesExpectedToSend: Int64
    ) {
        let p = totalBytesExpectedToSend > 0
            ? Double(totalBytesSent) / Double(totalBytesExpectedToSend)
            : 0
        Task { @MainActor in self.progress = p }
    }

    nonisolated func urlSession(
        _ session: URLSession,
        task: URLSessionTask,
        didCompleteWithError error: Error?
    ) {
        let path = task.taskDescription
        let status = (task.response as? HTTPURLResponse)?.statusCode ?? 0
        Task { @MainActor in self.transferFinished(path: path, status: status, error: error) }
    }

    nonisolated func urlSessionDidFinishEvents(forBackgroundURLSession session: URLSession) {
        Task { @MainActor in
            let cb = self.backgroundCompletionHandler
            self.backgroundCompletionHandler = nil
            cb?()
        }
    }
}

extension UploadService {
    /// Fallback wording when a refusal carries no JSON (a proxy page, say).
    nonisolated static func message(forStatus status: Int) -> String {
        switch status {
        case 401: return "Your session ended. Sign in again and retry."
        case 402: return "You have no credits left. Get more credits to start a render."
        case 413: return "That video is too big to upload. Trim it and try again."
        case 429: return "Too many tries in a row. Wait a minute and try again."
        default:  return "The upload did not go through (error \(status)). Please try again in a minute."
        }
    }
}

enum APIError: Error { case unauthorized }
