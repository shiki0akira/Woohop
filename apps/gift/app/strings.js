/*
 * 語言設定與文案的匯總點。實際文案在 app/locales/{lang}.js，一個語言一個檔（照數字默契排排站）。
 *
 * 2026-12-01 補齊 8 語（老闆 11/30 確認繁中版）。src/worker.js 的 LANGS 要跟這裡一致。
 * 外語名照各地交換禮物的叫法：英 Gift Auction、德 Wichtel-Auktion（Wichteln）、法 Enchères de cadeaux、
 * 西 Subasta de regalos（amigo invisible）、日 プレゼント交換オークション、韓 선물 교환 경매。
 * 「成語」題：日文四字熟語、韓文사자성어、簡中成語，歐語改成諺語／俗語。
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

// 跟搶答一樣：正式網域的頁面由 Vercel 代理，API 與 WebSocket 直連 Worker 自己的網址
export const WORKER_ORIGIN = 'https://woohop-gift.shiki0akira.workers.dev';

export const BASE_PATH = '/gift/auction'; // 交換禮物系列：每款一個網址，這款是拍賣會（老闆 11/28）
export const PROJECT_ID = 'gift';

// 天使與惡魔新加的文案（老闆 12/02）：繁中先做、老闆確認後才翻 7 語。
// 還沒翻的語言先借繁中（正式站天使與惡魔還沒開放，看不到），翻好放進各語言檔後這段就不會生效。
const PENDING_KEYS = Object.keys(zhTW).slice(Object.keys(zhTW).indexOf('roundChip'));
const pending = (lang) => Object.fromEntries(PENDING_KEYS.filter((k) => !(k in lang)).map((k) => [k, zhTW[k]]));

export const STRINGS = {
  'zh-TW': zhTW,
  en: { ...en, ...pending(en) },
  de: { ...de, ...pending(de) },
  fr: { ...fr, ...pending(fr) },
  ja: { ...ja, ...pending(ja) },
  ko: { ...ko, ...pending(ko) },
  es: { ...es, ...pending(es) },
  'zh-CN': { ...zhCN, ...pending(zhCN) },
};
