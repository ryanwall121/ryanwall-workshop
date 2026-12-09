// Builds everything for the Component Library. Run: npm run build:components
//   1. The docs site (vite.config.js) into public/
//   2. The library into public/lib/: one self-contained file per component, plus one with all of them
//   3. The WordPress plugin, from the same accordion files (wp-block/build.mjs)
import { build } from 'vite';
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWordPressBlock } from '../wp-block/build.mjs';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const quiet = { logLevel: 'warn' };

await build({ ...quiet, configFile: join(site, 'vite.config.js') });

// One build per file, so each comes out standalone. A single multi-entry build would split the
// shared helpers into extra chunk files, and the WordPress block wants exactly one file.
const entries = {
  'rw-components': 'src/components/index.js',
  accordion: 'src/components/accordion.js',
  tabs: 'src/components/tabs.js',
  dialog: 'src/components/dialog.js',
};
for (const [name, entry] of Object.entries(entries)) {
  await build({
    ...quiet,
    configFile: false,
    root: site,
    publicDir: false,
    build: {
      outDir: 'public/lib',
      emptyOutDir: false, // public/ already holds the docs site; add to it
      minify: true,       // library mode leaves whitespace in by default
      lib: { entry: join(site, entry), formats: ['es'], fileName: name, cssFileName: 'rw-components' },
    },
  });
}

// The size table on the overview page is filled in from the files just built, so it's never stale.
const rows = [];
for (const file of ['rw-components.js', 'rw-components.css', 'accordion.js', 'tabs.js', 'dialog.js']) {
  const bytes = gzipSync(await readFile(join(site, 'public/lib', file)), { level: 9 }).length;
  rows.push(`<tr><td><code>/lib/${file}</code></td><td>${(bytes / 1024).toFixed(1)} KB</td></tr>`);
}
const home = join(site, 'public/index.html');
await writeFile(home, (await readFile(home, 'utf8')).replace('<!--#sizes-->', rows.join('\n          ')));

await buildWordPressBlock();
console.log('Built apps/components/public/ and the WordPress block.');
