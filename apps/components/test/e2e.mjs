// Keyboard tests in a real browser. Drives every component with the keyboard only and checks
// focus, ARIA state and what's on screen. Also runs the WordPress block's saved markup, checks
// reflow at 320px and forced colors. Needs a build first: npm run build:components
// Run: npm run test:e2e:components (set PW_CHANNEL=chrome to use an installed Chrome)
import { readFile } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve, types } from '../../../test/serve.mjs';
import { savedHtml } from './wp-save.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const home = join(here, '..', '..', 'home', 'public');
const { server, base } = await serve(join(here, '..', 'public'));
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const errors = [];

async function open(path, options = {}) {
  const context = await browser.newContext({ reducedMotion: 'reduce', ...options });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${path}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${path}: ${m.text()}`));
  // The shared stylesheet lives on the home page; serve it from the repo instead of the network.
  await page.route('https://ryanwallworkshop.com/**', async (r) => {
    const file = new URL(r.request().url()).pathname.slice(1);
    try { await r.fulfill({ body: await readFile(join(home, file)), contentType: types[extname(file)] }); }
    catch { await r.fulfill({ status: 404, body: '' }); }
  });
  await page.goto(base + path, { waitUntil: 'networkidle' });
  return page;
}

// Tab until the focused element matches `selector`. Fails instead of looping forever.
async function tabTo(page, selector, max = 40) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate((s) => document.activeElement?.matches(s), selector)) return;
  }
  throw new Error(`Tab never reached ${selector}`);
}
const focused = (page) => page.evaluate(() => document.activeElement?.textContent.trim());
const attr = (loc, name) => loc.getAttribute(name);

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log(`ok   ${name}`);
}

try {
  await check('accordion: Enter and Space toggle, arrows move between headings', async () => {
    const page = await open('/accordion/');
    const demo = page.locator('.demo rw-accordion');
    const buttons = demo.locator('h3 > button');
    const second = buttons.nth(1);
    const panel = page.locator(`#${await attr(second, 'aria-controls')}`);

    assert.equal(await attr(panel, 'role'), 'region');
    assert.equal(await attr(panel, 'aria-labelledby'), await attr(second, 'id'));
    assert.equal(await attr(panel, 'hidden'), 'until-found');
    assert.equal(await panel.isVisible(), false);

    await tabTo(page, '.demo rw-accordion h3 > button');
    assert.equal(await focused(page), 'How long does a roof inspection take?');
    await page.keyboard.press('ArrowDown');
    assert.equal(await focused(page), 'Do you work with insurance companies?');
    await page.keyboard.press('Enter');
    assert.equal(await attr(second, 'aria-expanded'), 'true');
    assert.equal(await panel.isVisible(), true);
    await page.keyboard.press('Space');
    assert.equal(await attr(second, 'aria-expanded'), 'false');
    assert.equal(await panel.isVisible(), false);

    await page.keyboard.press('End');
    assert.equal(await focused(page), 'What areas do you serve?');
    await page.keyboard.press('ArrowDown'); // wraps to the first
    assert.equal(await focused(page), 'How long does a roof inspection take?');
    await page.keyboard.press('ArrowUp'); // and back to the last
    assert.equal(await focused(page), 'What areas do you serve?');
    // The event log shows what fired.
    assert.match(await page.locator('.event-log').textContent(), /rw-toggle: "Do you work with insurance companies\?" closed/);
  });

  await check('accordion: find-in-page match opens a closed panel (beforematch)', async () => {
    const page = await open('/accordion/');
    const supported = await page.evaluate(() => 'onbeforematch' in document.body);
    if (!supported) return console.log('     (skipped: this browser has no hidden="until-found")');
    const second = page.locator('.demo h3 > button').nth(1);
    // Fire the event the browser fires when Ctrl+F finds text in a hidden="until-found" panel.
    await page.evaluate((id) => document.getElementById(id).dispatchEvent(new Event('beforematch')), await attr(second, 'aria-controls'));
    assert.equal(await attr(second, 'aria-expanded'), 'true');
  });

  await check('accordion: "single" closes the others', async () => {
    const page = await open('/accordion/');
    await page.evaluate(() => {
      const el = document.createElement('rw-accordion');
      el.setAttribute('single', '');
      el.innerHTML = '<h2><button aria-expanded="true">A</button></h2><div>a</div><h2><button aria-expanded="false">B</button></h2><div hidden>b</div>';
      document.querySelector('main').append(el);
    });
    const [a, b] = [page.locator('rw-accordion[single] button').nth(0), page.locator('rw-accordion[single] button').nth(1)];
    await b.click();
    assert.equal(await attr(b, 'aria-expanded'), 'true');
    assert.equal(await attr(a, 'aria-expanded'), 'false');
  });

  await check('tabs: one Tab stop, arrows select, Tab goes to the panel', async () => {
    const page = await open('/tabs/');
    const tabs = page.locator('.demo [role="tab"]');
    assert.equal(await page.locator('.demo [role="tablist"]').getAttribute('aria-label'), 'Services');
    assert.deepEqual(await tabs.evaluateAll((t) => t.map((x) => x.tabIndex)), [0, -1, -1]);

    await tabTo(page, '.demo [role="tab"]');
    assert.equal(await focused(page), 'Repair');
    await page.keyboard.press('ArrowRight');
    assert.equal(await focused(page), 'Replacement');
    assert.equal(await attr(tabs.nth(1), 'aria-selected'), 'true');
    assert.equal(await attr(tabs.nth(0), 'aria-selected'), 'false');
    assert.deepEqual(await tabs.evaluateAll((t) => t.map((x) => x.tabIndex)), [-1, 0, -1]);
    const panels = page.locator('.demo [role="tabpanel"]');
    assert.deepEqual(await panels.evaluateAll((p) => p.map((x) => !x.hidden)), [false, true, false]);

    await page.keyboard.press('End');
    assert.equal(await focused(page), 'Inspection');
    await page.keyboard.press('ArrowRight'); // wraps
    assert.equal(await focused(page), 'Repair');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await focused(page), 'Inspection');

    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('role')), 'tabpanel');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-labelledby')), await attr(tabs.nth(2), 'id'));
  });

  await check('tabs: arrow keys swap on right-to-left pages', async () => {
    const page = await open('/tabs/');
    await page.evaluate(() => { document.querySelector('.demo rw-tabs').dir = 'rtl'; });
    await tabTo(page, '.demo [role="tab"]');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await focused(page), 'Replacement');
  });

  await check('dialog: opens on Enter, traps focus, Esc closes and focus returns', async () => {
    const page = await open('/dialog/');
    const dialog = page.locator('.demo dialog');
    assert.equal(await attr(dialog, 'aria-labelledby'), await page.locator('.demo dialog h2').getAttribute('id'));

    await tabTo(page, '[data-dialog-open]');
    await page.keyboard.press('Enter');
    assert.equal(await dialog.evaluate((d) => d.open), true);
    assert.equal(await page.evaluate(() => document.activeElement.name), 'name'); // first field
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('rw-dialog-open')), true);

    // Tab many times: focus never lands on anything outside the dialog. Past the last control,
    // Chrome hands focus to the browser's own toolbar (document.activeElement is <body>), then back
    // into the dialog. That's by design: the page behind is inert, not the browser. See FIXLOG.md.
    const seen = [];
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const where = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return 'browser';
        return el.closest('dialog') ? 'dialog' : `outside: ${el.outerHTML.slice(0, 60)}`;
      });
      assert.ok(where === 'dialog' || where === 'browser', where);
      seen.push(where);
    }
    assert.ok(seen.lastIndexOf('dialog') > seen.indexOf('browser'), 'focus should come back into the dialog');

    await page.keyboard.press('Escape');
    assert.equal(await dialog.evaluate((d) => d.open), false);
    // The dialog's "close" event is queued, not fired right away, so wait for the cleanup it runs.
    await page.waitForFunction(() => !document.documentElement.classList.contains('rw-dialog-open'), null, { timeout: 2000 });
    assert.equal(await focused(page), 'Request a free estimate');
  });

  await check('dialog: required fields keep it open, close button and backdrop close it', async () => {
    const page = await open('/dialog/');
    const dialog = page.locator('.demo dialog');
    const isOpen = () => dialog.evaluate((d) => d.open);
    await page.click('[data-dialog-open]');
    await page.click('text=Send request');
    assert.equal(await isOpen(), true, 'submitted with empty required fields');

    await page.click('.rw-dialog__x');
    assert.equal(await isOpen(), false);

    await page.click('[data-dialog-open]');
    await page.mouse.click(5, 5); // the backdrop, outside the dialog box
    assert.equal(await isOpen(), false);

    // Enter on a button inside the dialog must not count as a backdrop click.
    await page.click('[data-dialog-open]');
    await page.focus('.demo dialog select');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter'); // on "Send request" with empty fields
    assert.equal(await isOpen(), true);
  });

  await check('CTA card: one link, named by its visible text, whole card clickable', async () => {
    const page = await open('/cta-card/');
    const card = page.locator('.demo .rw-cta').first();
    assert.equal(await card.locator('a').count(), 1);
    await tabTo(page, '.demo .rw-cta__action');
    assert.equal(await focused(page), 'Book an inspection');
    const ring = await card.evaluate((c) => getComputedStyle(c).outlineStyle);
    assert.equal(ring, 'solid', 'focus ring should be on the card');
    // A click on the card's text (not the button) follows the link.
    const box = await card.locator('.rw-cta__text').boundingBox();
    await page.mouse.click(box.x + 10, box.y + 5);
    await page.waitForURL(/#book$/, { timeout: 2000 });
  });

  await check('WordPress block markup works with the library accordion.js', async () => {
    const html = await savedHtml({ items: [{ title: 'First', body: 'One' }, { title: 'Second', body: 'Two' }], headingLevel: 3, single: true });
    // A stand-in for a WordPress page: the block's saved HTML plus the plugin's view.js, nothing else.
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`wp: ${e.message}`));
    await page.route(base + '/wp-test/', (r) => r.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html lang="en"><title>WP</title><main>${html}</main><script type="module" src="/wp-view.js"></script></html>`,
    }));
    await page.route(base + '/wp-view.js', async (r) => r.fulfill({
      contentType: 'text/javascript',
      body: await readFile(join(here, '..', 'wp-block', 'rww-accordion', 'build', 'view.js')),
    }));
    await page.goto(base + '/wp-test/');
    await page.waitForFunction(() => customElements.get('rw-accordion'));
    const buttons = page.locator('rw-accordion button');
    await buttons.nth(0).focus();
    await page.keyboard.press('Enter');
    assert.equal(await attr(buttons.nth(0), 'aria-expanded'), 'true');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    assert.equal(await attr(buttons.nth(1), 'aria-expanded'), 'true');
    assert.equal(await attr(buttons.nth(0), 'aria-expanded'), 'false', 'single should close the first');
    assert.equal(await page.locator('[role="region"]').count(), 2);
    await context.close();
  });

  const pages = ['/', '/accordion/', '/tabs/', '/dialog/', '/cta-card/', '/testing/', '/wordpress/'];
  await check('reflow: no sideways scrolling at 320px wide (WCAG 1.4.10)', async () => {
    for (const path of pages) {
      const page = await open(path, { viewport: { width: 320, height: 640 } });
      // Code blocks and tables scroll inside their own box, which 1.4.10 allows. The page itself must not.
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(over <= 0, `${path} is ${over}px wider than the screen`);
      await page.context().close();
    }
  });

  await check('forced colors: selected tab and CTA button stay visible', async () => {
    const page = await open('/tabs/', { forcedColors: 'active' });
    const tab = page.locator('.demo [role="tab"][aria-selected="true"]');
    assert.notEqual(await tab.evaluate((t) => getComputedStyle(t).borderBottomStyle), 'none');
    const cta = await open('/cta-card/', { forcedColors: 'active' });
    assert.equal(await cta.locator('.demo .rw-cta__action').first().evaluate((a) => getComputedStyle(a).borderTopStyle), 'solid');
  });

  assert.deepEqual(errors, [], 'page errors or console errors');
  console.log(`\n${passed} checks passed.`);
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
