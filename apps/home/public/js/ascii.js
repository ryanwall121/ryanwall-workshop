// ASCII mode: the same scene, drawn as characters. Pure functions; tested in test/ascii.test.js.
// The worker drops every dot into a cell of a character grid, adds up how much "ink" each
// cell got, and picks a character whose density matches.

// Light to heavy. Space first, so empty cells draw nothing.
export const RAMP = ' .:-=+*#%@';

/** 0..1 ink -> a ramp index. Anything above zero shows at least a dot, so sparse areas don't vanish. */
export function rampIndex(ink, ramp = RAMP) {
  if (!(ink > 0)) return 0;
  return Math.max(1, Math.min(ramp.length - 1, Math.round(ink * (ramp.length - 1))));
}

/**
 * A grid of cells for a w x h canvas: ink per cell, plus heat (how much of it came from
 * dots near the pointer or in the portrait, which get the accent color).
 */
export function makeGrid(w, h, cellW, cellH) {
  const cols = Math.max(1, Math.ceil(w / cellW)), rows = Math.max(1, Math.ceil(h / cellH));
  return { cols, rows, cellW, cellH, ink: new Float32Array(cols * rows), heat: new Float32Array(cols * rows) };
}

export function clearGrid(g) { g.ink.fill(0); g.heat.fill(0); }

/** Add one dot. Dots outside the canvas are dropped instead of piling up on the edge cells. */
export function deposit(g, x, y, ink, heat = 0) {
  const c = Math.floor(x / g.cellW), r = Math.floor(y / g.cellH);
  if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) return;
  const k = r * g.cols + c;
  g.ink[k] += ink;
  g.heat[k] = Math.max(g.heat[k], heat);
}
