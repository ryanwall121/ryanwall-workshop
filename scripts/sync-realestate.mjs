#!/usr/bin/env node
// Copy the real estate tools from a local clone of ryanwall121/wealthbuilders-tools into
// apps/realestate/public, and point their links at this site instead of claude.ai artifacts.
// Usage: node scripts/sync-realestate.mjs ../wealthbuilders-tools
// Safe to re-run after the tools change: it replaces the tool folders and leaves the hub page alone.
// Each tool's og.png (share image, made by scripts/make-share-images.mjs) is kept.
// Names, head tags and the site bar it adds are in scripts/realestate-pages.mjs.
import { cp, rm, readdir, readFile, writeFile, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname, resolve, basename, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addHead, addSiteBar, rewriteLinks, TOOLS, SKIP_DIRS, MAX_FILE_BYTES } from './realestate-pages.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = process.argv[2] && resolve(process.argv[2]);
if (!src) {
  console.error('Usage: node scripts/sync-realestate.mjs <path to wealthbuilders-tools clone>');
  process.exit(1);
}

const dest = join(root, 'apps', 'realestate', 'public');

async function walk(dir, fn) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p, fn); else await fn(p);
  }
}

let changed = 0;
// TOOLS maps each tool's folder in wealthbuilders-tools to its folder (and URL path) here.
for (const [from, tool] of Object.entries(TOOLS)) {
  const to = join(dest, tool);
  // The share image is made in this repo, not the source, so keep it across the replace.
  const og = await readFile(join(to, 'og.png')).catch(() => null);
  await rm(to, { recursive: true, force: true });
  await cp(join(src, 'apps', from), to, {
    recursive: true,
    filter: (p) => !SKIP_DIRS.has(basename(p)),
  });
  if (og) await writeFile(join(to, 'og.png'), og);
  await walk(to, async (file) => {
    if (!/\.(html|js)$/.test(file)) return;
    const before = await readFile(file, 'utf8');
    let after = rewriteLinks(before);
    // Each tool's own page gets the workshop's search, share and icon tags.
    if (file === join(to, 'index.html')) after = addSiteBar(addHead(after, tool));
    if (after !== before) { await writeFile(file, after); changed++; }
  });
}

// The calculator used to be copied here too. It is retired; _redirects sends /calculator/ to the toolkit.
await rm(join(dest, 'calculator'), { recursive: true, force: true });

// Stop before a deploy would fail on Cloudflare's per-file limit.
const tooBig = [];
await walk(dest, async (file) => {
  const { size } = await stat(file);
  if (size > MAX_FILE_BYTES) tooBig.push(`${relative(dest, file)} (${(size / 1048576).toFixed(1)} MiB)`);
});
if (tooBig.length) {
  console.error(`These files are over Cloudflare's 25 MiB limit and would fail to deploy:\n  ${tooBig.join('\n  ')}`);
  process.exit(1);
}

let commit = 'unknown';
try { commit = execFileSync('git', ['-C', src, 'log', '-1', '--format=%h %cs %s'], { encoding: 'utf8' }).trim(); } catch {}
await writeFile(join(root, 'apps', 'realestate', 'SOURCE.md'), `# Source of the tools in this site

The folders \`public/housing-market-map\` (\`apps/map\` there, without its \`data-src\` folder), \`public/toolkit\` and
\`public/triple-x\` are copied from the private repo ryanwall121/wealthbuilders-tools by \`scripts/sync-realestate.mjs\`. Edit them there, then re-run:

\`\`\`
node scripts/sync-realestate.mjs ../wealthbuilders-tools
\`\`\`

The weekly "Sync real estate tools" GitHub Action does the same and opens a pull request when anything changed (setup in SYNC.md).
The old standalone calculator (\`apps/calculator\` there) is not copied: \`/calculator/\` redirects to the toolkit.

Last synced from: ${commit}
`);
console.log(`Synced ${Object.keys(TOOLS).length} tools from ${src} (${commit}); rewrote links in ${changed} files.`);
