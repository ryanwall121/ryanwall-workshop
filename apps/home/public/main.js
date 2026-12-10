// Ryan Wall Workshop home page. Everything here is an enhancement: with JavaScript off,
// the page still reads fine and every link works.
//
// Load order, so the first screen paints before any of the extras compete with it:
// 1. Now: the hero's stack and zoom (showcase.js), the only script the first screen uses.
// 2. After the first paint: everything else (search, theme switch, vitals panel, X-ray...).
//    Their buttons keep their space while hidden, so starting late can't shift the layout.
// 3. After the page has loaded and the browser is idle: the dot field and its Web Worker,
//    which is pure decoration and the heaviest thing on the page.
import { startShowcase } from './js/showcase.js';

// Keep the copyright year current.
const year = document.getElementById('year');
if (year) year.textContent = String(new Date().getFullYear());

// Hide each "nothing here yet" note once its list has items.
for (const note of document.querySelectorAll('[data-empty-for]')) {
  const list = document.getElementById(note.dataset.emptyFor);
  if (list && list.children.length > 0) note.hidden = true;
}

// Each feature starts on its own, so one failing (an old browser, say) can't take the others down.
function run(features) {
  for (const [name, start] of Object.entries(features)) {
    try { start(); } catch (err) { console.error(`[workshop] ${name} failed to start`, err); }
  }
}

run({ showcase: () => startShowcase() });

/** Resolves once the browser reports the first contentful paint. Falls back to two animation frames
 *  (the second starts after the first is on screen) where Paint Timing isn't supported. */
const afterPaint = () => new Promise((resolve) => {
  const frames = () => requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  if (!PerformanceObserver.supportedEntryTypes?.includes('paint')) { frames(); return; }
  new PerformanceObserver((list, obs) => {
    if (list.getEntries().some((e) => e.name === 'first-contentful-paint')) { obs.disconnect(); frames(); }
  }).observe({ type: 'paint', buffered: true });
  setTimeout(resolve, 3000); // never leave the page without its features
});
/** Resolves after the load event, once the browser has a quiet moment (or after a second at most). */
const afterLoadIdle = () => new Promise((resolve) => {
  const idle = () => (window.requestIdleCallback ? requestIdleCallback(() => resolve(), { timeout: 1000 }) : setTimeout(resolve, 1));
  if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
});

afterPaint().then(async () => {
  // Fetched in parallel. A module that fails to load only takes its own feature down.
  const load = (path) => import(path).catch((err) => { console.error(`[workshop] ${path} failed to load`, err); return null; });
  const [metrics, palette, polish, theme, tips, details, story, xray] = await Promise.all([
    load('./js/metrics.js'), load('./js/palette.js'), load('./js/polish.js'), load('./js/theme.js'),
    load('./js/tips.js'), load('./js/details.js'), load('./js/story.js'), load('./js/xray.js'),
    load('./js/header.js'), // starts itself: the sticky header shrinks once the hero scrolls away
  ]);
  const addCommands = (fn) => palette?.addCommands(fn);
  run({
    metrics: () => metrics.startMetrics(document.getElementById('metrics')),
    polish: () => polish.startPolish(),
    theme: () => {
      theme.startTheme(document.getElementById('theme-toggle'));
      addCommands(() => {
        const explicit = document.documentElement.dataset.theme;
        const next = theme.currentTheme() === 'dark' ? 'light' : 'dark';
        return [
          { id: 'theme', label: `Switch to ${next} theme`, keywords: 'theme dark light mode colors', run: () => theme.setTheme(next) },
          ...(explicit ? [{ label: 'Match my system theme', keywords: 'theme auto os default', run: () => theme.setTheme('system') }] : []),
        ];
      });
    },
    tips: () => tips.startTips(),
    details: () => {
      details.startDetails(document.getElementById('tool-sheet'));
      addCommands(() => [...document.querySelectorAll('.card [data-details]:not([hidden])')].map((b) => ({
        label: `${b.closest('.card').querySelector('h3').textContent.trim()}: how it's built`,
        keywords: 'details build notes architecture',
        run: () => b.click(),
      })));
    },
    story: () => story.startStory(document.getElementById('story')),
    xray: () => {
      const x = xray.startXray({ toggles: [...document.querySelectorAll('[data-xray-toggle]')] });
      addCommands(() => [{
        id: 'xray',
        label: x.isOn() ? 'Hide accessibility X-ray' : 'Show accessibility X-ray',
        keywords: 'a11y wcag screen reader landmarks headings tab order audit',
        run: () => x.set(!x.isOn()),
      }]);
    },
    actions: () => addCommands(() => [
      {
        label: 'Copy link to this page', keywords: 'share url clipboard',
        run: () => navigator.clipboard.writeText(location.origin + location.pathname)
          .then(() => palette.toast('Link copied'), () => palette.toast('Your browser blocked the clipboard')),
      },
      { label: 'Back to top', keywords: 'top start home scroll', run: () => { scrollTo({ top: 0 }); document.querySelector('.brand').focus({ preventScroll: true }); } },
    ]),
    palette: () => palette.startPalette(document.getElementById('palette'), document.getElementById('palette-open')),
  });
});

afterLoadIdle().then(async () => {
  const fps = document.querySelector('[data-fps]');
  const field = await import('./js/field.js').catch(() => null);
  run({
    field: () => field.startField(document.getElementById('field'), document.querySelector('.hero'), {
      onFps: (n) => { if (fps) fps.textContent = `${n} fps, drawn in a Web Worker`; },
      onState: (state) => {
        // Say what the dots actually do on this device, instead of promising something they won't do.
        if (fps && state === 'still') fps.textContent = 'The dot field is drawn in a Web Worker, holding still because your system asks for reduced motion.';
      },
    }),
  });
});
