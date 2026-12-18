// Writing a finished redirect map out for each server or plugin. Pure functions.
// Tested in test/redirect-formats.test.js. Each format follows its own docs, linked above it;
// where a format can't express a row (a query string, a status code), the row is listed
// as skipped with the reason instead of being written out wrong.
//
// A row: { from, to, score, reason } where from/to come from parseUrl() in urls.js.

import { safeDecode } from './urls.js';

const sameSite = (a, b) => !a.host || !b.host || a.host === b.host;

/** Where a redirect should point: a path on the same site, or a full URL when the host changes. */
export function targetOf(row) {
  const { from, to } = row;
  if (to.host && !sameSite(from, to)) return to.origin + to.path + to.query;
  return to.path + to.query;
}

/** Full URL for formats that need one. Falls back to the old URL's host, then to `fallbackHost`. */
function absoluteTarget(row, fallbackHost) {
  const { from, to } = row;
  if (to.origin) return to.origin + to.path + to.query;
  if (from.origin) return from.origin + to.path + to.query;
  return fallbackHost ? `https://${fallbackHost}${to.path}${to.query}` : '';
}

/** True when the old and new URL are the same page, so no redirect is needed. */
export function isUnchanged(row) {
  const { from, to } = row;
  if (!sameSite(from, to)) return false;
  const trim = (p) => p.replace(/\/+$/, '') || '/';
  return trim(from.path) === trim(to.path) && from.query === to.query;
}

/** True when only the letter case changes, e.g. /About-Us to /about-us/. */
export const caseOnly = (row) => !isUnchanged(row) && row.from.key === row.to.key && sameSite(row.from, row.to);

/**
 * Problems that would make redirects misbehave once they're live.
 * - case: only the letter case changes. Fine on Apache; a case-insensitive matcher
 *   (nginx map keys, Redirection's "ignore case" option) would send the new URL back to itself.
 * - chain: the target is itself redirected by another row, so visitors take two hops
 */
export function findProblems(rows) {
  const sources = new Map(rows.map((r, i) => [r.from.host.replace(/^www\./, '') + r.from.key, i]));
  return rows.map((r) => {
    const host = (r.to.host || r.from.host).replace(/^www\./, '');
    const hit = sources.get(host + r.to.key);
    if (hit === undefined) return null;
    if (rows[hit] === r) return isUnchanged(r) ? null : 'case';
    return 'chain';
  });
}

const csvCell = (s) => (/[",\r\n]/.test(s) ? `"${String(s).replace(/"/g, '""')}"` : String(s));
const stamp = (rows, what) => `${rows} ${rows === 1 ? what : what + 's'}`;

/** A plain spreadsheet with everything, for review or a client. */
export function toCsv(rows, { code = 301 } = {}) {
  const lines = [['old_url', 'new_url', 'status', 'confidence', 'match'].join(',')];
  for (const r of rows) lines.push([r.from.raw, r.to.raw, code, r.score ?? '', r.reason ?? ''].map(csvCell).join(','));
  return { text: lines.join('\n') + '\n', filename: 'redirect-map.csv', skipped: [], notes: [] };
}

/** Escape a decoded path for a regular expression. */
const reEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Apache .htaccess with mod_rewrite.
 * Docs: https://httpd.apache.org/docs/2.4/rewrite/htaccess.html (no leading slash in per-directory patterns)
 *       https://httpd.apache.org/docs/2.4/rewrite/flags.html (QSD discards the old query string; 2.4.0+)
 * RewriteRule is used instead of "Redirect 301" because Redirect matches prefixes:
 * "Redirect 301 /roof /roofing/" also catches /roof-repair and sends it to /roofing/-repair.
 */
export function toApache(rows, { code = 301 } = {}) {
  const out = [], skipped = [];
  for (const r of rows) {
    // Apache percent-encodes the substitution itself, so the path goes in decoded. That also keeps
    // %2F-style sequences away from the substitution, where %1-%9 and $1-$9 are backreferences.
    const cross = !sameSite(r.from, r.to) && r.to.origin;
    const subst = (cross ? r.to.origin : '') + safeDecode(r.to.path) + r.to.query;
    if (/[%$]/.test(subst) || /[?#]/.test(safeDecode(r.to.path))) { skipped.push({ row: r, why: 'Target has a % or $ sign that Apache would read as a backreference. Add this one by hand.' }); continue; }
    if (/["\\]/.test(r.from.decoded + subst)) { skipped.push({ row: r, why: 'URL has a quote or backslash. Add this one by hand.' }); continue; }
    const path = r.from.decoded.replace(/^\/+/, '').replace(/\/+$/, '');
    const pattern = path ? `^${reEscape(path)}/?$` : '^$';
    const flags = [`R=${code}`, 'L'];
    if (r.from.query) {
      flags.push('QSD');
      out.push(`RewriteCond %{QUERY_STRING} "^${reEscape(r.from.query.slice(1))}$"`);
    }
    out.push(`RewriteRule "${pattern}" "${subst}" [${flags.join(',')}]`);
  }
  const text = [
    `# ${stamp(rows.length - skipped.length, 'redirect')} from Redirect Mapper`,
    '# Goes in the .htaccess file in the site root. On WordPress, paste it ABOVE the "# BEGIN WordPress" line',
    '# so these run before WordPress takes over the request.',
    '<IfModule mod_rewrite.c>',
    'RewriteEngine On',
    ...out,
    '</IfModule>',
    '',
  ].join('\n');
  return { text, filename: 'redirects.htaccess', skipped, notes: [] };
}

const ngxQuote = (s) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/**
 * Nginx map blocks: one hash lookup per request however long the list gets.
 * Docs: https://nginx.org/en/docs/http/ngx_http_map_module.html (map lives in the http block,
 *       plain keys match ignoring case, values may contain $variables)
 *       https://nginx.org/en/docs/http/ngx_http_core_module.html ($uri is decoded and normalized,
 *       $request_uri is the raw original with arguments)
 */
export function toNginx(rows, { code = 301 } = {}) {
  const paths = [], queries = [], skipped = [];
  const seen = new Set();
  for (const r of rows) {
    const target = targetOf(r);
    if (caseOnly(r)) { skipped.push({ row: r, why: 'Only the letter case changes. Nginx map keys ignore case, so this would redirect to itself forever.' }); continue; }
    if (target.includes('$')) { skipped.push({ row: r, why: 'Target has a $ sign, which nginx reads as a variable. Add this one by hand.' }); continue; }
    if (r.from.query) {
      const key = r.from.path + r.from.query;
      if (seen.has(key.toLowerCase())) continue;
      seen.add(key.toLowerCase());
      queries.push(`    ${ngxQuote(key)} ${ngxQuote(target)};`);
      continue;
    }
    const base = r.from.decoded.replace(/\/+$/, '') || '/';
    // $uri keeps the trailing slash as requested, so list both spellings.
    for (const key of base === '/' ? ['/'] : [base, base + '/']) {
      if (seen.has(key.toLowerCase())) continue;
      seen.add(key.toLowerCase());
      paths.push(`    ${ngxQuote(key)} ${ngxQuote(target)};`);
    }
  }
  const lines = [
    `# ${stamp(rows.length - skipped.length, 'redirect')} from Redirect Mapper`,
    '# 1. Put the map blocks inside the http { } block (for example in conf.d/redirects.conf).',
    '#    If "nginx -t" says to increase map_hash_bucket_size, add: map_hash_bucket_size 128;',
    '# 2. Put the "if" lines in the server { } block for the old site.',
    '',
    'map $uri $redirect_mapper_path {',
    '    default "";',
    ...paths,
    '}',
  ];
  if (queries.length) {
    lines.push('', '# Old URLs with a query string. These match the request exactly, parameters in this order.',
      'map $request_uri $redirect_mapper_query {', '    default "";', ...queries, '}');
  }
  lines.push('', '# --- server { } block ---');
  if (queries.length) lines.push(`if ($redirect_mapper_query) { return ${code} $redirect_mapper_query; }`);
  lines.push(`if ($redirect_mapper_path) { return ${code} $redirect_mapper_path; }`, '');
  return { text: lines.join('\n'), filename: 'redirects.nginx.conf', skipped, notes: [] };
}

/**
 * Cloudflare _redirects file (Workers static assets and Pages).
 * Docs: https://developers.cloudflare.com/workers/static-assets/redirects/
 * One "source destination code" per line; 2,000 static redirects max; no query string matching;
 * 1,000 characters per line; the top-most rule wins for a repeated source.
 */
export function toCloudflare(rows, { code = 301 } = {}) {
  const out = [], skipped = [], notes = [];
  if (![301, 302, 303, 307, 308].includes(code)) notes.push(`Cloudflare doesn't take ${code}; these use 301.`);
  const c = [301, 302, 303, 307, 308].includes(code) ? code : 301;
  for (const r of rows) {
    if (r.from.query) { skipped.push({ row: r, why: "_redirects can't match query strings. Use a Cloudflare Redirect Rule for this one." }); continue; }
    const line = `${r.from.path} ${targetOf(r)} ${c}`;
    if (line.length > 1000) { skipped.push({ row: r, why: 'Line is over the 1,000 character limit.' }); continue; }
    out.push(line);
  }
  if (out.length > 2000) notes.push(`${out.length.toLocaleString('en-US')} rules is over the 2,000 static redirect limit for one _redirects file. Use the Bulk Redirects CSV instead.`);
  const text = [`# ${stamp(out.length, 'redirect')} from Redirect Mapper`, ...out, ''].join('\n');
  return { text, filename: '_redirects', skipped, notes };
}

/**
 * Cloudflare Bulk Redirects list, for domain moves and long lists (Rules > Redirect Rules > Bulk Redirects).
 * Docs: https://developers.cloudflare.com/rules/bulk-redirects/reference/csv-file-format/
 * No header row; source has no scheme and no query string; code defaults to 301.
 */
export function toBulkCsv(rows, { code = 301, oldHost = '' } = {}) {
  const out = [], skipped = [], notes = [];
  const c = [301, 302, 307, 308].includes(code) ? code : 301;
  if (c !== code) notes.push(`Bulk Redirects doesn't take ${code}; these use 301.`);
  for (const r of rows) {
    const host = r.from.host || oldHost;
    if (!host) { skipped.push({ row: r, why: 'Old URL has no domain. Fill in "Old site domain" to include it.' }); continue; }
    if (r.from.query) { skipped.push({ row: r, why: "Bulk Redirects can't match query strings." }); continue; }
    const target = absoluteTarget(r, oldHost);
    if (!target) { skipped.push({ row: r, why: 'New URL has no domain.' }); continue; }
    out.push([host + r.from.path, target, c].map(csvCell).join(','));
  }
  return { text: out.join('\n') + (out.length ? '\n' : ''), filename: 'bulk-redirects.csv', skipped, notes };
}

/**
 * Redirection plugin for WordPress (Tools > Redirection > Import/Export > Import).
 * Docs: https://redirection.me/support/import-export-redirects/
 * "source URL,target URL" then optional "regex,http code"; regex 0 means an exact match;
 * only 301 to 307 are accepted. Query strings in the source match exactly by default
 * (https://redirection.me/support/matching-a-url/).
 */
export function toRedirection(rows, { code = 301 } = {}) {
  const notes = [];
  const c = code >= 301 && code <= 307 ? code : 301;
  if (c !== code) notes.push(`The Redirection plugin accepts 301 to 307; these use 301.`);
  const text = rows.map((r) => [r.from.path + r.from.query, targetOf(r), 0, c].map(csvCell).join(',')).join('\n') + '\n';
  return { text, filename: 'redirection-import.csv', skipped: [], notes };
}

export const FORMATS = [
  { id: 'csv', label: 'CSV', write: toCsv, where: 'A spreadsheet of the whole map with confidence scores, for review.' },
  { id: 'apache', label: 'Apache .htaccess', write: toApache, where: 'Paste into .htaccess in the site root. On WordPress, above the "# BEGIN WordPress" line.' },
  { id: 'nginx', label: 'Nginx', write: toNginx, where: 'Map blocks go in the http block, the two if lines in the old site\u2019s server block. Run nginx -t before reloading.' },
  { id: 'cloudflare', label: 'Cloudflare _redirects', write: toCloudflare, where: 'Save as _redirects in the folder your Worker or Pages site serves. Up to 2,000 rules.' },
  { id: 'bulk', label: 'Cloudflare Bulk Redirects', write: toBulkCsv, where: 'Upload under Rules > Redirect Rules > Bulk Redirects as a new list. Good for domain moves.' },
  { id: 'redirection', label: 'WordPress Redirection', write: toRedirection, where: 'Tools > Redirection > Import/Export, choose Import and upload this CSV.' },
];
