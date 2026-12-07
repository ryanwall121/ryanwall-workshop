#!/usr/bin/env node
// Copy the real estate tools from a local clone of ryanwall121/wealthbuilders-tools into
// apps/realestate/public, and point their links at this site instead of claude.ai artifacts.
// Usage: node scripts/sync-realestate.mjs ../wealthbuilders-tools
// Safe to re-run after the tools change: it replaces the four tool folders and leaves the hub page alone.
// Names, head tags and the site bar it adds are in scripts/realestate-pages.mjs.
import { cp, rm, readdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addHead, addSiteBar, rewriteLinks, TOOLS } from './realestate-pages.mjs';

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
  await rm(to, { recursive: true, force: true });
  await cp(join(src, 'apps', from), to, { recursive: true });
  await walk(to, async (file) => {
    if (!/\.(html|js)$/.test(file)) return;
    const before = await readFile(file, 'utf8');
    let after = rewriteLinks(before);
    // Each tool's own page gets the workshop's search, share and icon tags.
    if (file === join(to, 'index.html')) after = addSiteBar(addHead(after, tool));
    if (after !== before) { await writeFile(file, after); changed++; }
  });
}

let commit = 'unknown';
try { commit = execFileSync('git', ['-C', src, 'log', '-1', '--format=%h %cs %s'], { encoding: 'utf8' }).trim(); } catch {}
await writeFile(join(root, 'apps', 'realestate', 'SOURCE.md'), `# Source of the tools in this site

The folders \`public/housing-market-map\` (\`apps/map\` there), \`public/calculator\`, \`public/toolkit\` and
\`public/triple-x\` are copied from the private repo ryanwall121/wealthbuilders-tools by \`scripts/sync-realestate.mjs\`. Edit them there, then re-run:

\`\`\`
node scripts/sync-realestate.mjs ../wealthbuilders-tools
\`\`\`

Last synced from: ${commit}
`);
console.log(`Synced ${Object.keys(TOOLS).length} tools from ${src} (${commit}); rewrote links in ${changed} files.`);
