// Where systems plug into the screen. Each later phase adds its panel, HUD line, tell or setup
// field here, so switching a system off (or removing it) only touches its own entry.
//
// PANELS: { draw(game, ctx), focus?(game, previous) }  extra panels (readouts, negotiation...)
// HUD:    (game) => [[label, value], ...]               extra numbers in the sprint header
// TELLS:  from(game, request) / lines(game, item)       who a request is from, warnings on it
import { readoutsPanel } from './readouts.js';
import { peoplePanel } from './people.js';
import { negotiationPanel } from './negotiation.js';
import { DEVS } from '../engine/devs.js';
import { tellsFor } from '../engine/systems/hidden.js';
import { auditLines } from '../engine/systems/devs.js';
import { freezeOn } from '../engine/systems/freezes.js';
import { dailySeed } from '../engine/rng.js';
import { DEBT } from '../engine/systems/debt.js';
import { timeFor, fieldNow } from '../engine/systems/time.js';
import { rate, PAGES } from '../engine/vitals.js';
import { format, RATING_WORDS } from './dom.js';
import { SETUP_FIELDS } from './setup.js';
import { COMPANIES } from '../engine/companies.js';
import { PEOPLE } from '../engine/stakeholders.js';
import { OWNERS } from '../engine/requests.js';

export const PANELS = [readoutsPanel, peoplePanel, negotiationPanel];
export const HUD = [
  // Phase 5: tech debt, once there is some.
  (g) => (g.features.debt && g.debt ? [['Tech debt', `${g.debt}${g.debt >= DEBT.breaks ? ', breaking things' : g.debt >= DEBT.slow ? ', slowing fixes' : ''}`]] : []),
  // Phase 6: banked points and this sprint's fire drill.
  (g) => (g.features.time && g.bank ? [['Banked', '1 point']] : []),
  (g) => (g.features.time && g.drill ? [['Fire drill', `-2 points`]] : []),
  // Phase 8: a launch freeze on either page.
  (g) => (g.features.freezes ? Object.keys(PAGES).flatMap((p) => { const f = freezeOn(g, p); return f ? [[`${PAGES[p].short} frozen`, f.until > g.sprint ? `through sprint ${f.until + 1}` : 'this sprint']] : []; }) : []),
];
export const TELLS = {
  // Who a request is from: the person, at a company that has them; the founder at the small one.
  from(g, req) {
    if (g.stakeholders?.[req.owner]) return `${PEOPLE[req.owner].name} (${OWNERS[req.owner]})`;
    if (g.stakeholders?.founder) return `${PEOPLE.founder.name}, wearing the ${OWNERS[req.owner]} hat`;
    return OWNERS[req.owner];
  },
  // Phase 5: the tells of any hidden consequences on this request.
  // Phase 7: what the Accessibility Specialist's audit found.
  lines: (g, item) => [...(g.features.hidden ? tellsFor(g, item) : []), ...(g.features.devs ? auditLines(g, item) : [])],
};

// Phase 3: pick a company.
SETUP_FIELDS.push({
  id: 'company', legend: 'Company', feature: 'companies',
  options: Object.entries(COMPANIES).map(([value, c]) => ({ value, label: c.label, note: c.note })),
});

// Phase 4: pick a dev.
SETUP_FIELDS.push({
  id: 'dev', legend: 'Who you play', feature: 'devs',
  options: Object.entries(DEVS).filter(([k]) => k !== 'average').map(([value, d]) => ({ value, label: d.label, note: d.note })),
});

// Phase 7: the daily quarter, the same deal for everyone today.
SETUP_FIELDS.push({
  id: 'daily', legend: 'Daily quarter', feature: 'deck', type: 'checkbox',
  options: [{ value: 'on', label: 'Play today\'s quarter', note: 'The same deal for everyone today, so you can compare results.' }],
});

/** Builds a game from the start screen's choices. Systems with setup fields read them here. */
export function makeGame(newGame, choices) {
  return newGame({ ...gameOptions(choices), features: choices.features, seed: seedFor(choices) });
}

/** Options that setup fields add to a new game (company, dev...). Phases add to this list. */
export const OPTIONS = [(c) => ({ company: c.company }), (c) => ({ dev: c.dev }), (c) => ({ daily: !!c.daily && c.features?.deck !== false })];
const gameOptions = (choices) => Object.assign({}, ...OPTIONS.map((f) => f(choices)));

/** A #seed-123 in the address replays one exact quarter (the tests use it). Otherwise random. */
export function seedFor(choices) {
  const m = /^#seed-(\d+)$/.exec(location.hash);
  if (m) return Number(m[1]);
  if (choices.daily && choices.features?.deck !== false) return dailySeed();
  return choices.seed ?? Math.floor(Math.random() * 1e9);
}

/** What real visitors see on a page, for the field readout. Time pressure makes it lag. */
export function fieldFor(g, page) {
  return g.features.time && timeFor(g).lag ? fieldNow(g)[page] : undefined;
}

/** An extra line under a meter: the field number, once time pressure is on at a company with lag. */
export function meterExtra(g, page, k) {
  if (!g.features.time || !timeFor(g).lag || k === 'weight') return '';
  const v = fieldNow(g)[page][k];
  return `Field: ${format(k, v)}, ${RATING_WORDS[rate(k, v)].toLowerCase()}`;
}
