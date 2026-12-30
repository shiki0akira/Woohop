import test from 'node:test';
import assert from 'node:assert/strict';
import { YearendRoom } from '../src/room.js';

// 不經網路直接跑房間：假的連線只記下收到什麼
class Socket {
  constructor() { this.got = []; this.who = null; }
  send(x) { this.got.push(JSON.parse(x)); }
  serializeAttachment(v) { this.who = v; }
  deserializeAttachment() { return this.who; }
  close() {}
  get states() { return this.got.filter((m) => m.t === 'state'); }
}

test('很多人同時加入：更新併在一起送，自己馬上看到，最後大家都看到全部的人', async () => {
  const sockets = [];
  const ctx = { getWebSockets: () => sockets, storage: { get: async () => undefined, put: async () => {}, setAlarm: async () => {} } };
  const room = new YearendRoom(ctx, {});
  await room.fetch(new Request('https://room/create', { method: 'POST', body: JSON.stringify({ code: 'TEST', hostId: 'host', lang: 'zh-TW', maxPlayers: 40 }) }));
  const join = async (clientId, nickname) => {
    const s = new Socket();
    sockets.push(s);
    await room.webSocketMessage(s, JSON.stringify({ t: 'hello', clientId, nickname }));
    return s;
  };
  const host = await join('host');
  for (let i = 0; i < 40; i += 1) {
    const s = await join('p' + i, '玩家' + i);
    assert.ok(s.states.at(-1).state.players.some((p) => p.id === 'p' + i), '剛加入的人馬上看到自己');
  }
  await new Promise((r) => setTimeout(r, 400));
  assert.ok(host.states.length < 20, '大螢幕收到 ' + host.states.length + ' 次');
  for (const s of sockets) assert.equal(s.states.at(-1).state.players.length, 40);
});

test('人數上限：大房間要密碼，一般開房還是最多 40 人', async () => {
  const { default: worker } = await import('../src/worker.js');
  const open = async (body, key) => {
    let made = null;
    const env = { BIG_KEY: key, ROOM: { idFromName: (x) => x, get: () => ({ fetch: async (_, init) => { made = JSON.parse(init.body); return new Response('{}'); } }) } };
    const res = await worker.fetch(new Request('https://x/yearend/bingo/api/rooms', { method: 'POST', body: JSON.stringify({ hostId: 'h', maxPlayers: 300, ...body }) }), env);
    return [res.status, made && made.maxPlayers];
  };
  assert.deepEqual(await open({}, 'abc'), [200, 40]);
  assert.deepEqual(await open({ big: 'abc' }, 'abc'), [200, 300]);
  assert.deepEqual(await open({ big: 'nope' }, 'abc'), [403, null]);
  assert.deepEqual(await open({ big: 'abc' }, undefined), [403, null]);
});

test('這一球有人要賓果：大螢幕先等賓果，再演聽牌', async () => {
  const { bingoComing } = await import('../src/game.js');
  const nums = Array.from({ length: 25 }, (_, i) => i + 1);
  const row = (n) => nums.map((_, i) => (i < n ? 1 : 0));
  const g = (marks, called, extra = {}) => ({ cards: { a: { nums, marks } }, called, winners: [], claims: [], ...extra });
  assert.equal(bingoComing(g(row(4), [1, 2, 3, 4, 5])), true); // 開出來了、還沒蓋
  assert.equal(bingoComing(g(row(5), [1, 2, 3, 4, 5])), true); // 蓋好了、還沒按
  assert.equal(bingoComing(g(row(5), [1, 2, 3, 4, 5], { claims: ['a'] })), false);
  assert.equal(bingoComing(g(row(5), [1, 2, 3, 4, 5], { winners: [{ id: 'a' }] })), false);
  assert.equal(bingoComing(g(row(4), [1, 2, 3, 4, 5, 60])), false); // 上一球就該蓋的人不等，不然聽牌永遠不演
});
