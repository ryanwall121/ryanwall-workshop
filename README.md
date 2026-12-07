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
      styles.css        shared base styles (sample sites load this too)
      main.js
      404.html, robots.txt, sitemap.xml, _headers, favicon.svg, og.png
  _template/            starting point for each new sample site
  <slug>/               one folder per sample site -> <slug>.ryanwallworkshop.com
scripts/
  new-site.mjs          copies _template into apps/<slug> and fills in names
docs/
  cloudflare-setup.md   dashboard steps for the home page and each new site
```

## Add a sample site

```
node scripts/new-site.mjs snowball "Debt Snowball" "Plan which debt to pay off first."
```

That creates `apps/snowball/` with its own `wrangler.jsonc` (Worker name `rww-snowball`), page title, canonical URL, sitemap and structured data. Build the project in `apps/snowball/public/`, then follow "Each new sample site" in [docs/cloudflare-setup.md](docs/cloudflare-setup.md) and add a card to the projects grid in `apps/home/public/index.html`.

## Sites

| Site | What it is |
|---|---|
| [apps/realestate](apps/realestate/) | Real Estate Tools: market map, toolkit, Triple X planner, calculator. Copied from wealthbuilders-tools by `npm run sync:realestate`; edit them there. |
| [apps/inspect](apps/inspect/) | Page Inspector. The one site with a Worker script: `/api/fetch` fetches pages for the browser to analyze. |

## Tests

`npm test` runs every site's unit tests with Node's built-in runner. `npm run test:e2e` runs the browser tests (needs `npm install` once for Playwright).

## Run locally

Any static server works, for example `npx serve apps/home/public`. To run it the way Cloudflare will: `npx wrangler dev --config apps/home/wrangler.jsonc`.
