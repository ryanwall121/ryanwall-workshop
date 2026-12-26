# Fix log: Real Estate Tools

### 2026-12-26: Weekly sync failed every Monday, and the map's dark mode fix kept coming undone
- **Problem 1:** The "Sync real estate tools" workflow failed on Dec 15 and Dec 21 with "Input required and not supplied: token". The read-only token for wealthbuilders-tools was never added, so every run failed and sent a failure email.
- **Fix:** The workflow checks for the token first. Without it, the run skips with a "Sync skipped" note and passes. With it, nothing changes.
- **Problem 2:** The dark mode dropdown fix lived only in this copy, so each sync from upstream reverted it (Dec 9 had to put it back by hand). It is now merged upstream (wealthbuilders-tools PRs 7 and 9), so syncs keep it.
- **Also synced:** wealthbuilders-tools PR 10, which loads the map's side-panel data one state at a time (`data/st/<ST>.json`; `cities.json` and `trend.json` are gone). Its own compare test matched 149 of 149 checks against the old page.
- **Sync glitch:** a Windows checkout of wealthbuilders-tools has CRLF line endings, and the head and site-bar regexes only expected `\n`, so the inserted block ended up glued to `<title>` and `<body>`. Both regexes accept `\r\n` now.
- **Rollback:** pages before the contrast fixes are in wealthbuilders-tools `versions/map/pre-contrast-2026-12-26/` and `versions/triple-x/pre-contrast-2026-12-26/`; the map before the state split is in `versions/map/state-split-2026-12-10/`. This site's last good release tag works too.

### 2026-12-09: The new accessibility scan failed three spots on its first run
- **Found by:** `npm run test:a11y` (axe-core, WCAG 2.2 AA), the day it was added to CI. It checks every page in light and dark mode.
- **Problems:** The "First X / Second X / Third X" labels on Triple X were brand gold `#d79c62` on white, a 2.4:1 contrast ratio. Small text needs 4.5:1. On the housing map in dark mode, the two "Color the map by" dropdowns were navy text on a near-black card, 1.8:1. Nobody had looked at those dropdowns in dark mode.
- **Fix:** Triple X labels use a darker gold in light mode (`#8a5a1f`, 5.9:1) and keep the brand gold in dark mode, where it already passed (6.6:1). The map dropdowns use the light-blue navy the rest of the dark theme uses (`#9cc4e4`). Both edits were made in wealthbuilders-tools too, so the next sync keeps them.
- **Also:** Lighthouse flagged the hub's tool cards for jumping from `<h1>` to `<h3>`. Screen reader users move around by heading level, and a skipped level reads like a missing section. The card titles are `<h2>` now; they look the same.
- **Still open:** Lighthouse measures layout shift on a simulated phone of about 0.49 on the map and 0.26 on Triple X (the bar is 0.1). Logged as known exceptions in `docs/github-standards.md`; each gets its own fix.
- **Lesson:** Check both color schemes. The dark-mode problem was invisible to anyone using light mode.

### 2026-12-07: Live site showed old tools and the old "Count the Cost" name
- **Problem:** Ryan still saw "Count the Cost market map" on the hub. The repo already said Housing Market Map; the live site was a manual deploy from before that change, and nothing redeploys this Worker when main changes. The tools themselves were two days behind wealthbuilders-tools (no population data, old toolkit, Google-hosted fonts).
- **Re-sync found five more problems:**
  1. The map's pipeline output folder `data-src/` (about 20 MB the page never loads) would have been copied and deployed. The sync now skips it.
  2. The sync deletes each tool folder before copying, which also deleted the `og.png` share images made in this repo. It now keeps them.
  3. The tools now host their own fonts, and the CSP only allowed fonts from Google, so every tool would have fallen back to system fonts. `font-src 'self'` now, and Google Fonts is dropped.
  4. The map's "Copy link" button pasted a relative link (`/housing-market-map/#metro-...`) that goes nowhere outside the site. It is a full URL now.
  5. Nav buttons and the toolkit's map card still said "Market map". They say Housing Market Map now.
- **Calculator:** retired in the source; `/calculator/` and `/calculator/*` now 301 to `/toolkit/`. The redirect target has no hash, so a visitor's `#zip-80817-p325000-r1650` carries over and the toolkit's deal analyzer reads it.
- **Also:** removed the "Source" and "View the source" GitHub links (Ryan's call).
- **Guard:** `npm test` fails on any `data-src` folder, any file over 25 MiB, "Count the Cost", "Market map" nav labels, claude.ai artifact links or links to Ryan's GitHub. Checked it fails by planting a page with the old name and a `data-src` folder. The smoke test now opens `/housing-market-map/#zip-80817` and checks "Analyze a rental deal" goes to `/toolkit/#zip-80817`, and that a toolkit area link with price and rent loads.
- **Search:** the whole site sends `X-Robots-Tag: noindex` until WealthBuilders approves promoting it (Ryan's choice). A test keeps it there; remove both when approved.
- **Keeping up:** `.github/workflows/sync-realestate.yml` re-syncs weekly and opens a PR; setup in SYNC.md.

### 2026-12-07: Renamed "Count the Cost" to Housing Market Map, at /housing-market-map/
- **Why:** Ryan's naming rule: a visitor should know what a tool is from its name. The new path also says it.
- **How:** The sync script keeps the source repo's folder (`apps/map`) and copies it to `housing-market-map/`, rewriting every `/map/` link, including the map's own share-link base (`PUB='/map/'`), which a search for `href="/map/` would have missed. `_redirects` sends `/map` and `/map/*` to the new path with a 301, so old links and `#metro-...` share links keep working.
- **Also:** Each tool page now starts with a thin breadcrumb bar (Ryan Wall Workshop / Real Estate Tools). Before this, the tools had no way back to the hub or the main site.
- **Guard:** `npm test` checks the rename runs cleanly twice, the redirect rules, and the bar on all four tools.

### 2026-12-07: Tool pages had no search or share tags, and the site had no CSP
- **Problem:** The four tool pages came over from wealthbuilders-tools with only a bare `<title>`: no description, canonical URL, share card or favicon. Pasting a link in Slack showed no preview, and Google would have to guess the page's summary.
- **Fix:** `scripts/realestate-pages.mjs` adds a marked block of tags right after `<title>` (description, canonical, share card, icons, WebApplication JSON-LD) and a descriptive title. The sync script runs it on every copy, and running it twice replaces the block instead of adding a second one.
- **CSP:** Added a Content-Security-Policy for the whole site. The first draft used `script-src 'self'`, which would have blocked every tool: they are single-file pages with inline scripts and `onclick`/`onsubmit` attributes. The policy allows inline scripts and still blocks loading scripts from other hosts, framing, and form posts elsewhere.
- **Guard:** The smoke test now serves pages with the CSP from `_headers` and fails on any CSP violation (checked by putting the strict draft back: it fails on the map page). `npm test` checks the head tags.

### 2026-12-07: Moving the tools from claude.ai artifacts to real pages
- **Problem:** The tools linked to each other with claude.ai artifact URLs, opened in new tabs with "↗" arrows. On this site those links would have sent people back to claude.ai.
- **Fix:** `scripts/sync-realestate.mjs` copies the tools from the wealthbuilders-tools repo and rewrites the three artifact ids to `/map/`, `/toolkit/` and `/triple-x/`, keeping the `#debt`-style anchors. Same-site links lose `target="_blank"` and the arrow.
- **Missed on the first pass:** The arrows sat in three different shapes (plain text, `<small aria-hidden="true">↗</small>`, and a string inside a JS link object in `tools.js`). The first regex only caught plain text. Caught by looking at a screenshot of the map's nav bar; all 13 are gone now.
- **Also:** Triple X told visitors to "Sign in to claude.ai to keep your months across devices." True as an artifact, wrong here, where it always saves to the browser. The sync script removes that sentence.
- **Guard:** `npm run test:realestate` loads every page in a browser and fails on script errors, missing data files, broken internal links, or any leftover claude.ai artifact link.

### 2026-12-10: Workshop links in the tools' top bar
- **Change:** The thin dark bar above each tool now has "All tools", "Case studies" and "About" on the right. It is still added by `scripts/realestate-pages.mjs` during the sync, so the WealthBuilders copies of the tools never show it.
- **Rule:** The bar must stay one line (36px) so it takes no more room from the map. Under 640px it keeps only "All tools"; under 368px it drops the links entirely.
- **Caught in a screenshot:** At 320px the breadcrumb wrapped to two lines even with the links hidden, because the hidden list's empty `<nav>` still claimed the 24px gap. Hiding the whole `<nav>` fixed it.
