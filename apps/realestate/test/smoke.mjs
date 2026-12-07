// Browser smoke test: every page loads without script errors, its data files load,
// and every link between the tools points at a page that exists.
// Run: npm run test:realestate   (PW_CHANNEL=chrome to use installed Chrome)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };

// Mimics Cloudflare's auto-trailing-slash: /map/ serves map/index.html.
const server = createServer(async (req, res) => {
  let file = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (file.endsWith('/')) file += 'index.html';
  try {
    const path = join(pub, file);
    if ((await stat(path)).isDirectory()) { res.writeHead(301, { location: file + '/' }); return res.end(); }
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(path));
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(0);
const base = `http://localhost:${server.address().port}`;

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
const failures = [];
const internalLinks = new Set();

try {
  for (const path of ['/', '/map/', '/toolkit/', '/toolkit/#run', '/toolkit/#debt', '/triple-x/', '/calculator/']) {
    const page = await browser.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(`script error: ${e.message}`));
    page.on('response', (r) => { if (r.url().startsWith(base) && r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
    // Fonts and the shared stylesheet are on other hosts; they are not what this test is about.
    await page.route((url) => !url.href.startsWith(base), (r) => r.fulfill({ status: 200, body: '' }));
    await page.goto(base + path, { waitUntil: 'networkidle', timeout: 60_000 });
    const links = await page.$$eval('a[href]', (as) => as.map((a) => a.href));
    for (const l of links) if (l.startsWith(base)) internalLinks.add(l.split('#')[0]);
    assert.ok(!(await page.content()).includes('claude.ai/artifact'), `${path} still links to a claude.ai artifact`);
    if (problems.length) failures.push(`${path}\n  ${problems.join('\n  ')}`);
    else console.log(`ok ${path}`);
    await page.close();
  }

  for (const link of internalLinks) {
    const res = await fetch(link);
    if (res.status >= 400) failures.push(`broken link: ${link} (${res.status})`);
  }
  console.log(`checked ${internalLinks.size} internal links`);
  assert.deepEqual(failures, [], failures.join('\n'));
  console.log('smoke: all pages passed');
} finally {
  await browser.close();
  server.close();
}
