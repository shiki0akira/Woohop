/*
 * 語言設定與文案的匯總點（照數字默契排排站）。實際文案在 app/locales/{lang}.js，一個語言一個檔。
 *
 * 2026-12-08 先做繁中（老闆確認繁中版才做其他 7 語，見記憶 new-games-zh-tw-first）。
 * 補語言 = locales/ 加一個檔 + LANGS 加代碼，src/worker.js 的 LANGS 也要加；外語名照各地說法（記憶 localize-game-names-not-translate）。
 * key 少了或多了 build 會直接失敗（scripts/build.js 的 checkStrings）。少數決題庫 minorityQs 各語言自己寫、不用一樣多。
 */

import zhTW from './locales/zh-TW.js';

export const LANGS = ['zh-TW'];
export const DEFAULT_LANG = 'zh-TW';

export const LOCALE_LABELS = {
  'zh-TW': '繁體中文',
  en: 'English',
  de: 'Deutsch',
  fr: 'Français',
  ja: '日本語',
  ko: '한국어',
  es: 'Español',
  'zh-CN': '简体中文',
};

export const ORIGIN = 'https://www.vibeweb100.com';

// 正式網域的頁面由 Vercel 代理，API 與 WebSocket 直連 Worker 自己的網址
export const WORKER_ORIGIN = 'https://woohop-yearend.shiki0akira.workers.dev';

export const BASE_PATH = '/yearend/bingo';
export const PROJECT_ID = 'yearend-bingo';

export const STRINGS = {
  'zh-TW': zhTW,
};
