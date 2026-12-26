# GitHub standards

How code gets from an idea to the live sites in this repo: branches, pull requests, the checks every change has to pass, and how releases get named and rolled back.

The workshop is mostly a one-person repo, but these rules are written the way I'd run them for a team. The tools don't care how many people use them, and setting them up early is cheaper than adding them after something breaks.

## The short version

1. `main` is always live. Cloudflare deploys it on every push.
2. Nobody pushes to `main`. Every change is a short-lived branch and a pull request.
3. A pull request merges only when CI is green: unit tests, browser tests, an accessibility scan and Lighthouse.
4. Merges are squashed, so `main` has one commit per pull request.
5. Every merge to `main` gets a release tag (`v2026.12.09`) and release notes, written automatically.
6. Rolling back means going to the last good tag: instantly in Cloudflare, then for good with a revert PR.

## Branches

This is GitHub Flow, sometimes called trunk-based development: one long-lived branch (`main`) and short branches off it. No `develop` or `release` branches. Those exist for teams that ship on a schedule. These sites ship whenever a change is ready, so an extra branch would just be one more place for code to go stale.

Name branches by the kind of change:

| Prefix | For | Example |
|---|---|---|
| `feature/` | Something new | `feature/plugin-inventory` |
| `fix/` | Something broken | `fix/map-layout-shift` |
| `docs/` | Docs only | `docs/release-process` |
| `chore/` | Tooling, dependencies, CI | `chore/update-playwright` |
| `sync/` | The weekly real estate sync bot | `sync/realestate-2026-12-14` |

Keep branches small and short. A branch that lives more than a few days should probably be two pull requests. Delete the branch after it merges (the repo does this automatically).

## Pull requests

Every PR uses the template in `.github/pull_request_template.md`. It asks for:

- **What changed and why**, in words a non-developer could follow.
- **Which sites it touches.** `apps/home/public/styles.css` is loaded by every site, so a change there needs every site checked.
- **How it was checked**, including keyboard and screen reader checks for anything interactive. Automated scans catch about a third to half of accessibility problems. The rest takes a person.
- **Risk and rollback.** Most changes undo with a revert. Anything that can't (data, DNS, Cloudflare settings) gets spelled out.
- **Fix log.** If something broke along the way, it goes in that site's `FIXLOG.md`. That log is the real record of how the code got where it is.

Title: a plain sentence that starts with a verb and says what a visitor would notice. "Fix layout shift on the housing map," not "map fixes" or "update index.html."

Merging: squash merge only. The PR title becomes the commit message on `main`, so the history reads like a changelog.

## Reviews and CODEOWNERS

`.github/CODEOWNERS` lists who reviews which files. GitHub requests their review automatically. Today it's all me, but the file marks the risky paths on purpose: CI and repo rules in `.github/`, the shared stylesheet, and the site template. A change to any of those can break pages that aren't in the diff.

On a team, the `main` ruleset would require one approving review and a code owner's approval. Solo, GitHub won't let you approve your own PR, so those two settings are off and the automated checks do the gatekeeping. Turning them on later is two switches.

## Checks (CI)

`.github/workflows/ci.yml` runs on every pull request and every push to `main`.

| Check | What it does | Catches |
|---|---|---|
| Unit tests | `npm test`: the pure JavaScript modules, plus a check that every page has its title, canonical, share image and icons | Logic bugs, missing SEO tags |
| Browser tests | Each site in real Chromium (Playwright) with the production Content-Security-Policy applied | Pages that break in a browser, CSP mistakes, layout shift, keyboard focus bugs |
| Accessibility scan | `npm run test:a11y`: axe-core on every page, in light and dark mode, against WCAG 2.2 A and AA | Low contrast, missing labels, bad ARIA, missing alt text |
| Copy check | `npm run copy-check`: reads the visible text of every page (plus titles, meta descriptions and alt text) and lists em dashes, banned words like "leverage" and "seamless", "not X, it's Y" lines and other AI writing tells. It reports with file and line and never edits a page. False positives go in `scripts/copy-check/allow.json` with a reason | Copy that reads like a chatbot wrote it |
| Lint | ESLint for bugs (unused code, `==` slips, accidental globals), Stylelint for CSS mistakes, and `tsc` checking the JSDoc types in the shared modules. Rules that only argue about style are off; see [docs/decisions/0006-lint-for-bugs-not-style.md](decisions/0006-lint-for-bugs-not-style.md) | Typos in variable and custom property names, dead code, wrong argument types |
| Visual regression | Screenshots of each Component Library demo in light, dark, a 320 px screen and Windows high contrast, compared pixel by pixel with approved pictures. To approve a new look, run "Update visual baselines" on the branch | Unplanned changes to how a component looks |
| Cross-browser | The browser tests again in Firefox and WebKit (the engine behind Safari) | Code that only works in Chrome |
| Lighthouse | Each page 3 times on a simulated mid-range phone; the middle run counts | Slow pages, layout shift, SEO and best-practice regressions |

The Lighthouse bar (in `lighthouserc.cjs`):

- Performance, best practices and SEO scores at least 90. Accessibility at least 95.
- Largest Contentful Paint under 2.5 s, Cumulative Layout Shift under 0.1, Total Blocking Time under 200 ms. These are Google's "good" lines for Core Web Vitals.

If a check fails, the PR can't merge. Fix the code, not the check. Loosening a threshold needs its own PR that says why.

### Known exceptions

Writing down a known problem is better than quietly lowering the bar for everyone. When the checks were added on 2026-12-09:

- **The accessibility scan found three real contrast problems on day one** and they were fixed in the same PR: gold labels on the Triple X page (2.4:1, needs 4.5:1) and two dropdowns on the housing map in dark mode (1.8:1).
- **The housing map and Triple X pages fail the speed bar.** On a simulated phone the map shifts its layout after load (CLS about 0.49) and the Triple X chart does too (about 0.26). For those two pages only, the speed checks warn instead of fail, and they still have to pass accessibility, best practices and SEO. Each gets its own fix PR, and when it lands, the exception comes out of `lighthouserc.cjs`.

- **The home page's browser tests skip WebKit** (added 2026-12-26). The page loads clean in WebKit: no script errors and no CSP refusals. The problem is the test setup. Headless WebKit on Linux reports no paint timing, so the page's extras wait for their 3 second fallback; a view transition can stall rendering, after which every step times out; and Playwright's screenshots add a style that the page's CSP refuses. The Component Library, case studies and SEO tools run in WebKit, and Firefox runs everything. The fix is a ready signal the tests can wait on and a way to run the theme switch without a view transition in tests, in its own PR.

## Releases and tags

Every push to `main` deploys, so every push to `main` is a release. `.github/workflows/release.yml` tags it and writes release notes:

- **Tag format:** `v` plus the date in Mountain time, `v2026.12.09`. A second release the same day is `v2026.12.09.2`. This is calendar versioning. Version numbers like `2.3.1` promise something about compatibility, which matters for a library other code depends on. For websites, the useful question is "what was live on Tuesday," and a date answers it.
- **Release notes** list the merged PRs (grouped by label if they have one: `fix`, `feature`, `docs`, `ci`, `chore`) and which sites changed.
- Tags are made by the workflow, never by hand, so every tag is a commit that actually deployed.

## Rolling back

Two steps, fast first:

1. **Stop the bleeding (seconds).** Cloudflare keeps every deployed version of each Worker. Dashboard: Workers & Pages, pick the site, Deployments, then Rollback on the last good version. Or from a terminal: `npx wrangler rollback --name <worker-name>`.
2. **Make it stick (minutes).** Revert the bad PR on GitHub (the Revert button on the merged PR), let CI pass, and merge. Otherwise the next merge to `main` redeploys the bad code.

To see exactly what changed between two releases: `git diff v2026.12.08 v2026.12.09`, or the compare view on GitHub.

The static sites have no database, so a code rollback is a full rollback. For a site with a database, like WordPress, it isn't. That's the hard part, and it's what [wordpress-promotion.md](wordpress-promotion.md) is about.

## Repo settings (one-time setup)

These live in GitHub's settings, not in files, so they have to be turned on by hand:

1. **Settings > Rules > Rulesets > New ruleset > Import a ruleset**, and pick `.github/rulesets/main.json`. It protects `main`: no direct pushes, no force pushes, no deleting it, PRs need all seven checks green and up to date with `main`, review comments have to be resolved, squash merge only.
2. **Settings > General > Pull Requests:** turn off "Allow merge commits" and "Allow rebase merging," leave squash on, and turn on "Automatically delete head branches."
3. **Settings > Actions > General:** "Allow GitHub Actions to create and approve pull requests" on (the weekly sync needs it).

The check names in the ruleset have to match the job names in `ci.yml` exactly. Rename a job and the ruleset has to change with it, or PRs will wait forever on a check that no longer exists.

## Running the checks locally

```
npm ci
npm test
npm run test:e2e:home && npm run test:e2e:seotools && npm run test:realestate
npm run build:components && npm run test:e2e:components && npm run test:visual:components
npm run lint
npm run test:a11y
SITE=home npm run test:lighthouse     # or seotools, realestate, components (build it first)
```

On Windows PowerShell, set the site first: `$env:SITE="home"; npm run test:lighthouse`.
