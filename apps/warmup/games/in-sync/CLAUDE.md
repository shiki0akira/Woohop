# 默契大考驗（apps/warmup/games/in-sync）

玩法與設計決策在 `CONCEPT.md`，題庫準則與檢查在 `app/questions.js`。建置與部署跟其他暖場遊戲共用。

- **已上線（2026-12-21，8 語）**。題庫一種語言一個檔（`app/questions/{lang}.js`），各寫當地的東西。
- 兩種玩法（`mode`）：`bomb` 傳炸彈（不判定，只有「答完了，下一題」）、`timed` 限時挑戰（按一樣／不一樣算分，顯示倒數）。畫面：`setup → rules → play → boom` 或 `rank`；play 沒有步驟頭。3、2、1 由主持人自己喊，手機不倒數；「換一題」不算題數。
- 計時、滴答、爆炸跟 `games/bomb` 同一套（絕對引爆時刻；滴答分母用最長時間），理由見那裡的 CLAUDE.md。
- 二選一題目在 build 時從 `apps/homepage/src/choice-bank.mjs` 取；題目裡的 `{p}` 換成左邊／右邊這位。
- 只記住聲音開關（`woohop-in-sync-settings`）。
- GA4：`in_sync_game_started`（mode、kinds…）、`in_sync_judged`（只有限時挑戰：result、kind）、`in_sync_round_ended`（mode、asked、skipped）、`in_sync_slot_pulled`。
