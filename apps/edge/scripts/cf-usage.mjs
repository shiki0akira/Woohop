/*
 * 讀 Cloudflare 每天的實際用量（唯讀），對照免費版上限。
 *   node apps/edge/scripts/cf-usage.mjs [天數，預設 7]
 * 用 wrangler 已登入的帳號（wrangler auth token），token 只在記憶體裡用、不印出來。日期是 UTC，跟額度重算的時間一致（台灣早上 8 點）。
 */
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const run = (c) => execSync(c, { encoding: 'utf8', cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: ['ignore', 'pipe', 'ignore'] });
const token = run('npx wrangler auth token').trim().split(/\s+/).pop();
const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
const acc = await (await fetch('https://api.cloudflare.com/client/v4/accounts', { headers })).json();
if (!acc.success) throw new Error('帳號讀不到：' + JSON.stringify(acc.errors));
const days = Number(process.argv[2] || 7);
const since = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10), until = new Date().toISOString().slice(0, 10);
const gql = async (accountTag, body) => {
  const r = await (await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers, body: JSON.stringify({
    query: `query($a:string!,$s:Date!,$u:Date!){viewer{accounts(filter:{accountTag:$a}){${body}}}}`, variables: { a: accountTag, s: since, u: until } }) })).json();
  return r.errors?.length ? { error: r.errors.map((e) => e.message).join('; ') } : r.data.viewer.accounts[0].x;
};
const f = 'limit:9000,filter:{date_geq:$s,date_leq:$u}';
for (const a of acc.result) {
  const [w, d, p] = await Promise.all([
    gql(a.id, `x:workersInvocationsAdaptive(${f}){sum{requests}dimensions{date scriptName}}`),
    gql(a.id, `x:durableObjectsInvocationsAdaptiveGroups(${f}){sum{requests}dimensions{date scriptName}}`),
    gql(a.id, `x:durableObjectsPeriodicGroups(${f}){sum{rowsWritten rowsRead duration inboundWebsocketMsgCount}dimensions{date}}`),
  ]);
  for (const [n, r] of [['Worker', w], ['DO 請求', d], ['DO 用量', p]]) if (r.error) console.log(n, '讀不到：', r.error);
  const t = {}, by = {};
  const add = (rows, k, key) => Array.isArray(rows) && rows.forEach((r) => { const x = (t[r.dimensions.date] ??= {}); x[k] = (x[k] || 0) + r.sum[key]; });
  add(w, 'Worker請求', 'requests'); add(d, 'DO請求', 'requests');
  for (const [k, key] of [['存檔', 'rowsWritten'], ['讀取', 'rowsRead'], ['GBs', 'duration'], ['WS訊息', 'inboundWebsocketMsgCount']]) add(p, k, key);
  if (Array.isArray(w)) w.forEach((r) => { by[r.dimensions.scriptName] = (by[r.dimensions.scriptName] || 0) + r.sum.requests; });
  // 房間請求的計費量：玩家在房間裡的訊息 20 則算 1 次，其餘 1 比 1（以 Worker 請求數當上限估，偏高估）
  const rows = Object.entries(t).sort().map(([date, x]) => {
    const wr = x['Worker請求'] || 0, raw = x['DO請求'] || 0;
    return { date, '程式請求': wr, '房間請求(換算)': Math.round(Math.min(raw, wr) + Math.max(0, raw - wr) / 20), '存檔': x['存檔'] || 0, '運算GB秒': Math.round(x.GBs || 0) };
  });
  console.table(rows);
  const LIMIT = { '程式請求': 1e5, '房間請求(換算)': 1e5, '存檔': 1e5, '運算GB秒': 13000 };
  for (const [k, max] of Object.entries(LIMIT)) {
    const top = rows.reduce((m, x) => (x[k] > m[k] ? x : m), rows[0]);
    const pct = Math.round((top[k] / max) * 100);
    console.log(`${pct >= 60 ? '【該升級】' : pct >= 40 ? '【留意】' : '【正常】'}${k}：最忙 ${top.date} ${top[k]}，占每日上限 ${pct}%`);
  }
  console.log('用最多的（程式請求）', Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 6).map((x) => x.join(' ')).join('、'));
}
