# WordPress promotion runbook

How a change moves from a laptop to a live WordPress site: local, dev, staging, production. What moves in which direction, how the database and media are handled, and how to roll back.

The sites in this repo are static, so a rollback there is just older files. WordPress is harder. Code lives in Git, but content, settings and plugin data live in a database that keeps changing while you work. Most WordPress deploy trouble comes from treating the database like code.

This is the promotion process for a team managing several WordPress sites. The case study at the end is a production fix I shipped in 2025, and a lot of this runbook comes from what that fix taught me.

## The one rule

**Code moves up. Content moves down.**

| What | Where it lives | Direction |
|---|---|---|
| Theme, custom plugins, mu-plugins, config | Git | Up: local, dev, staging, production |
| Third-party plugins | Git (or Composer), pinned versions | Up, same as code |
| Posts, pages, settings, users, plugin data | Database | Down: production is the source of truth |
| Uploads (images, PDFs) | `wp-content/uploads` or offloaded storage | Down |
| Secrets (`wp-config.php` keys, API tokens) | Each server only | Never moves |

Nobody edits code on production, and nobody copies a staging database over production. If those two never happen, most of the scary failures can't happen.

## Environments

| Environment | Purpose | Data |
|---|---|---|
| Local | Build and break things | Recent production copy, or a trimmed one |
| Dev | Shared integration; several people's work together | Refreshed from production on a schedule |
| Staging | Dress rehearsal. Same server setup, PHP version, caching and plugins as production | Refreshed from production right before each test |
| Production | The real site | The source of truth |

Staging is only useful if it matches production. Same PHP and MySQL versions, same object cache, same CDN rules, and a database about the same size. A query that's fine on 2,000 rows can fall over on 55,000.

## Before any release

- [ ] The change is merged in Git and tagged. The tag is what gets deployed.
- [ ] Fresh backup of the production database and uploads, with the time noted. Check that the file isn't empty.
- [ ] If the release changes the database (new table, new index, data migration, plugin update that migrates data), write down the change **and the exact undo** before starting.
- [ ] Note the current numbers in monitoring: error rate, response time, Apdex. Those are what "better" or "worse" get measured against.
- [ ] Pick a quiet time and tell whoever needs to know.

## Promote: dev to staging

1. **Refresh staging from production.**
   ```
   # on production
   wp db export prod-$(date +%F).sql
   # on staging
   wp db import prod-YYYY-MM-DD.sql
   wp search-replace 'https://www.example.org' 'https://staging.example.org' --all-tables --precise
   wp cache flush
   ```
   Use `wp search-replace`, not a text editor or plain SQL. WordPress stores a lot of settings as PHP serialized data, which records the length of each string. Change a URL by hand and the length is wrong, and that setting quietly breaks. WP-CLI fixes the lengths.
2. **Media.** Copy uploads down (`rsync`), or point staging at production's uploads so you don't copy gigabytes each time. Staging never writes back.
3. **Deploy the tagged code** to staging.
4. **Run the database change**, if there is one, the same way it will run on production.
5. **Test.** Click through the pages the change touches and a short list of key pages (home, a form, a donation or checkout flow, search). Check the browser console for errors. Compare response times and slow queries to production.

## Promote: staging to production

1. Take the backup (above). Don't skip it because staging went fine.
2. Deploy the same tag that passed staging.
3. Run the database change, if any.
4. Clear caches: object cache, page cache, CDN.
5. **Watch for 30 minutes.** Error rate, response time, Apdex, and the pages you changed. Most bad releases show up in the first few minutes.

## Rollback

Decide which kind of rollback before you need it.

- **Code only:** deploy the previous tag. Safe and quick.
- **Database change, nothing written since:** run the undo you wrote down. For an index, that's dropping it, which loses no data.
- **Database change, and the site has taken new content since** (comments, form entries, orders, edits): **don't restore the old backup.** It would erase everything written in between. Fix forward instead, or restore only the tables the change touched.
- **Media:** usually additive, so it rarely needs a rollback.

A backup you've never restored is a guess. Restore one on staging now and then, and time it.

## Case study: a slow query, an index, and a scare on staging

**Setting:** A Focus on the Family WordPress site, May 2025. Pages were slow and the server error rate was close to 100%.

**What I measured first.** New Relic traced the slowness to one database query from Toolset (a plugin for custom fields and views). To build a view, it searched `wp_postmeta`, the table where WordPress keeps custom field data, for a particular key and value. That table had about 55,000 rows, and the query had nothing to narrow the search, so MySQL read every row, on every request that needed that view.

**The fix.** A composite index on `wp_postmeta` covering `meta_key` and `meta_value`. An index is a sorted lookup table that lets the database jump to the matching rows instead of reading all of them, like a book index versus reading the whole book. "Composite" means it sorts on both columns together, which matches what the query asks for. `meta_value` is a `LONGTEXT` column, so MySQL can only index the start of it, a set number of characters. That's enough to narrow the search.

This is the index from the case study. Another site should size the prefixes to its own data and its MySQL version's index limits.

```sql
ALTER TABLE wp_postmeta
  ADD INDEX idx_meta_key_value
  (meta_key(191), meta_value(191));

-- The undo. Dropping an index deletes no data.
ALTER TABLE wp_postmeta DROP INDEX idx_meta_key_value;
```

**The scare.** The first try on staging looked like it had wiped the site's calls to action: the page still had room for them, but the content didn't show. That's what a backup is for. I stopped, restored staging from the backup, and rebuilt it carefully, checking the CTAs as I went.

**Proving it before production.** `EXPLAIN` asks MySQL how it plans to run a query without running it. I ran the slow query through it on staging, with the index, and on production, without it. Production's plan was a full table scan. Staging's used the index. Same query, same data size, different plan. That's the proof the index would help on production too.

**Production, May 21, 2025.** Backup, add the index, turn on Redis object cache (which keeps the results of repeated queries in memory so many requests skip the database), then watch.

| | Before | After |
|---|---|---|
| Server error rate | about 98.7% | under 1% |
| Server response time | about 2.5 s | about 1.0 s |
| Apdex (0 to 1, user satisfaction) | about 0.02 | about 0.55 |

**What it taught me, and where it shows up above:**

- **Measure first.** Monitoring pointed at one query. Without it, the guess would have been "more server."
- **Staging has to match production**, data size included. The slow query only hurt at production scale.
- **Write the undo before the change.** An index is one of the safest database changes there is because the undo loses nothing. Not every change is that kind.
- **A scare on staging is the system working.** The backup turned a bad moment into a delay.
- **Compare plans, not feelings.** `EXPLAIN` on both servers showed the fix would carry over before production was touched.
- **Watch after deploying**, with the before numbers written down, so "it's better" is a number.
