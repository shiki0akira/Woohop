# 共用小遊戲（apps/minis）

「大螢幕＋每人一支手機」的小遊戲都放這裡，一份給所有派對遊戲用（老闆 2026-12-22）。目前用的有：
- 賓果大亂鬥 `apps/yearend`：狂點、搶快按、停在 10 秒、少數決、抽數字、膽小鬼、心算、拔河、找鬼牌、數數看、哪個出現過、燈亮傳下去、全隊同拍（都只玩一回合、不計分，出中間那級的題目）
- 摸彩券作戰 `apps/raffle`：找鬼牌、數數看、哪個出現過、心算、狂點、搶快按、心裡讀秒（停在 10 秒的三回合版）、膽小鬼、少數決、抽數字、拔河、燈亮傳下去、全隊同拍

| 檔案 | 做什麼 |
|---|---|
| `rules.js` | 伺服器端：出題、階段、收成績、算分（0～100）、排名次。各遊戲的 `src/room.js` 直接 import |
| `stickers.js` | 「哪個出現過」的貼紙和場景（SVG）；有用到這個小遊戲的才要載入，放在 `minis.js` 前面 |
| `steps.js` | 說明頁的步驟動畫（貼紙逐格），一步一格；放在 `stickers.js` 後面 |
| `minis.js`、`minis.css` | 大螢幕和手機「進行中」的畫面。build 時複製進各遊戲的 `dist/…/woohop/` |
| `locales/{語言}.js` | 8 語都有的文案 |
| `locales/more.{語言}.js` | 摸彩券作戰才有的小遊戲和逐步說明（2026-12-23 8 語都有），賓果改版時一起接上 |
| `locales/color.zh-TW.js` | 拿掉的「拍顏色」，沒有遊戲在用 |

這裡不能單獨部署。**改了這裡，用到的遊戲要各自重新 build、部署**，並且先跑 `npm test`（這裡和各遊戲的）。

## 接到新的派對遊戲

伺服器（room.js）：`newMini()` 開一場 → 時間到或主持人按開始就 `advanceMini()` → 手機送 `{ t: 'mini', … }` 時 `submitMini()`，
`miniAllIn()` 為真就提早進下一步 → `stage === 'result'` 之後看 `ev.points`（每人 0～100）或 `rankOf()`（名次），獎勵由各遊戲自己決定。
鬧鐘要算進 `miniTickAt()`、醒來先 `tickMini()`（燈亮傳下去會自動傳）。送狀態用 `miniPublic()`、大螢幕 `miniHost()`、手機 `miniYou()`。

畫面（app.js）：拉霸、說明頁、結果頁各遊戲自己畫；`minis.isPlaying(ev)` 時呼叫 `minis.host()`／`minis.phone()`，照抄 `apps/raffle/app/app.js`。

## 加新的小遊戲

`rules.js` 加出題和算分、`minis.js` 加大螢幕和手機畫面、文案加在 `more.zh-TW.js`（上線前 8 語都要補；`{n\|單數\|複數}` 會依 n 選字），再把代號放進各遊戲自己的清單。
答案不能提早出現在 `miniPublic()`（手機看得到），只給大螢幕的放 `extra.show`；`test/rules.test.js` 有檢查。
