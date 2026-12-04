import Foundation
import Photos

/// Saves a video to Photos (add-only permission: the app never reads the library) and answers
/// the new asset's identifier, which Instagram's library link can open.
enum PhotoSaver {
    enum Failure: Error { case denied, failed }

    static func saveVideo(at url: URL) async throws -> String? {
        #if DEBUG
        // Demo mode (UI tests, screenshots): the Photos answer comes from -DVPhotos.
        if DemoFlags.active {
            if DemoFlags.photos == "denied" { throw Failure.denied }
            return "demo-asset"
        }
        #endif
        let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
        guard status == .authorized || status == .limited else { throw Failure.denied }
        let box = IdentifierBox()
        do {
            try await PHPhotoLibrary.shared().performChanges {
                let req = PHAssetCreationRequest.forAsset()
                // The web's download name, so an export from Photos (AirDrop, Files) keeps it.
                let options = PHAssetResourceCreationOptions()
                options.originalFilename = url.lastPathComponent
                req.addResource(with: .video, fileURL: url, options: options)
                box.value = req.placeholderForCreatedAsset?.localIdentifier
            }
        } catch {
            throw Failure.failed
        }
        return box.value
    }

    private final class IdentifierBox: @unchecked Sendable { var value: String? }
}
