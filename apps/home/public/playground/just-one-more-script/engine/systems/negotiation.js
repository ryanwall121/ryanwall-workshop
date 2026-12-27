// Negotiation: a fix that breaks someone's rule is held until you talk to them. Starting costs
// 1 point. You get charisma minus 1 turns (1 to 3); each turn you play one argument. Data beats
// vibes: an argument from your findings that fits what they care about lowers their resistance
// by 2 (3 at charisma 5); one that doesn't fit raises it by 1. Two general arguments are always
// there and lower it by 1, but only at charisma 4 or more.
// Findings from investigating become arguments. Win and the fix ships with no goodwill cost.
// Run out of turns and you choose: drop the fix, or overrule them and pay for it.
import { PEOPLE } from '../stakeholders.js';
import { directiveFor } from '../companies.js';
import { dev } from '../devs.js';
import { applyFix, note } from '../core.js';

export const START_COST = 1;
export const GENERAL = [
  { id: 'faster', text: 'It\'ll make the page faster.', appeals: ['any'] },
  { id: 'trust', text: 'Trust me, I\'ve seen this before.', appeals: ['any'] },
];

const key = (itemId, fixId) => `${itemId}:${fixId}`;

/**
 * The arguments the player holds for this negotiation: the two general ones, plus what
 * investigating this problem turned up. Findings about other requests stay out of it.
 */
export function cardsFor(g) {
  const n = g.negotiation;
  const found = (g.findings || []).map((f, i) => ({ ...f, i }))
    .filter((f) => f.appeals?.length && f.itemId === n.itemId)
    .map((f) => ({ id: `f${f.i}`, text: f.text, appeals: f.appeals, data: true }));
  return [...GENERAL, ...found].filter((c) => !n.used.includes(c.id));
}

/** What a card does to their resistance: negative helps. */
export function effectOf(g, card) {
  const n = g.negotiation;
  const cares = PEOPLE[n.by].cares;
  if (card.appeals.includes('any')) return dev(g).charisma >= 4 ? -1 : 0;
  // Charisma 5 makes any fitting card land harder; coding 5 does the same for findings.
  if (card.appeals.includes(cares)) return dev(g).charisma >= 5 || (card.data && dev(g).coding >= 5) ? -3 : -2;
  return 1;
}

export const negotiation = {
  id: 'negotiation',
  init: (g) => ({ ...g, settled: {}, negotiation: null }),
  check(g, item, fixId) {
    const d = directiveFor(g, item, fixId);
    if (!d || g.settled?.[key(item.id, fixId)]) return null;
    if (g.waived?.sprint === g.sprint && g.waived.itemId === item.id) return null;
    if (g.stakeholders?.[d.by]?.goodwill <= 0) return null; // the stakeholders system blocks these
    return { needs: { by: d.by }, why: d.fixed ? `${PEOPLE[d.by].name} won't move on this one. Negotiate to overrule` : `${PEOPLE[d.by].name} objects. Negotiate first (1 point)` };
  },
  perform(g, a) {
    if (a.type === 'negotiate') return start(g, a);
    if (!g.negotiation) return null;
    if (a.type === 'argue') return argue(g, a.cardId);
    if (a.type === 'overrule') return settle(g, false);
    if (a.type === 'drop') return note({ ...g, phase: 'sprint', negotiation: null }, `Dropped the fix after talking to ${PEOPLE[g.negotiation.by].name}`);
    return null;
  },
  negotiationOptions(g) {
    const n = g.negotiation;
    if (!n) return [];
    if (n.result === 'lost') return [{ type: 'overrule', ok: true, cost: 0, label: 'Overrule them' }, { type: 'drop', ok: true, cost: 0, label: 'Drop the fix' }];
    return [...cardsFor(g).map((c) => ({ type: 'argue', cardId: c.id, ok: true, cost: 0, label: c.text })), { type: 'drop', ok: true, cost: 0, label: 'Drop it' }];
  },
};

function start(g, a) {
  const item = g.items.find((i) => i.id === a.itemId);
  const d = item && directiveFor(g, item, a.fixId);
  if (!d || g.phase !== 'sprint' || g.settled[key(item.id, a.fixId)]) return g;
  if (g.points < START_COST) return g;
  const resistance = d.fixed ? Infinity : d.resistance;
  const turns = Math.max(1, Math.min(3, dev(g).charisma - 1));
  return {
    ...g, phase: 'negotiation', points: g.points - START_COST,
    negotiation: { itemId: item.id, fixId: a.fixId, by: d.by, resistance, start: resistance, turns, used: [], said: [], result: d.fixed ? 'lost' : null },
  };
}

function argue(g, cardId) {
  const n = g.negotiation;
  if (n.result) return g;
  const card = cardsFor(g).find((c) => c.id === cardId);
  if (!card) return g;
  const change = effectOf(g, card);
  const resistance = Math.max(0, n.resistance + change);
  const turns = n.turns - 1;
  const said = [...n.said, { text: card.text, change }];
  const next = { ...g, negotiation: { ...n, resistance, turns, used: [...n.used, card.id], said } };
  if (resistance <= 0) return settle({ ...next, negotiation: { ...next.negotiation, result: 'won' } }, true);
  if (turns <= 0) return { ...next, negotiation: { ...next.negotiation, result: 'lost' } };
  return next;
}

/** Ends the negotiation. Won: the fix ships with their blessing. Lost and overruled: it ships anyway. */
function settle(g, won) {
  const n = g.negotiation;
  const name = PEOPLE[n.by].name;
  let out = { ...g, phase: 'sprint', negotiation: null };
  if (won) out = { ...out, settled: { ...out.settled, [key(n.itemId, n.fixId)]: true } };
  const before = out;
  out = applyFix(out, n.itemId, n.fixId, { force: true });
  if (out === before) return note(out, `${name} agreed, but there weren't enough points left to make the change`);
  return note(out, won ? `${name} agreed` : `Overruled ${name}`);
}
