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

「成語」介紹題：日文四字熟語、韓文사자성어、歐語改成諺語／俗語。

**天使與惡魔 2026-12-02 上線（8 語）**：`src/game.js` 的 `ANGEL_DEVIL_OPEN = true`。爬梯子的外語名：en Ladder draw、de Leiterlos、fr Tirage à l'échelle、es Sorteo de la escalera、ja あみだくじ、ko 사다리 타기。玩法頁有「天使與惡魔玩法」一段（`rulesAngel*`）。

## 指令

```bash
npm run build     # 也會檢查 8 語 key 一致
npm test
npm run deploy
```

本機：launch.json 的 `gift-dev`（port 8797）。多人測試用 Node WebSocket 機器人（scratchpad 的 swap-lang.mjs 那一類：`hello` → `startGame` → `voteNext`／`decideIntro` → `openLot` → `bid` → `endLot`…）。⚠️ `npm run build` 會讓 wrangler 重開、所有 WebSocket 斷線。

## 房間（`src/room.js`）

phase：`lobby` → `vote`（介紹方式、題目，先秀題目再投）→ `write`（匿名爆料才有）→ `tags`（發號碼）→ `gifts`（匿名爆料有寫一句才有：禮物一覽 60 秒，主持人可按開始拍賣跳過，老闆 12/15 防流標）→ `lot`（介紹：現身說法 60 秒、匿名爆料 15 秒、主持人動作題 40 秒，`game.js` 的 `introMs` → 出價 15 秒，有人出價重新倒數）→ `result` → `duel`（同價：輪盤抽小遊戲）→ `swap`（剩自己的禮物＝特權輪盤）→ `done`。
主持人每一步都有快照（storage `step:N`），「上一步」可以一路退回大廳。

天使與惡魔（12/02 上線）：`round`（每輪開場，旋轉光芒＋天使降臨／惡魔登場）→ 這一輪自己的 `vote`（介紹方式、題目每輪各投一次）→ … 一輪拍完 → `break`（中場，公開大家剩多少錢）→ 下一輪 `round`。進下一輪號碼重新發（不然天使輪公布主人會洩漏惡魔輪）。
還沒拿到禮物的人（兩個以上）全部沒錢，或流標重拍後還有剩 → `ladder` 爬梯子一次分完（`game.js` 的 `ladderPlan`：先配好、避開自己的，再用奇偶交換排序排出橫槓）。所有模式都一樣，不再「重拍沒人要就 0 元隨機送」（12/02）。
ladder 的 stage：`tally`（統計剩下的人和錢，`reason` 是 broke／pass）→ `ready`（看得到梯子）→ `run` → `done`（停著等主持人按下一步）。
測試站 `npm run dev:test`（launch.json 的 `gift-test`，port 8798）是上線前用來先開天使與惡魔的（build 帶 `--angel-devil`、wrangler `--var ANGEL_DEVIL:1`），之後新模式要先在測試站試玩可以照這招。

## 主畫面

- 大廳左卡、大頭像、左邊玩家欄、右下角控制列是共用元件（`apps/homepage/assets/party-screen.*`，跟賓果大亂鬥同一份，2026-12-09）；左卡放不下時 `WoohopParty.fitLobbyCard()` 用 `--k` 把 QR、房號一起縮（德文、法文字長）
- 結果卡片牆 `fitWall()`：依人數和螢幕寬高挑欄數，再用 `--s` 縮到剛好放得下，視窗大小變了重算

## GA4

前綴 `gift_`，都帶 `room_id`：`room_created`、`player_joined`／`screen_joined`、`game_started`（`player_count`、`mode`、`budget`、`screens`）、`results_shown`（只在主持人那台送）、`game_again`、`room_closed`。
