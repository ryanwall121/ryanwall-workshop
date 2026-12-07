# Fix log: Real Estate Tools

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
