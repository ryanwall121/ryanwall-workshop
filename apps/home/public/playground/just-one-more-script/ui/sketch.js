// A sketch of each page, drawn from what's on it: one block per item, marked when it moves the
// page, holds up the paint or has been pushed back. Decorative; the list beside it says the same.
import { PAGES } from '../engine/vitals.js';
import { FIXES } from '../engine/fixes.js';
import { el } from './dom.js';

export function drawSketches(root, g) {
  root.replaceChildren();
  for (const p of Object.keys(PAGES)) {
    const box = el('div', 'sketch');
    box.append(el('h3', null, PAGES[p].label));
    const frame = el('div', 'pv-page'); frame.setAttribute('aria-hidden', 'true');
    const list = el('ul', 'pv-list');
    for (const item of g.items.filter((i) => i.page === p)) {
      const b = el('div', `pv${item.def.base ? ' pv-base' : ''}`, item.def.base ? 'Header, hero and copy' : item.def.label);
      if (item.s.removed) b.classList.add('gone');
      if ((item.s.shift || 0) > 0.025) b.classList.add('shifts');
      if ((item.s.lcpDelay || 0) > 0 || (item.s.blockingMs || 0) > 0) b.classList.add('holds');
      frame.append(b);
      if (!item.def.base) {
        const what = item.s.removed ? 'pushed back' : item.applied.length ? item.applied.map((f) => FIXES[f].name.toLowerCase()).join(', ') : 'as asked';
        list.append(el('li', null, `${item.def.label}: ${what}`));
      }
    }
    if (!list.children.length) list.append(el('li', null, 'Nothing new yet'));
    box.append(frame, list);
    root.append(box);
  }
}
