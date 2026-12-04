/**
 * Turkish title words for each fact card, for picking a card for a Turkish
 * clinic's topic (fact-wire.ts `pickCard`, language `tr` only). The cards'
 * titles are English, so without these a Turkish topic could match only a
 * card's Turkish patient questions: "Diş çekiminden sonra ne yenir?" found no
 * card. Each entry is how a Turkish patient or clinic names the card's
 * subject; it is read like the card's own title (its words count double).
 *
 * Picking only: never shown, never sent to a model. A test fails if a card
 * has no entry, and a pick table of common Turkish topics pins the result.
 */
export const TR_CARD_TITLES: Readonly<Record<string, string>> = {
  "brushing-fluoride": "Florürlü diş macunuyla fırçalama",
  "powered-vs-manual-brush": "Elektrikli mi manuel diş fırçası mı, şarjlı fırça",
  "interdental-cleaning": "Diş arası temizliği, diş ipi, ara yüz fırçası",
  "sugar-and-decay": "Şeker ve diş çürüğü, çürük",
  "mouthwash-timing": "Gargara, ağız gargarası ne zaman kullanılır",
  "acid-erosion": "Asitli içecekler ve mine aşınması, erozyon",
  "checkup-intervals": "Diş kontrolü, muayene ne sıklıkla",
  "dental-xrays": "Diş röntgeni, röntgen",
  "scale-and-polish": "Diş taşı temizliği, profesyonel temizlik, cila",
  "bad-breath": "Ağız kokusu, ağız kokusu neden geçmez, kötü nefes",
  "bleeding-gums": "Diş eti kanaması, diş eti iltihabı, gingivit",
  periodontitis: "Diş eti hastalığı, periodontitis, sallanan dişler",
  "whitening-safety": "Diş beyazlatma güvenli mi, dişe zarar verir mi, kimler beyazlatabilir",
  "whitening-sensitivity": "Beyazlatma sonrası hassasiyet, sızlama",
  "whitening-results": "Diş beyazlatma nasıl yapılır, ne kadar kalıcı",
  "implant-healing": "İmplant iyileşmesi, kemikle kaynaşma, üst dişin takılması",
  "implant-lifespan": "İmplant ömrü, implant kaç yıl dayanır, implant üstü kron",
  "implant-care": "İmplant bakımı, implant çevresi iltihabı, peri-implantitis",
  "root-canal-treatment": "Kanal tedavisi nasıl yapılır, acıtır mı, tedavi sırasında ağrı",
  "root-canal-aftercare": "Kanal tedavisi sonrası, kanal tedavisinden sonra ağrı",
  "root-canal-crown": "Kanal tedavisinden sonra kaplama, kron",
  crowns: "Diş kaplama, kron",
  bridges: "Köprü, diş köprüsü",
  veneers: "Yaprak porselen, lamina, veneer",
  fillings: "Dolgu, amalgam dolgu, kompozit dolgu",
  "clear-aligners": "Şeffaf plak tedavisi, şeffaf plak takma süresi",
  braces: "Diş teli, sabit tel tedavisi, braket",
  retainers: "Pekiştirme plağı, retainer, tel tedavisinden sonra plak, ortodonti sonrası pekiştirme",
  dentures: "Protez, takma diş, protezle yaşam",
  "extraction-aftercare": "Diş çekimi sonrası bakım, çekimden sonra ne yenir",
  "dry-socket": "Kuru soket, çekim sonrası artan ağrı",
  "wisdom-teeth": "Yirmilik dişler, gömülü yirmilik",
  "first-dental-visit": "Çocuğun ilk diş muayenesi, ilk diş hekimi ziyareti",
  "children-toothpaste": "Çocuklar için diş macunu",
  "fluoride-varnish": "Florür vernik, florür uygulaması",
  "fissure-sealants": "Fissür örtücü",
  "baby-teeth-habits": "Süt dişleri, biberon, parmak emme, emzik",
  "sports-mouthguards": "Sporcu ağız koruyucu",
  "sensitive-teeth": "Diş hassasiyeti, hassas dişler, soğuğa hassasiyet",
  "teeth-grinding": "Diş gıcırdatma, diş sıkma, bruksizm, gece plağı",
  "dental-anxiety": "Diş hekimi korkusu, kaygı",
  "abscess-swelling": "Diş apsesi, yüzde şişlik",
  "knocked-out-tooth": "Yerinden çıkan diş, düşen diş",
  "chipped-cracked-tooth": "Kırık, çatlak, kırılan diş",
  pregnancy: "Hamilelikte diş bakımı, gebelik",
  diabetes: "Diyabet, şeker hastalığı ve diş eti",
  smoking: "Sigara ve ağız sağlığı",
  "oral-cancer-check": "Ağız kanseri taraması, iyileşmeyen ağız yarası",
};
