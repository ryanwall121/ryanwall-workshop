// End-to-end check in a real browser. Serves public/ and runs the real Worker handler for /api/fetch,
// with the outside internet replaced by fixture pages, so results are the same every run.
// Run: npm run test:e2e:seotools (set PW_CHANNEL=chrome to use an installed Chrome instead of Playwright's)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { launch, browserName, isToolNoise } from '../../../test/browser.mjs';
import { handleFetch } from '../src/worker.js';

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, '..', 'public');
const fixture = await readFile(join(here, 'fixtures', 'contractor.html'), 'utf8');

// The "internet": one redirect, then the fixture page.
const fakeInternet = async (url) => {
  if (url === 'http://peak-roofing.example/roof-repair') return new Response(null, { status: 301, headers: { location: 'https://peak-roofing.example/roof-repair/' } });
  if (url === 'https://peak-roofing.example/roof-repair/') return new Response(fixture, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'max-age=60' } });
  throw new TypeError('fetch failed');
};

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/fetch') {
    const r = await handleFetch(new Request(url, { headers: req.headers }), fakeInternet);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return res.end(await r.text());
  }
  try {
    // Like Cloudflare's asset handler: a folder path serves its index.html.
    const file = url.pathname.endsWith('/') ? url.pathname.slice(1) + 'index.html' : url.pathname.slice(1);
    const body = await readFile(join(pub, file));
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const base = `http://localhost:${server.address().port}`;

const browser = await launch();
console.log(`# browser: ${browserName}`);
// Reduced motion skips the score animation, so the ring shows its final number right away.
const page = await browser.newPage({ reducedMotion: 'reduce' });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
// Chrome logs every 4xx response as a console error; the blocked-URL step expects a 400, so skip those.
page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && !isToolNoise(m.text()) && errors.push(m.text()));
// The shared stylesheet and favicon live on the home page; serve them from the repo instead of the network.
const home = join(here, '..', '..', 'home', 'public');
await page.route('https://ryanwallworkshop.com/**', async (r) => {
  const file = new URL(r.request().url()).pathname.slice(1);
  try { await r.fulfill({ body: await readFile(join(home, file)), contentType: types[extname(file)] || 'image/svg+xml' }); }
  catch { await r.fulfill({ status: 404, body: '' }); }
});

try {
  // The hub lists Page Inspector and links to it.
  await page.goto(base + '/');
  assert.equal(await page.getAttribute('.card-link', 'href'), '/page-inspector/', 'hub links to Page Inspector');
  await page.click('.card-link');
  await page.waitForURL(base + '/page-inspector/');
  await page.keyboard.press('/');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'url', '/ focuses the input');

  // First screen: what the report covers, and a sample report that fetches nothing.
  assert.ok(await page.isVisible('#intro'), 'intro shows before any inspection');
  let apiCalls = 0;
  page.on('request', (r) => { if (r.url().includes('/api/fetch')) apiCalls++; });
  await page.click('#sample-btn');
  await page.waitForSelector('.summary');
  assert.ok(await page.isHidden('#intro'), 'intro hides once a report shows');
  assert.match(await page.textContent('#status'), /^Sample report/);
  assert.match(page.url(), /\?sample$/, 'the sample has its own link');
  assert.equal(apiCalls, 0, 'the sample fetches nothing');
  const sampleProblems = await page.$$eval('.finding', (els) => els.map((e) => e.textContent).join('\n'));
  for (const re of [/JSON-LD block 2 is not valid JSON/, /does not match any tap-to-call/, /Heading levels skip/, /plain http/]) assert.match(sampleProblems, re);
  assert.ok(await page.isHidden('#recent'), 'the sample is not saved to Recent');
  await page.goBack();
  await page.waitForFunction(() => !document.querySelector('#intro').hidden);

  await page.fill('#url', 'peak-roofing.example/roof-repair'.replace(/^/, 'http://'));
  await page.click('button[type=submit]');
  await page.waitForFunction(() => /^Done/.test(document.querySelector('#status').textContent), null, { timeout: 10_000 });

  const status = await page.textContent('#status');
  const statusScore = /^Done in \d+ ms\. Score (\d+)/.exec(status)?.[1];
  assert.ok(statusScore, status);
  assert.equal(await page.textContent('.ring-num'), statusScore, 'ring and status agree on the score');
  assert.match(page.url(), /\?url=http%3A%2F%2Fpeak-roofing\.example%2Froof-repair/, 'result is a shareable link');

  // Redirect chain shows both hops.
  assert.deepEqual(await page.$$eval('.chain .code', (els) => els.map((e) => e.textContent)), ['301', '200']);

  // Default filter shows problems only. Spot-check the ones the fixture was built to trigger.
  const problems = await page.$$eval('.finding', (els) => els.map((e) => e.textContent));
  const has = (re) => assert.ok(problems.some((p) => re.test(p)), `expected a finding matching ${re}\n${problems.join('\n')}`);
  has(/JSON-LD block 2 is not valid JSON/);
  has(/render/);                       // jQuery in <head> without defer
  has(/does not match any tap-to-call/); // schema phone vs tel: link
  has(/address is missing postalCode/);
  has(/1 of 3 images has no alt/);
  has(/plain http/);                   // mixed content image
  has(/Heading levels skip/);
  assert.ok(!problems.some((p) => /^pass/.test(p)), 'passing checks hidden by default');

  // Script text in <body> must not count as words.
  await page.click('button[data-filter=all]');
  const words = await page.$$eval('.finding', (els) => els.map((e) => e.textContent).find((t) => /words of text/.test(t)));
  // Visible text in the fixture is exactly 13 words; the inline script would add 9 more.
  assert.equal(Number(/about (\d+) words/i.exec(words)?.[1]), 13, words);
  assert.ok(!/notCounted/.test(await page.textContent('#results')), 'inline script text stays out of the report');

  // Every heading shows in the outline, including the one that skips a level.
  assert.deepEqual(await page.$$eval('.outline li', (els) => els.map((e) => e.checkVisibility())), [true, true, true]);

  // SERP preview uses the title.
  assert.match(await page.textContent('.serp-title'), /Roof Repair in Colorado Springs/);

  // Second run of the same URL shows "since you last checked".
  await page.click('button[type=submit]');
  await page.waitForSelector('.changes');
  assert.match(await page.textContent('.changes'), /Nothing we track has changed/);

  // Recent list remembers it, and reload re-runs from the address bar.
  await page.reload();
  await page.waitForSelector('.summary');
  assert.match(await page.textContent('#recent-list'), /peak-roofing\.example/);

  // Blocked target shows the guard's message, not a crash.
  await page.fill('#url', 'http://localhost/admin');
  await page.click('button[type=submit]');
  await page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'error');
  assert.match(await page.textContent('#status'), /not on the public internet/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.fill('#url', 'http://peak-roofing.example/roof-repair');
  await page.click('button[type=submit]');
  await page.waitForSelector('.summary');
  await page.screenshot({ path: join(here, 'e2e-mobile.png'), fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: join(here, 'e2e-desktop.png'), fullPage: true });

  assert.deepEqual(errors, [], 'no console errors');
  console.log('e2e: all checks passed');
} finally {
  await browser.close();
  server.close();
}
