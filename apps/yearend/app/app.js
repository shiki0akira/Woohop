/*
 * 尾牙賓果的客戶端（老闆 2026-12-08 定案）。純瀏覽器 script，沒有 bundler，架構照數字默契排排站（apps/lineup/app/app.js）：
 * 文案由 build.js 內嵌成 window.T，語言/路徑由 window.YEAREND 帶進來；房號放在 ?room=XXXX（QR code 掃進來就是這個網址）。
 *
 * 兩種身分，同一個頁面：
 *   主持人＝開房的那台（電腦／平板接投影），大螢幕兼主持台：左邊名單、中間開球／小遊戲／特殊球、右邊獎品，按「下一步」（或空白鍵）推進
 *   玩家＝手機：一張 5×5 賓果卡（1～75、沒有免費格、欄位照 1–15／16–30…），開到自己的號碼那格發光＋震動，點一下蓋章；連線按「賓果！」
 * 小遊戲在手機上玩（計時用手機自己的時鐘，伺服器只收成績），時間一律用伺服器給的「還剩幾毫秒」換算成這支手機的截止時間。
 */
(function () {
  'use strict';

  var T = window.T;
  var LANG = window.YEAREND.lang;
  var BASE = window.YEAREND.base;
  var API_ORIGIN = location.origin === window.YEAREND.siteOrigin ? window.YEAREND.workerOrigin : location.origin;

  var CLIENT_KEY = 'woohop-yearend-client';
  var ROOM_KEY_PREFIX = 'woohop-yearend-room-';
  var PROFILE_KEY = 'web100-profile'; // 暱稱與頭像跟系列其他遊戲共用同一份
  var CODE_RE = /^[A-Z0-9]{4}$/;
  var RECONNECT_MIN_MS = 500;
  var RECONNECT_MAX_MS = 8000;
  var MAX_PLAYERS = 40;
  var AUTO_BINGO_MS = 10000;
  var AUTO_DRAW_MS = 5000; // 自動開球的間隔，跟 src/room.js 的 AUTO_MS 一致（倒數圈的比例用）
  var autoBingoAt = 0;
  var SPECIAL_TYPES = ['lucky', 'shuffle', 'swap', 'boss', 'rescue', 'nearbomb'];
  // 特殊球用顏色分（老闆 12/09：一般號碼球都是白的，特殊球不用 emoji），球上寫短名稱
  var BALL_COLOR = { lucky: '#ffc628', shuffle: '#e2483d', bomb: '#e2483d', swap: '#5b8def', boss: '#8b6cf0', rescue: '#2fb36b', nearbomb: '#22222c', mini: '#ee7b6a' };
  var MINI_ICON = { tap: '👆', react: '⚡', seconds: '⏱️', minority: '🙋', draw: '🎲', chicken: '💣', math: '🧮', tug: '🪢' };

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
  var renderedQrUrl = null;
  var joinReported = false;
  var wakeLock = null;
  var deadline = 0; // 這個事件階段的截止時間（這支手機的時鐘）
  var deadlineTotal = 0; // 這個階段一開始還剩多久（倒數圈的整圈）
  var prizeTyping = false;
  var prizeKey = ''; // 獎項編輯器畫過的樣子（有人在打字就不重畫）
  var lastBallSeq = 0;
  var mini = freshMini(); // 這支手機在這場小遊戲的狀態
  var spinTimer = null;
  var PRIZES_KEY = 'woohop-yearend-prizes'; // 開房前設的獎品，下次開房沿用
  var createPrizes = null;
  var createMode = 'special';
  var createLines = 2;
  var slSeen = {}; // 大廳看過的人（新加入的才跳出來）

  var el = {};

  function freshMini() {
    return { key: '', taps: 0, sent: false, startedAt: 0, goAt: 0, holding: false, fuseAt: 0, released: false, tugBuf: 0, result: null };
  }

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
    if (CODE_RE.test(code)) enterRoom(code);
    else showView('home');
  }

  function cacheElements() {
    [
      'view-home', 'view-join', 'view-room', 'view-error',
      'max-stepper', 'max-players-out', 'over-max', 'over-max-link', 'create-room', 'create-error', 'join-code', 'join-room', 'join-error',
      'join-title', 'avatar-picker', 'nickname', 'enter-room', 'nickname-error',
      'player-list', 'card-lines', 'bar-back', 'qr-box', 'host-room-code', 'copy-link', 'start-game', 'start-need',
      'ball-view', 'machine', 'big-ball', 'big-ball-n', 'ball-no', 'upcoming', 'board', 'event', 'claims', 'result',
      'host-bar', 'next', 'next-text',
      'prize-rows', 'prize-add', 'mode-seg', 'lines-seg', 'settings-time',
      'create-prize-rows', 'create-prize-add', 'create-mode', 'create-lines', 'create-time', 'sl-settings', 'sl-title', 'sl-grid',
      'settings-dialog', 'settings-done', 'screen-music', 'music-hint',
      'last-ball', 'last-ball-no', 'p-event', 'card', 'card-name', 'grid', 'card-status', 'bingo', 'won',
      'error-title', 'error-desc', 'conn-banner',
      'confirm-dialog', 'confirm-title', 'confirm-desc', 'confirm-cancel', 'confirm-ok',
      'closed-dialog', 'closed-ok', 'kicked-dialog', 'kicked-ok',
    ].forEach(function (id) {
      el[id] = document.getElementById(id);
    });
  }

  /* ---------- 共用小工具 ---------- */

  function t(key, vars) {
    var text = T[key] || '';
    if (!vars) return text;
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

  // 大螢幕的網址是 ?room=XXXX&screen=1（照拍賣會，老闆 12/09）：身分另外一個，
  // 同一台電腦開玩家連結（沒有 screen=1）就是一般玩家，不會被認成主持人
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

  /* ---------- 頭像（照搶答：設計系統的食物頭像，第一格是名字第一個字） ---------- */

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

  /* ---------- 畫面切換 ---------- */

  /* ---------- 畫面切換 ---------- */

  function showView(name) {
    ['home', 'join', 'room', 'error'].forEach(function (view) {
      el['view-' + view].hidden = view !== name;
    });
    var inRoom = name === 'room';
    document.body.setAttribute('data-game-mode', inRoom ? 'play' : 'browse');
    document.body.classList.toggle('ye-hostmode', inRoom && !!(me && me.host));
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
        track('yearend_bingo_max_reached', { max_players: MAX_PLAYERS });
      }
    });
    el['over-max-link'].addEventListener('click', function () {
      track('yearend_bingo_over_max_click', { max_players: MAX_PLAYERS });
    });
    syncStepper();

    // 玩法、連線條數、獎品（開房前）：上次設過的沿用
    var saved = null;
    try { saved = JSON.parse(readStore(PRIZES_KEY) || 'null'); } catch (e) { saved = null; }
    createPrizes = saved && Array.isArray(saved.prizes) && saved.prizes.length ? saved.prizes : T.defaultPrizes.map(function (p) { return { name: p[0], count: p[1] }; });
    createMode = saved && saved.mode === 'normal' ? 'normal' : 'special';
    createLines = saved && [1, 2, 3].indexOf(saved.lines) >= 0 ? saved.lines : 2;
    el['create-mode'].querySelectorAll('input').forEach(function (input) { input.checked = input.value === createMode; });
    el['create-lines'].querySelectorAll('input').forEach(function (input) { input.checked = Number(input.value) === createLines; });
    var saveCreate = function () {
      writeStore(PRIZES_KEY, JSON.stringify({ prizes: createPrizes, mode: createMode, lines: createLines }));
      el['create-time'].textContent = timeHint(createMode, createLines, prizeTotal(createPrizes)) + T.timeEditLater;
    };
    var drawCreate = function () {
      drawPrizeRows(el['create-prize-rows'], createPrizes, function (i) {
        createPrizes.splice(i, 1);
        saveCreate();
        drawCreate();
      });
      el['create-prize-add'].disabled = createPrizes.length >= 8;
    };
    drawCreate();
    saveCreate();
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
    el['create-mode'].addEventListener('change', function (e) {
      createMode = e.target.value === 'normal' ? 'normal' : 'special';
      saveCreate();
    });
    el['create-lines'].addEventListener('change', function (e) {
      createLines = Number(e.target.value) || 2;
      saveCreate();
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

  function syncStepper() {
    var buttons = el['max-stepper'].querySelectorAll('button[data-step]');
    buttons[0].disabled = maxPlayers <= 2;
    buttons[1].disabled = maxPlayers >= MAX_PLAYERS;
    el['over-max'].hidden = maxPlayers < MAX_PLAYERS;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }

  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      area.setSelectionRange(0, text.length);
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (e) {
        ok = false;
      }
      area.remove();
      if (ok) resolve();
      else reject(new Error('copy_failed'));
    });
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
      body: JSON.stringify({ hostId: clientId() + '-screen', lang: LANG, maxPlayers: maxPlayers, prizes: createPrizes, mode: createMode, lines: createLines }),
    })
      .then(function (res) {
        if (!res.ok) throw new Error('create_failed');
        return res.json();
      })
      .then(function (data) {
        track('yearend_bingo_room_created', { room_id: data.code, max_players: maxPlayers });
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
          track('yearend_bingo_player_joined', { host: !!me.host });
        }
        hideBanner();
        return;
      case 'state':
        you = msg.you;
        onState(msg.state);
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

  var prevEventKey = '';
  var prevPhase = '';

  function onState(state) {
    var prev = lastState;
    lastState = state;
    var ev = state.event;
    var key = ev ? ev.seq + '|' + ev.stage : '';
    if (key !== prevEventKey) {
      prevEventKey = key;
      deadline = ev && ev.left != null ? Date.now() + ev.left : 0;
      deadlineTotal = ev && ev.left != null ? ev.left : 0;
      onStageChange(prev, state);
    }
    if (state.phase !== prevPhase) {
      if (prevPhase && state.phase === 'done' && me && me.host) track('yearend_bingo_finished', { balls: state.game ? state.game.balls : 0, player_count: state.players.length });
      prevPhase = state.phase;
    }
    var g = state.game;
    if (g && g.last && g.last.seq !== lastBallSeq) {
      var fresh = lastBallSeq !== 0;
      lastBallSeq = g.last.seq;
      if (fresh) onNewBall(g.last);
    }
    render();
  }

  // 新的一顆球：大螢幕的球彈一下；手機如果卡上有這個號碼就震一下
  function onNewBall(last) {
    var ball = me && me.host ? el['big-ball'] : el['last-ball'];
    ball.classList.remove('is-pop');
    void ball.offsetWidth;
    ball.classList.add('is-pop');
    if (!me || me.host || !you || !you.card) return;
    if (last.kind === 'num' && you.card.nums.indexOf(last.n) >= 0 && navigator.vibrate) navigator.vibrate([80, 60, 80]);
  }

  // 事件換階段：小遊戲的手機狀態歸零、該震的震
  function onStageChange(prev, state) {
    var ev = state.event;
    if (me && me.host) ballSound(prev, ev);
    if (!ev) return;
    // 新的一場（或退回重來）：手機狀態歸零，不然上一場「已送出」會讓按鈕按了沒反應
    var mk = ev.seq + '|' + ev.type;
    if (ev.kind === 'mini' && (mini.key !== mk || ev.stage === 'spin' || ev.stage === 'ready' && prev && prev.event && prev.event.stage !== 'ready')) {
      mini = freshMini();
      mini.key = mk;
    }
    if (me && me.host) chickenSound(prev, ev);
    // 炸彈爆了還按著：被炸到，最輸（老闆 12/10）——送一個超過引信的時間，伺服器判成被炸出局
    if (me && !me.host && ev.kind === 'mini' && ev.type === 'chicken' && ev.stage !== 'fuse' && mini.holding && prev && prev.event && prev.event.stage === 'fuse') {
      mini.holding = false;
      mini.result = 60000;
      sendMini(60000);
    }
    if (me && !me.host) {
      if (ev.kind === 'mini' && (ev.stage === 'play' || ev.stage === 'go' || ev.stage === 'hold') && navigator.vibrate) navigator.vibrate(60);
      if (ev.stage === 'pick' && you && you.pick === 'todo' && navigator.vibrate) navigator.vibrate([60, 40, 60]);
    }
    if (ev.kind === 'mini') {
      if (ev.stage === 'go') mini.goAt = performance.now();
      if (ev.stage === 'play') mini.startedAt = performance.now();
      if (ev.stage === 'fuse') {
        mini.fuseAt = performance.now();
        // 引信開始時沒按住：出局
        if (me && !me.host && you && you.mini && !mini.holding && !mini.sent) sendMini(-1);
      }
      // 時間到了還沒交（狂點、拔河剩下的）：補交
      if (ev.stage === 'collect') flushMini();
    }
  }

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
    if (me.host) {
      enterHostLook();
      syncMusic();
      renderHost(s);
    } else renderPlayer(s);
  }

  function playerById(id) {
    var p = lastState.players.filter(function (x) { return x.id === id; })[0];
    return p || { id: id, nickname: '?', avatar: '' };
  }

  function who(id, size) {
    var p = playerById(id);
    var span = node('span', 'ye-who');
    span.append(avatarSvg(p.avatar, size || 28, p.nickname), node('b', '', p.nickname));
    return span;
  }

  // 把文案裡的 {name} 之類換成「頭像＋暱稱」（老闆 12/09：提到暱稱都要搭頭像）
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

  function nameOf(id) {
    return playerById(id).nickname;
  }

  /* ===== 大螢幕 ===== */

  function renderHost(s) {
    if (s.phase === 'lobby') return renderLobby(s);
    renderPeople(s);
    if (s.phase === 'play') renderPlay(s);
    if (s.phase === 'done') {
      // 結算時把開球區留下來的事件、賓果提示收掉
      el['event'].hidden = true;
      el['claims'].hidden = true;
      stopSpin();
      renderResult(s);
    }
    renderNextButton(s);
  }

  // 左邊玩家欄（照拍賣會）：喊賓果的、聽牌的排前面，已經賓果的照名次排最後；人多分兩欄
  function renderPeople(s) {
    var list = s.players.slice();
    var rank = function (p) { return p.claimed ? 0 : p.place ? 3 : p.near ? 1 : 2; };
    list.sort(function (a, b) { return rank(a) - rank(b) || (a.place || 0) - (b.place || 0) || b.marked - a.marked; });
    var ul = el['player-list'];
    ul.replaceChildren();
    ul.classList.toggle('is-many', list.length > 12);
    ul.classList.toggle('is-crowd', list.length > 24);
    ul.style.setProperty('--rows', list.length > 12 ? Math.ceil(list.length / 2) : list.length);
    list.forEach(function (p) {
      var li = node('li', 'sp-item');
      if (!p.online) li.classList.add('is-offline');
      if (p.near) li.classList.add('is-near');
      if (p.claimed) li.classList.add('is-claimed');
      if (p.place) li.classList.add('is-won');
      li.append(avatarSvg(p.avatar, 28, p.nickname), node('span', 'sp-name', p.nickname));
      var tag = p.place ? t('bingoPlace', { n: p.place }) : p.claimed ? T.claimsTitle : p.near ? T.nearTag : t('markedTag', { n: p.marked });
      li.append(node('span', 'sp-tag' + (p.place ? ' is-place' : p.claimed ? ' is-claim' : p.near ? ' is-near' : ''), tag));
      ul.append(li);
    });
  }

  // 大廳（照交換禮物拍賣會的主畫面）：左卡房號＋QR＋獎品設定，右邊大頭像
  function renderLobby(s) {
    WoohopParty.roomCard(el['host-room-code'], el['qr-box'], s.code, shareLink());
    var total = prizeTotal(s.settings.prizes);
    WoohopParty.settingsTag(el['sl-settings'], t('settingsTag', { n: total, lines: s.settings.lines, mode: s.settings.mode === 'normal' ? T.modeTagNormal : T.modeTagSpecial }), true);
    el['sl-title'].textContent = t('screenJoined', { n: s.players.length });
    var enough = s.players.length >= s.minPlayers;
    el['start-game'].disabled = !enough;
    el['start-need'].hidden = enough;
    el['start-need'].textContent = t('startNeed', { n: s.minPlayers, lack: s.minPlayers - s.players.length });
    // 開始遊戲也是右下角那顆（跟拍賣會一樣）
    el['next-text'].textContent = T.startGameButton;
    el['next'].disabled = !enough;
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
  function drawPrizeRows(ol, list, onRemove) {
    ol.replaceChildren();
    list.forEach(function (p, i) {
      var li = node('li', 'ye-prize-row');
      var name = node('input', 'input');
      name.value = p.name;
      name.maxLength = 16;
      name.placeholder = T.prizeNamePh;
      name.setAttribute('aria-label', T.prizeNamePh);
      var count = node('input', 'input ye-count');
      count.type = 'number';
      count.min = 1;
      count.max = 50;
      count.value = p.count;
      var del = node('button', 'btn btn-sm btn-ghost', '✕');
      del.type = 'button';
      del.setAttribute('aria-label', T.prizeRemove);
      del.disabled = list.length <= 1;
      del.addEventListener('click', function () { onRemove(i); });
      li.append(name, count, del);
      ol.append(li);
    });
  }

  function readPrizeRows(ol) {
    var rows = [];
    ol.querySelectorAll('.ye-prize-row').forEach(function (li) {
      var inputs = li.querySelectorAll('input');
      var name = inputs[0].value.trim();
      if (name) rows.push({ name: name, count: Math.min(50, Math.max(1, Number(inputs[1].value) || 1)) });
    });
    return rows;
  }

  // 設定彈窗裡的獎項：有人在打字就不重畫
  function renderPrizeEditor(s) {
    var key = JSON.stringify(s.settings);
    el['mode-seg'].querySelectorAll('input').forEach(function (input) { input.checked = input.value === s.settings.mode; });
    el['lines-seg'].querySelectorAll('input').forEach(function (input) { input.checked = Number(input.value) === s.settings.lines; });
    el['settings-time'].textContent = timeHint(s.settings.mode, s.settings.lines, prizeTotal(s.settings.prizes));
    // 只有正在打字（打了還沒按 Enter／離開欄位）才先不重畫；游標只是停在框裡不算（老闆 12/09：刪了要馬上看到）
    if (key === prizeKey || prizeTyping) return;
    prizeKey = key;
    drawPrizeRows(el['prize-rows'], s.settings.prizes, removePrize);
    el['prize-add'].disabled = s.settings.prizes.length >= 8;
  }

  // 刪獎項：畫面馬上少一列（老闆 12/09：不要等按完成），還沒打完的字一起帶走
  function removePrize(i) {
    var list = readPrizeRows(el['prize-rows']);
    if (list.length <= 1) return;
    list.splice(i, 1);
    prizeTyping = false;
    drawPrizeRows(el['prize-rows'], list, removePrize);
    el['prize-add'].disabled = list.length >= 8;
    prizeKey = '';
    send({ t: 'setSettings', prizes: list });
  }

  function prizeTotal(prizes) {
    return prizes.reduce(function (sum, p) { return sum + p.count; }, 0);
  }

  // 大概要玩多久（30 人左右模擬 400 場：一顆號碼球 20 秒、小遊戲 90 秒、特殊球 30 秒，6 個獎為基準，老闆 12/09）
  function timeHint(mode, lines, prizes) {
    var special = mode !== 'normal';
    var base = special ? [16, 24, 29][lines - 1] : [12, 15, 17][lines - 1];
    var m = Math.max(8, Math.round(base + (special ? 0.6 : 0.3) * (prizes - 6)));
    return t(special ? 'timeSpecial' : 'timeNormal', { m: m });
  }

  // 一顆球：號碼球白色、特殊球／小遊戲球用顏色分、寫短名稱
  function paintBall(ball, label, last) {
    if (!last) {
      ball.style.removeProperty('--c');
      ball.classList.remove('is-special', 'is-dark');
      label.textContent = '?';
      return;
    }
    if (last.kind === 'num') {
      ball.style.removeProperty('--c');
      ball.classList.remove('is-special', 'is-dark');
      label.textContent = String(last.n);
      return;
    }
    var type = last.kind === 'mini' ? 'mini' : last.type;
    ball.style.setProperty('--c', BALL_COLOR[type]);
    ball.classList.add('is-special');
    ball.classList.toggle('is-dark', type !== 'lucky');
    label.textContent = t('spShort_' + type);
  }

  // 搖獎機：玻璃球裡一堆白球在滾（開球、發卡時滾快一點）
  function machineNode(box) {
    if (box.childElementCount) return box;
    var glass = node('div', 'mc-glass');
    for (var i = 0; i < 14; i += 1) {
      var b = node('span', 'mc-ball');
      b.style.setProperty('--x', (14 + Math.random() * 62) + '%');
      b.style.setProperty('--y', (30 + Math.random() * 46) + '%');
      b.style.setProperty('--d', (-Math.random() * 2) + 's');
      b.style.setProperty('--r', (Math.random() < 0.5 ? -1 : 1) * (20 + Math.random() * 40) + 'px');
      glass.append(b);
    }
    box.append(glass, node('div', 'mc-neck'), node('div', 'mc-base'));
    return box;
  }

  var spSeq = -1, spRevealAt = 0;
  function renderPlay(s) {
    var g = s.game;
    var ev = s.event;
    machineNode(el['machine']);
    // 特殊球不另開一頁：跟一般球一樣從搖獎機開出來，開出來的球後面有那顆球顏色的光（老闆 12/09）
    var spRoll = !!(ev && ev.kind === 'special' && ev.stage === 'spin');
    if (spRoll && spSeq !== ev.seq) {
      spSeq = ev.seq;
      spRevealAt = Date.now() + (ev.left != null ? ev.left : 1500); // 跟伺服器同時開出，手機才不會還在搖
      setTimeout(render, (ev.left != null ? ev.left : 1500) + 50);
    }
    var drawing = !!(ev && ev.kind === 'draw') || (spRoll && Date.now() < spRevealAt);
    el['machine'].classList.toggle('is-spinning', drawing);
    el['big-ball'].classList.toggle('is-hidden', drawing);
    el['big-ball'].classList.toggle('is-glow', !drawing && !!(g.last && g.last.kind === 'special'));
    paintBall(el['big-ball'], el['big-ball-n'], g.last);
    if (drawing) el['ball-no'].textContent = T.drawing;
    else if (!g.last) el['ball-no'].textContent = T.waitingFirst;
    else if (g.last.kind === 'num') el['ball-no'].textContent = t('ballNo', { n: g.balls }) + (g.last.boss ? '・' + T.ballBoss : '');
    else el['ball-no'].textContent = g.last.kind === 'mini' ? T.miniSpin : t('sp_' + g.last.type);
    var next = g.queue[0];
    el['upcoming'].hidden = g.nextMini == null;
    if (g.nextMini != null) {
      // 特殊球不預告（老闆 12/09），只預告小遊戲
      el['upcoming'].textContent = g.queue.indexOf('mini') >= 0 ? T.nextMiniNow : t('nextMiniIn', { n: g.nextMini });
    }
    renderBoard(g);
    renderClaims(s);
    renderHostEvent(s);
  }

  // 開過的球：照開的順序排，沒開的位置是虛線圓（老闆 12/09）
  function renderBoard(g) {
    var board = el['board'];
    // 號碼、特殊球、小遊戲照開出的順序排（老闆 12/10）；特殊球多了超過 75 格就多一排
    var log = (g.log || g.called.map(function (n) { return { kind: 'num', n: n }; })).slice();
    var ev = lastState && lastState.event;
    if (ev && ev.stage === 'spin' && (ev.kind === 'special' || ev.kind === 'mini') && !ev.duel) log.pop(); // 還在轉：先不放
    var total = Math.max(75, Math.ceil((log.length + 1) / 15) * 15);
    if (board.childElementCount !== total) {
      board.replaceChildren();
      for (var i = 0; i < total; i += 1) board.append(node('span', 'ye-slot'));
    }
    var lastIdx = log.length - 1;
    // 自動開球的倒數：下一格畫成倒數圈（老闆 12/09）
    autoDeadline = g.autoLeft != null ? Date.now() + g.autoLeft : 0;
    autoSlot = autoDeadline ? board.children[log.length] || null : null;
    Array.prototype.forEach.call(board.children, function (slot, i) {
      var it = log[i];
      var sp = it && it.kind !== 'num' ? (it.kind === 'mini' ? 'mini' : it.type) : '';
      var isDraw = !it && i === log.length && !!(ev && ev.kind === 'draw'); // 這一格正在開（老闆 12/10）
      slot.classList.toggle('is-drawing', isDraw);
      slot.classList.toggle('is-count', slot === autoSlot && !isDraw);
      var text = it ? (sp ? t('spShort_' + sp) : String(it.n)) : isDraw ? T.drawingShort : slot === autoSlot ? autoSeconds() : '';
      if (slot.textContent !== text) slot.textContent = text;
      slot.classList.toggle('is-on', !!it);
      slot.classList.toggle('is-sp', !!sp);
      slot.classList.toggle('is-long', text.length > 2 && !!sp);
      if (sp) slot.style.setProperty('--c', BALL_COLOR[sp]);
      else slot.style.removeProperty('--c');
      slot.classList.toggle('is-last', i === lastIdx);
    });
    tickAuto();
    if (autoDeadline && !autoTimer) autoTimer = setInterval(tickAuto, 100);
  }

  var autoDeadline = 0;
  var autoSlot = null;
  var autoTimer = null;
  function autoSeconds() {
    return String(Math.max(0, Math.ceil((autoDeadline - Date.now()) / 1000)));
  }
  function tickAuto() {
    if (!autoDeadline || !autoSlot) {
      clearInterval(autoTimer);
      autoTimer = null;
      return;
    }
    var left = Math.max(0, autoDeadline - Date.now());
    autoSlot.style.setProperty('--p', (left / AUTO_DRAW_MS * 360).toFixed(1) + 'deg');
    var text = autoSeconds();
    if (autoSlot.textContent !== text) autoSlot.textContent = text;
  }

  // 有人按了賓果（主持人還沒按下一步）
  function renderClaims(s) {
    var box = el['claims'];
    var claims = s.game.claims;
    box.hidden = !claims.length || !!s.event;
    if (box.hidden) return;
    box.replaceChildren();
    // 名字一人一行（可能好幾個人同時喊），下面才是「喊賓果了！」（老闆 12/10）
    var people = node('div', 'ye-claim-people is-stack');
    claims.forEach(function (id) { people.append(who(id, claims.length > 3 ? 44 : 64)); });
    box.append(people, node('p', 'ye-claim-title', T.claimsShout));
    if (claims.length > 1) box.append(node('p', 'ye-claim-desc', T.claimsManyDesc));
  }

  // 右下角「下一步」：寫出下一步要做什麼（照拍賣會）
  function nextStep(s) {
    var g = s.game;
    var ev = s.event;
    if (s.phase === 'done') {
      var n = s.settings.prizes.length;
      return g.reveal < n ? { text: t('next_reveal', { name: s.settings.prizes[n - 1 - g.reveal].name }) } : { text: T.next_done, off: true };
    }
    if (ev) {
      if (ev.kind === 'prizes') return { text: s.settings.mode === 'special' ? T.next_rules : T.next_deal };
      if (ev.kind === 'rules') return { text: ev.stage === 'show' ? T.next_specials : T.next_deal };
      if (ev.kind === 'deal') return ev.stage === 'show' ? { text: T.next_first } : { text: T.dealPhone, off: true };
      if (ev.kind === 'draw') return { text: T.drawing, off: true };
      if (ev.kind === 'bingo') return { text: g.winners.length >= g.slots ? T.next_settle : T.next_continue };
      if (ev.kind === 'special' && ev.stage === 'show') return { text: T.next_continue };
      if (ev.stage === 'boss') return { text: T.next_boss, off: true };
      if (ev.kind === 'mini' && ev.stage === 'ready') return { text: T.next_start };
      if (ev.stage === 'pick') return { text: T.nextSkipPick };
      if (ev.kind === 'mini' && ev.stage === 'result') return { text: ev.duel ? T.next_rank : ev.winners.length ? T.next_pick : T.next_continue, cta: !ev.duel && !ev.winners.length };
      if (ev.kind === 'mini' && ev.stage === 'done') return { text: T.next_continue, cta: true }; // 提醒主持人可以開下一球了
      return { text: T.next_wait, off: true };
    }
    if (g.claims.length) return { text: T.next_bingo, cta: true };
    if (g.queue[0] === 'special') return { text: t('next_ball', { n: g.balls + 1 }) }; // 特殊球要驚喜，按鈕照寫開下一球
    if (g.queue[0] === 'mini') return { text: T.next_mini };
    if (!g.left) return { text: T.next_settle };
    return { text: g.balls ? t('next_ball', { n: g.balls + 1 }) : T.next_first };
  }

  function renderNextButton(s) {
    var step = nextStep(s);
    el['next-text'].textContent = step.text;
    el['next'].disabled = !!step.off;
    el['bar-back'].hidden = !s.canBack || s.phase === 'lobby';
    el['host-bar'].classList.toggle('is-cta', !!step.cta);
    // 頒獎結束：右下角按鈕不用了，左上角放「回首頁」（老闆 12/10）
    var over = s.phase === 'done' && s.game && s.game.reveal >= s.settings.prizes.length;
    el['host-bar'].classList.toggle('is-over', over);
    var home = document.getElementById('ye-home');
    if (over && !home && me && me.host) {
      home = node('a', 'btn ye-home', '‹ ' + T.backHome);
      home.id = 'ye-home';
      home.href = location.pathname;
      document.body.append(home);
    }
    if (home) home.hidden = !over;
  }

  // 事件畫面：獎項展示、玩法、發卡、特殊球、小遊戲、誰賓果了（開球中的搖獎直接畫在開球區）
  function renderHostEvent(s) {
    var box = el['event'];
    var ev = s.event && s.event.kind !== 'draw' ? s.event : null;
    if (ev && ev.kind === 'special' && ev.stage === 'spin') ev = null; // 開特殊球就在開球畫面，不另開一頁
    box.hidden = !ev;
    el['ball-view'].hidden = !!ev;
    if (!ev) {
      stopSpin();
      box.removeAttribute('data-key');
      return;
    }
    var key = ev.seq + '|' + ev.stage + '|' + (ev.submitted || 0) + '|' + (ev.picked ? ev.picked.length : 0) + '|' + (ev.tug ? ev.tug.join(',') : '') + '|' + mvKey(ev);
    if (box.getAttribute('data-key') === key) return;
    box.setAttribute('data-key', key);
    box.replaceChildren();
    box.className = 'ye-event ev-' + ev.kind + ' st-' + ev.stage + (ev.type ? ' t-' + ev.type : '');
    if (ev.kind === 'prizes') return hostPrizeShow(box, s);
    if (ev.kind === 'rules') return hostRules(box, s);
    if (ev.kind === 'deal') return hostDeal(box, ev, s);
    if (ev.kind === 'bingo') return hostBingo(box, ev);
    if (ev.kind === 'special') return hostSpecial(box, ev, s);
    return hostMini(box, ev, s);
  }

  // 開場的獎品秀：從最小的獎一個一個跳出來，頭獎最後、最大（老闆 12/09：提高士氣）
  function hostPrizeShow(box, s) {
    var prizes = s.settings.prizes;
    box.append(node('p', 'ev-chip', T.prizesShowChip), node('h2', 'ev-title', T.prizesShowTitle));
    var ul = node('ul', 'ev-showcase');
    prizes.forEach(function (p, i) {
      var li = node('li', 'ev-show-row' + (i === 0 ? ' is-top' : ''));
      li.style.animationDelay = (prizes.length - 1 - i) * 0.7 + 0.3 + 's';
      li.append(node('span', 'ev-show-name', p.name), node('span', 'ev-show-count', '× ' + p.count));
      ul.append(li);
    });
    box.append(ul, node('p', 'ev-sub', t('prizesShowSub', { n: prizeTotal(prizes) })));
  }

  function specialBall(type, cls) {
    var b = node('span', 'ye-ball is-special' + (type !== 'lucky' ? ' is-dark' : '') + (cls ? ' ' + cls : ''));
    b.style.setProperty('--c', BALL_COLOR[type]);
    b.append(node('span', '', t('spShort_' + type)));
    return b;
  }

  // 玩法說明：每 5 球小遊戲、每 6 球特殊球（五種顏色）、連幾條線
  // 玩法說明第 1 頁：小遊戲、連線條數；第 2 頁：特殊球一顆一顆從左邊滾進來，停下來才出現名稱和說明
  function hostRules(box, s) {
    var ev = s.event;
    if (ev.stage === 'specials') {
      box.append(node('h2', 'ev-title', T.rulesSpecialsTitle), node('p', 'ev-sub', T.rulesSpecialsSub));
      var ul = node('ul', 'ev-specials');
      SPECIAL_TYPES.forEach(function (type, i) {
        var li = node('li', 'ev-sprule');
        li.style.setProperty('--d', 0.4 + i * 0.9 + 's');
        var text = node('div', 'ev-sptext');
        text.append(node('b', '', t('sp_' + type)), node('span', '', t('spDesc_' + type)));
        li.append(specialBall(type, 'is-sm is-roll'), text);
        ul.append(li);
      });
      box.append(ul);
      return;
    }
    // 第 1 頁只介紹小遊戲（連幾條線在發卡那頁講，特殊球在第 2 頁講，老闆 12/09）
    box.append(node('p', 'ev-chip', T.rulesMiniChip), specialBall('mini', 'is-sm'), node('h2', 'ev-title', T.rulesTitle), node('p', 'ev-desc', T.rulesMini));
    var games = node('ul', 'ev-minis');
    Object.keys(MINI_ICON).forEach(function (type, i) {
      var li = node('li', 'ev-mini-chip');
      li.append(node('span', 'ev-mini-icon', MINI_ICON[type]), node('b', '', t('mini_' + type)), node('span', 'ev-mini-how', t('miniShort_' + type)));
      li.style.animationDelay = 0.2 + i * 0.12 + 's';
      games.append(li);
    });
    box.append(games);
  }

  // 發卡：搖獎機轉一轉，手機拿到卡
  // 發卡：大螢幕是一疊賓果卡發出去的動畫（不是搖獎機）；手機只要一個載入中（老闆 12/09）
  function hostDeal(box, ev, s, phone) {
    if (phone && ev.stage === 'spin') {
      var ld = node('div', 'ye-loading');
      ld.append(node('span'), node('span'), node('span'));
      box.append(ld, node('p', 'ev-line', T.dealingPhone));
      return;
    }
    if (!phone) {
      var deck = node('div', 'ev-deck' + (ev.stage === 'spin' ? ' is-dealing' : ' is-done'));
      var N = 7;
      for (var i = 0; i < N; i += 1) {
        var c = node('div', 'ev-dcard');
        var k = i - (N - 1) / 2;
        c.style.setProperty('--x', (k * 34) + '%');
        c.style.setProperty('--y', (Math.abs(k) * 6) + '%');
        c.style.setProperty('--r', (k * 9) + 'deg');
        c.style.animationDelay = (i * 0.16) + 's';
        c.append(node('span', 'ev-dcard-head'), node('span', 'ev-dcard-grid'));
        deck.append(c);
      }
      box.append(deck);
    }
    box.append(node('h2', 'ev-title', T.dealTitle));
    if (ev.stage === 'show') box.append(node('p', 'ev-result', T.dealDone), node('p', 'ev-result', t('dealDoneLines', { n: s.settings.lines })));
    else box.append(node('p', 'ev-desc', T.dealDesc));
  }

  // 誰賓果了：名次（獎品最後才揭曉）
  function hostBingo(box, ev) {
    var list = ev.list;
    // 一人一行：「頭像 暱稱 賓果了！」＋名次，同時好幾個人賓果就往下排（老闆 12/10：名字不要重複出現）
    var ul = node('ul', 'ev-awards ev-bingo-list' + (list.length > 3 ? ' is-many' : ''));
    list.forEach(function (a, i) {
      var li = node('li', 'ev-award');
      li.style.animationDelay = i * 0.35 + 's';
      li.append(node('span', 'ev-prize', a.place ? t('bingoPlace', { n: a.place }) : T.bingoNoPrize), who(a.id, list.length > 3 ? 56 : 88));
      ul.append(li);
    });
    box.append(ul, node('h2', 'ev-title ev-bingo-title', T.bingoShout), node('p', 'ev-sub', T.bingoKeep));
  }

  function hostSpecial(box, ev, s, phone) {
    // 特殊球也是從搖獎機抽出來的（老闆 12/09），不是輪盤
    if (ev.stage === 'spin') {
      box.append(machineNode(node('div', 'ye-machine is-big is-spinning')), node('h2', 'ev-title', T.spSpinning));
      return;
    }
    stopSpin();
    box.append(specialBall(ev.type, 'is-pop'), node('h2', 'ev-title', t('sp_' + ev.type)), node('p', 'ev-desc', t('spDesc_' + ev.type)));
    var info = ev.info || {};
    if (ev.type === 'bomb') box.append(info.none ? node('p', 'ev-result', T.bombNone) : tNode('p', 'ev-result', 'bombHit', { name: { id: info.id }, n: info.n }));
    if (ev.type === 'swap') box.append(info.none ? node('p', 'ev-result', T.swapNone) : tNode('p', 'ev-result', 'swapDone', { a: { id: info.a }, b: { id: info.b } }));
    if (ev.type === 'shuffle' && ev.stage !== 'spin') box.append(node('p', 'ev-result', T.shuffleDone));
    if (ev.type === 'rescue' && info.ids) {
      box.append(node('p', 'ev-result', T.rescueWho));
      var saved = node('div', 'ev-duelers');
      info.ids.forEach(function (id) { saved.append(who(id, 48)); });
      box.append(saved);
    }
    if (ev.type === 'nearbomb') {
      box.append(node('p', 'ev-result', info.none ? T.nearbombNone : t('nearbombHit', { n: info.hits.length })));
      if (info.hits) {
        var hit = node('div', 'ev-duelers');
        info.hits.forEach(function (h) { hit.append(who(h.id, 48)); });
        box.append(hit);
      }
    }
    if (ev.stage === 'boss' && !phone) {
      box.append(node('p', 'ev-result', T.bossPick));
      var grid = node('div', 'ev-boss');
      var called = {};
      s.game.called.forEach(function (n) { called[n] = true; });
      for (var n = 1; n <= 75; n += 1) {
        var b = node('button', 'ye-slot is-on', String(n));
        b.type = 'button';
        b.disabled = !!called[n];
        b.dataset.n = n;
        grid.append(b);
      }
      grid.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-n]');
        if (b && !b.disabled) send({ t: 'boss', n: Number(b.dataset.n) });
      });
      box.append(grid);
    }
    if (ev.stage === 'pick' && !phone) hostPickStatus(box, ev);
  }

  function hostPickStatus(box, ev) {
    var p = node('p', 'ev-count');
    p.append(node('span', '', ev.picked.length + ' / ' + ev.pickers.length + '　'), countdownNode());
    box.append(p);
  }

  // 結算：頒獎台（老闆 12/10 最後決定：主螢幕用頒獎台、不捲動）。前三級站上台（左貳、中頭、右參），第四級以後排在台子上方；
  // 從最小的獎往上揭曉，揭曉時放彩帶；台下還有沒得獎的人，才在頒獎完自動慢慢往下捲出排名
  var resultBurstKey = '';
  function renderResult(s) {
    var box = el['result'];
    var g = s.game;
    var prizes = s.settings.prizes;
    var key = g.reveal + '|' + g.winners.length;
    if (box.getAttribute('data-key') === key) return;
    box.setAttribute('data-key', key);
    box.replaceChildren();
    box.scrollTop = 0;
    var n = prizes.length;
    var all = g.reveal >= n;
    var isOpen = function (tier) { return tier >= n - g.reveal; };
    var newTier = g.reveal > 0 ? n - g.reveal : -1;
    var isNew = function (tier) { return tier === newTier; };
    var restList = all ? restRanking(s) : [];
    box.classList.toggle('has-rest', restList.length > 0);
    // 頭像照實際大小畫（不用 CSS 縮放），線條才會一樣粗（老闆 12/10）
    var people = function (tier, size) {
      var wrap = node('div', 'rs-people');
      if (!isOpen(tier)) {
        for (var i = 0; i < Math.min(prizes[tier].count, 6); i += 1) wrap.append(node('span', 'rs-q', '?'));
        return wrap;
      }
      var got = g.winners.filter(function (w) { return w.tier === tier; });
      if (!got.length) wrap.append(node('span', 'rs-empty', T.resultEmpty));
      var c = got.length;
      var px = Math.round(size * (c <= 1 ? 1 : c <= 3 ? 0.7 : c <= 6 ? 0.5 : 0.36));
      wrap.classList.toggle('is-many', c > 3);
      got.forEach(function (w, i) {
        var cell = node('span', 'rs-who');
        cell.style.animationDelay = (isNew(tier) ? 0.3 : 0) + i * 0.2 + 's';
        var av = avatarSvg(w.avatar, px, w.nickname);
        av.style.width = av.style.height = px + 'px';
        cell.append(av, node('b', '', w.nickname));
        wrap.append(cell);
      });
      return wrap;
    };
    box.append(node('h2', 'ev-title', all ? T.resultDone : T.resultTitle));
    if (n > 3) {
      var others = node('ul', 'rs-others');
      for (var tier = n - 1; tier >= 3; tier -= 1) {
        var li = node('li', 'rs-other' + (isOpen(tier) ? ' is-open' : '') + (isNew(tier) ? ' is-new' : ''));
        li.append(node('span', 'rs-name', prizes[tier].name), people(tier, 30));
        others.append(li);
      }
      box.append(others);
    }
    var podium = node('div', 'rs-podium');
    var vh = window.innerHeight / 100;
    [1, 0, 2].forEach(function (tier) {
      if (tier >= n) return;
      var col = node('div', 'rs-col rs-p' + (tier + 1) + (isOpen(tier) ? ' is-open' : '') + (isNew(tier) ? ' is-new' : ''));
      var block = node('div', 'rs-block');
      // 獎項名稱是主持人自己打的（最多 16 字）：長的字縮小，放不下就在名稱裡換行
      var pn = prizes[tier].name;
      block.classList.toggle('is-long', pn.length > 5);
      block.classList.toggle('is-xlong', pn.length > 10);
      block.append(node('span', 'rs-rank', String(tier + 1)), node('span', 'rs-name', pn));
      col.append(people(tier, Math.round(Math.min(tier === 0 ? 170 : 120, (tier === 0 ? 19 : 13) * vh))), block);
      podium.append(col);
    });
    box.append(podium);
    var bk = s.code + '|' + g.reveal;
    if (newTier >= 0 && resultBurstKey !== bk) {
      resultBurstKey = bk;
      setTimeout(function () { burst(all || newTier === 0 ? 120 : 50); }, 250);
    }
    // 台下的人：名次接在得獎的人後面，寫蓋了幾格（老闆 12/10）
    if (restList.length) {
      var ol = node('ol', 'rs-rest');
      restList.slice(0, 500).forEach(function (r) {
        var row = node('li', 'rs-rest-row');
        row.append(node('span', 'rs-rest-place', String(r.rank)), who(r.p.id, 40), node('span', 'rs-rest-n', t('markedTag', { n: r.p.marked })));
        ol.append(row);
      });
      box.append(node('p', 'rs-rest-title', T.resultRestTitle), ol);
      autoScrollResult(box);
    }
  }

  var resultScroll = 0;
  var resultScrollWait = 0;
  function autoScrollResult(box) {
    cancelAnimationFrame(resultScroll);
    clearTimeout(resultScrollWait);
    box.scrollTop = 0;
    // 先看 4 秒頒獎台，再慢慢往下捲到台下排名
    resultScrollWait = setTimeout(function () {
      var step = function () {
        if (!box.isConnected || box.hidden) return;
        var max = box.scrollHeight - box.clientHeight;
        if (box.scrollTop >= max - 1) return;
        box.scrollTop = Math.min(max, box.scrollTop + 1.2);
        resultScroll = requestAnimationFrame(step);
      };
      resultScroll = requestAnimationFrame(step);
    }, 4000);
  }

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


  // 沒得獎的人照格數排（同格數同名次），名次接在得獎人數後面
  function restRanking(s) {
    var won = {};
    s.game.winners.forEach(function (w) { won[w.id] = true; });
    var list = s.players.filter(function (p) { return !won[p.id]; }).sort(function (a, b) { return b.marked - a.marked; });
    var base = s.game.winners.length;
    var out = [];
    list.forEach(function (p, i) {
      var rank = i && list[i - 1].marked === p.marked ? out[i - 1].rank : base + i + 1;
      out.push({ p: p, rank: rank });
    });
    return out;
  }

  // 手機的頒獎結果：揭曉到哪就列到哪（頭獎在最上面），全部揭曉後接著列其他人
  function phoneStandings(s) {
    var g = s.game;
    var prizes = s.settings.prizes;
    var n = prizes.length;
    var wrap = node('div', 'ye-standings');
    for (var tier = 0; tier < n; tier += 1) {
      if (tier < n - g.reveal) continue;
      // 一個得獎的人一行：左邊獎項、右邊玩家；自己那行才標黃（老闆 12/10：頭獎標黃會以為是自己）
      var got = g.winners.filter(function (w) { return w.tier === tier; });
      if (!got.length) {
        var none = node('div', 'ye-st-row is-none');
        none.append(node('b', 'ye-st-name', prizes[tier].name), node('span', 'rs-empty', T.resultEmpty));
        wrap.append(none);
      }
      got.forEach(function (w) {
        var row = node('div', 'ye-st-row' + (me && w.id === me.id ? ' is-me' : ''));
        row.append(node('b', 'ye-st-name', prizes[tier].name), who(w.id, 36));
        wrap.append(row);
      });
    }
    if (g.reveal >= n) {
      var ol = node('ol', 'rs-rest');
      restRanking(s).forEach(function (r) {
        var li = node('li', 'rs-rest-row' + (me && r.p.id === me.id ? ' is-me' : ''));
        li.append(node('span', 'rs-rest-place', String(r.rank)), who(r.p.id, 32), node('span', 'rs-rest-n', t('markedTag', { n: r.p.marked })));
        ol.append(li);
      });
      if (ol.children.length) wrap.append(ol);
    }
    return wrap;
  }

  // 倒數用設計系統的倒數圈（.timer-ring，老闆 12/09）；手機上固定在卡片右上角
  var RING_C = 314.16;
  function countdownNode() {
    var ring = node('span', 'timer-ring ye-ring');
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

  function hostMini(box, ev, s) {
    var name = MINI_ICON[ev.type] + ' ' + t('mini_' + ev.type);
    if (ev.stage === 'spin') {
      box.append(node('p', 'ev-chip', ev.duel ? T.duelSpin : T.miniSpin));
      if (ev.duel) {
        var people = node('div', 'ev-duelers');
        ev.players.forEach(function (id) { people.append(who(id, 40)); });
        box.append(people);
      }
      box.append(miniSlot(ev.type));
      return;
    }
    stopSpin();
    box.append(node('h2', 'ev-title', name));
    if (ev.stage === 'ready') {
      box.append(node('p', 'ev-desc', t('miniHow_' + ev.type)), node('p', 'ev-sub', ev.duel ? T.duelRule : t('miniWinners', { n: ev.n })));
      var big = node('p', 'ev-big');
      big.append(countdownNode());
      box.append(big);
      return;
    }
    if (ev.stage === 'result' || ev.stage === 'pick' || ev.stage === 'done') return hostMiniResult(box, ev);
    // 進行中
    if (ev.type === 'math' && ev.q) box.append(node('p', 'ev-math', ev.q.a + ' ' + ev.q.op + ' ' + ev.q.b + ' = ?'));
    if (ev.type === 'minority') {
      var q = T.minorityQs[ev.q % T.minorityQs.length];
      box.append(node('p', 'ev-q', q[0]));
      var opts = node('div', 'ev-opts');
      opts.append(node('span', 'ev-opt', 'A　' + q[1]), node('span', 'ev-opt', 'B　' + q[2]));
      box.append(opts);
    }
    if (ev.type === 'react') box.append(node('div', 'ev-light ' + (ev.stage === 'go' ? 'is-go' : 'is-wait'), ev.stage === 'go' ? T.reactGo : T.reactWait));
    if (ev.type === 'chicken') box.append(node('div', 'ev-bomb' + (ev.stage === 'fuse' ? ' is-lit' : ''), '💣'), node('p', 'ev-desc', ev.stage === 'hold' ? T.chickenGetReady : T.chickenHold));
    if (ev.type === 'tug' && ev.tug) box.append(tugRope(ev.tug));
    if (ev.type === 'tap') box.append(node('div', 'ev-icon', '👆'));
    if (ev.type === 'seconds') {
      var hc = clockNode();
      hc.setAttribute('data-clock', 'host');
      box.append(hc);
      paintClock(hc, deadlineTotal - (deadline - Date.now()));
    }
    // 抽數字：一疊蓋著的數字卡攤開（老闆 12/10：放卡片的圖，不要骰子）
    if (ev.type === 'draw') {
      var fan = node('div', 'ev-deck ev-numfan');
      [-24, -12, 0, 12, 24].forEach(function (r, i) {
        var c = node('div', 'ev-dcard');
        c.style.setProperty('--x', (r * 3.2) + '%');
        c.style.setProperty('--y', Math.abs(r) * 0.4 + '%');
        c.style.setProperty('--r', r + 'deg');
        c.style.animationDelay = (i * 0.08) + 's';
        c.append(node('div', 'ev-dcard-head'), node('div', 'ev-numfan-q', '?'));
        fan.append(c);
      });
      box.append(fan);
    }
    var p = node('p', 'ev-count');
    // 狂點、拔河是時間內一直點、膽小鬼是按住比誰撐久，沒有「交了沒」；只有要作答的小遊戲才顯示幾人交了
    if (['tap', 'tug', 'chicken'].indexOf(ev.type) < 0) p.append(node('span', '', t('miniSubmitted', { n: ev.submitted, total: ev.players.length }) + '　'));
    if (ev.stage !== 'collect' && (ev.type !== 'chicken' || ev.stage === 'hold') && ev.stage !== 'wait') p.append(countdownNode());
    box.append(p);
  }

  function tugRope(sums) {
    var total = sums[0] + sums[1];
    var shift = total ? (sums[1] - sums[0]) / total : 0; // -1 紅隊贏 ～ 1 藍隊贏
    var wrap = node('div', 'ev-tug');
    var rope = node('div', 'ev-rope');
    var knot = node('span', 'ev-knot');
    knot.style.left = 50 + shift * 45 + '%';
    rope.append(knot);
    wrap.append(node('b', 'team0', T.tugTeam0 + ' ' + sums[0]), rope, node('b', 'team1', sums[1] + ' ' + T.tugTeam1));
    return wrap;
  }

  function scoreText(type, score) {
    if (score == null) return '';
    if (type === 'tap' || type === 'tug') return t('scoreTap', { n: score });
    if (type === 'react') return t('scoreReact', { n: score });
    if (type === 'seconds') return t('scoreSeconds', { n: (score / 1000).toFixed(2) });
    if (type === 'draw') return t('scoreDraw', { n: score });
    if (type === 'chicken') return t('scoreChicken', { n: (score / 1000).toFixed(2) });
    if (type === 'math') return t('scoreMath', { n: (score.ms / 1000).toFixed(2) });
    return '';
  }

  // 出局的人顯示原因（有成績的照樣給成績，例如心算答錯、少數決選到多數那邊）
  function outText(type, score) {
    if (type === 'react' && score < 0) return T.outEarly;
    if (type === 'chicken') return score < 0 ? T.outNoHold : T.outBoom;
    if (type === 'math') return T.outWrong;
    if (type === 'minority') return T.outMajority;
    return scoreText(type, score) || T.miniOut;
  }

  // 少數決開票（像拍賣會選匿名／現身那樣）：兩張選項卡來回亮，約 3.5 秒停在少數那邊，再公布票數和贏家
  var mvSeq = -1, mvEnd = 0;
  // 開票跳完要重畫一次（畫面有快取，不加這個會一直停在「開票中」）
  function mvKey(ev) {
    return ev.type === 'minority' && ev.votes ? (minoritySpinning(ev) ? 'spin' : 'open') : '';
  }
  function minorityTie(ev) {
    return !!(ev.votes && ev.votes[0] && ev.votes[0] === ev.votes[1]); // 同票才隨機；有一邊 0 票就沒人贏（老闆 12/10）
  }
  function minoritySpinning(ev) {
    if (mvSeq !== ev.seq) {
      mvSeq = ev.seq;
      var ms = minorityTie(ev) ? 3200 : 2000; // 同票：票數先亮，再跳久一點隨機挑一邊
      mvEnd = Date.now() + ms;
      setTimeout(render, ms + 100);
    }
    return Date.now() < mvEnd;
  }
  function minorityReveal(box, ev) {
    var spinning = minoritySpinning(ev);
    var tie = minorityTie(ev);
    var q = T.minorityQs[ev.q % T.minorityQs.length];
    var side = ev.ranking.length ? ev.ranking[0].score : -1;
    box.append(node('p', 'ev-q', q[0]));
    var wrap = node('div', 'ev-mvotes' + (spinning ? ' is-spin' : ''));
    [0, 1].forEach(function (v) {
      var c = node('div', 'ev-mvote' + (!spinning && v === side ? ' is-win' : ''));
      c.append(node('b', '', (v ? 'B　' : 'A　') + q[v + 1]));
      c.append(node('span', 'ev-mvote-n', spinning && !tie ? '?' : t('minorityCount', { n: ev.votes[v] })));
      if (!spinning && v === side) c.append(node('span', 'ev-mvote-tag', T.minorityWinTag));
      wrap.append(c);
    });
    box.append(wrap);
    if (spinning) box.append(node('p', 'ev-desc', tie ? T.minorityTie : T.minorityCounting));
    else if (!ev.votes[0] !== !ev.votes[1]) box.append(node('p', 'ev-desc', T.minorityEmpty));
    return spinning;
  }

  var rankShownSeq = -1;
  function hostMiniResult(box, ev) {
    if (ev.type === 'math' && ev.q) box.append(node('p', 'ev-sub', ev.q.a + ' ' + ev.q.op + ' ' + ev.q.b + ' = ' + ev.q.options[ev.q.answer]));
    if (ev.type === 'chicken' && ev.fuse) box.append(node('p', 'ev-sub', T.chickenBoom + '　' + t('chickenFuse', { s: (ev.fuse / 1000).toFixed(2) })));
    if (ev.type === 'minority' && ev.votes && minorityReveal(box, ev)) return;
    // 大家的成績都列出來：贏家在最上面（標黃），接著其他有成績的，最後是出局／沒作答的（老闆 12/09）
    var nWin = ev.duel ? 0 : Math.max(ev.n, 0);
    var list = ev.ranking.map(function (r, i) { return { id: r.id, score: r.score, win: i < nWin }; })
      .concat((ev.out || []).map(function (r) { return { id: r.id, score: r.score, out: true }; }));
    var winners = list.filter(function (r) { return r.win; });
    box.append(node('p', 'ev-chip', ev.duel ? T.duelRule : winners.length ? T.miniWinnersTitle : T.miniNoWinner));
    var MAX_ROWS = 20;
    var ol = node('ol', 'ev-rank' + (list.length > 8 ? ' is-many' : ''));
    // 一個一個公布（老闆 12/10）：第 1 名、第 2 名…每個隔 1.2 秒，沒贏的最後一起出來；同一場只演一次
    var first = rankShownSeq !== ev.seq;
    rankShownSeq = ev.seq;
    var nShown = winners.length;
    list.slice(0, MAX_ROWS).forEach(function (r, i) {
      var li = node('li', 'ev-rank-row' + (r.out ? ' is-out' : '') + (r.win ? ' is-win' : ''));
      li.style.animationDelay = !first ? '0s' : (r.win ? 0.5 + i * 1.2 : 0.5 + nShown * 1.2 + 0.3) + 's';
      if (!first) li.style.animation = 'none';
      var score = r.out ? (r.score == null ? T.miniNoAnswer : outText(ev.type, r.score)) : scoreText(ev.type, r.score);
      li.append(node('span', 'ev-place', r.out ? '—' : String(i + 1)), who(r.id, 36), node('span', 'ev-score', score));
      ol.append(li);
    });
    box.append(ol);
    if (list.length > MAX_ROWS) box.append(node('p', 'ev-sub', t('miniMoreRows', { n: list.length - MAX_ROWS })));
    if (ev.stage === 'pick') {
      box.append(node('p', 'ev-desc', T.pickTitle));
      hostPickStatus(box, ev);
    }
    // 結算停 30 秒：提醒主持人可以開下一球，倒數完自動開（老闆 12/10）
    if (ev.stage === 'done' || (ev.stage === 'result' && !ev.duel && !(ev.winners || []).length)) {
      var hold = node('p', 'ev-count ev-hold');
      hold.append(countdownNode()); // 只留倒數（老闆 12/10：不用再寫可以開下一球了）
      box.append(hold);
    }
  }

  // 選小遊戲用設計系統的拉霸（.slot，同真心話大冒險那台；老闆 12/09）：轉幾圈後停在這次的小遊戲
  var MINI_SLOT_MS = 3600;
  function miniSlot(type) {
    var keys = Object.keys(MINI_ICON);
    var loops = Math.max(3, Math.ceil(40 / keys.length) + 2);
    var box = node('div', 'slot ye-slotm is-spinning');
    var win = node('div', 'slot-window');
    var reel = node('ul', 'slot-reel');
    for (var l = 0; l < loops; l += 1) keys.forEach(function (k) {
      var li = node('li');
      li.append(node('span', 'slot-text', MINI_ICON[k] + ' ' + t('mini_' + k)));
      reel.append(li);
    });
    win.append(reel);
    box.append(win);
    var start = Math.floor(Math.random() * keys.length) + keys.length;
    var target = (loops - 1) * keys.length + Math.max(0, keys.indexOf(type));
    var place = function (row, ms) {
      var h = reel.children[0].getBoundingClientRect().height || 1; // 要小數：offsetHeight 取整數，滾 40 格會偏十幾 px（老闆 12/10：字沒置中）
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

  // 輪盤：名字一直跳，越跳越慢（轉到哪一個由伺服器決定，下一個階段才揭曉）
  function startSpin(reel, items, final) {
    stopSpin();
    var i = Math.floor(Math.random() * items.length);
    var delay = 70;
    var step = function () {
      i = (i + 1) % items.length;
      reel.textContent = items[i];
      delay = Math.min(delay * 1.07, 400);
      spinTimer = setTimeout(step, delay);
    };
    step();
    void final;
  }

  function stopSpin() {
    clearTimeout(spinTimer);
    spinTimer = null;
  }

  /* ===== 手機 ===== */

  function renderPlayer(s) {
    if (s.phase === 'lobby') return;
    var g = s.game;
    var last = g && g.last;
    // 特殊球、小遊戲還在轉的時候先不揭曉（老闆 12/09：大螢幕還在轉，手機就看到結果了）
    if (last && last.kind === 'special' && s.event && s.event.stage === 'spin') last = null; // 小遊戲球照放（老闆 12/10）
    var lb = el['last-ball'];
    var drawing = !!(s.event && (s.event.kind === 'draw' || (s.event.kind === 'special' && s.event.stage === 'spin')));
    paintBall(lb, lb, drawing ? null : last);
    if (drawing) el['last-ball-no'].textContent = T.drawing;
    else if (last && last.kind === 'num') el['last-ball-no'].textContent = t('ballNo', { n: g.balls }) + (last.boss ? '・' + T.ballBoss : '');
    else if (last) el['last-ball-no'].textContent = last.kind === 'mini' ? T.miniSpin : t('sp_' + last.type);
    else el['last-ball-no'].textContent = T.noBallYet;
    // 還沒開球就不放「剛開出／？」那一排（老闆 12/09）
    el['last-ball'].parentNode.hidden = (!last && !drawing && !(s.event && s.event.stage === 'spin')) || !!(s.event && s.event.kind === 'deal'); // 發卡時還沒開球，不放
    el['card-name'].textContent = me.nickname || '';
    el['card-lines'].textContent = t('cardLines', { n: s.settings.lines });
    el['card'].hidden = !(you && you.card);
    renderCard(s);
    renderPlayerEvent(s);
    el['bingo'].hidden = !(you && you.canBingo && !you.claimed && s.phase === 'play' && !s.event);
    // 可以賓果了：自己按有參與感，但 10 秒沒按系統幫按（老闆 12/09）
    if (el['bingo'].hidden) autoBingoAt = 0;
    else if (!autoBingoAt) autoBingoAt = Date.now() + AUTO_BINGO_MS;
    updateBingoButton();
    var won = el['won'];
    var place = you && you.place;
    var all = s.phase === 'done' && g.reveal >= s.settings.prizes.length;
    won.hidden = !place && s.phase !== 'done';
    if (won.hidden) return;
    var key = [s.phase, place, you && you.prize, all, g.reveal].join('|');
    if (won.getAttribute('data-key') === key) return;
    won.setAttribute('data-key', key);
    won.replaceChildren();
    if (you && you.prize) won.append(node('p', 't-caption', T.wonTitle), node('p', 'ye-won-prize', '🏆 ' + you.prize));
    else if (place && s.phase === 'done') won.append(node('p', 'ye-won-none', t('resultYouWait', { n: place })));
    else if (place) won.append(node('p', 'ye-won-prize', t('bingoYou', { n: place })), node('p', 'hint', T.bingoYouDesc));
    else won.append(node('p', 'ye-won-none', all ? T.doneNoPrize : T.resultWaitPhone));
    // 結束後手機也看得到頒獎結果（老闆 12/09）
    if (s.phase === 'done' && g.reveal > 0) won.append(phoneStandings(s));
  }

  function renderCard(s) {
    var grid = el['grid'];
    var card = you && you.card;
    if (!card) {
      grid.replaceChildren();
      return;
    }
    var called = {};
    (s.game ? s.game.called : []).forEach(function (n) { called[n] = true; });
    var picking = you.pick === 'todo';
    if (grid.children.length !== 25) {
      grid.replaceChildren();
      for (var i = 0; i < 25; i += 1) {
        var b = node('button', 'ye-cell');
        b.type = 'button';
        b.dataset.i = i;
        b.append(node('span', 'n'), node('span', 'stamp'));
        grid.append(b);
      }
    }
    var callable = 0;
    Array.prototype.forEach.call(grid.children, function (b, i) {
      var n = card.nums[i];
      var m = card.marks[i];
      b.querySelector('.n').textContent = String(n);
      var can = m === 0 && !!called[n] && !you.place && s.phase === 'play';
      if (can) callable += 1;
      b.classList.toggle('is-marked', m === 1);
      b.classList.toggle('is-bombed', m === -1);
      b.classList.toggle('is-callable', can && !picking);
      b.classList.toggle('is-pickable', picking && m !== 1);
      b.setAttribute('aria-label', n + (m === 1 ? ' ✔' : m === -1 ? ' ' + T.bombedTag : ''));
    });
    var near = lastState.players.filter(function (p) { return p.id === me.id; })[0];
    var isNear = !!(near && near.near);
    el['card'].classList.toggle('is-near', isNear && !you.place);
    el['card'].classList.toggle('is-picking', picking);
    el['card'].classList.toggle('is-done', !!you.place);
    var status = '';
    if (picking) status = T.pickTitle;
    else if (you.claimed) status = T.bingoClaimed;
    else if (callable) status = T.tapToStamp;
    else if (isNear && !you.place) status = T.nearBanner;
    else if (!you.place && you.lines && s.settings.lines > 1) status = t('linesNow', { n: you.lines, need: s.settings.lines });
    el['card-status'].textContent = status;
  }

  function renderPlayerEvent(s) {
    var box = el['p-event'];
    var ev = s.event;
    // 特殊球搖獎中：手機不放搖獎機，最上面那排寫「開球中」，開出來直接寫是什麼球（老闆 12/10）
    if (!ev || s.phase !== 'play' || ev.kind === 'draw' || (ev.kind === 'special' && ev.stage === 'spin')) {
      box.hidden = true;
      box.removeAttribute('data-key');
      return;
    }
    var key = ev.seq + '|' + ev.stage + '|' + JSON.stringify(you && you.mini) + '|' + (you && you.pick) + '|' + mini.sent + '|' + mvKey(ev);
    box.hidden = false;
    if (box.getAttribute('data-key') === key) return;
    box.setAttribute('data-key', key);
    box.replaceChildren();
    box.className = 'panel ye-pevent ev-' + ev.kind + ' st-' + ev.stage + (ev.type ? ' t-' + ev.type : '');
    // 獎品、玩法、發卡、誰賓果、特殊球：跟大螢幕同一套畫面（縮小版），不要只有幾行字（老闆 12/09）
    if (ev.kind === 'mini') return playerMini(box, ev);
    box.classList.add('ye-event', 'is-phone');
    if (ev.kind === 'prizes') return hostPrizeShow(box, s);
    if (ev.kind === 'rules') return hostRules(box, s);
    if (ev.kind === 'deal') return hostDeal(box, ev, s, true);
    if (ev.kind === 'bingo') return hostBingo(box, ev);
    if (ev.kind === 'special') return playerSpecial(box, ev, s);
    return playerMini(box, ev);
  }

  function playerSpecial(box, ev, s) {
    hostSpecial(box, ev, s, true);
    if (ev.stage === 'spin') return;
    var info = ev.info || {};
    if (ev.type === 'bomb' && info.id === me.id) box.append(node('p', 'ev-big-line', t('bombYou', { n: info.n })));
    if (ev.type === 'swap' && (info.a === me.id || info.b === me.id)) box.append(node('p', 'ev-big-line', T.swapYou));
    var mine = (info.hits || []).filter(function (h) { return h.id === me.id; })[0];
    if (ev.type === 'nearbomb' && mine) box.append(node('p', 'ev-big-line', t('bombYou', { n: mine.n })));
    if (ev.stage === 'boss') box.append(node('p', 'hint', T.bossWait));
    if (ev.stage === 'pick') playerPick(box);
  }

  function playerPick(box) {
    if (you && you.pick === 'todo') {
      box.append(node('p', 'ev-big-line', T.pickTitle), node('p', 'hint', t('pickDesc', { s: Math.round((deadlineTotal || 15000) / 1000) })));
      var c = node('p', 'ev-timer-line');
      c.append(countdownNode());
      box.append(c);
    } else if (you && you.pick === 'done') box.append(node('p', 'ev-line', T.pickDone + ' ' + T.pickWait));
    else box.append(node('p', 'hint', T.pickWait));
  }

  var phoneRevealSeq = -1, phoneRevealAt = 0;
  function playerMini(box, ev) {
    var name = MINI_ICON[ev.type] + ' ' + t('mini_' + ev.type);
    var inIt = !!(you && you.mini);
    if (ev.stage === 'spin') {
      box.append(node('p', 'ev-chip', ev.duel ? T.duelSpin : T.miniSpin));
      if (!inIt) box.append(node('p', 'hint', ev.duel ? T.miniWatch : T.miniNotIn));
      return;
    }
    box.append(node('p', 'ev-chip', name));
    if (!inIt) {
      box.append(node('p', 'hint', ev.duel ? T.miniWatch : T.miniNotIn));
      if (ev.stage === 'pick') playerPick(box);
      return;
    }
    if (ev.stage === 'ready') {
      box.append(node('p', 'ev-line', t('miniHow_' + ev.type)));
      var c = node('p', 'ev-big-line');
      c.append(countdownNode());
      box.append(c);
      return; // 膽小鬼說明時還不用按，說明完才出現按鈕（老闆 12/10）
    }
    if (ev.stage === 'result' || ev.stage === 'pick' || ev.stage === 'done') {
      var mine = ev.ranking ? ev.ranking.map(function (r) { return r.id; }).indexOf(me.id) : -1;
      if (ev.type === 'minority' && minoritySpinning(ev)) {
        box.append(node('p', 'ev-big-line', T.minorityCounting));
        return;
      }
      // 大螢幕一個一個公布時，手機也等公布完才說輸贏，不先爆雷
      if (phoneRevealSeq !== ev.seq) {
        phoneRevealSeq = ev.seq;
        var wait = ev.duel ? 0 : 500 + (ev.winners || []).length * 1200 + 300;
        if (ev.type === 'minority') wait = 0; // 少數決自己有開票動畫
        phoneRevealAt = Date.now() + wait;
        if (wait) setTimeout(function () { el['p-event'].removeAttribute('data-key'); render(); }, wait + 50);
      }
      if (Date.now() < phoneRevealAt) {
        // 最後一個抽的人一抽完就直接進公布，數字要在這裡先秀出來（老闆 12/10）
        if (ev.type === 'draw' && you.mini.score != null) box.append(node('p', 'ev-line', t(you.mini.auto ? 'drawAuto' : 'drawYours', { n: you.mini.score })));
        box.append(node('p', 'ev-big-line', T.minorityCounting.replace('開票', '公布')));
        return;
      }
      var winner = ev.duel ? false : ev.winners && ev.winners.indexOf(me.id) >= 0;
      // 抽數字：沒按的人時間到系統幫抽，手機上公布抽到幾號（老闆 12/10）
      if (ev.type === 'draw' && you.mini.score != null) box.append(node('p', 'ev-line', t(you.mini.auto ? 'drawAuto' : 'drawYours', { n: you.mini.score })));
      if (ev.duel) box.append(node('p', 'ev-big-line', mine >= 0 ? '#' + (mine + 1) : T.miniOut));
      else box.append(node('p', 'ev-big-line', winner ? T.miniYouWin : T.miniYouLose));
      if (winner && ev.stage === 'result') box.append(node('p', 'hint', T.miniPickSoon));
      if (ev.stage === 'pick') playerPick(box);
      return;
    }
    if (ev.stage === 'collect') {
      box.append(node('p', 'ev-line', ev.type === 'draw' && you.mini.score != null ? t(you.mini.auto ? 'drawAuto' : 'drawYours', { n: you.mini.score }) : T.miniReady));
      return;
    }
    var ui = node('div', 'ev-ui');
    box.append(ui);
    miniUi(ui, ev);
  }

  // 各小遊戲在手機上的玩法
  function miniUi(ui, ev) {
    var score = you.mini.score;
    var big = function (label, cls) {
      var b = node('button', 'ye-big ' + (cls || ''), label);
      b.type = 'button';
      ui.append(b);
      return b;
    };
    var timer = function () {
      var p = node('p', 'ev-timer-line');
      p.append(countdownNode());
      ui.append(p);
    };
    switch (ev.type) {
      case 'tap': {
        timer();
        var b = big(T.tapButton, 'is-tap');
        var count = node('p', 'ev-big-line', t('tapCount', { n: mini.taps }));
        ui.append(count);
        b.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          if (Date.now() > deadline) return;
          mini.taps += 1;
          count.textContent = t('tapCount', { n: mini.taps });
        });
        return;
      }
      case 'tug': {
        var team = you.mini.team;
        ui.append(node('p', 'ev-line', t('tugYourTeam', { team: team === 0 ? T.tugTeam0 : T.tugTeam1 })));
        if (lastState.event.tug) ui.append(tugRope(lastState.event.tug));
        timer();
        var tb = big(T.tapButton, 'is-team' + team);
        tb.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          mini.tugBuf += 1;
          mini.taps += 1;
        });
        return;
      }
      case 'react': {
        if (score != null) {
          ui.append(node('p', 'ev-big-line', score < 0 ? T.reactEarly : t('reactMs', { ms: score })));
          return;
        }
        var go = ev.stage === 'go';
        var rb = big(go ? T.reactGo : T.reactWait, go ? 'is-go' : 'is-wait');
        rb.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          if (mini.sent) return;
          if (lastState.event.stage !== 'go') sendMini(-1);
          else sendMini(Math.round(performance.now() - mini.goAt));
        });
        return;
      }
      case 'seconds': {
        if (score != null || mini.sent) {
          ui.append(node('p', 'ev-big-line', t('secondsResult', { s: ((score || mini.result || 0) / 1000).toFixed(2) })));
          return;
        }
        // 大家一起開始（倒數完就開始計時），自己心裡數 10 秒按停；前 3 秒看得到數字（老闆 12/09：碼錶 UI 同秒數挑戰）
        if (!mini.startedAt2) mini.startedAt2 = performance.now();
        var clock = clockNode();
        clock.setAttribute('data-clock', 'phone');
        ui.append(clock);
        paintClock(clock, performance.now() - mini.startedAt2);
        var sb = big(T.secondsStop, 'is-seconds');
        sb.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          if (performance.now() - mini.startedAt2 < 250) return; // 一開始就手滑按到
          mini.result = Math.round(performance.now() - mini.startedAt2);
          sendMini(mini.result);
        });
        return;
      }
      case 'minority': {
        var q = T.minorityQs[ev.q % T.minorityQs.length];
        ui.append(node('p', 'ev-line ev-q', q[0]));
        if (score != null) {
          ui.append(node('p', 'ev-big-line', (score === 0 ? q[1] : q[2])), node('p', 'hint', T.minorityPicked));
          return;
        }
        timer();
        [1, 2].forEach(function (k) {
          var ob = big((k === 1 ? 'A　' : 'B　') + q[k], 'is-opt');
          ob.addEventListener('click', function () { sendMini(k - 1); });
        });
        return;
      }
      case 'draw': {
        // 五張蓋著的牌選一張，翻開就是你的數字（老闆 12/10）
        var hand = node('div', 'ye-hand' + (score != null ? ' is-done' : ''));
        for (var k = 0; k < 5; k += 1) (function (k) {
          var c = node('button', 'ye-hcard' + (mini.card === k ? ' is-pick' : ''));
          c.type = 'button';
          c.append(node('span', 'ye-hcard-head'), node('span', 'ye-hcard-n', score != null && mini.card === k ? String(score) : '?'));
          c.disabled = score != null || mini.sent;
          c.addEventListener('click', function () { mini.card = k; sendMini(1); });
          hand.append(c);
        })(k);
        if (score == null) timer();
        ui.append(node('p', 'ev-line', score != null ? t('drawYours', { n: score }) : T.drawPickCard), hand);
        return;
      }
      case 'chicken':
        ui.append(chickenButton(ev));
        return;
      case 'math': {
        var mq = lastState.event.q;
        if (!mq) return;
        ui.append(node('p', 'ev-big-line', mq.a + ' ' + mq.op + ' ' + mq.b + ' = ?'));
        if (score != null) {
          ui.append(node('p', 'ev-line', mq.options[score.pick] + '　✔'));
          return;
        }
        timer();
        var opts = node('div', 'ev-math-opts');
        mq.options.forEach(function (v, k) {
          var ob2 = node('button', 'ye-big is-opt', String(v));
          ob2.type = 'button';
          ob2.addEventListener('click', function () {
            if (mini.sent) return;
            mini.sent = true;
            send({ t: 'mini', pick: k, ms: Math.round(performance.now() - mini.startedAt) });
          });
          opts.append(ob2);
        });
        ui.append(opts);
        return;
      }
      default:
    }
  }

  // 膽小鬼按鈕：準備時就要按住；引信開始後放開，送引信開始後幾毫秒
  function chickenButton(ev) {
    var wrap = node('div', 'ev-ui');
    var score = you.mini.score;
    if (score != null || mini.sent) {
      wrap.append(node('p', 'ev-big-line', score === -1 || mini.result === -1 ? T.chickenNotHeld : t('chickenReleased', { s: (((score != null ? score : mini.result) || 0) / 1000).toFixed(2) })));
      return wrap;
    }
    var b = node('button', 'ye-big is-chicken' + (mini.holding ? ' is-holding' : ''), mini.holding ? T.chickenHolding : T.chickenHold);
    b.type = 'button';
    b.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* 舊瀏覽器 */ }
      if (lastState.event.stage === 'fuse') return; // 引信開始後才按：不算
      mini.holding = true;
      b.classList.add('is-holding');
      b.textContent = T.chickenHolding;
    });
    var release = function () {
      if (!mini.holding) return;
      mini.holding = false;
      var st = lastState.event && lastState.event.stage;
      if (st === 'fuse') {
        mini.result = Math.round(performance.now() - mini.fuseAt);
        sendMini(mini.result);
      } else if (st === 'hold' || st === 'ready') {
        b.classList.remove('is-holding');
        b.textContent = T.chickenHold;
      }
    };
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    wrap.append(b);
    return wrap;
  }

  function sendMini(v) {
    if (mini.sent) return;
    mini.sent = true;
    if (v === -1) mini.result = -1;
    send({ t: 'mini', v: v });
    if (lastState) render();
  }

  // 時間到：狂點交點了幾下，拔河把剩下的送出去
  function flushMini() {
    if (!lastState || !lastState.event || !you || !you.mini) return;
    var ev = lastState.event;
    if (ev.type === 'tap' && !mini.sent) {
      mini.sent = true;
      send({ t: 'mini', v: mini.taps });
    }
    if (ev.type === 'tug' && mini.tugBuf) {
      send({ t: 'tap', n: mini.tugBuf });
      mini.tugBuf = 0;
    }
  }

  // 每 200ms：倒數數字、秒數挑戰前 3 秒看得到、拔河每 0.4 秒送一次、狂點時間到交卷
  var tugTick = 0;
  function updateBingoButton() {
    if (!autoBingoAt) return;
    var left = Math.max(0, Math.ceil((autoBingoAt - Date.now()) / 1000));
    el['bingo'].textContent = t('bingoAuto', { s: left });
    if (left <= 0 && !el['bingo'].hidden) {
      autoBingoAt = 0;
      send({ t: 'bingo' });
      el['bingo'].hidden = true;
    }
  }

  // 碼錶：每一位一個底塊（照秒數挑戰），前 3 秒看得到，之後換成問號
  function clockNode() {
    var c = node('div', 'ye-clock');
    '00.00'.split('').forEach(function (ch) { c.append(node('span', ch === '.' ? 'ye-clock-dot' : 'ye-clock-digit', ch)); });
    return c;
  }
  function paintClock(c, ms) {
    var text = ms < 3000 ? (Math.max(0, ms) / 1000).toFixed(2).padStart(5, '0') : '??.??';
    c.classList.toggle('is-hidden', ms >= 3000);
    for (var i = 0; i < 5; i += 1) if (c.children[i].textContent !== text[i]) c.children[i].textContent = text[i];
  }

  function tick() {
    var hcl = document.querySelector('[data-clock="host"]');
    if (hcl) paintClock(hcl, deadlineTotal - (deadline - Date.now()));
    document.querySelectorAll('[data-countdown]').forEach(paintRing);
    if (autoBingoAt) updateBingoButton();
    if (!lastState || !lastState.event || !me || me.host) return;
    var ev = lastState.event;
    if (ev.kind !== 'mini' || !you || !you.mini) return;
    if (ev.type === 'tug' && ev.stage === 'play') {
      tugTick += 1;
      if (tugTick % 2 === 0 && mini.tugBuf) {
        send({ t: 'tap', n: Math.min(mini.tugBuf, 40) });
        mini.tugBuf = Math.max(0, mini.tugBuf - 40);
      }
    }
    if (ev.type === 'tap' && ev.stage === 'play' && Date.now() >= deadline) flushMini();
    if (ev.type === 'seconds' && mini.startedAt2 && !mini.sent) {
      var pc = document.querySelector('[data-clock="phone"]');
      if (pc) paintClock(pc, performance.now() - mini.startedAt2);
    }
  }


  function requestWakeLock() {
    if (!navigator.wakeLock || wakeLock) return;
    navigator.wakeLock.request('screen').then(function (lock) { wakeLock = lock; }).catch(function () {});
  }

  /* ---------- 大螢幕的樣子：固定淺色、暖色底＋彩色紙片、配樂（照拍賣會，換成尾牙的顏色，老闆 12/09） ---------- */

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
   * 配樂：先借竹筍的背景音（apps/warmup/games/bamboo，C 大調五聲音階的輕快循環），用原速、不加快（老闆 12/09：之後要換再說）。
   * Web Audio 當場合成；每次開大螢幕預設開著，瀏覽器擋自動播放的話點一下畫面就開始。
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
  // 膽小鬼：引信燒的時候滴答＋嘶嘶聲，爆炸一聲轟（大螢幕，音樂開著才有聲音；老闆 12/10）
  var fuseTimer = 0;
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
  // 膽小鬼：滴答聲越來越快、越來越急，爆炸轟一聲（大聲；老闆 12/10）
  function chickenSound(prev, ev) {
    var was = prev && prev.event && prev.event.kind === 'mini' && prev.event.type === 'chicken' && prev.event.stage === 'fuse';
    var now = ev && ev.kind === 'mini' && ev.type === 'chicken' && ev.stage === 'fuse';
    if (now && !fuseTimer) {
      var start = Date.now();
      var n = 0;
      var tick = function () {
        var sec = (Date.now() - start) / 1000;
        sfx(function (t) {
          tone('square', n % 2 ? 1500 : 2000, t, 0.5, 0.06, 5000);
          noise(t, 0.12, 0.2, 5000);
        });
        n += 1;
        fuseTimer = setTimeout(tick, Math.max(110, 520 - sec * 45)); // 0.5 秒一下，越來越快
      };
      tick();
    }
    if (!now && fuseTimer) {
      clearTimeout(fuseTimer);
      fuseTimer = 0;
      if (was) boom();
    }
  }
  // 開球、洗球音效（大螢幕，配樂開著才有聲音；老闆 12/10）：搖獎機裡的球喀啦喀啦滾，掉出來「咚」一聲
  var rattleTimer = 0;
  function ballSound(prev, ev) {
    var pe = prev && prev.event;
    var spinning = function (e) { return !!(e && e.stage === 'spin' && (e.kind === 'draw' || e.kind === 'special')); };
    var key = function (e) { return e.kind + '|' + (e.seq || '') + '|' + e.at; };
    if (spinning(ev) && !(spinning(pe) && key(pe) === key(ev))) {
      clearTimeout(rattleTimer);
      var end = Date.now() + Math.max(600, (ev.at || 0) - Date.now() || 1500) - 120;
      var clack = function () {
        if (Date.now() >= end) { rattleTimer = 0; return; }
        sfx(function (t) {
          for (var i = 0; i < 3; i += 1) {
            var tt = t + Math.random() * 0.07;
            tone('triangle', 1400 + Math.random() * 1800, tt, 0.12 + Math.random() * 0.1, 0.035, 6000);
            noise(tt, 0.08, 0.03, 3500);
          }
          noise(t, 0.05, 0.12, 900); // 底下一層滾動的沙沙聲
        });
        rattleTimer = setTimeout(clack, 55 + Math.random() * 35);
      };
      clack();
      return;
    }
    if (spinning(pe) && !spinning(ev)) {
      clearTimeout(rattleTimer);
      rattleTimer = 0;
      var special = pe.kind === 'special';
      sfx(function (t) {
        kick(t, 0.7); // 球掉出來
        tone('sine', special ? 880 : 660, t + 0.06, 0.35, 0.5);
        tone('sine', special ? 1320 : 990, t + 0.14, 0.28, 0.6);
        if (special) tone('sine', 1760, t + 0.24, 0.22, 0.8);
      });
    }
    // 洗牌球：每個人的卡被洗過一輪，嘩啦啦的洗牌聲
    if (ev && ev.kind === 'special' && ev.type === 'shuffle' && ev.stage !== 'spin' && pe && pe.kind === 'special' && pe.stage === 'spin') {
      setTimeout(function () {
        sfx(function (t) {
          for (var i = 0; i < 26; i += 1) {
            var tt = t + i * 0.028 + Math.random() * 0.01;
            noise(tt, 0.35 - i * 0.008, 0.04, 2200 + Math.random() * 2500);
          }
          noise(t + 0.8, 0.4, 0.12, 600); // 最後敲齊
          kick(t + 0.8, 0.35);
        });
      }, 450);
    }
  }
  function boom() {
    sfx(function (t) {
      kick(t, 1);
      kick(t + 0.05, 1);
      kick(t + 0.12, 0.8);
      for (var i = 0; i < 8; i += 1) noise(t + i * 0.06, 1 - i * 0.1, 0.32, 60 + i * 30);
    });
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

  /* ---------- 按鈕 ---------- */

  function bindRoom() {
    el['start-game'].addEventListener('click', function () {
      track('yearend_bingo_game_started', { player_count: lastState.players.length, prizes: prizeTotal(lastState.settings.prizes), mode: lastState.settings.mode, lines: lastState.settings.lines });
      send({ t: 'startGame' });
      requestWakeLock();
    });
    el['bar-back'].addEventListener('click', function () { send({ t: 'back' }); });
    el['next'].addEventListener('click', function () {
      if (lastState && lastState.phase === 'lobby') return el['start-game'].click();
      send({ t: 'next' });
    });
    // 大螢幕：空白鍵、Enter 也可以按下一步（在輸入框裡打字時不算）
    document.addEventListener('keydown', function (e) {
      if (!me || !me.host || currentView !== 'room' || !lastState || lastState.phase === 'lobby') return;
      if (e.key !== ' ' && e.key !== 'Enter') return;
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      if (!el['next'].disabled) send({ t: 'next' });
    });
    // 獎項：打完字（change）才送，不然每打一個字就重畫
    el['prize-rows'].addEventListener('input', function () { prizeTyping = true; });
    el['prize-rows'].addEventListener('change', function () { prizeTyping = false; send({ t: 'setSettings', prizes: readPrizeRows(el['prize-rows']) }); });
    el['prize-add'].addEventListener('click', function () {
      var rows = readPrizeRows(el['prize-rows']);
      rows.push({ name: T.prizeNamePh, count: 1 });
      prizeKey = '';
      prizeTyping = false;
      drawPrizeRows(el['prize-rows'], rows, removePrize); // 馬上多一列，不等伺服器
      el['prize-add'].disabled = rows.length >= 8;
      send({ t: 'setSettings', prizes: rows });
    });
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
    // 點彈窗外面（灰色背景）也關掉，打到一半的字一樣存（老闆 12/09）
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
    el['mode-seg'].addEventListener('change', function (e) { send({ t: 'setSettings', mode: e.target.value }); });
    el['lines-seg'].addEventListener('change', function (e) { send({ t: 'setSettings', lines: Number(e.target.value) }); });
    // 手機：點格子蓋章／選格子
    el['grid'].addEventListener('click', function (e) {
      var b = e.target.closest('.ye-cell');
      if (!b || !you || !you.card) return;
      var i = Number(b.dataset.i);
      if (you.pick === 'todo') {
        if (you.card.marks[i] === 1) return;
        you.pick = 'done';
        you.card.marks[i] = 1;
        send({ t: 'pick', cell: i });
        render();
        return;
      }
      if (!b.classList.contains('is-callable')) return;
      you.card.marks[i] = 1; // 先蓋上（伺服器確認後廣播會再對一次）
      b.classList.add('is-stamping');
      send({ t: 'stamp', cell: i });
      render();
    });
    el['bingo'].addEventListener('click', function () {
      autoBingoAt = 0;
      send({ t: 'bingo' });
      el['bingo'].hidden = true;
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
        if (isHost) track('yearend_bingo_room_closed');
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

  /* ---------- 瀏覽器返回鍵：大廳直接退，開始後先確認（照搶答） ---------- */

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
    if (lastState && lastState.started) {
      pushRoomEntry(roomCode);
      confirmExit();
      return;
    }
    leaveRoom(true);
  }

  function leaveRoom(notify) {
    if (notify) {
      var isHost = me && me.host;
      if (isHost) track('yearend_bingo_room_closed');
      send({ t: isHost ? 'close' : 'leave' });
    }
    giveUp = true;
    clearTimeout(reconnectTimer);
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
    stopSpin();
    roomCode = null;
    me = null;
    lastState = null;
    you = null;
    prevEventKey = '';
    prevPhase = '';
    prizeKey = '';
    lastBallSeq = 0;
    mini = freshMini();
    renderedQrUrl = null;
    joinReported = false;
    document.body.classList.remove('ye-hostmode', 'ps-screen');
    leaveHostLook();
    slSeen = {};
    showView('home');
  }

  // 放在最後：上面的 var 都賦值完才開始
  init();
})();
