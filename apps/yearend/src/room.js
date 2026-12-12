/*
 * 一個房間 = 一個 Durable Object instance（idFromName(房號)）。架構照數字默契排排站（apps/lineup/src/room.js）：
 * WebSocket 用 Hibernation API，喚醒後記憶體會清空，所以每次改動都寫回 storage，連線身分放在 attachment。
 *
 * 尾牙賓果（老闆 2026-12-08 定案）：
 *   開房的那台（電腦／平板接投影）＝大螢幕兼主持台，不在名單裡；大家用手機掃 QR 加入，每人一張 5×5 賓果卡
 *   lobby 主持人設獎項（頭獎在前，預設越快連線獎越大）→ play 主持人按「下一步」一顆一顆開球
 *   開到的號碼大家自己在手機上蓋章；連成一條線按「賓果！」，主持人按下一步就頒獎
 *   同一時間（主持人按下一步之前）喊賓果的人不只一個：抽一個小遊戲對決排名次，名次決定拿哪個獎
 *   每 5 顆號碼球一場小遊戲（贏家 1/8 人數自選一格），每 6 顆一顆特殊球（幸運、炸彈、交換、指定）
 *   → done 獎發完
 *
 * 主持人的「下一步」（next）照順序處理：有人喊賓果 → 頒獎／對決；排隊中的小遊戲、特殊球 → 開始；都沒有 → 開下一顆號碼。
 * 小遊戲、特殊球的各階段用 DO 的 alarm 自動往下走（輪盤、準備、計時、送格子），結果出來停著等主持人按下一步。
 * 時間一律送「還剩幾毫秒」（left），手機用自己的時鐘倒數，不怕手機和伺服器時間不一樣。
 */

import {
  NUMBERS, MIN_PLAYERS, MINI_EVERY, nextSpecialGap, MINIS, DUEL_MINIS, SPECIALS,
  shuffle, reshuffleCard, cleanMaxPlayers, cleanText, makeCard, hasLine, isNear, markedCount, lineCount, bestPick, canStamp,
  winnersFor, cleanSettings, rescueTargets, nearBombCell, prizeSlots, needDuel, mathQuestion, rankMini,
} from './game.js';

const IDLE_MS = 3 * 60 * 60 * 1000; // 3 小時沒有人動作就清空房間
const MAX_NICKNAME_LENGTH = 16;
const SPIN_MS = 5000; // 輪盤轉出是哪個小遊戲／特殊球
const DEAL_MS = 3500; // 搖獎機發卡
const TUG_MIN = 6; // 拔河至少 6 人（每隊 3 人）
const DRAW_MS = 1500; // 搖獎機滾一下、掉出一顆號碼球
const READY_MS = 15000; // 小遊戲說明（老闆 12/10：7 秒太短，至少 15 秒）
const GRACE_MS = 1500; // 時間到之後多等一下，讓手機把成績送上來
const PICK_MS = 20000; // 幸運球自選一格（老闆 12/10：15 改 20 秒，沒選系統挑最接近連線的）
const PLAY_MS = { tap: 10000, seconds: 20000, minority: 15000, draw: 15000, math: 10000, tug: 10000 };
const REACT_WAIT = [2000, 5000]; // 搶快按：等多久變綠燈（隨機）
const REACT_MS = 5000; // 變綠燈之後幾秒內要按（老闆 12/10：2.5 改 5 秒）
const HOLD_MS = 3000; // 膽小鬼：說明完給 3 秒按住，才點引信（老闆 12/10）
const FUSE = [5000, 12000]; // 引信多長（隨機，不公開）
const TUG_BROADCAST_MS = 350;
const MAX_UNDO = 40;
const MINI_HOLD_MS = 30000; // 小遊戲結算畫面停 30 秒才自動開下一球（老闆 12/10），主持人可以先按
const AUTO_MS = 5000; // 沒事的時候每 5 秒自動開下一球（老闆 12/10：10 改 8；12/12：8 改 5），號碼板上下一格畫倒數圈；app.js 的 AUTO_DRAW_MS 要一致
const MAX_TAPS_PER_MSG = 40;

export class YearendRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.room = null;
    this.tugTimer = null;
  }

  async loadRoom() {
    if (!this.room) this.room = (await this.ctx.storage.get('room')) ?? null;
    return this.room;
  }

  async saveRoom({ touch = false } = {}) {
    if (touch) this.room.lastActive = Date.now();
    // 自動開球的時間要先算好再存（不然 DO 重新載入後讀到 0，倒數到 0 也不會開）
    if (this.autoReady(this.room)) {
      if (!this.room.autoAt) this.room.autoAt = Date.now() + AUTO_MS;
    } else this.room.autoAt = 0;
    await this.ctx.storage.put('room', this.room);
    const times = [(this.room.lastActive || Date.now()) + IDLE_MS];
    if (this.room.event && this.room.event.at) times.push(this.room.event.at);
    if (this.room.autoAt) times.push(this.room.autoAt);
    await this.ctx.storage.setAlarm(Math.min(...times));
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
    const { code, hostId, lang, maxPlayers, prizes, mode, lines } = await request.json();
    this.room = {
      code,
      hostId,
      lang,
      maxPlayers: cleanMaxPlayers(maxPlayers),
      createdAt: Date.now(),
      lastActive: Date.now(),
      phase: 'lobby',
      started: false,
      settings: cleanSettings({ prizes, mode, lines }),
      players: {}, // { [id]: { nickname, avatar, joinedAt } }
      game: null,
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
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return this.sendError(ws, 'bad_message');
    }

    const room = await this.loadRoom();
    if (!room) return this.sendError(ws, 'room_not_found', true);

    if (msg.t === 'hello') return this.handleHello(ws, room, msg);
    if (msg.t === 'ping') return ws.send(JSON.stringify({ t: 'pong' }));

    const who = ws.deserializeAttachment();
    if (!who) return this.sendError(ws, 'not_joined');

    if (who.clientId !== room.hostId) {
      switch (msg.t) {
        case 'leave':
          return this.handleLeave(ws, room, who);
        case 'stamp':
          return this.handleStamp(room, who, msg);
        case 'bingo':
          return this.handleBingo(room, who);
        case 'pick':
          return this.handlePick(room, who, msg);
        case 'mini':
          return this.handleMini(room, who, msg);
        case 'tap':
          return this.handleTugTap(room, who, msg);
        default:
          return this.sendError(ws, 'player_only');
      }
    }

    switch (msg.t) {
      case 'setSettings':
        return this.handleSetSettings(room, msg);
      case 'startGame':
        return this.withUndo(room, () => this.handleStartGame(ws, room));
      case 'next':
        return this.withUndo(room, () => this.handleNext(room));
      case 'back':
        return this.handleBack(room);
      case 'boss':
        return this.handleBoss(room, msg);
      case 'kick':
        return this.handleKick(ws, room, msg);
      case 'close':
        return this.handleClose();
      default:
        return this.sendError(ws, 'unknown_message');
    }
  }

  // 斷線的那條連線這時候還在 getWebSockets() 裡，先清掉身分，才會馬上顯示離線
  forget(ws) {
    try {
      ws.serializeAttachment(null);
    } catch {
      /* 已經關了 */
    }
  }

  async webSocketClose(ws) {
    this.forget(ws);
    const room = await this.loadRoom();
    if (room) this.broadcast(room);
  }

  async webSocketError(ws) {
    this.forget(ws);
    const room = await this.loadRoom();
    if (room) this.broadcast(room);
  }

  /* ---------- 加入：主持人（大螢幕）不用暱稱、不在名單；玩家要暱稱，開始後才來的也發一張卡 ---------- */

  async handleHello(ws, room, msg) {
    const clientId = typeof msg.clientId === 'string' ? msg.clientId.slice(0, 64) : '';
    if (!clientId) return this.sendError(ws, 'bad_client_id', true);

    if (clientId === room.hostId) {
      ws.serializeAttachment({ clientId });
      ws.send(JSON.stringify({ t: 'welcome', you: { id: clientId, host: true } }));
      this.broadcast(room);
      return;
    }

    const nickname = cleanText(msg.nickname, MAX_NICKNAME_LENGTH);
    if (!nickname) return this.sendError(ws, 'nickname_required');

    const known = room.players[clientId];
    if (!known && Object.keys(room.players).length >= room.maxPlayers) return this.sendError(ws, 'room_full', true);
    if (!known && room.phase === 'done') return this.sendError(ws, 'game_over', true);

    room.players[clientId] = { nickname, avatar: cleanAvatar(msg.avatar), joinedAt: known?.joinedAt ?? Date.now() };
    if (room.game && !room.game.cards[clientId]) room.game.cards[clientId] = makeCard();
    ws.serializeAttachment({ clientId });
    await this.saveRoom({ touch: true });
    ws.send(JSON.stringify({ t: 'welcome', you: { id: clientId, host: false, nickname } }));
    this.broadcast(room);
  }

  /* ---------- 大廳：獎項、開始 ---------- */

  async handleSetSettings(room, msg) {
    if (room.phase !== 'lobby') return;
    room.settings = cleanSettings({ ...room.settings, ...msg });
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  /*
   * 開始（老闆 12/09 的流程，主持人按一下走一步）：
   *   prizes 獎項展示 → rules 特殊球和小遊戲的規則（一般玩法跳過）→ deal 搖獎機發卡 → 開球……
   *   有人賓果：下一球之前先秀誰賓果、第幾位（同一顆球多人賓果、會影響拿哪個獎就當場 PK）
   *   獎發完 → done 結算，從最小的獎一級一級揭曉
   */
  async handleStartGame(ws, room) {
    if (room.phase !== 'lobby') return;
    if (Object.keys(room.players).length < MIN_PLAYERS) return this.sendError(ws, 'need_players');
    const cards = {};
    for (const id of Object.keys(room.players)) cards[id] = makeCard();
    room.game = {
      bag: shuffle(Array.from({ length: NUMBERS }, (_, i) => i + 1)),
      called: [],
      log: [], // 開出來的每一顆（號碼、特殊球、小遊戲），號碼板照順序排（老闆 12/10）
      balls: 0,
      last: null, // 剛開出來的那一顆：{ kind: 'num', n, boss? } 或 { kind: 'special'|'mini', type }
      cards,
      dealt: false, // 發卡那一步之前，手機還看不到卡
      slots: prizeSlots(room.settings.prizes), // 第 i 名拿第幾級（0 = 頭獎）
      winners: [], // 賓果的順序：[{ id, place, tier, ball }]
      claims: [], // 這一顆球之後喊賓果的人（主持人按下一步才處理）
      queue: [], // 排隊中的事件：'special' / 'mini'
      miniBag: [],
      duelBag: [],
      specialBag: [],
      specialAt: nextSpecialGap(), // 第幾顆號碼球之後掉特殊球（不公開）
      reveal: 0, // 結算時揭曉了幾級（從最小的獎開始）
    };
    room.phase = 'play';
    room.started = true;
    this.setEvent(room, { kind: 'prizes', stage: 'show' });
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  /* ---------- 主持人「上一步」（老闆 12/09：測試、控場要用）----------
   * 主持人每按一次開始／下一步、而且畫面真的有變，就把按之前的整個房間存一份（最多 MAX_UNDO 份，另外放 storage 'undo'）。
   * 上一步＝拿最後一份蓋回去；那之後才加入的玩家保留（不然手機會被踢掉）。倒數中的事件重新給 3 秒。 */
  async withUndo(room, fn) {
    const before = JSON.stringify(room);
    await fn();
    if (!this.room || JSON.stringify(this.room) === before) return;
    const list = (await this.ctx.storage.get('undo')) || [];
    list.push(JSON.parse(before));
    while (list.length > MAX_UNDO) list.shift();
    await this.ctx.storage.put('undo', list);
    this.room.undoCount = list.length;
    await this.saveRoom();
    this.broadcast(this.room);
  }

  // 自動開球：已經開過第一球、畫面上沒有事件、沒人能賓果、下一步不是小遊戲（小遊戲等主持人按，特殊球照樣當驚喜掉出來）
  autoReady(room) {
    const g = room.game;
    if (room.phase !== 'play' || room.event || !g || !g.dealt || !g.balls || !g.bag.length) return false;
    if (g.claims.length) return false; // 下一顆是小遊戲也照樣自動開（老闆 12/10：不然會像卡住）
    return !this.activeIds(room).some((id) => this.canWin(room, id));
  }

  async handleBack(room) {
    const list = (await this.ctx.storage.get('undo')) || [];
    const snap = list.pop();
    if (!snap) return;
    await this.ctx.storage.put('undo', list);
    for (const [id, p] of Object.entries(room.players)) {
      if (snap.players[id]) continue;
      snap.players[id] = p;
      if (snap.game && room.game && room.game.cards[id]) snap.game.cards[id] = room.game.cards[id];
    }
    if (snap.event && snap.event.at) snap.event.at = Date.now() + 3000;
    snap.undoCount = list.length;
    snap.autoAt = 0;
    // 編號不能倒退：不然退回後的新事件跟剛剛那個同號，手機以為同一場、按鈕按了沒反應（老闆 12/10）
    snap.seq = Math.max(snap.seq || 0, room.seq || 0) + 1;
    if (snap.event) snap.event.seq = snap.seq;
    this.room = snap;
    await this.saveRoom({ touch: true });
    this.broadcast(snap);
  }

  setEvent(room, ev) {
    room.seq += 1;
    room.event = { at: null, ...ev, seq: room.seq };
  }

  /* ---------- 主持人：下一步 ---------- */

  async handleNext(room) {
    const g = room.game;
    if (room.phase === 'done') {
      if (g.reveal >= room.settings.prizes.length) return;
      g.reveal += 1;
      await this.saveRoom({ touch: true });
      return this.broadcast(room);
    }
    if (room.phase !== 'play') return;
    const ev = room.event;
    if (ev) {
      if (ev.kind === 'prizes') {
        if (room.settings.mode === 'special') this.setEvent(room, { kind: 'rules', stage: 'show' });
        else this.setEvent(room, { kind: 'deal', stage: 'spin', at: Date.now() + DEAL_MS });
        await this.saveRoom({ touch: true });
        return this.broadcast(room);
      }
      // 玩法說明兩頁：show（小遊戲、連線）→ specials（特殊球一顆一顆滾出來，老闆 12/09：一頁資訊太多）
      if (ev.kind === 'rules' && ev.stage === 'show') {
        this.setEvent(room, { kind: 'rules', stage: 'specials' });
        await this.saveRoom({ touch: true });
        return this.broadcast(room);
      }
      if (ev.kind === 'rules') {
        this.setEvent(room, { kind: 'deal', stage: 'spin', at: Date.now() + DEAL_MS });
        await this.saveRoom({ touch: true });
        return this.broadcast(room);
      }
      if (ev.kind === 'deal' && ev.stage === 'show') {
        room.event = null; // 發完卡直接開第一球
      } else {
        if (ev.kind === 'special' && ev.stage === 'show') return this.endEvent(room);
        if (ev.kind === 'bingo') return this.endEvent(room);
        if (ev.kind === 'mini' && ev.stage === 'result') {
          if (ev.duel) return this.recordWinners(room, ev.ranking.concat(ev.out));
          if (ev.winners.length) return this.startPick(room, ev, ev.winners);
          room.event = null; // 沒人贏：直接開下一球
        } else if (ev.kind === 'mini' && ev.stage === 'done') {
          room.event = null; // 結算看完了：直接開下一球
        } else {
          if (ev.stage === 'pick') return this.finishPick(room); // 主持人不想等了：沒選的系統幫選
          if (ev.kind === 'mini' && ev.stage === 'ready') return this.advanceMini(room); // 說明看完了：直接開始（老闆 12/10）
          return; // 輪盤、倒數、搖獎中：等它跑完
        }
      }
    }
    // 可以賓果卻沒按的（手機睡著、沒注意到）：開下一球前系統幫按（老闆 12/09）
    for (const id of this.activeIds(room)) if (this.canWin(room, id) && !g.claims.includes(id)) g.claims.push(id);
    // 有人喊賓果：先秀出來（同一顆球多人、會影響拿哪個獎才 PK）
    const claims = g.claims.filter((id) => this.canWin(room, id));
    g.claims = [];
    if (claims.length && needDuel(g.slots, g.winners.length, claims.length)) {
      return this.startMini(room, nextFrom(g, 'duelBag', DUEL_MINIS), claims, true);
    }
    if (claims.length) return this.recordWinners(room, shuffle(claims));
    if (g.queue.length) {
      const kind = g.queue.shift();
      if (kind === 'special') {
        let sp = nextFrom(g, 'specialBag', SPECIALS);
        // 聽牌炸彈要有人聽牌才掉（老闆 12/09：不然炸了個空）
        if (sp === 'nearbomb' && !this.activeIds(room).some((id) => g.cards[id] && isNear(g.cards[id].marks, room.settings.lines))) sp = nextFrom(g, 'specialBag', SPECIALS.filter((x) => x !== 'nearbomb'));
        return this.startSpecial(room, sp);
      }
      const ids = this.activeIds(room);
      let type = nextFrom(g, 'miniBag', MINIS);
      // 拔河要分兩隊，人太少（每隊不到 3 人）就跳過，換下一個小遊戲（老闆 12/09）
      if (type === 'tug' && ids.length < TUG_MIN) type = nextFrom(g, 'miniBag', MINIS);
      return this.startMini(room, type, ids, false);
    }
    if (!g.bag.length) return this.finish(room);
    this.setEvent(room, { kind: 'draw', stage: 'spin', at: Date.now() + DRAW_MS });
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  // 搖獎機滾完：掉出一顆號碼
  async revealDraw(room) {
    room.event = null;
    this.callNumber(room, room.game.bag.pop());
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  async revealDeal(room) {
    room.game.dealt = true;
    room.event.stage = 'show';
    room.event.at = null;
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  callNumber(room, n, boss = false) {
    const g = room.game;
    g.called.push(n);
    g.balls += 1;
    room.seq += 1;
    g.last = { kind: 'num', n, boss, seq: room.seq };
    (g.log || (g.log = [])).push({ kind: 'num', n });
    if (room.settings.mode !== 'special') return;
    // 第 30 顆兩種都到：先特殊球、再小遊戲
    if (g.balls >= g.specialAt) {
      g.queue.push('special');
      g.specialAt = g.balls + nextSpecialGap();
    }
    if (g.balls % MINI_EVERY === 0) g.queue.push('mini');
  }

  canWin(room, id) {
    const g = room.game;
    return room.players[id] && g.cards[id] && !g.winners.some((w) => w.id === id) && hasLine(g.cards[id].marks, room.settings.lines);
  }

  activeIds(room) {
    const g = room.game;
    return sortedIds(room).filter((id) => g.cards[id] && !g.winners.some((w) => w.id === id));
  }

  // 記下賓果的名次（獎最後才揭曉）。名次排在獎的數量之後的人沒有獎（PK 輸掉、獎不夠）
  async recordWinners(room, ranked) {
    const g = room.game;
    const list = [];
    for (const id of ranked) {
      if (!room.players[id] || g.winners.some((w) => w.id === id)) continue;
      const i = g.winners.length;
      if (i >= g.slots.length) {
        list.push({ id, place: null });
        continue;
      }
      const w = { id, place: i + 1, tier: g.slots[i], ball: g.balls };
      g.winners.push(w);
      list.push({ id, place: w.place });
    }
    this.setEvent(room, { kind: 'bingo', stage: 'show', list });
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  async endEvent(room) {
    room.event = null;
    const g = room.game;
    if (g.winners.length >= g.slots.length) return this.finish(room);
    // 人數不多於獎品數：只剩最後一位還沒賓果，就不用玩到他賓果，直接拿下一個獎、結束（老闆 12/09）
    const left = this.activeIds(room).filter((id) => !g.winners.some((w) => w.id === id));
    if (left.length <= 1) {
      for (const id of left) g.winners.push({ id, place: g.winners.length + 1, tier: g.slots[g.winners.length], ball: g.balls });
      return this.finish(room);
    }
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  async finish(room) {
    room.event = null;
    room.phase = 'done';
    room.game.reveal = 0;
    room.game.claims = []; // 獎發完之後才喊的不算
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  /* ---------- 特殊球 ---------- */

  async startSpecial(room, type) {
    room.seq += 1;
    room.game.last = { kind: 'special', type, seq: room.seq };
    (room.game.log || (room.game.log = [])).push({ kind: 'special', type });
    room.event = { kind: 'special', type, stage: 'spin', seq: room.seq, at: Date.now() + DRAW_MS, info: {} }; // 跟一般球一樣快（老闆 12/10）
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  async applySpecial(room) {
    const ev = room.event;
    const g = room.game;
    const active = this.activeIds(room);
    ev.at = null;
    ev.stage = 'show';
    if (ev.type === 'lucky') return this.startPick(room, ev, active);
    if (ev.type === 'bomb') {
      const victims = active.filter((id) => markedCount(g.cards[id].marks) > 0);
      if (victims.length) {
        const id = victims[Math.floor(Math.random() * victims.length)];
        const marks = g.cards[id].marks;
        const cells = marks.map((m, i) => (m === 1 ? i : -1)).filter((i) => i >= 0);
        const cell = cells[Math.floor(Math.random() * cells.length)];
        marks[cell] = -1;
        ev.info = { id, cell, n: g.cards[id].nums[cell] };
        g.claims = g.claims.filter((c) => this.canWin(room, c)); // 被炸斷線的人，賓果就不算了
      } else ev.info = { none: true };
    }
    if (ev.type === 'swap') {
      const pair = shuffle(active).slice(0, 2);
      if (pair.length === 2) {
        const [a, b] = pair;
        [g.cards[a], g.cards[b]] = [g.cards[b], g.cards[a]];
        ev.info = { a, b };
        g.claims = g.claims.filter((c) => this.canWin(room, c));
      } else ev.info = { none: true };
    }
    if (ev.type === 'shuffle') {
      for (const id of active) if (g.cards[id]) reshuffleCard(g.cards[id], g.called);
      ev.info = { n: active.length };
    }
    if (ev.type === 'rescue') {
      // 救援球：蓋最少格的人各自選一格（落後的人有機會追上來，老闆 12/09）
      const ids = rescueTargets(g.cards, active);
      ev.info = { ids };
      return this.startPick(room, ev, ids);
    }
    if (ev.type === 'nearbomb') {
      // 聽牌炸彈：聽牌的人每人被炸掉一格（大亂鬥，老闆 12/09）
      const need = room.settings.lines;
      const hits = [];
      for (const id of active) {
        const marks = g.cards[id].marks;
        if (!isNear(marks, need)) continue;
        const cell = nearBombCell(marks, need);
        if (cell < 0) continue;
        marks[cell] = -1;
        hits.push({ id, n: g.cards[id].nums[cell] });
      }
      ev.info = hits.length ? { hits } : { none: true };
    }
    if (ev.type === 'boss') ev.stage = 'boss'; // 等負責人指定號碼
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  // 老闆球：主持人指定下一個號碼（算一顆號碼球）
  async handleBoss(room, msg) {
    const ev = room.event;
    if (room.phase !== 'play' || !ev || ev.kind !== 'special' || ev.stage !== 'boss') return;
    const g = room.game;
    const n = Number(msg.n);
    const at = g.bag.indexOf(n);
    if (at < 0) return;
    g.bag.splice(at, 1);
    room.event = null;
    this.callNumber(room, n, true);
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  /* ---------- 送格子：幸運球（全場）、小遊戲贏家，自選一格，幸運球 20 秒、小遊戲 30 秒沒選系統挑 ---------- */

  async startPick(room, ev, ids) {
    ev.stage = 'pick';
    ev.pickers = ids.filter((id) => room.game.cards[id]);
    ev.picked = {};
    // 小遊戲：選格子跟看結果同一頁，停 30 秒，時間到直接開下一球（老闆 12/10：不要再多一頁）
    ev.at = Date.now() + (ev.kind === 'mini' && !ev.duel ? MINI_HOLD_MS : PICK_MS);
    if (!ev.pickers.length) return this.endEvent(room);
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  async handlePick(room, who, msg) {
    const ev = room.event;
    if (!ev || ev.stage !== 'pick' || !ev.pickers.includes(who.clientId) || who.clientId in ev.picked) return;
    const card = room.game.cards[who.clientId];
    const cell = Number(msg.cell);
    if (!Number.isInteger(cell) || cell < 0 || cell >= 25 || card.marks[cell] === 1) return;
    card.marks[cell] = 1;
    ev.picked[who.clientId] = cell;
    const allIn = ev.pickers.every((id) => id in ev.picked || !room.players[id]);
    if (allIn && !(ev.kind === 'mini' && !ev.duel)) return this.finishPick(room); // 小遊戲選完照樣等滿 30 秒，大家看結果
    await this.saveRoom();
    this.broadcast(room);
  }

  async finishPick(room) {
    const ev = room.event;
    for (const id of ev.pickers) {
      if (id in ev.picked || !room.game.cards[id]) continue;
      const cell = bestPick(room.game.cards[id].marks);
      if (cell >= 0) room.game.cards[id].marks[cell] = 1;
      ev.picked[id] = cell;
    }
    // 小遊戲：30 秒選格子＋看結果到了（或主持人按下一步）：沒選的系統幫選，直接開下一球
    if (ev.kind === 'mini' && !ev.duel) {
      room.event = null;
      return this.handleNext(room); // 直接開下一球
    }
    return this.endEvent(room);
  }

  /* ---------- 小遊戲（含同時連線的對決） ---------- */

  async startMini(room, type, players, duel) {
    room.seq += 1;
    if (!duel) {
      room.game.last = { kind: 'mini', type, seq: room.seq };
      (room.game.log || (room.game.log = [])).push({ kind: 'mini', type });
    }
    room.event = {
      kind: 'mini', type, duel, stage: 'spin', seq: room.seq, at: Date.now() + SPIN_MS,
      players, n: duel ? players.length : winnersFor(players.length),
      scores: {}, extra: {}, ranking: [], out: [], winners: [],
    };
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  // alarm 推進小遊戲：spin → ready → play（react：wait → go；chicken：hold → fuse）→ collect → result
  async advanceMini(room) {
    const ev = room.event;
    const now = Date.now();
    if (ev.stage === 'spin') {
      ev.stage = 'ready';
      ev.at = now + READY_MS;
      if (ev.type === 'math') ev.extra.q = mathQuestion();
      if (ev.type === 'minority') ev.extra.q = Math.floor(Math.random() * 1000);
      if (ev.type === 'tug') ev.extra.teams = Object.fromEntries(shuffle(ev.players).map((id, i) => [id, i % 2]));
      if (ev.type === 'draw') ev.extra.pool = shuffle(Array.from({ length: 999 }, (_, i) => i + 1));
    } else if (ev.stage === 'ready') {
      ev.startedAt = now;
      if (ev.type === 'react') {
        ev.stage = 'wait';
        ev.at = now + REACT_WAIT[0] + Math.floor(Math.random() * (REACT_WAIT[1] - REACT_WAIT[0]));
      } else if (ev.type === 'chicken') {
        ev.stage = 'hold';
        ev.at = now + HOLD_MS;
      } else {
        ev.stage = 'play';
        ev.at = now + PLAY_MS[ev.type];
      }
    } else if (ev.stage === 'wait') {
      ev.stage = 'go';
      ev.at = now + REACT_MS;
    } else if (ev.stage === 'hold') {
      ev.stage = 'fuse';
      ev.extra.fuse = FUSE[0] + Math.floor(Math.random() * (FUSE[1] - FUSE[0]));
      ev.at = now + ev.extra.fuse;
    } else if (ev.stage === 'play' || ev.stage === 'go' || ev.stage === 'fuse') {
      if (ev.type === 'draw') {
        ev.extra.auto = [];
        for (const id of ev.players) if (!(id in ev.scores)) { ev.scores[id] = ev.extra.pool.pop(); ev.extra.auto.push(id); }
      }
      ev.stage = 'collect';
      ev.at = now + GRACE_MS;
    } else if (ev.stage === 'collect') {
      const players = ev.players.filter((id) => room.players[id]);
      const { ranking, out } = rankMini(ev.type, players, ev.scores, {
        fuse: ev.extra.fuse, answer: ev.extra.q && ev.extra.q.answer, teams: ev.extra.teams,
      });
      ev.ranking = ranking;
      ev.out = out;
      ev.winners = ev.duel ? [] : ranking.slice(0, ev.n);
      ev.stage = 'result';
      ev.at = null;
      if (!ev.duel && !ev.winners.length) ev.at = now + MINI_HOLD_MS; // 沒人贏：結算停 30 秒
      // 有贏家就直接在結果這頁選格子，不用主持人再按一次（老闆 12/09）
      if (ev.winners.length) return this.startPick(room, ev, ev.winners);
    }
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  // 手機交成績：tap 點幾下、react 幾毫秒（-1 太早按）、seconds 幾毫秒、minority 選 0/1、draw 按一下抽、chicken 放開的毫秒（-1 沒按住）、math { pick, ms }
  async handleMini(room, who, msg) {
    const ev = room.event;
    if (!ev || ev.kind !== 'mini' || !ev.players.includes(who.clientId)) return;
    const id = who.clientId;
    const live = ['play', 'wait', 'go', 'hold', 'fuse', 'collect'].includes(ev.stage);
    if (!live || (id in ev.scores && ev.type !== 'tap')) return;
    const v = Number(msg.v);
    switch (ev.type) {
      case 'tap':
        if (Number.isFinite(v) && v >= 0) ev.scores[id] = Math.max(ev.scores[id] || 0, Math.min(v, 300));
        break;
      case 'react':
        if (ev.stage === 'wait' || v < 0) ev.scores[id] = -1; // 還沒變綠燈就按：出局
        else if (Number.isFinite(v)) ev.scores[id] = Math.max(0, Math.min(v, 9999));
        break;
      case 'seconds':
        if (Number.isFinite(v) && v > 0) ev.scores[id] = Math.min(v, 60000);
        break;
      case 'minority':
        if (v === 0 || v === 1) ev.scores[id] = v;
        break;
      case 'draw':
        if (ev.stage === 'play') ev.scores[id] = ev.extra.pool.pop();
        break;
      case 'chicken':
        // 按住之前就放開（或沒按）是 -1；引信開始之後放開，送引信開始後幾毫秒
        ev.scores[id] = ev.stage === 'hold' || !Number.isFinite(v) || v < 0 ? -1 : Math.min(v, 60000);
        break;
      case 'math': {
        const pick = Number(msg.pick);
        if (Number.isInteger(pick) && pick >= 0 && pick < 4) ev.scores[id] = { pick, ms: Math.max(0, Math.min(Number(msg.ms) || 9999, 60000)) };
        break;
      }
      default:
        return;
    }
    // 交了就不能改的遊戲：大家都交了就直接看結果，不用等倒數（老闆 12/09）
    const ONE_SHOT = ['react', 'seconds', 'minority', 'draw', 'math', 'chicken'];
    if (ONE_SHOT.includes(ev.type) && ev.stage !== 'collect' && ev.players.filter((p) => room.players[p]).every((p) => p in ev.scores)) {
      ev.stage = 'collect';
      return this.advanceMini(room);
    }
    await this.saveRoom();
    this.broadcast(room);
  }

  // 拔河：一直有人點，不能每下都廣播，存著、每 350ms 廣播一次
  async handleTugTap(room, who, msg) {
    const ev = room.event;
    if (!ev || ev.type !== 'tug' || ev.stage !== 'play' || !ev.players.includes(who.clientId)) return;
    const n = Math.max(0, Math.min(Number(msg.n) | 0, MAX_TAPS_PER_MSG));
    ev.scores[who.clientId] = (ev.scores[who.clientId] || 0) + n;
    if (this.tugTimer) return;
    this.tugTimer = setTimeout(async () => {
      this.tugTimer = null;
      if (!this.room) return;
      await this.ctx.storage.put('room', this.room);
      this.broadcast(this.room);
    }, TUG_BROADCAST_MS);
  }

  /* ---------- 玩家：蓋章、喊賓果 ---------- */

  async handleStamp(room, who, msg) {
    if (room.phase !== 'play') return;
    const card = room.game.cards[who.clientId];
    const cell = Number(msg.cell);
    if (!card || !Number.isInteger(cell) || !canStamp(card, cell, room.game.called)) return;
    card.marks[cell] = 1;
    await this.saveRoom();
    this.broadcast(room);
  }

  async handleBingo(room, who) {
    if (room.phase !== 'play' || !this.canWin(room, who.clientId) || room.game.claims.includes(who.clientId)) return;
    room.game.claims.push(who.clientId);
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  /* ---------- 名單：移出、離開、關房 ---------- */

  async handleKick(ws, room, msg) {
    const playerId = typeof msg.playerId === 'string' ? msg.playerId : '';
    if (!room.players[playerId]) return this.sendError(ws, 'no_such_player');
    this.removePlayer(room, playerId);
    await this.saveRoom({ touch: true });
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
    this.broadcast(room);
  }

  async handleLeave(ws, room, who) {
    this.removePlayer(room, who.clientId);
    ws.serializeAttachment(null);
    await this.saveRoom({ touch: true });
    try {
      ws.close(1000, 'left');
    } catch {
      /* 已經在關了 */
    }
    this.broadcast(room);
  }

  // 走掉的人：拿過的獎留著（頒獎紀錄），卡、喊賓果、小遊戲名單拿掉
  removePlayer(room, id) {
    delete room.players[id];
    const g = room.game;
    if (!g) return;
    delete g.cards[id];
    g.claims = g.claims.filter((c) => c !== id);
    const ev = room.event;
    if (ev && ev.players) ev.players = ev.players.filter((p) => p !== id);
    if (ev && ev.pickers) ev.pickers = ev.pickers.filter((p) => p !== id);
  }

  async handleClose() {
    const notice = JSON.stringify({ t: 'closed' });
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(notice);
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
    if (!ev && room.autoAt && room.autoAt <= now + 50 && this.autoReady(room)) return this.withUndo(room, () => this.handleNext(room));
    if (ev && ev.at && ev.at <= now + 50) {
      if (ev.kind === 'draw') return this.revealDraw(room);
      if (ev.kind === 'deal' && ev.stage === 'spin') return this.revealDeal(room);
      if (ev.kind === 'special' && ev.stage === 'spin') return this.applySpecial(room);
      if (ev.stage === 'pick') return this.finishPick(room);
      // 小遊戲結算停夠了（選完格子、或沒人贏）：自動開下一球
      if (ev.kind === 'mini' && (ev.stage === 'done' || (ev.stage === 'result' && !ev.duel && !ev.winners.length))) return this.withUndo(room, () => this.handleNext(room));
      if (ev.kind === 'mini') return this.advanceMini(room);
    }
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

  broadcast(room) {
    const state = publicState(room, this.onlineIds());
    for (const socket of this.ctx.getWebSockets()) {
      const who = socket.deserializeAttachment();
      if (!who) continue;
      try {
        socket.send(JSON.stringify({ t: 'state', state, you: who.clientId === room.hostId ? null : privateState(room, who.clientId) }));
      } catch {
        /* 正在關閉 */
      }
    }
  }

  sendError(ws, code, fatal = false) {
    try {
      ws.send(JSON.stringify({ t: 'error', code }));
    } catch {
      /* 已經斷了 */
    }
    if (fatal) {
      try {
        ws.close(1008, code);
      } catch {
        /* 已經斷了 */
      }
    }
  }
}

// 從「袋子」抽下一個（全部輪過一遍才重洗，同一場不會一直玩同一個）
function nextFrom(g, key, all) {
  if (!g[key].length) g[key] = shuffle(all);
  return g[key].pop();
}

function sortedIds(room) {
  return Object.entries(room.players)
    .sort((a, b) => a[1].joinedAt - b[1].joinedAt)
    .map(([id]) => id);
}

// 結算時這一級揭曉了沒（從最小的獎往上揭曉）
function revealed(room, tier) {
  return room.phase === 'done' && tier >= room.settings.prizes.length - room.game.reveal;
}

function publicState(room, online) {
  const g = room.game;
  const need = room.settings.lines;
  const state = {
    code: room.code,
    hostId: room.hostId,
    canBack: !!room.undoCount,
    phase: room.phase,
    started: room.started,
    maxPlayers: room.maxPlayers,
    minPlayers: MIN_PLAYERS,
    settings: room.settings,
    players: sortedIds(room).map((id) => {
      const p = room.players[id];
      const card = g && g.dealt && g.cards[id];
      const win = g && g.winners.find((w) => w.id === id);
      return {
        id, nickname: p.nickname, avatar: p.avatar, online: online.has(id),
        marked: card ? markedCount(card.marks) : 0,
        lines: card ? lineCount(card.marks) : 0,
        near: room.phase === 'play' && !!card && !win && isNear(card.marks, need),
        place: win ? win.place : null,
        claimed: !!g && g.claims.includes(id),
      };
    }),
    game: null,
    event: null,
  };
  if (!g) return state;
  const special = room.settings.mode === 'special';
  state.game = {
    balls: g.balls,
    called: g.called,
    log: g.log || g.called.map((n) => ({ kind: 'num', n })),
    last: g.last,
    dealt: g.dealt,
    nextMini: special ? MINI_EVERY - (g.balls % MINI_EVERY) : null,
    queue: g.queue,
    claims: g.claims,
    winners: g.winners.map((w) => ({
      id: w.id, place: w.place, tier: revealed(room, w.tier) ? w.tier : null,
      nickname: room.players[w.id]?.nickname || '', avatar: room.players[w.id]?.avatar || '',
    })),
    slots: g.slots.length,
    reveal: g.reveal,
    left: g.bag.length,
    autoLeft: room.autoAt ? Math.max(0, room.autoAt - Date.now()) : null,
  };
  const ev = room.event;
  if (!ev) return state;
  const now = Date.now();
  const e = { kind: ev.kind, type: ev.type, stage: ev.stage, seq: ev.seq, duel: !!ev.duel, left: ev.at ? Math.max(0, ev.at - now) : null };
  if (ev.kind === 'special') e.info = ev.info;
  if (ev.kind === 'bingo') e.list = ev.list;
  if (ev.stage === 'pick') {
    e.pickers = ev.pickers;
    e.picked = Object.keys(ev.picked);
  }
  if (ev.kind === 'mini') {
    e.players = ev.players;
    e.n = ev.n;
    e.submitted = Object.keys(ev.scores).length;
    if (ev.type === 'minority') e.q = ev.extra.q;
    if (ev.type === 'math' && ev.extra.q) e.q = { a: ev.extra.q.a, b: ev.extra.q.b, op: ev.extra.q.op, options: ev.extra.q.options };
    if (ev.type === 'tug') {
      e.teams = ev.extra.teams;
      e.tug = [0, 1].map((t) => ev.players.filter((id) => ev.extra.teams && ev.extra.teams[id] === t).reduce((s, id) => s + (ev.scores[id] || 0), 0));
    }
    // 結果（含直接選格子那段）：贏家在最上面，其他人的成績也列出來（老闆 12/09）
    if (ev.stage === 'result' || ev.stage === 'pick' || ev.stage === 'done') {
      e.ranking = ev.ranking.map((id) => ({ id, score: ev.scores[id] }));
      e.out = ev.out.map((id) => ({ id, score: ev.scores[id] ?? null }));
      e.winners = ev.winners;
      if (ev.type === 'math') e.q.answer = ev.extra.q.answer;
      if (ev.type === 'chicken') e.fuse = ev.extra.fuse;
      if (ev.type === 'minority') e.votes = [0, 1].map((v) => Object.values(ev.scores).filter((x) => x === v).length);
    }
  }
  state.event = e;
  return state;
}

// 只給那支手機：自己的卡（發卡之後）、第幾位賓果、揭曉了的獎、小遊戲交了什麼
function privateState(room, id) {
  const g = room.game;
  if (!g || !g.cards[id] || !g.dealt) return { card: null };
  const card = g.cards[id];
  const win = g.winners.find((w) => w.id === id) || null;
  const ev = room.event;
  const you = {
    card: { nums: card.nums, marks: card.marks },
    place: win ? win.place : null,
    prize: win && revealed(room, win.tier) ? room.settings.prizes[win.tier].name : null,
    canBingo: !win && hasLine(card.marks, room.settings.lines),
    lines: lineCount(card.marks),
    claimed: g.claims.includes(id),
  };
  if (ev && ev.kind === 'mini' && ev.players.includes(id)) {
    you.mini = { in: true, score: ev.scores[id] ?? null, team: ev.extra.teams ? ev.extra.teams[id] : null, auto: !!(ev.extra.auto && ev.extra.auto.includes(id)) };
  }
  if (ev && ev.stage === 'pick') you.pick = ev.pickers.includes(id) ? (id in ev.picked ? 'done' : 'todo') : null;
  return you;
}

function cleanAvatar(value) {
  if (typeof value !== 'string') return '';
  return /^[a-z]{1,20}$/.test(value) ? value : '';
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
