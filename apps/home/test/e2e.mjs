// End-to-end check of the home page in a real browser.
// Serves public/ with the same Content-Security-Policy as production (read from _headers),
// so a CSP mistake fails here instead of on the live site.
// Run: npm run test:e2e:home   (set PW_CHANNEL=chrome to use an installed Chrome)
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { launch, browserName, unsupported, isToolNoise } from '../../../test/browser.mjs';

// The home page itself loads clean in WebKit (no errors, no CSP refusals), but headless WebKit on
// Linux breaks this suite's tools: it reports no paint timing, so the extras start on the 3 second
// fallback; a view transition can stall rendering and every later step times out; and Playwright's
// screenshots add a style the page's CSP refuses. Firefox runs the whole suite. Fixing this for
// WebKit is tracked in docs/github-standards.md under Known exceptions.
if (unsupported('home page browser tests', ['webkit'], 'headless WebKit stalls this suite, see the note at the top of this file')) process.exit(0);

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, '..', 'public');
const shots = join(here, '..', '..', '..', 'test-results', 'home');
await mkdir(shots, { recursive: true });

const headers = await readFile(join(pub, '_headers'), 'utf8');
const csp = headers.match(/^\/\r?\n\s+Content-Security-Policy: (.+)$/m)?.[1];
assert.ok(csp, '_headers should set a CSP for /');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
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

const browser = await launch();
console.log(`# browser: ${browserName}`);
let failed = 0;
async function check(name, fn) {
  try { await fn(); console.log(`ok - ${name}`); }
  catch (err) { failed++; console.log(`not ok - ${name}\n  ${err.message.split('\n').join('\n  ')}`); }
}

async function openPage(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !isToolNoise(m.text())) errors.push(m.text()); });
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
  await page.screenshot({ caret: "initial", path: join(shots, 'hero.png') });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('metrics panel measures this page, INP appears after a click', async () => {
  const { page, context, errors } = await openPage();
  // Not every browser reports every metric (Firefox has no layout-shift entries, for one). Where a
  // browser can't measure something, the panel has to say so instead of waiting forever.
  const has = await page.evaluate(() => PerformanceObserver.supportedEntryTypes);
  const entryFor = { FCP: 'paint', LCP: 'largest-contentful-paint', CLS: 'layout-shift', INP: 'event' };
  const expected = (m) => (m === 'TTFB' || has.includes(entryFor[m]) ? 'measured' : 'unsupported');
  for (const m of ['TTFB', 'FCP', 'LCP', 'CLS']) {
    await page.waitForSelector(`[data-metric="${m}"][data-state="${expected(m)}"]`, { timeout: 5000 });
  }
  if (expected('INP') === 'measured') {
    assert.equal(await page.textContent('[data-metric="INP"] .m-rating'), 'Click something');
    await page.click('#hood-title');
    await page.waitForSelector('[data-metric="INP"][data-state="measured"]', { timeout: 5000 });
  } else {
    assert.equal(await page.textContent('[data-metric="INP"] .m-rating'), 'Not reported by this browser');
  }
  assert.match(await page.textContent('[data-weight]'), /^\d+ requests, .+ over the wire, .+ of it JavaScript/);
  // The marker slides with transform (no layout work), not left.
  assert.match(await page.$eval('[data-metric="LCP"] .m-marker', (el) => getComputedStyle(el).transitionProperty), /^transform$/);
  assert.notEqual(await page.$eval('[data-metric="LCP"] .m-marker', (el) => getComputedStyle(el).transform), 'none');
  // A static page that jumps around would be embarrassing given the section's claims.
  if (expected('CLS') === 'measured') assert.equal(await page.textContent('[data-metric="CLS"] .m-value'), '0');
  await page.locator('#under-the-hood').screenshot({ caret: "initial", path: join(shots, 'metrics.png') });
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
  await page.screenshot({ caret: "initial", path: join(shots, 'palette.png') });

  await page.keyboard.press('Escape');
  assert.equal(await page.$eval('#palette', (d) => d.open), false);

  // The featured map is in the palette too.
  await page.keyboard.press('Control+k');
  await page.keyboard.type('market map');
  assert.equal(await first.locator('.cmd-label').textContent(), 'Housing Market Map');
  await page.keyboard.press('Escape');

  // Focus goes back where it was: the button if you clicked it, a link if you were on one.
  await page.click('#palette-open');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'palette-open', 'focus returns to the button');
  await page.focus('.nav a');
  await page.keyboard.press('Control+k');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Tools', 'focus returns to the link');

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

await check('polish: below-the-fold blocks rise in, on-screen ones never hide, numbers land on the real value', async () => {
  const { page, context, errors } = await openPage();
  await page.waitForSelector('.hero-glow');
  // Nothing in the first screen is hidden (that would flash and could delay LCP).
  const hiddenAbove = await page.$$eval('.rv', (els) => els.filter((e) => e.getBoundingClientRect().top < innerHeight).length);
  assert.equal(hiddenAbove, 0);
  assert.ok(await page.$$eval('.rv:not(.in)', (els) => els.length) > 0, 'blocks further down wait to be revealed');
  // The intro paragraph is still plain text, one node, unchanged by the polish.
  assert.match(await page.textContent('.hero .lede'), /^Web developer, mostly site speed and technical SEO\./);

  await page.locator('#metrics').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  assert.equal(await page.$$eval('#under-the-hood .rv:not(.in)', (els) => els.length), 0, 'everything in view has arrived');
  // After the roll, each value reads exactly what metrics.js measured (no half-finished number left behind).
  const lcp = await page.textContent('[data-metric="LCP"] .m-value');
  assert.match(lcp, /^\d+ ms$|^\d+\.\d\d s$/);
  const raw = await page.evaluate(() => new Promise((ok) => new PerformanceObserver((l) => ok(l.getEntries().at(-1).startTime)).observe({ type: 'largest-contentful-paint', buffered: true })));
  assert.equal(lcp, raw >= 1000 ? `${(raw / 1000).toFixed(2)} s` : `${Math.round(raw)} ms`);

  // The grain overlay must never catch clicks.
  assert.equal(await page.evaluate(() => getComputedStyle(document.body, '::after').pointerEvents), 'none');
  await page.screenshot({ caret: "initial", path: join(shots, 'polish-hood.png') });
  assert.deepEqual(errors, []);
  await context.close();
});

// The dots must answer the pointer. Compared with screenshots of the canvas area, with the
// polish glow switched off so only the dot field can make the difference.
async function dotsReact(page) {
  await page.evaluate(() => { document.documentElement.classList.remove('up-glow'); document.querySelector('.hero-glow')?.remove(); });
  const clip = { x: 820, y: 140, width: 280, height: 260 };
  await page.mouse.move(10, 790);
  await page.waitForTimeout(400);
  const before = await page.screenshot({ caret: "initial", clip });
  await page.mouse.move(960, 270, { steps: 8 });
  await page.waitForTimeout(600);
  return !before.equals(await page.screenshot({ caret: "initial", clip }));
}

await check('dots react to the pointer', async () => {
  const { page, context, errors } = await openPage();
  await page.waitForSelector('#field[data-state="running"]');
  assert.ok(await dotsReact(page));
  assert.deepEqual(errors, []);
  await context.close();
});

await check('with reduced motion the dots still light up under the pointer', async () => {
  // Windows with "Animation effects" off reports reduced motion. Before this fix the dots ignored the pointer
  // there while the hint still invited people to move it.
  const { page, context, errors } = await openPage({ reducedMotion: 'reduce' });
  await page.waitForSelector('#field[data-state="still"]');
  assert.ok(await dotsReact(page));
  assert.match(await page.textContent('[data-fps]'), /reduced motion/);
  assert.deepEqual(errors, []);
  await context.close();
});

await check('reduced motion: field draws one still frame', async () => {
  const { page, context, errors } = await openPage({ reducedMotion: 'reduce' });
  await page.waitForSelector('#field[data-state="still"]', { timeout: 5000 });
  assert.equal(await page.$$eval('.rv', (els) => els.length), 0, 'no reveal animation for people who ask for less motion');
  assert.deepEqual(errors, []);
  await context.close();
});

await check('dark mode and a phone-sized screen', async () => {
  const { page, context, errors } = await openPage({ colorScheme: 'dark', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await page.waitForSelector('#field[data-state="running"]', { timeout: 5000 });
  // Tapping a card must not leave it lifted (sticky :hover on touch screens).
  await page.locator('#project-grid .card').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(900); // let the scroll reveal finish, it moves the card too
  await page.locator('#project-grid .card').first().hover();
  await page.waitForTimeout(250);
  assert.equal(await page.$eval('#project-grid .card', (el) => getComputedStyle(el).transform), 'none', 'card stays put on a touch screen');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.equal(overflow, 0, 'no sideways scrolling');
  await page.screenshot({ caret: "initial", path: join(shots, 'phone-dark.png'), fullPage: true });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('theme switch: wipes to dark, remembers it, and the next visit starts dark with no flash', async () => {
  const { page, context, errors } = await openPage();
  await page.waitForSelector('#theme-toggle:not([hidden])');
  assert.equal(await page.getAttribute('#theme-toggle', 'aria-label'), 'Switch to dark theme');
  await page.click('#theme-toggle');
  await page.waitForTimeout(800);
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(22, 24, 29)');
  assert.equal(await page.getAttribute('#theme-toggle', 'aria-label'), 'Switch to light theme');
  assert.equal(await page.getAttribute('meta[name="theme-color"]', 'content'), '#16181d');
  // Next visit, with main.js held back: the saved theme must already be on before any module runs.
  delayMain = 600;
  try {
    await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
    assert.equal(await page.getAttribute('html', 'data-theme'), 'dark', 'site-theme.js set it before first paint');
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(22, 24, 29)');
  } finally { delayMain = 0; }
  await page.screenshot({ caret: "initial", path: join(shots, 'theme-dark.png') });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('tag explainers: a tag opens its note, Esc closes it and focus returns to the tag', async () => {
  const { page, context, errors } = await openPage();
  const tag = page.locator('#project-grid .tag-btn', { hasText: 'IndexedDB' });
  await tag.click();
  const tip = page.locator('.tip:popover-open');
  assert.equal(await tip.count(), 1);
  assert.match(await tip.textContent(), /database inside your browser/);
  // It sits next to its tag, not in a corner of the screen. Measure once its open animation is done
  // and two frames in a row agree, so a browser that places it a frame late isn't caught mid-move.
  await tip.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  await page.waitForFunction(() => new Promise((r) => {
    const el = document.querySelector('.tip:popover-open');
    const y = el.getBoundingClientRect().y;
    requestAnimationFrame(() => requestAnimationFrame(() => r(el.getBoundingClientRect().y === y)));
  }));
  const [t, b] = [await tip.boundingBox(), await tag.boundingBox()];
  assert.ok(Math.abs(t.y + t.height - b.y) < 20 || Math.abs(t.y - (b.y + b.height)) < 20, `note is next to the tag (note top ${t.y}, height ${t.height}; tag top ${b.y}, height ${b.height})`);
  await page.screenshot({ caret: "initial", path: join(shots, 'tag-note.png') });
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.tip:popover-open').count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'IndexedDB');
  assert.equal(await page.locator('#project-grid .tags li', { hasText: 'Calculators' }).locator('button').count(), 0, 'tags without a note stay plain');
  assert.deepEqual(errors, []);
  await context.close();
});

await check('"How it\'s built": the card opens into a dialog with its notes, Esc returns to the card', async () => {
  const { page, context, errors } = await openPage();
  const btn = page.locator('#project-grid [data-details]').first(); // Page Inspector's card
  await btn.click();
  await page.waitForTimeout(600);
  assert.ok(await page.$eval('#tool-sheet', (d) => d.open));
  assert.equal(await page.textContent('#sheet-title'), 'Page Inspector');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'sheet-title', 'focus lands on the title');
  assert.match(await page.textContent('#tool-sheet'), /A locked-down fetcher/);
  assert.equal(await page.getAttribute('[data-sheet-open]', 'href'), 'https://seotools.ryanwallworkshop.com/page-inspector/');
  await page.screenshot({ caret: "initial", path: join(shots, 'how-its-built.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  assert.equal(await page.$eval('#tool-sheet', (d) => d.open), false);
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "How it's built");
  // The card itself still goes straight to the tool, and screen readers hear a short name for it.
  // The link wraps only the name: screen readers hear "Page Inspector, link" and the name matches the visible text (WCAG 2.5.3).
  assert.equal(await page.textContent('#project-grid .card-link'), 'Page Inspector');
  assert.deepEqual(errors, []);
  await context.close();
});

await check('scroll story: the step in the middle of the screen lights its part of the diagram', async () => {
  const { page, context, errors } = await openPage();
  await page.waitForSelector('#story.story-live');
  await page.$eval('[data-step="3"]', (el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(500);
  assert.equal(await page.$eval('[data-step].on', (el) => el.dataset.step), '3');
  assert.deepEqual(await page.$$eval('#story .lit', (els) => els.map((e) => e.id).sort()), ['st-canvas', 'st-w2', 'st-worker']);
  await page.screenshot({ caret: "initial", path: join(shots, 'story.png') });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('accessibility X-ray: this page passes, and a planted bug is caught', async () => {
  const { page, context, errors } = await openPage();
  await page.click('[data-xray-toggle]');
  await page.waitForSelector('.xr-panel');
  assert.match(await page.textContent('[data-issues]'), /^No problems found/);
  assert.ok(await page.locator('.xr-land').count() >= 5, 'landmarks are drawn');
  assert.ok(await page.locator('.xr-stop').count() >= 10, 'tab stops are numbered');
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ caret: "initial", path: join(shots, 'xray.png') });
  await page.click('.xr-panel >> text=Plant a bug');
  // The panel redraws on the next animation frame; wait for it instead of a fixed time.
  await page.waitForFunction(() => !/^No problems found/.test(document.querySelector('[data-issues]').textContent), null, { timeout: 3000 });
  const issues = await page.textContent('[data-issues]');
  assert.match(issues, /A button has no name/);
  assert.match(issues, /Heading jumps from H3 to H5 \("Tools"\)/);
  await page.screenshot({ caret: "initial", path: join(shots, 'xray-bug.png') });
  await page.click('.xr-panel >> text=Close');
  assert.equal(await page.locator('.xr-layer, .xr-panel').count(), 0);
  assert.equal(await page.$eval('#tools-title', (h) => h.tagName), 'H2', 'closing puts the page back');
  assert.ok(await page.getAttribute('#theme-toggle', 'aria-label'));
  assert.deepEqual(errors, []);
  await context.close();
});

await check('palette actions: switch theme by name, recent commands come first', async () => {
  const { page, context, errors } = await openPage();
  await page.waitForSelector('#palette-open:not([hidden])');
  await page.keyboard.press('Control+k');
  await page.keyboard.type('dark');
  assert.equal(await page.locator('#palette-list [role="option"] .cmd-label').first().textContent(), 'Switch to dark theme');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
  await page.keyboard.press('Control+k');
  const first = page.locator('#palette-list [role="option"]').first();
  assert.equal(await first.locator('.cmd-group').textContent(), 'Recent');
  // The same command, now pointing the other way: recents are kept by id, not by label.
  assert.equal(await first.locator('.cmd-label').textContent(), 'Switch to light theme');
  await page.keyboard.type('x-ray');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.xr-panel');
  assert.deepEqual(errors, []);
  await context.close();
});

await check('first screen: headline, the stack and the shelf, pointing lights a slab', async () => {
  const { page, context, errors } = await openPage();
  // The stack and the shelf are both on the first screen on a laptop.
  for (const sel of ['.stack .slab[data-piece="map"]', '.shelf a[data-piece="components"]']) {
    const box = await page.locator(sel).boundingBox();
    assert.ok(box.y + box.height <= 900, `${sel} visible without scrolling (bottom at ${box.y + box.height})`);
  }
  // Pointing at a shelf link lights its slab.
  await page.hover('.shelf a[data-piece="inspector"]');
  assert.ok(await page.$eval('.slab[data-piece="inspector"]', (el) => el.classList.contains('on')));
  assert.equal(await page.$$eval('.slab.on', (els) => els.length), 1);
  await page.waitForTimeout(900); // let the slabs finish landing
  await page.screenshot({ caret: "initial", path: join(shots, 'stack.png') });
  assert.deepEqual(errors, []);
  await context.close();
});

// The tools live on other subdomains. Stand in for them so the test never leaves this machine.
async function fakeTools(context) {
  await context.route(/^https:\/\/(realestate|seotools)\.ryanwallworkshop\.com\//, (route) => route.fulfill({ contentType: 'text/html', body: '<title>tool</title>tool' }));
}

await check('clicking a slab zooms into its screen, then opens the tool', async () => {
  const { page, context, errors } = await openPage();
  await fakeTools(context);
  await page.waitForTimeout(1200); // slabs have landed
  const b = await page.locator('.slab[data-piece="map"]').boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); // the middle of the tilted slab
  await page.waitForSelector('.zoom-shot', { timeout: 1000 });
  await page.waitForTimeout(300);
  // The zoom ends in a navigation, which can cut a screenshot off, so the picture is best effort.
  await page.screenshot({ caret: "initial", path: join(shots, 'zoom.png'), timeout: 2000 }).catch(() => {});
  await page.waitForURL('https://realestate.ryanwallworkshop.com/housing-market-map/', { timeout: 3000 });
  assert.deepEqual(errors, []);
  await context.close();
});

await check('reduced motion: shelf links and tool cards are plain links, no zoom', async () => {
  const { page, context } = await openPage({ reducedMotion: 'reduce' });
  await fakeTools(context);
  await page.click('#project-grid .card-link[data-piece="toolkit"]');
  await page.waitForURL('https://realestate.ryanwallworkshop.com/toolkit/', { timeout: 3000 });
  await context.close();
});

await check('works with JavaScript off', async () => {
  const { page, context } = await openPage({ javaScriptEnabled: false });
  assert.equal(await page.textContent('h1'), 'I\'m Ryan. I\u00a0build things for the web.');
  assert.equal(await page.getAttribute('#project-grid .card-link', 'href'), 'https://seotools.ryanwallworkshop.com/page-inspector/');
  assert.ok(await page.$eval('#palette-open', (b) => b.hidden), 'palette button stays hidden without JS');
  assert.ok(await page.$eval('#theme-toggle', (b) => b.hidden), 'theme button stays hidden without JS');
  assert.equal(await page.locator('[data-details]:visible, [data-xray-toggle]:visible').count(), 0, 'no buttons that would do nothing');
  assert.equal(await page.$$eval('[data-step]', (els) => els.every((e) => getComputedStyle(e).opacity === '1')), true, 'every story step readable');
  await context.close();
});

await check('sticky header: stays on top, shrinks after the hero, content below never moves', async () => {
  const { page, context } = await openPage();
  await page.waitForFunction(() => document.querySelector('.site-header')?.dataset.headerStarted !== undefined);
  const firstY = () => page.$eval('main', (m) => m.getBoundingClientRect().top + scrollY);
  const before = await firstY();
  assert.equal(await page.$eval('.site-header', (h) => h.classList.contains('is-compact')), false, 'full size at the top');
  const heroBottom = await page.$eval('.hero', (h) => h.getBoundingClientRect().bottom + scrollY);
  await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), heroBottom);
  await page.waitForFunction(() => document.querySelector('.site-header').classList.contains('is-compact'));
  await page.waitForTimeout(300); // let the shrink transition finish
  const box = await page.$eval('.site-header', (h) => { const r = h.getBoundingClientRect(); return { top: r.top, height: r.height }; });
  assert.equal(box.top, 0, 'header is stuck to the top');
  assert.ok(box.height < 60, `compact header is shorter (${box.height}px)`);
  assert.equal(await firstY(), before, 'shrinking did not move the page under it');
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForFunction(() => !document.querySelector('.site-header').classList.contains('is-compact'));
  // An in-page link lands below the header, not under it.
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; location.hash = '#about'; });
  await page.waitForTimeout(200);
  const gap = await page.evaluate(() => document.getElementById('about').getBoundingClientRect().top - document.querySelector('.site-header').getBoundingClientRect().bottom);
  assert.ok(gap >= 0, `#about starts below the header (gap ${gap}px)`);
  await context.close();
});

await check('card edge glow stays off until a mouse comes near (and never lights on touch screens)', async () => {
  // --lit was also the name of a color on :root, so opacity: var(--lit, 0) read a color, went invalid,
  // and every card glowed at full strength until a mouse moved. Found by Stylelint.
  const { page, context } = await openPage();
  await page.waitForTimeout(300);
  const before = await page.$$eval('.tool-grid .card', (cs) => cs.map((c) => getComputedStyle(c, '::before').opacity));
  assert.ok(before.length > 0 && before.every((o) => o === '0'), `glow opacity before any pointer: ${before.join(', ')}`);
  await context.close();
});

await check('JSON-LD parses and lists every tool card', async () => {
  const { page, context } = await openPage({ javaScriptEnabled: false });
  const data = JSON.parse(await page.textContent('script[type="application/ld+json"]'));
  const list = data['@graph'].find((n) => n['@type'] === 'ItemList');
  const cards = await page.$$eval('.tool-grid .card-link', (as) => as.map((a) => a.href));
  assert.deepEqual(list.itemListElement.map((i) => i.item.url), cards);
  await context.close();
});

await check('no public copy says "portfolio", uses em dashes or links to GitHub', async () => {
  const html = await readFile(join(pub, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /github\.com/i, 'Ryan shares the repo on request; the public site does not link it');
  assert.doesNotMatch(html, /portfolio/i);
  assert.doesNotMatch(html, /—/);
});

await browser.close();
server.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
