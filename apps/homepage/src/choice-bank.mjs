/*
 * 選擇題題庫（全站共用，2026-12-17）：二選一、三選一、四選一的生活題、想法題、感情題。
 * 用到的地方：桌遊助手「二選一・多數決題目」（tools/this-or-that/）、多數決（apps/warmup/games/majority）。
 *
 * 一題的寫法：[題目, 選項 1, 選項 2, (選項 3), (選項 4), (範圍題的 2／3 個選項版本)]
 * - 選項至少 2 個、最多 4 個。只要 N 個選項時取前 N 個，所以**前兩個要最勢均力敵**，前兩個本身就要是一道好的二選一。
 * - 選項要互斥：會兩個都選的題目（「聖誕節你會？交換禮物／吃大餐」）改問「比較想／最常」。
 * - 範圍題（時間、熟度、甜度、溫度⋯）只取前幾個會漏掉一段（「10 點前／10 點到中午」少了中午以後），
 *   最後一項另外寫 { 2: [2 個], 3: [3 個] }，每個版本都要涵蓋所有人。
 *
 * 分類：[代號, 名稱, 題目[], 預設不勾?]。目前全部預設勾選（12/17 老闆：預設全選，感情類要避開的場合自己取消）。
 * 每種語言各自寫（例如日文的夜市題換成當地的東西），不是逐字翻譯；分類代號要一樣，題數可以不同。
 * checkChoices()（build 時）守著：分類代號一致、每題 2～4 個選項、範圍題版本的格式、類內沒有重複題目、每類至少 10 題。
 */

// 一語一檔（src/choice-bank/{lang}.mjs），題數可以不同
import zh_TW from './choice-bank/zh-TW.mjs';
import zh_CN from './choice-bank/zh-CN.mjs';
import en from './choice-bank/en.mjs';
import ja from './choice-bank/ja.mjs';
import ko from './choice-bank/ko.mjs';
import de from './choice-bank/de.mjs';
import fr from './choice-bank/fr.mjs';
import es from './choice-bank/es.mjs';

export const CHOICES = { 'zh-TW': zh_TW, 'zh-CN': zh_CN, 'en': en, 'ja': ja, 'ko': ko, 'de': de, 'fr': fr, 'es': es };

// 這一題給 N 個選項時的樣子；這題選項不夠 N 個就回 null
export function optionsOf(q, n) {
  const last = q[q.length - 1];
  const variants = last && typeof last === 'object' && !Array.isArray(last) ? last : null;
  const opts = q.slice(1, variants ? -1 : undefined);
  if (opts.length < n) return null;
  return (variants && variants[n]) || opts.slice(0, n);
}

// 這個語言的題庫：[[代號, 分類名稱, 題目[], 預設不勾], ...]
export const choicesFor = (lang) => CHOICES[lang] || CHOICES['zh-TW'];

export function checkChoices() {
  const ref = CHOICES['zh-TW'].map(([id]) => id).join();
  for (const [lang, cats] of Object.entries(CHOICES)) {
    if (cats.map(([id]) => id).join() !== ref) throw new Error(`choice-bank：${lang} 的分類代號跟 zh-TW 不一樣`);
    for (const [id, , qs] of cats) {
      if (qs.length < 10) throw new Error(`choice-bank：${lang} 的 ${id} 只有 ${qs.length} 題，至少要 10 題`);
      const seen = new Set();
      for (const q of qs) {
        if (seen.has(q[0])) throw new Error(`choice-bank：${lang} 的 ${id} 有重複的題目「${q[0]}」`);
        seen.add(q[0]);
        const last = q[q.length - 1];
        const variants = last && typeof last === 'object' ? last : null;
        const opts = q.slice(1, variants ? -1 : undefined);
        if (opts.length < 2 || opts.length > 4 || opts.some((o) => typeof o !== 'string' || !o)) throw new Error(`choice-bank：${lang}「${q[0]}」要有 2～4 個選項`);
        if (new Set(opts).size !== opts.length) throw new Error(`choice-bank：${lang}「${q[0]}」選項重複`);
        if (variants) {
          if (opts.length !== 4) throw new Error(`choice-bank：${lang}「${q[0]}」有範圍版本的題目要寫滿 4 個選項`);
          for (const n of [2, 3]) {
            if (!Array.isArray(variants[n]) || variants[n].length !== n) throw new Error(`choice-bank：${lang}「${q[0]}」的範圍版本 ${n} 要剛好 ${n} 個選項`);
          }
        }
      }
    }
  }
}
