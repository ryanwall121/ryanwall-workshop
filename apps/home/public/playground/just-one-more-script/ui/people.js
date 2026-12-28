// The people panel: each stakeholder's goodwill, what they watch, and their rule, if any.
import { PEOPLE, MAX_STAKEHOLDER_GOODWILL } from '../engine/stakeholders.js';
import { COMPANIES } from '../engine/companies.js';
import { $, el } from './dom.js';

export const peoplePanel = {
  draw(g) {
    const root = $('people');
    root.replaceChildren();
    if (!g.stakeholders) return;
    const c = COMPANIES[g.company];
    root.append(el('h2', 'small', 'The people'));
    const ul = el('ul', 'people');
    for (const [id, st] of Object.entries(g.stakeholders)) {
      const p = PEOPLE[id];
      const li = el('li', `person${st.goodwill <= 0 ? ' lost' : st.goodwill <= 2 ? ' low' : ''}`);
      const head = el('p', 'person-head');
      head.append(el('b', null, p.name), el('span', 'muted', ` ${p.title}`));
      const meter = el('span', 'pips', `${st.goodwill} of ${MAX_STAKEHOLDER_GOODWILL}`);
      head.append(meter);
      li.append(head);
      const rule = c?.directives.find((d) => d.by === id);
      if (rule) li.append(el('p', 'rule', `Rule: ${rule.text}`));
      if (st.watching) li.append(el('p', 'tell', 'Watching closely this quarter.'));
      if (st.goodwill <= 0) li.append(el('p', 'tell', 'Blocks every fix in their area this quarter.'));
      ul.append(li);
    }
    root.append(ul);
  },
};
