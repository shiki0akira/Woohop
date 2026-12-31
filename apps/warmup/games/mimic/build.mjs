/*
 * 聲音模仿的建置設定。共用的流程在 ../../scripts/build.js，這裡只放這個遊戲不一樣的地方。
 */

import { readFileSync } from 'node:fs';
import './app/sounds.js';
import { LINK, RANDOM } from './app/link-strings.js';

// 出題傳給朋友的畫面（app/link.html）：切成幾段放進 template，沒有文案的語言整段不放
const LINK_PARTS = Object.fromEntries(
  readFileSync(new URL('./app/link.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n').split(/<!-- @(\w+) -->\n/).slice(1)
    .reduce((list, x, i, all) => (i % 2 ? list : [...list, [x, all[i + 1]]]), []),
);

// sitemap 的 lastmod：**內容真的有變才手動改**
export const CONTENT_UPDATED = '2026-12-29';

// app.js 以外要一起複製的程式
export const APP_FILES = ['sounds.js', 'score.js', 'stage.js', 'story.js', 'link.js'];

// 每個語言長度要一樣的清單
export const LIST_KEYS = ['ruleCards', 'ruleCardsOwn', 'words', 'rulesFacts', 'rulesHowSteps', 'rulesLeadSteps', 'rulesScoreSteps', 'aboutText', 'faq'];

export const RAW_TOKENS = ['rulesScoreList', 'rulesCreditsList', 'aboutHtml', 'soundsListHtml', 'faqHtml', 'ideasListHtml', 'linkJson', ...Object.keys(LINK_PARTS)];

// 玩法頁「可以學哪些聲音」的分組；沒列到的算搞笑音效
const ANIMALS = ['cat', 'kitten', 'happycat', 'eggcat', 'catfight', 'hiss', 'goat', 'cow', 'rooster', 'duck', 'frog', 'owl', 'cuckoo', 'crow', 'donkey', 'mosquito'];
const THINGS = ['ambulance', 'police', 'train', 'trainhorn', 'motorbike', 'elise', 'maiden', 'microwave', 'alarm', 'spring', 'falling', 'door'];

// CC BY 的聲音一定要標出處（SOUNDS.md 有全部的來源）：[檔案, 原名, 作者, Freesound 編號]
const CREDITS = [
  ['happycat', 'HappyCat.wav', 'HerbertBoland', 28305],
  ['boing', 'Comedic Boing, A.wav', 'InspectorJ (www.jshaw.co.uk)', 345689],
  ['partyhorn', 'Free Dancehall Air Horn Sound Effect (EFX)', 'neilyhype', 557337],
];

export function check({ LANGS, STRINGS }) {
  for (const [lang, s] of Object.entries(LINK)) {
    const missing = Object.keys(LINK['zh-TW']).filter((k) => !s[k]);
    if (missing.length) throw new Error(`${lang} 的 link-strings 少了：${missing.join(', ')}`);
  }
  for (const lang of LANGS) {
    for (const { id, langs } of globalThis.MimicSounds.LIST) {
      if ((!langs || langs.includes(lang)) && !STRINGS[lang].sounds[id]) throw new Error(`${lang} 的 sounds 少了 ${id} 的名稱`);
    }
  }
}

export function gameBar() {
  // 沒有配樂：會蓋掉要學的聲音，也會被錄進去
  return { musicLabel: '' };
}

export function tokens({ lang, strings, escapeHtml, toScriptJson }) {
  const link = LINK[lang] && { ...LINK[lang], ...RANDOM[lang] };
  // <!--[random]--> 到 <!--[/random]-->：玩別人的題，只有寫好文案的語言才放
  const random = (html) => html.replace(/<!--\[random\]-->([\s\S]*?)<!--\[\/random\]-->\n?/g, RANDOM[lang] ? '$1' : '');
  const linkPart = (html) => (link ? random(html).replace(/\{\{(\w+)\}\}/g, (all, k) => {
    const text = link[k] || strings[k]; // 公布分數那塊的字跟主畫面共用
    if (!text) throw new Error(`link.html 用了 {{${k}}}，link-strings.js 沒有`);
    return escapeHtml(text);
  }) : '');
  const ids = globalThis.MimicSounds.LIST.filter(({ langs }) => !langs || langs.includes(lang)).map(({ id }) => id);
  const chips = (names) => `<ul class="chips">${names.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>`;
  const group = (label, list) => `<h3>${escapeHtml(label)}</h3>${chips(list.map((id) => strings.sounds[id]))}`;
  return {
    linkJson: toScriptJson(link || null),
    ...Object.fromEntries(Object.entries(LINK_PARTS).map(([k, html]) => [k, linkPart(html)])),
    aboutHtml: strings.aboutText.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n            '),
    soundsIntro: strings.soundsText.replace('{n}', ids.length),
    soundsListHtml: [
      group(strings.groupAnimals, ANIMALS.filter((id) => ids.includes(id))),
      group(strings.groupThings, THINGS.filter((id) => ids.includes(id))),
      group(strings.groupFunny, ids.filter((id) => !ANIMALS.includes(id) && !THINGS.includes(id))),
    ].join('\n            '),
    faqHtml: strings.faq.map(([q, a]) => `<details><summary>${escapeHtml(q)}</summary><p>${escapeHtml(a)}</p></details>`).join('\n              '),
    ideasListHtml: chips([...strings.ideas.hot, ...strings.ideas.more]),
    rulesScoreList: strings.rulesScoreSteps.map((s) => `<li>${escapeHtml(s)}</li>`).join('\n          '),
    rulesCreditsList: CREDITS.map(([id, title, author, no]) => `<li>${escapeHtml(strings.sounds[id])} – <a href="https://freesound.org/s/${no}/" target="_blank" rel="noopener">${escapeHtml(title)}</a> · ${escapeHtml(author)} · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></li>`).join('\n          '),
  };
}
