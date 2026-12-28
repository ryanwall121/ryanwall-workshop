// Every system in the game has a switch. Turn one off here (or in the Systems panel on the
// start screen) and the game plays without it, so a change that doesn't feel right can be
// walked back without touching code. Each switch matches one module in systems/.
export const FEATURES = {
  sprintPoints: { on: true, phase: 1, label: 'Sprint points', note: 'Fixes cost 1 to 3 points. Off: two fixes a request, like the first version.' },
  fakeFixes: { on: true, phase: 1, label: 'Fake fixes', note: 'Options that sound right and do little or harm.' },
  stacking: { on: true, phase: 2, label: 'Stacking', note: 'A fix used on a page is spent for that page.' },
  investigate: { on: true, phase: 2, label: 'Investigate', note: 'Spend a point to see three tool readouts.' },
  companies: { on: true, phase: 3, label: 'Companies', note: 'Pick small, mid or enterprise. Off: the small company only.' },
  stakeholders: { on: true, phase: 3, label: 'Stakeholders', note: 'People who own things, with their own goodwill and rules.' },
  negotiation: { on: true, phase: 4, label: 'Negotiation', note: 'Argue a rule away. Off: breaking one just costs goodwill.' },
  devs: { on: true, phase: 4, label: 'Devs', note: 'Pick who you play. Off: a Generalist with no power-up.' },
  hidden: { on: true, phase: 5, label: 'Hidden consequences', note: 'Some fixes come back later. Each one has a tell.' },
  debt: { on: true, phase: 5, label: 'Tech debt', note: 'Quick hacks add debt. Too much and things break.' },
  time: { on: true, phase: 6, label: 'Time pressure', note: 'Graded on field data that lags behind. Meetings, fire drills, banking and crunch.' },
  deck: { on: true, phase: 7, label: 'Request deck', note: '40 requests, 8 to 12 dealt a quarter, easy ones first. Off: the first version\'s eight.' },
  tips: { on: true, phase: 7, label: 'Review tip', note: 'The review ends with one thing to try next run.' },
  freezes: { on: true, phase: 8, label: 'Launch freezes', note: 'Some requests freeze how a page looks for a sprint or two. Invisible fixes only.' },
};

/** The switches as plain true or false, with any overrides applied. */
export function featureSet(overrides = {}) {
  return Object.fromEntries(Object.entries(FEATURES).map(([k, v]) => [k, overrides[k] ?? v.on]));
}
