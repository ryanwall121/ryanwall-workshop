#!/usr/bin/env node
// Draws the 1200x630 preview images that Slack, LinkedIn, X, iMessage and others show
// when someone pastes a link (the og:image). One per page listed in PAGES.
// Usage: npm run share-images            (all pages)
//        npm run share-images -- seotools (one site)
// The home page's own og.png is drawn by hand and is not listed here; its subpages are.
// Text uses Inter when it's installed and the system font otherwise, so regenerate on a
// machine with Inter (https://rsms.me/inter/) to match the committed images exactly.
import { writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { rasterSvg } from './icons/icon.mjs';
import { ICON_STYLE } from './icons/style.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// site, path on that site, eyebrow, title, one-line description. Keep descriptions under ~90 characters.
export const PAGES = [
  ['seotools', '/', 'Ryan Wall Workshop', 'SEO Tools', 'Check how search engines see a page. Runs in your browser.'],
  ['seotools', '/page-inspector/', 'SEO Tools', 'Page Inspector', 'Redirects, headings, structured data, snippet preview and what to fix.'],
  ['seotools', '/local-business-schema/', 'SEO Tools', 'Local Business Schema Builder', 'LocalBusiness JSON-LD for contractors, checked as you type.'],
  ['seotools', '/redirect-mapper/', 'SEO Tools', 'Redirect Mapper', 'Match old URLs to new ones and export the redirects for your server.'],
  ['realestate', '/', 'Ryan Wall Workshop', 'Real Estate Tools', 'Size up rental markets, run the numbers on a deal and plan the path to financial freedom.'],
  ['realestate', '/housing-market-map/', 'Real Estate Tools', 'Housing Market Map', 'Every US metro, county, city and zip, colored by the numbers that matter to landlords.'],
  ['realestate', '/toolkit/', 'Real Estate Tools', 'Stewardship Toolkit', 'Deal analyzer, BRRRR, debt snowball, freedom number and more, in one place.'],
  ['realestate', '/triple-x/', 'Real Estate Tools', 'Triple X Factor planner', 'Plan the three crossovers and track your months against the plan.'],
  ['home', '/', 'Web developer', 'Ryan Wall', 'Site speed and technical SEO, from the front end down to the database.'],
  ['home', '/case-studies/', 'Ryan Wall Workshop', 'Case studies', 'Real production fixes, start to finish, with the numbers before and after.'],
  ['home', '/case-studies/slow-database-query/', 'Case study', 'Fixing a slow WordPress database query', 'One Toolset query, a composite index, and errors from 98.7% to under 1%.'],
  ['home', '/case-studies/homepage-speed/', 'Case study', 'Speeding up a 12-second WordPress homepage', 'From a 12.2 second load to 1.69, without the $48,000 outside quote.'],
  ['home', '/case-studies/white-screen/', 'Case study', 'Fixing intermittent white screens on a WordPress site', 'Truncated HTML, a crashing inline script, a cached broken page and Bootstrap twice.'],
  ['home', '/playground/just-one-more-script/', 'A Core Web Vitals game', 'Just One More Script', 'Every department wants one more thing on the homepage. Keep it fast anyway.'],
  ['home', '/templates/article/', 'Template', 'Article template', 'One article page built from the shared components, with the structured data it carries.'],
  ['components', '/', 'Ryan Wall Workshop', 'Component Library', 'Accessible accordion, tabs, dialog and CTA card, with keyboard and screen reader notes.'],
];

// The home page lives on the bare domain; every other site is a subdomain.
const hostOf = (site) => (site === 'home' ? 'ryanwallworkshop.com' : `${site}.ryanwallworkshop.com`);

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function shareHtml({ site, path, eyebrow, title, description }) {
  const host = `${hostOf(site)}${path === '/' ? '' : path.replace(/\/$/, '')}`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}
  body{margin:0;width:1200px;height:630px;background:#f6f3ee;color:#1d1f24;font-family:Inter,system-ui,-apple-system,"Segoe UI",Arial,sans-serif;position:relative;overflow:hidden}
  .pad{position:absolute;inset:0;padding:86px 90px}
  .eyebrow{font:700 22px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:#b4441f;margin:0 0 34px}
  h1{font-size:${title.length > 18 ? 88 : 108}px;line-height:1.02;font-weight:800;letter-spacing:-.025em;margin:0 0 30px;max-width:1000px}
  p{font-size:34px;line-height:1.3;color:#5b606b;margin:0;max-width:900px}
  .foot{position:absolute;left:90px;right:90px;bottom:64px;display:flex;align-items:center;justify-content:space-between}
  .foot svg{width:64px;height:64px}
  .url{font:700 24px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#b4441f}
  </style></head><body><div class="pad">
  <p class="eyebrow">${esc(eyebrow)}</p><h1>${esc(title)}</h1><p>${esc(description)}</p></div>
  <div class="foot">${rasterSvg(ICON_STYLE, site)}<span class="url">${esc(host)}</span></div>
  </body></html>`;
}

/** Where a page's image is saved, and the URL that goes in og:image. */
export function shareImage(site, path) {
  return {
    // The Component Library is built by Vite: its public/ is build output, and static/ is what gets copied in.
    file: join(root, 'apps', site, existsSync(join(root, 'apps', site, 'static')) ? 'static' : 'public', ...path.split('/').filter(Boolean), 'og.png'),
    url: `https://${hostOf(site)}${path}og.png`,
  };
}

// Only draw when run directly, so tests can import PAGES without launching a browser.
if (process.argv[1]?.endsWith('make-share-images.mjs')) {
  const only = process.argv.slice(2);
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  try {
    for (const [site, path, eyebrow, title, description] of PAGES) {
      if (only.length && !only.includes(site)) continue;
      await page.setContent(shareHtml({ site, path, eyebrow, title, description }));
      await page.evaluate(() => document.fonts.ready);
      const { file } = shareImage(site, path);
      await writeFile(file, await page.screenshot({ type: 'png' }));
      console.log(`share image: ${file.slice(root.length + 1)}`);
    }
  } finally {
    await browser.close();
  }
}
