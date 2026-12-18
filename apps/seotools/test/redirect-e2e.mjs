// Redirect Mapper in a real browser: sample lists, a hand-picked override, every export tab,
// a 10,000-row run to prove the page stays responsive, and desktop + phone screenshots.
// Run: npm run test:e2e:redirects (set PW_CHANNEL=chrome to use an installed Chrome)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, '..', 'public');
const home = join(here, '..', '..', 'home', 'public');
const shots = process.env.SHOTS_DIR || here;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };

const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const file = path.endsWith('/') ? path.slice(1) + 'index.html' : path.slice(1);
  try {
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(join(pub, file)));
  } catch { res.writeHead(404).end(); }
}).listen(0);
const base = `http://localhost:${server.address().port}`;

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
const errors = [];

async function open(opts = {}) {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', ...opts });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
  await page.route('https://ryanwallworkshop.com/**', async (r) => {
    const file = new URL(r.request().url()).pathname.slice(1);
    try { await r.fulfill({ body: await readFile(join(home, file)), contentType: types[extname(file)] || 'text/plain' }); }
    catch { await r.fulfill({ status: 404, body: '' }); }
  });
  return { ctx, page };
}

try {
  const { ctx, page } = await open({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: Number(process.env.DSF || 1) });

  // The hub links here.
  await page.goto(base + '/');
  await page.click('a.card-link[href="/redirect-mapper/"]');
  await page.waitForURL(base + '/redirect-mapper/');

  // Empty submit explains itself.
  await page.click('.rm-primary[type=submit]');
  assert.match(await page.textContent('#rm-status'), /Paste both lists/);

  // Sample lists.
  await page.click('#rm-sample');
  await page.waitForFunction(() => /^Matched 35 old URLs against 32 new ones/.test(document.getElementById('rm-status').textContent));
  const rowFor = (path) => page.locator('#rm-rows tr', { hasText: `peakroofing.example${path}` }).first();
  assert.match(await rowFor('/services/roof-repair/').textContent(), /roofing\/repair\//);
  assert.match(await rowFor('/Storm-Damage/').textContent(), /letter case/);
  assert.match(await rowFor('/?page_id=42').textContent(), /Not matched/);

  // npm run test:a11y scans the empty page; this scans it with results, in light and dark.
  async function axe(label) {
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    assert.deepEqual(violations.map((v) => `${label}: ${v.id} ${v.nodes.map((n) => n.target).join(' ')}`), []);
  }
  await axe('results, light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await axe('results, dark');
  await page.emulateMedia({ colorScheme: 'light' });

  // Pick a target by hand with the fuzzy search: "fin" finds /financing/.
  await rowFor('/?page_id=42').locator('.rm-change').click();
  await page.waitForSelector('#rm-pick[open]');
  await page.keyboard.type('fin');
  await axe('picker open');
  await page.screenshot({ path: join(shots, 'redirect-mapper-picker.png') });
  assert.equal(await page.textContent('#rm-pick-list li[aria-selected="true"]'), '/financing/');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#rm-pick:not([open])', { state: 'attached' });
  assert.match(await rowFor('/?page_id=42').textContent(), /financing\/.*By hand/s);
  assert.match(await page.evaluate(() => document.activeElement.className), /rm-change/, 'focus returns to the row');

  // Filters.
  await page.click('[data-filter="none"]');
  const unmatched = await page.$$eval('#rm-rows tr', (trs) => trs.map((t) => t.textContent));
  assert.ok(unmatched.length >= 3 && unmatched.every((t) => /Not matched|Skipped/.test(t)), unmatched.join('\n'));
  await page.click('[data-filter="all"]');

  // Every export tab renders something, and the formats look right.
  const out = {};
  for (const id of ['csv', 'apache', 'nginx', 'cloudflare', 'bulk', 'redirection']) {
    await page.click(`#rm-tab-${id}`);
    out[id] = await page.textContent('#rm-out');
    assert.ok(out[id].trim().length > 20, id);
  }
  assert.match(out.apache, /RewriteRule "\^services\/roof-repair\/\?\$" "\/roofing\/repair\/" \[R=301,L\]/);
  assert.match(out.apache, /RewriteCond %\{QUERY_STRING\} "\^page_id=42\$"\nRewriteRule "\^\$" "\/financing\/" \[R=301,L,QSD\]/);
  assert.doesNotMatch(out.apache, /reviews/, 'unchanged URLs get no redirect');
  assert.match(out.nginx, /"\/services\/roof-repair\/" "\/roofing\/repair\/";/);
  assert.match(out.cloudflare, /^\/services\/roof-repair\/ \/roofing\/repair\/ 301$/m);
  assert.match(out.bulk, /^www\.peakroofing\.example\/services\/roof-repair\/,https:\/\/www\.peakroofing\.example\/roofing\/repair\/,301$/m);
  assert.match(out.redirection, /^\/\?page_id=42,\/financing\/,0,301$/m);
  assert.match(await page.textContent('#rm-skipped summary'), /left out/, 'Redirection tab is last; check the skip list on _redirects instead');

  // Arrow keys move between tabs.
  await page.focus('#rm-tab-redirection');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'rm-tab-csv');

  // Status code setting flows into the output.
  await page.click('.rm-settings summary');
  await page.selectOption('#rm-code', '308');
  await page.click('#rm-tab-cloudflare');
  assert.match(await page.textContent('#rm-out'), / 308$/m);
  await page.selectOption('#rm-code', '301');

  // A reload brings back the lists and the hand-picked override.
  await page.reload();
  await page.waitForFunction(() => /^Matched 35/.test(document.getElementById('rm-status').textContent));
  assert.match(await rowFor('/?page_id=42').textContent(), /By hand/);

  await page.click('#rm-tab-apache');
  await page.locator('.rm-settings').evaluate((d) => { d.open = false; });
  await page.screenshot({ path: join(shots, 'redirect-mapper-desktop.png'), fullPage: true });

  // 10,000 x 10,000: the main thread keeps painting while the worker runs.
  const big = await page.evaluate(() => {
    const w = ['roof', 'gutter', 'siding', 'window', 'repair', 'install', 'cost', 'guide', 'denver', 'springs', 'hail', 'storm', 'metal', 'shingle', 'tile', 'flat', 'deck', 'fence', 'paint', 'patio'];
    const slug = (i) => [0, 1, 2].map((j) => w[(i * (j + 3) * 7 + j * 5) % w.length]).join('-') + '-' + i;
    return {
      old: Array.from({ length: 10000 }, (_, i) => `https://old.example/blog/${slug(i)}/`).join('\n'),
      new: Array.from({ length: 10000 }, (_, i) => `https://new.example/resources/${slug(i)}/`).join('\n'),
    };
  });
  // page.fill() stalls on half a megabyte of text, so set the values the way a paste would.
  await page.evaluate(({ o, n }) => {
    for (const [id, v] of [['rm-old', o], ['rm-new', n]]) {
      const el = document.getElementById(id);
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, { o: big.old, n: big.new });
  const gaps = page.evaluate(() => new Promise((resolve) => {
    // Longest gap between animation frames while matching runs.
    let last = performance.now(), worst = 0;
    const tick = (t) => {
      worst = Math.max(worst, t - last); last = t;
      if (/^Matched 10,000/.test(document.getElementById('rm-status').textContent)) resolve(worst);
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
  const t0 = Date.now();
  await page.click('.rm-primary[type=submit]');
  const worst = await gaps;
  const took = Date.now() - t0;
  const status = await page.textContent('#rm-status');
  assert.match(status, /^Matched 10,000 old URLs against 10,000 new ones/);
  console.log(`10k x 10k: ${took} ms, longest frame gap ${Math.round(worst)} ms`);
  assert.ok(worst < 500, `main thread blocked for ${Math.round(worst)} ms`);
  assert.match(await page.textContent('#rm-shown'), /Showing 100 of 10,000/);
  await ctx.close();

  // Phone layout.
  const phone = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: Number(process.env.DSF || 1), isMobile: true, hasTouch: true });
  await phone.page.goto(base + '/redirect-mapper/');
  await phone.page.click('#rm-sample');
  await phone.page.waitForFunction(() => /^Matched 35/.test(document.getElementById('rm-status').textContent));
  // Checks this page's own content. The shared site header is checked by the header's own tests:
  // with CI's fallback fonts its nav is a few px too wide on every subdomain page (see FIXLOG).
  const wide = await phone.page.evaluate(() => [...document.querySelectorAll('main *, footer *')]
    .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5 && !el.closest('.rm-table-wrap, .rm-out, .rm-pick'))
    .map((el) => `${el.tagName}.${el.className}`).slice(0, 5));
  assert.deepEqual(wide, [], 'content wider than a phone screen');
  await phone.page.screenshot({ path: join(shots, 'redirect-mapper-phone.png'), fullPage: true });
  await phone.ctx.close();

  assert.deepEqual(errors, [], 'console errors');
  console.log('Redirect Mapper e2e: all checks passed');
} finally {
  await browser.close();
  server.close();
}
