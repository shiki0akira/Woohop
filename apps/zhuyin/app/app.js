/*
 * 注音猜禮物的客戶端。純瀏覽器 script（照兩真一假，沒有 bundler）。
 * 不是當場開當場玩的房間：全部走 HTTP，主辦頁收題目時每幾秒重新抓一次名單，其他時候按了才抓。
 *
 * 身分看網址（見 template.html 開頭）：?e=代碼 填題、&p=token 我的專屬頁、&h=key 主辦頁。
 * 填好題目的 token 也記在 localStorage（woohop-zhuyin-{代碼}），同一支手機再打開填題連結會直接回專屬頁。
 * h、p 是登入用的密語，GA 的 page_location 會拿掉（header.js 的 safeSearch）。
 */
(function () {
  'use strict';

  var T = window.T;
  var LANG = window.ZHUYIN.lang;
  var BASE = window.ZHUYIN.base;
  var API_ORIGIN = location.origin === window.ZHUYIN.siteOrigin ? window.ZHUYIN.workerOrigin : location.origin;
  var API = API_ORIGIN + BASE + '/api';

  var PROFILE_KEY = 'web100-profile'; // 暱稱與頭像跟系列其他遊戲共用同一份
  var TOKEN_PREFIX = 'woohop-zhuyin-';
  var CODE_RE = /^[A-Z0-9]{6}$/;
  var ZHUYIN_RE = /^[ㄅ-ㄩA-Z0-9]{1,10}$/; // 跟 src/zhuyin.js 一樣
  var KEYS = 'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄧㄨㄩㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦ';
  var POLL_MS = 5000;

  var params = new URLSearchParams(location.search);
  var code = (params.get('e') || '').toUpperCase();
  var hostKey = params.get('h') || '';
  var token = params.get('p') || '';
  var seeLink = params.get('s') === '1'; // 抽完題後的「看題目連結」

  var el = {};
  var currentAvatar = 'initial';
  var currentView = null;
  var mine = null; // 我的專屬頁資料（/me）
  var host = null; // 主辦頁資料（/host）
  var pollTimer = null;
  var zhuyinTouched = false; // 自己改過注音就不再自動蓋掉
  var editing = false;

  function init() {
    cacheElements();
    var profile = readProfile();
    currentAvatar = profile.avatar || 'initial';
    if (profile.nickname) el['nickname'].value = profile.nickname;
    renderAvatarPicker();
    renderKeypad();
    bindHome();
    bindFill();
    bindMine();
    bindHost();
    route();
  }

  function cacheElements() {
    [
      'view-home', 'view-fill', 'view-mine', 'view-host', 'view-error',
      'host-email', 'done-art', 'review-dialog', 'review-list', 'review-ok', 'review-cancel', 'stage-hint', 'create-event', 'create-error',
      'players-less', 'players-more', 'players-value',
      'intro-cards', 'intro-next', 'player-bar', 'host-email-error',
      'budget-min', 'budget-max', 'fill-budget', 'target-budget', 'hint-block', 'give-hint', 'allow-hints', 'target-hint', 'story-bars',
      'avatar-picker', 'nickname', 'want', 'zhuyin', 'keypad-toggle', 'keypad', 'zhuyin-hint',
      'player-email', 'player-marketing', 'submit-entry', 'cancel-edit', 'fill-error',
      'target-card', 'target-tiles', 'mine-status', 'mine-title', 'mine-desc',
      'mine-results', 'mine-result-list', 'mine-email', 'result-email', 'result-marketing', 'send-result',
      'result-email-done', 'result-email-error',
      'copy-host', 'copy-see', 'share-see', 'host-email-state', 'host-email-form', 'host-email-send', 'host-expire',
      'qr-box', 'copy-fill', 'share-fill', 'host-self-fill', 'player-count', 'player-list', 'players-empty',
      'draw', 'draw-need', 'start-reveal', 'undraw',
      'host-rules', 'rule-cards', 'rules-next', 'rules-back',
      'stage-no', 'stage-tiles', 'stage-next-text', 'stage-zhuyin-part', 'stage-say', 'stage-answer', 'stage-want',
      'stage-pair', 'stage-prev', 'stage-next', 'stage-music', 'music-hint', 'host-result-list', 'back-to-stage',
      'error-title', 'error-desc',
      'confirm-dialog', 'confirm-title', 'confirm-desc', 'confirm-cancel', 'confirm-ok',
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

  function readStore(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* 記不住就算了 */ }
  }
  function removeStore(key) {
    try { localStorage.removeItem(key); } catch (e) { /* 沒差 */ }
  }

  function readProfile() {
    try { return JSON.parse(readStore(PROFILE_KEY) || 'null') || {}; } catch (e) { return {}; }
  }

  function saveProfile(nickname) {
    writeStore(PROFILE_KEY, JSON.stringify({ nickname: nickname, avatar: currentAvatar }));
  }

  function track(name, p) {
    if (typeof gtag !== 'function') return;
    p = p || {};
    if (code && !p.event_id) p.event_id = code;
    gtag('event', name, p);
  }

  function node(tag, className, text) {
    var n = document.createElement(tag);
    if (className) n.className = className;
    if (text != null) n.textContent = text;
    return n;
  }

  function showError(target, message) {
    target.textContent = message;
    target.hidden = false;
  }

  function api(path, body) {
    var opts = body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {};
    return fetch(API + path, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(data.error || 'http_' + res.status);
          err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }

  function errorText(err) {
    var map = {
      name_required: 'errorNameRequired',
      want_required: 'errorWantRequired',
      hint_required: 'errorHintRequired',
      zhuyin_invalid: 'errorZhuyinInvalid',
      email_invalid: 'errorEmailInvalid',
      full: 'errorFull',
      closed: 'errorClosedDesc',
    };
    return t(map[err.message] || 'errorNetwork');
  }

  function pageUrl(query) {
    return location.origin + BASE + '/' + LANG + '/' + (query ? '?' + query : '');
  }
  function fillUrl() { return pageUrl('e=' + code); }
  function seeUrl() { return pageUrl('e=' + code + '&s=1'); }
  function hostUrl() { return pageUrl('e=' + code + '&h=' + hostKey); }

  function copy(button, text) {
    var label = button.querySelector('.label');
    var show = function (msg) {
      if (!label) return;
      var old = label.getAttribute('data-label') || label.textContent;
      label.setAttribute('data-label', old);
      label.textContent = msg;
      setTimeout(function () { label.textContent = old; }, 1500);
    };
    copyText(text).then(function () { show(T.copied); }, function () { show(T.copyFailed); });
  }

  // 複製到剪貼簿：navigator.clipboard 只在 https／localhost 才有，區網 IP 測試時退回 execCommand（照兩真一假）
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
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      area.remove();
      if (ok) resolve(); else reject(new Error('copy_failed'));
    });
  }

  function dateText(ms) {
    var d = new Date(ms);
    return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate();
  }

  function confirmDialog(titleKey, descKey, okKey, vars) {
    return new Promise(function (resolve) {
      el['confirm-title'].textContent = t(titleKey, vars);
      el['confirm-desc'].textContent = t(descKey, vars);
      el['confirm-ok'].textContent = t(okKey, vars);
      var dialog = el['confirm-dialog'];
      // Browser pane 不發 close 事件：每條路徑自己收（記憶 browser-pane-no-dialog-close-event）
      var finish = function (value) {
        el['confirm-ok'].onclick = null;
        el['confirm-cancel'].onclick = null;
        if (dialog.open) dialog.close();
        resolve(value);
      };
      el['confirm-ok'].onclick = function () { finish(true); };
      el['confirm-cancel'].onclick = function () { finish(false); };
      dialog.oncancel = function (event) { event.preventDefault(); finish(false); };
      dialog.showModal();
    });
  }

  /* ---------- 頭像（照兩真一假） ---------- */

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
    if (!id || id === 'initial') {
      var letter = Array.from((name || '').trim())[0] || '?';
      svg.innerHTML =
        '<rect width="64" height="64" fill="' + initialBg(name) + '"/>' +
        '<text x="32" y="33" text-anchor="middle" dominant-baseline="central" font-size="30" font-weight="900" fill="#22222c"></text>';
      svg.querySelector('text').textContent = letter;
      return svg;
    }
    var list = avatarList();
    var found = list[0];
    for (var i = 0; i < list.length; i += 1) if (list[i].id === id) found = list[i];
    svg.innerHTML = '<rect width="64" height="64" fill="' + found.bg + '"/>' + uniqueAvatarIds(found.svg);
    return svg;
  }

  function renderAvatarPicker() {
    var picker = el['avatar-picker'];
    picker.replaceChildren();
    var options = [{ id: 'initial', label: T.avatarInitialLabel }].concat(
      avatarList().map(function (avatar, index) { return { id: avatar.id, label: T.avatarLabel + ' ' + (index + 1) }; }),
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

  function personEl(p, size) {
    var wrap = node('span', 'person');
    wrap.append(avatarSvg(p.avatar, size || 32, p.name), node('span', 'person-name', p.name));
    return wrap;
  }

  function tiles(target, text) {
    target.replaceChildren();
    Array.from(text || '').forEach(function (ch) { target.append(node('span', 'tile', ch)); });
  }


  /* ---------- 說明規則的插圖（Leader.ruleCards 用，viewBox 160×126）----------
   * 照全站插圖畫法：window.Woohop 的 body（色塊錯開露白邊、虛線描邊）、makeFace（純黑表情）、
   * ground（地面虛線）、burst / plus / ring / dot 裝飾。新插圖別再自己畫線框風。 */
  var W = window.Woohop;
  var C = { yellow: '#FFC628', coral: '#fbbcb1', coralShade: '#f29b8c', blue: '#aebcf3', blueShade: '#8799E9', mint: '#a8dccb', mintShade: '#7cc9b1' };
  function artTile(x, y, w, ch) {
    var h = Math.round(w * 1.15);
    return W.body('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="6"/>', C.yellow, '', false) +
      '<text x="' + (x + w / 2) + '" y="' + (y + h / 2 + 1) + '" text-anchor="middle" dominant-baseline="central" font-size="' + Math.round(w * 0.6) + '" font-weight="900" fill="#22222c">' + ch + '</text>';
  }
  // 禮物盒：x 左邊、w 寬，底部貼地（y=118）
  function artGift(x, w, face) {
    var h = Math.round(w * 0.78);
    var top = 118 - h - 16;
    var cx = x + w / 2;
    return W.body('<rect x="' + x + '" y="' + (top + 16) + '" width="' + w + '" height="' + h + '" rx="6"/>', C.coral,
        '<path d="M' + (x + w * 0.7) + ' 0h60v130h-60z" fill="' + C.coralShade + '"/>') +
      W.body('<rect x="' + (x - 6) + '" y="' + top + '" width="' + (w + 12) + '" height="18" rx="5"/>', C.coral, '', false) +
      '<rect x="' + (cx - 6) + '" y="' + top + '" width="12" height="18" fill="' + C.yellow + '" ' + W.K + '/>' +
      '<path d="M' + cx + ' ' + top + 'c-14-16-28-4-2 0zM' + cx + ' ' + top + 'c14-16 28-4 2 0z" fill="' + C.yellow + '" ' + W.K + '/>' +
      W.makeFace(face || 'happy', cx, top + 16 + h * 0.48, w / 34);
  }
  // 圓滾滾的小人（出題、送禮、猜的人）
  function artBuddy(x, color, shade, face) {
    return W.body('<path d="M' + (x - 22) + ' 117c0-30 8-44 22-44s22 14 22 44z"/>', color,
        '<path d="M' + (x + 8) + ' 60h40v70h-40z" fill="' + shade + '"/>') +
      W.makeFace(face, x, 98, 1.7);
  }
  // 大螢幕上一組注音
  function artScreen(face) {
    return W.ground + W.burst(146, 16, C.yellow) + W.dot(12, 30, '#7489E6', 4) +
      '<path d="M66 96l-6 18h40l-6-18" fill="' + C.blueShade + '" ' + W.K + '/>' +
      W.body('<rect x="14" y="12" width="132" height="86" rx="12"/>', C.blue, '<path d="M118 0h40v110h-40z" fill="' + C.blueShade + '"/>', false) +
      '<rect x="24" y="22" width="112" height="66" rx="6" fill="#fff" ' + W.K + '/>' +
      artTile(34, 34, 28, 'ㄏ') + artTile(66, 34, 28, 'ㄈ') + artTile(98, 34, 28, 'ㄧ') +
      (face ? W.makeFace(face, 80, 108, 1) : '');
  }

  var RULE_ART = [
    // 先看注音：大螢幕一題注音
    function () { return artScreen(); },
    // 送禮的人拿出禮物
    function () {
      return W.ground + W.plus(132, 22, '#7489E6') + W.ring(20, 30, '#EE7B6A') + W.burst(84, 30, C.yellow) +
        artBuddy(46, C.blue, C.blueShade, 'grin') + artGift(84, 52, 'happy');
    },
    // 大家來猜：兩個人中間一個問號泡泡
    function () {
      return W.ground + W.dot(148, 60, '#4FB59A', 4) + W.plus(14, 60, C.yellow) +
        W.body('<path d="M60 8h40a12 12 0 0 1 12 12v22a12 12 0 0 1-12 12H88l-8 12l-6-12H60a12 12 0 0 1-12-12V20a12 12 0 0 1 12-12z"/>', '#ffe08a', '', false) +
        '<text x="80" y="32" text-anchor="middle" dominant-baseline="central" font-size="30" font-weight="900" fill="#22222c">?</text>' +
        artBuddy(36, C.blue, C.blueShade, 'wow') + artBuddy(124, C.mint, C.mintShade, 'worry');
    },
    // 公布答案：禮物從送禮的人傳到出題的人
    function () {
      return W.ground + W.burst(80, 18, C.yellow) + W.ring(146, 26, '#7489E6') +
        artBuddy(30, C.blue, C.blueShade, 'happy') + artBuddy(130, C.mint, C.mintShade, 'grin') +
        artGift(62, 36, 'smile') +
        '<path d="M58 40q22-14 44 0" fill="none" stroke="#7489E6" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M94 32l8 8l-11 3" fill="none" stroke="#7489E6" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>';
    },
  ];

  // 開好活動後「怎麼玩」的插圖：大家出題、一鍵抽題、照注音買禮物、聚會當天揭曉
  var INTRO_ART = [
    // 手機打字，注音一個一個跳出來
    function () {
      return W.ground + W.dot(14, 40, '#4FB59A', 4) + W.plus(150, 70, '#EE7B6A') +
        W.body('<rect x="22" y="44" width="54" height="74" rx="12"/>', C.blue, '<path d="M60 30h30v100h-30z" fill="' + C.blueShade + '"/>') +
        W.makeFace('happy', 49, 80, 1.8) +
        artTile(72, 12, 24, 'ㄏ') + artTile(100, 22, 24, 'ㄈ') + artTile(128, 32, 24, 'ㄧ');
    },
    // 抽題：兩張注音卡交換
    function () {
      var arrow = ' fill="none" stroke="#7489E6" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"';
      return W.ground + W.dot(150, 100, C.yellow, 4) + W.plus(12, 96, '#EE7B6A') +
        '<g transform="rotate(-8 46 74)">' + artTile(26, 48, 40, 'ㄏ') + '</g>' +
        '<g transform="rotate(8 114 74)">' + artTile(94, 48, 40, 'ㄅ') + '</g>' +
        '<path d="M46 36q34-30 68 0"' + arrow + '/><path d="M104 32l10 4l-2 -11"' + arrow + '/>';
    },
    // 照注音買禮物：禮物盒掛著注音吊牌
    function () {
      return W.ground + W.burst(26, 30, C.yellow) + W.dot(150, 96, '#4FB59A', 4) + W.ring(20, 84, '#EE7B6A') +
        artGift(44, 62, 'happy') +
        '<path d="M75 40q30-8 46-16" fill="none" ' + W.K + '/>' + artTile(116, 10, 28, 'ㄏ');
    },
    // 聚會當天揭曉：大螢幕
    function () { return artScreen(); },
  ];

  /* ---------- 畫面 ---------- */

  function showView(name) {
    ['home', 'fill', 'mine', 'host', 'error'].forEach(function (view) {
      el['view-' + view].hidden = view !== name;
    });
    var playing = name === 'host' || name === 'mine';
    document.body.setAttribute('data-game-mode', playing ? 'play' : 'browse');
    var badge = document.getElementById('game-bar-badge');
    if (badge) {
      badge.textContent = name === 'host' ? T.hostBadge : name === 'mine' || name === 'fill' ? T.playerBadge : '';
      badge.classList.toggle('b-host', name === 'host');
      badge.classList.toggle('b-info', name !== 'host');
    }
    if (name !== currentView) {
      currentView = name;
      window.trackPageView(BASE + '/' + LANG + '/' + name);
    }
    window.scrollTo(0, 0);
  }

  function showFatal(titleKey, descKey) {
    stopPoll();
    el['error-title'].textContent = t(titleKey);
    el['error-desc'].textContent = t(descKey);
    showView('error');
  }

  function setUrl(query) {
    history.replaceState(null, '', BASE + '/' + LANG + '/' + (query ? '?' + query : ''));
  }

  function route() {
    if (!CODE_RE.test(code)) {
      renderHome();
      return showView('home');
    }
    if (hostKey) return loadHost();
    if (!token) token = readStore(TOKEN_PREFIX + code) || '';
    if (token) return loadMine();
    // 看題目連結：這支手機沒填過題目，就看不到
    if (seeLink) return showFatal('errorSeeTitle', 'errorSeeDesc');
    // 填題：先確認活動還在、還在收題目
    api('/events/' + code)
      .then(function (info) {
        if (info.phase !== 'collect') return showFatal('errorClosedTitle', 'errorClosedDesc');
        showBudget(el['fill-budget'], info.budget);
        eventHints = info.hints !== false;
        openFill(null);
      })
      .catch(function () { showFatal('errorTitle', 'errorDesc'); });
  }

  /* ---------- 首頁：第 1 步設定人數 → 開活動 ---------- */

  var PLAYERS_MIN = 3;
  var PLAYERS_MAX = 60;
  var expected = 8;
  var justCreated = false; // 剛開好的活動先看「怎麼玩」，重新整理就直接到收題目

  // 預算是一個區間，預設 300～500 元（欄位的 value 寫在 template）
  function budgetValue() {
    var a = parseInt(el['budget-min'].value, 10);
    var b = parseInt(el['budget-max'].value, 10);
    if (!(a >= 0) || !(b > 0)) return '';
    return t('budgetRange', { min: Math.min(a, b), max: Math.max(a, b) });
  }
  var eventHints = true; // 主辦有沒有開「讓出題的人給提示」

  function showBudget(target, budget) {
    target.hidden = !budget;
    target.textContent = budget ? t('budgetNote', { budget: budget }) : '';
  }

  function renderPlayers() {
    el['players-value'].textContent = expected;
    el['players-less'].disabled = expected <= PLAYERS_MIN;
    el['players-more'].disabled = expected >= PLAYERS_MAX;
  }

  function renderHome() {
    Leader.lead(el['view-home'].querySelector('.lead-slot'), { index: 0, total: 5, title: T.lead.setup[0], say: '' });
    Leader.hideSay(true);
    renderPlayers();
  }

  function bindHome() {
    el['players-less'].addEventListener('click', function () { expected = Math.max(PLAYERS_MIN, expected - 1); renderPlayers(); });
    el['players-more'].addEventListener('click', function () { expected = Math.min(PLAYERS_MAX, expected + 1); renderPlayers(); });
    el['create-event'].addEventListener('click', function () {
      el['create-error'].hidden = true;
      var budget = budgetValue();
      if (!budget) {
        showError(el['create-error'], T.budgetNeed);
        el['budget-min'].focus();
        return;
      }
      el['create-event'].disabled = true;
      el['create-event'].textContent = T.creating;
      api('/events', { lang: LANG, expected: expected, budget: budget, hints: el['allow-hints'].checked, origin: location.origin })
        .then(function (data) {
          code = data.code;
          hostKey = data.hostKey;
          track('zhuyin_event_created', { event_id: code, player_count: expected, budget: budget });
          setUrl('e=' + code + '&h=' + hostKey);
          justCreated = true;
          loadHost();
        })
        .catch(function (err) { showError(el['create-error'], errorText(err)); })
        .then(function () {
          el['create-event'].disabled = false;
          el['create-event'].textContent = T.createButton;
        });
    });
  }

  /* ---------- 填題 ---------- */

  function renderKeypad() {
    Array.from(KEYS).forEach(function (ch) {
      var b = node('button', 'key', ch);
      b.type = 'button';
      b.addEventListener('click', function () {
        if (el['zhuyin'].value.length >= 10) return;
        el['zhuyin'].value += ch;
        zhuyinTouched = true;
      });
      el['keypad'].append(b);
    });
    var back = node('button', 'key key-wide', '⌫');
    back.type = 'button';
    back.setAttribute('aria-label', 'backspace');
    back.addEventListener('click', function () {
      el['zhuyin'].value = Array.from(el['zhuyin'].value).slice(0, -1).join('');
      zhuyinTouched = true;
    });
    el['keypad'].append(back);
  }

  var zhuyinTimer = null;
  var zhuyinSeq = 0;
  function autoZhuyin() {
    if (zhuyinTouched) return;
    clearTimeout(zhuyinTimer);
    zhuyinTimer = setTimeout(function () {
      var text = el['want'].value.trim();
      var seq = (zhuyinSeq += 1);
      if (!text) { el['zhuyin'].value = ''; return; }
      api('/zhuyin?text=' + encodeURIComponent(text)).then(function (data) {
        if (seq !== zhuyinSeq || zhuyinTouched) return;
        el['zhuyin'].value = data.zhuyin || '';
        el['zhuyin-hint'].textContent = data.zhuyin ? T.zhuyinAuto : T.zhuyinHint;
      }).catch(function () {});
    }, 350);
  }

  function bindFill() {
    el['nickname'].addEventListener('input', function () {
      var option = el['avatar-picker'].querySelector('[data-avatar="initial"]');
      if (option) option.replaceChildren(avatarSvg('initial', 56, el['nickname'].value));
    });
    el['want'].addEventListener('input', autoZhuyin);
    el['zhuyin'].addEventListener('input', function () {
      zhuyinTouched = el['zhuyin'].value.trim() !== '';
      // 只留注音、英文、數字；英文轉大寫
      var clean = el['zhuyin'].value.toUpperCase().replace(/[^ㄅ-ㄩA-Z0-9]/g, '');
      if (clean !== el['zhuyin'].value) el['zhuyin'].value = clean;
    });
    el['keypad-toggle'].addEventListener('click', function () {
      var open = el['keypad'].hidden;
      el['keypad'].hidden = !open;
      el['keypad-toggle'].setAttribute('aria-expanded', String(open));
    });
    el['submit-entry'].addEventListener('click', submitEntry);
    el['cancel-edit'].addEventListener('click', function () {
      editing = false;
      renderMine();
      showView('mine');
    });
  }

  function openFill(entry) {
    editing = !!entry;
    el['submit-entry'].textContent = editing ? T.saveButton : T.submitButton;
    el['cancel-edit'].hidden = !editing;
    el['fill-error'].hidden = true;
    // 改題目時 Email 已經留過了就不再問
    var emailBlock = [el['player-email'], el['player-email'].previousElementSibling, el['player-email'].nextElementSibling, el['player-marketing'].parentNode];
    emailBlock.forEach(function (n) { n.hidden = editing && !!(entry && entry.email); });
    if (entry) {
      el['nickname'].value = entry.name;
      currentAvatar = entry.avatar;
      renderAvatarPicker();
      el['want'].value = entry.want;
      el['zhuyin'].value = entry.zhuyin;
      zhuyinTouched = true;
    }
    el['hint-block'].hidden = !eventHints;
    el['give-hint'].value = entry ? entry.hint || '' : '';
    showView('fill');
  }

  function submitEntry() {
    var body = {
      name: el['nickname'].value.trim(),
      avatar: currentAvatar,
      want: el['want'].value.trim(),
      zhuyin: el['zhuyin'].value.trim(),
      hint: eventHints ? el['give-hint'].value.trim() : '',
      email: el['player-email'].value.trim(),
      marketing: el['player-marketing'].checked,
      origin: location.origin,
    };
    el['fill-error'].hidden = true;
    if (!body.name) return showError(el['fill-error'], T.errorNameRequired);
    if (!body.want) return showError(el['fill-error'], T.errorWantRequired);
    if (!ZHUYIN_RE.test(body.zhuyin)) return showError(el['fill-error'], T.errorZhuyinInvalid);
    if (eventHints && !body.hint) return showError(el['fill-error'], T.errorHintRequired);
    reviewEntry(body).then(function (ok) { if (ok) sendEntry(body); });
  }

  // 送出前跳一個確認框，把填的東西列出來看一次（Browser pane 不發 close 事件：每條路徑自己收）
  function reviewEntry(body) {
    return new Promise(function (resolve) {
      var list = el['review-list'];
      list.replaceChildren();
      var add = function (label, value, cls) {
        list.append(node('dt', '', label));
        var dd = node('dd', cls || '', value);
        list.append(dd);
        return dd;
      };
      add(T.reviewName, body.name);
      add(T.reviewWant, body.want);
      tiles(add(T.reviewZhuyin, '', 'zhuyin-tiles small'), body.zhuyin);
      if (eventHints) add(T.reviewHint, body.hint);
      if (!editing || body.email) add(T.reviewEmail, body.email || T.reviewNoEmail);
      var dialog = el['review-dialog'];
      var finish = function (value) {
        el['review-ok'].onclick = null;
        el['review-cancel'].onclick = null;
        if (dialog.open) dialog.close();
        resolve(value);
      };
      el['review-ok'].onclick = function () { finish(true); };
      el['review-cancel'].onclick = function () { finish(false); };
      dialog.oncancel = function (event) { event.preventDefault(); finish(false); };
      dialog.showModal();
    });
  }

  function sendEntry(body) {
    saveProfile(body.name);
    el['submit-entry'].disabled = true;
    var req = editing ? api('/events/' + code + '/me?p=' + token, body) : api('/events/' + code + '/join', body);
    req
      .then(function (data) {
        if (!editing) {
          token = data.token;
          writeStore(TOKEN_PREFIX + code, token);
          if (body.email) writeStore(TOKEN_PREFIX + code + '-email', body.email); // 主辦自己也出題的話，主辦頁的 Email 直接帶入
          track('zhuyin_player_joined', { email: body.email ? 1 : 0 });
        }
        editing = false;
        setUrl('e=' + code + '&p=' + token);
        mine = data.me;
        renderMine();
        showView('mine');
      })
      .catch(function (err) { showError(el['fill-error'], errorText(err)); })
      .then(function () { el['submit-entry'].disabled = false; });
  }

  /* ---------- 我的專屬頁 ---------- */

  function bindMine() {
    el['send-result'].addEventListener('click', function () {
      el['result-email-error'].hidden = true;
      api('/events/' + code + '/me?p=' + token, {
        action: 'email', email: el['result-email'].value.trim(), marketing: el['result-marketing'].checked, origin: location.origin,
      }).then(function (data) {
        mine = data.me;
        el['result-email-done'].hidden = false;
        el['send-result'].hidden = true;
        track('zhuyin_result_email');
      }).catch(function (err) { showError(el['result-email-error'], errorText(err)); });
    });
  }

  function loadMine() {
    api('/events/' + code + '/me?p=' + token)
      .then(function (data) {
        mine = data.me;
        setUrl('e=' + code + '&p=' + token);
        renderMine();
        showView('mine');
      })
      .catch(function (err) {
        // token 失效（被主辦移除、或換了活動）：當成還沒填
        if (err.status === 404 && err.message === 'not_player') {
          removeStore(TOKEN_PREFIX + code);
          token = '';
          setUrl('e=' + code);
          return route();
        }
        showFatal('errorTitle', 'errorDesc');
      });
  }

  function renderMine() {
    var m = mine;
    var phase = m.phase;
    var key = { collect: 'Collect', drawn: 'Drawn', revealing: 'Reveal', done: 'Done' }[phase];
    el['mine-title'].textContent = T['status' + key + 'Title'];
    el['mine-desc'].textContent = phase === 'collect' && m.entry.email ? t('statusCollectDescEmail', { email: m.entry.email }) : T['status' + key + 'Desc'];
    el['target-card'].hidden = !m.target || phase === 'done';
    if (m.target) tiles(el['target-tiles'], m.target.zhuyin);
    showBudget(el['target-budget'], m.budget);
    eventHints = m.hints !== false;
    el['target-hint'].hidden = !(m.target && m.target.hint);
    el['target-hint'].textContent = m.target && m.target.hint ? t('hintNote', { hint: m.target.hint }) : '';
    // 還在收題目：每幾秒看一下主辦抽了沒，抽好就自動換成要準備的注音
    if (phase === 'collect') startMinePoll(); else stopPoll();
    el['mine-results'].hidden = phase !== 'done';
    el['mine-email'].hidden = phase !== 'done' || !!m.entry.email;
    if (phase === 'done') resultList(el['mine-result-list'], m.items, m.entry.name);
  }

  function startMinePoll() {
    if (pollTimer) return;
    pollTimer = setInterval(function () {
      if (document.hidden || currentView !== 'mine') return;
      api('/events/' + code + '/me?p=' + token).then(function (data) {
        var changed = data.me.phase !== mine.phase;
        mine = data.me;
        if (changed) { renderMine(); window.scrollTo(0, 0); }
      }).catch(function () {});
    }, POLL_MS);
  }

  function resultList(target, items, highlightName) {
    target.replaceChildren();
    (items || []).forEach(function (it) {
      var li = node('li', 'result-row');
      if (highlightName && (it.owner.name === highlightName || it.buyer.name === highlightName)) li.classList.add('is-me');
      var z = node('div', 'zhuyin-tiles small');
      tiles(z, it.zhuyin);
      var pair = node('div', 'pair');
      pair.append(personEl(it.buyer, 28), node('span', 'arrow', '→'), personEl(it.owner, 28));
      li.append(z, node('span', 'want', it.want), pair);
      target.append(li);
    });
  }

  /* ---------- 主辦頁 ---------- */

  function bindHost() {
    el['copy-host'].addEventListener('click', function () { copy(el['copy-host'], hostUrl()); });
    el['copy-fill'].addEventListener('click', function () { copy(el['copy-fill'], fillUrl()); });
    el['copy-see'].addEventListener('click', function () { copy(el['copy-see'], seeUrl()); });
    if (navigator.share) {
      el['share-see'].hidden = false;
      el['share-see'].addEventListener('click', function () {
        navigator.share({ title: T.navTitle, text: T.seeDesc, url: seeUrl() }).catch(function () {});
      });
      el['share-fill'].hidden = false;
      el['share-fill'].addEventListener('click', function () {
        navigator.share({ title: T.navTitle, text: T.fillDesc, url: fillUrl() }).catch(function () {});
      });
    }
    el['host-self-fill'].addEventListener('click', function (event) {
      event.preventDefault();
      // 主辦也要出題：開填題頁（新分頁，主辦頁留著）
      window.open(fillUrl(), '_blank');
    });
    el['intro-next'].addEventListener('click', function () {
      justCreated = false;
      showIntro = false;
      pushStep();
      renderHost();
      window.scrollTo(0, 0);
    });
    // 抽好之後才給主辦網址：填 Email 寄給自己（不填也可以，複製網址存起來）
    el['host-email-send'].addEventListener('click', function () {
      el['host-email-error'].hidden = true;
      var email = el['host-email'].value.trim();
      if (!email) return showError(el['host-email-error'], T.errorEmailInvalid);
      el['host-email-send'].disabled = true;
      api('/events/' + code + '/host?h=' + hostKey, {
        action: 'email', email: email, origin: location.origin,
      })
        .then(function (data) { host = data; renderHost(); track('zhuyin_host_email'); })
        .catch(function (err) { showError(el['host-email-error'], errorText(err)); })
        .then(function () { el['host-email-send'].disabled = false; });
    });
    el['draw'].addEventListener('click', function () {
      var n = host.players.length;
      confirmDialog('drawConfirmTitle', 'drawConfirmDesc', 'drawConfirmOk', { n: n }).then(function (ok) {
        if (!ok) return;
        hostAction({ action: 'draw', origin: location.origin }).then(function () {
          track('zhuyin_drawn', { player_count: n });
          window.scrollTo(0, 0);
        });
      });
    });
    el['undraw'].addEventListener('click', function () {
      confirmDialog('undrawConfirmTitle', 'undrawConfirmDesc', 'undrawConfirmOk').then(function (ok) {
        if (ok) hostAction({ action: 'undraw' });
      });
    });
    // 聚會當天：先說明規則（照破冰遊戲的帶領步驟），按下一步才真的開始揭曉
    el['start-reveal'].addEventListener('click', function () {
      showingRules = true;
      pushStep();
      renderHost();
      window.scrollTo(0, 0);
      track('zhuyin_rules_shown');
    });
    el['rules-back'].addEventListener('click', function () {
      showingRules = false;
      renderHost();
    });
    el['rules-next'].addEventListener('click', function () {
      showingRules = false;
      pushStep();
      // 已經在揭曉（從揭曉畫面按返回回來看規則）：直接回到剛剛那題，不從頭開始
      if (host.phase === 'revealing') { renderHost(); window.scrollTo(0, 0); return; }
      hostAction({ action: 'reveal', k: 0, stage: 'zhuyin' }).then(function () {
        track('zhuyin_reveal_started', { player_count: host.items ? host.items.length : 0 });
        window.scrollTo(0, 0);
      });
    });
    el['stage-next'].addEventListener('click', stageNext);
    el['stage-prev'].addEventListener('click', stagePrev);
    el['stage-music'].addEventListener('click', function () {
      ensureAudio();
      music.want = !music.want;
      syncMusic(document.body.classList.contains('is-stage'));
    });
    el['back-to-stage'].addEventListener('click', function () {
      var last = host.items.length - 1;
      hostAction({ action: 'reveal', k: last, stage: 'answer' });
    });
    document.addEventListener('keydown', function (event) {
      if (currentView !== 'host' || !host || host.phase !== 'revealing') return;
      if (event.key === 'ArrowRight' || event.key === ' ') { event.preventDefault(); stageNext(); }
      if (event.key === 'ArrowLeft') stagePrev();
    });
  }

  function loadHost() {
    api('/events/' + code + '/host?h=' + hostKey)
      .then(function (data) {
        host = data;
        renderHost();
        showView('host');
        startPoll();
        if (host.phase === 'collect') pushStep(); // 讓手機返回手勢也會先跳確認
      })
      .catch(function () { showFatal('errorTitle', 'errorDesc'); });
  }

  // 收題目的時候每幾秒抓一次名單（分頁在背景就不抓）
  function startPoll() {
    stopPoll();
    pollTimer = setInterval(function () {
      if (document.hidden || !host || host.phase !== 'collect') return;
      api('/events/' + code + '/host?h=' + hostKey).then(function (data) { host = data; renderHost(); }).catch(function () {});
    }, POLL_MS);
  }
  function stopPoll() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  }

  var busy = false;
  function hostAction(body) {
    if (busy) return Promise.resolve();
    busy = true;
    return api('/events/' + code + '/host?h=' + hostKey, body)
      .then(function (data) {
        var wasPhase = host && host.phase;
        var moved = host && host.reveal && data.reveal && (host.reveal.k !== data.reveal.k || host.reveal.stage !== data.reveal.stage);
        host = data;
        renderHost();
        if (moved && data.reveal.stage === 'answer') setTimeout(function () { confetti(el['stage-want']); }, 60);
        if (data.phase === 'done' && wasPhase !== 'done') setTimeout(function () { confetti(el['done-art']); }, 300);
        if (moved) {
          var stage = el['view-host'].querySelector('.reveal-stage');
          stage.classList.remove('is-turning');
          void stage.offsetWidth; // 重新觸發切換動畫
          stage.classList.add('is-turning');
        }
      })
      .catch(function () {})
      .then(function () { busy = false; });
  }

  var renderedQr = null;
  var showingRules = false; // 只在這台電腦上：抽好題目後按「開始揭曉」先看規則

  // 主辦頁現在在哪一步（第 1 步設定人數在首頁）：[畫面, 步驟頭的 index]
  var HOST_STEPS = { intro: 1, collect: 2, drawn: 3, rules: 4 }; // 揭曉畫面像 IG 限動，不放步驟頭
  /* ---------- 返回鍵：主辦頁一步一步往回（收題目→怎麼玩、揭曉→說明規則→聚會當天），
   * 沒有上一步了才離開回遊戲首頁。抽題、揭曉進度是伺服器狀態，返回不會取消。 ---------- */
  var showIntro = false;
  var ignorePop = false;
  function pushStep() { history.pushState({ zhuyinStep: 1 }, '', location.href); }
  function hostBack() {
    var screen = hostScreen();
    if (screen === 'collect') showIntro = true;
    else if (screen === 'rules' && host.phase === 'drawn') showingRules = false;
    else if (screen === 'stage') showingRules = true;
    else return false;
    renderHost();
    window.scrollTo(0, 0);
    return true;
  }
  window.gameBack = function () {
    if (currentView === 'host' && hostBack()) {
      if (history.state && history.state.zhuyinStep) { ignorePop = true; history.back(); }
      return;
    }
    if (currentView === 'host') return leaveHost();
    location.href = document.getElementById('game-back').getAttribute('data-href');
  };
  // 還在收題目時主辦專用網址還沒給，離開就找不回來：先跳確認
  function leaveHost() {
    if (!host || host.phase !== 'collect') { location.href = BASE + '/' + LANG + '/'; return; }
    confirmDialog('leaveTitle', 'leaveDesc', 'leaveOk').then(function (ok) {
      if (ok) location.href = BASE + '/' + LANG + '/';
    });
  }
  window.addEventListener('popstate', function () {
    if (ignorePop) { ignorePop = false; return; }
    if (currentView !== 'host' || !host) return;
    if (hostBack()) return;
    // 手機返回手勢退到最前面了：先擋回來再問
    if (host.phase === 'collect') { pushStep(); leaveHost(); }
  });

  function hostScreen() {
    var phase = host.phase;
    if (phase === 'collect') return showIntro || (justCreated && host.players.length === 0) ? 'intro' : 'collect';
    if (phase === 'drawn') return showingRules ? 'rules' : 'drawn';
    if (phase === 'revealing') return showingRules ? 'rules' : 'stage';
    return 'done';
  }

  function renderHost() {
    var h = host;
    var screen = hostScreen();
    el['view-host'].setAttribute('data-screen', screen);
    el['view-host'].querySelectorAll('[data-screen]').forEach(function (n) {
      if (n === el['view-host']) return;
      n.hidden = n.getAttribute('data-screen').split(' ').indexOf(screen) < 0;
    });
    if (screen in HOST_STEPS) {
      var slot = screen === 'rules' ? el['host-rules'].querySelector('.lead-slot')
        : el['view-host'].querySelector('.lead-slot[data-screen]');
      var text = T.lead[screen];
      Leader.lead(slot, { index: HOST_STEPS[screen], total: 5, title: text[0], say: text[1] });
      Leader.hideSay(!text[1]);
    } else Leader.hideSay(true);
    if (screen === 'intro') Leader.ruleCards(el['intro-cards'], T.introCards, INTRO_ART);
    if (screen === 'rules') Leader.ruleCards(el['rule-cards'], T.ruleCards, RULE_ART);
    el['host-email-state'].hidden = !h.hostEmail;
    el['host-email-state'].textContent = h.hostEmail ? t('hostEmailSent', { email: h.hostEmail }) : '';
    el['host-email-form'].hidden = !!h.hostEmail;
    if (!h.hostEmail && !el['host-email'].value) el['host-email'].value = readStore(TOKEN_PREFIX + code + '-email') || '';
    el['host-expire'].textContent = t('hostExpire', { date: dateText(h.expiresAt) });

    if (renderedQr !== code && window.qrcode) {
      var qr = window.qrcode(0, 'M');
      qr.addData(fillUrl());
      qr.make();
      el['qr-box'].innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
      renderedQr = code;
    }

    var total = h.expected || 0;
    el['player-count'].textContent = total ? t('playersProgress', { n: h.players.length, total: total }) : t('playersCount', { n: h.players.length });
    el['player-bar'].style.setProperty('--p', total ? Math.min(100, (h.players.length / total) * 100) + '%' : '0%');
    el['player-bar'].parentNode.hidden = !total;
    el['players-empty'].hidden = h.players.length > 0;
    el['player-list'].replaceChildren();
    h.players.forEach(function (p) {
      var li = node('li', 'player');
      li.append(personEl(p, 36));
      if (h.phase === 'collect') {
        var rm = node('button', 'btn btn-ghost btn-sm remove', '×');
        rm.type = 'button';
        rm.setAttribute('aria-label', t('removeLabel', { name: p.name }));
        rm.addEventListener('click', function () {
          confirmDialog('removeConfirmTitle', 'removeConfirmDesc', 'removeConfirmOk', { name: p.name }).then(function (ok) {
            if (ok) hostAction({ action: 'remove', id: p.id });
          });
        });
        li.append(rm);
      }
      el['player-list'].append(li);
    });
    var enough = h.players.length >= 3;
    el['draw'].disabled = !enough;
    var arrived = total && h.players.length >= total;
    el['draw-need'].textContent = !enough ? t('drawNeed', { n: 3 }) : arrived ? T.allArrived : T.drawHint;
    el['draw-need'].classList.toggle('is-ready', !!arrived);

    if (h.phase === 'revealing') renderStage();
    if (h.phase === 'done') renderDoneWall(h.items);
    var onStage = screen === 'stage' || screen === 'done';
    document.body.classList.toggle('is-stage', onStage);
    document.body.classList.toggle('is-reveal', screen === 'stage'); // 揭曉畫面固定一整個螢幕，不捲動
    syncMusic(onStage);
    if (onStage) startSnow(); else stopSnow();
    stageTheme(onStage);
  }

  // 揭曉、結算固定淺色（淡藍底＋白卡片，照交換禮物拍賣會主畫面）；離開就還原使用者自己選的
  function stageTheme(on) {
    if (on) { document.body.dataset.stageTheme = '1'; document.documentElement.setAttribute('data-theme', 'light'); return; }
    if (!document.body.dataset.stageTheme) return;
    delete document.body.dataset.stageTheme;
    var saved = null;
    try { saved = localStorage.getItem('web100-theme'); } catch (e) { /* 拿不到就照系統 */ }
    if (saved === 'dark' || saved === 'light') document.documentElement.setAttribute('data-theme', saved);
    else document.documentElement.removeAttribute('data-theme');
  }

  /* ---------- 聚會當天的氣氛：照交換禮物拍賣會主畫面（天空藍背景＋飄雪＋彩帶） ---------- */

  function startSnow() {
    if (document.querySelector('body > .snow')) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var layer = node('div', 'snow');
    layer.setAttribute('aria-hidden', 'true');
    var star = '<svg viewBox="0 0 20 20"><path fill="#fff" d="M10 0l2 6 6-2-4 6 4 6-6-2-2 6-2-6-6 2 4-6-4-6 6 2z"/></svg>';
    for (var i = 0; i < 40; i += 1) {
      var f = document.createElement('i');
      var big = Math.random() < 0.35;
      var sz = big ? 14 + Math.random() * 12 : 5 + Math.random() * 6;
      f.style.left = (Math.random() * 100) + '%';
      f.style.width = f.style.height = sz + 'px';
      f.style.animationDuration = (10 + Math.random() * 14) + 's, ' + (3 + Math.random() * 3) + 's';
      f.style.animationDelay = (-Math.random() * 24) + 's, ' + (-Math.random() * 3) + 's';
      f.style.opacity = String(0.55 + Math.random() * 0.45);
      if (big) f.innerHTML = star; else f.className = 'dot';
      layer.append(f);
    }
    document.body.prepend(layer);
  }
  function stopSnow() {
    var layer = document.querySelector('body > .snow');
    if (layer) layer.remove();
  }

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
      piece.animate([
        { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(' + spin / 3 + 'deg)', opacity: 1, offset: 0.25 },
        { transform: 'translate(' + dx * 1.5 + 'px,' + (h - oy + 40) + 'px) rotate(' + spin + 'deg)', opacity: 0.9 },
      ], { duration: 1500 + Math.random() * 900, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' })
        .onfinish = (function (p) { return function () { p.remove(); }; })(piece);
    }
  }

  // 結算卡片牆：一題一張（注音、想要的、誰送誰），照揭曉順序一張一張彈出來
  function renderDoneWall(items) {
    var art = el['done-art'];
    if (!art.firstChild) art.innerHTML = '<svg viewBox="0 0 160 126">' + W.ground + W.burst(140, 22, C.yellow) + W.plus(22, 30, '#7489E6') + W.dot(150, 80, '#4FB59A', 4) + artGift(46, 66, 'happy') + '</svg>';
    var wall = el['host-result-list'];
    wall.replaceChildren();
    var n = items.length;
    wall.style.maxWidth = Math.max(1, n) * 276 + 'px'; // 人少時卡片不要被拉太寬
    items.forEach(function (it, i) {
      var card = node('li', 'wall-card');
      card.style.animationDelay = (0.15 + i * Math.min(0.12, 2.4 / n)) + 's';
      card.style.setProperty('--tilt', ((i % 3) - 1) * 1.6 + 'deg');
      var z = node('div', n > 12 ? 'zhuyin-tiles small' : 'zhuyin-tiles');
      tiles(z, it.zhuyin);
      var pair = node('div', 'pair');
      pair.append(personEl(it.buyer, 34), node('span', 'arrow', '→'), personEl(it.owner, 34));
      card.append(z, node('b', 'wall-want', it.want), pair);
      wall.append(card);
    });
  }

  function renderStage() {
    var r = host.reveal;
    var items = host.items;
    var it = items[r.k];
    el['stage-no'].textContent = t('stageNo', { k: r.k + 1, n: items.length });
    // 上面的進度條：看過的滿格、這題先半格（只看到注音）、揭曉答案才滿格
    el['story-bars'].replaceChildren();
    items.forEach(function (_, i) {
      var bar = node('span', 'story-bar');
      var fill = node('i');
      fill.style.width = i < r.k ? '100%' : i > r.k ? '0' : r.stage === 'answer' ? '100%' : '50%';
      bar.append(fill);
      el['story-bars'].append(bar);
    });
    tiles(el['stage-tiles'], it.zhuyin);
    el['stage-tiles'].style.setProperty('--n', it.zhuyin.length); // 注音排同一排，字多就縮
    var answer = r.stage === 'answer';
    el['stage-zhuyin-part'].hidden = answer;
    el['stage-answer'].hidden = !answer;
    el['stage-say'].replaceChildren(avatarSvg(it.buyer.avatar, 56, it.buyer.name), node('span', '', t('stageSay', { name: it.buyer.name })));
    // 出題的人有給提示就秀提示，沒有才請大家猜
    el['stage-hint'].textContent = it.hint ? t('hintNote', { hint: it.hint }) : T.stageGuess;
    el['stage-hint'].classList.toggle('has-hint', !!it.hint);
    el['stage-want'].textContent = it.want;
    el['stage-pair'].replaceChildren();
    var from = node('div', 'pair-side');
    from.append(node('span', 't-caption', T.stageFrom), personEl(it.owner, 64));
    var by = node('div', 'pair-side');
    by.append(node('span', 't-caption', T.stageBy), personEl(it.buyer, 64));
    el['stage-pair'].append(by, node('span', 'arrow', '→'), from);
    var last = r.k === items.length - 1;
    var nextText = !answer ? T.stageReveal : last ? T.stageFinish : T.stageNext;
    el['stage-next-text'].textContent = nextText;
    el['stage-next'].setAttribute('aria-label', nextText);
    el['stage-prev'].disabled = r.k === 0 && !answer;
  }

  function stageNext() {
    var r = host.reveal;
    if (r.stage === 'zhuyin') return hostAction({ action: 'reveal', k: r.k, stage: 'answer' });
    if (r.k < host.items.length - 1) return hostAction({ action: 'reveal', k: r.k + 1, stage: 'zhuyin' });
    hostAction({ action: 'finish', origin: location.origin }).then(function () {
      track('zhuyin_results_shown', { player_count: host.items.length });
    });
  }

  function stagePrev() {
    var r = host.reveal;
    if (r.stage === 'answer') return hostAction({ action: 'reveal', k: r.k, stage: 'zhuyin' });
    if (r.k > 0) hostAction({ action: 'reveal', k: r.k - 1, stage: 'answer' });
  }


  /* ---------- 聚會當天的配樂：照交換禮物拍賣會主畫面（Jingle Bells 副歌，公版旋律，WebAudio 自己合成） ----------
   * 揭曉、結算畫面才放，預設開；瀏覽器擋自動播放時，點畫面任何地方就開始。 */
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
  document.addEventListener('pointerdown', function () {
    ensureAudio();
    setTimeout(function () { syncMusic(document.body.classList.contains('is-stage')); }, 120);
  });
  var music = { want: true, playing: false, gain: null, timer: 0 };
  var N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9 };
  var TUNE = [
    ['E', 1], ['E', 1], ['E', 2], ['E', 1], ['E', 1], ['E', 2], ['E', 1], ['G', 1], ['C', 1.5], ['D', 0.5], ['E', 4],
    ['F', 1], ['F', 1], ['F', 1.5], ['F', 0.5], ['F', 1], ['E', 1], ['E', 1], ['E', 0.5], ['E', 0.5], ['E', 1], ['D', 1], ['D', 1], ['E', 1], ['D', 2], ['G', 2],
    ['E', 1], ['E', 1], ['E', 2], ['E', 1], ['E', 1], ['E', 2], ['E', 1], ['G', 1], ['C', 1.5], ['D', 0.5], ['E', 4],
    ['F', 1], ['F', 1], ['F', 1.5], ['F', 0.5], ['F', 1], ['E', 1], ['E', 1], ['E', 0.5], ['E', 0.5], ['G', 1], ['G', 1], ['F', 1], ['D', 1], ['C', 4],
  ];
  var BASS = ['C', 'C', 'C', 'C', 'F', 'C', 'G', 'G', 'C', 'C', 'C', 'C', 'F', 'C', 'G', 'C'];
  var BEAT = 0.36;
  var TUNE_BEATS = 64;
  var tuneTimes = [];
  (function () { var b = 0; TUNE.forEach(function (n) { tuneTimes.push(b); b += n[1]; }); })();

  function syncMusic(onStage) {
    var ctx = audio.ctx;
    var should = onStage && music.want;
    if (should && !music.playing && ctx && ctx.state === 'running') startMusic();
    if (!should && music.playing) stopMusic();
    if (!el['stage-music']) return;
    var label = music.want ? T.musicOn : T.musicOff;
    if (el['stage-music'].textContent !== label) el['stage-music'].textContent = label;
    el['music-hint'].hidden = !(should && !music.playing);
  }
  function startMusic() {
    var ctx = audio.ctx;
    music.gain = ctx.createGain();
    music.gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    music.gain.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + 0.8);
    music.gain.connect(ctx.destination);
    music.playing = true;
    music.start = ctx.currentTime + 0.1;
    music.beat = 0;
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
  function scheduleMusic() {
    var ctx = audio.ctx;
    if (!ctx || !music.gain) return;
    var horizon = ctx.currentTime + 0.6;
    while (music.start + music.beat * BEAT < horizon) {
      var inLoop = music.beat % TUNE_BEATS;
      var t0 = music.start + music.beat * BEAT;
      for (var i = 0; i < TUNE.length; i += 1) {
        var bt = tuneTimes[i];
        if (bt >= inLoop && bt < inLoop + 1) bell(523.25 * Math.pow(2, N[TUNE[i][0]] / 12), t0 + (bt - inLoop) * BEAT, Math.min(TUNE[i][1], 2) * BEAT);
      }
      if (inLoop % 2 === 0) {
        var root = BASS[Math.floor(inLoop / 4)];
        musicTone(130.81 * Math.pow(2, N[root] / 12) * (inLoop % 4 === 2 ? 1.5 : 1), t0, BEAT * 1.6, 'triangle', 0.18);
      }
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
  function bell(freq, t0, dur) {
    musicTone(freq, t0, dur + 0.25, 'sine', 0.22);
    musicTone(freq * 2, t0, dur * 0.6 + 0.1, 'sine', 0.07);
    musicTone(freq * 3.01, t0, 0.18, 'sine', 0.03);
  }
  function sleigh(t0, peak) {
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

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
