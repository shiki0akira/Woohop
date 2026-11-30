import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBid, resolveLot, closestTo, highestDraw, cleanBudget, cleanMaxPlayers, roundsFor } from '../src/game.js';

const lot = () => ({ price: 0, leader: null, tie: [], bids: 0 });

test('加價：第一個人出 step 元，後面的人往上加', () => {
  const l = lot();
  assert.equal(applyBid(l, 1000, 'a', 'step', 100).kind, 'lead');
  assert.equal(l.price, 100);
  assert.equal(applyBid(l, 1000, 'b', 'step', 50).kind, 'lead');
  assert.equal(l.price, 150);
  assert.equal(l.leader, 'b');
});

test('最高的人自己不能再加；錢不夠不能出', () => {
  const l = lot();
  applyBid(l, 1000, 'a', 'step', 100);
  assert.equal(applyBid(l, 1000, 'a', 'step', 100).error, 'already_leading');
  assert.equal(applyBid(l, 120, 'b', 'step', 100).error, 'not_enough');
});

test('全押剛好等於最高價＝同價，人數不限', () => {
  const l = lot();
  applyBid(l, 600, 'a', 'allin');
  assert.equal(applyBid(l, 600, 'b', 'allin').kind, 'tie');
  assert.equal(applyBid(l, 600, 'c', 'allin').kind, 'tie');
  assert.deepEqual(resolveLot(l), { type: 'tie', players: ['a', 'b', 'c'] });
});

test('同價之後有人出更高，同價就解除', () => {
  const l = lot();
  applyBid(l, 600, 'a', 'allin');
  applyBid(l, 600, 'b', 'allin');
  applyBid(l, 1000, 'c', 'step', 100);
  assert.deepEqual(resolveLot(l), { type: 'sold', winner: 'c', price: 700 });
});

test('用加價鍵剛好加到同價不算同價（只有全押才算）', () => {
  const l = lot();
  applyBid(l, 1000, 'a', 'step', 100);
  assert.equal(applyBid(l, 100, 'b', 'step', 100).error, 'not_enough');
  assert.equal(applyBid(l, 100, 'b', 'allin').kind, 'tie');
});

test('沒人出價就流標', () => {
  assert.deepEqual(resolveLot(lot()), { type: 'pass' });
});

test('秒數對決最接近的贏；抽牌最大的贏', () => {
  assert.deepEqual(closestTo({ a: 4.9, b: 5.3, c: 6 }, 5), ['a']);
  assert.deepEqual(closestTo({ a: 4.8, b: 5.2 }, 5), ['a', 'b']);
  assert.deepEqual(highestDraw({ a: 3, b: 12, c: 12 }), ['b', 'c']);
});

test('設定值清理', () => {
  assert.equal(cleanBudget(777), 1000);
  assert.equal(cleanBudget(2000), 2000);
  assert.equal(cleanMaxPlayers(99), 40);
  assert.equal(cleanMaxPlayers(1), 3);
  assert.deepEqual(roundsFor('angelDevil'), ['angel', 'devil']);
});

test('介紹方式投票：多的贏、同票或全棄票隨機；匿名爆料不會抽到上台題', async () => {
  const { tallyVotes, promptsFor } = await import('../src/game.js');
  assert.equal(tallyVotes({ a: 'stage', b: 'stage', c: 'secret' }).mode, 'stage');
  const tie = tallyVotes({ a: 'stage', b: 'secret' }, () => 0.9);
  assert.equal(tie.random, true);
  assert.equal(tie.mode, 'secret');
  assert.equal(tallyVotes({ a: 'skip' }).random, true);
  assert.ok(!promptsFor('secret').some((p) => p.key === 'act'));
  assert.ok(promptsFor('stage').some((p) => p.key === 'act'));
});

test('題目投票：最多票的贏，同票從最高票的隨機；候選 3 題不重複', async () => {
  const { tallyChoice, promptCandidates } = await import('../src/game.js');
  assert.equal(tallyChoice({ a: 'idiom', b: 'idiom', c: 'shake' }, ['idiom', 'shake', 'peek']).choice, 'idiom');
  const tie = tallyChoice({ a: 'idiom', b: 'shake' }, ['idiom', 'shake', 'peek'], () => 0.99);
  assert.equal(tie.random, true);
  assert.equal(tie.choice, 'shake');
  const c = promptCandidates('secret');
  assert.equal(new Set(c).size, c.length);
  assert.equal(c.length, 6);
  assert.ok(!c.includes('act'));
});
