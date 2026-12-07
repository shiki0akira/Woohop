/*
 * 語言設定與文案的匯總點（照兩真一假）。先只有繁中：新遊戲先做 zh-TW，老闆確認再補其他語言。
 * 加語言 = locales/ 加一個檔 + LANGS 加代碼，src/worker.js 的 LANGS 也要加。
 */
import zhTW from './locales/zh-TW.js';

export const LANGS = ['zh-TW'];
export const DEFAULT_LANG = 'zh-TW';

export const LOCALE_LABELS = { 'zh-TW': '繁體中文' };

export const ORIGIN = 'https://www.vibeweb100.com';
// 正式網域的頁面由 Vercel 代理，API 直連 Worker 自己的網址
export const WORKER_ORIGIN = 'https://woohop-zhuyin.shiki0akira.workers.dev';

export const BASE_PATH = '/gift/zhuyin';
export const PROJECT_ID = 'zhuyin';

export const STRINGS = { 'zh-TW': zhTW };
