/*
 * 派對房間的大螢幕共用元件（交換禮物拍賣會、賓果大亂鬥共用，老闆 12/09：能共用的元件盡量共用）。
 * 樣式在 party-screen.css；各遊戲的 build 從 apps/homepage/assets 複製一份過去。
 *
 *   WoohopParty.roomCard(codeEl, qrEl, code, link)  大廳左卡：房號一格一格、QR code（房號沒變就不重畫）
 *   WoohopParty.settingsTag(btn, text, showGear)    大廳左卡的設定標籤：只在「・」後面換行
 *   WoohopParty.fitLobbyCard(onResize)              左卡放不下時用 --k 把 QR、房號一起縮
 *   WoohopParty.fitAvatar(grid, n, extra)           大廳頭像越大越好，但全部要放得下（不捲動）
 *   WoohopParty.closeOnBackdrop(dialog, close)      點彈窗外面（灰色背景）就關，close 是各遊戲自己的收尾（存設定、取消）
 */
(function () {
  var GEAR_SVG = '<svg class="sl-gear" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/></svg>';

  function span(className, text) {
    var s = document.createElement('span');
    if (className) s.className = className;
    s.textContent = text;
    return s;
  }

  function roomCard(codeEl, qrEl, code, link) {
    if (codeEl.getAttribute('aria-label') === code) return;
    codeEl.replaceChildren();
    Array.from(code).forEach(function (ch) { codeEl.append(span('', ch)); });
    codeEl.setAttribute('aria-label', code);
    var qr = window.qrcode(0, 'M');
    qr.addData(link);
    qr.make();
    qrEl.innerHTML = window.Woohop && window.Woohop.qrSvg ? window.Woohop.qrSvg(qr) : qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }

  // 每一段不拆開，要換行只在「・」之後換（老闆 12/09：不要斷在「加入特殊|球」）
  function settingsTag(btn, text, showGear) {
    btn.innerHTML = showGear ? GEAR_SVG : '';
    var wrap = span('sl-tagtext', '');
    text.split('・').forEach(function (part, i, all) {
      wrap.append(span('sl-tagpart', part + (i < all.length - 1 ? '・' : '')));
    });
    btn.append(wrap);
  }

  var fitBound = false;
  var resizeHooks = [];
  function fitLobbyCard(onResize) {
    var card = document.querySelector('.sl-info');
    if (!card) return;
    var fit = function () {
      if (!card.clientHeight) return;
      var k = 1;
      card.style.setProperty('--k', '1');
      // 不能只看 scrollHeight：內容擠進下方 padding 時 scrollHeight 不會變大（12/01 法文提示貼到卡片底邊），改量最後一個看得到的元素有沒有超過內容區
      var over = function () {
        var box = card.getBoundingClientRect(), pb = parseFloat(getComputedStyle(card).paddingBottom) || 0;
        var kids = Array.prototype.filter.call(card.children, function (c) { return c.offsetParent; });
        var last = kids[kids.length - 1];
        return card.scrollHeight > card.clientHeight + 1 || (last && last.getBoundingClientRect().bottom > box.bottom - pb + 1);
      };
      while (k > 0.45 && over()) { k -= 0.05; card.style.setProperty('--k', k.toFixed(2)); }
    };
    requestAnimationFrame(fit);
    if (onResize && resizeHooks.indexOf(onResize) < 0) resizeHooks.push(onResize);
    if (!fitBound) {
      fitBound = true;
      window.addEventListener('resize', function () {
        requestAnimationFrame(fit);
        resizeHooks.forEach(function (f) { f(); });
      });
    }
  }

  function fitAvatar(grid, n, extra) {
    var W = grid.clientWidth || 800;
    var H = grid.clientHeight || 500;
    for (var size = 180; size > 40; size -= 2) {
      var cols = Math.max(1, Math.floor((W + 10) / (size + 30)));
      var rows = Math.ceil(Math.max(n, 1) / cols);
      if (rows * (size + extra) + (rows - 1) * 12 <= H) return size;
    }
    return 40;
  }

  // 彈窗沒有內距（padding: 0），點到的是彈窗本身就代表點在外面的背景（老闆 12/09）
  function closeOnBackdrop(dialog, close) {
    dialog.addEventListener('click', function (e) { if (e.target === dialog) (close || function () { dialog.close(); })(); });
  }

  window.WoohopParty = { GEAR_SVG: GEAR_SVG, roomCard: roomCard, settingsTag: settingsTag, fitLobbyCard: fitLobbyCard, fitAvatar: fitAvatar, closeOnBackdrop: closeOnBackdrop };
})();
