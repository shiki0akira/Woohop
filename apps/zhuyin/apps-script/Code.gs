/**
 * Woohop 寄信與 Email 名單（掛在 woohop.app@gmail.com 的 Google 試算表上）
 *
 * Worker（apps/zhuyin/src/mail.js）POST JSON 到這個網頁應用程式：
 *   { key, type: 'collect', email, role, lang, marketing, game }   → 寫進「Email 名單」分頁（同一個 Email 只留一列）
 *   { key, type: 'mail', to, subject, html, priority }               → 有額度就馬上寄，沒額度排進「寄信佇列」
 *   type: 'mail' 多帶 attachment: { name, mime, data（base64）}       → 聲音模仿寄音檔（apps/mimic-share）；沒額度回 quota，由 Worker 晚點再送
 *
 * 一般 Gmail 帳號一天最多寄 100 位收件人（MailApp 的額度）。超過的排隊，每小時 flush() 補寄，
 * priority 小的先寄（1 主辦網址、2 玩家專屬頁、3 結果信）。
 *
 * 這是公開 repo 裡的樣板：KEY 是佔位字。真正要貼的那份（KEY 已填好）在 C:\Users\shiki\secrets。
 * 安裝步驟：在 script.google.com 新增專案、填 SHEET_ID、貼上 → 執行 setup（授權、建分頁、建每小時排程）→ 部署成網頁應用程式（執行身分：我、存取權：任何人）。
 */
const KEY = '__MAIL_KEY__';
const SHEET_ID = '__SHEET_ID__'; // 「Woohop Email 名單」試算表（獨立的 Apps Script 專案，用 ID 開）
const SENDER_NAME = 'Woohop';
const REPLY_TO = 'woohop@vibeweb100.com';
const EMAIL_SHEET = 'Email 名單';
const QUEUE_SHEET = '寄信佇列';
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/; // @ 後面每一段都要有字，a@.com.tw 不收
const GIVE_UP_DAYS = 3; // 一直寄不出去的信 3 天後放棄，免得永遠佔著排隊
const KEEP_SENT_DAYS = 30; // 寄過的信 30 天後從佇列清掉（內文有活動連結，跟活動一起到期）

// 安裝時手動執行一次：授權、建好兩個分頁、建每小時 flush 的排程
function setup() {
  emailSheet();
  queueSheet();
  ScriptApp.getProjectTriggers().forEach((t) => {
    if (t.getHandlerFunction() === 'flush') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('flush').timeBased().everyHours(1).create();
  Logger.log('今天還能寄 ' + MailApp.getRemainingDailyQuota() + ' 封');
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply({ ok: false, error: 'bad_json' });
  }
  if (body.key !== KEY) return reply({ ok: false, error: 'forbidden' });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (body.type === 'collect') return reply(collect(body));
    if (body.type === 'mail') return reply(mail(body));
    return reply({ ok: false, error: 'bad_type' });
  } finally {
    lock.releaseLock();
  }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function sheet(name, header) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(header);
    sh.setFrozenRows(1);
  }
  return sh;
}

function emailSheet() {
  return sheet(EMAIL_SHEET, ['Email', '身分', '語言', '收新遊戲消息', '遊戲', '第一次', '最近一次']);
}

function queueSheet() {
  return sheet(QUEUE_SHEET, ['收件人', '主旨', '內文', '優先', '狀態', '建立', '寄出', '錯誤']);
}

/* ---------- Email 名單 ---------- */

function collect(b) {
  const email = String(b.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { ok: false, error: 'email_invalid' };
  const sh = emailSheet();
  const now = new Date();
  const found = sh.getRange('A:A').createTextFinder(email).matchEntireCell(true).findNext();
  if (found) {
    const row = found.getRow();
    const cur = sh.getRange(row, 1, 1, 7).getValues()[0];
    const role = cur[1] === 'host' || b.role === 'host' ? 'host' : 'player'; // 當過主辦就記主辦
    const marketing = cur[3] === true || b.marketing === true;
    const games = String(cur[4] || '').split(',').filter(String);
    if (b.game && games.indexOf(b.game) < 0) games.push(b.game);
    sh.getRange(row, 2, 1, 6).setValues([[role, cur[2] || b.lang || '', marketing, games.join(','), cur[5], now]]);
  } else {
    sh.appendRow([email, b.role === 'host' ? 'host' : 'player', b.lang || '', b.marketing === true, b.game || '', now, now]);
  }
  return { ok: true };
}

/* ---------- 寄信 ---------- */

function mail(b) {
  const to = String(b.to || '').trim();
  if (!EMAIL_RE.test(to) || !b.subject || !b.html) return { ok: false, error: 'bad_mail' };
  // 有附件的不排進試算表（儲存格放不下），沒額度就請 Worker 一小時後再送一次
  if (b.attachment) {
    if (pendingCount() > 0 || MailApp.getRemainingDailyQuota() <= 0) return { ok: false, error: 'quota' };
    try {
      send([to, String(b.subject), String(b.html)], b.attachment);
      return { ok: true, status: 'sent', attached: true };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  }
  const row = [to, String(b.subject), String(b.html), Number(b.priority) || 3, 'pending', new Date(), '', ''];
  // 前面還有人在排隊就一起排，免得插隊；沒人排而且有額度就直接寄
  if (pendingCount() === 0 && MailApp.getRemainingDailyQuota() > 0) {
    try {
      send(row);
      return { ok: true, status: 'sent' };
    } catch (err) {
      row[7] = String(err);
    }
  }
  queueSheet().appendRow(row);
  return { ok: true, status: 'queued' };
}

function send(row, file) {
  const message = { to: row[0], subject: row[1], htmlBody: row[2], name: SENDER_NAME, replyTo: REPLY_TO };
  if (file) message.attachments = [Utilities.newBlob(Utilities.base64Decode(file.data), file.mime, file.name)];
  MailApp.sendEmail(message);
}

function pendingCount() {
  const sh = queueSheet();
  if (sh.getLastRow() < 2) return 0;
  return sh.getRange(2, 5, sh.getLastRow() - 1, 1).getValues().filter((r) => r[0] === 'pending').length;
}

// 每小時跑一次：有額度就把排隊的信寄出去，順便清掉寄過很久的
function flush() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = queueSheet();
    if (sh.getLastRow() < 2) return;
    const range = sh.getRange(2, 1, sh.getLastRow() - 1, 8);
    const rows = range.getValues();
    const pending = rows
      .map((r, i) => ({ r, i }))
      .filter((x) => x.r[4] === 'pending')
      .sort((a, b) => a.r[3] - b.r[3] || a.r[5] - b.r[5]);
    for (const x of pending) {
      // Email 打錯的寄不出去，直接標成失敗（2026-12-29 有一封卡了三天，附件信全部跟著等）
      if (!EMAIL_RE.test(String(x.r[0]).trim())) {
        x.r[4] = 'failed';
        x.r[7] = x.r[7] || 'email_invalid';
        continue;
      }
      if (MailApp.getRemainingDailyQuota() <= 0) break;
      try {
        send(x.r);
        x.r[4] = 'sent';
        x.r[6] = new Date();
        x.r[7] = '';
      } catch (err) {
        x.r[7] = String(err);
        if (Date.now() - new Date(x.r[5]).getTime() > GIVE_UP_DAYS * 86400000) x.r[4] = 'failed';
      }
    }
    range.setValues(rows);

    const cutoff = Date.now() - KEEP_SENT_DAYS * 86400000;
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const done = rows[i][4] === 'sent' ? rows[i][6] : rows[i][4] === 'failed' ? rows[i][5] : null;
      if (done && new Date(done).getTime() < cutoff) sh.deleteRow(i + 2);
    }
  } finally {
    lock.releaseLock();
  }
}
