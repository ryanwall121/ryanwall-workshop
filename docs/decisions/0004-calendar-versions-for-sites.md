# 0004. Dated release tags for the sites

**Status:** Accepted. Reason taken from [docs/github-standards.md](../github-standards.md), "Releases and tags".

## Decision

Every merge to `main` is a release, tagged with the date in Mountain time (`v2026.12.09`, then `v2026.12.09.2` for a second one that day). Tags are made by the Release workflow, never by hand.

## Why

Version numbers like `2.3.1` promise something about compatibility, which matters for a library other code depends on. For websites, the useful question is what was live on a given day, and a date answers it.

## Consequences

- Every tag is a commit that actually deployed, so rolling back means picking a tag.
- If the Component Library is ever published for other sites to install, it should get semantic versions of its own, because then compatibility does matter.
