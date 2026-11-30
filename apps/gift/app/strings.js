/*
 * 語言設定與文案的匯總點。實際文案在 app/locales/{lang}.js，一個語言一個檔（照數字默契排排站）。
 *
 * ⚠️ 2026-11-27 只有繁體中文（老闆確認繁中版之後才補其他 7 語）。src/worker.js 的 LANGS 也只有 zh-TW，補語言時兩邊一起改。
 * 外語名要先查各地交換禮物的叫法（英文 White Elephant／Secret Santa、日文プレゼント交換⋯⋯），拍賣會玩法各地不一定有。
 */

import zhTW from './locales/zh-TW.js';

export const LANGS = ['zh-TW'];
export const DEFAULT_LANG = 'zh-TW';

export const LOCALE_LABELS = {
  'zh-TW': '繁體中文',
};

export const ORIGIN = 'https://www.vibeweb100.com';

// 跟搶答一樣：正式網域的頁面由 Vercel 代理，API 與 WebSocket 直連 Worker 自己的網址
export const WORKER_ORIGIN = 'https://woohop-gift.shiki0akira.workers.dev';

export const BASE_PATH = '/gift/auction'; // 交換禮物系列：每款一個網址，這款是拍賣會（老闆 11/28）
export const PROJECT_ID = 'gift';

export const STRINGS = {
  'zh-TW': zhTW,
};
