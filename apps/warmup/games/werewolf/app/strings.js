/*
 * 語言設定與文案的匯總點。實際文案在 app/locales/{lang}.js。
 * 2026-12-15 繁中先做，老闆確認後同日補齊 7 語（外語名照各地叫法：日人狼ゲームGMアシスト、韓늑대인간 게임、簡中狼人杀法官助手⋯）。
 * 旁白台詞在 locale 的 lines，每一句對應一個預錄音檔 public/audio/{lang}/{id}.mp3（voice.mjs 產生）。
 */

import zhTW from './locales/zh-TW.js';
import en from './locales/en.js';
import ja from './locales/ja.js';
import ko from './locales/ko.js';
import de from './locales/de.js';
import fr from './locales/fr.js';
import es from './locales/es.js';
import zhCN from './locales/zh-CN.js';

export const LANGS = ['zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'zh-CN'];
export const DEFAULT_LANG = 'zh-TW';

export const ORIGIN = 'https://www.vibeweb100.com';
export const BASE_PATH = '/werewolf';

const LOCALES = { 'zh-TW': zhTW, en, ja, ko, de, fr, es, 'zh-CN': zhCN };

export const STRINGS = Object.fromEntries(LANGS.map((lang) => [lang, LOCALES[lang]]));
