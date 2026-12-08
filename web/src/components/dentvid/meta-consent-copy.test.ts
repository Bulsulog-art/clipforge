import { afterEach, describe, expect, it, vi } from "vitest";
import { LOCALES } from "@/content/dentvideo";
import { LEGAL, legalPlain, type LegalBlock } from "@/content/legal";
import { META_CONSENT_COPY, META_CONSENT_LOCALES, META_CONSENT_PRIVACY_SECTION } from "./meta-consent-prompt";
import { META_SETTINGS_COPY } from "./meta-consent-settings";

describe("Meta consent prompt: informed consent (PECR / ePrivacy, GDPR, KVKK)", () => {
  it("exists in every site language, as does the withdraw control", () => {
    expect([...META_CONSENT_LOCALES].sort()).toEqual([...LOCALES].sort());
    expect(Object.keys(META_SETTINGS_COPY).sort()).toEqual([...LOCALES].sort());
  });

  it.each(LOCALES)("%s: names Meta, its pixel, cookies, the hashed email and that it can be withdrawn; equal Accept / Decline", (l) => {
    const c = META_CONSENT_COPY[l];
    expect(c.title, l).toMatch(/Facebook|フェイスブック|فيسبوك/);
    expect(c.text, l).toMatch(/Meta/);
    expect(c.text, l).toMatch(/Cookie|cookie|çerez|ارتباط/i);
    expect(c.text, l).toMatch(/hash|ハッシュ|مُجزّأة|haché|gehasht|zahashowan|karma/i);
    expect(c.accept.trim(), l).not.toBe("");
    expect(c.decline.trim(), l).not.toBe("");
    expect(c.accept, l).not.toBe(c.decline);
  });

  it("the Turkish prompt says the data goes abroad (KVKK md. 9)", () => {
    expect(META_CONSENT_COPY.tr.text).toMatch(/yurt dışı/);
  });

  it.each(LOCALES)("%s: the privacy link's section names Meta and holds the withdraw control", (l) => {
    const n = Number(META_CONSENT_PRIVACY_SECTION.slice(1));
    const section = LEGAL[l].docs.privacy.sections[n - 1];
    expect(JSON.stringify(section.blocks), l).toMatch(/Meta/);
    expect(section.blocks.some((b: LegalBlock) => typeof b === "object" && "metaConsent" in b), l).toBe(true);
  });
});

describe("privacy policy: Meta as a recipient, in all eight languages", () => {
  it.each(LOCALES)("%s: names Meta Platforms Ireland, fbclid / _fbp / _fbc, SHA-256, 180 / 90 days, joint control, the US transfer", (l) => {
    const doc = LEGAL[l].docs.privacy;
    const t = doc.sections.flatMap((s) => s.blocks.flatMap((b) => (typeof b === "string" ? [b] : "list" in b ? b.list : []))).map((x) => legalPlain(x, l)).join("\n");
    for (const s of ["Meta Platforms Ireland Limited", "fbclid", "_fbp", "_fbc", "SHA-256", "180", "90", "Controller Addendum", "Meta Platforms, Inc.", "connect.facebook.net"]) expect(t, `${l}: ${s}`).toContain(s);
    // The withdraw paragraph (§8) and the cookie paragraph (§3) both mention it; never a promise of "no third-party scripts" any more.
    expect(t, l).not.toMatch(/We load no third-party advertising or analytics scripts/);
  });

  // Security round 2026-12-02 M3: the hashed email goes only once the address is confirmed, and a
  // withdrawal reaches the account at once when signed in, else at the next sign-in in this browser.
  const CONFIRMED: Record<string, RegExp> = {
    en: /once you have confirmed your email address/,
    de: /nachdem Sie Ihre E-Mail-Adresse bestätigt haben/,
    es: /una vez que hayas confirmado tu correo electrónico/,
    fr: /une fois votre adresse e-mail confirmée/,
    tr: /e-posta adresinizi doğruladıktan sonra/,
    ja: /メールアドレスを確認された後/,
    ar: /بعد تأكيدكم بريدكم الإلكتروني/,
    pl: /po potwierdzeniu adresu e-mail/,
  };
  const NEXT_SIGN_IN: Record<string, RegExp> = {
    en: /immediately if you are signed in, otherwise the next time you sign in \(or create an account\) in this browser/,
    de: /sofort, wenn Sie angemeldet sind, sonst bei Ihrer nächsten Anmeldung \(oder Kontoerstellung\) in diesem Browser/,
    es: /de inmediato si has iniciado sesión y, si no, la próxima vez que inicies sesión \(o crees una cuenta\) en este navegador/,
    fr: /immédiatement si vous êtes connecté, sinon lors de votre prochaine connexion \(ou création de compte\) dans ce navigateur/,
    tr: /oturumunuz açıksa hemen, değilse bu tarayıcıda bir sonraki girişinizde \(veya hesap oluşturduğunuzda\)/,
    ja: /ログイン中であればすぐに、そうでなければ次にこのブラウザでログイン（またはアカウントを作成）した時点で/,
    ar: /فوراً إذا كنتم مسجّلي الدخول، وإلا فعند تسجيل دخولكم التالي \(أو إنشائكم حساباً\) من هذا المتصفح/,
    pl: /od razu, jeśli są Państwo zalogowani, a w przeciwnym razie przy następnym logowaniu \(lub założeniu konta\) w tej przeglądarce/,
  };

  it.each(LOCALES)("%s: the hashed email only after the address is confirmed; a withdrawal reaches the account at once or at the next sign-in here", (l) => {
    const t = JSON.stringify(LEGAL[l].docs.privacy);
    expect(t, l).toMatch(CONFIRMED[l]);
    expect(t, l).toMatch(NEXT_SIGN_IN[l]);
    const c = META_SETTINGS_COPY[l];
    expect(c.donePending.trim(), l).not.toBe("");
    expect(c.donePending, l).not.toBe(c.done);
  });

  // 2026-12-08: outside the EU/EEA, the UK, Switzerland and Türkiye the pixel runs without a prompt.
  // Every language says where we ask, what Meta gets without a prompt, the two browser signals and the opt-out.
  const QUOTE: Record<string, [string, string]> = { en: ["“", "”"], de: ["„", "“"], es: ["«", "»"], tr: ["“", "”"], fr: ["« ", " »"], ja: ["「", "」"], ar: ["«", "»"], pl: ["„", "”"] };
  const TURKEY: Record<string, RegExp> = { en: /Türkiye/, de: /Türkei/, es: /Turquía/, tr: /Türkiye ve Karadağ'da/, fr: /Turquie/, ja: /トルコ/, ar: /تركيا/, pl: /Turcji/ };
  const USA: Record<string, RegExp> = { en: /United States/, de: /USA/, es: /Estados Unidos/, tr: /Amerika Birleşik Devletleri/, fr: /États-Unis/, ja: /米国/, ar: /الولايات المتحدة/, pl: /Stanach Zjednoczonych/ };
  const LEGIT: Record<string, RegExp> = { en: /legitimate interests elsewhere, where only the pixel is used/, de: /sonst berechtigte Interessen, dort nur über das Pixel/, es: /interés legítimo en los demás países, donde solo se usa el píxel/, tr: /diğer ülkelerde meşru menfaate dayanır, yalnızca piksel kullanılır/, fr: /intérêt légitime ailleurs, où seul le pixel est utilisé/, ja: /それ以外の国では正当な利益に基づき、ピクセルのみを使用し/, ar: /المصلحة المشروعة في البلدان الأخرى، حيث يُستخدم البكسل وحده/, pl: /w pozostałych krajach prawnie uzasadniony interes, tam wyłącznie przez piksel/ };
  const OLD: Record<string, RegExp> = {
    en: /in every country; we ask first|only if you allow it:|only with your consent \(below\)/,
    de: /in jedem Land; wir fragen vorher|nur mit Ihrer Einwilligung \(siehe unten\)/,
    es: /en todos los países; te lo preguntamos antes|solo con tu consentimiento \(ver abajo\)/,
    tr: /her ülkede açık rızanıza dayanır|yalnızca izninizle yüklenir/,
    fr: /dans tous les pays ; nous vous le demandons d'abord|seulement avec votre consentement \(voir ci-dessous\)/,
    ja: /すべての国で同意に基づき|同意いただいた場合に限り読み込みます/,
    ar: /الموافقة في جميع البلدان؛ نسألكم أولاً|إلا بموافقتكم \(انظروا أدناه\)/,
    pl: /w każdym kraju; pytamy wcześniej|tylko za Państwa zgodą \(poniżej\)/,
  };

  it.each(LOCALES)("%s: where we ask first, what runs without a prompt, Global Privacy Control / Do Not Track and the opt-out button by its name", (l) => {
    const privacy = LEGAL[l].docs.privacy;
    const all = JSON.stringify(privacy);
    const s3 = JSON.stringify(privacy.sections[Number(META_CONSENT_PRIVACY_SECTION.slice(1)) - 1].blocks);
    expect(s3, l).toMatch(TURKEY[l]);
    expect(s3, l).toMatch(USA[l]);
    expect(s3, l).toContain("Global Privacy Control");
    expect(s3, l).toContain("Do Not Track");
    // The button is named as the privacy page shows it, in the cookies section (above it) and in the rights section.
    const [open, close] = QUOTE[l];
    const named = `${open}${META_SETTINGS_COPY[l].optOut}${close}`;
    expect(all.split(named).length - 1, l).toBe(2);
    expect(s3, l).toContain(named);
    expect(all, l).toMatch(LEGIT[l]);
    expect(all, l).not.toMatch(OLD[l]);
  });

  // 2026-12-08 (review): Montenegro is asked first too; a decline is kept until the site data is cleared; and
  // the pixel's requests carry the IP address and the referring page, so the list of what Meta receives names both.
  const MONTENEGRO: Record<string, RegExp> = { en: /Türkiye and Montenegro, and wherever/, de: /in der Türkei und in Montenegro sowie/, es: /Turquía y Montenegro, y siempre/, tr: /Türkiye ve Karadağ'da ve bulunduğunuz/, fr: /en Turquie et au Monténégro, et chaque fois/, ja: /トルコ、モンテネグロ、および/, ar: /وتركيا والجبل الأسود، وكلما/, pl: /Turcji i Czarnogórze oraz zawsze/ };
  const RECEIVES: Record<string, string> = {
    en: "your browser's user agent, your IP address and the address of the page you came from",
    de: "User-Agent Ihres Browsers, Ihre IP-Adresse und die Adresse der Seite, von der Sie kommen",
    es: "el agente de usuario de tu navegador, tu dirección IP y la dirección de la página desde la que llegas",
    tr: "tarayıcınızın kullanıcı aracısı, IP adresiniz ve geldiğiniz sayfanın adresi",
    fr: "l'agent utilisateur de votre navigateur, votre adresse IP et l'adresse de la page d'où vous venez",
    ja: "ブラウザのユーザーエージェント、IPアドレス、直前に閲覧されていたページのアドレス",
    ar: "ووكيل المستخدم الخاص بمتصفحكم وعنوان IP الخاص بكم وعنوان الصفحة التي جئتم منها",
    pl: "identyfikator przeglądarki (user agent), Państwa adres IP i adres strony, z której Państwo przyszli",
  };
  // The same three items in the sentence about visits without a prompt (other case endings in de and pl).
  const RECEIVES_NO_PROMPT: Record<string, string> = {
    en: "with Meta's identifiers, your browser's user agent, your IP address and the address of the page you came from.",
    de: "mit Metas Kennungen, dem User-Agent Ihres Browsers, Ihrer IP-Adresse und der Adresse der Seite, von der Sie kommen.",
    es: "con los identificadores de Meta, el agente de usuario de tu navegador, tu dirección IP y la dirección de la página desde la que llegas.",
    tr: "Meta kimlikleri, tarayıcınızın kullanıcı aracısı, IP adresiniz ve geldiğiniz sayfanın adresiyle birlikte.",
    fr: "avec les identifiants de Meta, l'agent utilisateur de votre navigateur, votre adresse IP et l'adresse de la page d'où vous venez.",
    ja: "MetaのID、ブラウザのユーザーエージェント、IPアドレス、直前に閲覧されていたページのアドレスです。",
    ar: "مع معرّفات Meta ووكيل المستخدم الخاص بمتصفحكم وعنوان IP الخاص بكم وعنوان الصفحة التي جئتم منها.",
    pl: "wraz z identyfikatorami Meta, identyfikatorem przeglądarki (user agent), Państwa adresem IP i adresem strony, z której Państwo przyszli.",
  };
  const DECLINE_KEPT: Record<string, [RegExp, RegExp]> = {
    en: [/for 180 days if you allow it, and until you clear this site's data in that browser if you decline\./, /for 180 days if you allowed it, and until you clear this site's data if you declined;/],
    de: [/eine Zustimmung 180 Tage, eine Ablehnung, bis Sie die Daten dieser Website in diesem Browser löschen\./, /\(eine Zustimmung 180 Tage, eine Ablehnung, bis Sie die Daten dieser Website löschen\);/],
    es: [/180 días si aceptas y, si rechazas, hasta que borres los datos de este sitio en ese navegador\./, /180 días si aceptaste y, si rechazaste, hasta que borres los datos de este sitio;/],
    tr: [/izin verirseniz 180 gün, reddederseniz o tarayıcıda bu sitenin verilerini silene kadar\./, /\(izin verdiyseniz 180 gün, reddettiyseniz bu sitenin verilerini silene kadar\);/],
    fr: [/180 jours si vous acceptez et, si vous refusez, jusqu'à ce que vous effaciez les données de ce site dans ce navigateur\./, /180 jours si vous avez accepté et, si vous avez refusé, jusqu'à ce que vous effaciez les données de ce site ;/],
    ja: [/許可された場合は180日間、拒否された場合はそのブラウザでこのサイトのデータを消去されるまでです。/, /（許可された場合は180日間、拒否された場合はこのサイトのデータを消去されるまで）。/],
    ar: [/لمدة 180 يوماً إذا وافقتم، وإذا رفضتم فإلى أن تمسحوا بيانات هذا الموقع في ذلك المتصفح\./, /180 يوماً إذا وافقتم، وإذا رفضتم فإلى أن تمسحوا بيانات هذا الموقع؛/],
    pl: [/zgodę na 180 dni, a odmowę do czasu usunięcia danych tej witryny w tej przeglądarce\./, /\(zgoda 180 dni, a odmowa do czasu usunięcia danych tej witryny\);/],
  };
  const OLD_180: Record<string, RegExp> = {
    en: /browser storage for 180 days\.|stays in this browser for 180 days;/,
    de: /merken wir uns 180 Tage im Browserspeicher|bleibt 180 Tage in diesem Browser;/,
    es: /respuesta durante 180 días en el almacenamiento|se guarda 180 días en este navegador;/,
    tr: /depolamasında 180 gün hatırlarız|bu tarayıcıda 180 gün kalır;/,
    fr: /votre réponse 180 jours dans le stockage|reste 180 jours dans ce navigateur/,
    ja: /ブラウザストレージに180日間記憶します|このブラウザに180日間保存されます/,
    ar: /إجابتكم لمدة 180 يوماً في تخزين|في هذا المتصفح 180 يوماً؛/,
    pl: /zapamiętujemy na 180 dni w pamięci|pozostaje w tej przeglądarce 180 dni;/,
  };

  it.each(LOCALES)("%s: Montenegro is asked first, a decline is kept until the site data is cleared, and Meta's list names the IP address and the referring page", (l) => {
    const privacy = LEGAL[l].docs.privacy;
    const all = JSON.stringify(privacy);
    const s3 = JSON.stringify(privacy.sections[Number(META_CONSENT_PRIVACY_SECTION.slice(1)) - 1].blocks);
    expect(s3, l).toMatch(MONTENEGRO[l]);
    // Once in the list for visits with consent, once in the sentence for visits without a prompt.
    expect(all.split(RECEIVES[l]).length - 1, l).toBe(l === "de" || l === "pl" ? 1 : 2);
    expect(all.split(RECEIVES_NO_PROMPT[l]).length - 1, l).toBe(1);
    expect(s3, l).toMatch(DECLINE_KEPT[l][0]);
    expect(all, l).toMatch(DECLINE_KEPT[l][1]);
    expect(all, l).not.toMatch(OLD_180[l]);
  });

  it("English: without a prompt Meta gets the pixel's browser events only, nothing from our server and no email in any form", () => {
    const t = JSON.stringify(LEGAL.en.docs.privacy);
    expect(t).toContain("In every other country (for example the United States) Meta's script (from connect.facebook.net) loads without a prompt on our public pages, never in the clinic app");
    expect(t).toContain("nothing from our server, and never your email address, not even hashed");
    expect(t).toContain("Nothing is then sent from our server: no payment, and no email address in any form.");
    expect(t).toContain("your browser remembers the ad visit for 90 days");
    expect(t).toContain("that is how you object to this processing");
  });

  it("Turkish: the transfer abroad rests on explicit consent (KVKK md. 9)", () => {
    const t = JSON.stringify(LEGAL.tr.docs.privacy);
    expect(t).toMatch(/KVKK md\. 9 uyarınca açık rızanıza dayanır/);
  });
});

describe("CSP: Meta hosts only when the pixel is configured", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function csp(): Promise<string> {
    const { default: config } = await import("../../../next.config");
    const rules = await config.headers!();
    const h = rules.find((r) => r.source === "/(.*)")!.headers.find((x) => x.key === "Content-Security-Policy")!;
    return h.value;
  }

  it("unset: no Meta or Facebook host anywhere in the policy", async () => {
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "");
    expect(await csp()).not.toMatch(/facebook/);
  });

  it("set: connect.facebook.net for scripts, www.facebook.com for the beacon (img + connect), nothing broader", async () => {
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "123456789012345");
    const v = await csp();
    const dir = (name: string) => v.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";
    expect(dir("script-src")).toContain(" https://connect.facebook.net");
    expect(dir("img-src")).toContain(" https://www.facebook.com");
    expect(dir("connect-src")).toContain(" https://www.facebook.com");
    expect(v).not.toMatch(/\*\.facebook|facebook\.net[^ ;]*\*|graph\.facebook\.com/);
    expect(dir("frame-src")).not.toMatch(/facebook/);
    expect((v.match(/facebook/g) ?? []).length).toBe(3);
  });
});
