#!/usr/bin/env node
// The one workshop header and footer. Every page that has the markers
//   <!-- site-header -->  ...  <!-- /site-header -->
//   <!-- site-footer -->  ...  <!-- /site-footer -->
// gets the same markup written between them, so the look and links can't drift apart.
//
//   npm run headers           rewrite every page's header and footer
//   npm run headers -- --check  only report pages that are out of date (the tests run this)
//
// Root domain pages (apps/home) get relative links and data-sticky (styles.css, js/header.js).
// Subdomain sites get full links back to ryanwallworkshop.com and a header that scrolls away.
//
// Per-page options go in the opening marker as JSON:
//   <!-- site-header {"local":[["SEO Tools","/"]]} -->   extra links to this site's own pages, shown first
//   <!-- site-header {"compactAfter":".hero"} -->        shrink once this element scrolls away (sticky pages)
// The home page (apps/home/public/index.html) keeps a hand-written header because its nav carries
// the search and theme buttons; test/site-header.test.js checks it still matches the shared look.

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HOME = 'https://ryanwallworkshop.com';

/** The workshop's main links, in order. Paths are on the root domain. */
export const NAV = [
  ['Tools', '/#tools'],
  ['Case studies', '/case-studies/'],
  ['Game', '/playground/just-one-more-script/'],
  ['About', '/#about'],
];

/** Icons for the header buttons. The theme button shows the moon or the sun (styles.css). */
export const ICONS = {
  moon: '<svg class="i-moon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  sun: '<svg class="i-sun" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  menu: '<svg class="i-menu" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Header markup for one page.
 * @param {object} o
 * @param {boolean} [o.root]          true on the root domain: relative links and a sticky header
 * @param {string}  [o.path]          the page's URL path, to mark the current link
 * @param {[string,string][]} [o.local]  links to this site's own pages, shown before the main links
 * @param {string}  [o.compactAfter]  CSS selector; sticky header shrinks once it scrolls away
 */
export function renderHeader({ root = false, path = '/', local = [], compactAfter } = {}) {
  const base = root ? '' : HOME;
  // Mark the current page. "/case-studies/" stays current on each case study too.
  const isHere = ([, href], own) => (own ? href === path : root && !href.includes('#') && path.startsWith(href));
  // Phones have room for the logo and about three short links. One main link hides there
  // (class nav-wide, see styles.css): Case studies, or About when Case studies is the current page.
  const wide = NAV.some((l) => isHere(l, false)) ? 'About' : 'Case studies';
  const link = (l, own) => {
    const [label, href] = l;
    const full = own ? href : base + href;
    // Off the main site, "Tools" could read as this site's tools, so it says "All tools" there.
    const text = !own && !root && href === '/#tools' ? 'All tools' : label;
    const cls = !own && label === wide ? ' class="nav-wide"' : '';
    return `          <li${cls}><a href="${esc(full)}"${isHere(l, own) ? ' aria-current="page"' : ''}>${esc(text)}</a></li>`;
  };
  const menuLink = (l, own) => link(l, own).replace(' class="nav-wide"', '').replace(/^ {10}/, '        ');
  const attrs = root ? ` data-sticky${compactAfter ? ` data-compact-after="${esc(compactAfter)}"` : ''}` : '';
  return [
    `  <header class="site-header"${attrs}>`,
    '    <div class="wrap header-row">',
    // With longer links showing, phones also drop the word "Workshop" from the brand to make room.
    `      <a class="brand${local.length || wide === 'About' ? ' brand-short' : ''}" href="${base}/" aria-label="Ryan Wall Workshop home">`,
    '        <img class="brand-mark" src="/favicon.svg" alt="" width="32" height="32">',
    '        <span>Ryan Wall <em>Workshop</em></span>',
    '      </a>',
    '      <nav aria-label="Main" class="header-nav">',
    '        <ul class="nav">',
    ...local.map((l) => link(l, true)),
    ...NAV.map((l) => link(l, false)),
    '        </ul>',
    `        <button type="button" class="icon-btn" data-theme-toggle hidden aria-label="Switch theme">${ICONS.moon}${ICONS.sun}</button>`,
    `        <button type="button" class="icon-btn menu-btn" popovertarget="site-menu" aria-label="Menu">${ICONS.menu}</button>`,
    '      </nav>',
    '    </div>',
    // Every link again, for the phone menu. Hidden until the menu button opens it.
    '    <nav class="site-menu" id="site-menu" popover aria-label="Menu">',
    '      <ul>',
    ...local.map((l) => menuLink(l, true)),
    ...NAV.map((l) => menuLink(l, false)),
    '      </ul>',
    '    </nav>',
    '  </header>',
  ].join('\n');
}

const OPEN = /<!-- site-header(?: (\{.*?\}))? -->/;
const CLOSE = '<!-- /site-header -->';

/** Rewrite the header between the markers. Returns the page unchanged if it has no marker. */
export function stampHeader(html, { root, path }) {
  const m = html.match(OPEN);
  if (!m) return html;
  const end = html.indexOf(CLOSE, m.index);
  if (end === -1) throw new Error(`"${m[0]}" has no closing "${CLOSE}"`);
  const opts = m[1] ? JSON.parse(m[1]) : {};
  const body = renderHeader({ root, path, ...opts });
  return `${html.slice(0, m.index)}${m[0]}\n${body}\n  ${html.slice(end)}`;
}

/** The workshop's sites, linked from every footer. Root-domain paths are relative on the root domain. */
export const SITES = [
  ['Tools', '/#tools'],
  ['Case studies', '/case-studies/'],
  ['SEO tools', 'https://seotools.ryanwallworkshop.com/'],
  ['Real estate tools', 'https://realestate.ryanwallworkshop.com/'],
  ['Component Library', 'https://components.ryanwallworkshop.com/'],
  ['Just One More Script', '/playground/just-one-more-script/'],
];

/** Contact address in every footer. Also in each site's .well-known/security.txt. */
export const EMAIL = 'ryan@ryanwallworkshop.com';

// Written into the page, not filled in by a script, so it works with JavaScript off.
// Bump it in January; the test only checks pages match this file.
export const YEAR = 2026;

/**
 * Footer markup for one page: copyright on the left, every workshop site and a contact link on the right.
 * @param {object} o
 * @param {boolean} [o.root]  true on the root domain: relative links
 * @param {string}  [o.path]  the page's URL path; the home page doesn't link to itself
 */
export function renderFooter({ root = false, path = '/' } = {}) {
  const base = root ? '' : HOME;
  const name = root && path === '/' ? 'Ryan Wall' : `<a href="${base}/">Ryan Wall</a>`;
  const href = (h) => (h.startsWith('/') ? base + h : h);
  return [
    '  <footer class="site-footer">',
    '    <div class="wrap footer-row">',
    `      <p>&copy; ${YEAR} ${name}</p>`,
    '      <nav aria-label="Workshop sites">',
    '        <ul class="footer-nav">',
    ...SITES.map(([label, h]) => `          <li><a href="${esc(href(h))}">${esc(label)}</a></li>`),
    `          <li><a href="mailto:${EMAIL}">Contact</a></li>`,
    '        </ul>',
    '      </nav>',
    '    </div>',
    '  </footer>',
  ].join('\n');
}

const F_OPEN = '<!-- site-footer -->';
const F_CLOSE = '<!-- /site-footer -->';

/** Rewrite the footer between the markers. Returns the page unchanged if it has no marker. */
export function stampFooter(html, { root, path }) {
  const start = html.indexOf(F_OPEN);
  if (start === -1) return html;
  const end = html.indexOf(F_CLOSE, start);
  if (end === -1) throw new Error(`"${F_OPEN}" has no closing "${F_CLOSE}"`);
  return `${html.slice(0, start)}${F_OPEN}\n${renderFooter({ root, path })}\n  ${html.slice(end)}`;
}

const THEME_TAG = '<script src="/site-theme.js"></script>';

/**
 * A page with the shared header needs site-theme.js in its <head>, before the stylesheets: it sets
 * the saved theme before the first paint and wires the header's theme button. Adds it if missing.
 */
export function ensureThemeScript(html) {
  if (!OPEN.test(html) || html.includes(THEME_TAG)) return html;
  let at = html.search(/^[ \t]*<link rel="stylesheet"/m);
  if (at === -1) at = html.search(/^[ \t]*<\/head>/m);
  if (at === -1) return html; // a fragment, not a whole page (tests)
  return `${html.slice(0, at)}  ${THEME_TAG}\n${html.slice(at)}`;
}

/** Header, footer and theme script together: what every page build and the --check run use. */
export const stampShared = (html, page) => ensureThemeScript(stampFooter(stampHeader(html, page), page));

/** site-theme.js is written in apps/home/public and copied to every other site (subdomains can't share files). */
export const THEME_COPIES = ['seotools/public', 'realestate/public', '_template/public', 'components/static'];

/** Every public HTML page in apps/*, with whether it's on the root domain and its URL path. */
export async function listPages(appsDir) {
  const pages = [];
  async function walk(dir, app, pub) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== 'node_modules') await walk(p, app, pub); continue; }
      if (!e.name.endsWith('.html')) continue;
      const rel = relative(pub, p).split(sep).join('/');
      const path = '/' + rel.replace(/(^|\/)index\.html$/, '$1');
      pages.push({ file: p, app, root: app === 'home', path });
    }
  }
  for (const app of await readdir(appsDir)) {
    // static/ is the Component Library's source for files its build copies as they are (404.html).
    for (const dir of ['public', 'static']) {
      const pub = join(appsDir, app, dir);
      try { await walk(pub, app, pub); } catch (err) { if (err.code !== 'ENOENT') throw err; }
    }
  }
  return pages;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const apps = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps');
  const check = process.argv.includes('--check');
  const stale = [];
  for (const page of await listPages(apps)) {
    const html = await readFile(page.file, 'utf8');
    const out = stampShared(html, page);
    if (out === html) continue;
    stale.push(relative(apps, page.file));
    if (!check) await writeFile(page.file, out);
  }
  const themeSrc = await readFile(join(apps, 'home', 'public', 'site-theme.js'), 'utf8');
  for (const dir of THEME_COPIES) {
    const file = join(apps, dir, 'site-theme.js');
    const now = await readFile(file, 'utf8').catch(() => null);
    if (now === themeSrc) continue;
    stale.push(relative(apps, file));
    if (!check) await writeFile(file, themeSrc);
  }
  if (check && stale.length) { console.error(`Header or footer out of date (run npm run headers):\n  ${stale.join('\n  ')}`); process.exit(1); }
  console.log(check ? 'All headers and footers up to date.' : `Updated ${stale.length} page(s).`);
}
