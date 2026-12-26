// <rw-accordion>: a set of headings that each show or hide a section of content.
// Follows the WAI-ARIA Authoring Practices accordion pattern:
// https://www.w3.org/WAI/ARIA/apg/patterns/accordion/
//
// Markup it expects (no ids needed, the component adds them):
//   <rw-accordion>
//     <h3><button type="button" aria-expanded="false">Question</button></h3>
//     <div hidden>Answer</div>
//     ...more heading + panel pairs
//   </rw-accordion>
//
// Options (attributes on <rw-accordion>):
//   single  Opening one section closes the others.
//
// Why a button inside a heading: the heading keeps the page outline (screen reader users jump
// by heading), and the button is what makes it keyboard and screen reader operable for free.
import { ensureId } from './ids.js';
import { nextIndex } from './keys.js';

// Above this many sections, panels stop being landmark regions. Six or fewer is the APG advice;
// more than that and the landmarks list fills with noise.
const MAX_REGIONS = 6;

export class RwAccordion extends HTMLElement {
  connectedCallback() {
    // connectedCallback runs again if the element is moved in the DOM; only wire up once.
    if (this.buttons) return;
    this.buttons = /** @type {HTMLButtonElement[]} */ ([...this.querySelectorAll(':scope > :is(h2, h3, h4, h5, h6) > button')]);
    const useRegions = this.buttons.length <= MAX_REGIONS;

    for (const button of this.buttons) {
      const panel = button.parentElement.nextElementSibling;
      if (!panel) continue;
      button.type = 'button';
      button.setAttribute('aria-controls', ensureId(panel, 'rw-acc-panel'));
      if (useRegions) {
        panel.setAttribute('role', 'region');
        panel.setAttribute('aria-labelledby', ensureId(button, 'rw-acc-btn'));
      }
      // The markup decides what starts open: aria-expanded="true" means open.
      this.setOpen(button, button.getAttribute('aria-expanded') === 'true');
      // Browser find (Ctrl+F) can search closed panels. When it finds a match in one,
      // the browser fires beforematch and we open that section so the match is visible.
      panel.addEventListener('beforematch', () => this.toggle(button, true));
    }

    this.addEventListener('click', this);
    this.addEventListener('keydown', this);
  }

  // One listener object for both events keeps add/remove simple.
  handleEvent(event) {
    const button = /** @type {Element} */ (event.target).closest('button');
    if (!this.buttons.includes(button)) return;
    if (event.type === 'click') {
      this.toggle(button, button.getAttribute('aria-expanded') !== 'true');
    } else if (event.type === 'keydown') {
      // Enter and Space already work because it's a real button. Arrows, Home and End are the
      // optional extras from the APG pattern: move between headings without tabbing through content.
      const i = nextIndex(event.key, this.buttons.indexOf(button), this.buttons.length, { prev: 'ArrowUp', next: 'ArrowDown' });
      if (i === null) return;
      event.preventDefault(); // stop the page from scrolling
      this.buttons[i].focus();
    }
  }

  /** Open or close one section. Fires a "rw-toggle" event so a page can react (analytics, URL hash). */
  toggle(button, open) {
    if (open && this.hasAttribute('single')) {
      for (const other of this.buttons) if (other !== button) this.setOpen(other, false);
    }
    this.setOpen(button, open);
    this.dispatchEvent(new CustomEvent('rw-toggle', { bubbles: true, detail: { button, open } }));
  }

  setOpen(button, open) {
    button.setAttribute('aria-expanded', String(open));
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    if (!panel) return;
    // "until-found" keeps a closed panel searchable with Ctrl+F in browsers that support it.
    // Browsers that don't treat any hidden value as plain hidden, so nothing breaks there.
    if (open) panel.removeAttribute('hidden');
    else panel.setAttribute('hidden', 'until-found');
  }
}

if (!customElements.get('rw-accordion')) customElements.define('rw-accordion', RwAccordion);
