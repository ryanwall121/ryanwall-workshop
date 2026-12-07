// Draws the hero on an OffscreenCanvas, inside a Web Worker:
//   - a grid of dots that drift and lean away from the pointer
//   - a portrait made of particles (a dithered photo, or the RW mark until there is one),
//     which flies in on load and explodes when the hero is clicked
//   - an ASCII mode that draws all of the above as characters
// The main thread only forwards pointer positions, clicks and settings, so none of this
// can slow down scrolling, clicks or typing, and the page's INP stays clean while it runs.
import { gridPoints, displace, approach } from './field-math.js';
import { levels, dither, luminance, portraitBox, targetsFrom, step, burst, unrest } from './portrait-math.js';
import { RAMP, rampIndex, makeGrid, clearGrid, deposit } from './ascii.js';

let ctx, canvas, w = 0, h = 0, dpr = 1;
let pts = new Float32Array(0);            // grid dots
let parts = new Float32Array(0);          // portrait particles: x, y, vx, vy, tx, ty
let colors = { dot: '#999', hot: '#b4441f', ink: '#1d1f24' };
let dark = false, still = false, running = false, ascii = false;
let portraitUrl = null, source = null;    // source: { kind, bitmap? } once loaded
let target = null;                        // where the pointer is, or null when it left
const pointer = { x: 0, y: 0, strength: 0 };
let last = 0, frames = 0, fpsSince = 0, unrestSince = 0;
const tmp = new Float32Array(3);

const nextFrame = self.requestAnimationFrame
  ? (fn) => self.requestAnimationFrame(fn)
  : (fn) => setTimeout(() => fn(performance.now()), 16);

const SPACING = 26;
const CELL = 6;                           // portrait resolution: one particle per 6 px cell
const ASCII_W = 7, ASCII_H = 12;

/* ---------- portrait ---------- */

async function loadSource() {
  if (portraitUrl) {
    try {
      const res = await fetch(portraitUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { kind: 'photo', bitmap: await createImageBitmap(await res.blob()) };
    } catch (err) {
      self.postMessage({ type: 'warn', message: `portrait ${portraitUrl} failed (${err.message}); using the RW mark` });
    }
  }
  return { kind: 'mark' };
}

/** Rasterize the source into a cols x rows grid of ink values, 0..1. */
function sample(cols, rows) {
  const c = new OffscreenCanvas(cols, rows);
  const g = c.getContext('2d', { willReadFrequently: true });
  if (source.kind === 'photo') {
    // "cover" fit: fill the box, crop what doesn't fit, keep the face centered.
    const b = source.bitmap;
    const s = Math.max(cols / b.width, rows / b.height);
    g.drawImage(b, (cols - b.width * s) / 2, (rows - b.height * s) / 2, b.width * s, b.height * s);
    return levels(luminance(g.getImageData(0, 0, cols, rows).data, dark));
  }
  // The RW mark: rounded square outline with the letters inside, drawn in black on transparent.
  const r = Math.min(cols, rows) * 0.16, inset = Math.max(1.5, cols * 0.04);
  g.lineWidth = Math.max(1.5, cols * 0.05);
  g.beginPath();
  g.roundRect(inset, inset, cols - inset * 2, rows - inset * 2, r);
  // A soft shaded fill behind the letters, so the dithering has some grey to work with.
  const shade = g.createLinearGradient(0, 0, cols, rows);
  shade.addColorStop(0, 'rgba(0,0,0,.14)');
  shade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = shade;
  g.fill();
  g.fillStyle = '#000';
  g.stroke();
  g.font = `800 ${Math.round(rows * 0.46)}px system-ui, -apple-system, "Segoe UI", Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('RW', cols / 2, rows * 0.53);
  return luminance(g.getImageData(0, 0, cols, rows).data);
}

function buildPortrait(fromScratch) {
  const box = source && portraitBox(w, h, source.kind === 'photo' ? source.bitmap.width / source.bitmap.height : 1);
  if (!box) { parts = new Float32Array(0); return; }
  const cols = Math.max(8, Math.round(box.w / CELL)), rows = Math.max(8, Math.round(box.h / CELL));
  const targets = targetsFrom(dither(sample(cols, rows), cols, rows), cols, rows, box);
  const n = targets.length / 2;
  const next = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const o = i * 6;
    next[o + 4] = targets[i * 2];
    next[o + 5] = targets[i * 2 + 1];
    if (!fromScratch && i * 6 < parts.length) {
      // Same particle, new home (resize or theme change): it travels there instead of teleporting.
      next[o] = parts[o]; next[o + 1] = parts[o + 1]; next[o + 2] = parts[o + 2]; next[o + 3] = parts[o + 3];
    } else if (still) {
      next[o] = next[o + 4]; next[o + 1] = next[o + 5];
    } else {
      // Fly in from anywhere on the canvas.
      next[o] = Math.random() * w; next[o + 1] = Math.random() * h;
    }
  }
  parts = next;
  self.postMessage({ type: 'portrait', kind: source.kind, count: n });
}

/* ---------- drawing ---------- */

function resize(width, height, ratio) {
  w = width; h = height; dpr = ratio;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  pts = gridPoints(w, h, SPACING);
  grid = null;
  if (source) buildPortrait(false);
}

function speedHeat(i) { return Math.min(1, Math.hypot(parts[i + 2], parts[i + 3]) / 500); }

function drawDots(t) {
  ctx.clearRect(0, 0, w, h);
  // Cool grid dots: one path, one fill. Only hot ones are drawn one by one.
  ctx.fillStyle = colors.dot;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  const hot = [];
  for (let i = 0; i < pts.length; i += 2) {
    displace(pts[i], pts[i + 1], t, pointer, tmp);
    if (tmp[2] > 0.02) { hot.push(tmp[0], tmp[1], tmp[2]); continue; }
    ctx.moveTo(tmp[0] + 1.3, tmp[1]);
    ctx.arc(tmp[0], tmp[1], 1.3, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.fillStyle = colors.hot;
  for (let i = 0; i < hot.length; i += 3) {
    ctx.globalAlpha = 0.55 + hot[i + 2] * 0.45;
    ctx.beginPath();
    ctx.arc(hot[i], hot[i + 1], 1.3 + hot[i + 2] * 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Portrait particles: resting ones in the ink color as one path; fast ones (mid-explosion) glow.
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = colors.ink;
  ctx.beginPath();
  const fast = [];
  for (let i = 0; i < parts.length; i += 6) {
    const heat = speedHeat(i);
    if (heat > 0.15) { fast.push(parts[i], parts[i + 1], heat); continue; }
    ctx.rect(parts[i] - 1.25, parts[i + 1] - 1.25, 2.5, 2.5);
  }
  ctx.fill();
  ctx.fillStyle = colors.hot;
  for (let i = 0; i < fast.length; i += 3) {
    ctx.globalAlpha = 0.5 + fast[i + 2] * 0.5;
    ctx.fillRect(fast[i] - 1.4, fast[i + 1] - 1.4, 2.8, 2.8);
  }
  ctx.globalAlpha = 1;
}

// ASCII: a glyph atlas (every ramp character in each of the three colors) is drawn once;
// each frame is then just drawImage calls copying glyphs, far cheaper than fillText per cell.
let atlas = null, grid = null;
function buildAtlas() {
  const cw = ASCII_W * dpr, ch = ASCII_H * dpr;
  atlas = new OffscreenCanvas(Math.ceil(cw * RAMP.length), Math.ceil(ch * 3));
  const g = atlas.getContext('2d');
  g.font = `600 ${Math.round(ASCII_H * dpr * 0.95)}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [colors.dot, colors.ink, colors.hot].forEach((color, row) => {
    g.fillStyle = color;
    for (let i = 1; i < RAMP.length; i++) g.fillText(RAMP[i], (i + 0.5) * cw, (row + 0.5) * ch);
  });
}

function drawAscii(t) {
  if (!atlas) buildAtlas();
  if (!grid) grid = makeGrid(w, h, ASCII_W, ASCII_H);
  clearGrid(grid);
  for (let i = 0; i < pts.length; i += 2) {
    displace(pts[i], pts[i + 1], t, pointer, tmp);
    deposit(grid, tmp[0], tmp[1], 0.18 + tmp[2] * 0.8, tmp[2]);
  }
  for (let i = 0; i < parts.length; i += 6) deposit(grid, parts[i], parts[i + 1], 0.45, Math.max(0.36, speedHeat(i)));

  ctx.clearRect(0, 0, w, h);
  const cw = ASCII_W * dpr, ch = ASCII_H * dpr;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);     // copy glyphs in device pixels, so they stay crisp
  ctx.globalAlpha = 0.85;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const k = r * grid.cols + c;
      const idx = rampIndex(grid.ink[k]);
      if (!idx) continue;
      const heat = grid.heat[k];
      const color = heat > 0.5 ? 2 : heat > 0.3 ? 1 : 0;
      ctx.drawImage(atlas, idx * cw, color * ch, cw, ch, Math.round(c * cw), Math.round(r * ch), cw, ch);
    }
  }
  ctx.restore();
}

function draw(t) { (ascii ? drawAscii : drawDots)(t); }

/* ---------- loop ---------- */

function tick(now) {
  if (!running) return;
  const dt = last ? Math.min(64, now - last) : 16;
  last = now;
  if (target) {
    pointer.x = pointer.strength > 0.01 ? approach(pointer.x, target.x, dt) : target.x;
    pointer.y = pointer.strength > 0.01 ? approach(pointer.y, target.y, dt) : target.y;
  }
  pointer.strength = approach(pointer.strength, target ? 1 : 0, dt, 140);
  step(parts, dt / 1000, pointer);
  draw(now);

  frames++;
  if (now - fpsSince >= 1000) {
    self.postMessage({ type: 'fps', fps: Math.round((frames * 1000) / (now - fpsSince)) });
    frames = 0; fpsSince = now;
  }
  // How settled the portrait is, a few times a second. The page doesn't need it; the tests do.
  if (now - unrestSince >= 200) { self.postMessage({ type: 'unrest', value: unrest(parts) }); unrestSince = now; }
  nextFrame(tick);
}

function start() {
  if (running || still) return;
  running = true; last = 0; frames = 0; fpsSince = performance.now();
  nextFrame(tick);
}

function settle() {
  // Reduced motion: everything at rest, one frame.
  for (let i = 0; i < parts.length; i += 6) { parts[i] = parts[i + 4]; parts[i + 1] = parts[i + 5]; parts[i + 2] = parts[i + 3] = 0; }
  pointer.strength = 0;
  draw(0);
}

self.onmessage = async ({ data }) => {
  switch (data.type) {
    case 'init':
      canvas = data.canvas;
      ctx = canvas.getContext('2d');
      colors = data.colors; still = data.still; dark = data.dark; portraitUrl = data.portrait || null; ascii = !!data.ascii;
      resize(data.width, data.height, data.dpr);
      draw(0);                       // grid right away, so there's never an empty hero
      self.postMessage({ type: 'ready' });
      start();
      source = await loadSource();
      buildPortrait(true);
      if (still) settle();
      break;
    case 'resize': resize(data.width, data.height, data.dpr); atlas = null; if (still) settle(); else draw(performance.now()); break;
    case 'colors':
      colors = data.colors; dark = data.dark; atlas = null;
      if (source?.kind === 'photo') buildPortrait(false); // light and dark use opposite ink
      if (!running) draw(performance.now());
      break;
    case 'pointer': target = data.x == null ? null : { x: data.x, y: data.y }; break;
    case 'burst': if (!still) burst(parts, data.x, data.y); break;
    case 'ascii': ascii = data.on; if (!running) draw(0); break;
    case 'play': start(); break;
    case 'pause': running = false; break;
    case 'still':
      still = data.still;
      if (still) { running = false; settle(); } else start();
      break;
  }
};
