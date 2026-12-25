/*
 * 遊戲的 build 之後跑（package.json 的 build），在 dist/ 根目錄補上 Cloudflare 的快取設定。
 * js、css 都帶 ?v= 版本號，記 7 天；圖片、聲音 1 天。加 --404 會連首頁的 404.html 一起放（只有靜態資源的 Worker 用）。
 */
import { copyFileSync, writeFileSync } from 'node:fs';
const rule = (ext, sec) => `/*.${ext}\n  Cache-Control: public, max-age=${sec}\n`;
writeFileSync('dist/_headers', ['js', 'css'].map((e) => rule(e, 604800)).join('') + ['png', 'svg', 'mp3'].map((e) => rule(e, 86400)).join(''));
if (process.argv.includes('--404')) copyFileSync(new URL('../apps/homepage/404.html', import.meta.url), 'dist/404.html');
