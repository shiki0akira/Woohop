/*
 * 一個房間 = 一個 Durable Object instance（idFromName(房號)）。架構照數字默契排排站（apps/lineup/src/room.js）：
 * WebSocket 用 Hibernation API，喚醒後記憶體會清空，所以每次改動都寫回 storage，連線身分放在 attachment。
 *
 * 交換禮物拍賣會（老闆 11/26～11/27）：
 *   lobby 等人（主持人設：一般／天使與惡魔、每人多少錢、主持人要不要一起交換）
 *   → tags 發號碼：每支手機只看到自己的禮物是幾號（不公開誰帶幾號），主持人按「都貼好了」才開拍（老闆 11/28）
 *   → lot 一件一件拍：先介紹（禮物主人說那一個字），主持人按「開始出價」才倒數；
 *     大家用自己的手機匿名出價，每次有人出價重新倒數 10 秒，時間到就成交（開始出價後 15 秒沒人出價就流標）
 *     **不能拍自己的禮物**；隨機分配也不會分回自己的（真的只剩自己的，就跟花最少的人對調）
 *   → result 揭曉誰標到，主持人按「下一件」（有人喜歡當場拆，老闆 11/28）
 *   → duel 同價（全押剛好等於最高價，人數不限）：秒數對決／抽牌比大小／拉炮輪盤，抽一個
 *   → 一輪拍完，流標的再拿出來拍給還沒拿到的人；天使惡魔模式接著拍惡魔禮物（用剩下的錢）
 *   → done 結果
 *
 * 三種連線：主持人（建房的人，要不要當玩家看 settings.hostPlays）、玩家、主畫面（screen，只看不按，接投影用）。
 * **誰出價不廣播**：共用 state 只有現在多少錢、幾次出價、幾個人同價；自己是不是最高只放在各自的 you。
 *
 * 計時用 DO 的 alarm：倒數到、揭曉結束、對決開場／結束、閒置清房，都排在同一個 alarm（取最早的那個）。
 */

import { cleanBudget, cleanMaxPlayers, cleanMode, cleanText, roundsFor, shuffle, applyBid, resolveLot, closestTo, newCylinder, STEPS, INTRO_MODES, PROMPTS, INTRO_MAX, promptsFor, tallyChoice, promptCandidates, ladderPlan, ANGEL_DEVIL_OPEN, introMs, secretLine } from './game.js';

const IDLE_MS = 3 * 60 * 60 * 1000; // 3 小時沒有人動作就清空房間
const MIN_BIDDERS = 2;
const MAX_NICKNAME_LENGTH = 16;
// 匿名爆料（要打字的題目）：開拍前先把所有禮物和那一句列成一覽，讓大家想好要搶哪件（老闆 12/15：不然容易流標）
const GIFT_LIST_MS = 60000;
const FIRST_MS = 15000; // 一件禮物開拍後，第一個人出價前的倒數（沒人出價就流標）
const BID_MS = 15000; // 每次有人出價重新倒數（老闆 11/30：10 秒太趕，改 15 秒）
const SWAP_SPIN_MS = 5000; // 剩自己的禮物：轉輪盤決定跟誰換，轉完揭曉
const DUEL_INTRO_MS = 7500; // 對決開場：輪盤轉 4 秒＋停在結果 3 秒多（老闆 11/30：轉完馬上跳掉看不懂）
const DUELS = ['seconds', 'card', 'popper'];
const VOTE_MS = 20000; // 投票（老闆 11/30：15 秒太短，改 20 秒）
const PREVIEW_MS = 60000; // 題目那一輪：先把題目秀出來 60 秒再投票，主持人可以提早（老闆 11/30）
const MAX_STEPS = 30; // 「上一步」最多退幾步（每一步存一份快照，各自一個 storage key）
const VOTE_REVEAL_MS = 3500; // 揭曉投票結果
const VOTE_SPIN_MS = 6500; // 同票：抽籤跳動約 3 秒＋揭曉
// 爬梯子：線一層一層往下走，層數多就走久一點（客戶端照 startedAt～at 播動畫）
const LADDER_BASE_MS = 3500;
const LADDER_ROW_MS = 260;
const LADDER_MAX_MS = 12000;

export class GiftRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.room = null;
  }

  angelDevilOpen() {
    return ANGEL_DEVIL_OPEN || this.env?.ANGEL_DEVIL === '1';
  }

  async loadRoom() {
    if (!this.room) this.room = (await this.ctx.storage.get('room')) ?? null;
    return this.room;
  }

  async saveRoom({ touch = false } = {}) {
    if (touch) this.room.lastActive = Date.now();
    // 「上一步」的快照：一份一個 key（整場遊戲的資料塞進同一個值會超過 128 KB）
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

  // 下一個要醒來的時間：倒數、揭曉、對決、閒置，取最早的
  async scheduleAlarm(room) {
    const times = [(room.lastActive || Date.now()) + IDLE_MS];
    if (room.phase === 'lot' && room.lot && room.lot.open) times.push(room.lot.endsAt);
    if (room.phase === 'lot' && room.lot && !room.lot.open && room.lot.introEndsAt) times.push(room.lot.introEndsAt);
    if (room.phase === 'gifts' && room.game && room.game.listEndsAt) times.push(room.game.listEndsAt);
    if (room.phase === 'swap' && room.swap && room.swap.at) times.push(room.swap.at);
    if (room.phase === 'duel' && room.duel && room.duel.at) times.push(room.duel.at);
    if (room.phase === 'vote' && room.vote && !room.vote.result) times.push(room.vote.endsAt);
    if (room.phase === 'ladder' && room.ladder && room.ladder.stage === 'run') times.push(room.ladder.at);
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
    const { code, hostId, lang, maxPlayers, hostPlays, hostScreen, mode } = await request.json();
    this.room = {
      code,
      hostId,
      lang,
      maxPlayers: cleanMaxPlayers(maxPlayers),
      // 用電腦／平板開房：那台就是主畫面兼主持台，主持人不在名單裡（要玩就用手機加入，老闆 11/30）
      hostScreen: !!hostScreen,
      settings: { mode: cleanMode(mode, this.angelDevilOpen()), budget: 1000, hostPlays: hostPlays !== false && !hostScreen },
      createdAt: Date.now(),
      lastActive: Date.now(),
      phase: 'lobby',
      started: false,
      players: {}, // { [id]: { nickname, avatar, joinedAt } }
      game: null, // 開始之後：{ bidders, money, rounds, roundIdx, total, queue, requeue, retry, won, lotNo, results }
      lot: null,
      result: null,
      duel: null,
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
      if (msg.t === 'leave') return this.handleLeave(ws, room, who);
      if (msg.t === 'bid') return this.handleBid(ws, room, who, msg);
      if (msg.t === 'duelSeconds') return this.handleDuelSeconds(room, who, msg);
      if (msg.t === 'duelDraw') return this.handleDuelDraw(room, who, msg);
      if (msg.t === 'duelPull') return this.handleDuelPull(room, who);
      if (msg.t === 'vote') return this.handleVote(room, who, msg);
      if (msg.t === 'setIntro') return this.handleSetIntro(room, who, msg);
    }
    if (msg.t === 'back' && who.clientId === room.hostId) return this.handleBack(room);
    if (msg.t === 'voteNext' && who.clientId === room.hostId) return this.handleVoteNext(room);
    if (msg.t === 'swapSpin') return this.handleSwapSpin(room, who);

    if (who.clientId !== room.hostId) return this.sendError(ws, 'host_only');
    switch (msg.t) {
      case 'setSettings':
        return this.handleSetSettings(room, msg);
      case 'startGame':
        return this.handleStartGame(ws, room);
      case 'decideIntro':
        return this.handleDecideIntro(room, msg);
      case 'skipWrite':
        return this.handleSkipWrite(room);
      case 'beginAuction':
        return this.handleBeginAuction(room);
      case 'openLot':
        return this.handleOpenLot(room);
      case 'endLot':
        return this.handleEndLot(room);
      case 'nextLot':
        return this.handleNextLot(room);
      case 'roundNext':
        return this.handleRoundNext(room);
      case 'ladderGo':
        return this.handleLadderGo(room);
      case 'duelForce':
        return this.handleDuelForce(room);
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
    const s = room.settings;
    if ('mode' in msg) s.mode = cleanMode(msg.mode, this.angelDevilOpen());
    if ('budget' in msg) s.budget = cleanBudget(msg.budget);
    if ('hostPlays' in msg && !room.hostScreen) s.hostPlays = !!msg.hostPlays;
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  bidderIds(room) {
    return sortedIds(room).filter((id) => id !== room.hostId || room.settings.hostPlays);
  }

  async handleStartGame(ws, room) {
    if (room.phase !== 'lobby' && room.phase !== 'done') return;
    const bidders = this.bidderIds(room);
    if (bidders.length < MIN_BIDDERS) return this.sendError(ws, 'need_players');
    const money = {};
    for (const id of bidders) money[id] = room.settings.budget;
    // 發號碼：每人一個號碼（天使惡魔兩件同號），誰帶幾號只有自己知道
    const owner = {};
    shuffle(bidders).forEach((id, i) => (owner[i + 1] = id));
    room.started = true;
    this.clearSteps(room);
    room.game = {
      bidders,
      money,
      rounds: roundsFor(room.settings.mode),
      roundIdx: 0,
      total: bidders.length, // 每一輪幾件禮物＝出價的人數（一人帶一件）
      queue: [],
      requeue: [],
      retry: false,
      won: {}, // 這一輪：{ [id]: 標到第幾號 }
      lotNo: 0,
      results: [], // [{ round, gift, winner, price, how: 'bid' | 'duel' | 'auto' | 'swap' }]
      owner, // { [禮物號碼]: 帶來的人 }（不廣播）
      intro: null, // 投票結果：'stage' 現身說法｜'secret' 匿名爆料（天使與惡魔每一輪各投一次，老闆 12/02）
      prompts: {}, // { [id]: { key, text } } 每個人的介紹題目和寫的那一句
    };
    // 先投票選介紹方式，再發號碼
    room.lot = null;
    room.result = null;
    room.duel = null;
    room.ladder = null;
    // 天使與惡魔：先放「第一輪：天使禮物」開場畫面，主持人按下一步才投票（老闆 12/02）
    if (room.game.rounds.length > 1) {
      room.phase = 'round';
      this.checkpoint(room);
    } else this.startVote(room, 'mode', INTRO_MODES, true); // 介紹方式也先看 60 秒再投（老闆 11/30）
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  /* ---------- 投票選介紹方式（大家一起選；棄票；同票隨機；主持人可直接決定） ---------- */

  // 兩輪投票（老闆 11/28）：先選介紹方式（mode），再選全場同一個介紹題目（prompt，3 題候選）
  // preview：題目那一輪先只秀題目（不能投），時間到或主持人按了才開始投
  startVote(room, kind, options, preview = false) {
    room.phase = 'vote';
    room.vote = { kind, options, stage: preview ? 'preview' : 'voting', endsAt: Date.now() + (preview ? PREVIEW_MS : VOTE_MS), votes: {}, result: null, revealAt: 0 };
    this.checkpoint(room);
  }

  beginVoting(room) {
    room.vote.stage = 'voting';
    room.vote.endsAt = Date.now() + VOTE_MS;
  }

  // 主持人的「下一步」：題目展示中 → 開始投票；結果公布了 → 進下一個步驟（老闆 11/30：公布後等主持人按）
  async handleVoteNext(room) {
    if (room.phase !== 'vote') return;
    if (room.vote.result) this.afterVote(room);
    else if (room.vote.stage === 'preview') this.beginVoting(room);
    else return;
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  async handleVote(room, who, msg) {
    if (room.phase !== 'vote' || room.vote.result || room.vote.stage !== 'voting') return;
    const choice = msg.choice === 'skip' || room.vote.options.includes(msg.choice) ? msg.choice : null;
    if (!choice) return;
    room.vote.votes[who.clientId] = choice;
    // 在線的人都投完就提早結束
    const online = this.onlineIds();
    if (Object.keys(room.players).filter((id) => online.has(id)).every((id) => id in room.vote.votes)) this.finishVote(room);
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  async handleDecideIntro(room, msg) {
    if (room.phase !== 'vote' || room.vote.result || !room.vote.options.includes(msg.choice)) return;
    this.finishVote(room, msg.choice);
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  finishVote(room, decided) {
    const t = tallyChoice(room.vote.votes, room.vote.options);
    room.vote.result = decided ? { choice: decided, counts: t.counts, random: false, decided: true } : t;
    // 同票要抽籤：留時間給畫面跳來跳去（老闆 11/28）
    // 題目那一輪一律用拉霸揭曉（投票或同票都轉，老闆 11/28）
    room.vote.revealAt = Date.now() + (room.vote.result.random || room.vote.kind === 'prompt' ? VOTE_SPIN_MS : VOTE_REVEAL_MS);
  }

  // 揭曉完：第一輪定介紹方式 → 開第二輪選題目；第二輪定題目 → 全場同一題，進發號碼
  afterVote(room) {
    const g = room.game;
    if (room.vote.kind === 'mode') {
      g.intro = room.vote.result.choice;
      return this.startVote(room, 'prompt', promptCandidates(g.intro), true);
    }
    g.promptKey = room.vote.result.choice;
    for (const id of g.bidders) g.prompts[id] = { key: g.promptKey, text: '' };
    this.applyDrafts(room); // 退回去又選回同一題：剛剛寫的還在
    // 要寫的（匿名爆料＋要寫的題目）先寫介紹，大家都送出就自動進標號碼；不用寫的直接標號碼
    // 退回去又選回同一題、大家都已經寫好了：也直接標號碼
    const g2 = room.game;
    if (this.writers(room).some((id) => !g2.prompts[id].done)) room.phase = 'write';
    // 現身說法：主人本來就會上台，不用保密、也不用標號碼（老闆 11/30），直接開拍第一件
    else if (g2.intro === 'stage') return this.startRound(room);
    else room.phase = 'tags';
    this.checkpoint(room);
  }

  writers(room) {
    const g = room.game;
    return g.bidders.filter((id) => needsText(g.prompts[id], g.intro));
  }

  // 寫介紹 → 標號碼（大家都寫好自動、或主持人按「下一步」）
  toTags(room) {
    room.phase = 'tags';
    this.checkpoint(room);
  }

  async handleSkipWrite(room) {
    if (room.phase !== 'write') return;
    this.toTags(room);
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  async handleSetIntro(room, who, msg) {
    const g = room.game;
    if (room.phase !== 'write' || !g || !g.prompts[who.clientId]) return;
    // 寫完按「送出」才算寫好（done）；按「修改」解鎖（老闆 11/30：不然不知道送出了沒）
    const p = g.prompts[who.clientId];
    if (p.key === 'keywords') {
      // 三個關鍵字：三格各最多 12 字，存成「字｜字｜字」，三格都有才算寫好（老闆 11/30）
      const words = String(msg.text || '').split('｜').slice(0, 3).map((w) => cleanText(w.replace(/｜/g, ''), 12));
      while (words.length < 3) words.push('');
      p.text = words.some(Boolean) ? words.join('｜') : '';
      p.done = !!msg.done && words.every(Boolean);
    } else {
      p.text = cleanText(msg.text, INTRO_MAX);
      p.done = !!msg.done && !!p.text;
    }
    room.drafts = room.drafts || {};
    room.drafts[who.clientId] = { key: p.key, text: p.text, done: p.done };
    // 在線的人都送出了：自動進標號碼（離線的人不等）
    const online = this.onlineIds();
    const left = this.writers(room).filter((id) => online.has(id) && !g.prompts[id].done);
    if (p.done && !left.length) this.toTags(room);
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  // 主持人：大家號碼都貼好了，開拍
  async handleBeginAuction(room) {
    if (room.phase !== 'tags') return;
    this.startRound(room);
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  // 主持人：禮物介紹完了，開始出價（倒數從這裡開始）
  async handleOpenLot(room) {
    if (room.phase === 'gifts') this.beginFromList(room);
    else if (room.phase !== 'lot' || room.lot.open) return;
    else this.openLot(room);
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  openLot(room) {
    room.lot.open = true;
    room.lot.endsAt = Date.now() + FIRST_MS;
    room.atStep = false;
  }

  /*
   * 天使與惡魔的換輪（老闆 12/02）：
   *   round 開場畫面（「第一輪：天使禮物」）→ 主持人下一步 → 這一輪的投票（介紹方式、題目每一輪各投一次）
   *   一輪拍完 → break 中場（大家剩多少錢，公開）→ 下一步 → 下一輪的 round 開場
   * 進下一輪時號碼重新發（同一個號碼兩件都是同一個人帶的話，天使輪公布主人就等於洩漏惡魔輪的主人）
   */
  async handleRoundNext(room) {
    if (room.phase === 'break') this.nextRound(room);
    else if (room.phase === 'round') this.openRound(room);
    else return;
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  nextRound(room) {
    const g = room.game;
    g.roundIdx += 1;
    g.won = {};
    g.queue = [];
    g.requeue = [];
    g.retry = false;
    const owner = {};
    shuffle(g.bidders).forEach((id, i) => (owner[i + 1] = id));
    g.owner = owner;
    room.phase = 'round';
    room.lot = null;
    room.result = null;
    room.duel = null;
    room.ladder = null;
    this.checkpoint(room);
  }

  openRound(room) {
    const g = room.game;
    g.intro = null;
    g.promptKey = null;
    g.prompts = {};
    room.drafts = {}; // 上一輪寫的介紹不要帶過來（同一題會被自動填回去）
    // 大家都沒錢了（天使輪全押）：不用投票、不用介紹，直接爬梯子分完
    if (this.allBroke(room, g.total)) {
      g.queue = Array.from({ length: g.total }, (_, i) => i + 1);
      return this.startLadder(room, 'broke');
    }
    this.startVote(room, 'mode', INTRO_MODES, true);
  }

  // 還沒拿到禮物的人（兩個以上）全部沒錢、還有禮物要分 → 爬梯子（老闆 12/02）
  allBroke(room, giftsLeft) {
    const g = room.game;
    const pool = this.eligible(room);
    return pool.length >= 2 && giftsLeft >= 2 && pool.every((id) => (g.money[id] || 0) <= 0);
  }

  // reason：'broke' 還沒拿到的人都沒錢了；'pass' 重拍還是沒人出價（老闆 12/02：不要 0 元隨機送，拍完統一統計再爬梯子）
  // 先停在 tally（統計剩下的人、手上還有多少錢）→ 主持人按 → ready（看得到梯子）→ run → done
  startLadder(room, reason) {
    const g = room.game;
    const gifts = [...g.queue, ...g.requeue];
    g.queue = [];
    g.requeue = [];
    const plan = ladderPlan(this.eligible(room), gifts, g.owner);
    g.lotNo += 1;
    room.phase = 'ladder';
    room.lot = null;
    room.result = null;
    room.duel = null;
    room.ladder = { ...plan, reason: reason || 'broke', stage: 'tally', startedAt: 0, at: 0 };
    this.checkpoint(room);
  }

  async handleLadderGo(room) {
    if (room.phase !== 'ladder') return;
    const l = room.ladder;
    if (l.stage === 'tally') {
      l.stage = 'ready';
      this.checkpoint(room);
      await this.saveRoom({ touch: true });
      return this.broadcast(room);
    }
    if (l.stage !== 'ready') return;
    l.stage = 'run';
    l.startedAt = Date.now();
    l.at = l.startedAt + Math.min(LADDER_MAX_MS, LADDER_BASE_MS + l.rows.length * LADDER_ROW_MS);
    room.atStep = false;
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  // 梯子走完：照分配記成交（0 元），停在這一步等主持人按下一步
  finishLadder(room) {
    const g = room.game;
    const l = room.ladder;
    for (const id of l.people) {
      const gift = l.map[id];
      g.won[id] = gift;
      g.results.push({ round: g.rounds[g.roundIdx], gift, winner: id, price: 0, how: 'ladder', owner: g.owner[gift] || null, line: secretLine(g, gift) });
    }
    l.stage = 'done';
    l.at = 0; // 爬完停在這裡，主持人按下一步才看結果（老闆 12/02：不要 15 秒自動跳）
    this.checkpoint(room);
  }

  startRound(room) {
    const g = room.game;
    g.queue = shuffle(Array.from({ length: g.total }, (_, i) => i + 1));
    g.requeue = [];
    g.retry = false;
    g.won = {};
    // 匿名爆料有寫的那一句：先放禮物一覽，60 秒或主持人按開始才拍第一件
    if (g.intro === 'secret' && g.queue.some((n) => secretLine(g, n))) {
      room.phase = 'gifts';
      g.listEndsAt = Date.now() + GIFT_LIST_MS;
      room.lot = null;
      room.result = null;
      room.duel = null;
      this.checkpoint(room);
      return;
    }
    this.startLot(room, g.queue.shift());
  }

  beginFromList(room) {
    if (room.phase !== 'gifts') return;
    room.game.listEndsAt = 0;
    this.startLot(room, room.game.queue.shift());
  }

  startLot(room, gift) {
    room.game.lotNo += 1;
    room.phase = 'lot';
    room.result = null;
    room.duel = null;
    room.lot = { gift, price: 0, leader: null, tie: [], bids: 0, open: false, endsAt: 0, introEndsAt: Date.now() + introMs(room.game.intro, room.game.promptKey), retry: room.game.retry };
    this.checkpoint(room);
  }

  eligible(room) {
    const g = room.game;
    return g.bidders.filter((id) => !(id in g.won) && room.players[id]);
  }

  // 這件禮物能出價／能分到的人：還沒拿到、不是禮物主人
  eligibleFor(room, gift) {
    return this.eligible(room).filter((id) => room.game.owner[gift] !== id);
  }

  /* ---------- 出價（匿名） ---------- */

  async handleBid(ws, room, who, msg) {
    if (room.phase !== 'lot') return;
    const g = room.game;
    const id = who.clientId;
    if (!g.bidders.includes(id)) return this.sendError(ws, 'not_bidder');
    if (id in g.won) return this.sendError(ws, 'already_won');
    if (!room.lot.open) return this.sendError(ws, 'not_open');
    if (g.owner[room.lot.gift] === id) return this.sendError(ws, 'own_gift');
    const res = applyBid(room.lot, g.money[id], id, msg.kind, Number(msg.step));
    if (!res.ok) return this.sendError(ws, res.error);
    room.lot.endsAt = Date.now() + BID_MS;
    room.atStep = false;
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  // 主持人：不等倒數，現在就結算（成交或流標）
  async handleEndLot(room) {
    if (room.phase !== 'lot' || !room.lot.open) return;
    this.resolve(room);
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  resolve(room) {
    const lot = room.lot;
    const r = resolveLot(lot);
    if (r.type === 'sold') return this.sell(room, r.winner, r.price, 'bid');
    if (r.type === 'tie') return this.startDuel(room, r.players);
    // 流標：先放回去最後重拍；重拍還是沒人要，也先放著，全部拍完再一起爬梯子（advance）
    room.game.requeue.push(lot.gift);
    room.phase = 'result';
    room.result = { gift: lot.gift, winner: null, price: 0, how: 'pass' };
    this.checkpoint(room);
  }

  sell(room, winner, price, how) {
    const g = room.game;
    g.money[winner] -= price;
    g.won[winner] = room.lot.gift;
    const owner = g.owner[room.lot.gift] || null; // 成交才公布是誰帶的禮物（老闆 11/28）
    g.results.push({ round: g.rounds[g.roundIdx], gift: room.lot.gift, winner, price, how, owner, line: secretLine(g, room.lot.gift) });
    room.phase = 'result';
    room.duel = null;
    room.result = { gift: room.lot.gift, winner, price, how, owner };
    this.checkpoint(room);
  }

  /*
   * 只剩一個人、剩下的又是他自己帶的（老闆 11/30：給他一個特權）：
   * 他轉輪盤，從這一輪已經拿到禮物的人裡抽一個交換。抽到的人改拿剩下這件（價錢照舊），他拿走那個人的禮物（免費）
   */
  startSwap(room, id, gift) {
    const g = room.game;
    const round = g.rounds[g.roundIdx];
    const pool = g.results.filter((r) => r.round === round && r.winner !== id).map((r) => r.winner);
    if (!pool.length) {
      room.lot = { gift, price: 0, leader: null, tie: [], bids: 0, open: false, endsAt: 0, retry: true };
      return this.sell(room, id, 0, 'auto');
    }
    room.phase = 'swap';
    room.lot = null;
    room.result = null;
    room.swap = { id, gift, pool, target: null, at: 0 };
    this.checkpoint(room);
  }

  async handleSwapSpin(room, who) {
    if (room.phase !== 'swap' || room.swap.target) return;
    if (who.clientId !== room.swap.id && who.clientId !== room.hostId) return;
    const pool = room.swap.pool;
    room.swap.target = pool[Math.floor(Math.random() * pool.length)];
    room.swap.at = Date.now() + SWAP_SPIN_MS;
    room.atStep = false;
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  swapLast(room, id, gift, other) {
    const g = room.game;
    const round = g.rounds[g.roundIdx];
    const r = g.results.find((x) => x.round === round && x.winner === other);
    const theirs = r.gift;
    r.gift = gift;
    r.owner = g.owner[gift] || null;
    r.line = secretLine(g, gift);
    g.won[other] = gift;
    room.lot = { gift: theirs, price: 0, leader: null, tie: [], bids: 0, open: false, endsAt: 0, retry: true };
    this.sell(room, id, 0, 'swap');
    room.result.swapWith = other;
    room.result.swapGift = gift;
    room.swap = null;
    this.checkpoint(room, true); // sell() 已經存過一份，這份補上對調的資訊、取代它
  }

  async handleNextLot(room) {
    if (room.phase !== 'result' && !(room.phase === 'ladder' && room.ladder.stage === 'done')) return;
    this.advance(room);
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  // 下一件：這一輪還有就拍；沒了看有沒有流標的要重拍；再沒了就下一輪或結束
  advance(room) {
    const g = room.game;
    // 還沒拿到的人都沒錢了：不用一件一件等流標，剩下的一次爬梯子分完（老闆 12/02）
    if (this.allBroke(room, g.queue.length + g.requeue.length)) return this.startLadder(room, 'broke');
    // 只剩禮物主人自己能拍的那件（其他人都拿到了），不用開拍，直接放到最後處理
    while (g.queue.length && !this.eligibleFor(room, g.queue[0]).length) g.requeue.push(g.queue.shift());
    if (g.queue.length) return this.startLot(room, g.queue.shift());
    if (g.requeue.length) {
      const pool = this.eligible(room);
      // 只剩一個人沒拿到：直接給他（不用再拍）
      if (pool.length === 1) {
        const gift = g.requeue.shift();
        g.lotNo += 1;
        if (g.owner[gift] === pool[0]) return this.startSwap(room, pool[0], gift);
        room.lot = { gift, price: 0, leader: null, tie: [], bids: 0, open: false, endsAt: 0, retry: true };
        return this.sell(room, pool[0], 0, 'auto');
      }
      // 已經重拍過了還剩：拍賣結束，剩下的人一起爬梯子
      if (pool.length > 1 && g.retry) return this.startLadder(room, 'pass');
      if (pool.length > 1) {
        g.queue = shuffle(g.requeue);
        g.requeue = [];
        g.retry = true;
        return this.startLot(room, g.queue.shift());
      }
    }
    // 還有下一輪（天使 → 惡魔）：先停在中場，公開大家剩多少錢（老闆 12/02）
    if (g.roundIdx < g.rounds.length - 1) {
      room.phase = 'break';
      room.lot = null;
      room.result = null;
      room.duel = null;
      room.ladder = null;
      return this.checkpoint(room);
    }
    room.phase = 'done';
    room.ladder = null;
    room.lot = null;
    room.result = null;
    room.duel = null;
    this.checkpoint(room);
  }

  /* ---------- 主持人「上一步」（老闆 11/30：主持人要能控場） ----------
   * 每走到一個停得住的步驟（投票開始、發號碼、每件禮物的介紹、每件的結果、全部結束）就存一份快照。
   * 按上一步：這件禮物已經開始出價（或在對決）→ 回到這件的介紹；投票中不管投了沒都直接回前一步；
   * 還停在步驟開頭 → 回到前一個步驟。第一個步驟再往回就是回大廳。
   * 回到投票：票清掉、重新倒數。退回去時大家已經寫的介紹留著。 */
  checkpoint(room, replace = false) {
    room.steps = room.steps || [];
    room.stepSeq = (room.stepSeq || 0) + 1;
    const id = room.stepSeq;
    if (replace && room.steps.length) this.dropStep(room.steps.pop().id);
    room.steps.push({ id, phase: room.phase, kind: room.vote?.kind || null, lotNo: room.game?.lotNo || 0 });
    while (room.steps.length > MAX_STEPS) this.dropStep(room.steps.shift().id);
    this.snaps = this.snaps || {};
    this.snaps['step:' + id] = structuredClone({ phase: room.phase, vote: room.vote || null, game: room.game, lot: room.lot, result: room.result, duel: room.duel, swap: room.swap || null, ladder: room.ladder || null });
    room.atStep = true;
  }

  dropStep(id) {
    if (this.snaps) delete this.snaps['step:' + id];
    (this.dropSnaps = this.dropSnaps || []).push('step:' + id);
  }

  applyDrafts(room) {
    const g = room.game;
    for (const [id, d] of Object.entries(room.drafts || {})) if (g.prompts[id] && g.prompts[id].key === d.key) Object.assign(g.prompts[id], { text: d.text, done: !!d.done });
  }

  clearSteps(room) {
    room.drafts = {};
    for (const st of room.steps || []) this.dropStep(st.id);
    room.steps = [];
    room.atStep = false;
  }

  async handleBack(room) {
    const target = backTarget(room);
    if (!target) return;
    if (target.phase === 'lobby') {
      this.clearSteps(room);
      room.phase = 'lobby';
      room.started = false;
      room.game = null;
      room.vote = null;
      room.swap = null;
      room.ladder = null;
      room.lot = null;
      room.result = null;
      room.duel = null;
    } else {
      const snap = await this.ctx.storage.get('step:' + target.id);
      if (!snap) return;
      if (room.atStep) this.dropStep(room.steps.pop().id);
      Object.assign(room, structuredClone(snap));
      // 已經寫好的介紹不要因為退回去就不見（草稿另外存在 room.drafts，不跟快照走）
      if (room.game && room.game.promptKey) this.applyDrafts(room);
      if (room.phase === 'lot' && room.lot && !room.lot.open) room.lot.introEndsAt = Date.now() + introMs(room.game.intro, room.game.promptKey);
      if (room.phase === 'swap' && room.swap) { room.swap.target = null; room.swap.at = 0; }
      if (room.phase === 'gifts') room.game.listEndsAt = Date.now() + GIFT_LIST_MS;
      if (!('ladder' in snap)) room.ladder = null;
      if (room.phase === 'vote') {
        room.vote.votes = {};
        room.vote.result = null;
        room.vote.revealAt = 0;
        room.vote.endsAt = Date.now() + (room.vote.stage === 'preview' ? PREVIEW_MS : VOTE_MS);
      }
      room.atStep = true;
    }
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  /* ---------- 同價對決（人數不限，大家用自己的手機） ---------- */

  startDuel(room, players) {
    room.phase = 'duel';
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
    await this.saveRoom({ touch: true });
    this.broadcast(room);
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
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  settleCards(room) {
    const d = room.duel;
    const data = d.data;
    let best = null;
    for (const id of d.players) if (best === null || data.values[data.picks[id]] > data.values[data.picks[best]]) best = id;
    this.finishDuel(room, best);
  }

  // 拉炮輪盤：輪流拉，砰的人出局；還剩兩個人以上就換新的彈夾繼續，剩一個人就是他
  async handleDuelPull(room, who) {
    if (room.phase !== 'duel' || room.duel.stage !== 'play' || room.duel.type !== 'popper') return;
    const data = room.duel.data;
    const turnId = data.alive[data.turn % data.alive.length];
    if (who.clientId !== turnId) return; // 只有輪到的人能拉（老闆 11/30：主持人不要幫忙拉；有人沒反應就用「直接結算」）
    this.pullPopper(room);
    await this.saveRoom({ touch: true });
    this.broadcast(room);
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
  async handleDuelForce(room) {
    if (room.phase === 'duel' && room.duel.stage === 'done') {
      this.sell(room, room.duel.winner, room.lot.price, 'duel');
      await this.saveRoom({ touch: true });
      return this.broadcast(room);
    }
    if (room.phase !== 'duel' || room.duel.stage !== 'play') return;
    const d = room.duel;
    if (d.type === 'seconds') this.settleSeconds(room);
    if (d.type === 'card') {
      const taken = new Set(Object.values(d.data.picks));
      for (const id of d.players) {
        if (id in d.data.picks) continue;
        const free = d.data.values.map((_, i) => i).filter((i) => !taken.has(i));
        d.data.picks[id] = free[Math.floor(Math.random() * free.length)];
        taken.add(d.data.picks[id]);
      }
      this.settleCards(room);
    }
    if (d.type === 'popper') this.pullPopper(room);
    await this.saveRoom({ touch: true });
    this.broadcast(room);
  }

  /* ---------- 計時：倒數到、揭曉結束、對決開場／結束 ---------- */

  async alarm() {
    const room = await this.loadRoom();
    if (!room) return;
    const now = Date.now();
    if (now >= (room.lastActive || 0) + IDLE_MS) return this.expire();
    let changed = false;
    for (let guard = 0; guard < 5; guard += 1) {
      if (room.phase === 'vote' && !room.vote.result && room.vote.stage === 'preview' && now >= room.vote.endsAt) this.beginVoting(room);
      else if (room.phase === 'vote' && !room.vote.result && now >= room.vote.endsAt) this.finishVote(room);
      else if (room.phase === 'gifts' && room.game.listEndsAt && now >= room.game.listEndsAt) this.beginFromList(room);
      else if (room.phase === 'lot' && !room.lot.open && room.lot.introEndsAt && now >= room.lot.introEndsAt) this.openLot(room);
      else if (room.phase === 'lot' && room.lot.open && now >= room.lot.endsAt) this.resolve(room);
      else if (room.phase === 'swap' && room.swap.target && now >= room.swap.at) this.swapLast(room, room.swap.id, room.swap.gift, room.swap.target);
      else if (room.phase === 'duel' && room.duel.stage === 'intro' && now >= room.duel.at) this.beginDuel(room);
      else if (room.phase === 'ladder' && room.ladder.stage === 'run' && now >= room.ladder.at) this.finishLadder(room);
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
    room.phase = 'lobby';
    room.started = false;
    this.clearSteps(room);
    room.game = null;
    room.vote = null;
    room.swap = null;
    room.ladder = null;
    room.lot = null;
    room.result = null;
    room.duel = null;
    await this.saveRoom({ touch: true });
    this.broadcast(room);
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

function eligibleCount(room, gift) {
  const g = room.game;
  return g.bidders.filter((id) => !(id in g.won) && room.players[id] && g.owner[gift] !== id).length;
}

function sortedIds(room) {
  return Object.entries(room.players)
    .sort((a, b) => a[1].joinedAt - b[1].joinedAt)
    .map(([id]) => id);
}

/*
 * 給所有人（含主畫面）的狀態。**不放誰是最高價**：lot 只有價格、出價次數、幾個人同價、倒數到什麼時候。
 * 揭曉（result）、對決、結果才看得到名字。serverNow 給客戶端校正時鐘（倒數用）
 */
function publicState(room, online, screens) {
  const g = room.game;
  const state = {
    code: room.code,
    hostId: room.hostId,
    hostScreen: !!room.hostScreen,
    phase: room.phase,
    started: room.started,
    settings: room.settings,
    maxPlayers: room.maxPlayers,
    minBidders: MIN_BIDDERS,
    steps: STEPS,
    serverNow: Date.now(),
    screens,
    players: sortedIds(room).map((id) => {
      const p = room.players[id];
      return {
        id,
        nickname: p.nickname,
        avatar: p.avatar,
        online: online.has(id),
        bidder: g ? g.bidders.includes(id) : id !== room.hostId || room.settings.hostPlays,
        won: g && id in g.won ? g.won[id] : null,
      };
    }),
    round: null,
    lot: null,
    result: null,
    duel: null,
    results: null,
  };
  if (!g) return state;
  const back = backTarget(room);
  // 上一步會回到哪裡：畫面顯示「回到 ○○」；undo＝會取消剛剛那件的成交（主持人按之前要先確認）
  state.back = back ? { phase: back.phase, kind: back.kind || null, lotNo: back.lotNo || 0, undo: room.phase === 'result' && !!room.atStep } : null;
  state.intro = g.intro;
  state.promptKey = g.promptKey || null;
  if (room.phase === 'vote') {
    const v = room.vote;
    const counts = { skip: 0 };
    for (const o of v.options) counts[o] = 0;
    for (const c of Object.values(v.votes)) if (c in counts) counts[c] += 1;
    // 票數投完才一起公布（老闆 11/28）：投票中只給「幾個人投了」
    state.vote = { kind: v.kind, options: v.options, stage: v.stage || 'voting', endsAt: v.endsAt, counts: v.result ? counts : null, voted: Object.keys(v.votes).length, total: Object.keys(room.players).length, result: v.result, revealAt: v.revealAt };
  }
  if (room.phase === 'tags' || room.phase === 'write') {
    const writers = g.bidders.filter((id) => needsText(g.prompts[id], g.intro));
    // 主畫面左欄要標誰寫好了、誰還沒（只給名單，不給內容）
    const done = writers.filter((id) => g.prompts[id].done);
    state.tags = { ready: done.length, need: writers.length, writers, done };
  }
  state.round = { key: g.rounds[g.roundIdx], index: g.roundIdx, count: g.rounds.length, total: g.total, left: g.queue.length + g.requeue.length, lotNo: g.lotNo, retry: g.retry };
  if (room.phase === 'gifts') {
    // 禮物一覽：號碼＋匿名爆料那一句（不帶主人是誰）
    state.giftList = { endsAt: g.listEndsAt || 0, ms: GIFT_LIST_MS, promptKey: g.promptKey, items: [...g.queue].sort((a, b) => a - b).map((gift) => ({ gift, text: secretLine(g, gift) })) };
  }
  if (room.phase === 'lot') {
    const l = room.lot;
    state.lot = { gift: l.gift, price: l.price, bids: l.bids, tieCount: l.tie.length, open: !!l.open, endsAt: l.endsAt, retry: l.retry, eligible: eligibleCount(room, l.gift), introEndsAt: l.introEndsAt || 0, introMs: introMs(g.intro, g.promptKey) };
    // 這件禮物的介紹題目（匿名爆料連主人寫的那一句；不帶主人是誰）
    const pr = g.prompts[g.owner[l.gift]];
    if (pr) state.lot.intro = { key: pr.key, text: g.intro === 'secret' ? pr.text : '' };
    // 現身說法：直接點名主人上台（匿名爆料絕對不給）
    if (g.intro === 'stage') state.lot.owner = g.owner[l.gift] || null;
  }
  if (room.phase === 'result') state.result = { ...room.result, gift: room.result.gift };
  if (room.phase === 'swap') state.swap = { ...room.swap };
  if (room.phase === 'ladder') {
    const l = room.ladder;
    // 走完才公布誰拿到哪件（動畫跑的時候客戶端自己照梯子走）
    state.ladder = { people: l.people, bottoms: l.bottoms, rows: l.rows, stage: l.stage, reason: l.reason, startedAt: l.startedAt, at: l.at, map: l.stage === 'ready' || l.stage === 'tally' ? null : l.map };
  }
  if (room.phase === 'duel') {
    const d = room.duel;
    state.lot = { gift: room.lot.gift, price: room.lot.price };
    state.duel = { type: d.type, players: d.players, stage: d.stage, at: d.at, winner: d.winner, data: publicDuel(d) };
  }
  if (room.phase === 'done' || room.phase === 'result' || room.phase === 'break' || room.phase === 'ladder') {
    state.results = g.results;
    state.money = g.money;
  }
  return state;
}

// 匿名爆料、要寫的題目才需要寫（主持人動作題不用；現身說法上台講，不用寫）
function needsText(prompt, mode) {
  if (!prompt || mode !== 'secret') return false;
  const p = PROMPTS.find((x) => x.key === prompt.key);
  return !!p && p.kind === 'write';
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

// 只給那支手機的：自己剩多少錢、是不是最高、是不是同價、這一輪拿到了沒
function privateState(room, id) {
  const g = room.game;
  if (!g) return { bidder: id !== room.hostId || room.settings.hostPlays };
  const lot = room.lot;
  return {
    bidder: g.bidders.includes(id),
    money: g.money[id] ?? 0,
    won: id in g.won ? g.won[id] : null,
    myGift: Number(Object.keys(g.owner).find((n) => g.owner[n] === id)) || null, // 自己帶的是幾號（只有自己看得到）
    myPrompt: g.prompts[id] || null,
    myVote: room.phase === 'vote' && room.vote ? room.vote.votes[id] || null : null,
    leading: room.phase === 'lot' && lot && lot.leader === id && lot.tie.length < 2,
    tied: room.phase === 'lot' && lot && lot.tie.length >= 2 && lot.tie.includes(id),
  };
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
