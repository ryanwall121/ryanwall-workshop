// Devs: the character you play. Sets starting goodwill and how skills bend the rules, and gives
// a once-a-quarter power-up. Off: the Generalist, with no power-up.
import { DEVS, dev } from '../devs.js';
import { FIXES } from '../fixes.js';
import { measurePage, rate, LINES } from '../vitals.js';
import { note, current } from '../core.js';
import { directiveFor } from '../companies.js';
import { cardsOn } from './hidden.js';

const MARKETING_SIDE = ['marketing', 'content', 'comms', 'fundraising'];
const SYSTEMS_SIDE = ['analytics', 'optimization', 'personalization', 'legal'];

export const devs = {
  id: 'devs',
  init(g) {
    const id = DEVS[g.dev] && g.dev !== 'average' ? g.dev : 'coder';
    return { ...g, dev: id, goodwill: DEVS[id].goodwill, powerUsed: false, narrowed: {} };
  },
  cost(g, item, fixId, c) {
    let out = dev(g).coding >= 5 && FIXES[fixId].cost >= 2 ? c - 1 : c;
    if (g.dev === 'sre' && FIXES[fixId].debt) out += 1;
    return out;
  },
  // What the Accessibility Specialist's audit found, and the fix for it.
  offers: (g, item) => (g.a11y?.some((x) => x.itemId === item.id && !x.fixed) ? ['a11yFix'] : []),
  applied(g, item, fixId) {
    if (fixId !== 'a11yFix') return g;
    return { ...g, a11y: g.a11y.map((x) => (x.itemId === item.id ? { ...x, fixed: true } : x)) };
  },
  review(g, r) {
    const open = (g.a11y || []).filter((x) => !x.fixed);
    if (open.length) r.extra.push({ label: `Left ${open.length} accessibility ${open.length === 1 ? 'problem' : 'problems'} the audit found`, points: -Math.min(2, open.length) });
    else if (g.a11y?.length) r.extra.push({ label: 'Fixed everything the audit found', points: 1 });
    return r;
  },
  describes(g, d) {
    if (g.dev === 'coder') return true;
    if (g.dev === 'marketer') return d && g.sprint < 3;
    return d;
  },
  // The Marketing Dev sits in marketing's meetings, so requests from those teams come with the full story.
  // The Accessibility Specialist looks closely at anything with an accessibility problem, and
  // the SRE at the systems side (tracking, testing, personalization) and anything on fire.
  describesItem: (g, item, d) => d || (g.dev === 'marketer' && MARKETING_SIDE.includes(item.def.owner))
    || (g.dev === 'a11y' && !!item.def.a11y) || (g.dev === 'sre' && (SYSTEMS_SIDE.includes(item.def.owner) || !!item.def.hard)),
  hides: (g, item) => g.narrowed[item.id] || [],
  actions(g) {
    const d = dev(g);
    if (!d.power || g.powerUsed) return [];
    const item = current(g);
    const last = g.items.find((i) => i.id === g.deck[g.sprint - 1]);
    const ok = d.power === 'lunch' ? !!item.def.fixes.find((f) => directiveFor(g, item, f)) : d.power === 'rollback' ? !!last && !last.s.removed : true;
    const why = d.power === 'lunch' ? 'No rule on this request to get around' : 'Nothing shipped yet to roll back';
    return [{ type: 'power', cost: 0, ok, label: d.powerLabel, note: ok ? d.powerNote : why }];
  },
  perform(g, a) {
    if (a.type !== 'power' || g.powerUsed || !dev(g).power) return null;
    const item = current(g);
    if (dev(g).power === 'narrow') {
      const wrong = wrongFixes(g, item);
      const hide = [...(item.fakes || []), ...wrong.slice(0, Math.ceil(wrong.length / 2))];
      return note({ ...g, powerUsed: true, narrowed: { ...g.narrowed, [item.id]: hide } }, `Narrowed it down: ${hide.length} wrong ${hide.length === 1 ? 'fix' : 'fixes'} hidden on the ${item.def.label.toLowerCase()}`);
    }
    if (dev(g).power === 'lunch') {
      return note({ ...g, powerUsed: true, waived: { sprint: g.sprint, itemId: item.id } }, `Took them to lunch. The rule on the ${item.def.label.toLowerCase()} is off this sprint`);
    }
    if (dev(g).power === 'audit') {
      const found = g.items.filter((i) => i.page === item.page && i.def.a11y && !i.s.removed).map((i) => ({ itemId: i.id, text: i.def.a11y, fixed: false }));
      return note({ ...g, powerUsed: true, audited: { ...(g.audited || {}), [item.page]: true }, a11y: [...(g.a11y || []), ...found] },
        `Audited the ${item.page === 'home' ? 'homepage' : 'donate page'}: ${found.length} accessibility ${found.length === 1 ? 'problem' : 'problems'} to fix before the review`);
    }
    if (dev(g).power === 'rollback') {
      const id = g.deck[g.sprint - 1];
      const last = g.items.find((i) => i.id === id);
      if (!last || last.s.removed) return null;
      return note({
        ...g, powerUsed: true,
        items: g.items.map((i) => (i === last ? { ...i, s: { ...i.s, removed: true } } : i)),
        planted: (g.planted || []).map((p) => (p.itemId === id ? { ...p, done: true } : p)),
      }, `Rolled back the ${last.def.label.toLowerCase()}. It's off the site, and nothing it planted will come back`);
    }
    return null;
  },
};

/** What an audit shows on an item: the hidden consequences in play, said plainly. */
export function auditLines(g, item) {
  if (!g.audited?.[item.page]) return [];
  const lines = (g.a11y || []).filter((x) => x.itemId === item.id && !x.fixed).map((x) => `Audit: ${x.text}.`);
  for (const h of g.features.hidden ? cardsOn(g, item) : []) lines.push(`Audit: "${FIXES[h.fix].name}" here comes back ${h.in} ${h.in === 1 ? 'sprint' : 'sprints'} later.`);
  return lines;
}

/** Real fixes on an item that don't improve anything that's not green on its page. */
function wrongFixes(g, item) {
  const now = measurePage(g.items, item.page);
  const sore = Object.keys(LINES).filter((k) => rate(k, now[k]) !== 'good');
  return item.def.fixes.filter((f) => f !== 'pushBack' && !item.applied.includes(f)).filter((f) => {
    const after = measurePage(g.items.map((i) => (i === item ? { ...i, s: FIXES[f].apply(i.s) } : i)), item.page);
    return !sore.some((k) => after[k] < now[k]);
  });
}
