/*
 * 聲音模仿的評分：score(原音, 模仿, 取樣率) → { ok, total, parts }
 * 全在手機裡算，不用 AI、不上傳。比三件事：節奏（大小聲的起伏）、音調（高低走向，不管整體高幾度，
 * 男生女生小孩才公平）、音色（聲音的形狀），再看長度差多少。
 */
(function (root) {
  'use strict';
  var SR = 16000, WIN = 1024, HOP = 200, N = 100, BAND = 12, MELS = 22, CEPS = 9;

  function resample(x, from) {
    var n = Math.floor(x.length * SR / from), out = new Float32Array(n), step = from / SR;
    for (var i = 0; i < n; i += 1) {
      var a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step)), s = 0, c = 0;
      for (var j = a; j < b && j < x.length; j += 1) { s += x[j]; c += 1; }
      out[i] = c ? s / c : 0;
    }
    return out;
  }
  var HANN = new Float32Array(WIN);
  for (var h = 0; h < WIN; h += 1) HANN[h] = 0.5 - 0.5 * Math.cos(2 * Math.PI * h / WIN);

  // 三角函數先算好，手機上才快
  var COS = new Float32Array(WIN / 2), SIN = new Float32Array(WIN / 2);
  for (h = 0; h < WIN / 2; h += 1) { COS[h] = Math.cos(2 * Math.PI * h / WIN); SIN[h] = -Math.sin(2 * Math.PI * h / WIN); }

  function fftPower(frame) {
    var re = Float32Array.from(frame), im = new Float32Array(WIN), i, j, len;
    for (i = 1, j = 0; i < WIN; i += 1) {
      var bit = WIN >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
      if (i < j) { var tmp = re[i]; re[i] = re[j]; re[j] = tmp; }
    }
    for (len = 2; len <= WIN; len <<= 1) {
      for (i = 0; i < WIN; i += len) for (var k = 0; k < len / 2; k += 1) {
        var tw = k * (WIN / len), c = COS[tw], s = SIN[tw], q = i + k + len / 2;
        var xr = re[q] * c - im[q] * s, xi = re[q] * s + im[q] * c;
        re[q] = re[i + k] - xr; im[q] = im[i + k] - xi; re[i + k] += xr; im[i + k] += xi;
      }
    }
    var p = new Float32Array(WIN / 2);
    for (i = 0; i < WIN / 2; i += 1) p[i] = re[i] * re[i] + im[i] * im[i];
    return p;
  }
  var mel = function (f) { return 2595 * Math.log10(1 + f / 700); };
  var inv = function (m) { return 700 * (Math.pow(10, m / 2595) - 1); };
  var EDGES = [];
  for (var e = 0; e < MELS + 2; e += 1) EDGES.push(inv(mel(120) + (mel(7000) - mel(120)) * e / (MELS + 1)) * WIN / SR);

  function cepstrum(frame) {
    var p = fftPower(frame), logs = [], out = [], m, c;
    for (m = 1; m <= MELS; m += 1) {
      var s = 0;
      for (var b = Math.floor(EDGES[m - 1]); b <= EDGES[m + 1] && b < p.length; b += 1) {
        var w = b < EDGES[m] ? (b - EDGES[m - 1]) / (EDGES[m] - EDGES[m - 1]) : (EDGES[m + 1] - b) / (EDGES[m + 1] - EDGES[m]);
        if (w > 0) s += w * p[b];
      }
      logs.push(s);
    }
    // 門檻跟著這一格最大的頻帶走，環境雜音才不會左右結果
    var top = Math.max.apply(null, logs) * 3e-3 + 1e-12;
    logs = logs.map(function (v) { return Math.log(v + top); });
    for (c = 1; c < CEPS; c += 1) {
      var d = 0; for (m = 0; m < MELS; m += 1) d += logs[m] * Math.cos(Math.PI * c * (m + 0.5) / MELS);
      out.push(d * 2 / MELS);
    }
    return out;
  }

  // YIN 找音高；找不到（氣音、雜音）回 0
  function pitch(x, at) {
    var W = 512, min = 10, max = 230, run = 0, d = new Float32Array(max + 2), best = 0;
    if (at + W + max + 2 > x.length) at = Math.max(0, x.length - W - max - 2);
    if (x.length < W + max + 2) return 0;
    d[0] = 1;
    for (var lag = 1; lag <= max + 1; lag += 1) {
      var s = 0;
      for (var i = 0; i < W; i += 1) { var v = x[at + i] - x[at + i + lag]; s += v * v; }
      run += s; d[lag] = run ? s * lag / run : 1;
    }
    // 高音、變化快的聲音谷底不會很深，門檻跟著這一格最深的谷走；取第一個夠深的，才不會低八度
    var low = 1;
    for (lag = min; lag <= max; lag += 1) low = Math.min(low, d[lag]);
    if (low > 0.38) return 0;
    var th = Math.max(0.15, low * 1.35);
    for (lag = min; lag <= max; lag += 1) if (d[lag] < th) { while (lag < max && d[lag + 1] < d[lag]) lag += 1; best = lag; break; }
    if (!best) return 0;
    var a = d[best - 1], b = d[best], c = d[best + 1], den = a - 2 * b + c;
    return SR / (best + (den ? 0.5 * (a - c) / den : 0));
  }

  function features(raw, rate) {
    var x = resample(raw, rate), rms = [], i, f, frames = Math.max(1, Math.floor(x.length / HOP)), peak = 0;
    for (f = 0; f < frames; f += 1) {
      var s = 0; for (i = 0; i < HOP * 2; i += 1) { var v = x[f * HOP + i] || 0; s += v * v; }
      rms.push(Math.sqrt(s / (HOP * 2))); peak = Math.max(peak, rms[f]);
    }
    // 底噪抓最安靜的一成；太小聲、或跟底噪差不多就當作沒錄到
    var floor = rms.slice().sort(function (p, q) { return p - q; })[Math.floor(frames * 0.1)];
    var gate = Math.max(peak * 0.06, Math.min(floor * 2, peak * 0.1));
    var a = 0, b = frames - 1;
    while (a < b && rms[a] < gate) a += 1;
    while (b > a && rms[b] < gate) b -= 1;
    var len = b - a + 1, env = [], semi = [], ceps = [], voiced = [];
    for (i = 0; i < N; i += 1) {
      f = a + Math.min(len - 1, Math.floor(i * len / N));
      var db = 20 * Math.log10((rms[f] + 1e-9) / (peak + 1e-9)), loud = rms[f] >= gate;
      env.push(Math.max(0, 1 + db / 30));
      var start = Math.max(0, f * HOP - WIN / 2 + HOP), fr = new Float32Array(WIN);
      for (var j = 0; j < WIN; j += 1) fr[j] = (x[start + j] || 0) * HANN[j];
      ceps.push(loud ? cepstrum(fr) : null);
      var hz = loud ? pitch(x, f * HOP) : 0, st = hz ? 12 * Math.log2(hz / 100) : null;
      semi.push(st); if (st !== null) voiced.push(st);
    }
    var heard = voiced.length;
    semi = tidy(semi);
    voiced = semi.filter(function (v) { return v !== null; });
    // 用平均當基準：救護車這種兩個音交替的，中位數會忽高忽低
    var mid = voiced.length ? voiced.reduce(function (p, q) { return p + q; }, 0) / voiced.length : 0;
    // 有聲音的地方，幾成抓得到音高；太少就是哈氣、放屁這種沒有高低的聲音
    var on = sounding(env).filter(Boolean).length / N;
    return { noisy: heard / N < 0.38 * on, clear: heard / N > 0.6 * on, peak: peak, from: a * HOP / SR, sec: len * HOP / SR, env: env, ceps: ceps, voiced: voiced.length / N,
      semi: semi.map(function (v) { return v === null ? null : v - mid; }) };
  }

  /*
   * 抓錯的音高拿掉（低八度、抓到背景音樂）：很短、又跳離前後 7 個半音以上的一小段。
   * 烏薩奇那題的頭尾被抓成低兩個八度，學得像的人音調也拿 0 分（2026-12-31）。
   * 拿掉太多就不是抓錯，是聲音本來就這樣（打呼），整個不動。
   */
  function tidy(semi) {
    var at = [], out = semi.slice(), gone = 0;
    semi.forEach(function (x, i) { if (x !== null) at.push(i); });
    var v = at.map(function (i) { return semi[i]; }).sort(function (p, q) { return p - q; }), mid = v[v.length >> 1];
    if (v.length < 10) return semi;
    // 中間抓不到的空格跳過去看，只有真的跳很遠才切段
    for (var s0 = 0, j = 1; j <= at.length; j += 1) if (j === at.length || Math.abs(semi[at[j]] - semi[at[j - 1]]) > 7) {
      var far = Math.abs(semi[at[s0]] - mid), len = j - s0;
      if ((len <= 3 && far > 7) || (len < 10 && far > 14)) { for (var i = s0; i < j; i += 1) out[at[i]] = null; gone += len; }
      s0 = j;
    }
    return gone > v.length * 0.25 ? semi : out;
  }

  function dEnv(A, B, i, j) { return Math.abs(A.env[i] - B.env[j]); }
  function dPitch(A, B, i, j) {
    var p = A.semi[i], q = B.semi[j];
    if (p === null && q === null) return 0;
    // 原音有聲音、只是抓不到音高（旁邊有音樂、沙啞），不知道對不對就不扣，回 -1 不算進平均
    if (p === null && A.clear && A.env[i] >= 0.15) return -1;
    if (p === null || q === null) return 5;
    return Math.min(9, Math.abs(p - q));
  }
  function dTone(A, B, i, j) {
    var p = A.ceps[i], q = B.ceps[j];
    if (!p && !q) return 0;
    if (!p || !q) return 3;
    var s = 0; for (var c = 0; c < p.length; c += 1) s += (p[c] - q[c]) * (p[c] - q[c]);
    return Math.min(4, Math.sqrt(s));
  }

  // 容許一點快慢誤差的對齊，沿著最好的那條路算三種差距的平均
  function align(A, B) {
    var D = [], from = [], i, j;
    for (i = 0; i < N; i += 1) {
      D.push(new Float32Array(N).fill(Infinity)); from.push(new Int8Array(N));
      for (j = Math.max(0, i - BAND); j <= Math.min(N - 1, i + BAND); j += 1) {
        var c = dEnv(A, B, i, j) * 2 + Math.max(0, dPitch(A, B, i, j)) / 6 + dTone(A, B, i, j) / 4;
        if (!i && !j) { D[i][j] = c; continue; }
        var x = i && j ? D[i - 1][j - 1] : Infinity, y = i ? D[i - 1][j] + 0.15 : Infinity, z = j ? D[i][j - 1] + 0.15 : Infinity;
        var m = Math.min(x, y, z); D[i][j] = m + c; from[i][j] = m === x ? 0 : m === y ? 1 : 2;
      }
    }
    var e = 0, p = 0, t = 0, n = 0, pn = 0, dp;
    for (i = j = N - 1; ;) {
      dp = dPitch(A, B, i, j); if (dp >= 0) { p += dp; pn += 1; }
      e += dEnv(A, B, i, j); t += dTone(A, B, i, j); n += 1;
      if (!i && !j) break;
      var w = from[i][j]; if (w !== 2) i -= 1; if (w !== 1) j -= 1;
    }
    return { env: e / n, pitch: pn ? p / pn : 0, tone: t / n };
  }
  // 哪些地方有聲音：太短的停頓、太短的碎音不算（公布的線 stage.js 也用這個，看到的斷點才會跟分數一致）
  function sounding(env) {
    var on = env.map(function (v) { return v >= 0.15; });
    [[false, 5], [true, 5]].forEach(function (k) {
      for (var s0 = 0, j = 1; j <= N; j += 1) if (j === N || on[j] !== on[s0]) {
        if (on[s0] === k[0] && j - s0 < k[1]) for (var q = s0; q < j; q += 1) on[q] = !k[0];
        s0 = j;
      }
    });
    return on;
  }
  /*
   * 停頓對不對：一邊有停、另一邊在附近沒跟著停的，算漏掉。
   * 停得不夠久照比例算、很短的停頓扣得輕：以前差 0.01 秒，節奏就從 100 掉到 15（2026-12-31）。回傳 { miss: 漏掉幾成的停頓, len: 漏掉的長度佔全長多少 }。
   * 對齊（align）容許快慢，會把沒停的地方繞過去，所以要另外算（2026-12-28 老闆：嗶嗶嗶連成一條線還拿 90 分）
   */
  function pauses(A, B) {
    var a = sounding(A.env), b = sounding(B.env), all = 0, miss = 0, len = 0;
    [[a, b, B.env], [b, a, A.env]].forEach(function (p) {
      for (var s0 = 0, j = 1; j <= N; j += 1) if (j === N || p[0][j] !== p[0][s0]) {
        if (!p[0][s0]) {
          var quiet = 0;
          for (var q = Math.max(0, s0 - 8); q < Math.min(N, j + 8); q += 1) if (!p[1][q] || p[2][q] < 0.15) quiet += 1; // 太短的停頓 sounding 會接起來，這裡要算進去
          all += 1;
          var lost = Math.max(0, 1 - quiet / ((j - s0) * 0.35)) * Math.min(1, (j - s0 - 3) / 5);
          miss += lost; len += lost * (j - s0) / N;
        }
        s0 = j;
      }
    });
    return { miss: all ? miss / all : 0, len: len };
  }
  function lin(d, good, bad) { return Math.max(0, Math.min(1, (bad - d) / (bad - good))); }

  // 同一段原音整回合會比很多次，特徵算一次就記著
  var cache = new WeakMap();
  function cached(x, rate) {
    if (!cache.has(x)) cache.set(x, features(x, rate));
    return cache.get(x);
  }

  /*
   * noisy：題目沒有高低音（哈氣貓、放屁），不比音調，只比節奏、音色、長度。沒給就自己判斷；sounds.js 可以指定。
   * 比了反而不公平：認真學的人多少有音高，跟「沒有」一比就全錯，只剩 30 幾分（2026-12-28）
   */
  function score(ref, mine, rate, refRate, noisy) {
    var B = cached(mine, rate);
    if (B.peak < 0.006 || B.sec < 0.12) return { ok: false };
    var A = cached(ref, refRate || rate), d = align(A, B), ratio = Math.min(A.sec, B.sec) / Math.max(A.sec, B.sec);
    var parts = { rhythm: lin(d.env, 0.05, 0.34), pitch: lin(d.pitch, 0.4, 4.2), tone: Math.pow(lin(d.tone, 0.8, 4.4), 1.7), length: ratio };
    // 音色的次方：學錯別的聲音本來也有 64 分，往下壓到一半以下；0 分的門檻不動，警車、蚊子這種人聲發不出來的才不會又變 0（2027-01-01）
    var gap = pauses(A, B);
    parts.rhythm *= 1 - 0.85 * gap.miss;
    parts.pitch *= 1 - Math.min(1, 1.2 * gap.len);
    if (noisy === undefined) noisy = A.noisy;
    if (noisy) parts.pitch = null;
    // 圖上的線只畫音調，所以音調占最多，分數才會接近眼睛看到的（2026-12-28 老闆同意）
    var raw = noisy ? 0.5 * parts.rhythm + 0.3 * parts.tone + 0.2 * parts.length : 0.27 * parts.rhythm + 0.45 * parts.pitch + 0.16 * parts.tone + 0.12 * parts.length;
    // 長度是百分比（老闆 12/31：原音 60 秒、只錄 30 秒就是 50），總分也不會超過它。
    // 只算進 12% 的話，走向學對、長度差一倍還有 95 分以上
    // 其他三項全對才碰得到上限，不然長度一樣的人會卡在同分，分不出誰比較像
    var share = noisy ? 0.2 : 0.12, rest = (raw - share * ratio) / (1 - share);
    var total = Math.min(ratio * (0.8 + 0.2 * rest), Math.max(0, (raw - 0.2) / 0.72));
    return { ok: true, total: Math.round(100 * total), raw: raw, noisy: noisy, parts: parts, dist: d, ref: A, mine: B };
  }
  root.MimicScore = { score: score, features: features, sounding: sounding };
})(typeof window === 'undefined' ? globalThis : window);
