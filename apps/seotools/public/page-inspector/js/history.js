// Past inspections, saved in this browser with IndexedDB. Nothing leaves the visitor's machine.
// diffRuns() is pure and compares two saved runs so the page can say what changed since last time.

const DB = 'page-inspector';
const STORE = 'runs';
const KEEP = 60; // total runs kept; oldest are dropped

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
      store.createIndex('url', 'url');
      store.createIndex('at', 'at');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const done = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

/** A compact copy of a run: enough to show history and compute a diff, not the whole HTML. */
export function summarize(url, facts, result, fetchInfo) {
  return {
    url,
    at: Date.now(),
    score: result.score,
    status: fetchInfo.status,
    finalUrl: fetchInfo.finalUrl,
    title: facts.title,
    description: facts.description,
    canonical: facts.canonical,
    h1: facts.headings.filter((h) => h.level === 1).map((h) => h.text),
    wordCount: facts.wordCount,
    schemaTypes: [...new Set(result.schemaNodes.filter((n) => !n.nested).flatMap((n) => n.types))].sort(),
    problems: result.findings.filter((f) => f.severity === 'fail' || f.severity === 'warn').map((f) => ({ id: f.id, message: f.message })),
  };
}

export async function saveRun(run) {
  const db = await open();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  await done(store.add(run));
  const count = await done(store.count());
  if (count > KEEP) {
    // Walk the 'at' index oldest first and delete the overflow.
    let extra = count - KEEP;
    const cursorReq = store.index('at').openCursor();
    await new Promise((resolve) => {
      cursorReq.onsuccess = () => {
        const cur = cursorReq.result;
        if (!cur || extra-- <= 0) return resolve();
        cur.delete();
        cur.continue();
      };
    });
  }
  db.close();
}

/** Most recent saved run for a URL, or null. */
export async function lastRun(url) {
  const db = await open();
  const runs = await done(db.transaction(STORE).objectStore(STORE).index('url').getAll(url));
  db.close();
  return runs.sort((a, b) => b.at - a.at)[0] ?? null;
}

/** Recent runs, newest first, one per URL. */
export async function recentRuns(limit = 8) {
  const db = await open();
  const runs = await done(db.transaction(STORE).objectStore(STORE).getAll());
  db.close();
  const seen = new Set();
  return runs.sort((a, b) => b.at - a.at).filter((r) => !seen.has(r.url) && seen.add(r.url)).slice(0, limit);
}

export async function clearRuns() {
  const db = await open();
  await done(db.transaction(STORE, 'readwrite').objectStore(STORE).clear());
  db.close();
}

/** What changed between two runs of the same URL. Returns a list of short sentences. */
export function diffRuns(before, after) {
  if (!before || !after) return [];
  const out = [];
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  if (after.score !== before.score) out.push(`Score ${after.score > before.score ? 'up' : 'down'} ${Math.abs(after.score - before.score)} (from ${before.score} to ${after.score}).`);
  if (after.status !== before.status) out.push(`Status changed from ${before.status} to ${after.status}.`);
  if (!same(before.finalUrl, after.finalUrl)) out.push(`Now ends up at ${after.finalUrl} (was ${before.finalUrl}).`);
  if (!same(before.title, after.title)) out.push(`Title changed from "${before.title ?? 'none'}" to "${after.title ?? 'none'}".`);
  if (!same(before.description, after.description)) out.push('Meta description changed.');
  if (!same(before.canonical, after.canonical)) out.push(`Canonical changed to ${after.canonical ?? 'none'}.`);
  if (!same(before.h1, after.h1)) out.push(`H1 changed to "${after.h1.join(' / ') || 'none'}".`);
  const added = after.schemaTypes.filter((t) => !before.schemaTypes.includes(t));
  const removed = before.schemaTypes.filter((t) => !after.schemaTypes.includes(t));
  if (added.length) out.push(`New structured data: ${added.join(', ')}.`);
  if (removed.length) out.push(`Structured data removed: ${removed.join(', ')}.`);
  if (before.wordCount && Math.abs(after.wordCount - before.wordCount) / before.wordCount > 0.1) {
    out.push(`Word count went from ${before.wordCount} to ${after.wordCount}.`);
  }
  const key = (p) => p.id + '|' + p.message;
  const beforeKeys = new Set(before.problems.map(key));
  const afterKeys = new Set(after.problems.map(key));
  const fixed = before.problems.filter((p) => !afterKeys.has(key(p)) && !after.problems.some((q) => q.id === p.id));
  const fresh = after.problems.filter((p) => !beforeKeys.has(key(p)) && !before.problems.some((q) => q.id === p.id));
  for (const p of fixed) out.push(`Fixed: ${p.message}`);
  for (const p of fresh) out.push(`New problem: ${p.message}`);
  return out;
}
