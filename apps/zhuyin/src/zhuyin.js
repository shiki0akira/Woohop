/*
 * 中文 → 每個字的注音第一個符號（護髮油 → ㄏㄈㄧ）。拼音交給 pinyin-pro（繁體也認得），
 * 這裡只把拼音的聲母（沒有聲母就看韻母開頭）換成注音。破音字會猜錯（銀行 → ㄧㄒ），所以畫面上一定讓人自己改。
 * 英文字、數字照留第一個字（Switch 遊戲 → Sㄧㄒ）。
 */
import { pinyin } from 'pinyin-pro';

const INITIALS = {
  b: 'ㄅ', p: 'ㄆ', m: 'ㄇ', f: 'ㄈ', d: 'ㄉ', t: 'ㄊ', n: 'ㄋ', l: 'ㄌ',
  g: 'ㄍ', k: 'ㄎ', h: 'ㄏ', j: 'ㄐ', q: 'ㄑ', x: 'ㄒ',
  zh: 'ㄓ', ch: 'ㄔ', sh: 'ㄕ', r: 'ㄖ', z: 'ㄗ', c: 'ㄘ', s: 'ㄙ',
};

// 沒有聲母的音節：y、w 開頭與單獨的韻母
function vowelSymbol(syl) {
  if (/^(yu|yong)/.test(syl)) return 'ㄩ';
  if (syl.startsWith('y')) return 'ㄧ';
  if (syl.startsWith('w')) return 'ㄨ';
  if (syl === 'er') return 'ㄦ';
  if (/^ai/.test(syl)) return 'ㄞ';
  if (/^ao/.test(syl)) return 'ㄠ';
  if (/^ang/.test(syl)) return 'ㄤ';
  if (/^an/.test(syl)) return 'ㄢ';
  if (/^a/.test(syl)) return 'ㄚ';
  if (/^ou/.test(syl)) return 'ㄡ';
  if (/^o/.test(syl)) return 'ㄛ';
  if (/^ei/.test(syl)) return 'ㄟ';
  if (/^eng/.test(syl)) return 'ㄥ';
  if (/^en/.test(syl)) return 'ㄣ';
  if (/^e/.test(syl)) return 'ㄜ';
  return '';
}

export function syllableToSymbol(syl) {
  const s = syl.toLowerCase().replace('ü', 'v');
  const two = s.slice(0, 2);
  if (INITIALS[two]) return INITIALS[two];
  if (INITIALS[s[0]]) return INITIALS[s[0]];
  return vowelSymbol(s);
}

const HAN = /\p{Script=Han}/u;

export function toZhuyin(text) {
  const src = String(text || '').trim().slice(0, 40);
  if (!src) return '';
  const chars = [...src];
  // nonZh: consecutive 會把連續的英文數字併成一段，中文字則一個字一段，跟原文逐段對齊
  const parts = pinyin(src, { toneType: 'none', type: 'array', nonZh: 'consecutive' });
  let out = '';
  let i = 0;
  for (const part of parts) {
    const c = chars[i];
    if (c !== undefined && HAN.test(c)) {
      out += syllableToSymbol(part);
      i += 1;
    } else {
      // 非中文的一段：取第一個英文字母或數字，空白、符號略過
      const m = part.match(/[A-Za-z0-9]/);
      if (m) out += m[0].toUpperCase();
      i += [...part].length;
    }
  }
  return out.slice(0, MAX_ZHUYIN);
}

export const MAX_ZHUYIN = 10;
// 送出時檢查：注音符號（ㄅ～ㄩ）、英文大寫、數字
export const ZHUYIN_RE = /^[ㄅ-ㄩA-Z0-9]{1,10}$/;
