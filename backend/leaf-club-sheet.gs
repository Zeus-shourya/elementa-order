/**
 * Elementa Farms · Leaf Club and reward points → Google Sheet (Apps Script web app)
 * ------------------------------------------------------------------------------
 * The ordering site sends every loyalty action here and it is written to this spreadsheet:
 *   Members       one row per mobile number, always up to date
 *   Activity      every action: joined, tapped Google review, leaf, surprise unlocked, surprise used
 *   Reward points every paid bill that carried a mobile number
 * It only accepts new rows. It never gives any data out, so the public web address can't be used to read members.
 * The same action can arrive twice (the guest's phone and the manager's screen both send it): the Ref column stops repeats.
 * Setup: see backend/SETUP.md.
 * @OnlyCurrentDoc  (it may touch this spreadsheet only)
 */
var ZONE = 'Asia/Kolkata', LEAVES = 6;
var TABS = {
  'Members': ['Mobile', 'Name', 'Joined', 'Leaves now (of 6)', 'Visits', 'Google review taps', 'Surprises unlocked', 'Surprises used', 'Surprise waiting', 'Code', 'Last visit', 'Reward points', 'Bills', 'Total spent (Rs)', 'Notes (yours)'],
  'Activity': ['Date & time', 'Name', 'Mobile', 'What happened', 'Leaf no.', 'Card no.', 'Surprise', 'Code', 'Total visits', 'Phone ID', 'Ref'],
  'Reward points': ['Date & time', 'Name', 'Mobile', 'Table', 'Bill (Rs)', 'Paid by', 'Points', 'Ref']
};
var WHAT = { 'loy-join': 'Joined', 'loy-review': 'Tapped Google review', 'loy-stamp': 'Collected a leaf', 'loy-unlock': 'Surprise unlocked', 'loy-redeem': 'Surprise used' };
var ORDER = ['Joined', 'Tapped Google review', 'Collected a leaf', 'Surprise unlocked', 'Surprise used'];

/** Run once from the editor: makes the three tabs. Safe to run again. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(ZONE);
  Object.keys(TABS).forEach(tab_);
  var blank = ss.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0) ss.deleteSheet(blank);
}

function doGet() { return json_({ ok: true, name: 'Elementa Leaf Club sheet' }); }

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var list = JSON.parse((e && e.postData && e.postData.contents) || '{}').events;
    if (!Array.isArray(list) || !list.length || list.length > 100) return json_({ ok: false, error: 'Bad request' });
    lock.waitLock(25000);
    return json_({ ok: true, done: save_(list) });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally { try { lock.releaseLock(); } catch (x) {} }
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function text_(s, n) { var v = String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n); return /^[=+\-@]/.test(v) ? ' ' + v : v; }
function num_(n, max) { n = Math.round(Number(n)); return isFinite(n) && n > 0 ? Math.min(n, max) : 0; }
function mobile_(s) { var d = String(s || '').replace(/\D/g, '').slice(-10); return /^[6-9]\d{9}$/.test(d) ? d : ''; }

function tab_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(name);
  if (sh) return sh;
  var head = TABS[name]; sh = ss.insertSheet(name);
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#16301F').setFontColor('#F4E5C6');
  sh.setFrozenRows(1);
  head.forEach(function (h, i) {
    var col = sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1);
    if (h === 'Mobile' || h === 'Code' || h === 'Ref' || h === 'Phone ID' || h === 'Name') col.setNumberFormat('@');
    if (h === 'Date & time' || h === 'Last visit' || h === 'Joined') col.setNumberFormat('dd mmm yyyy, h:mm am/pm');
    sh.setColumnWidth(i + 1, h === 'Name' || h === 'Surprise' || h === 'Surprise waiting' || h === 'Notes (yours)' ? 190 : h === 'Date & time' || h === 'Last visit' || h === 'Joined' || h === 'What happened' ? 165 : 115);
  });
  return sh;
}
function rows_(name) {
  var sh = tab_(name), n = sh.getLastRow();
  return n < 2 ? [] : sh.getRange(2, 1, n - 1, TABS[name].length).getValues();
}
function append_(name, rows) {
  if (!rows.length) return;
  var sh = tab_(name), at = sh.getLastRow() + 1;
  if (at + rows.length > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 200);   // new rows copy the formats above
  sh.getRange(at, 1, rows.length, rows[0].length).setValues(rows);
}

/** What makes an action "the same one", whichever device sends it. */
function ref_(e, phone) {
  var day = Utilities.formatDate(new Date(e.ts), ZONE, 'yyyy-MM-dd');
  if (e.type === 'loy-join') return 'join ' + phone;
  if (e.type === 'loy-stamp') return ['leaf', phone, num_(e.cycle, 9999), num_(e.n, LEAVES), day].join(' ');
  if (e.type === 'loy-unlock' || e.type === 'loy-redeem') return (e.type === 'loy-unlock' ? 'unlock ' : 'used ') + phone + ' ' + text_(e.code, 12);
  return (e.type === 'bill' ? 'bill ' : 'review ') + text_(e.id, 40);
}

function save_(list) {
  var done = [], act = [], pts = [], touched = {}, devs = {}, now = Date.now();
  var A = rows_('Activity'), B = rows_('Reward points'), have = {};
  A.forEach(function (r) { have[r[10]] = 1; }); B.forEach(function (r) { have[r[7]] = 1; });

  list.forEach(function (e) {
    if (!e || !e.id) return;
    done.push(String(e.id));                                   // bad or repeated actions are answered too, so they aren't sent for ever
    var ts = Number(e.ts), phone = mobile_(e.phone), dev = text_(e.dev, 16);
    if (!isFinite(ts) || ts < 1750000000000 || ts > now + 864e5) return;
    if (e.type !== 'bill' && !WHAT[e.type]) return;
    if (!phone && !(e.type === 'loy-review' && dev)) return;   // a new guest taps Google before typing a number
    var ref = ref_(e, phone); if (have[ref]) return; have[ref] = 1;
    var name = text_(e.name, 60), when = new Date(ts);
    if (e.type === 'bill') pts.push([when, name, phone, text_(e.table, 20), num_(e.total, 1e7), text_(e.method, 12), num_(e.points, 1e5), ref]);
    else act.push([when, name, phone, WHAT[e.type], num_(e.n, LEAVES) || '', num_(e.cycle, 9999) || '', text_(e.reward, 80), text_(e.code, 12), num_(e.total, 99999) || '', dev, ref]);
    if (phone) { touched[phone] = 1; if (dev) devs[dev] = [name, phone]; }
  });
  append_('Activity', act); append_('Reward points', pts);

  // a Google tap that came in before the guest typed a number: add the name and number now
  var all = A.concat(act), sh = tab_('Activity');
  all.forEach(function (r, i) {
    var d = !r[2] && devs[r[9]];
    if (d) { r[1] = d[0]; r[2] = d[1]; sh.getRange(i + 2, 2, 1, 2).setValues([d]); }
  });
  members_(Object.keys(touched), all, B.concat(pts));
  SpreadsheetApp.flush();
  return done;
}

/** Works out each touched member's row again from everything recorded about them. The Notes column is never written. */
function members_(phones, all, bills) {
  if (!phones.length) return;
  var sh = tab_('Members'), row = {};
  rows_('Members').forEach(function (r, i) { row[mobile_(r[0])] = i + 2; });
  phones.forEach(function (p) {
    var m = { name: '', joined: '', leaves: 0, visits: 0, most: 0, taps: 0, got: 0, used: 0, wait: '', code: '', last: '', pts: 0, bills: 0, spent: 0 };
    all.filter(function (r) { return String(r[2]) === p; })
      .sort(function (a, b) { return a[0] - b[0] || ORDER.indexOf(a[3]) - ORDER.indexOf(b[3]); })
      .forEach(function (r) {
        if (r[1]) m.name = r[1];
        if (r[3] === 'Joined') m.joined = r[0];
        if (r[3] === 'Tapped Google review') m.taps++;
        if (r[3] === 'Collected a leaf') { m.leaves = r[4]; m.visits++; m.most = Math.max(m.most, Number(r[8]) || 0); m.last = r[0]; if (!m.joined) m.joined = r[0]; }
        if (r[3] === 'Surprise unlocked') { m.got++; m.wait = r[6]; m.code = r[7]; }
        if (r[3] === 'Surprise used') { m.used++; m.leaves = 0; m.wait = ''; m.code = ''; }
      });
    bills.forEach(function (r) {
      if (String(r[2]) !== p) return;
      m.bills++; m.spent += Number(r[4]) || 0; m.pts += Number(r[6]) || 0;
      if (!m.name && r[1]) m.name = r[1];
      if (!m.last || r[0] > m.last) m.last = r[0];
    });
    var out = [p, m.name, m.joined, m.leaves, Math.max(m.visits, m.most), m.taps, m.got, m.used, m.wait, m.code, m.last, m.pts, m.bills, m.spent];
    if (row[p]) sh.getRange(row[p], 1, 1, out.length).setValues([out]);
    else append_('Members', [out]);
  });
}
