import Foundation
import AVFoundation
import CoreMedia
import VideoToolbox

/// Shrinks a phone video on the device so it fits the server's upload limit.
///
/// Measured 2026-12-01 (docs/CLIPFORGE_MONETIZATION.md): the storage refuses
/// any file over 50 MB, while a one-minute iPhone video is 50 to 150 MB, so
/// nobody's real recording ever reached a render. Re-encoding at a bitrate
/// computed from the duration (HEVC, H.264 where HEVC is unavailable) and
/// keeping the audio brings a 2 to 10 minute talking video under the limit at
/// 540p to 720p, which is plenty for vertical 1080x1920 clips of a speaker.
///
/// AVAssetExportSession presets cannot do this: they have no bitrate setting,
/// and `fileLengthLimit` silently cuts the end of the video off. Hence the
/// AVAssetReader → AVAssetWriter pipeline below.
enum VideoCompressor {

    /// What to do with a picked video.
    enum Decision: Equatable {
        /// Small enough and within the duration cap: upload the original.
        case uploadAsIs
        /// Re-encode (and maybe keep only the first `trimToSec` seconds).
        case compress(Plan)
        /// Even at the lowest usable quality it would not fit.
        case tooLong(maxMinutes: Int)
    }

    struct Plan: Equatable {
        /// Keep only the first N seconds (free accounts' window); nil = whole video.
        let trimToSec: Double?
        /// Target video bitrate in bits per second.
        let videoBitsPerSecond: Int
        /// Longest side of the output frame, in pixels.
        let longSide: Int
    }

    static let audioBitsPerSecond = 96_000
    /// Container and bitrate-overshoot headroom, so a file planned at the
    /// limit does not land a few hundred KB over it.
    static let sizeSafety = 0.90
    /// Below this the picture breaks up too much to cut clips from.
    static let minVideoBitsPerSecond = 300_000

    /// Pure: decide from duration and size alone. Worked examples, 50 MB limit:
    ///   5 min,  300 MB        → compress, ~1.15 Mbps video, 1280 long side
    ///   10 min, 600 MB        → compress, ~0.52 Mbps video, 960 long side
    ///   8 min free account    → compress the first 5 minutes only
    ///   30 min, Plus account  → tooLong(maxMinutes: 15)
    static func decide(durationSec: Double, sizeBytes: Int64, maxBytes: Int64, maxSeconds: Double) -> Decision {
        let trim: Double? = durationSec > maxSeconds ? maxSeconds : nil
        let effective = min(durationSec, maxSeconds)
        if trim == nil, sizeBytes > 0, sizeBytes <= Int64(Double(maxBytes) * 0.98) {
            return .uploadAsIs
        }
        guard effective > 0 else { return .uploadAsIs }

        let budgetBits = Double(maxBytes) * sizeSafety * 8
        let totalBps = budgetBits / effective
        var videoBps = Int(totalBps) - audioBitsPerSecond - 16_000
        if videoBps < minVideoBitsPerSecond {
            let perSecond = Double(minVideoBitsPerSecond + audioBitsPerSecond + 16_000)
            let maxMinutes = Int((budgetBits / perSecond) / 60)
            return .tooLong(maxMinutes: max(1, maxMinutes))
        }
        let longSide: Int
        switch videoBps {
        case 2_500_000...: longSide = 1920
        case 900_000...:   longSide = 1280
        case 450_000...:   longSide = 960
        default:           longSide = 854
        }
        // No point spending more than the picture can use.
        let cap = longSide >= 1920 ? 6_000_000 : 3_000_000
        videoBps = min(videoBps, cap)
        return .compress(Plan(trimToSec: trim, videoBitsPerSecond: videoBps, longSide: longSide))
    }

    enum Failure: LocalizedError {
        case noVideoTrack, cannotRead, cannotWrite, cancelled
        var errorDescription: String? {
            switch self {
            case .noVideoTrack: return String(localized: "This file has no video we can read. Pick another one.")
            case .cannotRead:   return String(localized: "This video could not be read on this phone. Pick another one.")
            case .cannotWrite:  return String(localized: "We could not prepare this video. Free some storage on the phone and try again.")
            case .cancelled:    return String(localized: "Preparing the video was cancelled.")
            }
        }
    }

    /// Re-encode `source` per `plan` into a new .mp4 next to it. `progress`
    /// is called on an arbitrary queue with 0...1.
    static func compress(
        source: URL,
        plan: Plan,
        progress: @escaping @Sendable (Double) -> Void
    ) async throws -> URL {
        let asset = AVURLAsset(url: source)
        guard let videoTrack = try await asset.loadTracks(withMediaType: .video).first else {
            throw Failure.noVideoTrack
        }
        let audioTrack = try await asset.loadTracks(withMediaType: .audio).first
        let (natural, transform) = try await videoTrack.load(.naturalSize, .preferredTransform)
        let fullDuration = try await asset.load(.duration)

        let out = source.deletingLastPathComponent()
            .appendingPathComponent("compressed-\(UUID().uuidString).mp4")
        try? FileManager.default.removeItem(at: out)

        let reader: AVAssetReader
        let writer: AVAssetWriter
        do {
            reader = try AVAssetReader(asset: asset)
            writer = try AVAssetWriter(outputURL: out, fileType: .mp4)
        } catch {
            throw Failure.cannotRead
        }
        writer.shouldOptimizeForNetworkUse = true

        let total: CMTime
        if let trim = plan.trimToSec {
            total = CMTime(seconds: trim, preferredTimescale: 600)
            reader.timeRange = CMTimeRange(start: .zero, duration: total)
        } else {
            total = fullDuration
        }
        let totalSec = max(CMTimeGetSeconds(total), 0.1)

        // Video: decode to NV12, encode at the planned size and bitrate.
        let videoOut = AVAssetReaderTrackOutput(track: videoTrack, outputSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
        ])
        videoOut.alwaysCopiesSampleData = false
        guard reader.canAdd(videoOut) else { throw Failure.cannotRead }
        reader.add(videoOut)

        let (w, h) = outputSize(natural: natural, longSide: plan.longSide)
        func videoSettings(_ codec: AVVideoCodecType) -> [String: Any] {
            [
                AVVideoCodecKey: codec,
                AVVideoWidthKey: w,
                AVVideoHeightKey: h,
                AVVideoScalingModeKey: AVVideoScalingModeResizeAspect,
                AVVideoCompressionPropertiesKey: [
                    AVVideoAverageBitRateKey: plan.videoBitsPerSecond,
                    AVVideoExpectedSourceFrameRateKey: 30,
                    AVVideoMaxKeyFrameIntervalKey: 60,
                    AVVideoAllowFrameReorderingKey: true,
                ] as [String: Any],
            ]
        }
        var settings = videoSettings(.hevc)
        if !writer.canApply(outputSettings: settings, forMediaType: .video) {
            settings = videoSettings(.h264)
        }
        guard writer.canApply(outputSettings: settings, forMediaType: .video) else { throw Failure.cannotWrite }
        let videoIn = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
        videoIn.expectsMediaDataInRealTime = false
        // Frames stay in the camera's orientation; the transform rotates on playback,
        // exactly like the original file (ffprobe/ffmpeg honour it in the worker).
        videoIn.transform = transform
        guard writer.canAdd(videoIn) else { throw Failure.cannotWrite }
        writer.add(videoIn)

        // Audio: decode to 44.1 kHz stereo PCM, encode AAC. Kept, because the
        // clips are cut from this file and the captions come from its speech.
        var audioOut: AVAssetReaderTrackOutput?
        var audioIn: AVAssetWriterInput?
        if let audioTrack {
            let pcm = AVAssetReaderTrackOutput(track: audioTrack, outputSettings: [
                AVFormatIDKey: kAudioFormatLinearPCM,
                AVSampleRateKey: 44_100,
                AVNumberOfChannelsKey: 2,
                AVLinearPCMBitDepthKey: 16,
                AVLinearPCMIsFloatKey: false,
                AVLinearPCMIsBigEndianKey: false,
                AVLinearPCMIsNonInterleaved: false,
            ])
            pcm.alwaysCopiesSampleData = false
            var layout = AudioChannelLayout()
            layout.mChannelLayoutTag = kAudioChannelLayoutTag_Stereo
            let aac = AVAssetWriterInput(mediaType: .audio, outputSettings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC,
                AVSampleRateKey: 44_100,
                AVNumberOfChannelsKey: 2,
                AVEncoderBitRateKey: audioBitsPerSecond,
                AVChannelLayoutKey: Data(bytes: &layout, count: MemoryLayout<AudioChannelLayout>.size),
            ])
            aac.expectsMediaDataInRealTime = false
            if reader.canAdd(pcm), writer.canAdd(aac) {
                reader.add(pcm)
                writer.add(aac)
                audioOut = pcm
                audioIn = aac
            }
        }

        guard reader.startReading() else { throw Failure.cannotRead }
        guard writer.startWriting() else {
            reader.cancelReading()
            throw Failure.cannotWrite
        }
        writer.startSession(atSourceTime: .zero)

        let ok: Bool = await withTaskCancellationHandler {
            await withCheckedContinuation { (cont: CheckedContinuation<Bool, Never>) in
                let group = DispatchGroup()
                let failed = FailFlag()

                group.enter()
                let vq = DispatchQueue(label: "clipforge.compress.video")
                videoIn.requestMediaDataWhenReady(on: vq) {
                    while videoIn.isReadyForMoreMediaData {
                        if failed.value || reader.status != .reading {
                            videoIn.markAsFinished(); group.leave(); return
                        }
                        guard let sample = videoOut.copyNextSampleBuffer() else {
                            videoIn.markAsFinished(); group.leave(); return
                        }
                        let t = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sample))
                        if t.isFinite { progress(min(max(t / totalSec, 0), 1)) }
                        if !videoIn.append(sample) {
                            failed.set(); videoIn.markAsFinished(); group.leave(); return
                        }
                    }
                }

                if let audioIn, let audioOut {
                    group.enter()
                    let aq = DispatchQueue(label: "clipforge.compress.audio")
                    audioIn.requestMediaDataWhenReady(on: aq) {
                        while audioIn.isReadyForMoreMediaData {
                            if failed.value || reader.status != .reading {
                                audioIn.markAsFinished(); group.leave(); return
                            }
                            guard let sample = audioOut.copyNextSampleBuffer() else {
                                audioIn.markAsFinished(); group.leave(); return
                            }
                            if !audioIn.append(sample) {
                                failed.set(); audioIn.markAsFinished(); group.leave(); return
                            }
                        }
                    }
                }

                group.notify(queue: .global()) {
                    cont.resume(returning: !failed.value && reader.status != .failed && reader.status != .cancelled)
                }
            }
        } onCancel: {
            reader.cancelReading()
        }

        if Task.isCancelled {
            writer.cancelWriting()
            try? FileManager.default.removeItem(at: out)
            throw Failure.cancelled
        }
        guard ok else {
            writer.cancelWriting()
            try? FileManager.default.removeItem(at: out)
            throw reader.status == .failed ? Failure.cannotRead : Failure.cannotWrite
        }
        await writer.finishWriting()
        guard writer.status == .completed else {
            try? FileManager.default.removeItem(at: out)
            throw Failure.cannotWrite
        }
        progress(1)
        return out
    }

    /// Scale the stored (unrotated) frame so its long side is `longSide`,
    /// never upscaling, with even dimensions for the encoder.
    static func outputSize(natural: CGSize, longSide: Int) -> (Int, Int) {
        let w = abs(natural.width), h = abs(natural.height)
        guard w > 0, h > 0 else { return (longSide, longSide * 9 / 16) }
        let scale = min(1, Double(longSide) / Double(max(w, h)))
        func even(_ v: Double) -> Int { max(2, Int((v * scale).rounded()) & ~1) }
        return (even(Double(w)), even(Double(h)))
    }
}

/// A thread-safe "something failed" flag shared by the two writer queues.
private final class FailFlag: @unchecked Sendable {
    private let lock = NSLock()
    private var _value = false
    var value: Bool { lock.lock(); defer { lock.unlock() }; return _value }
    func set() { lock.lock(); _value = true; lock.unlock() }
}
