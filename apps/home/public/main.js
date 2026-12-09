// Ryan Wall Workshop home page. Everything here is an enhancement: with JavaScript off,
// the page still reads fine and every link works.
import { startField } from './js/field.js';
import { startMetrics } from './js/metrics.js';
import { startPalette } from './js/palette.js';
import { startPolish } from './js/polish.js';
import { addCommands, toast } from './js/palette.js';
import { startTheme, setTheme, currentTheme } from './js/theme.js';
import { startTips } from './js/tips.js';
import { startDetails } from './js/details.js';
import { startStory } from './js/story.js';
import { startXray } from './js/xray.js';
import { startProof } from './js/proof.js';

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
  proof: () => startProof(document.getElementById('proof')), // before metrics, so it hears the first readings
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
  theme: () => {
    startTheme(document.getElementById('theme-toggle'));
    addCommands(() => {
      const explicit = document.documentElement.dataset.theme;
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      return [
        { id: 'theme', label: `Switch to ${next} theme`, keywords: 'theme dark light mode colors', run: () => setTheme(next) },
        ...(explicit ? [{ label: 'Match my system theme', keywords: 'theme auto os default', run: () => setTheme('system') }] : []),
      ];
    });
  },
  tips: () => startTips(),
  details: () => {
    startDetails(document.getElementById('tool-sheet'));
    addCommands(() => [...document.querySelectorAll('.card [data-details]:not([hidden])')].map((b) => ({
      label: `${b.closest('.card').querySelector('h3').textContent.trim()}: how it's built`,
      keywords: 'details build notes architecture',
      run: () => b.click(),
    })));
  },
  story: () => startStory(document.getElementById('story')),
  xray: () => {
    const xray = startXray({ toggles: [...document.querySelectorAll('[data-xray-toggle]')] });
    addCommands(() => [{
      id: 'xray',
      label: xray.isOn() ? 'Hide accessibility X-ray' : 'Show accessibility X-ray',
      keywords: 'a11y wcag screen reader landmarks headings tab order audit',
      run: () => xray.set(!xray.isOn()),
    }]);
  },
  actions: () => addCommands(() => [
    {
      label: 'Copy link to this page', keywords: 'share url clipboard',
      run: () => navigator.clipboard.writeText(location.origin + location.pathname)
        .then(() => toast('Link copied'), () => toast('Your browser blocked the clipboard')),
    },
    { label: 'Back to top', keywords: 'top start home scroll', run: () => { scrollTo({ top: 0 }); document.querySelector('.brand').focus({ preventScroll: true }); } },
  ]),
  palette: () => startPalette(document.getElementById('palette'), document.getElementById('palette-open')),
};
for (const [name, start] of Object.entries(features)) {
  try { start(); } catch (err) { console.error(`[workshop] ${name} failed to start`, err); }
}
