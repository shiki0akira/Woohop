/*
 * 語言設定與文案的匯總點。實際文案在 app/locales/{lang}.js，一個語言一個檔。
 * src/worker.js 的 LANGS 要跟這裡一致。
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
export const WORKER_ORIGIN = 'https://woohop-gift-steal.shiki0akira.workers.dev';

export const BASE_PATH = '/gift/steal'; // 交換禮物系列：拍賣會 /gift/auction、注音猜禮物 /gift/zhuyin、禮物爭奪戰 /gift/steal
export const PROJECT_ID = 'gift-steal';

export const STRINGS = { 'zh-TW': zhTW, en, de, fr, ja, ko, es, 'zh-CN': zhCN };
