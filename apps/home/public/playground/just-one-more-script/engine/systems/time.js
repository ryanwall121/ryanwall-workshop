// Time pressure: the fourth layer. The quarter is graded on field data, which trails the lab
// numbers by the company's lag, so a fix in the last sprint or two can look great and still
// miss the review. Bigger companies also lose points to meetings and to fire drills. Two
// small levers help: leaving points unspent banks 1 for next sprint, and once a quarter you
// can crunch for 2 extra points now, at the cost of 1 tech debt and 1 point next sprint.
// Off: the review grades the lab numbers as they stand, with no meetings or incidents.
import { roll } from '../rng.js';
import { note } from '../core.js';
import { measure } from '../vitals.js';

/** Per company: lag (sprints before a fix shows in the field), tax (points lost to meetings
 *  each sprint), drills (fire drills a quarter). */
export const TIME = {
  small: { lag: 0, tax: 0, drills: 0 },
  mid: { lag: 1, tax: 0, drills: 1 },
  enterprise: { lag: 2, tax: 1, drills: 2 },
};
export const DRILL_COST = 2;
export const BANK_MAX = 1;
export const CRUNCH = { gain: 2, debt: 1, owed: 1 };

const DRILLS = [
  'Fire drill: the donate form went down, and putting it out took 2 points',
  'Fire drill: a certificate expired on the image server, and fixing it took 2 points',
  'Fire drill: the CMS ate the homepage draft, and restoring it took 2 points',
];

export const timeFor = (g) => TIME[g.company] || TIME.small;

/** What real visitors see right now: the lab numbers from `lag` ships ago (before the first
 *  ship, the site as the quarter found it). */
export function fieldNow(g) {
  const { lag } = timeFor(g);
  if (!lag) return measure(g.items);
  const at = g.history.length - lag;
  if (at < 0) return g.field0;
  return g.history[at]?.lab || measure(g.items);
}

/** What the review grades: the field numbers after the last ship. */
function fieldAtEnd(g) {
  const { lag } = timeFor(g);
  if (!lag || !g.history.length) return null;
  const at = g.history.length - 1 - lag;
  return at < 0 ? g.field0 : g.history[at].lab;
}

export const time = {
  id: 'time',
  init(g) {
    let out = { ...g, bank: 0, owed: 0, crunched: false, field0: measure(g.items) };
    const n = timeFor(g).drills;
    const quarter = g.sprints ?? g.deck.length;
    // Fire drills land in the middle of the quarter, never the first sprint or the last two.
    const slots = Array.from({ length: Math.max(0, quarter - 3) }, (_, i) => i + 1);
    const drills = [];
    for (let i = 0; i < n && slots.length; i++) {
      let r;
      [out, r] = roll(out);
      drills.push(slots.splice(Math.floor(r * slots.length), 1)[0]);
    }
    return { ...out, drills };
  },
  sprintStart(g) {
    const { tax } = timeFor(g);
    let points = g.points - tax + g.bank - g.owed;
    let out = g;
    const drill = g.drills.includes(g.sprint);
    if (drill) {
      points -= DRILL_COST;
      out = note(out, DRILLS[g.drills.indexOf(g.sprint) % DRILLS.length]);
    }
    return { ...out, points: Math.max(1, points), bank: 0, owed: 0, drill };
  },
  actions(g) {
    if (g.crunched) return [];
    return [{ type: 'crunch', cost: 0, ok: true, label: `Crunch (+${CRUNCH.gain} points now)`, note: `Once a quarter. Costs ${CRUNCH.owed} point next sprint${g.features.debt ? ` and adds ${CRUNCH.debt} tech debt` : ''}.` }];
  },
  perform(g, a) {
    if (a.type !== 'crunch' || g.crunched) return null;
    const out = { ...g, points: g.points + CRUNCH.gain, owed: CRUNCH.owed, crunched: true };
    return note(g.features.debt ? { ...out, debt: (out.debt || 0) + CRUNCH.debt } : out, `Crunched: +${CRUNCH.gain} points now, ${CRUNCH.owed} fewer next sprint`);
  },
  shipped(g) {
    if (g.points > 0 && g.phase === 'sprint') return note({ ...g, bank: Math.min(BANK_MAX, g.points) }, 'Banked 1 point for next sprint');
    return g;
  },
  graded: (g, m) => fieldAtEnd(g) || m,
  review(g, r) {
    const { lag } = timeFor(g);
    if (!lag) return r;
    const lab = measure(g.items);
    const field = fieldAtEnd(g);
    if (!field) return r;
    const late = Object.keys(lab).some((p) => Object.keys(lab[p]).some((k) => lab[p][k] < field[p][k]));
    r.lines.push({ title: 'Field data', items: [`Graded on what real visitors saw, ${lag} ${lag === 1 ? 'sprint' : 'sprints'} behind the lab.${late ? ' Your last fixes hadn\'t reached them yet.' : ''}`] });
    if (late) r.late = true;
    return r;
  },
};
