# Fix log: SEO Tools (Page Inspector)

What broke while building this, how it was found, and how it was fixed. Newest first.

### 2026-12-09: Page Inspector fetch had no rate limit
- **Risk:** `/api/fetch` will fetch any public URL a caller asks for. A script outside a browser could do that in a loop.
- **Fix:** 20 inspections per IP per minute. In production the Worker uses the `FETCH_LIMIT` rate limit binding. Local dev and tests use the same numbers in memory. The 21st call returns 429 with `Retry-After: 60`.
- **Goes live:** on the next deploy of `rww-seotools`.

### 2026-12-09: Hub headings skipped a level
- **Found by:** Lighthouse in the new CI checks. The hub went from `<h1>` straight to `<h3>` for each tool card.
- **Why it matters:** Screen reader users jump through a page by heading level. A skipped level sounds like a missing section.
- **Fix:** Card titles are `<h2>`. The shared `styles.css` styles `.card h2` the same as `.card h3`, so nothing looks different.

### 2026-12-07: Moved from inspect.ryanwallworkshop.com to seotools.ryanwallworkshop.com/page-inspector/
- **Why:** One hub per topic, like the real estate site, so later SEO tools live next to this one.
- **Watch out for:** The page's script tag was `/app.js` and the CSP in `_headers` only covered `/`. Both would have broken quietly after the move: a 404 on the script, or a tool page with no CSP. The script path now includes `/page-inspector/`, and the CSP covers `/*`.
- **Guard:** The e2e test's little server now maps folder paths to `index.html` the way Cloudflare does, and the test starts on the hub and clicks through.

### 2026-12-07: Heading outline hid every heading that skipped a level
- **Symptom:** The outline said "Heading outline (3)" but showed two headings. The missing one was the H4 the checks had just flagged.
- **Found by:** Looking at the end-to-end test's screenshot. Every assertion had passed.
- **Cause:** Rows that skip a level got the class `skip`. The shared stylesheet from the home page already uses `.skip` for the "Skip to content" link, which is moved off screen (`left: -999px`) until focused. So the flagged headings were positioned off screen.
- **Fix:** Renamed the class to `level-skip`. The e2e test now checks that every outline row is visible, so a style collision can't hide rows silently again.
- **Lesson:** Generic class names and a shared stylesheet don't mix. Prefix anything site-specific.

### 2026-12-07: Screenshot showed a score of 27 while the status said 73
- **Not a bug,** but worth recording because it looked like one. The score ring counts up over 0.9 seconds and the screenshot was taken mid-animation.
- **Fix:** The e2e test runs with reduced motion turned on (the ring skips the animation for people who ask for that, so this tests that path too) and asserts the ring and the status line show the same number.

### 2026-12-07: "1 links have no text", "1 scripts block rendering"
- **Found by:** Reading the screenshot.
- **Fix:** A small `plural()` helper in `checks.js` for every count-based message.

### 2026-12-07: Mistakes in the tests themselves
- The word-count assertion looked for "About N words", but a thin page says "Only about N words". Changed to a case-insensitive match on the number, and tightened it to the exact count (13) so it also proves `<script>` text isn't counted.
- The blocked-URL test used `http://localhost:8080/` and expected the "not on the public internet" message, but the port check runs first. The guard was right; the test now uses `http://localhost/admin`.
- Chrome logs every 4xx response as a console error, so the "no console errors" check failed on the deliberate 400 from the blocked URL. The test now ignores "Failed to load resource" lines and still fails on real script errors.
- `node --test test/` on Node 22 treats the folder name as a file. Use a glob: `node --test "test/*.test.js"`.

### 2026-12-13: The e2e test read the status line too early after the sample report
- **Found by:** The new sample-report step. The next step waited for `.summary` to appear, but the sample's report was still in the page (just hidden), so the wait returned at once and the status line still said "Reading the page…".
- **Fix:** That step now waits for the status line to say "Done". Waiting on text that only a finished run writes can't be satisfied by an older report.
