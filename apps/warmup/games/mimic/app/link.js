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
  var HAS_RANDOM = Boolean(L.tabRandom); // 玩別人的題：文案寫好的語言才有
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

  // 公開、拿出來會改期限。made 是出題的時間，本來從期限往回算 30 天，改期限前要先記下來
  function keepExp(code, exp) {
    var item = links[code];
    if (!item || item.exp === exp) return;
    if (!item.made) item.made = item.exp - 30 * 864e5;
    item.exp = exp;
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

  // ---------- 點排行榜上的人：看他公布分數的那一塊（老闆 12/31）。先播題目、停一下、再播他學的 ----------

  var replay = null; // { ref, buf, r 評分結果, raf }
  // 分數用排行榜上的；線和四項從錄音重算，評分方式以後改了也不會跟名次打架
  function openReplay(row, ref, buf) {
    if (api.busyRecording()) return;
    var r = window.MimicScore.score(ref.getChannelData(0), buf.getChannelData(0), buf.sampleRate, ref.sampleRate);
    if (!r.ok) throw new Error('quiet');
    closeReplay();
    replay = { ref: ref, buf: buf, r: r, raf: 0, name: row.name };
    $('replay-label').textContent = r.noisy ? api.T.stageLabelLoud : api.T.stageLabel;
    $('replay-note').hidden = r.noisy;
    $('replay-num').textContent = row.points;
    $('replay-word').textContent = api.wordFor(row.points);
    api.showParts({ r: r }, $('replay-parts'));
    $('replay-modal').showModal();
    track('mimic_board_replayed');
    playReplay();
  }
  function playReplay() {
    var now = replay;
    var A = now.r.ref;
    var B = now.r.mine;
    cancelAnimationFrame(now.raf);
    play(now.ref, A.from, A.sec); // 會先停掉上一次播的
    var from = api.audio().currentTime + 0.05;
    var then = from + A.sec + 0.5;
    api.playAt(now.buf, then, B.from, B.sec);
    api.pop($('replay-num'));
    (function step() {
      if (replay !== now) return;
      var t = api.audio().currentTime;
      var part = function (at, sec) { return Math.max(0, Math.min(1, (t - at) / sec)); };
      $('replay-say').textContent = t < then - 0.25 ? api.T.showOriginal : fill(api.T.showPlayer, { who: now.name });
      window.MimicStage.draw($('replay-stage'), now.r, part(from, A.sec), part(then, B.sec));
      if (t < then + B.sec) now.raf = requestAnimationFrame(step);
    })();
  }
  function closeReplay() {
    if (!replay) return false;
    cancelAnimationFrame(replay.raf);
    replay = null;
    api.hush();
    if ($('replay-modal').open) $('replay-modal').close();
    return true;
  }
  $('replay-again').addEventListener('click', playReplay);
  $('replay-close').addEventListener('click', closeReplay);
  $('replay-modal').addEventListener('close', closeReplay); // 按 Esc 關的
  window.addEventListener('resize', function () { if (replay) window.MimicStage.draw($('replay-stage'), replay.r, 1, 1); });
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
      copy(text + '\n' + url).then(function () { if (from === 'maker') copied(true); else msg.textContent = L.copied; done('copy'); }, function () { if (from === 'maker') $('link-url').hidden = false; msg.textContent = from === 'maker' ? L.copyFailed : L.failed; });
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
    if (HAS_RANDOM) $('ask-public').checked = false; // 公開要自己勾，不記上次的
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
      if (input.value === 'random') track('mimic_random_tab');
      tabUrl();
    });
  });

  // 分頁記在網址上，重新整理留在同一頁（老闆 12/31）。只在開場改：玩到一半的那筆網址是題目的
  function tabUrl() {
    if (api.screen() !== 'setup') return;
    var url = new URL(location.href);
    var tab = $('view-setup').dataset.mode;
    url.searchParams.delete('q');
    if (tab === 'friends' || tab === 'random') url.searchParams.set('tab', tab); else url.searchParams.delete('tab');
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }
  window.addEventListener('popstate', tabUrl); // 從遊戲裡回到開場
  function madeAt(c) { return links[c].made || links[c].exp - 30 * 864e5; }
  var PAST = 5; // 先列最新的幾題，其他的按了才列
  function past(all) {
    var codes = Object.keys(links).filter(function (c) { return links[c].key && links[c].exp > Date.now(); })
      .sort(function (a, b) { return madeAt(b) - madeAt(a); });
    var list = $('past-list');
    list.textContent = '';
    $('ask-past').hidden = !codes.length;
    $('tab-dot').hidden = true;
    $('past-all').hidden = Boolean(all) || codes.length <= PAST;
    $('past-all').textContent = fill(L.pastAll, { n: codes.length });
    codes.slice(0, all ? codes.length : PAST).forEach(function (code) { list.appendChild(pastRow(code)); });
  }
  // 挑戰過的題目（自己出的不列）：最近玩的在前
  function played(all) {
    if (!HAS_RANDOM) return;
    var codes = Object.keys(links).filter(function (c) { return links[c].token && !links[c].key && links[c].exp > Date.now(); })
      .sort(function (a, b) { return (links[b].at || 0) - (links[a].at || 0); });
    var list = $('played-list');
    list.textContent = '';
    $('rand-past').hidden = !codes.length;
    $('played-all').hidden = Boolean(all) || codes.length <= PAST;
    $('played-all').textContent = fill(L.pastAll, { n: codes.length });
    codes.slice(0, all ? codes.length : PAST).forEach(function (code) { list.appendChild(pastRow(code)); });
  }
  if (HAS_RANDOM) $('played-all').addEventListener('click', function () { played(true); });
  function pastRow(code) {
    var isMine = Boolean(links[code].key);
    var li = api.make('li');
    var row = api.make('button', 'score-row past-row');
    row.type = 'button';
    var art = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    art.setAttribute('viewBox', '0 0 160 124');
    art.setAttribute('aria-hidden', 'true');
    art.setAttribute('class', 'past-art');
    art.innerHTML = api.recArt();
    var who = api.make('span', 'who');
    var made = new Date(links[code].made || links[code].exp - 30 * 864e5);
    var state = api.make('small', '', ' ');
    var label = isMine ? made.toLocaleString(LANG, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : links[code].by ? fill(L.titleOf, { name: links[code].by }) : '…';
    who.append(api.make('span', '', label), state);
    var go = api.make('span', 'past-go', '›');
    go.setAttribute('aria-hidden', 'true');
    row.append(art, who, go);
    li.appendChild(row);
    row.addEventListener('click', function () {
      history.pushState({ mimic: 'game' }, '', '?q=' + code);
      load(code);
    });
    call('q/' + code, null, { 'x-token': links[code].token || '' }).then(function (d) {
      keepExp(code, d.expiresAt);
      if (!isMine) {
        who.firstChild.textContent = fill(L.titleOf, { name: d.name });
        var me = d.board.filter(function (r) { return r.me; })[0];
        state.textContent = me ? fill(L.playedScore, { p: me.points, n: d.board.length, r: me.rank }) : '';
      } else state.textContent = d.board.length ? fill(L.pastScores, { n: d.board.length, p: d.board[0].points }) : L.pastNone;
      if (isMine && links[code] && d.board.length > (links[code].seen || 0)) {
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
      if (isMine) past(); else played();
    });
    return li;
  }
  $('past-all').addEventListener('click', function () { past(true); });

  // ---------- 玩別人的題：從大家的題庫隨機抽 ----------

  var drawn = []; // 這次打開網頁抽過的，先不重複
  function draw() {
    api.leaveGame();
    showTab('random');
    q = null;
    note(L.loading);
    var played = Object.keys(links).filter(function (c) { return links[c].token || links[c].key; });
    var none = false;
    var last = drawn[drawn.length - 1];
    var ask = function (skip) { return call('random?lang=' + LANG + '&not=' + skip.join(',')); };
    ask(drawn.concat(played)).catch(function (e) {
      // 沒玩、只是跳過的題目可以再出現，但不要馬上又是同一題
      var skipped = drawn.some(function (c) { return played.indexOf(c) < 0 && c !== last; });
      if (e.message !== 'none' || !skipped) throw e;
      drawn = [last];
      return ask(played.concat(last));
    }).catch(function (e) {
      if (e.message !== 'none') throw e;
      none = true;
    }).then(function (d) {
      if (api.screen() !== 'link') return; // 等到一半按返回
      if (none) { note(L.randNoneTitle, L.randNoneText, L.makeOne, toAsk); return; }
      drawn.push(d.code);
      track('mimic_random_drawn');
      history.replaceState(history.state, '', '?q=' + d.code);
      load(d.code, true);
    }).catch(function () {
      if (api.screen() === 'link') note(L.failTitle, L.failText, L.retry, draw);
    });
  }
  if (HAS_RANDOM) {
    $('rand-art').innerHTML = api.recArt();
    $('rand-go').addEventListener('click', function () { api.audio(); api.pushGameState(); draw(); });
    $('rand-skip').addEventListener('click', draw);
  }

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
    var open = HAS_RANDOM && $('ask-public').checked;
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
      // 上傳到一半按返回：題目還在，只是不跳畫面
      var go = function (error) {
        if (api.screen() !== 'ask') return;
        q = next;
        history.replaceState(history.state, '', '?q=' + d.code);
        showMine(true);
        if (error) $('open-msg').textContent = why(error);
      };
      if (!open) return go();
      // 題目已經做好了，公開失敗也要帶他過去，在題目頁再勾一次就好
      return call('q/' + d.code + '/open', { key: d.key, on: '1' }).then(function (o) {
        next.open = o.open;
        next.expiresAt = o.expiresAt;
        keepExp(d.code, o.expiresAt);
        track('mimic_link_public', { on: 'yes', at: 'create' });
        go();
      }, go);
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
            return sound().then(function (ref) { if (root.offsetParent) openReplay(r, ref, buf); });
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
    $('mail-title').textContent = role === 'maker' ? L.mailMaker : L.mailFriend;
    var body = api.make('div', 'mail-body');
    var input = api.make('input', 'input');
    input.id = 'mail-email';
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
    root.appendChild(body);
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
        $(role === 'friend' ? 'more-mail' : 'mine-mail').hidden = true;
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
  function untilText() { return fill(L.madeText, { date: new Date(q.expiresAt).toLocaleDateString(LANG, { month: 'short', day: 'numeric' }) }); }
  function showMine(fresh) {
    api.leaveGame();
    showTab('friends');
    $('link-note').hidden = true;
    $('link-mine').hidden = false;
    $('link-mine-title').textContent = fresh ? L.madeTitle : L.mineTitle;
    $('link-mine-text').textContent = untilText();
    showPic();
    $('link-pic-msg').textContent = '';
    $('link-url').value = questionUrl(q.code);
    $('link-url').hidden = true;
    $('link-msg').textContent = '';
    showOpen();
    board($('mine-board'));
    copied(false);
    mailCard($('take-mail'), 'maker', function () { return { key: mine().key }; });
    $('mine-mail').hidden = $('take-mail').hidden;
    api.showScreen('link');
  }
  // 放進大家的題庫：勾了先問一次有沒有權利公開
  function showOpen() {
    if (!HAS_RANDOM) return;
    $('open-check').checked = q.open === 'ok';
    $('open-check').disabled = q.open === 'pulled';
    // 沒勾的時候前面加上「放進題庫：」，不然看起來像現在就是公開的
    $('open-msg').textContent = q.open === 'ok' ? '' : q.open === 'pulled' ? L.openPulled : L.openLabel + (/^(zh|ja)/.test(LANG) ? '：' : ': ') + L.openHint + (q.board.some(function (r) { return r.audio; }) ? L.openClears : ''); // 之前朋友的錄音只同意給拿到連結的人聽
    $('link-mine-text').textContent = q.open === 'ok' ? L.openKeep : untilText();
  }
  function setOpen(on) {
    var now = q;
    return call('q/' + now.code + '/open', { key: mine().key, on: on ? '1' : '0' }).then(function (d) {
      now.open = d.open;
      now.expiresAt = d.expiresAt;
      keepExp(now.code, d.expiresAt);
      track('mimic_link_public', { on: on ? 'yes' : 'no' });
      if (q === now) showOpen();
    });
  }
  if (HAS_RANDOM) {
    // 勾了直接生效，不跳 popup（老闆 12/31）
    $('open-check').addEventListener('change', function () {
      var btn = this;
      var now = q;
      btn.disabled = true;
      setOpen(btn.checked).catch(function (e) { if (q === now) { showOpen(); $('open-msg').textContent = why(e); } }).then(function () { btn.disabled = Boolean(q && q.open === 'pulled'); });
    });
  }
  function refresh() {
    if (!q || api.screen() !== 'link' || $('link-mine').hidden) return;
    var code = q.code;
    call('q/' + code, null, { 'x-token': mine().token || '', 'x-key': mine().key || '' }).then(function (d) {
      if (!q || q.code !== code || api.screen() !== 'link') return;
      q.board = d.board;
      if (q.open !== d.open) { q.open = d.open; q.expiresAt = d.expiresAt; keepExp(code, d.expiresAt); showOpen(); }
      board($('mine-board'));
    }).catch(function () { /* 下次再更新 */ });
  }
  // 出題的人開著等：自己更新，不用一直按（切走就停）
  setInterval(function () { if (!document.hidden) refresh(); }, 20000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });

  $('link-url').addEventListener('focus', function () { this.select(); });
  $('link-copy').addEventListener('click', function () {
    $('link-msg').textContent = '';
    copy($('link-url').value).then(function () { copied(true); track('mimic_link_shared', { method: 'copy', from: 'maker' }); }, function () { $('link-url').hidden = false; $('link-msg').textContent = L.copyFailed; });
  });
  $('link-send').addEventListener('click', function () { send(L.sendText, $('link-msg'), 'maker'); });
  $('link-send').hidden = !navigator.share; // 電腦瀏覽器沒有分享選單的話，只留 IG 和複製
  // 複製好了：浮在按鈕旁邊，2 秒後消掉，不佔位置、不推動按鈕（老闆 12/31）
  var okTimer = 0;
  function copied(on) {
    clearTimeout(okTimer);
    $('send-ok').textContent = on ? L.copied : '';
    if (on) okTimer = setTimeout(function () { copied(false); }, 2000);
  }
  function sendMenu(open) {
    $('send-menu').hidden = !open;
    $('send-open').setAttribute('aria-expanded', String(open));
  }
  $('send-open').addEventListener('click', function () { sendMenu($('send-menu').hidden); });
  $('send-menu').addEventListener('click', function () { sendMenu(false); });
  document.addEventListener('click', function (e) { if (!$('send-box').contains(e.target)) sendMenu(false); });
  $('send-box').addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || $('send-menu').hidden) return;
    sendMenu(false);
    $('send-open').focus();
  });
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

  function load(code, random) {
    q = null;
    note(L.loading);
    var token = (links[code] || {}).token || '';
    call('q/' + code, null, { 'x-token': token, 'x-key': (links[code] || {}).key || '' }).then(function (d) {
      q = { code: d.code, name: d.name, expiresAt: d.expiresAt, board: d.board, buf: null, pic: d.pic ? picUrl(d.code, d.picV) : '', open: d.open, isPublic: d.isPublic, random: Boolean(random) };
      if (mine().key) {
        keepExp(code, d.expiresAt); // 從信裡打開時先記的是估計值
        track('mimic_link_opened', { role: 'maker', players: d.board.length });
        showMine(false);
        return null;
      }
      return wavBuffer(BASE + '/api/q/' + code + '/audio').then(function (buf) {
        q.buf = buf;
        track('mimic_link_opened', { role: random ? 'random' : 'friend', players: d.board.length });
        startTry();
      });
    }).catch(function (e) {
      if (api.screen() !== 'link') return;
      if (e.message === 'gone') note(L.goneTitle, L.goneText, L.makeOne, toAsk);
      else note(L.failTitle, L.failText, L.retry, function () { load(code, random); });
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
    // 公開的題目：錄音會給不認識的人聽，預設不勾
    $('take-share').checked = !q.isPublic;
    $('take-share-hint').textContent = q.isPublic && HAS_RANDOM ? L.sharePublicHint : L.shareTakeHint;
    $('more-ask').textContent = q.random ? L.randNext : L.makeOne;
    if (HAS_RANDOM) {
      $('rand-skip').hidden = !q.random;
      $('rand-note').hidden = !q.random;
    }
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
    $('more-mail').hidden = true;
    // 排隊送：連按兩次「再學一次」時，第二次要帶到第一次拿到的 token，才不會變成兩個人
    saving = saving.then(function () {
      return call('q/' + now.code + '/take', { name: name, points: take.points, share: share ? '1' : '0', token: (links[now.code] || {}).token, wav: share ? takeWav(take) : null });
    }).then(function (d) {
      now.board = d.board;
      links[now.code] = Object.assign({ exp: now.expiresAt }, links[now.code], { token: d.token, name: name, by: now.name, at: Date.now() });
      write('mimic_links', links);
      track('mimic_link_scored', { points: take.points, players: d.board.length, share: share ? 'yes' : 'no' });
      if (q !== now) return;
      board(root);
      mailCard($('take-mail'), 'friend', function () { return { token: mine().token, points: take.points, wav: takeWav(take) }; });
      $('more-mail').hidden = $('take-mail').hidden || Boolean(mine().key); // 出題的人自己的信在題目頁寄
    }).catch(function (e) {
      if (q !== now) return;
      if (e.message === 'full') board(root, { text: L.boardFull });
      else if (e.message === 'gone') board(root, { text: L.goneTitle });
      else board(root, { text: L.boardFailed + why(e), retry: function () { save(take, name, share); } });
    });
  }
  function takeWav(take) { return api.wavOf([[take.buf, { from: take.r.mine.from, sec: Math.min(take.r.mine.sec, MAX_SEC + 0.3) }]]); }

  $('more-ask').addEventListener('click', function () { if (q.random) draw(); else toAsk(); });
  $('more-again').textContent = api.T.tryAgain;
  $('more-again').addEventListener('click', function () { $('next').click(); });
  $('story-link').addEventListener('click', function () { send(fill(L.sendMoreText, { p: last ? last.points : 0 }), $('story-msg'), 'friend'); });
  function openMail() {
    api.hush();
    $('mail-modal').showModal();
    $('mail-email').focus();
  }
  $('more-mail').addEventListener('click', openMail);
  $('mine-mail').addEventListener('click', openMail);
  $('mail-close').addEventListener('click', function () { $('mail-modal').close(); });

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
        if (params.get('tab') === 'random' && HAS_RANDOM) showTab('random');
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
    past: function () { past(); played(); },
    // 按返回：有視窗開著就只關視窗
    closeModal: function () {
      var open = ['replay-modal', 'mail-modal', 'story-modal', 'report-modal', 'remove-modal'].map($).filter(function (d) { return d && d.open; })[0];
      if (!open) return false;
      if (!closeReplay()) open.close();
      return true;
    },
    url: function () { return q ? '?q=' + q.code : cleanUrl(); },
    recorded: recorded,
    named: named,
    recording: hideGo,
    // 回到開場、或開始一般的玩法：這一題的區塊收起來
    clear: function () {
      closeReplay();
      if ($('mail-modal').open) $('mail-modal').close();
      q = null;
      rec.reset();
      dropFile();
      ['link-seen', 'link-report', 'take-board', 'link-more', 'link-name', 'take-go', 'rand-skip', 'rand-note'].forEach(function (id) { if ($(id)) $(id).hidden = true; });
      $('take-board').classList.remove('in-listen');
    },
    busy: function () { return api.screen() === 'ask' && (Boolean(made) || rec.isRecording()); },
    isRecording: function () { return rec.isRecording(); },
  };
};
