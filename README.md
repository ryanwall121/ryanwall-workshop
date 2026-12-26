# Ryan Wall Workshop

Source for [ryanwallworkshop.com](https://ryanwallworkshop.com/) and the small JavaScript sites that live on its subdomains.

Plain HTML, CSS and JavaScript. No framework and no build step. Each site is a static-only [Cloudflare Worker](https://developers.cloudflare.com/workers/static-assets/) that deploys on every push to `main`.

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
  incidents/            blameless write-ups of real outages (the Aug 2026 white screens)
  runbooks/             what to do, in order, when a page breaks or a third-party script misbehaves
  decisions/            short records of why the site is built the way it is
  plans/                ideas written up before they're built (the Core Web Vitals game)
.github/
  workflows/ci.yml      tests, browser tests, copy check, accessibility scan and Lighthouse on every pull request
  workflows/visual-baselines.yml  approves a new look for the Component Library's visual tests
  dependabot.yml        weekly, grouped dependency updates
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
| [apps/realestate](apps/realestate/) | Real Estate Tools: market map, toolkit, Triple X planner, calculator. Copied from wealthbuilders-tools by `npm run sync:realestate`; edit them there. |
| [apps/seotools](apps/seotools/) | SEO Tools hub, starting with Page Inspector at `/page-inspector/`. The one site with a Worker script: `/api/fetch` fetches pages for the browser to analyze. |

## Run locally

Any static server works, for example `npx serve apps/home/public`. To run it the way Cloudflare will: `npx wrangler dev --config apps/home/wrangler.jsonc`.

## Tests

```
npm install            # once, for Playwright
npm test               # unit tests for every site, plus test/site-polish.test.js (titles, canonicals, share images, icons on every page)
npm run test:e2e:home  # home page in a real browser, with the production CSP applied
npm run test:e2e:game  # Just One More Script, played start to finish from the keyboard
npm run test:e2e:seotools # Page Inspector in a real browser, fetcher pointed at a fixture page
npm run test:realestate   # every real estate page in a real browser, with the production CSP applied
npm run test:a11y         # axe-core accessibility scan of every page, light and dark mode (WCAG 2.2 AA)
SITE=home npm run test:lighthouse   # Lighthouse scores and Core Web Vitals limits (home, seotools or realestate)
npm run lint              # ESLint, Stylelint and a TypeScript check of the JSDoc types
npm run test:visual:components  # screenshots of the Component Library compared with approved pictures
PW_BROWSER=firefox npm run test:cross-browser   # the browser tests again in Firefox (or webkit)
```

CI runs all of these on every pull request.

Screenshots from the e2e run go to `test-results/` (git-ignored).
