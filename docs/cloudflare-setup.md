# Cloudflare setup

Each site in `apps/` is its own Worker with static assets, connected to this repo through Workers Builds. Cloudflare moves dashboard labels around now and then; if a name below doesn't match exactly, look for the closest one.

## Before you start

- The repo's default branch must be named `main` (Workers Builds watches that branch by default).
- The domain ryanwallworkshop.com is already a zone in your Cloudflare account because you bought it through Cloudflare Registrar. Custom domains on Workers require that.

## Home page (once)

1. Go to https://dash.cloudflare.com and open the account that owns ryanwallworkshop.com.
2. In the left sidebar, open **Compute (Workers)** > **Workers & Pages**.
3. Click **Create application**.
4. Choose **Import a repository** (or **Continue with GitHub**).
5. First time only: click **Connect GitHub**. GitHub opens and asks to install the Cloudflare Workers and Pages app. Choose **Only select repositories**, pick **ryanwall-workshop**, click **Install & Authorize**.
6. Back in Cloudflare, select **ryanwall-workshop** and click **Next**.
7. Fill in the settings:
   - **Project name:** `ryanwall-workshop` (must match `"name"` in `apps/home/wrangler.jsonc`)
   - **Build command:** leave empty
   - **Deploy command:** `npx wrangler deploy` (the default)
   - Open **Advanced settings**. **Root directory** (may be labeled **Path**): `apps/home`
8. Click **Create and deploy** (or **Deploy**). Watch the build log. It should end with a `*.workers.dev` URL. Open it to check the page.
9. Attach the domain: open the Worker > **Settings** > **Domains & Routes** > **Add** > **Custom domain**. Enter `ryanwallworkshop.com` > **Add domain**. Cloudflare creates the DNS record and the certificate. Give it a few minutes.
10. Do step 9 again with `www.ryanwallworkshop.com`.
11. Send www to the bare domain: in the left sidebar open **Rules** > **Overview** > **Create rule** > **Redirect Rule** > pick the template **Redirect from WWW to root**. Confirm it targets ryanwallworkshop.com with a 301, and save.
12. Avoid duplicate URLs: still under the Worker's **Settings** > **Domains & Routes**, turn **off** the `workers.dev` route and **Preview URLs**.
13. Only rebuild home when home changes: Worker > **Settings** > **Build** > **Build watch paths** > include `apps/home/*` > **Save**.

Test: https://ryanwallworkshop.com loads, https://www.ryanwallworkshop.com redirects to it, and https://ryanwallworkshop.com/nope shows the 404 page.

## Each new sample site

After `node scripts/new-site.mjs <slug> ...` is committed and pushed to `main`:

1. **Workers & Pages** > **Create application** > **Import a repository** > **ryanwall-workshop** > **Next**.
2. **Project name:** `rww-<slug>`. **Build command:** empty. **Root directory:** `apps/<slug>`.
3. **Create and deploy**.
4. **Settings** > **Domains & Routes** > **Add** > **Custom domain** > `<slug>.ryanwallworkshop.com`.
5. Turn off the `workers.dev` route and Preview URLs.
6. **Settings** > **Build** > **Build watch paths** > include `apps/<slug>/*`.

## Component Library (components.ryanwallworkshop.com)

This one has a build step (Vite), so its settings differ from the other sample sites. Its `public/` folder isn't in git; Cloudflare builds it.

The custom domain and the workers.dev and preview switches are in `apps/components/wrangler.jsonc`, so a deploy sets them. A first deploy can also go from a computer with wrangler logged in: `npm ci && npm run build:components && npx wrangler deploy --config apps/components/wrangler.jsonc`. Connecting the repo (below) is what makes later merges deploy on their own.

1. **Workers & Pages** > **Create application** > **Import a repository** > **ryanwall-workshop** > **Next**.
2. **Project name:** `rww-components`.
3. **Build command:** `npm ci && npm run build:components`
4. **Deploy command:** `npx wrangler deploy --config apps/components/wrangler.jsonc`
5. **Root directory:** leave empty (the repo root), because the build uses the repo's `package.json`.
6. **Create and deploy**. The domain, workers.dev and preview settings come from the config. If the Worker already exists from a wrangler deploy, connect the repo under the Worker's **Settings > Build** instead of creating a new application.
7. **Build watch paths:** include `apps/components/*` and `package.json`.

## Search Console

Add ryanwallworkshop.com as a **Domain** property in Google Search Console (DNS TXT record, added under **DNS** > **Records** in Cloudflare). A Domain property covers every subdomain, so new sample sites show up without extra verification. Submit `https://ryanwallworkshop.com/sitemap.xml`, and each site's own sitemap as it launches. Do not submit the real estate sitemap while that site sends `noindex`.

## Web Analytics

Cloudflare Web Analytics counts visits, top pages, referrers and page speed (Core Web Vitals) from real visitors. It sets no cookies and doesn't collect personal data, so there's no consent banner to add.

It uses Cloudflare's automatic setup: Cloudflare adds the beacon script to each HTML page as it leaves the edge, so no page in this repo carries a script tag. One switch covers the root domain and every subdomain, including the real estate tools, which are synced from another repo and shouldn't be hand-edited.

What the repo does: every `Content-Security-Policy` in `apps/*/public/_headers` (the Component Library's is `apps/components/static/_headers`) allows `https://static.cloudflareinsights.com` in `script-src` (the beacon file) and `'self'` in `connect-src` (it reports to this site's own `/cdn-cgi/rum`). `test/analytics.test.js` fails if a policy drops either one, including a policy on a new site.

Turn it on (once, after the CSP change is deployed, or browsers block the beacon):

1. In the Cloudflare dashboard, open **Analytics & Logs** > **Web Analytics** (or search "Web Analytics" in the top bar).
2. Click **Add a site**, pick **ryanwallworkshop.com** from the drop-down, click **Done**. Automatic setup is on by default.
3. Check it: open https://ryanwallworkshop.com with DevTools on the **Network** tab and filter for `beacon`. You should see `beacon.min.js` load, and a `rum` request when you switch tabs or leave the page. The **Console** should show no Content-Security-Policy errors.
4. Numbers show up in the Web Analytics dashboard after a few minutes. Filter by **Host** to see one subdomain.

Things that switch it off without an error: a `Cache-Control: no-transform` header (Cloudflare can't add the script), and a page that isn't valid HTML. The free plan can't exclude hosts or paths, so it measures every subdomain.

If automatic setup never adds the script on these Worker sites, the fallback is the manual snippet: **Manage site** > copy the JS snippet, add it before `</body>` on each page, and change `connect-src` to also allow `https://cloudflareinsights.com`, where the manual snippet reports.
