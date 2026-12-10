// Vite config for the Component Library docs site.
// Dev server:  npm run dev:components   (live reload while editing)
// Build:       npm run build:components (runs build/build.mjs, which writes apps/components/public/)
//
// This file covers the docs site only: every index.html below is its own page. build/build.mjs
// runs it first, then builds the library files and the WordPress block.
import { defineConfig } from 'vite';
import { readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { docsPages } from './build/docs-pages.js';

const here = dirname(fileURLToPath(import.meta.url));

// Every folder with an index.html is a page. Listing them by hand is how pages get forgotten.
function findPages(dir, out = {}) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (['node_modules', 'public', 'static', 'src', 'wp-block', 'build', 'partials', 'test'].includes(name)) continue;
    if (statSync(path).isDirectory()) findPages(path, out);
    else if (name === 'index.html') out[relative(here, dir) || 'home'] = path;
  }
  return out;
}

export default defineConfig({
  root: here,
  // Files copied as-is: icons, robots.txt, sitemap, _headers, share images.
  publicDir: 'static',
  plugins: [docsPages({ partials: join(here, 'partials') })],
  build: {
    // Cloudflare serves apps/<site>/public on every workshop site. Here that folder is
    // build output, so it's in .gitignore; the sources are the pages, src/ and static/.
    outDir: 'public',
    emptyOutDir: true,
    rollupOptions: { input: findPages(here) },
  },
});
