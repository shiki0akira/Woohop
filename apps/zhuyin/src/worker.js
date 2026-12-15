/*
 * Worker 進入點（路由照兩真一假 apps/truths/src/worker.js）。只負責 /gift/zhuyin/*：
 *   POST /gift/zhuyin/api/events                 主辦開活動（選填 Email）→ { code, hostKey }
 *   GET  /gift/zhuyin/api/events/:code           活動在不在、收題中還是抽好了、幾個人
 *   POST /gift/zhuyin/api/events/:code/join      填題 → { token }
 *   GET/POST /gift/zhuyin/api/events/:code/me?p= 玩家自己的頁
 *   GET/POST /gift/zhuyin/api/events/:code/host?h= 主辦頁（名單、抽題、揭曉）
 *   GET  /gift/zhuyin/api/zhuyin?lang=&text=     想要的東西 → 題目縮寫（注音／拼音首字母／초성／字首；日文 text 是讀音）
 *   GET  /gift/zhuyin/api/bank/export?key=       匯出 Email 與匿名題目（BANK_EXPORT_KEY）
 *   GET  /gift/zhuyin/api/support/host?e=&key=   客服用：用活動代碼查回主辦網址（SUPPORT_KEY）
 *   /gift/zhuyin/ 依語言轉址到 /gift/zhuyin/{lang}/
 */
import { ZhuyinEvent } from './event.js';
import { ZhuyinBank } from './bank.js';
import { suggestCode } from './codes.js';

export { ZhuyinEvent, ZhuyinBank };

const BASE = '/gift/zhuyin';
// 跟 app/strings.js 的 LANGS 一致；各語言的縮寫方式在 codes.js
const LANGS = ['zh-TW', 'en', 'de', 'fr', 'ja', 'ko', 'es', 'zh-CN'];
const DEFAULT_LANG = 'zh-TW';

// 活動代碼放在要分享的連結裡，不用手打，比房間代碼長，猜不到
const CODE_ALPHABET = 'ABCDFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const MAX_CREATE_ATTEMPTS = 5;

const ALLOWED_ORIGINS = ['https://www.vibeweb100.com'];
const EVENT_PATH = new RegExp(`^${BASE}/api/events/([A-Z0-9]{${CODE_LENGTH}})(/join|/me|/host)?$`);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = corsHeaders(request);

    if (request.method === 'OPTIONS' && url.pathname.startsWith(`${BASE}/api/`)) {
      return new Response(null, { status: 204, headers: cors });
    }

    if (url.pathname === `${BASE}/api/events`) {
      if (request.method !== 'POST') return methodNotAllowed('POST');
      return withCors(await createEvent(request, env), cors);
    }

    if (url.pathname === `${BASE}/api/zhuyin`) {
      return withCors(json({ zhuyin: suggestCode(LANGS.includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : DEFAULT_LANG, url.searchParams.get('text')) }), cors);
    }

    if (url.pathname === `${BASE}/api/bank/export`) {
      if (!env.BANK_EXPORT_KEY || url.searchParams.get('key') !== env.BANK_EXPORT_KEY) return json({ error: 'forbidden' }, 403);
      return env.BANK.get(env.BANK.idFromName('bank')).fetch('https://bank/export');
    }

    // 客服：主辦弄丟主辦網址、又沒留 Email，用填題連結裡的代碼查回 hostKey（SUPPORT_KEY，沒設就關著）
    if (url.pathname === `${BASE}/api/support/host`) {
      if (!env.SUPPORT_KEY || url.searchParams.get('key') !== env.SUPPORT_KEY) return json({ error: 'forbidden' }, 403);
      const code = (url.searchParams.get('e') || '').toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) return json({ error: 'bad_code' }, 400);
      return env.EVENT.get(env.EVENT.idFromName(code)).fetch('https://event/support');
    }

    const match = url.pathname.match(EVENT_PATH);
    if (match) {
      const [, code, sub] = match;
      if (request.method !== 'GET' && request.method !== 'POST') return methodNotAllowed('GET, POST');
      const stub = env.EVENT.get(env.EVENT.idFromName(code));
      const target = new URL(`https://event${sub || '/info'}`);
      target.search = url.search;
      const response = await stub.fetch(new Request(target, request));
      return withCors(response, cors);
    }

    if (url.pathname === BASE || url.pathname === `${BASE}/`) {
      return new Response(null, {
        status: 302,
        headers: { Location: `${BASE}/${pickLang(request)}/${url.search}`, Vary: 'Accept-Language, Cookie' },
      });
    }

    return new Response('Not found', { status: 404 });
  },
};

async function createEvent(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const lang = LANGS.includes(body.lang) ? body.lang : DEFAULT_LANG;

  for (let attempt = 0; attempt < MAX_CREATE_ATTEMPTS; attempt += 1) {
    const code = randomCode();
    const stub = env.EVENT.get(env.EVENT.idFromName(code));
    const created = await stub.fetch('https://event/create', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code, lang, expected: body.expected, budget: body.budget, hints: body.hints, email: body.email, marketing: body.marketing, origin: body.origin }),
    });
    if (created.ok) return created;
    if (created.status !== 409) return json({ error: 'create_failed' }, 500);
  }
  return json({ error: 'code_exhausted' }, 503);
}

function randomCode() {
  const out = [];
  const buf = new Uint8Array(CODE_LENGTH * 2);
  const limit = Math.floor(256 / CODE_ALPHABET.length) * CODE_ALPHABET.length;
  while (out.length < CODE_LENGTH) {
    crypto.getRandomValues(buf);
    for (const byte of buf) {
      if (out.length === CODE_LENGTH) break;
      if (byte < limit) out.push(CODE_ALPHABET[byte % CODE_ALPHABET.length]);
    }
  }
  return out.join('');
}

function pickLang(request) {
  const cookie = request.headers.get('Cookie') || '';
  const saved = cookie.match(/(?:^|;\s*)web100_lang=([^;]+)/);
  if (saved && LANGS.includes(decodeURIComponent(saved[1]))) return decodeURIComponent(saved[1]);

  const header = request.headers.get('Accept-Language') || '';
  for (const part of header.split(',')) {
    const tag = part.split(';')[0].trim().toLowerCase();
    if (!tag) continue;
    const exact = LANGS.find((lang) => lang.toLowerCase() === tag);
    if (exact) return exact;
    // 中文要看地區才知道要繁體還是簡體，不能只看 zh 前綴
    if (tag.startsWith('zh')) {
      if (tag === 'zh-cn' || tag === 'zh-sg' || tag === 'zh-hans') return 'zh-CN';
      return 'zh-TW';
    }
    // de-AT、fr-CA、es-MX 這類地區變體歸到主要語言
    const base = LANGS.find((lang) => !lang.includes('-') && tag.startsWith(lang + '-'));
    if (base) return base;
  }
  return DEFAULT_LANG;
}

function corsHeaders(request) {
  const origin = request.headers.get('Origin');
  if (!origin || !ALLOWED_ORIGINS.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function withCors(response, cors) {
  if (!Object.keys(cors).length) return response;
  const merged = new Response(response.body, response);
  for (const [key, value] of Object.entries(cors)) merged.headers.set(key, value);
  return merged;
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

function methodNotAllowed(allow) {
  return new Response('Method not allowed', { status: 405, headers: { Allow: allow } });
}
