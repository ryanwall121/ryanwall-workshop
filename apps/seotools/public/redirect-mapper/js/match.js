// Matching old URLs to new ones. Pure functions; worker.js runs them off the main thread.
// Tested in test/redirect-match.test.js.
//
// Each old URL is scored against a short list of likely new URLs, never against all of them:
//   1. Same path (ignoring case, trailing slash, index.html)        -> 100
//   2. Same last segment ("slug") under a different folder           -> 95+
//   3. Shared words, weighted so rare words count more than common
//      ones ("gutter" says more than "services"), plus a typo-tolerant
//      letter-trigram comparison of the slugs                         -> 0 to 94
// The short list comes from an inverted index (word -> URLs that contain it), which keeps
// 10,000 x 10,000 URLs to a few seconds instead of 100 million comparisons.

const CANDIDATES = 40; // how many new URLs get a full score per old URL
const KEEP = 3;        // best matches kept per old URL (the first is the pick, the rest are runner-ups)

/** Letter trigrams of a slug, padded so short words still get some. */
export function trigrams(s) {
  const t = ` ${s.replace(/-/g, ' ')} `;
  const out = new Set();
  for (let i = 0; i < t.length - 2; i++) out.add(t.slice(i, i + 3));
  return out;
}

function dice(a, b) {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const x of a) if (b.has(x)) shared++;
  return (2 * shared) / (a.size + b.size);
}

/**
 * Index the new URLs once.
 * @param {ReturnType<import('./urls.js').parseUrl>[]} news
 */
export function buildIndex(news) {
  const byKey = new Map();
  const bySlug = new Map();
  const byToken = new Map();
  const byGram = new Map();
  const grams = news.map((n) => trigrams(n.slug));
  news.forEach((n, i) => {
    if (!byKey.has(n.key)) byKey.set(n.key, i);
    if (n.slug) (bySlug.get(n.slug) ?? bySlug.set(n.slug, []).get(n.slug)).push(i);
    for (const t of n.tokens) (byToken.get(t) ?? byToken.set(t, []).get(t)).push(i);
    for (const g of grams[i]) (byGram.get(g) ?? byGram.set(g, []).get(g)).push(i);
  });
  const N = news.length || 1;
  // Inverse document frequency: a word on 1 of 500 pages is worth far more than one on 400 of them.
  const idf = (t) => Math.log(1 + N / ((byToken.get(t)?.length ?? 0) + 0.5));
  return { news, byKey, bySlug, byToken, byGram, grams, idf, N };
}

function weights(u, idf) {
  const slug = new Set(u.slugTokens);
  const w = new Map();
  for (const t of u.tokens) w.set(t, idf(t) * (slug.has(t) ? 2 : 1));
  return w;
}

/** Score one old/new pair from 0 to 100, with the reason and the words they share. */
export function scorePair(o, n, index, oGrams = trigrams(o.slug), nGrams = trigrams(n.slug)) {
  if (o.key === n.key) return { score: 100, reason: 'Same path', shared: [] };
  const ow = weights(o, index.idf);
  const nw = weights(n, index.idf);
  let both = 0, total = 0;
  const shared = [];
  for (const [t, w] of ow) {
    total += w;
    if (nw.has(t)) { both += w + nw.get(t); shared.push(o.shown?.[t] ?? t); }
  }
  for (const w of nw.values()) total += w;
  const wordScore = total ? both / total : 0;
  const gramScore = dice(oGrams, nGrams);
  let score = 100 * (0.75 * wordScore + 0.25 * gramScore);
  let reason = shared.length ? 'Shared words' : 'Similar spelling';
  if (o.slug && o.slug === n.slug) {
    score = Math.max(score, 95) + Math.min(4, score / 25);
    reason = 'Same slug';
  }
  return { score: Math.min(99, Math.round(score)), reason, shared };
}

/**
 * Best matches for one old URL.
 * @returns {{index:number, score:number, reason:string, shared:string[]}[]} best first, at most KEEP
 */
export function matchOne(o, index) {
  const { news, byKey, bySlug, byToken, byGram, grams, idf, N } = index;
  const exact = byKey.get(o.key);
  if (exact !== undefined) return [{ index: exact, score: 100, reason: 'Same path', shared: [] }];

  // Words or trigrams found on most pages are skipped here: they'd pull in everything and decide nothing.
  const common = Math.max(50, N * 0.15);
  const votes = new Map();
  const vote = (i, v) => votes.set(i, (votes.get(i) ?? 0) + v);
  for (const i of bySlug.get(o.slug) ?? []) vote(i, 100);
  for (const t of o.tokens) {
    const list = byToken.get(t);
    if (list && list.length <= common) for (const i of list) vote(i, idf(t) * (o.slugTokens.includes(t) ? 2 : 1));
  }
  const oGrams = trigrams(o.slug);
  for (const g of oGrams) {
    const list = byGram.get(g);
    if (list && list.length <= common) for (const i of list) vote(i, 0.3);
  }
  const shortlist = [...votes].sort((a, b) => b[1] - a[1]).slice(0, CANDIDATES);
  return shortlist
    .map(([i]) => ({ index: i, ...scorePair(o, news[i], index, oGrams, grams[i]) }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, KEEP);
}

/**
 * Match every old URL. Calls onProgress(done, total) every `every` rows so a worker can report back.
 * @returns {{index:number, score:number, reason:string, shared:string[]}[][]} one list per old URL
 */
export function matchAll(olds, news, onProgress = () => {}, every = 250) {
  const index = buildIndex(news);
  const out = new Array(olds.length);
  for (let i = 0; i < olds.length; i++) {
    out[i] = matchOne(olds[i], index);
    if ((i + 1) % every === 0) onProgress(i + 1, olds.length);
  }
  onProgress(olds.length, olds.length);
  return out;
}

/** "High", "Check" or "Low" for a score, given the cutoff below which a row counts as unmatched. */
export function band(score, cutoff) {
  if (score < cutoff) return 'none';
  if (score >= 85) return 'high';
  if (score >= 65) return 'check';
  return 'low';
}
