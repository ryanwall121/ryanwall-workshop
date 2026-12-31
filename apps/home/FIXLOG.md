# Fix log: home page

What broke while building the home page, how it was found, and how it was fixed. Newest first.

### 2026-12-27: The Core Web Vitals game failed Core Web Vitals
- **Symptom:** Just One More Script had a layout shift score of 0.103 on a phone. Google's line, and the game's, is 0.1. On a tablet it was 0.34.
- **Found by:** Lighthouse, on the first run that included the game's page.
- **Cause:** `game.js` builds the start form and then shows it, which pushed the "How the numbers work" section down after it had already been painted.
- **Fix:** `game.css` holds the form's height until it appears, with a size for each layout. With JavaScript off, nothing is held.
- **Test:** The game's browser test slows `game.js` down and measures the shift at phone, tablet and desktop widths.

### 2026-12-27: Adding a menu link pushed the header off small tablets
- **Symptom:** With "Game" in the menu, the header was wider than the screen from 545 to about 860 pixels, so the page scrolled sideways. The home page needs the most room because its header also holds the search and theme buttons.
- **Found by:** Loading each page at a range of widths while adding the link.
- **Fix:** The links move into the menu button below 58rem (928 pixels) instead of 34rem, in `styles.css`, so every site gets it.
- **Test:** The home page's browser test checks for sideways scrolling at 560, 768, 920 and 935 pixels. The first try, 54rem, passed locally and was 1 pixel short in CI, where the system font is wider.

### 2026-12-09: AI writing tells in the case study copy got past review
- **Symptom:** Two case studies still had lines that read like a chatbot wrote them: "The solution? Stop streamlining. Start removing." and "The real question became..." in the speed study, and "The solution? One index." in the database study.
- **Found by:** The new copy check (`npm run copy-check`, CI job "Copy check"). Its first run on `main` listed those 4 hits across 13 pages, with file and line. The real estate pages came back clean.
- **Cause:** The copy was reviewed by reading it, and a reader skims past the patterns they're used to. The rules existed (the no-ai-tropes writing rules), but nothing checked them on every change.
- **Fix:** The check reads each page's visible text, title, meta descriptions and alt text, and fails CI on em dashes, banned words, "not X, it's Y", self-answered questions and staging phrases. It only reports; rewording stays a person's job. The 4 lines are reworded in the case study copy PR (#21), which passes the check. False positives go in `scripts/copy-check/allow.json`, each with a reason, and an entry that stops matching anything gets flagged so the list doesn't rot.
- **Limit:** Text that JavaScript writes into the page isn't scanned, only the HTML files.

### 2026-12-09: The case study pages weren't in the accessibility scan, and failed it
- **Found by:** Adding the three `/case-studies/` pages to `npm run test:a11y`. The scan now scrolls each page and waits for animations to end, so it scores the finished scene instead of a half-faded frame.
- **Problems:** Same pattern as the scroll story: pending steps and days dimmed with `opacity: .45`. Plus three final-state colors: green numbers on a green tint (4.3:1), pink on a dark pink tint in dark mode (4.29:1), and the tag list in the speed study inheriting gray text on its dark panel (2.5:1).
- **Fix:** Pending items use the muted text color and a dashed border; done items switch to ink. Green numbers use ink text, dark-mode pink is lighter (`#f48fb1`), and the tag list sets its own light text. Lighthouse and CI's browser job now cover the case studies too.

### 2026-12-09: The axe scan in CI failed the home page twice
- **Symptom:** The Accessibility scan check (axe-core, added with the release process) went red on main after the home page features landed, and turned every open PR red with it.
- **Finding 1, contrast (WCAG 1.4.3):** The scroll story dimmed the steps you weren't on with `opacity: .4`. Faded grey on cream is well under 4.5:1. **Fix:** no fading. Every step keeps readable muted text; the current one turns full-strength and its number fills with the accent color.
- **Finding 2, label in name (WCAG 2.5.3):** To shorten what screen readers announce for each tool card, the card link got `aria-labelledby` pointing at the tool name. But the link still wrapped the kicker and the description, so its visible text was much longer than its accessible name, and voice-control users saying what they see could miss it. **Fix:** the link now wraps only the name (`<h3><a class="card-link">Page Inspector</a></h3>`), and the existing `::after` overlay stretches it over the whole card, so the whole card is still clickable. No ARIA needed. Focus ring moved to the card with `:has()`.
- **Lesson:** The X-ray checks for missing names, not mismatched ones, and a fix that only adds ARIA deserves a second look. Running `npm run test:a11y` before pushing would have caught both.

### 2026-12-09: Case study pages, moved from preview to the site
- **CSP blocked the inline styles.** The previews set bar widths and colors with `style="..."` attributes. The site's policy is `style-src 'self'`, so those would have been dropped silently and the bars would have rendered empty. Fix: utility classes in `case-study.css` (`w40` to `w92`, `bg-good`, `bg-bad` and so on) for fixed values, and JavaScript CSSOM (`el.style.width = ...`), which the policy allows, for values that animate.
- **Each new path needed its own CSP line.** `_headers` sets the policy per path, so `/case-studies/...` had none at first. Added explicit entries, and the new e2e test reads the policy for each path from `_headers` so a missing one fails the test.
- **Reduced motion showed numbers that never happened.** The first version stepped the animation in coarse chunks, so a gauge could stop at 43%, a value the real data never had. Now each scene jumps between its real start and end states, and counters only show real counts.
- **Phone overflow.** Absolute-positioned labels in the trace, stack and DevTools scenes ran off a 390 px screen. Those containers now flow normally on small screens, long frame names wrap with `overflow-wrap: anywhere`, and the e2e test fails if the page is wider than the phone.
- **Test:** `npm run test:e2e:case-studies` scrolls every page top to bottom with the production CSP, on desktop, a 390 px phone and reduced motion, and fails on any console error, CSP violation or horizontal overflow.

### 2026-12-08: The accessibility X-ray failed its own page on the first run
- **Symptom:** The first time the new X-ray ran over the home page it reported three problems: the nav links (Tools, Under the hood, About) were 20 pixels tall, under the 24 by 24 minimum in WCAG 2.2 (2.5.8). It also listed each tool card's link name as the whole card: "Technical SEO Page Inspector Paste a URL and see what a search engine sees..." read out in one breath.
- **Found by:** The X-ray itself, which is the point of it.
- **Fix:** Nav links get a little vertical padding (`display: inline-block; padding-block: .3rem`), now 28 pixels tall. Card links use `aria-labelledby` for the tool name and `aria-describedby` for the sentence, so a screen reader says "Page Inspector, link" and then the description.
- **Test:** The e2e test turns the X-ray on and expects "No problems found", then plants two bugs and expects both to be caught.

### 2026-12-08: X-ray's planted heading bug wasn't a bug
- **Symptom:** "Plant a bug" turned the "Under the hood" H2 into an H4 and the X-ray didn't flag it. The test failed.
- **Cause:** The checker was right. The heading before it is the H3 on the Real Estate card, and H3 to H4 is a legal step. The planted bug was the mistake.
- **Fix:** The planted bug now turns "Tools" into an H4, right after the H1. That one really skips two levels.

### 2026-12-08: "Recent" in the palette forgot the theme command
- **Symptom:** Run "Switch to dark theme" from the palette, open it again, and it isn't under Recent.
- **Cause:** Recents were saved by label, and that command's label flips to "Switch to light theme" once you're in dark mode.
- **Fix:** Commands whose label changes carry a fixed `id` (`theme`, `xray`), and recents are saved by id. Unit test covers the flip.

### 2026-12-08: Sideways scroll on a phone after the vitals loaded
- **Symptom:** On this branch at 390 pixels wide the page scrolled sideways by about 12 pixels, but only after the vitals numbers arrived.
- **Cause:** The vitals marker is a full-width layer slid along with `transform`. Its right edge sticks out past the track, and transforms still count toward the page's scroll width.
- **Fix:** `.m-track { overflow-x: clip }`. Clipping only sideways keeps the dot free to stick out above and below the track.

### 2026-12-08: Proof strip one pixel below the first screen
- **Symptom:** The e2e test wanted the hero's live numbers fully visible on a 900 pixel tall laptop screen. Bottom edge: 901.
- **Cause:** The hero's height was the screen minus the 4rem header, but the header also has a 1 pixel border.
- **Fix:** `calc(100svh - 4rem - 1px)`.

### 2026-12-08: The theme switch had to work before any JavaScript module runs
- **Not a bug yet, a trap avoided.** Modules load deferred, so a theme set by `main.js` would paint the light theme first, then flash to dark on every visit. The page's CSP forbids inline scripts, so the usual inline snippet wasn't an option either.
- **Fix:** `theme-init.js`, seven lines, loaded as a plain blocking script before the stylesheets. The e2e test delays `main.js` and checks the saved theme is already on.

### 2026-12-07: "Move your pointer over the dots" and the dots didn't move
- **Symptom:** Ryan, on Windows Chrome: the hint invites you to move your pointer, but nothing happened.
- **Cause (most likely, not confirmed on his PC):** Windows with "Animation effects" turned off makes Chrome report `prefers-reduced-motion: reduce`. In that mode the worker drew one still frame and then ignored the pointer completely, while the hint kept making a promise the page wasn't keeping. Every e2e test ran with motion on, except one that only checked the still frame existed.
- **Fix:** With reduced motion the dots don't drift or get pushed, but the ones under the pointer still light up, drawn once per pointer move instead of on a loop. The hint changes to say so ("Less motion is on, so the dots just light up under your pointer."), kept to one line and swapped with `visibility` so it can't shift the layout. The under-the-hood panel says why the field is holding still.
- **Test:** New e2e checks compare screenshots of the dot area before and after moving the pointer, with motion on and with reduced motion. The reduced-motion one fails on the old code and passes now.
- **Lesson:** Test the setting your visitors actually have, not just the default. Reduced motion is common on Windows, where it's one switch in Settings.

### 2026-12-07: Polish that would have slowed the page it was polishing
- **Not a bug that shipped,** but a trade-off worth writing down. The preview faded the intro paragraph in word by word. Chrome doesn't count an element as painted while it has `opacity: 0`, and that paragraph is the page's Largest Contentful Paint. The fade would have moved LCP from about 0.1 s to about 1 s, on a page whose own panel reports LCP.
- **Fix:** Dropped the word fade. The name keeps its light sweep, which only moves a gradient across text that is visible the whole time. Scroll reveals skip anything already on screen at load, for the same reason and to avoid a flash.
- **Test:** The e2e check asserts nothing in the first screen gets the reveal class, and that every vitals number ends on exactly the value `PerformanceObserver` reported, not a half-rolled one.
- Also: `test/site-polish.test.js` matched `<html lang="en">` exactly, so adding classes to `<html>` failed it. It now allows attributes after `lang`.

### 2026-12-07: Layout shift on Ryan's PC, none in the cloud
- **Symptom:** The e2e test expects CLS of 0. On Ryan's Windows PC it read 0.002, on `main` too. Here it passed every time.
- **Cause:** The search button in the header is `hidden` until JavaScript starts the palette. Unhiding it adds its width to the nav, so Tools / Under the hood / About slide left. On a fast machine that happens before the first paint, and shifts before the first paint don't count. On a slower one the page paints first, then the links move.
- **Found by:** Delaying `main.js` by 400 ms in the test server and logging each layout-shift entry's source node: the `<nav>`, every time.
- **Fix:** The hidden button keeps its space (`visibility: hidden` instead of `display: none`), so showing it moves nothing. A new e2e test delays the script on purpose and asserts there are no layout-shift entries at all. It reads raw entries because the panel rounds anything under 0.001 to "0", which is how the delayed run first looked like a pass.
- **Lesson:** A test machine that's faster than your visitors hides a whole class of bugs. Make the slow path happen on purpose.

### 2026-12-07: Design review fixes
- The search box had `outline: none`, so keyboard users couldn't see focus land in it. It now has an inset accent ring; the e2e test checks the outline isn't `none`.
- Cards lifted on `:hover`, which sticks after a tap on phones. The rule is now inside `@media (hover: hover)` (in the shared `styles.css`, so Page Inspector gets the fix too). The phone e2e test hovers a card and checks it didn't move.
- The "Poor" rating used a red close to the rust accent, so a bad score looked like a link. It's now a crimson (`--status-poor`).
- The meter marker animated `left`, which re-runs layout every frame. It now slides with `transform`, as a full-width layer whose `::before` is the dot, so `translateX(%)` maps straight onto the track.

### 2026-12-07: Home e2e test failed on a Windows checkout
- **Symptom:** `npm run test:e2e:home` stopped at "_headers should set a CSP for /" on Windows, though the CSP is there.
- **Found by:** Running the test suite on a Windows PC before merging the Page Inspector.
- **Cause:** Git on Windows checks files out with CRLF line endings. The regex that reads the CSP out of `_headers` expected a bare `
` after the path line.
- **Fix:** The regex now accepts `
?
`. Cloudflare reads either ending, so only the test was wrong.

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

### 2026-12-10: The X-ray's planted bug stopped being a bug
- **Symptom:** After the workshop redesign, "Plant a bug" no longer reported a skipped heading level.
- **Found by:** e2e test, which expects the X-ray to catch the planted heading jump.
- **Cause:** The planted bug turns the "Tools" H2 into an H4. The new featured card puts an H3 just before it, and H3 to H4 is a legal step, so there was nothing to catch.
- **Fix:** The planted heading is now an H5 (H3 to H5 skips a level). A comment in `xray.js` says why.

### 2026-12-10: The test couldn't click a tilted slab
- **Symptom:** The zoom-in test timed out: "hero-grid intercepts pointer events".
- **Cause:** Playwright clicked near the corner of the slab's bounding box. The slab is rotated into a diamond, so that corner is empty space.
- **Fix:** The test clicks the middle of the box, which is always on the slab.

### 2026-12-10: Tool names were under the 24px target size on CI
- **Symptom:** The X-ray test passed on my machine and failed in CI: "Page Inspector" is smaller than 24 by 24 pixels, and the same for the other two tool cards.
- **Cause:** The new tool cards use 1.2rem names. With CI's fonts the link box came out a pixel or two under 24px tall.
- **Fix:** `.card h3 .card-link` is now an inline block with a 24px minimum height, so the size no longer depends on which font the machine has.

### 2026-12-10: Home page speed pass (stylesheets, script order, a header shift)
- **Measured first:** Lighthouse mobile, 3 runs each, served locally with brotli like Cloudflare does. Before: LCP about 2.7 s, FCP 1.26 s, CLS 0.002, score 0.96. Without compression the same page read LCP 3.3 s.
- **What held LCP back:** the largest element is the intro paragraph, which is plain text. It waited on six render-blocking files (theme-init.js and five stylesheets), and Lighthouse's model also counted every script and the dot field's worker, because they all finished before the first paint.
- **Fix 1:** The four home-only stylesheets are now one `home.css`, in the same order, so the cascade didn't change. `styles.css` stays separate because the sample sites load it too.
- **Fix 2:** `main.js` now starts only the hero's stack right away. The search, theme switch, vitals panel and the rest load after the first paint, and the dot field and its worker wait until the page has loaded and the browser is idle. The `field.js` preload is gone.
- **Fix 3 (found along the way):** On phones the hidden Ctrl+K button still took space, because `.kbd-btn[hidden]` outranked the phone rule that hides it. When the search started, the button vanished and the nav links slid over. That was the 0.002 CLS. The phone rule now names both selectors.
- **After:** LCP about 2.6 s (best run 2.19 s), FCP 1.19 s, CLS 0, score 0.97. Without compression: LCP 2.85 s, score 0.95.
- **Left alone:** the headline font preload (22.7 KB) and the stack screenshots. The font can't shift the layout (`font-display: optional`), and Lighthouse's estimate counts any image that finishes before the first paint, even though text doesn't wait on images in a real browser.

### 2026-12-10: White screen case study card landed in the header nav
- **Symptom:** The hub test failed: no link to `/case-studies/white-screen/` inside the case study list.
- **Cause:** The script that added the card inserted it before the first `</ul>` on the page, which belongs to the header nav, not the `.cases` list.
- **Fix:** Moved the card into `.cases`. The hub test now checks for all three case study links.

### 2026-12-10: One shared header, sticky on the root domain
- **Change:** Every page's header now comes from `scripts/site-header.mjs` (`npm run headers` rewrites it, `test/site-header.test.js` fails if a page drifts). The home page and case studies stick to the top and shrink once the first screen scrolls away (`js/header.js`). Subdomain sites get the same look, with full links home, and scroll normally.
- **Problem avoided:** Shrinking a sticky header makes it shorter, which pulls everything under it up by the same amount: a layout shift on scroll, and near the threshold it can flip back and forth. The compact style adds bottom margin equal to the height it loses, so the page under it never moves. The e2e test checks `<main>` stays put.
- **Caught in phone screenshots:** With the logo added and three or four links, the header was wider than a 360 to 390px screen on the case studies and subdomain pages, so the page scrolled sideways. Phones now hide one main link (never the current page's) and, where there are extra links, the word "Workshop".
- **Also:** On phones the scroll story's diagram sticks to the top; it now sits below the sticky header (`--sticky-h`) instead of under it. In-page links like `#about` land below the header (`scroll-padding-top`).

### 2026-12-10: Cloudflare Web Analytics, measured before turning it on
- **Change:** Every site's Content-Security-Policy now allows the Web Analytics beacon (`https://static.cloudflareinsights.com`). Cloudflare adds the script at the edge, so no page carries a tag. `test/analytics.test.js` keeps each policy allowing it. Setup: docs/cloudflare-setup.md, "Web Analytics".
- **Wording:** The vitals panel used to say there was no analytics script. It now says what Cloudflare measures.
- **Measured:** Lighthouse mobile, 8 runs each, alternating, served locally with brotli. The test machine can't reach Cloudflare's beacon host, so the "after" runs used a stand-in script of similar size (13 KB, 5.3 KB compressed) from a second origin, deferred before `</body>`, the way Cloudflare inserts it.
- **Result:** Medians before / after: score 0.97 / 0.97, FCP 1.20 s / 1.20 s, LCP 2.61 s / 2.66 s, TBT 0 / 0, CLS 0 / 0, page weight +5.6 KB. The LCP gap is inside run-to-run noise (before ranged 2.26 to 2.67 s, after 2.19 to 2.73 s). Recheck with PageSpeed Insights on the live site once it's on.

### 2026-12-10: Tool pages start loading on hover or press
- **Goal:** clicking a tool in the hero plays a 650 ms zoom, then navigates. The tool page should load during the zoom instead of after it.
- **How it's measured:** `npm run bench:click` serves the home page, the real estate tools and SEO tools on their real https names locally, with each site's `_headers` and Cloudflare's default HTML caching (`max-age=0, must-revalidate` plus an ETag), brotli and HTTP/2. Chrome is throttled to two networks and clicks the Housing Market Map in the hero, cold cache, 7 runs per case. "Map ready" means the county map is drawn and the headline numbers are filled in.
- **First try, dropped:** a script that added `<link rel="prefetch">` for the map page and its data files on hover and press. Two problems showed up in the bench:
  1. The home page CSP (`default-src 'self'`) blocked every prefetch. Prefetch falls under `default-src`.
  2. With the CSP opened up, Chrome downloaded everything, and then the map page downloaded the page and all four data files again. A prefetch made from ryanwallworkshop.com isn't reused by the realestate subdomain's own `fetch()` calls or by the navigation (only the font was reused). On the 4G profile that was about 690 KB fetched twice. It was a net loss, so the script, the CSP change and the file lists were removed.
- **What shipped:** Speculation Rules (`speculation-rules.json`), served through a `Speculation-Rules` header so the script policy stays `'self'` only. Eagerness is `moderate`: Chrome and Edge fetch a tool's page after about 200 ms of hover, or on press. Only the page HTML is fetched (about 28 KB compressed for the map), not its data. Safari and Firefox ignore the rules and nothing changes for them.
- **Result (median of 7, ms after the press, before and after):**
  - Broadband (40 ms, 20 Mbps), hover then click: map ready 1322 to 1272, first paint 899 to 865.
  - Broadband, quick tap: map ready 1336 to 1290, first paint 923 to 887.
  - Phone 4G (150 ms, 9 Mbps), hover then click: map ready 1907 to 1739, first paint 991 to 859.
  - Phone 4G, quick tap: map ready 1912 to 1760, first paint 1015 to 881.
  - The map page came from the prefetch in 28 of 28 runs.
- **Left as is:** the map's data still starts loading only after the page arrives, which is most of the remaining wait on 4G. Getting the data early needs either prerender or a change on the tool side, which belongs in wealthbuilders-tools.
- **To check after deploy:** that Cloudflare serves `/speculation-rules.json` with `Content-Type: application/speculationrules+json` (the `_headers` override), and that DevTools > Application > Speculative loads shows the map prefetched after hovering it.

### 2026-12-10: Shorter hero zoom
- **Why:** with the page prefetched, the zoom was the biggest part of a click: about 790 ms of press plus animation before the browser even started navigating.
- **Change:** `DURATION` in `js/showcase.js` went from 650 to 400 ms, and the easing starts faster (`cubic-bezier(.5, 0, .2, 1)` instead of `(.65, 0, .35, 1)`), so the screenshot is most of the way to full screen by 300 ms. Checked by pausing the animation and capturing it at 0, 100, 200, 300 and 400 ms.
- **Result (median of 7, ms after the press, map ready, with the prefetch):** broadband 1272 to 1029 (hover) and 1290 to 1030 (tap); phone 4G 1739 to 1491 (hover) and 1760 to 1497 (tap). Navigation now starts about 535 ms after the press instead of about 790.

### 2026-12-31: Case studies moved up the home page
- **Why:** someone hiring had to scroll about 3,150px on a 1440px desktop (4,640px on a phone) to reach them. They now start right under the hero, at 849px and about 1,075px.
- **Change:** the section sits above Featured, each card leads with its result in large type, and the hero's second button goes to Case studies instead of About. The nav order now matches the shared header (Tools, Case studies).
- **Fixed on the way:** the cards had a blank line between title and text. The hidden hover arrow (`h3::after`) wrapped onto its own line under two-line titles. These cards no longer have the arrow.
