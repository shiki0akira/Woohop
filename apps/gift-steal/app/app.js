/*
 * 禮物爭奪戰的客戶端。純瀏覽器 script，沒有 bundler，骨架照交換禮物拍賣會（apps/gift/app/app.js）：
 * 文案由 build.js 內嵌成 window.T，語言/路徑由 window.GIFT 帶進來；房號放在 ?room=XXXX。
 * 主畫面是 ?room=XXXX&screen=1：只看不按。**沒有主畫面、只用手機也要能玩完整場**（老闆 12/11），所以台上發生的事手機也都看得到。
 *
 * 伺服器每次送 state 都附上 you（只給這支手機的）：自己帶幾號、手上的牌、現在能不能抽／出牌／搶／用護盾。
 * 出過的牌、搶到的禮物在 state.turn.events，依序演（playEvent）。倒數用 state.turn.at＋serverNow 校正的時鐘自己算。
 */
(function () {
  'use strict';

  var T = window.T;
  var LANG = window.GIFT.lang;
  var BASE = window.GIFT.base;
  var API_ORIGIN = location.origin === window.GIFT.siteOrigin ? window.GIFT.workerOrigin : location.origin;

  var CLIENT_KEY = 'woohop-giftsteal-client';
  var ROOM_KEY_PREFIX = 'woohop-giftsteal-room-';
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
  var you = null; // 只給這支手機的，見 room.js 的 privateState
  var maxPlayers = 20; // 開房時設的人數上限（3～40）
  var screenMode = false; // 主畫面（?screen=1）
  var clockOffset = 0; // 伺服器時間 − 這支手機的時間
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
      'join-title', 'avatar-picker', 'nickname', 'enter-room', 'nickname-error', 'join-screen',
      'share-card', 'host-room-code', 'copy-link', 'share-link', 'qr-box',
      'settings-tag', 'screen-open', 'screen-copy', 'screen-count', 'screen-how', 'player-count', 'player-list', 'start-game', 'start-need',
      'screen-lobby', 'sl-code', 'sl-qr', 'sl-settings', 'sl-title', 'sl-grid', 'sl-wait', 'screen-players', 'sp-list', 'screen-music', 'music-hint', 'screen-later',
      'tags-mine', 'tags-count', 'tags-screen-tip',
      'cards-title', 'cards-desc', 'cards-deck', 'cards-got', 'cards-count', 'cards-wait',
      'stage', 'round-tag', 'stage-body', 'stage-timer', 'stage-ring', 'stage-ring-arc', 'stage-ring-num', 'stage-call',
      'hand-panel', 'hand-act', 'hand-row', 'card-flash',
      'swap-panel', 'swap-title', 'swap-desc', 'swap-wheel', 'swap-status', 'swap-spin',
      'duel-panel', 'duel-who', 'duel-gift', 'duel-prize', 'duel-slot', 'duel-reel', 'duel-game', 'duel-picked', 'duel-rule', 'duel-art', 'duel-cylinder', 'duel-stage', 'duel-actions', 'duel-winner',
      'results-list', 'done-ring', 'again',
      'host-bar', 'bar-back', 'bar-back-to', 'bar-next', 'bar-next-text', 'bar-need',
      'settings-dialog', 'settings-done', 'host-plays-room',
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
    fetch(API_ORIGIN + BASE + '/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // 主持人預設一起玩；要不要出價進房間後從頂欄齒輪改（老闆 11/30）
      // 電腦、平板開房：這台直接當主畫面兼主持台（像 Kahoot，老闆 11/30），主持人要玩就用手機加入
      body: JSON.stringify({ hostId: bigScreen ? clientId() + '-screen' : clientId(), lang: LANG, maxPlayers: maxPlayers, hostPlays: true, hostScreen: bigScreen }),
    })
      .then(function (res) {
        if (!res.ok) throw new Error('create_failed');
        return res.json();
      })
      .then(function (data) {
        track('giftsteal_room_created', { room_id: data.code, max_players: maxPlayers, host_screen: bigScreen });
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
          track(me.screen ? 'giftsteal_screen_joined' : 'giftsteal_player_joined', { host: !!me.host });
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
  var seenEvents = null; // 已經演過的事件 { turn, n }；剛連上（重新整理）時不補演

  function onState(state) {
    lastState = state;
    clockOffset = state.serverNow - Date.now();
    var turn = state.turn;
    var key = [state.phase, state.turnNo || 0, turn ? turn.stage : '', state.duel ? state.duel.stage : '', state.swap ? (state.swap.done ? 2 : state.swap.target ? 1 : 0) : ''].join('|');
    if (key !== prevPhaseKey) {
      onPhaseChange(prevPhaseKey, key, state);
      prevPhaseKey = key;
    }
    if (turn) {
      if (seenEvents && (seenEvents.turn !== state.turnNo || turn.events.length < seenEvents.n)) seenEvents = { turn: state.turnNo, n: 0 };
      if (seenEvents) turn.events.slice(seenEvents.n).forEach(playEvent);
      seenEvents = { turn: state.turnNo, n: turn.events.length };
    } else if (!seenEvents) seenEvents = { turn: 0, n: 0 };
    render();
  }

  // 換階段時要做一次的事：聲音、震動、彩帶
  function onPhaseChange(prev, key, state) {
    var turn = state.turn;
    var mine = turn && me && turn.id === me.id;
    targeting = null;
    if (prev && state.phase === 'turn' && turn.stage === 'call') { popSound(); if (mine) buzz([60, 60, 60, 60, 200]); }
    if (prev && state.phase === 'final' && turn.stage === 'decide') { popSound(); if (mine) buzz([80, 60, 160]); }
    if (prev && state.phase === 'turn' && turn.stage === 'draw') shakeSound();
    if (prev && state.phase === 'turn' && turn.stage === 'decide') {
      gavelSound();
      setTimeout(function () { confetti(el['stage']); }, 50);
    }
    if (prev && state.phase === 'turn' && turn.stage === 'grab' && you && you.canGrab) buzz([120, 60, 120]);
    if (prev && turn && turn.stage === 'shield') { tieSound(); if (you && you.asked) buzz([200, 80, 200]); }
    if (state.phase === 'duel' && state.duel.stage === 'intro') { tieSound(); spinWheel(state.duel); }
    if (state.phase === 'duel' && state.duel.stage === 'play') secondsLocal = null;
    if (prev && state.phase === 'duel' && state.duel.stage === 'done') { gavelSound(); setTimeout(function () { confetti(el['duel-panel']); }, 50); }
    // 玩到看見結果：只在主持人那一台送，不然一場 10 個人會記 10 次
    if (state.phase === 'done' && prev && prev.indexOf('done|') !== 0) {
      if (me && me.host) track('giftsteal_results_shown', { player_count: state.total, screens: state.screens });
      gavelSound();
      setTimeout(function () { confetti(document.querySelector('.done-head')); }, 80);
    }
  }

  function buzz(pattern) {
    if (navigator.vibrate && !me.screen) navigator.vibrate(pattern);
  }

  function serverNow() {
    return Date.now() + clockOffset;
  }

  /* ---------- 主持人控制列 ---------- */

  function backLabel(b) {
    if (b.phase === 'lobby') return T.backLobby;
    if (b.phase === 'tags') return T.backTags;
    if (b.phase === 'cards') return T.backCards;
    if (b.phase === 'swap') return T.backSwap;
    if (b.phase === 'final') return t('backFinal', { nickname: nameOf(b.who) });
    return t('backTurn', { nickname: nameOf(b.who) });
  }
  // 下一步要做什麼由伺服器照現在的步驟決定，這裡只管按鈕上寫什麼、現在能不能按
  function nextStep(s) {
    var p = s.phase;
    if (p === 'lobby') return { label: T.startGameButton, ok: s.players.filter(function (x) { return x.playing; }).length >= s.minPlayers };
    if (p === 'tags') return { label: T.barToCards, ok: true };
    if (p === 'cards') {
      var all = Object.keys(s.cards.picks).length >= s.total;
      return { label: all ? T.barStart : T.barStartForce, ok: true, cta: all };
    }
    if (p === 'turn' || p === 'final') {
      var st = s.turn.stage;
      if (st === 'call') return { label: T.barDraw, ok: true };
      if (st === 'draw') return { label: T.barDrawing, ok: false };
      if (st === 'pick') return { label: T.barKeep, ok: true };
      if (st === 'decide') return { label: p === 'final' ? T.barSkipFinal : T.barOpenGrab, ok: true };
      if (st === 'grab') return { label: T.barCloseGrab, ok: true };
      if (st === 'shield') return { label: T.barSkipShield, ok: true };
      return { label: p === 'turn' && s.left ? T.barNextPerson : T.barNext, ok: true, cta: true };
    }
    if (p === 'duel') return s.duel.stage === 'done' ? { label: T.barNext, ok: true, cta: true } : { label: T.barSettle, ok: s.duel.stage === 'play' };
    if (p === 'swap') return s.swap.done ? { label: T.barNext, ok: true, cta: true } : { label: T.swapSpinForce, ok: !s.swap.target };
    return { label: T.againButton, ok: true };
  }
  // 人數不夠：開始鍵鎖住，旁邊寫還差幾個人
  function needText(s) {
    var lack = s.minPlayers - s.players.filter(function (x) { return x.playing; }).length;
    return s.phase === 'lobby' && lack > 0 ? t('startNeed', { n: s.minPlayers, lack: lack }) : '';
  }
  function renderBack(s) {
    var bar = el['host-bar'];
    // 手機主持人在大廳用原本的「開始遊戲」；主畫面主持台在大廳也用控制列
    bar.hidden = !me.host || (s.phase === 'lobby' && !me.screen);
    el['view-room'].classList.toggle('has-bar', !bar.hidden);
    if (me.screen && !bar.dataset.woke) { bar.dataset.woke = '1'; if (window.giftWakeBar) window.giftWakeBar(); }
    if (bar.hidden) return;
    var b = s.back;
    el['bar-back'].disabled = !b;
    el['bar-back-to'].textContent = b ? t('backToShort', { to: backLabel(b) }) : '';
    var n = nextStep(s);
    el['bar-next-text'].textContent = n.label;
    el['bar-next'].disabled = !n.ok;
    el['bar-need'].textContent = needText(s);
    bar.classList.toggle('is-cta', !!(n.ok && n.cta));
  }
  function goNext() {
    if (el['bar-next'].disabled || !lastState) return;
    if (lastState.phase === 'lobby') return el['start-game'].click();
    if (lastState.phase === 'done') return el['again'].click();
    send({ t: 'next', key: lastState.key });
  }
  function goBack() {
    var b = lastState && lastState.back;
    if (!b) return;
    if (b.undo || b.phase === 'lobby') {
      askConfirm(T.backConfirmTitle, b.phase === 'lobby' ? T.backLobbyDesc : t('backUndoDesc', { to: backLabel(b) }), T.backConfirm, function () { send({ t: 'back' }); });
    } else send({ t: 'back' });
  }

  /* ---------- 名字、禮物 ---------- */

  function playerOf(id) {
    var p = lastState.players.filter(function (x) { return x.id === id; })[0];
    return p || { id: id, nickname: '?', avatar: '' };
  }
  function nameOf(id) {
    return playerOf(id).nickname;
  }
  function holderOf(gift) {
    var p = lastState.players.filter(function (x) { return x.gift === gift; })[0];
    return p ? p.id : null;
  }
  var GIFT_COLORS = ['#EE7B6A', '#7489E6', '#4FB59A', '#FF9419', '#F3A4FB', '#6EC6D9'];
  function giftColor(n) { return GIFT_COLORS[(n - 1) % GIFT_COLORS.length]; }
  function giftSvg(n, face) {
    var box = node('div', 'ds-gift');
    box.innerHTML = '<svg viewBox="0 0 160 126">' + giftBox(giftColor(n), String(n), face || 'happy') + '</svg>';
    return box;
  }
  function personChip(id, cls) {
    var p = playerOf(id);
    var c = node('span', 'person-chip' + (cls ? ' ' + cls : ''));
    c.append(avatarSvg(p.avatar, 40, p.nickname), node('b', '', p.nickname));
    return c;
  }

  /* ---------- 功能牌：牌面、牌背 ---------- */

  var CARD_NAME = { steal: 'cardSteal', assign: 'cardAssign', swap: 'cardSwap', shield: 'cardShield', two: 'cardTwo', match: 'cardMatch' };
  // 牌面插圖：色塊、粗描邊，跟設計系統的插圖同一套
  var K = 'stroke="#22222c" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"';
  function miniGift(x, y, s, color) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><rect x="-20" y="-10" width="40" height="30" rx="4" fill="' + color + '" ' + K + '/><rect x="-24" y="-18" width="48" height="12" rx="4" fill="' + color + '" ' + K + '/><path d="M-5-18h10V20H-5z" fill="#ffc628"/><path d="M0-19c-5-13-20-13-18-4 1 5 11 5 18 4zM0-19c5-13 20-13 18-4-1 5-11 5-18 4z" fill="#ffc628" ' + K + '/></g>';
  }
  var CARD_ART = {
    // 手從上面伸下來抓禮物
    steal: function () {
      return miniGift(60, 84, 1.1, '#7489E6') +
        '<path d="M44 4h32v24H44z" fill="#7489E6" ' + K + '/><path d="M42 24h36v14q9 6 7 22-2 7-7 5-4-2-4-12-1 18-7 17-6-1-5-15-1 15-7 15-6 0-5-17-2 12-7 11-5-2-4-18 0-14 3-22z" fill="#ffd9b8" ' + K + '/>' +
        '<path d="M14 40l10 4M12 60h10M106 40l-10 4M108 60H98" fill="none" ' + K + '/>';
    },
    // 禮物＋箭頭指向人
    assign: function () {
      return miniGift(30, 74, 0.85, '#EE7B6A') + '<path d="M56 68h14V56l20 19-20 19V82H56z" fill="#ffc628" ' + K + '/>' +
        '<circle cx="90" cy="30" r="18" fill="#f9cfe0" ' + K + '/><circle cx="84" cy="28" r="3" fill="#22222c"/><circle cx="96" cy="28" r="3" fill="#22222c"/><path d="M84 36q6 5 12 0" fill="none" stroke="#22222c" stroke-width="3.4" stroke-linecap="round"/>';
    },
    swap: function () {
      return miniGift(32, 78, 0.8, '#4FB59A') + miniGift(88, 50, 0.8, '#FF9419') +
        '<path d="M22 44q4-30 34-30V4l18 16-18 15V25q-18 0-22 19z" fill="#ffc628" ' + K + '/><path d="M98 76q-4 28-32 28v8L48 98l18-14v9q16 0 20-17z" fill="#7489E6" ' + K + '/>';
    },
    shield: function () {
      return '<path d="M60 10q20 12 42 12 2 56-42 84Q16 78 18 22q22 0 42-12z" fill="#7489E6" ' + K + '/><path d="M60 24q14 8 29 9-1 38-29 57z" fill="#a9b8f5"/>' +
        '<circle cx="48" cy="50" r="4" fill="#22222c"/><circle cx="72" cy="50" r="4" fill="#22222c"/><path d="M48 62q12 10 24 0" fill="none" ' + K + '/>';
    },
    two: function () {
      return miniGift(32, 78, 0.85, '#EE7B6A') + miniGift(88, 78, 0.85, '#7489E6') + '<path d="M46 22q2-14 15-14 14 0 14 13 0 8-8 12-3 2-3 6h-9q0-9 7-13 4-2 4-5t-5-4q-5 0-6 5z" fill="#ffc628" stroke="#22222c" stroke-width="3" stroke-linejoin="round"/><circle cx="60" cy="49" r="5.5" fill="#ffc628" stroke="#22222c" stroke-width="3"/>';
    },
    match: function () {
      return '<path d="M60 52C38 36 40 14 52 14q6 0 8 8 2-8 8-8c12 0 14 22-8 38z" fill="#EE7B6A" ' + K + '/>' +
        '<circle cx="30" cy="78" r="20" fill="#d4efb1" ' + K + '/><circle cx="24" cy="76" r="3" fill="#22222c"/><circle cx="36" cy="76" r="3" fill="#22222c"/><path d="M24 85q6 5 12 0" fill="none" stroke="#22222c" stroke-width="3.4" stroke-linecap="round"/>' +
        '<circle cx="90" cy="78" r="20" fill="#d8d2f7" ' + K + '/><circle cx="84" cy="76" r="3" fill="#22222c"/><circle cx="96" cy="76" r="3" fill="#22222c"/><path d="M84 85q6 5 12 0" fill="none" stroke="#22222c" stroke-width="3.4" stroke-linecap="round"/>';
    },
  };
  function cardFace(card, opts) {
    var o = opts || {};
    var c = node('div', 'fcard is-' + card + (o.small ? ' is-small' : '') + (o.used ? ' is-used' : ''));
    var art = node('div', 'fc-art');
    art.innerHTML = '<svg viewBox="0 0 120 112" aria-hidden="true">' + CARD_ART[card]() + '</svg>';
    c.append(node('b', 'fc-name', T[CARD_NAME[card]]), art);
    if (o.desc) c.append(node('p', 'fc-desc', T[CARD_NAME[card] + 'Desc']));
    return c;
  }
  var BACK_SVG = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4l4 11 11-2-7 9 7 9-11-2-4 8-4-8-11 2 7-9-7-9 11 2z" fill="#fff"/></svg>';

  /* ---------- 有人出牌：整個畫面跳一張大牌 ---------- */

  function eventText(ev) {
    var by = nameOf(ev.by), to = ev.targets[0] ? nameOf(ev.targets[0]) : '';
    if (ev.card === 'assign') return t('evAssign', { by: by, to: to });
    if (ev.card === 'swap') return t('evSwap', { by: by, to: to });
    if (ev.card === 'match') return t('evMatch', { by: by, to: to, to2: nameOf(ev.targets[1]) });
    if (ev.card === 'two') return t('evTwo', { by: by });
    if (ev.all && ev.all.length > 1) return t('evStealMany', { n: ev.all.length, to: to });
    return t('evSteal', { by: by, to: to });
  }
  function playEvent(ev) {
    if (ev.t === 'card') {
      flash(ev.card, eventText(ev));
      cardSound();
    } else if (ev.t === 'shield') {
      flash('shield', t('evShield', { by: nameOf(ev.by) }));
      clangSound();
    } else if (ev.t === 'move' && (ev.a === me.id || ev.b === me.id)) buzz([80, 60, 160]);
  }
  var flashQueue = [];
  var flashing = false;
  function flash(card, text) {
    flashQueue.push([card, text]);
    if (!flashing) nextFlash();
  }
  function nextFlash() {
    var f = flashQueue.shift();
    var box = el['card-flash'];
    box.replaceChildren();
    flashing = !!f;
    if (!f) return;
    var inner = node('div', 'cf-in');
    inner.append(cardFace(f[0]), node('p', 'cf-text', f[1]));
    box.append(inner);
    setTimeout(nextFlash, 1900);
  }

  function moveText(ev) {
    var v = { a: nameOf(ev.a), b: nameOf(ev.b), ga: ev.ga, gb: ev.gb };
    if (ev.card === 'steal' && !ev.gb) return t('mvStealEmpty', v);
    if (!ev.ga) return t('mvGive', v);
    return t('mvSwap', v);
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
      // 右上角：「還剩幾件」緊貼在音樂開關左邊（按鈕文字會變長變短，所以每次量）
      var mb = el['screen-music'].getBoundingClientRect();
      if (mb.width) document.querySelector('.stage-head').style.right = Math.round(window.innerWidth - mb.left + 12) + 'px';
    }
    view.querySelectorAll('[data-show]').forEach(function (n) {
      n.hidden = n.getAttribute('data-show').split(' ').indexOf(s.phase) < 0;
    });
    view.querySelectorAll('[data-host]').forEach(function (n) { if (!me.host) n.hidden = true; });
    view.querySelectorAll('[data-player]').forEach(function (n) { if (me.host || me.screen) n.hidden = true; });
    view.querySelectorAll('[data-noscreen]').forEach(function (n) { if (me.screen) n.hidden = true; });
    view.querySelectorAll('[data-screen]').forEach(function (n) { if (!me.screen) n.hidden = true; });
    el['share-card'].hidden = el['share-card'].hidden || !(me.host || me.screen);

    if (s.phase === 'lobby') renderLobby(s);
    if (s.phase === 'lobby' && me.screen) renderScreenLobby(s);
    if (s.phase === 'tags') renderTags(s);
    if (s.phase === 'cards') renderCards(s);
    if (me.screen && s.phase !== 'lobby' && s.phase !== 'done') renderScreenPlayers(s);
    if (s.phase === 'turn' || s.phase === 'final') renderStage(s);
    if ((s.phase === 'turn' || s.phase === 'final') && !me.screen) renderHand(s);
    if (s.phase === 'duel') renderDuel(s);
    if (s.phase === 'swap') renderSwap(s);
    if (s.phase === 'done') renderDone(s);
    // 頂欄齒輪：只有手機主持人有東西可以改（自己要不要一起玩）
    var canSet = !!me.host && !s.hostScreen && (s.phase === 'lobby' || s.phase === 'done');
    if (canSet) document.body.setAttribute('data-game-settings', '');
    else document.body.removeAttribute('data-game-settings');
    if (!canSet && el['settings-dialog'].open) el['settings-dialog'].close();
    el['host-plays-room'].checked = !!s.settings.hostPlays;
    renderBack(s);
    if (me.host) {
      el['screen-later'].textContent = s.screens ? t('screenLaterOn', { n: s.screens }) : T.screenLater;
      el['tags-screen-tip'].hidden = s.phase !== 'tags' || !!s.screens;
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
      var enough = s.players.filter(function (p) { return p.playing; }).length >= s.minPlayers;
      el['start-game'].disabled = !enough;
      el['start-need'].hidden = enough;
      el['start-need'].textContent = needText(s);
      el['screen-open'].href = screenLink();
      // 主持人在電腦上：直接開新分頁；在手機上：叫他用電腦到網頁輸入房號
      var desktop = isDesktop();
      el['screen-open'].hidden = !desktop;
      el['screen-how'].hidden = desktop;
      if (!desktop) el['screen-how'].textContent = t('screenHowPhone', { code: s.code });
      el['screen-count'].hidden = !s.screens;
      el['screen-count'].textContent = t('screenCount', { n: s.screens });
    }
    el['settings-tag'].textContent = T.settingsTag;
    el['player-count'].textContent = t('playerCount', { n: s.players.length, max: s.maxPlayers });
    renderPlayers(el['player-list'], s.players);
  }

  // 發號碼：每支手機只看到自己的號碼
  function renderTags(s) {
    var box = el['tags-mine'];
    box.replaceChildren();
    if (me.screen) {
      var row = node('div', 'step-art is-tags');
      row.innerHTML = '<svg viewBox="0 0 260 180" aria-hidden="true">' + tagArt() + '</svg>';
      box.append(row, node('p', 'tags-screen', T.tagsScreen));
    } else if (you && you.myGift) {
      var art = node('div', 'tags-art');
      art.innerHTML = '<svg viewBox="0 0 160 126">' + giftBox(giftColor(you.myGift), String(you.myGift), 'happy') + '</svg>';
      var side = node('div', 'tags-side');
      side.append(node('span', 'tags-label', T.tagsMine), node('b', 'tags-number', t('tagsNumber', { n: you.myGift })));
      box.append(art, side);
    } else box.append(node('p', 'hint', T.tagsNoGift));
    el['tags-count'].textContent = t('tagsCount', { n: s.total });
    el['tags-count'].hidden = !me.screen && !me.host;
  }

  // 抽功能牌：手機點一張；抽完牌堆收起來，看自己的牌。主畫面看誰拿走哪一張
  function renderCards(s) {
    var picks = s.cards.picks;
    var by = {};
    Object.keys(picks).forEach(function (id) { by[picks[id]] = id; });
    var got = !!(you && you.card);
    var playing = !!(you && you.playing);
    el['cards-title'].textContent = got ? T.cardsGot : T.cardsTitle;
    el['cards-desc'].textContent = me.screen ? T.cardsDescScreen : got || !playing ? '' : T.cardsDesc;
    el['cards-desc'].hidden = !el['cards-desc'].textContent;
    var deck = el['cards-deck'];
    deck.hidden = got;
    deck.classList.toggle('is-lots', s.cards.count > 16);
    deck.replaceChildren();
    for (var i = 0; !got && i < s.cards.count; i += 1) {
      var who = by[i];
      var c = node(playing && !who ? 'button' : 'div', 'fcard-back' + (who ? ' is-taken' : ''));
      c.style.setProperty('--r', ((i * 37) % 7) - 3 + 'deg');
      if (who) {
        var p = playerOf(who);
        c.append(avatarSvg(p.avatar, 40, p.nickname));
        if (me.screen) c.append(node('b', 'fb-name', p.nickname));
      } else c.innerHTML = BACK_SVG;
      if (playing && !who) {
        c.type = 'button';
        c.setAttribute('aria-label', t('cardAria', { n: i + 1 }));
        (function (idx) { c.addEventListener('click', function () { ensureAudio(); popSound(); send({ t: 'pickCard', index: idx }); }); })(i);
      }
      deck.append(c);
    }
    var mine = el['cards-got'];
    mine.hidden = !got;
    if (!got) mine.dataset.card = '';
    else if (mine.dataset.card !== you.card) {
      mine.dataset.card = you.card;
      mine.replaceChildren(cardFace(you.card, { desc: true }));
    }
    el['cards-count'].textContent = t('cardsProgress', { n: Object.keys(picks).length, total: s.total });
    el['cards-wait'].hidden = me.screen || (playing && !got);
    el['cards-wait'].textContent = playing ? T.cardsWait : T.cardsWatch;
  }

  function renderScreenPlayers(s) {
    var list = el['sp-list'];
    list.replaceChildren();
    var players = s.players.filter(function (p) { return p.playing; });
    var count = players.length;
    list.classList.toggle('is-many', count > 12);
    list.classList.toggle('is-crowd', count > 24);
    list.style.setProperty('--rows', count > 12 ? Math.ceil(count / 2) : count);
    var now = s.phase === 'swap' ? s.swap.id : s.turn ? s.turn.id : null;
    players.forEach(function (p) {
      var li = node('li', 'sp-item' + (p.id === now ? ' is-now' : ''));
      li.append(avatarSvg(p.avatar, 28, p.nickname), node('span', 'sp-name', p.nickname));
      if (s.phase === 'duel' && s.duel.players.indexOf(p.id) >= 0) {
        var out = s.duel.type === 'popper' && s.duel.data.out && s.duel.data.out.indexOf(p.id) >= 0;
        li.append(node('span', 'sp-tag sp-duel' + (out ? ' is-out' : ''), out ? T.spDuelOut : T.spDuel));
      } else if (p.gift) li.append(node('span', 'sp-tag', t('tagsNumber', { n: p.gift })));
      list.append(li);
    });
  }

  // 主畫面大廳：左邊房號＋QR、右邊大頭像（新加入的跳出來，大家輕輕晃）
  var slSeen = {};
  function renderScreenLobby(s) {
    WoohopParty.roomCard(el['sl-code'], el['sl-qr'], s.code, shareLink());
    WoohopParty.settingsTag(el['sl-settings'], T.settingsTag, false);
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
        var tag = p.id === s.hostId ? T.hostBadge + (p.playing ? '' : '・' + T.notPlayingTag) : T.playerBadge;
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
      if (!player.playing) item.append(node('span', 't-caption', T.notPlayingTag));
      if (!player.online) item.append(node('span', 't-caption', T.offlineTag));
      if (me.host && player.id !== me.id) {
        item.append(kickButton(player, 'btn btn-sm btn-ghost kick'));
      }
      list.append(item);
    });
  }

  /* ---------- 台上（大家、主畫面） ---------- */

  // 籤筒：紅色圓筒、露出幾支籤，有表情
  function potArt() {
    var sticks = [[52, -14, '#ffc628'], [66, -6, '#7489E6'], [80, 0, '#4FB59A'], [94, 7, '#F3A4FB'], [108, 15, '#ffc628']];
    return '<ellipse cx="80" cy="152" rx="52" ry="6" fill="rgba(0,0,0,.12)"/>' +
      sticks.map(function (k, i) { return '<g class="pot-stick" style="animation-delay:' + i * 0.07 + 's"><g transform="rotate(' + k[1] + ' ' + k[0] + ' 80)"><rect x="' + (k[0] - 6) + '" y="' + (12 + (i % 2) * 8) + '" width="12" height="80" rx="5" fill="#f6dfb8" stroke="#22222c" stroke-width="4"/><rect x="' + (k[0] - 4) + '" y="' + (14 + (i % 2) * 8) + '" width="8" height="14" rx="3" fill="' + k[2] + '"/></g></g>'; }).join('') +
      '<path d="M38 70h84l-8 72q-1 8-9 8H55q-8 0-9-8z" fill="#d9473a" stroke="#22222c" stroke-width="5" stroke-linejoin="round"/><path d="M101 73h18l-8 69q-1 5-6 5H95z" fill="#b8372c"/>' +
      '<rect x="32" y="62" width="96" height="16" rx="8" fill="#ffc628" stroke="#22222c" stroke-width="5"/>' +
      '<circle cx="66" cy="104" r="5" fill="#22222c"/><circle cx="94" cy="104" r="5" fill="#22222c"/><path d="M68 116h24a12 12 0 0 1-24 0z" fill="#22222c"/><circle cx="55" cy="116" r="5" fill="#f08a7c"/><circle cx="105" cy="116" r="5" fill="#f08a7c"/>';
  }
  function pot(shaking) {
    var p = node('div', 'ds-pot' + (shaking ? ' is-shake' : ''));
    p.innerHTML = '<svg viewBox="0 0 160 162">' + potArt() + '</svg>';
    return p;
  }
  // 誰帶的 ➜ 現在在誰手上
  function flow(s, gift) {
    var row = node('div', 'ds-flow');
    var holder = holderOf(gift);
    if (s.owners[gift]) {
      var from = personChip(s.owners[gift], 'is-owner');
      from.append(node('small', '', T.ownerTag));
      row.append(from, node('span', 'ds-arrow', '➜'));
    }
    if (holder) row.append(personChip(holder, 'is-holder'));
    return row;
  }
  function popIn(n) { n.classList.add('is-pop'); return n; }

  var stageSig = '';
  function renderStage(s) {
    var turn = s.turn;
    el['round-tag'].textContent = s.phase === 'final' ? T.finalChip : t('turnProgress', { left: s.left });
    var sig = JSON.stringify([s.code, s.turnNo, turn.stage, turn.gift, turn.gifts, turn.events.length, turn.ask, s.phase]);
    if (sig !== stageSig) {
      stageSig = sig;
      drawStage(s);
    }
    // 出手的人數會一直變，只換字、不重畫
    el['stage-call'].textContent = turn.stage === 'grab' && turn.grabs ? t('grabCount', { n: turn.grabs }) : '';
    el['stage-timer'].hidden = !(turn.stage === 'grab' || turn.stage === 'shield');
  }

  function drawStage(s) {
    var turn = s.turn;
    var final = s.phase === 'final';
    var body = el['stage-body'];
    var name = nameOf(turn.id);
    var out = [];
    var title = function (text) { out.push(node('h2', 'ds-title', text)); };
    var sub = function (text, cls) { if (text) out.push(node('p', 'ds-sub' + (cls ? ' ' + cls : ''), text)); };
    // 這一輪最後發生的事（換手、被護盾擋下）
    var done = turn.events.filter(function (e) { return e.t === 'move' || e.t === 'shield'; });
    var said = done.length ? done[done.length - 1] : null;
    var saidText = said ? (said.t === 'shield' ? t('evShield', { by: nameOf(said.by) }) : moveText(said)) : '';

    if (turn.stage === 'call') {
      if (turn.again) out.push(node('span', 'ds-chip', T.callAgain));
      out.push(personChip(turn.id, 'is-big'));
      title(t('callTitle', { nickname: name }));
      out.push(pot(false));
      sub(T.callSub);
    } else if (turn.stage === 'draw') {
      title(T.drawTitle);
      out.push(pot(true));
      sub(T.drawSub);
    } else if (turn.stage === 'pick') {
      title(t('pickTitle', { nickname: name }));
      var pair = node('div', 'ds-pair');
      turn.gifts.forEach(function (g) { pair.append(giftSvg(g)); });
      out.push(popIn(pair));
      sub(T.pickSub);
    } else if (turn.stage === 'decide' && final) {
      out.push(personChip(turn.id, 'is-big'));
      title(t('finalTitle', { nickname: name }));
      var hold = node('div', 'ds-pair');
      var back = node('div', 'fcard-back is-show');
      back.innerHTML = BACK_SVG;
      hold.append(giftSvg(turn.gift), back);
      out.push(hold);
      sub(T.finalSub);
    } else if (turn.stage === 'decide') {
      title(t('openTitle', { nickname: name, n: turn.gift }));
      out.push(popIn(giftSvg(turn.gift, 'grin')));
      out.push(flow(s, turn.gift));
      sub(T.openSub, 'is-strong');
      sub(t('openWait', { nickname: name }));
    } else if (turn.stage === 'shield') {
      title(t('shieldTitle', { nickname: turn.ask.ids.map(nameOf).join(T.shieldJoin) }));
      var vs = node('div', 'ds-pair');
      vs.append(cardFace(turn.ask.card), node('b', 'ds-vs', 'VS'), cardFace('shield'));
      out.push(popIn(vs));
      var cards = turn.events.filter(function (e) { return e.t === 'card'; });
      if (cards.length) sub(eventText(cards[cards.length - 1]));
    } else if (turn.stage === 'grab') {
      title(T.grabTitle);
      if (saidText) out.push(node('p', 'ds-said', saidText));
      out.push(giftSvg(turn.gift, 'wow'));
      out.push(flow(s, turn.gift));
      sub(t('grabSub', { nickname: nameOf(holderOf(turn.gift)) }));
    } else {
      if (final) title(said ? T.settledFinal : t('settledPass', { nickname: name }));
      else title(t('settledNone', { nickname: nameOf(holderOf(turn.gift)) }));
      if (saidText) out.push(node('p', 'ds-said', saidText));
      var result = node('div', 'ds-pair');
      if (said) result.append(cardFace(said.t === 'shield' ? 'shield' : said.card));
      if (!final || !said) result.append(giftSvg(turn.gift, 'grin'));
      out.push(popIn(result));
      if (!final) out.push(flow(s, turn.gift));
      if (!me.host && !me.screen) sub(T.waitNext);
    }
    body.className = 'ds-body is-' + turn.stage;
    body.replaceChildren.apply(body, out);
  }

  // 倒數圈（搶、護盾都是 10 秒）
  var lastTick = -1;
  function tick() {
    var s = lastState;
    if (!s) return;
    if (s.turn && s.turn.at && (s.turn.stage === 'grab' || s.turn.stage === 'shield')) {
      var ms = s.turn.at - serverNow();
      var left = Math.max(0, Math.ceil(ms / 1000));
      el['stage-ring-arc'].setAttribute('stroke-dashoffset', (314.16 * (1 - Math.max(0, Math.min(1, ms / 10000)))).toFixed(1));
      if (el['stage-ring-num'].textContent !== String(left)) el['stage-ring-num'].textContent = String(left);
      el['stage-ring'].classList.toggle('is-urgent', left <= 3);
      if (left !== lastTick) { lastTick = left; if (left <= 3 && left > 0) tickSound(); }
    }
    if (s.phase === 'duel' && s.duel.type === 'seconds' && secondsLocal && secondsLocal.running) {
      var sec = (performance.now() - secondsLocal.t0) / 1000;
      var clock = document.getElementById('duel-clock');
      if (clock) clock.textContent = sec < 1 ? sec.toFixed(2) : '…';
    }
  }
  var ticker = 0;
  function syncTicker() {
    var want = lastState && (lastState.phase === 'turn' || lastState.phase === 'final' || lastState.phase === 'duel');
    if (want && !ticker) ticker = setInterval(tick, 100);
    if (!want && ticker) { clearInterval(ticker); ticker = 0; }
    tick();
  }

  /* ---------- 手機：我的牌、我的按鈕 ---------- */

  var targeting = null; // 正在挑對象：已經選的人 []，null＝沒在挑
  function bigButton(text, cls, fn) {
    var b = node('button', 'btn btn-lg btn-block ' + cls, text);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }

  function renderHand(s) {
    var act = el['hand-act'];
    var row = el['hand-row'];
    act.replaceChildren();
    row.replaceChildren();
    el['hand-panel'].classList.remove('is-hot');
    if (!you || !you.playing) {
      act.append(node('p', 'hint', T.actNotPlaying));
      return;
    }
    var turn = s.turn;
    var mine = turn.id === me.id;
    var hot = false;
    var say = function (text, cls) { act.append(node('p', cls || 'hint', text)); };
    var cardName = you.card ? T[CARD_NAME[you.card]] : '';

    if (you.asked) {
      hot = true;
      var ask = turn.ask;
      say(ask.by.length > 1 ? t('actShieldAskMany', { n: ask.by.length }) : t('actShieldAsk', { nickname: nameOf(ask.by[0]), card: T[CARD_NAME[ask.card]] }), 'act-title');
      act.append(
        bigButton(T.actShieldUse, 'btn-solid', function () { send({ t: 'shield', use: true }); }),
        bigButton(T.actShieldNo, 'btn-secondary', function () { send({ t: 'shield', use: false }); }),
      );
    } else if (mine && turn.stage === 'call') {
      hot = true;
      say(T.actYourTurn, 'act-title');
      act.append(bigButton(T.actDraw, 'btn-solid', function () { ensureAudio(); send({ t: 'draw' }); }));
      if (you.canTwo) act.append(bigButton(T.actTwo, 'btn-secondary', function () { ensureAudio(); send({ t: 'draw', two: true }); }));
    } else if (mine && turn.stage === 'pick') {
      hot = true;
      say(T.pickSub, 'act-title');
      var two = node('div', 'act-two');
      turn.gifts.forEach(function (g) { two.append(bigButton(t('actKeep', { n: g }), 'btn-solid', function () { send({ t: 'keep', gift: g }); })); });
      act.append(two);
    } else if (mine && turn.stage === 'decide') {
      hot = true;
      renderDecide(s, act, say, cardName);
    } else if (turn.stage === 'grab' && you.grabbed) {
      say(T.actGrabbed, 'act-title');
    } else if (turn.stage === 'grab' && you.canGrab) {
      hot = true;
      act.append(bigButton(T.actGrab, 'btn-solid act-grab', function () { send({ t: 'grab' }); }));
      say(you.gift ? T.actGrabNote : T.actGrabNoteEmpty);
    } else if (turn.stage === 'grab' && you.card === 'steal' && !you.used && holderOf(turn.gift) !== me.id) {
      say(T.actNoGrab);
    } else if (!you.used) say(T.actWait);
    el['hand-panel'].classList.toggle('is-hot', hot);

    if (you.card) row.append(cardFace(you.card, { small: true, used: you.used }));
    var info = node('div', 'hand-info');
    info.append(node('b', 'hand-name', t(you.used ? 'handNameUsed' : 'handName', { card: cardName })));
    if (!you.used) info.append(node('p', 'hand-desc', T[CARD_NAME[you.card] + 'Desc']));
    info.append(node('p', 'hand-gift', T.myGift + '・' + (you.gift ? t('resultGift', { n: you.gift, nickname: nameOf(s.owners[you.gift]) }) : T.myGiftNone)));
    row.append(info);
  }

  // 輪到我決定要不要出牌；要對人出的牌先挑人再按「出牌！」
  function renderDecide(s, act, say, cardName) {
    var final = s.phase === 'final';
    var targets = you.targets || [];
    var isMatch = you.card === 'match';
    var playable = !you.used && (isMatch ? Object.keys(targets) : targets).length > 0;
    if (targeting && playable) {
      say(isMatch ? T.actPickTwo : t('actPickOne', { card: cardName }), 'act-title');
      var okIds = !isMatch ? targets : targeting.length === 1 ? targets[targeting[0]].concat(targeting) : targeting.length === 2 ? targeting.slice() : Object.keys(targets);
      var grid = node('ul', 'act-people');
      s.players.filter(function (p) { return p.playing && p.id !== me.id; }).forEach(function (p) {
        var li = node('li');
        var on = targeting.indexOf(p.id) >= 0;
        var b = node('button', 'act-person' + (on ? ' is-on' : ''));
        b.type = 'button';
        b.disabled = okIds.indexOf(p.id) < 0;
        b.setAttribute('aria-pressed', String(on));
        b.append(avatarSvg(p.avatar, 44, p.nickname), node('b', '', p.nickname), node('small', '', p.gift ? t('tagsNumber', { n: p.gift }) : T.myGiftNone));
        b.addEventListener('click', function () {
          if (on) targeting.splice(targeting.indexOf(p.id), 1);
          else if (isMatch) targeting.push(p.id);
          else targeting = [p.id];
          render();
        });
        li.append(b);
        grid.append(li);
      });
      act.append(grid);
      say(T.actNotAllowed);
      var go = bigButton(T.actConfirm, 'btn-solid', function () { send({ t: 'play', targets: targeting }); });
      go.disabled = targeting.length !== (isMatch ? 2 : 1);
      act.append(go, bigButton(T.actCancel, 'btn-secondary', function () { targeting = null; render(); }));
      return;
    }
    say(T.actYourTurn, 'act-title');
    if (playable) {
      act.append(bigButton(t('actPlay', { card: cardName }), 'btn-solid', function () {
        targeting = !isMatch && targets.length === 1 ? [targets[0]] : [];
        render();
      }));
    } else if (!you.used) say(you.card === 'assign' || you.card === 'swap' || isMatch ? T.actNoTarget : t('actCardLater', { card: cardName }));
    act.append(bigButton(final ? T.actPassFinal : playable ? T.actPass : T.actOpened, playable ? 'btn-secondary' : 'btn-solid', function () { send({ t: 'pass' }); }));
  }

  /* ---------- 同時搶的對決 ---------- */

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
    el['duel-gift'].innerHTML = '<svg viewBox="0 0 160 126">' + giftBox(giftColor(s.turn.gift), String(s.turn.gift), 'wow') + '</svg>';
    el['duel-prize'].textContent = t('duelPrize', { n: s.turn.gift });
    // 開場轉拉霸；轉完（開始玩）就只留決定的那個遊戲名字
    el['duel-slot'].hidden = d.stage !== 'intro';
    el['duel-game'].hidden = d.stage === 'intro';
    el['duel-game'].textContent = T[DUEL_KEYS[d.type][0]];
    if (d.stage === 'intro') spinWheel(d);
    el['duel-rule'].textContent = d.stage === 'intro' ? '' : T[DUEL_KEYS[d.type][1]];
    drawDuelArt(d);
    el['duel-winner'].hidden = d.stage !== 'done';
    if (d.stage === 'done') el['duel-winner'].textContent = t('duelWinner', { nickname: nameOf(d.winner) });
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
    el['swap-title'].textContent = t('swapTitle', { nickname: self.nickname });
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
    if (w.done) {
      if (swapSpinState.sig === 'done' + w.id) return;
      swapSpinState = { sig: 'done' + w.id, done: true, on: w.target };
      applySwapSpin();
      el['swap-status'].textContent = t('swapResult', { a: self.nickname, ga: w.got, b: nameOf(w.target), gb: w.gift });
      setTimeout(function () { confetti(el['swap-panel']); }, 50);
      return;
    }
    var sig = w.target + '|' + w.at;
    if (swapSpinState.sig !== sig) {
      swapSpinState = { sig: sig, done: false, on: null };
      el['swap-status'].textContent = T.swapSpinning;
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

  function cardNote(p) {
    if (!p || !p.card || p.card === 'back') return '';
    return t(p.used ? 'resultCardUsed' : 'resultCardKept', { card: T[CARD_NAME[p.card]] });
  }

  function renderDone(s) {
    var tree = document.getElementById('done-tree');
    if (tree && !tree.firstChild) tree.innerHTML = '<svg viewBox="0 0 220 170">' + xmasArt() + '</svg>';
    var list = el['results-list'];
    list.hidden = !!me.screen;
    if (me.screen) return renderWall(s);
    list.replaceChildren();
    // 自己的一定排最上面
    s.results.slice().sort(function (a, b) { return (b.id === me.id) - (a.id === me.id); }).forEach(function (r) {
      var p = playerOf(r.id);
      var li = node('li', r.id === me.id ? 'is-me' : '');
      var head = node('div', 'res-head');
      head.append(avatarSvg(p.avatar, 32, p.nickname), node('b', '', p.nickname));
      var gifts = node('div', 'res-gifts');
      gifts.append(node('span', 'res-gift', t('resultGift', { n: r.gift, nickname: nameOf(r.owner) })));
      var notes = [cardNote(p), r.moves > 1 ? t('resultMoves', { n: r.moves }) : ''].filter(Boolean).join('・');
      li.append(head, gifts);
      if (notes) li.append(node('small', '', notes));
      list.append(li);
    });
  }

  // 主畫面：卡片牆，照「誰的禮物到了誰手上」的順序排，一張一張彈出來
  var wallSig = '';
  function renderWall(s) {
    var box = el['done-ring'];
    box.hidden = false;
    var sig = s.code + JSON.stringify(s.results);
    if (sig === wallSig) return;
    wallSig = sig;
    var by = {}, link = {}, order = [], seen = {};
    s.results.forEach(function (r) { by[r.id] = r; link[r.owner] = r.id; });
    s.results.forEach(function (r) {
      var cur = r.id;
      while (cur && !seen[cur]) { seen[cur] = true; order.push(cur); cur = link[cur]; }
    });
    var n = order.length;
    box.className = 'done-ring done-wall';
    box.replaceChildren();
    order.forEach(function (id, i) {
      var p = playerOf(id), r = by[id];
      var card = node('div', 'wall-card');
      card.style.animationDelay = (0.15 + i * Math.min(0.12, 2.4 / n)) + 's';
      card.style.setProperty('--tilt', ((i % 3) - 1) * 1.6 + 'deg');
      var chip = node('span', 'rn-gift');
      chip.append(node('span', 'rn-gift-t', t('ringGot', { nickname: nameOf(r.owner) })));
      card.append(avatarSvg(p.avatar, 64, p.nickname), node('b', 'rn-name', p.nickname), chip);
      var note = cardNote(p);
      if (note) card.append(node('span', 'rn-price', note));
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

  /* 填號碼的插圖：一個大禮物，緞帶上掛一張寫著號碼的吊牌，旁邊一枝麥克筆 */
  function tagArt() {
    return '<g transform="translate(10 10) scale(1.05)">' + giftBox('#EE7B6A', '', 'happy') + '</g>' +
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
    var g1 = '<g transform="translate(-6 78) scale(.55)">' + giftBox('#EE7B6A', '', 'happy') + '</g>';
    var g2 = '<g transform="translate(138 84) scale(.5)">' + giftBox('#7489E6', '', 'grin') + '</g>';
    return tree + g1 + g2;
  }

  /* ---------- 插圖：包好的禮物 ---------- */

  function giftBox(color, label, face) {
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
    var busy = s && (s.phase === 'duel' || (s.turn && (s.turn.stage === 'grab' || s.turn.stage === 'shield')));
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
  function cardSound() { var t0 = at(); if (t0 < 0) return; noise(t0, 0.5, 0.12, 3000); [392, 523.25, 783.99].forEach(function (f, i) { tone(f, t0 + 0.06 + i * 0.09, 0.22, 'triangle', 0.26); }); }
  function clangSound() { var t0 = at(); if (t0 < 0) return; [1046.5, 1568, 2217].forEach(function (f) { tone(f, t0, 0.7, 'sine', 0.2); }); noise(t0, 0.5, 0.08, 5000); }
  // 籤筒搖一搖：一陣一陣的喀啦聲
  function shakeSound() { var t0 = at(); if (t0 < 0) return; for (var i = 0; i < 22; i += 1) { noise(t0 + i * 0.125, 0.35 + (i % 3) * 0.12, 0.05, 2200 + (i % 4) * 500); if (i % 2) tone(700 + (i % 5) * 60, t0 + i * 0.125, 0.04, 'square', 0.05); } }
  function tickSound() { var t0 = at(); if (t0 < 0) return; tone(1400, t0, 0.04, 'square', 0.05); }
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
    var desc = desktop ? T.screenHowDesktop : t('screenHowPhone', { code: roomCode });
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
      track('giftsteal_game_started', { player_count: lastState.players.filter(function (p) { return p.playing; }).length, screens: lastState.screens });
      send({ t: 'startGame' });
      requestWakeLock();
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
    el['screen-copy'].addEventListener('click', function () {
      var label = el['screen-copy'].querySelector('.label');
      copyText(screenLink()).then(function () {
        label.textContent = T.copied;
        setTimeout(function () { label.textContent = T.screenCopy; }, 1600);
      }).catch(function () { label.textContent = T.copyFailed; });
    });
    el['swap-spin'].addEventListener('click', function () { ensureAudio(); send({ t: 'swapSpin' }); });
    el['screen-later'].addEventListener('click', openScreenLater);
    el['screen-music'].addEventListener('click', function () {
      // 應該在放卻沒聲音（瀏覽器還沒解鎖）：這一下是解鎖開始放，不是關掉
      var unlockOnly = music.want && !music.playing && lastState && musicWanted(lastState.phase);
      ensureAudio();
      if (!unlockOnly) music.want = !music.want;
      if (!music.want && music.playing) stopMusic();
      setTimeout(function () { if (lastState) syncMusic(lastState.phase); }, 120);
    });
    el['again'].addEventListener('click', function () {
      track('giftsteal_game_again');
      send({ t: 'again' });
    });
  }

  /* ---------- 離開 / 關閉房間（照搶答：頂欄返回鍵＝離開，開始後先確認） ---------- */

  // 頂欄齒輪（game.js 呼叫）：房間設定，大廳裡的主持人才有（齒輪也只在那時出現）
  window.openSettings = function () {
    if (!me || !me.host || !lastState || lastState.hostScreen || (lastState.phase !== 'lobby' && lastState.phase !== 'done')) return;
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
        if (isHost) track('giftsteal_room_closed');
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
      if (isHost) track('giftsteal_room_closed');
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
    seenEvents = null;
    stageSig = '';
    wallSig = '';
    renderedQrUrl = null;
    joinReported = false;
    justCreated = false;
    showView('home');
  }

  // 放在最後：上面的 var 都賦值完才開始
  init();
})();
