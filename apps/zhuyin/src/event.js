/*
 * 一場注音猜禮物活動（Durable Object，一個活動一個）。跟其他房間型遊戲不同：不是當場開當場玩，
 * 從主辦開活動、大家各自填題、抽題，到聚會當天揭曉，可能隔好幾天，所以全部走 HTTP、資料存在 storage，
 * 不用 WebSocket。建立後 30 天（KEEP_DAYS）alarm 把整個活動刪掉；Email 與匿名題目另外存進 Bank，不跟著刪（老闆 12/03）。
 *
 * 三種身分，用網址上的密語分：
 *   主辦  ?h=hostKey  看名單、抽題、揭曉（不外流，所以有 Email 就寄給主辦）
 *   玩家  ?p=token    看／改自己填的、抽到的注音、最後的結果
 *   路人  只有活動代碼，只能填題
 *
 * phase：collect（收題目）→ drawn（抽好了，大家去買禮物）→ revealing（聚會當天，一題一題揭曉）→ done
 */
import { cleanEntry, cleanEmail, drawCircle, KEEP_DAYS, MAX_PLAYERS, MIN_PLAYERS } from './game.js';
import { sendMail, collectEmail, PRIORITY, hostMail, targetMail, resultMail } from './mail.js';

const DAY = 24 * 60 * 60 * 1000;

export class ZhuyinEvent {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const route = url.pathname;
    try {
      if (route === '/create') return this.create(await request.json());
      const meta = await this.ctx.storage.get('meta');
      if (!meta || meta.expiresAt < Date.now()) return json({ error: 'not_found' }, 404);
      const players = (await this.ctx.storage.get('players')) || {};
      const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};

      if (route === '/info') return json(publicInfo(meta, players));
      // 只有 worker 的客服路徑（SUPPORT_KEY）會轉進來，公開的 EVENT_PATH 沒有 /support
      if (route === '/support') return json({ code: meta.code, lang: meta.lang, hostKey: meta.hostKey, phase: meta.phase, players: Object.keys(players).length, expiresAt: meta.expiresAt });
      if (route === '/join') return this.join(meta, players, body);
      if (route === '/me') return this.me(meta, players, url.searchParams.get('p'), request.method, body);
      if (route === '/host') {
        if (url.searchParams.get('h') !== meta.hostKey) return json({ error: 'forbidden' }, 403);
        return request.method === 'POST' ? this.hostAction(meta, players, body) : json(hostView(meta, players));
      }
      return json({ error: 'not_found' }, 404);
    } catch (error) {
      console.error(error);
      return json({ error: 'server_error' }, 500);
    }
  }

  async create({ code, lang, expected, budget, hints, email, marketing, origin }) {
    if (await this.ctx.storage.get('meta')) return json({ error: 'exists' }, 409);
    const now = Date.now();
    const meta = {
      code,
      lang,
      hostKey: randomKey(20),
      hostEmail: cleanEmail(email),
      // 主辦開活動時設定的人數：主辦頁顯示「幾人填好」、到齊時提醒抽題（不是上限，多的人照樣能加）
      expected: Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.round(Number(expected)) || 0)) || 0,
      // 禮物預算（主辦設定，例如「300 元」「300～500 元」，空字串＝不限），填題頁和專屬頁都會顯示
      budget: String(budget || '').trim().slice(0, 20),
      hints: hints !== false, // 主辦決定出題的人要不要給提示
      createdAt: now,
      expiresAt: now + KEEP_DAYS * DAY,
      phase: 'collect',
      order: [],
      reveal: null,
    };
    await this.ctx.storage.put({ meta, players: {} });
    await this.ctx.storage.setAlarm(meta.expiresAt);
    if (meta.hostEmail) {
      await this.bank('email', { email: meta.hostEmail, role: 'host', lang, marketing: !!marketing });
      this.ctx.waitUntil(sendMail(this.env, meta.hostEmail, hostMail(meta, origin), PRIORITY.host));
    }
    return json({ code, hostKey: meta.hostKey, expiresAt: meta.expiresAt });
  }

  async join(meta, players, body) {
    if (meta.phase !== 'collect') return json({ error: 'closed' }, 409);
    if (Object.keys(players).length >= MAX_PLAYERS) return json({ error: 'full' }, 409);
    const entry = cleanEntry(body, { needHint: meta.hints !== false, lang: meta.lang });
    if (entry.error) return json(entry, 400);
    if (meta.hints === false) entry.hint = '';
    const id = randomKey(8);
    const token = randomKey(20);
    players[id] = { id, token, ...entry, joinedAt: Date.now(), target: null };
    await this.ctx.storage.put('players', players);
    if (entry.email) {
      // 送出時不寄信（老闆 12/07：大家填完就關網頁），抽完題才把要準備的注音寄過去
      await this.bank('email', { email: entry.email, role: 'player', lang: meta.lang, marketing: !!body.marketing });
    }
    return json({ token, me: meView(meta, players, players[id]) });
  }

  async me(meta, players, token, method, body) {
    const player = Object.values(players).find((p) => p.token === token);
    if (!token || !player) return json({ error: 'not_player' }, 404);
    if (method === 'POST') {
      if (body.action === 'email') {
        // 揭曉後才填 Email：寄結果給他（收藏用）
        const email = cleanEmail(body.email);
        if (!email) return json({ error: 'email_invalid' }, 400);
        player.email = email;
        if (meta.phase === 'done') player.resultMailed = true;
        await this.ctx.storage.put('players', players);
        await this.bank('email', { email, role: 'player', lang: meta.lang, marketing: !!body.marketing });
        if (meta.phase === 'done') this.ctx.waitUntil(sendMail(this.env, email, resultMail(meta, players, player, body.origin)));
        return json({ me: meView(meta, players, player) });
      }
      if (meta.phase !== 'collect') return json({ error: 'closed' }, 409);
      if (body.action === 'leave') {
        delete players[player.id];
        await this.ctx.storage.put('players', players);
        return json({ left: true });
      }
      const entry = cleanEntry({ ...body, email: body.email ?? player.email }, { needHint: meta.hints !== false, lang: meta.lang });
      if (entry.error) return json(entry, 400);
      if (meta.hints === false) entry.hint = '';
      Object.assign(player, entry);
      await this.ctx.storage.put('players', players);
    }
    return json({ me: meView(meta, players, player) });
  }

  async hostAction(meta, players, body) {
    const ids = Object.keys(players);
    switch (body.action) {
      case 'remove':
        if (meta.phase !== 'collect') return json({ error: 'closed' }, 409);
        delete players[body.id];
        break;
      case 'draw': {
        if (meta.phase !== 'collect' && meta.phase !== 'drawn') return json({ error: 'closed' }, 409);
        if (ids.length < MIN_PLAYERS) return json({ error: 'not_enough' }, 400);
        const { order, targets } = drawCircle(ids);
        for (const id of ids) players[id].target = targets[id];
        meta.order = order;
        meta.phase = 'drawn';
        meta.drawnAt = Date.now();
        // 有留 Email 的人：把抽到的注音寄給他。重抽（取消再抽）抽到的不一樣才再寄一次
        for (const id of ids) {
          const p = players[id];
          if (!p.email || p.mailedTarget === p.target) continue;
          p.mailedTarget = p.target;
          this.ctx.waitUntil(sendMail(this.env, p.email, targetMail(meta, players, p, body.origin), PRIORITY.player));
        }
        // 題目匿名進題庫（不帶暱稱，老闆 12/03）。重抽不會重複存：只在第一次抽的時候存
        if (!meta.banked) {
          meta.banked = true;
          await this.bank('prompts', { lang: meta.lang, items: ids.map((id) => ({ want: players[id].want, zhuyin: players[id].zhuyin, hint: players[id].hint || '' })) });
        }
        break;
      }
      case 'undraw':
        if (meta.phase !== 'drawn') return json({ error: 'closed' }, 409);
        for (const id of ids) players[id].target = null;
        meta.order = [];
        meta.phase = 'collect';
        break;
      case 'reveal': {
        // 聚會當天：k 是第幾題、stage 是 zhuyin（只看注音、大家猜）或 answer（公布想要什麼、誰出的）
        if (meta.phase !== 'drawn' && meta.phase !== 'revealing' && meta.phase !== 'done') return json({ error: 'not_drawn' }, 409);
        const k = Math.max(0, Math.min(Number(body.k) || 0, meta.order.length - 1));
        meta.phase = 'revealing';
        meta.reveal = { k, stage: body.stage === 'answer' ? 'answer' : 'zhuyin' };
        break;
      }
      case 'finish':
        if (meta.phase !== 'revealing' && meta.phase !== 'done') return json({ error: 'not_drawn' }, 409);
        if (meta.phase !== 'done') {
          meta.phase = 'done';
          meta.doneAt = Date.now();
          // 有留 Email 的人寄結果（收藏用）。每人只寄一次：主辦按「回到揭曉」再看完一次不會重寄（12/07）
          for (const p of Object.values(players)) {
            if (!p.email || p.resultMailed) continue;
            p.resultMailed = true;
            this.ctx.waitUntil(sendMail(this.env, p.email, resultMail(meta, players, p, body.origin)));
          }
        }
        break;
      case 'email': {
        const email = cleanEmail(body.email);
        if (!email) return json({ error: 'email_invalid' }, 400);
        meta.hostEmail = email;
        await this.bank('email', { email, role: 'host', lang: meta.lang, marketing: !!body.marketing });
        this.ctx.waitUntil(sendMail(this.env, email, hostMail(meta, body.origin), PRIORITY.host));
        break;
      }
      default:
        return json({ error: 'bad_action' }, 400);
    }
    await this.ctx.storage.put({ meta, players });
    return json(hostView(meta, players));
  }

  // Email 與匿名題目另外存，活動刪掉也還在。Email 同時寫進試算表（老闆要的名單）
  async bank(kind, payload) {
    if (kind === 'email') this.ctx.waitUntil(collectEmail(this.env, payload));
    try {
      const stub = this.env.BANK.get(this.env.BANK.idFromName('bank'));
      await stub.fetch(`https://bank/${kind}`, { method: 'POST', body: JSON.stringify(payload) });
    } catch (error) {
      console.error('bank', error);
    }
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}

function publicInfo(meta, players) {
  return { code: meta.code, lang: meta.lang, phase: meta.phase, count: Object.keys(players).length, budget: meta.budget || '', hints: meta.hints !== false, expiresAt: meta.expiresAt };
}

function person(p) {
  return p ? { name: p.name, avatar: p.avatar } : null;
}

// 揭曉的清單：照圈的順序，第 k 題是 order[k+1] 出的、order[k] 送的
export function revealList(meta, players) {
  const n = meta.order.length;
  return meta.order.map((buyerId, k) => {
    const owner = players[meta.order[(k + 1) % n]];
    return { zhuyin: owner?.zhuyin || '', reading: owner?.reading || '', hint: owner?.hint || '', want: owner?.want || '', owner: person(owner), buyer: person(players[buyerId]) };
  });
}

function hostView(meta, players) {
  const list = Object.values(players)
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .map((p) => ({ id: p.id, name: p.name, avatar: p.avatar }));
  const view = { ...publicInfo(meta, players), players: list, hostEmail: meta.hostEmail ? maskEmail(meta.hostEmail) : '', expected: meta.expected || 0, reveal: meta.reveal };
  // 主辦在抽題之後才看得到整份揭曉清單（聚會當天投影用）；收題時看不到大家寫了什麼，主辦自己也能玩
  if (meta.phase === 'revealing' || meta.phase === 'done') view.items = revealList(meta, players);
  else if (meta.phase === 'drawn') view.total = meta.order.length;
  return view;
}

function meView(meta, players, p) {
  const view = {
    ...publicInfo(meta, players),
    entry: { name: p.name, avatar: p.avatar, want: p.want, zhuyin: p.zhuyin, hint: p.hint || '', email: p.email ? maskEmail(p.email) : '' },
  };
  if (p.target && players[p.target]) view.target = { zhuyin: players[p.target].zhuyin, hint: players[p.target].hint || '' };
  if (meta.phase === 'done') view.items = revealList(meta, players);
  return view;
}

function maskEmail(email) {
  const [user, domain] = email.split('@');
  return `${user.slice(0, 2)}***@${domain}`;
}

function randomKey(length) {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
