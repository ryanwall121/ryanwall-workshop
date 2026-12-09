# Fix log: Component Library

What broke while building this, how it was found, and how it was fixed. Newest first.

### 2026-12-09: Tabs page jumped when the script loaded
- **Found by:** Lighthouse. Cumulative Layout Shift of 0.028 on `/tabs/`, every other page 0.
- **Cause:** Before the script ran, all three tab panels showed, stacked. The script then hid two of them and the page below moved up. The tab row was also styled by `role="tab"`, which the script adds, so the buttons changed size on upgrade too.
- **Fix:** CSS styles tabs by the `data-tabs-*` attributes already in the HTML, and `rw-tabs:not(:defined)` hides every panel but the first until the element is registered. The accordion got the same treatment: its panels are styled by position (the element after each heading) instead of a class the script added. CLS is 0 on every page now.

### 2026-12-09: Headings skipped a level on every component page
- **Found by:** Lighthouse's heading order audit on `/cta-card/` (accessibility score 0.94, under the 0.95 bar).
- **Cause:** Each page went from the `<h1>` straight into the demo, whose cards and accordion questions are `<h3>`.
- **Fix:** The "Live demo" label is now an `<h2>`. It was a `<p>` hidden from screen readers, which also meant screen reader users had no heading to jump to the demo with.

### 2026-12-09: Closed accordion panels left a gap
- **Found by:** Looking at the first screenshot. Each closed section was about 16px taller than it should be.
- **Cause:** `hidden="until-found"` hides content with `content-visibility: hidden` instead of `display: none`, so the panel's box and its padding stay on the page. Plain `hidden` removes the box.
- **Fix:** Closed panels drop their padding.
- **Lesson:** `until-found` is a different kind of hidden. It's worth it (Ctrl+F finds closed answers), but it isn't a drop-in swap.

### 2026-12-09: Dialog test said focus "escaped" the modal
- **Symptom:** The keyboard test tabbed 12 times through the open dialog and failed when focus landed on `<body>`.
- **Not a bug in the dialog.** Past the last control, Chrome moves focus out to the browser's own toolbar and address bar, then back into the dialog. From the page that looks like `<body>` being focused. `showModal()` makes the page inert, not the browser, which is the intended behavior: a keyboard user can always reach the address bar.
- **Fix:** The test now fails only if focus lands on a page element outside the dialog, and checks that focus comes back into the dialog after the trip through the browser UI.

### 2026-12-09: Mistakes in the tests themselves
- The dialog test checked that the page's scroll lock was removed right after pressing Escape and failed. The `close` event is queued, not fired synchronously, so the cleanup ran a moment later. The test waits for it now.
- The WordPress markup test first swapped the docs page's HTML out in place. That kept the old page's custom element registry, so the library file it loaded never registered and the test was really testing the docs bundle. It now loads a clean stand-in page with only the block's saved HTML and the plugin's `view.js`.
- The CTA card test read the URL the instant after a click, before the hash change landed. It waits for the URL now.

### 2026-12-09: Library build split shared code into extra files
- **Found by:** Reading the first build output. `accordion.js` imported `ids-[hash].js` and `keys-[hash].js`.
- **Why it matters:** The WordPress block loads exactly one file, and anyone copying `/lib/accordion.js` would get a broken import.
- **Fix:** `build/build.mjs` runs one Vite library build per file, so each comes out self-contained. The shared helpers are about 300 bytes, so the duplication costs nothing.
