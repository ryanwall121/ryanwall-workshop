import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fuzzyMatch, search, highlight } from '../public/js/fuzzy.js';

test('letters must appear in order', () => {
  assert.ok(fuzzyMatch('pgins', 'Page Inspector'));
  assert.equal(fuzzyMatch('xyz', 'Page Inspector'), null);
  assert.equal(fuzzyMatch('rp', 'pr'), null);
  assert.equal(fuzzyMatch('toolong', 'tool'), null);
});

test('matching ignores case and surrounding spaces', () => {
  assert.deepEqual(fuzzyMatch('  PAGE ', 'page').indices, [0, 1, 2, 3]);
});

test('finds the word-start alignment, not the first greedy one', () => {
  // Greedy would take "pa[ins]"; the best match is "[Ins]pector".
  assert.deepEqual(fuzzyMatch('ins', 'Pains Inspector').indices, [6, 7, 8]);
  // Initials: "pi" should land on P and I.
  assert.deepEqual(fuzzyMatch('pi', 'Page Inspector').indices, [0, 5]);
});

test('camelCase humps count as word starts', () => {
  assert.deepEqual(fuzzyMatch('pi', 'shapeInspector').indices[1], 5);
});

test('a run of letters beats the same letters scattered', () => {
  const run = fuzzyMatch('tool', 'Tools').score;
  const scattered = fuzzyMatch('tool', 'The ordinary orange lamp').score;
  assert.ok(run > scattered);
});

const cmds = [
  { label: 'About', kw: 'bio contact' },
  { label: 'Tools', kw: 'projects' },
  { label: 'Under the hood', kw: 'core web vitals performance' },
  { label: 'Page Inspector', kw: 'seo audit' },
];
const label = (c) => c.label;
const kw = (c) => c.kw;

test('empty query returns everything in page order', () => {
  assert.deepEqual(search(cmds, ' ', label, kw).map((r) => r.item.label), ['About', 'Tools', 'Under the hood', 'Page Inspector']);
});

test('ranks the best label match first', () => {
  assert.equal(search(cmds, 'insp', label, kw)[0].item.label, 'Page Inspector');
  assert.equal(search(cmds, 'hood', label, kw)[0].item.label, 'Under the hood');
});

test('keywords find items but are not highlighted', () => {
  const [top] = search(cmds, 'vitals', label, kw);
  assert.equal(top.item.label, 'Under the hood');
  assert.deepEqual(top.indices, []);
});

test('label matches outrank keyword-only matches', () => {
  const items = [{ label: 'Audit log', kw: '' }, { label: 'Page Inspector', kw: 'audit' }];
  assert.equal(search(items, 'audit', label, kw)[0].item.label, 'Audit log');
});

test('highlight splits text into runs without HTML', () => {
  assert.deepEqual(highlight('Tools', [0, 1]), [{ text: 'To', hit: true }, { text: 'ols', hit: false }]);
  assert.deepEqual(highlight('<b>', [1]), [{ text: '<', hit: false }, { text: 'b', hit: true }, { text: '>', hit: false }]);
  assert.deepEqual(highlight('', []), []);
});
