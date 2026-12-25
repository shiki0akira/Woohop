/*
 * 默契大考驗的建置設定。共用的流程在 ../../scripts/build.js，這裡只放這個遊戲不一樣的地方。
 */

import { QUESTIONS, checkQuestions } from './app/questions.js';
import { choicesFor, checkChoices, optionsOf } from '../../../homepage/src/choice-bank.mjs';

// sitemap 的 lastmod：**內容真的有變才手動改**
export const CONTENT_UPDATED = '2026-12-25';

export const LIST_KEYS = ['ruleCards', 'ruleCardsTimed', 'rulesFacts', 'rulesHowSteps', 'rulesLeadSteps'];

export const RAW_TOKENS = ['questionsJson'];

// 傳炸彈混著出的二選一不出感情題：是兩個人在大家面前答，容易尷尬
const EASY_SKIP = ['love'];

export function tokens({ lang, toScriptJson }) {
  const easy = choicesFor(lang)
    .filter(([id]) => !EASY_SKIP.includes(id))
    .flatMap(([, , list]) => list)
    .map((q) => [q[0], ...(optionsOf(q, 2) || [])])
    .filter((q) => q.length === 3);
  const seen = new Set();
  const unique = easy.filter((q) => !seen.has(q[0]) && seen.add(q[0]));
  return { questionsJson: toScriptJson({ ...QUESTIONS[lang], easy: unique }) };
}

export function gameBar({ page, strings }) {
  // 滴答、倒數、爆炸、拉霸共用一顆聲音開關；玩法頁沒有聲音，不放
  return { musicLabel: page.dir === 'rules' ? '' : strings.soundLabel };
}

export function check({ LANGS }) {
  checkQuestions(LANGS);
  checkChoices();
}
