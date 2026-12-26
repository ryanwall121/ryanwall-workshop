# Keeping this site in step with wealthbuilders-tools

The tools here are copies. The real files live in the private repo `ryanwall121/wealthbuilders-tools`,
where a GitHub Action refreshes the market data each quarter and opens a pull request there.
Merging that pull request changes the source, not this site.

`.github/workflows/sync-realestate.yml` closes the gap. Every Monday (or when started by hand from the
Actions tab) it copies the tools over with `scripts/sync-realestate.mjs`, runs the tests, and opens a pull
request here if anything changed. Merging that one updates the live site.

## One-time setup

1. **A read-only token for the private repo.** GitHub > Settings > Developer settings > Personal access
   tokens > Fine-grained tokens > Generate new token.
   - Name: `workshop sync (read wealthbuilders-tools)`
   - Expiration: 1 year (put a reminder on the calendar to renew it)
   - Repository access: **Only select repositories** > `wealthbuilders-tools`
   - Permissions: Repository permissions > **Contents: Read-only**. Nothing else. (GitHub adds
     Metadata: Read-only on its own.)
2. **Save it in this repo.** ryanwall-workshop > Settings > Secrets and variables > Actions >
   New repository secret. Name `WEALTHBUILDERS_TOOLS_TOKEN`, value the token.
3. **Let the workflow open pull requests.** ryanwall-workshop > Settings > Actions > General >
   Workflow permissions > tick "Allow GitHub Actions to create and approve pull requests".

The token can only read one repo. The workflow's own token (made fresh for each run) is what writes the
branch and opens the pull request, and it only reaches this repo.

## Without the token

Until the token is added, the Monday run skips with a note ("Sync skipped") instead of failing,
so it doesn't send a failure email. Sync by hand from a clone of both repos side by side:

```
node scripts/sync-realestate.mjs ../wealthbuilders-tools
```

then open a pull request with the result.

## Deploying

The `rww-realestate` Worker is connected to Workers Builds, so merging a change under `apps/realestate`
to main deploys it (the "Workers Builds: rww-realestate" check on the merge commit shows the result).
To deploy by hand instead:

```
npx wrangler deploy --config apps/realestate/wrangler.jsonc
```
