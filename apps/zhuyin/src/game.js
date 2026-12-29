/*
 * 注音猜禮物的規則（不碰 Durable Object，方便單元測試）。
 *
 * 抽題：把所有人洗牌排成一圈，每個人買「下一個人」出的題目——一圈保證不會抽到自己，
 * 揭曉時照這個圈的順序走，剛收到禮物的人接著送下一份（接力）。
 */
import { codeFor, cleanReading } from './codes.js';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 40;
export const MAX_NAME = 16;
export const MAX_WANT = 30; // 歐語的字比較長
export const KEEP_DAYS = 30; // 老闆 12/03：不填活動名稱、聚會日期，一律保存 30 天
export const EMAIL_RE = /^[^\s@]{1,64}@(?=[^\s@]{1,190}$)([^\s@.]+\.)+[^\s@.]{2,}$/;

export function cleanText(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function cleanEmail(value) {
  const email = String(value ?? '').trim().toLowerCase().slice(0, 254);
  return EMAIL_RE.test(email) ? email : '';
}

// 玩家填的一筆：暱稱、頭像、想要的東西、注音、（選填）Email。不合格回 { error }
const MAX_HINT = 30;

export function cleanEntry(body, { needHint = false, lang = 'zh-TW' } = {}) {
  const name = cleanText(body.name, MAX_NAME);
  const avatar = cleanText(body.avatar, 24) || 'initial';
  const want = cleanText(body.want, MAX_WANT);
  const reading = lang === 'ja' ? cleanReading(body.reading) : '';
  const zhuyin = codeFor(lang, { want, zhuyin: body.zhuyin, reading: body.reading });
  const hint = cleanText(body.hint, MAX_HINT); // 給抽到的人的提示，選填（主辦可以關掉）
  const rawEmail = String(body.email ?? '').trim();
  const email = cleanEmail(rawEmail);
  if (!name) return { error: 'name_required' };
  if (!want) return { error: 'want_required' };
  if (lang === 'ja' && !reading) return { error: 'reading_invalid' };
  if (!zhuyin) return { error: 'zhuyin_invalid' };
  if (needHint && !hint) return { error: 'hint_required' };
  if (rawEmail && !email) return { error: 'email_invalid' };
  return { name, avatar, want, zhuyin, reading, hint, email };
}

export function shuffle(list, random = Math.random) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ids 排成一圈：order[i] 買 order[i+1] 出的題目。回傳 { order, targets: { 買的人: 出題的人 } }
export function drawCircle(ids, random = Math.random) {
  if (ids.length < MIN_PLAYERS) throw new Error('not_enough');
  const order = shuffle(ids, random);
  const targets = {};
  order.forEach((id, i) => {
    targets[id] = order[(i + 1) % order.length];
  });
  return { order, targets };
}
