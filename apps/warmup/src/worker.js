/*
 * 暖場遊戲幾乎全是靜態檔，只有 /mimic/{lang}/ 會先經過這裡（wrangler.jsonc 的 run_worker_first）：
 * 聲音模仿「出題給朋友」的連結（?q=代碼）貼到 LINE、Threads 時，預覽小圖和標題換成那一題的。
 * 題目資料跟 apps/mimic-share 拿（service binding）；拿不到就照原本的頁面送，不能擋住玩遊戲。
 */
import { LINK } from '../games/mimic/app/link-strings.js';

const SITE = 'https://www.vibeweb100.com';
const PAGE = /^\/mimic\/([a-zA-Z-]+)\/$/;
const CARD_TEXT = {
  'zh-TW': '點開聽一次，用嘴巴學，手機馬上打分數。看誰學得最像！',
  'zh-CN': '点开听一遍，用嘴巴学，手机马上打分。看谁学得最像！',
  en: 'Listen once, copy it with your voice, and get a score. Who sounds the closest?',
  ja: '音を聞いて、声でまねするだけ。スマホがすぐに採点します。いちばん似ているのは誰？',
  ko: '한 번 듣고 목소리로 따라 하면 휴대폰이 바로 점수를 매겨요. 누가 제일 비슷할까요?',
  de: 'Anhören, mit der Stimme nachmachen und sofort Punkte bekommen. Wer klingt am ähnlichsten?',
  fr: 'Écoute, imite le son avec ta voix et découvre ton score. Qui sera le plus ressemblant ?',
  es: 'Escucha, imítalo con la voz y mira tu puntuación. ¿Quién suena más parecido?',
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const code = url.searchParams.get('q') || '';
    const lang = (PAGE.exec(url.pathname) || [])[1];
    if (request.method !== 'GET' || !LINK[lang] || !/^[A-Z0-9]{8}$/.test(code)) return env.ASSETS.fetch(request);

    const [page, question] = await Promise.all([
      env.ASSETS.fetch(new Request(url)), // 不帶 If-None-Match：每題內容不同，不能回 304
      load(env, code),
    ]);
    if (!page.ok || !question) return page;

    const title = LINK[lang].titleOf.replace('{name}', () => question.name);
    const set = (value) => ({ element(el) { el.setAttribute('content', value); } });
    const drop = { element(el) { el.remove(); } };
    const rewriter = new HTMLRewriter()
      .on('meta[property="og:title"]', set(title))
      .on('meta[property="og:description"]', set(CARD_TEXT[lang]))
      .on('meta[property="og:url"]', set(`${SITE}${url.pathname}?q=${code}`)); // 用原本的網址，Facebook 會改抓那一頁
    if (question.pic) {
      rewriter
        .on('meta[property="og:image"]', set(`${SITE}/mimic/api/q/${code}/pic?v=${question.picV}`))
        .on('meta[property="og:image:alt"]', set(title))
        .on('meta[property="og:image:width"], meta[property="og:image:height"]', drop);
    }
    const out = new Response(page.body, page);
    out.headers.delete('etag');
    out.headers.set('cache-control', 'no-store'); // 換圖片、刪題之後不能留舊的
    return rewriter.transform(out);
  },
};

async function load(env, code) {
  try {
    const res = await env.MIMIC.fetch(`${SITE}/mimic/api/q/${code}`);
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}
