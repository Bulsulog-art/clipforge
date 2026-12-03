# Turkish samples: review of 2026-12-03 and the rewrites

The owner watched the three Turkish samples on dentvideo.com/tr and said: "ses çok yapay, bilgiler
kaliteli değil, ai gibi, çok mantıksız ve gereksiz". This file holds the sentence-by-sentence
verdict, what made the voice sound artificial, and the rewritten scripts for the re-render. The
rewrites are also a test fixture (`worker/src/dental/fixtures/tr-rewrites-2026-12-03.json`): each
must pass every deterministic check (`tr-samples-2026-12-03.test.ts`). Register rows: KM-125 to
KM-135 in `docs/KNOWN_MISTAKES.md`.

Method, no paid call: narration transcribed with local faster-whisper (small and medium), checked
against the published render plans (`fixtures/published-samples.json`, word for word the same);
frames at 1 fps as contact sheets; rate, pauses and pitch measured on the audio (numpy YIN).

## Verdict per sentence

Legend: OK, WEAK (true but adds little), BAD (wrong, illogical, filler or not Turkish).

### `tr/implant-asamalari` (30 s)

| # | Sentence | Verdict |
|---|---|---|
| 1 | İmplant yapıldı ama diş hemen hazır olmaz. | WEAK: past "yapıldı" with a general "olmaz"; the card says "daha hazır değil", the voice something else |
| 2 | İmplant önce kemiğe tutunur, sonra üst parça eklenir. | WEAK: "tutunur" and "üst parça" are not how a dentist says it ("kemikle kaynaşır", "kalıcı diş") |
| 3 | Yani süreç iki adımdır. | BAD: filler, and contradicted by the four stages in sentence 8 (KM-128) |
| 4-5 | Önce implant çene kemiğine yerleştirilir. Ardından üst yapı takılır. | BAD: sentence 2 again in other words (KM-131) |
| 6 | Bu bekleme boşuna değildir. | BAD: no wait was mentioned; defensive filler (KM-126, KM-135) |
| 7 | Amaç, kemiğin implantı taşımasıdır. | BAD: "The aim is…" calque (KM-127) |
| 8 | Süreç genelde böyle ilerler: muayene ve planlama, yerleştirme, iyileşme ve üst yapı. | BAD: a list read aloud, the third telling of the order, four stages after "two steps" (KM-128, KM-129) |
| 9 | Sizde hangi aşamanın geçerli olduğunu kontrolünüzde hekiminiz söyler. | BAD: empty deferral (KM-125) |

What a patient wants and never heard: how long the wait is (usually a few months), whether they
will have a temporary tooth, what to do meanwhile.

### `tr/dis-tasi-temizligi` (26 s)

| # | Sentence | Verdict |
|---|---|---|
| 1 | Fırçalarken kanama mı oluyor? | OK |
| 2 | Bazen sebep diş taşıdır. | WEAK: true, vague |
| 3 | Fırça evde plağı alır ama taşlaşanı sökmez. | WEAK: correct; "taşlaşanı sökmez" is clumsy, "evde" redundant |
| 4 | O birikim diş etini tahriş eder, kanamayı artırabilir. | OK |
| 5 | Bu temizliği hekim yapar. | BAD: "Bu temizlik" was never introduced (KM-135) |
| 6 | Sonrasında hafif hassasiyet olabilir, sonra diş etleri sakinleşir. | BAD: "sonrasında … sonra"; "sakinleşir" is a calque (KM-127) |
| 7 | Bir de size verilen önerilere uyun. | BAD: which advice? filler (KM-126) |
| 8 | Diş taşı ve kanama için size neyin uygun olduğunu kontrolünüzde hekiminize sorun. | BAD: empty deferral (KM-125) |

Cards: "Hekiminizin talimatını izleyin" (filler), "Diş etleri sakinleşir" (calque). Missing: the
question Turkish patients actually ask, "temizlik dişleri aşındırır mı, araları açar mı?", and when
bleeding should stop.

### `tr/beyazlatma-hassasiyet` (24 s)

| # | Sentence | Verdict |
|---|---|---|
| 1 | Beyazlatmadan sonra dişleriniz sızladı mı? | OK |
| 2 | Bu hassasiyet, işlemin bilinen bir yan etkisidir. | OK (bookish) |
| 3 | İlk günlerde kısa sürer. | BAD: "lasts short in the first days" says nothing (KM-127) |
| 4 | Soğukla sıcak daha çok hissettirir. | BAD: not Turkish (KM-127) |
| 5 | Çoğu kişide birkaç gün içinde azalır. | OK |
| 6 | Uzarsa ya da artarsa hekiminize söyleyin. | OK |
| 7 | İlk günlerde koyu içecekleri sınırlayın. | BAD here: stain advice in a sensitivity video, copied from a prompt example (KM-132) |
| 8 | Sizin durumunuzda neyin normal olduğunu kontrolünüzde hekiminiz açıklar. | BAD: empty deferral (KM-125) |

Missing: what to do about the sızı (a sensitivity toothpaste, lukewarm water, a break from very cold
and hot), and when it is no longer normal.

## Why the voice sounds artificial

1. **It is not the production voice.** The three files were rendered on 2026-11-15 and 2026-11-17,
   two weeks before narration moved to ElevenLabs (2026-12-01). They were spoken by OpenAI
   `tts-1-hd` with the planner's default voice `nova`, an English voice reading Turkish, with no
   instructions (tts-1 takes none). Whisper medium heard "Beğazlatmadan" for "Beyazlatmadan".
   Clinics now get ElevenLabs `eleven_multilingual_v2` with a native Turkish narrator (Burcu,
   female; Cavit, male). KM-134.
2. **The script was written as a row of short statements.** 5.6 to 6.6 words a sentence, 8 to 10
   full stops in 22-28 s, six sentences of four or five words in a row in the implant video. Every
   stop is a falling cadence and a pause of 0.2-0.8 s, so it sounds like a list being read
   (KM-130), and one sentence is literally a list (KM-129).
3. **Not the cause:** speaking rate (121-128 words a minute overall, 137-149 while speaking, normal
   for Turkish, whose words are long) and pitch movement (standard deviation about 3 semitones,
   the same as the ElevenLabs Burcu sample on the site, `web/public/dentvideo/voices/tr-female.mp3`).

| File | Words | Sentences | Words/sentence | wpm | Pauses ≥150 ms | Pitch SD |
|---|---|---|---|---|---|---|
| implant | 56 | 10 | 5.6 | 121 | 11 (mean 0.40 s) | 3.0 st |
| cleaning | 53 | 8 | 6.6 | 128 | 8 (mean 0.52 s) | 3.1 st |
| whitening | 46 | 8 | 5.8 | 123 | 8 (mean 0.45 s) | 3.4 st |
| ElevenLabs Burcu sample | 17 | 2 | 8.5 | 149 | 1 | 3.0 st |

What changed for the voice: nothing in the ElevenLabs settings (stability 0.6, similarity 0.8,
style 0 were never heard on Turkish; changing them blind would be a guess). The text going to the
voice changed: the narrator now joins points with spoken links, most Turkish sentences 8-14 words
(cap 12 → 14), no list after a colon, no order told twice, and an extra narrator pass when a
draft is chopped (`voiceSlips` → `smootherVoice`, never costs the video).

Before the re-render, two short listening takes are worth their few cents: the same rewritten
sentence with Burcu at stability 0.6 and at 0.5 (ElevenLabs documents lower stability as more
expressive, higher as more even), ~150 characters each. ElevenLabs offers Turkish on
`eleven_multilingual_v2` (current), `eleven_v3` (more expressive, reads audio tags, varies more
between takes; used for Japanese only) and `eleven_flash_v2_5` / `eleven_turbo_v2_5` (cheaper,
lower quality). Keep v2 unless the listening test says otherwise.

## The rewrites

One point per video, the patient's real question, spoken Turkish, a concrete closing. Every one
passes `scriptProblems`, `softScriptProblems`, `narrationProblems`, `voiceSlips` and the new rules.

### İmplant aşamaları

Hook (card): **İmplant takıldı, diş neden hemen gelmiyor?**

Cards: "İmplant önce çene kemiğiyle kaynaşmalı." · İlk aylar: "Kemik implantı sarar." / Ardından:
"Kalıcı diş takılır." · footage (dental implant model): "Kaynaşma çoğu kişide birkaç ay sürer." ·
"Ön dişlerde bu arada genellikle geçici diş kullanılır." · closing: "Sizde geçici diş olup
olmayacağını hekiminize sorun."

Narration (363 characters, 52 words):

> İmplant yerleşti ama üstüne hemen diş konmadı, çünkü önce kemiğin işini bitirmesi gerekiyor.
> İmplantın çene kemiğiyle kaynaşması lazım, çiğnerken yükü o kemik taşıyacak. Bu kaynaşma çoğu
> kişide birkaç ay sürüyor, kalıcı diş de ondan sonra takılıyor. Ön dişlerde bu arada genellikle
> geçici bir diş kullanılıyor. Sizde geçici diş olup olmayacağını hekiminize sorun.

### Diş taşı temizliği

Hook: **Diş taşı temizliği dişleri aşındırır mı?**

Cards: "Temizlik mineyi aşındırmaz, yalnızca taşı alır." · footage (dental floss close up): "O aralık
zaten vardı, taş onu dolduruyordu." · Taş varken: "Diş eti şişer, kolay kanar." / Temizlikten
sonra: "Kanama genelde bir iki haftada azalır." · "Kanayan yeri de yumuşak fırçayla temizlemeye
devam edin." · closing: "Kanama iki haftada geçmezse hekiminize gösterin."

Narration (390 characters, 55 words):

> Diş taşı temizliği dişleri aşındırmaz, yalnızca dişin üstüne yapışmış taşı alır. Temizlikten
> sonra aralar açılmış gibi gelebilir, ama o aralık zaten vardı, taş onu dolduruyordu. Taş gidince
> şişmiş diş eti toparlanır ve kanama genelde bir iki haftada azalır. Bu sürede fırçalamayı
> bırakmayın, kanayan yeri de yumuşak fırçayla temizleyin. Kanama iki haftada geçmezse bunu
> hekiminize gösterin.

### Beyazlatma ve hassasiyet

Hook: **Beyazlatmadan sonra dişleriniz sızlıyor mu?**

Cards: "Bu sızı sık görülür, çoğu kişide birkaç günde geçer." · footage (teeth whitening tray): "En
çok soğuk ve sıcak içerken hissedilir." · list "Bu birkaç günde": "Hassas diş macunu kullanın" /
"Ilık suyla fırçalayın" / "Çok soğuğa ve sıcağa ara verin" · closing: "Sızı bir haftayı geçerse
hekiminize gösterin."

Narration (387 characters, 61 words):

> Beyazlatmadan sonra dişleriniz sızlıyorsa bu sık görülen bir durum ve çoğu kişide birkaç günde
> geçiyor. Sızı en çok soğuk ya da sıcak bir şey içerken hissediliyor. Bu günlerde hassas dişler
> için yapılmış bir macun kullanın ve dişlerinizi ılık suyla fırçalayın. Çok soğuk ve çok sıcak
> içeceklere de birkaç gün ara verin. Sızı bir haftayı geçerse ya da giderek artarsa hekiminize
> gösterin.

Clinical basis (mainstream patient guidance): osseointegration usually takes a few months before
the final crown, with a temporary tooth commonly provided in the visible zone; professional scaling
does not wear enamel, spaces that appear after it were filled by calculus, gingival bleeding
usually settles within one to two weeks of cleaning and regular brushing; whitening sensitivity is
common and transient (days), eased by desensitising (potassium nitrate) toothpaste and avoiding
temperature extremes. A dentist should still read the three before they are voiced.

## Re-render cost (needs the owner's approval)

Recommended path, as in the sixth pass of `docs/PREVIEW_RERENDER.md`: build each video's plan from
the rewrite (keeping the published renders' brand colour, logo and photos), synthesise only the
narration on the production voice, master it, render locally with Remotion, compress
(`compressSample`), new poster, contact sheet and Whisper check, then update the TR previews.

| Item | Amount | Cost |
|---|---|---|
| Claude | none (the scripts are written) | $0 |
| ElevenLabs narration, Burcu, one take each | 1,140 characters | ~$0.25 at the Creator rate ($0.22 / 1k) |
| One retake per video, if a take is off | +1,140 characters | ~$0.25 |
| Optional stability A/B before (2 × ~150 characters) | 300 characters | ~$0.07 |
| **Total** | **~2,600 characters** | **~$0.57**, under 2% of the monthly 130k-character plan; suggested cap $1 |

Running the full pipeline instead (`cli.ts --render`, new scripts from the improved prompts) would
add Claude: about $0.13 a video measured on the 2026-12-03 test weeks ($1.34 for 10 videos), so
~$0.40-0.80 for three plus the same ElevenLabs characters; the scripts would then be new, not the
reviewed rewrites above.
