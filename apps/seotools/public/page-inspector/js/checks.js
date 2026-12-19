// The rules. Each check reads plain facts and returns a finding.
// Severity: 'pass' | 'warn' | 'fail' | 'info'. Info findings don't count toward the score.
// Weight says how much a check matters relative to the others.

import { parseJsonLd, checkSchema, schemaPhones, digits } from './schema.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const len = (s) => (s ? [...s].length : 0); // count characters, not UTF-16 units, so emoji count as 1

export function runChecks(facts, fetchInfo = {}) {
  const out = [];
  const add = (id, category, severity, message, { weight = 1, detail } = {}) =>
    out.push({ id, category, severity, message, weight, detail });

  // ---------- Indexing ----------
  const status = fetchInfo.status ?? 200;
  if (status >= 400) add('status', 'Indexing', 'fail', `The page returned HTTP ${status}.`, { weight: 5 });
  else add('status', 'Indexing', 'pass', `HTTP ${status}.`, { weight: 2 });

  const hops = (fetchInfo.chain?.length ?? 1) - 1;
  if (hops === 0) add('redirects', 'Indexing', 'pass', 'No redirects.');
  else if (hops === 1) add('redirects', 'Indexing', 'info', 'One redirect before the final page. Link to the final URL where you can.');
  else add('redirects', 'Indexing', 'warn', `${hops} redirects in a row. Each hop costs time and some crawl budget; point links at the final URL.`, { weight: 2 });

  if (fetchInfo.chain?.some((h) => h.status === 302 || h.status === 307)) {
    add('temp-redirect', 'Indexing', 'info', 'A temporary redirect (302/307) is in the chain. If the move is permanent, a 301 or 308 says so more clearly.');
  }

  const robots = [facts.robots, fetchInfo.headers?.['x-robots-tag']].filter(Boolean).join(', ').toLowerCase();
  if (/noindex|none/.test(robots)) add('noindex', 'Indexing', 'fail', 'This page tells search engines not to index it.', { weight: 5, detail: robots });
  else add('noindex', 'Indexing', 'pass', 'Indexable (no noindex found).', { weight: 2 });

  if (facts.canonicalCount === 0) add('canonical', 'Indexing', 'warn', 'No canonical link. Add one so duplicates (tracking parameters, http/https, www) point to one URL.', { weight: 2 });
  else if (facts.canonicalCount > 1) add('canonical', 'Indexing', 'fail', `${facts.canonicalCount} canonical links. Search engines may ignore all of them.`, { weight: 2 });
  else if (stripSlash(facts.canonical) !== stripSlash(fetchInfo.finalUrl ?? facts.url)) {
    add('canonical', 'Indexing', 'warn', 'The canonical points to a different URL than this one. Fine on purpose, a problem by accident.', { weight: 2, detail: facts.canonical });
  } else add('canonical', 'Indexing', 'pass', 'Canonical points to this page.', { weight: 2 });

  if (facts.hreflang.length) add('hreflang', 'Indexing', 'info', `${facts.hreflang.length} hreflang alternates.`, { detail: facts.hreflang.map((h) => `${h.lang}: ${h.href}`).join('\n') });

  // ---------- Content ----------
  const t = len(facts.title);
  if (!t) add('title', 'Content', 'fail', 'No <title>. This is usually the blue link in search results.', { weight: 4 });
  else if (facts.titleCount > 1) add('title', 'Content', 'warn', `${facts.titleCount} <title> tags. Only the first one counts.`, { weight: 3 });
  else if (t < 25) add('title', 'Content', 'warn', `Title is short (${t} characters). There is room for the service and the city.`, { weight: 3 });
  else if (t > 65) add('title', 'Content', 'warn', `Title is long (${t} characters) and will likely be cut off. See the preview.`, { weight: 3 });
  else add('title', 'Content', 'pass', `Title length looks good (${t} characters).`, { weight: 3 });

  const d = len(facts.description);
  if (!d) add('description', 'Content', 'warn', 'No meta description. Google will pick text from the page instead.', { weight: 2 });
  else if (facts.descriptionCount > 1) add('description', 'Content', 'warn', `${facts.descriptionCount} meta descriptions. Keep one.`, { weight: 2 });
  else if (d < 70) add('description', 'Content', 'warn', `Meta description is short (${d} characters).`, { weight: 2 });
  else if (d > 165) add('description', 'Content', 'info', `Meta description is ${d} characters and will likely be cut off.`);
  else add('description', 'Content', 'pass', `Meta description length looks good (${d} characters).`, { weight: 2 });

  if (facts.wordCount < 250) add('thin', 'Content', 'warn', `Only about ${facts.wordCount} words of text. Service pages usually need more to rank.`, { weight: 2 });
  else add('thin', 'Content', 'pass', `About ${facts.wordCount.toLocaleString('en-US')} words of text.`);

  const noAlt = facts.images.filter((i) => i.alt === null);
  if (noAlt.length) add('alt', 'Content', 'warn', `${noAlt.length} of ${plural(facts.images.length, 'image', 'images')} ${noAlt.length === 1 ? 'has' : 'have'} no alt attribute.`, { weight: 2, detail: noAlt.map((i) => i.src).filter(Boolean).slice(0, 20).join('\n') });
  else if (facts.images.length) add('alt', 'Content', 'pass', `All ${facts.images.length} images have alt attributes.`);

  // ---------- Structure ----------
  const h1s = facts.headings.filter((h) => h.level === 1);
  if (!h1s.length) add('h1', 'Structure', 'warn', 'No H1 heading.', { weight: 2 });
  else if (h1s.length > 1) add('h1', 'Structure', 'info', `${h1s.length} H1 headings. Allowed, but one clear H1 is easier to read.`);
  else if (facts.title && h1s[0].text.toLowerCase() === facts.title.toLowerCase()) add('h1', 'Structure', 'info', 'The H1 is identical to the title. Not wrong, but a missed chance to cover a second phrasing.');
  else add('h1', 'Structure', 'pass', 'One H1.', { weight: 2 });

  const skips = headingSkips(facts.headings);
  if (skips.length) add('heading-order', 'Structure', 'warn', `Heading levels skip ${skips.length} time${skips.length > 1 ? 's' : ''} (for example H2 straight to H4). Screen readers use this outline.`, { detail: skips.join('\n') });
  else if (facts.headings.length) add('heading-order', 'Structure', 'pass', 'Heading levels go in order.');

  if (!facts.lang) add('lang', 'Structure', 'warn', 'No lang attribute on <html>.');
  else add('lang', 'Structure', 'pass', `Language: ${facts.lang}.`);

  if (!facts.viewport) add('viewport', 'Structure', 'fail', 'No viewport meta tag, so phones will show the desktop layout shrunk down.', { weight: 3 });
  else add('viewport', 'Structure', 'pass', 'Has a mobile viewport tag.', { weight: 3 });

  if (facts.links.noText) add('link-text', 'Structure', 'warn', `${plural(facts.links.noText, 'link has', 'links have')} no text or label.`);
  add('links', 'Structure', 'info', `${facts.links.internal} internal and ${facts.links.external} external links, ${facts.links.nofollow} nofollow.`);

  // ---------- Structured data ----------
  const { nodes, errors } = parseJsonLd(facts.jsonLd);
  for (const e of errors) {
    add('jsonld-syntax', 'Schema', 'fail', `JSON-LD block ${e.block + 1} is not valid JSON${e.line ? ` (around line ${e.line})` : ''}. Search engines skip the whole block.`, { weight: 3, detail: e.message });
  }
  const schema = checkSchema(nodes);
  if (!nodes.length && !errors.length) {
    add('schema', 'Schema', facts.microdataTypes.length ? 'info' : 'warn',
      facts.microdataTypes.length ? `No JSON-LD, but microdata found: ${facts.microdataTypes.join(', ')}.` : 'No structured data found.', { weight: 2 });
  }
  for (const r of schema) {
    if (r.missingRequired.length) add(`schema-${r.type}`, 'Schema', 'fail', `${r.type} is missing ${r.missingRequired.join(', ')}.`, { weight: 2, detail: r.notes.join('\n') || undefined });
    else if (r.missingRecommended.length || r.notes.length) {
      const extra = r.missingRecommended.length ? `; it could also use ${r.missingRecommended.join(', ')}` : ', with notes below';
      add(`schema-${r.type}`, 'Schema', 'warn', `${r.type} has the required properties${extra}.`, { weight: 2, detail: r.notes.join('\n') || undefined });
    } else add(`schema-${r.type}`, 'Schema', 'pass', `${r.type} has the properties we check for.`, { weight: 2 });
  }

  // ---------- Local ----------
  const isLocal = schema.some((r) => r.group === 'LocalBusiness');
  const pagePhones = [...new Set(facts.links.tel.map(digits).filter(Boolean))];
  const schemaPhoneList = schemaPhones(nodes);
  if (isLocal || pagePhones.length) {
    if (!pagePhones.length) add('tel', 'Local', 'warn', 'No tap-to-call (tel:) link. Most local searches happen on phones.', { weight: 2 });
    else add('tel', 'Local', 'pass', `Tap-to-call link${pagePhones.length > 1 ? 's' : ''} found.`, { weight: 2 });
    if (schemaPhoneList.length && pagePhones.length && !pagePhones.some((p) => schemaPhoneList.includes(p))) {
      add('nap-phone', 'Local', 'warn', 'The phone number in the schema does not match any tap-to-call link on the page. Consistent NAP matters for local rankings.', { weight: 2, detail: `Schema: ${schemaPhoneList.join(', ')}\nPage: ${pagePhones.join(', ')}` });
    } else if (schemaPhoneList.length && pagePhones.length) add('nap-phone', 'Local', 'pass', 'Schema phone matches the page.', { weight: 2 });
  }

  // ---------- Social ----------
  const ogMissing = ['title', 'description', 'image'].filter((k) => !facts.og[k]);
  if (ogMissing.length === 3) add('og', 'Social', 'warn', 'No Open Graph tags. Shared links will look plain on Facebook, LinkedIn and texts.');
  else if (ogMissing.length) add('og', 'Social', 'warn', `Open Graph is missing og:${ogMissing.join(', og:')}.`);
  else add('og', 'Social', 'pass', 'Open Graph title, description and image are set.');

  // ---------- Performance ----------
  const kb = Math.round((fetchInfo.bytes ?? 0) / 1024);
  if (fetchInfo.truncated) add('size', 'Performance', 'fail', 'The HTML is over 3 MB. That is very large for one page; results below only cover the first 3 MB.', { weight: 2 });
  else if (kb > 500) add('size', 'Performance', 'warn', `The HTML alone is ${kb} KB. Page builders and inline data often cause this.`, { weight: 2 });
  else if (kb) add('size', 'Performance', 'pass', `HTML is ${kb} KB.`, { weight: 2 });

  const ms = fetchInfo.chain?.at(-1)?.ms;
  if (ms !== undefined) {
    if (ms > 1500) add('ttfb', 'Performance', 'warn', `The server took ${ms} ms to send the page to us. One sample from Cloudflare's network, so treat it as a hint.`, { weight: 2 });
    else add('ttfb', 'Performance', ms > 600 ? 'info' : 'pass', `Server answered in ${ms} ms (one sample).`, { weight: 2 });
  }

  if (facts.scripts.blocking.length) add('blocking', 'Performance', 'warn', `${plural(facts.scripts.blocking.length, 'script', 'scripts')} in <head> ${facts.scripts.blocking.length === 1 ? 'blocks' : 'block'} rendering. Add defer or async where the script allows it.`, { weight: 2, detail: facts.scripts.blocking.join('\n') });
  else add('blocking', 'Performance', 'pass', 'No render-blocking scripts in <head>.', { weight: 2 });

  const third = (facts.scripts.hosts || []).filter((h) => h.thirdParty);
  if (third.length) add('script-hosts', 'Performance', 'info', `${plural(third.length, 'third-party script host', 'third-party script hosts')}: ${third.map((h) => h.host).join(', ')}.`, { detail: third.map((h) => `${plural(h.count, 'script', 'scripts')} from ${h.host}`).join('\n') });

  const noDims = facts.images.filter((i) => !i.hasDims).length;
  if (noDims) add('img-dims', 'Performance', 'warn', `${plural(noDims, 'image has', 'images have')} no width and height, which makes the layout jump as they load.`);

  if (facts.mixedContent.length) add('mixed', 'Performance', 'fail', `${plural(facts.mixedContent.length, 'resource loads', 'resources load')} over plain http on an https page. Browsers block or warn on these.`, { weight: 2, detail: facts.mixedContent.slice(0, 20).join('\n') });

  const cc = fetchInfo.headers?.['cache-control'];
  if (cc) add('cache', 'Performance', 'info', `Cache-Control: ${cc}`);

  return { findings: out, score: score(out), schemaNodes: nodes };
}

/** 0 to 100. Pass earns the full weight, warn half, fail nothing. Info is left out. */
export function score(findings) {
  let got = 0;
  let total = 0;
  for (const f of findings) {
    if (f.severity === 'info') continue;
    total += f.weight;
    if (f.severity === 'pass') got += f.weight;
    else if (f.severity === 'warn') got += f.weight / 2;
  }
  return total ? Math.round((got / total) * 100) : 0;
}

/** List places where the heading level jumps down by more than one (H2 -> H4). */
export function headingSkips(headings) {
  const skips = [];
  let prev = 0;
  for (const h of headings) {
    if (prev && h.level > prev + 1) skips.push(`H${prev} → H${h.level}: "${h.text}"`);
    prev = h.level;
  }
  return skips;
}

function stripSlash(u) {
  if (!u) return u;
  try {
    const x = new URL(u);
    x.hash = '';
    return x.href.replace(/\/$/, '');
  } catch {
    return u;
  }
}
