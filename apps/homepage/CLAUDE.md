# apps/homepage（Woohop 首頁）

Woohop 的網站首頁。純 HTML/CSS/JS、沒有框架，**2026-12-25 起由 Cloudflare 送出正式網域 `www.vibeweb100.com`：上線要在 `apps/edge` 跑 `npm run deploy`，push 不會更新正式網站**（步驟與退回方法見 `apps/edge/README.md`；Vercel 仍會跟著 push 建置，只當備援）。2026-10 改版成 Woohop 的新設計，視覺規則以 `design/brand-exploration.html`（設計系統頁）為準。

## 結構

| 位置 | 內容 |
|---|---|
| `src/locales.mjs` | **8 種語言的全部文案**（唯一來源）。遊戲名稱與短介紹跟各遊戲頁的用語一致；`faq` 常見問題只有 zh-TW |
| `scripts/prerender.js` | 建置：為 8 語言 × 4 頁產生 `dist/{lang}/`、`games/`、`specials/`、`guides/`，含 title、description、canonical、hreflang、og、結構化資料、sitemap |
| `assets/woohop.css`、`assets/woohop-art.js`、`assets/hero-art.js` | 從 `design/` 複製的設計系統樣式與插圖（**兩邊要同步改**） |
| `src/chrome.mjs` | **全站共用的導覽列與頁尾（HTML）**。首頁 prerender 與各遊戲的 build（`apps/warmup` 的暖場遊戲、`match`、`buzzer`、`bingo`）都 import 這一份；遊戲 build 也會把 `woohop.css`、`site.css`、`game.css`、`woohop-art.js`、`site.js`、`game.js` 複製進自己的 dist，所以**改這幾個檔案後，已改版的遊戲也要重新 build、部署**才會跟上 |
| `assets/game.js`、`game.css` 的「帶領元件」 | **`window.Leader`：步驟頭、說明規則插圖卡、真心話大冒險拉霸、選主題、抽卡取名、節拍器（含可分開開關的配樂）、倒放錄音機 `Leader.recorder`（2026-10-23 從倒放猜猜看抽出，含播放速度，文字是 locales.mjs 的 `rec*`）、動作抽卡 `Leader.actionCard`／`Leader.actionArt`（2026-10-28 從木頭人動作版抽出：28 個動作的 8 語名稱在 `src/action-cards.mjs`、一個動作一張插圖在 woohop-art.js 的 `Woohop.actionArt`，按鈕文字是 locales.mjs 的 `actionDraw`；`checkActions()` 在建置時擋沒有插圖的代號）**，竹筍、定時炸彈、上樓下樓共用（2026-10-21 抽出）。共用文字在 `src/locales.mjs`（`leadStep`、`slot*`、`theme*`、取名那批），拉霸題目在 `src/slot-prompts.mjs`、名稱庫在 `src/name-pools.mjs`（各遊戲 build 時嵌進當頁語言的那份）。抽卡取名的樣式都掛在 `.namer` 底下，不會跟定時炸彈的 `.pass-row` 打架。之後也打算做成桌遊助手類的獨立小工具 |
| **桌遊助手** `/{lang}/tools/` ＋ 小工具 `tools/truth-or-dare/`、`metronome/`、`names/`、`recorder/`（倒放錄音機，2026-10-23，可調 0.5～2 倍速，GA 事件 `tool_recorder_recorded`、`tool_recorder_played`）、`actions/`（動作抽卡，2026-10-28，輸的人模仿、三連拍，插圖是 `toolActions`（一疊卡、最上面一個問號＋相機，跟木頭人的 `art.statue` 分開），GA 事件 `tool_action_drawn`）、`words/`（抽題目，2026-10-28，勾選類型抽一題，題庫是全站共用的 `src/word-bank.mjs`（比手畫腳同一份，`wordsFor(語言, 用途)` 依 act／draw／say／name 篩題目，`checkWords()` 在建置時檢查），插圖 `toolWords`，GA 事件 `tool_word_drawn`）、`timer/`（計時器，2026-11-13，碼錶＋倒數，數字底塊複製自秒數挑戰，上面一個跑步小人 SVG 畫在 tools.js 裡；只有倒數時間到才響，GA 事件 `tool_timer_started`、`tool_timer_finished`）、`this-or-that/`（二選一・多數決題目，2026-12-17 上線 8 語，key `choices`：上面抽題卡、可切二／三／四選一、題目類型收合且預設全選；題庫是共用的 `src/choice-bank.mjs`，一語一檔在 `src/choice-bank/{lang}.mjs`，**各語言照當地習慣另寫、不是翻譯**，類型 id 要對得上、題數可以不同，範圍題可帶 `{2:[…],3:[…]}` 版本；`checkChoices()` 建置時檢查。之後多數決、喜好二選一也要改用這份。GA 事件 `tool_choice_drawn`）、`forfeits/`（懲罰扭蛋機，2026-12-25 上線 8 語：轉把手掉「做什麼」＋「怎麼做」兩顆蛋；元件自己一份 `assets/forfeits.js`／`.css` 的 `Leader.forfeits`、題庫與按鈕文字一語一檔在 `src/forfeit-bank/{lang}.mjs`（各語言另寫、每種 30×30），GA 事件 `tool_forfeit_drawn`；暖場遊戲結束時也用同一份，由 game.js 的 `Leader.penalty` 跟拉霸隨機出一種）。只做部分語言的工具列在 `TOOL_LANGS`，其他語言不產生頁面 | 2026-10-22 新增。導覽列的「桌遊助手」改連總覽頁（原本直連阿瓦隆）：阿瓦隆和小工具放同一個格子（橫式卡、寬螢幕一排三個，阿瓦隆排第一），不加分類標籤；數量多了再考慮分類或篩選。小工具本體就是遊戲裡的 `window.Leader`（game.js），頁面程式在 `assets/tools.js`，文案在 `src/tools-strings.mjs`（併進 `s.tools`），`TOOL_GAMES` 決定「也用在這些遊戲」。插圖在 woohop-art.js 的 `toolSlot`／`toolMetronome`／`toolNames`。GA 事件：`tool_slot_pulled`、`tool_metronome_started`、`tool_name_drawn`。抽卡取名 2026-10-28 改成跟抽題目一樣：一進來就能抽、主題收合（預設隨機＝所有主題混著抽）、抽過的列在下面不重複，不用遊戲的 `Leader.namer`（只用 `Leader.themes` 選主題）。加新工具：`PAGES`（chrome.mjs）、`TOOL_KEYS`＋文案、tools.js、vercel.json 的 `:tool(...)` 白名單、`apps/feedback` 的 `GAMES`（聯絡表單「跟哪個遊戲有關」，不在裡面會被當成沒選） |
| **抽獎遊戲專頁** `/{lang}/lucky-draw/` | 2026-12-24 上線 8 語。賓果大亂鬥＋摸彩券作戰的 SEO 專頁，主打「抽獎遊戲／互動抽獎」，也收超過 40 人的活動詢問（送 `/api/feedback`，類型 collab、內文【大型活動詢問】）。文案：繁中在 `src/lucky-draw.mjs`、其他語言一語一檔 `src/lucky-draw/{lang}.mjs`（照當地說法寫，建置時 `sameShape` 檢查結構一致）；畫面 `assets/lucky-draw.js`／`.css`、插圖 `assets/lucky-art.js`；13 個小遊戲的小圖從 `apps/minis` 產生（`scripts/lucky-minis-art.mjs` → `src/lucky-minis-art.mjs`）。首屏刻意用暖色放射光，跟首頁的藍色 W 陣列區隔，字級照首頁 `.hero`。改 `h1` 要重跑 `node scripts/og-image.mjs lucky-draw`。介紹影片：各語 `video` 填 YouTube id 就會出現 |
| **交換禮物遊戲專頁** `/{lang}/gift-exchange/` | 2026-12-24 做好 8 語。主打「交換禮物遊戲／線上交換禮物」，「玩法」留給攻略 gift-exchange-games。文案：繁中 `src/gift-exchange.mjs`、其他語言一語一檔 `src/gift-exchange/{lang}.mjs`（照當地說法寫，建置時檢查結構；試玩的題目 `word1`／`word2` 各語言字數不同、`_` 是空格子，`options` 三個都要符合 `word2` 的字首和字數）；版面、捲動引擎跟抽獎頁共用（`lucky-draw.js`／`.css`，prerender 的 `playSection`、`scenesSection`、`bigSection`），三款試玩在 `assets/gift-exchange.js`（`window.LdGames`）、插圖 `assets/gift-art.js`、配色 `assets/gift-exchange.css`。改 `lucky-draw.*` 兩頁都要看；檢查單一畫面用 `section.ldShow(進度)`。首屏按鈕是「直接開房／看 DEMO」，下一段用分岔圖分「禮物準備好了沒」兩類（`groups`：還沒準備＝注音猜禮物、已經帶來＝拍賣會和爭奪戰），視訊也能玩寫在前面；場合很明確，**不放小劇場**（老闆 12/24）。GA 前綴 `gifthub_` |
| 導覽列「特別企劃」下拉、頁尾四欄 | 2026-12-24。下拉項目在 `chrome.mjs` 的 `specialsSub`（互動抽獎、交換禮物；只放場合頁不放個別遊戲），字是連結、箭頭開下拉，手機面板直接列在下面。頁尾四欄：遊戲、特別企劃、其他資源、關於（過年頁加在 `specialsSub`，派對遊戲之後加在「遊戲」）。**阿瓦隆的頁尾、頂欄是自己一份**（`apps/avalon/src/components/SiteFooter.jsx`、`GameBar.jsx`），要一起改，改完在 `apps/avalon` 跑 `npm run deploy`（2026-12-31 起跟首頁分開部署） |
| **關於我們** `/{lang}/about/`（上面一段介紹、下面是聯絡表單 `#contact`）、**服務條款** `/{lang}/terms/`、**隱私權政策** `/{lang}/privacy/` | 2026-10-22 新增。聯絡我們原本是獨立的 `/{lang}/contact/`，同日併回關於頁（介紹精簡成一段，免費、不用註冊這類交給條款與隱私權政策），`vercel.json` 把舊網址 301 到 `about/`、網址參數照帶，about.js 帶著預設值時捲到表單。頁尾「關於」欄依序：關於我們、服務條款、隱私權政策。服務條款文案在 `src/terms-strings.mjs`（併進 `s.about.terms`），跟隱私權政策共用 `legalPage` 版型。文案在 `src/about-strings.mjs`（併進 `s.about`；執行期只嵌關於頁的 `form`），頁面程式 `assets/about.js`。表單送 `/api/feedback`，`vercel.json` 代理到 `apps/feedback` 的 Worker，寄到 woohop.app@gmail.com（類型的鍵兩邊要一致）。類型：推薦遊戲、修改建議（含回報問題）、合作邀約、其他；「跟哪個遊戲有關」只在修改建議時出現。網址可帶 `?game=bomb` 預選（自動選成修改建議），遊戲頁的「回報問題」可以直接連過來。GA 事件 `feedback_sent`。**隱私權政策要跟網站實際做的事一致**：加廣告（AdSense）、會員註冊、贊助金流、新的第三方服務時要改內容與 `updated` 日期（目前寫「目前不用註冊，之後有會員會是自願的並先更新本頁」）。**小額贊助（買杯咖啡）預留做法**：關於頁加 `id="support"` 區塊放外部贊助連結（不用後端），頁尾「關於」欄加一條連到 `about/#support` |
| `assets/party-screen.css`、`assets/party-screen.js` | **派對房間的大螢幕共用元件**（2026-12-09，交換禮物拍賣會、禮物爭奪戰、賓果大亂鬥共用）：大廳左卡（緞帶、房號、QR、設定標籤、`fitLobbyCard`）、大頭像、遊戲中左邊玩家欄 `.ps-side`、右下角控制列（`.ps-screen .host-bar`，小方塊 hover 才展開）。尺寸字級結構只改這裡，配色各遊戲用 `--ps-*` 變數蓋。用到的遊戲要把兩個檔案加進 build 的 `SITE_ASSET_FILES`，**也要加進 `vercel.json` 該遊戲的 `woohop/:file(...)` 白名單**（12/09 漏了，正式站 404、拍賣會只好先 rollback）；部署順序是首頁先上（push main）、遊戲 Worker 後上。改了要兩個遊戲都重 build、部署 |
| `chrome.mjs` 的 `relatedGames` | **玩法頁最下面的「你可能也會喜歡」**（2026-12-14，所有遊戲的 rules.html 在 `</main>` 後面放 `{{relatedGamesHtml}}`，阿瓦隆除外）。推薦**自動算分**：建置時讀 `assets/site.js` 的 `GAMES`（不另抄一份），手機、類型、用途、人數、時間相近加分，上線 30 天內的新遊戲 +2.5，取 4 個；`RELATED` 可手動指定。靜態輸出文字連結給爬蟲，site.js 換成遊戲卡，GA 事件 `related_game_click`。電腦一排四張（1080px 寬），手機橫向滑。**新遊戲上線後，要重新部署其他遊戲，它們的推薦才會算進新遊戲**；新遊戲自己的 rules.html 記得加 token、build 加 `relatedGamesHtml`（照抄現有的）。同一塊下面還有**「相關攻略」**（2026-12-23，先只有 zh-TW，`relatedGuides`）：自動找有介紹這個遊戲的文章，最多兩篇；新文章上線後遊戲要重新部署才會連過去。首頁的攻略區 zh-TW 固定留兩格給破冰攻略（prerender.js 的 `HOME_PINNED`） |
| **廣告** `src/ads.mjs` | 2026-12-31 試放 Google AdSense。攻略與暖場遊戲 12/31 上線，房間型遊戲 2027-01-01 上線。版位有四種、一頁最多一個：玩法頁（`relatedGames` 上面，所有遊戲的 rules.html 自動有）、攻略文章中間、桌遊助手每個工具頁的「怎麼用」下面（`tools`）、暖場遊戲裡的說明規則畫面最下面（`play`，warmup 的 build.js 接在 `rules-next` 後面，畫面出現才載入、離開始鈕 150px 以上，廣告來了框會縮到廣告的高度；注音猜禮物放在主辦的「怎麼玩」，聚會當天要投影的說明規則不放；其他房間型沒有說明規則畫面；`SLOTS.play` 填了編號才會輸出）。**遊戲進行中和大螢幕不放**（隱私權政策也這樣寫），後台自動廣告保持關閉。`SLOTS` 填廣告單元編號，空的就不輸出；玩法頁的要重新部署該遊戲才會出現。格式是 `auto`、不限尺寸（12/31 試過限定橫式，沒看到廣告），外面一層圓角白底、不加框線（site.css 的 `.ad-slot`）。只在正式網域載入廣告程式，本機用 `ADS_PREVIEW=1` 建置會看到虛線框。歐洲同意視窗在 AdSense 後台「隱私權與訊息」，要先發布才能上線 |
| `assets/site.css`、`assets/site.js` | 三頁共用的頁面樣式與程式（導覽、語言選單、遊戲卡、推薦器、GA、深淺模式切換） |

**深淺模式（全站）**：頁尾的 `.theme-switch`（chrome.mjs 的 footer）＋ `site.js` 的切換；`<head>` 一開始要放 `chrome.mjs` 的 `THEME_HEAD`（首頁 prerender 與四個遊戲的 build 都已接上，404 與阿瓦隆各有一份同樣的內嵌）。選擇記在 `localStorage web100-theme`。**顏色一律用 woohop.css 的變數**；JS 寫死在 SVG `fill` 屬性的顏色，用 `:root[data-theme="dark"] … use { fill }` 在 CSS 蓋過去（例：主視覺 W 陣列）。
| `assets/home.js`、`games.js`、`specials.js` | 各頁專用 |
| **特別企劃** `/{lang}/specials/` | 2026-12-01 取代破冰組合（`/combo/` 301 過來；GA4 10/16～11/24 進去 91 人只有 19 人點遊戲）。跟著節日／場合一檔一段，文案在 locales.mjs 的 `specials*`（`specialsSeasons`：[檔期, 標題, 說明, 已上線遊戲 key, 即將推出]）。首頁 Hero 下方第一塊是當季主打大卡（`specialsFeature`，珊瑚色 `.feature.coral`），換檔期時改 prerender.js 首頁那一塊（2026-12-31 起是 `luckyFeature` 互動抽獎，連到 `/lucky-draw/`，文案在 locales.mjs 的 `specialsLucky`；要換回單一遊戲就用 `specialsFeature(s, lang, 遊戲 key)`）。GA 事件 `special_click`（`source`：home／specials） |
| `og/{lang}.png`、`scripts/og-image.mjs` | 分享縮圖（1200×630，每語言一張，用首頁標語＋主視覺）。**版面是「置中安全區」**（2026-10-23）：標題、一句話、插圖都在中間 630×630 裡，LINE 小卡置中裁成正方形也完整；插圖描邊跟著放大倍率加粗（`ogStroke`）。同一支腳本也產生遊戲的縮圖（`node scripts/og-image.mjs bomb` → `apps/warmup/games/bomb/public/og/`），新遊戲改版時在 `TARGETS` 加一筆。**Vercel 建置時不會重產**（沒有瀏覽器）：改了 `heroTitle1/2` 或主視覺插圖後，本機跑 `node scripts/og-image.mjs`，把 PNG 一起 commit |
| `404.html` | 獨立頁（不走 prerender），Woohop 新設計：直接連 `/assets/woohop.css`＋`woohop-art.js`，八語文案內嵌、執行期判斷語言。深淺模式照記住的選擇或裝置（沒有切換鈕） |
| `design-tokens.css` | 舊的配色檔。monorepo 裡已經沒有人引用（阿瓦隆、404 都改版了），但舊專案可能用絕對網址連它，先留著照樣輸出 |

文案在建置時寫進靜態 HTML（給爬蟲），當頁語言的那一份也嵌進 `window.WOOHOP.t` 給執行期 JS 用，兩邊同一個來源。`ASSET_VERSION` 跟著 `assets/` 內容自動變，不用手動改；帶 `?v=` 的 js、css 瀏覽器會記住 7 天，圖片 1 天（`vercel.json` 的 `headers`，2026-12-25）。

本機預覽：`node scripts/prerender.js` 之後用 launch.json 的 `homepage-preview`（伺服器開在 `dist/`）。

## SEO 要守的

- 網址不變：`/{lang}/` 是舊網址；`/games/`、`/guides/` 是改版新增的；`/combo/`（破冰組合）2026-12-01 起 301 到 `/specials/`
- **`/guides/` 列表頁 2026-11-24 起開放收錄、進 sitemap**（原本 noindex，老闆說兩篇＋一排一篇的版型就可以做 SEO），結構化資料是 CollectionPage＋文章 ItemList。**文章本身**（`/{lang}/guides/{slug}/`，8 語，2026-11-23 第一篇）會收錄、進 sitemap（互相帶 hreflang），索引在 `src/guides.mjs`、內容一語一檔在 `src/guides/{slug}.{lang}.mjs`；新增一篇要改三處：`ARTICLES`、`vercel.json` 三條 `/:lang/guides/:slug(...)` 白名單、各語言 `guides`／`moreGuides` 放 slug 字串（建置時會檢查三邊對得上）。列表頁寫好的文章一排一篇、新的在前，發布 14 天內有 NEW 小標（site.js 依當天日期打開）；情境主圖是 `ARTICLES` 的 `scene`（三個遊戲插圖，woohop-art.js 的 `guideScene`）；分享縮圖跑 `node scripts/og-image.mjs guide:{slug}` 產生到 `og/guides/{slug}/`，有檔案文章頁才會用
- 常見問題（`faq`）只有 zh-TW，另外輸出 FAQPage 結構化資料
- 網站名稱 `Woohop`，結構化資料的 `alternateName` 保留 `Web100`
- 幸福模擬器不是遊戲（獨立專案），只出現在首頁專區與頁尾，不進遊戲清單與結構化資料的 ItemList
- 長文（活動攻略，2026-12-01 前叫「帶領指南」，網址 /guides/ 不變）新文章先寫繁中、老闆確認再補其他語言；8 語都寫，但**不丟翻譯 API 硬翻**：外語版照各語言遊戲頁的名稱、口令、例子重寫（2026/8 降權的教訓是翻譯品質，見 `src/guides.mjs` 開頭）

## 加新遊戲時要改的地方

1. `src/locales.mjs` 每個語言的 `games` 加上名稱與短介紹
2. `assets/site.js` 的 `GAMES` 加一筆（人數、時間、手機、目的、代表色）；`prerender.js` 的 `GAME_KEYS` 加上它，才會進靜態清單與結構化資料
3. 插圖加在 `design/brand-exploration.html` 的 `art`，再同步到 `assets/woohop-art.js`
4. 遊戲只做了部分語言（例如竹筍上線第一天只有 zh-TW）：`src/locales.mjs` 的 `GAME_LANGS` 列出有的語言，其他語言的首頁、找遊戲會標成「即將推出」、不連過去，靜態清單與結構化資料也不列
5. `vercel.json` 的 `rewrites` 加該遊戲的代理規則：**列白名單、不要 `/xxx/:path*` 全收**，並排在語言萬用規則之前（理由見 `docs/ARCHITECTURE.md` 3.1）

## 語言判斷

- 網址帶語言 → 直接用，並寫進 `localStorage['web100-lang']` 和 `web100_lang` cookie（`path=/`，全站共用，名稱不要改）
- `/` 沒帶語言 → `vercel.json` 先轉到 `/zh-TW/`；JS 那邊也會依上次選的語言轉（保險）
- 語言選單是一般連結，換語言就是換到另一個語言的同一頁
