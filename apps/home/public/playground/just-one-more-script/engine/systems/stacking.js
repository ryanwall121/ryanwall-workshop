// Stacking: a fix used on a page is spent for that page. Lazy-load the carousel, and when the
// next LCP problem lands on the homepage, lazy-loading is greyed out there. Pushing back and
// removing a vendor are exempt: they take the thing away, so there's nothing to stack on.
const EXEMPT = new Set(['pushBack', 'removeVendor', 'a11yFix']);

export const stacking = {
  id: 'stacking',
  init: (g) => ({ ...g, spent: {} }),
  check(g, item, fixId) {
    if (EXEMPT.has(fixId)) return null;
    return g.spent?.[item.page]?.includes(fixId) ? { blocked: true, why: 'Already used on this page' } : null;
  },
  applied(g, item, fixId) {
    if (EXEMPT.has(fixId)) return g;
    return { ...g, spent: { ...g.spent, [item.page]: [...(g.spent[item.page] || []), fixId] } };
  },
};

/** Real fixes still usable on a page, per metric hint. For the deck's fairness check. */
export function liveFixes(g, page, metric, FIXES) {
  const spent = new Set(g.spent?.[page] || []);
  const ids = new Set(g.items.filter((i) => i.page === page && !i.s.removed)
    .flatMap((i) => i.def.fixes.filter((f) => !i.applied.includes(f))));
  return [...ids].filter((f) => !EXEMPT.has(f) && !spent.has(f) && FIXES[f].hint.includes(metric));
}
