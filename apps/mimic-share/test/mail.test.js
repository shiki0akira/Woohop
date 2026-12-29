import test from 'node:test';
import assert from 'node:assert/strict';
import { sendMail } from '../src/mail.js';

const meta = { lang: 'zh-TW', code: 'ABCDEFGH', key: 'k', expiresAt: Date.now() };
const mail = { kind: 'maker', to: 'a@example.com', base: 'https://www.vibeweb100.com' };

test('正式站漏設寄信密碼：信留著晚點再試', async () => {
  assert.equal(await sendMail({}, meta, mail, new ArrayBuffer(8)), true);
});
test('本機（MAIL_OFF）：不寄也不重試', async () => {
  assert.equal(await sendMail({ MAIL_OFF: '1' }, meta, mail, new ArrayBuffer(8)), false);
});
