# Intermittent white screens on Christian Counselors Network

**Status:** resolved at the end of August 2026. **Write-up by:** Ryan Wall. The full story, with the code and console output, is the [white screens case study](https://ryanwallworkshop.com/case-studies/white-screen/).

## Summary

From July 2026, the home page and both counselor search pages on Christian Counselors Network, Focus on the Family's directory of Christian counselors, sometimes loaded as a blank white page. It took three rounds over about a month to find everything wrong. There were five problems, not one: pages cut off partway through on the server, a cached copy of a broken page served to everyone, an inline script that crashed when a CSS block was missing, a plugin that couldn't write files on the host, and Bootstrap loaded twice.

## Impact

- **Who:** visitors looking for a counselor on the home page, keyword search and location search.
- **What they saw:** a blank page. Sometimes a refresh fixed it, sometimes it didn't. During one fix, the search pages also returned occasional 502 errors, and for a day the filter dropdowns didn't open.
- **How long:** from July to the end of August 2026, on and off.
- **Why it was hard to see:** it usually worked when someone went to check, so reports were hard to confirm.

## Timeline

Dates are as exact as the records allow.

| When | What happened |
|---|---|
| Jul 2026 | White screens start on the home and search pages. A total counselor count had been added to the search results shortly before. |
| Round 1 | Reproduced on my own screen after clearing the Pantheon site cache. View Source showed a 200 response that stopped partway through an inline script: no body, no closing tags. Comparing a broken and a working copy showed they split at Elementor's CSS print method. Switched Elementor to External File. That held for about two weeks. |
| Late Aug 2026 | Keyword search goes white again. The console shows `Uncaught TypeError: (intermediate value) is not iterable` on line 166, an inline script that builds button colors from the `#wp-custom-css` block. The block was missing from the page, and the response was a cache HIT, so Pantheon was serving the broken copy to everyone. |
| Round 2 | Made the color script handle a missing block. Set the two search pages to skip the cache (a NO_CACHE cookie rule). Every visit then hit WordPress, and the search pages started returning occasional 502s. The PHP log showed Perfmatters' Remove Unused CSS failing to write to `wp-content/cache`, which Pantheon doesn't allow. Turned Perfmatters off and the 502s stopped. |
| Next day | Filter dropdowns stop opening. Restoring an Elementor revision didn't help. The same Bootstrap 5.0.1 bundle was in both the theme's Header Scripts and Footer Scripts, so each click opened and closed the menu. Removed the header copy. |
| Round 3, end of Aug 2026 | Removed the seven live `%%COUNT%%` filter counts in both Toolset search Views and the total count in the loop. The white screens stopped and haven't come back. |

## Causes

1. **Too much work on the server per page.** Each search page ran a database count for every option in seven filter groups, plus a total. The total went in shortly before the white screens started. The best explanation is that it pushed page builds past a limit, and the server stopped partway through. Because the bug was intermittent, that can't be proven from one change.
2. **The cache kept the broken copy.** A truncated page was a valid 200 response, so the cache saved it and served it to everyone until it expired.
3. **A script with no guard.** The inline color script assumed `#wp-custom-css` was on the page. When it wasn't, it threw and stopped the rest of the page's script.
4. **A plugin that didn't fit the host.** Perfmatters wanted to write files where Pantheon allows none. The cache had been hiding that.
5. **The same library pasted twice.** Bootstrap's bundle was in both header and footer script fields, so every dropdown had two click handlers.

## What went well

- Reading what the server actually sent (View Source and response headers) instead of what the screen showed. That found the truncation and the cache HIT.
- Comparing a broken copy with a working one, line by line, to find where they split.
- Changing one thing at a time, so each fix could be judged on its own.

## What didn't

- It took three rounds and about a month, partly because the problem was intermittent and partly because each fix uncovered the next problem.
- Turning off the cache was a fix for one problem that caused another (the 502s).
- Nothing watched the site, so the problem was found by people reporting it, not by data.

## Changes

**Done, end of August 2026:**

- Inline color script handles a missing CSS block.
- Elementor prints CSS to external files.
- Perfmatters' Remove Unused CSS off on Pantheon.
- One copy of Bootstrap, in the footer.
- Live filter counts and the total count removed from the search Views.

**Recommended, not done (written after the fact):**

- Check new plugins against the host's limits before turning them on (for Pantheon, which folders are writable).
- Don't let a page that's missing its closing `</html>` into the cache. A check at the edge, or a quick scripted fetch after each cache clear, would catch it.
- Watch errors from real visitors' browsers, so the next white screen is found from data instead of reports.
- Keep a list of every script pasted into theme header and footer fields, with who added it and why. That's how the second Bootstrap would have been spotted.
