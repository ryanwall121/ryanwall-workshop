# SEO Tools

Live at https://seotools.ryanwallworkshop.com/. One hub per topic: the hub page (`public/index.html`) lists the tools, and each tool is a folder under `public/` with its own page. Future SEO tools go in as new folders and a new card on the hub.

| Tool | Path | Files |
|---|---|---|
| Page Inspector | `/page-inspector/` | `public/page-inspector/`, plus the fetcher in `src/` |
| Local Business Schema Builder | `/local-business-schema/` | `public/local-business-schema/` (browser only, no server code) |
| Redirect Mapper | `/redirect-mapper/` | `public/redirect-mapper/` (browser only, no server piece) |

## Page Inspector

Paste a URL and get what a search engine sees: the redirect chain, a pixel-measured search snippet preview, the heading outline, structured data with property checks, local SEO checks (tap-to-call, schema phone vs. page phone), and a weighted score. Each run is saved in your browser, so the next check of the same URL tells you what changed. Every result is a shareable link (`?url=`), and the report copies out as Markdown for a ticket or a client email.

### How it works

```
browser                                   Cloudflare Worker (src/worker.js)
-------                                   ---------------------------------
app.js  -- GET /api/fetch?url=... ----->  guard.js checks the URL (scheme, port, private IPs, own domain)
                                          fetches with redirect: 'manual', re-checks every hop
        <-- JSON: chain, headers, body -  stops at 6 redirects, 10 seconds or 3 MB
DOMParser (no scripts run, no images load)
extract.js  -> plain "facts" object       the only module that touches the DOM
checks.js   -> findings + score           pure functions
schema.js   -> JSON-LD parse and checks   pure functions
serp.js     -> snippet preview            canvas measureText + binary search on word breaks
history.js  -> IndexedDB, diff of runs    diffRuns() is pure
```

Browsers can't read other sites' HTML (CORS), so a small server piece is unavoidable. Keeping it to "fetch and return" and doing all analysis in the browser keeps the Worker tiny and the logic testable.

#### Safety

A URL fetcher on the public internet is a classic SSRF target. Layers, in order:

1. `guard.js` refuses non-http(s) schemes, credentials in URLs, non-standard ports, raw IPs (private ones get a specific message), `localhost` and `.local`/`.internal`-style names, and this site's own domain. It leans on the WHATWG URL parser, which already turns tricks like `http://2130706433/` and `http://0x7f.1/` into `127.0.0.1`.
2. Redirects are followed by hand, so a public URL that redirects to `169.254.169.254` is caught before the second request.
3. Cloudflare Workers can't connect to private networks in the first place. The guard is the second layer, and it gives a clear message.
4. Only same-origin browser requests are accepted (`Sec-Fetch-Site`), and there are no CORS headers, so other websites can't use the proxy from their visitors' browsers.
5. Only an allowlist of response headers is passed back (no `set-cookie`).
6. The page has a strict Content-Security-Policy, all page content is inserted as text, never HTML, and DOMParser doesn't run scripts.

A script outside a browser can still call `/api/fetch` directly. The Worker already limits that to 20 inspections per IP per minute (`FETCH_LIMIT` in `wrangler.jsonc`). The 21st call returns 429. A dashboard WAF rule is optional extra cover, not the only limit. Setup step 7 below is that optional rule.

## Local Business Schema Builder

A form that writes LocalBusiness JSON-LD for a contractor or any local business, with the checks running as you type. Each check names its source: Google's docs (required fields are "Fix", recommended ones "Check"), schema.org (wrong value types), or common practice (labeled as such, never presented as a Google rule). Rules come from Google Search Central's local business, organization and review snippet pages, all last updated 2026-09-08, and schema.org's vocabulary as of 2026-12-13.

```
app.js            wires the form; one state object, re-rendered once per animation frame
js/build.js       state -> JSON-LD; keeps typed coordinate digits (38.83390 stays 38.83390)
js/checks.js      state -> findings with level, source and doc link; some carry a one-click fix
js/hours.js       weekly grid <-> openingHoursSpecification (groups days that share hours)
js/import.js      pasted markup -> state, reusing Page Inspector's JSON-LD parser
js/share.js       state <-> URL fragment, compressed with CompressionStream
js/highlight.js   JSON tokens for the code view (inserted as text, never HTML)
js/geo.js         "38.83390, -104.82136" or a Maps link -> lat and lng
js/types.js       the type list (every schema.org HomeAndConstructionBusiness subtype)
```

Decisions worth knowing:
- **Service-area businesses:** the street can be blank. Google's docs say to give as many address fields as you have; hiding the street to match a Business Profile is a common habit, and the note says it's a habit.
- **areaServed:** valid schema.org, not in Google's local business docs. It's offered, with a note saying exactly that. ZIP codes go out as `GeoShape` with `postalCode`, states as `State`, everything else as `City`, all in areaServed's range.
- **No review fields:** Google doesn't show stars for reviews a business hosts about itself.
- **Privacy:** the form saves to localStorage on the visitor's device. Share links put the data in the URL fragment, which browsers don't send to servers.

## Redirect Mapper

Paste the old site's URLs and the new site's URLs (one per line, a sitemap.xml, or a crawler CSV with an Address column). It pairs each old URL with its most likely new one, scores the pair, lets you fix any pair by hand, and writes the redirects for Apache, Nginx, Cloudflare `_redirects`, Cloudflare Bulk Redirects, the WordPress Redirection plugin, or a plain CSV. Lists and hand-picked fixes are saved in the browser (localStorage), nowhere else.

### How it works

```
app.js     -- lists --> worker.js (Web Worker, so 10,000 URLs never freeze the page)
                          urls.js   parse URLs, sitemaps, crawler CSVs; tokens and slugs   pure
                          match.js  inverted index + scoring                               pure
           <-- matches --
rows.js    matches + hand-picked overrides + cutoff -> table rows                          pure
formats.js rows -> .htaccess / nginx / _redirects / Bulk CSV / Redirection CSV / CSV       pure
fuzzy.js   the home page's Ctrl+K matcher, reused for the "pick a target" search box
```

Scoring: same path = 100; same last segment in a different folder = 95 to 99; otherwise shared words weighted by rarity (IDF, the slug's words count double) plus a letter-trigram comparison of the slugs for typos. Each old URL is only scored against the 40 new URLs that share the most rare words or trigrams with it, found through an inverted index, so 10,000 x 10,000 takes about 4 seconds instead of 100 million comparisons.

`fuzzy.js` is a copy of `apps/home/public/js/fuzzy.js` (each site only loads scripts from its own origin). A unit test fails if the two drift apart.

### Format notes (each checked against the linked docs on 2026-12-13)

- **Apache**: `RewriteRule` with an anchored pattern, not `Redirect 301`, which matches prefixes (`/roof` would also catch `/roof-repair`). No leading slash in `.htaccess` patterns ([docs](https://httpd.apache.org/docs/2.4/rewrite/htaccess.html)). Old URLs with a query string get a `RewriteCond %{QUERY_STRING}` and `QSD` so the old query isn't copied onto the new URL ([flags](https://httpd.apache.org/docs/2.4/rewrite/flags.html)). Targets containing `%` or `$` are left out, since those are backreferences in a substitution.
- **Nginx**: `map $uri` (decoded path, both slash spellings) and `map $request_uri` for query-string URLs, then two `if (...) { return 301 ...; }` lines in the server block ([map](https://nginx.org/en/docs/http/ngx_http_map_module.html)). Map keys ignore case, so case-only changes (`/About` to `/about`) are left out; they'd loop.
- **Cloudflare `_redirects`**: `source destination code`, 2,000 static rules max, no query-string matching ([docs](https://developers.cloudflare.com/workers/static-assets/redirects/)).
- **Cloudflare Bulk Redirects CSV**: no header row, source without scheme or query string, full target URL ([docs](https://developers.cloudflare.com/rules/bulk-redirects/reference/csv-file-format/)).
- **Redirection plugin**: `source,target,regex,code` with regex `0`; only 301 to 307 ([docs](https://redirection.me/support/import-export-redirects/)). The docs don't say whether a header row is allowed, so none is written.
- Unverified: whether Cloudflare `_redirects` matches a percent-encoded source against the encoded or decoded request path. Sources are written as they appear in the list.

## Tests

```
npm test            # unit tests, Node's built-in runner, no dependencies
npm run test:e2e:seotools  # real browser via Playwright; set PW_CHANNEL=chrome to use installed Chrome
npm run test:e2e:schema-builder  # the schema builder in a real browser: fill, fix, copy, reload, share link, import
npm run test:e2e:redirects # Redirect Mapper only: sample lists, a hand pick, every export, a 10,000-row run, axe scan
```

The end-to-end test runs the real Worker handler with the internet swapped for a fixture page (`test/fixtures/contractor.html`) that has known problems planted in it, then checks the UI finds each one. It starts on the hub and follows its link to Page Inspector, so a broken hub link fails too. It also saves desktop and mobile screenshots to `test/` (git-ignored).

What broke along the way: [FIXLOG.md](FIXLOG.md).

## Cloudflare setup

Same as any sample site in [docs/cloudflare-setup.md](../../docs/cloudflare-setup.md) (Worker name `rww-seotools`, root directory `apps/seotools`, custom domain `seotools.ryanwallworkshop.com`), plus:

7. **Optional dashboard rate limit.** The Worker already rate-limits `/api/fetch`. If you also want a WAF rule in front of it: Dashboard > ryanwallworkshop.com > **Security** > **WAF** > **Rate limiting rules** > **Create rule**. If incoming requests match: Hostname equals `seotools.ryanwallworkshop.com` AND URI Path starts with `/api/`. Characteristics: IP. When rate exceeds: 20 requests per 1 minute (the free plan's options may differ; pick the closest). Action: Block for 1 minute. Deploy.
