# Woohop 系列專案 - 架構規劃文件

目標：以 100 個獨立的 vibecoding 小遊戲/小工具，集中在同一個網域下累積流量與 SEO 權重，最終申請 Google AdSense 產生廣告收益。

## 1. 為什麼選子路徑而不是子網域

全部採用子路徑架構，根網域只有一個，所有小遊戲/工具都掛在它底下的路徑：

```
vibeweb100.com/                  → 作品集首頁（web100_00_Homepage）
vibeweb100.com/avalon/*          → 阿瓦隆語音（web100_01_Avalon-Voice）
vibeweb100.com/buzzer/*          → 搶答遊戲（下一個專案）
vibeweb100.com/game003/*         → 第 3 個專案
```

原因：子路徑下，Google 把所有內容視為同一個網域累積 SEO 權重；AdSense 審核也是以整個網域為單位一次審核，不用每個小工具各自申請。

## 2. 網址結構規則（2026/7 確定）

**遊戲代號在前、語言在後**：`/{game}/{lang}/...`，例如 `/avalon/zh-TW/game`。

這是為了讓 Cloudflare Worker 路由總機只要檢查路徑第一段是不是已知的遊戲代號就能決定轉發去哪，不需要知道有幾種語言。每個新專案的路由（React Router 或其他框架）都要遵守這個順序。

## 3. 技術棧不同時，如何掛在同一個網域下

用 Cloudflare Worker 當整個網域的路由總機，攔截所有進入 vibeweb100.com 的請求，依路徑開頭轉發到對應專案：

```
使用者請求 vibeweb100.com/avalon/xxx
        │
        ▼
  Cloudflare Worker（路由總機）
        │
        ├─ /avalon/*  → reverse proxy 轉發到 Vercel 上的阿瓦隆
        ├─ /buzzer/*  → 轉發到 Cloudflare Pages/Durable Object
        └─ 其他（根路徑 /）→ 回傳作品集首頁
```

**目前狀態（過渡期）**：Cloudflare Worker 還沒做。暫時由 `web100_00_Homepage` 的 `vercel.json` 用 rewrite 直接代理 `/avalon/*` 到阿瓦隆自己的 Vercel 部署網址，等 Worker 做好後這段代理規則會整段移除。

## 3.1 404 一律回同一頁

整個網域只有一個 404 頁：`web100_00_Homepage` 的 `404.html`（建置時原樣複製到 `dist/404.html`，Vercel 對找不到的路徑會用它回 404）。不管之後加幾個專案，都要維持這件事。

做法是**代理規則一律列白名單，不要用 `/xxx/:path*` 全收**：

- 全收的話，只要路徑開頭對得上，網址就會離開這個 repo 被丟給子專案，子專案沒有那一頁就回它自己的 404——阿瓦隆是 Vercel 預設那張 NOT_FOUND 卡片，搶答是 Worker 的純文字 `Not found`，兩個都不是我們的頁
- 白名單只放實際存在的路徑（語言、實際頁面、靜態資源目錄、API），沒列到的網址根本不會進代理，自然落回 `dist/404.html`，狀態碼也是真的 404
- 順帶解掉 soft 404：SPA 全收時 `/avalon/zh-TW/亂打` 會回 200 + 首頁內容，Google 會當成重複內容

代價是每加一個專案、或專案多一個頁面/靜態目錄，就要回來補一條規則。這是刻意的：漏掉的結果是「多一個 404」，不是「壞掉的頁面」，比反過來安全。

之後換成 Cloudflare Worker 路由總機時，同一條規則照搬——Worker 比對不到已知路徑就直接回首頁的 404，不要把請求丟給子專案碰運氣。

## 4. 前端 vs 前端+後端的部署選擇

| | 純前端（像阿瓦隆） | 有後端/即時連線（像搶答） |
|---|---|---|
| 部署平台 | Vercel | Cloudflare Workers（assets binding + Durable Objects） |
| 原因 | 靜態網頁 + JS，Vercel 免費簡單 | 需要 WebSocket 房間狀態，Vercel serverless function 不支援長連線 |
| 接入方式 | Worker/首頁 rewrite 代理過去 | 本來就在 Cloudflare，Worker 做好後可用 Service Binding 內部呼叫，效能更好 |

搶答（02）實作時確認了：**靜態檔不用另外開 Cloudflare Pages**，同一個 Worker 用 assets binding 就能服務，網頁與 WebSocket 同源、不用處理 CORS，也少一個部署目標。之後需要即時連線的專案照這個做法。

### 4.1 純前端也可以走 Workers（定時炸彈 05 的例外）

定時炸彈（05）是純前端、沒有任何後端，照上表應該走 Vercel，但實際部署在 **Cloudflare Workers**。這條例外的理由：

- Workers 的靜態資源可以做成**完全沒有 `main` 的 assets-only Worker**——一行程式都不用寫，就只是把 `dist/` 丟上去。當初把純前端指向 Vercel，是因為那時以為「用 Worker 就得寫 Worker」；現在不必了
- 這樣整個系列的部署只剩一個平台、一套 `wrangler deploy`、一種 rewrite 寫法（`*.workers.dev`）。02～05 現在完全一致，少一組要記的操作差異
- Vercel 那邊每多一個專案就多一個要維護的匯入設定，而它換來的好處在這個案例是零

**判斷準則改成這樣：** 需要即時連線 → Workers（有 `main`）；純前端 → Workers（assets-only，沒有 `main`）。阿瓦隆（01）留在 Vercel 不動，它已經上線且穩定，為了統一而搬家不划算。

## 5. Repo 策略

**2026-10 起改成 monorepo（`Woohop`）**：00～05 併進同一個 repo，各自的 git 歷史用 subtree 保留。006 幸福模擬器維持獨立 repo。

```
Woohop/
├─ apps/
│  ├─ homepage/   ← web100_00_Homepage        （Vercel，Root Directory = apps/homepage）
│  ├─ avalon/     ← web100_01_Avalon-Voice    （Vercel，Root Directory = apps/avalon）
│  ├─ buzzer/     ← web100_02_BuzzerGame      （Workers，在資料夾內 npm run deploy）
│  ├─ match/      ← web100_03_PreferenceMatch （同上）
│  ├─ bingo/      ← web100_04_HappyBingo      （同上）
│  ├─ sneaky-artist/ ← 偷渡畫家（房間型，接法同搶答；2026-11-04 上線）
│  ├─ truths/     ← 兩真一假（房間型，接法同搶答；2026-11-12 上線）
│  ├─ lineup/     ← 數字默契排排站（房間型，接法同兩真一假；2026-11-20 上線）
│  ├─ gift/       ← 交換禮物拍賣會（房間型＋主畫面，網址 /gift/auction/；2026-12-01 上線）
│  ├─ zhuyin/     ← 注音猜禮物（活動前出題、聚會當天大螢幕揭曉，網址 /gift/zhuyin/；2026-12-07 上線 8 語：外語用拼音首字母、初聲、頭文字＋字數、字首＋空格）
│  ├─ mimic-share/ ← 聲音模仿「出題傳給朋友」的後端（只有 /mimic/api/*，畫面在 warmup；2026-12-29 上線）
│  ├─ gift-steal/ ← 禮物爭奪戰（交換禮物＋功能牌，網址 /gift/steal/；2026-12-11 上線 8 語：Steal the Gift／Räuberwichteln／Le Cadeau volé／プレゼント争奪戦…）
│  ├─ yearend/    ← 賓果大亂鬥（尾牙特別企劃，網址 /yearend/bingo/；2026-12-10 先上 zh-TW、12-14 補齊 8 語）
│  ├─ raffle/     ← 摸彩券作戰（尾牙特別企劃，網址 /yearend/raffle/；2026-12-23 上線 8 語）
│  ├─ minis/      ← 大螢幕＋手機的共用小遊戲（12 個，邏輯／畫面／說明步驟／貼紙／8 語文案），不是 Worker；raffle、yearend 建置時複製進去，新小遊戲都加在這裡
│  └─ warmup/     ← 暖場遊戲：games/ 底下的定時炸彈、竹筍、上樓下樓、果園菜園動物園、倒放猜猜看、木頭人動作版、比手畫腳、比手畫腳接力賽、你畫我猜接力、福杯滿溢、秒數挑戰、我從來沒有、終極密碼、俄羅斯輪盤、誰是臥底、多數決、狼人殺主持人助手
│                   （同上，合在一個 assets-only Worker，2026-10-23 合併）
├─ packages/      ← 之後的共用程式（design tokens、房間系統、頁首頁尾、帶領播放器）
└─ docs/          ← 本文件、改版企劃、figma-variables.json
```

改的理由：改版要做共用房間系統、共用 design tokens 與頁首頁尾、帶領播放器模板，分 repo 時這些只能各複製一份，改一次要動六個地方。

原本「一個專案一個 repo」想保護的東西仍然成立：
- **獨立部署**：每個 `apps/*` 各自部署，Worker 名稱、`*.workers.dev` 網址、首頁的 rewrite 都沒變
- **獨立回滾**：Worker 用 `wrangler rollback`、Vercel 用各專案自己的部署歷史，互不影響
- 資料夾用**網址代號**命名（`/match/` ↔ `apps/match`），不再用編號

文件裡出現的 `web100_0X_...` 是舊的專案名稱，對照上表即可。

## 5.1 已移除語言的 301 轉址

2026/8 把語言從 18 種縮到 8 種之後，`cs / id / it / nl / pl / pt / ru / sv / th / vi` 這 10 種的網址全部變成 404。這些頁面原本被 Google 索引過，一次讓幾十個網址變 404 對站點品質訊號不利（當時正好在演算法降權的恢復期），所以 `vercel.json` 加了一批 301：

- `/{死語言}/...` → `/en/`
- `/{死語言}/avalon/...`、`/{死語言}/(game|rules)` → `/avalon/en`
- `/avalon/{死語言}/...` → `/avalon/en`

轉到 `en` 而不是 `/`，是因為 `/` 會再轉一次到 `/zh-TW/`——對原本看義大利文的訪客，英文比中文合理，而且少一跳。

**這批規則是過渡性的。** 哪天決定把某個語言做回來，記得先把它從這幾條的正則裡拿掉，否則新做的頁面會被自己的轉址吃掉。搶答（02）沒有這個問題，它一開始就只有 8 種語言。

## 6. 語言判斷邏輯

1. 網址帶語言 → 直接用該語言
2. 網址沒帶語言 → 依序看 `localStorage`、`web100_lang` cookie，都沒有就用預設語言（zh-TW）
3. 使用者手動切換語言時，寫入 `web100_lang` cookie（`path=/`，全站共用，供之後 Cloudflare Worker 判斷語言用）
4. Cookie 優先權 > IP 地區猜測（Worker 之後會依訪客 IP 對應語言自動導向，但使用者手動選過的語言不會被地區覆蓋）

## 7. 共用設計代幣

技術棧不同（React+Tailwind / 純 HTML+CSS+JS），無法直接共用元件庫，改為共用一份「規則」。

**唯一來源是 `design-tokens.css`（這個 repo 根目錄），不要把變數複製貼到別的 repo。** 其他專案直接引用正式網址：

```html
<link rel="stylesheet" href="https://www.vibeweb100.com/design-tokens.css">
```

配色來自 Figma 的變數庫（Primary / Secondary / Accent / Neutral 四組色階 + 一組半透明），`design-tokens.css` 裡的 primitive 變數跟 Figma 變數同名，語意層變數（`--color-bg`、`--color-accent`……）再指到 primitive。改配色時先動 Figma、再同步這份檔案，兩邊名字對得上就不會走鐘。

⚠️ `index.html` 的 `<style>` 裡有一份一模一樣的變數副本（內嵌是為了避免首屏閃色），改 `design-tokens.css` 時要兩邊一起改。

要改配色/字級/間距，只改這一份檔案，全系列專案下次部署就會拿到最新值。目前只提供變數，不含選取器樣式規則；深色/淺色是一組 `-light` 後綴的平行變數，怎麼切換（class、data-attribute、prefers-color-scheme）由各專案自己決定——各專案目前的切換機制還不一致（Homepage 用 `body.light` 表示淺色、Avalon 的 Tailwind 用 `darkMode: 'class'` 表示深色），統一這件事留給之後設計 UI 系統時處理。

共用元件規範：
- 圖示：一律用 **Material Symbols Rounded**（24px / wght 400 / GRAD 0 / opsz 24），從 <https://fonts.google.com/icons?icon.style=Rounded> 取。純 HTML 專案直接內嵌 SVG、把 `fill` 改成 `currentColor`（不要載整套字型，一顆圖示不值得多一個網路請求）；React 專案可用 `material-symbols` 套件，但樣式要選 Rounded
- 導覽列：左側 logo/系列名稱（連回首頁），右側放該專案自己的功能按鈕
- 頁尾：一條 `Primary/600` 分隔線，左邊是回首頁連結 `← Web100` + 專案編號（去掉 `web100_` 前綴，例如 `01_Avalon-Voice`），右邊是版權標語 `© 2026 Web100 Series`；640px 以下才斷行堆疊。首頁的頁尾是另一套：只置中放一行 `© 2026 Web100 Series`，沒有回首頁連結也沒有專案編號，不要跟著小專案改
- 導覽列/頁尾的文字維持語言中性（品牌名、專案編號、年份），不進 i18n 檔
- 按鈕：統一圓角、主色、hover 效果
- 按鈕 disabled：跟可點擊時的「立體」語言相反，用「壓扁」表示不能點——拿掉厚度陰影（`box-shadow: none`），底色換成同色階淺兩階、文字用該階對應的深字（例：淺色 `Secondary/800 on Secondary/200` 4.62:1，深色 `Primary/400 on Primary/800` 4.62:1），不要單純疊 `opacity-50`。外框式按鈕例外：本來就沒有厚度可拿，直接整體降到 40% 透明度即可（WCAG 1.4.3 不強制非互動元件的對比度）。不要另外加鎖頭一類的圖示——壓扁的樣式本身就是「不能點」的訊號，不需要疊加解釋
- 卡片容器：統一用 `--color-bg-card`、`--radius`、`--shadow-card`

## 8. AdSense 注意事項

- 子路徑架構下，審核以整個網域為單位
- 風險提醒：Google 對「內容農場」式大量相似小網站堆疊很敏感，100 個專案務必維持「每個都是真正對使用者有用的小工具/遊戲」

## 9. 專案進度追蹤

| 專案 | 狀態 | 部署平台 | 備註 |
|---|---|---|---|
| web100_00_Homepage | 已上線 | Vercel | 原始碼在 `apps/homepage`；2026-10-16 改版成 Woohop 新設計（首頁＋找遊戲／特別企劃／抽獎遊戲專頁（2026-12-24）／活動攻略，8 種語言；2026-12-01 破冰組合換成特別企劃、帶領指南改名活動攻略）。暫時代理 /avalon/* 到阿瓦隆 |
| web100_01_Avalon-Voice | 已上線 | Cloudflare Worker `woohop-avalon`（2026-12-31 跟首頁拆開，在 `apps/avalon` 跑 `npm run deploy`） | 已改為 /avalon/{lang}/ 網址結構，已裝 GA4 |
| Cloudflare Worker 路由總機 | 待實作 | Cloudflare Workers | 下一步優先要做的基礎建設 |
| web100_02_BuzzerGame | 已上線 | Cloudflare Workers | 單一 Worker 同時服務靜態檔與 Durable Object；8 種語言，已裝 GA4 |
| web100_03_PreferenceMatch | 已上線 | Cloudflare Workers | 二選一破冰配對，路徑 /match/；接法同搶答（網頁走代理、API 與 WebSocket 直連）|
| sneaky-artist（偷渡畫家） | 已上線（2026-11-04，8 語） | Cloudflare Workers | 大家用自己的手機同時畫一張圖、每人偷渡一個祕密題目，路徑 /sneaky-artist/；接法同搶答 |
| truths（兩真一假） | 已上線（2026-11-12，8 語） | Cloudflare Workers | 大家同時在自己手機上寫三句（兩真一假）、一個一個猜，路徑 /truths/；接法同搶答 |
| lineup（數字默契排排站） | 已上線（2026-11-20，8 語） | Cloudflare Workers | 每人手機拿 1～3 張不重複的 1～100 祕密數字，投票選主題、用主題形容、在手機上合力排順序、一張一張翻看排錯幾張（合作，類似 ito 但不用它的名字）。外語名 Secret Number Line-Up／価値観ならべ／이심전심 숫자 줄서기⋯。路徑 /lineup/，Worker woohop-lineup，接法同兩真一假 |
| gift（交換禮物拍賣會） | 已上線（2026-12-01，8 語） | Cloudflare Workers | 聖誕特別企劃：每人一樣多的錢、手機匿名出價搶禮物；電腦／平板開房就是主畫面兼主持台，同價輪盤抽小遊戲對決；天使與惡魔兩輪玩法 2026-12-02 上線。外語名 Gift Auction／Wichtel-Auktion／プレゼント交換オークション⋯。路徑 /gift/auction/，Worker woohop-gift，首頁「特別企劃」（/specials/，取代破冰組合）主打 |
| zhuyin（注音猜禮物） | 已上線（2026-12-07，8 語） | Cloudflare Workers | 聖誕特別企劃：活動前大家用手機出「想要的禮物」轉成注音、主辦抽題，每人照抽到的注音買禮物；聚會當天電腦投影一題一題揭曉。全部 HTTP（沒有 WebSocket），活動保留 30 天；寄信走 Gmail＋Apps Script。其他語言要另外設計玩法（拼音首字母、初聲⋯），首頁先標即將推出。路徑 /gift/zhuyin/，Worker woohop-zhuyin |
| gift-steal（禮物爭奪戰） | 已上線（2026-12-11，8 語） | Cloudflare Workers | 聖誕特別企劃第三款（原名進階抽籤）：每人一張功能牌（搶、指定、交換、護盾、二選一、亂點鴛鴦），輪流上台抽禮物當場拆、10 秒內可以搶，同搶用小遊戲對決，不會拿到自己帶的。只用手機能玩完，也能多一台主畫面（共用 party-screen）。WebSocket＋Durable Object，3～40 人。路徑 /gift/steal/，Worker woohop-gift-steal。 |
| yearend（賓果大亂鬥） | 已上線（2026-12-10 zh-TW、2026-12-14 8 語；外語名 Bingo Brawl／ビンゴ大会／빙고 대난투…） | Cloudflare Workers | 尾牙特別企劃：主持人電腦投影開球，每人手機一張 5×5 賓果卡自己蓋章；每 5 球一場小遊戲（8 種）、特殊球（幸運、交換、炸彈、洗牌…），前 1/8 自選一格；沒事每 5 秒自動開球；結算用頒獎台一級一級揭曉。WebSocket＋Durable Object，2～40 人，大螢幕共用 party-screen。路徑 /yearend/bingo/，Worker woohop-yearend |
| raffle（摸彩券作戰） | 已上線（2026-12-23，8 語；外語名 Raffle Rumble／Tombola-Battle／Tombola en folie／抽選会バトル／경품 추첨 대작전／Rifa a lo loco） | Cloudflare Workers | 尾牙特別企劃第二款：全場手機玩小遊戲搶分（預設 3 個，0～12 個可調，隨機抽或主持人挑，程式在 `apps/minis`）→ 排名 → 分數換摸彩券（保底一張）丟進箱子 → 大螢幕抽獎；也可以選直接照名次頒獎。WebSocket＋Durable Object，2～40 人，大螢幕共用 party-screen。路徑 /yearend/raffle/，Worker woohop-raffle |
| web100_04_HappyBingo | 已上線 | Cloudflare Workers | 找人配對的破冰賓果，路徑 /bingo/；接法同搶答。上線時只有 zh-TW／en，2026-08-26 補齊 8 種語言 |
| web100_05_TimeBomb | 已上線 | Cloudflare Workers | 一台手機傳著玩的定時炸彈，路徑 /bomb/；8 種語言。2026-10-23 起跟其他暖場遊戲合在 `apps/warmup` 的同一個 Worker（`woohop-warmup`）。**純前端卻走 Workers**，是第 4 節那條規則的例外，理由見下方 |
| bamboo（竹筍竹筍蹦蹦出） | 已上線（2026-10-20） | Cloudflare Workers | 第一個不用手機的遊戲（手機只在主持人手上帶領），路徑 /bamboo/；8 種語言（zh-TW 先上，同一天補齊；遊戲名用各地類似遊戲的名稱）。接法同定時炸彈（assets-only Worker） |
| stairs（上樓下樓） | 已上線（2026-10-21，8 種語言） | Cloudflare Workers | 不用手機的團康，手機帶規則、打節拍（共用 Leader.metronome，含配樂）、輸的人拉真心話大冒險；路徑 /stairs/；8 種語言（zh-TW 先上，同一天補齊；外語名用「電梯」）。接法同竹筍 |
| orchard（果園菜園動物園） | 已上線（2026-10-22，8 種語言） | Cloudflare Workers | 不用手機的團康：手機出主題、打三拍節拍（共用 Leader.metronome，含開場口令 intro 與配樂）、輸的人拉真心話大冒險；路徑 /orchard/。外語名用當地類似遊戲（en Concentration、ja 古今東西ゲーム、ko 아이엠그라운드 이름 대기）。接法同竹筍 |
| reverse（倒放猜猜看） | 已上線（2026-10-23，8 語） | Cloudflare Workers | 一支手機錄一句話倒過來播，大家學著唸再倒回來猜；人多可各自掃 QR code 打開錄音機搶答。不用房間、不用伺服器，錄音只在手機記憶體。路徑 /reverse/，跟其他暖場遊戲同一個 Worker（woohop-warmup） |
| statue（木頭人動作版） | 已上線（2026-10-28，8 語） | Cloudflare Workers | 一二三木頭人，但每人先在手機上抽一張動作卡（騎摩托車、螃蟹走路⋯⋯，一個動作一張插圖），用那個動作前進；遊戲結束時贏家抽一個動作讓輸家模仿、三連拍。手機只在主持人手上與抽卡時傳一圈。路徑 /statue/，跟其他暖場遊戲同一個 Worker（woohop-warmup） |
| charades（比手畫腳） | 已上線（2026-10-28，8 語） | Cloudflare Workers | 圍一圈輪流上台，手機出題（九類、各語言三百多題，可複選），只能比不能說，比到有人猜中為止；開始比之後題目蓋起來只畫方塊，猜不出來可以提示類型或一個字。題數＝人數 × 每人題數，跟倒放猜猜看同一套。路徑 /charades/，跟其他暖場遊戲同一個 Worker（woohop-warmup） |
| charades-relay（比手畫腳接力賽） | 已上線（2026-11-03，8 語） | Cloudflare Workers | 一隊排成一列，排頭看題目後一個比給一個看，最後一個人猜。每人 10／15／20 秒、時間到自動換人；每隊 3～15 分鐘限時，比誰猜中最多；猜的時候 10 秒自動提示類型、20 秒露一個字。不設幾隊（換隊按再玩一次）。路徑 /charades-relay/，跟其他暖場遊戲同一個 Worker（woohop-warmup） |
| drawing-relay（你畫我猜接力） | 已上線（2026-11-03，8 語） | Cloudflare Workers | 一支手機傳著畫：第 1 個人看題目畫，下一個人只看上一張圖 5 秒再畫，最後一個人看圖猜（字格＋10 秒提示類型）；揭曉時攤開每個人的畫。每人 20／30／45／60 秒、五種筆色，結束列出題目＋最後一張圖。路徑 /drawing-relay/，跟其他暖場遊戲同一個 Worker（woohop-warmup） |
| cup（福杯滿溢） | 已上線（2026-11-10，8 語） | Cloudflare Workers | 一支手機傳著玩：輪流往同一個容器加水（點一下開水、再點一次關水，一個人加一次），水面爬到杯口後被表面張力撐成凸起，誰讓水溢出來就輸。杯子大小照人數選（2–5／6–9／10–12 人），每局從八種容器隨機抽一種（三種不透明，靠流水聲的音高判斷水位），張力段鏡頭拉近杯口。也可以準備真的杯子和水一起玩。路徑 /cup/，跟其他暖場遊戲同一個 Worker（woohop-warmup） |
| seconds（秒數挑戰） | 已上線（2026-11-12，8 語） | Cloudflare Workers | 手機出一個目標秒數（5～15 秒隨機），點開始、再點停，數字前 1～3 秒看得到之後消失，看誰最接近。輪流按（一支手機傳，頒獎台）或一起按（每人一支，掃 QR code、不開房間，目標由種子算、大家亮手機比）。路徑 /seconds/，跟其他暖場遊戲同一個 Worker（woohop-warmup） |
| never（我從來沒有） | 已上線（2026-11-17，8 語） | Cloudflare Workers | 大家伸出一隻手輪流說「我從來沒有⋯⋯」，有做過的人折一根手指，五根折完出局，最後留著手指的人當國王、指定一個人拉真心話大冒險拉霸。手機每輪抽主題附例句（含「自由發揮」），開場可選反過來的「我曾經做過」。外語名 Never Have I Ever／したことないゲーム／손병호 게임⋯。路徑 /never/，跟其他暖場遊戲同一個 Worker（woohop-warmup） |
| password（終極密碼） | 已上線（2026-11-17，8 語） | Cloudflare Workers | 手機藏一個數字（1～50／1～100／1～1000 開場選），一支手機傳著輪流猜，太大太小範圍越縮越小，猜中密碼的人爆炸、拉真心話大冒險拉霸。自畫可愛數字鍵盤，沒有配樂。外語名 数字炸弹／업다운 게임／Higher or Lower／数字当てゲーム⋯。路徑 /password/，跟其他暖場遊戲同一個 Worker（woohop-warmup） |
| roulette（俄羅斯輪盤） | 已上線（2026-11-23，8 語） | Cloudflare Workers | 派對版俄羅斯輪盤：一支手機當拉炮傳下去，拉過的格子不重轉；格數照人數分級（6／12／18⋯），會爆的最多 10 發，全部砰完才拉真心話大冒險拉霸。程式在 apps/warmup/games/roulette，路徑 /roulette/ |
| undercover（誰是臥底） | 已上線（2026-11-23，8 語） | Cloudflare Workers | 先設人數和暱稱，一支手機傳著看詞（臥底的詞相近但不一樣，沒人知道自己是不是臥底），每人一句描述、投票點暱稱出局揭曉身分；題目 200 組 10 類、8 語在地化。程式在 apps/warmup/games/undercover，路徑 /undercover/ |
| majority（多數決） | 已上線（2026-12-17，8 語） | Cloudflare Workers | 主持人出題，3、2、1 大家同時用手指比選項，跟多數不一樣就坐下；先設人數、照人數給選項數，題目用共用選擇題題庫 choice-bank（十二類可選、預設全選）。程式在 apps/warmup/games/majority，路徑 /majority/ |
| werewolf（狼人殺主持人助手） | 已上線（2026-12-15，8 語） | Cloudflare Workers | 桌遊助手：一支手機傳著按住看身分，主持人照 Edge 語音旁白（8 語各自配音）帶夜晚，點選誰被刀、救、毒、查，自動記錄、結束出回顧卡；6～12 人經典板子、可加狼王。程式在 apps/warmup/games/werewolf，路徑 /werewolf/ |
| in-sync（默契大考驗） | 已上線（2026-12-21，8 語） | Cloudflare Workers | 兩人一組，主持人出題，3、2、1 同時說答案。兩種玩法：傳炸彈（不判定，爆在哪組哪組輸、拉霸）、限時挑戰（一組 60／90／120 秒算分、最後看排名）；各語言自己的題庫，傳炸彈混共用二選一題庫，路徑 /in-sync/ |
| mimic（聲音模仿大賽） | 已上線（2026-12-28，8 語） | Cloudflare Workers | 一支手機，1～8 人聽同一個聲音、輪流用嘴巴學，手機在本機比節奏、音調、音色、長度打分（沒有高低音的聲音不比音調），錄音不上傳。手機出題（45 題，授權記在 `SOUNDS.md`）或玩家自己錄聲音出題；最低分拉霸或扭蛋機，路徑 /mimic/。2026-12-29 加「出題傳給朋友」：錄音或上傳 5 秒內的聲音，朋友點連結就學、有排行榜、30 天自動刪；這部分的錄音會上傳，後端是 `apps/mimic-share`（Worker `woohop-mimic-share`，/mimic/api/*，一題一個 Durable Object） |
| web100_06_HappinessSimulator | 已上線 | Cloudflare Workers | 幸福小組七關互動信息，路徑 /happiness/；**只有 zh-TW**。接法同搶答（網頁與 /happiness/api 走代理、WebSocket 直連）。首頁上跟其他作品一樣是一張卡片、同樣大小，但換成幸福模擬器自己的像素風（硬邊框、硬陰影、右上角兩條線），標籤是「互動信息分享」 |

### 搶答遊戲的特殊接法：網頁走代理、WebSocket 直連

搶答是第一個需要長連線的專案，接法跟阿瓦隆**不一樣**，之後有 WebSocket 的專案照這個做：

- 網頁（HTML/CSS/JS）跟阿瓦隆一樣，由 `vercel.json` 的 rewrite 代理到 Worker
- **API 與 WebSocket 不走代理，客戶端直接連 `web100-02-buzzer-game.shiki0akira.workers.dev`**

原因是 `www.vibeweb100.com` 目前是 CNAME 指向 Vercel、沒有走 Cloudflare 代理（回應標頭是 `Server: Vercel`，沒有 `cf-ray`），而 Vercel 代理外部網址時對 WebSocket 升級的支援並不可靠。靜態頁過得去，長連線不一定。

客戶端的判斷在 `app/app.js` 的 `API_ORIGIN`：只有當頁面是從正式網域載入時才跨過去，本機開發、區網測試、直接開 workers.dev 都維持同源。Worker 那邊對正式網域開了 CORS（`src/worker.js` 的 `ALLOWED_ORIGINS`）。

等第 3 節的 Cloudflare Worker 路由總機做好、網域改由 Cloudflare 代理之後，這個繞道就可以整段拿掉，改回同源。

## 10. 每次開發新專案前的檢查清單

1. 對照第 2 節網址結構規則（遊戲代號在前、語言在後）
2. 對照第 7 節 design tokens
3. 判斷是純前端還是需要後端，選擇對應部署平台（第 4 節）
4. GitHub 開新 repo，依編號命名
5. 在首頁的 `vercel.json`（或 Cloudflare Worker 設定，等做好後）加轉發規則，**用白名單列出實際路徑**（第 3.1 節），加完亂打一個該專案底下的網址，要看到首頁的 404 頁
6. 部署完成後更新本文件第 9 節的進度追蹤表
7. 部署完成後更新 `README.md` 的「專案一覽」表格，補上正式網址與 GitHub 連結
