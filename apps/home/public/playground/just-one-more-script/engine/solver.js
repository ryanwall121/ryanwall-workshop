// Two automatic players, for fairness checks and balance numbers.
//
// strong:   tries every option, looks one step further, keeps the best. It sees the dice, so it
//           doubles as the "is there a way through" check before a quarter is dealt.
// careless: picks a reasonable-looking fix at random, rarely investigates, and settles any
//           argument by flipping a coin. Most people play like this at first, which makes it the
//           player the win rate targets are set for.
import { options, act, measure, nextSprint, won, review, describesItem } from './core.js';
import { rate, LINES } from './vitals.js';
import { FIXES } from './fixes.js';
import { next as nextRandom } from './rng.js';

/** Lower is better: failing vitals first, then amber ones, then goodwill and debt. */
export function score(g) {
  const m = measure(g.items);
  let s = 0;
  for (const v of Object.values(m)) {
    for (const k of Object.keys(LINES)) {
      const r = rate(k, v[k]);
      const w = k === 'weight' ? 0.1 : 1;
      s += (r === 'poor' ? 1000 : r === 'needs-improvement' ? 100 : 0) * w;
    }
    s += v.LCP / 1000 + v.INP / 100 + v.CLS * 10 + v.weight / 10000;
  }
  s -= g.goodwill * 3;
  // Spent fixes are gone for that page, so a good player doesn't use two where one does.
  if (g.spent) for (const list of Object.values(g.spent)) s += list.length * 2;
  s += (g.debt || 0) * 15;
  if (g.stakeholders) for (const st of Object.values(g.stakeholders)) s -= st.goodwill * 4;
  if (g.phase === 'review') s += won(g) ? -5000 : 5000;
  return s;
}

const moves = (g) => options(g).filter((o) => o.ok && o.type !== 'ship');

/** The strong player's next move in this sprint, or null to ship. */
export function bestMove(g) {
  const base = score(g);
  let best = null, bestScore = base - 0.001;
  for (const o of moves(g)) {
    const a = act(g, o);
    if (a === g) continue;
    let s = score(a);
    for (const o2 of moves(a).slice(0, 40)) {
      const b = act(a, o2);
      if (b !== a) s = Math.min(s, score(b));
    }
    if (s < bestScore) { bestScore = s; best = o; }
  }
  return best;
}

/** Plays one sprint with the strong player and ships it. Moves made go into log, if given. */
export function playSprint(g, log) {
  let x = g;
  for (let i = 0; i < 30 && (x.phase === 'sprint' || x.phase === 'negotiation'); i++) {
    const m = bestMove(x);
    if (!m) break;
    const y = act(x, m);
    if (y === x) break;
    log?.push(m);
    x = y;
  }
  return x.phase === 'sprint' ? act(x, { type: 'ship' }) : x;
}

/** Plays a whole quarter with the strong player. With record, also returns the moves per sprint. */
export function playStrong(g, { record = false } = {}) {
  let x = g;
  const sprints = [];
  while (x.phase !== 'review') {
    if (x.phase === 'result') { x = nextSprint(x); continue; }
    const log = [];
    x = playSprint(x, log);
    sprints.push(log);
  }
  return record ? { game: x, sprints } : x;
}

/** Plays a whole quarter like a careless player, using its own seed for its choices. */
export function playCareless(g, seed = 1) {
  let x = g, r = seed >>> 0;
  const coin = () => { let n; [r, n] = nextRandom(r); return n; };
  while (x.phase !== 'review') {
    if (x.phase === 'result') { x = nextSprint(x); continue; }
    if (x.phase === 'negotiation') {
      const opts = options(x).filter((o) => o.ok);
      x = act(x, opts[Math.floor(coin() * opts.length)]);
      continue;
    }
    // Now and then they look into the new request first (a quarter of the time).
    const look = options(x).find((o) => o.type === 'investigate' && o.ok && o.itemId === x.deck[x.sprint]);
    if (look && !x.looked?.[x.sprint] && coin() < 0.25) { x = { ...act(x, look), looked: { ...(x.looked || {}), [x.sprint]: true } }; continue; }
    if (look) x = { ...x, looked: { ...(x.looked || {}), [x.sprint]: true } };
    // A careless player looks at the meters, not the cause: any fix whose hint names a metric
    // that isn't green on that fix's page looks reasonable.
    const m = measure(x.items);
    const sore = (page) => Object.keys(LINES).filter((k) => rate(k, m[page][k]) !== 'good').map((k) => (k === 'weight' ? 'weight' : k));
    const looksRight = (o) => {
      const item = x.items.find((i) => i.id === o.itemId);
      const fix = FIXES[o.fixId];
      // When the full description shows, even a careless player skips a fix that says it does nothing.
      if ((fix.fake || fix.trap?.(item.s)) && describesItem(x, item)) return false;
      return sore(item.page).some((k) => fix.hint.includes(k));
    };
    const all = options(x).filter((o) => o.type === 'fix' && o.fixId !== 'pushBack' && o.fixId !== 'removeVendor' && looksRight(o));
    const pool = [
      ...all.filter((o) => o.ok),
      ...all.filter((o) => o.needs && o.cost + 1 <= x.points).map((h) => ({ type: 'negotiate', itemId: h.itemId, fixId: h.fixId })),
    ];
    if (!pool.length || coin() < 0.15) { x = act(x, { type: 'ship' }); continue; }
    // Red gets their attention first; otherwise they mostly look at the new request.
    const red = pool.filter((o) => {
      const item = x.items.find((i) => i.id === o.itemId);
      const hint = FIXES[o.fixId]?.hint || '';
      return ['LCP', 'CLS', 'INP'].some((k) => rate(k, m[item.page][k]) === 'poor' && hint.includes(k));
    });
    const fresh = pool.filter((o) => o.itemId === x.deck[x.sprint]);
    const from = red.length && coin() < 0.4 ? red : fresh.length && coin() < 0.7 ? fresh : pool;
    const y = act(x, from[Math.floor(coin() * from.length)]);
    x = y === x ? act(x, { type: 'ship' }) : y;
  }
  return x;
}

/** Win rate of a player over many quarters made by make(seed). */
export function winRate(make, player, runs = 200) {
  let wins = 0;
  const causes = { vitals: 0, goodwill: 0, time: 0 };
  for (let i = 1; i <= runs; i++) {
    const end = player === 'strong' ? playStrong(make(i)) : playCareless(make(i), i * 7919);
    if (won(end)) wins++; else causes[review(end).cause || 'vitals']++;
  }
  return { rate: wins / runs, causes };
}
