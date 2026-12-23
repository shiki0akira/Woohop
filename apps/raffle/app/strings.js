/*
 * 摸彩券作戰的語言設定與文案匯總點（照賓果大亂鬥）。2026-12-23 補齊 8 語；src/worker.js 的 LANGS 要一致。
 * 實際文案在 app/locales/{lang}.js；小遊戲的在共用的 apps/minis/locales（more 是摸彩券作戰才有的）。
 */

import zhTW from './locales/zh-TW.js';
import en from './locales/en.js';
import de from './locales/de.js';
import fr from './locales/fr.js';
import ja from './locales/ja.js';
import ko from './locales/ko.js';
import es from './locales/es.js';
import zhCN from './locales/zh-CN.js';
import miniZhTW from '../../minis/locales/zh-TW.js';
import miniEn from '../../minis/locales/en.js';
import miniDe from '../../minis/locales/de.js';
import miniFr from '../../minis/locales/fr.js';
import miniJa from '../../minis/locales/ja.js';
import miniKo from '../../minis/locales/ko.js';
import miniEs from '../../minis/locales/es.js';
import miniZhCN from '../../minis/locales/zh-CN.js';
import moreZhTW from '../../minis/locales/more.zh-TW.js';
import moreEn from '../../minis/locales/more.en.js';
import moreDe from '../../minis/locales/more.de.js';
import moreFr from '../../minis/locales/more.fr.js';
import moreJa from '../../minis/locales/more.ja.js';
import moreKo from '../../minis/locales/more.ko.js';
import moreEs from '../../minis/locales/more.es.js';
import moreZhCN from '../../minis/locales/more.zh-CN.js';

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
export const WORKER_ORIGIN = 'https://woohop-raffle.shiki0akira.workers.dev';

export const BASE_PATH = '/yearend/raffle';
export const PROJECT_ID = 'yearend-raffle';

export const STRINGS = {
  'zh-TW': { ...miniZhTW, ...moreZhTW, ...zhTW },
  en: { ...miniEn, ...moreEn, ...en },
  de: { ...miniDe, ...moreDe, ...de },
  fr: { ...miniFr, ...moreFr, ...fr },
  ja: { ...miniJa, ...moreJa, ...ja },
  ko: { ...miniKo, ...moreKo, ...ko },
  es: { ...miniEs, ...moreEs, ...es },
  'zh-CN': { ...miniZhCN, ...moreZhCN, ...zhCN },
};
