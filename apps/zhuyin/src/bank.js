/*
 * 長期留存的資料（只有一個，idFromName('bank')）：活動 30 天後刪掉，這裡的不刪（老闆 12/03）。
 *   prompts  匿名題目（想要的東西＋注音，不帶暱稱），之後當題庫、做「出題者」
 *   emails   主辦與玩家留的 Email（marketing＝有勾願意收 Woohop 新遊戲消息）
 * 匯出：GET /zhuyin/api/bank/export?key=…（BANK_EXPORT_KEY secret，沒設就關著）
 */
export class ZhuyinBank {
  constructor(ctx) {
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS prompts (id INTEGER PRIMARY KEY, lang TEXT, want TEXT, zhuyin TEXT, created INTEGER)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS emails (email TEXT PRIMARY KEY, role TEXT, lang TEXT, marketing INTEGER, created INTEGER, updated INTEGER)`);
  }

  async fetch(request) {
    const { pathname } = new URL(request.url);
    const now = Date.now();
    if (pathname === '/prompts' && request.method === 'POST') {
      const { lang, items } = await request.json();
      for (const item of items || []) {
        this.sql.exec('INSERT INTO prompts (lang, want, zhuyin, created) VALUES (?, ?, ?, ?)', lang, item.want, item.zhuyin, now);
      }
      return new Response('ok');
    }
    if (pathname === '/email' && request.method === 'POST') {
      const { email, role, lang, marketing } = await request.json();
      // 同一個 Email 再留一次：更新時間；只要勾過一次願意收消息就一直算（取消要走退訂）
      this.sql.exec(
        `INSERT INTO emails (email, role, lang, marketing, created, updated) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET updated = excluded.updated, marketing = MAX(marketing, excluded.marketing),
           role = CASE WHEN emails.role = 'host' THEN 'host' ELSE excluded.role END`,
        email, role, lang, marketing ? 1 : 0, now, now,
      );
      return new Response('ok');
    }
    if (pathname === '/export') {
      const prompts = this.sql.exec('SELECT lang, want, zhuyin, created FROM prompts ORDER BY id').toArray();
      const emails = this.sql.exec('SELECT email, role, lang, marketing, created, updated FROM emails ORDER BY created').toArray();
      return Response.json({ prompts, emails });
    }
    return new Response('not found', { status: 404 });
  }
}
