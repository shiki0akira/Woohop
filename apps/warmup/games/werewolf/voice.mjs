/*
 * 狼人殺主持人助手的旁白音檔：app/locales/{lang}.js 的 lines 每句產生一個 public/audio/{lang}/{id}.mp3。
 * 用 Edge 的自然人聲（zh-TW-HsiaoChenNeural，跟宣傳影片同一個），修掉頭尾靜音。音檔 commit 進 repo（建置環境不會重產）。
 *   PW_DIR=<裝了 msedge-tts 的 node_modules> node games/werewolf/voice.mjs [語言] [只重產的 id,...]（在 apps/warmup 下跑）
 * 需要 ffmpeg。
 */
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STRINGS } from './app/strings.js';

// 每個語言用 Edge 當地的女聲（跟曉臻同一系列）
const VOICES = {
  'zh-TW': 'zh-TW-HsiaoChenNeural', en: 'en-US-JennyNeural', ja: 'ja-JP-NanamiNeural', ko: 'ko-KR-SunHiNeural',
  de: 'de-DE-KatjaNeural', fr: 'fr-FR-DeniseNeural', es: 'es-ES-ElviraNeural', 'zh-CN': 'zh-CN-XiaoxiaoNeural',
};
const lang = process.argv[2] || 'zh-TW';
const only = process.argv[3] ? process.argv[3].split(',') : null;
const req = createRequire(process.env.PW_DIR ? path.join(process.env.PW_DIR, 'x.js') : import.meta.url);
const { MsEdgeTTS, OUTPUT_FORMAT } = req('msedge-tts');

const out = fileURLToPath(new URL(`./public/audio/${lang}/`, import.meta.url));
mkdirSync(out, { recursive: true });
const tts = new MsEdgeTTS();
await tts.setMetadata(VOICES[lang], OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);

for (const [id, text] of Object.entries(STRINGS[lang].lines)) {
  if (only && !only.includes(id)) continue;
  // 主持人的語氣：比平常說話慢一點
  const { audioStream } = tts.toStream(text, { rate: '-5%' });
  const chunks = [];
  await new Promise((res, rej) => { audioStream.on('data', (c) => chunks.push(c)); audioStream.on('end', res); audioStream.on('close', res); audioStream.on('error', rej); });
  const raw = path.join(out, `_${id}.mp3`);
  writeFileSync(raw, Buffer.concat(chunks));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af',
    'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse',
    '-ac', '1', '-b:a', '64k', path.join(out, `${id}.mp3`)]);
  rmSync(raw);
  console.log(id, text);
}
process.exit(0);
