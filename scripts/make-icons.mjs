#!/usr/bin/env node
// Writes the favicon set and web app manifest into each site's public/ folder.
// Usage: npm run icons              (every site plus the template)
//        npm run icons -- seotools  (one site)
// Pick the design in scripts/icons/style.mjs. Per-site accent colors live in scripts/icons/mark.mjs.
//
// Files per site:
//   favicon.svg            browser tabs; switches colors in dark mode
//   favicon.ico            16, 32 and 48 px, for old browsers and anything that asks for /favicon.ico
//   apple-touch-icon.png   180 px, iPhone and iPad home screens
//   icon-192.png, icon-512.png, icon-maskable-512.png   Android home screens and the manifest
//   site.webmanifest       name, colors and icons for "Add to home screen"
import { readdir, writeFile, readFile, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { faviconSvg, rasterSvg, THEME } from './icons/icon.mjs';
import { buildIco } from './icons/ico.mjs';
import { ICON_STYLE } from './icons/style.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Where a site's icons belong. Most sites serve public/ straight from git. A site with a build
 * step (the Component Library) keeps them in static/, which the build copies into public/.
 */
async function sourceDir(apps, site) {
  try { await stat(join(apps, site, 'static')); return join(apps, site, 'static'); }
  catch { return join(apps, site, 'public'); }
}
const apps = join(root, 'apps');

async function sitesToBuild() {
  const asked = process.argv.slice(2);
  if (asked.length) return asked;
  const out = [];
  for (const e of await readdir(apps, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    try { await stat(join(apps, e.name, 'public')); out.push(e.name); } catch { /* not a site, or not built yet */ }
  }
  return out;
}

/** Name and short name for the manifest, read from the site's own home page <title>. */
async function siteNames(site) {
  if (site === '_template') return { name: '__TITLE__ | Ryan Wall Workshop', short: '__TITLE__' };
  const html = await readFile(join(apps, site, 'public', 'index.html'), 'utf8');
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1].trim() ?? 'Ryan Wall Workshop';
  // Home screens cut labels off around 12 characters.
  const SHORT = { home: 'Workshop', realestate: 'Real Estate', components: 'Components' };
  const short = SHORT[site] ?? title.split('|')[0].trim();
  const name = site === 'home' ? 'Ryan Wall Workshop' : title;
  return { name: name.replace(/&amp;/g, '&'), short: short.replace(/&amp;/g, '&') };
}

export function manifest({ name, short }) {
  return JSON.stringify({
    name,
    short_name: short,
    start_url: '/',
    scope: '/',
    display: 'browser',
    background_color: THEME.light,
    theme_color: THEME.light,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }, null, 2) + '\n';
}

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
const page = await browser.newPage();

/** Render an SVG string to PNG bytes at size x size, with a transparent background. */
async function png(svg, size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

try {
  for (const site of await sitesToBuild()) {
    // The template gets the main site's icon; new-site.mjs tells you to regenerate for the new slug.
    const look = site === '_template' ? 'home' : site;
    const pub = await sourceDir(apps, site);
    const rounded = rasterSvg(ICON_STYLE, look);
    const full = rasterSvg(ICON_STYLE, look, { shape: 'full' });
    const maskable = rasterSvg(ICON_STYLE, look, { shape: 'maskable' });

    await writeFile(join(pub, 'favicon.svg'), faviconSvg(ICON_STYLE, look));
    await writeFile(join(pub, 'favicon.ico'), buildIco([
      { size: 16, data: await png(rounded, 16) },
      { size: 32, data: await png(rounded, 32) },
      { size: 48, data: await png(rounded, 48) },
    ]));
    await writeFile(join(pub, 'apple-touch-icon.png'), await png(full, 180));
    await writeFile(join(pub, 'icon-192.png'), await png(rounded, 192));
    await writeFile(join(pub, 'icon-512.png'), await png(rounded, 512));
    await writeFile(join(pub, 'icon-maskable-512.png'), await png(maskable, 512));
    await writeFile(join(pub, 'site.webmanifest'), manifest(await siteNames(site)));
    console.log(`icons: ${pub.slice(root.length + 1)} (${ICON_STYLE}, ${look})`);
  }
} finally {
  await browser.close();
}
