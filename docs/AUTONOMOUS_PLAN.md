# Autonomous work plan — dental Reels product

Started 2026-11-08 03:05 UTC, runs until **2026-11-08 11:05 UTC** (8 hours).
The owner is asleep. Each hourly check-in reads this file, continues the next
open item, updates the status here, commits and pushes.

## Sabah raporu (2026-11-08)

**Kısaca:** DentVideo canlıda ve uçtan uca çalışıyor. Bir klinik kaydoluyor, profilini giriyor ve haftanın videolarını istiyor. Sistem 15–20 dakikada 5 video üretiyor. Her video klinik doğruluk ve sağlık reklamı kurallarından geçiyor, ses ve görüntü ölçümü yapılıyor, video kliniğin renginde ve logosuyla geliyor. Hiçbir şey hekim onaylamadan yayınlanmıyor.

**Canlı adres: https://dentvideo.com** (2026-11-08'de bağlandı). DNS Hostinger API ile sunucuya yönlendirildi, domain Coolify'da web uygulamasına eklendi ve HTTPS çalışıyor. Eski clipforge.bulsulabs.com/dentvideo adresleri 301 ile dentvideo.com'a gidiyor. Canonical, hreflang ve sitemap dentvideo.com'u gösteriyor. Eski adresler (yönlendirme öncesi):
- https://clipforge.bulsulabs.com/dentvideo, ayrıca /de, /es, /tr ve /fr
- Rehberler: /dentvideo/guides/…
- Uygulama: /dentvideo/app
- Yapay zekâ arama motorları için: /dentvideo/llms.txt

**Gece yapılanlar:**
1. Canlı test: Türkçe (İzmir) ve Almanca (München) test kliniklerinin haftaları üretim sunucusunda üretildi.
   - İlk Türkçe hafta: 5 video hazır, 2 reddedildi. İki ret de yerindeydi: biri uydurma bir "%80" istatistiği, diğeri mutlak bir iddiaydı.
   - Son Almanca hafta: 5/5 hazır, kalite kontrolü temiz, marka rengi uygulanmış.
2. Bulunan ve düzeltilen hatalar:
   - Haftalık videolar kliniğin marka rengini kullanmıyordu.
   - Haftalık videolarda logo yoktu.
   - Açılış cümleleri (hook) cevabı baştan veriyordu.
   - Aynı hizmetten iki benzer konu çıkıyordu.
   - "Bu haftanın videoları" düğmesine ikinci kez basınca, hiçbir şey üretilmediği halde "hazırlanıyor" yazıyordu.
3. Ajan eğitimi: 4 ülke ve 4 dilden sabit test klinikleri ve bağımsız bir "hasta gözüyle" puanlayıcı kuruldu. 10 tur boyunca:
   - Hazır video oranı %88'den %100'e çıktı (24/24).
   - Düzeltme istemeden geçen video oranı %19'dan %58–81'e çıktı.
   - Hook puanı 3,4'ten 4,0'a çıktı (5 üzerinden).
   - Seslendirme puanı 2,8'den yaklaşık 3,6'ya çıktı.
   
   Yeni ajanlar: seslendirme yazarı (anlatıcı), hook editörü (her konu için 4 seçenek yazıp puanlıyor). Uyum denetçisi de güçlü modele alındı ve gereksiz itirazları kesildi. Ayrıntılı tablo aşağıda.
4. Web sitesi:
   - 5 dilde açılış sayfası ve 7 rehber, hreflang etiketleri ve llms.txt.
   - Uygulamanın tamamı 5 dilde. Türk bir hekim hiç İngilizce görmüyor.
   - Açılış sayfasında gerçek örnek bir hafta: demo klinik için düzeltilmeden konan 3 video.

**Sizin kararınızı bekleyenler:**
- ~~dentvideo.com alınsın~~ (alındı ve bağlandı). Mümkünse .de, .es ve .com.tr de alınsın. Marka araştırmasını (USPTO, EUIPO, TÜRKPATENT) buradan yapamadım. Almadan önce bakılmalı.
- **Fiyatlar.** Sitede şimdilik "ilk hafta ücretsiz" yazıyor. Fiyat uydurmadım.
- **Dodo:** alan adından sonra DentVideo markası ve ürünleri açılacak. `DODO_API_KEY` sunucuda tanımlı değil.
- **Coolify API anahtarı** sohbete düz yazıyla yapıştırıldı. Lütfen yenileyin.
- **Test hesaplarını silin (Liman auth):** e2e-dentvideo@bulsulabs.com, e2e-dentvideo-de@bulsulabs.com ve e2e-dentvideo-es@bulsulabs.com, ayrıca bunlara ait `dentvid_clinics` ve `dentvid_items` satırları ile `dentvid` bucket'taki dosyalar.
- **Bulut ClipForge projesindeki boş tablolar:** `clipforge.clinics` ve `clipforge.dental_items` kullanılmıyor. Gece silme yapmadım; isterseniz kaldırılabilir.

**Bilinen sınırlar:**
- Tarayıcıdan kayıt yükleme bu sandbox'tan test edilemedi, çünkü sandbox proxy'si liman.bulsulabs.com isteklerindeki yetki başlığını değiştiriyor. Kayıttan klip çıkarma hattının kendisi yerelde uçtan uca doğrulandı. Gerçek bir tarayıcıdan bir kez denemek yeterli.
- Seslendirme puanı resmî hitap kullanan kliniklerde (siz/Sie) biraz düşük çıkıyor. Bunun bir kısmı puanlayıcının "resmî = soğuk" önyargısı.
- Her videoda artık bir stok görüntü sahnesi (Pexels) var. Üretimde bir İspanyolca test haftasıyla doğrulandı: 5 videonun 5'inde görüntü var. Bir klipte başka bir klinikte tedavi edilen gerçek bir hasta göründü. Bu yüzden görüntüler artık yalnızca nesne çekimleriyle sınırlı: insan, klinik ya da tedavi sahnesi yok, aynı hafta içinde aynı klip tekrar etmiyor. Yine de Pexels'in döndürdüğü her klibi önceden göremiyoruz. Hekim onayı bu yüzden şart.

- Hekimin kendi kaydından çıkan kliplerde logo en üst köşede (24 px). Instagram ve TikTok o bölgeye kendi simgelerini koyuyor. Logoyu biraz aşağı almak, yüze göre konumlanan başlıkla birlikte ayarlanmalı. Gerçek bir hekim videosuyla denenmesi gereken küçük bir iş.

**Sonraki adımlar (önerim):**
1. Alan adını alıp dentvideo.com → /dentvideo yönlendirmesini kurmak.
2. Fiyat ve Dodo ürünlerini açmak.
3. 5–10 gerçek klinikle ücretsiz ilk hafta denemesi yapmak.
4. YouTube trend ajanı.
5. iOS uygulamasının yeniden markalanması.

**Kapanış (11:05 UTC):** 8 saatlik gece çalışması bitti, saatlik kontrol kapatıldı. Her şey birleştirildi ve canlıda, dentvideo.com yayında. Sonraki iş: otomatik haftalık teslim ve e-posta bildirimi, ardından onaylanan videoların otomatik paylaşımı.

**Gündüz eklenenler (2026-11-08):**
- **Otomatik pazartesi teslimi:** Her pazartesi 05:00 UTC'de aktif kliniklerin haftası kendiliğinden hazırlanıyor. (Güncelleme: ücretsiz hafta kaldırıldı — ödeme yapmamış kliniklere hiç video yapılmıyor; aşağıdaki "Ücretli akış" maddesine bakın.)
- **Ücretli akış (ücretsiz hafta yok):** Kayıt → klinik bilgileri → logo ve renklerle canlı önizleme (tarayıcıda, maliyetsiz) → plan seçimi → Dodo ile ödeme → ödeme onaylanınca ilk hafta hemen hazırlanıyor (~15 dk) ve e-posta gidiyor. Ödemeden önce hiçbir yapay zekâ harcaması yok.
- **"Videolarınız hazır" e-postası:** Kliniğin dilinde (7 dil) hello@dentvideo.com adresinden gidiyor. Resend'de alan adı doğrulandı (DKIM/SPF/DMARC).
- **Tek dokunuşla paylaşım:** Onaylanan videoda "Instagram'da veya TikTok'ta paylaş" telefonun paylaşım menüsünü video ekli olarak açıyor ve açıklama panoya kopyalanıyor.
- **Gerçek hasta aramaları:** Konular artık kliniğin ülkesinde gerçekten aratılan sorulardan (Google önerileri) seçiliyor. Test turunda 12 videonun 12'si hazır çıktı.
- **Doğrudan otomatik paylaşım** (Instagram/TikTok/YouTube API'leri) platform onaylarına bağlı. Uygulamalar üretimde hiç paylaşım yapmamış, bu yüzden Meta ve TikTok onay süreçleri gerekiyor.

## Ground rules (do not break)
- Quality over quantity: every change tested; renders checked frame by frame.
- No purchases, no domain registration, no App Store submissions, no emails
  or messages to real users, no changes to the Dodo account (paused by the
  owner until the domain is decided), no destructive database operations.
- Database: additive migrations only (new tables/columns), never drop or
  rewrite existing data.
- Production deploys only after tests pass; check health after each deploy.
- Never invent facts, trends or testimonials on public pages.
- Record every decision and every open question for the owner below.

## Workstreams and status
| # | Item | Status |
|---|------|--------|
| 1 | Product name + .com availability + conflict check, decision recorded | done — **DentVideo** (dentvideo.com) |
| 2 | Data model: clinics, dental content items (additive migration) | done — on Liman (`supabase/liman/0001_dentvid.sql`) |
| 3 | Worker jobs: weekly content run + recording run, results stored | done |
| 4 | Web app: clinic onboarding (profile, brand colour, logo) | done — /dentvideo/app |
| 5 | Web app: content library — preview, findings, approve / reject, download | done |
| 6 | Web app: upload a recording (shoot card shown) | done — /dentvideo/app/record |
| 7 | Brand landing + SEO/GEO pages for dentists (EN, DE, ES, TR) | done — EN + DE/ES/TR/FR landings, 7 guides, hreflang, /dentvideo/llms.txt, sitemap (PR #13) |
| 8 | End-to-end check on production, QA pass, final report for the owner | done — production run: sign-up → clinic → week → 5 ready / 2 rejected (genuine: invented statistic, absolute claim) → stored and served; fixes shipped (brand colour, hooks, topic spread, honest re-run state). Not testable from the sandbox: browser upload of a recording (the sandbox proxy rewrites Authorization for liman.bulsulabs.com) — the recording pipeline itself is verified locally. |
| 9 | Interface in five languages (header, sign-up, app screens, API messages) | done — PR #18 |
| 10 | Agent training with an eval harness (10 rounds) | done — 24/24 ready in the last round; see below |
| 11 | Real sample week on the landing page + VideoObject structured data | done — PR #22 |

## Decisions log
- **Name: DentVideo — dentvideo.com (available 2026-11-08), the owner's
  suggestion over my first pick "DentVid"**: "video" is the same word in
  EN/DE/ES/TR and matches "dental video" searches. No company or product of
  that name found (closest: Video Dental Concepts, intraoral cameras,
  videodental.com — different field). Internal table prefix stays `dentvid_`.
- First pick before that: DentVid — dentvid.com (available). Checked ~80 candidates.
  Rejected "…Clip(s)" names (a "dental clip" is a physical denture/orthodontic
  part — search results would be about hardware), "…Reels"/"…Shorts" names
  (Meta's and YouTube's product names: trademark risk), and every premium-
  sounding .com (all registered). No product named DentVid found on the web.
  Clear meaning in EN/DE/ES/TR ("dental video"), short, no platform names.

- **Backend on Liman** (owner's instruction): tables `dentvid_clinics`,
  `dentvid_items` in Liman's public schema (Liman exposes only public; other
  apps there use prefixes too), private storage bucket `dentvid`, RLS so a
  clinic sees only its own rows. Accounts are Liman auth users. The same two
  tables were first created in the ClipForge cloud project (clipforge.clinics,
  clipforge.dental_items); they are empty and unused — left in place, not
  dropped (no destructive operations overnight).
- **App location**: DentVideo runs inside the existing web app under
  /dentvideo with its own Liman client, so it can be served on dentvideo.com
  later by pointing the domain at the same app (host-based routing).

- **Sign-up**: Liman has public sign-up disabled (it hosts other apps), so
  DentVideo creates accounts server-side with the service role
  (/api/dentvideo/signup) and the browser signs in with the password. The
  global Liman setting was not changed.
- **Pricing**: owner-approved USD prices are on the site. There is no free week any more:
  clinics see a live preview of their branded videos before paying, and the first week is made right after payment.

## Questions for the owner
- Prices for DentVideo (and then the Dodo brand + products once the domain is bought).
- Buy **dentvideo.com** (and ideally dentvideo.de / .es / .com.tr). Before buying,
  a trademark search (USPTO, EUIPO, TÜRKPATENT) was not possible from here.

## Agent training — eval rounds (2026-11-08)

`worker/src/dental/eval.ts` runs a fixed panel (İzmir/tr formal-warm, München/de formal-expert,
Madrid/es informal-calm, Austin/en informal-playful) through the whole agent chain without rendering.
A gpt-4o judge, as a scrolling patient, scores hook and narration 1-5.
Run with `npx tsx src/dental/eval.ts --per 4 --out <dir>`.

| Round | Change | Ready | First pass | Hook | Voice |
|---|---|---|---|---|---|
| base | — | 88% | 19% | 3.43 | 2.79 |
| 2 | narrator agent (gpt-4o) rewrites the voice-over from screen text only; writers told the words reviewers always reject | 69% | 25% | 3.64 | 3.73 |
| 3 | compliance ignores no-op fixes and objections to questions; negated "not permanent" allowed; "before and after meals" is time, not results; writers given the standard aftercare guide | 94% | 63% | 3.67 | 3.67 |
| 4 (tr+de, 10 videos) | "permanent filling/crown" is a dental term; no listicle hooks; warm formal voice; invalid plan retried with its error | tr 100% / de 80%¹ | tr 80% / de 20% | tr 3.4 / de 3.75 | tr 3.0 / de 3.5 |

| 5 | hook editor (gpt-4o writes 4 options per topic, keeps the best) | 94% | 81% | 4.00 | 3.67 |
| 6 | hook-shape variety; spoken-register cues per language | 81% | 56% | 3.92 | 3.46 |
| 7 (24 videos) | rewrites edit the previous draft instead of starting over | 79% | 67% | 3.84 | 3.74 |
| 8 (24) | removed an example hook the model kept cloning into topics; topics built on banned words dropped; reviewers stop stacking hedges; general hygiene is always relevant | 88% | 63% | 4.05 | 3.57 |
| 9 (24) | compliance reviewer on gpt-4o (the small model traded synonyms until attempts ran out) | 96% | 71% | 3.91 | 3.43 |
| 10 (24) | hook editor scores each candidate and keeps the best clean one; no "Topic: label" hooks; topics must match the listed service they name | **100%** | 58% | **4.00** | 3.50 |
| 11 (16) | one stock-footage scene per video (verified on production with a Spanish clinic, guarded to object shots) | 88% | 50% | 3.93 | 3.50 |
| 12 (fr/it/pt, 14) | French, Italian, Portuguese added to the panel | 100% | 64% | 3.93 | 3.43 (it 2.75) |
| 13 (fr/it/pt, 14) | Italian/Portuguese spoken cues (they had fallen back to English); no hooks that blame dentists; no "Did you know?" openers | 93% | 36% | 3.62 | 3.54 (it 3.4) |

Production check after these rounds: a fresh German clinic week on the live worker gave 5/5 ready, QA passing, and the brand colour applied.

Rounds of 16–24 videos swing about ±10 points between runs, so changes were kept only when the reasons behind them were visible in the per-video notes, not just because a number moved.
The voice score is consistently lower for the two formal clinics (tr, de: about 3) than for the informal ones (es, en: about 4).
The judge reads formal address as "less warm". Formal address is the clinic's choice, so this is partly a bias in the judge, not a writing fault.

¹ The one German loss was a plan over the cta length limit, which is fixed by the retry and covered by a test.

What the judge still asks for: more surprise in hooks and warmer Turkish narration.
These are the next levers. The writer brief is fine; the reviewers no longer cost rewrites for nothing.

## No OpenAI (2026-12-01)

**Owner's decision:** no more OpenAI spend. Text was already on Claude; narration and transcription moved off OpenAI too.

| Work | Before | Now |
|---|---|---|
| Text (DentVideo writers and reviewers, ClipForge scoring, translation, plans) | Claude (OpenAI with `LLM_PROVIDER=openai`) | Claude, always. `LLM_PROVIDER=openai` is only the test suite's seam to its mocked client; production has no `OPENAI_API_KEY`, so it is inert there |
| DentVideo narration | OpenAI `tts-1-hd` by default, ElevenLabs opt-in with OpenAI fallback | ElevenLabs only (`docs/TTS.md`); a failure is retried once, then the video fails with a clear error (week: voice-down breaker, retry, owner alert) |
| ClipForge narration | OpenAI voices (alloy, nova, …) | ElevenLabs; the plan's voice label maps to Sarah (female) or Max (male) (`worker/src/steps/tts.ts`) |
| Transcription | local faster-whisper, OpenAI Whisper fallback | local faster-whisper, ElevenLabs Speech-to-Text (Scribe) fallback |
| Health and spend | OpenAI `GET /v1/models` probe; OpenAI TTS price in the estimates | ElevenLabs `GET /v1/user/subscription` (pre-flight and daily: bad key or used-up quota stops weeks before they spend), Anthropic probe kept; spend guard adds the ElevenLabs narration cost per narrated video (`DENTVID_ELEVEN_USD_PER_1K_CHARS`); the web deep health check probes Anthropic and ElevenLabs where their keys are set |
| OpenAI voice listening test (`worker/src/dental/voice-eval.ts`) | OpenAI TTS + gpt-audio judge | removed |

- **Legal:** ElevenLabs replaces OpenAI in the DPA sub-processor table and privacy policy (8 languages, `web/src/content/legal/*`), and in the landing trust line; the ClipForge privacy page lists Anthropic and ElevenLabs. `LEGAL_UPDATED` is 2026-12-01.
- **Before the worker deploy (owner):** ElevenLabs is a new sub-processor, so clinics get the DPA's 30-day email first (and ClipForge users the in-app notice). Set `ELEVENLABS_API_KEY` on clipforge-worker, run `worker/scripts/elevenlabs-add-voices.mjs` once, remove `OPENAI_API_KEY`, `LLM_PROVIDER`, `DENTVID_TTS_PROVIDER` and `DENTVID_TTS_MODEL*`. Without `ELEVENLABS_API_KEY` no week can be narrated: the pre-flight stops it and alerts the owner.
- **ClipForge pricing:** the credit prices in `web/src/lib/revenuecat-products.ts` were sized on ~$0.01 narration per video; ElevenLabs is ~$0.09-0.12. Re-measure once real usage is known.

## Text on Claude (2026-11-28)

**Owner's request:** move every text call (DentVideo and ClipForge) from OpenAI to the Claude API (about $200 a month of credit), Sonnet where quality matters, Haiku where it is enough. OpenAI stays only for what Claude does not do: narration (TTS) and the transcription fallback.

**What runs where now** (`worker/src/lib/text-llm.ts`, `worker/src/lib/claude-chat.ts`):

| Work | Model | Effort |
|---|---|---|
| DentVideo writers: scene planner, copywriter, shoot card | claude-sonnet-5-5 | medium |
| DentVideo reviewers: clinical accuracy, compliance, narrator, strategist, hook editor | claude-sonnet-5-5 | high |
| Eval judge (fixed, never the candidate) | claude-opus-5-5 | medium |
| ClipForge: moment scoring, caption translation, trend snapshots, prompt-to-video plan | claude-haiku-5-5 | medium |
| ClipForge: moment selection (2026-12-01, `steps/select-moments.ts`, own spend guard, docs/CLIP_QUALITY.md) | claude-sonnet-5-5 | medium |
| Narration (TTS), transcription fallback | OpenAI at the time; ElevenLabs since 2026-12-01 (see "No OpenAI") | |

- **How:** one adapter gives the Claude Messages API the chat-completions shape every caller already used, so the spend meters, the voice-down breaker and the tests stay as they were. System turns become the cached system prompt; JSON replies are cut out of any code fence; a refusal, a reply cut off at the token limit or a full context throws a clear error, so the existing retry and repair rounds run instead of parsing half an answer.
- **Roll back without a deploy:** (until 2026-12-01) `LLM_PROVIDER=openai`. Since "No OpenAI" text is Claude with or without a key, and the worker has no OpenAI key. `DENTVID_AGENT_MODEL`, `DENTVID_REVIEW_MODEL`, `DENTVID_JUDGE_MODEL` still override the models with a model of the provider in use: on Claude an OpenAI id left there from before is ignored (the Claude default is used and a warning is logged at start), because mapped by tier it would move the writers to Haiku and drop the reviewers' effort. `DENTVID_AGENT_EFFORT` and `DENTVID_REVIEW_EFFORT` (low, medium, high) change the effort.
- **Health:** the pre-flight before a week and the daily check probe Anthropic (free `GET /v1/models`) as well as OpenAI; a refusal on a real Claude call (out of credit, bad key) is remembered under "Anthropic" and stops the next weeks before they spend, as it already did for OpenAI. That includes a week in which every video failed with Anthropic's "credit balance is too low": the error reaches the week only as text, so its words name the provider. The web deep health check lists Anthropic when the key is set.
- **Auth header (checked 2026-12-02):** `@anthropic-ai/sdk` 1.x (installed: 1.14.0) sends an API key as `Authorization: Bearer <key>` by default (API version `2026-10-21`; the Claude API accepts a key in either header), while the pre-flight, the daily check and the web's deep health check send `x-api-key`. Until then the worker's real calls therefore used a different header than the checks that vouch for the key. `anthropicApi()` now sends the key in `x-api-key` with `Authorization` off (the SDK's documented setting), so the checks prove exactly what the scripts use; `claude-chat.test.ts` pins the headers on the wire (mutation-tested: without the setting the test sees the bearer header and no `x-api-key`).
- **Spend guard:** the per-operation estimates follow the provider (`spend-guard.ts` `COST_DEFAULTS_CLAUDE`): week $1.60, top-up $1.00, change $0.40, recording $0.75, restyle $0.03, about twice what was measured. The global daily cap used when the number of paying clinics is unknown covers about 40 clinics' Mondays on either provider: $20 on OpenAI, $64 on Claude (`DENTVID_DAILY_USD_CAP` still wins).
- **Cut-off replies:** a Claude reply cut off at the token limit gets one more try with the largest budget (20000 tokens) and one step less effort, the way a truncated reply used to get the JSON repair round.
- **Tests are hermetic:** `worker/vitest.setup.ts` drops `ANTHROPIC_API_KEY` and `LLM_PROVIDER` from the shell, so a shell set up for a real eval never turns a test into a paid call.
- **Legal:** Anthropic is listed as a sub-processor in all 8 languages (privacy policy and DPA table), with what it receives: clinic profile details used in scripts, script and post text, and the transcripts of uploaded recordings. OpenAI stays listed for narration and transcription, and as the provider we can switch text back to (by hand, never automatically).
- **Before the worker deploy (owner):** the DPA promises clinics an email at least 30 days before a new sub-processor is added, and the ClipForge privacy page promises an in-app notice before a material change. `ANTHROPIC_API_KEY` is already set on clipforge-worker, so this branch would send text to Anthropic the moment it deploys. Deploy with `LLM_PROVIDER=openai` on clipforge-worker, send the sub-processor notice to clinics (and update the ClipForge privacy page and notice its users), then remove `LLM_PROVIDER` after 30 days, or sooner if no clinic has signed the DPA.

### Eval: tr, de, en, `--per 4`, judge claude-opus-5-5

| Run | Config | Videos | Ready | First pass | Hook | Voice | Voice tr / de / en | $/ready video (metered) |
|---|---|---|---|---|---|---|---|---|
| 1 | first port, prompts unchanged | 12 | 100% | 75% | 3.42 | 3.25 | 3.00 / 3.25 / 3.50 | 0.134 |
| 2 | narrator prompt tuned | 12 | 100% | 42% | 3.75 | 3.58 | 3.50 / 3.75 / 3.50 | 0.146 |
| 3 | + warning-sign rule (**now**) | 12 | 100% | 83% | 3.67 | 3.50 | 3.50 / 3.50 / 3.50 | 0.137 |
| 4 | as 3, efforts low / medium | 12 | 92% | 50% | 3.45 | 3.55 | 3.25 / 3.50 / 4.00 | 0.127 |
| 5 | as 3, second run (**now**) | 12 | 100% | 75% | 3.42 | 3.00 | 2.75 / 3.25 / 3.00 | 0.134 |
| **3 + 5** | **now** | 24 | **100%** | **79%** | **3.54** | **3.25** | 3.13 / 3.38 / 3.25 | **0.136** |

**Next to the OpenAI baseline** (gpt-5.4-mini / gpt-5.4, judged by gpt-4o, "Model choice" below): ready 96%, first pass 88%, hook 3.96, voice 4.09, $0.034 per ready video.

**Under one judge, Claude scores higher than the gpt-5.4 setup.** No OpenAI call was allowed, so gpt-4o could not judge the Claude scripts. Instead claude-opus-5-5 re-judged the 23 ready baseline videos (gpt-5.4-mini / gpt-5.4, eval runs D and D2 of 2026-11-08, which gpt-4o had scored at hook 3.96, voice 4.09): **hook 3.00, voice 2.78** (tr 3.13 / 2.63, de 2.86 / 2.57, en 3.00 / 3.13), for $0.21. Under that same judge the Claude scripts score **3.54 / 3.25**, about 0.5 higher on both. The Opus judge is about 1.0 point stricter on hooks and 1.3 on voice than gpt-4o. One limit: the prompts also changed between 2026-11-08 and these runs, so not all of the gain is the model. Output: `/home/user/wt-shots/claude-api-migration/rejudge-same-judge.json` on the build machine.

**What this says, plainly:**
- **Ready rate held or improved** (100% in 4 of 5 runs). The only lost video was in the low-effort run.
- **First pass is a little lower: 79% against 88%.** The rewrites are real catches by the reviewers at high effort, not format failures: "tell your dentist at the next check-up" about bleeding or growing pain (fixed in the writer prompts by the warning-sign rule, run 3), a § 3 HWG risk-free reading of an implant line, a point said twice. No video failed on JSON or length.
- **Voice is the noisiest number:** the same config scored 3.50 and 3.00 in runs 3 and 5. The judge's notes in the latest runs are about rhythm ("short, even sentences", "slightly list-like"), not grammar, register or translation smell.
- **Lower effort does not pay:** writers low and reviewers medium saved 8% and lost ready rate and first pass (run 4). Effort stays medium / high.
- **Cost:** $0.136 per ready video metered, about 4 times the OpenAI text cost. The meter counts cache reads at the full input price; about half the input tokens were cache reads, which Anthropic bills at $0.10 instead of $2 per million, so the real figure is nearer $0.11 (estimate, check the Anthropic invoice). A clinic's month (about 22 videos) is about $2.40 to $3.00 of text; $200 a month covers normal weeks for roughly 65 to 80 clinics. ClipForge on Haiku costs about the same as before.

**Prompts changed for Claude:**
- Narrator (`narrate.ts`): vary the rhythm and join related points with spoken links instead of a row of equally short statements; do not repeat the on-screen hook word for word. Claude followed "no sentence longer than 12 words" literally and the judge called it choppy.
- Writers and narrator (`week.ts`, `narrate.ts`): a warning sign (bleeding that keeps coming back, pain or swelling that gets worse, something loose) is to be looked at by the viewer's own dentist soon, without waiting for the routine check-up. The accuracy reviewer kept rejecting "mention it at your next check-up" for those.
- Compliance reviewer (`compliance.ts`) and the Türkiye line of the narrator: the narrator used to be told both "in Türkiye, only point to a check-up" and "see a dentist soon", and the compliance reviewer flagged the safety advice as urgency and rewrote it away (eval run 5, a Turkish root-canal video). Now the Türkiye line says: everyday questions at the check-up, a warning sign calmly to their own dentist without waiting, no urgency words; and the reviewer is told that this advice is safety, not booking pressure, in every market.
- No other prompt needed a change: no "think step by step" boilerplate was in them, and the JSON instruction is added by the adapter.

**Turkish check after the warning-sign fix** (run 6, tr only, 4 videos, $0.65 with the judge): first pass 75% (run 5: 50%), and the ready scripts keep the warning-sign advice ("beklemeden", twice) through the compliance reviewer. One of the 4 videos was rejected, not by a reviewer but by the deterministic medication rule (`hard-rules.ts`): every line naming a painkiller ("Ağrı kesici sadece sinyali kısar") is flagged unless it says "as your dentist advises", even when it gives no advice to take one. That rule predates this change; it is a follow-up. Four videos are too few for a rate, so this is a direction, not a measurement. Output: `/home/user/wt-shots/claude-api-migration/eval-run6-tr/` on the build machine.

**ClipForge real check:** one moment-scoring call and one caption translation on Haiku (`/home/user/wt-shots/claude-api-migration/clipforge-real-check.txt` on the build machine): two well-formed moments with hooks, captions, hashtags and keywords in 3.9 s; three phrases into natural Turkish in 0.8 s.

**Spend for this measurement:** $9.46 metered in all, within the owner's $12 cap: 5 eval runs $8.46 including the judge, an earlier judge calibration $0.12, the ClipForge check under a cent, the review's same-judge re-judge and spot checks $0.23, and the Turkish check (run 6) $0.65.

**How to run it:**
```bash
cd worker
ANTHROPIC_API_KEY=… NODE_USE_ENV_PROXY=1 npx tsx src/dental/eval.ts --per 4 --only tr,de,en --max-usd 3 --out eval-<name>
```

### Model comparison (2026-12-01): 8 languages, `--per 4`, judge claude-opus-5-5

Same eval slice (en, de, es, fr, tr, ja, ar, pl; 32 videos per run), baseline prompts, only the writers' model changed (`DENTVID_AGENT_MODEL`); reviewers stay claude-sonnet-5-5 at high effort. $/ready video is metered with cache reads at the full input price (a ceiling). Per clinic per month = 5 videos a week, 21.7 a month.

| Config | Ready | First pass | Hook | Voice | $/ready video | Per clinic / month |
|---|---|---|---|---|---|---|
| (a) writers sonnet-5-5 medium, reviewers sonnet-5-5 high (**current**) | 100% | 81% | 3.50 | 3.22 | 0.137 | $2.97 |
| (b) writers opus-5-5 | 100% | 88% | 3.53 | 3.28 | 0.229 | $4.96 (+$1.99) |
| (c) writers haiku-5-5, reviewers sonnet | 97% | 69% | 3.58 | 3.06 | 0.090 | $1.95 (−$1.02) |
| (d) current config + the 2026-12-01 prompts (4 runs, 127 videos) | 94% (last run 97%) | 69% (75%) | **3.79** | **3.34** | 0.146 | $3.16 (+$0.19) |

**Decision: keep sonnet-5-5 writers and reviewers, with the new prompts.** Opus writers cost about $2 more per clinic per month and moved hook and voice by 0.03-0.06, inside run-to-run noise (only first pass rose). Haiku writers save about $1 per clinic per month but lose voice (3.06) and first pass, and lost a video. The prompt round bought more (+0.29 hook, +0.12 voice) than either model step, for about $0.19 per clinic per month. Total eval spend for this round: about $34 of the owner-approved $40.

## Script guidance (2026-12-10): Sonnet writes, guided

**Owner's goal:** production text stays on claude-sonnet-5-5 (profitability), but every clinic gets scripts at the level of a top patient-education writer in all 8 languages. No paid credit was used for this change: the guidance was written in-session and measured by two blind A/B rounds in session; a paid eval is prepared, not run.

**Diagnosis** (the prompts read as Sonnet reads them; the judge's notes in "Text on Claude"):
- **The narrator was shown almost nothing to do and told twenty things not to do.** Some twenty rules, nearly all "never", plus a per-language cue that is mostly a ban list (Turkish: about 450 words of prohibitions), and one reference narration, none at all for en, fr and ar. A careful model writes the safest thing: one short, complete statement per card. That is the judge's "short, even sentences", "slightly list-like".
- **Three rules pulled against each other:** "Say ONLY what is on screen", "do not read the screen out" and "voice the scenes in the order they appear". The only way to satisfy all three is to paraphrase every card in order, card by card, which is a list read aloud. "Give the one reason (because…)" asked for the opposite, without saying it was allowed.
- **"Do not repeat a word you already said"** pushed away the cohesion speech relies on (picking up the last sentence's noun), so each sentence started from zero.
- **Reviewer fixes made speech stiffer:** the compliance reviewer was told to write every fix as "one short spoken sentence", so a fix to half of a joined sentence split it in two; neither reviewer was told that conversational phrasing is intended.
- **Hooks:** the hook editor had shapes and a scoring scale but no market-specific limits (HWG § 11 fear, Türkiye steering, Gulf "instant results") and only 3-4 native lines per language.
- **The planner brief** is some 25 dense rules with no order of importance, and its reference sat in the uncached part of the prompt.
- **A false positive and a blind spot** in the medication rule (`style.ts clinicalFlags`): any line naming a painkiller was "advice" (the Turkish run-6 rejection), and Japanese never matched at all.

**Decision: guided per language, behind a list in code** (`voice-guide.ts GUIDED_LANGUAGES = ["tr", "pl"]`, pinned by `script-guidance-2026-12-10.test.ts`). The guidance ships for Turkish and Polish only. English, German, Spanish, French, Japanese and Arabic keep the 2026-12-09 prompt text byte for byte: the rendered planner, hook-editor and narrator prompts of those six languages were compared with origin/main and are identical. Measured by two blind A/B rounds in session (no API credit): Sonnet as writer and narrator on the old (origin/main) and new prompts, the eval panel's clinics, 3 topics a language, blind Opus judges scoring hook, voice, accuracy and compliance in random A/B order.

| Language | Round 1 (new-old) | Round 2 (new-old, after the ja/ar fixes) | Voice old → new | Decision |
|---|---|---|---|---|
| tr | 2-1 (3.33 → 3.67) | 3-0 | 3.00 → 4.00 (round 2) | guided |
| pl | 2-1 (3.33 → 3.67) | not rerun | | guided |
| es | 2-1 (3.33 → 3.67) | 1-2 | 4.00 → 3.67 (round 2) | old prompts |
| en | 2-1 | not rerun | 4.00 = 4.00 | old prompts |
| de | 2-1 | not rerun | 3.67 = 3.67 | old prompts |
| fr | 1-2 | not rerun | 3.67 = 3.67 | old prompts |
| ja | 0-3 | 0-3 | 4.00 → 3.33, then 4.00 → 3.67 | old prompts |
| ar | 0-3 | 0-3 | 3.67 → 3.00, then 4.00 → 3.33 | old prompts |

Hooks were the same in both arms (the topic's hook), so the hook craft is not measured by these rounds. Three topics a language is a small sample: a language joins the list only with an A/B or a paid eval that shows it winning.

Why the six stay on the old text: level or worse means the extra prompt is cost and risk without a measured gain. What the A/B showed for ja and ar (round 1) and what was fixed for round 2:
- Japanese: both references opened on a plain-form sentence and Sonnet copied it ("冷たい水がしみて、あれっと思った。"), and the English "a pronoun on the third mention" advice made it repeat 「骨とくっつく」. Rewritten for round 2 (です・ます openers, a ja-specific rhythm line); it still lost 0-3.
- Arabic: the guide said "start with a short verbal sentence that states the idea", so the narration opened on the answer or an order; pronouns pointed at two nouns. Rewritten for round 2; it still lost 0-3, the judge flagging "وليكن الفنجان وعلبته", "السن لم يظهر بعد", and "افحصوه قريباً" read as "check it yourselves".
The ja, ar, en, de, es and fr guides and references written for this were removed with the gate (they are in commit 89a77445 for a later round); the Japanese reference the old prompt shows is the 2026-12-09 one, unchanged.

**What ships for tr and pl** (voice-guide.ts `guided()`):
- The language's voice guide, `RHYTHM` (an arc, varied length, sentences that pick up the last one) and two native references with their on-screen hooks, first in the narrator's system prompt; the guard rails after.
- The narrator's three-way contradiction resolved ("every fact is on screen; you add only the spoken glue"; "you do not have to voice every card, tell them as one thread in their order"); repeating a key noun once is allowed. Kept for tr and pl only: it was not measured apart from the rest, and the old-prompt languages stay byte-identical.
- Planner brief (`week.ts`): a priorities line (accuracy and market rules; one takeaway with what the viewer does or watches for; voice; the details) and the two references in the cached clinic part (`examplesFor`, the same pair for every video of a clinic); a reference on the video's own service is named in the uncached part (`referenceClash`).
- Hook editor (`strategist.ts sharpenHooks`): `HOOK_CRAFT` and the market's rule (`hookCraft(country)`); two more native hooks each for tr and pl.
- `examples.ts`: a second Polish reference (pl-root-canal-after); the Polish brushing reference no longer reads its hook back (KM-215).

**What ships for every language** (fixes, not style):
- Medication rule (KM-216): flagged only when a medicine is named AND the line tells the viewer to take or use it (or recommends it), in 8 languages; Japanese matched without word boundaries.
- `latinLetterInArabic` (KM-217): "حرف سي" or a Latin "C" on an Arabic card or in the voice; in the script check and the narrator's smoothing pass.
- `japanesePlainForm` (KM-218): a plain-form sentence in a Japanese voice-over ("あれっと思った。"), to the smoothing pass; a plain-form scene the next sentence hands to the listener ("…ゆすぐ。よくありますよね。", how the 2026-12-09 reference opens) is ordinary speech and passes; `clinicalFlags`: "歯の表面が出る" (it is the root surface that is bared).
- Rhythm (`rhythm.ts`, KM-214): five or more sentences all of one length (coefficient of variation under 0.06) or the same first word on 3+ distinct sentences, to the existing one smoothing pass, which keeps whichever narration has fewer slips: it can only help and never costs a video. Calibrated not to fire on any reviewed golden reference or published sample (0.07-0.38), so it is harmless for the old-prompt languages. "The first sentence reads the hook back" (KM-215) guards only the references, not the output: two golden Turkish references open on their hook.
- Compliance reviewer (`compliance.ts`, language-neutral): style is not its job; a fix keeps the sentence's length and its links; naming a medicine is not advice. The accuracy reviewer's prompt is unchanged (pinned byte for byte, `accuracy-sources.test.ts`).

**Cost** (Sonnet $2 / $10 per million, cache read 0.1x; the cost model counts cached input at 0.5x): for a guided language the narrator's system prompt grows by about 2,700-2,800 characters (about 850 tokens), the planner's cached brief by about 600 tokens, the hook editor by about 1,400 characters once a week: **+$0.0006 a video at the real cache-read price, +$0.0026 under the cost model's 0.5x (+1.8%)**, worst case under +5% with an extra smoothing pass. `cost-model.ts` AGENT_TOKENS is sized for that dearer case. The six old-prompt languages cost what they did, plus at most the rare smoothing pass.

**Measuring it with a paid eval (owner's credit, not run):** about $1.5 a run for the two guided languages (8 videos), or the full panel to confirm the old-prompt languages are unchanged:
```bash
cd worker
ANTHROPIC_API_KEY=… NODE_USE_ENV_PROXY=1 npx tsx src/dental/eval.ts --per 4 --only tr,pl --max-usd 3 --out eval-script-guidance-trpl-1
ANTHROPIC_API_KEY=… NODE_USE_ENV_PROXY=1 npx tsx src/dental/eval.ts --per 4 --only en,tr,de,es,fr,ja,ar,pl --max-usd 7 --out eval-script-guidance-1
```
Keep a language on the list if, against config (d) of the 2026-12-01 comparison, its voice rises by 0.2 or more in both runs with ready and first pass not lower; take it off if its voice drops by more than 0.25.

## Model choice (2026-11-08, OpenAI)

**Question from the owner:** are the agents and the voice on the best models?

**Answer, measured:**
- **Text:** switched to **gpt-5.4-mini** for the writers and **gpt-5.4** for the reviewers (narrator, hook editor, strategist, accuracy, compliance).
  - Over two runs, ready rate and hook score held.
  - The first-pass rate went from 67% to 88%.
  - The voice score went from 3.48 to 4.09. The biggest gain was Turkish, from 3.0 to 4.0.
  - The cost is about one cent more per video.
- **Voice:** stays on **tts-1-hd** in all four languages tested.
  - gpt-4o-mini-tts, with per-language dentist instructions, transcribed just as accurately.
  - It scored the same or lower in a side-by-side listening test, in every language.
  - It reads 8–12% slower in tr, de and es.
  - It stays available behind a flag.

### Text models: tr, de, en, `--per 4`, judge fixed on gpt-4o

| Writer / reviewer | Runs | Videos | Ready | First pass | Hook | Voice | Voice tr / de / en | $/ready video |
|---|---|---|---|---|---|---|---|---|
| gpt-4o-mini / gpt-4o (before) | 2 | 24 | 96% | 67% | 3.96 | 3.48 | 3.00 / 3.38 / 4.00 | 0.0236 |
| gpt-4.1-mini / gpt-4.1 | 2 | 21¹ | 90% | 48% | 4.16 | 4.05 | 3.86 / 3.80 / 4.43 | 0.0286 |
| gpt-4o-mini / gpt-5.4 | 1 | 12 | 100% | 58% | 4.00 | 4.00 | 4.00 / 4.00 / 4.00 | 0.0337 |
| **gpt-5.4-mini / gpt-5.4 (now)** | 2 | 24 | 96% | **88%** | 3.96 | **4.09** | 4.00 / 4.00 / 4.25 | 0.0340 |

Per run:

| Config | Ready | First pass | Hook | Voice |
|---|---|---|---|---|
| before, run 1 | 100% | 83% | 3.92 | 3.33 |
| before, run 2 | 92% | 50% | 4.00 | 3.64 |
| gpt-4.1-mini/4.1, run 1 | 100% | 60% | 4.20 | 4.00 |
| gpt-4.1-mini/4.1, run 2 | 82% | 36% | 4.11 | 4.11 |
| gpt-5.4-mini/5.4, run 1 | 100% | 83% | 3.92 | 4.08 |
| gpt-5.4-mini/5.4, run 2 | 92% | 92% | 4.00 | 4.09 |

¹ The gpt-4.1 strategist planned fewer topics than asked: German got 2 and then 3 topics instead of 4.

**Why gpt-5.4-mini / gpt-5.4:**
- **The rule was:** change a reviewer only if ready rate, hook and voice all hold or improve over two runs, and change a writer only if the first-pass rate improves. This config is the only one that meets both.
- **The voice gain is real, not noise.** It holds in both runs (+0.75 and +0.45 over the matching baseline run). The per-video notes show why.
  - The gpt-4o narrator wrote Turkish judged "formal and repetitive, lacking warmth", e.g. "Diş taşı temizliği, bu sorunları önlemeye yardımcı olabilir. Diş taşı, diş etlerinizin…".
  - gpt-5.4 opens with the patient's own situation, e.g. "Temizlikten sonra bir şey içerken dişiniz sızladı mı? Bakın, …", and is judged "conversational, like a dentist's natural explanation".
- **The gpt-5.4 reviewer alone gives the voice gain.** The third row shows this, but with the old writer the first-pass rate fell to 58%. The gpt-5.4-mini writer is what lifts first pass.
- **gpt-4.1/4.1 scored a little higher on hook, but failed the ready rule.** It lost ready rate (82% in run 2), had the most rewrites, and its strategist under-planned the week.
- **Not tested:**
  - gpt-5.5. At $5/$30 per million tokens it would cost about twice as much again, and gpt-5.4 already reaches the judge's ceiling of about 4.
  - gpt-5.6 and gpt-6.x. No public price was found for them.
  - Reasoning effort. The reasoning models run at the lowest effort; higher effort was not measured.

**Risk seen:** 1 of 24 videos with the new writer was lost to a scene plan whose text ran over a length limit, even after the retry. The old configuration also lost one video (tr), to a reviewer rejection. The retry hint already names the limit. If this repeats in production, the next step is to have the planner shorten the text instead.

**Cost:** text costs **$0.034 per ready video, up from $0.024** (+$0.010, +44%), with metered tokens and the judge excluded. That is about $0.05 more per clinic per 5-video week, which is negligible against the $49 Starter plan.
- Prices per million tokens (input / output): gpt-4o-mini 0.15/0.60, gpt-4o 2.50/10, gpt-4.1-mini 0.40/1.60, gpt-4.1 2/8, gpt-5.4-mini 0.75/4.50, gpt-5.4 2.50/15.
- The gpt-5.4 prices come from price aggregators, because platform.openai.com is outside this session's allowlist. Check them against the OpenAI invoice.
- To roll back without a deploy: `DENTVID_AGENT_MODEL=gpt-4o-mini DENTVID_REVIEW_MODEL=gpt-4o` (with `LLM_PROVIDER=openai` since text moved to Claude).

### Voice: tts-1-hd vs gpt-4o-mini-tts
**Setup:**
- Same scripts, voice "nova".
- gpt-4o-mini-tts gets the per-language brief in `worker/src/dental/voice.ts`: a warm, calm dentist, one patient, natural pace, correct dental terms, Castilian for es.
- Run 2 used 3 new-model narrations each for tr/de/en and 2 for es.
- Run 1 used 2 old-model narrations per language.

**What was measured:**
- **Length:** spoken length against the plan.
- **Words per second.**
- **Loudness and silence:** EBU R128 loudness and total silence (pauses over 0.6 s), from ffmpeg.
- **WER:** gpt-4o-transcribe's transcript compared with the script.
- **Side-by-side score:** gpt-audio scored both clips together for natural, accuracy and warmth, 1–10 each (sum 3–30), in both orders.

| Lang | Model | Length vs plan | Words/s | LUFS | WER | Side-by-side (3–30) |
|---|---|---|---|---|---|---|
| tr | tts-1-hd | 1.32 | 2.04 | −27.1 | 0.01 | **25.0** |
| tr | gpt-4o-mini-tts | 1.43 | 1.87 | −19.6 | 0.01 | 23.0 |
| de | tts-1-hd | 1.16 | 2.62 | −26.1 | 0.03 | 24.5 |
| de | gpt-4o-mini-tts | 1.23 | 2.46 | −19.5 | 0.02 | 24.5 |
| es | tts-1-hd | 1.21 | 2.94 | −25.3 | 0.02 | **25.3** |
| es | gpt-4o-mini-tts | 1.35 | 2.61 | −19.6 | 0.03 | 22.5 |
| en | tts-1-hd | 1.30 | 2.93 | −25.8 | 0.01 | **24.8** |
| en | gpt-4o-mini-tts | 1.31 | 2.91 | −20.2 | 0.01 | 24.5 |

Run 1 had single-clip scores on a 1–5 scale. tts-1-hd scored the same or higher on naturalness in every language (5.0 against 4.0–5.0).

In run 1 the judge flagged two mispronunciations, both from gpt-4o-mini-tts: "meigen" in German and "clínica" in Spanish. tts-1-hd had none.

**Decision:** tts-1-hd stays the default in all four languages. The rule was "switch where gpt-4o-mini-tts wins with WER no worse". It won nowhere: two ties and two losses, with WER equal.
- gpt-4o-mini-tts also speaks 8–12% slower in tr/de/es. That stretches the video, because the plan is fitted to the voice.
- To try it per language: `DENTVID_TTS_MODEL_<LANG>=gpt-4o-mini-tts`. The instructions are applied, and on any error the narration falls back to tts-1-hd.

**Limits of this test:**
- **gpt-audio is a weak judge.**
  - Asked "which do you prefer", it picked whichever clip came second in 15 of 16 pairs (the other gave no answer), so that method was dropped for scoring both clips side by side.
  - It refused or gave no scores in about 30% of the single-clip scorings (11 of 38).
  - Its scores bunch at 8–9 out of 10.
  - Read these as "no evidence that gpt-4o-mini-tts is better", not as "tts-1-hd is clearly better".
- **No human listened.** Samples are in the scratchpad, and an owner's listen to tr and de is the cheapest next check.

**Separate finding:** both voices come out quiet. tts-1-hd measures about −26 LUFS and gpt-4o-mini-tts about −20, while Instagram and TikTok play around −14. The render applies no loudness normalisation; music is mixed at 0.12. A `loudnorm` pass on the voice-over would help whichever model is used.

### How to re-run
```
cd worker
DENTVID_AGENT_MODEL=<writer> DENTVID_REVIEW_MODEL=<reviewer> NODE_USE_ENV_PROXY=1 \
  npx tsx src/dental/eval.ts --per 4 --only tr,de,en --out eval-<name>   # judge stays fixed per provider (gpt-4o on OpenAI, claude-opus-5-5 on Claude)
npx tsx src/dental/voice-eval.ts --from eval-<name>/eval.json --out voice --per-lang 3
```
- **Text eval:** `eval.json` records `costs` (tokens per model, $ per video and per ready video, judge excluded) and each ready video's narration and planned length.
- **Model settings:** `worker/src/lib/model-params.ts` handles what each model accepts. Claude models take no temperature, only an effort (low, medium, high). The gpt-5/6 reasoning models reject any temperature except 1 and take `reasoning_effort` instead. gpt-5.4 accepts a temperature when its reasoning effort is "none".
- **Models the key can use (2026-11-08):** gpt-4o, gpt-4o-mini, gpt-4.1, gpt-4.1-mini, gpt-5, gpt-5-mini, gpt-5-nano, gpt-5.1, gpt-5.2, gpt-5.4, gpt-5.4-mini, gpt-5.4-nano, gpt-5.5, gpt-5.6-*, gpt-6-*, gpt-6.1-*, o3, tts-1, tts-1-hd, gpt-4o-mini-tts, gpt-audio, gpt-4o-transcribe, whisper-1.

### Would Anthropic Claude or ElevenLabs be better?
- **Claude (writer, narrator, reviewer):**
  - The voice score was the weakest number, and it moved most when the narrator model changed. A model that writes more natural non-English prose is the most likely next gain, and Claude models are strong there.
  - This is untested.
  - It needs an `ANTHROPIC_API_KEY` and a small adapter in `agentJson` (JSON via a tool call).
  - The judge must stay on gpt-4o, so the comparison stays fair.
  - Not integrated: no key.
- **ElevenLabs (voice):**
  - Since gpt-4o-mini-tts did not beat tts-1-hd, the next voice candidate is ElevenLabs `eleven_multilingual_v2`. It is generally rated more natural than OpenAI voices for non-English speech, at roughly 3–10× tts-1-hd's price per minute.
  - The worker already has the code path (`steps/tts.ts`, used for cloned voices).
  - It needs `ELEVENLABS_API_KEY` and one stock voice id per language. `voice-eval.ts` can then compare it in the same test, ideally with a human listening as well.
  - Not enabled: no key.
