// 為 8 種語言 × 3 種頁面（首頁、找遊戲、破冰組合）各產生一份靜態 HTML，輸出到 dist/。
//
// 為什麼要這支：每個語言、每個頁面都要有自己的 lang、title、description、canonical、hreflang，
// 而且內文要直接寫在 HTML 裡——只靠 JS 填字的話，爬蟲看到的是空頁面，各語言也會互相搶同一組關鍵字。
//
// 文案的唯一來源是 src/locales.mjs；當頁語言的那一份也會嵌進 HTML（window.WOOHOP.t），
// 執行期的 JS（assets/site.js）讀同一份，畫面跟爬蟲看到的內容不會對不上。
//
// 網址：
//   /{lang}/          首頁
//   /{lang}/games/    找遊戲
//   /{lang}/specials/ 特別企劃（2026-12-01 取代破冰組合，/combo/ 301 過來）
//   /{lang}/tools/    桌遊助手（阿瓦隆＋小工具總覽，2026-10-22）
//   /{lang}/tools/truth-or-dare/、metronome/、names/、recorder/、actions/、words/   小工具（全站共用的帶領元件 window.Leader）
//   /{lang}/about/    關於我們＋聯絡表單（舊的 /contact/ 轉過來），/{lang}/terms/  服務條款，/{lang}/privacy/  隱私權政策（2026-10-22）
// 舊網址只有 /{lang}/，維持不變；其他是新增的。

import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, readdirSync, rmSync, cpSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { STRINGS, LANGS, DEFAULT_LANG, LANG_NAMES, GAME_LANGS, gameInLang } from '../src/locales.mjs';
import { navbar, footer, PAGES, local, esc, luckyPath, luckyTitle, giftPath, giftTitle, THEME_HEAD } from '../src/chrome.mjs';
import { TOOLS, TOOL_KEYS, TOOL_GAMES, toolInLang } from '../src/tools-strings.mjs';
import { SLOT } from '../src/slot-prompts.mjs';
import { THEMES, groupsFor } from '../src/name-pools.mjs';
import { actionsFor, checkActions } from '../src/action-cards.mjs';
import { wordsFor, checkWords } from '../src/word-bank.mjs';
import { choicesFor, checkChoices, optionsOf } from '../src/choice-bank.mjs';
import { FORFEITS, checkForfeits } from '../src/forfeit-bank.mjs';

import { ABOUT, FEEDBACK_TYPES } from '../src/about-strings.mjs';
import { TERMS } from '../src/terms-strings.mjs';
import { LUCKY } from '../src/lucky-draw.mjs';
import { GIFT } from '../src/gift-exchange.mjs';
import { adSlot } from '../src/ads.mjs';
import { MINI_ART } from '../src/lucky-minis-art.mjs';
import { ARTICLES, articleBySlug, GUIDE_UI } from '../src/guides.mjs';

// 小工具頁、關於／隱私頁的文案併進當頁語言的 STRINGS（s.tools、s.about），head／jsonLd／window.WOOHOP.t 都讀得到
// 動作抽卡：每個動作代號都要有插圖（woohop-art.js 的 actionArt）
checkActions(readFileSync(path.resolve('assets/woohop-art.js'), 'utf8'));
checkWords();
checkChoices();
checkForfeits();
for (const lang of LANGS) Object.assign(STRINGS[lang], { tools: TOOLS[lang], about: { ...ABOUT[lang], terms: TERMS[lang] } });
const isTool = (page) => TOOL_KEYS.includes(page);
// 這一頁有哪些語言（只有小工具可能不滿 8 種，見 TOOL_LANGS）
const pageLangs = (page) => LANGS.filter((l) => !isTool(page) || toolInLang(page, l));

const SITE = 'https://www.vibeweb100.com';
const OUT = path.resolve('dist');
// 不給 Google 收錄、不放進 sitemap 的頁面。帶領指南列表 2026-11-24 起開放（老闆：有兩篇文章、列表改成一排一篇，可以做 SEO 了）
const NOINDEX = new Set([]);
// 跟著 assets/ 的內容自動變（2026-12-25 起瀏覽器會把帶 ?v= 的檔案記住 7 天，手動改版本號忘了改就會卡在舊版）
const ASSET_VERSION = (() => {
  const dir = new URL('../assets/', import.meta.url);
  const h = createHash('sha256');
  for (const f of readdirSync(dir).filter((n) => /\.(js|css)$/.test(n)).sort()) h.update(f).update(readFileSync(new URL(f, dir), 'utf8').replace(/\r\n/g, '\n'));
  return h.digest('hex').slice(0, 8);
})();
// 分享縮圖改版時加一：LINE、Facebook 認圖片網址快取，檔名不變的話會一直顯示舊圖（2026-10-23 改成置中版 → 2）
const OG_VERSION = 2;

const fmt = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (k in v ? v[k] : ''));
const url = (lang, page) => `${SITE}/${lang}/${PAGES[page]}`;
const gameUrl = (lang, key) => (key === 'avalon' ? `/avalon/${lang}` : key === 'gift-auction' ? `/gift/auction/${lang}/` : key === 'gift-zhuyin' ? `/gift/zhuyin/${lang}/` : key === 'gift-steal' ? `/gift/steal/${lang}/` : key === 'yearend-bingo' ? `/yearend/bingo/${lang}/` : key === 'yearend-raffle' ? `/yearend/raffle/${lang}/` : `/${key}/${lang}/`); // 特例要跟 assets/site.js 的 gameUrl 一致
// JSON 嵌進 <script>：把 < 跳成 <，文案裡萬一有 </script> 才不會提早關掉標籤
const jsonForScript = (data) => JSON.stringify(data).replace(/</g, '\\u003c');

/* ---------- 共用的頁首、頁尾 ---------- */

// opts.path：不在 PAGES 裡的頁面（帶領指南文章）自己給網址；opts.alt(l) 給各語言的網址（沒有這個語言就回 null）
function head(s, lang, page, title, desc, jsonLd, css = [], opts = {}) {
  const self = opts.path ? SITE + opts.path : url(lang, page);
  const alt = opts.alt || ((l) => (pageLangs(page).includes(l) ? url(l, page) : null));
  const langs = LANGS.filter((l) => alt(l));
  const alternates = langs.map((l) => `    <link rel="alternate" hreflang="${l}" href="${alt(l)}" />`).join('\n')
    + (alt(DEFAULT_LANG) ? `\n    <link rel="alternate" hreflang="x-default" href="${alt(DEFAULT_LANG)}" />` : '') + '\n';
  const asset = (f) => `/assets/${f}?v=${ASSET_VERSION}`;
  return `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#f4f4f6" />
    ${THEME_HEAD}
    <meta name="google-adsense-account" content="ca-pub-7964755440751319" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(desc)}" />
${NOINDEX.has(page) && !opts.path ? '    <meta name="robots" content="noindex, follow" />\n' : ''}    <link rel="canonical" href="${self}" />
${alternates}    <meta property="og:type" content="${opts.path ? 'article' : 'website'}" />
    <meta property="og:site_name" content="Woohop" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(desc)}" />
    <meta property="og:url" content="${self}" />
    <meta property="og:locale" content="${lang.replace('-', '_')}" />
    <meta property="og:image" content="${opts.ogImage || `${SITE}/og/${lang}.png?v=${OG_VERSION}`}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${esc(opts.ogImage ? title : s.heroAlt)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${jsonForScript(jsonLd)}</script>
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-S7PE5687BG"></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag() { dataLayer.push(arguments); }
      // 只記正式網域：本機、區網 IP、workers.dev 的測試不送（2026-11-03，本機測試曾灌高開局次數）
      if (!/(^|\\.)vibeweb100\\.com$/.test(location.hostname)) window['ga-disable-G-S7PE5687BG'] = true;
      gtag('js', new Date());
      // 自動 page_view 關掉，由 assets/site.js 在載入時手動送（帶正確的 page_path）
      gtag('config', 'G-S7PE5687BG', { send_page_view: false });
    </script>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="${asset('woohop.css')}" />
    <link rel="stylesheet" href="${asset('site.css')}" />
${css.map((c) => `    <link rel="stylesheet" href="${asset(c)}" />`).join('\n')}
  </head>`;
}

// 每頁都嵌一份當頁語言的文案，執行期 JS 直接讀，不用再發請求
function scripts(s, lang, page, extra = [], more = {}) {
  const v = `?v=${ASSET_VERSION}`;
  // gameLangs：只開放部分語言的遊戲，site.js 在其他語言把它標成「即將推出」
  // 關於／隱私的長文只在靜態 HTML 裡；執行期只有聯絡頁的表單要用到文字
  const t = { ...s, about: page === 'about' ? { form: s.about.form } : undefined };
  const data = { lang, page, t, langs: LANGS, langNames: LANG_NAMES, gameLangs: GAME_LANGS, ...more };
  return `
    <script>window.WOOHOP = ${jsonForScript(data)};</script>
    <script src="/assets/woohop-art.js${v}"></script>
    <script src="/assets/site.js${v}"></script>
${extra.map((f) => `    <script src="/assets/${f}${v}"></script>`).join('\n')}`;
}

/* ---------- 遊戲清單（靜態版，給爬蟲與沒開 JS 的人；JS 會換成有插圖、能篩選的版本） ---------- */

const GAME_KEYS = ['match', 'bingo', 'bomb', 'buzzer', 'bamboo', 'stairs', 'orchard', 'reverse', 'statue', 'charades', 'charades-relay', 'drawing-relay', 'sneaky-artist', 'truths', 'cup', 'seconds', 'never', 'password', 'lineup', 'roulette', 'undercover', 'majority', 'in-sync', 'mimic', 'gift-auction', 'gift-zhuyin', 'gift-steal', 'yearend-bingo', 'yearend-raffle', 'avalon', 'werewolf'];
// 這個語言真的玩得到的遊戲（竹筍目前只有 zh-TW，見 locales.mjs 的 GAME_LANGS）
const gameKeysFor = (lang) => GAME_KEYS.filter((k) => gameInLang(k, lang));
function staticGames(s, lang, keys = gameKeysFor(lang)) {
  return keys
    .map((k) => `<a class="game" href="${gameUrl(lang, k)}"><h3>${esc(s.games[k][0])}</h3><p>${esc(s.games[k][1])}</p></a>`)
    .join('');
}

/* ---------- 結構化資料 ---------- */

function jsonLd(s, lang, page, title, desc) {
  const website = {
    '@type': 'WebSite',
    '@id': `${SITE}/#website`,
    url: `${SITE}/`,
    name: 'Woohop',
    // 改名前叫 Web100，留著舊名字，搜尋舊名字的人也找得到
    alternateName: ['Web100', 'vibeweb100'],
    inLanguage: LANGS,
  };
  const pageNode = {
    '@type': { about: 'AboutPage', guides: 'CollectionPage' }[page] || 'WebPage',
    '@id': `${url(lang, page)}#webpage`,
    url: url(lang, page),
    name: title,
    description: desc,
    inLanguage: lang,
    isPartOf: { '@id': `${SITE}/#website` },
  };
  const graph = [website, pageNode];
  if (page === 'home' || page === 'games') {
    // 首頁與找遊戲頁：宣告這是「可以直接開來玩的工具清單」，不是一篇推薦文
    graph.push({
      '@type': 'ItemList',
      name: page === 'home' ? s.heroTitle1 + s.heroTitle2 : s.gamesH1,
      itemListOrder: 'https://schema.org/ItemListUnordered',
      numberOfItems: gameKeysFor(lang).length,
      itemListElement: gameKeysFor(lang).map((k, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        item: {
          '@type': 'WebApplication',
          name: s.games[k][0],
          description: s.games[k][1],
          url: SITE + gameUrl(lang, k),
          applicationCategory: 'GameApplication',
          operatingSystem: 'Any',
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'TWD' },
        },
      })),
    });
  }
  // 首頁的常見問題；小工具頁有寫 faq 的（目前只有 zh-TW 抽題目）也輸出
  if (page === 'guides') {
    // 指南列表：宣告這頁是這個語言寫好的文章清單（新的在前）
    const list = guideList(s).filter((g) => typeof g === 'string').map((g) => articleBySlug(g));
    graph.push({
      '@type': 'ItemList',
      name: s.guidesH1,
      itemListOrder: 'https://schema.org/ItemListOrderDescending',
      numberOfItems: list.length,
      itemListElement: list.map((a, i) => ({ '@type': 'ListItem', position: i + 1, name: a.langs[lang].title, url: SITE + articlePath(a, lang) })),
    });
  }
  const faq = page === 'home' ? faqItems(s.faq) : isTool(page) ? faqItems(s.tools.items[page].faq) : [];
  if (faq.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${url(lang, page)}#faq`,
      mainEntity: faq.map((it) => ({
        '@type': 'Question',
        name: it.q,
        acceptedAnswer: { '@type': 'Answer', text: it.a.map(plain).join('\n') },
      })),
    });
  }
  if (page !== 'home') {
    const second = isTool(page) ? 'tools' : page;
    const items = [
      { '@type': 'ListItem', position: 1, name: s.home, item: url(lang, 'home') },
      { '@type': 'ListItem', position: 2, name: { games: s.gamesH1, specials: s.specialsH1, guides: s.guidesH1, tools: s.tools.h1, about: s.about.h1, terms: s.about.terms.h1, privacy: s.about.privacy.h1 }[second], item: url(lang, second) },
    ];
    if (isTool(page)) items.push({ '@type': 'ListItem', position: 3, name: s.tools.items[page].name, item: url(lang, page) });
    graph.push({ '@type': 'BreadcrumbList', itemListElement: items });
  }
  if (isTool(page)) {
    // 小工具本身：免費的網頁工具
    graph.push({
      '@type': 'WebApplication',
      name: s.tools.items[page].name,
      description: desc,
      url: url(lang, page),
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Any',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'TWD' },
    });
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}

/* ---------- 常見問題（只有 zh-TW） ----------
 * 內容寫在 HTML 裡（<details> 收合也看得到），SEO 不受影響；另外輸出 FAQPage 結構化資料。
 */
const faqItems = (faq) => (Array.isArray(faq) ? faq.map(([q, a]) => ({ q, a: [a] })) : []);
// **重點** 轉成 <strong>。先跳脫再轉換：跳脫過的文字不可能再有 < >，加進去的 <strong> 是唯一的標籤
const rich = (p) => esc(p).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
const plain = (p) => p.replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1');
function faqHtml(items, fmt = rich) {
  return items
    .map((it, i) => `<details name="faq"${i === 0 ? ' open' : ''}><summary>${esc(it.q)}</summary>${it.a.map((p) => `<p>${fmt(p)}</p>`).join('')}</details>`)
    .join('');
}

/* ---------- 指南卡片：寫好的文章在 locales.mjs 裡只放 slug 字串（標題、說明從 src/guides.mjs 拿），其他是 [類型, 標題, 說明, 分鐘] 標即將推出 ---------- */

const GUIDE_BADGE = { beginner: 'b-new', scene: 'b-info', tip: 'b-live' };
const articlePath = (a, lang) => `/${lang}/guides/${a.slug}/`;
// NEW 標籤：發布 14 天內。先藏在 HTML 裡，由 site.js 依瀏覽器當下的日期打開——頁面只在部署時產生，寫死的話兩週後沒部署就會一直掛著
const NEW_DAYS = 14;
const newUntil = (a) => new Date(Date.parse(a.published) + NEW_DAYS * 864e5).toISOString().slice(0, 10);
// 列表順序：寫好的文章照發布日期由新到舊（同一天就後加進 ARTICLES 的在前），即將推出的排在後面、維持 locales.mjs 的順序
function guideList(s) {
  const all = [...s.guides, ...s.moreGuides];
  const rank = (g) => { const a = articleBySlug(g); return [a.published, ARTICLES.indexOf(a)]; };
  const done = all.filter((g) => typeof g === 'string').sort((x, y) => {
    const [dx, ix] = rank(x), [dy, iy] = rank(y);
    return dx === dy ? iy - ix : dy.localeCompare(dx);
  });
  return [...done, ...all.filter((g) => typeof g !== 'string')];
}
// 首頁放 4 篇：平常是最新的 4 篇。繁中固定留兩格給破冰攻略（2026-12-23）——節慶文章一多，常年有人搜的那兩篇就從首頁消失了
const HOME_PINNED = { 'zh-TW': ['no-props-indoor-icebreakers', 'big-group-icebreakers'] };
function homeGuides(s, lang) {
  const pinned = HOME_PINNED[lang] || [];
  return [...guideList(s).filter((g) => !pinned.includes(g)).slice(0, 4 - pinned.length), ...pinned];
}
function guideCard(s, lang, g) {
  if (typeof g === 'string') {
    const a = articleBySlug(g), t = a && a.langs[lang];
    if (!t) throw new Error(`[${lang}] 指南卡片連到 ${g}，但 src/guides.mjs 沒有這篇的 ${lang} 版`);
    return `<a class="guide" href="${articlePath(a, lang)}" data-type="${a.type}">${newTab(a)}<span class="badge ${GUIDE_BADGE[a.type]}">${esc(s.guideTypes[a.type])}</span><h3>${esc(t.title)}</h3><p>${esc(t.desc)}</p><span class="meta">${guideDate(a, lang)} · ${esc(fmt(s.readMin, { n: t.min }))}</span></a>`;
  }
  const [type, title, desc, min] = g;
  const inner = `<span class="badge ${GUIDE_BADGE[type]}">${esc(s.guideTypes[type])}</span><h3>${esc(title)}</h3><p>${esc(desc)}</p><span class="meta">${esc(fmt(s.readMin, { n: min }))}</span>`;
  // 即將推出：跟 NEW 一樣騎在右上角框線上（灰色）
  return `<div class="guide is-disabled" aria-disabled="true" data-type="${type}"><span class="new-tab soon-tab">${esc(s.soon)}</span>${inner}</div>`;
}
// NEW：騎在卡片右上角框線上的黃色小標（跟「照著念」同款）
const newTab = (a) => `<span class="new-tab" data-new-until="${newUntil(a)}" hidden>NEW</span>`;
// 情境主圖：guides.js 依 data-scene（文章 slug）用 Woohop.guideScene 畫上；--hero 是淡淡的底色
const heroBox = (a, cls = '') => `<div class="guide-hero${cls}" data-scene="${a.slug}" style="--hero:${a.color}" aria-hidden="true"></div>`;
// 文章日期（列表與卡片上）：依語言的日期格式
const guideDate = (a, lang) => `<time datetime="${a.published}">${esc(new Intl.DateTimeFormat(lang, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(a.published)))}</time>`;
// 指南列表頁：寫好的文章一排一篇（左邊主圖、右邊文字，手機上主圖在上），即將推出的縮成下面一小塊清單
function guideRows(s, lang) {
  const list = guideList(s);
  const rows = list.filter((g) => typeof g === 'string').map((g) => {
    const a = articleBySlug(g), t = a.langs[lang];
    return `<a class="guide-row" href="${articlePath(a, lang)}" data-type="${a.type}">${newTab(a)}${heroBox(a)}<div class="guide-row-text"><h2>${esc(t.title)}</h2><p>${esc(t.desc)}</p><span class="meta"><span class="badge ${GUIDE_BADGE[a.type]}">${esc(s.guideTypes[a.type])}</span><span>${guideDate(a, lang)} · ${esc(fmt(s.readMin, { n: t.min }))}</span></span></div></a>`;
  });
  const soon = list.filter((g) => typeof g !== 'string').map(([type, title]) => `<li data-type="${type}"><span class="badge ${GUIDE_BADGE[type]}">${esc(s.guideTypes[type])}</span><span>${esc(title)}</span></li>`);
  return `<div class="guide-rows">${rows.join('')}</div>${soon.length ? `
        <section class="guide-soon" id="guide-soon"><h2>${esc(s.soon)}</h2><ul>${soon.join('')}</ul></section>` : ''}`;
}

/* ---------- 頁面 ---------- */

function homePage(lang) {
  const s = STRINGS[lang];
  const title = s.seoTitle, desc = s.seoDesc;
  const badges = (list, cls) => list.map((b) => `<span class="badge ${cls}">${esc(b)}</span>`).join('');
  return `${head(s, lang, 'home', title, desc, jsonLd(s, lang, 'home', title, desc))}
  <body>${navbar(s, lang, 'home')}
      <main id="main">
        <section class="hero">
          <div class="hero-bg" aria-hidden="true"><svg id="hero-tiles"></svg></div>
          <div>
            <span class="kicker">${esc(s.heroKicker)}</span>
            <h1><span>${esc(s.heroTitle1)}</span> <span>${esc(s.heroTitle2)}</span></h1>
            <p class="lead">${esc(s.heroLead)}</p>
            <div class="cta">
              <a class="btn btn-lg btn-solid" href="${local(lang, 'games')}">${esc(s.heroCta)}</a>
              <button class="btn btn-lg btn-secondary" type="button" id="hero-random"><svg><use href="#i-dice"/></svg>${esc(s.heroRandom)}</button>
            </div>
            <div class="trust">${s.trust.map((x) => `<span><svg><use href="#i-check"/></svg>${esc(x)}</span>`).join('')}</div>
          </div>
          <div class="hero-art">
            <svg id="hero-illo" viewBox="0 0 530 380" role="img" aria-label="${esc(s.heroAlt)}"></svg>
          </div>
        </section>

        <section id="specials">
          <div class="section-head">
            <div><span class="kicker">${esc(s.navSpecials)}</span><h2>${esc(s.specialsTitle)}</h2></div>
            <a class="link" href="${local(lang, 'specials')}">${esc(s.specialsMore)}</a>
          </div>
          ${luckyFeature(s, lang)}
        </section>

        <section id="finder">
          <div class="section-head"><div><span class="kicker">${esc(s.finderKicker)}</span><h2>${esc(s.finderTitle)}</h2><p>${esc(s.finderLead)}</p></div></div>
          <div id="finder-root"><div class="game-grid">${staticGames(s, lang)}</div></div>
        </section>

        <section id="boardgame">
          <div class="section-head"><div><span class="kicker">${esc(s.boardKicker)}</span><h2>${esc(s.boardTitle)}</h2></div></div>
          <div class="feature">
            <div class="art-box" data-art="avalon"></div>
            <div>
              <h3>${esc(s.games.avalon[0])}</h3>
              <p>${esc(s.avalonLong)}</p>
              <div class="row" style="margin-top:12px">${badges(s.avalonBadges, 'b-info')}</div>
            </div>
            <a class="btn btn-lg btn-solid" href="/avalon/${lang}">${esc(s.avalonCta)}</a>
            <svg class="w-row" viewBox="0 0 354 48" aria-hidden="true" data-w-row="#3D54B6"></svg>
          </div>
        </section>

        <section id="happiness">
          <div class="section-head"><div><span class="kicker">${esc(s.happyKicker)}</span><h2>${esc(s.happyTitle)}</h2></div></div>
          <div class="feature mint">
            <div class="art-box" data-art="happiness"></div>
            <div>
              <h3>${esc(s.games.happy[0])}</h3>
              <p>${esc(s.happyLong)}</p>
              <div class="row" style="margin-top:12px">${badges(s.happyBadges, 'b-live')}</div>
              ${s.happyNote ? `<p class="note">${esc(s.happyNote)}</p>` : ''}
            </div>
            <a class="btn btn-lg g-mint" href="/happiness/zh-TW/">${esc(s.happyCta)}</a>
            <svg class="w-row" viewBox="0 0 354 48" aria-hidden="true" data-w-row="#4FB59A"></svg>
          </div>
        </section>
        <section id="party">
          <div class="section-head"><div><span class="kicker">${esc(s.partyKicker)}</span><h2>${esc(s.partyTitle)}</h2><p>${esc(s.partyLead)}</p></div></div>
          <div class="party">
            <div class="party-steps">${s.partySteps.map(([b, d]) => `<div class="party-step"><b>${esc(b)}</b><span>${esc(d)}</span></div>`).join('')}</div>
            <div class="row"><button class="btn btn-secondary" type="button" disabled>${esc(s.partyCta)}</button><span class="badge b-soon">${esc(s.soon)}</span></div>
          </div>
        </section>

        <section id="guides">
          <div class="section-head"><div><span class="kicker">${esc(s.guidesKicker)}</span><h2>${esc(s.guidesTitle)}</h2></div><a class="link" href="${local(lang, 'guides')}">${esc(s.seeAllGuides)}</a></div>
          <div class="guides">${homeGuides(s, lang).map((g) => guideCard(s, lang, g)).join('')}</div>
        </section>
${s.faq ? `
        <section id="faq">
          <div class="section-head"><div><h2>${esc(s.faqKicker)}</h2></div></div>
          <div class="faq-wrap">
            <div class="faq">${faqHtml(faqItems(s.faq))}</div>
            <div class="faq-art"><svg id="faq-illo" viewBox="0 0 320 300" role="img" aria-label="${esc(s.faqKicker)}"></svg></div>
          </div>
        </section>` : ''}
      </main>
${footer(s, lang, 'home')}
${scripts(s, lang, 'home', ['hero-art.js', 'home.js'])}
  </body>
</html>
`;
}

function gamesPage(lang) {
  const s = STRINGS[lang];
  const title = s.gamesSeoTitle, desc = s.gamesSeoDesc;
  return `${head(s, lang, 'games', title, desc, jsonLd(s, lang, 'games', title, desc))}
  <body>${navbar(s, lang, 'games')}
      <main id="main">
        <div class="page-head">
          <h1>${esc(s.gamesH1)}</h1>
          <p>${esc(s.gamesLead)}</p>
        </div>
        <section style="padding-top:20px">
          <div id="finder-root"><div class="game-grid">${staticGames(s, lang)}</div></div>
        </section>
      </main>
${footer(s, lang, 'games')}
${scripts(s, lang, 'games', ['games.js'])}
  </body>
</html>
`;
}

/* ---------- 特別企劃（2026-12-01 取代破冰組合）：跟著節日、聚會場合的遊戲，一檔一段 ---------- */
const specialsGameUrl = (key, lang) => (key.startsWith('gift-') ? `/gift/${key.slice(5)}/${lang}/` : key === 'yearend-bingo' ? `/yearend/bingo/${lang}/` : key === 'yearend-raffle' ? `/yearend/raffle/${lang}/` : `/${key}/${lang}/`);

// 聖誕檔期大卡的底：上面一串三角旗、飄雪、下面雪丘＋幾棵小樹、星星。
// 跟遊戲主畫面同一套聖誕色，向量色塊不描線（老闆 11/28：聖誕圖示用色塊不要線條）。卡片寬度會變，所以分成上緣、左下、右下三塊各自貼邊
function xmasDeco(variant = 'flags') {
  const flags = Array.from({ length: 40 }, (_, i) => {
    const x = i * 30, c = ['#d9473a', '#3fa37f', '#ffc628'][i % 3];
    return `<path d="M${x + 4} 6L${x + 26} 6L${x + 15} 26Z" fill="${c}"/>`;
  }).join('');
  const tree = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">
      <rect x="-5" y="40" width="10" height="14" fill="#9a6b3f"/>
      <path d="M0 0L26 44H-26Z" fill="#3fa37f"/><path d="M0 0L26 44H0Z" fill="#348c6c"/>
      <path d="M0 -14L20 18H-20Z" fill="#4fb59a"/><path d="M0 -14L20 18H0Z" fill="#43a086"/>
      <path d="M0 -26l3 6 7 .6-5 4.6 1.4 6.8-6.4-3.4-6.4 3.4 1.4-6.8-5-4.6 7-.6z" fill="#ffc628"/></g>`;
  const snow = [[8, 30, 3], [22, 64, 2], [44, 18, 2.5], [70, 48, 3], [86, 22, 2], [96, 70, 2.5], [60, 80, 2], [34, 88, 3], [78, 92, 2], [52, 36, 2]]
    .map(([x, y, r]) => `<circle cx="${x}%" cy="${y}%" r="${r}" fill="#fff" opacity=".85"/>`).join('');
  // 第二張（注音猜禮物，綠卡）換一套：上緣掛一串聖誕球（老闆 12/07：不要每張都紅色三角旗）
  const balls = Array.from({ length: 30 }, (_, i) => {
    const x = 20 + i * 40, len = [10, 18, 6, 14, 22][i % 5], c = ['#d9473a', '#ffc628', '#ffffff', '#7489e6', '#d9473a', '#ffc628'][i % 6];
    return `<path d="M${x} 4V${4 + len}" stroke="#8a5a2b" stroke-width="1.5" opacity=".45"/><rect x="${x - 3}" y="${2 + len}" width="6" height="4" rx="1" fill="#c9a24a"/><circle cx="${x}" cy="${13 + len}" r="8" fill="${c}"/><circle cx="${x - 3}" cy="${10 + len}" r="2.2" fill="#fff" opacity=".7"/>`;
  }).join('');
  // 第三張（禮物爭奪戰，藍卡）：一串小燈泡
  const bulbs = Array.from({ length: 24 }, (_, i) => {
    const x = 25 + i * 50, c = ['#ffc628', '#d9473a', '#3fa37f', '#f3a4fb'][i % 4];
    return `<path d="M${x - 25} 5Q${x} 22 ${x + 25} 5" fill="none" stroke="#303a66" stroke-width="2" opacity=".5"/><rect x="${x - 3}" y="12" width="6" height="5" rx="1" fill="#303a66" opacity=".7"/><path d="M${x - 5} 17h10q3 9-5 14-8-5-5-14z" fill="${c}"/>`;
  }).join('');
  const top = variant === 'lights'
    ? `<svg class="xd-flags xd-lights" viewBox="0 0 1200 34" preserveAspectRatio="xMinYMin slice">${bulbs}</svg>`
    : variant === 'balls'
    ? `<svg class="xd-flags xd-balls" viewBox="0 0 1200 44" preserveAspectRatio="xMinYMin slice"><path d="M0 4H1200" stroke="#8a5a2b" stroke-width="2" opacity=".5"/>${balls}</svg>`
    : `<svg class="xd-flags" viewBox="0 0 1200 30" preserveAspectRatio="xMinYMin slice"><path d="M0 6H1200" stroke="#8a5a2b" stroke-width="2" opacity=".5"/>${flags}</svg>`;
  // 綠卡（聖誕球那套）不放角落插圖：卡片比較矮，會被遊戲插圖擋住（老闆 12/07：不要為了放插圖把卡片拉高）
  const corner = variant !== 'flags' ? '' : `${tree(40, 36, .8)}${tree(100, 26, 1)}${tree(160, 40, .7)}`;
  return `<div class="xmas-deco" aria-hidden="true">
            ${top}
            <svg class="xd-snow" width="100%" height="100%">${snow}</svg>
            <svg class="xd-hill" viewBox="0 0 1200 60" preserveAspectRatio="none"><path d="M0 34Q150 8 320 30T640 26T960 22T1200 30V60H0Z" fill="#fff" opacity=".75"/></svg>
            ${corner ? `<svg class="xd-trees" viewBox="0 0 200 90">${corner}</svg>` : ''}
          </div>`;
}

// 首頁和特別企劃頁共用的大卡：當季主打的遊戲（珊瑚色，跟阿瓦隆的靛藍、幸福模擬器的薄荷綠分開）
function specialsFeature(s, lang, key, headTag = 'h3') {
  const [name, desc] = s.games[key];
  const xmas = key.startsWith('gift-'); // 聖誕檔期（交換禮物系列）：底換成聖誕裝飾，卡片長得一樣
  const zhuyin = key === 'gift-zhuyin'; // 按鈕文字和標籤各遊戲自己的
  const steal = key === 'gift-steal';
  const yearend = key === 'yearend-bingo';
  const raffle = key === 'yearend-raffle'; // 尾牙第二張用藍卡，跟賓果的珊瑚色分開（老闆 12/07：不要每張都同色）
  // 2026-12-02 老闆：插圖不要底色和框、分成左插圖右文字兩塊，整張卡都能點（hover 整塊浮起來）
  // 2026-12-07 老闆：兩張聖誕卡不要都紅色，注音猜禮物用聖誕綠＋聖誕球；禮物爭奪戰用冬天的藍＋燈泡
  return `<a class="feature ${zhuyin ? 'mint xmas-green' : steal ? 'blue xmas-blue' : raffle ? 'blue' : 'coral'} feature-link${xmas ? ' is-xmas' : ''}" href="${specialsGameUrl(key, lang)}" data-special="${key}">
            <div class="art-box" data-art="${key}"></div>
            <div class="feature-body">
              <${headTag}>${esc(name)}</${headTag}>
              <p>${esc(desc)}</p>
              ${key === 'gift-auction' && s.specialsModes ? `<div class="feature-modes"><span class="fm-title">${esc(s.specialsModesTitle)}</span><ul>${s.specialsModes.map(([t, d]) => `<li><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('')}</ul></div>` : ''}
              <div class="feature-foot">
                <div class="row">${(zhuyin ? s.specialsBadgesZhuyin : steal ? s.specialsBadgesSteal : yearend ? s.specialsBadgesYearend : raffle ? s.specialsBadgesRaffle : s.specialsBadges).map((b) => `<span class="badge b-new">${esc(b)}</span>`).join('')}</div>
                <span class="btn btn-lg ${zhuyin ? 'g-mint' : steal || raffle ? 'g-blue' : 'g-coral'}">${esc(zhuyin ? s.specialsCtaZhuyin : steal ? s.specialsCtaSteal : yearend ? s.specialsCtaYearend : raffle ? s.specialsCtaRaffle : s.specialsCta)}</span>
              </div>
            </div>
            ${xmas ? xmasDeco(zhuyin ? 'balls' : steal ? 'lights' : 'flags') : `<svg class="w-row" viewBox="0 0 354 48" aria-hidden="true" data-w-row="${raffle ? '#7489E6' : '#EE7B6A'}"></svg>`}
          </a>`;
}

// 首頁主打「互動抽獎」（2026-12-31 老闆：聖誕過了，改推互動抽獎）：版型同上，連到抽獎專頁而不是單一遊戲
function luckyFeature(s, lang) {
  const t = s.specialsLucky, lucky = LUCKY[lang];
  const badges = [lucky.trust[0], s.specialsBadgesYearend[1], lucky.trust[1]];
  return `<a class="feature coral feature-link is-main" href="${luckyPath(lang)}" data-special="lucky-draw">
            <div class="art-box" data-art="yearend-raffle"></div>
            <div class="feature-body">
              <h3>${esc(lucky.crumb)}</h3>
              <p>${esc(t.desc)}</p>
              <div class="feature-modes"><ul>${t.modes.map(([b, d]) => `<li><b>${esc(b)}</b><span>${esc(d)}</span></li>`).join('')}</ul></div>
              <div class="feature-foot">
                <div class="row">${badges.map((b) => `<span class="badge b-new">${esc(b)}</span>`).join('')}</div>
                <span class="btn btn-lg g-coral">${esc(t.cta)}</span>
              </div>
            </div>
            <svg class="w-row" viewBox="0 0 354 48" aria-hidden="true" data-w-row="#EE7B6A"></svg>
          </a>`;
}

function specialsPage(lang) {
  const s = STRINGS[lang];
  const title = s.specialsSeoTitle, desc = s.specialsSeoDesc;
  const seasons = s.specialsSeasons.map(([when, name, lead, live, soon]) => `
        <section class="season"${live.includes('gift-auction') ? ' id="gift"' : ''}>
          <div class="section-head"><div><span class="kicker">${esc(when)}</span><h2>${esc(name)}</h2><p>${esc(lead)}</p></div></div>
          ${live.map((key) => specialsFeature(s, lang, key)).join('')}
          ${live.includes('yearend-raffle') && LUCKY[lang] ? `<p class="season-soon"><a class="link" href="${luckyPath(lang)}">${esc(luckyTitle(lang))}</a></p>` : ''}
          ${live.includes('gift-auction') && GIFT[lang] ? `<p class="season-soon"><a class="link" href="${giftPath(lang)}">${esc(giftTitle(lang))}</a></p>` : ''}
          ${soon.length ? `<ul class="season-soon">${soon.map((x) => `<li><span class="badge b-soon">${esc(s.specialsSoon)}</span><span>${esc(x)}</span></li>`).join('')}</ul>` : ''}
        </section>`).join('');
  return `${head(s, lang, 'specials', title, desc, jsonLd(s, lang, 'specials', title, desc))}
  <body class="specials-page">${navbar(s, lang, 'specials')}
      <main id="main">
        <div class="page-head">
          <h1>${esc(s.specialsH1)}</h1>
          <p>${esc(s.specialsPageLead)}</p>
        </div>${seasons}
      </main>
${footer(s, lang, 'specials')}
${scripts(s, lang, 'specials', ['specials.js'])}
  </body>
</html>
`;
}

function guidesPage(lang) {
  const s = STRINGS[lang];
  const title = s.guidesSeoTitle, desc = s.guidesSeoDesc;
  const types = [['all', s.guidesAll], ...Object.entries(s.guideTypes)];
  return `${head(s, lang, 'guides', title, desc, jsonLd(s, lang, 'guides', title, desc))}
  <body class="guides-page">${navbar(s, lang, 'guides')}
      <main id="main">
        <div class="page-head">
          <h1>${esc(s.guidesH1)}</h1>
          <p>${esc(s.guidesLead)}</p>
        </div>
        <div class="row guide-filter" role="group" aria-label="${esc(s.guidesH1)}" id="guide-filter">${types.map(([k, label], i) => `<button class="chip" type="button" aria-pressed="${i === 0}" data-type="${k}">${i === 0 ? '<svg><use href="#i-check"/></svg>' : ''}${esc(label)}</button>`).join('')}</div>
        <div id="guides-root">${guideRows(s, lang)}</div>
      </main>
${footer(s, lang, 'guides')}
${scripts(s, lang, 'guides', ['guides.js'])}
  </body>
</html>
`;
}

/* ---------- 帶領指南文章（8 語，內容在 src/guides/，介面文字在 src/guides.mjs 的 GUIDE_UI） ----------
 * 遊戲區塊：標題連到遊戲頁（後面一個 >），介紹完放一塊橫式連結（左邊插圖由 guides.js 依 data-art 畫上，右邊名稱＋兩行說明）。
 * 寬螢幕章節列表放右邊、跟著捲動；窄螢幕收合在內文上面。
 */
// 段落：**粗體**、[文字](game:代號)／[文字](page:頁面)／[文字](/網址)；chev：連結文字後面加一個 >（遊戲名稱用）
const CHEV = '<svg class="chev" aria-hidden="true"><use href="#i-back"/></svg>';
const resolveHref = (href, lang) => {
  if (href.startsWith('game:')) return gameUrl(lang, href.slice(5));
  if (href.startsWith('page:')) return local(lang, href.slice(5));
  if (href.startsWith('guide:')) return `/${lang}/guides/${href.slice(6)}/`;
  return href;
};
const inline = (p, lang, chev = false) => rich(p).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, href) => `<a class="link" href="${resolveHref(href, lang)}">${t}${chev ? CHEV : ''}</a>`);
const anchor = (i) => `s${i + 1}`;

// 人數・時間・熱鬧程度・準備：用「・」分開，一段一個標籤；有星星的那段標成黃色（老闆 12/01：標籤要明顯）
const needTags = (need) => `<p class="need">${need.split('・').map((x) => `<span class="need-tag${/★/.test(x) ? ' is-stars' : ''}">${esc(x.trim())}</span>`).join('')}</p>`;
// 文章截圖（img/guides/{slug}/*.webp）：讀 WebP 檔頭拿寬高，寫進 <img width height> 免得載入時版面跳動
const webpSize = (file) => {
  const b = readFileSync(file);
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  throw new Error('看不懂的 WebP：' + file);
};
// 文章 h1：在第一個問號或冒號後面斷成兩行，後半句各自不拆開（老闆 12/01：「怎麼帶？主持人…完整流」斷在詞中間）
const h1Lines = (h) => { const m = h.match(/^(.+?(?:[？?：]|: ))(.+)$/); return m ? `<span class="article-h1-line">${esc(m[1].trim())}</span><span class="article-h1-line">${esc(m[2].trim())}</span>` : esc(h); };
// 遊戲／玩法區塊的「怎麼玩」步驟（有寫 steps 才出現）
const steps = (b, lang) => (b.steps ? `<ol class="guide-steps">${b.steps.map((x) => `<li>${inline(x, lang)}</li>`).join('')}</ol>` : '');

function articleBlock(s, lang, ui, b, i, a) {
  if (b.h2) return `<h2 id="${anchor(i)}">${esc(b.h2)}</h2>`;
  if (b.h3) return `<h3 class="guide-h3">${esc(b.h3)}</h3>`;
  if (typeof b.p === 'string' && !b.game) return `<p>${inline(b.p, lang)}</p>`;
  if (b.ul) return `<ul>${b.ul.map((x) => `<li>${inline(x, lang)}</li>`).join('')}</ul>`;
  if (b.table) {
    // 每一列第一格是遊戲代號：名稱用該語言的遊戲名，連到遊戲頁；不是我們的遊戲（例如交換禮物的抽籤）就照字面顯示
    const { head: th, rows } = b.table;
    const rowHead = (key) => (s.games[key] ? `<a class="link" href="${gameUrl(lang, key)}">${esc(s.games[key][0])}${CHEV}</a>` : esc(key));
    return `<div class="table-wrap"><table><thead><tr>${th.map((x) => `<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows
      .map(([key, ...cells]) => `<tr><th scope="row">${rowHead(key)}</th>${cells.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`)
      .join('')}</tbody></table></div>`;
  }
  if (b.game) {
    const [name, desc] = s.games[b.game];
    const href = gameUrl(lang, b.game);
    return `<div class="guide-game" id="${b.game}">
            <h3><a class="link" href="${href}">${esc(name)}${CHEV}</a></h3>
            ${needTags(b.need)}
            ${b.p.map((x) => `<p>${inline(x, lang)}</p>`).join('')}
            ${steps(b, lang)}
            <p class="tip"><strong>${esc(ui.tip)}</strong>${inline(b.tip, lang)}</p>
            <a class="guide-link" href="${href}"><span class="art" data-art="${b.game}" aria-hidden="true"></span><span class="txt"><b>${esc(name)}${CHEV}</b><span>${esc(desc)}</span></span></a>
          </div>`;
  }
  if (b.method) {
    // 不是 Woohop 遊戲的玩法（例如交換禮物的抽籤、白大象）：跟遊戲區塊同樣排版，但標題不連結；badge 是標題旁的小標籤（例如「線上版製作中」）
    return `<div class="guide-game" id="m${i}">
            <h3>${esc(b.method)}${b.badge ? ` <span class="badge b-new badge-soon">${esc(b.badge)}</span>` : ''}</h3>
            ${needTags(b.need)}
            ${b.p.map((x) => `<p>${inline(x, lang)}</p>`).join('')}
            ${steps(b, lang)}
            ${b.tip ? `<p class="tip"><strong>${esc(ui.tip)}</strong>${inline(b.tip, lang)}</p>` : ''}
          </div>`;
  }
  if (b.cta) {
    // 遊戲卡（老闆 12/01：帶法文章要有遊戲的連結），放在開頭和結尾。
    // 12/08 老闆：跟文章互連卡一樣只留卡片，不要外框底色和按鈕（按鈕跟整張卡重複）；label 欄位留著不用
    const [name, desc] = s.games[b.cta];
    const href = gameUrl(lang, b.cta);
    return `<div class="guide-next"><a class="guide-link" href="${href}"><span class="art" data-art="${b.cta}" aria-hidden="true"></span><span class="txt"><b>${esc(name)}${CHEV}</b><span>${esc(desc)}</span></span></a></div>`;
  }
  if (b.figs) {
    // 截圖：檔名 p 開頭是手機畫面（窄、可以兩三張並排），其他是主畫面（滿版）
    const imgs = b.figs.map(([file, alt]) => {
      // 各語言自己的截圖：img/guides/{slug}/{lang}/{檔名}.webp（12/01 起；畫面文字要跟文章同語言）
      const src = `img/guides/${a.slug}/${lang}/${file}.webp`;
      const [w, h] = webpSize(src);
      return `<img class="${file.startsWith('p') ? 'is-phone' : 'is-screen'}" src="/${src}" alt="${esc(alt)}" width="${w}" height="${h}" loading="lazy" decoding="async">`;
    }).join('');
    return `<figure class="guide-fig"><div class="guide-fig-row">${imgs}</div>${b.caption ? `<figcaption>${inline(b.caption, lang)}</figcaption>` : ''}</figure>`;
  }
  if (b.faq) return `<div class="faq">${faqHtml(faqItems(b.faq), (p) => inline(p, lang))}</div>`;
  if (b.guide) {
    // 另一篇文章的連結卡（2026-12-02 老闆：拍賣會怎麼帶 ↔ 天使與惡魔互連），該語言沒有那篇就不出
    const g = articleBySlug(b.guide), gt = g && g.langs[lang];
    if (!g) throw new Error(`指南連結卡連到不存在的文章 ${b.guide}`);
    if (!gt) return '';
    // 只放卡片、不要外框底色和按鈕（老闆 12/02：按鈕跟整張卡重複）
    const href = articlePath(g, lang);
    return `<div class="guide-next"><a class="guide-link" href="${href}"><span class="art guide-hero" data-scene="${g.slug}" style="--game:${g.color};--hero:${g.color}" aria-hidden="true"></span><span class="txt"><b>${esc(gt.title)}${CHEV}</b><span>${esc(gt.desc)}</span></span></a></div>`;
  }
  throw new Error(`指南區塊看不懂：${JSON.stringify(b)}`);
}

function articlePage(a, lang) {
  const s = STRINGS[lang];
  const t = a.langs[lang];
  const ui = GUIDE_UI[lang];
  const path_ = articlePath(a, lang);
  const self = SITE + path_;
  const faq = t.blocks.filter((b) => b.faq).flatMap((b) => faqItems(b.faq));
  const games = t.blocks.filter((b) => b.game).map((b) => b.game);
  const toc = t.blocks.map((b, i) => [b, i]).filter(([b]) => b.h2);
  // 廣告只放一個：文章中間那個段落標題的前面（ads.mjs）
  const adAt = toc.length > 2 ? toc[Math.ceil(toc.length / 2)][1] : -1;
  // 文章自己的分享縮圖（scripts/og-image.mjs guide:{slug} 產生）；還沒產生就用全站的
  const ogFile = `og/guides/${a.slug}/${lang}.png`;
  const ogImage = existsSync(ogFile) ? `${SITE}/${ogFile}?v=${OG_VERSION}` : null;
  const date = new Intl.DateTimeFormat(lang, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(a.updated));
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'Woohop', alternateName: ['Web100', 'vibeweb100'] },
      {
        '@type': 'Article',
        '@id': `${self}#article`,
        headline: t.h1,
        description: t.seoDesc,
        inLanguage: lang,
        datePublished: a.published,
        dateModified: a.updated,
        mainEntityOfPage: self,
        image: ogImage || `${SITE}/og/${lang}.png?v=${OG_VERSION}`,
        author: { '@type': 'Organization', name: 'Woohop', url: `${SITE}/` },
        publisher: { '@type': 'Organization', name: 'Woohop', url: `${SITE}/` },
        isPartOf: { '@id': `${SITE}/#website` },
      },
      {
        '@type': 'ItemList',
        name: t.h1,
        itemListOrder: 'https://schema.org/ItemListOrderAscending',
        numberOfItems: games.length,
        itemListElement: games.map((k, i) => ({ '@type': 'ListItem', position: i + 1, name: s.games[k][0], url: SITE + gameUrl(lang, k) })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: s.home, item: url(lang, 'home') },
          { '@type': 'ListItem', position: 2, name: s.guidesH1, item: url(lang, 'guides') },
          { '@type': 'ListItem', position: 3, name: t.title, item: self },
        ],
      },
      ...(faq.length ? [{
        '@type': 'FAQPage',
        '@id': `${self}#faq`,
        mainEntity: faq.map((it) => ({ '@type': 'Question', name: it.q, acceptedAnswer: { '@type': 'Answer', text: it.a.map(plain).join('\n') } })),
      }] : []),
    ],
  };
  // 語言選單：有這個語言的版本就連到同一篇，沒有就連到那個語言的指南列表
  const langHref = (l) => (a.langs[l] ? articlePath(a, l) : local(l, 'guides'));
  const alt = (l) => (a.langs[l] ? SITE + articlePath(a, l) : null);
  return `${head(s, lang, 'guides', t.seoTitle, t.seoDesc, ld, ['game.css'], { path: path_, alt, ogImage })}
  <body class="article-page">${navbar(s, lang, 'guides', langHref)}
      <main id="main">
        <div class="page-head">
          <nav class="crumbs" aria-label="breadcrumb"><a href="${local(lang, 'home')}">${esc(s.home)}</a><span>›</span><a href="${local(lang, 'guides')}">${esc(s.guidesH1)}</a><span>›</span><span>${esc(t.title)}</span></nav>
          <h1>${h1Lines(t.h1)}</h1>
          <p class="t-small">${esc(fmt(s.readMin, { n: t.min }))} · ${esc(ui.updated)} <time datetime="${a.updated}">${esc(date)}</time></p>
        </div>
        <article class="guide-article">
          <nav class="article-toc" aria-label="${esc(ui.tocLabel)}"><details><summary>${esc(ui.toc)}<span class="toc-count">${esc(fmt(ui.count, { n: toc.length }))}</span></summary><ol>${toc.map(([b, i]) => `<li><a href="#${anchor(i)}">${esc(b.h2)}</a></li>`).join('')}</ol></details></nav>
          <div class="panel prose">
            ${heroBox(a, ' article-hero')}
            ${t.lead.map((p) => `<p class="lead">${inline(p, lang)}</p>`).join('')}
            ${t.blocks.map((b, i) => (i === adAt ? adSlot(lang, 'guide') : '') + articleBlock(s, lang, ui, b, i, a)).join('\n            ')}
          </div>
        </article>
      </main>
${footer(s, lang, 'guides', langHref)}
${scripts(s, lang, 'guides', ['guides.js'], { navPage: 'guides' })}
  </body>
</html>
`;
}

/* ---------- 桌遊助手總覽與小工具 ----------
 * 總覽：上面是桌遊（阿瓦隆），下面是小工具。靜態 HTML 先放純文字連結給爬蟲，tools.js 再換成有插圖的卡片。
 * 小工具頁：工具本體（tools.js 用 window.Leader 建）＋怎麼用＋也用在哪些遊戲。
 */
const toolCrumbs = (s, lang, page) => `<nav class="crumbs" aria-label="breadcrumb"><a href="${local(lang, 'home')}">${esc(s.home)}</a><span>›</span>${
  isTool(page) ? `<a href="${local(lang, 'tools')}">${esc(s.tools.h1)}</a><span>›</span><span>${esc(s.tools.items[page].name)}</span>` : `<span>${esc(s.tools.h1)}</span>`
}</nav>`;
// 阿瓦隆以外的桌遊助手（狼人殺主持人助手 2026-12-15）：跟阿瓦隆一樣是遊戲頁、排在小工具前面；還沒做的語言不列
const boardLinks = (s, lang) => ['werewolf'].filter((k) => gameInLang(k, lang))
  .map((k) => `<a class="game tool-card" href="${gameUrl(lang, k)}" data-board="${k}"><h3>${esc(s.games[k][0])}</h3><p>${esc(s.games[k][1])}</p></a>`).join('');
const toolLinks = (s, lang) => TOOL_KEYS.filter((k) => toolInLang(k, lang))
  .map((k) => `<a class="game tool-card" href="${local(lang, k)}" data-tool="${k}"><h3>${esc(s.tools.items[k].name)}</h3><p>${esc(s.tools.items[k].short)}</p></a>`)
  .join('');

function toolsPage(lang) {
  const s = STRINGS[lang];
  const T = s.tools;
  return `${head(s, lang, 'tools', T.seoTitle, T.seoDesc, jsonLd(s, lang, 'tools', T.seoTitle, T.seoDesc))}
  <body class="tools-page">${navbar(s, lang, 'tools')}
      <main id="main">
        <div class="page-head">
          <h1>${esc(T.h1)}</h1>
          <p>${esc(T.lead)}</p>
        </div>
        <!-- 桌遊和小工具放同一個格子（一進來全部看得到）；數量多了再考慮分類或篩選 -->
        <section>
          <div class="game-grid tool-grid" id="tool-grid"><a class="game tool-card" href="/avalon/${lang}" data-board="avalon"><h3>${esc(s.games.avalon[0])}</h3><p>${esc(s.games.avalon[1])}</p></a>${boardLinks(s, lang)}${toolLinks(s, lang)}</div>
        </section>
      </main>
${footer(s, lang, 'tools')}
${scripts(s, lang, 'tools', ['tools.js'], { navPage: 'tools' })}
  </body>
</html>
`;
}

const toolPage = (key) => (lang) => {
  const s = STRINGS[lang];
  const T = s.tools, it = T.items[key];
  // 工具要用的資料，只嵌這個語言的
  const tool = { key };
  if (key === 'truthOrDare') tool.slot = SLOT[lang];
  if (key === 'actions') tool.actions = actionsFor(lang);
  // 抽題目：跟比手畫腳同一份題庫，只拿比得出來的
  if (key === 'words') tool.words = wordsFor(lang, 'act');
  // 二選一題目：選擇題題庫（src/choice-bank.mjs），整份嵌進去，選項數在頁面上算
  if (key === 'choices') tool.choices = choicesFor(lang);
  if (key === 'names') tool.names = { themes: THEMES, groups: Object.fromEntries(THEMES.map((th) => [th, groupsFor(th, lang)])) };
  if (key === 'forfeits') tool.forfeits = FORFEITS[lang];
  // 題目範例（文案有 examplesHeading 的語言才有）：[標籤, 題目] 一組一個小標＋條列
  const groups = !it.examplesHeading ? null
    : tool.forfeits ? [...Object.entries(tool.forfeits.acts).map(([l, list]) => [tool.forfeits.ui.levels[l], list.slice(0, 6)]), [it.howsLabel, tool.forfeits.hows.slice(0, 10)]]
    : tool.slot ? [[s.slotAsk, tool.slot.prompts.slice(0, 20)], [s.slotDo, tool.slot.actions.slice(0, 12)]]
    : null;
  const games = TOOL_GAMES[key].filter((k) => gameInLang(k, lang));
  const own = key === 'forfeits' ? key : null; // 自己一份元件檔的工具：assets/{key}.js、.css
  const langHref = (l) => local(l, toolInLang(key, l) ? key : 'tools'); // 沒有這個語言就帶去桌遊助手總覽
  return `${head(s, lang, key, it.seoTitle, it.seoDesc, jsonLd(s, lang, key, it.seoTitle, it.seoDesc), ['game.css', ...(own ? [`${own}.css`] : [])])}
  <body class="tool-page" data-tool="${key}">${navbar(s, lang, 'tools', langHref)}
      <main id="main">
        <div class="page-head">
          ${toolCrumbs(s, lang, key)}
          <h1>${esc(it.h1 || it.name)}</h1>
          <p>${esc(it.lead)}</p>
        </div>
        <section class="tool-section">
          <div class="panel tool-panel" id="tool-root"></div>
        </section>
        <section class="tool-how">
          <div class="panel prose">
            <h2>${esc(T.howHeading)}</h2>
            <ol>${it.how.map((step) => `<li>${esc(step)}</li>`).join('')}</ol>
          </div>
        </section>
${it.examplesHeading && tool.choices ? `        <section class="tool-how tool-examples">
          <div class="panel prose">
            <h2>${esc(it.examplesHeading)}</h2>
            <p>${esc(it.examplesNote)}</p>
            ${(() => { const cjk = lang.startsWith('zh') || lang === 'ja'; const [colon, open, slash, close, sep] = cjk ? ['：', '（', '／', '）', '、'] : [': ', ' (', ' / ', ')', ' · ']; return tool.choices.map(([, cat, qs]) => `<p><strong>${esc(cat)}</strong>${colon}${qs.slice(0, 4).map((q) => esc(`${q[0]}${open}${optionsOf(q, 2).join(slash)}${close}`)).join(sep)}</p>`).join(''); })()}
          </div>
        </section>
` : ''}${it.examplesHeading && tool.words ? `        <section class="tool-how tool-examples">
          <div class="panel prose">
            <h2>${esc(it.examplesHeading)}</h2>
            <p>${esc(it.examplesNote)}</p>
            ${(() => { const cjk = lang.startsWith('zh') || lang === 'ja'; return tool.words.map(([, cat, list]) => `<p><strong>${esc(cat)}</strong>${cjk ? '：' : ': '}${list.slice(0, 8).map(esc).join(cjk ? '、' : ', ')}</p>`).join(''); })()}
          </div>
        </section>
` : ''}${groups ? `        <section class="tool-how tool-examples">
          <div class="panel prose">
            <h2>${esc(it.examplesHeading)}</h2>
            <p>${esc(it.examplesNote)}</p>
            ${groups.map(([h, list]) => `<h3>${esc(h)}</h3><ul class="tool-list">${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')}
${it.more && toolInLang(it.more[1], lang) ? `            <p><a class="link" href="${local(lang, it.more[1])}">${esc(it.more[0])}</a></p>\n` : ''}          </div>
        </section>
` : ''}${games.length ? `        <section class="tool-used">
          <div class="section-head"><div><h2>${esc(T.usedIn)}</h2></div></div>
          <div class="game-grid" data-games="${games.join(',')}">${staticGames(s, lang, games)}</div>
        </section>
` : ''}${it.faq ? `        <section class="tool-how" id="faq">
          <div class="section-head"><div><h2>${esc(it.faqHeading)}</h2></div></div>
          <div class="faq">${faqHtml(faqItems(it.faq))}</div>
        </section>
` : ''}      </main>
${footer(s, lang, key, langHref)}
${scripts(s, lang, key, ['game.js', ...(own ? [`${own}.js`] : []), 'tools.js'], { navPage: 'tools', tool })}
  </body>
</html>
`;
};

/* ---------- 關於我們（含聯絡表單）、隱私權政策、服務條款 ----------
 * 表單送到 /api/feedback（vercel.json 代理到 apps/feedback 的 Worker，寄到 woohop.app@gmail.com），行為在 assets/about.js。
 * 之後要加「小額贊助（買杯咖啡）」：在關於頁加一個 id="support" 的區塊（外部贊助連結就好，不用後端），
 * 頁尾「關於」欄加一條連到 about/#support，隱私權政策補一段金流服務的說明。
 */

// 信箱：跟頁尾一樣拆成兩半放在 data 屬性，site.js 組回來（HTML 裡不出現完整地址）
const mailLink = '<a class="link footer-mail" data-u="woohop" data-d="vibeweb100.com" hidden><span></span></a>';
// 隱私權政策、服務條款的段落：**粗體**、[文字](網址)；{mail}、{contact}、{privacy}、{rooms} 換成實際內容
const legal = (s, lang, p) => {
  const rooms = new Intl.ListFormat(lang, { type: 'conjunction' }).format(['buzzer', 'match', 'bingo', 'sneaky-artist', 'truths', 'lineup', 'gift-auction', 'gift-zhuyin', 'gift-steal', 'yearend-bingo', 'yearend-raffle'].map((k) => s.games[k][0]));
  return rich(p.replace('{rooms}', rooms))
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, href) => {
      const h = { '{contact}': `${local(lang, 'about')}#contact`, '{privacy}': local(lang, 'privacy') }[href] || href;
      const ext = /^https?:/.test(h) ? ' target="_blank" rel="noopener"' : '';
      return `<a class="link" href="${h}"${ext}>${t}</a>`;
    })
    .replace('{mail}', mailLink);
};

function aboutPage(lang) {
  const s = STRINGS[lang];
  const A = s.about, F = A.form;
  // 「跟哪個遊戲有關」：這個語言玩得到的遊戲＋小工具（幸福模擬器不是遊戲，2026-10-23 使用者要求拿掉）
  const games = [...gameKeysFor(lang).map((k) => [k, s.games[k][0]]), ...TOOL_KEYS.filter((k) => toolInLang(k, lang)).map((k) => [k, s.tools.items[k].name])];
  const privacyLink = `<a class="link" href="${local(lang, 'privacy')}">${esc(A.privacy.h1)}</a>`;
  return `${head(s, lang, 'about', A.seoTitle, A.seoDesc, jsonLd(s, lang, 'about', A.seoTitle, A.seoDesc), ['game.css'])}
  <body class="about-page">${navbar(s, lang, 'about')}
      <main id="main">
        <div class="page-head">
          <h1>${esc(A.h1)}</h1>
          <p>${esc(A.lead)}</p>
        </div>
        <section class="about-story"><div class="panel prose"><h2>${esc(A.storyTitle)}</h2>${A.story.map((p) => `<p>${esc(p)}</p>`).join('')}</div></section>
        <section class="about-contact" id="contact">
          <div class="section-head"><div><h2>${esc(A.contactHeading)}</h2><p>${esc(A.contactLead)}</p></div></div>
          <div class="panel">
            <form class="feedback" id="feedback" novalidate>
              <div class="field field-wide">
                <span class="label" id="fb-type-label">${esc(F.type)}</span>
                <div class="row fb-types" role="radiogroup" aria-labelledby="fb-type-label">${FEEDBACK_TYPES.map((k, i) => `<label class="chip"><input type="radio" name="type" value="${k}"${i === 0 ? ' checked' : ''}>${esc(F.types[k])}</label>`).join('')}</div>
              </div>
              <!-- 只有回報問題、修改建議才問是哪個遊戲（about.js 切換；預設類型是推薦遊戲，先藏起來） -->
              <div class="field field-wide" id="fb-game-field" hidden>
                <label for="fb-game">${esc(F.game)}</label>
                <select class="select" id="fb-game" name="game">
                  <option value="">${esc(F.gameNone)}</option>
                  <option value="site">${esc(F.gameSite)}</option>
                  ${games.map(([k, name]) => `<option value="${k}">${esc(name)}</option>`).join('')}
                </select>
              </div>
              <div class="field field-wide">
                <label for="fb-message">${esc(F.message)}</label>
                <textarea class="textarea" id="fb-message" name="message" rows="6" maxlength="3000" required placeholder="${esc(F.placeholders[FEEDBACK_TYPES[0]])}" aria-describedby="fb-message-err"></textarea>
                <span class="error-msg" id="fb-message-err" hidden><svg width="16" height="16" aria-hidden="true"><use href="#i-error"/></svg>${esc(F.errMessage)}</span>
              </div>
              <div class="field field-wide">
                <label for="fb-email">${esc(F.email)}</label>
                <input class="input" id="fb-email" name="email" type="email" autocomplete="email" maxlength="200" aria-describedby="fb-email-help fb-email-err">
                <span class="help" id="fb-email-help">${esc(F.emailHelp)}</span>
                <span class="error-msg" id="fb-email-err" hidden><svg width="16" height="16" aria-hidden="true"><use href="#i-error"/></svg>${esc(F.errEmail)}</span>
              </div>
              <!-- 蜜罐：畫面外的欄位，人看不到也不會填，機器人會 -->
              <div class="fb-hp" aria-hidden="true"><label>Website <input name="website" tabindex="-1" autocomplete="off"></label></div>
              <div class="alert error" id="fb-error" role="alert" hidden><svg aria-hidden="true"><use href="#i-error"/></svg><span></span></div>
              <div class="fb-submit">
                <button class="btn btn-lg btn-solid" type="submit" id="fb-send">${esc(F.send)}</button>
                <p class="t-small">${esc(F.privacyNote).replace('{link}', privacyLink)}</p>
              </div>
            </form>
            <div class="fb-done" id="fb-done" hidden>
              <div class="alert success" role="status"><svg aria-hidden="true"><use href="#i-ok"/></svg><div><b>${esc(F.sentTitle)}</b>${esc(F.sentDesc)}</div></div>
              <button class="btn btn-secondary" type="button" id="fb-again">${esc(F.again)}</button>
            </div>
          </div>
          <p class="about-mail">${esc(A.mailLead)} ${mailLink}</p>
          <p class="about-mail">${esc(A.threadsLead)} <a class="link footer-social" href="https://www.threads.com/@woohop.app" target="_blank" rel="noopener"><svg aria-hidden="true"><use href="#i-threads"/></svg><span>@woohop.app</span></a></p>
        </section>
      </main>
${footer(s, lang, 'about')}
${scripts(s, lang, 'about', ['about.js'])}
  </body>
</html>
`;
}

// 隱私權政策、服務條款：同一個版型（日期＋前言＋一節一節的段落）
const legalPage = (page) => (lang) => {
  const s = STRINGS[lang];
  const P = s.about[page];
  return `${head(s, lang, page, P.seoTitle, P.seoDesc, jsonLd(s, lang, page, P.seoTitle, P.seoDesc), ['game.css'])}
  <body class="legal-page">${navbar(s, lang, page)}
      <main id="main">
        <div class="page-head">
          <h1>${esc(P.h1)}</h1>
          <p class="t-small">${esc(P.updated)}</p>
        </div>
        <section class="legal">
          <div class="panel prose">
            <p>${legal(s, lang, P.lead)}</p>
            ${P.sections.map(([h, ps]) => `<h2>${esc(h)}</h2>${ps.map((p) => `<p>${legal(s, lang, p)}</p>`).join('')}`).join('\n            ')}
          </div>
        </section>
      </main>
${footer(s, lang, page)}
${scripts(s, lang, page, ['about.js'])}
  </body>
</html>
`;
};

/* ---------- sitemap：每一頁都帶 hreflang（noindex 的頁面不放） ---------- */

function buildSitemap() {
  const entries = [];
  for (const page of Object.keys(PAGES).filter((p) => !NOINDEX.has(p))) {
    const langs = pageLangs(page);
    const alternates = langs.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${url(l, page)}"/>`).join('\n');
    const xDefault = `    <xhtml:link rel="alternate" hreflang="x-default" href="${url(DEFAULT_LANG, page)}"/>`;
    for (const l of langs) entries.push(`  <url>\n    <loc>${url(l, page)}</loc>\n${alternates}\n${xDefault}\n  </url>`);
  }
  // 抽獎遊戲專頁
  for (const [data, to] of [[LUCKY, luckyPath], [GIFT, giftPath]]) {
    const langs = LANGS.filter((l) => data[l]);
    const alt = [...langs.map((l) => [l, l]), ['x-default', DEFAULT_LANG]].map(([h, l]) => `    <xhtml:link rel="alternate" hreflang="${h}" href="${SITE}${to(l)}"/>`).join('\n');
    for (const l of langs) entries.push(`  <url>\n    <loc>${SITE}${to(l)}</loc>\n${alt}\n  </url>`);
  }
  // 帶領指南文章：每個語言版本一筆，互相帶 hreflang
  for (const a of ARTICLES) {
    const ls = LANGS.filter((l) => a.langs[l]);
    const alternates = ls.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${articlePath(a, l)}"/>`).join('\n')
      + (a.langs[DEFAULT_LANG] ? `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${articlePath(a, DEFAULT_LANG)}"/>` : '');
    for (const l of ls) entries.push(`  <url>\n    <loc>${SITE}${articlePath(a, l)}</loc>\n    <lastmod>${a.updated}</lastmod>\n${alternates}\n  </url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`;
}

/* ---------- 抽獎遊戲專頁（src/lucky-draw.mjs 有寫的語言才產生） ---------- */

// 標題照標點斷行，手機上不會把詞拆成兩半
const phrases = (x) => !/[\u4e00-\u9fff]/.test(x) ? esc(x) : esc(x).replace(/[^，？！：]+[，？！：]?/g, '<span class="ld-ph">$&</span>');
// 各語言的欄位、陣列長度要跟繁中一樣，漏翻就停下來
function sameShape(a, b, at) {
  if (typeof a !== typeof b) throw new Error(`[專頁文案] ${at} 型別跟繁中不同`);
  if (a && typeof a === 'object') for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { if (!(k in a) || !(k in b)) throw new Error(`[專頁文案] ${at}.${k} 跟繁中對不上`); if (!/^word\d$/.test(k)) sameShape(a[k], b[k], `${at}.${k}`); }
}
// 滾動試玩：說明文字寫在 HTML 裡（爬蟲、沒開 JS 都看得到），畫面由 lucky-draw.js 畫
function playSection(t, lang, id, key, color) {
    const g = t[id];
    return `
        <section class="ld-play is-${id}" id="${id}" data-play="${id}" style="--n:${g.steps.length}">
          <div class="ld-stick">
            <div class="ld-cap">
              <h2><span class="ld-chip">${esc(g.name)}</span></h2>
              <ol class="ld-steps">${g.steps.map(([h, p]) => `<li><h3>${esc(h)}</h3><p>${esc(p)}</p></li>`).join('')}</ol>
            </div>
            <div class="ld-stage"></div>
            <div class="ld-foot"><div class="ld-dots" aria-hidden="true">${g.steps.map(() => '<i></i>').join('')}</div><button class="ld-next" type="button">${esc(t.next)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v13M6 12l6 6 6-6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button><a class="ld-skip" href="#${id}-end">${esc(t.skip)}</a></div>
          </div>
        </section>
        <section class="ld-end is-${id}" id="${id}-end">
          <h2>${phrases(g.end)}</h2>
          <a class="btn btn-lg ${color}" href="${gameUrl(lang, key)}" data-lucky="${key}" data-from="end">${esc(g.cta)}</a>
        </section>`;
  }
const scenesSection = (t) => `        <section class="ld-play is-scenes" id="scenes" data-play="scenes" style="--n:${t.scenes.length}">
          <div class="ld-stick">
            <div class="ld-cap">
              <h2>${phrases(t.scenesTitle)}</h2>
              <ol class="ld-steps">${t.scenes.map(([, h, where, who, how]) => `<li><h3>${esc(h)}</h3><dl><dt>${esc(t.sceneLabels[0])}</dt><dd>${esc(where)}</dd><dt>${esc(t.sceneLabels[1])}</dt><dd>${esc(who)}</dd></dl><p>${esc(how)}</p></li>`).join('')}</ol>
            </div>
            <div class="ld-stage" aria-hidden="true"></div>
            <div class="ld-foot"><div class="ld-dots" aria-hidden="true">${t.scenes.map(() => '<i></i>').join('')}</div><button class="ld-next" type="button">${esc(t.next)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v13M6 12l6 6 6-6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button><a class="ld-skip" href="#start">${esc(t.scenesSkip)}</a></div>
          </div>
        </section>`;
const bigSection = (s, t, lang) => `        <section class="ld-big" id="big">
          <div class="ld-big-text">
            <span class="kicker">${esc(t.big.kicker)}</span>
            <h2>${phrases(t.big.title)}</h2>
            <p>${esc(t.big.lead)}</p>
            <ul>${t.big.points.map((x) => `<li><svg aria-hidden="true"><use href="#i-check"/></svg>${esc(x)}</li>`).join('')}</ul>
            <div class="ld-pic" data-lart="big"></div>
          </div>
          <form class="ld-form" id="big-form" novalidate>
            ${[['people', t.big.people, t.big.peopleOpts], ['kind', t.big.kind, t.big.kindOpts]].map(([n, label, opts]) => `<fieldset><legend>${esc(label)}</legend><div class="ld-opts">${opts.map((o, i) => `<label><input type="radio" name="${n}" value="${esc(o)}"${i ? '' : ' checked'} /><span>${esc(o)}</span></label>`).join('')}</div></fieldset>`).join('')}
            <div class="ld-two"><label class="ld-field">${esc(t.big.date)}<input class="input" type="date" name="date" /></label>
            <label class="ld-field">${esc(t.big.email)}<input class="input" type="email" name="email" autocomplete="email" required aria-describedby="big-email-err" /></label>
            </div>
            <p class="ld-err" id="big-email-err" role="alert" hidden>${esc(t.big.emailErr)}</p>
            <label class="ld-field">${esc(t.big.note)}<textarea class="input" name="note" rows="2" maxlength="1000" placeholder="${esc(t.big.notePh)}"></textarea></label>
            <input class="ld-hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
            <p class="ld-err" id="big-err" role="alert" hidden>${esc(t.big.err)}</p>
            <button class="btn btn-lg btn-solid" type="submit">${esc(t.big.send)}</button>
            <p class="ld-privacy">${esc(s.about.form.privacyNote).replace('{link}', `<a class="link" href="${local(lang, 'privacy')}">${esc(s.about.privacy.h1)}</a>`)}</p>
          </form>
          <p class="ld-done" id="big-done" role="status" tabindex="-1" hidden>${esc(t.big.done)}</p>
        </section>`;

function luckyPage(lang) {
  sameShape(LUCKY[DEFAULT_LANG], LUCKY[lang], lang);
  const s = STRINGS[lang], t = LUCKY[lang], self = SITE + luckyPath(lang);
  const faq = faqItems(t.faq);
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'Woohop', alternateName: ['Web100', 'vibeweb100'] },
      { '@type': 'WebPage', '@id': `${self}#webpage`, url: self, name: t.seoTitle, description: t.seoDesc, inLanguage: lang, isPartOf: { '@id': `${SITE}/#website` } },
      { '@type': 'ItemList', name: t.crumb, numberOfItems: 2, itemListElement: ['yearend-bingo', 'yearend-raffle'].map((k, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'WebApplication', name: s.games[k][0], description: s.games[k][1], url: SITE + gameUrl(lang, k), applicationCategory: 'GameApplication', operatingSystem: 'Any', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'TWD' } } })) },
      ...(t.video.id ? [{ '@type': 'VideoObject', name: t.video.title, description: t.video.desc, uploadDate: t.video.uploaded, thumbnailUrl: `https://i.ytimg.com/vi/${t.video.id}/hqdefault.jpg`, embedUrl: `https://www.youtube-nocookie.com/embed/${t.video.id}` }] : []),
      { '@type': 'FAQPage', '@id': `${self}#faq`, mainEntity: faq.map((it) => ({ '@type': 'Question', name: it.q, acceptedAnswer: { '@type': 'Answer', text: it.a.map(plain).join('\n') } })) },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: s.home, item: url(lang, 'home') }, { '@type': 'ListItem', position: 2, name: t.crumb, item: self }] },
    ],
  };
  const langHref = (l) => (LUCKY[l] ? luckyPath(l) : local(l, 'specials'));
  const play = (id, key) => playSection(t, lang, id, key, id === 'bingo' ? 'g-coral' : 'g-blue');
  return `${head(s, lang, 'lucky-draw', t.seoTitle, t.seoDesc, ld, ['lucky-draw.css'], { path: luckyPath(lang), alt: (l) => (LUCKY[l] ? SITE + luckyPath(l) : null), ogImage: existsSync(`og/lucky-draw/${lang}.png`) ? `${SITE}/og/lucky-draw/${lang}.png?v=${OG_VERSION}` : null }).replace('content="article"', 'content="website"')}
  <body class="lucky-page">${navbar(s, lang, 'lucky-draw', langHref)}
      <main id="main">
        <section class="ld-hero">
          <div class="ld-bg" aria-hidden="true"></div>
          <div>
            <h1>${t.h1.map((x) => `<span>${esc(x)}</span>`).join(' ')}</h1>
            <p class="lead">${esc(t.lead)}</p>
            <div class="ld-cta"><a class="btn btn-lg ld-go" href="#start">${esc(t.jump.start)}</a><a class="btn btn-lg btn-secondary" href="#bingo">${esc(t.jump.play)}</a></div>
            <div class="trust">${t.trust.map((x) => `<span><svg><use href="#i-check"/></svg>${esc(x)}</span>`).join('')}</div>
          </div>
          <div class="ld-art">${t.video.id ? `<button class="ld-video" type="button" data-video="${esc(t.video.id)}" data-title="${esc(t.video.title)}"><span class="ld-pic" data-lart="hero"></span><span class="btn btn-lg g-coral"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" fill="currentColor"/></svg>${esc(t.videoPlay)}</span></button>` : '<div class="ld-pic" data-lart="hero"></div>'}</div>
        </section>
        <section class="ld-sec">
          <div class="ld-head"><h2>${phrases(t.painTitle)}</h2><p>${esc(t.painSub)}</p></div>
          <ul class="ld-fears">${t.pains.map(([art, h, fix, p]) => `<li class="ld-fear"><div class="ld-pic" data-lart="${art}"></div><h3><s>${esc(h)}</s></h3><svg class="ld-to" viewBox="0 0 64 40" aria-hidden="true"><path d="M4 24q22-18 50-6M42 6l13 12-15 10"/></svg><div class="ld-fix"><b class="ld-sr">${esc(t.painNow)}${/^(zh|ja)/.test(lang) ? '：' : ': '}</b><strong>${esc(fix)}</strong><p>${esc(p)}</p></div></li>`).join('')}</ul>
        </section>
        <section class="ld-sec">
          <div class="ld-head"><h2>${phrases(t.useTitle)}</h2></div>
          <ol class="ld-how">${t.use.map(([art, h, p]) => `<li><div class="ld-pic" data-lart="${art}"></div><h3>${esc(h)}</h3><p>${esc(p)}</p></li>`).join('')}</ol>
        </section>
${play('bingo', 'yearend-bingo')}
${play('raffle', 'yearend-raffle')}
        <section class="ld-sec" id="minis">
          <div class="ld-head"><h2>${phrases(t.minisTitle)}</h2><p>${esc(t.minisSub)}</p></div>
          <ul class="ld-minis">${t.minis.map(([k, h, p]) => `<li><div class="mi"><h3>${esc(h)}</h3>${MINI_ART[k]}<p>${esc(p)}</p></div></li>`).join('')}</ul>
        </section>
${scenesSection(t)}
        <section class="ld-sec">
          <p class="ld-teaser">${esc(t.big.teaser)} <a class="link" href="#big" data-big="scenes">${esc(t.big.teaserLink)}</a></p>
        </section>
        <section class="ld-sec" id="start">
          <div class="ld-head"><h2>${phrases(t.duoTitle)}</h2><p>${esc(t.duoSub)}</p></div>
          <div class="ld-duo">${t.duo.map(([key, kicker, name, hook, facts, cta], i) => `<div class="ld-half ${i ? 'is-raffle' : 'is-bingo'}"><div class="ld-half-in"><div class="ld-half-art" data-art="${key}"></div><span class="ld-half-k">${esc(kicker)}</span><h3>${esc(name)}</h3><p class="ld-hook">${esc(hook)}</p><dl>${facts.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl><a class="btn btn-lg" href="${gameUrl(lang, key)}" data-lucky="${key}" data-from="duo">${esc(cta)}</a><a class="ld-rules" href="${gameUrl(lang, key)}rules/">${esc(t.duoHow)}</a></div></div>`).join('')}</div>
        </section>
${bigSection(s, t, lang)}
        <section class="ld-sec" id="faq">
          <div class="section-head"><h2>${esc(t.faqTitle)}</h2></div>
          <div class="faq-wrap">
            <div class="faq">${faqHtml(faq)}</div>
            <div class="faq-art"><svg id="faq-illo" viewBox="0 0 320 300" role="img" aria-label="${esc(t.faqTitle)}"></svg></div>
          </div>
        </section>
        <section class="ld-sec">
          <div class="section-head"><h2>${esc(t.guidesTitle)}</h2></div>
          <div class="guides">${t.guides.map((g) => guideCard(s, lang, g)).join('')}</div>
        </section>
      </main>
${footer(s, lang, 'lucky-draw', langHref)}
${scripts(s, lang, 'lucky-draw', ['hero-art.js', 'lucky-art.js', 'lucky-draw.js'], { demo: t.demo, sceneLabels: t.sceneLabels, scenes: t.scenes, big: { sending: t.big.sending, send: t.big.send } })}
  </body>
</html>
`;
}

/* ---------- 交換禮物遊戲專頁（src/gift-exchange.mjs 有寫的語言才產生；版面、試玩引擎跟抽獎頁共用） ---------- */
// 分岔圖上的設備小圖示
const GX_DEV = {
  tv: '<svg viewBox="0 0 26 22" aria-hidden="true"><path d="M2 2h22v14H2zM8 20h10"/></svg>',
  phone: '<svg viewBox="0 0 16 22" aria-hidden="true"><rect x="2" y="2" width="12" height="18" rx="3"/><path d="M7 16.5h2"/></svg>',
};
function giftPage(lang) {
  sameShape(GIFT[DEFAULT_LANG], GIFT[lang], lang);
  const s = STRINGS[lang], t = GIFT[lang], self = SITE + giftPath(lang);
  const faq = faqItems(t.faq);
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'Woohop', alternateName: ['Web100', 'vibeweb100'] },
      { '@type': 'WebPage', '@id': `${self}#webpage`, url: self, name: t.seoTitle, description: t.seoDesc, inLanguage: lang, isPartOf: { '@id': `${SITE}/#website` } },
      { '@type': 'ItemList', name: t.crumb, numberOfItems: 3, itemListElement: ['gift-zhuyin', 'gift-auction', 'gift-steal'].map((k, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'WebApplication', name: s.games[k][0], description: s.games[k][1], url: SITE + gameUrl(lang, k), applicationCategory: 'GameApplication', operatingSystem: 'Any', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'TWD' } } })) },
      ...(t.video.id ? [{ '@type': 'VideoObject', name: t.video.title, description: t.video.desc, uploadDate: t.video.uploaded, thumbnailUrl: `https://i.ytimg.com/vi/${t.video.id}/hqdefault.jpg`, embedUrl: `https://www.youtube-nocookie.com/embed/${t.video.id}` }] : []),
      { '@type': 'FAQPage', '@id': `${self}#faq`, mainEntity: faq.map((it) => ({ '@type': 'Question', name: it.q, acceptedAnswer: { '@type': 'Answer', text: it.a.map(plain).join('\n') } })) },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: s.home, item: url(lang, 'home') }, { '@type': 'ListItem', position: 2, name: t.crumb, item: self }] },
    ],
  };
  const langHref = (l) => (GIFT[l] ? giftPath(l) : local(l, 'specials'));
  return `${head(s, lang, 'gift-exchange', t.seoTitle, t.seoDesc, ld, ['lucky-draw.css', 'gift-exchange.css'], { path: giftPath(lang), alt: (l) => (GIFT[l] ? SITE + giftPath(l) : null), ogImage: existsSync(`og/gift-exchange/${lang}.png`) ? `${SITE}/og/gift-exchange/${lang}.png?v=${OG_VERSION}` : null }).replace('content="article"', 'content="website"')}
  <body class="lucky-page gift-page">${navbar(s, lang, 'gift-exchange', langHref)}
      <main id="main">
        <section class="ld-hero">
          <div class="ld-bg" aria-hidden="true"></div>
          <div>
            <h1>${t.h1.map((x) => `<span>${esc(x)}</span>`).join(' ')}</h1>
            <p class="lead">${esc(t.lead)}</p>
            <div class="ld-cta"><a class="btn btn-lg ld-go" href="#start">${esc(t.jump.start)}</a><a class="btn btn-lg btn-secondary" href="#zhuyin">${esc(t.jump.play)}</a></div>
            <div class="trust">${t.trust.map((x) => `<span><svg><use href="#i-check"/></svg>${esc(x)}</span>`).join('')}</div>
          </div>
          <div class="ld-art">${t.video.id ? `<button class="ld-video" type="button" data-video="${esc(t.video.id)}" data-title="${esc(t.video.title)}"><span class="ld-pic" data-lart="ghero"></span><span class="btn btn-lg g-coral"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" fill="currentColor"/></svg>${esc(t.videoPlay)}</span></button>` : '<div class="ld-pic" data-lart="ghero"></div>'}</div>
        </section>
        <section class="ld-sec">
          <div class="ld-head"><h2>${phrases(t.painTitle)}</h2></div>
          <div class="gx-tree">${t.groups.map(([gid, h, p, rows]) => `<section class="gx-group is-${gid}" id="${gid}"><h3 class="gx-h"><b>${esc(h)}</b></h3><p class="gx-when">${esc(p)}</p>
          <ul class="gx-ways">${rows.map(([fix, how, id, dev, devName]) => `<li class="gx-way is-${id}">${dev ? `<b class="gx-dev">${GX_DEV[dev]}${esc(devName)}</b>` : ''}<div class="ld-pic" data-art="gift-${id}"></div><div class="ld-fix"><strong><a href="#${id}">${esc(fix)}</a></strong><p>${phrases(how)}</p></div></li>`).join('')}</ul></section>`).join('')}</div>
          <div class="gx-more">${[['phoneplay', t.also], ['online', t.online]].map(([art, [h, p]]) => `<div class="gx-one"><div class="ld-pic" data-lart="${art}"></div><div><h3>${phrases(h)}</h3><p>${esc(p)}</p></div></div>`).join('')}</div>
        </section>
${playSection(t, lang, 'zhuyin', 'gift-zhuyin', 'g-yellow')}
${playSection(t, lang, 'auction', 'gift-auction', 'g-coral')}
${playSection(t, lang, 'steal', 'gift-steal', 'g-pink')}
        <section class="ld-sec" id="start">
          <div class="ld-head"><h2>${phrases(t.duoTitle)}</h2><p>${esc(t.duoSub)}</p></div>
          <div class="ld-duo is-trio">${t.duo.map(([key, kicker, name, hook, facts, cta]) => `<div class="ld-half is-${key.slice(5)}"><div class="ld-half-in"><div class="ld-half-art" data-art="${key}"></div><span class="ld-half-k">${esc(kicker)}</span><h3>${esc(name)}</h3><p class="ld-hook">${esc(hook)}</p><dl>${facts.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl><a class="btn btn-lg" href="${gameUrl(lang, key)}" data-lucky="${key}" data-from="duo">${esc(cta)}</a><a class="ld-rules" href="${gameUrl(lang, key)}rules/">${esc(t.duoHow)}</a></div></div>`).join('')}</div>
        </section>
${bigSection(s, t, lang)}
        <section class="ld-sec" id="faq">
          <div class="section-head"><h2>${esc(t.faqTitle)}</h2></div>
          <div class="faq-wrap">
            <div class="faq">${faqHtml(faq)}</div>
            <div class="faq-art"><svg id="faq-illo" viewBox="0 0 320 300" role="img" aria-label="${esc(t.faqTitle)}"></svg></div>
          </div>
        </section>
        <section class="ld-sec">
          <div class="section-head"><h2>${esc(t.guidesTitle)}</h2></div>
          <div class="guides">${t.guides.map((g) => guideCard(s, lang, g)).join('')}</div>
        </section>
      </main>
${footer(s, lang, 'gift-exchange', langHref)}
${scripts(s, lang, 'gift-exchange', ['hero-art.js', 'lucky-art.js', 'gift-art.js', 'gift-exchange.js', 'lucky-draw.js'], { ev: 'gifthub', bigFrom: '/gift-exchange/over-max', demo: t.demo, big: { sending: t.big.sending, send: t.big.send } })}
  </body>
</html>
`;
}

/* ---------- 輸出 ---------- */

// 每次從乾淨的 dist 開始，舊版留下的檔案不會混進來
if (existsSync(OUT)) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const render = {
  home: homePage, games: gamesPage, specials: specialsPage, tools: toolsPage, guides: guidesPage,
  about: aboutPage, terms: legalPage('terms'), privacy: legalPage('privacy'),
  ...Object.fromEntries(TOOL_KEYS.map((k) => [k, toolPage(k)])),
};
let count = 0;
for (const lang of LANGS) {
  for (const page of Object.keys(PAGES).filter((p) => pageLangs(p).includes(lang))) {
    const html = render[page](lang);
    if (/\{\{|undefined|\[object Object\]/.test(html.replace(/<script>window\.WOOHOP[\s\S]*?<\/script>/, ''))) {
      throw new Error(`[${lang}/${page}] 產出的 HTML 有沒填到的值（undefined 或 [object Object]）`);
    }
    const dir = path.join(OUT, lang, PAGES[page]);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'index.html'), html);
    count++;
  }
}

// 抽獎、交換禮物專頁
for (const [slug, data, page] of [['lucky-draw', LUCKY, luckyPage], ['gift-exchange', GIFT, giftPage]]) {
  for (const lang of LANGS.filter((l) => data[l])) {
    const html = page(lang);
    if (/\{\{|undefined|\[object Object\]/.test(html.replace(/<script>window\.WOOHOP[\s\S]*?<\/script>/, ''))) throw new Error(`[${lang}/${slug}] 產出的 HTML 有沒填到的值`);
    mkdirSync(path.join(OUT, lang, slug), { recursive: true });
    writeFileSync(path.join(OUT, lang, slug, 'index.html'), html);
    count++;
  }
}

// 帶領指南文章：每個語言版本都要在該語言的指南列表有一張卡片（locales.mjs 的 guides／moreGuides 放 slug 字串）
for (const a of ARTICLES) {
  for (const lang of LANGS.filter((l) => a.langs[l])) {
    const cards = [...STRINGS[lang].guides, ...STRINGS[lang].moreGuides];
    if (!cards.includes(a.slug)) throw new Error(`指南文章 ${a.slug} 在 locales.mjs 的 ${lang} guides／moreGuides 沒有卡片`);
    const html = articlePage(a, lang);
    if (/\{\{|undefined|\[object Object\]/.test(html.replace(/<script>window\.WOOHOP[\s\S]*?<\/script>/, ''))) {
      throw new Error(`[${lang}/guides/${a.slug}] 產出的 HTML 有沒填到的值（undefined 或 [object Object]）`);
    }
    const dir = path.join(OUT, lang, 'guides', a.slug);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'index.html'), html);
    count++;
  }
}
// vercel.json 的 /:lang(...)/guides/:slug(...) 白名單要列到每一篇，不然正式站會 404
const guideRule = readFileSync('vercel.json', 'utf8').match(/\/guides\/:slug\(([^)]+)\)\/"/);
for (const a of ARTICLES) if (!guideRule || !guideRule[1].split('|').includes(a.slug)) throw new Error(`vercel.json 的指南白名單沒有 ${a.slug}（三條 /:lang/guides/:slug(...) 規則都要加）`);

// 根目錄留一份預設語言的首頁（vercel.json 會先把 / 轉到 /zh-TW/，這是保險）
writeFileSync(path.join(OUT, 'index.html'), homePage(DEFAULT_LANG));
writeFileSync(path.join(OUT, 'sitemap.xml'), buildSitemap());

// 靜態檔。design-tokens.css 是舊配色檔：monorepo 裡已沒人用，但外部舊頁面可能用絕對網址連它，先照樣輸出
for (const file of ['robots.txt', 'ads.txt', 'design-tokens.css', 'favicon.svg', 'apple-touch-icon.png', '404.html']) {
  if (existsSync(file)) copyFileSync(file, path.join(OUT, file));
}
// 分享縮圖：og/{lang}.png 是用 scripts/og-image.mjs 在本機產生後 commit 進來的（建置環境沒有瀏覽器）
mkdirSync(path.join(OUT, 'og'), { recursive: true });
// og/guides/{slug}/ 是子資料夾（指南文章的縮圖），整個資料夾照搬
cpSync('og', path.join(OUT, 'og'), { recursive: true });
// 文章截圖（img/guides/{slug}/）
if (existsSync('img')) cpSync('img', path.join(OUT, 'img'), { recursive: true });
mkdirSync(path.join(OUT, 'assets'), { recursive: true });
for (const file of readdirSync('assets')) copyFileSync(path.join('assets', file), path.join(OUT, 'assets', file));

console.log(`Prerendered ${count} pages (${LANGS.length} languages × ${Object.keys(PAGES).length}) + sitemap into dist/.`);
