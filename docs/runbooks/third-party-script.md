# A third-party script broke the page

Tag managers, analytics, A/B testing and personalization scripts run on our pages, but we don't write them and they can change without a release. When one breaks a page, the fix is usually turning it off, not debugging someone else's code.

## First 5 minutes

1. **Find the script.** DevTools, Console: the stack trace of an error names the file. DevTools, Network: sort by domain to see every third-party host. If the page has a Performance panel trace, long tasks name the script that ran them.
2. **Prove it's that script.** DevTools, Network, right-click the request, Block request URL, and reload. If the page works with it blocked, you've found it.
3. **Turn it off where it's added.** If it comes from a tag manager, pause that tag (no code release needed). If it's in the page's code, roll back the release that added or changed it.
4. **Tell its owner.** Whoever asked for the tag (marketing, fundraising, analytics) needs to know it's off and why.

## Then

- **Did the vendor change something?** Compare the script's file and size with a copy from before, if you have one. Vendors ship changes without notice.
- **Is it loading the way it should?** Third-party scripts should be `async` or `defer`, never block the first paint, and never be the only way a page's content shows up.
- **Did the Content-Security-Policy block a new host it now needs?** That shows as a CSP violation in the console. Decide whether the new host is allowed; don't just widen the policy to make the error go away.

## Before turning it back on

- The vendor has fixed it, or the page now survives the script failing (it's loaded `async`, and nothing on the page depends on it to show content).
- It's been checked on staging with the same tag setup as production.
- Write it up in [../incidents/](../incidents/).
