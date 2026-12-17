/*
 * 多數決。手機在主持人手上，不當裁判：出題、倒數、讓主持人點「最多人比的是哪個」、記回顧。
 *
 * 一步一步帶（步驟頭、規則卡是全站共用的 window.Leader）：
 *   setup 開場（每題幾個選項、人數可以不設）→ rules 說明規則 → play 一題一題玩 → end 回顧 → 再玩一次回 play
 * 一題三個階段（body 的 data-phase）：ask 出題 → judge 倒數完點多數 → done 標出多數、記出局幾人、下一題
 * 返回鍵一律回第一頁；判過題目才先確認（紀錄會清掉）。
 */
(function () {
  'use strict';

  var T = window.MAJORITY.T;
  var BASE = window.MAJORITY.base;
  var LANG = window.MAJORITY.lang;
  var W = window.Woohop;
  var Leader = window.Leader;

  var SETTINGS_KEY = 'woohop-majority-settings';
  var COUNT_MIN = 3;
  var COUNT_MAX = 100;
  var FEW = 2; // 剩這麼多人時提醒可以結束

  var settings = { options: 3, count: 10, sound: true };
  var screen = 'setup';
  var phase = 'ask';
  var order = []; // 這場的出題順序（題目 index），用完重洗
  var cursor = 0;
  var current = -1; // 現在這題（T.questions 的 index）
  var pick = -1; // 主持人點的多數（選項 index），-2 = 這題不算
  var outNow = 0; // 這題出局幾人
  // 這題最多出局幾人：多數那組要比其他每一組都多，所以至少要 ceil((人數 + 選項數 - 1) / 選項數) 人
  // 例：剩 3 人、3 個選項 → 多數至少 2 人，最多只能出局 1 人
  function maxOut() {
    var keep = Math.max(2, Math.ceil((remain + settings.options - 1) / settings.options));
    return Math.max(0, remain - keep);
  }
  var remain = 0;
  var rounds = []; // 回顧：{ q, answer, out }（answer 是 null 表示不算）
  var gameNumber = 0;
  var startedAt = 0;
  var fewAsked = false;
  var wakeLock = null;

  var $ = function (id) { return document.getElementById(id); };
  var views = { setup: $('view-setup'), rules: $('view-rules'), play: $('view-play'), end: $('view-end') };
  var el = {
    start: $('start'),
    countLess: $('count-less'),
    countMore: $('count-more'),
    countValue: $('count-value'),
    ruleCards: $('rule-cards'),
    rulesNext: $('rules-next'),
    qRound: $('q-round'),
    qRemain: $('q-remain'),
    qText: $('q-text'),
    qSkip: $('q-skip'),
    qHint: $('q-hint'),
    qOptions: $('q-options'),
    countdownBtn: $('countdown-btn'),
    voidBtn: $('void-btn'),
    outField: $('out-field'),
    outLess: $('out-less'),
    outMore: $('out-more'),
    outValue: $('out-value'),
    nextBtn: $('next-btn'),
    endBtn: $('end-btn'),
    countdown: $('countdown'),
    countdownNum: $('countdown-num'),
    sumRounds: $('sum-rounds'),
    sumRemain: $('sum-remain'),
    reviewList: $('review-list'),
    again: $('again'),
    leaveModal: $('leave-modal'),
    leaveCancel: $('leave-cancel'),
    leaveConfirm: $('leave-confirm'),
    fewModal: $('few-modal'),
    fewTitle: $('few-title'),
    fewContinue: $('few-continue'),
    fewEnd: $('few-end'),
    sound: $('game-music'),
  };

  function fill(s, v) {
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; });
  }
  function track(name, params) {
    if (typeof gtag === 'function') gtag('event', name, params || {});
  }

  // ---------- 設定（存在手機上） ----------

  function loadSettings() {
    try {
      var saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return;
      if ([2, 3, 4].indexOf(saved.options) >= 0) settings.options = saved.options;
      if (saved.count >= COUNT_MIN && saved.count <= COUNT_MAX) settings.count = saved.count;
      if (typeof saved.sound === 'boolean') settings.sound = saved.sound;
    } catch (e) {
      /* 無痕模式或存檔壞了：照樣能玩，只是記不住 */
    }
  }
  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {
      /* 同上 */
    }
  }

  function renderSetup() {
    Array.prototype.forEach.call(document.querySelectorAll('input[name="options"]'), function (input) {
      input.checked = Number(input.value) === settings.options;
    });
    el.countValue.textContent = String(settings.count);
    el.countLess.disabled = settings.count <= COUNT_MIN;
    el.countMore.disabled = settings.count >= COUNT_MAX;
  }
  // 人少選項少、人多選項多：淘汰速度差不多，玩得久一點
  function optionsFor(n) {
    return n < 10 ? 2 : n < 25 ? 3 : 4;
  }
  function stepCount(delta) {
    settings.count = Math.max(COUNT_MIN, Math.min(COUNT_MAX, settings.count + delta));
    settings.options = optionsFor(settings.count); // 人數一改，選項數跟著換成建議值（之後還能自己改）
    saveSettings();
    renderSetup();
  }

  // ---------- 聲音：倒數的嗶聲（自己一個 AudioContext，在按鈕的點擊裡建立） ----------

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
  function beep(high) {
    if (!settings.sound) return;
    var c = ctx();
    if (!c) return;
    var t0 = c.currentTime + 0.01;
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(high ? 1320 : 660, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.35, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + (high ? 0.45 : 0.18));
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + 0.5);
  }

  function syncSound() {
    if (el.sound) el.sound.setAttribute('aria-pressed', String(settings.sound));
  }
  window.toggleMusic = function () {
    settings.sound = !settings.sound;
    saveSettings();
    syncSound();
  };

  // ---------- 出題 ----------

  function shuffled(n) {
    var list = [];
    for (var i = 0; i < n; i += 1) list.push(i);
    for (var j = list.length - 1; j > 0; j -= 1) {
      var k = Math.floor(Math.random() * (j + 1));
      var tmp = list[j];
      list[j] = list[k];
      list[k] = tmp;
    }
    return list;
  }
  // 一場裡題目不重複；全部出完才重洗（不會連著出同一題）
  function nextQuestion() {
    if (cursor >= order.length) {
      var last = current;
      order = shuffled(T.questions.length);
      if (order[0] === last && order.length > 1) order.push(order.shift());
      cursor = 0;
    }
    current = order[cursor];
    cursor += 1;
    pick = -1;
    outNow = 0;
    setPhase('ask');
  }
  // 範圍題（時間、熟度、甜度）只取前幾個會漏掉一段，所以另外寫好 2 個、3 個選項的版本
  var optionsOf = function (index) {
    var q = T.questions[index];
    return (q[5] && q[5][settings.options]) || q.slice(1, 1 + settings.options);
  };

  function setPhase(next) {
    phase = next;
    document.body.setAttribute('data-phase', next);
    renderQuestion();
  }

  function renderQuestion() {
    var q = T.questions[current];
    el.qRound.textContent = fill(T.roundLabel, { n: rounds.length + 1 });
    el.qRemain.textContent = fill(T.remainLabel, { n: remain });
    el.qText.textContent = q[0];
    el.qSkip.hidden = phase !== 'ask';

    el.qOptions.textContent = '';
    optionsOf(current).forEach(function (text, i) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'q-option';
      btn.disabled = phase === 'ask';
      if (pick === i) btn.classList.add('is-majority');
      if (pick >= 0 && pick !== i) btn.classList.add('is-out');
      btn.setAttribute('aria-pressed', String(pick === i));
      btn.innerHTML = '<span class="q-num"></span><span class="q-label"></span><span class="q-tag"></span>';
      btn.querySelector('.q-num').textContent = String(i + 1);
      btn.querySelector('.q-label').textContent = text;
      btn.querySelector('.q-tag').textContent = T.majorityTag;
      btn.addEventListener('click', function () { choose(i); });
      li.appendChild(btn);
      el.qOptions.appendChild(li);
    });

    if (phase === 'judge') el.qHint.textContent = T.judgeHint;
    else if (phase === 'done') el.qHint.textContent = pick === -2 ? T.voidNote : T.sitDown;
    else el.qHint.textContent = '';
    el.qHint.classList.toggle('is-void', pick === -2);

    el.countdownBtn.hidden = phase !== 'ask';
    el.voidBtn.hidden = phase === 'ask' || pick === -2;
    el.outField.hidden = !(phase === 'done' && pick >= 0);
    el.outValue.textContent = String(outNow);
    el.outLess.disabled = outNow <= 0;
    el.outMore.disabled = outNow >= maxOut();
    el.nextBtn.hidden = phase !== 'done';

    if (screen === 'play') renderLead();
  }

  // 主持人點最多人比的那個；點錯可以再點別的，按「下一題」才算數
  function choose(i) {
    if (phase === 'ask') return;
    pick = i;
    setPhase('done');
  }
  function voidRound() {
    pick = -2;
    outNow = 0;
    setPhase('done');
  }

  function commitRound() {
    var answer = pick >= 0 ? optionsOf(current)[pick] : null;
    var out = pick >= 0 ? outNow : 0;
    rounds.push({ q: T.questions[current][0], answer: answer, out: out });
    remain -= out;
    track('majority_round_judged', { round_number: rounds.length, result: answer === null ? 'void' : 'majority', option_count: settings.options, out: out });
    // 只剩 1 人：已經分出勝負，直接結束
    if (remain <= 1) {
      endGame();
      return;
    }
    if (remain <= FEW && !fewAsked) {
      fewAsked = true;
      el.fewTitle.textContent = fill(T.fewTitle, { n: remain });
      el.fewModal.showModal();
      return;
    }
    nextQuestion();
  }

  // ---------- 倒數 3、2、1，比！ ----------

  var countdownId = 0;
  function runCountdown() {
    var steps = ['3', '2', '1', T.countdownGo];
    var i = 0;
    ctx(); // 在點擊裡把聲音叫醒
    el.countdown.hidden = false;
    clearTimeout(countdownId);
    (function tick() {
      var last = i === steps.length - 1;
      el.countdownNum.textContent = steps[i];
      el.countdown.classList.toggle('is-go', last);
      // 重新觸發動畫
      el.countdownNum.style.animation = 'none';
      void el.countdownNum.offsetWidth;
      el.countdownNum.style.animation = '';
      beep(last);
      i += 1;
      if (i < steps.length) countdownId = setTimeout(tick, 800);
      else countdownId = setTimeout(function () {
        el.countdown.hidden = true;
        setPhase('judge');
      }, 900);
    })();
  }
  function cancelCountdown() {
    clearTimeout(countdownId);
    el.countdown.hidden = true;
  }

  // ---------- 帶領的步驟頭（Leader.lead） ----------

  var STEPS = ['setup', 'rules', 'play', 'end'];

  function renderLead() {
    var say = T.lead[screen][1];
    if (screen === 'play' && current >= 0) {
      var opts = optionsOf(current).map(function (text, i) { return (i + 1) + ' ' + text; }).join('、');
      say = fill(say, { q: T.questions[current][0] + ' ' + opts });
    }
    Leader.lead(views[screen].querySelector('.lead-slot'), {
      index: STEPS.indexOf(screen),
      total: STEPS.length,
      title: T.lead[screen][0],
      say: say,
    });
  }

  // 「說明規則」三張插圖卡：出題（問號泡泡）、3、2、1 一起比（舉手）、跟大家不一樣就坐下
  var bubble = function (x, y, text, w) {
    w = w || 32;
    return '<g><rect x="' + (x - w / 2) + '" y="' + (y - 14) + '" width="' + w + '" height="28" rx="8" fill="#fff" ' + W.K + '/>' +
      '<text x="' + x + '" y="' + (y + 1) + '" text-anchor="middle" dominant-baseline="middle" font-size="15" font-weight="900" fill="#22222c" font-family="Fredoka, Nunito, sans-serif">' + text + '</text></g>';
  };
  var face = function (x, color, mood) {
    return W.body('<circle cx="' + x + '" cy="86" r="20"/>', color) + W.makeFace(mood, x, 86, 0.9);
  };
  var RULE_ART = [
    function () {
      return W.ground + W.burst(140, 26, '#FFC628') + W.dot(22, 40, '#4FB59A', 4) +
        W.body('<circle cx="80" cy="82" r="30"/>', '#7489E6') + W.makeFace('grin', 80, 82, 1.3) + bubble(80, 30, '1 2 3', 58);
    },
    function () {
      return W.ground + W.ring(140, 30, '#EE7B6A') + W.plus(20, 34, '#FFC628') +
        face(40, '#FFC628', 'grin') + face(80, '#4FB59A', 'grin') + face(120, '#EE7B6A', 'grin') +
        bubble(40, 46, '2') + bubble(80, 46, '2') + bubble(120, 46, '2');
    },
    function () {
      return W.ground + W.dot(140, 30, '#7489E6', 4) +
        face(40, '#FFC628', 'grin') + face(80, '#4FB59A', 'grin') + face(120, '#EE7B6A', 'worry') +
        bubble(40, 46, '1') + bubble(80, 46, '1') + bubble(120, 46, '3');
    },
  ];

  // ---------- 結束與回顧 ----------

  function renderEnd() {
    el.sumRounds.textContent = fill(T.summaryRounds, { n: rounds.length });
    el.sumRemain.textContent = fill(T.summaryRemain, { n: remain });
    el.reviewList.textContent = '';
    if (!rounds.length) {
      var empty = document.createElement('li');
      empty.className = 'review-empty';
      empty.textContent = T.reviewEmpty;
      el.reviewList.appendChild(empty);
      return;
    }
    rounds.forEach(function (r, i) {
      var li = document.createElement('li');
      li.className = 'review-item' + (r.answer === null ? ' is-void' : '');
      li.innerHTML = '<span class="r-num"></span><span class="r-q"></span><span class="r-a"></span><span class="r-out"></span>';
      li.querySelector('.r-num').textContent = String(i + 1);
      li.querySelector('.r-q').textContent = r.q;
      li.querySelector('.r-a').textContent = r.answer === null ? T.reviewVoid : r.answer;
      li.querySelector('.r-out').textContent = r.out ? fill(T.reviewOut, { n: r.out }) : '';
      el.reviewList.appendChild(li);
    });
  }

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
    if (!document.hidden && screen === 'play') { wakeLock = null; requestWakeLock(); }
  });

  // ---------- 畫面切換 ----------

  function showScreen(next) {
    screen = next;
    Object.keys(views).forEach(function (key) { views[key].hidden = key !== next; });
    document.body.setAttribute('data-screen', next);
    document.body.setAttribute('data-game-mode', next === 'setup' ? 'browse' : 'play');
    var title = document.querySelector('.game-bar .title');
    if (title) title.tabIndex = next === 'setup' ? 0 : -1;

    if (next !== 'play') cancelCountdown();
    if (next === 'play') requestWakeLock();
    else releaseWakeLock();
    if (next === 'setup') renderSetup();
    if (next === 'end') renderEnd();
    renderLead();
    syncSound();

    window.scrollTo(0, 0);
    if (typeof window.trackPageView === 'function') window.trackPageView(BASE + '/' + LANG + '/' + next);
  }

  function startPlay() {
    gameNumber += 1;
    rounds = [];
    remain = settings.count;
    fewAsked = false;
    startedAt = Date.now();
    order = [];
    cursor = 0;
    nextQuestion();
    showScreen('play');
    track('majority_game_started', { round_number: gameNumber, option_count: settings.options, player_count: settings.count });
  }

  // ---------- 返回鍵：一律回第一頁；判過題目先確認 ----------

  function pushGameState() {
    history.pushState({ majority: 'game' }, '');
  }

  function backToSetup() {
    showScreen('setup');
  }

  function goBack(fromPop) {
    if (el.leaveModal.open || el.fewModal.open) {
      if (el.leaveModal.open) el.leaveModal.close();
      if (el.fewModal.open) el.fewModal.close();
      if (fromPop) pushGameState();
      return;
    }
    if (screen === 'setup') {
      if (!fromPop) location.href = '/' + LANG + '/games/';
      return;
    }
    if (screen === 'play' && rounds.length) {
      if (fromPop) pushGameState();
      el.leaveModal.showModal();
      return;
    }
    backToSetup();
    if (!fromPop) history.back();
  }

  function confirmLeave() {
    if (el.leaveModal.open) el.leaveModal.close();
    backToSetup();
    history.back();
  }

  // ---------- 結束遊戲：按住 HOLD_MS 才結束（防手滑） ----------

  var HOLD_MS = 800;
  var holdId = 0;

  function endGame() {
    cancelHold();
    if (el.fewModal.open) el.fewModal.close();
    track('majority_game_ended', {
      round_number: gameNumber,
      rounds: rounds.length,
      remain: remain,
      duration_seconds: startedAt ? Math.round((Date.now() - startedAt) / 1000) : 0,
    });
    showScreen('end');
  }
  function cancelHold() {
    clearTimeout(holdId);
    holdId = 0;
    el.endBtn.classList.remove('is-holding');
  }

  // ---------- 綁定 ----------

  Array.prototype.forEach.call(document.querySelectorAll('input[name="options"]'), function (input) {
    input.addEventListener('change', function () {
      settings.options = Number(input.value);
      saveSettings();
    });
  });
  el.countLess.addEventListener('click', function () { stepCount(-1); });
  el.countMore.addEventListener('click', function () { stepCount(1); });

  el.start.addEventListener('click', function () {
    pushGameState();
    showScreen('rules');
  });
  el.rulesNext.addEventListener('click', startPlay);
  el.again.addEventListener('click', startPlay);

  el.qSkip.addEventListener('click', function () { if (phase === 'ask') nextQuestion(); });
  el.countdownBtn.addEventListener('click', runCountdown);
  el.voidBtn.addEventListener('click', voidRound);
  el.outLess.addEventListener('click', function () { outNow = Math.max(0, outNow - 1); renderQuestion(); });
  el.outMore.addEventListener('click', function () { outNow = Math.min(maxOut(), outNow + 1); renderQuestion(); });
  el.nextBtn.addEventListener('click', commitRound);

  el.endBtn.addEventListener('click', function (event) {
    if (event.detail === 0) endGame(); // 鍵盤沒有「按住」可言
  });
  el.endBtn.addEventListener('pointerdown', function (event) {
    if (event.button > 0) return;
    cancelHold();
    el.endBtn.classList.add('is-holding');
    holdId = setTimeout(endGame, HOLD_MS);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (type) {
    el.endBtn.addEventListener(type, cancelHold);
  });
  el.endBtn.addEventListener('contextmenu', function (event) { event.preventDefault(); });

  el.leaveCancel.addEventListener('click', function () { el.leaveModal.close(); });
  el.leaveConfirm.addEventListener('click', confirmLeave);
  // Browser pane 不發 dialog close 事件：每條路徑自己收（記憶 browser-pane-no-dialog-close-event）
  el.fewContinue.addEventListener('click', function () { el.fewModal.close(); nextQuestion(); });
  el.fewEnd.addEventListener('click', endGame);
  el.fewModal.addEventListener('cancel', function (event) { event.preventDefault(); el.fewModal.close(); nextQuestion(); });

  window.gameBack = function () { goBack(false); };
  window.addEventListener('popstate', function () { goBack(true); });

  // ---------- 起手 ----------

  loadSettings();
  Leader.ruleCards(el.ruleCards, T.ruleCards, RULE_ART);
  showScreen('setup');
})();
