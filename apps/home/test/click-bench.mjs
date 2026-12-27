// Click-to-tool timing: how long from clicking a tool in the home page hero until that tool is
// usable on its own subdomain. Written to measure the speculation rules prefetch (FIXLOG, 2026-12-10).
//
// Run: npm run bench:click            (5 runs per case; BENCH_RUNS=9 for more)
//
// It serves the real sites the way Cloudflare does, close enough to compare before and after:
// - every host on one local HTTPS server: ryanwallworkshop.com, realestate. and seotools.
//   (Chrome is told those names point here, and to trust the throwaway certificate, so the
//   pages run on their real https URLs and the HTTP cache behaves as it would live);
// - each site's _headers rules applied (CSP, Cache-Control), plus Cloudflare's defaults for
//   everything else: `Cache-Control: public, max-age=0, must-revalidate` and an ETag;
// - brotli compression and HTTP/2.
// Network speed is set with Chrome's DevTools throttling, which adds a fixed delay per request
// and caps bandwidth. It is a model, not a real phone network, so compare runs with each other
// and don't read the numbers as what a visitor will see to the millisecond.
import http2 from 'node:http2';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants as z } from 'node:zlib';
import { chromium } from 'playwright';
import { types } from '../../../test/serve.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SITES = {
  'ryanwallworkshop.com': join(root, 'home', 'public'),
  'realestate.ryanwallworkshop.com': join(root, 'realestate', 'public'),
  'seotools.ryanwallworkshop.com': join(root, 'seotools', 'public'),
};
const RUNS = Number(process.env.BENCH_RUNS || 5);
const NETWORKS = {
  'Broadband (40 ms, 20 Mbps)': { latency: 40, downloadThroughput: 20e6 / 8, uploadThroughput: 5e6 / 8 },
  'Phone 4G (150 ms, 9 Mbps)': { latency: 150, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 },
};
// How the visitor gets to the click. A mouse usually rests on the link a moment first; a tap or a
// quick click gives only the time between pressing and letting go.
const STYLES = {
  'hover 300 ms, then click': { hover: 300, press: 90 },
  'quick tap (no hover)': { hover: 0, press: 90 },
};

/** _headers -> [{ re, headers: [[name, value]] }], in file order. Only the splat (*) form is used here. */
function parseHeaders(text) {
  const rules = [];
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      const re = new RegExp(`^${line.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);
      rules.push({ re, headers: [] });
    } else if (/^\s+!\s+/.test(line)) {
      // Detach: drop a header set by a rule that sorts earlier, same as Cloudflare.
      rules.at(-1)?.headers.push([line.trim().slice(1).trim().toLowerCase(), null]);
    } else {
      const i = line.indexOf(':');
      rules.at(-1)?.headers.push([line.slice(0, i).trim().toLowerCase(), line.slice(i + 1).trim()]);
    }
  }
  return rules;
}

/** The response headers Cloudflare would send for a path: its defaults, then every matching rule
 *  (a header set by several rules is joined with commas, as Cloudflare does). */
function headersFor(rules, path) {
  const set = {};
  for (const { re, headers } of rules) {
    if (!re.test(path)) continue;
    for (const [k, v] of headers) {
      if (v === null) delete set[k];
      else set[k] = set[k] ? `${set[k]}, ${v}` : v;
    }
  }
  return { 'cache-control': 'public, max-age=0, must-revalidate', ...set };
}

function certificate() {
  const dir = mkdtempSync(join(tmpdir(), 'rww-bench-'));
  const key = join(dir, 'key.pem'), cert = join(dir, 'cert.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=ryanwallworkshop.com',
    '-addext', 'subjectAltName=DNS:ryanwallworkshop.com,DNS:*.ryanwallworkshop.com', '-keyout', key, '-out', cert], { stdio: 'ignore' });
  const spki = execFileSync('sh', ['-c', `openssl x509 -in ${cert} -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`]).toString().trim();
  return { key: readFileSync(key), cert: readFileSync(cert), spki };
}

function startServer(tls, log) {
  const rules = Object.fromEntries(Object.entries(SITES).map(([h, dir]) => [h, parseHeaders(readFileSync(join(dir, '_headers'), 'utf8'))]));
  const packed = new Map(); // brotli output, made once per file
  const server = http2.createSecureServer({ ...tls, allowHTTP1: true }, (req, res) => {
    const host = (req.headers[':authority'] || req.headers.host || '').split(':')[0];
    const dir = SITES[host];
    const path = decodeURIComponent(new URL(req.url, 'https://x').pathname);
    let file = join(dir || '/nonexistent', path.endsWith('/') ? `${path}index.html` : path);
    try { if (statSync(file).isDirectory()) { res.writeHead(307, { location: `${path}/` }); return res.end(); } } catch {
      file = join(dir || '/nonexistent', '404.html');
    }
    let body;
    try { body = readFileSync(file); } catch { res.writeHead(404); return res.end(); }
    const head = { 'content-type': types[extname(file)] || 'application/octet-stream', ...headersFor(rules[host] || [], path) };
    head.etag = `"${createHash('sha1').update(body).digest('hex').slice(0, 16)}"`;
    log.push({ host, path, purpose: req.headers['sec-purpose'] || '' });
    if (req.headers['if-none-match'] === head.etag) { res.writeHead(304, head); return res.end(); }
    if (/^(text|application\/(json|xml|manifest)|image\/svg)/.test(head['content-type']) && /\bbr\b/.test(req.headers['accept-encoding'] || '')) {
      if (!packed.has(file)) packed.set(file, brotliCompressSync(body, { params: { [z.BROTLI_PARAM_QUALITY]: 5 } }));
      body = packed.get(file);
      head['content-encoding'] = 'br';
    }
    res.writeHead(file.endsWith('404.html') ? 404 : 200, head);
    res.end(body);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

async function oneRun(browser, net, style, log) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 800 } }); // cold cache every run
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, ...net });
  await page.goto('https://ryanwallworkshop.com/', { waitUntil: 'load' });
  await page.waitForTimeout(1500); // let the home page settle (its after-load extras start here)
  const link = page.locator('.shelf a[data-piece="map"]');
  const box = await link.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  log.length = 0;
  if (style.hover) { await page.mouse.move(x, y); await page.waitForTimeout(style.hover); }
  const t0 = Date.now();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(style.press);
  await page.mouse.up();
  await page.waitForURL('https://realestate.ryanwallworkshop.com/housing-market-map/', { timeout: 60_000, waitUntil: 'commit' });
  // "Usable": the county map is drawn (thousands of county shapes) and the headline numbers are in.
  await page.waitForFunction(() => document.querySelectorAll('#g path').length > 1000 && document.querySelector('#kpis')?.textContent.trim(), null, { timeout: 60_000, polling: 25 });
  const ready = await page.evaluate(() => Date.now());
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0];
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
    return { start: performance.timeOrigin, responseEnd: n.responseEnd, fcp, prefetched: n.deliveryType === 'navigational-prefetch' };
  });
  const afterClick = log.filter((r) => r.host.startsWith('realestate'));
  await context.close();
  return {
    navStart: nav.start - t0, // the press, then the zoom (js/showcase.js DURATION) plays first, by design
    docReady: nav.start + nav.responseEnd - t0,
    fcp: nav.start + nav.fcp - t0,
    ready: ready - t0,
    docPrefetched: nav.prefetched,
    prefetched: afterClick.filter((r) => r.purpose.includes('prefetch')).map((r) => r.path),
    // Files the tool page asked the server for again although they were prefetched: a cache miss.
    refetched: afterClick.filter((r, i) => !r.purpose && afterClick.some((p, j) => j < i && p.purpose && p.path === r.path)).map((r) => r.path),
  };
}

const tls = certificate();
const log = [];
const server = await startServer(tls, log);
const port = server.address().port;
// Everything stays on this machine, so the browser skips any proxy set in the environment.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/proxy/i.test(k)));
const browser = await chromium.launch({
  env,
  args: [`--host-resolver-rules=MAP ryanwallworkshop.com 127.0.0.1:${port}, MAP *.ryanwallworkshop.com 127.0.0.1:${port}`,
    `--ignore-certificate-errors-spki-list=${tls.spki}`]
});
try {
  console.log(`Click the Housing Market Map in the hero, ${RUNS} runs per case, median shown (ms after the press).\n`);
  for (const [netName, net] of Object.entries(NETWORKS)) {
    for (const [styleName, style] of Object.entries(STYLES)) {
      const runs = [];
      for (let i = 0; i < RUNS; i++) runs.push(await oneRun(browser, net, style, log));
      const m = (k) => Math.round(median(runs.map((r) => r[k])));
      console.log(`${netName}, ${styleName}`);
      console.log(`  navigation starts ${m('navStart')}, page HTML in ${m('docReady')}, first paint ${m('fcp')}, map ready ${m('ready')}`);
      console.log(`  runs (map ready): ${runs.map((r) => Math.round(r.ready)).join(', ')}`);
      console.log(`  page HTML came from a prefetch: ${runs.filter((r) => r.docPrefetched).length}/${runs.length}; prefetched: ${[...new Set(runs.flatMap((r) => r.prefetched))].join(' ') || 'nothing'}`);
      console.log(`  asked for again after prefetch: ${[...new Set(runs.flatMap((r) => r.refetched))].join(' ') || 'nothing'}\n`);
    }
  }
} finally {
  await browser.close();
  server.close();
}
