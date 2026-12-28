// Accessibility scan: loads every page of every site in a real browser and runs axe-core on it.
// Each page is checked in light and dark mode. Fails if axe finds any WCAG 2.2 A or AA violation. Run: npm run test:a11y
//
// axe catches roughly a third to a half of accessibility problems (missing labels, low contrast,
// bad ARIA, missing alt text). It can't tell you if a screen reader makes sense of the page or
// if the keyboard order is logical. Those still get checked by hand; see docs/github-standards.md.
import { readFile } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { serve, types } from './serve.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pages = {
  home: ['/', '/case-studies/', '/case-studies/homepage-speed/', '/case-studies/slow-database-query/', '/case-studies/white-screen/', '/templates/article/', '/playground/just-one-more-script/'],
  seotools: ['/', '/page-inspector/', '/local-business-schema/', '/redirect-mapper/'],
  realestate: ['/', '/housing-market-map/', '/toolkit/', '/triple-x/'],
  // Built by Vite: run npm run build:components first (CI does).
  components: ['/', '/accordion/', '/tabs/', '/dialog/', '/cta-card/', '/testing/', '/wordpress/'],
};
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Scroll through the page so anything that plays "when in view" plays, then wait for running
// animations to end. Otherwise axe scores text that's halfway through fading in as low contrast.
async function settle(page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 500) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(500);
  await page.evaluate(() => Promise.race([
    Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
    new Promise((r) => setTimeout(r, 5000)),
  ]));
}

const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let failed = 0;
try {
  for (const [site, paths] of Object.entries(pages)) {
    const { server, base } = await serve(join(root, 'apps', site, 'public'));
    for (const path of paths) for (const colorScheme of ['light', 'dark']) {
      // Reduced motion: the home page's scroll reveals start at opacity 0 until scrolled into view,
      // and axe would score that half-faded text as low contrast. Reduced motion shows the finished page.
      const context = await browser.newContext({ reducedMotion: 'reduce', colorScheme }); // axe needs a context it can open pages in
      const page = await context.newPage();
      // The sample sites load the shared stylesheet from the home page; serve it from the repo, not the network.
      await page.route('https://ryanwallworkshop.com/**', async (r) => {
        const file = new URL(r.request().url()).pathname.slice(1) || 'index.html';
        try { await r.fulfill({ body: await readFile(join(root, 'apps/home/public', file)), contentType: types[extname(file)] }); }
        catch { await r.fulfill({ status: 404, body: '' }); }
      });
      await page.goto(base + path, { waitUntil: 'networkidle' });
      await settle(page);
      const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
      if (violations.length) {
        failed += violations.length;
        console.log(`FAIL ${site}${path} (${colorScheme})`);
        for (const v of violations) {
          console.log(`  [${v.impact}] ${v.id}: ${v.help}`);
          for (const n of v.nodes.slice(0, 3)) console.log(`      ${n.target.join(' ')}`);
          if (v.nodes.length > 3) console.log(`      ...and ${v.nodes.length - 3} more`);
        }
      } else {
        console.log(`ok   ${site}${path} (${colorScheme})`);
      }
      await context.close();
    }
    server.close();
  }
} finally {
  await browser.close();
}
if (failed) { console.log(`\n${failed} accessibility problem(s). Details: https://dequeuniversity.com/rules/axe/`); process.exit(1); }
console.log('\nNo WCAG 2.2 A/AA violations found by axe.');
