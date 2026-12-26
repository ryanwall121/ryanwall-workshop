// Visual regression test for the Component Library. Takes a screenshot of each component's live demo
// in light mode, dark mode, at 320px wide and in forced colors (Windows High Contrast), and compares
// it pixel by pixel with the approved picture in test/visual/. A change to a shared token or a line of
// CSS that moves a component fails here, even when every keyboard and accessibility test still passes.
//
//   npm run test:visual:components            compare (CI runs this)
//   npm run test:visual:components -- --update   approve the current look as the new baseline
//
// Fonts and anti-aliasing differ between machines, so baselines are made on CI's Linux runner:
// Actions, "Update visual baselines", Run workflow on your branch (or push a commit whose message has
// [update baselines] in it). It commits the new pictures there.
// Needs a build first: npm run build:components
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { launch, browserName } from '../../../test/browser.mjs';
import { serve, types } from '../../../test/serve.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const home = join(here, '..', '..', 'home', 'public');
const baselines = join(here, 'visual');
const results = join(here, '..', '..', '..', 'test-results', 'visual');
const update = process.argv.includes('--update');
// Share of pixels allowed to differ before a shot fails (0.02%). Small enough to catch a rounded corner
// on a component, big enough to ignore anti-aliasing noise at the edges of text.
const MAX_DIFF_RATIO = 0.0002;

const components = ['accordion', 'tabs', 'dialog', 'cta-card'];
const modes = {
  light: { viewport: { width: 1280, height: 900 }, colorScheme: 'light' },
  dark: { viewport: { width: 1280, height: 900 }, colorScheme: 'dark' },
  narrow: { viewport: { width: 320, height: 900 }, colorScheme: 'light' },
  'forced-colors': { viewport: { width: 1280, height: 900 }, colorScheme: 'light', forcedColors: 'active' },
};

if (browserName !== 'chromium') {
  console.log(`skip - visual baselines are Chromium screenshots (${browserName} renders text differently)`);
  process.exit(0);
}

await mkdir(baselines, { recursive: true });
await mkdir(results, { recursive: true });
const { server, base } = await serve(join(here, '..', 'public'));
const browser = await launch();
let failed = 0, created = 0;

for (const name of components) {
  for (const [mode, options] of Object.entries(modes)) {
    const context = await browser.newContext({ reducedMotion: 'reduce', deviceScaleFactor: 1, ...options });
    const page = await context.newPage();
    await page.route('https://ryanwallworkshop.com/**', async (r) => {
      const file = new URL(r.request().url()).pathname.slice(1);
      try { await r.fulfill({ body: await readFile(join(home, file)), contentType: types[extname(file)] }); }
      catch { await r.fulfill({ status: 404, body: '' }); }
    });
    await page.goto(`${base}/${name}/`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const shot = await page.locator('.demo').first().screenshot({ animations: 'disabled', caret: 'hide' });
    await context.close();

    const id = `${name}-${mode}`;
    const file = join(baselines, `${id}.png`);
    if (update || !existsSync(file)) {
      if (!update) { failed++; console.log(`not ok - ${id}: no baseline yet. Run "Update visual baselines" in Actions on this branch.`); continue; }
      await writeFile(file, shot);
      created++;
      console.log(`ok - ${id}: baseline saved`);
      continue;
    }
    const before = PNG.sync.read(await readFile(file));
    const after = PNG.sync.read(shot);
    if (before.width !== after.width || before.height !== after.height) {
      failed++;
      await writeFile(join(results, `${id}-actual.png`), shot);
      console.log(`not ok - ${id}: size changed from ${before.width}x${before.height} to ${after.width}x${after.height}`);
      continue;
    }
    const diff = new PNG({ width: before.width, height: before.height });
    const changed = pixelmatch(before.data, after.data, diff.data, before.width, before.height, { threshold: 0.1 });
    const ratio = changed / (before.width * before.height);
    if (ratio > MAX_DIFF_RATIO) {
      failed++;
      await writeFile(join(results, `${id}-actual.png`), shot);
      await writeFile(join(results, `${id}-diff.png`), PNG.sync.write(diff));
      console.log(`not ok - ${id}: ${changed} pixels changed (${(ratio * 100).toFixed(2)}%). Pictures in test-results/visual/`);
    } else {
      console.log(`ok - ${id}`);
    }
  }
}

await browser.close();
server.close();
if (update) console.log(`\n${created} baselines saved in apps/components/test/visual/`);
else console.log(failed ? `\n${failed} visual checks failed` : '\nall visual checks passed');
process.exit(failed ? 1 : 0);
