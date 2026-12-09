# Accessible Accordion Block

A WordPress block for the Component Library's accordion. Same JavaScript and CSS as
https://components.ryanwallworkshop.com/accordion/, packaged for the block editor.

Needs WordPress 6.5 or newer (for `viewScriptModule` in block.json).

## Files

| File | What it is |
|---|---|
| `rww-accordion.php` | Plugin header and one `register_block_type()` call |
| `block.json` | The block's name, attributes and which files load where |
| `editor.js` | Editor UI: fields for each question and answer, heading level, one-at-a-time toggle. No build step |
| `editor.asset.php` | The WordPress scripts `editor.js` needs loaded first |
| `editor.css` | Editor-only styles |
| `build/view.js` | Front end: the library's `accordion.js`, copied in by `npm run build:components` |
| `build/style.css` | Front end and editor: the library's `base.css` + `accordion.css` |

`build/` isn't in git. Run `npm run build:components` from the repo root, then either copy this
folder into `wp-content/plugins/`, or upload `public/downloads/rww-accordion.zip` under
Plugins > Add New > Upload Plugin.
