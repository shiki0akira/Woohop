// « Jeux pour la soirée d’entreprise » – version française (2026-12-14, réécrite depuis zh-TW, pas une traduction mot à mot). Structure : src/guides.mjs.
// Noms des jeux et boutons comme sur les pages françaises (Bingo en folie, Jeu de buzzer, Téléphone mimé, Plus ou moins). Vouvoiement comme sur le reste du site.
export default {
  "min": 5,
  "title": "Jeux pour la soirée d’entreprise : un pour la tombola, la scène et les tables",
  "desc": "Bingo à lots, quiz au buzzer, téléphone mimé et Plus ou moins : les 4 jeux les plus faciles à animer en soirée d’entreprise, avec nombre de joueurs, durée et conseils.",
  "h1": "Jeux pour la soirée d’entreprise : 4 jeux faciles pour la tombola, la scène et les tables",
  "seoTitle": "Jeux pour soirée d’entreprise de fin d’année : 4 idées faciles (tombola, scène, tables) | Woohop",
  "seoDesc": "Quoi faire à la soirée d’entreprise de fin d’année ? 4 idées faciles : Bingo en folie pour la tombola, un quiz au buzzer sur scène, le Téléphone mimé en duel d’équipes et Plus ou moins aux tables. Nombre de joueurs, durée, préparation et conseils d’animation. Sans appli, il suffit de scanner un QR code.",
  "lead": [
    "La scène classique de la soirée d’entreprise : sur scène, quelqu’un se démène pour mettre l’ambiance, et à chaque table on mange, on discute et on regarde son téléphone. Ce n’est presque jamais que les gens ne veulent pas jouer : le jeu n’est simplement pas adapté à la salle. Dans une salle de cent personnes, un petit jeu est invisible depuis le fond.",
    "Alors pas de longue liste ici, seulement **les 4 jeux les plus faciles à animer** : un pour la tombola, un pour la scène, un duel d’équipes et un pour les tables. Ce sont des jeux web Woohop gratuits : sans appli, sans inscription."
  ],
  "blocks": [
    { "h2": "En un coup d’œil" },
    {
      "table": {
        "head": ["Jeu", "Joueurs", "Durée", "Moment idéal", "Il vous faut"],
        "rows": [
          ["yearend-bingo", "2 à 40", "20 à 30 min", "Tombola", "Un ordinateur au vidéoprojecteur + un téléphone chacun"],
          ["buzzer", "2 à 50", "Environ 1 min par question", "Scène", "Un téléphone chacun, écran d’animation projeté"],
          ["charades-relay", "3 à 10 par équipe", "3 à 15 min par équipe", "Duel d’équipes", "Un téléphone pour l’animateur"],
          ["password", "3 à 20", "2 à 5 min la partie", "Tables", "Un téléphone par table"]
        ]
      }
    },
    {
      "p": "S’il ne fallait en garder qu’un : **Bingo en folie**. Les lots seront distribués de toute façon, autant transformer la tombola en jeu pour toute la salle, sans ajouter de créneau au programme."
    },

    { "h2": "Tombola : Bingo en folie" },
    {
      "p": "Dans une tombola classique, l’animateur tire des noms, les gagnants montent sur scène et les autres attendent. Bingo en folie en fait un bingo : chacun a son propre carton sur son téléphone, et plus vite vous faites une ligne, plus gros est le lot. Dès la première boule, toute la salle joue."
    },
    {
      "game": "yearend-bingo",
      "need": "2 à 40 joueurs · 20 à 30 min · un ordinateur au vidéoprojecteur pour l’animateur + un téléphone chacun",
      "p": [
        "L’ordinateur de l’animateur sert de grand écran : il tire les boules et montre à qui il ne manque plus qu’une case. Chaque téléphone est un carton de 5×5, et chacun coche ses numéros lui-même. En plus des boules à numéro, il y a des **boules spéciales** (la boule chance offre une case à tout le monde, la boule bombe en fait sauter une, la boule échange fait échanger leur carton à deux joueurs…) et **un mini-jeu toutes les 5 boules**. Les gagnants cochent la case de leur choix : ceux qui sont à la traîne peuvent encore revenir."
      ],
      "steps": [
        "**Créez la salle et les lots** : sur l’ordinateur, ouvrez [Bingo en folie](game:yearend-bingo), entrez les lots du plus gros au plus petit et choisissez combien de lignes font un bingo (1 à 3, 2 par défaut). Sans boules spéciales : « Classique ».",
        "**Tout le monde scanne** : branchez l’ordinateur au vidéoprojecteur. Les joueurs scannent le QR code du grand écran, choisissent un pseudo et reçoivent leur carton.",
        "**Tirez et cochez** : l’animateur tire avec le bouton en bas à droite (ou la barre d’espace). Chacun touche le numéro sur son carton. Quand il ne manque qu’une case à quelqu’un, son nom s’allume sur le grand écran.",
        "**Appuyez sur « Bingo ! »** : plus c’est tôt, plus le lot est gros. Si plusieurs joueurs font bingo sur la même boule et que cela change qui gagne quel lot, un mini-jeu les départage tout de suite.",
        "**Remise des lots** : une fois tous les lots attribués, on les dévoile du plus petit au plus gros, le premier lot en dernier."
      ],
      "tip": "Pour vous repérer, avec 30 personnes et 6 lots : avec boules spéciales, environ 16 / 24 / 29 minutes pour 1 / 2 / 3 lignes ; en mode Classique, environ 12 / 15 / 17 minutes. Quand sort la boule invité, faites monter la direction sur scène pour toucher le numéro suivant sur le grand écran : c’est toujours le moment le plus bruyant."
    },

    { "h2": "Sur scène : Jeu de buzzer" },
    {
      "game": "buzzer",
      "need": "2 à 50 joueurs · environ 1 min par question · un téléphone chacun, écran d’animation projeté",
      "p": [
        "L’animateur pose la question et chaque téléphone devient un buzzer. Les appuis sont classés en direct : toute la salle voit qui a été le plus rapide. Idéal pour un **quiz maison** : les grands moments de l’année, l’expression préférée du patron, l’équipe qui commande le plus de cafés."
      ],
      "steps": [
        "Ouvrez le [Jeu de buzzer](game:buzzer), projetez l’écran d’animation et faites scanner le QR code.",
        "Lisez la question et appuyez sur « Ouvrir le buzzer ». Les boutons s’allument après un compte à rebours de 3 secondes ; appuyer avant ne compte pas.",
        "Le plus rapide répond en premier ; s’il se trompe, la main passe au deuxième. Vous pouvez taper les questions à l’avance et appuyer sur « Afficher la question » pour les envoyer sur tous les téléphones."
      ],
      "tip": "Avec beaucoup de monde, chaque service envoie 3 à 5 joueurs au buzzer et les autres aident depuis leur place : bien plus simple à animer que toute la salle à la fois. La dernière question compte double."
    },

    { "h2": "Duel d’équipes : Téléphone mimé" },
    {
      "game": "charades-relay",
      "need": "3 à 10 par équipe, plusieurs équipes si vous êtes nombreux · 3 à 15 min par équipe (5 par défaut) · un téléphone pour l’animateur",
      "p": [
        "Chaque équipe se met en file, dos à l’avant. La première personne voit le mot, se retourne et le mime à la suivante, et ainsi de suite jusqu’à la dernière, qui doit deviner. Chacun n’a que quelques secondes avant que le téléphone sonne. À la fin, c’est souvent devenu tout autre chose : le public adore."
      ],
      "steps": [
        "Ouvrez le [Téléphone mimé](game:charades-relay) et réglez la taille des équipes, les minutes par équipe et les secondes par personne.",
        "Chaque service envoie une équipe sur scène, en file, dos à l’avant. L’animateur montre le mot à la première personne et appuie sur « On fait passer ! ».",
        "Seulement des gestes : ni paroles ni sons. L’équipe qui trouve le plus de mots dans son temps gagne."
      ],
      "tip": "Après chaque réponse, remontez la file en demandant « Tu croyais que c’était quoi ? » : c’est le moment le plus drôle de la soirée, et le bon moment pour faire passer le micro."
    },

    { "h2": "Aux tables : Plus ou moins" },
    {
      "p": "Entre deux plats, l’animateur peut annoncer « dix minutes de jeux à table » et projeter le lien sur le grand écran ; à chaque table, une personne l’ouvre sur son téléphone."
    },
    {
      "game": "password",
      "need": "3 à 20 joueurs · 2 à 5 min la partie · un téléphone qui tourne",
      "p": [
        "Le téléphone cache un nombre et chacun propose le sien à tour de rôle. À chaque erreur, la fourchette se resserre, et celui qui tombe sur le nombre secret explose. La règle tient en une phrase : parfait pour une table de dix."
      ],
      "tip": "Avec 5 secondes de réflexion par personne, le rythme s’accélère tout de suite. Celui qui explose sert à boire à toute la table."
    },

    { "h2": "Quelques conseils avant la soirée" },
    {
      "ul": [
        "**Testez le vidéoprojecteur et la connexion** : branchez l’ordinateur sur place la veille et vérifiez le Wi-Fi ou le réseau mobile.",
        "**Moins de 30 minutes par jeu** : le programme est chargé, alternez avec les discours et les plats.",
        "**Il y a aussi un échange de cadeaux ?** Essayez [Le Cadeau volé](game:gift-steal), expliqué dans [Comment jouer au Cadeau volé](guide:gift-steal-how-to-play). D’autres idées dans [Trouver un jeu](page:games), à filtrer par nombre de joueurs."
      ]
    },

    { "h2": "Questions fréquentes" },
    {
      "faq": [
        [
          "Peut-on jouer à Bingo en folie à plus de 40 ?",
          "Une salle accueille jusqu’à 40 joueurs (sans compter l’animateur). Au-delà, donnez un carton par table et laissez toute la table surveiller les numéros, ou faites deux parties avec une salle chacune. Si vous préparez un événement de plus de 40 personnes et voulez tout le monde dans la même partie, écrivez à woohop@vibeweb100.com en indiquant le nombre de personnes et le lieu."
        ],
        [
          "Faut-il télécharger une appli ?",
          "Non. Ce sont tous des jeux web : l’animateur ouvre le lien et c’est parti. Pour les jeux où tout le monde participe, il suffit de scanner le QR code du grand écran, sans inscription."
        ],
        [
          "Peut-on jouer sans vidéoprojecteur ?",
          "Le Téléphone mimé et Plus ou moins n’ont besoin que d’un téléphone. Bingo en folie et le Jeu de buzzer demandent un grand écran visible par tous : vidéoprojecteur ou grande télé."
        ],
        [
          "Ça marche aussi pour les vœux de début d’année ?",
          "Oui. Les soirées de vœux sont souvent plus petites et plus détendues, et les 4 jeux s’y prêtent tout aussi bien."
        ]
      ]
    }
  ]
};
