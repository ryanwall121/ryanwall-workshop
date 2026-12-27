// Devs: the character you play. Sets starting goodwill and how skills bend the rules, and gives
// a once-a-quarter power-up. Off: the Generalist, with no power-up.
import { DEVS, dev } from '../devs.js';
import { FIXES } from '../fixes.js';
import { measurePage, rate, LINES } from '../vitals.js';
import { note, current } from '../core.js';
import { directiveFor } from '../companies.js';

const MARKETING_SIDE = ['marketing', 'content', 'comms', 'fundraising'];

export const devs = {
  id: 'devs',
  init(g) {
    const id = DEVS[g.dev] && g.dev !== 'average' ? g.dev : 'coder';
    return { ...g, dev: id, goodwill: DEVS[id].goodwill, powerUsed: false, narrowed: {} };
  },
  cost: (g, item, fixId, c) => (dev(g).coding >= 5 && FIXES[fixId].cost >= 2 ? c - 1 : c),
  describes(g, d) {
    if (g.dev === 'coder') return true;
    if (g.dev === 'marketer') return d && g.sprint < 3;
    return d;
  },
  // The Marketing Dev sits in marketing's meetings, so requests from those teams come with the full story.
  describesItem: (g, item, d) => d || (g.dev === 'marketer' && MARKETING_SIDE.includes(item.def.owner)),
  hides: (g, item) => g.narrowed[item.id] || [],
  actions(g) {
    const d = dev(g);
    if (!d.power || g.powerUsed) return [];
    const item = current(g);
    const ok = d.power !== 'lunch' || !!item.def.fixes.find((f) => directiveFor(g, item, f));
    return [{ type: 'power', cost: 0, ok, label: d.powerLabel, note: ok ? d.powerNote : 'No rule on this request to get around' }];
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
    return null;
  },
};

/** Real fixes on an item that don't improve anything that's not green on its page. */
function wrongFixes(g, item) {
  const now = measurePage(g.items, item.page);
  const sore = Object.keys(LINES).filter((k) => rate(k, now[k]) !== 'good');
  return item.def.fixes.filter((f) => f !== 'pushBack' && !item.applied.includes(f)).filter((f) => {
    const after = measurePage(g.items.map((i) => (i === item ? { ...i, s: FIXES[f].apply(i.s) } : i)), item.page);
    return !sore.some((k) => after[k] < now[k]);
  });
}
