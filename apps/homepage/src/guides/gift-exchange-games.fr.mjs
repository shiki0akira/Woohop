// « Idées d’échange de cadeaux » – version française. Adaptée, pas traduite : Secret Santa, cadeau pirate ; le jeu des Zhuyin devient les initiales ; budget en euros.
export default {
  "min": 9,
  "title": "Échange de cadeaux : 10 idées de jeux comparées",
  "desc": "Enchères de cadeaux, Initiales cadeau, cadeau pirate, dés, histoire gauche-droite… avec nombre de joueurs, durée, ambiance et déroulé.",
  "h1": "Échange de cadeaux : 10 jeux comparés, du tirage au sort aux enchères en ligne",
  "seoTitle": "Idées d’échange de cadeaux : 10 jeux comparés (Noël, entreprise) | Woohop",
  "seoDesc": "Idées originales pour un échange de cadeaux : enchères, Initiales cadeau, Le Cadeau volé, cadeau pirate, course aux dés, histoire gauche-droite, cadeau à l’aveugle, Secret Santa, échange aux adjectifs et tirage au sort – nombre de joueurs, durée, ambiance et règles.",
  "lead": [
    "Repas de Noël, soirée d’entreprise, fête de fin d’année : l’échange de cadeaux est incontournable, mais tirer au sort chaque année finit par lasser. Voici 10 jeux d’échange de cadeaux, des **enchères jouables en ligne** au jeu **Initiales cadeau**, très à la mode, jusqu’au cadeau pirate où l’on se vole les paquets. Pour chacun : nombre de joueurs, durée, niveau d’ambiance et déroulé étape par étape.",
    "L’ambiance est notée de 1 à 5 étoiles : ★ c’est calme et rapide, ★★★★★ c’est toute la salle qui crie. Choisissez dans le tableau, puis lisez comment l’animer."
  ],
  "blocks": [
    { "h2": "En un coup d’œil : quel jeu pour votre groupe" },
    {
      "table": {
        "head": ["Jeu", "Joueurs", "Durée", "Ambiance", "Il faut"],
        "rows": [
          ["gift-auction", "4 à 40", "env. 30 min à 16", "★★★★★", "Un navigateur, un téléphone chacun"],
          ["Initiales cadeau", "3 à 40", "2–3 min par cadeau", "★★★★☆", "Des énigmes avant les achats"],
          ["gift-steal", "3 à 40", "20–40 min", "★★★★★", "Un téléphone chacun"],
          ["Cadeau pirate (White Elephant)", "6 à 30", "20–40 min", "★★★★★", "Des numéros"],
          ["Course aux dés", "6 à 20", "15–30 min", "★★★★★", "Deux dés"],
          ["Histoire gauche-droite", "6 à 30", "10–15 min", "★★★★☆", "Une histoire"],
          ["Cadeau à l’aveugle", "4 à 15", "15–30 min", "★★★★☆", "Un bandeau"],
          ["Secret Santa", "4 à 20", "10–20 min", "★★★☆☆", "Tirer les noms avant"],
          ["Échange aux adjectifs", "4 à 20", "10–20 min", "★★★☆☆", "Papiers à écrire avant"],
          ["Tirage au sort", "Illimité", "Moins de 10 min", "★☆☆☆☆", "Des numéros"]
        ]
      }
    },
    { "p": "Vous voulez que chaque cadeau soit présenté et que tout le monde puisse se battre pour son préféré ? Les **Enchères de cadeaux**, directement dans le navigateur. Vous voulez que chacun reçoive ce qu’il désire vraiment ? Le jeu **Initiales cadeau**. Pour le chaos total, cadeau pirate ou course aux dés ; pressé, un simple tirage au sort. Initiales cadeau, Secret Santa et échange aux adjectifs commencent **quelques jours à deux semaines avant** : anticipez." },
    { "h2": "Jouable en ligne : les Enchères de cadeaux" },
    { "p": "Les Enchères de cadeaux, c’est le **jeu d’échange de cadeaux en ligne** de Woohop : sans appli ni inscription. L’animateur ouvre une salle dans le navigateur, chacun scanne le QR code avec son téléphone, et c’est parti. Sur place, l’écran de l’animateur passe sur la télé ou le projecteur ; **en visio aussi**, il suffit de partager l’écran et chacun rejoint avec le code." },
    { "p": "Elles règlent deux défauts de l’échange classique : personne ne voit ce que les autres ont apporté – ici, chaque cadeau est présenté ; et on n’obtient jamais celui qu’on voulait – ici, on enchérit pour l’avoir." },
    {
      "game": "gift-auction",
      "need": "4 à 40 joueurs・env. 30 min à 16・Ambiance ★★★★★・Un ordinateur ou une tablette + un téléphone chacun",
      "p": ["Tout le monde reçoit **autant de jetons** (1 000 par défaut, ce n’est pas de l’argent réel) et les cadeaux sont vendus un par un. On enchérit sur son téléphone, et l’écran **affiche le prix actuel, jamais qui a enchéri** : on découvre souvent à la fin contre qui on se battait."],
      "steps": [
        "**Ouvrir une salle** : l’animateur ouvre les [Enchères de cadeaux](game:gift-auction) sur un ordinateur ou une tablette et crée une salle. Un code et un QR code s’affichent.",
        "**Tout le monde rejoint** : scanner le QR code (ou saisir le code), choisir un pseudo et un avatar. Si l’animateur veut un cadeau aussi, il rejoint avec son propre téléphone.",
        "**Voter la façon de présenter** : « Sur scène », la personne présente son cadeau ; ou « Indice secret », chacun écrit d’abord un indice sur son téléphone, affiché anonymement. Puis on vote la consigne, par exemple trois mots-clés ou un proverbe.",
        "**Numéroter les cadeaux** : chaque téléphone affiche le numéro de votre cadeau ; collez-le dessus (personne ne voit qui a apporté quoi).",
        "**Vendre un par un** : deux minutes de présentation par cadeau, puis enchères par +50 ou +100. 15 secondes sans nouvelle offre : adjugé. Qui a déjà gagné un cadeau n’enchérit plus.",
        "**Égalité ? Duel** : en cas d’offres égales, la roue tire un mini-jeu pour départager.",
        "**Il ne reste que votre propre cadeau ?** Une roue bonus désigne quelqu’un qui a déjà gagné pour échanger : personne ne repart avec son cadeau.",
        "**Résultats** : l’écran montre qui a obtenu quel cadeau, et tout le monde déballe ensemble."
      ],
      "tip": "Gérez vos jetons : qui dépense tout au début regarde la fin depuis les gradins. Après le premier cadeau, rappelez à chacun de vérifier son solde. Le mode « Ange et démon » (un bon et un mauvais cadeau chacun) arrive bientôt."
    },
    { "h2": "Très à la mode : Initiales cadeau et Le Cadeau volé" },
    { "p": "Les deux se jouent en ligne chez Woohop. Initiales cadeau commence avant les achats et se termine par la révélation sur grand écran ; pour Le Cadeau volé, il suffit d’arriver avec un cadeau emballé : les cartes et le tirage sont sur les téléphones." },
    {
      "game": "gift-zhuyin",
      "need": "3 à 40 joueurs・2–3 min par cadeau le jour J・Ambiance ★★★★☆・À lancer une à deux semaines avant",
      "p": ["Chacun fait le vœu d’un cadeau qui lui ferait vraiment plaisir, mais on ne voit que **la première lettre de chaque mot**, avec une case vide pour chaque autre lettre, comme au pendu : une bougie parfumée devient « B_____ P_______ ». Celui qui tire la devinette doit deviner et trouver un cadeau qui colle. Comme c’est un vrai souhait, les cadeaux sont souvent utiles – et les erreurs sont hilarantes."],
      "steps": [
        "**Les vœux avant les achats** : l’organisateur crée un événement et envoie le lien des vœux dans le groupe. Chacun écrit son vœu et la devinette se crée toute seule, comme mug isotherme « M__ I________ » ou plaid « P____ ».",
        "**Un clic pour le tirage, puis les achats** : l’organisateur touche « Tirage » et chacun reçoit la devinette d’un autre (jamais la sienne). Tout ce qui a la même première lettre et le même nombre de lettres compte : « B_____ » peut être une bougie ou un bonnet.",
        "**Emballer et apporter** : ne dites à personne quelle devinette vous avez tirée.",
        "**Révélation sur grand écran** : l’écran montre d’abord la devinette pendant que la personne sort son cadeau et que tout le monde devine, puis révèle le vœu et qui a offert à qui."
      ],
      "tip": "Les vœux doivent arriver avant les achats : commencez au moins une semaine à l’avance. Conseils, 24 exemples de devinettes et captures de chaque étape : [Comment jouer à Initiales cadeau](guide:gift-zhuyin-how-to-play)."
    },
    {
      "game": "gift-steal",
      "need": "3 à 40 joueurs・20–40 min・Ambiance ★★★★★・Un téléphone chacun (grand écran en bonus)",
      "p": ["Un cadeau pirate avec des **cartes action** : chacun tire un cadeau à son tour, mais tout le monde a une carte secrète pour donner son cadeau, l’échanger avec le joueur précédent ou voler un cadeau qui vient d’être ouvert. Un peu de stratégie en plus de la chance – rien n’est acquis avant la fin."],
      "steps": [
        "**Ouvrir une salle** : l’animateur ouvre [Le Cadeau volé](game:gift-steal) et chacun scanne le QR code. Les téléphones suffisent ; sur ordinateur ou tablette, l’appareil devient l’écran principal.",
        "**Numéroter les cadeaux** : votre téléphone affiche le numéro de votre cadeau. Écrivez-le dessus, posez-le devant et ne dites pas lequel est le vôtre.",
        "**Tirer une carte action** : une par personne, vous seul la voyez. Il y en a six : Vol, Don, Échange, Bouclier, Double tirage et Entremetteur.",
        "**Venir tirer un cadeau** : à l’appel de votre nom, tirez un cadeau et ouvrez-le tout de suite, jamais le vôtre. Vous pouvez ensuite jouer votre carte.",
        "**10 secondes pour voler** : il vous plaît ? Foncez ! Si plusieurs le veulent, un mini-jeu départage. Un Bouclier peut bloquer le vol.",
        "**Dernières cartes** : quand tout est tiré, chaque carte restante a une dernière chance. Puis on découvre qui repart avec quoi."
      ],
      "tip": "Ça marche aussi avec papier et stylo : des numéros et des cartes bonus, une ou deux par personne suffisent. Limitez chaque cadeau à deux vols pour pouvoir terminer. Toutes les cartes, le déroulé pour l’animateur et des captures de chaque étape : [Comment jouer au Cadeau volé](guide:gift-steal-how-to-play)."
    },
    { "h2": "Le jour J : les plus animés" },
    { "p": "Il suffit que chacun arrive avec son cadeau. L’animateur prévoit juste quelques petites choses." },
    {
      "method": "Cadeau pirate (White Elephant)",
      "need": "6 à 30 joueurs・20–40 min・Ambiance ★★★★★・Des numéros",
      "p": ["Le classique où **l’on peut voler les cadeaux déjà ouverts**. Tout le monde voit tous les cadeaux, et les plus convoités changent de mains sans arrêt."],
      "steps": [
        "Tous les cadeaux au centre, l’ordre se tire au sort.",
        "Le numéro 1 choisit un cadeau et l’ouvre.",
        "Ensuite, chacun choisit : **ouvrir un nouveau cadeau** ou **voler un cadeau déjà ouvert**.",
        "La personne volée ouvre un nouveau cadeau ou vole quelqu’un d’autre (pas de reprise immédiate).",
        "Au troisième vol, un cadeau est « bloqué ». Quand tout est ouvert, c’est fini."
      ],
      "tip": "Voler peut gêner entre inconnus : précisez au départ que ça fait partie du jeu. Donnez au numéro 1 une dernière chance de voler à la fin, pour compenser son départ sans choix."
    },
    {
      "method": "Course aux dés",
      "need": "6 à 20 joueurs・15–30 min・Ambiance ★★★★★・Deux dés",
      "p": ["En cercle, on se jette sur le cadeau du milieu – **qui l’attrape sort du jeu**. Moins il reste de joueurs, plus la tension monte."],
      "steps": [
        "Asseyez-vous en cercle, un cadeau au centre.",
        "L’animateur lance deux dés. Quand le total fait **6 ou 12**, tout le monde se jette sur le cadeau.",
        "Celui qui l’attrape le garde et quitte le cercle ; on pose le cadeau suivant et on relance.",
        "Le dernier joueur prend le dernier cadeau."
      ],
      "tip": "Ça bouge beaucoup : débarrassez la table et gardez les cadeaux fragiles pour la fin. Celui qui tend la main sur un mauvais total passe le tour suivant."
    },
    {
      "method": "Histoire gauche-droite",
      "need": "6 à 30 joueurs・10–15 min・Ambiance ★★★★☆・Une histoire",
      "p": ["À « gauche », on passe à gauche ; à « droite », à droite. Le cadeau que vous tenez à la fin de l’histoire est le vôtre."],
      "steps": [
        "Asseyez-vous en cercle, chacun tient le cadeau qu’il a apporté.",
        "L’animateur lit une histoire. À chaque « gauche », les cadeaux passent à gauche ; à chaque « droite », à droite.",
        "À la fin, chacun garde ce qu’il a en main. Vous tenez le vôtre ? Échangez avec votre voisin."
      ],
      "tip": "Écrivez votre propre histoire avec les gens présents : « **Léa** tourna à gauche, droit vers… ». Marquez des pauses entre les gauche et les droite pour semer la panique."
    },
    {
      "method": "Cadeau à l’aveugle",
      "need": "4 à 15 joueurs・15–30 min・Ambiance ★★★★☆・Un bandeau",
      "p": ["Trouver un cadeau les yeux bandés pendant que les autres guident (ou trompent). Chaque tour prend un peu de temps : idéal jusqu’à 15 personnes."],
      "steps": [
        "Étalez les cadeaux au centre et tirez l’ordre.",
        "À votre tour, mettez le bandeau et tournez trois fois sur vous-même.",
        "Les autres crient « un peu à gauche ! » ou « deux pas en avant ! » : le premier cadeau touché est à vous."
      ],
      "tip": "Règle bonus : la personne qui a apporté le cadeau visé doit se taire. Tout le monde essaie de deviner qui est devenu silencieux."
    },
    { "h2": "À préparer avant : plus d’attention" },
    { "p": "Ces deux jeux commencent une à deux semaines avant la fête : chacun sait pour qui ou pour quoi il cherche, et les cadeaux sont souvent plus réfléchis." },
    {
      "method": "Secret Santa (Père Noël secret)",
      "need": "4 à 20 joueurs・10–20 min le jour J・Ambiance ★★★☆☆・Tirer les noms 1 à 2 semaines avant",
      "p": ["Chacun tire en secret la personne à qui il offrira un cadeau. Le jour J, on devine qui était son Père Noël secret avant la révélation. Parfait entre amis, en classe ou en équipe."],
      "steps": [
        "Une à deux semaines avant, chacun tire un nom (pas le sien) et le garde secret.",
        "Achetez un cadeau qui plaira à cette personne et notez son nom dessus.",
        "Le jour J, chacun devine qui est son Père Noël secret, puis on révèle."
      ],
      "tip": "Utilisez un tirage au sort en ligne ou des petits papiers, et vérifiez que personne ne s’est tiré lui-même."
    },
    {
      "method": "Échange aux adjectifs",
      "need": "4 à 20 joueurs・10–20 min le jour J・Ambiance ★★★☆☆・Papiers à écrire avant",
      "p": ["Chacun tire trois adjectifs et doit trouver **un cadeau qui corresponde aux trois**. La recherche est déjà un jeu."],
      "steps": [
        "Chacun écrit anonymement quelques adjectifs, comme « tout doux », « qui brille » ou « kitsch ».",
        "Chacun en tire trois et trouve un cadeau qui colle aux trois.",
        "Le jour J, lisez les adjectifs, faites deviner quel cadeau correspond, puis distribuez par tirage ou avec un autre jeu."
      ]
    },
    { "h2": "Le plus simple : le tirage au sort" },
    {
      "method": "Tirage au sort",
      "need": "Nombre illimité・Moins de 10 min・Ambiance ★☆☆☆☆・Des numéros",
      "p": ["Le plus rapide, sans préparation : idéal quand l’échange n’est qu’un petit moment de la soirée. Inconvénient : presque aucune interaction, tout est fini dès qu’on a son cadeau."],
      "steps": [
        "Numérotez les cadeaux, chacun tire un numéro et prend le cadeau correspondant.",
        "Ou l’inverse : tirez des noms dans un chapeau et prenez le cadeau de cette personne."
      ],
      "tip": "Pour pimenter : faites deviner qui a apporté le cadeau avant de l’ouvrir, ou passez au Cadeau volé ci-dessus."
    },
    { "h2": "Avant de commencer" },
    {
      "ul": [
        "**Fixez un budget** : 10 à 20 € entre amis, c’est courant. Indiquez-le dans l’invitation pour éviter les écarts.",
        "**Emballez les cadeaux** : quel que soit le jeu, l’emballage garde la surprise. Pour les enchères aussi : on mise uniquement sur la présentation.",
        "**Quelqu’un a oublié son cadeau ?** Prévoyez un ou deux petits cadeaux de secours, ou laissez-le prendre ce qui reste à la fin.",
        "**Prévoyez de la marge** : cadeau pirate, course aux dés et enchères débordent facilement, surtout à beaucoup. Plus de jeux de soirée dans [Trouver un jeu](page:games)."
      ]
    },
    { "h2": "Questions fréquentes" },
    {
      "faq": [
        ["Peut-on faire un échange de cadeaux en ligne ?", "Oui. Les Enchères de cadeaux tournent dans le navigateur, sans appli. En visio, l’animateur partage son écran et chacun rejoint sur son téléphone avec le code. Après les enchères, on envoie chaque cadeau à son gagnant."],
        ["Comment faire un échange de cadeaux à plus de 30 ?", "Le tirage au sort est le plus rapide. Pour de l’ambiance avec chaque cadeau mis en avant, les Enchères de cadeaux : chacun mise sur son téléphone, jusqu’à 40 joueurs. Le cadeau pirate traîne à beaucoup ; formez deux ou trois groupes."],
        ["Comment éviter de récupérer son propre cadeau ?", "Retirez son propre numéro au tirage, ou tirez des noms. Avec l’histoire gauche-droite, échangez avec votre voisin. Aux Enchères de cadeaux, on ne peut pas miser sur son propre cadeau, et s’il reste en dernier, une roue l’échange automatiquement."],
        ["Comment se crée la devinette d’Initiales cadeau ?", "Il suffit d’écrire son vœu : Initiales cadeau garde la première lettre de chaque mot et transforme le reste en cases vides, par exemple bougie parfumée « B_____ P_______ », plaid « P____ ». Un à trois mots, c’est l’idéal ; une seule lettre est trop dure, une phrase entière trop facile."],
        ["Quel budget pour un échange de cadeaux ?", "Entre amis, 10 à 20 € ; en entreprise, souvent 15 à 30 €. L’important est de l’annoncer à l’avance pour que les cadeaux soient à peu près équivalents."]
      ]
    },
    { "p": "Envie d’autres jeux de soirée ? Filtrez par nombre de joueurs, durée et téléphones dans [Trouver un jeu](page:games) – tout est gratuit." }
  ]
};
