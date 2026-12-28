// The quarter review screen.
import { review, resultLine } from '../engine/core.js';
import { field, el, format } from './dom.js';
import { PAGES, VITALS } from '../engine/vitals.js';

const TITLES = { promoted: 'Promoted.', kept: 'Kept on.', reorganized: 'Reorganized.' };
const SCORE_WORDS = ['missed', 'passed', 'all green'];

export function drawReview(root, g) {
  const r = review(g);
  root.className = `end ${r.grade === 'reorganized' ? 'bad' : 'good'}`;
  field(root, 'endTitle').textContent = TITLES[r.grade];
  field(root, 'endText').textContent = r.grade === 'promoted'
    ? 'The site passed, people still like you, and someone upstairs said your name in a meeting. In a good way.'
    : r.grade === 'kept'
      ? 'Nothing is on fire. Next quarter will have more requests.'
      : r.cause === 'goodwill'
        ? 'You said no one too many times. The site is fast, and nobody asks you to meetings anymore.'
        : r.cause === 'time'
          ? 'The fixes were right, but they landed too late for the numbers the review looks at.'
          : 'The site failed Core Web Vitals at review time. In real life, Search Console would have told you about 28 days later.';
  const box = /** @type {HTMLElement} */ (root.querySelector('#review'));
  box.replaceChildren();
  const ul = el('ul', 'breakdown');
  ul.append(el('li', null, `Vitals at review: ${SCORE_WORDS[r.vitals]} (${r.vitals} of 2).`));
  ul.append(el('li', null, `Goodwill: ${Math.max(0, g.goodwill)} left (${r.goodwill} of 2).`));
  for (const e of r.extra) ul.append(el('li', null, `${e.label} (${e.points >= 0 ? '+' : ''}${e.points}).`));
  box.append(el('h3', null, 'How the review added up'), ul);
  const pages = el('ul', 'breakdown');
  for (const [p, v] of Object.entries(r.measured)) pages.append(el('li', null, `${PAGES[p].label}: ${VITALS.map((k) => `${k} ${format(k, v[k])}`).join(', ')}`));
  box.append(el('h3', null, 'What the review measured'), pages);
  if (r.costs.length) {
    const c = el('ol', 'breakdown');
    for (const x of r.costs) c.append(el('li', null, `Sprint ${x.sprint + 1}: ${x.why}${x.goodwill ? ` (${x.goodwill} goodwill)` : ''}`));
    box.append(el('h3', null, 'What cost you the most'), c);
  }
  for (const section of r.lines) {
    const l = el('ul', 'breakdown');
    for (const line of section.items) l.append(el('li', null, line));
    box.append(el('h3', null, section.title), l);
  }
  if (r.tip) box.append(el('p', 'tip', `Next run: ${r.tip}`));
  return resultLine(g);
}
