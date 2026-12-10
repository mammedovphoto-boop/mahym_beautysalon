/**
 * Mahym Beauty Salon — New Year gift draw (stock-based: each slip is drawn from what is left).
 * Lives in the Google Sheet "Mahym New Year Gifts" (Extensions > Apps Script).
 * Deploy > New deployment > Web app: Execute as Me, Who has access: Anyone.
 *
 * Sheet "Gifts": Date | Name | WhatsApp | Gift | Code | Wish # | Used (staff writes a date or "yes")
 * Sheet "Stock":  Gift | Total | Given | Left   (filled automatically)
 */

var GIFTS_SHEET = 'Gifts';
var STOCK_SHEET = 'Stock';

// id: [label for the sheet, how many slips]
var STOCK = {
  p10:      ['10% discount', 100],
  p15:      ['15% discount', 50],
  p20:      ['20% discount', 25],
  mani:     ['Free manicure', 1],
  lash:     ['Free lash extensions', 2],
  glam:     ['Glam Package 500 AED', 1],
  spray:    ['Soft Love body spray', 6],
  vaseline: ['Vaseline lotion', 25],
  bakhoor:  ['Dirham Bakhoor', 2]
};
var WISH_COUNT = 16; // must match the number of wishes on the page

var SHEET_ID = '1OZyeTUOX-c9T1d0qFKmH-5A2KCFblFTOflVSE0VR0fk'; // Mahym New Year Gifts
function ss_() { return SpreadsheetApp.openById(SHEET_ID); }

function giftsSheet_() {
  var sh = ss_().getSheetByName(GIFTS_SHEET);
  if (!sh) {
    sh = ss_().insertSheet(GIFTS_SHEET);
    sh.appendRow(['Date', 'Name', 'WhatsApp', 'Gift', 'Code', 'Wish #', 'Used']);
    sh.setFrozenRows(1);
    sh.getRange('A1:G1').setFontWeight('bold');
  }
  return sh;
}

function labelToId_() {
  var m = {};
  for (var id in STOCK) m[STOCK[id][0]] = id;
  return m;
}

function refreshStock_(given) {
  var sh = ss_().getSheetByName(STOCK_SHEET) || ss_().insertSheet(STOCK_SHEET);
  var rows = [['Gift', 'Total', 'Given', 'Left']];
  for (var id in STOCK) {
    var g = given[id] || 0;
    rows.push([STOCK[id][0], STOCK[id][1], g, STOCK[id][1] - g]);
  }
  sh.clear();
  sh.getRange(1, 1, rows.length, 4).setValues(rows);
  sh.getRange('A1:D1').setFontWeight('bold');
}

/** Run once by hand from the editor to create both sheets. */
function setup() {
  giftsSheet_();
  refreshStock_({});
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function normPhone_(p) {
  var d = String(p || '').replace(/\D/g, '');
  if (d.indexOf('00') === 0) d = d.slice(2);
  if (d.indexOf('0') === 0) d = '971' + d.slice(1);
  if (d.length === 9 && d.charAt(0) === '5') d = '971' + d;
  return d;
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
  lock.waitLock(20000);
  try {
    var body = JSON.parse(e.postData.contents || '{}');
    var name = String(body.name || '').trim().slice(0, 60);
    var phone = normPhone_(body.phone);
    if (name.length < 2 || phone.length < 9 || phone.length > 15) return json_({ ok: false, error: 'invalid' });

    var sh = giftsSheet_();
    var rows = sh.getDataRange().getValues();
    var byLabel = labelToId_();
    var codes = {}, given = {};
    for (var i = 1; i < rows.length; i++) {
      var gid = byLabel[rows[i][3]];
      codes[rows[i][4]] = true;
      if (gid) given[gid] = (given[gid] || 0) + 1;
      if (normPhone_(rows[i][2]) === phone) {
        return json_({ ok: true, again: true, name: rows[i][1], prize: gid, code: rows[i][4], wish: rows[i][5] });
      }
    }

    // Draw one slip from everything that is still in the bag.
    var bag = [], left = 0;
    for (var id in STOCK) {
      var n = STOCK[id][1] - (given[id] || 0);
      if (n > 0) { bag.push([id, n]); left += n; }
    }
    if (!left) return json_({ ok: false, error: 'empty' });
    var r = Math.floor(Math.random() * left), prize = bag[0][0];
    for (var k = 0; k < bag.length; k++) { if (r < bag[k][1]) { prize = bag[k][0]; break; } r -= bag[k][1]; }

    var wish = Math.floor(Math.random() * WISH_COUNT);
    var code = newCode_(codes);
    sh.appendRow([new Date(), name, "'+" + phone, STOCK[prize][0], code, wish, '']);
    given[prize] = (given[prize] || 0) + 1;
    refreshStock_(given);
    return json_({ ok: true, again: false, name: name, prize: prize, code: code, wish: wish });
  } catch (err) {
    return json_({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}

function doGet() { return json_({ ok: true, service: 'mahym-gift' }); }
