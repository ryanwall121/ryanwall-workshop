// Tag explainers: each "Built with" tag on a card becomes a button that opens a short note on
// what that technology is and what the tool uses it for. Built on the Popover API, so Esc,
// clicking away and focus return come from the browser. CSS anchor positioning places the note
// above its tag; browsers without it get the small positioning fallback at the bottom.
// Tags with no note stay plain text.

export const NOTES = {
  'Cloudflare Worker': 'A small program that runs on Cloudflare\'s servers, close to the visitor. Browsers aren\'t allowed to read other sites\' HTML, so Page Inspector asks its Worker to fetch the page. All the analysis still happens in your browser.',
  'DOMParser': 'A browser built-in that turns raw HTML into a page structure the code can search. No scripts on the inspected page run and no images load.',
  'IndexedDB': 'A database inside your browser. Page Inspector keeps each run there, so checking the same URL again shows what changed. None of it leaves your computer.',
  'Canvas text metrics': 'Measures text in real pixels. Google cuts titles and descriptions by pixel width, not character count, so the snippet preview measures them the same way.',
  'SVG map': 'The map is drawn as vector shapes, so it stays sharp at any zoom, and each county or zip is an element the code can color and click.',
  'Open data': 'Public data from the Census Bureau, BLS, HUD and Redfin instead of a paid feed. The map page lists every source.',
  'Vite': 'A build tool. It runs a dev server with live reload, then builds the docs site and the library files other sites load, minified and measured.',
  'Custom elements': 'The browser\'s own way to define a new HTML tag, like <rw-accordion>. Each one upgrades markup already on the page, so it works in any site or CMS.',
  'WordPress block': 'The accordion is also a block for the WordPress editor. It saves the same markup and runs the same JavaScript file as the docs site.',
};

let uid = 0;

export function startTips(root = document) {
  if (!('popover' in HTMLElement.prototype)) return; // old browser: tags stay plain text
  const anchored = CSS.supports?.('position-area: top') ?? false;
  for (const li of root.querySelectorAll('.card .tags li')) {
    const label = li.textContent.trim();
    const note = NOTES[label];
    if (!note) continue;
    const id = `tip-${++uid}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tag-btn';
    btn.textContent = label;
    btn.setAttribute('popovertarget', id);
    const tip = document.createElement('div');
    tip.id = id;
    tip.className = 'tip';
    tip.popover = 'auto';
    tip.setAttribute('role', 'note');
    const b = document.createElement('strong');
    b.textContent = label;
    tip.append(b, ' ', note);
    // Inline styles in HTML would break the CSP; CSSOM writes are fine.
    btn.style.setProperty('anchor-name', `--${id}`);
    tip.style.setProperty('position-anchor', `--${id}`);
    li.replaceChildren(btn, tip);
    li.classList.add('has-tip');
    if (!anchored) follow(tip, btn);
  }
}

/**
 * Without anchor positioning the note is placed once, in fixed coordinates, so it has to be
 * placed again whenever the tag moves: while the page scrolls (also the smooth scroll that a
 * click can start) and when the window changes size. Found by the Firefox run of the e2e test.
 */
function follow(tip, btn) {
  const again = () => place(tip, btn);
  tip.addEventListener('toggle', (e) => {
    if (e.newState === 'open') {
      again();
      addEventListener('scroll', again, { passive: true, capture: true });
      addEventListener('resize', again, { passive: true });
    } else {
      removeEventListener('scroll', again, { capture: true });
      removeEventListener('resize', again);
    }
  });
}

/** Fallback for browsers without anchor positioning: above the tag if it fits, else below. */
function place(tip, btn) {
  const b = btn.getBoundingClientRect();
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(8, Math.min(b.left, innerWidth - w - 8)) + 'px';
  tip.style.top = (b.top - h - 8 > 0 ? b.top - h - 8 : b.bottom + 8) + 'px';
}
