/*
 * 語言設定與文案的匯總點（照數字默契排排站）。實際文案在 app/locales/{lang}.js，一個語言一個檔。
 *
 * 2026-12-08 先做繁中，2026-12-14 補齊 8 語（日文名「ビンゴ大会」老闆定）。src/worker.js 的 LANGS 要跟這裡一致。
 * key 少了或多了 build 會直接失敗（scripts/build.js 的 checkStrings）。少數決題庫 minorityQs 各語言自己寫、不用一樣多。
 */

import zhTW from './locales/zh-TW.js';
import en from './locales/en.js';
import de from './locales/de.js';
import fr from './locales/fr.js';
import ja from './locales/ja.js';
import ko from './locales/ko.js';
import es from './locales/es.js';
import zhCN from './locales/zh-CN.js';
// 共用小遊戲（apps/minis，摸彩券作戰也用同一份）的文案
import miniZhTW from '../../minis/locales/zh-TW.js';
import miniEn from '../../minis/locales/en.js';
import miniDe from '../../minis/locales/de.js';
import miniFr from '../../minis/locales/fr.js';
import miniJa from '../../minis/locales/ja.js';
import miniKo from '../../minis/locales/ko.js';
import miniEs from '../../minis/locales/es.js';
import miniZhCN from '../../minis/locales/zh-CN.js';

export const LANGS = ['zh-TW', 'en', 'de', 'fr', 'ja', 'ko', 'es', 'zh-CN'];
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
  'zh-TW': { ...miniZhTW, ...zhTW },
  en: { ...miniEn, ...en },
  de: { ...miniDe, ...de },
  fr: { ...miniFr, ...fr },
  ja: { ...miniJa, ...ja },
  ko: { ...miniKo, ...ko },
  es: { ...miniEs, ...es },
  'zh-CN': { ...miniZhCN, ...zhCN },
};
