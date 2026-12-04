import Foundation

/// Approved videos on the phone, so they play and post offline and the "Post" step never waits
/// for a download. Files live in Caches (iOS may purge them; they come back on the next refresh),
/// keyed by video id, for 21 days, at most 2 GB.
actor VideoCache {
    static let shared = VideoCache()

    private let dir: URL
    private var inFlight: [String: Task<URL, Error>] = [:]
    private let maxBytes: Int64 = 2 * 1024 * 1024 * 1024
    private let maxAge: TimeInterval = 21 * 86_400

    init() {
        let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        dir = caches.appendingPathComponent("videos", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    }

    static func fileName(for id: String) -> String {
        let safe = id.filter { $0.isLetter || $0.isNumber || $0 == "-" }
        return "\(safe.isEmpty ? "video" : safe).mp4"
    }

    nonisolated func localURL(for id: String) -> URL? {
        let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        let u = caches.appendingPathComponent("videos", isDirectory: true).appendingPathComponent(Self.fileName(for: id))
        return FileManager.default.fileExists(atPath: u.path) ? u : nil
    }

    /// The local file, downloading it first if needed.
    func file(for id: String, from remote: URL) async throws -> URL {
        if let local = localURL(for: id) { return local }
        if let t = inFlight[id] { return try await t.value }
        let target = dir.appendingPathComponent(Self.fileName(for: id))
        #if DEBUG
        // Demo mode has no video server: a placeholder file stands in for the download.
        if DemoFlags.active {
            try Data("demo".utf8).write(to: target)
            return target
        }
        #endif
        let task = Task<URL, Error> {
            let (tmp, response) = try await URLSession.shared.download(from: remote)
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
        try? FileManager.default.removeItem(at: Self.shareDir)
    }

    /// Where a video waits under its download name while the share sheet or Photos has it.
    static var shareDir: URL { FileManager.default.temporaryDirectory.appendingPathComponent("share", isDirectory: true) }

    /// The cached video under the name the web gives its download ("sample-dental-2026-11-30-2-…
    /// .mp4", VideoItem.videoFileName), for Photos and the share sheet: a hard link (no second copy
    /// of the video), else a copy, else the cached file itself. The cache stays keyed by id; the
    /// previous shared name is let go, so a link never keeps a pruned video alive for long.
    static func shareCopy(of local: URL, named name: String) -> URL {
        let fm = FileManager.default
        let dir = shareDir
        try? fm.removeItem(at: dir)
        guard (try? fm.createDirectory(at: dir, withIntermediateDirectories: true)) != nil else { return local }
        // One plain file name only (VideoItem's names are letters, digits and hyphens).
        guard !name.isEmpty, !name.contains("/"), !name.hasPrefix(".") else { return local }
        let target = dir.appendingPathComponent(name, isDirectory: false)
        if (try? fm.linkItem(at: local, to: target)) != nil { return target }
        if (try? fm.copyItem(at: local, to: target)) != nil { return target }
        return local
    }
}
