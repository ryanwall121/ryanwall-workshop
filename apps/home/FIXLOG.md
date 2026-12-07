# Fix log: home page

What broke while building the home page, how it was found, and how it was fixed. Newest first.

### 2026-12-07: Layout shift on Ryan's PC, none in the cloud
- **Symptom:** The e2e test expects CLS of 0. On Ryan's Windows PC it read 0.002, on `main` too. Here it passed every time.
- **Cause:** The search button in the header is `hidden` until JavaScript starts the palette. Unhiding it adds its width to the nav, so Tools / Under the hood / About slide left. On a fast machine that happens before the first paint, and shifts before the first paint don't count. On a slower one the page paints first, then the links move.
- **Found by:** Delaying `main.js` by 400 ms in the test server and logging each layout-shift entry's source node: the `<nav>`, every time.
- **Fix:** The hidden button keeps its space (`visibility: hidden` instead of `display: none`), so showing it moves nothing. A new e2e test delays the script on purpose and asserts there are no layout-shift entries at all. It reads raw entries because the panel rounds anything under 0.001 to "0", which is how the delayed run first looked like a pass.
- **Lesson:** A test machine that's faster than your visitors hides a whole class of bugs. Make the slow path happen on purpose.

### 2026-12-07: Explosion test never saw the explosion, then never saw it settle
- **Symptom:** The e2e test clicked the hero and waited for the particles to be "unsettled". It timed out, but the screenshot taken 250 ms after the click clearly showed them flying.
- **Cause 1:** The worker reported how settled the particles were once a second, alongside the fps. With stiff springs the whole explosion was over between two reports.
- **Fix 1:** Softer springs (it also looks better: about two seconds of drift home instead of a snap) and a separate report every 200 ms.
- **Cause 2:** The test clicked at the portrait and left the mouse there, so the pointer kept shoving particles and they could never settle. The code was right; the test was standing in the way.
- **Fix 2:** The test moves the mouse out of the hero after the click, the way a person would.

### 2026-12-07: The RW mark vanished into its own shading
- **Symptom:** Screenshot of the settled portrait showed a speckled square with letters you had to squint to find.
- **Cause:** The mark has a grey gradient behind the letters so the dithering has something to do. At 30% grey, Floyd–Steinberg turned it into enough dots to drown out the letters.
- **Fix:** 14% grey. Still visibly dithered, letters readable at a glance.

### 2026-12-07: Design review fixes
- The search box had `outline: none`, so keyboard users couldn't see focus land in it. It now has an inset accent ring; the e2e test checks the outline isn't `none`.
- Cards lifted on `:hover`, which sticks after a tap on phones. The rule is now inside `@media (hover: hover)` (in the shared `styles.css`, so Page Inspector gets the fix too). The phone e2e test hovers a card and checks it didn't move.
- The "Poor" rating used a red close to the rust accent, so a bad score looked like a link. It's now a crimson (`--status-poor`).
- The meter marker animated `left`, which re-runs layout every frame. It now slides with `transform`, as a full-width layer whose `::before` is the dot, so `translateX(%)` maps straight onto the track.

### 2026-12-07: Closing the search box sent focus to the wrong place
- **Symptom:** Open the palette with Ctrl+K while on a link, press Esc, and focus jumped to the header's search button instead of back to the link. A keyboard user loses their place.
- **Found by:** The e2e test asserted focus returned to the button. It passed when the palette was opened by clicking the button and failed when opened by shortcut, which is the case that mattered.
- **Cause:** A `close` handler forced focus onto the button. `<dialog>` already restores focus to whatever had it before `showModal()`, so the handler was replacing correct browser behavior with a wrong guess.
- **Fix:** Deleted the handler. The test now checks both paths: button in, button out; link in, link out.
- **Lesson:** Before adding code to a built-in element, check what it already does.

### 2026-12-07: Searching "insp" put a duplicate command above Page Inspector
- **Symptom:** The palette had a hidden extra command, "Inspect a page's SEO", pointing at the same URL as the Page Inspector card. Typing "insp" ranked it first.
- **Found by:** e2e test, which expected the card first.
- **Cause:** Not a ranking bug. "Insp" at the very start of a label really is the better match. The real problem was two commands for one destination.
- **Fix:** Removed the duplicate. Cards are already collected from the page, so tools never need a hand-written command.

### 2026-12-07: A run of letters tied with scattered initials
- **Symptom:** The unit test "a run of letters beats the same letters scattered" failed: "tool" scored the same in "Tools" as in "The ordinary orange lamp".
- **Cause:** Every letter in the second text starts a word, and the word-start bonus (8) plus the capped gap penalty (-3) came to exactly the consecutive bonus (5).
- **Fix:** Consecutive bonus is now 6, and a comment in `fuzzy.js` states the rule: it must beat word start plus the worst gap penalty. Initials still win when the letters aren't a run ("pi" still finds **P**age **I**nspector).
