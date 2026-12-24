/*
 * 交換禮物專頁的插圖。畫法跟 lucky-art.js 一樣（粗描邊、有表情、不畫場景），加進同一個 window.LuckyArt。
 * 禮物盒 giftBox 的蓋子和裡面的東西用 CSS 變數 --o（0 蓋著、1 打開）控制，試玩時跟著捲動開合。
 */
(() => {
  const { body, makeFace: face, ground, burst, plus, ring, dot, K } = window.Woohop;
  const A = window.LuckyArt;
  const R = '#EE7B6A', Rd = '#d4685a', Y = '#FFC628', Yd = '#f0b010', B = '#aebcf3', Bd = '#8799E9', I = '#7489E6', G = '#4FB59A', Gd = '#3d9c83', P = '#F3A4FB', Pd = '#e48aee', X = '#dcdce4', Xd = '#c4c4d0', W = '#ffffff';
  const line = (d, w = 4, c = '#22222c') => `<path d="${d}" fill="none" stroke="${c}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" style="stroke-width:${w === 4 ? 'var(--ill-sw, 4px)' : w}"/>`;
  const fill = (d, c) => `<path d="${d}" fill="${c}" ${K}/>`;
  const at = (x, y, r, s, inner) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${inner}</g>`;
  const text = (x, y, t, size, c = '#22222c') => `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${size}" font-weight="900" fill="${c}" font-family="Fredoka, 'Noto Sans TC', 'Noto Sans JP', 'Noto Sans KR', 'PingFang TC', 'Microsoft JhengHei', sans-serif">${t}</text>`;
  const svg = (inner, vb = '0 0 160 126', c = '') => `<svg viewBox="${vb}"${c ? ` class="${c}"` : ''} aria-hidden="true">${inner}</svg>`;

  // 盒子裡的東西，中心在 (0,0)
  const ITEMS = {
    cup: body('<rect x="-13" y="-18" width="26" height="44" rx="6"/>', G, `<path d="M4-22h14v52H4z" fill="${Gd}"/>`, false) + body('<rect x="-15" y="-28" width="30" height="13" rx="5"/>', W, '', false) + face('happy', 0, 6, 1),
    donut: body('<circle r="27"/>', '#f6cb8d', '', false) + fill('M-23-4a23 23 0 0 1 46 0q-3 9-9 4-6 9-13 3-7 8-13 0-8 6-11-7z', P) + '<circle r="7.500" fill="#fff" stroke="#22222c" stroke-width="2.500"/>' + '<path d="M-14-11l3 4M-3-18l5 1M13-13l-3 4" stroke="#fff" stroke-width="3.400" stroke-linecap="round"/>' + face('happy', 0, 17, 0.8),
    bear: ['-19', '19'].map(x => body(`<circle cx="${x}" cy="-18" r="9"/>`, '#e0a566', '', false)).join('') + body('<circle r="26"/>', '#e0a566', '<path d="M14-28h20v56H4q18-26 10-56z" fill="#c98a4b"/>', false) + '<ellipse cy="9" rx="13" ry="9.500" fill="#fff4e6"/>' + face('happy', 0, 2, 1.3),
  };
  const box = (c, cd, rib, n, item, mood = 'happy') => `<g class="gb-in">${item ? at(60, 84, 0, 1, ITEMS[item]) : ''}</g>
    ${body('<rect x="18" y="56" width="84" height="60" rx="8"/>', c, `<path d="M84 50h24v72H84z" fill="${cd}"/>`)}${body('<rect x="53" y="56" width="14" height="60"/>', rib, '', false)}
    ${n ? `<circle cx="35" cy="86" r="12" fill="#fff" stroke="#22222c" stroke-width="2.500"/>${text(35, 87, n, 15)}${face(mood, 84, 88, 0.95)}` : face(mood, 60, 90, 1.5)}
    <g class="gb-lid">${body('<rect x="10" y="40" width="100" height="20" rx="6"/>', c, `<path d="M92 34h24v32H92z" fill="${cd}"/>`)}${body('<rect x="53" y="40" width="14" height="20"/>', rib, '', false)}<path d="M60 40q-24-24-29-8t29 8q24-24 29-8t-29 8" fill="${rib}" ${K}/></g>`;
  const COLOR = { red: [R, Rd, Y], blue: [B, Bd, R], pink: [P, Pd, Y], green: [G, Gd, Y] };
  const giftBox = (c = 'red', n = '', item = '', mood) => svg(box(...COLOR[c], n, item, mood), '0 0 120 124', 'gb');
  const tile = (x, y, r, s, t) => at(x, y, r, s, body('<rect x="-17" y="-20" width="34" height="40" rx="7"/>', Y, '', false) + text(0, 1, t, 23));
  // 主視覺的三塊題目：照該語言的出題方式（_ 是空格子），跟試玩裡的 word2 一致
  const TILES = { 'zh-CN': 'BWB', ko: 'ㅌㅂㄹ', ja: 'す__', en: 'C__', de: 'T__', fr: 'T__', es: 'T__' };
  const tileOf = (x, y, r, s, t) => (t === '_' ? at(x, y, r, s, '<rect x="-17" y="-20" width="34" height="40" rx="7" fill="#fff" stroke="#22222c" stroke-width="2.5" stroke-dasharray="5 4"/>') : tile(x, y, r, s, t));
  const hand = `<g>${body('<rect x="98" y="-26" width="28" height="48" rx="3"/>', I, '', false)}${fill('M96 18h32v15q8 6 7 20-1 7-6 6-5-2-5-11 0 17-6 17-6 0-5-15-1 15-7 14-6 0-5-16-2 10-7 8-5-2-3-15 1-14 5-23z', '#ffd9b8')}</g>`;
  const gavel = `${body('<rect x="-5" y="0" width="10" height="56" rx="5"/>', '#c98a4b', '', false)}${body('<rect x="-24" y="-20" width="48" height="26" rx="7"/>', '#a86b34', '<path d="M12-24h16v34H12z" fill="#8c5526"/>', false)}`;

  // 功能牌的圖（順序：搶、指定、交換、護盾、二選一、亂點鴛鴦）
  const mini = (x, y, c, cd, s = 0.36) => at(x - 60 * s, y - 80 * s, 0, s, box(c, cd, Y, '', ''));
  const head = (x, y, c) => `<circle cx="${x}" cy="${y}" r="11" fill="${c}" ${K}/>${face('happy', x, y + 1, 0.62)}`;
  const arrow = (d, tip) => line(d, 3.4) + line(tip, 3.4);
  const CARD = [
    mini(32, 46, P, Pd, 0.42) + at(32 - 112 * 0.55, 9, 0, 0.55, hand),
    mini(20, 42, R, Rd) + fill('M33 34h9v-7l13 12-13 12v-7h-9z', Y) + head(48, 14, P),
    mini(16, 34, R, Rd, 0.3) + mini(48, 34, B, Bd, 0.3) + arrow('M16 12q16-10 32 0', 'M42 6l7 7-9 3') + arrow('M48 54q-16 10-32 0', 'M22 60l-7-7 9-3'),
    body('<path d="M32 5q12 8 24 8 2 32-24 46Q6 45 8 13q12 0 24-8z"/>', I, '<path d="M32 0h30v64H32z" fill="#8fa0f0"/>', false) + face('happy', 32, 32, 1.4),
    mini(17, 40, Y, Yd, 0.34) + mini(47, 40, G, Gd, 0.34) + text(32, 12, '?', 24),
    head(13, 40, B) + head(51, 40, P) + `<path d="M32 26q-11-7-8-13 4-5 8 1 4-6 8-1 3 6-8 13z" fill="${R}" ${K}/>` + arrow('M20 56q12 6 24 0', 'M38 60l7-5-7-3'),
  ];

  Object.assign(A, {
    giftBox,
    cardArt: k => svg(CARD[k], '0 0 64 64'),
    gavel: () => svg(at(40, 28, 0, 1, gavel), '0 0 80 90'),
    // 主圖：三款遊戲各一個禮物盒。輪流動：注音方塊跳、木槌敲、手伸下來抓
    ghero: () => svg(`
      ${line('M14 196h302')}
      <g class="h-spark">${burst(22, 40, Y)}${plus(118, 14, I, 7)}${ring(12, 92, G, 6)}${dot(322, 118, R, 5)}${burst(222, 40, P)}</g>
      <g class="gh-a">${at(22, 96, 0, 0.82, box(B, Bd, R, '', '', 'wow'))}</g>
      <g class="gh-t">${[[34, 176, -8], [70, 180, 4], [106, 175, -3]].map(([x, y, r], k) => tileOf(x, y, r, 1.05, (TILES[document.documentElement.lang.replace('zh-Hans', 'zh-CN')] || 'ㄅㄨㄅ')[k])).join('')}</g>
      <g class="gh-b">${at(108, 56, 0, 1.18, box(R, Rd, Y, '', '', 'grin'))}</g>
      <g class="gh-g">${at(192, 48, 40, 1.12, gavel)}</g>
      <g class="gh-c">${at(236, 106, 0, 0.74, box(P, Pd, Y, '', '', 'wow'))}</g>
      <g class="gh-h">${at(280 - 112 * 1.12, 42, 0, 1.12, hand)}</g>`, '0 0 330 206'),

    // 只用手機：戴皇冠的手機（主持人也在玩）
    phoneplay: () => svg(`${ground}${burst(22, 40, Y)}${plus(134, 34, I)}${ring(136, 84, G)}
      ${body('<rect x="44" y="20" width="72" height="98" rx="12"/>', P, `<path d="M102 14h20v110h-20z" fill="${Pd}"/>`, false)}
      ${body('<rect x="53" y="31" width="54" height="70" rx="5"/>', Y, '', false)}${face('happy', 80, 68, 1.7)}
      ${line('M74 110h12', 3)}${at(80, 11, 0, 1, body('<path d="M-20 10l-4-22 13 9 11-15 11 15 13-9-4 22z"/>', R, '', false))}`),
    // 線上：筆電裡四格視訊
    online: () => svg(`${ground}${burst(14, 34, Y)}${plus(148, 26, I)}
      ${body('<rect x="28" y="16" width="104" height="76" rx="9"/>', I, '', false)}
      ${[[37, 25, P], [82, 25, Y], [37, 56, G], [82, 56, R]].map(([x, y, c], k) => `<rect x="${x}" y="${y}" width="41" height="28" rx="4" fill="${c}" stroke="#22222c" stroke-width="2.500"/>${face(['grin', 'happy', 'wow', 'love'][k], x + 20.5, y + 15, 1)}`).join('')}
      ${body('<path d="M16 94h128l6 18q1 5-4 5H14q-5 0-4-5z"/>', B, `<path d="M122 90h34v30h-34z" fill="${Bd}"/>`, false)}${line('M68 104h24', 3)}`),
  });
})();
