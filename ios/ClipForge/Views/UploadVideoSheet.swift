import SwiftUI
import PhotosUI
import AVFoundation
import UniformTypeIdentifiers

/// Pick a video from the photo library, shrink it on the phone if it is over
/// the server's upload limit, and upload it straight to storage.
///
/// Measured 2026-12-01 (docs/CLIPFORGE_MONETIZATION.md): no real phone video
/// had ever been uploaded, because the storage refuses files over 50 MB and a
/// minute of iPhone video is 50 to 150 MB. VideoCompressor fixes that for a
/// typical 2 to 10 minute video; the limit itself comes from the server
/// (UploadService.limits), so raising it later needs no app release.
@MainActor
struct UploadVideoSheet: View {
    @Environment(\.dismiss) private var dismiss
    @StateObject private var credits = CreditsService.shared
    @StateObject private var uploader = UploadService.shared

    @State private var pickerItem: PhotosPickerItem?
    @State private var stagedURL: URL?
    @State private var stagedDurationSec: Double?
    @State private var stagedBytes: Int64?
    @State private var niche = "motivation"
    @State private var thumbnailStyle: String =
        UserDefaults.standard.string(forKey: "clipforge.thumbnailStyle") ?? "mrbeast"
    @State private var loadingPick = false
    @State private var compressing = false
    @State private var compressProgress: Double = 0
    @State private var compressTask: Task<URL?, Never>?
    @State private var showPaywall = false
    @State private var error: String?

    private let niches = ["motivation", "business", "finance", "health", "tech",
                         "education", "comedy", "fitness", "spirituality"]
    let onSubmitted: () -> Void

    private var limits: UploadService.Limits { uploader.limits }
    /// Free accounts: the first 5 minutes of a longer video are clipped.
    /// Plus: up to 90 minutes (the worker's cap).
    private var maxSeconds: Double { credits.hasPlus ? 5400 : limits.freeSourceSeconds }

    private var decision: VideoCompressor.Decision? {
        guard let d = stagedDurationSec, let b = stagedBytes else { return nil }
        return VideoCompressor.decide(durationSec: d, sizeBytes: b, maxBytes: limits.maxBytes, maxSeconds: maxSeconds)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack {
                        Image(systemName: "creditcard.circle.fill").foregroundStyle(.brand)
                        Text("Balance"); Spacer()
                        Text("\(credits.balance) credits").foregroundStyle(.textSecondary)
                    }
                }

                Section {
                    PhotosPicker(
                        selection: $pickerItem,
                        matching: .videos,
                        photoLibrary: .shared()
                    ) {
                        Label(stagedURL == nil ? String(localized: "Pick a video") : String(localized: "Replace video"),
                              systemImage: "video.fill")
                    }
                    .disabled(busy)
                    .onChange(of: pickerItem) { _, newItem in
                        if let newItem { Task { await stage(item: newItem) } }
                    }
                    if loadingPick {
                        HStack(spacing: 8) {
                            ProgressView()
                            Text("Loading the video…").font(.caption).foregroundStyle(.textSecondary)
                        }
                    }
                    if let stagedURL {
                        stagedDetails(stagedURL: stagedURL)
                    }
                } header: {
                    Text("Video")
                } footer: {
                    Text("Works best: one person talking to the camera, 1 to 5 minutes. Big files are made smaller on your phone before upload.")
                        .font(.caption2)
                }

                Section("Niche") {
                    Picker("Niche", selection: $niche) {
                        ForEach(niches, id: \.self) { Text($0.capitalized).tag($0) }
                    }
                }

                if compressing {
                    Section("Preparing") {
                        VStack(alignment: .leading, spacing: 6) {
                            ProgressView(value: compressProgress).tint(.brand)
                            Text("Making the video smaller so it uploads fast: \(Int(compressProgress * 100))%. Keep the app open.")
                                .font(.caption2)
                                .foregroundStyle(.textSecondary)
                        }
                    }
                }

                if uploader.inFlight || uploader.finalizing {
                    Section("Uploading") {
                        VStack(alignment: .leading, spacing: 6) {
                            ProgressView(value: uploader.progress).tint(.brand)
                            Text(uploader.finalizing
                                 ? String(localized: "Checking the upload…")
                                 : String(localized: "\(Int(uploader.progress * 100))%. Keeps going if you leave the app."))
                                .font(.caption2)
                                .foregroundStyle(.textSecondary)
                        }
                    }
                }

                Section("Thumbnail style") {
                    Picker("Style", selection: $thumbnailStyle) {
                        Text("Punchy").tag("mrbeast")
                        Text("Cinematic").tag("cinematic")
                        Text("Minimal").tag("minimal")
                    }
                    .pickerStyle(.segmented)
                    .onChange(of: thumbnailStyle) { _, newValue in
                        UserDefaults.standard.set(newValue, forKey: "clipforge.thumbnailStyle")
                    }
                }

                if let error {
                    Section { Text(error).foregroundStyle(.red).font(.callout) }
                }

                Section {
                    Button {
                        Task { await submit() }
                    } label: {
                        HStack {
                            if busy { ProgressView() }
                            Text(submitLabel).fontWeight(.semibold)
                        }
                        .frame(maxWidth: .infinity)
                    }
                    .tint(.brand)
                    .disabled(!canSubmit)
                }
            }
            .navigationTitle("Upload video")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") {
                        compressTask?.cancel()
                        dismiss()
                    }
                }
            }
            .sheet(isPresented: $showPaywall) { CreditsPaywallView() }
            .task {
                await credits.refresh()
                await uploader.refreshLimits()
            }
            .onDisappear { compressTask?.cancel() }
            .onChange(of: uploader.lastJobId) { _, newId in
                if let id = newId, !id.isEmpty {
                    // The server has the file and minted a job id: light up the
                    // Live Activity; JobProgressService pushes updates from here.
                    RenderActivityKit.start(
                        jobId: id,
                        title: "\(niche.capitalized) clip set",
                        expectedClips: 12
                    )
                    onSubmitted()
                    dismiss()
                }
            }
            .onChange(of: uploader.lastError) { _, newErr in
                if let newErr { error = newErr }
            }
        }
    }

    private var busy: Bool { loadingPick || compressing || uploader.inFlight || uploader.finalizing }

    @ViewBuilder
    private func stagedDetails(stagedURL: URL) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                if let s = stagedDurationSec {
                    Label(formatDuration(s), systemImage: "clock")
                        .foregroundStyle(stagedProblem == nil ? Color.textSecondary : Color.orange)
                }
                if let b = stagedBytes {
                    Label(String(format: "%.1f MB", Double(b) / 1_048_576), systemImage: "doc.fill")
                        .foregroundStyle(Color.textSecondary)
                }
            }
            .font(.caption2)
            if let problem = stagedProblem {
                Text(problem).font(.caption2).foregroundStyle(.orange)
            } else if let note = stagedNote {
                Text(note).font(.caption2).foregroundStyle(.textSecondary)
            }
        }
    }

    /// Why the staged file cannot be sent, in words, or nil when it can.
    private var stagedProblem: String? {
        if stagedURL != nil, stagedDurationSec == nil {
            return String(localized: "We could not read this video's length. Pick another one.")
        }
        if let s = stagedDurationSec, s < limits.minSourceSeconds {
            return String(localized: "This video is under 5 seconds. Pick a longer one.")
        }
        if credits.hasPlus, let s = stagedDurationSec, s > maxSeconds {
            return String(localized: "This video is over 90 minutes. Trim it and try again.")
        }
        if case .tooLong(let minutes)? = decision {
            return String(localized: "Even made smaller, this video is too long for the current \(limits.maxMB) MB upload limit. Trim it to under \(minutes) minutes and try again.")
        }
        return nil
    }

    /// What will happen to an acceptable file, so nothing is a surprise.
    private var stagedNote: String? {
        guard case .compress(let plan)? = decision else { return nil }
        if plan.trimToSec != nil {
            return String(localized: "Free accounts use the first 5 minutes of a video. We'll make that part smaller on your phone, then upload it.")
        }
        return String(localized: "Over \(limits.maxMB) MB: we'll make it smaller on your phone first. This takes about as long as the video plays, often less.")
    }

    private var submitLabel: String {
        if compressing { return String(localized: "Preparing…") }
        if uploader.inFlight || uploader.finalizing { return String(localized: "Uploading…") }
        if loadingPick { return String(localized: "Loading…") }
        if credits.balance < creditsNeeded { return String(localized: "Get credits — Plus") }
        let cost = creditsNeeded
        if cost == 1 { return String(localized: "Start render · 1 credit") }
        return String(localized: "Start render · \(cost) credits")
    }

    /// One credit per started 15 minutes of the part that is processed
    /// (worker/src/credit-pricing.ts); a free account's first 5 minutes is one.
    private var creditsNeeded: Int {
        guard let d = stagedDurationSec, d > 0 else { return 1 }
        let processed = min(d, maxSeconds)
        let perCredit = max(60, limits.sourceSecondsPerCredit ?? 900)
        return max(1, Int((processed / perCredit - 1e-9).rounded(.up)))
    }

    private var canSubmit: Bool {
        stagedURL != nil && !busy && stagedDurationSec != nil && stagedProblem == nil
    }

    private func formatDuration(_ s: Double) -> String {
        let m = Int(s) / 60, sec = Int(s) % 60
        return String(format: "%d:%02d", m, sec)
    }

    private func stage(item: PhotosPickerItem) async {
        loadingPick = true; error = nil
        defer { loadingPick = false }
        stagedURL = nil; stagedDurationSec = nil; stagedBytes = nil
        do {
            // A file, not Data: loading a 1 GB video into memory got the app
            // killed before it could even show the size.
            guard let movie = try await item.loadTransferable(type: PickedMovie.self) else {
                throw NSError(domain: "Upload", code: 1, userInfo: [NSLocalizedDescriptionKey: String(localized: "Could not read video")])
            }
            stagedURL = movie.url
            let size = (try? FileManager.default.attributesOfItem(atPath: movie.url.path)[.size] as? NSNumber)?.int64Value
            stagedBytes = size
            let asset = AVURLAsset(url: movie.url)
            if let dur = try? await asset.load(.duration) {
                let s = CMTimeGetSeconds(dur)
                stagedDurationSec = s.isFinite && s > 0 ? s : nil
            }
            AnalyticsService.shared.track("upload_picked", props: [
                "seconds": Int(stagedDurationSec ?? 0),
                "mb": Int((size ?? 0) / 1_048_576),
            ])
        } catch {
            self.error = error.localizedDescription
            Telemetry.capture(error, context: ["op": "stage_upload"])
        }
    }

    private func submit() async {
        guard let source = stagedURL, let decision else { return }
        if credits.balance < creditsNeeded { showPaywall = true; return }
        error = nil
        await Haptics.impact(.medium)

        var fileToSend = source
        if case .compress(let plan) = decision {
            compressing = true
            compressProgress = 0
            let task = Task<URL?, Never> {
                do {
                    return try await VideoCompressor.compress(source: source, plan: plan) { p in
                        Task { @MainActor in compressProgress = p }
                    }
                } catch {
                    await MainActor.run {
                        self.error = error.localizedDescription
                        Telemetry.capture(error, context: ["op": "compress_upload"])
                        AnalyticsService.shared.track("upload_failed", props: ["reason": "compress", "step": "compress"])
                    }
                    return nil
                }
            }
            compressTask = task
            let result = await task.value
            compressTask = nil
            compressing = false
            guard let compressed = result else { return }
            let bytes = (try? FileManager.default.attributesOfItem(atPath: compressed.path)[.size] as? NSNumber)?.int64Value ?? 0
            if bytes > limits.maxBytes {
                // Planned with headroom, so rare; say it plainly rather than fail at the server.
                try? FileManager.default.removeItem(at: compressed)
                error = String(localized: "This video is still over \(limits.maxMB) MB after making it smaller. Trim it and try again.")
                return
            }
            fileToSend = compressed
        }

        do {
            try await uploader.upload(fileURL: fileToSend, niche: niche, thumbnailStyle: thumbnailStyle,
                                      title: stagedTitle)
            DailyPickService.rememberNiche(niche)
            // Only handed to iOS here; "job_created" is sent by UploadService
            // once the server returns a job id.
            AnalyticsService.shared.track("upload_started", props: [
                "kind": "upload",
                "niche": niche,
                "thumbnailStyle": thumbnailStyle,
                "compressed": fileToSend != source,
            ])
        } catch {
            self.error = error.localizedDescription
            await Haptics.notify(.error)
        }
    }

    private var stagedTitle: String {
        let f = DateFormatter()
        f.dateStyle = .medium
        f.timeStyle = .short
        return String(localized: "Video \(f.string(from: Date()))")
    }
}

/// A picked video as a file on disk (copied out of the picker's temporary
/// location into a folder of our own, which UploadService may delete later).
struct PickedMovie: Transferable {
    let url: URL

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(contentType: .movie) { movie in
            SentTransferredFile(movie.url)
        } importing: { received in
            let dir = FileManager.default.temporaryDirectory
                .appendingPathComponent("clipforge-staged-\(UUID().uuidString)", isDirectory: true)
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            let ext = received.file.pathExtension.isEmpty ? "mov" : received.file.pathExtension.lowercased()
            let dest = dir.appendingPathComponent("source.\(ext)")
            try FileManager.default.copyItem(at: received.file, to: dest)
            return Self(url: dest)
        }
    }
}
