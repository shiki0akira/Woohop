/*
 * 拿測試網址跟正式網站逐一比對：狀態碼、轉址目的地、內容。唯讀。
 *   node scripts/compare.mjs [測試網址]
 * 每條轉址／代理規則都抽到，頁面各語言都抽；約 450 個網址，會用掉 Vercel 同樣多次請求，別一直跑。
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const A = 'https://www.vibeweb100.com', B = process.argv[2] || 'https://woohop-edge.shiki0akira.workers.dev';
const v = JSON.parse(readFileSync(new URL('../../homepage/vercel.json', import.meta.url), 'utf8'));
const L = ['zh-TW', 'en', 'ja', 'ko'];
const sample = (src, n) => src
  .replace(/:(\w+)\(((?:[^()\\]|\\.)*)\)/g, (_, k, body) => {
    if (body.includes('[1-7]')) return body.replace('[1-7]', '1');
    if (body.includes('+\\.')) return k === 'file' && body.endsWith('mp3') ? 'none.mp3' : 'zh-TW.png';
    const o = body.split('|'); return k === 'lang' ? (o.includes('zh-TW') ? L[n % 4] : o[n % o.length]) : o[n % o.length];
  }).replace(/:path[*+]|:file\*/g, 'x1');
const paths = new Set(['/', '/nope', '/zh-TW/nope', '/zh-TW/nope/', '/xx/', '/zh-TW/?a=1', '/zh-TW?a=1', '/zh-TW/combo/?utm_source=x', '/robots.txt', '/sitemap.xml', '/avalon-sitemap.xml', '/404', '/avalon/zh-TW/nope', '/bomb/nope', '/bomb/zh-TW/nope', '/avalon/zh-TW/game?room=1']);
[...v.redirects.filter((r) => !r.has), ...v.rewrites].forEach((r) => { for (let n = 0; n < (/\((?!\[)[^)]*\|/.test(r.source) ? 2 : 1); n++) if (!/\/api\//.test(r.source)) paths.add(sample(r.source, n * 3 + 1)); });
for (const l of ['zh-TW', 'zh-CN', 'en', 'ja', 'ko', 'de', 'fr', 'es']) for (const p of ['', 'games/', 'tools/', 'tools/forfeits/', 'lucky-draw/', 'gift-exchange/', 'guides/', 'about/']) paths.add(`/${l}/${p}`);
for (const p of [...paths]) if (/^\/avalon/.test(p)) paths.delete(p); // 阿瓦隆是自己的 Worker（apps/avalon）
const get = async (base, p) => {
  const r = await fetch(base + p, { redirect: 'manual' });
  const body = Buffer.from(await r.arrayBuffer());
  const loc = (r.headers.get('location') || '').replace(base, '');
  return { s: r.status, loc, h: r.status === 200 ? createHash('md5').update(/text|xml|script|svg/.test(r.headers.get('content-type') || '') ? body.toString().replace(/\r\n/g, '\n') : body).digest('hex').slice(0, 8) : '', ct: (r.headers.get('content-type') || '').split(';')[0], cc: r.headers.get('cache-control') };
};
const all = [...paths], bad = []; let ok = 0;
const run = async () => { for (let p; (p = all.pop());) {
  const [a, b] = await Promise.all([get(A, p), get(B, p)].map((x) => x.catch((e) => ({ s: String(e.message) }))));
  const diff = ['s', 'loc', 'h', 'ct'].filter((k) => a[k] !== b[k] && !(a.s >= 300 && k === 'ct'));
  diff.length ? bad.push(`${p}  正式 ${a.s} ${a.loc || a.h} ${a.ct} | 測試 ${b.s} ${b.loc || b.h} ${b.ct}`) : ok++;
} };
await Promise.all(Array.from({ length: 12 }, run));
console.log(`一致 ${ok}、不同 ${bad.length}`); console.log(bad.sort().join('\n'));
