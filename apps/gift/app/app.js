/*
 * 交換禮物拍賣會（房間版）的客戶端。純瀏覽器 script，沒有 bundler，架構照數字默契排排站（apps/lineup/app/app.js，那邊照搶答）：
 * 文案由 build.js 內嵌成 window.T，語言/路徑由 window.GIFT 帶進來；房號放在 ?room=XXXX（QR code 掃進來就是這個網址）。
 * 主畫面是 ?room=XXXX&screen=1：只看不按，不用暱稱、不在名單裡（老闆 11/27：要有主畫面，也要支援只有手機）。
 *
 * 伺服器每次送 state 都附上 you（只給這支手機的）：自己剩多少錢、是不是最高、是不是同價、這一輪拿到了沒。
 * **共用的 state 沒有誰出價最高**（老闆 11/27：大家用手機出價比較有隱藏感，大螢幕只看到出到多少）。
 * 倒數用 state.endsAt＋serverNow 校正的時鐘自己算（tick），不等伺服器。
 */
(function () {
  'use strict';

  var T = window.T;
  var LANG = window.GIFT.lang;
  var BASE = window.GIFT.base;
  var API_ORIGIN = location.origin === window.GIFT.siteOrigin ? window.GIFT.workerOrigin : location.origin;

  var CLIENT_KEY = 'woohop-gift-client';
  var ROOM_KEY_PREFIX = 'woohop-gift-room-';
  var PROFILE_KEY = 'web100-profile'; // 暱稱與頭像跟系列其他遊戲共用同一份
  var CODE_RE = /^[A-Z0-9]{4}$/;
  var RECONNECT_MIN_MS = 500;
  var RECONNECT_MAX_MS = 8000;

  var socket = null;
  var reconnectTimer = null;
  var reconnectDelay = RECONNECT_MIN_MS;
  var giveUp = false;
  var roomCode = null;
  var me = null; // { id, host, nickname }
  var lastState = null;
  var you = null; // 只給這支手機的：{ bidder, money, won, leading, tied }
  var maxPlayers = 20; // 開房時設的人數上限（3～40）
  var screenMode = false; // 主畫面（?screen=1）
  var clockOffset = 0; // 伺服器時間 − 這支手機的時間
  var lastPrice = -1;
  var pendingNickname = '';
  var currentView = null;
  var currentAvatar = 'initial';
  var renderedQrUrl = null;
  var joinReported = false;
  var justCreated = false; // 剛開房的主持人：填暱稱畫面換一句標題
  var wakeLock = null;

  var el = {};

  function init() {
    cacheElements();
    var profile = readProfile();
    currentAvatar = profile.avatar || 'initial';
    if (profile.nickname) el['nickname'].value = profile.nickname;
    renderAvatarPicker();
    bindHome();
    bindMaxPlayers();
    bindJoin();
    bindRoom();
    bindExit();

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
      'max-stepper', 'max-players-out', 'create-room', 'create-error', 'join-code', 'join-room', 'join-error',
      'join-title', 'avatar-picker', 'nickname', 'enter-room', 'nickname-error',
      'share-card', 'host-room-code', 'copy-link', 'share-link', 'qr-box',
      'settings-tag', 'screen-open', 'screen-copy', 'screen-count', 'screen-how', 'join-screen',
      'tags-mine', 'tags-count', 'tags-go', 'vote-panel', 'vote-options', 'vote-skip', 'vote-timer', 'vote-ring', 'vote-ring-arc', 'vote-ring-num', 'vote-status', 'vote-result', 'vote-host', 'vote-decide', 'vote-slot', 'vote-reel', 'vote-title', 'vote-desc', 'vote-round', 'vote-devil-tip', 'round-panel', 'round-chip', 'round-art', 'round-title', 'round-desc', 'round-tip', 'round-go', 'break-panel', 'break-art', 'break-you', 'break-list', 'break-go', 'ladder-panel', 'ladder', 'ladder-tally', 'tally-art', 'tally-title', 'tally-desc', 'tally-you', 'tally-list', 'ladder-title', 'ladder-desc', 'ladder-you', 'ladder-wait', 'ladder-go', 'tags-intro', 'lot-intro', 'lot-timer', 'lot-ring', 'lot-ring-arc', 'lot-ring-num', 'screen-lobby', 'sl-code', 'sl-qr', 'sl-settings', 'sl-title', 'sl-grid', 'screen-music', 'screen-later', 'tags-screen-tip', 'screen-players', 'sp-list', 'open-lot', 'gifts-panel', 'gifts-tag', 'gifts-timer', 'gifts-ring', 'gifts-ring-arc', 'gifts-ring-num', 'gifts-question', 'gifts-list',
      'player-count', 'player-list', 'mode-hint', 'host-plays-room', 'start-game', 'start-need',
      'settings-dialog', 'settings-done', 'host-bar', 'bar-back', 'bar-back-to', 'bar-next', 'bar-next-text', 'bar-need', 'settings-mode', 'settings-host-plays', 'sl-wait', 'music-hint', 'write-skip', 'tags-title', 'tags-desc', 'tags-host-hint', 'tags-wait', 'done-ring', 'stage-duel', 'duel-slot', 'duel-reel', 'duel-game', 'duel-picked', 'step-chip', 'swap-panel', 'swap-title', 'swap-desc', 'swap-wheel', 'swap-status', 'swap-spin', 'vote-next', 'vote-wait', 'vote-decide-box', 'duel-art', 'duel-cylinder',
      'stage', 'round-tag', 'lot-progress', 'lot-art', 'lot-name', 'lot-say', 'lot-price', 'lot-meta', 'lot-call',
      'reveal', 'reveal-who', 'reveal-line', 'reveal-next',
      'duel-panel', 'duel-who', 'duel-wheel', 'duel-rule', 'duel-stage', 'duel-actions', 'duel-winner', 'duel-force',
      'bid-panel', 'my-money', 'my-status', 'bid-buttons', 'retry-note', 'end-lot', 'next-lot',
      'top-spender', 'results-list', 'again',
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

  function showView(name) {
    ['home', 'join', 'room', 'error'].forEach(function (view) {
      el['view-' + view].hidden = view !== name;
    });
    var inRoom = name === 'room';
    document.body.setAttribute('data-game-mode', inRoom ? 'play' : 'browse');
    if (!inRoom) leaveScreenLook();
    var badge = document.getElementById('game-bar-badge');
    if (badge) {
      var host = inRoom && me && me.host;
      badge.textContent = inRoom ? (screenMode ? T.screenBadge : host ? T.hostBadge : T.playerBadge) : '';
      badge.classList.toggle('b-host', !!host);
      badge.classList.toggle('b-info', !host);
    }
    var gameTitle = document.querySelector('.game-bar .title');
    if (gameTitle) gameTitle.tabIndex = inRoom ? -1 : 0;
    if (name !== currentView) {
      currentView = name;
      window.trackPageView(BASE + '/' + LANG + '/' + name);
    }
  }

  /* ---------- 首頁：開房、加入 ---------- */

  function bindHome() {
    el['create-room'].addEventListener('click', createRoom);
    document.querySelectorAll('input[name="create-mode"]').forEach(function (i) {
      i.addEventListener('change', function () { document.getElementById('create-mode-hint').textContent = i.value === 'angelDevil' ? T.modeHintAngelDevil : T.modeHintNormal; });
    });
    el['join-room'].addEventListener('click', function () { joinByCode(false); });
    el['join-screen'].addEventListener('click', function () { location.replace(screenLink()); });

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

    if (navigator.share) {
      el['share-link'].hidden = false;
      el['share-link'].addEventListener('click', function () {
        navigator.share({ title: document.title, url: shareLink() }).catch(function () { /* 取消分享 */ });
      });
    }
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

  // 複製到剪貼簿：navigator.clipboard 只在 https／localhost 才有，區網 IP 測試時退回 execCommand（照偷渡畫家）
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
      area.setSelectionRange(0, text.length); // iOS 要這一行才選得到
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

  // 人數上限：設計系統的 .stepper（照數字默契排排站），3～40
  function bindMaxPlayers() {
    el['max-stepper'].addEventListener('click', function (event) {
      var button = event.target.closest('button[data-step]');
      if (!button) return;
      maxPlayers = Math.min(40, Math.max(3, maxPlayers + Number(button.dataset.step)));
      el['max-players-out'].textContent = String(maxPlayers);
      syncStepper();
    });
    syncStepper();
  }

  function syncStepper() {
    var buttons = el['max-stepper'].querySelectorAll('button[data-step]');
    buttons[0].disabled = maxPlayers <= 3;
    buttons[1].disabled = maxPlayers >= 40;
  }

  function createRoom() {
    hideFieldError(el['create-error']);
    var button = el['create-room'];
    button.disabled = true;
    button.textContent = T.creating;
    var bigScreen = isDesktop();
    var mode = (document.querySelector('input[name="create-mode"]:checked') || {}).value || 'normal';
    fetch(API_ORIGIN + BASE + '/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // 主持人預設一起玩；要不要出價進房間後從頂欄齒輪改（老闆 11/30）
      // 電腦、平板開房：這台直接當主畫面兼主持台（像 Kahoot，老闆 11/30），主持人要玩就用手機加入
      body: JSON.stringify({ hostId: bigScreen ? clientId() + '-screen' : clientId(), lang: LANG, maxPlayers: maxPlayers, hostPlays: true, hostScreen: bigScreen, mode: mode }),
    })
      .then(function (res) {
        if (!res.ok) throw new Error('create_failed');
        return res.json();
      })
      .then(function (data) {
        track('gift_room_created', { room_id: data.code, max_players: maxPlayers, host_screen: bigScreen, mode: mode });
        justCreated = true;
        screenMode = bigScreen;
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

  function joinByCode(asScreen) {
    var code = el['join-code'].value.trim().toUpperCase();
    if (!CODE_RE.test(code)) {
      showFieldError(el['join-error'], T.joinCodeInvalid);
      return;
    }
    screenMode = !!asScreen;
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
    if (screenMode) send({ t: 'hello', clientId: clientId() + '-screen', screen: true });
    else send({ t: 'hello', clientId: clientId(), nickname: pendingNickname, avatar: currentAvatar });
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
        if (!me.screen) writeStore(ROOM_KEY_PREFIX + roomCode, me.nickname);
        if (!joinReported) {
          joinReported = true;
          track(me.screen ? 'gift_screen_joined' : 'gift_player_joined', { host: !!me.host });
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
      el['join-title'].textContent = justCreated ? T.hostJoinTitle : t('joinTitleWithCode', { code: roomCode });
      // 電腦、平板才給「改開派對主畫面」；剛開房的主持人不用
      el['join-screen'].hidden = !isDesktop() || justCreated;
      if (pendingNickname) el['nickname'].value = pendingNickname;
      refreshInitialOption();
      showView('join');
      el['nickname'].focus();
      return;
    }
    if (code === 'room_not_found') return showFatal('roomNotFoundTitle', 'roomNotFoundDesc');
    if (code === 'room_full') return showFatal('roomFullTitle', 'roomFullDesc');
    if (code === 'game_started') return showFatal('gameStartedTitle', 'gameStartedDesc');
    // 其他（按了現在不該按的）靜靜忽略，畫面本來就會把按鈕鎖住
  }

  /* ---------- 收到狀態 ---------- */

  var prevPhaseKey = '';

  function onState(state) {
    lastState = state;
    clockOffset = state.serverNow - Date.now();
    var key = state.phase + '|' + (state.round ? state.round.lotNo + '.' + state.round.index : 0) + '|' + (state.duel ? state.duel.stage : state.ladder ? state.ladder.stage : '');
    if (key !== prevPhaseKey) {
      onPhaseChange(prevPhaseKey, key, state);
      prevPhaseKey = key;
    }
    render();
  }

  // 換階段時要做一次的事：成交噴彩帶＋槌子聲、新的一件震一下
  function onPhaseChange(prev, key, state) {
    if (state.phase === 'result' && state.result && state.result.winner) {
      gavelSound();
      setTimeout(function () { confetti(el['stage']); }, 50);
      if (navigator.vibrate && me && state.result.winner === me.id) navigator.vibrate([80, 60, 160]);
    }
    if (state.phase === 'lot' && navigator.vibrate && you && you.bidder && !you.won) navigator.vibrate(40);
    if (state.phase === 'duel' && state.duel.stage === 'intro') { tieSound(); spinWheel(state.duel); }
    if (state.phase === 'duel' && state.duel.stage === 'done') { gavelSound(); setTimeout(function () { confetti(el['duel-panel']); }, 50); }
    if (state.phase === 'duel' && state.duel.stage === 'play') secondsLocal = null;
    if (state.phase === 'round' && state.round) roundSound(state.round.key);
    if (state.phase === 'ladder' && state.ladder && state.ladder.stage === 'done') { gavelSound(); setTimeout(function () { confetti(el['ladder']); }, 50); }
    // 玩到看見結果：只在主持人那一台送（主持台或主持人手機），不然一場 10 個人會記 10 次
    if (state.phase === 'done' && prev && prev.indexOf('done|') !== 0 && me && me.host) {
      track('gift_results_shown', { player_count: state.players.filter(function (p) { return p.bidder; }).length, mode: state.settings.mode, budget: state.settings.budget, screens: state.screens });
    }
    lastPrice = -1;
  }

  function serverNow() {
    return Date.now() + clockOffset;
  }

  /* ---------- 主持人「上一步」 ---------- */

  function backLabel(b) {
    if (b.phase === 'lobby') return T.backLobby;
    if (b.phase === 'vote') return b.kind === 'prompt' ? T.backVotePrompt : T.backVoteMode;
    if (b.phase === 'tags') return T.backTags;
    if (b.phase === 'gifts') return T.backGifts;
    if (b.phase === 'write') return T.backWrite;
    if (b.phase === 'lot') return t('backLot', { n: b.lotNo });
    if (b.phase === 'result') return t('backResult', { n: b.lotNo });
    if (b.phase === 'round') return T.backRound;
    if (b.phase === 'break') return T.backBreak;
    if (b.phase === 'ladder') return T.backLadder;
    return T.backDone;
  }
  /*
   * 主持人控制列：下一步依現在的步驟換成對的動作，按下去就是按那個步驟原本的按鈕（追蹤事件也照舊）。
   * 回傳 { label, button }，button 是 null 就是現在不能按（例如投票中）。
   */
  var voteRevealed = false;
  function nextStep(s) {
    var p = s.phase;
    if (p === 'lobby') {
      var enough = s.players.filter(function (x) { return x.bidder; }).length >= s.minBidders;
      return { label: T.startGameButton, button: enough ? 'start-game' : null };
    }
    if (p === 'vote') {
      if (s.vote.stage === 'preview' && !s.vote.result) return { label: T.voteStartNow, button: 'vote-next' };
      return { label: T.voteNext, button: s.vote.result && voteRevealed ? 'vote-next' : null };
    }
    if (p === 'write') return { label: T.barSkipWrite, button: 'write-skip' };
    if (p === 'tags') return { label: T.barBeginAuction, button: 'tags-go' };
    if (p === 'gifts') return { label: T.barBeginAuction, button: 'open-lot' };
    if (p === 'lot') return s.lot.open ? { label: T.barSettle, button: 'end-lot' } : { label: T.openLot, button: 'open-lot' };
    if (p === 'result') return { label: s.round && !s.round.left && s.round.index >= s.round.count - 1 ? T.seeResults : T.nextLot, button: 'next-lot' };
    if (p === 'swap') return { label: T.swapSpinForce, button: s.swap && !s.swap.target ? 'swap-spin' : null };
    if (p === 'duel') return s.duel.stage === 'done' ? { label: T.nextStepLabel, button: 'duel-force' } : { label: T.barSettle, button: s.duel.stage === 'play' ? 'duel-force' : null };
    if (p === 'done') return { label: T.againButton, button: 'again' };
    if (p === 'round') return { label: s.round.key === 'devil' ? T.barRoundGoDevil : T.barRoundGoAngel, button: 'round-go' };
    if (p === 'break') return { label: T.barBreakGo, button: 'break-go' };
    if (p === 'ladder') {
      if (s.ladder.stage === 'tally') return { label: T.barTallyGo, button: 'ladder-go' };
      if (s.ladder.stage === 'ready') return { label: T.barLadderGo, button: 'ladder-go' };
      if (s.ladder.stage === 'run') return { label: T.ladderRunning, button: null };
      return { label: s.round && s.round.index >= s.round.count - 1 ? T.seeResults : T.nextLot, button: 'next-lot' };
    }
    return null;
  }
  // 人數不夠：開始鍵鎖住，旁邊寫還差幾個人
  function needText(s) {
    var lack = s.minBidders - s.players.filter(function (x) { return x.bidder; }).length;
    return s.phase === 'lobby' && lack > 0 ? t('startNeed', { n: s.minBidders, lack: lack }) : '';
  }
  function renderBack(s) {
    var bar = el['host-bar'];
    // 手機主持人在大廳用原本的「開始拍賣」；主畫面主持台在大廳也用控制列
    bar.hidden = !me.host || (s.phase === 'lobby' && !me.screen);
    el['view-room'].classList.toggle('has-bar', !!me.host);
    if (me.screen && !bar.dataset.woke) { bar.dataset.woke = '1'; if (window.giftWakeBar) window.giftWakeBar(); }
    if (bar.hidden) return;
    var b = s.back;
    el['bar-back'].disabled = !b;
    el['bar-back-to'].textContent = b ? t('backToShort', { to: backLabel(b) }) : '';
    var n = nextStep(s);
    el['bar-next-text'].textContent = n ? n.label : '';
    el['bar-next'].disabled = !n || !n.button;
    el['bar-next'].dataset.button = n && n.button ? n.button : '';
    el['bar-need'].textContent = needText(s);
    bar.classList.toggle('is-cta', (s.phase === 'result' || s.phase === 'round' || s.phase === 'break' || s.phase === 'ladder' || (s.phase === 'duel' && s.duel.stage === 'done')) && !!(n && n.button));
  }
  function goNext() {
    var id = el['bar-next'].dataset.button;
    if (id && !el['bar-next'].disabled) el[id].click();
  }
  function goBack() {
    var b = lastState && lastState.back;
    if (!b) return;
    // 會取消成交、會取消整場：先問一下；其他直接退
    if (b.undo || b.phase === 'lobby') {
      askConfirm(T.backConfirmTitle, b.phase === 'lobby' ? T.backLobbyDesc : T.backUndoDesc, T.backConfirm, function () { send({ t: 'back' }); });
    } else send({ t: 'back' });
  }

  /* ---------- 名字、禮物名稱 ---------- */

  function playerOf(id) {
    var p = lastState.players.filter(function (x) { return x.id === id; })[0];
    return p || { id: id, nickname: '?', avatar: '' };
  }
  function nameOf(id) {
    return playerOf(id).nickname;
  }
  function giftLabel(roundKey, n) {
    return t(roundKey === 'angel' ? 'giftNoAngel' : roundKey === 'devil' ? 'giftNoDevil' : 'giftNo', { n: n });
  }
  function money(n) {
    return Number(n || 0).toLocaleString(LANG);
  }

  /* ---------- 房間畫面 ---------- */

  function render() {
    if (!lastState || !me) return;
    var s = lastState;
    showView('room');
    var view = el['view-room'];
    view.setAttribute('data-phase', s.phase);
    view.classList.toggle('is-host', !!me.host);
    view.classList.toggle('is-screen', !!me.screen);
    view.classList.toggle('ps-screen', !!me.screen); // 共用的大螢幕元件（party-screen.css）
    document.body.classList.toggle('gift-screen', !!me.screen);
    if (me.screen) {
      document.documentElement.setAttribute('data-theme', 'light'); // 主畫面固定淺色（淡藍底＋白卡片）
      startSnow();
      startTiles();
      syncMusic(s.phase);
      // 右上角：「拍賣・第幾件」緊貼在音樂開關左邊（按鈕文字會變長變短，所以每次量）
      var mb = el['screen-music'].getBoundingClientRect();
      if (mb.width) document.querySelector('.stage-head').style.right = Math.round(window.innerWidth - mb.left + 12) + 'px';
    }
    var bidder = !!(you && you.bidder);
    view.querySelectorAll('[data-show]').forEach(function (n) {
      n.hidden = n.getAttribute('data-show').split(' ').indexOf(s.phase) < 0;
    });
    view.querySelectorAll('[data-host]').forEach(function (n) { if (!me.host) n.hidden = true; });
    view.querySelectorAll('[data-player]').forEach(function (n) { if (me.host || me.screen) n.hidden = true; });
    view.querySelectorAll('[data-noscreen]').forEach(function (n) { if (me.screen) n.hidden = true; });
    view.querySelectorAll('[data-screen]').forEach(function (n) { if (!me.screen) n.hidden = true; });
    if (!bidder) el['bid-panel'].hidden = true;
    // 主持人、主畫面才看得到房號（只在大廳；結束後主畫面不再放房號，老闆 11/28）
    el['share-card'].hidden = el['share-card'].hidden || !(me.host || me.screen);

    if (s.phase === 'lobby') renderLobby(s);
    if (s.phase === 'lobby' && me.screen) renderScreenLobby(s);
    if (s.phase === 'vote') renderVote(s);
    if (s.phase === 'tags' || s.phase === 'write') renderTags(s);
    if (me.screen && s.phase !== 'lobby' && s.phase !== 'done') renderScreenPlayers(s);
    if (s.phase === 'lot' || s.phase === 'result' || s.phase === 'duel') renderStage(s);
    if (s.phase === 'lot') renderBid(s);
    if (s.phase === 'duel') renderDuel(s);
    if (s.phase === 'swap') renderSwap(s);
    if (s.phase === 'round') renderRound(s);
    if (s.phase === 'gifts') renderGifts(s);
    if (s.phase === 'break') renderBreak(s);
    if (s.phase === 'ladder') renderLadder(s);
    // 5. 對決時手機只放對決（禮物和價錢收起來）；主畫面左右分：左邊禮物、右邊對決
    if (s.phase === 'duel' && !me.screen) el['stage'].hidden = true;
    if (s.phase === 'done') renderDone(s);
    // 頂欄齒輪：大廳（或結束後）的主持人改每人多少錢、主持人要不要出價
    var canSet = !!me.host && (s.phase === 'lobby' || s.phase === 'done');
    if (canSet) document.body.setAttribute('data-game-settings', '');
    else document.body.removeAttribute('data-game-settings');
    if (!canSet && el['settings-dialog'].open) el['settings-dialog'].close();
    el['settings-mode'].hidden = !me.screen;
    el['settings-host-plays'].hidden = !!s.hostScreen;
    document.querySelectorAll('input[name="mode2"]').forEach(function (i) { i.checked = i.value === s.settings.mode; });
    el['sl-settings'].disabled = !(me.host && me.screen && canSet);
    renderBack(s);
    if (me.host) {
      el['screen-later'].textContent = s.screens ? t('screenLaterOn', { n: s.screens }) : T.screenLater;
      el['tags-screen-tip'].hidden = (s.phase !== 'tags' && s.phase !== 'write') || !!s.screens;
      var open = s.phase === 'lot' && s.lot && s.lot.open;
      el['open-lot'].hidden = !(s.phase === 'lot' && !open);
      el['end-lot'].hidden = !open;
      el['next-lot'].hidden = s.phase !== 'result';
    }
    syncTicker();
  }

  function renderLobby(s) {
    if (me.host || me.screen) {
      if (el['host-room-code'].getAttribute('aria-label') !== s.code) {
        el['host-room-code'].replaceChildren();
        Array.from(s.code).forEach(function (ch) {
          el['host-room-code'].append(node('span', '', ch));
        });
        el['host-room-code'].setAttribute('aria-label', s.code);
      }
      renderQr(shareLink());
    }
    if (me.host) {
      var bidders = s.players.filter(function (p) { return p.bidder; }).length;
      var enough = bidders >= s.minBidders;
      el['start-game'].disabled = !enough;
      el['start-need'].hidden = enough;
      el['start-need'].textContent = needText(s);
      el['screen-open'].href = screenLink();
      // 主持人在電腦上：直接開新分頁；在手機上：叫他用電腦到網頁輸入房號（老闆 11/28）
      var desktop = isDesktop();
      el['screen-open'].hidden = !desktop;
      el['screen-how'].hidden = desktop;
      if (!desktop) el['screen-how'].textContent = t('screenHowPhone', { url: location.host + BASE + '/', code: s.code });
      el['screen-count'].hidden = !s.screens;
      el['screen-count'].textContent = t('screenCount', { n: s.screens });
      // 設定：伺服器的值為準（主持人有兩支手機也一致）
      document.querySelectorAll('input[name="mode"]').forEach(function (i) { i.checked = i.value === s.settings.mode; });
      document.querySelectorAll('input[name="budget"]').forEach(function (i) { i.checked = Number(i.value) === s.settings.budget; });
      el['host-plays-room'].checked = !!s.settings.hostPlays;
      el['mode-hint'].textContent = s.settings.mode === 'angelDevil' ? T.modeHintAngelDevil : T.modeHintNormal;
    }
    el['settings-tag'].textContent = t('settingsTag', { mode: s.settings.mode === 'angelDevil' ? T.modeAngelDevil : T.modeNormal, budget: money(s.settings.budget) });
    el['player-count'].textContent = t('playerCount', { n: s.players.length, max: s.maxPlayers });
    renderPlayers(el['player-list'], s.players);
  }

  // 發號碼：每支手機只看到自己的號碼
  function renderTags(s) {
    var box = el['tags-mine'];
    box.replaceChildren();
    box.classList.remove('is-row');
    var ad = s.settings.mode === 'angelDevil';
    var writing = s.phase === 'write';
    var twoSteps = !!(s.tags && s.tags.need);
    el['step-chip'].textContent = writing ? T.stepWrite : twoSteps ? T.stepTagsOf2 : T.stepTags;
    el['step-chip'].className = 'step-chip ' + (writing ? 'is-write' : 'is-tags');
    document.querySelector('.tags-panel').classList.toggle('is-write', writing);
    el['tags-title'].textContent = writing ? T.writeTitle : T.tagsTitle;
    el['tags-desc'].textContent = writing ? T.writeDesc : me.screen ? T.tagsDesc : T.tagsDesc + T.tagsNoPenPhone;
    el['tags-host-hint'].textContent = writing ? T.writeHostHint : T.tagsHostHint;
    el['tags-wait'].textContent = writing ? T.writeWait : T.tagsWait;
    el['tags-go'].hidden = writing || !me.host;
    if (writing) {
      // 寫介紹：主畫面放「大家正在寫」＋題目；手機只放題目卡（號碼下一步才給）
      if (me.screen) {
        // 寫介紹：一支手機在打字＋一枝鉛筆（跟填號碼的禮物插圖完全不一樣，老闆 11/30：要看得出換頁）
        var pen = node('div', 'step-art is-write');
        pen.innerHTML = '<svg viewBox="0 0 260 180" aria-hidden="true">' + writeArt() + '</svg>';
        box.append(pen, node('p', 'tags-screen', T.writeScreen));
        if (s.promptKey) box.append(node('p', 'tags-prompt', t('tagsPromptScreen', { prompt: T[PROMPT_TEXT[s.promptKey]] })));
      }
    } else if (me.screen) {
      // 主畫面：三個問號禮物盒＋大字（號碼只在各自手機上）
      // 填號碼：一個大禮物掛著號碼吊牌、旁邊一枝麥克筆
      var row = node('div', 'step-art is-tags');
      row.innerHTML = '<svg viewBox="0 0 260 180" aria-hidden="true">' + tagArt() + '</svg>';
      box.append(row, node('p', 'tags-screen', T.tagsScreen), node('p', 'tags-nopen', T.tagsNoPen));
      if (s.promptKey) box.append(node('p', 'tags-prompt', t('tagsPromptScreen', { prompt: T[PROMPT_TEXT[s.promptKey]] })));
    } else if (you && you.myGift) {
      // 手機：禮物圖在左、號碼在右，放一排（老闆 11/30）
      var art = node('div', 'tags-art');
      var tk = s.round ? s.round.key : 'normal';
      art.innerHTML = '<svg viewBox="0 0 160 126">' + giftBox(tk === 'devil' ? '#5b4b8a' : GIFT_COLORS[(you.myGift - 1) % GIFT_COLORS.length], String(you.myGift), 'happy', tk) + '</svg>';
      var side = node('div', 'tags-side');
      // 天使與惡魔：每一輪各發一次號碼（老闆 12/02），只標這一輪的那一件
      side.append(node('span', 'tags-label', ad ? (s.round.key === 'devil' ? T.tagsMineDevil : T.tagsMineAngel) : T.tagsMine), node('b', 'tags-number', t('tagsNumber', { n: you.myGift })));
      // 號碼放在禮物插圖下面（老闆 11/30：跟插圖斷行）
      box.append(art, side);
    } else {
      box.append(node('p', 'hint', T.tagsNoGift));
    }
    el['tags-count'].textContent = writing && s.tags && s.tags.need
      ? t('tagsWritten', { n: s.tags.ready, total: s.tags.need })
      : t('tagsCount', { n: s.round ? s.round.total : 0 });
    el['tags-count'].hidden = !me.screen && !me.host; // 玩家手機不放（老闆 11/30）
    renderTagsIntro(s);
  }

  /* ---------- 投票選介紹方式 ---------- */
  var PROMPT_TEXT = { idiom: 'promptIdiom', adjective: 'promptAdjective', keywords: 'promptKeywords', suitFor: 'promptSuitFor', shake: 'promptShake', peek: 'promptPeek', act: 'promptAct' };
  var PROMPT_KIND = { shake: 'host', peek: 'host' };
  var KW_SEP = '｜';
  var KW_MAX = 12;
  function splitWords(text) {
    var w = String(text || '').split(KW_SEP);
    while (w.length < 3) w.push('');
    return w.slice(0, 3);
  }
  // 題目卡上的小圖示：現身說法＝麥克風、匿名爆料＝面具（色塊、粗描邊，跟設計系統一樣）
  var INTRO_ICON = {
    stage: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="2.5" width="8" height="12" rx="4" fill="#EE7B6A" stroke="#22222c" stroke-width="2"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" fill="none" stroke="#22222c" stroke-width="2" stroke-linecap="round"/></svg>',
    secret: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 8.5c3-1.6 6.2-1.3 9.5.6 3.3-1.9 6.5-2.2 9.5-.6-.2 5.2-2.8 8.6-6 8.6-1.6 0-2.6-.9-3.5-2.4-.9 1.5-1.9 2.4-3.5 2.4-3.2 0-5.8-3.4-6-8.6Z" fill="#7489E6" stroke="#22222c" stroke-width="2" stroke-linejoin="round"/><ellipse cx="7.6" cy="11.6" rx="1.7" ry="1.2" fill="#22222c"/><ellipse cx="16.4" cy="11.6" rx="1.7" ry="1.2" fill="#22222c"/></svg>',
  };
  var PROMPT_STAGE_ONLY = { act: true };
  function modeName(m) { return m === 'stage' ? T.introStage : T.introSecret; }

  function optionName(v, m) { return v.kind === 'mode' ? modeName(m) : T[PROMPT_TEXT[m]]; }

  // 同票抽籤：亮框在同票的選項之間跳來跳去、越跳越慢，停在伺服器抽到的那一個（老闆 11/28：要有緊張感）
  var voteSpin = { sig: '', on: null, done: false };
  function startVoteSpin(v) {
    var sig = v.kind + '|' + v.revealAt;
    if (voteSpin.sig === sig) return;
    voteSpin = { sig: sig, on: null, done: false };
    var pool = v.result.tied && v.result.tied.length > 1 ? v.result.tied : v.options;
    var target = pool.indexOf(v.result.choice);
    var total = pool.length * 4 + target; // 至少繞 4 圈
    var k = 0;
    (function step() {
      if (voteSpin.sig !== sig) return;
      voteSpin.on = pool[k % pool.length];
      applyVoteSpin();
      tickSound();
      if (k >= total) {
        voteSpin.done = true;
        setTimeout(function () { if (voteSpin.sig === sig && lastState && lastState.vote) { gavelSound(); renderVote(lastState); } }, 250);
        return;
      }
      k += 1;
      setTimeout(step, 60 + Math.pow(k / total, 3) * 380);
    })();
  }
  function applyVoteSpin() {
    Array.prototype.forEach.call(el['vote-options'].children, function (c) { c.classList.toggle('is-spin', c.dataset.key === voteSpin.on && !voteSpin.done); });
  }

  /* 題目拉霸：用設計系統 .slot 的樣子（Leader.slot 是真心話大冒險自己抽，這裡要停在伺服器的結果，所以另外寫） */
  var vslot = { sig: '', loops: 8, idle: 0, row: 0, rest: 0, landing: '', landed: '' };
  function buildVoteReel(v) {
    var sig = v.kind + v.options.join();
    if (vslot.sig === sig) return;
    vslot.sig = sig;
    vslot.landing = vslot.landed = '';
    var reel = el['vote-reel'];
    reel.replaceChildren();
    for (var l = 0; l < vslot.loops; l += 1) {
      v.options.forEach(function (k) {
        var li = node('li', PROMPT_KIND[k] === 'host' ? 'slot-do' : 'slot-ask');
        li.append(node('span', 'slot-text', T[PROMPT_TEXT[k]]));
        reel.append(li);
      });
    }
    vslot.rest = 0;
    placeVoteReel(v.options.length, false);
  }
  function placeVoteReel(row, ms) {
    var reel = el['vote-reel'];
    var first = reel.children[0];
    vslot.row = (first && first.offsetHeight) || vslot.row || 90;
    reel.style.transition = ms ? 'transform ' + ms + 'ms cubic-bezier(.12,.75,.2,1)' : 'none';
    reel.style.transform = 'translateY(' + -(row - 1) * vslot.row + 'px)';
    Array.prototype.forEach.call(reel.children, function (li, i) { li.classList.toggle('on', !ms && i === row); });
  }
  // 投票中：每 1.4 秒往下一格，讓主畫面看得到有哪些題目
  function idleVoteReel(len) {
    if (vslot.idle) return;
    vslot.idle = setInterval(function () {
      if (vslot.landing) return;
      vslot.rest = (vslot.rest + 1) % len;
      placeVoteReel(len + vslot.rest, 500);
      setTimeout(function () { if (!vslot.landing) placeVoteReel(len + vslot.rest, 0); }, 520);
    }, 1400);
  }
  function stopIdle() { clearInterval(vslot.idle); vslot.idle = 0; }
  // 揭曉：從現在的位置轉 6 圈左右、停在結果
  var SLOT_SPIN_MS = 4200;
  function landVoteReel(v) {
    var key = v.kind + '|' + v.revealAt;
    if (vslot.landing === key) return;
    vslot.landing = key;
    stopIdle();
    var len = v.options.length;
    var from = len + vslot.rest;
    placeVoteReel(from, 0);
    void el['vote-reel'].offsetHeight;
    var target = (vslot.loops - 1) * len + v.options.indexOf(v.result.choice);
    placeVoteReel(target, SLOT_SPIN_MS);
    el['vote-slot'].classList.add('is-spinning');
    // 喀喀聲跟著減速變稀
    var rows = target - from;
    for (var k = 1; k <= rows; k += Math.max(1, Math.ceil(rows / 30))) {
      var p = 1 - Math.cbrt(1 - k / rows);
      setTimeout(tickSound, p * SLOT_SPIN_MS * 0.95);
    }
    setTimeout(function () {
      if (vslot.landing !== key) return;
      el['vote-slot'].classList.remove('is-spinning');
      vslot.rest = v.options.indexOf(v.result.choice);
      placeVoteReel(len + vslot.rest, 0);
      // 停下來後，選中的那一格旁邊寫獲得幾票（老闆 11/30）；同票抽籤、主持人決定也照實寫
      var onLi = el['vote-reel'].children[len + vslot.rest];
      if (onLi && v.counts && !onLi.querySelector('.slot-votes')) onLi.append(node('span', 'slot-votes', t('voteCount', { n: v.counts[v.result.choice] || 0 })));
      vslot.landed = key;
      gavelSound();
      if (lastState && lastState.vote) renderVote(lastState);
    }, SLOT_SPIN_MS + 60);
  }

  function renderVote(s) {
    var v = s.vote;
    var slotRound = v.kind === 'prompt';
    var preview = v.stage === 'preview'; // 題目先秀 60 秒、還不能投（老闆 11/30）
    // 題目那一輪：拉霸（主畫面投票中、揭曉時顯示；手機揭曉時才顯示）。題目展示中主畫面直接列出全部題目
    el['vote-slot'].hidden = !slotRound || preview || !(me.screen || v.result);
    if (slotRound) {
      buildVoteReel(v);
      if (!v.result) {
        vslot.landing = vslot.landed = ''; // 主持人按上一步退回來，重新轉
        el['vote-reel'].querySelectorAll('.slot-votes').forEach(function (x) { x.remove(); });
        if (!preview) idleVoteReel(v.options.length);
      } else landVoteReel(v);
    } else stopIdle();
    var slotLanded = slotRound && v.result && vslot.landed === v.kind + '|' + v.revealAt;
    // 拉霸停下來：亮著的那格一定要有票數（每次重畫都補一次，重新整理後進來也看得到）
    if (slotLanded && v.counts) {
      var litLi = el['vote-reel'].querySelector('li.on');
      if (litLi && !litLi.querySelector('.slot-votes')) litLi.append(node('span', 'slot-votes', t('voteCount', { n: v.counts[v.result.choice] || 0 })));
    }
    // 介紹方式那一輪：不管有沒有同票都先跳來跳去再停（老闆 11/30：要有緊張感），主持人直接決定的不跳
    var spinning = !slotRound && !!(v.result && !v.result.decided);
    if (spinning) startVoteSpin(v);
    var hideWin = (spinning && !voteSpin.done) || (slotRound && v.result && !slotLanded);
    var mine = you && you.myVote;
    var isMode = v.kind === 'mode';
    var vr = s.round && s.round.count > 1 ? s.round.key : '';
    // 天使與惡魔每一輪各投一次（老闆 12/02）：標出現在是哪一輪
    el['vote-round'].hidden = !vr;
    if (vr) { el['vote-round'].textContent = t('roundChip', { n: s.round.index + 1 }) + '・' + (vr === 'angel' ? T.roundAngel : T.roundDevil); el['vote-round'].className = 'round-chip vote-round is-' + vr; }
    el['vote-devil-tip'].hidden = !(vr === 'devil' && isMode);
    el['vote-title'].textContent = isMode ? (vr === 'angel' ? T.voteTitleAngel : vr === 'devil' ? T.voteTitleDevil : T.voteTitle) : preview ? T.votePreviewTitle : T.votePromptTitle;
    el['vote-desc'].textContent = isMode ? (preview ? T.voteModePreviewDesc : T.voteDesc) : preview ? T.votePreviewDesc : T.votePromptDesc;
    // 揭曉動畫跑完：主持人按「下一步」，其他人等（老闆 11/30）
    var revealed = !!v.result && !hideWin;
    voteRevealed = revealed;
    el['vote-wait'].hidden = !revealed || !!me.host;
    el['vote-next'].hidden = !(preview || revealed);
    el['vote-next'].textContent = preview ? T.voteStartNow : T.voteNext;
    el['vote-decide-box'].hidden = !!v.result;
    var box = el['vote-options'];
    box.replaceChildren();
    box.classList.toggle('is-prompts', !isMode);
    // 主畫面的題目輪只放拉霸；手機揭曉時也只看拉霸
    box.hidden = slotRound && !preview && (me.screen || !!v.result);
    box.classList.toggle('is-preview', preview);
    v.options.forEach(function (m) {
      var b = node(me.screen ? 'div' : 'button', 'vote-option is-' + (isMode ? m : 'prompt') + (mine === m && !v.result ? ' is-mine' : '') + (v.result && v.result.choice === m && !hideWin ? ' is-win' : ''));
      b.dataset.key = m;
      if (!me.screen) {
        b.type = 'button';
        b.disabled = !!v.result || preview;
        b.addEventListener('click', function () { send({ t: 'vote', choice: m }); });
      }
      var nm = node('b', 'vo-name', optionName(v, m));
      if (isMode) {
        var ic = node('span', 'vo-icon');
        ic.innerHTML = INTRO_ICON[m];
        nm.prepend(ic);
      }
      b.append(nm);
      if (isMode) b.append(node('span', 'vo-desc', T[m === 'stage' ? 'introStageDesc' : 'introSecretDesc']));
      else if (PROMPT_KIND[m] === 'host') b.append(node('span', 'vo-desc', T.tagsIntroHost));
      // 票數揭曉時才一起公布
      if (v.counts && !hideWin) b.append(node('span', 'vo-count is-reveal', t('voteCount', { n: v.counts[m] }))); // 跳完才公布票數
      if (mine === m && !v.result) b.append(node('span', 'vo-mine', T.voteMine)); // 公布結果後就不標（老闆 11/30）
      // 選中的那張：上面掛一條「選中！」緞帶（老闆 11/30：要有被選中的感覺）
      if (v.result && v.result.choice === m && !hideWin) b.append(node('span', 'vo-win', T.voteWinTag));
      box.append(b);
    });
    el['vote-skip'].disabled = !!v.result;
    el['vote-skip'].hidden = preview || me.screen || !!v.result;
    el['vote-skip'].textContent = mine === 'skip' ? T.voteSkipped : T.voteSkip;
    el['vote-skip'].classList.toggle('is-skipped', mine === 'skip'); // 跟投票卡一樣：選了就變深、按下去（老闆 11/30）
    el['vote-status'].textContent = preview ? T.votePreviewTimer : t('voteProgress', { n: v.voted, total: v.total });
    el['vote-timer'].hidden = !!v.result;
    el['vote-result'].hidden = !v.result;
    if (hideWin) {
      el['vote-result'].textContent = T.voteSlotSpinning; // 一律「開獎中…」，同票與否停下來才知道
    } else if (v.result) {
      var rk = isMode ? (v.result.decided ? 'voteResultHost' : v.result.random ? 'voteResultRandom' : 'voteResult') : (v.result.decided ? 'votePromptHost' : v.result.random ? 'votePromptRandom' : 'votePromptResult');
      el['vote-result'].textContent = t(rk, { mode: optionName(v, v.result.choice) });
    }
    applyVoteSpin();
    if (me.host && lastState) renderBack(lastState);
    if (me.host) {
      // 主持人直接決定：每個選項一顆
      var sig = v.kind + v.options.join();
      if (el['vote-decide'].dataset.sig !== sig) {
        el['vote-decide'].dataset.sig = sig;
        el['vote-decide'].replaceChildren();
        v.options.forEach(function (m) {
          var d = node('button', 'btn btn-secondary btn-sm', optionName(v, m));
          d.type = 'button';
          d.addEventListener('click', function () { send({ t: 'decideIntro', choice: m }); });
          el['vote-decide'].append(d);
        });
      }
    }
  }

  /* ---------- 介紹題目（發號碼時，手機上） ---------- */
  var introKey = '';
  var introTimer = 0;
  function renderTagsIntro(s) {
    var box = el['tags-intro'];
    var p = you && you.myPrompt;
    var needWrite = s.intro === 'secret' && p && PROMPT_KIND[p.key] !== 'host';
    box.hidden = !p || me.screen || (s.phase === 'tags' && needWrite);
    if (box.hidden) return;
    var key = s.intro + '|' + p.key;
    var host = PROMPT_KIND[p.key] === 'host';
    var write = s.intro === 'secret' && !host;
    if (key !== introKey) {
      introKey = key;
      box.replaceChildren();
      box.classList.toggle('is-stage', s.intro === 'stage');
      box.classList.toggle('is-secret', s.intro !== 'stage');
      var mode = node('span', 'ti-mode');
      mode.innerHTML = s.intro === 'stage' ? INTRO_ICON.stage : INTRO_ICON.secret;
      mode.append(document.createTextNode(modeName(s.intro)));
      box.append(node('span', 'ti-ribbon', T.tagsIntroTitle), mode, node('p', 'ti-question', T[PROMPT_TEXT[p.key]]));
      if (write) {
        // 寫的時候：輸入框＋送出；送出後鎖住，顯示寫好的那句＋修改（老闆 11/30）
        var edit = node('div', 'ti-edit');
        // 三個關鍵字：三個欄位（老闆 11/30），存成「字｜字｜字」；其他題目一個欄位
        var multi = p.key === 'keywords';
        var parts = multi ? splitWords(p.text) : [p.text || ''];
        var inputs = parts.map(function (v, i) {
          var inp = document.createElement('input');
          inp.type = 'text';
          inp.className = 'ti-input';
          if (i === 0) inp.id = 'ti-input';
          inp.maxLength = multi ? KW_MAX : 24;
          inp.placeholder = multi ? t('kwPlaceholder', { n: i + 1 }) : T.tagsIntroPlaceholder;
          inp.value = v;
          return inp;
        });
        var readText = function () { return inputs.map(function (x) { return x.value.trim(); }).join(multi ? KW_SEP : ''); };
        var allFilled = function () { return inputs.every(function (x) { return x.value.trim(); }); };
        var submit = node('button', 'btn btn-solid btn-block ti-submit', T.tagsIntroSubmit);
        submit.type = 'button';
        submit.disabled = !allFilled();
        function sendIntro() {
          if (!allFilled()) return;
          clearTimeout(introTimer);
          send({ t: 'setIntro', text: readText(), done: true });
          inputs.forEach(function (x) { x.blur(); });
        }
        submit.addEventListener('click', sendIntro);
        inputs.forEach(function (inp, i) {
          inp.addEventListener('input', function () {
            submit.disabled = !allFilled();
            // 草稿先存著（還不算寫好），退回上一步或重新整理都不會不見
            clearTimeout(introTimer);
            introTimer = setTimeout(function () { send({ t: 'setIntro', text: readText(), done: false }); }, 600);
          });
          // Enter：還有下一格就跳下一格，最後一格才送出
          inp.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter') return;
            if (inputs[i + 1] && !inputs[i + 1].value.trim()) inputs[i + 1].focus();
            else sendIntro();
          });
        });
        var fields = node('div', multi ? 'ti-fields is-kw' : 'ti-fields');
        inputs.forEach(function (x) { fields.append(x); });
        edit.append(fields, submit);
        var locked = node('div', 'ti-locked');
        var said = node('p', 'ti-said', '');
        var change = node('button', 'btn btn-secondary btn-sm ti-change', T.tagsIntroEdit);
        change.type = 'button';
        change.addEventListener('click', function () {
          var cur = (you && you.myPrompt && you.myPrompt.text) || '';
          var vals = multi ? splitWords(cur) : [cur];
          inputs.forEach(function (x, i) { x.value = vals[i] || ''; });
          submit.disabled = !allFilled();
          send({ t: 'setIntro', text: cur, done: false });
          setTimeout(function () { inputs[0].focus(); }, 50);
        });
        locked.append(node('span', 'ti-ok', T.tagsIntroSaved), said, change);
        box.append(edit, locked);
      } else {
        box.append(node('p', 'ti-note', host ? T.tagsIntroHost : T.tagsIntroStage));
      }
    }
    var lockedBox = box.querySelector('.ti-locked');
    if (lockedBox) {
      var done = !!p.done;
      lockedBox.hidden = !done;
      box.querySelector('.ti-edit').hidden = done;
      box.classList.toggle('is-done', done);
      if (done) {
        var saidEl = lockedBox.querySelector('.ti-said');
        if (p.key === 'keywords') {
          saidEl.replaceChildren();
          splitWords(p.text).forEach(function (w) { saidEl.append(node('span', 'kw-chip', w)); });
        } else {
          // 其他題目：同樣做成一顆可愛的標籤（老闆 11/30）
          saidEl.replaceChildren(node('span', 'kw-chip is-one', p.text));
        }
      }
    }
  }

  // 主畫面左欄：拿到了顯示禮物號碼，還沒拿到的寫「還在搶」（誰出價一樣不顯示）
  function renderScreenPlayers(s) {
    var list = el['sp-list'];
    list.replaceChildren();
    var count = s.players.filter(function (p) { return p.bidder; }).length;
    list.classList.toggle('is-many', count > 12);
    list.classList.toggle('is-crowd', count > 24);
    list.style.setProperty('--rows', count > 12 ? Math.ceil(count / 2) : count);
    s.players.filter(function (p) { return p.bidder; }).forEach(function (p) {
      var li = node('li', 'sp-item' + (p.won != null ? ' is-won' : ''));
      li.append(avatarSvg(p.avatar, 28, p.nickname), node('span', 'sp-name', p.nickname));
      // 狀態：拿到禮物才標「3 號禮物」；還沒拿到就不標（「還在搶」在發號碼時沒意義，老闆 11/28）。主持人另外標
      if (p.id === s.hostId) li.append(node('span', 'badge b-host sp-host', T.hostBadge));
      if (p.won != null) li.append(node('span', 'sp-tag', giftLabel(s.round.key, p.won)));
      if (s.phase === 'duel' && s.duel && s.duel.players.indexOf(p.id) >= 0) {
        var out = s.duel.type === 'popper' && s.duel.data && s.duel.data.out && s.duel.data.out.indexOf(p.id) >= 0;
        li.append(node('span', 'sp-tag sp-duel' + (out ? ' is-out' : ''), out ? T.spDuelOut : T.spDuel));
      }
      // 發號碼時：要寫介紹的人標「寫好了／還沒寫」（老闆 11/30）
      if (s.phase === 'write' && s.tags && s.tags.writers && s.tags.writers.indexOf(p.id) >= 0) {
        var ok = s.tags.done.indexOf(p.id) >= 0;
        li.append(node('span', 'sp-tag sp-write' + (ok ? ' is-ok' : ''), ok ? T.tagsIntroSaved : T.tagsIntroNotYet));
      }
      list.append(li);
    });
  }

  // 主畫面大廳：左邊房號＋QR、右邊大頭像（新加入的跳出來，大家輕輕晃）
  var slSeen = {};
  function renderScreenLobby(s) {
    WoohopParty.roomCard(el['sl-code'], el['sl-qr'], s.code, shareLink());
    WoohopParty.settingsTag(el['sl-settings'], t('settingsTag', { mode: s.settings.mode === 'angelDevil' ? T.modeAngelDevil : T.modeNormal, budget: money(s.settings.budget) }), me.host);
    el['sl-title'].textContent = t('screenJoined', { n: s.players.length });
    el['sl-wait'].textContent = me.host ? T.screenWaitSelf : T.screenWaitHost;
    fitLobbyCard();
    var n = s.players.length;
    var grid = el['sl-grid'];
    grid.classList.toggle('is-crowd', n > 16); // 人多：玩家標籤收起來（只留主持人），頭像才放得大
    var size = WoohopParty.fitAvatar(grid, n, n > 16 ? 40 : 70);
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
        li.append(face, node('span', 'sl-name', p.nickname));
        // 主持人／玩家標籤（主持人不出價的話寫「主持人・不出價」）
        var tag = p.id === s.hostId ? T.hostBadge + (p.bidder ? '' : '・' + T.notBidderTag) : T.playerBadge;
        li.append(node('span', 'badge sl-badge' + (p.id === s.hostId ? ' b-host' : ' b-player'), tag));
        // 開房的那台主畫面可以把人移出去（另外開來投影的主畫面只看不按）
        if (me.host && p.id !== s.hostId) li.append(kickButton(p, 'sl-kick'));
        grid.append(li);
        if (!slSeen[p.id] && Object.keys(slSeen).length) popSound();
        slSeen[p.id] = true;
      }
      li.classList.toggle('is-offline', !p.online);
      li.querySelector('.sl-name').textContent = p.nickname;
    });
    Array.prototype.slice.call(grid.children).forEach(function (li) { if (!keep[li.dataset.id]) li.remove(); });
  }


  /* ---------- 主畫面：飄雪（色塊：圓點＋六角雪花） ---------- */
  var snowOn = false;
  function startSnow() {
    if (snowOn) return;
    snowOn = true;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var layer = document.createElement('div');
    layer.className = 'snow';
    layer.setAttribute('aria-hidden', 'true');
    var star = '<svg viewBox="0 0 20 20"><path fill="#fff" d="M10 0l2 6 6-2-4 6 4 6-6-2-2 6-2-6-6 2 4-6-4-6 6 2z"/></svg>';
    for (var i = 0; i < 46; i += 1) {
      var f = document.createElement('i');
      var big = Math.random() < 0.35;
      var sz = big ? 14 + Math.random() * 12 : 5 + Math.random() * 6;
      f.style.left = (Math.random() * 100) + '%';
      f.style.width = f.style.height = sz + 'px';
      f.style.animationDuration = (10 + Math.random() * 14) + 's, ' + (3 + Math.random() * 3) + 's';
      f.style.animationDelay = (-Math.random() * 24) + 's, ' + (-Math.random() * 3) + 's';
      f.style.opacity = String(0.55 + Math.random() * 0.45);
      if (big) f.innerHTML = star;
      else f.className = 'dot';
      layer.append(f);
    }
    document.body.prepend(layer);
  }

  // 回到首頁、加入畫面：把主畫面的樣子（背景、雪花、配樂、固定淺色、控制列）收掉（老闆 11/30：返回後背景還在）
  function leaveScreenLook() {
    if (!document.body.classList.contains('gift-screen')) return;
    document.body.classList.remove('gift-screen');
    document.querySelectorAll('body > .snow, body > .screen-tiles').forEach(function (n) { n.remove(); });
    snowOn = false;
    tilesOn = false;
    if (music.playing) stopMusic();
    var saved = null;
    try { saved = localStorage.getItem('web100-theme'); } catch (e) { /* 拿不到就照系統 */ }
    if (saved === 'dark' || saved === 'light') document.documentElement.setAttribute('data-theme', saved);
    else document.documentElement.removeAttribute('data-theme');
    el['host-bar'].hidden = true;
    el['music-hint'].hidden = true;
  }

  // 主畫面背景：跟首頁一樣滿版的 W 陣列（woohop-art.js 的 #w），顏色只比底色深一點點，淡淡的（老闆 11/30）
  var tilesOn = false;
  function startTiles() {
    if (tilesOn) return;
    tilesOn = true;
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'screen-tiles');
    svg.setAttribute('aria-hidden', 'true');
    document.body.prepend(svg);
    var TW = 59 * 1.8, TH = 48 * 1.8;
    var draw = function () {
      var w = window.innerWidth, h = window.innerHeight;
      var cols = Math.ceil(w / TW) + 1, rows = Math.ceil(h / TH) + 1, ox = (w - cols * TW) / 2, oy = (h - rows * TH) / 2;
      var out = '';
      for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) out += '<use href="#w" x="' + (ox + c * TW) + '" y="' + (oy + r * TH) + '" width="' + (TW + 0.8) + '" height="' + (TH + 0.8) + '"/>';
      svg.innerHTML = out;
    };
    draw();
    window.addEventListener('resize', draw);
  }

  function kickButton(player, cls) {
    var kick = node('button', cls, '✕');
    kick.type = 'button';
    kick.setAttribute('aria-label', t('kickAria', { nickname: player.nickname }));
    kick.addEventListener('click', function () {
      askConfirm(t('kickConfirmTitle', { nickname: player.nickname }), T.kickConfirmDesc, T.kickConfirmOk, function () {
        send({ t: 'kick', playerId: player.id });
      });
    });
    return kick;
  }

  function renderPlayers(list, players) {
    list.replaceChildren();
    players.forEach(function (player) {
      var item = node('li', 'player');
      if (!player.online) item.classList.add('is-offline');
      if (player.id === me.id) item.classList.add('is-me');
      item.append(avatarSvg(player.avatar, 32, player.nickname), node('span', 'name', player.nickname));
      if (player.id === lastState.hostId) item.append(node('span', 'badge b-host', T.hostBadge));
      if (!player.bidder) item.append(node('span', 't-caption', T.notBidderTag));
      if (!player.online) item.append(node('span', 't-caption', T.offlineTag));
      if (me.host && player.id !== me.id) {
        item.append(kickButton(player, 'btn btn-sm btn-ghost kick'));
      }
      list.append(item);
    });
  }

  /* ---------- 拍賣台（大家、主畫面） ---------- */

  var GIFT_COLORS = ['#EE7B6A', '#7489E6', '#4FB59A', '#FFC628', '#F3A4FB', '#FF9419'];

  function renderStage(s) {
    var r = s.round;
    var lot = s.lot || {};
    var gift = s.phase === 'result' ? s.result.gift : lot.gift;
    el['round-tag'].textContent = r.retry ? T.roundRetry : T[r.key === 'angel' ? 'roundAngel' : r.key === 'devil' ? 'roundDevil' : 'roundNormal'];
    el['round-tag'].className = 'round-tag is-' + r.key;
    el['lot-progress'].textContent = t('lotProgress', { n: r.lotNo, left: r.left });
    var ownerOfLot = s.phase === 'lot' && lot.owner ? nameOf(lot.owner) : '';
    el['lot-name'].textContent = ownerOfLot ? t('ownerGiftName', { nickname: ownerOfLot }) : giftLabel(r.key, gift);
    var artKey = r.key + gift + s.phase;
    if (el['lot-art'].dataset.key !== artKey) {
      el['lot-art'].dataset.key = artKey;
      el['lot-art'].innerHTML = '<svg viewBox="0 0 160 126">' + giftBox(r.key === 'devil' ? '#5b4b8a' : GIFT_COLORS[(gift - 1) % GIFT_COLORS.length], String(gift), s.phase === 'result' ? 'happy' : lot.price ? 'grin' : 'smile', r.key) + '</svg>';
    }
    var intro = s.phase === 'lot' && !lot.open;
    el['lot-say'].hidden = !intro || (s.intro === 'secret' && !(lot.intro && PROMPT_KIND[lot.intro.key] === 'host')); // 匿名爆料前面已經投過了，不用再寫一次（老闆 11/30）
    el['lot-intro'].hidden = !(intro && lot.intro);
    if (intro && lot.intro) {
      var hostAct = PROMPT_KIND[lot.intro.key] === 'host';
      var ownerName = lot.owner ? nameOf(lot.owner) : '';
      el['lot-say'].textContent = hostAct ? T.lotSayHost : s.intro === 'secret' ? T.lotSaySecret : ownerName ? t('lotSayOwner', { nickname: ownerName }) : T.lotSay;
      var introSig = lot.gift + '|' + lot.intro.key + '|' + lot.intro.text + '|' + (lot.owner || '');
      if (el['lot-intro'].dataset.sig !== introSig) {
        el['lot-intro'].dataset.sig = introSig;
        el['lot-intro'].replaceChildren();
        // 現身說法：主人的頭像和名字放大，大家一看就知道誰要上台
        if (lot.owner) {
          var op = playerOf(lot.owner);
          var who = node('div', 'li-owner');
          who.append(avatarSvg(op.avatar, 56, op.nickname), node('b', '', op.nickname));
          el['lot-intro'].append(who);
        }
        el['lot-intro'].append(node('p', 'li-question', T[PROMPT_TEXT[lot.intro.key]]));
        if (s.intro === 'secret' && !hostAct && lot.intro.key === 'keywords' && lot.intro.text) {
          // 三個關鍵字：一張一張翻出來（老闆 11/30：可愛的動畫一個一個公布）
          var row = node('div', 'li-keywords');
          splitWords(lot.intro.text).forEach(function (w, i) {
            var c = node('span', 'kw-chip is-pop', w);
            c.style.animationDelay = (0.5 + i * 1.1) + 's';
            row.append(c);
          });
          el['lot-intro'].append(row);
        } else if (s.intro === 'secret' && !hostAct && lot.intro.text) {
          // 其他題目：一顆標籤彈出來（跟關鍵字同一套）
          var one = node('div', 'li-keywords');
          var oc = node('span', 'kw-chip is-one is-pop', lot.intro.text);
          oc.style.animationDelay = '0.5s';
          one.append(oc);
          el['lot-intro'].append(one);
        } else if (s.intro === 'secret' && !hostAct) el['lot-intro'].append(node('p', 'li-answer is-empty', T.lotIntroEmpty));
      }
    }
    var price = s.phase === 'result' ? s.result.price : lot.price;
    el['lot-price'].textContent = s.phase === 'lot' && !lot.price ? T.noBid : t('price', { price: money(price) });
    el['lot-price'].classList.toggle('is-empty', s.phase === 'lot' && !lot.price);
    el['lot-price'].hidden = (s.phase === 'result' && !s.result.winner) || intro; // 流標不顯示 0 元；介紹時換成倒數
    if (s.phase === 'lot' && lot.price !== lastPrice) {
      if (lastPrice >= 0 && lot.price > lastPrice) bidSound();
      lastPrice = lot.price;
      el['lot-price'].classList.remove('is-bump');
      void el['lot-price'].offsetWidth;
      el['lot-price'].classList.add('is-bump');
    }
    el['lot-meta'].textContent = s.phase === 'lot' ? (lot.tieCount >= 2 ? t('tieCount', { n: lot.tieCount }) : lot.bids ? t('bidCount', { n: lot.bids }) : '') : '';
    el['lot-meta'].classList.toggle('is-tie', s.phase === 'lot' && lot.tieCount >= 2);

    // 揭曉
    var reveal = s.phase === 'result';
    el['reveal'].hidden = !reveal;
    el['lot-call'].hidden = reveal || s.phase === 'duel';
    el['lot-timer'].hidden = !(s.phase === 'lot' && lot.open);
    if (reveal) {
      var res = s.result;
      el['reveal-who'].replaceChildren();
      if (res.winner) {
        var w = playerOf(res.winner);
        // 成交才公布：誰帶的禮物 → 誰得標（老闆 11/28）
        var chip = function (p, label, cls) {
          var c = node('div', 'reveal-chip ' + cls);
          c.append(avatarSvg(p.avatar, 36, p.nickname), node('b', '', p.nickname), node('small', '', label));
          return c;
        };
        if (res.owner) {
          var o = playerOf(res.owner);
          el['reveal-who'].append(chip(o, T.revealOwner, 'is-owner'), node('span', 'reveal-arrow', '➜'));
        }
        el['reveal-who'].append(chip(w, T.revealWinner, 'is-winner'));
        el['reveal-line'].textContent = res.how === 'swap'
          ? t('swapLine', { nickname: w.nickname, other: nameOf(res.swapWith), gift: giftLabel(r.key, res.gift), theirs: giftLabel(r.key, res.swapGift) })
          : t((res.how === 'duel' ? 'duelLine' : res.how === 'auto' ? 'autoLine' : 'soldLine') + (res.owner ? '' : 'NoOwner'), { gift: giftLabel(r.key, res.gift), nickname: w.nickname, price: money(res.price), owner: res.owner ? nameOf(res.owner) : '' });
        el['lot-call'].textContent = T.soldTitle;
      } else {
        el['reveal-who'].append(node('b', 'is-pass', T.passTitle));
        el['reveal-line'].textContent = t('passLine', { gift: giftLabel(r.key, res.gift) });
      }
    }
  }

  // 倒數、喊價（每 200ms 更新一次，不等伺服器）
  function tick() {
    var s = lastState;
    if (!s) return;
    var now = serverNow();
    if (s.phase === 'vote' && s.vote && !s.vote.result) {
      var vl = Math.max(0, Math.ceil((s.vote.endsAt - now) / 1000));
      var vf = Math.max(0, Math.min(1, (s.vote.endsAt - now) / (s.vote.stage === 'preview' ? 60000 : 20000)));
      el['vote-ring-arc'].setAttribute('stroke-dashoffset', (314.16 * (1 - vf)).toFixed(1));
      if (el['vote-ring-num'].textContent !== String(vl)) el['vote-ring-num'].textContent = String(vl);
      el['vote-ring'].classList.toggle('is-urgent', vl <= 3);
    }
    if (s.phase === 'gifts' && s.giftList) {
      el['gifts-timer'].hidden = !s.giftList.endsAt;
      var gl = Math.max(0, Math.ceil((s.giftList.endsAt - now) / 1000));
      var gf = Math.max(0, Math.min(1, (s.giftList.endsAt - now) / (s.giftList.ms || 60000)));
      el['gifts-ring-arc'].setAttribute('stroke-dashoffset', (314.16 * (1 - gf)).toFixed(1));
      if (el['gifts-ring-num'].textContent !== String(gl)) el['gifts-ring-num'].textContent = String(gl);
      el['gifts-ring'].classList.toggle('is-urgent', gl <= 3);
    }
    if (s.phase === 'lot' && s.lot && !s.lot.open) {
      // 介紹倒數（秒數照介紹方式和題目，伺服器給 introMs），提醒大家看清楚、想好要不要搶；倒數完自動開始出價（老闆 11/30）
      el['lot-timer'].hidden = !s.lot.introEndsAt;
      var il = Math.max(0, Math.ceil((s.lot.introEndsAt - now) / 1000));
      var ifr = Math.max(0, Math.min(1, (s.lot.introEndsAt - now) / (s.lot.introMs || 120000)));
      el['lot-ring-arc'].setAttribute('stroke-dashoffset', (314.16 * (1 - ifr)).toFixed(1));
      if (el['lot-ring-num'].textContent !== String(il)) el['lot-ring-num'].textContent = String(il);
      el['lot-ring'].classList.toggle('is-urgent', il <= 3);
      if (el['lot-call'].textContent !== T.introHint) { el['lot-call'].textContent = T.introHint; el['lot-call'].className = 'lot-call is-intro'; }
      el['stage'].style.setProperty('--left', '0');
    } else if (s.phase === 'lot' && s.lot) {
      el['lot-timer'].hidden = false;
      var left = Math.max(0, Math.ceil((s.lot.endsAt - now) / 1000));
      var text;
      if (!s.lot.price) text = T.passHint;
      else if (left <= 3) text = T.callTwice;
      else if (left <= 6) text = T.callOnce;
      else text = T.bidHint;
      // 倒數圈：秒數在圈裡，最後 3 秒變紅
      var total = 15000;
      var frac = Math.max(0, Math.min(1, (s.lot.endsAt - now) / total));
      el['lot-ring-arc'].setAttribute('stroke-dashoffset', (314.16 * (1 - frac)).toFixed(1));
      if (el['lot-ring-num'].textContent !== String(left)) el['lot-ring-num'].textContent = String(left);
      el['lot-ring'].classList.toggle('is-urgent', left <= 3);
      if (el['lot-call'].textContent !== text) {
        el['lot-call'].textContent = text;
        el['lot-call'].className = 'lot-call' + (s.lot.price && left <= 6 ? ' is-calling' : '');
        if (s.lot.price && (left === 6 || left === 3)) callSound(left === 6 ? 1 : 2);
      }
      var pct = Math.max(0, Math.min(1, (s.lot.endsAt - now) / 15000));
      el['stage'].style.setProperty('--left', pct.toFixed(3));
    }
    if (s.phase === 'result' && s.result) {
      el['reveal-next'].textContent = me && me.host ? '' : T.waitNext;
    }
    if (s.phase === 'duel' && s.duel && s.duel.type === 'seconds' && secondsLocal && secondsLocal.running) {
      var sec = (performance.now() - secondsLocal.t0) / 1000;
      var clock = document.getElementById('duel-clock');
      if (clock) clock.textContent = sec < 1 ? sec.toFixed(2) : '…';
    }
  }
  var ticker = 0;
  function syncTicker() {
    var want = lastState && (lastState.phase === 'vote' || lastState.phase === 'gifts' || lastState.phase === 'lot' || lastState.phase === 'result' || lastState.phase === 'duel' || lastState.phase === 'swap');
    if (want && !ticker) ticker = setInterval(tick, 100);
    if (!want && ticker) { clearInterval(ticker); ticker = 0; }
    tick();
  }

  /* ---------- 我的出價（匿名：只有自己知道是不是最高） ---------- */

  function renderBid(s) {
    if (!you || !you.bidder) return;
    var lot = s.lot;
    el['my-money'].textContent = t('yourMoney', { money: money(you.money) });
    el['retry-note'].hidden = !lot.retry;
    var status = '';
    var own = you.myGift === lot.gift && !you.won;
    if (you.won) status = t('youWon', { gift: giftLabel(s.round.key, you.won) });
    else if (own) status = lot.owner && !lot.open ? T.ownGiftStage : T.ownGift;
    else if (!you.money) status = T.noMoney;
    else if (!lot.open) status = T.waitOpen;
    else if (you.tied) status = T.youTied;
    else if (you.leading) status = T.youLead;
    el['my-status'].textContent = status;
    el['my-status'].className = 'my-status' + (you.leading ? ' is-lead' : you.tied ? ' is-tie' : '');
    var box = el['bid-buttons'];
    box.replaceChildren();
    if (you.won || own) return;
    var blocked = you.leading || you.tied || !lot.open;
    s.steps.forEach(function (step) {
      var price = (lot.price || 0) + step;
      var b = node('button', 'btn btn-lg bid-btn', t('bidStep', { step: step }));
      b.type = 'button';
      b.disabled = blocked || price > you.money;
      b.addEventListener('click', function () { send({ t: 'bid', kind: 'step', step: step }); });
      box.append(b);
    });
    // 全押：錢比最高價多就是加價；剛好一樣就是跟價（同價對決）
    var all = node('button', 'btn btn-lg bid-btn bid-allin', t(you.money === lot.price && lot.price ? 'bidAllInTie' : 'bidAllIn', { money: money(you.money) }));
    all.type = 'button';
    all.disabled = blocked || you.money <= 0 || you.money < lot.price || (you.money === lot.price && !lot.price);
    all.addEventListener('click', function () {
      askConfirm(t('bidAllIn', { money: money(you.money) }), '', t('bidAllIn', { money: money(you.money) }), function () {
        send({ t: 'bid', kind: 'allin' });
      });
    });
    box.append(all);
  }

  /* ---------- 同價對決 ---------- */

  var DUEL_KEYS = { seconds: ['duelSeconds', 'duelSecondsRule'], card: ['duelCard', 'duelCardRule'], popper: ['duelPopper', 'duelPopperRule'] };
  var DUEL_ORDER = ['seconds', 'card', 'popper'];
  var secondsLocal = null; // 秒數對決：自己按開始的時間 { t0, running }

  // 轉盤：一格一格跳、越來越慢，停在伺服器抽到的那一個
  // 對決開場的拉霸：轉 6 圈左右，停在伺服器抽到的遊戲（人多不會有拉炮，就不放進輪子）
  var duelSlotSig = '';
  // 轉盤上的遊戲名字：太長就在空格斷成兩行，再縮字到放得進那一塊扇形（老闆 12/01：英文 Party Popper Roulette 超出去）
  function escapeXml(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function fitWheelLabels(disc, n) {
    var fit = function () {
      disc.querySelectorAll('text.wheel-label').forEach(function (t) {
        var full = t.textContent;
        var room = function (r) { return 2 * r * Math.sin(Math.PI / n) * 0.82; }; // 這個半徑上扇形的寬度，留一點邊
        var width = function () { return t.getComputedTextLength(); };
        if (!width()) return; // 還沒畫出來（隱藏中）就先不動
        var size = 15;
        if (width() > room(58)) {
          var words = full.split(' ');
          if (words.length > 1) {
            // 找讓兩行長度最接近的斷點
            var best = 1, diff = Infinity;
            for (var w = 1; w < words.length; w += 1) { var d = Math.abs(words.slice(0, w).join(' ').length - words.slice(w).join(' ').length); if (d < diff) { diff = d; best = w; } }
            t.textContent = '';
            [words.slice(0, best).join(' '), words.slice(best).join(' ')].forEach(function (line, li) {
              var ts = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
              ts.setAttribute('x', '0'); ts.setAttribute('dy', li ? '1.1em' : '-0.55em'); ts.textContent = line; t.appendChild(ts);
            });
          }
        }
        // 兩行的話上面那行離圓心比較近、比較窄，用內側半徑算
        var limit = t.querySelector('tspan') ? room(50) : room(58);
        var widest = function () { var ts = t.querySelectorAll('tspan'); if (!ts.length) return width(); var m = 0; ts.forEach(function (x) { m = Math.max(m, x.getComputedTextLength()); }); return m; };
        while (size > 9 && widest() > limit) { size -= 0.5; t.setAttribute('font-size', String(size)); }
      });
    };
    fit();
    requestAnimationFrame(fit);
  }
  function spinWheel(duel) {
    var sig = duel.type + '|' + duel.players.join() + '|' + duel.at; // 每一場對決都要重轉（同樣的人、同樣的遊戲再來一次也要轉）
    if (duelSlotSig === sig) return;
    duelSlotSig = sig;
    var opts = duel.players.length <= 4 ? DUEL_ORDER : DUEL_ORDER.filter(function (k) { return k !== 'popper'; });
    // 圓盤：每個遊戲一塊扇形（3 個遊戲各 120°；2 個各 180° 太單調，就每個遊戲放兩塊共 4 塊）
    var slices = opts.length === 2 ? opts.concat(opts) : opts;
    var n = slices.length, R = 100, colors = ['#d9473a', '#3fa37f', '#ffc628', '#fff6e3']; // 聖誕紅、綠、金、奶油白（跟主畫面同一套）
    var svg = '<svg viewBox="-104 -104 208 208" aria-hidden="true">';
    slices.forEach(function (k, i) {
      var a0 = (i / n) * Math.PI * 2 - Math.PI / 2, a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2;
      var large = a1 - a0 > Math.PI ? 1 : 0;
      svg += '<path d="M0 0L' + (R * Math.cos(a0)).toFixed(2) + ' ' + (R * Math.sin(a0)).toFixed(2) + 'A' + R + ' ' + R + ' 0 ' + large + ' 1 ' + (R * Math.cos(a1)).toFixed(2) + ' ' + (R * Math.sin(a1)).toFixed(2) + 'Z" fill="' + colors[i % colors.length] + '" stroke="#22222c" stroke-width="3"/>';
      var mid = (a0 + a1) / 2, deg = mid * 180 / Math.PI + 90;
      svg += '<text class="wheel-label" x="0" y="0" transform="rotate(' + deg.toFixed(1) + ') translate(0 -58)" text-anchor="middle" dominant-baseline="middle" font-size="15" font-weight="900" fill="' + (i % colors.length < 2 ? '#ffffff' : '#22222c') + '">' + escapeXml(T[DUEL_KEYS[k][0]]) + '</text>';
    });
    svg += '<circle r="100" fill="none" stroke="#22222c" stroke-width="5"/>';
    for (var b = 0; b < 16; b += 1) { var ba = b / 16 * Math.PI * 2; svg += '<circle cx="' + (92 * Math.cos(ba)).toFixed(1) + '" cy="' + (92 * Math.sin(ba)).toFixed(1) + '" r="3.2" fill="' + (b % 2 ? '#ffffff' : '#ffe58a') + '" stroke="#22222c" stroke-width="1.2"/>'; }
    svg += '</svg>';
    var disc = el['duel-reel'];
    disc.innerHTML = svg;
    fitWheelLabels(disc, n);
    // 停在伺服器抽到的遊戲：那一塊的中心轉到最上面（指針在上面），多轉 6 圈
    var idx = slices.indexOf(duel.type);
    if (opts.length === 2 && Math.random() < 0.5) idx += 2;
    var center = (idx + 0.5) * (360 / n);
    var jitter = (Math.random() - 0.5) * (360 / n) * 0.5;
    var end = 360 * 6 - center + jitter;
    // 用 requestAnimationFrame 自己轉（CSS 轉場在元素剛顯示、或背景分頁時會被跳過，老闆 11/30：輪盤沒轉）
    var ms = 4000;
    disc.style.transition = 'none';
    var t0 = performance.now();
    (function frame(now) {
      if (duelSlotSig !== sig) return;
      var p = Math.min(1, (now - t0) / ms);
      var eased = 1 - Math.pow(1 - p, 3.2);
      disc.style.transform = 'rotate(' + (end * eased).toFixed(2) + 'deg)';
      if (p < 1) requestAnimationFrame(frame);
    })(t0);
    var ticks = 36;
    for (var k = 1; k <= ticks; k += 1) setTimeout(tickSound, (1 - Math.cbrt(1 - k / ticks)) * ms * 0.95);
    el['duel-picked'].hidden = true;
    setTimeout(function () {
      if (duelSlotSig !== sig) return;
      gavelSound();
      // 停在結果：下面跳出「就玩 ○○！」，停 3 秒多才進遊戲
      el['duel-picked'].textContent = t('duelPicked', { game: T[DUEL_KEYS[duel.type][0]] });
      el['duel-picked'].hidden = false;
    }, ms + 60);
  }

  function renderDuel(s) {
    var d = s.duel;
    var mine = d.players.indexOf(me.id) >= 0;
    el['duel-who'].replaceChildren();
    // 人多（5 人以上）：名字標籤改成小頭像格子
    el['duel-who'].classList.toggle('is-many', d.players.length > 4);
    d.players.forEach(function (id) {
      var p = playerOf(id);
      var chip = node('span', 'duel-who-chip');
      chip.append(avatarSvg(p.avatar, 30, p.nickname), node('b', '', p.nickname));
      el['duel-who'].append(chip);
    });
    el['duel-who'].append(node('span', 'duel-who-price', t('duelPrice', { price: money(s.lot.price) })));
    if (me.screen) {
      var sd = el['stage-duel'];
      sd.replaceChildren(node('h2', 'duel-title', T.duelTitle), el['duel-who'].cloneNode(true));
    }
    // 開場轉拉霸；轉完（開始玩）就只留決定的那個遊戲名字
    el['duel-slot'].hidden = d.stage !== 'intro';
    el['duel-game'].hidden = d.stage === 'intro';
    el['duel-game'].textContent = T[DUEL_KEYS[d.type][0]];
    if (d.stage === 'intro') spinWheel(d);
    el['duel-rule'].textContent = d.stage === 'intro' ? '' : T[DUEL_KEYS[d.type][1]];
    drawDuelArt(d);
    el['duel-winner'].hidden = d.stage !== 'done';
    if (d.stage === 'done') el['duel-winner'].textContent = t('duelWinner', { nickname: nameOf(d.winner) });
    if (me.host) el['duel-force'].hidden = d.stage !== 'play';
    var stage = el['duel-stage'];
    var actions = el['duel-actions'];
    stage.replaceChildren();
    actions.replaceChildren();
    if (d.stage === 'intro') return;
    var data = d.data;
    if (d.type === 'seconds') {
      var tgt = node('div', 'target-card');
      var tn = node('b', 'target-num', String(data.target));
      tn.append(node('small', '', T.secondsUnit));
      tgt.append(node('span', 'target-label', T.secondsTargetLabel), tn);
      stage.append(tgt);
      var mineDone = data.done.indexOf(me.id) >= 0;
      if (mine && !mineDone && d.stage === 'play') {
        var clock = node('p', 'duel-clock', secondsLocal && secondsLocal.running ? '…' : '0.00');
        clock.id = 'duel-clock';
        stage.append(clock);
        var b = node('button', 'btn btn-lg btn-solid btn-block', secondsLocal && secondsLocal.running ? T.secondsStop : T.secondsStart);
        b.type = 'button';
        b.addEventListener('click', function () {
          if (!secondsLocal || !secondsLocal.running) {
            secondsLocal = { t0: performance.now(), running: true };
            render();
            return;
          }
          var time = (performance.now() - secondsLocal.t0) / 1000;
          secondsLocal = { running: false, time: time };
          send({ t: 'duelSeconds', time: time });
          render();
        });
        actions.append(b);
      } else if (mine && secondsLocal && secondsLocal.time != null && d.stage === 'play') {
        stage.append(node('p', 'duel-note', t('secondsDone', { time: secondsLocal.time.toFixed(2) })));
      }
      if (d.stage === 'play') stage.append(node('p', 'hint', t('secondsWaiting', { n: data.done.length, total: d.players.length })));
      if (data.times) {
        var ul = node('ul', 'duel-list');
        d.players.forEach(function (id) {
          ul.append(node('li', id === d.winner ? 'is-win' : '', t('duelTimeLine', { nickname: nameOf(id), time: data.times[id] != null ? data.times[id].toFixed(2) : '—' })));
        });
        stage.append(ul);
      }
    }
    if (d.type === 'card') {
      var byIndex = {};
      Object.keys(data.picks).forEach(function (id) { byIndex[data.picks[id]] = id; });
      var canPick = mine && d.stage === 'play' && !(me.id in data.picks);
      var deck = node('div', 'pick-deck' + (data.count > 8 ? ' is-stacked' : ''));
      deck.style.setProperty('--n', data.count);
      for (var ci = 0; ci < data.count; ci += 1) {
        var who = byIndex[ci];
        var open = d.stage === 'done' && data.values;
        var c = node(canPick && !who ? 'button' : 'div', 'pick-card' + (who ? ' is-taken' : '') + (who === me.id ? ' is-mine' : '') + (open && who ? ' is-open' : '') + (open && who === d.winner ? ' is-win' : ''));
        if (canPick && !who) {
          c.type = 'button';
          (function (idx) { c.addEventListener('click', function () { send({ t: 'duelDraw', index: idx }); }); })(ci);
        }
        c.append(node('span', 'pc-face', open && who ? String(data.values[ci]) : '?'));
        if (who) {
          var wp = playerOf(who);
          var tag = node('span', 'pc-who');
          tag.append(avatarSvg(wp.avatar, 22, wp.nickname), node('b', '', wp.nickname));
          c.append(tag);
        }
        deck.append(c);
      }
      stage.append(deck);
      // 牌太多擺不下：照框的寬度算每張要疊多少
      requestAnimationFrame(function () {
        var cards = deck.children;
        if (!cards.length) return;
        var W = el['duel-panel'].clientWidth - 64, cw = cards[0].offsetWidth, n2 = cards.length;
        var need = n2 * (cw + 8);
        var ov = need > W ? Math.min(cw * 0.7, (need - W) / (n2 - 1) + 8) : 0;
        Array.prototype.forEach.call(cards, function (c, i) { c.style.marginLeft = i && ov ? (-ov + 4) + 'px' : ''; });
      });
      if (d.stage === 'play') {
        stage.append(node('p', 'hint', t('cardWaiting', { n: Object.keys(data.picks).length, total: d.players.length })));
        if (canPick) {
          var draw = node('button', 'btn btn-lg btn-solid btn-block', T.cardRandom);
          draw.type = 'button';
          draw.addEventListener('click', function () { send({ t: 'duelDraw' }); });
          actions.append(draw);
        } else if (mine && me.id in data.picks) stage.append(node('p', 'duel-note', T.cardPicked));
      }
    }
    if (d.type === 'popper') {
      Array.prototype.forEach.call(document.querySelectorAll('.duel-who'), function (box) { Array.prototype.forEach.call(box.querySelectorAll('.duel-who-chip'), function (chip, i) {
        var id = d.players[i];
        chip.classList.toggle('is-out', data.out.indexOf(id) >= 0);
        chip.classList.toggle('is-turn', id === data.turn && d.stage === 'play');
      }); });
      if (data.last) {
        stage.append(node('p', 'duel-note' + (data.last.bang ? ' is-bang' : ''), t(data.last.bang ? 'popperBang' : 'popperClick', { nickname: nameOf(data.last.id) })));
        var lastKey = data.out.length + '|' + data.index;
        if (lastKey !== lastPopper) {
          lastPopper = lastKey;
          if (data.last.bang) bangSound();
          else clickSound();
        }
      }
      if (d.stage === 'play') {
        stage.append(node('p', 'duel-big', t('popperTurn', { nickname: nameOf(data.turn) })));
        if (data.turn === me.id) {
          var pull = node('button', 'btn btn-lg btn-solid btn-block pull-btn', T.popperPull);
          pull.type = 'button';
          pull.addEventListener('click', function () { send({ t: 'duelPull' }); });
          actions.append(pull);
        }
      }
    }
    if (!mine && d.stage === 'play' && !me.host && !me.screen) stage.append(node('p', 'hint', T.duelWatch));
  }
  var CARD = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  /* ---------- 剩下自己的禮物：轉輪盤（亮框在其他人的頭像之間跳，停在伺服器抽到的那個人） ---------- */
  var swapSpinState = { sig: '', done: false, on: null };
  function renderSwap(s) {
    var w = s.swap;
    var self = playerOf(w.id);
    el['swap-title'].textContent = t('swapTitle', { nickname: self.nickname, gift: giftLabel(s.round.key, w.gift) });
    el['swap-desc'].textContent = t('swapDesc', { nickname: self.nickname });
    var wheel = el['swap-wheel'];
    if (wheel.dataset.sig !== w.pool.join()) {
      wheel.dataset.sig = w.pool.join();
      wheel.replaceChildren();
      w.pool.forEach(function (id) {
        var p = playerOf(id);
        var li = node('li', '');
        li.dataset.id = id;
        li.append(avatarSvg(p.avatar, 56, p.nickname), node('span', '', p.nickname));
        wheel.append(li);
      });
    }
    var mine = me.id === w.id;
    el['swap-spin'].hidden = !(mine && !w.target);
    if (!w.target) {
      swapSpinState = { sig: '', done: false, on: null };
      applySwapSpin();
      el['swap-status'].textContent = mine ? T.swapYourTurn : t('swapWait', { nickname: self.nickname });
      return;
    }
    var sig = w.target + '|' + w.at;
    if (swapSpinState.sig !== sig) {
      swapSpinState = { sig: sig, done: false, on: null };
      el['swap-status'].textContent = T.voteSlotSpinning;
      var pool = w.pool;
      var total = pool.length * 4 + pool.indexOf(w.target);
      var k = 0;
      (function step() {
        if (swapSpinState.sig !== sig) return;
        swapSpinState.on = pool[k % pool.length];
        applySwapSpin();
        tickSound();
        if (k >= total) {
          swapSpinState.done = true;
          applySwapSpin();
          gavelSound();
          el['swap-status'].textContent = t('swapPicked', { nickname: nameOf(w.target) });
          return;
        }
        k += 1;
        setTimeout(step, 60 + Math.pow(k / total, 3) * 380);
      })();
    }
  }
  function applySwapSpin() {
    Array.prototype.forEach.call(el['swap-wheel'].children, function (li) {
      li.classList.toggle('is-spin', li.dataset.id === swapSpinState.on && !swapSpinState.done);
      li.classList.toggle('is-win', li.dataset.id === swapSpinState.on && swapSpinState.done);
    });
  }

  /*
   * 對決的小畫面（老闆 11/30：要有遊戲畫面）：秒數＝碼錶（首頁秒數挑戰那支）、
   * 拉炮＝俄羅斯輪盤的拉炮（games/roulette 的 popperArt，表情跟著喀／砰換）＋ 6 格彈夾、抽牌＝兩張牌
   */
  var POP_FACE = { idle: 'smile', safe: 'happy', pop: 'wow' };
  function popperArt(state) {
    var W = window.Woohop;
    var deco = state === 'pop'
      ? ['M96 50q8-14 4-24t6-20', 'M100 54q14-6 22-2t18-8', 'M98 58q16 4 24 14t20 4', 'M92 48q-2-14 -10-20t-6-18', 'M102 52q12-16 24-14'].map(function (dd, i) {
        return '<path d="' + dd + '" fill="none" stroke="' + ['#FFC628', '#7489E6', '#4FB59A', '#EE7B6A', '#F3A4FB'][i] + '" stroke-width="5" stroke-linecap="round"/>';
      }).join('') + W.dot(132, 22, '#FF9419', 4) + W.dot(146, 44, '#7489E6', 3.5) + W.dot(150, 76, '#FFC628', 4) + W.plus(76, 16, '#EE7B6A', 4) + W.burst(140, 60, '#FFC628')
      : W.ring(136, 30, '#7489E6') + W.plus(28, 34, '#4FB59A') + W.dot(146, 92, '#FFC628', 4);
    var stripes = '<path d="M26 78l41 41M63 42l43 43" fill="none" stroke="#e48aee" stroke-width="9"/>';
    return W.ground + deco +
      '<path d="M30 114q-10 2-10 6" fill="none" ' + W.K + '/>' +
      W.body('<path d="M30 114L75 31L117 73Z"/>', '#F3A4FB', stripes) +
      W.body('<ellipse cx="96" cy="52" rx="30" ry="10" transform="rotate(45 96 52)"/>', '#FFC628', '', false) +
      W.makeFace(POP_FACE[state] || 'smile', 67, 80, 1.5);
  }
  function cardsArt() {
    var W = window.Woohop;
    return W.ground + W.burst(26, 28, '#FFC628') + W.ring(142, 26, '#EE7B6A') + W.dot(150, 100, '#4FB59A', 4) +
      '<g transform="rotate(-14 66 74)">' + W.body('<rect x="38" y="30" width="56" height="80" rx="10"/>', '#ffffff', '', false) +
      '<text x="52" y="50" text-anchor="middle" font-size="16" font-weight="900" fill="#EE7B6A" font-family="Fredoka, Nunito, sans-serif">99</text></g>' +
      '<g transform="rotate(12 96 74)">' + W.body('<rect x="68" y="30" width="56" height="80" rx="10"/>', '#7489E6', '<path d="M106 20h30v100h-30z" fill="#5c70cf"/>') +
      W.makeFace('grin', 96, 66, 1.4) + '</g>';
  }
  function drawDuelArt(d) {
    var box = el['duel-art'];
    var W = window.Woohop;
    var state = 'idle';
    if (d.type === 'popper' && d.data && d.data.last) state = d.data.last.bang ? 'pop' : 'safe';
    if (d.type === 'popper' && d.stage === 'done') state = 'pop';
    var key = d.type + '|' + state;
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      var inner = d.type === 'seconds' ? W.art.seconds() : d.type === 'card' ? cardsArt() : popperArt(state);
      box.innerHTML = '<svg viewBox="0 0 160 126" aria-hidden="true">' + inner + '</svg>';
      box.classList.toggle('is-shake', d.type === 'popper' && state === 'pop');
    }
    box.hidden = d.stage === 'intro';
    // 拉炮：6 格彈夾，拉過的打勾、下一格亮起來
    var cyl = el['duel-cylinder'];
    cyl.hidden = d.type !== 'popper' || d.stage !== 'play';
    if (!cyl.hidden) {
      cyl.replaceChildren();
      for (var i = 0; i < 6; i += 1) cyl.append(node('li', i < d.data.index ? 'is-safe' : i === d.data.index ? 'is-next' : ''));
    }
  }
  var lastPopper = '';

  /* ---------- 結果 ---------- */

  function renderDone(s) {
    var results = s.results || [];
    var spent = {};
    results.forEach(function (r) { spent[r.winner] = (spent[r.winner] || 0) + r.price; });
    var topId = Object.keys(spent).sort(function (a, b) { return spent[b] - spent[a]; })[0];
    // 不放「最敢花」（老闆 11/30）
    el['top-spender'].replaceChildren();
    var tree = document.getElementById('done-tree');
    if (tree && !tree.firstChild) tree.innerHTML = '<svg viewBox="0 0 220 170">' + xmasArt() + '</svg>';
    if (me.screen) { el['results-list'].hidden = true; renderDoneRing(s, spent); return; }
    el['results-list'].hidden = false;
    var list = el['results-list'];
    list.replaceChildren();
    // 自己的一定排最上面（老闆 12/02）
    s.players.filter(function (p) { return p.bidder; }).sort(function (a, b) { return (b.id === me.id) - (a.id === me.id); }).forEach(function (p) {
      var li = node('li', p.id === me.id ? 'is-me' : '');
      var head = node('div', 'res-head');
      head.append(avatarSvg(p.avatar, 32, p.nickname), node('b', '', p.nickname));
      li.append(head);
      var mine = results.filter(function (r) { return r.winner === p.id; });
      // 天使與惡魔：兩件左右並排，只寫誰帶的，不寫花多少（老闆 12/02）
      if (mine.some(function (r) { return r.round === 'angel' || r.round === 'devil'; })) {
        var pair = node('div', 'res-pair');
        mine.forEach(function (r) {
          var card = node('div', 'res-gift res-pair-gift is-' + r.round);
          var top = node('div', 'rp-top');
          if (r.round === 'angel' || r.round === 'devil') top.append(roundMark(r.round));
          top.append(node('b', '', giftLabel(r.round, r.gift)));
          card.append(top);
          if (r.owner) card.append(node('small', 'rp-owner', t('resultOwner', { nickname: nameOf(r.owner) })));
          if (r.line) card.append(node('q', 'res-line', t('resultLine', { text: r.line })));
          pair.append(card);
        });
        li.append(pair);
        list.append(li);
        return;
      }
      var gifts = node('div', 'res-gifts');
      mine.forEach(function (r) {
        var tag = node('span', 'res-gift is-' + r.round);
        if (r.round === 'angel' || r.round === 'devil') tag.append(roundMark(r.round));
        tag.append(document.createTextNode(giftLabel(r.round, r.gift) + (r.owner ? t('resultFrom', { nickname: nameOf(r.owner) }) : '') + '・' + (r.price ? t('price', { price: money(r.price) }) : T.resultFree) +
          (r.how === 'duel' ? t('resultHowWrap', { how: T.resultHowDuel }) : r.how === 'auto' ? t('resultHowWrap', { how: T.resultHowAuto }) : r.how === 'swap' ? t('resultHowWrap', { how: T.resultHowSwap }) : r.how === 'ladder' ? t('resultHowWrap', { how: T.resultHowLadder }) : '')));
        gifts.append(tag);
      });
      li.append(gifts);
      // 匿名爆料：主人寫的那一句也列出來（老闆 12/10）
      mine.forEach(function (r) { if (r.line) li.append(node('q', 'res-line', t('resultLine', { text: r.line }))); });
      li.append(node('small', '', t('resultSpent', { money: money(spent[p.id] || 0), left: money(s.money ? s.money[p.id] : 0) })));
      list.append(li);
    });
  }

  /*
   * 主畫面的結果：卡片牆（老闆 11/30：圍成圈人一多左右會擠）。
   * 一人一張卡：頭像、名字、拿到誰的禮物、花多少；照「禮物傳遞」順序排，卡片一張一張彈出來。
   * 欄數照人數算（3 人 3 欄、8 人 4 欄、20 人 6 欄、40 人 9 欄），一個畫面放得下
   */
  function renderDoneRing(s, spent) {
    var box = el['done-ring'];
    box.hidden = false;
    var results = s.results || [];
    var firstRound = results.length ? results[0].round : 'normal';
    var link = {};
    results.forEach(function (r) { if (r.round === firstRound && r.owner) link[r.owner] = r.winner; });
    var ids = s.players.filter(function (p) { return p.bidder; }).map(function (p) { return p.id; });
    var order = [];
    var seen = {};
    ids.forEach(function (start) {
      var cur = start;
      while (cur && !seen[cur]) { seen[cur] = true; order.push(cur); cur = link[cur]; }
    });
    var n = order.length;
    box.className = 'done-ring done-wall';
    box.replaceChildren();
    order.forEach(function (id, i) {
      var p = playerOf(id);
      var card = node('div', 'wall-card');
      card.style.animationDelay = (0.15 + i * Math.min(0.12, 2.4 / n)) + 's';
      card.style.setProperty('--tilt', ((i % 3) - 1) * 1.6 + 'deg');
      card.append(avatarSvg(p.avatar, 64, p.nickname), node('b', 'rn-name', p.nickname));
      results.filter(function (r) { return r.winner === id; }).forEach(function (r) {
        var chip = node('span', 'rn-gift is-' + r.round);
        // 天使與惡魔：前面加圖示和「天使／惡魔」，顏色也拉開（老闆 12/02：結算看不出哪件是哪一輪）
        if (r.round === 'angel' || r.round === 'devil') chip.append(roundMark(r.round));
        var pairChip = r.round === 'angel' || r.round === 'devil';
        chip.append(node('span', 'rn-gift-t', r.owner ? t(pairChip ? 'resultOwner' : 'ringGot', { nickname: nameOf(r.owner) }) : giftLabel(r.round, r.gift)));
        card.append(chip);
        if (r.line) card.append(node('q', 'rn-line', t('resultLine', { text: r.line })));
      });
      // 主畫面不寫花多少（老闆 12/10：只看拿到誰的、寫了什麼；價錢留在手機上）
      box.append(card);
    });
    fitWall(box, n);
  }

  /*
   * 結果牆依「人數＋這個螢幕實際的大小」排（老闆 12/01：螢幕矮一點就超出去）：
   * 先挑讓卡片最大的欄數（卡片大約寬 1、高 1.2），再把整體縮放（--s）縮到剛好放得下。
   */
  /*
   * 主畫面大廳左卡：語言比較長（德文、法文）或螢幕比較矮時，QR 跟房號一起縮到放得下（老闆 12/01）
   */
  // 大廳左卡放不下就整體縮：共用的 WoohopParty.fitLobbyCard
  function fitLobbyCard() { WoohopParty.fitLobbyCard(); }

  function fitWall(box, n) {
    var fit = function () {
      box.style.maxWidth = 'none'; // 先放開寬度再量，不然螢幕變大時會被上一次的寬度卡住
      var W = box.clientWidth - 36, H = box.clientHeight - 26;
      if (!W || !H || !n) return;
      var best = 1, bestSize = 0;
      for (var c = 1; c <= Math.min(n, 12); c += 1) {
        var r = Math.ceil(n / c);
        var size = Math.min((W - (c - 1) * 14) / c, (H - (r - 1) * 14) / r / 1.2);
        if (size > bestSize) { bestSize = size; best = c; }
      }
      box.style.setProperty('--cols', best);
      var sc = Math.min(1.25, bestSize / 190);
      for (var k = 0; k < 40; k += 1) {
        box.style.setProperty('--s', sc.toFixed(3));
        box.style.maxWidth = Math.round(best * 250 * sc + 36) + 'px';
        if (box.scrollHeight <= box.clientHeight + 1 && box.scrollWidth <= box.clientWidth + 1) break;
        sc *= 0.94;
      }
    };
    requestAnimationFrame(fit);
    if (!box.dataset.fitBound) { box.dataset.fitBound = '1'; window.addEventListener('resize', function () { if (box.isConnected && !box.hidden) fit(); }); }
  }

  /* 寫介紹的插圖：一支有表情的手機，螢幕上是聊天泡泡，旁邊冒出「…」，右下一枝黃色鉛筆（色塊、不用線條） */
  function writeArt() {
    return '<ellipse cx="130" cy="172" rx="80" ry="6" fill="rgba(0,0,0,.1)"/>' +
      // 手機
      '<rect x="78" y="14" width="96" height="152" rx="18" fill="#3a3f6b"/>' +
      '<rect x="86" y="30" width="80" height="112" rx="8" fill="#ffffff"/>' +
      '<rect x="114" y="20" width="24" height="5" rx="2.5" fill="#22264a"/>' +
      // 聊天泡泡
      '<rect x="94" y="40" width="50" height="14" rx="7" fill="#c3d1fb"/>' +
      '<rect x="108" y="60" width="50" height="14" rx="7" fill="#ffc628"/>' +
      '<rect x="94" y="80" width="40" height="14" rx="7" fill="#c3d1fb"/>' +
      '<rect x="94" y="104" width="64" height="26" rx="8" fill="#eef2ff"/>' +
      '<rect x="100" y="114" width="3" height="10" rx="1.5" fill="#7489E6"><animate attributeName="opacity" values="1;0;1" dur="1s" repeatCount="indefinite"/></rect>' +
      // 手機下面的表情
      '<circle cx="114" cy="153" r="2.6" fill="#ffffff"/><circle cx="138" cy="153" r="2.6" fill="#ffffff"/>' +
      '<path d="M120 156q6 5 12 0" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>' +
      // 「…」對話框
      '<rect x="168" y="22" width="62" height="34" rx="14" fill="#ffffff"/><path d="M176 52l-10 12 18-8z" fill="#ffffff"/>' +
      '<circle cx="186" cy="39" r="4" fill="#ee7b6a"/><circle cx="199" cy="39" r="4" fill="#ee7b6a"/><circle cx="212" cy="39" r="4" fill="#ee7b6a"/>' +
      // 鉛筆
      '<g transform="rotate(-38 48 120)"><rect x="20" y="112" width="70" height="16" rx="3" fill="#FFC628"/><rect x="20" y="112" width="70" height="5" fill="#ffd95e"/>' +
      '<rect x="12" y="112" width="12" height="16" rx="3" fill="#f3a4fb"/><path d="M90 112l16 8-16 8z" fill="#f6d7b0"/><path d="M101 117.5l5 2.5-5 2.5z" fill="#22222c"/></g>' +
      // 小星星
      '<path d="M226 92l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#7489E6"/><circle cx="40" cy="40" r="5" fill="#4FB59A"/>';
  }

  /* 填號碼的插圖：一個大禮物，緞帶上掛一張寫著號碼的吊牌，旁邊一枝麥克筆 */
  function tagArt() {
    return '<g transform="translate(10 10) scale(1.05)">' + giftBox('#EE7B6A', '', 'happy', 'normal') + '</g>' +
      // 吊牌的繩子＋吊牌
      '<path d="M96 60q30 6 52 30" fill="none" stroke="#c98a1a" stroke-width="3" stroke-linecap="round"/>' +
      '<g transform="rotate(14 172 112)"><path d="M146 88h52a8 8 0 0 1 8 8v40a8 8 0 0 1-8 8h-52l-14-28z" fill="#ffffff"/>' +
      '<circle cx="146" cy="116" r="4" fill="#d6dcf0"/>' +
      '<text x="176" y="128" text-anchor="middle" font-size="34" font-weight="800" fill="#22222c" font-family="Fredoka, Nunito, sans-serif">3</text></g>' +
      // 麥克筆
      '<g transform="rotate(32 222 60)"><rect x="196" y="52" width="58" height="16" rx="5" fill="#4FB59A"/><rect x="236" y="52" width="18" height="16" rx="5" fill="#2f8f74"/><path d="M196 54l-12 6 12 6z" fill="#22222c"/></g>' +
      '<path d="M30 30l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#FFC628"/><circle cx="238" cy="150" r="5" fill="#7489E6"/>';
  }

  // 聖誕快樂插圖：一棵色塊聖誕樹（不用線條，跟禮物盒同一套）＋樹下兩個禮物
  function xmasArt() {
    var tree = '<ellipse cx="110" cy="160" rx="78" ry="7" fill="rgba(0,0,0,.1)"/>' +
      '<rect x="100" y="126" width="20" height="30" rx="3" fill="#9a6b3f"/>' +
      '<path d="M110 70L170 134H50Z" fill="#3fa37f"/><path d="M110 70L170 134H110Z" fill="#348c6c"/>' +
      '<path d="M110 44L158 104H62Z" fill="#4fb59a"/><path d="M110 44L158 104H110Z" fill="#43a086"/>' +
      '<path d="M110 22L146 74H74Z" fill="#5cc4a6"/><path d="M110 22L146 74H110Z" fill="#4fb09a"/>' +
      '<path d="M110 6l5 10 11 1-8 8 2 11-10-5-10 5 2-11-8-8 11-1z" fill="#FFC628"/>' +
      '<circle cx="92" cy="92" r="5" fill="#EE7B6A"/><circle cx="128" cy="84" r="5" fill="#7489E6"/><circle cx="104" cy="118" r="5" fill="#FFC628"/><circle cx="140" cy="120" r="5" fill="#F3A4FB"/><circle cx="80" cy="124" r="5" fill="#7489E6"/><circle cx="116" cy="56" r="4" fill="#EE7B6A"/>';
    var g1 = '<g transform="translate(-6 78) scale(.55)">' + giftBox('#EE7B6A', '', 'happy', 'normal') + '</g>';
    var g2 = '<g transform="translate(138 84) scale(.5)">' + giftBox('#7489E6', '', 'grin', 'normal') + '</g>';
    return tree + g1 + g2;
  }

  /* ---------- 插圖：包好的禮物（天使有光環、惡魔有角） ---------- */

  /* 聖誕禮物盒：向量色塊、不用線條（老闆 11/28）。盒蓋上一片冬青葉＋紅果子；天使有光環、惡魔有角 */
  /* ---------- 天使與惡魔：每一輪的開場、中場、爬梯子（老闆 12/02） ---------- */

  // 開場插圖：色塊、不描線（聖誕圖示的規則）。動畫掛在 class 上（app.css 的 .ra-*）
  function sparkle(x, y, r, delay) {
    return '<path class="ra-spark" style="animation-delay:' + delay + 's;transform-origin:' + x + 'px ' + y + 'px" d="M' + x + ' ' + (y - r) + 'Q' + (x + r * 0.22) + ' ' + (y - r * 0.22) + ' ' + (x + r) + ' ' + y + 'Q' + (x + r * 0.22) + ' ' + (y + r * 0.22) + ' ' + x + ' ' + (y + r) + 'Q' + (x - r * 0.22) + ' ' + (y + r * 0.22) + ' ' + (x - r) + ' ' + y + 'Q' + (x - r * 0.22) + ' ' + (y - r * 0.22) + ' ' + x + ' ' + (y - r) + 'z" fill="#fff"/>';
  }
  function wingPath() {
    // 左邊的翅膀（三層羽毛），根部在 (84,112)
    return '<path d="M86 104C64 66 22 56 4 76c13 3 17 10 9 18 15 1 19 9 11 17 16 0 22 8 18 16 21-4 36-12 44-23z" fill="#ffffff"/>' +
      '<path d="M86 108C70 86 44 80 30 88c10 3 12 9 6 14 12 1 15 7 9 13 13 1 18 6 15 12 13-3 21-9 26-19z" fill="#eaf0ff"/>';
  }
  function angelArt() {
    // 後面的光：從中間漸層到邊緣消失（老闆 12/02：不要一塊明顯的圓）
    return '<defs><radialGradient id="ra-glow-a"><stop offset="0" stop-color="#fffbe0"/><stop offset=".45" stop-color="#fff2a8" stop-opacity=".75"/><stop offset="1" stop-color="#fff2a8" stop-opacity="0"/></radialGradient></defs>' +
      '<circle class="ra-glow" cx="120" cy="110" r="112" fill="url(#ra-glow-a)"/>' +
      '<g class="ra-wing ra-wing-l">' + wingPath() + '</g>' +
      '<g transform="translate(240 0) scale(-1 1)"><g class="ra-wing ra-wing-r">' + wingPath() + '</g></g>' +
      '<g transform="translate(40 52)">' + giftBox('#F7A8C8', '★', 'happy', 'normal') + '</g>' +
      // 光環：飄在禮物上面，一閃一閃
      '<g class="ra-halo"><path fill-rule="evenodd" d="M90 46a30 9 0 1 0 60 0a30 9 0 1 0-60 0zM100 46a20 4.6 0 1 0 40 0a20 4.6 0 1 0-40 0z" fill="#FFC628"/><ellipse cx="108" cy="41" rx="6" ry="1.6" fill="#fff6c9"/></g>' +
      sparkle(28, 40, 9, 0.2) + sparkle(212, 52, 11, 0.7) + sparkle(200, 160, 8, 1.1) + sparkle(40, 166, 7, 0.5) + sparkle(178, 24, 6, 1.4);
  }
  function devilArt() {
    var puffs = '';
    [[40, 182, 18, 0], [80, 190, 22, 0.15], [124, 192, 24, 0.05], [168, 188, 22, 0.2], [204, 180, 17, 0.1]].forEach(function (p) {
      puffs += '<circle class="ra-smoke" style="animation-delay:' + p[3] + 's;transform-origin:' + p[0] + 'px ' + p[1] + 'px" cx="' + p[0] + '" cy="' + p[1] + '" r="' + p[2] + '" fill="#b9a6d9"/>';
    });
    return '<defs><radialGradient id="ra-glow-d"><stop offset="0" stop-color="#ff7a8a"/><stop offset=".45" stop-color="#ff4d6d" stop-opacity=".55"/><stop offset="1" stop-color="#ff4d6d" stop-opacity="0"/></radialGradient></defs>' +
      '<circle class="ra-glow is-devil" cx="120" cy="112" r="112" fill="url(#ra-glow-d)"/>' +
      // 尾巴（在禮物後面左右甩）：粗色塊＋箭頭
      '<g class="ra-tail"><path d="M150 160c34 8 52-12 46-34-4-14 4-24 14-26" fill="none" stroke="#D93A3A" stroke-width="9" stroke-linecap="round"/><path d="M204 88l20 6-14 16z" fill="#D93A3A"/></g>' +
      // 三叉戟
      '<g class="ra-fork"><rect x="20" y="70" width="8" height="120" rx="4" fill="#7a1f1f"/><path d="M8 78V58l6 6V44l10 14 10-14v20l6-6v20z" fill="#D93A3A"/></g>' +
      '<g transform="translate(40 52)">' + giftBox('#5b4b8a', '?', 'grin', 'devil') +
      // 壞壞的眉毛＋一顆小虎牙
      '<path d="M88 76l13 6v-5l-12-5z" fill="#22222c"/><path d="M120 76l-13 6v-5l12-5z" fill="#22222c"/><path d="M100 93h5l-2.5 5z" fill="#ffffff"/></g>' +
      puffs;
  }
  // 中場插圖：一疊金幣＋一個空錢包
  // 中場／統計插圖：拍賣槌敲在圓木座上（老闆 12/02：錢幣錢包太醜）
  function breakArt() {
    var K = 'stroke="#22222c" stroke-width="4" stroke-linejoin="round"';
    return '<ellipse cx="100" cy="130" rx="60" ry="5" fill="rgba(0,0,0,.12)"/>' +
      // 木座（側視，跟槌子同一個視角，老闆 12/02：視角怪）：上面一片小圓台、下面一塊底座
      '<rect x="48" y="108" width="104" height="18" rx="6" fill="#a86b34" ' + K + '/>' +
      '<rect x="64" y="99" width="72" height="12" rx="5" fill="#d39a5c" ' + K + '/>' +
      '<path d="M58 117h84" stroke="#8a5426" stroke-width="3" stroke-linecap="round"/>' +
      // 敲下去的光線
      '<g class="ba-hit" stroke="#FFC628" stroke-width="5" stroke-linecap="round" fill="none"><path d="M44 84l-10-8M40 98H26M156 84l10-8M160 98h14"/></g>' +
      // 槌子（側視）：敲下去那一刻槌頭直立、平面敲在木座上，握把往右上；整組繞握把尾端轉
      '<g class="ba-gavel">' +
        '<path d="M96 64L160 46" stroke="#22222c" stroke-width="16" stroke-linecap="round"/>' +
        '<path d="M96 64L160 46" stroke="#c98a4b" stroke-width="9" stroke-linecap="round"/>' +
        '<rect x="70" y="41" width="30" height="52" rx="8" fill="#8a5426" ' + K + '/>' +
        '<rect x="67" y="37" width="36" height="11" rx="4" fill="#FFC628" ' + K + '/>' +
        '<rect x="67" y="87" width="36" height="11" rx="4" fill="#FFC628" ' + K + '/>' +
        '<path d="M78 52v30" stroke="#a8693a" stroke-width="4" stroke-linecap="round"/>' +
      '</g>';
  }


  var roundSig = '';
  function renderRound(s) {
    var k = s.round.key;
    var panel = el['round-panel'];
    el['round-chip'].textContent = t('roundChip', { n: s.round.index + 1 });
    el['round-title'].textContent = k === 'devil' ? T.roundOpenDevilTitle : T.roundOpenAngelTitle;
    el['round-desc'].textContent = k === 'devil' ? T.roundOpenDevilDesc : T.roundOpenAngelDesc;
    el['round-tip'].textContent = k === 'devil' ? T.roundOpenDevilTip : T.roundOpenAngelTip;
    var sig = k + '|' + s.round.index;
    if (sig === roundSig) return;
    roundSig = sig;
    el['round-art'].innerHTML = '<svg viewBox="0 0 240 200">' + (k === 'devil' ? devilArt() : angelArt()) + '</svg>';
    // 換輪才重播進場動畫（同一輪收到新狀態不重播）
    panel.className = 'panel round-panel is-' + k;
    void panel.offsetWidth;
    panel.classList.add('is-in');
  }

  /* 禮物一覽（匿名爆料）：號碼＋那一句，一次看完，自己帶的標出來 */
  var giftsSig = '';
  function renderGifts(s) {
    var gl = s.giftList;
    var key = s.round.key;
    el['gifts-tag'].textContent = T[key === 'angel' ? 'roundAngel' : key === 'devil' ? 'roundDevil' : 'roundNormal'];
    el['gifts-tag'].className = 'round-tag is-' + key;
    el['gifts-tag'].hidden = key !== 'angel' && key !== 'devil';
    el['gifts-question'].textContent = gl.promptKey && PROMPT_TEXT[gl.promptKey] ? T[PROMPT_TEXT[gl.promptKey]] : '';
    var mine = you && you.myGift;
    var sig = key + '|' + mine + '|' + gl.items.map(function (x) { return x.gift + ':' + x.text; }).join('|');
    if (sig === giftsSig) return;
    giftsSig = sig;
    var list = el['gifts-list'];
    list.replaceChildren();
    // 主畫面人多也要一頁放得下：欄數跟著禮物數加，卡片變小（老闆 12/15 問人多長怎樣；上限 40 人）
    var n = gl.items.length;
    list.style.setProperty('--cols', n <= 8 ? 4 : n <= 15 ? 5 : n <= 24 ? 6 : n <= 32 ? 7 : 8);
    el['gifts-panel'].classList.toggle('is-many', n > 8);
    el['gifts-panel'].classList.toggle('is-crowd', n > 20);
    gl.items.forEach(function (x) {
      var li = node('li', 'gift-card' + (x.gift === mine ? ' is-mine' : ''));
      var art = node('div', 'gift-card-art');
      art.setAttribute('aria-hidden', 'true');
      art.innerHTML = '<svg viewBox="0 0 160 126">' + giftBox(key === 'devil' ? '#5b4b8a' : GIFT_COLORS[(x.gift - 1) % GIFT_COLORS.length], String(x.gift), 'smile', key) + '</svg>';
      li.append(art);
      var body = node('div', 'gift-card-body');
      body.append(node('b', 'gift-card-no', giftLabel(key, x.gift)));
      if (x.text && gl.promptKey === 'keywords') {
        var kw = node('div', 'gift-card-kw');
        splitWords(x.text).forEach(function (w) { kw.append(node('span', 'kw-chip', w)); });
        body.append(kw);
      } else body.append(node('p', 'gift-card-text' + (x.text ? '' : ' is-empty'), x.text || T.lotIntroEmpty));
      if (x.gift === mine) body.append(node('span', 'gift-card-mine', T.giftsMine));
      li.append(body);
      list.append(li);
    });
  }

  var breakSig = '';
  function renderBreak(s) {
    var budget = s.settings.budget || 1;
    var bidders = s.players.filter(function (p) { return p.bidder; });
    var results = s.results || [];
    var got = {};
    results.forEach(function (r) { if (r.round === 'angel') got[r.winner] = r.gift; });
    var left = function (id) { return s.money ? s.money[id] || 0 : 0; };
    if (you && you.bidder) {
      el['break-you'].hidden = false;
      el['break-you'].textContent = (got[me.id] ? t('breakYou', { gift: giftLabel('angel', got[me.id]) }) + '・' : '') + t('breakLeft', { money: t('price', { price: money(left(me.id)) }) });
    } else el['break-you'].hidden = true;
    var sig = JSON.stringify(s.money) + '|' + bidders.map(function (p) { return p.id + p.nickname; }).join(',');
    if (sig === breakSig) return;
    breakSig = sig;
    if (!el['break-art'].firstChild) el['break-art'].innerHTML = '<svg viewBox="10 10 180 128">' + breakArt() + '</svg>';
    var list = el['break-list'];
    list.replaceChildren();
    list.classList.toggle('is-many', bidders.length > 8);
    list.classList.toggle('is-crowd', bidders.length > 24);
    var meFirst = function (a, b) { return me ? (b.id === me.id) - (a.id === me.id) : 0; }; // 自己排最上面（老闆 12/02）
    bidders.slice().sort(function (a, b) { return meFirst(a, b) || left(b.id) - left(a.id); }).forEach(function (p, i) {
      var m = left(p.id);
      var li = node('li', 'break-row' + (m <= 0 ? ' is-broke' : '') + (me && p.id === me.id ? ' is-me' : ''));
      li.style.animationDelay = (0.5 + i * Math.min(0.09, 1.8 / bidders.length)) + 's';
      var who = node('div', 'br-who');
      who.append(avatarSvg(p.avatar, 32, p.nickname), node('b', 'br-name', p.nickname));
      if (got[p.id]) who.append(node('span', 'br-gift', giftLabel('angel', got[p.id])));
      var bar = node('div', 'br-bar');
      var fill = node('i', '');
      fill.style.setProperty('--w', Math.max(0, Math.min(1, m / budget)) * 100 + '%');
      fill.style.animationDelay = li.style.animationDelay;
      bar.append(fill);
      li.append(who, bar, node('b', 'br-money', m <= 0 ? T.breakBroke : t('price', { price: money(m) })));
      list.append(li);
    });
  }

  // 爬梯子：上面一排人、下面一排禮物，每個人一條顏色線同時往下走
  var LADDER_COLORS = ['#EE7B6A', '#7489E6', '#4FB59A', '#FF9419', '#C86BD6', '#2FA7C9', '#E0A800', '#D93A3A'];
  var ladderSig = '';
  var ladderRaf = 0;
  // 爬梯子前的統計：剩下的人照手上的錢排（跟中場同一套列表）
  var tallySig = '';
  function renderTally(s) {
    var L = s.ladder;
    var n = L.people.length;
    el['tally-title'].textContent = L.reason === 'pass' ? T.tallyTitlePass : T.tallyTitleBroke;
    el['tally-desc'].textContent = t(L.reason === 'pass' ? 'tallyDescPass' : 'tallyDescBroke', { n: n });
    el['tally-you'].hidden = !(me && L.people.indexOf(me.id) >= 0);
    var left = function (id) { return s.money ? s.money[id] || 0 : 0; };
    var sig = L.people.join(',') + '|' + JSON.stringify(s.money);
    if (sig === tallySig) return;
    tallySig = sig;
    if (!el['tally-art'].firstChild) el['tally-art'].innerHTML = '<svg viewBox="10 10 180 128">' + breakArt() + '</svg>';
    var budget = s.settings.budget || 1;
    var list = el['tally-list'];
    list.replaceChildren();
    list.classList.toggle('is-many', n > 8);
    list.classList.toggle('is-crowd', n > 24);
    L.people.map(playerOf).filter(Boolean).sort(function (a, b) { return (me ? (b.id === me.id) - (a.id === me.id) : 0) || left(b.id) - left(a.id); }).forEach(function (p, i) {
      var m = left(p.id);
      var li = node('li', 'break-row' + (m <= 0 ? ' is-broke' : '') + (me && p.id === me.id ? ' is-me' : ''));
      li.style.animationDelay = (0.4 + i * Math.min(0.09, 1.8 / n)) + 's';
      var who = node('div', 'br-who');
      who.append(avatarSvg(p.avatar, 32, p.nickname), node('b', 'br-name', p.nickname));
      var bar = node('div', 'br-bar');
      var fill = node('i', '');
      fill.style.setProperty('--w', Math.max(0, Math.min(1, m / budget)) * 100 + '%');
      fill.style.animationDelay = li.style.animationDelay;
      bar.append(fill);
      li.append(who, bar, node('b', 'br-money', m <= 0 ? T.breakBroke : t('price', { price: money(m) })));
      list.append(li);
    });
  }

  function renderLadder(s) {
    var L = s.ladder;
    var box = el['ladder'];
    var tally = L.stage === 'tally';
    el['ladder-tally'].hidden = !tally;
    el['ladder-title'].hidden = tally;
    el['ladder-desc'].hidden = tally;
    box.hidden = tally;
    el['ladder-panel'].classList.toggle('is-tally', tally);
    if (tally) { el['ladder-you'].hidden = true; el['ladder-wait'].hidden = true; ladderSig = ''; return renderTally(s); }
    var key = s.round ? s.round.key : 'normal';
    el['ladder-wait'].hidden = !!(me.host || me.screen) || L.stage !== 'ready';
    var mine = L.stage === 'done' && L.map && me && L.map[me.id];
    el['ladder-you'].hidden = !mine;
    if (mine) el['ladder-you'].textContent = t('ladderYou', { gift: giftLabel(key, mine) });
    var W = Math.round(box.clientWidth);
    var H = Math.round(box.clientHeight);
    if (!W || !H) return;
    var sig = L.stage + '|' + L.startedAt + '|' + L.people.join(',') + '|' + W + 'x' + H;
    if (sig === ladderSig) return;
    ladderSig = sig;
    cancelAnimationFrame(ladderRaf);
    var NS = 'http://www.w3.org/2000/svg';
    var n = L.people.length;
    var colW = W / n;
    var av = Math.max(18, Math.min(56, colW * 0.62));
    var topH = av + 24;
    var bs = Math.max(34, Math.min(110, colW * 0.8));
    var noH = me && me.screen ? 26 : 20;
    var botH = bs * 0.79 + noH + (L.stage === 'done' ? 24 : 4);
    var y0 = topH + 8;
    var y1 = H - botH - 8;
    var R = L.rows.length;
    var xs = function (c) { return colW * (c + 0.5); };
    var ys = function (r) { return y0 + (r + 1) * (y1 - y0) / (R + 1); };
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    var rail = key === 'devil' ? '#cdbfe6' : '#eadcb5';
    var add = function (tag, attrs, parent) {
      var e = document.createElementNS(NS, tag);
      for (var a in attrs) e.setAttribute(a, attrs[a]);
      (parent || svg).append(e);
      return e;
    };
    var sw = Math.max(4, Math.min(8, colW * 0.12));
    for (var c = 0; c < n; c += 1) add('line', { x1: xs(c), y1: y0, x2: xs(c), y2: y1, stroke: rail, 'stroke-width': sw, 'stroke-linecap': 'round' });
    L.rows.forEach(function (row, r) {
      row.forEach(function (k) { add('line', { x1: xs(k), y1: ys(r), x2: xs(k + 1), y2: ys(r), stroke: rail, 'stroke-width': sw, 'stroke-linecap': 'round' }); });
    });
    // 每個人的路線
    var heads = node('div', 'ladder-heads');
    var paths = [];
    var dots = [];
    var myLine = null;
    L.people.forEach(function (id, i) {
      var c = i;
      var d = 'M' + xs(c) + ' ' + y0;
      L.rows.forEach(function (row, r) {
        d += 'L' + xs(c) + ' ' + ys(r);
        if (row.indexOf(c) >= 0) c += 1;
        else if (row.indexOf(c - 1) >= 0) c -= 1;
        d += 'L' + xs(c) + ' ' + ys(r);
      });
      d += 'L' + xs(c) + ' ' + y1;
      var color = LADDER_COLORS[i % LADDER_COLORS.length];
      var isMe = me && id === me.id;
      var p = add('path', { d: d, fill: 'none', stroke: color, 'stroke-width': sw * (isMe ? 1.5 : 1.05), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': L.stage === 'done' ? 0 : 1, class: 'ladder-path' + (isMe ? ' is-me' : '') });
      paths.push(p);
      dots.push(add('circle', { cx: xs(i), cy: y0, r: sw * 1.4, fill: color, opacity: L.stage === 'run' ? 1 : 0 }));
      if (isMe) myLine = [p, dots[dots.length - 1]];
      // 上面：頭像＋名字，跟左欄名單用同一個頭像元件（HTML，圓形、有底色和外框，老闆 12/02）
      var pl = playerOf(id);
      var head = node('div', 'ladder-head');
      head.style.left = xs(i) + 'px';
      head.style.setProperty('--av', av + 'px');
      var nm = node('b', 'ladder-name', fitName(pl.nickname, colW));
      nm.style.color = color;
      // 欄太窄（人很多）名字只剩一兩個字沒意義，只放頭像（12/02 多人測試）
      head.append(avatarSvg(pl.avatar, av, pl.nickname));
      if (colW >= 56) head.append(nm);
      heads.append(head);
    });
    // 自己手機上，自己那條線疊在最上面（老闆 12/02）
    if (myLine) svg.append(myLine[0], myLine[1]);
    // 下面：禮物（走完再標誰拿到）
    var owner = {};
    if (L.map) for (var who in L.map) owner[L.map[who]] = who;
    var nos = [];
    L.bottoms.forEach(function (gift, c) {
      var g = document.createElementNS(NS, 'svg');
      g.setAttribute('viewBox', '0 0 160 126');
      g.setAttribute('x', xs(c) - bs / 2);
      g.setAttribute('y', y1 + 6);
      g.setAttribute('width', bs);
      g.setAttribute('height', bs * 0.79);
      g.innerHTML = giftBox(key === 'devil' ? '#5b4b8a' : GIFT_COLORS[(gift - 1) % GIFT_COLORS.length], String(gift), 'happy', key);
      svg.append(g);
      // 禮物插圖下面再寫一次編號（盒子上的數字太小，老闆 12/02）
      var no = add('text', { x: xs(c), y: y1 + 6 + bs * 0.79 + noH - 4, 'text-anchor': 'middle', class: 'ladder-no' });
      no.textContent = giftLabel(key, gift);
      nos.push([no, String(gift)]);
      if (L.stage === 'done' && owner[gift]) {
        var idx = L.people.indexOf(owner[gift]);
        var gotP = playerOf(owner[gift]);
        if (colW < 56) {
          // 欄太窄：得主用頭像（跟上面同一個元件）
          var gotAv = Math.min(22, colW * 0.8);
          var gh = node('div', 'ladder-head');
          gh.style.left = xs(c) + 'px';
          gh.style.top = (H - gotAv - 1) + 'px';
          gh.style.setProperty('--av', gotAv + 'px');
          gh.append(avatarSvg(gotP.avatar, gotAv, gotP.nickname));
          heads.append(gh);
        } else {
          var tx = add('text', { x: xs(c), y: H - 4, 'text-anchor': 'middle', class: 'ladder-got', fill: LADDER_COLORS[idx % LADDER_COLORS.length] });
          tx.textContent = fitName(gotP.nickname, colW);
        }
      }
    });
    box.replaceChildren(svg, heads);
    // 「惡魔 11 號」放不下就全部只寫數字（量實際字寬，各語言長度不同，12/02）
    if (nos.some(function (x) { return x[0].getComputedTextLength() > colW - 6; })) nos.forEach(function (x) { x[0].textContent = x[1]; });
    if (L.stage !== 'run') return;
    var dur = Math.max(1, L.at - L.startedAt);
    var lens = paths.map(function (p) { return p.getTotalLength(); });
    var lastRow = -1;
    var step = function () {
      var p = Math.max(0, Math.min(1, (serverNow() - L.startedAt) / dur));
      paths.forEach(function (pa, i) {
        pa.setAttribute('stroke-dashoffset', 1 - p);
        var pt = pa.getPointAtLength(lens[i] * p);
        dots[i].setAttribute('cx', pt.x);
        dots[i].setAttribute('cy', pt.y);
      });
      // 走過一層橫槓「叮」一聲
      var row = Math.floor(p * (R + 1)) - 1;
      if (row > lastRow && row < R) { lastRow = row; tickSound(); }
      if (p < 1 && lastState && lastState.phase === 'ladder') ladderRaf = requestAnimationFrame(step);
    };
    step();
  }
  function fitName(name, colW) {
    var max = Math.max(2, Math.floor(colW / 13));
    return name.length > max ? name.slice(0, max - 1) + '…' : name;
  }

  // 開場音效：天使＝往上的亮晶晶琶音；惡魔＝往下滑的低音＋一聲煙霧
  function roundSound(key) {
    var t0 = at(); if (t0 < 0) return;
    if (key === 'devil') {
      tone(220, t0, 0.9, 'sawtooth', 0.12, 70);
      tone(233, t0 + 0.05, 0.9, 'square', 0.05, 74);
      noise(t0 + 0.55, 0.5, 0.5, 500);
      [196, 185, 174.6].forEach(function (f, i) { tone(f, t0 + 0.9 + i * 0.16, 0.2, 'square', 0.06); });
    } else {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach(function (f, i) { tone(f, t0 + i * 0.07, 0.5, 'triangle', 0.16); });
      [2093, 2637].forEach(function (f, i) { tone(f, t0 + 0.5 + i * 0.12, 0.6, 'sine', 0.06); });
    }
  }


  // 結算上的小圖示：天使＝金色光環、惡魔＝紅色小角
  function roundMark(key) {
    var m = node('span', 'round-mark');
    m.innerHTML = key === 'angel'
      ? '<svg viewBox="0 0 24 16" aria-hidden="true"><path fill-rule="evenodd" d="M2 8a10 4.5 0 1 0 20 0a10 4.5 0 1 0-20 0zM6 8a6 2 0 1 0 12 0a6 2 0 1 0-12 0z" fill="#FFC628"/></svg>'
      : '<svg viewBox="0 0 24 16" aria-hidden="true"><path d="M3 15L1 1l9 9z" fill="#ff6b6b"/><path d="M21 15l2-14-9 9z" fill="#ff6b6b"/></svg>';
    m.append(node('b', '', key === 'angel' ? T.markAngel : T.markDevil));
    return m;
  }

  function giftBox(color, label, face, roundKey) {
    var dark = 'rgba(0,0,0,.16)';
    var out = '<ellipse cx="80" cy="120" rx="52" ry="5" fill="rgba(0,0,0,.12)"/>' +
      '<rect x="38" y="58" width="84" height="60" rx="8" fill="' + color + '"/>' +
      '<rect x="100" y="58" width="22" height="60" rx="0" fill="' + dark + '"/>' +
      '<rect x="32" y="44" width="96" height="20" rx="6" fill="' + color + '"/>' +
      '<rect x="32" y="56" width="96" height="8" fill="' + dark + '"/>' +
      '<rect x="74" y="44" width="12" height="74" fill="#FFC628"/>' +
      '<path d="M80 46c-8-20-34-22-32-8 1 9 20 10 32 8z" fill="#FFC628"/>' +
      '<path d="M80 46c8-20 34-22 32-8-1 9-20 10-32 8z" fill="#FFC628"/>' +
      '<path d="M80 46c-6-12-20-14-22-8z" fill="#E0A800"/><path d="M80 46c6-12 20-14 22-8z" fill="#E0A800"/>' +
      '<circle cx="80" cy="45" r="6" fill="#F2B705"/>' +
      // 冬青葉＋果子（盒蓋左上）
      '<path d="M36 46c4-10 16-12 22-6-6 0-8 6-14 6-2 4-6 4-8 0z" fill="#2E9E6A"/>' +
      '<path d="M40 52c8-8 20-6 22 2-6-2-9 3-14 1-3 3-7 2-8-3z" fill="#1F7F52"/>' +
      '<circle cx="56" cy="44" r="4" fill="#D93A3A"/><circle cx="62" cy="48" r="3.5" fill="#E85050"/>';
    if (roundKey === 'angel') out += '<path fill-rule="evenodd" d="M56 16a24 7 0 1 0 48 0a24 7 0 1 0-48 0zM64 16a16 3.6 0 1 0 32 0a16 3.6 0 1 0-32 0z" fill="#FFC628"/>';
    if (roundKey === 'devil') out += '<path d="M40 46l-4-24 18 16z" fill="#D93A3A"/><path d="M120 46l4-24-18 16z" fill="#D93A3A"/>';
    // 號碼牌：白色圓牌
    out += '<circle cx="56" cy="90" r="14" fill="#ffffff"/>' +
      '<text x="56" y="97" text-anchor="middle" font-size="19" font-weight="900" fill="#22222c" font-family="Fredoka, Nunito, sans-serif">' + label + '</text>';
    // 臉：實心圓眼睛＋實心半圓嘴（沒有線條）
    out += '<circle cx="96" cy="86" r="3.6" fill="#22222c"/><circle cx="112" cy="86" r="3.6" fill="#22222c"/>';
    if (face === 'happy' || face === 'grin') out += '<path d="M97 93h14a7 7 0 0 1-14 0z" fill="#22222c"/>';
    else out += '<path d="M99 93h10a5 4 0 0 1-10 0z" fill="#22222c"/>';
    out += '<circle cx="92" cy="94" r="3" fill="#ffffff55"/><circle cx="116" cy="94" r="3" fill="#ffffff55"/>';
    return out;
  }

  /* ---------- 彩帶 ---------- */

  var CONFETTI_COLORS = ['#FFC628', '#7489E6', '#4FB59A', '#EE7B6A', '#F3A4FB', '#FF9419'];
  function confetti(from) {
    var layer = document.getElementById('confetti');
    if (!layer || !layer.animate || !from) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var rect = from.getBoundingClientRect();
    var ox = rect.left + rect.width / 2;
    var oy = rect.top + Math.min(rect.height / 3, 200);
    var h = window.innerHeight;
    for (var i = 0; i < 70; i += 1) {
      var piece = document.createElement('i');
      var w = 6 + Math.random() * 6;
      piece.style.width = w + 'px';
      piece.style.height = (Math.random() < 0.5 ? w : w * 2.4) + 'px';
      piece.style.left = ox + 'px';
      piece.style.top = oy + 'px';
      piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      layer.appendChild(piece);
      var angle = (-90 + (Math.random() * 160 - 80)) * Math.PI / 180;
      var speed = 140 + Math.random() * 240;
      var dx = Math.cos(angle) * speed;
      var dy = Math.sin(angle) * speed;
      var spin = (Math.random() * 2 - 1) * 900;
      piece.animate(
        [
          { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
          { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(' + spin / 3 + 'deg)', opacity: 1, offset: 0.25 },
          { transform: 'translate(' + dx * 1.5 + 'px,' + (h - oy + 40) + 'px) rotate(' + spin + 'deg)', opacity: 0.9 },
        ],
        { duration: 1500 + Math.random() * 900, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' },
      ).onfinish = (function (p) { return function () { p.remove(); }; })(piece);
    }
  }

  /* ---------- 聲音（房間型先不配樂，只有效果音；主畫面也有，接投影最熱鬧） ---------- */

  var audio = { ctx: null, noise: null };
  function ensureAudio() {
    try {
      if (!audio.ctx) {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audio.ctx = new Ctx();
      }
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return audio.ctx;
    } catch (e) {
      return null;
    }
  }
  // 第一次點畫面任何地方就解鎖聲音；主畫面的配樂也跟著開始（預設開）
  document.addEventListener('pointerdown', function () { ensureAudio(); setTimeout(function () { if (lastState && me && me.screen) syncMusic(lastState.phase); }, 120); }, { once: true });
  document.addEventListener('keydown', function () { ensureAudio(); setTimeout(function () { if (lastState && me && me.screen) syncMusic(lastState.phase); }, 120); }, { once: true });
  function tone(freq, t0, dur, type, peak, f1) {
    var ctx = audio.ctx;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (f1) osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }
  function noise(t0, peak, dur, freq) {
    var ctx = audio.ctx;
    if (!audio.noise) {
      var buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate), ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
      audio.noise = buf;
    }
    var src = ctx.createBufferSource();
    src.buffer = audio.noise;
    var f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(gain);
    gain.connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }
  /*
   * 主畫面配樂：Jingle Bells 副歌（公版旋律，1857），WebAudio 自己合成——鈴鐺般的旋律、低音、雪橇鈴。
   * 整場都放，出價倒數和對決時音量壓低（倒數、喊價的聲音要聽得清楚）。每次開都是開著
   */
  // 每次開主畫面都是開著（老闆 11/30：預設打開）；關掉只算這一次
  var music = { want: true, playing: false, gain: null, timer: 0, next: 0, step: 0 };
  // [半音（相對 C5），拍數]，null = 休止
  var N = { C: 0, D: 2, E: 4, F: 5, G: 7, Gl: -5, A: 9 };
  var TUNE = [
    ['E', 1], ['E', 1], ['E', 2], ['E', 1], ['E', 1], ['E', 2], ['E', 1], ['G', 1], ['C', 1.5], ['D', 0.5], ['E', 4],
    ['F', 1], ['F', 1], ['F', 1.5], ['F', 0.5], ['F', 1], ['E', 1], ['E', 1], ['E', 0.5], ['E', 0.5], ['E', 1], ['D', 1], ['D', 1], ['E', 1], ['D', 2], ['G', 2],
    ['E', 1], ['E', 1], ['E', 2], ['E', 1], ['E', 1], ['E', 2], ['E', 1], ['G', 1], ['C', 1.5], ['D', 0.5], ['E', 4],
    ['F', 1], ['F', 1], ['F', 1.5], ['F', 0.5], ['F', 1], ['E', 1], ['E', 1], ['E', 0.5], ['E', 0.5], ['G', 1], ['G', 1], ['F', 1], ['D', 1], ['C', 4],
  ];
  var BASS = ['C', 'C', 'C', 'C', 'F', 'C', 'G', 'G', 'C', 'C', 'C', 'C', 'F', 'C', 'G', 'C']; // 每小節（4 拍）一個
  var BEAT = 0.36; // 秒（約 167 BPM）
  var tuneTimes = [];
  (function () { var b = 0; TUNE.forEach(function (n) { tuneTimes.push(b); b += n[1]; }); })();
  var TUNE_BEATS = 64;

  // 整場都放（老闆 11/30：開著卻沒聲音很怪）；出價倒數、對決時音量壓低，讓倒數和喊價聽得清楚
  function musicWanted() { return music.want; }
  function musicLevel() {
    var s = lastState;
    var busy = s && ((s.phase === 'lot' && s.lot && s.lot.open) || s.phase === 'duel');
    return busy ? 0.12 : 0.5;
  }
  function syncMusic(phase) {
    var ctx = audio.ctx;
    var should = musicWanted(phase);
    if (should && !music.playing && ctx && ctx.state === 'running') startMusic();
    if (!should && music.playing) stopMusic();
    if (music.playing && music.gain && music.level !== musicLevel()) {
      music.level = musicLevel();
      music.gain.gain.cancelScheduledValues(ctx.currentTime);
      music.gain.gain.setTargetAtTime(music.level, ctx.currentTime, 0.25);
    }
    // 預設就是開（老闆 11/28）：瀏覽器擋自動播放的話，畫面任何地方點一下就會開始放，按鈕只負責開／關
    var label = music.want ? T.musicOn : T.musicOff; // 只有開／關兩種（老闆 11/30）；被瀏覽器擋著時點畫面任何地方就會開始放
    if (el['screen-music'].textContent !== label) el['screen-music'].textContent = label;
    // 想放但瀏覽器還沒讓出聲：按鈕下面提示點一下畫面（按鈕本身只有開／關）
    el['music-hint'].hidden = !(me && me.screen && should && !music.playing);
  }
  function startMusic() {
    var ctx = audio.ctx;
    music.gain = ctx.createGain();
    music.gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    music.level = musicLevel();
    music.gain.gain.exponentialRampToValueAtTime(music.level, ctx.currentTime + 0.8);
    music.gain.connect(ctx.destination);
    music.playing = true;
    music.start = ctx.currentTime + 0.1;
    music.beat = 0; // 已經排到第幾拍
    music.timer = setInterval(scheduleMusic, 150);
    scheduleMusic();
  }
  function stopMusic() {
    clearInterval(music.timer);
    music.playing = false;
    var g = music.gain;
    if (g && audio.ctx) {
      g.gain.cancelScheduledValues(audio.ctx.currentTime);
      g.gain.setValueAtTime(g.gain.value, audio.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.ctx.currentTime + 0.4);
      setTimeout(function () { try { g.disconnect(); } catch (e) { /* 已經斷了 */ } }, 600);
    }
    music.gain = null;
  }
  // 往前排 0.6 秒內要響的音
  function scheduleMusic() {
    var ctx = audio.ctx;
    if (!ctx || !music.gain) return;
    var horizon = ctx.currentTime + 0.6;
    while (music.start + music.beat * BEAT < horizon) {
      var loop = Math.floor(music.beat / TUNE_BEATS);
      var inLoop = music.beat - loop * TUNE_BEATS;
      var t0 = music.start + music.beat * BEAT;
      // 這一拍裡的旋律音（含半拍）
      for (var i = 0; i < TUNE.length; i += 1) {
        var bt = tuneTimes[i];
        if (bt >= inLoop && bt < inLoop + 1) bell(523.25 * Math.pow(2, N[TUNE[i][0]] / 12), t0 + (bt - inLoop) * BEAT, Math.min(TUNE[i][1], 2) * BEAT);
      }
      // 低音：每小節第 1、3 拍
      if (inLoop % 2 === 0) {
        var root = BASS[Math.floor(inLoop / 4)];
        var f = 130.81 * Math.pow(2, N[root] / 12) * (inLoop % 4 === 2 ? 1.5 : 1);
        musicTone(f, t0, BEAT * 1.6, 'triangle', 0.18);
      }
      // 雪橇鈴：每拍一下，很輕
      sleigh(t0, inLoop % 2 === 1 ? 0.05 : 0.03);
      music.beat += 1;
    }
  }
  function musicTone(freq, t0, dur, type, peak) {
    var ctx = audio.ctx;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(music.gain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }
  // 鈴鐺音色：基音＋高八度＋一點不協和泛音，快速衰減
  function bell(freq, t0, dur) {
    musicTone(freq, t0, dur + 0.25, 'sine', 0.22);
    musicTone(freq * 2, t0, dur * 0.6 + 0.1, 'sine', 0.07);
    musicTone(freq * 3.01, t0, 0.18, 'sine', 0.03);
  }
  function sleigh(t0, peak) {
    var ctx = audio.ctx;
    if (!audio.noise) noise(ctx.currentTime, 0.0001, 0.01, 100); // 先建好噪音 buffer
    var src = ctx.createBufferSource();
    src.buffer = audio.noise;
    var f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
    src.connect(f);
    f.connect(gain);
    gain.connect(music.gain);
    src.start(t0);
    src.stop(t0 + 0.2);
  }
  function popSound() { var t0 = at(); if (t0 < 0) return; tone(660, t0, 0.1, 'sine', 0.2, 990); tone(1320, t0 + 0.06, 0.12, 'sine', 0.12); }

  function at() { return audio.ctx && audio.ctx.state === 'running' ? audio.ctx.currentTime + 0.01 : -1; }
  function bidSound() { var t0 = at(); if (t0 < 0) return; tone(880, t0, 0.12, 'triangle', 0.25); tone(1175, t0 + 0.08, 0.16, 'triangle', 0.22); }
  function tickSound() { var t0 = at(); if (t0 < 0) return; tone(1400, t0, 0.04, 'square', 0.05); }
  function callSound(n) { var t0 = at(); if (t0 < 0) return; noise(t0, 0.6, 0.12, 900); tone(n === 1 ? 330 : 392, t0, 0.25, 'triangle', 0.3); }
  function gavelSound() {
    var t0 = at(); if (t0 < 0) return;
    noise(t0, 0.9, 0.15, 700); tone(160, t0, 0.18, 'sine', 0.8, 60);
    noise(t0 + 0.18, 0.9, 0.18, 700); tone(160, t0 + 0.18, 0.22, 'sine', 0.8, 60);
    [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, t0 + 0.4 + i * 0.08, 0.3, 'triangle', 0.18); });
  }
  function tieSound() { var t0 = at(); if (t0 < 0) return; [440, 440, 660].forEach(function (f, i) { tone(f, t0 + i * 0.14, 0.12, 'square', 0.08); }); }
  function clickSound() { var t0 = at(); if (t0 < 0) return; noise(t0, 0.5, 0.06, 2400); }
  function bangSound() { var t0 = at(); if (t0 < 0) return; noise(t0, 1, 0.4, 1400); tone(160, t0, 0.35, 'sine', 0.9, 40); }

  function renderQr(url) {
    if (renderedQrUrl === url) return;
    var qr = window.qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    el['qr-box'].innerHTML = window.Woohop && window.Woohop.qrSvg ? window.Woohop.qrSvg(qr) : qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    renderedQrUrl = url;
  }

  function isDesktop() {
    // 電腦，或平板（短邊 600 以上；老闆 11/30：平板開房也當主畫面）
    var shortSide = Math.min(window.screen.width, window.screen.height);
    return shortSide >= 600 || !!(window.matchMedia && window.matchMedia('(pointer: fine)').matches && window.innerWidth >= 900);
  }

  // 開始之後才想到要投影：電腦上直接開新分頁；手機上說明怎麼用電腦開，順便可以複製連結
  function openScreenLater() {
    var desktop = isDesktop();
    var desc = desktop ? T.screenHowDesktop : t('screenHowPhone', { url: location.host + BASE + '/', code: roomCode });
    askConfirm(T.screenLaterTitle, desc, desktop ? T.screenLaterOpen : T.screenLaterCopy, function () {
      if (desktop) window.open(screenLink(), '_blank', 'noopener');
      else copyText(screenLink()).catch(function () {});
    });
  }

  function screenLink() {
    return location.origin + BASE + '/' + LANG + '/?room=' + roomCode + '&screen=1';
  }

  /* ---------- 螢幕保持亮著 ---------- */

  function requestWakeLock() {
    if (!navigator.wakeLock || wakeLock) return;
    navigator.wakeLock.request('screen').then(function (lock) { wakeLock = lock; }).catch(function () {});
  }

  /* ---------- 按鈕 ---------- */

  function bindRoom() {
    el['start-game'].addEventListener('click', function () {
      track('gift_game_started', { player_count: lastState.players.filter(function (p) { return p.bidder; }).length, mode: lastState.settings.mode, budget: lastState.settings.budget, screens: lastState.screens });
      send({ t: 'startGame' });
      requestWakeLock();
    });
    document.querySelectorAll('input[name="mode"]').forEach(function (i) {
      i.addEventListener('change', function () { if (i.checked) send({ t: 'setSettings', mode: i.value }); });
    });
    document.querySelectorAll('input[name="budget"]').forEach(function (i) {
      i.addEventListener('change', function () { if (i.checked) send({ t: 'setSettings', budget: Number(i.value) }); });
    });
    el['host-plays-room'].addEventListener('change', function () { send({ t: 'setSettings', hostPlays: el['host-plays-room'].checked }); });
    el['settings-done'].addEventListener('click', function () { el['settings-dialog'].close(); });
    WoohopParty.closeOnBackdrop(el['settings-dialog']); // 點外面也關（老闆 12/09，跟賓果一樣）
    el['bar-back'].addEventListener('click', function () { if (!el['bar-back'].disabled) goBack(); });
    el['bar-next'].addEventListener('click', goNext);
    // 主畫面主持台：控制列平常藏起來不擋畫面，滑鼠一動、按鍵盤或簡報筆就浮出來，3 秒沒動作再淡出（老闆 11/30）
    var barTimer = 0;
    function wakeBar() {
      if (!me || !me.host || !me.screen) return;
      el['host-bar'].classList.add('is-awake');
      clearTimeout(barTimer);
      barTimer = setTimeout(function () { if (!el['host-bar'].matches(':hover')) el['host-bar'].classList.remove('is-awake'); else wakeBar(); }, 3000);
    }
    window.giftWakeBar = wakeBar;
    ['mousemove', 'pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, wakeBar, { passive: true }); });
    // 主畫面主持台：鍵盤 → / PageDown 下一步、← / PageUp 上一步（簡報筆按的就是這幾個鍵）
    document.addEventListener('keydown', function (e) {
      if (!me || !me.host || !me.screen || !lastState) return;
      if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); goNext(); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); if (!el['bar-back'].disabled) goBack(); }
    });
    // 主畫面主持台：房間卡上的設定標籤點了開設定（玩法＋每人多少錢）
    el['sl-settings'].addEventListener('click', function () { if (me && me.host && me.screen) el['settings-dialog'].showModal(); });
    document.querySelectorAll('input[name="mode2"]').forEach(function (i) {
      i.addEventListener('change', function () { if (i.checked) send({ t: 'setSettings', mode: i.value }); });
    });
    el['vote-next'].addEventListener('click', function () { send({ t: 'voteNext' }); });
    el['screen-copy'].addEventListener('click', function () {
      var label = el['screen-copy'].querySelector('.label');
      copyText(screenLink()).then(function () {
        label.textContent = T.copied;
        setTimeout(function () { label.textContent = T.screenCopy; }, 1600);
      }).catch(function () { label.textContent = T.copyFailed; });
    });
    el['end-lot'].addEventListener('click', function () { send({ t: 'endLot' }); });
    el['open-lot'].addEventListener('click', function () { send({ t: 'openLot' }); });
    el['tags-go'].addEventListener('click', function () { send({ t: 'beginAuction' }); });
    el['write-skip'].addEventListener('click', function () { send({ t: 'skipWrite' }); });
    el['swap-spin'].addEventListener('click', function () { send({ t: 'swapSpin' }); });
    el['vote-skip'].addEventListener('click', function () { send({ t: 'vote', choice: 'skip' }); });
    el['screen-later'].addEventListener('click', openScreenLater);
    el['screen-music'].addEventListener('click', function () {
      // 應該在放卻沒聲音（瀏覽器還沒解鎖）：這一下是解鎖開始放，不是關掉
      var unlockOnly = music.want && !music.playing && lastState && musicWanted(lastState.phase);
      ensureAudio();
      if (!unlockOnly) music.want = !music.want;
      if (!music.want && music.playing) stopMusic();
      setTimeout(function () { if (lastState) syncMusic(lastState.phase); }, 120);
    });
    el['next-lot'].addEventListener('click', function () { send({ t: 'nextLot' }); });
    el['round-go'].addEventListener('click', function () { send({ t: 'roundNext' }); });
    el['break-go'].addEventListener('click', function () { send({ t: 'roundNext' }); });
    el['ladder-go'].addEventListener('click', function () { send({ t: 'ladderGo' }); });
    window.addEventListener('resize', function () { if (lastState && lastState.phase === 'ladder') { ladderSig = ''; renderLadder(lastState); } });
    el['duel-force'].addEventListener('click', function () { send({ t: 'duelForce' }); });
    el['again'].addEventListener('click', function () {
      track('gift_game_again');
      send({ t: 'again' });
    });
  }

  /* ---------- 離開 / 關閉房間（照搶答：頂欄返回鍵＝離開，開始後先確認） ---------- */

  // 頂欄齒輪（game.js 呼叫）：房間設定，大廳裡的主持人才有（齒輪也只在那時出現）
  window.openSettings = function () {
    if (!me || !me.host || !lastState || (lastState.phase !== 'lobby' && lastState.phase !== 'done')) return;
    el['settings-dialog'].showModal();
  };

  window.gameBack = function () {
    if (currentView === 'home') location.href = '/' + LANG + '/games/';
    else if (currentView === 'room') confirmExit();
    else if (currentView === 'error') goHome();
    else history.back();
  };

  function confirmExit() {
    var isHost = me && me.host;
    askConfirm(
      isHost ? T.closeConfirmTitle : T.leaveConfirmTitle,
      isHost ? T.closeConfirmDesc : T.leaveConfirmDesc,
      isHost ? T.closeRoomButton : T.leaveRoomButton,
      function () {
        if (isHost) track('gift_room_closed');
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
      if (isHost) track('gift_room_closed');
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
    roomCode = null;
    me = null;
    lastState = null;
    you = null;
    prevPhaseKey = '';
    lastPrice = -1;
    renderedQrUrl = null;
    joinReported = false;
    justCreated = false;
    showView('home');
  }

  // 放在最後：上面的 var 都賦值完才開始
  init();
})();
