/*
 * 本機試玩用的機器人：node test/bots.mjs 房號 [人數=8] [網址=http://localhost:8803]
 * 會加入房間、自己蓋章、按賓果、玩小遊戲、選格子。Ctrl+C 結束。
 */
const NAMES = ['小明', '阿華', '美玲', 'Kevin', '佩珊', '大偉', '小魚', '阿德', '怡君', '志豪', '雅婷', '家豪', '名字比較長的同事', '宗翰', '淑芬', '建宏'];
const wait = (min, max) => new Promise((r) => setTimeout(r, min + Math.random() * (max - min)));

// 各小遊戲亂玩一下：大多還算像樣，偶爾出包
async function playMini(ev, you, id, i, send, now) {
  if (!you || !you.in) return;
  const go = (extra) => send({ t: 'mini', round: ev.round, ...extra });
  const oops = Math.random() < 0.12;
  if (ev.stage === 'answer') {
    const ms = 900 + Math.random() * 4500;
    await wait(ms, ms);
    go({ pick: Math.floor(Math.random() * ev.options.length), ms });
  }
  if (ev.stage === 'shoot') {
    await wait(2000, 9000);
    const near = [1, 3, 5].map((k) => Math.max(0, Math.min(255, Math.round(parseInt(ev.color.hex.slice(k, k + 2), 16) + (Math.random() - 0.5) * 40 * (i + 1)))));
    go({ hex: '#' + near.map((x) => x.toString(16).padStart(2, '0')).join('') });
  }
  if (ev.type === 'react' && (ev.stage === 'go' || (ev.stage === 'wait' && oops))) {
    const ms = 250 + Math.random() * 600;
    await wait(ms, ms);
    go({ v: ev.stage === 'go' ? Math.round(ms) : -1 });
  }
  if (ev.type === 'chicken' && ev.stage === 'fuse') {
    const ms = 1500 + Math.random() * 7000;
    await wait(ms, ms);
    go({ v: now().stage === 'fuse' ? Math.round(ms) : 60000 });
  }
  if (ev.type === 'sync' && ev.stage === 'beat') {
    const ms = 1200 + 7 * ev.p + (Math.random() + Math.random() - 1) * 350;
    await wait(ms, ms);
    if (!oops) go({ v: Math.round(ms) });
  }
  if (ev.stage !== 'play') return;
  if (ev.type === 'draw') {
    await wait(1500, 6000);
    go({ v: Math.floor(Math.random() * 5) });
  }
  if (ev.type === 'tap') {
    let v = 0;
    for (const end = Date.now() + 9400; Date.now() < end; await wait(...(ev.players.length > 40 ? [900, 1100] : [300, 420]))) {
      const n = 1 + Math.floor(Math.random() * 3);
      v += n;
      go({ n }); // 途中：大螢幕跳 +1
    }
    go({ v });
  }
  if (ev.type === 'minority') {
    await wait(1500, 6000);
    go({ v: Math.random() < 0.6 ? 0 : 1 });
  }
  if (ev.type === 'seconds') {
    const ms = ev.target * 1000 + (Math.random() + Math.random() - 1) * 1800;
    await wait(ms, ms);
    go({ v: Math.round(ms) });
  }
  while (ev.type === 'tug' && now().type === 'tug' && now().stage === 'play') {
    go({ n: 1 + Math.floor(Math.random() * 4) });
    await wait(...(ev.players.length > 40 ? [900, 1100] : [350, 500])); // 大房間的手機每秒送一次
  }
}

async function relay(ev, id, send, light) {
  const l = ev.lights && ev.lights.find((x) => x.holder === id);
  const at = l ? `${ev.seq}|${l.n}` : '';
  if (!l || light.at === at) return;
  light.at = at;
  await wait(350, 900);
  send({ t: 'mini' });
}

export function startBots(origin, code, count) {
  let stopped = false;
  const sockets = [];
  for (let i = 0; i < count; i += 1) setTimeout(() => stopped || join(i), i * 60); // 錯開加入，像真的有人在掃碼
  return () => {
    stopped = true;
    sockets.forEach((ws) => ws.close());
  };

  function join(i) {
    const id = `bot-${i}`;
    const ws = new WebSocket(`${origin.replace('http', 'ws')}/yearend/bingo/api/rooms/${code}/ws`);
    sockets[i] = ws;
    const send = (m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
    let seen = '';
    let latest = {};
    const light = { at: '' };
    ws.onopen = () => send({ t: 'hello', clientId: id, nickname: NAMES[i % NAMES.length] + (i >= NAMES.length ? i : ''), avatar: '' });
    ws.onmessage = async ({ data }) => {
      const msg = JSON.parse(data);
      // 傳燈傳到自己：等一下就按（latest 是最新的事件）
      if (msg.t === 'mini') Object.assign(latest, msg.patch);
      if (msg.t === 'state') latest = msg.state.event || {};
      if (latest.type === 'relay' && latest.stage === 'play') relay(latest, id, send, light);
      if (msg.t === 'error') console.log(id, msg.code);
      if (msg.t !== 'state') return;
      const you = msg.you;
      const card = you && you.card;
      // 蓋章：晚一點點，每次蓋一格（蓋完伺服器會再送狀態來）
      const k = card ? card.nums.findIndex((n, j) => !card.marks[j] && msg.state.game && (msg.state.game.called || []).includes(n)) : -1;
      if (k >= 0 && !msg.state.event) setTimeout(() => send({ t: 'stamp', cell: k }), 300 + Math.random() * 1200);
      if (you && you.canBingo && !you.claimed) setTimeout(() => send({ t: 'bingo' }), 800);
      const ev = msg.state.event;
      const at = ev ? `${ev.seq}|${ev.stage}` : '';
      if (!ev || at === seen) return;
      if (ev.kind === 'mini' && ev.stage === 'pick' && !ev.shown) return; // 跟真的手機一樣：大螢幕公布完才能選
      seen = at;
      if (you && you.pick === 'todo') {
        await wait(2000, 7000);
        return send({ t: 'pick', cell: card.marks.findIndex((m, j) => !m && j !== 12) });
      }
      if (ev.kind === 'mini') return playMini(ev, you && you.mini, id, i, send, () => latest);
    };
    ws.onclose = (e) => {
      if (stopped || ['room_closed', 'kicked', 'room_expired', 'room_not_found'].includes(e.reason)) return;
      setTimeout(() => join(i), 1000);
    };
  }
}

if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('bots.mjs')) {
  const [code, count = '8', origin = 'http://localhost:8803'] = process.argv.slice(2);
  if (!code) throw new Error('要給房號');
  startBots(origin, code, Number(count));
}
