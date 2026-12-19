/*
 * 尾牙賓果不碰 Durable Object 的規則（老闆 2026-12-08 定案，來龍去脈在記憶 yearend-bingo-plan.md）：
 *   號碼 1～75、5×5 **沒有免費格**，第 1 欄 1～15、第 2 欄 16～30……（跟實體賓果卡一樣，開到幾號就知道看哪一欄）
 *   12 條線（橫 5、直 5、斜 2），連成幾條才能喊賓果是開房設定（1～3 條，預設 2，老闆 12/09）；一人只拿一個獎
 *   玩法：special（預設，有特殊球和小遊戲）／normal（一般，只開球）
 *   每 5 顆號碼球一場小遊戲（贏家 1/8 人數、最少 1 人，自選一格），每 6 顆一顆特殊球
 * 格子狀態：0 沒蓋、1 蓋了、-1 被炸彈炸掉（不能再用號碼蓋，只能靠送的格子補回來）
 */

export const NUMBERS = 75;
export const SIZE = 5;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 50; // 免費版上限，跟幸福賓果、快問快答一樣（老闆 12/08）
export const DEFAULT_MAX_PLAYERS = 30;
export const MINI_EVERY = 5; // 每 5 顆號碼球一場小遊戲
// 特殊球：隔 6～8 顆號碼球隨機掉一顆，不預告（老闆 12/09：不要讓大家知道幾球會有）
export const SPECIAL_GAP = [6, 8];
export function nextSpecialGap(rand = Math.random) {
  return SPECIAL_GAP[0] + Math.floor(rand() * (SPECIAL_GAP[1] - SPECIAL_GAP[0] + 1));
}
export const WIN_RATIO = 1 / 8; // 小遊戲贏家：人數的 1/8（模擬過：30 人局約 8 分鐘出第一個連線）

export const MINIS = ['tap', 'react', 'seconds', 'minority', 'draw', 'chicken', 'math', 'tug'];
// 人太少玩不起來的小遊戲：拔河要分兩隊、每隊 3 人；少數決只剩 2 人一定是 1 比 1 或沒有少數（老闆 12/19）
export const MINI_MIN = { tug: 6, minority: 3 };
export const miniFits = (type, count) => count >= (MINI_MIN[type] || 0);
// 同時連線的對決：要排得出完整名次、兩個人也能玩（少數決、拔河不行）
export const DUEL_MINIS = ['tap', 'react', 'seconds', 'draw', 'chicken', 'math'];
// 加碼球 12/09 拿掉（老闆：不要設加碼）；救援球、聽牌炸彈 12/09 加入
// 隨機炸一個人的 bomb 12/09 拿掉，只留聽牌的人才會被炸的那顆（改叫「炸彈球」）
// 紅色那顆 12/09 改成洗牌球 shuffle：還沒開出的號碼重抽
export const SPECIALS = ['lucky', 'shuffle', 'swap', 'boss', 'rescue', 'nearbomb'];
export const LINE_OPTIONS = [1, 2, 3];
export const DEFAULT_LINES = 2;

export function cleanSettings(value) {
  const v = value || {};
  return {
    prizes: cleanPrizes(v.prizes),
    mode: v.mode === 'normal' ? 'normal' : 'special',
    lines: LINE_OPTIONS.includes(Number(v.lines)) ? Number(v.lines) : DEFAULT_LINES,
  };
}

export const LINES = (() => {
  const lines = [];
  for (let i = 0; i < SIZE; i += 1) {
    lines.push([0, 1, 2, 3, 4].map((j) => i * SIZE + j)); // 橫
    lines.push([0, 1, 2, 3, 4].map((j) => j * SIZE + i)); // 直
  }
  lines.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  return lines;
})();

export function shuffle(list, rand = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function cleanMaxPlayers(value) {
  const n = Number(value);
  if (!Number.isInteger(n)) return DEFAULT_MAX_PLAYERS;
  return Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, n));
}

export function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}

// 一張卡：25 個號碼照列排（第 r 列第 c 欄 = index r*5+c），每一欄從自己的 15 個號碼抽 5 個、由小到大
export function makeCard(rand = Math.random) {
  const cols = [];
  for (let c = 0; c < SIZE; c += 1) {
    const pool = Array.from({ length: 15 }, (_, i) => c * 15 + i + 1);
    cols.push(shuffle(pool, rand).slice(0, SIZE).sort((a, b) => a - b));
  }
  const nums = [];
  for (let r = 0; r < SIZE; r += 1) for (let c = 0; c < SIZE; c += 1) nums.push(cols[c][r]);
  return { nums, marks: new Array(SIZE * SIZE).fill(0) };
}

export const columnOf = (n) => Math.floor((n - 1) / 15);

// 洗牌球：卡上還沒開出的號碼，在同一欄（B 1–15、I 16–30…）重抽還沒開出的號碼；已開出的格子（蓋了沒蓋都一樣）不動
export function reshuffleCard(card, called, rand = Math.random) {
  const done = new Set(called);
  for (let c = 0; c < SIZE; c += 1) {
    const cells = [];
    // 已經蓋章的格子不洗（小遊戲、特殊球送的格子也算，老闆 12/10）；開過的號碼也不洗
    const keep = new Set();
    for (let r = 0; r < SIZE; r += 1) {
      const i = r * SIZE + c;
      if (done.has(card.nums[i]) || card.marks[i] === 1) keep.add(card.nums[i]);
      else cells.push(i);
    }
    if (!cells.length) continue;
    const pool = shuffle(Array.from({ length: 15 }, (_, k) => c * 15 + k + 1).filter((n) => !done.has(n) && !keep.has(n)), rand);
    cells.forEach((i, k) => {
      card.nums[i] = pool[k];
      card.marks[i] = 0;
    });
  }
  return card;
}

// 連到規定的條數了沒（need 預設 1）
export function hasLine(marks, need = 1) {
  return lineCount(marks) >= need;
}

export function lineCount(marks) {
  return LINES.filter((line) => line.every((i) => marks[i] === 1)).length;
}

// 聽牌：再蓋一格（還能用號碼蓋的格子）就達到規定條數
export function isNear(marks, need = 1) {
  if (hasLine(marks, need)) return false;
  for (let i = 0; i < marks.length; i += 1) {
    if (marks[i] !== 0) continue;
    const next = marks.slice();
    next[i] = 1;
    if (lineCount(next) >= need) return true;
  }
  return false;
}

// 救援球：蓋最少格的人（最多 3 人、大約每 3 人救 1 個），一樣少的隨機挑
// 救援球：蓋最少格的人全部都救，同樣最少的不限人數（老闆 12/09）
export function rescueTargets(cards, ids) {
  if (!ids.length) return [];
  const min = Math.min(...ids.map((id) => markedCount(cards[id].marks)));
  return ids.filter((id) => markedCount(cards[id].marks) === min);
}

// 聽牌炸彈：優先炸「炸完就不再聽牌」的那一格（連 2、3 條時聽牌的路可能不只一條）；
// 找不到就炸差一格那條線上蓋好的格子，再不行就隨便炸一格蓋好的
export function nearBombCell(marks, need = 1, rand = Math.random) {
  const marked = marks.map((m, i) => (m === 1 ? i : -1)).filter((i) => i >= 0);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const kills = marked.filter((i) => {
    const next = marks.slice();
    next[i] = -1;
    return !isNear(next, need);
  });
  if (kills.length) return pick(kills);
  const onNearLine = new Set();
  for (const line of LINES) {
    const open = line.filter((i) => marks[i] !== 1);
    if (open.length === 1 && marks[open[0]] === 0) line.forEach((i) => marks[i] === 1 && onNearLine.add(i));
  }
  if (onNearLine.size) return pick([...onNearLine]);
  return marked.length ? pick(marked) : -1;
}

export function markedCount(marks) {
  return marks.filter((m) => m === 1).length;
}

// 系統幫忙選一格（送格子沒選的時候）：先看能多完成幾條線，再看讓哪條沒完成的線最接近完成，同分隨機
export function bestPick(marks, rand = Math.random) {
  let best = [];
  let bestScore = -1;
  for (let i = 0; i < marks.length; i += 1) {
    if (marks[i] === 1) continue;
    const next = marks.slice();
    next[i] = 1;
    let score = lineCount(next) * 10;
    let partial = 0;
    for (const line of LINES) if (line.includes(i) && !line.every((k) => next[k] === 1)) partial = Math.max(partial, line.filter((k) => marks[k] === 1).length);
    score += partial;
    if (score > bestScore) {
      bestScore = score;
      best = [i];
    } else if (score === bestScore) best.push(i);
  }
  return best.length ? best[Math.floor(rand() * best.length)] : -1;
}

// 開到的號碼能不能蓋：卡上有、還沒蓋、沒被炸掉
export function canStamp(card, cell, called) {
  return card.marks[cell] === 0 && called.includes(card.nums[cell]);
}

export function winnersFor(count) {
  return Math.max(1, Math.round(count * WIN_RATIO));
}

/*
 * 獎項：[{ name, count }]，頭獎在前。越快賓果獎越大（老闆 12/09：固定，拿掉反過來的選項），
 * 過程中只記名次，獎發完才結算、從小獎開始揭曉
 */
export const DEFAULT_PRIZES = [
  { name: '頭獎', count: 1 },
  { name: '貳獎', count: 2 },
  { name: '參獎', count: 3 },
];
export const MAX_PRIZE_ROWS = 8;
export const MAX_PRIZE_COUNT = 50;
export const MAX_PRIZE_NAME = 16;

export function cleanPrizes(value) {
  if (!Array.isArray(value)) return DEFAULT_PRIZES.map((p) => ({ ...p }));
  const rows = value
    .slice(0, MAX_PRIZE_ROWS)
    .map((p) => ({ name: cleanText(p && p.name, MAX_PRIZE_NAME), count: Math.min(MAX_PRIZE_COUNT, Math.max(1, Number(p && p.count) | 0)) }))
    .filter((p) => p.name);
  return rows.length ? rows : DEFAULT_PRIZES.map((p) => ({ ...p }));
}

// 第幾名拿哪一級（tier index，0 = 頭獎）
export function prizeSlots(prizes) {
  const slots = [];
  prizes.forEach((p, tier) => {
    for (let i = 0; i < p.count; i += 1) slots.push(tier);
  });
  return slots;
}

// 同一顆球有 m 個人賓果、前面已經有 k 個人：落在同一級而且獎夠，就不用 PK；跨級或獎不夠才要
export function needDuel(slots, k, m) {
  if (m < 2) return false;
  const tiers = new Set();
  for (let i = k; i < k + m; i += 1) tiers.add(i < slots.length ? slots[i] : -1);
  return tiers.size > 1;
}

/* ---------- 小遊戲：算名次 ---------- */

// 數學題：加法或九九乘法，四個選項（答案＋三個接近的錯答案）
export function mathQuestion(rand = Math.random) {
  const mul = rand() < 0.5;
  const a = mul ? 2 + Math.floor(rand() * 8) : 6 + Math.floor(rand() * 44);
  const b = mul ? 2 + Math.floor(rand() * 8) : 6 + Math.floor(rand() * 44);
  const answer = mul ? a * b : a + b;
  const wrong = new Set();
  const deltas = shuffle(mul ? [-a, a, -b, b, -1, 1, 2, -2, 10, -10] : [-10, 10, -1, 1, -2, 2, 9, -9, 11, -11], rand);
  for (const d of deltas) {
    if (wrong.size === 3) break;
    if (answer + d > 0 && answer + d !== answer) wrong.add(answer + d);
  }
  const options = shuffle([answer, ...wrong], rand);
  return { a, b, op: mul ? '×' : '+', options, answer: options.indexOf(answer) };
}

/*
 * 每個小遊戲交上來的成績（scores[id]）怎麼排名次，回傳 { ranking: [id…], out: [id…] }。
 * 沒成績、出局的人排在 out（不會贏）。同分隨機（rand 先洗一次再穩定排序）
 */
export function rankMini(game, players, scores, extra = {}, rand = Math.random) {
  const ids = shuffle(players, rand);
  const has = (id) => scores[id] !== undefined && scores[id] !== null;
  const sortBy = (list, key) => list.slice().sort((x, y) => key(x) - key(y));
  let ranking = [];
  switch (game) {
    case 'tap': // 點最多下
      ranking = sortBy(ids.filter((id) => has(id) && scores[id] > 0), (id) => -scores[id]);
      break;
    case 'react': // 最快（ms），太早按是 -1 出局
      ranking = sortBy(ids.filter((id) => has(id) && scores[id] >= 0), (id) => scores[id]);
      break;
    case 'seconds': // 最接近 10 秒
      ranking = sortBy(ids.filter((id) => has(id) && scores[id] > 0), (id) => Math.abs(scores[id] - 10000));
      break;
    case 'draw': // 抽到的數字最大（沒按的人結束時系統幫抽，所以人人都有）
      ranking = sortBy(ids.filter(has), (id) => -scores[id]);
      break;
    case 'chicken': // 爆炸前最後放開的；沒放開（被炸）或一開始沒按住是出局
      ranking = sortBy(ids.filter((id) => has(id) && scores[id] >= 0 && scores[id] < extra.fuse), (id) => -scores[id]);
      break;
    case 'math': // 答對的照快慢；scores[id] = { pick, ms }
      ranking = sortBy(ids.filter((id) => has(id) && scores[id].pick === extra.answer), (id) => scores[id].ms);
      break;
    case 'minority': { // 選少數那邊的人（一樣多就兩邊都算），順序隨機
      const a = ids.filter((id) => scores[id] === 0);
      const b = ids.filter((id) => scores[id] === 1);
      // 一樣多就隨機挑一邊（老闆 12/09）；有一邊沒人選就沒有人贏（老闆 12/10）
      const side = !a.length || !b.length ? [] : a.length < b.length ? a : b.length < a.length ? b : rand() < 0.5 ? a : b;
      ranking = shuffle(side, rand);
      break;
    }
    case 'tug': { // 贏的那隊，隊上照自己點的次數排
      const team = extra.teams || {};
      const sum = (t) => ids.filter((id) => team[id] === t).reduce((s, id) => s + (scores[id] || 0), 0);
      const win = sum(0) === sum(1) ? (rand() < 0.5 ? 0 : 1) : sum(0) > sum(1) ? 0 : 1;
      ranking = sortBy(ids.filter((id) => team[id] === win), (id) => -(scores[id] || 0));
      break;
    }
    default:
      ranking = [];
  }
  return { ranking, out: ids.filter((id) => !ranking.includes(id)) };
}
