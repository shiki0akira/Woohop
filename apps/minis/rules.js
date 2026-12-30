/*
 * 大螢幕＋每人一支手機的共用小遊戲（老闆 2026-12-22：做一份，賓果大亂鬥、摸彩券作戰和之後的派對遊戲都用它）。
 * 這個檔案是伺服器端的規則：階段怎麼往下走、收成績、算分、排名次。不碰 WebSocket 也不碰儲存，由各遊戲的 room.js 呼叫。
 * 畫面在 minis.js、樣式在 minis.css、文案在 locales/。怎麼接到新的派對遊戲看 README.md。
 *
 * 一場小遊戲是一個可以直接存進 storage 的物件 ev，這裡會用到的欄位：
 *   type 哪個小遊戲、seq、stage 階段、at 這個階段什麼時候結束、ms 這個階段多長、players 參加的人
 *   round／rounds 第幾回合、scores 這回合交上來的成績、extra 這回合的題目、points 累積分數（每個人 0～100）
 * 階段：spin 拉霸 →（teams 看分組，newMini 給 showTeams 才有）→ ready 說明 → 各遊戲自己的階段 → collect 等晚到的成績 → （reveal 公布，再下一回合）→ result
 */

export const SPIN_MS = 5000; // 拉霸轉出是哪個小遊戲
const READY_MS = 15000; // 說明是一整段字的（賓果目前還是這種，還有拍顏色、抽數字）
/*
 * 說明頁每一步停多久，照大家讀完那句話要的時間（老闆 12/23，原本不管幾步都是 15 秒）：
 * 讀完（1.2 秒＋每個字 0.2 秒）和動畫演完一次再停 0.4 秒，取長的；newMini 給 showSteps 才用。
 * 動畫長度 12/23 在瀏覽器逐一量過，改了 steps.js 的動畫要重量；有「共 3 回合…」小字的，最後一步多 0.8 秒。
 * 句子在 locales 的 steps_{代號}，改了句子這裡要一起改。
 */
export const STEP_MS = {
  joker: [2800, 2800, 4400],
  count: [2800, 4300, 4400],
  spot: [2800, 4600, 3800],
  math: [2600, 2800, 4000],
  tap: [3000, 3000],
  react: [3800, 2800, 3600],
  seconds: [3200, 4600, 4200],
  chicken: [2800, 2800, 4400],
  minority: [2800, 2800, 3800],
  tug: [3000, 3200, 3600],
  relay: [2600, 2800, 3600],
  sync: [4300, 3000, 3800],
  draw: [2800, 3000, 3000],
};
const readyMs = (ev) => (ev.showSteps && STEP_MS[ev.type] ? STEP_MS[ev.type].reduce((a, b) => a + b, 0) : READY_MS);
export const TEAM_NAMES_MAX = 100; // 超過就不列名字、只寫幾隊幾人（賓果 app.js 的 MAX.teams 一致），不用停那麼久
export const TEAMS_BIG_MS = 6000;
export const TEAMS_MS = 9000; // 分組名單：說明之前先看隊員是誰（showTeams 才有，老闆 12/23）
export const GRACE_MS = 1500; // 時間到之後多等一下，讓手機把成績送上來
export const REVEAL_MS = 4500; // 公布答案，自動下一回合
const PLAY_MS = { tap: 10000, seconds: 20000, minority: 15000, draw: 15000, tug: 10000, relay: 45000 };
// 心裡讀秒（老闆 12/23）：三回合從 5～12 秒抽三個不一樣的，由低到高；只玩一回合的（賓果）固定 10 秒
const SECONDS_RANGE = [5, 12];
const SECONDS_ONE = 10;
const SECONDS_EXTRA_MS = 6000; // 過了目標再多等幾秒
const REACT_WAIT = [2000, 5000]; // 搶快按：等多久變綠燈（隨機）
const REACT_MS = 5000; // 變綠燈之後幾秒內要按
const HOLD_MS = 3000; // 膽小鬼：說明完給 3 秒按住，才點引信
const HOLD_MORE_MS = 4500; // 分三回合時要看清楚這次拿什麼
const BOOM_MS = 2200; // 爆炸演完才公布（老闆 12/23）
const FUSE = [5000, 12000]; // 引信多長（隨機，不公開）
const COLOR_MS = 35000; // 要走去找東西、拍、可以重拍
export const COVER_MS = 900; // 找鬼牌：蓋牌，之後才開始換
const LIGHT_MS = 2500; // 燈亮傳下去：沒按的人幾秒後自動傳
const LIGHT_AGAIN_MS = 800; // 剛剛已經漏過一次的人（可能離開了）：不要每圈都等他

const FULL = [30, 35, 35]; // 分三回合的小遊戲，每回合最高幾分

// 人太少玩不起來的：拔河每隊 3 人（老闆 12/09）、少數決只剩 2 人沒有少數（12/19）、傳燈要兩隊各 2 人
export const MINI_MIN = { tug: 6, minority: 3, relay: 4 };
export const miniFits = (type, count) => count >= (MINI_MIN[type] || 0);

export function shuffle(list, rand = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const int = (rand, min, max) => min + Math.floor(rand() * (max - min + 1));

/* ---------- 出題：看大螢幕、用手機選答案的四個 ---------- */

// 找鬼牌：換牌都是「兩個位置對調」。至少一半的動作碰到鬼牌，不然它一直沒動；不連續換同一對（看起來像沒換）
const JOKER = [
  { cards: 4, swaps: 6, step: 700 },
  { cards: 5, swaps: 9, step: 520 },
  { cards: 6, swaps: 13, step: 380 }, // 老闆 12/23：4 → 5 → 6 張
  { cards: 6, swaps: 9, step: 520 }, // 只玩一回合的（賓果）：6 張，換牌照第二回合的速度
];
export function jokerRound(index, rand = Math.random) {
  const { cards, swaps, step } = JOKER[index];
  const start = Math.floor(rand() * cards);
  let at = start;
  const moves = [];
  while (moves.length < swaps) {
    let a = Math.floor(rand() * cards);
    if (moves.length % 2 === 0) a = at;
    const b = Math.floor(rand() * cards);
    const last = moves[moves.length - 1];
    if (a === b || (last && last.includes(a) && last.includes(b))) continue;
    moves.push([a, b]);
    if (a === at) at = b;
    else if (b === at) at = a;
  }
  return { options: Array.from({ length: cards }, (_, i) => i + 1), answer: at, show: { start, moves, step, cover: COVER_MS } };
}

// 四個很接近的數字，答案的位置隨機
function nearNumbers(answer, spread, rand) {
  const wrong = new Set();
  for (const d of shuffle(spread, rand)) {
    if (wrong.size === 3) break;
    if (answer + d > 0) wrong.add(answer + d);
  }
  return [answer, ...wrong].sort((a, b) => a - b);
}

// 數數看：第一回合不動，後面兩回合會飄來飄去、越來越多。位置是舞台的百分比，伺服器決定好，大螢幕只負責畫
const COUNT_SETS = [['orange', 'apple', 'lemon', 'peach'], ['fish', 'octopus', 'crab', 'turtle'], ['chick', 'frog', 'pig', 'rabbit'],
  ['soccer', 'basketball', 'tennis', 'volleyball'], ['donut', 'cookie', 'icecream', 'cake'], ['car', 'taxi', 'bus', 'truck']]; // 都是 STICKERS 裡的代號
// 每一組配一個場景當底（圖在 stickers.js），順序跟上面一樣
export const COUNT_SCENES = ['table', 'sea', 'farm', 'court', 'cloth', 'parking'];
const COUNT = [{ target: [6, 9], decoys: 11, move: 0, ms: 4500 }, { target: [7, 11], decoys: 13, move: 26, ms: 6000 }, { target: [9, 14], decoys: 16, move: 60, ms: 6500 }];
export function countRound(index, rand = Math.random) {
  const { target, decoys, move, ms } = COUNT[index];
  const set = Math.floor(rand() * COUNT_SETS.length);
  const [icon, ...others] = shuffle(COUNT_SETS[set], rand);
  const n = int(rand, ...target);
  // 先排成格子再抖一下：同一個時間點不會整個疊在一起、數不到
  const cols = 8;
  const rows = 4;
  const cells = shuffle(Array.from({ length: cols * rows }, (_, i) => i), rand);
  const clamp = (v) => Math.round(Math.max(5, Math.min(95, v)) * 10) / 10;
  const place = (cell) => [clamp(((cell % cols) + 0.5 + (rand() - 0.5) * 0.4) * (100 / cols)), clamp((Math.floor(cell / cols) + 0.5 + (rand() - 0.5) * 0.4) * (100 / rows))];
  const ends = shuffle(cells, rand);
  const items = Array.from({ length: n + decoys }, (_, i) => {
    const from = place(cells[i]);
    const goal = place(ends[i]);
    const to = move ? from.map((v, k) => clamp(v + Math.max(-move, Math.min(move, goal[k] - v)))) : from;
    return { e: i < n ? icon : others[i % others.length], from, to };
  });
  const options = nearNumbers(n, [-3, -2, -1, 1, 2, 3], rand);
  return { ask: icon, options, answer: options.indexOf(n), show: { items: shuffle(items, rand), scene: COUNT_SCENES[set], ms } };
}

// 哪個出現過：亮幾秒就收起來，四個選項裡只有一個剛剛出現過
// 貼紙的圖在 stickers.js，場景也是
export const STICKERS = ['burger', 'cake', 'bulb', 'clock', 'mushroom', 'balloon', 'rocket', 'umbrella', 'cactus', 'icecream', 'gift', 'key', 'camera', 'fish', 'car', 'watermelon', 'donut', 'hat', 'cup', 'sunflower', 'boat', 'cat', 'bear', 'rabbit', 'frog', 'penguin', 'drum', 'sock',
  'orange', 'apple', 'lemon', 'peach', 'octopus', 'crab', 'turtle', 'chick', 'pig', 'soccer', 'basketball', 'tennis', 'volleyball', 'cookie', 'taxi', 'bus', 'truck'];
export const SCENES = ['park', 'beach', 'room', 'snow', 'city', 'space'];
// 貼紙隨便散開、不排隊（老闆 12/23），只保證不會互相蓋住：場景大約是 2×1，兩張至少隔 gap；太擠放不下就把間隔縮一點再試
function scatter(n, gap, rand) {
  for (let min = gap; ; min *= 0.97) {
    const at = [];
    for (let tries = 0; at.length < n && tries < 400; tries += 1) {
      const x = 0.2 + rand() * 1.6;
      const y = 0.2 + rand() * 0.6;
      if (at.every((q) => Math.hypot(q.x - x, q.y - y) >= min)) at.push({ x, y });
    }
    if (at.length === n) return at.map((q) => ({ x: Math.round(q.x * 500) / 10, y: Math.round(q.y * 1000) / 10, r: Math.round((rand() - 0.5) * 36) }));
  }
}
const SPOT = [{ n: 6, ms: 4000 }, { n: 9, ms: 4000 }, { n: 12, ms: 3500 }];
export function spotRound(index, rand = Math.random) {
  const { n, ms } = SPOT[index];
  const picks = shuffle(STICKERS, rand);
  const items = picks.slice(0, n);
  const hit = items[Math.floor(rand() * n)];
  const options = shuffle([hit, ...picks.slice(n, n + 3)], rand);
  const at = scatter(n, n > 6 ? 0.3 : 0.44, rand);
  return { options, answer: options.indexOf(hit), show: { items, at, scene: SCENES[int(rand, 0, SCENES.length - 1)], ms } };
}

// 心算：第一題是加法或九九乘法（賓果只用這一題），第二題兩位數乘一位數，第三題再加一個數
export function mathQuestion(rand = Math.random, level = 0) {
  let a;
  let b;
  let op;
  let answer;
  let text;
  let deltas;
  if (level === 0) {
    const mul = rand() < 0.5;
    a = mul ? int(rand, 2, 9) : int(rand, 6, 49);
    b = mul ? int(rand, 2, 9) : int(rand, 6, 49);
    op = mul ? '×' : '+';
    answer = mul ? a * b : a + b;
    deltas = mul ? [-a, a, -b, b, -1, 1, 2, -2, 10, -10] : [-10, 10, -1, 1, -2, 2, 9, -9, 11, -11];
  } else {
    a = int(rand, 12, 29);
    b = int(rand, 3, 9);
    op = '×';
    const c = level > 1 ? int(rand, 6, 39) : 0;
    answer = a * b + c;
    if (c) text = `${a} × ${b} + ${c}`;
    deltas = [-10, 10, -b, b, -2, 2, 20, -20, 1, -1];
  }
  const wrong = new Set();
  for (const d of shuffle(deltas, rand)) {
    if (wrong.size === 3) break;
    if (d && answer + d > 0) wrong.add(answer + d);
  }
  const options = shuffle([answer, ...wrong], rand);
  return { a, b, op, text: text || `${a} ${op} ${b}`, options, answer: options.indexOf(answer) };
}

const ANSWER_MS = { joker: 8000, count: 8000, spot: 8000 };
const MATH_MS = [10000, 13000, 16000];
const QUIZ = {
  joker: (i, rand) => jokerRound(i, rand),
  count: (i, rand) => countRound(i, rand),
  spot: (i, rand) => spotRound(i, rand),
  math: (i, rand) => mathQuestion(rand, i),
};
export const isQuiz = (type) => type in QUIZ;
// 只玩一回合的（賓果）出中間那級的題目：第一級太簡單，大家都對就只是比手速。心算照舊出第一級
const levelOf = (ev) => (ev.rounds > 1 || ev.type === 'math' ? ev.round : ev.type === 'joker' ? 3 : 1);
// 只玩一回合也要先公布答案的（心算在結果頁上寫答案、其他的看成績就懂）
const REVEAL_ONE = ['joker', 'count', 'spot', 'sync'];
const answerMs = (ev) => (ev.type === 'math' ? MATH_MS[ev.round] : ANSWER_MS[ev.type]);

/* ---------- 全隊同拍：看前四拍抓速度，第 8 拍全隊一起按 ---------- */

const SYNC = [700, 600, 480]; // 一拍幾毫秒，一回合比一回合快
export const SYNC_LEAD = 1200; // 開始前先安靜一下
export const SYNC_HIT = 8; // 第幾拍要按
export const SYNC_SHOWN = 4; // 看得到、聽得到的前幾拍
const SYNC_TOL = 500; // 差半秒以上就 0 分

/* ---------- 分隊：每次重新分，隊友會換 ---------- */

export function makeTeams(players, count, rand = Math.random) {
  return Object.fromEntries(shuffle(players, rand).map((id, i) => [id, i % count]));
}
const teamCount = (n) => (n >= 24 ? 4 : n >= 12 ? 3 : 2);
/*
 * 大房間（超過 40 人，老闆 2026-12-30）：隊伍多一點，每隊才不會幾十上百人。41～100 人 4 隊、更多 8 隊。
 * 拔河兩隊一場同時拉（0 對 1、2 對 3…），每場贏的隊各取點最多的前幾名；傳燈一個人只傳一次。
 */
export const BIG_ROOM = 40;
const bigTeams = (n) => (n > 100 ? 8 : 4);
const RELAY_BIG_MS = 60000;
const teamList = (teams) => Object.entries(teams).reduce((out, [id, team]) => { (out[team] = out[team] || []).push(id); return out; }, []);

/* ---------- 拍顏色 ---------- */

export const COLORS = [
  { id: 'red', hex: '#d23b30' },
  { id: 'orange', hex: '#ee8527' },
  { id: 'yellow', hex: '#f2c62f' },
  { id: 'green', hex: '#3f9a52' },
  { id: 'blue', hex: '#2f6cc4' },
  { id: 'purple', hex: '#8059b8' },
  { id: 'pink', hex: '#ef94b0' },
  { id: 'brown', hex: '#87572f' },
];
export const PALETTE_CAP = 80; // 沒開相機、用調的：調色盤太好對準，最高 80 分

export function cleanHex(value) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null;
}

function lab(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92;
  });
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
  const y = f(r * 0.2126 + g * 0.7152 + b * 0.0722);
  const z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

// 像不像：0～100。明暗只算四成（室內燈光、自動曝光會讓亮度跑掉），主要看色相和鮮豔程度
export function colorMatch(target, shot) {
  const a = lab(target);
  const b = lab(shot);
  const d = Math.hypot(0.4 * (a[0] - b[0]), a[1] - b[1], a[2] - b[2]);
  return Math.round(100 * Math.exp(-((d / 42) ** 2)));
}

/* ---------- 流程 ---------- */

// rounds 不給就照預設：看螢幕選答案的、同拍、讀秒、膽小鬼玩三回合，其他一次定勝負。賓果的心算只出一題，傳 1
export function newMini(type, players, { rounds, now = Date.now(), ...rest } = {}) {
  return {
    type, players, stage: 'spin', at: now + SPIN_MS, ms: SPIN_MS,
    round: 0, rounds: rounds || (isQuiz(type) || ['sync', 'seconds', 'chicken', 'minority'].includes(type) ? 3 : 1),
    scores: {}, extra: {}, points: {}, ...rest,
  };
}

// 時間到（或主持人按開始）：往下走一步，直接改 ev。走到 result 就結束，之後怎麼發獎由各遊戲決定
export function advanceMini(ev, now = Date.now(), rand = Math.random) {
  const go = (stage, ms) => {
    ev.stage = stage;
    ev.ms = ms || null;
    ev.at = ms ? now + ms : null;
  };
  switch (ev.stage) {
    case 'spin':
      // 分隊先分好，說明那頁手機就看得到自己是哪一隊
      {
        const n = ev.players.length;
        const big = n > BIG_ROOM;
        if (ev.type === 'tug') ev.extra.teams = makeTeams(ev.players, big ? bigTeams(n) : 2, rand);
        if (ev.type === 'relay') ev.extra.teams = makeTeams(ev.players, big ? bigTeams(n) : teamCount(n), rand);
        if (ev.type === 'sync') ev.extra.teams = makeTeams(ev.players, teamCount(n), rand);
      }
      if (ev.type === 'minority') ev.extra.q = Math.floor(rand() * 1000);
      if (ev.type === 'draw') ev.extra.pool = shuffle(Array.from({ length: 999 }, (_, i) => i + 1), rand);
      return ev.showTeams && ev.extra.teams ? go('teams', ev.players.length > TEAM_NAMES_MAX ? TEAMS_BIG_MS : TEAMS_MS) : go('ready', readyMs(ev));
    case 'teams':
      return go('ready', readyMs(ev));
    case 'ready':
      return startRound(ev, go, now, rand);
    case 'show':
      if (ev.type === 'joker') return go('shuffle', COVER_MS + ev.extra.show.moves.length * ev.extra.show.step + 300);
      return go('answer', answerMs(ev));
    case 'shuffle':
      return go('answer', answerMs(ev));
    case 'wait':
      return go('go', REACT_MS);
    case 'hold':
      ev.extra.fuse = FUSE[0] + Math.floor(rand() * (FUSE[1] - FUSE[0]));
      return go('fuse', ev.extra.fuse);
    case 'play':
    case 'answer':
    case 'go':
    case 'fuse':
    case 'shoot':
    case 'beat':
      if (ev.type === 'draw') {
        ev.extra.auto = [];
        for (const id of ev.players) if (!(id in ev.scores)) { ev.scores[id] = ev.extra.pool.pop(); ev.extra.auto.push(id); }
      }
      return go('collect', ev.type === 'chicken' ? BOOM_MS : GRACE_MS);
    case 'collect': {
      const got = roundPoints(ev);
      ev.extra.got = got;
      for (const id of ev.players) ev.points[id] = (ev.points[id] || 0) + (got[id] || 0);
      return ev.rounds > 1 || REVEAL_ONE.includes(ev.type) ? go('reveal', REVEAL_MS) : go('result');
    }
    case 'reveal':
      if (ev.round + 1 >= ev.rounds) return go('result');
      ev.round += 1;
      return startRound(ev, go, now, rand);
    default:
  }
}

/*
 * 數數看、哪個出現過：要記的那塊先蓋著小布幕，停一下再拉開，不要說明一完就馬上開始記（老闆 12/23）。
 * 第一回合停久一點；拉開要 0.6 秒，記的時間從拉開一半開始算，不會變少。
 */
export const curtainMs = (round) => (round ? 1300 : 2000);
const CURTAIN_OPEN_MS = 300;

function startRound(ev, go, now, rand) {
  ev.startedAt = now;
  ev.scores = {};
  if (isQuiz(ev.type)) {
    // 同一局的三回合不要抽到同一個場景
    const seen = ev.scenes || [];
    for (let i = 0; i < 40; i += 1) {
      ev.extra = QUIZ[ev.type](levelOf(ev), rand);
      if (!ev.extra.show || !seen.includes(ev.extra.show.scene)) break;
    }
    if (ev.extra.show && ev.extra.show.scene) ev.scenes = [...seen, ev.extra.show.scene];
    if (ev.type === 'math') return go('answer', answerMs(ev));
    if (ev.type === 'joker') return go('show', 3500);
    ev.extra.show.wait = curtainMs(ev.round);
    return go('show', ev.extra.show.wait + CURTAIN_OPEN_MS + ev.extra.show.ms);
  }
  switch (ev.type) {
    case 'react':
      return go('wait', int(rand, ...REACT_WAIT));
    case 'chicken':
      return go('hold', ev.rounds > 1 ? HOLD_MORE_MS : HOLD_MS);
    case 'color':
      ev.extra.color = COLORS[Math.floor(rand() * COLORS.length)];
      return go('shoot', COLOR_MS);
    case 'minority':
      if (ev.round) ev.extra.q += 1; // 三題接著出，不會重複
      return go('play', PLAY_MS.minority);
    case 'sync':
      ev.extra.p = SYNC[levelOf(ev)];
      return go('beat', SYNC_LEAD + SYNC_HIT * ev.extra.p + SYNC_TOL);
    case 'seconds':
      if (ev.rounds > 1 && !ev.targets) {
        const all = Array.from({ length: SECONDS_RANGE[1] - SECONDS_RANGE[0] + 1 }, (_, i) => SECONDS_RANGE[0] + i);
        ev.targets = shuffle(all, rand).slice(0, ev.rounds).sort((a, b) => a - b);
      }
      ev.extra.target = ev.targets ? ev.targets[ev.round] : SECONDS_ONE;
      return go('play', ev.targets ? ev.extra.target * 1000 + SECONDS_EXTRA_MS : PLAY_MS.seconds);
    case 'relay': {
      const lists = teamList(ev.extra.teams);
      const big = ev.players.length > BIG_ROOM;
      ev.extra.goal = Math.max(8, (big ? 1 : 2) * Math.max(...lists.map((l) => l.length)));
      ev.extra.missed = {};
      ev.extra.react = {}; // 每個人每次「燈亮到按下去」花幾毫秒
      ev.extra.lights = lists.map((l) => ({ n: 0, queue: shuffle(l, rand), holder: null, since: now, done: null }));
      ev.extra.lights.forEach((light, team) => nextHolder(ev, team, now, rand));
      return go('play', big ? RELAY_BIG_MS : PLAY_MS.relay);
    }
    default:
      return go('play', PLAY_MS[ev.type]);
  }
}

/* ---------- 燈亮傳下去：每隊一盞燈，亮到誰誰就按，先傳完的隊贏 ---------- */

function nextHolder(ev, team, now, rand) {
  const light = ev.extra.lights[team];
  if (!light.queue.length) {
    const members = Object.keys(ev.extra.teams).filter((id) => ev.extra.teams[id] === team);
    light.queue = shuffle(members, rand);
    // 換一輪的時候不要馬上又是同一個人
    if (members.length > 1 && light.queue[0] === light.holder) light.queue.push(light.queue.shift());
  }
  light.holder = light.queue.shift();
  light.since = now;
}

function pass(ev, team, now, rand) {
  const light = ev.extra.lights[team];
  light.n += 1;
  if (light.n >= ev.extra.goal) {
    light.done = now - ev.startedAt;
    light.holder = null;
  } else nextHolder(ev, team, now, rand);
}

const lightDue = (ev, light) => light.since + (ev.extra.missed[light.holder] ? LIGHT_AGAIN_MS : LIGHT_MS);

// 除了 at 之外還要在什麼時候醒來：有人一直沒按，要自動傳下去。room.js 設鬧鐘時一起算進去
export function miniTickAt(ev) {
  if (ev.type !== 'relay' || ev.stage !== 'play') return null;
  const due = ev.extra.lights.filter((l) => l.holder).map((l) => lightDue(ev, l));
  return due.length ? Math.min(...due) : null;
}

// 回傳有沒有變
export function tickMini(ev, now = Date.now(), rand = Math.random) {
  if (ev.type !== 'relay' || ev.stage !== 'play') return false;
  let changed = false;
  ev.extra.lights.forEach((light, team) => {
    if (!light.holder || lightDue(ev, light) > now + 30) return;
    ev.extra.missed[light.holder] = true;
    (ev.extra.react[light.holder] ||= []).push(LIGHT_MS); // 沒按到的算最慢
    pass(ev, team, now, rand);
    changed = true;
  });
  if (changed && ev.extra.lights.every((l) => l.done)) advanceMini(ev, now, rand);
  return changed;
}

/* ---------- 收成績 ---------- */

const ONE_SHOT = ['react', 'seconds', 'minority', 'draw', 'chicken', 'color', 'sync', 'joker', 'count', 'spot', 'math'];
const OPEN = ['play', 'answer', 'wait', 'go', 'hold', 'fuse', 'shoot', 'beat', 'collect'];

/*
 * 手機送來的東西，回傳 '' 不收、'saved' 收了、'taps' 狂點途中（room.js 只轉給大螢幕，不存）、'live' 收了但很頻繁（拔河、傳燈：room.js 自己決定多久廣播一次）。
 *   狂點 v 點幾下（時間到交一次）、拔河 n 這段時間多點幾下（一直送）、搶快按 v 幾毫秒（-1 太早按）、讀秒 v 毫秒、
 *   少數決 v 0/1、抽數字按一下、膽小鬼 v 放開的毫秒（-1 沒按住）、選答案的 { pick, ms }、拍顏色 { hex, palette }、
 *   同拍 v 開始後幾毫秒按的、傳燈按一下
 */
// 狂點途中送來的「又點了幾下」
export const tapsOf = (msg) => Math.max(0, Math.min(Number(msg.n) | 0, 12));

export function submitMini(ev, id, msg, now = Date.now(), rand = Math.random) {
  if (!ev.players.includes(id) || !OPEN.includes(ev.stage)) return '';
  if (msg.round != null && msg.round !== ev.round) return ''; // 上一回合晚到的
  const v = Number(msg.v);
  const s = ev.scores;
  if (ev.type === 'tug') {
    const n = Math.max(0, Math.min(Number(msg.n) | 0, 40));
    if (!n) return '';
    s[id] = (s[id] || 0) + n;
    return 'live';
  }
  if (ev.type === 'relay') {
    const team = ev.extra.teams[id];
    if (ev.stage !== 'play' || ev.extra.lights[team].holder !== id) return '';
    delete ev.extra.missed[id];
    // 手機自己量的（不含網路延遲），不能比伺服器看到的還久；沒送就用伺服器的
    const waited = Math.min(LIGHT_MS, now - ev.extra.lights[team].since);
    (ev.extra.react[id] ||= []).push(v > 0 ? Math.max(Math.min(80, waited), Math.min(v, waited)) : waited);
    ev.extra.pressed = { ...ev.extra.pressed, [id]: true };
    pass(ev, team, now, rand);
    if (ev.extra.lights.every((l) => l.done)) advanceMini(ev, now, rand);
    return 'live';
  }
  if (ev.type === 'tap') {
    if (msg.v == null) return ev.stage === 'play' && tapsOf(msg) ? 'taps' : ''; // 點的當下：只給大螢幕跳 +1，不算成績
    if (!(v >= 0) || !Number.isFinite(v)) return '';
    s[id] = Math.max(s[id] || 0, Math.min(v, 300));
    return 'saved';
  }
  if (id in s) return ''; // 交了就不能改
  const range = (max) => (Number.isFinite(v) ? Math.max(0, Math.min(v, max)) : null);
  let value = null;
  if (isQuiz(ev.type)) {
    const pick = Number(msg.pick);
    const limit = answerMs(ev);
    if (['answer', 'collect'].includes(ev.stage) && Number.isInteger(pick) && pick >= 0 && pick < ev.extra.options.length) {
      const ms = Number(msg.ms);
      value = { pick, ms: Number.isFinite(ms) && ms >= 0 ? Math.min(ms, limit) : limit };
    }
  } else if (ev.type === 'react') value = ev.stage === 'wait' || v < 0 ? -1 : range(9999); // 還沒變綠燈就按：出局
  else if (ev.type === 'seconds') value = v > 0 ? range(60000) : null;
  else if (ev.type === 'minority') value = v === 0 || v === 1 ? v : null;
  else if (ev.type === 'draw') value = ev.stage === 'play' ? ev.extra.pool.pop() : null;
  else if (ev.type === 'chicken') value = ev.stage === 'hold' || !Number.isFinite(v) || v < 0 ? -1 : range(60000);
  else if (ev.type === 'sync') value = range(20000);
  else if (ev.type === 'color') {
    const hex = cleanHex(msg.hex);
    if (hex) value = { hex, palette: !!msg.palette };
  }
  if (value == null) return '';
  s[id] = value;
  return 'saved';
}

// 交了就不能改的遊戲，還在等的人（ids）都交了就不用等倒數（老闆 12/09）
export function miniAllIn(ev, ids) {
  return ONE_SHOT.includes(ev.type) && OPEN.includes(ev.stage) && ev.stage !== 'collect' && ev.players.filter((id) => ids.includes(id)).every((id) => id in ev.scores);
}

/* ---------- 算分：每個小遊戲最高 100 分（分數換獎的遊戲用） ---------- */

// 答對才有分：越快越多，最快滿分、最慢半分
export function speedPoints(ms, limit, full) {
  const rest = 1 - Math.min(Math.max(ms, 0), limit) / limit;
  return Math.round(full * (0.5 + 0.5 * rest));
}

export function roundPoints(ev) {
  const { type, scores, extra } = ev;
  const full = ev.rounds > 1 ? FULL[ev.round] : 100;
  const ids = Object.keys(scores).filter((id) => ev.players.includes(id));
  const by = (fn) => Object.fromEntries(ids.map((id) => [id, Math.round(Math.max(0, Math.min(full, fn(scores[id], id))))]));
  if (isQuiz(type)) return by((s) => (s.pick === extra.answer ? speedPoints(s.ms, answerMs(ev), full) : 0));
  const most = Math.max(1, ...ids.map((id) => Number(scores[id]) || 0));
  switch (type) {
    case 'tap':
      return by((n) => (100 * n) / most);
    case 'react': // 0.25 秒以內滿分，每慢 0.1 秒少 10 分，有按到至少 20 分
      return by((ms) => (ms < 0 ? 0 : Math.max(20, 100 - (ms - 250) / 10)));
    case 'seconds': { // 差目標的 35% 就 0 分（10 秒差 0.1 秒約少 3 分），秒數短的要比較準
      const goal = (extra.target || SECONDS_ONE) * 1000;
      return by((ms) => full * (1 - Math.abs(ms - goal) / (goal * 0.35)));
    }
    case 'chicken': // 撐到爆炸前越後面越高，被炸到、沒按住 0 分
      return by((ms) => (ms < 0 || ms >= extra.fuse ? 0 : (full * ms) / extra.fuse));
    case 'minority': {
      // 人少的那邊滿分；一樣多兩邊都拿一半；大家都選同一邊就沒有少數，都 0 分
      const votes = [0, 1].map((v) => ids.filter((id) => scores[id] === v).length);
      if (!votes[0] || !votes[1]) return by(() => 0);
      if (votes[0] === votes[1]) return by(() => full / 2);
      const few = votes[0] < votes[1] ? 0 : 1;
      return by((s) => (s === few ? full : 0));
    }
    case 'draw':
      return by((n) => (100 * n) / 999);
    case 'color':
      return by((s) => { const m = colorMatch(extra.color.hex, s.hex); return s.palette ? Math.min(m, PALETTE_CAP) : m; });
    case 'tug': { // 贏的隊 60 分起，其他照自己點多少；平手兩隊都算贏
      const sums = tugSums(ev);
      return by((n, id) => (n ? (sums[extra.teams[id]] >= sums[extra.teams[id] ^ 1] ? 60 : 0) + (40 * n) / most : 0));
    }
    case 'relay': { // 六成看隊伍（第一隊 60、42、30、24；時間到沒傳完的看傳了多少）、四成看自己按得多快：全場最快的 40 分（老闆 12/23）
      const order = extra.lights.map((l, team) => ({ team, ...l })).filter((l) => l.done != null).sort((a, b) => a.done - b.done).map((l) => l.team);
      const team = extra.lights.map((l, i) => (order.includes(i) ? ([100, 70, 50, 40][order.indexOf(i)] ?? 38) : Math.round((35 * l.n) / extra.goal)));
      const avg = relayReact(ev);
      const best = Math.min(...Object.keys(avg).filter((id) => extra.pressed?.[id]).map((id) => avg[id]));
      // 燈有亮到他、但一次都沒按的 0 分
      return Object.fromEntries(ev.players.map((id) => [id, avg[id] && !extra.pressed?.[id] ? 0 : Math.round(0.6 * team[extra.teams[id]] + (avg[id] ? (40 * best) / avg[id] : 0))]));
    }
    case 'sync': { // 一半看自己準不準，一半看全隊平均
      const own = Object.fromEntries(ev.players.map((id) => [id, id in scores ? Math.max(0, 1 - Math.abs(syncOffset(ev, id)) / SYNC_TOL) : 0]));
      const avg = teamList(extra.teams).map((l) => l.reduce((n, id) => n + own[id], 0) / l.length);
      return by((_, id) => full * (0.5 * own[id] + 0.5 * avg[extra.teams[id]]));
    }
    default:
      return {};
  }
}

const syncOffset = (ev, id) => Math.round(ev.scores[id] - (SYNC_LEAD + (SYNC_HIT - 1) * ev.extra.p));
// 傳燈：每個人平均幾毫秒按下去
const relayReact = (ev) => Object.fromEntries(Object.entries(ev.extra.react || {}).map(([id, l]) => [id, Math.max(1, Math.round(l.reduce((a, b) => a + b, 0) / l.length))]));
function tugSums(ev) {
  const sums = Array(Math.max(2, ...Object.values(ev.extra.teams || {}).map((t) => t + 1))).fill(0);
  for (const id of ev.players) if (ev.extra.teams && ev.extra.teams[id] != null) sums[ev.extra.teams[id]] += ev.scores[id] || 0;
  return sums;
}

/* ---------- 排名次（贏家拿獎的遊戲用，像賓果） ---------- */

/*
 * 回傳 { ranking: [id…], out: [id…] }。沒成績、出局的人排在 out（不會贏）。同分隨機（先洗一次再穩定排序）。
 * extra：fuse、answer、teams，和分回合遊戲的 points
 */
export function rankMini(type, players, scores, extra = {}, rand = Math.random) {
  const ids = shuffle(players, rand);
  const has = (id) => scores[id] !== undefined && scores[id] !== null;
  const sortBy = (list, key) => list.slice().sort((x, y) => key(x) - key(y));
  let ranking = [];
  switch (type) {
    case 'tap': // 點最多下
      ranking = sortBy(ids.filter((id) => has(id) && scores[id] > 0), (id) => -scores[id]);
      break;
    case 'react': // 最快（ms），太早按是 -1 出局
      ranking = sortBy(ids.filter((id) => has(id) && scores[id] >= 0), (id) => scores[id]);
      break;
    case 'seconds': // 最接近 10 秒
      ranking = sortBy(ids.filter((id) => has(id) && scores[id] > 0), (id) => Math.abs(scores[id] - SECONDS_ONE * 1000));
      break;
    case 'draw': // 抽到的數字最大（沒按的人結束時系統幫抽，所以人人都有）
      ranking = sortBy(ids.filter(has), (id) => -scores[id]);
      break;
    case 'chicken': // 爆炸前最後放開的；沒放開（被炸）或一開始沒按住是出局
      ranking = sortBy(ids.filter((id) => has(id) && scores[id] >= 0 && scores[id] < extra.fuse), (id) => -scores[id]);
      break;
    case 'minority': { // 選少數那邊的人，順序隨機
      const a = ids.filter((id) => scores[id] === 0);
      const b = ids.filter((id) => scores[id] === 1);
      // 一樣多就隨機挑一邊（老闆 12/09）；有一邊沒人選就沒有人贏（老闆 12/10）
      const side = !a.length || !b.length ? [] : a.length < b.length ? a : b.length < a.length ? b : rand() < 0.5 ? a : b;
      ranking = shuffle(side, rand);
      break;
    }
    case 'tug': { // 贏的那隊，隊上照自己點的次數排。同時好幾場的話，各場贏的隊輪流取：每隊第 1 名、每隊第 2 名……
      const team = extra.teams || {};
      const sum = (t) => ids.filter((id) => team[id] === t).reduce((s, id) => s + (scores[id] || 0), 0);
      const lists = [];
      for (let t = 0; t <= Math.max(1, ...ids.map((id) => team[id] ?? 0)); t += 2) {
        const [a, b] = [sum(t), sum(t + 1)];
        const win = a === b ? (rand() < 0.5 ? t : t + 1) : a > b ? t : t + 1;
        lists.push(sortBy(ids.filter((id) => team[id] === win), (id) => -(scores[id] || 0)));
      }
      for (let i = 0; i < Math.max(...lists.map((l) => l.length)); i += 1) for (const l of lists) if (l[i] != null) ranking.push(l[i]);
      break;
    }
    case 'relay': // 先傳完的隊贏（時間到都沒傳完就看誰傳得多），隊裡照自己平均多快按，都沒按過的不算
    case 'sync': { // 平均最準的隊贏，隊裡照自己多準
      const { teams, lights, own } = extra; // own：每個人的成績，越小越好；沒按的沒有
      const part = {};
      for (const id of ids) (part[teams[id]] ||= []).push(id);
      const key = (t) => (lights ? (lights[t].done ?? 1e9 - lights[t].n) : part[t].reduce((n, id) => n + Math.min(own[id] ?? SYNC_TOL, SYNC_TOL), 0) / part[t].length);
      const win = sortBy(shuffle(Object.keys(part), rand).filter((t) => part[t].some((id) => own[id] != null)), key)[0];
      if (win != null) ranking = sortBy(part[win].filter((id) => own[id] != null), (id) => own[id]);
      break;
    }
    default:
      if (isQuiz(type) && !extra.points) ranking = sortBy(ids.filter((id) => has(id) && scores[id].pick === extra.answer), (id) => scores[id].ms); // 只出一題：答對的照快慢
      else ranking = sortBy(ids.filter((id) => extra.points && extra.points[id] > 0), (id) => -extra.points[id]);
  }
  return { ranking, out: ids.filter((id) => !ranking.includes(id)) };
}

// 傳燈、同拍的個人成績：平均幾毫秒按、差幾毫秒。沒按過的不放
function ownScores(ev) {
  if (ev.type === 'relay') return Object.fromEntries(Object.entries(relayReact(ev)).filter(([id]) => ev.extra.pressed?.[id]));
  if (ev.type === 'sync') return Object.fromEntries(Object.keys(ev.scores).map((id) => [id, Math.abs(syncOffset(ev, id))]));
  return null;
}

export function rankOf(ev, players, rand = Math.random) {
  return rankMini(ev.type, players, ev.scores, {
    fuse: ev.extra.fuse, answer: ev.extra.answer, teams: ev.extra.teams, points: ev.rounds > 1 || !isQuiz(ev.type) ? ev.points : null,
    lights: ev.extra.lights, own: ownScores(ev),
  }, rand);
}

/* ---------- 送出去的狀態 ---------- */

// 大家都看得到的。答案、誰拿著什麼成績，到公布才放進來
export function miniPublic(ev, now = Date.now()) {
  const { type, stage, extra } = ev;
  const over = stage === 'result' || stage === 'pick' || stage === 'done'; // pick、done 是賓果發格子的階段
  const e = {
    type, stage, seq: ev.seq, round: ev.round, rounds: ev.rounds, ms: ev.ms,
    left: ev.at ? Math.max(0, ev.at - now) : null,
    players: ev.players, submitted: Object.keys(ev.scores).length,
  };
  if (['spin', 'teams', 'ready'].includes(stage)) {
    if (extra.teams) e.teams = extra.teams;
    if (stage === 'ready' && ev.showSteps && STEP_MS[type]) e.steps = STEP_MS[type];
    return e;
  }
  if (isQuiz(type)) {
    if (type === 'joker') e.cards = extra.options.length;
    if (type === 'count') e.ask = extra.ask;
    if (!['show', 'shuffle'].includes(stage)) {
      e.options = extra.options;
      if (type === 'math') e.text = extra.text;
    }
    if (stage === 'reveal' || over) {
      e.answer = extra.answer;
      e.correct = Object.keys(ev.scores).filter((id) => ev.scores[id].pick === extra.answer);
    }
  }
  if (stage === 'reveal') e.got = extra.got; // 這回合每個人加幾分，玩家欄跳加分貼紙用
  if (extra.teams) e.teams = extra.teams;
  if (type === 'tug') e.tug = tugSums(ev);
  if (type === 'relay') Object.assign(e, relayPublic(ev), over ? { react: relayReact(ev) } : null);
  if (type === 'minority') {
    e.q = extra.q;
    if (stage === 'reveal') e.picks = ev.scores;
    if (over || stage === 'reveal') e.votes = [0, 1].map((v) => Object.values(ev.scores).filter((x) => x === v).length);
  }
  if (type === 'chicken' && (over || stage === 'reveal')) {
    e.fuse = extra.fuse;
    if (stage === 'reveal') e.times = ev.scores;
  }
  if (type === 'seconds') {
    e.target = extra.target;
    if (stage === 'reveal') e.times = ev.scores;
  }
  if (type === 'sync') {
    e.p = extra.p;
    if (stage === 'reveal' || over) e.hits = Object.fromEntries(Object.keys(ev.scores).map((id) => [id, syncOffset(ev, id)]));
  }
  if (type === 'draw' && over) e.nums = ev.scores; // 每個人抽到幾號
  if (type === 'color') {
    e.color = extra.color;
    if (over) e.shots = ev.scores;
  }
  return e;
}

// 傳燈一直在變，room.js 只送這一小塊
export function relayPublic(ev) {
  return { goal: ev.extra.goal, lights: ev.extra.lights.map(({ n, holder, done }) => ({ n, holder, done })) };
}

// 只給大螢幕的：題目內容（鬼牌怎麼換、要數的東西、出現過的東西），手機不會先知道
export function miniHost(ev) {
  return ev.extra.show && !['spin', 'teams', 'ready'].includes(ev.stage) ? ev.extra.show : null;
}

// 只給那支手機的
export function miniYou(ev, id) {
  if (!ev.players.includes(id)) return null;
  return {
    in: true,
    score: ev.scores[id] ?? null,
    team: ev.extra.teams ? ev.extra.teams[id] ?? null : null,
    auto: !!(ev.extra.auto && ev.extra.auto.includes(id)),
    got: ev.extra.got ? ev.extra.got[id] || 0 : null, // 這回合得幾分
  };
}
