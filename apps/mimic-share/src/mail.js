/*
 * 把音檔寄給自己：跟注音猜禮物共用同一支 Apps Script（apps/zhuyin/apps-script/Code.gs），一天 100 封。
 * 附件用 base64 送過去。額度用完時 Apps Script 不排隊、回 quota（附件塞不進試算表），由 question.js 每小時再試。
 */
import { MAIL } from './mail-strings.js';

const SITE = 'https://www.vibeweb100.com';

async function post(env, payload) {
  if (!env.MAIL_URL || !env.MAIL_KEY) {
    // 正式站漏設：當成額度用完，信留著每小時再試，設好就補寄。MAIL_OFF 只有本機的 wrangler.dev.jsonc 有
    if (!env.MAIL_OFF) {
      console.error('mail：沒設 MAIL_URL／MAIL_KEY', payload.type);
      return { ok: false, error: 'quota' };
    }
    console.log('[沒設 MAIL_URL，不送]', payload.type, payload.subject || '', payload.attachment ? `附件 ${payload.attachment.data.length} 字` : '');
    return { ok: true, attached: true };
  }
  try {
    const res = await fetch(env.MAIL_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: env.MAIL_KEY, ...payload }) });
    return await res.json();
  } catch (error) {
    // 連不上或回來的不是 JSON：不知道有沒有寄出去，不重寄，免得同一個人收到好幾封
    console.error('mail', payload.type, error && error.message);
    return { ok: false, error: 'unknown' };
  }
}

// 回傳 true：額度用完，晚點再試
export async function sendMail(env, meta, mail, wav) {
  const { subject, html, filename } = compose(meta, mail);
  const result = await post(env, { type: 'mail', to: mail.to, subject, html, priority: 3, attachment: { name: filename, mime: 'audio/wav', data: toBase64(wav) } });
  if (!result.ok) console.error('mail', JSON.stringify(result));
  else if (!result.attached) console.error('mail：Apps Script 還是舊版，附件沒寄出去');
  return result.error === 'quota';
}

export function collectEmail(env, { email, lang, marketing }) {
  return post(env, { type: 'collect', email, role: 'player', lang, marketing, game: 'mimic' });
}

export function compose(meta, mail) {
  const m = MAIL[meta.lang] || MAIL['zh-TW'];
  const vars = { points: mail.points, date: dateText(meta.expiresAt, meta.lang) };
  const t = (k) => fill(m[k], vars);
  const kind = mail.kind;
  const share = `${mail.base}/mimic/${meta.lang}/?q=${meta.code}`;
  const body = [
    `<p style="line-height:1.7">${esc(t(meta.open === 'ok' && m[`${kind}BodyOpen`] ? `${kind}BodyOpen` : `${kind}Body`))}</p>`,
    // 出題的人的按鈕帶著他的密語，換手機打開也看得到排行榜、刪得掉題目
    button(kind === 'maker' ? `${share}&k=${meta.key}` : share, t(`${kind}Button`)),
    kind === 'maker' ? `<p style="line-height:1.7">${esc(m.makerShare)}<br><span style="word-break:break-all">${esc(share)}</span></p>` : '',
  ].join('');
  return { subject: t(`${kind}Subject`), html: layout(meta.lang, t(`${kind}Title`), body, m.footer), filename: `${m[`${kind}File`]}.wav` };
}

function fill(text, vars) {
  return String(text).replace(/\{(\w+)\}/g, (all, key) => (key in vars ? vars[key] : all));
}
function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
function dateText(ms, lang) {
  return new Date(ms).toLocaleDateString(lang, { timeZone: lang === 'zh-TW' ? 'Asia/Taipei' : 'UTC', year: 'numeric', month: 'short', day: 'numeric' });
}
function button(href, text) {
  return `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:#4256c4;color:#fff;text-decoration:none;font-weight:800;padding:12px 20px;border-radius:12px;border:2px solid #22222c">${esc(text)}</a></p>`;
}
// 版型照注音猜禮物（apps/zhuyin/src/mail.js 的 layout）
function layout(lang, title, body, footer) {
  return `<!doctype html><html lang="${esc(lang)}"><body style="margin:0;background:#f4f4f6;font-family:-apple-system,'Segoe UI','Noto Sans TC','PingFang TC',sans-serif;color:#22222c">
<div style="max-width:520px;margin:0 auto;padding:28px 20px">
<p style="margin:0 0 18px"><a href="${SITE}/"><img src="${SITE}/img/email/woohop-logo.png" width="138" height="32" alt="Woohop" style="display:block;border:0"></a></p>
<div style="background:#fff;border:2px solid #22222c;border-bottom-width:4px;border-radius:16px;padding:24px">
<h1 style="font-size:20px;margin:0 0 12px">${esc(title)}</h1>
${body}
</div>
<p style="font-size:12px;color:#77778a;margin:18px 4px 0;line-height:1.6">${esc(footer)}</p>
</div></body></html>`;
}

export function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// ---------- 寄給我們自己的信（檢舉），走 Email Routing ----------

function ownMail(sender, subject, lines) {
  const from = 'feedback@vibeweb100.com';
  const to = 'woohop.app@gmail.com';
  const b64 = (s) => toBase64(new TextEncoder().encode(s));
  const raw = [
    `From: =?UTF-8?B?${b64(sender)}?= <${from}>`, `To: <${to}>`, `Subject: =?UTF-8?B?${b64(subject)}?=`,
    `Date: ${new Date().toUTCString()}`, `Message-ID: <${crypto.randomUUID()}@vibeweb100.com>`, 'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64(lines.join('\r\n')).replace(/.{76}/g, '$&\r\n'),
  ].join('\r\n');
  return { from, to, raw };
}

export function reportMail(meta, reason) {
  return ownMail('Woohop 檢舉', `[Woohop 檢舉] 聲音模仿 ${meta.code}`, [
    `有人檢舉聲音模仿的題目（第 ${meta.reports} 次）`, '',
    `題目：${SITE}/mimic/${meta.lang}/?q=${meta.code}`,
    `出題的人：${meta.name}`,
    `圖片：${meta.pic ? '有' : '沒有'}`,
    `原因：${reason || '（沒寫）'}`,
    ...(meta.open === 'pulled' ? ['這一題已經自動從大家的題庫下架，不會再被抽到；原本的連結還打得開。'] : []), '',
    '要刪掉這一題，打開這個連結再按一次確認：',
    `${SITE}/mimic/api/remove?q=${meta.code}&k=${meta.removeKey}`,
  ]);
}
