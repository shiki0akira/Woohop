/*
 * Français. Mêmes clés que zh-TW.js ; {n}, {q} sont des espaces réservés.
 * Nom : « La majorité l'emporte » décrit le jeu de soirée de la façon la plus claire.
 */
export default {
  htmlLang: 'fr',
  ogLocale: 'fr_FR',

  seoTitle: 'La majorité l\'emporte | Jeu brise-glace : 3, 2, 1, on montre, la minorité s\'assoit',
  seoDesc:
    'L\'animateur pose une question, par exemple « Pain au chocolat ou chocolatine ? ① Pain au chocolat ② Chocolatine ». À 3, 2, 1, tout le monde montre son numéro avec les doigts en même temps. Ceux qui ne sont pas avec la majorité s\'assoient ; les derniers debout connaissent le mieux le groupe. Le téléphone tire les questions, fait le compte à rebours et garde chaque réponse majoritaire, avec 2 à 4 choix par question. Sans matériel, sans appli, sans inscription. Plus on est, plus c\'est drôle.',
  rulesSeoTitle: 'La majorité l\'emporte : règles et conseils pour animer',
  rulesSeoDesc: 'Comment jouer à « La majorité l\'emporte » : combien de joueurs, comment tout le monde choisit en même temps, que faire en cas d\'égalité, quand la partie s\'arrête, avec une phrase d\'ouverture à lire telle quelle.',

  navTitle: 'La majorité l\'emporte',
  navRules: 'Règles',
  gameBack: 'Retour',
  rulesLinkText: 'Toutes les règles →',

  heroTitle: 'La majorité l\'emporte : 3, 2, 1, on montre, la minorité s\'assoit',
  heroDesc: 'L\'animateur pose une question et tout le monde montre son choix avec les doigts en même temps. Pas comme la majorité ? On s\'assoit. Les derniers debout savent le mieux ce que pense tout le monde.',

  lead: {
    setup: ['Ouverture', 'On joue à « La majorité l\'emporte » ! Tout le monde debout. Je vais poser une question et vous répondez avec les doigts.'],
    rules: ['Les règles', 'Je pose une question avec quelques choix. À 3, 2, 1, tout le monde montre en même temps le numéro choisi avec les doigts. Si vous n\'êtes pas avec la majorité, vous vous asseyez ! Il n\'y a pas de bonne réponse : on reste debout si on choisit comme tout le monde.'],
    play: ['C\'est parti !', '« {q} » Vous avez choisi ? 3, 2, 1, montrez !'],
    end: ['Fini !', 'Bravo aux derniers debout, vous connaissez le groupe mieux que personne ! Regardons ce que tout le monde a choisi à chaque question.'],
  },
  ruleCards: [
    ['L\'animateur pose la question', 'Chaque question a quelques choix, par exemple « Pain au chocolat ou chocolatine ? ① Pain au chocolat ② Chocolatine ».'],
    ['3, 2, 1, on montre', 'Après le compte à rebours, tout le monde lève la main et montre son numéro avec les doigts. Pas le droit de regarder les autres.'],
    ['La minorité s\'assoit', 'Ceux qui montrent le numéro le plus choisi restent debout. Les autres s\'assoient et sont éliminés.'],
  ],
  rulesNext: 'Suivant : on joue',

  startButton: 'Lancer la partie',
  soundLabel: 'Son',
  optionsLabel: 'Choix par question',
  optionsHint: 'Choisi selon le nombre de joueurs : moins de 10 → 2, 10 à 24 → 3, 25 et plus → 4. Tu peux le changer.',
  categoryLabel: 'Catégories',
  categoryAll: 'Toutes',
  categoryCount: '{n} choisies',
  categoryHint: 'Touche pour retirer ou remettre une catégorie. Il en faut au moins une.',
  categorySelectAll: 'Tout sélectionner',
  listSep: ' · ',
  countLabel: 'Joueurs',
  countLess: 'Un de moins',
  countMore: 'Un de plus',
  countHint: 'Note combien sont éliminés à chaque question. Un rappel s\'affiche quand il en reste 2.',

  roundLabel: 'Question {n}',
  remainLabel: 'Encore {n}',
  skipQuestion: 'Autre question',
  countdownButton: '3, 2, 1, montrez !',
  countdownGo: 'Montrez !',
  judgeHint: 'Quel numéro est le plus montré ? Touche-le',
  voidButton: 'Pas de majorité claire, on ne compte pas',
  voidNote: 'Ne compte pas, personne n\'est éliminé',
  majorityTag: 'Majorité',
  sitDown: 'Ceux qui ont montré un autre numéro, asseyez-vous !',
  outLabel: 'Éliminés à cette question',
  outLess: 'Un de moins',
  outMore: 'Un de plus',
  nextButton: 'Question suivante',
  endGame: 'Terminer maintenant',
  endConfirmTitle: 'Terminer la partie ?',
  endConfirmDesc: 'On s\'arrête ici et on passe au récap de chaque question.',
  endConfirmCancel: 'Continuer',
  endConfirmOk: 'Terminer',

  fewTitle: 'Plus que {n} !',
  fewDesc: 'Terminer la partie et voir le récap ?',
  fewEnd: 'Terminer la partie',
  fewContinue: 'Continuer',

  summaryRounds: '{n} questions jouées',
  summaryRemain: '{n} encore debout',
  reviewHeading: 'La majorité, question par question',
  reviewVoid: 'Ne compte pas',
  reviewOut: '{n} éliminés',
  reviewEmpty: 'Aucune question n\'a été tranchée pendant cette partie.',
  againButton: 'Rejouer',

  leaveTitle: 'Revenir au début ?',
  leaveDesc: 'Les résultats de cette partie seront effacés.',
  leaveConfirm: 'Revenir au début',
  leaveCancel: 'Continuer',

  rulesTitle: 'Comment jouer à « La majorité l\'emporte »',
  rulesIntro: 'L\'animateur pose une question, tout le monde compte 3, 2, 1 et montre son choix avec les doigts en même temps. Ceux qui ne sont pas avec la majorité s\'assoient. Les derniers debout connaissent le mieux le groupe.',
  rulesFacts: [
    ['Joueurs', '5 à 50'],
    ['Durée', 'Autant que vous voulez'],
    ['Matériel', 'Aucun, juste le téléphone de l\'animateur'],
  ],
  rulesHowHeading: 'Déroulement',
  rulesHowSteps: [
    'Tout le monde se lève. L\'animateur entre le nombre de joueurs ; le nombre de choix par question (2 à 4) s\'adapte, et le téléphone tire les questions au hasard.',
    'L\'animateur lit la question et les choix, par exemple « Pain au chocolat ou chocolatine ? ① Pain au chocolat ② Chocolatine ».',
    'À 3, 2, 1, tout le monde lève la main en même temps et montre son numéro avec les doigts.',
    'L\'animateur touche le numéro le plus montré. Ceux qui ont montré un autre numéro s\'assoient. S\'il n\'y a pas de majorité claire, la question ne compte pas.',
    'On continue. Quand il en reste 2, le téléphone propose d\'arrêter ; à 1, la partie se termine toute seule et affiche ce que le groupe a choisi à chaque question. Pas le temps ? Termine plus tôt.',
  ],
  rulesLeadHeading: 'Conseils pour l\'animateur',
  rulesLeadSay: 'Tout le monde debout ! Je pose une question, je compte 3, 2, 1, et vous montrez tous en même temps votre numéro avec les doigts. Si vous n\'êtes pas avec la majorité, vous vous asseyez. Attention : ce n\'est pas la bonne réponse qui gagne, c\'est de choisir comme tout le monde !',
  rulesLeadSteps: [
    'Tout le monde montre en même temps. Celui qui attend pour copier est éliminé.',
    'Avec beaucoup de monde, prends 3 ou 4 choix pour éliminer plus vite. Avec peu de monde, 2 choix pour jouer plus longtemps.',
    'Note combien sont éliminés à chaque question : le téléphone te prévient quand il en reste 2.',
    'Pour un événement d\'entreprise ou une association, ouvre « Catégories » et retire Amour.',
  ],
  rulesBack: '← Retour au jeu',
};
