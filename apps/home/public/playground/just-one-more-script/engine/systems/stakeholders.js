// Stakeholders: the people who own things. Each has goodwill from 0 to 10 (starting at 6) and
// areas they watch. A visible change in their area may get noticed: -2 with them and -4 of your
// goodwill. A fix that breaks a directive costs -3 with them and -10 goodwill (the negotiation
// system turns that into an argument instead). At 0 they block every fix in their area.
import { PEOPLE, START_STAKEHOLDER_GOODWILL, who } from '../stakeholders.js';
import { COMPANIES, directiveFor } from '../companies.js';
import { FIXES } from '../fixes.js';
import { roll } from '../rng.js';
import { spendGoodwill, note } from '../core.js';

export const OVERRULE = { theirs: 2, yours: 8 };
export const NOTICED = { theirs: 2, yours: 4 };
/** Notice chance when the person is watching closely (their tell is showing). */
export const WATCHING = 0.5;

const company = (g) => COMPANIES[g.company] || COMPANIES.small;
const tags = (item) => item.def.tags || [];
/** Who would care about a change to this item: its owner and anyone watching its tags. */
export function watchers(g, item) {
  return Object.keys(g.stakeholders || {}).filter((id) => id === item.def.owner || PEOPLE[id].watches.some((t) => tags(item).includes(t)));
}

export function hurt(g, id, n, why) {
  const st = g.stakeholders[id];
  return { ...g, stakeholders: { ...g.stakeholders, [id]: { ...st, goodwill: Math.max(0, st.goodwill - n) } }, ledger: [...g.ledger, { sprint: g.sprint, person: id, theirs: -n, why }] };
}

export const stakeholders = {
  id: 'stakeholders',
  init(g) {
    const people = g.features.companies ? company(g).people : ['founder'];
    return { ...g, stakeholders: Object.fromEntries(people.map((id) => [id, { goodwill: START_STAKEHOLDER_GOODWILL, watching: false }])) };
  },
  check(g, item, fixId) {
    if (fixId === 'pushBack') return null;
    const angry = watchers(g, item).find((id) => g.stakeholders[id].goodwill <= 0);
    if (angry) return { blocked: true, why: `${PEOPLE[angry].name} won't approve anything here this quarter` };
    if (g.features.negotiation) return null; // the negotiation system holds the fix instead
    const d = directiveFor(g, item, fixId);
    return d ? { warn: true, why: `Breaks ${PEOPLE[d.by].name}'s rule: -${OVERRULE.yours} goodwill` } : null;
  },
  applied(g, item, fixId) {
    let out = g;
    const d = directiveFor(g, item, fixId);
    const waived = g.waived?.sprint === g.sprint && g.waived.itemId === item.id;
    if (d && !waived && !g.settled?.[`${item.id}:${fixId}`]) {
      out = hurt(out, d.by, OVERRULE.theirs, `Overruled ${PEOPLE[d.by].name} on the ${item.def.label.toLowerCase()}`);
      out = spendGoodwill(out, OVERRULE.yours, `Overruled ${who(d.by)}`);
      return out;
    }
    if (fixId === 'pushBack' && g.stakeholders[item.def.owner]) {
      return hurt(out, item.def.owner, 1, `Pushed back on ${PEOPLE[item.def.owner].name}'s request`);
    }
    if (!FIXES[fixId].visible) return out;
    for (const id of watchers(out, item)) {
      if (d && d.by === id) continue; // they agreed to it, so it's no surprise
      const chance = out.stakeholders[id].watching ? WATCHING : company(out).notice;
      if (!chance) continue;
      let n;
      [out, n] = roll(out);
      if (n < chance) {
        out = hurt(out, id, NOTICED.theirs, `${PEOPLE[id].name} noticed the change to the ${item.def.label.toLowerCase()}`);
        out = spendGoodwill(out, NOTICED.yours, `${PEOPLE[id].name} noticed the change to the ${item.def.label.toLowerCase()}`);
      }
    }
    return out;
  },
  review(g, r) {
    const lost = Object.entries(g.stakeholders || {}).filter(([, s]) => s.goodwill <= 0).map(([id]) => PEOPLE[id].name);
    if (lost.length) r.extra.push({ label: `Lost the trust of ${lost.join(' and ')}`, points: -lost.length });
    return r;
  },
};

export { note };
