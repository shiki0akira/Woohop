import test from 'node:test';
import assert from 'node:assert/strict';
import { deckCounts, buildDeck, buildOrder, shuffle, pick, nextDrawer, drawable, targetsFor, canPlay, canSteal, canTwo, swapOk, exchange, finalPlayers, closestTo } from '../src/game.js';

test('牌的張數＝人數，比例照老闆定的', () => {
  assert.deepEqual(deckCounts(6), { steal: 2, assign: 1, swap: 1, shield: 1, two: 1, match: 0 });
  assert.deepEqual(deckCounts(12), { steal: 4, assign: 2, swap: 2, shield: 2, two: 1, match: 1 });
  assert.deepEqual(deckCounts(20), { steal: 6, assign: 4, swap: 4, shield: 3, two: 2, match: 1 });
  for (let n = 3; n <= 40; n++) assert.equal(buildDeck(n).length, n);
});

test('順序避開用不到的牌', () => {
  for (let n = 4; n <= 40; n++) {
    for (let k = 0; k < 20; k++) {
      const ids = Array.from({ length: n }, (_, i) => 'p' + i);
      const deck = buildDeck(n);
      const hand = Object.fromEntries(ids.map((id, i) => [id, deck[i]]));
      const order = buildOrder(ids, hand);
      assert.equal(new Set(order).size, n);
      assert.notEqual(hand[order[0]], 'swap');
      assert.ok(hand[order[0]] !== 'match' && hand[order[1]] !== 'match');
      assert.notEqual(hand[order[n - 1]], 'two');
    }
  }
});

const base = () => ({
  players: ['a', 'b', 'c', 'd'],
  owner: { 1: 'a', 2: 'b', 3: 'c', 4: 'd' },
  hand: { a: 'assign', b: 'steal', c: 'swap', d: 'match' },
  used: {}, pool: [1, 4], held: { a: 2, c: 1 }, order: ['c', 'a', 'b', 'd'], prev: { a: 'c' }, last: 'a',
});

test('不能讓任何人拿到自己的禮物', () => {
  const g = base();
  // a 拿著 2 號（b 的），不能指定給 b；c 拿著 1 號（a 的），也不能跟 c 換
  assert.deepEqual(targetsFor(g, 'a'), ['d']);
  assert.equal(canPlay(g, 'a', ['b']), false);
  assert.equal(canSteal(g, 'b', 'a'), false); // 2 號是 b 自己的
  assert.equal(canSteal(g, 'b', 'c'), true);
  assert.equal(swapOk(g, 'a', 'c'), false);
  assert.deepEqual(drawable(g, 'd'), [1]);
  assert.equal(canTwo({ ...g, hand: { d: 'two' } }, 'd'), false);
});

test('空手的人搶走禮物，被搶的人就是下一個抽的人', () => {
  const g = base();
  exchange(g, 'b', 'c');
  assert.deepEqual(g.held, { a: 2, b: 1 });
  assert.equal(nextDrawer(g), 'c');
});

// 亂玩一整場：每一步都不會有人拿到自己的，最後每人一件
test('隨機玩 3000 場都收得了尾', () => {
  for (let k = 0; k < 3000; k++) {
    const n = 3 + (k % 14);
    const ids = Array.from({ length: n }, (_, i) => 'p' + i);
    const owner = {};
    shuffle(ids).forEach((id, i) => (owner[i + 1] = id));
    const deck = buildDeck(n);
    const hand = Object.fromEntries(ids.map((id, i) => [id, deck[i]]));
    const g = { players: ids, owner, hand, used: {}, pool: Object.keys(owner).map(Number), held: {}, order: buildOrder(ids, hand), prev: {}, last: null };
    const check = () => {
      for (const [id, gift] of Object.entries(g.held)) assert.notEqual(g.owner[gift], id);
      assert.equal(g.pool.length, n - Object.keys(g.held).length);
    };
    const play = (id, mode) => {
      const t = targetsFor(g, id, mode);
      let targets = null;
      if (Array.isArray(t)) targets = t.length ? [pick(t)] : null;
      else if (Object.keys(t).length) { const a = pick(Object.keys(t)); targets = [a, pick(t[a])]; }
      if (!targets) return;
      assert.ok(canPlay(g, id, targets, mode));
      g.used[id] = true;
      if (hand[id] === 'match') exchange(g, targets[0], targets[1]);
      else exchange(g, id, targets[0]);
      check();
    };
    let guard = 0;
    for (let id = nextDrawer(g); id; id = nextDrawer(g)) {
      assert.ok(++guard < 200);
      const can = drawable(g, id);
      if (!can.length) {
        assert.equal(g.pool.length, 1);
        const gift = g.pool.pop();
        g.held[id] = gift;
        exchange(g, id, pick(ids.filter((x) => x !== id)));
        check();
        continue;
      }
      const gift = pick(can);
      g.pool.splice(g.pool.indexOf(gift), 1);
      g.held[id] = gift;
      if (g.last !== id) g.prev[id] = g.last;
      g.last = id;
      check();
      if (Math.random() < 0.6) play(id, 'turn');
      const holder = ids.find((x) => g.held[x] === gift);
      const thieves = ids.filter((x) => canSteal(g, x, holder));
      if (thieves.length && Math.random() < 0.6) { const w = pick(thieves); thieves.forEach((x) => (g.used[x] = true)); exchange(g, w, holder); check(); }
    }
    for (const id of finalPlayers(g)) play(id, 'final');
    assert.equal(Object.keys(g.held).length, n);
    assert.equal(new Set(Object.values(g.held)).size, n);
  }
});

test('秒數對決：最接近的贏', () => {
  assert.deepEqual(closestTo({ a: 4.9, b: 5.3 }, 5), ['a']);
});
