/*
 * 寄信和 Email 名單都交給掛在 woohop.app@gmail.com 試算表上的 Apps Script（apps-script/Code.gs）。
 * 老闆 12/03 決定不註冊寄信服務：Cloudflare 免費方案不能 Email Sending，改用 Gmail（一天 100 封，超過排到隔天）。
 * secret：MAIL_URL（Apps Script 網頁應用程式網址）、MAIL_KEY（跟 Code.gs 裡的 KEY 一樣）。
 * 沒設（本機）就只印 log，活動照常能用。
 * 文案先只有繁中（新遊戲先做 zh-TW，老闆確認再補其他語言）。
 */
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

function dateText(ms) {
  const d = new Date(ms + 8 * 3600 * 1000); // 台灣時間
  return `${d.getUTCFullYear()}/${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

// 信頭 logo 用 PNG（Gmail 會拿掉 SVG）：apps/homepage/img/email/woohop-logo.png，是網站頂欄字標截的透明底 3 倍圖
function layout(title, body) {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f6;font-family:-apple-system,'Segoe UI','Noto Sans TC','PingFang TC',sans-serif;color:#22222c">
<div style="max-width:520px;margin:0 auto;padding:28px 20px">
<p style="margin:0 0 18px"><a href="${SITE}/"><img src="${SITE}/img/email/woohop-logo.png" width="138" height="32" alt="Woohop" style="display:block;border:0"></a></p>
<div style="background:#fff;border:2px solid #22222c;border-bottom-width:4px;border-radius:16px;padding:24px">
<h1 style="font-size:20px;margin:0 0 12px">${esc(title)}</h1>
${body}
</div>
<p style="font-size:12px;color:#77778a;margin:18px 4px 0;line-height:1.6">你在 Woohop 注音猜禮物留了這個 Email，所以收到這封信。活動資料保留 30 天；不想再收到 Woohop 的信，直接回覆這封信告訴我們就好。</p>
</div></body></html>`;
}

function button(href, text) {
  return `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:#4256c4;color:#fff;text-decoration:none;font-weight:800;padding:12px 20px;border-radius:12px;border:2px solid #22222c">${esc(text)}</a></p>
<p style="font-size:12px;color:#77778a;word-break:break-all">${esc(href)}</p>`;
}

export function hostMail(meta, origin) {
  return {
    subject: '你的注音猜禮物活動：主辦專用網址',
    html: layout(
      '主辦專用網址（請不要分享給別人）',
      `<p style="line-height:1.7">用這個網址可以看誰填好了、抽題，聚會當天也是打開它投到大螢幕揭曉。活動保留到 ${dateText(meta.expiresAt)}。</p>
${button(link(meta, origin, `h=${meta.hostKey}`), '打開主辦頁')}
<p style="line-height:1.7">要給大家填題目的是另一個連結：</p>
<p style="font-size:14px;word-break:break-all">${esc(link(meta, origin, '').replace(/&$/, ''))}</p>`,
    ),
  };
}

// 抽完題寄給有留 Email 的人：要準備的注音、提示、預算
export function targetMail(meta, players, player, origin) {
  const target = players[player.target];
  const tiles = Array.from(target.zhuyin).map((ch) =>
    `<span style="display:inline-block;width:44px;height:50px;line-height:50px;margin:0 4px 6px 0;text-align:center;font-size:26px;font-weight:900;background:#fff6d6;border:2px solid #7a5a12;border-bottom-width:4px;border-radius:10px">${esc(ch)}</span>`).join('');
  const notes = [
    target.hint ? `提示：${esc(target.hint)}` : '',
    meta.budget ? `預算：${esc(meta.budget)}` : '',
  ].filter(Boolean).map((t) => `<p style="margin:6px 0;font-weight:800">${t}</p>`).join('');
  return {
    subject: '注音猜禮物：你要準備的禮物',
    html: layout(
      `${player.name}，你抽到的題目是`,
      `<div style="margin:8px 0 10px">${tiles}</div>
${notes}
<p style="line-height:1.7">禮物名稱每個字的第一個注音要對得上，可以猜出題的人想要什麼，也可以買注音一樣的其他東西。聚會當天把禮物包好帶去，主辦會一題一題揭曉！</p>
${button(link(meta, origin, `p=${player.token}`), '打開我的頁面')}
<p style="font-size:13px;color:#77778a;line-height:1.6">如果之後又收到一封，代表主辦重新抽過題，以最新的那封為準。</p>`,
    ),
  };
}

export function resultMail(meta, players, player, origin) {
  const n = meta.order.length;
  const rows = meta.order
    .map((buyerId, k) => {
      const owner = players[meta.order[(k + 1) % n]];
      const buyer = players[buyerId];
      if (!owner || !buyer) return '';
      const mine = owner.id === player.id || buyer.id === player.id;
      return `<tr style="${mine ? 'background:#fff6d6' : ''}"><td style="padding:8px;font-weight:800;letter-spacing:2px">${esc(owner.zhuyin)}</td><td style="padding:8px">${esc(owner.want)}</td><td style="padding:8px">${esc(buyer.name)} → ${esc(owner.name)}</td></tr>`;
    })
    .join('');
  return {
    subject: '注音猜禮物：這次的結果',
    html: layout(
      '這次大家送了什麼',
      `<table style="width:100%;border-collapse:collapse;font-size:14px"><tr style="color:#77778a;text-align:left"><th style="padding:8px">注音</th><th style="padding:8px">想要的</th><th style="padding:8px">誰送誰</th></tr>${rows}</table>
${button(link(meta, origin, `p=${player.token}`), '打開結果頁')}`,
    ),
  };
}
