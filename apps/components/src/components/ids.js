// Unique ids for wiring aria-controls and aria-labelledby. Components read ids that are already
// in the markup and only make one up when it's missing, so authors can still link to a panel.
let count = 0;

/** Return el's id, giving it one first if it has none. */
export function ensureId(el, prefix) {
  if (!el.id) el.id = `${prefix}-${++count}`;
  return el.id;
}
