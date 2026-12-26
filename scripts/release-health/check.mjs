// Release health check: load the live sites in a real browser after a deploy and compare them with
// the targets in slo.json and with the release before. docs/release-health.md explains the numbers.
//
//   node scripts/release-health/check.mjs                       live sites, exit 1 if a page fails
//   node scripts/release-health/check.mjs --baseline old.json   also compare with an earlier result
//   node scripts/release-health/check.mjs --local               local copies, errors only (CI smoke test)
//
// Writes test-results/release-health/results.json and summary.md.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { serve } from '../../test/serve.mjs';
import { collect } from './collect.mjs';
import { summarize, evaluate, verdict, renderMarkdown } from './health.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const { values: args } = parseArgs({
  options: {
    local: { type: 'boolean', default: false },
    baseline: { type: 'string' },
    out: { type: 'string', default: join(root, 'test-results', 'release-health') },
    tag: { type: 'string' },
    'previous-tag': { type: 'string' },
    runs: { type: 'string' },
    'report-only': { type: 'boolean', default: false },
  },
});

const slo = JSON.parse(await readFile(join(here, 'slo.json'), 'utf8'));
const runs = Number(args.runs || (args.local ? 1 : slo.runs));
const baseline = args.baseline ? JSON.parse(await readFile(args.baseline, 'utf8')) : null;

// Local mode serves each site from the repo, so it checks that pages load without errors.
// Speed on localhost says nothing about the CDN, and Lighthouse already covers lab speed in CI.
const servers = [];
const bases = { ...slo.sites };
if (args.local) {
  for (const site of new Set(slo.pages.map((p) => p.site))) {
    const dir = join(root, 'apps', site, 'public');
    const { server, base } = await serve(dir);
    servers.push(server);
    bases[site] = base;
  }
}
const limits = args.local ? { jsErrors: 0, failedRequests: 0, cspViolations: 0 } : slo.limits;
const firstParty = (host) => host === 'localhost' || /(^|\.)ryanwallworkshop\.com$/.test(host) || /^localhost:\d+$/.test(host);

const launch = {};
if (process.env.PW_CHANNEL) launch.channel = process.env.PW_CHANNEL;
if (process.env.PW_EXECUTABLE) Object.assign(launch, { executablePath: process.env.PW_EXECUTABLE, args: ['--no-sandbox', '--headless=new', '--disable-gpu'] });
const browser = await chromium.launch(launch);

const pages = [];
for (const p of slo.pages) {
  const url = bases[p.site] + p.path;
  const results = [];
  for (let i = 0; i < runs; i++) {
    try {
      results.push(await collect(browser, url, { firstParty, ignoreCrossOriginFailures: args.local }));
    } catch (err) {
      results.push({ jsErrors: 0, failedRequests: 1, errorSamples: [`Page didn't load: ${err.message.split('\n')[0]}`] });
    }
  }
  const metrics = summarize(results);
  const label = args.local ? `${p.site}${p.path}` : url.replace(/^https:\/\//, '');
  const before = baseline?.pages?.find((b) => b.site === p.site && b.path === p.path)?.metrics ?? null;
  const findings = evaluate(metrics, { limits, regression: args.local ? {} : slo.regression }, before, { knownSlow: p.knownSlow });
  pages.push({ site: p.site, path: p.path, url: label, metrics, findings, thirdPartyHosts: [...new Set(results.flatMap((r) => r.thirdPartyHosts || []))] });
  console.log(`${findings.some((f) => f.severity === 'fail') ? 'not ok' : 'ok'} - ${label}`);
}
await browser.close();
servers.forEach((s) => s.close());

const result = { tag: args.tag || null, previousTag: args['previous-tag'] || baseline?.tag || null, at: new Date().toISOString(), mode: args.local ? 'local' : 'live', runs, pages };
await mkdir(args.out, { recursive: true });
await writeFile(join(args.out, 'results.json'), JSON.stringify(result, null, 2));
const md = renderMarkdown({ tag: result.tag, previousTag: result.previousTag, pages });
await writeFile(join(args.out, 'summary.md'), md + '\n');
console.log('\n' + md);

const { healthy } = verdict(pages);
if (!healthy && !args['report-only']) process.exit(1);
