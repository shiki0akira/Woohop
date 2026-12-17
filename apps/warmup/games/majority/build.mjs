/*
 * 多數決的建置設定。共用的流程在 ../../scripts/build.js，這裡只放這個遊戲不一樣的地方。
 */

// sitemap 的 lastmod：**內容真的有變才手動改**
export const CONTENT_UPDATED = '2026-12-16';

// 每個語言長度要一樣的清單（questions 各語言自己寫，可以不一樣多）
export const LIST_KEYS = ['ruleCards', 'rulesFacts', 'rulesHowSteps', 'rulesLeadSteps'];

export function gameBar({ page, strings }) {
  // 只有倒數的嗶聲，沒有配樂；玩法頁沒有聲音，不放開關
  return { musicLabel: page.dir === 'rules' ? '' : strings.soundLabel };
}

// 題目每題要有 4 個選項（主持人選 2～4 個時取前幾個）
export function check({ STRINGS, LANGS }) {
  for (const lang of LANGS) {
    const qs = STRINGS[lang].questions;
    qs.forEach((q, i) => {
      if (!Array.isArray(q) || (q.length !== 5 && q.length !== 6)) throw new Error(`majority ${lang} questions[${i}] 要是 [題目, 4 個選項, (範圍題的 2／3 個選項版本)]`);
      const v = q[5];
      if (v && !(Array.isArray(v[2]) && v[2].length === 2 && Array.isArray(v[3]) && v[3].length === 3)) throw new Error(`majority ${lang} questions[${i}] 第 6 項要是 { 2: [2 個], 3: [3 個] }`);
    });
  }
}
