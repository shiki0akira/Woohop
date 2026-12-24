/*
 * 抽獎遊戲專頁的滾動試玩（2026-12-24）。
 * 像投影片：整段釘在畫面上，滑一下走到下一個停格（STOPS），中間的動畫照時間自己演，滑再快也不會跳過。
 * 每一幕的畫面都是「進度 p 的函式」：往回滑就倒著演。捲動卡點用 CSS scroll-snap，滑鼠滾輪另外處理。
 * 手機上能點的東西（蓋章、狂點、答題、賓果）停格時可以點；不點，下一格會自己演完。
 * 大螢幕、手機都是容器查詢單位（cqw），畫面大小不同比例都一樣。
 */
(() => {
  const { nav, artSvg, track, fmt, esc } = window.Site;
  const { AVATARS, foodSvg } = window.Woohop;
  const D = window.WOOHOP.demo;
  // 交換禮物專頁共用這支：window.LdGames（gift-exchange.js）帶自己的三段試玩；GA 事件和表單來源也換成自己的
  const X = window.LdGames, EV = window.WOOHOP.ev || 'lucky';
  // 字大約幾個全形字寬：外語字數多，大字照這個縮小
  const wide = x => [...x].reduce((n, ch) => n + (/[ilI.,!¡'’ ]/.test(ch) ? 0.36 : ch > '\u2e80' ? 1 : 0.68), 0).toFixed(2);
  nav();
  document.querySelectorAll('[data-art]').forEach(el => { el.innerHTML = artSvg(el.dataset.art); });
  document.querySelectorAll('[data-lart]').forEach(el => { el.innerHTML = window.LuckyArt[el.dataset.lart](); });
  // 小遊戲的圖四周留白不一樣多：裁到剛好，每張都放到最大
  document.querySelectorAll('.ld-minis .lm').forEach(v => { const b = v.getBBox(); if (b.width) v.setAttribute('viewBox', [b.x - 8, b.y - 8, b.width + 16, b.height + 16].map(Math.round).join(' ')); });
  document.getElementById('faq-illo').innerHTML = window.faqArt(); // 常見問題跟首頁同一張圖、同樣一次只開一題
  const faqs = [...document.querySelectorAll('#faq details')];
  faqs.forEach(d => d.addEventListener('toggle', () => { if (d.open) faqs.forEach(o => { if (o !== d) o.open = false; }); }));
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-lucky]');
    if (a) track(`${EV}_click`, { game: a.dataset.lucky, source: a.dataset.from || 'end' });
    const v = e.target.closest('[data-video]'); // 按了才載入 YouTube
    if (v) {
      const f = document.createElement('iframe');
      f.className = 'ld-video'; f.title = v.dataset.title; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.src = `https://www.youtube-nocookie.com/embed/${v.dataset.video}?autoplay=1&rel=0`;
      v.replaceWith(f); f.focus();
      track(`${EV}_video_play`, {});
    }
    const b = e.target.closest('[data-big]');
    if (b) track(`${EV}_big_click`, { source: b.dataset.big });
  });

  /* 超過 40 人的詢問：走意見表單同一支 API（apps/feedback），信裡的「來自頁面」是 /lucky-draw/over-max */
  const form = document.getElementById('big-form');
  const openedAt = Date.now();
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const f = form.elements, B = window.WOOHOP.big, btn = form.querySelector('[type="submit"]');
    const bad = !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(f.email.value.trim());
    document.getElementById('big-email-err').hidden = !bad;
    f.email.setAttribute('aria-invalid', String(bad));
    document.getElementById('big-err').hidden = true;
    if (bad) { f.email.focus(); return; }
    btn.disabled = true; btn.textContent = B.sending;
    // 這封信是老闆自己看的，欄位名固定用中文
    const message = `【大型活動詢問】\n人數：${f.people.value}\n活動：${f.kind.value}\n日期：${f.date.value || '未定'}\n\n${f.note.value.trim()}`.trim();
    try {
      const res = await fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'collab', game: '', message, email: f.email.value.trim(), website: f.website.value, elapsed: Date.now() - openedAt, lang: window.WOOHOP.lang, from: window.WOOHOP.bigFrom || '/lucky-draw/over-max' }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error('send');
      track(`${EV}_big_sent`, { people: f.people.value, kind: f.kind.value });
      form.hidden = true;
      const done = document.getElementById('big-done');
      done.hidden = false; done.focus();
    } catch { document.getElementById('big-err').hidden = false; }
    btn.disabled = false; btn.textContent = B.send;
  });

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = x => Math.max(0, Math.min(1, x));
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const out = x => 1 - Math.pow(1 - x, 3);
  const back = x => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2));
  // 頭像裡的裁切 id 每張都要不同：重複的話，藏起來的那張會讓看得到的這張裁切失效，陰影跑出線條外
  let uid = 0;
  const own = svg => { uid++; return svg.replace(/id="([^"]+)"/g, `id="$1-s${uid}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-s${uid})`); };
  const face = i => `<span class="av">${own(foodSvg(AVATARS[i].id)).replace('viewBox="0 0 64 64"', 'viewBox="5 5 54 54"')}</span>`;
  const who = i => face(i) + `<b>${esc(i ? D.names[i - 1] : D.you)}</b>`;
  const set = (el, on) => { if (el.hidden === on) el.hidden = !on; };
  const cls = (el, c, on) => el.classList.toggle(c, !!on);
  const pop = (el, x) => { el.style.opacity = x > 0 ? 1 : 0; el.style.transform = `scale(${back(x)})`; };

  const QR = (() => { // 示意用，掃不了
    const f = (x, y) => `<path d="M${x} ${y}h7v7h-7z"/><path d="M${x + 1} ${y + 1}h5v5h-5z" fill="#fff"/><path d="M${x + 2} ${y + 2}h3v3h-3z"/>`;
    let d = '';
    for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
      if ((x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12) || (x > 6 && x < 14 && y > 6 && y < 14)) continue;
      if ((x * 7 + y * 13 + x * y * 3) % 5 < 2) d += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
    return `<svg viewBox="-1 -1 23 23"><rect x="-1" y="-1" width="23" height="23" fill="#fff"/><g fill="#22222c">${d}${f(0, 0)}${f(14, 0)}${f(0, 14)}</g><svg x="7" y="7.6" width="7" height="6" viewBox="0 0 59 48"><use href="#w" fill="#e2483d"/></svg></svg>`;
  })();
  const CONFETTI = `<div class="confetti">${Array.from({ length: 26 }, (_, i) => `<i style="left:${(i * 37) % 100}%;--c:${['#ffc628', '#e2483d', '#5b8def', '#4fb59a', '#f3a4fb'][i % 5]};--s:${0.7 + ((i * 13) % 7) / 10};--r:${(i * 71) % 360}deg"></i>`).join('')}</div>`;
  const confetti = (sc, x) => { sc.querySelector('.confetti').style.setProperty('--f', x); };
  const machine = `<div class="mc"><div class="mc-glass">${Array.from({ length: 12 }, (_, i) => `<i style="left:${12 + (i * 29) % 62}%;top:${30 + (i * 17) % 44}%;--c:${['#fff', '#ffc628', '#fff', '#ee7b6a', '#5b8def'][i % 5]};--d:${-i * 0.21}s"></i>`).join('')}</div><div class="mc-neck"></div><div class="mc-base"></div></div>`;
  const HAND = '<svg class="hand" viewBox="-30 -50 70 90"><path d="M-7-36c0-9 15-9 15 0v24c4-4 11-2 12 3 4-3 10 0 10 5 4-1 8 2 8 7v13c0 13-9 21-21 21H6c-8 0-13-4-17-10l-13-18c-5-8 4-13 10-8l7 7z" fill="#ffd9b8" stroke="#22222c" stroke-width="4" stroke-linejoin="round"/><path d="M8-10v12M20-8v11M30-3v8" fill="none" stroke="#22222c" stroke-width="4" stroke-linecap="round"/></svg>';

  const frame = (tv, phone, over = '') => `
    <div class="tv"><div class="tv-in">${tv}</div></div>
    <div class="ph"><div class="ph-in">${phone}</div></div>${over}`;
  const sc = (id, html, c = '') => `<div class="sc ${c}" data-sc="${id}" hidden>${html}</div>`;
  // 人多時字的位子窄：外語長句折成兩行，字級照比較寬的那行縮
  const cut = (text, people, mono) => `<div class="dim"></div><div class="cut${mono ? ' is-mono' : ''}${people.length > 1 ? ' is-many' : ''}"><b class="cut-t" style="--u:${Math.max(wide(text) / 2 * 1.15, ...text.split(' ').map(wide), 2.5)}">${esc(text)}</b><div class="cut-p">${people.map((i, k) => `<div class="cut-c c${k}"><span>${who(i)}</span></div>`).join('')}</div></div>`;
  const drawCut = (el, t) => {
    const a = seg(t, 0.02, 0.28);
    el.querySelector('.dim').style.opacity = a;
    el.querySelector('.cut').style.clipPath = a < 0.5 ? `inset(48% ${100 - a * 200}% 48% 0)` : `inset(${48 - (a - 0.5) * 96}% 0)`;
    el.querySelector('.cut-t').style.transform = `translateX(${(1 - out(seg(t, 0.12, 0.34))) * -90}%)`;
    el.querySelectorAll('.cut-c').forEach((c, k) => { c.style.transform = `translateX(${(1 - out(seg(t, 0.16 + k * 0.06, 0.4 + k * 0.06))) * 130}cqw) skewX(-12deg)`; });
  };
  const joinTv = title => `<div class="join"><div><b class="tv-h">${esc(title)}</b><div class="crowd">${[1, 2, 3, 4, 5, 0].map(i => `<span class="p">${who(i)}</span>`).join('')}</div></div><div class="ld-qr">${QR}<small>${esc(D.scan)}</small></div></div>`;
  const joinPh = `<div class="ph-join">${face(0)}<b>${esc(D.you)}</b><span class="pb" data-join>${esc(D.join)}</span></div>`;
  const drawJoin = (tv, ph, t, from) => {
    tv.querySelectorAll('.crowd .p').forEach((p, i) => pop(p, seg(t, from + i * 0.06, from + 0.14 + i * 0.06)));
    const ok = t > from + 0.3;
    const b = ph.querySelector('[data-join]');
    cls(b, 'is-ok', ok);
    b.textContent = ok ? D.joined : D.join;
  };

  /* ---------- 賓果 ---------- */
  function bingo(stage) {
    // 5×5 賓果卡：中間那排（7、22、38、51、69）是這場要連成的線
    const nums = [[3, 19, 41, 48, 72], [12, 28, 33, 55, 64], [7, 22, 38, 51, 69], [15, 17, 44, 60, 61], [9, 30, 36, 47, 75]];
    const LINE = [7, 22, 38, 51, 69];
    const EXTRA = [28, 47]; // 途中順便蓋到的
    const S = { tap: {}, clicks: 0, bingo: false };
    stage.innerHTML = frame(
      sc('join', joinTv('') + `<div class="curtain"><i></i><i></i><div class="cur-t"><b></b></div></div>`) +
      sc('prize', `<b class="tv-h">${esc(D.prizes)}</b><div class="prizes">${D.prize.map((p, i) => `<div class="prize r${i}"><b>${esc(p)}</b><span>${esc(D.gift[i])}</span></div>`).join('')}</div>`, 'mid') +
      sc('ball', `<div class="play">${machine}<div class="ballbox"><div class="ball" data-ball></div></div><div class="hist"><small>${esc(D.called)}</small><div data-hist></div></div></div><p class="tv-say" data-say></p>`) +
      sc('near', cut(D.near, [0, 1, 2], true)) +
      sc('mini', `<b class="tv-h">${esc(D.tapGame)}</b><div class="bars">${[0, 1, 2, 3].map(i => `<div class="bar"><span>${who(i)}</span><div><i></i></div><em>0</em></div>`).join('')}</div>`, 'mid') +
      sc('bingo', cut(D.bingo, [0]) + CONFETTI) +
      sc('award', `<div class="ranks">${[0, 1, 2].map(i => `<div class="rank r${i}"><b>${esc(D.prize[i])}</b><span>${who(i)}</span><small>${esc(D.nth[i])}</small></div>`).join('')}</div>${CONFETTI}`, 'mid'),
      sc('p-join', joinPh, 'mid') +
      sc('p-card', `<div class="ld-card"><div class="card-h">${esc(D.cardName)}<span>${esc(D.you)}</span></div><div class="cells">${nums.flat().map(n => `<button type="button" tabindex="-1" class="cell" data-n="${n}"><span>${n}</span><i></i></button>`).join('')}</div></div><p class="ph-say" data-psay></p><button type="button" tabindex="-1" class="pb big" data-bingo>${esc(D.bingo)}</button>`) +
      sc('p-tap', `<b class="ph-h" data-cnt></b><button type="button" tabindex="-1" class="tapbtn" style="--u:${wide(D.tapBtn)}" data-tap>${esc(D.tapBtn)}</button>`, 'mid') +
      sc('p-win', `<b class="ph-h">${esc(D.got)}</b><div class="prize r0"><b>${esc(D.prize[0])}</b><span>${esc(D.gift[0])}</span></div>`, 'mid'),
      HAND);
    const $ = q => stage.querySelector(q);
    const el = id => $(`[data-sc="${id}"]`);
    $('.cur-t b').textContent = $('[data-sc="join"] .tv-h').textContent = document.querySelector('#bingo .ld-chip').textContent;
    const cells = {}; stage.querySelectorAll('.cell').forEach(c => { cells[c.dataset.n] = c; });
    const hand = $('.hand');
    const BALLS = [[2, 22, '#ffc628'], [3, 51, '#a9cdf5'], [3.25, 7, '#f9b4a8'], [3.5, 'L', '#ffc628']]; // 出場進度、球、顏色

    stage.addEventListener('click', e => {
      const c = e.target.closest('.cell');
      if (c && (c.classList.contains('is-call') || c.classList.contains('is-pick'))) S.tap[c.dataset.n] = true;
      if (e.target.closest('[data-tap]')) S.clicks++;
      if (e.target.closest('[data-bingo].is-ready') && !S.bingo) { S.bingo = true; plays.find(g => g.sec.contains(stage)).go(1); }
      update();
    });

    return p => {
      const i = Math.min(7, Math.floor(p)), t = p - i;
      const won = p >= 6 || (i === 5 && (t > 0.55 || S.clicks >= 25));
      const tvId = i === 0 ? 'join' : i === 1 ? 'prize' : i === 2 || i === 3 ? 'ball' : i === 4 ? (t < 0.05 ? 'ball' : 'near') : i === 5 ? 'mini' : i === 6 ? (t < 0.3 && !S.bingo ? 'mini' : 'bingo') : 'award';
      const phId = i === 0 ? 'p-join' : i === 5 && !won ? 'p-tap' : i === 7 && t > 0.6 ? 'p-win' : 'p-card';
      stage.querySelectorAll('.sc').forEach(x => set(x, x.dataset.sc === tvId || x.dataset.sc === phId));

      if (i === 0) { // 布幕往兩邊拉開，大家進場
        const o = out(seg(t, 0.12, 0.5)) * 102;
        const [l, r] = el('join').querySelectorAll('.curtain > i');
        l.style.transform = `translateX(${-o}%)`; r.style.transform = `translateX(${o}%)`;
        const c = $('.cur-t'); c.style.opacity = 1 - seg(t, 0.1, 0.2);
        drawJoin(el('join'), el('p-join'), t, 0.4);
      }
      if (i === 1) stage.querySelectorAll('[data-sc="prize"] .prize').forEach((x, k) => pop(x, seg(t, 0.1 + (2 - k) * 0.13, 0.3 + (2 - k) * 0.13)));

      // 卡片：發卡時一格一格翻出來
      nums.flat().forEach((n, k) => {
        const x = i === 1 ? seg(t, 0.4 + k * 0.014, 0.55 + k * 0.014) : 1;
        cells[n].style.transform = x < 1 ? `scale(${back(x)})` : '';
      });

      // 開球
      const now = BALLS.filter(b => p >= b[0]).pop();
      if (tvId === 'ball' && now) {
        const x = i > 3 ? 1 : out(seg(p, now[0], now[0] + (now[0] === 2 ? 0.3 : 0.12)));
        const b = $('[data-ball]');
        b.innerHTML = now[1] === 'L' ? `<span class="lucky" style="--u:${Math.max(...D.lucky.split(' ').map(wide))}">${esc(D.lucky)}</span>` : String(now[1]);
        b.style.setProperty('--c', now[2]);
        cls(b, 'is-lucky', now[1] === 'L');
        b.style.transform = `translateX(${(1 - x) * -90}%) rotate(${(1 - x) * -300}deg) scale(${0.3 + 0.7 * x})`;
        b.style.opacity = seg(x, 0, 0.15);
        $('[data-hist]').innerHTML = [28, 47].concat(BALLS.filter(b2 => p >= b2[0] && b2[1] !== 'L').map(b2 => b2[1])).map(n => `<i class="${n === now[1] ? 'on' : ''}">${n}</i>`).join('');
        $('[data-say]').textContent = now[1] === 'L' ? D.luckyText : '';
      }

      // 蓋章：點了就蓋，沒點的話捲過去也會蓋
      const auto = { 28: 2, 47: 2, 22: 2.72, 51: 3.17, 7: 3.42, 38: 3.72, 69: 5.86 };
      const start = { 22: 2.3, 51: 3.1, 7: 3.35, 69: 5 };
      const marked = n => p >= auto[n] || (S.tap[n] && p >= start[n]);
      Object.keys(auto).forEach(n => {
        const m = marked(n);
        cls(cells[n], 'is-on', m);
        cls(cells[n], 'is-call', !m && n !== '69' && n !== '38' && p >= start[n]);
        cls(cells[n], 'is-pick', !m && n === '69' && won);
      });
      const line = marked(69);
      LINE.forEach(n => cls(cells[n], 'is-line', line && p >= 5));
      const card = $('.ld-card');
      cls(card, 'is-near', p >= 3.72 && !line);
      const pushed = p >= 6.3 || (S.bingo && p >= 6);
      $('[data-psay]').textContent = i === 4 || (i === 3 && t > 0.72) ? D.near1 : i === 5 && won && !line ? `${D.win}${D.pick}` : '';
      cls($('[data-bingo]'), 'is-ready', line && p >= 5);
      cls($('[data-bingo]'), 'is-down', pushed);

      if (tvId === 'near') drawCut(el('near'), t);
      if (tvId === 'mini') {
        const base = i > 5 ? 34 : Math.round(seg(t, 0.12, 0.5) * 34);
        const me = Math.min(99, base + S.clicks), v = [me, Math.round(base * 0.8), Math.round(base * 0.62), Math.round(base * 0.7)];
        el('mini').querySelectorAll('.bar').forEach((b, k) => {
          b.querySelector('i').style.width = `${Math.min(100, v[k] / 45 * 100)}%`;
          b.querySelector('em').textContent = v[k];
          cls(b, 'is-win', won && k === 0);
        });
        $('[data-cnt]').textContent = fmt(D.taps, { n: me });
      }
      if (tvId === 'bingo') { const x = pushed && p < 6.3 ? 0.45 : seg(t, 0.28, 0.75); drawCut(el('bingo'), x * 0.9); confetti(el('bingo'), S.bingo ? Math.max(0.3, t) : seg(t, 0.35, 1)); }
      if (i === 7) {
        stage.querySelectorAll('.rank').forEach((r, k) => pop(r, seg(t, 0.08 + (2 - k) * 0.2, 0.24 + (2 - k) * 0.2)));
        confetti(el('award'), seg(t, 0.5, 1));
      }

      // 手指：指著現在可以點的東西
      const target = i === 2 && t > 0.35 && !marked(22) ? cells[22] : i === 5 && !won && t > 0.1 ? $('[data-tap]') : i === 5 && won && !line ? cells[69] : i === 6 && !pushed ? $('[data-bingo]') : null;
      point(stage, hand, target);
    };
  }

  /* ---------- 摸彩 ---------- */
  function raffle(stage) {
    const S = { ans: null, flick: false, p: 0 };
    const TICKET = '<svg viewBox="0 0 200 104"><path d="M12 6h176a8 8 0 0 1 8 8v24a14 14 0 0 0 0 28v24a8 8 0 0 1-8 8H12a8 8 0 0 1-8-8V66a14 14 0 0 0 0-28V14a8 8 0 0 1 8-8z" fill="#ffc628" stroke="#22222c" stroke-width="6"/><path d="M46 16v72" stroke="#22222c" stroke-width="4" stroke-dasharray="7 8"/><path d="M121 28l7 16 17 2-13 11 4 17-15-9-15 9 4-17-13-11 17-2z" fill="#fff" stroke="#22222c" stroke-width="5" stroke-linejoin="round"/></svg>';
    const BOX_B = '<svg viewBox="0 0 320 60"><path d="M44 10h232l32 44H12z" fill="#c93a30" stroke="#22222c" stroke-width="5" stroke-linejoin="round"/><path d="M92 24h136l10 18H82z" fill="#22222c"/></svg>';
    const BOX_F = '<svg viewBox="0 0 320 210"><g stroke="#22222c" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M12 4h296l-10 186a14 14 0 0 1-14 14H36a14 14 0 0 1-14-14z" fill="#e2483d"/><path d="M13 22h294l-2 26H15z" fill="#ffc628"/><circle cx="160" cy="124" r="52" fill="#fff4e8"/><path d="M136 138c12 13 36 13 48 0" fill="none"/></g><circle cx="142" cy="115" r="6" fill="#22222c"/><circle cx="178" cy="115" r="6" fill="#22222c"/><ellipse cx="128" cy="131" rx="8" ry="5" fill="#f9b4a8"/><ellipse cx="192" cy="131" rx="8" ry="5" fill="#f9b4a8"/></svg>';
    const PTS = [320, 260, 190, 140], TK = [3, 2, 1, 1]; // 每 100 分一張
    stage.innerHTML = frame(
      sc('rule', `<b class="tv-h"></b><div class="rule">${D.rule.map((r, k) => `<div><em>${k + 1}</em>${[`<span class="minis"><i>7+8</i><i>?</i></span>`, TICKET, `<span class="tub-s">${BOX_B}${BOX_F}</span>`][k]}<b>${esc(r)}</b></div>`).join('')}</div>`, 'mid') +
      sc('math', `<b class="tv-h">${esc(D.math)}</b><div class="q">7 + 8 = <span data-q>?</span></div><div class="crowd done">${[1, 2, 3, 4, 0].map(i => `<span class="p">${who(i)}</span>`).join('')}</div>`, 'mid') +
      sc('count', `<b class="tv-h">${esc(D.count)}</b><div class="cnt">${[0, 1, 2, 3].map(i => `<div><span>${who(i)}</span><em></em><span class="tk">${TICKET}<b>×${TK[i]}</b></span></div>`).join('')}</div>`, 'mid') +
      sc('tub', `<b class="tv-h" data-tubh></b><div class="tub"><div class="tb">${BOX_B}</div>${Array.from({ length: 7 }, () => `<div class="fly">${TICKET}</div>`).join('')}<div class="tf">${BOX_F}</div><div class="draw"><div class="draw-in"><div class="d-back">${TICKET}</div><div class="d-front"><small>${esc(D.winner)}</small><span>${who(0)}</span></div></div></div></div>${CONFETTI}`),
      sc('p-join', joinPh, 'mid') +
      sc('p-math', `<b class="ph-h" data-msay>7 + 8 = ?</b><div class="opts">${[14, 15, 16, 17].map(n => `<button type="button" tabindex="-1" class="opt" data-o="${n}">${n}</button>`).join('')}</div>`, 'mid') +
      sc('p-tk', `<b class="ph-h">${esc(D.yours)}</b><div class="hold" data-flick>${[0, 1, 2].map(() => `<div>${TICKET}</div>`).join('')}</div><p class="ph-say" data-fsay></p>`, 'mid') +
      sc('p-wait', `<b class="ph-h">${esc(D.waiting)}</b>`, 'mid') +
      sc('p-win', `<b class="ph-h">${esc(D.got)}</b><div class="prize r0"><b>${esc(D.prize[0])}</b><span>${esc(D.gift[0])}</span></div>`, 'mid'),
      HAND);
    const $ = q => stage.querySelector(q);
    const el = id => $(`[data-sc="${id}"]`);
    $('[data-sc="rule"] .tv-h').textContent = document.querySelector('#raffle .ld-chip').textContent;
    const hand = $('.hand');
    stage.addEventListener('click', e => {
      const o = e.target.closest('.opt');
      if (o) S.ans = o.dataset.o;
      if (e.target.closest('[data-flick]') && !S.flick && S.p >= 3 && S.p < 3.5) { S.flick = true; plays.find(g => g.sec.contains(stage)).go(1); } // 券飛出去，畫面跟著往下演
      update();
    });

    return p => {
      S.p = p;
      const i = Math.min(4, Math.floor(p)), t = p - i;
      const tvId = ['rule', 'math', 'count', 'tub', 'tub'][i];
      const drawn = i === 4 && t > 0.62;
      const phId = i === 0 ? 'p-join' : i === 1 ? 'p-math' : i === 2 || (i === 3 && t < 0.75) ? 'p-tk' : drawn ? 'p-win' : 'p-wait';
      stage.querySelectorAll('.sc').forEach(x => set(x, x.dataset.sc === tvId || x.dataset.sc === phId));
      if (i === 0) {
        el('rule').querySelectorAll('.rule > div').forEach((d, k) => pop(d, seg(t, 0.1 + k * 0.17, 0.32 + k * 0.17)));
        const b = el('p-join').querySelector('[data-join]'); cls(b, 'is-ok', t > 0.35); b.textContent = t > 0.35 ? D.joined : D.join;
      }
      const right = p >= 1.6 || (S.ans === '15' && p >= 1);
      if (i === 1) {
        $('[data-q]').textContent = t > 0.75 ? '15' : '?';
        cls($('.q'), 'is-ok', t > 0.75);
        el('math').querySelectorAll('.crowd .p').forEach((x, k) => pop(x, k === 4 ? (right ? 1 : 0) : seg(t, 0.25 + k * 0.1, 0.38 + k * 0.1)));
        el('p-math').querySelectorAll('.opt').forEach(o => { cls(o, 'is-ok', right && o.dataset.o === '15'); cls(o, 'is-no', !right && S.ans === o.dataset.o); });
        $('[data-msay]').textContent = right ? `+${fmt(D.points, { n: 100 })}` : S.ans ? D.wrong : '7 + 8 = ?';
      }
      if (i === 2) el('count').querySelectorAll('.cnt > div').forEach((d, k) => {
        const x = seg(t, 0.08, 0.5);
        d.querySelector('em').textContent = fmt(D.points, { n: Math.round(PTS[k] * out(x)) });
        pop(d.querySelector('.tk'), seg(t, 0.45 + k * 0.07, 0.6 + k * 0.07));
      });
      if (phId === 'p-tk') $('[data-fsay]').textContent = i === 3 ? `${D.flick} ↑` : '';
      if (phId === 'p-tk') el('p-tk').querySelectorAll('.hold > div').forEach((d, k) => {
        const inn = i === 2 ? back(seg(t, 0.5 + k * 0.08, 0.66 + k * 0.08)) : 1;
        const fly = i === 3 ? (S.flick ? 1 : out(seg(t, 0.15 + k * 0.12, 0.35 + k * 0.12))) : 0;
        d.style.opacity = inn > 0 ? 1 - seg(fly, 0.8, 1) : 0;
        d.style.transform = `translateY(${-fly * 420}%) rotate(${(k - 1) * 14}deg) scale(${inn})`;
      });
      if (i >= 3) {
        const shake = i === 4 && t < 0.35;
        $('[data-tubh]').textContent = i === 3 ? D.drop : drawn ? '' : D.draw;
        const n = (i === 4 ? t * 40 : 0);
        $('.tub').style.transform = shake && !calm ? `rotate(${Math.sin(n * 2.4) * 6}deg) translateY(${-Math.abs(Math.sin(n * 2.4)) * 6}%)` : '';
        stage.querySelectorAll('.fly').forEach((f, k) => {
          const x = i === 3 ? seg(t, 0.15 + k * 0.09, 0.4 + k * 0.09) : 1;
          const y = x < 0.6 ? 170 - out(x / 0.6) * 400 : -230 + Math.pow((x - 0.6) / 0.4, 2) * 270; // 從下面飛上來，再掉進箱子
          f.style.opacity = x > 0 && x < 1 ? 1 : 0;
          f.style.zIndex = x < 0.6 ? 4 : 1;
          f.style.transform = `translate(${(k % 2 ? 1 : -1) * (1 - x) * (60 + k * 22)}%, ${y}%) rotate(${(1 - x) * (k % 2 ? 160 : -160)}deg)`;
        });
        const u = i === 4 ? out(seg(t, 0.36, 0.55)) : 0, f = i === 4 ? seg(t, 0.52, 0.66) : 0;
        $('.draw').style.opacity = u > 0 ? 1 : 0;
        $('.draw').style.transform = `translateY(${(1 - u) * 95}%) scale(${0.4 + 0.6 * u})`;
        $('.draw-in').style.transform = `rotateY(${f * 180}deg)`;
        confetti(el('tub'), i === 4 ? seg(t, 0.6, 1) : 0);
      }
      const target = i === 1 && !right && t > 0.12 ? el('p-math').querySelector('[data-o="15"]') : i === 3 && t < 0.2 && !S.flick ? $('.hold') : null;
      point(stage, hand, target);
    };
  }

  /* ---------- 在哪裡玩、和誰玩：漫畫小劇場 ----------
   * 一個場合一頁，一頁三格：在哪裡（道具）→ 和誰（遊戲頭像講一句話）→ 大字喊出來。
   * 格子是多邊形裁切，寬畫面、直畫面各有幾種排法輪流用。座標都是舞台的百分比。 */
  const WIDE = [
    [[0, 0, 34, 0, 28, 100, 0, 100], [35.2, 0, 65, 0, 59, 100, 29.2, 100], [66.2, 0, 100, 0, 100, 100, 60.2, 100]],
    [[0, 0, 50, 0, 46.8, 46, 0, 54], [0, 56.6, 46.6, 48.6, 43, 100, 0, 100], [51.2, 0, 100, 0, 100, 100, 44.2, 100]],
    [[0, 0, 37, 0, 30, 100, 0, 100], [38.2, 0, 100, 0, 100, 38, 35, 46], [34.8, 48.6, 100, 40.6, 100, 100, 31.2, 100]],
  ];
  const TALL = [
    [[0, 0, 100, 0, 100, 27, 0, 32], [0, 34, 100, 29, 100, 58, 0, 63], [0, 65, 100, 60, 100, 100, 0, 100]],
    [[0, 0, 100, 0, 100, 32, 0, 27], [0, 29, 100, 34, 100, 63, 0, 58], [0, 60, 100, 65, 100, 100, 0, 100]],
  ];
  const TINT = [['#fde2d2', '#ffc628', '#ee7b6a'], ['#d3defa', '#fff4e8', '#7489e6'], ['#fbdcfd', '#d9f0e8', '#f3a4fb'], ['#d9f0e8', '#fde2d2', '#ffc628'], ['#ffeec0', '#fbdcfd', '#ee7b6a'], ['#d3defa', '#ffeec0', '#4fb59a']];
  function scenes(stage) {
    const L = window.WOOHOP.sceneLabels, A = window.LuckyArt;
    const actor = i => `<span class="act"><svg viewBox="4 4 56 56">${own(AVATARS[i % AVATARS.length].svg)}</svg></span>`;
    const tag = (a, b) => `<div class="co-tag"><small>${esc(a)}</small><b>${esc(b)}</b></div>`;
    const panel = (k, html, c) => `<div class="co-p k${k}" style="--c:${c}"><div class="co-in">${html}</div><svg class="co-line" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon vector-effect="non-scaling-stroke"/></svg></div>`;
    stage.innerHTML = window.WOOHOP.scenes.map(([art, , where, who, , say, shout, kind], i) => `<div class="co" hidden>${
      panel(0, `${tag(L[0], where)}<div class="co-art">${A[art]()}</div>`, TINT[i][0])}${
      panel(1, `${tag(L[1], who)}<div class="co-say">${esc(say).replace(/[^，、？！⋯]+[，、？！⋯]*/g, '<span>$&</span>')}</div><div class="co-cast">${[0, 1, 2].map(k => actor(i * 3 + k)).join('')}</div>`, TINT[i][1])}${
      panel(2, `<b class="co-shout" style="--u:${wide(shout)}">${esc(shout)}</b><div class="co-hero">${actor(i * 3 + 1)}</div>${[0, 1, 2, 3].map(k => `<i class="co-fly f${k}">${kind === 'bingo' ? A.ball([22, 7, 51, 69][k], k) : A.ticket(k)}</i>`).join('')}${CONFETTI}`, TINT[i][2])}</div>`).join('');
    const pages = [...stage.children], sec = stage.closest('.ld-play');
    let shape = '';
    const lay = () => {
      const tall = stage.clientWidth < stage.clientHeight * 1.15, now = tall ? 'tall' : 'wide';
      if (now === shape) return;
      shape = now;
      stage.classList.toggle('is-tall', tall);
      pages.forEach((pg, i) => { const set = tall ? TALL : WIDE; [...pg.children].forEach((el, k) => {
        const q = set[i % set.length][k], pt = [0, 2, 4, 6].map(j => [q[j], q[j + 1]]);
        el.style.clipPath = `polygon(${pt.map(([x, y]) => `${x}% ${y}%`).join(',')})`;
        el.querySelector('polygon').setAttribute('points', pt.map(v => v.join()).join(' '));
        // 內容放在斜邊以內最大的直框裡，字才不會被切到
        const xs = pt.map(v => v[0]), l = Math.max(xs[0], xs[3]), r = Math.min(xs[1], xs[2]), top = Math.max(pt[0][1], pt[1][1]), bot = Math.min(pt[2][1], pt[3][1]);
        const slantX = k === 2 && l - Math.min(xs[0], xs[3]) > 3 ? 3 : 0;
        const flat = (r - l) * stage.clientWidth > (bot - top) * stage.clientHeight * 1.7;
        el.style.setProperty('--rx', `${l + (r - l) * (flat ? 0.74 : 0.5)}%`); el.style.setProperty('--ry', `${top + (bot - top) * (flat ? 0.55 : 0.68)}%`);
        Object.assign(el.querySelector('.co-in').style, { left: `${l - slantX}%`, width: `${r - l + slantX}%`, top: `${top}%`, height: `${bot - top}%` });
      }); });
    };
    return p => {
      lay();
      const i = Math.min(pages.length - 1, Math.floor(p)), t = p - i;
      sec.style.setProperty('--tint', TINT[i][0]);
      pages.forEach((pg, k) => set(pg, k === i));
      const pg = pages[i], [a, b, c] = pg.children;
      const x0 = i ? out(seg(t, 0, 0.12)) : 1; // 第一頁一進來就看得到第一格
      const away = i < pages.length - 1 ? seg(t, 0.91, 1) : 0;
      pg.style.transform = away ? `translateX(${-away * away * 112}vw) rotate(${-away * 4}deg)` : '';
      a.style.transform = `translateX(${(1 - x0) * 105}vw)`;
      pop(a.querySelector('.co-art'), i ? seg(t, 0.07, 0.2) : 1);
      const xb = out(seg(t, 0.2, 0.32));
      b.style.transform = `translateY(${(1 - xb) * (i % 2 ? 130 : -130)}%)`;
      b.style.opacity = xb > 0 ? 1 : 0;
      b.querySelectorAll('.act').forEach((e, k) => { const y = seg(t, 0.28 + k * 0.05, 0.4 + k * 0.05); e.style.transform = `translateY(${(1 - back(y)) * 130}%)`; });
      pop(b.querySelector('.co-say'), seg(t, 0.4, 0.48));
      const xc = seg(t, 0.56, 0.66);
      c.style.opacity = seg(xc, 0, 0.3);
      c.style.transform = `scale(${2 - out(xc)})`;
      pop(c.querySelector('.co-shout'), seg(t, 0.64, 0.74));
      c.querySelector('.co-hero').style.transform = `translateY(${(1 - back(seg(t, 0.62, 0.76))) * 120}%)`;
      c.querySelectorAll('.co-fly').forEach((e, k) => pop(e, seg(t, 0.68 + k * 0.02, 0.78 + k * 0.02)));
      confetti(c, seg(t, 0.66, 1));
    };
  }

  /* 三件怕的事、三步驟、小遊戲分鏡：整列進到畫面裡就演，停著不滑也會一列接一列演完；退回畫面底下就復原，再滑下來會重演 */
  if (!calm) {
    const waits = [...document.querySelectorAll('.ld-fear, .gx-way, .ld-how, .ld-minis')];
    waits.forEach(el => el.classList.add('is-wait'));
    let q = 0, next = 0, timer = 0;
    const look = () => {
      q = 0;
      const vh = innerHeight, bottom = scrollY + vh >= document.documentElement.scrollHeight - 4;
      waits.forEach(el => {
        const r = el.getBoundingClientRect(), wait = el.classList.contains('is-wait');
        if (wait && (r.bottom < vh - 4 || r.top < vh * 0.72 || bottom)) {
          const now = performance.now();
          if (el.matches('.ld-fear, .gx-way') && r.bottom > 0) { // 同時看得到好幾列：隔 0.35 秒演一列
            if (now < next) { clearTimeout(timer); timer = setTimeout(look, next - now + 5); return; }
            next = now + 350;
          }
          el.classList.remove('is-wait');
        } else if (!wait && r.top > vh) el.classList.add('is-wait');
      });
    };
    const ask = () => { if (!q) q = requestAnimationFrame(look); };
    addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); look();
  }

  /* 主圖：開三顆球、亮三格，連成線就全部跳起來，再重來 */
  (() => {
    const h = document.querySelector('[data-lart="hero"]');
    if (calm || !h) return;
    h.classList.add('is-live');
    const cs = [...h.querySelectorAll('.hc')], ball = h.querySelector('.h-ball'), num = h.querySelector('.h-num');
    let k = 0, seen = true;
    new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(h);
    const lit = n => cs.forEach((c, i) => { const m = i % 9; c.classList.toggle('on', m > 2 && m < 3 + n); });
    const step = () => {
      if (!seen || document.hidden) return;
      const s = k++ % 5;
      h.classList.toggle('is-win', s === 3);
      if (s > 2) return; // 3 = 連線慶祝，4 = 停一下
      num.textContent = [22, 51, 7][s];
      ball.classList.remove('go'); void ball.getBoundingClientRect(); ball.classList.add('go');
      lit(s); setTimeout(() => lit(s + 1), 560); // 球停下來才蓋章
    };
    step(); setInterval(step, 1300);
  })();

  function point(stage, hand, target) {
    if (!target || target.closest('[hidden]')) { hand.style.opacity = 0; return; }
    const a = stage.getBoundingClientRect(), b = target.getBoundingClientRect();
    hand.style.opacity = 1;
    hand.style.left = `${b.left - a.left + b.width / 2}px`;
    hand.style.top = `${b.top - a.top + b.height * 0.55}px`;
  }

  // 停格：每一次停下來的進度。要讓人點的地方停在「等你點」的那一刻
  const STOPS = {
    bingo: [0.95, 1.95, 2.6, 5.5, 7.97], // 進場／獎品、發卡／等你蓋章／特殊球、聽牌到狂點／賓果、頒獎
    raffle: [0.95, 1.5, 2.95, 3.12, 4.97], // 規則／等你答題／換券／等你丟／開獎
    scenes: (window.WOOHOP.scenes || []).map((_, i) => i + 0.9), ...X?.stops,
  };
  const CAP = { bingo: [0, 1, 2, 3, 3, 3, 4, 4] }; // 賓果的畫面有八段，濃縮成五幕：每段畫面屬於第幾幕
  const SPEED = { bingo: 0.65, raffle: 0.5, scenes: 0.42, ...X?.speed }; // 每秒走幾幕
  document.documentElement.classList.add('ld-on');
  const more = X?.make({ D, own, esc, fmt, seg, out, back, face, who, set, cls, pop, sc, frame, cut, drawCut, joinTv, joinPh, drawJoin, point, confetti, CONFETTI, HAND, wide, update: () => update(), go: (stage, d) => plays.find(g => g.sec.contains(stage)).go(d) });
  const plays = [...document.querySelectorAll('.ld-play')].map(sec => {
    const id = sec.dataset.play, stops = STOPS[id], m = stops.length;
    sec.style.setProperty('--m', m);
    const marks = stops.map((_, k) => { const e = document.createElement('i'); e.className = 'ld-mark'; e.style.setProperty('--k', k); sec.append(e); return e; });
    const g = {
      sec, id, stops, marks, n: Math.ceil(stops[m - 1]), p: 0, to: 0, at: 0,
      caps: [...sec.querySelectorAll('.ld-steps > li')], dots: [...sec.querySelectorAll('.ld-dots i')],
      draw: ({ bingo, raffle, scenes, ...more })[id](sec.querySelector('.ld-stage')), seen: false, end: false,
      // 走到下一格／上一格；走出頭尾就離開這一段
      go(d) {
        const k = g.at + d, y = scrollY + (k < 0 ? sec.getBoundingClientRect().top - innerHeight * 0.6 : k >= m ? sec.getBoundingClientRect().bottom - 60 : marks[k].getBoundingClientRect().top);
        scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' });
      },
    };
    sec.ldShow = p => { g.p = g.to = p; paint(g); }; // 檢查用：直接畫某個進度
    sec.querySelector('.ld-next').addEventListener('click', () => g.go(1));
    return g;
  });
  function paint(g) {
    const p = Math.min(g.p, g.n - 0.001), i = CAP[g.id] ? CAP[g.id][Math.floor(p)] : Math.floor(p); // 第幾幕：標題和下面的短線一起換
    g.caps.forEach((c, k) => { cls(c, 'on', k === i); });
    g.dots.forEach((d, k) => cls(d, 'on', k <= i));
    g.draw(p);
    if (!g.seen && p > 0.5) { g.seen = true; track(`${EV}_play_start`, { game: g.id }); }
    if (!g.end && p > g.n - 0.4) { g.end = true; track(`${EV}_play_end`, { game: g.id }); }
  }
  let last = 0, running = 0;
  function tick(now) {
    const dt = Math.max(0, Math.min(50, now - last)) / 1000; // 第一格的時間戳可能比 last 早，不能變負的
    last = now;
    let more = false;
    plays.forEach(g => {
      if (g.p === g.to) return;
      const d = g.to - g.p, far = g.stops.some(s => s > g.p + 0.01 && s < g.to) ? 1.7 : 1; // 落後超過一格才加速追上
      const step = SPEED[g.id] * dt * (d < 0 ? 3 : far);
      g.p = Math.abs(d) <= step ? g.to : g.p + Math.sign(d) * step;
      paint(g); more = more || g.p !== g.to;
    });
    running = more ? requestAnimationFrame(tick) : 0;
  }
  function update(force = true) {
    const vh = innerHeight;
    plays.forEach(g => {
      const r = g.sec.getBoundingClientRect();
      if (!r.height) return;
      const step = (r.height - g.sec.firstElementChild.offsetHeight) / (g.stops.length - 1);
      g.at = Math.max(0, Math.min(g.stops.length - 1, Math.round(-r.top / step)));
      g.to = r.top > vh * 0.3 ? 0 : g.stops[g.at];
      const off = r.top > vh || r.bottom < 0;
      const jump = (off || calm) && g.p !== g.to;
      if (jump) g.p = g.to; // 不在畫面上就直接到位
      if (jump || !g.drawn || (force && !off)) { g.drawn = true; paint(g); }
    });
    if (!running && plays.some(g => g.p !== g.to)) { last = performance.now(); running = requestAnimationFrame(tick); }
  }
  /* 滾輪、觸控板：一次手勢走一格。慣性還沒停之前不再走；一直轉的話每 0.8 秒走一格 */
  let wheelAt = 0, stepAt = 0, acc = 0, lastAbs = 0, anyAt = 0, inside = null;
  addEventListener('wheel', e => {
    if (e.ctrlKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const g = plays.find(x => { const r = x.sec.getBoundingClientRect(); return r.top <= 2 && r.bottom >= innerHeight - 2; });
    const d = Math.sign(e.deltaY), now = performance.now(), rolling = now - anyAt < 400;
    anyAt = now;
    if (!g) { inside = null; return; }
    if (g !== inside) { // 一路滾進來的：先停在第一幕（往回滾就是最後一幕），剩下的力道不算
      inside = g;
      if (rolling) { e.preventDefault(); stepAt = wheelAt = now; acc = 0; lastAbs = Math.abs(e.deltaY); scrollTo({ top: scrollY + g.marks[d > 0 ? 0 : g.stops.length - 1].getBoundingClientRect().top, behavior: 'smooth' }); return; }
    }
    if ((d < 0 && g.at === 0) || (d > 0 && g.at === g.stops.length - 1)) { if (now - stepAt > 700) return; e.preventDefault(); return; } // 頭尾放行，照平常捲出去
    e.preventDefault();
    const size = Math.abs(e.deltaY) * (e.deltaMode ? 33 : 1);
    if (now - wheelAt > 180 || Math.sign(acc) !== d) { acc = 0; lastAbs = 0; }
    const push = size > lastAbs * 1.4 || size >= 90; // 慣性只會越來越小；變大或整格滾輪才算新的一下
    wheelAt = now; lastAbs = size; acc += d * size;
    if (Math.abs(acc) < 24 || now - stepAt < 800 || (stepAt && now - stepAt < 1600 && !push)) return;
    stepAt = now; acc = 0; g.go(d);
  }, { passive: false });
  let wait = 0;
  const ask = () => { if (!wait) wait = requestAnimationFrame(() => { wait = 0; update(false); }); };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', () => update());
  update();
})();
