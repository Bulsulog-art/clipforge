import type { Locale } from "./dentvideo-locales";

/**
 * Words for four small helpers in the clinic's panel (owner direction 2026-12-09):
 *
 *   calendar   the week's suggested posting times as a calendar file
 *              (lib/dentvid/posting-ics.ts, api/dentvideo/week/calendar);
 *   services   a hint under the services field while fewer than three are
 *              listed (components/dentvid/services-hint.tsx);
 *   backlog    approved videos from earlier weeks that were never ticked as
 *              posted (components/dentvid/backlog.tsx);
 *   results    the numbers a clinic types in for a posted video
 *              (lib/dentvid/post-results.ts, components/dentvid/post-results.tsx)
 *              and their lines in the monthly summary email.
 *
 * Nothing here promises an outcome. A suggested time is a suggestion; the
 * results are the clinic's own numbers, typed in by hand, and are never
 * compared with anyone else's. `{n}`, `{views}`, `{mentions}`, `{title}`,
 * `{url}` and `{clinic}` are filled in by fill().
 */
export type RetentionText = {
  calendar: {
    /** The link under the week's posting checklist. */
    add: string;
    /** A calendar entry's title. */
    event: string;
    /** A calendar entry's note. */
    note: string;
    /** The calendar's own name in apps that show one. */
    name: string;
  };
  services: {
    /** Exactly one service listed. */
    one: string;
    /** Exactly two. */
    two: string;
  };
  backlog: {
    title: string;
    lead: string;
    /** More than the list shows. */
    more: string;
  };
  results: {
    add: string;
    edit: string;
    lead: string;
    views: string;
    mentions: string;
    save: string;
    saving: string;
    saved: string;
    remove: string;
    removed: string;
    failed: string;
    invalid: string;
    unavailable: string;
    /** Only a posted video can have results. */
    notPosted: string;
    /** On the card once saved. */
    summary: string;
    summaryMentions: string;
  };
  monthly: {
    heading: string;
    videos: string;
    views: string;
    mentions: string;
    top: string;
    note: string;
    /** Videos were posted but no results were typed in. */
    invite: string;
  };
};

const en: RetentionText = {
  calendar: {
    add: "Add these times to your calendar",
    event: "Post: {title}",
    note: "Suggested time for this video. Open your library to save and post it: {url}",
    name: "{clinic}: posting times",
  },
  services: {
    one: "You have listed one service. Videos are only made about the services listed here, so the same subject comes up week after week. Add the other treatments you offer.",
    two: "You have listed two services. Videos are only made about the services listed here, so the same subjects come up more often. Add the other treatments you offer.",
  },
  backlog: {
    title: "Approved, not posted yet",
    lead: "From earlier weeks. They are still in your library and can be posted at any time.",
    more: "{n} more in the weeks below.",
  },
  results: {
    add: "Add results",
    edit: "Edit results",
    lead: "Optional. Type in the numbers you see for this video in Instagram or TikTok. We do not read them from your accounts. They are used only for your own monthly summary.",
    views: "Views",
    mentions: "Patients who mentioned this video (optional)",
    save: "Save results",
    saving: "Saving…",
    saved: "Saved.",
    remove: "Remove results",
    removed: "Removed.",
    failed: "Not saved. Please try again.",
    invalid: "Please enter whole numbers, without spaces or dots.",
    unavailable: "Results cannot be saved yet. Please try again later.",
    notPosted: "Tick the video as posted first.",
    summary: "Views you entered: {views}",
    summaryMentions: "Views you entered: {views} · Patients who mentioned it: {mentions}",
  },
  monthly: {
    heading: "Your own numbers",
    videos: "Videos you added results for: {n}",
    views: "Views in total: {views}",
    mentions: "Patients who mentioned a video: {mentions}",
    top: "Most viewed: {title} ({views})",
    note: "These are the numbers you typed in. We do not read your social accounts.",
    invite: "If you would like your views in this summary, open a posted video in your library and choose \"Add results\".",
  },
};

const de: RetentionText = {
  calendar: {
    add: "Diese Zeiten in Ihren Kalender eintragen",
    event: "Posten: {title}",
    note: "Vorgeschlagene Zeit für dieses Video. Öffnen Sie Ihre Bibliothek, um es zu speichern und zu posten: {url}",
    name: "{clinic}: Zeiten zum Posten",
  },
  services: {
    one: "Sie haben eine Leistung angegeben. Videos entstehen nur zu den hier genannten Leistungen, deshalb kommt jede Woche dasselbe Thema. Tragen Sie die anderen Behandlungen ein, die Sie anbieten.",
    two: "Sie haben zwei Leistungen angegeben. Videos entstehen nur zu den hier genannten Leistungen, deshalb wiederholen sich die Themen öfter. Tragen Sie die anderen Behandlungen ein, die Sie anbieten.",
  },
  backlog: {
    title: "Freigegeben, noch nicht gepostet",
    lead: "Aus früheren Wochen. Sie liegen weiter in Ihrer Bibliothek und können jederzeit gepostet werden.",
    more: "{n} weitere in den Wochen darunter.",
  },
  results: {
    add: "Ergebnisse eintragen",
    edit: "Ergebnisse ändern",
    lead: "Freiwillig. Tragen Sie die Zahlen ein, die Sie bei Instagram oder TikTok für dieses Video sehen. Wir lesen sie nicht aus Ihren Konten aus. Sie werden nur für Ihre eigene Monatsübersicht verwendet.",
    views: "Aufrufe",
    mentions: "Patienten, die dieses Video erwähnt haben (freiwillig)",
    save: "Ergebnisse speichern",
    saving: "Wird gespeichert…",
    saved: "Gespeichert.",
    remove: "Ergebnisse entfernen",
    removed: "Entfernt.",
    failed: "Nicht gespeichert. Bitte versuchen Sie es noch einmal.",
    invalid: "Bitte geben Sie ganze Zahlen ein, ohne Leerzeichen oder Punkte.",
    unavailable: "Ergebnisse können noch nicht gespeichert werden. Bitte versuchen Sie es später noch einmal.",
    notPosted: "Markieren Sie das Video zuerst als gepostet.",
    summary: "Von Ihnen eingetragene Aufrufe: {views}",
    summaryMentions: "Von Ihnen eingetragene Aufrufe: {views} · Patienten, die es erwähnt haben: {mentions}",
  },
  monthly: {
    heading: "Ihre eigenen Zahlen",
    videos: "Videos, für die Sie Ergebnisse eingetragen haben: {n}",
    views: "Aufrufe insgesamt: {views}",
    mentions: "Patienten, die ein Video erwähnt haben: {mentions}",
    top: "Am häufigsten aufgerufen: {title} ({views})",
    note: "Das sind die Zahlen, die Sie selbst eingetragen haben. Wir lesen Ihre Social-Media-Konten nicht aus.",
    invite: "Wenn Sie Ihre Aufrufe in dieser Übersicht sehen möchten, öffnen Sie in Ihrer Bibliothek ein gepostetes Video und wählen Sie „Ergebnisse eintragen“.",
  },
};

const es: RetentionText = {
  calendar: {
    add: "Añadir estas horas a tu calendario",
    event: "Publicar: {title}",
    note: "Hora sugerida para este vídeo. Abre tu biblioteca para guardarlo y publicarlo: {url}",
    name: "{clinic}: horas para publicar",
  },
  services: {
    one: "Has indicado un solo servicio. Los vídeos solo tratan los servicios que aparecen aquí, así que el mismo tema se repite cada semana. Añade los demás tratamientos que ofreces.",
    two: "Has indicado dos servicios. Los vídeos solo tratan los servicios que aparecen aquí, así que los temas se repiten más a menudo. Añade los demás tratamientos que ofreces.",
  },
  backlog: {
    title: "Aprobados, aún sin publicar",
    lead: "De semanas anteriores. Siguen en tu biblioteca y se pueden publicar en cualquier momento.",
    more: "{n} más en las semanas de abajo.",
  },
  results: {
    add: "Añadir resultados",
    edit: "Editar resultados",
    lead: "Opcional. Escribe las cifras que ves de este vídeo en Instagram o TikTok. No las leemos de tus cuentas. Solo se usan para tu propio resumen mensual.",
    views: "Visualizaciones",
    mentions: "Pacientes que mencionaron este vídeo (opcional)",
    save: "Guardar resultados",
    saving: "Guardando…",
    saved: "Guardado.",
    remove: "Quitar resultados",
    removed: "Quitado.",
    failed: "No se ha guardado. Inténtalo de nuevo.",
    invalid: "Escribe números enteros, sin espacios ni puntos.",
    unavailable: "Todavía no se pueden guardar resultados. Inténtalo más tarde.",
    notPosted: "Marca primero el vídeo como publicado.",
    summary: "Visualizaciones que anotaste: {views}",
    summaryMentions: "Visualizaciones que anotaste: {views} · Pacientes que lo mencionaron: {mentions}",
  },
  monthly: {
    heading: "Tus propias cifras",
    videos: "Vídeos con resultados anotados: {n}",
    views: "Visualizaciones en total: {views}",
    mentions: "Pacientes que mencionaron un vídeo: {mentions}",
    top: "El más visto: {title} ({views})",
    note: "Son las cifras que escribiste tú. No leemos tus cuentas de redes sociales.",
    invite: "Si quieres ver tus visualizaciones en este resumen, abre un vídeo publicado en tu biblioteca y elige «Añadir resultados».",
  },
};

const tr: RetentionText = {
  calendar: {
    add: "Bu saatleri takviminize ekleyin",
    event: "Paylaş: {title}",
    note: "Bu video için önerilen saat. Kaydedip paylaşmak için kitaplığınızı açın: {url}",
    name: "{clinic}: paylaşım saatleri",
  },
  services: {
    one: "Bir hizmet yazdınız. Videolar yalnızca burada yazan hizmetler hakkında hazırlanır, bu yüzden her hafta aynı konu gelir. Sunduğunuz diğer tedavileri de ekleyin.",
    two: "İki hizmet yazdınız. Videolar yalnızca burada yazan hizmetler hakkında hazırlanır, bu yüzden konular daha sık tekrar eder. Sunduğunuz diğer tedavileri de ekleyin.",
  },
  backlog: {
    title: "Onaylandı, henüz paylaşılmadı",
    lead: "Önceki haftalardan. Kitaplığınızda duruyorlar ve istediğiniz zaman paylaşılabilirler.",
    more: "Aşağıdaki haftalarda {n} video daha var.",
  },
  results: {
    add: "Sonuç ekle",
    edit: "Sonuçları düzenle",
    lead: "İsteğe bağlı. Bu video için Instagram veya TikTok'ta gördüğünüz sayıları yazın. Bu sayıları hesaplarınızdan okumuyoruz. Yalnızca kendi aylık özetinizde kullanılır.",
    views: "Görüntülenme",
    mentions: "Bu videodan söz eden hastalar (isteğe bağlı)",
    save: "Sonuçları kaydet",
    saving: "Kaydediliyor…",
    saved: "Kaydedildi.",
    remove: "Sonuçları kaldır",
    removed: "Kaldırıldı.",
    failed: "Kaydedilemedi. Lütfen tekrar deneyin.",
    invalid: "Lütfen boşluk veya nokta olmadan tam sayı yazın.",
    unavailable: "Sonuçlar henüz kaydedilemiyor. Lütfen daha sonra tekrar deneyin.",
    notPosted: "Önce videoyu paylaşıldı olarak işaretleyin.",
    summary: "Yazdığınız görüntülenme: {views}",
    summaryMentions: "Yazdığınız görüntülenme: {views} · Videodan söz eden hastalar: {mentions}",
  },
  monthly: {
    heading: "Kendi sayılarınız",
    videos: "Sonuç eklediğiniz videolar: {n}",
    views: "Toplam görüntülenme: {views}",
    mentions: "Bir videodan söz eden hastalar: {mentions}",
    top: "En çok izlenen: {title} ({views})",
    note: "Bunlar sizin yazdığınız sayılardır. Sosyal medya hesaplarınızı okumuyoruz.",
    invite: "Görüntülenmelerinizi bu özette görmek isterseniz kitaplığınızda paylaşılmış bir videoyu açıp “Sonuç ekle”yi seçin.",
  },
};

const fr: RetentionText = {
  calendar: {
    add: "Ajouter ces horaires à votre agenda",
    event: "Publier : {title}",
    note: "Horaire suggéré pour cette vidéo. Ouvrez votre bibliothèque pour l'enregistrer et la publier : {url}",
    name: "{clinic} : horaires de publication",
  },
  services: {
    one: "Vous avez indiqué un seul soin. Les vidéos ne portent que sur les soins indiqués ici : le même sujet revient donc chaque semaine. Ajoutez les autres traitements que vous proposez.",
    two: "Vous avez indiqué deux soins. Les vidéos ne portent que sur les soins indiqués ici : les mêmes sujets reviennent donc plus souvent. Ajoutez les autres traitements que vous proposez.",
  },
  backlog: {
    title: "Approuvées, pas encore publiées",
    lead: "Des semaines précédentes. Elles sont toujours dans votre bibliothèque et peuvent être publiées à tout moment.",
    more: "{n} de plus dans les semaines ci-dessous.",
  },
  results: {
    add: "Ajouter les résultats",
    edit: "Modifier les résultats",
    lead: "Facultatif. Saisissez les chiffres que vous voyez pour cette vidéo dans Instagram ou TikTok. Nous ne les lisons pas dans vos comptes. Ils servent uniquement à votre propre récapitulatif mensuel.",
    views: "Vues",
    mentions: "Patients qui ont mentionné cette vidéo (facultatif)",
    save: "Enregistrer les résultats",
    saving: "Enregistrement…",
    saved: "Enregistré.",
    remove: "Retirer les résultats",
    removed: "Retiré.",
    failed: "Non enregistré. Veuillez réessayer.",
    invalid: "Veuillez saisir des nombres entiers, sans espace ni point.",
    unavailable: "Les résultats ne peuvent pas encore être enregistrés. Veuillez réessayer plus tard.",
    notPosted: "Marquez d'abord la vidéo comme publiée.",
    summary: "Vues que vous avez saisies : {views}",
    summaryMentions: "Vues que vous avez saisies : {views} · Patients qui l'ont mentionnée : {mentions}",
  },
  monthly: {
    heading: "Vos propres chiffres",
    videos: "Vidéos pour lesquelles vous avez saisi des résultats : {n}",
    views: "Vues au total : {views}",
    mentions: "Patients qui ont mentionné une vidéo : {mentions}",
    top: "La plus vue : {title} ({views})",
    note: "Ce sont les chiffres que vous avez saisis. Nous ne lisons pas vos comptes de réseaux sociaux.",
    invite: "Si vous souhaitez voir vos vues dans ce récapitulatif, ouvrez une vidéo publiée dans votre bibliothèque et choisissez « Ajouter les résultats ».",
  },
};

const ja: RetentionText = {
  calendar: {
    add: "この時間をカレンダーに追加",
    event: "投稿：{title}",
    note: "この動画のおすすめの投稿時間です。保存して投稿するには、ライブラリを開いてください：{url}",
    name: "{clinic}：投稿時間",
  },
  services: {
    one: "診療内容が1つだけ入力されています。動画はここに挙げた診療についてだけ作られるため、毎週同じテーマになります。ほかに行っている治療も追加してください。",
    two: "診療内容が2つ入力されています。動画はここに挙げた診療についてだけ作られるため、同じテーマが繰り返されやすくなります。ほかに行っている治療も追加してください。",
  },
  backlog: {
    title: "承認済み・未投稿",
    lead: "以前の週の動画です。ライブラリに残っており、いつでも投稿できます。",
    more: "下の週にあと{n}本あります。",
  },
  results: {
    add: "結果を入力",
    edit: "結果を編集",
    lead: "任意です。InstagramやTikTokで表示されるこの動画の数字を入力してください。当社がアカウントから数字を読み取ることはありません。ご自身の月次まとめにのみ使われます。",
    views: "再生回数",
    mentions: "この動画の話をした患者さんの数（任意）",
    save: "結果を保存",
    saving: "保存中…",
    saved: "保存しました。",
    remove: "結果を削除",
    removed: "削除しました。",
    failed: "保存できませんでした。もう一度お試しください。",
    invalid: "スペースや区切り記号を入れずに、整数で入力してください。",
    unavailable: "結果はまだ保存できません。しばらくしてからもう一度お試しください。",
    notPosted: "先に動画を投稿済みにしてください。",
    summary: "入力した再生回数：{views}",
    summaryMentions: "入力した再生回数：{views} · この動画の話をした患者さん：{mentions}",
  },
  monthly: {
    heading: "ご自身で入力した数字",
    videos: "結果を入力した動画：{n}本",
    views: "再生回数の合計：{views}",
    mentions: "動画の話をした患者さん：{mentions}",
    top: "最も再生された動画：{title}（{views}）",
    note: "これはご自身で入力された数字です。当社がSNSアカウントを読み取ることはありません。",
    invite: "このまとめに再生回数を載せたい場合は、ライブラリで投稿済みの動画を開き、「結果を入力」を選んでください。",
  },
};

const ar: RetentionText = {
  calendar: {
    add: "أضيفوا هذه الأوقات إلى تقويمكم",
    event: "نشر: {title}",
    note: "وقت مقترح لهذا الفيديو. افتحوا مكتبتكم لحفظه ونشره: {url}",
    name: "{clinic}: أوقات النشر",
  },
  services: {
    one: "أدخلتم خدمة واحدة. لا تُعدّ الفيديوهات إلا عن الخدمات المذكورة هنا، ولذلك يتكرر الموضوع نفسه كل أسبوع. أضيفوا العلاجات الأخرى التي تقدمونها.",
    two: "أدخلتم خدمتين. لا تُعدّ الفيديوهات إلا عن الخدمات المذكورة هنا، ولذلك تتكرر المواضيع نفسها أكثر. أضيفوا العلاجات الأخرى التي تقدمونها.",
  },
  backlog: {
    title: "تمت الموافقة عليها ولم تُنشر بعد",
    lead: "من أسابيع سابقة. ما زالت في مكتبتكم ويمكن نشرها في أي وقت.",
    more: "{n} أخرى في الأسابيع أدناه.",
  },
  results: {
    add: "إضافة النتائج",
    edit: "تعديل النتائج",
    lead: "اختياري. اكتبوا الأرقام التي ترونها لهذا الفيديو في إنستغرام أو تيك توك. نحن لا نقرؤها من حساباتكم. وتُستخدم فقط في ملخصكم الشهري.",
    views: "المشاهدات",
    mentions: "المرضى الذين ذكروا هذا الفيديو (اختياري)",
    save: "حفظ النتائج",
    saving: "جارٍ الحفظ…",
    saved: "تم الحفظ.",
    remove: "إزالة النتائج",
    removed: "تمت الإزالة.",
    failed: "لم يتم الحفظ. يُرجى المحاولة مرة أخرى.",
    invalid: "يُرجى إدخال أعداد صحيحة بلا مسافات أو نقاط.",
    unavailable: "لا يمكن حفظ النتائج بعد. يُرجى المحاولة لاحقًا.",
    notPosted: "حدّدوا الفيديو كمنشور أولًا.",
    summary: "المشاهدات التي أدخلتموها: {views}",
    summaryMentions: "المشاهدات التي أدخلتموها: {views} · المرضى الذين ذكروه: {mentions}",
  },
  monthly: {
    heading: "أرقامكم أنتم",
    videos: "الفيديوهات التي أضفتم نتائجها: {n}",
    views: "إجمالي المشاهدات: {views}",
    mentions: "المرضى الذين ذكروا فيديو: {mentions}",
    top: "الأكثر مشاهدة: {title} ({views})",
    note: "هذه هي الأرقام التي كتبتموها أنتم. نحن لا نقرأ حساباتكم على وسائل التواصل.",
    invite: "إذا رغبتم في ظهور مشاهداتكم في هذا الملخص، افتحوا فيديو منشورًا في مكتبتكم واختاروا «إضافة النتائج».",
  },
};

const pl: RetentionText = {
  calendar: {
    add: "Dodaj te terminy do kalendarza",
    event: "Publikacja: {title}",
    note: "Sugerowany termin dla tego filmu. Otwórz bibliotekę, aby go zapisać i opublikować: {url}",
    name: "{clinic}: terminy publikacji",
  },
  services: {
    one: "Podano jedną usługę. Filmy powstają wyłącznie na tematy podane tutaj, więc co tydzień wraca ten sam temat. Prosimy dodać pozostałe zabiegi z oferty.",
    two: "Podano dwie usługi. Filmy powstają wyłącznie na tematy podane tutaj, więc tematy powtarzają się częściej. Prosimy dodać pozostałe zabiegi z oferty.",
  },
  backlog: {
    title: "Zatwierdzone, jeszcze nieopublikowane",
    lead: "Z wcześniejszych tygodni. Nadal są w bibliotece i można je opublikować w dowolnej chwili.",
    more: "Jeszcze {n} w tygodniach poniżej.",
  },
  results: {
    add: "Dodaj wyniki",
    edit: "Edytuj wyniki",
    lead: "Opcjonalnie. Prosimy wpisać liczby widoczne dla tego filmu na Instagramie lub TikToku. Nie odczytujemy ich z Państwa kont. Służą wyłącznie do Państwa miesięcznego podsumowania.",
    views: "Wyświetlenia",
    mentions: "Pacjenci, którzy wspomnieli o tym filmie (opcjonalnie)",
    save: "Zapisz wyniki",
    saving: "Zapisywanie…",
    saved: "Zapisano.",
    remove: "Usuń wyniki",
    removed: "Usunięto.",
    failed: "Nie zapisano. Prosimy spróbować ponownie.",
    invalid: "Prosimy wpisać liczby całkowite, bez spacji i kropek.",
    unavailable: "Wyników nie można jeszcze zapisać. Prosimy spróbować później.",
    notPosted: "Najpierw oznacz film jako opublikowany.",
    summary: "Wpisane wyświetlenia: {views}",
    summaryMentions: "Wpisane wyświetlenia: {views} · Pacjenci, którzy o nim wspomnieli: {mentions}",
  },
  monthly: {
    heading: "Państwa własne liczby",
    videos: "Filmy z dodanymi wynikami: {n}",
    views: "Wyświetlenia łącznie: {views}",
    mentions: "Pacjenci, którzy wspomnieli o filmie: {mentions}",
    top: "Najczęściej oglądany: {title} ({views})",
    note: "To liczby wpisane przez Państwa. Nie odczytujemy Państwa kont w mediach społecznościowych.",
    invite: "Aby zobaczyć wyświetlenia w tym podsumowaniu, prosimy otworzyć opublikowany film w bibliotece i wybrać „Dodaj wyniki”.",
  },
};

export const RETENTION_TEXT: Record<Locale, RetentionText> = { en, de, es, tr, fr, ja, ar, pl };

export function retentionText(locale: string | null | undefined): RetentionText {
  return RETENTION_TEXT[locale as Locale] ?? en;
}

export { fillText } from "@/lib/dentvid/fill-text";

/** The four parts the app shows, in one language, for the client (components/dentvid/retention-text.tsx). */
export function retentionUi(locale: string | null | undefined): Pick<RetentionText, "calendar" | "services" | "backlog" | "results"> {
  const { calendar, services, backlog, results } = retentionText(locale);
  return { calendar, services, backlog, results };
}
