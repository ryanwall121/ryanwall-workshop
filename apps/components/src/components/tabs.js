// <rw-tabs>: one panel of content at a time, picked from a row of tabs.
// Follows the WAI-ARIA Authoring Practices tabs pattern with automatic activation:
// https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
//
// Markup it expects:
//   <rw-tabs label="Pricing plans">
//     <div data-tabs-list>
//       <button type="button">Monthly</button>
//       <button type="button">Yearly</button>
//     </div>
//     <div data-tabs-panel>Monthly content</div>
//     <div data-tabs-panel>Yearly content</div>
//   </rw-tabs>
// The component adds every role, id and aria attribute. Tabs and panels pair up by order.
//
// Options:
//   label     Accessible name for the tab list. Required unless the list has aria-labelledby.
//   selected  Index of the tab that starts selected (default 0).
//
// Keyboard: Tab moves into the list (to the selected tab) and out again to the panel.
// Left/Right move between tabs and show that tab's panel. Home/End go to the first/last tab.
import { ensureId } from './ids.js';
import { nextIndex } from './keys.js';

export class RwTabs extends HTMLElement {
  connectedCallback() {
    if (this.tabs) return;
    const list = /** @type {HTMLElement | null} */ (this.querySelector(':scope > [data-tabs-list]'));
    if (!list) return;
    this.tabs = /** @type {HTMLButtonElement[]} */ ([...list.querySelectorAll(':scope > button')]);
    this.panels = /** @type {HTMLElement[]} */ ([...this.querySelectorAll(':scope > [data-tabs-panel]')]);

    list.setAttribute('role', 'tablist');
    if (this.hasAttribute('label') && !list.hasAttribute('aria-labelledby')) {
      list.setAttribute('aria-label', this.getAttribute('label'));
    }

    this.tabs.forEach((tab, i) => {
      const panel = this.panels[i];
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      if (!panel) return;
      tab.setAttribute('aria-controls', ensureId(panel, 'rw-tabpanel'));
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', ensureId(tab, 'rw-tab'));
      // A panel that's only text has nothing to Tab to. tabindex="0" lets keyboard users land on it,
      // which is what the APG pattern asks for so the next Tab after the tab list goes somewhere useful.
      panel.tabIndex = 0;
    });

    const start = Math.min(Math.max(Number(this.getAttribute('selected')) || 0, 0), this.tabs.length - 1);
    this.select(start, { focus: false });

    list.addEventListener('click', (e) => {
      const i = this.tabs.indexOf(/** @type {HTMLButtonElement} */ (/** @type {Element} */ (e.target).closest('[role="tab"]')));
      if (i >= 0) this.select(i);
    });
    list.addEventListener('keydown', (e) => {
      // In right-to-left languages the row is mirrored, so the arrow keys swap meaning.
      const rtl = getComputedStyle(this).direction === 'rtl';
      const keys = rtl ? { prev: 'ArrowRight', next: 'ArrowLeft' } : { prev: 'ArrowLeft', next: 'ArrowRight' };
      const i = nextIndex(e.key, this.tabs.indexOf(/** @type {HTMLButtonElement} */ (e.target)), this.tabs.length, keys);
      if (i === null) return;
      e.preventDefault();
      this.select(i);
    });
  }

  /** Show tab i's panel. Only the selected tab is in the Tab order ("roving tabindex"). */
  select(i, { focus = true } = {}) {
    this.tabs.forEach((tab, j) => {
      const on = i === j;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      if (this.panels[j]) this.panels[j].hidden = !on;
    });
    if (focus) this.tabs[i].focus();
    this.dispatchEvent(new CustomEvent('rw-select', { bubbles: true, detail: { index: i, tab: this.tabs[i] } }));
  }
}

if (!customElements.get('rw-tabs')) customElements.define('rw-tabs', RwTabs);
