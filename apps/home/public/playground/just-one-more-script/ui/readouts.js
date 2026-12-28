// The investigate panel: three tool readouts for one page, from the same numbers as the meters.
import { readouts } from '../engine/systems/investigate.js';
import { PAGES } from '../engine/vitals.js';
import { $, el, button, format } from './dom.js';

export const readoutsPanel = {
  draw(g, { onAct, field }) {
    const root = $('readouts');
    const r = g.readout;
    root.hidden = !r || g.phase !== 'sprint';
    if (root.hidden) return;
    const item = g.items.find((i) => i.id === r.itemId);
    const data = readouts(g, r.page, field?.(g, r.page));
    root.replaceChildren();
    root.append(el('h2', null, `What the tools say about the ${PAGES[r.page].label.toLowerCase()}`));
    root.querySelector('h2').id = 'readouts-title';
    root.append(el('p', 'muted fine', `You looked into the ${item.def.label.toLowerCase()}. Its fixes now show their full descriptions.`));

    root.append(el('h3', null, 'Lab report'));
    root.append(el('p', null, ['LCP', 'CLS', 'INP', 'weight'].map((k) => `${k === 'weight' ? 'Weight' : k} ${format(k, data.lab[k])}`).join(', ')));
    const opp = el('ol');
    for (const o of data.opportunities) {
      const parts = [];
      if (o.c.LCP > 50) parts.push(`${(o.c.LCP / 1000).toFixed(2)} s of LCP`);
      if (o.c.CLS >= 0.01) parts.push(`${o.c.CLS.toFixed(2)} of CLS`);
      if (o.c.INP > 5) parts.push(`${o.c.INP} ms of INP`);
      if (o.c.weight > 50) parts.push(`${format('weight', o.c.weight)}`);
      opp.append(el('li', null, `${o.label}: ${parts.join(', ') || 'very little'}`));
    }
    if (!opp.children.length) opp.append(el('li', null, 'Nothing big. The page is in good shape.'));
    root.append(el('p', 'fine muted', 'Biggest costs:'), opp);

    root.append(el('h3', null, 'Waterfall'));
    const wf = el('ul', 'waterfall');
    for (const w of data.waterfall) wf.append(el('li', null, `${w.label} (${format('weight', w.kb)}): ${w.flags.join('; ') || 'nothing in the way'}`));
    root.append(wf);

    root.append(el('h3', null, 'Field data'));
    root.append(el('p', null, `Real visitors: LCP ${format('LCP', data.field.LCP)}, CLS ${format('CLS', data.field.CLS)}, INP ${format('INP', data.field.INP)}.`));

    const found = g.findings.filter((f) => f.itemId === item.id && f.metric !== 'none');
    if (found.length) {
      root.append(el('h3', null, 'Findings you can bring to a meeting'));
      const ul = el('ul');
      for (const f of found) ul.append(el('li', null, f.text));
      root.append(ul);
    }
    const close = button('Back to the fixes', 'btn btn-quiet', () => onAct({ type: 'closeReadout' }));
    close.id = 'close-readout';
    root.append(close);
  },
  focus(g, prev) {
    if (g.readout && g.readout !== prev.readout) { $('readouts').focus(); return true; }
    return false;
  },
};
