// Pure parts of the features added on top of the polish layer: theme, X-ray checks, palette
// recents, the opening ripple, the zoom-in click rules, and HTML that the scripts depend on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseChoice, resolveTheme, cookieChoice, themeCookie } from '../public/js/theme.js';
import { headingIssues, isSmallTarget } from '../public/js/xray.js';
import { withRecent } from '../public/js/palette.js';
import { addRipple, waveAt } from '../public/js/field-math.js';
import { shouldZoom } from '../public/js/showcase.js';
import { PARTS } from '../public/js/story.js';
import { NOTES } from '../public/js/tips.js';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

test('theme: storage values other than light or dark mean "follow the system"', () => {
  assert.equal(parseChoice('dark'), 'dark');
  assert.equal(parseChoice('light'), 'light');
  for (const junk of [null, '', 'DARK', 'system', 'purple']) assert.equal(parseChoice(junk), 'system');
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('light', true), 'light', 'an explicit pick beats the system');
});

test('X-ray: heading levels may go up any amount, but down only one at a time', () => {
  const h = (...levels) => levels.map((level, i) => ({ level, text: `h${i}` }));
  assert.deepEqual(headingIssues(h(1, 2, 3, 2, 3, 2)), []);
  assert.deepEqual(headingIssues(h(1, 2, 2, 1, 2)), []);
  assert.deepEqual(headingIssues(h(1, 2, 4)), ['Heading jumps from H2 to H4 ("h2")']);
  assert.deepEqual(headingIssues(h(2, 3)), ['The first heading is H2, not H1']);
  assert.deepEqual(headingIssues([]), []);
});

test('X-ray: 24px target minimum (WCAG 2.2, 2.5.8), links inside sentences exempt', () => {
  assert.equal(isSmallTarget({ width: 24, height: 24 }), false);
  assert.equal(isSmallTarget({ width: 60, height: 20 }), true);
  assert.equal(isSmallTarget({ width: 60, height: 20 }, true), false);
});

test('palette: recent commands come first, once each, marked Recent', () => {
  const r = (label) => ({ item: { group: 'Do', label }, indices: [] });
  const out = withRecent([r('A'), r('B'), r('C')], ['C', 'gone', 'A']);
  assert.deepEqual(out.map((x) => `${x.item.group}:${x.item.label}`), ['Recent:C', 'Recent:A', 'Do:B']);
  assert.deepEqual(withRecent([r('A')], []).map((x) => x.item.label), ['A']);
  // A command whose label flips keeps its place by id.
  const flip = { item: { group: 'Do', id: 'theme', label: 'Switch to light theme' }, indices: [] };
  assert.equal(withRecent([r('A'), flip], ['theme'])[0].item.label, 'Switch to light theme');
});

test('ripple: lifts dots on the ring, leaves the rest alone, and ends', () => {
  const wave = { x: 0, y: 0, r: 100, width: 40, amp: 1 };
  const on = addRipple(new Float32Array([100, 0, 0]), 100, 0, wave);
  assert.ok(on[0] > 110 && on[2] > 0.8, 'a dot on the ring is pushed outward and lit');
  const off = addRipple(new Float32Array([400, 0, 0]), 400, 0, wave);
  assert.deepEqual([...off], [400, 0, 0], 'far from the ring nothing changes');
  assert.ok(waveAt(0, 800, 400, 600, 200));
  assert.equal(waveAt(-5, 800, 400, 600, 200), null, 'not started yet');
  assert.equal(waveAt(60_000, 800, 400, 600, 200), null, 'finished: off the canvas');
  assert.ok(waveAt(500, 800, 400, 600, 200).amp < waveAt(100, 800, 400, 600, 200).amp, 'fades as it grows');
});

test('zoom into the screen: only plain left clicks on links to a tool', () => {
  const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
  const tool = 'https://realestate.ryanwallworkshop.com/housing-market-map/';
  assert.equal(shouldZoom(click, { href: tool }), true);
  assert.equal(shouldZoom(click, { href: tool, reducedMotion: true }), false, 'reduced motion: just navigate');
  assert.equal(shouldZoom({ ...click, ctrlKey: true }, { href: tool }), false, 'Ctrl+click opens a new tab as usual');
  assert.equal(shouldZoom({ ...click, metaKey: true }, { href: tool }), false);
  assert.equal(shouldZoom({ ...click, shiftKey: true }, { href: tool }), false);
  assert.equal(shouldZoom({ ...click, button: 1 }, { href: tool }), false, 'middle click');
  assert.equal(shouldZoom({ ...click, defaultPrevented: true }, { href: tool }), false);
  assert.equal(shouldZoom(click, { href: '#bench' }), false, 'links within the page scroll instead');
});

test('every piece on the shelf has a slab in the stack, and the other way round', () => {
  const shelf = html.slice(html.indexOf('class="shelf"'), html.indexOf('class="stack"'));
  const stack = html.slice(html.indexOf('class="stack"'), html.indexOf('id="featured"'));
  const onShelf = [...shelf.matchAll(/data-piece="([a-z]+)"/g)].map((m) => m[1]).sort();
  const slabs = [...stack.matchAll(/class="slab(?: slab-wip)?" data-piece="([a-z]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(onShelf, slabs);
  assert.equal(onShelf.length, 5);
});

test('case studies come right after the hero and link to real pages', async () => {
  const hero = html.indexOf('class="hero"'), cases = html.indexOf('id="case-studies"');
  assert.ok(hero < cases && cases < html.indexOf('id="featured"') && cases < html.indexOf('id="tools"'));
  assert.match(html.slice(hero, cases), /class="cta" href="#case-studies"/, 'the hero has a button to them');
  const cards = html.slice(cases, html.indexOf('</section>', cases));
  const links = [...cards.matchAll(/class="card-link" href="(\/case-studies\/[a-z-]+\/)"/g)].map((m) => m[1]);
  assert.equal(links.length, 3);
  assert.equal(cards.match(/class="cs-stat"/g).length, links.length, 'every card leads with a result');
  for (const link of links) await readFile(new URL(`../public${link}index.html`, import.meta.url));
});

test('HTML has everything the scripts look for', () => {
  for (const id of Object.values(PARTS).flat()) assert.match(html, new RegExp(`id="${id}"`), `story diagram part ${id}`);
  for (const tag of Object.keys(NOTES)) assert.match(html, new RegExp(`<li>${tag}</li>`), `a card has the tag "${tag}"`);
  for (const id of ['theme-toggle', 'tool-sheet', 'sheet-title', 'story', 'hero-title', 'hood-title']) assert.match(html, new RegExp(`id="${id}"`));
  assert.equal((html.match(/data-details/g) || []).length, (html.match(/class="card-notes"/g) || []).length, 'every "How it\'s built" button has notes');
  // site-theme.js must block (no defer, no module) and come before the stylesheets, or the page flashes.
  assert.ok(html.indexOf('<script src="/site-theme.js"></script>') < html.indexOf('rel="stylesheet"'));
});

test('theme cookie: shared across subdomains on the real site, host-only elsewhere, cleared for "system"', () => {
  assert.equal(cookieChoice('a=1; theme=dark; b=2'), 'dark');
  assert.equal(cookieChoice('mytheme=dark'), null);
  assert.equal(cookieChoice('theme=blue'), null);
  const live = themeCookie('light', { hostname: 'seotools.ryanwallworkshop.com', protocol: 'https:' });
  assert.match(live, /^theme=light; .*domain=ryanwallworkshop\.com; secure$/);
  const local = themeCookie('dark', { hostname: 'localhost', protocol: 'http:' });
  assert.doesNotMatch(local, /domain=|secure/);
  assert.match(themeCookie('system', { hostname: 'ryanwallworkshop.com', protocol: 'https:' }), /^theme=; .*max-age=0/);
});
