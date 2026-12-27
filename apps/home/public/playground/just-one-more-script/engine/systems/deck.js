// The request deck: 30 requests, 8 to 12 dealt a quarter by company. The deal ramps: the first
// three sprints draw easy requests, the last three draw medium and hard ones, the middle mixes
// (mid and enterprise draw more of it from the harder ones: `mix` in companies.js).
// A rare hard card (the page builder homepage, the single-page app) can land from sprint 5 on,
// at the company's odds. The solver plays every deal before the player sees it and deals again
// if it can't find a way through (solver.js, dealQuarter). Off: the first version's eight, in order.
import { REQUESTS } from '../requests.js';
import { COMPANIES } from '../companies.js';
import { shuffle, next } from '../rng.js';

const pool = (test) => REQUESTS.filter((r) => !r.hard && test(r.level)).map((r) => r.id);
export const HARD = REQUESTS.filter((r) => r.hard).map((r) => r.id);

/** Deals a quarter of n requests from a seed. Returns the request ids in order. */
export function deal(n, seed, hardOdds = 0, mix = 0) {
  let s = seed >>> 0;
  const draw = () => { let r; [s, r] = next(s); return r; };
  const mixed = (list) => { const [out, after] = shuffle(list, s); s = after; return out; };
  const easy = mixed(pool((l) => l === 1));
  const late = mixed(pool((l) => l >= 2));
  const out = easy.slice(0, 3);
  const end = late.slice(0, 3);
  // Bigger companies draw more of the middle from the medium and hard requests.
  const middle = late.slice(3, 3 + Math.round((n - 6) * mix));
  const rest = mixed(pool(() => true).filter((id) => !out.includes(id) && !end.includes(id) && !middle.includes(id)));
  out.push(...mixed([...middle, ...rest.slice(0, n - 6 - middle.length)]), ...end);
  if (draw() < hardOdds && n > 5) out[4 + Math.floor(draw() * (n - 5))] = HARD[Math.floor(draw() * HARD.length)];
  return out;
}

export const deck = {
  id: 'deck',
  init(g) {
    if (g.fixedDeck) return { ...g, sprints: g.deck.length };
    const c = COMPANIES[g.company] || COMPANIES.small;
    const n = c.sprints;
    const ids = deal(n, (g.seed ^ Math.imul(g.dealTry || 0, 0x9e3779b1)) >>> 0, c.hardOdds, c.mix || 0);
    return { ...g, deck: ids, sprints: n };
  },
};
