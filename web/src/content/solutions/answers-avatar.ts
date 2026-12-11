import type { Locale } from "../dentvideo";
import type { SolutionPage } from "./types";
import { claim } from "./claims";

/**
 * "DentVideo or an AI avatar tool?" in every site language (2026-12-10).
 *
 * Why this page exists: a free web search for "dental patient education
 * videos" returns HeyGen's own dental guide among the results, and HeyGen and
 * Synthesia are sold worldwide in all eight site languages, so a clinic owner
 * anywhere can ask an assistant whether an avatar tool is the simpler route.
 * Google Suggest shows the brand queries in every market ("heygen dentist",
 * "heygen preise", "heygen ücretli mi", "heygen 料金", "heygen cennik" …);
 * each page lists the ones it answers.
 *
 * Facts about HeyGen and Synthesia come only from claims.ts (their own pages,
 * read on 2026-12-10). Each page says plainly when an avatar tool is the
 * better choice. Facts about DentVideo are the ones stated on the landing,
 * the product pages and guides/entity.ts: five videos every Monday, ten
 * languages, female or male narrator, no avatar faces or people in the
 * pictures, software checks before the dentist approves, the clinic posts.
 */

const c = (id: string, l: Locale) => claim(id, l);

/** Platform pages on labelling realistic AI video (read 2026-11-29 for the English label guide). */
const META_LABELS = "https://about.fb.com/news/2024/02/labeling-ai-generated-images-on-facebook-instagram-and-threads/";
const TIKTOK_INTEGRITY = "https://www.tiktok.com/community-guidelines/en/integrity-authenticity";
const YT_GENAI = "https://support.google.com/youtube/answer/14328491";
const ADA_CODE = "https://www.ada.org/-/media/project/ada-organization/ada/ada-org/files/about/2025_code_of_ethics_full.pdf";

const DATE = "2026-12-10";

const EN: SolutionPage = {
  locale: "en",
  slug: "dentvideo-vs-heygen-ai-avatar-videos",
  kind: "vs-avatar",
  nav: "DentVideo or an AI avatar tool",
  anchor: "DentVideo or an AI avatar tool such as HeyGen for a dental clinic's videos",
  blurb: "What HeyGen and Synthesia publish about their avatar tools, what a clinic should check before posting an avatar video, and when each fits.",
  queries: ["heygen dentist", "heygen dental", "synthesia dental", "dental patient education videos"],
  seoTitle: "DentVideo or HeyGen for Dental Clinic Videos?",
  seoDescription:
    "HeyGen and Synthesia turn a script into an AI avatar video; DentVideo writes, checks and narrates five dental videos a week. When each one fits.",
  h1: "DentVideo or an AI avatar tool such as HeyGen: which fits a dental clinic?",
  intro:
    "An AI avatar tool such as HeyGen or Synthesia turns a script you write into a video read by a digital presenter, in many languages. DentVideo is software for dental clinics: it picks topics from your treatments, writes each script, checks it for health-advertising rules and clinical accuracy, then narrates and captions five videos a week. Avatar tools give more creative control; DentVideo takes less of your time.",
  sections: [
    {
      heading: "What HeyGen publishes about its plans",
      paragraphs: [
        "Quoted from the company's own page, with the date we read it. Plans and prices change, so check the page before you buy.",
        `${c("heygen-plans", "en")}.`,
        "In short: an avatar tool gives you a presenter, a voice and many languages. What the presenter says is up to you.",
      ],
    },
    {
      heading: "Task by task: DentVideo and an avatar tool",
      paragraphs: [],
      table: {
        caption: "DentVideo and an AI avatar tool, task by task",
        columns: ["Task", "DentVideo", "AI avatar tool (you do it)"],
        rows: [
          ["Choose the topics", "From the treatments you list and the questions patients ask", "You"],
          ["Write the script", "Written for patients, in your language and form of address", "You, or a general AI writing assistant"],
          ["Check advertising rules and clinical accuracy", "Software checks every script before you see it; you approve", "Your responsibility"],
          ["Who appears on screen", "No presenter: narration over images of objects and empty rooms, never people", "A stock presenter, or a custom avatar of a real person with their consent"],
          ["Logo, colors and captions", "On every video, with captions burned in", "Tools you apply yourself"],
          ["Length and use", "Short vertical videos for social media, also usable in the waiting room", "From short clips to long training videos"],
          ["Your time each week", "A few minutes to approve five videos", "Usually hours: writing, checking, generating, editing"],
        ],
        note: "Avatar tools differ and change often. The right column describes the general way of working, not one product's feature list.",
      },
    },
    {
      heading: "When is an avatar tool the better choice?",
      paragraphs: ["An avatar tool is the better choice when:"],
      list: [
        "you want a recognizable presenter across many videos, for example an avatar of your own dentist made with their consent, without filming each one;",
        "you need longer videos, such as staff training, onboarding or a welcome tour, rather than short social posts;",
        "someone on your team already writes scripts and has the time and knowledge to check every claim;",
        "you want to translate or dub videos you have already recorded into other languages;",
        "you want control over every scene.",
      ],
      after: ["For a clinic that enjoys making video, that control is worth the time. The three checks below apply to every avatar video a clinic posts."],
    },
    {
      heading: "Three checks before a dental clinic posts an avatar video",
      paragraphs: [],
      ordered: true,
      list: [
        `Who seems to be speaking? A stock presenter in a white coat can look like a dentist at your clinic. The [ADA Code of Ethics](${ADA_CODE}) treats health content published under a dentist's name without truthful disclosure of source and authorship as misleading, and most countries' rules forbid misleading health advertising. Do not present an avatar as your dentist or as a patient, and label realistic AI video where the platform asks for it: see [do AI-made dental videos need a label?](guide:do-ai-dental-videos-need-a-label).`,
        `What does the license allow? ${c("synthesia-ads", "en")}. ${c("synthesia-condition", "en")}. Read the terms of the tool you use before you boost a post or let an avatar speak about a condition.`,
        `Who checks the words? ${c("heygen-accuracy", "en")}. An avatar says “painless”, “guaranteed” or a discount as fluently as anything else, so each script needs the same check as any other health advertising: see [dental social media and advertising rules](guide:dental-social-media-advertising-rules).`,
      ],
    },
    {
      heading: "When does DentVideo fit instead?",
      paragraphs: [
        "DentVideo fits a clinic that wants short patient-education videos every week without writing, filming or checking them itself. Every Monday it delivers five narrated, captioned vertical videos about treatments you offer, in your colors and logo, in one of ten languages, with a female or male narrator you choose. Software checks every script for health-advertising rules and clinical accuracy before you see it. Nothing goes out until you approve it, and you post it yourself.",
        "It makes no avatar faces, fake dentists or fake patients: the narration is a synthetic voice, and the background images show objects and empty rooms, never people. That avoids the presenter question above, but it also means no face of yours unless you record one: on Practice, DentVideo cuts your own phone recordings into captioned clips. It does not make long training videos, run ads or answer comments. [See a live preview with your own logo](start:) before you decide.",
      ],
    },
    {
      heading: "Can a clinic use both?",
      paragraphs: [
        "Yes. A clinic might use an avatar of its own dentist for a welcome video or staff training, and DentVideo for the weekly education posts. Keep one person responsible for approving everything that goes out under the clinic's name. For every other route, from filming yourself to agencies and ready-made libraries, see [five ways to make patient-education videos](video:ways-to-make-dental-patient-education-videos). Topic ideas are in [dental patient education videos](guide:patient-education-videos), and filming tips in [dental videos without being on camera](guide:dental-videos-without-being-on-camera).",
      ],
    },
  ],
  faq: [
    { q: "Is DentVideo an AI avatar generator?", a: "No. DentVideo makes narrated, captioned videos with no on-screen presenter, and it writes and checks the scripts for you. An avatar tool turns a script you provide into a video read by a digital presenter." },
    { q: "Can a dental clinic use an AI avatar for patient education videos?", a: "Yes, if the script is clinically accurate, the video does not present the avatar as a real dentist or patient, the tool's license allows your use, and you label realistic AI video where the platform requires it. The clinic is responsible for what it posts." },
    { q: "Can I make an avatar of myself?", a: "Several avatar tools offer a custom avatar made from your own recordings, with your consent. It saves filming, but every script still needs checking before it goes out under your name." },
    { q: "Which takes less time each week?", a: "DentVideo, because the videos arrive written, narrated, captioned and checked, and you approve them. With an avatar tool, someone writes and checks each script and generates each video." },
    { q: "Do avatar videos need an AI label?", a: `[Meta](${META_LABELS}), [TikTok](${TIKTOK_INTEGRITY}) and [YouTube](${YT_GENAI}) ask for a label on realistic AI-made video. See [do AI-made dental videos need a label?](guide:do-ai-dental-videos-need-a-label) for the rules as we read them.` },
  ],
  guides: ["do-ai-dental-videos-need-a-label", "dental-videos-without-being-on-camera", "patient-education-videos", "dental-social-media-advertising-rules"],
  published: DATE,
  reviewed: DATE,
};

const DE: SolutionPage = {
  locale: "de",
  slug: "dentvideo-oder-heygen-ki-avatar-zahnarztpraxis",
  kind: "vs-avatar",
  nav: "DentVideo oder KI-Avatar-Tool",
  anchor: "DentVideo oder ein KI-Avatar-Tool wie HeyGen für die Videos Ihrer Zahnarztpraxis",
  blurb: "Was HeyGen und Synthesia über ihre Avatar-Tools veröffentlichen, was eine Praxis vor einem Avatar-Video prüfen sollte und wann was passt.",
  queries: ["heygen preise", "heygen avatar", "ki avatar erstellen", "synthesia kosten"],
  seoTitle: "DentVideo oder HeyGen für Videos der Zahnarztpraxis?",
  seoDescription:
    "HeyGen und Synthesia machen aus Ihrem Skript ein KI-Avatar-Video; DentVideo schreibt, prüft und vertont fünf Praxisvideos pro Woche. Wann was passt.",
  h1: "DentVideo oder ein KI-Avatar-Tool wie HeyGen: Was passt zur Zahnarztpraxis?",
  intro:
    "Ein KI-Avatar-Tool wie HeyGen oder Synthesia macht aus einem Skript, das Sie schreiben, ein Video mit einer digitalen Sprecherfigur, in vielen Sprachen. DentVideo ist Software für Zahnarztpraxen: Es wählt Themen aus Ihren Leistungen, schreibt jedes Skript, prüft es auf Werberecht und fachliche Richtigkeit und vertont und untertitelt fünf Videos pro Woche. Avatar-Tools lassen mehr gestalterische Freiheit; DentVideo kostet weniger Zeit.",
  sections: [
    {
      heading: "Was HeyGen über seine Tarife veröffentlicht",
      paragraphs: [
        "Zitiert von der Seite des Anbieters, mit dem Datum, an dem wir sie gelesen haben. Tarife und Preise ändern sich; prüfen Sie die Seite vor dem Kauf.",
        `${c("heygen-plans", "de")}.`,
        "Kurz gesagt: Ein Avatar-Tool liefert Sprecherfigur, Stimme und viele Sprachen. Was die Figur sagt, liegt bei Ihnen.",
      ],
    },
    {
      heading: "Aufgabe für Aufgabe: DentVideo und ein Avatar-Tool",
      paragraphs: [],
      table: {
        caption: "DentVideo und ein KI-Avatar-Tool im Vergleich der Aufgaben",
        columns: ["Aufgabe", "DentVideo", "KI-Avatar-Tool (Sie erledigen es)"],
        rows: [
          ["Themen wählen", "Aus Ihren Leistungen und den Fragen Ihrer Patientinnen und Patienten", "Sie"],
          ["Skript schreiben", "Für Patienten geschrieben, auf Deutsch, mit Sie oder Du", "Sie, oder ein allgemeiner KI-Textassistent"],
          ["Werberecht und fachliche Richtigkeit prüfen", "Software prüft jedes Skript, bevor Sie es sehen; Sie geben frei", "Ihre Verantwortung"],
          ["Wer im Bild erscheint", "Keine Sprecherfigur: Stimme über Bildern von Gegenständen und leeren Räumen, nie Menschen", "Ein Stock-Avatar oder ein eigener Avatar einer echten Person mit deren Einwilligung"],
          ["Logo, Farben, Untertitel", "In jedem Video, Untertitel eingebrannt", "Werkzeuge, die Sie selbst anwenden"],
          ["Länge und Einsatz", "Kurze Hochkant-Videos für Social Media, auch fürs Wartezimmer", "Von kurzen Clips bis zu langen Schulungsvideos"],
          ["Ihre Zeit pro Woche", "Wenige Minuten, um fünf Videos freizugeben", "Meist Stunden: schreiben, prüfen, erzeugen, schneiden"],
        ],
        note: "Avatar-Tools unterscheiden sich und ändern sich oft. Die rechte Spalte beschreibt die übliche Arbeitsweise, nicht die Funktionsliste eines Produkts.",
      },
    },
    {
      heading: "Wann ist ein Avatar-Tool die bessere Wahl?",
      paragraphs: ["Ein Avatar-Tool ist die bessere Wahl, wenn"],
      list: [
        "Sie über viele Videos hinweg eine wiedererkennbare Figur möchten, etwa einen Avatar Ihrer Zahnärztin oder Ihres Zahnarztes mit deren Einwilligung, ohne jedes Video zu drehen;",
        "Sie längere Videos brauchen, etwa für Mitarbeiterschulung, Einarbeitung oder einen Praxisrundgang, statt kurzer Beiträge;",
        "jemand im Team bereits Skripte schreibt und Zeit und Wissen hat, jede Aussage nach Heilmittelwerbegesetz zu prüfen;",
        "Sie bereits gedrehte Videos in andere Sprachen übersetzen oder synchronisieren möchten;",
        "Sie jede Szene selbst gestalten möchten.",
      ],
      after: ["Für eine Praxis, die gern Videos macht, ist diese Freiheit die Zeit wert. Die drei Prüfungen unten gelten für jedes Avatar-Video, das eine Praxis veröffentlicht."],
    },
    {
      heading: "Drei Prüfungen, bevor eine Zahnarztpraxis ein Avatar-Video postet",
      paragraphs: [],
      ordered: true,
      list: [
        `Wer scheint zu sprechen? Ein Stock-Avatar im weißen Kittel kann wie eine Zahnärztin oder ein Zahnarzt Ihrer Praxis wirken. Heilmittelwerbegesetz und Berufsordnung verbieten irreführende Werbung; stellen Sie einen Avatar nie als Ihre Zahnärztin, Ihren Zahnarzt oder als Patienten dar. [Meta](${META_LABELS}), [TikTok](${TIKTOK_INTEGRITY}) und [YouTube](${YT_GENAI}) verlangen außerdem eine Kennzeichnung realistisch wirkender KI-Videos. Die Regeln erklärt [Heilmittelwerbegesetz und Social Media](guide:heilmittelwerbegesetz-zahnarzt-social-media).`,
        `Was erlaubt die Lizenz? ${c("synthesia-ads", "de")}. ${c("synthesia-condition", "de")}. Lesen Sie die Bedingungen Ihres Tools, bevor Sie einen Beitrag bewerben oder einen Avatar über eine Erkrankung sprechen lassen.`,
        `Wer prüft den Text? ${c("heygen-accuracy", "de")}. Ein Avatar spricht „schmerzfrei“, „garantiert“ oder einen Rabatt genauso flüssig wie alles andere; jedes Skript braucht also dieselbe Prüfung wie jede andere Gesundheitswerbung.`,
      ],
    },
    {
      heading: "Wann passt DentVideo?",
      paragraphs: [
        "DentVideo passt zu einer Praxis, die jede Woche kurze Aufklärungsvideos möchte, ohne selbst zu schreiben, zu drehen oder zu prüfen. Jeden Montag kommen fünf vertonte, untertitelte Hochkant-Videos zu Leistungen, die Sie anbieten, mit Ihrem Logo und Ihren Farben, in einer von zehn Sprachen, mit einer weiblichen oder männlichen Stimme Ihrer Wahl. Software prüft jedes Skript auf Werberecht und fachliche Richtigkeit, bevor Sie es sehen. Nichts erscheint ohne Ihre Freigabe, und Sie posten selbst.",
        "Es gibt keine Avatare, falschen Ärzte oder Patienten: Die Stimme ist synthetisch, die Hintergrundbilder zeigen Gegenstände und leere Räume, nie Menschen. Damit stellt sich die Frage nach der Sprecherfigur nicht, aber Ihr Gesicht erscheint nur, wenn Sie selbst aufnehmen: Im Tarif Practice schneidet DentVideo Ihre Smartphone-Aufnahmen zu untertitelten Clips. Lange Schulungsvideos, Anzeigen und Antworten auf Kommentare gehören nicht dazu. [Sehen Sie die Live-Vorschau mit Ihrem Logo](start:), bevor Sie entscheiden.",
      ],
    },
    {
      heading: "Kann eine Praxis beides nutzen?",
      paragraphs: [
        "Ja. Eine Praxis kann einen Avatar der eigenen Zahnärztin für ein Begrüßungsvideo oder die Teamschulung nutzen und DentVideo für die wöchentlichen Aufklärungsbeiträge. Eine Person sollte alles freigeben, was unter dem Namen der Praxis erscheint. Alle anderen Wege, vom Selbstdrehen bis zur Agentur, vergleicht [fünf Wege zu Aufklärungsvideos](video:zahnarzt-aufklaerungsvideos-erstellen-wege). Themen finden Sie in [Patientenaufklärung per Video](guide:patientenaufklaerung-videos-zahnarztpraxis), Dreh-Tipps in [Instagram-Videos für Zahnarztpraxen](guide:instagram-videos-fuer-zahnarztpraxen).",
      ],
    },
  ],
  faq: [
    { q: "Ist DentVideo ein KI-Avatar-Generator?", a: "Nein. DentVideo erstellt vertonte, untertitelte Videos ohne Sprecherfigur im Bild und schreibt und prüft die Skripte für Sie. Ein Avatar-Tool macht aus einem Skript, das Sie liefern, ein Video mit digitaler Figur." },
    { q: "Darf eine Zahnarztpraxis einen KI-Avatar für Aufklärungsvideos nutzen?", a: "Ja, wenn das Skript fachlich stimmt, der Avatar nicht als echte Zahnärztin, echter Zahnarzt oder Patient auftritt, die Lizenz Ihres Tools die Nutzung erlaubt und Sie realistisch wirkende KI-Videos kennzeichnen, wo die Plattform es verlangt. Verantwortlich bleibt die Praxis." },
    { q: "Kann ich einen Avatar von mir selbst erstellen?", a: "Mehrere Avatar-Tools bieten einen eigenen Avatar aus Ihren Aufnahmen an, mit Ihrer Einwilligung. Das spart Drehzeit, aber jedes Skript muss trotzdem geprüft werden, bevor es unter Ihrem Namen erscheint." },
    { q: "Was kostet weniger Zeit pro Woche?", a: "DentVideo, weil die Videos geschrieben, vertont, untertitelt und geprüft ankommen und Sie nur freigeben. Mit einem Avatar-Tool schreibt und prüft jemand jedes Skript und erzeugt jedes Video." },
    { q: "Muss ein Avatar-Video als KI gekennzeichnet werden?", a: `Meta, TikTok und YouTube verlangen eine Kennzeichnung realistisch wirkender KI-Videos, jeweils über eine Einstellung beim Posten (siehe [YouTube-Hilfe](${YT_GENAI})). Prüfen Sie zusätzlich die Regeln Ihrer Kammer.` },
  ],
  guides: ["heilmittelwerbegesetz-zahnarzt-social-media", "patientenaufklaerung-videos-zahnarztpraxis", "instagram-videos-fuer-zahnarztpraxen"],
  published: DATE,
  reviewed: DATE,
};

const ES: SolutionPage = {
  locale: "es",
  slug: "dentvideo-o-heygen-avatares-ia-clinica-dental",
  kind: "vs-avatar",
  nav: "DentVideo o una herramienta de avatares",
  anchor: "DentVideo o una herramienta de avatares con IA como HeyGen para los vídeos de una clínica dental",
  blurb: "Qué publican HeyGen y Synthesia sobre sus avatares, qué revisar antes de publicar un vídeo con avatar y cuándo encaja cada opción.",
  queries: ["heygen precio", "heygen avatar", "avatar ia para videos", "avatar ia video"],
  seoTitle: "DentVideo o HeyGen para los vídeos de tu clínica dental",
  seoDescription:
    "HeyGen y Synthesia convierten tu guion en un vídeo con avatar de IA; DentVideo escribe, revisa y narra cinco vídeos dentales por semana. ¿Cuál encaja?",
  h1: "DentVideo o una herramienta de avatares con IA como HeyGen: ¿qué encaja en una clínica dental?",
  intro:
    "Una herramienta de avatares con IA, como HeyGen o Synthesia, convierte un guion que escribes tú en un vídeo leído por un presentador digital, en muchos idiomas. DentVideo es software para clínicas dentales: elige los temas a partir de tus tratamientos, escribe cada guion, lo revisa según las normas de publicidad sanitaria y la exactitud clínica, y narra y subtitula cinco vídeos a la semana. Los avatares dan más control creativo; DentVideo te quita menos tiempo.",
  sections: [
    {
      heading: "Lo que HeyGen publica sobre sus planes",
      paragraphs: [
        "Citado de la propia página de la empresa, con la fecha en que la leímos. Los planes y precios cambian: revisa la página antes de comprar.",
        `${c("heygen-plans", "es")}.`,
        "En resumen: una herramienta de avatares te da presentador, voz y muchos idiomas. Lo que dice el presentador depende de ti.",
      ],
    },
    {
      heading: "Tarea por tarea: DentVideo y una herramienta de avatares",
      paragraphs: [],
      table: {
        caption: "DentVideo y una herramienta de avatares con IA, tarea por tarea",
        columns: ["Tarea", "DentVideo", "Herramienta de avatares (lo haces tú)"],
        rows: [
          ["Elegir los temas", "A partir de tus tratamientos y de las preguntas de los pacientes", "Tú"],
          ["Escribir el guion", "Escrito para pacientes, en tu idioma y con tú o usted", "Tú, o un asistente de IA general"],
          ["Revisar publicidad sanitaria y exactitud clínica", "El software revisa cada guion antes de que lo veas; tú apruebas", "Tu responsabilidad"],
          ["Quién aparece en pantalla", "Nadie: narración sobre imágenes de objetos y espacios vacíos, nunca personas", "Un avatar de archivo, o un avatar personalizado de una persona real con su consentimiento"],
          ["Logo, colores y subtítulos", "En cada vídeo, con subtítulos incrustados", "Herramientas que aplicas tú"],
          ["Duración y uso", "Vídeos verticales cortos para redes sociales, también para la sala de espera", "Desde clips cortos hasta vídeos de formación largos"],
          ["Tu tiempo cada semana", "Unos minutos para aprobar cinco vídeos", "Normalmente horas: escribir, revisar, generar, editar"],
        ],
        note: "Las herramientas de avatares son distintas entre sí y cambian a menudo. La columna derecha describe la forma general de trabajar, no la lista de funciones de un producto.",
      },
    },
    {
      heading: "¿Cuándo es una herramienta de avatares la opción adecuada?",
      paragraphs: ["Una herramienta de avatares es la opción adecuada cuando:"],
      list: [
        "quieres un presentador reconocible en muchos vídeos, por ejemplo un avatar de tu propio dentista creado con su consentimiento, sin grabar cada vídeo;",
        "necesitas vídeos largos, como formación del equipo, acogida de personal nuevo o una visita a la clínica, en lugar de publicaciones cortas;",
        "alguien del equipo ya escribe guiones y tiene tiempo y conocimientos para revisar cada afirmación;",
        "quieres traducir o doblar a otros idiomas vídeos que ya has grabado;",
        "quieres decidir cada escena.",
      ],
      after: ["Para una clínica a la que le gusta hacer vídeo, ese control compensa el tiempo. Las tres comprobaciones de abajo valen para cualquier vídeo con avatar que publique una clínica."],
    },
    {
      heading: "Tres comprobaciones antes de publicar un vídeo con avatar",
      paragraphs: [],
      ordered: true,
      list: [
        `¿Quién parece hablar? Un avatar de archivo con bata blanca puede parecer un dentista de tu clínica. La publicidad sanitaria no puede inducir a error: nunca presentes un avatar como tu dentista ni como un paciente. [Meta](${META_LABELS}), [TikTok](${TIKTOK_INTEGRITY}) y [YouTube](${YT_GENAI}) piden además etiquetar los vídeos de IA realistas. Las normas en España están en [publicidad sanitaria para dentistas](guide:publicidad-sanitaria-dentistas).`,
        `¿Qué permite la licencia? ${c("synthesia-ads", "es")}. ${c("synthesia-condition", "es")}. Lee las condiciones de tu herramienta antes de promocionar una publicación o de hacer que un avatar hable de una enfermedad.`,
        `¿Quién revisa el texto? ${c("heygen-accuracy", "es")}. Un avatar dice «sin dolor», «garantizado» o un descuento con la misma soltura que cualquier otra cosa, así que cada guion necesita la misma revisión que cualquier publicidad sanitaria.`,
      ],
    },
    {
      heading: "¿Cuándo encaja DentVideo?",
      paragraphs: [
        "DentVideo encaja en una clínica que quiere vídeos educativos cortos cada semana sin escribirlos, grabarlos ni revisarlos ella misma. Cada lunes entrega cinco vídeos verticales narrados y subtitulados sobre tratamientos que ofreces, con tu logo y tus colores, en uno de diez idiomas y con la voz femenina o masculina que elijas. El software revisa cada guion según las normas de publicidad sanitaria y la exactitud clínica antes de que lo veas. Nada se publica sin tu aprobación, y lo publicas tú.",
        "No hay avatares, falsos doctores ni pacientes: la voz es sintética y las imágenes de fondo muestran objetos y espacios vacíos, nunca personas. Así se evita la cuestión del presentador, pero tu cara solo aparece si te grabas: en el plan Practice, DentVideo corta tus grabaciones del móvil en clips subtitulados. No hace vídeos de formación largos, no gestiona anuncios ni responde comentarios. [Mira una vista previa con tu logo](start:) antes de decidir.",
      ],
    },
    {
      heading: "¿Se pueden usar las dos cosas?",
      paragraphs: [
        "Sí. Una clínica puede usar un avatar de su dentista para un vídeo de bienvenida o la formación del equipo, y DentVideo para los vídeos educativos de cada semana. Que una sola persona apruebe todo lo que sale con el nombre de la clínica. Las demás opciones, de grabar tú mismo a una agencia, están en [la comparativa de DentVideo con una agencia y otras herramientas](video:dentvideo-agencia-canva-chatgpt), y los temas en [vídeos educativos para pacientes dentales](guide:videos-educativos-pacientes-dentales).",
      ],
    },
  ],
  faq: [
    { q: "¿DentVideo es un generador de avatares con IA?", a: "No. DentVideo hace vídeos narrados y subtitulados sin presentador en pantalla, y escribe y revisa los guiones por ti. Una herramienta de avatares convierte un guion que tú aportas en un vídeo con un presentador digital." },
    { q: "¿Puede una clínica dental usar un avatar de IA para vídeos educativos?", a: "Sí, si el guion es clínicamente correcto, el avatar no se presenta como un dentista o paciente real, la licencia de la herramienta permite ese uso y etiquetas los vídeos de IA realistas donde la plataforma lo pide. La responsable es la clínica." },
    { q: "¿Puedo crear un avatar de mí mismo?", a: "Varias herramientas ofrecen un avatar personalizado a partir de tus grabaciones, con tu consentimiento. Ahorra grabaciones, pero cada guion se debe revisar antes de publicarse con tu nombre." },
    { q: "¿Qué quita menos tiempo cada semana?", a: "DentVideo, porque los vídeos llegan escritos, narrados, subtitulados y revisados, y tú los apruebas. Con una herramienta de avatares, alguien escribe y revisa cada guion y genera cada vídeo." },
    { q: "¿Hay que etiquetar como IA un vídeo con avatar?", a: `Meta, TikTok y YouTube piden etiquetar los vídeos de IA realistas, con un ajuste al publicar (ver la [ayuda de YouTube](${YT_GENAI})). Revisa también las normas de publicidad sanitaria de tu comunidad autónoma o país.` },
  ],
  guides: ["publicidad-sanitaria-dentistas", "videos-educativos-pacientes-dentales", "videos-para-clinicas-dentales"],
  published: DATE,
  reviewed: DATE,
};

const FR: SolutionPage = {
  locale: "fr",
  slug: "dentvideo-ou-heygen-avatars-ia-cabinet-dentaire",
  kind: "vs-avatar",
  nav: "DentVideo ou un outil d'avatars IA",
  anchor: "DentVideo ou un outil d'avatars IA comme HeyGen pour les vidéos d'un cabinet dentaire",
  blurb: "Ce que HeyGen et Synthesia publient sur leurs avatars, ce qu'un cabinet doit vérifier avant de publier une vidéo avec avatar, et quand choisir l'un ou l'autre.",
  queries: ["heygen ai en français", "avatar ia qui parle", "synthesia ai video", "heygen avatar"],
  seoTitle: "DentVideo ou HeyGen pour un cabinet dentaire ?",
  seoDescription:
    "HeyGen et Synthesia transforment votre script en vidéo avec avatar IA ; DentVideo écrit, vérifie et commente cinq vidéos dentaires par semaine.",
  h1: "DentVideo ou un outil d'avatars IA comme HeyGen : que choisir pour un cabinet dentaire ?",
  intro:
    "Un outil d'avatars IA comme HeyGen ou Synthesia transforme un script que vous écrivez en vidéo lue par un présentateur numérique, en de nombreuses langues. DentVideo est un logiciel pour cabinets dentaires : il choisit les sujets parmi vos soins, écrit chaque script, le vérifie au regard des règles de communication en santé et de l'exactitude clinique, puis le commente et le sous-titre, cinq vidéos par semaine. L'avatar laisse plus de liberté ; DentVideo vous prend moins de temps.",
  sections: [
    {
      heading: "Ce que HeyGen publie sur ses offres",
      paragraphs: [
        "Cité d'après la page de l'éditeur, avec la date de lecture. Les offres et les prix changent : vérifiez la page avant d'acheter.",
        `${c("heygen-plans", "fr")}.`,
        "En bref : un outil d'avatars fournit un présentateur, une voix et de nombreuses langues. Ce que dit le présentateur dépend de vous.",
      ],
    },
    {
      heading: "Tâche par tâche : DentVideo et un outil d'avatars",
      paragraphs: [],
      table: {
        caption: "DentVideo et un outil d'avatars IA, tâche par tâche",
        columns: ["Tâche", "DentVideo", "Outil d'avatars (vous le faites)"],
        rows: [
          ["Choisir les sujets", "Parmi les soins que vous indiquez et les questions des patients", "Vous"],
          ["Écrire le script", "Écrit pour les patients, en français, avec vous ou tu", "Vous, ou un assistant IA généraliste"],
          ["Vérifier les règles de communication et l'exactitude clinique", "Le logiciel vérifie chaque script avant que vous le voyiez ; vous validez", "Votre responsabilité"],
          ["Qui apparaît à l'écran", "Personne : une voix sur des images d'objets et de pièces vides, jamais de personnes", "Un avatar de catalogue, ou l'avatar personnalisé d'une personne réelle avec son consentement"],
          ["Logo, couleurs, sous-titres", "Sur chaque vidéo, sous-titres incrustés", "Des outils que vous appliquez vous-même"],
          ["Durée et usage", "Vidéos verticales courtes pour les réseaux sociaux, aussi pour la salle d'attente", "Des clips courts aux longues vidéos de formation"],
          ["Votre temps chaque semaine", "Quelques minutes pour valider cinq vidéos", "Souvent des heures : écrire, vérifier, générer, monter"],
        ],
        note: "Les outils d'avatars diffèrent et évoluent souvent. La colonne de droite décrit la façon de travailler habituelle, pas la liste de fonctions d'un produit.",
      },
    },
    {
      heading: "Quand un outil d'avatars est-il le bon choix ?",
      paragraphs: ["Un outil d'avatars est le bon choix quand :"],
      list: [
        "vous voulez un présentateur reconnaissable sur de nombreuses vidéos, par exemple l'avatar de votre chirurgien-dentiste créé avec son consentement, sans tourner chaque vidéo ;",
        "vous avez besoin de vidéos longues, pour la formation de l'équipe, l'accueil d'un nouveau collaborateur ou la visite du cabinet, plutôt que de publications courtes ;",
        "quelqu'un dans l'équipe écrit déjà des scripts et a le temps et les connaissances pour vérifier chaque affirmation ;",
        "vous voulez traduire ou doubler dans d'autres langues des vidéos déjà tournées ;",
        "vous voulez décider de chaque scène.",
      ],
      after: ["Pour un cabinet qui aime faire de la vidéo, cette liberté vaut le temps passé. Les trois vérifications ci-dessous s'appliquent à toute vidéo avec avatar publiée par un cabinet."],
    },
    {
      heading: "Trois vérifications avant de publier une vidéo avec avatar",
      paragraphs: [],
      ordered: true,
      list: [
        `Qui semble parler ? Un avatar de catalogue en blouse blanche peut passer pour un praticien de votre cabinet. La communication d'un chirurgien-dentiste doit être loyale et ne pas induire en erreur : ne présentez jamais un avatar comme votre praticien ni comme un patient. [Meta](${META_LABELS}), [TikTok](${TIKTOK_INTEGRITY}) et [YouTube](${YT_GENAI}) demandent aussi d'étiqueter les vidéos IA réalistes. Les règles françaises sont expliquées dans [communication du chirurgien-dentiste sur les réseaux sociaux](guide:communication-chirurgien-dentiste-reseaux-sociaux).`,
        `Que permet la licence ? ${c("synthesia-ads", "fr")}. ${c("synthesia-condition", "fr")}. Lisez les conditions de votre outil avant de sponsoriser une publication ou de faire parler un avatar d'une maladie.`,
        `Qui vérifie le texte ? ${c("heygen-accuracy", "fr")}. Un avatar prononce « sans douleur », « garanti » ou une remise aussi facilement que le reste : chaque script demande la même vérification que toute communication en santé.`,
      ],
    },
    {
      heading: "Quand DentVideo convient-il ?",
      paragraphs: [
        "DentVideo convient à un cabinet qui veut de courtes vidéos d'information patient chaque semaine sans les écrire, les tourner ni les vérifier lui-même. Chaque lundi, il livre cinq vidéos verticales commentées et sous-titrées sur des soins que vous proposez, à votre logo et à vos couleurs, dans l'une de dix langues, avec la voix féminine ou masculine de votre choix. Le logiciel vérifie chaque script au regard des règles de communication et de l'exactitude clinique avant que vous le voyiez. Rien n'est publié sans votre validation, et c'est vous qui publiez.",
        "Il n'y a ni avatar, ni faux praticien, ni patient : la voix est synthétique et les images d'arrière-plan montrent des objets et des pièces vides, jamais de personnes. La question du présentateur ne se pose donc pas, mais votre visage n'apparaît que si vous vous filmez : avec l'offre Practice, DentVideo découpe vos enregistrements faits au téléphone en clips sous-titrés. Il ne fait pas de longues vidéos de formation, ne gère pas de publicité et ne répond pas aux commentaires. [Voyez un aperçu avec votre logo](start:) avant de décider.",
      ],
    },
    {
      heading: "Peut-on utiliser les deux ?",
      paragraphs: [
        "Oui. Un cabinet peut utiliser l'avatar de son praticien pour une vidéo d'accueil ou la formation de l'équipe, et DentVideo pour les vidéos d'information de la semaine. Une seule personne devrait valider tout ce qui paraît au nom du cabinet. Ce que DentVideo produit chaque semaine est décrit dans [vidéos de présentation des soins](video:videos-traitements-cabinet-dentaire), et les sujets utiles dans [vidéos d'information patient au cabinet dentaire](guide:videos-information-patient-dentaire).",
      ],
    },
  ],
  faq: [
    { q: "DentVideo est-il un générateur d'avatars IA ?", a: "Non. DentVideo réalise des vidéos commentées et sous-titrées sans présentateur à l'écran, et il écrit et vérifie les scripts pour vous. Un outil d'avatars transforme un script que vous fournissez en vidéo lue par un présentateur numérique." },
    { q: "Un cabinet dentaire peut-il utiliser un avatar IA pour l'information patient ?", a: "Oui, si le script est exact sur le plan clinique, si l'avatar n'est pas présenté comme un vrai praticien ou patient, si la licence de l'outil autorise cet usage et si vous étiquetez les vidéos IA réalistes là où la plateforme le demande. Le cabinet reste responsable de ce qu'il publie." },
    { q: "Puis-je créer un avatar de moi-même ?", a: "Plusieurs outils proposent un avatar personnalisé à partir de vos enregistrements, avec votre consentement. Cela évite des tournages, mais chaque script doit être vérifié avant de paraître sous votre nom." },
    { q: "Qu'est-ce qui prend le moins de temps chaque semaine ?", a: "DentVideo, car les vidéos arrivent écrites, commentées, sous-titrées et vérifiées, et vous les validez. Avec un outil d'avatars, quelqu'un écrit et vérifie chaque script et génère chaque vidéo." },
    { q: "Faut-il signaler qu'une vidéo avec avatar est faite par IA ?", a: `Meta, TikTok et YouTube demandent d'étiqueter les vidéos IA réalistes, via un réglage au moment de publier (voir l'[aide YouTube](${YT_GENAI})). Vérifiez aussi les recommandations de votre Ordre.` },
  ],
  guides: ["communication-chirurgien-dentiste-reseaux-sociaux", "videos-information-patient-dentaire", "videos-pour-cabinets-dentaires"],
  published: DATE,
  reviewed: DATE,
};

const TR: SolutionPage = {
  locale: "tr",
  slug: "dentvideo-mu-heygen-mi-yapay-zeka-avatar",
  kind: "vs-avatar",
  nav: "DentVideo mu, avatar aracı mı",
  anchor: "diş kliniği videoları için DentVideo mu, HeyGen gibi bir yapay zekâ avatar aracı mı",
  blurb: "HeyGen ve Synthesia'nın avatar araçları hakkında yayımladıkları, klinik avatar videosu paylaşmadan önce neyi kontrol etmeli ve hangisi ne zaman uygun.",
  queries: ["heygen nedir", "heygen ücretli mi", "yapay zeka avatar video", "synthesia nedir"],
  seoTitle: "DentVideo mu, HeyGen mi? Diş kliniği videoları için",
  seoDescription:
    "HeyGen ve Synthesia metninizi yapay zekâ avatarlı videoya çevirir; DentVideo haftada beş diş videosunu yazar, kontrol eder ve seslendirir.",
  h1: "DentVideo mu, HeyGen gibi bir yapay zekâ avatar aracı mı: diş kliniğine hangisi uyar?",
  intro:
    "HeyGen ya da Synthesia gibi bir yapay zekâ avatar aracı, sizin yazdığınız metni dijital bir sunucunun okuduğu bir videoya, birçok dilde çevirir. DentVideo diş klinikleri için yazılımdır: konuları tedavilerinizden seçer, her metni yazar, sağlık tanıtım kuralları ve klinik doğruluk açısından kontrol eder, haftada beş videoyu seslendirip altyazılar. Avatar araçları daha fazla yaratıcı kontrol verir; DentVideo daha az zamanınızı alır.",
  sections: [
    {
      heading: "HeyGen'in planları hakkında yayımladıkları",
      paragraphs: [
        "Şirketin kendi sayfasından, okuduğumuz tarihle aktarılmıştır. Planlar ve fiyatlar değişir; satın almadan önce sayfayı kontrol edin.",
        `${c("heygen-plans", "tr")}.`,
        "Kısacası: avatar aracı size bir sunucu, bir ses ve birçok dil verir. Sunucunun ne söyleyeceği size kalır.",
      ],
    },
    {
      heading: "İş iş karşılaştırma: DentVideo ve avatar aracı",
      paragraphs: [],
      table: {
        caption: "DentVideo ve bir yapay zekâ avatar aracı, iş iş",
        columns: ["İş", "DentVideo", "Avatar aracı (siz yaparsınız)"],
        rows: [
          ["Konuları seçmek", "Belirttiğiniz tedavilerden ve hastaların sorularından", "Siz"],
          ["Metni yazmak", "Hastalar için, Türkçe, siz ya da sen hitabıyla yazılır", "Siz ya da genel bir yapay zekâ yazı asistanı"],
          ["Tanıtım kurallarını ve klinik doğruluğu kontrol etmek", "Yazılım her metni siz görmeden kontrol eder; onayı siz verirsiniz", "Sizin sorumluluğunuz"],
          ["Ekranda kim görünür", "Kimse: seslendirme, nesnelerin ve boş mekânların görsellerinin üzerinde; insan yok", "Hazır bir avatar ya da onayı alınmış gerçek bir kişinin özel avatarı"],
          ["Logo, renkler, altyazı", "Her videoda; altyazı videoya gömülü", "Sizin uyguladığınız araçlar"],
          ["Süre ve kullanım", "Sosyal medya için kısa dikey videolar; bekleme salonunda da kullanılabilir", "Kısa kliplerden uzun eğitim videolarına"],
          ["Haftalık zamanınız", "Beş videoyu onaylamak için birkaç dakika", "Genellikle saatler: yazmak, kontrol etmek, üretmek, düzenlemek"],
        ],
        note: "Avatar araçları birbirinden farklıdır ve sık değişir. Sağ sütun genel çalışma biçimini anlatır, tek bir ürünün özellik listesini değil.",
      },
    },
    {
      heading: "Avatar aracı ne zaman daha doğru seçim?",
      paragraphs: ["Avatar aracı şu durumlarda daha doğru seçimdir:"],
      list: [
        "birçok videoda tanınan bir sunucu istiyorsanız, örneğin hekiminizin onayıyla hazırlanmış kendi avatarı, her videoyu ayrı çekmeden;",
        "kısa paylaşımlar yerine uzun videolara ihtiyacınız varsa: ekip eğitimi, yeni personelin işe alıştırılması, klinik tanıtım turu;",
        "ekibinizde zaten metin yazan ve her ifadeyi kontrol edecek zamanı ve bilgisi olan biri varsa;",
        "çektiğiniz videoları başka dillere çevirmek ya da seslendirmek istiyorsanız;",
        "her sahneye kendiniz karar vermek istiyorsanız.",
      ],
      after: ["Video yapmaktan hoşlanan bir klinik için bu kontrol harcanan zamana değer. Aşağıdaki üç kontrol, bir kliniğin paylaştığı her avatar videosu için geçerlidir."],
    },
    {
      heading: "Diş kliniği avatar videosu paylaşmadan önce üç kontrol",
      paragraphs: [],
      ordered: true,
      list: [
        `Konuşan kim gibi görünüyor? Beyaz önlüklü hazır bir avatar, kliniğinizdeki bir hekim gibi algılanabilir. Sağlık tanıtımında yanıltıcı ifade yasaktır; bir avatarı asla hekiminiz ya da hastanız gibi sunmayın. [Meta](${META_LABELS}), [TikTok](${TIKTOK_INTEGRITY}) ve [YouTube](${YT_GENAI}) gerçekçi yapay zekâ videolarının etiketlenmesini de ister. Türkiye'deki kurallar için [diş hekimi reklam yasağı](guide:dis-hekimi-reklam-yasagi) ve [diş hekimleri sosyal medyada yapay zekâ kullanabilir mi?](guide:dis-hekimi-yapay-zeka-sosyal-medya-kvkk) rehberlerine bakın.`,
        `Lisans neye izin veriyor? ${c("synthesia-ads", "tr")}. ${c("synthesia-condition", "tr")}. Bir paylaşımı öne çıkarmadan ya da bir avatara hastalıktan söz ettirmeden önce kullandığınız aracın koşullarını okuyun.`,
        `Metni kim kontrol ediyor? ${c("heygen-accuracy", "tr")}. Avatar “ağrısız”, “garantili” ya da bir indirim ifadesini de aynı akıcılıkla okur; bu yüzden her metin, diğer tüm sağlık tanıtımları gibi kontrol edilmelidir.`,
      ],
    },
    {
      heading: "DentVideo ne zaman uygundur?",
      paragraphs: [
        "DentVideo, her hafta kısa hasta bilgilendirme videoları isteyen ama bunları kendisi yazmak, çekmek ya da kontrol etmek istemeyen kliniğe uygundur. Her pazartesi, sunduğunuz tedaviler hakkında beş seslendirilmiş ve altyazılı dikey video gelir; logonuz ve renklerinizle, on dilden birinde, seçtiğiniz kadın ya da erkek sesle. Yazılım her metni siz görmeden önce tanıtım kuralları ve klinik doğruluk açısından kontrol eder. Onayınız olmadan hiçbir şey yayımlanmaz ve paylaşımı siz yaparsınız.",
        "Avatar, sahte hekim ya da hasta yoktur: seslendirme sentetik bir sestir, arka plan görsellerinde yalnızca nesneler ve boş mekânlar görünür, insan yoktur. Böylece sunucu sorusu ortadan kalkar, ama siz kayıt yapmadıkça yüzünüz de görünmez: Practice planında DentVideo telefonla çektiğiniz kayıtları altyazılı kısa kliplere böler. Uzun eğitim videoları yapmaz, reklam yönetmez, yorumlara cevap vermez. Karar vermeden önce [logonuzla canlı önizlemeyi görün](start:).",
      ],
    },
    {
      heading: "İkisi birlikte kullanılabilir mi?",
      paragraphs: [
        "Evet. Bir klinik, karşılama videosu ya da ekip eğitimi için hekiminin avatarını, haftalık bilgilendirme paylaşımları için DentVideo'yu kullanabilir. Kliniğin adıyla çıkan her şeyi tek bir kişi onaylamalıdır. Kendiniz çekmekten ajansa kadar diğer yollar [hasta bilgilendirme videosu hazırlamanın beş yolu](video:dis-klinigi-hasta-bilgilendirme-videosu-hazirlama-yollari) sayfasında, konu fikirleri [hasta bilgilendirme videoları](guide:hasta-bilgilendirme-videolari) rehberinde.",
      ],
    },
  ],
  faq: [
    { q: "DentVideo bir yapay zekâ avatar oluşturucu mu?", a: "Hayır. DentVideo ekranda sunucu olmadan seslendirilmiş ve altyazılı videolar yapar; metinleri sizin için yazar ve kontrol eder. Avatar aracı ise sizin verdiğiniz metni dijital bir sunucunun okuduğu videoya çevirir." },
    { q: "Diş kliniği hasta bilgilendirme videoları için yapay zekâ avatarı kullanabilir mi?", a: "Metin klinik olarak doğruysa, avatar gerçek bir hekim ya da hasta gibi sunulmuyorsa, aracın lisansı bu kullanıma izin veriyorsa ve platformun istediği yerde gerçekçi yapay zekâ videosunu etiketliyorsanız evet. Paylaşılan içerikten klinik sorumludur." },
    { q: "Kendi avatarımı oluşturabilir miyim?", a: "Birkaç avatar aracı, onayınızla kendi kayıtlarınızdan özel bir avatar oluşturur. Çekim zamanından tasarruf ettirir, ama her metin adınızla yayımlanmadan önce yine kontrol edilmelidir." },
    { q: "Hangisi haftada daha az zaman alır?", a: "DentVideo; videolar yazılmış, seslendirilmiş, altyazılanmış ve kontrol edilmiş olarak gelir, siz onaylarsınız. Avatar aracında ise birinin her metni yazıp kontrol etmesi ve her videoyu üretmesi gerekir." },
    { q: "Avatar videosunda yapay zekâ etiketi gerekir mi?", a: `Meta, TikTok ve YouTube gerçekçi yapay zekâ videolarının paylaşırken bir ayarla etiketlenmesini ister (bkz. [YouTube Yardım](${YT_GENAI})). Kişisel veriler ve yapay zekâ için [yapay zekâ ve KVKK rehberine](guide:dis-hekimi-yapay-zeka-sosyal-medya-kvkk) bakın.` },
  ],
  guides: ["dis-hekimi-yapay-zeka-sosyal-medya-kvkk", "dis-hekimi-reklam-yasagi", "hasta-bilgilendirme-videolari", "sosyal-medyada-doktor-onermek-yasak-mi"],
  published: DATE,
  reviewed: DATE,
};

const JA: SolutionPage = {
  locale: "ja",
  slug: "dentvideo-heygen-ai-avatar-hikaku",
  kind: "vs-avatar",
  nav: "DentVideoとAIアバターツール",
  anchor: "歯科医院の動画づくり：DentVideoとHeyGenなどのAIアバターツールの違い",
  blurb: "HeyGenとSynthesiaが自社ページで公開している内容、歯科医院がアバター動画を投稿する前に確認すること、それぞれが向いている場面。",
  queries: ["heygen 料金", "heygen 使い方", "aiアバター 動画作成", "歯科 患者説明 動画"],
  seoTitle: "DentVideoとHeyGenの違い：歯科医院の動画はどちらが合う？",
  seoDescription:
    "HeyGenやSynthesiaは台本をAIアバター動画にするツール。DentVideoは歯科医院向けに原稿作成からチェック、ナレーションまで行い毎週5本を届けます。向き不向きを整理。",
  h1: "DentVideoとHeyGenなどのAIアバターツール：歯科医院に合うのはどちらか",
  intro:
    "HeyGenやSynthesiaのようなAIアバターツールは、医院側が書いた台本を、デジタルの話し手が読み上げる動画に多言語で変換します。DentVideoは歯科医院向けのソフトウェアで、診療内容からテーマを選び、原稿を書き、医療広告ガイドラインと臨床的な正確さの観点からチェックしたうえで、ナレーションと字幕を付けた動画を毎週5本届けます。表現の自由度はアバターツール、手間の少なさはDentVideoです。",
  sections: [
    {
      heading: "HeyGenが公開している料金プラン",
      paragraphs: [
        "各社の自社ページから、確認した日付とともに引用しています。プランや価格は変わるため、購入前にページを確認してください。",
        `${c("heygen-plans", "ja")}。`,
        "つまり、アバターツールが用意するのは話し手と声と多言語対応です。何を話させるかは医院側が決めます。",
      ],
    },
    {
      heading: "作業ごとの比較：DentVideoとアバターツール",
      paragraphs: [],
      table: {
        caption: "DentVideoとAIアバターツール：作業ごとの比較",
        columns: ["作業", "DentVideo", "AIアバターツール（医院側で行う）"],
        rows: [
          ["テーマを選ぶ", "登録した診療内容と患者さんのよくある質問から", "医院側"],
          ["原稿を書く", "患者さん向けに、日本語で書かれる", "医院側、または汎用のAI文章アシスタント"],
          ["医療広告ガイドラインと臨床面のチェック", "院長先生が見る前にソフトウェアがすべての原稿をチェックし、承認は医院側", "医院側の責任"],
          ["画面に映る人物", "なし。物や無人の室内の画像にナレーション。人物は登場しない", "ストックアバター、または本人の同意を得た実在の人物のカスタムアバター"],
          ["ロゴ・カラー・字幕", "すべての動画に。字幕は焼き込み", "医院側でツールを使って設定"],
          ["長さと用途", "SNS向けの短い縦型動画。待合室でも使える", "短いクリップから長い研修動画まで"],
          ["毎週の手間", "5本を確認して承認する数分", "原稿作成、チェック、生成、編集で多くは数時間"],
        ],
        note: "アバターツールは製品ごとに異なり、頻繁に変わります。右の列は一般的な作業の流れであり、特定の製品の機能一覧ではありません。",
      },
    },
    {
      heading: "アバターツールが向いているのはどんな場合か",
      paragraphs: ["次のような場合は、アバターツールが向いています。"],
      list: [
        "院長先生本人の同意を得て作ったアバターなど、同じ話し手で多くの動画を、毎回撮影せずに作りたい場合。",
        "SNS用の短い動画ではなく、スタッフ研修や新人教育、医院紹介など長めの動画が必要な場合。",
        "院内にすでに原稿を書く人がいて、すべての表現を確認する時間と知識がある場合。",
        "撮影済みの動画を他の言語に翻訳・吹き替えしたい場合。",
        "すべての場面を自分たちで決めたい場合。",
      ],
      after: ["動画づくりが好きな医院にとっては、その自由度は手間に見合います。ただし、医院が投稿するアバター動画には、次の3つの確認が欠かせません。"],
    },
    {
      heading: "歯科医院がアバター動画を投稿する前の3つの確認",
      paragraphs: [],
      ordered: true,
      list: [
        `誰が話しているように見えるか。白衣を着たストックアバターは、医院の歯科医師に見えることがあります。医療広告ガイドラインは虚偽・誇大な広告を禁じており、アバターを院長先生や患者さんであるかのように見せるのは避けてください。[Meta](${META_LABELS})、[TikTok](${TIKTOK_INTEGRITY})、[YouTube](${YT_GENAI})も、本物と見分けにくいAI動画にはラベル表示を求めています。詳しくは[医療広告ガイドラインと歯科医院のSNS](guide:iryo-kokoku-guideline-shika-sns)をご覧ください。`,
        `ライセンスで何が認められているか。${c("synthesia-ads", "ja")}。${c("synthesia-condition", "ja")}。投稿を広告として配信する前や、アバターに病気について話させる前に、使っているツールの規約を確認してください。`,
        `原稿は誰がチェックするか。${c("heygen-accuracy", "ja")}。アバターは「痛くない」「必ず治る」といった表現や割引の案内も同じように滑らかに読み上げます。ほかの医療広告と同じく、原稿ごとの確認が必要です。`,
      ],
    },
    {
      heading: "DentVideoが合うのはどんな医院か",
      paragraphs: [
        "DentVideoは、毎週短い患者説明動画を投稿したいものの、原稿作成や撮影、表現のチェックまで自院で行う余裕がない医院に向いています。毎週月曜日に、医院が行っている診療についての縦型動画5本を、ナレーションと字幕付きで、医院のロゴとカラーで届けます。対応言語は10言語で、ナレーションは女性・男性から選べます。すべての原稿は、院長先生が見る前に医療広告ガイドラインと臨床的な正確さの観点からソフトウェアでチェックされます。承認するまで何も公開されず、投稿は医院のアカウントから行います。",
        "アバターや架空の歯科医師・患者は登場しません。ナレーションは合成音声で、背景画像は物や無人の室内だけを映し、人物は映りません。そのため話し手の問題は起きませんが、先生ご自身の顔は、撮影しない限り登場しません。Practiceプランでは、スマートフォンで撮影した先生の動画を字幕付きの短いクリップに編集します。長い研修動画の制作、広告運用、コメント返信は行いません。決める前に[ロゴ入りのプレビューをご覧ください](start:)。",
      ],
    },
    {
      heading: "両方を使うことはできるか",
      paragraphs: [
        "できます。医院紹介や研修には院長先生のアバターを、毎週の患者説明動画にはDentVideoを、という使い分けも考えられます。医院の名前で公開するものは、一人の責任者がすべて承認する体制にしてください。DentVideoが毎週作るものは[歯科医院の患者説明動画・SNS動画](video:shika-kanja-setsumei-doga)、テーマの選び方は[歯科の患者説明動画：テーマ一覧と作り方](guide:shika-kanja-setsumei-doga-theme)にまとめています。",
      ],
    },
  ],
  faq: [
    { q: "DentVideoはAIアバター作成ツールですか？", a: "いいえ。DentVideoは画面に話し手が登場しない、ナレーションと字幕付きの動画を作り、原稿の作成とチェックも行います。アバターツールは、医院側が用意した台本をデジタルの話し手が読む動画にします。" },
    { q: "歯科医院が患者説明動画にAIアバターを使ってもよいですか？", a: "原稿が臨床的に正確であること、アバターを実在の歯科医師や患者のように見せないこと、ツールのライセンスがその使い方を認めていること、プラットフォームが求める場合にAIのラベルを付けることが前提です。公開した内容の責任は医院にあります。" },
    { q: "自分自身のアバターは作れますか？", a: "本人の同意のもと、撮影した映像から自分のアバターを作れるツールもあります。撮影の手間は減りますが、先生の名前で公開する前に原稿の確認は必要です。" },
    { q: "毎週の手間が少ないのはどちらですか？", a: "DentVideoです。原稿、ナレーション、字幕、チェックが済んだ状態で届き、医院は承認するだけです。アバターツールでは、誰かが毎回原稿を書いて確認し、動画を生成します。" },
    { q: "アバター動画にはAIのラベルが必要ですか？", a: `Meta、TikTok、YouTubeは、本物と見分けにくいAI動画に投稿時の設定でラベルを付けるよう求めています（[YouTubeヘルプ](${YT_GENAI})参照）。医療広告としての表現は[医療広告ガイドラインと歯科医院のSNS](guide:iryo-kokoku-guideline-shika-sns)で確認してください。` },
  ],
  guides: ["iryo-kokoku-guideline-shika-sns", "shika-kanja-setsumei-doga-theme", "shika-iin-sns-toko-naiyo"],
  published: DATE,
  reviewed: DATE,
};

const AR: SolutionPage = {
  locale: "ar",
  slug: "dentvideo-am-heygen-afatar-iyadat-al-asnan",
  kind: "vs-avatar",
  nav: "DentVideo أم أداة أفاتار",
  anchor: "DentVideo أم أداة أفاتار بالذكاء الاصطناعي مثل HeyGen لفيديوهات عيادة الأسنان",
  blurb: "ما تنشره HeyGen وSynthesia عن أدوات الأفاتار، وما تتحقق منه العيادة قبل نشر فيديو بأفاتار، ومتى يناسب كل خيار.",
  queries: ["heygen بالعربي", "فيديو ذكاء اصطناعي يتكلم", "avatar ذكاء اصطناعي", "افاتار ذكاء اصطناعي"],
  seoTitle: "DentVideo أم HeyGen لفيديوهات عيادة الأسنان التثقيفية؟",
  seoDescription:
    "تحوّل HeyGen وSynthesia نصّك إلى فيديو بأفاتار ذكاء اصطناعي، بينما يكتب DentVideo ويراجع ويعلّق صوتياً خمسة فيديوهات أسنان أسبوعياً. متى يناسب كلٌّ منهما؟",
  h1: "DentVideo أم أداة أفاتار بالذكاء الاصطناعي مثل HeyGen: أيهما يناسب عيادة الأسنان؟",
  intro:
    "أداة الأفاتار بالذكاء الاصطناعي، مثل HeyGen أو Synthesia، تحوّل نصاً تكتبونه إلى فيديو يقرؤه مقدّم رقمي، وبلغات كثيرة. أما DentVideo فبرنامج لعيادات الأسنان: يختار المواضيع من علاجاتكم، ويكتب كل نص، ويراجعه وفق ضوابط الإعلان الصحي والدقة السريرية، ثم يضيف التعليق الصوتي والترجمة النصية لخمسة فيديوهات كل أسبوع. أداة الأفاتار تمنح حرية أكبر في الإخراج، وDentVideo يأخذ من وقتكم أقل.",
  sections: [
    {
      heading: "ما تنشره HeyGen عن خططها",
      paragraphs: [
        "منقول من صفحة الشركة نفسها مع تاريخ اطلاعنا عليها. الخطط والأسعار تتغير، فراجعوا الصفحة قبل الشراء.",
        `${c("heygen-plans", "ar")}.`,
        "باختصار: تعطيكم أداة الأفاتار مقدّماً وصوتاً ولغات كثيرة، أما ما يقوله المقدّم فمسؤوليتكم.",
      ],
    },
    {
      heading: "مهمة بمهمة: DentVideo وأداة الأفاتار",
      paragraphs: [],
      table: {
        caption: "DentVideo وأداة أفاتار بالذكاء الاصطناعي، مهمة بمهمة",
        columns: ["المهمة", "DentVideo", "أداة أفاتار (تقومون بها أنتم)"],
        rows: [
          ["اختيار المواضيع", "من العلاجات التي تحددونها ومن أسئلة المرضى", "أنتم"],
          ["كتابة النص", "يُكتب للمرضى بالعربية", "أنتم، أو مساعد كتابة عام بالذكاء الاصطناعي"],
          ["مراجعة ضوابط الإعلان والدقة السريرية", "يراجع البرنامج كل نص قبل أن يصلكم، والاعتماد لكم", "مسؤوليتكم"],
          ["من يظهر على الشاشة", "لا أحد: تعليق صوتي على صور أشياء وغرف فارغة، دون أشخاص", "أفاتار جاهز، أو أفاتار مخصّص لشخص حقيقي بموافقته"],
          ["الشعار والألوان والترجمة النصية", "في كل فيديو، مع ترجمة نصية مدمجة", "أدوات تطبّقونها بأنفسكم"],
          ["المدة والاستخدام", "فيديوهات عمودية قصيرة لوسائل التواصل، وتصلح لغرفة الانتظار", "من مقاطع قصيرة إلى فيديوهات تدريب طويلة"],
          ["وقتكم كل أسبوع", "دقائق قليلة لاعتماد خمسة فيديوهات", "ساعات غالباً: كتابة ومراجعة وتوليد وتحرير"],
        ],
        note: "تختلف أدوات الأفاتار فيما بينها وتتغير كثيراً. يصف العمود الأيسر طريقة العمل المعتادة، لا قائمة ميزات منتج بعينه.",
      },
    },
    {
      heading: "متى تكون أداة الأفاتار الخيار المناسب؟",
      paragraphs: ["تكون أداة الأفاتار الخيار المناسب عندما:"],
      list: [
        "تريدون مقدّماً واحداً معروفاً في فيديوهات كثيرة، مثل أفاتار لطبيب العيادة يُصنع بموافقته، دون تصوير كل فيديو؛",
        "تحتاجون فيديوهات طويلة، كتدريب الفريق أو تعريف الموظفين الجدد أو جولة في العيادة، لا منشورات قصيرة؛",
        "لديكم في الفريق من يكتب النصوص ولديه الوقت والمعرفة لمراجعة كل عبارة؛",
        "تريدون ترجمة فيديوهات صوّرتموها أو دبلجتها إلى لغات أخرى؛",
        "تريدون التحكم في كل مشهد.",
      ],
      after: ["للعيادة التي تحب صناعة الفيديو، تستحق هذه الحرية الوقت المبذول. والفحوص الثلاثة أدناه تنطبق على كل فيديو بأفاتار تنشره عيادة."],
    },
    {
      heading: "ثلاثة فحوص قبل أن تنشر عيادة الأسنان فيديو بأفاتار",
      paragraphs: [],
      ordered: true,
      list: [
        `من يبدو أنه يتكلم؟ قد يبدو أفاتار جاهز بمعطف أبيض كأنه طبيب في عيادتكم. والإعلان الصحي لا يجوز أن يكون مضللاً، فلا تقدّموا الأفاتار أبداً على أنه طبيبكم أو أحد مرضاكم. كما تطلب [Meta](${META_LABELS}) و[TikTok](${TIKTOK_INTEGRITY}) و[YouTube](${YT_GENAI}) وسم فيديوهات الذكاء الاصطناعي الواقعية. وللاطلاع على الضوابط في الإمارات والسعودية اقرؤوا [ضوابط الإعلان الصحي لعيادات الأسنان في الخليج](guide:dawabit-ilan-iyadat-al-asnan-al-khaleej).`,
        `ماذا تسمح الرخصة؟ ${c("synthesia-ads", "ar")}. ${c("synthesia-condition", "ar")}. اقرؤوا شروط الأداة التي تستخدمونها قبل ترويج أي منشور أو جعل الأفاتار يتحدث عن حالة مرضية.`,
        `من يراجع النص؟ ${c("heygen-accuracy", "ar")}. يقرأ الأفاتار عبارات مثل «بدون ألم» أو «نتائج مضمونة» أو عرض خصم بالسلاسة نفسها، لذلك يحتاج كل نص إلى المراجعة نفسها التي يحتاجها أي إعلان صحي.`,
      ],
    },
    {
      heading: "متى يناسب DentVideo؟",
      paragraphs: [
        "يناسب DentVideo العيادة التي تريد فيديوهات توعوية قصيرة كل أسبوع دون أن تكتبها أو تصوّرها أو تراجعها بنفسها. كل يوم اثنين يصلكم خمسة فيديوهات عمودية بتعليق صوتي وترجمة نصية عن علاجات تقدّمونها، بشعار عيادتكم وألوانها، بإحدى اللغات العشر، وبصوت نسائي أو رجالي تختارونه. يراجع البرنامج كل نص وفق ضوابط الإعلان الصحي والدقة السريرية قبل أن تروه. لا يُنشر شيء قبل اعتمادكم، وأنتم من ينشر.",
        "لا أفاتار ولا أطباء أو مرضى وهميون: التعليق الصوتي صوت مُولَّد، وصور الخلفية تُظهر أشياء وغرفاً فارغة دون أشخاص. بذلك لا تنشأ مسألة المقدّم، لكن وجهكم لا يظهر إلا إذا سجّلتم بأنفسكم: في خطة Practice يقطّع DentVideo تسجيلاتكم بالهاتف إلى مقاطع قصيرة مترجمة. لا يصنع فيديوهات تدريب طويلة، ولا يدير الإعلانات، ولا يرد على التعليقات. [شاهدوا معاينة حية بشعاركم](start:) قبل أن تقرروا.",
      ],
    },
    {
      heading: "هل يمكن استخدام الاثنين معاً؟",
      paragraphs: [
        "نعم. قد تستخدم العيادة أفاتار طبيبها لفيديو ترحيبي أو لتدريب الفريق، وDentVideo لفيديوهات التوعية الأسبوعية. ليكن شخص واحد مسؤولاً عن اعتماد كل ما يُنشر باسم العيادة. ما يصنعه DentVideo كل أسبوع موضّح في [فيديوهات توعوية لعيادات الأسنان كل أسبوع](video:fidyohat-iyadat-al-asnan)، وأفكار المواضيع في [فيديوهات توعية المرضى لعيادات الأسنان](guide:fidyohat-tawiyat-al-marda-iyadat-al-asnan).",
      ],
    },
  ],
  faq: [
    { q: "هل DentVideo أداة لصنع الأفاتار بالذكاء الاصطناعي؟", a: "لا. يصنع DentVideo فيديوهات بتعليق صوتي وترجمة نصية دون مقدّم على الشاشة، ويكتب النصوص ويراجعها عنكم. أما أداة الأفاتار فتحوّل نصاً تقدّمونه إلى فيديو يقرؤه مقدّم رقمي." },
    { q: "هل يجوز لعيادة الأسنان استخدام أفاتار بالذكاء الاصطناعي في فيديوهات توعية المرضى؟", a: "نعم، إذا كان النص صحيحاً سريرياً، ولم يُقدَّم الأفاتار على أنه طبيب أو مريض حقيقي، وكانت رخصة الأداة تسمح بهذا الاستخدام، ووسمتم الفيديو الواقعي المصنوع بالذكاء الاصطناعي حيث تطلب المنصة ذلك. وتبقى العيادة مسؤولة عمّا تنشره، بما في ذلك تصاريح الإعلان الصحي." },
    { q: "هل أستطيع صنع أفاتار لنفسي؟", a: "تتيح عدة أدوات أفاتاراً مخصّصاً من تسجيلاتكم وبموافقتكم. يوفّر ذلك وقت التصوير، لكن كل نص يحتاج إلى مراجعة قبل أن يُنشر باسمكم." },
    { q: "أيهما يأخذ وقتاً أقل كل أسبوع؟", a: "DentVideo، لأن الفيديوهات تصل مكتوبة ومسجّلة صوتياً ومترجمة نصياً ومراجَعة، وأنتم تعتمدونها. مع أداة الأفاتار يكتب أحدهم كل نص ويراجعه ويولّد كل فيديو." },
    { q: "هل يحتاج فيديو الأفاتار إلى وسم الذكاء الاصطناعي؟", a: `تطلب Meta وTikTok وYouTube وسم فيديوهات الذكاء الاصطناعي الواقعية عبر إعداد عند النشر (انظر [مساعدة YouTube](${YT_GENAI})). وراجعوا أيضاً متطلبات تصريح الإعلان الصحي في بلدكم.` },
  ],
  guides: ["dawabit-ilan-iyadat-al-asnan-al-khaleej", "fidyohat-tawiyat-al-marda-iyadat-al-asnan", "madha-tanshur-iyadat-al-asnan"],
  published: DATE,
  reviewed: DATE,
};

const PL: SolutionPage = {
  locale: "pl",
  slug: "dentvideo-czy-heygen-awatary-ai-gabinet-stomatologiczny",
  kind: "vs-avatar",
  nav: "DentVideo czy narzędzie z awatarami",
  anchor: "DentVideo czy narzędzie z awatarami AI, takie jak HeyGen, do filmów gabinetu stomatologicznego",
  blurb: "Co HeyGen i Synthesia publikują o swoich awatarach, co gabinet powinien sprawdzić przed publikacją filmu z awatarem i kiedy które rozwiązanie pasuje.",
  queries: ["heygen cennik", "heygen opinie", "mówiący awatar ai", "awatar ai generator"],
  seoTitle: "DentVideo czy HeyGen dla gabinetu stomatologicznego?",
  seoDescription:
    "HeyGen i Synthesia zamieniają scenariusz w film z awatarem AI; DentVideo pisze, sprawdza i udźwiękawia pięć filmów stomatologicznych tygodniowo.",
  h1: "DentVideo czy narzędzie z awatarami AI, takie jak HeyGen: co pasuje do gabinetu stomatologicznego?",
  intro:
    "Narzędzie z awatarami AI, takie jak HeyGen czy Synthesia, zamienia napisany przez Ciebie scenariusz w film czytany przez cyfrowego prezentera, w wielu językach. DentVideo to oprogramowanie dla gabinetów stomatologicznych: wybiera tematy z Twoich zabiegów, pisze każdy scenariusz, sprawdza go pod kątem zasad reklamy usług medycznych i poprawności klinicznej, a potem nagrywa lektora i dodaje napisy do pięciu filmów tygodniowo. Awatary dają więcej swobody, DentVideo zabiera mniej czasu.",
  sections: [
    {
      heading: "Co HeyGen publikuje o swoich planach",
      paragraphs: [
        "Cytujemy stronę firmy wraz z datą, kiedy ją czytaliśmy. Plany i ceny się zmieniają, więc przed zakupem sprawdź stronę.",
        `${c("heygen-plans", "pl")}.`,
        "W skrócie: narzędzie z awatarami daje prezentera, głos i wiele języków. To, co prezenter mówi, zależy od Ciebie.",
      ],
    },
    {
      heading: "Zadanie po zadaniu: DentVideo i narzędzie z awatarami",
      paragraphs: [],
      table: {
        caption: "DentVideo i narzędzie z awatarami AI, zadanie po zadaniu",
        columns: ["Zadanie", "DentVideo", "Narzędzie z awatarami (robisz to Ty)"],
        rows: [
          ["Wybór tematów", "Z zabiegów, które podajesz, i pytań pacjentów", "Ty"],
          ["Scenariusz", "Pisany dla pacjentów, po polsku, w formie Pan/Pani lub na ty", "Ty albo ogólny asystent AI"],
          ["Sprawdzenie zasad reklamy i poprawności klinicznej", "Oprogramowanie sprawdza każdy scenariusz, zanim go zobaczysz; zatwierdzasz Ty", "Twoja odpowiedzialność"],
          ["Kto jest na ekranie", "Nikt: lektor na tle zdjęć przedmiotów i pustych pomieszczeń, nigdy ludzi", "Gotowy awatar albo własny awatar prawdziwej osoby za jej zgodą"],
          ["Logo, kolory, napisy", "W każdym filmie, napisy wtopione w obraz", "Narzędzia, które stosujesz sam"],
          ["Długość i zastosowanie", "Krótkie pionowe filmy do mediów społecznościowych, także do poczekalni", "Od krótkich klipów po długie filmy szkoleniowe"],
          ["Twój czas co tydzień", "Kilka minut na zatwierdzenie pięciu filmów", "Zwykle godziny: pisanie, sprawdzanie, generowanie, montaż"],
        ],
        note: "Narzędzia z awatarami różnią się i często zmieniają. Prawa kolumna opisuje typowy sposób pracy, a nie listę funkcji jednego produktu.",
      },
    },
    {
      heading: "Kiedy narzędzie z awatarami to lepszy wybór?",
      paragraphs: ["Narzędzie z awatarami to lepszy wybór, gdy:"],
      list: [
        "chcesz jednego rozpoznawalnego prezentera w wielu filmach, na przykład awatara lekarza dentysty stworzonego za jego zgodą, bez nagrywania każdego filmu;",
        "potrzebujesz dłuższych filmów, np. szkoleń zespołu, wdrożenia nowych osób czy prezentacji gabinetu, a nie krótkich postów;",
        "ktoś w zespole już pisze scenariusze i ma czas oraz wiedzę, by sprawdzić każde stwierdzenie;",
        "chcesz przetłumaczyć lub zdubbingować na inne języki filmy, które już nagrałeś;",
        "chcesz decydować o każdej scenie.",
      ],
      after: ["Dla gabinetu, który lubi robić filmy, ta swoboda jest warta poświęconego czasu. Trzy sprawdzenia poniżej dotyczą każdego filmu z awatarem, który publikuje gabinet."],
    },
    {
      heading: "Trzy sprawdzenia przed publikacją filmu z awatarem",
      paragraphs: [],
      ordered: true,
      list: [
        `Kto wydaje się mówić? Gotowy awatar w białym fartuchu może wyglądać jak lekarz dentysta z Twojego gabinetu. Informacja o usługach lekarza nie może wprowadzać w błąd, więc nigdy nie przedstawiaj awatara jako swojego lekarza ani pacjenta. [Meta](${META_LABELS}), [TikTok](${TIKTOK_INTEGRITY}) i [YouTube](${YT_GENAI}) wymagają też oznaczania realistycznych filmów AI. Zasady w Polsce opisuje [reklama gabinetu stomatologicznego a Kodeks Etyki Lekarskiej](guide:reklama-gabinetu-stomatologicznego-kodeks-etyki).`,
        `Na co pozwala licencja? ${c("synthesia-ads", "pl")}. ${c("synthesia-condition", "pl")}. Przeczytaj warunki swojego narzędzia, zanim podbijesz post albo każesz awatarowi mówić o chorobie.`,
        `Kto sprawdza tekst? ${c("heygen-accuracy", "pl")}. Awatar przeczyta „bez bólu”, „gwarancję efektu” czy rabat równie płynnie jak wszystko inne, więc każdy scenariusz wymaga tej samej kontroli co każda informacja o usługach medycznych.`,
      ],
    },
    {
      heading: "Kiedy pasuje DentVideo?",
      paragraphs: [
        "DentVideo pasuje do gabinetu, który chce co tydzień publikować krótkie filmy edukacyjne, ale nie chce ich sam pisać, nagrywać ani sprawdzać. W każdy poniedziałek dostarcza pięć pionowych filmów z lektorem i napisami o zabiegach, które oferujesz, z Twoim logo i kolorami, w jednym z dziesięciu języków, z wybranym głosem kobiecym lub męskim. Oprogramowanie sprawdza każdy scenariusz pod kątem zasad reklamy i poprawności klinicznej, zanim go zobaczysz. Nic nie zostanie opublikowane bez Twojej zgody, a publikujesz Ty.",
        "Nie ma awatarów, fałszywych lekarzy ani pacjentów: głos jest syntetyczny, a zdjęcia w tle pokazują przedmioty i puste pomieszczenia, nigdy ludzi. Problem prezentera nie powstaje, ale Twoja twarz pojawi się tylko wtedy, gdy sam się nagrasz: w planie Practice DentVideo tnie Twoje nagrania z telefonu na krótkie klipy z napisami. Nie robi długich filmów szkoleniowych, nie prowadzi reklam i nie odpowiada na komentarze. [Zobacz podgląd z własnym logo](start:), zanim zdecydujesz.",
      ],
    },
    {
      heading: "Czy można używać obu?",
      paragraphs: [
        "Tak. Gabinet może użyć awatara swojego lekarza do filmu powitalnego lub szkolenia zespołu, a DentVideo do cotygodniowych filmów edukacyjnych. Jedna osoba powinna zatwierdzać wszystko, co ukazuje się pod nazwą gabinetu. Co DentVideo przygotowuje co tydzień, opisuje strona [filmy dla gabinetu stomatologicznego](video:filmy-marketing-stomatologiczny), a tematy poradnik [filmy edukacyjne dla pacjentów](guide:filmy-edukacyjne-dla-pacjentow-gabinet-stomatologiczny).",
      ],
    },
  ],
  faq: [
    { q: "Czy DentVideo to generator awatarów AI?", a: "Nie. DentVideo tworzy filmy z lektorem i napisami bez prezentera na ekranie, a scenariusze pisze i sprawdza za Ciebie. Narzędzie z awatarami zamienia dostarczony przez Ciebie scenariusz w film czytany przez cyfrowego prezentera." },
    { q: "Czy gabinet stomatologiczny może użyć awatara AI w filmach edukacyjnych?", a: "Tak, jeśli scenariusz jest poprawny klinicznie, awatar nie udaje prawdziwego lekarza ani pacjenta, licencja narzędzia pozwala na takie użycie, a realistyczne filmy AI oznaczasz tam, gdzie wymaga tego platforma. Za publikację odpowiada gabinet." },
    { q: "Czy mogę stworzyć własnego awatara?", a: "Kilka narzędzi oferuje własnego awatara z Twoich nagrań, za Twoją zgodą. Oszczędza to nagrywanie, ale każdy scenariusz trzeba sprawdzić, zanim ukaże się pod Twoim nazwiskiem." },
    { q: "Co zajmuje mniej czasu co tydzień?", a: "DentVideo, bo filmy przychodzą napisane, nagrane, z napisami i sprawdzone, a Ty je zatwierdzasz. Przy narzędziu z awatarami ktoś pisze i sprawdza każdy scenariusz i generuje każdy film." },
    { q: "Czy film z awatarem trzeba oznaczyć jako AI?", a: `Meta, TikTok i YouTube wymagają oznaczania realistycznych filmów AI ustawieniem przy publikacji (zob. [pomoc YouTube](${YT_GENAI})). Sprawdź też, co o informowaniu pacjentów mówią zasady samorządu lekarskiego.` },
  ],
  guides: ["reklama-gabinetu-stomatologicznego-kodeks-etyki", "filmy-edukacyjne-dla-pacjentow-gabinet-stomatologiczny", "co-publikowac-gabinet-stomatologiczny"],
  published: DATE,
  reviewed: DATE,
};

/** One page per site language, all of kind "vs-avatar" (one hreflang group, English x-default). */
export const ANSWERS_AVATAR: SolutionPage[] = [TR, DE, ES, FR, EN, JA, AR, PL];
