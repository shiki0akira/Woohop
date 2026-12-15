/*
 * 交換禮物拍賣會的規則（不碰 Durable Object，方便測試）。房間的流程在 room.js。
 *
 * 老闆 11/26～11/27 定的規則：
 *   - 每人一樣多的錢，用自己的手機出價（匿名：大家只看得到現在出到多少，看不到是誰）
 *   - 每次有人出價重新倒數 10 秒，時間到就成交；一開始 15 秒沒人出價就流標
 *   - **已經拍到禮物的人這一輪不能再出價**（每人一件；天使惡魔模式就是每一輪各一件）
 *   - 全押的錢剛好等於現在最高價＝同價，人數不限，同價的人對決
 *   - 流標的禮物最後再拿出來拍，只給還沒拿到的人；重拍還是沒人要，就隨機給一個還沒拿到的人
 */

export const BUDGETS = [500, 1000, 2000];
export const STEPS = [50, 100];
export const MAX_PLAYERS = { min: 3, max: 40, def: 20 };

export function cleanBudget(value) {
  const n = Number(value);
  return BUDGETS.includes(n) ? n : 1000;
}

export function cleanMaxPlayers(value) {
  const n = Number(value) | 0;
  if (!n) return MAX_PLAYERS.def;
  return Math.min(MAX_PLAYERS.max, Math.max(MAX_PLAYERS.min, n));
}

export const ANGEL_DEVIL_OPEN = true; // 2026-12-02 正式開放
export function cleanMode(value, open = ANGEL_DEVIL_OPEN) {
  // 天使與惡魔還在調整（老闆 11/30：先做成即將推出），正式站一律用一般；
  // 測試站（npm run dev:test 帶 --var ANGEL_DEVIL:1）由 room.js 傳 open=true 先開。正式開放時把 ANGEL_DEVIL_OPEN 改 true
  return value === 'angelDevil' && open ? 'angelDevil' : 'normal';
}

export function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

// 一局有哪幾輪：一般一輪；天使惡魔先拍天使、剩下的錢拍惡魔（老闆 11/27）
export function roundsFor(mode) {
  return mode === 'angelDevil' ? ['angel', 'devil'] : ['normal'];
}

export function shuffle(list, random = Math.random) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/*
 * 出價：回傳 { ok, kind: 'lead' | 'tie', error }，成功會直接改 lot（price、leader、tie）。
 *   kind 'step' 加 step 元（還沒人出價時就是 step 元）；kind 'allin' 出自己全部的錢
 *   - 新價格比現在高 → 他變最高（tie 只剩他）
 *   - 全押剛好等於現在最高價（錢就只有這麼多）→ 加入同價（人數不限）
 *   - 最高的人自己不能再加；錢不夠、比現在低都不行
 */
export function applyBid(lot, money, id, kind, step) {
  if (lot.leader === id) return { ok: false, error: 'already_leading' };
  if (lot.tie.includes(id)) return { ok: false, error: 'already_tied' };
  let price;
  if (kind === 'allin') price = money;
  else if (kind === 'step' && STEPS.includes(step)) price = lot.price + step;
  else return { ok: false, error: 'bad_bid' };
  if (price <= 0 || price > money) return { ok: false, error: 'not_enough' };
  if (price > lot.price) {
    lot.price = price;
    lot.leader = id;
    lot.tie = [id];
    lot.bids += 1;
    return { ok: true, kind: 'lead' };
  }
  if (price === lot.price && lot.leader !== null && kind === 'allin') {
    lot.tie.push(id);
    lot.bids += 1;
    return { ok: true, kind: 'tie' };
  }
  return { ok: false, error: 'too_low' };
}

// 時間到：沒人出價 → pass；兩個人以上同價 → tie；否則 sold
export function resolveLot(lot) {
  if (lot.leader === null) return { type: 'pass' };
  if (lot.tie.length >= 2) return { type: 'tie', players: lot.tie.slice() };
  return { type: 'sold', winner: lot.leader, price: lot.price };
}

// 秒數對決：最接近目標的人（一樣近就是好幾個人，由呼叫的人隨機挑）
export function closestTo(times, target) {
  let best = Infinity;
  let winners = [];
  for (const [id, t] of Object.entries(times)) {
    const d = Math.round(Math.abs(t - target) * 100);
    if (d < best) {
      best = d;
      winners = [id];
    } else if (d === best) winners.push(id);
  }
  return winners;
}

// 抽牌比大小：最大的那幾個人（一樣大要再抽）
export function highestDraw(draws) {
  let best = -1;
  let winners = [];
  for (const [id, v] of Object.entries(draws)) {
    if (v > best) {
      best = v;
      winners = [id];
    } else if (v === best) winners.push(id);
  }
  return winners;
}

// 拉炮：6 格 1 發
export function newCylinder(random = Math.random) {
  const chambers = [true, false, false, false, false, false];
  return shuffle(chambers, random);
}

/*
 * 介紹方式（老闆 11/28）：開始後大家投票
 *   stage  現身說法：禮物主人上台介紹（照手機上的題目講）
 *   secret 匿名爆料：主人不公開，在手機上照題目寫一句，介紹時主畫面顯示
 * 介紹題目：write＝主人寫一句；host＝主持人動作（不用寫）；stageOnly＝只有現身說法能抽
 */
export const INTRO_MODES = ['stage', 'secret'];
// 順序就是畫面上列的順序：演拆開的反應（12/02 老闆移到第一）、成語、三個關鍵字、適合送誰、主持人搖一搖、撕開包裝。形容詞 12/02 拿掉（維持 6 題）
export const PROMPTS = [
  { key: 'act', kind: 'write', stageOnly: true },
  { key: 'idiom', kind: 'write' },
  { key: 'keywords', kind: 'write' },
  { key: 'suitFor', kind: 'write' },
  { key: 'shake', kind: 'host' },
  { key: 'peek', kind: 'host' },
];
export const INTRO_MAX = 24; // 匿名爆料寫的那一句最多幾個字

/*
 * 每件禮物的介紹秒數，照介紹方式和題目分（老闆 12/10：原本一律 120 秒太長）
 *   主持人動作題（搖一搖、撕開包裝）：主持人動手就好 → 40 秒
 *   現身說法：主人上台講 → 60 秒（12/15 從 90 縮短）
 *   匿名爆料：大螢幕秀一句、大家猜是誰帶的 → 15 秒（開拍前已看過禮物一覽，12/15 從 30 縮短）
 */
export function introMs(mode, promptKey) {
  const p = PROMPTS.find((x) => x.key === promptKey);
  if (p && p.kind === 'host') return 40000;
  // 現身說法 60 秒；匿名爆料開拍前已經看過禮物一覽，再看一眼 15 秒就好（老闆 12/15）
  return mode === 'stage' ? 60000 : 15000;
}

// 匿名爆料主人寫的那一句（結果頁要列出來；現身說法、主持人動作題都是空字串）
export function secretLine(game, gift) {
  if (!game || game.intro !== 'secret') return '';
  const pr = game.prompts && game.prompts[game.owner[gift]];
  const p = pr && PROMPTS.find((x) => x.key === pr.key);
  return p && p.kind === 'write' && pr.text ? pr.text : '';
}

export function promptsFor(mode) {
  return PROMPTS.filter((p) => mode === 'stage' || !p.stageOnly);
}

// 投票結果：多的贏；同票（含全部棄票）隨機
export function tallyVotes(votes, random = Math.random) {
  const counts = { stage: 0, secret: 0, skip: 0 };
  for (const v of Object.values(votes)) if (v in counts) counts[v] += 1;
  if (counts.stage !== counts.secret) return { mode: counts.stage > counts.secret ? 'stage' : 'secret', counts, random: false };
  return { mode: INTRO_MODES[Math.floor(random() * 2)], counts, random: true };
}

// 一般化的投票：options 裡票最多的贏；同票（含全部棄票）從最高票的那幾個（或全部選項）隨機
export function tallyChoice(votes, options, random = Math.random) {
  const counts = { skip: 0 };
  for (const o of options) counts[o] = 0;
  for (const v of Object.values(votes)) if (v in counts) counts[v] += 1;
  const top = Math.max(...options.map((o) => counts[o]));
  const best = options.filter((o) => counts[o] === top);
  if (best.length === 1) return { choice: best[0], counts, random: false };
  return { choice: best[Math.floor(random() * best.length)], counts, random: true, tied: best };
}

// 介紹題目候選：這個介紹方式能用的題目全部（匿名爆料 6 題、現身說法 7 題）
export function promptCandidates(mode, n = 99) {
  // 全部題目都給大家投（老闆 11/28：不要只挑 3 題），照 PROMPTS 的固定順序（老闆 11/30）
  return promptsFor(mode).map((p) => p.key).slice(0, n);
}

/*
 * 爬梯子（老闆 12/02）：還沒拿到禮物的人都沒錢了，剩下的禮物一次分完。
 *   people：上面一排（人），gifts：剩下的禮物號碼；owner：{ 號碼: 帶來的人 }（不會分到自己帶的）
 *   回傳 { people, bottoms, map, rows }：bottoms 是下面一排的禮物順序，map 是 { 人: 禮物 }，
 *   rows 是每一層的橫槓（數字 k＝第 k 欄和第 k+1 欄之間有一條）。
 *   做法：先隨機配好（避開自己的），再用奇偶交換排序把「人 → 該到的欄」排出來，每一次交換就是一條橫槓。
 */
export function ladderPlan(people, gifts, owner, random = Math.random) {
  const n = people.length;
  let assign = null;
  for (let tries = 0; tries < 500 && !assign; tries++) {
    const g = shuffle(gifts, random);
    if (people.every((id, i) => owner[g[i]] !== id)) assign = g;
  }
  if (!assign) assign = shuffle(gifts, random); // 理論上兩個人以上一定配得出來；保底
  const map = {};
  people.forEach((id, i) => (map[id] = assign[i]));
  const bottoms = shuffle(gifts, random);
  // pos[c]：現在在第 c 欄的人，要走到第幾欄
  const pos = people.map((id) => bottoms.indexOf(map[id]));
  const rows = [];
  for (let pass = 0; pass < n + 1; pass++) {
    const row = [];
    for (let k = pass % 2; k + 1 < n; k += 2) {
      if (pos[k] > pos[k + 1]) {
        [pos[k], pos[k + 1]] = [pos[k + 1], pos[k]];
        row.push(k);
      }
    }
    if (row.length) rows.push(row);
  }
  // 橫槓太少看起來不像梯子：補幾對「連續兩層同一條」（走過去又走回來，結果不變）
  const extra = Math.max(0, Math.min(6, n * 2) - rows.reduce((a, r) => a + r.length, 0));
  for (let e = 0; e < extra && n >= 2; e += 2) {
    const k = Math.floor(random() * (n - 1));
    const at = Math.floor(random() * (rows.length + 1));
    rows.splice(at, 0, [k], [k]);
  }
  return { people: people.slice(), bottoms, map, rows };
}

// 照梯子走：第 c 欄從上面走下來，最後落在第幾欄
export function ladderWalk(rows, c) {
  for (const row of rows) {
    if (row.includes(c)) c += 1;
    else if (row.includes(c - 1)) c -= 1;
  }
  return c;
}
