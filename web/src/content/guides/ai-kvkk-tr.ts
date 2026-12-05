import type { Guide } from "../dentvideo";

// Diş hekimleri ve yapay zekâ ile sosyal medya içeriği (2026-12-05). Google Suggest
// (tr, 2026-12-05): „diş hekimi yapay zeka“, „diş kliniği yapay zeka“, „chatgpt kvkk“,
// „yapay zeka kvkk“, „üretken yapay zeka rehberi kvkk“. Türkçe arama sonuçlarında bu
// soruyu diş hekimi gözüyle yanıtlayan bir sayfa yoktu; çıkanlar akademik makaleler
// ve genel KVKK yazılarıydı.
//
// 6698 sayılı Kanun'un 3, 6, 9 ve 12. maddeleri 2026-12-05'te mevzuat.gov.tr'deki
// güncel metinden (7499 sayılı Kanun'la 2 Mart 2024 değişikliği dahil) okundu.
// kvkk.gov.tr bu oturumdan açılamadı: Kurum'un iki yayını yalnızca adı, adresi ve
// (rehber için) yayın tarihiyle anılıyor, içerikleri hakkında bir şey söylenmiyor.
// Tanıtım yönetmeliğine dair her cümle mevcut rehberlerle (tr.ts, rules-tr.ts) aynı
// kapsamda tutuldu. Rakam, yüzde, fiyat yok.

const KANUN_6698 = {
  label: "6698 sayılı Kişisel Verilerin Korunması Kanunu, güncel metin (md. 3, 6, 9 ve 12; 7499 sayılı Kanun değişiklikleri dahil), Mevzuat Bilgi Sistemi",
  url: "https://www.mevzuat.gov.tr/mevzuatmetin/1.5.6698.pdf",
};
const KVKK_UYZ = {
  label: "Kişisel Verileri Koruma Kurumu: Üretken Yapay Zekâ ve Kişisel Verilerin Korunması Rehberi (15 Soruda), 24 Kasım 2025",
  url: "https://www.kvkk.gov.tr/Icerik/8547/uretken-yapay-zeka-ve-kisisel-verilerin-korunmasi-rehberi-15-soruda",
};
const KVKK_CHATBOT = {
  label: "Kişisel Verileri Koruma Kurumu: Sohbet Robotları (ChatGPT Örneği) Hakkında Bilgi Notu",
  url: "https://www.kvkk.gov.tr/Icerik/8047/Sohbet-Robotlari-ChatGPT-Ornegi-Hakkinda-Bilgi-Notu",
};
const RG_TEXT = {
  label: "Resmî Gazete, 12 Kasım 2025, sayı 33075: Sağlık Hizmetlerinde Tanıtım ve Bilgilendirme Faaliyetleri Hakkında Yönetmelik (tam metin)",
  url: "https://www.resmigazete.gov.tr/eskiler/2025/11/20251112-2.htm",
};
const META_LABELS = {
  label: "Meta Newsroom: Labeling AI-generated images on Facebook, Instagram and Threads (Şubat 2024; gerçekçi video ve seslerde beyan)",
  url: "https://about.fb.com/news/2024/02/labeling-ai-generated-images-on-facebook-instagram-and-threads/",
};
const TIKTOK_INTEGRITY = {
  label: "TikTok Topluluk Kuralları: Integrity and authenticity (düzenlenmiş medya ve yapay zekâ ile üretilmiş içerik)",
  url: "https://www.tiktok.com/community-guidelines/en/integrity-authenticity",
};

const DATE = "2026-12-05";

export const AI_KVKK_TR: Guide = {
  locale: "tr",
  slug: "dis-hekimi-yapay-zeka-sosyal-medya-kvkk",
  category: "rules",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Diş hekimleri sosyal medya içeriğinde yapay zekâ kullanabilir mi? KVKK ve tanıtım kuralları",
  seoTitle: "Diş hekimi yapay zekâ kullanabilir mi? KVKK",
  seoDescription: "ChatGPT gibi araçlarla paylaşım hazırlayan diş hekimleri için KVKK, hasta verisi, yurt dışına aktarım ve 2025 tanıtım yönetmeliği. Kontrol listesiyle.",
  description:
    "Diş hekimleri ChatGPT gibi yapay zekâ araçlarını sosyal medya için nasıl kullanabilir: KVKK'da sağlık verisi, yurt dışına aktarım, 2025 tanıtım yönetmeliği ve paylaşım öncesi kontrol listesi.",
  h1: "Diş hekimleri sosyal medya içeriğinde yapay zekâ kullanabilir mi?",
  intro:
    "Evet, hasta verisi girmediğiniz sürece. ChatGPT gibi genel yapay zekâ araçları; paylaşım fikri, video senaryosu ya da genel bilgilendirme metni taslağı için kullanılabilir. Hastanın adı, fotoğrafı, röntgeni ya da tedavi bilgisi ise 6698 sayılı KVKK'ya göre özel nitelikli kişisel veridir ve bir sohbet robotuna yazılmamalıdır. Yapay zekânın yazdığı metin de 2025 tanıtım yönetmeliğine tabidir; hekim okumadan yayımlanmamalıdır.",
  takeaways: [
    "Genel bir bilgilendirme metni ya da video senaryosu için yapay zekâ kullanmak, hasta verisi girilmediği sürece KVKK açısından sorun yaratmaz.",
    "Sağlık verisi KVKK md. 6'ya göre özel nitelikli kişisel veridir; işlenmesi kural olarak yasaktır ve yalnızca kanunda sayılan hâllerde mümkündür.",
    "Yurt dışındaki bir hizmete kişisel veri göndermek KVKK md. 9'daki şartlara bağlıdır: yeterlilik kararı ya da standart sözleşme gibi uygun güvenceler.",
    "Paylaşımı kimin yazdığı fark etmez: 2025 tanıtım yönetmeliği yapay zekânın yazdığı metne de uygulanır ve sorumluluk kliniğindir.",
    "Yapay zekâ ile hasta yorumu ya da teşekkür mesajı üretmek, gerçek olmayan bir hasta deneyimi sunmak demektir; yapmayın.",
  ],
  sections: [
    {
      heading: "Diş hekimi yapay zekâyı sosyal medyada ne için kullanabilir?",
      paragraphs: [
        "Yapay zekâ araçları, boş sayfa karşısında zaman kazandırır. Hasta verisi gerektirmeyen her işte taslak hazırlamak için kullanılabilirler; son sözü yine hekim söyler.",
      ],
      list: [
        "Hastaların sık sorduğu sorulardan bir aylık konu listesi çıkarmak",
        "“Kanal tedavisinden sonra nelere dikkat etmeliyim?” gibi genel bir sorunun 30 saniyelik video senaryosunu taslak olarak yazdırmak",
        "Uzun bir bilgilendirme metnini sade, kısa cümlelere çevirmek",
        "Aynı metnin resmî (siz) ve daha samimi hâllerini karşılaştırmak",
        "Yazım ve anlatım hatalarını bulmak",
      ],
      after: [
        "Kullanmamanız gereken işler de belli: hasta yorumu ya da teşekkür mesajı üretmek, hastadan gelen mesajı olduğu gibi yapıştırıp yanıt yazdırmak, bir hastanın fotoğrafını ya da röntgenini yükleyip yorum istemek. İlki gerçek olmayan bir hasta deneyimi sunar, diğerleri hasta verisini bir üçüncü tarafa gönderir.",
      ],
    },
    {
      heading: "Hasta verisi neden bir sohbet robotuna yazılmamalı?",
      paragraphs: [
        "KVKK, kimliği belirli ya da belirlenebilir bir kişiye ilişkin her bilgiyi kişisel veri sayar (md. 3). Kişilerin sağlığına ilişkin veriler ise özel nitelikli kişisel veridir (md. 6). 2024 değişikliğinden sonra md. 6'nın üçüncü fıkrası açıktır: özel nitelikli kişisel verilerin işlenmesi yasaktır; ancak açık rıza, kanunlarda açıkça öngörülme ya da sır saklama yükümlülüğü altındaki kişilerce tıbbi teşhis, tedavi ve bakım hizmetlerinin yürütülmesi gibi sayılan hâllerde işlenebilir. Bir sosyal medya paylaşımı hazırlamak teşhis ve tedavi amacı taşımadığı için bu son istisnaya dayanmak zordur.",
        "İkinci soru verinin nereye gittiğidir. Birçok yapay zekâ hizmeti, yazdığınız metni yurt dışındaki sunucularda işler. KVKK md. 9'a göre kişisel veri yurt dışına ancak md. 5 ya da md. 6'daki şartlardan biri varsa ve aktarım yapılan ülke hakkında Kurul'un yeterlilik kararı ya da standart sözleşme gibi uygun bir güvence bulunuyorsa aktarılabilir. Standart sözleşme imzalandıktan sonra beş iş günü içinde Kurum'a bildirilir. Bir hastanın bilgisini ücretsiz bir sohbet robotuna yazan klinik, bu şartların hiçbirini kurmamış olur.",
        "Son olarak md. 12, veri sorumlusunu, yani kliniği, kişisel verilerin hukuka aykırı işlenmesini ve erişilmesini önlemek için gerekli teknik ve idari tedbirleri almakla yükümlü tutar. Klinik adına veri işleyen bir hizmet varsa, klinik bu tedbirlerden onunla birlikte sorumludur.",
      ],
      table: {
        caption: "Sohbet robotuna yazmayın, bunun yerine",
        columns: ["Yazmayın", "Neden", "Bunun yerine"],
        rows: [
          ["Hastanın adı soyadı, telefonu, T.C. kimlik numarası", "Kimliği belirli kişiye ait veri (md. 3)", "Hiç yazmayın; “bir hasta” bile gerekmez, soruyu genel sorun"],
          ["“Dün implant yaptığımız 45 yaşındaki öğretmen hastamız…”", "İsim yok ama kişi belirlenebilir; tedavi bilgisi sağlık verisidir", "“İmplanttan sonraki ilk hafta nelere dikkat edilmeli?”"],
          ["Hasta fotoğrafı, ağız içi fotoğraf, röntgen", "Sağlık verisi, çoğu zaman yüz de görünür", "Görsel yüklemeyin; videoyu genel anlatımla hazırlayın"],
          ["Hastanın yorumunun ya da mesajının ekran görüntüsü", "Hem kişisel veri hem hasta yorumu kullanımı", "Yorumu hiç kullanmayın; sık gelen soruyu genel olarak yanıtlayın"],
        ],
        note: "Genel bilgi, hukuki görüş değildir. Kendi kullanımınız için bir KVKK danışmanına ya da avukata danışın.",
      },
    },
    {
      heading: "KVKK yapay zekâ hakkında ne yayımladı?",
      paragraphs: [
        "Kişisel Verileri Koruma Kurumu, 24 Kasım 2025'te “Üretken Yapay Zekâ ve Kişisel Verilerin Korunması Rehberi (15 Soruda)” adlı bir rehber yayımladı. Kurum'un ayrıca sohbet robotları üzerine, ChatGPT örneğinden yola çıkan bir bilgi notu var. İkisi de Kurum'un sitesinde; kliniğinizde yapay zekâ kullanımı için bir iç kural yazacaksanız önce bu iki metni okuyun.",
        "Bu rehberde Kanun'un kendi maddelerini esas aldık. Kurum'un yayınları uygulamayı yorumlar, Kanun'un yerine geçmez; bir çelişki görürseniz Kanun'un güncel metnine bakın.",
      ],
    },
    {
      heading: "Yapay zekânın yazdığı paylaşım tanıtım yönetmeliğine takılır mı?",
      paragraphs: [
        "Takılabilir, çünkü yönetmelik metni kimin yazdığına bakmaz. 12 Kasım 2025'te yayımlanan Sağlık Hizmetlerinde Tanıtım ve Bilgilendirme Faaliyetleri Hakkında Yönetmelik, tanıtım ve bilgilendirmeye izin verir, reklamı sınırlar; ücret, indirim, kampanya, hasta teşekkürü ve yönlendirici içerik gibi başlıklar [diş hekimi reklam yasağı rehberinde](guide:dis-hekimi-reklam-yasagi) ayrıntılı anlatılıyor.",
        "Genel yapay zekâ araçları pazarlama diliyle eğitilmiştir ve bu dile kolayca kayar. Bir taslakta en sık şu ifadeler çıkar; sağ sütundaki gibi sadeleştirin:",
      ],
      table: {
        caption: "Yapay zekâ taslaklarında sık çıkan riskli ifadeler ve sade karşılıkları",
        columns: ["Taslakta çıkan", "Sorun", "Sade hâli"],
        rows: [
          ["“Ağrısız implant tedavisi”", "Sonuç vaadi", "“İşlem lokal anestezi altında yapılır; sonrasında birkaç gün hafif bir sızı olabilir.”"],
          ["“Şehrin en iyi diş kliniği”", "Üstünlük iddiası", "Sunulan tedaviler, çalışma saatleri, ulaşım bilgisi"],
          ["“Bu aya özel indirim”", "İndirim ve kampanya", "Paylaşımı soruya çevirin: “Diş taşı temizliği ne sıklıkla yapılmalı?”"],
          ["“Hastalarımız bizi çok seviyor”", "Hasta memnuniyeti üzerinden yönlendirme", "Hiç kullanmayın; bilgilendirici bir konu seçin"],
          ["“Kalıcı ve garantili sonuç”", "Sonuç vaadi", "“Bakım ve düzenli kontrolle uzun yıllar kullanılabilir.”"],
        ],
      },
      after: [
        "Metni yapıştırıp cümle cümle kontrol etmek için [“Paylaşımım uygun mu?” denetleyicisini](checker:) kullanabilirsiniz; Türkiye kurallarına göre her cümleyi uygun, riskli ya da uygun değil diye işaretler. Hukuki görüş değildir, dikkatli bir süzgeçtir.",
        "Yapay zekâya “hasta yorumu yaz” ya da “teşekkür mesajı örneği üret” demeyin. Gerçek olmayan bir hasta deneyimi sunmak yanıltıcıdır; gerçek hasta teşekkürlerinin bile neden sorun olduğunu [sosyal medyada doktor önermek rehberinde](guide:sosyal-medyada-doktor-onermek-yasak-mi) anlattık.",
      ],
    },
    {
      heading: "Yapay zekânın verdiği klinik bilgi ne kadar güvenilir?",
      paragraphs: [
        "Taslak için yeterli, kontrolsüz yayımlamak için değil. Sohbet robotları akıcı ve kendinden emin yazar; akıcılık hatayı gizler. Eskimiş bir öneri, sizin klinik protokolünüze uymayan bir iyileşme süresi, tedavi gibi sunulan bir ev çözümü ya da var olmayan bir kaynak, düzgün bir Türkçe içinde kolayca gözden kaçar.",
        "Kural basit: klinik bilgi içeren her cümleyi, o tedaviyi kliniğinizde yapan hekim okur ve hastaya koltukta söylediğiyle karşılaştırır. Uyuşmayan cümle düzeltilir ya da çıkarılır.",
      ],
    },
    {
      heading: "Yapay zekâ ile hazırlanan videoya etiket gerekir mi?",
      paragraphs: [
        "Türkiye'de yapay zekâ ile yazılmış bir metne etiket koymayı genel olarak zorunlu tutan bir kural bulmadık. Platformların kendi kuralları ise var: Meta, Instagram ve Facebook'ta dijital olarak üretilmiş ya da değiştirilmiş gerçekçi video ve seslerin beyan edilmesini istiyor; TikTok da gerçekçi görünen yapay zekâ içerikleri için etiket istiyor. Yapay zekâ ile üretilmiş bir doktor ya da hasta görüntüsü kullanıyorsanız etiketi ekleyin; daha iyisi, böyle bir görüntü hiç kullanmayın.",
        "Yapay zekânın yazdığı bir metni hekimin kendi kaleminden çıkmış gibi sunmamak da dürüstlüğün gereği. Hekim metni okuyup onayladıysa klinik adıyla paylaşmak yeterlidir.",
      ],
    },
    {
      heading: "Paylaşmadan önce beş adım",
      ordered: true,
      paragraphs: ["Yapay zekâ ile hazırlanan her taslak için:"],
      list: [
        "Komutta hasta adı, tarih, fotoğraf, yorum ya da vaka ayrıntısı olmadığını kontrol edin.",
        "Klinik bilgi içeren her cümleyi tedaviyi yapan hekime okutun.",
        "Vaat, üstünlük iddiası, indirim ve fiyat ifadelerini çıkarın; [denetleyiciyle](checker:) cümle cümle bakın.",
        "Gerçek bir kişiye ait olmayan her alıntıyı, yorumu ve hikâyeyi silin.",
        "Paylaşımı klinik adıyla yayımlayın; yapay zekâ ile üretilmiş gerçekçi görüntü ya da ses varsa platformun etiketini ekleyin.",
      ],
    },
    {
      heading: "Genel bir sohbet robotu yerine hazır bir araç ne zaman daha uygun?",
      paragraphs: [
        "Ara sıra yazılı paylaşım yapan ve metinle uğraşmayı seven bir ekip için genel bir sohbet robotu, yukarıdaki adımlarla makul bir seçimdir. Amaç her hafta bitmiş video olduğunda ise robot yalnızca senaryoyu yazar; çekim, seslendirme, altyazı, logo ve kontrol yine kliniğe kalır. Seçenekleri yan yana görmek için [diş kliniği için video hazırlamanın beş yolu](video:dis-klinigi-hasta-bilgilendirme-videosu-hazirlama-yollari) sayfasına bakabilirsiniz.",
        "[DentVideo](landing:) bu ikinci durum için yapıldı. Her pazartesi kliniğin sunduğu tedavilerle ilgili beş kısa, seslendirilmiş ve altyazılı bilgilendirme videosunu kliniğin logosu ve renkleriyle hazırlar; her senaryo, hekim görmeden önce yazılımla Türkiye tanıtım kurallarına ve klinik doğruluğa göre kontrol edilir. Videolar kliniğin hizmetlerinden ve hastaların sık sorduğu sorulardan hazırlanır; DentVideo hasta bilgisi istemez. Hekim onaylamadan hiçbir şey paylaşılmaz. Ödeme yapmadan önce [kendi logonuzla canlı önizleme görebilirsiniz](start:).",
      ],
    },
  ],
  faq: [
    { q: "ChatGPT KVKK'ya uygun mu?", a: "Uygunluk araca değil, nasıl kullandığınıza bağlıdır. Hasta verisi girmeden genel metin hazırlamak sorun yaratmaz. Hasta verisi girerseniz KVKK md. 6'daki işleme şartları ve md. 9'daki yurt dışına aktarım şartları gündeme gelir." },
    { q: "Hastanın adını silersem yapay zekâya vaka anlatabilir miyim?", a: "Çoğu zaman hayır. KVKK, kimliği belirlenebilir kişiye ait bilgiyi de kişisel veri sayar. Yaş, meslek, tarih ve tedavi bir araya gelince isim olmadan da hasta tanınabilir." },
    { q: "Yapay zekâya hasta yorumu yazdırabilir miyim?", a: "Hayır. Gerçek olmayan bir hasta deneyimi sunmak yanıltıcıdır ve tanıtım yönetmeliği gerçek hasta teşekkürlerini bile sınırlar." },
    { q: "Yapay zekâ ile yazılan paylaşıma etiket koymak zorunlu mu?", a: "Metin için genel bir zorunluluk bulmadık. Instagram, Facebook ve TikTok, gerçekçi yapay zekâ görüntü ve sesleri için beyan istiyor." },
    { q: "Bu rehber hukuki görüş mü?", a: "Hayır. 6698 sayılı Kanun'un ve 2025 tanıtım yönetmeliğinin 5 Aralık 2026 itibarıyla yayımlanmış metinlerine dayanan genel bilgidir. Kendi durumunuz için bir avukata ya da KVKK danışmanına başvurun." },
  ],
  sources: [KANUN_6698, KVKK_UYZ, KVKK_CHATBOT, RG_TEXT, META_LABELS, TIKTOK_INTEGRITY],
};
