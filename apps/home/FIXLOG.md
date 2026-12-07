# Fix log: home page

What broke while building the home page, how it was found, and how it was fixed. Newest first.

### 2026-12-07: Each deploy could turn the workers.dev address back on
- **Symptom:** The first Workers Builds log warned that `workers_dev` was not set in `wrangler.jsonc`. The `*.workers.dev` address had been switched off in the dashboard, but Wrangler treats a missing setting as "on", so the next deploy could bring back a second public copy of the site.
- **Found by:** Reading the build log after the first deploy.
- **Cause:** The dashboard toggle and the config file disagreed, and on deploy the config file wins.
- **Fix:** Added `"workers_dev": false` and `"preview_urls": false` to `apps/home/wrangler.jsonc` and to `apps/_template/wrangler.jsonc`, so new sites start with the same setting. Checked with `wrangler deploy --dry-run`.
- **Lesson:** Settings that live in the repo should be set in the repo, not only in a dashboard.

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
