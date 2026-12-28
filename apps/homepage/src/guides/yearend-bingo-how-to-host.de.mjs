// „Bingo auf der Weihnachtsfeier moderieren“ – deutsche Fassung (2026-12-20, aus zh-TW neu geschrieben, keine Wort-für-Wort-Übersetzung). Aufbau: src/guides.mjs.
// Spielname und Buttons wie auf der deutschen Spielseite (Bingo-Chaos, Wunschkugel, Klassisch, Link kopieren). Zeiten aus timeHint in apps/yearend/app/app.js.
export default {
  "min": 7,
  "og": ["Bingo auf der Weihnachtsfeier", "Preise, Ablauf und Moderation"],
  "title": "Bingo auf der Weihnachtsfeier: Preise, Ablauf und Moderationstexte",
  "desc": "Wie viele Preise, wie viele Reihen, wann anfangen und was sagen? So machst du aus der Verlosung auf der Firmenfeier ein Bingo für alle.",
  "h1": "Bingo auf der Weihnachtsfeier: Preise, Ablauf und fertige Moderationstexte",
  "seoTitle": "Bingo auf der Weihnachtsfeier: Preise, Ablauf & Moderation | Woohop",
  "seoDesc": "Bingo mit Preisen auf der Firmenfeier leiten: wie viele Preise sinnvoll sind, wie lange 1, 2 oder 3 Reihen dauern, wann du am besten anfängst, was du auf der Bühne sagst und was du vorher testest. Plus: Nachzügler, leerer Akku und mehr als 40 Gäste.",
  "lead": [
    "Bei der Tombola wird es auf vielen Firmenfeiern zäh: Vorne wird ein Name nach dem anderen gezogen, und alle anderen klatschen. Mit Bingo schauen alle ab der ersten Kugel auf ihre eigene Karte. Und solange noch Preise übrig sind, ist für jeden etwas drin.",
    "Diese Anleitung ist für alle, die am Ende das Mikrofon in der Hand haben. Am Beispiel von [Bingo-Chaos](game:yearend-bingo) von Woohop zeigen wir, wie du die Preise planst, wann du anfängst, was du zwischendurch sagen kannst und was hilft, wenn etwas schiefgeht."
  ],
  "blocks": [
    { "cta": "yearend-bingo" },

    { "h2": "Das Spiel in 30 Sekunden" },
    { "p": "Du öffnest am Laptop einen Raum und schließt den Beamer an. Alle scannen den QR-Code, und jedes Handy wird zu einer 5×5-Bingokarte. Erscheint eine Zahl auf dem großen Bildschirm, tippt man sie auf der eigenen Karte an. Wer genug Reihen voll hat, hat Bingo. **Je früher das Bingo, desto größer der Preis.**" },
    { "p": "Alle 5 Kugeln gibt es ein Minispiel, und wer gewinnt, stempelt ein Feld nach Wahl. Dazwischen fallen überraschend Spezialkugeln: Mal bekommen alle ein Feld geschenkt, mal wird denen eins weggesprengt, die kurz vor dem Bingo stehen. Auswendig lernen musst du nichts, der große Bildschirm erklärt alles selbst." },
    { "figs": [["p01-card", "Bingokarte auf dem Handy: Die gerade gezogene Zahl leuchtet, darunter steht, dass man sie antippen soll"], ["p02-mini", "Minispiel auf dem Handy: im Kopf bis 10 zählen und stoppen"]], "caption": "Links: Deine Zahl ist dran, also antippen. Rechts: eines der Minispiele, die alle 5 Kugeln kommen." },

    { "h2": "Vor der Feier: die Preise planen" },
    { "p": "Beim Öffnen des Raums trägst du die Preise der Größe nach ein, **den Hauptpreis ganz oben**. Jede Stufe kann mehrere Preise haben, bis zu 8 Stufen sind möglich. Das erste Bingo gewinnt den Hauptpreis, danach geht es der Reihe nach weiter. Jede Person gewinnt höchstens einmal." },
    {
      "ul": [
        "**Die Zahl der Preise bestimmt die Dauer**: Schluss ist erst, wenn alle vergeben sind. Für das erste Mal sind 6 bis 10 Preise ideal.",
        "**Ein großer Preis, mehrere kleine**: zum Beispiel 1 Hauptpreis, 2 zweite und 3 dritte Preise. Mit vielen kleinen Preisen bleiben alle dran, auch wenn der große schon weg ist.",
        "**Kleinigkeiten für alle extra verteilen**: Stehen sie mit auf der Liste, endet das Spiel erst, wenn fast der ganze Saal Bingo hat.",
        "**Den Preis beim Namen nennen**: Die Bezeichnung steht groß auf dem Bildschirm. Schreib hin, was es ist, das lockt mehr als „3. Preis“. Platz ist für 16 Zeichen."
      ]
    },
    { "figs": [["02-prizes", "Der große Bildschirm zeigt die Preise: ein Hauptpreis, zwei zweite und drei dritte Preise"]], "caption": "Zum Start werden die Preise gezeigt. Das ist dein Moment, sie vorzustellen." },

    { "h2": "Wie viele Reihen? Schau auf die Uhr" },
    { "p": "Zwei Dinge legst du beim Öffnen noch fest: wie viele Reihen für ein Bingo nötig sind und ob ihr mit Spezialkugeln und Minispielen spielt. Bei 30 Leuten und 6 Preisen dauert es ungefähr so lange:" },
    {
      "ul": [
        "**1 Reihe**: mit Spezialkugeln etwa 16 Minuten, klassisch etwa 12. Gut, wenn die Zeit knapp ist oder ihr zwei Runden spielen wollt.",
        "**2 Reihen**: mit Spezialkugeln etwa 24 Minuten, klassisch etwa 15. **Nimm das beim ersten Mal.**",
        "**3 Reihen**: mit Spezialkugeln etwa 29 Minuten, klassisch etwa 17. Wenn Bingo der Höhepunkt des Abends sein soll."
      ]
    },
    { "p": "„Mit Spezialkugeln“ bringt auch die Minispiele mit und deutlich mehr Stimmung. Nimm es, wenn ihr Zeit habt. „Klassisch“ besteht nur aus Zahlen und passt zu einer ruhigeren Runde oder einem vollen Programm. Änderst du die Preise, rechnet die Einstellungsseite die Dauer neu aus. Diesen Wert kannst du direkt in den Ablaufplan übernehmen." },

    { "h2": "Der beste Zeitpunkt" },
    {
      "ul": [
        "**Raum schon beim Einlass öffnen**: QR-Code auf den großen Bildschirm, dann scannen alle beim Hinsetzen. Der Raum schließt erst nach 3 Stunden ohne Aktivität.",
        "**Nach dem Hauptgang, vor dem Dessert**: Alle sind satt, und noch ist niemand auf dem Heimweg.",
        "**Nicht, während serviert wird**: Wenn Teller herumgehen, macht beim Minispiel keiner mit.",
        "**Die Rede der Geschäftsführung vorher**, und gib ihr gleich Bescheid: Kommt die Wunschkugel, brauchst du jemanden auf der Bühne."
      ]
    },
    { "figs": [["01-lobby", "Die Lobby auf dem großen Bildschirm: links Raumcode und QR-Code, rechts die 15 Personen, die schon dabei sind"]], "caption": "Zeig dieses Bild schon beim Einlass. So siehst du sofort, wer dabei ist." },

    { "h2": "Der 10-Minuten-Check vor dem Start" },
    {
      "ul": [
        "**Bild**: Beamer oder Fernseher anschließen und zum hintersten Tisch gehen. Nur wenn du die Zahlen von dort lesen kannst, passt es.",
        "**Ton**: Laptop an die Anlage anschließen. Die Musik schaltest du oben rechts ein und aus.",
        "**Internet**: Laptop und Handys brauchen eine Verbindung, aber nicht dasselbe WLAN. Ist der Empfang schlecht, probier den Laptop vorher über den Hotspot deines Handys aus.",
        "**Personenzahl**: Voreingestellt sind 30. Beim Öffnen kannst du auf 40 erhöhen.",
        "**Hilfe im Saal**: Bitte jemanden, denen zu helfen, bei denen der QR-Code nicht klappt. Dann kannst du dich aufs Moderieren konzentrieren."
      ]
    },

    { "h2": "Moderationstexte zum Ablesen" },
    { "h3": "Begrüßung" },
    { "p": "„**Dieses Jahr ziehen wir keine Lose, dieses Jahr spielen wir Bingo! Handys raus und den QR-Code auf dem großen Bildschirm scannen. Jeder bekommt eine eigene Karte, und je früher ihr Bingo habt, desto größer der Preis!**“" },
    { "h3": "Vor der ersten Kugel" },
    { "p": "„**Kommt eure Zahl, müsst ihr sie selbst antippen. Wer es vergisst, hat Pech gehabt! Bei zwei Reihen drückt ihr auf Bingo. Und alle fünf Kugeln gibt es ein Minispiel: Wer gewinnt, sucht sich ein Feld aus.**“ Pass die Zahl der Reihen an deine Einstellung an." },
    { "h3": "Wenn jemandem nur noch ein Feld fehlt" },
    { "p": "Fehlt jemandem nur noch ein Feld, füllt der Name ein paar Sekunden lang den ganzen großen Bildschirm. „**Paul und Sophie fehlt nur noch ein Feld! Wer sitzt daneben? Welche Zahl brauchen die beiden?**“ Namen vorlesen ist der einfachste Weg, Stimmung in den Saal zu bringen." },
    { "figs": [["03-board", "„Fast Bingo!“ füllt den großen Bildschirm, dazu die Namen und Avatare von Paul und Sophie"]], "caption": "Sobald die Namen erscheinen, lies sie vor." },
    { "h3": "Wenn die Wunschkugel kommt" },
    { "p": "„**Die Wunschkugel! Diese Zahl bestimmt nicht die Maschine, sondern unsere Chefin. Komm nach vorn! Und ihr ruft jetzt alle laut eure Zahl!**“ Lass den Saal ein paar Sekunden rufen, bevor getippt wird. Das ist meistens der lauteste Moment des Abends." },
    { "figs": [["05-boss", "Die Wunschkugel auf dem großen Bildschirm, darunter alle Zahlen, die noch zur Wahl stehen"]], "caption": "Das Spiel wartet, bis die Person auf der Bühne am Laptop eine Zahl antippt. Soll niemand nach vorn? Der Knopf unten rechts zieht eine zufällige Zahl." },
    { "h3": "Beim Bingo" },
    { "p": "„**Das erste Bingo des Abends! Und was gibt es dafür? Das verrate ich noch nicht. Alle anderen: weiterspielen, es sind noch Preise da!**“" },
    { "figs": [["06-bingo", "„Bingo!“ füllt den großen Bildschirm, dazu der Name"]], "caption": "Der große Bildschirm feiert jedes Bingo. Welcher Preis es ist, bleibt bis zum Schluss geheim." },
    { "h3": "Preisverleihung" },
    { "p": "Sind alle Preise vergeben, schließt sich der Vorhang und die Preisverleihung beginnt. Die Gewinne werden von allein nacheinander aufgedeckt, vom kleinsten bis zum Hauptpreis. Du musst nichts drücken. Steht der Hauptpreis fest, hol alle zusammen für Preise und Foto nach vorn. „**Und jetzt der Hauptpreis. Er geht dieses Jahr an …**“ Den Satz hebst du dir auf, bis nur noch der Hauptpreis fehlt." },
    { "figs": [["07-result", "Das Siegertreppchen: in der Mitte der Hauptpreis, daneben die zweiten Preise, darunter in einer Reihe die dritten"]], "caption": "Am Ende bleibt das Treppchen stehen, ein guter Hintergrund fürs Gruppenfoto." },

    { "h2": "Tipps für einen reibungslosen Ablauf" },
    {
      "ul": [
        "**Das Spiel läuft von allein weiter**: Nach dem Start folgen Regeln, Preise, Karten und Kugeln automatisch, zwischen zwei Kugeln liegen 5 Sekunden. Bei einem Bingo wird der Gewinner ein paar Sekunden gezeigt, dann geht es weiter. Brauchst du mehr Zeit, drück unten rechts auf „Pause“; soll es schneller gehen, drück die Leertaste oder den Knopf daneben.",
        "**Minispiele musst du nicht erklären**: Vor jedem zeigt eine kurze Animation auf dem großen Bildschirm, wie es geht. Du feuerst einfach alle an.",
        "**Kein Streit bei Gleichstand**: Haben mehrere mit derselben Kugel Bingo und geht es darum, wer welchen Preis bekommt, entscheidet sofort ein Minispiel."
      ]
    },

    { "h2": "Häufige Fragen" },
    {
      "faq": [
        ["Was, wenn wir mehr als 40 sind?", "Ein Raum fasst bis zu 40 Personen, die Moderation nicht mitgezählt. Bei größeren Feiern bekommt jeder Tisch eine Karte, alle am Tisch passen gemeinsam auf und teilen sich den Gewinn. Wollt ihr mit mehr als 40 Leuten in einem Spiel sein, schreib an woohop@vibeweb100.com, wie viele ihr seid und wo ihr feiert."],
        ["Können Nachzügler noch einsteigen?", "Ja, aber nach dem Start wird der QR-Code nicht mehr angezeigt. Drück deshalb vorher in der Lobby auf „Link kopieren“ und schick den Link in den Firmenchat. Wer ihn öffnet, bekommt eine Karte und kann auch schon gezogene Zahlen noch abstempeln."],
        ["Was, wenn ein Akku leer ist oder jemand die Seite schließt?", "Auf demselben Handy und im selben Browser einfach wieder öffnen: Karte und Stempel sind noch da. Auf einem anderen Handy muss man neu beitreten und bekommt eine neue Karte."],
        ["Geht es auch ohne Beamer?", "Ihr braucht einen Bildschirm, den alle sehen. Ein großer Fernseher reicht auch. In kleiner Runde genügt sogar der Laptop in der Tischmitte."],
        ["Funktioniert das auch mit Bingokarten aus Papier?", "Ja, die Tipps zu Preisen, Zeitpunkt und Moderation gelten genauso. Ihr müsst nur die Karten drucken, bei jedem Bingo die Zahlen von Hand prüfen und euch eigene Minispiele überlegen."],
        ["Kostet das etwas? Brauchen wir eine App?", "Nein. Bingo-Chaos ist ein kostenloses Webspiel, ohne Download und ohne Anmeldung, weder für dich noch für die Gäste."]
      ]
    },
    { "guide": "yearend-party-games" }
  ]
};
