import XCTest

/// Practice (web #293, #288): every week video also comes as a second-language version, labelled
/// with its language under its original; the second language is chosen in Settings (Practice only);
/// the narrator is chosen from two voices, each with a sample to hear first.
final class PracticeJourneyTests: DVTestCase {
    private func openSettings() {
        wait(el("card.d1"), 12)
        tab("tab.settings").tap()
    }

    // MARK: Versions in the week

    func testASecondLanguageVersionIsLabelledUnderItsOriginal() {
        launch()
        let original = wait(el("card.d1"), 12)
        let version = card("v1")
        let label = Strings.format("version.label", "en", "Spanish")
        XCTAssertTrue(version.label.contains(label), version.label)
        XCTAssertFalse(original.label.contains(label), "the original carries no version label")
        // Right under its original, before the next video of the week (the order itself: WeekBoardTests).
        XCTAssertGreaterThan(version.frame.minY, original.frame.minY)
        let next = el("card.d2")
        if next.exists { XCTAssertLessThan(version.frame.minY, next.frame.minY) }
        // Its own video: its own state, its own post kit; no change request (week videos only).
        openVideo("v1")
        XCTAssertEqual(wait(el("video.version")).label, label)
        XCTAssertEqual(el("video.state").label, Strings.value("state.approved"))
        wait(el("video.post"))
        XCTAssertFalse(el("video.change").exists)
    }

    func testTheVersionLabelIsInTheAppsLanguage() {
        for (lang, name) in [("tr", "İngilizce"), ("de", "Englisch")] {
            launch(lang: lang)
            wait(el("card.d1"), 12, "\(lang): the week")
            let version = card("v1")
            let label = Strings.format("version.label", lang, name)
            XCTAssertTrue(version.label.contains(label), "\(lang): \(version.label)")
            app.terminate()
        }
        app = nil
    }

    // MARK: Second language (Settings, Practice only)

    func testChooseASecondLanguage() {
        launch()
        openSettings()
        let row = wait(el("settings.secondLanguage"))
        XCTAssertTrue(row.label.contains("Spanish"), row.label)
        row.tap()
        let save = wait(el("secondLanguage.save"))
        // Nothing to save until the choice changes: Save does nothing (a toolbar button's enabled
        // state is not reported reliably to XCUITest, so the behaviour is checked).
        save.tap()
        XCTAssertFalse(textContaining(Strings.value("secondLanguage.saved")).waitForExistence(timeout: 2))
        XCTAssertTrue(el("secondLanguage.save").exists, "still on the form")
        // The videos' own language is never offered.
        XCTAssertFalse(text("English").exists)
        let french = text("French")
        scrollTo(french)
        french.tap()
        save.tap()
        wait(textContaining(Strings.value("secondLanguage.saved")), 8, "saved notice")
        let after = wait(el("settings.secondLanguage"))
        XCTAssertTrue(after.label.contains("French"), after.label)
    }

    func testRemoveTheSecondLanguage() {
        launch()
        openSettings()
        wait(el("settings.secondLanguage")).tap()
        wait(text(Strings.value("secondLanguage.none"))).tap()
        wait(el("secondLanguage.save")).tap()
        wait(textContaining(Strings.value("secondLanguage.saved")), 8, "saved notice")
        let after = wait(el("settings.secondLanguage"))
        XCTAssertTrue(after.label.contains(Strings.value("secondLanguage.none")), after.label)
    }

    func testARefusedSaveStaysOnTheFormAndSaysSo() {
        launch(["SecondLanguage": "fail"])
        openSettings()
        wait(el("settings.secondLanguage")).tap()
        let french = text("French")
        scrollTo(french)
        french.tap()
        wait(el("secondLanguage.save")).tap()
        wait(textContaining(Strings.value("error.generic")), 8, "the error")
        XCTAssertTrue(el("secondLanguage.save").exists, "stays on the form")
        // Back in Settings, the old choice is still shown. The error banner covers the navigation
        // bar for a few seconds (a tap there closes the banner), so it goes first.
        waitGone(textContaining(Strings.value("error.generic")), 10)
        goBack(to: Strings.value("tab.settings"))
        XCTAssertTrue(wait(el("settings.secondLanguage")).label.contains("Spanish"))
    }

    func testStarterHasNoSecondLanguage() {
        launch(["Plan": "starter"])
        openSettings()
        wait(el("settings.videos"))
        XCTAssertFalse(el("settings.secondLanguage").exists)
    }

    // MARK: Narrator voice

    func testChooseTheNarratorAfterListening() {
        launch()
        openSettings()
        wait(el("settings.videos")).tap()
        let female = wait(el("voice.female")), male = wait(el("voice.male"))
        XCTAssertTrue(female.isSelected, "the clinic's voice is chosen")
        XCTAssertFalse(male.isSelected)
        // The sample's transcript, in the videos' language.
        XCTAssertTrue(wait(el("voice.sampleText")).label.contains("gumline"))
        // Listening does not choose.
        let listen = wait(el("voice.listen.male"))
        XCTAssertEqual(listen.label, "\(Strings.value("voice.listen")): \(Strings.value("voice.male"))")
        XCTAssertGreaterThanOrEqual(listen.frame.height, 44)
        listen.tap()
        XCTAssertEqual(el("voice.listen.male").label, "\(Strings.value("voice.stop")): \(Strings.value("voice.male"))")
        XCTAssertFalse(el("voice.male").isSelected)
        // Only one sample plays: the other one stops the first.
        el("voice.listen.female").tap()
        XCTAssertEqual(el("voice.listen.male").label, "\(Strings.value("voice.listen")): \(Strings.value("voice.male"))")
        el("voice.listen.female").tap()
        XCTAssertEqual(el("voice.listen.female").label, "\(Strings.value("voice.listen")): \(Strings.value("voice.female"))")
        // Choosing does.
        el("voice.male").tap()
        XCTAssertTrue(el("voice.male").isSelected)
        XCTAssertFalse(el("voice.female").isSelected)
        el("videos.save").tap()
        wait(textContaining(Strings.value("settings.saved")), 8, "saved notice")
        wait(el("settings.videos")).tap()
        XCTAssertTrue(wait(el("voice.male")).isSelected, "the choice was kept")
    }
}
