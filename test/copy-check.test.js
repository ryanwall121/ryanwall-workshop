// Tests for the copy check in scripts/copy-check. These use made-up text, not the real pages:
// the "Copy check" CI job is what scans the real pages.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findHits, normalize } from '../scripts/copy-check/rules.mjs';
import { extractText, decodeEntities } from '../scripts/copy-check/extract.mjs';
import { checkHtml, isAllowed, run } from '../scripts/copy-check/check.mjs';

const rulesHit = (text) => findHits(text).map((h) => h.rule);

test('flags em dashes, including the entity forms', () => {
  assert.deepEqual(rulesHit('Fast pages — every time.'), ['em-dash']);
  assert.deepEqual(rulesHit(decodeEntities('Fast pages &mdash; every time.')), ['em-dash']);
  assert.deepEqual(rulesHit(decodeEntities('Fast pages &#8212; every time.')), ['em-dash']);
});

test('flags a spaced en dash but not a number range', () => {
  assert.deepEqual(rulesHit('Fast pages – every time.'), ['en-dash-as-em-dash']);
  assert.deepEqual(rulesHit('From 2019–2022 I ran it.'), []);
});

test('flags banned words in any form, as whole words only', () => {
  assert.deepEqual(rulesHit('We leveraged caching.'), ['banned-word']);
  assert.deepEqual(rulesHit('A seamless checkout.'), ['banned-word']);
  assert.deepEqual(rulesHit('This serves as the index.'), ['banned-word']);
  assert.deepEqual(rulesHit('Unlocking speed.'), ['banned-word']);
  // Whole words: "navigation" is a normal UI word, "harnessed" is not.
  assert.deepEqual(rulesHit('Skip the navigation.'), []);
  assert.deepEqual(rulesHit('Unrealmistic test.'), []);
});

test('flags inflated words but leaves literal "critical" alone', () => {
  assert.deepEqual(rulesHit('A crucial step.'), ['inflated-word']);
  assert.deepEqual(rulesHit('It quietly broke.'), ['inflated-word']);
  assert.deepEqual(rulesHit('Inline the critical CSS.'), []);
  assert.deepEqual(rulesHit('It passes Core Web Vitals.'), []);
  assert.deepEqual(rulesHit('Speed is vital.'), ['inflated-word']);
});

test('flags "not X, it\'s Y" and "not just X, but Y"', () => {
  assert.deepEqual(rulesHit("It's not just a speed fix, it's a new site."), ['not-x-its-y']);
  assert.deepEqual(rulesHit("This isn't about plugins. It's about weight."), ['not-x-its-y']);
  assert.deepEqual(rulesHit('Not just faster, but lighter.'), ['not-just-but']);
  assert.deepEqual(rulesHit("It's not on the list."), []);
});

test('flags a short question answered right away, not a real question', () => {
  assert.deepEqual(rulesHit('The result? A faster site.'), ['self-answered-question']);
  assert.deepEqual(rulesHit('It was slow. The fix? One index.'), ['self-answered-question']);
  assert.equal(findHits('The fix? One index.')[0].match, 'The fix?');
  assert.deepEqual(rulesHit('Why does the page take twelve seconds to load on a phone?'), []);
  assert.deepEqual(rulesHit('Why? Because the query ran twice.'), ['self-answered-question']);
  assert.deepEqual(rulesHit('Got a slow page? Paste the URL.'), []);
});

test('flags staging phrases and filler, with curly apostrophes too', () => {
  assert.deepEqual(rulesHit('Here’s the thing: it was cached.'), ['staging-phrase']);
  assert.deepEqual(rulesHit('The real problem was the query.'), ['staging-phrase']);
  assert.deepEqual(rulesHit('We cut it in order to ship.'), ['staging-phrase']);
  assert.deepEqual(rulesHit('The problem was the query.'), []);
});

test("Ryan's own phrases are not flagged", () => {
  assert.deepEqual(rulesHit("I'm gonna be honest, fair enough, real quick, to be fair."), []);
});

test('plain copy passes', () => {
  assert.deepEqual(rulesHit('Load time dropped from 12 seconds to 1.5. We added caching, and the white screens stopped.'), []);
});

test('normalize straightens quotes and collapses spaces', () => {
  assert.equal(normalize('  it’s   “fast” \n'), 'it\'s "fast"');
});

test('extractText skips scripts, styles and comments', () => {
  const html = `<p>Seen</p>
<script>const s = "leverage — robust";</script>
<style>.x::after { content: "—"; }</style>
<!-- a seamless comment -->`;
  assert.deepEqual(extractText(html).map((c) => c.text), ['Seen']);
});

test('extractText keeps inline tags in one sentence and splits blocks', () => {
  const chunks = extractText('<p>It is <em>not</em> slow.</p><p>Second</p><ul><li>One</li><li>Two</li></ul>');
  assert.deepEqual(chunks.map((c) => c.text), ['It is not slow.', 'Second', 'One', 'Two']);
});

test('extractText reads titles, meta descriptions and text attributes', () => {
  const html = `<head><title>Home</title>
<meta name="description" content="A robust site">
<meta property="og:title" content="Share title">
<meta name="viewport" content="width=device-width">
</head><img alt="Chart of load times"><button aria-label="Close dialog"></button>`;
  assert.deepEqual(
    extractText(html).map((c) => `${c.where}: ${c.text}`),
    ['text: Home', 'meta description: A robust site', 'meta og:title: Share title', 'alt: Chart of load times', 'aria-label: Close dialog'],
  );
});

test('extractText reports the line each chunk starts on', () => {
  const html = '<html>\n<body>\n<script>\n\n</script>\n<p>\n  Line six\n</p>';
  assert.deepEqual(extractText(html).map((c) => [c.text, c.line]), [['Line six', 7]]);
});

test('checkHtml tags hits with file, line and where', () => {
  const [hit] = checkHtml('<p>ok</p>\n<p>A seamless page.</p>', 'apps/x/public/index.html');
  assert.equal(hit.file, 'apps/x/public/index.html');
  assert.equal(hit.line, 2);
  assert.equal(hit.where, 'text');
  assert.equal(hit.match, 'seamless');
});

test('isAllowed needs the same rule and a bit of the same text', () => {
  const hit = { rule: 'banned-word', file: 'apps/a/public/index.html', chunk: 'Use arrow keys to navigate the map.' };
  assert.ok(isAllowed({ rule: 'banned-word', text: 'navigate the map' }, hit));
  assert.ok(isAllowed({ rule: 'banned-word', file: 'apps/a/public/index.html', text: 'NAVIGATE THE MAP' }, hit));
  assert.ok(!isAllowed({ rule: 'inflated-word', text: 'navigate the map' }, hit));
  assert.ok(!isAllowed({ rule: 'banned-word', file: 'apps/b/public/index.html', text: 'navigate the map' }, hit));
  assert.ok(!isAllowed({ rule: 'banned-word', text: 'navigate the site' }, hit));
});

test('run sorts hits into failures, report-only and allowed, and spots stale allow entries', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'copy-check-'));
  try {
    const page = async (site, html) => {
      await mkdir(join(dir, 'apps', site, 'public'), { recursive: true });
      await writeFile(join(dir, 'apps', site, 'public', 'index.html'), html);
    };
    await page('home', '<p>A seamless page.</p><p>Use arrow keys to navigate the map.</p>');
    await page('synced', '<p>A robust tool.</p>');
    await page('_template', '<p>Delve in.</p>'); // folders starting with _ are skipped
    await mkdir(join(dir, 'apps', 'empty'), { recursive: true }); // no public folder yet

    const result = await run({
      rootDir: dir,
      allow: {
        reportOnly: { synced: 'copy lives in another repo' },
        allow: [
          { rule: 'banned-word', text: 'navigate the map', reason: 'literal keyboard instructions' },
          { rule: 'em-dash', text: 'gone', reason: 'page changed' },
        ],
      },
    });
    assert.equal(result.pages, 2);
    assert.deepEqual(result.failures.map((h) => h.match), ['seamless']);
    assert.deepEqual(result.reportOnly.map((h) => h.match), ['robust']);
    assert.deepEqual(result.allowed.map((h) => h.match), ['navigate']);
    assert.deepEqual(result.unusedAllow.map((e) => e.text), ['gone']);
    assert.deepEqual(result.skipped, ['empty']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
