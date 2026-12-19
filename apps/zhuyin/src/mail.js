/*
 * 寄信和 Email 名單都交給掛在 woohop.app@gmail.com 試算表上的 Apps Script（apps-script/Code.gs）。
 * 老闆 12/03 決定不註冊寄信服務：Cloudflare 免費方案不能 Email Sending，改用 Gmail（一天 100 封，超過排到隔天）。
 * secret：MAIL_URL（Apps Script 網頁應用程式網址）、MAIL_KEY（跟 Code.gs 裡的 KEY 一樣）。
 * 沒設（本機）就只印 log，活動照常能用。
 * 信的文案在各語言 app/locales/{lang}.js 的 mail 底下，照活動語言寄。
 */
import { STRINGS } from '../app/strings.js';

const SITE = 'https://www.vibeweb100.com';
const BASE = '/gift/zhuyin';
export const PRIORITY = { host: 1, player: 2, result: 3 }; // 額度不夠時小的先寄

async function post(env, payload) {
  if (!env.MAIL_URL || !env.MAIL_KEY) {
    console.log('[mail 沒設 MAIL_URL，不送]', payload.type, payload.to || payload.email, payload.subject || '');
    return;
  }
  try {
    const res = await fetch(env.MAIL_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: env.MAIL_KEY, ...payload }),
    });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) console.error('mail', payload.type, res.status, JSON.stringify(data));
  } catch (error) {
    console.error('mail', payload.type, error);
  }
}

export function sendMail(env, to, { subject, html }, priority = PRIORITY.result) {
  return post(env, { type: 'mail', to, subject, html, priority });
}

// 寫進試算表的 Email 名單（同一個 Email 只留一列）
export function collectEmail(env, { email, role, lang, marketing }) {
  return post(env, { type: 'collect', email, role, lang, marketing: !!marketing, game: 'zhuyin' });
}

// 本機測試時連結要指回本機，正式站一律用主網域
function link(meta, origin, query) {
  const base = /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(origin || '') ? origin : SITE;
  return `${base}${BASE}/${meta.lang}/?e=${meta.code}&${query}`;
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

// 每個語言的信件文案，{name} 這類代入變數
function M(meta) {
  return (STRINGS[meta.lang] || STRINGS['zh-TW']).mail;
}
function fill(text, vars) {
  return String(text).replace(/\{(\w+)\}/g, (all, key) => (key in vars ? vars[key] : all));
}

const TIME_ZONES = {
  'zh-TW': 'Asia/Taipei', 'zh-CN': 'Asia/Shanghai', ja: 'Asia/Tokyo', ko: 'Asia/Seoul',
  en: 'America/New_York', de: 'Europe/Berlin', fr: 'Europe/Paris', es: 'Europe/Madrid',
};
function dateText(ms, lang) {
  try {
    return new Date(ms).toLocaleDateString(lang, { timeZone: TIME_ZONES[lang] || 'UTC', year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    const d = new Date(ms + 8 * 3600 * 1000);
    return `${d.getUTCFullYear()}/${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
  }
}

// 信頭 logo 用 PNG（Gmail 會拿掉 SVG）：apps/homepage/img/email/woohop-logo.png，是網站頂欄字標截的透明底 3 倍圖
function layout(meta, title, body) {
  // 簡中把簡體字型排前面，不然缺的字會逐字換字型、粗細不一
  const cjk = meta.lang === 'zh-CN'
    ? "'PingFang SC','Noto Sans SC','Microsoft YaHei',sans-serif"
    : "'Noto Sans TC','Noto Sans SC','Noto Sans JP','Noto Sans KR','PingFang TC',sans-serif";
  return `<!doctype html><html lang="${esc(meta.lang)}"><body style="margin:0;background:#f4f4f6;font-family:-apple-system,'Segoe UI',${cjk};color:#22222c">
<div style="max-width:520px;margin:0 auto;padding:28px 20px">
<p style="margin:0 0 18px"><a href="${SITE}/"><img src="${SITE}/img/email/woohop-logo.png" width="138" height="32" alt="Woohop" style="display:block;border:0"></a></p>
<div style="background:#fff;border:2px solid #22222c;border-bottom-width:4px;border-radius:16px;padding:24px">
<h1 style="font-size:20px;margin:0 0 12px">${esc(title)}</h1>
${body}
</div>
<p style="font-size:12px;color:#77778a;margin:18px 4px 0;line-height:1.6">${esc(M(meta).footer)}</p>
</div></body></html>`;
}

function button(href, text) {
  return `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:#4256c4;color:#fff;text-decoration:none;font-weight:800;padding:12px 20px;border-radius:12px;border:2px solid #22222c">${esc(text)}</a></p>
<p style="font-size:12px;color:#77778a;word-break:break-all">${esc(href)}</p>`;
}

// 題目方塊：「_」是空格子（虛線框），空白是字跟字的間隔；字多就縮小，一個字一組不拆開換行
function tilesHtml(code) {
  const size = code.length > 12 ? 26 : code.length > 7 ? 34 : 44;
  const tile = (ch) => ch === '_'
    ? `<span style="display:inline-block;width:${size}px;height:${size + 6}px;margin:0 3px 6px 0;border:2px dashed #7a5a12;border-radius:8px;vertical-align:top"></span>`
    : `<span style="display:inline-block;width:${size}px;height:${size + 6}px;line-height:${size + 6}px;margin:0 3px 6px 0;text-align:center;font-size:${Math.round(size * 0.58)}px;font-weight:900;background:#fff6d6;border:2px solid #7a5a12;border-bottom-width:4px;border-radius:8px;vertical-align:top">${esc(ch)}</span>`;
  return code.split(' ').map((word) => `<span style="display:inline-block;white-space:nowrap;margin-right:${Math.round(size / 2)}px">${Array.from(word).map(tile).join('')}</span>`).join('');
}

export function hostMail(meta, origin) {
  const m = M(meta);
  return {
    subject: m.hostSubject,
    html: layout(
      meta,
      m.hostTitle,
      `<p style="line-height:1.7">${esc(fill(m.hostBody, { date: dateText(meta.expiresAt, meta.lang) }))}</p>
${button(link(meta, origin, `h=${meta.hostKey}`), m.hostButton)}
<p style="line-height:1.7">${esc(m.hostFillLink)}</p>
<p style="font-size:14px;word-break:break-all">${esc(link(meta, origin, '').replace(/&$/, ''))}</p>`,
    ),
  };
}

// 抽完題寄給有留 Email 的人：要準備的題目、提示、預算
export function targetMail(meta, players, player, origin) {
  const m = M(meta);
  const target = players[player.target];
  const notes = [
    target.hint ? fill(m.hintNote, { hint: esc(target.hint) }) : '',
    meta.budget ? fill(m.budgetNote, { budget: esc(meta.budget) }) : '',
  ].filter(Boolean).map((t) => `<p style="margin:6px 0;font-weight:800">${t}</p>`).join('');
  return {
    subject: m.targetSubject,
    html: layout(
      meta,
      fill(m.targetTitle, { name: player.name }),
      `<div style="margin:8px 0 10px">${tilesHtml(target.zhuyin)}</div>
${notes}
<p style="line-height:1.7">${esc(m.targetBody)}</p>
${button(link(meta, origin, `p=${player.token}`), m.targetButton)}
<p style="font-size:13px;color:#77778a;line-height:1.6">${esc(m.targetRedraw)}</p>`,
    ),
  };
}

export function resultMail(meta, players, player, origin) {
  const m = M(meta);
  const n = meta.order.length;
  const rows = meta.order
    .map((buyerId, k) => {
      const owner = players[meta.order[(k + 1) % n]];
      const buyer = players[buyerId];
      if (!owner || !buyer) return '';
      const mine = owner.id === player.id || buyer.id === player.id;
      return `<tr style="${mine ? 'background:#fff6d6' : ''}"><td style="padding:8px;font-weight:800;letter-spacing:2px;white-space:nowrap">${esc(owner.zhuyin)}</td><td style="padding:8px">${esc(owner.want)}</td><td style="padding:8px">${esc(buyer.name)} → ${esc(owner.name)}</td></tr>`;
    })
    .join('');
  return {
    subject: m.resultSubject,
    html: layout(
      meta,
      m.resultTitle,
      `<table style="width:100%;border-collapse:collapse;font-size:14px"><tr style="color:#77778a;text-align:left"><th style="padding:8px">${esc(m.colCode)}</th><th style="padding:8px">${esc(m.colWant)}</th><th style="padding:8px">${esc(m.colWho)}</th></tr>${rows}</table>
${button(link(meta, origin, `p=${player.token}`), m.resultButton)}`,
    ),
  };
}
