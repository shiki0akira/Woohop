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
  // 專屬大房間（老闆 2026-12-30）：主持人用帶 ?big=密碼 的網址開房，上限 300 人；密碼對不對由伺服器看
  var BIG_KEY = new URLSearchParams(location.search).get('big') || '';
  var MAX_PLAYERS = BIG_KEY ? 300 : 40;
  var BIG_ROOM = 40; // 超過這個人數：名單只列前幾名、不翻牌（跟 minis/rules.js 的 BIG_ROOM 一致）
  // 每種名單最多列幾人：放得下就全列，超過才寫「還有 N 人」（老闆 12/30）
  var TOP_ROWS = 12; // 手機
  var MAX = { result: 40, tug: 10, faces: 60, cut: 20, teams: 100 }; // 大螢幕：結果、拔河每一隊、頭像名單、聽牌／賓果橫幅、隊伍名單（全場人數）
  function isBig() { return !!lastState && lastState.players.length > BIG_ROOM; }
  var AUTO_BINGO_MS = 10000;
  var AUTO_DRAW_MS = 5000; // 自動開球的間隔，跟 src/room.js 的 AUTO_MS 一致（倒數圈的比例用）
  var autoBingoAt = 0;
  var SPECIAL_TYPES = ['lucky', 'shuffle', 'swap', 'boss', 'rescue', 'nearbomb'];
  // 特殊球用顏色分（老闆 12/09：一般號碼球都是白的，特殊球不用 emoji），球上寫短名稱
  var BALL_COLOR = { lucky: '#ffc628', shuffle: '#e2483d', bomb: '#e2483d', swap: '#5b8def', boss: '#8b6cf0', rescue: '#2fb36b', nearbomb: '#22222c', mini: '#ee7b6a' };
  var MINIS = window.YEAREND.minis; // 賓果用的小遊戲；畫面和圖示在共用的 woohop/minis.js（apps/minis）

  var socket = null;
  var reconnectTimer = null;
  var reconnectDelay = RECONNECT_MIN_MS;
  var giveUp = false;
  var roomCode = null;
  var me = null; // { id, host, nickname }
  var lastState = null;
  var you = null;
  var maxPlayers = BIG_KEY ? MAX_PLAYERS : 30;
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
  var spinTimer = null;
  var PRIZES_KEY = 'woohop-yearend-prizes'; // 開房前設的獎品，下次開房沿用
  var createPrizes = null;
  var createMode = 'special';
  var createLines = 2;
  var slSeen = {}; // 大廳看過的人（新加入的才跳出來）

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
    if (CODE_RE.test(code)) enterRoom(code);
    else showView('home');
  }

  function cacheElements() {
    [
      'view-home', 'view-join', 'view-room', 'view-error',
      'max-stepper', 'max-players-out', 'over-max', 'over-max-link', 'create-room', 'create-error', 'join-code', 'join-room', 'join-error',
      'join-title', 'avatar-picker', 'nickname', 'enter-room', 'nickname-error',
      'player-list', 'card-lines', 'bar-back', 'qr-box', 'host-room-code', 'copy-link', 'start-game', 'start-need', 'side-toggle', 'side-count', 'sl-all', 'stage-head', 'near-row', 'near-dim',
      'ball-view', 'machine', 'big-ball', 'big-ball-n', 'ball-no', 'upcoming', 'board', 'event', 'claims', 'result',
      'host-bar', 'next', 'next-text', 'next-count', 'pause',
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
    return fill(T[key] || '', vars);
  }
  function plural(text, vars) {
    return text.replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, function (whole, name, one, many) { return Number(vars[name]) === 1 ? one : many; });
  }
  function fill(text, vars) {
    if (!vars) return text;
    // {n|person|people}：n 是 1 用前面那個，其他用後面（中日韓不用），跟摸彩券作戰同一套
    text = plural(text, vars);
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
      if (up ? maxPlayers >= 50 : maxPlayers > 50) maxPlayers = up ? Math.min(MAX_PLAYERS, maxPlayers + 50) : maxPlayers - 50; // 大房間 50 人一跳
      else maxPlayers = up ? (maxPlayers < 5 ? 5 : Math.min(MAX_PLAYERS, maxPlayers + 5)) : (maxPlayers <= 5 ? 2 : maxPlayers - 5);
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
    if (BIG_KEY) {
      el['max-players-out'].textContent = String(maxPlayers);
      el['max-stepper'].parentNode.querySelector('.hint').textContent = t('maxPlayersHintBig', { n: MAX_PLAYERS });
    }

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
    el['over-max'].hidden = !!BIG_KEY || maxPlayers < MAX_PLAYERS;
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
      body: JSON.stringify({ hostId: clientId() + '-screen', lang: LANG, maxPlayers: maxPlayers, big: BIG_KEY || undefined, prizes: createPrizes, mode: createMode, lines: createLines }),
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

  var prevEventKey = '';
  var prevPhase = '';

  function onState(state) {
    var prev = lastState;
    lastState = state;
    var ev = state.event;
    var key = ev ? ev.seq + '|' + ev.stage : '';
    if (ev && ev.kind === 'intro') introFrom = Date.now() - ev.ago + WELCOME_MS; // 布幕拉開才開始演
    if (ev && ev.kind === 'rules') rulesFrom = Date.now() - ev.ago;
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
    if (ev.kind === 'mini') minis.onStage(prev && prev.event && prev.event.kind === 'mini' ? prev.event : null, ev);
    if (me && !me.host && ev.stage === 'pick' && you && you.pick === 'todo' && navigator.vibrate) navigator.vibrate([60, 40, 60]);
  }

  // 小遊戲進行中的畫面（大螢幕＋手機）：共用的那一份，摸彩券作戰也用。輪盤、說明、結果、選格子留在這裡
  var minis = window.WoohopMinis({
    T: T, node: node, who: who, countdown: countdownNode, send: send, render: render, points: false,
    sound: { sfx: sfx, tone: tone, noise: noise, kick: kick },
    state: function () {
      var ev = lastState && lastState.event;
      return { ev: ev && ev.kind === 'mini' ? ev : null, you: you && you.mini, meId: me && me.id, host: !!(me && me.host), deadline: deadline };
    },
  });
  // 拉霸要量高度，不縮
  minis.autoFit(document.getElementById('event'), function () { return !!document.querySelector('#event .slot, #event .ev-boss'); });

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
    plural(T[key], vars || {}).split(/(\{\w+\})/).forEach(function (x) {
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
    if (s.phase === 'lobby') { nearKnown = null; return renderLobby(s); }
    paintSide();
    renderPeople(s);
    if (s.phase === 'play') renderPlay(s);
    if (s.phase !== 'done') awardOn = false;
    else if (!awardOn) {
      awardOn = true;
      dropCurtain();
      if (s.game.award.ago != null && s.game.award.ago < 1500) awardCurtain(s);
    }
    if (s.phase === 'done' && Date.now() >= curtainShut) { // 布幕拉滿了才換成頒獎台
      // 結算時把開球區留下來的事件、賓果提示收掉
      el['event'].hidden = true;
      el['claims'].hidden = true;
      el['stage-head'].textContent = '';
      stopSpin();
      renderResult(s);
    }
    renderNextButton(s);
  }

  /*
   * 玩家名單是從左邊滑出來的抽屜，平常收起來（老闆 12/23，跟摸彩券作戰同一套）：
   * 一排一個，已經賓果的照名次在最上面，再來是聽牌的，其他照蓋了幾格；螢幕放得下幾個就列幾個
   */
  var sideOpen = false;
  function paintSide() {
    document.body.classList.toggle('ye-noside', !sideOpen);
    el['side-toggle'].setAttribute('aria-label', sideOpen ? T.sideClose : T.sideOpen);
    el['side-toggle'].title = sideOpen ? T.sideClose : T.sideOpen;
  }
  function renderPeople(s) {
    if (!sideOpen) return;
    var rank = function (p) { return p.place ? 0 : p.claimed ? 1 : p.near ? 2 : 3; };
    var all = s.players.slice().sort(function (a, b) { return rank(a) - rank(b) || (a.place || 0) - (b.place || 0) || b.marked - a.marked; });
    el['side-count'].textContent = t('teamCount', { n: s.players.length });
    var ul = el['player-list'];
    var top = ul.scrollTop;
    ul.classList.toggle('is-scroll', isBig()); // 大房間：全部列出來，自己滾
    var list = isBig() ? all : all.slice(0, Math.max(5, Math.floor((window.innerHeight - (all.length > 10 ? 200 : 160)) / Math.max(48, window.innerHeight * 0.064))));
    ul.replaceChildren();
    ul.style.setProperty('--rows', list.length);
    var more = ul.parentNode.querySelector('.sp-more') || ul.parentNode.appendChild(node('p', 'sp-more'));
    more.textContent = all.length > list.length ? t('miniMoreRows', { n: all.length - list.length }) : '';
    list.forEach(function (p) {
      var li = node('li', 'sp-item' + (p.online ? '' : ' is-offline') + (p.place ? ' is-won' : p.claimed ? ' is-claimed' : p.near ? ' is-near' : ''));
      if (p.place) li.append(node('span', 'sp-place', String(p.place))); // 還沒賓果的沒有名次，不留空位（老闆 12/23）
      li.append(avatarSvg(p.avatar, 28, p.nickname), node('span', 'sp-name', p.nickname));
      li.append(node('span', 'sp-tag' + (p.place ? ' is-place' : p.claimed ? ' is-claim' : p.near ? ' is-near' : ''), p.place || p.claimed ? T.bingoChip : p.near ? T.nearTag : t('markedTag', { n: p.marked })));
      ul.append(li);
    });
    ul.scrollTop = top;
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

  function placeOf(list, points, p) { return list.filter(function (x) { return points(x) > points(p); }).length + 1; }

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

  // 大房間只留最新加入的 60 人（老闆 12/30）：新來的跳進最早那個人的位子，其他人不動；要找人、移除人就按「看全部的人」自己滾
  var LOBBY_NEW = 60;
  var lobbyAll = false;
  function renderLobbyPeople(s) {
    var crowd = s.players.length > LOBBY_NEW;
    var people = crowd && !lobbyAll ? s.players.slice(-LOBBY_NEW) : s.players;
    var n = people.length;
    var grid = el['sl-grid'];
    grid.classList.toggle('is-scroll', crowd && lobbyAll);
    el['sl-title'].classList.toggle('is-huge', crowd);
    el['sl-all'].hidden = !crowd;
    el['sl-all'].textContent = lobbyAll ? T.lobbyNew : t('lobbyAll', { n: s.players.length });
    var size = crowd && lobbyAll ? 64 : WoohopParty.fitAvatar(grid, n, 44);
    grid.style.setProperty('--av', size + 'px');
    var keep = {};
    people.forEach(function (p) { keep[p.id] = true; });
    var gone = crowd && !lobbyAll ? Array.prototype.filter.call(grid.children, function (li) { return !keep[li.dataset.id]; }) : [];
    people.forEach(function (p, i) {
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
        if (gone.length) gone.shift().replaceWith(li);
        else grid.append(li);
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
    renderNear(s);
    renderBoard(g);
    renderClaims(s);
    renderHostEvent(s);
  }

  /*
   * 聽牌（老闆 12/23：每一球摸完，看有沒有新的聽牌者，秀在螢幕上）：
   * 像日本動畫的切入畫面，一條斜線從左邊劃過去、從中間撐開，這一球聽牌的人一人一格滑進來，看完就收掉（要看誰在聽牌就打開玩家名單）。
   * 大家蓋章有快有慢，第一個人聽牌後等 NEAR_WAIT 再一起秀；秀到一半才聽牌的直接多一格滑進來。
   * 小遊戲贏了選一格就聽牌的，在選格子那頁馬上秀；特殊球送格子的回到開球畫面再一起秀；被炸掉又聽回來的會再秀一次。
   * 秀到一半換到下一個畫面（特殊球、小遊戲）照樣演完，不要被切掉（老闆 12/23 遇到：選完格子聽牌，下一顆是特殊球就沒出現）。
   */
  var NEAR_MS = 3800, NEAR_WAIT = 900, NEAR_OUT = 400;
  var nearKnown = null, nearQueue = [], nearAt = 0, nearUntil = 0, nearTimers = [], nearShown = [];
  var comingBall = -1, comingUntil = 0;
  function renderNear(s) {
    var ev = s.event;
    var now = s.players.filter(function (p) { return p.near && !p.claimed; }).map(function (p) { return p.id; });
    if (!nearKnown) { // 剛開始、或重新整理進來：已經聽牌的不用再報一次
      nearKnown = {};
      now.forEach(function (id) { nearKnown[id] = true; });
      clearNear();
    }
    Object.keys(nearKnown).forEach(function (id) { if (now.indexOf(id) < 0) delete nearKnown[id]; });
    nearQueue = nearQueue.filter(function (id) { return now.indexOf(id) >= 0; });
    now.forEach(function (id) {
      if (nearKnown[id]) return;
      nearKnown[id] = true;
      nearQueue.push(id);
    });
    // 有人賓果：先演賓果，聽牌的留到賓果看完再演；演到一半被打斷的也排回去（老闆 12/30）
    if (s.game.claims.length) {
      if (Date.now() < nearUntil) nearQueue = nearShown.filter(function (id) { return now.indexOf(id) >= 0 && nearQueue.indexOf(id) < 0; }).concat(nearQueue);
      return clearNear();
    }
    if (comingBall !== s.game.called.length) { comingBall = s.game.called.length; comingUntil = Date.now() + 12000; }
    var fits = !ev || ev.kind === 'draw' || (ev.kind === 'special' && ev.stage === 'spin') || (ev.kind === 'mini' && ev.stage === 'pick' && !ev.duel && ev.shown); // 小遊戲要等結果演完（少數決開票中不能搶先，老闆 12/30）
    if (!fits) { // 正在演的演完，還沒演的留到下一個畫面
      nearAt = 0;
      return;
    }
    if (!nearQueue.length) return;
    if (s.game.coming && Date.now() >= nearUntil && Date.now() < comingUntil) { // 這一球有人要賓果、還沒按：先等他（最多 12 秒）
      nearAt = 0;
      return nearLater(comingUntil - Date.now() + 50);
    }
    if (Date.now() < nearUntil - NEAR_OUT - 1200) return addNear(); // 橫幅還開著：多一格
    if (Date.now() < nearUntil) return nearLater(nearUntil - Date.now() + 50); // 正要收：收完再開下一次
    if (!nearAt) nearAt = Date.now() + NEAR_WAIT;
    if (Date.now() < nearAt) return nearLater(nearAt - Date.now() + 20);
    showNear();
  }
  function nearLater(ms) { nearTimers.push(setTimeout(render, ms)); }
  function clearNear() {
    nearTimers.forEach(clearTimeout);
    nearTimers = [];
    nearAt = nearUntil = 0;
    el['near-row'].replaceChildren();
    el['near-dim'].classList.remove('is-on');
  }
  function showNear() {
    clearNear();
    nearShown = [];
    nearUntil = Date.now() + NEAR_MS;
    var cut = node('div', 'ye-cut is-mono'); // 聽牌黑白、賓果彩色（老闆 12/23）
    cut.append(node('b', 'ye-cut-text', T.nearShout), node('div', 'ye-cut-people'));
    el['near-row'].append(cut);
    el['near-dim'].classList.add('is-on');
    addNear();
    nearSound();
    nearTimers.push(setTimeout(function () { cut.classList.add('is-out'); el['near-dim'].classList.remove('is-on'); }, NEAR_MS - NEAR_OUT));
    nearTimers.push(setTimeout(function () { clearNear(); render(); }, NEAR_MS));
  }
  // 一人一格。人越多格子越窄、頭像越小；超過 10 個人排兩排，超過 20 個人最後寫「+幾」
  function addNear() {
    var row = el['near-row'].querySelector('.ye-cut-people');
    var had = Number(row.getAttribute('data-n')) || 0;
    nearQueue.splice(0).forEach(function (id, i) {
      nearShown.push(id);
      had += 1;
      if (had > MAX.cut) return;
      var cell = node('div', 'ye-cut-cell c' + (had - 1) % 5);
      cell.style.setProperty('--d', (row.getAttribute('data-n') ? 0 : 0.32) + i * 0.09 + 's');
      cell.append(who(id, 48));
      row.append(cell);
    });
    row.setAttribute('data-n', had);
    row.className = 'ye-cut-people' + (had > 6 ? ' is-many' + (had > 8 ? ' is-crowd' : '') : had > 3 ? ' is-some' : '');
    cutRows(row, had);
    var more = row.querySelector('.ye-cut-more');
    if (more) more.remove();
    if (had > MAX.cut) row.append(node('b', 'ye-cut-more', '+' + (had - MAX.cut)));
  }
  // 超過 10 個人排成兩排
  function cutRows(row, had) {
    row.classList.toggle('is-two', had > 10);
    row.classList.toggle('has-more', had > MAX.cut);
    row.style.setProperty('--c', Math.ceil(Math.min(had, MAX.cut) / 2));
  }
  function nearSound() {
    sfx(function (at) {
      noise(at, 0.35, 0.22, 2600); // 切進來的一聲
      [0.12, 0.2].forEach(function (d) { noise(at + d, 0.25, 0.07, 1800); });
      tone('triangle', 784, at + 0.28, 0.45, 0.2);
      tone('triangle', 1047, at + 0.4, 0.5, 0.45);
    });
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

  /*
   * 有人按了賓果：跟聽牌同一種切入，但是彩色、更大、背景整個壓黑（老闆 12/23）。
   * 停在那裡等主持人按下一步；按了之後名次直接貼在同一條橫幅上，不換頁。中間有 PK 的，PK 完重新切入一次。
   * 演完才又有人按：只多一格，不重演。
   */
  var claimIds = [];
  function renderClaims(s) {
    var box = el['claims'];
    var list = s.event && s.event.kind === 'bingo' ? s.event.list : null;
    var ids = list ? list.map(function (a) { return a.id; }) : s.event ? [] : s.game.claims;
    var on = ids.length > 0;
    box.hidden = !on;
    document.body.classList.toggle('ye-claiming', on);
    if (!on) { claimIds = []; box.replaceChildren(); return; }
    var first = !claimIds.some(function (id) { return ids.indexOf(id) >= 0; });
    if (first) {
      claimIds = [];
      var cut = node('div', 'ye-cut is-bingo');
      cut.append(node('b', 'ye-cut-text', T.claimsTitle), node('div', 'ye-cut-people'));
      box.replaceChildren(node('div', 'ye-claim-back'), cut, node('p', 'ye-claim-desc', ''));
      bingoSound();
      setTimeout(function () { if (!box.hidden) burst(120); }, 450);
      setTimeout(function () { if (!box.hidden) burst(70); }, 1500);
    }
    var row = box.querySelector('.ye-cut-people');
    ids.forEach(function (id) {
      if (claimIds.indexOf(id) >= 0) return;
      claimIds.push(id);
      var n = claimIds.length;
      if (n > MAX.cut) return;
      var cell = node('div', 'ye-cut-cell c' + (n - 1) % 5);
      cell.setAttribute('data-id', id);
      cell.style.setProperty('--d', (first ? 0.3 + n * 0.1 : 0) + 's');
      cell.append(who(id, 96));
      row.append(cell);
    });
    var had = claimIds.length;
    row.className = 'ye-cut-people' + (had > 6 ? ' is-many' : had > 3 ? ' is-some' : had > 1 ? ' is-few' : '');
    cutRows(row, had);
    var more = row.querySelector('.ye-cut-more');
    if (more) more.remove();
    if (had > MAX.cut) row.append(node('b', 'ye-cut-more', '+' + (had - MAX.cut)));
    (list || []).forEach(function (a) {
      var cell = row.querySelector('[data-id="' + CSS.escape(a.id) + '"]');
      if (!cell || cell.querySelector('.ye-claim-place')) return;
      var tag = node('span', 'ye-claim-place', a.place ? t('bingoPlace', { n: a.place }) : T.bingoNoPrize);
      tag.style.animationDelay = (first ? 0.9 : 0) + claimIds.indexOf(a.id) * 0.18 + 's';
      cell.firstChild.prepend(tag);
    });
    box.querySelector('.ye-claim-desc').textContent = list ? T.bingoKeep : had > 1 ? T.claimsManyDesc : '';
  }
  function bingoSound() {
    sfx(function (at) {
      noise(at, 0.45, 0.25, 2600); // 切進來
      kick(at + 0.12, 0.9);
      [0.3, 0.4].forEach(function (d) { noise(at + d, 0.25, 0.08, 1800); });
      kick(at + 0.45, 1);
      [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone('square', f, at + 0.5 + i * 0.1, 0.28, i === 4 ? 0.9 : 0.2, 3400); });
    });
  }

  // 右下角「下一步」：寫出下一步要做什麼（照拍賣會）
  function nextStep(s) {
    var g = s.game;
    var ev = s.event;
    if (s.phase === 'done') {
      return g.reveal < g.award.steps ? { text: T.next_reveal, off: g.award.auto } : { text: T.next_done, off: true };
    }
    if (ev) {
      if (ev.kind === 'intro') return { text: s.settings.mode === 'special' ? T.next_specials : T.next_gifts }; // 演完會自動往下，也可以提早按
      if (ev.kind === 'rules') return { text: T.next_gifts };
      if (ev.kind === 'prizes') return { text: T.next_deal, cta: true };
      if (ev.stage === 'teams') return { text: T.next_how };
      if (ev.kind === 'deal') return ev.stage === 'show' ? { text: T.next_first } : { text: T.dealPhone, off: true };
      if (ev.kind === 'draw') return { text: T.drawing, off: true };
      if (ev.kind === 'versus') return { text: T.next_versus };
      if (ev.kind === 'bingo') return { text: g.winners.length >= g.slots ? T.next_settle : T.next_continue };
      if (ev.kind === 'special' && ev.stage === 'show') return { text: T.next_continue };
      if (ev.stage === 'boss') return { text: T.next_boss };
      if (ev.kind === 'mini' && ev.stage === 'ready') return { text: T.next_start };
      if (ev.stage === 'pick') return { text: ev.picked.length >= ev.pickers.length ? T.next_continue : T.nextSkipPick };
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
    if (s.phase !== 'lobby') el['sl-all'].hidden = true; // 看全部的人只在大廳
    el['bar-back'].hidden = !s.canBack || s.phase === 'lobby';
    // 自動往下：按鈕後面跟著倒數，不用催主持人按（老闆 12/28）；暫停的時候才亮起來
    var left = s.holdLeft != null ? s.holdLeft : s.game && s.game.autoLeft;
    nextAt = left != null ? Date.now() + left : 0;
    var auto = nextAt;
    if (s.event && s.event.stage === 'teams') nextAt = deadline; // 分隊名單：時間到自動看說明，按鈕上也倒數（老闆 12/30）
    paintNextCount();
    // 固定秒數的畫面停不住，就不放這顆；開球中留著，不然每一球都會閃一下
    el['pause'].hidden = s.phase !== 'play' || !(auto || s.paused || !s.event || s.event.kind === 'draw');
    el['pause'].textContent = s.paused ? T.autoResume : T.autoPause;
    el['host-bar'].classList.toggle('is-cta', !!step.cta && !nextAt);
    el['host-bar'].classList.toggle('is-words', !step.off); // 按得下去就寫出下一步是什麼（老闆 12/23）
    // 頒獎結束：右下角按鈕不用了，左上角放「回首頁」（老闆 12/10）
    var over = s.phase === 'done' && s.game && s.game.reveal >= s.game.award.steps;
    el['host-bar'].classList.toggle('is-over', over || (s.phase === 'done' && s.game.award.auto)); // 自動揭曉，不用按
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
      dropCurtain();
      box.removeAttribute('data-key');
      el['stage-head'].textContent = '';
      return;
    }
    var playing = ev.kind === 'mini' && minis.isPlaying(ev);
    var key = playing ? minis.hostKey(ev) : ev.seq + '|' + ev.stage + '|' + mvKey(ev);
    if (box.getAttribute('data-key') === key) {
      if (playing) minis.hostUpdate(box, ev);
      var picked = box.querySelector('.ev-picked'); // 只換數字，不然結果會重翻一次
      if (picked && ev.picked) picked.textContent = ev.picked.length + ' / ' + ev.pickers.length;
      return;
    }
    // 開場：布幕拉上寫歡迎來到，拉開才畫底下的畫面。重新整理進來的不演
    if (ev.kind === 'intro') {
      if (welcomed !== ev.seq && ev.ago < 1500) { welcomed = ev.seq; welcome(); }
      if (Date.now() < curtainShut) return;
    } else dropCurtain();
    box.setAttribute('data-key', key);
    box.replaceChildren();
    box.className = 'ye-event ev-' + ev.kind + ' st-' + ev.stage + (ev.type ? ' t-' + ev.type : '');
    if (ev.kind === 'intro') box.append(node('h2', 'ev-title', T.introTitle), introSteps(s));
    else if (ev.kind === 'prizes') stageGifts(box, s, ev);
    else if (ev.kind === 'rules') box.append(node('h2', 'ev-title', T.rulesSpecialsTitle), specialSteps());
    else if (ev.kind === 'deal') hostDeal(box, ev, s);
    else if (ev.kind === 'bingo') { /* 大螢幕在 renderClaims 的橫幅上貼名次，不另開一頁（老闆 12/23） */ }
    else if (ev.kind === 'special') hostSpecial(box, ev, s);
    else if (ev.kind === 'versus') hostVersus(box, ev);
    else hostMini(box, ev, s);
    paintHead(box);
  }
  // 這個畫面的標題（關卡名稱、第幾回合）搬到最上面那一列，原本的位置藏起來
  function paintHead(box) {
    var src = box.querySelector(':scope > .ev-chip, :scope > .ev-title:not(.ev-bingo-title), .mg-host > .mg-round');
    var text = src ? src.textContent : '';
    if (el['stage-head'].textContent !== text) el['stage-head'].textContent = text;
    box.classList.toggle('has-head', !!text);
  }


  /*
   * 開場（老闆 12/23，跟摸彩券作戰同一套）：紅布幕寫「歡迎來到 賓果大亂鬥」→ 拉開介紹怎麼玩，一次演一步
   */
  var WELCOME_MS = 3800; // 布幕從拉上到拉開（手機也照這個時間等）；room.js 的 INTRO_MS 要一致
  var INTRO_STEP_MS = 4000;
  var introFrom = 0, welcomed = 0;
  function introSteps(s) {
    var list = T.steps_bingo.slice(0, s.settings.mode === 'special' ? 5 : 4).map(function (x) { return fill(x, { n: s.settings.lines }); });
    var ms = list.length * INTRO_STEP_MS;
    return minis.steps({ type: 'bingo', list: list, ms: ms, left: ms - (Date.now() - introFrom) });
  }
  function welcome() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var text = node('div', 'ye-curtain-text is-welcome');
    text.append(node('small', '', T.welcome), node('b', '', T.navTitle));
    pullCurtain(text, WELCOME_MS - CURTAIN_CLOSE);
    curtainShut = Date.now() + WELCOME_MS - 60; // 拉開的那一刻才畫，第一步的動畫才看得到
    curtainTimers.push(setTimeout(function () { render(); fanfare(); }, WELCOME_MS));
  }

  var GIFT_COLORS = ['#e2483d', '#2f6fe0', '#2f9e5b', '#8a5bd0', '#e08a00'];
  function giftBox(color) {
    var shape = '<path d="M20 54h80v54H20z" fill="' + color + '"/><path d="M51 54h18v54H51z" fill="#ffc628"/><g class="ye-gift-lid"><path d="M12 36h96v20H12z" fill="' + color + '"/><path d="M51 36h18v20H51z" fill="#ffc628"/><path d="M60 35C44 8 22 14 30 27c5 8 18 8 30 8zM60 35C76 8 98 14 90 27c-5 8-18 8-30 8z" fill="#ffc628"/></g>';
    return '<svg class="ye-gift-art" viewBox="0 0 120 120" stroke-linejoin="round" aria-hidden="true"><g class="is-edge" stroke="#fff" stroke-width="15">' + shape + '</g><g stroke="#22222c" stroke-width="4">' + shape + '</g></svg>';
  }
  /*
   * 左邊聚光燈一次介紹一個獎（從小獎到頭獎），介紹完排進右邊的清單，頭獎最後留在左邊。
   * 獎項最多 8 個、名稱最多 24 個字：字級照字數和個數縮，長的會換行（老闆 12/23）
   */
  var CROWN = '<svg class="ye-crown" viewBox="0 0 64 44" aria-hidden="true"><path d="M6 38 3 10l15 11L32 4l14 17 15-11-3 28z" fill="#ffc628" stroke="#22222c" stroke-width="4" stroke-linejoin="round"/></svg>';
  function stageGifts(box, s, ev) {
    var prizes = s.settings.prizes;
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var gap = Math.min(1500, 7600 / prizes.length); // 全部要在 9 秒內演完，手機才不會先公布
    var wrap = node('div', 'ye-show' + (prizes.length > 1 ? '' : ' is-one'));
    var spot = node('div', 'ye-spot');
    var list = node('ol', 'ye-lineup');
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
      var one = node('div', 'ye-spot-in' + (p.name.length > 16 ? ' is-xl' : p.name.length > 8 ? ' is-long' : p.name.length > 4 ? ' is-mid' : '') + (tier ? '' : ' is-top'));
      one.innerHTML = '<div class="ye-spot-art">' + giftBox(GIFT_COLORS[tier % GIFT_COLORS.length]) + (tier ? '' : CROWN) + '</div>';
      one.append(node('b', '', p.name), node('span', 'ye-spot-n', t('prizeSeats', { n: p.count })));
      spot.replaceChildren(node('i', 'ye-rays'), one);
      popSound();
      if (tier) return setTimeout(show, gap, tier - 1);
      wrap.classList.add('is-done');
      burst(90);
      fanfare();
      send({ t: 'shown', key: s.key });
    };
    wrap.append(spot);
    if (prizes.length > 1) wrap.append(list);
    box.append(node('h2', 'ev-title', T.giftsTitle), wrap);
    if (still) { rows.forEach(function (li) { if (li) li.classList.add('is-in'); }); setTimeout(show, 0, 0); }
    else setTimeout(show, 400, prizes.length - 1);
  }


  var CURTAIN_CLOSE = 600, curtainShut = 0, curtainEl = null, curtainTimers = [];
  function dropCurtain() {
    curtainTimers.forEach(clearTimeout);
    curtainTimers = [];
    curtainShut = 0;
    if (curtainEl) curtainEl.remove();
    curtainEl = null;
  }
  // 拉上布幕、停 hold 毫秒、再拉開。拉滿時重畫底下（curtainShut 之前 renderStage 不會換畫面）
  function pullCurtain(text, hold) {
    dropCurtain();
    curtainEl = node('div', 'ye-curtain');
    curtainEl.append(node('i', 'is-left'), node('i', 'is-right'), text);
    document.body.append(curtainEl);
    curtainShut = Date.now() + CURTAIN_CLOSE;
    sfx(function (at) { noise(at, 0.12, 0.5, 900); });
    curtainTimers = [
      setTimeout(render, CURTAIN_CLOSE + 20),
      setTimeout(function () {
        curtainEl.classList.add('is-open');
        sfx(function (at) { noise(at, 0.12, 0.5, 900); });
        setTimeout(popSound, 450);
      }, CURTAIN_CLOSE + hold),
      setTimeout(dropCurtain, CURTAIN_CLOSE * 2 + hold),
    ];
  }


  function specialBall(type, cls) {
    var b = node('span', 'ye-ball is-special' + (type !== 'lucky' ? ' is-dark' : '') + (cls ? ' ' + cls : ''));
    b.style.setProperty('--c', BALL_COLOR[type]);
    b.append(node('span', '', t('spShort_' + type)));
    return b;
  }

  // 特殊球介紹：跟小遊戲的說明同一套，一次演一顆，演完自動接獎品（老闆 12/23）。句子下面的小字是總說明
  var SPECIAL_STEP_MS = 4000, rulesFrom = 0; // room.js 的 RULES_MS 要一致
  function specialSteps() {
    var ms = SPECIAL_TYPES.length * SPECIAL_STEP_MS;
    return minis.steps({ type: 'specials', list: SPECIAL_TYPES.map(function (x) { return t('spDesc_' + x); }), note: T.rulesSpecialsSub, ms: ms, left: ms - (Date.now() - rulesFrom) });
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
    if (me) list = list.slice().sort(function (a, b) { return (b.id === me.id) - (a.id === me.id); }); // 自己排最前面，不會被截掉
    list.slice(0, TOP_ROWS).forEach(function (a, i) {
      var li = node('li', 'ev-award');
      li.style.animationDelay = i * 0.35 + 's';
      li.append(node('span', 'ev-prize', a.place ? t('bingoPlace', { n: a.place }) : T.bingoNoPrize), who(a.id, list.length > 3 ? 56 : 88));
      ul.append(li);
    });
    if (list.length > TOP_ROWS) ul.append(node('li', 'ye-more', t('miniMoreRows', { n: list.length - TOP_ROWS })));
    box.append(ul, node('h2', 'ev-title ev-bingo-title', T.bingoShout), node('p', 'ev-sub', T.bingoKeep));
  }

  // 同時賓果要 PK 之前（老闆 12/30）：先說誰賓果了、為什麼要比，手機分「你要玩」「你不用玩」
  function hostVersus(box, ev) {
    var row = someWho(node('div', 'ev-duelers ye-versus'), ev.ids, ev.ids.length > 6 ? 56 : 88, MAX.faces);
    box.append(node('h2', 'ev-title', t('versusTitle', { n: ev.ids.length })), row, node('p', 'ye-ask', T.versusWhy), node('p', 'ev-sub', T.versusOthers));
    fanfare();
  }
  function playerVersus(box, ev) {
    var mine = ev.ids.indexOf(me.id) >= 0;
    box.append(node('p', 'ev-chip', t('versusTitle', { n: ev.ids.length })), node('p', 'ev-big-line', mine ? T.versusYou : T.versusWatch), node('p', 'hint', mine ? T.versusWhy : T.versusKeep));
    if (mine && navigator.vibrate) navigator.vibrate([60, 40, 60]);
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
    if (ev.type === 'swap') {
      if (info.none) box.append(node('p', 'ev-result', T.swapNone));
      else if (info.ids.length === 2) box.append(tNode('p', 'ev-result', 'swapDone', { a: { id: info.ids[0] }, b: { id: info.ids[1] } }));
      else {
        // 圍成一圈傳卡：A → B → C → 回到 A（老闆 12/23）
        var ring = node('div', 'ye-ringswap' + (info.ids.length > 6 ? ' is-many' : ''));
        info.ids.forEach(function (id, i) {
          var one = node('span', 'ye-pass');
          one.style.animationDelay = i * 0.12 + 's';
          one.append(who(id, info.ids.length > 6 ? 48 : 60), node('i', '', i === info.ids.length - 1 ? '↩' : '→'));
          ring.append(one);
        });
        box.append(node('p', 'ev-result', t('swapRing', { n: info.ids.length })));
        if (!phone) box.append(ring); // 手機放名單會把卡片擠下去，只說自己拿到誰的
      }
    }
    if (ev.type === 'shuffle' && ev.stage !== 'spin') box.append(node('p', 'ev-result', phone ? T.shufflePhone : T.shuffleDone));
    if (ev.type === 'rescue' && info.ids) {
      box.append(node('p', 'ev-result', T.rescueWho));
      box.append(someWho(node('div', 'ev-duelers'), info.ids, 48, phone ? TOP_ROWS : MAX.faces));
    }
    if (ev.type === 'nearbomb') {
      box.append(node('p', 'ev-result', info.none ? T.nearbombNone : t('nearbombHit', { n: info.hits.length })));
      if (info.hits) {
        box.append(someWho(node('div', 'ev-duelers'), info.hits.map(function (h) { return h.id; }), 48, phone ? TOP_ROWS : MAX.faces));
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
    p.append(node('span', 'ev-picked', ev.picked.length + ' / ' + ev.pickers.length), countdownNode());
    box.append(p);
  }

  /*
   * 結算（老闆 12/23，跟摸彩券作戰的照名次頒獎同一套）：前三位一人一格站上頒獎台，第四位以後一個獎一排；
   * 一開始先停在最下面公布沒得獎的人的排名，再從最小的獎自動往上揭曉（節奏在 room.js 的 award），
   * 一路往上捲，最後停在最上面的頒獎台
   */
  var awardOn = false, awardScroll = 0, awardRoll = 0;
  function awardCurtain(s) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var text = node('div', 'ye-curtain-text is-welcome');
    if (s.game.winners.length >= s.game.slots) text.append(node('small', '', T.awardGone)); // 球開完了獎還有剩，就不說都送完了
    text.append(node('b', '', T.awardShow));
    pullCurtain(text, WELCOME_MS - CURTAIN_CLOSE);
    fanfare();
  }
  function renderResult(s) {
    var box = el['result'];
    var g = s.game;
    var plan = g.award;
    var open = g.reveal;
    var key = open + '|' + g.winners.length;
    if (box.getAttribute('data-key') === key) return;
    var firstPaint = !box.getAttribute('data-key');
    box.setAttribute('data-key', key);
    clearTimeout(awardScroll);
    cancelAnimationFrame(awardRoll);
    var was = box.scrollTop;
    box.replaceChildren();
    var all = open >= plan.steps;
    var prizes = s.settings.prizes;
    var hasLines = plan.lines.length > 0;
    var restList = restRanking(s);
    box.classList.toggle('has-below', restList.length > 0 || hasLines);
    box.classList.toggle('has-lines', hasLines);
    var vh = window.innerHeight / 100;
    // 頭像照實際大小畫（不用 CSS 縮放），線條才會一樣粗（老闆 12/10）
    var person = function (w, px) {
      var cell = node('span', 'rs-who');
      var av = avatarSvg(w.avatar, px, w.nickname);
      av.style.setProperty('--av', px + 'px');
      av.style.width = av.style.height = px + 'px';
      cell.append(av, node('b', '', w.nickname));
      return cell;
    };
    box.append(node('h2', 'ev-title', all ? T.resultDone : T.resultTitle));
    var podium = node('div', 'rs-podium');
    [1, 0, 2].forEach(function (i) {
      if (i >= plan.top.length) return;
      var at = plan.steps - i; // 第幾步揭曉
      var col = node('div', 'rs-col rs-p' + (i + 1) + (open >= at ? ' is-open' : '') + (open === at ? ' is-new' : open === at - 1 ? ' is-next' : ''));
      var people = node('div', 'rs-people');
      var w = g.winners.filter(function (x) { return x.place === i + 1; })[0];
      if (open >= at && w) people.append(person(w, Math.round((hasLines ? (i ? 9 : 12) : i ? 12 : 17) * vh)));
      else people.append(node('span', 'rs-q', '?'));
      var block = node('div', 'rs-block');
      // 獎項名稱是主持人自己打的（最多 16 字）：長的字縮小，放不下就在名稱裡換行
      var pn = prizes[plan.top[i]].name;
      block.classList.toggle('is-long', pn.length > 5);
      block.classList.toggle('is-xlong', pn.length > 10);
      block.append(node('span', 'rs-rank', String(i + 1)), node('span', 'rs-name', pn));
      col.append(people, block);
      podium.append(col);
    });
    box.append(podium);
    var newLine = null, ul = null;
    if (hasLines) {
      ul = node('ul', 'rs-lines');
      plan.lines.forEach(function (tier, k) {
        var at = plan.lines.length - k;
        var li = node('li', 'rs-line' + (open >= at ? ' is-open' : '') + (open === at ? ' is-new' : open === at - 1 ? ' is-next' : ''));
        var people = node('div', 'rs-people');
        if (open < at) people.append(node('span', 'rs-q', '?'));
        else {
          var got = g.winners.filter(function (w) { return w.place > 3 && w.tier === tier; });
          var c = got.length;
          people.classList.toggle('is-chips', c > 6);
          people.classList.toggle('is-crowd', c > 12);
          var gap = Math.min(350, 2000 / c); // game.js 的 awardGap 要一致
          got.forEach(function (w, i) {
            var cell = person(w, c > 12 ? 30 : c > 6 ? 36 : 44);
            cell.prepend(node('i', '', String(w.place)));
            // 同一排從後面的名次開始，一個一個跳出來
            if (open === at) {
              cell.style.animationDelay = 300 + (c - 1 - i) * gap + 'ms';
              setTimeout(function () { if (cell.isConnected) popSound(); }, 300 + (c - 1 - i) * gap);
            } else cell.style.animation = 'none';
            people.append(cell);
          });
        }
        if (open === at) newLine = li;
        li.append(node('span', 'rs-name', prizes[tier].name), people);
        ul.append(li);
      });
      box.append(ul);
    }
    if (open && plan.auto) {
      var top = open > plan.lines.length;
      setTimeout(function () { burst(all ? 130 : top ? 70 : 30); }, 250);
      if (top) fanfare();
    }
    // 台下的人：名次接在得獎的人後面，寫蓋了幾格（老闆 12/10）
    if (restList.length) {
      if (hasLines) podium.style.setProperty('margin-top', getComputedStyle(podium).marginTop, 'important'); // 下面多了排名，頒獎台不要跟著往上跳
      var ol = node('ol', 'rs-rest' + (open ? ' is-still' : '') + (restList.length > 60 ? ' is-dense' : ''));
      restList.slice(0, 500).forEach(function (r) {
        var row = node('li', 'rs-rest-row');
        row.append(node('span', 'rs-rest-place', String(r.rank)), who(r.p.id, restList.length > 60 ? 28 : 40), node('span', 'rs-rest-n', t('markedTag', { n: r.p.marked })));
        ol.append(row);
      });
      box.append(node('p', 'rs-rest-title', T.resultRestTitle), ol);
    }
    // 其他人的排名看完，慢慢往上滾到最小的獎；每揭曉完一個就先慢慢滾到下一個，到了才揭曉，最後停在最上面（老闆 12/23）
    var y = function (n) { return n.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop; };
    var room = box.clientHeight - 40;
    var max = ul ? Math.max(0, y(ul.lastChild) + ul.lastChild.offsetHeight - room) : 0;
    var spot = function (step) { // 第幾步揭曉的東西在哪
      if (step < 1) return max;
      var li = ul && ul.children[plan.lines.length - step];
      return li ? Math.max(0, Math.min(max, y(li) + li.offsetHeight / 2 - room / 2)) : 0;
    };
    var next = open < plan.steps ? spot(open + 1) : 0;
    if (!open) {
      var rollMs = Math.max(6000, (plan.openMs || 0) - 5200); // 人越多滾越久，game.js 的 awardOpenMs 決定
      var wait = (plan.openMs || 0) - (plan.ago || 0) - rollMs - 400;
      box.scrollTop = wait > 0 ? box.scrollHeight : next;
      awardScroll = setTimeout(rollTo, Math.max(0, wait), box, next, rollMs);
    } else {
      var here = spot(open);
      box.scrollTop = firstPaint ? here : was; // 每次整塊重畫，先回到剛剛的位置
      if (newLine) box.scrollTop = Math.max(box.scrollTop, Math.min(max, y(newLine) + newLine.offsetHeight - room)); // 人多、這一排變高了：讓它整排看得到
      next = Math.min(next, box.scrollTop); // 只往上滾，不往下退
      var count = newLine ? newLine.querySelectorAll('.rs-who').length : 1;
      var shown = 1100 + (count - 1) * Math.min(350, 2000 / count); // game.js 的 awardShowMs 要一致
      awardScroll = setTimeout(rollTo, shown, box, next, Math.max(800, plan.holdMs - 300));
    }
  }
  // 慢慢滾：瀏覽器內建的平滑捲動太快，像用跳的
  function rollTo(box, to, ms) {
    var from = box.scrollTop, start = 0;
    if (Math.abs(from - to) < 3) return;
    var step = function (now) {
      if (!start) start = now;
      var k = Math.min(1, (now - start) / ms);
      box.scrollTop = from + (to - from) * (k < 0.2 ? k * k * 3.125 : k > 0.8 ? 1 - (1 - k) * (1 - k) * 3.125 : (k - 0.1) * 1.25); // 頭尾緩一下，中間等速
      if (k < 1) awardRoll = requestAnimationFrame(step);
    };
    awardRoll = requestAnimationFrame(step);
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
    var wrap = node('div', 'ye-standings');
    // 一個得獎的人一行：左邊獎項、右邊玩家；自己那行才標黃（老闆 12/10：頭獎標黃會以為是自己）
    g.winners.filter(function (w) { return w.tier != null; }).sort(function (a, b) { return a.place - b.place; }).forEach(function (w) {
      var row = node('div', 'ye-st-row' + (me && w.id === me.id ? ' is-me' : ''));
      row.append(node('b', 'ye-st-name', prizes[w.tier].name), who(w.id, 36));
      wrap.append(row);
    });
    if (g.reveal > 0 || !g.award.steps) { // 大螢幕一開始就公布了，手機跟著第一個獎一起出來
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

  // 小遊戲的說明：一次演一步，上面小字寫贏了可以拿什麼
  // 答對、選對的人可能很多：先說清楚最後是比快還是抽的（老闆 12/30）
  var QUIZ = ['joker', 'count', 'spot', 'math'];
  function winNote(ev) {
    if (ev.duel) return T.duelRule;
    return t(ev.type === 'minority' ? 'noteMinority' : QUIZ.indexOf(ev.type) >= 0 ? 'noteQuiz' : 'miniWinners', { n: ev.n });
  }
  function readySteps(ev) {
    return minis.steps(Object.assign({}, ev, { list: ev.type === 'tug' && Math.max.apply(null, Object.values(ev.teams || { a: 0 })) > 1 ? T.steps_tugBig : null, note: winNote(ev) }));
  }

  // 分隊的（拔河）說明之前：先看每一隊有誰
  function teamsOf(ev) {
    var out = [];
    ev.players.forEach(function (id) {
      var n = ev.teams[id];
      if (n != null) (out[n] = out[n] || []).push(id);
    });
    return out;
  }
  // 名單太長：只列前幾個，後面寫還有幾人
  function someWho(box, ids, size, most) {
    var max = Math.max(most || TOP_ROWS, 1);
    if (ids.length > 16) box.classList.add(ids.length > 36 ? 'is-crowd' : 'is-many');
    ids.slice(0, max).forEach(function (id) { box.append(who(id, size)); });
    if (ids.length > max) box.append(node('span', 'ye-more', t('miniMoreRows', { n: ids.length - max })));
    return box;
  }
  // 大房間分隊：大螢幕只看有哪幾隊、每隊幾人（拔河兩隊一組對上），自己是哪一隊看手機
  function stageTeamsBig(box, teams, ev) {
    var board = node('div', 'ye-bigteams' + (ev.type === 'tug' ? ' is-versus' : ''));
    teams.forEach(function (ids, k) {
      var card = node('section', 'ye-bigteam team' + k);
      card.append(node('b', '', T['team' + k]), node('span', '', t('teamCount', { n: ids.length })));
      board.append(card);
      if (ev.type === 'tug' && k % 2 === 0) board.append(node('i', 'ye-vs', 'VS'));
    });
    box.append(node('p', 'ev-chip', minis.title(ev.type)), node('h2', 'ye-ask', T.teamsPhone), board);
  }
  function stageTeams(box, ev) {
    var teams = teamsOf(ev);
    if (ev.players.length > MAX.teams) return stageTeamsBig(box, teams, ev);
    var crowd = ev.players.length > BIG_ROOM;
    var most = Math.max.apply(null, teams.map(function (x) { return x.length; }));
    var inner = (teams.length === 2 && most > 7) || most > 10 ? 2 : 1;
    var board = node('div', 'ye-teams is-list' + (crowd ? ' is-crowd' : '') + (ev.type === 'tug' && teams.length > 2 ? ' is-pairs' : ''));
    board.style.setProperty('--teams', teams.length);
    board.style.setProperty('--inner', inner);
    board.style.setProperty('--rows', Math.ceil(most / inner));
    box.append(node('p', 'ev-chip', minis.title(ev.type)), node('h2', 'ye-ask', T.teamsTitle), board);
    var row = function (id) {
      var li = node('li', 'ev-rank-row');
      li.style.animation = 'none';
      li.append(who(id, 28));
      return li;
    };
    teams.forEach(function (ids, k) {
      var part = node('section', 'ye-team team' + k);
      var head = node('p', 'ye-teamhead');
      head.append(node('b', '', T['team' + k]), node('span', '', t('teamCount', { n: ids.length })));
      var ol = node('ol', 'ev-rank');
      part.append(head, ol);
      board.append(part);
      ids.forEach(function (id, i) {
        var li = row(id);
        ol.append(li);
        if (crowd) return; // 人多就不翻牌
        var blank = row(id);
        blank.classList.add('is-blank');
        flap(li, [blank, row(anyOf(ev.players)), row(anyOf(ev.players))], 300 + i * Math.min(140, 1400 / most) + k * 70);
      });
    });
  }


  function hostMini(box, ev, s) {
    if (ev.stage === 'spin') {
      box.append(node('p', 'ev-chip', ev.duel ? T.duelSpin : T.miniSpin));
      if (ev.duel) {
        box.append(someWho(node('div', 'ev-duelers'), ev.players, 40, MAX.faces));
      }
      box.append(miniSlot(ev.type));
      return;
    }
    stopSpin();
    box.append(node('h2', 'ev-title', minis.title(ev.type)));
    if (ev.stage === 'ready') {
      box.append(readySteps(ev)); // 說明演完就開始，不用倒數（老闆 12/23）
      return;
    }
    if (ev.stage === 'teams') return stageTeams(box, ev);
    if (ev.stage === 'result' || ev.stage === 'pick' || ev.stage === 'done') return hostMiniResult(box, ev, s);
    minis.host(box, ev);
  }

  function scoreText(type, score) {
    if (score == null) return '';
    if (type === 'tap' || type === 'tug') return t('scoreTap', { n: score });
    if (type === 'react') return t('scoreReact', { n: score });
    if (type === 'seconds') return t('scoreSeconds', { n: (score / 1000).toFixed(2) });
    if (type === 'draw') return t('scoreDraw', { n: score });
    if (type === 'chicken') return t('scoreChicken', { n: (score / 1000).toFixed(2) });
    if (score.ms != null) return t('scoreMath', { n: (score.ms / 1000).toFixed(2) });
    return '';
  }

  // 出局的人顯示原因（有成績的照樣給成績，例如心算答錯、少數決選到多數那邊）
  function outText(type, score) {
    if (type === 'react' && score < 0) return T.outEarly;
    if (type === 'chicken') return score < 0 ? T.outNoHold : T.outBoom;
    if (score.pick != null) return T.outWrong;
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
    var wrap = node('div', 'ev-mvotes' + (spinning ? ' is-spin' : '') + (!spinning && ev.players.length > 12 ? ' is-small' : ''));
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

  /*
   * 小遊戲結果（老闆 12/23，跟摸彩券作戰同一套）：全部的人都列出來，像車站看板從最後一名往上翻，贏的人最後才停、標黃。
   * 翻完通知手機（shown），手機才說輸贏、才能選格子。
   */
  var RESULT_MS = 2500, TEAM_RESULT_MS = 4600;
  var rankShownSeq = -1;
  function resultRow(ev, r, place, size) {
    var li = node('li', 'ev-rank-row' + (place && r.out ? ' is-out' : ''));
    li.style.animation = 'none';
    var score = !place ? '' : r.out ? (r.score == null ? T.miniNoAnswer : outText(ev.type, r.score)) : ev.type === 'minority' && !r.win ? T.notDrawn : scoreText(ev.type, r.score);
    li.append(node('span', 'ev-place', place), who(r.id, size), node('span', 'ev-score', score));
    return li;
  }
  // 先放一張空白的，再翻過別人，最後停在自己
  function flipIn(li, ev, r, list, size, delay) {
    var blank = resultRow(ev, r, '', size);
    blank.classList.add('is-blank');
    flap(li, [blank, resultRow(ev, anyOf(list), '', size), resultRow(ev, anyOf(list), '', size)], delay);
  }
  function popRow(li, delay) {
    li.classList.add('is-wait');
    setTimeout(function () { li.classList.remove('is-wait'); if (li.isConnected) flapSound(); }, delay);
  }
  function hostMiniResult(box, ev, s) {
    if (ev.type === 'minority' && ev.votes && minorityReveal(box, ev)) return;
    var first = rankShownSeq !== ev.seq; // 同一場只演一次
    rankShownSeq = ev.seq;
    var list = ev.ranking.map(function (r, i) { return { id: r.id, score: r.score, win: !ev.duel && i < ev.n }; })
      .concat((ev.out || []).map(function (r) { return { id: r.id, score: r.score, out: true }; }))
      .filter(function (r) { return s.players.some(function (p) { return p.id === r.id; }); });
    var total = list.length;
    var wins = list.filter(function (r) { return r.win; }).length;
    var team = ev.teams && ev.ranking.length;
    if (first) setTimeout(function () { send({ t: 'shown', key: s.key }); }, team ? TEAM_RESULT_MS + (teamsOf(ev).length > 2 ? 900 : 0) : RESULT_MS);
    // 得獎的一定全部列出來（最多 38 人），後面照名次補到 40 人，剩下的看自己的手機（老闆 12/30）
    if (total > MAX.result && !team) list = list.slice(0, MAX.result);
    var n = list.length;
    if (team && total > BIG_ROOM) bigTeamResult(box, ev, list, first);
    else if (team) teamResult(box, ev, list, first);
    else {
      box.append(node('h2', 'ye-ask', ev.duel ? (ev.ranking.length ? T.duelRule : T.duelNobody) : !wins ? T.miniNoWinner : ev.type === 'minority' && ev.ranking.length > wins ? t('minorityDrawn', { m: ev.ranking.length, n: wins }) : t('miniWinners', { n: wins })));
      if (ev.duel && ev.ranking.length && ev.out.length > 1) box.append(node('p', 'ev-sub', T.duelOutRandom)); // 沒過關的人名次是抽的，要講（老闆 12/30）
      if (ev.type === 'math') box.append(node('p', 'ev-sub', ev.text + ' = ' + ev.options[ev.answer]));
      if (ev.type === 'chicken' && ev.fuse) box.append(node('p', 'ev-sub', T.chickenBoom + '　' + t('chickenFuse', { s: (ev.fuse / 1000).toFixed(2) })));
      var ol = node('ol', 'ev-rank' + (n > (ev.type === 'minority' ? 3 : 5) ? ' is-many' : '') + (n > 12 ? ' is-3' : '') + (n > 24 ? ' is-4' : '') + (total > BIG_ROOM ? ' is-wide' : ''));
      ol.style.setProperty('--rows', Math.ceil(n / (n > 24 ? 4 : 3)));
      box.append(ol);
      var gap = Math.min(160, 1500 / n); // 不管幾個人，都在差不多的時間內翻完
      var size = n > 24 ? 22 : n > 12 ? 28 : 36;
      list.forEach(function (r, i) {
        var li = resultRow(ev, r, r.out || (ev.type === 'minority' && !r.win) ? '—' : String(i + 1), size);
        if (r.win) li.classList.add('is-win');
        ol.append(li);
        if (first && total > BIG_ROOM && n > 24) popRow(li, 200 + (n - 1 - i) * gap); // 大房間翻牌會卡，直接一個一個亮出來
        else if (first) flipIn(li, ev, r, list, size, 200 + (n - 1 - i) * gap);
      });
      if (total > n) box.append(node('p', 'ye-morewin', t('miniMoreRows', { n: total - n })));
    }
    // 選格子跟看結果同一頁：左上角寫幾個人選好了＋倒數，時間到自動開下一球
    if (ev.stage === 'pick') hostPickStatus(box, ev);
    else if (ev.stage === 'done' || (ev.stage === 'result' && !ev.duel && !(ev.winners || []).length)) {
      var hold = node('p', 'ev-count ev-hold');
      hold.append(countdownNode());
      box.append(hold);
    }
  }

  // 傳燈、同拍的個人成績，越小越好
  function ownOf(ev) { return ev.type === 'relay' ? ev.react : ev.hits; }
  function teamScore(ev, r) {
    var own = ownOf(ev);
    if (ev.type === 'tug') return scoreText('tug', r.score || 0);
    if (own[r.id] == null || (ev.type === 'relay' && own[r.id] >= 2500)) return T.syncMissed; // 傳燈平均 2.5 秒＝每次都是系統幫傳
    if (ev.type === 'sync' && Math.abs(own[r.id]) < 5) return T.syncPerfect; // 不要寫「晚了 0.00 秒」
    return ev.type === 'relay' ? t('scoreMath', { n: (own[r.id] / 1000).toFixed(2) }) : t(own[r.id] < 0 ? 'syncEarly' : 'syncLate', { s: (Math.abs(own[r.id]) / 1000).toFixed(2) });
  }
  function teamRow(ev, say) {
    return function (r, place) {
      var li = node('li', 'ev-rank-row');
      li.style.animation = 'none';
      li.append(node('span', 'ev-place', place), who(r.id, 28), node('span', 'ev-score', place ? say(r) : ''));
      return li;
    };
  }

  /*
   * 大房間的分隊結果（老闆 12/30）：贏的隊各列前 3 名、寫還有幾人也能選；輸的隊只寫隊名和成績。
   * 拔河上下對齊是同一場；傳燈、同拍只有一隊贏，那隊列前 6 名。
   */
  function bigTeamResult(box, ev, list, first) {
    var tug = ev.type === 'tug';
    var place = {};
    ev.ranking.forEach(function (r, i) { place[r.id] = i; });
    var teams = teamsOf(ev).map(function (ids, id) {
      var own = ownOf(ev);
      var light = ev.lights && ev.lights[id];
      return {
        id: id,
        wins: list.filter(function (r) { return r.win && ev.teams[r.id] === id; }).sort(function (a, b) { return place[a.id] - place[b.id]; }),
        note: tug ? t('teamTaps', { n: ev.tug[id] }) : light && light.done != null ? t('relayDoneIn', { s: (light.done / 1000).toFixed(1) }) : light ? light.n + ' / ' + ev.goal : '',
        rank: light ? (light.done != null ? light.done : 1e9 - light.n) : tug ? 0 : ids.reduce(function (n, x) { return n + (own[x] == null ? 500 : Math.min(500, Math.abs(own[x]))); }, 0) / Math.max(1, ids.length),
      };
    });
    var won = teams.filter(function (x) { return x.wins.length; });
    if (!tug) teams.sort(function (a, b) { return b.wins.length - a.wins.length || a.rank - b.rank; });
    box.append(node('h2', 'ye-ask ye-teamwin' + (won.length === 1 ? ' team' + won[0].id : ''), won.length === 1 ? t('teamWin', { team: T['team' + won[0].id] }) : t('teamsWin', { n: won.length })),
      node('p', 'ev-sub', t('miniWinners', { n: list.filter(function (r) { return r.win; }).length })));
    var row = teamRow(ev, function (r) { return teamScore(ev, r); });
    var card = function (x, k, rows) {
      var part = node('section', 'ye-team team' + x.id + (x.wins.length ? ' is-won' : ' is-lost'));
      var head = node('p', 'ye-teamhead');
      head.append(node('b', '', (x.wins.length ? '🏆 ' : tug ? '' : t('relayPlace', { n: k + 1 }) + ' ') + T['team' + x.id]), node('span', '', x.note));
      part.append(head);
      if (!x.wins.length) return part;
      var shown = Math.min(rows, x.wins.length);
      var ol = node('ol', 'ev-rank' + (shown > 21 ? ' is-5' : shown > 12 ? ' is-4' : '') + (tug && teams.some(function (z) { return z.wins.length > 6; }) ? ' is-tight' : ''));
      var step = Math.min(350, 2100 / shown);
      part.append(ol);
      x.wins.slice(0, rows).forEach(function (r, i) {
        var li = row(r, String(i + 1));
        li.classList.add('is-win');
        ol.append(li);
        if (!first) return;
        if (shown > 12) return popRow(li, 900 + (shown - 1 - i) * step);
        var blank = row(r, '');
        blank.classList.add('is-blank');
        setTimeout(function () { if (li.isConnected) flap(li, [blank, row(anyOf(x.wins), ''), row(anyOf(x.wins), '')], 0); }, 900 + (shown - 1 - i) * step);
        li.classList.add('is-wait');
        setTimeout(function () { li.classList.remove('is-wait'); }, 900 + (shown - 1 - i) * step);
      });
      if (x.wins.length > rows) part.append(node('p', 'ye-morewin', t('moreWinners', { n: x.wins.length - rows })));
      return part;
    };
    var board = node('div', 'ye-bigresult' + (tug ? ' is-tug' : ''));
    if (tug) {
      board.style.setProperty('--n', teams.length / 2);
      for (var k = 0; k < teams.length; k += 2) {
        var pair = teams[k].wins.length ? [teams[k], teams[k + 1]] : [teams[k + 1], teams[k]];
        var col = node('div', 'ye-match');
        col.append(card(pair[0], 0, MAX.tug), card(pair[1], 1, 0));
        board.append(col);
      }
    } else teams.forEach(function (x, k) { board.append(card(x, k, MAX.result)); });
    box.append(board);
    if (first) fanfare();
  }

  /*
   * 分隊的（拔河、傳燈、同拍）：先公布哪隊贏，再一隊一區照成績排，贏的隊在最前面；贏的隊裡最前面幾個標黃。
   * 拔河看點幾下、傳燈看平均多快按、同拍看差多少；沒按的排最後
   */
  function teamResult(box, ev, list, first) {
    var own = ownOf(ev);
    var worth = function (r) { return ev.type === 'tug' ? -(r.score || 0) : own[r.id] == null ? 1e9 : Math.abs(own[r.id]); };
    var teams = teamsOf(ev).map(function (ids, id) {
      var rows = list.filter(function (r) { return ev.teams[r.id] === id; }).sort(function (a, b) { return worth(a) - worth(b); });
      var light = ev.lights && ev.lights[id];
      var rank = ev.type === 'tug' ? -ev.tug[id] : light ? (light.done != null ? light.done : 1e9 - light.n)
        : rows.reduce(function (n, r) { return n + Math.min(worth(r), 500); }, 0) / Math.max(1, rows.length);
      return { id: id, rows: rows, rank: rank, light: light };
    }).filter(function (x) { return x.rows.length; });
    var win = ev.teams[ev.ranking[0].id];
    teams.sort(function (a, b) { return (b.id === win) - (a.id === win) || a.rank - b.rank; });
    var most = Math.max.apply(null, teams.map(function (x) { return x.rows.length; }));
    var inner = teams.length === 2 && most > 7 ? 2 : 1;
    var board = node('div', 'ye-teams');
    board.style.setProperty('--teams', teams.length);
    board.style.setProperty('--inner', inner);
    board.style.setProperty('--rows', Math.ceil(most / inner));
    box.append(node('h2', 'ye-ask ye-teamwin team' + win, t('teamWin', { team: T['team' + win] })), node('p', 'ev-sub', t('miniWinners', { n: list.filter(function (r) { return r.win; }).length })), board);
    var say = function (r) { return teamScore(ev, r); };
    var row = teamRow(ev, say);
    var step = teams.length > 2 ? 800 : 1500;
    teams.forEach(function (x, k) {
      var part = node('section', 'ye-team team' + x.id);
      var head = node('p', 'ye-teamhead');
      head.append(node('b', '', (k ? '' : '🏆 ') + T['team' + x.id]));
      if (ev.type === 'tug') head.append(node('span', '', t('teamTaps', { n: ev.tug[x.id] })));
      if (x.light && x.light.done != null) head.append(node('span', '', t('relayDoneIn', { s: (x.light.done / 1000).toFixed(1) })));
      var ol = node('ol', 'ev-rank');
      if (teams.length > 2) part.append(node('b', 'ye-teamplace n' + (k + 1), t('relayPlace', { n: k + 1 })));
      part.append(head, ol);
      board.append(part);
      var gap = Math.min(130, 1100 / x.rows.length);
      x.rows.forEach(function (r, i) {
        var li = row(r, String(i + 1));
        if (r.win) li.classList.add('is-win');
        ol.append(li);
        if (!first) return;
        var blank = row(r, '');
        blank.classList.add('is-blank');
        flap(li, [blank, row(anyOf(x.rows), ''), row(anyOf(x.rows), '')], 1700 + k * step + (x.rows.length - 1 - i) * gap);
      });
    });
    if (first) fanfare();
  }

  function fanfare() {
    sfx(function (at) {
      [523, 659, 784, 1047].forEach(function (f, i) { tone('square', f, at + i * 0.12, 0.3, i === 3 ? 0.7 : 0.2, 3200); });
      noise(at + 0.36, 0.4, 0.28, 5000);
    });
  }

  // 選小遊戲用設計系統的拉霸（.slot，同真心話大冒險那台；老闆 12/09）：轉幾圈後停在這次的小遊戲
  var MINI_SLOT_MS = 3600;
  // 停在倒數第二圈：最後一圈留著墊在下面，不然抽到清單最後一個時下面是空的（老闆 12/23）
  function miniSlot(type) {
    var keys = MINIS;
    var loops = Math.max(3, Math.ceil(40 / keys.length) + 2);
    var box = node('div', 'slot ye-slotm is-spinning');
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
    var all = s.phase === 'done' && g.reveal >= g.award.steps;
    won.hidden = !place && s.phase !== 'done';
    if (won.hidden) return;
    var key = [s.phase, place, you && you.prize, all, g.reveal].join('|');
    if (won.getAttribute('data-key') === key) return;
    won.setAttribute('data-key', key);
    won.replaceChildren();
    if (you && you.prize) won.append(node('p', 't-caption', T.wonTitle), node('p', 'ye-won-prize', '🏆 ' + you.prize));
    else if (place && s.phase === 'done') won.append(node('p', 'ye-won-none', t('resultYouWait', { n: place })));
    else if (place) won.append(node('p', 'ye-won-prize', t('bingoYou', { n: place })), node('p', 'hint', T.bingoYouDesc));
    else won.append(node('p', 'ye-won-none', g.reveal > 0 || all ? T.doneNoPrize : T.resultWaitPhone));
    // 結束後手機也看得到頒獎結果（老闆 12/09）
    if (s.phase === 'done' && g.reveal > 0) won.append(phoneStandings(s));
  }

  /*
   * 洗牌球、交換球：手機上換掉的格子要看得出來（老闆 12/30：不然很像都沒動）——號碼翻個幾下才停，停了發亮一陣子
   */
  function rollCell(b, col) {
    var n = b.querySelector('.n');
    b.classList.remove('is-new');
    var done = function () {
      clearInterval(b.roll);
      b.roll = 0;
      n.textContent = String(b.to);
      b.classList.remove('is-rolling');
      b.classList.add('is-new');
      setTimeout(function () { b.classList.remove('is-new'); }, 4000);
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
    b.classList.add('is-rolling');
    var left = 8 + Math.floor(Math.random() * 10);
    b.roll = setInterval(function () {
      left -= 1;
      if (left <= 0) return done();
      n.textContent = String(col * 15 + 1 + Math.floor(Math.random() * 15));
    }, 90);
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
    var picking = you.pick === 'todo' && mayTell(s);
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
    var mixed = s.event && s.event.kind === 'special' && (s.event.type === 'shuffle' || s.event.type === 'swap');
    var rolled = 0;
    var callable = 0;
    Array.prototype.forEach.call(grid.children, function (b, i) {
      var n = card.nums[i];
      var m = card.marks[i];
      var was = b.to;
      b.to = n;
      if (mixed && was != null && was !== n && !b.roll) { rolled += 1; rollCell(b, i % 5); }
      else if (!b.roll) b.querySelector('.n').textContent = String(n);
      var can = m === 0 && !!called[n] && !you.place && s.phase === 'play';
      if (can) callable += 1;
      b.classList.toggle('is-marked', m === 1);
      b.classList.toggle('is-bombed', m === -1);
      b.classList.toggle('is-callable', can && !picking);
      b.classList.toggle('is-pickable', picking && m !== 1);
      b.setAttribute('aria-label', n + (m === 1 ? ' ✔' : m === -1 ? ' ' + T.bombedTag : ''));
    });
    if (rolled) {
      if (navigator.vibrate) navigator.vibrate([40, 40, 40, 40, 80]);
      setTimeout(function () { el['card'].scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 60); // 卡片在下面看不到的話捲過去
    }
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

  /*
   * 大螢幕公布完（ev.shown）手機才說結果，獎品亮相也是；大螢幕斷線的話等 9 秒自己說（老闆 12/23：手機不能先公布）
   */
  var waitKey = '', waitUntil = 0;
  function mayTell(s) {
    var ev = s.event;
    if (!ev || !(ev.kind === 'prizes' || (ev.kind === 'mini' && ['result', 'pick', 'done'].indexOf(ev.stage) >= 0))) return true;
    if (waitKey !== s.key) {
      waitKey = s.key;
      waitUntil = Date.now() + 9000;
      setTimeout(render, 9050);
    }
    return ev.shown || Date.now() >= waitUntil;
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
    var playing = ev.kind === 'mini' && minis.isPlaying(ev) && !!(you && you.mini);
    // 大螢幕的布幕還沒拉開：手機先寫歡迎來到
    var greet = ev.kind === 'intro' && Date.now() < introFrom;
    if (greet) setTimeout(render, introFrom - Date.now() + 30);
    var tell = mayTell(s);
    var key = playing ? minis.phoneKey(ev) : ev.seq + '|' + ev.stage + '|' + JSON.stringify(you && you.mini) + '|' + (you && you.pick) + '|' + greet + tell;
    box.hidden = false;
    if (box.getAttribute('data-key') === key) {
      if (playing) minis.phoneUpdate(box, ev);
      return;
    }
    box.setAttribute('data-key', key);
    box.replaceChildren();
    box.className = 'panel ye-pevent ev-' + ev.kind + ' st-' + ev.stage + (ev.type ? ' t-' + ev.type : '');
    // 獎品、玩法、發卡、誰賓果、特殊球：跟大螢幕同一套畫面（縮小版），不要只有幾行字（老闆 12/09）
    if (ev.kind === 'mini') { box.classList.add('is-phone'); return playerMini(box, ev, tell); }
    box.classList.add('ye-event', 'is-phone');
    if (greet) return box.append(node('p', 'ev-line', T.welcome), node('p', 'ye-hello', T.navTitle), node('p', 'ev-line', T.phoneWatch));
    if (ev.kind === 'intro') return box.append(node('p', 'ev-chip', T.introTitle), node('p', 'ev-big-line', T.phoneWatch)); // 說明只在大螢幕演，手機不放（老闆 12/23）
    if (ev.kind === 'prizes') {
      box.append(node('p', 'ev-chip', T.giftsTitle));
      if (!tell) return box.append(node('p', 'ev-big-line', T.phoneWatch));
      var gifts = node('ul', 'ye-gift-list');
      s.settings.prizes.forEach(function (p) {
        var li = node('li');
        li.append(node('b', '', p.name), node('span', '', t('prizeSeats', { n: p.count })));
        gifts.append(li);
      });
      return box.append(gifts);
    }
    if (ev.kind === 'rules') return box.append(node('p', 'ev-chip', T.rulesSpecialsTitle), node('p', 'ev-big-line', T.phoneWatch));
    if (ev.kind === 'deal') return hostDeal(box, ev, s, true);
    if (ev.kind === 'bingo') return hostBingo(box, ev);
    if (ev.kind === 'versus') return playerVersus(box, ev);
    if (ev.kind === 'special') return playerSpecial(box, ev, s);
    return playerMini(box, ev);
  }

  function playerSpecial(box, ev, s) {
    hostSpecial(box, ev, s, true);
    if (ev.stage === 'spin') return;
    var info = ev.info || {};
    if (ev.type === 'bomb' && info.id === me.id) box.append(node('p', 'ev-big-line', t('bombYou', { n: info.n })));
    var at = ev.type === 'swap' && info.ids ? info.ids.indexOf(me.id) : -1;
    if (at >= 0) box.append(tNode('p', 'ev-big-line', 'swapYou', { name: { id: info.ids[(at + info.ids.length - 1) % info.ids.length] } }));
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

  function chickenLine(v, fuse) {
    var sec = function (ms) { return (ms / 1000).toFixed(2); };
    if (v < 0) return T.chickenNotHeld;
    if (v < fuse) return t('chickenReleased', { s: sec(v) });
    if (v >= 60000) return T.chickenYouBurnt + ' ' + t('chickenFuse', { s: sec(fuse) }); // 到最後都沒放
    return T.chickenYouBurnt + ' ' + t('chickenLate', { s: sec(v), f: sec(fuse) });
  }

  // 這場沒他的事：同時賓果的 PK 要講清楚，不是壞掉（老闆 12/30）
  function notPlaying(box, ev) {
    if (!ev.duel) return box.append(node('p', 'hint', T.miniNotIn));
    box.append(node('p', 'ev-big-line', T.versusWatch), node('p', 'hint', T.versusKeep));
  }

  function playerMini(box, ev, tell) {
    var inIt = !!(you && you.mini);
    if (ev.stage === 'spin') {
      box.append(node('p', 'ev-chip', ev.duel ? T.duelSpin : T.miniSpin));
      if (!inIt) notPlaying(box, ev);
      return;
    }
    box.append(node('p', 'ev-chip', minis.title(ev.type)));
    if (!inIt) {
      notPlaying(box, ev);
      return;
    }
    if (ev.stage === 'teams') {
      var team = ev.teams[me.id];
      var mates = node('div', 'ye-mates');
      someWho(mates, ev.players.filter(function (id) { return id !== me.id && ev.teams[id] === team; }), 28);
      box.append(minis.teamLine({ team: team }));
      if (mates.children.length) box.append(node('p', 'ev-line', T.teamMates), mates);
      return;
    }
    if (ev.stage === 'ready') {
      box.append(readySteps(ev));
      minis.phoneReady(box, ev);
      return; // 膽小鬼說明時還不用按，說明完才出現按鈕（老闆 12/10）
    }
    if (ev.stage === 'result' || ev.stage === 'pick' || ev.stage === 'done') {
      var mine = ev.ranking ? ev.ranking.map(function (r) { return r.id; }).indexOf(me.id) : -1;
      if (!tell) {
        // 最後一個抽的人一抽完就直接進公布，數字要在這裡先秀出來（老闆 12/10）
        if (ev.type === 'draw' && you.mini.score != null) box.append(node('p', 'ev-line', t(you.mini.auto ? 'drawAuto' : 'drawYours', { n: you.mini.score })));
        box.append(node('p', 'ev-big-line', T.phoneWatch));
        return;
      }
      var winner = ev.duel ? false : ev.winners && ev.winners.indexOf(me.id) >= 0;
      // 抽數字：沒按的人時間到系統幫抽，手機上公布抽到幾號（老闆 12/10）
      if (ev.type === 'draw' && you.mini.score != null) box.append(node('p', 'ev-line', t(you.mini.auto ? 'drawAuto' : 'drawYours', { n: you.mini.score })));
      if (ev.type === 'chicken' && you.mini.score != null) box.append(node('p', 'ev-line', chickenLine(you.mini.score, ev.fuse))); // 沒贏也要知道自己撐了幾秒（老闆 12/30）
      if (ev.duel) box.append(node('p', 'ev-big-line', mine >= 0 ? '#' + (mine + 1) : T.miniOut));
      if (ev.duel && mine < 0 && ev.out.length > 1) box.append(node('p', 'hint', ev.ranking.length ? T.duelOutRandom : T.duelNobody));
      else box.append(node('p', 'ev-big-line', winner ? T.miniYouWin : mine >= 0 && ev.type === 'minority' ? T.youNotDrawn : mine >= 0 && QUIZ.indexOf(ev.type) >= 0 ? T.youTooSlow : T.miniYouLose));
      if (winner && ev.stage === 'result') box.append(node('p', 'hint', T.miniPickSoon));
      if (ev.stage === 'pick') playerPick(box);
      return;
    }
    minis.phone(box, ev);
  }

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

  // 每 200ms：倒數、自動喊賓果、小遊戲（碼錶、拔河分批送、狂點時間到交卷）
  function tick() {
    document.querySelectorAll('[data-countdown]').forEach(paintRing);
    if (autoBingoAt) updateBingoButton();
    if (me) minis.tick();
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

  function goNext() {
    if (!lastState || el['next'].disabled || (curtainEl && !curtainEl.classList.contains('is-open'))) return; // 布幕拉上時按空白鍵不算
    if (lastState.phase === 'lobby') return el['start-game'].click();
    send({ t: 'next', key: lastState.key });
  }

  function bindRoom() {
    el['start-game'].addEventListener('click', function () {
      track('yearend_bingo_game_started', { player_count: lastState.players.length, prizes: prizeTotal(lastState.settings.prizes), mode: lastState.settings.mode, lines: lastState.settings.lines });
      send({ t: 'startGame' });
      requestWakeLock();
    });
    el['bar-back'].addEventListener('click', function () { send({ t: 'back' }); });
    el['next'].addEventListener('click', goNext);
    el['pause'].addEventListener('click', function () {
      this.blur(); // 不然接著按空白鍵會變成再按一次這顆
      send({ t: 'pause', on: !lastState.paused });
    });
    el['sl-all'].addEventListener('click', function () {
      lobbyAll = !lobbyAll;
      this.blur();
      el['sl-grid'].replaceChildren(); // 照加入的順序重排
      renderLobbyPeople(lastState);
    });
    el['side-toggle'].addEventListener('click', function () {
      sideOpen = !sideOpen;
      this.blur(); // 不然接著按空白鍵會變成再按一次這顆
      render();
    });
    // 大螢幕：空白鍵、Enter 也可以按下一步（在輸入框裡打字時不算）
    document.addEventListener('keydown', function (e) {
      if (!me || !me.host || currentView !== 'room' || !lastState || lastState.phase === 'lobby') return;
      if (e.key !== ' ' && e.key !== 'Enter') return;
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      goNext();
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
    minis.reset();
    renderedQrUrl = null;
    joinReported = false;
    document.body.classList.remove('ye-hostmode', 'ps-screen', 'ye-noside');
    dropCurtain();
    nearKnown = null;
    leaveHostLook();
    slSeen = {};
    showView('home');
  }

  // 放在最後：上面的 var 都賦值完才開始
  init();
})();
