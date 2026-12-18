import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseList } from '../public/redirect-mapper/js/urls.js';
import { matchAll } from '../public/redirect-mapper/js/match.js';
import { buildRows, exportable, filterRows, summarize, rowKey } from '../public/redirect-mapper/js/rows.js';
import { SAMPLE_OLD, SAMPLE_NEW } from '../public/redirect-mapper/js/sample.js';

const olds = parseList(SAMPLE_OLD).urls;
const news = parseList(SAMPLE_NEW).urls;
const matches = matchAll(olds, news);
const find = (rows, path) => rows.find((r) => r.from.path + r.from.query === path);

test('sample lists produce a sensible map', () => {
  const rows = buildRows({ olds, news, matches });
  assert.equal(find(rows, '/services/roof-repair/').to.path, '/roofing/repair/');
  assert.equal(find(rows, '/2019/05/how-to-spot-hail-damage/').to.path, '/blog/spotting-hail-damage/');
  assert.equal(find(rows, '/reviews/').unchanged, true);
  assert.equal(find(rows, '/Storm-Damage/').problem, 'case');
  assert.equal(find(rows, '/?page_id=42').to, null);
  assert.ok(!exportable(rows).some((r) => r.unchanged || !r.to));
  const s = summarize(rows);
  assert.equal(s.total, olds.length);
  assert.ok(s.high >= 12 && s.none >= 3, JSON.stringify(s));
});

test('the cutoff moves rows between matched and unmatched', () => {
  const loose = summarize(buildRows({ olds, news, matches, cutoff: 20 }));
  const strict = summarize(buildRows({ olds, news, matches, cutoff: 90 }));
  assert.ok(strict.none > loose.none);
});

test('overrides win, including "leave unmatched", and survive by key', () => {
  const qs = olds.find((u) => u.query === '?page_id=42');
  const repair = olds.find((u) => u.path === '/services/roof-repair/');
  const overrides = { [rowKey(qs)]: 'https://www.peakroofing.example/financing/', [rowKey(repair)]: null };
  const rows = buildRows({ olds, news, matches, overrides });
  const q = find(rows, '/?page_id=42');
  assert.equal(q.to.path, '/financing/');
  assert.equal(q.source, 'manual');
  assert.equal(find(rows, '/services/roof-repair/').to, null);
});

test('a catch-all fills unmatched rows', () => {
  const rows = buildRows({ olds, news, matches, fallback: '/roofing/' });
  assert.ok(rows.every((r) => r.to));
  assert.equal(find(rows, '/gallery/').source, 'fallback');
});

test('filters', () => {
  const rows = buildRows({ olds, news, matches });
  assert.ok(filterRows(rows, 'none').every((r) => !r.to));
  assert.ok(filterRows(rows, 'high').every((r) => r.band === 'high'));
  assert.deepEqual(filterRows(rows, 'all', 'GUTTER').map((r) => r.from.path).sort(),
    ['/2022/04/choosing-gutter-guards/', '/services/gutter-cleaning/', '/services/gutter-guards/']);
});
