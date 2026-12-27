// The meters: one card per metric for each page, with a bar that shows where the number sits
// against Google's lines. The look is the first version's.
import { measure, rate, PAGES } from '../engine/vitals.js';
import { el, format, position, RATING_WORDS } from './dom.js';

const ROWS = [['LCP', 'largest paint'], ['CLS', 'layout shift'], ['INP', 'response to taps'], ['weight', 'not a Core Web Vital, still counts']];

/** Draws one card per metric for each page, the way the first version did. Returns what changed since `before`. */
export function drawMeters(root, g, before, extraFor) {
  const m = measure(g.items);
  const changes = [];
  const groups = [];
  for (const p of Object.keys(PAGES)) {
    const group = el('section', 'meter-page');
    group.append(el('h3', 'small', PAGES[p].label));
    const dl = el('dl', 'meters');
    for (const [k, label] of ROWS) {
      const v = m[p][k], r = rate(k, v);
      const card = el('div', 'meter');
      card.dataset.rating = r;
      card.dataset.metric = k;
      card.dataset.page = p;
      const dt = el('dt', null, k === 'weight' ? 'Weight' : k);
      dt.append(el('span', 'muted', ` ${label}`));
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
    group.append(dl);
    groups.push(group);
  }
  root.replaceChildren(...groups);
  return { m, changes };
}
