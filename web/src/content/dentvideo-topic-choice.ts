import type { Locale } from "./dentvideo";
import { asLocale } from "@/lib/dentvid/locale";

/**
 * "Who chooses the topics?" in the app (library and settings), owner direction
 * 2026-12-06: the clinic gets real choices, with DentVideo's own plan as the
 * default.
 *
 *  - the mode: "DentVideo chooses" (default; up to AUTO_MODE_TOPICS of the
 *    clinic's own topics a week are made first) or "I choose" (up to
 *    OWN_MODE_TOPICS of its topics fill the week, DentVideo plans the rest);
 *  - topic ideas: a short catalogue of patient questions. Picking one adds it
 *    to the clinic's suggestions as plain text, so it goes through exactly the
 *    same path as a typed suggestion: the hard ad rules, the strategist's
 *    service and clinical filters, and every review of the finished script;
 *  - topics to leave out: up to AVOID_MAX short phrases the weekly plan stays
 *    away from.
 *
 * This module is read on the server only (pages and API): the client
 * components get the one language they show as props, so none of it is in the
 * browser bundle. Same forms of address as the rest of the app. No promises:
 * an idea "goes through the same checks", it is never said to be made.
 */

/** The clinic's own topics used in one week in each mode (the worker: dentvid/topic-prefs.ts). */
export const AUTO_MODE_TOPICS = 3;
export const OWN_MODE_TOPICS = 5;
/** Topics to leave out: how many, and how long each may be. */
export const AVOID_MAX = 5;
export const AVOID_MIN_LEN = 2;
export const AVOID_MAX_LEN = 60;

export type TopicMode = "auto" | "own";
export const TOPIC_MODES: readonly TopicMode[] = ["auto", "own"];

export type TopicChoiceText = {
  mode: {
    legend: string;
    auto: { label: string; hint: string };
    own: { label: string; hint: string };
    saved: string;
    failed: string;
  };
  ideas: { title: string; hint: string; add: string; added: string; more: string; moreHint: string };
  avoid: {
    title: string;
    hint: string;
    label: string;
    placeholder: string;
    add: string;
    remove: string;
    errors: { length: string; plain: string; tooMany: string };
  };
  unavailable: string;
};

/**
 * The idea groups. All but "general" are the photo library's service
 * categories (lib/dentvid/backgrounds/suggest.ts BY_SERVICE), so an idea is
 * offered first to a clinic whose services name its treatment.
 */
export const IDEA_GROUPS = ["cleaning", "whitening", "implants", "aligners", "rootcanal", "kids", "general"] as const;
export type IdeaGroup = (typeof IDEA_GROUPS)[number];

export const TOPIC_IDEAS = [
  { id: "cleaning-how-often", group: "cleaning" },
  { id: "cleaning-bleeding-gums", group: "cleaning" },
  { id: "cleaning-enamel", group: "cleaning" },
  { id: "whitening-sensitivity", group: "whitening" },
  { id: "whitening-fillings", group: "whitening" },
  { id: "whitening-stains", group: "whitening" },
  { id: "implants-how-long", group: "implants" },
  { id: "implants-cleaning", group: "implants" },
  { id: "implants-missing-tooth", group: "implants" },
  { id: "aligners-hours", group: "aligners" },
  { id: "aligners-eating", group: "aligners" },
  { id: "aligners-retainer", group: "aligners" },
  { id: "rootcanal-what-happens", group: "rootcanal" },
  { id: "rootcanal-crown", group: "rootcanal" },
  { id: "rootcanal-after", group: "rootcanal" },
  { id: "kids-first-visit", group: "kids" },
  { id: "kids-toothpaste", group: "kids" },
  { id: "kids-baby-teeth", group: "kids" },
  { id: "general-rinse", group: "general" },
  { id: "general-acid", group: "general" },
  { id: "general-cold", group: "general" },
  { id: "general-morning-breath", group: "general" },
  { id: "general-nervous", group: "general" },
  { id: "general-toothbrush", group: "general" },
] as const satisfies readonly { id: string; group: IdeaGroup }[];

export type IdeaId = (typeof TOPIC_IDEAS)[number]["id"];

const en: TopicChoiceText = {
  mode: {
    legend: "Who chooses the topics?",
    auto: {
      label: "DentVideo chooses",
      hint: "We plan each week from your services, what patients are searching for and the season. Up to 3 of your own topics are planned first, if they pass the checks.",
    },
    own: {
      label: "I choose",
      hint: "Your topics are planned first, in the order you add them (up to 5), if they pass the checks. DentVideo plans the rest.",
    },
    saved: "Saved. It applies from the next week we make.",
    failed: "That didn't save. Please try again.",
  },
  ideas: {
    title: "Pick from topic ideas",
    hint: "Tap an idea to add it to your list. It goes through the same clinical and advertising checks as every video.",
    add: "Add",
    added: "Added",
    more: "Show more ideas",
    moreHint: "These are about a service that isn't in your settings. Add the service first, then pick the idea.",
  },
  avoid: {
    title: "Topics to leave out",
    hint: "We don't plan videos about these, as long as the week can be filled without them. Up to 5.",
    label: "Topic to leave out",
    placeholder: "For example: braces for adults",
    add: "Add",
    remove: "Remove",
    errors: {
      length: "Please write between 2 and 60 characters.",
      plain: "Plain text only, without links.",
      tooMany: "You can leave out up to 5 topics. Remove one first.",
    },
  },
  unavailable: "This isn't available yet. Please write to us instead.",
};

const de: TopicChoiceText = {
  mode: {
    legend: "Wer wählt die Themen aus?",
    auto: {
      label: "DentVideo wählt aus",
      hint: "Wir planen jede Woche aus Ihren Leistungen, den aktuellen Suchanfragen von Patienten und der Jahreszeit. Bis zu 3 Ihrer eigenen Themen werden zuerst eingeplant, sofern sie die Prüfungen bestehen.",
    },
    own: {
      label: "Ich wähle selbst",
      hint: "Ihre Themen werden zuerst eingeplant, in der Reihenfolge, in der Sie sie hinzufügen (bis zu 5), sofern sie die Prüfungen bestehen. Den Rest plant DentVideo.",
    },
    saved: "Gespeichert. Gilt ab der nächsten Woche, die wir erstellen.",
    failed: "Das Speichern hat nicht geklappt. Bitte versuchen Sie es erneut.",
  },
  ideas: {
    title: "Aus Themenideen auswählen",
    hint: "Tippen Sie eine Idee an, um sie Ihrer Liste hinzuzufügen. Sie durchläuft dieselben fachlichen und werberechtlichen Prüfungen wie jedes Video.",
    add: "Hinzufügen",
    added: "Hinzugefügt",
    more: "Weitere Ideen anzeigen",
    moreHint: "Diese betreffen eine Leistung, die nicht in Ihren Einstellungen steht. Ergänzen Sie zuerst die Leistung, dann wählen Sie die Idee.",
  },
  avoid: {
    title: "Themen, die wir auslassen",
    hint: "Zu diesen Themen planen wir keine Videos, solange sich die Woche ohne sie füllen lässt. Bis zu 5.",
    label: "Thema, das wir auslassen",
    placeholder: "Zum Beispiel: Zahnspangen für Erwachsene",
    add: "Hinzufügen",
    remove: "Entfernen",
    errors: {
      length: "Bitte schreiben Sie zwischen 2 und 60 Zeichen.",
      plain: "Nur einfacher Text, ohne Links.",
      tooMany: "Sie können bis zu 5 Themen auslassen. Entfernen Sie zuerst eines.",
    },
  },
  unavailable: "Das ist noch nicht verfügbar. Bitte schreiben Sie uns stattdessen.",
};

const es: TopicChoiceText = {
  mode: {
    legend: "¿Quién elige los temas?",
    auto: {
      label: "DentVideo elige",
      hint: "Planificamos cada semana a partir de tus servicios, de lo que buscan los pacientes y de la época del año. Primero se planifican hasta 3 de tus propios temas, si pasan las revisiones.",
    },
    own: {
      label: "Elijo yo",
      hint: "Tus temas se planifican primero, en el orden en que los añades (hasta 5), si pasan las revisiones. El resto lo planifica DentVideo.",
    },
    saved: "Guardado. Se aplica desde la próxima semana que preparemos.",
    failed: "No se pudo guardar. Inténtalo de nuevo.",
  },
  ideas: {
    title: "Elige entre ideas de temas",
    hint: "Toca una idea para añadirla a tu lista. Pasa las mismas revisiones clínicas y publicitarias que cada vídeo.",
    add: "Añadir",
    added: "Añadido",
    more: "Ver más ideas",
    moreHint: "Tratan de un servicio que no está en tus ajustes. Añade primero el servicio y después elige la idea.",
  },
  avoid: {
    title: "Temas que dejamos fuera",
    hint: "No planificamos vídeos sobre ellos, siempre que la semana se pueda completar sin ellos. Hasta 5.",
    label: "Tema que dejamos fuera",
    placeholder: "Por ejemplo: ortodoncia para adultos",
    add: "Añadir",
    remove: "Quitar",
    errors: {
      length: "Escribe entre 2 y 60 caracteres.",
      plain: "Solo texto, sin enlaces.",
      tooMany: "Puedes dejar fuera hasta 5 temas. Quita uno primero.",
    },
  },
  unavailable: "Esto aún no está disponible. Escríbenos mientras tanto.",
};

const tr: TopicChoiceText = {
  mode: {
    legend: "Konuları kim seçsin?",
    auto: {
      label: "DentVideo seçsin",
      hint: "Her haftayı hizmetlerinize, hastaların o dönem aradıklarına ve mevsime göre planlarız. Kendi konularınızdan en fazla 3'ü, kontrollerden geçerse önce planlanır.",
    },
    own: {
      label: "Ben seçeceğim",
      hint: "Konularınız, kontrollerden geçerse eklediğiniz sırayla önce planlanır (en fazla 5). Kalanını DentVideo planlar.",
    },
    saved: "Kaydedildi. Hazırlayacağımız bir sonraki haftadan itibaren geçerli.",
    failed: "Kaydedilemedi. Lütfen tekrar deneyin.",
  },
  ideas: {
    title: "Konu fikirlerinden seçin",
    hint: "Listenize eklemek için bir fikre dokunun. Her video gibi klinik doğruluk ve tanıtım kuralları kontrollerinden geçer.",
    add: "Ekle",
    added: "Eklendi",
    more: "Daha fazla fikir göster",
    moreHint: "Bunlar ayarlarınızda olmayan bir hizmetle ilgili. Önce hizmeti ekleyin, sonra fikri seçin.",
  },
  avoid: {
    title: "Yer vermeyeceğimiz konular",
    hint: "Hafta bu konular olmadan doldurulabildiği sürece bunlar hakkında video planlamayız. En fazla 5.",
    label: "Yer verilmeyecek konu",
    placeholder: "Örneğin: yetişkinlerde diş teli",
    add: "Ekle",
    remove: "Kaldır",
    errors: {
      length: "Lütfen 2 ile 60 karakter arasında yazın.",
      plain: "Yalnızca düz metin, bağlantı olmadan.",
      tooMany: "En fazla 5 konuyu dışarıda bırakabilirsiniz. Önce birini kaldırın.",
    },
  },
  unavailable: "Bu henüz kullanılamıyor. Lütfen bunun yerine bize yazın.",
};

const fr: TopicChoiceText = {
  mode: {
    legend: "Qui choisit les sujets ?",
    auto: {
      label: "DentVideo choisit",
      hint: "Nous planifions chaque semaine à partir de vos soins, de ce que recherchent les patients et de la saison. Jusqu'à 3 de vos propres sujets sont planifiés en premier, s'ils passent les vérifications.",
    },
    own: {
      label: "Je choisis",
      hint: "Vos sujets sont planifiés en premier, dans l'ordre où vous les ajoutez (jusqu'à 5), s'ils passent les vérifications. DentVideo planifie le reste.",
    },
    saved: "Enregistré. Cela s'applique dès la prochaine semaine que nous préparons.",
    failed: "L'enregistrement n'a pas fonctionné. Veuillez réessayer.",
  },
  ideas: {
    title: "Choisir parmi des idées de sujets",
    hint: "Touchez une idée pour l'ajouter à votre liste. Elle passe les mêmes vérifications cliniques et publicitaires que chaque vidéo.",
    add: "Ajouter",
    added: "Ajouté",
    more: "Afficher plus d'idées",
    moreHint: "Elles concernent un soin absent de vos réglages. Ajoutez d'abord le soin, puis choisissez l'idée.",
  },
  avoid: {
    title: "Sujets à laisser de côté",
    hint: "Nous ne planifions pas de vidéos sur ces sujets, tant que la semaine peut être remplie sans eux. Jusqu'à 5.",
    label: "Sujet à laisser de côté",
    placeholder: "Par exemple : l'orthodontie pour adultes",
    add: "Ajouter",
    remove: "Retirer",
    errors: {
      length: "Veuillez écrire entre 2 et 60 caractères.",
      plain: "Texte simple uniquement, sans lien.",
      tooMany: "Vous pouvez laisser de côté jusqu'à 5 sujets. Retirez-en un d'abord.",
    },
  },
  unavailable: "Ce n'est pas encore disponible. Écrivez-nous en attendant.",
};

const ja: TopicChoiceText = {
  mode: {
    legend: "テーマは誰が選びますか？",
    auto: {
      label: "DentVideoにおまかせ",
      hint: "診療内容、患者さんがいま検索していること、季節をもとに毎週の内容を計画します。ご自身のテーマは、チェックを通れば週に3件まで優先して計画します。",
    },
    own: {
      label: "自分で選ぶ",
      hint: "ご自身のテーマは、チェックを通れば追加した順に優先して計画します（5件まで）。残りはDentVideoが計画します。",
    },
    saved: "保存しました。次に制作する週から反映されます。",
    failed: "保存できませんでした。もう一度お試しください。",
  },
  ideas: {
    title: "テーマ案から選ぶ",
    hint: "案をタップするとリストに追加されます。どの動画とも同じ、医学的な正確さと広告ルールのチェックを通ります。",
    add: "追加",
    added: "追加済み",
    more: "ほかの案を表示",
    moreHint: "これらは設定にない診療内容に関するものです。先に診療内容を追加してから、案を選んでください。",
  },
  avoid: {
    title: "扱わないテーマ",
    hint: "ほかのテーマでその週を埋められる限り、これらについての動画は計画しません。5件まで。",
    label: "扱わないテーマ",
    placeholder: "例：大人の矯正",
    add: "追加",
    remove: "削除",
    errors: {
      length: "2〜60文字で入力してください。",
      plain: "リンクを含まないテキストのみ入力できます。",
      tooMany: "扱わないテーマは5件までです。先に1件削除してください。",
    },
  },
  unavailable: "この機能はまだご利用いただけません。お手数ですがメールでご連絡ください。",
};

const ar: TopicChoiceText = {
  mode: {
    legend: "من يختار المواضيع؟",
    auto: {
      label: "يختار DentVideo",
      hint: "نخطّط كل أسبوع بناءً على خدماتكم وما يبحث عنه المرضى والموسم. ونخطّط أولاً ما يصل إلى 3 من مواضيعكم الخاصة، إذا اجتازت المراجعات.",
    },
    own: {
      label: "نختار بأنفسنا",
      hint: "تُخطَّط مواضيعكم أولاً بالترتيب الذي تضيفونها به (حتى 5)، إذا اجتازت المراجعات. والباقي يخطّطه DentVideo.",
    },
    saved: "تم الحفظ. يُطبَّق ابتداءً من الأسبوع القادم الذي نُعدّه.",
    failed: "تعذّر الحفظ. يُرجى المحاولة مرة أخرى.",
  },
  ideas: {
    title: "اختاروا من أفكار المواضيع",
    hint: "اضغطوا على فكرة لإضافتها إلى قائمتكم. تمرّ بالمراجعات الطبية والإعلانية نفسها التي يمرّ بها كل فيديو.",
    add: "إضافة",
    added: "تمت الإضافة",
    more: "عرض أفكار أخرى",
    moreHint: "هذه تتعلق بخدمة غير موجودة في إعداداتكم. أضيفوا الخدمة أولاً ثم اختاروا الفكرة.",
  },
  avoid: {
    title: "مواضيع نستبعدها",
    hint: "لا نخطّط فيديوهات عن هذه المواضيع ما دام بالإمكان ملء الأسبوع من دونها. حتى 5.",
    label: "موضوع نستبعده",
    placeholder: "مثلاً: تقويم الأسنان للبالغين",
    add: "إضافة",
    remove: "إزالة",
    errors: {
      length: "يُرجى كتابة ما بين 2 و60 حرفاً.",
      plain: "نص عادي فقط، من دون روابط.",
      tooMany: "يمكنكم استبعاد 5 مواضيع كحد أقصى. أزيلوا واحداً أولاً.",
    },
  },
  unavailable: "هذه الميزة غير متاحة بعد. يُرجى مراسلتنا بدلاً من ذلك.",
};

const pl: TopicChoiceText = {
  mode: {
    legend: "Kto wybiera tematy?",
    auto: {
      label: "Wybiera DentVideo",
      hint: "Każdy tydzień planujemy na podstawie zabiegów gabinetu, tego, czego szukają pacjenci, i pory roku. Najpierw planujemy maksymalnie 3 własne tematy gabinetu, o ile przejdą kontrole.",
    },
    own: {
      label: "Wybieramy sami",
      hint: "Tematy gabinetu planujemy w pierwszej kolejności, w kolejności dodania (maksymalnie 5), o ile przejdą kontrole. Resztę zaplanuje DentVideo.",
    },
    saved: "Zapisano. Obowiązuje od następnego tygodnia, który przygotujemy.",
    failed: "Nie udało się zapisać. Prosimy spróbować ponownie.",
  },
  ideas: {
    title: "Wybór z propozycji tematów",
    hint: "Prosimy dotknąć propozycji, aby dodać ją do listy. Przechodzi te same kontrole kliniczne i reklamowe co każdy film.",
    add: "Dodaj",
    added: "Dodano",
    more: "Pokaż więcej propozycji",
    moreHint: "Dotyczą zabiegu, którego nie ma w ustawieniach. Prosimy najpierw dodać zabieg, a potem wybrać propozycję.",
  },
  avoid: {
    title: "Tematy, które pomijamy",
    hint: "Nie planujemy filmów na te tematy, o ile tydzień da się wypełnić bez nich. Maksymalnie 5.",
    label: "Temat do pominięcia",
    placeholder: "Na przykład: aparaty ortodontyczne u dorosłych",
    add: "Dodaj",
    remove: "Usuń",
    errors: {
      length: "Prosimy wpisać od 2 do 60 znaków.",
      plain: "Tylko zwykły tekst, bez linków.",
      tooMany: "Można pominąć maksymalnie 5 tematów. Prosimy najpierw usunąć jeden.",
    },
  },
  unavailable: "To nie jest jeszcze dostępne. Prosimy do nas napisać.",
};

export const TOPIC_CHOICE_TEXT: Record<Locale, TopicChoiceText> = { en, de, es, tr, fr, ja, ar, pl };

/**
 * The ideas, as the patient would ask them. Mainstream questions only: each
 * one is still planned, written and reviewed like any other topic, so the
 * wording here promises nothing and names no price, result or comparison (a
 * test runs every line through the hard ad rules and every market's rules).
 */
export const IDEA_TEXT: Record<Locale, Record<IdeaId, string>> = {
  en: {
    "cleaning-how-often": "How often do I need a professional cleaning?",
    "cleaning-bleeding-gums": "Why do my gums bleed when I brush?",
    "cleaning-enamel": "Does removing tartar damage the enamel?",
    "whitening-sensitivity": "How long does sensitivity last after whitening?",
    "whitening-fillings": "Does whitening work on fillings and crowns?",
    "whitening-stains": "Which foods and drinks stain teeth the most?",
    "implants-how-long": "How long does implant treatment take from start to finish?",
    "implants-cleaning": "How do I clean around an implant?",
    "implants-missing-tooth": "What happens if a missing tooth is not replaced?",
    "aligners-hours": "How many hours a day do clear aligners need to be worn?",
    "aligners-eating": "Can I eat and drink with my aligners in?",
    "aligners-retainer": "Why do I need a retainer after treatment?",
    "rootcanal-what-happens": "What actually happens during root canal treatment?",
    "rootcanal-crown": "Why does a tooth often need a crown after a root canal?",
    "rootcanal-after": "What should I look out for after root canal treatment?",
    "kids-first-visit": "When should a child first visit the dentist?",
    "kids-toothpaste": "How much toothpaste does a child need?",
    "kids-baby-teeth": "Why do baby teeth matter if they fall out anyway?",
    "general-rinse": "Should I rinse after brushing?",
    "general-acid": "How long should I wait to brush after something acidic?",
    "general-cold": "Why are my teeth sensitive to cold?",
    "general-morning-breath": "What causes bad breath in the morning?",
    "general-nervous": "What can I do if I am nervous about the dentist?",
    "general-toothbrush": "How often should I change my toothbrush?",
  },
  de: {
    "cleaning-how-often": "Wie oft brauche ich eine professionelle Zahnreinigung?",
    "cleaning-bleeding-gums": "Warum blutet mein Zahnfleisch beim Zähneputzen?",
    "cleaning-enamel": "Schadet die Zahnsteinentfernung dem Zahnschmelz?",
    "whitening-sensitivity": "Wie lange sind die Zähne nach dem Bleaching empfindlich?",
    "whitening-fillings": "Wirkt Bleaching auch bei Füllungen und Kronen?",
    "whitening-stains": "Welche Lebensmittel und Getränke verfärben die Zähne am stärksten?",
    "implants-how-long": "Wie lange dauert eine Implantatbehandlung von Anfang bis Ende?",
    "implants-cleaning": "Wie reinige ich den Bereich rund um ein Implantat?",
    "implants-missing-tooth": "Was passiert, wenn ein fehlender Zahn nicht ersetzt wird?",
    "aligners-hours": "Wie viele Stunden am Tag müssen Aligner getragen werden?",
    "aligners-eating": "Darf ich mit Alignern essen und trinken?",
    "aligners-retainer": "Warum brauche ich nach der Behandlung einen Retainer?",
    "rootcanal-what-happens": "Was passiert eigentlich bei einer Wurzelbehandlung?",
    "rootcanal-crown": "Warum braucht ein Zahn nach der Wurzelbehandlung oft eine Krone?",
    "rootcanal-after": "Worauf sollte ich nach einer Wurzelbehandlung achten?",
    "kids-first-visit": "Wann sollte ein Kind zum ersten Mal zum Zahnarzt?",
    "kids-toothpaste": "Wie viel Zahnpasta braucht ein Kind?",
    "kids-baby-teeth": "Warum sind Milchzähne wichtig, obwohl sie ausfallen?",
    "general-rinse": "Soll ich nach dem Zähneputzen ausspülen?",
    "general-acid": "Wie lange sollte ich nach etwas Saurem mit dem Zähneputzen warten?",
    "general-cold": "Warum reagieren meine Zähne empfindlich auf Kälte?",
    "general-morning-breath": "Woher kommt Mundgeruch am Morgen?",
    "general-nervous": "Was kann ich tun, wenn ich Angst vor dem Zahnarzt habe?",
    "general-toothbrush": "Wie oft sollte ich meine Zahnbürste wechseln?",
  },
  es: {
    "cleaning-how-often": "¿Cada cuánto necesito una limpieza dental profesional?",
    "cleaning-bleeding-gums": "¿Por qué me sangran las encías al cepillarme?",
    "cleaning-enamel": "¿Quitar el sarro daña el esmalte?",
    "whitening-sensitivity": "¿Cuánto dura la sensibilidad después de un blanqueamiento?",
    "whitening-fillings": "¿El blanqueamiento funciona en empastes y coronas?",
    "whitening-stains": "¿Qué alimentos y bebidas manchan más los dientes?",
    "implants-how-long": "¿Cuánto dura un tratamiento con implantes de principio a fin?",
    "implants-cleaning": "¿Cómo se limpia alrededor de un implante?",
    "implants-missing-tooth": "¿Qué pasa si no se repone un diente que falta?",
    "aligners-hours": "¿Cuántas horas al día hay que llevar los alineadores?",
    "aligners-eating": "¿Puedo comer y beber con los alineadores puestos?",
    "aligners-retainer": "¿Por qué hace falta un retenedor después del tratamiento?",
    "rootcanal-what-happens": "¿Qué se hace realmente en una endodoncia?",
    "rootcanal-crown": "¿Por qué un diente suele necesitar una corona después de una endodoncia?",
    "rootcanal-after": "¿Qué cuidados debo tener después de una endodoncia?",
    "kids-first-visit": "¿Cuándo debe ir un niño al dentista por primera vez?",
    "kids-toothpaste": "¿Cuánta pasta de dientes necesita un niño?",
    "kids-baby-teeth": "¿Por qué importan los dientes de leche si se van a caer?",
    "general-rinse": "¿Debo enjuagarme después de cepillarme?",
    "general-acid": "¿Cuánto debo esperar para cepillarme después de algo ácido?",
    "general-cold": "¿Por qué mis dientes son sensibles al frío?",
    "general-morning-breath": "¿Por qué hay mal aliento por la mañana?",
    "general-nervous": "¿Qué puedo hacer si me pone nervioso ir al dentista?",
    "general-toothbrush": "¿Cada cuánto debo cambiar el cepillo de dientes?",
  },
  tr: {
    "cleaning-how-often": "Diş taşı temizliği ne sıklıkla yaptırılmalı?",
    "cleaning-bleeding-gums": "Dişlerimi fırçalarken diş etlerim neden kanıyor?",
    "cleaning-enamel": "Diş taşı temizliği mineye zarar verir mi?",
    "whitening-sensitivity": "Beyazlatmadan sonra hassasiyet ne kadar sürer?",
    "whitening-fillings": "Beyazlatma dolgu ve kaplamalarda işe yarar mı?",
    "whitening-stains": "Dişleri en çok hangi yiyecek ve içecekler lekeler?",
    "implants-how-long": "İmplant tedavisi baştan sona ne kadar sürer?",
    "implants-cleaning": "İmplantın çevresi nasıl temizlenir?",
    "implants-missing-tooth": "Eksik bir dişin yeri doldurulmazsa ne olur?",
    "aligners-hours": "Şeffaf plaklar günde kaç saat takılmalı?",
    "aligners-eating": "Plaklar takılıyken yiyip içebilir miyim?",
    "aligners-retainer": "Tedaviden sonra neden pekiştirme apareyi gerekir?",
    "rootcanal-what-happens": "Kanal tedavisinde aslında ne yapılır?",
    "rootcanal-crown": "Kanal tedavisinden sonra dişe neden çoğu zaman kaplama gerekir?",
    "rootcanal-after": "Kanal tedavisinden sonra nelere dikkat etmeliyim?",
    "kids-first-visit": "Çocuk ilk kez ne zaman diş hekimine götürülmeli?",
    "kids-toothpaste": "Bir çocuğa ne kadar diş macunu yeter?",
    "kids-baby-teeth": "Süt dişleri nasılsa dökülecekken neden önemli?",
    "general-rinse": "Dişlerimi fırçaladıktan sonra ağzımı çalkalamalı mıyım?",
    "general-acid": "Asitli bir şeyden sonra fırçalamak için ne kadar beklemeliyim?",
    "general-cold": "Dişlerim soğuğa karşı neden hassas?",
    "general-morning-breath": "Sabahları ağız kokusu neden olur?",
    "general-nervous": "Diş hekimine gitmekten çekiniyorsam ne yapabilirim?",
    "general-toothbrush": "Diş fırçamı ne sıklıkla değiştirmeliyim?",
  },
  fr: {
    "cleaning-how-often": "À quelle fréquence faut-il faire un détartrage ?",
    "cleaning-bleeding-gums": "Pourquoi mes gencives saignent-elles au brossage ?",
    "cleaning-enamel": "Le détartrage abîme-t-il l'émail ?",
    "whitening-sensitivity": "Combien de temps dure la sensibilité après un blanchiment ?",
    "whitening-fillings": "Le blanchiment agit-il sur les plombages et les couronnes ?",
    "whitening-stains": "Quels aliments et boissons tachent le plus les dents ?",
    "implants-how-long": "Combien de temps dure un traitement implantaire, du début à la fin ?",
    "implants-cleaning": "Comment nettoyer autour d'un implant ?",
    "implants-missing-tooth": "Que se passe-t-il si une dent manquante n'est pas remplacée ?",
    "aligners-hours": "Combien d'heures par jour faut-il porter les aligneurs ?",
    "aligners-eating": "Peut-on manger et boire avec ses aligneurs ?",
    "aligners-retainer": "Pourquoi faut-il une contention après le traitement ?",
    "rootcanal-what-happens": "Que se passe-t-il vraiment pendant une dévitalisation ?",
    "rootcanal-crown": "Pourquoi une dent a-t-elle souvent besoin d'une couronne après une dévitalisation ?",
    "rootcanal-after": "À quoi faut-il faire attention après un traitement de racine ?",
    "kids-first-visit": "Quand emmener un enfant chez le dentiste pour la première fois ?",
    "kids-toothpaste": "Quelle quantité de dentifrice faut-il pour un enfant ?",
    "kids-baby-teeth": "Pourquoi les dents de lait comptent-elles, puisqu'elles tombent ?",
    "general-rinse": "Faut-il se rincer la bouche après le brossage ?",
    "general-acid": "Combien de temps attendre avant de se brosser les dents après un aliment acide ?",
    "general-cold": "Pourquoi mes dents sont-elles sensibles au froid ?",
    "general-morning-breath": "D'où vient la mauvaise haleine du matin ?",
    "general-nervous": "Que faire si j'appréhende d'aller chez le dentiste ?",
    "general-toothbrush": "À quelle fréquence changer de brosse à dents ?",
  },
  ja: {
    "cleaning-how-often": "歯のクリーニングはどのくらいの頻度で受ければよいですか？",
    "cleaning-bleeding-gums": "歯みがきのときに歯ぐきから血が出るのはなぜですか？",
    "cleaning-enamel": "歯石を取るとエナメル質は傷つきますか？",
    "whitening-sensitivity": "ホワイトニング後のしみる感じはどのくらい続きますか？",
    "whitening-fillings": "詰め物や被せ物もホワイトニングで白くなりますか？",
    "whitening-stains": "歯に着色しやすい食べ物や飲み物は何ですか？",
    "implants-how-long": "インプラント治療は始めから終わりまでどのくらいかかりますか？",
    "implants-cleaning": "インプラントのまわりはどうやって清掃しますか？",
    "implants-missing-tooth": "抜けた歯をそのままにするとどうなりますか？",
    "aligners-hours": "マウスピース矯正は1日に何時間つける必要がありますか？",
    "aligners-eating": "マウスピースをつけたまま飲食できますか？",
    "aligners-retainer": "治療のあとにリテーナーが必要なのはなぜですか？",
    "rootcanal-what-happens": "根管治療では実際に何をするのですか？",
    "rootcanal-crown": "根管治療のあとに被せ物が必要になることが多いのはなぜですか？",
    "rootcanal-after": "根管治療のあとに気をつけることは何ですか？",
    "kids-first-visit": "子どもの初めての歯科受診はいつがよいですか？",
    "kids-toothpaste": "子どもの歯みがき粉はどのくらいの量が必要ですか？",
    "kids-baby-teeth": "いずれ抜ける乳歯が大切なのはなぜですか？",
    "general-rinse": "歯みがきのあとは口をすすいだほうがよいですか？",
    "general-acid": "酸っぱいものを口にしたあと、歯みがきまでどのくらい待てばよいですか？",
    "general-cold": "冷たいもので歯がしみるのはなぜですか？",
    "general-morning-breath": "朝の口臭はなぜ起こるのですか？",
    "general-nervous": "歯科医院が苦手なとき、どうすればよいですか？",
    "general-toothbrush": "歯ブラシはどのくらいの頻度で交換すればよいですか？",
  },
  ar: {
    "cleaning-how-often": "كم مرة أحتاج إلى تنظيف الأسنان عند الطبيب؟",
    "cleaning-bleeding-gums": "لماذا تنزف لثتي عند تنظيف أسناني بالفرشاة؟",
    "cleaning-enamel": "هل إزالة الجير تضرّ بمينا الأسنان؟",
    "whitening-sensitivity": "كم تستمر حساسية الأسنان بعد التبييض؟",
    "whitening-fillings": "هل يؤثر التبييض في الحشوات والتيجان؟",
    "whitening-stains": "ما الأطعمة والمشروبات الأكثر تصبيغاً للأسنان؟",
    "implants-how-long": "كم تستغرق زراعة الأسنان من البداية إلى النهاية؟",
    "implants-cleaning": "كيف أنظّف المنطقة المحيطة بالزرعة؟",
    "implants-missing-tooth": "ماذا يحدث إذا لم يُعوَّض السن المفقود؟",
    "aligners-hours": "كم ساعة في اليوم يجب ارتداء التقويم الشفاف؟",
    "aligners-eating": "هل أستطيع الأكل والشرب والتقويم الشفاف في فمي؟",
    "aligners-retainer": "لماذا أحتاج إلى مثبّت بعد انتهاء العلاج؟",
    "rootcanal-what-happens": "ماذا يحدث فعلاً أثناء علاج العصب؟",
    "rootcanal-crown": "لماذا يحتاج السن غالباً إلى تاج بعد علاج العصب؟",
    "rootcanal-after": "ما الذي يجب الانتباه إليه بعد علاج العصب؟",
    "kids-first-visit": "متى يجب أن يزور الطفل طبيب الأسنان لأول مرة؟",
    "kids-toothpaste": "ما كمية معجون الأسنان المناسبة للطفل؟",
    "kids-baby-teeth": "لماذا الأسنان اللبنية مهمة مع أنها ستسقط؟",
    "general-rinse": "هل أمضمض فمي بعد تنظيف الأسنان بالفرشاة؟",
    "general-acid": "كم أنتظر قبل تنظيف أسناني بعد تناول شيء حمضي؟",
    "general-cold": "لماذا أسناني حساسة للبرودة؟",
    "general-morning-breath": "ما سبب رائحة الفم في الصباح؟",
    "general-nervous": "ماذا أفعل إذا كنت أشعر بالتوتر من زيارة طبيب الأسنان؟",
    "general-toothbrush": "كم مرة يجب أن أغيّر فرشاة أسناني؟",
  },
  pl: {
    "cleaning-how-often": "Jak często potrzebna jest higienizacja?",
    "cleaning-bleeding-gums": "Dlaczego dziąsła krwawią podczas szczotkowania?",
    "cleaning-enamel": "Czy usuwanie kamienia niszczy szkliwo?",
    "whitening-sensitivity": "Jak długo utrzymuje się nadwrażliwość po wybielaniu?",
    "whitening-fillings": "Czy wybielanie działa na plomby i korony?",
    "whitening-stains": "Które produkty i napoje najbardziej przebarwiają zęby?",
    "implants-how-long": "Ile trwa leczenie implantologiczne od początku do końca?",
    "implants-cleaning": "Jak czyścić okolicę implantu?",
    "implants-missing-tooth": "Co się dzieje, gdy brakujący ząb nie zostanie uzupełniony?",
    "aligners-hours": "Ile godzin dziennie trzeba nosić nakładki?",
    "aligners-eating": "Czy z nakładkami można jeść i pić?",
    "aligners-retainer": "Dlaczego po leczeniu potrzebny jest retainer?",
    "rootcanal-what-happens": "Co naprawdę dzieje się podczas leczenia kanałowego?",
    "rootcanal-crown": "Dlaczego po leczeniu kanałowym ząb często wymaga korony?",
    "rootcanal-after": "Na co uważać po leczeniu kanałowym?",
    "kids-first-visit": "Kiedy dziecko powinno pierwszy raz odwiedzić dentystę?",
    "kids-toothpaste": "Ile pasty do zębów potrzebuje dziecko?",
    "kids-baby-teeth": "Dlaczego zęby mleczne są ważne, skoro i tak wypadną?",
    "general-rinse": "Czy po szczotkowaniu płukać usta?",
    "general-acid": "Ile odczekać ze szczotkowaniem po czymś kwaśnym?",
    "general-cold": "Dlaczego zęby reagują na zimno?",
    "general-morning-breath": "Skąd bierze się nieświeży oddech rano?",
    "general-nervous": "Co zrobić, gdy wizyta u dentysty wywołuje stres?",
    "general-toothbrush": "Jak często wymieniać szczoteczkę do zębów?",
  },
};

/** The language the choice is shown and an idea is stored in ("TR", "tr-TR", null): one of the eight, English otherwise. */
export function choiceLocale(locale: string | null | undefined): Locale {
  return asLocale(locale) ?? "en";
}

export function topicChoiceText(locale: string | null | undefined): TopicChoiceText {
  return TOPIC_CHOICE_TEXT[choiceLocale(locale)];
}

const isIdeaId = (id: unknown): id is IdeaId => typeof id === "string" && TOPIC_IDEAS.some((i) => i.id === id);

/** One idea's sentence in a language (English when the language has no interface), or null for an unknown id. */
export function ideaText(id: unknown, locale: string | null | undefined): string | null {
  if (!isIdeaId(id)) return null;
  return IDEA_TEXT[choiceLocale(locale)][id];
}

/** Is this text the sentence of that idea, in any language? (A clinic that changed language still has its idea "added".) */
export function isIdeaSentence(id: unknown, text: string): boolean {
  if (!isIdeaId(id)) return false;
  const t = text.trim();
  return (Object.keys(IDEA_TEXT) as Locale[]).some((l) => IDEA_TEXT[l][id] === t);
}
