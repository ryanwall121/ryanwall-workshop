// Wait until the live sites serve the files this release changed.
// Cloudflare deploys main by itself, so there's no deploy step to wait on. Measuring before the new
// files are live would grade the old release. This polls each changed file until the live copy matches
// the repo, or gives up after --timeout seconds and says so (the check still runs, marked unconfirmed).
//
//   node scripts/release-health/wait-for-deploy.mjs --since v2026.12.18.7
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { liveFileFor, sameContent } from './health.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const { values: args } = parseArgs({ options: { since: { type: 'string' }, timeout: { type: 'string', default: '600' } } });
const slo = JSON.parse(await readFile(join(here, 'slo.json'), 'utf8'));

const range = args.since ? [`${args.since}..HEAD`] : ['HEAD~1..HEAD'];
const changed = execFileSync('git', ['diff', '--name-only', '--diff-filter=AM', ...range, '--', 'apps'], { cwd: root, encoding: 'utf8' })
  .split('\n').filter(Boolean);
const targets = changed.map((f) => ({ file: f, live: liveFileFor(f) })).filter((t) => t.live).slice(0, 20);

if (targets.length === 0) {
  console.log('No served files changed in this release (built sites, config or docs only). Waiting 90 s for Cloudflare instead.');
  await new Promise((r) => setTimeout(r, 90_000));
  process.exit(0);
}

const deadline = Date.now() + Number(args.timeout) * 1000;
let waiting = targets;
while (waiting.length && Date.now() < deadline) {
  const still = [];
  for (const t of waiting) {
    const url = slo.sites[t.live.site] + t.live.path;
    const repo = await readFile(join(root, t.file), 'utf8');
    const live = await fetch(url, { headers: { 'cache-control': 'no-cache' } }).then((r) => (r.ok ? r.text() : null)).catch(() => null);
    if (live == null || !sameContent(repo, live, /\.html$/.test(t.file))) still.push(t);
  }
  waiting = still;
  if (waiting.length) {
    console.log(`Waiting on ${waiting.length} of ${targets.length} files, for example ${slo.sites[waiting[0].live.site]}${waiting[0].live.path}`);
    await new Promise((r) => setTimeout(r, 20_000));
  }
}
if (waiting.length) {
  console.log(`::warning::Deploy not confirmed after ${args.timeout} s: ${waiting.length} changed files still differ from the repo. Measuring anyway.`);
} else {
  console.log(`Deploy confirmed: all ${targets.length} changed files are live.`);
}
