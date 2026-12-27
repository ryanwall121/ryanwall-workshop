# PSI Speed plugin updates

The PSI Speed WordPress plugin updates itself from this site, the way a WordPress.org plugin
updates. Its `Update URI` header points at `https://ryanwallworkshop.com/plugins/psi-speed/`, so
WordPress asks the plugin's `update_plugins_ryanwallworkshop.com` filter for new versions. The
filter reads `update.json` from that folder.

Files, in `apps/home/public/plugins/psi-speed/`:

| File | What it is |
| --- | --- |
| `update.json` | Newest version, its zip URL, minimum WordPress and PHP, changelog. Served with `Cache-Control: no-cache` |
| `psi-speed-<version>.zip` | The plugin. Version in the name, cached for a year |

## Releasing a new version

1. In the plugin folder, bump `Version` and `PSI_SPEED_VERSION` in `psi-speed.php` and add a
   `## <version>` entry to `CHANGELOG.md`.
2. Run `php scripts/release.php https://ryanwallworkshop.com/plugins/psi-speed/`. It writes
   `dist/psi-speed-<version>.zip` and `dist/update.json`, and stops if the two version numbers differ.
3. Copy both files into `apps/home/public/plugins/psi-speed/` in one PR. Keep the older zips for a
   release or two, so a site that read the old manifest can still finish its download.
4. Merge. Sites see the update within about 12 hours, or right away from Dashboard, Updates, Check again.

## Rolling back

Point `update.json` back at the previous zip and lower its version, then merge. WordPress only
offers a version higher than the one installed, so sites that already updated stay on the new one
until a higher version ships. To fix those, release a higher version with the old code.

## WordPress.org

WordPress.org doesn't allow plugins in its directory to update from other servers (guideline 8).
`php scripts/release.php --org` builds a zip without the updater and without the `Update URI`
header. Once the plugin is listed there, the last release from this site should be that build, so
WordPress takes over updates from WordPress.org.
