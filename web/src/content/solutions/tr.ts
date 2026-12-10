import type { SolutionPage } from "./types";

export const SOLUTIONS_TR: SolutionPage[] = [
  {
    locale: "tr",
    slug: "dis-klinigi-sosyal-medya-videolari",
    kind: "product",
    nav: "Diş kliniği videoları",
    anchor: "diş kliniğiniz için her hafta hazırlanan, siz görmeden yazılımla kontrol edilen sosyal medya videoları",
    blurb: "Kliniğinizin renklerinde, seslendirilmiş ve altyazılı beş hasta bilgilendirme videosu. Tanıtım kuralları ve klinik doğruluk açısından yazılımla kontrol edilir.",
    queries: ["diş kliniği sosyal medya", "diş hekimi sosyal medya", "diş kliniği instagram", "diş kliniği tanıtım videosu", "diş hekimi videoları", "diş kliniği yapay zeka"],
    seoTitle: "Diş Kliniği Sosyal Medya Videoları",
    seoDescription:
      "Her hafta kliniğinizin renklerinde beş seslendirilmiş, altyazılı hasta bilgilendirme videosu. Tanıtım kuralları yazılımla kontrol edilir. Onay sizde.",
    h1: "Diş kliniğiniz için sosyal medya videoları: her hafta hazır, siz görmeden yazılımla kontrol edilmiş",
    intro:
      "DentVideo, diş klinikleri için her hafta beş kısa hasta bilgilendirme videosu hazırlayan bir web uygulamasıdır: metni yazılır, seslendirilir ve altyazılanır. Videolar kliniğinizin logosu ve renkleriyle, yalnızca sunduğunuz tedaviler hakkında hazırlanır. Her metin, sağlık hizmetlerinde tanıtım kuralları ve klinik doğruluk açısından yazılımla kontrol edilir. Diş hekimi onaylamadan hiçbir şey yayımlanmaz.",
    sections: [
      {
        heading: "Kliniğiniz her hafta ne alır?",
        paragraphs: ["Kliniğinizi bir kez tanımlarsınız: dil, tedaviler, hitap (siz veya sen), renkler ve logo. Sonrasında her pazartesi yeni haftanız hazır olur ve size e-posta gelir."],
        list: [
          "Hastaların aradığı sorulara yanıt veren beş kısa dikey video. Çoğu yarım dakika civarındadır.",
          "Türkçe, anlaşılır bir seslendirme ve videoya gömülü altyazı. Ses kapalıyken de izlenir.",
          "Her videoda logonuz ve renkleriniz. Konular yalnızca belirttiğiniz tedavilerden seçilir.",
          "Her video için hazır bir paylaşım metni ve etiketler.",
          "İkinci kez bakılması gereken bir şey varsa gerekçesiyle birlikte bir not.",
        ],
      },
      {
        heading: "Neden herhangi bir yapay zekâ video aracı değil?",
        paragraphs: [
          "Genel yapay zekâ video araçları hızlıca bir şey üretir: metin okuyan bir avatar, hazır görüntüler, bir şablon. Bir diş kliniği için iş asıl burada başlar. Birinin tedavilerinize uygun konuları seçmesi, klinik açıdan doğru bir metin yazması ve yönetmeliğin sorunlu saydığı ifadeleri (sonuç vaadi, “ağrısız”, fiyat, indirim, öncesi-sonrası, hasta yorumu) dışarıda tutması gerekir.",
          "DentVideo bu ikinci kısım için yapıldı. Avatar, sahte hekim ya da hazır hasta görüntüsü yoktur: arka plan görsellerinde (stok fotoğraflar ve yapay zekâ ile üretilmiş görseller) insan yoktur, yalnızca nesneler ve boş mekânlar görünür; her videoda sizin logonuz ve renkleriniz bulunur. Seçenekleri yan yana görmek isterseniz [DentVideo, ajans, Canva ve ChatGPT karşılaştırmasını](video:dentvideo-ajans-canva-chatgpt) okuyun.",
        ],
      },
      {
        heading: "Her video nasıl denetlenir?",
        paragraphs: ["Her metin ve paylaşım yazısı size ulaşmadan önce üç yazılım kontrolünden geçer. Geçemeyen yeniden yazılır ya da hiç üretilmez."],
        list: [
          "Tanıtım kuralları: garanti, “ağrısız”, “kalıcı”, üstünlük iddiaları, fiyat, indirim, öncesi-sonrası vaadi ve hasta yorumları gibi sık kısıtlanan ifadeler yakalanır.",
          "Klinik doğruluk: genel diş hekimi rolünde çalışan bir yazılım denetçisi her ifadeyi yaygın klinik kılavuzlarla karşılaştırır.",
          "Ses ve görüntü: seslendirme var ve duyuluyor, sessiz boşluk ya da siyah kare yok, boyut doğru.",
        ],
        after: [
          "Denetim dikkatli bir filtredir, hukuki danışmanlık değildir. Türkiye'deki kuralları [diş hekimi reklam yasağı rehberimiz](guide:dis-hekimi-reklam-yasagi) anlatır. Yayımlanan içeriğin sorumluluğu klinikte kalır.",
        ],
      },
      {
        heading: "Videoları nerede kullanabilirsiniz?",
        paragraphs: [
          "Videolar Instagram Reels, TikTok, YouTube Shorts ve Facebook için hazırlanır. Aynı videolar web sitenizin tedavi sayfalarında, randevu öncesi gönderilen bir mesajda veya bekleme salonundaki dikey bir ekranda da işe yarar. Hangi videonun nerede daha faydalı olduğunu [hasta bilgilendirme videoları](guide:hasta-bilgilendirme-videolari) rehberi, bir ayı dolduracak konuları da [diş hekimi Instagram paylaşım fikirleri](guide:dis-hekimi-instagram-paylasim-fikirleri) anlatır.",
        ],
      },
      {
        heading: "Beş dakikanız olduğunda kendi yüzünüz",
        paragraphs: [
          "Hastalar genellikle kendilerini tedavi edecek kişiye güvenir. Kendi kayıtlarınızı içeren planlarda bir çekim kartı ne söyleyebileceğinizi önerir. Telefonunuzla birkaç dakika kayıt alırsınız, DentVideo bunu logonuzla altyazılı kısa kliplere böler. Sözleriniz değiştirilmez. Dikkat gerektiren bir klip gerekçesi ve önerilen bir ifadeyle işaretlenir. Çekim ipuçları: [diş hekimi video çekimi](guide:dis-hekimi-video-cekimi).",
        ],
      },
      {
        heading: "DentVideo neler yapmaz?",
        paragraphs: ["Sonradan sürpriz olmasın:"],
        list: [
          "Sizin yerinize paylaşım yapmaz. Onaylarsınız, indirir ya da paylaşırsınız. Yayını siz yaparsınız.",
          "Reklam yönetmez, yorumlara cevap vermez, kliniğinizde çekim yapmaz.",
          "Hasta sözü vermez. Hastaların sorularına net yanıtlarla sizi görünür tutar.",
          "Hazır tedavi animasyonları arşivi değildir. Her video kliniğiniz için hazırlanır.",
        ],
      },
      {
        heading: "Nasıl başlanır?",
        ordered: true,
        paragraphs: [],
        list: [
          "[Hesap oluşturun](start:) ve kliniğinizi tanımlayın: dil, tedaviler, hitap, renkler, logo.",
          "Ödemeden önce kendi markalı videolarınızın canlı önizlemesini tarayıcıda görün.",
          "Bir plan seçin: aylık, taahhütsüz. [Planlara](landing:) göz atın.",
          "İlk videolarınız ödemeden hemen sonra, sonrakiler her pazartesi hazırlanır.",
        ],
      },
    ],
    faq: [
      { q: "Klinik tanıtım videosu (klinik turu) çekiyor musunuz?", a: "Hayır. DentVideo kliniğinizde çekim yapmaz. Tedavileriniz hakkında kısa bilgilendirme videoları hazırlar. Klinik turu gibi bir çekim isterseniz bir prodüksiyon ekibiyle çalışabilir, haftalık videolar için DentVideo'yu kullanabilirsiniz." },
      { q: "Videolarda yapay zekâ avatarı veya sahte hasta var mı?", a: "Hayır. Seslendirme sentetik bir sestir ama avatar, sahte hekim ya da hasta yoktur. Arka plan görsellerinde (stok fotoğraflar ve yapay zekâ ile üretilmiş görseller) insan yoktur, yalnızca nesneler ve boş mekânlar görünür. Her videoda logonuz ve renkleriniz bulunur." },
      { q: "Videolar hangi dillerde hazırlanabiliyor?", a: "Türkçe, İngilizce, Almanca, İspanyolca, Fransızca, İtalyanca, Portekizce, Japonca, Arapça ve Lehçe. Kliniğinizin tercihine göre siz veya sen diye hitapla." },
      { q: "Ödemeden önce videolarımı görebilir miyim?", a: "Evet. Kliniğinizi tanımladıktan sonra logonuz, renkleriniz ve klinik adınızla canlı bir önizleme görürsünüz. İlk tam haftanız plan seçtikten hemen sonra hazırlanır." },
      { q: "Denetim hukuki danışmanlık mı?", a: "Hayır. Sık kısıtlanan ifadeleri yakalar ve dikkat gerektireni işaretler. Ancak kurallar değişir. Her videoyu siz onaylarsınız ve yayımladığınız içerikten siz sorumlusunuz." },
    ],
    guides: ["hasta-bilgilendirme-videolari", "dis-hekimleri-icin-instagram-videolari", "dis-hekimi-instagram-paylasim-fikirleri", "dis-hekimi-reklam-yasagi", "dis-klinigi-sosyal-medya-icerik-takvimi"],
    published: "2026-11-09",
    reviewed: "2026-11-10",
  },
  {
    locale: "tr",
    slug: "dentvideo-ajans-canva-chatgpt",
    kind: "compare",
    nav: "DentVideo, ajans, Canva, ChatGPT",
    anchor: "DentVideo'nun ajans, Canva ve ChatGPT ile karşılaştırması",
    blurb: "Adil bir karşılaştırma: her seçenek bir diş kliniğine ne verir, ne kadar zamanınızı alır ve tanıtım kurallarını kim denetler.",
    queries: ["diş kliniği reklam ajansı", "diş kliniği sosyal medya yönetimi", "diş kliniği dijital pazarlama", "diş hekimi yapay zeka"],
    seoTitle: "DentVideo, Ajans, Canva ve ChatGPT: Diş Kliniği Videoları",
    seoDescription:
      "Diş klinikleri için dürüst karşılaştırma: ajans, Canva, ChatGPT ve DentVideo ne sunar, ne kadar zaman alır, tanıtım kurallarını kim denetler.",
    h1: "DentVideo, ajans, Canva mı ChatGPT mi: kliniğinizin videolarına hangisi uyar?",
    intro:
      "Dördü de bir diş kliniğinin video paylaşmasına yardım edebilir ama farklı işler yapar. Ajans işi sizin yerinize yapar ve zamanını ücretlendirir; Canva kendiniz tasarlamanız için şablon verir; ChatGPT metin ve fikir taslağı çıkarır; DentVideo her hafta onayınıza sunulan, yazılımla kontrol edilmiş beş bilgilendirme videosu hazırlar. Doğru seçim bütçenize, zamanınıza ve tanıtım kurallarını kimin denetlediğine bağlıdır.",
    table: {
      caption: "Diş kliniği videoları: dört yol",
      columns: ["DentVideo", "Sosyal medya ajansı", "Canva", "ChatGPT"],
      rows: [
        { label: "Ne alırsınız", values: ["Her hafta beş bitmiş, seslendirilmiş, altyazılı video", "Sözleşmenin kapsadığı iş: paylaşım, çekim, reklam, yorum yönetimi", "Şablon ve editör. Videoyu siz yaparsınız", "Metin: fikir, senaryo, paylaşım yazısı"] },
        { label: "Haftalık zamanınız", values: ["İzleyip onaylamak için birkaç dakika", "Brif, revizyon turları, onaylar", "Yazmak, tasarlamak, çekmek, kurgulamak için saatler", "Komut yazmak, kontrol etmek, videoyu başka yerde yapmak"] },
        { label: "Konuları kim seçer", values: ["Tedavilerinizden ve hastaların aradıklarından", "Ajansın içerik takvimi, sizinle birlikte", "Siz", "Siz, önerilerle"] },
        { label: "Tanıtım kuralları denetimi", values: ["Her metin, siz görmeden önce yazılımla", "Ajansa bağlı, sorun", "Size kalır", "Size kalır"] },
        { label: "Klinik doğruluk denetimi", values: ["Yazılım, genel diş hekimliği bilgisine göre denetler. Karar sizde", "Ajansa bağlı", "Size kalır", "Size kalır. Hata yapabilir"] },
        { label: "Kendi yüzünüz", values: ["Birkaç dakika kayıt. Klipler hazırlanır", "Genellikle, klinikte çekimle", "Kendiniz çekip kurgularsanız", "Hayır"] },
        { label: "Taahhüt", values: ["Aylık, taahhütsüz", "Çoğu zaman taahhütlü aylık ücret", "Tasarım aracı aboneliği", "Yapay zekâ asistanı aboneliği"] },
      ],
      note: "Ajanslar birbirinden çok farklıdır. Ortadaki sütunlar belirli bir firmayı değil, yaygın çalışma biçimlerini anlatır.",
    },
    sections: [
      {
        heading: "Ajans ne zaman daha doğru seçimdir?",
        paragraphs: [
          "Her şeyi (klinikte çekim, reklam, yorumlar, web sitesi) birinin üstlenmesini istiyorsanız iyi bir diş kliniği ajansı herhangi bir araçtan fazlasını yapar. İnsanların zamanına ödeme yaparsınız, bu yüzden genellikle belirgin biçimde daha pahalıdır ve brif ile onay süreçlerine katılırsınız. Sözleşmeden önce içeriği tanıtım yönetmeliğine göre kimin denetlediğini sorun; [diş kliniği sosyal medya yönetimi](guide:dis-klinigi-sosyal-medya-yonetimi) rehberimiz soruları sıralar.",
        ],
      },
      {
        heading: "Canva ne zaman yeterlidir?",
        paragraphs: [
          "Canva, afiş, broşür ve paylaşımlar için diş hekimliği şablonları da sunan genel bir tasarım aracıdır. Ekibinizde tasarım yapmayı seven ve haftada birkaç saati olan biri varsa mantıklıdır. Canva ne söyleyebileceğinizi bilmez: metin, iddialar ve klinik doğruluk sizin sorumluluğunuzdadır, seslendirme de öyle.",
        ],
      },
      {
        heading: "ChatGPT nerede yardımcı olur, nerede durur?",
        paragraphs: [
          "ChatGPT ve benzeri asistanlar fikir, taslak ve paylaşım yazısında hızlıdır. Her seferinde söylemediğiniz sürece tedavilerinizi ve markanızı bilmezler, yanlış bir bilgiyi de emin bir dille yazabilirler ve Türkiye'deki tanıtım kurallarına göre yerleşik bir denetimleri yoktur. Elinize bitmiş bir video değil, kontrol etmeniz gereken bir metin geçer.",
        ],
      },
      {
        heading: "DentVideo ne zaman uyar?",
        paragraphs: [
          "Düzenli paylaşmak isteyen, buna haftada saatler ayıramayan ve riskli ifadelerin hekime ulaşmadan ayıklanmasını isteyen kliniklere uyar. Her hafta [beş bitmiş sosyal medya videosu](video:dis-klinigi-sosyal-medya-videolari) alırsınız ve her birini siz onaylarsınız. DentVideo reklam yönetmez ve klinikte çekim yapmaz. Bunlara da ihtiyacınız varsa bir ajansla çalışmayı sürdürebilirsiniz. Videoları yine kliniğin kendi hesabından siz paylaşırsınız. Karar vermeden önce [logonuzla canlı önizlemeyi görün](start:).",
        ],
      },
      {
        heading: "Hangisini seçerseniz sorun",
        paragraphs: [],
        list: [
          "Her paylaşımı tanıtım yönetmeliğine göre kim denetliyor, yayından önce mi sonra mı?",
          "Klinik ifadelerin doğruluğunu kim kontrol ediyor?",
          "Normal bir hafta benim ne kadar zamanımı alır?",
          "Taahhüt var mı, bıraktığımızda içeriklere ne olur?",
          "Hasta fotoğrafı, yorum veya öncesi-sonrası kullanılıyor mu, hangi onayla? Kurallar için [diş hekimi reklam yasağı](guide:dis-hekimi-reklam-yasagi) rehberine bakın.",
        ],
      },
    ],
    faq: [
      { q: "DentVideo bir ajanstan daha uygun maliyetli mi?", a: "Genellikle evet, çünkü işi bir ekip değil yazılım yapar. Planlar [DentVideo ana sayfasında](landing:). Ajans daha fazlasını yapabilir (çekim, reklam, yorumlar). Yalnızca fiyata değil ihtiyacınıza göre karşılaştırın." },
      { q: "DentVideo'yu Canva veya ChatGPT ile birlikte kullanabilir miyim?", a: "Evet. Afiş ve broşür için Canva'yı, bülten için bir asistanı kullanmaya devam edip haftalık videoları DentVideo'dan alabilirsiniz." },
      { q: "Ajansım DentVideo videolarını paylaşabilir mi?", a: "Yönetmelik görsel paylaşımı kurumun ya da hekimin kendisinin yapmasını öngörür (md. 7/1-i). Videoları onaylayıp kendi hesabınızdan siz paylaşın." },
      { q: "Videolar kurallara kesinlikle uygun mu olur?", a: "Bunu kimse dürüstçe vaat edemez. DentVideo sık kısıtlanan ifadeleri ayıklar ve dikkat gerektireni işaretler. Her videoyu siz onaylarsınız ve sorumluluk sizde kalır." },
    ],
    guides: ["dis-klinigi-sosyal-medya-yonetimi", "dis-hekimi-reklam-yasagi", "dis-hekimi-instagram-paylasim-fikirleri", "dis-hekimi-video-cekimi"],
    published: "2026-11-09",
    reviewed: "2026-11-10",
  },
];
