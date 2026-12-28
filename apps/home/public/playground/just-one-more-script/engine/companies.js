// Companies are the difficulty. Same deck, same math; each adds people and rules on top.
//
// sprints/points: the quarter and the sprint budget (sprints only count once the deck is on)
// people:     who works there (stakeholders.js)
// directives: rules a stakeholder holds. A fix in `forbids` on an item tagged `on` breaks it.
//             resistance is how hard they are to talk round; fixed means they can't be.
// notice:     chance a stakeholder notices a visible change in their area
// describe:   sprints with full fix descriptions (Infinity: all quarter)
// fakes:      fake fixes offered per request    hardOdds: chance of one rare hard card a quarter
// mix:        share of the middle of the quarter dealt from medium and hard requests
// hidden:     which hidden consequences are in play (0 none, 2 some, 3 all)
export const COMPANIES = {
  small: {
    label: 'Small: a new startup', note: 'One founder, no rules, forgiving. Now and then, something unfair.',
    sprints: 8, points: 8, people: ['founder'], directives: [], notice: 0, describe: Infinity, fakes: 1, hardOdds: 1 / 6, hidden: 0,
  },
  mid: {
    label: 'Mid: a growing nonprofit', note: 'Three people with opinions and one rule each.',
    sprints: 10, points: 4, people: ['marketing', 'legal', 'analytics'], notice: 0.35, describe: 3, fakes: 1, mix: 0.75, hardOdds: 1 / 2, hidden: 2,
    directives: [
      { by: 'marketing', on: 'brand', forbids: ['lazy', 'compress', 'imageCdn', 'pushBack'], resistance: 2, text: 'Every slide loads right away, at full quality. Brand standards.' },
      { by: 'legal', on: 'consent', forbids: ['defer', 'overlay', 'hackHide', 'pushBack'], resistance: 3, text: 'The cookie banner loads first and sits at the top.' },
      { by: 'analytics', on: 'tracking', forbids: ['removeVendor', 'later', 'pushBack'], resistance: 2, text: 'Every pixel fires from the first millisecond.' },
    ],
  },
  enterprise: {
    label: 'Enterprise: an established org', note: 'Seven people, a CMO with a rule nobody can move, meetings, and two sprints of field lag.',
    sprints: 12, points: 6, people: ['cmo', 'marketing', 'legal', 'analytics', 'content', 'fundraising', 'comms'], notice: 0.5, describe: 1, fakes: 2, mix: 1, hardOdds: 0.8, hidden: 3,
    directives: [
      { by: 'cmo', on: 'brand', forbids: ['lazy', 'compress', 'imageCdn', 'pushBack'], fixed: true, text: 'The campaign hero ships exactly as the agency delivered it. Non-negotiable.' },
      { by: 'legal', on: 'consent', forbids: ['defer', 'overlay', 'hackHide', 'pushBack'], resistance: 3, text: 'The cookie banner loads first and sits at the top.' },
      { by: 'analytics', on: 'tracking', forbids: ['removeVendor', 'later', 'pushBack'], resistance: 3, text: 'Every pixel fires from the first millisecond.' },
      { by: 'content', on: 'photo', forbids: ['compress', 'imageCdn'], resistance: 3, text: 'Photos go up at full resolution.' },
      { by: 'comms', on: 'video', forbids: ['facade', 'pushBack'], resistance: 2, text: 'Videos autoplay. Views are the metric.' },
      { by: 'fundraising', on: 'fundraising', forbids: ['later', 'hackTimeout', 'pushBack'], resistance: 2, text: 'The donation popup shows the moment the page opens.' },
    ],
  },
};

/** The directive a fix on an item would break, if any. */
export function directiveFor(g, item, fixId) {
  const c = COMPANIES[g.company];
  return c?.directives.find((d) => (item.def.tags || []).includes(d.on) && d.forbids.includes(fixId) && g.stakeholders?.[d.by]) || null;
}
