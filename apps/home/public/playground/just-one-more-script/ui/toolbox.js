// The toolbox: one group per item, the new request open first and earlier ones folded, each fix
// a button with its cost and either its full description or its hint. Actions that systems add (investigate, pay down debt)
// sit with their item or under the toolbox.
import { options, describesItem, current } from '../engine/core.js';
import { FIXES } from '../engine/fixes.js';
import { PAGES, VITALS, measure, rate } from '../engine/vitals.js';
import { el, button } from './dom.js';

const pts = (n) => `${n} ${n === 1 ? 'point' : 'points'}`;

// Earlier requests fold away so the page doesn't grow all quarter. The ones you open stay open
// while you play, until a new quarter starts.
const opened = new Set();
let quarter = null;

export function drawToolbox(root, extraRoot, g, onAct) {
  const opts = options(g);
  const now = current(g);
  const order = [now, ...g.items.filter((i) => i !== now).reverse()];
  if (quarter !== g.seed) { opened.clear(); quarter = g.seed; }
  const failing = Object.fromEntries(Object.entries(measure(g.items)).map(([p, v]) => [p, VITALS.some((k) => rate(k, v[k]) === 'poor')]));
  root.replaceChildren();
  let earlier = null;
  for (const item of order) {
    if (!item || item.s.removed) continue;
    const full = describesItem(g, item);
    const mine = opts.filter((o) => o.itemId === item.id);
    if (!mine.length && !item.applied.length) continue;
    let g1;
    if (item === now) {
      g1 = el('section', 'fix-group');
      const h = el('h3', null, item.def.label);
      h.append(el('span', 'tag', 'new'));
      g1.append(h);
    } else {
      if (!earlier) { earlier = el('h3', 'small earlier-title', 'Earlier requests'); root.append(earlier); }
      g1 = /** @type {HTMLDetailsElement} */ (el('details', 'fix-group earlier'));
      g1.open = opened.has(item.id);
      g1.addEventListener('toggle', () => (g1.open ? opened.add(item.id) : opened.delete(item.id)));
      const sum = el('summary', null, item.def.label);
      sum.append(el('span', failing[item.page] ? 'tag bad' : 'tag', failing[item.page] ? `${PAGES[item.page].short}, failing` : PAGES[item.page].short));
      sum.append(el('span', 'muted', item.applied.length ? ` ${item.applied.length} ${item.applied.length === 1 ? 'fix' : 'fixes'} on it` : ' as asked'));
      g1.append(sum);
    }
    const ul = el('ul', 'fixes');
    for (const o of mine) {
      const li = el('li');
      if (o.type === 'fix') {
        const f = FIXES[o.fixId];
        const note = o.blocked || o.needs ? o.why : o.warn ? `${pts(o.cost)}. ${o.why}` : `${pts(o.cost)}. ${full ? f.desc : f.hint}`;
        const b = button(f.name, `fix${o.needs ? ' held' : ''}${o.warn ? ' warn' : ''}${f.debt ? ' hack' : ''}`, () => onAct(o.needs ? { type: 'negotiate', itemId: o.itemId, fixId: o.fixId } : o), note);
        b.dataset.item = o.itemId;
        b.dataset.fix = o.fixId;
        b.disabled = o.needs ? o.cost + 1 > g.points : !o.ok;
        li.append(b);
      } else {
        const b = button(o.label, 'fix action', () => onAct(o), `${pts(o.cost)}. ${o.note || ''}`.trim());
        b.dataset.item = o.itemId;
        b.dataset.action = o.type;
        b.disabled = !o.ok;
        li.append(b);
      }
      ul.append(li);
    }
    if (ul.children.length) g1.append(ul);
    if (item.applied.length) {
      const done = el('ul', 'applied');
      for (const f of item.applied) done.append(el('li', null, `${FIXES[f].name}: ${item.def.notes?.[f] || (full ? FIXES[f].desc : FIXES[f].hint)}`));
      g1.append(done);
    }
    root.append(g1);
  }
  // Actions that belong to no item, like crunch or paying down debt.
  extraRoot.querySelectorAll('.extra').forEach((n) => n.remove());
  for (const o of opts.filter((x) => x.type !== 'fix' && x.type !== 'ship' && !x.itemId)) {
    const b = button(o.label, 'btn btn-quiet extra', () => onAct(o));
    b.dataset.action = o.type;
    b.disabled = !o.ok;
    b.title = o.note || '';
    extraRoot.prepend(b);
  }
}
