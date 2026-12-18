// Runs parsing and matching off the main thread, so a 10,000-row list never freezes the page.
// Messages in:  { id, oldText, newText }
// Messages out: { id, type: 'progress', done, total } ... then { id, type: 'done', olds, news, matches, ms, ... }
import { parseList } from './urls.js';
import { matchAll } from './match.js';

self.onmessage = ({ data }) => {
  const { id, oldText, newText } = data;
  const t0 = performance.now();
  try {
    const o = parseList(oldText);
    const n = parseList(newText);
    const matches = matchAll(o.urls, n.urls, (done, total) => self.postMessage({ id, type: 'progress', done, total }));
    self.postMessage({
      id, type: 'done', olds: o.urls, news: n.urls, matches,
      duplicates: o.duplicates + n.duplicates, rejected: [...o.rejected, ...n.rejected],
      ms: Math.round(performance.now() - t0),
    });
  } catch (e) {
    self.postMessage({ id, type: 'error', message: e.message });
  }
};
