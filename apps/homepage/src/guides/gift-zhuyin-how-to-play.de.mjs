// „So geht Geschenk-Initialen“ – Deutsch (2026-12-08). Aufbau: src/guides.mjs.
// Screenshots in img/guides/gift-zhuyin-how-to-play/de/, mit scratchpad zhuyin-shots-i18n.mjs erstellt (keine E-Mail eingegeben).
// Die Rätsel-Beispiele kommen aus der Umwandlung des Spiels selbst (/gift/zhuyin/api/zhuyin?lang=de) – nicht von Hand ändern.
export default {
  "min": 7,
  "og": ["So geht Geschenk-Initialen", "Vom Wunsch bis zur Bescherung"],
  "title": "So geht Geschenk-Initialen: vom Wunsch bis zum Aufdecken",
  "desc": "Event erstellen, Wunsch-Link teilen, Tipps und 24 Beispiel-Rätsel, losen, nach Anfangsbuchstaben einkaufen und am Fest aufdecken – mit Screenshots zu jedem Schritt.",
  "h1": "So geht Geschenk-Initialen: der komplette Ablauf für Gastgeber",
  "seoTitle": "Geschenk-Initialen: Regeln, Wunsch-Ideen und Ablauf fürs Wichteln (mit Bildern) | Woohop",
  "seoDesc": "Wichteln mit Anfangsbuchstaben: Alle wünschen sich etwas, sichtbar sind nur der erste Buchstabe und Lücken. Event erstellen, Wunsch-Link teilen, 24 Beispiel-Rätsel, losen, einkaufen und am Fest aufdecken – mit Handy- und Großbild-Screenshots.",
  "lead": [
    "Geschenk-Initialen ist Wichteln mit Rätselspaß: Alle wünschen sich **etwas, das sie wirklich gern hätten** – sichtbar ist aber nur **der erste Buchstabe jedes Wortes**, für jeden weiteren Buchstaben gibt es eine Lücke, wie beim Galgenmännchen. Wer sich Haaröl wünscht, gibt das Rätsel „H_____“ ab. Wer das Rätsel zieht, muss herausfinden, was gemeint ist, und ein passendes Geschenk kaufen. Am Fest wird eins nach dem anderen aufgedeckt – ein Volltreffer rührt, ein Fehlgriff ist noch lustiger.",
    "Auf Papier muss der Gastgeber alle Wünsche einsammeln, von Hand losen und jedem einzeln schreiben – und irgendwer zieht immer sich selbst. Mit [Geschenk-Initialen](game:gift-zhuyin) geben alle ihren Wunsch am Handy ein, das Rätsel entsteht automatisch, gelost wird mit einem Klick, und am Fest deckt ihr alles auf der Leinwand auf. Diese Anleitung zeigt Schritt für Schritt aus Sicht des Gastgebers, was wann zu tun ist – mit Screenshots vom Handy und vom großen Bildschirm."
  ],
  "blocks": [
    { "cta": "gift-zhuyin" },

    { "h2": "Zeitplan: mindestens eine Woche vorher starten" },
    { "p": "Anders als Spiele, die man vor Ort spielt, braucht Geschenk-Initialen **die Wünsche, bevor eingekauft wird** – es läuft also über mehrere Tage. Das Event bleibt 30 Tage gespeichert, am Fest deckt ihr über denselben Link auf. So klappt es gut:" },
    {
      "ul": [
        "**Zwei Wochen vor dem Fest**: Event erstellen und den Wunsch-Link in die Gruppe schicken – ein paar Tage Zeit zum Wünschen.",
        "**Etwa zehn Tage vorher**: Sind alle Wünsche da, wird gelost und der „Rätsel ansehen“-Link in die Gruppe geschickt. Danach mindestens eine Woche Zeit zum Einkaufen lassen.",
        "**Am Fest**: Gastgeber-Link am Laptop öffnen, an den Beamer anschließen und eins nach dem anderen aufdecken. Pro Geschenk etwa 2–3 Minuten, bei 13 Leuten also rund eine halbe Stunde."
      ]
    },

    { "h2": "Event erstellen: Gruppengröße und Budget" },
    { "p": "Öffne [Geschenk-Initialen](game:gift-zhuyin), stell ein, wie viele ungefähr mitmachen, das Budget und ob alle einen Tipp geben müssen, und tippe auf „Event erstellen“. Nach einer kurzen Erklärung kommst du mit „Weiter: alle einladen“ zum Wunsch-Link und QR-Code." },
    {
      "figs": [["p01-create", "Event erstellen: 13 Personen, Budget 20–30 €, alle müssen einen kleinen Tipp geben"], ["p02-invite", "Alle einladen: QR-Code des Wunsch-Links mit Kopieren- und Teilen-Button"]],
      "caption": "Links: Gruppengröße und Budget. Rechts: Wunsch-Link in die Gruppe schicken oder QR-Code scannen lassen."
    },
    {
      "ul": [
        "**Gruppengröße**: nur zur Übersicht, wer schon mitgemacht hat. Es können trotzdem mehr dazukommen, bis zu 40.",
        "**Budget**: steht auf der Wunsch-Seite und beim gezogenen Rätsel, damit alle im Rahmen bleiben.",
        "**Alle müssen einen kleinen Tipp geben**: Ist das an, schreibt jeder einen Tipp für die Person, die ihn zieht (z. B. „Im Winter ganz trockene Hände“) – so gehen weniger Geschenke daneben. Für mehr Rätselspaß ausschalten.",
        "**Selbst mitmachen?** Tippe im Einladungsbildschirm auf „Ich wünsch mir auch was“ und wünsch dir etwas wie alle anderen."
      ]
    },

    { "h2": "Alle wünschen sich etwas: das Rätsel entsteht von selbst" },
    { "p": "Alle öffnen den Wunsch-Link, wählen Avatar und Spitznamen und tippen ein, **was sie sich wünschen**. Daraus entsteht automatisch das Rätsel: Jedes Wort behält den ersten Buchstaben, der Rest wird zu Lücken. Noch einen Tipp dazu, abschicken – vorher gibt es eine kurze Kontrolle, danach kann man die Seite schließen." },
    {
      "figs": [["p03-fill", "Wunsch eingeben: Spitzname Lena, Wunsch Haaröl, Rätsel H_____ und ein Tipp"], ["p04-done", "Nach dem Abschicken: Wunsch angekommen, nach dem Losen kommt der Rätsel-Link"]],
      "caption": "Links: Aus „Haaröl“ wird „H_____“. Rechts: abgeschickt – jetzt nur noch aufs Losen warten."
    },
    {
      "ul": [
        "**Den Wunsch sieht nur man selbst**: Er bleibt bis zum Fest geheim. Wer einen zieht, sieht nur das Rätsel und den Tipp.",
        "**E-Mail ist freiwillig**: Mit E-Mail kommt das Rätsel nach dem Losen per Mail. Ohne geht es auch – der Gastgeber schickt einen „Rätsel ansehen“-Link in die Gruppe; den **auf demselben Handy öffnen, mit dem man sich etwas gewünscht hat**.",
        "**Keine App, keine Anmeldung**: Alles läuft im Browser des Handys."
      ]
    },

    { "h2": "Tipps fürs Rätsel + 24 Beispiele" },
    { "p": "Ein gutes Rätsel macht das Aufdecken viel lustiger. Ein paar Tipps:" },
    {
      "ul": [
        "**Nicht zu kurz, nicht zu lang**: Bei drei Buchstaben ist es zu schnell erraten, bei einem Riesenwort tappt man im Dunkeln.",
        "**Etwas im Budget wünschen**: Ist es zu teuer, muss die andere Person etwas anderes kaufen.",
        "**Der Tipp verrät, wofür – nicht, was**: „Im Winter ganz trockene Hände“ ist viel lustiger als „eine Creme“.",
        "**Rätsel mit mehreren Lösungen sind die besten**: „S____“ kann ein Schal sein – oder eine Seife. Darüber wird beim Aufdecken am meisten gelacht."
      ]
    },
    { "p": "Keine Idee? Alles hier gibt es für etwa 20–30 €, und die Rätsel hat Geschenk-Initialen selbst erzeugt:" },
    {
      "ul": [
        "**Thermobecher**: T___________　**Kaffeetasse**: K__________　**Kaffeebohnen**: K___________　**Schokolade**: S_________",
        "**Handwärmer**: H_________　**Schal**: S____　**Kuschelsocken**: K____________　**Kuscheldecke**: K___________",
        "**Handcreme**: H________　**Haaröl**: H_____　**Lippenbalsam**: L___________　**Gesichtsmaske**: G____________",
        "**Duftkerze**: D________　**Badekugeln**: B_________　**Hausschuhe**: H_________　**Zimmerpflanze**: Z____________",
        "**Lautsprecher**: L___________　**Kopfhörer**: K________　**Handyhalter**: H__________　**Powerbank**: P________",
        "**Notizbuch**: N________　**Teeset**: T_____　**Puzzle**: P_____　**Brettspiel**: B_________"
      ]
    },

    { "h2": "Losen: ein Klick, wenn alle dabei sind" },
    { "p": "Auf der Gastgeber-Seite erscheint live, wer schon mitgemacht hat; ab 3 Personen kann gelost werden. Sind alle dabei, tippe auf „Losen“: Alle werden im Kreis verlost, **niemand zieht den eigenen Wunsch**, und kein Wunsch wird doppelt gezogen." },
    {
      "figs": [["p05-collect", "Gastgeber-Seite, Liste „Schon dabei“: alle 13 haben sich etwas gewünscht"], ["p06-drawn", "Nach dem Losen: Rätsel-Link, Gastgeber-Link und der Button Am Fest aufdecken"]],
      "caption": "Links: auf einen Blick, wer dabei ist. Rechts: nach dem Losen den Rätsel-Link teilen und den Gastgeber-Link sichern."
    },
    {
      "ul": [
        "**Vor dem Losen noch mal in der Gruppe erinnern**: Nach dem Losen kann niemand mehr dazukommen.",
        "**„Rätsel ansehen“-Link in die Gruppe schicken**: Wer keine E-Mail angegeben hat, öffnet ihn auf dem Handy, mit dem er sich etwas gewünscht hat, und sieht sein Rätsel.",
        "**Gastgeber-Link gut aufheben**: Damit deckst du am Fest auf, also nicht weitergeben. Schick ihn dir per E-Mail, dann findest du ihn sicher wieder.",
        "**Zu früh gelost?** Bevor das Aufdecken startet, kannst du mit „Losen rückgängig machen und weiter Wünsche sammeln“ Nachzügler dazuholen und neu losen."
      ]
    },

    { "h2": "Nach Anfangsbuchstaben einkaufen" },
    { "p": "Wer ein Rätsel zieht, sieht die Buchstaben und Lücken, den Tipp und das Budget. Jetzt wird gerätselt: Was wünscht sich diese Person wohl?" },
    {
      "figs": [["p07-target", "Gezogenes Rätsel: K__________, Tipp „Fürs Büro“, Budget 20–30 €"]],
      "caption": "„K__________“ mit dem Tipp „Fürs Büro“ – bestimmt eine Kaffeetasse, oder?"
    },
    {
      "ul": [
        "**Erraten, was sich die Person wirklich wünscht**: Dem Tipp folgen – ein Treffer sorgt für echte Freude.",
        "**Oder etwas anderes, das passt**: Bei „S____“ ist der Schal gemeint, aber eine Seife passt genauso – Anfangsbuchstabe und Buchstabenzahl stimmen. Das Gesicht beim Auspacken ist unbezahlbar.",
        "**Screenshot machen**: Rätsel und Tipp speichern, dann vergisst man sie im Laden nicht.",
        "**Einpacken, ohne Namen**: Wer was geschenkt hat, kommt erst am Fest heraus."
      ]
    },

    { "h2": "Am Fest: auf dem großen Bildschirm aufdecken" },
    { "p": "Öffne den Gastgeber-Link am Laptop, schließ ihn an den Beamer an und klicke auf „Am Fest aufdecken“. Die erste Seite erklärt die Regeln mit einem kurzen Text zum Vorlesen – danach geht es los." },
    {
      "figs": [["01-rules", "Regelseite am Fest: Text zum Vorlesen und drei Schritte"]],
      "caption": "Die Regelseite – den Text einfach vorlesen."
    },
    { "p": "Jedes Geschenk hat zwei Schritte: Auf dem Bildschirm stehen **zuerst nur das Rätsel und der Tipp**, und die schenkende Person wird aufgerufen. Sie holt ihr Geschenk heraus und erzählt, warum sie es gekauft hat, während alle raten. Ein Klick weiter wird **die Lösung aufgedeckt** – und wer wem etwas geschenkt hat." },
    {
      "figs": [["02-question", "Aufdecken, Schritt 1: nur Rätsel und Tipp, die schenkende Person wird aufgerufen"], ["03-answer", "Aufdecken, Schritt 2: die Lösung und wer wem etwas geschenkt hat"]],
      "caption": "Oben: zuerst das Rätsel, das Geschenk wird herausgeholt. Unten: die Lösung und wer wem."
    },
    {
      "ul": [
        "**Der Reihe nach**: Wer gerade beschenkt wurde, ist als Nächstes mit Schenken dran – du musst nicht ständig Namen aufrufen.",
        "**Erst erklären lassen**: „Warum hast du für ‚K__________‘ das hier gekauft?“ ist der lustigste Moment des Abends. Danach die Lösung zeigen.",
        "**Weiter mit dem Button unten rechts oder den Pfeiltasten bzw. der Leertaste**; dazu läuft Weihnachtsmusik, die du oben rechts ausschalten kannst."
      ]
    },
    { "p": "Nach dem letzten Geschenk erscheint „Das haben alle verschenkt“ – wer wem was geschenkt hat, alles auf einen Blick. Perfekt fürs Gruppenfoto. Wer eine E-Mail angegeben hat, bekommt das Ergebnis auch zugeschickt." },
    {
      "figs": [["04-results", "Ergebnis: Das haben alle verschenkt, 13 Geschenke und wer wem"]],
      "caption": "Das Ergebnis: alle 13 Geschenke auf einen Blick."
    },

    { "h2": "Häufige Fragen" },
    {
      "faq": [
        ["Kann ich meinen eigenen Wunsch ziehen?", "Nein. Bei der Auslosung werden alle in einen Kreis gesetzt, und jede Person bekommt den Wunsch von jemand anderem – niemand zieht den eigenen, und kein Wunsch wird doppelt vergeben."],
        ["Wie viele können bei Geschenk-Initialen mitmachen?", "3 bis 40. Bei großen Gruppen dauert das Aufdecken länger – etwa 2–3 Minuten pro Geschenk."],
        ["Müssen alle eine E-Mail angeben?", "Nein. Nach dem Losen schickt der Gastgeber einen „Rätsel ansehen“-Link in die Gruppe; auf demselben Handy öffnen, mit dem man sich etwas gewünscht hat. Mit E-Mail kommt das Rätsel direkt ins Postfach und nach dem Fest auch das Ergebnis."],
        ["Wie lange bleibt das Event gespeichert?", "30 Tage ab dem Erstellen. Am Fest einfach den Gastgeber-Link öffnen und aufdecken – nichts muss neu eingerichtet werden."],
        ["Weiß die Person mit dem Wunsch, wer sie gezogen hat?", "Nein. Wer zieht, sieht nur Rätsel und Tipp, und wer sich etwas gewünscht hat, erfährt erst am Fest, wer gezogen hat."],
        ["Was, wenn mein Geschenk nicht ganz zu den Buchstaben passt?", "Kein Problem – das sind oft die lustigsten Momente. Bei Geschenk-Initialen geht es ums gemeinsame Raten und Lachen, nicht um eine Prüfung."]
      ]
    },
    { "guide": "gift-exchange-games" }
  ]
};
