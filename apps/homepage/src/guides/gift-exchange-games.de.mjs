// „Wichtel-Spiele“ – deutsche Fassung. Angepasst statt übersetzt: Wichteln, Klauwichteln, Würfel; das Zhuyin-Spiel wird zu Anfangsbuchstaben; Budget in Euro.
export default {
  "min": 9,
  "title": "Wichteln mal anders: 10 Spielideen im Vergleich",
  "desc": "Wichtel-Auktion, Geschenk-Initialen, Klauwichteln, Würfel, Links-Rechts-Geschichte … mit Personenzahl, Dauer, Stimmung und Ablauf.",
  "h1": "Wichteln mal anders: 10 Wichtelspiele im Vergleich, vom Losen bis zur Online-Auktion",
  "seoTitle": "Wichtelspiele: 10 Ideen im Vergleich (Weihnachtsfeier & Firma) | Woohop",
  "seoDesc": "Wichteln mal anders: Wichtel-Auktion, Geschenk-Initialen, Räuberwichteln mit Aktionskarten, Klauwichteln, Würfel-Schnappen, Links-Rechts-Geschichte, Blind-Wichteln, klassisches Wichteln, Adjektiv-Wichteln und Losen – mit Personenzahl, Dauer, Stimmung und Ablauf.",
  "lead": [
    "Weihnachtsfeier, Firmenfeier, Jahresabschluss im Verein – gewichtelt wird fast immer, und jedes Jahr nur Lose ziehen wird schnell langweilig. Hier sind 10 Wichtelspiele: von der **Auktion, die auch online funktioniert**, über das gerade beliebte **Geschenk-Initialen** bis zum Klauwichteln, bei dem Geschenke die Besitzer wechseln. Zu jedem Spiel stehen Personenzahl, Dauer, Stimmung und der Ablauf Schritt für Schritt.",
    "Die Stimmung bewerten wir mit 1 bis 5 Sternen: ★ heißt ruhig und schnell, ★★★★★ heißt, der ganze Raum schreit. Erst in der Tabelle eins aussuchen, dann unten nachlesen, wie es geht."
  ],
  "blocks": [
    { "h2": "Auf einen Blick: Welches Spiel passt zu euch" },
    {
      "table": {
        "head": ["Spiel", "Personen", "Dauer", "Stimmung", "Ihr braucht"],
        "rows": [
          ["gift-auction", "4–40", "ca. 30 Min. bei 16", "★★★★★", "Browser, ein Handy pro Person"],
          ["Geschenk-Initialen", "3–40", "2–3 Min. pro Geschenk", "★★★★☆", "Aufgaben vor dem Einkauf"],
          ["gift-steal", "3–40", "20–40 Min.", "★★★★★", "Ein Handy pro Person"],
          ["Klauwichteln (White Elephant)", "6–30", "20–40 Min.", "★★★★★", "Lose"],
          ["Würfel-Schnappen", "6–20", "15–30 Min.", "★★★★★", "Zwei Würfel"],
          ["Links-Rechts-Wichtelgeschichte", "6–30", "10–15 Min.", "★★★★☆", "Eine Geschichte"],
          ["Blind-Wichteln", "4–15", "15–30 Min.", "★★★★☆", "Augenbinde"],
          ["Klassisches Wichteln", "4–20", "10–20 Min.", "★★★☆☆", "Vorher Namen ziehen"],
          ["Adjektiv-Wichteln", "4–20", "10–20 Min.", "★★★☆☆", "Vorher Zettel schreiben"],
          ["Lose ziehen", "Beliebig", "Unter 10 Min.", "★☆☆☆☆", "Nummernzettel"]
        ]
      }
    },
    { "p": "Soll jedes Geschenk vorgestellt werden und alle mitbieten können? Dann die **Wichtel-Auktion**, direkt im Browser. Sollen alle etwas bekommen, das sie sich wirklich wünschen? Dann **Geschenk-Initialen**. Für richtig Trubel Klauwichteln oder Würfel-Schnappen, und wenn es schnell gehen muss, einfach Lose ziehen. Anfangsbuchstaben-, klassisches und Adjektiv-Wichteln starten **ein paar Tage bis zwei Wochen vorher** – also früh planen." },
    { "h2": "Auch online spielbar: die Wichtel-Auktion" },
    { "p": "Die Wichtel-Auktion ist Woohops **Wichtelspiel im Browser**: keine App, keine Anmeldung. Die Spielleitung öffnet einen Raum, alle scannen den QR-Code mit dem Handy, fertig. Im selben Raum kommt das Bild der Spielleitung auf Fernseher oder Beamer; **auch im Videocall klappt es** – Bildschirm teilen, alle treten mit dem Raumcode bei. So geht Online-Wichteln ohne Zettelchaos." },
    { "p": "Sie löst zwei typische Probleme beim Wichteln: Niemand sieht, was die anderen mitgebracht haben – hier wird jedes Geschenk vorgestellt. Und das Wunschgeschenk landet bei jemand anderem – hier bietest du einfach mit." },
    {
      "game": "gift-auction",
      "need": "4–40 Personen・ca. 30 Min. bei 16・Stimmung ★★★★★・Laptop oder Tablet + ein Handy pro Person",
      "p": ["Alle bekommen **gleich viel Spielgeld** (standardmäßig 1.000 Taler, kein echtes Geld), die Geschenke werden einzeln versteigert. Geboten wird am Handy, und auf dem Bildschirm steht **nur der aktuelle Preis, nie wer geboten hat** – oft merkt man erst ganz am Ende, gegen wen man gesteigert hat."],
      "steps": [
        "**Raum öffnen**: Die Spielleitung öffnet die [Wichtel-Auktion](game:gift-auction) am Laptop oder Tablet und erstellt einen Raum. Raumcode und QR-Code erscheinen.",
        "**Alle treten bei**: QR-Code scannen (oder Code eingeben), Spitznamen und Avatar wählen. Will die Spielleitung mitwichteln, tritt sie mit dem eigenen Handy bei.",
        "**Abstimmen, wie vorgestellt wird**: „Auf die Bühne“ – wer das Geschenk mitgebracht hat, stellt es vor; oder „Geheimtipp“ – alle schreiben vorher am Handy einen Hinweis, der anonym gezeigt wird. Danach wird über die Aufgabe abgestimmt, etwa drei Stichworte oder ein Sprichwort.",
        "**Nummern aufkleben**: Jedes Handy zeigt die Nummer des eigenen Geschenks; die kommt aufs Geschenk (wer welche Nummer hat, sieht niemand).",
        "**Einzeln versteigern**: Pro Geschenk zwei Minuten Vorstellung, dann wird in Schritten von +50 oder +100 geboten. 15 Sekunden kein neues Gebot – verkauft. Wer schon ein Geschenk hat, bietet nicht mehr mit.",
        "**Gleichstand? Duell**: Bei gleichem Höchstgebot entscheidet ein Mini-Spiel per Glücksrad.",
        "**Nur noch das eigene Geschenk übrig?** Ein Sonder-Glücksrad tauscht mit jemandem, der schon ein Geschenk hat – niemand geht mit dem eigenen nach Hause.",
        "**Ergebnis**: Der Bildschirm zeigt, wer welches Geschenk bekommen hat, dann wird gemeinsam ausgepackt."
      ],
      "tip": "Taler gut einteilen – wer früh zu viel ausgibt, schaut am Ende nur zu. Nach dem ersten Geschenk kurz daran erinnern, wie viel noch übrig ist. Der Modus „Engel & Teufel“ (jeder bringt ein gutes und ein schlechtes Geschenk) kommt bald."
    },
    { "h2": "Gerade beliebt: Geschenk-Initialen und Räuberwichteln" },
    { "p": "Beide Spiele gibt es bei Woohop online: Geschenk-Initialen beginnt schon vor dem Einkauf und endet mit der Auflösung auf der Leinwand. Beim Räuberwichteln bringen alle einfach ein verpacktes Geschenk mit – Aktionskarten und Ziehung laufen am Handy." },
    {
      "game": "gift-zhuyin",
      "need": "3–40 Personen・am Fest 2–3 Min. pro Geschenk・Stimmung ★★★★☆・Ein bis zwei Wochen vorher starten",
      "p": ["Alle wünschen sich etwas, das sie wirklich gern hätten – sichtbar ist aber nur **der erste Buchstabe jedes Wortes**, für jeden weiteren Buchstaben eine Lücke, wie beim Galgenmännchen: Aus Haaröl wird „H_____“. Wer das Rätsel zieht, muss erraten, was gemeint ist, und etwas Passendes besorgen. Weil es ein echter Wunsch ist, sind die Geschenke meist nützlich – und Fehlgriffe sind herrlich."],
      "steps": [
        "**Wünsche vor dem Einkauf**: Die Spielleitung erstellt ein Event und schickt den Wunsch-Link in die Gruppe. Alle tippen ihren Wunsch ein, das Rätsel entsteht automatisch, etwa Thermobecher „T___________“ oder Duftkerze „D________“.",
        "**Mit einem Klick losen, dann einkaufen**: Die Spielleitung tippt auf „Losen“, alle bekommen ein fremdes Rätsel (nie das eigene). Alles mit gleichem Anfangsbuchstaben und gleicher Buchstabenzahl zählt – „S____“ kann ein Schal oder eine Seife sein.",
        "**Einpacken und mitbringen**: Nicht verraten, wessen Rätsel man gezogen hat.",
        "**Auf der Leinwand aufdecken**: Zuerst steht nur das Rätsel da, die schenkende Person holt ihr Geschenk heraus, alle raten; dann kommt die Lösung und wer wem etwas geschenkt hat."
      ],
      "tip": "Die Wünsche müssen vor dem Einkauf da sein, also mindestens eine Woche vorher anfangen. Tipps, 24 Beispiel-Rätsel und Screenshots zu jedem Schritt: [So geht Geschenk-Initialen](guide:gift-zhuyin-how-to-play)."
    },
    {
      "game": "gift-steal",
      "need": "3–40 Personen・20–40 Min.・Stimmung ★★★★★・Ein Handy pro Person (großer Bildschirm ist ein Plus)",
      "p": ["Räuberwichteln mit **Aktionskarten**: Reihum wird ein Geschenk gezogen, aber alle haben eine geheime Karte. Damit gibst du dein Geschenk weiter, tauschst mit der Person vor dir oder klaust ein gerade ausgepacktes Geschenk. Glück plus ein bisschen Taktik – sicher ist nichts bis zum Schluss."],
      "steps": [
        "**Raum öffnen**: Die Spielleitung öffnet [Räuberwichteln](game:gift-steal), alle scannen den QR-Code. Handys reichen; am Laptop oder Tablet geöffnet wird das Gerät zum Hauptbildschirm.",
        "**Geschenke nummerieren**: Dein Handy zeigt die Nummer deines Geschenks. Draufschreiben, nach vorne legen und nicht verraten, welches deins ist.",
        "**Aktionskarte ziehen**: Eine pro Person, nur du siehst sie. Es gibt sechs: Klauen, Weitergeben, Tauschen, Schild, Zwei zur Wahl und Verkuppeln.",
        "**Nach vorne kommen und ziehen**: Wer aufgerufen wird, zieht ein Geschenk und packt es sofort aus, nie das eigene. Danach darf eine Karte gespielt werden.",
        "**10 Sekunden zum Klauen**: Gefällt dir eins? Zugreifen! Wollen es mehrere, entscheidet ein kurzes Minispiel. Ein Schild kann den Diebstahl abwehren.",
        "**Letzte Karten**: Sind alle Geschenke gezogen, hat jede ungenutzte Karte noch eine Chance. Dann seht ihr, wer was bekommen hat."
      ],
      "tip": "Mit Zettel und Stift klappt es auch: Nummern und Karten vorbereiten, ein bis zwei pro Person reichen. Jedes Geschenk höchstens zweimal klauen lassen, sonst endet es nie. Alle Karten, der Ablauf für die Spielleitung und Screenshots zu jedem Schritt: [So geht Räuberwichteln](guide:gift-steal-how-to-play)."
    },
    { "h2": "Direkt am Tag: die lautesten Spiele" },
    { "p": "Hier reicht es, wenn alle mit Geschenk auftauchen. Die Spielleitung bringt nur ein paar Kleinigkeiten mit." },
    {
      "method": "Klauwichteln (White Elephant)",
      "need": "6–30 Personen・20–40 Min.・Stimmung ★★★★★・Nummernzettel",
      "p": ["Der Klassiker, bei dem **bereits ausgepackte Geschenke geklaut werden dürfen**. Alle sehen alle Geschenke, und die beliebten wandern ständig hin und her."],
      "steps": [
        "Alle Geschenke in die Mitte, Reihenfolge per Los.",
        "Nummer 1 sucht sich ein Geschenk aus und packt es aus.",
        "Wer danach dran ist: **ein neues auspacken** oder **ein ausgepacktes klauen**.",
        "Wer beklaut wurde, packt ein neues aus oder klaut woanders (nicht sofort zurück).",
        "Nach dem dritten Klau ist ein Geschenk „gesperrt“. Sind alle ausgepackt, ist Schluss."
      ],
      "tip": "Klauen kann unter Fremden unangenehm sein – vorher klarmachen, dass es zum Spiel gehört. Nummer 1 darf am Ende noch einmal klauen, als Ausgleich für den Start ohne Auswahl."
    },
    {
      "method": "Würfel-Schnappen",
      "need": "6–20 Personen・15–30 Min.・Stimmung ★★★★★・Zwei Würfel",
      "p": ["Alle sitzen im Kreis und schnappen nach dem Geschenk in der Mitte – **wer es hat, ist raus**. Je weniger übrig sind, desto größer die Spannung."],
      "steps": [
        "Im Kreis sitzen, ein Geschenk in die Mitte.",
        "Die Spielleitung würfelt mit zwei Würfeln. Ergibt die Summe **6 oder 12**, greifen alle sofort zu.",
        "Wer es erwischt, behält es und scheidet aus; das nächste Geschenk kommt in die Mitte.",
        "Wer als Letztes übrig ist, nimmt das letzte Geschenk."
      ],
      "tip": "Es wird wild: Tisch abräumen, Zerbrechliches bis zum Schluss beiseitelegen. Wer bei der falschen Zahl zugreift, setzt eine Runde aus."
    },
    {
      "method": "Links-Rechts-Wichtelgeschichte",
      "need": "6–30 Personen・10–15 Min.・Stimmung ★★★★☆・Eine Geschichte",
      "p": ["Bei „links“ nach links weitergeben, bei „rechts“ nach rechts – was du am Ende der Geschichte in der Hand hältst, gehört dir."],
      "steps": [
        "Im Kreis sitzen, alle halten ihr mitgebrachtes Geschenk.",
        "Die Spielleitung liest eine Geschichte vor. Bei jedem „links“ gehen die Geschenke nach links, bei „rechts“ nach rechts.",
        "Am Ende behält jede Person, was sie gerade hält. Das eigene erwischt? Mit dem Nachbarn tauschen."
      ],
      "tip": "Selbst geschriebene Geschichten mit Leuten aus der Runde sind am lustigsten: „**Lena** lief links um die Ecke, gerade rechtzeitig …“. Zwischen links und rechts kurz Pause machen – dann wird’s hektisch."
    },
    {
      "method": "Blind-Wichteln",
      "need": "4–15 Personen・15–30 Min.・Stimmung ★★★★☆・Augenbinde",
      "p": ["Mit verbundenen Augen ein Geschenk suchen, während alle Anweisungen rufen (oder absichtlich falsche). Dauert pro Person etwas, passt also für bis zu 15 Leute."],
      "steps": [
        "Geschenke in der Mitte verteilen, Reihenfolge auslosen.",
        "Wer dran ist, bekommt die Augenbinde und dreht sich dreimal im Kreis.",
        "Die anderen rufen „etwas weiter links!“ oder „zwei Schritte vor!“ – was du zuerst berührst, gehört dir."
      ],
      "tip": "Extra-Regel: Wer das angesteuerte Geschenk mitgebracht hat, muss still sein. Alle raten, wer plötzlich so ruhig ist."
    },
    { "h2": "Schon vorher starten: mit mehr Herz" },
    { "p": "Diese beiden beginnen ein bis zwei Wochen vor der Feier. Alle wissen beim Einkauf, für wen oder wofür sie suchen – die Geschenke werden meist persönlicher." },
    {
      "method": "Klassisches Wichteln (Secret Santa)",
      "need": "4–20 Personen・10–20 Min. am Tag・Stimmung ★★★☆☆・1–2 Wochen vorher Namen ziehen",
      "p": ["Alle ziehen heimlich eine Person, die sie beschenken. Am Tag wird erst geraten, wer der eigene Wichtel war, dann aufgelöst. Ideal für Freundeskreis, Klasse oder Team."],
      "steps": [
        "Ein bis zwei Wochen vorher zieht jede Person einen Namen (nicht den eigenen) und behält ihn für sich.",
        "Ein passendes Geschenk besorgen und mit dem Namen beschriften.",
        "Am Tag rät jede Person, wer ihr Wichtel ist, dann wird aufgelöst."
      ],
      "tip": "Einen Online-Losgenerator nutzen oder Zettel vorbereiten – und prüfen, dass niemand sich selbst gezogen hat."
    },
    {
      "method": "Adjektiv-Wichteln",
      "need": "4–20 Personen・10–20 Min. am Tag・Stimmung ★★★☆☆・Vorher Zettel schreiben",
      "p": ["Alle ziehen drei Adjektive und suchen **ein Geschenk, das zu allen dreien passt**. Schon das Suchen macht Spaß."],
      "steps": [
        "Alle schreiben anonym ein paar Adjektive auf, etwa „flauschig“, „leuchtet“ oder „kitschig“.",
        "Jede Person zieht drei und sucht ein Geschenk, das zu allen passt.",
        "Am Tag die Adjektive vorlesen und raten lassen, welches Geschenk dazugehört, dann per Los oder Spiel verteilen."
      ]
    },
    { "h2": "Am schnellsten: Lose ziehen" },
    {
      "method": "Lose ziehen",
      "need": "Beliebig viele・Unter 10 Min.・Stimmung ★☆☆☆☆・Nummernzettel",
      "p": ["Am schnellsten und ohne Vorbereitung – gut, wenn das Wichteln nur ein kleiner Programmpunkt ist. Nachteil: kaum Interaktion, sobald man sein Geschenk hat, ist es vorbei."],
      "steps": [
        "Geschenke nummerieren, alle ziehen eine Nummer und nehmen das passende Geschenk.",
        "Oder umgekehrt: Namen aus dem Hut ziehen und das Geschenk dieser Person nehmen."
      ],
      "tip": "Etwas mehr Spaß: Vor dem Auspacken raten lassen, von wem das Geschenk ist – oder gleich das Räuberwichteln mit Aktionskarten von oben spielen."
    },
    { "h2": "Vorher klären" },
    {
      "ul": [
        "**Budget festlegen**: 10–20 € sind unter Freunden üblich. Gleich in die Einladung schreiben, damit niemand viel zu teuer oder zu billig kauft.",
        "**Geschenke einpacken**: Bei jedem Spiel bleibt so die Überraschung. Auch bei der Auktion – geboten wird nur nach der Vorstellung.",
        "**Jemand hat kein Geschenk?** Ein, zwei kleine Reservegeschenke bereithalten oder diese Person nimmt am Ende, was übrig ist.",
        "**Mehr Zeit einplanen**: Klauwichteln, Würfel-Schnappen und die Auktion dauern gern länger, besonders in großen Runden. Mehr Partyspiele findest du unter [Spiele finden](page:games)."
      ]
    },
    { "h2": "Häufige Fragen" },
    {
      "faq": [
        ["Kann man online wichteln?", "Ja. Die Wichtel-Auktion läuft im Browser, ohne App. Im Videocall teilt die Spielleitung den Bildschirm, alle treten mit dem Raumcode am Handy bei. Nach der Auktion werden die Geschenke an die Gewinner verschickt."],
        ["Wie wichtelt man mit mehr als 30 Personen?", "Lose ziehen ist am schnellsten. Lebhafter und mit Blick auf jedes Geschenk geht es mit der Wichtel-Auktion – alle bieten am Handy, bis zu 40 Personen. Klauwichteln zieht sich in großen Runden; lieber in zwei, drei Gruppen aufteilen."],
        ["Wie verhindert man, dass jemand sein eigenes Geschenk bekommt?", "Beim Losen die eigene Nummer herausnehmen oder Namen ziehen. Bei der Links-Rechts-Geschichte einfach mit dem Nachbarn tauschen. Bei der Wichtel-Auktion kann man nicht auf das eigene Geschenk bieten; bleibt es übrig, tauscht ein Glücksrad automatisch."],
        ["Wie entsteht bei Geschenk-Initialen das Rätsel?", "Einfach den Wunsch eintippen – Geschenk-Initialen behält von jedem Wort den ersten Buchstaben und macht aus dem Rest Lücken: Handcreme „H________“, Schal „S____“. Ein bis drei Wörter sind ideal; ein einzelner Buchstabe ist zu schwer, ein ganzer Satz zu leicht."],
        ["Wie viel sollte ein Wichtelgeschenk kosten?", "Unter Freunden sind 10–20 € üblich, bei Firmenfeiern oft 15–25 €. Wichtig ist, es vorher klar zu sagen, damit die Geschenke ungefähr gleich viel wert sind."]
      ]
    },
    { "p": "Mehr Partyspiele? Unter [Spiele finden](page:games) nach Personenzahl, Dauer und Handy filtern – alles kostenlos." }
  ]
};
