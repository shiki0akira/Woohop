# 交換禮物拍賣會（apps/gift）

房間型聖誕特別企劃：每人一樣多的錢，用手機匿名出價搶禮物；電腦或平板開房就是主畫面兼主持台（投影用），手機開房則手機當主持人。
網址 `/gift/auction/{lang}/`（`/gift/` 留給之後的「交換禮物遊戲」總頁，現在 vercel.json 先暫轉到拍賣會）。玩法決策的來龍去脈在記憶 `festival-games-idea.md`。

接法照兩真一假、數字默契排排站（單一 Worker 服務靜態檔與 Durable Object、網頁走首頁代理但 API／WebSocket 直連 workers.dev、`scripts/build.js` 產生各語言靜態頁），**細節與理由看 `apps/buzzer/CLAUDE.md`**。

**已上線（2026-12-01，8 語）**：Worker `woohop-gift`。首頁清單 key 是 `gift-auction`（site.js 的 `gameUrl` 特例），插圖 `woohop-art.js` 的 `art['gift-auction']`（紅色禮物盒＋木槌），分享縮圖 `node scripts/og-image.mjs gift-auction` → `public/og/`。
首頁「特別企劃」（`/{lang}/specials/`，取代破冰組合）與首頁 Hero 下方大卡主打這款。

| 語言 | 名稱 | 錢的單位 |
|---|---|---|
| zh-TW／zh-CN | 交換禮物拍賣會／交换礼物拍卖会 | 元 |
| en | Gift Auction | coins |
| de | Wichtel-Auktion（Wichteln） | Taler |
| fr | Enchères de cadeaux | jetons |
| es | Subasta de regalos（amigo invisible） | monedas |
| ja | プレゼント交換オークション | 円 |
| ko | 선물 교환 경매 | 원 |

「成語」介紹題：日文四字熟語、韓文사자성어、歐語改成諺語／俗語。天使與惡魔玩法先「即將推出」（`src/game.js` 的 `ANGEL_DEVIL_OPEN`）。

## 指令

```bash
npm run build     # 也會檢查 8 語 key 一致
npm test
npm run deploy
```

本機：launch.json 的 `gift-dev`（port 8797）。多人測試用 Node WebSocket 機器人（scratchpad 的 swap-lang.mjs 那一類：`hello` → `startGame` → `voteNext`／`decideIntro` → `openLot` → `bid` → `endLot`…）。⚠️ `npm run build` 會讓 wrangler 重開、所有 WebSocket 斷線。

## 房間（`src/room.js`）

phase：`lobby` → `vote`（介紹方式、題目，先秀題目再投）→ `write`（匿名爆料才有）→ `tags`（發號碼）→ `lot`（介紹 120 秒 → 出價 15 秒，有人出價重新倒數）→ `result` → `duel`（同價：輪盤抽小遊戲）→ `swap`（剩自己的禮物＝特權輪盤）→ `done`。
主持人每一步都有快照（storage `step:N`），「上一步」可以一路退回大廳。

## 主畫面

- 大廳左卡（`.sl-info`）放不下時 `fitLobbyCard()` 用 `--k` 把 QR、房號一起縮（德文、法文字長）
- 結果卡片牆 `fitWall()`：依人數和螢幕寬高挑欄數，再用 `--s` 縮到剛好放得下，視窗大小變了重算

## GA4

前綴 `gift_`，都帶 `room_id`：`room_created`、`player_joined`／`screen_joined`、`game_started`（`player_count`、`mode`、`budget`、`screens`）、`results_shown`（只在主持人那台送）、`game_again`、`room_closed`。
