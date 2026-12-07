// Geometry for the hero's dot field. Pure functions shared by the worker that draws it
// (field-worker.js) and the tests (test/field.test.js).

/** Grid points that fill w x h, centered so the margins match on both sides. */
export function gridPoints(w, h, spacing) {
  const cols = Math.floor(w / spacing) + 1;
  const rows = Math.floor(h / spacing) + 1;
  const ox = (w - (cols - 1) * spacing) / 2;
  const oy = (h - (rows - 1) * spacing) / 2;
  const pts = new Float32Array(cols * rows * 2);
  let k = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      pts[k++] = ox + c * spacing;
      pts[k++] = oy + r * spacing;
    }
  }
  return pts;
}

export const DEFAULTS = { drift: 3, radius: 150, push: 26 };

/**
 * Where a grid point is drawn at time t (ms), and how "hot" it is (0..1).
 * Two layers: a slow drift from overlapping sine waves, so the grid breathes,
 * and a push away from the pointer that falls off smoothly to zero at `radius`.
 * Writes into `out` ([x, y, heat]) to avoid allocating thousands of arrays per frame.
 * @param {{x:number,y:number,strength:number}|null} pointer strength 0..1 eases in and out
 */
export function displace(x, y, t, pointer, out, o = DEFAULTS) {
  let dx = Math.sin(y * 0.013 + t * 0.0006) * o.drift + Math.sin((x + y) * 0.007 - t * 0.0004) * o.drift * 0.6;
  let dy = Math.cos(x * 0.011 - t * 0.0005) * o.drift;
  let heat = 0;
  if (pointer && pointer.strength > 0) {
    const vx = x - pointer.x, vy = y - pointer.y;
    const d = Math.hypot(vx, vy);
    if (d < o.radius) {
      const f = (1 - d / o.radius) ** 2 * pointer.strength; // 1 at the pointer, 0 at the edge
      // At d = 0 there is no direction to push in; leave the point where it is.
      if (d > 0.0001) {
        dx += (vx / d) * f * o.push;
        dy += (vy / d) * f * o.push;
      }
      heat = f;
    }
  }
  out[0] = x + dx;
  out[1] = y + dy;
  out[2] = heat;
  return out;
}

/** Frame-rate independent easing toward a target: same feel at 60 Hz and 144 Hz. */
export function approach(current, target, dtMs, halfLifeMs = 90) {
  return target + (current - target) * Math.pow(0.5, dtMs / halfLifeMs);
}
