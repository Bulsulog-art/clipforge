import XCTest

/// Base for DentVideo's end-to-end tests. Every test launches the real app (DEBUG build) in demo
/// flow mode: the app starts as in normal use (bootstrap, snapshot, refresh, uploads) against an
/// in-process fake of the mobile API (App/Sources/Demo). `-DV…` flags shape that fake server.
/// After every test the app must still be running: a crash fails the test.
class DVTestCase: XCTestCase {
    var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    override func tearDownWithError() throws {
        if let app, app.state != .notRunning {
            XCTAssertEqual(app.state, .runningForeground, "the app is no longer in the foreground (crash?)")
        }
        app = nil
    }

    static func locale(_ lang: String) -> String {
        ["en": "en_US", "tr": "tr_TR", "de": "de_DE", "es": "es_ES", "fr": "fr_FR", "ja": "ja_JP", "ar": "ar_SA", "pl": "pl_PL"][lang] ?? "en_US"
    }

    /// Launch in flow mode. `flags` without the "DV" prefix: ["Net": "offline", "Upload": "fail"].
    @discardableResult
    func launch(_ flags: [String: String] = [:], lang: String = "en", reset: Bool = true, extra: [String] = []) -> XCUIApplication {
        let a = XCUIApplication()
        var args = ["-DVFlow", "1", "-DVReset", reset ? "1" : "0",
                    "-AppleLanguages", "(\(lang))", "-AppleLocale", Self.locale(lang)]
        for (k, v) in flags.sorted(by: { $0.key < $1.key }) { args += ["-DV\(k)", v] }
        a.launchArguments = args + extra
        a.launch()
        app = a
        return a
    }

    func el(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }

    @discardableResult
    func wait(_ e: XCUIElement, _ timeout: TimeInterval = 10, _ what: String = "", file: StaticString = #filePath, line: UInt = #line) -> XCUIElement {
        XCTAssertTrue(e.waitForExistence(timeout: timeout), "not shown: \(what.isEmpty ? e.description : what)", file: file, line: line)
        return e
    }

    func waitGone(_ e: XCUIElement, _ timeout: TimeInterval = 15, file: StaticString = #filePath, line: UInt = #line) {
        let p = NSPredicate(format: "exists == false")
        let r = XCTWaiter.wait(for: [expectation(for: p, evaluatedWith: e)], timeout: timeout)
        XCTAssertEqual(r, .completed, "still shown: \(e)", file: file, line: line)
    }

    func text(_ s: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", s)).firstMatch
    }

    func textContaining(_ s: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", s)).firstMatch
    }

    /// A tab: in the tab bar on iPhone; on iPad (iPadOS 18+) the tabs sit in the top bar and are
    /// not inside a tab bar element, so fall back to any button with that label.
    func tab(_ key: String, lang: String = "en") -> XCUIElement {
        let label = Strings.value(key, lang)
        let inBar = app.tabBars.buttons[label].firstMatch
        if inBar.exists { return inBar }
        let any = app.buttons.matching(NSPredicate(format: "label == %@", label)).firstMatch
        if any.waitForExistence(timeout: 2) { return any }
        return inBar
    }

    /// Focus a field, wait for the keyboard, type.
    func type(_ field: XCUIElement, _ s: String) {
        focus(field) { field.tap() }
        field.typeText(s)
    }

    /// Tap the field and wait until it has keyboard focus and the keyboard is up (one more tap
    /// if the first lands while a sheet or push is still settling).
    func focus(_ field: XCUIElement, tap: () -> Void) {
        for _ in 0..<2 {
            tap()
            if app.keyboards.firstMatch.waitForExistence(timeout: 1.5),
               (field.value(forKey: "hasKeyboardFocus") as? Bool) ?? true { return }
        }
    }

    /// Opening a link from outside, as a tap on a link in Mail or Safari does: the system opens
    /// the URL (not XCUIApplication.open, which on iOS 18 restarted the app without delivering
    /// the link: the app's routing state showed no link received). iOS may ask "Open in
    /// DentVideo?" first; answer it.
    func openLink(_ url: String) {
        XCUIDevice.shared.system.open(URL(string: url)!)
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let open = springboard.buttons["Open"]
        if open.waitForExistence(timeout: 3) { open.tap() }
    }

    func clear(_ field: XCUIElement) {
        // Focus the field, delete everything, check, and fall back to Select All when the cursor
        // did not land at the end.
        focus(field) { field.tap() }
        let n = (field.value as? String)?.count ?? 0
        field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: n + 2))
        let left = (field.value as? String) ?? ""
        if !left.isEmpty && left != field.placeholderValue {
            field.press(forDuration: 1.2)
            let all = app.menuItems["Select All"].exists ? app.menuItems["Select All"] : app.buttons["Select All"]
            if all.waitForExistence(timeout: 2) { all.tap() }
            field.typeText(XCUIKeyboardKey.delete.rawValue)
        }
    }

    /// Open a video of the week by its demo id (d1 … d5, v1 and v3 for the second-language versions).
    func openVideo(_ id: String) {
        let target = self.card(id)
        if !target.isHittable { app.swipeUp() }
        target.tap()
        // A tap that lands while the first load re-draws the list can be lost (seen once in
        // Arabic on iOS 26.4): one more tap on the card, never a pass without the detail.
        if !el("video.state").waitForExistence(timeout: 4), target.exists, target.isHittable { target.tap() }
        wait(el("video.state"), 8, "video detail")
    }

    /// A week card, scrolled to when it is further down: the week is a lazy list, so on a small
    /// screen (iPhone SE) a card below the fold may not exist until it is scrolled near.
    @discardableResult
    func card(_ id: String, file: StaticString = #filePath, line: UInt = #line) -> XCUIElement {
        let element = el("card.\(id)")
        if !element.waitForExistence(timeout: 6) {
            wait(el("card.d1"), 12, "the week", file: file, line: line)
            var n = 0
            while !element.exists && n < 6 {
                app.swipeUp()
                n += 1
            }
        }
        return wait(element, 4, "card \(id)", file: file, line: line)
    }

    /// The navigation bar's back button to the screen titled `title`: on iOS 26 it is not always the
    /// bar's first button, so it is found by its identifier or label, the first button only as a last resort.
    func goBack(to title: String) {
        let bar = app.navigationBars.firstMatch
        let back = bar.buttons.matching(NSPredicate(format: "identifier == 'BackButton' OR label == %@ OR label == 'Back'", title)).firstMatch
        if back.waitForExistence(timeout: 3) {
            back.tap()
        } else {
            bar.buttons.element(boundBy: 0).tap()
        }
    }

    /// Scroll a Form until an element is on screen.
    func scrollTo(_ e: XCUIElement, max: Int = 6) {
        var n = 0
        while !(e.exists && e.isHittable) && n < max {
            app.swipeUp()
            n += 1
        }
    }
}

/// The app's own String Catalog, read from the repository (the simulator sees the Mac's files),
/// so the tests check the real texts in every language without copying them.
enum Strings {
    private static let catalog: [String: [String: String]] = {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("App/Resources/Localizable.xcstrings")
        // The runner reads the catalog from the checkout. A checkout under a privacy-protected
        // folder (~/Documents on a Mac) is not readable from the simulator: then a copy named by
        // DV_STRINGS_PATH (xcodebuild … TEST_RUNNER_DV_STRINGS_PATH=/tmp/…xcstrings) is used.
        let copy = ProcessInfo.processInfo.environment["DV_STRINGS_PATH"].map { URL(fileURLWithPath: $0) }
        guard let data = (try? Data(contentsOf: url)) ?? copy.flatMap({ try? Data(contentsOf: $0) }),
              let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let strings = root["strings"] as? [String: [String: Any]] else { return [:] }
        var out: [String: [String: String]] = [:]
        for (k, e) in strings {
            let locs = e["localizations"] as? [String: [String: Any]] ?? [:]
            var m: [String: String] = [:]
            for (l, v) in locs { m[l] = (v["stringUnit"] as? [String: Any])?["value"] as? String }
            out[k] = m
        }
        return out
    }()

    static func value(_ key: String, _ lang: String = "en") -> String {
        catalog[key]?[lang] ?? key
    }

    /// "%lld videos approved." with the numbers filled in.
    static func format(_ key: String, _ lang: String = "en", _ args: CVarArg...) -> String {
        String(format: value(key, lang), locale: Locale(identifier: lang), arguments: args)
    }
}
