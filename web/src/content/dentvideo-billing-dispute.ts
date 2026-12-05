/**
 * The "dispute already decided" email (lifecycle-email.ts paymentProblemEmail kind
 * `dispute_closed`): the first chargeback event we saw was dispute.lost / dispute.accepted, so the
 * payment already went back to the card and "under review" would be untrue. Email only: kept
 * out of dentvideo-billing.ts, which the browser loads, so these eight languages stay on the server.
 */
export type DisputeClosedCopy = { subject: string; preheader: string; body: string };

export const DISPUTE_CLOSED_COPY: Record<string, DisputeClosedCopy> = {
  en: {
    subject: "A payment was returned to your card",
    preheader: "Write to us and we'll sort it out with you.",
    body: "A payment for your plan was disputed with your bank or card provider and has been returned to your card, so new weekly videos are paused. Please don't buy a new plan. Write to {email} and we'll sort it out with you.",
  },
  de: {
    subject: "Eine Zahlung ging an Ihre Karte zurück",
    preheader: "Schreiben Sie uns, wir klären das gemeinsam mit Ihnen.",
    body: "Eine Zahlung für Ihren Tarif wurde bei Ihrer Bank beanstandet und ging an Ihre Karte zurück, daher sind neue Wochenvideos pausiert. Bitte kaufen Sie keinen neuen Tarif. Schreiben Sie an {email}, wir klären das gemeinsam mit Ihnen.",
  },
  es: {
    subject: "Un pago se ha devuelto a tu tarjeta",
    preheader: "Escríbenos y lo resolvemos contigo.",
    body: "Un pago de tu plan se reclamó ante tu banco o el emisor de tu tarjeta y se ha devuelto a tu tarjeta, así que los vídeos semanales nuevos están en pausa. No contrates un plan nuevo: escríbenos a {email} y lo resolvemos contigo.",
  },
  tr: {
    subject: "Planınıza ait bir ödeme kartınıza iade edildi",
    preheader: "Bize yazın, birlikte çözelim.",
    body: "Planınıza ait bir ödemeye bankanız üzerinden itiraz edildi ve ödeme kartınıza iade edildi; bu yüzden yeni haftalık videolar duraklatıldı. Lütfen yeni bir plan satın almayın. {email} adresine yazın, birlikte çözelim.",
  },
  fr: {
    subject: "Un paiement a été recrédité sur votre carte",
    preheader: "Écrivez-nous et nous réglerons cela avec vous.",
    body: "Un paiement de votre formule a été contesté auprès de votre banque et recrédité sur votre carte : les nouvelles vidéos hebdomadaires sont donc en pause. Ne souscrivez pas de nouvelle formule. Écrivez-nous à {email} et nous réglerons cela avec vous.",
  },
  ja: {
    subject: "プランのお支払いがカードに返金されました",
    preheader: "ご連絡いただければ、一緒に解決いたします。",
    body: "プランのお支払いが銀行に異議申し立てされ、カードに返金されたため、新しい週次動画を一時停止しています。新しいプランはお申し込みにならず、{email} までご連絡ください。",
  },
  ar: {
    subject: "أُعيدت دفعة باقتكم إلى بطاقتكم",
    preheader: "راسلونا وسنحلّ الأمر معكم.",
    body: "تم الاعتراض على دفعة لباقتكم لدى البنك أو مُصدر البطاقة وأُعيدت إلى بطاقتكم، لذا أوقفنا الفيديوهات الأسبوعية الجديدة مؤقتاً. يُرجى عدم شراء باقة جديدة، وراسلونا على {email} وسنحلّ الأمر معكم.",
  },
  pl: {
    subject: "Płatność za Państwa plan wróciła na kartę",
    preheader: "Prosimy o wiadomość, wspólnie to wyjaśnimy.",
    body: "Płatność za Państwa plan została zakwestionowana w banku lub u wydawcy karty i wróciła na kartę, dlatego nowe cotygodniowe filmy są wstrzymane. Prosimy nie kupować nowego planu. Wystarczy napisać na {email}, a wspólnie to wyjaśnimy.",
  },
};

/** The clinic's language, else English (the same fallback as billingText). */
export function disputeClosedText(lang: string): DisputeClosedCopy {
  return DISPUTE_CLOSED_COPY[lang] ?? DISPUTE_CLOSED_COPY.en;
}
