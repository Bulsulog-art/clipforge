/**
 * Copy for the activation sequence (a clinic that set up but has not paid)
 * and for paying clinics (weekly posting nudge, monthly summary, the one-tap
 * approve page). One entry per site language, same shape and placeholders
 * (lifecycle-copy.test.ts). Merged into LIFECYCLE_COPY.
 *
 *   start       day 0   finish your preview
 *   sample      day 1   here is your clinic's sample (the preview's own titles)
 *   objections  day 3   answers to the three common objections (the last one)
 *
 * Honest by rule: only what the product does and the site already says
 * (software-checked videos, nothing published without approval, usually within an hour,
 * every Monday, monthly and cancel anytime). No free trial, no discount, no
 * invented deadline or scarcity. The "why us" lines are the ones reviewed for
 * the earlier reminders.
 *
 * Placeholders: {clinic} {from} {n} {total} {month} {days} {post} {mark}.
 * {post} and {mark} are the app's own button labels ("Post it", "Mark as
 * posted" in dentvideo-app.ts), filled in by lifecycle-email.ts.
 *
 * The weekly nudge and the monthly summary count what went out from
 * dentvid_items.posted_at (the "posted" tick), so their wording speaks of
 * videos shared or marked as posted, never of sharing "from the app".
 */
export type SequenceCopy = {
  start: { subject: string; preheader: string; title: string; body: string; next: string; button: string };
  sample: { subject: string; preheader: string; title: string; intro: string; outro: string; whyUs: string; button: string };
  objections: { subject: string; preheader: string; title: string; intro: string; qa: { q: string; a: string }[]; button: string };
  /** `lead` opens the list once ("In your library this week:"); `approved` and `pending` are its lines, right for any {n} (1 too). */
  notPosted: { subject: string; preheader: string; title: string; lead: string; approved: string; pending: string; how: string; gentle: string; button: string; footer: string };
  monthly: {
    subject: string;
    preheader: string;
    /** The inbox preview when the ticks cannot be counted (before 0012) and the summary shows only the first two numbers. */
    preheaderMadeApproved: string;
    title: string;
    intro: string;
    made: string;
    approved: string;
    /** The third number: approved videos ticked as posted. It counts the ticks, so it says so. */
    posted: string;
    /** Under the numbers when some were posted: {n} of {total} approved. */
    postedLine: string;
    sharedNone: string;
    sharedSome: string;
    button: string;
    footer: string;
  };
  approvePage: {
    confirmTitle: string;
    confirmBody: string;
    confirmButton: string;
    watchFirst: string;
    doneTitle: string;
    doneBody: string;
    nothingTitle: string;
    nothingBody: string;
    invalidTitle: string;
    invalidBody: string;
    errorTitle: string;
    errorBody: string;
    open: string;
  };
};

export const SEQUENCE_COPY: Record<string, SequenceCopy> = {
  en: {
    start: {
      subject: "Your clinic's video preview is saved",
      preheader: "Pick up where you left off: your branded videos are one tap away.",
      title: "Your preview is waiting",
      body: "You've set up {clinic} on DentVideo. Your preview is saved: short patient-education videos with your logo and colors, about the services you entered.",
      next: "Watch them, and if you like what you see, choose a plan. Your first week of videos is then usually ready within an hour.",
      button: "Finish my preview",
    },
    sample: {
      subject: "Your clinic's sample videos",
      preheader: "With your logo and colors, about the services you offer.",
      title: "Your sample videos",
      intro: "These are the videos in {clinic}'s preview, each with your logo and colors:",
      outro: "Every week you would get new videos like these, about your services, in your language.",
      whyUs: "Every video gets a software-assisted check for clinical accuracy and health-advertising rules; the final say is yours, and nothing is published until you approve it.",
      button: "Watch my sample videos",
    },
    objections: {
      subject: "Three questions dentists ask us",
      preheader: "Accuracy, time and cost: short answers.",
      title: "Three questions before you start",
      intro: "If something is holding you back, it is probably one of these.",
      qa: [
        { q: "Is the content accurate, and is it allowed?", a: "Software checks each video for clinical accuracy and health-advertising rules before you see it. It is an automated check, not legal advice: the final say is yours, and nothing is published until you approve it." },
        { q: "I don't have time for another tool.", a: "We write, narrate and caption every video, and software checks each one. New ones arrive every Monday; you only watch, approve and tap “{post}”." },
        { q: "What does it cost, and am I tied in?", a: "Plans start at {from}/month. Monthly, cancel anytime." },
      ],
      button: "Choose a plan",
    },
    notPosted: {
      subject: "Your videos for this week are waiting",
      preheader: "Posting one is quick.",
      title: "This week's videos are waiting",
      lead: "In your library this week:",
      approved: "{n} approved and ready to post",
      pending: "{n} waiting for your OK",
      how: "Posting is quick: tap “{post}” on a video, save it with its caption in one tap, then paste the caption into your post.",
      gentle: "Just a gentle reminder in case the week got busy. If you have already posted, thank you, and please ignore this email.",
      button: "Open this week's videos",
      footer: "You get this email because your clinic uses DentVideo. We send it at most once a week, and only when none of this week's videos has been shared or marked as posted.",
    },
    monthly: {
      subject: "Your DentVideo month: {month}",
      preheader: "What was made, approved and posted last month.",
      preheaderMadeApproved: "What was made and approved last month.",
      title: "{month} at a glance",
      intro: "Here is what DentVideo made for {clinic} last month.",
      made: "videos made",
      approved: "approved",
      posted: "marked as posted",
      postedLine: "Approved videos marked as posted: {n} of {total}.",
      sharedNone: "We haven't seen any marked as posted yet. If you did post some, tap “{mark}” on them in the app so this summary counts them. Patients only see the videos you post, and one a week is a good start.",
      sharedSome: "Thank you for posting. New videos arrive every Monday.",
      button: "Open my library",
      footer: "You get this summary once a month because your clinic uses DentVideo.",
    },
    approvePage: {
      confirmTitle: "Approve these videos?",
      confirmBody: "They are made and software-checked; the final say is yours. Approving marks them ready to post; nothing is posted for you.",
      confirmButton: "Approve all",
      watchFirst: "Watch them in the app first",
      doneTitle: "Approved",
      doneBody: "The videos are in your library, ready to share whenever you like.",
      nothingTitle: "Nothing left to approve",
      nothingBody: "These videos are already approved, or none are waiting. You'll find them all in your library.",
      invalidTitle: "This link has expired",
      invalidBody: "Approve links work for {days} days. You can approve the videos in your library.",
      errorTitle: "That didn't save",
      errorBody: "Please try again in a minute, or approve the videos in your library.",
      open: "Open my library",
    },
  },
  de: {
    start: {
      subject: "Ihre Videovorschau ist gespeichert",
      preheader: "Machen Sie dort weiter, wo Sie aufgehört haben: Ihre Praxisvideos sind nur einen Klick entfernt.",
      title: "Ihre Vorschau wartet auf Sie",
      body: "Sie haben {clinic} bei DentVideo eingerichtet. Ihre Vorschau ist gespeichert: kurze Aufklärungsvideos mit Ihrem Logo und Ihren Farben, zu den Leistungen, die Sie angegeben haben.",
      next: "Sehen Sie sie sich an. Wenn sie Ihnen gefallen, wählen Sie einen Tarif. Die Videos Ihrer ersten Woche entstehen dann meist innerhalb einer Stunde.",
      button: "Vorschau fertig ansehen",
    },
    sample: {
      subject: "Die Beispielvideos für Ihre Praxis",
      preheader: "Mit Ihrem Logo, in Ihren Farben und zu den Leistungen, die Sie anbieten.",
      title: "Ihre Beispielvideos",
      intro: "Diese Videos sind in der Vorschau von {clinic}, jedes mit Ihrem Logo und Ihren Farben:",
      outro: "Jede Woche bekämen Sie neue Videos wie diese: zu Ihren Leistungen und in Ihrer Sprache.",
      whyUs: "Jedes Video wird softwaregestützt auf fachliche Richtigkeit und Heilmittelwerberecht geprüft; das letzte Wort haben Sie, und nichts wird ohne Ihre Freigabe veröffentlicht.",
      button: "Beispielvideos ansehen",
    },
    objections: {
      subject: "Drei Fragen, die Zahnärzte uns stellen",
      preheader: "Richtigkeit, Zeit und Kosten: kurz beantwortet.",
      title: "Drei Fragen vor dem Start",
      intro: "Falls Sie noch zögern, liegt es meist an einer dieser Fragen.",
      qa: [
        { q: "Sind die Inhalte korrekt und überhaupt erlaubt?", a: "Jedes Video wird softwaregestützt auf fachliche Richtigkeit und Heilmittelwerberecht geprüft, bevor Sie es sehen. Das ist eine automatische Prüfung, keine Rechtsberatung: Das letzte Wort haben Sie, und ohne Ihre Freigabe wird nichts veröffentlicht." },
        { q: "Ich habe keine Zeit für noch ein Tool.", a: "Wir schreiben, vertonen und untertiteln jedes Video, und jedes wird softwaregestützt geprüft. Jeden Montag kommen neue; Sie sehen sie nur an, geben sie frei und tippen auf „{post}“." },
        { q: "Was kostet es, und binde ich mich?", a: "Tarife ab {from}/Monat. Monatlich, jederzeit kündbar." },
      ],
      button: "Tarif wählen",
    },
    notPosted: {
      subject: "Ihre Videos für diese Woche warten",
      preheader: "Ein Video zu posten geht schnell.",
      title: "Die Videos dieser Woche warten",
      lead: "Diese Woche in Ihrer Bibliothek:",
      approved: "{n} freigegeben und bereit zum Posten",
      pending: "{n} noch nicht freigegeben",
      how: "Posten geht schnell: bei einem Video auf „{post}“ tippen, Video und Bildunterschrift mit einem Tippen sichern und den Text in Ihren Beitrag einfügen.",
      gentle: "Nur eine freundliche Erinnerung, falls die Woche voll war. Wenn Sie schon gepostet haben, vielen Dank. Dann ignorieren Sie diese E-Mail bitte.",
      button: "Videos dieser Woche öffnen",
      footer: "Sie erhalten diese E-Mail, weil Ihre Praxis DentVideo nutzt. Wir schicken sie höchstens einmal pro Woche und nur, wenn noch keines der Videos dieser Woche geteilt oder als gepostet markiert wurde.",
    },
    monthly: {
      subject: "Ihr DentVideo-Monat: {month}",
      preheader: "Was im letzten Monat erstellt, freigegeben und gepostet wurde.",
      preheaderMadeApproved: "Was im letzten Monat erstellt und freigegeben wurde.",
      title: "{month} auf einen Blick",
      intro: "Das hat DentVideo im letzten Monat für {clinic} erstellt.",
      made: "Videos erstellt",
      approved: "freigegeben",
      posted: "als gepostet markiert",
      postedLine: "Freigegebene Videos, die als gepostet markiert sind: {n} von {total}.",
      sharedNone: "Bisher ist keines als gepostet markiert. Falls Sie schon gepostet haben, tippen Sie in der App bei diesen Videos auf „{mark}“, dann zählt diese Übersicht sie mit. Patientinnen und Patienten sehen nur, was Sie posten, und ein Video pro Woche ist ein guter Anfang.",
      sharedSome: "Danke fürs Posten. Jeden Montag kommen neue Videos.",
      button: "Meine Bibliothek öffnen",
      footer: "Sie erhalten diese Übersicht einmal im Monat, weil Ihre Praxis DentVideo nutzt.",
    },
    approvePage: {
      confirmTitle: "Diese Videos freigeben?",
      confirmBody: "Sie sind erstellt und softwaregestützt geprüft; das letzte Wort haben Sie. Mit der Freigabe sind sie bereit zum Posten. Wir posten nichts für Sie.",
      confirmButton: "Alle freigeben",
      watchFirst: "Erst in der App ansehen",
      doneTitle: "Freigegeben",
      doneBody: "Die Videos liegen in Ihrer Bibliothek, bereit zum Teilen, wann immer Sie möchten.",
      nothingTitle: "Nichts mehr freizugeben",
      nothingBody: "Diese Videos sind bereits freigegeben, oder es wartet keines. Alle finden Sie in Ihrer Bibliothek.",
      invalidTitle: "Dieser Link ist abgelaufen",
      invalidBody: "Freigabe-Links gelten {days} Tage. Sie können die Videos in Ihrer Bibliothek freigeben.",
      errorTitle: "Das hat nicht geklappt",
      errorBody: "Bitte versuchen Sie es in einer Minute erneut, oder geben Sie die Videos in Ihrer Bibliothek frei.",
      open: "Meine Bibliothek öffnen",
    },
  },
  es: {
    start: {
      subject: "La vista previa de tu clínica está guardada",
      preheader: "Retoma donde lo dejaste: tus vídeos con tu marca, a un toque.",
      title: "Tu vista previa te espera",
      body: "Has configurado {clinic} en DentVideo. Tu vista previa está guardada: vídeos cortos de educación para pacientes, con tu logo y tus colores, sobre los servicios que indicaste.",
      next: "Míralos y, si te gustan, elige un plan. Tu primera semana de vídeos suele estar lista en menos de una hora.",
      button: "Terminar mi vista previa",
    },
    sample: {
      subject: "Los vídeos de muestra de tu clínica",
      preheader: "Con tu logo y tus colores, sobre los servicios que ofreces.",
      title: "Tus vídeos de muestra",
      intro: "Estos son los vídeos de la vista previa de {clinic}, cada uno con tu logo y tus colores:",
      outro: "Cada semana recibirías vídeos nuevos como estos, sobre tus servicios y en tu idioma.",
      whyUs: "Un software revisa cada vídeo en precisión clínica y normas de publicidad sanitaria; la última palabra es tuya y no se publica nada sin tu aprobación.",
      button: "Ver mis vídeos de muestra",
    },
    objections: {
      subject: "Tres preguntas que nos hacen los dentistas",
      preheader: "Precisión, tiempo y precio: respuestas breves.",
      title: "Tres preguntas antes de empezar",
      intro: "Si algo te frena, seguramente es una de estas.",
      qa: [
        { q: "¿El contenido es correcto? ¿Está permitido?", a: "Un software revisa cada vídeo en precisión clínica y normas de publicidad sanitaria antes de que lo veas. Es una revisión automática, no asesoría legal: la última palabra es tuya y no se publica nada sin tu aprobación." },
        { q: "No tengo tiempo para otra herramienta.", a: "Nosotros escribimos, narramos y subtitulamos cada vídeo, y un software revisa cada uno. Cada lunes llegan nuevos; tú solo los ves, los apruebas y tocas «{post}»." },
        { q: "¿Cuánto cuesta? ¿Hay permanencia?", a: "Planes desde {from}/mes. Mensual, cancela cuando quieras." },
      ],
      button: "Elegir un plan",
    },
    notPosted: {
      subject: "Tus vídeos de esta semana te esperan",
      preheader: "Publicar uno es rápido.",
      title: "Los vídeos de esta semana te esperan",
      lead: "Esta semana en tu biblioteca:",
      approved: "Aprobados y listos para publicar: {n}",
      pending: "Pendientes de tu aprobación: {n}",
      how: "Publicar es rápido: toca «{post}» en un vídeo, guárdalo con su texto en un solo toque y pega el texto en tu publicación.",
      gentle: "Solo un recordatorio amable por si la semana se complicó. Si ya has publicado, gracias: puedes ignorar este correo.",
      button: "Abrir los vídeos de esta semana",
      footer: "Recibes este correo porque tu clínica usa DentVideo. Lo enviamos como máximo una vez por semana y solo si ninguno de los vídeos de esta semana se ha compartido ni marcado como publicado.",
    },
    monthly: {
      subject: "Tu mes con DentVideo: {month}",
      preheader: "Lo que se creó, aprobó y publicó el mes pasado.",
      preheaderMadeApproved: "Lo que se creó y aprobó el mes pasado.",
      title: "{month} en resumen",
      intro: "Esto es lo que DentVideo creó el mes pasado para {clinic}.",
      made: "vídeos creados",
      approved: "aprobados",
      posted: "marcados como publicados",
      postedLine: "Vídeos aprobados marcados como publicados: {n} de {total}.",
      sharedNone: "Todavía no hay ninguno marcado como publicado. Si ya publicaste alguno, toca «{mark}» en la app para que este resumen lo cuente. Los pacientes solo ven lo que publicas: uno por semana es un buen comienzo.",
      sharedSome: "Gracias por publicar. Cada lunes llegan vídeos nuevos.",
      button: "Abrir mi biblioteca",
      footer: "Recibes este resumen una vez al mes porque tu clínica usa DentVideo.",
    },
    approvePage: {
      confirmTitle: "¿Aprobar estos vídeos?",
      confirmBody: "Están hechos y revisados por software; la última palabra es tuya. Al aprobarlos quedan listos para publicar; no publicamos nada por ti.",
      confirmButton: "Aprobar todos",
      watchFirst: "Verlos antes en la app",
      doneTitle: "Aprobados",
      doneBody: "Los vídeos están en tu biblioteca, listos para compartir cuando quieras.",
      nothingTitle: "No queda nada por aprobar",
      nothingBody: "Estos vídeos ya están aprobados o no hay ninguno pendiente. Los tienes todos en tu biblioteca.",
      invalidTitle: "Este enlace ha caducado",
      invalidBody: "Los enlaces de aprobación duran {days} días. Puedes aprobar los vídeos en tu biblioteca.",
      errorTitle: "No se ha podido guardar",
      errorBody: "Inténtalo de nuevo en un minuto o aprueba los vídeos en tu biblioteca.",
      open: "Abrir mi biblioteca",
    },
  },
  tr: {
    start: {
      subject: "Kliniğinizin video önizlemesi kaydedildi",
      preheader: "Kaldığınız yerden devam edin: kliniğinize özel videolar bir dokunuş uzağınızda.",
      title: "Önizlemeniz sizi bekliyor",
      body: "{clinic} için DentVideo kurulumunu yaptınız. Önizlemeniz kayıtlı: girdiğiniz hizmetlere göre hazırlanmış, logonuz ve renklerinizle kısa hasta bilgilendirme videoları.",
      next: "Videoları izleyin; beğenirseniz bir plan seçin. İlk haftanızın videoları ardından genellikle bir saat içinde hazırlanır.",
      button: "Önizlememi tamamla",
    },
    sample: {
      subject: "Kliniğinize özel örnek videolar",
      preheader: "Logonuz ve renklerinizle, sunduğunuz hizmetler hakkında.",
      title: "Örnek videolarınız",
      intro: "{clinic} önizlemesindeki videolar şunlar; her biri logonuz ve renklerinizle:",
      outro: "Her hafta, hizmetleriniz hakkında ve kendi dilinizde bunlar gibi yeni videolar alırsınız.",
      whyUs: "Her video klinik doğruluk ve sağlık tanıtım kurallarına göre yazılımla kontrol edilir; son karar sizindir ve siz onaylamadan hiçbir şey yayımlanmaz.",
      button: "Örnek videolarımı izle",
    },
    objections: {
      subject: "Diş hekimlerinin bize sorduğu üç soru",
      preheader: "Doğruluk, zaman ve ücret: kısa yanıtlar.",
      title: "Başlamadan önce sorulan üç soru",
      intro: "Sizi durduran bir şey varsa, büyük ihtimalle bunlardan biridir.",
      qa: [
        { q: "İçerik doğru mu, yayımlamakta sakınca var mı?", a: "Her video, siz görmeden önce klinik doğruluk ve sağlık tanıtım kurallarına göre yazılımla kontrol edilir. Bu otomatik bir kontroldür, hukuki danışmanlık değildir: son karar sizindir ve siz onaylamadan hiçbir şey yayımlanmaz." },
        { q: "Yeni bir araca ayıracak vaktim yok.", a: "Her videoyu biz yazar, seslendirir ve altyazılarız; her biri yazılımla kontrol edilir. Her pazartesi yenileri gelir; siz yalnızca izler, onaylar ve “{post}” düğmesine dokunursunuz." },
        { q: "Ücreti ne kadar, taahhüt var mı?", a: "Planlar aylık {from} ile başlar. Aylık, istediğiniz zaman iptal." },
      ],
      button: "Plan seçin",
    },
    notPosted: {
      subject: "Bu haftanın videoları sizi bekliyor",
      preheader: "Bir video paylaşmak hızlıdır.",
      title: "Bu haftanın videoları sizi bekliyor",
      lead: "Bu hafta kütüphanenizde:",
      approved: "Onaylanmış ve paylaşıma hazır {n} video",
      pending: "Onayınızı bekleyen {n} video",
      how: "Paylaşmak hızlıdır: bir videoda “{post}” düğmesine dokunun, videoyu açıklamasıyla birlikte tek dokunuşla kaydedin ve açıklamayı gönderinize yapıştırın.",
      gentle: "Hafta yoğun geçtiyse diye küçük bir hatırlatma. Zaten paylaştıysanız teşekkürler; bu e-postayı yok sayabilirsiniz.",
      button: "Bu haftanın videolarını aç",
      footer: "Bu e-postayı kliniğiniz DentVideo kullandığı için alıyorsunuz. Haftada en fazla bir kez ve yalnızca bu haftanın videolarından hiçbiri paylaşılmadıysa ve paylaşıldı olarak işaretlenmediyse göndeririz.",
    },
    monthly: {
      subject: "DentVideo ile geçen ay: {month}",
      preheader: "Geçen ay hazırlanan, onaylanan ve paylaşılan videolar.",
      preheaderMadeApproved: "Geçen ay hazırlanan ve onaylanan videolar.",
      title: "Bir bakışta {month}",
      intro: "Geçen ay DentVideo'nun {clinic} için hazırladıkları:",
      made: "hazırlanan video",
      approved: "onaylanan",
      posted: "paylaşıldı olarak işaretlenen",
      postedLine: "Onaylanan {total} videodan {n} tanesi paylaşıldı olarak işaretlendi.",
      sharedNone: "Henüz paylaşıldı olarak işaretlenmiş bir video görünmüyor. Paylaştıklarınız varsa uygulamada onlar için “{mark}” düğmesine dokunun, bu özet de onları saysın. Hastalarınız yalnızca paylaştığınız videoları görür; haftada bir video iyi bir başlangıçtır.",
      sharedSome: "Paylaştığınız için teşekkürler. Her pazartesi yeni videolar geliyor.",
      button: "Kütüphanemi aç",
      footer: "Bu özeti, kliniğiniz DentVideo kullandığı için ayda bir kez alıyorsunuz.",
    },
    approvePage: {
      confirmTitle: "Bu videolar onaylansın mı?",
      confirmBody: "Videolar hazırlandı ve yazılımla kontrol edildi; son karar sizindir. Onayladığınızda paylaşıma hazır olarak işaretlenir; sizin yerinize hiçbir şey paylaşılmaz.",
      confirmButton: "Tümünü onayla",
      watchFirst: "Önce uygulamada izleyin",
      doneTitle: "Onaylandı",
      doneBody: "Videolar kütüphanenizde; dilediğiniz zaman paylaşabilirsiniz.",
      nothingTitle: "Onaylanacak video kalmadı",
      nothingBody: "Bu videolar zaten onaylanmış ya da bekleyen video yok. Hepsi kütüphanenizde.",
      invalidTitle: "Bu bağlantının süresi doldu",
      invalidBody: "Onay bağlantıları {days} gün geçerlidir. Videoları kütüphanenizden onaylayabilirsiniz.",
      errorTitle: "Kaydedilemedi",
      errorBody: "Bir dakika sonra tekrar deneyin ya da videoları kütüphanenizden onaylayın.",
      open: "Kütüphanemi aç",
    },
  },
  fr: {
    start: {
      subject: "L'aperçu vidéo de votre cabinet est enregistré",
      preheader: "Reprenez où vous en étiez : vos vidéos à vos couleurs sont à portée de main.",
      title: "Votre aperçu vous attend",
      body: "Vous avez configuré {clinic} sur DentVideo. Votre aperçu est enregistré : de courtes vidéos d'information pour vos patients, avec votre logo et vos couleurs, sur les soins que vous avez indiqués.",
      next: "Regardez-les et, si elles vous plaisent, choisissez une formule. Votre première semaine de vidéos est ensuite prête en général en moins d'une heure.",
      button: "Terminer mon aperçu",
    },
    sample: {
      subject: "Les vidéos d'exemple de votre cabinet",
      preheader: "Avec votre logo et vos couleurs, sur les soins que vous proposez.",
      title: "Vos vidéos d'exemple",
      intro: "Voici les vidéos de l'aperçu de {clinic}, chacune avec votre logo et vos couleurs :",
      outro: "Chaque semaine, vous recevriez de nouvelles vidéos comme celles-ci, sur vos soins et dans votre langue.",
      whyUs: "Chaque vidéo est vérifiée par logiciel sur le plan clinique et au regard des règles de publicité en santé ; le dernier mot vous revient, et rien n'est publié sans votre accord.",
      button: "Voir mes vidéos d'exemple",
    },
    objections: {
      subject: "Trois questions que les dentistes nous posent",
      preheader: "Exactitude, temps et prix : des réponses courtes.",
      title: "Trois questions avant de commencer",
      intro: "Si quelque chose vous retient, c'est sans doute l'une de celles-ci.",
      qa: [
        { q: "Le contenu est-il exact, et autorisé ?", a: "Chaque vidéo est vérifiée par logiciel sur le plan clinique et au regard des règles de publicité en santé avant que vous ne la voyiez. C'est une vérification automatique, pas un conseil juridique : le dernier mot vous revient, et rien n'est publié sans votre accord." },
        { q: "Je n'ai pas le temps pour un outil de plus.", a: "Nous écrivons, mettons en voix et sous-titrons chaque vidéo, et un logiciel vérifie chacune. De nouvelles arrivent chaque lundi ; vous n'avez qu'à regarder, valider et toucher « {post} »." },
        { q: "Combien ça coûte, et y a-t-il un engagement ?", a: "Formules dès {from}/mois. Mensuel, résiliable à tout moment." },
      ],
      button: "Choisir une formule",
    },
    notPosted: {
      subject: "Vos vidéos de la semaine vous attendent",
      preheader: "En publier une ne prend qu'un instant.",
      title: "Les vidéos de la semaine vous attendent",
      lead: "Cette semaine dans votre bibliothèque :",
      approved: "Validées et prêtes à publier : {n}",
      pending: "En attente de votre validation : {n}",
      how: "Publier est rapide : touchez « {post} » sur une vidéo, enregistrez-la avec sa légende en une touche, puis collez la légende dans votre publication.",
      gentle: "Un simple rappel, au cas où la semaine aurait été chargée. Si vous avez déjà publié, merci, et ignorez cet e-mail.",
      button: "Ouvrir les vidéos de la semaine",
      footer: "Vous recevez cet e-mail car votre cabinet utilise DentVideo. Nous l'envoyons au plus une fois par semaine, et seulement si aucune vidéo de la semaine n'a été partagée ni marquée comme publiée.",
    },
    monthly: {
      subject: "Votre mois avec DentVideo : {month}",
      preheader: "Ce qui a été créé, validé et publié le mois dernier.",
      preheaderMadeApproved: "Ce qui a été créé et validé le mois dernier.",
      title: "{month} en bref",
      intro: "Voici ce que DentVideo a créé le mois dernier pour {clinic}.",
      made: "vidéos créées",
      approved: "validées",
      posted: "marquées comme publiées",
      postedLine: "Vidéos validées marquées comme publiées : {n} sur {total}.",
      sharedNone: "Aucune n'est encore marquée comme publiée. Si vous en avez publié, touchez « {mark} » dans l'application pour que ce récapitulatif les compte. Vos patients ne voient que ce que vous publiez : une par semaine, c'est un bon début.",
      sharedSome: "Merci de publier. De nouvelles vidéos arrivent chaque lundi.",
      button: "Ouvrir ma bibliothèque",
      footer: "Vous recevez ce récapitulatif une fois par mois car votre cabinet utilise DentVideo.",
    },
    approvePage: {
      confirmTitle: "Valider ces vidéos ?",
      confirmBody: "Elles sont réalisées et vérifiées par logiciel ; le dernier mot vous revient. Les valider les rend prêtes à publier ; nous ne publions rien à votre place.",
      confirmButton: "Tout valider",
      watchFirst: "Les regarder d'abord dans l'application",
      doneTitle: "Validées",
      doneBody: "Les vidéos sont dans votre bibliothèque, prêtes à être partagées quand vous le souhaitez.",
      nothingTitle: "Plus rien à valider",
      nothingBody: "Ces vidéos sont déjà validées, ou aucune n'est en attente. Elles sont toutes dans votre bibliothèque.",
      invalidTitle: "Ce lien a expiré",
      invalidBody: "Les liens de validation sont valables {days} jours. Vous pouvez valider les vidéos dans votre bibliothèque.",
      errorTitle: "L'enregistrement a échoué",
      errorBody: "Réessayez dans une minute, ou validez les vidéos dans votre bibliothèque.",
      open: "Ouvrir ma bibliothèque",
    },
  },
  ja: {
    start: {
      subject: "医院の動画プレビューを保存しています",
      preheader: "続きからご覧いただけます。医院オリジナルの動画はワンタップで開けます。",
      title: "プレビューをご用意しています",
      body: "{clinic} のDentVideo設定、ありがとうございます。プレビューは保存されています。ご入力いただいた診療内容に合わせた、ロゴと医院カラー入りの短い患者さん向け説明動画です。",
      next: "ご覧になって気に入っていただけたら、プランをお選びください。初週の動画は通常1時間以内に出来上がります。",
      button: "プレビューの続きを見る",
    },
    sample: {
      subject: "医院のサンプル動画をご覧ください",
      preheader: "ロゴと医院カラー入り。提供されている診療についての動画です。",
      title: "サンプル動画",
      intro: "{clinic} のプレビューには、次の動画が入っています（いずれもロゴと医院カラー入り）：",
      outro: "ご契約後は毎週、診療内容に合わせたこのような新しい動画を、ご希望の言語でお届けします。",
      whyUs: "すべての動画は臨床的な正確性と医療広告の観点からソフトウェアでチェックします。最終判断は先生が行い、承認されるまで何も公開されません。",
      button: "サンプル動画を見る",
    },
    objections: {
      subject: "歯科医院の先生からよくいただく3つのご質問",
      preheader: "正確性・お時間・料金について、簡単にお答えします。",
      title: "始める前によくいただく3つのご質問",
      intro: "導入を迷われている理由は、たいてい次のいずれかです。",
      qa: [
        { q: "内容は正確ですか？　広告として問題ありませんか？", a: "すべての動画は、先生がご覧になる前に臨床的な正確性と医療広告の観点からソフトウェアでチェックしています。自動チェックであり、法的助言ではありません。最終判断は先生が行い、承認されるまで何も公開されません。" },
        { q: "新しいツールに割く時間がありません。", a: "台本・ナレーション・字幕は私たちが用意し、各動画をソフトウェアでチェックします。毎週月曜日に新しい動画が届き、先生はご覧になって承認し、「{post}」をタップするだけです。" },
        { q: "料金は？　契約期間の縛りはありますか？", a: "プランは月額{from}からご用意しています。月単位の契約で、いつでも解約できます。" },
      ],
      button: "プランを選ぶ",
    },
    notPosted: {
      subject: "今週の動画が届いています",
      preheader: "投稿はすぐに済みます。",
      title: "今週の動画が届いています",
      lead: "今週ライブラリにある動画：",
      approved: "承認済みで投稿できるもの：{n}本",
      pending: "承認待ち：{n}本",
      how: "投稿は簡単です。動画の「{post}」をタップし、ワンタップで動画を保存してキャプションをコピーしたら、投稿に貼り付けるだけです。",
      gentle: "お忙しい週だったかもしれないと思い、念のためお知らせしました。すでに投稿済みでしたら、このメールは破棄してください。",
      button: "今週の動画を開く",
      footer: "このメールは、DentVideoをご利用の医院にお送りしています。今週の動画がまだ1本も共有されておらず、投稿済みにもなっていない場合に限り、週1回までお送りします。",
    },
    monthly: {
      subject: "DentVideo 月間レポート：{month}",
      preheader: "先月制作・承認・投稿された動画のまとめです。",
      preheaderMadeApproved: "先月制作・承認された動画のまとめです。",
      title: "{month}のまとめ",
      intro: "先月、DentVideoが {clinic} のために制作した動画です。",
      made: "制作した動画",
      approved: "承認済み",
      posted: "投稿済みにした動画",
      postedLine: "承認済み{total}本のうち、投稿済みになっている動画：{n}本",
      sharedNone: "投稿済みになっている動画はまだありません。すでに投稿された場合は、アプリでその動画の「{mark}」をタップすると、このレポートに反映されます。患者さんの目に届くのは投稿した動画だけです。まずは週1本から始めてみてください。",
      sharedSome: "投稿いただき、ありがとうございます。毎週月曜日に新しい動画が届きます。",
      button: "ライブラリを開く",
      footer: "このレポートは、DentVideoをご利用の医院に月1回お送りしています。",
    },
    approvePage: {
      confirmTitle: "これらの動画を承認しますか？",
      confirmBody: "制作とソフトウェアによるチェックは完了しています。最終判断は先生が行います。承認すると投稿できる状態になります。私たちが代わりに投稿することはありません。",
      confirmButton: "すべて承認する",
      watchFirst: "先にアプリで確認する",
      doneTitle: "承認しました",
      doneBody: "動画はライブラリにあります。お好きなときに共有してください。",
      nothingTitle: "承認待ちの動画はありません",
      nothingBody: "これらの動画はすでに承認済みか、承認待ちの動画がありません。すべてライブラリでご確認いただけます。",
      invalidTitle: "このリンクは有効期限が切れています",
      invalidBody: "承認リンクの有効期限は{days}日間です。動画はライブラリから承認できます。",
      errorTitle: "保存できませんでした",
      errorBody: "1分ほどしてからもう一度お試しいただくか、ライブラリから承認してください。",
      open: "ライブラリを開く",
    },
  },
  ar: {
    start: {
      subject: "معاينة فيديوهات عيادتكم محفوظة",
      preheader: "أكملوا من حيث توقفتم: فيديوهاتكم بهوية عيادتكم على بُعد نقرة.",
      title: "معاينتكم بانتظاركم",
      body: "أعددتم {clinic} على DentVideo، ومعاينتكم محفوظة: فيديوهات قصيرة لتوعية المرضى بشعاركم وألوانكم، عن الخدمات التي أدخلتموها.",
      next: "شاهدوها، وإن أعجبتكم فاختاروا باقة. تُجهَّز بعدها فيديوهات أسبوعكم الأول عادةً خلال ساعة.",
      button: "إكمال المعاينة",
    },
    sample: {
      subject: "الفيديوهات النموذجية لعيادتكم",
      preheader: "بشعاركم وألوانكم، عن الخدمات التي تقدمونها.",
      title: "فيديوهاتكم النموذجية",
      intro: "هذه الفيديوهات في معاينة {clinic}، وكلٌّ منها بشعاركم وألوانكم:",
      outro: "ستصلكم كل أسبوع فيديوهات جديدة مثلها، عن خدماتكم وبلغتكم.",
      whyUs: "كل فيديو يُراجَع آلياً للدقة السريرية وضوابط الإعلان الصحي، والقرار الأخير لكم، ولا يُنشر شيء قبل اعتمادكم.",
      button: "مشاهدة الفيديوهات النموذجية",
    },
    objections: {
      subject: "ثلاثة أسئلة يطرحها علينا أطباء الأسنان",
      preheader: "الدقة والوقت والتكلفة: إجابات قصيرة.",
      title: "ثلاثة أسئلة قبل البدء",
      intro: "إن كان هناك ما يجعلكم تترددون، فهو على الأرجح أحد هذه الأسئلة.",
      qa: [
        { q: "هل المحتوى دقيق؟ وهل نشره مسموح؟", a: "يُراجَع كل فيديو آلياً للدقة السريرية وضوابط الإعلان الصحي قبل أن تروه. إنها مراجعة آلية وليست استشارة قانونية: القرار الأخير لكم، ولا يُنشر شيء قبل اعتمادكم." },
        { q: "ليس لديّ وقت لأداة جديدة.", a: "نكتب كل فيديو ونسجّل صوته ونضيف النص، ويُراجَع كل منها آلياً. تصل فيديوهات جديدة كل يوم اثنين، وما عليكم إلا المشاهدة والاعتماد والضغط على «{post}»." },
        { q: "كم التكلفة؟ وهل هناك التزام؟", a: "الباقات تبدأ من {from} شهرياً. اشتراك شهري يمكن إلغاؤه في أي وقت." },
      ],
      button: "اختيار باقة",
    },
    notPosted: {
      subject: "فيديوهات هذا الأسبوع بانتظاركم",
      preheader: "نشر فيديو واحد لا يستغرق وقتاً.",
      title: "فيديوهات هذا الأسبوع بانتظاركم",
      lead: "في مكتبتكم هذا الأسبوع:",
      approved: "معتمدة وجاهزة للنشر: {n}",
      pending: "بانتظار اعتمادكم: {n}",
      how: "النشر سريع: اضغطوا «{post}» على الفيديو، واحفظوه مع نصه بضغطة واحدة، ثم الصقوا النص في منشوركم.",
      gentle: "مجرد تذكير لطيف في حال كان الأسبوع مزدحماً. وإن كنتم قد نشرتم بالفعل فشكراً لكم، ويمكنكم تجاهل هذه الرسالة.",
      button: "فتح فيديوهات هذا الأسبوع",
      footer: "تصلكم هذه الرسالة لأن عيادتكم تستخدم DentVideo. نرسلها مرة واحدة في الأسبوع على الأكثر، وفقط إن لم يُشارَك أي فيديو من فيديوهات هذا الأسبوع ولم يُحدَّد أي منها كمنشور.",
    },
    monthly: {
      subject: "شهركم مع DentVideo: {month}",
      preheader: "ما أُعدّ واعتُمد ونُشر الشهر الماضي.",
      preheaderMadeApproved: "ما أُعدّ واعتُمد الشهر الماضي.",
      title: "ملخص {month}",
      intro: "إليكم ما أعدّه DentVideo الشهر الماضي لـ {clinic}.",
      made: "فيديوهات أُعدّت",
      approved: "معتمدة",
      posted: "محدَّدة كمنشورة",
      postedLine: "الفيديوهات المعتمدة المحدَّدة كمنشورة: {n} من {total}.",
      sharedNone: "لم يُحدَّد أي فيديو كمنشور بعد. إن كنتم نشرتم بعضها، فاضغطوا «{mark}» عليها في التطبيق ليحتسبها هذا الملخص. لا يرى المرضى إلا ما تنشرونه، وفيديو واحد أسبوعياً بداية جيدة.",
      sharedSome: "شكراً على النشر. تصل فيديوهات جديدة كل يوم اثنين.",
      button: "فتح مكتبتي",
      footer: "يصلكم هذا الملخص مرة كل شهر لأن عيادتكم تستخدم DentVideo.",
    },
    approvePage: {
      confirmTitle: "اعتماد هذه الفيديوهات؟",
      confirmBody: "أُعدّت هذه الفيديوهات وروجعت آلياً، والقرار الأخير لكم. اعتمادها يجعلها جاهزة للنشر، ولن ننشر شيئاً نيابةً عنكم.",
      confirmButton: "اعتماد الكل",
      watchFirst: "مشاهدتها في التطبيق أولاً",
      doneTitle: "تم الاعتماد",
      doneBody: "الفيديوهات في مكتبتكم، جاهزة للمشاركة متى شئتم.",
      nothingTitle: "لا شيء بانتظار الاعتماد",
      nothingBody: "هذه الفيديوهات معتمدة بالفعل، أو لا توجد فيديوهات بانتظار الاعتماد. تجدونها كلها في مكتبتكم.",
      invalidTitle: "انتهت صلاحية هذا الرابط",
      invalidBody: "روابط الاعتماد صالحة لمدة {days} أيام. يمكنكم اعتماد الفيديوهات من مكتبتكم.",
      errorTitle: "تعذّر الحفظ",
      errorBody: "حاولوا مرة أخرى بعد دقيقة، أو اعتمدوا الفيديوهات من مكتبتكم.",
      open: "فتح مكتبتي",
    },
  },
  pl: {
    start: {
      subject: "Podgląd filmów gabinetu jest zapisany",
      preheader: "Można wrócić w każdej chwili: filmy w barwach gabinetu są o jedno dotknięcie.",
      title: "Podgląd czeka na Państwa",
      body: "Skonfigurowali Państwo {clinic} w DentVideo. Podgląd jest zapisany: krótkie filmy edukacyjne dla pacjentów z Państwa logo i kolorami, o podanych usługach.",
      next: "Prosimy je obejrzeć, a jeśli się spodobają, wybrać plan. Pierwszy tydzień filmów powstaje wtedy zwykle w ciągu godziny.",
      button: "Dokończ podgląd",
    },
    sample: {
      subject: "Przykładowe filmy dla Państwa gabinetu",
      preheader: "Z Państwa logo i kolorami, o oferowanych usługach.",
      title: "Państwa przykładowe filmy",
      intro: "Oto filmy z podglądu {clinic}, każdy z Państwa logo i kolorami:",
      outro: "Co tydzień otrzymywaliby Państwo nowe filmy takie jak te, o Państwa usługach i w Państwa języku.",
      whyUs: "Każdy film jest sprawdzany przez oprogramowanie pod kątem poprawności klinicznej i zasad reklamy medycznej; ostatnie słowo należy do Państwa i nic nie zostanie opublikowane bez Państwa akceptacji.",
      button: "Obejrzyj przykładowe filmy",
    },
    objections: {
      subject: "Trzy pytania, które zadają nam dentyści",
      preheader: "Poprawność, czas i cena: krótkie odpowiedzi.",
      title: "Trzy pytania przed startem",
      intro: "Jeśli coś Państwa powstrzymuje, to zapewne jedno z tych pytań.",
      qa: [
        { q: "Czy treści są poprawne i czy wolno je publikować?", a: "Każdy film jest sprawdzany przez oprogramowanie pod kątem poprawności klinicznej i zasad reklamy medycznej, zanim go Państwo zobaczą. To automatyczna kontrola, a nie porada prawna. Nic nie zostanie opublikowane bez Państwa akceptacji: decyzja zawsze należy do Państwa." },
        { q: "Nie mam czasu na kolejne narzędzie.", a: "Piszemy, nagrywamy lektora i dodajemy napisy do każdego filmu, a oprogramowanie sprawdza każdy z nich. Nowe pojawiają się w każdy poniedziałek; Państwo tylko oglądają, akceptują i dotykają „{post}”." },
        { q: "Ile to kosztuje i czy jest umowa na czas określony?", a: "Plany od {from}/mies. Rozliczenie miesięczne, rezygnacja w dowolnym momencie." },
      ],
      button: "Wybierz plan",
    },
    notPosted: {
      subject: "Filmy na ten tydzień czekają",
      preheader: "Publikacja jednego filmu zajmuje chwilę.",
      title: "Filmy na ten tydzień czekają",
      lead: "W bibliotece w tym tygodniu:",
      approved: "Zaakceptowane i gotowe do publikacji: {n}",
      pending: "Czekają na Państwa akceptację: {n}",
      how: "Publikacja jest szybka: wystarczy dotknąć „{post}” przy filmie, jednym dotknięciem zapisać go razem z opisem i wkleić opis do posta.",
      gentle: "To tylko przypomnienie na wypadek pracowitego tygodnia. Jeśli już Państwo opublikowali, dziękujemy i prosimy zignorować tę wiadomość.",
      button: "Otwórz filmy z tego tygodnia",
      footer: "Otrzymują Państwo tę wiadomość, ponieważ gabinet korzysta z DentVideo. Wysyłamy ją najwyżej raz w tygodniu i tylko wtedy, gdy żaden film z tego tygodnia nie został jeszcze udostępniony ani oznaczony jako opublikowany.",
    },
    monthly: {
      subject: "Państwa miesiąc z DentVideo: {month}",
      preheader: "Co przygotowano, zaakceptowano i opublikowano w zeszłym miesiącu.",
      preheaderMadeApproved: "Co przygotowano i zaakceptowano w zeszłym miesiącu.",
      title: "Podsumowanie: {month}",
      intro: "Oto co DentVideo przygotowało w zeszłym miesiącu dla {clinic}.",
      made: "przygotowane filmy",
      approved: "zaakceptowane",
      posted: "oznaczone jako opublikowane",
      postedLine: "Zaakceptowane filmy oznaczone jako opublikowane: {n} z {total}.",
      sharedNone: "Żaden film nie jest jeszcze oznaczony jako opublikowany. Jeśli coś już Państwo opublikowali, wystarczy dotknąć „{mark}” przy tych filmach w aplikacji, a podsumowanie je uwzględni. Pacjenci widzą tylko to, co Państwo opublikują; jeden film tygodniowo to dobry początek.",
      sharedSome: "Dziękujemy za publikacje. Nowe filmy pojawiają się w każdy poniedziałek.",
      button: "Otwórz bibliotekę",
      footer: "Otrzymują Państwo to podsumowanie raz w miesiącu, ponieważ gabinet korzysta z DentVideo.",
    },
    approvePage: {
      confirmTitle: "Zaakceptować te filmy?",
      confirmBody: "Filmy są gotowe i sprawdzone przez oprogramowanie; ostatnie słowo należy do Państwa. Akceptacja oznacza je jako gotowe do publikacji; niczego nie publikujemy za Państwa.",
      confirmButton: "Zaakceptuj wszystkie",
      watchFirst: "Najpierw obejrzyj w aplikacji",
      doneTitle: "Zaakceptowano",
      doneBody: "Filmy są w bibliotece, gotowe do udostępnienia w dowolnym momencie.",
      nothingTitle: "Nie ma nic do zaakceptowania",
      nothingBody: "Te filmy są już zaakceptowane albo żaden nie czeka. Wszystkie są w bibliotece.",
      invalidTitle: "Ten link wygasł",
      invalidBody: "Linki do akceptacji działają przez {days} dni. Filmy można zaakceptować w bibliotece.",
      errorTitle: "Nie udało się zapisać",
      errorBody: "Prosimy spróbować ponownie za minutę lub zaakceptować filmy w bibliotece.",
      open: "Otwórz bibliotekę",
    },
  },
};
