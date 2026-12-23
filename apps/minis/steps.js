/*
 * 小遊戲說明的步驟動畫（老闆 12/23）：一次演一步，貼紙逐格風——白邊貼紙、動作一格一格跳。
 * WoohopSteps.draw(小遊戲, 第幾步) 回傳 SVG 字串；動作的 class（st-*）在 minis.css。要放在 stickers.js 後面、minis.js 前面。
 */
(function () {
  var word = function (key) { return (window.T && window.T[key]) || ''; }; // 圖上的字跟著頁面語言
  var K = '#22222c', R = '#e2483d', Y = '#ffc628', B = '#2f6fe0', G = '#2f9e5b', W = '#fffdf7', X = '#d9d9e2';

  // 一張貼紙：先畫一層白的當裁切邊，再畫本體。外層管位置、內層管動作
  function put(x, y, art, cls, delay, vars) {
    return '<g transform="translate(' + x + ' ' + y + ')"><g class="' + (cls || '') + '" style="animation-delay:' + (delay || 0) + 's;' + (vars || '') + '"><g class="cut">' + art + '</g>' + art + '</g></g>';
  }
  function pic(id, x, y, size, cls, delay, vars) {
    var svg = window.WoohopStickers.sticker(id).replace('<svg ', '<svg x="' + -size / 2 + '" y="' + -size / 2 + '" width="' + size + '" height="' + size + '" ');
    return '<g transform="translate(' + x + ' ' + y + ')"><g class="' + (cls || '') + '" style="animation-delay:' + (delay || 0) + 's;' + (vars || '') + '">' + svg + '</g></g>';
  }
  function txt(s, size, fill, y) {
    return '<text class="st-t" y="' + (y || 0) + '" font-size="' + size + '" fill="' + (fill || K) + '" stroke="none">' + s + '</text>';
  }
  function box(w, h, fill, r) {
    return '<rect x="' + -w / 2 + '" y="' + -h / 2 + '" width="' + w + '" height="' + h + '" rx="' + (r == null ? 10 : r) + '" fill="' + fill + '"/>';
  }
  function dot(r, fill, more) { return '<circle r="' + r + '" fill="' + fill + '" ' + (more || '') + '/>'; }
  function tile(s, w, h, fill, size, color) { return box(w, h, fill || W) + txt(s, size || h * 0.55, color); }
  // 沒有分數的玩法（賓果）：圖上的「+30」換成名次、星星、打勾
  var PLAIN = {
    math: { '+30': '1', '+22': '2', '+15': '3' },
    react: { '+100': '✓', 0: '✕' },
    chicken: { '+10': '★', '+20': '★★', '+30': '★★★', 0: '✕' },
    minority: { '+30': '✓' },
  };
  var plain = null;
  function tag(s, fill, color) { if (plain && plain[s]) s = plain[s]; var w = 26 + s.length * (/[^\x00-\x7f]/.test(s) ? 30 : 17); return box(w, 44, fill || Y, 12) + txt(s, 28, color); }

  var HAND = '<path d="M-7-36c0-9 15-9 15 0v24c4-4 11-2 12 3 4-3 10 0 10 5 4-1 8 2 8 7v13c0 13-9 21-21 21H6c-8 0-13-4-17-10l-13-18c-5-8 4-13 10-8l7 7z" fill="#ffd9b8"/><path d="M8-10v12M20-8v11M30-3v8" fill="none"/>';
  function hand(x, y, cls, delay) { return put(x, y + 38, HAND, cls || 'st-tap', delay); }
  var BACK = box(66, 92, R, 9) + '<path d="M0-24 16 0 0 24-16 0z" fill="#ffd8d0"/>';
  var JOKER = box(66, 92, W, 9) + '<path d="M-22-8c-6-16 0-26 10-22 4-10 20-10 24 0 10-4 16 6 10 22z" fill="' + R + '"/><circle cy="10" r="17" fill="#ffd9b8"/><path d="M-7 6v2M7 6v2M-8 15c4 6 12 6 16 0"/>';
  function card(n) { return box(66, 92, W, 9) + txt(n, 40, n === 'Q' || n === 'A' ? R : K); }
  function dome(color, down) {
    return '<ellipse cy="22" rx="62" ry="26" fill="' + Y + '"/><path d="M-46 ' + (down ? 12 : 0) + 'v12c0 24 92 24 92 0v-12z" fill="#00000055"/><ellipse cy="' + (down ? 10 : -6) + '" rx="46" ry="' + (down ? 20 : 26) + '" fill="' + color + '"/>';
  }
  function face(color, mood) {
    return dot(24, color || '#ffd9b8') + '<path d="M-8-5v3M8-5v3' + (mood === 'o' ? '' : 'M-9 7c5 7 13 7 18 0') + '" fill="none"/>' + (mood === 'o' ? '<circle cy="9" r="4" fill="' + K + '"/>' : '');
  }
  function phone(inner, w, h) { return box(w || 132, h || 208, '#3a3a46', 20) + '<rect x="' + (-(w || 132) / 2 + 9) + '" y="' + (-(h || 208) / 2 + 12) + '" width="' + ((w || 132) - 18) + '" height="' + ((h || 208) - 24) + '" rx="10" fill="#fff6e8"/>' + (inner || ''); }

  // 手機選答案：四格，手指點中的那格變金色、跳出打勾
  function choose(opts, pick, art) {
    var at = [[-28, -42], [28, -42], [-28, 32], [28, 32]];
    var x = 226, y = 130, k = 1.12;
    var out = put(x, y, phone('', 150, 224));
    opts.forEach(function (o, i) {
      var px = x + at[i][0] * k, py = y + at[i][1] * k;
      var face = function (fill) { return box(54, 66, fill, 9) + (art ? '' : txt(o, 26)); };
      out += '<g transform="translate(' + px + ' ' + py + ')">' + face(W) + (i === pick ? '<g class="st-on">' + face(Y) + '</g>' : '') + '</g>';
      if (art) out += art(o, px, py);
    });
    var hx = x + at[pick][0] * k, hy = y + at[pick][1] * k;
    return out + hand(hx + 4, hy + 6) + put(hx + 74, hy - 34, dot(22, G) + '<path d="M-10 0-3 8 11-8" fill="none" stroke="#fff" stroke-width="6"/>', 'st-on');
  }
  function clock(x, y, cls) { return pic('clock', x, y, 150, cls || 'st-wob'); }
  function lamps(color, seq) {
    var out = put(240, 62, box(236, 74, '#3a3a46', 18));
    [-72, 0, 72].forEach(function (dx, i) {
      out += '<g transform="translate(' + (240 + dx) + ' 62)">' + dot(25, '#5a5a68') + '<g class="' + (seq ? 'st-seq3' : 'st-on') + '" style="animation-delay:' + (seq ? i * 0.5 : 0) + 's">' + dot(25, color) + '</g></g>';
    });
    return out;
  }
  function bulb(x, y, color, cls, delay, size) {
    return put(x, y, '<g transform="scale(' + (size || 1) + ')"><path d="M-12 26h24v14h-24z" fill="' + X + '"/><path d="M0-40a30 30 0 0 0-14 56v10h28V16A30 30 0 0 0 0-40z" fill="' + color + '"/></g>', cls, delay);
  }
  function rope(cls) {
    return '<g transform="translate(240 150)"><g class="' + (cls || '') + '"><g class="cut"><path d="M-250 0h500" stroke-width="14"/></g><path d="M-250 0h500" stroke-width="18"/><path d="M-250 0h500" stroke="#c98f4e" stroke-width="10" stroke-dasharray="16 8"/>' + '<g class="cut"><path d="M0-6v-44l34 14L0-22"/></g><path d="M0 8v-60l36 15L0-22" fill="' + Y + '"/></g></g>';
  }

  // 賓果卡：0 空白、1 連成兩條線、2 多蓋一格
  function bingoCard(mode) {
    var s = box(112, 124, W, 8) + '<path d="M-56-40v-14q0-8 8-8h96q8 0 8 8v14z" fill="' + R + '"/>';
    for (var i = 0; i < 25; i += 1) {
      var c = i % 5, r = (i - c) / 5, x = -40 + c * 20, y = -28 + r * 20;
      var on = mode === 1 ? r === 2 || c === r : mode === 2 && [1, 7, 11, 18, 22].indexOf(i) >= 0;
      s += '<rect x="' + (x - 8) + '" y="' + (y - 8) + '" width="16" height="16" rx="3" fill="#fff" stroke-width="2"/>';
      if (on) s += '<g class="st-in" style="animation-delay:' + (mode === 1 ? 0.2 + (r === 2 ? c : 5 + r) * 0.07 : 0) + 's"><circle cx="' + x + '" cy="' + y + '" r="6.5" fill="' + R + '" stroke="none"/></g>';
      if (mode === 2 && i === 12) s += '<g transform="translate(' + x + ' ' + y + ')"><g class="st-on"><circle r="8" fill="' + Y + '" stroke-width="2.5"/></g></g>';
    }
    return s;
  }
  function ticket(s) { return '<path d="M-54-30h108v18a12 12 0 0 0 0 24v18h-108v-18a12 12 0 0 0 0-24z" fill="' + Y + '"/>' + txt(s, 34, R); }
  function play() {
    return put(170, 130, phone('', 150, 224)) + '<g transform="translate(170 120)">' + put(0, 0, dome(R), 'st-press') + '</g>' + hand(178, 108) + ['+35', '+30', '+28'].map(function (s, i) { return put(370, 210 - i * 62, tag(s, i === 2 ? Y : '#fff3c4'), 'st-in', 0.4 + i * 0.5); }).join('');
  }

  // 賓果大亂鬥的特殊球：左邊是那顆球（顏色跟 yearend/app.js 的 BALL_COLOR 一樣），右邊演它做什麼
  // 字照寬度縮：中日韓一個字算 1、拉丁字母算 0.56
  function fit(text, max, width) {
    var units = 0;
    for (var i = 0; i < text.length; i += 1) units += text.charCodeAt(i) > 0x2e7f ? 1 : 0.56;
    return Math.min(max, Math.floor(width / units));
  }
  function special(type, fill, dark, art) {
    var name = word('spShort_' + type), full = word('sp_' + type);
    return '<g class="st-rollin">' + put(92, 104, dot(60, fill) + '<ellipse cx="-24" cy="-30" rx="11" ry="8" fill="#fff" stroke="none"/>' + txt(name, fit(name, 36, 102), dark ? '#fff' : K, 4)) + '</g>'
      + '<g transform="translate(92 204)">' + txt(full, fit(full, 30, 172)) + '</g>' + art;
  }
  // 一排格子：蓋好的有紅章，more 的那幾格稍後才蓋上（黃章）
  function cells(x, y, n, done, more) {
    var out = '';
    for (var i = 0; i < n; i += 1) {
      out += put(x + i * 44, y, box(36, 36, W, 6) + (i < done ? dot(12, R) : '')) + (i >= done && i < done + (more || 0) ? '<g transform="translate(' + (x + i * 44) + ' ' + y + ')"><g class="st-on">' + dot(12, Y) + '</g></g>' : '');
    }
    return out;
  }

  var DRAW = {
    // 順序照 yearend/app.js 的 SPECIAL_TYPES
    specials: [
      function () { return special('lucky', '#ffc628', false, [235, 335, 435].map(function (x, i) { return put(x, 62, face(['#cfe3ff', '#ffd9b8', '#d6f0dc'][i]), 'st-bob', i * 0.2) + put(x, 168, '<g transform="scale(.76)">' + bingoCard(2) + '</g>', 'st-in', i * 0.15); }).join('')); },
      function () {
        return special('shuffle', '#e2483d', true, [['7', 1], ['19', 0, '25'], ['42', 0, '33'], ['3', 0, '11'], ['28', 1], ['60', 0, '51']].map(function (c, i) {
          var x = 245 + (i % 3) * 88, y = 80 + Math.floor(i / 3) * 96;
          return put(x, y, tile(c[0], 74, 80, W, 36)) + '<g transform="translate(' + x + ' ' + y + ')">' + (c[1] ? dot(30, '#e2483d33', 'stroke="' + R + '" stroke-width="6"') : '<g class="st-on">' + tile(c[2], 74, 80, Y, 36) + '</g>') + '</g>';
        }).join(''));
      },
      function () { return special('swap', '#5b8def', true, put(255, 44, face('#ffd9b8'), 'st-wob') + put(410, 44, face('#cfe3ff', 'o'), 'st-wob', 0.3) + put(255, 162, bingoCard(1), 'st-swap', 0, '--dx:155px;--dy:-26px') + put(410, 162, bingoCard(0), 'st-swap', 0, '--dx:-155px;--dy:26px')); },
      function () { return special('boss', '#8b6cf0', true, put(238, 124, '<g transform="scale(1.7)">' + face('#ffd9b8') + '<path d="M-20-16-22-36l12 9L0-40l10 13 12-9-2 20z" fill="' + Y + '"/></g>', 'st-wob') + ['12', '27', '45', '68'].map(function (n, i) { var x = 345 + (i % 2) * 86, y = 80 + Math.floor(i / 2) * 96; return put(x, y, tile(n, 72, 80, W, 36)) + (i === 1 ? '<g transform="translate(' + x + ' ' + y + ')"><g class="st-on">' + tile(n, 72, 80, Y, 36) + '</g></g>' : ''); }).join('') + hand(438, 88)); },
      function () { return special('rescue', '#2fb36b', true, [[5, 0], [4, 0], [1, 1]].map(function (r, i) { var y = 52 + i * 78; return put(222, y, face(['#cfe3ff', '#d6f0dc', '#ffd9b8'][i], i === 2 ? 'o' : ''), i === 2 ? 'st-bump' : '') + cells(276, y, 5, r[0], r[1]); }).join('')); },
      function () { return special('nearbomb', '#22222c', true, cells(262, 186, 5, 4, 0) + '<g transform="translate(394 186)"><g class="st-on">' + put(0, 0, '<path d="M0-42 10-16 36-28 22-4 46 10 18 14 20 40 0 22-20 40-18 14-46 10-22-4-36-28-10-16z" fill="' + Y + '"/><path d="M-11-9 11 13M11-9-11 13" stroke="' + R + '" stroke-width="8"/>') + '</g></g>' + put(394, 82, dot(38, K) + '<path d="M20-32q12-20 28-12" fill="none" stroke-width="7"/><ellipse cx="-14" cy="-14" rx="9" ry="7" fill="#fff" stroke="none"/>', 'st-shake') + put(444, 38, '<path d="M0-16 5-5 16 0 5 5 0 16-5 5-16 0-5-5z" fill="' + Y + '"/>', 'st-spark')); },
    ],
    joker: [
      function () { return ['7', 'Q', '', '4'].map(function (n, i) { return put(90 + i * 100, 135, n ? card(n) : '<g transform="scale(1)">' + JOKER + '</g>', n ? 'st-in' : 'st-bump', n ? i * 0.15 : 0); }).join('') + put(290, 40, '<path d="M0 26-16 0h10v-22H6V0h10z" fill="' + Y + '"/>', 'st-bob'); },
      function () { return put(90, 135, BACK) + put(390, 135, BACK) + put(190, 135, BACK, 'st-swap', 0, '--dx:100px;--dy:-58px') + put(290, 135, BACK, 'st-swap', 0, '--dx:-100px;--dy:58px'); },
      function () { return choose(['', '', '', ''], 1, function (o, x, y) { return '<g transform="translate(' + x + ' ' + y + ') scale(.56)">' + BACK + '</g>'; }).replace('</g></g><g transform', '</g></g><g transform'); },
    ],
    count: [
      function () { return put(240, 130, dot(92, '#fff3cf') + '<path d="M66 66 104 104" stroke-width="16"/>', 'st-wob') + pic('cat', 240, 130, 130, 'st-bump') + put(372, 60, txt('?', 84, R), 'st-bob'); },
      function () {
        var ids = ['cat', 'car', 'cat', 'apple', 'fish', 'cat', 'bear', 'cat'], n = 0;
        return ids.map(function (id, i) {
          var x = 75 + (i % 4) * 110, y = 72 + Math.floor(i / 4) * 122;
          return pic(id, x, y, 92) + (id === 'cat' ? put(x + 34, y - 30, dot(20, R) + txt(String(++n), 25, '#fff'), 'st-seq', (n - 1) * 0.5) : '');
        }).join('');
      },
      function () { return choose(['3', '4', '5', '6'], 1); },
    ],
    spot: [
      function () { return ['cat', 'burger', 'car', 'balloon', 'fish'].map(function (id, i) { return pic(id, [80, 165, 265, 400, 320][i], [80, 185, 75, 80, 190][i], 104, 'st-in', i * 0.2); }).join(''); },
      function () { return ['cat', 'burger', 'car', 'balloon'].map(function (id, i) { return pic(id, [90, 190, 295, 395][i], [90, 175, 85, 165][i], 104); }).join('') + put(240, 130, box(440, 236, R, 18) + '<path d="M-150-110v220M-75-110v220M0-110v220M75-110v220M150-110v220" stroke="#b8362c" stroke-width="7"/>', 'st-cover'); },
      function () { return choose(['bus', 'cat', 'frog', 'cake'], 1, function (id, x, y) { return pic(id, x, y, 54); }); },
    ],
    math: [
      function () { return ['7', '+', '5', '=', '?'].map(function (s, i) { return put(72 + i * 84, 132, tile(s, 72, 96, s === '?' ? Y : W, 56, s === '?' ? R : K), s === '?' ? 'st-bump' : 'st-in', s === '?' ? 0 : i * 0.25); }).join(''); },
      function () { return choose(['11', '12', '13', '14'], 1); },
      function () { return clock(130, 135) + ['+30', '+22', '+15'].map(function (s, i) { return put(330, 62 + i * 68, tag(s, [Y, '#ffe08a', '#fff0c4'][i]), 'st-in', i * 0.6); }).join('') + put(425, 62, txt('⚡', 40), 'st-bob'); },
    ],
    tap: [
      function () { return '<g transform="translate(220 150) scale(1.5)">' + put(0, 0, dome(R), 'st-press is-fast') + '</g>' + hand(228, 118, 'st-tap is-fast') + put(360, 70, txt('+1', 46, R), 'st-fly') + put(100, 90, txt('+1', 46, R), 'st-fly', 0.3); },
      function () { return [[120, 90, '#9db8f2'], [240, 170, Y], [360, 120, '#a5dcb8']].map(function (b, i) { return '<g transform="translate(' + b[0] + ' 236)"><g class="st-grow" style="animation-delay:' + i * 0.1 + 's"><g class="cut"><rect x="-38" y="' + -b[1] + '" width="76" height="' + b[1] + '"/></g><rect x="-38" y="' + -b[1] + '" width="76" height="' + b[1] + '" rx="8" fill="' + b[2] + '"/></g></g>'; }).join('') + put(240, 40, '<path d="M-28 18-32-14l16 12L0-22 16-2l16-12-4 32z" fill="' + Y + '"/>', 'st-in', 1.1); },
    ],
    react: [
      function () { return lamps(R, true) + '<g transform="translate(200 190) scale(1.15)">' + put(0, 0, dome('#a9a9b6')) + '</g>' + hand(330, 160, 'st-shake') + put(415, 150, dot(24, '#fff') + '<path d="M-13-13 13 13M13-13-13 13" stroke="' + R + '" stroke-width="8"/>', 'st-bob'); },
      function () { return lamps(G) + '<g transform="translate(240 182) scale(1.15)">' + put(0, 0, dome(G), 'st-press') + '</g>' + hand(246, 164); },
      function () { return put(135, 110, face('#ffd9b8')+ '', 'st-bump') + put(135, 190, tag('+100', Y), 'st-in', 0.3) + put(345, 110, face('#ffd9b8', 'o'), 'st-shake') + put(345, 190, tag('0', X), 'st-in', 0.9) + put(135, 48, txt('⚡', 48), 'st-bob') + put(345, 48, dot(20, R), 'st-wob'); },
    ],
    seconds: [
      function () { return clock(140, 132) + put(320, 132, tile(word('secondsResult').replace('{s}', plain ? 10 : 7), 170, 104, Y, 58, K), 'st-bump'); },
      function () { return put(240, 132, tile('', 200, 130, W)) + ['1', '2', '3', '?'].map(function (s, i) { return '<g transform="translate(240 134)"><g class="st-one" style="animation-delay:' + i * 0.6 + 's">' + txt(s, 88, s === '?' ? R : K) + '</g></g>'; }).join('') + put(400, 100, face('#ffd9b8', 'o'), 'st-wob') + put(80, 100, face('#cfe3ff', 'o'), 'st-wob', 0.2); },
      function () { return '<g transform="translate(150 160) scale(1.25)">' + put(0, 0, dome(R), 'st-press') + '</g>' + hand(156, 142) + put(345, 130, tile(plain ? '10.02' : '7.02', 176, 100, Y, 58), 'st-on'); },
    ],
    chicken: [
      function () { return '<g transform="translate(240 160) scale(1.5)">' + put(0, 0, dome(R, true), 'st-shake') + '</g>' + hand(248, 150, 'st-shake'); },
      function () { return put(170, 145, '<path d="M0-62c-2-22 12-34 32-28" stroke="#c98f4e" fill="none"/>' + '<g transform="translate(-44 -58)"><rect width="30" height="116" rx="7" fill="' + R + '"/><rect x="58" width="30" height="116" rx="7" fill="' + R + '"/><rect x="28" y="-5" width="32" height="122" rx="7" fill="#f05a4e"/><rect x="-6" y="32" width="100" height="38" rx="5" fill="#fff6e8"/></g>' + txt('TNT', 28, K, -7), 'st-shake') + put(204, 54, '<path d="M0-24 5-9 18-17 10-4 25 0 10 5 17 18 4 10 0 25-5 10-18 17-10 4-25 0-9-5-17-18-4-9z" fill="' + Y + '" stroke="#f07a1c"/>', 'st-spark') + ['+10', '+20', '+30'].map(function (s, i) { return put(350, 210 - i * 68, tag(s, ['#fff0c4', '#ffe08a', Y][i]), 'st-in', i * 0.8); }).join(''); },
      function () { return put(150, 130, '<path d="M0-100 18-48 66-80 50-28 104-22 60 10 92 58 38 42 26 98-4 52-46 90-42 38-98 42-58 4-100-34-44-34-50-88-14-50z" fill="' + R + '"/><path d="M0-58 12-26 42-42 28-14 60-4 32 10 44 38 14 24 4 54-12 26-38 40-26 12-58 6-30-10-40-40-12-26z" fill="' + Y + '"/>', 'st-boom') + put(355, 90, face('#c9c9d2', 'o'), 'st-shake') + put(355, 175, tag('0', X), 'st-in', 1); },
    ],
    minority: [
      function () { return put(226, 130, phone('', 150, 224)) + put(226, 88, tile('A', 108, 62, W, 38)) + '<g transform="translate(226 168)">' + tile('B', 108, 62, W, 38) + '<g class="st-on">' + tile('B', 108, 62, Y, 38) + '</g></g>' + hand(256, 160); },
      function () { return ['A', '?', 'B'].map(function (s, i) { var x = 110 + i * 130; return put(x, 185, face(['#ffd9b8', '#cfe3ff', '#d6f0dc'][i], 'o'), 'st-wob', i * 0.15) + put(x + 6, 90, dot(36, W) + '<circle cx="-14" cy="48" r="7" fill="' + W + '"/>' + txt(s, 40, s === '?' ? R : K), 'st-bob', i * 0.25); }).join(''); },
      function () { return put(130, 130, box(200, 210, W, 18) + txt('A', 34, K, -78)) + put(350, 130, box(200, 210, Y, 18) + txt('B', 34, K, -78)) + [[90, 105], [165, 105], [90, 175], [165, 175]].map(function (p, i) { return put(p[0], p[1], face('#ffd9b8', 'o'), 'st-in', i * 0.15); }).join('') + put(350, 120, face('#cfe3ff'), 'st-in', 0.7) + put(350, 190, tag('+30', '#fff'), 'st-in', 1.2); },
    ],
    tug: [
      function () { return [0, 1, 2, 3, 4, 5].map(function (i) { var red = i % 2 === 0; return put(65 + i * 70, i % 3 === 1 ? 165 : 110, face(red ? '#f59a90' : '#93b5f5'), 'st-side', 0, '--dx:' + ((red ? 70 + (i / 2) * 60 : 290 + ((i - 1) / 2) * 60) - (65 + i * 70)) + 'px'); }).join('') + put(130, 34, tag(word('team0'), R, '#fff'), 'st-in', 1.2) + put(350, 34, tag(word('team1'), B, '#fff'), 'st-in', 1.2); },
      function () { return rope('st-pull') + '<g transform="translate(240 200) scale(1.05)">' + put(0, 0, dome(R), 'st-press is-fast') + '</g>' + hand(246, 186, 'st-tap is-fast'); },
      function () { return rope('st-won') + put(55, 90, face('#f59a90'), 'st-bump') + put(195, 90, face('#f59a90'), 'st-bump', 0.1) + put(395, 100, face('#93b5f5', 'o')) + put(110, 214, tag('🏆 ' + word('team0'), Y), 'st-in', 0.9); },
    ],
    relay: [
      function () { return [R, B, G].map(function (c, i) { return bulb(110 + i * 130, 130, '#ffe27a', 'st-in', i * 0.3, 1.5) + put(110 + i * 130, 222, box(80, 20, c, 9), 'st-in', i * 0.3); }).join(''); },
      function () { return put(230, 130, phone('', 150, 224)) + bulb(230, 118, '#c9c9d2', '', 0, 1.2) + '<g class="st-on">' + bulb(230, 118, Y, '', 0, 1.2) + '</g>' + hand(252, 150); },
      function () { return [70, 165, 260, 355].map(function (x) { return put(x, 175, phone('', 62, 100)); }).join('') + put(440, 140, '<path d="M-16 60V-60"/><path d="M-16-58h50l-12 18 12 18h-50z" fill="' + R + '"/>', 'st-wob') + '<g transform="translate(70 76)"><g class="st-run">' + bulb(0, 0, Y, '', 0, 0.9) + '</g></g>'; },
    ],
    sync: [
      function () { return [1, 2, 3, 4].map(function (n, i) { return put(80 + i * 107, 130, dot(42, W) + txt(String(n), 46)) + '<g transform="translate(' + (80 + i * 107) + ' 130)"><g class="st-seq" style="animation-delay:' + i * 0.5 + 's">' + dot(48, R) + txt(String(n), 52, '#fff') + '</g></g>'; }).join(''); },
      function () { return [5, 6, 7].map(function (n, i) { return put(80 + i * 107, 130, dot(42, '#f1eee6', 'stroke-dasharray="9 9"') + txt(String(n), 44, '#9a9aa6'), 'st-wob', i * 0.2); }).join('') + put(410, 130, face('#ffd9b8', 'o'), 'st-wob') + put(410, 52, txt('…', 60, K), 'st-bob'); },
      function () { return put(240, 66, dot(54, Y) + txt('8', 70), 'st-bump') + [110, 240, 370].map(function (x) { return '<g transform="translate(' + x + ' 192) scale(.8)">' + put(0, 0, dome(R), 'st-press') + '</g>' + hand(x + 4, 180); }).join(''); },
    ],
    draw: [
      function () { return [-2, -1, 0, 1, 2].map(function (k) { return '<g transform="translate(' + (240 + k * 78) + ' ' + (135 + Math.abs(k) * 9) + ') rotate(' + k * 7 + ')">' + put(0, 0, BACK, 'st-in', (k + 2) * 0.15) + '</g>'; }).join('') + hand(326, 128); },
      function () { return put(150, 135, '<g transform="scale(1.4)">' + BACK + '</g>') + put(240, 135, '<path d="M-24 0h40M4-14 18 0 4 14"/>', 'st-bob') + '<g transform="translate(345 135) scale(1.4)">' + put(0, 0, box(66, 92, Y, 9) + txt('727', 32), 'st-bump') + '</g>'; },
      function () { return [['88', 110, W], ['950', 240, Y], ['412', 370, W]].map(function (c, i) { return '<g transform="translate(' + c[1] + ' 155) scale(' + (i === 1 ? 1.45 : 1.15) + ')">' + put(0, 0, box(66, 92, c[2], 9) + txt(c[0], 30), 'st-in', i * 0.3) + '</g>'; }).join('') + put(240, 48, '<path d="M-28 18-32-14l16 12L0-22 16-2l16-12-4 32z" fill="' + Y + '"/>', 'st-in', 1.1); },
    ],
    // 賓果大亂鬥的開場介紹（不是小遊戲）
    bingo: [
      function () { return put(150, 130, phone(bingoCard(0), 150, 224), 'st-in') + [[300, 80], [400, 80], [300, 190], [400, 190]].map(function (p, i) { return put(p[0], p[1], '<g transform="scale(.42)">' + phone(bingoCard(0), 150, 224) + '</g>', 'st-in', 0.4 + i * 0.2); }).join(''); },
      function () { return put(110, 130, dot(58, W) + txt('27', 60), 'st-bump') + put(212, 130, '<path d="M-22 0h36M2-13 16 0 2 13"/>', 'st-bob') + '<g transform="translate(345 130)">' + tile('27', 130, 130, W, 62) + '<g class="st-on">' + dot(54, '#e2483d33', 'stroke="' + R + '" stroke-width="8"') + '</g></g>' + hand(372, 142); },
      function () { return put(190, 130, '<g transform="scale(1.45)">' + bingoCard(1) + '</g>') + put(390, 120, '<g transform="scale(1.35) rotate(-6)">' + tag(word('bingoButton') || 'BINGO', R, '#fff') + '</g>', 'st-in', 0.9); },
      function () { return [[110, 200, 82, X, 0.6], [240, 176, 130, Y, 0], [370, 214, 54, '#f2b48a', 1.2]].map(function (b, i) { return put(b[0], b[1], box(124, b[2], b[3], 10) + txt(['2', '1', '3'][i], 40), 'st-in', b[4]) + pic('gift', b[0], b[1] - b[2] / 2 - [30, 40, 24][i], [58, 82, 44][i], 'st-in', b[4] + 0.2); }).join(''); },
      function () { return '<g transform="translate(130 150) scale(1.15)">' + put(0, 0, dome(R), 'st-press is-fast') + '</g>' + hand(136, 132, 'st-tap is-fast') + put(238, 130, '<path d="M-22 0h36M2-13 16 0 2 13"/>', 'st-bob') + put(365, 130, '<g transform="scale(1.3)">' + bingoCard(2) + '</g>', 'st-in', 0.3); },
    ],
    // 摸彩券作戰的開場介紹（不是小遊戲）
    raffle: [
      play,
      function () { return put(100, 130, tile('100', 136, 88, W, 54), 'st-in') + put(228, 130, '<path d="M-30 0h50M4-18 22 0 4 18"/>', 'st-in', 0.5) + put(362, 130, '<g transform="scale(1.35)">' + ticket('★') + '</g>', 'st-in', 0.9); },
      function () { return ['80', '35', '0'].map(function (s, i) { var x = 90 + i * 150; return put(x, 62, '<g transform="scale(1.3)">' + face(['#ffd9b8', '#cfe3ff', '#d6f0dc'][i]) + '</g>', 'st-wob', i * 0.15) + put(x, 128, txt(s, 32, K)) + put(x, 196, ticket('★'), 'st-in', 0.5 + i * 0.35); }).join(''); },
      function () { return put(240, 186, box(210, 110, R, 14) + '<rect x="-60" y="-44" width="120" height="14" rx="7" fill="' + K + '"/>' + txt('?', 62, '#fff', 16)) + [[110, 70], [240, 58], [370, 70]].map(function (p, i) { return put(p[0], p[1], ticket('★'), 'st-bob', i * 0.25); }).join(''); },
    ],
    podium: [
      play,
      function () { return ['80', '+', '65', '=', '145'].map(function (s, i) { var sign = s.length < 2; return put([70, 142, 214, 286, 388][i], 130, sign ? txt(s, 50) : tile(s, i === 4 ? 128 : 100, 88, i === 4 ? Y : W, 46), 'st-in', i * 0.3); }).join(''); },
      function () { return [[110, 196, 90, X, 0.3], [240, 170, 142, Y, 0.6], [370, 210, 62, '#f2b48a', 0]].map(function (b, i) { return put(b[0], b[1], box(124, b[2], b[3], 10) + txt(['2', '1', '3'][i], 42), 'st-in', b[4]) + put(b[0], b[1] - b[2] / 2 - 32, face(['#cfe3ff', '#ffd9b8', '#d6f0dc'][i]), 'st-bump', b[4]); }).join(''); },
    ],
  };

  window.WoohopSteps = {
    draw: function (type, i, noPoints) {
      plain = noPoints ? PLAIN[type] || {} : null;
      var f = DRAW[type] && DRAW[type][i];
      return f ? '<svg class="st" viewBox="0 0 480 260" fill="none" stroke="' + K + '" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + f() + '</svg>' : '';
    },
  };
})();
