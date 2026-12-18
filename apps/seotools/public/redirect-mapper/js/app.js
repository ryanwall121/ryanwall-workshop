// Redirect Mapper: wires the lists, the worker, the review table, the picker and the exports.
import { parseUrl } from './urls.js';
import { buildRows, exportable, filterRows, summarize, rowKey } from './rows.js';
import { FORMATS } from './formats.js';
import { search, highlight } from './fuzzy.js';
import { SAMPLE_OLD, SAMPLE_NEW } from './sample.js';

const $ = (id) => document.getElementById(id);
const oldBox = $('rm-old'), newBox = $('rm-new');
const statusEl = $('rm-status'), progress = $('rm-progress');
const results = $('rm-results');
const PAGE = 100;
const STORE = 'redirect-mapper:v1';

/** Tiny element helper: text only, never innerHTML, since every string here came from a paste. */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
}

const state = {
  data: null,          // { olds, news, matches } from the worker
  rows: [],
  overrides: {},       // rowKey -> URL string, or null for "leave unmatched"
  filter: 'all',
  shown: PAGE,
  format: 'csv',
  settings: { code: 301, cutoff: 50, oldHost: '', fallback: '' },
};

// ---------- saving between visits ----------
function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify({ old: oldBox.value, new: newBox.value, overrides: state.overrides, settings: state.settings, format: state.format }));
  } catch { /* storage full or blocked: the page still works, it just won't remember */ }
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (!s) return false;
    oldBox.value = s.old || '';
    newBox.value = s.new || '';
    Object.assign(state.overrides, s.overrides);
    Object.assign(state.settings, s.settings);
    if (FORMATS.some((f) => f.id === s.format)) state.format = s.format;
    return !!(s.old && s.new);
  } catch { return false; }
}

// ---------- status ----------
function setStatus(text, kind = '') {
  statusEl.textContent = text;
  if (kind) statusEl.dataset.kind = kind; else delete statusEl.dataset.kind;
}

const fmt = (n) => n.toLocaleString('en-US');
const lineCount = (t) => t.split(/\r?\n/).filter((l) => l.trim()).length;
function updateCounts() {
  for (const [box, out] of [[oldBox, 'rm-old-count'], [newBox, 'rm-new-count']]) {
    const n = lineCount(box.value);
    $(out).textContent = n ? `${fmt(n)} ${n === 1 ? 'line' : 'lines'}` : '';
  }
}

// ---------- the worker ----------
let worker = null;
let runId = 0;
function match() {
  if (!oldBox.value.trim() || !newBox.value.trim()) {
    setStatus('Paste both lists first: the old URLs on the left, the new ones on the right.', 'error');
    return;
  }
  // A new run cancels the old one outright; terminate() stops it mid-loop.
  worker?.terminate();
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const id = ++runId;
  const t0 = performance.now();
  setStatus('Matching…', 'busy');
  progress.hidden = false;
  progress.value = 0;
  worker.onmessage = ({ data }) => {
    if (data.id !== id) return;
    if (data.type === 'progress') {
      progress.max = data.total;
      progress.value = data.done;
      setStatus(`Matching… ${fmt(data.done)} of ${fmt(data.total)}`, 'busy');
      return;
    }
    progress.hidden = true;
    worker.terminate();
    worker = null;
    if (data.type === 'error') { setStatus(`Something went wrong: ${data.message}`, 'error'); return; }
    if (!data.olds.length || !data.news.length) {
      setStatus(`No URLs found in the ${data.olds.length ? 'new' : 'old'} list.`, 'error');
      return;
    }
    state.data = data;
    state.shown = PAGE;
    const extra = [data.duplicates && `${fmt(data.duplicates)} duplicates skipped`, data.rejected.length && `${fmt(data.rejected.length)} lines weren't URLs`].filter(Boolean);
    setStatus(`Matched ${fmt(data.olds.length)} old URLs against ${fmt(data.news.length)} new ones in ${fmt(Math.round(performance.now() - t0))} ms.${extra.length ? ' ' + extra.join(', ') + '.' : ''}`);
    results.hidden = false;
    refresh();
    $('rm-results-title').focus({ preventScroll: false });
  };
  worker.onerror = (e) => { progress.hidden = true; setStatus(`Something went wrong: ${e.message}`, 'error'); };
  worker.postMessage({ id, oldText: oldBox.value, newText: newBox.value });
}

// ---------- table ----------
function refresh() {
  if (!state.data) return;
  state.rows = buildRows({ ...state.data, overrides: state.overrides, cutoff: state.settings.cutoff, fallback: state.settings.fallback });
  renderSummary();
  renderRows();
  renderExport();
  save();
}

function renderSummary() {
  const s = summarize(state.rows);
  const items = [
    ['high', s.high, 'confident'],
    ['check', s.check, 'worth a check'],
    ['low', s.low, 'low confidence'],
    ['manual', s.manual, 'picked by hand'],
    ['fallback', s.fallback, 'sent to the catch-all'],
    ['none', s.none, 'unmatched'],
    ['same', s.unchanged, 'unchanged, no redirect needed'],
    ['problem', s.problems, s.problems === 1 ? 'redirect that would chain or loop' : 'redirects that would chain or loop'],
  ].filter(([, n]) => n);
  $('rm-summary').replaceChildren(...items.map(([k, n, label]) => h('li', { class: `rm-pill rm-${k}` }, h('b', {}, fmt(n)), ` ${label}`)));
  for (const b of document.querySelectorAll('[data-filter]')) {
    const n = { all: s.total, review: s.review, none: s.none, high: null }[b.dataset.filter];
    b.dataset.count = n == null ? '' : fmt(n);
  }
}

function shortUrl(u) {
  return u.host ? u.host.replace(/^www\./, '') + u.path + u.query : u.path + u.query;
}

const PROBLEM_TEXT = {
  chain: 'Chain: this target is also redirected, so visitors take two hops. Point it at the final URL.',
  case: 'Only the letter case changes. Fine on Apache; nginx and case-insensitive plugins would loop.',
};

function scoreCell(r) {
  if (r.unchanged) return h('span', { class: 'rm-tag rm-same' }, 'Unchanged');
  if (r.source === 'manual') return h('span', { class: 'rm-tag rm-manual' }, r.to ? 'By hand' : 'Skipped');
  if (r.source === 'fallback') return h('span', { class: 'rm-tag rm-fallback' }, 'Catch-all');
  const label = { high: 'Confident', check: 'Check', low: 'Low', none: 'No match' }[r.band];
  return h('span', { class: `rm-score rm-${r.band}`, style: `--score:${r.score}` },
    h('span', { class: 'rm-score-num' }, String(r.score)),
    h('span', { class: 'visually-hidden' }, ` out of 100, ${label}`),
    h('span', { class: 'rm-score-bar', 'aria-hidden': 'true' }));
}

function rowEl(r) {
  const why = [];
  if (r.to && r.source === 'auto') why.push(r.reason + (r.shared.length ? `: ${r.shared.slice(0, 4).join(', ')}` : ''));
  if (!r.to && r.source === 'auto') why.push(r.reason);
  if (r.close) why.push(`Close call with ${shortUrl(state.data.news[r.candidates[1].index])}`);
  return h('tr', { class: r.problem ? 'rm-has-problem' : '' },
    h('td', { class: 'rm-url' }, h('span', { class: 'break' }, shortUrl(r.from))),
    h('td', { class: 'rm-url' },
      r.to ? h('span', { class: 'break' }, shortUrl(r.to)) : h('span', { class: 'muted' }, 'Not matched'),
      why.length ? h('span', { class: 'rm-why' }, why.join('. ')) : null,
      r.problem ? h('span', { class: 'rm-problem' }, PROBLEM_TEXT[r.problem]) : null),
    h('td', { class: 'rm-score-cell' }, scoreCell(r)),
    // The accessible name starts with the visible word, so voice control users can say "click Pick".
    h('td', {}, h('button', { type: 'button', class: 'ghost rm-change', 'data-row': r.i, 'aria-label': `${r.to ? 'Change' : 'Pick'} the redirect for ${shortUrl(r.from)}` }, r.to ? 'Change' : 'Pick')));
}

function renderRows() {
  const list = filterRows(state.rows, state.filter, $('rm-find').value);
  const page = list.slice(0, state.shown);
  $('rm-rows').replaceChildren(...(page.length ? page.map(rowEl)
    : [h('tr', {}, h('td', { colspan: 4, class: 'muted rm-empty' }, 'Nothing here.'))]));
  $('rm-more').hidden = list.length <= state.shown;
  $('rm-shown').textContent = list.length > PAGE ? `Showing ${fmt(page.length)} of ${fmt(list.length)}` : '';
}

// ---------- export ----------
function currentExport() {
  const f = FORMATS.find((x) => x.id === state.format);
  return { f, out: f.write(exportable(state.rows), { code: state.settings.code, oldHost: state.settings.oldHost.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '') }) };
}

function renderTabs() {
  $('rm-tabs').replaceChildren(...FORMATS.map((f) => h('button', {
    type: 'button', role: 'tab', id: `rm-tab-${f.id}`, 'aria-controls': 'rm-panel',
    'aria-selected': String(f.id === state.format), tabindex: f.id === state.format ? '0' : '-1', 'data-format': f.id,
  }, f.label)));
  $('rm-panel').setAttribute('aria-labelledby', `rm-tab-${state.format}`);
}

const PREVIEW_LINES = 400;
function renderExport() {
  renderTabs();
  const { f, out } = currentExport();
  $('rm-where').textContent = f.where;
  $('rm-notes').replaceChildren(...out.notes.map((n) => h('li', {}, n)));
  const lines = out.text.split('\n');
  $('rm-out').textContent = lines.length > PREVIEW_LINES
    ? lines.slice(0, PREVIEW_LINES).join('\n') + `\n… ${fmt(lines.length - PREVIEW_LINES)} more lines in the download`
    : out.text;
  const sk = $('rm-skipped');
  sk.hidden = !out.skipped.length;
  sk.querySelector('summary').textContent = `${fmt(out.skipped.length)} ${out.skipped.length === 1 ? 'row' : 'rows'} left out of this format`;
  sk.querySelector('ul').replaceChildren(...out.skipped.slice(0, 200).map((s) => h('li', {}, h('code', {}, shortUrl(s.row.from)), ` ${s.why}`)));
  const unmatched = state.rows.filter((r) => !r.to).length;
  $('rm-unmatched').hidden = !unmatched;
  $('rm-unmatched').textContent = `Download unmatched list (${fmt(unmatched)})`;
}

function download(name, text, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- the picker dialog ----------
const pick = $('rm-pick'), pickQ = $('rm-pick-q'), pickList = $('rm-pick-list');
let pickRow = null, pickActive = 0, pickItems = [];
// Search and show paths: the domain is the same on every row, and fuzzy-matching against it
// made "fin" hit "peakroo[f]... [in]g" on every URL.
const urlLabel = (u) => (u.path + u.query) || u.raw;

function openPicker(i) {
  pickRow = state.rows[i];
  $('rm-pick-old').textContent = shortUrl(pickRow.from);
  $('rm-pick-auto').hidden = pickRow.source !== 'manual';
  pickQ.value = '';
  renderPick();
  pick.showModal();
  pickQ.focus();
}

function renderPick() {
  const q = pickQ.value;
  const news = state.data.news;
  if (!q.trim()) {
    // Start with the matcher's own top picks, then the rest in list order.
    const top = pickRow.candidates.map((c) => news[c.index]);
    const rest = news.filter((n) => !top.includes(n)).slice(0, 50 - top.length);
    pickItems = [...top, ...rest].map((u) => ({ u, indices: [], score: pickRow.candidates.find((c) => news[c.index] === u)?.score }));
  } else {
    pickItems = search(news, q, urlLabel, (u) => u.host).slice(0, 50).map(({ item, indices }) => ({ u: item, indices }));
    const typed = parseUrl(q);
    if (typed && (q.includes('/') || q.includes('.')) && !news.some((n) => n.raw === q.trim())) pickItems.push({ u: typed, indices: [], typed: true });
  }
  pickActive = 0;
  pickList.replaceChildren(...pickItems.map((it, n) => h('li', {
    role: 'option', id: `rm-opt-${n}`, 'aria-selected': String(n === pickActive), 'data-n': n,
  }, it.typed ? h('span', {}, 'Use ', h('b', {}, it.u.raw))
    // One wrapper span: the li is a flex row, and bare text runs would each become a flex item.
    : h('span', {}, highlight(urlLabel(it.u), it.indices).map((run) => (run.hit ? h('mark', {}, run.text) : run.text))),
  it.score != null ? h('span', { class: 'rm-opt-score' }, `scored ${it.score}`) : null)));
  pickQ.setAttribute('aria-activedescendant', pickItems.length ? 'rm-opt-0' : '');
}

function movePick(d) {
  if (!pickItems.length) return;
  pickList.children[pickActive]?.setAttribute('aria-selected', 'false');
  pickActive = (pickActive + d + pickItems.length) % pickItems.length;
  const li = pickList.children[pickActive];
  li.setAttribute('aria-selected', 'true');
  li.scrollIntoView({ block: 'nearest' });
  pickQ.setAttribute('aria-activedescendant', li.id);
}

function choose(value) {
  const k = rowKey(pickRow.from);
  if (value === undefined) delete state.overrides[k];
  else state.overrides[k] = value;
  pick.close();
  const i = pickRow.i;
  refresh();
  // Put focus back on the same row's button if it's still listed, so keyboard users don't lose their place.
  (document.querySelector(`.rm-change[data-row="${i}"]`) || $('rm-find')).focus();
}

pickQ.addEventListener('input', renderPick);
pickQ.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); movePick(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); movePick(-1); }
  else if (e.key === 'Enter') { e.preventDefault(); if (pickItems[pickActive]) choose(pickItems[pickActive].u.raw); }
});
pickList.addEventListener('click', (e) => {
  const li = e.target.closest('[data-n]');
  if (li) choose(pickItems[+li.dataset.n].u.raw);
});
$('rm-pick-none').addEventListener('click', () => choose(null));
$('rm-pick-auto').addEventListener('click', () => choose(undefined));

// ---------- wiring ----------
$('rm-form').addEventListener('submit', (e) => { e.preventDefault(); save(); match(); });
for (const box of [oldBox, newBox]) {
  box.addEventListener('input', () => { updateCounts(); save(); });
  // Drop a file straight onto a list.
  box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('rm-drop'); });
  box.addEventListener('dragleave', () => box.classList.remove('rm-drop'));
  box.addEventListener('drop', async (e) => {
    box.classList.remove('rm-drop');
    const file = e.dataTransfer.files[0];
    if (!file) return;
    e.preventDefault();
    box.value = await file.text();
    updateCounts();
    save();
  });
}
for (const input of document.querySelectorAll('.rm-file input')) {
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    $(input.dataset.for).value = await file.text();
    input.value = '';
    updateCounts();
    save();
  });
}
$('rm-sample').addEventListener('click', () => {
  oldBox.value = SAMPLE_OLD;
  newBox.value = SAMPLE_NEW;
  state.overrides = {};
  updateCounts();
  match();
});
$('rm-clear').addEventListener('click', () => {
  worker?.terminate();
  worker = null;
  oldBox.value = newBox.value = '';
  state.overrides = {};
  state.data = null;
  results.hidden = true;
  progress.hidden = true;
  setStatus('');
  updateCounts();
  localStorage.removeItem(STORE);
  oldBox.focus();
});

document.querySelector('.rm-filters').addEventListener('click', (e) => {
  const b = e.target.closest('[data-filter]');
  if (!b) return;
  state.filter = b.dataset.filter;
  state.shown = PAGE;
  for (const x of document.querySelectorAll('[data-filter]')) x.setAttribute('aria-pressed', String(x === b));
  renderRows();
});
$('rm-find').addEventListener('input', () => { state.shown = PAGE; renderRows(); });
$('rm-more').addEventListener('click', () => { state.shown += PAGE; renderRows(); });
$('rm-rows').addEventListener('click', (e) => {
  const b = e.target.closest('.rm-change');
  if (b) openPicker(+b.dataset.row);
});

// Settings
const code = $('rm-code'), cutoff = $('rm-cutoff'), oldHost = $('rm-oldhost'), fallback = $('rm-fallback');
function syncSettingsUi() {
  code.value = String(state.settings.code);
  cutoff.value = String(state.settings.cutoff);
  $('rm-cutoff-out').textContent = String(state.settings.cutoff);
  oldHost.value = state.settings.oldHost;
  fallback.value = state.settings.fallback;
}
code.addEventListener('change', () => { state.settings.code = +code.value; refresh(); });
cutoff.addEventListener('input', () => { state.settings.cutoff = +cutoff.value; $('rm-cutoff-out').textContent = cutoff.value; refresh(); });
oldHost.addEventListener('change', () => { state.settings.oldHost = oldHost.value; refresh(); });
fallback.addEventListener('change', () => { state.settings.fallback = fallback.value; refresh(); });

// Format tabs: click, or arrow keys per the ARIA tabs pattern.
$('rm-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-format]');
  if (!b) return;
  state.format = b.dataset.format;
  renderExport();
  save();
  $(`rm-tab-${state.format}`).focus();
});
$('rm-tabs').addEventListener('keydown', (e) => {
  const i = FORMATS.findIndex((f) => f.id === state.format);
  const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: FORMATS.length - 1 }[e.key];
  if (next === undefined) return;
  e.preventDefault();
  state.format = FORMATS[(next + FORMATS.length) % FORMATS.length].id;
  renderExport();
  save();
  $(`rm-tab-${state.format}`).focus();
});

$('rm-download').addEventListener('click', () => {
  const { out } = currentExport();
  download(out.filename, out.text, out.filename.endsWith('.csv') ? 'text/csv' : 'text/plain');
});
$('rm-copy').addEventListener('click', async () => {
  const { out } = currentExport();
  try {
    await navigator.clipboard.writeText(out.text);
    $('rm-copy').textContent = 'Copied';
  } catch {
    $('rm-copy').textContent = 'Copy failed. Use Download.';
  }
  setTimeout(() => { $('rm-copy').textContent = 'Copy'; }, 2000);
});
$('rm-unmatched').addEventListener('click', () => {
  download('unmatched-urls.txt', state.rows.filter((r) => !r.to).map((r) => r.from.raw).join('\n') + '\n');
});

// Start: bring back the last session, if there was one.
const restored = load();
syncSettingsUi();
updateCounts();
if (restored) match();
