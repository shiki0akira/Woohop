# 聲音模仿：給 Claude 的規則

先看 `../../CLAUDE.md`（暖場遊戲共用的規則），玩法在 `CONCEPT.md`。

- `app/sounds.js` 題目、`app/score.js` 評分、`app/stage.js` 公布的線、`app/app.js` 流程。前三個列在 `build.mjs` 的 `APP_FILES`，加新檔要一起列。
- **聲音只能用 CC0、Pixabay、CC BY、自己錄的或程式合成的**（CC BY 要寫進 `build.mjs` 的 `CREDITS`，玩法頁會列出來），不用動漫、名人、遊戲音效、手機鈴聲。真實檔案放 `public/sounds/`，來源、作者、授權記在 `SOUNDS.md`，沒記的不能放。
- **不加配樂**：會蓋掉題目，也會被錄進去。
- 改評分後跑 `node --test games/mimic/test/*.test.js`：學對的一定要贏過學錯題和亂錄的。
- 聲音的代號會出現在分享連結（`?s=`），上線後不要改名或刪掉。
- GA4 事件前綴 `mimic_`：game_started、round_ended、shared、game_ended、slot_pulled、forfeit_drawn。
- **題目的插圖不放表情**：動物只有眼睛、鼻子，畫在本來的位置，東西沒有臉（`W.makeFace` 只給玩家小人用；壞人大笑、打呼是人，例外）。
- **沒有高低音的題目（哈氣貓、放屁）不比音調**：`score.js` 自己判斷（`noisy`），線改畫大小聲；判斷不準的在 `sounds.js` 寫 `noisy: true`。
