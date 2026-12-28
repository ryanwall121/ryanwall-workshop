// The vitals math: how a page's items add up to LCP, CLS, INP and page weight.
// Simplified on purpose, but every effect points the way it does in a real browser on a
// mid-range phone over 4G (Lighthouse's "slow 4G": 1.6 Mbps, so 5 ms per kilobyte).

export const NET = { msPerKb: 5, render: 100, lazyHeroPenalty: 700 };

/** Google's "good" and "poor" lines. Page weight isn't a Core Web Vital; its lines are this game's. */
export const LINES = { LCP: [2500, 4000], CLS: [0.1, 0.25], INP: [200, 500], weight: [1600, 3000] };
export const VITALS = ['LCP', 'CLS', 'INP'];

/** The pages of the site. Each request lands on one of them. */
export const PAGES = {
  home: { label: 'Homepage', short: 'Home' },
  donate: { label: 'Donate page', short: 'Donate' },
};

/** The numbers every item can carry. */
export const BLANK = { scriptKb: 0, imgKb: 0, eagerKb: 0, hero: null, discovery: 0, ttfb: 0, blockingMs: 0, lcpDelay: 0, shift: 0, mainThread: 0, inp: 0 };

/** One page's numbers, from the items on it that are still live. */
export function measurePage(items, page) {
  const live = items.filter((i) => i.page === page && !i.s.removed).map((i) => i.s);
  const sum = (k) => live.reduce((t, s) => t + (s[k] || 0), 0);
  const owner = [...live].reverse().find((s) => s.hero != null);
  const lcp = sum('ttfb') + sum('blockingMs') + sum('discovery') + (owner?.hero ?? 0) * NET.msPerKb
    + sum('eagerKb') * NET.msPerKb / 2 + (owner?.lazyHero ? NET.lazyHeroPenalty : 0)
    + Math.max(0, ...live.map((s) => s.lcpDelay || 0)) + NET.render;
  return {
    LCP: Math.round(lcp),
    CLS: Math.round(Math.max(0, sum('shift')) * 100) / 100,
    INP: Math.round(70 + sum('inp') + 0.2 * sum('mainThread')),
    weight: Math.round(sum('scriptKb') + sum('imgKb')),
  };
}

/** Every page's numbers. */
export function measure(items) {
  return Object.fromEntries(Object.keys(PAGES).map((p) => [p, measurePage(items, p)]));
}

/** good, needs-improvement or poor, the way Google words it. */
export function rate(metric, value) {
  const [good, poor] = LINES[metric];
  return value <= good ? 'good' : value <= poor ? 'needs-improvement' : 'poor';
}

/** The vitals that are failing on any page, as "home LCP" style labels. */
export function redVitals(m) {
  const out = [];
  for (const [page, v] of Object.entries(m)) for (const k of VITALS) if (rate(k, v[k]) === 'poor') out.push(`${PAGES[page].short} ${k}`);
  return out;
}

/** True when every vital and the weight are good on every page. */
export function allGreen(m) {
  return Object.values(m).every((v) => Object.keys(LINES).every((k) => rate(k, v[k]) === 'good'));
}
