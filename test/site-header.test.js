// The shared header: one template (scripts/site-header.mjs), written into every page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderHeader, stampHeader, stampShared, renderFooter, listPages, NAV, HOME, SITES } from '../scripts/site-header.mjs';

const apps = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps');

test('every page with a header marker is up to date (run npm run headers if this fails)', async () => {
  for (const page of await listPages(apps)) {
    const html = await readFile(page.file, 'utf8');
    assert.equal(stampShared(html, page), html, page.file);
  }
});

test('every workshop page outside the real estate tools uses the shared header', async () => {
  const pages = (await listPages(apps)).filter((p) => !p.file.endsWith('404.html'));
  for (const page of pages) {
    const html = await readFile(page.file, 'utf8');
    if (!html.includes('class="site-header"') && !html.includes('class="site-header" ')) continue; // tool pages keep their own header
    if (page.app === 'home' && page.path === '/') continue; // checked below
    assert.match(html, /<!-- site-header/, `${page.file} has a hand-written header; wrap it in <!-- site-header --> markers`);
  }
});

test('root domain pages are sticky with relative links; subdomains are not sticky and link home', () => {
  const root = renderHeader({ root: true, path: '/case-studies/white-screen/' });
  assert.match(root, /<header class="site-header" data-sticky>/);
  assert.match(root, /<a href="\/case-studies\/" aria-current="page">Case studies<\/a>/);
  assert.doesNotMatch(root, /https:\/\//);

  const sub = renderHeader({ path: '/' });
  assert.match(sub, /<header class="site-header">/);
  for (const [label, href] of NAV) assert.ok(sub.includes(`href="${HOME}${href}"`), label);
  assert.ok(sub.includes(`class="brand" href="${HOME}/"`));
  assert.doesNotMatch(sub, /aria-current/);
  assert.doesNotMatch(sub, /github\.com/i);
});

test('local links come first and are marked current on their own page', () => {
  const html = renderHeader({ path: '/', local: [['SEO Tools', '/']] });
  const inline = html.slice(html.indexOf('<ul class="nav">'), html.indexOf('</ul>'));
  const labels = [...inline.matchAll(/>([^<>]+)<\/a><\/li>/g)].map((m) => m[1]);
  assert.deepEqual(labels, ['SEO Tools', 'All tools', 'Case studies', 'Game', 'About']);
  assert.match(html, /<a href="\/" aria-current="page">SEO Tools<\/a>/);
  assert.match(html, /class="brand brand-short"/);
});

test('on phones one main link hides, never the current one', () => {
  assert.match(renderHeader({ root: true, path: '/' }), /<li class="nav-wide"><a href="\/case-studies\/">/);
  const cs = renderHeader({ root: true, path: '/case-studies/' });
  assert.match(cs, /<li class="nav-wide"><a href="\/#about">/);
  assert.doesNotMatch(cs, /<li class="nav-wide"><a href="\/case-studies\/"/);
});

test('stamping is safe to run twice and keeps per-page options', () => {
  const src = '<body>\n  <!-- site-header {"compactAfter":".hero"} -->\n  <p>old</p>\n  <!-- /site-header -->\n<main></main>';
  const once = stampHeader(src, { root: true, path: '/' });
  assert.equal(stampHeader(once, { root: true, path: '/' }), once);
  assert.match(once, /data-sticky data-compact-after="\.hero"/);
  assert.doesNotMatch(once, /old/);
});

test('home page header matches the shared look and is sticky', async () => {
  const html = await readFile(join(apps, 'home', 'public', 'index.html'), 'utf8');
  const header = html.match(/<header class="site-header"[^>]*>[\s\S]*?<\/header>/)[0];
  assert.match(header, /data-sticky data-compact-after="\.hero"/);
  assert.ok(header.includes(renderHeader({ root: true }).split('\n').slice(2, 6).join('\n')), 'brand markup matches the shared header');
  const labels = [...header.matchAll(/data-palette-section="([^"]+)"/g)].map((m) => m[1]);
  for (const [label] of NAV) assert.ok(labels.includes(label), `home nav has ${label}`);
});

test('every workshop page outside the real estate tools uses the shared footer', async () => {
  for (const page of await listPages(apps)) {
    const html = await readFile(page.file, 'utf8');
    if (!html.includes('class="site-footer"')) continue;
    if (page.app === 'components') continue; // build output; the partial is stamped at build time
    assert.match(html, /<!-- site-footer -->/, `${page.file} has a hand-written footer; wrap it in <!-- site-footer --> markers`);
  }
});

test('footer links every workshop site; relative on the root domain, full links on subdomains', () => {
  const home = renderFooter({ root: true, path: '/' });
  assert.match(home, /&copy; \d{4} Ryan Wall<\/p>/, 'the home page does not link to itself');
  assert.match(home, /href="\/case-studies\/"/);
  assert.match(home, /<a href="mailto:ryan@ryanwallworkshop\.com">Contact<\/a>/);
  const cs = renderFooter({ root: true, path: '/case-studies/' });
  assert.match(cs, /<a href="\/">Ryan Wall<\/a>/);
  const sub = renderFooter({ path: '/' });
  for (const [label] of SITES) assert.ok(sub.includes(`>${label}</a>`), label);
  assert.ok(sub.includes(`href="${HOME}/#tools"`));
  assert.doesNotMatch(sub, /github\.com/i);
});

test('phone menu: a popover with every link, opened by a button, no hidden ones', () => {
  const html = renderHeader({ path: '/', local: [['SEO Tools', '/']] });
  assert.match(html, /<button type="button" class="icon-btn menu-btn" popovertarget="site-menu" aria-label="Menu">/);
  const menu = html.slice(html.indexOf('<nav class="site-menu" id="site-menu" popover aria-label="Menu">'));
  const labels = [...menu.matchAll(/>([^<>]+)<\/a><\/li>/g)].map((m) => m[1]);
  assert.deepEqual(labels, ['SEO Tools', 'All tools', 'Case studies', 'Game', 'About']);
  assert.doesNotMatch(menu, /nav-wide/);
});

test('pages with the shared header load site-theme.js before their stylesheets, and every copy matches', async () => {
  const { readFile: rf } = await import('node:fs/promises');
  const src = await rf(join(apps, 'home', 'public', 'site-theme.js'), 'utf8');
  for (const dir of ['seotools/public', 'realestate/public', '_template/public', 'components/static']) {
    assert.equal(await rf(join(apps, dir, 'site-theme.js'), 'utf8'), src, `${dir}/site-theme.js is out of date (run npm run headers)`);
  }
  for (const page of await listPages(apps)) {
    const html = await readFile(page.file, 'utf8');
    if (!/<!-- site-header/.test(html) && !(page.app === 'home' && page.path === '/')) continue;
    const tag = html.indexOf('<script src="/site-theme.js"></script>');
    assert.ok(tag > -1 && tag < html.indexOf('rel="stylesheet"'), page.file);
  }
});
