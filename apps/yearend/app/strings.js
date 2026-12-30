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
import moreZhTW from '../../minis/locales/more.zh-TW.js';
import moreEn from '../../minis/locales/more.en.js';
import moreDe from '../../minis/locales/more.de.js';
import moreFr from '../../minis/locales/more.fr.js';
import moreJa from '../../minis/locales/more.ja.js';
import moreKo from '../../minis/locales/more.ko.js';
import moreEs from '../../minis/locales/more.es.js';
import moreZhCN from '../../minis/locales/more.zh-CN.js';
// 只玩一回合、沒有分數的說明句子，蓋掉 more 裡計分的那一份
import oneZhTW from '../../minis/locales/one.zh-TW.js';
import oneEn from '../../minis/locales/one.en.js';
import oneDe from '../../minis/locales/one.de.js';
import oneFr from '../../minis/locales/one.fr.js';
import oneJa from '../../minis/locales/one.ja.js';
import oneKo from '../../minis/locales/one.ko.js';
import oneEs from '../../minis/locales/one.es.js';
import oneZhCN from '../../minis/locales/one.zh-CN.js';

// 大房間才用到的文案
import big from '../../minis/locales/big.js';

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
  'zh-TW': { ...big['zh-TW'], ...moreZhTW, ...miniZhTW, ...oneZhTW, ...zhTW },
  en: { ...big.en, ...moreEn, ...miniEn, ...oneEn, ...en },
  de: { ...big.de, ...moreDe, ...miniDe, ...oneDe, ...de },
  fr: { ...big.fr, ...moreFr, ...miniFr, ...oneFr, ...fr },
  ja: { ...big.ja, ...moreJa, ...miniJa, ...oneJa, ...ja },
  ko: { ...big.ko, ...moreKo, ...miniKo, ...oneKo, ...ko },
  es: { ...big.es, ...moreEs, ...miniEs, ...oneEs, ...es },
  'zh-CN': { ...big['zh-CN'], ...moreZhCN, ...miniZhCN, ...oneZhCN, ...zhCN },
};
