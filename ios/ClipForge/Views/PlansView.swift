import SwiftUI
import RevenueCat

/// Subscription paywall. Uses RevenueCat offerings as the source of truth so
/// prices localize automatically (₺499 in TR, €13.99 in EU, etc.) and
/// promotional intro pricing surfaces if configured.
@MainActor
struct PlansView: View {
    @Environment(\.dismiss) private var dismiss
    @EnvironmentObject private var appState: AppState
    @StateObject private var rc = RevenueCatService.shared
    @StateObject private var credits = CreditsService.shared

    @State private var billing: BillingPeriod = .yearly
    @State private var purchasing: String?
    @State private var restoring = false
    @State private var restoreMessage: String?
    @State private var error: String?

    enum BillingPeriod: String, CaseIterable { case weekly, monthly, yearly }

    /// Why the plans are on screen. `.afterFirstClips` is the one moment the
    /// app offers them on its own (FirstValueGate): right after the person
    /// has seen what a credit turns into.
    enum Context: String { case standard, afterFirstClips }
    let context: Context

    /// Explicit: the private @State properties make the memberwise init private.
    init(context: Context = .standard) {
        self.context = context
    }

    private static let topUpId = "clipforge_credits_topup"

    private static let weeklyId  = "clipforge_plus_weekly"
    private static let monthlyId = "clipforge_plus_monthly"
    private static let yearlyId  = "clipforge_plus_yearly"

    private func productId(for period: BillingPeriod) -> String {
        switch period {
        case .weekly:  return Self.weeklyId
        case .monthly: return Self.monthlyId
        case .yearly:  return Self.yearlyId
        }
    }

    /// Allowances as actually granted by the RevenueCat webhook. These are
    /// the numbers a subscriber will hold us to, so they live next to the
    /// server's table in spirit — every one of them was stale.
    private func creditsLabel(for period: BillingPeriod) -> String {
        switch period {
        case .weekly:  return "30 credits / week"
        case .monthly: return "40 credits / month"
        case .yearly:  return "1,200 credits / year"
        }
    }

    private func priceSuffix(for period: BillingPeriod) -> String {
        switch period {
        case .weekly:  return "/wk"
        case .monthly: return "/mo"
        case .yearly:  return "/yr"
        }
    }

    /// Only things the app actually does today.
    ///
    /// This list used to sell "AI Face Swap" — a feature removed from the
    /// worker when the third-party provider was dropped — and "Auto-post to
    /// TikTok, Reels, Shorts, X", which is gated behind platform approvals we
    /// do not yet hold. Selling either is a refund request waiting to happen,
    /// and this app has already been rejected once over claims it could not
    /// back up. Anything added here must exist in the pipeline first.
    private let features = [
        "Up to 10 vertical clips from one video",
        "Word-by-word captions burned in, 5 styles",
        "A hook written for each clip",
        "Thumbnail generated for every clip",
        "Silences cut automatically",
        "Translate a clip into 15+ languages (2 cr)",
        "Your own voice on a clip (5 cr)",
        "No watermark, no outro",
        "Extra credit packs whenever you need them",
        "Cancel anytime",
    ]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    headerCard
                    if rc.hasPlus { currentPlanCard }
                    billingPicker
                    planContent
                    // The "Win-back offer" card promised $12.99/month to anyone who
                    // started to cancel. That offer hangs off the retired monthly
                    // plan, so a weekly or yearly member could never get it.
                    infoCard(
                        title: "Plus-only top-ups",
                        icon: "bolt.fill",
                        // Named three packs that have never existed in App Store
                        // Connect, so every one of them failed at the tap.
                        // Price from StoreKit only, in the reader's currency; the
                        // hard-coded "$4.99" was wrong outside the US store.
                        text: topUpText
                    )
                    legalFooter
                    if let error {
                        Text(error)
                            .font(.callout)
                            .foregroundStyle(.red)
                            .padding()
                            .background(Color.red.opacity(0.1))
                            .clipShape(.rect(cornerRadius: 12))
                    }
                    if let restoreMessage {
                        Text(restoreMessage)
                            .font(.footnote)
                            .foregroundStyle(.textSecondary)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal)
                    }
                }
                .padding()
            }
            .navigationTitle("Get Plus")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { dismiss() }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        Task { await performRestore() }
                    } label: {
                        if restoring {
                            ProgressView().controlSize(.small)
                        } else {
                            Text("Restore").font(.caption)
                        }
                    }
                    .disabled(restoring)
                }
            }
            .background(Color.appBackground.ignoresSafeArea())
            .task {
                AnalyticsService.shared.track("paywall_viewed", props: [
                    "kind": "plans",
                    "currentPeriod": billing.rawValue,
                    "context": context.rawValue,
                ])
                if rc.offerings == nil { await rc.refreshOfferings() }
                await credits.refresh()
            }
        }
    }

    // MARK: - Sections

    /// The paywall is often the first screen that explains the product, so it
    /// says what the app does before it says what it costs. "Unlock everything"
    /// told people nothing: they could not tell what they were buying.
    private var topUpText: String {
        if let price = rc.package(productId: Self.topUpId)?.storeProduct.localizedPriceString {
            return String(localized: "Run out before the next refill? Plus members can add 40 credits for \(price). They never expire while you're subscribed.")
        }
        return String(localized: "Run out before the next refill? Plus members can add 40 more credits. They never expire while you're subscribed.")
    }

    /// Yearly against 52 weeks of the weekly price, both read from StoreKit so
    /// the figure is true in every currency. Nil until both prices are loaded.
    private var yearlySavingsPercent: Int? {
        guard let weekly = rc.package(productId: Self.weeklyId)?.storeProduct.price,
              let yearly = rc.package(productId: Self.yearlyId)?.storeProduct.price else { return nil }
        let w = (weekly as NSDecimalNumber).doubleValue * 52
        let y = (yearly as NSDecimalNumber).doubleValue
        guard w > 0, y > 0, y < w else { return nil }
        return Int(((1 - y / w) * 100).rounded(.down))
    }

    @ViewBuilder
    private var headerCard: some View {
        if context == .afterFirstClips {
            // Honest about what happened and what Plus adds; no countdowns,
            // no "special offer". Prices are in the plan card, from StoreKit.
            VStack(alignment: .leading, spacing: 10) {
                Text("Want more clips like these?")
                    .font(.largeTitle.bold())
                    .minimumScaleFactor(0.75)
                    .fixedSize(horizontal: false, vertical: true)
                Text("Every new video uses 1 credit. Plus adds credits every week or every year, removes the watermark and lets you top up when you run low.")
                    .foregroundStyle(.textSecondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            standardHeader
        }
    }

    private var standardHeader: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("One long video in.\nTen short ones out.")
                .font(.largeTitle.bold())
                .minimumScaleFactor(0.75)
                .fixedSize(horizontal: false, vertical: true)
            Text("Upload a video, and in about a minute you get vertical clips with captions burned in, a hook on each one and a thumbnail ready to post. No editing.")
                .foregroundStyle(.textSecondary)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var currentPlanCard: some View {
        HStack(spacing: 10) {
            Image(systemName: "checkmark.seal.fill")
                .foregroundStyle(.green)
            VStack(alignment: .leading, spacing: 2) {
                Text("You're on Plus")
                    .font(.callout.bold())
                if let renews = rc.plusRenewsAt {
                    Text("Renews \(renews.formatted(date: .abbreviated, time: .omitted))")
                        .font(.caption2)
                        .foregroundStyle(.textSecondary)
                }
            }
            Spacer()
        }
        .padding()
        .background(Color.green.opacity(0.12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.green.opacity(0.4), lineWidth: 1))
        .clipShape(.rect(cornerRadius: 12))
    }

    private var billingPicker: some View {
        VStack(spacing: 6) {
            // Two terms only. Monthly was dropped: a third option made the
            // decision harder without giving anyone a reason to buy.
            Picker("Billing period", selection: $billing) {
                Text("Weekly").tag(BillingPeriod.weekly)
                Text("Yearly").tag(BillingPeriod.yearly)
            }
            .pickerStyle(.segmented)
            .onChange(of: billing) { _, _ in Task { await Haptics.impact(.light) } }

            // Highlight the savings on the currently selected period, computed
            // from the two StoreKit prices (a fixed "86%" was only true in USD).
            // Substantiated numbers only: nothing shown until both are loaded.
            if billing == .yearly, let pct = yearlySavingsPercent {
                Text("\(pct)% less than paying weekly for a year")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.green)
            }
        }
        .padding(.horizontal)
    }

    @ViewBuilder
    private var planContent: some View {
        if rc.loadingOfferings && rc.offerings == nil {
            ProgressView("Loading pricing…")
                .frame(maxWidth: .infinity, minHeight: 180)
                .padding()
                .background(Color.cardBackground)
                .clipShape(.rect(cornerRadius: 18))
        } else if let offerings = rc.offerings {
            planCard(offerings: offerings)
        } else {
            offeringsFailedCard
        }
    }

    private var offeringsFailedCard: some View {
        VStack(spacing: 12) {
            Image(systemName: "wifi.exclamationmark")
                .font(.system(size: 36))
                .foregroundStyle(.orange)
            Text("Couldn't load pricing")
                .font(.headline)
            if let err = rc.offeringsError {
                Text(err)
                    .font(.caption)
                    .foregroundStyle(.textSecondary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal)
            }
            Button("Retry") {
                Task { await rc.refreshOfferings() }
            }
            .buttonStyle(.borderedProminent)
            .tint(.brand)
        }
        .frame(maxWidth: .infinity)
        .padding()
        .background(Color.cardBackground)
        .clipShape(.rect(cornerRadius: 18))
    }

    private func planCard(offerings: Offerings) -> some View {
        let productId = productId(for: billing)
        let pkg = rc.package(productId: productId)
        let activeProduct = rc.activeProductId

        return VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                Text("Plus").font(.title.bold())
                if activeProduct == productId {
                    Text("CURRENT")
                        .font(.caption2.bold())
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(Color.green)
                        .foregroundStyle(.white)
                        .clipShape(.capsule)
                }
                Spacer()
                if let pkg {
                    HStack(alignment: .firstTextBaseline, spacing: 2) {
                        Text(pkg.storeProduct.localizedPriceString)
                            .font(.title.bold())
                        Text(priceSuffix(for: billing))
                            .foregroundStyle(.textSecondary)
                    }
                } else {
                    Text("—").font(.title.bold()).foregroundStyle(.textSecondary.opacity(0.6))
                }
            }

            if let pkg, let intro = pkg.storeProduct.introductoryDiscount {
                introBadge(intro)
            }

            Text(creditsLabel(for: billing))
                .foregroundStyle(.brand)
                .font(.callout.bold())

            VStack(alignment: .leading, spacing: 6) {
                ForEach(features, id: \.self) { f in
                    HStack(alignment: .top, spacing: 6) {
                        Image(systemName: "checkmark.circle.fill")
                            .foregroundStyle(.brand)
                            .font(.caption)
                            .padding(.top, 3)
                        Text(f).font(.callout)
                    }
                }
            }

            Button {
                Task { await performPurchase(productId: productId) }
            } label: {
                HStack {
                    Spacer()
                    if purchasing == productId { ProgressView().tint(.white) }
                    Text(buttonLabel(productId: productId))
                        .fontWeight(.semibold)
                    Spacer()
                }
                .padding()
                .background(activeProduct == productId ? Color.gray.opacity(0.5) : Color.brand)
                .foregroundStyle(.white)
                .clipShape(.rect(cornerRadius: 12))
            }
            .disabled(purchasing != nil || pkg == nil || activeProduct == productId)
        }
        .padding()
        .background(Color.brand.opacity(0.08))
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(Color.brand, lineWidth: 1.5))
        .clipShape(.rect(cornerRadius: 18))
    }

    /// Button copy for the subscribe CTA. We intentionally do NOT branch into
    /// a "Start free trial" label here even if ASC happens to have an
    /// introductory free-trial offer attached — the product decision (2026-05)
    /// is no free trial on any subscription. If a paid intro discount is
    /// present, the introBadge already surfaces it ("$0.99 for 1 week" etc.),
    /// so the CTA can stay a clean "Subscribe".
    private func buttonLabel(productId: String) -> String {
        if purchasing == productId { return "Processing…" }
        if rc.activeProductId == productId { return "Current plan" }
        return "Subscribe"
    }

    private func introBadge(_ intro: StoreProductDiscount) -> some View {
        HStack(spacing: 6) {
            Image(systemName: "gift.fill").foregroundStyle(.green)
            Text(introCopy(intro))
                .font(.caption.weight(.semibold))
                .foregroundStyle(.green)
        }
    }

    private func introCopy(_ intro: StoreProductDiscount) -> String {
        let period = intro.subscriptionPeriod
        let unit = unitWord(period.unit, count: period.value)
        switch intro.paymentMode {
        case .freeTrial:
            // Defensive: per product decision (2026-05) no free-trial intro
            // offer should be configured in ASC. If one ever sneaks in, label
            // it as the intro pricing it really is (zero cost) rather than
            // promoting "free trial" copy.
            return "Intro: free for \(period.value) \(unit)"
        case .payAsYouGo, .payUpFront:
            return "\(intro.localizedPriceString) for \(period.value) \(unit)"
        }
    }

    private func unitWord(_ unit: SubscriptionPeriod.Unit, count: Int) -> String {
        let base: String
        switch unit {
        case .day: base = "day"
        case .week: base = "week"
        case .month: base = "month"
        case .year: base = "year"
        }
        return count == 1 ? base : "\(base)s"
    }

    private func infoCard(title: String, icon: String, text: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Label(title, systemImage: icon)
                .font(.caption.bold())
                .foregroundStyle(.brand)
            Text(text)
                .font(.footnote)
                .foregroundStyle(.textSecondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding()
        .background(Color.cardBackground)
        .clipShape(.rect(cornerRadius: 14))
    }

    /// Apple-mandated subscription disclosure + ToS / Privacy links.
    /// App Store reviewers explicitly check for this in subscription paywalls.
    private var legalFooter: some View {
        VStack(spacing: 8) {
            Text("Subscription auto-renews. Cancel any time in Settings → Apple ID → Subscriptions, at least 24 hours before the period ends. Payment is charged to your Apple ID account.")
                .font(.caption2)
                .foregroundStyle(.textSecondary)
                .multilineTextAlignment(.center)
            HStack(spacing: 14) {
                Link("Terms of Service",
                     destination: URL(string: "https://clipforge.bulsulabs.com/legal/terms") ?? URL(string: "https://clipforge.bulsulabs.com")!)
                Text("·").foregroundStyle(.textSecondary.opacity(0.6))
                Link("Privacy Policy",
                     destination: URL(string: "https://clipforge.bulsulabs.com/legal/privacy") ?? URL(string: "https://clipforge.bulsulabs.com")!)
            }
            .font(.caption2.weight(.semibold))
        }
        .padding(.top, 4)
    }

    // MARK: - Actions

    private func performPurchase(productId: String) async {
        guard let pkg = rc.package(productId: productId) else {
            error = PaywallError.missingProduct(productId).errorDescription
            await Haptics.notify(.error)
            return
        }
        await Haptics.impact(.medium)
        purchasing = productId
        defer { purchasing = nil }
        do {
            let didPurchase = try await rc.purchase(pkg)
            if didPurchase {
                AnalyticsService.shared.track("sub_purchased", props: [
                    "product": productId,
                ])
                // Force-flush so the row lands even if the user immediately
                // backgrounds the app to bask in the purchase confirmation.
                await AnalyticsService.shared.flushNow()
                await credits.refresh()
                dismiss()
            }
        } catch {
            self.error = (error as NSError).localizedDescription
            await Haptics.notify(.error)
        }
    }

    private func performRestore() async {
        restoring = true
        restoreMessage = nil
        error = nil
        defer { restoring = false }
        do {
            let info = try await rc.restore()
            await credits.refresh()
            if info.entitlements.active.isEmpty {
                restoreMessage = "No active purchases found on this Apple ID."
                await Haptics.notify(.warning)
            } else {
                restoreMessage = "Purchases restored ✓"
                await Haptics.notify(.success)
                try? await Task.sleep(nanoseconds: 1_200_000_000)
                dismiss()
            }
        } catch {
            self.error = error.localizedDescription
            await Haptics.notify(.error)
        }
    }
}
