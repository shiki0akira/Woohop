import test from 'node:test';
import assert from 'node:assert/strict';
import { RaffleRoom } from '../src/room.js';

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
  const room = new RaffleRoom(ctx, {});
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

test('主持人不用按：停的那幾步有倒數，暫停就停住、繼續再重新數', async () => {
  const host = new Socket();
  const sockets = [host];
  const ctx = { getWebSockets: () => sockets, storage: { get: async () => undefined, put: async () => {}, setAlarm: async () => {} } };
  const room = new RaffleRoom(ctx, {});
  await room.fetch(new Request('https://room/create', { method: 'POST', body: JSON.stringify({ code: 'TEST', hostId: 'host', lang: 'zh-TW', count: 0 }) }));
  const say = (s, m) => room.webSocketMessage(s, JSON.stringify(m));
  await say(host, { t: 'hello', clientId: 'host' });
  for (const id of ['a', 'b', 'c']) {
    const s = new Socket();
    sockets.push(s);
    await say(s, { t: 'hello', clientId: id, nickname: id });
  }
  await say(host, { t: 'startGame' }); // 單純抽獎：直接看獎品
  assert.ok(room.room.holdAt > Date.now());
  await say(host, { t: 'pause', on: true });
  assert.equal(room.room.holdAt, 0);
  await room.alarm();
  assert.equal(room.room.event.stage, 'gifts');
  await say(host, { t: 'pause', on: false });
  room.room.holdAt = Date.now();
  await room.alarm();
  assert.equal(room.room.event.stage, 'drop');
});
