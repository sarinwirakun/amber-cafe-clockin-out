/**
 * The web page Employees open by scanning the Café QR, and the three
 * functions that page may call: registerPhone, getStatus, clockIn / clockOut.
 * Every other function in this project ends in "_" or checks requireOwner_().
 */

function doGet(e) {
  const code = String((e && e.parameter && e.parameter.setup) || '');
  const t = HtmlService.createTemplateFromFile('Index');
  t.setupCode = /^[a-f0-9]{32}$/i.test(code) ? code : '';
  return t
    .evaluate()
    .setTitle('Amber Café · Time Clock')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Turns a one-time Setup Link code into a device token stored on the phone. */
function registerPhone(setupCode) {
  return withLock_(() => {
    const code = String(setupCode || '');
    const emp = code && readEmployees_().find((x) => x.setupCode === code);
    if (!emp) {
      return { ok: false, message: 'This setup link is not valid or was already used. Ask the Owner for a new one.' };
    }
    if (emp.status !== EMPLOYEE_STATUS.ACTIVE) {
      return { ok: false, message: 'This Employee is not Active. Ask the Owner.' };
    }
    const token = newSecret_();
    const sh = sheet_(SHEET.EMPLOYEES);
    sh.getRange(emp.row, 6).setValue(new Date());           // Phone Registered At
    sh.getRange(emp.row, 7, 1, 2).setValues([['', token]]); // clear Setup Code, set Device Token
    return { ok: true, token: token, name: emp.name };
  });
}

function employeeByToken_(token) {
  const t = String(token || '');
  if (!/^[a-f0-9]{32}$/i.test(t)) return null;
  const emp = readEmployees_().find((x) => x.deviceToken === t);
  return emp && emp.status === EMPLOYEE_STATUS.ACTIVE ? emp : null;
}

function todaysEventsFor_(employeeId, today) {
  return loadEffective_().events.filter((e) => e.employeeId === employeeId && e.date === today);
}

function getStatus(token) {
  const emp = employeeByToken_(token);
  if (!emp) return { ok: false, code: 'UNREGISTERED' };
  const today = fmtDate_(new Date());
  const last = todaysEventsFor_(emp.id, today).pop();
  return {
    ok: true,
    name: emp.name,
    clockedInSince: last && last.type === 'IN' ? last.time.slice(0, 5) : null,
  };
}

function clockIn(token, ctx) {
  return clock_(token, 'IN', ctx);
}

function clockOut(token, ctx) {
  return clock_(token, 'OUT', ctx);
}

function clock_(token, type, rawCtx) {
  return withLock_(() => {
    const emp = employeeByToken_(token);
    if (!emp) {
      return { ok: false, code: 'UNREGISTERED', message: 'This phone is not set up. Ask the Owner for a setup link.' };
    }

    // Time always comes from Google's clock, never the phone's.
    const now = new Date();
    const date = fmtDate_(now);
    const time = Utilities.formatDate(now, tz_(), 'HH:mm:ss');

    const refusal = clockRefusal_(todaysEventsFor_(emp.id, date), type);
    if (refusal) {
      return {
        ok: false,
        message:
          refusal.code === 'ALREADY_IN'
            ? 'You are already clocked in since ' + refusal.since.slice(0, 5) + '.'
            : 'You have no Clock-in today, so you can’t clock out. Ask the Owner to add a Correction.',
      };
    }

    const ctx = sanitizeCtx_(rawCtx);
    const check = presenceCheck_(ctx, settings_());
    const eventId = 'EV-' + Utilities.formatDate(now, tz_(), 'yyyyMMdd-HHmmss') + '-' + emp.id;

    sheet_(SHEET.EVENTS).appendRow([
      eventId, now, date, time, emp.id, emp.name, TYPE_LABEL[type],
      check.flags.join('; '),
      check.distance == null ? '' : check.distance,
      ctx.accuracy == null ? '' : Math.round(ctx.accuracy),
      ctx.ip || '',
      ctx.device,
    ]);

    return { ok: true, type: type, time: time.slice(0, 5), name: emp.name, flags: check.flags };
  });
}

function sanitizeCtx_(c) {
  c = c || {};
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
  const ip = String(c.ip || '');
  return {
    lat: num(c.lat),
    lng: num(c.lng),
    accuracy: num(c.accuracy),
    ip: /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : null,
    locationError: String(c.locationError || '').slice(0, 60),
    device: String(c.device || '').slice(0, 150),
  };
}
