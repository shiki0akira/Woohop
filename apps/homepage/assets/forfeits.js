/*
 * 懲罰扭蛋機 Leader.forfeits（2026-12-25）：轉把手一圈掉蛋 → 每顆點兩下敲開 → 「做什麼」＋「怎麼做」。
 * 桌遊助手 tools/forfeits/ 和遊戲結束的懲罰（game.js 的 Leader.penalty）共用。要先載入 game.js，樣式在 forfeits.css。
 *
 *   Leader.forfeits(rootEl, { data: FORFEITS[lang], onDraw({ level, special }), onLand, sound, inGame })  回傳 { reset() }
 *       onLand 看到結果時；sound 回傳 true／false 的函式（沒給就一律有聲）；inGame 時最後的按鈕寫「再轉一次」
 *
 * 題庫與所有文字都在 src/forfeit-bank.mjs。
 */
(() => {
  'use strict';

  const COLOR = { easy: '#4FB59A', fun: '#FFC628', hard: '#EE7B6A', how: '#7489E6', gold: '#FFD84A', special: '#F3A4FB' };
  const LEVEL_TAG = { easy: 'mint', fun: 'yellow', hard: 'coral' };
  const CHANCE = { gold: 0.08, drag: 0.12, all: 0.08 }; // 特殊蛋的機率，剩下的是一般
  const NEED = 360, TICK = 24, HITS = 2;                // 轉幾度掉蛋、幾度喀一聲、敲幾下開
  const INK = '#22222c';

  const STAR = c => `<path d="M80 34l12 28 30 3-23 20 7 30-26-16-26 16 7-30-23-20 30-3z" fill="${c}"/>`;
  const INSIDE = {
    act: STAR(COLOR.fun),
    // 桿子先描一層深色粗線、再疊有顏色的線：深色模式下深色描邊會融進背景，音符本身還是看得到
    how: `<path d="M60 104V50l46-10v54" fill="none" stroke-width="20"/><circle cx="48" cy="106" r="17" fill="${COLOR.how}"/><circle cx="94" cy="96" r="17" fill="${COLOR.how}"/><path d="M60 104V50l46-10v54" fill="none" stroke="${COLOR.how}" stroke-width="10"/>`,
    special: STAR(COLOR.special),
    gold: `<path d="M44 58l18 16 18-30 18 30 18-16-8 48H52z" fill="${COLOR.gold}"/>`,
  };
  const eggSvg = (color, kind) => `<svg viewBox="0 0 160 160" aria-hidden="true"><g stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
    <g class="fc-inside">${INSIDE[kind]}</g>
    <g class="fc-body"><g class="fc-bottom"><path d="M18 80h124a62 62 0 0 1-124 0z" fill="${color}"/></g>
    <g class="fc-top"><path d="M18 80a62 62 0 0 1 124 0z" fill="#fff"/><path d="M42 58a42 42 0 0 1 20-18" fill="none" stroke="#dfe6fb" stroke-width="8"/><path class="fc-crack" d="M80 80l-9-15 11-11M71 65l-17 4M108 80l-6-17 12-10" fill="none" opacity="0"/></g></g></g></svg>`;

  const R = 21; // 玻璃罩裡的蛋
  const ballSvg = c => `<circle r="${R - 2}" fill="${c}"/><path d="M${2 - R} 0a${R - 2} ${R - 2} 0 0 1 ${2 * (R - 2)} 0z" fill="#fff"/>`;

  const SHELL = `
    <div class="fc-view" data-view="machine">
      <p class="fc-hint" data-el="hint"></p>
      <svg class="fc-machine" data-el="machine" viewBox="0 0 320 440">
        <g data-el="shaker" stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
          <circle cx="160" cy="128" r="116" fill="#eaf0ff"/>
          <g data-el="balls"></g>
          <path d="M82 72a94 94 0 0 1 44-32" fill="none" stroke="#fff" stroke-width="10"/>
          <path d="M126 14h68l-7-12h-54z" fill="#EE7B6A"/>
          <path d="M56 214h208l14 178a10 10 0 0 1-10 10H52a10 10 0 0 1-10-10z" fill="#EE7B6A"/>
          <path d="M50 214h220v22H50z" fill="#FFC628"/>
          <path d="M112 402v-22a18 18 0 0 1 18-18h60a18 18 0 0 1 18 18v22z" fill="#3a3a48"/>
          <path d="M34 402h252v18a8 8 0 0 1-8 8H42a8 8 0 0 1-8-8z" fill="#7489E6"/>
        </g>
        <g class="fc-arrow" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M112 272a56 56 0 0 1 86-10"/><path d="M201 245v19h-19"/>
        </g>
        <g class="fc-knob" data-el="knob" tabindex="0" role="button">
          <circle cx="160" cy="300" r="66" fill="transparent"/>
          <circle class="fc-knob-ring" data-el="ring" cx="160" cy="300" r="42" fill="#fff" stroke="${INK}" stroke-width="4"/>
          <g data-el="bar"><rect x="112" y="287" width="96" height="26" rx="13" fill="#FFC628" stroke="${INK}" stroke-width="4"/><circle cx="194" cy="300" r="4" fill="${INK}"/></g>
        </g>
        <g data-el="out"></g>
      </svg>
      <button class="btn btn-ghost btn-sm" data-el="auto" type="button"></button>
    </div>
    <div class="fc-view" data-view="eggs" hidden>
      <p class="fc-hint" data-el="eggHint"></p>
      <div class="fc-eggs" data-el="eggs"></div>
    </div>
    <div class="fc-view" data-view="result" hidden>
      <div class="fc-result" data-el="result"></div>
      <div class="fc-actions">
        <button class="btn btn-lg btn-solid" data-el="next" type="button"></button>
        <button class="btn btn-secondary" data-el="swap" type="button"></button>
      </div>
    </div>
    <p class="fc-sr" data-el="live" aria-live="polite"></p>`;

  function forfeits(rootEl, opts) {
    const { acts, hows, ui } = opts.data;
    const ACTS = Object.entries(acts).flatMap(([level, list]) => list.map(text => ({ level, text })));
    const root = document.createElement('div');
    root.className = 'fc';
    root.innerHTML = SHELL;
    rootEl.appendChild(root);
    const el = {};
    root.querySelectorAll('[data-el]').forEach(n => { el[n.dataset.el] = n; });
    const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);
    const make = (tag, cls, text) => {
      const n = document.createElement(tag);
      n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    const view = name => root.querySelectorAll('[data-view]').forEach(v => { v.hidden = v.dataset.view !== name; });

    // 換畫面時把焦點帶到下一顆按鈕，只在用鍵盤操作時做：iPhone 上用程式給焦點會畫出外框（老闆 12/25 回報）
    let byKey = false;
    root.addEventListener('keydown', () => { byKey = true; }, true);
    root.addEventListener('pointerdown', () => { byKey = false; }, true);
    const focus = n => { if (byKey) n.focus({ preventScroll: true }); };

    const last = {};
    const pick = (key, list) => { // 不連續抽到同一個
      let i;
      do { i = Math.floor(Math.random() * list.length); } while (list.length > 1 && i === last[key]);
      last[key] = i;
      return list[i];
    };
    const drawSpecial = () => {
      let r = Math.random();
      for (const k in CHANCE) if ((r -= CHANCE[k]) < 0) return k;
      return null;
    };

    // ---------- 聲音與震動 ----------
    let ac = null;
    const audio = () => {
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        if (ac.state === 'suspended') ac.resume();
        return ac;
      } catch (e) { return null; }
    };
    // iPhone 靜音鍵：切回頁面時丟掉重建（原因見 game.js 的 onAudioReset）
    window.Leader.onAudioReset(() => { window.Leader.closeAudio(ac); ac = null; });
    const tone = (freq, dur, { type = 'triangle', vol = 0.08, at = 0, to = freq } = {}) => {
      if (opts.sound && !opts.sound()) return;
      const c = audio();
      if (!c) return;
      const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + dur);
    };
    const buzz = ms => { if (navigator.vibrate) navigator.vibrate(ms); };
    const sfx = {
      tick: () => { tone(240 + Math.random() * 60, 0.04, { type: 'square', vol: 0.06 }); buzz(8); },
      drop: at => { tone(300, 0.14, { vol: 0.25, to: 90, at }); tone(220, 0.1, { vol: 0.14, to: 110, at: at + 0.2 }); },
      hit: n => { tone(420 + n * 160, 0.09, { vol: 0.2, to: 260 + n * 120 }); buzz(15); },
      open: () => { [523, 784].forEach((f, i) => tone(f, 0.16, { vol: 0.16, at: i * 0.07 })); buzz(30); },
      special: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.24, { vol: 0.18, at: i * 0.1 })),
    };

    // ---------- 玻璃罩裡的蛋：圓形碰撞，轉把手時被攪動 ----------
    const DOME = { x: 160, y: 128, r: 110 - R }, FLOOR = 208 - R;
    const palette = [COLOR.easy, COLOR.fun, COLOR.hard, COLOR.special, COLOR.how];
    const balls = Array.from({ length: 13 }, (_, i) => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.innerHTML = ballSvg(palette[i % palette.length]);
      g.setAttribute('stroke-width', '3');
      el.balls.appendChild(g);
      return { g, x: 100 + (i % 4) * 40, y: 60 + Math.floor(i / 4) * 40, vx: 0, vy: 0, a: Math.random() * 360 };
    });
    const physics = () => {
      let energy = 0;
      for (const b of balls) { b.vy += 0.42; b.vx *= 0.985; b.vy *= 0.985; b.x += b.vx; b.y += b.vy; }
      for (let k = 0; k < 5; k++) {
        for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
          const a = balls[i], b = balls[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, o = 2 * R - d;
          if (o <= 0) continue;
          const nx = dx / d, ny = dy / d, rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          a.x -= nx * o / 2; a.y -= ny * o / 2; b.x += nx * o / 2; b.y += ny * o / 2;
          if (rel < 0) { const p = rel * 0.6; a.vx += p * nx; a.vy += p * ny; b.vx -= p * nx; b.vy -= p * ny; }
        }
        for (const b of balls) {
          const dx = b.x - DOME.x, dy = b.y - DOME.y, d = Math.hypot(dx, dy);
          if (d > DOME.r) {
            const nx = dx / d, ny = dy / d, v = b.vx * nx + b.vy * ny;
            b.x = DOME.x + nx * DOME.r; b.y = DOME.y + ny * DOME.r;
            if (v > 0) { b.vx -= 1.4 * v * nx; b.vy -= 1.4 * v * ny; }
          }
          if (b.y > FLOOR) { b.y = FLOOR; if (b.vy > 0) b.vy *= -0.3; b.vx *= 0.9; }
        }
      }
      for (const b of balls) { b.a += b.vx * 2.4; energy += b.vx * b.vx + b.vy * b.vy; }
      return energy;
    };
    const paintBalls = () => balls.forEach(b => b.g.setAttribute('transform', `translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${b.a.toFixed(0)})`));
    // 固定每秒 60 步：120Hz 的手機蛋才不會掉得兩倍快
    let raf = 0, quiet = 0, clock = 0;
    const frame = t => {
      if (!clock || t - clock > 100) clock = t - 17;
      while (t - clock >= 16) { clock += 1000 / 60; quiet = physics() < 6 ? quiet + 1 : 0; }
      paintBalls();
      raf = quiet > 40 ? 0 : requestAnimationFrame(frame); // 停穩了就不再算
    };
    const stir = f => {
      for (const b of balls) { b.vx += (Math.random() - 0.5) * f; b.vy -= Math.random() * f * 0.8; }
      quiet = 0;
      if (!raf) { clock = 0; raf = requestAnimationFrame(frame); }
    };
    for (let i = 0; i < 150; i++) physics(); // 先算到落定，一進來就是堆好的
    paintBalls();

    // ---------- 轉把手 ----------
    let state = 'ready', angle = 0, total = 0, tickAt = 0, grab = null, auto = 0, now = null, wait = 0;
    const turn = d => { // 只能順時針；倒轉不算
      if (state !== 'ready' || d <= 0) return;
      angle += d;
      total += d;
      el.bar.setAttribute('transform', `rotate(${angle.toFixed(1)} 160 300)`);
      el.machine.classList.add('is-turned');
      if (total - tickAt >= TICK) { tickAt = total; sfx.tick(); stir(5.5); }
      if (total > NEED * 0.55) el.hint.textContent = ui.almost;
      if (total >= NEED) release();
    };
    const angleOf = e => {
      const r = el.ring.getBoundingClientRect();
      return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI;
    };
    el.knob.addEventListener('pointerdown', e => {
      if (state !== 'ready') return;
      e.preventDefault();
      el.knob.setPointerCapture(e.pointerId);
      grab = angleOf(e);
      audio();
    });
    el.knob.addEventListener('pointermove', e => {
      if (grab === null) return;
      const a = angleOf(e), d = ((a - grab + 540) % 360) - 180;
      grab = a;
      turn(Math.min(d, 60));
    });
    ['pointerup', 'pointercancel'].forEach(n => el.knob.addEventListener(n, () => { grab = null; }));
    const autoTurn = () => {
      if (state !== 'ready' || auto) return;
      audio();
      auto = setInterval(() => { turn(9); if (state !== 'ready') { clearInterval(auto); auto = 0; } }, 30);
    };
    el.auto.addEventListener('click', autoTurn);
    el.knob.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); autoTurn(); } });

    // ---------- 掉蛋 ----------
    const release = () => {
      state = 'drop';
      grab = null;
      const special = drawSpecial();
      now = { special, act: pick('act', ACTS), how: pick('how', hows) };
      const eggs = special === 'gold' ? [['gold', COLOR.gold]]
        : [['act', COLOR[now.act.level]], ['how', COLOR.how]].concat(special ? [['special', COLOR.special]] : []);
      el.hint.textContent = special === 'gold' ? ui.goldDrop : special ? ui.extra : fill(ui.dropped, { level: ui.levels[now.act.level] });
      el.shaker.classList.add('fc-shake');
      stir(11);
      el.out.innerHTML = eggs.map(([, c], i) => `<g transform="translate(${160 + (i - (eggs.length - 1) / 2) * 50} 402)"><g class="fc-drop" style="animation-delay:${0.25 + i * 0.35}s" stroke="${INK}" stroke-width="4" stroke-linejoin="round">${ballSvg(c)}</g></g>`).join('');
      eggs.forEach((_, i) => sfx.drop(0.4 + i * 0.35));
      wait = setTimeout(() => showEggs(eggs), 1500 + eggs.length * 350);
      if (opts.onDraw) opts.onDraw({ level: now.act.level, special });
    };

    // ---------- 敲蛋 ----------
    const showEggs = eggs => {
      state = 'eggs';
      view('eggs');
      el.eggs.textContent = '';
      el.eggs.classList.toggle('is-three', eggs.length === 3);
      let left = eggs.length;
      eggs.forEach(([kind, color]) => {
        const b = make('button', 'fc-egg');
        b.type = 'button';
        b.innerHTML = eggSvg(color, kind);
        b.appendChild(make('b', '', ui.eggs[kind]));
        const status = b.appendChild(make('small', '', fill(ui.left, { n: HITS })));
        let n = 0;
        b.addEventListener('click', () => {
          if (n >= HITS) return;
          n += 1;
          sfx.hit(n);
          b.classList.remove('hit');
          void b.offsetWidth; // 重播一次晃動
          b.classList.add('hit');
          b.querySelector('.fc-crack').setAttribute('opacity', '1');
          status.textContent = n < HITS ? fill(ui.left, { n: HITS - n }) : ui.opened;
          if (n < HITS) return;
          b.classList.add('open');
          sfx.open();
          left -= 1;
          if (!left) wait = setTimeout(showResult, 750);
        });
        el.eggs.appendChild(b);
      });
      focus(el.eggs.firstChild); // 上一個畫面藏起來了，鍵盤才接得下去
    };

    // ---------- 結果 ----------
    const clause = (cls, text) => {
      const p = make('p', cls);
      text.split(/(?<=[，、])/).forEach(part => p.appendChild(make('span', '', part)));
      return p;
    };
    const renderResult = () => {
      const gold = now.special === 'gold';
      const s = now.special && ui.special[now.special];
      const c = gold ? 'yellow' : LEVEL_TAG[now.act.level];
      const tag = make('span', 'fc-tag', gold ? s[0] : ui.levels[now.act.level]);
      ['face', 'edge', 'text'].forEach(k => tag.style.setProperty(`--tag-${k}`, `var(--${c}-${k})`));
      const box = el.result;
      box.textContent = '';
      box.appendChild(tag);
      if (gold) {
        box.appendChild(make('p', 'fc-do', s[1]));
        box.appendChild(make('p', 'fc-special', s[2]));
      } else {
        box.appendChild(clause('fc-do', now.act.text));
        box.appendChild(make('p', 'fc-plus', '＋')).setAttribute('aria-hidden', 'true');
        box.appendChild(clause('fc-how', now.how));
        if (s) {
          const p = box.appendChild(make('p', 'fc-special', s[1]));
          p.appendChild(document.createElement('br'));
          p.appendChild(document.createTextNode(s[2]));
        }
      }
      box.style.animation = 'none';
      void box.offsetWidth; // 重播一次彈出
      box.style.animation = '';
      el.live.textContent = [...(gold ? [] : [now.act.text, now.how]), ...(s ? [s[1], s[2]] : [])].join(' ');
    };
    const showResult = () => {
      state = 'result';
      view('result');
      renderResult();
      if (now.special) sfx.special();
      el.next.textContent = opts.inGame ? ui.again : now.special === 'gold' ? ui.nextGold : ui.next;
      el.swap.hidden = now.special === 'gold';
      focus(el.next);
      if (opts.onLand) opts.onLand();
    };
    el.swap.addEventListener('click', () => { now.how = pick('how', hows); sfx.open(); renderResult(); });

    const reset = () => {
      // 遊戲可能在掉蛋、敲蛋的途中就開始下一局
      clearTimeout(wait);
      clearInterval(auto);
      auto = 0;
      grab = null;
      if ((state === 'drop' || state === 'eggs') && opts.onLand) opts.onLand();
      state = 'ready';
      total = tickAt = 0;
      el.out.textContent = '';
      el.live.textContent = '';
      el.shaker.classList.remove('fc-shake');
      el.machine.classList.remove('is-turned');
      el.hint.textContent = ui.start;
      view('machine');
    };
    el.next.addEventListener('click', () => { reset(); focus(el.knob); });

    el.machine.setAttribute('aria-label', ui.machine);
    el.knob.setAttribute('aria-label', ui.knob);
    el.auto.textContent = ui.auto;
    el.eggHint.textContent = ui.hit;
    el.swap.textContent = ui.swap;
    reset();
    return { reset };
  }

  window.Leader.forfeits = forfeits;
})();
