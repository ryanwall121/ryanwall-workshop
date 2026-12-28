// The start screen's choices: setup fields that systems add (company, dev, daily quarter) and
// the switch for every system. Choices are kept in this browser when it allows it.
import { FEATURES } from '../engine/features.js';
import { el } from './dom.js';

const KEY = 'just-one-more-script';

/** Setup fields. Each: id, legend, feature (shown only when that system is on), options. */
export const SETUP_FIELDS = [];

export function loadChoices() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
}
export function saveChoices(c) {
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* private mode: fine */ }
}

export function drawSetup(fieldsRoot, systemsRoot, choices) {
  const features = { ...Object.fromEntries(Object.entries(FEATURES).map(([k, v]) => [k, v.on])), ...(choices.features || {}) };
  fieldsRoot.replaceChildren();
  for (const f of SETUP_FIELDS) {
    if (f.feature && !features[f.feature]) continue;
    const fs = el('fieldset', 'choice');
    fs.append(el('legend', null, f.legend));
    const pick = choices[f.id] ?? f.options[0].value;
    for (const o of f.options) {
      const label = el('label', 'option');
      const input = /** @type {HTMLInputElement} */ (el('input'));
      input.type = f.type || 'radio';
      input.name = f.id;
      input.value = o.value;
      input.checked = f.type === 'checkbox' ? !!choices[f.id] : pick === o.value;
      label.append(input, el('b', null, o.label));
      if (o.note) label.append(el('span', 'muted', o.note));
      fs.append(label);
    }
    fieldsRoot.append(fs);
  }
  systemsRoot.replaceChildren();
  for (const [k, v] of Object.entries(FEATURES)) {
    const label = el('label', 'option');
    const input = /** @type {HTMLInputElement} */ (el('input'));
    input.type = 'checkbox';
    input.name = `feature-${k}`;
    input.checked = features[k];
    label.append(input, el('b', null, `${v.label} (phase ${v.phase})`), el('span', 'muted', v.note));
    systemsRoot.append(label);
  }
}

/** Reads the form back into choices. */
export function readSetup(form) {
  const data = new FormData(form);
  const c = { features: {} };
  for (const k of Object.keys(FEATURES)) c.features[k] = data.get(`feature-${k}`) === 'on';
  for (const f of SETUP_FIELDS) c[f.id] = f.type === 'checkbox' ? data.get(f.id) === f.options[0].value : data.get(f.id) ?? undefined;
  return c;
}
