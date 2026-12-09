// Light / dark theme switch. theme-init.js applies a saved choice before first paint;
// this module adds the header button, the palette commands and the circle wipe.
// The wipe uses the View Transitions API: the browser snapshots the page, we swap the
// theme, then clip the new snapshot to a circle growing from the button.

const KEY = 'theme';
// Looked up when used, not at import, so the pure helpers below can be tested in Node.
const root = () => document.documentElement;
const systemDark = { get matches() { return matchMedia('(prefers-color-scheme: dark)').matches; } };
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 'light' | 'dark' | 'system' from whatever is in storage. Anything else counts as 'system'. */
export function parseChoice(stored) {
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

/** What the page actually shows for a choice. */
export function resolveTheme(choice, isSystemDark) {
  return choice === 'system' ? (isSystemDark ? 'dark' : 'light') : choice;
}

function readChoice() {
  try { return parseChoice(localStorage.getItem(KEY)); } catch { return 'system'; }
}

export const currentTheme = () => resolveTheme(readChoice(), systemDark.matches);

function apply(choice) {
  if (choice === 'system') delete root().dataset.theme;
  else root().dataset.theme = choice;
  try { choice === 'system' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, choice); } catch { /* not saved, still applied */ }
  // Browser chrome color: with an explicit choice both <meta> tags show that theme.
  const shown = resolveTheme(choice, systemDark.matches);
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.dataset.system ??= meta.content;
    meta.content = choice === 'system' ? meta.dataset.system : shown === 'dark' ? '#16181d' : '#f6f3ee';
  }
  syncButton();
  document.dispatchEvent(new CustomEvent('themechange', { detail: { theme: shown } }));
}

let button = null;
function syncButton() {
  if (!button) return;
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  button.setAttribute('aria-label', `Switch to ${next} theme`);
  button.dataset.next = next;
}

/** Switch themes. With an origin point (the button) the new theme wipes out from it in a circle. */
export function setTheme(choice, origin) {
  if (resolveTheme(choice, systemDark.matches) === currentTheme() || !document.startViewTransition || reduceMotion()) {
    apply(choice);
    return;
  }
  const x = origin?.x ?? innerWidth / 2, y = origin?.y ?? innerHeight / 2;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root().classList.add('theme-wipe');
  const vt = document.startViewTransition(() => apply(choice));
  vt.ready.then(() => root().animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
    { duration: 550, easing: 'cubic-bezier(.2,.7,.2,1)', pseudoElement: '::view-transition-new(root)' },
  )).catch(() => {});
  vt.finished.finally(() => root().classList.remove('theme-wipe'));
}

export function startTheme(btn) {
  button = btn;
  if (button) {
    syncButton();
    button.addEventListener('click', () => {
      const r = button.getBoundingClientRect();
      setTheme(button.dataset.next, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    });
    button.hidden = false;
  }
  // Following the system: keep the button label right when the OS flips.
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (readChoice() === 'system') apply('system'); });
}
