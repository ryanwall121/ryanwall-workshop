// Page Inspector: wires the form, the fetcher, the checks and the results together.
import { extractFacts } from './js/extract.js';
import { runChecks, headingSkips } from './js/checks.js';
import { fitText, canvasMeasurer, displayUrl, TITLE, DESC } from './js/serp.js';
import { summarize, saveRun, lastRun, recentRuns, clearRuns, diffRuns } from './js/history.js';
import { h, normalizeInput, toMarkdown } from './js/ui.js';
import { SAMPLE_DATA } from './js/sample.js';

const form = document.getElementById('inspect-form');
const input = document.getElementById('url');
const statusEl = document.getElementById('status');
const results = document.getElementById('results');
const intro = document.getElementById('intro');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let controller = null; // aborts the previous inspection when a new one starts
let lastReport = null;

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const url = normalizeInput(input.value);
  if (!url) { setStatus('Type a web address first.', 'error'); return; }
  input.value = url;
  history.pushState({ url }, '', `?url=${encodeURIComponent(url)}`);
  inspect(url);
});

// Back and forward re-run whatever URL is in the address bar, so every result is a shareable link.
addEventListener('popstate', () => runFromAddressBar());

addEventListener('keydown', (e) => {
  if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    input.focus();
    input.select();
  }
});

// "See a sample report": a made-up page run through the same checks, so nothing is fetched.
document.getElementById('sample-btn').addEventListener('click', () => {
  history.pushState({ sample: true }, '', '?sample');
  showSample();
});

document.getElementById('clear-history').addEventListener('click', async () => {
  await clearRuns();
  renderRecent();
});

function runFromAddressBar() {
  const params = new URLSearchParams(location.search);
  const url = params.get('url');
  if (url) { input.value = url; inspect(url); }
  else if (params.has('sample')) showSample();
  else { results.hidden = true; intro.hidden = false; setStatus(''); }
}

function showSample() {
  controller?.abort();
  input.value = '';
  const { report } = analyze(SAMPLE_DATA.requestedUrl, SAMPLE_DATA);
  render(report);
  setStatus('Sample report: a made-up roofing page with problems planted in it. The checks are the real ones. Paste a URL above to check yours.', 'sample');
}

/** Parse the fetched page and run every check. Pure apart from DOMParser; no saving. */
function analyze(url, data) {
  // DOMParser builds the page without running its scripts or loading its images.
  const doc = new DOMParser().parseFromString(data.body, 'text/html');
  const facts = extractFacts(doc, data.finalUrl);
  const result = runChecks(facts, data);
  lastReport = { url, facts, result, data };
  return { report: { url, facts, result, data } };
}

function setStatus(text, kind = '') {
  statusEl.textContent = text;
  statusEl.dataset.kind = kind;
}

async function inspect(url) {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  form.setAttribute('aria-busy', 'true');
  setStatus(`Fetching ${url}…`, 'busy');

  try {
    const res = await fetch(`/api/fetch?url=${encodeURIComponent(url)}`, { signal });
    const data = await res.json().catch(() => ({ error: `The inspector's server answered with HTTP ${res.status}.` }));
    if (data.error) {
      setStatus(data.error, 'error');
      results.hidden = true;
      intro.hidden = false;
      return;
    }

    setStatus('Reading the page…', 'busy');
    const { report: { facts, result } } = analyze(url, data);
    const previous = await lastRun(url).catch(() => null);
    const run = summarize(url, facts, result, data);
    const changes = diffRuns(previous, run);
    await saveRun(run).catch(() => {}); // private browsing can refuse IndexedDB; the report still works

    if (signal.aborted) return;
    render({ url, facts, result, data, previous, changes });
    const problems = result.findings.filter((f) => f.severity === 'fail' || f.severity === 'warn').length;
    setStatus(`Done in ${data.ms} ms. Score ${result.score}, ${problems} thing${problems === 1 ? '' : 's'} to look at.`, 'done');
    renderRecent();
  } catch (err) {
    if (err.name === 'AbortError') return;
    console.error(err);
    setStatus(`Something broke on our side: ${err.message}`, 'error');
  } finally {
    if (!signal.aborted) form.removeAttribute('aria-busy');
  }
}

// ---------- Rendering ----------

function render({ url, facts, result, data, previous, changes }) {
  intro.hidden = true;
  results.replaceChildren(...[
    summaryCard(result, data, facts),
    previous ? changesCard(previous, changes) : '',
    serpCard(facts, data),
    data.chain.length > 1 ? chainCard(data.chain) : '',
    findingsCard(result.findings),
    outlineCard(facts.headings),
    schemaCard(result.schemaNodes, facts.jsonLd.length),
    headersCard(data.headers),
  ].filter(Boolean));
  results.hidden = false;
  results.querySelector('h2')?.focus({ preventScroll: true });
  results.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
}

function summaryCard(result, data, facts) {
  const counts = { fail: 0, warn: 0, pass: 0 };
  for (const f of result.findings) if (f.severity in counts) counts[f.severity]++;
  const ring = scoreRing(result.score);
  const copy = h('button', { type: 'button', class: 'ghost', onclick: copyReport }, 'Copy report as Markdown');
  return h('section', { class: 'panel summary' },
    ring,
    h('div', {},
      h('h2', { tabindex: '-1' }, facts.title || data.finalUrl),
      h('p', { class: 'muted break' }, data.finalUrl),
      h('ul', { class: 'pills' },
        h('li', { class: 'fail' }, `${counts.fail} failing`),
        h('li', { class: 'warn' }, `${counts.warn} warnings`),
        h('li', { class: 'pass' }, `${counts.pass} passing`),
        h('li', {}, `HTTP ${data.status}`),
        h('li', {}, `${Math.round(data.bytes / 1024)} KB`),
      ),
      copy,
    ),
  );
}

async function copyReport(e) {
  const btn = e.currentTarget;
  try {
    await navigator.clipboard.writeText(toMarkdown(lastReport));
    btn.textContent = 'Copied';
  } catch {
    btn.textContent = 'Copy failed. Your browser blocked clipboard access.';
  }
  setTimeout(() => { btn.textContent = 'Copy report as Markdown'; }, 2000);
}

/** SVG ring that counts up to the score. */
function scoreRing(score) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 120 120');
  svg.setAttribute('class', 'ring');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Score ${score} out of 100`);
  const make = (tag, attrs) => {
    const el = document.createElementNS(svgNS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.append(el);
    return el;
  };
  make('circle', { cx: 60, cy: 60, r, class: 'ring-track' });
  const arc = make('circle', { cx: 60, cy: 60, r, class: 'ring-arc', 'stroke-dasharray': c, 'stroke-dashoffset': c, transform: 'rotate(-90 60 60)' });
  const label = make('text', { x: 60, y: 60, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'ring-num' });
  svg.dataset.band = score >= 85 ? 'good' : score >= 60 ? 'ok' : 'poor';

  const finish = (value) => {
    arc.setAttribute('stroke-dashoffset', c * (1 - value / 100));
    label.textContent = Math.round(value);
  };
  if (reducedMotion.matches) { finish(score); return svg; }
  const start = performance.now();
  const ms = 900;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / ms);
    finish(score * (1 - (1 - t) ** 3)); // ease-out cubic
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return svg;
}

function changesCard(previous, changes) {
  const when = new Date(previous.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return h('section', { class: 'panel changes' },
    h('h2', {}, `Since you last checked (${when})`),
    changes.length ? h('ul', {}, changes.map((c) => h('li', {}, c))) : h('p', { class: 'muted' }, 'Nothing we track has changed.'),
  );
}

function serpCard(facts, data) {
  const title = fitText(facts.title || data.finalUrl, TITLE.maxPx, canvasMeasurer(TITLE.font));
  const desc = facts.description ? fitText(facts.description, DESC.maxPx, canvasMeasurer(DESC.font)) : null;
  return h('section', { class: 'panel' },
    h('h2', {}, 'Search result preview'),
    h('div', { class: 'serp', 'aria-label': 'Approximate Google result' },
      h('p', { class: 'serp-url' }, displayUrl(data.finalUrl)),
      h('p', { class: 'serp-title' }, title.text),
      h('p', { class: 'serp-desc' }, desc ? desc.text : 'No meta description, so Google will choose text from the page.'),
    ),
    h('p', { class: 'muted small' },
      `Title is about ${Math.round(title.px)} px of roughly ${TITLE.maxPx} px${title.cut ? ', so it gets cut off' : ''}. `,
      desc ? `Description is about ${Math.round(desc.px)} px of roughly ${DESC.maxPx} px${desc.cut ? ', so it gets cut off' : ''}. ` : '',
      'Widths are estimates; Google changes its layout.'),
  );
}

function chainCard(chain) {
  return h('section', { class: 'panel' },
    h('h2', {}, `Redirect chain (${chain.length - 1} hop${chain.length > 2 ? 's' : ''})`),
    h('ol', { class: 'chain' }, chain.map((hop) =>
      h('li', {},
        h('span', { class: `code code-${String(hop.status)[0]}` }, hop.status),
        h('span', { class: 'break' }, hop.url),
        h('span', { class: 'muted small' }, ` ${hop.ms} ms`),
      ))),
  );
}

function findingsCard(findings) {
  const order = { fail: 0, warn: 1, info: 2, pass: 3 };
  const cats = [...new Set(findings.map((f) => f.category))];
  const list = h('div', { class: 'findings' });
  const filters = h('div', { class: 'filters', role: 'group', 'aria-label': 'Filter findings' });
  let active = 'problems';

  const draw = () => {
    const groups = cats.map((cat) => {
      const items = findings
        .filter((f) => f.category === cat)
        .filter((f) => active === 'all' || (active === 'problems' ? f.severity === 'fail' || f.severity === 'warn' : f.severity === active))
        .sort((a, b) => order[a.severity] - order[b.severity]);
      if (!items.length) return '';
      return h('div', { class: 'cat' },
        h('h3', {}, cat),
        h('ul', {}, items.map((f) => h('li', { class: `finding ${f.severity}` },
          h('span', { class: 'badge' }, f.severity),
          f.detail
            ? h('details', {}, h('summary', {}, f.message), h('pre', {}, f.detail))
            : h('span', {}, f.message),
        ))),
      );
    }).filter(Boolean);
    list.replaceChildren(...(groups.length ? groups : [h('p', { class: 'muted' }, 'Nothing in this filter. Nice.')]));
    for (const b of filters.children) b.setAttribute('aria-pressed', String(b.dataset.filter === active));
  };

  for (const [key, label] of [['problems', 'Problems'], ['all', 'Everything'], ['pass', 'Passing'], ['info', 'Notes']]) {
    filters.append(h('button', { type: 'button', 'data-filter': key, onclick: () => { active = key; draw(); } }, label));
  }
  draw();
  return h('section', { class: 'panel' }, h('h2', {}, 'Findings'), filters, list);
}

function outlineCard(headings) {
  if (!headings.length) return h('section', { class: 'panel' }, h('h2', {}, 'Heading outline'), h('p', { class: 'muted' }, 'No headings on this page.'));
  const skipped = new Set(headingSkips(headings).map((s) => s.split(': ')[1]));
  return h('section', { class: 'panel' },
    h('h2', {}, `Heading outline (${headings.length})`),
    h('ol', { class: 'outline' }, headings.slice(0, 200).map((hd) =>
      h('li', { style: `--lvl:${hd.level - 1}`, class: skipped.has(`"${hd.text}"`) ? 'level-skip' : '' },
        h('span', { class: 'lvl' }, `H${hd.level}`), hd.text || h('em', { class: 'muted' }, '(empty)')))),
  );
}

function schemaCard(nodes, blockCount) {
  const top = nodes.filter((n) => !n.nested);
  return h('section', { class: 'panel' },
    h('h2', {}, `Structured data (${blockCount} JSON-LD block${blockCount === 1 ? '' : 's'})`),
    top.length
      ? top.map((n) => h('details', { class: 'schema' },
          h('summary', {}, n.types.join(', ')),
          h('pre', {}, JSON.stringify(n.data, null, 2))))
      : h('p', { class: 'muted' }, 'None found.'),
  );
}

function headersCard(headers) {
  const rows = Object.entries(headers);
  return h('section', { class: 'panel' },
    h('details', {},
      h('summary', { class: 'h2-summary' }, `Response headers (${rows.length})`),
      h('table', { class: 'headers' }, h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('th', { scope: 'row' }, k), h('td', {}, v)))))),
  );
}

async function renderRecent() {
  const section = document.getElementById('recent');
  const list = document.getElementById('recent-list');
  const runs = await recentRuns().catch(() => []);
  section.hidden = !runs.length;
  list.replaceChildren(...runs.map((r) =>
    h('li', {},
      h('a', { href: `?url=${encodeURIComponent(r.url)}`, onclick: (e) => {
        e.preventDefault();
        history.pushState({ url: r.url }, '', `?url=${encodeURIComponent(r.url)}`);
        input.value = r.url;
        inspect(r.url);
      } }, displayUrl(r.url)),
      h('span', { class: 'muted small' }, ` ${r.score}`),
    )));
}

renderRecent();
runFromAddressBar();
