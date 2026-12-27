// The meters: every page's vitals and weight, as a table with a bar in each cell.
import { measure, rate, PAGES } from '../engine/vitals.js';
import { el, format, position, RATING_WORDS } from './dom.js';

const ROWS = [['LCP', 'Largest paint'], ['CLS', 'Layout shift'], ['INP', 'Response to taps'], ['weight', 'Not a Core Web Vital']];

/** Draws the table. Returns a list of what changed since `before`, for the announcement. */
export function drawMeters(root, g, before, extraFor) {
  const m = measure(g.items);
  const t = el('table', 'meters');
  const cap = el('caption', 'sr-only', 'Core Web Vitals and page weight for each page');
  const head = el('tr');
  head.append(el('th', null, 'Metric'));
  for (const p of Object.keys(PAGES)) { const th = el('th', null, PAGES[p].label); th.scope = 'col'; head.append(th); }
  const thead = el('thead'); thead.append(head);
  const tbody = el('tbody');
  const changes = [];
  for (const [k, label] of ROWS) {
    const tr = el('tr');
    const th = el('th'); th.scope = 'row';
    th.append(el('b', null, k === 'weight' ? 'Weight' : k), el('span', 'muted', ` ${label}`));
    tr.append(th);
    for (const p of Object.keys(PAGES)) {
      const v = m[p][k], r = rate(k, v);
      const td = el('td', 'meter');
      td.dataset.rating = r;
      td.dataset.metric = k;
      td.dataset.page = p;
      td.append(el('b', 'value', format(k, v)), el('span', 'rating', RATING_WORDS[r]));
      const extra = extraFor?.(p, k);
      if (extra) td.append(el('span', 'field', extra));
      const bar = el('i', 'bar'); bar.setAttribute('aria-hidden', 'true');
      const mark = el('i', 'mark'); mark.style.setProperty('--pos', position(k, v)); bar.append(mark);
      td.append(bar);
      if (before && before[p][k] !== v) { td.classList.add('changed'); changes.push(`${PAGES[p].short} ${k === 'weight' ? 'weight' : k} ${format(k, v)}, ${RATING_WORDS[r].toLowerCase()}`); }
      tr.append(td);
    }
    tbody.append(tr);
  }
  t.append(cap, thead, tbody);
  root.replaceChildren(t);
  return { m, changes };
}
