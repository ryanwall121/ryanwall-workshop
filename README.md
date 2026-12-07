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
      home.css          home page only
      main.js           starts each feature on its own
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
docs/
  cloudflare-setup.md   dashboard steps for the home page and each new site
  site-polish.md        what every page should have (icons, share cards, SEO tags) and why
```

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
npm run test:e2e:seotools # Page Inspector in a real browser, fetcher pointed at a fixture page
npm run test:realestate   # every real estate page in a real browser, with the production CSP applied
```

Screenshots from the e2e run go to `test-results/` (git-ignored).
