/*
 * 組出 Cloudflare 要的 dist/：首頁（apps/homepage/dist）＋阿瓦隆（apps/avalon/dist/avalon）。
 * 先各自建置，再搬進來，並從 vercel.json 產生 _redirects 與 Worker 用的規則。
 */
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matcher } from '../src/rules.js';

const here = join(dirname(fileURLToPath(import.meta.url)), '..');
const home = join(here, '../homepage'), avalon = join(here, '../avalon'), out = join(here, 'dist');

execSync('node scripts/prerender.js', { cwd: home, stdio: 'inherit' });
execSync('npm run build', { cwd: avalon, stdio: ['ignore', 'ignore', 'inherit'] });

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
cpSync(join(home, 'dist'), out, { recursive: true });
cpSync(join(avalon, 'dist/avalon'), join(out, 'avalon'), { recursive: true });
cpSync(join(avalon, 'dist/sitemap.xml'), join(out, 'avalon-sitemap.xml'));

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const urlOf = (p) => '/' + relative(out, p).replaceAll('\\', '/');

// 首頁的網址結尾有斜線（/zh-TW/），阿瓦隆沒有（/avalon/zh-TW）：
// Cloudflare 對 index.html 給有斜線的網址、對 xxx.html 給沒斜線的，所以阿瓦隆改檔名
for (const p of walk(join(out, 'avalon')).filter((f) => f.endsWith('index.html') && dirname(f) !== join(out, 'avalon')))
  renameSync(p, dirname(p) + '.html');

// Windows 建置會混到 CRLF，統一成 LF，跟 Vercel 上的內容一致
for (const p of walk(out).filter((f) => /\.(html|xml|txt|svg)$/.test(f))) writeFileSync(p, readFileSync(p, 'utf8').replace(/\r+\n/g, '\n'));

const v = JSON.parse(readFileSync(join(home, 'vercel.json'), 'utf8'));
const redirects = v.redirects.filter((r) => !r.has);
const bindings = {};
const rewrites = v.rewrites.filter((r) => /^https/.test(r.destination) && !/vercel\.app/.test(r.destination)).map((r) => {
  const service = r.destination.match(/^https:\/\/([^.]+)\./)[1];
  const binding = service.toUpperCase().replaceAll('-', '_');
  bindings[binding] = service;
  return { source: r.source, destination: r.destination, binding };
});
writeFileSync(join(here, 'src/rules.gen.json'), JSON.stringify({ redirects, rewrites }));

// wrangler.jsonc 的 services 要涵蓋 vercel.json 用到的每個 Worker
const cfg = readFileSync(join(here, 'wrangler.jsonc'), 'utf8');
for (const [b, s] of Object.entries(bindings))
  if (!cfg.includes(`"binding": "${b}", "service": "${s}"`)) throw new Error(`wrangler.jsonc 的 services 少了 { "binding": "${b}", "service": "${s}" }`);

// 有靜態檔案的網址不會進 Worker，轉址要寫在 _redirects
const match = matcher(redirects);
const lines = new Set(['/avalon /avalon/zh-TW 307']);
for (const u of walk(out).map(urlOf).filter((f) => f.endsWith('.html') && f !== '/404.html')) {
  const bare = u.replace(/\/index\.html$/, '').replace(/\.html$/, '');
  for (const from of new Set([bare || '/', bare + '/', u, bare + '/index.html'])) {
    const r = match(from);
    if (r) lines.add(`${from} ${r.to} ${r.rule.permanent ? 308 : 307}`);
  }
}
writeFileSync(join(out, '_redirects'), [...lines].join('\n') + '\n');

writeFileSync(join(out, '_headers'), `# js、css 帶版本號，記 7 天；圖片、聲音 1 天（跟 vercel.json 的 headers 一致）
/assets/*
  Cache-Control: public, max-age=604800
/avalon/assets/*
  Cache-Control: public, max-age=604800
/avalon/audio/*
  Cache-Control: public, max-age=86400
/img/*
  Cache-Control: public, max-age=86400
/og/*
  Cache-Control: public, max-age=86400
/avalon/og/*
  Cache-Control: public, max-age=86400
/favicon.svg
  Cache-Control: public, max-age=86400
/apple-touch-icon.png
  Cache-Control: public, max-age=86400

# 測試網址不給搜尋引擎收錄
https://woohop-edge.shiki0akira.workers.dev/*
  X-Robots-Tag: noindex
`);
console.log(`edge build ok：${walk(out).length} 個檔案、_redirects ${lines.size} 條、Worker 規則 ${redirects.length}＋${rewrites.length} 條`);
