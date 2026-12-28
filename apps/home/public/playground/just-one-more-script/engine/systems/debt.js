// Tech debt: quick hacks fix a number now and add debt. At 5 debt every fix costs 1 more point.
// At 8, one past fix breaks at the start of each sprint. Paying down debt costs 2 points for 2.
// The review counts what's left: clean code helps, a mess hurts.
import { FIXES } from '../fixes.js';
import { roll } from '../rng.js';
import { note, removeFix } from '../core.js';

export const DEBT = { slow: 5, breaks: 8, payCost: 2, payBack: 2 };
const EXEMPT = new Set(['pushBack', 'removeVendor']);

export const debt = {
  id: 'debt',
  init: (g) => ({ ...g, debt: g.debt || 0 }),
  cost: (g, item, fixId, c) => (g.debt >= DEBT.slow && fixId !== 'pushBack' ? c + 1 : c),
  applied: (g, item, fixId) => (FIXES[fixId].debt ? note({ ...g, debt: g.debt + FIXES[fixId].debt }, `Tech debt +${FIXES[fixId].debt}`) : g),
  actions(g) {
    if (!g.debt) return [];
    return [{ type: 'payDebt', cost: DEBT.payCost, ok: g.points >= DEBT.payCost, label: `Pay down tech debt (${DEBT.payCost} points)`, note: `Debt is ${g.debt}. At ${DEBT.slow} fixes cost more; at ${DEBT.breaks} things break.` }];
  },
  perform(g, a) {
    if (a.type !== 'payDebt' || !g.debt || g.points < DEBT.payCost) return null;
    return note({ ...g, points: g.points - DEBT.payCost, debt: Math.max(0, g.debt - DEBT.payBack) }, 'Paid down tech debt');
  },
  sprintStart(g) {
    if (g.debt < DEBT.breaks) return g;
    const broken = g.items.filter((i) => !i.def.base && !i.s.removed && i.applied.some((f) => !EXEMPT.has(f)));
    if (!broken.length) return g;
    let out = g, n;
    [out, n] = roll(out);
    const item = broken[Math.floor(n * broken.length)];
    const fixes = item.applied.filter((f) => !EXEMPT.has(f));
    [out, n] = roll(out);
    const gone = fixes[Math.floor(n * fixes.length)];
    out = removeFix(out, item.id, gone);
    return note(out, `Tech debt: "${FIXES[gone].name}" on the ${item.def.label.toLowerCase()} broke and came out`);
  },
  review(g, r) {
    if (g.debt <= 2) r.extra.push({ label: 'Left the code clean', points: 1 });
    else if (g.debt >= 6) r.extra.push({ label: `Left ${g.debt} tech debt behind`, points: -1 });
    return r;
  },
};
