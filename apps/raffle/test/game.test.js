import test from 'node:test';
import assert from 'node:assert/strict';
import { pickGames, ticketsFor, prizeSlots, podiumPlan, drawTicket, cleanSettings, DEFAULT_COUNT, GAMES } from '../src/game.js';

test('抽小遊戲：人太少的時候不會抽到拔河、傳燈；試玩頁指定的照指定', () => {
  assert.ok(!pickGames(cleanSettings({ count: 99 }), 3).some((k) => ['tug', 'relay'].includes(k)));
  assert.equal(pickGames(cleanSettings({ count: 99 }), 10).length, GAMES.length);
  assert.deepEqual(pickGames(cleanSettings({ count: 1, pick: ['tug'] }), 2), ['tug']);
});

test('券：保底一張，每 100 分多一張', () => {
  assert.deepEqual([0, 99, 100, 250, 800].map(ticketsFor), [1, 1, 2, 3, 9]);
});

test('抽獎：照券數的比例，不會抽到 0 張的', () => {
  const hit = { a: 0, b: 0, c: 0 };
  for (let i = 0; i < 20000; i += 1) hit[drawTicket([{ id: 'a', tickets: 3 }, { id: 'b', tickets: 1 }, { id: 'c', tickets: 0 }])] += 1;
  assert.ok(Math.abs(hit.a / 20000 - 0.75) < 0.02);
  assert.equal(hit.c, 0);
  assert.equal(drawTicket([]), null);
});

test('獎比人多：先拿掉小獎', () => {
  const { prizes } = cleanSettings({});
  assert.deepEqual(prizeSlots(prizes, 3), [0, 1, 1]);
  assert.equal(prizeSlots(prizes, 40).length, 6);
});

test('設定：0 個小遊戲就是單純抽獎，不能選頒獎', () => {
  assert.equal(cleanSettings({}).count, DEFAULT_COUNT);
  assert.equal(cleanSettings({ count: 0, ending: 'podium', pick: ['joker'] }).ending, 'raffle');
  assert.equal(cleanSettings({ count: 0, pick: ['joker'] }).pick, null);
  assert.equal(cleanSettings({ count: 99 }).count, GAMES.length);
  assert.deepEqual(cleanSettings({ count: 1, pick: ['tap', 'color', 'nope'] }).pick, ['tap']);
});

test('照名次頒獎：第四名以後一個獎一排，可以沒有獎項', () => {
  const { prizes } = cleanSettings({});
  assert.deepEqual(podiumPlan(prizes, 10), { slots: [0, 1, 1, 2, 2, 2], lines: [2], steps: 4 });
  assert.deepEqual(podiumPlan([], 10), { slots: [], lines: [], steps: 3 });
  assert.equal(podiumPlan(prizes, 2).steps, 2);
  assert.deepEqual(cleanSettings({ count: 3, ending: 'podium', prizes: [] }).prizes, []);
  assert.ok(cleanSettings({ count: 3, ending: 'raffle', prizes: [] }).prizes.length);
});
