// End-to-end check of the case study pages in a real browser.
// Serves public/ with the CSP from _headers for each path, scrolls every page top to bottom,
// and checks for console/CSP errors, horizontal overflow on a phone, the chapter bar, and that
// scenes play once when they come into view (not before).
// Run: npm run test:e2e:case-studies   (set PW_CHANNEL=chrome to use an installed Chrome)
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { launch, browserName, isToolNoise } from '../../../test/browser.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, '..', 'public');
const shots = join(here, '..', '..', '..', 'test-results', 'case-studies');
await mkdir(shots, { recursive: true });

const headers = await readFile(join(pub, '_headers'), 'utf8');
const cspFor = (path) => {
  const esc = path.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  return headers.match(new RegExp(`^${esc}\\r?\\n\\s+Content-Security-Policy: (.+)$`, 'm'))?.[1];
};
const pages = ['/case-studies/', '/case-studies/slow-database-query/', '/case-studies/homepage-speed/', '/case-studies/white-screen/'];
for (const p of pages) assert.ok(cspFor(p), `_headers should set a CSP for ${p}`);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const file = path.endsWith('/') ? path.slice(1) + 'index.html' : path.slice(1);
  try {
    const body = await readFile(join(pub, file));
    const h = { 'content-type': types[extname(file)] || 'application/octet-stream' };
    const csp = cspFor(path);
    if (csp) h['content-security-policy'] = csp;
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

async function open(path, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !isToolNoise(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  // Files outside public/ (shared /styles.css on the live host) are not served here; ignore those 404s only.
  page.on('requestfailed', (r) => errors.push(`request failed: ${r.url()}`));
  await page.goto(base + path, { waitUntil: 'load' });
  return { page, context, errors };
}

// Scroll in steps so every scene's frame code runs, the way a reader would.
async function scrollThrough(page) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  const vh = await page.evaluate(() => innerHeight);
  for (let y = 0; y <= h; y += Math.round(vh / 3)) {
    await page.evaluate((y) => scrollTo(0, y), y);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(200);
}

const real = (errors) => errors.filter((e) => !/404|request failed: .*\/styles\.css/.test(e));

await check('hub loads with no errors and links every case study', async () => {
  const { page, context, errors } = await open('/case-studies/');
  const links = await page.$$eval('main a[href^="/case-studies/"]', (as) => as.map((a) => a.getAttribute('href')));
  assert.ok(links.includes('/case-studies/slow-database-query/'));
  assert.ok(links.includes('/case-studies/homepage-speed/'));
  assert.ok(links.includes('/case-studies/white-screen/'));
  await page.screenshot({ path: join(shots, 'hub.png'), fullPage: true });
  assert.deepEqual(real(errors), []);
  await context.close();
});

for (const path of pages.slice(1)) {
  const slug = path.split('/')[2];

  await check(`${slug}: scrolls end to end with no console or CSP errors`, async () => {
    const { page, context, errors } = await open(path);
    await scrollThrough(page);
    // Chapter bar follows the reader: the last chapter is current at the bottom.
    // The bar updates from an IntersectionObserver, which can report a frame or two after the scroll.
    await page.waitForFunction(() => {
      const as = [...document.querySelectorAll('.chap a')];
      return as.findIndex((a) => a.getAttribute('aria-current') === 'step') === as.length - 1;
    }, null, { timeout: 3000 }).catch(() => {});
    const current = await page.$$eval('.chap a', (as) => as.findIndex((a) => a.getAttribute('aria-current') === 'step'));
    const count = await page.$$eval('.chap a', (as) => as.length);
    assert.equal(current, count - 1, 'last chapter should be current at the bottom');
    await page.screenshot({ path: join(shots, `${slug}-end.png`) });
    assert.deepEqual(real(errors), []);
    await context.close();
  });

  await check(`${slug}: no horizontal overflow on a 390px phone`, async () => {
    const { page, context, errors } = await open(path, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await scrollThrough(page);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(over <= 0, `page is ${over}px wider than the screen`);
    assert.deepEqual(real(errors), []);
    await context.close();
  });

  await check(`${slug}: reduced motion still steps through scenes without errors`, async () => {
    const { page, context, errors } = await open(path, { reducedMotion: 'reduce' });
    await scrollThrough(page);
    assert.deepEqual(real(errors), []);
    await context.close();
  });
}

await check('a scene waits off screen, then plays to its finished state once in view', async () => {
  const { page, context, errors } = await open('/case-studies/homepage-speed/');
  const save = '#after [data-k=save]';
  assert.equal(await page.textContent(save), '$0', 'should not play before it is seen');
  await page.$eval('#after .vis', (el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForFunction((sel) => document.querySelector(sel).textContent === '$3,000', save, { timeout: 9000 });
  // Scrolling away and back doesn't replay it.
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(300);
  await page.$eval('#after .vis', (el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  assert.equal(await page.textContent(save), '$3,000');
  assert.deepEqual(real(errors), []);
  await context.close();
});

await check('reduced motion: a scene in view is drawn finished, with no in-between values', async () => {
  const { page, context, errors } = await open('/case-studies/homepage-speed/', { reducedMotion: 'reduce' });
  await page.$eval('#after .vis', (el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  assert.equal(await page.textContent('#after [data-k=save]'), '$3,000');
  assert.deepEqual(real(errors), []);
  await context.close();
});

await browser.close();
server.close();
if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nall checks passed');
