/**
 * Reading and writing the Google Sheet. Only the script writes ClockEvents.
 */

function ss_() {
  // Active spreadsheet works for the menu and simple triggers; the stored ID
  // is the fallback for the web app and time-driven triggers.
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Not set up yet. Open the Sheet and run ⏰ Time Clock → Set up sheets.');
  return SpreadsheetApp.openById(id);
}

function sheet_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('Missing tab "' + name + '". Run ⏰ Time Clock → Set up sheets.');
  return sh;
}

/** Data rows (below the header) as {row, v:[...]} objects. */
function readRows_(name) {
  const sh = sheet_(name);
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh
    .getRange(2, 1, last - 1, HEADERS[name].length)
    .getValues()
    .map((v, i) => ({ row: i + 2, v: v }));
}

/** Replaces everything below the header with `rows` (array of arrays). */
function writeTable_(name, rows) {
  const sh = sheet_(name);
  const width = HEADERS[name].length;
  const last = sh.getLastRow();
  if (last >= 2) sh.getRange(2, 1, last - 1, width).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, width).setValues(rows);
}

function tz_() {
  return Session.getScriptTimeZone();
}

function fmtDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  return String(v || '').trim();
}

function fmtTime_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'HH:mm:ss');
  return normalizeTime_(v);
}

function settings_() {
  const map = {};
  readRows_(SHEET.SETTINGS).forEach((r) => (map[String(r.v[0]).trim()] = r.v[1]));
  return {
    cafeLat: Number(map.CAFE_LAT),
    cafeLng: Number(map.CAFE_LNG),
    maxDistanceM: Number(map.MAX_DISTANCE_M) || 100,
    maxAccuracyM: Number(map.MAX_GPS_ACCURACY_M) || 100,
    cafeIps: String(map.CAFE_IPS || '').split(/[\s,]+/).filter(Boolean),
    webAppUrl: String(map.WEB_APP_URL || '').trim(),
  };
}

function readEmployees_() {
  return readRows_(SHEET.EMPLOYEES)
    .map((r) => ({
      row: r.row,
      id: String(r.v[0]).trim(),
      name: String(r.v[1]).trim(),
      status: String(r.v[2]).trim(),
      setupCode: String(r.v[6]).trim(),
      deviceToken: String(r.v[7]).trim(),
    }))
    .filter((e) => e.id || e.name);
}

function readEvents_() {
  return readRows_(SHEET.EVENTS)
    .map((r) => ({
      eventId: String(r.v[0]).trim(),
      date: fmtDate_(r.v[2]),
      time: fmtTime_(r.v[3]),
      employeeId: String(r.v[4]).trim(),
      type: r.v[6] === TYPE_LABEL.IN ? 'IN' : r.v[6] === TYPE_LABEL.OUT ? 'OUT' : null,
      flag: String(r.v[7] || ''),
    }))
    .filter((e) => e.eventId && e.type && e.date && e.time);
}

function readCorrections_() {
  return readRows_(SHEET.CORRECTIONS).map((r) => ({
    row: r.row,
    action: String(r.v[0]).trim(),
    employeeId: String(r.v[1]).trim(),
    date: fmtDate_(r.v[2]),
    time: r.v[3] instanceof Date ? fmtTime_(r.v[3]) : String(r.v[3]).trim(),
    eventId: String(r.v[4]).trim(),
    reason: String(r.v[5]).trim(),
    enteredAt: r.v[6],
  }));
}

/** Effective events (Clock Events with Corrections applied) + per-row correction checks. */
function loadEffective_() {
  const employees = readEmployees_();
  const corrections = readCorrections_();
  const result = applyCorrections_(
    readEvents_(),
    corrections,
    new Set(employees.map((e) => e.id))
  );
  return { employees: employees, corrections: corrections, events: result.events, checks: result.checks };
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function newSecret_() {
  return Utilities.getUuid().replace(/-/g, '');
}
