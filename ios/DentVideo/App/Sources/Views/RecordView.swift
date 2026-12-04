import SwiftUI
import UIKit
import AVKit
import DentVideoCore

/// The practice plan: the filming cards of the clinic's videos, recording with the card on screen,
/// and the uploads on their way. Accounts whose plan has no own recordings see a neutral note.
struct RecordView: View {
    @Environment(AppModel.self) private var model
    @State private var recordingCard: CardChoice?

    struct CardChoice: Identifiable, Hashable {
        let id: String
        let title: String
        let card: ShootCard?
    }

    private var canRecord: Bool { model.me?.plan?.recordings ?? false }

    /// The newest five cards, one per title.
    private var cards: [CardChoice] {
        var seen = Set<String>()
        return model.items.compactMap { i -> CardChoice? in
            guard let c = i.shootCard, seen.insert(i.title).inserted else { return nil }
            return CardChoice(id: i.id, title: i.title, card: c)
        }
        .prefix(5)
        .map { $0 }
    }

    private var clips: [VideoItem] { model.items.filter { $0.kind == .recording } }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Theme.s4) {
                    if !canRecord {
                        MessageView(icon: "video.slash", title: L("record.notIncluded.title"), message: L("record.notIncluded.body")) { EmptyView() }
                            .frame(maxWidth: .infinity)
                            .dvCard()
                    } else {
                        Text(L("record.intro")).font(.body).foregroundStyle(Theme.body).fixedSize(horizontal: false, vertical: true)
                        uploads
                        if cards.isEmpty {
                            Text(L("record.noCards")).font(.subheadline).foregroundStyle(Theme.body)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        ForEach(cards) { c in CardView(choice: c) { recordingCard = c } }
                        Button { recordingCard = CardChoice(id: "free", title: L("record.free"), card: nil) } label: {
                            Label(L("record.free"), systemImage: "video")
                        }
                        .buttonStyle(.dvSecondary)
                        .accessibilityIdentifier("record.free")
                        if !clips.isEmpty { finished }
                    }
                }
                .padding(.horizontal, Theme.gutter)
                .padding(.top, Theme.s1)
                .padding(.bottom, Theme.s6)
                .readableWidth()
            }
            .background(Theme.paper.ignoresSafeArea())
            .navigationTitle(L("record.title"))
            .navigationBarTitleDisplayMode(.large)
            .refreshable { await model.refresh() }
            .navigationDestination(for: String.self) { VideoDetailView(itemID: $0) }
            .fullScreenCover(item: $recordingCard) { c in CameraScreen(choice: c) }
            .task {
                guard model.isDemo("camera-live", "camera-denied") else { return }
                try? await Task.sleep(for: .milliseconds(400))
                recordingCard = cards.first ?? CardChoice(id: "free", title: L("record.free"), card: nil)
            }
        }
    }

    @ViewBuilder private var uploads: some View {
        let list = model.uploads.active
        if !list.isEmpty {
            VStack(alignment: .leading, spacing: Theme.s3) {
                Text(L("record.uploads")).font(.headline).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                ForEach(Array(list.enumerated()), id: \.element.id) { n, e in
                    if n > 0 { Divider() }
                    UploadRow(entry: e)
                }
            }
            .padding(Theme.s4)
            .dvCard()
        }
    }

    private var finished: some View {
        VStack(alignment: .leading, spacing: Theme.s3) {
            Text(L("record.clips")).font(Theme.display(.title3)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
            ForEach(clips) { item in
                NavigationLink(value: item.id) { VideoCard(item: item, compact: true) }.buttonStyle(.plain)
            }
        }
        .padding(.top, 8)
    }
}

/// One filming card: what to say, in order.
struct CardView: View {
    let choice: RecordView.CardChoice
    let record: () -> Void
    @State private var open = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        VStack(alignment: .leading, spacing: Theme.s3) {
            Button { motion(reduceMotion) { open.toggle() } } label: {
                HStack(alignment: .firstTextBaseline) {
                    VStack(alignment: .leading, spacing: Theme.s1) {
                        Text(choice.title).font(.headline).foregroundStyle(Theme.ink).multilineTextAlignment(.leading)
                            .fixedSize(horizontal: false, vertical: true)
                        if let m = choice.card?.minutes {
                            Label(L("record.minutes", Int(m.rounded())), systemImage: "timer").font(.footnote).foregroundStyle(Theme.muted)
                        }
                    }
                    Spacer(minLength: Theme.s2)
                    Image(systemName: "chevron.down")
                        .font(.subheadline.weight(.semibold))
                        .rotationEffect(.degrees(open ? 180 : 0))
                        .foregroundStyle(Theme.muted)
                        .accessibilityHidden(true)
                }
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityValue(open ? L("common.expanded") : L("common.collapsed"))
            if open, let card = choice.card {
                CardText(card: card)
                    .padding(Theme.s4)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Theme.sand, in: RoundedRectangle(cornerRadius: Theme.radiusSmall, style: .continuous))
            }
            Button(action: record) { Label(L("record.start"), systemImage: "record.circle") }
                .buttonStyle(.dvPrimary)
                .accessibilityIdentifier("record.start")
        }
        .padding(Theme.s4)
        .dvCard()
    }
}

struct CardText: View {
    let card: ShootCard
    var inverted = false

    var body: some View {
        VStack(alignment: .leading, spacing: Theme.s3) {
            block(L("card.opening"), [card.opening])
            block(L("card.points"), card.points)
            block(L("card.closing"), [card.closing])
            if let a = card.avoid, !a.isEmpty { block(L("card.avoid"), a) }
            if !inverted, let s = card.setup, !s.isEmpty { block(L("card.setup"), s) }
        }
    }

    private func block(_ title: String, _ lines: [String]) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.caption.weight(.semibold)).textCase(.uppercase).foregroundStyle(inverted ? Color.white.opacity(0.75) : Theme.teal)
            ForEach(lines, id: \.self) { l in
                HStack(alignment: .firstTextBaseline, spacing: Theme.s2) {
                    if lines.count > 1 { Text("•").foregroundStyle(inverted ? Color.white.opacity(0.75) : Theme.teal) }
                    Text(l).foregroundStyle(inverted ? Color.white : Theme.ink).fixedSize(horizontal: false, vertical: true)
                }
                .font(inverted ? .title3 : .body)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

struct UploadRow: View {
    let entry: UploadCenter.Entry
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var type

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            // The size under the title at the largest text sizes: beside it, it squeezed the title
            // to a few letters a line ("Wel-", "come t…").
            let row = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout())
            row {
                Text(entry.title).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.ink).lineLimit(type.isAccessibilitySize ? 4 : 2)
                if !type.isAccessibilitySize { Spacer() }
                Text(ByteCountFormatter.string(fromByteCount: entry.bytes, countStyle: .file)).font(.caption).foregroundStyle(Theme.muted)
            }
            switch entry.state {
            case .waiting:
                Text(L("upload.waiting")).font(.footnote).foregroundStyle(Theme.muted)
            case .uploading:
                ProgressView(value: entry.progress).tint(Theme.teal)
                    .accessibilityLabel(L("upload.uploading"))
                    .accessibilityValue(entry.progress.formatted(.percent.precision(.fractionLength(0)).locale(L10n.locale)))
                Text(L("upload.background")).font(.caption).foregroundStyle(Theme.muted)
            case .processing:
                Label(L("upload.processing"), systemImage: "gearshape.2").font(.footnote).foregroundStyle(Theme.body)
            case .done:
                Label(L("upload.done"), systemImage: "checkmark.circle").font(.footnote).foregroundStyle(Theme.teal)
            case .failed:
                Text(L("upload.problem.\(entry.problem?.rawValue ?? "server")")).font(.footnote).foregroundStyle(Theme.danger).fixedSize(horizontal: false, vertical: true)
                HStack(spacing: 16) {
                    if entry.problem != .tooLarge && entry.problem != .type && entry.problem != .needsPlan {
                        Button(L("common.retry")) { model.uploads.retry(entry.id) }.frame(minHeight: 44)
                            // VoiceOver says which upload: several can be listed.
                            .accessibilityLabel("\(L("common.retry")): \(entry.title)")
                            .accessibilityIdentifier("upload.retry")
                    }
                    Button(L("upload.remove"), role: .destructive) { model.uploads.remove(entry.id) }.frame(minHeight: 44)
                        .accessibilityLabel("\(L("upload.remove")): \(entry.title)")
                        .accessibilityIdentifier("upload.remove")
                }
                .font(.subheadline.weight(.semibold))
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("upload.\(entry.state.rawValue)")
    }
}

/// Full-screen camera with the card on screen. After a take: watch it, keep it or record again.
struct CameraScreen: View {
    let choice: RecordView.CardChoice
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var camera = CameraModel()
    @State private var showCard = true
    /// Height of the camera screen: the filming card may use the room down to the record button on
    /// tall phones instead of stopping halfway through a line.
    @State private var liveHeight: CGFloat = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            switch camera.access {
            case .unknown:
                ProgressView().tint(.white)
            case .denied:
                MessageView(icon: "video.slash", title: L("camera.denied.title"), message: L("camera.denied.body")) {
                    Button(L("camera.openSettings")) {
                        if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
                    }
                    .buttonStyle(.dvPrimary)
                    Button(L("common.close")) { dismiss() }.buttonStyle(.dvSecondary)
                }
                .background(Theme.paper, in: RoundedRectangle(cornerRadius: Theme.radius, style: .continuous))
                .padding(Theme.gutter)
            case .granted:
                if let take = camera.take { review(take) } else { live }
            }
        }
        .task {
            #if DEBUG
            if model.isDemo("camera-live") { camera.access = .granted; camera.demo = true; return }
            if model.isDemo("camera-denied") { camera.access = .denied; return }
            if model.isDemo("flow") {
                camera.demo = true
                camera.access = DemoFlags.camera == "denied" ? .denied : .granted
                return
            }
            #endif
            await camera.prepare()
        }
        .onDisappear {
            camera.shutdown()
            camera.discardTake()
        }
        .statusBarHidden()
    }

    private var live: some View {
        ZStack {
            Group {
                #if DEBUG
                if camera.demo { DemoCameraBackdrop() } else { CameraPreview(session: camera.engine.session) }
                #else
                CameraPreview(session: camera.engine.session)
                #endif
            }
            .ignoresSafeArea()
            .accessibilityHidden(true)
            VStack(spacing: 12) {
                HStack {
                    Button { dismiss() } label: { Image(systemName: "xmark").font(.title3.weight(.semibold)).frame(width: 44, height: 44) }
                        .accessibilityLabel(L("common.close"))
                        .accessibilityIdentifier("camera.close")
                        .disabled(camera.isRecording)
                    Spacer()
                    if camera.isRecording {
                        Text(Duration.seconds(camera.elapsed).formatted(.time(pattern: .minuteSecond)))
                            .font(.headline.monospacedDigit())
                            .padding(.horizontal, 12).padding(.vertical, 6)
                            .background(Color.red, in: Capsule())
                            .accessibilityLabel(L("camera.recording"))
                    }
                    Spacer()
                    Button { camera.flip() } label: { Image(systemName: "arrow.triangle.2.circlepath.camera").font(.title3).frame(width: 44, height: 44) }
                        .accessibilityLabel(L("camera.flip"))
                        .disabled(camera.isRecording)
                }
                .foregroundStyle(.white)
                .padding(.horizontal)

                if let card = choice.card {
                    VStack(alignment: .leading, spacing: 8) {
                        Button { motion(reduceMotion) { showCard.toggle() } } label: {
                            Label(showCard ? L("camera.hideCard") : L("camera.showCard"), systemImage: showCard ? "eye.slash" : "text.alignleft")
                                .font(.footnote.weight(.semibold))
                                .frame(minHeight: 44)
                        }
                        .foregroundStyle(.white)
                        if showCard {
                            ScrollView { CardText(card: card, inverted: true).frame(maxWidth: .infinity, alignment: .leading) }
                                .frame(maxHeight: max(400, liveHeight - 330))
                        }
                    }
                    .padding(Theme.s4)
                    .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: Theme.radius, style: .continuous))
                    .background(Color.black.opacity(0.35), in: RoundedRectangle(cornerRadius: Theme.radius, style: .continuous))
                    .environment(\.colorScheme, .dark)
                    .padding(.horizontal)
                    .frame(maxWidth: 560)
                }
                if camera.failed {
                    Text(L("camera.failed")).font(.footnote).foregroundStyle(.white).padding(8).background(.black.opacity(0.6), in: Capsule())
                }
                Spacer()
                Button { camera.toggleRecording() } label: {
                    ZStack {
                        Circle().strokeBorder(.white, lineWidth: 4).frame(width: 78, height: 78)
                        if camera.isRecording {
                            RoundedRectangle(cornerRadius: 6).fill(Color.red).frame(width: 30, height: 30)
                        } else {
                            Circle().fill(Color.red).frame(width: 62, height: 62)
                        }
                    }
                }
                .accessibilityLabel(camera.isRecording ? L("camera.stop") : L("camera.record"))
                .accessibilityIdentifier("camera.record")
                .padding(.bottom, 24)
            }
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { liveHeight = $0 }
    }

    private func review(_ take: URL) -> some View {
        VStack(spacing: 16) {
            TakePlayer(url: take)
                .clipShape(RoundedRectangle(cornerRadius: Theme.radius, style: .continuous))
                .padding(.horizontal)
            Text(L("camera.review")).font(.subheadline).foregroundStyle(.white.opacity(0.8)).multilineTextAlignment(.center).padding(.horizontal)
            HStack(spacing: 12) {
                Button(L("camera.retake")) { camera.discardTake() }.buttonStyle(.dvSecondary)
                    .accessibilityIdentifier("camera.retake")
                Button(L("camera.use")) {
                    model.uploads.enqueue(file: take, title: choice.title)
                    camera.take = nil
                    dismiss()
                }
                .buttonStyle(.dvPrimary)
                .accessibilityIdentifier("camera.use")
            }
            .padding(.horizontal)
            .padding(.bottom, 24)
        }
    }
}

/// The take just recorded, played once per take (not rebuilt on every redraw).
struct TakePlayer: View {
    let url: URL
    @State private var player: AVPlayer?
    var body: some View {
        Group { if let player { PlayerController(player: player) } else { Color.black } }
            .task(id: url) {
                let p = AVPlayer(url: url)
                player = p
                p.play()
            }
            .accessibilityLabel(L("camera.review"))
    }
}

#Preview { RecordView().environment(AppModel.preview()) }
