// The proof strip at the bottom of the hero: a few live numbers about this very page, so the
// first screen backs up what the page claims. Vitals come from metrics.js (a 'vital' event, so
// the measuring happens once). JavaScript size is the uncompressed size of every script the page
// loaded, read from Resource Timing. The strip keeps its space while waiting, so filling it in
// can't shift the layout.
import { bytes } from './vitals.js';

/** Total decoded size of the scripts (and workers) this page loaded. */
export function scriptBytes(entries) {
  let n = 0;
  for (const e of entries) if (/\.m?js(\?|$)/.test(e.name)) n += e.decodedBodySize || 0;
  return n;
}

export function startProof(strip) {
  if (!strip) return;
  const slot = (k) => strip.querySelector(`[data-proof="${k}"]`);
  document.addEventListener('vital', ({ detail }) => {
    const el = slot(detail.metric);
    if (!el) return;
    el.textContent = detail.text;
    el.dataset.rating = detail.rating || '';
  });
  const js = slot('js');
  const update = () => {
    const n = scriptBytes([...performance.getEntriesByType('resource'), ...performance.getEntriesByType('navigation')]);
    if (n) js.textContent = bytes(n);
  };
  update();
  try { new PerformanceObserver(update).observe({ type: 'resource', buffered: true }); } catch { /* old browser: keeps the first reading */ }
  strip.classList.add('live');
}
