// Just One More Script in a real browser, with the production CSP applied (read from _headers).
// Plays a full quarter from the keyboard using the moves the strong solver picks, checks a
// switched-off system stays off, and checks the announcements, the phone layout and dark mode.
// Run: npm run test:e2e:game
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { launch, browserName, isToolNoise } from '../../../test/browser.mjs';
import { resultLine, review } from '../public/playground/just-one-more-script/engine/core.js';
import { playStrong, dealQuarter } from '../public/playground/just-one-more-script/engine/solver.js';
import { FIXES } from '../public/playground/just-one-more-script/engine/fixes.js';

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

// Most checks pin the first version's eight requests (deck off), so they know what lands when.
async function openGame(options = {}, hash = '', { deck = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
  if (!deck) await context.addInitScript(() => { if (!localStorage.getItem('just-one-more-script')) localStorage.setItem('just-one-more-script', JSON.stringify({ features: { deck: false } })); });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !isToolNoise(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + PATH + hash, { waitUntil: 'load' });
  await page.waitForSelector('#setup:not([hidden])');
  return { page, context, errors };
}

const homeRating = (page, k) => page.getAttribute(`.meter[data-page="home"][data-metric="${k}"]`, 'data-rating');
const SEED = 4242;

await check('loads with no console errors or CSP violations, and starts from the keyboard', async () => {
  const { page, context, errors } = await openGame();
  await page.focus('#start');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#board:not([hidden])');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'request-title', 'focus moves to the request');
  assert.equal(await homeRating(page, 'LCP'), 'poor', 'the first request lands as asked and fails LCP');
  await page.waitForFunction(() => /^Sprint 1: /.test(document.getElementById('announce').textContent));
  await page.screenshot({ caret: 'initial', path: join(shots, 'sprint-1.png') });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('a full quarter, played with the keyboard, ends with the same review as the engine', async () => {
  const { game: expected, sprints } = playStrong(dealQuarter({ seed: SEED }), { record: true });
  const { page, context, errors } = await openGame({}, `#seed-${SEED}`, { deck: true });
  await page.click('#start');
  for (const [n, moves] of sprints.entries()) {
    await page.waitForFunction((want) => document.querySelector('[data-field="round"]').textContent.startsWith(`Sprint ${want} `), n + 1);
    for (const m of moves) {
      const sel = m.type === 'fix' ? `.fix[data-item="${m.itemId}"][data-fix="${m.fixId}"]` : `[data-action="${m.type}"]${m.itemId ? `[data-item="${m.itemId}"]` : ''}`;
      // A move on an earlier request: open its fold from the keyboard first.
      if (await page.$eval(sel, (b) => !!b.closest('details:not([open])'))) {
        await page.focus(`details:not([open]):has(${sel}) > summary`);
        await page.keyboard.press('Enter');
      }
      await page.focus(sel);
      await page.keyboard.press('Enter');
    }
    await page.focus('#ship');
    await page.keyboard.press('Enter');
    if (n < sprints.length - 1) {
      await page.waitForSelector('#result:not([hidden])');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'result', 'focus goes to the result');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'next');
      await page.keyboard.press('Enter');
    }
  }
  await page.waitForSelector('#end:not([hidden])');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'end');
  const grade = review(expected).grade;
  assert.equal((await page.textContent('#end-title')).trim().toLowerCase(), { promoted: 'promoted.', kept: 'kept on.', reorganized: 'reorganized.' }[grade]);
  await page.waitForFunction((line) => document.getElementById('announce').textContent === line, resultLine(expected));
  await page.screenshot({ caret: 'initial', path: join(shots, 'review.png'), fullPage: true });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('a fix spends points, updates the meters and says what changed', async () => {
  const { page, context, errors } = await openGame();
  await page.click('#start');
  await page.click('.fix[data-item="carousel"][data-fix="lazy"]');
  assert.equal(await homeRating(page, 'LCP'), 'good');
  await page.waitForFunction(() => /Home LCP 2\.20 s, good.*7 points left/.test(document.getElementById('announce').textContent));
  assert.match(await page.textContent('#hud'), /Points left\s*7/);
  assert.match(await page.textContent('#fix-groups'), /Lazy-load the images: /, 'applied fixes are listed with their note');
  assert.deepEqual(errors, []);
  await context.close();
});

await check('shipping a failing page costs goodwill and says so', async () => {
  const { page, context, errors } = await openGame();
  await page.click('#start');
  await page.click('#ship');
  await page.waitForSelector('#result:not([hidden])');
  assert.match(await page.textContent('#result-title'), /Shipped with Home LCP failing/);
  assert.match(await page.textContent('#events'), /-10 goodwill/);
  assert.deepEqual(errors, []);
  await context.close();
});

await check('a system switched off stays off, and the game plays without it', async () => {
  const { page, context, errors } = await openGame();
  await page.click('#systems summary');
  await page.uncheck('input[name="feature-fakeFixes"]');
  await page.click('#start');
  const fakes = await page.$$eval('.fix[data-fix]', (bs, ids) => bs.filter((b) => ids.includes(b.dataset.fix)).length, Object.keys(FIXES).filter((k) => FIXES[k].fake));
  assert.equal(fakes, 0, 'no fake fixes offered');
  await page.reload();
  await page.waitForSelector('#setup:not([hidden])');
  assert.equal(await page.isChecked('input[name="feature-fakeFixes"]'), false, 'the choice was kept');
  assert.deepEqual(errors, []);
  await context.close();
});

await check('investigate opens three readouts, and a spent fix says so', async () => {
  const { page, context, errors } = await openGame({}, `#seed-${SEED}`);
  await page.click('#start');
  await page.click('[data-action="investigate"][data-item="carousel"]');
  await page.waitForSelector('#readouts:not([hidden])');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'readouts', 'focus goes to the readouts');
  const text = await page.textContent('#readouts');
  for (const part of ['Lab report', 'Waterfall', 'Field data', 'adds 3000 ms to the largest paint']) assert.ok(text.includes(part), part);
  await page.screenshot({ caret: 'initial', path: join(shots, 'readouts.png') });
  await page.click('#close-readout');
  assert.equal(await page.isHidden('#readouts'), true);
  await page.click('.fix[data-item="carousel"][data-fix="compress"]');
  await page.click('#ship');
  for (let i = 0; i < 4; i++) {
    await page.click('#next');
    if (i < 3) await page.click('#ship');
  }
  assert.match(await page.textContent('.fix[data-item="photo"][data-fix="compress"]'), /Already used on this page/);
  assert.equal(await page.isDisabled('.fix[data-item="photo"][data-fix="compress"]'), true);
  assert.deepEqual(errors, []);
  await context.close();
});

await check('the mid company has people with rules; with negotiation off, breaking one warns and costs goodwill', async () => {
  const { page, context, errors } = await openGame();
  await page.check('input[name="company"][value="mid"]');
  await page.click('#systems summary');
  await page.uncheck('input[name="feature-negotiation"]');
  await page.click('#start');
  assert.equal(await page.locator('#people .person').count(), 3);
  assert.match(await page.textContent('#people'), /Morgan.*Rule: Every slide loads right away/s);
  assert.match(await page.textContent('.fix[data-item="carousel"][data-fix="lazy"]'), /Breaks Morgan's rule: -8 goodwill/);
  assert.match(await page.textContent('[data-field="from"]'), /Morgan \(Marketing\)/);
  await page.click('.fix[data-item="carousel"][data-fix="lazy"]');
  assert.match(await page.textContent('#hud'), /Goodwill\s*92/);
  assert.match(await page.textContent('#people'), /4 of 10/);
  await page.screenshot({ caret: 'initial', path: join(shots, 'mid-company.png'), fullPage: true });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('negotiation: a held fix opens the talk, a good argument gets a yes', async () => {
  const { page, context, errors } = await openGame();
  await page.check('input[name="company"][value="mid"]');
  await page.check('input[name="dev"][value="marketer"]');
  await page.click('#start');
  await page.click('[data-action="investigate"][data-item="carousel"]');
  await page.click('#close-readout');
  assert.match(await page.textContent('.fix[data-item="carousel"][data-fix="lazy"]'), /Morgan objects/);
  await page.click('.fix[data-item="carousel"][data-fix="lazy"]');
  await page.waitForSelector('#negotiation:not([hidden])');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'negotiation');
  assert.match(await page.textContent('#negotiation'), /Talking to Morgan, Marketing Director.*2 steps from yes. 3 turns left/s);
  await page.screenshot({ caret: 'initial', path: join(shots, 'negotiation.png') });
  await page.click('#negotiation button[data-action="argue"]:has-text("lose donors")');
  await page.waitForSelector('#negotiation', { state: 'hidden' });
  assert.match(await page.textContent('#fix-groups'), /Lazy-load the images: /);
  assert.match(await page.textContent('#hud'), /Goodwill\s*100/);
  assert.deepEqual(errors, []);
  await context.close();
});

await check('hidden consequences show a tell; a quick hack adds tech debt and a way to pay it down', async () => {
  const { page, context, errors } = await openGame();
  await page.check('input[name="company"][value="mid"]');
  await page.check('input[name="dev"][value="marketer"]');
  await page.click('#systems summary');
  await page.uncheck('input[name="feature-negotiation"]');
  await page.click('#start');
  await page.click('#ship');
  await page.click('#next');
  assert.match(await page.textContent('#tells'), /Lee mentioned an audit of the cookie banner/);
  await page.click('.fix[data-item="cookies"][data-fix="hackHide"]');
  assert.match(await page.textContent('#hud'), /Tech debt\s*1/);
  assert.equal(await page.locator('#sprint-actions [data-action="payDebt"]').count(), 1);
  await page.screenshot({ caret: 'initial', path: join(shots, 'hidden-and-debt.png'), fullPage: true });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('enterprise: seven people, meetings eat a point, the meters show lagging field numbers, crunch is there', async () => {
  const { page, context, errors } = await openGame();
  await page.check('input[name="company"][value="enterprise"]');
  await page.click('#start');
  assert.equal(await page.locator('#people .person').count(), 7);
  assert.match(await page.textContent('#hud'), /Points left\s*5/);
  assert.match(await page.textContent('.meter[data-page="home"][data-metric="LCP"]'), /Field: /);
  assert.equal(await page.locator('#sprint-actions [data-action="crunch"]').count(), 1);
  await page.click('#sprint-actions [data-action="crunch"]');
  assert.match(await page.textContent('#hud'), /Points left\s*7/);
  await page.screenshot({ caret: 'initial', path: join(shots, 'enterprise.png'), fullPage: true });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('the deck: a daily quarter, the Accessibility Specialist\'s audit, and a review that ends with a tip', async () => {
  const { page, context, errors } = await openGame({}, '', { deck: true });
  await page.check('input[name="company"][value="mid"]');
  await page.check('input[name="dev"][value="a11y"]');
  await page.check('input[name="daily"]');
  await page.click('#start');
  assert.match(await page.textContent('#hud'), /Sprint\s*1 of 10/);
  await page.click('#sprint-actions [data-action="power"]');
  assert.equal(await page.locator('#sprint-actions [data-action="power"]').count(), 0, 'once a quarter');
  for (let i = 0; i < 10; i++) {
    await page.click('#ship');
    if (await page.isVisible('#end')) break;
    await page.click('#next');
  }
  await page.waitForSelector('#end:not([hidden])');
  assert.match(await page.textContent('#review'), /Next run: /);
  await page.waitForFunction(() => /daily quarter for \d{4}-\d{2}-\d{2}/.test(document.getElementById('announce').textContent));
  await page.screenshot({ caret: 'initial', path: join(shots, 'daily-review.png'), fullPage: true });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('earlier requests fold away; one you open stays open and its fixes still work', async () => {
  const { page, context, errors } = await openGame();
  await page.click('#start');
  await page.click('#ship');
  await page.click('#next');
  const carousel = page.locator('details.earlier', { has: page.locator('summary', { hasText: 'Hero carousel' }) });
  assert.equal(await carousel.evaluate((d) => d.open), false, 'folded by default');
  assert.equal(await page.isVisible('.fix[data-item="carousel"][data-fix="lazy"]'), false);
  await carousel.locator('summary').focus();
  await page.keyboard.press('Enter');
  await page.click('.fix[data-item="carousel"][data-fix="lazy"]');
  assert.equal(await carousel.evaluate((d) => d.open), true, 'still open after the redraw');
  assert.match(await carousel.textContent(), /1 fix on it/);
  assert.deepEqual(errors, []);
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

await check('the start screen barely moves while the game loads (CLS well under 0.1)', async () => {
  for (const width of [390, 768, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 823 } });
    const page = await context.newPage();
    await page.route('**/game.js', async (r) => { await new Promise((ok) => setTimeout(ok, 500)); await r.continue(); });
    await page.addInitScript(() => {
      window.shift = 0;
      if (!PerformanceObserver.supportedEntryTypes.includes('layout-shift')) return; // Chromium only
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.shift += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(base + PATH);
    await page.waitForSelector('#start', { state: 'visible' });
    await page.waitForTimeout(300);
    const shift = await page.evaluate(() => window.shift);
    assert.ok(shift < 0.03, `CLS ${shift.toFixed(3)} at ${width}px`);
    await context.close();
  }
});

await check('without JavaScript the page explains itself and shows no dead Start button', async () => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(base + PATH);
  assert.equal(await page.isVisible('#start'), false);
  assert.match(await page.textContent('#intro'), /needs JavaScript/);
  await context.close();
});

await browser.close();
server.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
