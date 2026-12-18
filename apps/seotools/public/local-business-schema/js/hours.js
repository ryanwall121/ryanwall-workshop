// Weekly hours <-> schema.org openingHoursSpecification. Pure functions.
//
// Google's local business docs (updated 2026-09-08):
// - one spec can list several days in dayOfWeek
// - open 24 hours: opens "00:00", closes "23:59"
// - closed all day: opens and closes both "00:00"
// - a spec can run past midnight (opens "18:00", closes "03:00")

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const emptyWeek = () => Object.fromEntries(DAYS.map((d) => [d, { open: false, opens: '', closes: '' }]));

export const presetWeek = (opens, closes, days = DAYS) =>
  Object.fromEntries(DAYS.map((d) => [d, days.includes(d) ? { open: true, opens, closes } : { open: false, opens: '', closes: '' }]));

/**
 * Turn a week into specs, grouping days that share hours so the output stays short.
 * Days keep Monday-first order inside each group, and groups are ordered by their first day.
 * With markClosed, closed days become one "00:00 to 00:00" spec so the hours are explicit.
 */
export function specsFromWeek(week, { markClosed = false } = {}) {
  const groups = new Map();
  for (const day of DAYS) {
    const d = week?.[day];
    let key;
    if (d?.open && d.opens && d.closes) key = `${d.opens}|${d.closes}`;
    else if (!d?.open && markClosed) key = '00:00|00:00';
    else continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(day);
  }
  return [...groups].map(([key, days]) => {
    const [opens, closes] = key.split('|');
    return {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: days.length === 1 ? days[0] : days,
      opens,
      closes,
    };
  });
}

/** Accept "Monday", "https://schema.org/Monday", "Mo" and similar. */
export function dayName(value) {
  const v = String(value).replace(/^https?:\/\/schema\.org\//i, '').trim().toLowerCase();
  return DAYS.find((d) => d.toLowerCase() === v || (v.length >= 2 && d.toLowerCase().startsWith(v))) ?? null;
}

/** "08:00:00" -> "08:00", "8:00" -> "08:00". Returns '' for anything that isn't a time. */
export function hhmm(value) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(value ?? '').trim());
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : '';
}

/**
 * The reverse, for importing existing markup. Unknown shapes are reported, not guessed at.
 * Returns { week, markClosed, skipped: [reason] }
 */
export function weekFromSpecs(specs) {
  const week = emptyWeek();
  const skipped = [];
  let markClosed = false;
  for (const spec of [].concat(specs ?? [])) {
    if (!spec || typeof spec !== 'object') continue;
    if (spec.validFrom || spec.validThrough) { skipped.push('seasonal hours (validFrom/validThrough)'); continue; }
    const opens = hhmm(spec.opens), closes = hhmm(spec.closes);
    for (const raw of [].concat(spec.dayOfWeek ?? [])) {
      const day = dayName(raw);
      if (!day) { skipped.push(`day "${raw}"`); continue; }
      if (opens === '00:00' && closes === '00:00') { markClosed = true; continue; }
      if (!opens || !closes) { skipped.push(`${day} with no opens/closes`); continue; }
      week[day] = { open: true, opens, closes };
    }
  }
  return { week, markClosed, skipped };
}

/** One line per group, for the preview card: "Mon to Fri: 8:00 AM to 5:00 PM". */
export function describeWeek(week) {
  const specs = specsFromWeek(week);
  const short = (d) => d.slice(0, 3);
  return specs.map((s) => {
    const days = [].concat(s.dayOfWeek);
    const consecutive = days.every((d, i) => i === 0 || DAYS.indexOf(d) === DAYS.indexOf(days[i - 1]) + 1);
    const label = days.length > 2 && consecutive ? `${short(days[0])} to ${short(days.at(-1))}` : days.map(short).join(', ');
    const time = s.opens === '00:00' && s.closes === '23:59' ? 'Open 24 hours' : `${clock(s.opens)} to ${clock(s.closes)}`;
    return `${label}: ${time}`;
  });
}

/** "13:30" -> "1:30 PM" */
export function clock(t) {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
