/*
 * 語言設定與文案的匯總點。實際文案在 app/locales/{lang}.js，一個語言一個檔。
 * 新遊戲先做繁中，老闆確認後才補其他 7 語（記憶 new-games-zh-tw-first）。
 */

import zhTW from './locales/zh-TW.js';

export const LANGS = ['zh-TW'];
export const DEFAULT_LANG = 'zh-TW';

export const ORIGIN = 'https://www.vibeweb100.com';
export const BASE_PATH = '/majority';

export const STRINGS = {
  'zh-TW': zhTW,
};
