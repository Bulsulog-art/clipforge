import type { Guide } from "../dentvideo";

// Wartezimmer-TV für Zahnarztpraxen (2026-12-05). Google Suggest (de, 2026-12-05)
// zeigt für „wartezimmer tv“: kosten, kostenlos, selbst erstellen, beispiele,
// werbung schalten, zahnarzt, arztpraxis; bisher gab es dazu keine deutsche Seite.
//
// Gelesen am 2026-12-05 auf den amtlichen Seiten: BGH-Pressemitteilung Nr. 101/2015
// (Urteil vom 18. Juni 2015, I ZR 14/14, mit Verweis auf EuGH C-135/10 vom
// 15. März 2012) und die Beitragsstaffel für Betriebsstätten auf rundfunkbeitrag.de.
// HWG, MBO-Z und DSGVO wie im HWG-Ratgeber (de.ts). Keine Beträge (die Staffel
// wird nur als „Drittelbeitrag“ genannt), keine Prozente, keine Zahlen, die nicht
// aus einer der Quellen stammen.

const BGH_2015 = {
  label: "Bundesgerichtshof, Pressemitteilung Nr. 101/2015: Hintergrundmusik in Zahnarztpraxen (Urteil vom 18. Juni 2015, I ZR 14/14)",
  url: "https://www.bundesgerichtshof.de/SharedDocs/Pressemitteilungen/DE/2015/2015101.html",
};
const URHG_15 = { label: "§ 15 UrhG: Allgemeines (öffentliche Wiedergabe), gesetze-im-internet.de", url: "https://www.gesetze-im-internet.de/urhg/__15.html" };
const RUNDFUNK = {
  label: "ARD ZDF Deutschlandradio Beitragsservice: Rundfunkbeitrag für Unternehmen und Institutionen (Beitragsstaffel nach Beschäftigten pro Betriebsstätte)",
  url: "https://www.rundfunkbeitrag.de/unternehmen_und_institutionen/index_ger.html",
};
const HWG11 = { label: "§ 11 HWG: Werbung außerhalb der Fachkreise (gesetze-im-internet.de)", url: "https://www.gesetze-im-internet.de/heilmwerbg/__11.html" };
const BZAEK = { label: "Bundeszahnärztekammer: Musterberufsordnung (MBO-Z), Abschnitt „Berufliche Kommunikation“", url: "https://www.bzaek.de/recht/musterberufsordnung/berufliche-kommunikation.html" };
const DSGVO = { label: "Datenschutz-Grundverordnung (DSGVO), Art. 9 (EUR-Lex)", url: "https://eur-lex.europa.eu/eli/reg/2016/679/oj" };

const DATE = "2026-12-05";

export const WAITING_ROOM_DE: Guide = {
  locale: "de",
  slug: "wartezimmer-tv-zahnarztpraxis",
  category: "video",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Wartezimmer-TV in der Zahnarztpraxis: Kosten, Inhalte, GEMA und Werberecht",
  seoTitle: "Wartezimmer-TV Zahnarztpraxis: Kosten, Inhalte, GEMA",
  seoDescription: "Wartezimmer-TV für Zahnärzte: Anbieter oder selbst erstellen, was es kostet, ob GEMA anfällt, was HWG und Datenschutz erlauben. Mit Checkliste.",
  description:
    "Wartezimmer-TV für Zahnarztpraxen: Anbieter-Programm oder selbst erstellt, Kostenpunkte, GEMA nach dem BGH-Urteil von 2015, Rundfunkbeitrag, HWG, Datenschutz und geeignete Inhalte.",
  h1: "Wartezimmer-TV in der Zahnarztpraxis: Was kostet es, was darf laufen?",
  intro:
    "Wartezimmer-TV ist ein Bildschirm im Wartebereich, der in Schleife kurze Inhalte zeigt: meist Aufklärung zu Behandlungen und Praxisinformationen. Eine Praxis kann ein fertiges Programm eines Anbieters abonnieren oder die Videos selbst zusammenstellen. Radio als Hintergrundmusik ist nach dem BGH-Urteil von 2015 im Allgemeinen keine vergütungspflichtige öffentliche Wiedergabe. Für die gezeigten Inhalte gelten Heilmittelwerbegesetz, Berufsordnung und Datenschutz wie in Social Media.",
  takeaways: [
    "Wartezimmer-TV gibt es als Abo eines Anbieters (Programm, oft mit Player) oder selbst erstellt mit eigenem Bildschirm und eigenen Videos.",
    "Der BGH hat am 18. Juni 2015 (I ZR 14/14) entschieden, dass Hintergrundmusik aus dem Radio in Zahnarztpraxen im Allgemeinen keine vergütungspflichtige öffentliche Wiedergabe ist.",
    "Das Urteil betrifft Radio im Hintergrund. Für Filme, Musik in Videos und Anbieter-Programme regeln Lizenz und Vertrag die Rechte.",
    "Inhalte im Wartezimmer richten sich an Laien: Heilmittelwerbegesetz und Berufsordnung gelten wie für Posts in Social Media.",
    "Videos laufen meist ohne Ton. Untertitel im Bild sind deshalb wichtiger als der Sprechertext.",
  ],
  sections: [
    {
      heading: "Was ist Wartezimmer-TV, und welche Varianten gibt es?",
      paragraphs: [
        "Gemeint ist ein Bildschirm im Wartebereich oder am Empfang, der ohne Bedienung eine Schleife aus kurzen Beiträgen abspielt. In Zahnarztpraxen sind es fast immer Aufklärung zu Behandlungen, Hinweise zur Prophylaxe, das Praxisteam und organisatorische Informationen wie Sprechzeiten oder Recall. Es gibt drei Wege dahin:",
      ],
      table: {
        caption: "Drei Wege zu Wartezimmer-TV in der Zahnarztpraxis",
        columns: ["Weg", "Wie es funktioniert", "Aufwand in der Praxis", "Passt zu einer Praxis, die"],
        rows: [
          [
            "Programm eines Anbieters",
            "Abo mit fertigen Beiträgen, oft mit eigenem Player oder einer App für den Fernseher; manche Anbieter finanzieren sich mit Werbung Dritter im Programm",
            "Gering: Themen auswählen, eigene Folien ergänzen",
            "kein eigenes Material pflegen und ein festes Programm möchte",
          ],
          [
            "Selbst erstellt",
            "Eigene Videos und Bilder auf einem USB-Stick, einem Mediaplayer oder einer Smart-TV-App in Schleife",
            "Mittel bis hoch: Inhalte erstellen, prüfen, aktuell halten",
            "eigenes Material hat und die Inhalte selbst bestimmen will",
          ],
          [
            "Aufklärungsvideos aus einer Bibliothek oder einem Werkzeug",
            "Fertige oder für die Praxis erstellte Aufklärungsvideos, die zusätzlich zu Website und Social Media im Wartezimmer laufen",
            "Gering bis mittel: auswählen, freigeben, Playlist anlegen",
            "dieselben Videos auch online nutzen möchte",
          ],
        ],
        note: "Typische Varianten, kein bestimmter Anbieter. Angebote und Vertragsbedingungen unterscheiden sich.",
      },
      after: [
        "Fragen Sie bei Anbieter-Programmen vor dem Vertrag, ob Fremdwerbung im Programm läuft und ob Sie sie abschalten können. Werbung für Produkte Dritter im eigenen Wartezimmer wirft berufsrechtliche Fragen auf, die Ihre Landeszahnärztekammer beantworten kann.",
      ],
    },
    {
      heading: "Was kostet Wartezimmer-TV?",
      paragraphs: [
        "Eine seriöse Pauschale gibt es nicht, weil sich die Kosten aus mehreren Posten zusammensetzen. Vergleichen Sie Angebote deshalb nach diesen Punkten und nicht nur nach dem Monatspreis:",
      ],
      list: [
        "Bildschirm und Abspielgerät: ein vorhandener Fernseher mit USB-Anschluss oder Mediaplayer reicht für eine selbst erstellte Schleife.",
        "Programm oder Inhalte: ein Abo beim Anbieter, eine Lizenz für eine Videobibliothek oder die Arbeitszeit des Teams für eigene Videos.",
        "Laufzeit und Kündigung: viele Abos laufen über Mindestlaufzeiten; lesen Sie die Kündigungsfrist vor der Unterschrift.",
        "Pflege: Wer tauscht Inhalte aus, wenn sich Sprechzeiten, Team oder Leistungen ändern?",
        "Rundfunkbeitrag: Er richtet sich bei Unternehmen nach der Zahl der Beschäftigten pro Betriebsstätte; die Zahl der Bildschirme kommt in der Staffel nicht vor. Eine Betriebsstätte mit bis zu acht Beschäftigten zahlt laut Beitragsservice einen Drittelbeitrag. Den aktuellen Betrag nennt der Beitragsrechner auf rundfunkbeitrag.de.",
      ],
      after: [
        "„Wartezimmer-TV kostenlos“ heißt in der Praxis meist: selbst erstellt auf vorhandener Technik. Das kostet kein Abo, aber Zeit für Erstellung, Prüfung und Aktualisierung. Rechnen Sie diese Zeit ehrlich ein, bevor Sie sich für einen Weg entscheiden.",
      ],
    },
    {
      heading: "Muss eine Zahnarztpraxis für Wartezimmer-TV GEMA-Gebühren zahlen?",
      paragraphs: [
        "Vorweg: Das einschlägige BGH-Urteil betrifft Radio als Hintergrundmusik. Ob für Fernsehen, Filme oder Videos im Wartezimmer Gebühren anfallen, entscheidet es nicht; dafür gelten die Tarife der GEMA und der anderen Verwertungsgesellschaften oder die Lizenzbedingungen des Anbieters. Für Radio im Hintergrund hat der Bundesgerichtshof die Frage beantwortet. Am 18. Juni 2015 (Az. I ZR 14/14) entschied er, dass die Wiedergabe von Hintergrundmusik in Zahnarztpraxen im Allgemeinen keine vergütungspflichtige öffentliche Wiedergabe im Sinne des Urheberrechtsgesetzes ist. Er folgte damit dem Gerichtshof der Europäischen Union, der am 15. März 2012 (C-135/10) entschieden hatte, dass eine öffentliche Wiedergabe eine unbestimmte Zahl potenzieller Adressaten und recht viele Personen voraussetzt; beides sei im Allgemeinen nicht erfüllt, wenn ein Zahnarzt für seine Patienten Radio als Hintergrundmusik laufen lässt. Im entschiedenen Fall durfte der Zahnarzt seinen Lizenzvertrag mit der GEMA deshalb fristlos kündigen.",
        "Drei Einschränkungen sollten Sie kennen. Erstens betrifft das Urteil Radio als Hintergrundmusik in einer Zahnarztpraxis; es ist keine allgemeine Freigabe für jede Art von Film oder Musik. Zweitens sagt der BGH „im Allgemeinen“: Ein Betrieb mit offenem Publikumsverkehr, etwa ein Café oder ein Ladengeschäft, kann anders zu beurteilen sein. Drittens ist bei einem Anbieter-Programm die Frage meist im Vertrag geregelt; fragen Sie schriftlich, ob die Rechte an Musik und Bildern im Programm abgegolten sind.",
        "Für selbst erstellte Videos ist der einfachste Weg, keine fremde Musik zu verwenden. Ein Aufklärungsvideo braucht keine Musik; eine klare Stimme und Untertitel tragen es. Wenn Sie Musik möchten, nutzen Sie nur Titel mit einer Lizenz, die die Nutzung in Ihrer Praxis ausdrücklich erlaubt, und heben Sie den Nachweis auf. Dies ist keine Rechtsberatung; bei Zweifeln hilft Ihre Kammer oder eine Fachanwältin für Urheber- oder Medizinrecht.",
      ],
    },
    {
      heading: "Gilt das Heilmittelwerbegesetz auch im Wartezimmer?",
      paragraphs: [
        "Ja. Patientinnen und Patienten im Wartezimmer sind Laien, also „außerhalb der Fachkreise“ im Sinne des § 11 HWG. Was auf dem Bildschirm läuft, wird deshalb so beurteilt wie ein Post in Social Media oder ein Text auf der Website. Dazu kommt die Berufsordnung Ihrer Landeszahnärztekammer, die sachliche Information erlaubt und anpreisende, irreführende oder vergleichende Werbung verbietet.",
        "Praktisch heißt das: keine Erfolgsversprechen („schmerzfrei“, „garantiert“, „hält ein Leben lang“), keine Superlative über die eigene Praxis, keine Rabatte oder Aktionen, keine Patientenstimmen, die als Äußerungen Dritter problematisch sein können, und Vorsicht bei Vorher-Nachher-Bildern. Die Einzelheiten mit Beispielen stehen im Ratgeber zum [Heilmittelwerbegesetz für Zahnärzte](guide:heilmittelwerbegesetz-zahnarzt-social-media). Einzelne Sätze können Sie mit unserem [Prüfwerkzeug „Ist mein Post erlaubt?“](checker:) gegen die deutschen Regeln prüfen; es ist ein Filter, keine Rechtsberatung.",
      ],
    },
    {
      heading: "Was ist beim Datenschutz zu beachten?",
      paragraphs: [
        "Gesundheitsdaten sind nach Art. 9 DSGVO besonders geschützt. Im Wartezimmer-TV haben deshalb weder Namen noch Fotos, Röntgenbilder oder Geschichten von Patientinnen und Patienten etwas zu suchen, es sei denn, eine ausdrückliche schriftliche Einwilligung für genau diese Nutzung liegt vor. Das gilt auch für scheinbar harmlose Inhalte wie ein Geburtstagsgruß mit Vornamen oder ein Teamfoto, auf dem im Hintergrund ein Behandlungsplan zu lesen ist.",
        "Vorsicht auch bei Aufrufsystemen auf demselben Bildschirm: Wer Patienten per Bildschirm aufruft, sollte Nummern statt Namen zeigen. Für Fotos und Videos des Teams holen Sie die Einwilligung der Mitarbeitenden ein und vermerken, wo das Material gezeigt wird.",
      ],
    },
    {
      heading: "Welche Inhalte eignen sich für das Wartezimmer?",
      paragraphs: [
        "Gute Inhalte beantworten eine Frage, die Patienten tatsächlich haben, in weniger als einer Minute, und funktionieren ohne Ton. Bewährte Themen:",
      ],
      list: [
        "Ablauf einer professionellen Zahnreinigung und warum sie regelmäßig sinnvoll ist",
        "Was bei Zahnfleischbluten zu tun ist und wann es ein Hinweis auf Parodontitis sein kann",
        "Richtiges Putzen und Zahnzwischenraumpflege, mit Bildern statt Text",
        "Wie eine Wurzelbehandlung abläuft, in ruhigen Worten",
        "Implantat, Brücke oder Prothese: welche Fragen man im Gespräch stellen kann",
        "Kinderzahnheilkunde: ab wann zum Zahnarzt, wie Eltern beim Putzen helfen",
        "Organisatorisches: Sprechzeiten, Notdienst, Online-Termin, Recall",
      ],
      after: [
        "Ideen für ein ganzes Jahr finden Sie im [Redaktionsplan für Zahnarztpraxen](guide:redaktionsplan-social-media-zahnarztpraxis); dieselben Themen eignen sich für Bildschirm und Social Media. Hintergründe zu Aufklärungsvideos und ihrer Rolle neben dem Aufklärungsgespräch stehen im Ratgeber [Patientenaufklärung per Video](guide:patientenaufklaerung-videos-zahnarztpraxis).",
      ],
    },
    {
      heading: "Wie erstellt man Wartezimmer-TV selbst?",
      ordered: true,
      paragraphs: ["Für eine selbst erstellte Schleife genügen ein Bildschirm und ein Abspielgerät. So gehen Sie vor:"],
      list: [
        "Format festlegen: Ein quer montierter Fernseher zeigt Hochformat-Videos mit schwarzen Rändern; ein hochkant montierter Bildschirm passt zu Videos für Instagram und TikTok.",
        "Zehn bis zwanzig kurze Beiträge auswählen, jeder zu genau einem Thema, und mit zwei oder drei Praxisinformationen mischen.",
        "Ton aus planen: Jeder Beitrag braucht gut lesbare Untertitel im Bild.",
        "Jeden Beitrag vor dem Abspielen gegen HWG, Berufsordnung und Datenschutz prüfen (Checkliste unten).",
        "Die Dateien als Playlist auf USB-Stick oder Mediaplayer legen und die Wiederholung einschalten.",
        "Einen festen Termin für den Austausch festlegen, zum Beispiel monatlich, und eine verantwortliche Person benennen.",
      ],
    },
    {
      heading: "Checkliste vor dem Einschalten",
      paragraphs: ["Gehen Sie diese Punkte für jeden neuen Beitrag durch:"],
      list: [
        "Keine Erfolgsversprechen, Superlative, Rabatte oder Aktionen",
        "Keine Patientennamen, Patientenfotos oder Patientenstimmen ohne schriftliche Einwilligung",
        "Untertitel vorhanden und am Bildschirm aus der Sitzposition lesbar",
        "Musik nur mit passender Lizenz, oder ganz ohne Musik",
        "Fachlich von einer Zahnärztin oder einem Zahnarzt der Praxis gelesen",
        "Leistungen, die gezeigt werden, bietet die Praxis tatsächlich an",
        "Beim Anbieter-Programm: Fremdwerbung geprüft oder abgeschaltet",
      ],
    },
    {
      heading: "Wie passt DentVideo dazu?",
      paragraphs: [
        "[DentVideo](landing:) erstellt jede Woche fünf kurze Aufklärungsvideos über Behandlungen, die Ihre Praxis anbietet, mit Ihrem Logo und Ihren Farben, gesprochen und mit Untertiteln im Bild, sodass sie auch ohne Ton verständlich sind. Jedes Skript wird per Software auf die deutschen Werberegeln und auf fachliche Richtigkeit geprüft, bevor Sie es sehen; nichts wird ohne Ihre Freigabe verwendet. Die Videos sind im Hochformat für Social Media gemacht; auf einem hochkant montierten Bildschirm laufen sie im Wartezimmer ohne Ränder.",
        "DentVideo ist kein Wartezimmer-TV-Anbieter: Es liefert keinen Bildschirm, keinen Player und kein festes Programm, und es enthält keine Fremdwerbung. Wer die Wege vergleichen möchte, findet sie in [fünf Wege zu Aufklärungsvideos für die Zahnarztpraxis](video:zahnarzt-aufklaerungsvideos-erstellen-wege). Sie können vorab [eine Live-Vorschau mit Ihrem Logo ansehen](start:).",
      ],
    },
  ],
  faq: [
    { q: "Muss ich für Radio im Wartezimmer GEMA zahlen?", a: "Nach dem BGH-Urteil vom 18. Juni 2015 (I ZR 14/14) ist Radio als Hintergrundmusik in Zahnarztpraxen im Allgemeinen keine vergütungspflichtige öffentliche Wiedergabe. Für Filme, Musik in Videos und Anbieter-Programme gilt das nicht automatisch." },
    { q: "Brauche ich für den Fernseher im Wartezimmer einen eigenen Rundfunkbeitrag?", a: "Der Rundfunkbeitrag für Unternehmen richtet sich nach der Zahl der Beschäftigten pro Betriebsstätte, nicht nach der Zahl der Geräte. Bis zu acht Beschäftigte zahlen laut Beitragsservice einen Drittelbeitrag." },
    { q: "Kann ich Wartezimmer-TV kostenlos selbst erstellen?", a: "Ja, mit vorhandenem Fernseher und eigenen Videos auf USB-Stick oder Mediaplayer. Es fällt kein Abo an, aber Zeit für Erstellung, Prüfung und Aktualisierung." },
    { q: "Darf ich im Wartezimmer Vorher-Nachher-Bilder zeigen?", a: "Patienten im Wartezimmer sind Laien, deshalb gilt § 11 HWG. Bei bestimmten Eingriffen sind Vorher-Nachher-Vergleiche verboten; zusätzlich braucht jedes Patientenbild eine schriftliche Einwilligung. Im Zweifel verzichten Sie darauf." },
    { q: "Ist dieser Ratgeber Rechtsberatung?", a: "Nein. Er fasst die genannten Gesetze und Urteile mit Stand 5. Dezember 2026 zusammen. Für Ihren Einzelfall fragen Sie Ihre Landeszahnärztekammer oder eine Fachanwältin für Medizinrecht." },
  ],
  sources: [BGH_2015, URHG_15, RUNDFUNK, HWG11, BZAEK, DSGVO],
};
