/*
 * 試玩頁（/yearend/bingo/try/）專用：按「開始遊戲」直接跳到想看的那一段。
 * 只有本機（wrangler dev --var TRY:1）會用到，正式站沒有 TRY 這個變數，room.js 不會呼叫。
 */
import { hasLine, isNear, makeCard, needDuel, shuffle, NUMBERS } from './game.js';

// 開一顆球，每個人都蓋好
function call(g, n) {
  g.bag.splice(g.bag.indexOf(n), 1);
  g.called.push(n);
  g.balls += 1;
  g.log.push({ kind: 'num', n });
  g.last = { kind: 'num', n, seq: 0 };
  for (const card of Object.values(g.cards)) card.nums.forEach((x, i) => { if (x === n) card.marks[i] = 1; });
}

// 再開 n 這顆的話，有幾張卡符合
function countAfter(g, n, test) {
  return Object.values(g.cards).filter((card) => test(card.marks.map((m, i) => (card.nums[i] === n ? 1 : m)))).length;
}

/*
 * 先開好一些球，讓下一顆剛好發生想看的事：
 *   near 有人聽牌、bingo 剛好一個人賓果、duel 同一顆球好幾個人賓果；
 *   其他（小遊戲、特殊球）開 15 顆當底，mid 之後留在有人聽牌的狀態（聽牌炸彈才有人可以炸）
 */
export function prepareTry(g, kind, lines) {
  const win = (marks) => hasLine(marks, lines);
  const near = (marks) => isNear(marks, lines);
  const done = {
    near: (n) => countAfter(g, n, near) > 0,
    bingo: (n) => countAfter(g, n, win) === 1,
    duel: (n) => needDuel(g.slots, 0, countAfter(g, n, win)),
  }[kind];
  for (let round = 0; round < 3000; round += 1) {
    g.bag = shuffle(Array.from({ length: NUMBERS }, (_, i) => i + 1));
    g.called = [];
    g.log = [];
    g.balls = 0;
    for (const id of Object.keys(g.cards)) g.cards[id] = makeCard();
    for (;;) {
      const n = g.bag[g.bag.length - 1];
      if (n == null) break;
      if (done && done(n)) return;
      if (countAfter(g, n, win)) { // 再開就有人賓果了：小遊戲、特殊球停在這裡
        if (!done && (kind !== 'nearbomb' || Object.values(g.cards).some((c) => near(c.marks)))) return;
        break;
      }
      if (!done && kind !== 'nearbomb' && g.balls >= 15) return;
      call(g, n);
    }
  }
}

// 小遊戲贏了、選一格就聽牌（gap 2）或就賓果（gap 1）：每個人都先蓋好 lines - 1 條線，再加一條差 gap 格的
export function almostNear(g, lines, gap = 2) {
  for (const card of Object.values(g.cards)) {
    card.marks.fill(0); // 本來就聽牌的，選完不會再報一次
    for (let i = 0; i < (lines - 1) * 5 + 5 - gap; i += 1) card.marks[i] = 1;
  }
}
