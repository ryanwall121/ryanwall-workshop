// "How it's built" on each tool card. The card grows into a dialog with the build notes, then
// shrinks back into its spot when closed. The motion is the View Transitions API: the browser
// snapshots the page, we swap card for dialog, and it animates the one shape into the other
// because both carry the same view-transition-name. Without that API (or with reduced motion)
// the dialog just opens. <dialog> gives focus trapping, Esc and focus return for free.

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const morph = (update) => (document.startViewTransition && !reduce.matches ? document.startViewTransition(update) : (update(), null));
const NAME = 'tool-card';

export function startDetails(dialog) {
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const sheet = dialog.querySelector('.sheet');
  const body = dialog.querySelector('[data-sheet-body]');
  const title = dialog.querySelector('#sheet-title');
  const kicker = dialog.querySelector('[data-sheet-kicker]');
  const open = dialog.querySelector('[data-sheet-open]');
  let card = null;

  function show(from) {
    card = from;
    const link = card.querySelector('.card-link');
    kicker.textContent = card.querySelector('.card-kicker')?.textContent || '';
    title.textContent = card.querySelector('h3').textContent;
    const intro = document.createElement('p');
    intro.textContent = card.querySelector('.card-main > p:not(.card-kicker)')?.textContent || '';
    body.replaceChildren(intro, card.querySelector('template.card-notes').content.cloneNode(true));
    open.href = link.href;
    open.textContent = `Open ${title.textContent}`;
    card.style.viewTransitionName = NAME;
    morph(() => {
      card.style.viewTransitionName = '';
      sheet.style.viewTransitionName = NAME;
      dialog.showModal();
      title.focus();
    })?.finished.finally(() => { sheet.style.viewTransitionName = ''; });
  }

  function hide() {
    if (!dialog.open) return;
    const from = card;
    sheet.style.viewTransitionName = NAME;
    morph(() => {
      sheet.style.viewTransitionName = '';
      dialog.close(); // focus goes back to the button that opened it
      if (from) from.style.viewTransitionName = NAME;
    })?.finished.finally(() => { if (from) from.style.viewTransitionName = ''; });
    if (from && (!document.startViewTransition || reduce.matches)) from.style.viewTransitionName = '';
  }

  for (const c of document.querySelectorAll('.card')) {
    const btn = c.querySelector('[data-details]');
    if (!btn || !c.querySelector('template.card-notes')) continue;
    btn.addEventListener('click', () => show(c));
    btn.hidden = false;
  }
  dialog.querySelector('[data-sheet-close]').addEventListener('click', hide);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); hide(); }); // Esc: animate instead of snapping shut
  dialog.addEventListener('click', (e) => { if (e.target === dialog) hide(); });
}
