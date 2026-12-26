// Local Business Schema Builder in a real browser. Starts on the hub, follows the link, then
// fills the form the way a person would and checks the output, the checks, import and share links.
// Run: npm run test:e2e:schema-builder (set PW_CHANNEL=chrome to use an installed Chrome)
import { readFile } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve, types } from '../../../test/serve.mjs';
import { isToolNoise } from '../../../test/browser.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const home = join(here, '..', '..', 'home', 'public');
const { server, base } = await serve(join(here, '..', 'public'));
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
const context = await browser.newContext({ reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !isToolNoise(m.text()) && errors.push(m.text()));
// The shared stylesheet lives on the home page; serve it from the repo instead of the network.
await context.route('https://ryanwallworkshop.com/**', async (r) => {
  const file = new URL(r.request().url()).pathname.slice(1);
  try { await r.fulfill({ body: await readFile(join(home, file)), contentType: types[extname(file)] }); }
  catch { await r.fulfill({ status: 404, body: '' }); }
});

const json = async () => JSON.parse((await page.textContent('#code')).replace(/^<script[^>]*>|<\/script>$/g, ''));
const findings = () => page.$$eval('#findings .finding', (els) => els.map((e) => e.textContent));
const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

try {
  await page.goto(base + '/');
  await page.click('a.card-link[href="/local-business-schema/"]');
  await page.waitForURL(base + '/local-business-schema/');

  // Empty form: the two Google-required fields are flagged.
  await settle();
  assert.match(await page.textContent('#check-counts'), /2 fix/);
  assert.equal(await page.getAttribute('#f-name', 'aria-invalid'), 'true');

  // Fill it in like a person would.
  await page.selectOption('#f-type', 'HVACBusiness');
  await page.fill('#f-name', 'Summit Heating & Air');
  await page.fill('#f-url', 'https://summit-hvac.example/');
  await page.fill('#f-telephone', '(719) 555-0177');
  await page.fill('#f-locality', 'Colorado Springs');
  await page.fill('#f-region', 'CO');
  await page.fill('#f-postalCode', '80907');
  // Pasting a coordinate pair into one box fills both, digits untouched.
  await page.fill('#f-lat', '38.87110, -104.81240');
  assert.equal(await page.inputValue('#f-lng'), '-104.81240');
  await page.click('[data-preset=weekdays]');
  await page.check('input[name="week.Saturday.open"]');
  assert.equal(await page.inputValue('input[name="week.Saturday.opens"]'), '08:00', 'ticking a day copies the nearest hours');
  await page.fill('#f-places', 'Colorado Springs\nManitou Springs\n80919');
  await page.fill('#f-sameAs', 'https://www.facebook.com/summit-hvac');
  await settle();

  const doc = await json();
  assert.equal(doc['@type'], 'HVACBusiness');
  assert.equal(doc.name, 'Summit Heating & Air');
  assert.equal(doc.openingHoursSpecification.length, 1, 'Mon to Sat share one spec');
  assert.equal(doc.openingHoursSpecification[0].dayOfWeek.length, 6);
  assert.match(await page.textContent('#code'), /"latitude": 38\.87110/, 'trailing zero kept');
  assert.deepEqual(doc.areaServed.map((p) => p['@type']), ['City', 'City', 'GeoShape']);

  // The phone check offers a one-click fix, and using it clears the check.
  let list = await findings();
  assert.ok(list.some((t) => /country code/.test(t)), list.join('\n'));
  await page.click('button:text("Use +1-719-555-0177")');
  await settle();
  assert.equal(await page.inputValue('#f-telephone'), '+1-719-555-0177');
  list = await findings();
  assert.ok(!list.some((t) => /country code/.test(t)), list.join('\n'));
  assert.match(await page.textContent('#check-counts'), /0 fix/);

  // "Go to field" moves focus to the field the check is about.
  await page.fill('#f-lng', '-104.8');
  await settle();
  await page.click('#findings .finding:has-text("Longitude has 1 decimal") button:text("Go to field")');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'f-lng');
  await page.fill('#f-lng', '-104.81240');

  // Tabs: arrow key switches to the plain-words card.
  await page.focus('#tab-code');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.getAttribute('#tab-card', 'aria-selected'), 'true');
  assert.match(await page.textContent('#card'), /HVAC business/);
  assert.match(await page.textContent('#card'), /Mon to Sat: 8:00 AM to 5:00 PM/);
  await page.click('#tab-code');

  // Copy puts the full script tag on the clipboard.
  await page.click('#copy-tag');
  await page.waitForFunction(() => document.querySelector('#copy-tag').textContent === 'Copied');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(copied, /^<script type="application\/ld\+json">\n\{/);
  assert.match(copied, /<\/script>$/);

  // The form survives a reload (saved on this device).
  await page.waitForTimeout(500);
  await page.reload();
  await settle();
  assert.equal(await page.inputValue('#f-name'), 'Summit Heating & Air');
  assert.match(await page.textContent('#saved'), /Restored/);

  // Share link: open it in a fresh browser profile and get the same output.
  await page.click('#copy-link');
  await page.waitForFunction(() => document.querySelector('#copy-link').textContent === 'Copied');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(link, /\/local-business-schema\/#s=[\w-]+$/);
  const before = await page.textContent('#code');
  const other = await browser.newContext({ reducedMotion: 'reduce' });
  await other.route('https://ryanwallworkshop.com/**', (r) => r.fulfill({ status: 404, body: '' }));
  const p2 = await other.newPage();
  await p2.goto(link);
  await p2.waitForFunction(() => document.querySelector('#saved').textContent.includes('share link'));
  assert.equal(await p2.textContent('#code'), before);
  assert.equal(new URL(p2.url()).hash, '', 'fragment cleared after loading');
  await other.close();

  // Import: paste existing markup with problems, see it load and report what it left out.
  await page.click('#open-import');
  await page.fill('#import-text', '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Plumber","name":"Old Markup Plumbing","telephone":"719.555.0100","address":"12 Elm St, Fountain CO","aggregateRating":{"ratingValue":"4.9"}}</script>');
  await page.click('#import-dialog button[value=load]');
  await settle();
  assert.equal(await page.isVisible('#import-dialog'), false);
  assert.equal(await page.inputValue('#f-name'), 'Old Markup Plumbing');
  assert.equal(await page.inputValue('#f-type'), 'Plumber');
  assert.match(await page.textContent('#saved'), /Not carried over: aggregateRating; address written as plain text/);
  // Bad JSON keeps the dialog open with the reason.
  await page.click('#open-import');
  await page.fill('#import-text', '{"@type": "Plumber",, }');
  await page.click('#import-dialog button[value=load]');
  assert.equal(await page.isVisible('#import-dialog'), true);
  assert.match(await page.textContent('#import-status'), /isn't valid JSON/);
  await page.click('#import-dialog button[value=cancel]');

  // Screenshots for review (git-ignored): the example, desktop and phone.
  await page.click('#load-example');
  await settle();
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.screenshot({ path: join(here, 'schema-builder-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: join(here, 'schema-builder-mobile.png'), fullPage: true });

  assert.deepEqual(errors, [], 'no console errors');
  console.log('schema builder e2e: all checks passed');
} finally {
  await browser.close();
  server.close();
}
