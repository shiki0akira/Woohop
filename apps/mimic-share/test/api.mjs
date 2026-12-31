/*
 * 對著開著的伺服器跑一輪（本機：先開 launch.json 的 mimic-share-dev）：node test/api.mjs http://localhost:8806
 * 不要對正式網站跑 mail 那段：會真的寄信。
 */
const base = process.argv[2] || 'http://localhost:8806';
const origin = new URL(base).origin;
let bad = 0;
const ok = (name, pass, extra = '') => { if (!pass) bad += 1; console.log(pass ? '✔' : '✘', name, pass ? '' : extra); };
function wav(sec, hz) {
  const n = Math.floor(sec * 22050);
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (at, s) => { for (let i = 0; i < s.length; i += 1) v.setUint8(at + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 22050, true); v.setUint32(28, 44100, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i += 1) v.setInt16(44 + i * 2, Math.sin((i / 22050) * hz * 6.283) * 20000, true);
  return new Blob([v.buffer], { type: 'audio/wav' });
}
async function call(path, fields, headers = {}) {
  const opts = { headers: { origin, ...headers } };
  if (fields) { opts.method = 'POST'; opts.body = new FormData(); for (const [k, x] of Object.entries(fields)) opts.body.append(k, x); }
  const r = await fetch(`${base}/mimic/api/${path}`, opts);
  return { status: r.status, type: r.headers.get('content-type'), data: await (r.headers.get('content-type')?.includes('json') ? r.json() : r.arrayBuffer()) };
}
const made = await call('q', { lang: 'zh-TW', name: '阿明', wav: wav(5, 300) });
ok('出題', made.status === 200 && made.data.code && made.data.key, JSON.stringify(made));
const { code, key } = made.data;
ok('沒填暱稱擋掉', (await call('q', { wav: wav(1, 300) })).data.error === 'name');
ok('太長的檔案擋掉', (await call('q', { name: '阿明', wav: wav(6, 300) })).status >= 400);
ok('別的網站不能用', (await call('q', { wav: wav(1, 300) }, { origin: 'https://evil.example' })).status === 403);
const jpg = new Uint8Array(5000); jpg.set([0xff, 0xd8, 0xff]); jpg.set([0xff, 0xd9], 4998);
const withPic = await call('q', { lang: 'zh-TW', name: '阿明', wav: wav(1, 300), pic: new Blob([jpg], { type: 'image/jpeg' }) });
const pic = await call(`q/${withPic.data.code}/pic`);
ok('有圖片的題目', (await call(`q/${withPic.data.code}`)).data.pic === true && pic.type === 'image/jpeg' && pic.data.byteLength === 5000);
ok('不是圖片擋掉', (await call('q', { name: '阿明', wav: wav(1, 300), pic: new Blob(['<html>'.repeat(100)], { type: 'image/jpeg' }) })).status === 400);
const small = jpg.slice(0, 3000); small.set([0xff, 0xd9], 2998);
ok('換圖片', (await call(`q/${withPic.data.code}/repic`, { key: withPic.data.key, pic: new Blob([small], { type: 'image/jpeg' }) })).data.picV === 1 && (await call(`q/${withPic.data.code}/pic?v=1`)).data.byteLength === 3000 && (await call(`q/${withPic.data.code}`)).data.picV === 1);
ok('不是出題的人不能換', (await call(`q/${withPic.data.code}/repic`, { key: 'x', pic: new Blob([small], { type: 'image/jpeg' }) })).status === 403);
ok('換的不是圖片擋掉', (await call(`q/${withPic.data.code}/repic`, { key: withPic.data.key, pic: new Blob(['<html>'.repeat(100)]) })).status === 400);
ok('沒放圖片就沒有', (await call(`q/${code}`)).data.pic === false && (await call(`q/${code}/pic`)).status === 404);
await call(`q/${withPic.data.code}/delete`, { key: withPic.data.key });
ok('刪題時圖片一起刪', (await call(`q/${withPic.data.code}/pic`)).status === 404);
const info = await call(`q/${code}`);
ok('題目資料，不外流密語', info.data.name === '阿明' && !JSON.stringify(info.data).includes(key));
const sound = await call(`q/${code}/audio`);
ok('題目聲音 5 秒', sound.data.byteLength === 44 + 5 * 22050 * 2, sound.data.byteLength);
const a = await call(`q/${code}/take`, { name: '小華', points: 60, share: 1, wav: wav(2, 200) });
const b = await call(`q/${code}/take`, { name: '小美', points: 80, share: 0 });
ok('排行榜照分數、不給聽的沒有聲音', b.data.board.map((r) => `${r.rank}${r.name}${r.audio}${r.me}`).join() === '1小美falsetrue,2小華truefalse', JSON.stringify(b.data));
ok('排行榜不外流 token', !JSON.stringify(b.data.board).includes(a.data.token));
const a2 = await call(`q/${code}/take`, { name: '小華', points: 90, share: 1, token: a.data.token, wav: wav(1, 200) });
ok('再挑戰留最高分、不變兩個人', a2.data.board.length === 2 && a2.data.board[0].points === 90);
const a3 = await call(`q/${code}/take`, { name: '小華', points: 10, share: 1, token: a.data.token, wav: wav(3, 200) });
ok('比較低的不蓋掉', a3.data.board[0].points === 90);
ok('錄音也是最高分那次', (await call(`q/${code}/audio/${a3.data.board[0].id}`)).data.byteLength === 44 + 22050 * 2);
const a4 = await call(`q/${code}/take`, { name: '小華', points: 10, share: 0, token: a.data.token });
ok('改成不給聽就拿掉錄音', a4.data.board[0].audio === false);
ok('分數亂填擋掉', (await call(`q/${code}/take`, { name: 'x', points: 999, share: 0 })).status === 400);
if (base.includes('localhost')) {
  ok('出題的人寄信', (await call(`q/${code}/mail`, { email: 'a@example.com', key })).status === 200);
  ok('只寄一封', (await call(`q/${code}/mail`, { email: 'a@example.com', key })).status === 409);
  ok('朋友寄信', (await call(`q/${code}/mail`, { email: 'b@example.com', token: a.data.token, points: 90, wav: wav(1, 200) })).status === 200);
  ok('沒有憑證不能寄', (await call(`q/${code}/mail`, { email: 'b@example.com', wav: wav(1, 200), points: 1 })).status === 403);
  ok('檢舉', (await call(`q/${code}/report`, { reason: '測試' })).status === 200);
}
ok('刪題連結密碼不對', !new TextDecoder().decode(await (await fetch(`${base}/mimic/api/remove?q=${code}&k=${'A'.repeat(24)}`, { method: 'POST' })).arrayBuffer()).includes('已經刪掉了'));
ok('別人不能刪', (await call(`q/${code}/delete`, { key: 'x' })).status === 403);
ok('出題的人刪題', (await call(`q/${code}/delete`, { key })).status === 200);
ok('刪掉就打不開', (await call(`q/${code}`)).status === 404 && (await call(`q/${code}/audio`)).status === 404);
// ---------- 大家的題庫 ----------
const pub = (await call('q', { lang: 'zh-TW', name: '阿明', wav: wav(1, 300), pic: new Blob([jpg], { type: 'image/jpeg' }) })).data;
const early = await call(`q/${pub.code}/take`, { name: '早來的', points: 50, share: 1, wav: wav(1, 200) });
const mineOf = async () => (await call(`q/${pub.code}`, null, { 'x-key': pub.key })).data;
// 題庫裡可能有別題：一直抽到沒有為止，看這一題在不在裡面
const inPool = async () => {
  const seen = [];
  for (let i = 0; i < 50; i += 1) {
    const { data } = await call(`random?lang=zh-TW&not=${seen.join()}`);
    if (!data.code) return false;
    if (data.code === pub.code) return true;
    seen.push(data.code);
  }
  return false;
};
ok('別人不能公開', (await call(`q/${pub.code}/open`, { key: 'x', on: 1 })).status === 403 && !(await inPool()));
const opened = (await call(`q/${pub.code}/open`, { key: pub.key, on: 1 })).data;
ok('公開就抽得到、不設期限', opened.open === 'ok' && opened.expiresAt > Date.now() + 1e12 && (await inPool()));
const seen = (await call(`q/${pub.code}`)).data;
ok('別人看得出是公開的，看不到狀態', seen.isPublic === true && !('open' in seen));
ok('公開前的錄音刪掉、分數留著', early.data.board[0].audio === true && seen.board[0].audio === false && seen.board[0].points === 50);
ok('公開後的錄音可以聽', (await call(`q/${pub.code}/take`, { name: '後來的', points: 70, share: 1, wav: wav(1, 200) })).data.board[0].audio === true);
const closed = (await call(`q/${pub.code}/open`, { key: pub.key, on: 0 })).data;
ok('自己拿出來，變回 30 天', closed.open === '' && closed.expiresAt < Date.now() + 31 * 864e5 && !(await inPool()));
if (base.includes('localhost')) {
  await call(`q/${pub.code}/open`, { key: pub.key, on: 1 });
  await call(`q/${pub.code}/report`, { reason: '測試' });
  const pulled = await mineOf();
  ok('一檢舉就下架，連結還打得開', pulled.open === 'pulled' && pulled.expiresAt < Date.now() + 31 * 864e5 && !(await inPool()));
  ok('下架後不能再放回去', (await call(`q/${pub.code}/open`, { key: pub.key, on: 1 })).data.open === 'pulled' && !(await inPool()));
}
await call(`q/${pub.code}/delete`, { key: pub.key });
const gone = (await call('q', { lang: 'zh-TW', name: '阿明', wav: wav(1, 300) })).data;
Object.assign(pub, gone);
await call(`q/${pub.code}/open`, { key: pub.key, on: 1 });
const before = await inPool();
await call(`q/${pub.code}/delete`, { key: pub.key });
ok('刪題就抽不到', before && !(await inPool()));
ok('沒有的題目', (await call('q/ZZZZZZZZ')).status === 404);
process.exit(bad ? 1 : 0);
