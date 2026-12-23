/*
 * 「哪個出現過」和「數數看」共用的貼紙和場景（老闆 2026-12-23：不用 emoji，做成貼紙，隨機貼在場景裡）。
 * 貼紙：100×100，線條 4、深色描邊；sticker() 會先把同一張圖用白色粗線畫一次，變成剪下來的白邊。
 * 代號要跟 rules.js 的 STICKERS 一樣（測試會檢查）。場景：920×440，顏色淡一點，貼紙才跳得出來。
 */
(function () {
  'use strict';
  var R = '#e2483d', Y = '#ffc628', B = '#5b8def', G = '#4db36b', O = '#f59a4a', P = '#f7a8b8', W = '#fff', K = '#22222c', N = '#9a6240', C = '#fff1cf', V = '#a98bea';
  var p = function (d, fill, extra) { return '<path d="' + d + '" fill="' + (fill || 'none') + '" ' + (extra || '') + '/>'; };
  var c = function (x, y, r, fill, extra) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + (fill || 'none') + '" ' + (extra || '') + '/>'; };
  var e = function (x, y, rx, ry, fill, extra) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + fill + '" ' + (extra || '') + '/>'; };
  var r = function (x, y, w, h, rx, fill) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + rx + '" fill="' + fill + '"/>'; };
  var dot = function (x, y, s, fill) { return c(x, y, s || 3.5, fill || K, 'stroke="none"'); };
  var face = function (y) { return dot(39, y) + dot(61, y) + e(30, y + 8, 5, 3.5, P, 'stroke="none"') + e(70, y + 8, 5, 3.5, P, 'stroke="none"'); };
  var smile = function (y) { return p('M44 ' + y + 'q6 6 12 0'); };

  // 足球用算的才對稱：中間一塊五邊形，五個角往外接到邊上的五塊
  var soccer = function () {
    var at = function (r, deg) { var a = deg * Math.PI / 180; return (50 + r * Math.cos(a)).toFixed(1) + ' ' + (50 + r * Math.sin(a)).toFixed(1); };
    var mid = [], seams = '', patches = '';
    for (var k = 0; k < 5; k += 1) {
      var d = -90 + k * 72;
      mid.push(at(13, d));
      seams += 'M' + at(13, d) + 'L' + at(29, d);
      patches += 'M' + at(29, d) + 'L' + at(34, d + 17) + 'L' + at(40, d + 15) + 'A40 40 0 0 0 ' + at(40, d - 15) + 'L' + at(34, d - 17) + 'z';
    }
    return c(50, 50, 40, W) + p(seams) + p('M' + mid.join('L') + 'z', K) + p(patches, K) + c(50, 50, 40);
  };

  var ART = {
    burger: p('M16 46c0-18 15-28 34-28s34 10 34 28z', O) + p('M14 56c8-8 14 6 22 0s14 6 22 0 14 4 28-1v-7H14z', G) + r(15, 57, 70, 12, 6, N) + p('M17 71h66c0 10-6 14-14 14H31c-8 0-14-4-14-14z', O) + dot(38, 31, 2.5, C) + dot(52, 27, 2.5, C) + dot(64, 34, 2.5, C),
    cake: p('M50 12c5 6 5 11 0 12-5-1-5-6 0-12z', Y) + r(47, 24, 6, 14, 2, B) + p('M18 46a8 8 0 0 1 8-8h48a8 8 0 0 1 8 8v36H18z', C) + p('M18 48c0-6 4-10 8-10h48c4 0 8 4 8 10 0 10-11 10-11 2 0 11-13 11-13 1 0 9-14 9-14 0 0 10-14 9-14-1 0 8-12 8-12-2z', P) + p('M18 70h64') + p('M12 84h76'),
    bulb: p('M50 12a29 29 0 0 0-16 53c3 3 4 5 4 9h24c0-4 1-6 4-9A29 29 0 0 0 50 12z', Y) + r(38, 74, 24, 9, 3, W) + p('M43 83h14l-3 7h-8z', K) + p('M42 46l8 8 8-8M50 54v18'),
    clock: p('M22 32a13 13 0 0 1 18-15zM78 32a13 13 0 0 0-18-15z', Y) + p('M28 80l-7 9M72 80l7 9') + c(50, 54, 32, R) + c(50, 54, 23, W) + p('M50 40v14l9 6'),
    mushroom: p('M38 52h24l5 28c1 7-35 7-34 0z', C) + p('M12 54c0-24 16-38 38-38s38 14 38 38c0 6-76 6-76 0z', R) + c(34, 38, 7, W) + c(58, 30, 6, W) + c(72, 45, 6, W) + dot(44, 68, 3) + dot(56, 68, 3),
    balloon: p('M50 74c4 5-6 9 0 16') + p('M50 10c16 0 27 12 27 28 0 18-14 32-27 34-13-2-27-16-27-34 0-16 11-28 27-28z', R) + p('M44 78l6-7 6 7z', R) + p('M36 26c-3 4-4 8-4 12', '', 'stroke="#fff"'),
    rocket: p('M34 60L18 74v12l18-8zM66 60l16 14v12l-18-8z', R) + p('M42 78h16l-8 16z', Y) + p('M50 6c14 12 19 28 17 48l-5 24H38l-5-24C31 34 36 18 50 6z', W) + p('M50 6c7 6 11 13 14 21H36C39 19 43 12 50 6z', R) + c(50, 44, 9, B),
    umbrella: p('M50 46v34c0 10 14 10 14 0') + p('M10 50C10 26 28 14 50 14s40 12 40 36c-6-7-14-7-20 0-6-7-14-7-20 0-6-7-14-7-20 0-6-7-14-7-20 0z', B) + p('M50 14c-14 10-20 22-20 36M50 14c14 10 20 22 20 36') + p('M50 14V8'),
    cactus: p('M38 66V24a12 12 0 0 1 24 0v42z', G) + p('M38 52H28a10 10 0 0 1-10-10v-6a6 6 0 0 1 12 0v4h8zM62 46h8v-8a6 6 0 0 1 12 0v10a10 10 0 0 1-10 10H62z', G) + p('M28 66h44l-5 24H33z', O) + r(24, 62, 52, 10, 4, O) + dot(45, 38, 3) + dot(55, 38, 3) + p('M47 45q3 3 6 0') + p('M50 26v3M50 53v3'),
    icecream: p('M30 50h40L50 94z', O) + p('M38 52l18 26M62 52L44 78') + p('M24 48c-4-10 4-16 8-16 0-12 8-20 18-20s18 8 18 20c4 0 12 6 8 16-3 7-11 6-13 2-3 7-11 7-13 0-2 7-10 7-13 0-2 4-10 5-13-2z', P) + c(56, 12, 6, R),
    gift: r(16, 44, 68, 42, 5, R) + r(11, 30, 78, 17, 5, R) + p('M43 30h14v56H43z', Y) + p('M50 30c-6-16-24-20-25-9-1 8 14 9 25 9zM50 30c6-16 24-20 25-9 1 8-14 9-25 9z', Y),
    key: p('M58 44l28 28v12H74v-9h-9v-9h-9l-8-8z', Y) + c(37, 35, 23, Y) + c(31, 29, 7, W),
    camera: p('M34 28l6-10h20l6 10z', K) + r(10, 26, 80, 54, 9, B) + p('M10 40h80') + c(50, 54, 18, W) + c(50, 54, 9, K) + r(70, 31, 12, 6, 2, Y),
    fish: p('M70 50l20-18c-3 12-3 24 0 36z', O) + p('M10 50c12-20 28-26 42-22 12 3 20 14 24 22-4 8-12 19-24 22-14 4-30-2-42-22z', O) + p('M44 28c6-10 16-12 22-8-2 6-4 10-6 14z', Y) + p('M46 32c8 12 8 24 0 36') + dot(27, 45, 4) + p('M58 44c4 4 4 8 0 12'),
    car: p('M22 48l8-18c1-3 4-5 7-5h28c3 0 5 1 7 4l12 19z', B) + p('M33 45l5-12h11v12zM56 45V33h9l8 12z', W) + r(8, 45, 84, 25, 9, B) + c(28, 71, 11, K) + c(72, 71, 11, K) + c(28, 71, 4, W) + c(72, 71, 4, W) + r(82, 51, 10, 8, 3, Y),
    watermelon: p('M8 34a42 42 0 0 0 84 0z', G) + p('M16 34a34 34 0 0 0 68 0z', W) + p('M21 34a29 29 0 0 0 58 0z', R) + dot(38, 44, 3) + dot(50, 52, 3) + dot(62, 44, 3) + dot(50, 41, 3),
    donut: c(50, 50, 38, O) + p('M50 14c20 0 34 14 34 33 0 7-6 9-8 15s-9 6-13 11-10 0-15 2-11-1-15-6-11-5-13-11-6-6-5-13c1-18 15-31 35-31z', P) + c(50, 48, 12, W) + p('M30 34l6 4M48 22l5 4M68 32l-5 5M72 54l-7-1M36 66l3-6M58 68l-2-6'),
    hat: r(28, 16, 44, 52, 4, K) + p('M28 50h44v13H28z', R) + e(50, 72, 42, 11, K) + p('M28 64c10 5 34 5 44 0'),
    cup: p('M70 42h8a11 11 0 0 1 0 24h-8') + p('M20 34h52v34c0 12-8 18-18 18H38c-10 0-18-6-18-18z', R) + p('M20 48h52') + p('M36 24c-5-6 5-8 0-15M55 24c-5-6 5-8 0-15') + dot(38, 60, 3, W) + dot(54, 60, 3, W) + p('M41 68q5 5 10 0', '', 'stroke="#fff"'),
    sunflower: p('M50 56v36') + p('M50 82c-6-12-18-12-24-8 4 8 14 12 24 8zM50 76c6-12 18-12 24-8-4 8-14 12-24 8z', G) + [0, 45, 90, 135, 180, 225, 270, 315].map(function (a) { return '<g transform="rotate(' + a + ' 50 36)">' + e(50, 15, 8.5, 12, Y) + '</g>'; }).join('') + c(50, 36, 15, N) + dot(45, 34, 2.5) + dot(55, 34, 2.5) + p('M46 41q4 3 8 0'),
    boat: p('M48 10v52') + p('M54 14c18 10 26 26 28 42H54z', W) + p('M42 22v34H16c4-14 14-26 26-34z', R) + p('M10 62h80c-4 16-12 24-24 24H34c-12 0-20-8-24-24z', B) + p('M17 74h66', '', 'stroke="#fff"'),
    cat: p('M18 46L20 14l20 14h20l20-14 2 32c2 24-12 38-32 38S16 70 18 46z', O) + face(50) + p('M46 58h8l-4 4z', K) + p('M50 62c0 6-8 6-9 2M50 62c0 6 8 6 9 2') + p('M8 52l12 3M8 64l12-2M92 52l-12 3M92 64l-12-2') + p('M44 30v8M50 29v10M56 30v8'),
    bear: c(24, 28, 13, N) + c(76, 28, 13, N) + c(50, 52, 35, N) + e(50, 64, 16, 12, C) + dot(37, 48) + dot(63, 48) + e(50, 58, 5, 3.5, K) + p('M50 62v5M44 68q6 4 12 0'),
    rabbit: p('M34 44C22 24 26 6 34 6s14 16 12 36zM66 44C78 24 74 6 66 6S52 22 54 42z', W) + p('M35 34c-4-8-4-16-1-20M65 34c4-8 4-16 1-20', '', 'stroke="' + P + '"') + e(50, 62, 32, 28, W) + face(58) + p('M47 66h6l-3 3z', R) + p('M50 69c0 5-6 5-7 2M50 69c0 5 6 5 7 2'),
    frog: c(30, 28, 14, G) + c(70, 28, 14, G) + e(50, 56, 40, 30, G) + c(30, 28, 7, W) + c(70, 28, 7, W) + dot(31, 28, 3.5) + dot(69, 28, 3.5) + p('M26 60c12 14 36 14 48 0') + e(22, 54, 5, 3.5, P, 'stroke="none"') + e(78, 54, 5, 3.5, P, 'stroke="none"'),
    penguin: p('M50 10c22 0 32 20 32 44S70 88 50 88 18 78 18 54s10-44 32-44z', K) + p('M50 40c6-10 22-8 22 8 0 22-8 36-22 36S28 70 28 48c0-16 16-18 22-8z', W) + dot(41, 46) + dot(59, 46) + p('M43 54h14l-7 8z', Y) + p('M30 90h14M56 90h14', '', 'stroke="' + O + '" stroke-width="7"'),
    drum: p('M20 40v34c0 16 60 16 60 0V40z', R) + p('M20 74L34 48l12 36 12-36 12 34 10-32', '', 'stroke="' + Y + '"') + p('M20 40v34c0 16 60 16 60 0V40') + e(50, 40, 30, 11, C) + p('M44 34L20 12M58 34l22-22') + c(19, 11, 5, Y) + c(81, 11, 5, Y),
    sock: p('M34 12h30v36c0 6 3 8 8 11l8 6c10 8 4 23-9 23-6 0-10-2-14-5L40 69c-5-4-6-8-6-14z', V) + r(30, 10, 38, 15, 5, W) + p('M34 38h30') + p('M70 58c-8 4-12 12-10 24'),
    // 下面這些是「數數看」每個場景要湊四種補畫的，兩個遊戲共用
    orange: c(50, 56, 34, O) + p('M50 24c2-10 10-16 24-14-2 12-12 18-24 14z', G) + p('M50 24v-8') + dot(36, 62, 2.5, '#d97a2a') + dot(48, 74, 2.5, '#d97a2a') + dot(66, 64, 2.5, '#d97a2a') + p('M28 48c2-6 6-10 11-12', '', 'stroke="#fff"'),
    apple: p('M50 32c10-10 36-8 36 20 0 22-16 38-26 38-5 0-7-2-10-2s-5 2-10 2c-10 0-26-16-26-38 0-28 26-30 36-20z', R) + p('M50 32c0-10 2-16 6-22') + p('M56 20c4-10 14-12 22-8-4 10-14 12-22 8z', G) + p('M26 50c0-6 3-10 7-12', '', 'stroke="#fff"'),
    lemon: p('M10 56c4-4 6-6 8-12 8-18 24-24 40-20 10 2 16 6 22 6 6 0 12 4 10 10-2 4-6 6-6 12-2 22-18 34-38 32-12-1-18-8-26-10-8-1-14-8-10-18z', Y) + p('M30 50c4-8 10-12 18-13', '', 'stroke="#fff"') + p('M72 26c0-10 6-16 16-16 0 10-6 16-16 16z', G),
    peach: p('M50 28c12-10 38-4 38 24 0 22-22 38-38 38S12 74 12 52c0-28 26-34 38-24z', '#fbb09a') + p('M50 28c-10 14-10 34 2 48') + p('M50 28c-2-12 6-20 20-20 2 12-8 20-20 20zM50 28c2-10-6-18-18-18-2 10 6 18 18 18z', G) + e(26, 60, 6, 5, P, 'stroke="none"'),
    octopus: p('M22 46c0-22 12-36 28-36s28 14 28 36c0 8 0 12 4 18 4 7 12 6 12 12 0 8-14 10-20 2 0 10-14 14-18 4-2 8-10 8-12 0-4 10-18 6-18-4-6 8-20 6-20-2 0-6 8-5 12-12 4-6 4-10 4-18z', V) + dot(40, 44, 4) + dot(60, 44, 4) + smile(54) + e(31, 53, 4, 3, P, 'stroke="none"') + e(69, 53, 4, 3, P, 'stroke="none"'),
    crab: p('M24 50C10 46 8 30 14 18c4 6 8 8 14 6-1 10 0 18 4 24M76 50c14-4 16-20 10-32-4 6-8 8-14 6 1 10 0 18-4 24', R) + p('M24 72l-14 6M28 80l-10 10M76 72l14 6M72 80l10 10') + p('M40 44V30M60 44V30') + e(50, 62, 32, 23, R) + c(40, 28, 7, W) + c(60, 28, 7, W) + dot(41, 29, 3) + dot(59, 29, 3) + smile(66),
    turtle: p('M24 70l-8 14h16l6-10M66 74l4 10h16l-8-14', '#8ecf8f') + p('M72 60c4-12 8-20 14-22 10-2 12 14 6 22-4 6-12 8-20 8z', '#8ecf8f') + p('M10 66c0-26 16-42 34-42s34 16 34 42c0 8-68 8-68 0z', G) + p('M30 70l-4-22 18-10 18 10-4 22M26 48l-10 0M62 48l10 0M44 38V24') + dot(88, 49, 3) + p('M6 70l8-4'),
    chick: p('M42 86v8M58 86v8', '', 'stroke="' + O + '"') + p('M44 20c0-10 4-12 8-14 0 4 6 4 6 14z', Y) + p('M18 50c-14 4-12 20 4 22zM82 50c14 4 12 20-4 22z', Y) + c(50, 52, 35, Y) + dot(38, 46, 4) + dot(62, 46, 4) + p('M42 54h16l-8 9z', O) + e(28, 58, 5, 3.5, P, 'stroke="none"') + e(72, 58, 5, 3.5, P, 'stroke="none"'),
    pig: p('M22 34c-6-10-6-20-2-24 10 0 18 6 22 14zM78 34c6-10 6-20 2-24-10 0-18 6-22 14z', '#ef8fa5') + c(50, 54, 36, P) + e(50, 62, 17, 12, '#ef8fa5') + dot(44, 62) + dot(56, 62) + dot(34, 46, 4) + dot(66, 46, 4) + p('M44 80q6 4 12 0'),
    soccer: soccer(),
    basketball: c(50, 50, 40, '#ee8a3c') + p('M50 10v80M10 50h80M22 21c16 16 16 42 0 58M78 21c-16 16-16 42 0 58'),
    tennis: c(50, 50, 40, '#d3e84a') + p('M20 24c20 12 20 40 0 52M80 24c-20 12-20 40 0 52', '', 'stroke="#fff" stroke-width="7"'),
    volleyball: c(50, 50, 40, '#8fb6f5') + p('M50 50C40 30 44 18 54 10M50 50c22 0 32 10 36 20M50 50C38 68 26 72 16 70') + p('M28 17c-4 14 0 28 6 38M12 40c4 14 12 22 22 26M88 38C74 32 62 32 50 36M72 17c-10 4-16 10-18 20M40 89c14-4 22-14 26-26M66 87c10-6 14-14 14-24'),
    cookie: c(50, 50, 39, '#e0a45e') + c(34, 36, 6, N) + c(60, 30, 5, N) + c(70, 52, 6, N) + c(46, 56, 6, N) + c(30, 66, 5, N) + c(60, 74, 6, N) + dot(48, 40, 2, N) + dot(22, 52, 2, N) + dot(76, 70, 2, N),
    taxi: r(40, 14, 20, 12, 3, W) + p('M22 48l8-18c1-3 4-5 7-5h28c3 0 5 1 7 4l12 19z', Y) + p('M33 45l5-12h11v12zM56 45V33h9l8 12z', W) + r(8, 45, 84, 25, 9, Y) + p('M12 57h8v6h8v-6h8v6h8v-6h8v6h8v-6h8v6h8v-6h8') + c(28, 71, 11, K) + c(72, 71, 11, K) + c(28, 71, 4, W) + c(72, 71, 4, W),
    bus: r(8, 20, 84, 52, 9, R) + r(16, 29, 16, 17, 3, W) + r(37, 29, 16, 17, 3, W) + r(58, 29, 26, 17, 3, W) + p('M8 56h84', '', 'stroke="#fff"') + c(28, 73, 11, K) + c(72, 73, 11, K) + c(28, 73, 4, W) + c(72, 73, 4, W),
    truck: r(6, 20, 54, 48, 5, W) + p('M60 34h16c4 0 6 2 8 5l8 14v15H60z', G) + p('M67 41h9l6 11H67z', W) + p('M10 36h46M10 48h46', '', 'stroke="' + G + '" stroke-width="6"') + p('M6 68h86') + c(26, 72, 11, K) + c(74, 72, 11, K) + c(26, 72, 4, W) + c(74, 72, 4, W),
  };

  function sticker(id) {
    var art = ART[id] || '';
    return '<svg class="mg-stk" viewBox="-9 -9 118 118" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="' + K + '" fill="none">' +
      '<g class="cut">' + art + '</g>' + art + '</g></svg>';
  }

  var tree = function (x, y, s, col) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><path d="M-6 0h12v34H-6z" fill="#cda27f"/><path d="M0-78c20 0 32 14 30 30 14 6 12 34-8 34h-44c-20 0-22-28-8-34-2-16 10-30 30-30z" fill="' + col + '"/></g>';
  };
  var cloud = function (x, y, s) { return '<path transform="translate(' + x + ' ' + y + ') scale(' + s + ')" d="M0 0a18 18 0 0 1 4-35 26 26 0 0 1 48-8 20 20 0 0 1 32 16A14 14 0 0 1 82 0z" fill="#fff"/>'; };
  var flower = function (x, y, col) { return '<g transform="translate(' + x + ' ' + y + ')"><path d="M0 4v14" stroke="#86c791" stroke-width="3"/><g fill="' + col + '"><circle cx="-5" r="5"/><circle cx="5" r="5"/><circle cy="-5" r="5"/><circle cy="5" r="5"/></g><circle r="4" fill="#fff4d2"/></g>'; };
  var SCENES = {
    // 公園野餐
    park: '<rect width="920" height="440" fill="#d3ecfb"/><circle cx="800" cy="74" r="40" fill="#ffe6a0"/>' + cloud(110, 104, 1.2) + cloud(420, 78, 0.9) + cloud(610, 128, 1) +
      '<path d="M0 214c120-70 250-70 380-14 150-74 330-70 540 0v240H0z" fill="#c3e5bd"/><path d="M0 268c180-46 330-30 470 0 160-34 300-30 450-6v178H0z" fill="#b0dba9"/>' +
      '<g stroke="#fff8ea" stroke-width="7" stroke-linecap="round"><path d="M20 262v44M60 256v44M100 252v44M140 248v44M180 247v44M6 272l190-16M6 290l190-16"/></g>' +
      tree(262, 232, 1, '#9dcf98') + tree(706, 226, 1.15, '#9dcf98') + tree(868, 250, 1.5, '#92c68f') +
      '<path d="M470 300c60-22 150-20 190 4 34 22 0 50-76 54-90 4-164-28-114-58z" fill="#bfe3f3"/><path d="M520 318h46M580 336h40" stroke="#fff" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M170 344l214-10 44 82-306 10z" fill="#f8c3bb"/><path d="M224 341l-34 83M278 339l-10 84M332 337l22 80M156 366l240-10M138 396l276-9" stroke="#fff3ec" stroke-width="7"/>' +
      flower(40, 360, '#f8b6c2') + flower(82, 404, '#ffd98a') + flower(480, 398, '#ffd98a') + flower(700, 386, '#f8b6c2') + flower(780, 340, '#fff') + flower(850, 404, '#ffd98a') + flower(596, 404, '#fff'),
    // 海邊
    beach: '<rect width="920" height="440" fill="#d5eefb"/><circle cx="120" cy="72" r="38" fill="#ffe6a0"/>' + cloud(300, 92, 1.1) + cloud(700, 76, 1.2) +
      '<path d="M560 176c30-40 76-44 104-16 30-26 78-14 96 16z" fill="#c5e2cf"/><path d="M0 168h920v150H0z" fill="#aedcee"/><path d="M0 214c60-16 120 16 180 0s120 16 180 0 120 16 180 0 120 16 180 0 120 16 200 0v100H0z" fill="#9ed3e9"/>' +
      '<path d="M0 278c110-34 220 22 340-2s220-22 330 6 170 6 250-10v168H0z" fill="#fff"/><path d="M0 294c110-34 220 22 340-2s220-22 330 6 170 6 250-10v152H0z" fill="#fae6bd"/>' +
      '<g fill="#f3d9a4"><circle cx="60" cy="350" r="4"/><circle cx="380" cy="410" r="4"/><circle cx="450" cy="340" r="4"/><circle cx="600" cy="404" r="4"/><circle cx="880" cy="350" r="4"/><circle cx="250" cy="330" r="4"/></g>' +
      '<g transform="rotate(-7 190 384)"><rect x="110" y="350" width="170" height="70" rx="6" fill="#f9c6c0"/><path d="M140 350v70M180 350v70M220 350v70M260 350v70" stroke="#fff4ee" stroke-width="11"/></g>' +
      '<path d="M700 420c0-50 14-62 22-62v-16h22v16h20v-16h22v16h20v-16h22v16c8 0 22 12 22 62z" fill="#efcf96"/><path d="M766 420v-22a16 16 0 0 1 32 0v22z" fill="#d9b577"/>' +
      '<path d="M500 372l8 16 18 3-13 13 3 18-16-9-16 9 3-18-13-13 18-3z" fill="#f7b79a"/>',
    // 房間
    room: '<rect width="920" height="440" fill="#fbeadb"/><path d="M60 0v300M180 0v300M300 0v300M420 0v300M540 0v300M660 0v300M780 0v300M900 0v300" stroke="#f7dfcb" stroke-width="22"/><path d="M0 300h920v140H0z" fill="#e6c9a5"/><path d="M0 292h920v16H0z" fill="#fff8f0"/><path d="M0 354h920M0 404h920M180 308v46M520 308v46M790 308v46M330 354v50M660 354v50M120 404v36M480 404v36M850 404v36" stroke="#dab98f" stroke-width="5"/>' +
      '<rect x="70" y="50" width="190" height="156" rx="10" fill="#fff8f0"/><rect x="84" y="64" width="162" height="128" fill="#cfeaf8"/><path d="M84 168c40-26 80-20 162 2v22H84z" fill="#bfe0b8"/><path d="M165 64v128M84 126h162" stroke="#fff8f0" stroke-width="10"/><path d="M58 40h214" stroke="#d8b48c" stroke-width="10" stroke-linecap="round"/><path d="M66 44c26 60 20 120-8 176h-14V44zM264 44c-26 60-20 120 8 176h14V44z" fill="#f5b9b4"/>' +
      '<path d="M360 96h230" stroke="#d8b48c" stroke-width="12" stroke-linecap="round"/><g><rect x="380" y="42" width="20" height="48" fill="#a9cfe4"/><rect x="402" y="50" width="16" height="40" fill="#f3c97f"/><rect x="420" y="38" width="22" height="52" fill="#b9dcb4"/><rect x="444" y="46" width="16" height="44" fill="#f0b3ab"/><path d="M520 90h40l6-26h-52z" fill="#fff8f0"/><path d="M540 64c-16-10-18-26-10-32 8 6 12 14 10 32 2-20 12-28 22-26 0 14-8 22-22 26z" fill="#a8d3a2"/></g>' +
      '<path d="M660 180h210a18 18 0 0 1 18 18v140H642V198a18 18 0 0 1 18-18z" fill="#a9cfdf"/><rect x="616" y="238" width="44" height="106" rx="18" fill="#97c1d4"/><rect x="870" y="238" width="44" height="106" rx="18" fill="#97c1d4"/><rect x="656" y="262" width="218" height="66" rx="14" fill="#bfdfea"/><path d="M765 262v66" stroke="#a9cfdf" stroke-width="6"/>' +
      '<ellipse cx="350" cy="384" rx="190" ry="44" fill="#f8d9d3"/><ellipse cx="350" cy="384" rx="150" ry="32" fill="none" stroke="#fff4ee" stroke-width="8"/>',
    // 雪地
    snow: '<rect width="920" height="440" fill="#d9e8f6"/><path d="M-20 260L150 90l90 84 120-124 170 190 110-104 120 100 80-66 120 90v80H-20z" fill="#c1d6ea"/><path d="M150 90l-46 46 24-6 22 16 24-20 20 14zM360 50l-56 58 30-8 26 22 26-24 30 6zM640 136l-36 34 22-4 16 12 18-14 20 6z" fill="#fff"/>' +
      '<path d="M0 262c160-60 300-10 470 0s300-60 450-10v188H0z" fill="#eaf3fb"/><path d="M0 340c200-50 360 20 540-4s260-30 380-6v110H0z" fill="#fff"/>' +
      '<g fill="#a9cfc0"><path d="M90 170l44 62H46zM90 206l54 72H36z"/><path d="M830 150l50 70H780zM830 192l62 84H768z"/><path d="M730 196l34 48h-68zM730 224l42 56h-84z"/></g><g fill="#c9a88b"><path d="M83 278h14v18H83zM822 276h16v20h-16zM724 280h12v16h-12z"/></g><g fill="#fff"><path d="M90 170l16 23-9-3-7 8-8-8-8 3zM830 150l18 26-10-3-8 9-9-9-9 3zM730 196l13 18-7-2-6 6-6-6-7 2z"/></g>' +
      '<path d="M380 276v-46l64-46 64 46v46z" fill="#eccfb0"/><path d="M364 236l80-60 80 60" fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/><rect x="428" y="236" width="32" height="40" rx="4" fill="#c69a78"/><rect x="392" y="236" width="24" height="22" fill="#ffe9ae"/><rect x="472" y="236" width="24" height="22" fill="#ffe9ae"/>' +
      '<path d="M210 420c90-60 160-20 236-140h30c-10 100-60 100-120 160z" fill="#dfeaf5"/><g fill="#fff"><circle cx="60" cy="60" r="6"/><circle cx="230" cy="50" r="5"/><circle cx="300" cy="150" r="5"/><circle cx="500" cy="70" r="7"/><circle cx="580" cy="150" r="5"/><circle cx="700" cy="60" r="6"/><circle cx="880" cy="70" r="6"/><circle cx="780" cy="110" r="5"/></g>',
    // 城市
    city: '<rect width="920" height="440" fill="#dcebf8"/>' + cloud(90, 78, 1) + cloud(560, 66, 1.1) +
      '<path d="M0 290V150h70v-40h90v70h60V80h80v120h70v-76h90v90h60V96h80v90h70v-60h90v70h60V90h80v200z" fill="#c9d9eb"/>' +
      '<g><rect x="20" y="170" width="130" height="150" fill="#f6cfc3"/><rect x="150" y="130" width="120" height="190" fill="#fbe3b6"/><rect x="270" y="190" width="150" height="130" fill="#c5e3cf"/><rect x="500" y="150" width="130" height="170" fill="#cfd6f0"/><rect x="630" y="196" width="140" height="124" fill="#f9d6b0"/><rect x="770" y="140" width="130" height="180" fill="#f3c9d2"/></g>' +
      '<g fill="#fff"><path d="M40 190h28v28H40zM100 190h28v28h-28zM168 150h26v28h-26zM224 150h26v28h-26zM168 200h26v28h-26zM224 200h26v28h-26zM292 208h28v24h-28zM346 208h28v24h-28zM520 170h26v28h-26zM582 170h26v28h-26zM520 220h26v28h-26zM582 220h26v28h-26zM652 214h28v24h-28zM718 214h28v24h-28zM790 160h26v28h-26zM850 160h26v28h-26zM790 210h26v28h-26zM850 210h26v28h-26z"/></g>' +
      '<path d="M28 262h114v22H28zM280 262h130v22H280zM640 262h120v22H640z" fill="#ef9f94"/><path d="M56 262v22M84 262v22M112 262v22M312 262v22M344 262v22M376 262v22M670 262v22M700 262v22M730 262v22" stroke="#fff4ee" stroke-width="13"/><path d="M68 320v-30h34v30zM194 320v-52h34v52zM328 320v-30h34v30zM548 320v-46h34v46zM684 320v-30h34v30zM818 320v-46h34v46z" fill="#b98f78"/>' +
      tree(460, 282, 1, '#a9d6a4') + '<path d="M0 316h920v30H0z" fill="#efe9e2"/><path d="M0 346h920v94H0z" fill="#c4cad7"/><path d="M20 394h880" stroke="#fff" stroke-width="8" stroke-dasharray="50 36"/><g fill="#fff"><path d="M420 352h14v82h-14zM446 352h14v82h-14zM472 352h14v82h-14zM498 352h14v82h-14z"/></g>',
    // 太空
    space: '<rect width="920" height="440" fill="#c9c8ec"/><path d="M0 120C200 40 300 200 520 110S800 20 920 90v170C760 200 640 300 460 240S160 300 0 250z" fill="#d7d3f3"/>' +
      '<g fill="#fff"><circle cx="60" cy="50" r="5"/><circle cx="190" cy="100" r="4"/><circle cx="280" cy="40" r="6"/><circle cx="430" cy="70" r="4"/><circle cx="560" cy="40" r="5"/><circle cx="640" cy="170" r="5"/><circle cx="880" cy="190" r="6"/><circle cx="90" cy="220" r="5"/><circle cx="340" cy="190" r="5"/><circle cx="500" cy="230" r="4"/><circle cx="700" cy="60" r="4"/><path d="M380 110l5 13 13 5-13 5-5 13-5-13-13-5 13-5zM820 250l5 13 13 5-13 5-5 13-5-13-13-5 13-5zM140 160l4 11 11 4-11 4-4 11-4-11-11-4 11-4z"/></g>' +
      '<circle cx="770" cy="112" r="56" fill="#fbd9a8"/><path d="M718 92c34 12 70 12 104 0M714 118c36 14 76 14 112 0" stroke="#f4c78a" stroke-width="10" fill="none"/><ellipse cx="770" cy="112" rx="98" ry="20" fill="none" stroke="#f3b3a8" stroke-width="10" transform="rotate(-14 770 112)"/><path d="M716 104a56 56 0 0 1 106-14c-30 16-70 22-106 14z" fill="#fbd9a8"/>' +
      '<circle cx="196" cy="196" r="34" fill="#bfe3e6"/><path d="M168 184c18 8 26-6 44 2M172 210c20-8 30 8 50-2" stroke="#a3d2d8" stroke-width="8" fill="none" stroke-linecap="round"/><circle cx="560" cy="150" r="22" fill="#f5c0cd"/>' +
      '<path d="M0 330c180-70 340-20 480-24s300-50 440 10v124H0z" fill="#efeaf6"/><g fill="#dcd4ea"><ellipse cx="130" cy="366" rx="56" ry="17"/><ellipse cx="330" cy="410" rx="70" ry="18"/><ellipse cx="430" cy="342" rx="34" ry="10"/><ellipse cx="620" cy="378" rx="64" ry="19"/><ellipse cx="820" cy="350" rx="44" ry="13"/><ellipse cx="800" cy="416" rx="54" ry="14"/></g><g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"><path d="M84 376c20 12 70 12 94 0M566 390c30 14 80 14 108 0M270 420c30 12 90 12 120 0"/></g>',
    // 下面六個是「數數看」的底：俯瞰、顏色淡，不放任何會被誤數的東西
    // 籃球場
    court: '<rect width="920" height="440" fill="#bfe0dc"/><rect x="40" y="26" width="840" height="388" fill="#d6eeea"/>' +
      '<g fill="#c3e3f2"><rect x="40" y="150" width="150" height="140"/><rect x="730" y="150" width="150" height="140"/><circle cx="460" cy="220" r="58"/></g>' +
      '<g fill="none" stroke="#fff" stroke-width="7"><rect x="40" y="26" width="840" height="388"/><path d="M460 26v388"/><circle cx="460" cy="220" r="58"/><path d="M40 150h150v140H40M880 150H730v140h150M190 168a52 52 0 0 1 0 104M730 168a52 52 0 0 0 0 104"/><path d="M40 58h70a190 162 0 0 1 0 324H40M880 58h-70a190 162 0 0 0 0 324h70"/></g>' +
      '<g fill="none" stroke="#f0a99f" stroke-width="6"><path d="M66 194v52M854 194v52"/><circle cx="82" cy="220" r="12"/><circle cx="838" cy="220" r="12"/></g>',
    // 停車場
    parking: '<rect width="920" height="440" fill="#dfe2ea"/><rect y="176" width="920" height="88" fill="#d0d4df"/><path d="M20 220h880" stroke="#fff" stroke-width="7" stroke-dasharray="46 34"/>' +
      '<path d="M50 14v138M187 14v138M324 14v138M461 14v138M598 14v138M735 14v138M872 14v138M50 288v138M187 288v138M324 288v138M461 288v138M598 288v138M735 288v138M872 288v138" stroke="#fff" stroke-width="7" stroke-linecap="round"/>' +
      '<g fill="#f3d58a"><rect x="80" y="14" width="77" height="9" rx="4"/><rect x="217" y="14" width="77" height="9" rx="4"/><rect x="354" y="14" width="77" height="9" rx="4"/><rect x="491" y="14" width="77" height="9" rx="4"/><rect x="628" y="14" width="77" height="9" rx="4"/><rect x="765" y="14" width="77" height="9" rx="4"/><rect x="80" y="417" width="77" height="9" rx="4"/><rect x="217" y="417" width="77" height="9" rx="4"/><rect x="354" y="417" width="77" height="9" rx="4"/><rect x="491" y="417" width="77" height="9" rx="4"/><rect x="628" y="417" width="77" height="9" rx="4"/><rect x="765" y="417" width="77" height="9" rx="4"/></g>',
    // 海底
    sea: '<rect width="920" height="440" fill="#dcf1fa"/><path d="M0 120c150-40 300 40 460 0s310-40 460 0v320H0z" fill="#cfeaf6"/><path d="M0 250c150-40 300 40 460 0s310-40 460 0v190H0z" fill="#c0e2f1"/>' +
      '<path d="M0 384c120-34 230-10 340 4s240-34 350-14 170 6 230-10v76H0z" fill="#f6e6bf"/><g fill="none" stroke="#a5d6bd" stroke-width="13" stroke-linecap="round"><path d="M70 392c-22-30 20-46 0-80s16-44 4-70M104 396c-16-24 14-36 2-60M800 384c-22-30 20-46 0-80M836 388c20-34-18-52 2-90s-14-44-2-64"/></g>' +
      '<g fill="none" stroke="#fff" stroke-width="4"><circle cx="210" cy="90" r="10"/><circle cx="234" cy="62" r="6"/><circle cx="640" cy="120" r="9"/><circle cx="662" cy="88" r="6"/><circle cx="420" cy="50" r="7"/></g>',
    // 農場
    farm: '<rect width="920" height="440" fill="#f1f3cf"/><path d="M0 0h300c-20 120-160 170-300 150zM920 440H560c10-110 170-190 360-170z" fill="#e3ecbb"/><path d="M-20 330C200 210 420 420 620 250S820 80 960 120" fill="none" stroke="#f7e3b8" stroke-width="64"/>' +
      '<g stroke="#fff" stroke-width="9" stroke-linecap="round"><path d="M14 26h892M14 50h892M40 12v54M180 12v54M320 12v54M460 12v54M600 12v54M740 12v54M880 12v54"/></g>' +
      '<g fill="none" stroke="#cfdc9f" stroke-width="5" stroke-linecap="round"><path d="M120 200l-6-16M126 200v-20M132 200l6-16M420 150l-6-16M426 150v-20M432 150l6-16M700 380l-6-16M706 380v-20M712 380l6-16M250 400l-6-16M256 400v-20M262 400l6-16M800 230l-6-16M806 230v-20M812 230l6-16"/></g>',
    // 木桌
    table: '<rect width="920" height="440" fill="#f3e2c8"/><path d="M0 88h920M0 176h920M0 264h920M0 352h920" stroke="#e4cda9" stroke-width="6"/><path d="M250 0v88M640 88v88M160 176v88M520 264v88M780 352v88M360 352v88" stroke="#e4cda9" stroke-width="6"/>' +
      '<g fill="none" stroke="#ead6b6" stroke-width="5" stroke-linecap="round"><path d="M60 44h120M320 40h180M700 48h140M80 130h220M420 136h120M720 130h120M240 220h160M560 214h220M70 308h200M620 310h180M60 396h190M460 400h200"/></g>',
    // 格子桌巾
    cloth: '<rect width="920" height="440" fill="#eaf4f4"/><path d="M0 44h920M0 132h920M0 220h920M0 308h920M0 396h920" stroke="#bfe0e2" stroke-opacity=".6" stroke-width="44"/><path d="M44 0v440M132 0v440M220 0v440M308 0v440M396 0v440M484 0v440M572 0v440M660 0v440M748 0v440M836 0v440" stroke="#bfe0e2" stroke-opacity=".6" stroke-width="44"/>',
  };
  function scene(id) {
    return '<svg class="mg-scene-bg" viewBox="0 0 920 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + SCENES[id] + '</svg>';
  }

  window.WoohopStickers = { ids: Object.keys(ART), scenes: Object.keys(SCENES), sticker: sticker, scene: scene };
})();
