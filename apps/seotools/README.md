# SEO Tools

Live at https://seotools.ryanwallworkshop.com/. One hub per topic: the hub page (`public/index.html`) lists the tools, and each tool is a folder under `public/` with its own page. Future SEO tools go in as new folders and a new card on the hub.

| Tool | Path | Files |
|---|---|---|
| Page Inspector | `/page-inspector/` | `public/page-inspector/`, plus the fetcher in `src/` |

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

Not covered in code: a script outside a browser can still call `/api/fetch` directly. Add a Cloudflare rate limiting rule on `/api/*` (setup step 7 below).

## Tests

```
npm test            # unit tests, Node's built-in runner, no dependencies
npm run test:e2e:seotools  # real browser via Playwright; set PW_CHANNEL=chrome to use installed Chrome
```

The end-to-end test runs the real Worker handler with the internet swapped for a fixture page (`test/fixtures/contractor.html`) that has known problems planted in it, then checks the UI finds each one. It starts on the hub and follows its link to Page Inspector, so a broken hub link fails too. It also saves desktop and mobile screenshots to `test/` (git-ignored).

What broke along the way: [FIXLOG.md](FIXLOG.md).

## Cloudflare setup

Same as any sample site in [docs/cloudflare-setup.md](../../docs/cloudflare-setup.md) (Worker name `rww-seotools`, root directory `apps/seotools`, custom domain `seotools.ryanwallworkshop.com`), plus:

7. **Rate limit the fetcher.** Dashboard > ryanwallworkshop.com > **Security** > **WAF** > **Rate limiting rules** > **Create rule**. If incoming requests match: Hostname equals `seotools.ryanwallworkshop.com` AND URI Path starts with `/api/`. Characteristics: IP. When rate exceeds: 20 requests per 1 minute (the free plan's options may differ; pick the closest). Action: Block for 1 minute. Deploy.
