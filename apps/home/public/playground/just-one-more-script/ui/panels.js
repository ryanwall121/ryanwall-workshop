// Where systems plug into the screen. Each later phase adds its panel, HUD line, tell or setup
// field here, so switching a system off (or removing it) only touches its own entry.
//
// PANELS: { draw(game, ctx), focus?(game, previous) }  extra panels (readouts, negotiation...)
// HUD:    (game) => [[label, value], ...]               extra numbers in the sprint header
// TELLS:  from(game, request) / lines(game, item)       who a request is from, warnings on it
import { readoutsPanel } from './readouts.js';

export const PANELS = [readoutsPanel];
export const HUD = [];
export const TELLS = {};

/** Builds a game from the start screen's choices. Systems with setup fields read them here. */
export function makeGame(newGame, choices) {
  return newGame({ ...gameOptions(choices), features: choices.features, seed: seedFor(choices) });
}

/** Options that setup fields add to a new game (company, dev...). Phases add to this list. */
export const OPTIONS = [];
const gameOptions = (choices) => Object.assign({}, ...OPTIONS.map((f) => f(choices)));

/** A #seed-123 in the address replays one exact quarter (the tests use it). Otherwise random. */
export function seedFor(choices) {
  const m = /^#seed-(\d+)$/.exec(location.hash);
  if (m) return Number(m[1]);
  return choices.seed ?? Math.floor(Math.random() * 1e9);
}

/** What real visitors see on a page, for the field readout. Time pressure makes it lag. */
export function fieldFor() {
  return undefined;
}

/** An extra line under a meter (the field number, once time pressure is on). */
export function meterExtra() {
  return '';
}
