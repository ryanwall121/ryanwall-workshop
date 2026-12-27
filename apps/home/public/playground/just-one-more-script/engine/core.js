// The game's core loop, with no DOM: a quarter of sprints, one request per sprint, fixes that
// cost points, ship, repeat, then a review. Everything else plugs in through the systems in
// systems/, each behind its own switch in features.js. A system can add state (init), change a
// sprint's points, offer more fixes on an item, change what a fix costs, block or hold a fix,
// add actions of its own, react to a fix or a ship, and add lines to the review.
import { measure, redVitals, allGreen, rate, VITALS, PAGES } from './vitals.js';
import { FIXES } from './fixes.js';
import { BASES, byId, CLASSIC } from './requests.js';
import { featureSet } from './features.js';
import { SYSTEMS } from './systems/index.js';

export const START_GOODWILL = 100;
export const RED_SHIP_COST = 10;

const active = (g) => SYSTEMS.filter((s) => g.features[s.id]);
const reduce = (g, hook, ...args) => active(g).reduce((acc, s) => (s[hook] ? s[hook](acc, ...args) ?? acc : acc), g);

/** A new quarter. opts: features (overrides), company, dev, seed. */
export function newGame(opts = {}) {
  const features = featureSet(opts.features);
  let g = {
    features,
    company: features.companies ? opts.company || 'small' : 'small',
    dev: opts.dev || 'average',
    seed: opts.seed ?? 1,
    dealTry: opts.dealTry || 0,
    daily: !!opts.daily,
    rng: (opts.seed ?? 1) >>> 0,
    deck: opts.deckIds ? [...opts.deckIds] : [...CLASSIC],  // deckIds: a set deal, for tests
    fixedDeck: !!opts.deckIds,
    sprint: -1,
    phase: 'sprint',
    points: 0,
    goodwill: START_GOODWILL,
    items: BASES.map((b) => itemFrom(b)),
    ledger: [],     // what cost what, for the review
    events: [],     // what happened this sprint, for the result screen
    history: [],    // one entry per shipped sprint
    ended: null,
  };
  g = reduce(g, 'init');
  return startSprint(g);
}

function itemFrom(def) {
  return { id: def.id, page: def.page, def, s: { ...def.start }, applied: [] };
}

/** How many sprints this quarter has. */
export const sprintsIn = (g) => g.sprints ?? g.deck.length;

/** The request on the table this sprint. */
export const current = (g) => g.items.find((i) => i.id === g.deck[g.sprint]);

function startSprint(g) {
  const sprint = g.sprint + 1;
  const req = byId[g.deck[sprint]];
  let next = { ...g, sprint, phase: 'sprint', events: [], negotiation: null, items: [...g.items, itemFrom(req)] };
  next = { ...next, points: basePoints(next) };
  next = reduce(next, 'sprintStart');
  return next;
}

function basePoints(g) {
  const p = g.features.sprintPoints ? 7 : 2;
  return active(g).reduce((acc, s) => (s.points ? s.points(g, acc) : acc), p);
}

/** The fixes that could be used on an item, before costs and checks. */
function fixIdsFor(g, item) {
  if (item.s.removed) return [];
  const extra = active(g).flatMap((s) => (s.offers ? s.offers(g, item) : []));
  const hidden = new Set(active(g).flatMap((s) => (s.hides ? s.hides(g, item) : [])));
  return [...new Set([...item.def.fixes, ...extra])].filter((f) => !item.applied.includes(f) && FIXES[f] && !hidden.has(f));
}

/** Whether the player sees full fix descriptions right now, or only the hints. */
export function describes(g) {
  return active(g).reduce((d, s) => (s.describes ? s.describes(g, d) : d), true);
}

/** Whether this item's fixes show full descriptions (investigating an item reveals them). */
export function describesItem(g, item) {
  return active(g).reduce((d, s) => (s.describesItem ? s.describesItem(g, item, d) : d), describes(g));
}

/** What a fix costs right now, in sprint points. */
export function costOf(g, item, fixId) {
  if (!g.features.sprintPoints) return 1;
  return Math.max(0, active(g).reduce((c, s) => (s.cost ? s.cost(g, item, fixId, c) : c), FIXES[fixId].cost));
}

/**
 * Everything the player can do right now. Each option says what it costs and whether it's
 * allowed, and why not. Systems can hold a fix (needs: a negotiation, say) or block it.
 */
export function options(g) {
  if (g.phase === 'negotiation') return active(g).flatMap((s) => s.negotiationOptions?.(g) || []);
  if (g.phase !== 'sprint') return [];
  const out = [];
  for (const item of g.items) {
    for (const fixId of fixIdsFor(g, item)) {
      const cost = costOf(g, item, fixId);
      let check = null;
      for (const s of active(g)) { check = s.check?.(g, item, fixId) || null; if (check) break; }
      const hold = check && !check.warn;
      const ok = !hold && cost <= g.points;
      out.push({ type: 'fix', itemId: item.id, fixId, cost, ok, blocked: check?.blocked, needs: check?.needs, warn: check?.warn, why: check?.why || (cost > g.points ? 'Not enough points' : '') });
    }
  }
  for (const s of active(g)) if (s.actions) out.push(...s.actions(g));
  out.push({ type: 'ship', cost: 0, ok: true });
  return out;
}

/** Does one thing. Returns the game unchanged when the action isn't allowed. */
export function act(g, action) {
  if (action.type === 'ship') return g.phase === 'sprint' ? ship(g) : g;
  if (action.type === 'fix') return applyFix(g, action.itemId, action.fixId);
  for (const s of active(g)) {
    const r = s.perform?.(g, action);
    if (r) return r;
  }
  return g;
}

/** Applies a fix if it's allowed. force skips the systems' checks (used once a hold is settled). */
export function applyFix(g, itemId, fixId, { force = false, free = false } = {}) {
  if (g.phase !== 'sprint') return g;
  const opt = options(g).find((o) => o.type === 'fix' && o.itemId === itemId && o.fixId === fixId);
  if (!opt || (!force && !opt.ok) || (!free && opt.cost > g.points)) return g;
  const item = g.items.find((i) => i.id === itemId);
  const fix = FIXES[fixId];
  const next = { ...item, s: fix.apply(item.s), applied: [...item.applied, fixId] };
  let out = { ...g, points: g.points - (free ? 0 : opt.cost), items: g.items.map((i) => (i === item ? next : i)) };
  if (fixId === 'pushBack') out = spendGoodwill(out, item.def.pushCost || 30, `Pushed back on the ${item.def.label.toLowerCase()}`);
  out = reduce(out, 'applied', next, fixId);
  return out;
}

/**
 * Takes a fix back out of an item: its numbers are worked out again from the request as asked,
 * with every other fix still on it. The fix can be used again on that page.
 */
export function removeFix(g, itemId, fixId) {
  const item = g.items.find((i) => i.id === itemId);
  if (!item || !item.applied.includes(fixId)) return g;
  const applied = item.applied.filter((f) => f !== fixId);
  const s = applied.reduce((acc, f) => FIXES[f].apply(acc), { ...item.def.start });
  const spent = g.spent ? { ...g.spent, [item.page]: (g.spent[item.page] || []).filter((f) => f !== fixId) } : g.spent;
  return { ...g, spent, items: g.items.map((i) => (i === item ? { ...i, s, applied } : i)) };
}

/** Takes goodwill and writes down why, for the review. */
export function spendGoodwill(g, amount, why) {
  if (!amount) return g;
  return { ...g, goodwill: g.goodwill - amount, ledger: [...g.ledger, { sprint: g.sprint, goodwill: -amount, why }], events: [...g.events, `${why}: ${amount > 0 ? '-' : '+'}${Math.abs(amount)} goodwill`] };
}

/** Adds a line to this sprint's events. */
export const note = (g, text) => ({ ...g, events: [...g.events, text] });

/** Ships the sprint. */
export function ship(g) {
  if (g.phase !== 'sprint') return g;
  const lab = measure(g.items);
  const red = redVitals(lab);
  let out = { ...g, history: [...g.history, { sprint: g.sprint, request: g.deck[g.sprint], lab, red, green: allGreen(lab), left: g.points }] };
  // Shipping a failing page costs goodwill: someone upstairs sees it in Search Console.
  if (red.length) out = spendGoodwill(out, RED_SHIP_COST, `Shipped with ${red.join(' and ')} failing`);
  out = reduce(out, 'shipped');
  if (out.goodwill <= 0) return endQuarter(out, 'goodwill');
  if (out.sprint >= sprintsIn(out) - 1) return endQuarter(out);
  return { ...out, phase: 'result' };
}

/** From a sprint's result to the next sprint. */
export function nextSprint(g) {
  return g.phase === 'result' ? startSprint(g) : g;
}

function endQuarter(g, early) {
  return { ...g, phase: 'review', ended: early || 'done' };
}

/** What the review grades the vitals on. The time system swaps this for lagging field data. */
export function graded(g) {
  return active(g).reduce((m, s) => (s.graded ? s.graded(g, m) : m), measure(g.items));
}

/**
 * The quarter review: a grade, the reasons, and what cost the most.
 * Score: vitals 0 to 2 plus goodwill 0 to 2, plus or minus what systems add. Failing sprints
 * already cost goodwill when they shipped, so they aren't counted twice here.
 */
export function review(g) {
  const m = graded(g);
  const ratings = Object.values(m).flatMap((v) => VITALS.map((k) => rate(k, v[k])));
  const vitals = ratings.includes('poor') ? 0 : ratings.every((r) => r === 'good') ? 2 : 1;
  const goodwill = g.goodwill >= 50 ? 2 : g.goodwill >= 20 ? 1 : 0;
  const redSprints = g.history.filter((h) => h.red.length).length;
  let r = {
    vitals, goodwill, redSprints, extra: [], lines: [], score: 0, grade: 'reorganized', cause: null,
    measured: m, costs: [...g.ledger].sort((a, b) => (a.goodwill || -20) - (b.goodwill || -20)).slice(0, 3),
  };
  r = active(g).reduce((acc, s) => (s.review ? s.review(g, acc) : acc), r);
  r.score = vitals + goodwill + r.extra.reduce((t, e) => t + e.points, 0);
  if (g.ended === 'goodwill') { r.grade = 'reorganized'; r.cause = 'goodwill'; return r; }
  r.grade = vitals === 2 && r.score >= 4 ? 'promoted' : vitals >= 1 && r.score >= 2 ? 'kept' : 'reorganized';
  if (r.grade === 'reorganized') {
    // A loss counts as time when the lab numbers would have passed but the field hadn't caught up.
    const labVitals = Object.values(measure(g.items)).flatMap((v) => VITALS.map((k) => rate(k, v[k])));
    const lateOnly = r.late && vitals === 0 && !labVitals.includes('poor');
    r.cause = r.cause || (lateOnly ? 'time' : vitals === 0 ? 'vitals' : goodwill === 0 ? 'goodwill' : 'vitals');
  }
  return r;
}

export const won = (g) => g.phase === 'review' && review(g).grade !== 'reorganized';

/** One line to paste somewhere. */
export function resultLine(g) {
  const r = review(g);
  const grade = { promoted: 'promoted', kept: 'kept on', reorganized: 'reorganized' }[r.grade];
  const why = r.cause === 'goodwill' ? 'ran out of goodwill' : r.cause === 'time' ? 'fixes landed too late to count' : r.vitals === 2 ? 'every vital green' : r.vitals === 1 ? 'nothing failing' : 'vitals failing';
  const day = g.daily ? ` on the daily quarter for ${String(g.seed).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')}` : '';
  return `Just One More Script${day}: ${grade} after ${g.history.length} sprints, ${why}, ${Math.max(0, g.goodwill)} goodwill left.`;
}

export { measure, PAGES };
