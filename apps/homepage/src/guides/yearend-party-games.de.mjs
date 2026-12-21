// „Spiele für die Weihnachtsfeier“ – deutsche Fassung (2026-12-14, aus zh-TW neu geschrieben, keine Wort-für-Wort-Übersetzung). Aufbau: src/guides.mjs.
// Spielnamen und Buttons wie auf den deutschen Spielseiten (Bingo-Chaos, Buzzer-Spiel, Pantomime-Stille-Post, Zahlenraten). Du-Form wie auf der ganzen Seite.
export default {
  "min": 5,
  "title": "Spiele für die Weihnachtsfeier: je eins für Verlosung, Bühne und Tische",
  "desc": "Preis-Bingo, Buzzer-Quiz, Pantomime-Stille-Post und Zahlenraten: die 4 Spiele, die sich auf der Firmenfeier am leichtesten leiten lassen – mit Gruppengröße, Dauer und Tipps.",
  "h1": "Spiele für die Weihnachtsfeier: 4 einfache für Verlosung, Bühne und Tische",
  "seoTitle": "Spiele für die Weihnachtsfeier: 4 einfache Ideen für Verlosung, Bühne & Tische | Woohop",
  "seoDesc": "Was spielen auf der Weihnachtsfeier im Büro? 4 einfache Ideen: Bingo-Chaos für die Verlosung, ein Buzzer-Quiz auf der Bühne, Pantomime-Stille-Post als Team-Duell und Zahlenraten an den Tischen. Mit Gruppengröße, Dauer, Vorbereitung und Tipps. Keine App, nur QR-Code scannen.",
  "lead": [
    "Das typische Bild auf der Firmenfeier: Vorne gibt sich jemand richtig Mühe, und an den Tischen wird gegessen, geredet und aufs Handy geschaut. Meistens liegt es nicht daran, dass keiner spielen will – das Spiel passt einfach nicht zum Raum. In einem Saal mit hundert Leuten sieht man ein kleines Spiel von hinten gar nicht.",
    "Deshalb hier keine lange Liste, sondern nur **die 4 Spiele, die sich am leichtesten leiten lassen**: je eins für die Verlosung, die Bühne, ein Team-Duell und die Tische. Alles kostenlose Woohop-Webspiele: keine App, keine Anmeldung."
  ],
  "blocks": [
    { "h2": "Auf einen Blick" },
    {
      "table": {
        "head": ["Spiel", "Personen", "Dauer", "Passt zu", "Du brauchst"],
        "rows": [
          ["yearend-bingo", "2–40", "20–30 Min.", "Verlosung", "Laptop am Beamer + ein Handy pro Person"],
          ["buzzer", "2–50", "ca. 1 Min. pro Frage", "Bühne", "Ein Handy pro Person, Moderationsbild am Beamer"],
          ["charades-relay", "3–10 pro Team", "3–15 Min. pro Team", "Team-Duell", "Ein Handy für die Moderation"],
          ["password", "3–20", "2–5 Min. pro Runde", "Tische", "Ein Handy pro Tisch"]
        ]
      }
    },
    {
      "p": "Wenn du nur eins nimmst, dann **Bingo-Chaos**: Preise werden sowieso verteilt – mach die Verlosung einfach zu einem Spiel für den ganzen Saal, ganz ohne extra Programmpunkt."
    },

    { "h2": "Verlosung: Bingo-Chaos" },
    {
      "p": "Bei einer normalen Tombola zieht jemand Lose, die Gewinner gehen nach vorne, und alle anderen warten. Bingo-Chaos macht daraus Bingo: Jede Person hat ihre eigene Karte auf dem Handy, und wer zuerst eine Reihe hat, bekommt den größeren Preis. Ab der ersten Kugel ist der ganze Saal dabei."
    },
    {
      "game": "yearend-bingo",
      "need": "2–40 Personen · 20–30 Min. · Laptop am Beamer für die Moderation + ein Handy pro Person",
      "p": [
        "Der Laptop der Moderation ist der große Bildschirm: Er zieht die Kugeln und zeigt, wem nur noch ein Feld fehlt. Jedes Handy ist eine 5×5-Bingokarte, und gezogene Zahlen stempelst du selbst. Neben den Zahlenkugeln gibt es **Spezialkugeln** (die Glückskugel schenkt allen ein Feld, die Bombenkugel sprengt eins weg, die Tauschkugel lässt zwei Leute ihre ganzen Karten tauschen …) und **alle 5 Kugeln ein Minispiel**. Wer gewinnt, stempelt ein beliebiges Feld – auch wer hinten liegt, kann noch aufholen."
      ],
      "steps": [
        "**Raum öffnen und Preise eintragen**: Öffne [Bingo-Chaos](game:yearend-bingo) auf dem Laptop, trag die Preise vom größten zum kleinsten ein und wähle, wie viele Reihen ein Bingo sind (1–3, Standard 2). Ohne Spezialkugeln: „Klassisch“.",
        "**Alle scannen sich rein**: Laptop an den Beamer, alle scannen den QR-Code auf dem großen Bildschirm, geben einen Spitznamen ein und bekommen ihre Karte.",
        "**Ziehen und stempeln**: Die Moderation zieht mit dem Button unten rechts (oder der Leertaste). Alle tippen die gezogene Zahl auf ihrer Karte an. Wem nur noch ein Feld fehlt, dessen Name leuchtet auf dem großen Bildschirm.",
        "**„Bingo!“ drücken**: Je früher, desto größer der Preis. Haben mehrere mit derselben Kugel Bingo und ändert das, wer welchen Preis bekommt, entscheidet ein Minispiel sofort.",
        "**Preisverleihung**: Wenn alle Preise vergeben sind, werden sie vom kleinsten an aufgedeckt, der Hauptpreis zuletzt."
      ],
      "tip": "Zur Orientierung bei 30 Leuten und 6 Preisen: mit Spezialkugeln bei 1 / 2 / 3 Reihen etwa 16 / 24 / 29 Minuten, Klassisch etwa 12 / 15 / 17 Minuten. Kommt die Wunschkugel, hol die Chefin oder den Chef auf die Bühne, um die nächste Zahl auf dem großen Bildschirm anzutippen – das gibt immer den größten Jubel."
    },

    { "h2": "Bühne: Buzzer-Spiel" },
    {
      "game": "buzzer",
      "need": "2–50 Personen · ca. 1 Min. pro Frage · ein Handy pro Person, Moderationsbild am Beamer",
      "p": [
        "Die Moderation stellt die Frage, und jedes Handy wird zum Buzzer. Wer gedrückt hat, wird sofort nach Reihenfolge angezeigt – der ganze Saal sieht, wer am schnellsten war. Ideal für ein **Firmen-Quiz**: die großen Momente des Jahres, der Lieblingsspruch der Chefin, welches Team am meisten Kaffee bestellt."
      ],
      "steps": [
        "Öffne das [Buzzer-Spiel](game:buzzer), wirf das Moderationsbild an den Beamer und lass alle den QR-Code scannen.",
        "Frage vorlesen und „Buzzer freigeben“ drücken. Nach 3 Sekunden Countdown leuchten die Buttons auf; wer zu früh drückt, zählt nicht.",
        "Wer am schnellsten war, antwortet zuerst; ist es falsch, kommt der oder die Zweite dran. Fragen kannst du vorher eintippen und mit „Frage zeigen“ auf alle Handys schicken."
      ],
      "tip": "Bei vielen Leuten schickt jede Abteilung 3–5 Leute an den Buzzer, der Rest hilft vom Platz aus mit – das lässt sich viel leichter leiten als alle auf einmal. Die letzte Frage zählt doppelt."
    },

    { "h2": "Team-Duell: Pantomime-Stille-Post" },
    {
      "game": "charades-relay",
      "need": "3–10 pro Team, bei vielen Leuten mehrere Teams · 3–15 Min. pro Team (Standard 5) · ein Handy für die Moderation",
      "p": [
        "Jedes Team stellt sich in einer Reihe auf, alle mit dem Rücken nach vorn. Die erste Person sieht den Begriff, dreht sich um und spielt ihn der nächsten vor – und so weiter, bis die letzte Person rät. Jede Person hat nur ein paar Sekunden, dann klingelt das Handy und es geht weiter. Am Ende ist meist etwas völlig anderes daraus geworden – das Publikum liebt es."
      ],
      "steps": [
        "Öffne [Pantomime-Stille-Post](game:charades-relay) und stell Teamgröße, Minuten pro Team und Sekunden pro Person ein.",
        "Jede Abteilung schickt ein Team auf die Bühne, alle stehen mit dem Rücken nach vorn. Die Moderation zeigt der ersten Person den Begriff und drückt „Weitergeben!“.",
        "Nur Pantomime: nicht reden, keine Geräusche. Das Team mit den meisten Treffern in seiner Zeit gewinnt."
      ],
      "tip": "Frag nach der Auflösung von hinten nach vorn: „Was dachtest du, was es ist?“ – der lustigste Moment des Abends, und genau dann lohnt sich das Mikro."
    },

    { "h2": "An den Tischen: Zahlenraten" },
    {
      "p": "Zwischen den Gängen kann die Moderation „zehn Minuten Tischspiele“ ansagen und den Link auf den großen Bildschirm werfen; an jedem Tisch öffnet ihn eine Person auf dem Handy."
    },
    {
      "game": "password",
      "need": "3–20 Personen · 2–5 Min. pro Runde · ein Handy geht reihum",
      "p": [
        "Das Handy versteckt eine Zahl, und alle raten reihum. Jeder falsche Tipp macht den Bereich kleiner, und wer die geheime Zahl trifft, explodiert. Die Regel passt in einen Satz – perfekt für einen Tisch mit zehn Leuten."
      ],
      "tip": "Mit 5 Sekunden Bedenkzeit pro Person wird es richtig schnell. Wer explodiert, schenkt dem ganzen Tisch nach."
    },

    { "h2": "Ein paar Tipps vor der Feier" },
    {
      "ul": [
        "**Beamer und Verbindung testen**: Schließ den Laptop am Vortag vor Ort einmal an und prüf WLAN oder Handyempfang.",
        "**Jedes Spiel unter 30 Minuten**: Auf der Weihnachtsfeier ist viel los – verteil die Spiele zwischen Reden und Essen.",
        "**Gibt es auch Wichteln?** Probier [Räuberwichteln](game:gift-steal) – die Anleitung steht in [Räuberwichteln: so geht’s](guide:gift-steal-how-to-play). Weitere Ideen findest du in [Spiele finden](page:games), gefiltert nach Gruppengröße."
      ]
    },

    { "h2": "Häufige Fragen" },
    {
      "faq": [
        [
          "Können mehr als 40 Leute Bingo-Chaos spielen?",
          "Ein Raum fasst bis zu 40 Personen (die Moderation nicht mitgezählt). Bei mehr Leuten bekommt jeder Tisch eine Karte und der ganze Tisch passt gemeinsam auf, oder ihr spielt zwei Runden mit je einem Raum. Wenn ihr mit 40+ Leuten in einem Spiel sein wollt, schreib an woohop@vibeweb100.com, wie viele ihr seid und wo ihr feiert."
        ],
        [
          "Braucht man eine App?",
          "Nein. Alles sind Webspiele: Die Moderation öffnet den Link und legt los. Bei Spielen, an denen alle teilnehmen, scannt man einfach den QR-Code auf dem großen Bildschirm – ohne Anmeldung."
        ],
        [
          "Geht das auch ohne Beamer?",
          "Pantomime-Stille-Post und Zahlenraten brauchen nur ein Handy. Für Bingo-Chaos und das Buzzer-Spiel braucht ihr einen großen Bildschirm, den alle sehen – Beamer oder großer Fernseher."
        ],
        [
          "Passt das auch zum Neujahrsempfang?",
          "Ja. Neujahrstreffen sind meist kleiner und lockerer, und alle 4 Spiele passen genauso gut."
        ]
      ]
    }
  ]
};
