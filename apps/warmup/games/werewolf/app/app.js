/*
 * 狼人殺主持人助手（2026-12-15，老闆 12/11 提、12/15 定規則；先只做 zh-TW）。
 * 跟阿瓦隆語音主持一樣是「桌遊助手」：找遊戲和桌遊助手兩邊都放。只用一支手機：
 *   setup 開場（人數、狼數可微調、暱稱）→ rules 說明規則 → deal 傳手機按住看角色
 *   → ready 手機交回主持人、看全部角色 → play 夜晚與白天（旁白卡）→ end 結果＋9:16 回顧卡
 *   不用步驟頭（Leader.lead）：旁白已經在帶，老闆 12/15 說不用這些導覽
 * 旁白是預錄的 Edge 曉臻人聲（public/audio/{lang}/{id}.mp3，voice.mjs 產生）。老闆 12/15：
 *   要等人動作的段落（狼人殺人、女巫用藥、預言家查驗、獵人開槍、發言、投票、遺言）念完就停，
 *   主持人點完選項、按「繼續」才往下；不用動作的句子念完自動接下一句。頂欄喇叭關掉＝只看台詞，每句都按繼續。
 * 規則：6～12 人經典配置、女巫只有第一晚能自救且同一晚不能兩瓶都用、獵人被毒死不能開槍、屠邊、不做警長；
 *   第一晚死的人和被投出去的人有遺言。
 * 返回鍵：開場直接離開；說明規則回開場；看角色、主持中先確認；結果直接回開場。
 */
(function () {
  'use strict';

  const S = window.WEREWOLF.T;
  const BASE = window.WEREWOLF.base;
  const lang = window.WEREWOLF.lang;
  const W = window.Woohop;
  const Leader = window.Leader;
  const AUDIO_BASE = `${BASE}/audio/${lang}/`;
  const track = (name, params) => { if (typeof gtag === 'function') gtag('event', name, params || {}); };

  // 經典配置：人數 → 狼數；6 人沒有獵人，7 人以上預言家、女巫、獵人都有
  const CLASSIC = { 6: 2, 7: 2, 8: 3, 9: 3, 10: 3, 11: 4, 12: 4 };
  const godsFor = (n) => (n >= 7 ? ['seer', 'witch', 'hunter'] : ['seer', 'witch']);
  const GODS = ['seer', 'witch', 'hunter'];

  const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (k in v ? v[k] : ''));
  const make = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // 每次進來都是預設值（不記上次玩過的，全站規則）
  const setup = { n: 9, wolves: CLASSIC[9], names: [], king: false }; // 狼王預設關閉（老闆 12/15）
  const maxWolves = (n) => n - godsFor(n).length - 1; // 至少留一個平民
  let game = null;
  let runId = 0; // 換畫面或提前結束時加一，舊的流程就不再往下跑
  let screen = 'setup';
  let gameNumber = 0;
  let wakeLock = null;

  const nameOf = (p) => (p.name ? `${fill(S.seatName, { n: p.seat })} ${p.name}` : fill(S.seatName, { n: p.seat }));
  const roleName = (r) => S.roles[r][0];
  const isWolf = (p) => p.role === 'wolf' || p.role === 'wolfKing';
  const SHOOTERS = ['hunter', 'wolfKing']; // 出局時能開槍的角色
  const alive = () => game.players.filter((p) => !p.out);
  const byRole = (r) => game.players.find((p) => p.role === r);

  const $ = (id) => document.getElementById(id);
  const views = { setup: $('view-setup'), rules: $('view-rules'), deal: $('view-deal'), ready: $('view-ready'), play: $('view-play'), end: $('view-end') };
  const el = {
    playersValue: $('players-value'), playersLess: $('players-less'), playersMore: $('players-more'),
    wolvesValue: $('wolves-value'), wolvesLess: $('wolves-less'), wolvesMore: $('wolves-more'),
    comp: $('comp'), advToggle: $('adv-toggle'), advPanel: $('adv-panel'), nameList: $('name-list'),
    start: $('start'), ruleCards: $('rule-cards'), rulesNext: $('rules-next'),
    dealProgress: $('deal-progress'), dealName: $('deal-name'), roleCard: $('role-card'),
    kingInput: $('king-input'), kingHint: $('king-hint'), roleArt: $('role-art'), roleName: $('role-name'), roleDesc: $('role-desc'), roleMates: $('role-mates'), dealNext: $('deal-next'),
    readyRoles: $('ready-roles'), startNight: $('start-night'),
    rolesToggle: $('roles-toggle'), playRoles: $('play-roles'), endEarly: $('end-early'),
    winBanner: $('win-banner'), winTitle: $('win-title'), cards: $('cards'),
    again: $('again'), changePlayers: $('change-players'),
    endModal: $('end-modal'), endCancel: $('end-cancel'), endGood: $('end-good'), endWolf: $('end-wolf'),
    leaveModal: $('leave-modal'), leaveCancel: $('leave-cancel'), leaveConfirm: $('leave-confirm'),
  };
  // 主持畫面上會變的幾塊（step() 每一步換掉）
  const ui = { title: $('phase'), sayText: $('say-text'), replay: $('replay'), hint: $('say-hint'), action: $('action'), next: $('flow-next'), logList: $('log-list') };

  // ---------- 頂欄的喇叭：旁白語音開關（關掉就只看台詞），記在這台手機 ----------
  const SETTINGS_KEY = 'woohop-werewolf-settings';
  const settings = { voice: true };
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (saved && typeof saved.voice === 'boolean') settings.voice = saved.voice;
  } catch (e) { /* 無痕模式：照樣能玩 */ }
  const voiceButton = $('game-music');
  const syncVoice = () => {
    if (voiceButton) voiceButton.setAttribute('aria-pressed', String(settings.voice));
    ui.replay.hidden = !settings.voice;
  };
  window.toggleMusic = () => {
    settings.voice = !settings.voice;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ voice: settings.voice })); } catch (e) { /* 同上 */ }
    if (!settings.voice) stopAudio();
    else unlockAudio();
    syncVoice();
  };
  // 舊程式用 setup.voice，這裡接到頂欄開關
  Object.defineProperty(setup, 'voice', { get: () => settings.voice });

  // ================= 開場 =================
  function renderSetup() {
    setup.wolves = Math.max(1, Math.min(maxWolves(setup.n), setup.wolves));
    el.playersValue.textContent = setup.n;
    el.wolvesValue.textContent = setup.wolves;
    el.playersLess.disabled = setup.n <= 6;
    el.playersMore.disabled = setup.n >= 12;
    el.wolvesLess.disabled = setup.wolves <= 1;
    el.wolvesMore.disabled = setup.wolves >= maxWolves(setup.n);
    const gods = godsFor(setup.n);
    el.comp.textContent = '';
    const chip = (cls, label, count) => {
      const c = make('span', 'ww-chip ' + cls);
      c.appendChild(make('b', '', label));
      if (count != null) c.appendChild(make('span', '', '×' + count));
      el.comp.appendChild(c);
    };
    if (setup.king) {
      if (setup.wolves > 1) chip('is-wolf', roleName('wolf'), setup.wolves - 1);
      chip('is-wolf', roleName('wolfKing'));
    } else chip('is-wolf', roleName('wolf'), setup.wolves);
    el.kingHint.hidden = !setup.king;
    gods.forEach((g) => chip('is-god', roleName(g)));
    chip('is-good', roleName('villager'), setup.n - setup.wolves - gods.length);
    // 暱稱欄位跟著人數增減，已填的保留
    while (el.nameList.children.length < setup.n) {
      const i = el.nameList.children.length;
      const li = document.createElement('li');
      const input = make('input', 'input');
      input.type = 'text';
      input.maxLength = 8;
      input.autocomplete = 'off';
      input.placeholder = fill(S.seatName, { n: i + 1 });
      input.value = setup.names[i] || '';
      input.setAttribute('aria-label', fill(S.seatName, { n: i + 1 }));
      input.addEventListener('input', () => { setup.names[i] = input.value.trim(); });
      li.appendChild(input);
      el.nameList.appendChild(li);
    }
    while (el.nameList.children.length > setup.n) el.nameList.lastChild.remove();
  }

  function newGame() {
    const gods = godsFor(setup.n);
    const roles = shuffle([
      ...(setup.king ? ['wolfKing', ...Array(setup.wolves - 1).fill('wolf')] : Array(setup.wolves).fill('wolf')),
      ...gods,
      ...Array(setup.n - setup.wolves - gods.length).fill('villager'),
    ]);
    game = {
      players: roles.map((role, i) => ({ seat: i + 1, name: setup.names[i] || '', role, out: false, outAt: null, cause: null })),
      night: 0, day: 0,
      potion: { save: true, poison: true },
      log: [], // { when: 'night'|'day', n, type, target, by, result }
      winner: null,
      dealIndex: 0,
    };
  }
  function startGame() {
    gameNumber += 1;
    newGame();
    // 在按下去的這一下解鎖音檔（手機的自動播放限制）
    if (settings.voice) unlockAudio();
    track('werewolf_game_started', { game_number: gameNumber, players: setup.n, wolves: setup.wolves });
    showScreen('deal');
  }

  // ================= 發牌：傳手機、按住看角色 =================
  let peeked = false;
  function renderDeal() {
    const p = game.players[game.dealIndex];
    peeked = false;
    closeCard();
    el.dealProgress.textContent = fill(S.dealProgress, { n: game.dealIndex + 1, total: game.players.length });
    el.dealName.textContent = fill(S.dealTurn, { name: nameOf(p) });
    el.roleCard.classList.toggle('is-wolf', isWolf(p));
    el.roleCard.classList.toggle('is-god', GODS.includes(p.role)); // 神職綠底（老闆 12/15）
    el.roleName.textContent = roleName(p.role);
    el.roleArt.innerHTML = ROLE_ART[p.role]();
    el.roleDesc.textContent = S.roles[p.role][1];
    // 狼人看得到同伴
    const mates = isWolf(p) ? game.players.filter((q) => isWolf(q) && q !== p).map(nameOf) : [];
    el.roleMates.textContent = mates.length ? fill(S.wolfMates, { names: mates.join('、') }) : '';
    el.dealNext.textContent = S.peekFirst;
    el.dealNext.disabled = true;
  }
  function openCard() {
    el.roleCard.classList.add('is-open');
    try { window.getSelection().removeAllRanges(); } catch (e) { /* 舊瀏覽器 */ }
    if (peeked) return;
    peeked = true;
    const last = game.dealIndex >= game.players.length - 1;
    el.dealNext.textContent = last ? S.passHost : fill(S.passNext, { name: nameOf(game.players[game.dealIndex + 1]) });
    el.dealNext.disabled = false;
  }
  function closeCard() { el.roleCard.classList.remove('is-open'); }
  function dealNext() {
    if (!peeked) return;
    if (game.dealIndex < game.players.length - 1) {
      game.dealIndex += 1;
      renderDeal();
      window.scrollTo(0, 0);
    } else showScreen('ready');
  }

  // 主持人看的全部角色
  function fillRoles(list) {
    list.textContent = '';
    game.players.forEach((p) => {
      const li = make('li', (isWolf(p) ? 'is-wolf' : GODS.includes(p.role) ? 'is-god' : '') + (p.out ? ' is-out' : ''));
      li.appendChild(make('span', 'ww-roles-name', nameOf(p)));
      li.appendChild(make('span', 'ww-roles-role', roleName(p.role)));
      list.appendChild(li);
    });
  }

  // ================= 旁白 =================
  // 同一個 <audio> 換 src 播：iPhone 只要第一次是點擊時播的，之後自動接下一句也不會被擋
  const audio = new Audio();
  audio.preload = 'auto';
  let audioDone = null;
  function unlockAudio() {
    audio.src = AUDIO_BASE + 'night.mp3';
    audio.muted = true;
    const p = audio.play();
    if (p && p.then) p.then(() => { audio.pause(); audio.muted = false; }).catch(() => { audio.muted = false; });
    else audio.muted = false;
    // 預先抓一遍，夜裡接句子才不會卡
    Object.keys(S.lines).forEach((id) => { const a = new Audio(); a.preload = 'auto'; a.src = AUDIO_BASE + id + '.mp3'; });
  }
  function stopAudio() {
    audio.pause();
    if (audioDone) { const d = audioDone; audioDone = null; d(); }
  }
  // 依序播一串句子；回傳念完的 Promise（只看台詞模式或播放失敗就馬上完成）
  function playLines(ids) {
    stopAudio();
    if (!setup.voice || !ids.length) return Promise.resolve();
    return new Promise((resolve) => {
      let i = 0;
      const finish = () => { audio.onended = audio.onerror = null; audioDone = null; resolve(); };
      audioDone = finish;
      const nextClip = () => {
        if (i >= ids.length) return finish();
        audio.src = AUDIO_BASE + ids[i++] + '.mp3';
        audio.muted = false;
        const p = audio.play();
        if (p && p.catch) p.catch(() => finish());
      };
      audio.onended = nextClip;
      audio.onerror = finish;
      nextClip();
    });
  }
  const seatLines = (players) => players.flatMap((p, i) => (i ? ['and', 'n' + p.seat] : ['n' + p.seat]));
  const textOf = (ids) => ids.map((id) => S.lines[id]).join('');

  // ================= 主持人畫面：一步一步 =================
  function step(opts) {
    const my = runId;
    const { lines = [], kind = 'auto', choices = null, onPick = null } = opts;
    ui.sayText.textContent = opts.text != null ? opts.text : textOf(lines);
    ui.hint.textContent = opts.hint != null ? opts.hint : (kind === 'pick' || kind === 'wait' ? S.waitHint : '');
    ui.action.innerHTML = '';
    ui.next.textContent = opts.nextLabel || S.next;
    let picked;
    let hasPick = false;
    // 旁白還在念的時候「繼續」不能按，免得誤觸一直跳下一步（老闆 12/15）；pick 還要先點選項
    let speaking = false;
    const syncNext = () => { ui.next.disabled = speaking || (kind === 'pick' && !hasPick); };
    const speak = () => {
      speaking = setup.voice && lines.length > 0;
      syncNext();
      return playLines(lines).then(() => { if (my === runId) { speaking = false; syncNext(); } });
    };
    ui.replay.onclick = () => { speak(); };
    return new Promise((resolve) => {
      let done = false;
      let timer = 0;
      const finish = (v) => {
        if (done || my !== runId) return;
        done = true;
        clearTimeout(timer);
        stopAudio();
        resolve(v);
      };
      ui.next.onclick = () => finish(picked);
      syncNext();
      // 今晚被殺的人：大字紅底，女巫用藥時主持人一眼記得是誰（老闆 12/15）
      if (opts.victim) {
        const v = make('div', 'ww-victim');
        v.appendChild(make('span', 'ww-victim-label', S.victimLabel));
        v.appendChild(make('b', 'ww-victim-name', nameOf(opts.victim)));
        ui.action.appendChild(v);
      }
      if (choices) {
        const grid = make('div', 'ww-choices');
        choices.forEach((c) => {
          // 全站的大選項卡（.choice）：右上角圓圈，選了變實心打勾
          const b = make('button', 'choice ww-choice ' + (c.cls || ''));
          b.type = 'button';
          b.appendChild(make('span', 'choice-name', c.label));
          if (c.sub) b.appendChild(make('span', 'choice-sub', c.sub));
          b.disabled = !!c.disabled;
          b.setAttribute('aria-pressed', 'false');
          b.addEventListener('click', () => {
            picked = c.value;
            grid.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
            hasPick = true;
            syncNext();
            if (onPick) onPick(c.value);
          });
          grid.appendChild(b);
        });
        ui.action.appendChild(grid);
      }
      if (opts.extra) ui.action.appendChild(opts.extra);
      speak().then(() => {
        if (done || my !== runId) return;
        if (kind === 'auto' && setup.voice) timer = setTimeout(() => finish(), 900);
        if (kind === 'fake') {
          // 出局的角色：數 4～6 秒假裝在等，大家才猜不出誰出局了
          let s = 4 + Math.floor(Math.random() * 3);
          ui.hint.textContent = fill(S.deadRoleHint, { role: opts.role, s });
          const tick = () => {
            if (done || my !== runId) return;
            if (--s <= 0) return finish();
            ui.hint.textContent = fill(S.deadRoleHint, { role: opts.role, s });
            timer = setTimeout(tick, 1000);
          };
          timer = setTimeout(tick, 1000);
        }
      });
    });
  }

  // 座位選項：活著的人（可以排除某些人），主持人看得到每個人的角色
  const seatChoices = (filter = () => true) => game.players.map((p) => ({
    label: nameOf(p),
    sub: roleName(p.role),
    value: p,
    // 主持人看得到身分：狼人紅底、神職綠底、平民白底（老闆 12/15）
    cls: isWolf(p) ? 'is-wolf' : GODS.includes(p.role) ? 'is-god' : '',
    disabled: p.out || !filter(p),
  }));

  function addLog(entry) {
    game.log.push(entry);
    const li = make('li', '', `${fill(entry.when === 'night' ? S.nightShort : S.dayShort, { n: entry.n })}・${logText(entry)}`);
    ui.logList.appendChild(li);
  }
  function logText(e) {
    const name = e.target ? nameOf(e.target) : '';
    switch (e.type) {
      case 'kill': return e.target ? fill(S.logKill, { name }) : S.logNoKill;
      case 'save': return fill(S.logSave, { name });
      case 'poison': return fill(S.logPoison, { name });
      case 'check': return fill(S.logCheck, { name, result: e.result ? S.seerWolf : S.seerGood });
      case 'shot': return fill(S.logShot, { name, by: nameOf(e.by), role: roleName(e.by.role) });
      case 'vote': return e.target ? fill(S.logVote, { name }) : S.logNoOut;
      default: return '';
    }
  }
  function kill(p, cause) {
    p.out = true;
    p.cause = cause;
    p.outAt = cause === 'vote' || cause === 'shot-day' ? { when: 'day', n: game.day } : { when: 'night', n: game.night };
  }
  // 屠邊：狼全滅好人贏；平民全滅或神職全滅狼贏
  function checkWin() {
    const a = alive();
    if (!a.some(isWolf)) return 'good';
    if (!a.some((p) => p.role === 'villager')) return 'wolf';
    if (!a.some((p) => GODS.includes(p.role))) return 'wolf';
    return null;
  }

  class Stop extends Error {}
  const guardRun = (my) => { if (my !== runId) throw new Stop(); };


  async function run() {
    runId++;
    const my = runId;
    ui.logList.textContent = '';
    showScreen('play');
    try {
      for (;;) {
        await night(my);
        const w = await dawn(my);
        if (w) return await finishGame(w, my);
        const w2 = await day(my);
        if (w2) return await finishGame(w2, my);
      }
    } catch (e) {
      if (!(e instanceof Stop)) throw e;
    }
  }

  async function night(my) {
    game.night++;
    ui.title.textContent = fill(S.nightTitle, { n: game.night });
    ui.title.className = 'ww-phase is-night';
    document.body.classList.add('is-night');
    const t = { kill: null, saved: false, poison: null };
    game.tonight = t;

    await step({ lines: ['night'] }); guardRun(my);

    // 狼人
    const victim = await step({
      lines: [game.night === 1 ? 'wolfOpen1' : 'wolfOpen'],
      kind: 'pick',
      hint: S.wolfPick,
      choices: [...seatChoices(), { label: S.noKill, value: 'none', cls: 'ww-choice-none' }],
    }); guardRun(my);
    t.kill = victim === 'none' ? null : victim;
    addLog({ when: 'night', n: game.night, type: 'kill', target: t.kill });
    await step({ lines: ['wolfClose'] }); guardRun(my);

    // 女巫：解藥、毒藥（出局了照念、假裝等一下）
    const witch = byRole('witch');
    if (witch.out) {
      await step({ lines: ['witchOpen'], kind: 'fake', role: roleName('witch') }); guardRun(my);
      await step({ lines: ['witchPoison'], kind: 'fake', role: roleName('witch') }); guardRun(my);
    } else {
      let canSave = game.potion.save && t.kill;
      let info = '';
      if (!game.potion.save) info = S.witchSaveUsed;
      else if (!t.kill) info = S.witchNoVictim;
      else if (t.kill === witch && game.night > 1) { canSave = false; info = S.witchSelfNo; }
      if (canSave) {
        const v = await step({
          lines: ['witchOpen'], kind: 'pick',
          hint: S.witchSavePick,
          victim: t.kill,
          choices: [{ label: S.save, value: true, cls: 'is-good' }, { label: S.noSave, value: false }],
        }); guardRun(my);
        if (v) {
          t.saved = true;
          game.potion.save = false;
          addLog({ when: 'night', n: game.night, type: 'save', target: t.kill });
        }
      } else {
        await step({ lines: ['witchOpen'], kind: 'wait', hint: info }); guardRun(my);
      }
      if (game.potion.poison && !t.saved) {
        const v = await step({
          lines: ['witchPoison'], kind: 'pick', hint: S.witchPoisonPick,
          choices: [...seatChoices((p) => p !== witch), { label: S.noPoison, value: 'none', cls: 'ww-choice-none' }],
        }); guardRun(my);
        if (v !== 'none') {
          t.poison = v;
          game.potion.poison = false;
          addLog({ when: 'night', n: game.night, type: 'poison', target: v });
        }
      } else {
        await step({ lines: ['witchPoison'], kind: 'wait', hint: t.saved ? S.poisonAfterSave : S.poisonUsed }); guardRun(my);
      }
    }
    await step({ lines: ['witchClose'] }); guardRun(my);

    // 預言家：點了馬上秀結果，再念「他的身份是這個」
    const seer = byRole('seer');
    if (seer.out) {
      await step({ lines: ['seerOpen'], kind: 'fake', role: roleName('seer') }); guardRun(my);
      // 結果那句也要照念，少了這句大家就知道預言家出局了（老闆 2027-01-01 發現）
      await step({ lines: ['seerResult'], kind: 'fake', role: roleName('seer') }); guardRun(my);
    } else {
      // 查驗結果：點了就整個畫面蓋上、只剩結果，手機可以直接拿給預言家看，看不到別人的身分（老闆 12/15）；
      // 收起來之後旁白卡下面留一顆「再給預言家看一次」
      const again = make('button', 'btn btn-secondary btn-block', S.seerShowAgain);
      again.type = 'button';
      again.hidden = true;
      let checked = null;
      again.addEventListener('click', () => { if (checked) showSeerResult(checked); });
      const v = await step({
        lines: ['seerOpen'], kind: 'pick', hint: S.seerPick,
        choices: seatChoices((p) => p !== seer),
        extra: again,
        onPick: (p) => {
          checked = p;
          again.hidden = false;
          showSeerResult(p);
          playLines(['seerResult']);
        },
      }); guardRun(my);
      addLog({ when: 'night', n: game.night, type: 'check', target: v || checked, result: isWolf(v || checked) });
    }
    await step({ lines: ['seerClose'] }); guardRun(my);
  }

  // 天亮：宣布昨晚出局的人、獵人開槍、第一晚的遺言
  async function dawn(my) {
    game.day++;
    document.body.classList.remove('is-night');
    ui.title.textContent = fill(S.dayTitle, { n: game.day });
    ui.title.className = 'ww-phase is-day';
    const t = game.tonight;
    const dead = [];
    if (t.kill && !t.saved) dead.push(t.kill);
    if (t.poison && !dead.includes(t.poison)) dead.push(t.poison);
    dead.sort((a, b) => a.seat - b.seat);
    dead.forEach((p) => kill(p, p === t.poison ? 'poison' : 'wolf'));

    await step({ lines: ['dawn'] }); guardRun(my);
    if (dead.length) {
      await step({
        lines: ['deadIs', ...seatLines(dead)],
        text: S.lines.deadIs + ' ' + dead.map(nameOf).join('、'),
        kind: 'wait', hint: fill(S.deadTonight, { names: dead.map(nameOf).join('、') }),
      }); guardRun(my);
    } else {
      await step({ lines: ['peaceful'], kind: 'wait', hint: S.peaceful }); guardRun(my);
    }
    let w = checkWin();
    if (w) return w;
    for (const p of dead.filter((q) => SHOOTERS.includes(q.role))) {
      w = await hunterShot(p, my);
      if (w) return w;
    }
    if (game.night === 1 && dead.length) {
      await step({ lines: ['lastWords'], kind: 'wait', hint: S.lastWordsHint }); guardRun(my);
    }
    return null;
  }

  // 獵人、狼王出局時開槍（被毒死不能開槍）
  async function hunterShot(hunter, my) {
    const king = hunter.role === 'wolfKing';
    if (hunter.cause === 'poison') {
      await step({ lines: [], text: fill(king ? S.kingPoisoned : S.hunterPoisoned, { name: nameOf(hunter) }), kind: 'wait' }); guardRun(my);
      return null;
    }
    const v = await step({
      lines: [king ? 'king' : 'hunter'], kind: 'pick', hint: fill(king ? S.kingPick : S.hunterPick, { name: nameOf(hunter) }),
      choices: [...seatChoices((p) => p !== hunter), { label: S.noShoot, value: 'none', cls: 'ww-choice-none' }],
    }); guardRun(my);
    if (v === 'none') return null;
    kill(v, 'shot-day');
    addLog({ when: 'day', n: game.day, type: 'shot', target: v, by: hunter });
    const shotLine = king ? 'kingShotIs' : 'shotIs';
    await step({ lines: [shotLine, 'n' + v.seat], text: S.lines[shotLine] + ' ' + nameOf(v), kind: 'wait', hint: S.lastWordsHint }); guardRun(my);
    return checkWin();
  }

  // 白天：發言、投票（只記誰被投出去）
  async function day(my) {
    const timer = speechTimer();
    await step({ lines: ['discuss'], kind: 'wait', hint: S.discussHint, extra: timer.el }).finally(timer.stop); guardRun(my);
    const v = await step({
      lines: ['vote'], kind: 'pick', hint: S.votePick,
      choices: [...seatChoices(), { label: S.noOut, value: 'none', cls: 'ww-choice-none' }],
    }); guardRun(my);
    if (v === 'none') {
      addLog({ when: 'day', n: game.day, type: 'vote', target: null });
      await step({ lines: ['noOut'] }); guardRun(my);
      return null;
    }
    kill(v, 'vote');
    addLog({ when: 'day', n: game.day, type: 'vote', target: v });
    await step({ lines: ['votedIs', 'n' + v.seat], text: S.lines.votedIs + ' ' + nameOf(v) }); guardRun(my);
    let w = checkWin();
    if (w) return w;
    if (SHOOTERS.includes(v.role)) {
      w = await hunterShot(v, my);
      if (w) return w;
    }
    await step({ lines: ['lastWords'], kind: 'wait', hint: S.lastWordsHint }); guardRun(my);
    return null;
  }

  async function finishGame(winner, my) {
    game.winner = winner;
    document.body.classList.remove('is-night');
    await step({ lines: [winner === 'good' ? 'goodWin' : 'wolfWin'], kind: 'wait', hint: '', nextLabel: S.seeCards }); guardRun(my);
    showScreen('end');
  }

  // 提前結束：主持人自己選哪邊贏

  // ---------- 發言計時器（老闆 12/15：桌遊助手的計時器放進來）----------
  // 樣子照抄計時器小工具的倒數（site.css 的 .timer-tiles 一位一個底塊），每人預設 60 秒、±15 秒；
  // 「下一位」＝重新倒數。時間到響三組嗶嗶＋震動。離開這一步就停。
  let beepCtx = null;
  function beepAlarm() {
    try {
      if (!beepCtx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; beepCtx = new AC(); }
      if (beepCtx.state === 'suspended') beepCtx.resume();
      const tone = (freq, offset, dur) => {
        const osc = beepCtx.createOscillator();
        const gain = beepCtx.createGain();
        const t0 = beepCtx.currentTime + offset;
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.35, t0 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain); gain.connect(beepCtx.destination);
        osc.start(t0); osc.stop(t0 + dur + 0.05);
      };
      for (let i = 0; i < 3; i++) { tone(1046.5, i * 0.5, 0.16); tone(1318.5, i * 0.5 + 0.18, 0.2); }
    } catch (e) { /* 沒聲音就算了 */ }
    if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 400]);
  }
  let activeTimer = null; // 提前結束、返回時也要停掉，不然背景會響
  function speechTimer() {
    if (activeTimer) activeTimer.stop();
    let total = 60;
    let left = total * 1000;
    let running = false;
    let startAt = 0;
    let loop = 0;
    let endT = 0;
    const box = make('div', 'ww-timer');
    const tiles = make('div', 'timer-tiles');
    const row = make('div', 'ww-timer-row');
    const less = make('button', 'btn btn-secondary btn-sm', '−15');
    const toggle = make('button', 'btn btn-primary btn-sm ww-timer-go');
    const nextBtn = make('button', 'btn btn-secondary btn-sm', S.timerNext);
    const more = make('button', 'btn btn-secondary btn-sm', '+15');
    // 兩排：上面調時間（−15／+15），下面開始／下一位
    [less, more, toggle, nextBtn].forEach((b) => { b.type = 'button'; row.appendChild(b); });
    less.setAttribute('aria-label', S.timerLess);
    more.setAttribute('aria-label', S.timerMore);
    box.append(make('p', 'ww-timer-label', S.timerLabel), tiles, row);
    const two = (n) => String(n).padStart(2, '0');
    const current = () => (running ? Math.max(0, left - (performance.now() - startAt)) : left);
    const paint = () => {
      const sec = Math.ceil(current() / 1000);
      const text = two(Math.floor(sec / 60)) + ':' + two(sec % 60);
      if (tiles.children.length !== text.length) {
        tiles.textContent = '';
        text.split('').forEach((ch) => tiles.appendChild(make('span', /[0-9]/.test(ch) ? 'timer-digit' : 'timer-sep')));
      }
      text.split('').forEach((ch, i) => { if (tiles.children[i].textContent !== ch) tiles.children[i].textContent = ch; });
      box.classList.toggle('timer-done', current() <= 0);
      toggle.textContent = running ? S.timerPause : current() <= 0 ? S.timerAgain : S.timerStart;
      less.disabled = total <= 15;
      more.disabled = total >= 300;
    };
    const halt = () => { clearInterval(loop); clearTimeout(endT); };
    const finish = () => { halt(); running = false; left = 0; paint(); beepAlarm(); };
    const start = () => {
      if (left <= 0) left = total * 1000;
      running = true;
      startAt = performance.now();
      loop = setInterval(paint, 200);
      endT = setTimeout(finish, left);
      paint();
    };
    const pause = () => { left = current(); halt(); running = false; paint(); };
    const reset = () => { halt(); running = false; left = total * 1000; };
    const setTotal = (sec) => { total = Math.max(15, Math.min(300, sec)); const was = running; reset(); if (was) start(); else paint(); };
    toggle.addEventListener('click', () => (running ? pause() : start()));
    nextBtn.addEventListener('click', () => { reset(); start(); });
    less.addEventListener('click', () => setTotal(total - 15));
    more.addEventListener('click', () => setTotal(total + 15));
    paint();
    activeTimer = { el: box, stop: () => { halt(); running = false; } };
    return activeTimer;
  }

  // 預言家的查驗結果：蓋住整個畫面
  const reveal = make('div', 'ww-reveal');
  reveal.hidden = true;
  reveal.setAttribute('role', 'dialog');
  reveal.setAttribute('aria-modal', 'true');
  document.body.appendChild(reveal);
  function showSeerResult(p) {
    reveal.textContent = '';
    reveal.className = 'ww-reveal ' + (isWolf(p) ? 'is-wolf' : 'is-good');
    reveal.appendChild(make('p', 'ww-reveal-name', nameOf(p)));
    reveal.appendChild(make('span', 'ww-reveal-icon', isWolf(p) ? '👎' : '👍'));
    reveal.appendChild(make('b', 'ww-reveal-result', isWolf(p) ? S.seerWolf : S.seerGood));
    reveal.appendChild(make('p', 'ww-reveal-hint', S.seerShow));
    const close = make('button', 'btn btn-secondary', S.seerHide);
    close.type = 'button';
    close.addEventListener('click', hideSeerResult);
    reveal.appendChild(close);
    reveal.hidden = false;
    close.focus();
  }
  function hideSeerResult() { reveal.hidden = true; }

  // 提前結束：主持人自己選哪一邊贏
  function endEarly() {
    if (typeof el.endModal.showModal === 'function') el.endModal.showModal();
  }
  function endAs(w) {
    if (el.endModal.open) el.endModal.close();
    runId++;
    stopAudio();
    game.winner = w;
    showScreen('end');
  }

  // ================= 結果：回顧卡 =================
  let cardFiles = [];
  function renderEnd() {
    document.body.classList.remove('is-night');
    track('werewolf_game_ended', { game_number: gameNumber, winner: game.winner, nights: game.night, players: game.players.length });
    const wolfWon = game.winner === 'wolf';
    el.winBanner.classList.toggle('is-wolf', wolfWon);
    el.winTitle.textContent = wolfWon ? S.wolfWin : S.goodWin;
    el.cards.textContent = '';
    cardFiles = [];
    // 每張卡右上角兩顆圓鈕：儲存圖片、分享（手機能分享圖片才出現）（老闆 12/15）
    const canShareFiles = !!navigator.canShare;
    drawCards().forEach((canvas, i) => {
      const fig = make('figure', 'ww-card-shot');
      const img = make('img');
      img.alt = `${S.cardsTitle} ${i + 1}`;
      fig.appendChild(img);
      const tools = make('div', 'ww-shot-tools');
      const save = make('a', 'ww-shot-btn');
      save.download = `woohop-werewolf-${i + 1}.png`;
      save.setAttribute('aria-label', S.save1);
      save.title = S.save1;
      save.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m-5-5 5 5 5-5M5 20h14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      save.addEventListener('click', () => track('werewolf_card_saved', { card: i + 1 }));
      tools.appendChild(save);
      if (canShareFiles) {
        const share = make('button', 'ww-shot-btn');
        share.type = 'button';
        share.setAttribute('aria-label', S.shareAll);
        share.title = S.shareAll;
        share.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M6 12v7h12v-7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        share.addEventListener('click', async () => {
          const file = cardFiles[i];
          if (!file || !navigator.canShare({ files: [file] })) return;
          try { await navigator.share({ files: [file] }); track('werewolf_card_shared', { card: i + 1 }); } catch (e) { /* 取消分享 */ }
        });
        tools.appendChild(share);
      }
      fig.appendChild(tools);
      el.cards.appendChild(fig);
      canvas.toBlob((blob) => {
        const url = URL.createObjectURL(blob);
        img.src = url;
        save.href = url;
        cardFiles[i] = new File([blob], save.download, { type: 'image/png' });
      }, 'image/png');
    });
  }


  // ---------- 精彩回顧：從記錄自動挑，最多 5 條 ----------
  function highlights() {
    const H = S.hl, out = [];
    const L = game.log;
    const roleOf = (p) => roleName(p.role);
    L.filter((e) => e.type === 'save').forEach((e) => out.push(fill(H.witchSave, { n: e.n, name: nameOf(e.target) })));
    L.filter((e) => e.type === 'poison').forEach((e) => out.push(isWolf(e.target)
      ? fill(H.witchPoisonWolf, { n: e.n, name: nameOf(e.target) })
      : fill(H.witchPoisonGood, { n: e.n, name: nameOf(e.target), role: roleOf(e.target) })));
    L.filter((e) => e.type === 'shot').forEach((e) => out.push(e.by.role === 'wolfKing'
      ? fill(isWolf(e.target) ? H.kingWolf : H.kingShot, { by: nameOf(e.by), name: nameOf(e.target), role: roleOf(e.target) })
      : isWolf(e.target)
      ? fill(H.hunterWolf, { by: nameOf(e.by), name: nameOf(e.target) })
      : fill(H.hunterGood, { by: nameOf(e.by), name: nameOf(e.target), role: roleOf(e.target) })));
    const found = L.find((e) => e.type === 'check' && e.result);
    if (found) out.push(fill(H.seerFound, { n: found.n, name: nameOf(found.target) }));
    const votes = L.filter((e) => e.type === 'vote' && e.target);
    const wrong = votes.filter((e) => !isWolf(e.target)).length;
    const right = votes.length - wrong;
    if (right >= 2) out.push(fill(H.voteWolves, { count: right }));
    if (wrong >= 2) out.push(fill(H.voteGood, { count: wrong }));
    if (game.winner === 'wolf') {
      const last = alive().filter(isWolf);
      if (last.length === 1) out.push(fill(H.lastWolf, { name: nameOf(last[0]) }));
    }
    const outs = game.players.filter((p) => p.outAt).sort((a, b) => order(a.outAt) - order(b.outAt) || a.seat - b.seat);
    if (outs.length && out.length < 4) out.push(fill(H.firstOut, { name: nameOf(outs[0]), role: roleOf(outs[0]) }));
    return out.slice(0, 5);
  }
  const order = (at) => at.n * 2 + (at.when === 'day' ? 1 : 0);

  // ---------- 畫 9:16 回顧卡（1080×1920） ----------
  // 回顧卡：結果＋每個人的角色＋這局發生了什麼合成一張（老闆 12/15），精彩回顧有東西才多一張
  function drawCards() {
    const font = getComputedStyle(document.body).fontFamily || 'sans-serif';
    const cards = [drawResult(font)];
    const hl = highlights();
    if (hl.length) cards.push(drawHighlights(font, hl));
    return cards;
  }
  const CW = 1080, CH = 1920;
  const C = { bg: '#f4f4f6', ink: '#111113', muted: '#6b6b72', line: '#303a66', wolf: '#fed6ce', wolfEdge: '#69332b', good: '#d0daf9', goodEdge: '#303a66', god: '#ffeec8', godEdge: '#71560c', mint: '#d3f1e6', mintEdge: '#1f5c49', white: '#ffffff' };
  function canvasBase(font, head, total, index) {
    const cv = document.createElement('canvas');
    cv.width = CW; cv.height = CH;
    const g = cv.getContext('2d');
    g.fillStyle = C.bg; g.fillRect(0, 0, CW, CH);
    // 上方：小標＋大標
    g.fillStyle = C.muted;
    g.font = `800 36px ${font}`;
    g.textBaseline = 'top';
    g.fillText(`${S.cardBrand}  ${index}/${total}`, 80, 96);
    g.fillStyle = C.ink;
    g.font = `900 76px ${font}`;
    g.fillText(head, 80, 152);
    // 底部：品牌＋網址
    g.fillStyle = C.ink;
    g.font = `900 44px ${font}`;
    g.fillText('Woohop', 80, CH - 150);
    g.fillStyle = C.muted;
    g.font = `700 34px ${font}`;
    g.fillText(S.cardUrl, 80, CH - 96);
    return { cv, g };
  }
  // 粗描邊＋底部厚邊的卡片（設計系統的 2px 線＋4px 底，按 1080 寬放大）
  function box(g, x, y, w, h, face, edge, r = 28) {
    g.fillStyle = edge;
    roundRect(g, x, y + 8, w, h, r); g.fill();
    g.fillStyle = face;
    roundRect(g, x, y, w, h, r); g.fill();
    g.lineWidth = 4; g.strokeStyle = edge;
    roundRect(g, x, y, w, h, r); g.stroke();
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  // 太長的字縮小到放得下
  function fitText(g, text, maxW, size, weight, font) {
    let s = size;
    do { g.font = `${weight} ${s}px ${font}`; } while (g.measureText(text).width > maxW && --s > 20);
  }
  function wrap(g, text, maxW) {
    const lines = [];
    let cur = '';
    for (const ch of text) {
      if (g.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; } else cur += ch;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  const total = () => (highlights().length ? 2 : 1);

  function drawResult(font) {
    const { cv, g } = canvasBase(font, S.cardResultHead, total(), 1);
    const win = game.winner === 'wolf';
    box(g, 80, 280, CW - 160, 160, win ? C.wolf : C.good, win ? C.wolfEdge : C.goodEdge);
    g.fillStyle = C.ink;
    g.font = `900 72px ${font}`;
    g.textBaseline = 'middle';
    g.fillText(win ? S.wolfWin : S.goodWin, 124, 342);
    g.font = `700 34px ${font}`;
    g.fillStyle = C.muted;
    g.fillText(fill(S.cardMeta, { n: game.players.length, nights: game.night }), 124, 404);
    // 每個人的角色：三欄
    const ps = game.players;
    const cols = 3, gap = 16;
    const rows = Math.ceil(ps.length / cols);
    const top = 490;
    const rowH = 118;
    const colW = (CW - 160 - gap * (cols - 1)) / cols;
    ps.forEach((p, i) => {
      const col = i % cols, r = Math.floor(i / cols);
      const x = 80 + col * (colW + gap), y = top + r * (rowH + gap);
      const wolf = isWolf(p), god = GODS.includes(p.role);
      box(g, x, y, colW, rowH - 8, wolf ? C.wolf : god ? C.mint : C.white, wolf ? C.wolfEdge : god ? C.mintEdge : C.goodEdge, 20);
      g.fillStyle = C.ink;
      g.textBaseline = 'middle';
      fitText(g, nameOf(p), colW - 36, 34, 900, font);
      g.fillText(nameOf(p), x + 18, y + 34);
      const status = p.outAt ? fill(S.outAt, { when: fill(p.outAt.when === 'night' ? S.nightShort : S.dayShort, { n: p.outAt.n }) }) : S.alive;
      g.fillStyle = wolf ? C.wolfEdge : god ? C.mintEdge : C.ink;
      fitText(g, `${roleName(p.role)}・${status}`, colW - 36, 26, 800, font);
      g.fillText(`${roleName(p.role)}・${status}`, x + 18, y + 76);
      if (p.out) {
        g.globalAlpha = 0.12; g.fillStyle = C.ink;
        roundRect(g, x, y, colW, rowH - 8, 20); g.fill();
        g.globalAlpha = 1;
      }
    });
    // 這局發生了什麼：接在下面，內容多就分兩欄
    const storyTop = top + rows * (rowH + gap) + 40;
    g.textBaseline = 'top';
    g.fillStyle = C.ink;
    g.font = `900 48px ${font}`;
    g.fillText(S.cardStoryHead, 80, storyTop);
    drawStory(g, font, storyTop + 84, CH - 230);
    return cv;
  }

  function drawStory(g, font, top, bottom) {
    // 依晚／天分段
    const groups = [];
    game.log.forEach((e) => {
      const key = e.when + e.n;
      let gp = groups[groups.length - 1];
      if (!gp || gp.key !== key) { gp = { key, title: fill(e.when === 'night' ? S.nightShort : S.dayShort, { n: e.n }), night: e.when === 'night', items: [] }; groups.push(gp); }
      gp.items.push(logText(e));
    });
    const units = groups.reduce((s, gp) => s + gp.items.length + 1.4, 0);
    const height = bottom - top;
    // 一欄放得下（行高至少 44）就一欄，不然分兩欄
    const twoCols = units * 44 > height;
    const perCol = twoCols ? Math.ceil(units / 2) : units;
    const lh = Math.max(32, Math.min(64, height / Math.max(perCol, 1)));
    const size = Math.round(lh * 0.64);
    const colW = twoCols ? (CW - 160 - 40) / 2 : CW - 160;
    let col = 0;
    let y = top;
    const x0 = () => 80 + col * (colW + 40);
    const nextCol = () => { if (twoCols && col === 0) { col = 1; y = top; return true; } return false; };
    g.textBaseline = 'top';
    for (const gp of groups) {
      if (y + lh * 2 > bottom && !nextCol()) { g.fillStyle = C.muted; g.font = `800 ${size}px ${font}`; g.fillText('…', x0(), y); break; }
      g.fillStyle = gp.night ? C.line : C.godEdge;
      g.font = `900 ${size + 4}px ${font}`;
      g.fillText(gp.title, x0(), y);
      y += lh * 1.15;
      g.fillStyle = C.ink;
      for (const t of gp.items) {
        if (y + lh > bottom && !nextCol()) break;
        fitText(g, '・' + t, colW - 20, size, 700, font);
        g.fillText('・' + t, x0() + 10, y);
        y += lh;
      }
      y += lh * 0.25;
    }
  }

  function drawHighlights(font, list) {
    const { cv, g } = canvasBase(font, S.cardHighlightHead, total(), 2);
    const colors = [[C.good, C.goodEdge], [C.wolf, C.wolfEdge], [C.god, C.godEdge]];
    let y = 300;
    const avail = CH - 230 - y;
    const each = Math.min(250, (avail - 30 * (list.length - 1)) / list.length);
    list.forEach((t, i) => {
      const [face, edge] = colors[i % 3];
      box(g, 80, y, CW - 160, each - 8, face, edge);
      g.fillStyle = C.ink;
      g.font = `900 52px ${font}`;
      let lines = wrap(g, t, CW - 260);
      if (lines.length > 2) { g.font = `900 42px ${font}`; lines = wrap(g, t, CW - 260); }
      g.textBaseline = 'middle';
      const lh = parseInt(g.font.match(/(\d+)px/)[1], 10) * 1.3;
      lines.slice(0, 3).forEach((ln, k) => g.fillText(ln, 130, y + (each - 8) / 2 + (k - (Math.min(lines.length, 3) - 1) / 2) * lh));
      y += each + 30;
    });
    return cv;
  }


  // ---------- 說明規則的三張插圖（woohop-art.js 的畫法，160×126） ----------
  const wolfHead = (x, y, s, face) =>
    `<g transform="translate(${x} ${y}) scale(${s}) translate(-80 -72)">` +
    W.body('<path d="M50 114V64L54 30L74 50H86L106 30L110 64V114z"/>', '#b9c0dc', '<path d="M94 24h22v96H94z" fill="#959ec4"/>') +
    W.body('<ellipse cx="80" cy="88" rx="17" ry="13"/>', '#eef0f8', '', false) + W.makeFace(face, 80, 70, 2) +
    '<ellipse cx="80" cy="83" rx="4.5" ry="3.2" fill="#22222c"/></g>';
  // ---------- 五個角色的插圖（角色卡翻開時放在名字上面，老闆 12/15） ----------
  const person = (color, face, faceY = 74) =>
    W.body('<path d="M50 118V76a30 30 0 0 1 60 0v42z"/>', color, '<path d="M96 40h20v84H96z" fill="rgba(0,0,0,.08)"/>') +
    W.makeFace(face, 80, faceY, 2);
  const ROLE_ART = {
    // 狼人：月亮下咧嘴的小狼
    wolf: () => W.ground + W.plus(132, 26, '#FFC628') + W.dot(140, 98, '#EE7B6A') +
      W.body('<path d="M28 16a16 16 0 1 0 18 22a13 13 0 0 1 -18 -22z"/>', '#FFC628', '', false) +
      wolfHead(80, 72, 1, 'grin'),
    // 狼王：戴皇冠的小狼
    wolfKing: () => W.ground + W.burst(136, 28, '#FFC628') + W.dot(26, 92, '#EE7B6A') +
      wolfHead(80, 78, 0.92, 'cool') +
      W.body('<path d="M60 40L58 16L70 28L80 12L90 28L102 16L100 40z"/>', '#FFC628', '', false) +
      '<circle cx="80" cy="30" r="3.5" fill="#EE7B6A"/>',
    // 平民：戴草帽的笑臉
    villager: () => W.ground + W.ring(28, 40, '#7489E6') + W.burst(136, 30, '#4FB59A') +
      person('#aebcf3', 'smile', 82) +
      W.body('<ellipse cx="80" cy="56" rx="38" ry="8"/>', '#FFD866', '', false) +
      W.body('<path d="M62 56q0-20 18-20t18 20z"/>', '#FFC628', '', false) +
      '<path d="M63 50h34" stroke="#EE7B6A" stroke-width="5"/>',
    // 預言家：抱著水晶球
    seer: () => W.ground + W.burst(30, 30, '#FFC628') + W.plus(136, 34, '#8799E9') +
      person('#d2c2f6', 'wow', 66) +
      W.body('<path d="M64 118l6-10h20l6 10z"/>', '#959ec4', '', false) +
      W.body('<circle cx="80" cy="92" r="17"/>', '#9fdcf2', '', false) +
      '<circle cx="80" cy="92" r="4" fill="#22222c"/><path d="M70 86a12 12 0 0 1 6-5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
    // 女巫：尖帽子＋一瓶藥水
    witch: () => W.ground + W.burst(140, 28, '#4FB59A') + W.dot(26, 40, '#F3A4FB', 4) +
      person('#b8e6cf', 'wink', 82) +
      W.body('<ellipse cx="80" cy="60" rx="40" ry="8"/>', '#8a6fd6', '', false) +
      W.body('<path d="M60 60L84 14L100 60z"/>', '#8a6fd6', '', false) +
      W.body('<path d="M124 82v10a12 12 0 1 0 12 0v-10z"/>', '#F3A4FB', '', false) +
      '<path d="M121 82h18" ' + W.K + '/>',
    // 獵人：獵帽＋準心
    hunter: () => W.ground + W.plus(26, 34, '#FFC628') +
      person('#f6c99a', 'cool', 82) +
      W.body('<path d="M54 64q0-26 26-26t26 26z"/>', '#4FB59A', '', false) +
      W.body('<path d="M50 64h44l-6 7H50z"/>', '#2f7d66', '', false) +
      '<circle cx="134" cy="76" r="14" fill="none" stroke="#EE7B6A" stroke-width="4"/><circle cx="134" cy="76" r="3" fill="#EE7B6A"/>' +
      '<path d="M134 56v9M134 87v9M114 76h9M145 76h9" stroke="#EE7B6A" stroke-width="4" stroke-linecap="round"/>',
  };

  const RULE_ART = [
    // 一張蓋著的角色卡
    () => W.ground + W.burst(140, 26, '#FFC628') + W.ring(22, 34, '#7489E6') + W.dot(146, 100, '#4FB59A', 4) +
      '<g transform="rotate(-6 80 72)">' + W.body('<rect x="46" y="22" width="68" height="94" rx="12"/>', '#aebcf3') + '</g>' +
      '<text x="80" y="88" text-anchor="middle" font-size="48" font-weight="900" fill="#22222c" font-family="Fredoka, Nunito, sans-serif">?</text>',
    // 月亮下閉眼的小狼＋聲波
    () => W.ground + W.plus(24, 86, '#FFC628') + W.ring(140, 30, '#8799E9') +
      W.body('<path d="M30 18a16 16 0 1 0 18 22a13 13 0 0 1 -18 -22z"/>', '#FFC628', '', false) +
      wolfHead(80, 72, 1, 'sleepy') +
      '<path d="M122 66a14 14 0 0 1 0 22M130 58a26 26 0 0 1 0 38" fill="none" stroke="#8799E9" stroke-width="5" stroke-linecap="round"/>',
    // 白天：兩個好人指著中間的小狼
    () => W.ground + W.burst(26, 28, '#FFC628') + W.ring(146, 30, '#4FB59A') +
      W.body('<circle cx="30" cy="96" r="20"/>', '#aebcf3') + W.makeFace('wow', 30, 96, 1.1) +
      W.body('<circle cx="130" cy="96" r="20"/>', '#aebcf3') + W.makeFace('smile', 130, 96, 1.1) +
      wolfHead(80, 76, 0.72, 'worry') +
      '<path d="M80 12v20m-8-8 8 9 8-9" fill="none" ' + W.K + '/>',
  ];

  // ---------- 螢幕保持亮著（看角色、主持中） ----------
  function requestWakeLock() {
    if (!navigator.wakeLock || wakeLock) return;
    navigator.wakeLock.request('screen').then((lock) => { wakeLock = lock; }).catch(() => {});
  }
  function releaseWakeLock() {
    if (!wakeLock) return;
    const lock = wakeLock;
    wakeLock = null;
    lock.release().catch(() => {});
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ['deal', 'ready', 'play'].includes(screen)) { wakeLock = null; requestWakeLock(); }
    if (document.visibilityState !== 'visible') closeCard();
  });

  // ---------- 畫面切換 ----------
  function showScreen(next) {
    screen = next;
    hideSeerResult();
    if (activeTimer) activeTimer.stop();
    Object.keys(views).forEach((key) => { views[key].hidden = key !== next; });
    document.body.setAttribute('data-screen', next);
    document.body.setAttribute('data-game-mode', next === 'setup' ? 'browse' : 'play');
    const title = document.querySelector('.game-bar .title');
    if (title) title.tabIndex = next === 'setup' ? 0 : -1;
    if (next !== 'play') { document.body.classList.remove('is-night'); el.playRoles.hidden = true; el.rolesToggle.setAttribute('aria-expanded', 'false'); }
    if (next === 'setup') renderSetup();
    if (next === 'rules') Leader.ruleCards(el.ruleCards, S.ruleCards, RULE_ART);
    if (next === 'deal') renderDeal();
    if (next === 'ready') fillRoles(el.readyRoles);
    if (next === 'end') renderEnd();
    if (['deal', 'ready', 'play'].includes(next)) requestWakeLock();
    else releaseWakeLock();
    syncVoice();
    window.scrollTo(0, 0);
    if (typeof window.trackPageView === 'function') window.trackPageView(BASE + '/' + lang + '/' + next);
  }

  // ---------- 返回鍵：開場直接離開；說明規則回開場；看角色、主持中先確認；結果直接回開場 ----------
  function pushGameState() { history.pushState({ werewolf: 'game' }, ''); }
  function backToSetup() {
    runId++;
    stopAudio();
    game = null;
    showScreen('setup');
  }
  function goBack(fromPop) {
    for (const m of [el.endModal, el.leaveModal]) {
      if (m.open) { m.close(); if (fromPop) pushGameState(); return; }
    }
    if (screen === 'setup') { if (!fromPop) location.href = '/' + lang + '/games/'; return; }
    if (['deal', 'ready', 'play'].includes(screen)) {
      if (fromPop) pushGameState();
      if (typeof el.leaveModal.showModal === 'function') el.leaveModal.showModal();
      else confirmLeave();
      return;
    }
    backToSetup();
    if (!fromPop) history.back();
  }
  function confirmLeave() {
    if (el.leaveModal.open) el.leaveModal.close();
    backToSetup();
    history.back();
  }

  // ---------- 綁定 ----------
  el.playersLess.addEventListener('click', () => { setup.n -= 1; setup.wolves = CLASSIC[setup.n]; renderSetup(); });
  el.playersMore.addEventListener('click', () => { setup.n += 1; setup.wolves = CLASSIC[setup.n]; renderSetup(); });
  el.kingInput.addEventListener('change', () => { setup.king = el.kingInput.checked; renderSetup(); });
  el.wolvesLess.addEventListener('click', () => { setup.wolves -= 1; renderSetup(); });
  el.wolvesMore.addEventListener('click', () => { setup.wolves += 1; renderSetup(); });
  el.advToggle.addEventListener('click', () => {
    const open = el.advPanel.hidden;
    el.advPanel.hidden = !open;
    el.advToggle.setAttribute('aria-expanded', String(open));
  });
  el.start.addEventListener('click', () => { pushGameState(); showScreen('rules'); });
  el.rulesNext.addEventListener('click', startGame);

  // 角色卡：按住看、放開蓋起來；鍵盤按一下翻開 2 秒
  el.roleCard.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); openCard(); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => el.roleCard.addEventListener(t, closeCard));
  el.roleCard.addEventListener('click', (e) => { if (e.detail !== 0) return; openCard(); setTimeout(closeCard, 2000); });
  el.roleCard.addEventListener('contextmenu', (e) => e.preventDefault());
  el.dealNext.addEventListener('click', dealNext);

  el.startNight.addEventListener('click', () => { if (settings.voice) unlockAudio(); run(); });
  el.rolesToggle.addEventListener('click', () => {
    const open = el.playRoles.hidden;
    if (open) fillRoles(el.playRoles);
    el.playRoles.hidden = !open;
    el.rolesToggle.setAttribute('aria-expanded', String(open));
    el.rolesToggle.textContent = open ? S.rolesClose : S.rolesBtn;
  });
  el.endEarly.addEventListener('click', endEarly);
  el.endCancel.addEventListener('click', () => el.endModal.close());
  el.endGood.addEventListener('click', () => endAs('good'));
  el.endWolf.addEventListener('click', () => endAs('wolf'));

  el.again.addEventListener('click', () => { pushGameState(); startGame(); });
  el.changePlayers.addEventListener('click', () => { backToSetup(); });

  el.leaveCancel.addEventListener('click', () => el.leaveModal.close());
  el.leaveConfirm.addEventListener('click', confirmLeave);

  window.gameBack = () => goBack(false);
  window.addEventListener('popstate', () => goBack(true));

  // ---------- 起手 ----------
  showScreen('setup');
})();
