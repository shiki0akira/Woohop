import test from 'node:test';
import assert from 'node:assert/strict';
import { sendMail } from '../src/mail.js';
import { cleanEmail } from '../src/rules.js';

const meta = { lang: 'zh-TW', code: 'ABCDEFGH', key: 'k', expiresAt: Date.now() };
const mail = { kind: 'maker', to: 'a@example.com', base: 'https://www.vibeweb100.com' };

test('正式站漏設寄信密碼：信留著晚點再試', async () => {
  assert.equal(await sendMail({}, meta, mail, new ArrayBuffer(8)), true);
});
test('本機（MAIL_OFF）：不寄也不重試', async () => {
  assert.equal(await sendMail({ MAIL_OFF: '1' }, meta, mail, new ArrayBuffer(8)), false);
});
test('Email 打錯的不收', () => {
  for (const bad of ['a@.com.tw', 'a@b..com', 'a@com', 'a@b.', '@b.com']) assert.ok(!cleanEmail(bad), bad);
  for (const good of ['a.b+c@gmail.com', 'x@mail.ntu.edu.tw']) assert.equal(cleanEmail(good), good);
});
