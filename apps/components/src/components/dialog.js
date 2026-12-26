// <rw-dialog>: a modal dialog built on the browser's own <dialog> element.
// https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
//
// Markup it expects:
//   <rw-dialog>
//     <button type="button" data-dialog-open>Get a quote</button>
//     <dialog>
//       <h2>Get a quote</h2>
//       ...content...
//       <button type="button" data-dialog-close>Close</button>
//     </dialog>
//   </rw-dialog>
//
// What the browser already does with showModal(), so this file doesn't have to:
//   - Everything outside the dialog becomes inert: no clicking, tabbing or screen reader browsing out.
//   - Escape closes it.
//   - It sits in the "top layer", above any z-index on the page.
// What this component adds:
//   - Opens from the trigger button and closes from any [data-dialog-close] button.
//   - Names the dialog after its first heading (aria-labelledby) so screen readers announce it.
//   - Clicking the dark backdrop closes it.
//   - Focus goes back to the button that opened it.
//   - The page behind stops scrolling while it's open.
import { ensureId } from './ids.js';

export class RwDialog extends HTMLElement {
  connectedCallback() {
    if (this.dialog) return;
    /** @type {HTMLDialogElement | null} */
    this.dialog = this.querySelector(':scope > dialog');
    if (!this.dialog) return;
    const heading = this.dialog.querySelector('h1, h2, h3, h4, h5, h6');
    if (heading && !this.dialog.hasAttribute('aria-labelledby') && !this.dialog.hasAttribute('aria-label')) {
      this.dialog.setAttribute('aria-labelledby', ensureId(heading, 'rw-dialog-title'));
    }

    this.addEventListener('click', (e) => {
      const target = /** @type {Element} */ (e.target);
      const opener = /** @type {HTMLElement | null} */ (target.closest('[data-dialog-open]'));
      if (opener) this.open(opener);
      else if (target.closest('[data-dialog-close]')) this.close();
      // A click on the backdrop lands on the <dialog> element itself, outside its content box.
      else if (e.target === this.dialog && this.clickedOutside(e)) this.close();
    });
    // Fires however it closed: a close button, Escape, the backdrop, or a <form method="dialog">.
    this.dialog.addEventListener('close', () => this.restore());
  }

  /** @param {Element | null} [trigger] where focus goes back to on close */
  open(trigger = document.activeElement) {
    if (this.dialog.open) return;
    /** @type {HTMLElement | null} */
    this.trigger = /** @type {HTMLElement | null} */ (trigger);
    document.documentElement.classList.add('rw-dialog-open');
    this.dialog.showModal();
  }

  close() {
    if (this.dialog.open) this.dialog.close();
  }

  restore() {
    document.documentElement.classList.remove('rw-dialog-open');
    // Newer browsers already return focus here. Doing it ourselves covers the ones that don't.
    if (this.trigger?.isConnected) this.trigger.focus();
  }

  clickedOutside(e) {
    // A keyboard "click" (Enter on a button inside) reports 0,0; only real pointer clicks count.
    if (e.detail === 0) return false;
    const r = this.dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  }
}

if (!customElements.get('rw-dialog')) customElements.define('rw-dialog', RwDialog);
