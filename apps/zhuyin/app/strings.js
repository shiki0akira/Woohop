/*
 * 語言設定與文案的匯總點（照兩真一假）。各語言的題目縮寫方式不同（src/codes.js、locales 的 codeMode）。
 * 加語言 = locales/ 加一個檔 + LANGS 加代碼，src/worker.js 的 LANGS 也要加。
 */
import zhTW from './locales/zh-TW.js';
import en from './locales/en.js';
import de from './locales/de.js';
import fr from './locales/fr.js';
import ja from './locales/ja.js';
import ko from './locales/ko.js';
import es from './locales/es.js';
import zhCN from './locales/zh-CN.js';

export const LANGS = ['zh-TW', 'en', 'de', 'fr', 'ja', 'ko', 'es', 'zh-CN'];
export const DEFAULT_LANG = 'zh-TW';

export const LOCALE_LABELS = {
  'zh-TW': '繁體中文', en: 'English', de: 'Deutsch', fr: 'Français', ja: '日本語', ko: '한국어', es: 'Español', 'zh-CN': '简体中文',
};

export const ORIGIN = 'https://www.vibeweb100.com';
// 正式網域的頁面由 Vercel 代理，API 直連 Worker 自己的網址
export const WORKER_ORIGIN = 'https://woohop-zhuyin.shiki0akira.workers.dev';

export const BASE_PATH = '/gift/zhuyin';
export const PROJECT_ID = 'zhuyin';

export const STRINGS = { 'zh-TW': zhTW, en, de, fr, ja, ko, es, 'zh-CN': zhCN };
