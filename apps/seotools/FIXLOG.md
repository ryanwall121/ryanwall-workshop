# Fix log: SEO Tools (Page Inspector)

What broke while building this, how it was found, and how it was fixed. Newest first.

### 2026-12-18: Page Inspector named render-blocking scripts but not who served them
- **Gap:** A head script without defer was flagged. A tag manager and a site's own file looked the same in that check.
- **Fix:** Each `script src` is grouped by host. Hosts other than the page's own are an info row, so the score does not move just because a page has a third-party script. The list is there for the person reading the report.

### 2026-12-13: Redirect Mapper: phone overflow check failed in CI only (7px)
- **Found by:** CI's browser tests. Passed locally.
- **Cause:** Not this page. CI's runner has no Inter or San Francisco, so the shared site header's nav ("SEO Tools, All tools, About") renders in a wider fallback font and sticks out 7px on a 390px screen. Page Inspector has the same header and the same overflow; its test just doesn't check for it. Reproduced locally by forcing DejaVu Sans.
- **Fix here:** The test now checks the page's own content (main and footer) instead of the whole document. The header's phone layout is being reworked in the site polish work (phone menu), which is the right place to fix it.
- **Follow-up:** PR 31 gave the header a phone menu. The test checks the whole page again.

### 2026-12-13: Schema builder: "Copy share link" copied nothing
- **Symptom:** The browser test pasted the JSON-LD instead of a share link. The button never said "Copied".
- **Cause:** The click handler awaited the compression step, then read `e.currentTarget` to find the button. Browsers set `currentTarget` back to null as soon as the event finishes dispatching, so after the `await` it was null and `copy()` threw before touching the clipboard. "Copy script tag" didn't hit this because it has no `await`.
- **Fix:** Save the button in a variable before the `await`. Confirmed by putting the old line back: the test fails again.
- **Lesson:** Anything from the event object that you need after an `await` gets copied out first.

### 2026-12-13: Schema builder: importing markup "lost" a decimal place
- **Found by:** The round-trip unit test (builder output, loaded back in, built again, compared).
- **Cause:** `JSON.parse` turns `38.83390` into `38.8339`. The builder then warned that latitude had 4 decimal places, though the original markup had 5, which is what Google asks for.
- **Fix:** On import, `rawCoord()` finds the digits as written in the pasted text. On output, a small `RawNumber` wrapper keeps the typed digits, since `JSON.stringify` would drop the trailing zero the same way.

### 2026-12-13: Schema builder: check counts looked broken
- **Symptom:** In the screenshot, the "0 fix / 3 check / 2 note" pills were tall ovals with the text stuck to the top.
- **Cause:** The "closed days" checkbox label had the class `check`, styled as a flex row with a top margin. The count pill for the "check" level also had the class `check`. Same mistake as the `.skip` collision below, in the tool's own stylesheet this time.
- **Fix:** Renamed the label class to `lbs-check-label`. Every class the builder adds is prefixed `lbs-` or scoped under `.lbs`.

### 2026-12-13: Amber "warn" badges failed contrast
- **Found by:** The axe scan on the new schema builder page, which shows its checks on load (Page Inspector only shows them after a run, so the scan never saw them there).
- **Cause:** White text on `#a86f00` is about 4.2:1. Small text needs 4.5:1.
- **Fix:** `#8a5a00` in both the builder and Page Inspector.

### 2026-12-13: Redirect Mapper: picker search matched the domain and spread the text out
- **Found by:** Looking at the picker screenshot. Typing "fin" highlighted letters inside "peakroofing" on every row, and each highlighted run sat in its own column.
- **Cause:** The search ran on the full URL, so the shared domain matched any short query. The list item is a flex row, so every bare text run from the highlighter became a separate flex item.
- **Fix:** Search and show the path only (the domain still counts as a keyword, never highlighted), and wrap the runs in one span. The e2e test checks the top hit for "fin" is /financing/.

### 2026-12-13: Redirect Mapper: a case-only redirect would loop on nginx
- **Found by:** A unit test for loop detection. `/Storm-Damage/` to `/storm-damage/` looked harmless.
- **Cause:** Nginx `map` keys match ignoring case, so the new URL `/storm-damage/` also matches the old key and redirects to itself forever. Apache's `RewriteRule` is case-sensitive, so the same rule is fine there.
- **Fix:** Rows that only change letter case are flagged in the table, and the Nginx export leaves them out with a note.

### 2026-12-13: Redirect Mapper: `%20` in a target would turn into a backreference on Apache
- **Found by:** Reading the mod_rewrite docs while writing the exporter: in a substitution, `%1` to `%9` refer to the last `RewriteCond` match, so `/about%20us/` would come out as `/about` + (empty) + `0us/`.
- **Fix:** Targets go into the rule decoded (`/about us/`, quoted) and Apache encodes them itself. Anything still containing `%` or `$` is listed as "add by hand" instead of written wrong.

### 2026-12-13: Redirect Mapper: page scrolled sideways on phones
- **Found by:** The e2e test's overflow check (69px).
- **Cause:** The table's screen-reader-only header text is `position: absolute`, and with no positioned ancestor it escaped the table's own scroll box and widened the page.
- **Fix:** `position: relative` on the table wrapper, and on phones each row is laid out as a small card instead of a wide table.

### 2026-12-13: Redirect Mapper: shared words showed stems ("financ")
- **Found by:** Looking at the screenshot.
- **Fix:** Each URL keeps a stem-to-word lookup, and the table shows the words as written. Also stopped "news" from being trimmed to "new", which matched a blog post about a new roof.

### 2026-12-13: Redirect Mapper: accessibility scan findings
- `aria-label` isn't allowed on a plain `<pre>`. The export preview is now `role="region"` with a label, which also tells screen reader users why it can take focus (it scrolls).
- The row buttons read "Pick" on screen but "Change the redirect for ..." to assistive tech. Voice control users say what they see, so the name now starts with the visible word.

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
