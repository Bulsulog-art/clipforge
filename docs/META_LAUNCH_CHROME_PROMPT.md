# Mac'teki Claude in Chrome oturumu için yapıştırılacak metin

Aşağıdaki kutunun tamamını kopyala ve Mac'teki Claude oturumuna yapıştır. Chrome'da Meta Business Manager'a
giriş yapılmış olmalı. Tam kılavuz: `docs/META_LAUNCH.md`.

```
DentVideo'nun ABD Meta reklam testini Ads Manager'da kuracaksın. Chrome'da Meta'ya giriş yapılmış durumda.
Bana Türkçe yaz.

Önce clipforge deposunda docs/META_LAUNCH.md dosyasını baştan sona oku (branch claude/meta-launch-1796689848,
ya da birleştiyse main). Her ayar, her metin ve her doğrulama adımı orada. O dosya ile bu metin çelişirse
dosya geçerlidir. Dosyayı okuyamıyorsan dur ve bana söyle.

Sınırlar (değişmez):
- Onaylı harcama: toplam en fazla 105 USD, 7 gün. Kampanya bütçesi "Lifetime budget $105.00", hesap harcama
  sınırı 105 USD. Vergi ekleniyorsa bütçeyi 105 / (1 + oran) yap. Bunu artıran hiçbir öneriyi kabul etme.
- Reklam hesabı 1820475019223598 (USD, New York saati), veri kümesi 2476142652913902. Farklıysa dur.
- Reklam metinlerini §3'ten harfi harfine yapıştır. Metin yazma, değiştirme, Meta'nın metin ya da görsel
  önerilerini açma.
- Kart, anahtar, parola görme ve yazma. Gerekirse dur, ben elle yaparım.
- Kendi reklamımıza tıklama. Kimseye mesaj, gönderi, e-posta atma.

Sıra:
1. §1'deki K1–K7 kapılarını geç, sonuçları tablo olarak yaz. [ZORUNLU] bir kapı kalırsa dur ve sor.
   K4 kalırsa (pixel PageView göndermiyor) hedefi "Maximize number of link clicks" yap ve bunu bildir.
2. Üç videoyu §3'teki adreslerden indir.
3. §5'teki adımlarla kur: Traffic, Manual, kampanya us-meta-dentists-01, reklam seti
   us-25plus-en-feeds-reels-stories, reklamlar a-sample-whitening, b-time-brushing, c-checked-aligners.
   Bitiş tarihi başlangıçtan tam 7 gün sonra, aynı saat.
4. Her reklamda Advantage+ creative geliştirmelerinin ve Multi-advertiser ads'in kapalı olduğunu,
   URL parametresinin §2.3'teki satırla birebir aynı olduğunu kontrol et.
5. Review ekranında dur. Bana şunu göster: hedef, bütçe, başlangıç ve bitiş (ET), konum, yaş, dil,
   yerleşimler, üç reklamın adı, başlığı ve URL parametresi, hesap harcama sınırı, kapı sonuçları.
6. Ben "YAYINLA" yazmadan Publish'e basma. Yazarsam yayınla, sonra üç reklamın durumunu, bütçeyi ve bitiş
   tarihini raporla.

Emin olmadığın her yerde ve §5'teki "Dur ve sahibine sor" listesindeki her durumda dur ve sor.
```

## Günlük kontrol için (yayından sonra, günde bir kez)

```
docs/META_LAUNCH.md §4'ü uygula. Ads Manager'da us-meta-dentists-01 kampanyasının ve üç reklamın Amount spent,
Impressions, Frequency, CPM, Link clicks, CTR (link), CPC (link), Landing page views değerlerini,
dentvideo.com/admin/funnel'da aynı kampanyanın landing_view, onay oranı, preview_started, signup_completed,
code_verified, payment_succeeded sayılarını oku. Tabloya dök, §4'teki kurallardan hangisinin tetiklendiğini
yaz. Yalnız §4'te "izinli" yazan işlemleri yap (reklam kapatmak, yerleşim çıkarmak, kampanyayı kapatmak).
Bütçe, süre, metin, hedef değişikliği yapma. Bana Türkçe rapor ver.
```
