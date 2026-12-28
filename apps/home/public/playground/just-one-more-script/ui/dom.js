// Small DOM helpers shared by the screens. Text only goes in with textContent.
import { LINES } from '../engine/vitals.js';

export const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
export const field = (root, name) => /** @type {HTMLElement} */ (root.querySelector(`[data-field="${name}"]`));

/** An element with a class and text. */
export function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** A button that runs fn on click. */
export function button(label, cls, fn, small) {
  const b = el('button', cls);
  b.type = 'button';
  b.append(document.createTextNode(label));
  if (small) b.append(el('small', null, small));
  b.addEventListener('click', fn);
  return b;
}

export const RATING_WORDS = { 'good': 'Good', 'needs-improvement': 'Needs work', 'poor': 'Fails' };

export function format(metric, v) {
  if (metric === 'LCP') return `${(v / 1000).toFixed(2)} s`;
  if (metric === 'CLS') return v.toFixed(2);
  if (metric === 'INP') return `${v} ms`;
  if (metric === 'weight') return v >= 1000 ? `${(v / 1000).toFixed(1)} MB` : `${v} KB`;
  return String(v);
}

/** Where the marker sits on a meter: the middle third is "needs work". */
export function position(metric, v) {
  const [good, poor] = LINES[metric];
  const t = v <= good ? (v / good) / 3 : v <= poor ? 1 / 3 + ((v - good) / (poor - good)) / 3 : 2 / 3 + Math.min(1, (v - poor) / poor) / 3;
  return `${(Math.min(1, Math.max(0, t)) * 100).toFixed(1)}%`;
}

/** Tells screen readers what just happened, once. */
export function announce(text) {
  const a = $('announce');
  a.textContent = '';
  requestAnimationFrame(() => { a.textContent = text; });
}
