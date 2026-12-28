// A small seeded random number generator (mulberry32), so a quarter can be replayed exactly:
// the daily quarter, the tests and the solver all depend on the same seed giving the same game.

/** Next state and a number from 0 to 1. Pure: pass the state in, keep the one that comes back. */
export function next(state) {
  const t = (state + 0x6d2b79f5) >>> 0;
  let r = Math.imul(t ^ (t >>> 15), t | 1);
  r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
  return [t, ((r ^ (r >>> 14)) >>> 0) / 4294967296];
}

/** Draws from the game's generator: returns [game with the new state, number from 0 to 1]. */
export function roll(game) {
  const [rng, n] = next(game.rng);
  return [{ ...game, rng }, n];
}

/** A shuffled copy of a list, and the state after shuffling. */
export function shuffle(list, state) {
  const out = [...list];
  let s = state;
  for (let i = out.length - 1; i > 0; i--) {
    let n;
    [s, n] = next(s);
    const j = Math.floor(n * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return [out, s];
}

/** Today's date as a seed (20261227), in the player's own time zone. */
export function dailySeed(date = new Date()) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}
