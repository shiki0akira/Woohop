/*
 * 大家的題庫：出題的人自己勾選公開的題目，給「玩別人的題」隨機抽。
 * 全站只有一個（idFromName('pool')），只記代碼；聲音、圖片、排行榜還是在各題的 MimicQuestion。
 * 不審題（老闆 12/31）：勾了直接進來，有人檢舉就拿掉、不再放回去。取消公開、刪題也會拿掉。
 */
import { DurableObject } from 'cloudflare:workers';

export class MimicPool extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS items (code TEXT PRIMARY KEY, lang TEXT)');
  }

  add(code, lang) { this.sql.exec('INSERT OR REPLACE INTO items VALUES (?, ?)', code, lang); }

  drop(code) { this.sql.exec('DELETE FROM items WHERE code = ?', code); }

  // 先抽同語言的，沒有才抽別的語言
  pick(lang, skip) {
    const row = this.sql.exec(
      'SELECT code FROM items WHERE code NOT IN (SELECT value FROM json_each(?)) ORDER BY lang = ? DESC, RANDOM() LIMIT 1',
      JSON.stringify(skip), lang,
    ).toArray()[0];
    return row ? row.code : null;
  }
}
