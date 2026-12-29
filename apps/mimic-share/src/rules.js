// 檢查與整理輸入的規則，不碰 Cloudflare 的東西，可以直接跑測試
export const KEEP_DAYS = 30;
export const MAX_SEC = 5;
export const MAX_TAKES = 200;
export const MAX_NAME = 12;
export const LANGS = ['zh-TW', 'en', 'de', 'fr', 'ja', 'ko', 'es', 'zh-CN'];

const RATE = 22050; // 網頁 wavOf() 輸出的格式：22050Hz、單聲道、16 位元，5 秒約 220KB
export const MAX_WAV = 44 + Math.ceil(RATE * 2 * (MAX_SEC + 0.4)); // 錄音機會多錄一點點，留 0.4 秒

export const MAX_PIC = 300 * 1024; // 網頁縮好的 jpg，link.js 的 shrink() 壓到 250KB 以內

// 只收 jpg：檔頭檔尾都要對。圖片一律用 image/jpeg＋nosniff 送出去，裡面塞別的東西也不會被當網頁打開
export function isJpeg(buffer) {
  if (!buffer || buffer.byteLength < 100 || buffer.byteLength > MAX_PIC) return false;
  const b = new Uint8Array(buffer);
  return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9;
}

export function cleanName(value) {
  // eslint-disable-next-line no-control-regex
  const name = String(value ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(name).slice(0, MAX_NAME).join('');
}

// @ 後面每一段都要有字：a@.com.tw 這種打錯的 Gmail 不收，會寄不出去
const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;".]+(\.[^\s@<>,;".]+)+$/;
export function cleanEmail(value) {
  const email = String(value ?? '').trim().toLowerCase();
  return email.length <= 254 && EMAIL_RE.test(email) ? email : '';
}

export function cleanPoints(value) {
  const n = Number(value);
  return value !== '' && value !== null && Number.isInteger(n) && n >= 0 && n <= 100 ? n : null;
}

// 只收自己網頁產生的那種 wav：格式不對、太長、或根本不是聲音檔都擋掉，不當免費的檔案空間
export function isOurWav(buffer) {
  if (!buffer || buffer.byteLength < 44 + RATE * 2 * 0.1 || buffer.byteLength > MAX_WAV) return false;
  const v = new DataView(buffer);
  const text = (at) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));
  return text(0) === 'RIFF' && text(8) === 'WAVE' && text(12) === 'fmt ' && text(36) === 'data'
    && v.getUint16(20, true) === 1 && v.getUint16(22, true) === 1 && v.getUint32(24, true) === RATE
    && v.getUint16(34, true) === 16 && v.getUint32(40, true) === buffer.byteLength - 44;
}

// 排行榜：分數高的在前，同分先到的在前、名次一樣
export function rank(rows) {
  const list = rows.slice().sort((a, b) => b.points - a.points || a.created - b.created);
  let place = 0;
  return list.map((r, i) => {
    if (!i || list[i - 1].points !== r.points) place = i + 1;
    return { ...r, rank: place };
  });
}

const ALPHABET = 'ABCDFGHJKMNPQRSTUVWXYZ23456789';
export function randomText(length) {
  const out = [];
  const buf = new Uint8Array(length * 2);
  while (out.length < length) {
    crypto.getRandomValues(buf);
    for (const byte of buf) if (byte < 240 && out.length < length) out.push(ALPHABET[byte % ALPHABET.length]);
  }
  return out.join('');
}
