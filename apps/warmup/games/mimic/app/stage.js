/*
 * 公布分數的線，原音是寬寬的跑道，模仿是上面的細線：
 *   draw(canvas, 評分結果, 原音畫到哪 0～1, 模仿畫到哪 0～1)  一個人玩：有碰到跑道是綠色、偏出去是紅色
 *   drawAll(canvas, 每個人的線, 原音畫到哪 0～1)              多人：一人一條、一人一色，全部疊在一起（老闆 12/28 要的）
 *     每條 { r 評分結果, color, n 幾號, to 畫到哪 0～1, on 要不要粗線＋號碼球 }，on 的畫在最上面
 * 左右是真實時間（老闆 12/31）：錄得短，線就提早結束；錄得長，就超出跑道。以前兩條都拉成一樣寬，長度 23 分還整條疊滿。
 * 線只看音高的走向；節奏、音色、長度算在分數裡、不畫。題目沒有高低音（r.noisy，像哈氣貓）時，改畫大小聲的起伏。
 */
(function () {
  'use strict';
  // 把音高整理成好看的線：補上抓不到的點、抹平細小的抖動；太短的停頓接起來、太短的碎片不畫
  function smooth(f) {
    var n = f.env.length, on = window.MimicScore.sounding(f.env), y = [], i, k;
    var first = f.semi.filter(function (v) { return v !== null; })[0] || 0, last0 = first;
    for (i = 0; i < n; i += 1) { if (f.semi[i] !== null) last0 = Math.max(-9, Math.min(9, f.semi[i])); y.push(last0); }
    // 先取中位數去掉突然跳掉的點，再平均
    y = y.map(function (_, at) { var w = y.slice(Math.max(0, at - 3), at + 4).sort(function (p, q) { return p - q; }); return w[w.length >> 1]; });
    var blur = function (size) {
      return y.map(function (_, at) {
        var sum = 0, wt = 0;
        for (k = -size * 2; k <= size * 2; k += 1) if (at + k >= 0 && at + k < n && on[at + k]) { var g = Math.exp(-k * k / (2 * size * size)); sum += y[at + k] * g; wt += g; }
        return on[at] && wt ? sum / wt : null;
      });
    };
    // 起伏很小的抖音（山羊）整個抹平；起伏大的（救護車、彈簧）留著形狀
    var light = blur(3), heavy = blur(7), gapSum = 0, cnt = 0;
    light.forEach(function (v, at) { if (v !== null) { gapSum += (v - heavy[at]) * (v - heavy[at]); cnt += 1; } });
    return Math.sqrt(gapSum / (cnt || 1)) < 0.6 ? heavy : light;
  }
  // 大小聲的線：大聲在上、小聲在下
  function loudness(f) {
    var on = window.MimicScore.sounding(f.env), n = f.env.length;
    return f.env.map(function (_, at) {
      var sum = 0, wt = 0;
      for (var k = -6; k <= 6; k += 1) if (at + k >= 0 && at + k < n && on[at + k]) { var g = Math.exp(-k * k / 18); sum += f.env[at + k] * g; wt += g; }
      return on[at] && wt ? (sum / wt - 0.55) * 11 : null;
    });
  }
  var TRACK = 30, LINE = 10;
  function shape(r) {
    if (r.shape) return r.shape;
    var line = r.noisy ? loudness : smooth, A = line(r.ref), B = line(r.mine), top = 5;
    A.concat(B).forEach(function (v) { if (v !== null) top = Math.max(top, Math.abs(v)); });
    r.shape = { A: A, B: B, top: top, hit: null, size: '' };
    return r.shape;
  }
  function draw(c, r, a, b) { paintStage(c, r, a, b, null); }
  function drawAll(c, lines, a) { paintStage(c, lines[0].r, a, 0, lines); }
  function paintStage(c, r, a, b, lines) {
    var w = c.clientWidth, h = c.clientHeight, dpr = window.devicePixelRatio || 1, g = c.getContext('2d');
    c.width = w * dpr; c.height = h * dpr; g.scale(dpr, dpr); g.lineCap = g.lineJoin = 'round';
    var q = shape(r), n = q.A.length, pad = TRACK / 2 + 10;
    // 多人共用同一個比例，跑道才不會換人就變形
    var top = lines ? Math.max.apply(null, lines.map(function (l) { return shape(l.r).top; })) : q.top, sc = (h / 2 - pad) / top;
    // 最長的那條佔滿，其他照秒數等比例
    var span = Math.max.apply(null, [r.ref.sec].concat(lines ? lines.map(function (l) { return l.r.mine.sec; }) : r.mine.sec));
    var across = function (sec) { return function (i) { return pad + (w - 2 * pad) * (sec / span) * i / (n - 1); }; };
    var XA = across(r.ref.sec), XB = across(r.mine.sec), Y = function (v) { return h / 2 - v * sc; };
    if (!q.hit || q.size !== w + 'x' + h) {
      q.size = w + 'x' + h;
      // 綠或紅照眼睛看到的：線有沒有碰到跑道；太短的變色併掉，才不會花花的
      q.hit = q.B.map(function (v, i) {
        return v !== null && q.A.some(function (u, j) { return u !== null && Math.hypot(XB(i) - XA(j), (v - u) * sc) <= (TRACK + LINE) / 2; });
      });
      for (var s0 = 0, j = 1; j <= n; j += 1) if (j === n || q.hit[j] !== q.hit[s0]) { if (j - s0 < 6 && s0) for (var z = s0; z < j; z += 1) q.hit[z] = q.hit[s0 - 1]; s0 = j; }
    }
    // 依條件切成一段一段，每段一筆畫完，邊緣才乾淨
    var trace = function (v, X, till, group, paint) {
      var end = (n - 1) * till, i = 0, head = null;
      while (i <= end) {
        if (v[i] === null) { i += 1; continue; }
        var k = group(i); g.beginPath(); g.moveTo(X(i), Y(v[i])); g.lineTo(X(i) + 0.01, Y(v[i]));
        head = [X(i), Y(v[i])];
        while (i + 1 <= end && v[i + 1] !== null) { i += 1; g.lineTo(X(i), Y(v[i])); head = [X(i), Y(v[i])]; if (group(i) !== k) break; }
        if (i + 1 > end && i + 1 < n && v[i + 1] !== null) { var fr = end - i; head = [X(i + fr), Y(v[i] + (v[i + 1] - v[i]) * fr)]; g.lineTo(head[0], head[1]); }
        paint(k);
        if (i + 1 > end || v[i + 1] === null) i += 1;
      }
      return head;
    };
    var pen = function (color, width) { return function (k) { g.strokeStyle = typeof color === 'function' ? color(k) : color; g.lineWidth = width; g.stroke(); }; };
    var one = function () { return 0; }, css = getComputedStyle(document.documentElement), ink = css.getPropertyValue('--outline').trim() || '#2a2a35';
    if (a > 0) { trace(q.A, XA, a, one, pen(ink, TRACK + 4)); trace(q.A, XA, a, one, pen('#d0daf9', TRACK)); }
    if (b > 0) {
      trace(q.B, XB, b, one, pen(ink, LINE + 4));
      var head = trace(q.B, XB, b, function (i) { return q.hit[i]; }, pen(function (k) { return k ? '#4FB59A' : '#EE7B6A'; }, LINE));
      if (head && b < 1) { g.beginPath(); g.arc(head[0], head[1], 11, 0, 7); g.fillStyle = '#FFC628'; g.fill(); g.strokeStyle = ink; g.lineWidth = 2.5; g.stroke(); }
    }
    if (!lines) return;
    lines.slice().sort(function (p, s) { return (p.on ? 1 : 0) - (s.on ? 1 : 0); }).forEach(function (l) {
      if (!(l.to > 0)) return;
      var B = shape(l.r).B, X = across(l.r.mine.sec), size = l.on ? LINE : 5;
      // 5 個人以上線會擠成一團：有人被點到時，其他人的線不描邊、變淡
      var faint = !l.on && lines.length > 4 && lines.some(function (o) { return o.on && o.to > 0; });
      if (!faint) trace(B, X, l.to, one, pen(ink, size + (l.on ? 4 : 3)));
      g.globalAlpha = faint ? 0.55 : 1;
      var end = trace(B, X, l.to, one, pen(l.color, faint ? 4 : size));
      g.globalAlpha = 1;
      if (!end || !l.on) return;
      g.beginPath(); g.arc(end[0], end[1], 13, 0, 7); g.fillStyle = l.color; g.fill(); g.strokeStyle = ink; g.lineWidth = 2.5; g.stroke();
      g.fillStyle = '#22222c'; g.font = '800 15px Fredoka, Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(l.n), end[0], end[1] + 1);
    });
  }

  window.MimicStage = { draw: draw, drawAll: drawAll };
})();
