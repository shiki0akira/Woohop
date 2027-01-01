/*
 * 廣告版位（Google AdSense，2026-12-31 試放）。全站只有這一份：
 *   rules  玩法頁：說明結束、「你可能也會喜歡」上面（chrome.mjs 的 relatedGames 帶進去，所有遊戲的 rules.html 都有）
 *   play   暖場遊戲裡的「說明規則」畫面最下面，離開始鈕 150px 以上（apps/warmup/scripts/build.js 插進去；2027-01-01 老闆要的）。
 *          那個畫面一開始是藏著的，等它出現、快捲到了才載入；一次造訪只載入一次
 *   tools  桌遊助手的每個小工具頁：「怎麼用」下面（prerender.js 的 toolPage），跟工具的按鈕隔一段文字；快捲到才載入
 *   guide  攻略文章：文章中間的段落標題前面（prerender.js 的 articlePage）
 *
 * SLOTS 填 AdSense 後台「廣告單元」的 data-ad-slot 數字（公開資訊，不是密碼）；空字串＝不輸出任何東西。
 * 遊戲進行中、活動大螢幕不放（老闆定），隱私權政策也這樣寫了。自動廣告在後台保持關閉。
 * 歐洲的同意視窗由 AdSense 的程式自己跳出來（後台「隱私權與訊息」），那則訊息發布之後才能填 SLOTS 上線。
 *
 * 格式用 auto、不限尺寸（12/31 試過限定橫式，沒看到廣告）。full-width-responsive 要是 false，不然手機上廣告會撐出卡片外框。
 * 只在正式網域載入廣告程式；本機和 workers.dev 顯示虛線框看位置，不會產生無效曝光。
 * 本機看版位：ADS_PREVIEW=1 再建置。
 */
const CLIENT = 'ca-pub-7964755440751319';
// play＝AdSense 後台的「說明規則」單元（2027-01-01 開）
const SLOTS = { rules: '4085077326', play: '8339252767', tools: '5843640889', guide: '5294217210' };

const LABEL = {
  'zh-TW': '廣告', en: 'Advertisement', de: 'Anzeige', fr: 'Publicité',
  ja: '広告', ko: '광고', es: 'Publicidad', 'zh-CN': '广告',
};

// 載不到（擋廣告）就把整塊收起來；沒有廣告可放時由 site.css 依 data-ad-status 收起來
const LOADER = `(function(){var b=document.currentScript.parentNode;if(!/^www\\.vibeweb100\\.com$/.test(location.hostname)){b.classList.add('is-preview');return}var s=document.createElement('script');s.async=true;s.crossOrigin='anonymous';s.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}';s.onerror=function(){b.hidden=true};document.head.appendChild(s);(window.adsbygoogle=window.adsbygoogle||[]).push({})})()`;

// 說明規則畫面：display:none 的時候量不到寬度，不能一開頁就載入
const LAZY_LOADER = LOADER.replace(/var s=document\.createElement.*$/, (load) => `var go=function(){${load.replace(/\}\)\(\)$/, '')}};if(!window.IntersectionObserver)return;var o=new IntersectionObserver(function(e){if(e.some(function(x){return x.isIntersecting})){o.disconnect();go()}},{rootMargin:'300px'});o.observe(b)})()`);

// 給阿瓦隆（React）用的同一份設定，見 apps/avalon/src/components/AdSlot.jsx。會跑在瀏覽器裡，不能碰 process
export function adUnit(lang, kind) {
  return { client: CLIENT, slot: SLOTS[kind], label: LABEL[lang] || LABEL.en, src: `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}` };
}

export function adSlot(lang, kind) {
  if (!(kind in SLOTS)) throw new Error('ads.mjs 沒有這個版位：' + kind);
  const slot = SLOTS[kind] || (process.env.ADS_PREVIEW ? '0' : '');
  if (!slot) return '';
  if (!/^\d+$/.test(slot)) throw new Error('ads.mjs 的 SLOTS 只能填數字：' + kind);
  const label = LABEL[lang] || LABEL.en;
  return `<aside class="ad-slot ad-${kind}" aria-label="${label}"><span class="ad-label">${label}</span><ins class="adsbygoogle" style="display:block" data-ad-client="${CLIENT}" data-ad-slot="${slot}" data-ad-format="auto" data-full-width-responsive="false"></ins><script>${kind === 'play' || kind === 'tools' ? LAZY_LOADER : LOADER}</script></aside>`;
}
