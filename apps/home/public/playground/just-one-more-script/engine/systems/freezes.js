// Launch freezes: some requests come with a deadline that freezes how a page looks. For a
// sprint or two, no visible fix can go on that page (pushing back is still allowed), so the
// way through is the invisible work: caching, preloading, splitting, moving to the server.
// Off: those requests land like any other.
import { FIXES } from '../fixes.js';
import { PAGES } from '../vitals.js';
import { note, current } from '../core.js';

const active = (g, page) => (g.freezes || []).find((f) => f.page === page && f.until >= g.sprint);

export const freezes = {
  id: 'freezes',
  init: (g) => ({ ...g, freezes: [] }),
  sprintStart(g) {
    const item = current(g);
    const f = item?.def.freeze;
    if (!f) return g;
    const page = f.page || item.page;
    const until = g.sprint + f.sprints - 1;
    return note({ ...g, freezes: [...g.freezes, { page, until, text: f.text }] }, `${f.text}. Nothing visible changes on the ${PAGES[page].label.toLowerCase()} ${f.sprints === 1 ? 'this sprint' : `for ${f.sprints} sprints`}`);
  },
  check(g, item, fixId) {
    const f = active(g, item.page);
    if (!f || !FIXES[fixId].visible || fixId === 'pushBack') return null;
    return { blocked: true, why: `Frozen: ${f.text.charAt(0).toLowerCase()}${f.text.slice(1)}` };
  },
};

/** The freeze on a page this sprint, for the screen. */
export const freezeOn = active;
