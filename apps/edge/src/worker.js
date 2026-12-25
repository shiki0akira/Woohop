/*
 * 首頁＋阿瓦隆的 Cloudflare 版。網頁和圖片都是靜態資源，直接送出、不會執行到這裡（免費不限量）；
 * 只有找不到檔案的網址（舊網址轉址、遊戲的 sitemap 別名、幸福模擬器、404）才跑這支。
 * 規則來自 apps/homepage/vercel.json，建置時產生 src/rules.gen.json。
 */
import RULES from './rules.gen.json';
import { matcher } from './rules.js';

const SITE = 'https://www.vibeweb100.com';
const redirect = matcher(RULES.redirects);
const rewrite = matcher(RULES.rewrites);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const r = redirect(url.pathname);
    if (r) return new Response(null, { status: r.rule.permanent ? 308 : 307, headers: { location: r.to + url.search } });

    const w = rewrite(url.pathname);
    if (w) {
      const to = new URL(w.to + url.search);
      const target = env[w.rule.binding];
      // Host 維持原本的網域，遊戲那邊的轉址才不會跑到 workers.dev
      return target.fetch(new Request(new URL(to.pathname + to.search, url.origin), request));
    }

    const page = await env.ASSETS.fetch(new URL('/404', SITE));
    return new Response(page.body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  },
};
