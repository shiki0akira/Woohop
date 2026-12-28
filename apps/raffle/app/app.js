/*
 * 摸彩券作戰的客戶端。純瀏覽器 script，沒有 bundler，架構照賓果大亂鬥（apps/yearend/app/app.js）：
 * 文案由 build.js 內嵌成 window.T，語言/路徑由 window.RAFFLE 帶進來；房號放在 ?room=XXXX（QR code 掃進來就是這個網址）。
 *
 * 兩種身分，同一個頁面：
 *   主持人＝開房的那台（電腦／平板接投影），大螢幕兼主持台，按「下一步」（或空白鍵）推進
 *   玩家＝手機：玩小遊戲、把摸彩券往上滑丟進箱子
 * 時間一律用伺服器給的「還剩幾毫秒」換算成這支裝置的截止時間；作答快慢用手機自己的時鐘量。
 */
(function () {
  'use strict';

  var T = window.T;
  var LANG = window.RAFFLE.lang;
  var BASE = window.RAFFLE.base;
  var API_ORIGIN = location.origin === window.RAFFLE.siteOrigin ? window.RAFFLE.workerOrigin : location.origin;

  var CLIENT_KEY = 'woohop-raffle-client';
  var ROOM_KEY_PREFIX = 'woohop-raffle-room-';
  var PROFILE_KEY = 'web100-profile'; // 暱稱與頭像跟系列其他遊戲共用同一份
  var PRIZES_KEY = 'woohop-raffle-prizes'; // 開房前設的獎品，下次開房沿用
  var CODE_RE = /^[A-Z0-9]{4}$/;
  var RECONNECT_MIN_MS = 500;
  var RECONNECT_MAX_MS = 8000;
  var MAX_PLAYERS = 40;
  var POINTS_PER_TICKET = 100; // 跟 src/game.js 一致
  var REVEAL_MS = 1700; // 開獎：券升起來、翻面要多久
  var RING_C = 314.16;
  var GAMES = window.RAFFLE.gameList;

  var socket = null;
  var reconnectTimer = null;
  var reconnectDelay = RECONNECT_MIN_MS;
  var giveUp = false;
  var roomCode = null;
  var me = null; // { id, host, nickname }
  var lastState = null;
  var you = null;
  var maxPlayers = 30;
  var overMaxSeen = false;
  var pendingNickname = '';
  var currentView = null;
  var currentAvatar = 'initial';
  var joinReported = false;
  var wakeLock = null;
  var deadline = 0; // 這個階段的截止時間（這台裝置的時鐘）
  var deadlineTotal = 0; // 這個階段一開始還剩多久（倒數圈的整圈）
  var stageAt = 0; // 這台裝置收到這個階段的時間（作答快慢從這裡算）
  var prevKey = '';
  var prizeTyping = false;
  var prizeKey = ''; // 獎項編輯器畫過的樣子（有人在打字就不重畫）
  var createPrizes = null;
  var createEnding = 'raffle';
  var createCount = window.RAFFLE.defaultCount;
  var slSeen = {}; // 大廳看過的人（新加入的才跳出來）
  var droppedSeen = {}; // 大螢幕：每個人的券演到第幾張
  var revealTimer = 0;

  var el = {};

  function init() {
    cacheElements();
    var profile = readProfile();
    currentAvatar = profile.avatar || 'initial';
    if (profile.nickname) el['nickname'].value = profile.nickname;
    renderAvatarPicker();
    bindHome();
    bindJoin();
    bindRoom();
    bindExit();
    setInterval(tick, 200);

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && roomCode && !giveUp && !isOpen()) connect();
      if (!document.hidden && currentView === 'room') {
        wakeLock = null;
        requestWakeLock();
      }
    });

    var params = new URLSearchParams(location.search);
    var code = (params.get('room') || '').toUpperCase();
    screenMode = params.get('screen') === '1';
    initHistory();
    if (CODE_RE.test(code)) {
      el['view-home'].hidden = true; // 掃碼進來先不要閃一下首頁，上面有「連線中…」
      enterRoom(code);
    }
    else showView('home');
  }

  function cacheElements() {
    document.querySelectorAll('[id]').forEach(function (n) { el[n.id] = n; });
  }

  function t(key, vars) {
    var text = T[key] || '';
    if (!vars) return text;
    // {n|ticket|tickets}：n 是 1 用前面那個，其他用後面（中日韓不用）
    text = text.replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, function (whole, name, one, many) { return Number(vars[name]) === 1 ? one : many; });
    return text.replace(/\{(\w+)\}/g, function (whole, name) {
      return Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : whole;
    });
  }

  function readStore(key, session) {
    try {
      return (session ? sessionStorage : localStorage).getItem(key);
    } catch (e) {
      return null; // 無痕模式或封鎖 storage：功能照走，只是記不住
    }
  }

  function writeStore(key, value, session) {
    try {
      (session ? sessionStorage : localStorage).setItem(key, value);
    } catch (e) {
      /* 記不住就算了 */
    }
  }

  // 大螢幕的網址是 ?room=XXXX&screen=1：身分另外一個，同一台電腦開玩家連結就是一般玩家
  var screenMode = false;
  function myId() {
    return screenMode ? clientId() + '-screen' : clientId();
  }

  function clientId() {
    var id = readStore(CLIENT_KEY);
    if (!id) {
      id = (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()) + Math.random().toString(36).slice(2);
      writeStore(CLIENT_KEY, id);
    }
    return id;
  }

  function readProfile() {
    try {
      return JSON.parse(readStore(PROFILE_KEY) || 'null') || {};
    } catch (e) {
      return {};
    }
  }

  function saveProfile(nickname) {
    writeStore(PROFILE_KEY, JSON.stringify({ nickname: nickname, avatar: currentAvatar }));
  }

  function track(name, params) {
    if (typeof gtag !== 'function') return;
    var p = params || {};
    if (roomCode && !p.room_id) p.room_id = roomCode;
    gtag('event', name, p);
  }

  function showFieldError(node, message) {
    node.textContent = message;
    node.hidden = false;
  }

  function hideFieldError(node) {
    node.hidden = true;
  }

  function showBanner(message) {
    el['conn-banner'].textContent = message;
    el['conn-banner'].hidden = false;
  }

  function hideBanner() {
    el['conn-banner'].hidden = true;
  }

  function showFatal(titleKey, descKey) {
    giveUp = true;
    hideBanner();
    el['error-title'].textContent = t(titleKey);
    el['error-desc'].textContent = t(descKey);
    showView('error');
  }

  function node(tag, className, text) {
    var n = document.createElement(tag);
    if (className) n.className = className;
    if (text != null) n.textContent = text;
    return n;
  }

  /* ---------- 頭像 ---------- */

  function avatarList() {
    return (window.Woohop && window.Woohop.AVATARS) || window.AVATARS;
  }

  function initialBg(name) {
    var list = avatarList();
    var hash = 0;
    var chars = Array.from(name || '');
    for (var i = 0; i < chars.length; i += 1) hash = (hash * 31 + chars[i].codePointAt(0)) >>> 0;
    return list[hash % list.length].bg;
  }

  // 頭像圖裡的 clipPath id 每畫一次就換成獨一無二的（重複的 id 會讓裁切失效，見搶答的說明）
  var avatarSeq = 0;
  function uniqueAvatarIds(svg) {
    avatarSeq += 1;
    return svg.replace(/av-[a-z]+-[0-9]+/g, function (id) { return id + '-' + avatarSeq; });
  }

  function avatarSvg(id, size, name) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'avatar');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    if (!id || id === 'initial') {
      var letter = Array.from((name || '').trim())[0] || '?';
      svg.innerHTML =
        '<rect width="64" height="64" fill="' + initialBg(name) + '"/>' +
        '<text x="32" y="33" text-anchor="middle" dominant-baseline="central" font-size="30" font-weight="900" fill="#22222c"></text>';
      svg.querySelector('text').textContent = letter;
      return svg;
    }
    var list = avatarList();
    var found = null;
    for (var i = 0; i < list.length; i += 1) if (list[i].id === id) found = list[i];
    if (!found) found = list[0];
    svg.innerHTML = '<rect width="64" height="64" fill="' + found.bg + '"/>' + uniqueAvatarIds(found.svg);
    return svg;
  }

  function renderAvatarPicker() {
    var picker = el['avatar-picker'];
    picker.replaceChildren();
    var options = [{ id: 'initial', label: T.avatarInitialLabel }].concat(
      avatarList().map(function (avatar, index) {
        return { id: avatar.id, label: T.avatarLabel + ' ' + (index + 1) };
      }),
    );
    options.forEach(function (option) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'avatar-option';
      button.setAttribute('role', 'radio');
      button.dataset.avatar = option.id;
      button.setAttribute('aria-checked', String(option.id === currentAvatar));
      button.setAttribute('aria-label', option.label);
      button.append(avatarSvg(option.id, 56, el['nickname'].value));
      button.addEventListener('click', function () {
        currentAvatar = option.id;
        picker.querySelectorAll('[data-avatar]').forEach(function (b) {
          b.setAttribute('aria-checked', String(b.dataset.avatar === option.id));
        });
      });
      picker.append(button);
    });
  }

  function refreshInitialOption() {
    var option = el['avatar-picker'].querySelector('[data-avatar="initial"]');
    if (option) option.replaceChildren(avatarSvg('initial', 56, el['nickname'].value));
  }

  function showView(name) {
    ['home', 'join', 'room', 'error'].forEach(function (view) {
      el['view-' + view].hidden = view !== name;
    });
    var inRoom = name === 'room';
    document.body.setAttribute('data-game-mode', inRoom ? 'play' : 'browse');
    document.body.classList.toggle('rf-hostmode', inRoom && !!(me && me.host));
    document.body.classList.toggle('ps-screen', inRoom && !!(me && me.host)); // 共用的大螢幕元件（party-screen.css）
    var badge = document.getElementById('game-bar-badge');
    if (badge) {
      var host = inRoom && me && me.host;
      badge.textContent = inRoom ? (host ? T.hostBadge : T.playerBadge) : '';
      badge.classList.toggle('b-host', !!host);
      badge.classList.toggle('b-info', !host);
    }
    if (name !== currentView) {
      currentView = name;
      window.trackPageView(BASE + '/' + LANG + '/' + name);
    }
  }

  /* ---------- 首頁：開房、加入 ---------- */

  function bindHome() {
    el['create-room'].addEventListener('click', createRoom);
    el['join-room'].addEventListener('click', joinByCode);

    // 房號四格：打一個字跳下一格、刪除退回上一格、貼上整組自動分格（照搶答）
    var boxes = Array.prototype.slice.call(document.querySelectorAll('#code-boxes input'));
    var sync = function () {
      el['join-code'].value = boxes.map(function (b) { return b.value; }).join('');
      hideFieldError(el['join-error']);
    };
    var fill = function (from, text) {
      var chars = text.replace(/[^a-z0-9]/gi, '').toUpperCase().split('');
      for (var i = from; i < boxes.length && chars.length; i += 1) boxes[i].value = chars.shift();
      sync();
      var next = boxes.filter(function (b) { return !b.value; })[0];
      (next || boxes[boxes.length - 1]).focus();
    };
    boxes.forEach(function (box, i) {
      box.addEventListener('input', function () {
        var v = box.value;
        box.value = '';
        fill(i, v);
      });
      box.addEventListener('keydown', function (event) {
        if (event.key === 'Backspace' && !box.value && boxes[i - 1]) {
          boxes[i - 1].value = '';
          boxes[i - 1].focus();
          sync();
          event.preventDefault();
        }
        if (event.key === 'Enter') joinByCode();
      });
      box.addEventListener('paste', function (event) {
        var text = (event.clipboardData || window.clipboardData).getData('text');
        if (!text) return;
        event.preventDefault();
        fill(i, text);
      });
    });

    // 人數上限：5 人一跳（2、5、10…40）
    el['max-stepper'].addEventListener('click', function (event) {
      var button = event.target.closest('button[data-step]');
      if (!button) return;
      var up = Number(button.dataset.step) > 0;
      maxPlayers = up ? (maxPlayers < 5 ? 5 : Math.min(MAX_PLAYERS, maxPlayers + 5)) : (maxPlayers <= 5 ? 2 : maxPlayers - 5);
      el['max-players-out'].textContent = String(maxPlayers);
      syncStepper();
      // 碰到上限的人數（每次開頁只記一次）
      if (maxPlayers >= MAX_PLAYERS && !overMaxSeen) {
        overMaxSeen = true;
        track('raffle_max_reached', { max_players: MAX_PLAYERS });
      }
    });
    el['over-max-link'].addEventListener('click', function () {
      track('raffle_over_max_click', { max_players: MAX_PLAYERS });
    });
    syncStepper();

    // 結束方式、獎品（開房前）：上次設過的沿用
    var saved = null;
    try { saved = JSON.parse(readStore(PRIZES_KEY) || 'null'); } catch (e) { saved = null; }
    createPrizes = saved && Array.isArray(saved.prizes) && (saved.prizes.length || saved.ending === 'podium') ? saved.prizes : defaultPrizes();
    createEnding = saved && saved.ending === 'podium' ? 'podium' : 'raffle';
    if (saved && saved.count >= 0 && saved.count <= window.RAFFLE.games) createCount = saved.count;
    el['create-ending'].querySelectorAll('input').forEach(function (input) { input.checked = input.value === createEnding; });
    var byRank = function () { return createCount > 0 && createEnding === 'podium'; };
    var saveCreate = function () {
      // 照名次頒獎可以沒有獎項；換回摸彩就要有獎可以抽
      if (!createPrizes.length && !byRank()) createPrizes = defaultPrizes();
      writeStore(PRIZES_KEY, JSON.stringify({ prizes: createPrizes, ending: createEnding, count: createCount }));
      paintCount(el['create-count'], createCount);
      el['create-ending-box'].hidden = !createCount;
      el['create-ending-hint'].textContent = byRank() ? T.endingHintPodium : T.endingHintRaffle;
    };
    var drawCreate = function () {
      drawPrizeRows(el['create-prize-rows'], createPrizes, function (i) {
        createPrizes.splice(i, 1);
        saveCreate();
        drawCreate();
      }, byRank());
      el['create-prize-add'].disabled = createPrizes.length >= 8;
    };
    saveCreate();
    drawCreate();
    el['create-prize-rows'].addEventListener('change', function () {
      createPrizes = readPrizeRows(el['create-prize-rows']);
      saveCreate();
    });
    el['create-prize-add'].addEventListener('click', function () {
      createPrizes = readPrizeRows(el['create-prize-rows']);
      createPrizes.push({ name: '', count: 1 });
      drawCreate();
      var inputs = el['create-prize-rows'].querySelectorAll('input');
      inputs[inputs.length - 2].focus();
    });
    bindCount(el['create-count'], function () { return createCount; }, function (n) {
      createCount = n;
      saveCreate();
      drawCreate();
    });
    el['create-ending'].addEventListener('change', function (e) {
      createEnding = e.target.value === 'podium' ? 'podium' : 'raffle';
      saveCreate();
      drawCreate();
    });

    el['copy-link'].addEventListener('click', function () {
      var label = el['copy-link'].querySelector('.label');
      copyText(shareLink()).then(function () {
        label.textContent = T.copied;
        setTimeout(function () { label.textContent = T.copyLink; }, 1600);
      }).catch(function () {
        label.textContent = T.copyFailed;
      });
    });
  }

  // 玩幾個小遊戲（首頁、設定彈窗共用）：0 個就是單純抽獎
  function paintCount(box, n) {
    box.querySelector('output').textContent = String(n);
    var buttons = box.querySelectorAll('button');
    buttons[0].disabled = n <= 0;
    buttons[1].disabled = n >= window.RAFFLE.games;
  }
  function bindCount(box, get, set) {
    box.addEventListener('click', function (event) {
      var button = event.target.closest('button[data-step]');
      if (button && !button.disabled) set(get() + Number(button.dataset.step));
    });
  }

  function syncStepper() {
    var buttons = el['max-stepper'].querySelectorAll('button[data-step]');
    buttons[0].disabled = maxPlayers <= 2;
    buttons[1].disabled = maxPlayers >= MAX_PLAYERS;
    el['over-max'].hidden = maxPlayers < MAX_PLAYERS;
  }

  function shareLink() {
    return location.origin + BASE + '/' + LANG + '/?room=' + roomCode;
  }

  function createRoom() {
    hideFieldError(el['create-error']);
    var button = el['create-room'];
    button.disabled = true;
    button.textContent = T.creating;
    fetch(API_ORIGIN + BASE + '/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hostId: clientId() + '-screen', lang: LANG, maxPlayers: maxPlayers, prizes: createPrizes, ending: createEnding, count: createCount }),
    })
      .then(function (res) {
        if (!res.ok) throw new Error('create_failed');
        return res.json();
      })
      .then(function (data) {
        track('raffle_room_created', { room_id: data.code, max_players: maxPlayers });
        screenMode = true;
        enterRoom(data.code);
      })
      .catch(function () {
        showFieldError(el['create-error'], T.createFailed);
      })
      .finally(function () {
        button.disabled = false;
        button.textContent = T.createButton;
      });
  }

  function joinByCode() {
    var code = el['join-code'].value.trim().toUpperCase();
    if (!CODE_RE.test(code)) {
      showFieldError(el['join-error'], T.joinCodeInvalid);
      return;
    }
    enterRoom(code);
  }

  function enterRoom(code) {
    roomCode = code;
    giveUp = false;
    pendingNickname = readStore(ROOM_KEY_PREFIX + code) || '';
    pushRoomEntry(code);
    connect();
  }

  /* ---------- 填暱稱 ---------- */

  function bindJoin() {
    el['enter-room'].addEventListener('click', submitNickname);
    el['nickname'].addEventListener('input', refreshInitialOption);
    el['nickname'].addEventListener('keydown', function (event) {
      if (event.key === 'Enter') submitNickname();
    });
  }

  function submitNickname() {
    var nickname = el['nickname'].value.trim();
    if (!nickname) {
      showFieldError(el['nickname-error'], T.nicknameRequired);
      return;
    }
    hideFieldError(el['nickname-error']);
    pendingNickname = nickname;
    writeStore(ROOM_KEY_PREFIX + roomCode, nickname);
    saveProfile(nickname);
    if (isOpen()) sendHello();
    else connect();
  }

  /* ---------- WebSocket ---------- */

  function isOpen() {
    return socket && socket.readyState === WebSocket.OPEN;
  }

  function send(message) {
    if (isOpen()) socket.send(JSON.stringify(message));
  }

  function connect() {
    clearTimeout(reconnectTimer);
    if (socket) {
      socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
      try {
        socket.close();
      } catch (e) {
        /* 已經關了 */
      }
    }
    showBanner(T.connecting);
    var url = new URL(BASE + '/api/rooms/' + roomCode + '/ws', API_ORIGIN);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    socket = new WebSocket(url.toString());
    socket.onopen = function () {
      reconnectDelay = RECONNECT_MIN_MS;
      sendHello();
    };
    socket.onmessage = function (event) {
      handleMessage(event.data);
    };
    socket.onclose = function (event) {
      if (giveUp) return;
      if (event.reason === 'room_expired') {
        showFatal('roomExpiredTitle', 'roomExpiredDesc');
        return;
      }
      showBanner(T.reconnecting);
      reconnectTimer = setTimeout(connect, reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, RECONNECT_MAX_MS);
    };
  }

  function sendHello() {
    send({ t: 'hello', clientId: myId(), nickname: pendingNickname, avatar: currentAvatar });
  }

  function handleMessage(raw) {
    var msg;
    try {
      msg = JSON.parse(raw);
    } catch (e) {
      return;
    }
    switch (msg.t) {
      case 'welcome':
        me = msg.you;
        if (me.nickname) writeStore(ROOM_KEY_PREFIX + roomCode, me.nickname);
        if (!joinReported) {
          joinReported = true;
          track('raffle_player_joined', { host: !!me.host });
        }
        hideBanner();
        return;
      case 'state':
        you = msg.you;
        onState(msg.state);
        return;
      case 'taps': // 狂點：有人點，大螢幕跳 +1
        minis.taps(msg.n);
        return;
      case 'mini': // 傳燈傳到誰：只送變的那一小塊
        if (!lastState || !lastState.event) return;
        Object.assign(lastState.event, msg.patch);
        render();
        return;
      case 'kicked':
        giveUp = true;
        hideBanner();
        el['kicked-dialog'].showModal();
        return;
      case 'closed':
        giveUp = true;
        hideBanner();
        el['closed-dialog'].showModal();
        return;
      case 'error':
        handleServerError(msg.code);
        return;
      default:
        return;
    }
  }

  function handleServerError(code) {
    if (code === 'nickname_required') {
      hideBanner();
      el['join-title'].textContent = t('joinTitleWithCode', { code: roomCode });
      if (pendingNickname) el['nickname'].value = pendingNickname;
      refreshInitialOption();
      showView('join');
      el['nickname'].focus();
      return;
    }
    if (code === 'room_not_found') return showFatal('roomNotFoundTitle', 'roomNotFoundDesc');
    if (code === 'room_full') return showFatal('roomFullTitle', 'roomFullDesc');
    if (code === 'game_over') return showFatal('gameOverTitle', 'gameOverDesc');
  }

  /* ---------- 收到狀態 ---------- */

  function onState(state) {
    var prev = lastState;
    lastState = state;
    var ev = state.event;
    var key = ev ? ev.key : '';
    deadline = ev && ev.left != null ? Date.now() + ev.left : 0;
    if (ev && ev.kind === 'intro') introFrom = Date.now() - ev.ago + (ev.welcome ? WELCOME_MS : 0); // 布幕拉開才開始演
    if (key !== prevKey) {
      prevKey = key;
      deadlineTotal = ev && ev.left != null ? ev.left : 0;
      stageAt = performance.now();
      onStageChange(prev, state);
    }
    if (prev && prev.phase !== 'done' && state.phase === 'done' && me && me.host) {
      track('raffle_results_shown', { player_count: state.players.length, ending: state.settings.ending });
    }
    render();
  }

  function onStageChange(prev, state) {
    var ev = state.event;
    if (!ev || !me) return;
    if (ev.kind === 'game') minis.onStage(prev && prev.event && prev.event.kind === 'game' ? prev.event : null, ev);
    if (me.host) {
      if (ev.stage === 'shake') drumroll();
      if (ev.stage === 'drop') droppedSeen = {};
    } else if (ev.stage === 'drop' && navigator.vibrate) navigator.vibrate(60);
  }

  // 小遊戲進行中的畫面：共用的那一份（apps/minis，賓果大亂鬥也用）
  var minis = window.WoohopMinis({
    T: T, node: node, who: who, countdown: countdownNode, send: send, render: render,
    sound: { sfx: sfx, tone: tone, noise: noise, kick: kick },
    state: function () {
      var ev = lastState && lastState.event;
      return { ev: ev && ev.kind === 'game' ? ev : null, you: you, meId: me && me.id, host: !!(me && me.host), deadline: deadline };
    },
  });
  // 頒獎台會捲、摸彩箱自己排滿整頁、拉霸要量高度，這三種不縮
  minis.autoFit(document.getElementById('event'), function () {
    return !!document.querySelector('#event:is(.is-tub, .has-lines), #event .slot');
  });

  /* ---------- 房間畫面 ---------- */

  function render() {
    if (!lastState || !me) return;
    var s = lastState;
    showView('room');
    var view = el['view-room'];
    view.setAttribute('data-phase', s.phase);
    view.classList.toggle('is-host', !!me.host);
    view.querySelectorAll('[data-show]').forEach(function (n) {
      n.hidden = n.getAttribute('data-show').split(' ').indexOf(s.phase) < 0;
    });
    if (!me.host) return renderPhone(s);
    enterHostLook();
    syncMusic();
    if (s.phase === 'lobby') { peopleWas = null; return renderLobby(s); }
    paintSide();
    renderPeople(s);
    renderStage(s);
    renderNextButton(s);
  }

  function playerById(id) {
    var p = lastState.players.filter(function (x) { return x.id === id; })[0];
    return p || { id: id, nickname: '?', avatar: '' };
  }

  function who(id, size) {
    var p = playerById(id);
    var span = node('span', 'rf-who');
    span.setAttribute('data-who', id);
    span.append(avatarSvg(p.avatar, size || 28, p.nickname), node('b', '', p.nickname));
    return span;
  }

  // 把文案裡的 {name} 之類換成「頭像＋暱稱」
  function tNode(tag, cls, key, vars, size) {
    var out = node(tag, cls);
    T[key].split(/(\{\w+\})/).forEach(function (x) {
      var m = /^\{(\w+)\}$/.exec(x);
      if (!m) { if (x) out.append(x); return; }
      var v = vars[m[1]];
      out.append(v && v.id ? who(v.id, size || 40) : String(v));
    });
    return out;
  }

  // 照分數排：同分照加入順序（跟頒獎的名次同一套）
  function ranked(s) {
    return s.players.slice().sort(function (a, b) { return b.points - a.points; });
  }

  function countdownLine(text) {
    var p = node('p', 'ev-count');
    if (text != null) p.append(node('span', 'ev-count-text', text));
    p.append(countdownNode());
    return p;
  }

  /* ===== 大螢幕 ===== */

  // 左邊玩家欄：照總分排，開始摸彩後換成幾張券
  // 有人加分時（每回合公布、只有一回合的關卡是「這關得分」）：先貼「+幾分」的貼紙，停一下，再一列一列翻到新名次（老闆 12/23）
  var gotKey = '', gotAt = 0, gotTimer = null, peopleWas = null;
  var sideOpen = false;
  function paintSide() {
    document.body.classList.toggle('rf-noside', !sideOpen);
    el['side-toggle'].setAttribute('aria-label', sideOpen ? T.sideClose : T.sideOpen);
    el['side-toggle'].title = sideOpen ? T.sideClose : T.sideOpen;
  }
  var GOT_MS = 1400; // 貼紙停多久才開始翻
  function renderPeople(s) {
    var ev = s.event || {};
    var got = ev.got || (ev.kind === 'game' && ev.stage === 'result' && ev.rounds === 1 && ev.points) || null;
    var key = got ? ev.seq + '|' + ev.round : '';
    if (key !== gotKey) {
      gotKey = key;
      var flips = ev.stage === 'result' ? (ev.teams ? TEAM_RESULT_MS : RESULT_MS) : 0;
      gotAt = Date.now() + flips;
      if (flips) setTimeout(function () { send({ t: 'shown', key: ev.key }); }, flips);
    }
    var past = Date.now() - gotAt;
    var old = got && past < GOT_MS; // 還沒翻：順序和分數都是加分前的
    var sticky = old && past >= 0;
    if (!sideOpen) { peopleWas = null; return; } // 收起來就不用畫（也不會有翻牌聲）
    clearTimeout(gotTimer);
    if (old) gotTimer = setTimeout(render, (past < 0 ? -past : GOT_MS - past) + 20);
    var points = function (p) { return p.points - (old && got[p.id] || 0); };
    // 一排一個、前面標名次，螢幕放得下幾個就列幾個，其他人看自己手機（老闆 12/23）
    var all = s.players.slice().sort(function (x, y) { return points(y) - points(x); });
    var list = all.slice(0, Math.max(5, Math.floor((window.innerHeight - (all.length > 10 ? 200 : 160)) / Math.max(48, window.innerHeight * 0.064))));
    var tag = function (p) { return s.raffle ? t('ticketsTag', { n: p.tickets }) : t('pointsTag', { n: points(p) }); };
    var face = function (p) {
      var li = node('li', 'sp-item');
      li.append(node('span', 'sp-place', String(placeOf(all, points, p))), avatarSvg(p.avatar, 28, p.nickname), node('span', 'sp-name', p.nickname), node('span', 'sp-tag', tag(p)));
      return li;
    };
    var now = { sig: [], rows: [] };
    list.forEach(function (p) {
      now.rows.push([p.id, tag(p), placeOf(all, points, p)].join('|'));
      now.sig.push([now.rows[now.rows.length - 1], all.length, p.nickname, p.avatar, p.online, sticky && got[p.id]].join('|'));
    });
    now.sig = now.sig.join('\n');
    if (peopleWas && peopleWas.sig === now.sig) return; // 沒變就不重畫，翻到一半的才不會斷掉
    var ul = el['player-list'];
    var before = peopleWas && peopleWas.rows.length === list.length ? [].map.call(ul.children, plainFace) : [];
    ul.replaceChildren();
    ul.style.setProperty('--rows', list.length);
    var more = ul.parentNode.querySelector('.sp-more') || ul.parentNode.appendChild(node('p', 'sp-more'));
    more.textContent = all.length > list.length ? t('moreRows', { n: all.length - list.length }) : '';
    var pops = 0, turns = 0;
    list.forEach(function (p, i) {
      var li = face(p);
      li.classList.toggle('is-offline', !p.online);
      ul.append(li);
      if (sticky && got[p.id] > 0) {
        li.classList.add('is-got');
        var plus = node('span', 'sp-got', '+' + got[p.id]);
        plus.style.animationDelay = pops * 0.07 + 's'; // 一個接一個跳
        pops += 1;
        li.append(plus);
      } else if (before[i] && peopleWas.rows[i] !== now.rows[i]) {
        flap(li, [before[i], face(anyOf(list)), face(anyOf(list))], turns * 70);
        turns += 1;
      }
    });
    peopleWas = now;
  }

  function anyOf(list) { return list[Math.floor(Math.random() * list.length)]; }
  function plainFace(li) {
    var c = li.cloneNode(true);
    c.classList.remove('is-got', 'is-offline', 'is-flap');
    c.querySelectorAll('.sp-got, .flap').forEach(function (n) { n.remove(); });
    return c;
  }

  /*
   * 舊式車站看板的翻牌：上半片往下翻、露出下一張，連翻幾張停在 li 自己的內容。
   * faces 是停下來之前要經過的幾張（第一張是原本的樣子），跟 li 長得一樣大。li 要先放進畫面才能呼叫。
   */
  var FLAP_MS = 170;
  function flap(li, faces, delay) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var seq = faces.concat(plainFace(li));
    var wrap = node('div', 'flap');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.style.inset = -li.clientTop + 'px';
    var half = function (face, cls) {
      var c = face.cloneNode(true);
      c.classList.add('flap-face');
      if (cls) c.classList.add(cls);
      return wrap.appendChild(c);
    };
    half(seq[0]);
    li.classList.add('is-flap');
    li.append(wrap);
    var turn = function (k) {
      if (!li.isConnected) return;
      if (k === seq.length - 1) { wrap.remove(); li.classList.remove('is-flap'); return; }
      wrap.replaceChildren();
      half(seq[k + 1], 'is-top');
      half(seq[k], 'is-bottom');
      half(seq[k], 'is-top').animate([{ transform: 'perspective(400px) rotateX(0)' }, { transform: 'perspective(400px) rotateX(-90deg)', filter: 'brightness(.8)' }], { duration: FLAP_MS / 2, easing: 'ease-in', fill: 'both' });
      half(seq[k + 1], 'is-bottom').animate([{ transform: 'perspective(400px) rotateX(90deg)', filter: 'brightness(.8)' }, { transform: 'perspective(400px) rotateX(0)' }], { duration: FLAP_MS / 2, delay: FLAP_MS / 2, easing: 'ease-out', fill: 'both' });
      flapSound();
      setTimeout(function () { turn(k + 1); }, FLAP_MS);
    };
    setTimeout(function () { turn(0); }, delay);
  }
  // 翻牌的「喀」：很多列一起翻時不要疊成噪音
  var flapHeard = 0;
  function flapSound() {
    if (Date.now() - flapHeard < 45) return;
    flapHeard = Date.now();
    sfx(function (at) { noise(at, 0.09, 0.03, 2600); });
  }

  function renderLobby(s) {
    var raffle = s.settings.ending === 'raffle';
    WoohopParty.roomCard(el['host-room-code'], el['qr-box'], s.code, shareLink());
    WoohopParty.settingsTag(el['sl-settings'], [
      s.settings.count ? t('settingsTagGames', { n: s.settings.pick ? s.settings.pick.length : s.settings.count }) : T.settingsTagNoGame,
      raffle ? t('settingsTagRaffle', { n: prizeTotal(s.settings.prizes) }) : t('settingsTagPodium', { n: prizeTotal(s.settings.prizes) }),
    ].join('・'), true);
    el['sl-title'].textContent = t('screenJoined', { n: s.players.length });
    var enough = s.players.length >= s.minPlayers;
    el['start-game'].disabled = !enough;
    el['start-need'].hidden = enough;
    el['start-need'].textContent = t('startNeed', { n: s.minPlayers, lack: s.minPlayers - s.players.length });
    el['next-text'].textContent = T.startGameButton;
    el['next'].disabled = !enough;
    el['redraw'].hidden = true;
    el['host-bar'].classList.toggle('is-cta', enough);
    WoohopParty.fitLobbyCard(function () { if (lastState && lastState.phase === 'lobby' && me && me.host) renderLobbyPeople(lastState); });
    renderLobbyPeople(s);
    renderPrizeEditor(s);
  }

  function renderLobbyPeople(s) {
    var n = s.players.length;
    var grid = el['sl-grid'];
    var size = WoohopParty.fitAvatar(grid, n, 44);
    grid.style.setProperty('--av', size + 'px');
    var keep = {};
    s.players.forEach(function (p, i) {
      keep[p.id] = true;
      var li = grid.querySelector('li[data-id="' + p.id + '"]');
      if (!li) {
        li = node('li', 'sl-person' + (slSeen[p.id] ? '' : ' is-new'));
        li.dataset.id = p.id;
        li.style.setProperty('--i', String(i % 7));
        var face = node('div', 'sl-face');
        face.append(avatarSvg(p.avatar, size, p.nickname));
        var kick = node('button', 'sl-kick', '✕');
        kick.type = 'button';
        kick.setAttribute('aria-label', t('kickAria', { nickname: p.nickname }));
        kick.addEventListener('click', function () {
          askConfirm(t('kickConfirmTitle', { nickname: p.nickname }), T.kickConfirmDesc, T.kickConfirmOk, function () {
            send({ t: 'kick', playerId: p.id });
          });
        });
        li.append(face, node('span', 'sl-name', p.nickname), kick);
        grid.append(li);
        if (!slSeen[p.id] && Object.keys(slSeen).length) popSound();
        slSeen[p.id] = true;
      }
      li.classList.toggle('is-offline', !p.online);
      li.querySelector('.sl-name').textContent = p.nickname;
    });
    Array.prototype.slice.call(grid.children).forEach(function (li) { if (!keep[li.dataset.id]) li.remove(); });
  }

  // 有人加入、券掉進箱子：輕輕「啵」一聲（配樂關著也會響，跟拍賣會一樣）
  // 有人加入：輕輕「啵」一聲（配樂關著也會響，跟拍賣會一樣）
  function popSound() {
    var ctx = audioCtx();
    if (!ctx) return;
    var t0 = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t0);
    osc.frequency.exponentialRampToValueAtTime(1100, t0 + 0.09);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.2);
  }

  // 獎項編輯（開房前的首頁、大廳齒輪的設定彈窗共用）：名稱＋數量，一列一個獎，頭獎在最上面
  // 獎項編輯（開房前的首頁、大廳齒輪的設定彈窗共用）：名稱＋數量，一列一個獎，頭獎在最上面
  function defaultPrizes() {
    return T.defaultPrizes.map(function (p) { return { name: p[0], count: p[1] }; });
  }

  function drawPrizeRows(ol, list, onRemove, canEmpty) {
    ol.replaceChildren();
    list.forEach(function (p, i) {
      var li = node('li', 'rf-prize-row');
      var name = node('input', 'input');
      name.value = p.name;
      name.maxLength = 24;
      name.placeholder = T.prizeNamePh;
      name.setAttribute('aria-label', T.prizeNamePh);
      var count = node('input', 'input rf-count');
      count.type = 'number';
      count.min = 1;
      count.max = 50;
      count.value = p.count;
      var del = node('button', 'btn btn-sm btn-ghost', '✕');
      del.type = 'button';
      del.setAttribute('aria-label', T.prizeRemove);
      del.disabled = list.length <= 1 && !canEmpty;
      del.addEventListener('click', function () { onRemove(i); });
      li.append(name, count, del);
      ol.append(li);
    });
  }

  function readPrizeRows(ol) {
    var rows = [];
    ol.querySelectorAll('.rf-prize-row').forEach(function (li) {
      var inputs = li.querySelectorAll('input');
      var name = inputs[0].value.trim();
      if (name) rows.push({ name: name, count: Math.min(50, Math.max(1, Number(inputs[1].value) || 1)) });
    });
    return rows;
  }

  // 設定彈窗裡的獎項：有人在打字就不重畫
  function renderPrizeEditor(s) {
    var key = JSON.stringify(s.settings);
    el['ending-seg'].querySelectorAll('input').forEach(function (input) { input.checked = input.value === s.settings.ending; });
    paintCount(el['count-stepper'], s.settings.count);
    el['settings-ending'].hidden = !s.settings.count;
    el['settings-ending-hint'].textContent = s.settings.ending === 'podium' ? T.endingHintPodium : T.endingHintRaffle;
    if (key === prizeKey || prizeTyping) return;
    prizeKey = key;
    drawPrizeRows(el['prize-rows'], s.settings.prizes, removePrize, s.settings.ending === 'podium');
    el['prize-add'].disabled = s.settings.prizes.length >= 8;
  }

  // 刪獎項：畫面馬上少一列，還沒打完的字一起帶走
  function removePrize(i) {
    var list = readPrizeRows(el['prize-rows']);
    var canEmpty = lastState.settings.ending === 'podium';
    if (list.length <= 1 && !canEmpty) return;
    list.splice(i, 1);
    prizeTyping = false;
    drawPrizeRows(el['prize-rows'], list, removePrize, canEmpty);
    el['prize-add'].disabled = list.length >= 8;
    prizeKey = '';
    send({ t: 'setSettings', prizes: list });
  }

  function prizeTotal(prizes) {
    return prizes.reduce(function (sum, p) { return sum + p.count; }, 0);
  }

  function prizeName(s, tier) {
    return tier == null || !s.settings.prizes[tier] ? '' : s.settings.prizes[tier].name;
  }

  // 下一步那顆按鈕現在要做什麼
  function nextStep(s) {
    var ev = s.event;
    if (s.phase === 'done' || !ev) return { text: T.next_done, off: true };
    if (ev.kind === 'podium') {
      var lines = s.podium.lines;
      if (ev.reveal < lines.length) return { text: t('next_revealPrize', { prize: prizeName(s, lines[lines.length - 1 - ev.reveal]) }), cta: true };
      return { text: t('next_reveal', { n: s.podium.steps - ev.reveal }), cta: true };
    }
    switch (ev.stage) {
      case 'intro': return { text: s.settings.prizes.length ? T.next_gifts : T.next_start }; // 演完會自動往下，也可以提早按
      case 'gifts': return { text: s.total ? T.next_start : T.next_drop, cta: true };
      case 'rank': return { text: s.index + 1 < s.total ? T.next_game : T.next_raffle, cta: true };
      case 'teams': return { text: T.next_how };
      case 'ready': return { text: T.next_start };
      case 'result':
        if (s.index + 1 < s.total) return { text: T.next_rank, cta: true };
        return { text: s.settings.ending === 'podium' ? T.next_podium : T.next_final, cta: true };
      case 'count': return { text: T.next_drop, cta: true };
      case 'drop': return ev.closing || ev.full ? { text: T.next_wait, off: true } : { text: T.next_dropSkip };
      case 'prize':
      case 'draw': return { text: t('next_draw', { prize: prizeName(s, s.raffle.tier) }), cta: true };
      case 'show': return ev.kind === 'game' ? { text: T.next_wait, off: true } : { text: afterDraw(s.raffle), cta: true }; // 直接展開，才不會按到旁邊的重抽（老闆 12/23）。小遊戲的 show 是看題目，不能按
      default: return { text: T.next_wait, off: true };
    }
  }

  // 抽到人之後：還有同一個獎 → 抽下一位；換獎 → 抽下一個獎；抽完了 → 看得獎名單
  function afterDraw(r) {
    if (r.winners.length + 1 >= r.slots) return T.next_winners;
    var got = r.winners.filter(function (w) { return w.tier === r.tier; }).length;
    return got + 1 < r.counts[r.tier] ? T.next_after : T.next_tier;
  }

  var nextAt = 0;
  function paintNextCount() {
    var n = nextAt ? Math.ceil((nextAt - Date.now()) / 1000) : 0;
    el['next-count'].textContent = n > 0 ? n : '';
  }
  setInterval(paintNextCount, 250);

  function renderNextButton(s) {
    var step = nextStep(s);
    el['next-text'].textContent = step.text;
    el['next'].disabled = !!step.off;
    el['redraw'].hidden = !(s.event && s.event.stage === 'show' && s.event.kind === 'raffle' && s.event.shown); // 名字公布了才能重抽
    // 自動往下：按鈕後面跟著倒數，不用催主持人按（老闆 12/28）；暫停的時候才亮起來
    nextAt = s.autoLeft != null ? Date.now() + s.autoLeft : 0;
    paintNextCount();
    el['pause'].hidden = !nextAt && !s.paused; // 固定秒數的畫面停不住，就不放這顆
    el['pause'].textContent = s.paused ? T.autoResume : T.autoPause;
    el['host-bar'].classList.toggle('is-cta', !!step.cta && !nextAt);
    el['host-bar'].classList.toggle('is-words', !step.off); // 按得下去就寫出下一步是什麼（老闆 12/23）
    // 結束後右下角按鈕不用了，左上角放「回首頁」（照賓果大亂鬥）
    var over = s.phase === 'done';
    el['host-bar'].classList.toggle('is-over', over);
    var home = document.getElementById('rf-home');
    if (over && !home) {
      home = node('a', 'btn rf-home', '‹ ' + T.backHome);
      home.id = 'rf-home';
      home.href = location.pathname;
      document.body.append(home);
    }
    if (home) home.hidden = !over;
  }

  /*
   * 中間的舞台。換階段才重畫（data-key），同一個階段收到新狀態只更新數字，不然動畫會一直從頭播。
   * 摸彩從丟券到抽出來是同一個畫面接著演，所以 key 不帶階段；小遊戲進行中的 key 由共用的那份決定。
   */
  function renderStage(s) {
    var box = el['event'];
    var ev = s.event;
    if (!ev) return;
    var playing = ev.kind === 'game' && minis.isPlaying(ev);
    var tub = ev.kind === 'raffle' && ['drop', 'draw', 'shake', 'show'].indexOf(ev.stage) >= 0;
    var key = playing ? minis.hostKey(ev) : tub ? 'tub|' + ev.seq : ev.key + '|' + s.phase;
    var was = box.getAttribute('data-key');
    if (was !== key) {
      // 換獎項：先拉上布幕，拉滿了才換底下的畫面。重新整理進來的（沒有上一個畫面）不演
      if (ev.kind === 'raffle' && ev.stage === 'prize' && was) {
        var cut = key + '|' + s.raffle.winners.length; // 整輪摸彩的 key 都一樣，要加上抽了幾位才分得出是哪一次
        if (curtainKey !== cut) { curtainKey = cut; curtain(s); }
        if (Date.now() < curtainShut) return;
      } else if (ev.welcome) {
        // 開場：布幕拉上寫歡迎來到，拉開才畫底下的畫面。重新整理進來的不演
        if (welcomed !== ev.seq && ev.ago < 1500) { welcomed = ev.seq; welcome(); }
        if (Date.now() < curtainShut) return;
      } else dropCurtain();
      box.setAttribute('data-key', key);
      box.replaceChildren();
      box.className = 'rf-event';
      if (playing) minis.host(box, ev);
      else if (tub) buildTub(box);
      else if (ev.stage === 'gifts') stageGifts(box, s, ev);
      else if (ev.kind === 'intro') box.append(node('h2', 'ev-title', T.introTitle), introSteps(ev, s));
      else if (ev.kind === 'rank') stageRank(box, ev, s);
      else if (ev.kind === 'podium') stagePodium(box, s);
      else if (ev.stage === 'done') stageWinners(box, s);
      else if (ev.stage === 'count') stageCount(box, s);
      else if (ev.stage === 'prize') stagePrize(box, s);
      else stageGame(box, ev, s);
    } else if (playing) minis.hostUpdate(box, ev);
    if (playing) whoGot(box, ev);
    if (tub) updateTub(box, s);
    paintHead(box);
  }
  // 這個畫面的標題（關卡名稱、第幾回合）搬到最上面那一列，原本的位置藏起來
  function paintHead(box) {
    var src = box.querySelector(':scope > .ev-chip, :scope > .ev-title, .mg-host > .mg-round');
    var text = src ? src.textContent : '';
    if (el['stage-head'].textContent !== text) el['stage-head'].textContent = text;
    box.classList.toggle('has-head', !!text);
  }

  // 開場介紹：跟小遊戲的說明同一套，一次演一步；演完停在最後一步等主持人按開始
  var INTRO_STEP_MS = 4000;
  function introSteps(ev, s) {
    var type = s.settings.ending;
    var ms = T['steps_' + type].length * INTRO_STEP_MS;
    return minis.steps({ type: type, ms: ms, left: ms - (Date.now() - introFrom) });
  }

  /*
   * 開場（老闆 12/23）：紅布幕寫「歡迎來到 摸彩券作戰」→ 拉開介紹怎麼玩 → 獎品從小到大亮相
   */
  var introFrom = 0, welcomed = 0;
  function welcome() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var text = node('div', 'rf-curtain-text is-welcome');
    text.append(node('small', '', T.welcome), node('b', '', T.navTitle));
    pullCurtain(text, WELCOME_MS - CURTAIN_CLOSE);
    curtainShut = Date.now() + WELCOME_MS - 60; // 拉開的那一刻才畫，第一步的動畫才看得到
    curtainTimers.push(setTimeout(function () { render(); fanfare(); }, WELCOME_MS));
  }

  var GIFT_COLORS = ['#e2483d', '#2f6fe0', '#2f9e5b', '#8a5bd0', '#e08a00'];
  function giftBox(color) {
    var shape = '<path d="M20 54h80v54H20z" fill="' + color + '"/><path d="M51 54h18v54H51z" fill="#ffc628"/><g class="rf-gift-lid"><path d="M12 36h96v20H12z" fill="' + color + '"/><path d="M51 36h18v20H51z" fill="#ffc628"/><path d="M60 35C44 8 22 14 30 27c5 8 18 8 30 8zM60 35C76 8 98 14 90 27c-5 8-18 8-30 8z" fill="#ffc628"/></g>';
    return '<svg class="rf-gift-art" viewBox="0 0 120 120" stroke-linejoin="round" aria-hidden="true"><g class="is-edge" stroke="#fff" stroke-width="15">' + shape + '</g><g stroke="#22222c" stroke-width="4">' + shape + '</g></svg>';
  }
  /*
   * 左邊聚光燈一次介紹一個獎（從小獎到頭獎），介紹完排進右邊的清單，頭獎最後留在左邊。
   * 獎項最多 8 個、名稱最多 24 個字：字級照字數和個數縮，長的會換行（老闆 12/23）
   */
  function stageGifts(box, s, ev) {
    var prizes = s.settings.prizes;
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var gap = Math.min(1500, 7600 / prizes.length); // 全部要在 9 秒內演完，手機才不會先公布
    var wrap = node('div', 'rf-show' + (prizes.length > 1 ? '' : ' is-one'));
    var spot = node('div', 'rf-spot');
    var list = node('ol', 'rf-lineup');
    list.style.setProperty('--n', prizes.length - 1);
    var rows = prizes.map(function (p, tier) {
      if (!tier) return null;
      var li = node('li');
      li.insertAdjacentHTML('beforeend', giftBox(GIFT_COLORS[tier % GIFT_COLORS.length]));
      li.append(node('b', '', p.name), node('span', '', t('prizeSeats', { n: p.count })));
      list.append(li);
      return li;
    });
    var show = function (tier) {
      if (!wrap.isConnected) return;
      var p = prizes[tier];
      if (rows[tier + 1]) rows[tier + 1].classList.add('is-in');
      var one = node('div', 'rf-spot-in' + (p.name.length > 16 ? ' is-xl' : p.name.length > 8 ? ' is-long' : p.name.length > 4 ? ' is-mid' : '') + (tier ? '' : ' is-top'));
      one.innerHTML = '<div class="rf-spot-art">' + giftBox(GIFT_COLORS[tier % GIFT_COLORS.length]) + (tier ? '' : CROWN) + '</div>';
      one.append(node('b', '', p.name), node('span', 'rf-spot-n', t('prizeSeats', { n: p.count })));
      spot.replaceChildren(node('i', 'rf-rays'), one);
      popSound();
      if (tier) return setTimeout(show, gap, tier - 1);
      wrap.classList.add('is-done');
      burst(90);
      fanfare();
      send({ t: 'shown', key: ev.key });
    };
    wrap.append(spot);
    if (prizes.length > 1) wrap.append(list);
    box.append(node('h2', 'ev-title', T.giftsTitle), wrap);
    if (still) { rows.forEach(function (li) { if (li) li.classList.add('is-in'); }); setTimeout(show, 0, 0); }
    else setTimeout(show, 400, prizes.length - 1);
  }

  // 選答案的小遊戲公布時：下面列出這回合誰得分（名單收起來了，這裡才看得到）
  function whoGot(box, ev) {
    var old = box.querySelector('.rf-gots');
    if (ev.stage === 'reveal' && ev.got && ['seconds', 'chicken', 'minority'].indexOf(ev.type) >= 0) {
      // 畫面上本來就列出人的小遊戲：直接貼在那個人旁邊
      if (box.querySelector('.rf-plus1')) return;
      var faces = [].filter.call(box.querySelectorAll('[data-who]'), function (face) { return ev.got[face.getAttribute('data-who')] > 0; });
      // 一邊超過 12 人時只剩頭像，貼在每個人身上會看不清楚：同一邊分數都一樣，改貼一張大的在人數旁邊
      if (box.querySelector('.is-tight')) {
        faces = [].filter.call(box.querySelectorAll('.mg-sidecol'), function (col) {
          var one = col.querySelector('[data-who]');
          return one && ev.got[one.getAttribute('data-who')] > 0;
        }).map(function (col) {
          var count = col.querySelector('.mg-siden');
          count.setAttribute('data-who', col.querySelector('[data-who]').getAttribute('data-who'));
          return count;
        });
      }
      faces.forEach(function (face, i) {
        var at = 1 + i * Math.min(0.12, 1 / faces.length);
        var tag = node('i', 'rf-plus1', '+' + ev.got[face.getAttribute('data-who')]);
        tag.style.animationDelay = at + 's';
        face.append(tag);
        setTimeout(function () { if (tag.isConnected) popSound(); }, at * 1000);
      });
      return;
    }
    if (ev.stage !== 'reveal' || !ev.got || ['joker', 'count', 'spot', 'math', 'sync'].indexOf(ev.type) < 0) { if (old) old.remove(); return; }
    if (old) return;
    var ids = ev.players.filter(function (id) { return ev.got[id] > 0; }).sort(function (a, b) { return ev.got[b] - ev.got[a]; });
    if (!ids.length) return;
    if (ev.type === 'sync' && ids.length > 12) ids = ids.slice(0, 8); // 同拍幾乎每個人都有分，人多只列前 8 名，其他人看手機
    var row = node('div', 'rf-gots' + (ids.length > 12 ? ' is-many' : ''));
    ids.forEach(function (id, i) {
      var one = who(id, 40);
      var plus = node('i', '', '+' + ev.got[id]);
      var at = 0.9 + i * Math.min(0.12, 1 / ids.length);
      one.append(plus);
      one.style.animationDelay = at + 's';
      plus.style.animationDelay = at + 0.35 + 's'; // 人先出現，再把加分貼上去
      setTimeout(function () { if (plus.isConnected) popSound(); }, (at + 0.35) * 1000);
      row.append(one);
    });
    box.append(row);
  }

  /*
   * 目前排名（每個小遊戲結束、最後一關除外；老闆 12/23：一條一條的列表太無趣）：
   * 前五名的大頭像站在柱子上，從上一關的分數一格一格長到現在的，第一名最後戴皇冠；其他人用頭像排在下面
   */
  function placeOf(list, points, p) { return list.filter(function (x) { return points(x) > points(p); }).length + 1; }
  var RANK_WAIT = 700, RANK_GROW = 1800;
  var CROWN = '<svg class="rf-crown" viewBox="0 0 64 44" aria-hidden="true"><path d="M6 38 3 10l15 11L32 4l14 17 15-11-3 28z" fill="#ffc628" stroke="#22222c" stroke-width="4" stroke-linejoin="round"/></svg>';
  function stageRank(box, ev, s) {
    var now = function (p) { return p.points; };
    var past = function (p) { return p.points - (ev.gain[p.id] || 0); };
    var list = s.players.slice().sort(function (a, b) { return b.points - a.points; });
    var most = Math.max(1, list[0].points);
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var tall = function (n) { return 9 + 7 * Math.max(0, n) / most + 'vh'; };
    var place = function (p) { return placeOf(list, now, p); };
    var move = function (p) {
      var n = s.index ? placeOf(list, past, p) - place(p) : 0;
      return n ? node('span', 'rf-move ' + (n > 0 ? 'is-up' : 'is-down'), (n > 0 ? '▲' : '▼') + Math.abs(n)) : null;
    };
    var bars = node('ol', 'rf-bars');
    var grown = [];
    list.slice(0, 5).forEach(function (p, i) {
      var li = node('li', 'rf-bar b' + i);
      var head = node('div', 'rf-bar-head');
      head.append(avatarSvg(p.avatar, 96, p.nickname));
      if (place(p) === 1 && p.points) head.insertAdjacentHTML('beforeend', CROWN);
      var col = node('div', 'rf-bar-col');
      var score = node('span', 'rf-bar-score');
      col.append(node('b', '', String(place(p))), score);
      var name = node('p', 'rf-bar-name');
      name.append(node('span', '', p.nickname));
      var m = move(p);
      if (m) name.append(m);
      li.append(head, col, name);
      bars.append(li);
      var paint = function (k) { score.textContent = t('pointsTag', { n: Math.round(past(p) + (p.points - past(p)) * k) }); col.style.height = tall(past(p) + (p.points - past(p)) * k); };
      paint(still ? 1 : 0);
      grown.push(paint);
    });
    box.append(node('p', 'ev-chip', s.index + 1 < s.total ? T.rankTitle + '　' + t('gameNo', { n: s.index + 1, total: s.total }) : T.finalTitle), bars);
    var rest = list.slice(5); // 柱子矮一點，下面照名次一排一排往下排，40 人也全部列得出來（老闆 12/23）
    if (rest.length) {
      var ul = node('ul', 'rf-others' + (rest.length > 24 ? ' is-crowd' : rest.length > 10 ? ' is-many' : ''));
      rest.forEach(function (p, i) {
        var li = node('li');
        li.style.animationDelay = (RANK_WAIT + RANK_GROW) / 1000 + i * Math.min(0.06, 0.8 / rest.length) + 's';
        var face = node('div', 'rf-face');
        face.append(avatarSvg(p.avatar, 48, p.nickname), node('b', '', String(place(p))));
        li.append(face, node('span', '', p.nickname));
        ul.append(li);
      });
      box.append(ul);
    }
    // 一格一格往上長（12 格，像逐格動畫）
    var step = still ? 12 : 0;
    var up = function () {
      if (!bars.isConnected) return;
      step += 1;
      grown.forEach(function (paint) { paint(Math.min(1, step / 12)); });
      if (step < 12) { flapSound(); return setTimeout(up, RANK_GROW / 12); }
      bars.classList.add('is-done');
      popSound();
      send({ t: 'shown', key: ev.key });
    };
    setTimeout(up, still ? 0 : RANK_WAIT);
  }

  function stageGame(box, ev, s) {
    if (ev.stage === 'spin') {
      box.append(node('p', 'ev-chip', t('gameNo', { n: s.index + 1, total: s.total })), miniSlot(ev.type));
      return;
    }
    if (ev.stage === 'result') return stageResult(box, ev, s);
    if (ev.stage === 'teams') return stageTeams(box, ev);
    box.append(node('h2', 'ev-title', minis.title(ev.type)), minis.steps(ev)); // 說明演完就開始，不用倒數（老闆 12/23）
  }

  // 這關得分：前三名一個一個出來，其他人最後一起
  var RESULT_MS = 2500; // 「這關得分」翻完要多久；左邊的排名等它翻完才動
  // 分隊遊戲的說明之前：先看每一隊有誰（老闆 12/23）
  function teamsOf(ev) {
    var out = [];
    ev.players.forEach(function (id) {
      var n = ev.teams[id];
      if (n != null) (out[n] = out[n] || []).push(id);
    });
    return out;
  }
  function stageTeams(box, ev) {
    var teams = teamsOf(ev);
    var most = Math.max.apply(null, teams.map(function (x) { return x.length; }));
    var inner = teams.length === 2 && most > 7 ? 2 : 1;
    var board = node('div', 'rf-teams is-list');
    board.style.setProperty('--teams', teams.length);
    board.style.setProperty('--inner', inner);
    board.style.setProperty('--rows', Math.ceil(most / inner));
    box.append(node('p', 'ev-chip', minis.title(ev.type)), node('h2', 'rf-ask', T.teamsTitle), board);
    var row = function (id) {
      var li = node('li', 'ev-rank-row');
      li.style.animation = 'none';
      li.append(who(id, 28));
      return li;
    };
    teams.forEach(function (ids, k) {
      var part = node('section', 'rf-team team' + k);
      var head = node('p', 'rf-teamhead');
      head.append(node('b', '', T['team' + k]), node('span', '', t('teamCount', { n: ids.length })));
      var ol = node('ol', 'ev-rank');
      part.append(head, ol);
      board.append(part);
      ids.forEach(function (id, i) {
        var li = row(id);
        ol.append(li);
        var blank = row(id);
        blank.classList.add('is-blank');
        flap(li, [blank, row(anyOf(ev.players)), row(anyOf(ev.players))], 300 + i * Math.min(140, 1400 / most) + k * 70);
      });
    });
  }

  var TEAM_RESULT_MS = 5200;

  /*
   * 分隊玩的（拔河、傳燈、同拍）：先公布哪隊贏，再一隊一區照隊內排名，贏的在前（老闆 12/23）
   */
  function rankTeams(ev, list) {
    var teams = [];
    list.forEach(function (r) {
      var id = ev.teams[r.id];
      if (id == null) return;
      var team = teams.filter(function (x) { return x.id === id; })[0];
      if (!team) teams.push(team = { id: id, rows: [], score: 0 });
      team.rows.push(r); // list 已經照分數排好
    });
    teams.forEach(function (x) {
      if (ev.type === 'tug') x.score = ev.tug[x.id];
      else if (ev.type === 'relay') x.score = ev.lights[x.id].done != null ? 1e7 - ev.lights[x.id].done : ev.lights[x.id].n; // 先傳完的贏，沒傳完的看傳了幾下
      else x.score = x.rows.reduce(function (n, r) { return n + r.points; }, 0) / x.rows.length;
    });
    teams.sort(function (a, b) { return b.score - a.score; });
    teams.forEach(function (x) { x.place = placeOf(teams, function (y) { return y.score; }, x); });
    return teams;
  }

  function teamResult(box, ev, list) {
    var teams = rankTeams(ev, list);
    var tie = teams.length > 1 && teams[0].score === teams[1].score;
    var title = node('h2', 'rf-ask rf-teamwin team' + teams[0].id, tie ? T.teamTie : t('teamWin', { team: T['team' + teams[0].id] }));
    if (tie) title.className = 'rf-ask rf-teamwin';
    var most = Math.max.apply(null, teams.map(function (x) { return x.rows.length; }));
    var inner = teams.length === 2 && most > 7 ? 2 : 1;
    var board = node('div', 'rf-teams is-c' + teams.length * inner);
    board.style.setProperty('--teams', teams.length);
    board.style.setProperty('--inner', inner);
    board.style.setProperty('--rows', Math.ceil(most / inner));
    box.append(title, board);
    var at = 1700; // 先讓大家看到哪隊贏
    teams.forEach(function (x, k) {
      var part = node('section', 'rf-team team' + x.id);
      var head = node('p', 'rf-teamhead');
      head.append(node('b', '', (k && !tie ? '' : '🏆 ') + T['team' + x.id]));
      if (ev.type === 'tug') head.append(node('span', '', t('teamTaps', { n: x.score })));
      if (ev.type === 'relay' && ev.lights[x.id].done != null) head.append(node('span', '', t('relayDoneIn', { s: (ev.lights[x.id].done / 1000).toFixed(1) })));
      var ol = node('ol', 'ev-rank');
      if (teams.length > 2) part.append(node('b', 'rf-teamplace n' + x.place, t('rankYou', { n: x.place }))); // 每一隊第幾名都標（老闆 12/23）
      part.append(head, ol);
      board.append(part);
      var row = function (r, place) {
        var li = node('li', 'ev-rank-row');
        li.style.animation = 'none';
        li.append(node('span', 'ev-place', place), who(r.id, 28));
        if (ev.react) li.append(node('span', 'rf-react', place && ev.react[r.id] ? t('relaySec', { s: (ev.react[r.id] / 1000).toFixed(2) }) : ''));
        li.append(node('span', 'ev-score', place ? t('pointsPlus', { n: r.points }) : ''));
        return li;
      };
      var gap = Math.min(130, 1100 / x.rows.length);
      x.rows.forEach(function (r, i) {
        var li = row(r, String(placeOf(x.rows, function (y) { return y.points; }, r)));
        ol.append(li);
        var blank = row(r, '');
        blank.classList.add('is-blank');
        flap(li, [blank, row(anyOf(x.rows), ''), row(anyOf(x.rows), '')], at + (x.rows.length - 1 - i) * gap);
      });
      at += teams.length > 2 ? 800 : 1500;
    });
    fanfare();
  }

  function stageResult(box, ev, s) {
    var list = ev.players.filter(function (id) { return s.players.some(function (p) { return p.id === id; }); })
      .map(function (id) { return { id: id, points: ev.points[id] || 0, shot: ev.shots && ev.shots[id] }; })
      .sort(function (a, b) { return b.points - a.points; });
    box.append(node('p', 'ev-chip', minis.title(ev.type)));
    if (ev.teams && list.length) return teamResult(box, ev, list);
    box.append(node('h2', 'rf-ask', T.resultTitle));
    if (ev.color) {
      var aim = node('p', 'rf-aim');
      aim.append(node('span', '', T.colorTarget), minis.swatch(ev.color.hex));
      box.append(aim);
    }
    // 全部的人都列出來（老闆 12/23）：人越多欄數越多、越緊，40 人是四欄十列
    var n = list.length;
    var ol = node('ol', 'ev-rank' + (n > 8 ? ' is-many' : '') + (n > 12 ? ' is-3' : '') + (n > 24 ? ' is-4' : ''));
    ol.style.setProperty('--rows', Math.ceil(n / (n > 24 ? 4 : 3)));
    var gap = Math.min(160, 1500 / n); // 不管幾個人，都在差不多的時間內翻完
    var row = function (r, place) {
      var li = node('li', 'ev-rank-row');
      li.style.animation = 'none';
      li.append(node('span', 'ev-place', place), who(r.id, n > 24 ? 22 : n > 12 ? 28 : 36));
      if (r.shot) li.append(minis.swatch(r.shot.hex));
      if (ev.nums) li.append(node('span', 'rf-react', place ? '🎲 ' + (ev.nums[r.id] || '–') : ''));
      li.append(node('span', 'ev-score', !place ? '' : ev.color && !r.shot ? T.noAnswer : t('pointsPlus', { n: r.points })));
      return li;
    };
    box.append(ol);
    // 像車站看板一樣翻出來：從最後一名往上翻，第一名最後才停（老闆 12/23）
    list.forEach(function (r, i) {
      var place = placeOf(list, function (y) { return y.points; }, r); // 同分同名次
      var li = row(r, String(place));
      if (place < 4 && r.points) li.classList.add('is-win', 'n' + place);
      ol.append(li);
      var blank = row(r, '');
      blank.classList.add('is-blank');
      flap(li, [blank, row(anyOf(list), ''), row(anyOf(list), ''), row(anyOf(list), '')], 200 + (n - 1 - i) * gap);
    });
  }

  // 選小遊戲用設計系統的拉霸（.slot）：轉幾圈後停在這次的小遊戲
  var MINI_SLOT_MS = 3600;
  // 停在倒數第二圈：最後一圈留著墊在下面，不然抽到清單最後一個時下面是空的（老闆 12/23）
  function miniSlot(type) {
    var keys = GAMES;
    var loops = Math.max(3, Math.ceil(40 / keys.length) + 2);
    var box = node('div', 'slot rf-slotm is-spinning');
    var win = node('div', 'slot-window');
    var reel = node('ul', 'slot-reel');
    for (var l = 0; l < loops; l += 1) keys.forEach(function (k) {
      var li = node('li');
      li.append(node('span', 'slot-text', minis.title(k)));
      reel.append(li);
    });
    win.append(reel);
    box.append(win);
    var start = Math.floor(Math.random() * keys.length) + keys.length;
    var target = (loops - 2) * keys.length + Math.max(0, keys.indexOf(type));
    var place = function (row, ms) {
      var h = reel.children[0].getBoundingClientRect().height || 1; // 要小數：offsetHeight 取整數，滾 40 格會偏十幾 px
      reel.style.transition = ms ? 'transform ' + ms + 'ms cubic-bezier(.12,.75,.2,1)' : 'none';
      reel.style.transform = 'translateY(' + -(row - 1) * h + 'px)';
    };
    requestAnimationFrame(function () {
      place(start, 0);
      void reel.offsetHeight;
      requestAnimationFrame(function () { place(target, MINI_SLOT_MS); });
    });
    setTimeout(function () {
      box.classList.remove('is-spinning');
      if (reel.children[target]) reel.children[target].classList.add('on');
    }, MINI_SLOT_MS + 50);
    return box;
  }

  function countdownNode() {
    var ring = node('span', 'timer-ring rf-ring');
    ring.setAttribute('data-countdown', '');
    ring.innerHTML = '<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="track" cx="60" cy="60" r="50" fill="none" stroke-width="12"/><circle class="arc" cx="60" cy="60" r="50" fill="none" stroke-width="12" stroke-linecap="round" stroke-dasharray="314.16" stroke-dashoffset="0"/></svg><span class="num"></span>';
    paintRing(ring);
    return ring;
  }

  function paintRing(ring) {
    var left = Math.max(0, deadline - Date.now());
    var frac = deadlineTotal ? Math.min(1, left / deadlineTotal) : 0;
    ring.querySelector('.arc').setAttribute('stroke-dashoffset', (RING_C * (1 - frac)).toFixed(1));
    var num = ring.querySelector('.num');
    var text = secondsLeft();
    if (num.textContent !== text) num.textContent = text;
    ring.classList.toggle('is-urgent', left <= 3000);
  }

  function secondsLeft() {
    return String(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
  }

  /* ---------- 摸彩（大螢幕） ---------- */

  var TICKET_BG = '<svg class="rf-ticket-bg" viewBox="0 0 200 104" preserveAspectRatio="none" aria-hidden="true">' +
    '<path d="M12 6h176a8 8 0 0 1 8 8v24a14 14 0 0 0 0 28v24a8 8 0 0 1-8 8H12a8 8 0 0 1-8-8V66a14 14 0 0 0 0-28V14a8 8 0 0 1 8-8z" fill="var(--tk, #ffc628)" stroke="#22222c" stroke-width="4" vector-effect="non-scaling-stroke"/>' +
    '<path d="M46 16v72" stroke="#22222c" stroke-width="3" stroke-dasharray="5 6" vector-effect="non-scaling-stroke"/></svg>';
  var BOX_BACK = '<svg viewBox="0 0 320 60" aria-hidden="true"><path d="M44 10h232l32 44H12z" fill="#c93a30" stroke="#22222c" stroke-width="5" stroke-linejoin="round"/><path d="M92 24h136l10 18H82z" fill="#22222c"/></svg>';
  var BOX_FRONT = '<svg viewBox="0 0 320 210" aria-hidden="true"><g stroke="#22222c" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">' +
    '<path d="M12 4h296l-10 186a14 14 0 0 1-14 14H36a14 14 0 0 1-14-14z" fill="#e2483d"/>' +
    '<path d="M13 22h294l-2 26H15z" fill="#ffc628"/>' +
    '<circle cx="160" cy="124" r="52" fill="#fff4e8"/><path d="M136 138c12 13 36 13 48 0" fill="none"/></g>' +
    '<circle cx="142" cy="115" r="6" fill="#22222c"/><circle cx="178" cy="115" r="6" fill="#22222c"/>' +
    '<ellipse cx="128" cy="131" rx="8" ry="5" fill="#f9b4a8"/><ellipse cx="192" cy="131" rx="8" ry="5" fill="#f9b4a8"/></svg>';

  function ticketNode(cls, text) {
    var n = node('div', 'rf-ticket ' + (cls || ''));
    n.innerHTML = TICKET_BG;
    n.append(node('span', 'rf-ticket-text', text));
    return n;
  }

  function stageCount(box, s) {
    box.append(node('h2', 'ev-title', T.countTitle), node('p', 'ev-desc', t('countRule', { n: POINTS_PER_TICKET })));
    // 格子照人數撐滿畫面，字跟著格子放大（老闆 12/23）
    var all = ranked(s);
    var cols = all.length > 24 ? 4 : all.length > 12 ? 3 : 2;
    var ul = node('ul', 'rf-count');
    ul.style.setProperty('--cols', cols);
    ul.style.setProperty('--rows', Math.ceil(all.length / cols));
    all.forEach(function (p, i) {
      var li = node('li');
      li.style.animationDelay = Math.min(i * 0.08, 1.6) + 's';
      li.append(node('span', 'ev-place', String(placeOf(all, function (x) { return x.points; }, p))), who(p.id, 32), ticketNode('is-sm', '×' + p.tickets));
      ul.append(li);
    });
    box.append(ul);
  }

  // 抽之前先秀這次抽什麼獎、抽幾位；下面列出全部的獎，抽過的打勾（老闆 12/23）
  function stagePrize(box, s) {
    var r = s.raffle;
    var card = node('div', 'rf-prize-card');
    card.append(node('b', '', prizeName(s, r.tier)), node('span', '', t('prizeCount', { n: r.counts[r.tier] })));
    var ul = node('ul', 'rf-prize-list');
    s.settings.prizes.forEach(function (p, tier) {
      if (!r.counts[tier]) return;
      var li = node('li', tier === r.tier ? 'is-now' : tier > r.tier ? 'is-done' : '');
      li.append(node('b', '', p.name), node('span', '', tier > r.tier ? '✓' : t('prizeSeats', { n: r.counts[tier] })));
      ul.append(li);
    });
    box.append(node('h2', 'ev-title', T.prizeTitle), card, ul);
  }

  function buildTub(box) {
    box.classList.add('is-tub');
    var tub = node('div', 'rf-tub');
    var back = node('div', 'rf-box-back');
    back.innerHTML = BOX_BACK;
    var front = node('div', 'rf-box-front');
    front.innerHTML = BOX_FRONT;
    tub.append(back, node('div', 'rf-fly'), front, node('div', 'rf-over'));
    box.append(node('h2', 'rf-ask'), tub, node('div', 'rf-under'));
  }

  function updateTub(box, s) {
    var ev = s.event;
    var tub = box.querySelector('.rf-tub');
    var fly = box.querySelector('.rf-fly');
    var ask = box.querySelector('.rf-ask');
    var under = box.querySelector('.rf-under');
    // 手機丟幾張，這裡就飛進去幾張。第一次畫（重新整理大螢幕）不補演
    var first = !box.hasAttribute('data-seen');
    if (first) {
      box.setAttribute('data-seen', '');
      if (ev.stage !== 'drop' || ev.left < deadlineTotal - 500) s.players.forEach(function (p) { droppedSeen[p.id] = p.dropped; });
    }
    var wait = 0;
    s.players.forEach(function (p) {
      for (var i = droppedSeen[p.id] || 0; i < p.dropped; i += 1) {
        if (wait < 2400) throwTicket(fly, p, wait);
        wait += 90;
      }
      droppedSeen[p.id] = p.dropped;
    });
    if (ev.stage === 'drop') {
      ask.textContent = ev.closing ? T.dropClosing : ev.full ? T.dropFull : T.dropTitle;
      var n = s.players.reduce(function (a, p) { return a + p.dropped; }, 0);
      var total = s.players.reduce(function (a, p) { return a + p.tickets; }, 0);
      if (!under.firstChild) under.append(countdownLine(''));
      if (ev.closing || ev.full) under.querySelectorAll('[data-countdown]').forEach(function (x) { x.remove(); });
      under.querySelector('.ev-count-text').textContent = t('dropCount', { n: n, total: total });
      return;
    }
    if (tub.getAttribute('data-stage') === ev.key) return;
    tub.setAttribute('data-stage', ev.key);
    tub.classList.toggle('is-shaking', ev.stage === 'shake');
    fly.querySelectorAll('.rf-win').forEach(function (x) { x.remove(); });
    clearTimeout(revealTimer);
    under.replaceChildren();
    var prize = prizeName(s, s.raffle.tier);
    if (ev.stage === 'draw') {
      var seats = s.raffle.counts[s.raffle.tier];
      var won = winnersOf(s, s.raffle.tier);
      var nth = won.length + 1;
      ask.textContent = seats > 1 ? t('drawNth', { prize: prize, i: nth, n: seats }) : t('drawTitle', { prize: prize });
      if (won.length) under.append(winnerRow(won));
    }
    if (ev.stage === 'shake') ask.textContent = T.shaking;
    if (ev.stage === 'show') {
      ask.textContent = T.shaking;
      fly.append(winTicket(s));
      var flip = fly.querySelector('.rf-win-in');
      var since = Date.now();
      revealTimer = setTimeout(function open() {
        // 電腦卡頓時動畫會比計時慢：等券真的翻開才公布，最多多等 5 秒
        var busy = flip.getAnimations && flip.getAnimations().some(function (a) { return a.playState !== 'finished'; });
        if (busy && Date.now() - since < REVEAL_MS + 5000) { revealTimer = setTimeout(open, 100); return; }
        ask.textContent = t('winTitle', { prize: prize });
        burst(s.raffle.tier === 0 ? 130 : 60);
        fanfare();
        send({ t: 'shown', key: ev.key });
      }, REVEAL_MS);
    }
  }

  // 一張券從螢幕下面飛上來，先從箱子前面飛過（.rf-over 疊在箱子上面），到洞的上方再換到 .rf-fly 掉進去
  // （.rf-fly 夾在箱子的蓋子和正面之間，掉下去就被正面擋住）。以前全程都在 .rf-fly，往上飛時會被箱子蓋住（老闆 12/23）
  function throwTicket(fly, p, wait) {
    var tk = ticketNode('is-fly', p.nickname);
    fly.parentNode.querySelector('.rf-over').append(tk);
    var from = (Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 260);
    var spin = (Math.random() * 80 - 40);
    if (!tk.animate) return tk.remove();
    var top = { translate: from * 0.25 + 'px -24vh', rotate: -spin / 3 + 'deg', scale: 1 };
    tk.animate([{ translate: from + 'px 460px', rotate: spin + 'deg', scale: 1.3 }, top], { duration: 660, delay: wait, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'both' }).onfinish = function () {
      if (!tk.isConnected) return;
      fly.append(tk);
      tk.animate([top, { translate: '0 70px', rotate: '0deg', scale: 0.8 }], { duration: 440, easing: 'cubic-bezier(.6,0,.9,.6)', fill: 'both' }).onfinish = function () { tk.remove(); };
    };
    setTimeout(popSound, wait + 1000);
  }

  // 抽中的那張：從箱子升起來（背面），再翻開看到名字
  function winTicket(s) {
    var p = playerById(s.raffle.current);
    var wrap = node('div', 'rf-win');
    var inner = node('div', 'rf-win-in');
    var back = ticketNode('rf-win-back', T.ticketWord);
    var front = ticketNode('rf-win-front', '');
    front.lastChild.append(avatarSvg(p.avatar, 84, p.nickname), node('b', '', p.nickname));
    inner.append(back, front);
    wrap.append(inner);
    return wrap;
  }

  // 某一個獎的得主，新抽到的在前面
  function winnersOf(s, tier) {
    return s.raffle.winners.filter(function (w) { return w.tier === tier; }).reverse();
  }
  // 抽的時候只列這個獎的得主，前面抽完的獎不留在畫面上（老闆 12/23）
  function winnerRow(people) {
    var row = node('div', 'rf-crowd');
    people.slice(0, 8).forEach(function (w) {
      var item = node('span', 'rf-won-item');
      item.append(whoOf(w, 32));
      row.append(item);
    });
    return row;
  }

  /* 換獎項的過場（老闆 12/23）：紅布幕拉上 → 布幕上恭喜剛抽完那個獎的得主 → 拉開就是下一個獎 */
  var WELCOME_MS = 3800; // 開場的布幕從拉上到拉開（手機也照這個時間等）
  var CURTAIN_CLOSE = 600, CURTAIN_HOLD = 2400, CURTAIN_NAMES = 12;
  var curtainKey = '', curtainShut = 0, curtainEl = null, curtainTimers = [];
  function dropCurtain() {
    curtainTimers.forEach(clearTimeout);
    curtainTimers = [];
    curtainShut = 0;
    if (curtainEl) curtainEl.remove();
    curtainEl = null;
  }
  function curtain(s) {
    dropCurtain();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var last = s.raffle.winners[s.raffle.winners.length - 1];
    var text = node('div', 'rf-curtain-text');
    text.append(node('b', '', last ? t('curtainDone', { prize: prizeName(s, last.tier) }) : T.curtainStart));
    if (last) {
      var people = winnersOf(s, last.tier);
      var row = node('div', 'rf-crowd');
      people.slice(0, CURTAIN_NAMES).forEach(function (w) {
        var item = node('span', 'rf-won-item');
        item.append(whoOf(w, 44));
        row.append(item);
      });
      text.append(row);
      if (people.length > CURTAIN_NAMES) text.append(node('small', '', t('moreRows', { n: people.length - CURTAIN_NAMES })));
    }
    pullCurtain(text, last ? CURTAIN_HOLD : CURTAIN_HOLD / 2);
  }
  // 拉上布幕、停 hold 毫秒、再拉開。拉滿時重畫底下（curtainShut 之前 renderStage 不會換畫面）
  function pullCurtain(text, hold) {
    dropCurtain();
    curtainEl = node('div', 'rf-curtain');
    curtainEl.append(node('i', 'is-left'), node('i', 'is-right'), text);
    document.body.append(curtainEl);
    curtainShut = Date.now() + CURTAIN_CLOSE;
    sfx(function (at) { noise(at, 0.12, 0.5, 900); });
    curtainTimers = [
      setTimeout(render, CURTAIN_CLOSE + 20),
      setTimeout(function () {
        curtainEl.classList.add('is-open');
        sfx(function (at) { noise(at, 0.12, 0.5, 900); });
        // 卡片在布幕後面就演完了，拉開時重新掉一次
        var card = el['event'].querySelector('.rf-prize-card');
        if (card) card.getAnimations().forEach(function (a) { a.currentTime = -250; a.play(); });
        setTimeout(popSound, 450);
      }, CURTAIN_CLOSE + hold),
      setTimeout(dropCurtain, CURTAIN_CLOSE * 2 + hold),
    ];
  }

  // 得獎的人可能已經離開房間，用抽中當下存的名字
  function whoOf(p, size) {
    var span = node('span', 'rf-who');
    span.append(avatarSvg(p.avatar, size, p.nickname), node('b', '', p.nickname));
    return span;
  }

  function winnerTiers(s, size) {
    var ul = node('ul', 'rs-tiers');
    s.settings.prizes.forEach(function (prize, tier) {
      var people = s.raffle.winners.filter(function (w) { return w.tier === tier; });
      if (!people.length) return;
      var li = node('li', 'rs-tier is-open' + (tier === 0 ? ' is-top' : ''));
      var list = node('div', 'rs-people');
      people.forEach(function (w) { list.append(whoOf(w, size)); });
      li.append(node('span', 'rs-name', prize.name), list);
      ul.append(li);
    });
    return ul;
  }

  function stageWinners(box, s) {
    box.append(node('h2', 'ev-title', T.doneTitle), winnerTiers(s, 40));
  }

  /* ---------- 照名次頒獎（大螢幕）：版面照賓果大亂鬥，頒獎台＋下面一個獎一排 ---------- */

  // 這一次按下去要揭曉的：先是台下的獎（從最小的開始），再來第三、二、一名
  function revealed(s, rank) {
    var plan = s.podium;
    var open = s.event.reveal;
    if (rank >= 3) {
      if (rank >= plan.slots.length) return s.phase === 'done';
      return open >= plan.lines.length - plan.lines.indexOf(plan.slots[rank]);
    }
    return open >= plan.steps - rank;
  }

  function stagePodium(box, s) {
    var plan = s.podium;
    var list = ranked(s);
    var n = Math.min(3, list.length);
    var open = s.event.reveal;
    var over = s.phase === 'done';
    var hasLines = plan.lines.length > 0;
    box.classList.toggle('has-lines', hasLines);
    box.append(node('h2', 'rf-ask', over ? T.podiumDone : T.podiumTitle));
    var podium = node('div', 'rs-podium');
    var vh = window.innerHeight / 100;
    [1, 0, 2].forEach(function (i) {
      if (i >= n) return;
      var shown = revealed(s, i);
      var col = node('div', 'rs-col rs-p' + (i + 1) + (shown ? ' is-open' : '') + (open === plan.steps - i ? ' is-new' : ''));
      var people = node('div', 'rs-people');
      if (shown) {
        var w = node('span', 'rs-who');
        var px = Math.round((hasLines ? (i === 0 ? 12 : 9) : i === 0 ? 17 : 12) * vh);
        var av = avatarSvg(list[i].avatar, px, list[i].nickname);
        av.style.setProperty('--av', px + 'px');
        w.append(av, node('b', '', list[i].nickname));
        people.append(w);
      } else people.append(node('span', 'rs-q', '?'));
      var block = node('div', 'rs-block');
      var head = node('div', 'rf-rank');
      head.append(node('span', 'rs-rank', String(i + 1)), node('span', 'rs-name', prizeName(s, plan.slots[i])));
      block.append(head, node('span', 'rf-rank-points', shown ? t('pointsTag', { n: list[i].points }) : ''));
      col.append(people, block);
      podium.append(col);
    });
    box.append(podium);
    var newLine = null;
    if (hasLines) {
      var ul = node('ul', 'rs-lines');
      plan.lines.forEach(function (tier, k) {
        var shown = open >= plan.lines.length - k;
        var li = node('li', 'rs-line' + (open === plan.lines.length - k ? ' is-new' : ''));
        var who4 = [];
        for (var r = 3; r < plan.slots.length; r += 1) if (plan.slots[r] === tier) who4.push(r);
        var people = node('div', 'rs-people' + (who4.length > 12 ? ' is-crowd' : who4.length > 6 ? ' is-chips' : ''));
        if (!shown) people.append(node('span', 'rs-q', '?'));
        else who4.forEach(function (r) {
          var one = whoOf(list[r], who4.length > 12 ? 26 : 34);
          one.prepend(node('i', '', String(r + 1)));
          people.append(one);
        });
        if (li.classList.contains('is-new')) newLine = li;
        li.append(node('span', 'rs-name', prizeName(s, tier)), people);
        ul.append(li);
      });
      box.append(ul);
    }
    // 獎很多、一個畫面放不下：先捲到最下面，從最小的獎一路往上揭曉到頒獎台；放得下就完全不捲（老闆 12/23）
    var last = box.querySelector('.rs-line:last-child');
    var top = function (el) { return el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop; };
    var room = box.clientHeight - 84; // 右下角按鈕的高度留著
    var max = last ? Math.max(0, top(last) + last.offsetHeight - room) : 0;
    var to = !open ? max : newLine ? Math.max(0, Math.min(max, top(newLine) + newLine.offsetHeight / 2 - room / 2)) : 0;
    box.scrollTop = open ? podiumAt : 0; // 每按一次整塊重畫，先回到剛剛的位置再捲
    podiumAt = to;
    clearTimeout(podiumScroll);
    podiumScroll = setTimeout(function () { if (Math.abs(box.scrollTop - to) > 2) box.scrollTo({ top: to, behavior: 'smooth' }); }, open ? 60 : 1200);
    if (open) {
      burst(over ? 130 : 50);
      fanfare();
    }
  }
  var podiumScroll = 0;
  var podiumAt = 0; // 頒獎台現在捲到哪

  // 頒獎彩帶：一把紙片從上面灑下來
  function burst(count) {
    var layer = node('div', 'rs-burst');
    var colors = ['#ffc628', '#e2483d', '#5b8def', '#2fb36b', '#8b6cf0', '#ee7b6a'];
    for (var i = 0; i < count; i += 1) {
      var p = node('i');
      p.style.left = Math.random() * 100 + '%';
      p.style.background = colors[i % colors.length];
      p.style.setProperty('--dx', (Math.random() * 240 - 120) + 'px');
      p.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      p.style.animationDelay = Math.random() * 0.6 + 's';
      p.style.animationDuration = 1.8 + Math.random() * 1.4 + 's';
      layer.append(p);
    }
    document.body.append(layer);
    setTimeout(function () { layer.remove(); }, 4200);
  }

  /* ===== 手機 ===== */

  /*
   * 中獎卡：抽中的那一刻整頁只剩這張，之後主持人繼續抽別人也一直留在下面（老闆 12/23）
   */
  function prizeCard(s) {
    var box = el['p-event'];
    var card = document.getElementById('p-prize');
    var ev = s.event;
    var now = ev && ev.kind === 'raffle' && ev.stage === 'show' && phoneMayTell && s.raffle.current === me.id;
    var won = s.raffle && s.raffle.winners.filter(function (w) { return w.id === me.id; })[0];
    box.hidden = !!now || s.phase === 'lobby';
    if (!now && !won) {
      if (card) card.remove();
      return;
    }
    if (!card) {
      card = node('div', 'rf-prize');
      card.id = 'p-prize';
      var mine = playerById(me.id);
      var wonName = node('p', 'rf-prize-name', prizeName(s, now ? s.raffle.tier : won.tier));
      // 最長的字放得進一行就不從字中間斷開（西文「cafetería」、日文「ワイヤレスイヤホン」）；最小 28px
      var wide = Math.max.apply(null, wonName.textContent.split(/[\s-]+/).map(function (w) {
        return Array.from(w).reduce(function (n, c) { return n + (/[\u1100-\uffef]/.test(c) ? 1 : 0.62); }, 0);
      }));
      wonName.style.fontSize = Math.max(28, Math.min(44, Math.floor(300 / wide))) + 'px';
      card.append(node('p', 'rf-prize-top', T.youWin), wonName);
      if (mine) card.append(whoOf(mine, 40));
      card.append(node('p', 'rf-prize-hint', T.youWinHint));
      box.after(card);
      if (now) {
        if (navigator.vibrate) navigator.vibrate([120, 60, 120, 60, 240]);
        burst(90);
      }
    }
    card.classList.toggle('is-big', !!now);
    if (s.phase === 'done' && card.nextElementSibling !== box) box.before(card); // 抽完了：自己的獎在最上面，名單在下面
  }

  function renderPhone(s) {
    if (s.phase === 'lobby' || !s.event) return prizeCard(s);
    var ev = s.event;
    var box = el['p-event'];
    var mine = playerById(me.id);
    // 右上角一直看得到自己幾分；開始摸彩後換成幾張券（老闆 12/23）
    var badge = document.getElementById('game-bar-badge');
    /*
     * 大螢幕公布完（ev.shown）手機才說結果；大螢幕斷線的話等 9 秒自己說
     */
    var secret = (ev.kind === 'raffle' && ev.stage === 'show') || (ev.kind === 'game' && ev.stage === 'result') || ev.kind === 'rank' || ev.stage === 'gifts';
    if (!secret) phoneWait = 0;
    else if (!phoneWait || phoneWaitKey !== ev.key) {
      phoneWaitKey = ev.key;
      phoneWait = Date.now() + 9000;
      setTimeout(render, 9050);
    }
    phoneMayTell = !secret || ev.shown || Date.now() >= phoneWait;
    if (mine && badge && phoneMayTell) badge.textContent = s.raffle ? t('ticketsTag', { n: mine.tickets }) : t('pointsTag', { n: mine.points });
    // 自己的狀態變了才重畫；別人交答案不會動到這支手機
    var playing = ev.kind === 'game' && minis.isPlaying(ev) && you && you.in;
    prizeCard(s);
    // 大螢幕的布幕還沒拉開：手機先寫歡迎來到
    var greet = ev.welcome && Date.now() < introFrom;
    if (greet) setTimeout(render, introFrom - Date.now() + 30);
    var key = [ev.key, s.phase, playing ? minis.phoneKey(ev) : '', phoneMayTell, greet, ev.closing, ev.full].join('|');
    if (box.getAttribute('data-key') === key) {
      if (playing) minis.phoneUpdate(box, ev);
      return;
    }
    box.setAttribute('data-key', key);
    box.replaceChildren();
    if (ev.kind === 'game') return phoneGame(box, ev, s, mine);
    if (greet) return box.append(node('p', 'ev-line', T.welcome), node('p', 'rf-plus is-name', T.navTitle), node('p', 'ev-line', T.phoneWatch));
    if (ev.stage === 'gifts') {
      box.append(node('p', 'ev-chip', T.giftsTitle));
      if (!phoneMayTell) return box.append(node('p', 'ev-big-line', T.phoneWatch));
      var gifts = node('ul', 'rf-gift-list');
      s.settings.prizes.forEach(function (p) {
        var li = node('li');
        li.append(node('b', '', p.name), node('span', '', t('prizeSeats', { n: p.count })));
        gifts.append(li);
      });
      return box.append(gifts);
    }
    if (ev.kind === 'intro') return box.append(node('p', 'ev-chip', T.introTitle), introSteps(ev, s));
    if (ev.kind === 'rank') return phoneRank(box, ev, s, mine);
    if (ev.kind === 'podium') return phonePodium(box, s, mine);
    phoneRaffle(box, ev, s, mine);
  }
  var phoneWait = 0, phoneWaitKey = '', phoneMayTell = true;

  // 「目前總分 28 分・第 4 名」，同分同名次
  function totalTag(s, mine) {
    var place = s.players.filter(function (p) { return p.points > mine.points; }).length + 1;
    return node('p', 'rf-total', t('pointsTotal', { n: mine.points, place: place }));
  }

  // 目前排名：第幾名、上升下降幾名、現在可以換幾張券
  function phoneRank(box, ev, s, mine) {
    box.append(node('p', 'ev-chip', s.index + 1 < s.total ? T.rankTitle : T.finalTitle));
    if (!phoneMayTell) return box.append(node('p', 'ev-big-line', T.phoneWatch));
    var now = function (p) { return p.points; };
    var past = function (p) { return p.points - (ev.gain[p.id] || 0); };
    var place = placeOf(s.players, now, mine);
    var moved = s.index ? placeOf(s.players, past, mine) - place : 0;
    box.append(node('p', 'rf-plus', t('rankYou', { n: place })));
    if (moved) box.append(node('p', 'rf-move ' + (moved > 0 ? 'is-up' : 'is-down'), (moved > 0 ? '▲ ' : '▼ ') + Math.abs(moved)));
    box.append(node('p', 'rf-total', t('podiumTotal', { n: mine.points })));
    if (s.settings.ending === 'raffle') box.append(node('p', 'ev-line', t('rankTickets', { n: 1 + Math.floor(mine.points / POINTS_PER_TICKET) })));
  }

  function phoneGame(box, ev, s, mine) {
    box.append(node('p', 'ev-chip', ev.stage === 'spin' ? t('gameNo', { n: s.index + 1, total: s.total }) : minis.title(ev.type)));
    if (ev.stage === 'spin') return box.append(node('p', 'ev-big-line', T.phoneWatch));
    if (!you || !you.in) return box.append(node('p', 'ev-line', T.phoneNotIn));
    if (ev.stage === 'teams') {
      var mates = node('div', 'rf-mates');
      ev.players.forEach(function (id) { if (id !== me.id && ev.teams[id] === you.team) mates.append(who(id, 28)); });
      box.append(minis.teamLine(you));
      if (mates.children.length) box.append(node('p', 'ev-line', T.teamMates), mates);
      return;
    }
    if (ev.stage === 'ready') {
      box.append(minis.steps(ev));
      minis.phoneReady(box, ev);
      return;
    }
    if (ev.stage === 'result') {
      if (!phoneMayTell) return box.append(node('p', 'ev-big-line', T.phoneWatch));
      // 這關第幾名（跟大螢幕同一種算法，同分同名次；分隊的看隊內），總名次等「目前排名」才說（老闆 12/23）
      var rivals = ev.players.filter(function (id) { return playerById(id) && (!ev.teams || ev.teams[id] === ev.teams[me.id]); });
      var score = function (id) { return ev.points[id] || 0; };
      if (ev.teams) {
        var everyone = ev.players.filter(playerById).map(function (id) { return { id: id, points: score(id) }; }).sort(function (a, b) { return b.points - a.points; });
        var ours = rankTeams(ev, everyone).filter(function (x) { return x.id === ev.teams[me.id]; })[0];
        if (ours) box.append(node('p', 'ev-big-line rf-myplace rf-ourteam team' + ours.id, t('ourTeamPlace', { team: T['team' + ours.id], n: ours.place })));
      }
      box.append(node('p', 'ev-big-line' + (ev.teams ? '' : ' rf-myplace'), t(ev.teams ? 'youTeamPlace' : 'youPlace', { n: placeOf(rivals, score, me.id) })), node('p', 'rf-plus', t('pointsPlus', { n: ev.points[me.id] || 0 })));
      if (ev.react && ev.react[me.id]) box.append(node('p', 'ev-line', t('relayYou', { s: (ev.react[me.id] / 1000).toFixed(2) })));
      if (ev.nums && ev.nums[me.id]) box.append(node('p', 'ev-line', t('drawYours', { n: ev.nums[me.id] }))); // 最後一個抽的人一抽完就公布，來不及看
      if (ev.color && ev.shots[me.id]) box.append(minis.comparePair(ev.color.hex, ev.shots[me.id].hex, ev.shots[me.id].palette));
      box.append(node('p', 'rf-total', t('podiumTotal', { n: mine.points }))); // 名次等「目前排名」或頒獎才說
      return;
    }
    minis.phone(box, ev);
  }

  /* ---------- 摸彩（手機） ---------- */

  function phoneRaffle(box, ev, s, mine) {
    if (ev.stage === 'count') {
      var stack = ticketNode('is-mine', '×' + mine.tickets);
      box.append(totalTag(s, mine), node('p', 'ev-big-line', t('youHave', { n: mine.tickets })), stack, node('p', 'ev-line', t('youHaveWhy', { points: mine.points, extra: mine.tickets - 1 })));
      return;
    }
    if (ev.stage === 'drop') return phoneDrop(box, mine);
    var won = s.raffle.winners.filter(function (w) { return w.id === me.id; })[0];
    if (ev.stage === 'show' && phoneMayTell) {
      var id = s.raffle.current;
      if (id === me.id) return; // 換成中獎卡（prizeCard）
var over = won || s.raffle.winners.length + 1 >= s.raffle.slots;
      box.append(node('p', 'rf-plus is-name', prizeName(s, s.raffle.tier)), tNode('p', 'ev-big-line', 'othersWin', { name: { id: id } }, 32));
      if (!over) box.append(node('p', 'ev-line', T.stillChance));
      return;
    }
    if (ev.stage === 'done') {
      if (!won) box.append(node('p', 'ev-big-line', T.donePhoneNone));
      box.append(node('p', 'ev-big-line', T.doneTitle), winnerTiers(s, 24));
      return;
    }
    if (ev.stage === 'prize') {
      return box.append(node('p', 'ev-line', T.prizeTitle), node('p', 'rf-plus', prizeName(s, s.raffle.tier)), node('p', 'ev-big-line', t('prizeCount', { n: s.raffle.counts[s.raffle.tier] })));
    }
    box.append(node('p', 'ev-big-line', ev.stage === 'draw' ? T.drawPhone : T.shaking));
  }

  // 丟券：往上滑（或按按鈕）一次一張，丟完換下一張
  function phoneDrop(box, mine) {
    var left = mine.tickets - mine.dropped;
    var title = node('p', 'ev-big-line rf-lines');
    var pad = node('div', 'rf-pad');
    // 引導：上面是摸彩箱的洞、中間箭頭一直往上跑（不放手指，老闆 12/23）
    var arrows = node('div', 'rf-arrows');
    for (var i = 0; i < 3; i += 1) arrows.append(node('i'));
    pad.append(node('div', 'rf-slot'), arrows);
    var hint = node('p', 'ev-line');
    var btn = node('button', 'btn btn-secondary btn-block', T.dropButton);
    btn.type = 'button';
    box.append(title, left ? countdownNode() : '', pad, hint, btn);
    var paint = function () {
      title.textContent = left ? T.dropPhone : T.dropAll;
      hint.textContent = left ? t('dropLeft', { n: left }) : '';
      btn.hidden = !left;
      if (!left) return pad.remove();
      var tk = ticketNode('is-mine', me.nickname);
      pad.append(tk);
      bindThrow(tk);
    };
    var toss = function (tk) {
      if (tk.classList.contains('is-gone')) return;
      tk.classList.add('is-gone');
      left -= 1;
      send({ t: 'drop', n: 1 });
      if (navigator.vibrate) navigator.vibrate(30);
      setTimeout(function () { tk.remove(); }, 400);
      setTimeout(paint, 180);
    };
    btn.addEventListener('click', function () {
      var tk = pad.querySelector('.rf-ticket:not(.is-gone)');
      if (tk) toss(tk);
    });
    function bindThrow(tk) {
      var y0 = null;
      var dy = 0;
      tk.addEventListener('pointerdown', function (e) {
        y0 = e.clientY;
        tk.setPointerCapture(e.pointerId);
        tk.style.transition = 'none';
      });
      tk.addEventListener('pointermove', function (e) {
        if (y0 == null) return;
        dy = Math.min(30, e.clientY - y0);
        tk.style.translate = '0 ' + dy + 'px';
      });
      var end = function () {
        if (y0 == null) return;
        y0 = null;
        tk.style.transition = '';
        if (dy < -50) return toss(tk);
        tk.style.translate = '';
        dy = 0;
      };
      tk.addEventListener('pointerup', end);
      tk.addEventListener('pointercancel', end);
    }
    paint();
  }

  function phonePodium(box, s, mine) {
    var rank = ranked(s).map(function (p) { return p.id; }).indexOf(me.id);
    // 等大螢幕揭曉到他才說，沒得獎的等全部揭曉完
    if (!revealed(s, rank)) return box.append(node('p', 'ev-big-line', T.podiumPhoneWait));
    var prize = prizeName(s, s.podium.slots[rank]);
    box.append(node('p', 'ev-big-line', t('podiumYou', { n: rank + 1 })));
    if (prize) box.append(node('p', 'rf-plus', prize), node('p', 'ev-line', T.youWinHint));
    box.append(node('p', 'ev-line', t('podiumTotal', { n: mine.points })));
    if (rank < 3 || prize) burst(50);
  }

  // 每 200ms：倒數圈；拍顏色時間到還沒按送出的，把手上那張交出去
  function tick() {
    document.querySelectorAll('[data-countdown]').forEach(paintRing);
    if (me) minis.tick();
  }

  function requestWakeLock() {
    if (!navigator.wakeLock || wakeLock) return;
    navigator.wakeLock.request('screen').then(function (lock) { wakeLock = lock; }).catch(function () {});
  }

  /* ---------- 大螢幕的樣子：固定淺色、暖色底＋彩色紙片、配樂（照賓果大亂鬥） ---------- */

  var hostLookOn = false;
  var savedTheme = null;
  function enterHostLook() {
    el['screen-music'].hidden = false;
    if (hostLookOn) return;
    hostLookOn = true;
    savedTheme = document.documentElement.getAttribute('data-theme');
    document.documentElement.setAttribute('data-theme', 'light'); // 大螢幕固定淺色（暖色底＋白卡片）
    startConfetti();
  }

  function leaveHostLook() {
    el['screen-music'].hidden = true;
    el['music-hint'].hidden = true;
    if (!hostLookOn) return;
    hostLookOn = false;
    if (savedTheme) document.documentElement.setAttribute('data-theme', savedTheme);
    else document.documentElement.removeAttribute('data-theme');
    document.querySelectorAll('body > .confetti').forEach(function (n) { n.remove(); });
    if (music.playing) stopMusic();
  }

  // 慢慢飄的彩色紙片（色塊：圓點、方塊、菱形），不要太搶眼
  function startConfetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var layer = document.createElement('div');
    layer.className = 'confetti';
    layer.setAttribute('aria-hidden', 'true');
    var colors = ['#e2483d', '#f5b82e', '#ee7b6a', '#ffd966', '#a8e6c1', '#a9cdf5'];
    var shapes = ['dot', 'sq', 'dia'];
    for (var i = 0; i < 36; i += 1) {
      var f = document.createElement('i');
      var sz = 7 + Math.random() * 10;
      f.className = shapes[i % 3];
      f.style.left = (Math.random() * 100) + '%';
      f.style.width = f.style.height = sz + 'px';
      f.style.background = colors[i % colors.length];
      f.style.animationDuration = (12 + Math.random() * 14) + 's, ' + (3 + Math.random() * 3) + 's';
      f.style.animationDelay = (-Math.random() * 26) + 's, ' + (-Math.random() * 3) + 's';
      f.style.opacity = String(0.35 + Math.random() * 0.35);
      layer.append(f);
    }
    document.body.prepend(layer);
  }

  /*
   * 配樂：跟賓果大亂鬥同一首（C 大調五聲音階的輕快循環），Web Audio 當場合成。
   * 瀏覽器擋自動播放的話點一下畫面就開始。
   */
  var audio = { ctx: null };
  function audioCtx() {
    try {
      if (!audio.ctx) {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audio.ctx = new Ctx();
      }
      return audio.ctx;
    } catch (e) {
      return null;
    }
  }

  function unlockAudio() {
    var ctx = audioCtx();
    if (ctx && ctx.state === 'suspended') ctx.resume().then(syncMusic).catch(function () {});
  }

  var music = { want: true, playing: false, master: null, timer: 0, next: 0, step: 0, bar: 0 };
  var MUSIC_BPM = 112;
  var NOTE = { C3: 130.81, D3: 146.83, E3: 164.81, G3: 196, A3: 220, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880 };
  var BASS = ['C3', null, 'C3', null, 'G3', null, 'A3', null, 'C3', null, 'C3', null, 'E3', null, 'G3', 'D3'];
  var MELODY = [
    ['E5', null, 'G5', null, 'A5', null, 'G5', null, 'E5', null, null, 'D5', 'C5', null, null, null],
    ['D5', null, 'E5', null, 'G5', null, 'E5', null, 'A5', null, 'G5', null, 'E5', 'D5', 'C5', null],
  ];
  function syncMusic() {
    if (!me || !me.host) return;
    var ctx = audio.ctx;
    var running = ctx && ctx.state === 'running';
    if (music.want && !music.playing && running) startMusic();
    if (!music.want && music.playing) stopMusic();
    var label = music.want ? T.musicOn : T.musicOff;
    if (el['screen-music'].textContent !== label) el['screen-music'].textContent = label;
    el['music-hint'].hidden = !(music.want && !music.playing);
  }

  function startMusic() {
    var ctx = audio.ctx;
    music.master = ctx.createGain();
    music.master.gain.setValueAtTime(0.0001, ctx.currentTime);
    music.master.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + 0.8);
    music.master.connect(ctx.destination);
    music.playing = true;
    music.next = ctx.currentTime + 0.1;
    music.step = 0;
    music.bar = 0;
    music.timer = setInterval(scheduleMusic, 25);
  }

  function stopMusic() {
    clearInterval(music.timer);
    music.playing = false;
    var g = music.master;
    if (g && audio.ctx) {
      g.gain.cancelScheduledValues(audio.ctx.currentTime);
      g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), audio.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.ctx.currentTime + 0.4);
      setTimeout(function () { try { g.disconnect(); } catch (e) { /* 已經斷了 */ } }, 600);
    }
    music.master = null;
  }

  function scheduleMusic() {
    var ctx = audio.ctx;
    if (!ctx || !music.master) return;
    while (music.next < ctx.currentTime + 0.12) {
      musicStep(music.next);
      music.next += 60 / MUSIC_BPM / 4;
      music.step += 1;
      if (music.step === 16) {
        music.step = 0;
        music.bar += 1;
      }
    }
  }

  function musicStep(t) {
    var s = music.step;
    var bar = music.bar;
    if (s === 0 || s === 8 || (bar % 2 === 1 && s === 10)) kick(t, 0.8);
    if (s === 4 || s === 12) noise(t, 0.28, 0.1, 1500); // 拍手
    if (s % 2 === 0) noise(t, s % 4 === 2 ? 0.12 : 0.06, 0.03, 7000);
    if (BASS[s]) tone('triangle', NOTE[BASS[s]], t, 0.35, 0.22);
    var note = MELODY[bar % 2][s];
    if (note) tone('square', NOTE[note], t, 0.07, 0.16, 2600);
  }

  function env(gain, t, peak, decay) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  }

  function tone(type, freq, t, peak, decay, filterFreq) {
    var ctx = audio.ctx;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    env(gain, t, peak, decay);
    if (filterFreq) {
      var filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      osc.connect(filter);
      filter.connect(gain);
    } else osc.connect(gain);
    gain.connect(sfxOut || music.master);
    osc.start(t);
    osc.stop(t + decay + 0.05);
  }

  function kick(t, peak) {
    var ctx = audio.ctx;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.14);
    env(gain, t, peak, 0.22);
    osc.connect(gain);
    gain.connect(sfxOut || music.master);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  var sfxOut = null; // 音效另外一條音量（比配樂大聲），沒設就跟配樂同一條
  function sfx(fn) {
    if (!audio.ctx || !music.master) return;
    var g = audio.ctx.createGain();
    g.gain.value = 1;
    g.connect(audio.ctx.destination);
    sfxOut = g;
    try { fn(audio.ctx.currentTime); } finally { sfxOut = null; }
    setTimeout(function () { try { g.disconnect(); } catch (e) { /* 已經斷了 */ } }, 3000);
  }

  var noiseBuffer = null;
  function noise(t, peak, decay, hp) {
    var ctx = audio.ctx;
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
      var data = noiseBuffer.getChannelData(0);
      for (var i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = hp;
    var gain = ctx.createGain();
    env(gain, t, peak, decay);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(sfxOut || music.master);
    src.start(t);
    src.stop(t + decay + 0.05);
  }

  // 抽獎前的鼓：越打越密，配箱子搖 1.8 秒
  function drumroll() {
    sfx(function (t) {
      for (var at = 0, gap = 0.16; at < 1.7; at += gap, gap = Math.max(0.05, gap * 0.9)) noise(t + at, 0.15 + at * 0.23, 0.05, 900);
    });
  }
  function fanfare() {
    sfx(function (t) {
      [523, 659, 784, 1047].forEach(function (f, i) { tone('square', f, t + i * 0.12, 0.3, i === 3 ? 0.7 : 0.2, 3200); });
      noise(t + 0.36, 0.4, 0.28, 5000);
    });
  }

  /* ---------- 按鈕 ---------- */

  function goNext() {
    if (!lastState || el['next'].disabled || (curtainEl && !curtainEl.classList.contains('is-open'))) return; // 布幕拉上時按空白鍵不算
    if (lastState.phase === 'lobby') return el['start-game'].click();
    send({ t: 'next', key: lastState.event.key });
  }

  function bindRoom() {
    el['start-game'].addEventListener('click', function () {
      track('raffle_game_started', { player_count: lastState.players.length, ending: lastState.settings.ending, games: lastState.settings.count, prizes: prizeTotal(lastState.settings.prizes) });
      send({ t: 'startGame' });
      requestWakeLock();
    });
    el['next'].addEventListener('click', goNext);
    el['pause'].addEventListener('click', function () {
      this.blur(); // 不然接著按空白鍵會變成再按一次這顆
      send({ t: 'pause', on: !lastState.paused });
    });
    el['side-toggle'].addEventListener('click', function () {
      sideOpen = !sideOpen;
      peopleWas = null;
      this.blur(); // 不然接著按空白鍵會變成再按一次這顆
      render();
    });
    el['redraw'].addEventListener('click', function () {
      var p = lastState && lastState.raffle && playerById(lastState.raffle.current);
      if (!p) return;
      // 問的時候先停住，不然會自動抽下一位；取消就繼續
      var was = lastState.paused;
      send({ t: 'pause', on: true });
      // 有的內建瀏覽器不會發 close，所以按鈕和 Esc 也各接一次
      var dialog = el['confirm-dialog'], ends = ['click', 'cancel', 'close'];
      var resume = function (e) {
        if (e.type === 'click' && (!e.target.closest('button') || e.target.id === 'confirm-ok')) return;
        ends.forEach(function (x) { dialog.removeEventListener(x, resume); });
        if (!was) send({ t: 'pause', on: false });
      };
      ends.forEach(function (x) { dialog.addEventListener(x, resume); });
      askConfirm(t('redrawTitle', { name: p.nickname }), T.redrawDesc, T.redrawOk, function () { send({ t: 'redraw', paused: was }); });
    });
    // 大螢幕：空白鍵、Enter 也可以按下一步（在輸入框裡打字時不算）
    document.addEventListener('keydown', function (e) {
      if (!me || !me.host || currentView !== 'room' || !lastState || lastState.phase === 'lobby') return;
      if (e.key !== ' ' && e.key !== 'Enter') return;
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      if (!e.repeat) goNext();
    });
    // 獎項：打完字（change）才送，不然每打一個字就重畫
    el['prize-rows'].addEventListener('input', function () { prizeTyping = true; });
    el['prize-rows'].addEventListener('change', function () { prizeTyping = false; send({ t: 'setSettings', prizes: readPrizeRows(el['prize-rows']) }); });
    el['prize-add'].addEventListener('click', function () {
      var rows = readPrizeRows(el['prize-rows']);
      rows.push({ name: T.prizeNamePh, count: 1 });
      prizeKey = '';
      prizeTyping = false;
      drawPrizeRows(el['prize-rows'], rows, removePrize, lastState.settings.ending === 'podium'); // 馬上多一列，不等伺服器
      el['prize-add'].disabled = rows.length >= 8;
      send({ t: 'setSettings', prizes: rows });
    });
    bindCount(el['count-stepper'], function () { return lastState.settings.count; }, function (n) { send({ t: 'setSettings', count: n, pick: null }); });
    el['ending-seg'].addEventListener('change', function (e) { send({ t: 'setSettings', ending: e.target.value }); });
    el['sl-settings'].addEventListener('click', function () {
      prizeKey = '';
      if (lastState) renderPrizeEditor(lastState);
      el['settings-dialog'].showModal();
    });
    function closeSettings() {
      if (prizeTyping) send({ t: 'setSettings', prizes: readPrizeRows(el['prize-rows']) });
      prizeTyping = false;
      el['settings-dialog'].close();
    }
    el['settings-done'].addEventListener('click', closeSettings);
    WoohopParty.closeOnBackdrop(el['settings-dialog'], closeSettings);
    el['screen-music'].addEventListener('click', function () {
      music.want = !music.want;
      if (music.want) unlockAudio();
      syncMusic();
    });
    // 瀏覽器擋自動播放：大螢幕上任何地方點一下、按一個鍵就開始放
    ['pointerdown', 'keydown'].forEach(function (type) {
      document.addEventListener(type, function () { if (me && me.host) { unlockAudio(); syncMusic(); } }, true);
    });
  }

  /* ---------- 離開 ---------- */

  function confirmExit() {
    var isHost = me && me.host;
    askConfirm(
      isHost ? T.closeConfirmTitle : T.leaveConfirmTitle,
      isHost ? T.closeConfirmDesc : T.leaveConfirmDesc,
      isHost ? T.closeRoomButton : T.leaveRoomButton,
      function () {
        if (isHost) track('raffle_room_closed');
        send({ t: isHost ? 'close' : 'leave' });
        goHome();
      },
    );
  }

  function bindExit() {
    el['confirm-cancel'].addEventListener('click', function () { el['confirm-dialog'].close(); });
    WoohopParty.closeOnBackdrop(el['confirm-dialog'], function () { el['confirm-cancel'].click(); }); // 點外面＝取消
    el['closed-ok'].addEventListener('click', goHome);
    el['kicked-ok'].addEventListener('click', goHome);
  }

  // 遊戲內頂欄的返回鍵（game.js 呼叫 window.gameBack）：首頁回遊戲清單、房間裡先確認
  window.gameBack = function () {
    if (currentView === 'home') location.href = '/' + LANG + '/games/';
    else if (currentView === 'room') confirmExit();
    else if (currentView === 'error') goHome();
    else history.back();
  };
  function askConfirm(title, desc, confirmLabel, onConfirm) {
    if (el['confirm-dialog'].open) el['confirm-dialog'].close();
    el['confirm-title'].textContent = title;
    el['confirm-desc'].textContent = desc;
    var ok = el['confirm-ok'];
    var fresh = ok.cloneNode(true);
    fresh.textContent = confirmLabel;
    ok.parentNode.replaceChild(fresh, ok);
    el['confirm-ok'] = fresh;
    fresh.addEventListener('click', function () {
      el['confirm-dialog'].close();
      onConfirm();
    });
    el['confirm-dialog'].showModal();
  }

  function goHome() {
    giveUp = true;
    location.replace(BASE + '/' + LANG + '/');
  }

  /* ---------- 瀏覽器返回鍵：大廳直接退，開始後先確認 ---------- */

  function initHistory() {
    var home = new URL(location.href);
    home.searchParams.delete('room');
    home.searchParams.delete('screen');
    history.replaceState({ view: 'home' }, '', home.toString());
    window.addEventListener('popstate', onPopState);
  }

  function pushRoomEntry(code) {
    var url = new URL(location.href);
    url.searchParams.set('room', code);
    if (screenMode) url.searchParams.set('screen', '1');
    else url.searchParams.delete('screen');
    history.pushState({ view: 'room', code: code }, '', url.toString());
  }

  function onPopState() {
    if (!roomCode) return;
    if (giveUp) {
      ['confirm-dialog', 'closed-dialog', 'kicked-dialog'].forEach(function (id) {
        if (el[id].open) el[id].close();
      });
      leaveRoom(false);
      return;
    }
    if (lastState && lastState.phase !== 'lobby') {
      pushRoomEntry(roomCode);
      confirmExit();
      return;
    }
    leaveRoom(true);
  }

  function leaveRoom(notify) {
    if (notify) {
      var isHost = me && me.host;
      if (isHost) track('raffle_room_closed');
      send({ t: isHost ? 'close' : 'leave' });
    }
    giveUp = true;
    clearTimeout(reconnectTimer);
    clearTimeout(revealTimer);
    if (socket) {
      socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
      try {
        socket.close();
      } catch (e) {
        /* 已經關了 */
      }
      socket = null;
    }
    hideBanner();
    minis.reset();
    clearJoker();
    ['event', 'p-event'].forEach(function (id) { el[id].removeAttribute('data-key'); });
    roomCode = null;
    me = null;
    lastState = null;
    you = null;
    prevKey = '';
    prizeKey = '';
    joinReported = false;
    document.body.classList.remove('rf-hostmode', 'ps-screen');
    leaveHostLook();
    slSeen = {};
    showView('home');
  }

  // 放在最後：上面的 var 都賦值完才開始
  init();
})();
