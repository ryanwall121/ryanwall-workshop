// Turns matcher output plus the person's edits into the rows the table and the exports use.
// Pure functions. Tested in test/redirect-rows.test.js.
import { parseUrl } from './urls.js';
import { band } from './match.js';
import { isUnchanged, findProblems } from './formats.js';

/** Overrides are stored by this key, so they survive a re-run with an edited list. */
export const rowKey = (u) => u.host.replace(/^www\./, '') + u.key;

/**
 * @param {object} p
 * @param {object[]} p.olds  parsed old URLs
 * @param {object[]} p.news  parsed new URLs
 * @param {{index:number, score:number, reason:string, shared:string[]}[][]} p.matches
 * @param {Record<string, string|null>} p.overrides  rowKey -> chosen URL, or null for "leave unmatched"
 * @param {number} p.cutoff  scores below this count as unmatched
 * @param {string} [p.fallback] where unmatched rows go, if anywhere
 */
export function buildRows({ olds, news, matches, overrides = {}, cutoff = 50, fallback = '' }) {
  const fb = fallback.trim() ? parseUrl(fallback) : null;
  const rows = olds.map((from, i) => {
    const best = matches[i]?.[0];
    const k = rowKey(from);
    const base = { i, from, candidates: matches[i] ?? [] };
    if (k in overrides) {
      const to = overrides[k] === null ? null : parseUrl(overrides[k]);
      return { ...base, to, score: null, reason: to ? 'Picked by hand' : 'Left unmatched', shared: [], band: to ? 'manual' : 'none', source: 'manual' };
    }
    if (best && best.score >= cutoff) {
      return { ...base, to: news[best.index], score: best.score, reason: best.reason, shared: best.shared, band: band(best.score, cutoff), source: 'auto' };
    }
    if (fb) return { ...base, to: fb, score: best?.score ?? 0, reason: 'Catch-all', shared: [], band: 'fallback', source: 'fallback' };
    return { ...base, to: null, score: best?.score ?? 0, reason: best ? `Best guess scored ${best.score}` : 'No candidates', shared: [], band: 'none', source: 'auto' };
  });
  for (const r of rows) r.unchanged = !!r.to && isUnchanged(r);
  const live = rows.filter((r) => r.to && !r.unchanged);
  findProblems(live).forEach((p, j) => { live[j].problem = p; });

  // Two old URLs claiming the same new one is normal (old duplicates merging). Flag it only
  // when a close runner-up exists, since that's when the pick may be wrong.
  for (const r of rows) {
    const [a, b] = r.candidates;
    r.close = r.source === 'auto' && !!a && !!b && a.score < 100 && a.score - b.score <= 5;
  }
  return rows;
}

/** Rows that should be written to a redirect file. */
export const exportable = (rows) => rows.filter((r) => r.to && !r.unchanged);

const needsLook = (r) => ['check', 'low', 'fallback'].includes(r.band) || r.close || !!r.problem;

export function filterRows(rows, filter, text = '') {
  const q = text.trim().toLowerCase();
  return rows.filter((r) => {
    if (filter === 'review' && !needsLook(r)) return false;
    if (filter === 'none' && r.to) return false;
    if (filter === 'high' && !(r.band === 'high' && !r.close && !r.problem)) return false;
    if (q && !(r.from.raw.toLowerCase().includes(q) || r.to?.raw.toLowerCase().includes(q))) return false;
    return true;
  });
}

export function summarize(rows) {
  const s = { total: rows.length, high: 0, check: 0, low: 0, manual: 0, fallback: 0, none: 0, unchanged: 0, problems: 0, review: 0 };
  for (const r of rows) {
    if (r.unchanged) s.unchanged++;
    else s[r.band]++;
    if (r.problem) s.problems++;
    if (needsLook(r)) s.review++;
  }
  return s;
}
