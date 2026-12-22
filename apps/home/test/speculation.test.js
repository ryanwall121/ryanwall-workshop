// Speculation rules: Chrome and Edge fetch a tool's page when someone rests the pointer on its link
// or presses it, so the page is already here when the hero's zoom finishes. These checks keep the
// rules pointed at the tool links and limited to a cheap page fetch (no prerender, no eager mode).
// Timing before and after: npm run bench:click (see FIXLOG, 2026-12-10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../public/${path}`, import.meta.url), 'utf8');
const rules = JSON.parse(await read('speculation-rules.json'));
const headers = await read('_headers');
const html = await read('index.html');

test('speculation rules: prefetch only, and only on intent', () => {
  assert.deepEqual(Object.keys(rules), ['prefetch'], 'prerender would run the whole tool, data included, on a hover');
  for (const rule of rules.prefetch) {
    assert.ok(['moderate', 'conservative'].includes(rule.eagerness), `eagerness "${rule.eagerness}" would fetch without a hover or press`);
  }
});

test('speculation rules: the selector picks the hero and card links to the tools, nothing else', () => {
  const selector = rules.prefetch[0].where.selector_matches;
  assert.equal(selector, ".shelf a[href^='https://'], .card-link[href^='https://']");
  // Every tool link in the page is one of those, and points at a tool subdomain.
  const shelf = [...html.matchAll(/<li><a href="(https:[^"]+)" data-piece=/g)].map((m) => m[1]);
  const cards = [...html.matchAll(/class="card-link" href="(https:[^"]+)"/g)].map((m) => m[1]);
  assert.ok(shelf.length >= 4 && cards.length >= 4, 'expected the shelf and the tool cards');
  for (const url of [...shelf, ...cards]) assert.match(url, /^https:\/\/(realestate|seotools|components)\.ryanwallworkshop\.com\//);
});

test('_headers: the home page points at the rules, with the type browsers require', () => {
  assert.match(headers, /^\/\n(?: {2}.*\n)*? {2}Speculation-Rules: "\/speculation-rules\.json"$/m);
  assert.match(headers, /^\/speculation-rules\.json\n {2}Content-Type: application\/speculationrules\+json$/m);
  // The point of using the header: the page's script policy needs no inline exception.
  // The policy lives on /*, so a missing path (the 404 page) gets it too.
  const csp = headers.match(/^\/\*\n(?: {2}.*\n)*? {2}Content-Security-Policy: (.+)$/m)?.[1] ?? '';
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /worker-src 'self'/);
  assert.doesNotMatch(csp, /unsafe-inline|inline-speculation-rules/);
  assert.doesNotMatch(headers, /^\/\n {2}Content-Security-Policy:/m, 'CSP on / would join the /* policy');
});
