import type { Locale } from "./dentvideo";

/**
 * A Practice clinic that has not chosen its second language yet (journey C8): the library banner, its
 * link to Settings, and the line in the "videos ready" email. Read on the server only (the app page passes
 * the clinic's own sentence to the banner; lib/dentvid/email.ts), so it never ships in eight languages.
 */
export type PracticeMissingText = {
  missing: string;
  missingAction: string;
  missingEmail: string;
};

export const PRACTICE_MISSING_TEXT: Record<Locale, PracticeMissingText> = {
  en: {
    missing: "Practice includes every video in a second language too, but you haven't chosen one yet. Choose it in Settings and your next videos come in both languages.",
    missingAction: "Choose a second language",
    missingEmail: "Your plan includes every video in a second language too, but none is chosen yet. Choose one in Settings → Second language and your next videos come in both.",
  },
  de: {
    missing: "Practice enthält jedes Video auch in einer zweiten Sprache, aber Sie haben noch keine gewählt. Wählen Sie sie in den Einstellungen, dann kommen Ihre nächsten Videos in beiden Sprachen.",
    missingAction: "Zweite Sprache wählen",
    missingEmail: "Ihr Tarif enthält jedes Video auch in einer zweiten Sprache, aber es ist noch keine gewählt. Wählen Sie sie unter Einstellungen → Zweite Sprache, dann kommen Ihre nächsten Videos in beiden Sprachen.",
  },
  es: {
    missing: "Practice incluye cada vídeo también en un segundo idioma, pero aún no has elegido uno. Elígelo en Ajustes y tus próximos vídeos llegarán en los dos idiomas.",
    missingAction: "Elegir el segundo idioma",
    missingEmail: "Tu plan incluye cada vídeo también en un segundo idioma, pero aún no has elegido uno. Elígelo en Ajustes → Segundo idioma y tus próximos vídeos llegarán en los dos.",
  },
  tr: {
    missing: "Practice planınız her videoyu ikinci bir dilde de içerir, ama henüz bir dil seçmediniz. Ayarlar'dan seçtiğinizde sonraki videolarınız iki dilde gelir.",
    missingAction: "İkinci dili seçin",
    missingEmail: "Planınız her videoyu ikinci bir dilde de içerir, ama henüz bir dil seçilmedi. Ayarlar → İkinci dil bölümünden seçtiğinizde sonraki videolarınız iki dilde gelir.",
  },
  fr: {
    missing: "Practice inclut chaque vidéo aussi dans une deuxième langue, mais vous n'en avez pas encore choisi. Choisissez-la dans les Réglages et vos prochaines vidéos arriveront dans les deux langues.",
    missingAction: "Choisir une deuxième langue",
    missingEmail: "Votre formule inclut chaque vidéo aussi dans une deuxième langue, mais aucune n'est encore choisie. Choisissez-la dans Réglages → Deuxième langue et vos prochaines vidéos arriveront dans les deux.",
  },
  ja: {
    missing: "Practiceでは各動画を2つ目の言語でもお届けしますが、まだ言語が選ばれていません。設定で選ぶと、次回以降の動画が両方の言語で届きます。",
    missingAction: "2つ目の言語を選ぶ",
    missingEmail: "ご契約のプランでは各動画を2つ目の言語でもお届けしますが、まだ言語が選ばれていません。設定 → 2つ目の言語で選ぶと、次回以降の動画が両方の言語で届きます。",
  },
  ar: {
    missing: "تتضمن باقة Practice كل فيديو بلغة ثانية أيضاً، لكنكم لم تختاروها بعد. اختاروها من الإعدادات لتصلكم الفيديوهات التالية باللغتين.",
    missingAction: "اختيار اللغة الثانية",
    missingEmail: "تتضمن باقتكم كل فيديو بلغة ثانية أيضاً، لكنكم لم تختاروها بعد. اختاروها من الإعدادات ← اللغة الثانية لتصلكم الفيديوهات التالية باللغتين.",
  },
  pl: {
    missing: "Plan Practice obejmuje każdy film także w drugim języku, ale nie wybrano go jeszcze. Wystarczy wybrać go w Ustawieniach, a kolejne filmy przyjdą w obu językach.",
    missingAction: "Wybierz drugi język",
    missingEmail: "Państwa plan obejmuje każdy film także w drugim języku, ale nie wybrano go jeszcze. Wystarczy wybrać go w Ustawieniach → Drugi język, a kolejne filmy przyjdą w obu językach.",
  },
};
