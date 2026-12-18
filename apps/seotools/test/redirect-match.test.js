import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseList } from '../public/redirect-mapper/js/urls.js';
import { matchAll, band } from '../public/redirect-mapper/js/match.js';

const list = (s) => parseList(s).urls;

// A small contractor migration, the kind this tool is for.
const OLD = list(`https://www.peakroofing.example/
https://www.peakroofing.example/about-us/
https://www.peakroofing.example/services/roof-repair/
https://www.peakroofing.example/services/gutter-cleaning/
https://www.peakroofing.example/2019/05/how-to-spot-hail-damage/
https://www.peakroofing.example/contact.html
https://www.peakroofing.example/?page_id=42
https://www.peakroofing.example/servics/roof-replacment/`);
const NEW = list(`https://peakroofing.example/
https://peakroofing.example/about/
https://peakroofing.example/roof-repair/
https://peakroofing.example/roof-replacement/
https://peakroofing.example/gutters/cleaning/
https://peakroofing.example/blog/spotting-hail-damage/
https://peakroofing.example/contact/
https://peakroofing.example/financing/`);

const best = (i, m) => (m[i][0] ? NEW[m[i][0].index].path : null);

test('matches a typical contractor migration', () => {
  const m = matchAll(OLD, NEW);
  assert.equal(best(0, m), '/');
  assert.equal(m[0][0].reason, 'Same path');
  assert.equal(best(1, m), '/about/');
  assert.equal(best(2, m), '/roof-repair/');
  assert.equal(m[2][0].reason, 'Same slug');
  assert.ok(m[2][0].score >= 95);
  assert.equal(best(3, m), '/gutters/cleaning/');
  assert.equal(best(4, m), '/blog/spotting-hail-damage/');
  assert.equal(best(5, m), '/contact/');
  assert.equal(best(7, m), '/roof-replacement/', 'typos still land via trigrams');
});

test('a query-string-only URL has nothing to match on', () => {
  const m = matchAll(OLD, NEW);
  assert.ok(!m[6][0] || m[6][0].score < 40, JSON.stringify(m[6][0]));
});

test('rare words outweigh common folder names', () => {
  const olds = list('/services/gutter-guards/');
  const news = list('/services/roof-repair/\n/services/siding/\n/services/windows/\n/gutter-guards/');
  assert.equal(news[matchAll(olds, news)[0][0].index].path, '/gutter-guards/');
});

test('keeps runner-ups for close calls', () => {
  const m = matchAll(list('/roof-repair-denver/'), list('/roof-repair/\n/roof-repair-colorado-springs/\n/denver/'));
  assert.ok(m[0].length >= 2);
  assert.ok(m[0][0].score >= m[0][1].score);
});

test('reports progress and finishes 3,000 x 3,000 URLs quickly', () => {
  const words = ['roof', 'gutter', 'siding', 'window', 'repair', 'install', 'cost', 'guide', 'denver', 'springs', 'hail', 'storm', 'metal', 'shingle', 'tile', 'flat'];
  const pick = (n, k) => Array.from({ length: k }, (_, j) => words[(n * (j + 3) * 7 + j) % words.length]).join('-');
  const olds = list(Array.from({ length: 3000 }, (_, i) => `/blog/${pick(i, 3)}-${i}/`).join('\n'));
  const news = list(Array.from({ length: 3000 }, (_, i) => `/resources/${pick(i, 3)}-${i}/`).join('\n'));
  let calls = 0;
  const t0 = performance.now();
  const m = matchAll(olds, news, () => calls++);
  const ms = performance.now() - t0;
  assert.ok(calls >= 12, `progress called ${calls} times`);
  assert.equal(m.length, 3000);
  assert.ok(ms < 15000, `${Math.round(ms)} ms`);
  // The numbered slugs are unique, so every row should find its twin.
  const right = m.filter((r, i) => r[0] && news[r[0].index].path === `/resources/${pick(i, 3)}-${i}/`).length;
  assert.ok(right / 3000 > 0.95, `${right} of 3000 right`);
});

test('band sorts scores into review buckets', () => {
  assert.equal(band(100, 40), 'high');
  assert.equal(band(70, 40), 'check');
  assert.equal(band(45, 40), 'low');
  assert.equal(band(30, 40), 'none');
});

test('shared words are shown as written, not as stems', () => {
  const m = matchAll(list('/financing-options/'), list('/financing/\n/about/'));
  assert.deepEqual(m[0][0].shared, ['financing']);
});
