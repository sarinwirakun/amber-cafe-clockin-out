/**
 * Pure logic, no Google services. Everything here is unit-tested in tests/.
 * Function names end in "_" so the web page can't call them directly.
 */

/** Great-circle distance in metres between two lat/lng points. */
function distanceMeters_(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/**
 * Presence Check. Never blocks: returns the Flags to record on the Clock Event.
 * @param {{lat:?number,lng:?number,accuracy:?number,ip:?string,locationError:?string}} ctx
 * @param {{cafeLat:number,cafeLng:number,maxDistanceM:number,maxAccuracyM:number,cafeIps:string[]}} s
 * @return {{flags:string[], distance:?number}}
 */
function presenceCheck_(ctx, s) {
  const flags = [];
  let distance = null;

  if (ctx.lat == null || ctx.lng == null) {
    flags.push('No location' + (ctx.locationError ? ' (' + ctx.locationError + ')' : ''));
  } else {
    distance = Math.round(distanceMeters_(ctx.lat, ctx.lng, s.cafeLat, s.cafeLng));
    if (ctx.accuracy == null || ctx.accuracy > s.maxAccuracyM) {
      flags.push('GPS not accurate enough (±' + (ctx.accuracy == null ? '?' : Math.round(ctx.accuracy)) + ' m)');
    }
    if (distance > s.maxDistanceM) {
      flags.push('Too far from café (' + distance + ' m)');
    }
  }

  if (s.cafeIps.length > 0) {
    if (!ctx.ip) flags.push('Network IP unknown');
    else if (s.cafeIps.indexOf(ctx.ip) === -1) flags.push('Not on café Wi-Fi (' + ctx.ip + ')');
  }

  return { flags: flags, distance: distance };
}

/** "9:05" / "09:05" / "09:05:30" -> "09:05:00" / "09:05:30"; anything else -> "". */
function normalizeTime_(s) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(s || '').trim());
  if (!m) return '';
  const h = Number(m[1]), min = Number(m[2]), sec = Number(m[3] || 0);
  if (h > 23 || min > 59 || sec > 59) return '';
  const p = (n) => String(n).padStart(2, '0');
  return p(h) + ':' + p(min) + ':' + p(sec);
}

/** "2026-12-07" -> same; anything else -> "". */
function normalizeDate_(s) {
  const v = String(s || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
}

function secondsOf_(time) {
  const [h, m, s] = time.split(':').map(Number);
  return h * 3600 + m * 60 + s;
}

function compareEvents_(a, b) {
  if (a.employeeId !== b.employeeId) return a.employeeId < b.employeeId ? -1 : 1;
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.time !== b.time) return a.time < b.time ? -1 : 1;
  return 0;
}

/**
 * Applies Corrections to Clock Events. Clock Events are never changed;
 * this produces the effective list the reports are built from.
 *
 * @param {Array<{eventId,employeeId,date,time,type,flag}>} events  type is 'IN' | 'OUT'
 * @param {Array<{row,action,employeeId,date,time,eventId,reason}>} corrections
 * @param {Set<string>} employeeIds known Employee IDs
 * @return {{events:Array, checks:Array<{row:number,text:string}>}}
 *   events: effective events sorted by employee, date, time (each with `source`)
 *   checks: one per correction row, the text to show in its Check column
 */
function applyCorrections_(events, corrections, employeeIds) {
  const knownEventIds = new Set(events.map((e) => e.eventId));
  const voided = new Set();
  const added = [];
  const checks = [];

  corrections.forEach((c) => {
    const blank = !c.action && !c.employeeId && !c.date && !c.time && !c.eventId && !c.reason;
    if (blank) {
      checks.push({ row: c.row, text: '' });
      return;
    }

    let problem = '';
    const date = normalizeDate_(c.date);
    const time = normalizeTime_(c.time);

    if (c.action === ACTION.VOID) {
      if (!knownEventIds.has(c.eventId)) problem = 'Event ID not found in ClockEvents';
    } else if (c.action === ACTION.ADD_IN || c.action === ACTION.ADD_OUT) {
      if (!employeeIds.has(c.employeeId)) problem = 'Unknown Employee ID';
      else if (!date) problem = 'Date must look like 2026-12-07';
      else if (!time) problem = 'Time must look like 17:00';
    } else {
      problem = 'Choose an Action';
    }
    if (!problem && !String(c.reason || '').trim()) problem = 'Reason is required';

    if (problem) {
      checks.push({ row: c.row, text: '⚠️ Not applied: ' + problem });
      return;
    }

    if (c.action === ACTION.VOID) {
      voided.add(c.eventId);
    } else {
      added.push({
        eventId: '',
        employeeId: c.employeeId,
        date: date,
        time: time,
        type: c.action === ACTION.ADD_IN ? 'IN' : 'OUT',
        flag: '',
        source: 'Correction',
      });
    }
    checks.push({ row: c.row, text: '✓ Applied' });
  });

  const effective = events
    .filter((e) => !voided.has(e.eventId))
    .map((e) => Object.assign({ source: 'Scan' }, e))
    .concat(added)
    .sort(compareEvents_);

  return { events: effective, checks: checks };
}

/**
 * Decides whether a new Clock Event is allowed, given that Employee's
 * effective events for today (sorted by time).
 * @return {null | {code:'ALREADY_IN', since:string} | {code:'NOT_IN'}}
 */
function clockRefusal_(todaysEvents, type) {
  const last = todaysEvents[todaysEvents.length - 1];
  const clockedIn = !!last && last.type === 'IN';
  if (type === 'IN' && clockedIn) return { code: 'ALREADY_IN', since: last.time };
  if (type === 'OUT' && !clockedIn) return { code: 'NOT_IN' };
  return null;
}

/**
 * Pairs effective events into Shifts (one Clock-in + the Clock-out after it,
 * same Employee, same day).
 * @param {Array} effective sorted output of applyCorrections_
 * @param {string} today 'yyyy-MM-dd'
 * @param {Object<string,string>} names Employee ID -> Name
 */
function buildShifts_(effective, today, names) {
  const shifts = [];
  const groups = new Map();
  effective.forEach((e) => {
    const key = e.employeeId + '|' + e.date;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  });

  const make = (date, employeeId, inEv, outEv, status) => {
    const parts = [inEv, outEv].filter(Boolean);
    const flags = parts.map((e) => e.flag).filter(Boolean);
    if (parts.some((e) => e.source === 'Correction')) flags.push('Includes Correction');
    const hours =
      inEv && outEv
        ? Math.round(((secondsOf_(outEv.time) - secondsOf_(inEv.time)) / 3600) * 100) / 100
        : '';
    return {
      date: date,
      employeeId: employeeId,
      name: names[employeeId] || '',
      clockIn: inEv ? inEv.time.slice(0, 5) : '',
      clockOut: outEv ? outEv.time.slice(0, 5) : '',
      hours: hours,
      status: status,
      flags: flags.join('; '),
    };
  };

  groups.forEach((list) => {
    const { employeeId, date } = list[0];
    let open = null;
    list.forEach((e) => {
      if (e.type === 'IN') {
        if (open) shifts.push(make(date, employeeId, open, null, SHIFT_STATUS.TWO_INS));
        open = e;
      } else if (!open) {
        shifts.push(make(date, employeeId, null, e, SHIFT_STATUS.OUT_WITHOUT_IN));
      } else {
        shifts.push(make(date, employeeId, open, e, SHIFT_STATUS.COMPLETE));
        open = null;
      }
    });
    if (open) {
      shifts.push(make(date, employeeId, open, null, date < today ? SHIFT_STATUS.OPEN : SHIFT_STATUS.IN_PROGRESS));
    }
  });

  return shifts.sort((a, b) =>
    a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.name.localeCompare(b.name)
  );
}

/** Monday of the week containing 'yyyy-MM-dd', as 'yyyy-MM-dd'. */
function weekStart_(date) {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  return t.toISOString().slice(0, 10);
}

/** Hours per Employee per week (Mon–Sun). Newest week first. */
function weeklySummary_(shifts, effective, names) {
  const rows = new Map();
  const get = (week, employeeId) => {
    const key = week + '|' + employeeId;
    if (!rows.has(key)) {
      rows.set(key, {
        week: week, employeeId: employeeId, name: names[employeeId] || '',
        shifts: 0, hours: 0, needsCorrection: 0, flagged: 0,
      });
    }
    return rows.get(key);
  };

  shifts.forEach((s) => {
    const r = get(weekStart_(s.date), s.employeeId);
    if (s.status === SHIFT_STATUS.COMPLETE) {
      r.shifts += 1;
      r.hours += s.hours;
    } else if (s.status !== SHIFT_STATUS.IN_PROGRESS) {
      r.needsCorrection += 1;
    }
  });
  effective.forEach((e) => {
    if (e.flag) get(weekStart_(e.date), e.employeeId).flagged += 1;
  });

  return Array.from(rows.values())
    .map((r) => Object.assign(r, { hours: Math.round(r.hours * 100) / 100 }))
    .sort((a, b) => (a.week !== b.week ? (a.week < b.week ? 1 : -1) : a.name.localeCompare(b.name)));
}
