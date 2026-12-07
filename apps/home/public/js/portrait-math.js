// Turning a picture into dots, and moving the dots. Pure functions with no canvas,
// shared by field-worker.js and test/portrait.test.js.

/**
 * Stretch brightness so the darkest 2% become 0 and the brightest 2% become 1.
 * Phone photos are often low-contrast; without this, dithering turns a face into grey static.
 * @param {Float32Array} lum values 0..1, changed in place and returned
 */
export function levels(lum, clip = 0.02) {
  if (lum.length === 0) return lum;
  const sorted = Float32Array.from(lum).sort();
  const lo = sorted[Math.floor(clip * (sorted.length - 1))];
  const hi = sorted[Math.ceil((1 - clip) * (sorted.length - 1))];
  const span = hi - lo;
  for (let i = 0; i < lum.length; i++) lum[i] = span > 1e-6 ? Math.min(1, Math.max(0, (lum[i] - lo) / span)) : (lum[i] >= 0.5 ? 1 : 0);
  return lum;
}

/**
 * Floyd–Steinberg dithering. Each cell is rounded to on/off and the rounding error is
 * pushed to the neighbors that haven't been visited yet (7/16 right, 3/16 down-left,
 * 5/16 down, 1/16 down-right), so the share of "on" cells in any area matches its brightness.
 * Rows alternate direction ("serpentine"), which stops the diagonal worm patterns
 * a one-way scan leaves behind.
 * @param {Float32Array} lum w*h values 0..1 (1 = ink). Not modified.
 * @returns {Uint8Array} 1 where a dot goes
 */
export function dither(lum, w, h) {
  const err = Float32Array.from(lum);
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const ltr = y % 2 === 0;
    for (let i = 0; i < w; i++) {
      const x = ltr ? i : w - 1 - i;
      const k = y * w + x;
      const v = err[k];
      const on = v >= 0.5 ? 1 : 0;
      out[k] = on;
      const e = v - on;
      const dx = ltr ? 1 : -1;
      if (x + dx >= 0 && x + dx < w) err[k + dx] += e * 7 / 16;
      if (y + 1 < h) {
        if (x - dx >= 0 && x - dx < w) err[k + w - dx] += e * 3 / 16;
        err[k + w] += e * 5 / 16;
        if (x + dx >= 0 && x + dx < w) err[k + w + dx] += e * 1 / 16;
      }
    }
  }
  return out;
}

/** RGBA bytes -> perceived brightness 0..1 (Rec. 709 weights), transparent counts as background. */
export function luminance(rgba, invert = false) {
  const n = rgba.length / 4;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = rgba[i * 4 + 3] / 255;
    const l = (0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2]) / 255;
    // ink = how much dot belongs here. Transparent pixels get none either way.
    lum[i] = a * (invert ? l : 1 - l);
  }
  return lum;
}

/**
 * Where the portrait sits in the hero. Desktop: the right side, clear of the text.
 * Narrow screens: no room beside the text, so no portrait (returns null).
 */
export function portraitBox(w, h, aspect = 1) {
  if (w < 760) return null;
  const bh = Math.min(h * 0.74, 400);
  const bw = Math.min(bh * aspect, w * 0.32);
  const realH = bw / aspect;
  return { x: w - bw - Math.max(24, w * 0.06), y: (h - realH) / 2, w: bw, h: realH };
}

/** Positions of the "on" cells, in canvas pixels. */
export function targetsFrom(bits, cols, rows, box) {
  const cw = box.w / cols, ch = box.h / rows;
  const pts = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) if (bits[y * cols + x]) pts.push(box.x + (x + 0.5) * cw, box.y + (y + 0.5) * ch);
  }
  return Float32Array.from(pts);
}

/**
 * Particles live in one flat array, 6 numbers each: x, y, vx, vy, tx, ty (t = target).
 * Each is pulled to its target by a slightly springy spring and pushed away from the pointer.
 * Big frames are split into small steps so a dropped frame can't make the springs explode.
 */
export const PHYSICS = { k: 22, damping: 5.5, pointerRadius: 110, pointerForce: 9000, maxStep: 1 / 120 };

export function step(p, dtSec, pointer = null, o = PHYSICS) {
  let left = Math.min(dtSec, 0.1);
  while (left > 1e-9) {
    const dt = Math.min(left, o.maxStep);
    left -= dt;
    for (let i = 0; i < p.length; i += 6) {
      let ax = o.k * (p[i + 4] - p[i]) - o.damping * p[i + 2];
      let ay = o.k * (p[i + 5] - p[i + 1]) - o.damping * p[i + 3];
      if (pointer && pointer.strength > 0) {
        const vx = p[i] - pointer.x, vy = p[i + 1] - pointer.y;
        const d = Math.hypot(vx, vy);
        if (d < o.pointerRadius && d > 0.0001) {
          const f = (1 - d / o.pointerRadius) ** 2 * o.pointerForce * pointer.strength;
          ax += (vx / d) * f;
          ay += (vy / d) * f;
        }
      }
      // Semi-implicit Euler: update speed first, then move with the new speed. Stable for springs.
      p[i + 2] += ax * dt;
      p[i + 3] += ay * dt;
      p[i] += p[i + 2] * dt;
      p[i + 1] += p[i + 3] * dt;
    }
  }
  return p;
}

/**
 * The explosion: kick every particle away from (x, y), harder the closer it is,
 * with a little random spin so it doesn't look like a perfect ring.
 * @param {() => number} rand injectable so tests are repeatable
 */
export function burst(p, x, y, power = 1400, rand = Math.random) {
  for (let i = 0; i < p.length; i += 6) {
    const vx = p[i] - x, vy = p[i + 1] - y;
    const d = Math.hypot(vx, vy) || 1;
    const f = power * (0.35 + 0.65 * Math.exp(-d / 220)) * (0.6 + 0.8 * rand());
    const spin = (rand() - 0.5) * 0.9;
    const c = Math.cos(spin), s = Math.sin(spin);
    const ux = vx / d, uy = vy / d;
    p[i + 2] += (ux * c - uy * s) * f;
    p[i + 3] += (ux * s + uy * c) * f;
  }
  return p;
}

/** How far the particles are from settled: mean distance to target, in pixels. */
export function unrest(p) {
  if (p.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < p.length; i += 6) sum += Math.hypot(p[i] - p[i + 4], p[i + 1] - p[i + 5]);
  return sum / (p.length / 6);
}
