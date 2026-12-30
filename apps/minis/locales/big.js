/* 大房間（超過 40 人）才用到的文案，8 語放一起：多出來的隊名、只列前幾名的說明（老闆 2026-12-30） */
const make = (teams, rest) => ({ team4: teams[0], team5: teams[1], team6: teams[2], team7: teams[3], ...rest });
export default {
  'zh-TW': make(['紫隊', '黑隊', '粉紅隊', '咖啡隊'], {
    noteMinority: '人少的那邊選一格，超過 {n} 人就隨機抽 {n} 人', noteQuiz: '答對的人裡，最快的 {n} 人選一格', minorityDrawn: '少數有 {m} 人，隨機抽 {n} 人選一格', notDrawn: '沒抽到', youNotDrawn: '你選到少數，可惜沒抽到', youTooSlow: '你答對了，可惜不夠快',
    steps_tugBig: ['兩隊一場，好幾場同時拉', '狂點手機，把繩子拉過來', '每場贏的隊，點最多下的得獎'],
    teamsPhone: '看手機，你是哪一隊！', teamsWin: '{n} 隊贏了！', moreWinners: '還有 {n} 人也能選一格',
    chickenLate: '你撐了 {s} 秒，炸彈 {f} 秒就爆了',
    lobbyAll: '看全部 {n} 位', lobbyNew: '只看剛加入的', maxPlayersHintBig: '專屬大房間：2～{n} 人，不含主持人。',
  }),
  en: make(['Purple Team', 'Black Team', 'Pink Team', 'Brown Team'], {
    noteMinority: 'The smaller side picks a square. More than {n}? We draw {n} at random', noteQuiz: '{n|The fastest correct answer wins|The {n} fastest correct answers each win} a square', minorityDrawn: '{m} in the minority: {n} drawn at random to pick a square', notDrawn: 'Not drawn', youNotDrawn: 'You were in the minority, but weren’t drawn', youTooSlow: 'Right answer, just not fast enough',
    steps_tugBig: ['Two teams per rope, all pulling at once', 'Tap like crazy to pull the rope', 'On each winning team, most taps wins'],
    teamsPhone: 'Check your phone for your team!', teamsWin: '{n} teams win!', moreWinners: '+{n} more {n|picks|pick} a square',
    chickenLate: 'You held {s} s, but it blew at {f} s',
    lobbyAll: 'Show all {n}', lobbyNew: 'Show latest only', maxPlayersHintBig: 'Private large room: 2–{n} players, not counting the host.',
  }),
  de: make(['Team Lila', 'Team Schwarz', 'Team Pink', 'Team Braun'], {
    noteMinority: 'Die kleinere Seite wählt ein Feld. Bei mehr als {n} entscheidet das Los', noteQuiz: '{n|Die schnellste richtige Antwort gewinnt|Die {n} schnellsten richtigen Antworten gewinnen} ein Feld', minorityDrawn: '{m} in der Minderheit: {n} {n|wird|werden} ausgelost', notDrawn: 'Nicht gezogen', youNotDrawn: 'Du warst in der Minderheit, wurdest aber nicht gezogen', youTooSlow: 'Richtig, aber leider nicht schnell genug',
    steps_tugBig: ['Zwei Teams pro Seil, alle ziehen gleichzeitig', 'Tippt wie wild und zieht das Seil rüber', 'In jedem Siegerteam gewinnt, wer am meisten tippt'],
    teamsPhone: 'Dein Team steht auf dem Handy!', teamsWin: '{n} Teams gewinnen!', moreWinners: '+{n} weitere {n|darf|dürfen} ein Feld wählen',
    chickenLate: '{s} s gehalten, Explosion bei {f} s',
    lobbyAll: 'Alle {n} anzeigen', lobbyNew: 'Nur die Neuesten', maxPlayersHintBig: 'Privater Großraum: 2–{n} Personen, ohne Spielleitung.',
  }),
  fr: make(['Violets', 'Noirs', 'Roses', 'Marrons'], {
    noteMinority: 'Le camp minoritaire choisit une case. À plus de {n}, tirage au sort', noteQuiz: '{n|La bonne réponse la plus rapide gagne|Les {n} bonnes réponses les plus rapides gagnent} une case', minorityDrawn: '{m} dans la minorité : {n} {n|tiré|tirés} au sort', notDrawn: 'Pas tiré au sort', youNotDrawn: 'Vous étiez dans la minorité, mais pas tiré au sort', youTooSlow: 'Bonne réponse, mais pas assez rapide',
    steps_tugBig: ['Deux équipes par corde, toutes en même temps', 'Tapotez à fond pour tirer la corde', 'Dans chaque équipe gagnante, les plus rapides gagnent'],
    teamsPhone: 'Votre équipe est sur votre téléphone !', teamsWin: '{n} équipes gagnent !', moreWinners: '+{n} {n|autre choisit|autres choisissent} une case',
    chickenLate: 'Vous avez tenu {s} s, explosion à {f} s',
    lobbyAll: 'Voir les {n} joueurs', lobbyNew: 'Voir les derniers arrivés', maxPlayersHintBig: 'Grande salle privée : 2 à {n} joueurs, sans compter l’animateur.',
  }),
  ja: make(['紫チーム', '黒チーム', 'ピンクチーム', '茶チーム'], {
    noteMinority: '少ない側が1マス選べる。{n}人を超えたら抽選で{n}人', noteQuiz: '正解した人のうち、早い{n}人が1マス選べる', minorityDrawn: '少数派は{m}人。抽選で{n}人が1マス選べる', notDrawn: '抽選もれ', youNotDrawn: '少数派だったけど、抽選にもれました', youTooSlow: '正解！でも、あと少し早ければ…',
    steps_tugBig: ['2チームで1本、いっせいに綱引き', 'スマホを連打して綱を引こう', '勝ったチームで連打が多い人の勝ち'],
    teamsPhone: '自分のチームはスマホでチェック！', teamsWin: '{n}チームの勝ち！', moreWinners: 'ほか{n}人も1マス選べます',
    chickenLate: '{s}秒ねばったけど、{f}秒で爆発',
    lobbyAll: '{n}人全員を見る', lobbyNew: '最近の参加者だけ', maxPlayersHintBig: '専用の大部屋：2～{n}人（幹事は含みません）。',
  }),
  ko: make(['보라 팀', '검정 팀', '분홍 팀', '갈색 팀'], {
    noteMinority: '적은 쪽이 한 칸을 골라요. {n}명이 넘으면 {n}명을 추첨해요', noteQuiz: '정답자 중 가장 빠른 {n}명이 한 칸을 골라요', minorityDrawn: '소수 쪽 {m}명 중 {n}명을 추첨했어요', notDrawn: '추첨 탈락', youNotDrawn: '소수 쪽이었지만 추첨에서 떨어졌어요', youTooSlow: '정답이지만 조금 늦었어요',
    steps_tugBig: ['두 팀이 한 줄, 모두 동시에 당겨요', '폰을 마구 눌러 줄을 당기세요', '이긴 팀마다 가장 많이 누른 사람이 승리'],
    teamsPhone: '내 팀은 폰에서 확인하세요!', teamsWin: '{n}개 팀 승리!', moreWinners: '외 {n}명도 한 칸 선택',
    chickenLate: '{s}초 버텼지만 {f}초에 터졌어요',
    lobbyAll: '{n}명 전체 보기', lobbyNew: '최근 참가자만', maxPlayersHintBig: '전용 대형 방: 2~{n}명(진행자 제외).',
  }),
  es: make(['Equipo Morado', 'Equipo Negro', 'Equipo Rosa', 'Equipo Marrón'], {
    noteMinority: 'El lado con menos gente elige casilla. Si son más de {n}, se sortea', noteQuiz: '{n|La respuesta correcta más rápida gana|Las {n} respuestas correctas más rápidas ganan} una casilla', minorityDrawn: '{m} en la minoría: {n|se sortea|se sortean} {n}', notDrawn: 'Sin suerte', youNotDrawn: 'Estabas en la minoría, pero no te tocó en el sorteo', youTooSlow: '¡Correcto! Pero no fuiste lo bastante rápido',
    steps_tugBig: ['Dos equipos por cuerda, todos a la vez', 'Pulsa sin parar para tirar de la cuerda', 'En cada equipo ganador, gana quien más pulse'],
    teamsPhone: '¡Mira tu equipo en el móvil!', teamsWin: '¡Ganan {n} equipos!', moreWinners: '+{n} {n|persona elige|personas eligen} casilla',
    chickenLate: 'Aguantaste {s} s, pero explotó a los {f} s',
    lobbyAll: 'Ver a los {n}', lobbyNew: 'Ver solo los últimos', maxPlayersHintBig: 'Sala grande privada: de 2 a {n} personas, sin contar a quien presenta.',
  }),
  'zh-CN': make(['紫队', '黑队', '粉红队', '咖啡队'], {
    noteMinority: '人少的那边选一格，超过 {n} 人就随机抽 {n} 人', noteQuiz: '答对的人里，最快的 {n} 人选一格', minorityDrawn: '少数有 {m} 人，随机抽 {n} 人选一格', notDrawn: '没抽到', youNotDrawn: '你选到少数，可惜没抽到', youTooSlow: '你答对了，可惜不够快',
    steps_tugBig: ['两队一场，好几场同时拉', '狂点手机，把绳子拉过来', '每场赢的队，点最多下的得奖'],
    teamsPhone: '看手机，你是哪一队！', teamsWin: '{n} 队赢了！', moreWinners: '还有 {n} 人也能选一格',
    chickenLate: '你撑了 {s} 秒，炸弹 {f} 秒就爆了',
    lobbyAll: '看全部 {n} 位', lobbyNew: '只看刚加入的', maxPlayersHintBig: '专属大房间：2～{n} 人，不含主持人。',
  }),
};
