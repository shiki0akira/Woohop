// « Animer un bingo en soirée d’entreprise » – version française (2026-12-20, réécrite depuis zh-TW, pas une traduction mot à mot). Structure : src/guides.mjs.
// Nom du jeu et boutons comme sur la page française (Bingo en folie, boule invité, Classique, Copier le lien). Durées : timeHint dans apps/yearend/app/app.js.
export default {
  "min": 7,
  "og": ["Animer un bingo d’entreprise", "Lots, déroulé et textes à dire"],
  "title": "Animer un bingo en soirée d’entreprise : lots, déroulé et textes à dire",
  "desc": "Combien de lots, combien de lignes, à quel moment jouer et quoi dire au micro : tout pour transformer la tombola en bingo.",
  "h1": "Animer un bingo en soirée d’entreprise : lots, déroulé et textes prêts à dire",
  "seoTitle": "Animer un bingo en soirée d’entreprise : lots, déroulé, textes | Woohop",
  "seoDesc": "Vous animez le bingo de la soirée d’entreprise ? Combien de lots prévoir, combien de temps durent 1, 2 ou 3 lignes, quand jouer, quoi dire au micro et quoi tester avant. Sans oublier les retardataires, les téléphones à plat et les groupes de plus de 40.",
  "lead": [
    "En soirée d’entreprise, la tombola est souvent le moment où l’ambiance retombe : on appelle un nom, puis un autre, et le reste de la salle applaudit. Avec un bingo, chacun a les yeux sur son carton dès la première boule, et tant qu’il reste des lots, tout le monde a sa chance.",
    "Ce guide s’adresse à la personne qui tiendra le micro. Avec [Bingo en folie](game:yearend-bingo) de Woohop comme exemple, vous verrez comment prévoir les lots, à quel moment jouer, quoi dire à chaque étape et comment réagir en cas d’imprévu."
  ],
  "blocks": [
    { "cta": "yearend-bingo" },

    { "h2": "Le jeu en 30 secondes" },
    { "p": "Vous ouvrez une salle sur un ordinateur relié au vidéoprojecteur. Tout le monde scanne le QR code, et chaque téléphone devient un carton de 5×5. Quand un numéro sort sur le grand écran, chacun le touche sur son propre carton pour le cocher. Le nombre de lignes demandé est complet ? Bingo ! **Plus vous faites bingo tôt, plus le lot est gros.**" },
    { "p": "Toutes les 5 boules, un mini-jeu permet aux gagnants de cocher la case de leur choix. Des boules spéciales tombent aussi sans prévenir : l’une offre une case à toute la salle, une autre en fait sauter une à ceux qui étaient sur le point de gagner. Rien à apprendre par cœur, le grand écran explique les règles." },
    { "figs": [["p01-card", "Un carton de bingo sur un téléphone : le numéro qui vient de sortir est allumé, avec un message invitant à le toucher"], ["p02-mini", "Un mini-jeu sur un téléphone : compter 10 secondes dans sa tête puis appuyer sur stop"]], "caption": "À gauche : votre numéro est sorti, touchez-le. À droite : l’un des mini-jeux, toutes les 5 boules." },

    { "h2": "Avant la soirée : prévoir les lots" },
    { "p": "À l’ouverture de la salle, entrez les lots du plus gros au plus petit, **le gros lot tout en haut**. Chaque niveau peut compter plusieurs lots, jusqu’à 8 niveaux. Le premier bingo remporte le gros lot, les suivants descendent dans la liste, et personne ne gagne deux fois." },
    {
      "ul": [
        "**Le nombre de lots fixe la durée** : la partie s’arrête quand tous sont gagnés. Pour une première fois, prévoyez-en 6 à 10.",
        "**Un gros lot, plusieurs petits** : par exemple 1 gros lot, 2 deuxièmes lots et 3 troisièmes lots. Avec assez de petits lots, la salle reste dans la partie même une fois le gros lot parti.",
        "**Distribuez à part les petits cadeaux pour tous** : dans la liste, ils feraient durer la partie jusqu’à ce que presque toute la salle ait fait bingo.",
        "**Écrivez le vrai nom du lot** : il s’affiche sur le grand écran, et c’est bien plus tentant que « 3e lot ». Vous avez 16 caractères."
      ]
    },
    { "figs": [["02-prizes", "Le grand écran présente les lots du jour : un gros lot, deux deuxièmes lots et trois troisièmes lots"]], "caption": "La partie commence par la présentation des lots : c’est le moment de les mettre en valeur." },

    { "h2": "Une, deux ou trois lignes ? Selon le temps disponible" },
    { "p": "Deux autres réglages à l’ouverture : le nombre de lignes pour faire bingo, et la présence ou non des boules spéciales et des mini-jeux. Avec 30 personnes et 6 lots, comptez environ :" },
    {
      "ul": [
        "**1 ligne** : 16 minutes avec boules spéciales, 12 en mode Classique. Si le temps presse ou si vous voulez faire deux parties.",
        "**2 lignes** : 24 minutes avec boules spéciales, 15 en mode Classique. **Le bon choix pour une première fois.**",
        "**3 lignes** : 29 minutes avec boules spéciales, 17 en mode Classique. Quand le bingo est le temps fort de la soirée."
      ]
    },
    { "p": "« Avec boules spéciales » comprend aussi les mini-jeux et met bien plus d’ambiance : choisissez-le si vous avez le temps. « Classique » se joue uniquement avec les numéros, parfait pour un public plus calme ou un programme chargé. Quand vous modifiez les lots, l’écran de réglage recalcule la durée : reportez-la telle quelle dans votre déroulé." },

    { "h2": "À quel moment jouer" },
    {
      "ul": [
        "**Ouvrez la salle dès l’accueil** : avec le QR code sur le grand écran, chacun scanne en s’installant. La salle ne se ferme qu’après 3 heures sans activité.",
        "**Après le plat, avant le dessert** : tout le monde a mangé, et personne n’est encore parti.",
        "**Évitez le moment du service** : quand les assiettes circulent, plus personne ne joue aux mini-jeux.",
        "**Placez les discours avant**, et prévenez la direction : quand la boule invité sortira, il vous faudra quelqu’un sur scène."
      ]
    },
    { "figs": [["01-lobby", "L’accueil sur le grand écran : à gauche le code de la salle et le QR code, à droite les 15 personnes déjà connectées"]], "caption": "Affichez cet écran pendant l’accueil : vous voyez d’un coup d’œil qui est là." },

    { "h2": "Les vérifications, 10 minutes avant" },
    {
      "ul": [
        "**L’image** : branchez le vidéoprojecteur ou la télé, puis allez jusqu’à la table du fond. Si vous lisez les numéros de là, c’est bon.",
        "**Le son** : reliez l’ordinateur à la sono. La musique s’active et se coupe en haut à droite.",
        "**La connexion** : l’ordinateur et les téléphones doivent être en ligne, mais pas forcément sur le même Wi-Fi. Si le réseau est faible, testez d’abord l’ordinateur avec le partage de connexion de votre téléphone.",
        "**Le nombre de joueurs** : il est réglé sur 30 par défaut. Vous pouvez monter jusqu’à 40 à l’ouverture.",
        "**Une personne dans la salle** : demandez à quelqu’un d’aider ceux qui n’arrivent pas à scanner, pour rester concentré sur l’animation."
      ]
    },

    { "h2": "Quoi dire au micro : des textes prêts à lire" },
    { "h3": "Pour commencer" },
    { "p": "« **Cette année, pas de tirage au sort : on joue au bingo ! Sortez vos téléphones et scannez le QR code sur le grand écran. Chacun reçoit son carton, et plus vous faites bingo tôt, plus le lot est gros !** »" },
    { "h3": "Avant la première boule" },
    { "p": "« **Quand votre numéro sort, c’est à vous de le toucher. Si vous oubliez, il ne compte pas ! Dès que vous avez deux lignes, appuyez sur Bingo. Et toutes les cinq boules, un mini-jeu : les gagnants choisissent une case.** » Adaptez le nombre de lignes à votre réglage." },
    { "h3": "Quand il ne manque qu’une case" },
    { "p": "Quand il ne manque plus qu’une case à quelqu’un, son nom occupe tout le grand écran pendant quelques secondes. « **Plus qu’une case pour Alice et Louis ! Les voisins, regardez leur carton : quel numéro leur faut-il ?** » Citer des prénoms reste le moyen le plus simple de réveiller une salle." },
    { "figs": [["03-board", "« Presque ! » occupe tout le grand écran avec les noms et avatars d’Alice et de Louis"]], "caption": "Dès que les noms apparaissent, lisez-les à voix haute." },
    { "h3": "Quand sort la boule invité" },
    { "p": "« **La boule invité ! Ce numéro, ce n’est pas la machine qui le choisit, c’est notre directrice. On l’applaudit ! Et vous, criez le numéro qu’il vous faut !** » Laissez la salle crier quelques secondes avant de toucher l’écran : c’est en général le moment le plus bruyant de la soirée." },
    { "figs": [["05-boss", "La boule invité sur le grand écran, avec tous les numéros encore disponibles"]], "caption": "Le jeu attend que la personne sur scène touche un numéro sur l’ordinateur. Personne à faire monter ? Le bouton en bas à droite tire un numéro au hasard." },
    { "h3": "Au premier bingo" },
    { "p": "« **Premier bingo de la soirée ! Et qu’est-ce qu’on gagne ? Je ne dis rien pour l’instant. Les autres, on continue, il reste des lots !** »" },
    { "figs": [["06-bingo", "« Bingo ! » occupe tout le grand écran avec le nom de la personne"]], "caption": "Le grand écran fête chaque bingo. Le lot gagné, lui, reste secret jusqu’à la fin." },
    { "h3": "Pour la remise des lots" },
    { "p": "Une fois tous les lots gagnés, le rideau se ferme et la remise des prix commence. Les gagnants sont dévoilés tout seuls, un par un, du plus petit lot jusqu’au gros lot : rien à toucher. Une fois le gros lot dévoilé, faites monter tous les gagnants ensemble pour les lots et la photo. « **Et enfin, le gros lot de cette année est pour…** » Gardez cette phrase pour le moment où il ne reste que le gros lot." },
    { "figs": [["07-result", "Le podium : le gros lot au centre, les deuxièmes lots de chaque côté, les troisièmes lots en dessous"]], "caption": "La partie se termine sur le podium, un bon décor pour la photo de groupe." },

    { "h2": "Quelques astuces d’animation" },
    {
      "ul": [
        "**Le jeu avance tout seul** : une fois la partie lancée, les règles, les lots, les cartons et les boules s’enchaînent, avec 5 secondes entre deux boules. Quand quelqu’un fait bingo, le gagnant s’affiche quelques secondes, puis le jeu continue. Pour prendre votre temps, appuyez sur « Pause » en bas à droite ; pour aller plus vite, appuyez sur la barre d’espace ou sur le bouton d’à côté.",
        "**Pas besoin d’expliquer les mini-jeux** : avant chacun, une petite animation sur le grand écran montre comment jouer. Vous n’avez qu’à encourager la salle.",
        "**Pas de dispute en cas d’égalité** : si plusieurs personnes font bingo sur la même boule et que cela change qui gagne quoi, un mini-jeu les départage tout de suite."
      ]
    },

    { "h2": "Questions fréquentes" },
    {
      "faq": [
        ["Et si nous sommes plus de 40 ?", "Une salle accueille jusqu’à 40 joueurs, sans compter l’animateur. Au-delà, donnez un carton par table : toute la table surveille les numéros et partage le lot. Pour réunir plus de 40 personnes dans la même partie, écrivez à woohop@vibeweb100.com en précisant le nombre de personnes et le lieu."],
        ["Les retardataires peuvent-ils rejoindre la partie ?", "Oui, mais le QR code ne s’affiche plus une fois la partie lancée. Avant de commencer, appuyez sur « Copier le lien » à l’accueil et envoyez-le dans la messagerie de l’entreprise. Ceux qui l’ouvrent reçoivent un carton et peuvent encore cocher les numéros déjà sortis."],
        ["Un téléphone s’éteint ou quelqu’un ferme la page, que faire ?", "Il suffit de rouvrir la page dans le même navigateur, sur le même téléphone : le carton et les cases cochées sont toujours là. Sur un autre téléphone, il faut rejoindre de nouveau la partie, avec un nouveau carton."],
        ["Peut-on jouer sans vidéoprojecteur ?", "Il faut un écran visible par tous, mais une grande télé convient aussi. En petit groupe, un ordinateur au milieu de la table suffit."],
        ["Ces conseils valent-ils pour des cartons en papier ?", "Oui, pour les lots, le moment et les textes. Il faudra seulement imprimer les cartons, vérifier les numéros à la main à chaque bingo et inventer vos propres mini-jeux."],
        ["Est-ce gratuit ? Faut-il une appli ?", "Bingo en folie est un jeu web gratuit. Rien à télécharger, et pas d’inscription, ni pour vous ni pour les joueurs."]
      ]
    },
    { "guide": "yearend-party-games" }
  ]
};
