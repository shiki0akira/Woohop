/*
 * 懲罰扭蛋機的題庫與按鈕文字（桌遊助手 tools/forfeits/，2026-12-25 上線 8 語）。一語一檔在 forfeit-bank/{lang}.mjs，元件在 assets/forfeits.js（Leader.forfeits）。
 * 一次抽兩顆：acts「做什麼」×hows「怎麼做」，任兩個都要能搭。寫新題目的原則：
 *   - 動作一律要開口說話，這樣配哪一種做法都好笑
 *   - 好笑但不丟臉：不做羞恥、情侶、喝酒類，第一次見面的人也能做
 * 各語言照當地生活另寫，不要逐句翻譯；頁面文案寫「900 種」，所以每種語言都要 30×30。
 */
import l0 from './forfeit-bank/zh-TW.mjs';
import l1 from './forfeit-bank/zh-CN.mjs';
import l2 from './forfeit-bank/en.mjs';
import l3 from './forfeit-bank/ja.mjs';
import l4 from './forfeit-bank/ko.mjs';
import l5 from './forfeit-bank/de.mjs';
import l6 from './forfeit-bank/fr.mjs';
import l7 from './forfeit-bank/es.mjs';

export const FORFEITS = { 'zh-TW': l0, 'zh-CN': l1, en: l2, ja: l3, ko: l4, de: l5, fr: l6, es: l7 };

// 建置時檢查：題數、沒有重複、按鈕文字跟繁中一樣齊
export function checkForfeits() {
  const keys = (o) => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v).map((x) => `${k}.${x}`) : [k])).sort();
  for (const [lang, b] of Object.entries(FORFEITS)) {
    for (const list of [Object.values(b.acts).flat(), b.hows]) {
      if (list.length !== 30 || new Set(list).size !== 30) throw new Error(`forfeit-bank/${lang}：動作和做法都要剛好 30 個、不能重複（現在 ${new Set(list).size}）`);
    }
    if (['easy', 'fun', 'hard'].some((l) => !b.acts[l]?.length)) throw new Error(`forfeit-bank/${lang}：三種程度都要有題目`);
    if (keys(b.ui).join() !== keys(FORFEITS['zh-TW'].ui).join()) throw new Error(`forfeit-bank/${lang}：按鈕文字跟 zh-TW 對不上`);
  }
}
