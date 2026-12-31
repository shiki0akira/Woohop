/*
 * 一題一個 Durable Object：題目的錄音、每個人的分數與模仿、還沒寄出去的信。
 * 建立後 30 天 alarm 把整題刪掉（放進大家的題庫的不設期限）。信寄不出去（Gmail 當天額度用完）留在 outbox，每小時再試，寄出就刪掉 Email。
 */
import { DurableObject } from 'cloudflare:workers';
import { EmailMessage } from 'cloudflare:email';
import { cleanEmail, cleanName, cleanPoints, isJpeg, isOurWav, KEEP_DAYS, MAX_TAKES, randomText, rank } from './rules.js';
import { collectEmail, reportMail, sendMail } from './mail.js';

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const FOREVER = Date.UTC(2099, 11, 31);

export class MimicQuestion extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
  }

  async create({ code, lang, name, wav, pic }) {
    if (await this.ctx.storage.get('meta')) return null;
    const now = Date.now();
    const meta = { code, lang, name, key: randomText(24), removeKey: randomText(24), createdAt: now, expiresAt: now + KEEP_DAYS * DAY, mailed: false, reports: 0, pic: Boolean(pic) };
    this.sql.exec('CREATE TABLE audio (id TEXT PRIMARY KEY, wav BLOB)'); // id：question 是題目，其他是 takes 的 id
    this.sql.exec('CREATE TABLE pic (jpg BLOB)');
    if (pic) this.sql.exec('INSERT INTO pic VALUES (?)', pic);
    this.sql.exec('CREATE TABLE takes (id TEXT PRIMARY KEY, token TEXT UNIQUE, name TEXT, points INTEGER, created INTEGER, mailed INTEGER DEFAULT 0)');
    this.sql.exec('CREATE TABLE outbox (id INTEGER PRIMARY KEY, mail TEXT, wav BLOB, tries INTEGER DEFAULT 0)');
    this.sql.exec('INSERT INTO audio VALUES (?, ?)', 'question', wav);
    await this.ctx.storage.put('meta', meta);
    await this.ctx.storage.setAlarm(meta.expiresAt);
    return { code, key: meta.key, expiresAt: meta.expiresAt };
  }

  async remove(removeKey) {
    const meta = await this.ctx.storage.get('meta');
    if (!meta || meta.removeKey !== removeKey) return false;
    await this.wipe();
    return true;
  }

  // 大家的題庫：open 是 ok（抽得到、不設期限）或 pulled（被檢舉下架，不能再放回去），沒公開就沒有這個欄位
  pool() { return this.env.POOL.get(this.env.POOL.idFromName('pool')); }

  // 公開的不設期限；拿出來、被下架的從那天起再留 30 天
  async keepUntil(meta, time) {
    meta.expiresAt = time;
    await this.ctx.storage.put('meta', meta);
    const mailing = this.sql.exec('SELECT COUNT(*) AS n FROM outbox').one().n;
    if (!mailing) await this.ctx.storage.setAlarm(time); // 有信在等的話，alarm() 寄完會自己排
  }

  async setOpen(meta, form) {
    if (form.get('key') !== meta.key) return json({ error: 'forbidden' }, 403);
    if (form.get('on') === '1' && !meta.open) {
      meta.open = 'ok';
      // 公開之前學的人只同意給拿到連結的朋友聽、30 天刪掉，所以他們的錄音現在就刪，分數留著
      this.sql.exec("DELETE FROM audio WHERE id <> 'question'");
      await this.keepUntil(meta, FOREVER);
      await this.pool().add(meta.code, meta.lang);
    } else if (form.get('on') !== '1' && meta.open === 'ok') {
      await this.pool().drop(meta.code);
      delete meta.open;
      await this.keepUntil(meta, Date.now() + KEEP_DAYS * DAY);
    }
    return json({ open: meta.open || '', expiresAt: meta.expiresAt });
  }

  async wipe() {
    const meta = await this.ctx.storage.get('meta');
    if (meta && meta.open === 'ok') await this.pool().drop(meta.code);
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  async fetch(request) {
    const [, action, id] = new URL(request.url).pathname.split('/');
    const meta = await this.ctx.storage.get('meta');
    if (!meta || meta.expiresAt < Date.now()) return json({ error: 'gone' }, 404);
    if (action === 'info') {
      return json({
        code: meta.code, lang: meta.lang, name: meta.name, pic: Boolean(meta.pic), picV: meta.picV || 0, expiresAt: meta.expiresAt,
        isPublic: meta.open === 'ok', // 學的人要知道錄音會給誰聽
        open: request.headers.get('x-key') === meta.key ? meta.open || '' : undefined, // 有沒有被下架只給出題的人看
        board: this.board(request.headers.get('x-token')),
      });
    }
    if (action === 'audio') return this.audio(id || 'question');
    if (action === 'pic') return this.pic(meta);

    let form;
    try { form = await request.formData(); } catch { return json({ error: 'bad_request' }, 400); }
    if (action === 'open') return this.setOpen(meta, form);
    if (action === 'repic') return this.repic(meta, form);
    if (action === 'take') return this.take(form, meta.open === 'ok');
    if (action === 'mail') return this.mail(meta, form, request.headers.get('origin'));
    if (action === 'report') return this.report(meta, form);
    if (action === 'delete') {
      if (form.get('key') !== meta.key) return json({ error: 'forbidden' }, 403);
      await this.wipe();
      return json({ ok: true });
    }
    return json({ error: 'not_found' }, 404);
  }

  board(token) {
    const rows = this.sql.exec('SELECT t.id, t.token, t.name, t.points, t.created, a.id IS NOT NULL AS audio FROM takes t LEFT JOIN audio a ON a.id = t.id').toArray();
    // token 是本人的憑證，不能送出去
    return rank(rows).map((r) => ({ id: r.id, rank: r.rank, name: r.name, points: r.points, audio: Boolean(r.audio), me: Boolean(token) && r.token === token }));
  }

  audio(id) {
    const row = this.sql.exec('SELECT wav FROM audio WHERE id = ?', id).toArray()[0];
    if (!row) return json({ error: 'gone' }, 404);
    return new Response(row.wav, { headers: { 'content-type': 'audio/wav', 'cache-control': 'private, max-age=60', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' } });
  }

  pic(meta) {
    if (!meta.pic) return json({ error: 'gone' }, 404);
    return new Response(this.sql.exec('SELECT jpg FROM pic').one().jpg, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=60', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' } });
  }

  // 換圖片：網址帶 picV，換了就不會看到快取裡的舊圖
  async repic(meta, form) {
    if (form.get('key') !== meta.key) return json({ error: 'forbidden' }, 403);
    const file = form.get('pic');
    const pic = file && typeof file !== 'string' ? await file.arrayBuffer() : null;
    if (!isJpeg(pic)) return json({ error: 'bad_pic' }, 400);
    this.sql.exec('DELETE FROM pic');
    this.sql.exec('INSERT INTO pic VALUES (?)', pic);
    meta.pic = true;
    meta.picV = (meta.picV || 0) + 1;
    await this.ctx.storage.put('meta', meta);
    return json({ picV: meta.picV });
  }

  // 同一個人（token）再挑戰：留最高分和那一次的錄音；暱稱、要不要讓大家聽照最新的
  async take(form, isPublic) {
    const name = cleanName(form.get('name'));
    const points = cleanPoints(form.get('points'));
    if (!name) return json({ error: 'name' }, 400);
    if (points === null) return json({ error: 'points' }, 400);
    const share = form.get('share') === '1';
    const wav = share ? await readWav(form) : null;
    if (share && !wav) return json({ error: 'bad_audio' }, 400);

    let token = String(form.get('token') || '');
    const old = token ? this.sql.exec('SELECT id, points FROM takes WHERE token = ?', token).toArray()[0] : null;
    let id = old && old.id;
    const better = !old || points > old.points;
    if (!old) {
      if (this.sql.exec('SELECT COUNT(*) AS n FROM takes').one().n >= MAX_TAKES) {
        if (!isPublic) return json({ error: 'full' }, 409);
        // 公開的題目不設期限，滿了就讓出最後一名
        const out = this.sql.exec('SELECT id FROM takes ORDER BY points, created DESC LIMIT 1').one().id;
        this.sql.exec('DELETE FROM audio WHERE id = ?', out);
        this.sql.exec('DELETE FROM takes WHERE id = ?', out);
      }
      id = randomText(8);
      token = randomText(24);
      this.sql.exec('INSERT INTO takes (id, token, name, points, created) VALUES (?, ?, ?, ?, ?)', id, token, name, points, Date.now());
    } else {
      this.sql.exec('UPDATE takes SET name = ? WHERE id = ?', name, id);
      if (better) this.sql.exec('UPDATE takes SET points = ?, created = ? WHERE id = ?', points, Date.now(), id);
    }
    if (better || !share) this.sql.exec('DELETE FROM audio WHERE id = ?', id);
    if (better && share) this.sql.exec('INSERT INTO audio VALUES (?, ?)', id, wav);
    return json({ token, board: this.board(token) });
  }

  // 一人只寄一封：出題的人附題目的聲音，朋友附自己剛剛學的（不管要不要給大家聽，那是寄給他自己的）
  async mail(meta, form, origin) {
    const email = cleanEmail(form.get('email'));
    if (!email) return json({ error: 'email' }, 400);
    const base = origin || 'https://www.vibeweb100.com';
    let mail;
    let wav;
    if (form.get('key')) {
      if (form.get('key') !== meta.key) return json({ error: 'forbidden' }, 403);
      if (meta.mailed) return json({ error: 'already' }, 409);
      wav = this.sql.exec('SELECT wav FROM audio WHERE id = ?', 'question').one().wav;
      mail = { kind: 'maker' };
      meta.mailed = true;
      await this.ctx.storage.put('meta', meta);
    } else {
      const row = this.sql.exec('SELECT id, mailed FROM takes WHERE token = ?', String(form.get('token') || '')).toArray()[0];
      if (!row) return json({ error: 'forbidden' }, 403);
      if (row.mailed) return json({ error: 'already' }, 409);
      wav = await readWav(form);
      const points = cleanPoints(form.get('points'));
      if (!wav || points === null) return json({ error: 'bad_audio' }, 400);
      mail = { kind: 'friend', points };
      this.sql.exec('UPDATE takes SET mailed = 1 WHERE id = ?', row.id);
    }
    this.sql.exec('INSERT INTO outbox (mail, wav) VALUES (?, ?)', JSON.stringify({ ...mail, to: email, base }), wav);
    await this.ctx.storage.setAlarm(Math.min(Date.now() + HOUR, meta.expiresAt));
    this.ctx.waitUntil(Promise.all([
      collectEmail(this.env, { email, lang: meta.lang, marketing: form.get('marketing') === '1' }),
      this.flush(meta),
    ]));
    return json({ ok: true });
  }

  async flush(meta) {
    if (this.flushing) return;
    this.flushing = true;
    try {
      for (const row of this.sql.exec('SELECT id, mail, wav, tries FROM outbox').toArray()) {
        const again = await sendMail(this.env, meta, JSON.parse(row.mail), row.wav);
        if (again && row.tries < 72) this.sql.exec('UPDATE outbox SET tries = tries + 1 WHERE id = ?', row.id);
        else this.sql.exec('DELETE FROM outbox WHERE id = ?', row.id);
      }
    } finally {
      this.flushing = false;
    }
  }

  async alarm() {
    const meta = await this.ctx.storage.get('meta');
    if (!meta || meta.expiresAt <= Date.now()) return this.wipe();
    await this.flush(meta);
    const left = this.sql.exec('SELECT COUNT(*) AS n FROM outbox').one().n;
    await this.ctx.storage.setAlarm(left ? Math.min(Date.now() + HOUR, meta.expiresAt) : meta.expiresAt);
  }

  async report(meta, form) {
    meta.reports += 1;
    // 公開的題目一被檢舉就下架，不再放回去（老闆 12/31）；連結還打得開，要整題刪掉用信裡的連結
    const pulled = meta.open === 'ok';
    if (pulled) {
      await this.pool().drop(meta.code);
      meta.open = 'pulled';
      await this.keepUntil(meta, Date.now() + KEEP_DAYS * DAY);
    } else await this.ctx.storage.put('meta', meta);
    // 第一次就通知，之後隔幾次才再寄，免得有人一直按把信箱塞滿
    if (pulled || [1, 5, 20].includes(meta.reports)) {
      const reason = String(form.get('reason') || '').trim().slice(0, 300);
      const { from, to, raw } = reportMail(meta, reason);
      if (this.env.MAIL) {
        try { await this.env.MAIL.send(new EmailMessage(from, to, raw)); } catch (e) {
          console.error('report mail', e && e.message);
          meta.reports -= 1; // 沒寄出去就不算，下一個人檢舉時再試
          await this.ctx.storage.put('meta', meta);
          return json({ error: 'server' }, 502);
        }
      } else console.log('[report 本機不寄]', meta.code, reason);
    }
    return json({ ok: true });
  }
}

async function readWav(form) {
  const file = form.get('wav');
  if (!file || typeof file === 'string') return null;
  const wav = await file.arrayBuffer();
  return isOurWav(wav) ? wav : null;
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
