# Turkish samples: review of 2026-12-03 and the rewrites

The owner watched the three Turkish samples on dentvideo.com/tr and said: "ses çok yapay, bilgiler
kaliteli değil, ai gibi, çok mantıksız ve gereksiz". This file holds the sentence-by-sentence
verdict, what made the voice sound artificial, and the rewritten scripts for the re-render. The
rewrites are also a test fixture (`worker/src/dental/fixtures/tr-rewrites-2026-12-03.json`): each
must pass every deterministic check (`tr-samples-2026-12-03.test.ts`). Register rows: KM-125 to
KM-136 in `docs/KNOWN_MISTAKES.md`.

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

## Owner decisions of 2026-12-03

1. **A Turkish video ends on the useful tip itself.** No generic "hekiminize sorun" closing: the
   legal notice under every video already says it. A referral stays only for a real warning sign,
   with its trigger (bleeding past two weeks, pain past a week or in one tooth), in the scene
   BEFORE the closing tip. Enforced by KM-136 (`script-logic.ts` `referralClosing`): a referral
   closing without a trigger blocks a TR script, a closing that is a triggered referral is asked
   once (soft). KM-125 (the empty deferral "neyin uygun olduğunu hekiminiz söyler") stays.
2. **Re-render approved, cap $1**, run by the coordinator from the scripts below (TTS only, no
   Claude call).

## The rewrites (final, reviewed by Fable, 2026-12-03)

The source of truth is `worker/src/dental/fixtures/tr-rewrites-2026-12-03.json`; every script
passes `scriptProblems`, `softScriptProblems`, `narrationProblems` and `voiceSlips`
(`tr-samples-2026-12-03.test.ts`). Changes against Fable's texts, all so the checks pass or the
video renders: the implant duration is "çoğu zaman üç ila altı ay" (coordinator); the cleaning card
keeps "genellikle" because the narration hedges it (dropped-hedge check); the whitening closing was
split into a two-item list plus a closing card, because the clinic sign-off renders on the closing
card and a plan without one has no sign-off. Footage scenes render as caption cards on the brand
background in the TTS-only path (no stock call); the query is kept for a later full render.

### İmplant aşamaları (446 characters spoken)

Hook card: **İmplant yapıldı. Diş neden hemen takılmıyor?**

Cards: "Önce implant çene kemiğiyle kaynaşmalı." · İlk aylar: "İmplant kemikle kaynaşır." / Sonra:
"Kalıcı diş takılır." · footage (dental implant model): "Kaynaşma çoğu zaman üç ila altı ay
sürer." · "Ön bölgede bu sürede çoğu zaman geçici diş kullanılır." · closing card: "Beklerken: sert
ısırmayın, temiz tutun, sigaradan uzak durun."

> İmplantınız yapıldı ama üstüne diş neden hemen takılmıyor? Çünkü implantın önce çene kemiğiyle
> kaynaşması gerekiyor, çiğnerken bütün yükü o kemik taşıyacak. Bu kaynaşma çoğu zaman üç ila altı
> ay sürüyor, kalıcı diş de ondan sonra takılıyor. İmplant ön bölgedeyse bu sürede çoğu zaman
> geçici bir diş kullanılıyor. Beklerken o tarafla sert bir şey ısırmayın, bölgeyi de temiz tutun.
> Sigaradan da uzak durun, çünkü sigara kaynaşmayı zorlaştırabilir.

### Diş taşı temizliği (410 characters spoken)

Hook card: **Diş taşı temizliği dişleri aşındırır mı?**

Cards: "Aşındırmaz. Yalnızca dişe yapışmış taşı alır." · footage (dental model teeth): "O boşluk
zaten vardı, taş dolduruyordu." · Taş varken: "Diş eti şişer, kolay kanar." / Temizlikten
sonra: "Kanama genellikle bir iki haftada azalır." · "İki haftada azalmazsa hekiminize gösterin." ·
closing card: "Kanıyor diye fırçalamayı bırakmayın."

> Diş taşı temizliği dişi aşındırmaz, yalnızca üstüne yapışmış taşı alır. Temizlikten sonra
> dişlerin arası açılmış gibi gelebilir ama o boşluk zaten vardı, taş dolduruyordu. Taş gidince
> şişmiş diş eti toparlanır, kanama da genellikle bir iki haftada azalır. Kanama iki haftada
> azalmazsa hekiminize gösterin. Bu sürede kanıyor diye fırçalamayı bırakmayın, kanayan yeri
> yumuşak bir fırçayla bastırmadan temizleyin.

### Beyazlatma ve hassasiyet (401 characters spoken)

Hook card: **Beyazlatmadan sonra dişleriniz sızlıyor mu?**

Cards: "Beklenen bir durum. Çoğu kişide birkaç günde geçer." · footage (teeth whitening gel): "Jel
dişi kısa bir süre hassaslaştırır." · "Bir haftayı geçerse ya da tek dişte zonklarsa hekiminize
gösterin." · list "Bu birkaç gün": "Hassas diş macunu kullanın" / "Çok soğuk ve çok sıcaktan
kaçının" · closing card: "Ekşi yiyecek ve içeceklere de ara verin."

> Beyazlatmadan sonra dişleriniz sızlıyorsa bu beklenen bir durum, çoğu kişide birkaç günde geçer.
> Sızı dişin bozulduğunu göstermez, beyazlatma jeli dişi kısa bir süre hassaslaştırır. Bir haftayı
> geçerse ya da tek bir dişte zonklamaya dönerse hekiminize gösterin. O zamana kadar hassas dişler
> için üretilmiş bir macun kullanın. Çok soğuk, çok sıcak ve ekşi yiyecek ve içeceklere de birkaç
> gün ara verin.

Clinical basis (mainstream patient guidance): osseointegration commonly takes about three to six
months before the final crown, with a temporary tooth commonly provided in the visible zone;
avoiding hard biting on the side, keeping the site clean and not smoking support healing (smoking
raises implant failure risk). Professional scaling does not wear enamel; spaces that appear after
it were filled by calculus; gingival bleeding usually settles within one to two weeks with regular
gentle brushing. Whitening sensitivity is common and transient (days), eased by desensitising
toothpaste and avoiding temperature extremes and acidic food and drink; pain past a week or
throbbing in one tooth needs a look. A dentist should still read the three before they go live.

## Re-render (approved 2026-12-03, cap $1)

| Item | Amount | Cost |
|---|---|---|
| Claude | none (the scripts are fixed) | $0 |
| ElevenLabs narration, Burcu, one take each | 1,257 characters | ~$0.28 at $0.22 / 1k |
| One retake per video, only if a take is off | +1,257 characters | ~$0.28 |
| **Worst case** | **2,514 characters** | **~$0.55**, under the $1 cap |

Voice: ElevenLabs `eleven_multilingual_v2`, Turkish female voice Burcu `ZgndNiUCwSn9oAFrs6rJ`
(`resolveEleven("tr","female")`, stability 0.6, similarity 0.8, style 0), the production voice.
The script runs `prepareNarration` with `tries: 1`, so a failed call is never repeated
automatically; a retake is a deliberate second run with the slug as argument.

Tooling (outside the repo, in `/home/user/dv-preview-sources/tr-rewrites-2026-12-03/`):
`rerender.mts` (checks, character count, TTS, mastering, local Remotion render, and the
`plan.json` / `render-plan.json` / `week.json` / `selection-tr.json` the preview builder needs;
`--dry-run` and `--fake-audio` make no network call), `preview-tr.sh` + `merge-manifest.mjs`
(rebuild the three TR previews and put back the two TR previews whose sources are not on this
machine, `implant-implant-sonrasi-bakim` and `aligners-seffaf-plak-ve-icecekler`). The preview
path was tested end to end with `--fake-audio` (silent narration, no call) and reverted.

```bash
cd /home/user/wt-trquality/worker
export TMPDIR=/tmp/tr-rr && mkdir -p $TMPDIR        # media-input reads media only under TMPDIR
S=/home/user/dv-preview-sources/tr-rewrites-2026-12-03
npx tsx $S/rerender.mts --dry-run                   # free: checks clean, 1,257 characters
ELEVENLABS_API_KEY=… npx tsx $S/rerender.mts        # paid: ~$0.28, writes $TMPDIR/tr-rerender/<slug>/video.mp4
# a retake of one video only: ELEVENLABS_API_KEY=… npx tsx $S/rerender.mts dis-tasi-temizligi
for s in implant-asamalari dis-tasi-temizligi beyazlatma-hassasiyet; do
  npx tsx ../scripts/compress-dentvideo-sample.mts $TMPDIR/tr-rerender/$s/video.mp4 \
    ../web/public/dentvideo/samples/tr/$s.mp4 --poster ../web/public/dentvideo/samples/tr/$s.jpg
done
$S/preview-tr.sh /home/user/wt-trquality $TMPDIR/tr-rerender   # free: TR previews + manifest
```

Then, before anything ships: contact sheet (one frame per scene, first and last) and a local
Whisper transcript of each sample, compared word for word with the narration above; loudness
about -14 LUFS, peaks below -1 dBFS.

Web files that change:

- `web/public/dentvideo/samples/tr/{implant-asamalari,dis-tasi-temizligi,beyazlatma-hassasiyet}.{mp4,jpg}`
- `web/src/content/dentvideo-samples.ts`: the three TR entries' `name` (the new hooks) and
  `seconds` (the new lengths); implant is the hero, check `hero.start`.
- `web/public/dentvideo/preview/tr/{implant-implant-tedavisinin-asamalari,cleaning-dis-tasi-ve-dis-eti-kanamasi,whitening-beyazlatma-sonrasi-hassasiyet}.{json,mp3}`
  and `web/src/lib/dentvid/preview-manifest.ts` (TR seconds), both written by `preview-tr.sh`.
- `web/src/content/dentvideo-examples.ts` (TR example texts) and
  `web/src/app/dentvideo/dev/checks/page.tsx` (TR lines) if they quote the old narration.
- Worker, after the new samples are live: `fixtures/published-samples.json` TR entries get the new
  texts and `known: []`, the LIVE map in `known-mistakes-worker.test.ts` drops the TR hits, and the
  live note in `docs/KNOWN_MISTAKES.md` says KM-125 to KM-136 are fixed on the site.
