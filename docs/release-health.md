# Release health

Every merge to `main` deploys. CI checks a pull request before it merges, but it checks a copy of the site on a test machine. Release health checks the real thing: the live sites, on Cloudflare's network, right after each release goes out. If a release made the sites slower, heavier or broken past an agreed line, it says so and opens a pull request that undoes the release.

Problems should be found from data, not from someone emailing to say the page is broken.

## The four signals

Google's SRE book names four "golden signals" for watching any service. For a website's front end they mean:

| Signal | What it means here | Where it's measured |
|---|---|---|
| **Latency** | How long the page takes: time to first byte (TTFB), Largest Contentful Paint (LCP), layout shift (CLS), and how long scripts block the main thread | This check, in a test browser, after every release |
| **Errors** | JavaScript errors, requests that fail or return 4xx/5xx, and Content-Security-Policy blocks | This check |
| **Saturation** | How close a page is to its budget: total page weight, script weight, number of requests | This check |
| **Traffic** | How many people visit | Cloudflare Web Analytics, from real visitors. A test browser is one visitor, so it can't measure this |

A test browser also can't measure Interaction to Next Paint (INP), because nobody clicks anything. Real-visitor INP and LCP come from Cloudflare Web Analytics too. This check is the fast alarm after a release. Real-visitor data is the slower, truer picture over days.

## The targets

They live in [`scripts/release-health/slo.json`](../scripts/release-health/slo.json). SLO means service level objective: the line we agree a page should stay on the right side of.

**Fixed limits, on every checked page:**

- TTFB 800 ms, LCP 2.5 s, CLS 0.1. These are Google's "good" lines.
- Long tasks 200 ms in total, past the first 50 ms of each. The same idea as Total Blocking Time.
- Zero JavaScript errors, zero failed requests, zero CSP violations.
- Page weight 1,000 KB, scripts 200 KB, 60 requests.

**Regressions, compared with the release before:** a page also fails if it got worse by both a percent and an amount, for example LCP 25% and 300 ms slower. Needing both keeps noise out: a tiny page doubling from 10 KB to 20 KB isn't a problem, and a 20 ms wobble on a slow page isn't either.

**Known slow pages** (the housing market map, which already has a Lighthouse exception in `lighthouserc.cjs`) warn on speed instead of failing. Errors still fail on every page, known slow or not.

Loosening a target needs its own pull request that says why, the same rule as the CI checks in [github-standards.md](github-standards.md).

## How a check runs

`.github/workflows/release-health.yml` starts when the Release workflow finishes tagging a deploy.

1. **Wait for the deploy.** Cloudflare deploys `main` on its own, so there's no deploy step to wait on. `wait-for-deploy.mjs` fetches each file the release changed from the live site until it matches the repo, then moves on. HTML is compared with Cloudflare's analytics tag removed, since Cloudflare adds that at the edge. After 10 minutes it measures anyway and marks the deploy as unconfirmed.
2. **Measure.** `check.mjs` loads each page in `slo.json` three times in Chromium, each in a fresh browser with an empty cache, on a phone-sized screen with the CPU slowed 4x. Timings and weights take the middle run. Errors take the worst run, because an error that shows up once in three loads is still an error visitors see.
3. **Compare.** Against the fixed limits, and against the previous release's results, which are saved on each GitHub Release as `release-health.json`.
4. **Report.** The table goes in the run summary, in that release's notes on GitHub, and on the release as `release-health.json` for next time.
5. **If a page fails:** the run goes red (so GitHub emails), and a branch `revert/<tag>` with a revert of every PR in that release is opened as a pull request, with the table in its description. CI runs on it like any other PR.

**Nothing rolls back by itself.** A slow release might be a vendor's outage, not our code, and a person should make that call. The revert PR makes the safe choice one review and one merge away. For a real outage, roll back in Cloudflare first (seconds), then merge the revert so the next deploy doesn't bring the problem back. Both steps are in [github-standards.md](github-standards.md), "Rolling back".

## Running it yourself

```
npm run health            # the live sites, against the fixed limits
npm run health -- --baseline path/to/release-health.json   # also compare with an earlier result
npm run health:local      # the sites from this checkout: every page loads with no errors (CI runs this)
npm run test:e2e:release-health   # plants each kind of problem in a test page and checks the collector catches it
```

Results go to `test-results/release-health/`. The Actions tab also has a "Run workflow" button on Release health, which checks what's live now.

## What broke while building it

- **CLS read 0 on every page.** The first version emulated a phone with Playwright's `isMobile` setting. In that mode Chrome marks every layout shift as coming right after user input, and shifts after input don't count toward CLS, so a page that jumped 300 px scored a perfect 0. Found by the planted shift in `test/release-health.e2e.mjs`. Fix: a phone-sized viewport with touch, without `isMobile`. The housing map then reads about 0.7, in line with its known Lighthouse exception.
- **A failed font load counted twice.** Chrome logs a console error for every failed request, so one missing file showed up as a failed request and a JavaScript error. Console lines that start with "Failed to load resource" are now skipped, since the request itself is already counted. The planted missing image in the e2e test checks for exactly one failure.

## What it doesn't do yet

- **Real-visitor numbers.** Traffic and real-visitor LCP and INP are in the Cloudflare dashboard but aren't pulled into this report or compared release to release.
- **Every page.** It checks eight pages that stand for each site's templates, not every URL.
- **Alerts between releases.** It runs after each release. A problem that starts on a quiet day (a third-party script changes on its own) waits for the next release, or someone pressing "Run workflow".
