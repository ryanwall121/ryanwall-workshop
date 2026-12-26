// Release health: the pure part. No browser and no network, so every rule here is covered by
// test/release-health.test.js. check.mjs collects the numbers; this file decides what they mean.
//
// The checks are grouped by the four golden signals from Google's SRE book:
//   latency     how long pages take (TTFB, LCP) and how long the main thread is blocked
//   errors      JavaScript errors, failed requests and Content-Security-Policy violations
//   saturation  how close a page is to its budget: page weight, script weight, request count
//   traffic     not measured here. A test browser is one visitor. Traffic comes from
//               Cloudflare Web Analytics (real visitors), see docs/release-health.md.

/** Which signal each metric belongs to, and how to show it. */
export const METRICS = {
  ttfbMs: { signal: 'latency', label: 'TTFB', unit: 'ms' },
  lcpMs: { signal: 'latency', label: 'LCP', unit: 'ms' },
  cls: { signal: 'latency', label: 'CLS', unit: '' },
  longTaskMs: { signal: 'latency', label: 'Long tasks', unit: 'ms' },
  jsErrors: { signal: 'errors', label: 'JS errors', unit: '' },
  failedRequests: { signal: 'errors', label: 'Failed requests', unit: '' },
  cspViolations: { signal: 'errors', label: 'CSP violations', unit: '' },
  pageKB: { signal: 'saturation', label: 'Page weight', unit: 'KB' },
  scriptKB: { signal: 'saturation', label: 'Script weight', unit: 'KB' },
  requests: { signal: 'saturation', label: 'Requests', unit: '' },
};

// Errors fail a release on any page, known-slow or not. A slow page is a known problem;
// a broken one isn't.
const ALWAYS_STRICT = new Set(['jsErrors', 'failedRequests', 'cspViolations']);

/** Middle value. For an even count, the lower middle, so a single fast outlier can't hide a slow page. */
export function median(values) {
  const v = values.filter((x) => typeof x === 'number' && !Number.isNaN(x)).sort((a, b) => a - b);
  if (v.length === 0) return null;
  return v[Math.floor((v.length - 1) / 2)];
}

/**
 * Several runs of one page down to one row. Timings and weights take the median. Errors take the
 * worst run, because an error that shows up once in three loads is still an error visitors see.
 * @param {object[]} runs each a metrics object from collect.mjs
 */
export function summarize(runs) {
  const out = {};
  for (const key of Object.keys(METRICS)) {
    const values = runs.map((r) => r[key]);
    out[key] = METRICS[key].signal === 'errors' ? Math.max(0, ...values.filter((x) => typeof x === 'number')) : median(values);
  }
  out.errorSamples = [...new Set(runs.flatMap((r) => r.errorSamples || []))].slice(0, 5);
  return out;
}

/**
 * Compare one page against the limits and, when there is one, the previous release.
 * @returns {{key:string,kind:'limit'|'regression',value:number,limit?:number,before?:number,severity:'fail'|'warn'}[]}
 */
export function evaluate(current, { limits, regression = {} }, previous = null, { knownSlow = false } = {}) {
  const findings = [];
  const severityFor = (key) => (knownSlow && !ALWAYS_STRICT.has(key) ? 'warn' : 'fail');
  for (const [key, limit] of Object.entries(limits)) {
    const value = current[key];
    if (value == null) continue;
    if (value > limit) findings.push({ key, kind: 'limit', value, limit, severity: severityFor(key) });
  }
  if (previous) {
    for (const [key, rule] of Object.entries(regression)) {
      if (key.startsWith('_')) continue;
      const before = previous[key], value = current[key];
      if (before == null || value == null) continue;
      const grew = value - before;
      if (grew > rule.amount && grew > (before * rule.percent) / 100) {
        findings.push({ key, kind: 'regression', value, before, severity: severityFor(key) });
      }
    }
  }
  return findings;
}

/** The whole release: true when any page has a 'fail' finding. */
export function verdict(pages) {
  const failing = pages.filter((p) => p.findings.some((f) => f.severity === 'fail'));
  return { healthy: failing.length === 0, failing: failing.map((p) => p.url) };
}

export function format(key, value) {
  if (value == null) return 'n/a';
  const { unit } = METRICS[key];
  if (key === 'cls') return value.toFixed(3);
  const n = unit === 'KB' ? value.toFixed(0) : Math.round(value);
  return unit ? `${n} ${unit}` : String(n);
}

function describe(f) {
  const label = METRICS[f.key].label;
  if (f.kind === 'limit') return `${label} ${format(f.key, f.value)}, limit ${format(f.key, f.limit)}`;
  return `${label} ${format(f.key, f.before)} to ${format(f.key, f.value)} since the last release`;
}

/** Markdown for the job summary, the release notes and the revert PR. */
export function renderMarkdown({ tag, pages, previousTag }) {
  const { healthy } = verdict(pages);
  const lines = [];
  lines.push(`### Release health: ${healthy ? 'healthy' : 'past its limits'}${tag ? ` (${tag})` : ''}`);
  lines.push('');
  lines.push(previousTag ? `Compared with ${previousTag} and with the limits in scripts/release-health/slo.json.` : 'Compared with the limits in scripts/release-health/slo.json. No earlier release to compare with.');
  lines.push('');
  lines.push('| Page | TTFB | LCP | CLS | JS errors | Failed requests | Weight | Scripts | Result |');
  lines.push('|---|---|---|---|---|---|---|---|---|');
  for (const p of pages) {
    const m = p.metrics;
    const fails = p.findings.filter((f) => f.severity === 'fail');
    const warns = p.findings.filter((f) => f.severity === 'warn');
    const result = fails.length ? `Fail: ${fails.map(describe).join('; ')}` : warns.length ? `Known slow: ${warns.map(describe).join('; ')}` : 'OK';
    lines.push(`| ${p.url} | ${format('ttfbMs', m.ttfbMs)} | ${format('lcpMs', m.lcpMs)} | ${format('cls', m.cls)} | ${format('jsErrors', m.jsErrors)} | ${format('failedRequests', m.failedRequests)} | ${format('pageKB', m.pageKB)} | ${format('scriptKB', m.scriptKB)} | ${result} |`);
  }
  const samples = pages.flatMap((p) => (p.metrics.errorSamples || []).map((s) => `- ${p.url}: ${s}`));
  if (samples.length) lines.push('', 'Errors seen:', '', ...samples.slice(0, 10));
  lines.push('', 'Traffic, the fourth signal, comes from Cloudflare Web Analytics, not from this check.');
  return lines.join('\n');
}

// --- Was the release deployed yet? ---------------------------------------------------------------
// Cloudflare deploys main on its own, so this workflow can't wait on a deploy step. Instead it waits
// until the live files match the repo. Cloudflare adds its Web Analytics beacon to HTML at the edge,
// so that tag is removed before comparing.

/** apps/home/public/case-studies/x.css -> { site: 'home', path: '/case-studies/x.css' }, or null. */
export function liveFileFor(repoPath) {
  const m = repoPath.match(/^apps\/(home|seotools|realestate)\/public\/(.+)$/);
  if (!m) return null; // components is built by Vite, so its served files aren't in git
  const [, site, rest] = m;
  if (rest.startsWith('_') || rest.startsWith('.well-known/')) return null; // _headers, _redirects: config, not served
  const path = '/' + rest.replace(/(^|\/)index\.html$/, '$1');
  return { site, path };
}

export function normalizeHtml(html) {
  return html
    .replace(/<script[^>]*cloudflareinsights[^>]*>\s*<\/script>/gi, '')
    .replace(/<!--\s*Cloudflare Pages Analytics\s*-->/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sameContent(repoText, liveText, isHtml) {
  return isHtml ? normalizeHtml(repoText) === normalizeHtml(liveText) : repoText === liveText;
}
