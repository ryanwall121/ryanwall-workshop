# 0001. Plain HTML, CSS and JavaScript, no framework or build step

**Status:** Draft. The decision is how the repo works today (see the README). The reasons below need Ryan's own words before this is marked Accepted.

## Context

The workshop is a set of small static sites on Cloudflare Workers. Most pages are content plus a few interactive tools.

## Decision

Write pages in plain HTML, CSS and JavaScript modules, served as written, with no framework and no build step. The Component Library is the one exception: it uses Vite to build its docs site, its library files and the WordPress plugin.

## Why

_Ryan: the reasons in your words. Possible ones to keep or cut: the files that ship are the files you read, there's nothing to upgrade or break between a commit and a deploy, pages stay small without effort, and the browser now does much of what frameworks were for._

## Consequences

- Shared markup like the header is copied into each page by a script (`npm run headers`) instead of a template system.
- Type checking runs on JSDoc comments (`npm run typecheck`), since there's no TypeScript build.
- A feature that needs a build, like the Component Library's bundle, gets its own site with its own build.
