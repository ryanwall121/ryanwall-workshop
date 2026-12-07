#!/usr/bin/env node
// Create a new sample site from apps/_template.
// Usage: node scripts/new-site.mjs <slug> "<Title>" "<One-sentence description>"
// Example: node scripts/new-site.mjs snowball "Debt Snowball" "Plan which debt to pay off first."
import { cp, readdir, readFile, writeFile, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [slug, title, description] = process.argv.slice(2);

if (!slug || !title || !description) {
  console.error('Usage: node scripts/new-site.mjs <slug> "<Title>" "<Description>"');
  process.exit(1);
}
// Subdomain rules: lowercase letters, digits and hyphens, no leading or trailing hyphen.
if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug) || slug === 'home' || slug.startsWith('_')) {
  console.error(`"${slug}" is not a valid subdomain slug.`);
  process.exit(1);
}

const dest = join(root, 'apps', slug);
try {
  await stat(dest);
  console.error(`apps/${slug} already exists.`);
  process.exit(1);
} catch { /* does not exist yet, good */ }

await cp(join(root, 'apps', '_template'), dest, { recursive: true });

// Escape for HTML attributes and text, since title and description land in both.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const values = {
  __SLUG__: slug,
  __TITLE__: esc(title),
  __DESCRIPTION__: esc(description),
  __DATE__: new Date().toISOString().slice(0, 10),
};

async function fill(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) { await fill(path); continue; }
    let text = await readFile(path, 'utf8');
    for (const [key, value] of Object.entries(values)) text = text.replaceAll(key, value);
    await writeFile(path, text);
  }
}
await fill(dest);

console.log(`Created apps/${slug}/
Next:
  1. Build the project in apps/${slug}/public/
  2. In Cloudflare, create Worker "rww-${slug}" from this repo with root directory "apps/${slug}"
  3. Add custom domain ${slug}.ryanwallworkshop.com to that Worker
  4. Add a card to apps/home/public/index.html and a URL to its sitemap if useful`);
