/*
 * 摸彩券作戰的語言設定與文案匯總點（照賓果大亂鬥）。先做繁中，老闆確認後再補 7 語；src/worker.js 的 LANGS 要一致。
 */

import zhTW from './locales/zh-TW.js';
// 共用小遊戲（apps/minis）的文案；more 是還沒翻成 8 語的
import miniZhTW from '../../minis/locales/zh-TW.js';
import moreZhTW from '../../minis/locales/more.zh-TW.js';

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
export const WORKER_ORIGIN = 'https://woohop-raffle.shiki0akira.workers.dev';

export const BASE_PATH = '/yearend/raffle';
export const PROJECT_ID = 'yearend-raffle';

export const STRINGS = { 'zh-TW': { ...miniZhTW, ...moreZhTW, ...zhTW } };
