# 狼人殺主持人助手（games/werewolf）

2026-12-15 開工、同日 8 語上線（外語名：en Werewolf Moderator、ja 人狼ゲームGMアシスト、ko 늑대인간 게임 사회자 도우미、zh-CN 狼人杀法官助手⋯；日文的獵人寫「ハンター」，因為日本人狼的「狩人」是護衛）。跟阿瓦隆語音主持一樣算「桌遊助手」：首頁 `site.js` 的 `GAMES` 標 `boardgame: true`，找遊戲和桌遊助手總覽（prerender 的 `boardLinks`）兩邊都放。插圖是 woohop-art.js 的 `werewolf`。

- 流程與規則寫在 `app/app.js` 開頭。核心是 `step()`：`auto` 念完自動往下、`wait`／`pick` 念完停住等主持人（pick 要先點選項）、`fake` 是已出局的角色照念再等 4～6 秒
- 旁白：`app/locales/zh-TW.js` 的 `lines` 一句一個 mp3（`public/audio/{lang}/`）。改台詞後在 `apps/warmup` 下跑 `PW_DIR=<裝了 msedge-tts 的 node_modules> node games/werewolf/voice.mjs {語言} [id,...]`（要 ffmpeg；各語的 Edge 聲音在 `VOICES`），build 的 `check()` 會擋少了音檔的句子
- 狼王（12/15 加，開場「加入狼王」預設關閉）：打開就把一隻狼換成狼王（role `wolfKing`，`isWolf` 算狼）；被殺或被投出去時跟獵人走同一個 `hunterShot()`（`SHOOTERS`），被毒死不能開槍
- 頂欄喇叭＝旁白語音開關（`woohop-werewolf-settings`），關掉就只看台詞、每句都按繼續
- 回顧卡：canvas 畫 1080×1920，1～2 張（結果＋角色＋經過一張，精彩回顧有東西才多一張），每張右上角存圖、分享
- GA 事件：`werewolf_game_started`、`werewolf_game_ended`、`werewolf_card_saved`、`werewolf_card_shared`
- 首頁 vercel.json 除了 `:game(...)` 白名單，還有一條 `/werewolf/audio/{lang}/*.mp3` 代理旁白音檔（別的暖場遊戲沒有）；分享縮圖在 og-image.mjs 的 `TARGETS`
