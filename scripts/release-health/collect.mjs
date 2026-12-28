// Release health: load one page in a real browser and measure it.
// A fresh browser context per run, so every run starts with an empty cache, like a first-time visitor.
// The page runs on a phone-sized screen with the CPU slowed 4x (the same slowdown Lighthouse uses
// for a mid-range phone). The network is not slowed: this measures the real CDN.

// Runs inside the page before any of its own scripts. Buffered observers also catch entries
// that happened before they were created.
const IN_PAGE = () => {
  const rh = (window.__rh = { lcp: 0, cls: 0, clsWindow: 0, clsFirst: -1e9, clsLast: -1e9, longTasks: 0, csp: [] });
  const watch = (type, fn) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true }); } catch {} };
  watch('largest-contentful-paint', (e) => { rh.lcp = e.startTime; });
  // CLS the way Chrome counts it: the worst 5 s session window, gaps of 1 s start a new window.
  watch('layout-shift', (e) => {
    if (e.hadRecentInput) return;
    if (e.startTime - rh.clsLast > 1000 || e.startTime - rh.clsFirst > 5000) { rh.clsWindow = 0; rh.clsFirst = e.startTime; }
    rh.clsWindow += e.value; rh.clsLast = e.startTime; rh.cls = Math.max(rh.cls, rh.clsWindow);
  });
  // The part of each long task past 50 ms, added up: the same idea as Total Blocking Time.
  watch('longtask', (e) => { rh.longTasks += Math.max(0, e.duration - 50); });
  document.addEventListener('securitypolicyviolation', (e) => rh.csp.push(`${e.violatedDirective} blocked ${e.blockedURI || 'inline'}`));
};

/**
 * @param {import('playwright').Browser} browser
 * @param {string} url
 * @param {{firstParty?: (host:string)=>boolean, ignoreCrossOriginFailures?: boolean}} options
 */
export async function collect(browser, url, { firstParty = () => true, ignoreCrossOriginFailures = false } = {}) {
  const context = await browser.newContext({
    // No isMobile: in Chrome's mobile emulation every layout shift is marked as following user input,
    // so CLS always reads 0. A phone-sized viewport with touch gives the same layout without that.
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36 RWW-release-health',
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript(IN_PAGE);

  const errorSamples = [];
  let jsErrors = 0, failedRequests = 0, bytes = 0, scriptBytes = 0, requests = 0;
  const origin = new URL(url).origin;
  page.on('pageerror', (e) => { jsErrors++; errorSamples.push(`JS: ${e.message.split('\n')[0]}`); });
  page.on('console', (m) => {
    // CSP reports and failed loads are counted on their own (below), so skip Chrome's console copies of them.
    if (m.type() !== 'error' || /Content Security Policy|^Failed to load resource/i.test(m.text())) return;
    jsErrors++; errorSamples.push(`Console: ${m.text().slice(0, 160)}`);
  });
  const countFailure = (req, why) => {
    const sameOrigin = new URL(req.url()).origin === origin;
    if (ignoreCrossOriginFailures && !sameOrigin) return;
    failedRequests++; errorSamples.push(`Request: ${why} ${req.url().slice(0, 120)}`);
  };
  page.on('requestfailed', (req) => countFailure(req, req.failure()?.errorText || 'failed'));
  page.on('requestfinished', async (req) => {
    requests++;
    const res = await req.response().catch(() => null);
    if (res && res.status() >= 400) countFailure(req, `HTTP ${res.status()}`);
    const sizes = await req.sizes().catch(() => null);
    const size = sizes ? sizes.responseBodySize + sizes.responseHeadersSize : 0;
    bytes += size;
    if (req.resourceType() === 'script') scriptBytes += size;
  });

  const response = await page.goto(url, { waitUntil: 'load', timeout: 60_000 });
  if (!response || response.status() >= 400) { failedRequests++; errorSamples.push(`Page: HTTP ${response?.status() ?? 'no response'}`); }
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(1500); // late shifts and late long tasks

  const inPage = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    return { ...window.__rh, ttfb: nav ? nav.responseStart - nav.startTime : null };
  });
  const thirdParty = [...new Set((await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name)))
    .map((u) => new URL(u).host).filter((h) => !firstParty(h)))];
  await context.close();

  return {
    ttfbMs: inPage.ttfb,
    lcpMs: inPage.lcp || null,
    cls: inPage.cls,
    longTaskMs: inPage.longTasks,
    jsErrors,
    failedRequests,
    cspViolations: inPage.csp.length,
    pageKB: bytes / 1024,
    scriptKB: scriptBytes / 1024,
    requests,
    thirdPartyHosts: thirdParty,
    errorSamples: [...errorSamples, ...inPage.csp.map((c) => `CSP: ${c}`)].slice(0, 5),
  };
}
