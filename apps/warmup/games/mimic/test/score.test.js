// 評分：學對的要比學錯題、亂錄的高；沒出聲不給分。聲音用合成的人聲，跑起來約 2 秒
import test from 'node:test';
import assert from 'node:assert/strict';
import '../app/sounds.js';
import '../app/score.js';

const { LIST: ALL, voice, edge, notes } = globalThis.MimicSounds, sr = 32000, T = Math.PI * 2;
const V = (dur, f0, amp, formants = () => [600, 1300, 2500]) => voice(sr, { dur, f0, amp, formants, breath: 0.1 });
// 只測合成的題目（真實錄音的檔案在這裡讀不到）
const LIST = ALL.filter((q) => q.make);
// 每題兩個人學：低沉的和高的，長度、共鳴都跟原音不同
const hum = (k, len, beat, list) => {
  let at = 0; const all = list.map(([n, b]) => { const s = [at, n]; at += b * beat * len; return s; });
  const f = t => { const i = Math.max(0, all.findLastIndex(([a]) => t >= a)), p = all[Math.max(0, i - 1)][1]; return p + (all[i][1] - p) * Math.min(1, (t - all[i][0]) / .04); };
  return V(at, t => k * 180 * 2 ** (f(t) / 12), t => edge(t, at, .04, .15), t => [Math.max(450, k * 180 * 2 ** (f(t) / 12)), 1500, 2500]); // 唱高音時嘴巴會張開
};
const human = (k, len) => ({
  cat: V(1.0 * len, t => k * (170 + 95 * Math.sin(Math.PI * Math.min(1, t / len) ** 0.8)), t => edge(t, len, .1, .3), t => [350 + 450 * Math.sin(Math.PI * Math.min(1, t / len)), 2100 - 900 * t / len, 2700]),
  goat: V(1.4 * len, t => k * (190 - 15 * t) * (1 + .05 * Math.sin(T * 6.5 * t)), t => edge(t, 1.4 * len, .06, .2) * (.7 + .3 * Math.sin(T * 6.5 * t)), () => [600, 1700, 2500]),
  mosquito: V(2.2 * len, t => k * (210 + 28 * Math.sin(T * .55 * t / len)), t => edge(t, 2.2 * len, .15, .3), () => [300, 2200, 3000]),
  ambulance: V(2.5 * len, t => k * (Math.floor(t / (.625 * len)) % 2 ? 165 : 210), t => edge(t, 2.5 * len, .05, .1), t => Math.floor(t / (.625 * len)) % 2 ? [350, 800, 2400] : [320, 2100, 2900]),
  microwave: V(1.9 * len, () => k * 260, t => { const u = t % (.7 * len); return u < .36 * len ? edge(u, .36 * len, .03, .05) : 0; }, () => [300, 2200, 3000]),
  spring: V(1.2 * len, t => k * (130 + 60 * t + 45 * Math.exp(-1.5 * t) * Math.sin(T * 6 * t)), t => edge(t, 1.2 * len, .01, .2) * Math.exp(-1.3 * t), () => [500, 1000, 2400]),
  cow: V(1.8 * len, t => k * (120 + 32 * Math.sin(Math.PI * t / (1.8 * len))), t => edge(t, 1.8 * len, .2, .3), t => [300 + 200 * Math.min(1, t / .4), 850, 2400]),
  rooster: V(2.1 * len, u => { const t = u / len; return k * (t < .22 ? 190 : t < .5 ? 225 : t < 1.4 ? 265 + 80 * Math.sin(Math.PI * (t - .5) / .9) : 250 - 120 * (t - 1.4) / .7); }, u => notes([[0, .18], [.27, .19], [.53, .84], [1.44, .6]], .04, .06)(u / len), u => u / len < .5 ? [350, 900, 2500] : u / len < 1.4 ? [500, 1000, 2500] : [350, 800, 2500]),
  duck: V(1.5 * len, t => k * (190 - 120 * (t / len % .38)), t => edge(t / len % .38, .26, .03, .08), () => [800, 1500, 2500]),
  frog: V(1.7 * len, t => k * (100 + 50 * (t / len % .95)), t => edge(t / len % .95, .68, .05, .08) * (.75 + .25 * Math.sin(T * 24 * t)), () => [650, 1100, 2400]),
  owl: V(2.3 * len, t => k * (t / len < .6 ? 175 : t / len < 1.2 ? 185 : 178 - 14 * (t / len - 1.2)), t => notes([[0, .4], [.67, .17], [.93, .18], [1.3, .9]], .05, .1)(t / len), () => [320, 750, 2400]),
  cuckoo: V(2.1 * len, t => k * (t / len % 1.1 < .36 ? 215 : 172), t => notes([[0, .25], [.38, .4]], .03, .1)(t / len % 1.1), () => [320, 750, 2400]),
  train: V(2.6 * len, () => k * 200, t => notes([[0, 1.38], [1.56, .34], [2.06, .48]], .06, .08)(t / len), () => [320, 800, 2400]),
  alarm: V(1.75 * len, () => k * 280, t => { const u = t / len % .95; return u < .56 ? edge(u % .14, .09, .015, .02) : 0; }, () => [300, 2200, 3000]),
  police: V(3 * len, t => k * 150 * 2 ** (.85 * Math.sin(Math.PI * (t / len % 1.5) / 1.5)), t => edge(t, 3 * len, .06, .15), () => [350, 900, 2500]),
  falling: V(1.9 * len, t => k * 330 * 2 ** (-1.5 * t / (1.9 * len)), t => edge(t, 1.9 * len, .06, .2), () => [320, 1500, 2700]),
  snore: V(2.5 * len, u => { const t = u / len; return k * (t < 1.2 ? 80 + 15 * t : 260 - 60 * (t - 1.3)); }, u => { const t = u / len; return t < 1.2 ? edge(t, 1.2, .2, .1) * (.6 + .4 * Math.sin(T * 20 * u)) : .35 * edge(t - 1.35, 1.1, .15, .4); }, u => u / len < 1.2 ? [500, 1200, 2300] : [320, 1900, 2800]),
  // 旋律題：照著哼，每個音之間滑過去
  elise: hum(k, len, .19, [[7, 1], [6, 1], [7, 1], [6, 1], [7, 1], [2, 1], [5, 1], [3, 1], [0, 3.2]]),
  maiden: hum(k * .75, len, .15, [[0, 1], [5, 1], [9, 1], [12, 1], [17, 1], [21, 4.5], [19, 3.75], [17, 1.75], [16, 1], [14, 4.6]]),
  fail: V(2.5 * len, u => { const t = u / len; return k * (t < .4 ? 200 : t < .82 ? 189 : t < 1.24 ? 178 : 168 - 12 * (t - 1.26)); }, u => notes([[0, .35], [.43, .35], [.85, .35], [1.27, 1.1]], .05, .08)(u / len), () => [500, 1100, 2400]),
  drama: V(2.3 * len, u => { const t = u / len; return k * (t < .32 ? 200 : t < .66 ? 160 : 145); }, u => notes([[0, .25], [.34, .26], [.7, 1.5]], .02, .1)(u / len), () => [500, 1000, 2400]),
  motorbike: V(2.6 * len, u => { const t = u / len, v = t < 1.7 ? t % .85 / .85 : (t - 1.7) / .9; return k * 95 * 2 ** (.85 * v); }, u => edge(u, 2.6 * len, .08, .2) * (u / len % .85 < .07 && u / len < 1.8 ? .4 : 1), () => [330, 1000, 2400]),
});
let s = 99; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
const syl = Array.from({ length: 14 }, () => [140 + 90 * rnd(), 300 + 500 * rnd(), 900 + 1300 * rnd(), .5 + .5 * rnd()]);
const at = t => syl[Math.min(13, Math.floor(t / .19))];
const other = {
  '講話': V(2.4, t => at(t)[0] * (1 - .3 * (t % .19)), t => at(t)[3] * edge(t % .19, .19, .03, .06), t => [at(t)[1], at(t)[2], 2500]),
  '一直啊': V(1.5, () => 180, t => edge(t, 1.5, .05, .1), () => [750, 1200, 2500]),
  '雜音': Float32Array.from({ length: sr * 1.5 }, () => rnd() * .3 - .15),
  '沒出聲': Float32Array.from({ length: sr * 2 }, () => rnd() * .004 - .002),
};
const rows = { '低聲音的人': human(.8, 1.12), '高聲音的人': human(1.7, .9) };
const { score } = globalThis.MimicScore;
// 像不像：節奏、音調、音色，不含長度。比「學錯題」時用：長度照百分比扣，剛好一樣長的別題可能贏過短了 10% 的對的題
const like = (r) => r.raw - (r.noisy ? .2 : .12) * r.parts.length;

for (const q of LIST) {
  test(q.id, () => {
    const ref = q.make(sr);
    assert.equal(score(ref, ref, sr).total, 100);
    for (const [who, set] of Object.entries(rows)) {
      const own = score(ref, set[q.id], sr).total;
      assert.ok(own >= 55, `${who}學對了只有 ${own} 分`);
      const right = like(score(ref, set[q.id], sr));
      for (const other of LIST) {
        if (other.id === q.id) continue;
        const wrong = like(score(ref, set[other.id], sr));
        assert.ok(wrong < right, `${who}學成${other.id}（${wrong}）不該贏過學對的（${right}）`);
      }
      for (const [name, x] of Object.entries(other)) {
        const r = score(ref, x, sr);
        if (name === '沒出聲') assert.equal(r.ok, false);
        else assert.ok(r.total < own, `${name}（${r.total}）不該贏過學對的（${own}）`);
      }
    }
  });
}

// 老闆 12/28 的例子：微波爐「嗶、嗶、嗶」學成一條長音，音高都對也不能高分
test('停頓沒有停', () => {
  const ref = LIST.find((q) => q.id === 'microwave').make(sr);
  const human = (amp) => V(1.9, () => 260, amp, () => [300, 2200, 3000]);
  const whole = score(ref, human((t) => edge(t, 1.9, .03, .05) * (.7 + .3 * Math.cos(T * t / .7))), sr).total;
  const right = score(ref, rows['低聲音的人'].microwave, sr).total;
  assert.ok(whole <= 60, `連成一條還有 ${whole} 分`);
  assert.ok(right >= 80, `有停的只有 ${right} 分`);
});

// 哈氣這種沒有高低音的聲音：不比音調，有沒有用到喉嚨都要公平；一直「嗚」不能贏
test('沒有高低音的題目', () => {
  const air = (dur, amp, f) => { const x = V(dur, () => 90, amp, () => f); let n = 7; const nz = Float32Array.from(x, () => (n = n * 16807 % 2147483647) / 1073741823.5 - 1); return nz.map((v, i) => v * amp(i / sr) * .5); };
  const two = (k) => (t) => notes([[0, .3], [.45, .5]], .02, .1)(t / k);
  const ref = air(1, two(1), [2500, 3500, 4500]);
  const breath = score(ref, air(1.1, two(1.1), []), sr), throat = score(ref, V(1.1, () => 200, two(1.1), () => [1200, 2600, 3800]), sr);
  const flat = score(ref, V(1, () => 180, t => edge(t, 1, .05, .1)), sr);
  assert.equal(breath.noisy, true);
  assert.equal(breath.parts.pitch, null);
  assert.ok(breath.total >= 80 && throat.total >= 55, `學對的只有 ${breath.total}、${throat.total} 分`);
  assert.ok(flat.total < throat.total, `一直嗚（${flat.total}）贏過學對的（${throat.total}）`);
});

// 老闆 12/31：長度用百分比，走向都對也不能超過它
test('長度照百分比', () => {
  const up = (sec) => V(sec, t => 200 + 150 * t / sec, t => edge(t, sec, .02, .02));
  for (const [sec, want] of [[1, 50], [2, 100], [4, 50], [1.6, 80]]) {
    const r = score(up(2), up(sec), sr);
    assert.ok(Math.abs(r.parts.length * 100 - want) <= 3, `${sec} 秒的長度是 ${r.parts.length}`);
    assert.ok(r.total <= Math.round(r.parts.length * 100), `${sec} 秒總分 ${r.total}`);
  }
});

// 停頓長短差一點點，節奏不能突然掉下去；完全沒停還是要重扣
test('短停頓沒有斷崖', () => {
  const two = (gap) => V(1 + gap, () => 200, t => notes([[0, .5], [.5 + gap, .5]], .01, .01)(t));
  const rhythm = (mine) => score(two(.1), two(mine), sr).parts.rhythm;
  const got = [.05, .06, .07, .08, .1, .13].map(rhythm);
  got.forEach((v) => assert.ok(v >= .7, `節奏 ${got.map((x) => x.toFixed(2))}`));
  assert.ok(rhythm(0) <= .5, `沒停還有 ${rhythm(0)}`);
});

// 烏薩奇那題（2026-12-31）：原音結尾混到背景音樂的低音，學得像的人音調也拿 0 分
test('原音結尾混到一小段低音，不拖垮音調', () => {
  const tune = (tail) => {
    const x = new Float32Array(Math.floor(2.5 * 32000)); let ph = 0;
    for (let i = 0; i < x.length; i += 1) {
      const t = i / x.length, low = tail && t > 0.94;
      ph += 6.2832 * (low ? 110 : 500 * 2 ** (Math.sin(t * 9) * 0.5)) / 32000;
      x[i] = 0.3 * (Math.sin(ph) + 0.4 * Math.sin(2 * ph));
    }
    return x;
  };
  const r = globalThis.MimicScore.score(tune(true), tune(false), 32000, 32000);
  assert.ok(r.parts.pitch > 0.8, `音調只有 ${r.parts.pitch}`);
});

// 老闆 2027-01-01：音色太容易高分，學錯聲音也有六成多；但警車這種人聲發不出來的，認真學不能是 0 分
test('音色：學錯的不能高，難的題目不會變 0', () => {
  const tone = (id, who, as) => score(LIST.find((q) => q.id === id).make(sr), rows[who][as], sr).parts.tone;
  for (const who of Object.keys(rows)) for (const id of ['police', 'ambulance', 'mosquito']) if (LIST.some((q) => q.id === id)) assert.ok(tone(id, who, id) > .03, `${who} ${id}`);
  const wrong = LIST.flatMap((q) => LIST.filter((o) => o.id !== q.id).map((o) => tone(q.id, '低聲音的人', o.id))).sort((a, b) => a - b);
  assert.ok(wrong[wrong.length >> 1] < .5, `學錯的中位數 ${wrong[wrong.length >> 1]}`);
});
