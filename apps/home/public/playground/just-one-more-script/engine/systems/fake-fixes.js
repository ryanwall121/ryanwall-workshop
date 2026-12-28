// Fake fixes: each new request offers one option that sounds right and does little or harm.
// The hint reads like a real fix's hint; only the full description (or investigating) gives it away.
import { FIXES, FAKES } from '../fixes.js';
import { roll } from '../rng.js';

/** Fakes that make sense for this item, so a decoy reads as plausible. */
function plausible(item) {
  const s = item.s;
  return FAKES.filter((f) => {
    if (f === 'asyncAsync') return s.scriptKb > 0 && !s.blockingMs;
    if (f === 'willChange') return s.shift > 0;
    if (f === 'prefetch') return s.inp > 0 || s.mainThread > 0;
    if (f === 'minify' || f === 'spinner' || f === 'preloadFonts') return true;
    return true;
  });
}

export const fakeFixes = {
  id: 'fakeFixes',
  sprintStart(g) {
    const item = g.items[g.items.length - 1];
    if (item.def.base) return g;
    const pool = plausible(item).filter((f) => !item.def.fixes.includes(f));
    const count = g.fakeCount ?? 1;
    let next = g;
    const picks = [];
    for (let i = 0; i < count && pool.length; i++) {
      let n;
      [next, n] = roll(next);
      picks.push(pool.splice(Math.floor(n * pool.length), 1)[0]);
    }
    return { ...next, items: next.items.map((i) => (i === item ? { ...i, fakes: picks } : i)) };
  },
  offers: (g, item) => item.fakes || [],
};

export { FIXES };
