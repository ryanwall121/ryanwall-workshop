// "This page, measured": reads this page's own Core Web Vitals and network cost with
// PerformanceObserver and draws them into the #metrics panel as they change.
// Nothing leaves the browser. The math lives in vitals.js; this file is the plumbing.
import { rate, format, position, clsFromShifts, inpFromEvents, tbtFromTasks, bytes } from './vitals.js';

const LABELS = { 'good': 'Good', 'needs-improvement': 'Needs work', 'poor': 'Poor' };

export function startMetrics(root) {
  if (!root || typeof PerformanceObserver === 'undefined') return;
  const supported = new Set(PerformanceObserver.supportedEntryTypes || []);
  const rows = Object.fromEntries([...root.querySelectorAll('[data-metric]')].map((el) => [el.dataset.metric, el]));

  function show(metric, value, note) {
    const row = rows[metric];
    if (!row) return;
    const rating = rate(metric, value);
    row.querySelector('.m-value').textContent = format(metric, value);
    const pill = row.querySelector('.m-rating');
    pill.textContent = rating ? LABELS[rating] : (note || 'Waiting');
    pill.dataset.rating = rating || '';
    row.querySelector('.m-marker').style.setProperty('--pos', position(metric, value));
    row.dataset.state = rating ? 'measured' : 'waiting';
    // Other parts of the page can listen for these readings.
    if (value != null) document.dispatchEvent(new CustomEvent('vital', { detail: { metric, value, text: format(metric, value), rating } }));
  }
  function unsupported(metric) {
    const row = rows[metric];
    if (!row) return;
    row.dataset.state = 'unsupported';
    row.querySelector('.m-rating').textContent = 'Not reported by this browser';
  }
  function observe(type, cb, opts = {}) {
    if (!supported.has(type)) return false;
    try {
      new PerformanceObserver((list) => cb(list.getEntries())).observe({ type, buffered: true, ...opts });
      return true;
    } catch { return false; }
  }

  // TTFB and the network cost come from Navigation and Resource Timing.
  const nav = performance.getEntriesByType('navigation')[0];
  if (nav) show('TTFB', Math.max(0, nav.responseStart - (nav.activationStart || 0)));
  else unsupported('TTFB');

  if (!observe('paint', (es) => { for (const e of es) if (e.name === 'first-contentful-paint') show('FCP', e.startTime); })) unsupported('FCP');

  if (!observe('largest-contentful-paint', (es) => show('LCP', es[es.length - 1].startTime))) unsupported('LCP');

  const shifts = [];
  if (observe('layout-shift', (es) => { shifts.push(...es); show('CLS', clsFromShifts(shifts)); })) show('CLS', 0);
  else unsupported('CLS');

  const events = [];
  const inp = (es) => { events.push(...es); const v = inpFromEvents(events); if (v != null) show('INP', v); };
  // 16 ms is the lowest threshold browsers allow; anything faster is a single frame anyway.
  if (observe('event', inp, { durationThreshold: 16 })) {
    observe('first-input', inp);
    show('INP', null, 'Click something');
  } else unsupported('INP');

  // Saturation: how long the main thread was busy past a single frame.
  const tasks = [];
  if (observe('longtask', (es) => { tasks.push(...es); show('TBT', tbtFromTasks(tasks)); })) show('TBT', 0);
  else unsupported('TBT');

  // Errors stay on this page. Nothing is reported to a server.
  const errors = root.querySelector('[data-errors]');
  let errorCount = 0;
  const noteError = () => {
    errorCount += 1;
    if (errors) errors.textContent = `JavaScript errors on this visit: ${errorCount}. The count stays in this browser.`;
  };
  window.addEventListener('error', noteError);
  window.addEventListener('unhandledrejection', noteError);

  // Page weight. transferSize is 0 for cached files, which is worth saying out loud.
  const weight = root.querySelector('[data-weight]');
  const updateWeight = () => {
    const all = [nav, ...performance.getEntriesByType('resource')].filter(Boolean);
    let total = 0, js = 0, cached = 0;
    for (const e of all) {
      total += e.transferSize || 0;
      if (/\.m?js(\?|$)/.test(e.name)) js += e.transferSize || 0;
      if (e.transferSize === 0 && e.decodedBodySize > 0) cached++;
    }
    if (weight) {
      weight.textContent = `${all.length} requests, ${bytes(total)} over the wire, ${bytes(js)} of it JavaScript`
        + (cached ? ` (${cached} from your cache)` : '') + '.';
    }
  };
  updateWeight();
  observe('resource', updateWeight);
}
