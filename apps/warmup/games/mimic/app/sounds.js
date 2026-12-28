/*
 * 題目的聲音。每一筆是 { id, src, make }，至少有一個；兩個都有時放 src，讀不到檔案才用 make：
 *   make(取樣率)  程式合成
 *   src           真實錄音的檔案（放 public/sounds/）。**只收 CC0、Pixabay、CC BY、自己錄的**，來源、作者、授權記在 SOUNDS.md，沒記的不能放；
 *                 CC BY 的還要寫進玩法頁的「聲音來源」（build.mjs 的 CREDITS）
 *   noisy         true＝不比音調，只比節奏、音色、長度。沒寫就由 score.js 自己判斷
 *   langs         只給這些語言用。迷因題各地不一樣，每個語言放當地熟的，不要沿用別的語言的（老闆 2026-12-28）
 * 名稱在 locales 的 sounds（build.mjs 會檢查每個 id 都有名稱）。
 */
(function (root) {
  'use strict';
  var TAU = Math.PI * 2;
  // 可重現的雜訊，每次產生的聲音都一樣
  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; }; }
  function normalize(x) {
    var p = 0, i;
    for (i = 0; i < x.length; i += 1) p = Math.max(p, Math.abs(x[i]));
    if (p) for (i = 0; i < x.length; i += 1) x[i] *= 0.8 / p;
    return x;
  }
  // 起音、收音各留一小段，才不會有爆音
  function edge(t, dur, a, r) { return Math.max(0, Math.min(1, t / a, (dur - t) / r)); }

  // 一串音：[[開始, 多長], …]，中間是安靜
  function notes(list, a, r) {
    return function (t) {
      for (var i = 0; i < list.length; i += 1) if (t >= list[i][0] && t < list[i][0] + list[i][1]) return edge(t - list[i][0], list[i][1], a, r);
      return 0;
    };
  }

  // 像喉嚨的聲音：鋸齒波通過幾個隨時間變的共鳴
  function voice(sr, o) {
    var n = Math.floor(sr * o.dur), out = new Float32Array(n), ph = 0, noise = rng(7);
    var st = [[0, 0], [0, 0], [0, 0]], gains = [1, 0.6, 0.3];
    for (var i = 0; i < n; i += 1) {
      var t = i / sr;
      ph = (ph + o.f0(t) / sr) % 1;
      var src = ((1 - 2 * ph) + noise() * (o.breath || 0.05)) * o.amp(t), f = o.formants(t), y = 0;
      for (var k = 0; k < 3; k += 1) {
        var r = Math.exp(-Math.PI * (90 + 40 * k) / sr);
        var v = (1 - r) * src + 2 * r * Math.cos(TAU * f[k] / sr) * st[k][0] - r * r * st[k][1];
        st[k][1] = st[k][0]; st[k][0] = v; y += v * gains[k];
      }
      out[i] = y;
    }
    return normalize(out);
  }
  function tone(sr, dur, f, amp, harm) {
    var n = Math.floor(sr * dur), out = new Float32Array(n), ph = 0;
    for (var i = 0; i < n; i += 1) {
      var t = i / sr; ph += TAU * f(t) / sr;
      var y = 0; for (var h = 0; h < harm.length; h += 1) y += harm[h] * Math.sin(ph * (h + 1));
      out[i] = y * amp(t);
    }
    return normalize(out);
  }

  // 一段旋律：[[比 base 高幾個半音, 幾拍], …]，像音樂盒那樣每個音敲一下
  function tune(sr, base, beat, list) {
    var at = 0, all = list.map(function (n) { var s = { from: at, sec: n[1] * beat, hz: base * Math.pow(2, n[0] / 12) }; at += s.sec; return s; });
    var cur = function (t) { return all.filter(function (s) { return t >= s.from; }).pop(); };
    return tone(sr, at, function (t) { return cur(t).hz; },
      function (t) { var s = cur(t); return edge(t - s.from, s.sec, 0.008, 0.02) * Math.exp(-1.6 * (t - s.from)); }, [1, 0.35, 0.2, 0.1]);
  }

  var LIST = [
    { id: 'cat', src: 'sounds/cat.mp3', make: function (sr) {
      var d = 0.95;
      return voice(sr, { dur: d, f0: function (t) { var p = t / d; return 480 + 300 * Math.sin(Math.PI * Math.pow(p, 0.7)) - 80 * p; },
        amp: function (t) { return edge(t, d, 0.08, 0.35); },
        formants: function (t) { var p = t / d, a = Math.sin(Math.PI * Math.min(1, p * 1.1)); return [400 + 650 * a, 2300 - 1100 * p, 3300]; } });
    } },
    { id: 'goat', src: 'sounds/goat.mp3', make: function (sr) {
      var d = 1.3;
      return voice(sr, { dur: d, breath: 0.2, f0: function (t) { return (330 - 40 * t) * (1 + 0.07 * Math.sin(TAU * 8.5 * t)); },
        amp: function (t) { return edge(t, d, 0.05, 0.2) * (0.62 + 0.38 * Math.sin(TAU * 8.5 * t)); },
        formants: function () { return [720, 1800, 2700]; } });
    } },
    { id: 'mosquito', src: 'sounds/mosquito.mp3', make: function (sr) {
      var d = 2.4;
      return tone(sr, d, function (t) { return 560 + 110 * Math.sin(TAU * 0.55 * t) + 9 * Math.sin(TAU * 13 * t); },
        function (t) { return edge(t, d, 0.25, 0.3) * (0.65 + 0.35 * Math.sin(TAU * 0.4 * t)); }, [1, 0.8, 0.65, 0.5, 0.35, 0.25]);
    } },
    { id: 'ambulance', src: 'sounds/ambulance.mp3', make: function (sr) {
      var d = 2.6;
      return tone(sr, d, function (t) { return Math.floor(t / 0.65) % 2 ? 770 : 960; },
        function (t) { return edge(t, d, 0.03, 0.08); }, [1, 0.35, 0.25, 0.1]);
    } },
    { id: 'microwave', make: function (sr) {
      var d = 1.9;
      return tone(sr, d, function () { return 1000; }, function (t) { var u = t % 0.7; return u < 0.38 ? edge(u, 0.38, 0.01, 0.02) : 0; }, [1, 0, 0.2]);
    } },
    { id: 'spring', make: function (sr) {
      var d = 1.3;
      return tone(sr, d, function (t) { return 210 + 170 * t + (150 * Math.exp(-1.6 * t)) * Math.sin(TAU * 7 * t); },
        function (t) { return edge(t, d, 0.005, 0.15) * Math.exp(-1.5 * t); }, [1, 0.6, 0.45, 0.25, 0.15]);
    } },
    { id: 'cow', src: 'sounds/cow.mp3', make: function (sr) {
      var d = 1.9;
      return voice(sr, { dur: d, f0: function (t) { return 118 + 48 * Math.sin(Math.PI * Math.pow(t / d, 0.8)); },
        amp: function (t) { return edge(t, d, 0.25, 0.4); },
        formants: function (t) { var a = Math.min(1, t / 0.5); return [250 + 260 * a, 700 + 250 * a, 2300]; } });
    } },
    { id: 'rooster', src: 'sounds/rooster.mp3', make: function (sr) {
      return voice(sr, { dur: 2.1, breath: 0.15, f0: function (t) {
        return t < 0.22 ? 520 : t < 0.5 ? 640 : t < 1.4 ? 760 + 260 * Math.sin(Math.PI * (t - 0.5) / 0.9) : 720 - 420 * (t - 1.4) / 0.7; },
        amp: notes([[0, 0.18], [0.26, 0.2], [0.52, 0.86], [1.42, 0.66]], 0.03, 0.06),
        formants: function (t) { return t < 0.5 ? [500, 1300, 2700] : t < 1.4 ? [850, 1700, 2900] : [600, 1100, 2700]; } });
    } },
    { id: 'duck', src: 'sounds/duck.mp3', make: function (sr) {
      return voice(sr, { dur: 1.5, breath: 0.35, f0: function (t) { return 290 - 260 * (t % 0.38); },
        amp: function (t) { return edge(t % 0.38, 0.25, 0.02, 0.08) * (1 - 0.35 * t / 1.5); },
        formants: function (t) { return [900 - 700 * (t % 0.38), 1500, 2500]; } });
    } },
    { id: 'frog', src: 'sounds/frog.mp3', make: function (sr) {
      return voice(sr, { dur: 1.7, breath: 0.3, f0: function (t) { return 105 + 70 * (t % 0.95) / 0.7; },
        amp: function (t) { return edge(t % 0.95, 0.7, 0.04, 0.06) * (0.55 + 0.45 * Math.sin(TAU * 26 * t)); },
        formants: function () { return [650, 1250, 2300]; } });
    } },
    { id: 'owl', make: function (sr) {
      return tone(sr, 2.3, function (t) { return t < 0.6 ? 390 : t < 1.2 ? 415 : 400 - 45 * (t - 1.2); },
        notes([[0, 0.4], [0.68, 0.16], [0.92, 0.18], [1.28, 0.95]], 0.05, 0.12), [1, 0.12, 0.05]);
    } },
    { id: 'cuckoo', make: function (sr) {
      return tone(sr, 2.1, function (t) { return t % 1.1 < 0.36 ? 700 : 555; },
        function (t) { return notes([[0, 0.24], [0.38, 0.42]], 0.02, 0.1)(t % 1.1); }, [1, 0.15, 0.08]);
    } },
    { id: 'train', src: 'sounds/train.mp3', make: function (sr) {
      return tone(sr, 2.6, function (t) { return 470 + 60 * Math.min(1, (t < 1.5 ? t : t < 2 ? t - 1.55 : t - 2.05) / 0.12); },
        notes([[0, 1.4], [1.55, 0.35], [2.05, 0.5]], 0.06, 0.08), [1, 0.7, 0.55, 0.3, 0.2]);
    } },
    { id: 'alarm', make: function (sr) {
      return tone(sr, 1.75, function () { return 2000; }, function (t) { var u = t % 0.95; return u < 0.56 ? edge(u % 0.14, 0.085, 0.004, 0.008) : 0; }, [1, 0, 0.25]);
    } },
    { id: 'police', make: function (sr) {
      var d = 3;
      return tone(sr, d, function (t) { return 620 * Math.pow(2, 1.05 * Math.sin(Math.PI * (t % 1.5) / 1.5)); },
        function (t) { return edge(t, d, 0.05, 0.1); }, [1, 0.5, 0.35, 0.2]);
    } },
    { id: 'falling', make: function (sr) {
      var d = 1.9;
      return tone(sr, d, function (t) { return 1300 * Math.pow(2, -1.5 * t / d); }, function (t) { return edge(t, d, 0.04, 0.15); }, [1, 0.12]);
    } },
    { id: 'snore', make: function (sr) {
      return voice(sr, { dur: 2.5, breath: 0.9, f0: function (t) { return t < 1.2 ? 75 + 25 * t : 420 - 130 * (t - 1.3); },
        amp: function (t) { return t < 1.2 ? edge(t, 1.2, 0.2, 0.1) * (0.5 + 0.5 * Math.sin(TAU * 21 * t)) : 0.35 * edge(t - 1.35, 1.1, 0.15, 0.4); },
        formants: function (t) { return t < 1.2 ? [500, 1100, 2100] : [350, 2100, 3000]; } });
    } },
    { id: 'motorbike', make: function (sr) {
      return voice(sr, { dur: 2.6, breath: 0.4, f0: function (t) { var u = t < 1.7 ? t % 0.85 / 0.85 : (t - 1.7) / 0.9, g = Math.floor(Math.min(t, 1.8) / 0.85); return (62 + 12 * g) * Math.pow(2, 1.1 * u); },
        amp: function (t) { return edge(t, 2.6, 0.08, 0.2) * (t % 0.85 < 0.06 && t < 1.8 ? 0.4 : 1); },
        formants: function () { return [320, 900, 2200]; } });
    } },
    { id: 'kitten', src: 'sounds/kitten.mp3' },
    { id: 'donkey', src: 'sounds/donkey.mp3' },
    { id: 'trainhorn', src: 'sounds/trainhorn.mp3' },
    { id: 'door', src: 'sounds/door.mp3' },
    // ---------- 經典搞笑音效（各語言都用，老闆 12/28：學不出來才好玩） ----------
    { id: 'wilhelm', src: 'sounds/wilhelm.mp3' },
    { id: 'crazy', src: 'sounds/crazy.mp3' },
    { id: 'woah', src: 'sounds/woah.mp3' },
    { id: 'weird', src: 'sounds/weird.mp3' },
    { id: 'giggle', src: 'sounds/giggle.mp3' },
    { id: 'toon', src: 'sounds/toon.mp3' },
    { id: 'oops', src: 'sounds/oops.mp3' },
    { id: 'wow', src: 'sounds/wow.mp3' },
    { id: 'eggcat', src: 'sounds/eggcat.mp3' },
    { id: 'happycat', src: 'sounds/happycat.mp3' },
    { id: 'fart', src: 'sounds/fart.mp3' },
    { id: 'partyhorn', src: 'sounds/partyhorn.mp3' },
    { id: 'catfight', src: 'sounds/catfight.mp3' },
    { id: 'hiss', src: 'sounds/hiss.mp3' },
    { id: 'boing', src: 'sounds/boing.mp3', noisy: true }, // 音高晃得太快、只有 0.3 秒，比音調不準
    // ---------- 華語地區的迷因題 ----------
    // 台灣的垃圾車音樂。曲子都過了著作權保護期（貝多芬 1827、巴達捷夫斯卡 1861 過世），聲音自己做，不能錄真的垃圾車
    { id: 'elise', langs: ['zh-TW'], make: function (sr) {
      return tune(sr, 440, 0.19, [[7, 1], [6, 1], [7, 1], [6, 1], [7, 1], [2, 1], [5, 1], [3, 1], [0, 3.5]]);
    } },
    { id: 'maiden', langs: ['zh-TW'], make: function (sr) {
      return tune(sr, 311, 0.15, [[0, 1], [5, 1], [9, 1], [12, 1], [17, 1], [21, 4.5], [19, 1.5], [19, 2.25], [17, 0.75], [17, 1], [16, 1], [14, 1], [14, 4]]);
    } },
    { id: 'fail', src: 'sounds/fail.mp3', make: function (sr) {
      var amp = notes([[0, 0.36], [0.42, 0.36], [0.84, 0.36], [1.26, 1.2]], 0.05, 0.08);
      return voice(sr, { dur: 2.5, breath: 0.03, f0: function (t) { return t < 0.4 ? 294 : t < 0.82 ? 277 : t < 1.24 ? 262 : (247 - 22 * (t - 1.26)) * (1 + 0.025 * Math.sin(TAU * 6 * t)); },
        amp: amp, formants: function (t) { var u = t < 1.26 ? (t % 0.42) / 0.36 : (t - 1.26) / 1.2, a = Math.sin(Math.PI * Math.min(1, u * 1.2)); return [350 + 500 * a, 900 + 600 * a, 2300]; } });
    } },
    { id: 'drama', src: 'sounds/drama.mp3', make: function (sr) {
      return tone(sr, 2.3, function (t) { return t < 0.32 ? 220 : t < 0.66 ? 175 : 156; },
        function (t) { return t < 0.68 ? notes([[0, 0.24], [0.34, 0.24]], 0.01, 0.08)(t) : edge(t - 0.68, 1.62, 0.01, 0.5) * (0.85 + 0.15 * Math.sin(TAU * 9 * t)); }, [1, 0.9, 0.7, 0.6, 0.4, 0.3, 0.2]);
    } },
    { id: 'crow', src: 'sounds/crow.mp3' },
    { id: 'chicken', src: 'sounds/chicken.mp3' },
    { id: 'villain', src: 'sounds/villain.mp3' },
    { id: 'babu', src: 'sounds/babu.mp3' },
  ];
  root.MimicSounds = { LIST: LIST, voice: voice, notes: notes, tone: tone, edge: edge };
})(typeof window === 'undefined' ? globalThis : window);
