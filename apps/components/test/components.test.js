// Unit tests for the Component Library. Run: npm test (from the repo root; it builds first)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, inflateRawSync } from 'node:zlib';
import { nextIndex } from '../src/components/keys.js';
import { dedent, highlight, renderPage } from '../build/docs-pages.js';
import { zip } from '../wp-block/zip.mjs';
import { loadBlock, savedHtml } from './wp-save.mjs';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const horizontal = { prev: 'ArrowLeft', next: 'ArrowRight' };

test('arrow keys move one step and wrap at both ends', () => {
  assert.equal(nextIndex('ArrowRight', 0, 3, horizontal), 1);
  assert.equal(nextIndex('ArrowRight', 2, 3, horizontal), 0);
  assert.equal(nextIndex('ArrowLeft', 0, 3, horizontal), 2);
  assert.equal(nextIndex('Home', 2, 3, horizontal), 0);
  assert.equal(nextIndex('End', 0, 3, horizontal), 2);
});

test('keys that do not move focus return null', () => {
  assert.equal(nextIndex('ArrowDown', 0, 3, horizontal), null);
  assert.equal(nextIndex('Enter', 0, 3, horizontal), null);
  assert.equal(nextIndex('ArrowRight', 0, 0, horizontal), null);
});

test('dedent strips the shared indent and blank edge lines', () => {
  assert.equal(dedent('\n    <a>\n      <b></b>\n    </a>\n  '), '<a>\n  <b></b>\n</a>');
});

test('highlight escapes HTML and colors tags, attributes and values', () => {
  const out = highlight('<button type="button" hidden>Hi & bye</button>');
  assert.match(out, /<span class="t-tag">&lt;button<\/span>/);
  assert.match(out, /<span class="t-attr">type<\/span>=<span class="t-str">"button"<\/span>/);
  assert.match(out, /<span class="t-attr">hidden<\/span>/);
  assert.match(out, /Hi &amp; bye/);
});

test('code samples are copied from the live demo on the same page', () => {
  const html = renderPage('<!--demo:x-->\n  <rw-tabs label="A"></rw-tabs>\n<!--/demo:x-->\n<!--code:x-->', { partials: site, path: '/' });
  assert.match(html, /<pre class="code" tabindex="0"><code><span class="t-tag">&lt;rw-tabs<\/span>/);
});

test('a code sample with no matching demo fails the build instead of rendering empty', () => {
  assert.throws(() => renderPage('<!--code:missing-->', { partials: site, path: '/tabs/' }), /no matching demo/);
});

test('the nav marks the current page', () => {
  const html = renderPage('<!--#include header-->', { partials: join(site, 'partials'), path: '/tabs/' });
  assert.match(html, /<a class="docs-nav__link" href="\/tabs\/" aria-current="page">/);
  assert.equal((html.match(/aria-current/g) || []).length, 1);
});

test('zip writer: headers line up and every file inflates back to the original', () => {
  const files = [{ name: 'p/a.txt', data: Buffer.from('hello') }, { name: 'p/b.txt', data: Buffer.from('world '.repeat(50)) }];
  const buf = zip(files);
  const end = buf.length - 22;
  assert.equal(buf.readUInt32LE(end), 0x06054b50);
  assert.equal(buf.readUInt16LE(end + 10), 2);
  let p = buf.readUInt32LE(end + 16); // start of the central directory
  for (const f of files) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50);
    const local = buf.readUInt32LE(p + 42);
    const nameLen = buf.readUInt16LE(local + 26);
    assert.equal(buf.toString('utf8', local + 30, local + 30 + nameLen), f.name);
    const size = buf.readUInt32LE(local + 18);
    const start = local + 30 + nameLen;
    assert.deepEqual(inflateRawSync(buf.subarray(start, start + size)), f.data);
    p += 46 + buf.readUInt16LE(p + 28);
  }
});

test('WordPress block registers under the name in block.json', async () => {
  const meta = JSON.parse(await readFile(join(site, 'wp-block/rww-accordion/block.json'), 'utf8'));
  const block = await loadBlock();
  assert.equal(block.name, meta.name);
  assert.equal(typeof block.edit, 'function');
});

test('WordPress block saves the same markup the accordion docs describe', async () => {
  const html = await savedHtml({ items: [{ title: 'Q <b>one</b>', body: 'A one' }, { title: 'Q two', body: 'A two' }], headingLevel: 2, single: true });
  assert.equal(
    html,
    '<rw-accordion single="" class="wp-block-rww-accordion">'
      + '<h2><button type="button" aria-expanded="false">Q <b>one</b></button></h2><div hidden><p>A one</p></div>'
      + '<h2><button type="button" aria-expanded="false">Q two</button></h2><div hidden><p>A two</p></div>'
      + '</rw-accordion>',
  );
  assert.doesNotMatch(await savedHtml({ items: [{ title: 'Q', body: 'A' }], headingLevel: 3, single: false }), /single/);
});

// Budget: the whole library has to stay small. If a change pushes it over, that's a conversation,
// not a quiet bump. The overview page shows the real numbers from each build.
test('library stays under its size budget (gzipped)', async () => {
  const gz = async (f) => gzipSync(await readFile(join(site, 'public/lib', f)), { level: 9 }).length;
  assert.ok(await gz('rw-components.js') < 4096, 'rw-components.js is over 4 KB gzipped');
  assert.ok(await gz('rw-components.css') < 2048, 'rw-components.css is over 2 KB gzipped');
});

test('the WordPress plugin ships the same accordion.js as the library', async () => {
  assert.deepEqual(
    await readFile(join(site, 'wp-block/rww-accordion/build/view.js')),
    await readFile(join(site, 'public/lib/accordion.js')),
  );
});
