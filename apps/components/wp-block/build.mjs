// Packages the Accessible Accordion WordPress block (wp-block/rww-accordion/).
// Called by build/build.mjs after the library build, because it reuses those files:
//   public/lib/accordion.js            -> rww-accordion/build/view.js
//   src/components/base.css + accordion.css -> rww-accordion/build/style.css
// Then zips the plugin folder into public/downloads/rww-accordion.zip for the docs page.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zip } from './zip.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, '..');
const plugin = join(here, 'rww-accordion');

export async function buildWordPressBlock() {
  await mkdir(join(plugin, 'build'), { recursive: true });
  await writeFile(join(plugin, 'build', 'view.js'), await readFile(join(site, 'public/lib/accordion.js')));
  const css = await Promise.all(['base.css', 'accordion.css'].map((f) => readFile(join(site, 'src/components', f), 'utf8')));
  await writeFile(join(plugin, 'build', 'style.css'), css.join('\n'));

  // Every file in the plugin folder, with paths inside the zip starting "rww-accordion/".
  const files = [];
  for (const entry of await readdir(plugin, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    files.push({ name: 'rww-accordion/' + path.slice(plugin.length + 1).replaceAll('\\', '/'), data: await readFile(path) });
  }
  files.sort((a, b) => a.name.localeCompare(b.name)); // same order every build
  await mkdir(join(site, 'public/downloads'), { recursive: true });
  await writeFile(join(site, 'public/downloads/rww-accordion.zip'), zip(files));
}
