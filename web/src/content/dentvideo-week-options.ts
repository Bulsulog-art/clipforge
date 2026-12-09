import type { Locale } from "./dentvideo-locales";

/**
 * Two things a clinic can do about a week (owner direction 2026-12-09):
 *
 *   replacement  a declined video of the current week gets ONE new video on a
 *                different topic (lib/dentvid/replacement.ts; at most two a week)
 *   skip         "Skip a week": no videos are made for the weeks the clinic picks
 *                (lib/dentvid/skip-weeks.ts)
 *
 * The skip copy says what it means for the bill in plain words, in every
 * language: the subscription keeps running and is charged as usual, and a
 * skipped week is NOT credited, refunded or made later. Nothing here may be
 * read as a credit, a refund, a discount or a pause of the payment.
 *
 * `{date}`, `{max}` and `{ahead}` are filled by the caller (fillText).
 */
export type WeekOptionsText = {
  replacement: {
    /** On a declined video while its replacement is queued or being made. */
    making: string;
    /** On a declined video once the replacement is in the week. */
    done: string;
    /** On a declined video whose replacement failed or did not pass the checks. */
    notMade: string;
    /** A small label on the replacement video's card. */
    label: string;
  };
  skip: {
    title: string;
    body: string;
    /** What a skipped week means for the bill. Shown always, right under the body. */
    billing: string;
    weekOf: string;
    skip: string;
    keep: string;
    skipped: string;
    limit: string;
    saved: string;
    failed: string;
    unavailable: string;
    tooMany: string;
    locked: string;
    /** On the library's home when the week on show was skipped. */
    notice: string;
  };
};

export const WEEK_OPTIONS_TEXT: Record<Locale, WeekOptionsText> = {
  en: {
    replacement: {
      making: "We are making a replacement on a different topic. It will appear in this week for your approval.",
      done: "A replacement on a different topic was added to this week.",
      notMade: "A replacement could not be made this time.",
      label: "Replacement",
    },
    skip: {
      title: "Skip a week",
      body: "Closed or away? Choose the weeks you want no videos for. We make nothing for a skipped week.",
      billing: "Your subscription keeps running and is charged as usual. A skipped week is not credited, refunded or made later. To stop paying, cancel under \"Your plan\".",
      weekOf: "Week of {date}",
      skip: "Skip",
      keep: "Make it after all",
      skipped: "Skipped",
      limit: "At most {max} weeks at a time, up to {ahead} weeks ahead. The coming week can be skipped until Saturday 18:00 UTC, when we start making it.",
      saved: "Saved.",
      failed: "That could not be saved. Please try again.",
      unavailable: "This is not available yet.",
      tooMany: "You have already skipped {max} weeks. Bring one back first.",
      locked: "This week can no longer be changed.",
      notice: "You skipped this week: no videos are made for it.",
    },
  },
  de: {
    replacement: {
      making: "Wir erstellen einen Ersatz zu einem anderen Thema. Er erscheint in dieser Woche zur Freigabe.",
      done: "Ein Ersatz zu einem anderen Thema wurde dieser Woche hinzugefügt.",
      notMade: "Ein Ersatz konnte diesmal nicht erstellt werden.",
      label: "Ersatz",
    },
    skip: {
      title: "Eine Woche aussetzen",
      body: "Geschlossen oder im Urlaub? Wählen Sie die Wochen, für die Sie keine Videos möchten. Für eine ausgesetzte Woche erstellen wir nichts.",
      billing: "Ihr Abo läuft weiter und wird wie gewohnt berechnet. Eine ausgesetzte Woche wird nicht gutgeschrieben, nicht erstattet und nicht nachgeholt. Wenn Sie nicht mehr zahlen möchten, kündigen Sie unter „Ihr Tarif“.",
      weekOf: "Woche ab {date}",
      skip: "Aussetzen",
      keep: "Doch erstellen",
      skipped: "Ausgesetzt",
      limit: "Höchstens {max} Wochen gleichzeitig, bis zu {ahead} Wochen im Voraus. Die kommende Woche lässt sich bis Samstag 18:00 UTC aussetzen; dann beginnen wir mit der Erstellung.",
      saved: "Gespeichert.",
      failed: "Das konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.",
      unavailable: "Das ist noch nicht verfügbar.",
      tooMany: "Sie haben bereits {max} Wochen ausgesetzt. Nehmen Sie zuerst eine zurück.",
      locked: "Diese Woche lässt sich nicht mehr ändern.",
      notice: "Sie haben diese Woche ausgesetzt: Für sie werden keine Videos erstellt.",
    },
  },
  es: {
    replacement: {
      making: "Estamos haciendo un vídeo de sustitución sobre otro tema. Aparecerá en esta semana para que lo apruebes.",
      done: "Se añadió a esta semana un vídeo de sustitución sobre otro tema.",
      notMade: "Esta vez no se pudo hacer un vídeo de sustitución.",
      label: "Sustitución",
    },
    skip: {
      title: "Saltar una semana",
      body: "¿Cerrado o de vacaciones? Elige las semanas para las que no quieres vídeos. No hacemos nada para una semana saltada.",
      billing: "Tu suscripción sigue activa y se cobra como siempre. Una semana saltada no se abona, no se reembolsa ni se hace más tarde. Para dejar de pagar, cancela en «Tu plan».",
      weekOf: "Semana del {date}",
      skip: "Saltar",
      keep: "Hacerla igualmente",
      skipped: "Saltada",
      limit: "Como máximo {max} semanas a la vez y hasta {ahead} semanas por adelantado. La próxima semana se puede saltar hasta el sábado a las 18:00 UTC, cuando empezamos a hacerla.",
      saved: "Guardado.",
      failed: "No se pudo guardar. Inténtalo de nuevo.",
      unavailable: "Esto aún no está disponible.",
      tooMany: "Ya has saltado {max} semanas. Recupera una primero.",
      locked: "Esta semana ya no se puede cambiar.",
      notice: "Has saltado esta semana: no se hacen vídeos para ella.",
    },
  },
  tr: {
    replacement: {
      making: "Yerine farklı bir konuda yeni bir video hazırlıyoruz. Onayınız için bu haftada görünecek.",
      done: "Bu haftaya, yerine farklı bir konuda yeni bir video eklendi.",
      notMade: "Bu kez yerine yeni bir video hazırlanamadı.",
      label: "Yerine yapıldı",
    },
    skip: {
      title: "Bir haftayı atla",
      body: "Kapalı mısınız ya da tatilde misiniz? Video istemediğiniz haftaları seçin. Atlanan hafta için hiçbir şey hazırlamayız.",
      billing: "Aboneliğiniz devam eder ve her zamanki gibi ücretlendirilir. Atlanan hafta için alacak yazılmaz, iade yapılmaz ve o hafta sonradan hazırlanmaz. Ödemeyi durdurmak için \"Planınız\" bölümünden iptal edin.",
      weekOf: "{date} haftası",
      skip: "Atla",
      keep: "Yine de hazırla",
      skipped: "Atlandı",
      limit: "Aynı anda en fazla {max} hafta, en çok {ahead} hafta sonrasına kadar. Önümüzdeki hafta, hazırlamaya başladığımız cumartesi 18:00 UTC'ye kadar atlanabilir.",
      saved: "Kaydedildi.",
      failed: "Kaydedilemedi. Lütfen tekrar deneyin.",
      unavailable: "Bu henüz kullanılamıyor.",
      tooMany: "Zaten {max} hafta atladınız. Önce birini geri alın.",
      locked: "Bu hafta artık değiştirilemez.",
      notice: "Bu haftayı atladınız: bu hafta için video hazırlanmıyor.",
    },
  },
  fr: {
    replacement: {
      making: "Nous préparons une vidéo de remplacement sur un autre sujet. Elle apparaîtra dans cette semaine pour votre validation.",
      done: "Une vidéo de remplacement sur un autre sujet a été ajoutée à cette semaine.",
      notMade: "Cette fois, la vidéo de remplacement n'a pas pu être réalisée.",
      label: "Remplacement",
    },
    skip: {
      title: "Sauter une semaine",
      body: "Fermé ou en congé ? Choisissez les semaines pour lesquelles vous ne voulez pas de vidéos. Nous ne préparons rien pour une semaine sautée.",
      billing: "Votre abonnement continue et est facturé comme d'habitude. Une semaine sautée n'est ni créditée, ni remboursée, ni réalisée plus tard. Pour arrêter de payer, résiliez dans « Votre formule ».",
      weekOf: "Semaine du {date}",
      skip: "Sauter",
      keep: "La réaliser quand même",
      skipped: "Sautée",
      limit: "Au plus {max} semaines à la fois, jusqu'à {ahead} semaines à l'avance. La semaine à venir peut être sautée jusqu'au samedi 18:00 UTC, moment où nous commençons à la préparer.",
      saved: "Enregistré.",
      failed: "Impossible d'enregistrer. Merci de réessayer.",
      unavailable: "Ce n'est pas encore disponible.",
      tooMany: "Vous avez déjà sauté {max} semaines. Rétablissez-en une d'abord.",
      locked: "Cette semaine ne peut plus être modifiée.",
      notice: "Vous avez sauté cette semaine : aucune vidéo n'est réalisée pour elle.",
    },
  },
  ja: {
    replacement: {
      making: "別のテーマで代わりの動画を作成しています。完成すると、承認用にこの週に表示されます。",
      done: "別のテーマの代わりの動画がこの週に追加されました。",
      notMade: "今回は代わりの動画を作成できませんでした。",
      label: "代わりの動画",
    },
    skip: {
      title: "週をスキップ",
      body: "休診やご不在の週はありますか。動画が不要な週を選んでください。スキップした週の動画は作成しません。",
      billing: "ご契約は継続し、料金は通常どおり請求されます。スキップした週について、クレジットの付与、返金、後日の作成はありません。お支払いを止めるには「ご契約中のプラン」から解約してください。",
      weekOf: "{date}の週",
      skip: "スキップ",
      keep: "やはり作成する",
      skipped: "スキップ済み",
      limit: "同時にスキップできるのは最大{max}週、{ahead}週先までです。次の週は、作成を始める土曜18:00（UTC）まで変更できます。",
      saved: "保存しました。",
      failed: "保存できませんでした。もう一度お試しください。",
      unavailable: "この機能はまだご利用いただけません。",
      tooMany: "すでに{max}週をスキップしています。先に1週を元に戻してください。",
      locked: "この週はもう変更できません。",
      notice: "この週はスキップされています。この週の動画は作成されません。",
    },
  },
  ar: {
    replacement: {
      making: "نُعِدّ فيديو بديلاً عن موضوع آخر. سيظهر في هذا الأسبوع لتعتمدوه.",
      done: "أُضيف إلى هذا الأسبوع فيديو بديل عن موضوع آخر.",
      notMade: "تعذّر إعداد فيديو بديل هذه المرة.",
      label: "بديل",
    },
    skip: {
      title: "تخطّي أسبوع",
      body: "العيادة مغلقة أو أنتم في إجازة؟ اختاروا الأسابيع التي لا تريدون فيها فيديوهات. لا نُعِدّ شيئاً للأسبوع المتخطّى.",
      billing: "اشتراككم يبقى سارياً ويُحصَّل كالمعتاد. الأسبوع المتخطّى لا يُحتسب رصيداً ولا يُستردّ مبلغه ولا يُنفَّذ لاحقاً. لإيقاف الدفع، ألغوا الاشتراك من قسم «باقتكم».",
      weekOf: "أسبوع {date}",
      skip: "تخطّي",
      keep: "إعداده على أي حال",
      skipped: "تم تخطّيه",
      limit: "بحد أقصى {max} أسابيع في وقت واحد، وحتى {ahead} أسابيع مقدّماً. يمكن تخطّي الأسبوع القادم حتى السبت 18:00 بالتوقيت العالمي (UTC)، حين نبدأ بإعداده.",
      saved: "تم الحفظ.",
      failed: "تعذّر الحفظ. يُرجى المحاولة مرة أخرى.",
      unavailable: "هذه الميزة غير متاحة بعد.",
      tooMany: "لقد تخطّيتم {max} أسابيع بالفعل. أعيدوا أحدها أولاً.",
      locked: "لم يعد من الممكن تغيير هذا الأسبوع.",
      notice: "لقد تخطّيتم هذا الأسبوع: لا تُعَدّ له فيديوهات.",
    },
  },
  pl: {
    replacement: {
      making: "Przygotowujemy film zastępczy na inny temat. Pojawi się w tym tygodniu do zatwierdzenia.",
      done: "Do tego tygodnia dodano film zastępczy na inny temat.",
      notMade: "Tym razem nie udało się przygotować filmu zastępczego.",
      label: "Zastępczy",
    },
    skip: {
      title: "Pominięcie tygodnia",
      body: "Gabinet zamknięty albo urlop? Prosimy wybrać tygodnie, na które filmy nie są potrzebne. Na pominięty tydzień nic nie przygotowujemy.",
      billing: "Subskrypcja trwa dalej i jest rozliczana jak zwykle. Pominięty tydzień nie jest zaliczany na poczet kolejnych opłat, nie podlega zwrotowi i nie jest realizowany później. Aby przestać płacić, można anulować subskrypcję w sekcji „Państwa plan”.",
      weekOf: "Tydzień od {date}",
      skip: "Pomiń",
      keep: "Jednak przygotuj",
      skipped: "Pominięty",
      limit: "Najwyżej {max} tygodnie naraz, do {ahead} tygodni naprzód. Najbliższy tydzień można pominąć do soboty 18:00 UTC, kiedy zaczynamy go przygotowywać.",
      saved: "Zapisano.",
      failed: "Nie udało się zapisać. Prosimy spróbować ponownie.",
      unavailable: "To nie jest jeszcze dostępne.",
      tooMany: "Pominięto już {max} tygodnie. Najpierw prosimy przywrócić jeden.",
      locked: "Tego tygodnia nie można już zmienić.",
      notice: "Ten tydzień został pominięty: nie powstają na niego filmy.",
    },
  },
};

const isLocale = (l: string | null | undefined): l is Locale => !!l && l in WEEK_OPTIONS_TEXT;

export function weekOptionsText(locale: string | null | undefined): WeekOptionsText {
  return WEEK_OPTIONS_TEXT[isLocale(locale) ? locale : "en"];
}

/** "{max}" → the number: every placeholder the sentence has, each occurrence. */
export function fillText(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}
