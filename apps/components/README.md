# Component Library

https://components.ryanwallworkshop.com/

Accessible accordion, tabs, modal dialog and CTA card, with a docs page for each, keyboard and
screen reader test notes, and the accordion packaged as a WordPress block.

This is the one workshop site with a build step. `public/` is Vite's output and isn't in git.

## Commands (from the repo root)

| Command | What it does |
|---|---|
| `npm run dev:components` | Vite dev server with live reload |
| `npm run build:components` | Builds the docs site, the library files and the WordPress plugin into `public/` |
| `npm test` | Builds, then runs every unit test in the repo |
| `npm run test:e2e:components` | Keyboard tests, WordPress markup, reflow and forced colors in a real browser |
| `npm run test:a11y` | axe on every page of every site |
| `SITE=components npm run test:lighthouse` | Lighthouse on every page |

## Layout

| Path | What's there |
|---|---|
| `src/components/` | The library: one JS and one CSS file per component, plus `base.css` (tokens) |
| `index.html`, `*/index.html` | Docs pages. Each folder with an `index.html` becomes a page |
| `partials/` | Shared header and footer, pulled in at build time |
| `build/docs-pages.js` | Vite plugin: includes partials, marks the current nav link, copies each live demo's markup into its code sample |
| `build/build.mjs` | Runs the docs build, one library build per component, the size table and the WordPress package |
| `static/` | Copied as-is: icons, robots.txt, sitemap, `_headers`, share image |
| `wp-block/rww-accordion/` | The WordPress plugin. See its README |
| `test/` | Unit tests (run by `npm test`) and `e2e.mjs` |
