/*
 * 尾牙賓果不碰 Durable Object 的規則（老闆 2026-12-08 定案，來龍去脈在記憶 yearend-bingo-plan.md）：
 *   號碼 1～75、5×5 **沒有免費格**，第 1 欄 1～15、第 2 欄 16～30……（跟實體賓果卡一樣，開到幾號就知道看哪一欄）
 *   12 條線（橫 5、直 5、斜 2），連成幾條才能喊賓果是開房設定（1～3 條，預設 2，老闆 12/09）；一人只拿一個獎
 *   玩法：special（預設，有特殊球和小遊戲）／normal（一般，只開球）
 *   每 5 顆號碼球一場小遊戲（贏家 1/8 人數、最少 1 人，自選一格），每 6 顆一顆特殊球
 * 格子狀態：0 沒蓋、1 蓋了、-1 被炸彈炸掉（不能再用號碼蓋，只能靠送的格子補回來）
 */

// 小遊戲的規則在共用的 apps/minis（摸彩券作戰也用同一份），這裡只決定賓果用哪幾個
import { shuffle } from '../../minis/rules.js';

export { shuffle, mathQuestion, rankMini, miniFits } from '../../minis/rules.js';

export const NUMBERS = 75;
export const SIZE = 5;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 40; // 房間人數上限（老闆 12/21 從 50 改成 40）
export const BIG_MAX_PLAYERS = 300; // 專屬大房間（老闆 2026-12-30）：開房網址帶對 ?big=密碼 才能超過 40 人
export const DEFAULT_MAX_PLAYERS = 30;
export const MINI_EVERY = 5; // 每 5 顆號碼球一場小遊戲
// 特殊球：隔 6～8 顆號碼球隨機掉一顆，不預告（老闆 12/09：不要讓大家知道幾球會有）
export const SPECIAL_GAP = [6, 8];
export function nextSpecialGap(rand = Math.random) {
  return SPECIAL_GAP[0] + Math.floor(rand() * (SPECIAL_GAP[1] - SPECIAL_GAP[0] + 1));
}
export const WIN_RATIO = 1 / 8; // 小遊戲贏家：人數的 1/8（模擬過：30 人局約 8 分鐘出第一個連線）

export const MINIS = ['tap', 'react', 'seconds', 'minority', 'draw', 'chicken', 'math', 'tug', 'joker', 'count', 'spot', 'relay', 'sync'];
// 同時連線的對決：要排得出完整名次、兩個人也能玩（少數決、拔河不行）
export const DUEL_MINIS = ['tap', 'react', 'seconds', 'draw', 'chicken', 'math', 'joker', 'count', 'spot'];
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

export function cleanMaxPlayers(value, most = MAX_PLAYERS) {
  const n = Number(value);
  if (!Number.isInteger(n)) return DEFAULT_MAX_PLAYERS;
  return Math.min(most, Math.max(MIN_PLAYERS, n));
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

// 這一球開出來會賓果、但還沒喊的人（蓋好了沒按、或還沒蓋）：大螢幕先等賓果，再演聽牌（老闆 12/30）
export function bingoComing(g, need = 1) {
  const all = new Set(g.called);
  const before = new Set(g.called.slice(0, -1));
  const stamped = (card, nums) => card.marks.map((m, i) => (m === 0 && nums.has(card.nums[i]) ? 1 : m));
  return Object.keys(g.cards).some((id) => {
    if (g.winners.some((w) => w.id === id) || g.claims.includes(id)) return false;
    const card = g.cards[id];
    return hasLine(card.marks, need) || (hasLine(stamped(card, all), need) && !hasLine(stamped(card, before), need));
  });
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
// 交換球：抽全場的 1/4（2～10 人）圍成一圈，每個人的卡傳給下一位，一定不會拿回自己的（老闆 12/23）
export const swapCount = (people) => (people < 2 ? 0 : Math.min(10, Math.max(2, Math.round(people / 4))));
export function passCards(cards, ids) {
  const old = ids.map((id) => cards[id]);
  ids.forEach((id, i) => { cards[id] = old[(i + ids.length - 1) % ids.length]; });
}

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

/* ---------- 頒獎（老闆 12/23，跟摸彩券作戰同一套）：前三位一人一格站上頒獎台，第四位以後一個獎一排；從最小的獎自動往上揭曉 ---------- */

export function awardPlan(winners) {
  const byPlace = [...winners].sort((a, b) => a.place - b.place);
  const lines = [...new Set(byPlace.slice(3).map((w) => w.tier))];
  return { top: byPlace.slice(0, 3).map((w) => w.tier), lines, steps: lines.length + Math.min(3, winners.length) };
}

// 揭曉了 open 步，這位得獎人公布了沒
export function awardShown(plan, w, open) {
  return open >= (w.place > 3 ? plan.lines.length - plan.lines.indexOf(w.tier) : plan.steps - (w.place - 1));
}

// 布幕 3.8 秒＋先看一下；有人沒得獎就先公布他們的排名（老闆 12/23），布幕拉開停 1 秒就慢慢往上滾到第一個要揭曉的獎。
// 滾多久看人數：每個名字在畫面上留 4 秒左右，最少 6 秒、最多 18 秒（老闆 12/30：200 人時太快）
export const awardOpenMs = (rest) => (rest ? 5200 + Math.min(18000, Math.max(6000, rest * 60)) : 6000);
// 同一排好幾個人：一個一個跳出來，最多 2 秒內跳完
export const awardGap = (count) => Math.min(350, 2000 / Math.max(1, count));
// 第 open 步在大螢幕上演多久；演完手機才跟著公布
export function awardShowMs(plan, winners, open) {
  const tier = plan.lines[plan.lines.length - open];
  const count = tier == null ? 1 : winners.filter((w) => w.place > 3 && w.tier === tier).length;
  return 1100 + (count - 1) * awardGap(count);
}
// 每個獎公布的間隔都一樣（老闆 12/30）：從這個獎開始公布，到下一個獎開始公布，固定 AWARD_EVERY_MS；大螢幕趁剩下的時間滾到下一個
export const AWARD_EVERY_MS = 5500;
export const awardHoldMs = (plan, winners, open) => AWARD_EVERY_MS - awardShowMs(plan, winners, open);
