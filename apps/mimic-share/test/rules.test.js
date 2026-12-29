import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanEmail, cleanName, cleanPoints, isJpeg, isOurWav, MAX_PIC, randomText, rank } from '../src/rules.js';
import { compose, toBase64 } from '../src/mail.js';

function wav(sec, rate = 22050) {
  const n = Math.floor(sec * rate) * 2;
  const v = new DataView(new ArrayBuffer(44 + n));
  const str = (at, s) => { for (let i = 0; i < s.length; i += 1) v.setUint8(at + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n, true);
  return v.buffer;
}

test('只收 5 秒內、自己網頁產生的 wav', () => {
  assert.ok(isOurWav(wav(5)));
  assert.ok(isOurWav(wav(0.5)));
  assert.ok(!isOurWav(wav(6)));
  assert.ok(!isOurWav(wav(2, 44100)));
  assert.ok(!isOurWav(new TextEncoder().encode('<script>'.repeat(2000)).buffer));
  assert.ok(!isOurWav(null));
});
test('圖片只收 jpg、不能太大', () => {
  const jpg = (n) => { const b = new Uint8Array(n); b.set([0xff, 0xd8, 0xff]); b.set([0xff, 0xd9], n - 2); return b.buffer; };
  assert.ok(isJpeg(jpg(5000)));
  assert.ok(!isJpeg(jpg(MAX_PIC + 1)));
  assert.ok(!isJpeg(new TextEncoder().encode('<svg onload=alert(1)>'.repeat(50)).buffer));
  assert.ok(!isJpeg(null));
});
test('暱稱、分數、Email', () => {
  assert.equal(cleanName('  阿\n明  '), '阿 明');
  assert.equal(cleanName('一二三四五六七八九十一二三'), '一二三四五六七八九十一二');
  assert.equal(cleanPoints('0'), 0);
  for (const bad of ['', '101', '-1', '5.5', 'x', null]) assert.equal(cleanPoints(bad), null);
  assert.equal(cleanEmail(' A@B.com '), 'a@b.com');
  assert.equal(cleanEmail('a@b.com,c@d.com'), '');
});
test('排行榜同分同名次', () => {
  const r = rank([{ points: 50, created: 1 }, { points: 80, created: 3 }, { points: 80, created: 2 }]);
  assert.deepEqual(r.map((x) => [x.created, x.rank]), [[2, 1], [3, 1], [1, 3]]);
});
test('信：出題的人有密語連結，朋友的沒有', () => {
  const meta = { code: 'ABCDEFGH', lang: 'zh-TW', key: 'K'.repeat(24), expiresAt: Date.UTC(2027, 0, 28) };
  const maker = compose(meta, { kind: 'maker', base: 'https://www.vibeweb100.com' });
  const friend = compose(meta, { kind: 'friend', points: 88, base: 'https://www.vibeweb100.com' });
  assert.match(maker.html, /k=KKKK/);
  assert.doesNotMatch(friend.html, /KKKK/);
  assert.match(friend.subject, /88/);
  assert.doesNotMatch(maker.html + friend.html, /undefined|\{\w+\}/);
  assert.equal(toBase64(new TextEncoder().encode('hi').buffer), 'aGk=');
  assert.equal(randomText(24).length, 24);
});
