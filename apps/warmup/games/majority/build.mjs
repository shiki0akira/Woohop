/*
 * 多數決的建置設定。共用的流程在 ../../scripts/build.js，這裡只放這個遊戲不一樣的地方。
 */

import { choicesFor, checkChoices } from '../../../homepage/src/choice-bank.mjs';

// sitemap 的 lastmod：**內容真的有變才手動改**
export const CONTENT_UPDATED = '2026-12-17';

// 每個語言長度要一樣的清單
export const LIST_KEYS = ['ruleCards', 'rulesFacts', 'rulesHowSteps', 'rulesLeadSteps'];

// 題目是全站共用的選擇題題庫（apps/homepage/src/choice-bank.mjs，桌遊助手的二選一題目也用，2026-12-17 改用）
export const RAW_TOKENS = ['choicesJson'];

export function tokens({ lang, toScriptJson }) {
  return { choicesJson: toScriptJson(choicesFor(lang)) };
}

export function gameBar({ page, strings }) {
  // 只有倒數的嗶聲，沒有配樂；玩法頁沒有聲音，不放開關
  return { musicLabel: page.dir === 'rules' ? '' : strings.soundLabel };
}

// 類型代號各語言一樣、每題 2～4 個選項、範圍題版本格式對（choice-bank.mjs 的 checkChoices）
export function check() {
  checkChoices();
}
