# 0003. Squash merges only

**Status:** Accepted. Reason taken from [docs/github-standards.md](../github-standards.md), "Pull requests".

## Decision

Pull requests merge with squash only. The ruleset in `.github/rulesets/main.json` enforces it.

## Why

The PR title becomes the one commit on `main`, so the history reads like a changelog, and each release tag maps to a short list of whole changes.

## Consequences

- Reverting a change is one revert of one commit.
- The individual commits on a branch aren't kept on `main`. The pull request on GitHub still has them.
- PR titles matter: they're written as a plain sentence that says what a visitor would notice.
