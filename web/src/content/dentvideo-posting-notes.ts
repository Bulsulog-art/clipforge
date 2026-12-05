import type { Locale } from "./dentvideo-locales";

/**
 * Three lines for the moment a video is shared (the app's "Post it" and the
 * email's /post page), from the first-customer audit of 2026-12-05:
 *
 *   batch               the whole week can go up in one sitting and be scheduled
 *   aiLabel             the narration is a synthetic voice and some background
 *                       images are generated (worker dentvid/backgrounds): turn the AI label on
 *                       where the platform requires one (the landing said so; the
 *                       share screen did not)
 *   whatsappInformOnly  the last WhatsApp Status step for a clinic in Türkiye,
 *                       whatever the app's language: there a post may inform but
 *                       not invite viewers to book or to contact the clinic
 *                       (RG 33075; worker dental/closing-line.ts TR_STEERING), so
 *                       "add a line such as Questions? Message us." is not offered
 *
 * No menu item is named: Instagram's and TikTok's own help pages could not be
 * read to check the names, and they differ by account type and app version.
 *
 * Server-only: the page passes its own language's three lines to
 * components/dentvid/posting-notes.tsx, so the table stays out of the app's
 * browser bundle (client-bundle.test.ts).
 */
export type PostingNotesText = { batch: string; aiLabel: string; whatsappInformOnly: string };

export const POSTING_NOTES: Record<Locale, PostingNotesText> = {
  en: {
    batch: "Short on time? If Instagram or TikTok offers scheduling for your account, you can upload the whole week's videos in one sitting: set each one to the day and time we suggest, and they go out by themselves through the week.",
    aiLabel: "The narration is a synthetic voice, and some background images are AI-generated. Where the platform requires an AI label, turn it on before you share.",
    whatsappInformOnly: "Send it as it is. In Türkiye, do not add a line that invites viewers to book or to contact the clinic.",
  },
  de: {
    batch: "Wenig Zeit? Bietet Instagram oder TikTok für Ihr Konto eine Planungsfunktion an, können Sie die Videos der Woche in einem Zug hochladen: Legen Sie für jedes Video den vorgeschlagenen Tag und die Uhrzeit fest, dann erscheinen sie im Lauf der Woche von selbst.",
    aiLabel: "Die Sprecherstimme ist synthetisch, und ein Teil der Hintergrundbilder ist KI-generiert. Verlangt die Plattform eine KI-Kennzeichnung, schalten Sie sie vor dem Teilen ein.",
    whatsappInformOnly: "Senden Sie das Video ohne Zusatz. Fügen Sie in der Türkei keine Zeile hinzu, die zur Terminbuchung oder zur Kontaktaufnahme mit der Praxis auffordert.",
  },
  es: {
    batch: "¿Poco tiempo? Si Instagram o TikTok ofrecen programación para tu cuenta, puedes subir de una vez los vídeos de toda la semana: programa cada uno para el día y la hora que sugerimos y se publicarán solos durante la semana.",
    aiLabel: "La narración es una voz sintética y algunas imágenes de fondo están generadas con IA. Si la plataforma exige una etiqueta de IA, actívala antes de compartir.",
    whatsappInformOnly: "Envíalo tal cual. En Turquía no añadas ninguna frase que invite a pedir cita o a contactar con la clínica.",
  },
  tr: {
    batch: "Vaktiniz az mı? Instagram ya da TikTok hesabınızda planlama seçeneği varsa haftanın videolarını tek oturuşta yükleyebilirsiniz: her videoyu önerdiğimiz gün ve saate ayarlayın; hafta boyunca kendiliğinden yayımlanır.",
    aiLabel: "Seslendirme sentetik bir sestir, arka plan görsellerinin bir kısmı da yapay zekâ ile üretilmiştir. Platform yapay zekâ etiketi istiyorsa paylaşmadan önce etiketi açın.",
    whatsappInformOnly: "Olduğu gibi gönderin. Yanına randevuya ya da kliniğe çağıran bir not eklemeyin.",
  },
  fr: {
    batch: "Peu de temps ? Si Instagram ou TikTok propose la programmation pour votre compte, vous pouvez importer les vidéos de la semaine en une seule fois : programmez chacune au jour et à l'heure que nous suggérons, et elles seront publiées d'elles-mêmes au fil de la semaine.",
    aiLabel: "La narration est une voix de synthèse, et certaines images d'arrière-plan sont générées par IA. Si la plateforme exige une étiquette IA, activez-la avant de partager.",
    whatsappInformOnly: "Envoyez-la telle quelle. En Turquie, n'ajoutez aucune phrase invitant à prendre rendez-vous ou à contacter le cabinet.",
  },
  ja: {
    batch: "お時間がないときは、InstagramやTikTokでお使いのアカウントに予約投稿の機能があれば、1週間分の動画をまとめてアップロードできます。各動画をおすすめの曜日と時刻に設定しておくと、その週のうちに自動で公開されます。",
    aiLabel: "ナレーションは合成音声で、背景画像の一部はAIで生成したものです。プラットフォームがAIラベルを求めている場合は、投稿前にオンにしてください。",
    whatsappInformOnly: "そのまま送信します。トルコでは、予約や医院への連絡を促す一言を添えないでください。",
  },
  ar: {
    batch: "وقتكم ضيق؟ إذا كان إنستغرام أو تيك توك يتيح جدولة النشر لحسابكم، يمكنكم رفع فيديوهات الأسبوع كلها في جلسة واحدة: اضبطوا كل فيديو على اليوم والوقت اللذين نقترحهما، وسيُنشر تلقائياً خلال الأسبوع.",
    aiLabel: "التعليق الصوتي صوت اصطناعي، وبعض صور الخلفية مولَّدة بالذكاء الاصطناعي. إذا كانت المنصة تشترط وسم الذكاء الاصطناعي، ففعّلوه قبل النشر.",
    whatsappInformOnly: "أرسلوه كما هو. في تركيا لا تضيفوا سطراً يدعو المشاهدين إلى حجز موعد أو التواصل مع العيادة.",
  },
  pl: {
    batch: "Mało czasu? Jeśli Instagram lub TikTok udostępnia Państwa kontu planowanie publikacji, filmy z całego tygodnia można wgrać za jednym razem: wystarczy ustawić każdy film na proponowany przez nas dzień i godzinę, a opublikują się same w ciągu tygodnia.",
    aiLabel: "Narracja to głos syntetyczny, a część obrazów w tle została wygenerowana przez AI. Jeśli platforma wymaga oznaczenia treści AI, należy je włączyć przed publikacją.",
    whatsappInformOnly: "Wysłać bez dopisku. W Turcji nie należy dodawać zdania zachęcającego do umówienia wizyty lub kontaktu z gabinetem.",
  },
};

export const postingNotes = (locale: string): PostingNotesText => (Object.hasOwn(POSTING_NOTES, locale) ? POSTING_NOTES[locale as Locale] : POSTING_NOTES.en);
