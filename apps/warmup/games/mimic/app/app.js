/*
 * 聲音模仿大賽（CONCEPT.md）。一支手機傳著玩：大家聽同一個聲音、輪流用嘴巴學，全部錄完連播，最後公布分數。
 *
 *   setup → rules → play（listen → turn × 人數 → show → score，每個聲音跑一次）→ end（頒獎台＋懲罰）
 *   玩家出題（game.own）：每一輪多一段 make，一個人錄聲音，其他人學；每個人出一題
 *   一個人：setup → play（listen → turn → show → score）一直重複，沒有 rules、end
 *
 * 錄音機是全站共用的 Leader.recorder；評分 score.js、畫線 stage.js、題目 sounds.js。
 * 錄音只在記憶體，不上傳。**沒有配樂**：會蓋掉要學的聲音，也會被錄進去。
 */
(function () {
  'use strict';

  var T = window.MIMIC.T;
  var BASE = window.MIMIC.base;
  var LANG = window.MIMIC.lang;
  var W = window.Woohop;
  var Leader = window.Leader;
  var SOUNDS = window.MimicSounds.LIST.filter(function (s) { return !s.langs || s.langs.indexOf(window.MIMIC.lang) >= 0; });

  var RATE = 32000; // 合成聲音的取樣率
  var MAX_SEC = 5;
  var PLAYERS_MAX = 8; // 顏色也只有 8 種
  var OWN_MAX = 6; // 玩家出題最多幾個人：每個人都要出一題，人太多會玩很久
  // 人用這個顏色認，全場固定（1 號在 index 0）。公布時的線也用這個顏色，所以要夠深、彼此分得開
  var COLORS = ['#6f8ff5', '#f8923f', '#3db88e', '#ee7fd0', '#f7c62f', '#a97dea', '#ea5f55', '#45bfe0'];

  var prep = { players: 4, rounds: 3, by: 'phone', names: [] }; // by：誰出題，phone 手機／players 玩家
  var screen = 'setup';
  var phase = 'listen';
  var game = null; // { solo, own, rounds, round, sound, order, turn, takes, totals, best, friend }。takes 用玩家當 index，出題的人那格是空的
  var bag = []; // 還沒出過的聲音，抽完才重洗
  var gameNumber = 0;
  var picked = null; // 公布分數後選到哪一個人（重播、分享用）

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (id) { return document.getElementById(id); };
  var views = { setup: $('view-setup'), rules: $('view-rules'), play: $('view-play'), end: $('view-end') };

  if ($('view-ask')) { views.ask = $('view-ask'); views.link = $('view-link'); }
  var Link = null; // 出題傳給朋友（link.js），這個語言有文案才有

  function fill(s, v) {
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; });
  }
  function track(name, params) {
    if (typeof gtag === 'function') gtag('event', name, params || {});
  }
  function make(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function label(btn, text) { (btn.querySelector('span') || btn).textContent = text; }
  // 有填暱稱就用暱稱，沒填用「1 號」
  function seat(i) { return fill(T.player, { n: i + 1 }); }
  function who(i) { return (prep.players > 1 && prep.names[i]) || seat(i); }
  function badge(i) {
    var b = make('span', 'badge-n', String(i + 1));
    b.style.setProperty('--who', COLORS[i]);
    return b;
  }
  function wordFor(p) { return T.words.filter(function (w) { return p >= w[0]; })[0][1]; }

  // ---------- 聲音 ----------

  var ctx = null;
  var live = []; // 排好或正在播的聲音，hush() 一次停掉
  var refs = {}; // id → AudioBuffer（題目）

  // AudioContext 一定要在使用者點擊裡建立，iOS 才會出聲
  function audio() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  // iPhone 靜音鍵：切回頁面時重建（game.js 的 Leader.resetAudio 會叫到這裡）。AudioBuffer 不綁 context，換新的照樣能播
  Leader.onAudioReset(function () {
    if (live.length) return;
    Leader.closeAudio(ctx);
    ctx = null;
  });

  function hush() {
    live.forEach(function (s) { try { s.stop(); } catch (e) { /* 已經停了 */ } });
    live = [];
  }
  function keep(src) {
    live.push(src);
    src.onended = function () { live = live.filter(function (s) { return s !== src; }); };
  }
  // 播一段（從 from 秒開始播 sec 秒）；每個人錄的大小聲不一樣，都拉到差不多
  function playAt(buf, at, from, sec) {
    var d = buf.getChannelData(0);
    var peak = 0;
    for (var i = 0; i < d.length; i += 1) peak = Math.max(peak, Math.abs(d[i]));
    var src = ctx.createBufferSource();
    var gain = ctx.createGain();
    gain.gain.value = Math.min(12, 0.8 / (peak || 1));
    src.buffer = buf;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(at, from || 0, sec || buf.duration);
    keep(src);
  }
  function beep(at, hz, len, vol) {
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(vol, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + len);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(at);
    osc.stop(at + len);
    keep(osc);
  }

  function soundById(id) { return SOUNDS.filter(function (s) { return s.id === id; })[0]; }
  // 題目的聲音：有檔案的下載一次就記著，讀不到（網路斷了）又有合成版就用合成的
  function loadSound(sound) {
    if (refs[sound.id]) return Promise.resolve(refs[sound.id]);
    var done = function (buf) { refs[sound.id] = buf; return buf; };
    var synth = function () {
      var x = sound.make(RATE);
      var buf = audio().createBuffer(1, x.length, RATE);
      buf.copyToChannel(x, 0);
      return done(buf);
    };
    if (!sound.src) return Promise.resolve(synth());
    return fetch(BASE + '/' + sound.src).then(function (r) {
      if (!r.ok) throw new Error(String(r.status));
      return r.arrayBuffer();
    }).then(function (data) { return audio().decodeAudioData(data); }).then(done).catch(function (e) {
      if (!sound.make) throw e;
      return synth();
    });
  }

  function drawSound() {
    if (!bag.length) {
      bag = SOUNDS.slice();
      for (var i = bag.length - 1; i > 0; i -= 1) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp;
      }
      // 重洗後第一個不要跟剛剛那個一樣
      if (game && game.sound && bag[bag.length - 1] === game.sound) bag.unshift(bag.pop());
    }
    return bag.pop();
  }

  // ---------- 一個聲音：聽 ----------

  function setPhase(next) {
    phase = next;
    views.play.setAttribute('data-phase', next);
    window.scrollTo(0, 0);
  }

  // own：玩家出題，每個人出一題，出題的人那一題不用學
  // link：朋友傳來的題目（link.js），流程跟一個人玩一樣，多了暱稱和排行榜
  function startGame(solo, sound, friend, own, link) {
    if (Link && !link) Link.clear();
    gameNumber += 1;
    game = { solo: solo, own: Boolean(own), rounds: own ? prep.players : prep.rounds, round: 0, sound: null, order: [], turn: 0, takes: [], totals: [], best: {}, friend: friend, link: link || null };
    for (var i = 0; i < (solo ? 1 : prep.players); i += 1) game.totals.push(0);
    showScreen('play');
    startRound(sound);
    track('mimic_game_started', { game_number: gameNumber, players: game.totals.length, mode: link ? 'link' : solo ? 'solo' : own ? 'own' : 'one', rounds: solo ? 0 : game.rounds, from_challenge: friend == null ? 'no' : 'yes' });
  }

  function startRound(sound) {
    var count = game.totals.length;
    hush();
    game.turn = 0;
    game.takes = [];
    // 每個聲音換人先學：後面的人聽過別人怎麼學，比較占便宜
    game.order = game.totals.map(function (_, i) { return (i + game.round) % count; });
    $('round-no').hidden = game.solo;
    $('round-no').textContent = fill(T.roundLabel, { n: game.round + 1, total: game.rounds });
    if (game.own) {
      startMake(game.order.shift());
      return;
    }
    game.sound = sound || drawSound();
    startListen();
  }

  function soundName() { return game.link ? game.link.title : game.own ? fill(T.ownSound, { who: who(game.sound.maker) }) : T.sounds[game.sound.id]; }

  function startListen() {
    $('sound-name').textContent = soundName();
    $('sound-art').innerHTML = game.link ? recArt() : game.own ? makerArt(COLORS[game.sound.maker]) : (ART[game.sound.id] || ART.any)();
    // 朋友的題目有放圖片：換掉小人插圖；圖片載不到就照樣用插圖
    var pic = $('sound-pic');
    var showPic = function (on) { pic.hidden = !on; $('sound-art').style.display = on ? 'none' : ''; };
    showPic(false);
    pic.onload = function () { showPic(true); };
    pic.onerror = function () { showPic(false); };
    if (game.link && game.link.pic) { pic.alt = game.link.picAlt; pic.src = game.link.pic; } else pic.removeAttribute('src');
    $('listen-hint').textContent = game.solo ? T.listenHintSolo : T.listenHint;
    $('go').textContent = game.solo ? T.goSolo : fill(T.goFirst, { who: who(game.order[0]) });
    $('go').hidden = true; // 聽過一次才出現
    label($('hear'), T.hearButton);
    $('hear').className = 'btn btn-lg btn-solid';
    setPhase('listen');
  }

  // ---------- 玩家出題：錄一個聲音給大家學，錄到滿意為止 ----------

  // 不知道錄什麼就抽一個點子：紅的梗先出，抽完才輪到其他的。只有文字，聲音由玩家自己學，不會有版權問題
  var ideas = [];
  function nextIdea() {
    if (!ideas.length) {
      [T.ideas.more, T.ideas.hot].forEach(function (list) {
        ideas = ideas.concat(list.map(function (s) { return [Math.random(), s]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (p) { return p[1]; }));
      });
    }
    track('mimic_idea_drawn', { game_number: gameNumber });
    return ideas.pop();
  }
  // 整條是一顆按鈕：先問要不要點子，按了就換成點子，再按換下一個（老闆 12/29：框和按鈕分開很突兀）
  function resetIdea(chip) {
    label(chip, T.ideaButton);
    chip.classList.remove('has-idea');
    chip.removeAttribute('aria-label');
  }
  function drawIdea() {
    var idea = nextIdea();
    label(this, idea);
    this.classList.add('has-idea');
    this.setAttribute('aria-label', idea + ' ' + T.ideaAgain);
  }
  function showIdeas(on) {
    $('idea-draw').hidden = !on;
    resetIdea($('idea-draw'));
  }

  function startMake(maker) {
    showIdeas(true);
    game.sound = { id: 'own', maker: maker };
    delete refs.own;
    rec.reset();
    $('rec-root').hidden = false;
    $('turn-who').textContent = fill(T.makeTitle, { who: who(maker) });
    $('turn-hint').textContent = T.makeHint;
    $('turn-hint').hidden = false;
    $('turn-msg').textContent = '';
    $('own-play').hidden = true;
    $('pass').hidden = true;
    $('redo').hidden = true;
    setPhase('make');
  }

  function onMade() {
    var buf = rec.forward;
    var d = buf.getChannelData(0);
    // 自己跟自己比：沒聲音就過不了；沒有高低音的（拍手、氣音）改比節奏，先說一聲
    var self = window.MimicScore.score(d, d, buf.sampleRate, buf.sampleRate);
    if (!self.ok) {
      $('turn-msg').textContent = T.tooQuiet;
      return;
    }
    refs.own = buf;
    $('turn-msg').textContent = self.noisy ? T.makeNoPitch : T.makeDone;
    $('own-play').hidden = false;
    $('pass').textContent = T.makeUse;
    $('pass').hidden = false;
  }

  function hear() {
    if (rec.isRecording()) return;
    hush();
    Leader.stopPlaying();
    audio();
    var sound = game.sound;
    loadSound(sound).then(function (buf) {
      if (!game || game.sound !== sound || (phase !== 'listen' && phase !== 'turn') || rec.isRecording()) return;
      hush();
      playAt(buf, audio().currentTime + 0.05);
      label($('hear'), T.hearAgain);
      $('hear').className = 'btn btn-secondary';
      $('go').hidden = false;
    }).catch(function () { $('listen-hint').textContent = T.loadFailed; });
  }

  // ---------- 輪流學 ----------

  var rec = Leader.recorder($('rec-root'), { maxSec: MAX_SEC, onRecorded: onRecorded });
  // 開始錄之前先把原音停掉，不然會被錄進去（capture：要比錄音機自己的 click 早）
  $('rec-root').addEventListener('click', function () {
    hush();
    $('turn-msg').textContent = '';
    if (game && game.link) { game.takes = []; Link.recording(); }
    else if (phase !== 'make') return;
    $('own-play').hidden = true; // 出題的人在重錄：新的錄好才能用
    $('pass').hidden = true;
  }, true);

  function startTurn(again) {
    showIdeas(false);
    game.redone = again === true; // 每人每個聲音可以重錄一次
    var me = game.order[game.turn];
    hush();
    rec.reset();
    $('rec-root').hidden = false;
    $('turn-who').textContent = game.solo ? T.turnTitleSolo : fill(T.turnTitle, { who: who(me) });
    $('turn-hint').textContent = game.link ? game.link.hint : fill(T.turnHint, { name: soundName() });
    $('turn-hint').hidden = false;
    $('turn-msg').textContent = '';
    $('own-play').hidden = true;
    $('pass').hidden = true;
    $('redo').hidden = true;
    setPhase('turn');
  }

  function onRecorded() {
    if (screen === 'play' && phase === 'make') { onMade(); return; }
    var me = game && game.order[game.turn];
    if (screen !== 'play' || phase !== 'turn' || game.takes[me]) return;
    var ref = refs[game.sound.id];
    var buf = rec.forward;
    var r = window.MimicScore.score(ref.getChannelData(0), buf.getChannelData(0), buf.sampleRate, ref.sampleRate, game.sound.noisy);
    // 沒錄到聲音不算用掉機會
    if (!r.ok) {
      $('turn-msg').textContent = T.tooQuiet;
      return;
    }
    game.takes[me] = { player: me, buf: buf, r: r, points: r.total };
    if (game.link) {
      $('turn-msg').textContent = T.recorded;
      Link.recorded(game.takes[me]);
      return;
    }
    if (game.solo) {
      startShow();
      return;
    }
    // 錄完把錄音鍵收起來，只能再重錄一次（新的蓋掉舊的）；分數先不說，後面的人才沒有壓力
    $('rec-root').hidden = true;
    $('turn-hint').hidden = true;
    $('turn-msg').textContent = T.recorded;
    var last = game.turn === game.order.length - 1;
    $('pass').textContent = last ? T.showButton : fill(T.passButton, { who: who(game.order[game.turn + 1]) });
    $('pass').hidden = false;
    $('redo').hidden = game.redone;
  }

  function redo() {
    delete game.takes[game.order[game.turn]];
    startTurn(true);
  }

  function pass() {
    if (phase === 'make') {
      startListen();
      return;
    }
    if (game.turn === game.order.length - 1) {
      startShow();
      return;
    }
    game.turn += 1;
    startTurn();
  }

  // ---------- 公布：原音播一次，再一個一個播大家學的 ----------

  var show = null; // { raf, timers }
  function later(fn, sec) { show.timers.push(setTimeout(fn, Math.max(0, sec * 1000))); }
  function stopShow() {
    if (!show) return;
    cancelAnimationFrame(show.raf);
    show.timers.forEach(clearTimeout);
    show = null;
  }

  /*
   * 播一串：[{ take, orig }]，orig 是要不要先播原音。時間照 AudioContext 的時鐘走，線才跟聲音對得上；
   * 結束用 setTimeout，不靠 rAF（背景或省電時 rAF 會停）。
   */
  function playLines(list, done) {
    stopShow();
    hush();
    audio();
    show = { raf: 0, timers: [] };
    var ref = refs[game.sound.id];
    var at = ctx.currentTime + 0.35;
    var segs = [];
    list.forEach(function (it) {
      var A = it.take.r.ref;
      var B = it.take.r.mine;
      if (it.orig) {
        playAt(ref, at, A.from, A.sec);
        segs.push({ from: at, sec: A.sec, take: it.take, orig: true });
        at += A.sec + 0.5;
      }
      playAt(it.take.buf, at, B.from, B.sec);
      segs.push({ from: at, sec: B.sec, take: it.take });
      at += B.sec + 0.7;
    });
    later(done, at - 0.35 - ctx.currentTime);
    var said = '';
    (function step() {
      var now = ctx.currentTime;
      var cur = segs[0];
      segs.forEach(function (s) { if (now >= s.from - 0.25) cur = s; });
      var p = Math.max(0, Math.min(1, (now - cur.from) / cur.sec));
      if (game.solo) window.MimicStage.draw($('stage'), cur.take.r, cur.orig ? p : 1, cur.orig ? 0 : p);
      else {
        // 播過的人線留著，一條一條疊上去；公布後重聽時其他人的線一直都在
        var heard = segs.filter(function (s) { return !s.orig && s.from < cur.from; }).map(function (s) { return s.take; });
        drawLines(cur.take, cur.orig ? 0 : p, cur.orig && phase === 'show' ? p : 1, phase === 'show' ? heard : null);
      }
      var say = cur.orig ? T.showOriginal : game.solo ? T.showMine : fill(T.showPlayer, { who: who(cur.take.player) });
      if (say !== said) { said = say; $('stage-say').textContent = say; }
      if (show) show.raf = requestAnimationFrame(step);
    })();
  }

  // 數字越跳越慢，最後兩下落在分數附近，差一點點才揭曉
  function roulette(node, points, done) {
    var gap = 0.05;
    var at = 0;
    var ticks = [];
    while (at < 1.7) { ticks.push([at, Math.floor(Math.random() * 101)]); at += gap; gap *= 1.17; }
    ticks[ticks.length - 2][1] = Math.min(100, points + 9);
    ticks[ticks.length - 1][1] = Math.max(0, points - 4);
    ticks.forEach(function (k, i) {
      later(function () {
        node.textContent = k[1];
        beep(audio().currentTime, 320 + i * 22, 0.06, 0.16);
      }, k[0]);
    });
    later(done, at + 0.25);
  }
  function fanfare(points) {
    var t0 = audio().currentTime + 0.02;
    (points >= 75 ? [523, 659, 784, 1047] : points >= 35 ? [523, 659] : [330, 247]).forEach(function (hz, i) { beep(t0 + i * 0.11, hz, 0.35, 0.22); });
  }
  function pop(node) {
    node.classList.remove('is-pop');
    void node.offsetWidth;
    node.classList.add('is-pop');
  }

  function startShow() {
    picked = null;
    $('solo-score').hidden = true;
    showParts(null);
    $('solo-best').textContent = '';
    $('key-solo').hidden = !game.solo;
    $('stage-label').textContent = game.takes[game.order[0]].r.noisy ? T.stageLabelLoud : T.stageLabel;
    $('stage-note').hidden = game.takes[game.order[0]].r.noisy; // 不比音調的題目，這句用不到
    var chips = $('key-players');
    chips.textContent = '';
    if (!game.solo) game.order.slice().sort().forEach(function (i) {
      var chip = make('span', 'chip-who');
      chip.appendChild(badge(i));
      if (prep.names[i]) chip.appendChild(make('span', '', prep.names[i]));
      chips.appendChild(chip);
    });
    setPhase('show');
    var list = game.order.map(function (p, i) { return { take: game.takes[p], orig: i === 0 }; });
    playLines(list, function () { revealScores(false); });
  }

  // 多人的線：take 是現在這個人（粗線，畫到 to），heard 是其他要畫出來的人，沒給就全部
  function drawLines(take, to, orig, heard) {
    window.MimicStage.drawAll($('stage'), game.takes.filter(Boolean).map(function (t) {
      var me = t === take;
      return { r: t.r, color: COLORS[t.player], n: t.player + 1, on: me, to: me ? to : !heard || heard.indexOf(t) >= 0 ? 1 : 0 };
    }), orig);
  }
  function drawFull(take) {
    if (game.solo) window.MimicStage.draw($('stage'), take.r, 1, 1);
    else drawLines(take, 1, 1);
  }

  function revealScores(skip) {
    stopShow();
    hush();
    show = { raf: 0, timers: [] };
    if (game.solo) revealSolo(skip || reduceMotion);
    else revealAll(skip || reduceMotion);
  }

  // 線只畫音調，四項各幾分列在圖下面（沒有高低音的題目少一項）；沒給就收起來
  function showParts(take, into) {
    var box = into || $('parts');
    box.textContent = '';
    box.hidden = !take;
    if (!take) return;
    [['rhythm', T.partRhythm], ['pitch', T.partPitch], ['tone', T.partTone], ['length', T.partLength]].forEach(function (k) {
      if (take.r.parts[k[0]] === null) return;
      var v = Math.round(take.r.parts[k[0]] * 100);
      var row = make('div', 'part');
      var bar = make('div', 'progress');
      bar.appendChild(make('div'));
      bar.firstChild.style.setProperty('--p', v + '%');
      row.append(make('span', '', k[1]), bar, make('b', '', String(v)));
      box.appendChild(row);
    });
  }

  // ---------- 一個人的分數 ----------

  function revealSolo(now) {
    var take = game.takes[0];
    var id = game.sound.id;
    drawFull(take);
    $('solo-score').hidden = false;
    $('solo-word').textContent = '';
    $('solo-best').textContent = '';
    $('stage-say').textContent = T.scoring;
    var finish = function () {
      stopShow();
      $('stage-say').textContent = soundName();
      $('solo-num').textContent = take.points;
      $('solo-word').textContent = wordFor(take.points);
      pop($('solo-num'));
      fanfare(take.points);
      showParts(take);
      game.best[id] = Math.max(game.best[id] || 0, take.points);
      var f = game.friend;
      $('solo-best').textContent = f && f.id === id
        ? (take.points > f.points ? fill(T.beatFriend, { p: f.points }) : take.points === f.points ? T.tieFriend : fill(T.belowFriend, { d: f.points - take.points }))
        : fill(T.bestLine, { n: game.best[id] });
      picked = take;
      $('score-panel').hidden = true;
      $('other').hidden = Boolean(game.link);
      $('share').hidden = Boolean(game.link); // 朋友的題目用 link.js 自己的分享（傳題目連結，不傳聲音檔）
      label($('next'), T.tryAgain);
      label($('share'), T.shareSolo);
      $('share-msg').textContent = '';
      $('score-actions').hidden = Boolean(game.link); // 朋友的題目按鈕在 link.html
      setPhase('score');
      track('mimic_round_ended', { game_number: gameNumber, sound: id, players: 1, best_points: take.points });
    };
    if (now) finish();
    else roulette($('solo-num'), take.points, finish);
  }

  // ---------- 大家的分數：從最後一名往上揭曉，前兩名跑數字 ----------

  // 同分同名次
  function ranked(rows, key) {
    rows.sort(function (a, b) { return b[key] - a[key] || a.player - b.player; });
    rows.forEach(function (r, i) { r.rank = i && rows[i - 1][key] === r[key] ? rows[i - 1].rank : i + 1; });
    return rows;
  }

  function revealAll(now) {
    var rows = ranked(game.takes.filter(Boolean).map(function (t) { return { player: t.player, points: t.points, take: t }; }), 'points');
    var list = $('score-list');
    list.textContent = '';
    $('score-actions').hidden = true;
    $('score-panel').hidden = false;
    $('replay-hint').hidden = true;
    $('stage-say').textContent = T.scoring;
    drawLines(null, 0, 1);
    rows.forEach(function (row) {
      var li = make('li');
      var b = make('button', 'score-row is-wait');
      b.type = 'button';
      b.disabled = true;
      b.append(make('span', 'badge-n', '?'), make('span', 'who', ''), make('span', 'pts', '?'));
      b.insertAdjacentHTML('beforeend', '<svg class="row-play" aria-hidden="true"><use href="#i-play"/></svg>');
      b.addEventListener('click', function () { replay(row); });
      li.appendChild(b);
      list.appendChild(li);
      row.node = b;
    });
    var open = function (row) {
      var b = row.node;
      b.className = 'score-row';
      b.replaceChild(badge(row.player), b.firstChild);
      b.children[1].textContent = who(row.player);
      b.children[1].appendChild(make('small', '', wordFor(row.points)));
      b.children[2].textContent = row.points;
      drawFull(row.take);
    };
    var finish = function () {
      stopShow();
      rows.forEach(function (row) {
        if (row.node.classList.contains('is-wait')) open(row);
        row.node.disabled = false;
        game.totals[row.player] += row.points;
      });
      $('replay-hint').hidden = false;
      $('other').hidden = true;
      $('share').hidden = false;
      label($('next'), game.round + 1 >= game.rounds ? T.totalButton : game.own ? fill(T.nextMaker, { who: who(game.round + 1) }) : T.nextRound);
      $('score-actions').hidden = false;
      select(rows[0]);
      $('share-msg').textContent = '';
      track('mimic_round_ended', { game_number: gameNumber, sound: game.sound.id, players: rows.length, best_points: rows[0].points });
    };
    game.rows = rows;
    setPhase('score');
    if (now) { fanfare(rows[0].points); finish(); return; }

    var i = rows.length - 1;
    (function step() {
      if (i < 0) { later(finish, 0.2); return; }
      var row = rows[i];
      i -= 1;
      if (row !== rows[0] && row !== rows[1]) {
        later(function () { open(row); pop(row.node); beep(audio().currentTime, 440, 0.18, 0.18); step(); }, 0.8);
        return;
      }
      later(function () {
        roulette(row.node.children[2], row.points, function () { open(row); pop(row.node); fanfare(row === rows[0] ? 100 : 50); step(); });
      }, 0.7);
    })();
  }

  // 選到誰：畫面的線、分享鍵都跟著換
  function select(row) {
    picked = row.take;
    game.rows.forEach(function (r) { r.node.setAttribute('aria-pressed', String(r === row)); });
    $('stage-say').textContent = who(row.player);
    showParts(row.take);
    label($('share'), fill(T.shareButton, { who: who(row.player) }));
    drawFull(row.take);
  }
  function replay(row) {
    select(row);
    playLines([{ take: row.take, orig: true }], function () { stopShow(); drawFull(row.take); });
  }

  function next() {
    stopShow();
    hush();
    if (game.solo) {
      game.takes = [];
      startTurn();
      return;
    }
    game.round += 1;
    if (game.round < game.rounds) startRound();
    else showEnd();
  }

  // ---------- 傳給朋友：原音＋模仿接成一個聲音檔，附挑戰連結（只在手機裡做，不上傳） ----------

  var WAV_RATE = 22050;
  // 玩家出題的只放學的那段：題目可能是從別的地方播來錄的，不跟著傳出去
  function wavFor(take) {
    var parts = [[take.buf, take.r.mine]];
    if (!game.own) parts.unshift([refs[game.sound.id], take.r.ref]);
    return wavOf(parts);
  }
  // 幾段聲音 [[AudioBuffer, { from, sec }]] 接成一個 wav。格式要跟 apps/mimic-share/src/rules.js 的 isOurWav 一致
  function wavOf(parts) {
    var gap = Math.floor(WAV_RATE * 0.4);
    var pieces = parts.map(function (p) {
      var d = p[0].getChannelData(0);
      var rate = p[0].sampleRate;
      var n = Math.floor(p[1].sec * WAV_RATE);
      var out = new Float32Array(n);
      var peak = 0;
      for (var i = 0; i < n; i += 1) {
        // 取這一格的平均再縮取樣率，高音才不會變成雜音
        var a = Math.floor((p[1].from + i / WAV_RATE) * rate);
        var b = Math.max(a + 1, Math.floor((p[1].from + (i + 1) / WAV_RATE) * rate));
        var s = 0;
        for (var j = a; j < b; j += 1) s += d[j] || 0;
        out[i] = s / (b - a);
        peak = Math.max(peak, Math.abs(out[i]));
      }
      for (i = 0; i < n; i += 1) out[i] *= Math.min(12, 0.85 / (peak || 1));
      return out;
    });
    var total = pieces.reduce(function (n, p) { return n + p.length; }, gap * (pieces.length - 1));
    var v = new DataView(new ArrayBuffer(44 + total * 2));
    var str = function (at, s) { for (var i = 0; i < s.length; i += 1) v.setUint8(at + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + total * 2, true); str(8, 'WAVEfmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, WAV_RATE, true); v.setUint32(28, WAV_RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, total * 2, true);
    var from = 0;
    pieces.forEach(function (p) {
      for (var i = 0; i < p.length; i += 1) v.setInt16(44 + (from + i) * 2, Math.max(-1, Math.min(1, p[i])) * 32767, true);
      from += p.length + gap;
    });
    return new Blob([v.buffer], { type: 'audio/wav' });
  }

  function share() {
    if (!picked) return;
    var id = game.sound.id;
    // 玩家錄的聲音沒有上傳，朋友打不開同一題，只給遊戲的網址
    var url = location.origin + BASE + '/' + LANG + '/' + (game.own ? '' : '?s=' + id + '&p=' + picked.points);
    var text = fill(game.own ? T.shareTextOwn : T.shareText, { name: soundName(), p: picked.points }) + '\n' + url;
    var blob = wavFor(picked);
    var name = 'mimic-' + id + '-' + picked.points + '.wav';
    var sent = function (how) { track('mimic_shared', { sound: id, points: picked.points, method: how }); };
    var file = typeof File === 'function' ? new File([blob], name, { type: 'audio/wav' }) : null;
    $('share-msg').textContent = '';
    // 網址放在文字裡：有些 App 收到檔案時會把 url 欄位丟掉
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], text: text }).then(function () { sent('file'); }).catch(function (e) {
        if (e && e.name !== 'AbortError') save();
      });
      return;
    }
    save();
    function save() {
      var a = make('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
      var copied = navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject();
      copied.then(function () { $('share-msg').textContent = T.shareSaved; }, function () { $('share-msg').textContent = T.shareSavedOnly; });
      sent('download');
    }
  }

  // ---------- 總成績 ----------

  // 跟秒數挑戰、幸福賓果同一套頒獎台：畫面上的順序是 2、1、3
  var STEPS_PODIUM = [
    { height: 100, face: 'var(--yellow-face)', edge: 'var(--yellow-edge)' },
    { height: 70, face: 'var(--blue-face)', edge: 'var(--blue-edge)' },
    { height: 52, face: 'var(--orange-face)', edge: 'var(--orange-edge)' },
  ];
  var penalty = null;

  function showEnd() {
    var rows = ranked(game.totals.map(function (p, i) { return { player: i, points: p }; }), 'points');
    var podium = $('podium');
    podium.textContent = '';
    [1, 0, 2].filter(function (i) { return i < rows.length; }).forEach(function (i) {
      var row = rows[i];
      var step = STEPS_PODIUM[row.rank - 1];
      var col = make('div', 'col');
      if (row.rank === 1) col.insertAdjacentHTML('beforeend', '<svg class="crown" width="26" height="26" aria-hidden="true"><use href="#i-crown"/></svg>');
      var block = make('div', 'block', String(row.rank));
      block.style.cssText = 'height:' + step.height + 'px;background:' + step.face + ';border-color:' + step.edge;
      col.append(badge(row.player));
      if (prep.names[row.player]) col.append(make('span', 'podium-who', who(row.player)));
      col.append(make('span', 'podium-pts', fill(T.points, { n: row.points })), block);
      podium.appendChild(col);
    });
    var list = $('end-list');
    list.textContent = '';
    rows.slice(3).forEach(function (row) {
      var li = make('li', 'score-row');
      li.append(badge(row.player), make('span', 'who', who(row.player)), make('span', 'pts', String(row.points)));
      list.appendChild(li);
    });
    var low = rows[rows.length - 1].points;
    var losers = rows.filter(function (r) { return r.points === low; }).map(function (r) { return who(r.player); });
    $('loser').textContent = fill(T.loserLine, { names: losers.join(window.WOOHOP.t.listSep) });
    showScreen('end');
    if (!penalty) {
      penalty = Leader.penalty($('slot-root'), {
        prompts: window.MIMIC.slot.prompts,
        actions: window.MIMIC.slot.actions,
        forfeits: window.MIMIC.slot.forfeits,
        forfeitSay: function () { return T.lead.end[2]; },
        onForfeit: function (info) { track('mimic_forfeit_drawn', { game_number: gameNumber, level: info.level, special: info.special || 'none' }); },
        onPull: function (info) { track('mimic_slot_pulled', { game_number: gameNumber, kind: info.kind, mode: info.mode }); },
      });
    }
    penalty.reset(); // 要在 renderLead() 之後
    track('mimic_game_ended', { game_number: gameNumber, players: rows.length, mode: game.own ? 'own' : 'one', rounds: game.rounds, best_points: rows[0].points });
  }

  // ---------- 插圖（woohop-art.js 的畫法：粗描邊） ----------

  var line = function (d) { return '<path d="' + d + '" fill="none" ' + W.K + '/>'; };
  var waves = function (x, y, dir) {
    return line('M' + x + ' ' + (y - 8) + 'q' + 7 * dir + ' 8 0 16') + line('M' + (x + 9 * dir) + ' ' + (y - 14) + 'q' + 12 * dir + ' 14 0 28');
  };
  var note = function (x, y) { return line('M' + (x + 5) + ' ' + y + 'v-20l12 4') + '<ellipse cx="' + x + '" cy="' + y + '" rx="5.5" ry="4.5" fill="#22222c"/>'; };
  // 題目的插圖不放表情（老闆 12/28：會很好笑）：動物只有眼睛、鼻子，畫在牠本來的位置；東西沒有臉
  var eye = function (x, y, r) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#22222c"/>'; };
  var eyes = function (x1, x2, y, r) { return eye(x1, y, r) + eye(x2, y, r); };
  var nose = function (x, y) { return '<path d="M' + (x - 4) + ' ' + y + 'h8l-4 5z" fill="#EE7B6A"/>'; };
  var ART = {
    any: function () { return W.ground + W.body('<circle cx="80" cy="74" r="32"/>', '#4FB59A') + W.makeFace('wow', 80, 76, 1.8) + waves(120, 74, 1); },
    cat: function () {
      return W.ground + W.burst(26, 32, '#FFC628') + W.body('<path d="M50 62l-3-34 22 14q11-3 22 0l22-14-3 34q8 44-30 46-38-2-30-46z"/>', '#ffc27a') +
        eyes(68, 92, 70, 4.5) + nose(80, 80) + line('M52 78l-16-4M52 86l-15 4M108 78l16-4M108 86l15 4');
    },
    goat: function () {
      return W.ground + W.dot(136, 34, '#7489E6', 4) + W.body('<path d="M60 42q-18-6-16-28 16 4 24 22z"/>', '#c9b48f') + W.body('<path d="M100 42q18-6 16-28-16 4-24 22z"/>', '#c9b48f') +
        W.body('<path d="M54 50q-20-2-26 10 14 8 26 4z"/>', '#fff') + W.body('<path d="M106 50q20-2 26 10-14 8-26 4z"/>', '#fff') +
        W.body('<path d="M54 46q26-18 52 0 4 34-12 52-14 12-28 0-16-18-12-52z"/>', '#fff') + eyes(66, 94, 62, 4) + eyes(74, 86, 90, 2.4) + line('M74 106l2 12M86 106l-2 12');
    },
    mosquito: function () {
      return W.ground + W.body('<ellipse cx="60" cy="42" rx="26" ry="13" transform="rotate(24 60 42)"/>', '#d0daf9') + W.body('<ellipse cx="104" cy="42" rx="26" ry="13" transform="rotate(-24 104 42)"/>', '#d0daf9') +
        W.body('<circle cx="82" cy="72" r="25"/>', '#aebcf3') + eyes(72, 92, 70, 4.5) + line('M82 97v18') + line('M62 90l-10 16M102 90l10 16') + line('M20 82q8-10 16 0t16 0');
    },
    ambulance: function () {
      return W.ground + W.body('<rect x="58" y="22" width="18" height="12" rx="4"/>', '#EE7B6A') + line('M52 20l-8-7M67 14V6M82 20l8-7') +
        W.body('<path d="M22 34h76v64H22z"/>', '#fff') + W.body('<path d="M98 50h24l18 24v24H98z"/>', '#fbb3a8') +
        W.body('<path d="M54 50h11v10h10v11H65v10H54V71H44V60h10z"/>', '#EE7B6A') + W.body('<circle cx="48" cy="100" r="12"/>', '#8799E9') + W.body('<circle cx="112" cy="100" r="12"/>', '#8799E9');
    },
    microwave: function () {
      return W.ground + W.body('<rect x="20" y="32" width="120" height="74" rx="10"/>', '#a8dccb') + W.body('<rect x="32" y="44" width="70" height="50" rx="7"/>', '#fff') +
        line('M45 84h44') + W.body('<path d="M52 83q0-20 15-20t15 20z"/>', '#f8b98a') + '<circle cx="121" cy="54" r="6" fill="#FFC628" ' + W.K + '/><circle cx="121" cy="74" r="6" fill="#EE7B6A" ' + W.K + '/>' + line('M62 22l-6-8M80 20V9M98 22l6-8');
    },
    spring: function () {
      return W.ground + W.plus(28, 34, '#4FB59A') + line('M56 112q26 8 50-4M54 102q28 10 54-6M56 90q26 10 50-6M58 78q24 10 46-4') +
        W.body('<circle cx="80" cy="46" r="27"/>', '#fbbff5') + line('M56 42q24 14 48 0') + line('M124 58V30M116 38l8-9 8 9');
    },
    cow: function () {
      return W.ground + W.body('<path d="M56 40q-20 0-20-20 16 2 26 12z"/>', '#ffeec8') + W.body('<path d="M104 40q20 0 20-20-16 2-26 12z"/>', '#ffeec8') +
        W.body('<path d="M52 50q-22-4-30 8 16 12 32 6z"/>', '#fff') + W.body('<path d="M108 50q22-4 30 8-16 12-32 6z"/>', '#fff') +
        W.body('<path d="M52 42q28-18 56 0l2 44q-4 28-30 28t-30-28z"/>', '#fff', '<path d="M90 28h26v36q-22 4-26-36z" fill="#6b7196"/>') +
        W.body('<ellipse cx="80" cy="96" rx="30" ry="17"/>', '#ffb9a8') + eyes(65, 95, 66, 4.5) + '<circle cx="70" cy="95" r="3" fill="#22222c"/><circle cx="90" cy="95" r="3" fill="#22222c"/>';
    },
    rooster: function () {
      return W.ground + W.body('<path d="M62 40q-6-22 8-20 4-14 14-4 14-6 12 24z"/>', '#EE7B6A') + W.body('<path d="M108 62l24 8-24 10z"/>', '#FFC628') +
        W.body('<path d="M50 62q4-28 32-28t30 28q2 24-8 50H54q-8-26-4-50z"/>', '#fff') + W.body('<path d="M94 84q14 2 10 18-14 2-14-14z"/>', '#EE7B6A') + eye(94, 58, 4.5) + waves(138, 40, 1);
    },
    duck: function () {
      return W.ground + W.body('<path d="M28 82q18 6 34-4 40-14 70 6-6 30-52 30-46 0-52-32z"/>', '#FFC628') + W.body('<circle cx="98" cy="54" r="28"/>', '#FFC628') +
        W.body('<path d="M118 56q22-4 28 6-10 12-28 6z"/>', '#f8923f') + eye(104, 47, 4.5) + line('M58 90q14 14 32 2');
    },
    frog: function () {
      return W.ground + W.body('<circle cx="56" cy="40" r="15"/>', '#8fd6bf') + W.body('<circle cx="104" cy="40" r="15"/>', '#8fd6bf') +
        W.body('<path d="M28 78q0-36 52-36t52 36-52 36-52-36z"/>', '#8fd6bf') + '<circle cx="56" cy="40" r="5" fill="#22222c"/><circle cx="104" cy="40" r="5" fill="#22222c"/>' +
        eyes(74, 86, 66, 2.4) + line('M44 82q36 10 72 0');
    },
    owl: function () {
      return W.ground + W.body('<path d="M46 46l-4-26 22 12h32l22-12-4 26q10 68-34 68t-34-68z"/>', '#c9a784') + W.body('<circle cx="64" cy="58" r="16"/>', '#fff') + W.body('<circle cx="96" cy="58" r="16"/>', '#fff') +
        '<circle cx="66" cy="58" r="6" fill="#22222c"/><circle cx="94" cy="58" r="6" fill="#22222c"/>' + W.body('<path d="M74 70h12l-6 12z"/>', '#FFC628') + line('M68 94l6 6 6-6 6 6 6-6') + W.dot(134, 26, '#FFC628', 6);
    },
    cuckoo: function () {
      return W.ground + W.body('<path d="M36 56h88v58H36z"/>', '#c9a784') + W.body('<path d="M24 60l56-44 56 44z"/>', '#EE7B6A') + W.body('<path d="M62 114V84a18 18 0 0 1 36 0v30z"/>', '#5b3f2a') +
        W.body('<path d="M96 90l16 5-16 6z"/>', '#FFC628') + W.body('<circle cx="82" cy="94" r="17"/>', '#aebcf3') + eye(87, 90, 3.4);
    },
    train: function () {
      return W.ground + W.body('<path d="M40 34h16v24H40z"/>', '#6b7196') + W.body('<path d="M88 26h42v72H88z"/>', '#EE7B6A') + W.body('<path d="M26 54h66v44H26z"/>', '#6f8ff5') + W.body('<path d="M98 38h22v22H98z"/>', '#fff') +
        line('M36 66h46M36 80h46') + W.body('<circle cx="46" cy="102" r="11"/>', '#FFC628') + W.body('<circle cx="78" cy="102" r="11"/>', '#FFC628') + W.body('<circle cx="114" cy="102" r="11"/>', '#FFC628') + line('M46 26q-8-8 2-14t18 2');
    },
    alarm: function () {
      return W.ground + line('M34 34l-10-8M126 34l10-8M24 50H12M148 50h-12') + W.body('<rect x="28" y="42" width="104" height="66" rx="14"/>', '#fbbff5') + W.body('<rect x="40" y="54" width="80" height="42" rx="7"/>', '#22222c') +
        '<text x="80" y="77" text-anchor="middle" dominant-baseline="middle" font-size="27" font-weight="800" fill="#FFC628" font-family="Fredoka, Nunito, sans-serif">7:00</text>' + W.body('<rect x="62" y="30" width="36" height="12" rx="6"/>', '#EE7B6A');
    },
    police: function () {
      return W.ground + W.body('<path d="M68 26h12v14H68z"/>', '#EE7B6A') + W.body('<path d="M80 26h12v14H80z"/>', '#6f8ff5') + line('M58 22l-9-7M80 16V7M102 22l9-7') +
        W.body('<path d="M46 70l12-30h44l12 30z"/>', '#d0daf9') + W.body('<path d="M18 68h124v32H18z"/>', '#fff') + line('M80 42v26M20 84h120') + W.body('<circle cx="46" cy="102" r="12"/>', '#6b7196') + W.body('<circle cx="114" cy="102" r="12"/>', '#6b7196');
    },
    falling: function () {
      return W.ground + line('M58 14v26M80 8v26M102 14v26') + W.body('<path d="M44 52h72l-10 46q-26 12-52 0z"/>', '#f8b98a') + W.body('<path d="M38 44h84v14H38z"/>', '#f8923f');
    },
    snore: function () {
      return W.ground + W.body('<circle cx="66" cy="66" r="32"/>', '#ffdec2') + W.body('<path d="M14 80q50-16 108 6v28H14z"/>', '#6f8ff5') + line('M48 62q6 6 12 0M72 62q6 6 12 0') + W.body('<circle cx="68" cy="74" r="5"/>', '#EE7B6A') +
        line('M104 50h16l-16 16h16M128 20h12l-12 12h12');
    },
    kitten: function () {
      return W.ground + W.plus(30, 40, '#EE7B6A') + W.body('<path d="M58 70l-2-24 14 9q10-3 20 0l14-9-2 24q6 40-22 42-28-2-22-42z"/>', '#fff') + eyes(71, 89, 78, 4) + nose(80, 87) +
        W.body('<path d="M80 50l-14-8v14z"/>', '#EE7B6A') + W.body('<path d="M80 50l14-8v14z"/>', '#EE7B6A') + line('M58 82l-12-3M58 89l-11 3M102 82l12-3M102 89l11 3');
    },
    donkey: function () {
      return W.ground + W.body('<path d="M58 48q-22-20-14-42 18 8 26 34z"/>', '#b9c0dc') + W.body('<path d="M102 48q22-20 14-42-18 8-26 34z"/>', '#b9c0dc') +
        W.body('<path d="M52 44q28-16 56 0l2 42q-4 28-30 28t-30-28z"/>', '#b9c0dc') + W.body('<path d="M68 38l12-16 12 16-12 8z"/>', '#6b7196') + W.body('<ellipse cx="80" cy="96" rx="28" ry="17"/>', '#fff') +
        eyes(65, 95, 64, 4.5) + '<circle cx="71" cy="93" r="3" fill="#22222c"/><circle cx="89" cy="93" r="3" fill="#22222c"/>';
    },
    trainhorn: function () {
      return W.ground + W.body('<path d="M14 40h84q34 4 44 44v16H14z"/>', '#4FB59A') + W.body('<path d="M96 50q20 4 28 24H96z"/>', '#d0daf9') + W.body('<path d="M24 50h22v20H24z"/>', '#fff') + W.body('<path d="M56 50h22v20H56z"/>', '#fff') +
        line('M24 82h108') + W.body('<circle cx="38" cy="104" r="9"/>', '#FFC628') + W.body('<circle cx="112" cy="104" r="9"/>', '#FFC628') + line('M96 28l5-10M112 32l9-8M124 42l11-4');
    },
    door: function () {
      return W.ground + W.body('<path d="M40 12h72v102H40z"/>', '#5b3f2a') + W.body('<path d="M40 12l54 12v96l-54-6z"/>', '#f8b98a') + line('M50 32l22 5v24l-22-4zM50 72l22 4v24l-22-3z') + W.body('<circle cx="85" cy="76" r="5"/>', '#FFC628') + line('M124 50q8 8 0 16M134 42q14 16 0 32');
    },
    elise: function () { return W.ground + W.body('<path d="M14 34h84v68H14z"/>', '#FFC628') + W.body('<path d="M98 52h30l18 26v24H98z"/>', '#4FB59A') + W.body('<path d="M108 60h16l11 17h-27z"/>', '#d0daf9') + line('M35 46v44M56 46v44M77 46v44') + W.body('<circle cx="42" cy="104" r="12"/>', '#aebcf3') + W.body('<circle cx="118" cy="104" r="12"/>', '#aebcf3') + note(124, 40); },
    maiden: function () { return W.ground + W.body('<path d="M14 34h84v68H14z"/>', '#FFC628') + W.body('<path d="M98 52h30l18 26v24H98z"/>', '#4FB59A') + W.body('<path d="M108 60h16l11 17h-27z"/>', '#d0daf9') + line('M28 52h56M28 68h56M28 84h56') + W.body('<circle cx="42" cy="104" r="12"/>', '#aebcf3') + W.body('<circle cx="118" cy="104" r="12"/>', '#aebcf3') + note(112, 36) + note(136, 44); },
    fail: function () {
      return W.ground + W.body('<path d="M96 40l44-20v72l-44-20z"/>', '#FFC628') + line('M96 48H40a12 12 0 0 0 0 24h56') + note(22, 82) + note(48, 94) + note(74, 106);
    },
    drama: function () {
      return W.ground + W.body('<path d="M80 8l14 24 28-8-8 27 26 13-26 13 8 27-28-8-14 24-14-24-28 8 8-27-26-13 26-13-8-27 28 8z"/>', '#EE7B6A') + '<path d="M73 36h14l-4 30h-6z" fill="#22222c"/><circle cx="80" cy="78" r="5.5" fill="#22222c"/>';
    },
    crow: function () {
      return W.ground + W.body('<path d="M34 78q-20 2-24 16 22 4 36-6z"/>', '#6b7196') + W.body('<path d="M34 84q0-46 44-50 34 2 34 34 0 42-44 44-32-2-34-28z"/>', '#6b7196') + W.body('<path d="M110 60l30 8-30 10z"/>', '#FFC628') +
        W.body('<circle cx="86" cy="62" r="10"/>', '#fff') + '<circle cx="88" cy="63" r="3.6" fill="#22222c"/>' + line('M44 80q18 22 40 4') + '<circle cx="118" cy="26" r="3" fill="#22222c"/><circle cx="131" cy="26" r="3" fill="#22222c"/><circle cx="144" cy="26" r="3" fill="#22222c"/>';
    },
    chicken: function () {
      return W.ground + W.body('<path d="M66 26q-6-16 6-16 4-8 12 0 14-2 8 16z"/>', '#EE7B6A') + W.body('<path d="M64 24h32l4 40q18 16 10 40-30 16-60 0-8-24 10-40z"/>', '#FFC628') +
        W.body('<path d="M66 50h28l-14 20z"/>', '#f8923f') + '<circle cx="72" cy="38" r="4" fill="#22222c"/><circle cx="88" cy="38" r="4" fill="#22222c"/>' + line('M48 84l-16-8M112 84l16-8') + waves(120, 46, 1) + waves(40, 46, -1);
    },
    villain: function () {
      return W.ground + W.body('<path d="M24 116q4-40 56-44 52 4 56 44z"/>', '#6b7196') + W.body('<path d="M50 34l-8-22 22 10zM110 34l8-22-22 10z"/>', '#EE7B6A') + W.body('<circle cx="80" cy="56" r="34"/>', '#c9b3f5') +
        W.makeFace('grin', 80, 58, 2.2) + line('M62 42l12 6M98 42l-12 6');
    },
    babu: function () {
      return W.ground + W.body('<path d="M22 58q0-22 22-22 18 0 22 14l48-22v72L66 78q-4 14-22 14-22-2-22-34z"/>', '#EE7B6A') + W.body('<ellipse cx="114" cy="64" rx="10" ry="36"/>', '#FFC628') + line('M34 56q2-8 10-8') + waves(130, 64, 1);
    },
    // ---------- 經典搞笑音效 ----------
    wilhelm: function () { // 拍電影的場記板
      return W.ground + W.body('<path d="M34 54h92v56H34z"/>', '#6b7196') + W.body('<path d="M30 36l88-22 5 18-88 22z"/>', '#fff') + line('M52 31l10 17M74 25l10 17M96 20l10 17M50 74h60M50 90h34');
    },
    crazy: function () { // 張到最大的嘴
      return W.ground + W.body('<path d="M42 58q0-44 38-44t38 44q0 50-38 50T42 58z"/>', '#b5414f') + W.body('<path d="M52 34q28-20 56 0v10H52z"/>', '#fff') + W.body('<path d="M54 92q4-24 26-24t26 24q-26 24-52 0z"/>', '#ffb9a8') + waves(128, 58, 1) + waves(32, 58, -1);
    },
    woah: function () { // 雲霄飛車往下衝
      return W.ground + line('M8 40q34-22 62 16t82 48M30 40v74M62 52v62M96 90v24') + W.body('<path d="M60 26l44 30-14 22-44-30z"/>', '#EE7B6A') + W.body('<circle cx="68" cy="26" r="9"/>', '#ffdec2') + W.body('<circle cx="92" cy="42" r="9"/>', '#ffdec2') + line('M112 22l12-8M124 38l14-4');
    },
    weird: function () { // 幽浮
      return W.ground + W.body('<path d="M58 66h44l22 48H36z"/>', '#ffeec8') + W.body('<path d="M52 46q0-30 28-30t28 30z"/>', '#d0daf9') + W.body('<ellipse cx="80" cy="54" rx="56" ry="17"/>', '#4FB59A') + W.dot(50, 54, '#FFC628', 5) + W.dot(80, 58, '#FFC628', 5) + W.dot(110, 54, '#FFC628', 5);
    },
    giggle: function () { // 上發條的假牙玩具
      return W.ground + W.body('<path d="M38 50q0-26 42-26t42 26v8H38z"/>', '#EE7B6A') + W.body('<path d="M38 82h84v6q0 22-42 22T38 88z"/>', '#EE7B6A') + W.body('<path d="M46 52h68v13H46z"/>', '#fff') + W.body('<path d="M46 75h68v13H46z"/>', '#fff') + line('M63 52v13M80 52v13M97 52v13M63 75v13M80 75v13M97 75v13M122 70h14M136 60v20') + line('M24 48l-10-6M22 70H10M24 92l-10 6');
    },
    toon: function () { // 點著的炸彈
      return W.ground + W.body('<path d="M84 26l20 12-8 14-20-12z"/>', '#8799E9') + W.body('<circle cx="70" cy="76" r="37"/>', '#6b7196') + line('M95 32q10-18 26-8') + W.burst(130, 24, '#FFC628') + line('M48 66q4-14 18-16');
    },
    oops: function () { // 香蕉皮
      return W.ground + W.body('<path d="M74 30l12-4 6 40q30 8 42 40-30-2-48-24-6 22-22 30-6-22 4-38-20 4-38 24-4-28 38-38z"/>', '#FFC628') + line('M122 34l10-8M130 50l12-2M112 22l4-12');
    },
    wow: function () { // 打開的禮物
      return W.ground + W.body('<path d="M42 66h76v48H42z"/>', '#6f8ff5') + W.body('<path d="M72 66h16v48H72z"/>', '#FFC628') + W.body('<path d="M34 36l84-14 4 18-84 14z"/>', '#8799E9') + line('M56 60l-6-8M80 58v-8M104 60l6-8') + W.burst(26, 74, '#FFC628') + W.plus(138, 62, '#EE7B6A');
    },
    eggcat: function () {
      return W.ground + W.body('<path d="M28 58l-3-34 22 14q11-3 22 0l22-14-3 34q8 48-30 52-38-4-30-52z"/>', '#fff') + eyes(46, 72, 68, 4.5) + nose(59, 78) + line('M28 78l-14-3M28 86l-13 4M90 78l10-2') + W.body('<path d="M104 92q0-32 18-32t18 32q0 22-18 22t-18-22z"/>', '#ffeec8');
    },
    happycat: function () {
      return W.ground + W.body('<path d="M28 58l-3-34 22 14q11-3 22 0l22-14-3 34q8 48-30 52-38-4-30-52z"/>', '#ffc27a') + eyes(46, 72, 68, 4.5) + nose(59, 78) + line('M28 78l-14-3M28 86l-13 4M52 44v8M59 42v11M66 44v8') + W.body('<circle cx="122" cy="94" r="20"/>', '#fbbff5') + line('M106 88q16-8 32 2M108 102q14-10 30-4M122 114q14 4 26-2');
    },
    fart: function () { // 放屁坐墊
      return W.ground + W.body('<path d="M94 84l24-12v28z"/>', '#EE7B6A') + W.body('<ellipse cx="62" cy="86" rx="42" ry="26"/>', '#fbbff5') + line('M92 76q-10 10 0 20M34 74q8-6 18-7') + W.body('<path d="M108 48q-8-14 8-18 6-14 20-4 14 2 8 16-2 14-18 10-14 6-18-4z"/>', '#a8dccb') + line('M124 74l8-6M126 86h12');
    },
    partyhorn: function () { // 氣罐喇叭
      return W.ground + W.body('<rect x="46" y="54" width="34" height="58" rx="8"/>', '#6f8ff5') + W.body('<path d="M54 40h18v14H54z"/>', '#fff') + W.body('<path d="M50 24h28l40-14v44L78 40H50z"/>', '#EE7B6A') + line('M46 74h34M46 92h34') + waves(126, 32, 1);
    },
    catfight: function () { // 打成一團的煙
      return W.ground + W.body('<path d="M46 36l-8-24 24 12zM112 34l10-24-26 12z"/>', '#ffc27a') + W.body('<path d="M40 100q-24-4-18-26-8-22 18-26 10-24 36-14 26-14 40 10 26 2 20 28 10 24-18 28-18 16-38 6-24 12-40-6z"/>', '#fff') + line('M60 50l-10 24M72 50l-10 24M84 50l-10 24M96 98q22-2 22-20t-16-16') + W.burst(20, 24, '#FFC628') + W.burst(142, 26, '#EE7B6A');
    },
    hiss: function () { // 拱背炸毛的貓
      return W.ground + W.body('<path d="M112 72q24-14 14-50 20 6 22 34 0 26-28 36z"/>', '#6b7196') + W.body('<path d="M42 114V86q2-34 44-50 38 12 40 50v28h-14V90q-22-14-56 0v24z"/>', '#6b7196') + line('M70 40l-4-10M84 34V22M100 38l6-10') + W.body('<path d="M16 60l2-18 14 8h12l14-8 2 18q2 28-22 30-24-2-22-30z"/>', '#6b7196') + '<circle cx="29" cy="64" r="4.5" fill="#FFC628"/><circle cx="47" cy="64" r="4.5" fill="#FFC628"/>' + nose(38, 76);
    },
    boing: function () { // 彈跳的球
      return W.ground + line('M14 108q14-60 34-60t28 56M76 104q10-70 32-74') + W.body('<circle cx="118" cy="40" r="25"/>', '#EE7B6A') + line('M97 28q20 12 42 0M97 53q20-12 42 0') + line('M62 100l-8-8M90 100l8-8');
    },
    motorbike: function () {
      return W.ground + line('M8 56h18M4 72h16M10 88h14') + W.body('<path d="M54 58h34l14-6 14 34-20 10H52z"/>', '#EE7B6A') + W.body('<path d="M38 48h42v12H44z"/>', '#6b7196') + line('M106 56l-6-24h14') +
        W.body('<circle cx="48" cy="96" r="17"/>', '#aebcf3') + W.body('<circle cx="122" cy="96" r="17"/>', '#aebcf3');
    },
  };
  var mini = function (x, y, r, color, face) { return W.body('<circle cx="' + x + '" cy="' + y + '" r="' + r + '"/>', color) + W.makeFace(face, x, y + 1, r / 19); };
  // 玩家出題：出題的人（他的顏色）張嘴出聲
  var makerArt = function (color) { return W.ground + W.burst(26, 30, '#FFC628') + mini(80, 74, 36, color, 'wow') + waves(124, 74, 1) + waves(36, 74, -1); };
  // 出題傳給朋友的插圖（開場小圖、沒放圖片的題目、限動圖）：麥克風＋錄音紅點，一看就知道要錄音（老闆 12/29）
  var recArt = function () {
    return line('M48 54v6a32 32 0 0 0 64 0v-6') + line('M80 92v18') + line('M60 111h40') +
      W.body('<rect x="60" y="12" width="40" height="66" rx="20"/>', '#7489E6') + line('M68 36h24M68 50h24') +
      waves(122, 48, 1) + waves(38, 48, -1) + '<circle cx="136" cy="18" r="9" fill="#EE7B6A" ' + W.K + '/>';
  };
  var RULE_ART = [
    // 1. 一起聽：三個人圍著聽
    function () { return W.ground + W.burst(80, 24, '#FFC628') + line('M60 46q20-14 40 0') + mini(36, 86, 21, '#aebcf3', 'smile') + mini(80, 84, 22, '#fbbff5', 'wow') + mini(124, 86, 21, '#ffc27a', 'smile'); },
    // 2. 輪流學：對著手機張大嘴
    function () {
      return W.ground + mini(54, 76, 32, '#ffc27a', 'wow') + waves(92, 76, 1) +
        W.body('<rect x="114" y="44" width="32" height="58" rx="7"/>', '#3D54B6') + '<circle cx="130" cy="72" r="8" fill="#EE7B6A" ' + W.K + '/>';
    },
    // 3. 比誰最像：跑道上疊著一條線，旁邊 98 分
    function () {
      var d = 'M22 86q26-52 56-24t58-22';
      return W.ground + '<path d="' + d + '" fill="none" stroke="#22222c" stroke-width="28" stroke-linecap="round"/><path d="' + d + '" fill="none" stroke="#d0daf9" stroke-width="22" stroke-linecap="round"/>' +
        '<path d="' + d + '" fill="none" stroke="#22222c" stroke-width="11" stroke-linecap="round"/><path d="' + d + '" fill="none" stroke="#4FB59A" stroke-width="6" stroke-linecap="round"/>' +
        '<g><rect x="54" y="88" width="52" height="28" rx="9" fill="#FFC628" ' + W.K + '/><text x="80" y="103" text-anchor="middle" dominant-baseline="middle" font-size="17" font-weight="900" fill="#22222c" font-family="Fredoka, Nunito, sans-serif">98</text></g>';
    },
  ];

  // ---------- 畫面切換與返回鍵（照 02／03 的 history 處理） ----------

  // 出題（ask）、打開題目（link）不是主持人帶的步驟，沒有步驟頭
  var STEPS = ['setup', 'rules', 'play', 'end'];

  function showScreen(next) {
    screen = next;
    Object.keys(views).forEach(function (key) { views[key].hidden = key !== next; });
    document.body.setAttribute('data-screen', next);
    document.body.setAttribute('data-game-mode', next === 'setup' ? 'browse' : 'play');
    var title = document.querySelector('.game-bar .title');
    if (title) title.tabIndex = next === 'setup' ? 0 : -1;
    var own = prep.by === 'players';
    if (next === 'rules') Leader.ruleCards($('rule-cards'), own ? T.ruleCardsOwn : T.ruleCards, own ? [function () { return makerArt('#fbbff5'); }, RULE_ART[1], RULE_ART[2]] : RULE_ART);
    if (T.lead[next]) {
      Leader.lead(views[next].querySelector('.lead-slot'), { index: STEPS.indexOf(next), total: STEPS.length, title: T.lead[next][0], say: own && next === 'rules' ? T.leadOwnRules : T.lead[next][1] });
    }
    if (Link && next === 'setup') Link.past();
    window.scrollTo(0, 0);
    if (typeof window.trackPageView === 'function') window.trackPageView(BASE + '/' + LANG + '/' + next);
  }

  function pushGameState() { history.pushState({ mimic: 'game' }, ''); }

  function leaveGame() {
    stopShow();
    hush();
    phase = 'listen'; // 錄到一半離開：錄音停下來才會叫 onRecorded，這時已經不是 turn，不會被收進去
    rec.reset();
    game = null;
    picked = null;
  }
  function backToSetup() {
    leaveGame();
    if (Link) Link.clear();
    showScreen('setup');
  }

  var modal = $('leave-modal');
  function goBack(fromPop) {
    if (Link && Link.closeModal()) { // 有視窗開著：返回只關視窗
      if (fromPop) history.pushState(history.state, '', Link.url());
      return;
    }
    if (modal.open) {
      modal.close();
      if (fromPop) pushGameState();
      return;
    }
    if (screen === 'setup') {
      if (!fromPop) location.href = '/' + LANG + '/games/';
      return;
    }
    // 已經有人錄過就先確認；一個人玩沒有要保留的成績，直接回
    var busy = screen === 'play' && !game.solo && (game.round > 0 || game.takes.some(Boolean) || Boolean(game.own && refs.own) || rec.isRecording());
    if (Link && Link.busy()) busy = true;
    if (busy) {
      if (fromPop) pushGameState();
      if (typeof modal.showModal === 'function') modal.showModal();
      else confirmLeave();
      return;
    }
    backToSetup();
    if (!fromPop) history.back();
  }
  function confirmLeave() {
    if (modal.open) modal.close();
    backToSetup();
    history.back();
  }

  // ---------- 綁定 ----------

  function syncSetup() {
    $('players-value').textContent = String(prep.players);
    $('players-less').disabled = prep.players <= 1;
    var own = prep.by === 'players' && prep.players > 1;
    $('players-more').disabled = prep.players >= (own ? OWN_MAX : PLAYERS_MAX);
    $('solo-hint').hidden = prep.players > 1;
    $('by-field').hidden = prep.players === 1;
    $('rounds-field').hidden = prep.players === 1 || own;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="by"]'), function (input) {
      input.checked = input.value === prep.by;
      input.disabled = input.value === 'players' && prep.players > OWN_MAX;
    });
    $('by-hint').textContent = own ? fill(T.byPlayersHint, { n: prep.players }) : prep.players > OWN_MAX ? fill(T.byTooMany, { n: OWN_MAX }) : T.byPhoneHint;
    syncNames();
  }
  // 暱稱欄位跟著人數增減，已填的保留（跟狼人殺助手同一套）
  function syncNames() {
    var list = $('name-list');
    $('names-field').hidden = prep.players === 1;
    while (list.children.length < prep.players) addName(list, list.children.length);
    while (list.children.length > prep.players) list.lastChild.remove();
  }
  function addName(list, i) {
    var li = make('li');
    var input = make('input', 'input');
    input.type = 'text';
    input.maxLength = 8;
    input.autocomplete = 'off';
    input.placeholder = seat(i);
    input.value = prep.names[i] || '';
    input.setAttribute('aria-label', seat(i));
    input.addEventListener('input', function () { prep.names[i] = input.value.trim(); });
    li.appendChild(input);
    list.appendChild(li);
  }
  $('names-toggle').addEventListener('click', function () {
    var open = $('names-panel').hidden;
    $('names-panel').hidden = !open;
    this.setAttribute('aria-expanded', String(open));
  });
  function setPlayers(n) {
    prep.players = Math.max(1, Math.min(PLAYERS_MAX, n));
    syncSetup();
  }
  $('players-less').addEventListener('click', function () { setPlayers(prep.players - 1); });
  $('players-more').addEventListener('click', function () { setPlayers(prep.players + 1); });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="rounds"]'), function (input) {
    input.checked = Number(input.value) === prep.rounds;
    input.addEventListener('change', function () { if (input.checked) { prep.rounds = Number(input.value); syncSetup(); } });
  });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="by"]'), function (input) {
    input.addEventListener('change', function () { if (input.checked) { prep.by = input.value; syncSetup(); } });
  });
  syncSetup();

  $('start').addEventListener('click', function () {
    pushGameState();
    if (prep.players === 1) startGame(true);
    else showScreen('rules');
  });
  function startMatch() {
    startGame(false, null, null, prep.by === 'players');
  }
  $('rules-next').addEventListener('click', startMatch);
  $('hear').addEventListener('click', hear);
  $('go').addEventListener('click', function () { if (!game.link || Link.named()) startTurn(); });
  $('redo').addEventListener('click', redo);
  $('pass').addEventListener('click', pass);
  $('idea-draw').addEventListener('click', drawIdea);
  $('own-play').addEventListener('click', function () {
    if (rec.isRecording() || !refs.own) return;
    hush();
    audio();
    playAt(refs.own, ctx.currentTime + 0.05);
  });
  $('skip').addEventListener('click', function () { revealScores(true); });
  $('next').addEventListener('click', next);
  $('other').addEventListener('click', function () { stopShow(); startRound(); });
  $('share').addEventListener('click', share);
  $('again').addEventListener('click', startMatch);
  $('leave-cancel').addEventListener('click', function () { modal.close(); });
  $('leave-confirm').addEventListener('click', confirmLeave);
  window.gameBack = function () { goBack(false); };
  window.addEventListener('popstate', function () { goBack(true); });

  // 切到別的 App：正在公布就直接給分數，回來才不會停在半路
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden || screen !== 'play') return;
    if (phase === 'show') revealScores(true);
    else if (!show) hush();
  });
  // 轉橫、改視窗大小：線要照新的寬度重畫
  window.addEventListener('resize', function () { if (picked && phase === 'score' && !show) drawFull(picked); });

  // 朋友傳來的挑戰連結 ?s=聲音&p=分數。只收認得的聲音和 0～100 的整數
  (function () {
    var q = new URLSearchParams(location.search);
    var sound = soundById(q.get('s'));
    if (!sound || !/^\d{1,3}$/.test(q.get('p') || '') || Number(q.get('p')) > 100) return;
    var friend = { id: sound.id, points: Number(q.get('p')) };
    $('challenge-text').textContent = fill(T.challengeText, { name: T.sounds[sound.id], p: friend.points });
    $('challenge').hidden = false;
    $('challenge-go').addEventListener('click', function () {
      pushGameState();
      startGame(true, sound, friend);
    });
  })();

  if (window.MIMIC.link) {
    Link = window.MimicLink({
      T: T, $: $, fill: fill, make: make, track: track, recArt: recArt, resetIdea: resetIdea, drawIdea: drawIdea,
      audio: audio, hush: hush, playAt: playAt, wavOf: wavOf,
      showScreen: showScreen, screen: function () { return screen; }, pushGameState: pushGameState, leaveGame: leaveGame,
      busyRecording: function () { return rec.isRecording() || Boolean(Link && Link.isRecording()); },
      show: startShow, showParts: showParts, wordFor: wordFor, pop: pop,
      startLink: function (link, buf) {
        refs.link = buf;
        startGame(true, { id: 'link' }, null, false, link);
      },
      exit: function () { backToSetup(); history.back(); },
    });
  }
  if (!Link || !Link.open()) showScreen('setup');
})();
