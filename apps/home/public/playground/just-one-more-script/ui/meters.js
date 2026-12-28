// The meters: the first version's cards (number, rating, a bar against Google's lines), laid out
// like the second version's table: pages across, metrics down.
import { measure, rate, PAGES } from '../engine/vitals.js';
import { el, format, position, RATING_WORDS } from './dom.js';

const ROWS = [['LCP', 'largest paint'], ['CLS', 'layout shift'], ['INP', 'response to taps'], ['weight', 'not a Core Web Vital']];

/**
 * Draws the pages side by side, one card per metric, so each metric lines up across pages.
 * Returns the numbers and a list of what changed since `before`, for the announcement.
 */
export function drawMeters(root, g, before, extraFor) {
  const m = measure(g.items);
  const pages = Object.keys(PAGES);
  const changes = [];
  const head = el('div', 'meter-heads');
  head.setAttribute('aria-hidden', 'true');
  for (const p of pages) head.append(el('h3', 'small', PAGES[p].label));
  const dl = el('dl', 'meters');
  dl.style.setProperty('--pages', String(pages.length));
  for (const [k, label] of ROWS) {
    for (const p of pages) {
      const v = m[p][k], r = rate(k, v);
      const card = el('div', 'meter');
      card.dataset.rating = r;
      card.dataset.metric = k;
      card.dataset.page = p;
      const dt = el('dt');
      dt.append(el('span', 'sr-only', `${PAGES[p].label}: `), k === 'weight' ? 'Weight' : k, el('span', 'muted', ` ${label}`));
      const dd = el('dd');
      dd.append(el('b', 'value', format(k, v)), el('span', 'rating', RATING_WORDS[r]));
      card.append(dt, dd);
      const extra = extraFor?.(p, k);
      if (extra) card.append(el('span', 'field', extra));
      const bar = el('i', 'bar'); bar.setAttribute('aria-hidden', 'true');
      const mark = el('i', 'mark'); mark.style.setProperty('--pos', position(k, v)); bar.append(mark);
      card.append(bar);
      if (before && before[p][k] !== v) { card.classList.add('changed'); changes.push(`${PAGES[p].short} ${k === 'weight' ? 'weight' : k} ${format(k, v)}, ${RATING_WORDS[r].toLowerCase()}`); }
      dl.append(card);
    }
  }
  root.replaceChildren(head, dl);
  return { m, changes };
}
