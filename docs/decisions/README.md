# Decision log

Short records of why the workshop is built the way it is, one decision per file. Each says what was decided, what else was considered, and what it costs. When a decision changes, the old record stays and a new one says what replaced it, so the reasoning is never lost.

The format is an Architecture Decision Record (ADR): context, decision, consequences. A record marked **Draft** has a reason that still needs Ryan's words.

| # | Decision | Status |
|---|---|---|
| [0001](0001-plain-html-no-framework.md) | Plain HTML, CSS and JavaScript, no framework or build step | Draft |
| [0002](0002-trunk-based-branches.md) | One long-lived branch (`main`), short branches off it | Accepted |
| [0003](0003-squash-merges.md) | Squash merges only | Accepted |
| [0004](0004-calendar-versions-for-sites.md) | Dated release tags for the sites | Accepted |
| [0005](0005-one-stylesheet-for-home.md) | One stylesheet for the home page | Accepted |
| [0006](0006-lint-for-bugs-not-style.md) | Linters check for bugs, not style | Proposed |

To add one: copy the most recent file, take the next number, and add a row here in the same pull request as the change it explains.
