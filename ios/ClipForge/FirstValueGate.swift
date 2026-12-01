import Foundation

/// When the app may put a paywall in front of someone.
///
/// Measured 2026-12-01 (docs/CLIPFORGE_MONETIZATION.md): 26 of the 29 people
/// who saw a paywall had never had a job, and 28 still held their free
/// credit. Most of those views came from the credit badge in Studio's
/// toolbar and the "Buy more credits" row, before the app had shown them
/// anything. Nobody bought.
///
/// The rule now: no paywall until the person has seen their first clips or
/// has run out of credits. Right after leaving their first finished clips,
/// the plans are offered once. Settings → Billing always stays open, so
/// someone who wants to buy first still can.
@MainActor
final class FirstValueGate: ObservableObject {
    static let shared = FirstValueGate()

    private static let seenKey = "clipforge.firstClipsSeen"
    private static let offeredKey = "clipforge.firstClipsPlansOffered"

    @Published private(set) var firstClipsSeen: Bool
    /// Set once, when the person leaves the screen with their first clips.
    @Published var offerPlansNow = false

    private static let sinceKey = "clipforge.firstValueGateSince"
    /// When this version first ran on the phone. Clips made before that were
    /// seen under the old app, so they open the gate without the offer.
    private let since: Date

    private init() {
        firstClipsSeen = UserDefaults.standard.bool(forKey: Self.seenKey)
        if let saved = UserDefaults.standard.object(forKey: Self.sinceKey) as? Date {
            since = saved
        } else {
            since = Date()
            UserDefaults.standard.set(since, forKey: Self.sinceKey)
        }
    }

    /// Pure rule, kept separate so it reads in one line.
    nonisolated static func mayOfferPlans(hasPaid: Bool, balance: Int, firstClipsSeen: Bool) -> Bool {
        hasPaid || firstClipsSeen || balance < 1
    }

    func mayOfferPlans(hasPaid: Bool, balance: Int) -> Bool {
        Self.mayOfferPlans(hasPaid: hasPaid, balance: balance, firstClipsSeen: firstClipsSeen)
    }

    /// The person has a finished clip on screen.
    func markClipsSeen() {
        guard !firstClipsSeen else { return }
        firstClipsSeen = true
        UserDefaults.standard.set(true, forKey: Self.seenKey)
        AnalyticsService.shared.track("first_clips_seen")
    }

    /// An account that already had finished jobs before this version was
    /// installed: open the gate quietly, without the one-time offer. A job
    /// that finished since then is left for the clips screen to count.
    func noteEarlierResults(readyJobsCreatedAt: [String]) {
        guard !firstClipsSeen else { return }
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let plain = ISO8601DateFormatter()
        let older = readyJobsCreatedAt.contains { raw in
            // Postgres sends microseconds ("…:16.123456+00:00"), which the
            // fractional formatter may refuse: fall back to the whole seconds (UTC).
            guard let d = iso.date(from: raw) ?? plain.date(from: raw)
                    ?? plain.date(from: String(raw.prefix(19)) + "Z") else { return false }
            return d < since
        }
        guard older else { return }
        firstClipsSeen = true
        UserDefaults.standard.set(true, forKey: Self.seenKey)
        UserDefaults.standard.set(true, forKey: Self.offeredKey)
    }

    /// Called when the clips screen closes: offer the plans once, after value.
    func leftClipsScreen(hasPaid: Bool) {
        guard firstClipsSeen, !hasPaid, !UserDefaults.standard.bool(forKey: Self.offeredKey) else { return }
        UserDefaults.standard.set(true, forKey: Self.offeredKey)
        offerPlansNow = true
    }
}
