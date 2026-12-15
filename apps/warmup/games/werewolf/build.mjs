/*
 * 狼人殺主持人助手的建置設定。共用的流程在 ../../scripts/build.js，這裡只放這個遊戲不一樣的地方。
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// sitemap 的 lastmod：**內容真的有變才手動改**
export const CONTENT_UPDATED = '2026-12-15';

// 每個語言長度要一樣的清單
export const LIST_KEYS = ['ruleCards', 'rulesFacts', 'rulesHowSteps', 'rulesLeadSteps'];

// 旁白台詞：每一句都要有音檔（public/audio/{lang}/{id}.mp3），少了就擋
export function check({ LANGS, STRINGS }) {
  for (const lang of LANGS) {
    for (const id of Object.keys(STRINGS[lang].lines)) {
      const f = fileURLToPath(new URL(`./public/audio/${lang}/${id}.mp3`, import.meta.url));
      if (!existsSync(f)) throw new Error(`${lang} 的旁白「${id}」沒有音檔，跑 node games/werewolf/voice.mjs ${lang} ${id}`);
    }
  }
}

export function gameBar({ page, strings }) {
  // 頂欄的喇叭開關＝旁白語音（關掉就只看台詞）；開場用 CSS 藏起來。玩法頁沒有
  return { musicLabel: page.dir === 'rules' ? '' : strings.voiceLabel };
}
