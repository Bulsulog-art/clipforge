import Foundation

/// Approved videos on the phone, so they play and post offline and the "Post" step never waits
/// for a download. Files live in Caches (iOS may purge them; they come back on the next refresh),
/// keyed by video id, for 21 days, at most 2 GB.
actor VideoCache {
    static let shared = VideoCache()

    private let dir: URL
    /// Where a video waits under its download name while the share sheet or Photos has it: one
    /// folder per share (tmp/share/<uuid>/<name>), so a new share never pulls a file out from under
    /// an open share sheet. Folders older than `shareMaxAge` go on the next share or prune, all of
    /// them on sign-out.
    let shareRoot: URL
    private let fetch: @Sendable (URL) async throws -> (URL, URLResponse)
    /// DEBUG demo mode writes a placeholder instead of downloading; tests turn it off.
    private let demoPlaceholders: Bool
    private var inFlight: [String: Task<URL, Error>] = [:]
    private let maxBytes: Int64 = 2 * 1024 * 1024 * 1024
    private let maxAge: TimeInterval = 21 * 86_400
    static let shareMaxAge: TimeInterval = 3_600

    init(directory: URL? = nil, shareRoot: URL? = nil, demoPlaceholders: Bool = true,
         fetch: @escaping @Sendable (URL) async throws -> (URL, URLResponse) = { try await URLSession.shared.download(from: $0) }) {
        let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        dir = directory ?? caches.appendingPathComponent("videos", isDirectory: true)
        self.shareRoot = shareRoot ?? FileManager.default.temporaryDirectory.appendingPathComponent("share", isDirectory: true)
        self.demoPlaceholders = demoPlaceholders
        self.fetch = fetch
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    }

    static func fileName(for id: String) -> String {
        let safe = id.filter { $0.isLetter || $0.isNumber || $0 == "-" }
        return "\(safe.isEmpty ? "video" : safe).mp4"
    }

    nonisolated func localURL(for id: String) -> URL? {
        let u = dir.appendingPathComponent(Self.fileName(for: id))
        return FileManager.default.fileExists(atPath: u.path) ? u : nil
    }

    /// The local file, downloading it first if needed.
    func file(for id: String, from remote: URL) async throws -> URL {
        if let local = localURL(for: id) { return local }
        if let t = inFlight[id] { return try await t.value }
        let target = dir.appendingPathComponent(Self.fileName(for: id))
        #if DEBUG
        // Demo mode has no video server: a placeholder file stands in for the download.
        if demoPlaceholders && DemoFlags.active {
            try Data("demo".utf8).write(to: target)
            return target
        }
        #endif
        let fetch = self.fetch
        let task = Task<URL, Error> {
            let (tmp, response) = try await fetch(remote)
            guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { throw URLError(.badServerResponse) }
            try? FileManager.default.removeItem(at: target)
            try FileManager.default.moveItem(at: tmp, to: target)
            var values = URLResourceValues()
            values.isExcludedFromBackup = true
            var t = target
            try? t.setResourceValues(values)
            return target
        }
        inFlight[id] = task
        defer { inFlight[id] = nil }
        return try await task.value
    }

    /// Keep the given ids; drop old files and trim to the size limit, oldest first.
    func prune(keeping ids: Set<String>) {
        sweepShares()
        let keep = Set(ids.map(Self.fileName(for:)))
        guard let files = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey, .fileSizeKey]) else { return }
        let now = Date()
        var kept: [(url: URL, date: Date, size: Int64)] = []
        for u in files {
            let v = try? u.resourceValues(forKeys: [.contentModificationDateKey, .fileSizeKey])
            let date = v?.contentModificationDate ?? .distantPast
            if !keep.contains(u.lastPathComponent) || now.timeIntervalSince(date) > maxAge {
                try? FileManager.default.removeItem(at: u)
            } else {
                kept.append((u, date, Int64(v?.fileSize ?? 0)))
            }
        }
        var total = kept.reduce(Int64(0)) { $0 + $1.size }
        for entry in kept.sorted(by: { $0.date < $1.date }) where total > maxBytes {
            try? FileManager.default.removeItem(at: entry.url)
            total -= entry.size
        }
    }

    func clearAll() {
        try? FileManager.default.removeItem(at: dir)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try? FileManager.default.removeItem(at: shareRoot)
    }

    /// The video under the name the web gives its download ("sample-dental-2026-11-30-2-….mp4",
    /// VideoItem.videoFileName), for Photos and the share sheet. Runs on this actor, so a copy never
    /// blocks the main thread and `prune` cannot remove the cached file between finding and linking
    /// it. If it was pruned while a download was awaited, it is downloaded again once.
    func shareFile(for id: String, from remote: URL?, named name: String) async throws -> URL {
        sweepShares()
        for _ in 0..<2 {
            let local: URL
            if let cached = localURL(for: id) {
                local = cached
            } else if let remote {
                local = try await file(for: id, from: remote)
            } else {
                throw URLError(.fileDoesNotExist)
            }
            // No suspension from here on: nothing on this actor can prune `local` before it is linked.
            if let shared = shareCopy(of: local, named: name) { return shared }
        }
        throw URLError(.fileDoesNotExist)
    }

    /// `local` under `name` in a new folder of its own: a hard link (no second copy of the video),
    /// else a copy, else `local` itself. The cache stays keyed by id. Nil when `local` is gone.
    func shareCopy(of local: URL, named name: String) -> URL? {
        let fm = FileManager.default
        guard fm.fileExists(atPath: local.path) else { return nil }
        // One plain file name only (VideoItem's names are letters, digits and hyphens).
        guard !name.isEmpty, !name.contains("/"), !name.hasPrefix(".") else { return local }
        let folder = shareRoot.appendingPathComponent(UUID().uuidString, isDirectory: true)
        guard (try? fm.createDirectory(at: folder, withIntermediateDirectories: true)) != nil else { return local }
        let target = folder.appendingPathComponent(name, isDirectory: false)
        if (try? fm.linkItem(at: local, to: target)) != nil { return target }
        if (try? fm.copyItem(at: local, to: target)) != nil { return target }
        try? fm.removeItem(at: folder)
        return fm.fileExists(atPath: local.path) ? local : nil
    }

    /// Drops share folders older than `age`: their share sheet is long closed, and a link must not
    /// keep a pruned video on the phone.
    func sweepShares(olderThan age: TimeInterval = VideoCache.shareMaxAge, now: Date = Date()) {
        let fm = FileManager.default
        guard let entries = try? fm.contentsOfDirectory(at: shareRoot, includingPropertiesForKeys: [.contentModificationDateKey]) else { return }
        for u in entries {
            let date = (try? u.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? .distantPast
            if now.timeIntervalSince(date) > age { try? fm.removeItem(at: u) }
        }
    }
}
