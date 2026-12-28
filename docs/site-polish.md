# Site polish: what every page has, and why

The small things visitors and search engines notice. `npm test` checks all of them on every page
of every site (`test/site-polish.test.js`), so a new page that forgets one fails the build.

| Item | What it does | Where |
|---|---|---|
| Favicon set | The RW icon in browser tabs, bookmarks, Google results and phone home screens | `favicon.svg`, `favicon.ico`, `apple-touch-icon.png`, `icon-*.png` from `npm run icons` |
| Web manifest | Name, colors and icons used when someone adds the site to a phone home screen | `site.webmanifest` |
| theme-color | Tints the browser bar on phones to match the page, light and dark | `<meta name="theme-color">` |
| Title and description | What shows in Google results. Titles under 60 characters, descriptions 50 to 160 | `<title>`, `<meta name="description">` |
| Canonical URL | Tells Google which URL is the real one for the page, and must match the sitemap | `<link rel="canonical">`, `sitemap.xml` |
| Share card | The preview image and text in Slack, LinkedIn, X, iMessage | `og:*` and `twitter:card` tags, `og.png` (1200x630) from `npm run share-images` |
| Structured data | JSON-LD that tells Google what the page is (a tool, a site, its author) | `<script type="application/ld+json">` |
| Sitemap | Every page, each with the date its content last changed. Update `lastmod` when you edit a page | `sitemap.xml` |
| 404 page | A real "not found" page that search engines are told to skip, with the shared header and footer | `404.html` with `noindex` |
| Contact | A Contact link in the shared footer, and `security.txt` for security reports. Both use `EMAIL` in `scripts/site-header.mjs` | footer, `.well-known/security.txt` |
| Security headers | Tell browsers what the page may load and do | `_headers` |

## The favicon

The two-tone RW mark (Ryan picked it on 2026-12-07; the options are in `scripts/icons/icon.mjs`).
Change the design in `scripts/icons/style.mjs`, then run `npm run icons && npm run share-images`.
The SVG switches to lighter colors when the browser is in dark mode. The letters are outlines of
Inter ExtraBold, so every device draws the same shapes.

Every site serves its own copy because each subdomain is its own site to a browser and to Google:
browsers ask each host for `/favicon.ico`, and Google picks the icon for search results from each
host's home page.

## Still open

- **HSTS** is on, `max-age=86400` (one day), in every site's `_headers`. Always Use HTTPS is already on in Cloudflare. Raise the lifetime later if nothing breaks. No `includeSubDomains` yet, so each host opts in on its own.
- **security.txt** expires 2027-12-01 on every site. The unit tests fail once it has, so renew the date before then.
- **Person structured data** on the home page has only the name and URL. `sameAs` links (GitHub,
  LinkedIn) and a job title can go in once Ryan's bio and links are final.

## Fix log

### 2026-12-07: The favicon's letters depended on the visitor's fonts
- **Problem:** `favicon.svg` drew "RW" with `<text>` in `system-ui`, so Windows, Mac and Android each drew
  different letters, and rasterizing it for `.ico` and PNGs would have baked in whatever font the build machine had.
- **Fix:** Traced the two letters from Inter ExtraBold into SVG paths once (`scripts/icons/mark.mjs`).
- **Guard:** The test fails if any `favicon.svg` contains `<text>`.

### 2026-12-07: Subdomains had no /favicon.ico
- **Problem:** seotools and realestate linked to the home page's SVG favicon. Browsers and crawlers still ask
  each host for `/favicon.ico`, which returned the 404 page, and Safari and older browsers don't use SVG favicons.
- **Fix:** Each site now has the full set, with relative links.

### 2026-12-07: new-site.mjs would have corrupted the template's images
- **Found by:** Reading the script before adding PNGs to `apps/_template`. It read every file as text to fill in
  `__SLUG__`, then wrote it back, which mangles binary files.
- **Fix:** It only fills in text files now (`TEXT` pattern). The test checks the pattern skips `.png` and `.ico`.

### 2026-12-07: Manifest name too long for a phone home screen
- **Found by:** The new test. "Real Estate Tools" is 17 characters; home screens cut labels off around 12.
- **Fix:** `short_name` overrides in `make-icons.mjs` ("Real Estate", "Workshop").

### 2026-12-13: Real estate hub had a stray `</ul></li>` after the last card
- **Found by:** Adding screenshots to the hub cards. The Triple X card closed with `</li></ul>` and then an extra `</li>`, left over from an earlier edit. Browsers repaired it silently, so nothing looked wrong.
- **Fix:** Removed the extra tags.

### 2026-12-13: A theme picked on the home page didn't carry over to the subdomains
- **Problem:** The choice was saved in `localStorage`, which is separate for every subdomain, and the subdomain pages had no switch of their own.
- **Fix:** `site-theme.js` keeps the choice in a cookie on `ryanwallworkshop.com` that every subdomain can read, and the shared header now has the switch. `npm run headers` copies the file into each site; the header test fails if a copy drifts or a page loads it after its stylesheets.

### 2026-12-27: 404 pages had no way around the site
- **Problem:** The five 404 pages were written before the shared header and footer, so they had neither, and they ignored a saved light or dark choice. The header test skipped them.
- **Fix:** They carry the shared markers now, and `npm run headers` covers `apps/components/static` too. A test checks all of them.
- **Also:** Sitemap dates were stale (the home page still said 2026-12-07) and the SEO Tools hub had none. The case studies showed a breadcrumb link but had no breadcrumb data.
