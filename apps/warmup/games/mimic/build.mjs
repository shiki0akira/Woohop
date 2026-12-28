/*
 * 聲音模仿的建置設定。共用的流程在 ../../scripts/build.js，這裡只放這個遊戲不一樣的地方。
 */

import './app/sounds.js';

// sitemap 的 lastmod：**內容真的有變才手動改**
export const CONTENT_UPDATED = '2026-12-28';

// app.js 以外要一起複製的程式
export const APP_FILES = ['sounds.js', 'score.js', 'stage.js'];

// 每個語言長度要一樣的清單
export const LIST_KEYS = ['ruleCards', 'ruleCardsOwn', 'words', 'rulesFacts', 'rulesHowSteps', 'rulesLeadSteps', 'rulesScoreSteps'];

export const RAW_TOKENS = ['rulesScoreList', 'rulesCreditsList'];

// CC BY 的聲音一定要標出處（SOUNDS.md 有全部的來源）：[檔案, 原名, 作者, Freesound 編號]
const CREDITS = [
  ['happycat', 'HappyCat.wav', 'HerbertBoland', 28305],
  ['boing', 'Comedic Boing, A.wav', 'InspectorJ (www.jshaw.co.uk)', 345689],
  ['partyhorn', 'Free Dancehall Air Horn Sound Effect (EFX)', 'neilyhype', 557337],
];

export function check({ LANGS, STRINGS }) {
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

export function tokens({ strings, escapeHtml }) {
  return {
    rulesScoreList: strings.rulesScoreSteps.map((s) => `<li>${escapeHtml(s)}</li>`).join('\n          '),
    rulesCreditsList: CREDITS.map(([id, title, author, no]) => `<li>${escapeHtml(strings.sounds[id])} – <a href="https://freesound.org/s/${no}/" target="_blank" rel="noopener">${escapeHtml(title)}</a> · ${escapeHtml(author)} · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></li>`).join('\n          '),
  };
}
