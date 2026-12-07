// Run with: npm test   (Node 18+, no dependencies)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Load the Apps Script files into one shared context, like Apps Script does.
const ctx = vm.createContext({});
for (const f of ['Config.js', 'Logic.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
}
const L = (name) => vm.runInContext(name, ctx);
const plain = (v) => JSON.parse(JSON.stringify(v));

const settings = {
  cafeLat: 14.4730087, cafeLng: 100.0980575,
  maxDistanceM: 100, maxAccuracyM: 100, cafeIps: ['203.0.113.7'],
};

test('distanceMeters_: ~111 m per 0.001° latitude', () => {
  const d = L('distanceMeters_')(14.473, 100.098, 14.474, 100.098);
  assert.ok(d > 110 && d < 112, String(d));
});

test('presenceCheck_: at the café, on café Wi-Fi -> no flags', () => {
  const r = L('presenceCheck_')({ lat: 14.47302, lng: 100.09806, accuracy: 15, ip: '203.0.113.7' }, settings);
  assert.deepEqual(plain(r.flags), []);
  assert.ok(r.distance < 5);
});

test('presenceCheck_: far away, wrong IP, poor GPS -> all flagged', () => {
  const r = L('presenceCheck_')({ lat: 14.48, lng: 100.098, accuracy: 250, ip: '198.51.100.1' }, settings);
  assert.equal(r.flags.length, 3);
  assert.match(r.flags.join(), /Too far/);
  assert.match(r.flags.join(), /GPS not accurate/);
  assert.match(r.flags.join(), /Not on café Wi-Fi/);
});

test('presenceCheck_: no location and no IP', () => {
  const r = L('presenceCheck_')({ locationError: 'permission denied' }, settings);
  assert.deepEqual(plain(r.flags), ['No location (permission denied)', 'Network IP unknown']);
  assert.equal(r.distance, null);
});

test('presenceCheck_: Wi-Fi check skipped when CAFE_IPS is empty', () => {
  const r = L('presenceCheck_')({ lat: 14.47302, lng: 100.09806, accuracy: 10 }, { ...settings, cafeIps: [] });
  assert.deepEqual(plain(r.flags), []);
});

test('normalizeTime_', () => {
  const n = L('normalizeTime_');
  assert.equal(n('9:05'), '09:05:00');
  assert.equal(n('17:00:30'), '17:00:30');
  assert.equal(n('25:00'), '');
  assert.equal(n('5pm'), '');
});

const ev = (eventId, employeeId, date, time, type, flag = '') => ({ eventId, employeeId, date, time, type, flag });

test('clockRefusal_', () => {
  const r = L('clockRefusal_');
  assert.equal(r([], 'IN'), null);
  assert.equal(r([], 'OUT').code, 'NOT_IN');
  const inOnly = [ev('a', 'E1', '2026-12-07', '09:02:00', 'IN')];
  assert.deepEqual(plain(r(inOnly, 'IN')), { code: 'ALREADY_IN', since: '09:02:00' });
  assert.equal(r(inOnly, 'OUT'), null);
  assert.equal(r([...inOnly, ev('b', 'E1', '2026-12-07', '17:00:00', 'OUT')], 'IN'), null);
});

test('applyCorrections_: void + add replaces a wrong time; bad rows are reported', () => {
  const events = [
    ev('EV1', 'EMP-01', '2026-12-07', '09:00:00', 'IN'),
    ev('EV2', 'EMP-01', '2026-12-07', '23:10:00', 'OUT'),
  ];
  const corrections = [
    { row: 2, action: 'Void Clock Event', eventId: 'EV2', reason: 'Clocked out late by mistake' },
    { row: 3, action: 'Add Clock-out', employeeId: 'EMP-01', date: '2026-12-07', time: '17:00', reason: 'Left at 17:00' },
    { row: 4, action: 'Add Clock-in', employeeId: 'EMP-99', date: '2026-12-07', time: '9:00', reason: 'x' },
    { row: 5, action: 'Add Clock-in', employeeId: 'EMP-01', date: '2026-12-08', time: '9:00', reason: '' },
    { row: 6 },
  ];
  const r = L('applyCorrections_')(events, corrections, new Set(['EMP-01']));
  assert.deepEqual(plain(r.events.map((e) => [e.time, e.type, e.source])), [
    ['09:00:00', 'IN', 'Scan'],
    ['17:00:00', 'OUT', 'Correction'],
  ]);
  assert.deepEqual(plain(r.checks.map((c) => c.text)), [
    '✓ Applied',
    '✓ Applied',
    '⚠️ Not applied: Unknown Employee ID',
    '⚠️ Not applied: Reason is required',
    '',
  ]);
});

test('buildShifts_: complete, in progress, open, and broken shifts', () => {
  const names = { 'EMP-01': 'Nok', 'EMP-02': 'Bee' };
  const effective = L('applyCorrections_')([
    ev('1', 'EMP-01', '2026-12-06', '09:00:00', 'IN', 'Too far from café (300 m)'),
    ev('2', 'EMP-01', '2026-12-06', '17:30:00', 'OUT'),
    ev('3', 'EMP-02', '2026-12-06', '10:00:00', 'IN'),            // forgot to clock out
    ev('4', 'EMP-02', '2026-12-07', '12:00:00', 'OUT'),           // out without in
    ev('5', 'EMP-01', '2026-12-07', '08:45:00', 'IN'),            // today, still working
  ], [], new Set(['EMP-01', 'EMP-02'])).events;

  const shifts = plain(L('buildShifts_')(effective, '2026-12-07', names));
  const byKey = Object.fromEntries(shifts.map((s) => [s.date + ' ' + s.name, s]));

  assert.equal(byKey['2026-12-06 Nok'].hours, 8.5);
  assert.equal(byKey['2026-12-06 Nok'].status, 'Complete');
  assert.equal(byKey['2026-12-06 Nok'].flags, 'Too far from café (300 m)');
  assert.equal(byKey['2026-12-06 Bee'].status, 'Open Shift: needs Clock-out');
  assert.equal(byKey['2026-12-07 Bee'].status, 'Needs Correction: Clock-out without Clock-in');
  assert.equal(byKey['2026-12-07 Nok'].status, 'In progress');
  assert.equal(shifts[0].date, '2026-12-07', 'newest first');
});

test('weekStart_: Monday-based weeks', () => {
  const w = L('weekStart_');
  assert.equal(w('2026-12-07'), '2026-12-07'); // Monday
  assert.equal(w('2026-12-13'), '2026-12-07'); // Sunday
  assert.equal(w('2026-12-14'), '2026-12-14');
  assert.equal(w('2027-01-01'), '2026-12-28'); // across year end
});

test('weeklySummary_: totals hours and counts problems', () => {
  const names = { 'EMP-01': 'Nok' };
  const effective = [
    { ...ev('1', 'EMP-01', '2026-12-07', '09:00:00', 'IN', 'No location'), source: 'Scan' },
    { ...ev('2', 'EMP-01', '2026-12-07', '17:15:00', 'OUT'), source: 'Scan' },
    { ...ev('3', 'EMP-01', '2026-12-08', '09:00:00', 'IN'), source: 'Scan' },
  ];
  const shifts = L('buildShifts_')(effective, '2026-12-10', names);
  const [row] = plain(L('weeklySummary_')(shifts, effective, names));
  assert.deepEqual(row, {
    week: '2026-12-07', employeeId: 'EMP-01', name: 'Nok',
    shifts: 1, hours: 8.25, needsCorrection: 1, flagged: 1,
  });
});
