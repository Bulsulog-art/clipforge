import SwiftUI
import AVFoundation
import Observation
import DentVideoCore

/// Plays one narrator's short sample, one at a time: the static files the web's voice cards play
/// (dentvideo.com/dentvideo/voices/<language>-<narrator>.mp3, es-americas-<narrator>.mp3 for a
/// Spanish clinic in the Americas; about 120 KB; nothing is generated).
/// Downloaded only when the clinic taps Listen. A second tap, another sample, another language or
/// leaving the screen stops it. In demo mode (screenshots, UI tests) nothing is downloaded: the
/// button shows "Stop" for ten seconds, as it would while a sample plays (long enough for a screenshot).
@MainActor
@Observable
final class VoicePreview {
    /// The narrator being played ("female", "male"), nil when quiet.
    private(set) var playing: String?
    @ObservationIgnored private var player: AVAudioPlayer?
    @ObservationIgnored private var task: Task<Void, Never>?

    func toggle(_ narrator: String, language: String, country: String) {
        let was = playing
        stop()
        guard was != narrator, let path = NarratorVoices.samplePath(language: language, narrator: narrator, country: country) else { return }
        playing = narrator
        task = Task { [weak self] in
            if Self.isDemo {
                try? await Task.sleep(for: .seconds(10))
            } else if let url = URL(string: path, relativeTo: Config.site)?.absoluteURL {
                await self?.play(url)
            }
            guard !Task.isCancelled else { return }
            self?.finished(narrator)
        }
    }

    func stop() {
        task?.cancel()
        task = nil
        player?.stop()
        player = nil
        playing = nil
    }

    private func play(_ url: URL) async {
        do {
            let (data, response) = try await URLSession.shared.data(from: url)
            guard !Task.isCancelled, (response as? HTTPURLResponse)?.statusCode == 200 else { return }
            // Heard with the silent switch on, like the videos (VideoDetailView's player).
            try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
            try? AVAudioSession.sharedInstance().setActive(true)
            let p = try AVAudioPlayer(data: data)
            player = p
            guard p.play() else { return }
            while p.isPlaying, !Task.isCancelled {
                try? await Task.sleep(for: .milliseconds(200))
            }
        } catch {
            // No connection or a broken file: the button simply goes back to "Listen".
        }
    }

    private func finished(_ narrator: String) {
        guard playing == narrator else { return }
        player = nil
        playing = nil
        task = nil
    }

    private static var isDemo: Bool {
        #if DEBUG
        return DemoFlags.active
        #else
        return false
        #endif
    }
}

/// One narrator: tap the row to choose it, "Listen" to hear its sample first (the web's voice card).
struct VoiceRow: View {
    let narrator: String
    let chosen: Bool
    let language: String
    /// The clinic's country: a Spanish clinic in the Americas hears the Latin American voices.
    let country: String
    let voices: VoicePreview
    let choose: () -> Void
    @Environment(\.dynamicTypeSize) private var type

    private var name: String { narrator == "male" ? L("voice.male") : L("voice.female") }

    var body: some View {
        let layout = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: Theme.s2)) : AnyLayout(HStackLayout(spacing: Theme.s3))
        layout {
            Button(action: choose) {
                HStack(spacing: Theme.s3) {
                    Image(systemName: chosen ? "checkmark.circle.fill" : "circle")
                        .font(.title3)
                        .foregroundStyle(chosen ? Theme.teal : Theme.muted)
                        .accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(name).font(.body.weight(.semibold)).foregroundStyle(Theme.ink)
                        if chosen {
                            Text(L("voice.chosen")).font(.caption.weight(.medium)).foregroundStyle(Theme.teal)
                        }
                    }
                    .fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                }
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(name)
            .accessibilityAddTraits(chosen ? [.isButton, .isSelected] : [.isButton])
            .accessibilityIdentifier("voice.\(narrator)")
            if NarratorVoices.samplePath(language: language, narrator: narrator, country: country) != nil {
                let on = voices.playing == narrator
                Button {
                    voices.toggle(narrator, language: language, country: country)
                } label: {
                    Label(on ? L("voice.stop") : L("voice.listen"), systemImage: on ? "stop.fill" : "play.fill")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Theme.teal)
                        .padding(.horizontal, Theme.s3)
                        .frame(minHeight: 44)
                        .background(Theme.teal.opacity(0.1), in: Capsule())
                        .contentShape(Capsule())
                }
                .buttonStyle(.borderless)
                .accessibilityLabel("\(on ? L("voice.stop") : L("voice.listen")): \(name)")
                .accessibilityIdentifier("voice.listen.\(narrator)")
            }
        }
        .padding(.vertical, 2)
        // The separator under the card starts at the row's edge, as under Tone and Address; left to
        // the list it began at the Listen button (the first text it found).
        .alignmentGuide(.listRowSeparatorLeading) { _ in 0 }
    }
}

/// Settings → Second language (Practice): every weekly video is also made in it, narrated and
/// captioned, with the same checks (web Settings → Second language). Saved on its own route, so
/// the clinic forms never overwrite it; "None" removes it.
struct SecondLanguageForm: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let primary: String
    @State private var choice: String
    @State private var saving = false
    private let initial: String

    init(primary: String, initial: String?) {
        self.primary = primary
        let start = ClinicProfile.allowsSecondLanguage(initial, primary: primary) ? (initial ?? "") : ""
        self.initial = start
        _choice = State(initialValue: start)
    }

    var body: some View {
        Form {
            Section {
                Picker(L("settings.secondLanguage"), selection: $choice) {
                    Text(L("secondLanguage.none")).tag("")
                    ForEach(ClinicProfile.secondLanguageChoices(for: primary), id: \.self) { code in
                        Text(L10n.languageName(code)).tag(code)
                    }
                }
                .pickerStyle(.inline)
                .labelsHidden()
                .accessibilityIdentifier("secondLanguage.picker")
            } header: {
                Text(L("settings.secondLanguage"))
            } footer: {
                Text(L("secondLanguage.lead"))
            }
            .dvFormRows()
        }
        .tint(Theme.teal)
        .scrollContentBackground(.hidden)
        .background(Theme.paper.ignoresSafeArea())
        .navigationTitle(L("settings.secondLanguage"))
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                Button(L("common.save")) {
                    Task {
                        saving = true
                        defer { saving = false }
                        if await model.saveSecondLanguage(choice.isEmpty ? nil : choice) { dismiss() }
                    }
                }
                .disabled(saving || choice == initial)
                .accessibilityIdentifier("secondLanguage.save")
            }
        }
    }
}
