// Draws the hero dot field on an OffscreenCanvas, inside a Web Worker.
// The main thread only forwards pointer positions, so the animation can't slow down
// scrolling, clicks or typing, and the page's INP stays clean while it runs.
import { gridPoints, displace, approach } from './field-math.js';

let ctx, canvas, w = 0, h = 0, dpr = 1;
let pts = new Float32Array(0);
let colors = { dot: '#999', hot: '#b4441f' };
let running = false, still = false;
let target = null;                                 // where the pointer is, or null when it left
const pointer = { x: 0, y: 0, strength: 0 };      // eased copy that the field actually reacts to
let last = 0, frames = 0, fpsSince = 0;
const tmp = new Float32Array(3);

// Safari's workers had no requestAnimationFrame until recently; fall back to a timer.
const nextFrame = self.requestAnimationFrame
  ? (fn) => self.requestAnimationFrame(fn)
  : (fn) => setTimeout(() => fn(performance.now()), 16);

const SPACING = 26;

function resize(width, height, ratio) {
  w = width; h = height; dpr = ratio;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  pts = gridPoints(w, h, SPACING);
}

function draw(t) {
  ctx.clearRect(0, 0, w, h);
  // Cool dots go in one path and one fill call; only the few hot ones are drawn one by one.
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
    const heat = hot[i + 2];
    ctx.globalAlpha = 0.55 + heat * 0.45;
    ctx.beginPath();
    ctx.arc(hot[i], hot[i + 1], 1.3 + heat * 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function tick(now) {
  if (!running) return;
  const dt = last ? Math.min(64, now - last) : 16;
  last = now;
  if (target) {
    pointer.x = pointer.strength > 0.01 ? approach(pointer.x, target.x, dt) : target.x;
    pointer.y = pointer.strength > 0.01 ? approach(pointer.y, target.y, dt) : target.y;
  }
  pointer.strength = approach(pointer.strength, target ? 1 : 0, dt, 140);
  draw(now);

  frames++;
  if (now - fpsSince >= 1000) {
    self.postMessage({ type: 'fps', fps: Math.round((frames * 1000) / (now - fpsSince)) });
    frames = 0; fpsSince = now;
  }
  nextFrame(tick);
}

function start() {
  if (running || still) return;
  running = true; last = 0; frames = 0; fpsSince = performance.now();
  nextFrame(tick);
}

self.onmessage = ({ data }) => {
  switch (data.type) {
    case 'init':
      canvas = data.canvas;
      ctx = canvas.getContext('2d');
      colors = data.colors;
      still = data.still;
      resize(data.width, data.height, data.dpr);
      draw(0);                       // one frame right away, so there's never an empty hero
      self.postMessage({ type: 'ready' });
      start();
      break;
    case 'resize': resize(data.width, data.height, data.dpr); draw(performance.now()); break;
    case 'colors': colors = data.colors; if (!running) draw(performance.now()); break;
    case 'pointer': target = data.x == null ? null : { x: data.x, y: data.y }; break;
    case 'play': start(); break;
    case 'pause': running = false; break;
    case 'still':
      still = data.still;
      if (still) { running = false; pointer.strength = 0; draw(0); } else start();
      break;
  }
};
