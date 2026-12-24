/*
 * 交換禮物專頁的三段試玩：注音猜禮物、拍賣會、禮物爭奪戰。
 * 捲動、停格、滾輪都用 lucky-draw.js 的引擎；這裡只畫三款遊戲的畫面，每一幕都是「進度 p 的函式」。
 * 要排在 lucky-draw.js 前面載入。
 */
window.LdGames = {
  // 停格：要讓人點的地方停在「等你點」的那一刻
  stops: { zhuyin: [0.95, 1.5, 2.96, 3.95, 4.97], auction: [0.95, 1.95, 2.5, 3.62, 4.97], steal: [0.55, 1.95, 2.45, 3.95, 4.97] },
  speed: { zhuyin: 0.5, auction: 0.5, steal: 0.5 },
  make({ D, own, esc, fmt, seg, out, back, face, who, set, cls, pop, sc, frame, joinTv, joinPh, drawJoin, point, confetti, CONFETTI, HAND, go, update, wide }) {
    const L = window.LuckyArt;
    const A = { giftBox: (...a) => own(L.giftBox(...a)), cardArt: k => own(L.cardArt(k)), gavel: () => own(L.gavel()) }; // 同一頁重複放，裁切 id 要各自不同
    const by = (t, i) => fmt(t, { name: i ? D.names[i - 1] : D.you });
    const show = (stage, ...ids) => stage.querySelectorAll('.sc').forEach(x => set(x, ids.includes(x.dataset.sc)));
    const open = (el, x) => el.style.setProperty('--o', x);
    const flip = (el, x) => { el.style.transform = `rotateY(${x < 0.5 ? x * 180 : (x - 1) * 180}deg)`; cls(el, 'is-up', x >= 0.5); };
    // 題目方塊：[答案的字, 方塊上的字]，_ 是空格子、' ' 是字跟字的間隔（手機上換行）。字多的語言（字首＋空格）照格數縮小
    const tiles = (w, c = '') => {
      const xl = c.includes('xl'), n = xl ? w.reduce((x, a) => x + (a[1] === ' ' ? 0.5 : 1), 0) : Math.max(...w.map(a => a[1]).join('').split(' ').map(x => x.length));
      const tw = Math.min(xl ? 16 : 21, 86 / n / 1.13);
      return `<div class="zts ${c}" style="--tw:${tw.toFixed(2)}cqw">${w.map(([a, b]) => (b === ' ' ? '<i class="zsp"></i>' : `<span class="zt${b === '_' ? ' is-blank' : ''}"><i class="zt-q">?</i><i class="zt-z">${b === '_' ? '' : esc(b)}</i><i class="zt-w">${b === '_' || b === a ? '' : `<small>${esc(b)}</small>`}${esc(a)}</i></span>`)).join('')}</div>`;
    };
    // 大字照字數縮小（外語）：最大 m cqw，整串不超過 w cqw。中文字少，都維持最大
    const fit = (t, m, w) => `font-size:${Math.min(m, w / wide(t)).toFixed(2)}cqw`;
    const card = (k, c = '') => `<div class="gc g${k} ${c}"><i class="gc-back"></i><b style="--u:${wide(D.cards[k])}">${esc(D.cards[k])}</b><span>${A.cardArt(k)}</span></div>`;
    const ringTimer = n => `<div class="tm"><b>${n}</b></div>`;
    const setRing = (el, x, n) => { el.style.setProperty('--x', x); el.firstElementChild.textContent = n; };
    const slam = (el, x) => { el.style.opacity = seg(x, 0, 0.3); el.style.transform = `scale(${2.4 - 1.4 * out(x)}) rotate(${(1 - out(x)) * -14}deg)`; };

    function zhuyin(stage) {
      const S = { open: false };
      stage.innerHTML = frame(
        sc('fill', `<b class="tv-h">${esc(D.filled)}</b><div class="crowd done big"${Math.max(...D.names.map(n => +wide(n))) > 2.7 ? ' style="--cf:3.5cqw"' : ''}>${[1, 2, 3, 4, 5, 0].map(i => `<span class="p">${who(i)}${i ? '' : `<em class="hostag">${esc(D.host)}</em>`}</span>`).join('')}</div><b class="tv-tag" data-all>${esc(D.allIn)}</b>`, 'mid') +
        sc('ring', `<div class="rg">${[0, 1, 2, 3, 4, 5].map(i => `<span class="rg-p">${who(i)}</span>`).join('')}${[0, 1, 2, 3, 4, 5].map(() => '<i class="rg-c">?</i>').join('')}</div>`) +
        sc('prep', `<b class="tv-h" data-prep></b><div class="opt-row" style="--of:${Math.min(5, 82 / (D.options.reduce((n, o) => n + +wide(o), 0) + 5.8)).toFixed(2)}cqw">${D.options.map((o, k) => `<span class="say${k === 1 ? ' is-ok' : ''}">${esc(o)}</span>`).join('')}</div><div class="gift-l">${A.giftBox('blue', '', 'cup')}</div>`, 'mid') +
        sc('show', `<b class="tv-h" style="${fit(D.show, 6, 88)}" data-sh>${esc(D.show)}</b>${tiles(D.word2, 'xl is-z')}<b class="tv-tag" data-hint>${esc(D.hint)}</b><div class="give"><div>${who(0)}<small>${esc(D.from)}</small></div><div class="give-g">${A.giftBox('blue')}</div><div>${who(1)}<small>${esc(D.to)}</small></div></div><button type="button" tabindex="-1" class="pb tvb" data-rev>${esc(D.reveal)}</button>${CONFETTI}`, 'mid'),
        sc('p-ask', `<b class="ph-h">${esc(D.want)}</b><div class="inp" data-inp></div><small class="ph-s" data-auto>${esc(D.auto)}</small>${tiles(D.word1, 'is-z')}<span class="pb is-ok" data-sent>${esc(D.sent)}</span>`, 'mid') +
        sc('p-task', `<b class="ph-h">${esc(D.yourTask)}</b>${tiles(D.word2)}<div class="task" data-task><b>${esc(D.hint)}</b><small>${esc(D.budget)}</small><small>${esc(D.whose)}</small></div><button type="button" tabindex="-1" class="pb" data-open>${esc(D.open)}</button>`, 'mid'),
        `<div class="folks">${[2, 3, 4].map((i, k) => `<div class="fk"><span class="say">${esc(D.shout[k])}</span>${face(i)}</div>`).join('')}</div>${HAND}`);
      const $ = q => stage.querySelector(q), el = id => $(`[data-sc="${id}"]`), hand = $('.hand');
      const ringP = [...stage.querySelectorAll('.rg-p')], ringC = [...stage.querySelectorAll('.rg-c')];
      const spot = k => { const a = (k / 6) * Math.PI * 2 - Math.PI / 2; return [48 + Math.cos(a) * 36, 50 + Math.sin(a) * 33]; };
      ringP.forEach((e, k) => { const [x, y] = spot(k); e.style.left = `${x}%`; e.style.top = `${y}%`; });
      let P = 0;
      stage.addEventListener('click', e => {
        if (e.target.closest('[data-sc="p-task"]') && P < 2) S.open = true;
        if (e.target.closest('[data-rev]') && P < 4) go(stage, 1);
        update();
      });
      return p => {
        P = p;
        const i = Math.min(4, Math.floor(p)), t = p - i;
        show(stage, ['fill', 'ring', 'prep', 'show', 'show'][i], i === 0 ? 'p-ask' : i < 3 ? 'p-task' : '');
        cls(stage, 'is-folks', i >= 3);
        if (i === 0) {
          el('fill').querySelectorAll('.p').forEach((x, k) => pop(x, k === 5 ? seg(t, 0.78, 0.86) : seg(t, 0.05 + k * 0.12, 0.16 + k * 0.12)));
          pop($('[data-all]'), seg(t, 0.86, 0.95));
          const w = D.word1.map(x => x[0]), n = Math.round(seg(t, 0.1, 0.36) * w.length);
          $('[data-inp]').textContent = w.slice(0, n).join('');
          cls($('[data-inp]'), 'is-type', t < 0.7);
          $('[data-auto]').style.opacity = seg(t, 0.38, 0.44);
          el('p-ask').querySelectorAll('.zt').forEach((x, k) => pop(x, seg(t, 0.42 + k * 0.08, 0.54 + k * 0.08)));
          pop($('[data-sent]'), seg(t, 0.72, 0.82));
        }
        if (i === 1) {
          const m = out(seg(t, 0.1, 0.45));
          ringC.forEach((c, k) => {
            const [x, y] = spot(k + 1.5 * m * 2 / 3), b = Math.sin(m * Math.PI) * 9;
            c.style.left = `${x + (50 - x) * b / 30}%`; c.style.top = `${y + (47 - y) * b / 30}%`; c.style.transform = `rotate(${m * 360}deg)`;
          });
        }
        const up = S.open || p >= 1.6;
        if (i === 1 || i === 2) {
          el('p-task').querySelectorAll('.zt').forEach((x, k) => flip(x, up ? (S.open || i === 2 ? 1 : seg(t, 0.6 + k * 0.08, 0.72 + k * 0.08)) : 0));
          $('[data-task]').style.opacity = S.open || i === 2 ? 1 : seg(t, 0.8, 0.9);
          cls($('[data-open]'), 'is-gone', up);
        }
        if (i === 2) {
          const drop = seg(t, 0.5, 0.68), shut = out(seg(t, 0.72, 0.84));
          $('[data-prep]').textContent = t > 0.84 ? D.wrap : D.guess;
          el('prep').querySelectorAll('.say').forEach((x, k) => { pop(x, seg(t, 0.05 + k * 0.1, 0.17 + k * 0.1)); if (k !== 1 && t > 0.4) x.style.opacity = 1 - 0.7 * seg(t, 0.4, 0.46); cls(x, 'on', k === 1 && t > 0.42); });
          const g = $('.gift-l');
          open(g, 1 - shut);
          g.style.setProperty('--in', 1 - drop); // 東西從上面掉進盒子
          g.style.setProperty('--vis', drop > 0 ? 1 : 0);
          g.style.transform = t > 0.84 ? `scale(${1 + Math.sin(seg(t, 0.84, 0.94) * Math.PI) * 0.09})` : '';
        }
        if (i >= 3) {
          const r = i === 4;
          pop($('[data-sh]'), r ? 1 : seg(t, 0.04, 0.16));
          el('show').querySelectorAll('.zt').forEach((x, k) => { if (r) flip(x, seg(t, 0.05 + k * 0.08, 0.2 + k * 0.08)); else { cls(x, 'is-up', false); pop(x, seg(t, 0.12 + k * 0.08, 0.26 + k * 0.08)); } x.style.opacity = r ? 1 : x.style.opacity; });
          set($('[data-hint]'), !r); set($('.give'), r); set($('[data-rev]'), !r); $('[data-sh]').style.visibility = r ? 'hidden' : '';
          pop($('[data-hint]'), seg(t, 0.4, 0.5));
          pop($('[data-rev]'), seg(t, 0.84, 0.92));
          stage.querySelectorAll('.fk').forEach((x, k) => { pop(x.firstElementChild, r ? 1 : seg(t, 0.46 + k * 0.12, 0.56 + k * 0.12)); if (r && k < 2) x.firstElementChild.style.opacity = 0.35; cls(x, 'is-win', r && k === 2 && t > 0.3); });
          if (r) {
            pop($('.give'), seg(t, 0.36, 0.48));
            $('.give-g').style.translate = `${(out(seg(t, 0.52, 0.8)) - 0.5) * 20}cqw`;
          }
          confetti(el('show'), r ? seg(t, 0.42, 1) : 0);
        }
        point(stage, hand, i === 1 && !up && t > 0.42 ? $('[data-open]') : i === 3 && t > 0.92 ? $('[data-rev]') : null);
      };
    }

    function auction(stage) {
      const S = { add: 0, n: 0, all: false, card: -1 };
      const lot = () => `<div class="lot"><div class="gift-l">${A.giftBox('red', '2', 'donut')}</div></div>`;
      const NUM = [62, 98];
      // 同價時的輪盤：配色、指針跟遊戲（apps/gift 的 spinWheel）一樣，停在「抽牌比大小」
      const wheel = () => {
        const xy = (r, d) => { const a = (d - 90) * Math.PI / 180; return `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`; };
        return `<div class="wh"><svg class="wh-d" viewBox="-104 -104 208 208" aria-hidden="true">${D.duels.map((n, k) => `<path d="M0 0L${xy(100, k * 120)}A100 100 0 0 1 ${xy(100, k * 120 + 120)}Z" fill="${['#d9473a', '#3fa37f', '#ffc628'][k]}" stroke="#22222c" stroke-width="3"/><text transform="rotate(${k * 120 + 60}) translate(0 -58)" text-anchor="middle" dominant-baseline="middle" font-size="${Math.min(19, 100 / wide(n)).toFixed(1)}" font-weight="900" fill="${k < 2 ? '#fff' : '#22222c'}">${esc(n)}</text>`).join('')}<circle r="100" fill="none" stroke="#22222c" stroke-width="5"/>${Array.from({ length: 16 }, (_, b) => `<circle transform="translate(${xy(92, b * 22.5)})" r="3.4" fill="${b % 2 ? '#fff' : '#ffe58a'}" stroke="#22222c" stroke-width="1.2"/>`).join('')}</svg><svg class="wh-p" viewBox="0 0 40 46" aria-hidden="true"><path d="M8 4h24l-12 38z" fill="#d9473a" stroke="#22222c" stroke-width="3" stroke-linejoin="round"/></svg><svg class="wh-s" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2l5 12 13 1-10 9 3 13-11-7-11 7 3-13-10-9 13-1z" fill="#ffc628" stroke="#22222c" stroke-width="2.5" stroke-linejoin="round"/></svg><b class="wh-r" style="--u:${wide(fmt(D.picked, { game: D.duels[1] }))}">${esc(fmt(D.picked, { game: D.duels[1] }))}</b></div>`;
      };
      stage.innerHTML = frame(
        sc('join', joinTv('')) +
        sc('intro', `<div class="lotrow">${lot()}<div class="lot-t"><b class="tv-tag">${esc(D.anon)}</b><b class="quote" style="${fit(D.clue, 8.4, 64)}" data-clue></b><p data-who>${esc(D.who)}</p></div></div>`) +
        sc('bid', `<div class="lotrow">${lot()}<div class="lot-t"><small>${esc(D.price)}</small><b class="price" style="${fit(D.money, 12, 54)}" data-price></b><small data-n></small>${ringTimer(15)}</div></div>`) +
        sc('tie', `<div class="lotrow duel-r"><div class="duel-l"><div class="gift-l">${A.giftBox('red', '2', 'donut')}</div><b class="tv-h" style="${fit(D.duel, 6, 42)}">${esc(D.duel)}</b>${[0, 2].map(i => `<span class="p">${who(i)}</span>`).join('')}<small style="${fit(fmt(D.both, { price: D.money }), 4, 37)}">${esc(fmt(D.both, { price: D.money }))}</small></div>${wheel()}</div>`) +
        sc('duel', `<b class="tv-tag">${esc(D.duels[1])}</b><div class="dcs">${[0, 1, 2, 3, 4].map(k => `<div class="nc" data-c="${k}"><i>?</i><b></b><span class="p"></span></div>`).join('')}</div><b class="tv-h" data-dw></b>`, 'mid') +
        sc('sold', `<b class="stamp">${esc(D.sold)}</b><div class="gavel">${A.gavel()}</div><div class="gift-l">${A.giftBox('red', '2', 'donut')}</div><div class="fromto"><span class="p">${who(3)}<small>${esc(D.brought)}</small></span><i>→</i><span class="p on">${who(0)}</span></div>${CONFETTI}`, 'mid'),
        sc('p-join', joinPh, 'mid') +
        sc('p-money', `<b class="ph-h">${esc(D.each)}</b><b class="money" style="${fit(D.money, 20, 90)}">${esc(D.money)}</b><p class="ph-s" data-wait>${esc(D.waiting)}</p>`, 'mid') +
        sc('p-bid', `<small class="ph-s">${esc(D.yourMoney)} ${esc(D.money)}</small><b class="price" style="${fit(D.money, 17, 84)}" data-pp></b><p class="ph-say" data-top></p><div class="bb"><button type="button" tabindex="-1" class="pb" data-add="50">+50</button><button type="button" tabindex="-1" class="pb" data-add="100">+100</button><button type="button" tabindex="-1" class="pb all" data-all>${esc(D.all)}</button></div>`, 'mid') +
        sc('p-tie', `<b class="ph-h">${esc(D.duel)}</b>${wheel()}`, 'mid') +
        sc('p-pick', `<b class="ph-h" data-pk></b><div class="ncs">${[0, 1, 2, 3, 4].map(k => `<button type="button" tabindex="-1" class="nc" data-k="${k}"><i>?</i><b>98</b></button>`).join('')}</div>`, 'mid') +
        sc('p-win', `<b class="ph-h">${esc(D.got)}</b><div class="gift-l">${A.giftBox('red', '2', 'donut')}</div>`, 'mid'), HAND);
      const $ = q => stage.querySelector(q), el = id => $(`[data-sc="${id}"]`), hand = $('.hand');
      const jt = $('[data-sc="join"] .tv-h'); jt.textContent = document.querySelector('#auction .ld-chip').textContent; jt.style.cssText = fit(jt.textContent, 6.6, /[\u3040-\uffff]/.test(jt.textContent) ? 47 : 54);
      if (Math.max(...D.names.map(n => +wide(n))) > 2.7) stage.style.setProperty('--jf', '3.3cqw');
      let P = 0;
      stage.addEventListener('click', e => {
        const a = e.target.closest('[data-add]'), k = e.target.closest('[data-k]');
        if (P >= 2 && P < 2.6) {
          if (a && !S.all) { S.add = Math.min(550, S.add + +a.dataset.add); S.n++; }
          if (e.target.closest('[data-all]') && !S.all) { S.all = true; S.n++; go(stage, 1); }
        }
        if (k && +k.dataset.k && P >= 3 && P < 3.72 && S.card < 0) S.card = +k.dataset.k;
        update();
      });
      return p => {
        P = p;
        const i = Math.min(4, Math.floor(p)), t = p - i;
        show(stage, i === 3 ? (t < 0.5 ? 'tie' : 'duel') : ['join', 'intro', 'bid', '', 'sold'][i], i === 0 ? (t < 0.72 ? 'p-join' : 'p-money') : i === 1 ? 'p-money' : i === 2 ? 'p-bid' : i === 3 ? (t < 0.5 ? 'p-tie' : 'p-pick') : 'p-win');
        if (i === 0) { drawJoin(el('join'), el('p-join'), t, 0.1); pop($('.money'), seg(t, 0.74, 0.86)); }
        $('[data-wait]').style.opacity = i === 1 ? 1 : 0;
        if (i === 1) {
          $('.money').style.opacity = $('.money').style.transform = '';
          pop(el('intro').querySelector('.gift-l'), seg(t, 0.03, 0.2)); pop(el('intro').querySelector('.tv-tag'), seg(t, 0.2, 0.3));
          const c = [...D.clue]; $('[data-clue]').textContent = c.slice(0, Math.round(seg(t, 0.32, 0.66) * c.length)).join('') || '\u00a0';
          pop($('[data-who]'), seg(t, 0.75, 0.88));
          el('intro').querySelector('.gift-l').style.rotate = `${Math.sin(seg(t, 0.75, 0.95) * Math.PI * 4) * 5}deg`;
        }
        if (i === 2) {
          const all = S.all || p >= 2.62;
          const steps = [[2.06, 100], [2.18, 200], [2.3, 350], [2.42, 450]].filter(x => p >= x[0]);
          const price = all ? 1000 : (steps.length ? steps[steps.length - 1][1] : 0) + S.add;
          const txt = fmt(D.yuan, { n: price.toLocaleString(document.documentElement.lang) });
          $('[data-price]').textContent = $('[data-pp]').textContent = txt;
          const tied = all && p >= 2.84; // 阿豪也全押 → 同價
          $('[data-n]').textContent = tied ? fmt(D.tieCount, { n: 2 }) : fmt(D.bids, { n: steps.length + S.n + (all && !S.all ? 1 : 0) });
          cls($('[data-n]'), 'is-hot', tied);
          $('[data-top]').textContent = tied ? D.tied : all || S.add ? D.top : '';
          cls($('[data-all]'), 'is-down', all);
          setRing(el('bid').querySelector('.tm'), all ? 1 - seg(p, 2.66, 3) * 0.3 : 1 - (t * 8 % 1) * 0.35, all ? 15 - Math.round(seg(p, 2.66, 3) * 4) : 15 - Math.floor((t * 8 % 1) * 4));
        }
        if (i === 3 && t < 0.5) {
          pop(el('tie').querySelector('.tv-h'), seg(t, 0, 0.06));
          el('tie').querySelectorAll('.p').forEach((x, k) => pop(x, seg(t, 0.03 + k * 0.03, 0.1 + k * 0.03)));
          const turn = (360 * 5 - 180) * (1 - Math.pow(1 - seg(t, 0.04, 0.34), 3.2));
          stage.querySelectorAll('.wh-d').forEach(w => { w.style.transform = `rotate(${turn}deg)`; });
          stage.querySelectorAll('.wh-r').forEach(r => pop(r, seg(t, 0.35, 0.41)));
        }
        if (i === 3 && t >= 0.5) {
          // 每人挑一張蓋著的牌，都選好才一起翻；阿豪先拿走第一張，沒點就幫忙選第三張
          const mine = S.card >= 0 || t > 0.7, k0 = S.card < 0 ? 2 : S.card, his = 0, all = seg(t, 0.78, 0.86), won = t > 0.87;
          el('p-pick').querySelectorAll('.nc').forEach((c, k) => { flip(c, k === k0 && mine ? all : 0); cls(c, 'is-mine', mine && k === k0); cls(c, 'is-off', (mine && k !== k0) || (k === his && t > 0.58)); });
          $('[data-pk]').textContent = won ? D.youWin : mine ? D.cardDone : D.pickCard;
          el('duel').querySelectorAll('.nc').forEach((c, k) => {
            const owner = k === his && t > 0.58 ? 2 : k === k0 && mine ? 0 : -1;
            const tag = c.querySelector('.p'), key = String(owner);
            if (tag.dataset.o !== key) { tag.dataset.o = key; tag.innerHTML = owner < 0 ? '' : who(owner); }
            c.querySelector('b').textContent = NUM[owner === 0 ? 1 : 0];
            cls(c, 'is-taken', owner >= 0); flip(c, owner >= 0 ? all : 0); cls(c, 'is-win', won && owner === 0);
          });
          $('[data-dw]').textContent = won ? D.youWin : '\u00a0';
        }
        if (i === 4) {
          const hit = seg(t, 0.04, 0.16), g = $('.gavel');
          g.style.transform = `rotate(${hit < 1 ? 62 - 92 * hit * hit : -30 + Math.sin(seg(t, 0.16, 0.3) * Math.PI) * 26}deg)`;
          g.style.opacity = 1 - seg(t, 0.34, 0.42);
          slam($('.stamp'), seg(t, 0.14, 0.24));
          const o = out(seg(t, 0.46, 0.64));
          stage.querySelectorAll('[data-sc="sold"] .gift-l, [data-sc="p-win"] .gift-l').forEach(x => open(x, o));
          pop($('.fromto'), seg(t, 0.64, 0.76));
          confetti(el('sold'), seg(t, 0.5, 1));
        }
        point(stage, hand, i === 2 && !S.all && t > 0.44 && t < 0.6 ? $('[data-all]') : i === 3 && t > 0.55 && t < 0.7 && S.card < 0 ? stage.querySelector('[data-k="1"]') : null);
      };
    }

    function steal(stage) {
      const S = { flip: false, grab: false };
      const bear = () => `<div class="gift-l">${A.giftBox('green', '6', 'bear')}</div>`;
      const big = (id, k, text) => sc(id, `<div class="slam">${card(k, 'is-up')}</div><b class="banner">${esc(text)}</b>`, 'mid dimmed');
      stage.innerHTML = frame(
        sc('deal', `<b class="tv-h" style="${fit(D.deal, 6, 88)}">${esc(D.deal)}</b><div class="deck">${[0, 1, 2, 3, 4, 5].map(k => card(k, 'is-up')).join('')}</div>`, 'mid') +
        sc('draw', `<b class="tv-h">${esc(by(D.drew, 2))}</b>${bear()}<b class="tv-tag" data-un>${esc(D.unbox)}</b>`, 'mid') +
        sc('any', `<b class="tv-h">${esc(D.anyone)}</b><div class="anyrow"><span class="p">${who(2)}</span>${bear()}${ringTimer(10)}</div>`, 'mid') +
        big('s-grab', 0, D.you) + big('s-shield', 3, by(D.blocked, 2)) + big('s-mix', 5, by(D.swapped, 5)) +
        sc('swap', `<b class="tv-h">${esc(D.last)}</b><div class="swp">${[2, 0].map((i, k) => `<div class="swp-p">${who(i)}<div class="gift-l">${k ? A.giftBox('pink', '3') : A.giftBox('green', '6', 'bear')}</div></div>`).join('')}</div>${CONFETTI}`, 'mid'),
        sc('p-card', `<b class="ph-h">${esc(D.yourCard)}</b><button type="button" tabindex="-1" class="cardbtn" data-flip>${card(0)}</button><p class="ph-s" data-sec></p>`, 'mid') +
        sc('p-grab', `<b class="ph-h">${esc(D.anyone)}</b><button type="button" tabindex="-1" class="tapbtn" style="--u:${wide(D.grab)}" data-grab>${esc(D.grab)}</button><b class="ph-n" data-pn></b>`, 'mid') +
        sc('p-win', `<b class="ph-h">${esc(D.yours)}</b><div class="gift-l">${A.giftBox('green', '6', 'bear')}</div>`, 'mid'), HAND);
      const $ = q => stage.querySelector(q), el = id => $(`[data-sc="${id}"]`), hand = $('.hand');
      const pc = $('[data-flip] .gc');
      let P = 0;
      stage.addEventListener('click', e => {
        if (e.target.closest('[data-flip]') && P < 1) S.flip = true;
        if (e.target.closest('[data-grab]') && P >= 2 && P < 2.6 && !S.grab) { S.grab = true; go(stage, 1); }
        update();
      });
      return p => {
        P = p;
        const i = Math.min(4, Math.floor(p)), t = p - i;
        const hit = S.grab ? p >= 2.47 : p >= 2.6;
        show(stage, i === 0 ? 'deal' : i === 1 ? 'draw' : i === 2 ? (hit ? 's-grab' : 'any') : i === 3 ? 's-shield' : t < 0.5 ? 's-mix' : 'swap', i === 2 && !hit ? 'p-grab' : i === 4 && t > 0.78 ? 'p-win' : 'p-card');
        const up = S.flip || p >= 0.65;
        if (i === 0) el('deal').querySelectorAll('.gc').forEach((c, k) => { const x = seg(t, 0.04 + k * 0.06, 0.16 + k * 0.06); c.style.opacity = x > 0 ? 1 : 0; c.style.transform = `translateY(${(1 - back(x)) * 120}%) rotate(${(k % 3 - 1) * 3}deg)`; });
        flip(pc, S.flip || i > 0 ? 1 : seg(t, 0.62, 0.74));
        const used = p >= 3.35;
        cls(pc, 'is-used', used);
        $('[data-sec]').textContent = used ? D.used : !up ? D.flip : i < 2 ? D.secret : '';
        if (i === 1) { open(el('draw').querySelector('.gift-l'), out(seg(t, 0.42, 0.62))); pop(el('draw').querySelector('.gift-l'), seg(t, 0.05, 0.2)); pop($('[data-un]'), seg(t, 0.28, 0.38)); }
        if (i === 2 && !hit) {
          open(el('any').querySelector('.gift-l'), 1);
          const n = 10 - Math.floor(seg(t, 0.05, 0.6) * 9);
          setRing(el('any').querySelector('.tm'), n / 10, n); $('[data-pn]').textContent = n;
        }
        const S0 = S.grab ? 0.47 : 0.6;
        if (i === 2 && hit) { slam(el('s-grab').querySelector('.slam'), seg(t, S0, S0 + 0.12)); pop(el('s-grab').querySelector('.banner'), seg(t, S0 + 0.1, S0 + 0.2)); }
        if (i === 3) { slam(el('s-shield').querySelector('.slam'), seg(t, 0.05, 0.25)); pop(el('s-shield').querySelector('.banner'), seg(t, 0.25, 0.4)); }
        if (i === 4) {
          slam(el('s-mix').querySelector('.slam'), seg(t, 0.03, 0.14)); pop(el('s-mix').querySelector('.banner'), seg(t, 0.14, 0.24));
          const x = out(seg(t, 0.56, 0.8)), [a, b] = el('swap').querySelectorAll('.gift-l'), h = Math.sin(x * Math.PI) * 9;
          open(a, 1);
          a.style.translate = `${x * 38}cqw ${-h}cqw`; b.style.translate = `${-x * 38}cqw ${h * 0.6}cqw`;
          open(el('p-win').querySelector('.gift-l'), 1); pop(el('p-win').querySelector('.gift-l'), seg(t, 0.78, 0.9));
          confetti(el('swap'), seg(t, 0.76, 1));
        }
        point(stage, hand, i === 0 && !up && t > 0.45 ? $('[data-flip]') : i === 2 && !hit && !S.grab && t > 0.3 ? $('[data-grab]') : null);
      };
    }
    return { zhuyin, auction, steal };
  },
};
