# Fix log: Real Estate Tools

### 2026-12-07: Moving the tools from claude.ai artifacts to real pages
- **Problem:** The tools linked to each other with claude.ai artifact URLs, opened in new tabs with "↗" arrows. On this site those links would have sent people back to claude.ai.
- **Fix:** `scripts/sync-realestate.mjs` copies the tools from the wealthbuilders-tools repo and rewrites the three artifact ids to `/map/`, `/toolkit/` and `/triple-x/`, keeping the `#debt`-style anchors. Same-site links lose `target="_blank"` and the arrow.
- **Missed on the first pass:** The arrows sat in three different shapes (plain text, `<small aria-hidden="true">↗</small>`, and a string inside a JS link object in `tools.js`). The first regex only caught plain text. Caught by looking at a screenshot of the map's nav bar; all 13 are gone now.
- **Also:** Triple X told visitors to "Sign in to claude.ai to keep your months across devices." True as an artifact, wrong here, where it always saves to the browser. The sync script removes that sentence.
- **Guard:** `npm run test:realestate` loads every page in a browser and fails on script errors, missing data files, broken internal links, or any leftover claude.ai artifact link.
