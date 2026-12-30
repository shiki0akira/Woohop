/*
 * 共用小遊戲的畫面（大螢幕＋手機）。規則在 rules.js，怎麼接看 README.md。
 * 這裡只管「小遊戲進行中」那一段：說明頁、拉霸、結果和發獎由各遊戲自己畫。
 *
 * var minis = window.WoohopMinis({ T, node, who, countdown, state, send, render, sound })
 *   T 文案、node(tag, class, text)、who(id, size) 頭像＋暱稱、countdown() 倒數圈
 *   state() → { ev, you, meId, host, deadline }，you 是 rules.js 的 miniYou（大螢幕是 miniHost）
 *   showTitle: false 不要在上面寫小遊戲名稱（自己已經有標題的）
 *   points: false 沒有分數的玩法（賓果：贏的人選格子），說明動畫裡的「+30」換成名次、打勾
 *   send(訊息)、render() 重畫、sound { sfx, tone, noise, kick }（沒開配樂時 sfx 不出聲）
 */
(function () {
  'use strict';

  var ICON = {
    joker: '🃏', count: '🔢', spot: '👀', math: '🧮', color: '📷', tap: '👆', react: '⚡', seconds: '⏱️',
    chicken: '💣', tug: '🪢', relay: '💡', sync: '🥁', minority: '🙋', draw: '🎲',
  };
  var PLAYING = ['show', 'shuffle', 'answer', 'shoot', 'play', 'wait', 'go', 'hold', 'fuse', 'beat', 'collect', 'reveal'];
  var QUIZ = ['joker', 'count', 'spot', 'math'];
  // 同拍的節奏，跟 rules.js 一致
  var SYNC_LEAD = 1200;
  var SYNC_HIT = 8;
  var SYNC_SHOWN = 4;

  window.WoohopMinis = function (d) {
    var T = d.T;
    var node = d.node;
    var S = d.sound;
    var m = fresh('');

    function fresh(key) {
      return { key: key, at: 0, sent: false, value: null, taps: 0, buf: 0, holding: false, card: null, passed: '' };
    }
    function t(key, vars) {
      return String(T[key] == null ? key : T[key])
        // {n|person|people}：n 是 1 用前面那個，其他用後面（中日韓不用）
        .replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, function (w, k, one, many) { return vars && Number(vars[k]) === 1 ? one : many; })
        .replace(/\{(\w+)\}/g, function (w, k) { return vars && k in vars ? vars[k] : w; });
    }
    function add(box) {
      for (var i = 1; i < arguments.length; i += 1) if (arguments[i]) box.append(arguments[i]);
      return box;
    }
    function buzz(p) {
      if (navigator.vibrate) navigator.vibrate(p);
    }
    function elapsed() {
      return performance.now() - m.at;
    }
    function isQuiz(ev) {
      return QUIZ.indexOf(ev.type) >= 0;
    }
    function whoosh() {
      S.sfx(function (at) { S.noise(at, 0.35, 0.12, 2500); });
    }
    function ding(good) {
      S.sfx(function (at) {
        if (!good) return S.tone('sawtooth', 140, at, 0.3, 0.5, 600);
        S.tone('triangle', 784, at, 0.5, 0.25);
        S.tone('triangle', 1175, at + 0.12, 0.5, 0.4);
      });
    }

    /* ---------- 換階段：各遊戲收到新狀態、階段有變的時候呼叫（render 之前） ---------- */

    function onStage(prev, ev) {
      var st = d.state();
      var key = ev.seq + '|' + ev.type + '|' + (ev.round || 0);
      // 新的一場、新的一回合（或退回重來）：手機狀態歸零，不然上一場「已送出」會讓按鈕按了沒反應
      if (m.key !== key || ev.stage === 'spin' || (ev.stage === 'ready' && prev && prev.stage !== 'ready')) m = fresh(key);
      // 階段開始的時間（這台裝置的時鐘）。中途重新整理的人也對得上
      m.at = performance.now() - (ev.ms && ev.left != null ? Math.max(0, ev.ms - ev.left) : 0);
      if (ev.type !== 'color' || ['ready', 'shoot'].indexOf(ev.stage) < 0) closeCamera();
      if (ev.type === 'color' && ev.stage === 'ready') shot = { hex: null, palette: false, sent: false };
      if (st.host) { lampSound(prev, ev); return fuseSound(prev, ev); }
      if (!st.you || !st.you.in) return;
      if (ev.type === 'chicken') {
        // 炸彈爆了還按著：被炸到——送一個超過引信的時間，伺服器判成出局
        if (ev.stage !== 'fuse' && m.holding && prev && prev.stage === 'fuse') {
          m.holding = false;
          submit(60000);
        }
        if (ev.stage === 'fuse' && !m.holding && !m.sent) submit(-1); // 引信開始時沒按住：出局
      }
      if (['play', 'go', 'hold', 'answer', 'shoot'].indexOf(ev.stage) >= 0 && ev.type !== 'relay') buzz(60);
      if (ev.stage === 'reveal' && ev.correct && ev.correct.indexOf(st.meId) >= 0) buzz([60, 40, 60]);
      if (ev.stage === 'collect') flush(ev); // 時間到了還沒交（狂點、拔河剩下的）：補交
    }

    function post(extra) {
      var ev = d.state().ev;
      d.send(Object.assign({ t: 'mini', round: ev.round || 0 }, extra));
    }
    function submit(v) {
      if (m.sent) return;
      m.sent = true;
      m.value = v;
      post({ v: v });
      d.render();
    }
    // 狂點途中告訴大螢幕又點了幾下（跳 +1 用，不算成績）：第一下馬上送，之後最多每 0.3 秒一次
    var tapTimer = null;
    function tellTaps() {
      m.fresh = (m.fresh || 0) + 1;
      if (tapTimer) return;
      sendTaps();
    }
    function sendTaps() {
      tapTimer = null;
      var ev = d.state().ev;
      if (!m.fresh || m.sent || !ev || ev.type !== 'tap' || ev.stage !== 'play') return;
      post({ n: m.fresh });
      m.fresh = 0;
      tapTimer = setTimeout(sendTaps, isBig(ev) ? 1000 : 300);
    }
    // 大房間（跟 rules.js 的 BIG_ROOM 一致）
    function isBig(ev) { return ev.players.length > 40; }
    function flush(ev) {
      if (ev.type === 'tap' && !m.sent) {
        m.sent = true;
        post({ v: m.taps });
      }
      if (ev.type === 'tug' && m.buf) {
        post({ n: Math.min(m.buf, 40) });
        m.buf = 0;
      }
    }

    // 各遊戲固定每 200ms 呼叫一次
    var ticks = 0;
    function tick() {
      var st = d.state();
      var ev = st.ev;
      if (!ev) return;
      document.querySelectorAll('[data-mg-clock]').forEach(function (c) { if (!m.sent) paintClock(c, elapsed()); });
      if (st.host || !st.you || !st.you.in) return;
      if (ev.type === 'tug' && ev.stage === 'play') {
        ticks += 1;
        if (ticks % (isBig(ev) ? 5 : 2) === 0 && m.buf) { // 大房間每秒送一次，幾百支手機一起送伺服器才跟得上
          post({ n: Math.min(m.buf, 40) });
          m.buf = Math.max(0, m.buf - 40);
        }
      }
      if (ev.type === 'tap' && ev.stage === 'play' && Date.now() >= st.deadline) flush(ev);
      // 拍顏色：拍了但忘記按送出，時間到幫他送
      if (ev.type === 'color' && st.you.score == null && shot.hex && (ev.stage === 'collect' || (ev.stage === 'shoot' && Date.now() >= st.deadline))) sendColor();
    }

    /* ===== 大螢幕 ===== */

    // key 沒變就不用重畫，只叫 hostUpdate 更新數字。找鬼牌從亮牌到翻答案是同一個畫面接著演
    function hostKey(ev) {
      return [ev.seq, ev.type, ev.round, ev.type === 'joker' || ev.type === 'sync' ? '' : ev.stage].join('|');
    }

    function counter(box, noCount) {
      var p = node('p', 'mg-count');
      if (!noCount) p.append(node('span', 'mg-in'));
      p.append(d.countdown());
      box.append(p);
    }
    function ask(text) {
      return node('h2', 'mg-ask', text);
    }

    function host(box, ev) {
      clearJoker();
      clearBeats();
      box = box.appendChild(node('div', 'mg mg-host g-' + ev.type));
      var head = d.showTitle === false ? [] : [ICON[ev.type] + ' ' + t('mini_' + ev.type)];
      if (ev.rounds > 1) head.push(t('miniRound', { n: ev.round + 1, total: ev.rounds }));
      if (head.length) box.append(node('p', 'mg-round', head.join('　')));
      HOST[ev.type](box, ev, d.state().you || {});
      hostUpdate(box, ev);
    }

    function hostUpdate(box, ev) {
      var n = box.querySelector('.mg-in');
      if (n) n.textContent = t('miniSubmitted', { n: ev.submitted, total: ev.players.length });
      if (ev.type === 'joker') updateJoker(box, ev);
      if (ev.type === 'sync') updateSync(box, ev);
      if (ev.type === 'tug') paintRope(box, ev.tug);
      if (ev.type === 'relay') paintLanes(box, ev);
    }

    // 大螢幕：有人點就在手指旁邊跳 +1（老闆 12/23）。人多到排不下時，同一支手機的合成一個 +n
    function taps(n) {
      var layer = document.querySelector('.mg-pluses');
      if (!layer) return;
      var room = 45 - layer.childElementCount;
      if (room <= 0) return;
      var each = room > 20 ? 1 : n;
      for (var i = 0; i < n / each; i += 1) layer.append(plus(each, i * 300 / n));
    }
    function plus(n, wait) {
      var p = node('b', 'mg-hit c' + Math.floor(Math.random() * 5), '+' + n);
      var x, y;
      do { x = 8 + Math.random() * 84; y = 20 + Math.random() * 62; } // 閃開中間的手指、右下的按鈕
      while ((x > 36 && x < 64 && y > 30 && y < 72) || (x > 78 && y > 72));
      p.style.left = x + '%';
      p.style.top = y + '%';
      p.style.animationDelay = wait + 'ms';
      setTimeout(function () { p.remove(); }, wait + 900);
      return p;
    }

    // 這回合加幾分；沒有分數的玩法（賓果）不寫
    function gotLine(n) { return d.points === false ? null : node('p', 'mg-line', t('miniGot', { n: n })); }
    function rightText(ev) {
      return ev.correct.length ? t('quizRight', { n: ev.correct.length }) : T.quizNobody;
    }
    // 選項的內容：「哪個出現過」是貼紙，其他是字
    function put(el, ev, o) {
      if (ev.type === 'spot') el.innerHTML = window.WoohopStickers.sticker(o);
      else el.textContent = String(o);
      return el;
    }
    // 句子裡帶一張貼紙：把 {name} 換成圖
    function withSticker(el, key, name, id) {
      var parts = T[key].split('{' + name + '}');
      var pic = node('span', 'mg-instk');
      pic.innerHTML = window.WoohopStickers.sticker(id);
      el.append(parts[0], pic, parts[1] || '');
      return el;
    }
    // 句子裡帶選項（「你選了 {n}」）
    function sayOption(cls, key, ev, o) {
      return ev.type === 'spot' ? withSticker(node('p', cls), key, 'n', o) : node('p', cls, t(key, { n: o }));
    }
    function optionRow(ev, cls) {
      var row = node('div', 'mg-opts ' + (cls || ''));
      ev.options.forEach(function (o, i) {
        row.append(put(node('span', 'mg-opt' + (ev.stage === 'reveal' ? (i === ev.answer ? ' is-answer' : ' is-off') : '')), ev, o));
      });
      return row;
    }
    // 作答和公布：標題、選項、下面是「幾人交了＋倒數」或答對的人
    function quizTail(box, ev, question, cls) {
      if (ev.stage === 'reveal') {
        add(box, ask(rightText(ev)), question, optionRow(ev, cls)); // 誰答對、加幾分，在旁邊的玩家欄秀（老闆 12/23）
        ding(ev.correct.length > 0);
        return;
      }
      add(box, question, optionRow(ev, cls));
      counter(box);
      if (ev.stage === 'collect') box.querySelector('.mg-count').lastChild.remove();
    }

    // 只蓋住要記的那一塊的小布幕：停 show.wait 毫秒再往兩邊拉開
    function drape(stage, show, badge) {
      var left = (show.wait || 0) - elapsed();
      if (left < -300) return; // 重新整理回來，早就拉開了
      var c = node('div', 'mg-drape');
      var face = node('span', 'mg-drapeface');
      face.innerHTML = badge;
      c.append(node('i', 'is-left'), node('i', 'is-right'), face, node('u'));
      stage.append(c);
      setTimeout(function () {
        if (!c.isConnected) return;
        c.classList.add('is-open');
        whoosh();
      }, Math.max(0, left));
      setTimeout(function () { c.remove(); }, Math.max(0, left) + 900);
    }

    var HOST = {
      joker: buildJoker,
      count: function (box, ev, show) {
        if (ev.stage !== 'show') return quizTail(box, ev, ev.stage === 'reveal' ? null : withSticker(ask(''), 'countAsk', 'icon', ev.ask), 'is-num');
        var sea = node('div', 'mg-sea');
        if (show.scene) sea.innerHTML = window.WoohopStickers.scene(show.scene);
        var layer = sea.appendChild(node('div', 'mg-things'));
        (show.items || []).forEach(function (x) {
          var s = node('span', 'mg-thing');
          s.innerHTML = window.WoohopStickers.sticker(x.e);
          s.style.left = x.from[0] + '%';
          s.style.top = x.from[1] + '%';
          // 中途重新整理也接得上：從已經過了的時間接著飄
          if (s.animate && (x.from[0] !== x.to[0] || x.from[1] !== x.to[1])) {
            var a = s.animate([{ left: x.from[0] + '%', top: x.from[1] + '%' }, { left: x.to[0] + '%', top: x.to[1] + '%' }], { duration: show.ms, fill: 'both', easing: 'ease-in-out' });
            a.currentTime = elapsed() - (show.wait || 0); // 布幕拉開才開始飄
          }
          layer.append(s);
        });
        drape(sea, show, window.WoohopStickers.sticker(ev.ask));
        add(box, withSticker(ask(''), 'countShow', 'icon', ev.ask), sea);
      },
      spot: function (box, ev, show) {
        if (ev.stage !== 'show') return quizTail(box, ev, ev.stage === 'reveal' ? null : ask(T.spotAsk), 'is-emoji');
        var art = window.WoohopStickers;
        var grid = node('div', 'mg-spot n' + (show.items || []).length);
        if (show.scene) grid.innerHTML = art.scene(show.scene);
        (show.items || []).forEach(function (x, i) {
          var s = node('span');
          s.innerHTML = art.sticker(x);
          s.style.left = show.at[i].x + '%';
          s.style.top = show.at[i].y + '%';
          s.style.rotate = show.at[i].r + 'deg';
          s.style.animationDelay = i * 0.04 + 's';
          grid.append(s);
        });
        drape(grid, show, '👀');
        add(box, ask(T.spotShow), grid);
      },
      math: function (box, ev) {
        quizTail(box, ev, node('p', 'mg-math', ev.text + ' = ' + (ev.stage === 'reveal' ? ev.options[ev.answer] : '?')), 'is-num');
      },
      color: function (box, ev) {
        var sw = node('div', 'mg-target');
        sw.style.background = ev.color.hex;
        add(box, ask(T.colorTitle), sw);
        counter(box);
      },
      tap: function (box) {
        add(box, node('div', 'mg-pluses'), node('div', 'mg-icon', '👆'));
        counter(box, true);
      },
      react: function (box, ev) {
        var go = ev.stage === 'go';
        box.append(raceLights(go), node('p', 'mg-racetext', go ? T.reactGo : T.reactWait));
        counter(box);
        if (ev.stage === 'wait') box.querySelector('.mg-count').lastChild.remove(); // 不要讓人從倒數猜到什麼時候變燈
      },
      seconds: function (box, ev) {
        if (ev.stage === 'reveal') return secondsReveal(box, ev);
        box.append(ask(t('secondsTarget', { n: ev.target })));
        box.append(clockNode(ev.stage === 'collect'));
        counter(box);
        box.querySelector('.mg-count').lastChild.remove(); // 倒數圈會讀秒，看著它就知道停在幾秒
      },
      minority: function (box, ev) {
        var q = T.minorityQs[ev.q % T.minorityQs.length];
        if (ev.stage === 'reveal') return minorityReveal(box, ev, q);
        var duo = node('div', 'mg-duo');
        [1, 2].forEach(function (k) {
          var card = node('div');
          card.append(node('b', '', 'AB'[k - 1]), node('span', '', q[k]));
          duo.append(card);
        });
        add(box, node('p', 'mg-q is-big', q[0]), duo);
        counter(box);
      },
      draw: function (box) {
        var fan = node('div', 'mg-fan');
        [-24, -12, 0, 12, 24].forEach(function (r) {
          var c = node('div', 'mg-fancard');
          c.style.setProperty('--x', r * 3.2 + '%');
          c.style.setProperty('--y', Math.abs(r) * 0.4 + '%');
          c.style.setProperty('--r', r + 'deg');
          c.append(node('i'), node('b', '', '?'));
          fan.append(c);
        });
        box.append(fan);
        counter(box);
      },
      chicken: function (box, ev) {
        if (ev.stage === 'reveal') return chickenReveal(box, ev);
        if (ev.stage === 'collect') return box.append(boom(ev));
        box.append(ask(ev.stage === 'hold' ? t('chickenTake', { item: T['chickenItem' + fireOf(ev)] }) : T.chickenHold), fireNode(ev));
        if (ev.stage === 'hold') counter(box, true);
      },
      tug: function (box, ev) {
        // 大房間好幾場同時拉，一場一條繩子
        var ropes = node('div', 'mg-ropes' + (ev.tug.length > 2 ? ' is-multi' : ''));
        for (var k = 0; k < ev.tug.length; k += 2) ropes.append(ropeNode(k));
        box.append(ropes);
        counter(box, true);
      },
      relay: function (box, ev) {
        box.append(ask(T.relayTitle));
        var lanes = node('div', 'mg-lanes' + (ev.lights.length > 4 ? ' is-crowd' : ''));
        ev.lights.forEach(function (l, i) {
          var lane = node('div', 'mg-lane team' + i);
          var bar = node('div', 'mg-bar');
          bar.append(node('span', 'mg-lamp', '💡'));
          lane.append(node('b', 'mg-team', T['team' + i]), bar, node('span', 'mg-holder'));
          lanes.append(lane);
        });
        box.append(lanes);
        counter(box, true);
      },
      sync: function (box) {
        var row = node('div', 'mg-beats');
        for (var i = 1; i <= SYNC_HIT; i += 1) row.append(node('span', i === SYNC_HIT ? 'is-hit' : i > SYNC_SHOWN ? 'is-quiet' : '', String(i)));
        add(box, ask(T.syncTitle), row, node('div', 'mg-under'));
      },
    };

    /* ---------- 找鬼牌 ---------- */

    var joker = { cards: [], timers: [], stage: '', done: 0 }; // cards[位置] = 那張牌的元素
    var JOKER_ART = '<svg viewBox="0 0 100 100" aria-hidden="true"><g stroke="#22222c" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">' +
      '<path d="M22 58C10 44 8 30 14 22c10 2 18 10 22 20 2-14 8-24 14-28 6 4 12 14 14 28 4-10 12-18 22-20 6 8 4 22-8 36z" fill="#e2483d"/>' +
      '<path d="M36 42c2-14 8-24 14-28 6 4 12 14 14 28l-4 16H40z" fill="#ffc628"/>' +
      '<circle cx="14" cy="21" r="6" fill="#ffc628"/><circle cx="50" cy="13" r="6" fill="#5b8def"/><circle cx="86" cy="21" r="6" fill="#ffc628"/>' +
      '<path d="M24 57h52v8c0 16-11 27-26 27S24 81 24 65z" fill="#fff4e8"/><path d="M39 76c6 6 16 6 22 0" fill="none"/></g>' +
      '<circle cx="40" cy="67" r="3.4" fill="#22222c"/><circle cx="60" cy="67" r="3.4" fill="#22222c"/></svg>';
    var PLAIN = [['♠', 'A'], ['♦', '7'], ['♣', 'K'], ['♥', '3'], ['♠', '9']];

    function clearJoker() {
      joker.timers.forEach(clearTimeout);
      joker = { cards: [], timers: [], stage: '', done: 0 };
    }

    // 牌的位置：四張排一排，五張上三下二（老闆 12/23）
    function jokerSpot(el, n, p) {
      var top = n > 4 ? Math.ceil(n / 2) : n;
      var row = p < top ? 0 : 1;
      var x = row ? (p - top + 0.5 + (top - (n - top)) / 2) / top : (p + 0.5) / top;
      el.style.setProperty('--x', x * 100 + '%');
      el.style.setProperty('--y', row);
      return row;
    }

    function buildJoker(box, ev, plan) {
      var table = node('div', 'mg-table' + (ev.cards > 4 ? ' is-two' : ''));
      table.style.setProperty('--cols', ev.cards > 4 ? Math.ceil(ev.cards / 2) : ev.cards);
      var plain = 0;
      for (var i = 0; i < ev.cards; i += 1) {
        var card = node('div', 'mg-card');
        var inner = node('div', 'mg-card-in');
        var front = node('div', 'mg-card-front');
        if (i === plan.start) front.innerHTML = JOKER_ART;
        else {
          var f = PLAIN[plain++];
          var red = f[0] === '♦' || f[0] === '♥' ? 'is-red' : '';
          front.append(node('span', red, f[1]), node('b', red, f[0]));
        }
        inner.append(front, node('div', 'mg-card-back'));
        card.append(inner);
        jokerSpot(card, ev.cards, i);
        table.append(card);
        joker.cards.push(card);
      }
      for (var k = 0; k < ev.cards; k += 1) {
        var num = node('span', 'mg-num', String(k + 1));
        jokerSpot(num, ev.cards, k);
        table.append(num);
      }
      add(box, ask(''), table, node('div', 'mg-under'));
    }

    function swapCards(move, ms) {
      var a = joker.cards[move[0]];
      var b = joker.cards[move[1]];
      joker.cards[move[0]] = b;
      joker.cards[move[1]] = a;
      var n = joker.cards.length;
      var rows = [jokerSpot(a, n, move[1]), jokerSpot(b, n, move[0])];
      [[a, -1], [b, 1]].forEach(function (x) {
        x[0].style.setProperty('--ms', ms + 'ms');
        x[0].style.zIndex = x[1] < 0 ? 2 : 1;
        // 同一排：一張從上面繞、一張從下面繞；不同排：改成左右繞，看得出是哪兩張在換
        if (ms && x[0].animate) x[0].firstChild.animate([{ translate: '0 0' }, { translate: rows[0] === rows[1] ? '0 ' + x[1] * 24 + '%' : x[1] * 34 + '% 0' }, { translate: '0 0' }], { duration: ms, easing: 'ease-in-out' });
      });
    }

    function updateJoker(box, ev) {
      if (joker.stage === ev.stage) return;
      joker.stage = ev.stage;
      var plan = d.state().you || {};
      if (!plan.moves) return;
      var title = box.querySelector('.mg-ask');
      var under = box.querySelector('.mg-under');
      box.querySelector('.mg-table').classList.toggle('is-open', ev.stage === 'show' || ev.stage === 'reveal');
      box.querySelector('.mg-table').classList.toggle('is-num', ['answer', 'collect', 'reveal'].indexOf(ev.stage) >= 0);
      under.replaceChildren();
      if (ev.stage === 'show') title.textContent = T.jokerShow;
      if (ev.stage === 'shuffle') {
        title.textContent = T.jokerShuffle;
        // 大螢幕中途重新整理：已經換過的直接到位，剩下的接著演
        var passed = elapsed();
        plan.moves.forEach(function (mv, i) {
          var wait = plan.cover + i * plan.step - passed;
          if (wait < -plan.step / 2) {
            swapCards(mv, 0);
            joker.done += 1;
          } else {
            joker.timers.push(setTimeout(function () { joker.done += 1; swapCards(mv, Math.round(plan.step * 0.88)); whoosh(); }, Math.max(0, wait)));
          }
        });
        return;
      }
      // 換牌之後的階段：不管動畫有沒有演完（分頁在背景會變慢），位置一定要對
      if (ev.stage !== 'show') {
        joker.timers.forEach(clearTimeout);
        joker.timers = [];
        for (; joker.done < plan.moves.length; joker.done += 1) swapCards(plan.moves[joker.done], 0);
      }
      if (ev.stage === 'answer' || ev.stage === 'collect') {
        title.textContent = T.jokerPick;
        counter(under);
        if (ev.stage === 'collect') under.querySelector('.mg-count').lastChild.remove();
        under.querySelector('.mg-in').textContent = t('miniSubmitted', { n: ev.submitted, total: ev.players.length });
      }
      if (ev.stage === 'reveal') {
        title.textContent = rightText(ev);
        joker.cards[ev.answer].classList.add('is-answer');
        ding(ev.correct.length > 0);
      }
    }

    /* ---------- 全隊同拍：前四拍亮燈＋出聲，後面自己數 ---------- */

    var beats = { timers: [], stage: '' };
    function clearBeats() {
      beats.timers.forEach(clearTimeout);
      beats = { timers: [], stage: '' };
    }

    function updateSync(box, ev) {
      if (beats.stage === ev.stage) return;
      beats.stage = ev.stage;
      var dots = box.querySelectorAll('.mg-beats span');
      var under = box.querySelector('.mg-under');
      if (ev.stage === 'beat') {
        var passed = elapsed();
        for (var i = 0; i < SYNC_SHOWN; i += 1) (function (i) {
          var wait = SYNC_LEAD + i * ev.p - passed;
          if (wait < 0) return;
          beats.timers.push(setTimeout(function () {
            dots.forEach(function (x, k) { x.classList.toggle('is-on', k === i); });
            S.sfx(function (at) { S.kick(at, 0.9); S.tone('triangle', i ? 660 : 880, at, 0.4, 0.12); });
          }, wait));
        })(i);
        beats.timers.push(setTimeout(function () {
          dots.forEach(function (x) { x.classList.remove('is-on'); });
          under.replaceChildren(node('p', 'mg-sub', T.syncCount));
        }, Math.max(0, SYNC_LEAD + (SYNC_SHOWN - 0.4) * ev.p - passed)));
        return;
      }
      if (ev.stage !== 'reveal') return;
      box.querySelector('.mg-ask').textContent = T.syncReveal;
      box.querySelector('.mg-beats').remove();
      // 每隊一條線：中間是第 8 拍，每個人一個點，越靠中間越準
      var tracks = node('div', 'mg-tracks');
      var best = teamsOf(ev).map(function (ids, team) {
        var row = node('div', 'mg-track team' + team);
        var line = node('div', 'mg-line');
        var miss = 0;
        ids.forEach(function (id) {
          if (!(id in ev.hits)) { miss += 1; return; }
          var off = Math.max(-600, Math.min(600, ev.hits[id]));
          var dot = d.who(id, 34);
          dot.classList.add('mg-dot');
          dot.lastChild.remove();
          dot.style.left = 50 + off / 12.5 + '%';
          line.append(dot);
        });
        var avg = ids.reduce(function (n, id) { return n + (id in ev.hits ? Math.min(500, Math.abs(ev.hits[id])) : 500); }, 0) / ids.length;
        row.append(node('b', 'mg-team', T['team' + team]), line, node('span', 'mg-avg', t('syncAvg', { s: (avg / 1000).toFixed(2) })));
        tracks.append(row);
        return avg;
      });
      var top = best.indexOf(Math.min.apply(null, best));
      if (best.length > 1) tracks.children[top].classList.add('is-best');
      under.before(tracks);
      under.replaceChildren(node('p', 'mg-legend', T.syncLegend));
      ding(true);
    }

    function teamsOf(ev) {
      var out = [];
      ev.players.forEach(function (id) {
        var k = ev.teams[id];
        (out[k] = out[k] || []).push(id);
      });
      return out;
    }

    /* ---------- 拔河、傳燈 ---------- */

    function ropeNode(first) { // first：左邊那隊是第幾隊，右邊是下一隊
      var wrap = node('div', 'mg-pull');
      wrap.setAttribute('data-team', first);
      var rope = node('div', 'mg-rope');
      rope.append(node('span', 'mg-knot'));
      wrap.append(node('b', 'team' + first), rope, node('b', 'team' + (first + 1)));
      return wrap;
    }
    function paintRope(box, sums) {
      if (!sums) return;
      box.querySelectorAll('.mg-pull').forEach(function (wrap) {
        var k = Number(wrap.getAttribute('data-team'));
        var a = sums[k], b = sums[k + 1];
        // 大房間一隊幾十人，比數很接近，繩結放大 4 倍才看得出誰贏
        var pull = (a + b ? (b - a) / (a + b) : 0) * (sums.length > 2 ? 4 : 1);
        wrap.querySelector('.mg-knot').style.left = 50 + Math.max(-1, Math.min(1, pull)) * 45 + '%';
        wrap.children[0].textContent = tugName(k) + ' ' + a;
        wrap.children[2].textContent = b + ' ' + tugName(k + 1);
      });
    }
    function tugName(team) { return T['tugTeam' + team] || T['team' + team]; }
    function paintLanes(box, ev) {
      var place = ev.lights.filter(function (l) { return l.done != null; }).sort(function (a, b) { return a.done - b.done; });
      box.querySelectorAll('.mg-lane').forEach(function (lane, i) {
        var l = ev.lights[i];
        lane.style.setProperty('--done', l.n / ev.goal);
        lane.classList.toggle('is-done', l.done != null);
        var h = lane.querySelector('.mg-holder');
        var key = l.done != null ? 'done' : l.holder + l.n;
        if (h.getAttribute('data-key') === key) return;
        if (h.hasAttribute('data-key')) S.sfx(function (at) { S.tone('triangle', 440 + 60 * i + (l.n / ev.goal) * 500, at, 0.3, 0.12); });
        h.setAttribute('data-key', key);
        h.replaceChildren(l.done != null ? node('b', '', t('relayPlace', { n: place.indexOf(l) + 1 })) : l.holder ? d.who(l.holder, 40) : '');
      });
    }

    /* ---------- 膽小鬼：滴答聲越來越快，爆炸轟一聲 ---------- */

    /* 膽小鬼：手上拿的東西一回合比一回合大（仙女棒、鞭炮、TNT，老闆 12/23）；點燃後火花會閃、整個越抖越大 */
    var SPARK = '<path class="mg-spark" d="M0-24 5-9 18-17 10-4 25 0 10 5 17 18 4 10 0 25-5 10-18 17-10 4-25 0-9-5-17-18-4-9z" fill="#ffd84d" stroke="#f07a1c" stroke-width="4" stroke-linejoin="round"/>';
    function spark(x, y, k) {
      return '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')">' + SPARK + '</g>';
    }
    function cracker(x, y, turn) {
      return '<g transform="translate(' + x + ' ' + y + ') rotate(' + turn + ')"><rect x="-7" y="0" width="14" height="28" rx="4" fill="#e2483d"/><path d="M-7 8h14" stroke="#ffc628"/></g>';
    }
    var FIRE = [
      '<path d="M100 190V44" stroke-width="9"/><path d="M100 190V130" stroke="#d9d9e2" stroke-width="3"/><path d="M100 122V48" stroke="#8d8d99" stroke-width="13"/>' + spark(100, 42, 1.25),
      '<path d="M92 192 150 26" stroke-width="11"/><path d="M92 192 150 26" stroke="#c98f4e" stroke-width="4"/><path d="M150 26v118"/>' +
        [38, 64, 90].map(function (y) { return cracker(146, y, 32) + cracker(154, y, -32); }).join('') + cracker(150, 114, 0) + spark(150, 152, 0.95),
      '<path d="M100 64C98 40 112 26 134 30" stroke="#c98f4e"/><rect x="56" y="62" width="30" height="120" rx="7" fill="#e2483d"/><rect x="114" y="62" width="30" height="120" rx="7" fill="#e2483d"/><rect x="84" y="56" width="32" height="126" rx="7" fill="#f05a4e"/>' +
        '<rect x="50" y="92" width="100" height="36" rx="5" fill="#fff6e8"/><text x="100" y="119" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="28" fill="#22222c" stroke="none">TNT</text>' + spark(138, 30, 1.1),
    ];
    var FIST = '<path d="M72 206h56l8 38H64z" fill="#5b8def"/><rect x="60" y="150" width="80" height="62" rx="24" fill="#ffd9b8"/>' +
      '<path d="M80 152v26M100 152v26M120 152v26"/><path d="M62 184c10 10 34 12 46 2" fill="none"/>';
    // 這回合拿什麼：仙女棒 → 鞭炮 → TNT。只玩一回合的（賓果）直接拿 TNT
    function fireOf(ev) { return ev.rounds > 1 ? ev.round : 2; }
    function fireNode(ev) {
      var n = node('div', 'mg-fire is-r' + fireOf(ev) + (ev.stage === 'fuse' ? ' is-lit' : ''));
      n.innerHTML = '<svg viewBox="0 0 200 244" fill="none" stroke="#22222c" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + FIRE[fireOf(ev)] + FIST + '</svg>';
      return n;
    }
    // 爆炸：一回合比一回合大。只玩一回合的（賓果）用最大的
    function boom(ev) {
      var size = fireOf(ev);
      var n = node('div', 'mg-boom is-r' + size);
      var star = function (r, dent, fill) {
        for (var i = 0, p = []; i < 28; i += 1) {
          var a = Math.PI * i / 14, k = i % 2 ? r * dent : r * (i % 4 ? 0.84 : 1);
          p.push((Math.cos(a) * k).toFixed(1) + ',' + (Math.sin(a) * k).toFixed(1));
        }
        return '<polygon points="' + p.join(' ') + '" fill="' + fill + '"/>';
      };
      n.innerHTML = '<svg viewBox="-110 -110 220 220" stroke="#22222c" stroke-width="4" stroke-linejoin="round" aria-hidden="true">' + star(104, 0.7, '#e2483d') + star(80, 0.7, '#ff9a2e') + star(58, 0.72, '#ffd84d') + '</svg>';
      n.append(node('b', '', T['chickenBoom' + size]));
      for (var i = 0; i < 12; i += 1) {
        var bit = node('i', 'c' + i % 3);
        bit.style.setProperty('--a', i * 30 + 'deg');
        n.append(bit);
      }
      // 白光要蓋整個畫面，不能放在會震動的那層裡面（transform 會讓 fixed 只剩一個方塊）
      if (size) {
        var flash = node('div', 'mg-flash');
        document.body.append(flash);
        setTimeout(function () { flash.remove(); }, 500);
      }
      return n;
    }
    function chickenReveal(box, ev) {
      var safe = Object.keys(ev.times).filter(function (id) { return ev.times[id] >= 0 && ev.times[id] < ev.fuse; }).sort(function (a, b) { return ev.times[b] - ev.times[a]; });
      var burnt = Object.keys(ev.times).filter(function (id) { return ev.times[id] >= ev.fuse; });
      box.append(ask(t('chickenFuseAt', { s: (ev.fuse / 1000).toFixed(2) })));
      var ol = node('ol', 'mg-near');
      safe.slice(0, burnt.length ? 4 : 5).forEach(function (id, i) {
        var li = node('li', i ? '' : 'is-top');
        li.append(d.who(id, 40), node('b', '', t('secondsResult', { s: (ev.times[id] / 1000).toFixed(2) })));
        ol.append(li);
      });
      if (safe.length) box.append(ol);
      if (burnt.length) {
        var row = node('div', 'mg-burnt');
        row.append(node('b', '', t('chickenBurnt', { n: burnt.length })));
        burnt.slice(0, 6).forEach(function (id) { row.append(d.who(id, 32)); });
        box.append(row);
      }
      ding(safe.length > 0);
    }

    var fuseTimer = 0;
    function fuseSound(prev, ev) {
      var on = function (e) { return !!e && e.type === 'chicken' && e.stage === 'fuse'; };
      if (on(ev) && !fuseTimer) {
        var start = Date.now();
        var n = 0;
        var beat = function () {
          var sec = (Date.now() - start) / 1000;
          S.sfx(function (at) {
            S.tone('square', n % 2 ? 1500 : 2000, at, 0.5, 0.06, 5000);
            S.noise(at, 0.12, 0.2, 5000);
          });
          n += 1;
          fuseTimer = setTimeout(beat, Math.max(110, 520 - sec * 45));
        };
        beat();
      }
      if (!on(ev) && fuseTimer) {
        clearTimeout(fuseTimer);
        fuseTimer = 0;
        var small = on(prev) && prev.rounds > 1 ? prev.round : 2;
        if (on(prev) && small === 0) S.sfx(function (at) { // 仙女棒：咻一下就沒了
          S.noise(at, 0.5, 0.7, 3500);
          S.tone('triangle', 900, at, 0.2, 0.4);
        });
        else if (on(prev) && small === 1) S.sfx(function (at) { // 鞭炮：劈哩啪啦
          for (var i = 0; i < 16; i += 1) S.noise(at + i * 0.07 + Math.random() * 0.04, 0.9, 0.07, 900 + Math.random() * 1500);
        });
        else if (on(prev)) S.sfx(function (at) {
          [0, 0.05, 0.12].forEach(function (x) { S.kick(at + x, 1); });
          for (var i = 0; i < 8; i += 1) S.noise(at + i * 0.06, 1 - i * 0.1, 0.32, 60 + i * 30);
        });
      }
    }

    /* ---------- 碼錶：前 3 秒看得到，之後換成問號 ---------- */

    // 公布：這回合最接近的五個人（每個人自己的秒數在手機上）
    // 少數決公布：兩邊各幾人、誰選了哪邊，人少的那邊亮起來
    function minorityReveal(box, ev, q) {
      var v = ev.votes;
      var few = !v[0] || !v[1] || v[0] === v[1] ? -1 : v[0] < v[1] ? 0 : 1;
      var sides = node('div', 'mg-sides');
      [0, 1].forEach(function (k) {
        var side = node('div', 'mg-side' + (few === k ? ' is-few' : few >= 0 ? ' is-many' : ''));
        var faces = node('div', 'mg-sidefaces');
        var ids = Object.keys(ev.picks).filter(function (id) { return ev.picks[id] === k; });
        // 人放在卡片外面（放裡面太擠，老闆 12/23）；一邊超過 12 人只放頭像
        if (Math.max(v[0], v[1]) > 12) faces.className += ' is-tight';
        ids.forEach(function (id) {
          var one = d.who(id, 44);
          one.style.animationDelay = 0.3 + faces.children.length * 0.05 + 's';
          faces.append(one);
        });
        var head = node('p', 'mg-sideq');
        head.append(node('b', '', 'AB'[k]), node('span', '', q[k + 1]));
        side.append(head, node('b', 'mg-siden', t('minorityPeople', { n: v[k] })));
        var col = node('div', 'mg-sidecol');
        col.append(side, faces);
        sides.append(col);
      });
      box.append(node('p', 'mg-sub', q[0]), ask(few >= 0 ? t('minorityFew', { side: 'AB'[few] }) : v[0] && v[1] ? T.minorityEven : T.minorityNone), sides);
      ding(few >= 0);
    }

    function secondsReveal(box, ev) {
      var goal = ev.target * 1000;
      var near = Object.keys(ev.times).sort(function (a, b) { return Math.abs(ev.times[a] - goal) - Math.abs(ev.times[b] - goal); });
      box.append(ask(near.length ? t('secondsNearest', { n: ev.target }) : T.quizNobody));
      var ol = node('ol', 'mg-near');
      near.slice(0, 5).forEach(function (id, i) {
        var li = node('li', i ? '' : 'is-top');
        li.append(d.who(id, 40), node('b', '', t('secondsResult', { s: (ev.times[id] / 1000).toFixed(2) })), node('span', '', offText(ev.times[id] - goal)));
        ol.append(li);
      });
      box.append(ol);
      ding(near.length > 0);
    }
    function offText(ms) {
      var s = (Math.abs(ms) / 1000).toFixed(2);
      return s === '0.00' ? T.syncPerfect : t(ms < 0 ? 'syncEarly' : 'syncLate', { s: s });
    }

    // still：時間到了在等成績，不要再走
    function clockNode(still) {
      var c = node('div', 'mg-clock');
      if (!still) c.setAttribute('data-mg-clock', '');
      '00.00'.split('').forEach(function (ch) { c.append(node('span', ch === '.' ? 'is-dot' : '', ch)); });
      paintClock(c, still ? 9999 : elapsed());
      return c;
    }
    function paintClock(c, ms) {
      var text = ms < 3000 ? (Math.max(0, ms) / 1000).toFixed(2).padStart(5, '0') : '??.??';
      c.classList.toggle('is-hidden', ms >= 3000);
      for (var i = 0; i < 5; i += 1) if (c.children[i].textContent !== text[i]) c.children[i].textContent = text[i];
    }

    /* ===== 手機 ===== */

    // 自己的狀態變了才重畫，別人交答案不會動到這支手機
    function phoneKey(ev) {
      var you = d.state().you;
      var live = ev.type === 'tug' || ev.type === 'tap';
      return [ev.seq, ev.type, ev.round, ev.stage, m.sent, live ? '' : JSON.stringify(you && you.score)].join('|');
    }

    function phone(box, ev) {
      var you = d.state().you;
      box = box.appendChild(node('div', 'mg mg-phone g-' + ev.type));
      var score = you.score;
      if (ev.type === 'draw' && score != null && ev.stage === 'collect') return box.append(node('p', 'mg-line', drawText(you)));
      if (isQuiz(ev)) return phoneQuiz(box, ev, you);
      if (ev.type === 'chicken' && (ev.stage === 'collect' || ev.stage === 'reveal')) return chickenAfter(box, ev, you);
      if (ev.stage === 'collect' && ev.type !== 'color') return box.append(node('p', 'mg-line', T.miniSent));
      PHONE[ev.type](box, ev, you, score);
      phoneUpdate(box, ev);
    }

    // 膽小鬼爆了之後：還按著的人手機也一起爆
    function chickenAfter(box, ev, you) {
      var v = m.sent ? m.value : you.score;
      var shown = ev.stage === 'reveal';
      if (shown && ev.times[d.state().meId] != null) v = ev.times[d.state().meId];
      var burnt = v != null && v >= (shown ? ev.fuse : 60000);
      if (burnt && !shown) {
        buzz([300, 60, 300]);
        return box.append(boom(ev));
      }
      box.append(node('p', 'mg-strong', burnt ? T.chickenYouBurnt || 'BOOM!' : v == null || v < 0 ? T.chickenNotHeld : t('chickenReleased', { s: (v / 1000).toFixed(2) })));
      if (shown) box.append(gotLine(you.got || 0));
    }

    function phoneUpdate(box, ev) {
      if (ev.type === 'tug') paintRope(box, ev.tug);
      if (ev.type === 'relay' && ev.lights) paintRelayPhone(box, ev);
    }

    function drawText(you) {
      return t(you.auto ? 'drawAuto' : 'drawYours', { n: you.score });
    }
    function timer(box) {
      var p = node('p', 'mg-timer');
      p.append(d.countdown());
      box.append(p);
    }
    function big(box, label, cls) {
      var b = node('button', 'mg-big ' + (cls || ''), label);
      b.type = 'button';
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      box.append(b);
      return b;
    }
    function press(b, fn) {
      b.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        fn(e);
      });
    }

    /*
     * 搶快按的賽車起跑燈（老闆 12/23）：紅燈一顆一顆亮，五顆全亮後再等一段猜不到的時間，才全部變綠。
     * 亮完要 1.2 秒，比最短的等待（rules.js 的 REACT_WAIT）短，所以看燈號猜不出什麼時候變綠。
     */
    var LAMPS = 5, LAMP_MS = 300;
    function raceLights(go) {
      var el = node('div', 'mg-race ' + (go ? 'is-go' : 'is-wait'));
      var row = node('span', 'mg-lamps');
      for (var i = 0; i < LAMPS; i += 1) {
        var lamp = node('i');
        // 中途重畫就接著原本的進度亮
        if (!go) lamp.style.animationDelay = i * LAMP_MS - elapsed() + 'ms';
        row.append(lamp);
      }
      el.append(row);
      return el;
    }
    function lampSound(prev, ev) {
      if (ev.type !== 'react' || (prev && prev.stage === ev.stage)) return;
      if (ev.stage === 'wait') S.sfx(function (at) {
        for (var i = 0; i < LAMPS; i += 1) S.tone('square', 440, at + i * LAMP_MS / 1000, 0.12, 0.14, 2500);
      });
      if (ev.stage === 'go') S.sfx(function (at) { S.tone('square', 880, at, 0.2, 0.6, 4000); });
    }

    /*
     * 狂點用的大圓鈕（狂點大賽、全場拔河，老闆 12/23）：按下去整顆往下沉，手指按到的地方噴「+1」和碎片。
     * 整個寬度都算按到，不用瞄準圓的部分；手指放開或 90 毫秒後彈回來，兩隻手輪流點也看得到每一下。
     */
    function domeButton(box, cls, label) {
      var b = node('button', 'mg-dome ' + cls);
      b.type = 'button';
      b.append(node('span', 'mg-base'), node('span', 'mg-cap', label));
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      box.append(b);
      return b;
    }
    function dome(box, cls, fn) {
      var b = domeButton(box, cls, T.tapButton);
      var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      var up = null;
      press(b, function (e) {
        var n = fn(); // 回傳第幾下；false＝時間到了，不算
        if (n === false) return;
        b.classList.add('is-down');
        clearTimeout(up);
        up = setTimeout(function () { b.classList.remove('is-down'); }, 90);
        var ten = n % 10 === 0;
        buzz(ten ? 40 : 12);
        if (calm || !b.animate) return;
        var at = b.getBoundingClientRect();
        var x = e.clientX - at.left, y = e.clientY - at.top;
        fly(b, 'mg-ring' + (ten ? ' is-ten' : ''), '', x, y, 0, 0, ten ? 420 : 280);
        fly(b, 'mg-plus', '+1', x, y - 30, Math.random() * 90 - 45, -110, 600);
        for (var i = 0, all = b.children.length > 40 ? 0 : ten ? 14 : 4; i < all; i += 1) {
          var a = Math.PI * 2 * (i + Math.random()) / all, far = (ten ? 130 : 80) + Math.random() * 40;
          fly(b, 'mg-bit c' + i % 4, '', x, y, Math.cos(a) * far, Math.sin(a) * far, 450);
        }
      });
      return b;
    }
    function fly(b, cls, text, x, y, dx, dy, ms) {
      var f = node('i', cls, text);
      f.style.left = x + 'px';
      f.style.top = y + 'px';
      b.append(f);
      var ring = cls.indexOf('mg-ring') === 0;
      f.animate([
        { transform: 'translate(-50%, -50%) scale(' + (ring ? 0.3 : 1) + ')', opacity: 1 },
        { opacity: 1, offset: 0.5 },
        { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(' + (ring ? 1 : 0.7) + ')', opacity: 0 },
      ], { duration: ms, easing: 'cubic-bezier(.15, .7, .4, 1)', fill: 'both' }).onfinish = function () { f.remove(); };
    }

    function phoneQuiz(box, ev, you) {
      if (ev.stage === 'show' || ev.stage === 'shuffle') {
        var head = ev.type === 'count' ? withSticker(node('p', 'mg-strong'), 'countShow', 'icon', ev.ask) : node('p', 'mg-strong', { joker: ev.stage === 'show' ? T.jokerShow : T.jokerShuffle, spot: T.spotShow }[ev.type]);
        return add(box, head, node('p', 'mg-line', T.miniLook));
      }
      if (ev.stage === 'reveal') {
        var right = ev.correct.indexOf(d.state().meId) >= 0;
        return add(box, right ? node('p', 'mg-strong is-good', T.quizYes) : sayOption('mg-strong', ev.type === 'joker' ? 'jokerNo' : 'quizNo', ev, ev.options[ev.answer]),
          gotLine(you.got || 0));
      }
      var mine = m.sent ? m.value : you.score ? you.score.pick : null;
      if (mine != null) return add(box, sayOption('mg-strong', 'quizPicked', ev, ev.options[mine]), node('p', 'mg-line', T.miniSent));
      if (ev.stage === 'collect') return box.append(node('p', 'mg-line', T.miniLook));
      if (ev.type === 'count') box.append(withSticker(node('p', 'mg-strong'), 'countAsk', 'icon', ev.ask));
      else box.append(node('p', ev.type === 'math' ? 'mg-math' : 'mg-strong', { joker: T.jokerPickPhone, spot: T.spotAsk, math: ev.text + ' = ?' }[ev.type]));
      timer(box);
      var grid = node('div', 'mg-picks is-' + ev.type + (ev.type === 'joker' && ev.options.length > 4 ? ' is-two' : ''));
      grid.style.setProperty('--n', ev.options.length);
      ev.options.forEach(function (o, i) {
        press(grid.appendChild(put(node('button', 'mg-pick'), ev, o)), function () {
          if (m.sent) return;
          m.sent = true;
          m.value = i;
          post({ pick: i, ms: Math.round(elapsed()) });
          d.render();
        });
      });
      box.append(grid);
    }

    // 說明頁：一次演一步，每步一個貼紙逐格動畫配一句話，每步停多久照 rules.js 的 STEP_MS（老闆 12/23）
    function steps(ev) {
      var list = ev.list || T['steps_' + ev.type]; // list、note：各遊戲自己的句子（賓果的開場要寫連幾條線）
      var wrap = node('div', 'mg-steps');
      var art = node('div', 'mg-stepart');
      var line = node('p', 'mg-stepline');
      var dots = node('div', 'mg-stepdots');
      list.forEach(function () { dots.append(node('i')); });
      var note = ev.note || T['stepsNote_' + ev.type];
      if (note) wrap.append(node('p', 'mg-stepnote', note));
      wrap.append(art, line, dots);
      var began = Date.now() - (ev.ms - ev.left);
      var at = -1;
      var each = ev.steps && ev.steps.length === list.length ? ev.steps : list.map(function () { return ev.ms / list.length; });
      var show = function () {
        var k = 0;
        for (var past = Date.now() - began - each[0]; past >= 0 && k < list.length - 1; past -= each[k]) k += 1;
        if (k === at) return;
        at = k;
        art.innerHTML = window.WoohopSteps ? window.WoohopSteps.draw(ev.type, k, d.points === false) : '';
        line.textContent = list[k];
        line.classList.remove('is-in');
        void line.offsetWidth;
        line.classList.add('is-in');
        Array.prototype.forEach.call(dots.children, function (x, i) { x.className = i === k ? 'is-now' : i < k ? 'is-past' : ''; });
      };
      show();
      var timer = setInterval(function () {
        if (!wrap.isConnected) return clearInterval(timer);
        show();
      }, 150);
      return wrap;
    }
    function teamLine(you) {
      return node('p', 'mg-teamband team' + you.team, t('teamYou', { team: T['team' + you.team] }));
    }

    var PHONE = {
      tap: function (box) {
        timer(box);
        var count = node('p', 'mg-taps', t('tapCount', { n: m.taps }));
        dome(box, '', function () {
          if (Date.now() > d.state().deadline) return false;
          m.taps += 1;
          tellTaps();
          count.textContent = t('tapCount', { n: m.taps });
          var ten = m.taps % 10 === 0;
          if (count.animate) count.animate([{ transform: 'scale(' + (ten ? 1.5 : 1.15) + ')' }, { transform: 'none' }], { duration: ten ? 300 : 120, easing: 'ease-out' });
          return m.taps;
        });
        box.append(count);
      },
      tug: function (box, ev, you) {
        add(box, node('p', 'mg-teamband team' + you.team, t('tugYourTeam', { team: tugName(you.team) })), ropeNode(you.team - you.team % 2));
        timer(box);
        var pulls = 0;
        dome(box, 'team' + you.team, function () { m.buf += 1; pulls += 1; return pulls; });
      },
      react: function (box, ev, you, score) {
        if (score == null && m.sent) score = m.value;
        if (score != null) return box.append(node('p', 'mg-strong', score < 0 ? T.reactEarly : t('reactMs', { ms: score })));
        var go = ev.stage === 'go';
        box.append(raceLights(go));
        press(domeButton(box, go ? 'is-go' : 'is-wait', go ? T.reactGo : T.reactWait), function () {
          submit(d.state().ev.stage === 'go' ? Math.round(elapsed()) : -1);
        });
      },
      seconds: function (box, ev, you, score) {
        if (ev.stage === 'reveal') {
          var mine = ev.times[d.state().meId];
          if (mine == null) return add(box, node('p', 'mg-strong', T.syncMissed), gotLine(0));
          return add(box, node('p', 'mg-taps', t('secondsResult', { s: (mine / 1000).toFixed(2) })), node('p', 'mg-strong', offText(mine - ev.target * 1000)), gotLine(you.got || 0));
        }
        if (score != null || m.sent) return box.append(node('p', 'mg-strong', t('secondsResult', { s: ((score || m.value || 0) / 1000).toFixed(2) })));
        box.append(node('p', 'mg-strong', t('secondsTarget', { n: ev.target })));
        box.append(clockNode());
        press(big(box, T.secondsStop, 'is-stop'), function () {
          if (elapsed() < 250) return; // 一開始就手滑按到
          submit(Math.round(elapsed()));
        });
      },
      minority: function (box, ev, you, score) {
        var q = T.minorityQs[ev.q % T.minorityQs.length];
        box.append(node('p', 'mg-q', q[0]));
        if (ev.stage === 'reveal') {
          if (score == null) return add(box, node('p', 'mg-strong', T.minorityMissed), gotLine(0));
          var few = ev.votes[score] < ev.votes[1 - score];
          var even = ev.votes[0] === ev.votes[1];
          return add(box, node('p', 'mg-strong', ev.votes[1 - score] === 0 ? T.minorityNone : even ? T.minorityEven : few ? T.minorityIn : T.minorityOut), gotLine(you.got || 0));
        }
        if (score != null) return add(box, node('p', 'mg-strong', q[score + 1]), node('p', 'mg-line', T.minorityPicked));
        timer(box);
        [1, 2].forEach(function (k) {
          big(box, (k === 1 ? 'A　' : 'B　') + q[k], 'is-opt').addEventListener('click', function () { submit(k - 1); });
        });
      },
      draw: function (box, ev, you, score) {
        // 五張蓋著的牌選一張，翻開就是你的數字（老闆 12/10）
        var hand = node('div', 'mg-hand' + (score != null ? ' is-done' : ''));
        [0, 1, 2, 3, 4].forEach(function (k) {
          var c = node('button', 'mg-hcard' + (m.card === k ? ' is-pick' : ''));
          c.type = 'button';
          c.append(node('i'), node('b', '', score != null && m.card === k ? String(score) : '?'));
          c.disabled = score != null || m.sent;
          c.addEventListener('click', function () { m.card = k; submit(1); });
          hand.append(c);
        });
        if (score == null) timer(box);
        add(box, node('p', 'mg-line', score != null ? drawText(you) : T.drawPickCard), hand);
      },
      chicken: function (box, ev, you, score) {
        if (score == null && m.sent) score = m.value;
        if (score != null) return box.append(node('p', 'mg-strong', score === -1 ? T.chickenNotHeld : t('chickenReleased', { s: (score / 1000).toFixed(2) })));
        box.append(node('p', 'mg-strong', T['chickenItem' + fireOf(ev)]), fireNode(ev));
        var b = domeButton(box, 'is-chicken' + (m.holding ? ' is-holding' : ''), '');
        var label = b.querySelector('.mg-cap');
        label.textContent = m.holding ? T.chickenHolding : T.chickenHold;
        press(b, function (e) {
          try { b.setPointerCapture(e.pointerId); } catch (err) { /* 舊瀏覽器 */ }
          if (d.state().ev.stage === 'fuse') return; // 引信開始後才按：不算
          m.holding = true;
          b.classList.add('is-holding');
          label.textContent = T.chickenHolding;
          buzz(30);
        });
        var release = function () {
          if (!m.holding) return;
          m.holding = false;
          if (d.state().ev.stage === 'fuse') return submit(Math.round(elapsed()));
          b.classList.remove('is-holding');
          label.textContent = T.chickenHold;
        };
        b.addEventListener('pointerup', release);
        b.addEventListener('pointercancel', release);
      },
      color: phoneColor,
      relay: function (box, ev, you) {
        box.append(teamLine(you));
        press(domeButton(box, 'is-lamp team' + you.team, ''), function () {
          var e = d.state().ev;
          var l = e.lights && e.lights[you.team];
          if (e.stage !== 'play' || !l || l.holder !== d.state().meId || m.passed === l.n + '') return;
          m.passed = l.n + '';
          post({ v: Math.round(performance.now() - m.litAt) }); // 燈亮到按下去花多久，在手機上量才不會算到網路延遲
          phoneUpdate(box, e);
        });
        box.append(node('p', 'mg-strong', ''));
      },
      sync: function (box, ev, you, score) {
        box.append(teamLine(you));
        if (ev.stage === 'reveal') {
          var off = ev.hits[d.state().meId];
          var s = (Math.abs(off || 0) / 1000).toFixed(2);
          return add(box, node('p', 'mg-strong' + (Math.abs(off) <= 100 ? ' is-good' : ''), off == null ? T.syncMissed : Math.abs(off) <= 40 ? T.syncPerfect : t(off < 0 ? 'syncEarly' : 'syncLate', { s: s })),
            gotLine(you.got || 0));
        }
        if (score != null || m.sent) return box.append(node('p', 'mg-line', T.miniSent));
        press(domeButton(box, 'is-long team' + you.team, T.syncButton), function () {
          if (elapsed() < SYNC_LEAD + SYNC_SHOWN * ev.p) return; // 還在數前四拍：手滑不算
          submit(Math.round(elapsed()));
        });
        box.append(node('p', 'mg-line', T.syncPhone));
      },
    };

    function paintRelayPhone(box, ev) {
      var you = d.state().you;
      var b = box.querySelector('.is-lamp');
      if (!b || !you) return;
      var l = ev.lights[you.team];
      var lit = l.holder === d.state().meId && m.passed !== l.n + '';
      if (lit && !b.classList.contains('is-lit')) {
        m.litAt = performance.now();
        buzz(80);
      }
      b.classList.toggle('is-lit', lit);
      b.querySelector('.mg-cap').textContent = lit ? T.relayPress : '💡';
      box.querySelector('.mg-strong').textContent = l.done != null ? T.relayDone : l.n + ' / ' + ev.goal;
    }

    /* ---------- 拍顏色 ----------
     * 相機畫面只在這支手機上，取中間圈圈的平均顏色送出去，照片不離開手機。
     * 開不了即時相機的（沒給權限、App 內建瀏覽器、本機 http 測試）改用系統相機拍一張；都不想開就用調的。
     */

    var cam = { stream: null, failed: false };
    var shot = { hex: null, palette: false, sent: false };
    var canLive = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

    function openCamera() {
      if (!canLive) return Promise.resolve(false);
      return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (stream) {
        var ev = d.state().ev;
        // 按允許的時候這關已經結束：馬上關掉，不要讓相機燈一直亮
        if (!ev || ev.type !== 'color' || ['ready', 'shoot'].indexOf(ev.stage) < 0) {
          stream.getTracks().forEach(function (tr) { tr.stop(); });
          return false;
        }
        cam.stream = stream;
        return true;
      }).catch(function () {
        cam.failed = true;
        return false;
      });
    }

    function closeCamera() {
      if (cam.stream) cam.stream.getTracks().forEach(function (tr) { tr.stop(); });
      cam = { stream: null, failed: false };
    }

    // 說明那頁手機上要先準備的東西：分到哪一隊、先開相機
    function phoneReady(box, ev) {
      var you = d.state().you;
      if (you && you.team != null) box.append(teamLine(you));
      if (ev.type !== 'color') return;
      if (canLive) {
        var b = node('button', 'btn btn-lg btn-solid btn-block', T.colorOpenFirst);
        b.type = 'button';
        b.addEventListener('click', function () {
          b.disabled = true;
          openCamera().then(function (ok) { if (ok) b.textContent = T.colorReady; });
        });
        box.append(b);
      }
      box.append(node('p', 'hint', T.colorPrivacy));
    }

    // 圈圈範圍的平均顏色：縮小畫到 40×40，太亮的反光和太暗的影子先去掉
    function averageColor(source, w, h) {
      var side = Math.min(w, h) * 0.34;
      var c = document.createElement('canvas');
      c.width = c.height = 40;
      var g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 40, 40);
      var data = g.getImageData(0, 0, 40, 40).data;
      var px = [];
      for (var i = 0; i < data.length; i += 4) px.push([data[i], data[i + 1], data[i + 2]]);
      px.sort(function (a, b) { return a[0] + a[1] + a[2] - b[0] - b[1] - b[2]; });
      px = px.slice(Math.floor(px.length * 0.15), Math.ceil(px.length * 0.85));
      var sum = [0, 0, 0];
      px.forEach(function (p) { for (var k = 0; k < 3; k += 1) sum[k] += p[k]; });
      return toHex(sum.map(function (x) { return x / px.length; }));
    }

    function toHex(rgb) {
      return '#' + rgb.map(function (x) { return Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0'); }).join('');
    }

    function hslHex(h, s, l) {
      var a = (s / 100) * Math.min(l / 100, 1 - l / 100);
      return toHex([0, 8, 4].map(function (n) {
        var k = (n + h / 30) % 12;
        return 255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
      }));
    }

    function swatch(hex) {
      var n = node('span', 'mg-swatch');
      n.style.background = hex;
      return n;
    }

    function comparePair(target, mine, palette) {
      var row = node('div', 'mg-pair');
      [[T.colorTarget, target], [palette ? T.colorMineMix : T.colorMine, mine]].forEach(function (x) {
        var item = node('figure');
        item.append(swatch(x[1]), node('figcaption', '', x[0]));
        row.append(item);
      });
      return row;
    }

    function sendColor() {
      var ev = d.state().ev;
      if (shot.sent || !shot.hex || !ev || ev.type !== 'color') return;
      shot.sent = true;
      m.sent = true;
      post({ hex: shot.hex, palette: shot.palette });
      closeCamera();
      d.render();
    }

    function phoneColor(box, ev, you, score) {
      var mine = score || (shot.sent ? shot : null);
      if (mine) return add(box, comparePair(ev.color.hex, mine.hex, mine.palette), node('p', 'mg-line', T.miniSent));
      if (ev.stage === 'collect') return box.append(node('p', 'mg-line', T.miniLook));
      timer(box);
      var ui = node('div', 'mg-cam');
      box.append(ui);
      drawColorUi(ui, ev, cam.stream ? 'live' : 'start');
    }

    function drawColorUi(ui, ev, mode) {
      ui.replaceChildren();
      var button = function (cls, text, fn) {
        var b = node('button', 'btn ' + cls, text);
        b.type = 'button';
        b.addEventListener('click', fn);
        ui.append(b);
        return b;
      };
      var back = function () { return cam.stream ? 'live' : 'start'; };
      var took = function (hex) {
        shot.hex = hex;
        shot.palette = false;
        drawColorUi(ui, ev, 'check');
      };
      if (mode === 'check') {
        ui.append(comparePair(ev.color.hex, shot.hex, false));
        button('btn-lg btn-solid btn-block', T.colorSend, sendColor);
        button('btn-secondary btn-block', T.colorRetake, function () { drawColorUi(ui, ev, back()); });
        return;
      }
      if (mode === 'palette') {
        var pair = comparePair(ev.color.hex, '#999999', true);
        var mix = pair.querySelectorAll('.mg-swatch')[1];
        var v = [Math.floor(Math.random() * 360), 50, 50];
        ui.append(pair);
        var paint = function () {
          shot.hex = hslHex(v[0], v[1], v[2]);
          shot.palette = true;
          mix.style.background = shot.hex;
        };
        [[T.colorHue, 359], [T.colorSat, 100], [T.colorLight, 100]].forEach(function (x, i) {
          var label = node('label', 'mg-slide');
          var input = node('input', i === 0 ? 'is-hue' : '');
          input.type = 'range';
          input.min = 0;
          input.max = x[1];
          input.value = v[i];
          input.addEventListener('input', function () { v[i] = Number(input.value); paint(); });
          label.append(node('span', '', x[0]), input);
          ui.append(label);
        });
        paint();
        button('btn-lg btn-solid btn-block', T.colorSend, sendColor);
        button('btn-ghost btn-sm', T.colorBackCamera, function () { shot.hex = null; drawColorUi(ui, ev, back()); });
        return;
      }
      var target = node('div', 'mg-phone-target');
      target.style.background = ev.color.hex;
      ui.append(target);
      if (mode === 'live') {
        var view = node('div', 'mg-view');
        var video = node('video');
        video.muted = true;
        video.playsInline = true;
        video.setAttribute('playsinline', '');
        video.srcObject = cam.stream;
        video.play().catch(function () {});
        view.append(video, node('span', 'mg-aim'));
        ui.append(view, node('p', 'hint', T.colorAim));
        button('btn-lg btn-solid btn-block', T.colorSnap, function () {
          if (video.videoWidth) took(averageColor(video, video.videoWidth, video.videoHeight));
        });
      } else {
        var file = node('input');
        file.type = 'file';
        file.accept = 'image/*';
        file.setAttribute('capture', 'environment');
        file.hidden = true;
        file.addEventListener('change', function () {
          if (!file.files[0]) return;
          var img = new Image();
          var url = URL.createObjectURL(file.files[0]);
          img.onload = function () {
            URL.revokeObjectURL(url);
            took(averageColor(img, img.naturalWidth, img.naturalHeight));
          };
          img.src = url;
        });
        ui.append(file);
        var open = button('btn-lg btn-solid btn-block', T.colorOpen, function () {
          if (cam.failed || !canLive) return file.click();
          open.disabled = true;
          openCamera().then(function (ok) { if (ui.isConnected) drawColorUi(ui, ev, ok ? 'live' : 'start'); });
        });
        ui.append(node('p', 'hint', T.colorPrivacy));
      }
      button('btn-ghost btn-sm', T.colorPalette, function () { drawColorUi(ui, ev, 'palette'); });
    }

    /*
     * 大螢幕放不下就整塊一起縮小，任何畫面都不會被切掉（老闆 12/23：公布答案常常卡到）。
     * 盯著 box 的內容，換畫面、多了答對的人、視窗變大小都會重算；skip 回傳 true 的畫面不管（本來就設計成會捲的）。
     */
    function autoFit(box, skip) {
      function fit() {
        var kids = [].filter.call(box.children, function (n) { return getComputedStyle(n).position !== 'absolute'; });
        kids.forEach(function (n) { n.style.zoom = ''; });
        if (!kids.length || box.hidden || skip()) return;
        var css = getComputedStyle(box);
        var room = box.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) - (parseFloat(css.rowGap) || 0) * (kids.length - 1);
        if (room < 50) return;
        // 縮小後一排放得下更多東西，高度會再變，所以算兩三次
        for (var i = 0, k = 1; i < 3; i += 1) {
          var used = kids.reduce(function (sum, n) { return sum + n.getBoundingClientRect().height; }, 0);
          if (used <= room + 1) return;
          k = Math.max(0.5, k * room / used * 0.995);
          kids.forEach(function (n) { n.style.zoom = k; });
        }
      }
      new MutationObserver(function (list) {
        // 倒數每秒換字，不用重算
        if (list.some(function (r) { return !(r.target.closest && r.target.closest('.mg-count, .ev-count, .mg-pluses')); })) fit();
      }).observe(box, { childList: true, subtree: true });
      addEventListener('resize', fit);
    }

    return {
      icon: ICON,
      autoFit: autoFit,
      title: function (type) { return ICON[type] + ' ' + t('mini_' + type); },
      isPlaying: function (ev) { return !!ev && PLAYING.indexOf(ev.stage) >= 0; },
      onStage: onStage,
      teamLine: teamLine,
      steps: steps,
      tick: tick,
      reset: function () { m = fresh(''); closeCamera(); clearJoker(); clearBeats(); },
      hostKey: hostKey,
      host: host,
      hostUpdate: hostUpdate,
      taps: taps,
      phoneKey: phoneKey,
      phone: phone,
      phoneUpdate: phoneUpdate,
      phoneReady: phoneReady,
      swatch: swatch,
      comparePair: comparePair,
    };
  };
  window.WoohopMinis.ICON = ICON;
})();
