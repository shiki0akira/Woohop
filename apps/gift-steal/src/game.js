/*
 * 禮物爭奪戰的規則（不碰 Durable Object，方便測試）。房間的流程在 room.js。
 *
 * 老闆 12/11 定的規則：
 *   - 每人帶一件禮物、抽一張功能牌；牌的張數＝人數，比例固定（不是機率，不會大家抽到同一種）
 *   - 系統排順序叫人上台抽籤，**抽不到自己的禮物**；任何一張牌都不能讓人拿到自己的禮物
 *   - 還沒有禮物的人數永遠等於還沒抽走的禮物數；「下一個抽的人」＝順序裡第一個手上沒禮物的人，
 *     所以禮物被搶走的人會馬上重抽，不用另外排隊
 *
 * g（room.game）：
 *   players 這一場的人、owner { 號碼: 帶來的人 }、hand { 人: 牌 }、used { 人: true }
 *   pool 還沒抽走的號碼、held { 人: 號碼 }、order 抽的順序、prev { 人: 在他前一個抽的人 }、last 最近一個抽的人
 */

export const CARDS = ['steal', 'assign', 'swap', 'shield', 'two', 'match'];
// 12 人：搶 4、指定 2、交換 2、護盾 2、二選一 1、亂點鴛鴦 1；其他人數照比例（最大餘數法）
const WEIGHTS = { steal: 0.32, assign: 0.18, swap: 0.18, shield: 0.16, two: 0.1, match: 0.06 };
export const MAX_PLAYERS = { min: 3, max: 40, def: 20 };

export function cleanMaxPlayers(value) {
  const n = Number(value) | 0;
  if (!n) return MAX_PLAYERS.def;
  return Math.min(MAX_PLAYERS.max, Math.max(MAX_PLAYERS.min, n));
}

export function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

export function shuffle(list, random = Math.random) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function pick(list, random = Math.random) {
  return list[Math.floor(random() * list.length)];
}

/* ---------- 牌堆與順序 ---------- */

export function deckCounts(n) {
  const rows = CARDS.map((card, i) => {
    const exact = Math.round(WEIGHTS[card] * n * 1000) / 1000;
    return { card, i, count: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  let left = n - rows.reduce((a, r) => a + r.count, 0);
  for (const r of rows.slice().sort((a, b) => b.rest - a.rest || a.i - b.i)) {
    if (left <= 0) break;
    r.count += 1;
    left -= 1;
  }
  return Object.fromEntries(rows.map((r) => [r.card, r.count]));
}

export function buildDeck(n, random = Math.random) {
  const counts = deckCounts(n);
  return shuffle(CARDS.flatMap((card) => Array(counts[card]).fill(card)), random);
}

// 排順序時就避開派不上用場的牌：交換不排第一個、亂點鴛鴦不排前兩個、二選一不排最後（盡量連倒數第二也不排，
// 剩兩件時有一件可能是自己的）
export function buildOrder(players, hand, random = Math.random) {
  const n = players.length;
  const bad = (order, twoLimit) => order.some((id, i) =>
    (hand[id] === 'swap' && i < 1) || (hand[id] === 'match' && i < 2) || (hand[id] === 'two' && i > twoLimit));
  let order = shuffle(players, random);
  for (let t = 0; t < 400; t++) {
    if (!bad(order, t < 300 ? n - 3 : n - 2)) return order;
    order = shuffle(players, random);
  }
  return order;
}

/* ---------- 現在能做什麼 ---------- */

export function nextDrawer(g) {
  return g.order.find((id) => !g.held[id]) || null;
}

export function drawable(g, id) {
  return g.pool.filter((gift) => g.owner[gift] !== id);
}

// a、b 交換手上的東西之後，兩個人都不會拿到自己的禮物（沒有禮物的人視為空手）
export function swapOk(g, a, b) {
  if (!a || !b || a === b) return false;
  const ga = g.held[a];
  const gb = g.held[b];
  if (!ga && !gb) return false;
  return (!ga || g.owner[ga] !== b) && (!gb || g.owner[gb] !== a);
}

export function holds(g, id, card) {
  return g.hand[id] === card && !g.used[id];
}

/*
 * 這張牌現在能對誰用。mode：
 *   'turn'  剛抽完禮物輪到自己出牌：指定（任何人）、交換（前一個抽的人）、亂點鴛鴦（另外兩個有禮物的人）
 *   'final' 最後出牌：大家都有禮物了，搶也可以用，對象是任何一個人
 * 亂點鴛鴦回傳 { 人: [可以配的人] }，其他回傳人的陣列
 */
export function targetsFor(g, id, mode = 'turn') {
  const card = g.hand[id];
  if (!card || g.used[id] || !g.held[id]) return [];
  if (card === 'assign' || (card === 'steal' && mode === 'final')) return g.players.filter((x) => swapOk(g, id, x));
  if (card === 'swap') {
    const p = g.prev[id];
    return p && g.held[p] && swapOk(g, id, p) ? [p] : [];
  }
  if (card === 'match') {
    const others = g.players.filter((x) => x !== id && g.held[x]);
    const out = {};
    for (const a of others) {
      const list = others.filter((b) => swapOk(g, a, b));
      if (list.length) out[a] = list;
    }
    return out;
  }
  return [];
}

export function canPlay(g, id, targets, mode = 'turn') {
  const ok = targetsFor(g, id, mode);
  if (g.hand[id] === 'match') return targets.length === 2 && !!ok[targets[0]] && ok[targets[0]].includes(targets[1]);
  return targets.length === 1 && Array.isArray(ok) && ok.includes(targets[0]);
}

export function hasTarget(g, id, mode = 'turn') {
  const t = targetsFor(g, id, mode);
  return Array.isArray(t) ? t.length > 0 : Object.keys(t).length > 0;
}

// 剛拆開的這件，現在拿著它的人是 holder：id 能不能出「搶」
export function canSteal(g, id, holder) {
  return holds(g, id, 'steal') && id !== holder && !!g.held[holder] && swapOk(g, id, holder);
}

export function canTwo(g, id) {
  return holds(g, id, 'two') && drawable(g, id).length >= 2;
}

// 最後出牌：照抽的順序，手上還有牌、而且真的用得出去的人
export function finalPlayers(g) {
  return g.order.filter((id) => ['assign', 'swap', 'steal', 'match'].includes(g.hand[id]) && !g.used[id]);
}

// 公開資訊：場上還有沒有沒用掉的「搶」（張數大家都算得出來）；都用完了就不用再等 10 秒
export function stealsLeft(g) {
  return g.players.some((id) => holds(g, id, 'steal'));
}

export function exchange(g, a, b) {
  const ga = g.held[a];
  const gb = g.held[b];
  delete g.held[a];
  delete g.held[b];
  if (gb) g.held[a] = gb;
  if (ga) g.held[b] = ga;
}

/* ---------- 多人同搶的對決（跟拍賣會一樣） ---------- */

export function closestTo(times, target) {
  let best = Infinity;
  let winners = [];
  for (const [id, t] of Object.entries(times)) {
    const d = Math.round(Math.abs(t - target) * 100);
    if (d < best) {
      best = d;
      winners = [id];
    } else if (d === best) winners.push(id);
  }
  return winners;
}

// 拉炮：6 格 1 發
export function newCylinder(random = Math.random) {
  return shuffle([true, false, false, false, false, false], random);
}
