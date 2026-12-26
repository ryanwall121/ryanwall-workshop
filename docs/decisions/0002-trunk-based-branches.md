# 0002. One long-lived branch, short branches off it

**Status:** Accepted. Reason taken from [docs/github-standards.md](../github-standards.md), "Branches".

## Context

Teams that ship on a schedule often keep `develop` and `release` branches. These sites ship whenever a change is ready.

## Decision

GitHub Flow: `main` is always live, every change is a short branch and a pull request, and branches are deleted after they merge.

## Why

An extra long-lived branch would be one more place for code to go stale. A branch that lives more than a few days should probably be two pull requests.

## Consequences

- `main` has to be deployable at every commit, so every check runs before merge.
- Unfinished work can't sit on `main`. It waits on its branch, or ships behind a switch.
