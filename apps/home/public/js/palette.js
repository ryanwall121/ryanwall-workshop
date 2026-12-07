// Command palette: Ctrl+K / Cmd+K (or "/") opens a search over everything on the page.
// Built on <dialog> so focus trapping, Esc and the backdrop come from the browser.
// The list follows the ARIA combobox pattern: focus stays in the input and
// aria-activedescendant points at the highlighted option.
import { search, highlight } from './fuzzy.js';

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
  for (const el of doc.querySelectorAll('[data-palette-action]')) {
    if (el.hidden && el.tagName === 'BUTTON') continue; // a feature that didn't start has no command
    // Links navigate; buttons get clicked, so the palette runs the exact same code as the button.
    cmds.push({ group: 'Do', label: el.dataset.paletteAction, keywords: el.dataset.keywords || '', href: el.getAttribute('href'), button: el.tagName === 'BUTTON' ? el : null });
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
    if (cmd.button) {
      cmd.button.click();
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
