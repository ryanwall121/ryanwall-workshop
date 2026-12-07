#!/usr/bin/env node
// Copy the real estate tools from a local clone of ryanwall121/wealthbuilders-tools into
// apps/realestate/public, and point their links at this site instead of claude.ai artifacts.
// Usage: node scripts/sync-realestate.mjs ../wealthbuilders-tools
// Safe to re-run after the tools change: it replaces the four tool folders and leaves the hub page alone.
import { cp, rm, readdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addHead } from './realestate-pages.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = process.argv[2] && resolve(process.argv[2]);
if (!src) {
  console.error('Usage: node scripts/sync-realestate.mjs <path to wealthbuilders-tools clone>');
  process.exit(1);
}

const TOOLS = ['map', 'calculator', 'toolkit', 'triple-x'];
// Each tool was first published as a claude.ai artifact; these are those artifact ids.
const ARTIFACTS = {
  FqFjnPjhkGZaSTfsMMzWnR: '/map/',
  SFsSKHq7vVT16kaupjj7Ws: '/toolkit/',
  '5pP34vLzTJEzVm1QUDFG35': '/triple-x/',
};
const dest = join(root, 'apps', 'realestate', 'public');

/** Rewrite artifact links to site paths. Exported shape kept simple so it can be tested. */
export function rewriteLinks(text) {
  let out = text;
  for (const [id, path] of Object.entries(ARTIFACTS)) {
    // https://claude.ai/artifact/<id>#debt -> /toolkit/#debt
    out = out.replaceAll(`https://claude.ai/artifact/${id}`, path);
  }
  // Links between the tools now stay on this site, so they no longer need a new tab.
  out = out.replace(/(<a\b[^>]*href="\/(?:map|toolkit|triple-x|calculator)\/[^"]*")\s+target="_blank"(?:\s+rel="noopener")?/g, '$1');
  // Drop the "opens elsewhere" arrow from those links: as plain text, in a <small>, or in a JS link object.
  out = out.replace(/<a\b[^>]*href="\/(?:map|toolkit|triple-x|calculator)\/[^"]*"[^>]*>[\s\S]*?<\/a>/g,
    (a) => a.replace(/\s*<small aria-hidden="true">↗<\/small>/g, '').replace(/\s*↗/g, ''));
  out = out.replace(/(href: '\/(?:map|toolkit|triple-x|calculator)\/[^']*'[^}]*?text: '[^']*?)\s*↗'/g, "$1'");
  // Triple X can save to a claude.ai account when it runs as an artifact. Here it always saves to the browser.
  out = out.replace(' Sign in to claude.ai to keep your months across devices.', '');
  return out;
}

async function walk(dir, fn) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p, fn); else await fn(p);
  }
}

let changed = 0;
for (const tool of TOOLS) {
  const to = join(dest, tool);
  await rm(to, { recursive: true, force: true });
  await cp(join(src, 'apps', tool), to, { recursive: true });
  await walk(to, async (file) => {
    if (!/\.(html|js)$/.test(file)) return;
    const before = await readFile(file, 'utf8');
    let after = rewriteLinks(before);
    // Each tool's own page gets the workshop's search, share and icon tags.
    if (file === join(to, 'index.html')) after = addHead(after, tool);
    if (after !== before) { await writeFile(file, after); changed++; }
  });
}

let commit = 'unknown';
try { commit = execFileSync('git', ['-C', src, 'log', '-1', '--format=%h %cs %s'], { encoding: 'utf8' }).trim(); } catch {}
await writeFile(join(root, 'apps', 'realestate', 'SOURCE.md'), `# Source of the tools in this site

The folders \`public/map\`, \`public/calculator\`, \`public/toolkit\` and \`public/triple-x\` are copied from
the private repo ryanwall121/wealthbuilders-tools by \`scripts/sync-realestate.mjs\`. Edit them there, then re-run:

\`\`\`
node scripts/sync-realestate.mjs ../wealthbuilders-tools
\`\`\`

Last synced from: ${commit}
`);
console.log(`Synced ${TOOLS.length} tools from ${src} (${commit}); rewrote links in ${changed} files.`);
