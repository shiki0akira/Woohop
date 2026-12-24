// 把 apps/minis/steps.js 的說明圖各挑一格，存成 src/lucky-minis-art.mjs（抽獎專頁列小遊戲用）。
// 正式站建置時讀不到別的 app，所以在本機跑一次再 commit：node scripts/lucky-minis-art.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
const PICK = { tap: 0, react: 1, seconds: 0, math: 0, count: 1, spot: 0, joker: 0, draw: 0, minority: 0, chicken: 0, tug: 1, relay: 0, sync: 0 };
const window = { T: { secondsResult: '{s}' } };
for (const f of ['stickers.js', 'steps.js']) vm.runInNewContext(readFileSync(new URL(`../../minis/${f}`, import.meta.url), 'utf8'), { window });
const out = Object.fromEntries(Object.entries(PICK).map(([k, i]) => [k, window.WoohopSteps.draw(k, i, true)
  .replace(/ style="animation-delay:[^"]*"/g, '').replace(/class="cut"/g, 'class="lm-cut"').replace('<svg class="st"', '<svg class="lm"')]));
writeFileSync(new URL('../src/lucky-minis-art.mjs', import.meta.url), `// 自動產生，不要手改：node scripts/lucky-minis-art.mjs（來源 apps/minis/steps.js）\nexport const MINI_ART = ${JSON.stringify(out, null, 1)};\n`);
console.log(Object.entries(out).map(([k, v]) => k + ' ' + v.length).join(', '));
