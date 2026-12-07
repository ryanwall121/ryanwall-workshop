import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitText, displayUrl } from '../public/page-inspector/js/serp.js';
import { diffRuns } from '../public/page-inspector/js/history.js';
import { normalizeInput, toMarkdown } from '../public/page-inspector/js/ui.js';

// Fake font: every character is 10px wide.
const measure = (s) => [...s].length * 10;

test('fitText leaves short text alone', () => {
  assert.deepEqual(fitText('Short title', 600, measure), { text: 'Short title', cut: false, px: 110 });
});

test('fitText cuts on a word boundary with an ellipsis that still fits', () => {
  const r = fitText('one two three four five six', 150, measure);
  assert.equal(r.cut, true);
  assert.ok(measure(r.text) <= 150, r.text);
  assert.equal(r.text, 'one two three …');
});

test('fitText handles a single huge word', () => {
  assert.equal(fitText('x'.repeat(100), 50, measure).text, '…');
});

test('displayUrl looks like a result breadcrumb', () => {
  assert.equal(displayUrl('https://www.a.example/services/roof%20repair/'), 'a.example › services › roof repair');
});

test('normalizeInput accepts what people type', () => {
  assert.equal(normalizeInput(' example.com '), 'https://example.com/');
  assert.equal(normalizeInput('http://example.com/a#b'), 'http://example.com/a');
  assert.equal(normalizeInput(''), '');
  assert.equal(normalizeInput('exa mple'), '');
});

const run = (over) => ({
  url: 'u', at: 1, score: 70, status: 200, finalUrl: 'https://a/', title: 'T', description: 'D', canonical: 'c',
  h1: ['H'], wordCount: 500, schemaTypes: ['WebSite'], problems: [{ id: 'alt', message: '2 of 3 images have no alt attribute.' }], ...over,
});

test('diffRuns says nothing when nothing changed', () => {
  assert.deepEqual(diffRuns(run(), run({ at: 2 })), []);
  assert.deepEqual(diffRuns(null, run()), []);
});

test('diffRuns reports fixes, new problems and changed fields', () => {
  const out = diffRuns(run(), run({ score: 85, title: 'New', schemaTypes: ['Plumber', 'WebSite'], problems: [{ id: 'h1', message: 'No H1 heading.' }] }));
  assert.ok(out.includes('Score up 15 (from 70 to 85).'));
  assert.ok(out.includes('Title changed from "T" to "New".'));
  assert.ok(out.includes('New structured data: Plumber.'));
  assert.ok(out.includes('Fixed: 2 of 3 images have no alt attribute.'));
  assert.ok(out.includes('New problem: No H1 heading.'));
});

test('diffRuns does not call a reworded problem "fixed"', () => {
  const out = diffRuns(run(), run({ problems: [{ id: 'alt', message: '1 of 3 images have no alt attribute.' }] }));
  assert.ok(!out.some((l) => l.startsWith('Fixed')));
});

test('toMarkdown lists failures before warnings', () => {
  const md = toMarkdown({
    url: 'https://a/', facts: { title: 'T' },
    data: { finalUrl: 'https://a/', status: 200, bytes: 2048, chain: [{}] },
    result: { score: 60, findings: [{ severity: 'warn', category: 'Content', message: 'w' }, { severity: 'fail', category: 'Indexing', message: 'f' }] },
  });
  assert.ok(md.indexOf('Fix first') < md.indexOf('Worth a look'));
  assert.match(md, /Score: 60\/100/);
});
