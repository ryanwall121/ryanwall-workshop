// Command palette: Ctrl+K / Cmd+K (or "/") opens a search over everything on the page.
// Built on <dialog> so focus trapping, Esc and the backdrop come from the browser.
// The list follows the ARIA combobox pattern: focus stays in the input and
// aria-activedescendant points at the highlighted option.
import { search, highlight } from './fuzzy.js';

// Actions other modules add (switch theme, X-ray, copy link...). Each source is a function, so
// labels can follow the current state ("Switch to dark theme" vs "Switch to light theme").
const sources = [];
export function addCommands(fn) { sources.push(fn); }

const RECENT_KEY = 'palette-recent';
const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; } };
const keyOf = (cmd) => cmd.id || cmd.label; // actions whose label flips ("Switch to dark/light theme") keep one id
function remember(cmd) {
  const k = keyOf(cmd);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([k, ...readRecent().filter((l) => l !== k)].slice(0, 3))); } catch { /* not saved */ }
}

/**
 * With an empty search, the last few commands you ran come first, marked "Recent".
 * Results are the fuzzy search's { item, indices } objects; recent holds ids (or labels), newest first.
 */
export function withRecent(results, recent) {
  const picked = [];
  for (const k of recent) {
    const hit = results.find((r) => keyOf(r.item) === k);
    if (hit) picked.push({ ...hit, item: { ...hit.item, group: 'Recent' } });
  }
  const used = new Set(picked.map((r) => keyOf(r.item)));
  return [...picked, ...results.filter((r) => !used.has(keyOf(r.item)))];
}

/** A short message at the bottom of the screen, read out by screen readers (role="status"). */
export function toast(message) {
  let box = document.getElementById('toast');
  if (!box) {
    box = document.createElement('p');
    box.id = 'toast';
    box.className = 'toast';
    box.setAttribute('role', 'status');
    document.body.append(box);
  }
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => box.classList.remove('show'), 2200);
}

/** Collect commands from the page itself, so a new project card shows up here with no extra work. */
export function collectCommands(doc = document) {
  const cmds = [];
  for (const a of doc.querySelectorAll('[data-palette-section]')) {
    cmds.push({ group: 'Go to', label: a.dataset.paletteSection, keywords: a.dataset.keywords || '', href: a.getAttribute('href') });
  }
  for (const card of doc.querySelectorAll('#project-grid > .card, #re-grid > .card')) {
    const link = card.querySelector('.card-link');
    const tags = [...card.querySelectorAll('.tags li')].map((li) => li.textContent).join(' ');
    cmds.push({ group: 'Open', label: card.querySelector('h3').textContent.trim(), keywords: `tool ${tags} ${card.querySelector('p')?.textContent || ''}`, href: link.href });
  }
  for (const a of doc.querySelectorAll('[data-palette-action]')) {
    cmds.push({ group: 'Do', label: a.dataset.paletteAction, keywords: a.dataset.keywords || '', href: a.href });
  }
  for (const fn of sources) {
    try { cmds.push(...fn().map((c) => ({ group: 'Do', keywords: '', href: '', ...c }))); } catch { /* one bad source shouldn't empty the palette */ }
  }
  return cmds;
}

export function startPalette(dialog, trigger) {
  if (!dialog || typeof dialog.showModal !== 'function') { trigger?.remove(); return; }
  const input = dialog.querySelector('input');
  const list = dialog.querySelector('[role="listbox"]');
  const status = dialog.querySelector('[data-status]');
  let commands = [], results = [], active = 0;

  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  for (const k of document.querySelectorAll('[data-mod-key]')) k.textContent = isMac ? '⌘' : 'Ctrl';

  function render() {
    results = search(commands, input.value, (c) => c.label, (c) => `${c.group} ${c.keywords}`);
    if (!input.value.trim()) results = withRecent(results, readRecent());
    active = Math.min(active, Math.max(0, results.length - 1));
    list.replaceChildren(...results.map(({ item, indices }, i) => {
      const li = document.createElement('li');
      li.id = `cmd-${i}`;
      li.role = 'option';
      li.setAttribute('aria-selected', String(i === active));
      const group = document.createElement('span');
      group.className = 'cmd-group';
      group.textContent = item.group;
      const label = document.createElement('span');
      label.className = 'cmd-label';
      for (const run of highlight(item.label, indices)) {
        if (run.hit) { const m = document.createElement('mark'); m.textContent = run.text; label.append(m); }
        else label.append(run.text);
      }
      li.append(group, label);
      li.addEventListener('click', () => run(item));
      li.addEventListener('pointermove', () => { if (active !== i) { active = i; mark(); } });
      return li;
    }));
    input.setAttribute('aria-activedescendant', results.length ? `cmd-${active}` : '');
    status.textContent = results.length ? `${results.length} result${results.length === 1 ? '' : 's'}` : 'Nothing matches. The bench is not that big yet.';
  }

  function mark() {
    list.querySelectorAll('[role="option"]').forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
    input.setAttribute('aria-activedescendant', results.length ? `cmd-${active}` : '');
    list.children[active]?.scrollIntoView({ block: 'nearest' });
  }

  function run(cmd) {
    dialog.close();
    remember(cmd);
    if (cmd.run) {
      cmd.run();
    } else if (cmd.href.startsWith('#')) {
      const target = document.querySelector(cmd.href);
      history.pushState(null, '', cmd.href);
      target?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      target?.focus({ preventScroll: true });
    } else {
      location.href = cmd.href;
    }
  }

  function open() {
    if (dialog.open) return;
    commands = collectCommands();
    input.value = '';
    active = 0;
    render();
    dialog.showModal();
    input.focus();
  }

  input.addEventListener('input', () => { active = 0; render(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!results.length) return;
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
      mark();
    } else if (e.key === 'Enter' && results[active]) {
      e.preventDefault();
      run(results[active].item);
    }
  });
  // Click on the backdrop (the dialog element itself, outside its inner box) closes it.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  // No 'close' handler for focus: <dialog> already returns focus to whatever had it before
  // opening. Forcing it onto the trigger was wrong after Ctrl+K (see FIXLOG).
  trigger?.addEventListener('click', open);

  document.addEventListener('keydown', (e) => {
    const typing = e.target.closest?.('input, textarea, select, [contenteditable="true"]');
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); open(); }
    else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); open(); }
  });
  trigger?.removeAttribute('hidden');
}
