// The negotiation panel: who you're talking to, how far they are from yes, your turns, and the
// arguments you hold. Played like everything else: one button per argument.
import { PEOPLE, who } from '../engine/stakeholders.js';
import { FIXES } from '../engine/fixes.js';
import { options } from '../engine/core.js';
import { effectOf, cardsFor } from '../engine/systems/negotiation.js';
import { $, el, button } from './dom.js';

export const negotiationPanel = {
  draw(g, { onAct }) {
    const root = $('negotiation');
    const n = g.negotiation;
    root.hidden = !n;
    if (!n) return;
    const item = g.items.find((i) => i.id === n.itemId);
    const p = PEOPLE[n.by];
    root.replaceChildren();
    const h = el('h2', null, `Talking to ${who(n.by)}`);
    h.id = 'neg-title';
    root.append(h);
    root.append(el('p', null, `You want to ${FIXES[n.fixId].name.toLowerCase()} on the ${item.def.label.toLowerCase()}. ${p.name} cares about ${p.cares}.`));
    const status = n.resistance === Infinity ? `${p.name} won't move on this one.` : `${p.name} is ${n.resistance} ${n.resistance === 1 ? 'step' : 'steps'} from yes. ${n.turns} ${n.turns === 1 ? 'turn' : 'turns'} left.`;
    root.append(el('p', 'neg-status', status));
    if (n.said.length) {
      const said = el('ul', 'said');
      for (const s of n.said) said.append(el('li', null, `"${s.text}" ${s.change < 0 ? `It landed (${-s.change} closer).` : s.change > 0 ? 'It backfired (1 further).' : 'They nodded politely.'}`));
      root.append(said);
    }
    const ul = el('ul', 'fixes');
    for (const o of options(g)) {
      let small = '';
      if (o.type === 'argue') {
        const card = cardsFor(g).find((c) => c.id === o.cardId);
        small = card.data ? 'From what you found' : 'A general argument';
        if (g.dev === 'coder' || g.investigated?.[n.itemId]) small += effectOf(g, card) < 0 ? '. Should land' : effectOf(g, card) > 0 ? '. Could backfire' : '. Probably shrugged off';
      }
      if (o.type === 'overrule') small = 'Ship it anyway: it costs goodwill with them and everyone';
      if (o.type === 'drop') small = 'Back to the toolbox. The point is spent';
      const b = button(o.label, `fix ${o.type}`, () => onAct(o), small);
      b.dataset.action = o.type;
      if (o.cardId) b.dataset.card = o.cardId;
      const li = el('li');
      li.append(b);
      ul.append(li);
    }
    root.append(ul);
  },
  focus(g, prev) {
    if (g.negotiation && (!prev.negotiation || prev.negotiation.result !== g.negotiation.result || prev.negotiation.turns !== g.negotiation.turns)) { $('negotiation').focus(); return true; }
    return false;
  },
};
