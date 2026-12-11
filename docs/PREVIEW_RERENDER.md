# Turkish samples re-rendered (RG 33075)

Status: done 15.11.2026. The fourth pass (below) rebuilt the Turkish live preview with the current pipeline and brought the aligner video back.

Türkiye's 2025 regulation on health-service promotion (Resmî Gazete 12.11.2025,
no. 33075) allows information, not drawing patients in. Every Turkish sample we
showed was made before the pipeline enforced that, and each one closed by steering
the viewer to book or to the clinic, often with an exclamation mark
("Sorularınız için bize ulaşın veya randevu alın!"). Today's pipeline does not
produce these closings: the writers are told not to (`worker/src/dental/style.ts`
`ctaGuide`, `copywriter.ts`, `locale.ts`), the post-checks in `week.ts`
(`trSteering`) flag them in the narration and caption, and `hard-rules.ts`
MARKET_HARD_RULES TR `booking` flags them deterministically in every script,
caption and recording clip.

## What was re-rendered (15.11.2026)

All with the current pipeline (`worker/src/dental/cli.ts --topics … --render`):
mastered narration (-14 LUFS / -1 dBTP) and the loudness guard, safe areas, the
hook on frame 0, cuts snapped to the narration's pauses, the on-screen md. 7/1-k
warning on procedure topics, and every TR market rule. No stock footage
(no Pexels key in the render box): footage scenes show their caption on the
brand look, as in the earlier samples. Demo clinic: "Demo Diş Kliniği"
(rendered then with a handle, removed on 17.11.2026: see the seventh pass).

1. **Live preview library** (`web/public/dentvideo/preview/tr/`), rebuilt with
   `scripts/build-dentvideo-preview.mts`, same ids as before:
   `cleaning-dis-tasi-temizligi-saglikli-bir-gulumseme-icin-t`,
   `whitening-dis-beyazlatma-mit`, `implant-implant-tedavisinin-asamalari`,
   `children-cocuk-dis-hekimligi-onleme`, `implant-implant-tedavisi-sonrasi-bakim`.
   Every closing now points to the viewer's own dentist ("… hekiminiz söyler",
   "… diş hekiminize sorabilirsiniz"), no exclamation marks. `NARRATION_HELD.tr`
   is empty: they play with sound. The preview now uses the mastered narration and
   the plan exactly as rendered, and keeps the on-screen warning.
   - **Not re-made then (back in the fourth pass): `aligners-seffaf-plak-tedavisi-islem`.** Three attempts were
     rejected by the reviewers (wear time "most of the day" vs 20–22 h, drinks
     with aligners in, an 8-scene plan), so the topic was dropped rather than
     retried further; the library has 5 Turkish videos. The social launch kit's
     `tr-seffaf-plak` reel (`scripts/render-social-kit.mts`) is out with it. To
     add one back: render a TR aligner topic, add it to the selection, rebuild.
2. **Landing samples and example pages** (`web/public/dentvideo/samples/tr/`):
   `implant-asamalari` (hero), `dis-tasi-temizligi`, `beyazlatma-hassasiyet`
   were the same renders as the preview's implant-stages, cleaning and whitening
   videos (re-rendered again in the third pass below, with dental photos), compressed to the samples' size (~240 kbps video, AAC 96 kbps).
   `dentvideo-samples.ts` (`name`, `seconds`, `hero`) and
   `dentvideo-examples.ts` (`summary`, `onScreen`, including the md. 7/1-k
   line) were rewritten from the new videos.

## How to re-render

```bash
cd worker
# topics.json: an array of strategist.ts topics; profile.json: the demo clinic
OPENAI_API_KEY=… npx tsx src/dental/cli.ts profile.json --topics topics.json --render --out /tmp/out
# selection.json: see the header of scripts/build-dentvideo-preview.mts
npx tsx --tsconfig ../web/tsconfig.json ../scripts/build-dentvideo-preview.mts selection.json
```

Outside the worker image, point Remotion at a local Chrome
(`REMOTION_BROWSER_EXECUTABLE=/usr/bin/google-chrome REMOTION_CHROME_MODE=chrome-for-testing`).
The render now refuses to start when the theme's fonts are missing
(`worker/src/remotion/render-fonts.ts`), so a box without them fails loudly
instead of producing a serif-fallback video (what happened to
`de/bleaching-zahnschmelz` and `pl/wybielanie-przed-slubem`, both re-rendered
the same day).

## English and German samples (15.11.2026, second pass)

A dentist's review of the landing samples found the English week and two German
videos were still pre-fix renders: white text on a teal gradient, no photos, no
logo, about -26 LUFS, and endings like "Got questions? Ask us or book a
check-up!". The German children's video also claimed things about the practice
("interaktive Spiele und kleine Belohnungen"). Re-rendered with the improved
pipeline (dental photos only, clinic logo and name on the sign-off, mastered
narration at -14 LUFS, the practice-fact and language checks in `week.ts`):

- `en/whitening-myths-debunked` (EN hero; 21 s, -14.2 LUFS). Demo clinic "Demo
  Dental Studio", Austin, @demodentalstudio, a "DS" logo.
- `de/kinder-zahnarztangst` (30 s, -14.5 LUFS). "Demo Zahnarztpraxis",
  München, @demozahnarztpraxis, a "DZ" logo. No statements about the practice.

`dentvideo-samples.ts` (`name`, `seconds`, `hero`) and `dentvideo-examples.ts`
(`summary`, `onScreen`) were rewritten from the new videos.

## Third pass (15.11.2026): the last old samples and the Turkish week

Re-rendered with the pipeline as of this pass (dental-only photos, logo and
clinic name on the sign-off, mastered narration, the stricter "not quite" and
Turkish hedging checks). 8 renders, 6 published:

| Sample | Now | Checked |
|---|---|---|
| `tr/implant-asamalari` (TR hero) | "İmplant yapıldı ama diş daha hazır değil." 30 s; instrument tray, implant screw, treatment chair; "DK" logo, "Demo Diş Kliniği", @demodisklinigi; md. 7/1-k notice; no booking push | 1080x1920, -14.4 LUFS, hook on frame 0. No dark scene any more, so the hero loop skips nothing. A first render was not published: its card read "Asıl parça iyileşmeden gelir." (before healing), the opposite of the narration |
| `tr/dis-tasi-temizligi` | "Fırçalasanız da diş taşı neden kalıyor?" 23 s; toothbrush photos | -14.4 LUFS. Known flaw: "Pek sayılmaz;" after a why-question; the check now sends that back (`week.ts`, wh-question), but the budget was used up |
| `tr/beyazlatma-hassasiyet` | "Beyazlatmadan sonra gelen o diş sızısı…" 24 s; whitening tray, chair | -14.5 LUFS. Narration hedges one sentence of eight (was 5 of 6 in the bench) |
| `en/caring-for-clear-aligners` | "Aligners smelling off by evening?" 22 s; aligner case | -14.2 LUFS; no "Not quite" |
| `en/proper-brushing-technique` | "Your toothbrush skips one spot every morning." 27 s; toothbrushes | -14.6 LUFS. A first render ("Your gumline after brushing? Take a look." → "Not quite if you only scrub…") was not published; the check now catches it |
| `de/aligner-verfaerbung` | "Kaffee drin? Aligner sehen es sofort." 28 s; aligner case, glass | -14.5 LUFS. Known flaw: a reflexive "Nicht ganz:" after the hook; the check now sends it back. A second render was rejected by the pipeline (a repeated line) |

Not re-rendered in this pass (both done in the fourth pass below):
`en/whitening-myths-debunked` (EN hero) still said "Sensitivity can feel zippy",
and the Turkish **live preview library** (`web/public/dentvideo/preview/tr/`)
was still the earlier pass.

Inputs for this pass: a TR demo profile ("Demo Diş Kliniği", İzmir, formal,
#0F5C5C) and topics written per sample, run as below.

```bash
cd worker
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=unused OPENAI_API_KEY=… \
  npx tsx src/dental/cli.ts en-profile.json --topics en-topics.json --render --logo en-logo.png --out /tmp/out
```

(`cli.ts` imports the recording path, which builds a Supabase client at import
time; the two variables only satisfy that, nothing is called.) Compress to the
samples' size: `ffmpeg -i video.mp4 -c:v libx264 -b:v 240k -maxrate 300k -bufsize 600k -c:a aac -b:a 96k -movflags +faststart`,
poster `-ss 0.9 -frames:v 1 -vf scale=540:960`. **Since 29.11.2026 use the script instead**, which
does the same with a true-peak limiter and refuses a file that peaks over -1 dBTP (KM-57):
`cd worker && npx tsx ../scripts/compress-dentvideo-sample.mts video.mp4 ../web/public/dentvideo/samples/<lang>/<slug>.mp4 --poster ../web/public/dentvideo/samples/<lang>/<slug>.jpg`.
**Since video quality v2 (10.12.2026) the recipe is no longer 240 kbps / 540x960:** the script
encodes H.264 CRF 19 (`-preset slow -profile:v high -pix_fmt yuv420p`, capped at 6 Mbps, so about
3-6 Mbps) at the render's own 1440x2560, and the poster is 1440x2560, JPEG `-q:v 3` (about quality
85). Check the result with `npx tsx ../scripts/check-dentvideo-sample.mts <sample.mp4> --poster
<sample.jpg> --light` (KM-198 brightness, KM-199 at least 1.5 Mbps and a poster at least 1080 wide).
Players on the site should be 22-24rem wide for the extra detail to show.

## Fourth pass (15.11.2026): the known flaws, the EN hero, the Turkish preview, ES and FR

Same pipeline, same demo clinics, run as in the third pass (`cli.ts … --render --logo`,
compressed to ~240 kbps, poster at 0.9 s). Every render below was watched as a
contact sheet (hook, each scene, the sign-off) before it was published.

Two pipeline fixes came first, because the writers lost both known-flaw topics
over two words, three rewrites out of three:

- **A reflexive "not quite" is taken off, not only sent back.** After a hook that
  states no belief ("Diş eti kanaması bazen diş taşıyla başlar." → "Pek sayılmaz;
  fırça diş taşını çıkaramaz."), `week.ts withoutReflexiveNotQuite` drops the
  opener on screen and at the start of a spoken sentence ("Fırça diş taşını
  çıkaramaz."). The belief test is shared with the check (`notQuiteDeniesNothing`);
  after a real belief ("Beyazlatma mineyi inceltir mi?") the answer keeps it.
- **A footage caption that repeats a later line is dropped** (`dropEchoes`): the
  German aligner topic was lost three times on the caption "Mit Wasser bleibt die
  Schiene meist klarer." against the compare side "Mit Wasser: Die Schiene bleibt
  meist klarer". Compare sides now count as said, too.
- **French punctuation stays on its word** (`remotion/script.ts layoutUnits`, mirrored
  to web): ":" ";" "!" "?" "»" are glued to the word before with a no-break space, so
  "Pas tout à fait :" no longer wraps to a line starting with ":". `fr/blanchiment-email`
  was re-rendered from its own render plan with this fix (no new text).
- `cli.ts` meters every chat call and prints the run's spend (`--max-usd` caps it).

| Sample | Now | Checked | Discarded renders |
|---|---|---|---|
| `tr/dis-tasi-temizligi` | "Diş eti kanaması bazen diş taşıyla başlar." 26 s; toothbrush photos | -14.3 LUFS; no "Pek sayılmaz"; md. 7/1-k notice; closes on the viewer's own dentist | 1 (lost at script: "Pek sayılmaz" kept three times, before the fix) |
| `de/aligner-verfaerbung` | "Kaffee macht Aligner schneller gelb als gedacht." 27 s; aligner case, glass | -14.4 LUFS; no "Nicht ganz" | 3: two lost at script (the repeated caption; then reviewers on "Getränke rausnehmen"), one ready but its hook was clickbait ("Der Grund überrascht.") and its narration opener awkward |
| `en/whitening-myths-debunked` (EN hero) | "Whitening your teeth? Not as harsh as you think." 25 s; whitening tray, chair; hero loop `start 0.9, skip [[6.8, 9.9]]` (the dark footage scene, luma 54-60 vs 78-91) | -14.3 LUFS; no "zippy", no "Not quite" | 2: a compare reading "Not the goal: Enamel thinning"; one with "Avoid strong colors briefly" |
| `es/limpieza-dental` (ES hero) | "Ese sarro junto a la encía…" 24 s; hero `skip [[4.3, 7.6]]` | -14.3 LUFS; tú | 2: narration "Aquí lo retiramos el dentista o el higienista" (ungrammatical); one lost at script (repeat) |
| `es/primer-diente` | "Asoma el primer diente… ¿ya lo cepillas?" 24 s | -14.4 LUFS; "muy poca pasta con flúor", the adult brushes if the child will not | 0 |
| `es/cuidado-encias` | "Tus encías tratadas también necesitan cepillo." 28 s | -14.3 LUFS | 0 |
| `fr/gencives-qui-saignent` (FR hero) | "Ce saignement quand vous vous brossez les dents…" 27 s; hero `skip [[10.4, 14.5]]` | -14.5 LUFS; vous; no booking push | 1 lost at script (reviewers: too reassuring, too directive) |
| `fr/blanchiment-email` | "Le blanchiment fragilise vraiment l’émail ?" 26 s | -14.7 LUFS; "Pas tout à fait" answers a real belief | 1: "La dent, elle, reste en place." (meaningless) |
| `fr/detartrage` | "Vous brossez bien, mais le tartre reste." 21 s | -14.4 LUFS | 0 |

ES and FR are no longer `legacy`: every landing now shows current-style videos only.
Demo clinics: "Clínica Dental Demo", Madrid, @clinicadentaldemo, "CD" logo (#2F5D8A);
"Cabinet Dentaire Démo", Lyon, @cabinetdentairedemo, "CD" logo (#5B3F6B).

**Turkish live preview library** rebuilt (`scripts/build-dentvideo-preview.mts`),
5 videos, all current pipeline: the cleaning, whitening and implant-stages videos
are the same renders as the TR samples; new are `implant-implant-sonrasi-bakim`
("İmplant tamamlandı, bakım kısmı şimdi başlıyor.") and, back after being dropped,
`aligners-seffaf-plak-ve-icecekler` ("Şeffaf plak çayla sandığınızdan çabuk renk
alır.", only water with the aligner in, take it out for everything else). The topic
was narrowed to drinks, because the wear-time question kept failing on "20–22 hours".
**Children's prevention was dropped**: four renders, none publishable (a compare
"Temizlik: Gece sonrası dişi hazırlar."; a hook about back molars over a video about
night brushing; "burada başlıyor" with nothing to point at; one lost at script).
A clinic that lists children's dentistry now sees other topics in the Turkish
preview until a good one is rendered and added to the selection.

Spend: $1.45 metered across 24 runs (chat at `eval.ts PRICES` plus narration at a
per-character ceiling), against a $4 cap.

## Fifth pass (15.11.2026): on-screen fixes from the known-mistakes register

No API call. The flawed text was fixed in each sample's saved `render-plan.json`. The video was then re-rendered locally with Remotion, reusing the original `voiceover.master.wav` (no LLM, no TTS). It was compressed and given a new poster exactly as above, and checked frame by frame against the published version.

- `es/limpieza-dental`: "Llega al borde de la encía." became "La limpieza llega al borde de la encía." (KM-16). Same timing, so the hero skip still holds. -14.3 LUFS.
- `fr/blanchiment-email`: the cards "Évitez café et thé" and "Évitez vin rouge" now read "Évitez le café et le thé" and "Évitez le vin rouge" (KM-17). -14.7 LUFS.

These still needed a paid re-render, because the flaw is spoken; done in the sixth pass below.

## Sixth pass (15.11.2026): the spoken known mistakes, TTS only

The three samples whose narration carried a register mistake were fixed without generating a new script. For each, the reviewed `plan.json` of the published render was corrected, `scanKnownMistakes` and `week.ts scriptProblems` were run on it (no hit), and only the narration was synthesised again with `prepareNarration` (tts-1-hd, nova, mastered, cuts snapped to the new pauses). The render plan kept the original's brand colour, logo and backgrounds, and the video was rendered with `renderPlan` as `cli.ts --render` does. Compressed and postered as in the third pass.

| Sample | Fix | Now |
|---|---|---|
| `de/aligner-verfaerbung` (KM-18) | "Im Tray" / "Ohne Tray" → "Mit Schiene" / "Ohne Schiene"; "Nur Wasser im Tray" → "Mit Schiene nur Wasser"; spoken "Darum im Tray nur Wasser, vorher ausspülen," → "Darum mit Schiene nur Wasser, vor dem Einsetzen ausspülen," | Hook unchanged ("Kaffee macht Aligner schneller gelb als gedacht."), 28 s, -14.3 LUFS |
| `fr/blanchiment-email` (KM-17) | spoken "évitez café, thé, vin rouge, et suivez" → "évitez le café, le thé et le vin rouge, et suivez" (cards as in the fifth pass) | Hook unchanged ("Le blanchiment fragilise vraiment l’émail ?"), 27 s, -14.5 LUFS |
| TR preview `aligners-seffaf-plak-ve-icecekler` (KM-19) | spoken "plağınızın rengi hemen dönmeye başladı mı?" → "plağınız hemen renk aldı mı?" | Hook unchanged, 25.7 s, -14.5 LUFS; library rebuilt with `build-dentvideo-preview.mts` (only this video changed) |

Checked: a contact sheet per video (hook, every scene, the sign-off; dental photos only: aligner case, glass, aligner, whitening tray, chair; the TR md. 7/1-k notice), and a local Whisper transcript of each new narration, which has the corrected words. A first render of all three came out on the light default look because `plan.json` has no `brandColor` (the week adds it at render time); it was not published, and the published renders carry the clinics' colours like the originals.

Spend: narration only, 1,199 characters at the tts-1-hd ceiling ($30/M): **$0.036** against a $0.60 cap. No chat call.

## Seventh pass (17.11.2026): no invented @handle on any sample

Every sample's sign-off showed a made-up Instagram handle (`@demodisklinigi`,
`@demodentalstudio`, `@demozahnarztpraxis`, `@clinicadentaldemo`,
`@cabinetdentairedemo`, `@demo_shika_tokyo`, `@demodental.dubai`,
`@gabinet.demo.krakow`). A handle like that can belong to a real account, so the
samples now carry none: the sign-off shows the CTA line, and the logo and clinic
name where the sample had them. The handle came from the demo clinic profiles
(`week.ts` puts `profile.handle` on the cta scene), so:

- Sample profiles have no `handle` (`worker/dental-examples/*.json`, checked by
  `worker/src/dental/sample-profiles.test.ts`; the demo profiles used for the
  renders above are re-run without one). `scripts/build-dentvideo-preview.mts`
  takes `handle` as optional.
- All 24 sample MP4s were rendered again locally from the plan each one was
  rendered from, with the cta `handle` removed and the video's own narration
  file. Nothing was synthesised or generated: no TTS, no LLM, no stock footage.
  The 16 current-pipeline samples (TR, EN, DE, ES, FR, `pl/wybielanie-przed-slubem`)
  reuse `render-plan.json` + `voiceover.master.wav`; the 8 older JA/AR/PL samples
  reuse `plan.json` + `voiceover.loud.mp3`, timed with `fitPlanToVoice` as the
  worker timed them, and the profile's brand colour.
- Compressed as before (~240 kbps video, AAC 96 kbps, `+faststart`); posters
  unchanged (frame 0.9 s, which has no sign-off). Each new file was checked for
  length against the old one, loudness, and a look at its last frame.

## Eighth pass (24.11.2026): the English and German live preview, and gates for every language

The live preview's English and German libraries (`web/public/dentvideo/preview/en|de/`)
were still the set from 8 November: all six English and all four German videos closed on
"Got questions? Ask us or book a check-up!" or "… buchen Sie einen Termin!", and the
English ones showed "That funky smell", "Cleaning your aligners is super important",
"Avoid strong colored foods" and Title Case headings. The gate in
`preview-library.test.ts` only looked at Turkish, and KM-13 did not match "strong colored".

**No API call, no new narration.** Both libraries were rebuilt with
`scripts/build-dentvideo-preview.mts` from the published render folders of the third,
fourth and sixth passes (`render-plan.json` + `voiceover.master.wav` + `week.json`),
copied first to `/home/user/dv-preview-sources/` (outside the repo; `SOURCES.txt` there
says where each came from). Selection: title in sentence case, `name`/`handle` the demo
clinic's, so its name and handle become `{name}`/`{handle}`.

| Language | Now (id) | From |
|---|---|---|
| en | `whitening-does-whitening-thin-your-enamel` ("Whitening your teeth? Not as harsh as you think.", 25 s) | the EN hero render (`en/whitening-myths-debunked`) |
| en | `aligners-keeping-clear-aligners-fresh` ("Aligners smelling off by evening?", 22 s) | `en/caring-for-clear-aligners` |
| en | `cleaning-brushing-the-spots-most-people-miss` ("Your toothbrush skips one spot every morning.", 27 s) | `en/proper-brushing-technique` |
| de | `aligners-warum-aligner-sich-verfaerben` ("Kaffee macht Aligner schneller gelb als gedacht.", 28 s) | `de/aligner-verfaerbung` (sixth pass, "Mit Schiene") |
| de | `whitening-bleaching-und-zahnschmelz` ("Bleaching heißt nicht gleich schwacher Zahnschmelz.", 28 s) | `de/bleaching-zahnschmelz` |
| de | `children-kind-ruhig-auf-den-zahnarztbesuch-vorbereiten` ("Ihr Kind spürt Ihre Nervosität sofort.", 30 s) | `de/kinder-zahnarztangst` |

Every old English and German entry was removed, because its narration says the pushy
closing and re-voicing costs money. English has no children's video and German no
cleaning video for now; a clinic that lists one sees the "no sample yet" line in the wizard.
The build left every other language's manifest entries as they were.

Other languages (on-screen text only; the narration was transcribed locally, with an
open-source speech recognizer and no API call, to decide):

- `es/children-cuidado-de-dientes-en-ninos` removed: its card read "¡Consulta con nosotros
  o agenda tu cita!" and the narration says "¿Tienes dudas? Pregúntanos o agenda tu cita."
  Spanish keeps 4.
- `fr/cleaning-detartrage` removed: card "Posez vos questions ou prenez rendez-vous !",
  narration "N'hésitez pas à poser vos questions ou à prendre rendez-vous chez nous."
  French keeps 5.
- French closings that were generic or used twice now name the topic and follow what the
  narration says: whitening "Une question sur le blanchiment ? Demandez-nous ou prenez
  rendez-vous." (was "Pour plus d'informations, …"), implant "Une question sur l'entretien
  de votre implant ? Parlez-nous-en.", gum visits "Posez vos questions ou prenez
  rendez-vous pour un contrôle."
- Japanese closings used twice: stains "着色が気になる方はご相談ください", cold sensitivity
  "しみたら、気軽にご相談ください".
- Still spoken, not fixable without paid re-voicing (from the local transcripts):
  French aligners "n'hésitez pas à nous contacter ou à prendre rendez-vous", both gum videos
  "n'hésitez pas à poser vos questions ou à prendre rendez-vous" (+ "pour un contrôle" /
  "chez nous"), whitening the generic "Pour en savoir plus, n'hésitez pas à demander à notre
  clinique ou à prendre rendez-vous" (the card no longer shows it, so viewers hear one
  closing and read another); French implant ends "n'hésitez pas à nous en parler", with no
  booking. Of the Spanish narrations only whitening ends "Pregunta en nuestra clínica o
  agenda tu revisión"; cleaning ends "pregúntanos en la clínica", gum bleeding "… en la
  clínica", gum treatment "¿Dudas? Pregunta en nuestra clínica." No exclamation mark is on
  screen in any language.

**One look.** Every preview plan in all 8 languages now uses the `editorial` theme, as the
published samples do. Contact sheets of every plan that changed theme (and of the new
English and German ones), drawn with Remotion `renderStill` as a visitor sees them (typed
clinic name, no logo, a brand colour, library photos), showed no text overflowing in any
language, so none was reverted. One Japanese closing was reworded after its sheet showed
an awkward break ("しみる / 時は気軽に").

**The clinic's name.** `live-preview-player.tsx` now builds its plan with
`preview-library.ts previewPlan`, which sets `clinic` from the typed name as a real week
does (`worker/src/dental/week.ts`): small in the top corner while there is no logo, and on
the sign-off. An empty or blank name adds nothing.

**Gates** (`web/src/lib/dentvid/preview-library.test.ts`, every language): no `!` on screen,
no hard-rule claim, `closing-line.ts ctaProblems` finds no exclamation, pressure or generic
closing, no English or German booking push, no closing used twice in a language, no
off-register words (mirrored from `worker/src/dental/claims.ts` OFF_REGISTER, plus "super
important"), English labels in sentence case, at least 3 videos per language, every
manifest file on disk and nothing on disk outside the manifest, the editorial theme. They
fail on the library as it was on main (46 failures). KM-13 now matches
`strong(ly)? colo(u)r(s|ed)` with a space or a hyphen (`known-mistakes.ts`, mirrored to web).

### Review round (24.11.2026)

Two reviewers checked the branch; what they found, and what changed:

- **The name chip ran under the buttons.** Without a logo the composition signs the video
  with a chip up to 60% of the frame wide (`remotion/Video.tsx` ClinicName). On a 390 px
  phone a name from about 28 characters reached under the Pause button, and a 38-character
  one showed as "L…side Family…". While the chip is drawn the preview's mute and play
  buttons now sit in the bottom corner on the same side, which the composition keeps clear
  for the platform's UI (`preview-library.ts previewControlsEdge`); beside a logo they stay
  at the top. The name is cut at a whole character (an emoji is never split).
- **KM-13 against the writer's own reference.** The wider pattern also caught
  `accuracy.ts AFTERCARE_GUIDE`'s whitening line ("avoiding strongly coloured food and
  drink (coffee, tea, red wine) …"), which the writer and the accuracy reviewer are both
  given, so a whitening script in those words would have been sent back. A line that names
  what to skip (coffee, tea, wine, cola, curry, berries …) now passes; without the drinks it
  is still caught. A worker test pins the guide's line.
- **German whitening said the German KM-13.** The card "Nach dem Bleaching sind stark
  gefärbte Getränke kurz eher ungünstig." is now "Verzichten Sie nach dem Bleaching ein,
  zwei Tage auf Kaffee, Tee und Rotwein." The narration still says "Kräftige Farben sind
  kurz danach oft ungünstig.": a candidate for a German KM row when a re-voice is approved.
  The German children compare label "Unhilfreich" is now "Weniger gut", as the narration says.
- **Closings that were one line with a few words added.** French aligners, gum bleeding and
  gum visits closed on "Posez vos questions ou prenez rendez-vous" (+ "avec nous." /
  nothing / "pour un contrôle."); Arabic aligners and cleaning on the same "لأي سؤال، راسلوا
  العيادة أو احجزوا فحصًا" (one with "للأسنان" added); Japanese "気になる方はご相談ください"
  sat inside the stains closing. Now: French aligners "Des questions sur les aligneurs ?
  Écrivez-nous ou prenez rendez-vous.", gum bleeding "Vos gencives saignent ? Posez-nous la
  question ou prenez rendez-vous."; Arabic aligners "إذا لم يجلس القالب الجديد جيدًا، راسلوا
  العيادة أو احجزوا فحصًا."; Japanese brushing "磨き方は、診察のときに気軽にお尋ねください".
  Spanish cards now say what the narration says, without the "pide revisión" it never
  says: cleaning "Si dura o te preocupa, pregúntanos en la clínica.", gum bleeding "¿Te
  sangran las encías? Cuéntanoslo en la clínica.", gum treatment "¿Dudas tras el
  tratamiento? Pregunta en nuestra clínica." Contact sheets of every changed plan:
  `/home/user/wt-shots/preview-quality/stills-r1/`.
- **`ja/general-tsumetai-mono-de-shimiru` removed.** Its last ~3 seconds do not sound
  Japanese: decoded as Japanese they come out as English words ("… rice with in my kitty
  watershed"), the language guess drops to 0.87, and the fit is far worse than the other
  five Japanese endings (log-prob −0.60 against −0.23 to −0.49), whose English decode is
  plain romaji. The plan says "…様子を見ることもありますが、長く続く時は受診が安心です。" there.
  Japanese keeps 5. **The published Japanese sample `samples/ja/tsumetai-mono-de-shimiru.mp4`
  (examples page, Japanese hero) has the same ending** (language guess English 0.64): listen
  to its last 4 seconds; it is outside this library. To bring the preview back after a
  re-voice, rebuild it with `scripts/build-dentvideo-preview.mts` and raise the Japanese
  count in the test.
- **Arabic endings not settled.** The local recognizer is weak on this Arabic voice for
  every file, good or not, so it proves nothing either way; for aligners its English guess
  is a transliteration of the expected "راسلوا العيادة أو احجزوا فحصًا". Worth a listen:
  the last 6 seconds of `ar/aligners-tabdil-altaqwim-alshaffaf.mp3` and
  `ar/whitening-qahwa-baad-altabyid.mp3`.
- **Gates, wider:** every string a scene carries is read (the hook's sub-line and a stat's
  value were not), a closing that contains another or shares three quarters of it at
  either end counts as used twice, the German cards may not say "stark gefärbt" or
  "kräftige Farben", and the count per language is pinned (en 3, de 3, es 4, fr 5, tr 5,
  ja 5, ar 5, pl 5) so removing a video is a decision written in the test.

Not changed here (other packages' files): the landing passes the input's placeholder as
the name while the field is empty, so the corner reads "Your clinic" / "Ihre Praxis" and,
in Japanese, "医院名" ("clinic name", a form label) until the visitor types (`teaser.tsx`,
`content/landing/ja.ts`); a 40+ character name with no spaces runs off the sign-off, and a
Latin name in an Arabic video loses its trailing full stop to the wrong side (the
composition's `CtaScene` and `ClinicName`); the dev bench (`worker/src/bench/frames.ts`)
and `scripts/render-social-kit.mts` still name removed preview ids; the KM-13 row in
`docs/KNOWN_MISTAKES.md` still quotes only "strong colors".

## Ninth pass (29.11.2026): KM-54, the German whitening sample, and the peaks

No API call: no LLM, no TTS, no stock footage. Found by the contact-sheet review the same night
(`docs/QUALITY.md`, "Sample review, 29.11.2026").

- **`es/limpieza-dental` (KM-54).** The 17.11 re-render brought back "Llega al borde de la encía.".
  Its render folder (`render-plan.json` + `voiceover.master.wav`) no longer exists, but the
  corrected 15.11 render is in git (commit f52dfcc). Compared frame by frame with the 17.11 file it
  differs in two places only: the card scene (frames 385–444) and the sign-off (the removed handle);
  same 714 frames, same audio (identical MD5). So frames 380–452 of the 15.11 file were spliced into
  the 17.11 file, encoded at the sample settings, and the narration stream copied unchanged. Checked:
  the result differs from the 17.11 file only in the card scene and matches the 15.11 card; no seam
  at either cut; -14.3 LUFS / -3.9 dBTP as before. Poster unchanged (frame 0.9 s is the same). The
  hero skip `[[4.3, 7.6]]` still holds.
- **`de/bleaching-zahnschmelz` (KM-55, KM-56).** Re-rendered with `renderPlan` from its saved
  `render-plan.json` (`/home/user/dv-preview-sources/de-rerender/`) and its own
  `voiceover.master.wav`: clinic "Demo Zahnarztpraxis", brand colour 1E3A5F and the "DZ" logo as
  on the other German samples, no handle, photos `whitening-01` (whitening tray, behind the hook),
  `clinic-07` (chair), `cleaning-02` (mirror and probe) instead of the ice-cream bowl, the tray and
  the frosted window. The card "Nach dem Bleaching sind stark gefärbte Getränke kurz eher
  ungünstig." now reads "Verzichten Sie nach dem Bleaching ein, zwei Tage auf Kaffee, Tee und
  Rotwein." (the DE live preview's card since 24.11). Same timing (27.6 s), so the hero skip
  `[[7.2, 10.8]]` is still the footage scene. -14.1 LUFS / -2.6 dBTP after compression. Still
  spoken: "Kräftige Farben sind kurz danach oft ungünstig." (KM-53, now caught in German; needs a
  paid re-voice).
- **KM-57, five files over -1 dBTP.** `scripts/compress-dentvideo-sample.mts --copy-video` redid
  only their audio (video streams bit-identical): es/primer-diente 0.0 → -2.0, pl/pierwsza
  -0.1 → -1.3, ja/tsumetai -0.3 → -1.9, en/whitening -0.6 → -1.9, pl/bol -0.6 → -1.3 dBTP,
  loudness -14.3 to -14.6 LUFS.

Contact sheets (frame 0, six evenly spaced, the last, poster 0.9 s and 1.5 s) of every changed
file were looked at. Not touched: the spoken flaws of the PL, JA, AR and DE aligner samples (paid
re-voice, the owner decides).

## Tenth pass (02.12.2026): retired background photos (KM-85)

No API call. The background audit (`docs/QUALITY.md`, "Background audit") retired 27 library photos,
two of which the ninth pass had put into `de/bleaching-zahnschmelz` (`clinic-07`, an office chair
under a camera lens, and `cleaning-02`, a vanity hand mirror), and made `whitening-01` (its hook
photo, a cut-crystal tray) hand-pick only.

- **`de/bleaching-zahnschmelz`.** Re-rendered with `renderPlan` from the ninth pass's plan (scratchpad
  `nsf/de/render-plan.json`, copied with the audit sheets to
  `/home/user/dv-preview-sources/bg-audit-2026-12-02/de-bleach/`) and its own
  `voiceover.master.wav`; only `backgrounds` changed, to what `startingBackgrounds` now gives this
  video: `clinic-01` (the treatment room, behind the hook), `hygiene-13`, `clinic-13`. Same cards,
  logo, sign-off and timing (27.6 s, so the hero skip still holds); compressed with
  `scripts/compress-dentvideo-sample.mts --poster`: -14.1 LUFS / -2.6 dBTP. Compared frame by frame
  with the 29.11 file at 0, 0.9 s, one frame per scene and the last frame. The footage scene
  (7.2-10.8 s) is caption-only, as it was on 29.11: no stock key on the build machine.
- **Not re-rendered:** the other 16 samples that show a retired photo (list in
  `docs/KNOWN_MISTAKES.md`, "Live samples"). Their render folders are gone except
  `de/kinder-zahnarztangst` and `en/proper-brushing-technique`; those two were rendered before the
  17.11 batch re-render, so a new render from them must first be compared card by card with the
  published file (the KM-54 lesson) before it replaces anything.

## Not changed on purpose

- `worker/src/dental/fixtures/baseline-scripts.json`: the November 2026 baseline
  that the offline quality eval grades. It records what the pipeline produced, so
  it keeps the old closings.
- `{web,worker}/.../backgrounds/fixtures.json`: input text for the background-photo
  ranking tests. These files are not shown to anyone.
- The ad checker's sample text and the guides that quote "hemen randevu alın" as
  an example of what not to write.

## Eleventh pass (02.12.2026): background library round 2, three samples re-rendered (KM-85)

No LLM, no TTS, no stock footage: spend was fal.ai only (about $4.44 for 85 stills).

- **Library:** 5 new approved photos after an independent review (12 in `DENTAL_PHOTOS`; 18 of my own 23 approvals failed it), added with `scripts/dentvideo-backgrounds/add-photos.py`
  (not `build-library.py`, which would rebuild from raw images that no longer exist and drop every v1 photo).
  Verdicts in `audit-2026-12-02.json`, the 79 rejected candidates and why in `review.v1.json` `round3`.
- **Re-rendered from the saved render plan and mastered narration** (`dv-preview-sources/en-brush`, `en-wh3`,
  `de-premium`), with only `backgrounds` changed and the sign-off's `handle` removed (the saved plans still carry the
  handle that was dropped on 17.11.2026): `en/proper-brushing-technique`, `en/whitening-myths-debunked` (`whitening-24`, `clinic-13`, `hygiene-29`),
  `de/kinder-zahnarztangst` (`kids-01`, `clinic-01`, `kids-26`). Command: `bg-audit-2026-12-02/rerender-round2/render.mts <plan> <voiceover.master.wav> <logo.png> <outDir>`
  with `REMOTION_BROWSER_EXECUTABLE=/usr/bin/google-chrome REMOTION_CHROME_MODE=chrome-for-testing`, then
  `compress-dentvideo-sample.mts` with `--poster`. Timing identical to the old files (27.456 / 25.045 / 29.653 s), so the
  hero loop skips are unchanged. Checked: 12-frame contact sheet old vs new, text unchanged, loudness -14.6 / -14.2 / -14.5 LUFS.
- **The other 13 samples with a retired photo have no render plan** (the plans were scratch files). To redo one: take its
  narration from the published file (`ffmpeg -i x.mp4 -vn narration.wav`; no music bed is mixed in), rebuild the plan
  (scene kinds and texts are in `worker/src/dental/fixtures/published-samples.json`, durations from the narration's pauses),
  render with the command above and the photos `startingBackgrounds` gives for that topic. Or re-voice: the 13 narrations
  are roughly 4,500 to 5,000 characters in total.

## Twelfth pass (02.12.2026): background library round 3 (Pexels), the last 13 samples with a retired photo

No LLM, no TTS, no stock footage, no paid call: $0. The 17 photos are Pexels originals from the public
CDN (no API key).

- **Library:** 17 real stock photos approved by an independent full-size review, added with
  `add-photos.py --pexels pexels.v3.json` (crop centre per photo, the top 86 % of `cleaning-41`),
  provenance (photographer, page, Pexels License) in the manifest and the audit record. 29 photos in
  `DENTAL_PHOTOS`, 16 for any topic. Rules from the review in `suggest.ts` (see `docs/QUALITY.md`).
- **Every published sample was checked by machine, not only the known list:** each 0.5 s frame of the
  24 files was matched against all 103 photos ever shipped (the 27 retired ones restored from git),
  by correlation of the lower part of the frame (0.82 to 0.99 on a real match). Exactly the 13 known
  samples showed a retired photo; no other sample does.
- **Plans rebuilt, because none of the 13 had a saved render plan:**
  - six were the same render as a live preview plan (`web/public/dentvideo/preview/<lang>/*.json`:
    the plan as rendered, timed to the narration; same scene texts, emphasis and frame count):
    `tr/implant-asamalari`, `tr/dis-tasi-temizligi`, `tr/beyazlatma-hassasiyet`, `ja/ha-ga-nuketa-mama`,
    `ar/qahwa-baad-altabyid`, `pl/pierwsza-wizyta-dziecka`. Their theme as published (git history of the
    preview files: `sunrise` for AR and PL until the house look of 24.11), the cta `handle` removed;
  - seven (`es/*`, `fr/*`, `pl/wybielanie-przed-slubem`) from `published-samples.json` (texts) with each
    scene's start measured on the published file: a first estimate from text-edge changes, then a render
    of the rebuilt plan without photos, whose white text was aligned with the published frames around
    every cut (validated on `tr/dis-tasi-temizligi`, whose timing is known: every cut within one frame).
- **Narration:** the published file's own audio track (`ffmpeg -i x.mp4 -vn -c:a pcm_s16le`), so text and
  voice keep their timing; total frames equal the published file's, so the hero loop skips hold.
- **Look:** clinic name, brand colour and logo as published: "Demo Diş Kliniği" #0F5C5C "DK",
  "Clínica Dental Demo" #2F5D8A "CD", "Cabinet Dentaire Démo" #5B3F6B "CD" (the logos regenerated
  exactly: a brand circle with white DejaVu Sans Bold initials at 150 px on 400x400, as the saved
  DS/DZ logos are). JA, AR and PL have no logo or name, as published; their brand colours were never
  recorded, so the hue was read off the published frames (JA #2F658E, AR #196661, PL #81313C). The
  current renderer draws photos brighter than the 17.11 renders did (light wash, a plate under each
  text block), so the 13 now look like today's production videos and like the round-2 re-renders.
- **Photos:** chosen from what `startingBackgrounds` ranks for each topic, by hand where the plain list
  would put two different treatment rooms or the two near-identical mirror-and-probe photos in one
  video, or repeat a photo across a language's three samples; `whitening-24` (approved, ranked below
  the top 16 by the suggestion list) opens the whitening samples.
- **Result:** same frame count as each published file (885, 783, 726, 714, 825, 717, 630, 822, 813, 705, 960,
  921, 1113 frames), -14.0 to -14.5 LUFS, -1.2 to -3.7 dBTP, posters regenerated (frame 0.9 s); the frame-0 mean
  brightness went from 0.31-0.34 to 0.36-0.47. Every re-rendered file watched as a contact sheet of one frame per
  0.5 s: approved photos only (matched again by machine), text on its plate over every photo, no dark opener.
  The first render of `fr/detartrage` opened on `hygiene-42` (white brushes on white marble), which washed out under
  the lilac tint; it now opens on `hygiene-45` (toothpaste on a bamboo brush). Photo lists per sample (now and
  before): `docs/KNOWN_MISTAKES.md`, "Update 02.12.2026, round 3".
- **Landing app shots** (`web/public/dentvideo/landing/<locale>/{card,review,week}.webp`, all eight locales):
  re-captured from the dev harness (`/dentvideo/dev/app?lang=…`, `DENTVIDEO_DEV_PREVIEW=1`) with Playwright at a
  390x694 viewport and device scale 540/390, which reproduces the 15.11 shots' 540x960 framing (the untouched
  `setup.webp` matched within a mean of 2.9 levels); `card` = the week's first card under the sticky tabs, `review`
  = the player opened with "Watch and approve", `week` = the top of the library. WebP quality 70, 540 KB for the
  24 files (535 KB before). `setup.webp` has no photo and was left as it was.
- **"How it works" shots (03.12.2026)** (`web/public/dentvideo/landing/<locale>/how-{setup,week,card}.webp`): not crops of
  the full screens any more but one element each (clinic details card, week card, a video card ready to approve), captured
  by `node scripts/dentvideo-landing-shots.mjs` from the dev harness (`/dev/app?state=five`: Starter, five videos all ready
  to approve, so "0 of 5 approved" under "Five videos every Monday") at device scale 2 on a transparent page, help links and
  the week card's buttons hidden, the card's thumbnail a later frame of the same sample (photo on top, one short line under
  the play button). The script writes their sizes to `web/src/content/landing/how-shots.ts`; `how-section.test.ts` checks
  the files against it. The full screens (`setup`, `week`, `card`, `review`) stay for the help center and the review phone.
- Everything needed to redo this pass (rebuilt plans, `render.mts`, `align.py`, `build-plans.py`, the logos,
  `landing-shots` notes) is in `/home/user/dv-preview-sources/bg-audit-2026-12-02/rerender-round3/`. Render:
  `cd worker && TMPDIR=<dir> npx tsx render.mts <plan.json> <narration.wav> <logo.png|-> <outDir>` (the output
  directory must be inside `TMPDIR`: `lib/media-input.ts` only reads media under the OS temp dir), then
  `npx tsx ../scripts/compress-dentvideo-sample.mts <render> <sample.mp4> --poster <sample.jpg>`.

### Same day, after the second independent review (PR #305 fix round)

$0 again (no LLM, TTS or stock call). All 13 re-rendered once more from the same rebuilt plans, four with one photo
swapped (KM-96, KM-97, KM-95):
`es/cuidado-encias` `hygiene-40` → `hygiene-13`; `fr/blanchiment-email` `hygiene-40` → `hygiene-29`;
`pl/wybielanie-przed-slubem` `clinic-44` → `hygiene-43`; `es/limpieza-dental` `hygiene-41` → `clinic-13`. The other nine
keep their photos.

- **Audio offset fixed.** The first pass put every file's audio 42.7 ms (2048 samples at 48 kHz) behind the published
  file's: the narration extracted from the published file is aligned (0.0 ms), and the Remotion render alone adds the
  2048 samples (the compression adds nothing). Each narration now loses its first 2048 samples and gains 2048 of silence
  at the end (`atrim=start_sample=2048,apad=pad_len=2048`), so the length holds. Measured on all 13 final files against
  the published file of `origin/main` by cross-correlation of the decoded audio: 0.0 ms over the first 30 s and over the
  last 10 s (was 42.7 ms). This also means a production render puts the narration about 43 ms after the plan's timing:
  Remotion's AAC path (ADTS) adds the 2048 samples. Rated LOW by the second review and not user-visible (EBU R37 allows
  up to 60 ms late); not fixed here. A fix needs an impulse regression test (a click on a known frame, measured in the
  rendered file). See `docs/QUALITY.md`.
- Frame counts equal the published files'; -14.0 to -14.5 LUFS, -1.2 to -3.4 dBTP; posters regenerated at 0.9 s.
- What every published sample shows is now recorded frame by frame in `scripts/dentvideo-backgrounds/sample-photos.json`
  (`sample-photos.py`, with each file's sha256); the 13 match their plans exactly.
- Landing app shots re-captured (all eight locales, 540x960, 543 KB): the dev app's demo week now plays only samples whose
  every photo is approved, titled by their own topic (`web/src/app/dentvideo/dev/app/demo-samples.ts`), and the flagged
  video that opens the card and review shots is always one of them. A text line cut in half by the bottom edge (the
  "Best time" hint) is left out of the review shot.

## Thirteenth pass (09.12.2026): the English samples before the US Meta ad (KM-192 to KM-194)

$0: no LLM, no TTS, no stock call. A review of the three EN samples (the US ad sends visitors to the EN landing) found
a dark, caption-only scene in each (KM-193), cards up to 2.6 s off the voice (KM-194), a spoken whitening hook whose
premise contradicts its answer (KM-192), and a weak aligner sign-off.

- **Re-rendered, not yet published.** All three from their own published narration (`ffmpeg -i x.mp4 -vn`, the first
  2048 samples trimmed and padded back as in the twelfth pass: measured 0.0 ms against the published audio), the same
  photos, "Demo Dental Studio", brand #0F766E and the "DS" logo (regenerated as in round 3: a brand circle with white
  DejaVu Sans Bold initials, 400x400). Plans: `worker/src/remotion/fixtures/en-samples-2026-12-09/*.render-plan.json`.
  - every former footage scene is a statement card over the photo (the renderer does this since F17; the plans say it
    outright), so no scene is darker than the video (`darkStretches`: none);
  - every cut sits on the narration's word timings (local faster-whisper `small.en`, `narration-words.json`): each card
    comes up 0 to 0.5 s before its line (`sceneDrift`); before, aligners ran 1.8-2.6 s late from 7 s, whitening 1.6-2.1 s
    early, brushing's compare and list 1.6-2.0 s late;
  - `en/whitening-myths-debunked`: hook "Does whitening thin enamel?" (was "Whitening your teeth? Not as harsh as you
    think."), card "It works on stains, not enamel." (was "It lifts stains, not enamel.");
  - `en/caring-for-clear-aligners`: sign-off "Ask us to check your aligner care routine." (was "Ask if your aligner care
    routine needs a quick check."; the narration says "If you want, ask us to check your routine.");
  - `en/proper-brushing-technique`: text unchanged, compare and list moved onto the voice.
  - Compressed with `scripts/compress-dentvideo-sample.mts --poster`: aligners -14.3 LUFS / -1.7 dBTP, whitening -14.3 /
    -3.2, brushing -14.0 / -2.4; frame counts as published (660, 750, 822). `scriptProblems` on each new plan with its
    narration: none (whitening with the corrected hook below).
- **Still spoken:** whitening's hook "Thinking about whitening because it might wear down enamel?" (KM-192). The fix,
  "Worried whitening might wear down enamel?", needs a paid re-voice. The published voice was OpenAI `tts-1-hd` nova,
  which the pipeline no longer has (`docs/TTS.md`), so the whole narration is voiced again on ElevenLabs (the EN default
  narrator): 353 characters, about $0.11 at `DEFAULT_ELEVEN_USD_PER_1K` ($0.30). Not run: it needs the owner's approval
  and `ELEVENLABS_API_KEY`.
- **Meanwhile** the EN landing opens on `en/proper-brushing-technique` (`dentvideo-samples.ts`; hero loop
  `skip [[6.8, 11.3]]` over the published file's dark scene); whitening moved to the third slot. No other language changed.

To publish the three re-renders (after a look at them):

1. Copy `<slug>.mp4` and `<slug>.jpg` from the render folder into `web/public/dentvideo/samples/en/`.
2. `web/src/content/dentvideo-samples.ts`: brushing `hero: { start: 0.9, skip: [] }` (no dark scene any more);
   whitening `name: "Does whitening thin enamel?"`. `dentvideo-examples.ts` `onScreen`: the whitening hook and card, the
   aligner sign-off. `worker/src/dental/fixtures/published-samples.json`: the same three texts, and the scenes that were
   `footage` become `statement`.
3. Remove the three `en/…` files from `LIVE_DARK` (`worker/src/remotion/sample-checks.test.ts`), re-run
   `scripts/dentvideo-backgrounds/sample-photos.py` (sha256 per file), then the release flow in `CLAUDE.md`.
4. Check each published file: `cd worker && npx tsx ../scripts/check-dentvideo-sample.mts <file.mp4> --plan
   <render-plan.json> --words <words.json>` (exit 0).

After a re-voice: transcribe the new narration locally, retime the plan to it as above, render, check with the same
script, then publish whitening as in steps 1-4 and put it back first in the EN week if every check is clean.

**Re-voiced the same day (whitening).** The narration with the fixed hook ("Worried whitening might wear down enamel?",
otherwise word for word the published text) was generated in the main session on the owner's approval: ElevenLabs
`eleven_multilingual_v2`, voice `Nhs7eitvQWFTQBsf0yiT` ("Sarah Explains"), default voice settings, one call, 22.88 s
raw. No further paid call: the raw mp3 went through the pipeline's own `prepareNarration` with a fetch stub that
returns those bytes (mastering to -14 LUFS and cut-snapping, no network): 23.15 s, -14.0 LUFS, -1.5 dBFS peak. Local
faster-whisper `small.en` heard the text word for word; pauses only at sentence ends. The plan was retimed to the new
word timings (`fixtures/en-samples-2026-12-09/whitening-myths-debunked.revoiced.render-plan.json`, words under
`whitening-myths-debunked.revoiced` in `narration-words.json`): every card 0.08 to 0.41 s before its line, no dark
stretch, 750 frames, -14.1 LUFS / -3.9 dBTP after compression. Steps 1-4 above are done in the repo for all three files
(PR #353): whitening first again with `hero: { start: 0.9, skip: [] }`, the three EN files out of `LIVE_DARK`,
`sample-photos.json` re-measured (same photos, new hashes). What is left is the release flow: merge, deploy web, check
the live files' hashes.

