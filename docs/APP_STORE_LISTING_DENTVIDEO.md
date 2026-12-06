# DentVideo for iPhone: App Store Connect listing (paste-ready)

Everything to paste into App Store Connect for the DentVideo app (`com.bulsulabs.dentvideo`),
version 1.0, in eight languages. Setup steps, the demo-account script and the build pipeline are in
`docs/APP_STORE_DENTVIDEO.md`; in-app purchase design is in `docs/DENTVIDEO_IAP_PLAN.md` (branch
`claude/dentvideo-iap-server`).

**This listing is written for the build that sells the two plans with In-App Purchase** (sign-up,
clinic setup, preview and paywall in the app, `DENTVIDEO_IAP_PLAN.md` §6; built since #189). It also
describes the Practice plan as the owner approved it on 2026-12-02 (`docs/PRACTICE_PLAN.md`: seven
videos a week, each also in a second language) and the narrator voice choice (web #288, app
`claude/ios-dec02`). Updated 2026-12-02: subtitles and keywords from the research in §8.
Updated 2026-12-05 (ASO plan, Option A): keywords, promotional text and description for en-US, tr
and de-DE (§2, §8); the other five languages, the subtitles, What's New and the screenshots are
unchanged. The 8-screenshot set is planned, not adopted (§6 "Next").

Every value to paste is in a code block (GitHub shows a copy button on each). The tag after the
opening fence (`id=en-US.subtitle` and so on) is for the checker and is not part of the text.

Check after any edit:

```
python3 scripts/dentvideo-appstore-listing-check.py docs/APP_STORE_LISTING_DENTVIDEO.md \
  [--shots-dir <folder with en/ tr/ ... ipad-en/>] [--shots-script ios/DentVideo/scripts/appstore_shots.py]
```

It checks every length below, keyword bytes and form, banned words (superlatives, "free",
discounts, guarantees, medical promises, prices, web purchase), digits, links, that each language
has every field, and, with the options, that the screenshot files exist at the accepted sizes and
that the captions here are the ones printed on the images.

---

## 0. Apple's limits (read from Apple's documentation on 2026-11-17)

| Field | Limit | Source |
|---|---|---|
| Name | 2 to 30 characters | [App information](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information) |
| Subtitle | 30 characters | same page |
| Promotional text | 170 characters (can be changed without a new version) | [Platform version information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information) |
| Description | 4000 characters, plain text | same page |
| Keywords | **100 bytes** (not characters: a Turkish, Polish, German, Spanish or French letter with an accent is 2 bytes, Arabic 2, Japanese 3), each keyword longer than two characters, no names of other apps or companies, no repeat of the app or company name | same page |
| What's New | 4000 characters; **not shown for the first version of an app** | same page |
| App Review notes | 4000 bytes | same page |
| In-App Purchase display name | 2 to 30 characters; subscription display names must not contain diacritics, emoji or special characters | [In-App Purchase information](https://developer.apple.com/help/app-store-connect/reference/in-app-purchases-and-subscriptions/in-app-purchase-information/), [Auto-renewable subscription information](https://developer.apple.com/help/app-store-connect/reference/in-app-purchases-and-subscriptions/auto-renewable-subscription-information/) |
| In-App Purchase description | 45 characters | In-App Purchase information |

Apple's older "Creating your product page" article still says 35 / 55 for In-App Purchase names and
descriptions; App Store Connect's own reference says 30 / 45, so the stricter numbers are used.

---

## 1. App information (shared by all languages)

| Field | Value |
|---|---|
| Name (every language) | `DentVideo` |
| Primary language | English (U.S.) |
| Bundle ID / SKU | `com.bulsulabs.dentvideo` / `dentvideo-ios` |
| Primary category | **Business** |
| Secondary category | **Photo & Video** |
| Copyright | `2026 BLS AI AUTOMATION DOO` |
| Content rights | No third-party content (the videos are made for the clinic; music and voices are licensed by us) |
| License agreement | Apple's standard EULA, plus our Terms linked in every description (guideline 3.1.2) |
| Price | Free download; the plans are In-App Purchases (§4) |

**Why Business first.** The app is software a dental clinic uses to run one part of its business:
reviewing, approving and posting the clinic's own patient-education videos, and recording the
dentist for them. Its users are clinic staff, not patients. **Photo & Video second**, because what
the user does all day in it is watch, save, post and record video. **Not Medical, not Health &
Fitness**: the app does not diagnose, treat or advise anyone about their health, and those
categories would set the wrong expectation and bring the medical-app checks (guideline 1.4.1) that
do not apply.

### URLs (all answered 200 on 2026-11-17 and again on 2026-12-02, with the 16 voice samples the app plays)

| Language | Support URL | Marketing URL | Privacy Policy URL |
|---|---|---|---|
| en-US | `https://dentvideo.com/help` | `https://dentvideo.com` | `https://dentvideo.com/privacy` |
| tr | `https://dentvideo.com/tr/help` | `https://dentvideo.com/tr` | `https://dentvideo.com/tr/privacy` |
| de-DE | `https://dentvideo.com/de/help` | `https://dentvideo.com/de` | `https://dentvideo.com/de/privacy` |
| es-ES | `https://dentvideo.com/es/help` | `https://dentvideo.com/es` | `https://dentvideo.com/es/privacy` |
| fr-FR | `https://dentvideo.com/fr/help` | `https://dentvideo.com/fr` | `https://dentvideo.com/fr/privacy` |
| ja | `https://dentvideo.com/ja/help` | `https://dentvideo.com/ja` | `https://dentvideo.com/ja/privacy` |
| ar-SA | `https://dentvideo.com/ar/help` | `https://dentvideo.com/ar` | `https://dentvideo.com/ar/privacy` |
| pl | `https://dentvideo.com/pl/help` | `https://dentvideo.com/pl` | `https://dentvideo.com/pl/privacy` |

The terms pages (`/terms`, `/<lang>/terms`) also answered 200. The help page carries the contact
address hello@dentvideo.com (Apple: the support URL must lead to contact information). The
localized home pages answer with a trailing slash as a 308 redirect, so paste them without it.

### Age rating questionnaire

Apple computes the rating; these are the honest answers.

| Section | Item | Answer | Why |
|---|---|---|---|
| In-App Controls | Parental Controls | No | |
| | Age Assurance | No | |
| Capabilities | Unrestricted Web Access | No | Links (privacy, terms, Apple's subscription page) open outside the app; there is no browser |
| | User-Generated Content | No | A clinic's recordings are seen only by that clinic; nothing is distributed to other users |
| | Social Media | No | No feed, likes or comments; posting happens in the other app, from the clinic's own account |
| | Messaging and Chat | No | |
| | Advertising | No | |
| Mature Themes | Profanity, Horror, Alcohol/Tobacco/Drugs | None | |
| Medical or Wellness | Medical or Treatment Information | **Frequent** | Every video is dental patient education about a treatment or care topic |
| | Health or Wellness Topics | **Yes** | Some videos are about home care (brushing, flossing) |
| Sexuality or Nudity | all three | None | |
| Violence | all four | None | |
| Chance-Based | Gambling, Simulated Gambling, Contests, Loot Boxes | None | |

Expected result: **16+** (driven by "Frequent" medical or treatment information). That does not
matter for a business app; guideline 2.3.6 wants honest answers. "Infrequent" would give 13+, but
it would not be true (owner decision 4).

**Regulated Medical Devices** (App information; asked because of the "Frequent" answer, for the
EU/EEA, UK and US): **No, the app is not a regulated medical device** in any of the three. It does
not diagnose, monitor or treat; it shows a clinic its own marketing videos.

**Digital Services Act**: the account is a trader (the company sells to businesses). App Store
Connect shows the company's address, phone and email to EU customers; this is set once per account
(Business section), not per app.

---

## 2. Metadata per language

Name is `DentVideo` everywhere. Plan names stay "Starter" and "Practice" in every language, as on
the website and in the app. The words for the filming card follow the app and the screenshots in
each language. Practice-only features (the second language, recording) are marked "(Practice
plan)" in every description (guideline 2.3.2: say which features need which purchase). The
subtitle carries each language's main search word ("dentists", "Zahnärzte", "clínicas dentales" …),
because Apple indexes name and subtitle with more weight than the keyword field (§8).

Changes of 2026-12-05 (en-US, tr, de-DE only; Option A of the ASO plan, name stays `DentVideo`):

- **Keywords**: en-US `content` → `explainer`; tr `diş hekimi,dişçi,…,içerik` →
  `hekimi,hekimliği,…,poliklinik,…,eğitim` ("diş" is already in the subtitle, "dişçi" is the
  patients' word and brings the wrong audience); de-DE adds `Zahnarzt` and `Erklärvideo`, drops
  `Zahnmedizin` and `Marketing` (compounds are not split by store search, so "Zahnärzte" in the
  subtitle does not reliably match "zahnarzt"). Reasons and sources: §8.
- **Promotional text**: leads with the difference (every script checked for clinical accuracy and the
  country's health-advertising rules before the dentist sees it; approve on the phone, post from the
  clinic's own accounts) instead of the weekly routine. It changes without a new version, so the
  old text (in git history) can be tried again later.
- **Description**: one sentence added at the end of the second paragraph, because honesty about AI
  requires it (`docs/POSITIONING.md`): "The scripts are written with AI, and the narration is a
  synthetic voice." / "Senaryolar yapay zekâyla yazılır; seslendirmede sentetik bir ses
  kullanılır." / "Die Skripte werden mit KI geschrieben, die Sprecherstimme ist synthetisch." The
  rest of each description is unchanged and every length stays well inside the limit.

### English (en-US, primary)

Subtitle (30)

```text id=en-US.subtitle
Patient videos for dentists
```

Promotional text (170)

```text id=en-US.promo
Each script is checked for clinical accuracy and your country's health-advertising rules before you see it. Approve on your phone, post from your clinic's own accounts.
```

Keywords (100 bytes)

```text id=en-US.keywords
dental,dentistry,clinic,practice,marketing,social media,explainer,captions,education,orthodontist
```

Description (4000)

```text id=en-US.description
DentVideo makes short patient-education videos for dental clinics. Every Monday, new videos arrive on your phone, ready for you to review: five a week on Starter, seven on Practice.

Each video is narrated and captioned in your language, with your clinic's name, colors and logo. Before you see a script, software checks it for clinical accuracy and against your country's health-advertising rules. Nothing is published without your approval, and you post from your own accounts. The scripts are written with AI, and the narration is a synthetic voice.

THIS WEEK
Watch each video full screen, read the check notes, then approve or decline it. You can also approve all ready videos at once.

POST
Save a video to Photos and copy its caption and hashtags in one tap, then open Instagram, TikTok or the app you post with. Each video has a suggested day and time, with optional reminders.

TWO LANGUAGES (Practice plan)
Every weekly video also comes in a second language you choose, narrated and captioned in that language and checked the same way. Each version is its own video, labelled with its language, to approve and post on its own.

RECORD
Film yourself while a filming card on screen shows what to say. Your clip uploads in the background; we edit it and add captions and your logo. (Practice plan)

OFFLINE
Approved videos stay on your phone, ready to post.

VOICE AND SETTINGS
Listen to both narrator voices of your video language and choose one. Clinic details, video language, tone and the closing line under every caption are in Settings too.

A notification on Monday morning tells you when your week is ready.

GETTING STARTED
Create your clinic's account in the app, add your clinic's details and see sample videos in your colors. Then choose a monthly plan: Starter for five videos a week, or Practice for seven, each also in a second language, plus your own recordings. Is your clinic already using DentVideo? Sign in with your account.

SUBSCRIPTIONS
Starter and Practice are auto-renewable monthly subscriptions. Payment is charged to your Apple Account when you confirm the purchase. The subscription renews each month unless it is cancelled at least 24 hours before the end of the current period. You can manage or cancel it in your Apple Account settings. Deleting your DentVideo account does not cancel an App Store subscription.

Available in English, German, Spanish, Turkish, French, Japanese, Arabic and Polish.

Terms of Use: https://dentvideo.com/terms
Privacy Policy: https://dentvideo.com/privacy
```

What's New in 1.0 (see the note in §0: App Store Connect does not show this field for a first
version; use it as TestFlight "What to Test" and keep it for 1.0.1)

```text id=en-US.whatsnew
First release: review, approve and post your weekly videos, listen to both narrator voices and choose one, record with filming cards, and get a notification when your week is ready. On Practice, every video also comes in a second language. Create your clinic's account and choose a plan in the app.
```

### Türkçe (tr)

```text id=tr.subtitle
Diş klinikleri için videolar
```

```text id=tr.promo
Her senaryo, siz görmeden önce klinik doğruluk ve ülkenizin sağlık tanıtım kuralları açısından kontrol edilir. Telefonunuzdan onaylayın, kendi hesaplarınızdan paylaşın.
```

```text id=tr.keywords
hekimi,hekimliği,hasta bilgilendirme,poliklinik,sosyal medya,altyazı,ortodonti,tanıtım,eğitim
```

```text id=tr.description
DentVideo, diş klinikleri için kısa hasta bilgilendirme videoları hazırlar. Her pazartesi yeni videolar incelemeniz için telefonunuza gelir: Starter'da haftada beş, Practice'te yedi.

Her video kendi dilinizde seslendirilir ve altyazılanır; kliniğinizin adını, renklerini ve logosunu taşır. Siz görmeden önce her senaryo, klinik doğruluk ve ülkenizin sağlık reklamı kuralları açısından yazılımla kontrol edilir. Onayınız olmadan hiçbir şey yayınlanmaz; paylaşımı kendi hesaplarınızdan yaparsınız. Senaryolar yapay zekâyla yazılır; seslendirmede sentetik bir ses kullanılır.

BU HAFTA
Her videoyu tam ekran izleyin, kontrol notlarını okuyun, sonra onaylayın ya da reddedin. Hazır olanların hepsini tek seferde de onaylayabilirsiniz.

PAYLAŞ
Videoyu Fotoğraflar'a kaydedin, açıklamayı ve etiketleri tek dokunuşla kopyalayın, sonra Instagram'ı, TikTok'u ya da paylaşım için kullandığınız uygulamayı açın. Her video için önerilen bir gün ve saat vardır; isterseniz hatırlatma da alırsınız.

İKİ DİL (Practice planı)
Her haftalık video, seçtiğiniz ikinci bir dilde de gelir; o dilde seslendirilir, altyazılanır ve aynı şekilde kontrol edilir. Her sürüm, dili belirtilmiş ayrı bir videodur; ayrıca onaylar ve paylaşırsınız.

KAYDET
Ne söyleyeceğinizi gösteren çekim kartı ekrandayken kendinizi çekin. Klibiniz arka planda yüklenir; biz düzenler, altyazıyı ve logonuzu ekleriz. (Practice planı)

ÇEVRİMDIŞI
Onayladığınız videolar telefonunuzda kalır, paylaşmaya hazırdır.

SES VE AYARLAR
Video dilinizdeki iki anlatıcı sesini de dinleyin ve birini seçin. Klinik bilgileri, video dili, üslup ve her açıklamanın altındaki kapanış cümlesi de Ayarlar'dadır.

Haftanız hazır olduğunda pazartesi sabahı bir bildirim gelir.

BAŞLARKEN
Kliniğinizin hesabını uygulamada oluşturun, klinik bilgilerinizi girin ve kendi renklerinizle hazırlanmış örnek videoları görün. Ardından aylık bir plan seçin: haftada beş video için Starter ya da haftada yedi video, her biri ikinci bir dilde de ve kendi kayıtlarınız için Practice. Kliniğiniz DentVideo'yu zaten kullanıyorsa hesabınızla giriş yapın.

ABONELİKLER
Starter ve Practice, otomatik yenilenen aylık aboneliklerdir. Ödeme, satın almayı onayladığınızda Apple Hesabınızdan alınır. Abonelik, mevcut dönemin bitiminden en az 24 saat önce iptal edilmezse her ay yenilenir. Aboneliği Apple Hesabı ayarlarınızdan yönetebilir veya iptal edebilirsiniz. DentVideo hesabınızı silmek App Store aboneliğini iptal etmez.

Türkçe, İngilizce, Almanca, İspanyolca, Fransızca, Japonca, Arapça ve Lehçe olarak kullanılabilir.

Kullanım Koşulları: https://dentvideo.com/tr/terms
Gizlilik Politikası: https://dentvideo.com/tr/privacy
```

```text id=tr.whatsnew
İlk sürüm: haftalık videolarınızı inceleyin, onaylayın ve paylaşın, iki anlatıcı sesini dinleyip birini seçin, çekim kartlarıyla kayıt yapın, haftanız hazır olduğunda bildirim alın. Practice'te her video ikinci bir dilde de gelir. Kliniğinizin hesabını oluşturup planınızı uygulamada seçin.
```

### Deutsch (de-DE)

```text id=de-DE.subtitle
Patientenvideos für Zahnärzte
```

```text id=de-DE.promo
Jedes Skript wird vor Ihrer Durchsicht auf fachliche Richtigkeit und die Werberegeln Ihres Landes geprüft. Am Telefon freigeben, von den Konten Ihrer Praxis posten.
```

```text id=de-DE.keywords
Zahnarzt,Zahnarztpraxis,Patientenaufklärung,Erklärvideo,Social Media,Untertitel,Kieferorthopädie
```

```text id=de-DE.description
DentVideo erstellt kurze Patientenvideos für Zahnarztpraxen. Jeden Montag kommen neue Videos auf Ihr Telefon, bereit zur Prüfung: fünf pro Woche mit Starter, sieben mit Practice.

Jedes Video ist in Ihrer Sprache vertont und untertitelt, mit Name, Farben und Logo Ihrer Praxis. Bevor Sie ein Skript sehen, prüft eine Software es auf fachliche Richtigkeit und auf die Werberegeln für Gesundheitsleistungen in Ihrem Land. Nichts wird ohne Ihre Freigabe veröffentlicht, und Sie posten von Ihren eigenen Konten. Die Skripte werden mit KI geschrieben, die Sprecherstimme ist synthetisch.

DIESE WOCHE
Jedes Video im Vollbild ansehen, die Prüfhinweise lesen, dann freigeben oder ablehnen. Alle fertigen Videos lassen sich auch auf einmal freigeben.

POSTEN
Video in Fotos sichern und Text samt Hashtags mit einem Tippen kopieren, dann Instagram, TikTok oder die App öffnen, mit der Sie posten. Zu jedem Video gibt es einen Vorschlag für Tag und Uhrzeit, auf Wunsch mit Erinnerung.

ZWEI SPRACHEN (Tarif Practice)
Jedes Wochenvideo kommt zusätzlich in einer zweiten Sprache Ihrer Wahl, in dieser Sprache vertont und untertitelt und genauso geprüft. Jede Fassung ist ein eigenes Video, mit ihrer Sprache gekennzeichnet, das Sie einzeln freigeben und posten.

AUFNEHMEN
Filmen Sie sich selbst, während eine Drehkarte im Bild zeigt, was Sie sagen. Der Clip wird im Hintergrund hochgeladen; wir schneiden ihn und fügen Untertitel und Ihr Logo hinzu. (Tarif Practice)

OFFLINE
Freigegebene Videos bleiben auf dem Telefon, bereit zum Posten.

STIMME UND EINSTELLUNGEN
Hören Sie beide Sprecherstimmen Ihrer Videosprache an und wählen Sie eine. Praxisdaten, Videosprache, Tonfall und den Schlusssatz unter jedem Text legen Sie ebenfalls in den Einstellungen fest.

Am Montagmorgen sagt Ihnen eine Mitteilung, dass Ihre Woche fertig ist.

SO STARTEN SIE
Legen Sie das Konto Ihrer Praxis in der App an, geben Sie die Praxisdaten ein und sehen Sie Beispielvideos in Ihren Farben. Danach wählen Sie einen Monatstarif: Starter mit fünf Videos pro Woche oder Practice mit sieben, jedes auch in einer zweiten Sprache, dazu Ihre eigenen Aufnahmen. Ihre Praxis nutzt DentVideo schon? Melden Sie sich mit Ihrem Konto an.

ABONNEMENTS
Starter und Practice sind sich automatisch verlängernde Monatsabonnements. Die Zahlung wird bei Bestätigung des Kaufs über Ihren Apple Account abgerechnet. Das Abonnement verlängert sich jeden Monat, sofern es nicht mindestens 24 Stunden vor Ende des laufenden Zeitraums gekündigt wird. Sie verwalten oder kündigen es in den Einstellungen Ihres Apple Accounts. Das Löschen Ihres DentVideo-Kontos kündigt kein App-Store-Abonnement.

Verfügbar auf Deutsch, Englisch, Spanisch, Türkisch, Französisch, Japanisch, Arabisch und Polnisch.

Nutzungsbedingungen: https://dentvideo.com/de/terms
Datenschutzerklärung: https://dentvideo.com/de/privacy
```

```text id=de-DE.whatsnew
Erste Version: Wochenvideos prüfen, freigeben und posten, beide Sprecherstimmen anhören und eine wählen, mit Drehkarten aufnehmen und benachrichtigt werden, sobald die Woche fertig ist. Mit Practice kommt jedes Video auch in einer zweiten Sprache. Praxiskonto anlegen und Tarif in der App wählen.
```

### Español (es-ES)

```text id=es-ES.subtitle
Vídeos para clínicas dentales
```

```text id=es-ES.promo
Los vídeos para pacientes de tu semana, en tu teléfono: míralos, apruébalos y publícalos desde las cuentas de tu clínica. Con Practice, cada vídeo también en otro idioma.
```

```text id=es-ES.keywords
dentista,odontología,educación del paciente,redes sociales,contenido,subtítulos,ortodoncia
```

```text id=es-ES.description
DentVideo prepara vídeos cortos de educación para pacientes para clínicas dentales. Cada lunes llegan vídeos nuevos a tu teléfono, listos para que los revises: cinco por semana con Starter, siete con Practice.

Cada vídeo va narrado y subtitulado en tu idioma, con el nombre, los colores y el logo de tu clínica. Antes de que veas un guion, un software lo revisa en cuanto a exactitud clínica y normas de publicidad sanitaria de tu país. Nada se publica sin tu aprobación y publicas desde tus propias cuentas.

ESTA SEMANA
Mira cada vídeo a pantalla completa, lee las notas de la revisión y apruébalo o recházalo. También puedes aprobar de una vez todos los que están listos.

PUBLICAR
Guarda el vídeo en Fotos y copia el texto con los hashtags en un toque; después abre Instagram, TikTok o la app con la que publicas. Cada vídeo trae un día y una hora sugeridos, con recordatorios opcionales.

DOS IDIOMAS (Plan Practice)
Cada vídeo semanal llega también en un segundo idioma que eliges, narrado y subtitulado en ese idioma y revisado igual. Cada versión es un vídeo aparte, marcado con su idioma, que apruebas y publicas por separado.

GRABAR
Grábate mientras una tarjeta de grabación en pantalla te indica qué decir. El clip se sube en segundo plano; lo editamos y añadimos subtítulos y tu logo. (Plan Practice)

SIN CONEXIÓN
Los vídeos aprobados se quedan en el teléfono, listos para publicar.

VOZ Y AJUSTES
Escucha las dos voces de narración del idioma de tus vídeos y elige una. En Ajustes están también los datos de la clínica, el idioma de los vídeos, el tono y la frase de cierre de cada texto.

El lunes por la mañana un aviso te dice que tu semana está lista.

PARA EMPEZAR
Crea la cuenta de tu clínica en la app, añade los datos de la clínica y mira vídeos de ejemplo con tus colores. Después elige un plan mensual: Starter, con cinco vídeos por semana, o Practice, con siete, cada uno también en un segundo idioma, además de tus propias grabaciones. ¿Tu clínica ya usa DentVideo? Inicia sesión con tu cuenta.

SUSCRIPCIONES
Starter y Practice son suscripciones mensuales de renovación automática. El pago se carga en tu cuenta de Apple al confirmar la compra. La suscripción se renueva cada mes salvo que se cancele al menos 24 horas antes del final del periodo en curso. Puedes gestionarla o cancelarla en los ajustes de tu cuenta de Apple. Eliminar tu cuenta de DentVideo no cancela una suscripción del App Store.

Disponible en español, inglés, alemán, turco, francés, japonés, árabe y polaco.

Términos de uso: https://dentvideo.com/es/terms
Política de privacidad: https://dentvideo.com/es/privacy
```

```text id=es-ES.whatsnew
Primera versión: revisa, aprueba y publica tus vídeos semanales, escucha las dos voces de narración y elige una, graba con tarjetas de grabación y recibe un aviso cuando tu semana esté lista. Con Practice, cada vídeo llega también en un segundo idioma. Crea la cuenta de tu clínica y elige un plan en la app.
```

### Français (fr-FR)

```text id=fr-FR.subtitle
Vidéos pour cabinets dentaires
```

```text id=fr-FR.promo
Les vidéos patients de votre semaine sur votre téléphone : regardez, validez, publiez depuis les comptes du cabinet. Avec Practice, chaque vidéo aussi en deuxième langue.
```

```text id=fr-FR.keywords
dentiste,chirurgien-dentiste,information patient,réseaux sociaux,contenu,sous-titres,orthodontie
```

```text id=fr-FR.description
DentVideo réalise de courtes vidéos d'information patient pour les cabinets dentaires. Chaque lundi, de nouvelles vidéos arrivent sur votre téléphone, prêtes à être vérifiées : cinq par semaine avec Starter, sept avec Practice.

Chaque vidéo est narrée et sous-titrée dans votre langue, aux nom, couleurs et logo de votre cabinet. Avant que vous ne voyiez un script, un logiciel le vérifie pour l'exactitude clinique et selon les règles de publicité en santé de votre pays. Rien n'est publié sans votre validation, et vous publiez depuis vos propres comptes.

CETTE SEMAINE
Regardez chaque vidéo en plein écran, lisez les notes de vérification, puis validez ou refusez. Vous pouvez aussi valider d'un coup toutes les vidéos prêtes.

PUBLIER
Enregistrez la vidéo dans Photos et copiez la légende et les hashtags d'un geste, puis ouvrez Instagram, TikTok ou l'app avec laquelle vous publiez. Chaque vidéo a un jour et une heure suggérés, avec rappels facultatifs.

DEUX LANGUES (Formule Practice)
Chaque vidéo de la semaine existe aussi dans une deuxième langue de votre choix, commentée et sous-titrée dans cette langue et vérifiée de la même façon. Chaque version est une vidéo à part, indiquée avec sa langue, à valider et publier séparément.

FILMER
Filmez-vous pendant qu'une fiche de tournage à l'écran vous indique quoi dire. Le clip s'envoie en arrière-plan ; nous le montons et ajoutons sous-titres et logo. (Formule Practice)

HORS LIGNE
Les vidéos validées restent sur le téléphone, prêtes à publier.

VOIX ET RÉGLAGES
Écoutez les deux voix off de la langue de vos vidéos et choisissez-en une. Les informations du cabinet, la langue des vidéos, le ton et la phrase de fin de chaque légende se règlent aussi dans les Réglages.

Le lundi matin, une notification vous prévient que votre semaine est prête.

POUR COMMENCER
Créez le compte de votre cabinet dans l'app, renseignez ses informations et découvrez des vidéos d'exemple à vos couleurs. Choisissez ensuite une formule mensuelle : Starter, avec cinq vidéos par semaine, ou Practice, avec sept, chacune aussi dans une deuxième langue, plus vos propres enregistrements. Votre cabinet utilise déjà DentVideo ? Connectez-vous avec votre compte.

ABONNEMENTS
Starter et Practice sont des abonnements mensuels à renouvellement automatique. Le paiement est débité de votre compte Apple à la confirmation de l'achat. L'abonnement se renouvelle chaque mois, sauf résiliation au moins 24 heures avant la fin de la période en cours. Vous pouvez le gérer ou le résilier dans les réglages de votre compte Apple. Supprimer votre compte DentVideo ne résilie pas un abonnement App Store.

Disponible en français, anglais, allemand, espagnol, turc, japonais, arabe et polonais.

Conditions d'utilisation : https://dentvideo.com/fr/terms
Politique de confidentialité : https://dentvideo.com/fr/privacy
```

```text id=fr-FR.whatsnew
Première version : vérifiez, validez et publiez vos vidéos de la semaine, écoutez les deux voix off et choisissez-en une, filmez avec des fiches de tournage et soyez prévenu quand votre semaine est prête. Avec Practice, chaque vidéo existe aussi dans une deuxième langue. Créez le compte du cabinet et choisissez une formule dans l'app.
```

### 日本語 (ja)

```text id=ja.subtitle
歯科医院の患者さん向け動画
```

```text id=ja.promo
今週の患者さん向け動画をスマホで。再生して承認し、医院のアカウントから投稿できます。Practiceなら、すべての動画が二つ目の言語でも届きます。
```

```text id=ja.keywords
歯医者,歯科医師,デンタル,クリニック,患者説明,SNS運用,字幕動画,矯正歯科
```

```text id=ja.description
DentVideoは、歯科医院のために短い患者さん向け説明動画を制作します。毎週月曜日に新しい動画がスマートフォンに届き、すぐに確認できます。Starterは毎週五本、Practiceは毎週七本です。

動画はご希望の言語でナレーションと字幕が入り、医院の名前・カラー・ロゴが入ります。台本はお届けする前に、臨床的な正確さと、国ごとの医療広告のルールについてソフトウェアでチェックしています。承認なしに公開されることはなく、投稿は医院ご自身のアカウントから行います。

今週
動画を全画面で再生し、チェックのメモを読んでから、承認または見送りを選びます。準備できた動画をまとめて承認することもできます。

投稿
ワンタップで動画を「写真」に保存し、キャプションとハッシュタグをコピー。あとはInstagramやTikTokなど、投稿に使うアプリを開くだけです。動画ごとにおすすめの曜日と時間があり、リマインダーも設定できます。

二つの言語（Practiceプラン）
毎週の動画が、お選びいただいた二つ目の言語でも届きます。その言語のナレーションと字幕が入り、同じようにチェックされます。各言語版は言語名つきの別の動画として、個別に承認・投稿できます。

撮影
話す内容を示す撮影カードを画面に表示したまま、ご自身を撮影できます。動画はバックグラウンドでアップロードされ、編集・字幕・ロゴ入れは私たちが行います。（Practiceプラン）

オフライン
承認した動画は端末に保存され、そのまま投稿できます。

声と設定
動画の言語の二つのナレーションの声を聞き比べて、ひとつを選べます。医院の情報、動画の言語、トーン、キャプションの締めのひと言も設定で変更できます。

その週の動画が準備できると、月曜の朝に通知でお知らせします。

はじめかた
アプリで医院のアカウントを作成し、医院の情報を入力すると、医院のカラーで作ったサンプル動画をご覧いただけます。そのうえで月額プランをお選びください。毎週五本の動画が届くStarterと、毎週七本の動画がそれぞれ二つ目の言語でも届き、ご自身で撮影した動画の編集も加わるPracticeがあります。すでにDentVideoをご利用の医院は、お持ちのアカウントでサインインしてください。

サブスクリプション
StarterとPracticeは、自動更新の月額サブスクリプションです。お支払いは購入の確定時にApple Accountに請求されます。現在の期間が終わる24時間前までに解約しない限り、毎月自動で更新されます。管理や解約はApple Accountの設定から行えます。DentVideoのアカウントを削除しても、App Storeのサブスクリプションは解約されません。

日本語、英語、ドイツ語、スペイン語、トルコ語、フランス語、アラビア語、ポーランド語に対応しています。

利用規約：https://dentvideo.com/ja/terms
プライバシーポリシー：https://dentvideo.com/ja/privacy
```

```text id=ja.whatsnew
最初のリリースです。毎週の動画の確認・承認・投稿、二つのナレーションの声の聞き比べと選択、撮影カードを使った撮影、準備完了のお知らせに対応しました。Practiceなら、すべての動画が二つ目の言語でも届きます。医院のアカウント作成とプランの選択もアプリでできます。
```

### العربية (ar-SA)

```text id=ar-SA.subtitle
فيديوهات لعيادات الأسنان
```

```text id=ar-SA.promo
فيديوهات توعية المرضى لهذا الأسبوع على هاتفك: شاهدها ووافق عليها ثم انشرها من حسابات عيادتك. مع Practice يصلك كل فيديو بلغة ثانية أيضًا.
```

```text id=ar-SA.keywords
طبيب أسنان,توعية المرضى,تواصل اجتماعي,محتوى,ترجمة
```

```text id=ar-SA.description
يُعدّ DentVideo فيديوهات قصيرة لتوعية المرضى لعيادات الأسنان. كل يوم اثنين تصل إلى هاتفك فيديوهات جديدة جاهزة لمراجعتك: خمسة أسبوعيًا في Starter، وسبعة في Practice.

كل فيديو بتعليق صوتي وترجمة بلغتك، ويحمل اسم عيادتك وألوانها وشعارها. قبل أن ترى أي نص، يراجعه برنامج من حيث الدقة السريرية وقواعد الإعلان الصحي في بلدك. لا يُنشر شيء دون موافقتك، وتنشر من حساباتك الخاصة.

هذا الأسبوع
شاهد كل فيديو بملء الشاشة، واقرأ ملاحظات المراجعة، ثم وافق أو ارفض. ويمكنك أيضًا الموافقة على كل الفيديوهات الجاهزة دفعة واحدة.

النشر
احفظ الفيديو في الصور وانسخ النص والوسوم بلمسة واحدة، ثم افتح Instagram أو TikTok أو التطبيق الذي تنشر منه. لكل فيديو يوم ووقت مقترحان، مع تذكيرات اختيارية.

بلغتين (باقة Practice)
يصلك كل فيديو أسبوعي أيضًا بلغة ثانية تختارها، بتعليق صوتي وترجمة بتلك اللغة، ويُراجَع بالطريقة نفسها. كل نسخة فيديو مستقل يحمل اسم لغته، توافق عليه وتنشره وحده.

التسجيل
صوّر نفسك وأمامك على الشاشة بطاقة تصوير تذكّرك بما تقوله. يُرفع المقطع في الخلفية، ثم نحرره ونضيف الترجمة وشعارك. (باقة Practice)

دون اتصال
تبقى الفيديوهات التي وافقت عليها على هاتفك، جاهزة للنشر.

الصوت والإعدادات
استمع إلى صوتَي الراوي بلغة فيديوهاتك واختر أحدهما. ومن الإعدادات أيضًا تضبط بيانات العيادة ولغة الفيديوهات والنبرة وجملة الختام أسفل كل نص.

يصلك إشعار صباح الاثنين عندما يصبح أسبوعك جاهزًا.

البداية
أنشئ حساب عيادتك في التطبيق، وأدخل بيانات العيادة، وشاهد فيديوهات نموذجية بألوانك. ثم اختر باقة شهرية: Starter بخمسة فيديوهات أسبوعيًا، أو Practice بسبعة، لكل منها نسخة بلغة ثانية، مع تسجيلاتك الخاصة. هل تستخدم عيادتك DentVideo بالفعل؟ سجّل الدخول بحسابك.

الاشتراكات
Starter وPractice اشتراكان شهريان يتجددان تلقائيًا. تُحتسب الدفعة على حساب Apple الخاص بك عند تأكيد الشراء. يتجدد الاشتراك كل شهر ما لم يُلغَ قبل نهاية الفترة الحالية بـ 24 ساعة على الأقل. يمكنك إدارة الاشتراك أو إلغاؤه من إعدادات حساب Apple. حذف حسابك في DentVideo لا يلغي اشتراك App Store.

متوفر بالعربية والإنجليزية والألمانية والإسبانية والتركية والفرنسية واليابانية والبولندية.

شروط الاستخدام: https://dentvideo.com/ar/terms
سياسة الخصوصية: https://dentvideo.com/ar/privacy
```

```text id=ar-SA.whatsnew
الإصدار الأول: راجع فيديوهاتك الأسبوعية ووافق عليها وانشرها، واستمع إلى صوتَي الراوي واختر أحدهما، وسجّل باستخدام بطاقات التصوير، واحصل على إشعار عندما يصبح أسبوعك جاهزًا. مع Practice يصلك كل فيديو بلغة ثانية أيضًا. أنشئ حساب عيادتك واختر باقتك من التطبيق.
```

### Polski (pl)

```text id=pl.subtitle
Filmy edukacyjne dla dentystów
```

```text id=pl.promo
Filmy dla pacjentów z tego tygodnia w telefonie: obejrzyj, zaakceptuj i opublikuj z kont gabinetu. W planie Practice każdy film także w drugim języku.
```

```text id=pl.keywords
stomatolog,stomatologia,gabinet,edukacja pacjenta,media społecznościowe,napisy,ortodoncja
```

```text id=pl.description
DentVideo przygotowuje krótkie filmy edukacyjne dla pacjentów gabinetów stomatologicznych. W każdy poniedziałek na Twój telefon trafiają nowe filmy, gotowe do przejrzenia: pięć tygodniowo w planie Starter, siedem w planie Practice.

Każdy film ma narrację i napisy w Twoim języku oraz nazwę, kolory i logo gabinetu. Zanim zobaczysz scenariusz, oprogramowanie sprawdza go pod kątem poprawności klinicznej i zasad reklamy usług zdrowotnych w Twoim kraju. Nic nie zostanie opublikowane bez Twojej akceptacji, a publikujesz z własnych kont.

TEN TYDZIEŃ
Obejrzyj każdy film na pełnym ekranie, przeczytaj uwagi ze sprawdzenia, a potem zaakceptuj lub odrzuć. Wszystkie gotowe filmy możesz też zaakceptować naraz.

PUBLIKACJA
Zapisz film w Zdjęciach i jednym dotknięciem skopiuj opis z hashtagami, potem otwórz Instagram, TikTok lub aplikację, w której publikujesz. Każdy film ma sugerowany dzień i godzinę oraz opcjonalne przypomnienia.

DWA JĘZYKI (Plan Practice)
Każdy cotygodniowy film trafia do Ciebie także w drugim, wybranym przez Ciebie języku, z narracją i napisami w tym języku i sprawdzony tak samo. Każda wersja to osobny film oznaczony swoim językiem, do osobnej akceptacji i publikacji.

NAGRYWANIE
Nagraj siebie, a karta nagrania na ekranie podpowie, co powiedzieć. Klip przesyła się w tle; montujemy go i dodajemy napisy oraz logo. (Plan Practice)

OFFLINE
Zaakceptowane filmy zostają w telefonie, gotowe do publikacji.

GŁOS I USTAWIENIA
Odsłuchaj oba głosy lektora w języku Twoich filmów i wybierz jeden. W Ustawieniach zmienisz też dane gabinetu, język filmów, ton i zdanie końcowe pod każdym opisem.

W poniedziałek rano powiadomienie informuje, że Twój tydzień jest gotowy.

NA POCZĄTEK
Załóż konto gabinetu w aplikacji, uzupełnij jego dane i obejrzyj przykładowe filmy w Twoich kolorach. Potem wybierz plan miesięczny: Starter z pięcioma filmami tygodniowo lub Practice z siedmioma, każdy także w drugim języku, oraz z Twoimi własnymi nagraniami. Twój gabinet już korzysta z DentVideo? Zaloguj się na swoje konto.

SUBSKRYPCJE
Starter i Practice to automatycznie odnawiane subskrypcje miesięczne. Płatność jest pobierana z Twojego konta Apple po potwierdzeniu zakupu. Subskrypcja odnawia się co miesiąc, chyba że zostanie anulowana co najmniej 24 godziny przed końcem bieżącego okresu. Możesz nią zarządzać lub ją anulować w ustawieniach konta Apple. Usunięcie konta DentVideo nie anuluje subskrypcji w App Store.

Dostępna po polsku, angielsku, niemiecku, hiszpańsku, turecku, francusku, japońsku i arabsku.

Warunki korzystania: https://dentvideo.com/pl/terms
Polityka prywatności: https://dentvideo.com/pl/privacy
```

```text id=pl.whatsnew
Pierwsza wersja: przeglądaj, akceptuj i publikuj cotygodniowe filmy, odsłuchaj oba głosy lektora i wybierz jeden, nagrywaj z kartami nagrania i otrzymuj powiadomienie, gdy tydzień jest gotowy. W planie Practice każdy film także w drugim języku. Załóż konto gabinetu i wybierz plan w aplikacji.
```

---

## 3. App Privacy ("Data Collection")

Derived from the code on `claude/dentvideo-ios-polish` (`Core/Sources/DentVideoCore/APIClient.swift`:
sign-in, devices, items, clinic, upload-url, recording, account/delete) and the server routes on
`claude/dentvideo-iap-server`. The app contains no analytics, advertising, crash-reporting or
tracking SDK; the only third-party SDK in the IAP build is RevenueCat (purchases).

**Tracking: No.** No data is used to track people across other companies' apps or websites, no
IDFA, no data broker. `NSPrivacyTracking` is `false` and there are no tracking domains.

### Current build (matches `ios/DentVideo/App/Resources/PrivacyInfo.xcprivacy` exactly)

| App Store Connect data type | Collected | Linked to user | Tracking | Purpose | What it is in the code |
|---|---|---|---|---|---|
| Contact Info → Email Address | Yes | Yes | No | App Functionality | sign-in (`POST session`), password reset |
| User Content → Photos or Videos | Yes | Yes | No | App Functionality | the dentist's recordings (`upload-url`, `recording`) |
| User Content → Audio Data | Yes | Yes | No | App Functionality | the sound of those recordings |
| User Content → Other User Content | Yes | Yes | No | App Functionality | clinic profile from Settings (`POST clinic`: name, city, country, language, services, tone, address, handle, booking link, brand colour, closing line, narrator voice) and decline notes (`PATCH items`) |
| Identifiers → Device ID | Yes | Yes | No | App Functionality | the APNs push token (`POST devices`) for the "week ready" notification; deleted on sign-out |
| Usage Data → Product Interaction | Yes | Yes | No | Analytics | approving a video records a `video_approved` event for the clinic (`dentvid_events`, first-party only) |
| Diagnostics → Crash Data, Performance Data | **No** | | | | no crash or performance SDK; crash reports a user chooses to share with developers are collected by Apple, not by the app |
| Location, Health & Fitness, Financial Info, Contacts, Browsing/Search History, Sensitive Info, Name, Phone, Physical Address, Other Diagnostic Data | No | | | | not collected |

Payment card data is never collected: Apple handles the payment.

### IAP build: add these two (and to `PrivacyInfo.xcprivacy` in the same PR as the paywall)

| Data type | Collected | Linked | Tracking | Purpose | Why |
|---|---|---|---|---|---|
| Purchases → Purchase History | Yes | Yes | No | App Functionality | RevenueCat and our webhook record which plan the clinic bought, renewals and refunds (RevenueCat's own guidance: linked when the app user id can be tied to an email, which ours is) |
| Identifiers → User ID | Yes | Yes | No | App Functionality | the account's id is passed to RevenueCat as `app_user_id` (`Purchases.logIn`) |

With in-app sign-up, the email address of a person who signs up but does not buy also receives up to
three "finish your setup" emails (`web/src/lib/dentvid/lifecycle.ts`). That is marketing for our own
product, so Email Address should then also carry the purpose **Developer's Advertising or
Marketing** (owner decision 5).

### Privacy policy check (dentvideo.com/privacy, read 2026-11-17)

The policy covers recordings, clinic data, approvals and Dodo billing. It does **not** mention the
iPhone app's push token, App Store / Apple billing or RevenueCat. Add before submitting (all eight
languages), suggested English text:

> **iPhone app.** If you allow notifications, we store your phone's push notification token with
> your account to send the "your week is ready" notice; it is deleted when you sign out on that
> phone, turn the notice off, or delete your account. If you subscribe in the app, Apple processes
> the payment; Apple and our subscription service provider RevenueCat, Inc. (USA) tell us which plan
> was bought, when it renews and whether it was refunded, linked to your DentVideo account. The app
> contains no advertising or tracking software.

---

## 4. In-app purchases (subscription group "DentVideo")

Product ids, levels and prices: `DENTVIDEO_IAP_PLAN.md` §1 and §2. Display names stay the plan names
used everywhere ("Starter", "Practice"): Apple does not allow diacritics in subscription display
names, and the website and app use the same untranslated names in all eight languages. No prices and
no numbers in any text.

Subscription group display name, every language:

```text id=iap.group
DentVideo
```

App name display option: "Use App Name".

Per language: Starter display name (30), Starter description (45), Practice display name (30),
Practice description (45).

```text id=en-US.iap.starter.name
Starter
```

```text id=en-US.iap.starter.desc
Five weekly videos for your clinic
```

```text id=en-US.iap.practice.name
Practice
```

```text id=en-US.iap.practice.desc
Seven weekly videos, in two languages
```

```text id=tr.iap.starter.name
Starter
```

```text id=tr.iap.starter.desc
Kliniğinize haftada beş video
```

```text id=tr.iap.practice.name
Practice
```

```text id=tr.iap.practice.desc
Haftada yedi video, iki dilde
```

```text id=de-DE.iap.starter.name
Starter
```

```text id=de-DE.iap.starter.desc
Fünf Wochenvideos für Ihre Praxis
```

```text id=de-DE.iap.practice.name
Practice
```

```text id=de-DE.iap.practice.desc
Sieben Wochenvideos in zwei Sprachen
```

```text id=es-ES.iap.starter.name
Starter
```

```text id=es-ES.iap.starter.desc
Cinco vídeos semanales para tu clínica
```

```text id=es-ES.iap.practice.name
Practice
```

```text id=es-ES.iap.practice.desc
Siete vídeos semanales en dos idiomas
```

```text id=fr-FR.iap.starter.name
Starter
```

```text id=fr-FR.iap.starter.desc
Cinq vidéos par semaine pour le cabinet
```

```text id=fr-FR.iap.practice.name
Practice
```

```text id=fr-FR.iap.practice.desc
Sept vidéos par semaine, en deux langues
```

```text id=ja.iap.starter.name
Starter
```

```text id=ja.iap.starter.desc
医院向けに毎週五本の動画
```

```text id=ja.iap.practice.name
Practice
```

```text id=ja.iap.practice.desc
毎週七本の動画を二つの言語で
```

```text id=ar-SA.iap.starter.name
Starter
```

```text id=ar-SA.iap.starter.desc
خمسة فيديوهات أسبوعيًا لعيادتك
```

```text id=ar-SA.iap.practice.name
Practice
```

```text id=ar-SA.iap.practice.desc
سبعة فيديوهات أسبوعيًا بلغتين
```

```text id=pl.iap.starter.name
Starter
```

```text id=pl.iap.starter.desc
Pięć filmów co tydzień dla gabinetu
```

```text id=pl.iap.practice.name
Practice
```

```text id=pl.iap.practice.desc
Siedem filmów co tydzień, w dwóch językach
```

Each subscription also needs a **review screenshot** of the paywall (one image, not shown to
customers) once the paywall exists, and the review note below.

---

## 5. App Review information

**Sign-in required** (the field above the notes): `appreview@dentvideo.com` and its password from
`~/.config/dentvideo/inceleme-demo.env` (never in the repo or a chat). This is the demo clinic
**with** a plan (`APP_STORE_DENTVIDEO.md` §1.5).

**Second account** (for the paywall and the sandbox purchase, `DENTVIDEO_IAP_PLAN.md` §11): proposed
address `appreview.purchase@dentvideo.com`, no plan, no clinic yet. Before submitting: create it,
enter the 6-digit code to prove the address (an unproven address can never activate a sandbox
purchase), and put it in `DENTVID_IAP_SANDBOX_ALLOW_EMAILS` on the web app. Its password goes into
the notes in App Store Connect only, where `<PASSWORD 2>` stands below.

**Contact**: the owner's name, email and phone (international format with +).

**Notes** (4000 bytes; replace the two placeholders in App Store Connect, not here):

```text id=review.notes
DentVideo is a service for dental clinics. Every Monday it delivers short patient-education videos made for the clinic. In this app the clinic's dentist reviews them, approves or declines them, saves them to Photos with the caption copied for posting on the clinic's own Instagram or TikTok, and records their own clips with filming cards (on-screen prompts).

WHY THE DENTIST APPROVES EVERY VIDEO
The videos are health information published under the clinic's name, and the clinic is responsible for what it publishes. Our software checks each script for clinical accuracy and for the clinic's national health-advertising rules, but the dentist is the professional who decides. We never post anything: the app saves the video and copies the text, and the clinic posts from its own accounts.

ACCOUNT 1, WITH A PLAN (entered under Sign-in required)
This clinic's week holds three ready videos. Please try:
- This week > open a video > play it > Approve (or Decline with a note).
- "Post this video" > "Save video and copy text" (Photos permission is asked here).
- Record > open a filming card > record a short take (camera and microphone are asked only here).
- Settings > Videos: listen to both narrator voices (short samples) and choose one.
- Settings > Second language (Practice): choose a language; it applies to the weeks made after it, so this demo week does not change.
- Settings > Delete account: type the confirmation word; the account is deleted on our server.
This clinic's plan was arranged outside the app, so it sees no paywall, only a neutral note that its plan is managed outside the app (no link, no price).

ACCOUNT 2, WITHOUT A PLAN (for the purchase)
Email: appreview.purchase@dentvideo.com  Password: <PASSWORD 2>
Sign in, fill in the short clinic form (any name and city), look at the sample videos, then the plan screen shows Starter and Practice with the price from the App Store, the renewal terms, Terms of Use, Privacy Policy and Restore Purchases. Buy either plan with your sandbox Apple Account. The plan shows as active once our server receives the App Store notification, usually within a minute.
Please use this account for the purchase: sandbox purchases switch on the service only for our own test accounts, so that test builds cannot activate a real clinic's paid service. An account you create yourself in the app can see the paywall, but a sandbox purchase on it stays pending.

IN-APP PURCHASE
The two plans are auto-renewable monthly subscriptions in one group (Starter, level 2: five videos a week; Practice, level 1: seven videos a week, each also in a second language the clinic chooses, plus the dentist's own recordings). There are no free trials, offers or other purchasable items. Purchases go through StoreKit (RevenueCat). Restore Purchases is on the plan screen. If an account with an App Store subscription is deleted, the app explains that deleting the account does not cancel the subscription and opens Apple's subscription management.

ACCOUNT CREATION AND DELETION
New clinics can sign up on the first screen with an email and a password; a 6-digit code is sent by email. Account deletion is in Settings for every account.

PERMISSIONS AND DATA
Camera and microphone only in Record; Photos (add only) when saving a video; notifications for one push when the week's videos are ready (Monday morning) and optional local posting reminders set in Settings. No tracking, no ads, no analytics or crash SDKs.
```

---

## 6. Screenshots

Seven per language, made on CI from the app itself: Actions → "iOS DentVideo" → Run workflow
(screens `full`). The `screens` job captures the store screens in demo mode (the fictional
"Sample Dental Practice", named as a sample in each language; no real clinic, patient or dentist),
and the `store-frames` job puts each into a drawn device frame under a headline
(`ios/DentVideo/scripts/appstore_shots.py`), checks sizes and captions against this file, and
uploads the artifact **`dentvideo-appstore-screenshots`**:

| Folder | Files | Size | Use |
|---|---|---|---|
| `en/`, `tr/`, `de/`, `es/`, `fr/`, `ja/`, `ar/`, `pl/` | `1-week-full`, `2-video-review`, `3-post-ready`, `4-video-version`, `5-voices`, `6-camera-live`, `7-record` | 1320 × 2868 | iPhone 6.9" ("iPhone with Dynamic Island, large display"; App Store Connect scales it for every smaller iPhone) |
| `ipad-en/` | the same seven | 2064 × 2752 | iPad 13" (required because the app runs on iPad); other languages fall back to it |
| `_sheets/` | one strip per folder | | for looking at, **not** for upload |

Structure (from the research in §8 and Apple's product-page guidance: the first one to three images
show in search results, one benefit per screenshot, real app screens): a short headline that says
what the screen shows, the screen in a device, the same paper background, serif and teal rule as
dentvideo.com, the weekly routine first (week, review, post), then Practice's second language (4,
marked "on Practice"), the voice choice (5), recording (6, 7; the description marks recording as
Practice). No prices, no ratings, no "best", no claims about results, no third-party artwork (the
frame is drawn by the script). The paywall is not in the store set; it is each subscription's review
screenshot (`dentvideo-screens-store` → `phone/en/paywall.png`).

Captions as printed on the images (the checker compares these with `appstore_shots.py`):

```text id=en-US.captions
Your week’s videos, ready on Monday
Watch, then approve or decline
Saved and copied, ready to post
Every video in two languages, on Practice
Hear both voices, then choose yours
Record with your talking points on screen
A filming card for every topic
```

```text id=tr.captions
Haftanın videoları pazartesi hazır
İzleyin, sonra onaylayın ya da reddedin
Kaydedildi, kopyalandı, paylaşıma hazır
Practice’te her video iki dilde
İki sesi de dinleyin, sonra seçin
Konuşma maddeleri ekranda, siz kayıtta
Her konu için bir çekim kartı
```

```text id=de-DE.captions
Ihre Wochenvideos, fertig am Montag
Ansehen, dann freigeben oder ablehnen
Gesichert und kopiert, bereit zum Posten
Mit Practice jedes Video in zwei Sprachen
Beide Stimmen anhören, dann wählen
Aufnehmen mit den Stichpunkten im Bild
Eine Drehkarte für jedes Thema
```

```text id=es-ES.captions
Los vídeos de tu semana, listos el lunes
Míralo y apruébalo o recházalo
Guardado y copiado, listo para publicar
Con Practice, cada vídeo en dos idiomas
Escucha las dos voces y elige la tuya
Graba con tus puntos clave en pantalla
Una tarjeta de grabación por tema
```

```text id=fr-FR.captions
Les vidéos de la semaine, prêtes le lundi
Regardez, puis validez ou refusez
Enregistrée et copiée, prête à publier
Avec Practice, chaque vidéo en deux langues
Écoutez les deux voix, puis choisissez
Filmez avec vos points clés à l’écran
Une fiche de tournage par sujet
```

```text id=ja.captions
今週の動画は月曜日に届きます
見て、承認または見送り
保存とコピーが完了、すぐに投稿
Practiceなら動画を二つの言語で
二つの声を聞いて、選ぶだけ
話すポイントを画面に表示して撮影
テーマごとの撮影カード
```

```text id=ar-SA.captions
فيديوهات أسبوعك جاهزة يوم الاثنين
شاهد، ثم وافق أو ارفض
تم الحفظ والنسخ، جاهز للنشر
مع Practice، كل فيديو بلغتين
استمع إلى الصوتين ثم اختر صوتك
سجّل والنقاط الرئيسية على الشاشة
بطاقة تصوير لكل موضوع
```

```text id=pl.captions
Filmy na ten tydzień, gotowe w poniedziałek
Obejrzyj, potem zaakceptuj lub odrzuć
Zapisane i skopiowane, gotowe do publikacji
W planie Practice każdy film w dwóch językach
Posłuchaj obu głosów i wybierz swój
Nagrywaj z punktami wypowiedzi na ekranie
Karta nagrania do każdego tematu
```

Notes: the filming-card screens show a fictional dentist's script, which is sample content inside
the app, not a claim of the listing; screenshot 4 shows a Practice clinic's week (its Spanish or
English version under the original) and its headline names the plan; none of the screenshots shows
sign-up or the paywall.

### Next: an 8-screenshot set (planned 2026-12-05, NOT adopted)

The current seven stay in use until both blockers below are done. Plan (ASO research of
2026-12-05; the first three show in search results, so they carry the routine and the difference):

| # | Demo screen | en-US | tr | de-DE |
|---|---|---|---|---|
| 1 | `week-full` | Your week’s patient videos, ready Monday | Haftanın hasta videoları pazartesi hazır | Ihre Patientenvideos, jeden Montag fertig |
| 2 | `video-review` | Nothing goes out without your approval | Onayınız olmadan hiçbir şey yayınlanmaz | Nichts geht ohne Ihre Freigabe hinaus |
| 3 | `video-look` (new) | Every script checked before you see it | Her senaryo size gelmeden kontrol edilir | Jedes Skript geprüft, bevor Sie es sehen |
| 4 | `post-ready` | Saved and copied, ready to post | Kaydedildi, kopyalandı, paylaşıma hazır | Gesichert und kopiert, bereit zum Posten |
| 5 | `preview-plate` (new) | Your logo and colors on every video | Her videoda logonuz ve renkleriniz | Ihr Logo und Ihre Farben in jedem Video |
| 6 | `video-version` | Every video in two languages, on Practice | Practice’te her video iki dilde | Mit Practice jedes Video in zwei Sprachen |
| 7 | `voices` | Hear both voices, then choose yours | İki sesi de dinleyin, sonra seçin | Beide Stimmen anhören, dann wählen |
| 8 | `camera-live` | Record with your talking points on screen | Konuşma maddeleri ekranda, siz kayıtta | Aufnehmen mit den Stichpunkten im Bild |

`record` (the filming card) would be dropped; recording keeps one frame (8).

Blockers before switching:

1. **Frame 3 must be true on screen.** In demo mode the flagged video `d2` carries the reason
   `.pause` (a technical marker), so no real check note is visible. Either give `d2` a real check
   note (for example reason `.wording`, `ios/DentVideo/App/Sources/Demo/Demo.swift`), or change the
   caption to what the screen shows ("Flagged videos come with a note"). Decide by looking at the
   rendered frame.
2. **Every language needs the eight captions.** `appstore_shots.py` asserts the same number of
   captions in every language as `ORDER`, and the checker expects one line per frame, so es-ES,
   fr-FR, ja, ar-SA and pl need translated captions first.

Then change together, in one PR: `ORDER` and `CAPTIONS` in `ios/DentVideo/scripts/appstore_shots.py`,
the `STORE` list in `ios/DentVideo/scripts/screens.sh`, `SHOT_ORDER` in
`scripts/dentvideo-appstore-listing-check.py`, and the table and captions in this section. No prices,
ratings, "best", outcome claims or real patients; the paywall stays out of the store set.

---

## 7. Owner decisions

1. **Which build is 1.0.** This listing describes the IAP build. If 1.0 goes out before the paywall
   exists: delete the "GETTING STARTED" and "SUBSCRIPTIONS" paragraphs and the Terms line, replace
   them with the sign-in sentence of `APP_STORE_DENTVIDEO.md` §3 ("Sign in with your clinic's
   DentVideo account."), drop the second sentence of What's New, create no In-App Purchases, and use
   the review notes of `APP_STORE_DENTVIDEO.md` §2 (3.1.3(c)). The "(Practice plan)" marker on
   Record can stay.
2. **App Review and pending sandbox purchases.** With `DENTVID_IAP_SANDBOX=internal`, a reviewer
   who creates their own account and buys in the sandbox gets no activation (the server ignores it
   on purpose). The notes ask them to use account 2, but a reviewer who ignores that may report
   "purchase does not unlock" (guideline 2.1). Options: keep `internal` and rely on the notes
   (recommended; it is the security decision of 2026-11-17), or make sure the app's "activating"
   state says clearly that the purchase is being confirmed. Either way, the paywall build must show
   a calm pending state, not an error.
3. **Second review account**: create `appreview.purchase@dentvideo.com` (or another `@dentvideo.com`
   address whose mail you can read, for the 6-digit code), prove it, add it to
   `DENTVID_IAP_SANDBOX_ALLOW_EMAILS`, and reset it (delete the clinic's App Store plan) before each
   resubmission.
4. **Age rating**: "Frequent" medical or treatment information gives 16+ and asks for the Regulated
   Medical Devices declaration (answer: not a device). "Infrequent" would give 13+ but is not true
   for an app whose every video is patient education. Recommended: Frequent.
5. **Marketing purpose for email**: with in-app sign-up, people who do not buy receive the
   activation emails. Declare Email Address also for "Developer's Advertising or Marketing" and add
   `NSPrivacyCollectedDataTypePurposeDeveloperAdvertising` to the manifest, or stop those emails for
   accounts created in the app. Recommended: declare it.
6. **Privacy policy and terms**: add the iPhone app paragraph (§3) to `/privacy` in eight languages,
   and an "App Store subscriptions" section to `/terms` (billed by Apple, cancel in Apple Account
   settings, Apple's refund process). Today `/terms` lists only the web prices and Dodo; App Review
   opens the terms link from the description and the paywall. The web prices on that page are
   allowed (it is not in the app), but say nothing there that tells app users to buy on the web.
7. **Name**: kept as plain "DentVideo" everywhere. A descriptive name ("DentVideo: Clinic Videos")
   would add search words, but changes the brand on the home screen label too (the label comes from
   the build, not from App Store Connect, so they would differ). Recommended: keep "DentVideo".
8. **What's New**: Apple does not show it for version 1.0. The texts are for TestFlight "What to
   Test" now and for 1.0.1 later.
9. **Prices** (not in this file on purpose): set them in App Store Connect per
   `DENTVIDEO_IAP_PLAN.md` §2 and §12 (match the number, nearest Apple price point), and list the exact
   points for the owner before saving. The owner's click-by-click steps in Turkish:
   `docs/IOS_RELEASE_CHECKLIST.md`, "Sahibin App Store Connect ve RevenueCat adımları".
10. **Subtitles changed on 2026-12-02** (§8): each now carries the language's main search word
    ("Patient videos for dentists", "Diş klinikleri için videolar", …). The earlier ones ("Weekly
    videos for your clinic" …) named no dental word at all, so a search for "dentist" matched only
    the keyword field. Keep or revert per language; both versions pass the checker.
11. **Name, Option B (open, 2026-12-05).** Option A (this file) keeps `DentVideo` per decision 7.
    Option B puts a descriptive name in the heaviest-weighted field; the home-screen label stays
    "DentVideo" (it comes from the build), and guideline 2.3.8 asks only that the two are similar.
    Values researched for en-US, tr and de-DE (not entered in §2; the other five languages would need
    names written first):

    | Locale | Name | Subtitle | Keywords (bytes) |
    |---|---|---|---|
    | en-US | DentVideo: Dental Videos (24) | Patient education for dentists (30) | dentistry,clinic,practice,marketing,social media,explainer,captions,orthodontist,hygienist,content (98) |
    | tr | DentVideo: Diş Kliniği Videosu (30) | Haftalık hasta bilgilendirme (28) | hekimi,hekimliği,poliklinik,sosyal medya,altyazı,ortodonti,tanıtım,eğitim,içerik (86) |
    | de-DE | DentVideo: Zahnarzt-Videos (26) | Patientenaufklärung per Video (29) | Zahnarztpraxis,Zahnmedizin,Erklärvideo,Social Media,Untertitel,Kieferorthopädie,Praxismarketing (97) |

12. **Screenshot frame 3 (open, 2026-12-05).** Before the 8-screenshot set (§6 "Next"): give the
    demo's flagged video a real check note, or caption the frame with what it shows.
13. **Arabic review (open, 2026-12-05).** The checker warns that `أسنان` is both in the ar-SA
    subtitle and the keyword `طبيب أسنان`. Someone who reads Arabic should decide whether `طبيب`
    alone is the better keyword, and read the ar-SA listing and captions once before submission.
    No Arabic wording was changed here.

---

## 8. Keyword research (2026-12-02)

How the words were chosen, so the next update can repeat it.

**Who else a dentist finds when searching** (App Store listings found through web search on
2026-12-02; apps.apple.com itself was not reachable from the session that did this): chairside
patient-education libraries with 3D animations (Dental Animations, Spear Patient Education, ADA
Chairside Instructor, DentiCalc, Dentool, Optio Dentistry; mostly iPad, "patient education",
"3D", "chairside"), and social-content tools for practices (Dental Year: daily post ideas and
hashtags; Posts for Dentists: ready-made posts; SmileHub: marketing dashboard). None delivers
finished, narrated weekly videos in the clinic's own colours with a check against the country's
advertising rules, so the listing leads with that and does not compete on "3D animations".

**The words dentists use** (trade articles and practice-marketing guides in each language):
"patient education / Patientenaufklärung / educación del paciente / hasta bilgilendirme /
information patient / 患者説明 / توعية المرضى / edukacja pacjenta", "social media / redes sociales /
sosyal medya / réseaux sociaux / SNS運用 / تواصل اجتماعي / media społecznościowe", the profession
("dentist / Zahnarzt / dentista / diş hekimi / dentiste / 歯医者 / طبيب أسنان / stomatolog"), the
specialty ("orthodontist / Kieferorthopädie / ortodoncia / ortodonti / orthodontie / 矯正歯科 /
ortodoncja"), and in Germany and Türkiye the advertising rules themselves (HWG, Tanıtım ve
Bilgilendirme Yönetmeliği, in force 12 November 2025), which is why "tanıtım" is a Turkish keyword.

**Rules applied** (Apple's product-page guidance and `docs/ASO.md`): the main term goes in the
subtitle; no word of the name or subtitle repeated in the field (the checker warns); no plural next
to its singular; no competitor, platform or brand names ("Instagram", "TikTok", "Reels", "Canva" are
refused by the checker; the description may say Instagram and TikTok to describe posting); no
"app", no category names; 100 bytes, so Japanese and Arabic hold fewer words; nothing promising
patients or results ("集患" and "more patients" were left out on purpose).

| Locale | Subtitle | Keywords (bytes) |
|---|---|---|
| en-US | Patient videos for dentists | dental, dentistry, clinic, practice, marketing, social media, content, captions, education, orthodontist (95) |
| tr | Diş klinikleri için videolar | diş hekimi, dişçi, hasta bilgilendirme, sosyal medya, içerik, altyazı, ortodonti, tanıtım (89) |
| de-DE | Patientenvideos für Zahnärzte | Zahnarztpraxis, Zahnmedizin, Patientenaufklärung, Social Media, Untertitel, Kieferorthopädie, Marketing (99) |
| es-ES | Vídeos para clínicas dentales | dentista, odontología, educación del paciente, redes sociales, contenido, subtítulos, ortodoncia (93) |
| fr-FR | Vidéos pour cabinets dentaires | dentiste, chirurgien-dentiste, information patient, réseaux sociaux, contenu, sous-titres, orthodontie (97) |
| ja | 歯科医院の患者さん向け動画 | 歯医者, 歯科医師, デンタル, クリニック, 患者説明, SNS運用, 字幕動画, 矯正歯科 (100) |
| ar-SA | فيديوهات لعيادات الأسنان | طبيب أسنان, توعية المرضى, تواصل اجتماعي, محتوى, ترجمة (91) |
| pl | Filmy edukacyjne dla dentystów | stomatolog, stomatologia, gabinet, edukacja pacjenta, media społecznościowe, napisy, ortodoncja (91) |

The table above is the 2026-12-02 state. **Update of 2026-12-05** (en-US, tr, de-DE; §2 holds the
current values):

| Locale | Keywords (bytes) | Why |
|---|---|---|
| en-US | dental, dentistry, clinic, practice, marketing, social media, explainer, captions, education, orthodontist (97) | "content" is generic and crowded; "explainer video" is the term practices use |
| tr | hekimi, hekimliği, hasta bilgilendirme, poliklinik, sosyal medya, altyazı, ortodonti, tanıtım, eğitim (98) | "diş" is already in the subtitle (the only TR warning before); "dişçi" is the patients' word; clinics call themselves "Diş Polikliniği"; "pazarlama" and "reklam" avoided under the Turkish health-advertising regulation of 12 November 2025 |
| de-DE | Zahnarzt, Zahnarztpraxis, Patientenaufklärung, Erklärvideo, Social Media, Untertitel, Kieferorthopädie (99) | compounds are not split in store search, so "Zahnärzte" in the subtitle does not reliably cover "Zahnarzt"; "Erklärvideo" is the trade-press term; "Zahnmedizin" and "Marketing" dropped to fit |

Unverified: whether Apple matches unaccented Turkish spellings ("dis hekimi"). Check in App
Analytics after launch before adding them.

After launch: App Store Connect → App Analytics → Sources → "App Store Search" shows which terms
bring impressions; replace the weakest keyword per language at each update (keywords change only
with a new version; the promotional text can change any time).

