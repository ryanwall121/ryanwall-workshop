// End-to-end check of the home page in a real browser.
// Serves public/ with the same Content-Security-Policy as production (read from _headers),
// so a CSP mistake fails here instead of on the live site.
// Run: npm run test:e2e:home   (set PW_CHANNEL=chrome to use an installed Chrome)
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, '..', 'public');
const shots = join(here, '..', '..', '..', 'test-results', 'home');
await mkdir(shots, { recursive: true });

const headers = await readFile(join(pub, '_headers'), 'utf8');
const csp = headers.match(/^\/\n\s+Content-Security-Policy: (.+)$/m)?.[1];
assert.ok(csp, '_headers should set a CSP for /');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
let delayMain = 0; // ms; simulates a slow machine where scripts run after the first paint
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/main.js' && delayMain) await new Promise((r) => setTimeout(r, delayMain));
  const file = path === '/' ? 'index.html' : path.slice(1);
  try {
    const body = await readFile(join(pub, file));
    const h = { 'content-type': types[extname(file)] || 'application/octet-stream' };
    if (path === '/') h['content-security-policy'] = csp;
    res.writeHead(200, h).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const base = `http://localhost:${server.address().port}`;

const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let failed = 0;
async function check(name, fn) {
  try { await fn(); console.log(`ok - ${name}`); }
  catch (err) { failed++; console.log(`not ok - ${name}\n  ${err.message.split('\n').join('\n  ')}`); }
}

async function openPage(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/', { waitUntil: 'load' });
  return { page, context, errors };
}

await check('loads with no console errors or CSP violations, dot field runs in a worker', async () => {
  const { page, context, errors } = await openPage();
  await page.waitForSelector('#field[data-state="running"]', { timeout: 5000 });
  await page.waitForFunction(() => /fps, drawn in a Web Worker/.test(document.querySelector('[data-fps]').textContent), null, { timeout: 5000 });
  // Move over the hero so the screenshot shows the pointer effect.
  await page.mouse.move(900, 260);
  await page.mouse.move(920, 280, { steps: 8 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(shots, 'hero.png') });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('particle portrait flies in, explodes on click, settles again', async () => {
  const { page, context, errors } = await openPage();
  await page.waitForSelector('#field[data-portrait-kind="mark"]', { timeout: 5000 });
  const count = Number(await page.getAttribute('#field', 'data-particles'));
  assert.ok(count > 300, `expected a few hundred particles, got ${count}`);
  const unrest = () => page.$eval('#field', (c) => Number(c.dataset.unrest));
  await page.waitForFunction(() => Number(document.getElementById('field').dataset.unrest) < 1, null, { timeout: 8000 });
  await page.screenshot({ path: join(shots, 'portrait.png') });

  await page.mouse.click(1150, 140);         // empty hero space, right side
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(shots, 'burst.png') });
  await page.waitForFunction(() => Number(document.getElementById('field').dataset.unrest) > 20, null, { timeout: 3000 });
  await page.mouse.move(10, 850);            // leave the hero, or the pointer keeps pushing particles around
  await page.waitForFunction(() => Number(document.getElementById('field').dataset.unrest) < 1, null, { timeout: 8000 });

  // Clicking the text must not explode anything (people select text to copy it).
  await page.click('.lede');
  await page.waitForTimeout(600);            // a few unrest reports
  assert.ok(await unrest() < 1, 'a click on the intro paragraph left the portrait alone');
  assert.deepEqual(errors, []);
  await context.close();
});

await check('ASCII mode: button and palette both toggle it', async () => {
  const { page, context, errors } = await openPage();
  await page.waitForSelector('#ascii-toggle:not([hidden])');
  await page.click('#ascii-toggle');
  assert.equal(await page.getAttribute('#ascii-toggle', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('#field', 'data-mode'), 'ascii');
  await page.mouse.move(1000, 250);
  await page.mouse.move(1010, 260, { steps: 6 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(shots, 'ascii.png') });

  await page.keyboard.press('Control+k');
  await page.keyboard.type('ascii');
  await page.keyboard.press('Enter');
  assert.equal(await page.getAttribute('#ascii-toggle', 'aria-pressed'), 'false');
  assert.equal(await page.getAttribute('#field', 'data-mode'), 'dots');
  assert.deepEqual(errors, []);
  await context.close();
});

await check('metrics panel measures this page, INP appears after a click', async () => {
  const { page, context, errors } = await openPage();
  for (const m of ['TTFB', 'FCP', 'LCP', 'CLS']) {
    await page.waitForSelector(`[data-metric="${m}"][data-state="measured"]`, { timeout: 5000 });
  }
  assert.equal(await page.textContent('[data-metric="INP"] .m-rating'), 'Click something');
  await page.click('#hood-title');
  await page.waitForSelector('[data-metric="INP"][data-state="measured"]', { timeout: 5000 });
  assert.match(await page.textContent('[data-weight]'), /^\d+ requests, .+ over the wire, .+ of it JavaScript/);
  // The marker slides with transform (no layout work), not left.
  assert.match(await page.$eval('[data-metric="LCP"] .m-marker', (el) => getComputedStyle(el).transitionProperty), /^transform$/);
  assert.notEqual(await page.$eval('[data-metric="LCP"] .m-marker', (el) => getComputedStyle(el).transform), 'none');
  // A static page that jumps around would be embarrassing given the section's claims.
  assert.equal(await page.textContent('[data-metric="CLS"] .m-value'), '0');
  await page.locator('#under-the-hood').screenshot({ path: join(shots, 'metrics.png') });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('command palette: Ctrl+K, fuzzy search, arrows, Enter, Esc, "/"', async () => {
  const { page, context, errors } = await openPage();
  await page.waitForSelector('#palette-open:not([hidden])');
  await page.keyboard.press('Control+k');
  assert.ok(await page.$eval('#palette', (d) => d.open));
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('role')), 'combobox');

  const ring = await page.$eval('#palette input', (el) => getComputedStyle(el).outlineStyle);
  assert.notEqual(ring, 'none', 'the search box shows where focus is');

  await page.keyboard.type('insp');
  const first = page.locator('#palette-list [role="option"]').first();
  assert.equal(await first.locator('.cmd-label').textContent(), 'Page Inspector');
  assert.equal(await first.locator('mark').allTextContents().then((a) => a.join('')), 'Insp');
  await page.screenshot({ path: join(shots, 'palette.png') });

  await page.keyboard.press('Escape');
  assert.equal(await page.$eval('#palette', (d) => d.open), false);

  // The real estate card is in the palette too.
  await page.keyboard.press('Control+k');
  await page.keyboard.type('real');
  assert.equal(await first.locator('.cmd-label').textContent(), 'Real Estate Tools');
  await page.keyboard.press('Escape');

  // Focus goes back where it was: the button if you clicked it, a link if you were on one.
  await page.click('#palette-open');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'palette-open', 'focus returns to the button');
  await page.focus('.card-meta a');
  await page.keyboard.press('Control+k');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Source', 'focus returns to the link');

  await page.keyboard.press('/');
  assert.ok(await page.$eval('#palette', (d) => d.open), '"/" opens it too');
  await page.keyboard.type('hood');
  await page.keyboard.press('Enter');
  assert.equal(await page.$eval('#palette', (d) => d.open), false);
  assert.equal(new URL(page.url()).hash, '#under-the-hood');

  // Arrow keys move the active option and wrap around.
  await page.keyboard.press('Control+k');
  const count = await page.locator('#palette-list [role="option"]').count();
  assert.ok(count >= 5, `expected sections, tools and actions, got ${count}`);
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.getAttribute('#palette input', 'aria-activedescendant'), `cmd-${count - 1}`);

  await page.keyboard.type('zzzz');
  assert.match(await page.textContent('[data-status]'), /Nothing matches/);
  assert.deepEqual(errors, []);
  await context.close();
});

await check('no layout shift even when the scripts arrive after first paint', async () => {
  // On a fast machine main.js runs before the first paint, and shifts before paint don't count.
  // Ryan's Windows PC was slower, and CLS read 0.002. Delaying the script reproduces that here.
  delayMain = 400;
  try {
    const { page, context, errors } = await openPage();
    await page.waitForSelector('#palette-open:not([hidden])');
    await page.waitForTimeout(500);
    // Read the raw entries: the panel rounds anything under 0.001 to "0", which hid this once.
    const shifts = await page.evaluate(() => new Promise((resolve) => {
      new PerformanceObserver((list, obs) => { obs.disconnect(); resolve(list.getEntries().map((e) => e.value)); })
        .observe({ type: 'layout-shift', buffered: true });
      setTimeout(() => resolve([]), 300); // no entries at all: the observer never fires
    }));
    assert.deepEqual(shifts, [], `layout shifts: ${shifts}`);
    assert.deepEqual(errors, []);
    await context.close();
  } finally { delayMain = 0; }
});

await check('reduced motion: field draws one still frame', async () => {
  const { page, context, errors } = await openPage({ reducedMotion: 'reduce' });
  await page.waitForSelector('#field[data-state="still"]', { timeout: 5000 });
  await page.waitForSelector('#field[data-portrait-kind="mark"]', { timeout: 5000 });
  await page.screenshot({ path: join(shots, 'still.png') });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('dark mode and a phone-sized screen', async () => {
  const { page, context, errors } = await openPage({ colorScheme: 'dark', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await page.waitForSelector('#field[data-state="running"]', { timeout: 5000 });
  // Tapping a card must not leave it lifted (sticky :hover on touch screens).
  await page.hover('#project-grid .card');
  await page.waitForTimeout(250);
  assert.equal(await page.$eval('#project-grid .card', (el) => getComputedStyle(el).transform), 'none', 'card stays put on a touch screen');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.equal(overflow, 0, 'no sideways scrolling');
  await page.screenshot({ path: join(shots, 'phone-dark.png'), fullPage: true });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('works with JavaScript off', async () => {
  const { page, context } = await openPage({ javaScriptEnabled: false });
  assert.equal(await page.textContent('h1'), 'Ryan Wall');
  assert.equal(await page.getAttribute('#project-grid .card-link', 'href'), 'https://seotools.ryanwallworkshop.com/page-inspector/');
  assert.ok(await page.$eval('#palette-open', (b) => b.hidden), 'palette button stays hidden without JS');
  assert.ok(await page.$eval('#ascii-toggle', (b) => b.hidden), 'ASCII button stays hidden without JS');
  await context.close();
});

await check('JSON-LD parses and lists every tool card', async () => {
  const { page, context } = await openPage({ javaScriptEnabled: false });
  const data = JSON.parse(await page.textContent('script[type="application/ld+json"]'));
  const list = data['@graph'].find((n) => n['@type'] === 'ItemList');
  const cards = await page.$$eval('#project-grid .card-link, #re-grid .card-link', (as) => as.map((a) => a.href));
  assert.deepEqual(list.itemListElement.map((i) => i.item.url), cards);
  await context.close();
});

await check('no public copy says "portfolio" or uses em dashes', async () => {
  const html = await readFile(join(pub, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /portfolio/i);
  assert.doesNotMatch(html, /—/);
});

await browser.close();
server.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
