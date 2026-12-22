## What changed

<!-- One or two sentences a non-developer could follow. What will a visitor notice? -->

## Why

<!-- The problem or request behind it. Link the issue if there is one. -->

## Sites affected

- [ ] Home (ryanwallworkshop.com)
- [ ] SEO Tools (seotools.)
- [ ] Real Estate Tools (realestate.)
- [ ] Component Library (components.)
- [ ] Shared files (`apps/home/public/styles.css`, `_template`): check every site, not just the one you changed
- [ ] None (docs, tests, CI)

## How I checked it

<!-- What you ran and what you looked at. "npm test passed" plus what you checked by hand. -->

- [ ] `npm test`
- [ ] Browser tests for the sites above (`npm run test:e2e:home`, `test:e2e:case-studies`, `test:e2e:seotools`, `test:e2e:schema-builder`, `test:e2e:redirects`, `test:realestate`, `test:e2e:components`)
- [ ] `npm run test:a11y`
- [ ] `npm run copy-check` if page text changed
- [ ] Keyboard only: Tab through the change, focus is visible, nothing traps focus
- [ ] Screen reader (NVDA on Windows) if the change adds or changes something interactive
- [ ] Phone width (about 390 px) and dark mode

## Risk and rollback

<!-- What could break, and how to undo it. Usually: "Revert this PR; Cloudflare redeploys main." -->
<!-- Anything that can't be undone by a revert (data, DNS, Cloudflare settings) goes here in plain words. -->

## Fix log

- [ ] Something broke while building this, and I added it to the site's `FIXLOG.md`
- [ ] Nothing worth logging
