// Plays Just One More Script by trying every combination of fixes each round and keeping the best.
// Used by the unit tests (to prove the game can be won) and the browser test (to play a full game).
import * as M from '../public/playground/just-one-more-script/model.js';

/** Lower is better: failing meters first, then amber ones, then goodwill, then raw numbers. */
export function score(game) {
  const m = M.measure(game.items);
  const r = Object.keys(M.LINES).map((k) => M.rate(k, m[k]));
  return r.filter((x) => x === 'poor').length * 1e6 + r.filter((x) => x !== 'good').length * 1e4
    - game.goodwill * 10 + m.LCP / 1000 + m.INP / 100 + m.CLS * 10;
}

/** The best fixes for this round, as [itemId, fixId] pairs. Never pushes back. */
export function bestMoves(game) {
  let best = { s: score(game), moves: [] };
  const walk = (g, moves) => {
    const s = score(g);
    if (s < best.s) best = { s, moves };
    if (!g.fixesLeft) return;
    for (const item of g.items) {
      for (const f of M.fixesFor(item)) {
        if (f === 'pushBack') continue;
        walk(M.applyFix(g, item.id, f), [...moves, [item.id, f]]);
      }
    }
  };
  walk(game, []);
  return best.moves;
}

/** Plays a whole game. Returns the finished game and the moves made each round. */
export function playThrough() {
  let g = M.startRound(M.newGame());
  const rounds = [];
  for (;;) {
    const moves = bestMoves(g);
    for (const [i, f] of moves) g = M.applyFix(g, i, f);
    rounds.push(moves);
    g = M.ship(g);
    if (g.phase !== 'result') return { game: g, rounds };
    g = M.nextRound(g);
  }
}
