# Ryan Wall Workshop

Source for [ryanwallworkshop.com](https://ryanwallworkshop.com/) and the small JavaScript sites that live on its subdomains.

Plain HTML, CSS and JavaScript. No framework. Most sites have no build step. The Component Library is built with Vite (`npm run build:components`). Each site is a [Cloudflare Worker](https://developers.cloudflare.com/workers/static-assets/) that deploys on every push to `main`. SEO Tools is the one site with a Worker script.

## Layout

```
apps/
  home/                 ryanwallworkshop.com
    wrangler.jsonc      Worker name + where the files are
    public/             everything that gets served
      index.html
      styles.css        shared base styles (sample sites load this too; keep class names generic-safe)
      home.css          home page only (one file on purpose: fewer render-blocking requests)
      main.js           starts each feature on its own: the hero now, the rest after first paint, the dots once the page is idle
      js/               field (Web Worker dot field), metrics (live Core Web Vitals), palette (Ctrl+K search)
    test/               unit tests for the pure modules, e2e.mjs for the browser
    FIXLOG.md           what broke and how it was fixed
      404.html, robots.txt, sitemap.xml, _headers, og.png
      favicon.svg/.ico, apple-touch-icon.png, icon-*.png, site.webmanifest  (npm run icons)
  seotools/             seotools.ryanwallworkshop.com (Page Inspector, Schema Builder, Redirect Mapper)
  realestate/           realestate.ryanwallworkshop.com (copied from wealthbuilders-tools)
  components/           components.ryanwallworkshop.com (Vite build; public/ is gitignored)
  _template/            starting point for each new sample site
  <slug>/               one folder per sample site -> <slug>.ryanwallworkshop.com
scripts/
  new-site.mjs          copies _template into apps/<slug> and fills in names
  make-icons.mjs        favicon set and manifest for every site, from the RW mark in icons/
  make-share-images.mjs 1200x630 link preview images (og.png) for each page
  copy-check/           flags AI writing tells in page text (npm run copy-check); allow.json for false positives
docs/
  cloudflare-setup.md   dashboard steps for the home page and each new site
  site-polish.md        what every page should have (icons, share cards, SEO tags) and why
  github-standards.md   branches, pull requests, CI checks, release tags, rollback
  wordpress-promotion.md  moving WordPress changes local > dev > staging > production, with a real case study
.github/
  workflows/ci.yml      tests, browser tests, copy check, accessibility scan and Lighthouse on every pull request
  workflows/release.yml tags every deploy to main (v2026.12.09) and writes release notes
  pull_request_template.md, CODEOWNERS, rulesets/main.json (branch rules to import in Settings)
```

## How changes ship

Branch, pull request, green checks, squash merge. Every merge to `main` deploys and gets a dated release tag. Details in [docs/github-standards.md](docs/github-standards.md).

## Add a sample site

```
node scripts/new-site.mjs snowball "Debt Snowball" "Plan which debt to pay off first."
```

That creates `apps/snowball/` with its own `wrangler.jsonc` (Worker name `rww-snowball`), page title, canonical URL, sitemap and structured data. Build the project in `apps/snowball/public/`, then follow "Each new sample site" in [docs/cloudflare-setup.md](docs/cloudflare-setup.md) and add a card to the Tools grid in `apps/home/public/index.html` (plus a matching entry in its JSON-LD `ItemList`; the e2e test checks they match). The Ctrl+K search picks up new cards on its own.

## Sites

| Site | What it is |
|---|---|
| [apps/home](apps/home/) | Home page: tools, case studies, and a live Core Web Vitals panel. |
| [apps/seotools](apps/seotools/) | SEO Tools: Page Inspector, Local Business Schema Builder, and Redirect Mapper. The one site with a Worker script: `/api/fetch` fetches pages for Page Inspector. |
| [apps/realestate](apps/realestate/) | Real Estate Tools: market map, toolkit, Triple X planner. Copied from wealthbuilders-tools by `npm run sync:realestate`; edit them there. The old calculator is retired: `/calculator/` redirects to the toolkit. |
| [apps/components](apps/components/) | Component Library: accordion, tabs, dialog, CTA card. Build with `npm run build:components` before the pages exist. |

## Run locally

Any static server works, for example `npx serve apps/home/public`. To run it the way Cloudflare will: `npx wrangler dev --config apps/home/wrangler.jsonc`.

## Tests

```
npm install            # once, for Playwright
npm test               # unit tests for every site, plus test/site-polish.test.js (titles, canonicals, share images, icons on every page)
npm run test:e2e:home  # home page in a real browser, with the production CSP applied
npm run test:e2e:case-studies  # the three case study pages in a real browser
npm run test:e2e:seotools # Page Inspector in a real browser, fetcher pointed at a fixture page
npm run test:e2e:schema-builder  # Local Business Schema Builder in a real browser
npm run test:e2e:redirects # Redirect Mapper in a real browser
npm run test:realestate   # every real estate page in a real browser, with the production CSP applied
npm run build:components && npm run test:e2e:components  # Component Library keyboard, reflow and forced colors
npm run test:a11y         # axe-core accessibility scan of every page, light and dark mode (WCAG 2.2 AA)
npm run copy-check        # flags AI writing tells in page text
SITE=home npm run test:lighthouse   # Lighthouse scores and Core Web Vitals limits (home, seotools, realestate or components)
```

CI runs all of these on every pull request.

Screenshots from the e2e run go to `test-results/` (git-ignored).
