# apps/edge：首頁的 Cloudflare 版

2026-12-25 因為 Vercel 免費額度（每月 100 萬次請求）快用完而做。`www.vibeweb100.com` 切過來之後，全站都由 Cloudflare 送出，靜態檔案免費、不限量。

- `npm run deploy`：重建首頁、組成 `dist/`、部署。**改首頁，push 不會自動上線，要跑這個。**
- **阿瓦隆 2026-12-31 拆成自己的 Worker `woohop-avalon`**：改阿瓦隆在 `apps/avalon` 跑 `npm run deploy`，首頁上線不會再動到它。跟其他遊戲一樣，改了共用的樣式、插圖、頁尾文字，阿瓦隆要自己重新部署才會跟上。
- 轉址與代理規則的唯一來源仍是 `apps/homepage/vercel.json`，建置時轉成 `_redirects` 與 `src/rules.gen.json`。
- 遊戲在各自的 `wrangler.jsonc` 有 `routes`，比這裡的 `/*` 精確，直接送到遊戲的 Worker。**加新的房間型遊戲、暖場遊戲都要加 routes，而且要留 `"workers_dev": true`**（房間 API 走 workers.dev）。
- `apex/`：不帶 www 的網址轉到 www。
- `node scripts/cf-usage.mjs`：讀每天的實際用量，對照免費版上限（每週日的進度檢查會跑；任一項超過六成就該升級每月 5 美元的付費版）。
- `npm run compare`：workers.dev 跟正式網站逐一比對。

## 切換（2026-12-25 晚上已完成 DNS；房間型遊戲 12/26 04:00 排程部署）
1. 部署 12 個遊戲 Worker（房間會斷線重連，挑離峰）、`apps/edge`、`apps/edge/apex`。
2. Cloudflare → vibeweb100.com → DNS：`www` 和 `vibeweb100.com` 兩筆從「僅 DNS」（灰雲）改成「已代理」（橘雲）。MX、TXT 不動。

## 退回
把那兩筆改回「僅 DNS」，幾分鐘內就回到 Vercel。Vercel 專案先不要刪。
