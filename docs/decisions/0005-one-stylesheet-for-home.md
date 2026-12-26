# 0005. One stylesheet for the home page

**Status:** Accepted. Reason taken from the README ("one file on purpose").

## Decision

The home page's own styles live in one file, `apps/home/public/home.css`, next to the shared `styles.css`.

## Why

Fewer render-blocking requests before the first paint.

## Consequences

- The file is long, so each feature's rules are kept together in their own section. A selector can appear in more than one section, which is why Stylelint's duplicate-selector rule is off (see [0006](0006-lint-for-bugs-not-style.md)).
- Two features can collide by using the same custom property name. That happened with `--lit`, which was both a card glow's opacity and a slab's color; the linter caught it.
