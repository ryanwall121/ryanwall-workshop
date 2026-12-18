// Local Business Schema Builder: wires the form to the pure modules in js/.
// One state object is the source of truth. Inputs write into it by their name ("address.city"),
// and every change re-renders the output, the checks and the preview card in the next frame.
import { emptyState, buildJsonLd, stringify, scriptTag } from './js/build.js';
import { checkState, counts } from './js/checks.js';
import { DAYS, presetWeek, emptyWeek, describeWeek } from './js/hours.js';
import { stateFromText } from './js/import.js';
import { encodeState, decodeState } from './js/share.js';
import { tokens } from './js/highlight.js';
import { parseCoords } from './js/geo.js';
import { TYPE_GROUPS, typeLabel } from './js/types.js';
import { h } from '../page-inspector/js/ui.js';

const STORAGE_KEY = 'rww-local-business-schema';
const form = document.getElementById('lbs-form');
const $ = (id) => document.getElementById(id);

let state = emptyState();

// ---- Static parts of the form built from data ----

$('f-type').append(...TYPE_GROUPS.map((g) => h('optgroup', { label: g.label }, g.types.map(([value, label]) => h('option', { value }, label)))));

$('hours-body').append(...DAYS.map((day) => h('tr', { 'data-day': day },
  h('th', { scope: 'row' }, h('span', { class: 'day-long' }, day), h('span', { class: 'day-short', 'aria-hidden': 'true' }, day.slice(0, 3))),
  h('td', {}, h('input', { type: 'checkbox', name: `week.${day}.open`, 'aria-label': `Open on ${day}` })),
  h('td', {}, h('input', { type: 'time', name: `week.${day}.opens`, 'aria-label': `${day} opens` })),
  h('td', {}, h('input', { type: 'time', name: `week.${day}.closes`, 'aria-label': `${day} closes` })),
)));

// ---- State <-> form ----

const getPath = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => (o[k] ??= {}), obj);
  target[last] = value;
}

/** Fill a loaded state in with defaults, so an old save or a hand-edited share link can't break the form. */
function normalize(loaded) {
  const base = emptyState();
  return {
    ...base, ...loaded,
    address: { ...base.address, ...loaded?.address },
    geo: { ...base.geo, ...loaded?.geo },
    week: Object.fromEntries(DAYS.map((d) => [d, { ...base.week[d], ...loaded?.week?.[d] }])),
  };
}

function writeForm() {
  for (const el of form.elements) {
    if (!el.name) continue;
    const v = getPath(state, el.name);
    if (el.type === 'checkbox') el.checked = Boolean(v);
    else el.value = v ?? '';
  }
  syncHoursRows();
}

/** Time inputs on a closed day are disabled, so it's clear they don't count. */
function syncHoursRows() {
  for (const day of DAYS) {
    const open = state.week[day].open;
    for (const k of ['opens', 'closes']) form.elements[`week.${day}.${k}`].disabled = !open;
  }
}

form.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.name) return;
  // Pasting "38.83390, -104.82136" or a Maps link into either coordinate box fills both.
  if (el.name === 'geo.lat' || el.name === 'geo.lng') {
    const pair = /[,@=]/.test(el.value) ? parseCoords(el.value) : null;
    if (pair) {
      state.geo = pair;
      form.elements['geo.lat'].value = pair.lat;
      form.elements['geo.lng'].value = pair.lng;
      schedule();
      return;
    }
  }
  setPath(state, el.name, el.type === 'checkbox' ? el.checked : el.value);
  // Ticking a day open with no times yet copies the nearest open day's hours, or 8 to 5.
  if (/^week\.\w+\.open$/.test(el.name) && el.checked) {
    const day = el.name.split('.')[1];
    const d = state.week[day];
    if (!d.opens && !d.closes) {
      const from = DAYS.map((x) => state.week[x]).find((x) => x.open && x.opens && x.closes);
      Object.assign(d, { opens: from?.opens ?? '08:00', closes: from?.closes ?? '17:00' });
      form.elements[`week.${day}.opens`].value = d.opens;
      form.elements[`week.${day}.closes`].value = d.closes;
    }
  }
  if (el.name.startsWith('week.')) syncHoursRows();
  schedule();
});
form.addEventListener('submit', (e) => e.preventDefault());

// ---- Rendering, batched to one per frame ----

let frame = 0;
function schedule() {
  if (!frame) frame = requestAnimationFrame(() => { frame = 0; render(); });
  save();
}

let lastJson = '';
function render() {
  const doc = buildJsonLd(state);
  const tag = scriptTag(doc);
  if (tag !== lastJson) {
    lastJson = tag;
    const code = $('code');
    code.replaceChildren(...tokens(tag.replace(/^<script[^>]*>\n|\n<\/script>$/g, '')).map(([kind, text]) => (kind ? h('span', { class: `t-${kind}` }, text) : text)));
    code.prepend(h('span', { class: 't-tag' }, '<script type="application/ld+json">\n'));
    code.append(h('span', { class: 't-tag' }, '\n</script>'));
  }
  renderChecks();
  renderCard(doc);
}

const LEVEL_TEXT = { fix: 'Fix', check: 'Check', note: 'Note' };

function renderChecks() {
  const findings = checkState(state);
  const c = counts(findings);
  $('jump-counts').textContent = `${c.fix} fix, ${c.check} check`;
  $('check-counts').replaceChildren(
    ...Object.entries(c).map(([level, n]) => h('span', { class: `lbs-count ${level}${n ? '' : ' zero'}` }, `${n} ${LEVEL_TEXT[level].toLowerCase()}`)),
  );
  // Fields with a "fix" finding get aria-invalid, so screen readers announce them too.
  for (const el of form.elements) if (el.name) el.removeAttribute('aria-invalid');
  for (const f of findings) {
    if (f.level !== 'fix') continue;
    const el = fieldFor(f.field);
    el?.setAttribute('aria-invalid', 'true');
  }
  const order = { fix: 0, check: 1, note: 2 };
  $('findings').replaceChildren(...(findings.length
    ? findings.toSorted((a, b) => order[a.level] - order[b.level]).map((f) => h('li', { class: `finding ${f.level}` },
      h('span', { class: 'badge' }, LEVEL_TEXT[f.level]),
      h('div', {},
        h('p', {}, f.message),
        h('p', { class: 'lbs-meta' },
          f.source === 'Practice' && h('span', {}, 'Common practice'),
          f.href && h('a', { href: f.href, rel: 'noopener' }, f.href.includes('schema.org') ? 'schema.org' : 'Google\'s docs'),
          fieldFor(f.field) && h('button', { type: 'button', class: 'link-button', onclick: () => focusField(f.field) }, 'Go to field'),
          f.fix && h('button', { type: 'button', class: 'link-button', onclick: () => applyFix(f.fix) }, f.fix.label),
        ),
      ),
    ))
    : [h('li', { class: 'finding pass' }, h('span', { class: 'badge' }, 'OK'), h('p', {}, 'Nothing to fix.'))]));
}

function fieldFor(field) {
  if (field === 'hours') return form.elements['week.Monday.open'];
  if (field.startsWith('hours.')) {
    const day = field.split('.')[1];
    return state.week[day].opens ? form.elements[`week.${day}.closes`] : form.elements[`week.${day}.opens`];
  }
  return form.elements[field] ?? null;
}

function focusField(field) {
  const el = fieldFor(field);
  if (!el) return;
  el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  el.focus({ preventScroll: true });
}

function applyFix({ field, value }) {
  setPath(state, field, value);
  form.elements[field].value = value;
  schedule();
  focusField(field);
}

const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

function renderCard(doc) {
  const a = doc.address ?? {};
  const cityLine = [a.addressLocality, [a.addressRegion, a.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const hours = describeWeek(state.week);
  const area = [].concat(doc.areaServed ?? []).map((p) => (p['@type'] === 'GeoCircle'
    ? `Within ${state.radiusMiles} miles of the coordinates`
    : p.name ?? `ZIP ${p.postalCode}`));
  const row = (label, ...value) => h('div', { class: 'lbs-card-row' }, h('dt', {}, label), h('dd', {}, ...value));
  $('card').replaceChildren(
    h('p', { class: 'lbs-card-type' }, typeLabel(doc['@type'])),
    h('p', { class: 'lbs-card-name' }, doc.name || 'No business name yet'),
    doc.description && h('p', { class: 'muted' }, doc.description),
    h('dl', {},
      row('Address', a.streetAddress ? [a.streetAddress, h('br'), cityLine] : cityLine || h('span', { class: 'muted' }, 'none')),
      doc.telephone && row('Phone', doc.telephone),
      doc.url && row('Website', hostOf(doc.url)),
      row('Hours', hours.length ? h('ul', {}, hours.map((l) => h('li', {}, l))) : h('span', { class: 'muted' }, 'none')),
      area.length && row('Serves', h('ul', { class: 'lbs-chips' }, area.map((l) => h('li', {}, l)))),
      doc.sameAs && row('Also on', h('ul', { class: 'lbs-chips' }, doc.sameAs.map((u) => h('li', {}, hostOf(u))))),
      doc.geo && row('Coordinates', `${state.geo.lat}, ${state.geo.lng}`),
    ),
  );
}

// ---- Saving in this browser ----

// Saves after the visitor stops typing for a moment. Loading a state doesn't say "Saved",
// so the message under the toolbar always describes the last thing the visitor did.
let saveTimer = 0;
function save({ quiet = false } = {}) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (!quiet) $('saved').textContent = 'Saved on this device';
    } catch {
      $('saved').textContent = 'Could not save on this device (private window?)';
    }
  }, 400);
}

function load(next, message = '') {
  state = normalize(next);
  writeForm();
  lastJson = '';
  render();
  save({ quiet: true });
  if (message) $('saved').textContent = message;
}

// ---- Toolbar ----

const EXAMPLE = {
  type: 'RoofingContractor',
  name: 'Example Peak Roofing',
  description: 'Roof repair and replacement for homes in the Pikes Peak region.',
  url: 'https://peak-roofing.example/',
  telephone: '719-555-0100',
  priceRange: '$$',
  address: { street: '', locality: 'Colorado Springs', region: 'CO', postalCode: '80903', country: 'US' },
  geo: { lat: '38.8339', lng: '-104.82136' },
  week: presetWeek('07:00', '17:00', DAYS.slice(0, 5)),
  places: 'Colorado Springs\nMonument\nFountain\n80921',
  sameAs: 'https://www.facebook.com/example-peak-roofing\nhttps://peak-roofing.example/about/',
};

$('load-example').addEventListener('click', () => load(structuredClone(EXAMPLE), 'Example loaded. It has a few problems on purpose.'));
$('clear-form').addEventListener('click', () => {
  if (!confirm('Clear every field? This also removes the copy saved on this device.')) return;
  localStorage.removeItem(STORAGE_KEY);
  load(emptyState(), 'Cleared');
});

document.querySelector('.lbs-presets').addEventListener('click', (e) => {
  const preset = e.target.closest('[data-preset]')?.dataset.preset;
  if (!preset) return;
  if (preset === 'weekdays') state.week = presetWeek('08:00', '17:00', DAYS.slice(0, 5));
  if (preset === 'always') state.week = presetWeek('00:00', '23:59');
  if (preset === 'none') state.week = emptyWeek();
  if (preset === 'copy') {
    const { opens, closes } = state.week.Monday;
    if (!opens || !closes) { $('saved').textContent = 'Set Monday\'s hours first'; return; }
    for (const d of DAYS) if (state.week[d].open) Object.assign(state.week[d], { opens, closes });
  }
  writeForm();
  schedule();
});

// ---- Copy buttons ----

async function copy(text, button) {
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Copy failed: select the code and copy it';
  }
  setTimeout(() => { button.textContent = label; }, 1600);
}
$('copy-tag').addEventListener('click', (e) => copy(scriptTag(buildJsonLd(state)), e.currentTarget));
$('copy-json').addEventListener('click', (e) => copy(stringify(buildJsonLd(state)), e.currentTarget));
$('copy-link').addEventListener('click', async (e) => {
  // Read currentTarget before the await: the browser clears it once the event finishes dispatching.
  const button = e.currentTarget;
  copy(`${location.origin}${location.pathname}#${await encodeState(state)}`, button);
});

// ---- Tabs (arrow keys move between them, per the ARIA tabs pattern) ----

const tabs = [...document.querySelectorAll('[role=tab]')];
function selectTab(tab) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !on;
  }
}
for (const t of tabs) {
  t.addEventListener('click', () => selectTab(t));
  t.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const next = tabs[(tabs.indexOf(t) + step + tabs.length) % tabs.length];
    selectTab(next);
    next.focus();
  });
}

// ---- Import dialog ----

const dialog = $('import-dialog');
$('open-import').addEventListener('click', () => {
  $('import-status').textContent = '';
  dialog.showModal();
});
$('import-form').addEventListener('submit', (e) => {
  if (e.submitter?.value !== 'load') return;
  const result = stateFromText($('import-text').value);
  if (!result.found) {
    e.preventDefault(); // keep the dialog open to show why
    const err = result.errors[0];
    $('import-status').dataset.kind = 'error';
    $('import-status').textContent = err
      ? `That isn't valid JSON${err.line ? ` (line ${err.line})` : ''}: ${err.message}`
      : 'No local business type found in that markup.';
    return;
  }
  const left = [...result.notCarried, ...result.skipped];
  load(result.state, `Loaded ${result.found}.${left.length ? ` Not carried over: ${left.join('; ')}.` : ''}`);
});

// ---- Start: a share link wins, then this device's save, then a blank form ----

async function start() {
  const shared = await decodeState(location.hash);
  if (shared) {
    history.replaceState(null, '', location.pathname); // so a reload uses the saved copy, not the old link
    load(shared, 'Loaded from a share link');
    return;
  }
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { /* corrupt save: start blank */ }
  load(saved ?? emptyState());
  $('saved').textContent = saved ? 'Restored from this device' : '';
}
start();
