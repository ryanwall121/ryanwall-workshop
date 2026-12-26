// Just One More Script in a real browser, with the production CSP applied (read from _headers).
// Plays a full game from the keyboard using the moves the solver picks, loses one on purpose,
// and checks the screen reader announcements, the phone layout and dark mode.
// Run: npm run test:e2e:game
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { launch, browserName, isToolNoise } from '../../../test/browser.mjs';
import { playThrough } from './game-solver.mjs';
import { REQUESTS, resultLine } from '../public/playground/just-one-more-script/model.js';

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, '..', 'public');
const shots = join(here, '..', '..', '..', 'test-results', 'game');
await mkdir(shots, { recursive: true });
const PATH = '/playground/just-one-more-script/';

const headers = await readFile(join(pub, '_headers'), 'utf8');
const csp = headers.match(new RegExp(`^${PATH.replace(/\//g, '\\/')}\\r?\\n\\s+Content-Security-Policy: (.+)$`, 'm'))?.[1];
assert.ok(csp, `_headers should set a CSP for ${PATH}`);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  let path = new URL(req.url, 'http://localhost').pathname;
  if (path.endsWith('/')) path += 'index.html';
  try {
    const body = await readFile(join(pub, path));
    const h = { 'content-type': types[extname(path)] || 'application/octet-stream' };
    if (path === `${PATH}index.html`) h['content-security-policy'] = csp;
    res.writeHead(200, h).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);
const base = `http://localhost:${server.address().port}`;

const browser = await launch();
console.log(`# browser: ${browserName}`);
let failed = 0;
async function check(name, fn) {
  try { await fn(); console.log(`ok - ${name}`); }
  catch (err) { failed++; console.log(`not ok - ${name}\n  ${err.message.split('\n').join('\n  ')}`); }
}

async function openGame(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !isToolNoise(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + PATH, { waitUntil: 'load' });
  await page.waitForSelector('#start:not([hidden])');
  return { page, context, errors };
}

const meter = (page, k) => page.getAttribute(`.meter[data-metric="${k}"]`, 'data-rating');

await check('loads with no console errors or CSP violations, and starts from the keyboard', async () => {
  const { page, context, errors } = await openGame();
  await page.focus('#start');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#board:not([hidden])');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'request-title', 'focus moves to the request');
  assert.equal((await page.textContent('#request-title')).trim(), REQUESTS[0].label);
  assert.equal(await meter(page, 'LCP'), 'poor', 'the carousel lands as asked and fails LCP');
  await page.waitForFunction(() => /Request 1: Marketing/.test(document.getElementById('announce').textContent));
  await page.screenshot({ caret: 'initial', path: join(shots, 'round-1.png') });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('a full game, played with the keyboard, is won with the same result as the model', async () => {
  const { game: expected, rounds } = playThrough();
  const { page, context, errors } = await openGame();
  await page.click('#start');
  for (const [n, moves] of rounds.entries()) {
    await page.waitForFunction((label) => document.getElementById('request-title').textContent.trim() === label, REQUESTS[n].label);
    for (const [itemId, fixId] of moves) {
      const sel = `.fix[data-item="${itemId}"][data-fix="${fixId}"]`;
      await page.focus(sel);
      await page.keyboard.press('Enter');
      await page.waitForSelector(sel, { state: 'detached' });
    }
    await page.focus('#ship');
    await page.keyboard.press('Enter');
    if (n < rounds.length - 1) {
      await page.waitForSelector('#result:not([hidden])');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'result', 'focus goes to the result');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'next');
      await page.keyboard.press('Enter');
    }
  }
  await page.waitForSelector('#end:not([hidden])');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'end');
  assert.equal((await page.textContent('#end-title')).trim(), 'You shipped every request.');
  assert.equal(await page.locator('#recap li').count(), REQUESTS.length);
  await page.waitForFunction((line) => document.getElementById('announce').textContent === line, resultLine(expected));
  await page.screenshot({ caret: 'initial', path: join(shots, 'won.png'), fullPage: true });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('a fix updates the meters and says what changed', async () => {
  const { page, context, errors } = await openGame();
  await page.click('#start');
  await page.click('.fix[data-item="carousel"][data-fix="lazy"]');
  assert.equal(await meter(page, 'LCP'), 'good');
  await page.waitForFunction(() => /Lazy-load the images\..*LCP 2\.20 s, good.*1 fix left/.test(document.getElementById('announce').textContent));
  assert.match(await page.textContent('#toolbox'), /1 of 2 left/);
  // Out of fixes: every fix button is disabled until the next request.
  await page.click('.fix[data-item="carousel"][data-fix="reserve"]');
  assert.equal(await page.locator('.fix:not(:disabled)').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

await check('shipping a failing page ends the game and says why', async () => {
  const { page, context, errors } = await openGame();
  await page.click('#start');
  await page.click('#ship');
  await page.waitForSelector('#end:not([hidden])');
  assert.equal((await page.textContent('#end-title')).trim(), 'LCP went red.');
  await page.click('#again');
  await page.waitForSelector('#board:not([hidden])');
  assert.equal(await page.locator('#recap li').count(), 1, 'recap is from the last game until the next one ends');
  assert.match(await page.textContent('#toolbox'), /2 of 2 left/, 'a new game starts fresh');
  assert.deepEqual(errors, []);
  await context.close();
});

await check('pushing back clears the request and costs goodwill', async () => {
  const { page, context } = await openGame();
  await page.click('#start');
  await page.click('.fix[data-item="carousel"][data-fix="pushBack"]');
  assert.equal((await page.textContent('.meter[data-metric="goodwill"] .value')).trim(), '65');
  assert.equal(await meter(page, 'LCP'), 'good');
  assert.match(await page.textContent('#pv-list'), /Hero carousel: pushed back/);
  await context.close();
});

await check('phone-sized screen in dark mode: no sideways scrolling, buttons big enough to tap', async () => {
  const { page, context, errors } = await openGame({ viewport: { width: 360, height: 780 }, colorScheme: 'dark', hasTouch: true });
  await page.click('#start');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.equal(overflow, 0, 'no sideways scrolling');
  const small = await page.$$eval('.fix, .btn', (els) => els.filter((e) => { const r = e.getBoundingClientRect(); return e.checkVisibility() && (r.width < 24 || r.height < 24); }).length);
  assert.equal(small, 0, 'every button is at least 24 by 24 pixels');
  await page.screenshot({ caret: 'initial', path: join(shots, 'phone-dark.png'), fullPage: true });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('without JavaScript the page explains itself and shows no dead Start button', async () => {
  const { page, context } = await openGame({ javaScriptEnabled: false }).catch(async () => {
    // openGame waits for the Start button, which never appears without JavaScript.
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(base + PATH);
    return { page, context };
  });
  assert.equal(await page.isVisible('#start'), false);
  assert.match(await page.textContent('#intro'), /needs JavaScript/);
  await context.close();
});

await browser.close();
server.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
