/*
 * 默契大考驗。手機在主持人手上，主持人不下場：出題、計時。主持人自己喊 3、2、1，手機不倒數（老闆 12/21）。
 *
 * 兩種玩法（mode）：
 *   bomb  傳炸彈：答案一樣就換下一組，現場看就知道，手機不判定，只有「答完了，下一題」。隨機爆炸，爆在哪組哪組輸 → boom
 *   timed 限時挑戰：一組連續答 seconds 秒，按「一樣！／不一樣」算分，時間到換下一組 → 全部玩完 rank 排行榜
 * 畫面：setup → rules → play → boom 或 rank
 *
 * 計時一律用絕對時刻比對（手機鎖屏也不會停）。炸彈滴答加速的分母是「最長時間」，不是實際引爆時間，
 * 不然聽聲音就猜得到快爆了（跟 games/bomb 同一套）。
 */
(function () {
  'use strict';

  var DATA = window.INSYNC;
  var T = DATA.T;
  var BASE = DATA.base;
  var LANG = DATA.lang;
  var Q = DATA.questions; // { same: [], mate: [], easy: [[題目, 選項, 選項]] }
  var W = window.Woohop;
  var Leader = window.Leader;

  var SETTINGS_KEY = 'woohop-in-sync-settings'; // 只存聲音；題目和時間每次打開都是預設
  var TIMES = [[1, 2], [2, 4], [4, 6]]; // 分鐘，預設第二個
  var EASY_RATE = 0.35; // 傳炸彈的「想一樣的」裡混這麼多二選一，免得一直卡在同一組；限時挑戰不出，比較公平
  var SECONDS = [60, 90, 120]; // 限時挑戰一組幾秒，預設 60
  var STEP_OF = { setup: 0, rules: 1, play: 2, boom: 3, rank: 3 };

  var settings = { sound: true };
  var mode = 'bomb';
  var kinds = ['same', 'mate'];
  var time = TIMES[1];
  var seconds = 60;
  var screen = 'setup';
  var decks = {}; // 每種題目各一副洗好的牌，發完才重洗（再玩一輪接著發）
  var task = null; // { kind, text, side } 或 { kind: 'easy', text, a, b }
  var roundNumber = 0;
  var round = { startedAt: 0, deadline: 0, maxMs: 0, checkId: 0, tickId: 0, asked: 0, skipped: 0 };
  var turn = { pair: 0, running: false, score: 0, lastBeep: 0 }; // 限時挑戰：現在這一組
  var scores = [];
  var actedAt = 0;
  var wakeLock = null;

  var $ = function (id) { return document.getElementById(id); };
  var views = { setup: $('view-setup'), rules: $('view-rules'), play: $('view-play'), boom: $('view-boom'), rank: $('view-rank') };
  var kindButtons = document.querySelectorAll('[data-kind]');
  var leaveModal = $('leave-modal');
  var soundButton = $('game-music');

  function fill(s, v) {
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; });
  }
  function track(name, params) {
    if (typeof gtag === 'function') gtag('event', name, params || {});
  }

  // ---------- 設定 ----------

  try {
    var saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (saved && typeof saved.sound === 'boolean') settings.sound = saved.sound;
  } catch (e) { /* 無痕模式：照樣能玩，只是記不住 */ }
  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* 同上 */ }
  }

  // 兩種題目都可以選，至少留一種
  function toggleKind(kind) {
    var i = kinds.indexOf(kind);
    if (i < 0) kinds.push(kind);
    else if (kinds.length > 1) kinds.splice(i, 1);
    syncKinds();
  }
  function syncKinds() {
    Array.prototype.forEach.call(kindButtons, function (b) {
      b.setAttribute('aria-pressed', String(kinds.indexOf(b.dataset.kind) >= 0));
    });
    // 傳炸彈的「想一樣的」會混二選一，題數一起算
    var counts = { same: Q.same.length + (mode === 'bomb' ? Q.easy.length : 0), mate: Q.mate.length };
    $('count-same').textContent = fill(T.kindCount, { n: counts.same });
    $('count-mate').textContent = fill(T.kindCount, { n: counts.mate });
    $('deck-count').textContent = fill(T.deckCount, { n: kinds.reduce(function (sum, k) { return sum + counts[k]; }, 0) });
  }
  function setMode(next) {
    mode = next;
    Array.prototype.forEach.call(document.querySelectorAll('[data-mode]'), function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    });
    $('bomb-options').hidden = mode !== 'bomb';
    $('timed-options').hidden = mode !== 'timed';
    syncKinds();
  }
  // 一排單選（炸彈時間、每組秒數共用）
  function buildSeg(root, name, values, current, labelOf, onPick) {
    values.forEach(function (v) {
      var label = document.createElement('label');
      label.className = 'seg-item';
      var input = document.createElement('input');
      input.type = 'radio';
      input.name = name;
      input.checked = v === current;
      input.addEventListener('change', function () { onPick(v); });
      label.appendChild(input);
      label.appendChild(document.createTextNode(labelOf(v)));
      root.appendChild(label);
    });
  }

  // ---------- 聲音（當場合成，AudioContext 在點擊裡建立） ----------

  var audio = null;
  function ctx() {
    try {
      if (!audio) {
        var C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        audio = new C();
      }
      if (audio.state === 'suspended') audio.resume();
      return audio;
    } catch (e) {
      return null;
    }
  }
  Leader.onAudioReset(function () { Leader.closeAudio(audio); audio = null; });

  function tone(type, freq, volume, seconds, delay) {
    if (!settings.sound) return;
    var c = ctx();
    if (!c) return;
    var t0 = c.currentTime + 0.01 + (delay || 0);
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }
  function playTick() { tone('square', 1400, 0.12, 0.045); }
  function playNext() { tone('triangle', 784, 0.25, 0.14); }
  function playBeep() { tone('triangle', 660, 0.35, 0.18); }
  function playTimeUp() { tone('triangle', 1320, 0.35, 0.3); tone('triangle', 1320, 0.35, 0.5, 0.35); }
  function playPass() { tone('triangle', 784, 0.3, 0.16); tone('triangle', 1175, 0.3, 0.3, 0.13); }
  function playMiss() { tone('triangle', 220, 0.3, 0.28); }
  function playBoom() {
    if (!settings.sound) return;
    var c = ctx();
    if (!c) return;
    var now = c.currentTime;
    var buffer = c.createBuffer(1, Math.floor(c.sampleRate * 0.9), c.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.2);
    var source = c.createBufferSource();
    source.buffer = buffer;
    var filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + 0.9);
    var gain = c.createGain();
    gain.gain.setValueAtTime(0.9, now);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    source.start(now);
  }
  function syncSound() {
    if (soundButton) soundButton.setAttribute('aria-pressed', String(settings.sound));
  }
  window.toggleMusic = function () {
    settings.sound = !settings.sound;
    saveSettings();
    syncSound();
    if (settings.sound) Leader.resetAudio();
  };

  function scheduleTick() {
    clearTimeout(round.tickId);
    var progress = Math.min(1, (Date.now() - round.startedAt) / round.maxMs);
    round.tickId = setTimeout(function () {
      if (screen !== 'play') return;
      playTick();
      scheduleTick();
    }, 1000 - 750 * progress);
  }

  // ---------- 出題 ----------

  function shuffled(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i -= 1) {
      var k = Math.floor(Math.random() * (i + 1));
      var tmp = a[i];
      a[i] = a[k];
      a[k] = tmp;
    }
    return a;
  }
  function deal(kind) {
    if (!decks[kind] || !decks[kind].length) decks[kind] = shuffled(Q[kind]);
    return decks[kind].pop();
  }
  function nextQuestion() {
    var kind = kinds[Math.floor(Math.random() * kinds.length)];
    if (mode === 'bomb' && kind === 'same' && Math.random() < EASY_RATE) {
      var q = deal('easy');
      task = { kind: 'easy', text: q[0], a: q[1], b: q[2] };
    } else {
      task = { kind: kind, text: deal(kind), side: kind === 'mate' ? (Math.random() < 0.5 ? 'left' : 'right') : '' };
    }
    round.asked += 1;
    renderTask();
  }

  function span(cls, text) {
    var s = document.createElement('span');
    s.className = cls;
    s.textContent = text;
    return s;
  }
  function renderTask() {
    var side = task.side;
    var box = document.createElement('span'); // .task-text 是 grid，內容包成一個元素才會當一段文字排
    if (task.kind === 'mate') {
      var parts = task.text.split('{p}');
      box.appendChild(document.createTextNode(parts[0]));
      box.appendChild(span('who who-' + side, side === 'left' ? T.sideLeft : T.sideRight));
      // 日文、韓文的助詞跟在人後面，題目另起一行（右の人は／昨日何時に寝た？）
      var particle = /^(ja|ko)/.test(document.documentElement.lang) && parts[1].match(/^([^\s、]{1,5})[、 ](.+)$/);
      if (particle) {
        box.appendChild(document.createTextNode(particle[1]));
        box.appendChild(document.createElement('br'));
      }
      box.appendChild(document.createTextNode(particle ? particle[2] : parts[1]));
    } else if (task.kind === 'easy') {
      box.appendChild(span('easy-q', task.text));
      box.appendChild(document.createTextNode(task.a));
      box.appendChild(span('easy-or', T.orWord));
      box.appendChild(document.createTextNode(task.b));
    } else {
      box.textContent = task.text;
    }
    $('task-text').textContent = '';
    $('task-text').appendChild(box);
    $('task-tag').className = 'task-tag tag-' + task.kind;
    $('task-tag').textContent = { same: T.tagSame, mate: T.tagMate, easy: T.tagEasy }[task.kind];
    $('pair-art').innerHTML = pairArt(side);
    $('task-hint').textContent = task.kind === 'easy' ? T.easyHint
      : task.kind === 'same' ? T.sameHint
      : side === 'left' ? T.pointLeft : T.pointRight;
  }

  // action：next 答完了（傳炸彈）、same 一樣、diff 不一樣（限時挑戰）、skip 換一題（不算題數）
  // 按下去先確認一次時間，不然會先換題才爆，看起來爆在錯的人身上
  function act(action) {
    if (Date.now() - actedAt < 400) return; // 連點兩下不要跳過一題
    if (Date.now() >= round.deadline) { checkTime(); return; }
    actedAt = Date.now();
    if (action === 'skip') {
      round.skipped += 1;
      round.asked -= 1;
    } else if (action === 'next') {
      playNext();
    } else {
      track('in_sync_judged', { round_number: roundNumber, result: action === 'same' ? 'same' : 'different', kind: task.kind });
      if (action === 'same') { turn.score += 1; playPass(); } else playMiss();
      renderClock();
    }
    nextQuestion();
  }

  // ---------- 一輪的開始與結束 ----------

  function startRound() {
    var timed = mode === 'timed';
    roundNumber += 1;
    actedAt = 0;
    round.asked = 0;
    round.skipped = 0;
    $('turn-score').hidden = !timed;
    $('turn-clock').hidden = !timed;
    $('judge-row').hidden = !timed;
    $('next-btn').hidden = timed;
    ctx();
    requestWakeLock();
    clearInterval(round.checkId);
    if (timed) {
      scores = [];
      showScreen('play');
      readyTurn(1);
    } else {
      var minMs = time[0] * 60000;
      round.startedAt = Date.now();
      round.maxMs = time[1] * 60000;
      round.deadline = round.startedAt + minMs + Math.random() * (round.maxMs - minMs);
      $('turn-card').hidden = true;
      $('play-panel').hidden = false;
      nextQuestion();
      showScreen('play');
      scheduleTick();
    }
    round.checkId = setInterval(checkTime, 200);
    track('in_sync_game_started', timed
      ? { round_number: roundNumber, mode: mode, kinds: kinds.length === 2 ? 'all' : kinds[0], seconds: seconds }
      : { round_number: roundNumber, mode: mode, kinds: kinds.length === 2 ? 'all' : kinds[0], min_minutes: time[0], max_minutes: time[1] });
  }
  function stopRound() {
    clearInterval(round.checkId);
    clearTimeout(round.tickId);
    turn.running = false;
    if (leaveModal.open) leaveModal.close();
    releaseWakeLock();
  }
  function checkTime() {
    if (screen !== 'play') return;
    if (mode === 'bomb') {
      if (Date.now() >= round.deadline) explode();
      return;
    }
    if (!turn.running) return;
    if (Date.now() >= round.deadline) { endTurn(); return; }
    renderClock();
  }

  // ---------- 限時挑戰：一組一組來 ----------

  function pairName(n) { return fill(T.pairName, { n: n }); }

  // 這一組上來之前先停在準備卡，順便公布上一組的成績
  function readyTurn(n) {
    turn.pair = n;
    turn.running = false;
    $('turn-result').hidden = n === 1;
    $('turn-result').textContent = n === 1 ? '' : fill(T.turnResult, { n: scores[n - 2] });
    $('turn-title').textContent = n === 1 ? T.turnTitle : T.turnTitleNext;
    $('turn-desc').textContent = fill(T.turnDesc, { n: seconds });
    $('turn-finish').hidden = n === 1;
    $('turn-card').hidden = false;
    $('play-panel').hidden = true;
  }
  function startTurn() {
    if (turn.running) return;
    turn.running = true;
    turn.score = 0;
    turn.lastBeep = 0;
    actedAt = 0;
    round.startedAt = Date.now();
    round.deadline = round.startedAt + seconds * 1000;
    $('turn-card').hidden = true;
    $('play-panel').hidden = false;
    ctx();
    nextQuestion();
    renderClock();
  }
  function renderClock() {
    var left = Math.max(0, Math.ceil((round.deadline - Date.now()) / 1000));
    $('turn-clock').textContent = Math.floor(left / 60) + ':' + ('0' + (left % 60)).slice(-2);
    $('turn-clock').classList.toggle('is-last', left <= 5);
    $('turn-score').textContent = fill(T.turnScore, { n: turn.score });
    // 最後 5 秒每秒嗶一聲
    if (left <= 5 && left > 0 && left !== turn.lastBeep) { turn.lastBeep = left; playBeep(); }
  }
  function endTurn() {
    turn.running = false;
    scores.push(turn.score);
    playTimeUp();
    if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
    readyTurn(turn.pair + 1);
  }
  // 沒有下一組了：主持人按「看排名」
  function finishTimed() {
    if (screen !== 'play' || turn.running || !scores.length) return;
    stopRound();
    renderRank();
    showScreen('rank');
    track('in_sync_round_ended', { round_number: roundNumber, mode: mode, pairs: scores.length, best: Math.max.apply(null, scores), asked: round.asked, skipped: round.skipped });
  }
  // 同分並列；0 分不給第一名的樣子
  function renderRank() {
    var list = scores.map(function (s, i) { return { pair: i + 1, score: s }; });
    list.sort(function (a, b) { return b.score - a.score || a.pair - b.pair; });
    $('sync-rank-list').textContent = '';
    list.forEach(function (r) {
      var place = scores.filter(function (s) { return s > r.score; }).length + 1;
      var li = document.createElement('li');
      li.className = 'sync-rank-item' + (place === 1 && r.score > 0 ? ' is-first' : '');
      li.appendChild(span('sync-rank-place', String(place)));
      li.appendChild(span('sync-rank-name', pairName(r.pair)));
      li.appendChild(span('sync-rank-score', fill(T.rankScore, { n: r.score })));
      $('sync-rank-list').appendChild(li);
    });
  }

  function durationLabel(ms) {
    var s = Math.round(ms / 1000);
    return s < 60 ? fill(T.durationSec, { s: s }) : fill(T.durationMinSec, { m: Math.floor(s / 60), s: s % 60 });
  }
  function explode() {
    stopRound();
    var elapsed = Date.now() - round.startedAt;
    $('boom-stats').textContent = fill(T.boomStats, { time: durationLabel(elapsed), n: round.asked });
    showScreen('boom');
    playBoom();
    if (navigator.vibrate) navigator.vibrate([120, 60, 240]);
    track('in_sync_round_ended', { round_number: roundNumber, mode: mode, duration_seconds: Math.round(elapsed / 1000), asked: round.asked, skipped: round.skipped });
  }

  var slotTool = null;
  function resetSlot() {
    if (!slotTool) {
      slotTool = Leader.penalty($('slot-root'), {
        prompts: DATA.slot.prompts,
        actions: DATA.slot.actions,
        forfeits: DATA.slot.forfeits,
        forfeitSay: T.lead.boom[2],
        onForfeit: function (info) {
          track('in_sync_forfeit_drawn', { round_number: roundNumber, level: info.level, special: info.special || 'none' });
        },
        sound: function () { return settings.sound; },
        onPull: function (info) { track('in_sync_slot_pulled', { round_number: roundNumber, kind: info.kind, mode: info.mode }); },
      });
    }
    slotTool.reset();
  }

  // ---------- 插圖 ----------

  function face(x, y, r, color, mood) {
    return W.body('<circle cx="' + x + '" cy="' + y + '" r="' + r + '"/>', color) + W.makeFace(mood, x, y, r / 20);
  }
  // 左藍右珊瑚，跟題目裡「左邊這位／右邊這位」同色；問隊友時另一位變淡、上面加箭頭
  function pairArt(side) {
    var dim = function (which) { return side && side !== which ? ' class="is-dim"' : ''; };
    var x = side === 'left' ? 42 : 238;
    var arrow = side ? W.body('<path d="M' + (x - 12) + ' 30h24l-12 15z"/>', '#FFC628', '', false) : '';
    return '<g' + dim('left') + '>' + face(42, 82, 27, '#7489E6', side === 'right' ? 'wow' : 'grin') + '</g>' +
      '<g' + dim('right') + '>' + face(238, 82, 27, '#EE7B6A', side === 'left' ? 'wow' : 'grin') + '</g>' + arrow +
      '<g class="pair-bomb"><svg x="72" y="4" width="136" height="109" viewBox="0 0 160 128" overflow="visible">' + (mode === 'timed' ? W.art.seconds() : W.art.bomb()) + '</svg></g>';
  }

  function bubble(x, y, text, w) {
    return '<g><rect x="' + (x - w / 2) + '" y="' + (y - 13) + '" width="' + w + '" height="26" rx="8" fill="#fff" ' + W.K + '/>' +
      '<text x="' + x + '" y="' + (y + 1) + '" text-anchor="middle" dominant-baseline="middle" font-size="14" font-weight="900" fill="#22222c" font-family="Fredoka, Nunito, sans-serif">' + text + '</text></g>';
  }
  var RULE_ART = [
    // 一組一組排成一排：前面那組大、後面的小
    function () {
      return W.ground + W.burst(146, 22, '#FFC628') +
        face(90, 40, 13, '#FFC628', 'smile') + face(120, 40, 13, '#4FB59A', 'smile') +
        face(38, 88, 24, '#7489E6', 'grin') + face(94, 88, 24, '#EE7B6A', 'grin');
    },
    function () {
      return W.ground + W.dot(18, 34, '#4FB59A', 4) + bubble(80, 24, '3 2 1', 60) +
        face(48, 84, 25, '#7489E6', 'wow') + face(112, 84, 25, '#EE7B6A', 'wow');
    },
    function () {
      return W.ground + W.plus(20, 40, '#FFC628') + W.ring(142, 40, '#EE7B6A') +
        face(48, 88, 24, '#7489E6', 'happy') + face(112, 88, 24, '#EE7B6A', 'happy') +
        W.body('<circle cx="80" cy="34" r="17"/>', '#4FB59A', '', false) +
        '<path d="M72 34l6 6 11-12" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>';
    },
  ];

  // ---------- 螢幕保持亮著 ----------

  function requestWakeLock() {
    if (!navigator.wakeLock || wakeLock) return;
    navigator.wakeLock.request('screen').then(function (lock) { wakeLock = lock; }).catch(function () {});
  }
  function releaseWakeLock() {
    if (!wakeLock) return;
    var lock = wakeLock;
    wakeLock = null;
    lock.release().catch(function () {});
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || screen !== 'play') return;
    checkTime();
    if (screen === 'play') { wakeLock = null; requestWakeLock(); }
  });

  // ---------- 畫面切換 ----------

  function showScreen(next) {
    screen = next;
    Object.keys(views).forEach(function (key) { views[key].hidden = key !== next; });
    document.body.setAttribute('data-screen', next);
    document.body.setAttribute('data-game-mode', next === 'setup' ? 'browse' : 'play');
    var title = document.querySelector('.game-bar .title');
    if (title) title.tabIndex = next === 'setup' ? 0 : -1;
    // play 沒有步驟頭：主持人照著題目念，畫面留給題目
    var slotEl = views[next].querySelector('.lead-slot');
    var lead = T.lead[next === 'rules' && mode === 'timed' ? 'rulesTimed' : next];
    if (slotEl) Leader.lead(slotEl, { index: STEP_OF[next], total: 4, title: lead[0], say: fill(lead[1], { n: seconds }) });
    if (next === 'rules') {
      Leader.ruleCards($('rule-cards'), mode === 'timed' ? T.ruleCardsTimed : T.ruleCards, RULE_ART);
      $('rules-next').textContent = mode === 'timed' ? T.rulesNextTimed : T.rulesNext;
    }
    if (next === 'boom') resetSlot();
    window.scrollTo(0, 0);
    if (typeof window.trackPageView === 'function') window.trackPageView(BASE + '/' + LANG + '/' + next);
  }

  // ---------- 返回鍵：回第一頁；炸彈在倒數時先確認 ----------

  function pushGameState() { history.pushState({ inSync: 'game' }, ''); }
  function goBack(fromPop) {
    if (leaveModal.open) {
      leaveModal.close();
      if (fromPop) pushGameState();
      return;
    }
    if (screen === 'setup') {
      if (!fromPop) location.href = '/' + LANG + '/games/';
      return;
    }
    if (screen === 'play') {
      if (fromPop) pushGameState();
      leaveModal.showModal();
      return;
    }
    showScreen('setup');
    if (!fromPop) history.back();
  }
  window.gameBack = function () { goBack(false); };
  window.addEventListener('popstate', function () { goBack(true); });

  // ---------- 綁定與起手 ----------

  Array.prototype.forEach.call(kindButtons, function (b) {
    b.addEventListener('click', function () { toggleKind(b.dataset.kind); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-mode]'), function (b) {
    b.addEventListener('click', function () { setMode(b.dataset.mode); });
  });
  $('start').addEventListener('click', function () { pushGameState(); showScreen('rules'); });
  $('rules-next').addEventListener('click', startRound);
  $('again').addEventListener('click', startRound);
  $('rank-again').addEventListener('click', startRound);
  $('turn-start').addEventListener('click', startTurn);
  $('turn-finish').addEventListener('click', finishTimed);
  $('next-btn').addEventListener('click', function () { act('next'); });
  $('same-btn').addEventListener('click', function () { act('same'); });
  $('diff-btn').addEventListener('click', function () { act('diff'); });
  $('skip-btn').addEventListener('click', function () { act('skip'); });
  $('leave-cancel').addEventListener('click', function () { leaveModal.close(); });
  $('leave-confirm').addEventListener('click', function () { stopRound(); showScreen('setup'); history.back(); });

  buildSeg($('timer-seg'), 'timer', TIMES, time,
    function (r) { return fill(T.timerRange, { min: r[0], max: r[1] }); }, function (r) { time = r; });
  buildSeg($('seconds-seg'), 'seconds', SECONDS, seconds,
    function (n) { return fill(T.secondsUnit, { n: n }); }, function (n) { seconds = n; });
  syncKinds();
  syncSound();
  setMode('bomb');
  showScreen('setup');
})();
