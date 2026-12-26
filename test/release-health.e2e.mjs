// Browser test for scripts/release-health/collect.mjs: plants each kind of problem in a page and
// checks the collector reports it. If this passes, a red release health check means the site, not the checker.
// Run: npm run test:e2e:release-health   (set PW_CHANNEL=chrome to use an installed Chrome)
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { collect } from '../scripts/release-health/collect.mjs';

const pages = {
  '/clean': '<!doctype html><title>Clean</title><h1>Hello</h1><p>Nothing wrong here.</p>',
  '/js-error': '<!doctype html><title>Error</title><h1>Hello</h1><script>setTimeout(() => { throw new Error("planted") }, 50)</script>',
  '/missing-image': '<!doctype html><title>404</title><h1>Hello</h1><img src="/nope.png" alt="">',
  '/csp': '<!doctype html><title>CSP</title><h1>Hello</h1><script>document.body.append("inline ran")</script>',
  '/shift': '<!doctype html><title>Shift</title><style>body{margin:0}</style><div id="top"></div><h1 style="font-size:40px">Hello</h1><p>Some text that moves.</p>'
    + '<script>addEventListener("load", () => setTimeout(() => { document.getElementById("top").style.height = "300px" }, 400))</script>',
  '/busy': '<!doctype html><title>Busy</title><h1>Hello</h1><script>const end = performance.now() + 300; while (performance.now() < end) {}</script>',
};
const server = createServer((req, res) => {
  const body = pages[new URL(req.url, 'http://x').pathname];
  const headers = { 'content-type': 'text/html' };
  if (req.url === '/csp') headers['content-security-policy'] = "script-src 'none'";
  res.writeHead(body ? 200 : 404, headers).end(body || 'not found');
}).listen(0);
const base = `http://localhost:${server.address().port}`;

const launch = {};
if (process.env.PW_CHANNEL) launch.channel = process.env.PW_CHANNEL;
if (process.env.PW_EXECUTABLE) Object.assign(launch, { executablePath: process.env.PW_EXECUTABLE, args: ['--no-sandbox', '--headless=new', '--disable-gpu'] });
const browser = await chromium.launch(launch);

let failed = 0;
async function check(name, fn) {
  try { await fn(); console.log(`ok - ${name}`); } catch (err) { failed++; console.log(`not ok - ${name}\n  ${err.message.split('\n').join('\n  ')}`); }
}

await check('a clean page reports nothing wrong', async () => {
  const m = await collect(browser, `${base}/clean`);
  assert.equal(m.jsErrors, 0); assert.equal(m.failedRequests, 0); assert.equal(m.cspViolations, 0);
  assert.ok(m.ttfbMs >= 0 && m.lcpMs > 0, `TTFB ${m.ttfbMs}, LCP ${m.lcpMs}`);
  assert.ok(m.pageKB > 0 && m.requests >= 1);
});
await check('a thrown error counts as a JS error, with the message', async () => {
  const m = await collect(browser, `${base}/js-error`);
  assert.equal(m.jsErrors, 1);
  assert.match(m.errorSamples.join(' '), /planted/);
});
await check('a missing image counts as one failed request, not also as a JS error', async () => {
  const m = await collect(browser, `${base}/missing-image`);
  assert.equal(m.failedRequests, 1);
  assert.equal(m.jsErrors, 0);
});
await check('a blocked inline script counts as a CSP violation', async () => {
  const m = await collect(browser, `${base}/csp`);
  assert.ok(m.cspViolations >= 1, `cspViolations ${m.cspViolations}`);
  assert.equal(m.jsErrors, 0);
});
await check('content pushed down after load shows up as layout shift', async () => {
  const m = await collect(browser, `${base}/shift`);
  assert.ok(m.cls > 0.05, `CLS ${m.cls}`);
});
await check('a long script shows up as blocked main-thread time', async () => {
  const m = await collect(browser, `${base}/busy`);
  assert.ok(m.longTaskMs > 100, `long tasks ${m.longTaskMs} ms`);
});

await browser.close();
server.close();
if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
