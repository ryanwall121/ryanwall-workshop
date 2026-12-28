// Hidden consequences: some fixes come back later. Every one has a tell on the request (and the
// person behind it watches closely that sprint), so a careful player can see it coming. Some
// take the fix back out (revert); the rest cost goodwill. Talking
// to the person first (a won negotiation, or lunch) defuses it. The review lists every one that
// flipped, with the tell that was missed.
import { COMPANIES } from '../companies.js';
import { PEOPLE } from '../stakeholders.js';
import { spendGoodwill, note, current, removeFix } from '../core.js';
import { hurt } from './stakeholders.js';

const tier = (g) => (COMPANIES[g.company] || COMPANIES.small).hidden || 0;

/** The hidden consequences of an item that are in play at this company. */
export function cardsOn(g, item) {
  return (item.def.hidden || []).filter((h) => h.tier <= tier(g) && (!h.by || g.stakeholders?.[h.by]));
}

/** The tells to show on a request. */
export function tellsFor(g, item) {
  return [...new Set(cardsOn(g, item).map((h) => h.tell))];
}

export const hidden = {
  id: 'hidden',
  init: (g) => ({ ...g, planted: [], flipped: [] }),
  sprintStart(g) {
    const item = current(g);
    const by = new Set(cardsOn(g, item).map((h) => h.by).filter(Boolean));
    if (!by.size || !g.stakeholders) return g;
    const st = Object.fromEntries(Object.entries(g.stakeholders).map(([id, s]) => [id, { ...s, watching: by.has(id) }]));
    return { ...g, stakeholders: st };
  },
  applied(g, item, fixId) {
    const key = `${item.id}:${fixId}`;
    const waived = g.waived?.sprint === g.sprint && g.waived.itemId === item.id;
    const cards = cardsOn(g, item).filter((h) => h.fix === fixId && !(h.by && (g.settled?.[key] || waived)));
    if (!cards.length) return g;
    return { ...g, planted: [...g.planted, ...cards.map((h) => ({ ...h, itemId: item.id, at: g.sprint, flips: g.sprint + h.in }))] };
  },
  shipped(g) {
    let out = g;
    const due = out.planted.filter((p) => p.flips <= out.sprint && !p.done);
    for (const p of due) {
      const item = out.items.find((i) => i.id === p.itemId);
      if (!item) { out = { ...out, planted: out.planted.map((x) => (x === p ? { ...x, done: true } : x)) }; continue; }
      if (p.revert) out = removeFix(out, item.id, p.fix);
      if (p.by) out = hurt(out, p.by, p.theirs || 0, p.text);
      out = spendGoodwill(out, p.yours || 0, p.text);
      out = { ...out, planted: out.planted.map((x) => (x === p ? { ...x, done: true } : x)), flipped: [...out.flipped, p] };
    }
    return out;
  },
  review(g, r) {
    if (g.flipped?.length) r.lines.push({ title: 'What came back', items: g.flipped.map((p) => `${p.text}. The tell: "${p.tell}"`) });
    return r;
  },
};

export { PEOPLE, note };
