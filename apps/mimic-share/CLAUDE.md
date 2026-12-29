# 聲音模仿「出題傳給朋友」的後端：給 Claude 的規則

畫面在 `apps/warmup/games/mimic`（`app/link.js`），這裡只有 `/mimic/api/*`。玩法決定在那邊的 `CONCEPT.md`。

- `src/worker.js` 路由、`src/question.js` 一題一個 Durable Object（題目、排行榜、錄音都在它的 SQLite）、`src/rules.js` 檢查輸入、`src/mail.js` 寄信、`src/mail-strings.js` 信的文案。
- **題目保留 30 天，alarm 整題刪掉**；Email 不跟著刪（記在 Google 試算表的名單），待寄的信寄出後就從這裡刪掉。
- 只收網頁 `wavOf()` 產生的 wav（22050Hz、單聲道、16 位元、5 秒內）。改格式要同時改 `rules.js` 的 `isOurWav`。
- 題目圖片（選填）：網頁先縮成 250KB 以內的 jpg，`isJpeg` 只收 jpg、最多 300KB。影片不上傳，畫面和聲音都在手機上取。出題的人做好後還能換（`repic`，`picV` 加一，圖片網址帶 `?v=` 避開快取）。
- 分數是手機算好送來的，懂程式的人可以造假；朋友之間玩，不處理。
- `key`（出題的人）、`token`（挑戰的人）、`removeKey`（檢舉信的刪題連結）都不能出現在給別人看的資料裡。
- 寄信跟注音猜禮物共用 Apps Script（`apps/zhuyin/apps-script/Code.gs`），一天 100 封。有附件的信沒額度會回 `quota`，這裡每小時再試，最多 72 次。**Apps Script 要先更新成支援附件的版本再上線**，舊版會寄出沒有附件的信。
- 檢舉信走 Email Routing（`send_email`），不占那 100 封。

## 指令

- `npm test`；本機：launch.json 的 `mimic-share-dev`（8806），再跑 `node test/api.mjs`。手機測麥克風用 `mimic-share-https`（8807）。
- 本機不要放 `.dev.vars` 的 `MAIL_URL`，不然測試會真的寄信。
- 部署：先 `npm run deploy` 這裡，再部署 `apps/warmup`。第一次要設 `MAIL_URL`、`MAIL_KEY`（wrangler secret put）。

## 上線前（2026-12-29 還沒上線）

1. ✔ 7 語 12/29 補完（畫面、信、常見問題、紅梗、隱私權政策）。上線那天對一下隱私權政策和 `CONTENT_UPDATED` 的日期。
2. 老闆更新 Apps Script 的版本。
3. 部署順序：這裡 → `apps/warmup` → `apps/edge`（隱私權政策）。
