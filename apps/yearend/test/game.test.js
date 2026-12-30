import test from 'node:test';
import assert from 'node:assert/strict';
import { swapCount, passCards, makeCard, hasLine, isNear, bestPick, canStamp, winnersFor, prizeSlots, cleanPrizes, cleanSettings, needDuel, lineCount, rankMini, mathQuestion, LINES, columnOf, rescueTargets, nearBombCell, reshuffleCard, miniFits, awardPlan, awardShown, awardShowMs, awardHoldMs, awardOpenMs } from '../src/game.js';

test('賓果卡：25 個不重複號碼、每一欄在自己的範圍、由上到下變大', () => {
  for (let k = 0; k < 50; k += 1) {
    const { nums, marks } = makeCard();
    assert.equal(new Set(nums).size, 25);
    assert.equal(marks.length, 25);
    for (let i = 0; i < 25; i += 1) assert.equal(columnOf(nums[i]), i % 5);
    for (let i = 5; i < 25; i += 1) assert.ok(nums[i] > nums[i - 5]);
  }
});

test('12 條線，連線與聽牌', () => {
  assert.equal(LINES.length, 12);
  const marks = new Array(25).fill(0);
  [0, 6, 12, 18].forEach((i) => { marks[i] = 1; });
  assert.ok(isNear(marks));
  assert.ok(!hasLine(marks));
  assert.equal(bestPick(marks), 24);
  marks[24] = -1; // 被炸掉的格子不算
  assert.ok(!hasLine(marks));
  marks[24] = 1;
  assert.ok(hasLine(marks));
  assert.ok(!isNear(marks));
});

test('只能蓋開過的號碼、炸掉的不能再蓋', () => {
  const card = makeCard();
  assert.ok(!canStamp(card, 0, []));
  assert.ok(canStamp(card, 0, [card.nums[0]]));
  card.marks[0] = -1;
  assert.ok(!canStamp(card, 0, [card.nums[0]]));
});

test('小遊戲贏家 1/8 人數、最少 1 人', () => {
  assert.equal(winnersFor(2), 1);
  assert.equal(winnersFor(10), 1);
  assert.equal(winnersFor(30), 4);
  assert.equal(winnersFor(50), 6);
});

test('獎項：頭獎先發，第幾名拿第幾級；預設到參獎', () => {
  const prizes = cleanPrizes([{ name: '頭獎', count: 1 }, { name: '普獎', count: 2 }, { name: '', count: 3 }]);
  assert.deepEqual(prizeSlots(prizes), [0, 1, 1]);
  assert.equal(cleanPrizes('x').length, 3);
});

test('連線條數設定、要不要 PK', () => {
  assert.deepEqual(cleanSettings({}), { prizes: cleanPrizes(null), mode: 'special', lines: 2 });
  assert.equal(cleanSettings({ lines: 5 }).lines, 2);
  assert.equal(cleanSettings({ mode: 'normal', lines: 3 }).mode, 'normal');
  const slots = [0, 1, 1, 2, 2, 2]; // 頭 1、貳 2、參 3
  assert.equal(needDuel(slots, 0, 1), false);
  assert.equal(needDuel(slots, 0, 2), true); // 兩個人搶一個頭獎
  assert.equal(needDuel(slots, 1, 2), false); // 兩個人都拿貳獎
  assert.equal(needDuel(slots, 3, 3), false);
  assert.equal(needDuel(slots, 5, 2), true); // 只剩一個獎
});

test('兩條線：聽牌、系統挑格先挑能完成線的', () => {
  const marks = new Array(25).fill(0);
  [0, 1, 2, 3, 4, 5, 6, 7, 8].forEach((i) => { marks[i] = 1; }); // 第一列滿、第二列差一格
  assert.equal(lineCount(marks), 1);
  assert.ok(isNear(marks, 2));
  assert.ok(!isNear(marks, 3));
  assert.equal(bestPick(marks), 9);
  marks[9] = 1;
  assert.ok(hasLine(marks, 2));
});

test('小遊戲名次', () => {
  const ids = ['a', 'b', 'c', 'd'];
  assert.deepEqual(rankMini('tap', ids, { a: 5, b: 20, c: 0 }).ranking, ['b', 'a']);
  assert.deepEqual(rankMini('react', ids, { a: 300, b: -1, c: 200 }).ranking, ['c', 'a']);
  assert.deepEqual(rankMini('seconds', ids, { a: 9000, b: 10100, c: 12000 }).ranking, ['b', 'a', 'c']);
  assert.deepEqual(rankMini('draw', ids, { a: 3, b: 900, c: 40, d: 41 }).ranking, ['b', 'd', 'c', 'a']);
  assert.deepEqual(rankMini('chicken', ids, { a: 4000, b: 7000, c: 9000, d: -1 }, { fuse: 8000 }).ranking, ['b', 'a']);
  assert.deepEqual(rankMini('math', ids, { a: { pick: 1, ms: 900 }, b: { pick: 1, ms: 500 }, c: { pick: 2, ms: 100 } }, { answer: 1 }).ranking, ['b', 'a']);
  assert.deepEqual(rankMini('minority', ids, { a: 0, b: 1, c: 1, d: 1 }).ranking, ['a']);
  assert.equal(rankMini('minority', ids, { a: 0, b: 1 }).ranking.length, 1);
  assert.equal(rankMini('minority', ids, { a: 0, b: 0 }).ranking.length, 0); // 一邊沒人選：沒有人贏
  const tug = rankMini('tug', ids, { a: 10, b: 50, c: 30, d: 5 }, { teams: { a: 0, b: 0, c: 1, d: 1 } });
  assert.deepEqual(tug.ranking, ['b', 'a']);
});

test('心算題：四個不重複的正整數選項、答案在裡面', () => {
  for (let k = 0; k < 200; k += 1) {
    const q = mathQuestion();
    assert.equal(new Set(q.options).size, 4);
    assert.ok(q.options.every((x) => x > 0));
    assert.equal(q.options[q.answer], q.op === '×' ? q.a * q.b : q.a + q.b);
  }
});

test('救援球：蓋最少格的人全部救，同樣最少不限人數', () => {
  const card = (k) => ({ marks: Array.from({ length: 25 }, (_, i) => (i < k ? 1 : 0)) });
  const cards = { a: card(5), b: card(1), c: card(1), d: card(1), e: card(8), f: card(1) };
  assert.deepEqual(rescueTargets(cards, Object.keys(cards)), ['b', 'c', 'd', 'f']);
  assert.deepEqual(rescueTargets(cards, ['a', 'e']), ['a']);
  assert.deepEqual(rescueTargets(cards, []), []);
});

test('聽牌炸彈：炸聽牌那條線上蓋好的一格，炸完就不聽牌了', () => {
  const marks = Array(25).fill(0);
  [0, 1, 2, 3, 12].forEach((i) => (marks[i] = 1)); // 第一列差第 4 格
  for (let k = 0; k < 30; k += 1) {
    const cell = nearBombCell(marks);
    assert.ok([0, 1, 2, 3].includes(cell));
    const next = marks.slice();
    next[cell] = -1;
    assert.equal(isNear(next, 1), false);
  }
  assert.equal(nearBombCell(Array(25).fill(0)), -1);
  // 連 2 條：已經有一條、另一條差一格，炸完也要不聽牌
  const two = Array(25).fill(0);
  [0, 1, 2, 3, 4, 5, 6, 7, 8].forEach((i) => (two[i] = 1));
  for (let k = 0; k < 30; k += 1) {
    const next = two.slice();
    next[nearBombCell(two, 2)] = -1;
    assert.equal(isNear(next, 2), false);
  }
});

test('reshuffleCard 只換還沒開出的號碼，留在同一欄、不重複', () => {
  const card = { nums: [], marks: new Array(25).fill(0) };
  for (let r = 0; r < 5; r += 1) for (let c = 0; c < 5; c += 1) card.nums.push(c * 15 + r + 1);
  card.marks[0] = 1;
  reshuffleCard(card, [1, 2, 16]);
  assert.equal(card.nums[0], 1);
  assert.equal(card.marks[0], 1);
  assert.equal(card.nums[5], 2);
  assert.equal(card.nums[1], 16);
  for (let i = 0; i < 25; i += 1) assert.equal(Math.floor((card.nums[i] - 1) / 15), i % 5);
  assert.equal(new Set(card.nums).size, 25);
});

test('洗牌球：蓋章的格子（小遊戲送的）不洗、同一欄不重複', () => {
  const card = makeCard(() => 0.37);
  const before = card.nums.slice();
  card.marks[5] = 1; // 小遊戲送的、號碼沒開過
  reshuffleCard(card, [before[0]]);
  assert.equal(card.nums[0], before[0]);
  assert.equal(card.nums[5], before[5]);
  assert.equal(card.marks[5], 1);
  for (let c = 0; c < 5; c += 1) {
    const col = [0, 1, 2, 3, 4].map((r) => card.nums[r * 5 + c]).filter((n) => n);
    assert.equal(new Set(col).size, col.length);
  }
});

test('人太少玩不起來的小遊戲：少數決至少 3 人、拔河至少 6 人', () => {
  assert.equal(miniFits('minority', 2), false);
  assert.equal(miniFits('minority', 3), true);
  assert.equal(miniFits('tug', 5), false);
  assert.equal(miniFits('tug', 6), true);
  assert.equal(miniFits('tap', 1), true);
});

test('頒獎：前三位一人一步、第四位以後一個獎一步，從最小的獎往上', () => {
  const tiers = [0, 1, 1, 1, 2, 2, 3];
  const winners = tiers.map((tier, i) => ({ id: `p${i}`, place: i + 1, tier }));
  const plan = awardPlan(winners);
  assert.deepEqual(plan, { top: [0, 1, 1], lines: [1, 2, 3], steps: 6 });
  const shown = (open) => winners.filter((w) => awardShown(plan, w, open)).map((w) => w.place);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(shown), [[], [7], [5, 6, 7], [4, 5, 6, 7], [3, 4, 5, 6, 7], [2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7]]);
  assert.ok(awardShowMs(plan, winners, 2) > awardShowMs(plan, winners, 1));
  // 每個獎的間隔都一樣，人再多也留 2 秒以上看名字；沒得獎的名單人越多滾越久
  const crowd = tiers.concat(Array(40).fill(3)).map((tier, i) => ({ id: `p${i}`, place: i + 1, tier }));
  const p2 = awardPlan(crowd);
  for (let k = 1; k <= p2.steps; k += 1) {
    assert.equal(awardShowMs(p2, crowd, k) + awardHoldMs(p2, crowd, k), 5500);
    assert.ok(awardHoldMs(p2, crowd, k) >= 2000);
  }
  assert.ok(awardOpenMs(200) > awardOpenMs(40));
  assert.deepEqual(awardPlan(winners.slice(0, 2)), { top: [0, 1], lines: [], steps: 2 });
  assert.equal(awardPlan([]).steps, 0);
});

test('交換球：抽 1/4 的人（2～10），卡傳一圈、沒有人拿回自己的', () => {
  assert.deepEqual([1, 2, 5, 9, 12, 20, 30, 40].map(swapCount), [0, 2, 2, 2, 3, 5, 8, 10]);
  const cards = { a: 1, b: 2, c: 3, d: 4 };
  passCards(cards, ['a', 'b', 'c']);
  assert.deepEqual(cards, { a: 3, b: 1, c: 2, d: 4 });
});
