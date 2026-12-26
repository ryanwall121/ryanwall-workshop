# Source of the tools in this site

The folders `public/housing-market-map` (`apps/map` there, without its `data-src` folder), `public/toolkit` and
`public/triple-x` are copied from the private repo ryanwall121/wealthbuilders-tools by `scripts/sync-realestate.mjs`. Edit them there, then re-run:

```
node scripts/sync-realestate.mjs ../wealthbuilders-tools
```

The weekly "Sync real estate tools" GitHub Action does the same and opens a pull request when anything changed (setup in SYNC.md).
The old standalone calculator (`apps/calculator` there) is not copied: `/calculator/` redirects to the toolkit.

Last synced from: 5a12df7 2026-12-26 Merge pull request #10 from ryanwall121/claude/project-thread-xtzmx8
