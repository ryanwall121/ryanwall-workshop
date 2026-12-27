// Investigate: one sprint point opens three readouts for an item's page. They're worked out
// from the same numbers as the meters, so they always agree with them. Investigating an item
// also shows the full description of every fix offered on it (which gives fakes away) and
// writes down findings that the negotiation system turns into arguments.
import { measurePage, PAGES } from '../vitals.js';
import { note } from '../core.js';

export const investigate = {
  id: 'investigate',
  init: (g) => ({ ...g, investigated: {}, findings: [], readout: null }),
  sprintStart: (g) => ({ ...g, readout: null }),
  actions(g) {
    return g.items.filter((i) => !i.def.base && !i.s.removed && !g.investigated[i.id])
      .map((i) => ({ type: 'investigate', itemId: i.id, cost: costToLook(g), ok: g.points >= costToLook(g), label: 'Investigate', note: 'See what three tools say about it' }));
  },
  perform(g, a) {
    if (a.type === 'closeReadout') return { ...g, readout: null };
    if (a.type !== 'investigate') return null;
    const item = g.items.find((i) => i.id === a.itemId);
    const cost = costToLook(g);
    if (!item || g.investigated[item.id] || g.points < cost) return g;
    const found = findingsFor(g, item);
    return note({ ...g, points: g.points - cost, investigated: { ...g.investigated, [item.id]: true }, findings: [...g.findings, ...found], readout: { itemId: item.id, page: item.page } }, `Investigated the ${item.def.label.toLowerCase()}`);
  },
  describesItem: (g, item, d) => d || !!g.investigated?.[item.id],
};

/** What investigating costs: 1 point, or what a dev's skills make it. */
export const costToLook = (g) => g.lookCost ?? 1;

/** How much of each metric an item costs its page: the page measured with and without it. */
export function costOfItem(g, item) {
  const withIt = measurePage(g.items, item.page);
  const without = measurePage(g.items.map((i) => (i === item ? { ...i, s: { ...i.s, removed: true } } : i)), item.page);
  return { LCP: withIt.LCP - without.LCP, CLS: Math.round((withIt.CLS - without.CLS) * 100) / 100, INP: withIt.INP - without.INP, weight: withIt.weight - without.weight };
}

// appeals: which stakeholders an argument built from the finding would land with (see
// stakeholders.js: what each person cares about). Used by the negotiation system.
function findingsFor(g, item) {
  const c = costOfItem(g, item);
  const where = PAGES[item.page].label.toLowerCase();
  const name = item.def.label.toLowerCase();
  const tags = item.def.tags || [];
  const out = [];
  if (c.LCP > 100) out.push({ itemId: item.id, metric: 'LCP', amount: c.LCP, appeals: ['conversions', 'mission'], text: `The ${name} adds ${c.LCP} ms to the largest paint on the ${where}, and slow pages lose donors.` });
  if (c.INP > 15) out.push({ itemId: item.id, metric: 'INP', amount: c.INP, appeals: ['conversions', 'mission'], text: `The ${name} makes every tap on the ${where} wait ${c.INP} ms longer.` });
  if (c.CLS >= 0.03) out.push({ itemId: item.id, metric: 'CLS', amount: c.CLS, appeals: ['quality', 'conversions'], text: `The ${name} moves the ${where} by ${c.CLS.toFixed(2)} as it loads. People tap the wrong thing.` });
  if (tags.includes('consent')) out.push({ itemId: item.id, metric: 'order', amount: 0, appeals: ['risk'], text: 'The waterfall shows the banner still loads before any tracking runs.' });
  if (tags.includes('tracking')) out.push({ itemId: item.id, metric: 'data', amount: 0, appeals: ['data'], text: 'We keep every event. It just loads after the first tap.' });
  if (tags.includes('photo') || tags.includes('brand')) out.push({ itemId: item.id, metric: 'quality', amount: 0, appeals: ['quality'], text: 'Same picture, sized for the screen. Side by side, nobody can tell.' });
  if (c.LCP > 100 || c.INP > 15 || c.CLS >= 0.03) out.push({ itemId: item.id, metric: 'field', amount: 0, appeals: ['optics', 'mission'], text: `With this fixed, the ${where} passes Core Web Vitals this quarter.` });
  if (!out.length) out.push({ itemId: item.id, metric: 'none', amount: 0, text: `The ${name} costs the ${where} almost nothing as it stands.` });
  return out;
}

/**
 * The three readouts for a page, worked out from the page's items.
 * lab: the four numbers and the three biggest costs. waterfall: what loads, in order.
 * field: what real visitors see, which the time system can make lag behind.
 */
export function readouts(g, page, field) {
  const lab = measurePage(g.items, page);
  const live = g.items.filter((i) => i.page === page && !i.s.removed);
  const costs = live.filter((i) => !i.def.base).map((i) => ({ item: i, c: costOfItem(g, i) }))
    .map((x) => ({ ...x, weight: x.c.LCP / 2500 + x.c.INP / 200 + x.c.CLS / 0.1 }))
    .sort((a, b) => b.weight - a.weight).slice(0, 3).filter((x) => x.weight > 0.02);
  const order = [...live].sort((a, b) => rank(a) - rank(b));
  const waterfall = order.map((i) => {
    const s = i.s, flags = [];
    if (i.def.base) flags.push(`first byte after ${s.ttfb} ms`);
    if (s.blockingMs) flags.push(`blocks the first paint for ${s.blockingMs} ms`);
    if (s.lcpDelay) flags.push(`holds the largest paint ${s.lcpDelay} ms`);
    if (s.eagerKb) flags.push(`${s.eagerKb} KB of images fight the hero for the connection`);
    if (s.hero != null && i === [...live].reverse().find((x) => x.s.hero != null)) flags.push(`the largest image, ${s.hero} KB${s.lazyHero ? ', lazy-loaded' : ''}`);
    if (s.discovery) flags.push(`hero found ${s.discovery} ms late`);
    if (s.mainThread) flags.push(`${s.mainThread} ms of main thread work`);
    return { label: i.def.base ? 'The page itself' : i.def.label, kb: Math.round((s.scriptKb || 0) + (s.imgKb || 0)), flags };
  });
  return { lab, opportunities: costs.map(({ item, c }) => ({ label: item.def.label, c })), waterfall, field: field ?? lab };
}

const rank = (i) => (i.def.base ? 0 : i.s.blockingMs ? 1 : i.s.lcpDelay ? 2 : i.s.hero != null ? 3 : i.s.eagerKb ? 4 : 5);
