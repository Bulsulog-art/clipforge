# DentVideo: Meta reklam testi yayın kılavuzu (ABD, 2026-12-08)

Bu kılavuz, sahibin Mac'indeki Claude in Chrome oturumunun Meta Ads Manager'da kampanyayı tık tık kurması
için yazıldı. Her ayarın yanında tek satırlık gerekçesi var. Ekran etiketleri Ads Manager'daki gibi İngilizce
bırakıldı. Kısa yapıştırma metni: `docs/META_LAUNCH_CHROME_PROMPT.md`.

**Onaylı harcama (sahip, 2026-12-08):** ABD, günde 15 USD, 7 gün, toplam **en fazla 105 USD**. Bu rakamı
hiçbir adım aşamaz. Bu kılavuz `docs/KOMUTA.md` §3'teki eski planın (20 USD/gün, 14 gün, 2 reklam seti)
yerine geçer.

**Hesaplar (kayıt: `docs/KOMUTA.md`, 2026-12-02):** Business "DentVideo", reklam hesabı `1820475019223598`
(USD, New York saati), Facebook sayfası `1569678299552883`, veri kümesi (pixel) `2476142652913902`.

---

## 0. Bu oturumda ölçülenler (2026-12-08, bulut tarafı)

| Kontrol | Sonuç | Nasıl ölçüldü |
|---|---|---|
| `NEXT_PUBLIC_META_PIXEL_ID` Coolify'da var mı | **VAR.** 16 hane, yalnız rakam, build değişkeni, KOMUTA'daki kimlikle aynı | Coolify API `/applications/…/envs`, yalnız ad ve biçim okundu |
| Pixel canlı derlemeye girmiş mi | **EVET.** Canlı CSP'de `connect.facebook.net` ve `www.facebook.com` var (yalnız kimlik derlemede varsa eklenir) | `curl -sI https://dentvideo.com/` |
| `META_CAPI_TOKEN` (Conversions API) | **YOK.** Kod hazır (`meta-capi.ts`), anahtar tanımlı değil: sunucu olayı gitmiyor | Aynı env listesinde bu ad yok |
| `META_TEST_EVENT_CODE` | YOK (yalnız test sırasında gerekir) | Aynı liste |
| Açılış sayfası | 200 | `https://dentvideo.com/?fbclid=…&utm_source=meta` |
| Üç İngilizce örnek video | 200, `video/mp4`, depo ile aynı boyut | `https://dentvideo.com/dentvideo/samples/en/*.mp4` |
| UTM değerleri sitenin süzgecinden geçiyor mu | **EVET**, hepsi | `attribution.ts` ve `events.ts` kurallarıyla denendi |
| Web uygulaması | `running:healthy`, bekleyen deploy yok | Coolify API |

**CAPI yokken ne eksik:** Meta, ödeme (Purchase) olayını hiç görmez, kayıt (CompleteRegistration) olayının
yalnız tarayıcı kopyasını görür. Bu test açılış sayfası görüntülemesine göre optimize edildiği için yayına
engel değil. Kayıt ve ödeme kendi panelimizden (`/admin/funnel`, UTM ile) ölçülür. Kampanya asla
CompleteRegistration, Purchase ya da Lead için optimize edilmez.

**Bilinen ölçüm sınırı (2026-12-08'de değişti):** Onay çubuğu artık yalnız AB/AEA, Birleşik Krallık, İsviçre,
Türkiye ve Karadağ'dan gelenlere ve ülkesi belirlenemeyenlere çıkar. ABD'den gelen ziyaretçide çubuk çıkmaz, pixel
hemen yüklenir (`docs/ADS_TRACKING.md` §9). Yine de Meta'nın "Landing page views" sayısı gerçeğin biraz altında
kalabilir: Global Privacy Control ya da Do Not Track açık tarayıcılarda, reklam engelleyicilerde ve gizlilik
sayfasından ölçümü kapatanlarda pixel hiç yüklenmez. Gerçek sayı bizim `landing_view` olayımızdır (çerezsiz,
onay gerektirmez). Karar kuralları (§4) buna göre yazıldı. Çubuksuz ziyaretlerde sunucudan Meta'ya hiçbir şey
gitmez: Purchase ve kaydın sunucu kopyası yalnız çubukta "Accept" diyenler için vardır.

---

## 1. Yayın öncesi kapılar

Her kapı için: doğrulama adımı, geçme koşulu, kalırsa ne yapılacağı. **K1–K7 geçmeden "Publish" yok.**

### K1. Ödeme yöntemi `[ZORUNLU]`
- **Doğrula:** Ads Manager → **Billing & payments** → **Payment settings**. "Payment methods" altında geçerli
  bir kart olmalı, "Outstanding balance" 0 olmalı, hesap durumu "Active" olmalı.
- **Kalırsa:** DUR. Kartı yalnız sahip, elle ekler. Kart bilgisi sohbete yazılmaz.
- **Vergi:** Aynı sayfada vergi (VAT/Tax) satırı görünüyorsa oranı not et. Vergi harcamaya eklenecekse
  bütçe `105 / (1 + oran)` olarak girilir (örnek: %21 ise 86 USD). Gerekçe: 105 USD üst sınır, vergi dahil.

### K2. Hesap harcama sınırı 105 USD `[ZORUNLU]`
- **Doğrula ve kur:** **Payment settings** → **Account spending limit** → üç nokta → **Set limit** → `105`.
  "Amount spent" 0'dan büyükse önce **Reset**, sonra sınır 105.
- **Geçme koşulu:** Ekranda "Account spending limit: $105.00", harcanan $0.00.
- **Kalırsa:** Seçenek yoksa (ön ödemeli hesap) DUR ve sahibine sor.
- Gerekçe: kampanya bütçesi yanlış girilse bile hesap 105 USD'de durur. Bu ikinci kilittir.

### K3. Alan adı doğrulaması
- **Doğrula:** Business settings → **Brand safety and suitability** → **Domains** → `dentvideo.com` → "Verified".
- **Kalırsa:** Engel değil (Traffic kampanyası için şart değil). Rapora yaz, devam et.

### K4. Pixel gerçekten PageView gönderiyor mu `[ZORUNLU]`
Sahibin tarayıcısı büyük olasılıkla "iç tarayıcı" işaretli (`dv-internal`), o durumda pixel hiç yüklenmez.
1. Yeni sekme: `https://dentvideo.com/?fbclid=PREFLIGHTTEST20261208&utm_source=internal&utm_medium=paid_social&utm_campaign=internal-meta-preflight`
   (`utm_medium=paid_social` şart: çubuksuz ülkelerde pixel yalnız `fbclid` **ve** `utm_medium=paid_social`
   birlikteyse yüklenir. Reklamların hepsinde bu etiket vardır, §"URL parameters".)
2. Konsolda `localStorage.getItem("dv-internal")` değerini oku ve not et. `"1"` ise
   `localStorage.removeItem("dv-internal")`. `localStorage.getItem("dv-meta-consent")` doluysa onu da sil. Sayfayı yenile.
   `localStorage.getItem("dv-meta-optout")` doluysa onu da sil ve yenile. Tarayıcıda Global Privacy Control ya da
   Do Not Track açıksa pixel hiç yüklenmez: bu kontrol için kapalı olmalı.
3. Ülkeye göre iki yol var:
   - **ABD (ya da ABD çıkışlı VPN) ve diğer çubuksuz ülkeler:** onay çubuğu **çıkmaz**, pixel birkaç saniye
     içinde kendisi yüklenir. 4. adımdaki üç kontrole geç ("Accept" yok). Çubuksuz yolu sınamak için ABD'den
     ya da ABD çıkışlı bir VPN'den bak.
   - **AB/AEA, Birleşik Krallık, İsviçre, Türkiye, Karadağ ya da ülke belirlenemedi:** onay çubuğu çıkmalı
     (Karadağ'dan bakıldığında beklenen budur). Burada "Decline"e basma: ölçümü o tarayıcıda kalıcı kapatır
     (`dv-meta-optout`). "Accept"ten
     önce `typeof window.fbq` → `"undefined"` olmalı. Sonra **Accept**'e bas.
4. Kontrol: `typeof window.fbq` → `"function"`, `document.cookie.includes("_fbp")` → `true`,
   sayfada `connect.facebook.net/en_US/fbevents.js` betiği var.
5. Events Manager → **Data sources** → veri kümesi → **Overview**: PageView son 30 dakika içinde alınmış
   görünmeli (gecikebilir, kuruluma devam et, "Publish"ten önce tekrar bak). Veri kümesi kimliği yukarıdaki
   kimlikle aynı olmalı.
6. **Geri al:** 2. adımda `"1"` okunduysa `localStorage.setItem("dv-internal","1")`. Ardından
   `localStorage.removeItem("dv-meta-consent"); localStorage.removeItem("dv-meta-click"); localStorage.removeItem("dv-meta-li")`.
- **Kalırsa:** Performance goal "Maximize number of **link clicks**" olur (§2.2), ölçüm yalnız UTM ile yapılır,
  rapora yazılır. Yine körlemesine yayın değildir: tıklama Meta'dan, ziyaret ve kayıt `/admin/funnel`'dan okunur.

### K5. UTM'ler siteye doğru ulaşıyor mu `[ZORUNLU]`
- **Doğrula** (K4'teki geri alma bittikten sonra, yeni sekme):
  `https://dentvideo.com/?utm_source=meta&utm_medium=paid_social&utm_campaign=us-meta-dentists-01&utm_content=a-sample-whitening`
  → konsolda `sessionStorage.getItem("dv-attr")` dört etiketi de göstermeli.
- **Kalırsa:** DUR, etiketleri düzeltmeden yayınlama.
- Tarayıcı iç işaretliyse bu ziyaret panelde sayılmaz, istenen de budur.

### K6. Veri kümesi ayarları ve sağlık kategorisi
- **Doğrula:** Events Manager → veri kümesi → **Settings**: "Automatic advanced matching" **Off**, "Track events
  automatically without code" **Off** (`docs/ADS_TRACKING.md` §9). Aynı sayfada **Manage data source categories**
  → kategori ve "Data restrictions" notunu oku.
- **Kalırsa:** İki ayar açıksa kapat. Kategori "Health and wellness" ise engel değil (PageView etkilenmez),
  rapora yaz. İtiraz kararını sahip verir.

### K7. Special Ad Category ve reklam politikası `[ZORUNLU]`
- **Special Ad Categories:** hiçbiri işaretlenmez ("No categories declared"). Gerekçe: sağlık özel kategori
  değildir, ürün diş hekimlerine satılan bir yazılımdır.
- **Metinde ve görselde yasak** (Meta "Personal attributes" ve "Health and wellness" kuralları):
  - "you/your" ile birlikte bir sağlık durumu ("your bad breath", "struggling with gum disease?").
  - Önce-sonra görseli, vücut ya da diş yakın çekimiyle kusur gösterme, olumsuz beden algısı.
  - Sonuç vaadi, "painless", "guaranteed", tedavi iddiası.
  - Hastaya seslenen reklam metni. Metin her zaman "Dentists:" ile başlar ve bir yazılımı anlatır.
- **Dürüstlük kuralları (CLAUDE.md):** uydurma müşteri, yorum, puan, istatistik yok. "best", "#1" yok.
  İndirim, kupon, ücretsiz video, garanti, iade vaadi yok. Reklam metninde "free" kelimesi hiç geçmez.
- Videolar hasta bilgilendirme örneğidir. Ekrandaki cümleler hastaya seslenir ama sağlık durumu atfetmez,
  insan, önce-sonra ya da vaat içermez (üçü de kare kare kontrol edildi).

### K8. Kayıt ve ödeme olayları (yumuşak kapı, bu gece şart değil)
- **Kayıt:** `docs/ADS_TRACKING.md` §9 "Verify end to end" 1–3. İç olmayan, sahibin kontrol ettiği bir adres
  gerekir ve test hesabı sonra silinir. 48 saat içinde yapılması yeterli.
- **Ödeme:** `META_CAPI_TOKEN` olmadığı için Meta'ya gitmez. Açmak için sahip Events Manager → veri kümesi →
  Settings → Conversions API → "Generate access token" ile anahtarı üretir ve Coolify'a (web, runtime, secret)
  kendisi girer. Anahtar sohbete yazılmaz. Ücretli test ayrıca sahibin onayını ister.

### K9. Aggregated Event Measurement
- 2025 ortasından beri olay önceliklendirme (8 olay) ayarı kaldırıldı, yapılacak bir şey yok. Events Manager'da
  böyle bir sekme görünürse dokunma.

---

## 2. Kampanya yapısı

Bir kampanya, bir reklam seti, üç reklam. Gerekçe: 105 USD ikiye bölünürse hiçbir set öğrenemez.

### 2.1 Campaign

| Ayar | Değer | Gerekçe |
|---|---|---|
| Buying type | **Auction** | Küçük bütçede tek seçenek |
| Campaign objective | **Traffic** | Haftada 50 dönüşüm çıkmaz. Sales ya da Leads hedefi öğrenemez, Lead olayı da optimize edilmez (ADS_TRACKING §9) |
| Kurulum türü | **Manual** (Advantage+ / "recommended settings" hazır kurulumu değil) | Yerleşim ve metin kontrolü bizde kalır |
| Campaign name | `us-meta-dentists-01` | UTM kuralına uyar, `utm_campaign` ile aynı |
| Special Ad Categories | hiçbiri | K7 |
| A/B test | **Off** | Bütçe yetmez |
| Campaign budget (Advantage+ campaign budget) | **On** | Sınır kampanya düzeyinde durur, sonradan eklenen set harcamayı artıramaz |
| Budget | **Lifetime budget: $105.00** (vergi varsa K1'deki rakam) | Günlük bütçede Meta bir günde %75 fazla harcayabilir. Ömür bütçesi toplamı kesin sınırlar. Ortalama 15 USD/gün, günler 10–22 USD arası oynayabilir |
| Campaign bid strategy | **Highest volume** | Veri yokken teklif sınırı gösterimi boğar |
| Campaign spending limit (varsa) | `$105.00` | Üçüncü kilit |

### 2.2 Ad set

| Ayar | Değer | Gerekçe |
|---|---|---|
| Ad set name | `us-25plus-en-feeds-reels-stories` | Ne olduğu adından okunur |
| Conversion location | **Website** | |
| Performance goal | **Maximize number of landing page views** (K4 kalırsa: **Maximize number of link clicks**) | Sayfayı gerçekten açanı arar, yanlışlıkla tıklayanı eler |
| Cost per result goal | boş | |
| Dynamic creative | **Off** | Üç reklam ayrı ayrı okunmalı |
| Start date | Yayın anı (varsayılan "şimdi") | İnceleme saatler sürer, beklemenin yararı yok |
| End date | **Başlangıç + tam 7 gün**, aynı saat ve dakika | Onaylı süre |
| Saat dilimi | Reklam hesabının saati (New York, ET). Örnek: Podgorica 21:00 = ET 15:00 → 8 Aralık 2026 15:00 başlar, **15 Aralık 2026 15:00** biter | Ekranda başka saat dilimi yazıyorsa DUR ve bildir |
| Ad scheduling | kapalı (her saat) | Saat ayırmaya veri yetmez |
| Audience | **Advantage+ audience: On** | Bu hedefte ayrıntılı hedefleme zaten yalnız öneridir. Asıl eleme metnin ilk kelimesiyle ("Dentists:") yapılır |
| Locations | **United States** ("People living in or recently in") | Onaylı pazar |
| Minimum age (audience control) | **25** | Diş hekimi en erken 26 yaşında mezun olur. Videoda beyazlatma geçtiği için 18+ şartı da karşılanır |
| Languages | **English (All)** | Metin ve site İngilizce |
| Age (suggestion) | 25–65+ | Muayenehane sahipleri geniş yaş aralığında |
| Gender | All | |
| Detailed targeting (suggestion) | Arama kutusunda sırayla ara, **listede çıkanı ekle, çıkmayanı atla**: `Dentist` (Job title), `Orthodontist` (Job title), `Dental office manager` ya da `Practice manager` (Job title), `Dentistry` (Interest), `American Dental Association` (Interest), `Dentaltown` (Interest) | Meta'ya başlangıç yönü verir. Genel "small business" ilgi alanı eklenmez, sinyali sulandırır |
| Custom audiences / exclusions | yok | Hesap yeni, liste yok. Ayrıntılı hedeflemede dışlama 2025'te kaldırıldı |
| Placements | **Manual placements.** Yalnız: Facebook Feed, Instagram Feed, Facebook Reels, Instagram Reels, Facebook Stories, Instagram Stories | Videolar 9:16. Audience Network, Messenger, sağ sütun, in-stream, arama ve Threads kapalı: tıklama hedefli kampanyalarda değersiz tıklama buralardan gelir |
| Platforms | Facebook, Instagram | |
| Devices | All | |
| Attribution setting | Bu hedefte çıkmaz. Çıkarsa varsayılanı bırak | Dönüşüme optimize etmiyoruz |
| Frequency | Traffic'te sınır konamaz. Günlük izlenir (§4) | |
| Beneficiary / payer | ABD hedefinde çıkmaz. Çıkarsa DUR | |

### 2.3 Bağlantı ve URL parametreleri (üç reklamda aynı kural)

- **Website URL:** `https://dentvideo.com/`
- **Display link:** `dentvideo.com`
- **URL parameters** alanı (reklam başına yalnız `utm_content` değişir):

```
utm_source=meta&utm_medium=paid_social&utm_campaign=us-meta-dentists-01&utm_content=a-sample-whitening&utm_term={{placement}}
utm_source=meta&utm_medium=paid_social&utm_campaign=us-meta-dentists-01&utm_content=b-time-brushing&utm_term={{placement}}
utm_source=meta&utm_medium=paid_social&utm_campaign=us-meta-dentists-01&utm_content=c-checked-aligners&utm_term={{placement}}
```

- `utm_content` sabit yazılır (`{{ad.id}}` değil): makro dolmazsa süslü parantez süzgeçten geçmez ve etiket
  düşer. Sabit ad panelde de okunur. `{{placement}}` yalnız `utm_term`'dedir, dolmazsa yalnız o düşer.
- **Başka parametre gerekmez.** `fbclid`'i Meta kendisi ekler. 2026-12-09'dan beri Meta'nın dinamik
  parametreleri (`campaign_id`, `adset_id`, `ad_id`, `placement`, `site_source_name`) ve Instagram'ın eklediği
  `igshid` pixeli kapatmaz; sitenin tanımadığı bir anahtar ise pixel yüklenmeden önce adresten çıkarılır, Meta'ya
  gitmez (`meta-ads.ts metaQueryVerdict`). Yine de ölçüm yalnız `utm_*` ile yapılır, fazlasını ekleme.
- **Ana sayfadaki video reklamla eşleşir.** `utm_content` içindeki son kelime (`whitening`, `brushing`,
  `aligners`) İngilizce ana sayfanın üstündeki videoyu seçer (`web/src/lib/dentvid/hero-ad-sample.ts`). Yeni bir
  reklamın etiketi bu üç kelimeden biriyle bitmeli; bitmezse sayfa varsayılan videoyla açılır.

---

## 3. Reklamlar (3 adet)

Ortak ayarlar: Format **Single image or video**. Facebook Page: DentVideo. Instagram account: bağlı DentVideo
hesabı varsa o, yoksa "Use Facebook Page". Call to action: **Learn more**. Multi-advertiser ads: **Off**.
**Advantage+ creative** altındaki her şey **Off** (metin üretimi ve çeşitlemesi, çeviri, müzik, görsel
düzeltme, kırpma, site links, yorum gösterme, CTA iyileştirme ve listede ne varsa), "Advanced preview" →
"Advantage+ creative" sekmesi de kontrol edilir. Gerekçe: Meta'nın yeniden yazdığı metin dürüstlük
kurallarımızdan geçmemiş olur, videoda da kendi seslendirmesi var. Tracking → **Website events**: DentVideo
veri kümesi işaretli.

**Video dosyaları** (1080×1920, H.264, 30 fps, AAC, sesli, altyazı gömülü). Chrome'da adresi aç, indir, Ads
Manager'a yükle:

| Reklam | Dosya | Süre |
|---|---|---|
| A | `https://dentvideo.com/dentvideo/samples/en/whitening-myths-debunked.mp4` | 25 sn |
| B | `https://dentvideo.com/dentvideo/samples/en/proper-brushing-technique.mp4` | 27 sn |
| C | `https://dentvideo.com/dentvideo/samples/en/caring-for-clear-aligners.mp4` | 22 sn |

Depodaki karşılıkları: `web/public/dentvideo/samples/en/`. Üçü de DentVideo'nun demo klinik ("Demo Dental
Studio") için ürettiği gerçek çıktılardır, metinler bunu söyler. Kapak görseli (thumbnail): videonun ilk
cümlesinin göründüğü kare.

Aşağıdaki metinler **harfi harfine** yapıştırılır. Değiştirmek ya da yeni metin eklemek sahibin onayını ister.

### Reklam A: `a-sample-whitening`

**Primary text**
```
Dentists: this is a sample of what DentVideo makes. Short patient-education videos, narrated and captioned, with your practice's logo and colors.

Five arrive every Monday. Every script is software-checked for clinical accuracy and health-advertising rules before you see it. You approve each one and post from your own accounts.

This one was made for a demo practice, and the narration is a synthetic voice. From $49 a month plus applicable tax. Cancel anytime.
```
**Headline:** `Five patient videos, every Monday`
**Description:** `For dental practices`

### Reklam B: `b-time-brushing`

**Primary text**
```
Dentists: a weekly video is a lot to ask of a busy front desk. Someone has to write it, record it, edit it and caption it.

DentVideo sends your practice five finished patient-education videos every Monday, in your logo and colors. Watch them, approve the ones you want, and post from your own accounts. Nothing goes out without your approval.

The video here is a sample made for a demo practice. From $49 a month plus applicable tax. Cancel anytime.
```
**Headline:** `Your week of videos, ready Monday`
**Description:** `You approve. You post.`

### Reklam C: `c-checked-aligners`

**Primary text**
```
Dentists: before a DentVideo script reaches you, software checks it twice. Once against health-advertising rules, such as promised results and superlatives, and once for clinical accuracy.

It is a careful filter, not legal advice, and you still approve every video. Five arrive each Monday with your practice's logo and colors.

The video here is a sample made for a demo practice. From $49 a month plus applicable tax. Cancel anytime.
```
**Headline:** `Patient education, checked first`
**Description:** `You approve every video`

### Metinlerin kural kontrolü

| Kural | A | B | C |
|---|---|---|---|
| Her iddia sitede ve `pricing.ts`'de var (Pazartesi 5 video, logo ve renk, iki kontrol, onay, kendi hesabından paylaşım, 49 USD + vergi, aylık iptal) | evet | evet | evet |
| Uydurma müşteri, yorum, rakam, "best", indirim, "free", garanti | yok | yok | yok |
| "you" + sağlık durumu, önce-sonra, sonuç vaadi | yok | yok | yok |
| B2B olduğu ilk kelimeden belli | evet | evet | evet |
| Örnek olduğu ve sentetik ses açık | evet | örnek evet | örnek evet |

### Eksik olan ve sonraki tur için tarif (bu gece üretilmez, ücretli kredi harcanmaz)

Depoda diş hekimine doğrudan seslenen bir reklam videosu **yok**. Örneklerin ilk saniyeleri hastaya konuşur,
B2B çerçeveyi metin kurar. KOMUTA'da geçen, 2 Aralık'ta 10 tur incelenmiş 4 reklam dosyası depoda da bu
oturumda da yok. Sahibin Mac'inde duruyorsa bir sonraki turda onlar kullanılır. Yoksa şu sürüm hazırlanır:
aynı üç videonun başına 2 saniyelik sessiz kart ("Dentists: one of five videos your practice could post this
week." ve altında "Sample made by DentVideo for a demo practice"), marka renginde, `ffmpeg` ile eklenir
(yeni seslendirme yok, maliyet 0). Yeni dosya `video-quality-reviewer` ve `compliance-reviewer`'dan geçmeden
kullanılmaz.

---

## 4. İzleme ve karar kuralları

**Her gün bir kez** (10:00 ET, Podgorica 16:00). İki kaynak yan yana okunur:

- **Ads Manager** (kampanya ve reklam düzeyi): Amount spent, Impressions, Reach, Frequency, CPM, Link clicks,
  CTR (link click-through rate), CPC (cost per link click), Landing page views, reklam durumu.
- **`https://dentvideo.com/admin/funnel`**, kampanya `us-meta-dentists-01`: `landing_view`,
  `meta_consent_shown` ve `meta_consent_answered` (ABD'de çubuk çıkmaz, sıfıra yakın beklenir), `try_clicked`, `preview_started`,
  `signup_completed`, `code_verified`, `clinic_saved`, `checkout_opened`, `payment_succeeded`.

**Beklenti (dürüst):** Aralık ABD'de yılın en pahalı haftalarından. 105 USD kabaca 3.000–7.000 gösterim ve
30–80 bağlantı tıklaması getirir. Bu test müşteri edinme maliyetini kanıtlamaz. Hangi mesajın tıklandığını
ve gelenin sayfada ne yaptığını gösterir.

| Ne zaman | Koşul | Yapılacak |
|---|---|---|
| Her an | Toplam harcama 105 USD'yi geçti ya da bir günde 30 USD'yi geçti | Kampanyayı **Off** yap, sahibine bildir |
| Her an | `https://dentvideo.com/` 200 dönmüyor | Kampanyayı **Off** yap, bildir. Site düzelince sahibin onayıyla aç |
| Her an | Reklam reddedildi, hesap kısıtlandı, ödeme başarısız | DUR, sahibine sor. Kendi başına itiraz ya da metin değişikliği yok |
| 1. gün (24 saat) | Gösterim 0 | Durumu oku ("In review", "Rejected", ödeme). Yaratıcı kararı verilmez |
| 3. gün (11 Aralık) | En az 1.000 gösterimi olan reklamda bağlantı CTR'ı **%0,5'in altında** | O reklamı **Off** yap. En az bir reklam açık kalır: üçü de alttaysa en iyisi kalır ve sahibine sorulur |
| 3. gün | Reklamda bağlantı CTR'ı **%1,0 ve üstü** | Kalsın |
| 3. gün | `landing_view` / Meta "Link clicks" **%50'nin altında** (en az 30 tıklama varken) | Tıklama kalitesi kötü. `utm_term` kırılımına bak, en az 20 tıklaması olup oranı en düşük yerleşimi çıkar |
| 3. gün | Kampanya bağlantı CTR'ı %0,5'in altında **ve** tıklama başı maliyet 4 USD'nin üstünde | Kampanyayı **Off** yap, kalan bütçeyi harcama, sahibine rapor ver |
| 3. gün | Meta "Landing page views" / bizim `landing_view` %50'nin altında | Not et. ABD'de onay çubuğu çıkmadığı için `meta_consent_shown` sıfıra yakın olmalı: çıkıyorsa ülke belirlenemiyor demektir (`/api/dentvideo/geo`), sahibine bildir. Kararlar `landing_view` ile verilir. Hedef değiştirilmez (öğrenme sıfırlanır, 4 gün kalmıştır) |
| Her gün | Frequency 3'ün üstünde | Not et (bu bütçede beklenmez). Hedefleme daraltılmaz |
| 7. gün (bitiş) | En az 1 ödeyen klinik **ya da** en az 2 doğrulanmış kayıt (`code_verified`, gerçek muayenehane) | Sinyal var. Sahibine ikinci tur önerilir, bütçeyi sahip belirler |
| 7. gün | En az 60 `landing_view`, 0 kayıt, 5'ten az `preview_started` | Reklam çalışıyor, sayfa ikna etmiyor. Sorun açılış sayfasında aranır |
| 7. gün | 40'tan az `landing_view` | Soğuk Meta trafiği bu bütçede pahalı. Durulur |

**3. günde izinli olanlar:** reklam kapatmak, bir yerleşimi çıkarmak, kampanyayı kapatmak.
**Sahipsiz asla:** bütçe artırmak, bitiş tarihini uzatmak, kampanyayı ya da seti çoğaltmak, yeni metin ya da
video eklemek, hedefi değiştirmek. 105 USD'nin üstü ayrı onay ister.

**Gecikme:** reklamlar 6 saatten geç onaylanırsa bitiş tarihi ilk gösterimden tam 7 gün sonrasına çekilir.
Toplam bütçe değişmez.

---

## 5. Claude in Chrome için tık tık yol

Bir etiket ekranda birebir yoksa: `[ZORUNLU]` ayarlarda DUR ve sor. Diğerlerinde en yakın karşılığı seç,
raporda belirt.

1. `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=1820475019223598` aç. Sol üstte hesap
   "DentVideo", para birimi USD olmalı. Değilse DUR.
2. **K1–K7** kapılarını sırayla geç (§1). Sonuçları bir tabloya yaz.
3. Üç videoyu indir (§3'teki adresler).
4. **+ Create** → "Choose a campaign objective" → **Traffic** → **Continue**. Hazır kurulum sorulursa
   **Manual traffic campaign** → **Continue**.
5. **Campaign** ekranı: §2.1'deki tablo, yukarıdan aşağı. **Next**.
6. **Ad set** ekranı: §2.2'deki tablo. Sıra: ad, Conversion location, Performance goal, Dynamic creative Off,
   Schedule (End date işaretle), Audience (Locations, Minimum age, Languages, öneriler), Placements → Manual
   → altı yerleşim dışındaki bütün kutuları kaldır. **Next**.
7. **Ad** ekranı (Reklam A): Ad name `a-sample-whitening` → Identity → Ad setup: **Manual upload**, Format
   **Single image or video** → **Add media** → **Add video** → A dosyası. Kırpma ekranında her yerleşim için
   videonun tamamı (9:16) seçilir. Feed önizlemesinde logo ya da ilk cümle kesiliyorsa not et.
8. Advantage+ creative ve benzeri bütün geliştirmeleri **Off** yap (§3 ortak ayarlar).
9. **Primary text**, **Headline**, **Description** alanlarına §3'teki metni yapıştır. Tek sürüm, "Add text
   option" kullanılmaz. **Call to action:** Learn more.
10. **Website URL** `https://dentvideo.com/`, **Display link** `dentvideo.com`, **Build a URL parameter** ya da
    "URL parameters" alanına §2.3'teki A satırı.
11. **Tracking** → Website events işaretli, veri kümesi DentVideo.
12. Reklamı çoğalt (**Duplicate**, aynı reklam setine) → Reklam B: ad, video, metinler ve URL parametresi B'ye
    göre değişir. Geliştirmelerin yine **Off** olduğunu kontrol et (çoğaltınca geri açılabilir). Aynısı Reklam C.
13. **Review** ekranı. Şu tabloyu sahibine göster ve bekle: hedef, bütçe türü ve tutarı, başlangıç ve bitiş
    (ET), konum, yaş, dil, yerleşimler, üç reklamın adı, başlığı, URL parametresi, hesap harcama sınırı, kapı
    sonuçları.
14. Sahip **"YAYINLA"** yazarsa **Publish**. Yazmazsa taslak kalır.
15. Yayından sonra: üç reklamın durumu ("In review" ya da "Active"), kampanya bütçesi 105 USD, bitiş tarihi.
    Kendi reklamına tıklama. Sonucu raporla.

### Dur ve sahibine sor listesi

- Ödeme yöntemi eksik, reddedilmiş ya da değiştirilmesi gerekiyor. Vergi satırı beklenenden farklı.
- "Account spending limit" kurulamıyor.
- Hesap, sayfa ya da veri kümesi kimliği bu kılavuzdakinden farklı. Hesap saati New York değil.
- Kimlik doğrulama, işletme doğrulaması ya da "Account restricted" uyarısı.
- Meta bir politika uyarısı gösteriyor ya da reklam reddediliyor.
- Meta bütçeyi artırmayı, süreyi uzatmayı, "Advantage+" ile otomatik genişletmeyi ya da kredi kullanmayı
  öneriyor: hepsi reddedilir. Emin olunamazsa sorulur.
- Toplamı 105 USD'nin (vergi dahil) üstüne çıkarabilecek her ayar.
- K4 ya da K5 geçmiyor.
- Bir metni kısaltmak ya da değiştirmek gerekiyor (karakter sınırı, uyarı).
- Gizli bilgi (kart, anahtar, parola) görmek ya da yazmak gereken her adım: sahip elle yapar.

---

## 6. Kaynaklar (2026 Meta uygulaması)

- Günlük bütçede %75 esneklik, haftalık 7 kat sınırı: [Jon Loomer, Updates to Meta Ads Budgeting](https://www.jonloomer.com/updates-to-meta-ads-budgeting/), [Madgicx, daily budget](https://madgicx.com/glossary/daily-budget)
- Hesap harcama sınırı: [Jon Loomer, How to Set an Account Spending Limit](https://www.jonloomer.com/qvt/how-to-set-an-account-spending-limit/)
- Ayrıntılı hedefleme bu hedeflerde yalnız öneri: [Jon Loomer, Detailed Targeting Is Mostly a Suggestion](https://www.jonloomer.com/detailed-targeting-suggestion/), [A Guide to Meta Ads Targeting in 2026](https://www.jonloomer.com/meta-ads-targeting-2026/)
- AEM olay önceliklendirmesi kaldırıldı: [Jon Loomer, The AEM tab is gone](https://pubcast.jonloomer.com/videos/the-aggregated-event-measurement-tab-is-gone/), [Conversios](https://www.conversios.io/blog/meta-aggregated-event-measurement/)
- Kişisel özellikler kuralı: [Meta, Privacy Violations and Personal Attributes](https://transparency.meta.com/policies/ad-standards/objectionable-content/privacy-violations-personal-attributes/)
- Sağlık ve zindelik kuralı: [Meta, Health and Wellness](https://transparency.meta.com/policies/ad-standards/restricted-goods-services/health-wellness)
- Veri kaynağı kategorisi kontrolü: [Elevar, Navigating Meta's restricted events](https://docs.getelevar.com/docs/navigating-metas-restricted-events)
- Yaratıcı geliştirmeler ve Advanced preview: [Jon Loomer, Meta Ads Creative Enhancements](https://www.jonloomer.com/meta-ads-creative-enhancements/)
- Yapay zekâ etiketi (siyasi olmayan reklamda beyan zorunlu değil, Meta kendisi etiketleyebilir): [Meta, GenAI transparency for ads](https://about.fb.com/news/2025/02/gen-ai-transparency-metas-ads-products/)

İkincil kaynaklar blog yazılarıdır. Ads Manager ekranı bu kılavuzla çelişirse ekran geçerlidir ve fark rapora yazılır.
