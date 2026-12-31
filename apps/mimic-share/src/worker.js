/*
 * 聲音模仿大賽「出題傳給朋友」的 API。頁面在 apps/warmup/games/mimic（/mimic/{lang}/?q=代碼），這裡只有資料：
 *   POST /mimic/api/q                    出題（wav、name、lang、選填 pic）→ { code, key, expiresAt }
 *   GET  /mimic/api/q/:code              題目資料＋排行榜（x-token：我是誰，標出自己那一列）
 *   GET  /mimic/api/q/:code/audio[/:id]  題目的聲音；帶 id 是某個人的模仿（他願意讓大家聽才有）
 *   GET  /mimic/api/q/:code/pic          題目的圖片（出題的人有放才有）
 *   POST /mimic/api/q/:code/repic        出題的人換圖片（key、pic）→ { picV }
 *   POST /mimic/api/q/:code/take         送分數（name、points、share、token、wav）→ { token, board }
 *   POST /mimic/api/q/:code/mail         把音檔寄給自己（email、marketing、key 或 token、wav、points）
 *   POST /mimic/api/q/:code/report       檢舉（reason）
 *   POST /mimic/api/q/:code/delete       出題的人刪題（key）
 *   GET/POST /mimic/api/remove?q=&k=     檢舉信裡的刪題連結（k 是每題自己的刪除碼）
 *   POST /mimic/api/q/:code/open         出題的人放進（on=1）或拿出（on=0）大家的題庫（key）→ { open, expiresAt }
 *   GET  /mimic/api/random?lang=&not=    從大家的題庫抽一題，not 是玩過的代碼（逗號隔開）→ { code } 或 { error: 'none' }
 * 題目預設只有拿到連結的人打得開；出題的人勾了「放進大家的題庫」才抽得到，被檢舉就下架。
 * 30 天後整題刪掉，公開的不設期限。
 */
import { MimicQuestion } from './question.js';
import { MimicPool } from './pool.js';
import { cleanName, isJpeg, isOurWav, LANGS, MAX_PIC, MAX_WAV, randomText } from './rules.js';

export { MimicPool, MimicQuestion };

const PATH = /^\/mimic\/api\/q\/([A-Z0-9]{8})(?:\/(audio|pic|repic|open|take|mail|report|delete)(?:\/([A-Z0-9]{8}))?)?$/;
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const post = request.method === 'POST';
    if (!post && request.method !== 'GET') return json({ error: 'method' }, 405);

    if (url.pathname === '/mimic/api/remove') return removePage(url, post, env);

    if (post) {
      // 別的網站不能借用這支 API
      const origin = request.headers.get('origin') || '';
      if (origin !== 'https://www.vibeweb100.com' && !LOCAL.test(origin)) return json({ error: 'origin' }, 403);
      if (Number(request.headers.get('content-length') || 0) > MAX_WAV + MAX_PIC + 8192) return json({ error: 'too_big' }, 413);
    }

    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    if (url.pathname === '/mimic/api/q' && post) {
      if (!(await env.LIMIT_NEW.limit({ key: ip })).success) return json({ error: 'rate' }, 429);
      return create(request, env);
    }

    if (url.pathname === '/mimic/api/random' && !post) {
      const skip = (url.searchParams.get('not') || '').split(',').filter((c) => /^[A-Z0-9]{8}$/.test(c)).slice(0, 200);
      const code = await pool(env).pick(url.searchParams.get('lang') || '', skip);
      return code ? json({ code }) : json({ error: 'none' }, 404);
    }

    const match = PATH.exec(url.pathname);
    if (!match) return json({ error: 'not_found' }, 404);
    const [, code, action = 'info', id] = match;
    if (post !== ['repic', 'open', 'take', 'mail', 'report', 'delete'].includes(action) || (id && action !== 'audio')) return json({ error: 'method' }, 405);
    if (['repic', 'open', 'mail', 'report', 'take'].includes(action)) {
      const limit = ['take', 'repic', 'open'].includes(action) ? env.LIMIT_TAKE : env.LIMIT_NEW;
      if (!(await limit.limit({ key: ip })).success) return json({ error: 'rate' }, 429);
    }
    const stub = env.QUESTION.get(env.QUESTION.idFromName(code));
    return stub.fetch(new Request(`https://question/${action}${id ? `/${id}` : ''}`, request));
  },
};

async function create(request, env) {
  let form;
  try { form = await request.formData(); } catch { return json({ error: 'bad_request' }, 400); }
  const file = form.get('wav');
  const wav = file && typeof file !== 'string' ? await file.arrayBuffer() : null;
  if (!isOurWav(wav)) return json({ error: 'bad_audio' }, 400);
  const image = form.get('pic');
  const pic = image && typeof image !== 'string' ? await image.arrayBuffer() : null;
  if (image && !isJpeg(pic)) return json({ error: 'bad_pic' }, 400);
  const name = cleanName(form.get('name'));
  if (!name) return json({ error: 'name' }, 400);
  const lang = LANGS.includes(form.get('lang')) ? form.get('lang') : 'zh-TW';

  for (let i = 0; i < 5; i += 1) {
    const code = randomText(8);
    const stub = env.QUESTION.get(env.QUESTION.idFromName(code));
    const made = await stub.create({ code, lang, name, wav, pic });
    if (made) return json(made);
  }
  return json({ error: 'server' }, 503);
}

// 信箱會自動打開信裡的連結（掃毒、預覽），所以 GET 只給一顆按鈕，按下去才刪
async function removePage(url, post, env) {
  const code = url.searchParams.get('q') || '';
  const key = url.searchParams.get('k') || '';
  if (!/^[A-Z0-9]{8}$/.test(code) || !/^[A-Z0-9]{24}$/.test(key)) return page('連結不完整', '');
  const stub = env.QUESTION.get(env.QUESTION.idFromName(code));
  if (post) return (await stub.remove(key)) ? page(`${code} 已經刪掉了`, '') : page('這一題不存在或已經刪掉', '');
  return page(`刪掉題目 ${code}？`, '<p>題目、排行榜和大家的錄音都會刪掉，不能復原。</p><form method="post"><button>刪掉這一題</button></form>');
}

function pool(env) { return env.POOL.get(env.POOL.idFromName('pool')); }

function page(title, body) {
  return new Response(
    `<!doctype html><html lang="zh-Hant-TW"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>${title}</title><body style="font:18px/1.6 system-ui;max-width:480px;margin:40px auto;padding:0 20px"><h1 style="font-size:24px">${title}</h1>${body}</body></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } },
  );
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
