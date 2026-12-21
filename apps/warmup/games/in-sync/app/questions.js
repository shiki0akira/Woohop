/*
 * 默契大考驗的題庫。兩種題目：
 *   same  想一樣的：兩個人都講自己想到的，講一樣才過。題目要「容易撞答案」——
 *         一想就只有幾個熱門答案，不要「說一種水果」這種太開放的。
 *   mate  問隊友的：{p} 會換成「左邊這位／右邊這位」（隨機），兩個人同時說那個人的答案。
 *         本人要能馬上回答、答案要短（一個詞、一個數字），隊友要猜得到。
 *
 * 共同規則：一句話念得完、答案短；不問體重、外貌、收入、感情、年紀這類會尷尬的。
 * 傳炸彈混著出的二選一不在這裡，用共用題庫 apps/homepage/src/choice-bank.mjs（見 build.mjs）。
 * 每種語言一個檔（app/questions/{lang}.js），各自寫（當地的東西），不是逐字翻譯，題數可以不同。
 */

import zhTW from './questions/zh-TW.js';
import en from './questions/en.js';
import de from './questions/de.js';
import fr from './questions/fr.js';
import ja from './questions/ja.js';
import ko from './questions/ko.js';
import es from './questions/es.js';
import zhCN from './questions/zh-CN.js';

export const QUESTIONS = { 'zh-TW': zhTW, en, de, fr, ja, ko, es, 'zh-CN': zhCN };

export function checkQuestions(langs) {
  for (const lang of langs) {
    const q = QUESTIONS[lang];
    if (!q) throw new Error(`questions.js 少了 ${lang} 的題目`);
    for (const kind of ['same', 'mate']) {
      if (!q[kind] || q[kind].length < 40) throw new Error(`${lang} 的 ${kind} 至少要 40 題`);
      if (new Set(q[kind]).size !== q[kind].length) throw new Error(`${lang} 的 ${kind} 有重複的題目`);
    }
    const bad = q.mate.find((t) => t.split('{p}').length !== 2) || q.same.find((t) => t.includes('{p}'));
    if (bad) throw new Error(`${lang} 的「${bad}」：mate 每題剛好一個 {p}，same 不能有`);
  }
}
