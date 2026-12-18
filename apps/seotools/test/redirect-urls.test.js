import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseUrl, parseList, stem, cleanQuery } from '../public/redirect-mapper/js/urls.js';

test('parseUrl reads full URLs, bare domains and paths', () => {
  const full = parseUrl('https://www.Example.com/Services/Roof-Repair/?utm_source=x');
  assert.equal(full.host, 'www.example.com');
  assert.equal(full.path, '/Services/Roof-Repair/');
  assert.equal(full.query, '', 'tracking parameters are dropped');
  assert.equal(full.key, '/services/roof-repair');
  assert.equal(full.slug, 'roof-repair');

  assert.equal(parseUrl('example.com/about').host, 'example.com');
  assert.equal(parseUrl('/about-us/').host, '');
  assert.equal(parseUrl('about-us').path, '/about-us');
  assert.equal(parseUrl('//cdn.example.com/a').host, 'cdn.example.com');
});

test('parseUrl ignores WordPress date folders, extensions and index files', () => {
  const u = parseUrl('/2019/05/12/how-to-fix-roof-leaks.html');
  assert.deepEqual(u.slugTokens, ['fix', 'roof', 'leak']);
  assert.equal(parseUrl('/blog/index.php').key, '/blog');
  assert.equal(parseUrl('/').key, '/');
});

test('parseUrl keeps real query strings and their words', () => {
  const u = parseUrl('/?page_id=12');
  assert.equal(u.query, '?page_id=12');
  assert.equal(u.key, '/?page_id=12');
  assert.ok(parseUrl('/shop?product=blue-widget').tokens.includes('widget'));
});

test('parseUrl rejects things that are not URLs', () => {
  assert.equal(parseUrl(''), null);
  assert.equal(parseUrl('mailto:a@b.c'), null);
  assert.equal(parseUrl('Old page title here'), null);
});

test('percent-encoded paths decode for matching', () => {
  const u = parseUrl('/caf%C3%A9-menu/');
  assert.equal(u.decoded, '/café-menu/');
  assert.equal(u.slug, 'café-menu');
  assert.equal(parseUrl('/100%-guarantee').decoded, '/100%-guarantee', 'a bare % does not throw');
});

test('stem folds plurals and -ing', () => {
  assert.equal(stem('repairs'), 'repair');
  assert.equal(stem('gutters'), 'gutter');
  assert.equal(stem('roofing'), 'roof');
  assert.equal(stem('batteries'), 'battery');
  assert.equal(stem('glass'), 'glass');
  assert.equal(stem('status'), 'status');
});

test('cleanQuery keeps order and drops trackers', () => {
  assert.equal(cleanQuery('?b=2&utm_medium=cpc&a=1&gclid=z'), '?b=2&a=1');
  assert.equal(cleanQuery('?fbclid=1'), '');
});

test('parseList handles one-per-line lists with duplicates and junk', () => {
  const r = parseList('/a/\n/A\n\n# comment\n/b\nnot a url at all\n');
  assert.deepEqual(r.urls.map((u) => u.path), ['/a/', '/b']);
  assert.equal(r.duplicates, 1);
  assert.deepEqual(r.rejected, ['not a url at all']);
});

test('parseList reads a sitemap', () => {
  const xml = `<?xml version="1.0"?><urlset><url><loc>https://example.com/a?x=1&amp;y=2</loc></url>
    <url><loc><![CDATA[https://example.com/b/]]></loc></url></urlset>`;
  assert.deepEqual(parseList(xml).urls.map((u) => u.path + u.query), ['/a?x=1&y=2', '/b/']);
});

test('parseList finds the Address column in a crawler export', () => {
  const csv = '"Address","Content Type","Status Code"\n"https://example.com/a","text/html",200\n"https://example.com/b, c","text/html",200\n';
  assert.deepEqual(parseList(csv).urls.map((u) => u.path), ['/a', '/b,%20c']);
});

test('parseList takes the URL cell from headerless CSV lines', () => {
  assert.deepEqual(parseList('Roof repair,/roof-repair/\nGutters,/gutters/').urls.map((u) => u.path), ['/roof-repair/', '/gutters/']);
});

test('the copied fuzzy matcher still matches the home page original', async () => {
  const a = await readFile(new URL('../public/redirect-mapper/js/fuzzy.js', import.meta.url), 'utf8');
  const b = await readFile(new URL('../../home/public/js/fuzzy.js', import.meta.url), 'utf8');
  assert.equal(a, b, 'apps/seotools/public/redirect-mapper/js/fuzzy.js drifted from apps/home/public/js/fuzzy.js; copy it again');
});
