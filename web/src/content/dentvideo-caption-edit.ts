import type { Locale } from "./dentvideo-locales";

/**
 * Words for editing a video's Instagram and TikTok / Shorts text in the panel
 * (lib/dentvid/caption-edit.ts, components/dentvid/caption-editor.tsx).
 *
 * Before it is saved the edited text is searched for the phrases health-
 * advertising rules forbid (fixed rules, not the model review ours also gets,
 * so the words never claim it passed "the same checks"); a text that fails is not saved, and `problems` says which
 * phrase and why, in one plain sentence. `{phrase}`, `{n}`, `{max}` and
 * `{notice}` are filled in by fmt().
 */
export type CaptionProblemCode = "empty" | "tooLong" | "tooManyTags" | "notice" | "promise" | "best" | "price" | "beforeAfter" | "testimonial" | "fear" | "booking" | "market" | "mixedScript";

export type CaptionEditText = {
  save: string;
  saving: string;
  cancel: string;
  /** Puts our text back (the edit is deleted). */
  reset: string;
  /** After a save: no forbidden phrase was found; the meaning is the clinic's to stand behind. Copy now uses it. */
  saved: string;
  /** After "reset". */
  resetDone: string;
  /** Characters used, "{n} / {max}". */
  count: string;
  /** Hashtags used, "{n} / {max} hashtags". */
  tags: string;
  /** Under the box while editing: what happens on Save. */
  help: string;
  /** The save did not go through (network, server). */
  failed: string;
  /** Before the database is ready for it (0042 not applied). */
  unavailable: string;
  /** The text changed after the editor opened it (the video was remade, or another tab saved): nothing was saved. */
  stale: string;
  problems: Record<CaptionProblemCode, string>;
};

const en: CaptionEditText = {
  save: "Check and save",
  saving: "Checking…",
  cancel: "Cancel",
  reset: "Back to our text",
  saved: "Saved. We found none of the phrases health-advertising rules forbid. What your text says about treatments is yours to stand behind, and Copy now uses it.",
  resetDone: "Our text is back.",
  count: "{n} / {max}",
  tags: "{n} / {max} hashtags",
  help: "When you save, we look for the phrases health-advertising rules forbid, as we do in ours. We do not judge what your text means, so what it says about treatments is yours to stand behind. Nothing is posted.",
  failed: "Your text was not saved. Please try again.",
  unavailable: "Editing this text is not available yet. Please try again later.",
  stale: "This text changed after you opened it, so yours was not saved. Copy what you wrote, reload the page and try again.",
  problems: {
    empty: "The text is empty. Write something or go back to our text.",
    tooLong: "This text has {n} characters. The limit is {max}, so please shorten it.",
    tooManyTags: "This text has {n} hashtags. Instagram allows at most {max}, so please remove some.",
    notice: "This sentence must stay in the text, word for word: \"{notice}\"",
    promise: "\"{phrase}\" promises a result. Health-advertising rules do not allow that, so please change or remove it.",
    best: "\"{phrase}\" claims to be the best or better than others. Health-advertising rules do not allow that, so please change or remove it.",
    price: "\"{phrase}\" is about a price, a discount or an offer. Health-advertising rules do not allow that, so please change or remove it.",
    beforeAfter: "\"{phrase}\" points to a before-and-after result. Health-advertising rules do not allow that, so please change or remove it.",
    testimonial: "\"{phrase}\" uses a patient's story or review. Health-advertising rules do not allow that, so please change or remove it.",
    fear: "\"{phrase}\" frightens or rushes the reader. Health-advertising rules do not allow that, so please change or remove it.",
    booking: "\"{phrase}\" asks the viewer to book or to contact your clinic. Your country's rules allow information only, so please change or remove it.",
    market: "\"{phrase}\" goes against your country's health-advertising rules, so please change or remove it.",
    mixedScript: "\"{phrase}\" mixes letters from different alphabets, which hides the word from the checks. Please type it again with ordinary letters.",
  },
};

const de: CaptionEditText = {
  save: "Prüfen und speichern",
  saving: "Wird geprüft…",
  cancel: "Abbrechen",
  reset: "Zurück zu unserem Text",
  saved: "Gespeichert. Wir haben keine der Formulierungen gefunden, die die Regeln für Gesundheitswerbung verbieten. Für die Aussagen zu Behandlungen stehen Sie selbst ein, und Kopieren verwendet jetzt Ihren Text.",
  resetDone: "Unser Text ist wieder da.",
  count: "{n} / {max}",
  tags: "{n} / {max} Hashtags",
  help: "Beim Speichern suchen wir wie in unserem Text nach den Formulierungen, die die Regeln für Gesundheitswerbung verbieten. Was Ihr Text inhaltlich sagt, beurteilen wir nicht, für Aussagen zu Behandlungen stehen Sie selbst ein. Es wird nichts gepostet.",
  failed: "Ihr Text wurde nicht gespeichert. Bitte versuchen Sie es noch einmal.",
  unavailable: "Das Bearbeiten dieses Textes ist noch nicht verfügbar. Bitte versuchen Sie es später noch einmal.",
  stale: "Dieser Text hat sich geändert, nachdem Sie ihn geöffnet haben. Ihrer wurde daher nicht gespeichert. Kopieren Sie Ihren Text, laden Sie die Seite neu und versuchen Sie es noch einmal.",
  problems: {
    empty: "Der Text ist leer. Schreiben Sie etwas oder gehen Sie zurück zu unserem Text.",
    tooLong: "Dieser Text hat {n} Zeichen. Erlaubt sind {max}, bitte kürzen Sie ihn.",
    tooManyTags: "Dieser Text hat {n} Hashtags. Instagram erlaubt höchstens {max}, bitte entfernen Sie einige.",
    notice: "Dieser Satz muss wörtlich im Text bleiben: „{notice}“",
    promise: "„{phrase}“ verspricht ein Ergebnis. Das erlauben die Regeln für Heilmittelwerbung nicht, bitte ändern oder streichen Sie es.",
    best: "„{phrase}“ behauptet, die Beste zu sein oder besser als andere. Das erlauben die Regeln für Heilmittelwerbung nicht, bitte ändern oder streichen Sie es.",
    price: "„{phrase}“ nennt einen Preis, einen Rabatt oder ein Angebot. Das erlauben die Regeln für Heilmittelwerbung nicht, bitte ändern oder streichen Sie es.",
    beforeAfter: "„{phrase}“ verweist auf ein Vorher-Nachher-Ergebnis. Das erlauben die Regeln für Heilmittelwerbung nicht, bitte ändern oder streichen Sie es.",
    testimonial: "„{phrase}“ nutzt die Geschichte oder Bewertung eines Patienten. Das erlauben die Regeln für Heilmittelwerbung nicht, bitte ändern oder streichen Sie es.",
    fear: "„{phrase}“ macht Angst oder setzt unter Zeitdruck. Das erlauben die Regeln für Heilmittelwerbung nicht, bitte ändern oder streichen Sie es.",
    booking: "„{phrase}“ fordert dazu auf, einen Termin zu buchen oder Ihre Praxis zu kontaktieren. Die Regeln Ihres Landes erlauben nur Information, bitte ändern oder streichen Sie es.",
    market: "„{phrase}“ widerspricht den Werberegeln für Gesundheit in Ihrem Land, bitte ändern oder streichen Sie es.",
    mixedScript: "„{phrase}“ mischt Buchstaben aus verschiedenen Alphabeten, sodass die Prüfung das Wort nicht erkennt. Bitte tippen Sie es mit normalen Buchstaben neu.",
  },
};

const es: CaptionEditText = {
  save: "Revisar y guardar",
  saving: "Revisando…",
  cancel: "Cancelar",
  reset: "Volver a nuestro texto",
  saved: "Guardado. No encontramos ninguna de las frases que prohíben las normas de publicidad sanitaria. Lo que tu texto dice sobre tratamientos es responsabilidad tuya, y Copiar ya usa tu texto.",
  resetDone: "Nuestro texto ha vuelto.",
  count: "{n} / {max}",
  tags: "{n} / {max} hashtags",
  help: "Al guardar buscamos, como en el nuestro, las frases que prohíben las normas de publicidad sanitaria. No juzgamos lo que tu texto quiere decir, así que lo que dice sobre tratamientos es responsabilidad tuya. No se publica nada.",
  failed: "Tu texto no se guardó. Inténtalo de nuevo.",
  unavailable: "Todavía no se puede editar este texto. Inténtalo más tarde.",
  stale: "Este texto cambió después de que lo abrieras, así que el tuyo no se guardó. Copia lo que escribiste, recarga la página e inténtalo de nuevo.",
  problems: {
    empty: "El texto está vacío. Escribe algo o vuelve a nuestro texto.",
    tooLong: "Este texto tiene {n} caracteres. El límite es {max}, así que acórtalo.",
    tooManyTags: "Este texto tiene {n} hashtags. Instagram permite como máximo {max}, así que quita algunos.",
    notice: "Esta frase debe quedarse en el texto tal cual: «{notice}»",
    promise: "«{phrase}» promete un resultado. Las normas de publicidad sanitaria no lo permiten, así que cámbialo o quítalo.",
    best: "«{phrase}» dice ser lo mejor o mejor que otros. Las normas de publicidad sanitaria no lo permiten, así que cámbialo o quítalo.",
    price: "«{phrase}» habla de un precio, un descuento o una oferta. Las normas de publicidad sanitaria no lo permiten, así que cámbialo o quítalo.",
    beforeAfter: "«{phrase}» apunta a un resultado de antes y después. Las normas de publicidad sanitaria no lo permiten, así que cámbialo o quítalo.",
    testimonial: "«{phrase}» usa la historia o la opinión de un paciente. Las normas de publicidad sanitaria no lo permiten, así que cámbialo o quítalo.",
    fear: "«{phrase}» asusta o mete prisa al lector. Las normas de publicidad sanitaria no lo permiten, así que cámbialo o quítalo.",
    booking: "«{phrase}» invita a pedir cita o a contactar con tu clínica. Las normas de tu país solo permiten informar, así que cámbialo o quítalo.",
    market: "«{phrase}» va contra las normas de publicidad sanitaria de tu país, así que cámbialo o quítalo.",
    mixedScript: "«{phrase}» mezcla letras de distintos alfabetos, y así la revisión no reconoce la palabra. Escríbela de nuevo con letras normales.",
  },
};

const tr: CaptionEditText = {
  save: "Kontrol et ve kaydet",
  saving: "Kontrol ediliyor…",
  cancel: "Vazgeç",
  reset: "Bizim metne dön",
  saved: "Kaydedildi. Sağlık tanıtım kurallarının yasakladığı ifadelerden hiçbirini bulmadık. Metnin tedaviler hakkında söyledikleri sizin sorumluluğunuzda, Kopyala artık sizin metninizi kullanıyor.",
  resetDone: "Bizim metin geri geldi.",
  count: "{n} / {max}",
  tags: "{n} / {max} hashtag",
  help: "Kaydettiğinizde, bizim metinde olduğu gibi sağlık tanıtım kurallarının yasakladığı ifadeleri ararız. Metnin ne anlattığını değerlendirmeyiz, tedaviler hakkında söyledikleri sizin sorumluluğunuzdadır. Hiçbir şey paylaşılmaz.",
  failed: "Metniniz kaydedilmedi. Lütfen tekrar deneyin.",
  unavailable: "Bu metni düzenlemek henüz mümkün değil. Lütfen daha sonra tekrar deneyin.",
  stale: "Bu metin siz açtıktan sonra değişti, bu yüzden sizinki kaydedilmedi. Yazdığınızı kopyalayın, sayfayı yenileyin ve tekrar deneyin.",
  problems: {
    empty: "Metin boş. Bir şey yazın ya da bizim metne dönün.",
    tooLong: "Bu metin {n} karakter. Sınır {max}, lütfen kısaltın.",
    tooManyTags: "Bu metinde {n} hashtag var. Instagram en fazla {max} hashtag'e izin veriyor, lütfen bir kısmını silin.",
    notice: "Bu cümle metinde aynen kalmalı: \"{notice}\"",
    promise: "\"{phrase}\" bir sonuç vaat ediyor. Sağlık tanıtım kuralları buna izin vermiyor, lütfen değiştirin ya da silin.",
    best: "\"{phrase}\" en iyi ya da diğerlerinden daha iyi olduğunu söylüyor. Sağlık tanıtım kuralları buna izin vermiyor, lütfen değiştirin ya da silin.",
    price: "\"{phrase}\" bir fiyat, indirim ya da kampanyadan söz ediyor. Sağlık tanıtım kuralları buna izin vermiyor, lütfen değiştirin ya da silin.",
    beforeAfter: "\"{phrase}\" bir öncesi-sonrası sonucuna işaret ediyor. Sağlık tanıtım kuralları buna izin vermiyor, lütfen değiştirin ya da silin.",
    testimonial: "\"{phrase}\" bir hastanın hikâyesini ya da yorumunu kullanıyor. Sağlık tanıtım kuralları buna izin vermiyor, lütfen değiştirin ya da silin.",
    fear: "\"{phrase}\" okuyanı korkutuyor ya da acele ettiriyor. Sağlık tanıtım kuralları buna izin vermiyor, lütfen değiştirin ya da silin.",
    booking: "\"{phrase}\" izleyeni randevu almaya ya da kliniğinize ulaşmaya yönlendiriyor. Türkiye'deki kurallar yalnızca bilgilendirmeye izin veriyor, lütfen değiştirin ya da silin.",
    market: "\"{phrase}\" ülkenizdeki sağlık tanıtım kurallarına aykırı, lütfen değiştirin ya da silin.",
    mixedScript: "\"{phrase}\" farklı alfabelerden harfleri karıştırıyor, bu yüzden kontrol kelimeyi tanıyamıyor. Lütfen normal harflerle yeniden yazın.",
  },
};

const fr: CaptionEditText = {
  save: "Vérifier et enregistrer",
  saving: "Vérification…",
  cancel: "Annuler",
  reset: "Revenir à notre texte",
  saved: "Enregistré. Nous n'avons trouvé aucune des formulations interdites par les règles de publicité en santé. Ce que votre texte dit des soins relève de votre responsabilité, et Copier utilise maintenant votre texte.",
  resetDone: "Notre texte est de retour.",
  count: "{n} / {max}",
  tags: "{n} / {max} hashtags",
  help: "À l'enregistrement, nous cherchons, comme dans le nôtre, les formulations interdites par les règles de publicité en santé. Nous ne jugeons pas le sens de votre texte, ce qu'il dit des soins relève donc de votre responsabilité. Rien n'est publié.",
  failed: "Votre texte n'a pas été enregistré. Veuillez réessayer.",
  unavailable: "La modification de ce texte n'est pas encore disponible. Veuillez réessayer plus tard.",
  stale: "Ce texte a changé après que vous l'avez ouvert : le vôtre n'a donc pas été enregistré. Copiez ce que vous avez écrit, rechargez la page et réessayez.",
  problems: {
    empty: "Le texte est vide. Écrivez quelque chose ou revenez à notre texte.",
    tooLong: "Ce texte compte {n} caractères. La limite est de {max}, veuillez le raccourcir.",
    tooManyTags: "Ce texte compte {n} hashtags. Instagram en autorise {max} au plus, veuillez en retirer.",
    notice: "Cette phrase doit rester dans le texte, mot pour mot : « {notice} »",
    promise: "« {phrase} » promet un résultat. Les règles de publicité en santé ne le permettent pas, veuillez le modifier ou le retirer.",
    best: "« {phrase} » prétend être le meilleur ou meilleur que d'autres. Les règles de publicité en santé ne le permettent pas, veuillez le modifier ou le retirer.",
    price: "« {phrase} » parle d'un prix, d'une remise ou d'une offre. Les règles de publicité en santé ne le permettent pas, veuillez le modifier ou le retirer.",
    beforeAfter: "« {phrase} » renvoie à un résultat avant-après. Les règles de publicité en santé ne le permettent pas, veuillez le modifier ou le retirer.",
    testimonial: "« {phrase} » utilise l'histoire ou l'avis d'un patient. Les règles de publicité en santé ne le permettent pas, veuillez le modifier ou le retirer.",
    fear: "« {phrase} » fait peur ou presse le lecteur. Les règles de publicité en santé ne le permettent pas, veuillez le modifier ou le retirer.",
    booking: "« {phrase} » invite à prendre rendez-vous ou à contacter votre cabinet. Les règles de votre pays n'autorisent que l'information, veuillez le modifier ou le retirer.",
    market: "« {phrase} » va contre les règles de publicité en santé de votre pays, veuillez le modifier ou le retirer.",
    mixedScript: "« {phrase} » mélange des lettres de plusieurs alphabets, si bien que la vérification ne reconnaît pas le mot. Veuillez le retaper avec des lettres ordinaires.",
  },
};

const ja: CaptionEditText = {
  save: "確認して保存",
  saving: "確認しています…",
  cancel: "キャンセル",
  reset: "元の文章に戻す",
  saved: "保存しました。医療広告のルールで禁じられている表現は見つかりませんでした。治療についての内容は、ご自身の責任でご確認ください。コピーではこの文章が使われます。",
  resetDone: "元の文章に戻しました。",
  count: "{n} / {max}",
  tags: "ハッシュタグ {n} / {max}",
  help: "保存すると、私たちの文章と同じく、医療広告のルールで禁じられている表現がないか確認します。文章の意味までは判断しないため、治療についての内容はご自身の責任でご確認ください。投稿はされません。",
  failed: "保存できませんでした。もう一度お試しください。",
  unavailable: "この文章の編集はまだご利用いただけません。しばらくしてからもう一度お試しください。",
  stale: "開いた後にこの文章が変更されたため、保存されませんでした。書いた内容をコピーし、ページを再読み込みしてからもう一度お試しください。",
  problems: {
    empty: "文章が空です。何か書くか、元の文章に戻してください。",
    tooLong: "この文章は{n}文字です。上限は{max}文字なので、短くしてください。",
    tooManyTags: "ハッシュタグが{n}個あります。Instagramでは{max}個までなので、いくつか削除してください。",
    notice: "次の文は、そのまま文章に残す必要があります：「{notice}」",
    promise: "「{phrase}」は効果を約束しています。医療広告のルールで認められていないため、変更するか削除してください。",
    best: "「{phrase}」は一番である、または他より優れていると述べています。医療広告のルールで認められていないため、変更するか削除してください。",
    price: "「{phrase}」は料金、割引、キャンペーンに触れています。医療広告のルールで認められていないため、変更するか削除してください。",
    beforeAfter: "「{phrase}」はビフォーアフターの結果を示しています。医療広告のルールで認められていないため、変更するか削除してください。",
    testimonial: "「{phrase}」は患者さんの体験談や口コミを使っています。医療広告のルールで認められていないため、変更するか削除してください。",
    fear: "「{phrase}」は読む人を怖がらせたり、急がせたりします。医療広告のルールで認められていないため、変更するか削除してください。",
    booking: "「{phrase}」は予約や医院への連絡を促しています。お住まいの国のルールでは情報提供のみ認められているため、変更するか削除してください。",
    market: "「{phrase}」はお住まいの国の医療広告のルールに反しているため、変更するか削除してください。",
    mixedScript: "「{phrase}」には異なる文字体系の文字が混ざっていて、確認で言葉を読み取れません。通常の文字で入力し直してください。",
  },
};

const ar: CaptionEditText = {
  save: "فحص وحفظ",
  saving: "جارٍ الفحص…",
  cancel: "إلغاء",
  reset: "العودة إلى نصّنا",
  saved: "تم الحفظ. لم نجد أيًّا من العبارات التي تمنعها قواعد الإعلان الصحي. ما يقوله نصّكم عن العلاجات مسؤوليتكم، وزر النسخ يستخدمه الآن.",
  resetDone: "عاد نصّنا.",
  count: "{n} / {max}",
  tags: "{n} / {max} وسوم",
  help: "عند الحفظ نبحث عن العبارات التي تمنعها قواعد الإعلان الصحي، كما نفعل في نصّنا. لا نحكم على معنى نصّكم، لذا فما يقوله عن العلاجات مسؤوليتكم. لا يُنشر أي شيء.",
  failed: "لم يُحفظ نصّكم. يُرجى المحاولة مرة أخرى.",
  unavailable: "تعديل هذا النص غير متاح بعد. يُرجى المحاولة لاحقًا.",
  stale: "تغيّر هذا النص بعد أن فتحته، لذلك لم يُحفظ نصك. انسخ ما كتبته، وأعد تحميل الصفحة، ثم حاول مرة أخرى.",
  problems: {
    empty: "النص فارغ. اكتبوا شيئًا أو عودوا إلى نصّنا.",
    tooLong: "في هذا النص {n} حرفًا. الحد الأقصى {max}، لذا يُرجى اختصاره.",
    tooManyTags: "في هذا النص {n} وسوم. يسمح إنستغرام بـ {max} على الأكثر، لذا يُرجى حذف بعضها.",
    notice: "يجب أن تبقى هذه الجملة في النص كما هي: «{notice}»",
    promise: "«{phrase}» يعد بنتيجة. قواعد الإعلان الصحي لا تسمح بذلك، لذا يُرجى تغييره أو حذفه.",
    best: "«{phrase}» يدّعي أنه الأفضل أو أفضل من غيره. قواعد الإعلان الصحي لا تسمح بذلك، لذا يُرجى تغييره أو حذفه.",
    price: "«{phrase}» يتحدث عن سعر أو خصم أو عرض. قواعد الإعلان الصحي لا تسمح بذلك، لذا يُرجى تغييره أو حذفه.",
    beforeAfter: "«{phrase}» يشير إلى نتيجة قبل وبعد. قواعد الإعلان الصحي لا تسمح بذلك، لذا يُرجى تغييره أو حذفه.",
    testimonial: "«{phrase}» يستخدم قصة مريض أو تقييمه. قواعد الإعلان الصحي لا تسمح بذلك، لذا يُرجى تغييره أو حذفه.",
    fear: "«{phrase}» يخيف القارئ أو يستعجله. قواعد الإعلان الصحي لا تسمح بذلك، لذا يُرجى تغييره أو حذفه.",
    booking: "«{phrase}» يدعو المشاهد إلى الحجز أو التواصل مع عيادتكم. قواعد بلدكم تسمح بالمعلومات فقط، لذا يُرجى تغييره أو حذفه.",
    market: "«{phrase}» يخالف قواعد الإعلان الصحي في بلدكم، لذا يُرجى تغييره أو حذفه.",
    mixedScript: "«{phrase}» يخلط حروفًا من أبجديات مختلفة، فلا يتعرّف الفحص على الكلمة. يُرجى كتابتها من جديد بحروف عادية.",
  },
};

const pl: CaptionEditText = {
  save: "Sprawdź i zapisz",
  saving: "Sprawdzamy…",
  cancel: "Anuluj",
  reset: "Wróć do naszego tekstu",
  saved: "Zapisano. Nie znaleźliśmy żadnego ze sformułowań zakazanych przez zasady reklamy medycznej. Za to, co tekst mówi o leczeniu, odpowiadają Państwo, a Kopiuj używa teraz Państwa tekstu.",
  resetDone: "Nasz tekst wrócił.",
  count: "{n} / {max}",
  tags: "{n} / {max} hashtagów",
  help: "Przy zapisie szukamy, tak jak w naszym tekście, sformułowań zakazanych przez zasady reklamy medycznej. Nie oceniamy, co tekst znaczy, więc za to, co mówi o leczeniu, odpowiadają Państwo. Nic nie zostanie opublikowane.",
  failed: "Tekst nie został zapisany. Prosimy spróbować ponownie.",
  unavailable: "Edycja tego tekstu nie jest jeszcze dostępna. Prosimy spróbować później.",
  stale: "Ten tekst zmienił się po tym, jak go otworzono, więc Twój nie został zapisany. Skopiuj to, co napisano, odśwież stronę i spróbuj ponownie.",
  problems: {
    empty: "Tekst jest pusty. Prosimy coś wpisać albo wrócić do naszego tekstu.",
    tooLong: "Ten tekst ma {n} znaków. Limit to {max}, prosimy go skrócić.",
    tooManyTags: "Ten tekst ma {n} hashtagów. Instagram pozwala najwyżej na {max}, prosimy usunąć część z nich.",
    notice: "To zdanie musi zostać w tekście dosłownie: „{notice}”",
    promise: "„{phrase}” obiecuje efekt. Zasady reklamy medycznej na to nie pozwalają, prosimy to zmienić lub usunąć.",
    best: "„{phrase}” twierdzi, że coś jest najlepsze albo lepsze od innych. Zasady reklamy medycznej na to nie pozwalają, prosimy to zmienić lub usunąć.",
    price: "„{phrase}” dotyczy ceny, rabatu lub promocji. Zasady reklamy medycznej na to nie pozwalają, prosimy to zmienić lub usunąć.",
    beforeAfter: "„{phrase}” odnosi się do efektu przed i po. Zasady reklamy medycznej na to nie pozwalają, prosimy to zmienić lub usunąć.",
    testimonial: "„{phrase}” wykorzystuje historię lub opinię pacjenta. Zasady reklamy medycznej na to nie pozwalają, prosimy to zmienić lub usunąć.",
    fear: "„{phrase}” straszy lub pogania czytelnika. Zasady reklamy medycznej na to nie pozwalają, prosimy to zmienić lub usunąć.",
    booking: "„{phrase}” zachęca do umówienia wizyty lub kontaktu z gabinetem. Zasady w Państwa kraju pozwalają tylko na informację, prosimy to zmienić lub usunąć.",
    market: "„{phrase}” narusza zasady reklamy medycznej w Państwa kraju, prosimy to zmienić lub usunąć.",
    mixedScript: "„{phrase}” łączy litery z różnych alfabetów, przez co kontrola nie rozpoznaje słowa. Prosimy wpisać je ponownie zwykłymi literami.",
  },
};

export const CAPTION_EDIT_TEXT: Record<Locale, CaptionEditText> = { en, de, es, tr, fr, ja, ar, pl };

export function captionEditText(locale: Locale): CaptionEditText {
  return CAPTION_EDIT_TEXT[locale] ?? en;
}
