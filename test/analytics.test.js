// Cloudflare Web Analytics is added by Cloudflare at the edge (automatic setup), not by a script
// tag in this repo. Cloudflare inserts <script src="https://static.cloudflareinsights.com/beacon.min.js/...">
// before </body> and the beacon reports to this site's own /cdn-cgi/rum. Every Content-Security-Policy
// has to allow both, or the browser blocks the beacon and the dashboard stays empty with no error
// anywhere we'd see it. Setup steps: docs/cloudflare-setup.md, "Web Analytics".
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const apps = join(root, 'apps');
const BEACON_HOST = 'https://static.cloudflareinsights.com';

const exists = (p) => stat(p).then(() => true, () => false);

/** Every Content-Security-Policy value in a _headers file, with the path rule it sits under. */
function policies(text) {
  const out = [];
  let rule = '';
  for (const line of text.split('\n')) {
    if (/^\S/.test(line) && !line.startsWith('#')) rule = line.trim();
    const m = line.match(/^\s+Content-Security-Policy:\s*(.+)$/);
    if (m) out.push({ rule, csp: m[1] });
  }
  return out;
}

/** The sources listed for one directive, falling back to default-src like a browser does. */
function sources(csp, name) {
  const dirs = Object.fromEntries(csp.split(';').map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map(([k, ...v]) => [k, v]));
  return dirs[name] || dirs['default-src'] || [];
}

test('policies() and sources() read a _headers file', () => {
  const p = policies("/\n  X-Frame-Options: DENY\n/a/\n  Content-Security-Policy: default-src 'self'; script-src 'self' https://x.test\n");
  assert.deepEqual(p.map((x) => x.rule), ['/a/']);
  assert.deepEqual(sources(p[0].csp, 'script-src'), ["'self'", 'https://x.test']);
  assert.deepEqual(sources(p[0].csp, 'connect-src'), ["'self'"], 'falls back to default-src');
});

test('every site policy lets the Cloudflare Web Analytics beacon load and report', async () => {
  let checked = 0;
  for (const site of await readdir(apps)) {
    // The Component Library keeps its _headers in static/ (Vite copies it into public/ on build).
    let file = join(apps, site, 'static', '_headers');
    if (!(await exists(file))) file = join(apps, site, 'public', '_headers');
    if (!(await exists(file))) continue;
    for (const { rule, csp } of policies(await readFile(file, 'utf8'))) {
      const where = `${file.slice(root.length + 1)} (${rule})`;
      assert.ok(sources(csp, 'script-src').includes(BEACON_HOST), `${where}: script-src needs ${BEACON_HOST}`);
      assert.ok(sources(csp, 'connect-src').includes("'self'"), `${where}: connect-src needs 'self' for /cdn-cgi/rum`);
      checked++;
    }
  }
  assert.ok(checked >= 8, `expected the home, case study, SEO tools, real estate and Component Library policies, found ${checked}`);
});

test('no page says there is no analytics', async () => {
  const html = await readFile(join(apps, 'home', 'public', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /no analytics/i);
  assert.match(html, /Cloudflare Web Analytics/, 'the home page says what is measured');
});
