// Reading URL lists and turning each URL into the pieces the matcher compares.
// Pure functions, no DOM. Tested in test/redirect-urls.test.js.

const PLACEHOLDER = 'https://placeholder.invalid';

// Query parameters that only track a visit. They never decide which page someone wanted.
const TRACKING = /^(utm_[a-z]+|gclid|gbraid|wbraid|fbclid|msclkid|mc_cid|mc_eid|_ga|_gl)$/i;

// Words too common in URLs to say anything about which page is which.
const STOP = new Set(('a an and are as at be by for from how i in is it of on or our the this to us we what when '
  + 'where who why with you your html htm php asp aspx jsp cfm index default').split(' '));

/** decodeURIComponent that never throws on a stray % sign. */
export function safeDecode(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}

/** Crude English plural and suffix trimming, so "repairs" meets "repair" and "roofing" meets "roof". */
export function stem(w) {
  if (w.length <= 3 || /\d/.test(w)) return w;
  if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
  if (w.endsWith('ing') && w.length > 5) return w.slice(0, -3);
  if (/(ss|us|is|news)$/.test(w)) return w;
  if (/(ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s')) return w.slice(0, -1);
  return w;
}

/** Path segments a person would recognize: no WordPress date folders, no page numbers, no file extensions. */
function meaningfulSegments(decodedPath) {
  const segs = decodedPath.toLowerCase().split('/').filter(Boolean);
  if (segs.length) segs[segs.length - 1] = segs[segs.length - 1].replace(/\.(html?|php|aspx?|jsp|cfm)$/, '');
  return segs.filter((s) => s && !/^\d{1,4}$/.test(s) && !/^(index|default)$/.test(s));
}

function rawWords(text) {
  return text.split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOP.has(w));
}
function words(text) {
  return rawWords(text).map(stem);
}

/** Drop tracking parameters. Returns '' or a string starting with '?'. */
export function cleanQuery(search) {
  if (!search || search === '?') return '';
  const kept = search.slice(1).split('&').filter((p) => p && !TRACKING.test(p.split('=')[0]));
  return kept.length ? '?' + kept.join('&') : '';
}

/**
 * Parse one URL or path the way people paste them: full URLs, bare domains, root-relative paths.
 * @returns {null | {raw:string, origin:string, host:string, path:string, query:string, decoded:string,
 *   key:string, slug:string, tokens:string[], slugTokens:string[]}}
 */
export function parseUrl(input) {
  let s = String(input).trim().replace(/^["'<]+|["'>]+$/g, '');
  if (!s || /\s/.test(s.replace(/%20/g, '')) && !/^https?:\/\//i.test(s) && !s.startsWith('/')) return null;
  if (s.startsWith('//')) s = 'https:' + s;
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(s) && !s.startsWith('/')) {
    // "example.com/about" is a domain; "about-us" is a path.
    s = /^[^/?#]+\.[a-z]{2,}(?:[:/?#]|$)/i.test(s) ? 'https://' + s : '/' + s;
  }
  let url;
  try { url = new URL(s, PLACEHOLDER); } catch { return null; }
  if (!/^https?:$/.test(url.protocol)) return null;
  const relative = url.origin === PLACEHOLDER;
  const path = url.pathname;
  const query = cleanQuery(url.search);
  const decoded = safeDecode(path);

  // Two URLs with the same key are the same page for matching purposes.
  const keyPath = decoded.toLowerCase().replace(/\/(index|default)\.(html?|php|aspx?)$/, '/').replace(/\/+$/, '') || '/';
  const segs = meaningfulSegments(decoded);
  const last = segs[segs.length - 1] || '';
  const queryWords = query ? safeDecode(query.slice(1)).split('&').map((p) => p.split('=')[1] || '')
    .filter((v) => /[a-z]/i.test(v)).join(' ') : '';

  return {
    raw: String(input).trim(),
    origin: relative ? '' : url.origin,
    host: relative ? '' : url.hostname.toLowerCase(),
    path,
    query,
    decoded,
    key: keyPath + query.toLowerCase(),
    slug: words(last.toLowerCase()).join('-'),
    tokens: [...new Set(words([...segs, queryWords.toLowerCase()].join(' ')))],
    slugTokens: [...new Set(words(last))],
    // Stems are for matching; people should see the words as written ("financing", not "financ").
    shown: Object.fromEntries(rawWords([...segs, queryWords.toLowerCase()].join(' ')).map((w) => [stem(w), w]).reverse()),
  };
}

/** Split one CSV line, honoring quotes. Good enough for crawler exports; not a full CSV parser. */
export function splitCsvLine(line, sep = ',') {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

const URL_COLUMN = /^(address|url|urls|loc|page|old|new|source|target|from|to|old url|new url|page url|landing page)$/i;
const looksLikeUrl = (s) => /^(https?:\/\/|\/)/i.test(s.trim()) || /^[^\s/]+\.[a-z]{2,}\//i.test(s.trim());

/**
 * Pull URLs out of whatever was pasted: one per line, a sitemap.xml, or a crawler CSV export
 * (Screaming Frog's "Address" column, for one). Duplicates are dropped by key.
 * @returns {{urls: ReturnType<typeof parseUrl>[], duplicates:number, rejected:string[]}}
 */
export function parseList(text) {
  let cells;
  if (/<loc>/i.test(text)) {
    cells = [...text.matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)].map((m) => m[1]
      .replace(/^<!\[CDATA\[|\]\]>$/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'"));
  } else {
    const lines = text.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#'));
    const sep = lines[0]?.includes('\t') ? '\t' : ',';
    const head = lines[0] ? splitCsvLine(lines[0], sep).map((h) => h.trim()) : [];
    const col = head.length > 1 ? head.findIndex((h) => URL_COLUMN.test(h)) : -1;
    if (col >= 0) {
      cells = lines.slice(1).map((l) => splitCsvLine(l, sep)[col] ?? '');
    } else {
      // No header: take the first cell on each line that looks like a URL (or the whole line).
      cells = lines.map((l) => {
        if (!l.includes(sep)) return l;
        return splitCsvLine(l, sep).find(looksLikeUrl) ?? splitCsvLine(l, sep)[0];
      });
    }
  }
  const seen = new Set();
  const urls = [];
  const rejected = [];
  let duplicates = 0;
  for (const c of cells) {
    if (!c.trim()) continue;
    const u = parseUrl(c);
    if (!u) { rejected.push(c.trim()); continue; }
    const k = u.host.replace(/^www\./, '') + u.key;
    if (seen.has(k)) { duplicates++; continue; }
    seen.add(k);
    urls.push(u);
  }
  return { urls, duplicates, rejected };
}
