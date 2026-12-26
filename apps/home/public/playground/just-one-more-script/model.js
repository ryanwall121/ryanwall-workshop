// Just One More Script: the game's rules and math, with no DOM, so the tests can play it.
//
// The page is a list of items: the page itself, plus one item per request that was shipped.
// Each item carries what it costs the page (bytes, render-blocking time, layout shift, main
// thread work...). Fixes change an item's numbers. The three Core Web Vitals and the page weight
// come from adding the items up with simplified versions of how a browser loads a page on a
// mid-range phone over 4G. Simplified, but every effect points the way it does in real life.

/** Network and device. 1.6 Mbps is the "slow 4G" Lighthouse uses: 5 ms per kilobyte. */
export const NET = { ttfb: 600, msPerKb: 5, render: 100, lazyHeroPenalty: 700 };

/** Google's "good" and "poor" lines. Page weight isn't a Core Web Vital; its lines are this game's. */
export const LINES = {
  LCP: [2500, 4000],
  CLS: [0.1, 0.25],
  INP: [200, 500],
  weight: [1600, 3000],
};

export const FIXES_PER_ROUND = 2;
export const START_GOODWILL = 100;
export const GREEN_ROUND_BONUS = 5;

/**
 * The fixes. Each one is a function from an item's numbers to new numbers. Items list which
 * fixes make sense for them, and can override the note and the goodwill cost.
 */
export const FIXES = {
  preload: {
    name: 'Preload the hero image',
    helps: 'LCP',
    catch: 'Only helps the image that ends up largest.',
    apply: (s) => ({ ...s, discovery: 0 }),
  },
  lazy: {
    name: 'Lazy-load the images',
    helps: 'Weight, LCP',
    catch: 'Hurts LCP if the image is the hero.',
    apply: (s) => (s.eagerKb
      ? { ...s, imgKb: s.imgKb - s.eagerKb, eagerKb: 0 }
      : { ...s, lazyHero: true }),
  },
  reserve: {
    name: 'Reserve its space',
    helps: 'CLS',
    catch: 'None. Set a width and height and move on.',
    apply: (s) => ({ ...s, shift: s.reserveTo ?? 0 }),
  },
  defer: {
    name: 'Defer the script',
    helps: 'LCP',
    catch: 'Anything that needed it early now runs late.',
    apply: (s) => ({ ...s, blockingMs: 0, ...(s.deferShift ? { lcpDelay: 0, shift: s.shift + s.deferShift } : {}) }),
  },
  compress: {
    name: 'Resize and compress',
    helps: 'Weight, LCP',
    catch: 'Someone will say it looks soft.',
    apply: (s) => {
      const r = s.compressTo ?? 0.375;
      return { ...s, imgKb: Math.round(s.imgKb * r), eagerKb: Math.round(s.eagerKb * r), hero: s.hero == null ? null : Math.round(s.hero * r) };
    },
  },
  later: {
    name: 'Load it after the first interaction',
    helps: 'INP',
    catch: 'Whoever owns it loses some early data.',
    apply: (s) => ({ ...s, mainThread: 0, inp: Math.min(s.inp, 20) }),
  },
  facade: {
    name: 'Click to load',
    helps: 'Weight, INP',
    catch: 'Visitors click once more to start it.',
    apply: (s) => ({ ...s, scriptKb: 30, imgKb: 0, eagerKb: 0, mainThread: 0, inp: 0 }),
  },
  edge: {
    name: 'Decide it on the server',
    helps: 'LCP, CLS',
    catch: 'Engineering time. Costs goodwill.',
    apply: (s) => ({ ...s, lcpDelay: 0, shift: 0, mainThread: 0, scriptKb: 0 }),
  },
  split: {
    name: 'Split the long task',
    helps: 'INP',
    catch: 'Takes a fix you could have used elsewhere.',
    apply: (s) => ({ ...s, inp: Math.round(s.inp * 0.25), mainThread: Math.round(s.mainThread * 0.5) }),
  },
  pushBack: {
    name: 'Push back',
    helps: 'every meter',
    catch: 'Costs goodwill. Run out and the game ends.',
    apply: (s) => ({ ...s, removed: true }),
  },
};

const blank = { scriptKb: 0, imgKb: 0, eagerKb: 0, hero: null, discovery: 0, blockingMs: 0, lcpDelay: 0, shift: 0, mainThread: 0, inp: 0 };

/** The page before anyone asks for anything. */
export const PAGE = {
  id: 'page', label: 'The page', short: 'Page',
  start: { ...blank, scriptKb: 280, imgKb: 120, hero: 120, discovery: 300, mainThread: 60 },
  fixes: ['preload'],
};

/**
 * The requests, in the order they arrive. The organization and the people are made up.
 * costs: goodwill each fix spends on this item (push back always costs pushCost).
 */
export const REQUESTS = [
  {
    id: 'carousel', from: 'Marketing', short: 'Carousel', label: 'Hero carousel',
    ask: 'Five slides in the hero, auto-advancing. The homepage needs more energy.',
    why: 'Every department wants to be on the homepage. Five slides means five departments are happy.',
    start: { ...blank, scriptKb: 90, imgKb: 1200, eagerKb: 960, hero: 240, mainThread: 120, inp: 40, shift: 0.09 },
    fixes: ['lazy', 'compress', 'reserve', 'split'],
    pushCost: 35,
  },
  {
    id: 'cookies', from: 'Legal', short: 'Cookies', label: 'Cookie banner',
    ask: 'A cookie banner, loaded first thing in the head, pushing the page down so nobody misses it.',
    why: 'It has to show before any tracking runs. That part is real.',
    start: { ...blank, scriptKb: 40, blockingMs: 400, shift: 0.12 },
    fixes: ['defer', 'reserve'],
    notes: { defer: 'Legal asked if it still shows before tracking runs. It does.', reserve: 'It sits over the bottom of the page now, so nothing moves.' },
    pushCost: 60,
  },
  {
    id: 'popup', from: 'Fundraising', short: 'Pop-up', label: 'Donation pop-up',
    ask: 'A donation pop-up after three seconds. Year-end giving is 30% of the budget.',
    why: 'The number is real. The pop-up builds its whole form in one go when it opens.',
    start: { ...blank, scriptKb: 30, mainThread: 80, inp: 130 },
    fixes: ['split'],
    pushCost: 40,
  },
  {
    id: 'pixels', from: 'Analytics', short: 'Pixels', label: 'Three tracking pixels',
    ask: 'Three new tracking pixels. Two of them do the same thing, but different vendors.',
    why: 'Each vendor\'s dashboard only counts its own pixel.',
    start: { ...blank, scriptKb: 210, mainThread: 250, inp: 60 },
    fixes: ['later', 'split'],
    costs: { later: 10 },
    notes: { later: 'Analytics says the first second of data was the important second.' },
    pushCost: 30,
  },
  {
    id: 'photo', from: 'Content', short: 'Photo', label: 'New hero photo',
    ask: 'A new hero photo, straight from the photographer. It\'s 6 MB, which means it\'s good.',
    why: 'It is a good photo.',
    start: { ...blank, imgKb: 6000, hero: 6000, compressTo: 0.025 },
    fixes: ['compress', 'lazy'],
    costs: { compress: 5 },
    notes: { compress: 'Content says it looks soft. It doesn\'t.', lazy: 'The hero now waits to be scrolled into view. It is already in view.' },
    pushCost: 25,
  },
  {
    id: 'headline', from: 'Personalization', short: 'Headline', label: 'Personalized headline',
    ask: 'Swap the headline for one that matches each visitor, once the page has loaded.',
    why: 'Returning donors see "Welcome back." Everyone else sees the old headline jump.',
    start: { ...blank, scriptKb: 50, lcpDelay: 900, shift: 0.14, mainThread: 60, reserveTo: 0.03 },
    fixes: ['edge', 'reserve'],
    costs: { edge: 15 },
    notes: { edge: 'Two sprints, allegedly.', reserve: 'Headlines differ in length, so a little still moves.' },
    pushCost: 30,
  },
  {
    id: 'abtest', from: 'Optimization', short: 'A/B test', label: 'A/B test',
    ask: 'An A/B test on the button color. The page stays hidden until the test decides.',
    why: 'Hiding the page stops the flicker. It also stops the page.',
    start: { ...blank, scriptKb: 70, lcpDelay: 1500, mainThread: 40, deferShift: 0.08 },
    fixes: ['edge', 'defer'],
    costs: { edge: 15 },
    notes: { defer: 'Visitors now watch the button change color. Optimization calls this engagement.' },
    pushCost: 30,
  },
  {
    id: 'video', from: 'Communications', short: 'Video', label: 'Video embed',
    ask: 'The new video, embedded above the fold. It\'s only four minutes.',
    why: 'The player loads its own scripts and a preview image before anyone presses play.',
    start: { ...blank, scriptKb: 800, imgKb: 100, eagerKb: 400, mainThread: 350, inp: 30 },
    fixes: ['facade', 'later'],
    costs: { facade: 5 },
    notes: { facade: 'A picture of the video, with a play button. It loads when pressed.' },
    pushCost: 35,
  },
];

/** A fresh game. */
export function newGame() {
  return {
    round: 0,               // index into REQUESTS of the request on the table
    phase: 'intro',         // intro, round, result, won, lost
    goodwill: START_GOODWILL,
    fixesLeft: FIXES_PER_ROUND,
    items: [itemFrom(PAGE)],
    history: [],            // one entry per shipped round
  };
}

function itemFrom(def) {
  return { id: def.id, def, s: { ...def.start }, applied: [] };
}

/** Starts the next round: the request arrives and lands on the page as it was asked for. */
export function startRound(game) {
  const req = REQUESTS[game.round];
  return { ...game, phase: 'round', fixesLeft: FIXES_PER_ROUND, items: [...game.items, itemFrom(req)] };
}

/** The fixes that can still be used on an item. */
export function fixesFor(item) {
  const ids = [...item.def.fixes, ...(item.id === 'page' ? [] : ['pushBack'])];
  return ids.filter((f) => !item.applied.includes(f) && !item.s.removed);
}

/** Goodwill a fix costs on an item. */
export function costOf(item, fixId) {
  if (fixId === 'pushBack') return item.def.pushCost;
  return item.def.costs?.[fixId] ?? 0;
}

/** What a fix says when applied to this item. */
export function noteFor(item, fixId) {
  if (fixId === 'pushBack') return `${item.def.from} is not thrilled.`;
  return item.def.notes?.[fixId] ?? FIXES[fixId].catch;
}

/** Applies a fix. Returns the game unchanged if the fix can't be used right now. */
export function applyFix(game, itemId, fixId) {
  if (game.phase !== 'round' || game.fixesLeft < 1) return game;
  const item = game.items.find((i) => i.id === itemId);
  if (!item || !fixesFor(item).includes(fixId)) return game;
  const next = { ...item, s: FIXES[fixId].apply(item.s), applied: [...item.applied, fixId] };
  return {
    ...game,
    fixesLeft: game.fixesLeft - 1,
    goodwill: game.goodwill - costOf(item, fixId),
    items: game.items.map((i) => (i === item ? next : i)),
  };
}

/** The page's numbers right now. */
export function measure(items) {
  const live = items.filter((i) => !i.s.removed).map((i) => i.s);
  const sum = (k) => live.reduce((t, s) => t + (s[k] || 0), 0);
  const owner = [...live].reverse().find((s) => s.hero != null);
  const hero = owner?.hero ?? 0;
  const lcp = NET.ttfb + sum('blockingMs') + sum('discovery') + hero * NET.msPerKb
    + sum('eagerKb') * NET.msPerKb / 2 + (owner?.lazyHero ? NET.lazyHeroPenalty : 0)
    + Math.max(0, ...live.map((s) => s.lcpDelay)) + NET.render;
  return {
    LCP: Math.round(lcp),
    CLS: Math.round(sum('shift') * 100) / 100,
    INP: Math.round(70 + sum('inp') + 0.2 * sum('mainThread')),
    weight: Math.round(sum('scriptKb') + sum('imgKb')),
  };
}

/** good, needs-improvement or poor, the way Google words it. */
export function rate(metric, value) {
  const [good, poor] = LINES[metric];
  return value <= good ? 'good' : value <= poor ? 'needs-improvement' : 'poor';
}

/** The Core Web Vitals that went poor. Page weight can't end the game, only cost you sleep. */
export function redVitals(m) {
  return ['LCP', 'CLS', 'INP'].filter((k) => rate(k, m[k]) === 'poor');
}

/** Ships the round: the page goes out as it is. Decides whether the game goes on. */
export function ship(game) {
  if (game.phase !== 'round') return game;
  const m = measure(game.items);
  const red = redVitals(m);
  const allGreen = Object.keys(LINES).every((k) => rate(k, m[k]) === 'good');
  const goodwill = game.goodwill + (allGreen && !red.length ? GREEN_ROUND_BONUS : 0);
  const entry = { request: REQUESTS[game.round].id, metrics: m, red, allGreen, goodwill };
  const history = [...game.history, entry];
  let phase = 'result';
  if (red.length || goodwill <= 0) phase = 'lost';
  else if (game.round === REQUESTS.length - 1) phase = 'won';
  return { ...game, goodwill, history, phase };
}

/** Moves on from a round's result to the next request. */
export function nextRound(game) {
  if (game.phase !== 'result') return game;
  return startRound({ ...game, round: game.round + 1 });
}

/** One line to paste somewhere, for when it went well or memorably badly. */
export function resultLine(game) {
  const shipped = game.history.filter((h) => !h.red.length).length;
  const greens = game.history.filter((h) => h.allGreen).length;
  if (game.phase === 'won') return `Just One More Script: shipped all ${REQUESTS.length} requests, ${greens} of them all green, with ${game.goodwill} goodwill left.`;
  const last = game.history[game.history.length - 1];
  const why = last?.red.length ? `${last.red.join(' and ')} went red` : 'goodwill ran out';
  return `Just One More Script: shipped ${shipped} of ${REQUESTS.length} requests before ${why}.`;
}
