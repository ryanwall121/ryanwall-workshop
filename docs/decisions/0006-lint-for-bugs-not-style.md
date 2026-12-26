# 0006. Linters check for bugs, not style

**Status:** Proposed, with the pull request that adds the Lint job.

## Context

The repo had no linter. Its code style is consistent already, and reformatting every file would bury real changes in noise.

## Decision

ESLint and Stylelint run with their recommended rules, which catch mistakes (unused code, invalid CSS values, unknown properties), plus a few bug-catching additions (`eqeqeq`, `prefer-const`, `no-implicit-globals`). No formatter and no style rules. Type checking runs through tsc on JSDoc comments, in loose mode, for the shared components and pure modules first.

## Consequences

- ESLint's first run found nine small problems. Stylelint's found one real bug: the card glow showing on every card before any mouse move, because `--lit` was a color in one place and an opacity in another.
- A new rule needs a reason in its pull request, the same as loosening a CI threshold.
- Strict type checking and more files can come later, one area at a time.
