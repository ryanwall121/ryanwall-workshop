// Ryan Wall Workshop home page. Everything here is an enhancement: with JavaScript off,
// the page still reads fine and every link works.
import { startField } from './js/field.js';
import { startMetrics } from './js/metrics.js';
import { startPalette } from './js/palette.js';
import { startPolish } from './js/polish.js';

// Keep the copyright year current.
const year = document.getElementById('year');
if (year) year.textContent = String(new Date().getFullYear());

// Hide each "nothing here yet" note once its list has items.
for (const note of document.querySelectorAll('[data-empty-for]')) {
  const list = document.getElementById(note.dataset.emptyFor);
  if (list && list.children.length > 0) note.hidden = true;
}

// Each feature starts on its own, so one failing (an old browser, say) can't take the others down.
const fps = document.querySelector('[data-fps]');
const features = {
  field: () => startField(document.getElementById('field'), document.querySelector('.hero'), {
    onFps: (n) => { if (fps) fps.textContent = `${n} fps, drawn in a Web Worker`; },
    onState: (state) => {
      // Say what the dots actually do on this device, instead of promising something they won't do.
      const hint = document.querySelector('.hero-hint');
      if (hint) {
        // Same length, one line, and visibility instead of display: swapping the text mustn't shift the layout.
        hint.style.visibility = state === 'unsupported' || state === 'error' ? 'hidden' : '';
        if (state === 'still') hint.textContent = 'Less motion is on, so the dots just light up under your pointer.';
      }
      if (fps && state === 'still') fps.textContent = 'The dot field is drawn in a Web Worker, holding still because your system asks for reduced motion.';
    },
  }),
  metrics: () => startMetrics(document.getElementById('metrics')),
  polish: () => startPolish(),
  palette: () => startPalette(document.getElementById('palette'), document.getElementById('palette-open')),
};
for (const [name, start] of Object.entries(features)) {
  try { start(); } catch (err) { console.error(`[workshop] ${name} failed to start`, err); }
}
