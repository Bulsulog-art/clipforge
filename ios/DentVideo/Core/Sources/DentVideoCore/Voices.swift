import Foundation

/// The narrator voices a clinic hears before choosing one: a short sample per language and narrator,
/// static files on dentvideo.com (web/public/dentvideo/voices, made once; nothing is generated when
/// the app plays one). Mirrors web/src/lib/dentvid/voices.ts (VOICE_SAMPLE_TEXT, AMERICAS_SPANISH, voiceSampleUrl);
/// WebParityTests fails if they drift apart.
public enum NarratorVoices {
    /// What each sample says, in the videos' language (shown under the cards as its transcript): a
    /// short, neutral line about brushing, no claim, no price, no clinic.
    public static let sampleText: [String: String] = [
        "en": "Hi there. Today we'll look at how to brush gently along the gumline, twice a day, for two minutes.",
        "tr": "Merhaba. Bugün dişlerinizi diş eti hizasında nazikçe, günde iki kez ve ikişer dakika nasıl fırçalayacağınızı anlatıyoruz.",
        "de": "Hallo. Heute zeigen wir Ihnen, wie Sie zweimal täglich zwei Minuten lang sanft am Zahnfleischrand entlang putzen.",
        "es": "Hola. Hoy vemos cómo cepillarte con suavidad junto a la encía, dos veces al día y durante dos minutos.",
        "fr": "Bonjour. Aujourd'hui, nous voyons comment brosser doucement le long de la gencive, deux fois par jour, pendant deux minutes.",
        "ja": "こんにちは。今日は、歯ぐきの境目に沿ってやさしく歯をみがく方法を、一日二回、二分ずつご紹介します。",
        "ar": "مرحبًا. نتعرّف اليوم على طريقة تنظيف الأسنان بلطف على امتداد خط اللثة، مرتين يوميًا لمدة دقيقتين.",
        "pl": "Dzień dobry. Dziś pokażemy, jak delikatnie szczotkować zęby wzdłuż linii dziąseł, dwa razy dziennie przez dwie minuty.",
    ]

    /// The countries whose Spanish videos are narrated by the Latin American voices (web voices.ts
    /// AMERICAS_SPANISH, worker dental/locale.ts): the US, Canada, Mexico, Central and South America
    /// and the Caribbean. Spain, and every other country, keeps the Castilian ones.
    public static let americasSpanish: Set<String> = [
        "US", "CA", "MX", "GT", "SV", "HN", "NI", "CR", "PA", "CU", "DO", "PR",
        "CO", "VE", "EC", "PE", "BO", "CL", "AR", "UY", "PY",
    ]

    /// Is this clinic's Spanish narrated by the Latin American voices? (web americasSpanish)
    public static func isAmericasSpanish(language: String, country: String?) -> Bool {
        language.lowercased().prefix(2) == "es"
            && americasSpanish.contains((country ?? "").trimmingCharacters(in: .whitespacesAndNewlines).uppercased())
    }

    /// The sample's path on the site ("/dentvideo/voices/es-male.mp3"), or nil when there is none
    /// (Italian and Portuguese videos, an unknown narrator). A Spanish clinic in the Americas hears
    /// the Latin American voice that narrates its videos ("es-americas-male.mp3"); the transcript
    /// under the cards is the same sentence (web VOICE_SAMPLE_TEXT_ES_AMERICAS).
    public static func samplePath(language: String, narrator: String, country: String?) -> String? {
        guard sampleText[language] != nil, ClinicProfile.narratorVoices.contains(narrator) else { return nil }
        let file = isAmericasSpanish(language: language, country: country) ? "es-americas" : language
        return "/dentvideo/voices/\(file)-\(narrator).mp3"
    }
}
