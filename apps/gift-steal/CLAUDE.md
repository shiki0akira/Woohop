# 禮物爭奪戰（apps/gift-steal）

交換禮物第三款（原名「進階抽籤」，12/11 老闆改名；`/gift/steal/{lang}/`）：每人先抽一張功能牌，照順序上台抽禮物、當場拆，可以指定、交換、搶，用護盾擋。
規則怎麼來的在記憶 `advanced-draw-gift-game.md`。骨架照交換禮物拍賣會（`apps/gift`，房間、主畫面、對決、特權輪盤、結果牆都是從那邊來的），接法的細節看 `apps/buzzer/CLAUDE.md`。

**狀態**：2026-12-11 上線 8 語。外語名照當地說法：en Steal the Gift、de Räuberwichteln、fr Le Cadeau volé、es El regalo robado、ja プレゼント争奪戦、ko 선물 쟁탈전、zh-CN 礼物争夺战。文案以 `app/locales/zh-TW.js` 的 key 為準，改了要 8 語一起改。

## 指令

```bash
npm run build     # ⚠️ 會讓 wrangler 重開、所有 WebSocket 斷線
npm test          # game.js 的規則，含 3000 場隨機
```

本機：launch.json 的 `gift-steal-dev`（port 8802）。

## 規則（`src/game.js`）

- 沒有主畫面、只用手機也要能玩完整場；主畫面只是增加氣氛。牌只有自己的手機看得到（`state` 不帶手牌，只有 `you.card`）
- 牌數＝人數，`deckCounts` 定比例；`buildOrder` 排上台順序時盡量避開用不到的牌（例如拿「交換」的不會第一個）。輪到時用不了就是不能用，不換牌
- **誰都不能拿到自己帶的**：抽籤（`drawable`）、出牌對象（`targetsFor`）、搶（`canSteal`）都先擋掉；真的只剩自己那件就進特權輪盤
- 不變的關係：還沒禮物的人數＝還沒抽的件數，所以禮物被拿走的人會自動再被叫上台（`nextDrawer`）
- 護盾是被動的，別人動到你的禮物時才問（10 秒）；用了就擋下，對方的牌也沒了；不用就讓出去、護盾留著
- 同時搶 → 小遊戲對決，參加的人牌都用掉；被搶的人有護盾先問護盾

## 房間（`src/room.js`）

phase：`lobby` → `tags`（號碼）→ `cards`（抽功能牌）→ `turn` → `swap`（特權輪盤，有才有）→ `final`（最後出牌）→ `done`；同搶時插 `duel`。
`turn.stage`：`call` → `draw` → （`pick` 二選一）→ `decide` → （`shield`）→ `grab` → （`shield`／`duel`）→ `settled`。
主持人只有一個「下一步」：送 `{t:'next', key}`，`key` 跟現在的步驟對不上就不理（避免連按兩次跳過別人）。上一步靠快照。

## 畫面（`app/app.js`）

- `drawStage` 只在步驟變了才重畫，不然動畫會一直重播；倒數和出手人數另外更新
- 出牌、護盾在 `turn.events`，`playEvent` 依序跳全螢幕大牌
- GA4 前綴 `giftsteal_`，都帶 `room_id`：`room_created`、`player_joined`／`screen_joined`、`game_started`、`results_shown`（只在主持人那台送）、`game_again`、`room_closed`
