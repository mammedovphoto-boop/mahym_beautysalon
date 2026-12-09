/**
 * Mahym Beauty Salon — New Year gift draw.
 * Paste into Extensions > Apps Script of the Google Sheet "Mahym New Year Gifts",
 * then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 *
 * Sheet columns: Date | Name | WhatsApp | Discount | Code | Wish # | Used (staff types a date or "yes")
 */

var SHEET_NAME = 'Gifts';

// Discount and how often it falls out (weights add up to 100).
var PRIZES = [
  { pct: 10, weight: 45 },
  { pct: 15, weight: 30 },
  { pct: 20, weight: 18 },
  { pct: 25, weight: 7 }
];
var WISH_COUNT = 16; // must match the number of wishes on the page

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(['Date', 'Name', 'WhatsApp', 'Discount', 'Code', 'Wish #', 'Used']);
    sh.setFrozenRows(1);
    sh.getRange('A1:G1').setFontWeight('bold');
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function normPhone_(p) {
  var d = String(p || '').replace(/\D/g, '');
  if (d.indexOf('00') === 0) d = d.slice(2);
  if (d.indexOf('0') === 0) d = '971' + d.slice(1);        // 050... -> 97150...
  if (d.length === 9 && d.charAt(0) === '5') d = '971' + d; // 50... -> 97150...
  return d;
}

function pickPct_() {
  var r = Math.random() * 100, acc = 0;
  for (var i = 0; i < PRIZES.length; i++) {
    acc += PRIZES[i].weight;
    if (r < acc) return PRIZES[i].pct;
  }
  return PRIZES[0].pct;
}

function newCode_(existing) {
  var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', code;
  do {
    code = 'MHY-';
    for (var i = 0; i < 4; i++) code += abc.charAt(Math.floor(Math.random() * abc.length));
  } while (existing[code]);
  return code;
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var body = JSON.parse(e.postData.contents || '{}');
    var name = String(body.name || '').trim().slice(0, 60);
    var phone = normPhone_(body.phone);
    if (name.length < 2 || phone.length < 9 || phone.length > 15) {
      return json_({ ok: false, error: 'invalid' });
    }

    var sh = sheet_();
    var rows = sh.getDataRange().getValues();
    var codes = {};
    for (var i = 1; i < rows.length; i++) {
      codes[rows[i][4]] = true;
      if (normPhone_(rows[i][2]) === phone) {
        return json_({ ok: true, again: true, name: rows[i][1], pct: rows[i][3], code: rows[i][4], wish: rows[i][5] });
      }
    }

    var pct = pickPct_();
    var wish = Math.floor(Math.random() * WISH_COUNT);
    var code = newCode_(codes);
    sh.appendRow([new Date(), name, "'+" + phone, pct, code, wish, '']);
    return json_({ ok: true, again: false, name: name, pct: pct, code: code, wish: wish });
  } catch (err) {
    return json_({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return json_({ ok: true, service: 'mahym-gift' });
}
