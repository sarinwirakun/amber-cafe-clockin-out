// End-to-end flow against a tiny in-memory fake of the Google services.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function fakeSheet(name) {
  const cells = []; // cells[r][c], 1-based
  const get = (r, c) => (cells[r] && cells[r][c] !== undefined ? cells[r][c] : '');
  const set = (r, c, v) => ((cells[r] = cells[r] || [])[c] = v);
  const lastRow = () => {
    for (let r = cells.length - 1; r >= 1; r--) if (cells[r] && cells[r].some((v) => v !== '' && v !== undefined)) return r;
    return 0;
  };
  const range = (r, c, nr = 1, nc = 1) => {
    const self = {
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => get(r + i, c + j))),
      setValues: (vals) => { vals.forEach((row, i) => row.forEach((v, j) => set(r + i, c + j, v))); return self; },
      setValue: (v) => { set(r, c, v); return self; },
      clearContent: () => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) set(r + i, c + j, ''); return self; },
      getRow: () => r,
      setFontWeight: () => self, setBackground: () => self, setNumberFormat: () => self, setDataValidation: () => self,
    };
    return self;
  };
  const sheet = {
    name, cells,
    getName: () => name,
    getLastRow: lastRow,
    getRange: (a, b, c, d) => (typeof a === 'string' ? range(1, 1) : range(a, b, c, d)),
    appendRow: (row) => { const r = lastRow() + 1; row.forEach((v, j) => set(r, j + 1, v)); },
    setFrozenRows: () => {}, hideColumns: () => {},
    getProtections: () => [],
    protect: () => { const p = { setDescription: () => p, setWarningOnly: () => p }; return p; },
    activeRow: 2,
    getActiveRange: () => range(sheet.activeRow, 1),
  };
  return sheet;
}

function makeEnv(nowRef) {
  const sheets = {};
  let active = null;
  const alerts = [];
  const ss = {
    getSheetByName: (n) => sheets[n] || null,
    insertSheet: (n) => (sheets[n] = fakeSheet(n)),
    getSheets: () => Object.values(sheets),
    setSpreadsheetTimeZone: () => {}, getId: () => 'SS1', toast: () => {}, deleteSheet: () => {},
  };
  const ui = { alert: (...a) => alerts.push(a.join(' ')), ButtonSet: { OK: 0 }, showModalDialog: () => {} };
  let uuid = 0;
  const pad = (n) => String(n).padStart(2, '0');
  const ctx = vm.createContext({
    console,
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [nowRef.t])); } },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      getActiveSheet: () => active,
      getUi: () => ui,
      newDataValidation: () => { const b = { requireValueInList: () => b, setAllowInvalid: () => b, build: () => ({}) }; return b; },
      ProtectionType: { SHEET: 'SHEET' },
    },
    Session: {
      getScriptTimeZone: () => 'Asia/Bangkok',
      getActiveUser: () => ({ getEmail: () => ctx.__activeEmail }),
      getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }),
    },
    Utilities: {
      getUuid: () => (++uuid).toString(16).padStart(32, 'a').replace(/(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-'),
      formatDate: (d, tz, f) => {
        const b = new Date(d.getTime() + 7 * 3600e3); // Bangkok, no DST
        const Y = b.getUTCFullYear(), M = pad(b.getUTCMonth() + 1), D = pad(b.getUTCDate());
        const h = pad(b.getUTCHours()), m = pad(b.getUTCMinutes()), s = pad(b.getUTCSeconds());
        return f.replace('yyyy', Y).replace('MM', M).replace('dd', D).replace('HH', h).replace('mm', m).replace('ss', s);
      },
    },
    PropertiesService: { getScriptProperties: () => ({ setProperty: () => {}, getProperty: () => 'SS1' }) },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    ScriptApp: {
      getProjectTriggers: () => [],
      newTrigger: () => { const t = { timeBased: () => t, everyDays: () => t, atHour: () => t, nearMinute: () => t, create: () => t }; return t; },
      getService: () => ({ getUrl: () => '' }),
    },
  });
  ctx.__activeEmail = 'owner@example.com';
  for (const f of ['Config.js', 'Logic.js', 'Data.js', 'Web.js', 'Owner.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
  }
  return { ctx, sheets, alerts, setActive: (s) => (active = s), run: (code) => vm.runInContext(code, ctx) };
}

test('owner sets up, employee registers, clocks in/out, owner corrects', () => {
  const now = { t: Date.UTC(2026, 11, 7, 2, 0, 0) }; // 09:00 Bangkok, Mon 7 Dec 2026
  const env = makeEnv(now);
  env.run('setupSheets()');
  const S = env.sheets;
  assert.ok(S.Employees && S.ClockEvents && S.Settings && S.Shifts);

  // Owner pastes the web app URL and café IP into Settings.
  const settingRow = (key) => S.Settings.cells.findIndex((r) => r && r[1] === key);
  S.Settings.cells[settingRow('WEB_APP_URL')][2] = 'https://script.google.com/macros/s/X/exec';
  S.Settings.cells[settingRow('CAFE_IPS')][2] = '203.0.113.7';

  // Owner adds Nok and creates her setup link.
  S.Employees.appendRow(['', 'Nok']);
  env.setActive(S.Employees);
  env.run('createSetupLink()');
  const link = S.Employees.cells[2][4];
  assert.match(link, /\/exec\?setup=[a-f0-9]{32}&openExternalBrowser=1$/);
  assert.equal(S.Employees.cells[2][1], 'EMP-01');
  const code = /setup=([a-f0-9]+)/.exec(link)[1];

  // Anonymous web visitor can't run owner tools.
  env.ctx.__activeEmail = '';
  assert.throws(() => env.run('setupSheets()'), /Only the Owner/);

  // Nok opens the link: phone registered, link burned.
  const reg = env.run(`registerPhone(${JSON.stringify(code)})`);
  assert.equal(reg.ok, true);
  assert.equal(env.run(`registerPhone(${JSON.stringify(code)})`).ok, false, 'setup link works once');
  const token = JSON.stringify(reg.token);

  // Clock out before clocking in is refused.
  assert.equal(env.run(`clockOut(${token}, {})`).ok, false);

  // Clock in at the café: no flags.
  let r = env.run(`clockIn(${token}, {lat:14.47302,lng:100.09806,accuracy:12,ip:'203.0.113.7'})`);
  assert.equal(r.ok, true);
  assert.equal(r.time, '09:00');
  assert.deepEqual([...r.flags], []);
  assert.equal(env.run(`getStatus(${token})`).clockedInSince, '09:00');
  assert.equal(env.run(`clockIn(${token}, {})`).ok, false, 'double clock-in refused');

  // Clock out from home on mobile data at 17:30: recorded but flagged.
  now.t = Date.UTC(2026, 11, 7, 10, 30, 0);
  r = env.run(`clockOut(${token}, {lat:14.50,lng:100.10,accuracy:20,ip:'198.51.100.9'})`);
  assert.equal(r.ok, true);
  assert.equal(r.flags.length, 2);

  // Next day Nok forgets to clock out; the nightly refresh shows an Open Shift.
  now.t = Date.UTC(2026, 11, 8, 2, 0, 0);
  env.run(`clockIn(${token}, {lat:14.47302,lng:100.09806,accuracy:12,ip:'203.0.113.7'})`);
  now.t = Date.UTC(2026, 11, 9, 1, 0, 0);
  env.ctx.__activeEmail = 'owner@example.com';
  env.run('refreshReports()');
  const shiftRows = S.Shifts.cells.slice(2).map((row) => row.slice(1, 9));
  assert.deepEqual(shiftRows.map((s) => [s[0], s[3], s[4], s[5], s[6]]), [
    ['2026-12-08', '09:00', '', '', 'Open Shift: needs Clock-out'],
    ['2026-12-07', '09:00', '17:30', 8.5, 'Complete'],
  ]);

  // Owner adds a Correction; the Shift closes and Weekly Summary updates.
  S.Corrections.appendRow(['Add Clock-out', 'EMP-01', '2026-12-08', '17:00', '', 'Forgot to clock out']);
  env.run('refreshReports()');
  assert.equal(S.Corrections.cells[2][8], '✓ Applied');
  assert.equal(S.Shifts.cells[2][7], 'Complete');
  assert.equal(S.Shifts.cells[2][8], 'Includes Correction');
  const weekly = S['Weekly Summary'].cells[2].slice(1, 8);
  assert.deepEqual(weekly, ['2026-12-07', 'EMP-01', 'Nok', 2, 16.5, 0, 1]);

  // A new setup link logs the old phone out; Inactive Employees can't clock.
  env.run('createSetupLink()');
  assert.equal(env.run(`getStatus(${token})`).ok, false);
});
