/*
 * 組出 Cloudflare 要的 dist-cf/（npm run deploy 會先跑這支）。dist/ 是 Vercel 備援用的格式，不動它。
 * 網址規則跟拆開前一樣：結尾沒有斜線（/avalon/zh-TW），所以把 xxx/index.html 改名成 xxx.html。
 */
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(here, 'dist-cf');
execSync('npm run build', { cwd: here, stdio: ['ignore', 'ignore', 'inherit'] });

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
cpSync(join(here, 'dist/avalon'), join(out, 'avalon'), { recursive: true });
cpSync(join(here, 'dist/sitemap.xml'), join(out, 'avalon-sitemap.xml'));
cpSync(join(here, '../homepage/404.html'), join(out, '404.html')); // 全站同一張 404

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
for (const p of walk(join(out, 'avalon')).filter((f) => f.endsWith('index.html') && dirname(f) !== join(out, 'avalon')))
  renameSync(p, dirname(p) + '.html');
// Windows 建置會混到 CRLF，統一成 LF
for (const p of walk(out).filter((f) => /\.(html|xml|txt|svg)$/.test(f))) writeFileSync(p, readFileSync(p, 'utf8').replace(/\r+\n/g, '\n'));

const lines = ['/avalon /avalon/zh-TW 307', '/avalon/ /avalon/zh-TW 307', '/avalon/index.html /avalon/zh-TW 308'];
const pages = walk(join(out, 'avalon')).map((p) => '/' + relative(out, p).replaceAll('\\', '/'))
  .filter((u) => u.endsWith('.html') && u !== '/avalon/index.html').map((u) => u.slice(0, -5));
if (pages.length !== 24) throw new Error(`阿瓦隆應該有 8 語 × 3 頁，現在是 ${pages.length} 頁`);
for (const u of pages) lines.push(`${u}/ ${u} 308`, `${u}/index.html ${u} 308`);
// 2026/8 收掉的語言，舊網址轉到英文
for (const l of ['cs', 'id', 'it', 'nl', 'pl', 'pt', 'ru', 'sv', 'th', 'vi']) lines.push(`/avalon/${l} /avalon/en 308`, `/avalon/${l}/* /avalon/en 308`);
writeFileSync(join(out, '_redirects'), lines.join('\n') + '\n');

writeFileSync(join(out, '_headers'), `/avalon/assets/*
  Cache-Control: public, max-age=604800
/avalon/audio/*
  Cache-Control: public, max-age=86400
/avalon/og/*
  Cache-Control: public, max-age=86400

# 測試網址不給搜尋引擎收錄
https://woohop-avalon.shiki0akira.workers.dev/*
  X-Robots-Tag: noindex
`);
console.log(`avalon build ok：${walk(out).length} 個檔案、_redirects ${lines.length} 條`);
