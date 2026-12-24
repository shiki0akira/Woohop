/*
 * 抽獎遊戲專頁的插圖（老闆 2026-12-24：不要畫整個場景）。
 * 跟遊戲圖示同一套畫法：只畫一兩個重點物件、主角有表情、沒有底色和框。零件都來自 woohop-art.js 的 window.Woohop。
 * HTML 放 <div data-lart="代號">，由 lucky-draw.js 填進來。圖上只有數字，8 語共用。
 */
(() => {
  const { body, makeFace: face, ground, burst, plus, ring, dot, K } = window.Woohop;
  const R = '#EE7B6A', Rd = '#d4685a', Y = '#FFC628', Yd = '#f0b010', B = '#aebcf3', Bd = '#8799E9', I = '#7489E6', G = '#4FB59A', Gd = '#3d9c83', P = '#F3A4FB', Pd = '#e48aee', X = '#dcdce4', Xd = '#c4c4d0', W = '#ffffff';
  const line = (d, w = 4, c = '#22222c') => `<path d="${d}" fill="none" stroke="${c}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" style="stroke-width:${w === 4 ? 'var(--ill-sw, 4px)' : w}"/>`;
  const fill = (d, c) => `<path d="${d}" fill="${c}" ${K}/>`;
  const at = (x, y, r, s, inner) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${inner}</g>`;
  const num = (x, y, n, size) => `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${size}" font-weight="700" fill="#22222c" font-family="Fredoka, sans-serif">${n}</text>`;
  const ball = (x, y, r, n, c, cd) => body(`<circle cx="${x}" cy="${y}" r="${r}"/>`, c, `<path d="M${x + r * 0.55} ${y - r}a${r} ${r} 0 0 1-${r} ${r * 2}h${r * 2}z" fill="${cd}"/>`, false) + `<circle cx="${x}" cy="${y}" r="${r * 0.62}" fill="#fff" stroke="#22222c" stroke-width="2.5"/>` + num(x, y + 1, n, r * 0.72);
  const ticket = (x, y, r, s, c, cd) => at(x, y, r, s, body('<path d="M-23-12h46v7a5 5 0 0 0 0 10v7h-46v-7a5 5 0 0 0 0-10z"/>', c, `<path d="M10-14h16v30H10z" fill="${cd}"/>`, false) + '<path d="M-6-8l2.4 4.6 5 .6-3.7 3.4 1 5-4.7-2.5-4.7 2.5 1-5-3.7-3.4 5-.6z" fill="#fff"/><path d="M10-6v12" fill="none" stroke="#22222c" stroke-width="2.4" stroke-dasharray="2.5 3.5" stroke-linecap="round"/>');
  const phone = (x, y, r, s, inner, c = I) => at(x, y, r, s, body('<rect x="-24" y="-42" width="48" height="84" rx="10"/>', c, '', false) + '<rect x="-17" y="-32" width="34" height="62" rx="4" fill="#fff" stroke="#22222c" stroke-width="2.5"/>' + inner);
  const grid = (x, y, c, g, n) => Array.from({ length: n * n }, (_, i) => `<rect x="${x + (i % n) * (c + g)}" y="${y + Math.floor(i / n) * (c + g)}" width="${c}" height="${c}" rx="2" fill="${Math.floor(i / n) === (n >> 1) ? R : W}" stroke="#22222c" stroke-width="1.6"/>`).join('');
  const box = (inner, vb = '0 0 160 126') => `<svg viewBox="${vb}" aria-hidden="true">${inner}</svg>`;

  window.LuckyArt = {
    // 小劇場第三格飛出來的東西
    ball: (n, k) => box(ball(32, 32, 27, n, [Y, R, G][k % 3], [Yd, Rd, Gd][k % 3]), '0 0 64 64'),
    ticket: k => box(ticket(32, 32, 0, 1.1, [Y, P, B][k % 3], [Yd, Pd, Bd][k % 3]), '0 0 64 64'),
    // 主圖：開獎的大螢幕（有表情）、蓋好一排的手機、飛出來的券和球
    // 會動：lucky-draw.js 每隔一下換一顆球（.h-num）、亮一格（.hc），連成線時整張圖加 is-win
    hero: () => box(`
      ${line('M30 196h70M112 196h14M206 196h86M302 196h8')}
      <g class="h-spark">${burst(18, 66, Y)}${plus(292, 26, I, 7)}${ring(20, 122, G, 6)}${dot(314, 92, P, 5)}${burst(190, 12, P)}</g>
      ${body('<path d="M112 158h44l8 37h-60z"/>', B, `<path d="M138 158h30v40h-30z" fill="${Bd}"/>`, false)}
      ${body('<rect x="42" y="36" width="184" height="126" rx="16"/>', I, '', true)}
      <clipPath id="ld-tv"><rect x="55" y="49" width="158" height="100" rx="8"/></clipPath>
      <rect x="55" y="49" width="158" height="100" rx="8" fill="#fff"/>
      <g clip-path="url(#ld-tv)"><g class="h-ball">${ball(98, 88, 28, 22, Y, Yd).replace('<text', '<text class="h-num"')}</g></g>
      <rect x="55" y="49" width="158" height="100" rx="8" fill="none" stroke="#22222c" stroke-width="3"/>
      <g class="h-face">${face('grin', 98, 132, 1.2)}</g>
      ${grid(140, 64, 14, 4, 3).replace(/<rect/g, '<rect class="hc"')}
      <g class="h-tk a">${ticket(62, 24, -18, 1.35, R, Rd)}</g><g class="h-tk b">${ticket(236, 30, 16, 1.35, Y, Yd)}</g>
      <g class="h-ph">${phone(256, 138, 9, 1.32, grid(-13, -26, 7.4, 2, 3).replace(/<rect/g, '<rect class="hc"') + face('happy', 0, 14, 0.95), P)}</g>
      <g class="h-roll">${ball(34, 172, 22, 7, G, Gd)}</g>`, '0 0 330 206'),

    // 抽獎最怕的三件事
    bored: () => box(`${ground}${ring(20, 40, Xd)}${dot(148, 84, Xd, 4)}
      ${at(116, 72, 24, 1, body('<rect x="-7" y="-6" width="14" height="50" rx="6"/>', X, '', false) + body('<circle cy="-18" r="17"/>', Xd, '', false) + line('M-16-20h32M-14-12h28', 2.4))}
      ${phone(62, 70, -8, 1.12, face('sleepy', 0, 0, 1.25), X)}
      ${line('M92 20h12l-12 13h12M114 8h8l-8 9h8', 3.4, I)}`),
    few: () => box(`${ground}${burst(48, 20, Y)}${plus(112, 16, I)}
      ${at(26, 92, -10, 1, body('<path d="M-23-14h46v8a6 6 0 0 0 0 12v8h-46v-8a6 6 0 0 0 0-12z"/>', X, '', false) + face('worry', 0, 0, 0.9))}
      ${at(136, 92, 10, 1, body('<path d="M-23-14h46v8a6 6 0 0 0 0 12v8h-46v-8a6 6 0 0 0 0-12z"/>', X, '', false) + face('worry', 0, 0, 0.9))}
      ${body('<rect x="50" y="62" width="60" height="54" rx="7"/>', Y, `<path d="M96 56h24v66H96z" fill="${Yd}"/>`)}
      ${body('<rect x="44" y="48" width="72" height="18" rx="6"/>', Y, `<path d="M100 42h24v28h-24z" fill="${Yd}"/>`)}
      <path d="M80 48q-20-20-25-7t25 7q20-20 25-7t-25 7" fill="${R}" ${K}/>${face('grin', 80, 91, 1.7)}`),
    host: () => box(`${ground}${ring(150, 36, G)}${dot(16, 96, P, 4)}
      ${at(116, 76, 10, 1, body('<rect x="-25" y="-36" width="50" height="70" rx="6"/>', W, '', false) + line('M-14-20h28M-14-7h28M-14 6h20M-14 19h24', 2.6, Xd))}
      ${at(60, 64, -14, 1, body('<path d="M-11 18h22l-5 40h-12z"/>', I, '', false) + body('<circle cy="-8" r="29"/>', R, `<path d="M12-42a34 34 0 0 1-20 68h44z" fill="${Rd}"/>`) + body('<rect x="-17" y="17" width="34" height="11" rx="5"/>', Y, '', false) + face('worry', 0, -6, 1.6))}
      <path d="M22 58q8 11 0 14-8-3 0-14z" fill="#a9cdf5" ${K}/>${num(24, 32, '?', 28).replace('#22222c', I)}${num(82, 14, '?', 22).replace('#22222c', I)}`),

    // 三步驟
    pc: () => box(`${ground}${burst(14, 40, Y)}${plus(148, 26, I)}
      ${body('<rect x="32" y="22" width="96" height="70" rx="9"/>', I, '', false)}<rect x="41" y="31" width="78" height="52" rx="4" fill="#fff" stroke="#22222c" stroke-width="2.5"/>
      ${body('<path d="M20 94h120l6 18q1 5-4 5H18q-5 0-4-5z"/>', B, `<path d="M118 90h34v30h-34z" fill="${Bd}"/>`, false)}${line('M68 104h24', 3)}
      ${at(80, 48, 0, 1, body('<rect x="-26" y="-9" width="52" height="18" rx="9"/>', Y, '', false) + line('M-5 0h10M0-5v10', 3.4))}${face('happy', 80, 68, 1.2)}`),
    scan: () => box(`${ground}${ring(12, 34, G)}${plus(150, 20, I)}
      ${line('M44 104l-8 12M92 104l8 12')}${body('<rect x="14" y="16" width="108" height="86" rx="9"/>', R, '', false)}<rect x="23" y="25" width="90" height="68" rx="4" fill="#fff" stroke="#22222c" stroke-width="2.5"/>
      <g transform="translate(44 35)" fill="#22222c"><path d="M0 0h18v18H0zM30 0h18v18H30zM0 30h18v18H0z"/><path d="M5 5h8v8H5zM35 5h8v8h-8zM5 35h8v8H5z" fill="#fff"/><path d="M23 0h4v8h-4zM22 13h8v5h-8zM0 22h8v4H0zM13 22h13v4H13zM31 22h6v6h-6zM42 24h6v6h-6zM23 31h6v6h-6zM33 33h8v5h-8zM23 42h5v6h-5zM34 42h14v6H34z"/></g>
      ${phone(130, 80, 10, 0.86, face('wow', 0, -4, 1.3), P)}`),
    go: () => box(`${ground}${burst(20, 30, Y)}${dot(148, 92, P, 4)}${plus(136, 20, I)}
      ${body('<path d="M26 92q0-10 10-10h88q10 0 10 10v24H26z"/>', B, `<path d="M114 78h26v44h-26z" fill="${Bd}"/>`, false)}
      ${body('<path d="M44 82V64q0-24 36-24t36 24v18z"/>', G, `<path d="M98 36h24v50H98z" fill="${Gd}"/>`)}${face('grin', 80, 64, 1.7)}
      ${line('M68 99h24M83 91l9 8-9 8', 4)}
      ${line('M36 46l-8-7M124 46l8-7M80 28V16', 4, R)}`),

    // 場合
    yearend: () => box(`${ground}${burst(26, 28, Y)}${plus(146, 22, I)}${dot(14, 78, P, 4)}
      ${line('M66 4v16M66 92v9')}${body('<rect x="50" y="17" width="32" height="10" rx="4"/>', Y, '', false)}${body('<ellipse cx="66" cy="55" rx="40" ry="31"/>', R, `<path d="M88 20h30v72H78q22-34 10-72z" fill="${Rd}"/>`)}${body('<rect x="50" y="83" width="32" height="10" rx="4"/>', Y, '', false)}${line('M58 95v14M66 95v18M74 95v14', 3.4, R)}
      ${face('grin', 66, 56, 1.9)}
      ${at(126, 82, 9, 1, body('<path d="M-15-26h30l-3 26a12 12 0 0 1-24 0z"/>', Y, `<path d="M4-28h16v44H4z" fill="${Yd}"/>`, false) + line('M0 12v20M-11 33h22') + line('M-14-17h28', 2.6))}`),
    office: () => box(`${ground}${burst(24, 26, Y)}${ring(150, 30, G)}${plus(104, 14, I)}
      ${line('M58 46v-9q0-8 8-8h20q8 0 8 8v9')}${body('<rect x="24" y="46" width="104" height="70" rx="11"/>', I, '<path d="M110 40h26v84h-26z" fill="#5f74d3"/>')}${line('M24 68h38M90 68h38')}${body('<rect x="66" y="60" width="20" height="16" rx="4"/>', Y, '', false)}
      ${face('happy', 76, 94, 1.7)}
      ${at(134, 94, 6, 1, body('<path d="M-14-22h28l-4 44h-20z"/>', W, '', false) + body('<path d="M-13-8h26l-2 16h-22z"/>', R, '', false) + body('<rect x="-17" y="-29" width="34" height="9" rx="4"/>', R, '', false))}`),
    wedding: () => box(`${ground}${burst(26, 34, Y)}${dot(16, 84, G, 4)}${plus(146, 16, I)}
      ${body('<rect x="30" y="82" width="84" height="34" rx="7"/>', P, `<path d="M98 76h24v46H98z" fill="${Pd}"/>`)}${body('<rect x="42" y="52" width="60" height="32" rx="7"/>', '#fff4e6', '', false)}${line('M31 91q7 9 14 0t14 0 14 0 14 0 14 0 12 0', 3)}
      ${face('love', 72, 68, 1.5)}
      <path d="M72 46q-22-13-17-26 7-11 17 1 10-12 17-1 5 13-17 26z" fill="${R}" ${K}/>
      <g fill="none">${line('M116 100a14 14 0 1 0 28 0a14 14 0 1 0-28 0', 9)}${line('M116 100a14 14 0 1 0 28 0a14 14 0 1 0-28 0', 4.4, Y)}</g>${fill('M122 80l4-6h8l4 6-8 9z', '#a9dcf5')}`),
    party: () => box(`${ground}${burst(12, 40, Y)}${ring(102, 12, G)}${dot(14, 96, P, 4)}
      ${line('M130 62q8 18-4 32t-2 22', 3)}${body('<ellipse cx="130" cy="36" rx="20" ry="25"/>', I, '', false)}${fill('M126 62l4-3 4 3z', I)}
      ${[[52, 27], [70, 23], [88, 27]].map(([x, y]) => `<rect x="${x - 4}" y="${y}" width="8" height="22" rx="2" fill="${P}" stroke="#22222c" stroke-width="2.4"/>`).join('')}${[[52, 20], [70, 16], [88, 20]].map(([x, y]) => `<path d="M${x} ${y - 9}q7 9 0 12-7-3 0-12z" fill="${Y}" stroke="#22222c" stroke-width="2.4"/>`).join('')}
      ${body('<path d="M26 58a14 14 0 0 1 14-14h60a14 14 0 0 1 14 14v58H26z"/>', '#ffe0b0', '<path d="M98 40h24v82H98z" fill="#f6cb8d"/>')}
      ${fill('M26 58a14 14 0 0 1 14-14h60a14 14 0 0 1 14 14v8q-7 11-14.700 0-7.300 11-14.700 0-7.300 11-14.600 0-7.300 11-14.700 0-7.300 11-14.600 0-7.400 11-14.700 0z', R)}${face('happy', 70, 93, 1.8)}`),
    family: () => box(`${ground}${burst(12, 40, Y)}${plus(142, 20, I)}${ring(16, 92, G)}
      ${at(96, 62, 13, 1, body('<rect x="-30" y="-46" width="60" height="92" rx="7"/>', '#d4685a', '', false))}
      ${at(68, 66, -7, 1, body('<rect x="-33" y="-49" width="66" height="98" rx="8"/>', R, `<path d="M16-54h24v110H16z" fill="${Rd}"/>`) + line('M-33-28q33 24 66 0') + body('<circle cy="-16" r="12"/>', Y, '', false) + face('grin', 0, 18, 1.8))}
      ${body('<circle cx="132" cy="98" r="18"/>', '#FF9419', '', false)}${fill('M132 80q2-11 13-10-1 10-13 10z', G)}`),
    school: () => box(`${ground}${burst(22, 30, Y)}${dot(16, 88, P, 4)}${ring(112, 14, G)}
      ${line('M54 26v-6q0-10 11-10h10q11 0 11 10v6')}${body('<path d="M30 58q0-34 32-34h16q32 0 32 34v48q0 10-10 10H40q-10 0-10-10z"/>', G, `<path d="M94 18h24v104H94z" fill="${Gd}"/>`)}${body('<rect x="42" y="80" width="56" height="27" rx="7"/>', Y, '', false)}${line('M62 91h16', 3)}
      ${face('happy', 70, 57, 1.8)}
      ${at(134, 78, 14, 1, body('<rect x="-8" y="-34" width="16" height="54"/>', I, '', false) + body('<rect x="-8" y="-45" width="16" height="12" rx="4"/>', P, '', false) + fill('M-8 20h16l-8 17z', '#ffe0b0'))}`),
    // 歐美語言用：聖誕樹（公司派對）、房子（家庭聚會）
    xmas: () => box(`${ground}${burst(26, 30, Y)}${plus(140, 24, I)}${dot(18, 84, P, 4)}
      ${body('<rect x="60" y="98" width="20" height="18" rx="3"/>', '#d4685a', '', false)}${body('<path d="M70 12l24 32h-9l20 27h-11l20 29H26l20-29H35l20-27h-9z"/>', G, `<path d="M84 8h40v100H84q14-50 0-100z" fill="${Gd}"/>`)}
      ${face('grin', 70, 78, 1.8)}
      <circle cx="58" cy="50" r="4.5" fill="${R}" ${K}/><circle cx="84" cy="58" r="4.5" fill="${Y}" ${K}/>${fill('M70 1l3.6 7.4 8 1.1-5.8 5.6 1.4 8-7.2-3.8-7.2 3.8 1.4-8-5.8-5.6 8-1.1z', Y)}
      ${body('<rect x="110" y="78" width="36" height="37" rx="5"/>', R, `<path d="M134 74h20v46h-20z" fill="${Rd}"/>`, false)}${line('M128 78v37M110 92h36', 3.4, Y)}${line('M128 78q-15-15-13-3 1 4 13 3 12 1 13-3 2-12-13 3')}`),
    home: () => box(`${ground}${burst(16, 32, Y)}${plus(144, 26, I)}${ring(144, 74, G)}
      ${body('<rect x="98" y="20" width="15" height="28" rx="2"/>', B, '', false)}${body('<path d="M32 58h90v48q0 9-9 9H41q-9 0-9-9z"/>', Y, `<path d="M104 52h26v70h-26z" fill="${Yd}"/>`)}
      ${body('<path d="M77 12l58 47q3 5-4 5H23q-7 0-4-5z"/>', R, `<path d="M77 8l70 60H94z" fill="${Rd}"/>`, false)}
      ${face('happy', 76, 86, 1.8)}
      ${at(138, 104, 0, 0.9, fill('M0 6c-12-9-16-15-10-21 5-4 9 0 10 3 1-3 5-7 10-3 6 6 2 12-10 21z', P))}`),
    // 超過 40 人：寫信過來＋日曆
    big: () => box(`${ground}${burst(20, 24, Y)}${plus(66, 24, I)}${ring(140, 104, G)}
      ${at(122, 38, 8, 0.95, body('<rect x="-32" y="-32" width="64" height="66" rx="8"/>', W, '', false) + fill('M-32-14v-10q0-8 8-8h48q8 0 8 8v10z', R) + line('M-16-39v13M16-39v13') + num(0, 3, '40+', 24))}
      ${body('<rect x="18" y="56" width="92" height="60" rx="8"/>', Y, `<path d="M94 50h24v72H94z" fill="${Yd}"/>`)}${line('M20 62l44 28 44-28')}${face('happy', 64, 102, 1.3)}`),
  };
})();
