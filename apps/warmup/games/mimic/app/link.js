/*
 * 出題傳給朋友（2026-12-29）：錄音或上傳音檔出一題 → 拿到連結 ?q=代碼 → 朋友點開直接學、上排行榜。
 * 資料在 apps/mimic-share（/mimic/api/），保留 30 天。app.js 最後呼叫 MimicLink(api)，沒有文案的語言不會呼叫。
 *
 *   ask   出題（錄音／上傳後拖選 5 秒）→ 上傳 → mine
 *   mine  出題的人看的：連結、排行榜、寄音檔給自己、刪題
 *   朋友  借用一個人玩的流程（game.link）：聽 → 錄 → 填暱稱 → 分數 → 排行榜
 *
 * 這支手機出過、挑戰過哪些題記在 localStorage（mimic_links：{ 代碼: { key 或 token, mailed, exp } }）。
 */
window.MimicLink = function (api) {
  'use strict';

  var L = window.MIMIC.link;
  var BASE = window.MIMIC.base;
  var LANG = window.MIMIC.lang;
  var $ = api.$;
  var fill = api.fill;
  var track = api.track;
  var MAX_SEC = 5;
  var MIN_SEC = 0.3;
  var VIEW_SEC = 8; // 聲音線一次看幾秒：5 秒的框剛好占一大半，手指拖得準
  var MAX_FILE = 15 * 1024 * 1024;
  var MAX_VIDEO = 100 * 1024 * 1024; // 影片留在手機裡，只拿聲音和一張畫面
  var PIC_SIDE = 800;
  var PIC_BYTES = 250 * 1024; // 後端收到 300KB

  var q = null; // 現在這一題 { code, name, expiresAt, board, buf, pic }

  // ---------- 小工具 ----------

  function read(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; } }
  function write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 無痕模式存不了，照樣能玩 */ } }
  var links = read('mimic_links', {});
  Object.keys(links).forEach(function (c) { if (!(links[c].exp > Date.now())) delete links[c]; });
  function mine() { return (q && links[q.code]) || {}; }
  function remember(data) {
    links[q.code] = Object.assign({ exp: q.expiresAt }, links[q.code], data);
    write('mimic_links', links);
  }

  function call(path, fields, headers) {
    var opts = { headers: headers || {} };
    if (fields) {
      opts.method = 'POST';
      opts.body = new FormData();
      Object.keys(fields).forEach(function (k) { if (fields[k] != null) opts.body.append(k, fields[k]); });
    }
    return fetch(BASE + '/api/' + path, opts).then(function (r) {
      return r.json().then(function (d) {
        if (r.ok) return d;
        throw new Error(d.error || 'server');
      });
    });
  }
  function why(e) { return e && e.message === 'rate' ? L.rate : L.failed; }
  function wavBuffer(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('gone');
      return r.arrayBuffer();
    }).then(function (data) {
      // 都是 wavOf() 做的 16 位元單聲道，自己拆：不用先有 AudioContext（還沒點畫面時 iOS 不給）
      var v = new DataView(data);
      var n = (data.byteLength - 44) >> 1;
      var rate = v.getUint32(24, true);
      var buf = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: rate });
      var d = buf.getChannelData(0);
      for (var i = 0; i < n; i += 1) d[i] = v.getInt16(44 + i * 2, true) / 32768;
      return buf;
    });
  }
  function play(buf, from, sec) {
    if (api.busyRecording()) return;
    api.hush();
    window.Leader.stopPlaying();
    api.playAt(buf, api.audio().currentTime + 0.05, from, sec);
  }
  // openExternalBrowser=1 是 LINE 的規定：在群組點開會改用手機自己的瀏覽器，LINE 裡面的瀏覽器常常拿不到麥克風
  // 先播題目、停一下、再播學的，比較才聽得出像不像（老闆 12/29）
  function playPair(ref, buf) {
    if (api.busyRecording()) return;
    play(ref);
    api.playAt(buf, api.audio().currentTime + 0.05 + ref.duration + 0.5);
  }
  function sound() {
    var now = q;
    if (now.buf) return Promise.resolve(now.buf);
    return wavBuffer(BASE + '/api/q/' + now.code + '/audio').then(function (buf) { now.buf = buf; return buf; });
  }
  function picUrl(code, v) { return BASE + '/api/q/' + code + '/pic?v=' + (v || 0); } // 換過圖片 v 會加一，不會拿到快取的舊圖
  function questionUrl(code) { return location.origin + BASE + '/' + LANG + '/?q=' + code + '&openExternalBrowser=1'; }
  function cleanUrl() { return BASE + '/' + LANG + '/'; }
  function copy(text) {
    var old = function () {
      var t = document.createElement('textarea');
      t.value = text;
      t.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(t);
      t.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { /* 不支援 */ }
      t.remove();
      return ok ? Promise.resolve() : Promise.reject();
    };
    return navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(text).catch(old) : old();
  }
  function send(text, msg, from) {
    var url = questionUrl(q.code);
    var done = function (how) { track('mimic_link_shared', { method: how, from: from }); };
    msg.textContent = '';
    if (navigator.share) {
      navigator.share({ text: text + '\n' + url }).then(function () { done('share'); }).catch(function (e) { if (e && e.name !== 'AbortError') byCopy(); });
    } else byCopy();
    function byCopy() {
      copy(text + '\n' + url).then(function () { msg.textContent = L.copied; done('copy'); }, function () { if (from === 'maker') $('link-url').hidden = false; msg.textContent = from === 'maker' ? L.copyFailed : L.failed; });
    }
  }

  // ---------- 出題 ----------

  var made = null; // 選好的聲音 { buf, from, sec, source }
  var file = null; // 上傳的音檔 { buf, peaks }
  var sending = false;

  $('ask-art').innerHTML = api.recArt();
  var rec = window.Leader.recorder($('ask-rec-root'), { maxSec: MAX_SEC, onRecorded: function () {
    if (source() !== 'rec' || !rec.forward) return;
    setMade({ buf: rec.forward, from: 0, sec: Math.min(rec.forward.duration, MAX_SEC + 0.3), source: 'rec' });
  } });
  $('ask-rec-root').addEventListener('click', function () { api.hush(); setMade(null); }, true);

  function source() { return document.querySelector('input[name="ask-source"]:checked').value; }
  function setMade(next) {
    made = null;
    var msg = '';
    if (next) {
      var rate = next.buf.sampleRate;
      var d = next.buf.getChannelData(0).slice(Math.floor(next.from * rate), Math.floor((next.from + next.sec) * rate));
      var self = window.MimicScore.score(d, d, rate, rate); // 自己跟自己比：沒聲音就過不了
      if (self.ok) {
        made = next;
        msg = self.noisy ? api.T.makeNoPitch : next.source === 'rec' ? api.T.makeDone : '';
      } else msg = next.source === 'rec' ? api.T.tooQuiet : L.fileQuiet;
    }
    $('ask-msg').textContent = msg;
    $('ask-play').hidden = !next;
    $('ask-play').querySelector('span').textContent = next && next.source === 'file' ? L.preview : api.T.makePlay;
    $('ask-send').hidden = !made;
    $('ask-error').hidden = true;
  }
  function showAsk() {
    api.leaveGame();
    showTab('friends');
    q = null;
    rec.reset();
    dropFile();
    $('ask-input').value = '';
    $('wave-box').hidden = true;
    $('ask-pick-hint').textContent = L.pickHint;
    pickLook(false);
    document.querySelector('input[name="ask-source"][value="rec"]').checked = true;
    $('ask-rec').hidden = false;
    $('ask-file').hidden = true;
    api.resetIdea($('ask-idea-draw'));
    $('ask-name').value = read('mimic_name', '');
    setMade(null);
    api.showScreen('ask');
  }
  function pickLook(again) {
    $('ask-pick').textContent = again ? L.pickAgain : L.pick;
    $('ask-pick').className = again ? 'btn btn-secondary btn-block' : 'btn btn-lg btn-solid btn-block';
  }

  // ---------- 開場：出過的題目（記在這支手機，換手機要靠寄給自己的信） ----------

  // 分頁：現場一起玩／出題給朋友。出題、看過自己的題目後，返回時停在第二頁
  function showTab(name) {
    document.querySelector('input[name="mode"][value="' + name + '"]').checked = true;
    $('view-setup').dataset.mode = name;
  }
  Array.prototype.forEach.call(document.querySelectorAll('input[name="mode"]'), function (input) {
    input.addEventListener('change', function () {
      showTab(input.value);
      if (input.value === 'friends') track('mimic_link_tab');
    });
  });

  var PAST = 5; // 先列最新的幾題，其他的按了才列
  function past(all) {
    var codes = Object.keys(links).filter(function (c) { return links[c].key && links[c].exp > Date.now(); })
      .sort(function (a, b) { return links[b].exp - links[a].exp; });
    var list = $('past-list');
    list.textContent = '';
    $('ask-past').hidden = !codes.length;
    $('tab-dot').hidden = true;
    $('past-all').hidden = Boolean(all) || codes.length <= PAST;
    $('past-all').textContent = fill(L.pastAll, { n: codes.length });
    codes.slice(0, all ? codes.length : PAST).forEach(function (code) { list.appendChild(pastRow(code)); });
  }
  function pastRow(code) {
    var li = api.make('li');
    var row = api.make('button', 'score-row past-row');
    row.type = 'button';
    var art = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    art.setAttribute('viewBox', '0 0 160 124');
    art.setAttribute('aria-hidden', 'true');
    art.setAttribute('class', 'past-art');
    art.innerHTML = api.recArt();
    var who = api.make('span', 'who');
    var made = new Date(links[code].exp - 30 * 864e5);
    var state = api.make('small', '', ' ');
    who.append(api.make('span', '', made.toLocaleString(LANG, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })), state);
    var go = api.make('span', 'past-go', '›');
    go.setAttribute('aria-hidden', 'true');
    row.append(art, who, go);
    li.appendChild(row);
    row.addEventListener('click', function () {
      history.pushState({ mimic: 'game' }, '', '?q=' + code);
      load(code);
    });
    call('q/' + code).then(function (d) {
      state.textContent = d.board.length ? fill(L.pastScores, { n: d.board.length, p: d.board[0].points }) : L.pastNone;
      if (links[code] && d.board.length > (links[code].seen || 0)) {
        var dot = api.make('span', 'new-dot');
        dot.setAttribute('role', 'img');
        dot.setAttribute('aria-label', L.pastNew);
        who.firstChild.appendChild(dot);
        $('tab-dot').hidden = false;
      }
      if (!d.pic) return;
      var img = api.make('img', 'past-art');
      img.alt = '';
      img.onload = function () { art.replaceWith(img); };
      img.src = picUrl(code, d.picV);
    }).catch(function (e) {
      if (e.message !== 'gone') return; // 沒網路：日期照列，點進去會說打不開
      delete links[code]; // 被刪掉的題目不要再列
      write('mimic_links', links);
      past();
    });
    return li;
  }
  $('past-all').addEventListener('click', function () { past(true); });

  $('ask-open').addEventListener('click', function () { api.pushGameState(); showAsk(); });
  $('ask-idea-draw').addEventListener('click', api.drawIdea);
  Array.prototype.forEach.call(document.querySelectorAll('input[name="ask-source"]'), function (input) {
    input.addEventListener('change', function () {
      api.hush();
      rec.reset();
      $('ask-rec').hidden = source() !== 'rec';
      $('ask-file').hidden = source() !== 'file';
      setMade(null);
      if (source() === 'file' && file) settle();
    });
  });
  $('ask-play').addEventListener('click', function () {
    if (made) play(made.buf, made.from, made.sec);
    else if (file && source() === 'file') play(file.buf, sel.a, sel.b - sel.a);
    else if (rec.forward) play(rec.forward);
  });

  // ---------- 上傳音檔：在聲音線上拖選 ----------

  var sel = { a: 0, b: 0, v0: 0, view: VIEW_SEC }; // 選到的起訖秒數、畫面左邊是第幾秒、畫面有幾秒

  $('ask-pick').addEventListener('click', function () { api.audio(); $('ask-input').click(); });
  $('ask-input').addEventListener('change', function () {
    var f = this.files && this.files[0];
    this.value = '';
    if (!f) return;
    api.hush();
    dropFile();
    setMade(null);
    $('wave-box').hidden = true;
    var isVideo = /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name);
    if (f.size > (isVideo ? MAX_VIDEO : MAX_FILE)) { $('ask-msg').textContent = L.tooLarge; return; }
    $('ask-msg').textContent = L.reading;
    var turn = fileTurn;
    f.arrayBuffer().then(function (data) { return api.audio().decodeAudioData(data); }).then(function (buf) {
      if (turn !== fileTurn || api.screen() !== 'ask' || source() !== 'file') return;
      if (buf.duration > 600) { $('ask-msg').textContent = L.tooLarge; return; }
      if (buf.duration < MIN_SEC) { $('ask-msg').textContent = L.fileQuiet; return; }
      file = { buf: mono(buf), video: isVideo ? openVideo(f) : null };
      file.peaks = peaks(file.buf);
      // 從第一個有聲音的地方開始選
      var top = Math.max.apply(null, file.peaks);
      var first = 0;
      while (first < file.peaks.length - 1 && file.peaks[first] < top * 0.12) first += 1;
      sel.view = Math.min(VIEW_SEC, buf.duration);
      sel.a = Math.max(0, Math.min(first / 50 - 0.05, buf.duration - MIN_SEC));
      sel.b = Math.min(buf.duration, sel.a + MAX_SEC);
      sel.v0 = Math.max(0, Math.min(sel.a - 0.8, buf.duration - sel.view));
      pickLook(true);
      $('ask-pick-hint').textContent = f.name;
      $('wave-box').hidden = false;
      $('wave-scroll').hidden = buf.duration <= VIEW_SEC;
      $('wave-scroll').max = buf.duration - sel.view;
      settle();
    }).catch(function () { if (turn === fileTurn) $('ask-msg').textContent = isVideo ? L.readVideoFailed : L.readFailed; });
  });
  var fileTurn = 0; // 換檔案、離開時加一：還在讀的舊檔案回來就不理它
  function dropFile() {
    fileTurn += 1;
    pic = null;
    if (file && file.video) {
      URL.revokeObjectURL(file.video.src);
      file.video.removeAttribute('src');
      file.video.load();
    }
    file = null;
  }

  // ---------- 題目圖片：影片會用一張畫面，其他的做好後在題目頁換 ----------

  var pic = null; // 影片裡的畫面（jpg）
  var framing = Promise.resolve(); // 正在拿影片的畫面，送出前要等它

  // 畫到 canvas 再存成 jpg：縮小，也順便去掉照片裡的拍攝地點
  function shrink(img, w, h) {
    var scale = Math.min(1, PIC_SIDE / Math.max(w, h));
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    var g = c.getContext('2d');
    g.fillStyle = '#fff'; // 透明的 png 墊白底，不然會變黑
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    var tryAt = function (quality) {
      return new Promise(function (done) { c.toBlob(done, 'image/jpeg', quality); }).then(function (blob) {
        if (!blob) throw new Error('pic');
        return blob.size > PIC_BYTES && quality > 0.3 ? tryAt(quality - 0.15) : blob;
      });
    };
    return tryAt(0.85);
  }
  function openVideo(f) {
    var v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = URL.createObjectURL(f);
    v.load();
    return v;
  }
  function once(target, name, ms) {
    return new Promise(function (done, fail) {
      var end = function () { clearTimeout(timer); target.removeEventListener(name, ok); target.removeEventListener('error', bad); };
      var ok = function () { end(); done(); };
      var bad = function () { end(); fail(new Error(name)); };
      var timer = setTimeout(bad, ms);
      target.addEventListener(name, ok);
      target.addEventListener('error', bad);
    });
  }
  // 拿選到那一段中間的畫面。排隊拿：拖太快時只有最後一次算數
  function frame() {
    var from = file;
    if (!from || !from.video) return;
    var v = from.video;
    var at = (sel.a + sel.b) / 2;
    var stale = function () { return file !== from || source() !== 'file' || at !== (sel.a + sel.b) / 2; };
    framing = framing.then(function () {
      if (stale()) return null;
      // iPhone 要先播一下才會真的載入畫面（靜音可以自己播）
      var ready = v.readyState >= 2 ? Promise.resolve() : (function () {
        var wait = once(v, 'loadeddata', 6000);
        var p = v.play();
        if (p) p.catch(function () { /* 不給播就等它自己載入 */ });
        return wait;
      })();
      return ready.then(function () {
        v.pause();
        if (!v.videoWidth) throw new Error('no picture'); // 只有聲音的 mp4
        var seeked = once(v, 'seeked', 4000);
        v.currentTime = Math.min(at, Math.max(0, (v.duration || at) - 0.05));
        return seeked;
      }).then(function () { return shrink(v, v.videoWidth, v.videoHeight); }).then(function (blob) {
        if (!stale()) pic = blob;
      });
    }).catch(function () { /* 拿不到畫面就用預設插圖 */ });
  }
  function openPic(f) {
    var url = URL.createObjectURL(f);
    return new Promise(function (done, fail) {
      var img = new Image();
      img.onload = function () { shrink(img, img.naturalWidth, img.naturalHeight).then(done, fail); };
      img.onerror = fail;
      img.src = url;
    }).finally(function () { URL.revokeObjectURL(url); });
  }

  function mono(buf) {
    if (buf.numberOfChannels === 1) return buf;
    var out = new AudioBuffer({ length: buf.length, numberOfChannels: 1, sampleRate: buf.sampleRate });
    var d = out.getChannelData(0);
    for (var c = 0; c < buf.numberOfChannels; c += 1) {
      var s = buf.getChannelData(c);
      for (var i = 0; i < d.length; i += 1) d[i] += s[i] / buf.numberOfChannels;
    }
    return out;
  }
  // 每 0.02 秒的最大音量，畫線用
  function peaks(buf) {
    var d = buf.getChannelData(0);
    var step = Math.floor(buf.sampleRate / 50);
    var out = [];
    for (var i = 0; i < d.length; i += step) {
      var p = 0;
      for (var j = i; j < i + step && j < d.length; j += 1) p = Math.max(p, Math.abs(d[j]));
      out.push(p);
    }
    return out;
  }
  function paint() {
    if (!file || $('wave-box').hidden) return;
    var c = $('wave-canvas');
    var w = c.clientWidth;
    var h = c.clientHeight;
    var dpr = window.devicePixelRatio || 1;
    var g = c.getContext('2d');
    var css = getComputedStyle(document.documentElement);
    c.width = w * dpr;
    c.height = h * dpr;
    g.scale(dpr, dpr);
    var top = Math.max.apply(null, file.peaks) || 1;
    var bars = Math.floor(w / 5);
    for (var i = 0; i < bars; i += 1) {
      var t0 = sel.v0 + (i / bars) * sel.view;
      var t1 = sel.v0 + ((i + 1) / bars) * sel.view;
      var p = 0;
      for (var k = Math.floor(t0 * 50); k < Math.max(Math.floor(t0 * 50) + 1, t1 * 50); k += 1) p = Math.max(p, file.peaks[k] || 0);
      var bh = Math.max(3, (p / top) * (h - 16));
      var mid = (t0 + t1) / 2;
      g.fillStyle = mid >= sel.a && mid <= sel.b ? '#6f8ff5' : css.getPropertyValue('--faint').trim() || '#a9a9b8';
      g.fillRect(i * 5 + 1, (h - bh) / 2, 3, bh);
    }
    $('wave-sel').style.left = ((sel.a - sel.v0) / sel.view) * 100 + '%';
    $('wave-sel').style.width = ((sel.b - sel.a) / sel.view) * 100 + '%';
    $('wave-scroll').value = sel.v0;
    $('wave-range').textContent = fill(L.range, { from: sel.a.toFixed(1), to: sel.b.toFixed(1), sec: (sel.b - sel.a).toFixed(1) });
    [['wave-start', sel.a], ['wave-end', sel.b]].forEach(function (x) {
      $(x[0]).setAttribute('aria-valuemin', '0');
      $(x[0]).setAttribute('aria-valuemax', file.buf.duration.toFixed(1));
      $(x[0]).setAttribute('aria-valuenow', x[1].toFixed(1));
    });
  }
  // 選好放手：重畫、檢查這一段有沒有聲音
  function settle() {
    paint();
    setMade({ buf: file.buf, from: sel.a, sec: sel.b - sel.a, source: 'file' });
    frame();
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  // which：start／end 拉邊、move 整段移動。只能在畫面看得到的範圍裡
  function drag(which, from, dt) {
    var end = sel.v0 + sel.view;
    if (which === 'start') sel.a = clamp(from.a + dt, Math.max(sel.v0, from.b - MAX_SEC), from.b - MIN_SEC);
    else if (which === 'end') sel.b = clamp(from.b + dt, from.a + MIN_SEC, Math.min(end, from.a + MAX_SEC));
    else {
      var len = from.b - from.a;
      sel.a = clamp(from.a + dt, sel.v0, end - len);
      sel.b = sel.a + len;
    }
  }
  (function () {
    var held = null;
    var wave = $('wave');
    wave.addEventListener('pointerdown', function (e) {
      if (!file || held) return;
      api.hush();
      var box = $('wave-canvas').getBoundingClientRect();
      var which = e.target === $('wave-start') ? 'start' : e.target === $('wave-end') ? 'end' : 'move';
      var at = sel.v0 + ((e.clientX - box.left) / box.width) * sel.view;
      // 點在框外：框先跳過去
      if (which === 'move' && (at < sel.a || at > sel.b)) drag('move', { a: sel.a, b: sel.b }, at - (sel.a + sel.b) / 2);
      held = { id: e.pointerId, which: which, x: e.clientX, w: box.width, a: sel.a, b: sel.b };
      try { wave.setPointerCapture(e.pointerId); } catch (err) { /* 舊瀏覽器 */ }
      paint();
    });
    wave.addEventListener('pointermove', function (e) {
      if (!held || held.id !== e.pointerId) return;
      drag(held.which, held, ((e.clientX - held.x) / held.w) * sel.view);
      paint();
    });
    var drop = function (e) {
      if (!held || held.id !== e.pointerId) return;
      held = null;
      settle();
    };
    wave.addEventListener('pointerup', drop);
    wave.addEventListener('pointercancel', drop);
    ['start', 'end'].forEach(function (which) {
      $('wave-' + which).addEventListener('keydown', function (e) {
        var dt = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1 }[e.key];
        if (!dt || !file) return;
        e.preventDefault();
        drag(which, { a: sel.a, b: sel.b }, dt);
        settle();
      });
    });
    $('wave-scroll').addEventListener('input', function () {
      if (!file) return;
      api.hush();
      var by = Number(this.value) - sel.v0;
      sel.v0 += by;
      sel.a += by;
      sel.b += by;
      paint();
    });
    $('wave-scroll').addEventListener('change', function () { if (file) settle(); });
    window.addEventListener('resize', paint);
  })();

  $('ask-create').addEventListener('click', function () {
    if (!made || sending) return;
    var btn = this;
    var name = $('ask-name').value.trim();
    var pick = made;
    if (!name) {
      $('ask-error').textContent = L.needMyName;
      $('ask-error').hidden = false;
      $('ask-name').focus();
      return;
    }
    api.hush();
    sending = true;
    btn.disabled = true;
    btn.textContent = L.creating;
    $('ask-error').hidden = true;
    var image = null;
    framing.then(function () {
      image = pick.source === 'file' ? pic : null;
      return call('q', { lang: LANG, name: name, wav: api.wavOf([[pick.buf, { from: pick.from, sec: pick.sec }]]), pic: image });
    }).then(function (d) {
      write('mimic_name', name);
      var next = { code: d.code, name: name, expiresAt: d.expiresAt, board: [], buf: null, pic: image ? picUrl(d.code) : '' };
      track('mimic_link_created', { source: pick.source === 'file' && file && file.video ? 'video' : pick.source, sec: Math.round(pick.sec * 10) / 10, picture: image ? 'frame' : 'no' });
      links[d.code] = { key: d.key, exp: d.expiresAt };
      write('mimic_links', links);
      if (api.screen() !== 'ask') return; // 上傳到一半按返回：題目還在，只是不跳畫面
      q = next;
      history.replaceState(history.state, '', '?q=' + d.code);
      showMine(true);
    }).catch(function (e) {
      $('ask-error').textContent = why(e);
      $('ask-error').hidden = false;
    }).then(function () {
      sending = false;
      btn.disabled = false;
      btn.textContent = L.create;
    });
  });

  // ---------- 排行榜（出題的人、朋友共用） ----------

  function board(root, state) {
    root.textContent = '';
    root.appendChild(api.make('h2', '', L.boardTitle));
    if (state) {
      root.appendChild(api.make('p', 'hint', state.text));
      if (state.retry) {
        var again = api.make('button', 'btn btn-secondary btn-block', L.retry);
        again.type = 'button';
        again.addEventListener('click', state.retry);
        root.appendChild(again);
      }
      return;
    }
    if (mine().key && mine().seen !== q.board.length) remember({ seen: q.board.length }); // 看過了，紅點才會消失
    if (!q.board.length) {
      root.appendChild(api.make('p', 'hint', L.boardEmpty));
      return;
    }
    var list = api.make('ol', 'score-list');
    var hint = api.make('p', 'hint', q.board.some(function (r) { return r.audio; }) ? L.boardHint : '');
    q.board.forEach(function (r) {
      var li = api.make('li');
      var row = api.make(r.audio ? 'button' : 'div', 'score-row' + (r.me ? ' is-me' : ''));
      var badge = api.make('span', 'badge-n', String(r.rank));
      badge.style.setProperty('--who', ['#FFC628', '#aebcf3', '#f8b98a'][r.rank - 1] || '#fff');
      var who = api.make('span', 'who', r.name);
      if (r.me) who.appendChild(api.make('small', '', L.boardMe));
      row.append(badge, who, api.make('span', 'pts', String(r.points)));
      if (r.audio) {
        row.type = 'button';
        row.insertAdjacentHTML('beforeend', '<svg class="row-play" aria-hidden="true"><use href="#i-play"/></svg>');
        row.addEventListener('click', function () {
          api.audio(); // iOS：要在點擊當下叫醒
          (r.buf ? Promise.resolve(r.buf) : wavBuffer(BASE + '/api/q/' + q.code + '/audio/' + r.id)).then(function (buf) {
            r.buf = buf;
            if (!root.offsetParent) return null;
            return sound().then(function (ref) { if (root.offsetParent) playPair(ref, buf); });
          }).catch(function () { hint.textContent = L.playFailed; });
        });
      }
      li.appendChild(row);
      list.appendChild(li);
    });
    root.append(list, hint);
  }

  // ---------- 把音檔寄給自己（一人一封） ----------

  function mailCard(root, role, fields) {
    root.hidden = Boolean(mine().mailed);
    root.textContent = '';
    if (root.hidden) return;
    var id = role + '-email';
    // 選填的，平常只占一行，點了才展開（老闆 12/29 嫌太大）
    var fold = api.make('details', 'mail-fold');
    var title = api.make('summary', 'mail-title', role === 'maker' ? L.mailMaker : L.mailFriend);
    var body = api.make('div', 'mail-body');
    var input = api.make('input', 'input');
    input.id = id;
    input.type = 'email';
    input.setAttribute('aria-label', 'Email');
    input.autocomplete = 'email';
    input.placeholder = L.mailPlaceholder;
    var btn = api.make('button', 'btn btn-secondary', L.mailSend);
    btn.type = 'button';
    var row = api.make('div', 'link-row');
    row.append(input, btn);
    var check = api.make('label', 'check');
    var box = api.make('input');
    box.type = 'checkbox';
    check.append(box, api.make('span', '', L.mailMarketing));
    var error = api.make('p', 'form-error');
    error.setAttribute('role', 'alert');
    error.hidden = true;
    body.append(api.make('p', 'hint', L.mailHint), row, check, error);
    fold.append(title, body);
    root.appendChild(fold);
    btn.addEventListener('click', function () {
      var email = input.value.trim();
      error.hidden = true;
      if (!/^\S+@\S+\.\S+$/.test(email)) { error.textContent = L.mailInvalid; error.hidden = false; return; }
      btn.disabled = true;
      var code = q.code;
      call('q/' + code + '/mail', Object.assign({ email: email, marketing: box.checked ? '1' : '0' }, fields())).then(function () {
        track('mimic_link_emailed', { role: role, marketing: box.checked ? 'yes' : 'no' });
        if (q && q.code === code) remember({ mailed: true });
        root.textContent = '';
        var done = api.make('p', 'mail-done', fill(L.mailDone, { email: email }));
        done.setAttribute('role', 'status');
        root.appendChild(done);
      }).catch(function (e) {
        btn.disabled = false;
        error.textContent = e.message === 'already' ? L.mailAlready : e.message === 'email' ? L.mailInvalid : why(e);
        error.hidden = false;
      });
    });
  }

  // ---------- 出題的人看的 ----------

  function note(title, text, label, go) {
    $('link-note').hidden = false;
    $('link-mine').hidden = true;
    $('link-note-title').textContent = title;
    $('link-note-text').textContent = text || '';
    $('link-note-go').hidden = !label;
    $('link-note-go').textContent = label || '';
    $('link-note-go').onclick = go || null;
    api.showScreen('link');
  }
  function showPic() {
    $('link-pic').hidden = !q.pic;
    if (q.pic) $('link-pic').src = q.pic; else $('link-pic').removeAttribute('src');
  }
  $('link-art').innerHTML = api.recArt();
  $('link-pic-pick').addEventListener('click', function () { $('link-pic-input').click(); });
  $('link-pic-input').addEventListener('change', function () {
    var f = this.files && this.files[0];
    var now = q;
    var key = mine().key;
    var msg = $('link-pic-msg');
    this.value = '';
    if (!f || !now) return;
    $('link-pic-pick').disabled = true;
    msg.textContent = L.picSaving;
    openPic(f).catch(function () { throw new Error('bad_pic'); }).then(function (blob) {
      return call('q/' + now.code + '/repic', { key: key, pic: blob });
    }).then(function (d) {
      now.pic = picUrl(now.code, d.picV);
      track('mimic_link_repic');
      if (q !== now) return;
      showPic();
      msg.textContent = L.picSaved;
    }).catch(function (e) {
      if (q === now) msg.textContent = e.message === 'bad_pic' ? L.picFailed : why(e);
    }).then(function () { $('link-pic-pick').disabled = false; });
  });
  function showMine(fresh) {
    api.leaveGame();
    showTab('friends');
    $('link-note').hidden = true;
    $('link-mine').hidden = false;
    $('link-mine-title').textContent = fresh ? L.madeTitle : L.mineTitle;
    var until = new Date(q.expiresAt);
    $('link-mine-text').textContent = fill(L.madeText, { date: until.toLocaleDateString(LANG, { month: 'short', day: 'numeric' }) });
    showPic();
    $('link-pic-msg').textContent = '';
    $('link-url').value = questionUrl(q.code);
    $('link-url').hidden = true;
    $('link-msg').textContent = '';
    board($('mine-board'));
    mailCard($('mine-mail'), 'maker', function () { return { key: mine().key }; });
    api.showScreen('link');
  }
  function refresh() {
    if (!q || api.screen() !== 'link' || $('link-mine').hidden) return;
    var code = q.code;
    call('q/' + code, null, { 'x-token': mine().token || '' }).then(function (d) {
      if (!q || q.code !== code || api.screen() !== 'link') return;
      q.board = d.board;
      board($('mine-board'));
    }).catch(function () { /* 下次再更新 */ });
  }
  // 出題的人開著等：自己更新，不用一直按（切走就停）
  setInterval(function () { if (!document.hidden) refresh(); }, 20000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });

  $('link-url').addEventListener('focus', function () { this.select(); });
  $('link-copy').addEventListener('click', function () {
    copy($('link-url').value).then(function () { $('link-msg').textContent = L.copied; track('mimic_link_shared', { method: 'copy', from: 'maker' }); }, function () { $('link-url').hidden = false; $('link-msg').textContent = L.copyFailed; });
  });
  $('link-send').addEventListener('click', function () { send(L.sendText, $('link-msg'), 'maker'); });
  function withSound(done) {
    api.audio();
    var now = q;
    sound().then(function (buf) {
      if (q === now) done(buf);
    }).catch(function () { $('link-msg').textContent = L.playFailed; });
  }
  $('link-try').addEventListener('click', function () { withSound(startTry); });
  $('link-again').addEventListener('click', toAsk);
  function toAsk() {
    history.replaceState(history.state, '', cleanUrl());
    showAsk();
  }

  // ---------- 朋友打開題目 ----------

  function load(code) {
    q = null;
    note(L.loading);
    var token = (links[code] || {}).token || '';
    call('q/' + code, null, { 'x-token': token }).then(function (d) {
      q = { code: d.code, name: d.name, expiresAt: d.expiresAt, board: d.board, buf: null, pic: d.pic ? picUrl(d.code, d.picV) : '' };
      if (mine().key) {
        remember({ exp: d.expiresAt }); // 從信裡打開時先記的是估計值
        track('mimic_link_opened', { role: 'maker', players: d.board.length });
        showMine(false);
        return null;
      }
      return wavBuffer(BASE + '/api/q/' + code + '/audio').then(function (buf) {
        q.buf = buf;
        track('mimic_link_opened', { role: 'friend', players: d.board.length });
        startTry();
      });
    }).catch(function (e) {
      if (api.screen() !== 'link') return;
      if (e.message === 'gone') note(L.goneTitle, L.goneText, L.makeOne, toAsk);
      else note(L.failTitle, L.failText, L.retry, function () { load(code); });
    });
  }
  function startTry() {
    last = null;
    api.hush();
    api.startLink({ code: q.code, title: fill(L.titleOf, { name: q.name }), hint: L.turnHint, pic: q.pic, picAlt: L.picAlt }, q.buf);
    var isMine = Boolean(mine().key);
    $('link-seen').hidden = !(isMine || mine().token);
    $('link-report').hidden = isMine;
    $('take-board').hidden = false;
    $('link-more').hidden = false;
    $('link-name').hidden = false;
    $('take-error').hidden = true;
    // IG、FB、Threads 裡面的瀏覽器可能不給麥克風
    $('link-inapp').hidden = !/Instagram|FBAN|FBAV|Barcelona/i.test(navigator.userAgent);
    $('take-name').value = mine().name || read('mimic_name', '');
    hideGo();
  }
  $('link-seen').addEventListener('click', function () {
    if (mine().key) { showMine(false); return; }
    // 挑戰過的人：排行榜就放在這頁下面，不用再錄一次
    board($('take-board'));
    $('take-board').classList.add('in-listen');
    this.hidden = true;
  });

  var last = null; // 剛剛錄的那一次
  var saving = Promise.resolve();
  function hideGo() { $('take-go').hidden = true; }
  function recorded(take) {
    last = take;
    $('take-go').hidden = false;
    $('take-go').scrollIntoView({ block: 'end' }); // 小手機上「看分數」會在畫面外，錄完不知道要往下
    window.scrollBy(0, 24);
  }
  // 按「我要學了」時檢查：暱稱先填好，錄完才能直接上榜
  function named() {
    var name = $('take-name').value.trim();
    $('take-error').hidden = Boolean(name);
    if (!name) { $('take-name').focus(); return false; }
    write('mimic_name', name);
    return true;
  }
  $('take-go').addEventListener('click', function () {
    if (!last || api.busyRecording()) return;
    $('take-board').classList.remove('in-listen');
    hideGo();
    save(last, $('take-name').value.trim(), $('take-share').checked); // 公布分數的同時送出，看完排行榜就好了
    api.show();
  });
  function save(take, name, share) {
    var now = q;
    var root = $('take-board');
    board(root, { text: L.boardSaving });
    $('take-mail').hidden = true;
    $('more-mail').hidden = true;
    // 排隊送：連按兩次「再學一次」時，第二次要帶到第一次拿到的 token，才不會變成兩個人
    saving = saving.then(function () {
      return call('q/' + now.code + '/take', { name: name, points: take.points, share: share ? '1' : '0', token: (links[now.code] || {}).token, wav: share ? takeWav(take) : null });
    }).then(function (d) {
      now.board = d.board;
      links[now.code] = Object.assign({ exp: now.expiresAt }, links[now.code], { token: d.token, name: name });
      write('mimic_links', links);
      track('mimic_link_scored', { points: take.points, players: d.board.length, share: share ? 'yes' : 'no' });
      if (q !== now) return;
      board(root);
      mailCard($('take-mail'), 'friend', function () { return { token: mine().token, points: take.points, wav: takeWav(take) }; });
      $('more-mail').hidden = $('take-mail').hidden || Boolean(mine().key); // 出題的人自己的信在題目頁寄
      $('take-mail').hidden = true; // 按了「寄給自己」才打開
    }).catch(function (e) {
      if (q !== now) return;
      if (e.message === 'full') board(root, { text: L.boardFull });
      else if (e.message === 'gone') board(root, { text: L.goneTitle });
      else board(root, { text: L.boardFailed + why(e), retry: function () { save(take, name, share); } });
    });
  }
  function takeWav(take) { return api.wavOf([[take.buf, { from: take.r.mine.from, sec: Math.min(take.r.mine.sec, MAX_SEC + 0.3) }]]); }

  $('more-ask').addEventListener('click', toAsk);
  $('more-again').textContent = api.T.tryAgain;
  $('more-again').addEventListener('click', function () { $('next').click(); });
  $('story-link').addEventListener('click', function () { send(fill(L.sendMoreText, { p: last ? last.points : 0 }), $('story-msg'), 'friend'); });
  $('more-mail').addEventListener('click', function () {
    $('more-mail').hidden = true;
    $('take-mail').hidden = false;
    $('take-mail').querySelector('details').open = true;
    $('friend-email').focus();
  });

  // ---------- 限動圖 ----------

  var story = null; // { url, file, from }
  var storyTurn = 0;
  var theme = Math.floor(Math.random() * 4);
  // 按下去先複製連結（要在點擊當下），圖片同時做；做好才能按分享，手機要求分享也要在點擊當下
  function openStory(from) {
    api.hush();
    $('story-title').textContent = from === 'friend' ? L.shareScore : L.storyTitle;
    $('story-link').hidden = from !== 'friend'; // 出題的人在題目頁就有「傳給朋友」
    $('story-img').removeAttribute('src');
    $('story-msg').textContent = '';
    copy(questionUrl(q.code)).then(function () { $('story-msg').textContent = L.storyCopied; }, function () { $('story-msg').textContent = L.storyCopyFailed; });
    $('story-modal').showModal();
    track('mimic_story_made', { from: from });
    drawStory(from);
  }
  function drawStory(from) {
    var turn = storyTurn += 1;
    var score = from === 'friend';
    $('story-share').hidden = true;
    $('story-save').hidden = true;
    $('story-color').disabled = true;
    window.MimicStory({
      theme: theme, badge: L.storyBadge, pic: q.pic, art: api.recArt(),
      big: score && last ? last.points : undefined, unit: L.storyUnit,
      lead: !score ? L.storyMakerLead : fill(L.storyScoreLead, { title: fill(L.titleOf, { name: q.name }) }),
      sub: score ? L.storyScoreSub : L.storyMakerSub,
    }).then(function (blob) {
      if (turn !== storyTurn) return;
      var file = new File([blob], 'woohop.jpg', { type: 'image/jpeg' });
      if (story) URL.revokeObjectURL(story.url);
      story = { url: URL.createObjectURL(blob), file: file, from: from };
      $('story-img').src = story.url;
      $('story-save').href = story.url;
      $('story-save').hidden = false;
      $('story-color').disabled = false;
      $('story-share').hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
    }).catch(function () { if (turn === storyTurn) $('story-msg').textContent = L.storyFailed; });
  }
  $('story-color').addEventListener('click', function () { theme += 1; drawStory(story.from); });
  $('link-story').addEventListener('click', function () { openStory('maker'); });
  $('more-story').addEventListener('click', function () { openStory('friend'); });
  $('story-close').addEventListener('click', function () { $('story-modal').close(); });
  $('story-save').addEventListener('click', function () { track('mimic_link_shared', { method: 'story_save', from: story.from }); });
  $('story-share').addEventListener('click', function () {
    var now = story;
    // 只傳圖片：一起傳文字的話，有些手機的選單就不會出現限時動態
    navigator.share({ files: [now.file] }).then(function () { track('mimic_link_shared', { method: 'story', from: now.from }); }).catch(function (e) {
      if (e && e.name !== 'AbortError') $('story-msg').textContent = L.storyShareFailed;
    });
  });

  // ---------- 檢舉、刪題 ----------

  function openModal(id, msg) { $(msg).textContent = ''; $(id).showModal(); }
  $('report-open').addEventListener('click', function () {
    $('report-reason').value = '';
    $('report-send').hidden = false;
    openModal('report-modal', 'report-msg');
  });
  $('report-cancel').addEventListener('click', function () { $('report-modal').close(); });
  $('report-send').addEventListener('click', function () {
    var btn = this;
    btn.disabled = true;
    call('q/' + q.code + '/report', { reason: $('report-reason').value }).then(function () {
      btn.hidden = true;
      $('report-msg').textContent = L.reportDone;
      track('mimic_link_reported');
    }).catch(function (e) { $('report-msg').textContent = why(e); }).then(function () { btn.disabled = false; });
  });
  $('link-remove').addEventListener('click', function () { openModal('remove-modal', 'remove-msg'); });
  $('remove-cancel').addEventListener('click', function () { $('remove-modal').close(); });
  $('remove-go').addEventListener('click', function () {
    var btn = this;
    btn.disabled = true;
    call('q/' + q.code + '/delete', { key: mine().key }).then(function () {
      delete links[q.code];
      write('mimic_links', links);
      $('remove-modal').close();
      api.exit();
    }).catch(function (e) { $('remove-msg').textContent = why(e); }).then(function () { btn.disabled = false; });
  });

  return {
    // 網址有 ?q=：直接打開那一題。回 false 就照平常的開場（?tab=friends 停在「出題給朋友」，社群貼文用）
    open: function () {
      var params = new URLSearchParams(location.search);
      var code = (params.get('q') || '').toUpperCase();
      if (!/^[A-Z0-9]{8}$/.test(code)) {
        if (params.get('tab') === 'friends') showTab('friends');
        return false;
      }
      var meta = document.querySelector('meta[name="robots"]') || document.head.appendChild(document.createElement('meta'));
      meta.name = 'robots';
      meta.content = 'noindex';
      var key = params.get('k') || '';
      if (/^[A-Z0-9]{24}$/.test(key)) {
        // 信裡的連結帶著出題的人的密語：記下來就從網址拿掉，免得他複製網址時一起傳出去
        links[code] = Object.assign({ exp: Date.now() + 30 * 864e5 }, links[code], { key: key });
        write('mimic_links', links);
      }
      // 先墊一頁開場，按返回才回得到開場，不會直接離開
      history.replaceState(null, '', cleanUrl());
      history.pushState({ mimic: 'game' }, '', '?q=' + code);
      load(code);
      return true;
    },
    past: function () { past(); },
    recorded: recorded,
    named: named,
    recording: hideGo,
    // 回到開場、或開始一般的玩法：這一題的區塊收起來
    clear: function () {
      q = null;
      rec.reset();
      dropFile();
      ['link-seen', 'link-report', 'take-board', 'link-more', 'link-name', 'take-go'].forEach(function (id) { $(id).hidden = true; });
      $('take-board').classList.remove('in-listen');
    },
    busy: function () { return api.screen() === 'ask' && (Boolean(made) || rec.isRecording()); },
    isRecording: function () { return rec.isRecording(); },
  };
};
