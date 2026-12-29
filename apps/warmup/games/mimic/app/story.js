/*
 * 限動圖（2026-12-29）：1080×1920 的直式圖片，給 IG 限時動態、Threads 用。link.js 呼叫。
 *   MimicStory({ theme, badge, big, unit, lead, sub, pic, art }) → Promise<Blob>（jpg）
 *   big 有值（分數）就畫超大數字，沒有就把 lead 排成大標題（\n 分行）。pic 是同網域的圖片網址，載不到改畫 art（插圖的 svg 內容）。
 * 樣子是貼紙：一圈圈聲波當底、斜放的圖片、斜的跑馬燈帶子。重點都在 y 250～1650，IG 的頭像列和回覆列才不會蓋住。
 */
window.MimicStory = function (o) {
  'use strict';

  var W = 1080;
  var H = 1920;
  var INK = '#22222c';
  // canvas 不認語言，日文、韓文要自己排在前面，不然漢字會用繁中的字形
  var FONT = ({ ja: '"Hiragino Sans", "Noto Sans JP", "Yu Gothic", "Meiryo", ', ko: '"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", ' }[window.MIMIC.lang] || '') + getComputedStyle(document.body).fontFamily;
  var c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  var g = c.getContext('2d');

  function image(src) {
    return new Promise(function (done, fail) {
      var img = new Image();
      img.onload = function () { done(img); };
      img.onerror = fail;
      img.src = src;
    });
  }
  // 插圖的描邊是固定像素（non-scaling-stroke），放大要自己給粗一點
  function svg(inner, box, w, h) {
    return image('data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + box + '" width="' + w + '" height="' + h + '">' + inner.replace(/var\(--ill-sw, ?4px\)/g, '11px') + '</svg>'));
  }
  function box(x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  var THEMES = [
    { bg: '#4a5cf0', ring: '#6072ff', band: '#FFC628', bandInk: INK, pop: '#FFC628' },
    { bg: '#FF7A66', ring: '#ff907f', band: '#22222c', bandInk: '#FFC628', pop: '#fff3c4' },
    { bg: '#FFC628', ring: '#ffd657', band: '#4a5cf0', bandInk: '#ffffff', pop: '#ffffff' },
    { bg: '#f7a8ee', ring: '#fbbff5', band: '#22222c', bandInk: '#ffffff', pop: '#FFC628' },
  ];
  var t = THEMES[(o.theme || 0) % THEMES.length];

  function tilt(x, y, deg, draw) {
    g.save();
    g.translate(x, y);
    g.rotate(deg * Math.PI / 180);
    draw();
    g.restore();
  }
  function fit(s, size, weight, max, family) {
    do {
      g.font = weight + ' ' + size + 'px ' + (family || '') + FONT;
      size -= 4;
    } while (g.measureText(s).width > max && size > 28);
    return size + 4;
  }
  // 大字：粗黑邊＋往下的厚度，像貼紙。畫在 (0, 0) 正中間
  function sticker(s, size, fill, max, family) {
    size = fit(s, size, family ? 700 : 900, max, family);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.strokeStyle = INK;
    g.lineWidth = Math.max(18, size * 0.13);
    for (var d = Math.round(size * 0.07); d >= 0; d -= 3) g.strokeText(s, 0, d);
    g.fillStyle = fill;
    g.fillText(s, 0, 0);
  }
  function photo(img, maxW, maxH, back) {
    var k = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
    var w = img.naturalWidth * k;
    var h = img.naturalHeight * k;
    g.fillStyle = INK;
    box(-w / 2 - 26, -h / 2 - 8, w + 64, h + 58, 52); // 右下的硬影子
    g.fill();
    g.fillStyle = '#ffffff';
    box(-w / 2 - 26, -h / 2 - 26, w + 52, h + 52, 52);
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = INK;
    g.stroke();
    g.save();
    box(-w / 2, -h / 2, w, h, 30);
    g.clip();
    g.fillStyle = back;
    g.fillRect(-w / 2, -h / 2, w, h);
    g.drawImage(img, -w / 2, -h / 2, w, h);
    g.restore();
  }
  function pill(s, size, max) {
    size = fit(s, size, 900, max);
    var w = g.measureText(s).width + size * 1.5;
    var h = size * 1.9;
    g.fillStyle = INK;
    box(-w / 2, -h / 2, w, h, h / 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(s, 0, size * 0.05);
  }

  return Promise.all([
    o.pic ? image(o.pic).catch(function () { return null; }) : null,
    svg(o.art, '0 0 160 124', 960, 744),
    svg((document.getElementById('w') || {}).innerHTML || '', '0 0 59 48', 118, 96).catch(function () { return null; }),
    document.fonts ? document.fonts.load('700 100px Fredoka', '0123456789Woohop').catch(function () { return null; }) : null,
  ]).then(function (got) {
    var img = got[0] || got[1];
    var score = o.big !== undefined;
    var cy = score ? 640 : 1010;

    // 底：從圖片往外擴的聲波
    g.fillStyle = t.bg;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = t.ring;
    g.lineWidth = 78;
    for (var r = 260; r < 1900; r += 170) {
      g.beginPath();
      g.arc(W / 2, cy, r, 0, 7);
      g.stroke();
    }

    if (score) {
      tilt(W / 2, 640, 4, function () { photo(img, 760, 540, '#eef1fc'); });
      tilt(W / 2, 296, -3, function () { pill(o.lead, 52, 820); });
      tilt(W / 2 - 40, 1075, -5, function () { sticker(String(o.big), 470, t.pop, 860, 'Fredoka, '); });
      g.font = '700 470px Fredoka, ' + FONT;
      var half = g.measureText(String(o.big)).width / 2;
      tilt(Math.min(960, W / 2 + half + 60), 1190, 8, function () { sticker(o.unit, 130, '#ffffff', 220); });
      tilt(W / 2, 1385, -3, function () { sticker(o.sub, 112, '#ffffff', 940); });
    } else {
      var lines = o.lead.split('\n');
      tilt(W / 2, 1010, 4, function () { photo(img, 800, 560, '#eef1fc'); });
      lines.forEach(function (s, i) {
        tilt(W / 2 + (i ? 25 : -60), 370 + i * 240, -5, function () { sticker(s, 250, i ? t.pop : '#ffffff', 860); });
      });
      tilt(W / 2, 1385, -3, function () { pill(o.sub, 58, 860); });
    }

    // 斜的跑馬燈帶子
    tilt(W / 2, 1530, -4, function () {
      g.fillStyle = INK;
      g.fillRect(-700, -58, 1400, 116);
      g.fillStyle = t.band;
      g.fillRect(-700, -50, 1400, 100);
      g.font = '900 50px ' + FONT;
      g.fillStyle = t.bandInk;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      var one = o.badge + '  ✦  ';
      var w = g.measureText(one).width;
      for (var x = -700 - w / 3; x < 700; x += w) g.fillText(one, x, 3);
    });

    g.font = '700 60px Fredoka, ' + FONT;
    var name = g.measureText('Woohop').width;
    var start = (W - name - 82) / 2;
    if (got[2]) g.drawImage(got[2], start, 1632, 66, 54);
    g.fillStyle = INK;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText('Woohop', start + 82, 1662);

    return new Promise(function (done, fail) { c.toBlob(function (b) { if (b) done(b); else fail(new Error('story')); }, 'image/jpeg', 0.92); });
  });
};
