// „So spielt man Räuberwichteln" — Deutsch（2026-12-12）。結構說明見 src/guides.mjs；照 zh-TW 版的結構，用詞照 /gift/steal/de/ 遊戲頁與玩法頁。
// 截圖在 img/guides/gift-steal-how-to-play/de/，本機用 12 個機器人跑一整場拍的（圖說不寫人名、號碼，因為每場不同）。
export default {
  "min": 7,
  "og": [
    "So geht Räuberwichteln",
    "Sechs Aktionskarten, nichts ist sicher"
  ],
  "title": "So geht Räuberwichteln: sechs Aktionskarten und der Ablauf für die Spielleitung",
  "desc": "Geschenke werden sofort ausgepackt – und dann weitergegeben, getauscht oder Sekunden später geklaut. Raum, Aktionskarten, Klauen, Duelle und letzte Runde Schritt für Schritt.",
  "h1": "So geht Räuberwichteln: die sechs Aktionskarten und der komplette Ablauf",
  "seoTitle": "Räuberwichteln spielen: Regeln mit Aktionskarten und Anleitung für die Spielleitung | Woohop",
  "seoDesc": "Räuberwichteln mit Aktionskarten: wie Klauen, Weitergeben, Tauschen, Schild, Zwei zur Wahl und Verkuppeln funktionieren, was passiert, wenn mehrere gleichzeitig klauen, und wie du das Wichteln vom Raum bis zum Ergebnis leitest – mit Screenshots.",
  "lead": [
    "Beim normalen Wichteln ist nach dem Ziehen alles vorbei. Beim Räuberwichteln hat jeder zusätzlich eine **Aktionskarte**: Geschenke werden sofort ausgepackt, und du kannst sie weitergeben, mit der Person vor dir tauschen – oder zusehen, wie dir jemand dein Lieblingsgeschenk eine Sekunde später klaut.",
    "Auf Papier müsstest du Karten basteln, die Reihenfolge festhalten und klären, wer zuerst geklaut hat. Mit [Räuberwichteln](game:gift-steal) übernehmen die Handys das Austeilen, die Reihenfolge, die Countdowns und die Duelle – die Spielleitung drückt nur auf Weiter und kann selbst mitspielen. Hier ist der Ablauf vom Start bis zum Ergebnis."
  ],
  "blocks": [
    {
      "cta": "gift-steal"
    },
    {
      "h2": "Vorher: Was ihr braucht"
    },
    {
      "ul": [
        "**Personen**: 3–40, am lustigsten mit 8–20.",
        "**Dauer**: etwa 20–40 Minuten, je mehr Leute, desto länger.",
        "**Ein eingepacktes Geschenk pro Person**: vorher ein Budget ausmachen, damit die Geschenke ungefähr gleich viel wert sind.",
        "**Ein Handy pro Person**: läuft im Browser, ohne App und ohne Anmeldung.",
        "**Klebezettel und Stift**: auf jedes Geschenk kommt eine Nummer. Kein Stift? Ein Bändchen als Markierung oder ein Foto geht auch.",
        "**Laptop und Beamer (optional)**: Handys reichen für das ganze Spiel; ein großer Bildschirm bringt große Schrift, Animationen und Musik."
      ]
    },
    {
      "h2": "Raum öffnen und Geschenke nummerieren"
    },
    {
      "p": "Die Spielleitung öffnet [Räuberwichteln](game:gift-steal) und erstellt einen Raum, alle treten per QR-Code bei. **Am Handy geöffnet** ist das Handy die Fernbedienung der Spielleitung; **am Laptop oder Tablet geöffnet** wird das Gerät direkt zum Partybildschirm für den Beamer."
    },
    {
      "figs": [
        [
          "01-lobby",
          "Lobby auf dem Partybildschirm: links Raumcode und QR-Code, rechts alle, die schon dabei sind"
        ]
      ],
      "caption": "Alle scannen den QR-Code und erscheinen auf dem Partybildschirm."
    },
    {
      "p": "Sobald das Spiel startet, zeigt jedes Handy die Nummer des eigenen Geschenks. Schreib sie aufs Geschenk und leg es nach vorne – **wer welche Nummer hat, bleibt geheim**."
    },
    {
      "figs": [
        [
          "p01-tag",
          "Handy zeigt, welche Nummer dein Geschenk hat, mit einem Tipp, falls kein Stift da ist"
        ],
        [
          "p02-card",
          "Handy zeigt die gezogene Aktionskarte und was sie kann"
        ]
      ],
      "caption": "Links: Das Handy sagt dir die Nummer deines Geschenks. Rechts: Danach ziehst du eine Aktionskarte – nur du siehst sie."
    },
    {
      "h2": "Jeder zieht eine Aktionskarte"
    },
    {
      "p": "Alle ziehen am Handy eine Aktionskarte. **Nur du siehst deine**, gespielt ist gespielt, und umtauschen geht nicht. Die sechs Karten:"
    },
    {
      "ul": [
        "**Klauen**: innerhalb von 10 Sekunden, nachdem jemand ausgepackt hat. Hast du schon ein Geschenk, wird getauscht; wenn nicht, zieht die andere Person neu.",
        "**Weitergeben**: Gib dein gerade gezogenes Geschenk einer beliebigen Person. Hat sie schon eins, tauscht ihr; wenn nicht, ziehst du noch einmal.",
        "**Tauschen**: Tausche mit der Person, die direkt vor dir gezogen hat.",
        "**Schild**: Will jemand an dein Geschenk, fragt dein Handy, und du hast 10 Sekunden Zeit. Setzt du ihn ein, ist der Angriff abgewehrt und die andere Karte weg. Wenn nicht, ist das Geschenk weg, aber der Schild bleibt dir.",
        "**Zwei zur Wahl**: Wenn du dran bist, ziehst du zwei Geschenke auf einmal. Eins behältst du, das andere geht zurück.",
        "**Verkuppeln**: Such zwei andere aus – die beiden müssen ihre Geschenke tauschen."
      ]
    },
    {
      "p": "Die Mischung richtet sich nach der Personenzahl, es haben also nie alle dieselbe Karte. Bei 12 Personen: 4× Klauen, 2× Weitergeben, 2× Tauschen, 2× Schild, 1× Zwei zur Wahl und 1× Verkuppeln."
    },
    {
      "h2": "Reihum: ziehen, auspacken, Karte spielen"
    },
    {
      "p": "Zum Start kannst du das vorlesen: „**Jeder hat ein Geschenk und eine Aktionskarte. Wer aufgerufen wird, kommt nach vorne, zieht ein Geschenk und packt es gleich aus! Gefällt es nicht, spielt eure Karte. Seht ihr etwas Besseres, habt ihr 10 Sekunden zum Klauen. Sicher ist bis zum Schluss gar nichts. Seid ihr bereit?**“"
    },
    {
      "ul": [
        "**Ziehen**: Das Spiel legt die Reihenfolge fest und ruft nacheinander auf. Auf „Ziehen\" tippen und das Geschenk mit der Nummer nehmen – das eigene kommt nie.",
        "**Auspacken**: gleich vor allen. Kein Stress; wartet, bis alle es gesehen haben.",
        "**Wer gezogen hat, entscheidet zuerst**: ob eine Karte gespielt wird, um das Geschenk weiterzugeben oder zu tauschen.",
        "**Alle anderen haben 10 Sekunden zum Klauen**: Wer „Klauen\" hat und das Geschenk will, schlägt zu.",
        "**Mit leeren Händen? Nochmal ziehen**: Wer sein Geschenk verliert, zieht sofort neu – niemand geht leer aus."
      ]
    },
    {
      "figs": [
        [
          "02-open",
          "Partybildschirm: wer welche Nummer gezogen hat und wer sie mitgebracht hat, mit der Bitte, es auszupacken"
        ]
      ],
      "caption": "Jedes gezogene Geschenk verrät, wer es mitgebracht hat – dann wird vor allen ausgepackt."
    },
    {
      "figs": [
        [
          "03-card",
          "Eine große Aktionskarte erscheint auf dem Partybildschirm, mit wer sie gegen wen gespielt hat"
        ]
      ],
      "caption": "Spielt jemand eine Karte, erscheint sie groß auf dem Partybildschirm und auf jedem Handy."
    },
    {
      "figs": [
        [
          "p03-grab",
          "Großer Knopf „Klauen!\" mit Countdown auf dem Handy"
        ],
        [
          "p04-shield",
          "Das Handy der beklauten Person fragt: mit dem Schild abwehren oder hergeben"
        ]
      ],
      "caption": "Links: Wer „Klauen\" hat, bekommt während des Countdowns einen Knopf. Rechts: Hat die beklaute Person einen Schild, fragt ihr Handy, ob sie abwehrt."
    },
    {
      "figs": [
        [
          "04-shield",
          "Der Partybildschirm zeigt: Der Angriff wurde mit dem Schild abgewehrt"
        ]
      ],
      "caption": "Mit dem Schild abgewehrt – und die Karte des Klauenden ist verbraucht."
    },
    {
      "h2": "Mehrere klauen gleichzeitig: ein Minispiel entscheidet"
    },
    {
      "p": "Hat die beklaute Person einen Schild, wird sie zuerst gefragt; wehrt sie ab, sind alle Klauen-Karten verbraucht. Sonst bestimmt ein Glücksrad ein Minispiel, wer gewinnt, bekommt das Geschenk, und **die Karten aller Beteiligten sind weg**."
    },
    {
      "ul": [
        "**Stopp im richtigen Moment**: Alle tippen gleichzeitig auf Start, zählen im Kopf und tippen auf Stopp. Wer der Zielzeit am nächsten ist, gewinnt.",
        "**Höchste Karte**: Jeder wählt eine verdeckte Karte, dann werden alle gleichzeitig umgedreht. Die höchste Zahl gewinnt.",
        "**Knallbonbon-Roulette**: Eine von 6 Kammern knallt. Reihum ziehen; wer den Knall erwischt, ist raus, wer übrig bleibt, gewinnt. Nur bei Duellen mit 2–4 Personen."
      ]
    },
    {
      "figs": [
        [
          "05-duel",
          "Duell-Bildschirm: drei Personen wollen dasselbe Geschenk, daneben das Glücksrad mit den drei Minispielen"
        ],
        [
          "06-duel-win",
          "Ergebnis des Duells: Die Gewinnerkarte leuchtet auf, die Person bekommt das Geschenk"
        ]
      ],
      "caption": "Drei Leute haben gleichzeitig dasselbe Geschenk geklaut – das Glücksrad bestimmt das Minispiel."
    },
    {
      "h2": "Die letzte Runde, dann das Ergebnis"
    },
    {
      "p": "Wenn alle Geschenke gezogen sind, ist noch nicht Schluss: Wer noch eine Karte hat, bekommt der Reihe nach **eine letzte Chance, sie zu spielen**. Wer seine Karte aufgehoben hat, schlägt jetzt zu. Danach zeigt das Ergebnis, wer wessen Geschenk bekommen hat."
    },
    {
      "p": "Ist das letzte Geschenk dein eigenes, bekommst du ein Sonderrecht: Das Glücksrad bestimmt, mit wem du tauschst – so **nimmt niemand sein eigenes Geschenk mit nach Hause**."
    },
    {
      "figs": [
        [
          "07-results",
          "Die Ergebniswand: wer wessen Geschenk bekommen hat und welche Karte verbraucht wurde"
        ]
      ],
      "caption": "Die Ergebniswand zeigt, wer wessen Geschenk hat und wer welche Karte gespielt hat."
    },
    {
      "h2": "Tipps für die Spielleitung"
    },
    {
      "ul": [
        "**Mit Zurück und Weiter das Tempo bestimmen**: unten auf dem Handy der Spielleitung; am Laptop gehen auch die Pfeiltasten oder ein Presenter.",
        "**Alle sollen ihre Karte geheim halten**: vor allem den Schild – am besten erst zeigen, wenn jemand klauen will.",
        "**Jemand ist weg oder der Akku leer?** Auf Weiter drücken, dann zieht das Spiel für die Person.",
        "**Eine Karte passt nicht? Kein Problem**: Die Reihenfolge wird so gelegt, dass das selten passiert (mit „Tauschen\" ist man zum Beispiel nie zuerst dran). Passiert es doch, bleibt die Karte einfach liegen."
      ]
    },
    {
      "h2": "Häufige Fragen"
    },
    {
      "faq": [
        ["Ist das dasselbe wie Räuberwichteln?", "Im Kern ja: ein neues Geschenk auspacken oder eins klauen. Dazu kommen Aktionskarten, und statt Würfeln wie beim Würfelwichteln regeln die Handys Reihenfolge und Countdown."],
        [
          "Brauchen wir einen Beamer?",
          "Nein. Ihr könnt das ganze Spiel nur mit Handys spielen, auch die Spielleitung. Ein großer Bildschirm bringt große Schrift, Animationen und Musik dazu."
        ],
        [
          "Kann ich mein eigenes Geschenk bekommen?",
          "Nein. Es wird beim Ziehen ausgelassen, und auch Tauschen, Weitergeben oder Klauen bringen es dir nicht zurück."
        ],
        [
          "Darf ich eine schlechte Karte umtauschen?",
          "Nein, jeder hat genau eine. Aber auch eine gute Karte passt nicht immer, und der Schild rettet vielleicht dein Lieblingsgeschenk."
        ],
        [
          "Geht das auch online?",
          "Ja. Im Videocall teilt die Spielleitung den Raum-Bildschirm, alle treten am Handy bei. Wer ein Geschenk mitgebracht hat, packt es vor der Kamera aus und schickt es danach an die Person, die es bekommen hat."
        ],
        [
          "Was ist der Unterschied zum Schrottwichteln?",
          "Beim Schrottwichteln wird meist gewürfelt oder reihum geklaut. Hier hat jeder eine Aktionskarte und kann auch klauen oder abwehren, wenn andere dran sind."
        ]
      ]
    },
    {
      "guide": "gift-exchange-games"
    }
  ]
};
