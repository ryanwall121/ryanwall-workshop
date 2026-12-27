// The game has to pass its own test: a byte budget, gzipped, like the rest of the site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'playground', 'just-one-more-script');
const BUDGET = { html: 10 * 1024, js: 60 * 1024, css: 12 * 1024 };

async function files(d, ext) {
  const out = [];
  for (const e of await readdir(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) out.push(...await files(p, ext));
    else if (e.name.endsWith(ext)) out.push(p);
  }
  return out;
}
const gz = async (list) => (await Promise.all(list.map(async (f) => gzipSync(await readFile(f), { level: 9 }).length))).reduce((a, b) => a + b, 0);

test('the game stays inside its byte budget (gzipped)', async () => {
  const sizes = { html: await gz([join(dir, 'index.html')]), js: await gz(await files(dir, '.js')), css: await gz(await files(dir, '.css')) };
  for (const k of Object.keys(BUDGET)) assert.ok(sizes[k] <= BUDGET[k], `${k}: ${sizes[k]} bytes, budget ${BUDGET[k]}`);
  console.log(`# game bytes gzipped: html ${sizes.html}, js ${sizes.js}, css ${sizes.css}`);
});
