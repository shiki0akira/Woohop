# 注音猜禮物（apps/zhuyin）

第 25 個遊戲，聖誕特別企劃。交換禮物前大家用手機出一題「想要的禮物」，自動轉成注音（每個字取第一個注音）；人到齊主辦抽題，每人抽到別人的注音去買禮物；聚會當天主辦用電腦投影，一題一題揭曉「送禮的人拿出禮物 → 公布想要什麼、誰出的」。
網址 `/gift/zhuyin/{lang}/`，Worker `woohop-zhuyin`。玩法決策的來龍去脈在記憶 `zhuyin-gift-game-plan.md`。

**已上線（2026-12-07，8 語）**：外語的出題方式各自不同，存在 `player.zhuyin`（`_` 是空格子、空白分字）：簡中拼音首字母（保温杯→BWB）、韓文初聲（ㅂㅇㅂ）、日文よみがな頭文字＋字數（す___，另存 `reading`）、英德法西字首＋空格（S______ C_____）。轉換在 `src/codes.js`，各語言 `codeMode`：edit（中文可改）／auto（自動）／reading（日文填讀音）。結算時答案填回格子（`answerUnits`），字母語言一個單字一個方塊。名稱：Gift Initials、Geschenk-Initialen、Initiales cadeau、Iniciales del regalo、頭文字プレゼント当て、초성 선물 맞히기、拼音猜礼物

## 跟其他房間型不一樣的地方

- **全部走 HTTP、沒有 WebSocket**：不是當場開當場玩，活動保留 30 天（Durable Object alarm 到期 `deleteAll`）。主辦頁收題目時每 5 秒重抓名單，玩家頁收題目時也輪詢（抽好就換成要準備的注音）
- 身分看網址：`?e=代碼` 填題、`&p=token` 玩家頁、`&h=key` 主辦頁、`&s=1` 看題目連結（抽完題主辦傳到群組，沒留 Email 的人用填題那支手機打開）。token 記在 localStorage `woohop-zhuyin-{代碼}`
- 寄信走 Gmail＋Apps Script（`apps-script/Code.gs` 是樣板，KEY 已填的那份在 `C:\Users\shiki\secrets`），`src/mail.js` 的 `sendMail`；有優先順序（主辦網址 > 玩家題目 > 結果）。信頭 logo 是首頁的 `img/email/woohop-logo.png`
- 寄信時機：主辦留 Email → 主辦網址；抽題 → 每個有留 Email 的人寄題目（重抽只寄變了的人）；結算 → 結果信每人只寄一次
- Email 與匿名題目另外存在 `ZhuyinBank`（活動刪掉也還在），Email 同時寫進試算表；`/api/bank/export?key=` 匯出（`BANK_EXPORT_KEY`）
- 聚會當天的大螢幕（揭曉、結算）：藏頂欄、固定淺色、天空藍＋飄雪、Jingle Bells 配樂（照 `apps/gift` 主畫面），翻頁只用右下角按鈕或方向鍵，畫面不捲動、注音排同一排

## 指令

```bash
npm run build     # 產生 dist/
npm run dev:lan   # launch.json 的 zhuyin-dev（port 8799），手機用區網 IP 連
npm run deploy
```

secret：`MAIL_URL`、`MAIL_KEY`（本機在 `.dev.vars`，所以本機測試會真的寄信）、`BANK_EXPORT_KEY`。

## GA4

前綴 `zhuyin_`：`event_created`（開活動）、`player_joined`（填題，帶 `email` 0/1）、`drawn`（抽題）、`rules_shown`、`reveal_started`（聚會當天開始揭曉）、`results_shown`（看完結算）、`host_email`、`result_email`。
