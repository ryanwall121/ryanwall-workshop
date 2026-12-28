// Checks the small things every page on every site should have: a good title and description,
// a canonical URL that matches the sitemap, a share card with a real 1200x630 image, the favicon
// set, and a manifest. Catches a new page or a new site that forgot one of them.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readIco, buildIco } from '../scripts/icons/ico.mjs';
import { faviconSvg, rasterSvg, STYLES } from '../scripts/icons/icon.mjs';
import { addHead, addSiteBar, rewriteLinks, TOOL_META, TOOLS, MAX_FILE_BYTES } from '../scripts/realestate-pages.mjs';
import { EMAIL } from '../scripts/site-header.mjs';
import { PAGES } from '../scripts/make-share-images.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const apps = join(root, 'apps');

const exists = (p) => stat(p).then(() => true, () => false);
const hostOf = (site) => (site === 'home' ? 'ryanwallworkshop.com' : `${site}.ryanwallworkshop.com`);

/** Width and height from a PNG's IHDR chunk. */
function pngSize(buf) {
  assert.equal(buf.toString('ascii', 1, 4), 'PNG', 'not a PNG');
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

async function htmlFiles(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await htmlFiles(p));
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

const sites = (await readdir(apps, { withFileTypes: true }))
  .filter((e) => e.isDirectory() && !e.name.startsWith('_'))
  .map((e) => e.name);

const meta = (html, key) => {
  const re = new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`);
  return html.match(re)?.[1];
};

for (const site of sites) {
  const pub = join(apps, site, 'public');
  const host = hostOf(site);

  test(`${site}: favicon set and manifest`, async () => {
    const ico = readIco(await readFile(join(pub, 'favicon.ico')));
    assert.equal(ico.type, 1);
    assert.deepEqual(ico.images.map((i) => i.size), [16, 32, 48]);
    for (const img of ico.images) assert.deepEqual(pngSize(img.data), { w: img.size, h: img.size });

    const svg = await readFile(join(pub, 'favicon.svg'), 'utf8');
    assert.match(svg, /prefers-color-scheme:dark/, 'favicon.svg has no dark mode colors');
    assert.doesNotMatch(svg, /<text/, 'favicon.svg should use outlined letters, not <text>');

    assert.deepEqual(pngSize(await readFile(join(pub, 'apple-touch-icon.png'))), { w: 180, h: 180 });
    const man = JSON.parse(await readFile(join(pub, 'site.webmanifest'), 'utf8'));
    assert.ok(man.name && man.short_name, 'manifest needs name and short_name');
    assert.ok(man.short_name.length <= 12, `short_name "${man.short_name}" gets cut off on home screens`);
    assert.ok(man.icons.some((i) => i.purpose === 'maskable'), 'manifest needs a maskable icon');
    for (const icon of man.icons) {
      const [w, h] = icon.sizes.split('x').map(Number);
      assert.deepEqual(pngSize(await readFile(join(pub, icon.src))), { w, h }, icon.src);
    }
  });

  test(`${site}: robots.txt points at this site's sitemap`, async () => {
    const robots = await readFile(join(pub, 'robots.txt'), 'utf8');
    assert.match(robots, new RegExp(`Sitemap: https://${host.replace(/\./g, '\\.')}/sitemap\\.xml`));
  });

  test(`${site}: security.txt has the contact address and hasn't expired`, async () => {
    const text = await readFile(join(pub, '.well-known', 'security.txt'), 'utf8');
    assert.ok(text.includes(`Contact: mailto:${EMAIL}\n`), 'contact should match EMAIL in scripts/site-header.mjs');
    assert.ok(text.includes(`Canonical: https://${host}/.well-known/security.txt\n`));
    const expires = new Date(text.match(/^Expires: (.+)$/m)[1]);
    assert.ok(expires > new Date(), 'security.txt has expired; set a new date less than a year out in every site');
  });

  const sitemap = await readFile(join(pub, 'sitemap.xml'), 'utf8');
  const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

  for (const file of await htmlFiles(pub)) {
    const rel = relative(pub, file).split(sep).join('/');
    const html = await readFile(file, 'utf8');
    const is404 = rel === '404.html';

    test(`${site}/${rel}: head basics`, () => {
      assert.match(html, /<html lang="en"[\s>]/i);
      const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
      assert.ok(title, 'missing <title>');
      assert.ok(title.length <= 60, `title is ${title.length} characters; Google cuts off around 60`);
      assert.match(html, /<link rel="icon" href="\/favicon\.ico" sizes="32x32">/);
      assert.match(html, /<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml">/);
      assert.match(html, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png">/);
      assert.match(html, /<link rel="manifest" href="\/site\.webmanifest">/);
      assert.match(html, /<meta name="theme-color"/);
      assert.doesNotMatch(title, /\u2014/, 'no em dashes in titles');
    });

    // Ryan, 2026-12-07: the code is shared on request, not linked from the public sites.
    // Home and realestate are switched over in their own threads; add them here once they are.
    if (['seotools', 'components'].includes(site)) {
      test(`${site}/${rel}: no links to the GitHub repo`, () => {
        assert.doesNotMatch(html, /href="https:\/\/github\.com\//);
      });
    }

    if (is404) {
      test(`${site}/404.html: kept out of search`, () => {
        assert.match(html, /<meta name="robots" content="noindex">/);
      });
      test(`${site}/404.html: has the site header and footer, so a dead link isn't a dead end`, () => {
        assert.match(html, /<header class="site-header"/);
        assert.match(html, /<footer class="site-footer"/);
      });
      continue;
    }

    test(`${site}/${rel}: search and share tags`, async () => {
      const path = '/' + rel.replace(/index\.html$/, '');
      const url = `https://${host}${path}`;
      const desc = meta(html, 'description');
      assert.ok(desc, 'missing meta description');
      assert.ok(desc.length >= 50 && desc.length <= 160, `description is ${desc.length} characters; aim for 50 to 160`);
      assert.doesNotMatch(desc, /\u2014/, 'no em dashes in descriptions');
      assert.equal(html.match(/<link rel="canonical" href="([^"]+)">/)?.[1], url, 'canonical should be this page');
      assert.ok(listed.includes(url), `${url} is not in sitemap.xml`);
      assert.equal(meta(html, 'og:url'), url);
      assert.ok(meta(html, 'og:title') && meta(html, 'og:description'), 'missing og:title or og:description');
      assert.equal(meta(html, 'twitter:card'), 'summary_large_image');
      assert.ok(meta(html, 'og:image:alt'), 'missing og:image:alt');

      const img = meta(html, 'og:image');
      assert.ok(img?.startsWith(`https://${host}/`), 'og:image should be an absolute URL on this site');
      const imgFile = join(pub, ...new URL(img).pathname.split('/').filter(Boolean));
      assert.deepEqual(pngSize(await readFile(imgFile)), { w: 1200, h: 630 }, img);

      assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, 'each page should have exactly one <h1>');
      for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
        assert.doesNotThrow(() => JSON.parse(m[1]), 'JSON-LD does not parse');
      }
    });
  }

  test(`${site}: every sitemap URL has a last-changed date`, () => {
    const dates = [...sitemap.matchAll(/<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/g)];
    assert.equal(dates.length, listed.length);
  });

  test(`${site}: every sitemap URL has a page`, async () => {
    for (const url of listed) {
      const path = new URL(url).pathname;
      assert.ok(await exists(join(pub, ...path.split('/').filter(Boolean), 'index.html')), `${url} has no page`);
    }
  });
}

test('share image list covers only pages that exist', async () => {
  for (const [site, path] of PAGES) {
    assert.ok(await exists(join(apps, site, 'public', ...path.split('/').filter(Boolean), 'index.html')), `${site}${path}`);
  }
});

test('ico writer round-trips', () => {
  const a = Buffer.from('fake-png-16'), b = Buffer.from('fake-png-32-longer');
  const ico = readIco(buildIco([{ size: 16, data: a }, { size: 32, data: b }]));
  assert.equal(ico.count, 2);
  assert.deepEqual(ico.images.map((i) => [i.size, i.data.toString()]), [[16, 'fake-png-16'], [32, 'fake-png-32-longer']]);
});

test('every icon style builds for every site', () => {
  for (const style of Object.keys(STYLES)) {
    for (const site of ['home', 'seotools', 'realestate', 'not-in-the-list']) {
      assert.match(faviconSvg(style, site), /^<svg [^>]*viewBox="0 0 32 32">/);
      for (const shape of ['rounded', 'full', 'maskable']) assert.match(rasterSvg(style, site, { shape }), /<path/);
    }
  }
});

test('realestate head block is added once, even when a sync runs twice', () => {
  const page = '<!DOCTYPE html><html lang="en"><head>\n<meta charset="utf-8">\n<title>Count the Cost</title>\n<link rel="stylesheet" href="x.css">\n</head></html>';
  const once = addHead(page, 'housing-market-map');
  assert.equal(addHead(once, 'housing-market-map'), once);
  assert.equal((once.match(/rel="canonical"/g) || []).length, 1);
  assert.match(once, /<title>Housing Market Map: US Rental Markets by Metro and Zip<\/title>/);
  for (const m of Object.values(TOOL_META)) assert.ok(m.title.length <= 60 && m.description.length <= 160, m.name);
});

test('realestate sync renames the map and adds the site bar once', () => {
  const src = '<body>\n<header class="top"><h1>Count the cost before you build</h1>'
    + '<a href="https://claude.ai/artifact/FqFjnPjhkGZaSTfsMMzWnR#metro-1" target="_blank" rel="noopener">Market map ↗</a></header>'
    + '<a class="mapbtn" href="https://claude.ai/artifact/FqFjnPjhkGZaSTfsMMzWnR"><span class="lg">Market map</span></a>'
    + "<script>const PUB='/map/';</script></body>";
  const once = addSiteBar(rewriteLinks(src));
  assert.equal(addSiteBar(rewriteLinks(once)), once);
  assert.match(once, /<h1>Housing Market Map<\/h1>/);
  assert.match(once, /<span class="lg">Housing Market Map<\/span>/);
  assert.match(once, /<a href="\/housing-market-map\/#metro-1">Market map<\/a>/);
  // Copy link pastes PUB + '#metro-...' elsewhere, so it must be a full URL.
  assert.match(once, /PUB='https:\/\/realestate\.ryanwallworkshop\.com\/housing-market-map\/'/);
  assert.equal((once.match(/class="rww-bar"/g) || []).length, 1);
  assert.match(once, /<a href="https:\/\/ryanwallworkshop\.com\/">Ryan Wall Workshop<\/a>/);
});

test('old real estate map URLs redirect to the new one', async () => {
  const rules = (await readFile(join(apps, 'realestate', 'public', '_redirects'), 'utf8'))
    .split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.trim().split(/\s+/));
  assert.deepEqual(rules, [
    ['/map', '/housing-market-map/', '301'],
    ['/map/*', '/housing-market-map/:splat', '301'],
    // No hash on the target, so the visitor's #zip-80817 survives the redirect.
    ['/calculator', '/toolkit/', '301'],
    ['/calculator/*', '/toolkit/', '301'],
  ]);
  assert.ok(!(await exists(join(apps, 'realestate', 'public', 'calculator'))), 'retired calculator folder is still deployed');
  for (const [, to] of rules) {
    assert.ok(await exists(join(apps, 'realestate', 'public', 'housing-market-map', 'index.html')), to);
  }
});

test('every real estate tool page links back to the hub and the main site', async () => {
  for (const tool of Object.values(TOOLS)) {
    const html = await readFile(join(apps, 'realestate', 'public', tool, 'index.html'), 'utf8');
    assert.match(html, /<div class="rww-bar">.*?<nav aria-label="Breadcrumb">/, tool);
    assert.match(html, /href="https:\/\/ryanwallworkshop\.com\/case-studies\/"/, tool);
    assert.match(html, /href="https:\/\/ryanwallworkshop\.com\/"/, tool);
    assert.match(html, /<li><a href="\/">Real Estate Tools<\/a><\/li>/, tool);
  }
});

test('template has no links to the GitHub repo', async () => {
  for (const f of ['index.html', '404.html']) {
    assert.doesNotMatch(await readFile(join(apps, '_template', 'public', f), 'utf8'), /github\.com/i, f);
  }
});

test('new-site.mjs leaves binary files alone', async () => {
  const src = await readFile(join(root, 'scripts', 'new-site.mjs'), 'utf8');
  const TEXT = new RegExp(src.match(/export const TEXT = \/(.+)\/;/)[1]);
  for (const f of ['index.html', 'app.css', 'robots.txt', 'sitemap.xml', '_headers', 'site.webmanifest', 'favicon.svg']) assert.ok(TEXT.test(f), f);
  for (const f of ['favicon.ico', 'icon-192.png', 'og.png']) assert.ok(!TEXT.test(f), f);
});

test('real estate site deploys no pipeline output, no oversized files and no old names', async () => {
  const pub = join(apps, 'realestate', 'public');
  const walk = async (dir) => (await Promise.all((await readdir(dir, { withFileTypes: true })).map((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  }))).flat();
  for (const file of await walk(pub)) {
    const rel = relative(pub, file).split(sep).join('/');
    assert.ok(!rel.split('/').includes('data-src'), `${rel}: data-src is pipeline output and should not be deployed`);
    assert.ok((await stat(file)).size <= MAX_FILE_BYTES, `${rel} is over Cloudflare's 25 MiB per-file limit`);
    if (/\.(html|js)$/.test(rel)) {
      const text = await readFile(file, 'utf8');
      assert.doesNotMatch(text, /Count the Cost/i, `${rel} still says Count the Cost`);
      assert.doesNotMatch(text, /claude\.ai\/artifact/, `${rel} still links to a claude.ai artifact`);
      assert.doesNotMatch(text, /<span class="lg">Market map<\/span>/, `${rel} nav still says Market map`);
      // Ryan, 2026-12-07: no links to his GitHub on this site.
      assert.doesNotMatch(text, /github\.com\/ryanwall121/i, `${rel} links to Ryan's GitHub`);
    }
  }
});

test('real estate site stays out of search results until WealthBuilders approves', async () => {
  const headers = await readFile(join(apps, 'realestate', 'public', '_headers'), 'utf8');
  // Under the site-wide /* rule, so every page and file gets it.
  assert.match(headers, /^\/\*\r?\n(?:[ \t]+#.*\r?\n)*[ \t]+X-Robots-Tag: noindex\r?$/m);
});

test('case studies have breadcrumb data that ends on the page itself', async () => {
  const dir = join(apps, 'home', 'public', 'case-studies');
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const html = await readFile(join(dir, e.name, 'index.html'), 'utf8');
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const crumbs = data['@graph'].find((n) => n['@type'] === 'BreadcrumbList')?.itemListElement;
    assert.deepEqual(crumbs?.map((c) => c.item), [
      'https://ryanwallworkshop.com/',
      'https://ryanwallworkshop.com/case-studies/',
      `https://ryanwallworkshop.com/case-studies/${e.name}/`,
    ], e.name);
  }
});
