// Fuzzy matching for the command palette. Pure functions, tested in test/fuzzy.test.js.
//
// The query's characters must appear in the text in order, not necessarily together
// ("pgins" finds "Page Inspector"). Among the ways to match, we want the one a person
// meant, so matches score higher when they:
//   - start a word ("pi" -> [P]age [I]nspector beats sha[p]e[i]t)
//   - run together ("insp" in one stretch beats four scattered letters)
//   - start at the very beginning of the text
// Finding the best alignment is a small dynamic program, not a greedy scan, because the
// greedy first match is often the worst one: "ins" in "Pains Inspector" greedily grabs
// "pa[ins]" when "[Ins]pector" is the word-start match.

const BOUNDARY = /[\s\-_/.:()]/;

function isWordStart(text, i) {
  if (i === 0) return true;
  const prev = text[i - 1];
  if (BOUNDARY.test(prev)) return true;
  // camelCase boundary: "pageInspector" -> I
  return prev === prev.toLowerCase() && text[i] !== text[i].toLowerCase();
}

// consecutive must beat wordStart + maxGapPenalty, or a run ties with scattered initials (see FIXLOG).
const SCORE = { match: 1, wordStart: 8, consecutive: 6, firstChar: 6, gap: -0.5, maxGapPenalty: -3 };

/**
 * @returns {{score:number, indices:number[]} | null} null when the query doesn't match.
 */
export function fuzzyMatch(query, text) {
  const q = query.trim().toLowerCase();
  if (!q) return { score: 0, indices: [] };
  const t = text.toLowerCase();
  const n = q.length, m = t.length;
  if (n > m) return null;

  // best[i][j]: best score with q[0..i] matched and q[i] placed exactly at t[j].
  // from[i][j]: where q[i-1] was placed, for rebuilding the indices.
  const best = Array.from({ length: n }, () => new Float64Array(m).fill(-Infinity));
  const from = Array.from({ length: n }, () => new Int32Array(m).fill(-1));

  for (let j = 0; j < m; j++) {
    if (t[j] !== q[0]) continue;
    best[0][j] = SCORE.match + (isWordStart(text, j) ? SCORE.wordStart : 0) + (j === 0 ? SCORE.firstChar : 0)
      + Math.max(SCORE.maxGapPenalty, SCORE.gap * j);
  }
  for (let i = 1; i < n; i++) {
    for (let j = i; j < m; j++) {
      if (t[j] !== q[i]) continue;
      const here = SCORE.match + (isWordStart(text, j) ? SCORE.wordStart : 0);
      for (let k = i - 1; k < j; k++) {
        if (best[i - 1][k] === -Infinity) continue;
        const gap = j - k - 1;
        const s = best[i - 1][k] + here + (gap === 0 ? SCORE.consecutive : Math.max(SCORE.maxGapPenalty, SCORE.gap * gap));
        if (s > best[i][j]) { best[i][j] = s; from[i][j] = k; }
      }
    }
  }

  let end = -1, top = -Infinity;
  for (let j = 0; j < m; j++) if (best[n - 1][j] > top) { top = best[n - 1][j]; end = j; }
  if (end < 0) return null;

  const indices = new Array(n);
  for (let i = n - 1, j = end; i >= 0; j = from[i][j], i--) indices[i] = j;
  // Slightly prefer shorter texts so "Projects" outranks "Projects in progress" for "proj".
  return { score: top - m * 0.01, indices };
}

/**
 * Rank items by how well the query matches any of their search fields.
 * Empty query returns every item in its original order. Ties keep original order.
 * @template T
 * @param {T[]} items
 * @param {string} query
 * @param {(item:T)=>string} label  the field that gets highlighted
 * @param {(item:T)=>string} [extra] keywords searched too, at a discount, never highlighted
 * @returns {{item:T, score:number, indices:number[]}[]}
 */
export function search(items, query, label, extra = () => '') {
  if (!query.trim()) return items.map((item) => ({ item, score: 0, indices: [] }));
  const out = [];
  items.forEach((item, order) => {
    const main = fuzzyMatch(query, label(item));
    const kw = fuzzyMatch(query, extra(item));
    if (!main && !kw) return;
    const kwScore = kw ? kw.score * 0.6 : -Infinity;
    if (main && main.score >= kwScore) out.push({ item, score: main.score, indices: main.indices, order });
    else out.push({ item, score: kwScore, indices: [], order });
  });
  out.sort((a, b) => b.score - a.score || a.order - b.order);
  return out.map(({ order, ...r }) => r);
}

/** Split text into [{text, hit}] runs for highlighting without innerHTML. */
export function highlight(text, indices) {
  const hits = new Set(indices);
  const runs = [];
  for (let i = 0; i < text.length; i++) {
    const hit = hits.has(i);
    const last = runs[runs.length - 1];
    if (last && last.hit === hit) last.text += text[i];
    else runs.push({ text: text[i], hit });
  }
  return runs;
}
