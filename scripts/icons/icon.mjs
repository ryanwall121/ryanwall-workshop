// Builds the favicon and app icon SVGs from the RW mark. Pure string functions, no I/O,
// so the same code feeds scripts/make-icons.mjs, the tests and the preview page.
import { letters, PALETTE as P, SITES } from './mark.mjs';

// Colors per style. "light" is used for PNG/ICO files and normal browser tabs;
// "dark" kicks in through prefers-color-scheme inside the SVG favicon.
export const STYLES = {
  // The current home page mark, rebuilt from outlines with larger letters.
  tile: {
    light: { tile: P.rust, r: P.white, w: P.white },
    dark: { tile: P.rustLight, r: P.night, w: P.night },
  },
  // Dark tile with a two-tone pair. Lightens a step in dark mode so it doesn't vanish on a dark tab bar.
  duo: {
    light: { tile: P.ink, r: P.paper, w: P.rustLight },
    dark: { tile: '#454b57', r: P.paper, w: P.rustLight },
  },
  // Rust tile with a colored strip along the bottom, like a label on a workbench drawer.
  // The strip is the per-site accent; home gets a darker rust.
  bench: {
    light: { tile: P.rust, r: P.white, w: P.white, bar: '#7a2c12' },
    dark: { tile: P.rustLight, r: P.night, w: P.night, bar: '#7a2c12' },
    hasBar: true,
  },
};

const BAR_PATH = 'M0 24H32V25a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7Z';

function siteBar(style, site, scheme) {
  if (!STYLES[style].hasBar) return null;
  return SITES[site]?.bar ?? STYLES[style][scheme].bar;
}

/** Inner shapes of the 32x32 icon. `cls` adds class names so a <style> block can recolor them. */
function shapes(style, site, scheme, { cls = false, rounded = true } = {}) {
  const c = STYLES[style][scheme];
  const bar = siteBar(style, site, scheme);
  const k = (name) => (cls ? ` class="${name}"` : '');
  const tile = rounded
    ? `<rect${k('t')} width="32" height="32" rx="7" fill="${c.tile}"/>`
    : `<rect${k('t')} width="32" height="32" fill="${c.tile}"/>`;
  const barEl = bar
    ? (rounded ? `<path${k('b')} fill="${bar}" d="${BAR_PATH}"/>` : `<rect${k('b')} y="24" width="32" height="8" fill="${bar}"/>`)
    : '';
  let pair = letters({ cx: 16, cy: bar ? 12.6 : 16, width: bar ? 22 : 24.5, fillR: c.r, fillW: c.w });
  if (cls) pair = pair.replace('<path fill', '<path class="r" fill').replace('<path fill', '<path class="w" fill');
  return tile + barEl + pair;
}

/** The favicon.svg: light colors by default, dark colors when the browser UI is dark. */
export function faviconSvg(style, site) {
  const d = STYLES[style].dark;
  const bar = siteBar(style, site, 'dark');
  const css = `@media (prefers-color-scheme:dark){.t{fill:${d.tile}}.r{fill:${d.r}}.w{fill:${d.w}}${bar ? `.b{fill:${bar}}` : ''}}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><style>${css}</style>${shapes(style, site, 'light', { cls: true })}</svg>\n`;
}

/**
 * Fixed-color SVG for rasterizing. `full` fills the square edge to edge (iOS and Android round
 * the corners themselves); `maskable` also shrinks the mark into the middle 80% safe zone.
 */
export function rasterSvg(style, site, { scheme = 'light', shape = 'rounded' } = {}) {
  if (shape === 'rounded') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${shapes(style, site, scheme)}</svg>`;
  }
  const inner = shapes(style, site, scheme, { rounded: false });
  if (shape === 'full') return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${inner}</svg>`;
  // maskable: background fills everything, the mark sits in the safe zone
  const c = STYLES[style][scheme];
  const bar = siteBar(style, site, scheme);
  const pair = letters({ cx: 16, cy: bar ? 14.6 : 16, width: bar ? 17.5 : 19, fillR: c.r, fillW: c.w });
  const barEl = bar ? `<rect y="23.5" width="32" height="8.5" fill="${bar}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${c.tile}"/>${barEl}${pair}</svg>`;
}

export const THEME = { light: P.paper, dark: P.night };
