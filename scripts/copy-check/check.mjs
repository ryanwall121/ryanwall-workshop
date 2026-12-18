// Copy check: scans every page in apps/*/public for AI writing tells (em dashes, banned words,
// "not X, it's Y" and friends) and lists each hit with its file and line. It only reports.
// It never edits a page; the wording is a person's call.
//
// Run:  npm run copy-check
// False positive? Add it to allow.json with a reason. Rules live in rules.mjs.
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { extractText } from './extract.mjs';
import { findHits, normalize } from './rules.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

async function htmlFiles(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await htmlFiles(p));
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out.sort();
}

/** Does an allowlist entry cover this hit? Entries match on rule + a bit of the surrounding text. */
export function isAllowed(entry, hit) {
  if (entry.rule !== hit.rule) return false;
  if (entry.file && entry.file !== hit.file) return false;
  return normalize(hit.chunk).toLowerCase().includes(normalize(entry.text).toLowerCase());
}

/** Every hit in one HTML string, tagged with the file it came from. */
export function checkHtml(html, file) {
  const hits = [];
  for (const chunk of extractText(html)) {
    for (const hit of findHits(chunk.text)) {
      hits.push({ ...hit, file, line: chunk.line, where: chunk.where, chunk: chunk.text });
    }
  }
  return hits;
}

/**
 * Checks every page and sorts the hits into failures, report-only hits (sites whose copy is
 * fixed in another repo) and allowed ones. Also returns allowlist entries that matched nothing.
 */
export async function run({ rootDir = root, allow = null } = {}) {
  allow ??= JSON.parse(await readFile(join(here, 'allow.json'), 'utf8'));
  const appsDir = join(rootDir, 'apps');
  const sites = (await readdir(appsDir, { withFileTypes: true }))
    .filter((e) => e.isDirectory() && !e.name.startsWith('_'))
    .map((e) => e.name)
    .sort();

  const result = { failures: [], reportOnly: [], allowed: [], unusedAllow: [], skipped: [], pages: 0 };
  const used = new Set();

  for (const site of sites) {
    let files;
    try {
      files = await htmlFiles(join(appsDir, site, 'public'));
    } catch {
      // A site with no public folder yet, or one built by a tool (Component Library: npm run build:components).
      result.skipped.push(site);
      continue;
    }
    for (const path of files) {
      result.pages++;
      const file = relative(rootDir, path).split(sep).join('/');
      for (const hit of checkHtml(await readFile(path, 'utf8'), file)) {
        const entry = allow.allow.find((e) => isAllowed(e, hit));
        if (entry) {
          used.add(entry);
          result.allowed.push(hit);
        } else if (allow.reportOnly?.[site]) {
          result.reportOnly.push(hit);
        } else {
          result.failures.push(hit);
        }
      }
    }
  }
  result.unusedAllow = allow.allow.filter((e) => !used.has(e));
  return result;
}

function print(result) {
  const inCi = process.env.GITHUB_ACTIONS === 'true';
  const show = (hit, level) => {
    console.log(`${hit.file}:${hit.line}  ${hit.label}: "${hit.match}"${hit.where === 'text' ? '' : ` (in ${hit.where})`}`);
    console.log(`    ${hit.excerpt}`);
    console.log(`    Tip: ${hit.tip}`);
    // Puts the hit on the right line of the PR's "Files changed" view.
    if (inCi) console.log(`::${level} file=${hit.file},line=${hit.line},title=${hit.label}::${hit.excerpt.replace(/\n/g, ' ')}`);
  };

  if (result.failures.length) {
    console.log(`\n${result.failures.length} hit(s) to fix:\n`);
    result.failures.forEach((h) => show(h, 'error'));
  }
  if (result.reportOnly.length) {
    console.log(`\n${result.reportOnly.length} hit(s) on report-only sites (fix them in their source repo):\n`);
    result.reportOnly.forEach((h) => show(h, 'warning'));
  }
  for (const site of result.skipped) {
    console.log(`\nSkipped apps/${site}: no public folder. If it has a build step, build it first.`);
  }
  for (const e of result.unusedAllow) {
    console.log(`\nallow.json entry matched nothing, delete it: ${JSON.stringify(e)}`);
  }
  console.log(
    `\nCopy check: ${result.pages} pages, ${result.failures.length} to fix, ` +
      `${result.reportOnly.length} report-only, ${result.allowed.length} allowed.`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await run();
  print(result);
  process.exitCode = result.failures.length ? 1 : 0;
}
