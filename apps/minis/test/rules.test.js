import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP_MS, newMini, advanceMini, submitMini, tickMini, miniTickAt, miniAllIn, miniPublic, miniHost, miniYou, rankOf, jokerRound, countRound, spotRound, STICKERS, SCENES, COUNT_SCENES, mathQuestion, COLORS, colorMatch, SYNC_LEAD } from '../rules.js';

const TYPES = ['joker', 'count', 'spot', 'math', 'color', 'tap', 'react', 'seconds', 'chicken', 'tug', 'relay', 'sync', 'minority', 'draw'];
const ids = (n) => Array.from({ length: n }, (_, i) => `p${i}`);

// 每一個階段都讓大家亂交一次，走到 result
function playThrough(type, n, opts, check = () => {}) {
  let now = 1000;
  const ev = newMini(type, ids(n), { now, seq: 1, ...opts });
  for (let guard = 0; ev.stage !== 'result'; guard += 1) {
    assert.ok(guard < 600, `${type} 走不到結果`);
    check(ev);
    const stage = ev.stage;
    if (type === 'relay' && stage === 'play') {
      now = Math.min(miniTickAt(ev), now + 300);
      const l = ev.extra.lights.find((x) => x.holder && x.holder !== 'p0');
      if (l) submitMini(ev, l.holder, {}, now);
      tickMini(ev, now);
      if (ev.stage === 'play' && now < ev.at) continue;
    } else if (['answer', 'play', 'go', 'fuse', 'shoot', 'beat'].includes(stage)) {
      ev.players.forEach((id, i) => submitMini(ev, id, { round: ev.round, v: type === 'minority' ? i % 2 : 300 + i * 40, n: 5 + i, pick: i % 4, ms: 500 * i, hex: '#d23b30' }, now));
    }
    if (ev.stage === stage) {
      now = ev.at;
      advanceMini(ev, now);
    }
  }
  return ev;
}

test('14 個小遊戲都走得到結果，分數在 0～100', () => {
  for (const type of TYPES) for (const n of [2, 7, 40]) {
    const ev = playThrough(type, n);
    for (const id of ev.players) assert.ok(ev.points[id] >= 0 && ev.points[id] <= 100, `${type} ${ev.points[id]}`);
    assert.equal(ev.at, null);
    const { ranking, out } = rankOf(ev, ev.players);
    assert.equal(ranking.length + out.length, n);
    JSON.stringify([miniPublic(ev), miniYou(ev, 'p0')]);
  }
});

test('公布之前，公開狀態看不到答案、題目內容和別人的成績', () => {
  for (const type of ['joker', 'count', 'spot', 'math', 'color', 'sync', 'chicken']) {
    playThrough(type, 5, {}, (ev) => {
      if (['reveal', 'result'].includes(ev.stage)) return;
      const e = miniPublic(ev);
      for (const k of ['answer', 'correct', 'show', 'shots', 'hits', 'fuse', 'scores', 'points']) assert.ok(!(k in e), `${type} ${ev.stage} 漏了 ${k}`);
      if (ev.stage === 'show') assert.ok(!('options' in e) && miniHost(ev));
    });
  }
});

test('賓果的心算只出一題：沒有公布那一步，答對的照快慢排', () => {
  const ev = newMini('math', ids(3), { rounds: 1 });
  advanceMini(ev); advanceMini(ev);
  const right = ev.extra.answer;
  submitMini(ev, 'p0', { pick: right, ms: 900 });
  submitMini(ev, 'p1', { pick: right, ms: 500 });
  assert.ok(!miniAllIn(ev, ids(3)));
  submitMini(ev, 'p2', { pick: (right + 1) % 4, ms: 100 });
  assert.ok(miniAllIn(ev, ids(3)));
  advanceMini(ev); advanceMini(ev);
  assert.equal(ev.stage, 'result');
  assert.deepEqual(rankOf(ev, ids(3)).ranking, ['p1', 'p0']);
});

test('題目：答案都在選項裡而且只有一個對', () => {
  for (let i = 0; i < 300; i += 1) for (const r of [0, 1, 2]) {
    const j = jokerRound(r);
    let at = j.show.start;
    for (const [a, b] of j.show.moves) at = at === a ? b : at === b ? a : at;
    assert.equal(at, j.answer);
    const c = countRound(r);
    assert.equal(c.show.items.filter((x) => x.e === c.ask).length, c.options[c.answer]);
    assert.equal(new Set(c.options).size, 4);
    for (const x of c.show.items) for (const v of [...x.from, ...x.to]) assert.ok(v >= 5 && v <= 95);
    const s = spotRound(r);
    assert.deepEqual(s.options.map((x) => s.show.items.includes(x)), s.options.map((_, k) => k === s.answer));
    const q = mathQuestion(Math.random, r);
    assert.equal(new Set(q.options).size, 4);
    assert.equal(eval(q.text.replace(/×/g, '*')), q.options[q.answer]);
  }
});

test('傳燈：只有亮到的人按才算，沒按的人會自動傳下去', () => {
  const ev = newMini('relay', ids(4), { now: 0 });
  advanceMini(ev, 0); advanceMini(ev, 0);
  const [a] = ev.extra.lights;
  const holder = a.holder;
  const mate = ids(4).find((id) => id !== holder && ev.extra.teams[id] === 0);
  assert.equal(submitMini(ev, mate, {}, 100), '');
  assert.equal(submitMini(ev, holder, {}, 100), 'live');
  assert.equal(a.n, 1);
  assert.equal(a.holder, mate);
  assert.equal(tickMini(ev, 200), false);
  assert.equal(tickMini(ev, miniTickAt(ev)), true);
});

test('傳燈：同一隊裡按得快的分數高，一次都沒按的 0 分', () => {
  const ev = newMini('relay', ids(6), { now: 0 });
  advanceMini(ev, 0); advanceMini(ev, 0);
  const lazy = ev.extra.lights[1].holder;
  const fast = ev.extra.lights[0].holder;
  let now = 0;
  while (ev.stage === 'play' && now < 45000) {
    now += 100;
    tickMini(ev, now);
    ev.extra.lights.forEach((l) => {
      if (ev.stage !== 'play' || !l.holder || l.holder === lazy) return;
      const need = l.holder === fast ? 300 : 700;
      if (now - l.since >= need) submitMini(ev, l.holder, { v: need }, now);
    });
  }
  if (ev.stage === 'collect') advanceMini(ev, now);
  assert.equal(ev.stage, 'result');
  const mates = ids(6).filter((id) => ev.extra.teams[id] === 0 && id !== fast);
  assert.equal(ev.points[fast], 100);
  mates.forEach((id) => assert.equal(ev.points[id], 77));
  assert.equal(ev.points[lazy], 0);
  assert.equal(miniPublic(ev).react[fast], 300);
});

test('同拍：準的比較高分，上一回合晚到的不收', () => {
  const ev = newMini('sync', ids(2), { now: 0 });
  advanceMini(ev, 0); advanceMini(ev, 0);
  const beat = SYNC_LEAD + 7 * ev.extra.p;
  assert.equal(submitMini(ev, 'p0', { v: beat, round: 1 }), '');
  submitMini(ev, 'p0', { v: beat, round: 0 });
  submitMini(ev, 'p1', { v: beat + 300, round: 0 });
  advanceMini(ev); advanceMini(ev);
  assert.equal(ev.points.p0, 30);
  assert.ok(ev.points.p1 < 15);
  assert.equal(miniPublic(ev).hits.p1, 300);
});

test('拍顏色：一樣是 100，暗一點還是高分，每個目標最像的都是自己', () => {
  for (const c of COLORS) {
    assert.equal(colorMatch(c.hex, c.hex), 100);
    for (const o of COLORS) if (o !== c) assert.ok(colorMatch(c.hex, o.hex) < 70, `${c.id} vs ${o.id} ${colorMatch(c.hex, o.hex)}`);
  }
  assert.ok(colorMatch('#d23b30', '#a83a30') > 70);
  assert.ok(colorMatch('#d23b30', '#808080') < 40);
  assert.ok(colorMatch('#d23b30', '#2f6cc4') < 10);
});

test('貼紙和場景：代號跟 stickers.js 的圖對得上，貼的位置不會出界', async () => {
  const { readFile } = await import('node:fs/promises');
  const window = {};
  new Function('window', await readFile(new URL('../stickers.js', import.meta.url), 'utf8'))(window);
  assert.deepEqual([...STICKERS].sort(), window.WoohopStickers.ids.sort());
  assert.deepEqual([...SCENES, ...COUNT_SCENES].sort(), window.WoohopStickers.scenes.sort());
  for (let i = 0; i < 300; i += 1) for (const p of spotRound(i % 3).show.at) assert.ok(p.x > 8 && p.x < 92 && p.y > 14 && p.y < 86);
});

test('心裡讀秒：三回合 5～12 秒、不重複、由低到高；一回合固定 10 秒', () => {
  for (let k = 0; k < 200; k += 1) {
    const ev = newMini('seconds', ['a', 'b']);
    const seen = [];
    while (ev.stage !== 'result') {
      advanceMini(ev);
      if (ev.stage !== 'play') continue;
      seen.push(ev.extra.target);
      assert.equal(submitMini(ev, 'a', { v: ev.extra.target * 1000 }), 'saved');
    }
    assert.equal(seen.length, 3);
    assert.ok(seen[0] >= 5 && seen[0] < seen[1] && seen[1] < seen[2] && seen[2] <= 12, seen.join());
    assert.equal(ev.points.a, 100);
  }
  const one = newMini('seconds', ['a'], { rounds: 1 });
  advanceMini(one); advanceMini(one);
  assert.equal(one.extra.target, 10);
  assert.equal(one.ms, 20000);
});

test('說明：每一步的秒數跟句子數一樣多，總秒數就是說明的時間', async () => {
  const { readFile } = await import('node:fs/promises');
  const text = await readFile(new URL('../locales/more.zh-TW.js', import.meta.url), 'utf8');
  for (const [type, list] of Object.entries(STEP_MS)) {
    const line = text.match(new RegExp(`steps_${type}: \\[(.*?)\\],`))[1];
    assert.equal(line.split("', '").length, list.length, type);
    const long = newMini(type, ids(8), {});
    advanceMini(long);
    assert.equal(long.ms, 15000); // 賓果的說明還是一整段字
    const ev = newMini(type, ids(8), { showSteps: true });
    advanceMini(ev);
    assert.equal(ev.stage, 'ready');
    assert.equal(ev.ms, list.reduce((a, b) => a + b, 0), type);
    assert.deepEqual(miniPublic(ev).steps, list);
  }
});

test('數數看、哪個出現過：布幕的時間另外加，記的時間不會變少', () => {
  for (const type of ['count', 'spot']) {
    const ev = newMini(type, ids(3), {});
    advanceMini(ev); advanceMini(ev);
    assert.equal(ev.stage, 'show');
    const { wait, ms } = miniHost(ev);
    assert.equal(wait, 2000);
    assert.equal(ev.ms, wait + 300 + ms);
  }
});

test('看分組：showTeams 時分隊的才多一個 teams 階段，名單公開；其他遊戲沒有', () => {
  for (const type of TYPES) {
    const ev = newMini(type, ids(8), { showTeams: true });
    advanceMini(ev);
    const team = ['tug', 'relay', 'sync'].includes(type);
    assert.equal(ev.stage, team ? 'teams' : 'ready', type);
    if (!team) continue;
    assert.equal(Object.keys(miniPublic(ev).teams).length, 8);
    advanceMini(ev);
    assert.equal(ev.stage, 'ready');
  }
});

test('少數決三題：題目不重複；人少的那邊滿分，一樣多各一半，全選同一邊 0 分', () => {
  const ev = newMini('minority', ids(4), {});
  assert.equal(ev.rounds, 3);
  const [a, b, c, d] = ev.players;
  const votes = [[0, 1, 1, 1], [0, 0, 1, 1], [0, 0, 0, 0]];
  const got = [[30, 0, 0, 0], [18, 18, 18, 18], [0, 0, 0, 0]];
  const asked = [];
  advanceMini(ev);
  advanceMini(ev);
  votes.forEach((pick, r) => {
    asked.push(ev.extra.q);
    [a, b, c, d].forEach((id, i) => submitMini(ev, id, { round: r, v: pick[i] }));
    advanceMini(ev);
    advanceMini(ev);
    assert.equal(ev.stage, 'reveal');
    assert.deepEqual([a, b, c, d].map((id) => ev.extra.got[id]), got[r]);
    advanceMini(ev);
  });
  assert.equal(new Set(asked).size, 3);
  assert.equal(ev.stage, 'result');
});
