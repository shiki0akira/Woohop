/*
 * 各語言的「題目縮寫」（老闆 12/07 定案）。存進 player.zhuyin 欄位（欄位名沿用，內容依活動語言而不同）：
 *   zh-TW 注音：每個字的第一個注音（護髮油 → ㄏㄈㄧ），自動帶、可以改（破音字）
 *   zh-CN 拼音首字母（保温杯 → BWB），自動帶、可以改（多音字）
 *   ko    초성（보온병 → ㅂㅇㅂ），從想要的東西直接算，不用改
 *   ja    よみがなの頭文字＋字數（すいとう → す___），玩家填讀音（漢字讀音算不準）
 *   en/de/fr/es 每個字的字首＋空格數（Scented Candle → S______ C_____），像 Hangman，從想要的東西直接算
 * 「_」是空格子、「 」是字跟字之間的間隔，畫面和信件都照這個畫方塊。
 */
import { pinyin } from 'pinyin-pro';
import { toZhuyin, ZHUYIN_RE } from './zhuyin.js';

export const BLANK = '_';
const MAX_CODE = 30;
const MAX_READING = 15;

// 每個語言用哪種方式（edit／auto／reading）寫在 app/locales/{lang}.js 的 codeMode，前端照那個顯示輸入框

const HAN = /\p{Script=Han}/u;

// 簡中：每個漢字取拼音第一個字母；英文數字取那一段的第一個字
export function toPinyinInitials(text) {
  const src = String(text || '').trim().slice(0, 40);
  if (!src) return '';
  const chars = [...src];
  const parts = pinyin(src, { toneType: 'none', type: 'array', nonZh: 'consecutive' });
  let out = '';
  let i = 0;
  for (const part of parts) {
    const c = chars[i];
    if (c !== undefined && HAN.test(c)) {
      const m = part.match(/[a-zü]/i);
      if (m) out += m[0].replace('ü', 'v').toUpperCase();
      i += 1;
    } else {
      const m = part.match(/[A-Za-z0-9]/);
      if (m) out += m[0].toUpperCase();
      i += [...part].length;
    }
  }
  return out.slice(0, 10);
}

// 韓文：每個音節的초성，字跟字之間留空白；英文數字取那一段的第一個字
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
export function toChosung(text) {
  const words = String(text || '').trim().slice(0, 40).split(/\s+/).filter(Boolean);
  const out = words
    .map((word) => {
      let w = '';
      let inLatin = false;
      for (const ch of word) {
        const code = ch.codePointAt(0);
        if (code >= 0xac00 && code <= 0xd7a3) {
          w += CHO[Math.floor((code - 0xac00) / 588)];
          inLatin = false;
        } else if (/[ㄱ-ㅎ]/.test(ch)) {
          w += ch;
          inLatin = false;
        } else if (/[A-Za-z0-9]/.test(ch)) {
          if (!inLatin) w += ch.toUpperCase();
          inLatin = true;
        } else {
          inLatin = false;
        }
      }
      return w;
    })
    .filter(Boolean)
    .join(' ');
  return out.slice(0, 20).trim();
}

// 日文：讀音（平假名或片假名都可以）→ 平假名，不能轉的回空字串
export function cleanReading(value) {
  const kana = String(value ?? '')
    .replace(/\s+/g, '')
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .slice(0, MAX_READING);
  return /^[ぁ-ゖ][ぁ-ゖー]*$/.test(kana) ? kana : '';
}

export function toKanaCode(reading) {
  const kana = [...cleanReading(reading)];
  if (!kana.length) return '';
  return kana[0] + BLANK.repeat(kana.length - 1);
}

// 歐語：每個字的第一個字母大寫＋其餘字母換成空格子
export function toInitials(text) {
  const words = String(text || '').trim().split(/[\s\-–—_/+&]+/).filter(Boolean);
  const out = words
    .map((word) => {
      const letters = [...word].filter((ch) => /[\p{L}\p{N}]/u.test(ch));
      if (!letters.length) return '';
      const up = letters[0].toLocaleUpperCase();
      return ([...up].length === 1 ? up : letters[0]) + BLANK.repeat(letters.length - 1);
    })
    .filter(Boolean)
    .join(' ');
  return out.length > MAX_CODE ? '' : out;
}

// 自動帶（/api/zhuyin?lang=&text=）：edit 模式給預設值、auto 模式就是答案、reading 模式 text 是讀音
export function suggestCode(lang, text) {
  if (lang === 'zh-TW') return toZhuyin(text);
  if (lang === 'zh-CN') return toPinyinInitials(text);
  if (lang === 'ko') return toChosung(text);
  if (lang === 'ja') return toKanaCode(text);
  return toInitials(text);
}

// 送出時決定題目：edit 模式用玩家改過的，auto 從想要的東西算，reading 從讀音算。不合格回 ''
export function codeFor(lang, { want, zhuyin, reading }) {
  if (lang === 'zh-TW') {
    const z = String(zhuyin ?? '').replace(/\s+/g, '').toUpperCase();
    return ZHUYIN_RE.test(z) ? z : '';
  }
  if (lang === 'zh-CN') {
    const z = String(zhuyin ?? '').replace(/\s+/g, '').toUpperCase();
    return /^[A-Z0-9]{1,10}$/.test(z) ? z : '';
  }
  if (lang === 'ja') return toKanaCode(reading);
  return suggestCode(lang, want);
}
