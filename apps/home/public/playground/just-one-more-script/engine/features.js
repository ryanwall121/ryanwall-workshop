// Every system in the game has a switch. Turn one off here (or in the Systems panel on the
// start screen) and the game plays without it, so a change that doesn't feel right can be
// walked back without touching code. Each switch matches one module in systems/.
export const FEATURES = {
  sprintPoints: { on: true, phase: 1, label: 'Sprint points', note: 'Fixes cost 1 to 3 points. Off: two fixes a request, like the first version.' },
  fakeFixes: { on: true, phase: 1, label: 'Fake fixes', note: 'Options that sound right and do little or harm.' },
};

/** The switches as plain true or false, with any overrides applied. */
export function featureSet(overrides = {}) {
  return Object.fromEntries(Object.entries(FEATURES).map(([k, v]) => [k, overrides[k] ?? v.on]));
}
