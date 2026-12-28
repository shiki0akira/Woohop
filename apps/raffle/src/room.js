/*
 * 一個房間 = 一個 Durable Object instance（idFromName(房號)）。架構照賓果大亂鬥（apps/yearend/src/room.js）：
 * WebSocket 用 Hibernation API，喚醒後記憶體會清空，所以每次改動都寫回 storage，連線身分放在 attachment。
 *
 * 摸彩券作戰的流程（老闆 2026-12-21 定案）：
 *   lobby  主持人（大螢幕）開房，大家掃 QR 加入
 *   play   intro 紅布幕歡迎、介紹怎麼玩 → gifts 獎品亮相（介紹演完自動往下，獎品等主持人按）→ 小遊戲一個接一個（規則在共用的 apps/minis/rules.js）：spin 拉霸 → ready 說明 → 各遊戲自己的階段 → result 這關得分 → rank 目前排名（最後一關不看，直接發獎）
 *   raffle count 分數換券 → drop 大家用手機把券丟進箱子 → prize 先秀這次抽什麼獎、抽幾位（換一個獎就秀一次）→ draw 同一個獎的下一位，等主持人抽 → shake 搖箱子 → show 揭曉
 *   podium 照名次頒獎：從最小的獎往上揭曉，最後是頒獎台的前三名
 *   done
 *
 * 時間一律送「還剩幾毫秒」（left），手機用自己的時鐘算截止時間，不怕手機和伺服器時間不一樣。
 * 小遊戲的題目內容只送給大螢幕，抽中的人到 show 才送出去，手機不會先知道。
 */

import { newMini, advanceMini, submitMini, tickMini, miniTickAt, miniAllIn, miniPublic, miniHost, miniYou, relayPublic, tapsOf } from '../../minis/rules.js';
import { MIN_PLAYERS, cleanText, cleanMaxPlayers, cleanSettings, pickGames, ticketsFor, prizeSlots, podiumPlan, drawTicket } from './game.js';

const IDLE_MS = 3 * 60 * 60 * 1000; // 3 小時沒有人動作就清空房間
const MAX_NICKNAME_LENGTH = 16;
const LIVE_MS = 300; // 拔河一直有人點，不能每下都廣播
const DROP_MS = 25000; // 丟券：時間到沒丟的系統幫丟
const DROP_END_MS = 1200; // 都丟完了：最後一張飛進箱子（1.1 秒）就直接往下，不等倒數（老闆 12/23）
const SHAKE_MS = 1800; // 原本 3.5 秒，太久（老闆 12/23）
const INTRO_MS = { raffle: 20400, podium: 16400 }; // 布幕 3.8 秒＋介紹（每步 4 秒）＋0.6 秒，演完自動往下
// 等主持人按的那幾步，多久自動往下：[大螢幕沒說演完時的保底, 演完之後再停多久]
const HOLD_MS = {
  gifts: [15000, 4000], result: [10000, 4500], rank: [12000, 7000], count: [9000, 9000], prize: [6500, 6500],
  draw: [3500, 3500], show: [14000, 7000], podium: [5000, 5000],
};
const MERGE_MS = 250; // 同一步裡的更新併在一起送：人多一起作答時，不用每個人交一次就把整份名單送給全部手機

export class RaffleRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.room = null;
    this.liveTimer = null;
    this.mergeTimer = null;
    this.sentKey = '';
    this.sentAt = 0;
    this.changes = 0;
  }

  async loadRoom() {
    if (!this.room) this.room = (await this.ctx.storage.get('room')) ?? null;
    return this.room;
  }

  async saveRoom({ touch = false } = {}) {
    if (touch) this.room.lastActive = Date.now();
    // 主持人不用一直按（老闆 12/28）：畫面演完停一下就自動往下；暫停中就等主持人按
    const wait = this.room.paused ? null : this.holdOf(this.room);
    if (!wait) Object.assign(this.room, { holdAt: 0, holdKey: '' });
    else if (this.room.holdKey !== wait.key) Object.assign(this.room, { holdAt: Date.now() + wait.ms, holdKey: wait.key });
    await this.ctx.storage.put('room', this.room);
    const times = [(this.room.lastActive || Date.now()) + IDLE_MS];
    const ev = this.room.event;
    if (ev && ev.at) times.push(ev.at);
    if (this.room.holdAt) times.push(this.room.holdAt);
    if (ev && ev.kind === 'game' && miniTickAt(ev)) times.push(miniTickAt(ev));
    await this.ctx.storage.setAlarm(Math.min(...times));
  }

  // 現在這一步要停多久才自動往下；不是「等主持人按」的那幾步就回傳 null
  holdOf(room) {
    const ev = room.event;
    if (!ev || room.phase === 'done' || ev.at) return null;
    const name = ev.kind === 'raffle' || ev.kind === 'intro' || (ev.kind === 'game' && ev.stage === 'result') ? ev.stage : ev.kind;
    const ms = HOLD_MS[name];
    if (!ms || (ev.kind === 'game' && ev.stage !== 'result')) return null;
    const shown = ev.shownKey === eventKey(ev); // 大螢幕演完會說一聲，從那時候開始算；一直沒說就用保底的
    return { key: `${eventKey(ev)}|${shown}`, ms: shown ? ms[1] : ms[0] };
  }

  async commit(room) {
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === '/create') return this.handleCreate(request);
    if (path === '/info') return this.handleInfo();
    if (path === '/ws') return this.handleUpgrade(request);
    return new Response('Not found', { status: 404 });
  }

  async handleCreate(request) {
    if (await this.loadRoom()) return jsonResponse({ error: 'room_exists' }, 409);
    const { code, hostId, lang, maxPlayers, prizes, ending, count, pick } = await request.json();
    this.room = {
      code,
      hostId,
      lang,
      maxPlayers: cleanMaxPlayers(maxPlayers),
      createdAt: Date.now(),
      lastActive: Date.now(),
      phase: 'lobby',
      settings: cleanSettings({ prizes, ending, count, pick }),
      players: {}, // { [id]: { nickname, avatar, joinedAt } }
      points: {}, // { [id]: 總分 }，只有打完的關卡才算進來
      games: [], // 這一場玩哪幾個
      index: 0,
      raffle: null,
      event: null,
      seq: 0,
    };
    await this.saveRoom({ touch: true });
    return jsonResponse({ ok: true, code });
  }

  async handleInfo() {
    const room = await this.loadRoom();
    if (!room) return jsonResponse({ error: 'room_not_found' }, 404);
    return jsonResponse({ code: room.code, playerCount: Object.keys(room.players).length, phase: room.phase });
  }

  async handleUpgrade(request) {
    if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') {
      return new Response('Expected websocket', { status: 426 });
    }
    if (!(await this.loadRoom())) return new Response('room_not_found', { status: 404 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(ws, raw) {
    const before = this.changes;
    await this.handleMessage(ws, raw);
    // 別人的畫面晚一點點沒關係，自己按的要馬上有反應
    if (this.mergeTimer && this.changes !== before) this.sendState(this.room, ws);
  }

  async handleMessage(ws, raw) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return this.sendError(ws, 'bad_message');
    }
    if (!msg || typeof msg !== 'object') return this.sendError(ws, 'bad_message');

    const room = await this.loadRoom();
    if (!room) return this.sendError(ws, 'room_not_found', true);

    if (msg.t === 'hello') return this.handleHello(ws, room, msg);
    if (msg.t === 'ping') return ws.send(JSON.stringify({ t: 'pong' }));

    const who = ws.deserializeAttachment();
    if (!who) return this.sendError(ws, 'not_joined');

    if (who.clientId !== room.hostId) {
      if (msg.t === 'leave') return this.handleLeave(ws, room, who);
      if (msg.t === 'mini') return this.handleMini(room, who.clientId, msg);
      if (msg.t === 'drop') return this.handleDrop(room, who.clientId, msg);
      return this.sendError(ws, 'player_only');
    }

    switch (msg.t) {
      case 'setSettings':
        if (room.phase !== 'lobby') return;
        room.settings = cleanSettings({ ...room.settings, ...msg });
        return this.commit(room);
      case 'startGame':
        return this.handleStart(ws, room);
      case 'next':
        // 帶著按的時候那一步的編號：連點兩下不會跳掉一步
        if (room.event && msg.key !== eventKey(room.event)) return;
        room.paused = false; // 停住之後按下一步＝忙完了，後面照樣自動
        return this.handleNext(room);
      case 'shown':
        // 大螢幕公布完了，手機才可以說結果（老闆 12/23：手機不能搶先）
        if (!room.event || msg.key !== eventKey(room.event)) return;
        room.event.shownKey = msg.key;
        return this.commit(room);
      case 'pause': // 頒獎、等人上台的時候停住，不自動往下
        room.paused = !!msg.on;
        return this.commit(room);
      case 'redraw':
        return this.handleRedraw(room, msg);
      case 'kick':
        return this.handleKick(ws, room, msg);
      case 'close':
        return this.handleClose();
      default:
        return this.sendError(ws, 'unknown_message');
    }
  }

  // 斷線的那條連線這時候還在 getWebSockets() 裡，先清掉身分，才會馬上顯示離線
  async dropSocket(ws) {
    try {
      ws.serializeAttachment(null);
    } catch {
      /* 已經關了 */
    }
    const room = await this.loadRoom();
    if (room) this.broadcast(room);
  }

  webSocketClose(ws) {
    return this.dropSocket(ws);
  }

  webSocketError(ws) {
    return this.dropSocket(ws);
  }

  /* ---------- 加入：主持人（大螢幕）不用暱稱、不在名單 ---------- */

  async handleHello(ws, room, msg) {
    const clientId = typeof msg.clientId === 'string' ? msg.clientId.slice(0, 64) : '';
    if (!clientId) return this.sendError(ws, 'bad_client_id', true);

    if (clientId === room.hostId) {
      ws.serializeAttachment({ clientId });
      ws.send(JSON.stringify({ t: 'welcome', you: { id: clientId, host: true } }));
      return this.broadcast(room);
    }

    const nickname = cleanText(msg.nickname, MAX_NICKNAME_LENGTH);
    if (!nickname) return this.sendError(ws, 'nickname_required');
    const known = room.players[clientId];
    if (!known && Object.keys(room.players).length >= room.maxPlayers) return this.sendError(ws, 'room_full', true);
    // 券都進箱子了就不能再加入；小遊戲中途可以，從下一關開始玩
    if (!known && !['lobby', 'play'].includes(room.phase)) return this.sendError(ws, 'game_over', true);

    room.players[clientId] = { nickname, avatar: cleanAvatar(msg.avatar), joinedAt: known?.joinedAt ?? Date.now() };
    ws.serializeAttachment({ clientId });
    ws.send(JSON.stringify({ t: 'welcome', you: { id: clientId, host: false, nickname } }));
    await this.commit(room);
  }

  /* ---------- 流程 ---------- */

  setEvent(room, ev) {
    room.seq += 1;
    room.event = { at: null, ...ev, seq: room.seq };
  }

  startMini(room) {
    this.setEvent(room, newMini(room.games[room.index], Object.keys(room.players), { kind: 'game', showTeams: true, showSteps: true }));
  }

  async handleStart(ws, room) {
    if (room.phase !== 'lobby') return;
    if (Object.keys(room.players).length < MIN_PLAYERS) return this.sendError(ws, 'need_players');
    room.phase = 'play';
    room.games = pickGames(room.settings, Object.keys(room.players).length);
    room.index = 0;
    room.points = {};
    // 單純抽獎不用介紹玩法，布幕拉開直接看獎品（獎項不會是空的）
    this.setEvent(room, { kind: 'intro', stage: room.games.length ? 'intro' : 'gifts', from: Date.now(), welcome: true, at: room.games.length ? Date.now() + INTRO_MS[room.settings.ending] : null });
    await this.commit(room);
  }

  // 排名看完：下一個小遊戲；都玩完了就換摸彩券
  nextGame(room) {
    if (room.index + 1 >= room.games.length) {
      this.startRaffle(room);
      return this.commit(room);
    }
    room.index += 1;
    this.startMini(room);
    return this.commit(room);
  }

  async handleNext(room) {
    const ev = room.event;
    if (!ev || room.phase === 'done') return;
    if (ev.kind === 'intro') {
      if (ev.stage === 'intro' && room.settings.prizes.length) this.setEvent(room, { kind: 'intro', stage: 'gifts', from: Date.now() });
      else if (room.games.length) this.startMini(room);
      else this.startRaffle(room);
      return this.commit(room);
    }
    if (ev.kind === 'rank') return this.nextGame(room);
    if (ev.kind === 'game') {
      if (ev.stage === 'ready' || ev.stage === 'teams') return this.advance(room);
      if (ev.stage !== 'result') return;
      if (room.index + 1 < room.games.length) {
        this.setEvent(room, { kind: 'rank', stage: 'rank', at: null, gain: ev.points });
      } else if (room.settings.ending === 'raffle') {
        // 最後一關也先公布名次再換摸彩券（老闆 12/23）。照名次頒獎的不行，會先破梗
        this.setEvent(room, { kind: 'rank', stage: 'rank', at: null, gain: ev.points });
      } else {
        room.phase = 'podium';
        this.setEvent(room, { kind: 'podium', stage: 'show', reveal: 0 });
      }
      return this.commit(room);
    }
    if (ev.kind === 'podium') {
      ev.reveal += 1;
      if (ev.reveal >= podiumPlan(room.settings.prizes, Object.keys(room.players).length).steps) room.phase = 'done';
      return this.commit(room);
    }
    if (ev.stage === 'count') {
      ev.stage = 'drop';
      ev.at = Date.now() + DROP_MS;
      return this.commit(room);
    }
    if (ev.stage === 'drop') return this.finishDrop(room);
    if (ev.stage === 'prize' || ev.stage === 'draw') return this.shake(room);
    if (ev.stage === 'show') {
      const r = room.raffle;
      const tierAt = () => r.slots[r.slots.length - 1 - r.winners.length];
      const tier = tierAt();
      r.winners.push({ id: r.current, tier, ...room.players[r.current] });
      r.current = null;
      if (r.winners.length >= r.slots.length || !this.entries(room).length) {
        room.phase = 'done';
        ev.stage = 'done';
      } else ev.stage = tierAt() === tier ? 'draw' : 'prize';
      return this.commit(room);
    }
  }

  /* ---------- 小遊戲：階段往下走（主持人按開始，或時間到） ---------- */

  async advance(room) {
    advanceMini(room.event);
    this.settle(room);
    await this.commit(room);
  }

  // 走到結果了：這關的分數加進總分
  settle(room) {
    const ev = room.event;
    if (ev.stage !== 'result' || ev.settled) return;
    ev.settled = true;
    for (const id of ev.players) if (room.players[id]) room.points[id] = (room.points[id] || 0) + (ev.points[id] || 0);
  }

  async handleMini(room, id, msg) {
    const ev = room.event;
    if (!ev || ev.kind !== 'game') return;
    const stage = ev.stage;
    const got = submitMini(ev, id, msg);
    if (!got) return;
    if (got === 'taps') return this.sendAll({ t: 'taps', n: tapsOf(msg) }, room.hostId);
    // 斷線的不等，免得一個人關掉手機就讓全場等到時間到
    const online = this.onlineIds();
    if (miniAllIn(ev, Object.keys(room.players).filter((p) => online.has(p)))) {
      advanceMini(ev); // → collect，大家都交了不用等晚到的
      return this.advance(room);
    }
    if (got === 'saved' || ev.stage !== stage) return this.commit(room);
    // 傳燈要馬上看到，但只送燈在誰那裡；拔河每 0.3 秒送一次
    if (ev.type === 'relay') {
      await this.saveRoom({ touch: true });
      return this.sendAll({ t: 'mini', patch: relayPublic(ev) });
    }
    if (this.liveTimer) return;
    this.liveTimer = setTimeout(async () => {
      this.liveTimer = null;
      if (this.room) await this.commit(this.room);
    }, LIVE_MS);
  }

  /* ---------- 摸彩 ---------- */

  startRaffle(room) {
    const tickets = {};
    for (const id of Object.keys(room.players)) tickets[id] = ticketsFor(room.points[id] || 0);
    room.phase = 'raffle';
    room.raffle = {
      tickets,
      dropped: {},
      slots: prizeSlots(room.settings.prizes, Object.keys(tickets).length),
      current: null,
      winners: [],
      absent: [], // 抽到但人不在，跳過的
    };
    // 單純抽獎沒有分數可以換，每人一張直接開始丟
    this.setEvent(room, room.games.length ? { kind: 'raffle', stage: 'count' } : { kind: 'raffle', stage: 'drop', at: Date.now() + DROP_MS });
  }

  async handleDrop(room, id, msg) {
    const ev = room.event;
    if (!ev || ev.kind !== 'raffle' || ev.stage !== 'drop' || !room.raffle.tickets[id]) return;
    const r = room.raffle;
    const n = Math.max(1, Math.min(Number(msg.n) | 0, 20));
    r.dropped[id] = Math.min(r.tickets[id], (r.dropped[id] || 0) + n);
    const online = this.onlineIds();
    const left = Object.keys(room.players).some((p) => online.has(p) && (r.dropped[p] || 0) < (r.tickets[p] || 0));
    if (!left && !ev.closing) {
      ev.full = true;
      ev.at = Math.min(ev.at, Date.now() + DROP_END_MS);
    }
    await this.commit(room);
  }

  // 時間到（或主持人按下一步）：沒丟完的系統幫丟
  async finishDrop(room) {
    const r = room.raffle;
    const left = Object.keys(r.tickets).reduce((n, id) => n + r.tickets[id] - (r.dropped[id] || 0), 0);
    r.dropped = { ...r.tickets };
    if (left > 0) {
      room.event.full = false;
      // 先在這一頁把剩下的券丟進箱子，演完才換到抽獎（老闆 12/23）；大螢幕一張隔 90ms、最多排 2.4 秒、每張飛 1.1 秒
      room.event.closing = true;
      room.event.at = Date.now() + Math.min(2400, left * 90) + 1600;
      return this.commit(room);
    }
    room.event.closing = false;
    room.event.full = false;
    room.event.stage = 'prize';
    room.event.at = null;
    await this.commit(room);
  }

  entries(room) {
    const r = room.raffle;
    const gone = new Set([...r.winners.map((w) => w.id), ...r.absent]);
    return Object.keys(room.players).filter((id) => r.tickets[id] && !gone.has(id)).map((id) => ({ id, tickets: r.tickets[id] }));
  }

  async shake(room) {
    const id = drawTicket(this.entries(room));
    if (!id) {
      room.phase = 'done';
      room.event.stage = 'done';
      room.event.at = null;
      return this.commit(room);
    }
    room.raffle.current = id;
    room.event.stage = 'shake';
    room.event.shownKey = null; // 整輪摸彩的編號都一樣，每抽一張要重新等
    room.event.at = Date.now() + SHAKE_MS;
    await this.commit(room);
  }

  // 抽到的人不在場：同一個獎重抽，他不會再被抽到
  async handleRedraw(room, msg) {
    if (room.event?.kind !== 'raffle' || room.event.stage !== 'show') return;
    room.paused = !!msg.paused; // 跳出「不在嗎？」的時候大螢幕會先停住，重抽就恢復原本的
    room.raffle.absent.push(room.raffle.current);
    room.raffle.current = null;
    await this.shake(room);
  }

  /* ---------- 名單：移出、離開、關房 ---------- */

  async handleKick(ws, room, msg) {
    const playerId = typeof msg.playerId === 'string' ? msg.playerId : '';
    if (!room.players[playerId]) return this.sendError(ws, 'no_such_player');
    delete room.players[playerId];
    for (const socket of this.ctx.getWebSockets()) {
      if (socket.deserializeAttachment()?.clientId !== playerId) continue;
      try {
        socket.send(JSON.stringify({ t: 'kicked' }));
        socket.serializeAttachment(null);
        socket.close(1000, 'kicked');
      } catch {
        /* 已經斷了 */
      }
    }
    await this.commit(room);
  }

  async handleLeave(ws, room, who) {
    // 正在揭曉他的名字時離開：名單留著，不然大螢幕會變成空白
    if (room.raffle?.current !== who.clientId) delete room.players[who.clientId];
    ws.serializeAttachment(null);
    await this.commit(room);
    try {
      ws.close(1000, 'left');
    } catch {
      /* 已經在關了 */
    }
  }

  async handleClose() {
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(JSON.stringify({ t: 'closed' }));
        socket.close(1000, 'room_closed');
      } catch {
        /* 已經斷了 */
      }
    }
    await this.ctx.storage.deleteAll();
    this.room = null;
  }

  /* ---------- 計時：事件的下一步、閒置清房 ---------- */

  async alarm() {
    const room = await this.loadRoom();
    if (!room) return;
    const now = Date.now();
    const ev = room.event;
    // 傳燈：有人一直沒按，自動傳給下一個
    if (ev && ev.kind === 'game' && tickMini(ev, now)) {
      this.settle(room);
      return this.commit(room);
    }
    if (ev && ev.at && ev.at <= now + 50) {
      if (ev.kind === 'game') return this.advance(room);
      if (ev.kind === 'rank') return this.nextGame(room);
      if (ev.kind === 'intro') return this.handleNext(room);
      if (ev.stage === 'drop') return this.finishDrop(room);
      if (ev.stage === 'shake') {
        ev.stage = 'show';
        ev.at = null;
        return this.commit(room);
      }
    }
    if (ev && room.holdAt && room.holdAt <= now + 50 && !room.paused) return this.handleNext(room);
    if ((room.lastActive || 0) + IDLE_MS <= now) {
      for (const socket of this.ctx.getWebSockets()) {
        try {
          socket.close(1000, 'room_expired');
        } catch {
          /* 已經斷了 */
        }
      }
      await this.ctx.storage.deleteAll();
      this.room = null;
      return;
    }
    await this.saveRoom();
  }

  /* ---------- 傳送 ---------- */

  onlineIds() {
    const online = new Set();
    for (const socket of this.ctx.getWebSockets()) {
      const who = socket.deserializeAttachment();
      if (who?.clientId) online.add(who.clientId);
    }
    return online;
  }

  // 換到下一步馬上送；同一步裡最多每 MERGE_MS 送一次，最後一次一定會送到
  broadcast(room) {
    this.changes += 1;
    const wait = `${room.phase}|${room.event ? eventKey(room.event) : ''}` === this.sentKey ? this.sentAt + MERGE_MS - Date.now() : 0;
    if (wait <= 0) return this.sendState(room);
    if (this.mergeTimer) return;
    this.mergeTimer = setTimeout(() => {
      this.mergeTimer = null;
      if (this.room) this.sendState(this.room);
    }, wait);
  }

  // only：只送給這一條連線
  sendState(room, only) {
    if (!room) return;
    if (!only) {
      clearTimeout(this.mergeTimer);
      this.mergeTimer = null;
      this.sentKey = `${room.phase}|${room.event ? eventKey(room.event) : ''}`;
      this.sentAt = Date.now();
    }
    const state = JSON.stringify(publicState(room, this.onlineIds())); // 大家都一樣的部分只轉一次字串
    for (const socket of only ? [only] : this.ctx.getWebSockets()) {
      const who = socket.deserializeAttachment();
      if (!who) continue;
      const you = who.clientId === room.hostId ? hostState(room) : privateState(room, who.clientId);
      try {
        socket.send(`{"t":"state","state":${state},"you":${JSON.stringify(you)}}`);
      } catch {
        /* 正在關閉 */
      }
    }
  }

  // only：只送給這一位（大螢幕）
  sendAll(message, only) {
    const raw = JSON.stringify(message);
    for (const socket of this.ctx.getWebSockets()) {
      const who = socket.deserializeAttachment();
      if (!who || (only && who.clientId !== only)) continue;
      try {
        socket.send(raw);
      } catch {
        /* 正在關閉 */
      }
    }
  }

  sendError(ws, code, fatal = false) {
    try {
      ws.send(JSON.stringify({ t: 'error', code }));
      if (fatal) ws.close(1008, code);
    } catch {
      /* 已經斷了 */
    }
  }
}

function eventKey(ev) {
  return [ev.seq, ev.stage, ev.round || 0, ev.reveal || 0].join('|');
}

function publicState(room, online) {
  // 還沒打完的關卡，前幾回合拿到的分數先算進來
  const running = (ev, id) => (ev && ev.kind === 'game' && !ev.settled && ev.points[id]) || 0;
  const r = room.raffle;
  const state = {
    code: room.code,
    phase: room.phase,
    maxPlayers: room.maxPlayers,
    minPlayers: MIN_PLAYERS,
    settings: room.settings,
    index: room.index,
    total: room.games.length,
    players: Object.entries(room.players)
      .sort((a, b) => a[1].joinedAt - b[1].joinedAt)
      .map(([id, p]) => ({
        id, nickname: p.nickname, avatar: p.avatar, online: online.has(id),
        points: (room.points[id] || 0) + running(room.event, id),
        tickets: r ? r.tickets[id] || 0 : null,
        dropped: r ? r.dropped[id] || 0 : null,
      })),
    raffle: r && {
      slots: r.slots.length,
      counts: room.settings.prizes.map((_, tier) => r.slots.filter((x) => x === tier).length), // 每個獎真的抽幾位（人少的時候會比設定的少）
      tier: r.slots[r.slots.length - 1 - r.winners.length] ?? null, // 正在抽哪一級（從最小的獎開始）
      winners: r.winners.map(({ id, tier, nickname, avatar }) => ({ id, tier, nickname, avatar })),
      current: room.event?.stage === 'show' ? r.current : null,
    },
    event: null,
    paused: !!room.paused,
    autoLeft: room.holdAt ? Math.max(0, room.holdAt - Date.now()) : null, // 還有多久自動往下
  };
  const ev = room.event;
  if (!ev) return state;
  if (ev.kind === 'podium') state.podium = podiumPlan(room.settings.prizes, state.players.length);
  const e = {
    ...(ev.kind === 'game' ? miniPublic(ev) : { stage: ev.stage, reveal: ev.reveal, left: ev.at ? Math.max(0, ev.at - Date.now()) : null }),
    key: eventKey(ev), seq: ev.seq, kind: ev.kind, shown: ev.shownKey === eventKey(ev),
  };
  if (ev.kind === 'game' && ev.stage === 'result') e.points = ev.points;
  if (ev.kind === 'rank') e.gain = ev.gain; // 剛打完那一關每個人加幾分：大螢幕從加分前的名次翻到現在的
  if (ev.full) e.full = true; // 大家都丟完了
  if (ev.closing) e.closing = true; // 丟券時間到，正在幫忙丟剩下的
  if (ev.kind === 'intro') Object.assign(e, { ago: Date.now() - ev.from, welcome: !!ev.welcome });
  state.event = e;
  return state;
}

// 只給大螢幕：小遊戲的題目內容
function hostState(room) {
  return room.event?.kind === 'game' ? miniHost(room.event) : null;
}

// 只給那支手機：這關有沒有參加、交了什麼
function privateState(room, id) {
  return (room.event?.kind === 'game' && miniYou(room.event, id)) || {};
}

function cleanAvatar(value) {
  return typeof value === 'string' && /^[a-z]{1,20}$/.test(value) ? value : '';
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
}
