// Temporary: prints what the home page is doing in WebKit, to explain cross-browser failures.
// Not a test. Removed once the WebKit failures are understood.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { launch, browserName } from './browser.mjs';

const pub = join(import.meta.dirname, '..', 'apps', 'home', 'public');
const headers = await readFile(join(pub, '_headers'), 'utf8');
const csp = headers.match(/^\/\r?\n\s+Content-Security-Policy: (.+)$/m)?.[1];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const file = path === '/' ? 'index.html' : path.slice(1);
  try {
    const body = await readFile(join(pub, file));
    const h = { 'content-type': types[extname(file)] || 'application/octet-stream' };
    if (path === '/') h['content-security-policy'] = csp;
    res.writeHead(200, h).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);
const base = `http://localhost:${server.address().port}`;
const browser = await launch();
console.log(`# probe browser: ${browserName} ${browser.version()}`);
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
page.on('console', (m) => console.log(`[console.${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`));
await page.goto(base + '/', { waitUntil: 'load' });
await page.waitForTimeout(2500);
const out = await page.evaluate(async () => {
  const frames = [];
  const btn = document.getElementById('theme-toggle');
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => requestAnimationFrame(r));
    const b = btn?.getBoundingClientRect();
    frames.push(b ? `${b.x.toFixed(1)},${b.y.toFixed(1)} ${b.width.toFixed(1)}x${b.height.toFixed(1)}` : 'no button');
  }
  const anims = document.getAnimations().map((a) => {
    const t = a.effect?.target;
    const who = t ? `${t.tagName?.toLowerCase()}${t.id ? '#' + t.id : ''}${t.className && typeof t.className === 'string' ? '.' + t.className.split(' ').slice(0, 2).join('.') : ''}${a.effect?.pseudoElement || ''}` : '?';
    return `${a.constructor.name} ${a.animationName || a.transitionProperty || a.id || ''} on ${who} ${a.playState} iter=${a.effect?.getTiming?.().iterations}`;
  });
  const nav = performance.getEntriesByType('navigation')[0];
  return {
    htmlClass: document.documentElement.className,
    headerClass: document.querySelector('.site-header')?.className,
    toggleFrames: frames,
    animations: anims.slice(0, 30),
    animationCount: anims.length,
    supportedEntryTypes: PerformanceObserver.supportedEntryTypes,
    nav: nav ? { responseStart: nav.responseStart, activationStart: nav.activationStart, type: nav.type } : null,
    metrics: [...document.querySelectorAll('[data-metric]')].map((r) => `${r.dataset.metric}=${r.dataset.state} "${r.querySelector('.m-value')?.textContent}" "${r.querySelector('.m-rating')?.textContent}"`),
    story: document.getElementById('story')?.outerHTML.slice(0, 300),
    xrayToggles: document.querySelectorAll('[data-xray-toggle]').length,
    paletteReady: !!document.getElementById('palette'),
    startedFeatures: document.documentElement.dataset,
    viewTransition: typeof document.startViewTransition,
  };
});
console.log(JSON.stringify(out, null, 2));
await page.click('#theme-toggle', { timeout: 5000 }).then(() => console.log('click ok'), (e) => console.log('click failed: ' + e.message.split('\n').slice(0, 8).join(' | ')));
await page.waitForTimeout(800);
console.log('theme after click:', await page.getAttribute('html', 'data-theme'));
await browser.close();
server.close();
