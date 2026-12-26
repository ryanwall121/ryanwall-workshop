# A page is blank, or broken after a release

## First 5 minutes: stop the damage

1. **Confirm it yourself.** Open the page in a private window. Then check what the server sent, not what the screen shows: `curl -sI https://example.com/page/` for the status and cache headers, and View Source for the HTML.
2. **Did a release just go out?** Check the latest tag on GitHub (Releases). If the problem started with it, roll back first and debug after: Cloudflare, Workers & Pages, the site, Deployments, Rollback on the last good version. Details in [github-standards.md](../github-standards.md), "Rolling back".
3. **Is a cached copy making it worse?** A `cf-cache-status: HIT` (or your host's equivalent) on a broken page means everyone gets the broken copy. Purge that URL, then check it again.
4. **Say what's happening.** One line to whoever needs to know: what's broken, since when, and what you've done so far.

## Then: find the cause

Work from the outside in, and change one thing at a time.

1. **Is the HTML complete?** A page that stops before `</html>` was cut off on the server. Look at server logs and anything that adds work per page.
2. **Is there a JavaScript error?** Open DevTools, Console. An uncaught error in an inline script stops the rest of that script. Note the file and line.
3. **Did every request load?** DevTools, Network. Look for 4xx and 5xx responses and anything blocked by the Content-Security-Policy.
4. **Compare broken with working.** If you can get both, compare their source in chunks and find the first line that differs.
5. **Is something loaded twice?** Search the page source for each library's file name. Two copies of a script mean two sets of event handlers.

## Before you call it fixed

- Load the page several times, with the cache cleared, on a phone and a desktop.
- Watch it for a day if the problem was intermittent.
- Write it up in [../incidents/](../incidents/).

The [Christian Counselors Network white screens](../incidents/2026-08-ccn-white-screens.md) are a worked example of most of these steps.
