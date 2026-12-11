/*
 * 禮物爭奪戰：一個房間 = 一個 Durable Object instance。骨架照交換禮物拍賣會（apps/gift/src/room.js）：
 * WebSocket 用 Hibernation API、每次改動都寫回 storage、所有計時共用一個 alarm、主持人「上一步」靠快照。
 *
 *   lobby 等人
 *   → tags 發禮物號碼（每支手機只看到自己的，寫在禮物上）
 *   → cards 每人從蓋著的牌裡抽一張功能牌（只有自己看得到）
 *   → turn 系統排順序叫人上台，一個人一輪，room.turn.stage：
 *        call 請 ○○ 上台（按抽籤；有「二選一」可以抽兩件）→ draw 籤筒搖一搖 → pick（二選一才有）挑一件留下
 *        → decide 當場拆，抽的人決定要不要出牌 → shield（被動到的人有護盾才有，10 秒）
 *        → grab 大家 10 秒內可以「搶」→ shield → duel（兩個人以上同搶，room.phase 是 duel）→ settled 主持人按下一位
 *   → swap 只剩自己的禮物：轉輪盤抽一個人換（拍賣會的特權輪盤）
 *   → final 最後出牌：手上還有牌的人照順序，一人一次機會
 *   → done 結果
 *
 * 公開的 state 不放誰手上是什麼牌、誰按了搶（只有人數）；自己的牌、能對誰出牌只放在各自的 you。
 * 主持人只有一個「下一步」（next），要做什麼由現在的 stage 決定；key 對不上（別人剛好先按了）就不動作。
 */

import {
  buildDeck, buildOrder, canPlay, canSteal, canTwo, cleanMaxPlayers, cleanText, closestTo, drawable, exchange, finalPlayers,
  hasTarget, holds, newCylinder, nextDrawer, pick, shuffle, stealsLeft, targetsFor,
} from './game.js';

const IDLE_MS = 3 * 60 * 60 * 1000; // 3 小時沒有人動作就清空房間
const MIN_PLAYERS = 3;
const MAX_NICKNAME_LENGTH = 16;
const DRAW_MS = 3200; // 籤筒搖一搖
const GRAB_MS = 10000; // 大家決定要不要搶
const SHIELD_MS = 10000; // 要不要用護盾（老闆 12/11：5 秒太趕，改 10 秒）
const SWAP_SPIN_MS = 5000;
const DUEL_INTRO_MS = 7500; // 輪盤轉 4 秒＋停在結果 3 秒多
const DUELS = ['seconds', 'card', 'popper'];
const MAX_STEPS = 60; // 40 個人也退得回前面

export class GiftStealRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.room = null;
  }

  async loadRoom() {
    if (!this.room) this.room = (await this.ctx.storage.get('room')) ?? null;
    return this.room;
  }

  async saveRoom({ touch = false } = {}) {
    if (touch) this.room.lastActive = Date.now();
    // 「上一步」的快照：一份一個 key（塞進同一個值會超過 128 KB）
    if (this.snaps) {
      await this.ctx.storage.put(this.snaps);
      this.snaps = null;
    }
    if (this.dropSnaps && this.dropSnaps.length) {
      await this.ctx.storage.delete(this.dropSnaps);
      this.dropSnaps = null;
    }
    await this.ctx.storage.put('room', this.room);
    await this.scheduleAlarm(this.room);
  }

  async commit() {
    await this.saveRoom({ touch: true });
    this.broadcast(this.room);
  }

  async scheduleAlarm(room) {
    const times = [(room.lastActive || Date.now()) + IDLE_MS];
    if ((room.phase === 'turn' || room.phase === 'final') && room.turn && room.turn.at) times.push(room.turn.at);
    if (room.phase === 'swap' && room.swap && room.swap.at) times.push(room.swap.at);
    if (room.phase === 'duel' && room.duel && room.duel.at) times.push(room.duel.at);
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
    const { code, hostId, lang, maxPlayers, hostPlays, hostScreen } = await request.json();
    this.room = {
      code,
      hostId,
      lang,
      maxPlayers: cleanMaxPlayers(maxPlayers),
      hostScreen: !!hostScreen, // 電腦／平板開房：那台就是主畫面兼主持台，主持人要玩就用手機加入
      settings: { hostPlays: hostPlays !== false && !hostScreen },
      createdAt: Date.now(),
      lastActive: Date.now(),
      phase: 'lobby',
      started: false,
      players: {}, // { [id]: { nickname, avatar, joinedAt } }
      game: null, // 見 game.js 開頭的 g
      turn: null,
      duel: null,
      swap: null,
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
    // 主畫面只看不按；開房的那台主畫面例外，它就是主持台（只收主持人的指令）
    if (who.screen && who.clientId !== room.hostId) return this.sendError(ws, 'not_joined');
    if (!who.screen) {
      const id = who.clientId;
      switch (msg.t) {
        case 'leave':
          return this.handleLeave(ws, room, who);
        case 'pickCard':
          return this.handlePickCard(room, id, msg);
        case 'draw':
          return this.handleDraw(room, id, msg);
        case 'keep':
          return this.handleKeep(room, id, msg);
        case 'play':
          return this.handlePlay(room, id, msg);
        case 'pass':
          return this.handlePass(room, id);
        case 'grab':
          return this.handleGrab(room, id);
        case 'shield':
          return this.handleShield(room, id, msg);
        case 'swapSpin':
          return this.handleSwapSpin(room, id);
        case 'duelSeconds':
          return this.handleDuelSeconds(room, who, msg);
        case 'duelDraw':
          return this.handleDuelDraw(room, who, msg);
        case 'duelPull':
          return this.handleDuelPull(room, who);
        default:
      }
    }

    if (who.clientId !== room.hostId) return this.sendError(ws, 'host_only');
    switch (msg.t) {
      case 'setSettings':
        return this.handleSetSettings(room, msg);
      case 'startGame':
        return this.handleStartGame(ws, room);
      case 'next':
        return this.handleNext(room, msg);
      case 'back':
        return this.handleBack(room);
      case 'again':
        return this.handleAgain(room);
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

  /* ---------- 加入：玩家要暱稱；主畫面（screen）不用、也不在名單裡 ---------- */

  async handleHello(ws, room, msg) {
    const clientId = typeof msg.clientId === 'string' ? msg.clientId.slice(0, 64) : '';
    if (!clientId) return this.sendError(ws, 'bad_client_id', true);

    if (msg.screen) {
      ws.serializeAttachment({ clientId, screen: true });
      ws.send(JSON.stringify({ t: 'welcome', you: { id: clientId, host: clientId === room.hostId, screen: true } }));
      this.broadcast(room);
      return;
    }

    const nickname = cleanText(msg.nickname, MAX_NICKNAME_LENGTH);
    if (!nickname) return this.sendError(ws, 'nickname_required');

    const known = room.players[clientId];
    if (!known && Object.keys(room.players).length >= room.maxPlayers) return this.sendError(ws, 'room_full', true);
    // 開始之後才來的人：不能再加入（禮物數是開始時的人數）
    if (!known && room.started && room.phase !== 'done') return this.sendError(ws, 'game_started', true);

    room.players[clientId] = { nickname, avatar: cleanAvatar(msg.avatar), joinedAt: known?.joinedAt ?? Date.now() };
    ws.serializeAttachment({ clientId });
    await this.saveRoom({ touch: true });
    ws.send(JSON.stringify({ t: 'welcome', you: { id: clientId, host: clientId === room.hostId, nickname } }));
    this.broadcast(room);
  }

  /* ---------- 大廳設定、開始 ---------- */

  async handleSetSettings(room, msg) {
    if (room.phase !== 'lobby' && room.phase !== 'done') return;
    if ('hostPlays' in msg && !room.hostScreen) room.settings.hostPlays = !!msg.hostPlays;
    await this.commit();
  }

  playerIds(room) {
    return sortedIds(room).filter((id) => id !== room.hostId || room.settings.hostPlays);
  }

  async handleStartGame(ws, room) {
    if (room.phase !== 'lobby' && room.phase !== 'done') return;
    const players = this.playerIds(room);
    if (players.length < MIN_PLAYERS) return this.sendError(ws, 'need_players');
    const owner = {};
    shuffle(players).forEach((id, i) => (owner[i + 1] = id));
    this.clearSteps(room);
    room.started = true;
    room.game = {
      players,
      owner, // 誰帶幾號（拆開之後才公開那一件）
      opened: [], // 已經拆開的號碼
      deck: buildDeck(players.length),
      picks: {}, // { 人: 第幾張牌 }
      hand: {},
      used: {},
      pool: players.map((_, i) => i + 1),
      held: {},
      order: [],
      prev: {},
      last: null,
      turnNo: 0,
      moves: {}, // { 號碼: 換過幾次手 }
      finals: null, // 最後出牌還沒輪到的人
    };
    room.turn = null;
    room.duel = null;
    room.swap = null;
    room.phase = 'tags';
    this.checkpoint(room);
    await this.commit();
  }

  /* ---------- 抽功能牌 ---------- */

  async handlePickCard(room, id, msg) {
    const g = room.game;
    if (room.phase !== 'cards' || !g.players.includes(id) || id in g.picks) return;
    this.takeCard(g, id, Number(msg.index));
    this.checkpoint(room, true); // 退回這一步時，已經抽好的不用重抽
    await this.commit();
  }

  takeCard(g, id, index) {
    const taken = new Set(Object.values(g.picks));
    const free = g.deck.map((_, i) => i).filter((i) => !taken.has(i));
    const i = free.includes(index) ? index : pick(free);
    g.picks[id] = i;
    g.hand[id] = g.deck[i];
  }

  /* ---------- 主持人的「下一步」：照現在的步驟決定做什麼 ---------- */

  async handleNext(room, msg) {
    if (msg.key !== stepKey(room)) return; // 畫面還沒更新就又按了一次（或別人剛好先動作）
    const g = room.game;
    const turn = room.turn;
    if (room.phase === 'tags') {
      room.phase = 'cards';
      this.checkpoint(room);
    } else if (room.phase === 'cards') {
      for (const id of g.players) if (!(id in g.picks)) this.takeCard(g, id, -1); // 還沒抽的幫他抽
      this.checkpoint(room, true);
      g.order = buildOrder(g.players, g.hand);
      this.nextTurn(room);
    } else if (room.phase === 'turn') {
      if (turn.stage === 'call') this.draw(room, false);
      else if (turn.stage === 'pick') this.keep(room, pick(turn.gifts));
      else if (turn.stage === 'decide') this.openGrab(room);
      else if (turn.stage === 'grab') this.closeGrab(room);
      else if (turn.stage === 'shield') this.resolveShield(room, null);
      else if (turn.stage === 'settled') this.nextTurn(room);
      else return;
    } else if (room.phase === 'final') {
      if (turn.stage === 'shield') this.resolveShield(room, null);
      else if (turn.stage === 'decide') this.settle(room);
      else this.nextFinal(room);
    } else if (room.phase === 'duel') {
      if (room.duel.stage === 'done') this.finishGrabDuel(room);
      else if (room.duel.stage === 'play') this.forceDuel(room);
      else return;
    } else if (room.phase === 'swap') {
      if (room.swap.done) this.nextTurn(room);
      else if (!room.swap.target) this.spinSwap(room);
      else return;
    } else return;
    await this.commit();
  }

  /* ---------- 一個人一輪 ---------- */

  nextTurn(room) {
    const g = room.game;
    const id = nextDrawer(g);
    room.duel = null;
    room.swap = null;
    if (!id) return this.startFinal(room);
    g.turnNo += 1;
    const again = g.last !== null && id in g.prev;
    if (!drawable(g, id).length) {
      // 剩下的只有自己帶的那一件：轉輪盤抽一個人換（特權時間）
      room.phase = 'swap';
      room.turn = null;
      room.swap = { id, gift: g.pool[0], pool: g.players.filter((x) => g.held[x]), target: null, at: 0, done: false };
      return this.checkpoint(room);
    }
    room.phase = 'turn';
    room.turn = { id, stage: 'call', at: 0, again, gift: null, gifts: null, two: false, ask: null, grabs: [], events: [] };
    this.checkpoint(room);
  }

  async handleDraw(room, id, msg) {
    if (room.phase !== 'turn' || room.turn.stage !== 'call' || room.turn.id !== id) return;
    if (msg.two && !canTwo(room.game, id)) return;
    this.draw(room, !!msg.two);
    await this.commit();
  }

  draw(room, two) {
    const g = room.game;
    const turn = room.turn;
    const gifts = shuffle(drawable(g, turn.id)).slice(0, two ? 2 : 1);
    if (two) {
      g.used[turn.id] = true;
      turn.two = true;
      turn.events.push({ t: 'card', card: 'two', by: turn.id, targets: [] });
    }
    turn.gifts = gifts;
    turn.stage = 'draw';
    turn.at = Date.now() + DRAW_MS;
    room.atStep = false;
  }

  finishDraw(room) {
    const turn = room.turn;
    if (turn.two) {
      turn.stage = 'pick';
      turn.at = 0;
    } else this.keep(room, turn.gifts[0]);
  }

  async handleKeep(room, id, msg) {
    if (room.phase !== 'turn' || room.turn.stage !== 'pick' || room.turn.id !== id || !room.turn.gifts.includes(msg.gift)) return;
    this.keep(room, msg.gift);
    await this.commit();
  }

  // 決定是這一件：拿到手上、公開是誰帶的、當場拆
  keep(room, gift) {
    const g = room.game;
    const turn = room.turn;
    g.pool = g.pool.filter((x) => x !== gift);
    g.held[turn.id] = gift;
    g.opened.push(gift);
    if (!(turn.id in g.prev)) g.prev[turn.id] = g.last && g.last !== turn.id ? g.last : null;
    else if (g.last && g.last !== turn.id) g.prev[turn.id] = g.last;
    g.last = turn.id;
    turn.gift = gift;
    turn.stage = 'decide';
    turn.at = 0;
  }

  holderOf(g, gift) {
    return g.players.find((id) => g.held[id] === gift) || null;
  }

  // 出牌：輪到自己的時候（或最後出牌）
  async handlePlay(room, id, msg) {
    const g = room.game;
    const turn = room.turn;
    if ((room.phase !== 'turn' && room.phase !== 'final') || turn.stage !== 'decide' || turn.id !== id) return;
    const targets = Array.isArray(msg.targets) ? msg.targets.slice(0, 2) : [];
    const card = g.hand[id];
    if (!canPlay(g, id, targets, room.phase)) return;
    turn.events.push({ t: 'card', card, by: id, targets });
    this.act(room, { card, by: [id], targets });
    await this.commit();
  }

  async handlePass(room, id) {
    if ((room.phase !== 'turn' && room.phase !== 'final') || room.turn.stage !== 'decide' || room.turn.id !== id) return;
    if (room.phase === 'final') this.settle(room);
    else this.openGrab(room);
    await this.commit();
  }

  /*
   * 一張牌要生效之前：禮物會被動到的人（targets）有護盾就先問他 10 秒。
   * action = { card, by: [出牌的人]（同搶可能好幾個）, targets }
   */
  act(room, action) {
    const g = room.game;
    const ids = action.targets.filter((id) => g.held[id] && holds(g, id, 'shield'));
    if (!ids.length) return this.apply(room, action);
    room.turn.ask = { ids, no: [], action };
    room.turn.stage = 'shield';
    room.turn.at = Date.now() + SHIELD_MS;
    room.atStep = false;
  }

  async handleShield(room, id, msg) {
    const turn = room.turn;
    if (!turn || turn.stage !== 'shield' || !turn.ask.ids.includes(id) || turn.ask.no.includes(id)) return;
    if (msg.use) this.resolveShield(room, id);
    else {
      turn.ask.no.push(id);
      if (turn.ask.no.length === turn.ask.ids.length) this.resolveShield(room, null);
    }
    await this.commit();
  }

  // by＝用了護盾的人；null＝沒人用（時間到、都按不用），護盾留著
  resolveShield(room, by) {
    const g = room.game;
    const { action } = room.turn.ask;
    room.turn.ask = null;
    room.turn.at = 0;
    if (!by) return this.apply(room, action);
    g.used[by] = true;
    for (const id of action.by) g.used[id] = true;
    room.turn.events.push({ t: 'shield', by, from: action.by, card: action.card });
    this.afterAct(room, action);
  }

  apply(room, action) {
    const g = room.game;
    // 好幾個人同時搶：先比一場小遊戲（每個人的牌都算用掉）
    if (action.by.length > 1) return this.startDuel(room, action.by);
    for (const id of action.by) g.used[id] = true;
    const [a, b] = action.card === 'match' ? action.targets : [action.by[0], action.targets[0]];
    this.move(room, a, b);
    room.turn.events.push({ t: 'move', card: action.card, a, b, ga: g.held[a] || null, gb: g.held[b] || null });
    this.afterAct(room, action);
  }

  move(room, a, b) {
    const g = room.game;
    for (const id of [a, b]) if (g.held[id]) g.moves[g.held[id]] = (g.moves[g.held[id]] || 0) + 1;
    exchange(g, a, b);
  }

  afterAct(room, action) {
    if (room.phase === 'turn' && action.card !== 'steal') this.openGrab(room);
    else this.settle(room);
  }

  // 大家有 10 秒可以搶剛拆開的這一件。場上的「搶」都用完了（大家算得出來）就不用等
  openGrab(room) {
    const turn = room.turn;
    if (!stealsLeft(room.game)) return this.settle(room);
    turn.stage = 'grab';
    turn.at = Date.now() + GRAB_MS;
    turn.grabs = [];
    room.atStep = false;
  }

  async handleGrab(room, id) {
    const turn = room.turn;
    if (room.phase !== 'turn' || turn.stage !== 'grab' || turn.grabs.includes(id)) return;
    if (!canSteal(room.game, id, this.holderOf(room.game, turn.gift))) return;
    turn.grabs.push(id);
    await this.commit();
  }

  closeGrab(room) {
    const turn = room.turn;
    if (!turn.grabs.length) return this.settle(room);
    const victim = this.holderOf(room.game, turn.gift);
    turn.events.push({ t: 'card', card: 'steal', by: turn.grabs[0], all: turn.grabs.slice(), targets: [victim] });
    this.act(room, { card: 'steal', by: turn.grabs.slice(), targets: [victim] });
  }

  settle(room) {
    room.turn.stage = 'settled';
    room.turn.at = 0;
    room.atStep = false;
  }

  /* ---------- 最後出牌 ---------- */

  startFinal(room) {
    room.game.finals = finalPlayers(room.game);
    this.nextFinal(room);
  }

  nextFinal(room) {
    const g = room.game;
    room.duel = null;
    room.swap = null;
    while (g.finals.length) {
      const id = g.finals.shift();
      if (!hasTarget(g, id, 'final')) continue; // 這張牌已經沒有對象可以用了
      g.turnNo += 1;
      room.phase = 'final';
      room.turn = { id, stage: 'decide', at: 0, gift: g.held[id], gifts: null, two: false, ask: null, grabs: [], events: [] };
      return this.checkpoint(room);
    }
    room.phase = 'done';
    room.turn = null;
    this.checkpoint(room);
  }

  /* ---------- 特權時間：只剩自己帶的那件，抽一個人跟他換 ---------- */

  async handleSwapSpin(room, id) {
    if (room.phase !== 'swap' || room.swap.target || room.swap.id !== id) return;
    this.spinSwap(room);
    await this.commit();
  }

  spinSwap(room) {
    room.swap.target = pick(room.swap.pool);
    room.swap.at = Date.now() + SWAP_SPIN_MS;
    room.atStep = false;
  }

  finishSwap(room) {
    const g = room.game;
    const { id, gift, target } = room.swap;
    g.pool = [];
    g.opened.push(gift);
    g.held[id] = gift;
    g.prev[id] = g.last;
    g.last = id;
    this.move(room, id, target);
    room.swap.got = g.held[id];
    room.swap.at = 0;
    room.swap.done = true;
  }

  /* ---------- 主持人「上一步」 ----------
   * 每走到一個停得住的步驟（發號碼、抽功能牌、每個人上台、特權、最後出牌的每個人、結果）存一份快照。
   * 這個人已經抽了或出牌了 → 回到請他上台；還停在步驟開頭 → 回到前一個步驟；第一個步驟再往回就是大廳 */
  checkpoint(room, replace = false) {
    room.steps = room.steps || [];
    room.stepSeq = (room.stepSeq || 0) + 1;
    const id = room.stepSeq;
    if (replace && room.steps.length) this.dropStep(room.steps.pop().id);
    room.steps.push({ id, phase: room.phase, who: room.turn?.id || room.swap?.id || null });
    while (room.steps.length > MAX_STEPS) this.dropStep(room.steps.shift().id);
    this.snaps = this.snaps || {};
    this.snaps['step:' + id] = structuredClone({ phase: room.phase, game: room.game, turn: room.turn, duel: null, swap: room.swap });
    room.atStep = true;
  }

  dropStep(id) {
    if (this.snaps) delete this.snaps['step:' + id];
    (this.dropSnaps = this.dropSnaps || []).push('step:' + id);
  }

  clearSteps(room) {
    for (const st of room.steps || []) this.dropStep(st.id);
    room.steps = [];
    room.atStep = false;
  }

  toLobby(room) {
    this.clearSteps(room);
    room.phase = 'lobby';
    room.started = false;
    room.game = null;
    room.turn = null;
    room.duel = null;
    room.swap = null;
  }

  async handleBack(room) {
    const target = backTarget(room);
    if (!target) return;
    if (target.phase === 'lobby') this.toLobby(room);
    else {
      const snap = await this.ctx.storage.get('step:' + target.id);
      if (!snap) return;
      if (room.atStep) this.dropStep(room.steps.pop().id);
      Object.assign(room, structuredClone(snap));
      room.atStep = true;
    }
    await this.commit();
  }

  /* ---------- 同時搶的對決（人數不限，大家用自己的手機；跟拍賣會同一套） ---------- */

  startDuel(room, players) {
    room.phase = 'duel';
    room.turn.stage = 'duel'; // 從「問護盾」接過來的話，別讓人以為還在問
    room.turn.at = 0;
    room.atStep = false;
    room.duel = {
      type: (players.length <= 4 ? DUELS : DUELS.filter((x) => x !== 'popper'))[Math.floor(Math.random() * (players.length <= 4 ? DUELS.length : DUELS.length - 1))],
      players,
      stage: 'intro',
      at: Date.now() + DUEL_INTRO_MS,
      data: {},
      winner: null,
    };
  }

  beginDuel(room) {
    const d = room.duel;
    d.stage = 'play';
    d.at = 0;
    if (d.type === 'seconds') d.data = { target: 3 + Math.floor(Math.random() * 5), times: {} };
    if (d.type === 'card') {
      const count = Math.max(5, d.players.length + 3);
      const values = shuffle(Array.from({ length: 100 }, (_, i) => i + 1)).slice(0, count);
      d.data = { values, picks: {} };
    }
    if (d.type === 'popper') d.data = { alive: shuffle(d.players), turn: 0, chambers: newCylinder(), index: 0, out: [], last: null };
  }

  finishDuel(room, winner) {
    const d = room.duel;
    d.stage = 'done';
    d.winner = winner;
    d.at = 0;
    room.atStep = false;
  }

  inDuel(room, id) {
    return room.phase === 'duel' && room.duel.stage === 'play' && room.duel.players.includes(id);
  }

  async handleDuelSeconds(room, who, msg) {
    if (!this.inDuel(room, who.clientId) || room.duel.type !== 'seconds') return;
    const d = room.duel;
    const t = Number(msg.time);
    if (!(t > 0 && t < 60) || who.clientId in d.data.times) return;
    d.data.times[who.clientId] = Math.round(t * 100) / 100;
    if (d.players.every((id) => id in d.data.times)) this.settleSeconds(room);
    await this.commit();
  }

  settleSeconds(room) {
    const d = room.duel;
    const winners = closestTo(d.data.times, d.data.target);
    const pool = winners.length ? winners : d.players;
    this.finishDuel(room, pool[Math.floor(Math.random() * pool.length)]);
  }

  // 抽牌：點一張還沒被拿走的牌（不給 index 就隨機一張）；大家都拿了就翻牌，數字最大的贏
  async handleDuelDraw(room, who, msg) {
    if (!this.inDuel(room, who.clientId) || room.duel.type !== 'card') return;
    const data = room.duel.data;
    if (who.clientId in data.picks) return;
    const taken = new Set(Object.values(data.picks));
    const free = data.values.map((_, i) => i).filter((i) => !taken.has(i));
    let idx = Number(msg && msg.index);
    if (!free.includes(idx)) idx = free[Math.floor(Math.random() * free.length)];
    data.picks[who.clientId] = idx;
    if (room.duel.players.every((id) => id in data.picks)) this.settleCards(room);
    await this.commit();
  }

  settleCards(room) {
    const d = room.duel;
    const data = d.data;
    let best = null;
    for (const id of d.players) if (best === null || data.values[data.picks[id]] > data.values[data.picks[best]]) best = id;
    this.finishDuel(room, best);
  }

  // 拉炮輪盤：輪流拉，砰的人出局；還剩兩個人以上就換新的彈夾繼續
  async handleDuelPull(room, who) {
    if (room.phase !== 'duel' || room.duel.stage !== 'play' || room.duel.type !== 'popper') return;
    const data = room.duel.data;
    if (who.clientId !== data.alive[data.turn % data.alive.length]) return;
    this.pullPopper(room);
    await this.commit();
  }

  pullPopper(room) {
    const data = room.duel.data;
    const idx = data.turn % data.alive.length;
    const id = data.alive[idx];
    const bang = data.chambers[data.index];
    data.index += 1;
    data.last = { id, bang };
    if (!bang) {
      data.turn = idx + 1;
      return;
    }
    data.out.push(id);
    data.alive.splice(idx, 1);
    if (data.alive.length === 1) return this.finishDuel(room, data.alive[0]);
    data.chambers = newCylinder();
    data.index = 0;
    data.turn = idx;
  }

  // 主持人：有人離線卡住了，用現有的結果決定
  forceDuel(room) {
    const d = room.duel;
    if (d.type === 'seconds') this.settleSeconds(room);
    if (d.type === 'card') {
      const taken = new Set(Object.values(d.data.picks));
      for (const id of d.players) {
        if (id in d.data.picks) continue;
        const free = d.data.values.map((_, i) => i).filter((i) => !taken.has(i));
        d.data.picks[id] = pick(free);
        taken.add(d.data.picks[id]);
      }
      this.settleCards(room);
    }
    if (d.type === 'popper') this.pullPopper(room);
  }

  // 對決贏的人把禮物搶走；參加的人牌都用掉
  finishGrabDuel(room) {
    const g = room.game;
    const { players, winner } = room.duel;
    const victim = this.holderOf(g, room.turn.gift);
    for (const id of players) g.used[id] = true;
    room.phase = 'turn';
    room.duel = null;
    this.move(room, winner, victim);
    room.turn.events.push({ t: 'move', card: 'steal', a: winner, b: victim, ga: g.held[winner] || null, gb: g.held[victim] || null, duel: true });
    this.settle(room);
  }

  /* ---------- 計時 ---------- */

  async alarm() {
    const room = await this.loadRoom();
    if (!room) return;
    const now = Date.now();
    if (now >= (room.lastActive || 0) + IDLE_MS) return this.expire();
    let changed = false;
    for (let guard = 0; guard < 5; guard += 1) {
      const turn = (room.phase === 'turn' || room.phase === 'final') && room.turn && room.turn.at && now >= room.turn.at ? room.turn : null;
      if (turn && turn.stage === 'draw') this.finishDraw(room);
      else if (turn && turn.stage === 'grab') this.closeGrab(room);
      else if (turn && turn.stage === 'shield') this.resolveShield(room, null);
      else if (room.phase === 'swap' && room.swap.at && now >= room.swap.at) this.finishSwap(room);
      else if (room.phase === 'duel' && room.duel.stage === 'intro' && now >= room.duel.at) this.beginDuel(room);
      else break;
      changed = true;
    }
    await this.saveRoom();
    if (changed) this.broadcast(room);
  }

  async expire() {
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.close(1000, 'room_expired');
      } catch {
        /* 已經斷了 */
      }
    }
    await this.ctx.storage.deleteAll();
    this.room = null;
  }

  /* ---------- 再玩一次、名單、離開、關房 ---------- */

  async handleAgain(room) {
    if (room.phase !== 'done') return;
    this.toLobby(room);
    await this.commit();
  }

  async handleKick(ws, room, msg) {
    const playerId = typeof msg.playerId === 'string' ? msg.playerId : '';
    if (!room.players[playerId] || playerId === room.hostId) return this.sendError(ws, 'no_such_player');
    // 開始之後不能移出（禮物數是開始時的人數）
    if (room.started && room.phase !== 'done') return this.sendError(ws, 'game_started');
    delete room.players[playerId];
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
    if (who.clientId === room.hostId) return;
    // 開始之後離開：名單留著（他的禮物和錢還在），只是斷線
    if (!room.started || room.phase === 'done') delete room.players[who.clientId];
    ws.serializeAttachment(null);
    await this.saveRoom({ touch: true });
    try {
      ws.close(1000, 'left');
    } catch {
      /* 已經在關了 */
    }
    this.broadcast(room);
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

  /* ---------- 傳送 ---------- */

  onlineIds() {
    const online = new Set();
    for (const socket of this.ctx.getWebSockets()) {
      const who = socket.deserializeAttachment();
      if (who?.clientId && !who.screen) online.add(who.clientId);
    }
    return online;
  }

  broadcast(room) {
    const state = publicState(room, this.onlineIds(), this.ctx.getWebSockets().filter((s) => s.deserializeAttachment()?.screen).length);
    for (const socket of this.ctx.getWebSockets()) {
      const who = socket.deserializeAttachment();
      if (!who) continue;
      try {
        socket.send(JSON.stringify({ t: 'state', state, you: who.screen ? null : privateState(room, who.clientId) }));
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

// 按上一步會回到哪個步驟（見 GiftRoom.checkpoint）
function backTarget(room) {
  const steps = room.steps || [];
  if (!room.started || room.phase === 'lobby' || !steps.length) return null;
  if (!room.atStep) return steps[steps.length - 1];
  return steps.length > 1 ? steps[steps.length - 2] : { phase: 'lobby' };
}

// 現在停在哪一步（主持人的「下一步」要帶著這個，畫面還沒更新就按第二次不會連跳兩步）
function stepKey(room) {
  return [room.phase, room.game?.turnNo || 0, room.turn?.stage || '', room.duel?.stage || '', room.swap ? (room.swap.done ? 'done' : room.swap.target ? 'spin' : 'wait') : ''].join('|');
}

function sortedIds(room) {
  return Object.entries(room.players)
    .sort((a, b) => a[1].joinedAt - b[1].joinedAt)
    .map(([id]) => id);
}

/*
 * 給所有人（含主畫面）的狀態。**不放手牌**：players[].card 是 'back'（還有一張沒用）、牌名（用掉了，大家都看到了）、null。
 * 還沒拆開的禮物不說是誰帶的。serverNow 給客戶端校正時鐘（倒數用）
 */
function publicState(room, online, screens) {
  const g = room.game;
  const state = {
    code: room.code,
    key: stepKey(room),
    hostId: room.hostId,
    hostScreen: !!room.hostScreen,
    phase: room.phase,
    started: room.started,
    settings: room.settings,
    maxPlayers: room.maxPlayers,
    minPlayers: MIN_PLAYERS,
    serverNow: Date.now(),
    screens,
    players: sortedIds(room).map((id) => {
      const p = room.players[id];
      const playing = g ? g.players.includes(id) : id !== room.hostId || room.settings.hostPlays;
      return {
        id,
        nickname: p.nickname,
        avatar: p.avatar,
        online: online.has(id),
        playing,
        gift: g && g.held[id] ? g.held[id] : null,
        card: !g || !g.hand[id] ? null : g.used[id] || room.phase === 'done' ? g.hand[id] : 'back',
        used: !!(g && g.used[id]),
      };
    }),
  };
  if (!g) return state;
  const back = backTarget(room);
  // undo：會取消已經發生的事（按之前先確認）
  state.back = back ? { phase: back.phase, who: back.who || null, undo: !['tags', 'cards', 'lobby'].includes(room.phase) && !(room.phase === 'turn' && room.turn.stage === 'call' && back.phase === 'cards') } : null;
  state.total = g.players.length;
  state.left = g.pool.length;
  state.turnNo = g.turnNo;
  state.owners = Object.fromEntries(g.opened.map((n) => [n, g.owner[n]])); // 拆開的才公開是誰帶的
  if (room.phase === 'cards') {
    // 蓋著的牌：哪幾張被誰拿走了（不含是什麼牌）
    state.cards = { count: g.deck.length, picks: g.picks };
  }
  if (room.phase === 'turn' || room.phase === 'final' || room.phase === 'duel') {
    const turn = room.turn;
    state.turn = {
      id: turn.id,
      stage: turn.stage,
      at: turn.at,
      again: !!turn.again,
      two: !!turn.two,
      gift: turn.gift,
      gifts: turn.stage === 'pick' ? turn.gifts : null,
      grabs: turn.stage === 'grab' ? turn.grabs.length : 0,
      events: turn.events,
      // 正在等誰決定要不要用護盾、是被哪張牌動到
      ask: turn.ask ? { ids: turn.ask.ids.filter((id) => !turn.ask.no.includes(id)), card: turn.ask.action.card, by: turn.ask.action.by } : null,
    };
    if (room.phase === 'final') state.finalLeft = g.finals.length;
  }
  if (room.phase === 'swap') state.swap = { ...room.swap };
  if (room.phase === 'duel') {
    const d = room.duel;
    state.duel = { type: d.type, players: d.players, stage: d.stage, at: d.at, winner: d.winner, data: publicDuel(d) };
  }
  if (room.phase === 'done') {
    state.results = g.players.map((id) => ({ id, gift: g.held[id], owner: g.owner[g.held[id]], moves: g.moves[g.held[id]] || 0 }));
  }
  return state;
}

function publicDuel(d) {
  if (d.type === 'seconds') return { target: d.data.target, done: Object.keys(d.data.times || {}), times: d.stage === 'done' ? d.data.times : null };
  if (d.type === 'card') return d.data.values ? { count: d.data.values.length, picks: d.data.picks, values: d.stage === 'done' ? d.data.values : null } : { count: 0, picks: {}, values: null };
  if (d.type === 'popper') {
    const data = d.data;
    return { alive: data.alive, turn: data.alive ? data.alive[data.turn % data.alive.length] : null, index: data.index, out: data.out, last: data.last };
  }
  return {};
}

// 只給那支手機的：自己帶幾號、手上的牌、現在可以做什麼
function privateState(room, id) {
  const g = room.game;
  if (!g) return { playing: id !== room.hostId || room.settings.hostPlays };
  if (!g.players.includes(id)) return { playing: false };
  const turn = room.turn;
  const you = {
    playing: true,
    myGift: Number(Object.keys(g.owner).find((n) => g.owner[n] === id)) || null,
    card: g.hand[id] || null,
    used: !!g.used[id],
    gift: g.held[id] || null,
  };
  const mine = turn && turn.id === id;
  if (room.phase === 'turn' && mine && turn.stage === 'call') you.canTwo = canTwo(g, id);
  if ((room.phase === 'turn' || room.phase === 'final') && mine && turn.stage === 'decide') you.targets = targetsFor(g, id, room.phase);
  if (room.phase === 'turn' && turn.stage === 'grab') {
    const holder = g.players.find((x) => g.held[x] === turn.gift);
    you.canGrab = canSteal(g, id, holder);
    you.grabbed = turn.grabs.includes(id);
  }
  if (turn && turn.stage === 'shield' && turn.ask) you.asked = turn.ask.ids.includes(id) && !turn.ask.no.includes(id);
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
