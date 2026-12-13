// Sticky header on the root domain: it stays at the top as you scroll, and shrinks a little once
// the first screen is out of view. Subdomain sites use the same header without data-sticky, so
// this file does nothing there.
//
// Why an IntersectionObserver and not a scroll listener: the browser tells us when the marker
// leaves the viewport, so nothing runs on every scroll frame.
//
// Why the header's total height never changes: the compact style trades the height it loses for
// the same amount of bottom margin (see styles.css). Content below never moves, so shrinking
// can't cause a layout shift or flip back and forth at the threshold.

/**
 * Start the shrink-on-scroll behavior.
 * @param {HTMLElement | null} header  The sticky header. Defaults to the first .site-header[data-sticky].
 * @param {Element | null} after       Shrink once this element's bottom passes under the header.
 *                                     Defaults to the selector in the header's data-compact-after,
 *                                     or a marker 160px down the page.
 * @returns {() => void} stop function, for tests
 */
export function startHeader(header = document.querySelector('.site-header[data-sticky]'), after) {
  if (!header || header.dataset.headerStarted) return () => {};
  header.dataset.headerStarted = '';

  let target = after ?? (header.dataset.compactAfter ? document.querySelector(header.dataset.compactAfter) : null);
  let marker = null;
  if (!target) {
    marker = document.createElement('div');
    marker.className = 'header-marker';
    marker.setAttribute('aria-hidden', 'true');
    document.body.prepend(marker);
    target = marker;
  }

  // Shrink when the target is fully above the bottom edge of the full-size header.
  const io = new IntersectionObserver(([entry]) => {
    header.classList.toggle('is-compact', !entry.isIntersecting);
  }, { rootMargin: `-${header.offsetHeight}px 0px 0px 0px` });
  io.observe(target);

  return () => { io.disconnect(); marker?.remove(); delete header.dataset.headerStarted; header.classList.remove('is-compact'); };
}

/**
 * The phone menu is a native popover, so it opens and closes without this file. Two touches here:
 * it opens just under the header (whose height changes when it shrinks), and it closes after a
 * link to a spot on this same page, which would otherwise scroll the page behind an open menu.
 */
export function startMenu(menu = document.getElementById('site-menu'), header = menu?.closest('.site-header')) {
  if (!menu?.showPopover || !header) return;
  menu.addEventListener('beforetoggle', (e) => {
    if (e.newState === 'open') menu.style.setProperty('--menu-top', `${Math.max(8, header.getBoundingClientRect().bottom + 6)}px`);
  });
  menu.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (a && a.hash && a.pathname === location.pathname) menu.hidePopover();
  });
}

// Pages load this file with a plain <script type="module">, so start on load.
// The home page imports it from main.js instead; the guard above keeps it to one start.
startHeader();
startMenu();
