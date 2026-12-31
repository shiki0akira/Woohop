/*
 * Woohop 首頁（正式版）的共用程式：導覽列、語言切換、頁尾、遊戲卡片、推薦器、破冰組合、GA。
 * 由 design/site.js（設計稿）改來：文案改讀 window.WOOHOP.t（建置時嵌進來的當頁語言），
 * 網址改成正式路徑（/{lang}/、/{lang}/games/、/{lang}/specials/）。
 * 依賴 woohop-art.js（插圖、表情、W）。
 */
(() => {
  const { W, art, makeFace, body, ground, burst, plus, ring, K } = window.Woohop;
  const { lang, page, t, langs, langNames } = window.WOOHOP;
  const fmt = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (k in v ? v[k] : ''));
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* ================= 語言記憶（跟其他 Woohop 專案共用同一個 cookie 與 localStorage） ================= */
  const remember = l => {
    try { localStorage.setItem('web100-lang', l); } catch { /* 無痕模式等情況，略過 */ }
    document.cookie = `web100_lang=${l}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
  };
  // 根目錄 / 沒帶語言：依上次選的語言轉過去（vercel.json 也會先把 / 轉到 /zh-TW/，這裡是保險）
  if (location.pathname === '/' || location.pathname === '/index.html') {
    let saved = null;
    try { saved = localStorage.getItem('web100-lang'); } catch { /* 略過 */ }
    location.replace(`/${langs.includes(saved) ? saved : 'zh-TW'}/`);
    return;
  }
  remember(lang);

  /* ================= 網址 ================= */
  const PATHS = { home: '', games: 'games/', specials: 'specials/', tools: 'tools/', guides: 'guides/' };
  const pageUrl = (p, l = lang) => `/${l}/${PATHS[p]}`;
  const gameLangs = window.WOOHOP.gameLangs || {};
  // 交換禮物拍賣會在 /gift/auction/（/gift/ 留給之後的交換禮物遊戲總頁）
  const gameUrl = key => (key === 'avalon' ? `/avalon/${lang}` : key === 'happy' ? '/happiness/zh-TW/' : key === 'gift-auction' ? `/gift/auction/${lang}/` : key === 'gift-zhuyin' ? `/gift/zhuyin/${lang}/` : key === 'gift-steal' ? `/gift/steal/${lang}/` : key === 'yearend-bingo' ? `/yearend/bingo/${lang}/` : key === 'yearend-raffle' ? `/yearend/raffle/${lang}/` : `/${key}/${lang}/`);

  /* ================= GA4 ================= */
  const track = (name, params) => { if (typeof gtag === 'function') gtag('event', name, params); };
  // 遊戲頁（例如定時炸彈）會依畫面自己送 page_view，載入 site.js 時帶 ownPageView 就不重複送
  if (!window.WOOHOP.ownPageView) track('page_view', { page_title: document.title, page_location: location.origin + location.pathname, page_path: location.pathname });

  /* ================= 遊戲資料 =================
   * players：最少～最多人；minutes：一局大約幾分鐘（卡片標「3 分一局」、「有多少時間」篩選、排破冰組合都用它）
   * phones：none / one / each；type：warmup（暖場）/ know（認識彼此）/ party（派對，帶一整段活動）三選一，卡片右上的標籤就是它；
   * purpose（玩法）：move（動動身體）/ team（分隊比賽）/ sit（坐著就能玩），可以複數（2026-12-10 老闆：目的和玩法拆開）。
   * 桌遊助手（阿瓦隆）不是破冰遊戲，type 留 null，選了類型就不會出現
   * added：上線日期（首頁沒篩選時「最新」那兩張照這個排；2026-10 改版前就有的遊戲不填）
   * 幸福模擬器不是遊戲（獨立專案），不在這裡，只在首頁專區與頁尾。
   */
  /*
   * 找遊戲的預設順序、首頁四張卡：熱門＋新上線的加權排名（2026-11-04 老闆定的規則）。
   * 由 scripts/ga-ranking.mjs 從 GA4 算出來、改寫下面這一行（不要手改），每兩週的週日進度檢查跑一次、老闆確認後才部署。
   * 熱門 70%：近 28 天按下開始的主持人數 ÷ 上線天數（7～28）再開根號；新上線 30%：上線當天 1、14 天後歸零
   */
  // RANK:BEGIN
  const RANK = ['reverse', 'mimic', 'yearend-raffle', 'yearend-bingo', 'in-sync', 'seconds', 'charades', 'buzzer', 'avalon', 'roulette', 'werewolf', 'password', 'undercover', 'drawing-relay', 'bomb', 'majority', 'cup', 'charades-relay', 'bamboo', 'orchard', 'stairs', 'never', 'statue', 'sneaky-artist', 'lineup', 'match', 'bingo', 'truths', 'gift-auction', 'gift-zhuyin', 'gift-steal'];
  // RANK:END
  const GAMES = [
    { key: 'match',   players: [5, 30], minutes: 8,  phones: 'each', type: 'know', purpose: [],           color: '#F3A4FB' },
    { key: 'bingo',   players: [8, 50], minutes: 12, phones: 'each', type: 'know', purpose: [],           color: '#FFC628' },
    { key: 'bomb',    players: [4, 15], minutes: 5,  phones: 'one',  type: 'warmup', purpose: ['sit'], color: '#EE7B6A' },
    { key: 'buzzer',  players: [5, 50], minutes: 5,  phones: 'each', type: 'warmup', purpose: ['team'], color: '#FF9419' },
    { key: 'bamboo',  players: [4, 20], minutes: 3,  phones: 'none', type: 'warmup', purpose: ['move', 'sit'], color: '#4FB59A', added: '2026-10-20' },
    { key: 'avalon',  players: [5, 10], minutes: 40, phones: 'one',  type: null, purpose: [],                 color: '#3D54B6', boardgame: true },
    // 狼人殺主持人助手：跟阿瓦隆一樣是桌遊助手，找遊戲和桌遊助手兩邊都放；遊戲頁在暖場遊戲 /werewolf/{lang}/（8 語）
    { key: 'werewolf', players: [6, 12], minutes: 30, phones: 'one', type: null, purpose: [], color: '#7489E6', boardgame: true, added: '2026-12-15' },
    // 企劃書第 3 階段：不用手機的遊戲＋帶領播放器
    { key: 'orchard', players: [4, 30], minutes: 5,  phones: 'none', type: 'warmup', purpose: ['sit'],  color: '#FF9419', added: '2026-10-22' },
    { key: 'stairs',  players: [4, 30], minutes: 3,  phones: 'none', type: 'warmup', purpose: ['move', 'sit'], color: '#7489E6', added: '2026-10-21' },
    { key: 'reverse', players: [2, 20], minutes: 10, phones: 'one',  type: 'warmup', purpose: ['sit'],  color: '#F3A4FB', added: '2026-10-23' },
    { key: 'statue',  players: [4, 50], minutes: 10, phones: 'none', type: 'warmup', purpose: ['move'], color: '#FFC628', added: '2026-10-28' },
    { key: 'charades', players: [2, 30], minutes: 10, phones: 'one', type: 'warmup', purpose: ['move'], color: '#7489E6', added: '2026-10-28' },
    { key: 'charades-relay', players: [3, 30], minutes: 15, phones: 'one', type: 'warmup', purpose: ['move', 'team'], color: '#4FB59A', added: '2026-11-03' },
    { key: 'drawing-relay', players: [3, 30], minutes: 15, phones: 'one', type: 'warmup', purpose: ['team', 'sit'], color: '#FFC628', added: '2026-11-03' },
    // 福杯滿溢：一支手機傳著玩，但也可以改成真的杯子和水（主持人準備道具），所以手機標成 none（跟竹筍、上樓下樓一樣）
    { key: 'cup', players: [2, 12], minutes: 5, phones: 'none', type: 'warmup', purpose: ['sit'], color: '#7489E6', added: '2026-11-09' },
    // 秒數挑戰：主要是一支手機輪流按（一起按是每人一支，但篩選只能標一個值，照預設玩法標 one）
    { key: 'seconds', players: [2, 20], minutes: 3, phones: 'one', type: 'warmup', purpose: ['sit'], color: '#FFC628', added: '2026-11-12' },
    { key: 'never', players: [3, 15], minutes: 15, phones: 'one', type: 'know', purpose: ['sit'], color: '#FFC628', added: '2026-11-17' },
    { key: 'password', players: [3, 20], minutes: 5, phones: 'one', type: 'warmup', purpose: ['sit'], color: '#7489E6', added: '2026-11-17' },
    { key: 'lineup', players: [2, 15], minutes: 15, phones: 'each', type: 'know', purpose: ['team', 'sit'], color: '#4FB59A', added: '2026-11-20' },
    { key: 'roulette', players: [2, 20], minutes: 10, phones: 'one', type: 'warmup', purpose: ['sit'], color: '#F3A4FB', added: '2026-11-23' },
    { key: 'undercover', players: [4, 20], minutes: 15, phones: 'one', type: 'know', purpose: ['sit'], color: '#7489E6', added: '2026-11-23' },
    { key: 'majority', players: [5, 50], minutes: 10, phones: 'one', type: 'warmup', purpose: ['move'], color: '#7489E6', added: '2026-12-17' },
    { key: 'in-sync', players: [2, 20], minutes: 10, phones: 'one', type: 'know', purpose: ['team', 'move'], color: '#EE7B6A', added: '2026-12-21' },
    // 聲音模仿大賽 2026-12-28（一支手機輪流錄，一個人也能玩）
    { key: 'mimic', players: [1, 8], minutes: 10, phones: 'one', type: 'warmup', purpose: ['sit'], color: '#4FB59A', added: '2026-12-28' },
    // 房間型：每人一支手機，一間 3～8 人
    { key: 'sneaky-artist', players: [2, 8], minutes: 10, phones: 'each', type: 'warmup', purpose: ['sit'], color: '#7489E6', added: '2026-11-04' },
    // 兩真一假：房間型、每人一支手機（玩法頁也寫了不用手機也能玩，但篩選照網站實際玩法標 each，老闆 11/12）
    { key: 'truths', players: [2, 15], minutes: 15, phones: 'each', type: 'know', purpose: ['sit'], color: '#F3A4FB', added: '2026-11-12' },
    // 交換禮物拍賣會：房間型、每人一支手機，可以多一台電腦／平板當主畫面（特別企劃・聖誕）
    { key: 'gift-auction', players: [4, 40], minutes: 30, phones: 'each', type: 'party', purpose: ['sit'], color: '#EE7B6A', added: '2026-12-01' },
    // 注音猜禮物：活動前大家用手機出題（每人一支），聚會當天一台電腦投影揭曉（特別企劃・聖誕，先只有 zh-TW）
    { key: 'gift-zhuyin', players: [3, 40], minutes: 20, phones: 'each', type: 'party', purpose: ['sit'], color: '#FFC628', added: '2026-12-07' },
    // 禮物爭奪戰：每人一張功能牌，抽到的禮物能交換、搶走；只用手機能玩，也能多一台主畫面（特別企劃・聖誕）
    { key: 'gift-steal', players: [3, 40], minutes: 30, phones: 'each', type: 'party', purpose: ['sit'], color: '#F3A4FB', added: '2026-12-11' },
    // 賓果大亂鬥：尾牙、春酒的賓果抽獎，主持人一台電腦投影、每人一支手機（特別企劃・尾牙，先只有 zh-TW）
    { key: 'yearend-bingo', players: [2, 40], minutes: 30, phones: 'each', type: 'party', purpose: ['sit'], color: '#7489E6', added: '2026-12-10' },
    // 摸彩券作戰：小遊戲搶分換摸彩券，最後大螢幕開獎（特別企劃・尾牙）
    { key: 'yearend-raffle', players: [2, 40], minutes: 20, phones: 'each', type: 'party', purpose: ['sit', 'team'], color: '#EE7B6A', added: '2026-12-23' },
  ].map(g => ({
    ...g, rank: RANK.includes(g.key) ? RANK.indexOf(g.key) : RANK.length,
    name: t.games[g.key][0], desc: t.games[g.key][1], url: gameUrl(g.key),
    // 只開放部分語言的遊戲（prerender 從 locales.mjs 的 GAME_LANGS 帶進來）：其他語言當成「即將推出」
    soon: g.soon || Boolean(gameLangs[g.key] && !gameLangs[g.key].includes(lang)),
  }));

  // 還沒畫插圖的遊戲：一顆有表情的圓球先佔位
  const placeholderArt = (color, face) => () => `${ground}${burst(132, 28, '#FFC628')}${ring(28, 34, color)}${plus(146, 80, color)}
    ${body('<circle cx="80" cy="74" r="36"/>', color)}${makeFace(face, 80, 72, 2.2)}`;
  const artSvg = key => `<svg viewBox="0 0 160 126" aria-hidden="true">${art[key](lang)}</svg>`; // 注音猜禮物的插圖照語言換字

  /* ================= 遊戲卡片 ================= */
  // 標籤一律一行（長語言也不會折成兩排、把卡片撐高）：人數用人形圖示代替「人／personas」，其他兩個只放字（圖示一個要 16px，放三個反而塞不下）
  const tagChip = (icon, text) => `<span><svg aria-hidden="true"><use href="#${icon}"/></svg>${esc(text)}</span>`;
  const card = g => {
    const tag = g.soon ? 'div' : 'a';
    const badge = g.soon ? ['b-soon', t.soon] : g.boardgame ? ['b-info', t.badgeBoard] : ({ know: ['b-info', t.badgeKnow], party: ['b-host', t.badgeParty] })[g.type] || ['b-new', t.badgeWarm];
    return `<${tag} class="game${g.soon ? ' soon' : ''}" ${g.soon ? '' : `href="${g.url}"`} data-key="${g.key}">
      <span class="badge ${badge[0]} purpose">${esc(badge[1])}</span>
      <div class="art">${artSvg(g.key)}</div>
      <h3>${esc(g.name)}</h3>
      <p>${esc(g.desc)}</p>
      <div class="tags">${tagChip("i-users", fmt(t.tagPlayers, { a: g.players[0], b: g.players[1] }))}<span>${esc(fmt(t.tagRound, { n: g.minutes }))}</span><span>${esc(t.tagPhones[g.phones])}</span></div>
      <svg class="w-row" viewBox="0 0 177 48" aria-hidden="true">${[0, 1, 2].map(i => `<use href="#w" x="${i * 59}" width="59" height="48" fill="${g.color}"/>`).join('')}</svg>
    </${tag}>`;
  };

  /* ================= 推薦器 =================
   * finder(root, { filters, limit, moreHref, featured })：首頁只放兩個條件、列四張（沒選條件時熱門兩個＋最新兩個）；找遊戲頁放全部。
   * 條件同步到網址（?people=5-15&phones=each），首頁的「看全部遊戲」帶著條件過去。
   */
  const FILTERS = {
    // 最後一格顯示「30–50」（2026-10-28 賓果、搶答、木頭人提高到 50 人）；數值維持 31-99，舊的分享網址照樣能用
    people:  { label: t.fPeople,  type: 'one',  values: ['2-4', '5-15', '15-30', '31-99'], labels: t.oPeople },
    // 主持人有多少時間＝上限：一局在這之內的都列出來（5 分鐘、15 分鐘、15 分以上＝不限）
    time:    { label: t.fTime,    type: 'one',  values: ['0', '1', '2'],                  labels: t.oTime, max: [5, 15, Infinity] },
    phones:  { label: t.fPhones,  type: 'one',  values: ['none', 'one', 'each'],          labels: t.oPhones }, // 12/10 改單選
    type:    { label: t.fType,    type: 'many', values: ['warmup', 'know', 'party'],      labels: t.oType },
    purpose: { label: t.fPurpose, type: 'many', values: ['move', 'team', 'sit'],          labels: t.oPurpose },
  };
  // featured：沒選任何條件時排在最前面的遊戲 key（首頁用：熱門兩個＋最新兩個）
  const finder = (root, { filters = Object.keys(FILTERS), limit = Infinity, moreHref = null, featured = [] } = {}) => {
    const params = new URLSearchParams(location.search);
    const state = {};
    for (const k of Object.keys(FILTERS)) {
      const v = params.get(k);
      state[k] = FILTERS[k].type === 'one' ? (FILTERS[k].values.includes(v) ? v : null) : new Set(v ? v.split(',').filter(x => FILTERS[k].values.includes(x)) : []);
    }
    // 舊網址 ?purpose=warmup,know：12/10 以前暖場、認識彼此放在 purpose，搬到類型
    for (const x of (params.get('purpose') || '').split(',')) if (FILTERS.type.values.includes(x) && filters.includes('type')) state.type.add(x);
    const isOn = (k, v) => (FILTERS[k].type === 'one' ? state[k] === v : state[k].has(v));
    // 2026-12-10 老闆：篩選器太佔高度，改成一排小按鈕（人數、時間…），點開才出現選項；選了的值直接寫在按鈕上
    const summary = k => {
      const f = FILTERS[k], on = f.values.filter(v => isOn(k, v));
      return on.length ? on.map(v => f.labels[f.values.indexOf(v)]).join('、') : '';
    };
    const chipHtml = k => {
      const val = summary(k);
      return `<span class="fdrop-name">${esc(t.fShort[k])}</span>${val ? `<span class="fdrop-val">${esc(val)}</span>` : ''}<svg class="fdrop-caret" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    };
    const row = k => {
      const f = FILTERS[k], id = `lbl-${k}`;
      // 單選用分段按鈕、複選用打勾小標籤，兩種長得不一樣（老闆 12/10：原本看不出哪個能複選）
      const btns = f.values.map((v, i) => f.type === 'one'
        ? `<button type="button" aria-pressed="${isOn(k, v)}" data-k="${k}" data-v="${v}">${esc(f.labels[i])}</button>`
        : `<button class="chip" type="button" aria-pressed="${isOn(k, v)}" data-k="${k}" data-v="${v}">${isOn(k, v) ? '<svg><use href="#i-check"/></svg>' : ''}${esc(f.labels[i])}</button>`).join('');
      return `<div class="fdrop" data-drop="${k}">
          <button class="fdrop-btn" type="button" aria-expanded="false" aria-controls="fp-${k}" data-open="${k}"${summary(k) ? ' data-on' : ''}>${chipHtml(k)}</button>
          <div class="fdrop-panel" id="fp-${k}" hidden><b id="${id}">${esc(f.label)}${f.type === 'many' ? `<span class="fdrop-hint">${esc(t.multiHint)}</span>` : ''}</b><div class="${f.type === 'one' ? 'segmented' : 'row'}" role="group" aria-labelledby="${id}">${btns}</div></div>
        </div>`;
    };
    root.innerHTML = `
      <div class="finder">
        <div class="finder-bar">${filters.map(row).join('')}<button class="fdrop-clear" type="button" data-clear data-clear-bar hidden><svg aria-hidden="true"><use href="#i-close"/></svg>${esc(t.clear)}</button></div>
        <div class="finder-foot">
          <span class="result-count" aria-live="polite" data-count></span>
          <div class="row">
            <button class="btn btn-secondary btn-sm" type="button" data-random><svg><use href="#i-dice"/></svg>${esc(t.random)}</button>
          </div>
        </div>
      </div>
      <div class="results">
        <div class="game-grid" data-results></div>
        <div class="empty" data-empty hidden>
          <svg class="illo" viewBox="0 0 160 126" aria-hidden="true">${ground}${burst(132, 26, '#FFC628')}${ring(26, 30, '#F3A4FB')}
            ${body('<circle cx="66" cy="70" r="34"/>', '#d0daf9', '<path d="M88 40a38 38 0 0 1-32 70h40z" fill="#b8c4f6"/>')}${makeFace('wow', 66, 68, 2)}
            <path d="M104 92l18 18" stroke="#22222c" stroke-width="8" stroke-linecap="round"/>${body('<circle cx="98" cy="84" r="14"/>', '#ffffff', '', false)}</svg>
          <h4>${esc(t.emptyTitle)}</h4>
          <p>${esc(t.emptyText)}</p>
          <div class="row" style="justify-content:center"><button class="btn btn-secondary btn-sm" type="button" data-clear>${esc(t.clear)}</button></div>
        </div>
        ${moreHref ? `<div class="more-row"><a class="btn btn-secondary" data-more href="${moreHref}">${esc(t.seeAll)}<svg><use href="#i-arrow"/></svg></a></div>` : ''}
      </div>`;

    const match = g => {
      if (state.people) { const [a, b] = state.people.split('-').map(Number); if (g.players[1] < a || g.players[0] > b) return false; }
      if (state.time !== null && g.minutes > FILTERS.time.max[Number(state.time)]) return false;
      if (state.phones && state.phones !== g.phones) return false;
      if (state.type.size && !state.type.has(g.type)) return false;
      if (state.purpose.size && !g.purpose.some(p => state.purpose.has(p))) return false;
      return true;
    };
    const query = () => {
      const q = new URLSearchParams();
      for (const k of Object.keys(FILTERS)) {
        const v = FILTERS[k].type === 'one' ? state[k] : [...state[k]].join(',');
        if (v) q.set(k, v);
      }
      return q.toString();
    };
    const $ = sel => root.querySelector(sel);
    const render = flashKey => {
      // 選了任何條件就只列能玩的；即將推出的只在沒篩選時排在最後
      const filtered = !!query();
      // 選了 5 分鐘、15 分鐘：一局最接近那個時間的排前面，比較能把時間用滿（15 分以上不排，不然阿瓦隆永遠第一）
      const byTime = state.time === '0' || state.time === '1';
      const rank = g => { const i = filtered ? -1 : featured.indexOf(g.key); return i < 0 ? Infinity : i; };
      // 最後照 RANK（熱門＋新上線的加權排名）排，選了條件也一樣
      const all = GAMES.filter(g => match(g) && !(filtered && g.soon))
        .sort((a, b) => (a.soon ? 1 : 0) - (b.soon ? 1 : 0) || rank(a) - rank(b) || (byTime ? b.minutes - a.minutes : 0) || a.rank - b.rank);
      $('[data-results]').innerHTML = all.slice(0, limit).map(g => card(g)).join('');
      const n = all.filter(g => !g.soon).length, soon = all.filter(g => g.soon).length;
      $('[data-count]').innerHTML = fmt(esc(t.found), { n: `<em>${n}</em>` }) + (soon ? `<span class="t-small">${esc(fmt(t.soonCount, { n: soon }))}</span>` : '');
      $('[data-empty]').hidden = all.length > 0;
      $('[data-clear-bar]').hidden = !filtered; // 有選條件才出現，緊跟在篩選按鈕後面（老闆 12/10：放右邊會被當成隨機）
      const more = $('[data-more]');
      if (more) { more.href = `${moreHref}${query() ? '?' + query() : ''}`; more.hidden = all.length <= limit; }
      // 找遊戲頁把條件寫回網址，重整或分享都會保留（首頁不改網址，保持乾淨的 /{lang}/）
      if (!moreHref) history.replaceState(null, '', `${location.pathname}${query() ? '?' + query() : ''}`);
      if (flashKey) { const el = root.querySelector(`[data-key="${flashKey}"]`); if (el) { el.classList.add('flash'); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }
    };
    const clear = () => {
      for (const k of Object.keys(FILTERS)) state[k] = FILTERS[k].type === 'one' ? null : new Set();
      root.querySelectorAll('[data-k]').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.textContent = b.textContent; });
      for (const k of filters) syncChip(k);
      render();
    };
    const pickRandom = () => {
      const pool = GAMES.filter(g => !g.soon && match(g));
      if (!pool.length) clear();
      const from = pool.length ? pool : GAMES.filter(g => !g.soon);
      const g = from[Math.floor(Math.random() * from.length)];
      // 首頁只列前幾張：抽到的不在畫面上就擺到第一張
      GAMES.splice(GAMES.indexOf(g), 1); GAMES.unshift(g);
      track('random_game', { game: g.key, source: page });
      render(g.key);
    };
    const syncChip = k => {
      const btn = root.querySelector(`[data-open="${k}"]`);
      if (!btn) return;
      btn.innerHTML = chipHtml(k);
      btn.toggleAttribute('data-on', !!summary(k));
    };
    const closeDrops = except => root.querySelectorAll('.fdrop-btn[aria-expanded="true"]').forEach(x => {
      if (x === except) return;
      x.setAttribute('aria-expanded', 'false');
      root.querySelector('#fp-' + x.dataset.open).hidden = true;
    });
    document.addEventListener('click', e => { if (!root.contains(e.target) || !e.target.closest('.fdrop')) closeDrops(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrops(); });
    root.addEventListener('click', e => {
      const opener = e.target.closest('[data-open]');
      if (opener) {
        const open = opener.getAttribute('aria-expanded') !== 'true';
        closeDrops(opener);
        opener.setAttribute('aria-expanded', String(open));
        root.querySelector('#fp-' + opener.dataset.open).hidden = !open;
        return;
      }
      const b = e.target.closest('[data-k]');
      if (b) {
        const k = b.dataset.k, v = b.dataset.v, on = b.getAttribute('aria-pressed') === 'true';
        if (FILTERS[k].type === 'one') {
          b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', 'false'));
          if (!on) b.setAttribute('aria-pressed', 'true');
          state[k] = on ? null : v;
          closeDrops(); // 單選：選完就收起來
        } else {
          b.setAttribute('aria-pressed', String(!on));
          b.innerHTML = (!on ? '<svg><use href="#i-check"/></svg>' : '') + esc(b.textContent);
          on ? state[k].delete(v) : state[k].add(v);
        }
        syncChip(k);
        render();
        return;
      }
      if (e.target.closest('[data-clear]')) clear();
      if (e.target.closest('[data-random]')) pickRandom();
    });
    render();
  };


  /* ================= 導覽列（分頁置中，放不下的收進「更多」）、語言選單、手機選單 ================= */
  // 小工具頁（tools/metronome/ 等）在導覽列標成「桌遊助手」
  const navPage = window.WOOHOP.navPage || page;
  const NAV = [[t.navGames, pageUrl('games'), 'games'], [t.navSpecials, pageUrl('specials'), 'specials'], [t.navBoardgame, pageUrl('tools'), 'tools'], [t.navGuides, pageUrl('guides'), 'guides']];
  const nav = () => {
    const host = document.getElementById('site-nav');
    const links = host.querySelector('.nav-links');
    // 「特別企劃」的下拉：項目寫在 HTML 裡（chrome.mjs 的 specialsSub），這裡只是照抄回去
    const subHtml = (links.querySelector('.nav-sub .nav-menu') || {}).innerHTML || '';
    const chevron = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const item = ([label, href, id]) => {
      const a = `<a href="${href}"${id === navPage ? ' aria-current="page"' : ''}>${esc(label)}</a>`;
      return id === 'specials' && subHtml ? `<div class="nav-more nav-sub">${a}<button type="button" aria-expanded="false" aria-haspopup="true" aria-label="${esc(label)}">${chevron}</button><div class="nav-menu" hidden>${subHtml}</div></div>` : a;
    };
    const setOpen = (b, on) => { b.setAttribute('aria-expanded', String(on)); b.nextElementSibling.hidden = !on; };
    const render = n => {
      const shown = NAV.slice(0, n), more = NAV.slice(n);
      links.innerHTML = shown.map(item).join('') +
        (more.length ? `<div class="nav-more"><button type="button" aria-expanded="false" aria-haspopup="true">${esc(t.more)}${chevron}</button><div class="nav-menu" hidden>${more.map(([label, href, id]) => `<a href="${href}">${esc(label)}</a>` + (id === 'specials' && subHtml ? `<div class="menu-sub">${subHtml}</div>` : '')).join('')}</div></div>` : '');
    };
    // 選單開著時不重排（重排會把它關掉），字型晚一點載入時會碰到
    const fit = () => { if (links.querySelector('[aria-expanded="true"]') && links.scrollWidth <= links.clientWidth + 1) return; for (let n = NAV.length; n >= 0; n--) { render(n); if (links.scrollWidth <= links.clientWidth + 1) return; } };
    new ResizeObserver(fit).observe(links);

    // 滑鼠移到「特別企劃」就展開，移開稍等一下再收（中間有空隙）。觸控、鍵盤用旁邊的箭頭
    let closing = 0;
    const subOf = e => e.pointerType === 'mouse' && e.target.closest('.nav-sub');
    links.addEventListener('pointerover', e => { const w = subOf(e); if (w) { clearTimeout(closing); setOpen(w.querySelector('button'), true); } });
    links.addEventListener('pointerout', e => {
      const w = subOf(e);
      if (w && !w.contains(e.relatedTarget)) { clearTimeout(closing); closing = setTimeout(() => setOpen(w.querySelector('button'), false), 180); }
    });
    host.addEventListener('keydown', e => {
      const b = e.key === 'Escape' && host.querySelector('.nav-more > button[aria-expanded="true"]');
      if (b) { setOpen(b, false); b.focus(); }
    });

    // 下拉選單（「更多」與語言）：點按鈕開關，點其他地方關
    document.addEventListener('click', e => {
      const b = e.target.closest('.nav-more > button');
      document.querySelectorAll('.nav-more > button').forEach(x => { if (x !== b) setOpen(x, false); });
      // 滑鼠移過去已經展開了，再點箭頭不要反而收起來
      if (b) setOpen(b, (e.pointerType === 'mouse' && !!b.closest('.nav-sub')) || b.getAttribute('aria-expanded') !== 'true');
      const l = e.target.closest('[data-lang]');
      if (l) { remember(l.dataset.lang); track('change_language', { from: lang, to: l.dataset.lang }); }
    });

    // 手機選單：底部面板。每條關閉路徑自己關，不靠 dialog 的 close 事件
    const sheet = document.getElementById('sheet');
    // 打開後把焦點放在面板本身：不然瀏覽器會自動聚焦第一個連結，看起來像「找遊戲」被選取
    host.querySelector('.nav-burger').addEventListener('click', () => { sheet.showModal(); sheet.focus(); });
    sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('[data-close]') || e.target.closest('a')) sheet.close(); });
    swipeToClose(sheet);
  };

  // 底部面板往下拉就關（沒有「關閉」鍵了，點旁邊或往下拉）。超過 80px 才關，不然彈回原位；game.js 有一份一樣的給遊戲頁
  const swipeToClose = panel => {
    let y0 = null, dy = 0;
    panel.addEventListener('touchstart', e => {
      if (panel.scrollTop > 0) return;
      y0 = e.touches[0].clientY; dy = 0;
      panel.style.transition = 'none';
    }, { passive: true });
    panel.addEventListener('touchmove', e => {
      if (y0 === null) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      panel.style.transform = dy ? `translateY(${dy}px)` : '';
    }, { passive: true });
    const end = () => {
      if (y0 === null) return;
      y0 = null;
      panel.style.transition = ''; panel.style.transform = '';
      if (dy > 80) panel.close();
    };
    panel.addEventListener('touchend', end);
    panel.addEventListener('touchcancel', end);
  };

  /* ================= 遊戲連結點擊（首頁、找遊戲、破冰組合都算） ================= */
  document.addEventListener('click', e => {
    const a = e.target.closest('a.game[data-key], a.plan-step[data-key]');
    if (a) track('select_game', { game: a.dataset.key, source: page });
  });

  /* ================= 淺色／深色模式（頁尾 .theme-switch） =================
   * 選過就記住（web100-theme，系列共用；選回「跟隨系統」就拿掉記錄），沒選過跟隨裝置、裝置切換也跟著變。
   * 第一次決定在 <head> 的 THEME_HEAD（chrome.mjs），這裡負責之後的切換。 */
  const THEME_KEY = 'web100-theme';
  const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');
  const readTheme = () => { try { const v = localStorage.getItem(THEME_KEY); return v === 'light' || v === 'dark' ? v : 'system'; } catch { return 'system'; } };
  const applyTheme = choice => {
    const dark = choice === 'dark' || (choice === 'system' && darkMedia.matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', dark ? '#1c1c24' : '#f4f4f6');
    document.querySelectorAll('[data-theme-choice]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeChoice === choice)));
  };
  applyTheme(readTheme());
  darkMedia.addEventListener('change', () => { if (readTheme() === 'system') applyTheme('system'); });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-theme-choice]');
    if (!b) return;
    const choice = b.dataset.themeChoice;
    try { if (choice === 'system') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, choice); } catch { /* 記不住就只套用這一次 */ }
    applyTheme(choice);
    track('change_theme', { theme: choice });
  });

  /* ================= 頁尾的聯絡信箱：HTML 裡只放拆開的兩半，這裡組回 mailto 連結 ================= */
  document.querySelectorAll('.footer-mail[data-u]').forEach(a => {
    const addr = a.dataset.u + '@' + a.dataset.d;
    a.href = 'mailto:' + addr;
    a.querySelector('span').textContent = addr;
    a.hidden = false;
  });

  /* ================= NEW 標籤（帶領指南卡片）：data-new-until 那天之前才顯示，用瀏覽器當下的日期判斷 ================= */
  const today = new Date().toISOString().slice(0, 10);
  // 頁尾的版權年份：跟著當年走，跨年不用重新部署
  document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });
  document.querySelectorAll('[data-new-until]').forEach(el => { el.hidden = today > el.dataset.newUntil; });

  /* ================= 玩法頁的「你可能也會喜歡」：爬蟲版的純文字連結換成遊戲卡（chrome.mjs 的 relatedGames） ================= */
  document.querySelectorAll('.related-games [data-games]').forEach(grid => {
    const games = grid.getAttribute('data-games').split(',').map(k => GAMES.find(g => g.key === k)).filter(Boolean);
    if (games.length) grid.innerHTML = games.map(card).join('');
    grid.addEventListener('click', e => { const a = e.target.closest('a.game'); if (a) track('related_game_click', { from: window.WOOHOP.page, to: a.dataset.key }); });
  });

  window.Site = { GAMES, card, artSvg, finder, nav, track, fmt, esc, pageUrl };
})();
