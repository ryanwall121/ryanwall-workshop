// Unit tests for scripts/release-health/health.mjs: the rules that decide whether a release is healthy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { median, summarize, evaluate, verdict, renderMarkdown, liveFileFor, normalizeHtml, sameContent, METRICS } from '../scripts/release-health/health.mjs';

const slo = JSON.parse(readFileSync(new URL('../scripts/release-health/slo.json', import.meta.url), 'utf8'));
const clean = { ttfbMs: 120, lcpMs: 900, cls: 0, longTaskMs: 0, jsErrors: 0, failedRequests: 0, cspViolations: 0, pageKB: 300, scriptKB: 40, requests: 20 };

test('median takes the lower middle and skips missing values', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2);
  assert.equal(median([null, 5, NaN]), 5);
  assert.equal(median([]), null);
});

test('summarize: timings take the median, errors take the worst run', () => {
  const s = summarize([{ ...clean, lcpMs: 800 }, { ...clean, lcpMs: 3000, jsErrors: 1, errorSamples: ['JS: boom'] }, { ...clean, lcpMs: 900 }]);
  assert.equal(s.lcpMs, 900);
  assert.equal(s.jsErrors, 1);
  assert.deepEqual(s.errorSamples, ['JS: boom']);
});

test('a clean page has no findings', () => {
  assert.deepEqual(evaluate(clean, slo), []);
});

test('going over a limit fails', () => {
  const f = evaluate({ ...clean, lcpMs: 2600 }, slo);
  assert.equal(f.length, 1);
  assert.deepEqual([f[0].key, f[0].kind, f[0].severity], ['lcpMs', 'limit', 'fail']);
});

test('a regression needs both the percent and the amount', () => {
  const before = { ...clean, lcpMs: 1000 };
  // +200 ms is 20%: under both bars
  assert.deepEqual(evaluate({ ...clean, lcpMs: 1200 }, slo, before), []);
  // +400 ms is 40%: over both
  assert.equal(evaluate({ ...clean, lcpMs: 1400 }, slo, before)[0].kind, 'regression');
  // a tiny page doubling by 10 KB is over the percent but under the amount
  assert.deepEqual(evaluate({ ...clean, pageKB: 20 }, slo, { ...clean, pageKB: 10 }), []);
});

test('known slow pages warn on speed but still fail on errors', () => {
  const f = evaluate({ ...clean, cls: 0.4, jsErrors: 2 }, slo, null, { knownSlow: true });
  assert.equal(f.find((x) => x.key === 'cls').severity, 'warn');
  assert.equal(f.find((x) => x.key === 'jsErrors').severity, 'fail');
});

test('verdict fails the release when any page fails', () => {
  const pages = [
    { url: 'a', findings: [] },
    { url: 'b', findings: [{ key: 'cls', severity: 'warn' }] },
  ];
  assert.equal(verdict(pages).healthy, true);
  pages.push({ url: 'c', findings: [{ key: 'jsErrors', severity: 'fail' }] });
  assert.deepEqual(verdict(pages), { healthy: false, failing: ['c'] });
});

test('every limit and regression rule in slo.json names a known metric', () => {
  for (const key of Object.keys(slo.limits)) assert.ok(METRICS[key], `limits.${key}`);
  for (const key of Object.keys(slo.regression).filter((k) => !k.startsWith('_'))) assert.ok(METRICS[key], `regression.${key}`);
  for (const p of slo.pages) assert.ok(slo.sites[p.site], `pages: unknown site ${p.site}`);
});

test('the summary names the failing metric in plain words', () => {
  const md = renderMarkdown({ tag: 'v2026.12.26', previousTag: 'v2026.12.18.7', pages: [
    { url: 'ryanwallworkshop.com/', metrics: { ...clean, lcpMs: 3100 }, findings: evaluate({ ...clean, lcpMs: 3100 }, slo) },
  ] });
  assert.match(md, /past its limits \(v2026\.12\.26\)/);
  assert.match(md, /Fail: LCP 3100 ms, limit 2500 ms/);
  assert.match(md, /Compared with v2026\.12\.18\.7/);
});

test('repo paths map to the live URL that serves them', () => {
  assert.deepEqual(liveFileFor('apps/home/public/index.html'), { site: 'home', path: '/' });
  assert.deepEqual(liveFileFor('apps/home/public/case-studies/index.html'), { site: 'home', path: '/case-studies/' });
  assert.deepEqual(liveFileFor('apps/seotools/public/page-inspector/js/checks.js'), { site: 'seotools', path: '/page-inspector/js/checks.js' });
  assert.equal(liveFileFor('apps/home/public/_headers'), null);
  assert.equal(liveFileFor('apps/components/src/components/tabs.js'), null);
  assert.equal(liveFileFor('docs/release-health.md'), null);
});

test('HTML matches once the Cloudflare beacon is removed', () => {
  const repo = '<html><body><h1>Hi</h1>\n</body></html>';
  const live = '<html><body><h1>Hi</h1> <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon=\'{"token":"x"}\'></script></body></html>';
  assert.equal(normalizeHtml(repo), normalizeHtml(live));
  assert.ok(sameContent(repo, live, true));
  assert.equal(sameContent(repo, live.replace('Hi', 'Hello'), true), false);
  assert.equal(sameContent('a{}', 'a{ }', false), false);
});
